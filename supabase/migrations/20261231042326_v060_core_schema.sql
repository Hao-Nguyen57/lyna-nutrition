-- ============================================================================
-- LYNA NUTRITION v0.6.0 — Migration 001: Core Schema (User Accounts & Customers)
-- Target: Postgres 17 / Supabase
-- Notes:
--   * 12 normalized tables aligned with LYNA NUTRITION v0.1–v0.5.4 domain models
--   * Every customer links to auth.users(id) via owner_id
--   * Every nutrition table links to customers(id) via customer_id
--   * All foreign keys and RLS lookup columns are explicitly indexed
--   * Non-destructive, version-controlled migration
-- ============================================================================

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

-- ----------------------------------------------------------------------------
-- Shared trigger helper: keep updated_at current (fixed search_path)
-- ----------------------------------------------------------------------------
create or replace function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

revoke all on function private.set_updated_at() from public, anon, authenticated;

-- ----------------------------------------------------------------------------
-- 1. public.profiles (1:1 with auth.users)
-- ----------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  email text not null,
  phone text,
  role_title text,
  account_status text not null default 'active'
    check (account_status in ('active', 'deletion_requested')),
  deletion_requested_at timestamptz,
  deletion_request_reason text,
  terms_accepted_at timestamptz,
  terms_version text,
  privacy_accepted_at timestamptz,
  privacy_version text,
  default_customer_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists profiles_default_customer_id_idx
  on public.profiles (default_customer_id)
  where default_customer_id is not null;

-- ----------------------------------------------------------------------------
-- 2. public.customers (owned by auth.users via owner_id)
-- ----------------------------------------------------------------------------
create table if not exists public.customers (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  customer_code text not null,
  full_name text not null check (char_length(trim(full_name)) > 0),
  is_self boolean not null default false,
  phone text,
  tracking_status text not null default 'active'
    check (tracking_status in ('active', 'paused', 'completed', 'archived')),
  archived_at timestamptz,
  notes_summary text,
  consent_confirmed boolean not null default false,
  consent_recorded_at timestamptz,
  last_activity_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint customers_owner_code_unique unique (owner_id, customer_code)
);

create index if not exists customers_owner_id_idx
  on public.customers (owner_id);

create index if not exists customers_owner_status_created_idx
  on public.customers (owner_id, tracking_status, created_at desc);

create unique index if not exists customers_single_self_per_owner_idx
  on public.customers (owner_id)
  where is_self = true and tracking_status <> 'archived';

-- Add FK from profiles.default_customer_id -> customers(id) now that customers exists
do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'profiles_default_customer_id_fkey'
      and conrelid = 'public.profiles'::regclass
  ) then
    alter table public.profiles
      add constraint profiles_default_customer_id_fkey
      foreign key (default_customer_id)
      references public.customers(id)
      on delete set null;
  end if;
end;
$$;

-- Auto-generate sequential per-owner customer_code (KH-0001, KH-0002, ...)
create or replace function private.assign_customer_code()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  next_num integer;
begin
  if new.customer_code is null or btrim(new.customer_code) = '' then
    -- Serialize code generation per owner_id within transaction to prevent duplicates
    perform pg_advisory_xact_lock(hashtext('lyna_customer_code_' || new.owner_id::text));

    select coalesce(
      max(
        case
          when c.customer_code ~ '^KH-[0-9]+$'
          then substring(c.customer_code from 4)::integer
          else 0
        end
      ),
      0
    ) + 1
    into next_num
    from public.customers c
    where c.owner_id = new.owner_id;

    new.customer_code := 'KH-' || lpad(next_num::text, 4, '0');
  end if;

  return new;
end;
$$;

revoke all on function private.assign_customer_code() from public, anon, authenticated;

-- ----------------------------------------------------------------------------
-- 3. public.customer_profiles (1:1 detailed nutrition/anthropometric profile)
-- ----------------------------------------------------------------------------
create table if not exists public.customer_profiles (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null unique references public.customers(id) on delete cascade,
  age integer not null check (age >= 1 and age <= 120),
  age_extra_months smallint check (age_extra_months is null or (age_extra_months >= 0 and age_extra_months <= 11)),
  birth_date date,
  biological_sex text not null check (biological_sex in ('male', 'female')),
  height_cm numeric(6, 2) not null check (height_cm > 0 and height_cm <= 260),
  weight_kg numeric(6, 2) not null check (weight_kg > 0 and weight_kg <= 350),
  target_weight_kg numeric(6, 2) not null check (target_weight_kg > 0 and target_weight_kg <= 350),
  body_fat_percent numeric(5, 2) check (body_fat_percent is null or (body_fat_percent >= 0 and body_fat_percent <= 80)),
  waist_cm numeric(6, 2) check (waist_cm is null or (waist_cm > 0 and waist_cm <= 250)),
  activity_level text not null
    check (activity_level in ('sedentary', 'light', 'moderate', 'active', 'very_active')),
  workouts_per_week smallint not null default 3 check (workouts_per_week >= 0 and workouts_per_week <= 21),
  special_condition text not null default 'none'
    check (special_condition in ('none', 'pregnant', 'breastfeeding', 'medical_condition', 'eating_disorder_risk')),
  pregnancy_trimester smallint check (pregnancy_trimester is null or pregnancy_trimester in (1, 2, 3)),
  fluid_or_electrolyte_restriction boolean not null default false,
  dietary_preferences text[] not null default '{}',
  excluded_food_ids text[] not null default '{}',
  favorite_food_ids text[] not null default '{}',
  recent_food_ids text[] not null default '{}',
  hidden_lyna_product_ids text[] not null default '{}',
  hide_all_lyna_suggestions boolean not null default false,
  selected_food_ids_by_group jsonb not null default '{}'::jsonb,
  custom_foods jsonb not null default '[]'::jsonb,
  custom_recipes jsonb not null default '[]'::jsonb,
  app_settings jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- 4. public.body_measurements (timestamped weight & anthropometric history)
-- ----------------------------------------------------------------------------
create table if not exists public.body_measurements (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.customers(id) on delete cascade,
  client_entry_id text not null,
  recorded_date date not null,
  recorded_time text not null default '08:00',
  weight_kg numeric(6, 2) not null check (weight_kg >= 10 and weight_kg <= 250),
  height_cm numeric(6, 2) check (height_cm is null or (height_cm > 0 and height_cm <= 260)),
  waist_cm numeric(6, 2) check (waist_cm is null or (waist_cm > 0 and waist_cm <= 250)),
  body_fat_percent numeric(5, 2) check (body_fat_percent is null or (body_fat_percent >= 0 and body_fat_percent <= 80)),
  synced_to_profile boolean not null default false,
  previous_profile_weight_kg numeric(6, 2),
  note text,
  recorded_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint body_measurements_customer_client_unique unique (customer_id, client_entry_id)
);

create index if not exists body_measurements_customer_date_idx
  on public.body_measurements (customer_id, recorded_date desc, recorded_time desc);

-- ----------------------------------------------------------------------------
-- 5. public.nutrition_goals (active goal, macro override, meal split, hydration goal)
-- ----------------------------------------------------------------------------
create table if not exists public.nutrition_goals (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.customers(id) on delete cascade,
  is_active boolean not null default true,
  goal text not null
    check (goal in ('maintain', 'gain_weight', 'lose_weight', 'gain_muscle', 'lose_fat')),
  weight_change_rate_kg_per_week numeric(4, 2)
    check (weight_change_rate_kg_per_week is null or weight_change_rate_kg_per_week in (0.25, 0.5, 0.75)),
  meals_per_day smallint not null default 4 check (meals_per_day in (3, 4, 5, 6)),
  preferred_snack_meal_types text[],
  meal_energy_percentages jsonb,
  macro_override jsonb,
  hydration_goal_enabled boolean not null default false,
  custom_beverage_goal_ml integer check (custom_beverage_goal_ml is null or custom_beverage_goal_ml > 0),
  target_energy_kcal numeric(8, 2),
  protein_target_g numeric(7, 2),
  carb_target_g numeric(7, 2),
  fat_target_g numeric(7, 2),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists nutrition_goals_customer_id_idx
  on public.nutrition_goals (customer_id);

create unique index if not exists nutrition_goals_single_active_per_customer_idx
  on public.nutrition_goals (customer_id)
  where is_active = true;

-- ----------------------------------------------------------------------------
-- 6. public.food_diary_entries (one canonical lossless DailyDiary row per date)
-- ----------------------------------------------------------------------------
create table if not exists public.food_diary_entries (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.customers(id) on delete cascade,
  diary_date date not null,
  is_complete boolean not null default false,
  redistribution_mode text not null default 'SMART_BALANCE'
    check (redistribution_mode in ('SMART_BALANCE', 'MAIN_MEAL_PRIORITY', 'CUSTOM_DISTRIBUTION')),
  target_energy_kcal numeric(8, 2),
  actual_energy_kcal numeric(8, 2),
  actual_protein_g numeric(8, 2),
  actual_carb_g numeric(8, 2),
  actual_fat_g numeric(8, 2),
  item_count integer not null default 0 check (item_count >= 0),
  diary_payload jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint food_diary_entries_customer_date_unique unique (customer_id, diary_date)
);

create index if not exists food_diary_entries_customer_date_desc_idx
  on public.food_diary_entries (customer_id, diary_date desc);

-- ----------------------------------------------------------------------------
-- 7. public.hydration_logs (one canonical lossless DailyHydrationLog per date)
-- ----------------------------------------------------------------------------
create table if not exists public.hydration_logs (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.customers(id) on delete cascade,
  log_date date not null,
  plain_water_ml numeric(8, 1) not null default 0,
  total_beverage_ml numeric(8, 1) not null default 0,
  estimated_water_from_beverages_ml numeric(8, 1),
  custom_goal_snapshot_ml integer,
  scientific_total_water_ref_ml integer,
  scientific_ref_source_id text,
  entries jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint hydration_logs_customer_date_unique unique (customer_id, log_date)
);

create index if not exists hydration_logs_customer_date_desc_idx
  on public.hydration_logs (customer_id, log_date desc);

-- ----------------------------------------------------------------------------
-- 8. public.meal_plans (7/14/30-day Smart Meal Plans)
-- ----------------------------------------------------------------------------
create table if not exists public.meal_plans (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.customers(id) on delete cascade,
  client_plan_id text not null,
  version text not null default '4.0.0',
  duration_days smallint not null check (duration_days in (7, 14, 30)),
  start_date date not null,
  end_date date not null,
  timezone text not null default 'Asia/Ho_Chi_Minh',
  is_active boolean not null default true,
  profile_snapshot jsonb not null,
  target_snapshot jsonb not null,
  micronutrient_reference_snapshot jsonb,
  preferences_snapshot jsonb not null,
  days_metadata jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint meal_plans_customer_client_unique unique (customer_id, client_plan_id)
);

create index if not exists meal_plans_customer_active_idx
  on public.meal_plans (customer_id, is_active, updated_at desc);

-- ----------------------------------------------------------------------------
-- 9. public.meal_plan_items (planned items inside meal_plans)
-- ----------------------------------------------------------------------------
create table if not exists public.meal_plan_items (
  id uuid primary key default gen_random_uuid(),
  meal_plan_id uuid not null references public.meal_plans(id) on delete cascade,
  customer_id uuid not null references public.customers(id) on delete cascade,
  day_index smallint not null check (day_index >= 0 and day_index < 30),
  plan_date date not null,
  meal_type text not null,
  sort_order integer not null default 0,
  stable_item_id text not null,
  food_id text not null,
  recipe_id text,
  item_kind text not null
    check (item_kind in ('single_food', 'vietnamese_dish', 'custom_recipe', 'lyna_product')),
  locked boolean not null default false,
  diary_entry_id text,
  linked_diary_date date,
  linked_diary_meal_type text,
  linked_confirmed_at timestamptz,
  item_payload jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint meal_plan_items_plan_stable_unique unique (meal_plan_id, stable_item_id)
);

create index if not exists meal_plan_items_meal_plan_id_idx
  on public.meal_plan_items (meal_plan_id, day_index, meal_type, sort_order);

create index if not exists meal_plan_items_customer_date_idx
  on public.meal_plan_items (customer_id, plan_date);

-- ----------------------------------------------------------------------------
-- 10. public.product_logs (Lyna Ultra Colostrum / Omega-3 S2 / Omega-3 S3 logs)
-- ----------------------------------------------------------------------------
create table if not exists public.product_logs (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.customers(id) on delete cascade,
  client_item_id text not null,
  source_kind text not null check (source_kind in ('diary', 'meal_plan')),
  log_date date not null,
  meal_type text not null,
  product_id text not null
    check (product_id in (
      'lyna-ultra-colostrum',
      'lyna-nordic-seal-omega3-s2',
      'lyna-nordic-seal-omega3-s3'
    )),
  product_name text not null,
  servings numeric(6, 2) not null check (servings > 0),
  serving_unit text not null,
  powder_grams numeric(7, 2),
  mixing_water_ml integer,
  dha_plus_epa_mg numeric(8, 2),
  snapshot jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint product_logs_customer_source_item_unique unique (customer_id, source_kind, client_item_id)
);

create index if not exists product_logs_customer_date_idx
  on public.product_logs (customer_id, log_date desc, product_id);

-- ----------------------------------------------------------------------------
-- 11. public.customer_notes (consultation & follow-up notes per customer)
-- ----------------------------------------------------------------------------
create table if not exists public.customer_notes (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.customers(id) on delete cascade,
  author_id uuid not null references auth.users(id) on delete cascade,
  category text not null default 'general'
    check (category in ('general', 'consultation', 'allergy', 'goal', 'product')),
  content text not null check (char_length(btrim(content)) > 0),
  pinned boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists customer_notes_customer_created_idx
  on public.customer_notes (customer_id, pinned desc, created_at desc);

create index if not exists customer_notes_author_id_idx
  on public.customer_notes (author_id);

-- ----------------------------------------------------------------------------
-- 12. public.consent_records (Terms, Privacy, and Customer Data Processing)
-- ----------------------------------------------------------------------------
create table if not exists public.consent_records (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  customer_id uuid references public.customers(id) on delete cascade,
  consent_type text not null
    check (consent_type in ('account_terms', 'account_privacy', 'customer_data_processing')),
  policy_version text not null,
  granted boolean not null default true,
  granted_at timestamptz not null default now(),
  revoked_at timestamptz,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  constraint consent_records_scope_check check (
    (consent_type in ('account_terms', 'account_privacy') and customer_id is null)
    or (consent_type = 'customer_data_processing' and customer_id is not null)
  )
);

create index if not exists consent_records_user_id_idx
  on public.consent_records (user_id, consent_type, granted_at desc);

create index if not exists consent_records_customer_id_idx
  on public.consent_records (customer_id)
  where customer_id is not null;

-- ----------------------------------------------------------------------------
-- Triggers: updated_at + customer_code + auth.users bootstrap
-- ----------------------------------------------------------------------------
create or replace trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function private.set_updated_at();

create or replace trigger trg_customers_updated_at
  before update on public.customers
  for each row execute function private.set_updated_at();

create or replace trigger trg_customers_assign_code
  before insert on public.customers
  for each row execute function private.assign_customer_code();

create or replace trigger trg_customer_profiles_updated_at
  before update on public.customer_profiles
  for each row execute function private.set_updated_at();

create or replace trigger trg_body_measurements_updated_at
  before update on public.body_measurements
  for each row execute function private.set_updated_at();

create or replace trigger trg_nutrition_goals_updated_at
  before update on public.nutrition_goals
  for each row execute function private.set_updated_at();

create or replace trigger trg_food_diary_entries_updated_at
  before update on public.food_diary_entries
  for each row execute function private.set_updated_at();

create or replace trigger trg_hydration_logs_updated_at
  before update on public.hydration_logs
  for each row execute function private.set_updated_at();

create or replace trigger trg_meal_plans_updated_at
  before update on public.meal_plans
  for each row execute function private.set_updated_at();

create or replace trigger trg_meal_plan_items_updated_at
  before update on public.meal_plan_items
  for each row execute function private.set_updated_at();

create or replace trigger trg_product_logs_updated_at
  before update on public.product_logs
  for each row execute function private.set_updated_at();

create or replace trigger trg_customer_notes_updated_at
  before update on public.customer_notes
  for each row execute function private.set_updated_at();

-- Auto-provision public.profiles (and signup ToS/Privacy consent) on auth.users insert.
-- Note: raw_user_meta_data is ONLY used for non-authoritative display fields and consent timestamps,
-- NEVER for authorization decisions.
create or replace function private.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_full_name text;
  v_terms_version text;
  v_privacy_version text;
begin
  v_full_name := coalesce(nullif(btrim(new.raw_user_meta_data->>'full_name'), ''), split_part(coalesce(new.email, ''), '@', 1), 'Người dùng Lyna');
  v_terms_version := nullif(btrim(new.raw_user_meta_data->>'terms_version'), '');
  v_privacy_version := nullif(btrim(new.raw_user_meta_data->>'privacy_version'), '');

  insert into public.profiles (
    id,
    full_name,
    email,
    terms_accepted_at,
    terms_version,
    privacy_accepted_at,
    privacy_version
  )
  values (
    new.id,
    v_full_name,
    coalesce(new.email, ''),
    case when v_terms_version is not null then now() else null end,
    v_terms_version,
    case when v_privacy_version is not null then now() else null end,
    v_privacy_version
  )
  on conflict (id) do nothing;

  if v_terms_version is not null then
    insert into public.consent_records (user_id, customer_id, consent_type, policy_version, granted, metadata)
    values (new.id, null, 'account_terms', v_terms_version, true, jsonb_build_object('source', 'auth_signup'));
  end if;

  if v_privacy_version is not null then
    insert into public.consent_records (user_id, customer_id, consent_type, policy_version, granted, metadata)
    values (new.id, null, 'account_privacy', v_privacy_version, true, jsonb_build_object('source', 'auth_signup'));
  end if;

  return new;
end;
$$;

revoke all on function private.handle_new_auth_user() from public, anon, authenticated;

create or replace trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_auth_user();
