-- ============================================================================
-- LYNA NUTRITION v0.6.0 — Migration 002: RLS, Least-Privilege Grants & Guards
-- Target: Postgres 17 / Supabase
-- Security Guarantees:
--   * RLS enabled on ALL 12 private tables in public schema
--   * anon role has ZERO table privileges (Guest Mode runs locally in browser)
--   * authenticated role policies enforce ownership strictly via (select auth.uid())
--   * Explicit SELECT / INSERT / UPDATE (USING + WITH CHECK) / DELETE policies
--   * Immutability triggers block unauthorized mutation of owner_id, customer_id,
--     user_id, author_id, and meal_plan_id
--   * Cross-table FK integrity guards prevent linking across different owners/customers
--   * Non-destructive migration (zero DROP statements)
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Least-Privilege Grants: revoke PUBLIC & anon, grant minimal to authenticated
-- ----------------------------------------------------------------------------
revoke all on table
  public.profiles,
  public.customers,
  public.customer_profiles,
  public.body_measurements,
  public.nutrition_goals,
  public.food_diary_entries,
  public.hydration_logs,
  public.meal_plans,
  public.meal_plan_items,
  public.product_logs,
  public.customer_notes,
  public.consent_records
from public, anon;

grant select, insert, update on table public.profiles to authenticated;
grant select, insert, update, delete on table
  public.customers,
  public.customer_profiles,
  public.body_measurements,
  public.nutrition_goals,
  public.food_diary_entries,
  public.hydration_logs,
  public.meal_plans,
  public.meal_plan_items,
  public.product_logs,
  public.customer_notes
to authenticated;
-- Consent records are append/revoke auditable (no direct DELETE from client)
grant select, insert, update on table public.consent_records to authenticated;

-- ----------------------------------------------------------------------------
-- 2. Immutability & Cross-Table Ownership Integrity Triggers (Defense in Depth)
-- ----------------------------------------------------------------------------
create or replace function private.guard_profile_integrity()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and new.id is distinct from old.id then
    raise exception 'Profile id cannot be modified' using errcode = '42501';
  end if;

  if new.default_customer_id is not null then
    if not exists (
      select 1
      from public.customers c
      where c.id = new.default_customer_id
        and c.owner_id = new.id
    ) then
      raise exception 'default_customer_id does not belong to profile owner' using errcode = '42501';
    end if;
  end if;

  return new;
end;
$$;

revoke all on function private.guard_profile_integrity() from public, anon, authenticated;

create or replace trigger trg_profiles_guard_integrity
  before insert or update on public.profiles
  for each row execute function private.guard_profile_integrity();

create or replace function private.prevent_customer_owner_mutation()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.id is distinct from old.id then
    raise exception 'Customer id cannot be modified' using errcode = '42501';
  end if;
  if new.owner_id is distinct from old.owner_id then
    raise exception 'Unauthorized mutation of customer owner_id is forbidden' using errcode = '42501';
  end if;
  return new;
end;
$$;

revoke all on function private.prevent_customer_owner_mutation() from public, anon, authenticated;

create or replace trigger trg_customers_prevent_owner_mutation
  before update on public.customers
  for each row execute function private.prevent_customer_owner_mutation();

create or replace function private.prevent_customer_id_mutation()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.customer_id is distinct from old.customer_id then
    raise exception 'Unauthorized mutation of customer_id is forbidden' using errcode = '42501';
  end if;
  return new;
end;
$$;

revoke all on function private.prevent_customer_id_mutation() from public, anon, authenticated;

create or replace function private.guard_meal_plan_item_integrity()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_plan_customer_id uuid;
begin
  if tg_op = 'UPDATE' then
    if new.customer_id is distinct from old.customer_id then
      raise exception 'Unauthorized mutation of customer_id is forbidden' using errcode = '42501';
    end if;
    if new.meal_plan_id is distinct from old.meal_plan_id then
      raise exception 'Unauthorized mutation of meal_plan_id is forbidden' using errcode = '42501';
    end if;
  end if;

  select mp.customer_id
  into v_plan_customer_id
  from public.meal_plans mp
  where mp.id = new.meal_plan_id;

  if v_plan_customer_id is null or v_plan_customer_id is distinct from new.customer_id then
    raise exception 'meal_plan_items.customer_id must match meal_plans.customer_id' using errcode = '42501';
  end if;

  return new;
end;
$$;

revoke all on function private.guard_meal_plan_item_integrity() from public, anon, authenticated;

create or replace function private.guard_customer_note_integrity()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.customer_id is distinct from old.customer_id then
    raise exception 'Unauthorized mutation of customer_id is forbidden' using errcode = '42501';
  end if;
  if new.author_id is distinct from old.author_id then
    raise exception 'Unauthorized mutation of author_id is forbidden' using errcode = '42501';
  end if;
  return new;
end;
$$;

revoke all on function private.guard_customer_note_integrity() from public, anon, authenticated;

create or replace function private.guard_consent_record_integrity()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    if new.user_id is distinct from old.user_id then
      raise exception 'Unauthorized mutation of consent user_id is forbidden' using errcode = '42501';
    end if;
    if new.customer_id is distinct from old.customer_id then
      raise exception 'Unauthorized mutation of consent customer_id is forbidden' using errcode = '42501';
    end if;
    if new.consent_type is distinct from old.consent_type then
      raise exception 'Consent type cannot be modified' using errcode = '42501';
    end if;
  end if;

  if new.customer_id is not null then
    if not exists (
      select 1
      from public.customers c
      where c.id = new.customer_id
        and c.owner_id = new.user_id
    ) then
      raise exception 'Consent customer_id must belong to consent user_id' using errcode = '42501';
    end if;
  end if;

  return new;
end;
$$;

revoke all on function private.guard_consent_record_integrity() from public, anon, authenticated;

-- Attach immutability/integrity triggers to all child tables
create or replace trigger trg_customer_profiles_no_cust_change
  before update on public.customer_profiles
  for each row execute function private.prevent_customer_id_mutation();

create or replace trigger trg_body_measurements_no_cust_change
  before update on public.body_measurements
  for each row execute function private.prevent_customer_id_mutation();

create or replace trigger trg_nutrition_goals_no_cust_change
  before update on public.nutrition_goals
  for each row execute function private.prevent_customer_id_mutation();

create or replace trigger trg_food_diary_entries_no_cust_change
  before update on public.food_diary_entries
  for each row execute function private.prevent_customer_id_mutation();

create or replace trigger trg_hydration_logs_no_cust_change
  before update on public.hydration_logs
  for each row execute function private.prevent_customer_id_mutation();

create or replace trigger trg_meal_plans_no_cust_change
  before update on public.meal_plans
  for each row execute function private.prevent_customer_id_mutation();

create or replace trigger trg_meal_plan_items_guard_integrity
  before insert or update on public.meal_plan_items
  for each row execute function private.guard_meal_plan_item_integrity();

create or replace trigger trg_product_logs_no_cust_change
  before update on public.product_logs
  for each row execute function private.prevent_customer_id_mutation();

create or replace trigger trg_customer_notes_guard_integrity
  before update on public.customer_notes
  for each row execute function private.guard_customer_note_integrity();

create or replace trigger trg_consent_records_guard_integrity
  before insert or update on public.consent_records
  for each row execute function private.guard_consent_record_integrity();

-- ----------------------------------------------------------------------------
-- 3. Enable Row Level Security on ALL 12 Tables
-- ----------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.customers enable row level security;
alter table public.customer_profiles enable row level security;
alter table public.body_measurements enable row level security;
alter table public.nutrition_goals enable row level security;
alter table public.food_diary_entries enable row level security;
alter table public.hydration_logs enable row level security;
alter table public.meal_plans enable row level security;
alter table public.meal_plan_items enable row level security;
alter table public.product_logs enable row level security;
alter table public.customer_notes enable row level security;
alter table public.consent_records enable row level security;

-- ----------------------------------------------------------------------------
-- 4. RLS Policies — Explicit SELECT / INSERT / UPDATE / DELETE per table
--    Always scoped `TO authenticated` with `(select auth.uid())`
-- ----------------------------------------------------------------------------

-- [1] public.profiles
create policy "profiles_select_own" on public.profiles
  for select to authenticated
  using ((select auth.uid()) = id);

create policy "profiles_insert_own" on public.profiles
  for insert to authenticated
  with check ((select auth.uid()) = id);

create policy "profiles_update_own" on public.profiles
  for update to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

-- [2] public.customers
create policy "customers_select_own" on public.customers
  for select to authenticated
  using ((select auth.uid()) = owner_id);

create policy "customers_insert_own" on public.customers
  for insert to authenticated
  with check ((select auth.uid()) = owner_id);

create policy "customers_update_own" on public.customers
  for update to authenticated
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);

create policy "customers_delete_own" on public.customers
  for delete to authenticated
  using ((select auth.uid()) = owner_id);

-- [3] public.customer_profiles
create policy "customer_profiles_select_own" on public.customer_profiles
  for select to authenticated
  using (exists (
    select 1 from public.customers c
    where c.id = customer_id and c.owner_id = (select auth.uid())
  ));

create policy "customer_profiles_insert_own" on public.customer_profiles
  for insert to authenticated
  with check (exists (
    select 1 from public.customers c
    where c.id = customer_id and c.owner_id = (select auth.uid())
  ));

create policy "customer_profiles_update_own" on public.customer_profiles
  for update to authenticated
  using (exists (
    select 1 from public.customers c
    where c.id = customer_id and c.owner_id = (select auth.uid())
  ))
  with check (exists (
    select 1 from public.customers c
    where c.id = customer_id and c.owner_id = (select auth.uid())
  ));

create policy "customer_profiles_delete_own" on public.customer_profiles
  for delete to authenticated
  using (exists (
    select 1 from public.customers c
    where c.id = customer_id and c.owner_id = (select auth.uid())
  ));

-- [4] public.body_measurements
create policy "body_measurements_select_own" on public.body_measurements
  for select to authenticated
  using (exists (
    select 1 from public.customers c
    where c.id = customer_id and c.owner_id = (select auth.uid())
  ));

create policy "body_measurements_insert_own" on public.body_measurements
  for insert to authenticated
  with check (exists (
    select 1 from public.customers c
    where c.id = customer_id and c.owner_id = (select auth.uid())
  ));

create policy "body_measurements_update_own" on public.body_measurements
  for update to authenticated
  using (exists (
    select 1 from public.customers c
    where c.id = customer_id and c.owner_id = (select auth.uid())
  ))
  with check (exists (
    select 1 from public.customers c
    where c.id = customer_id and c.owner_id = (select auth.uid())
  ));

create policy "body_measurements_delete_own" on public.body_measurements
  for delete to authenticated
  using (exists (
    select 1 from public.customers c
    where c.id = customer_id and c.owner_id = (select auth.uid())
  ));

-- [5] public.nutrition_goals
create policy "nutrition_goals_select_own" on public.nutrition_goals
  for select to authenticated
  using (exists (
    select 1 from public.customers c
    where c.id = customer_id and c.owner_id = (select auth.uid())
  ));

create policy "nutrition_goals_insert_own" on public.nutrition_goals
  for insert to authenticated
  with check (exists (
    select 1 from public.customers c
    where c.id = customer_id and c.owner_id = (select auth.uid())
  ));

create policy "nutrition_goals_update_own" on public.nutrition_goals
  for update to authenticated
  using (exists (
    select 1 from public.customers c
    where c.id = customer_id and c.owner_id = (select auth.uid())
  ))
  with check (exists (
    select 1 from public.customers c
    where c.id = customer_id and c.owner_id = (select auth.uid())
  ));

create policy "nutrition_goals_delete_own" on public.nutrition_goals
  for delete to authenticated
  using (exists (
    select 1 from public.customers c
    where c.id = customer_id and c.owner_id = (select auth.uid())
  ));

-- [6] public.food_diary_entries
create policy "food_diary_entries_select_own" on public.food_diary_entries
  for select to authenticated
  using (exists (
    select 1 from public.customers c
    where c.id = customer_id and c.owner_id = (select auth.uid())
  ));

create policy "food_diary_entries_insert_own" on public.food_diary_entries
  for insert to authenticated
  with check (exists (
    select 1 from public.customers c
    where c.id = customer_id and c.owner_id = (select auth.uid())
  ));

create policy "food_diary_entries_update_own" on public.food_diary_entries
  for update to authenticated
  using (exists (
    select 1 from public.customers c
    where c.id = customer_id and c.owner_id = (select auth.uid())
  ))
  with check (exists (
    select 1 from public.customers c
    where c.id = customer_id and c.owner_id = (select auth.uid())
  ));

create policy "food_diary_entries_delete_own" on public.food_diary_entries
  for delete to authenticated
  using (exists (
    select 1 from public.customers c
    where c.id = customer_id and c.owner_id = (select auth.uid())
  ));

-- [7] public.hydration_logs
create policy "hydration_logs_select_own" on public.hydration_logs
  for select to authenticated
  using (exists (
    select 1 from public.customers c
    where c.id = customer_id and c.owner_id = (select auth.uid())
  ));

create policy "hydration_logs_insert_own" on public.hydration_logs
  for insert to authenticated
  with check (exists (
    select 1 from public.customers c
    where c.id = customer_id and c.owner_id = (select auth.uid())
  ));

create policy "hydration_logs_update_own" on public.hydration_logs
  for update to authenticated
  using (exists (
    select 1 from public.customers c
    where c.id = customer_id and c.owner_id = (select auth.uid())
  ))
  with check (exists (
    select 1 from public.customers c
    where c.id = customer_id and c.owner_id = (select auth.uid())
  ));

create policy "hydration_logs_delete_own" on public.hydration_logs
  for delete to authenticated
  using (exists (
    select 1 from public.customers c
    where c.id = customer_id and c.owner_id = (select auth.uid())
  ));

-- [8] public.meal_plans
create policy "meal_plans_select_own" on public.meal_plans
  for select to authenticated
  using (exists (
    select 1 from public.customers c
    where c.id = customer_id and c.owner_id = (select auth.uid())
  ));

create policy "meal_plans_insert_own" on public.meal_plans
  for insert to authenticated
  with check (exists (
    select 1 from public.customers c
    where c.id = customer_id and c.owner_id = (select auth.uid())
  ));

create policy "meal_plans_update_own" on public.meal_plans
  for update to authenticated
  using (exists (
    select 1 from public.customers c
    where c.id = customer_id and c.owner_id = (select auth.uid())
  ))
  with check (exists (
    select 1 from public.customers c
    where c.id = customer_id and c.owner_id = (select auth.uid())
  ));

create policy "meal_plans_delete_own" on public.meal_plans
  for delete to authenticated
  using (exists (
    select 1 from public.customers c
    where c.id = customer_id and c.owner_id = (select auth.uid())
  ));

-- [9] public.meal_plan_items (must match owned customer AND owned meal_plan)
create policy "meal_plan_items_select_own" on public.meal_plan_items
  for select to authenticated
  using (exists (
    select 1
    from public.customers c
    join public.meal_plans mp on mp.customer_id = c.id
    where c.id = customer_id
      and mp.id = meal_plan_id
      and c.owner_id = (select auth.uid())
  ));

create policy "meal_plan_items_insert_own" on public.meal_plan_items
  for insert to authenticated
  with check (exists (
    select 1
    from public.customers c
    join public.meal_plans mp on mp.customer_id = c.id
    where c.id = customer_id
      and mp.id = meal_plan_id
      and c.owner_id = (select auth.uid())
  ));

create policy "meal_plan_items_update_own" on public.meal_plan_items
  for update to authenticated
  using (exists (
    select 1
    from public.customers c
    join public.meal_plans mp on mp.customer_id = c.id
    where c.id = customer_id
      and mp.id = meal_plan_id
      and c.owner_id = (select auth.uid())
  ))
  with check (exists (
    select 1
    from public.customers c
    join public.meal_plans mp on mp.customer_id = c.id
    where c.id = customer_id
      and mp.id = meal_plan_id
      and c.owner_id = (select auth.uid())
  ));

create policy "meal_plan_items_delete_own" on public.meal_plan_items
  for delete to authenticated
  using (exists (
    select 1
    from public.customers c
    join public.meal_plans mp on mp.customer_id = c.id
    where c.id = customer_id
      and mp.id = meal_plan_id
      and c.owner_id = (select auth.uid())
  ));

-- [10] public.product_logs
create policy "product_logs_select_own" on public.product_logs
  for select to authenticated
  using (exists (
    select 1 from public.customers c
    where c.id = customer_id and c.owner_id = (select auth.uid())
  ));

create policy "product_logs_insert_own" on public.product_logs
  for insert to authenticated
  with check (exists (
    select 1 from public.customers c
    where c.id = customer_id and c.owner_id = (select auth.uid())
  ));

create policy "product_logs_update_own" on public.product_logs
  for update to authenticated
  using (exists (
    select 1 from public.customers c
    where c.id = customer_id and c.owner_id = (select auth.uid())
  ))
  with check (exists (
    select 1 from public.customers c
    where c.id = customer_id and c.owner_id = (select auth.uid())
  ));

create policy "product_logs_delete_own" on public.product_logs
  for delete to authenticated
  using (exists (
    select 1 from public.customers c
    where c.id = customer_id and c.owner_id = (select auth.uid())
  ));

-- [11] public.customer_notes (must own customer AND be author)
create policy "customer_notes_select_own" on public.customer_notes
  for select to authenticated
  using (
    author_id = (select auth.uid())
    and exists (
      select 1 from public.customers c
      where c.id = customer_id and c.owner_id = (select auth.uid())
    )
  );

create policy "customer_notes_insert_own" on public.customer_notes
  for insert to authenticated
  with check (
    author_id = (select auth.uid())
    and exists (
      select 1 from public.customers c
      where c.id = customer_id and c.owner_id = (select auth.uid())
    )
  );

create policy "customer_notes_update_own" on public.customer_notes
  for update to authenticated
  using (
    author_id = (select auth.uid())
    and exists (
      select 1 from public.customers c
      where c.id = customer_id and c.owner_id = (select auth.uid())
    )
  )
  with check (
    author_id = (select auth.uid())
    and exists (
      select 1 from public.customers c
      where c.id = customer_id and c.owner_id = (select auth.uid())
    )
  );

create policy "customer_notes_delete_own" on public.customer_notes
  for delete to authenticated
  using (
    author_id = (select auth.uid())
    and exists (
      select 1 from public.customers c
      where c.id = customer_id and c.owner_id = (select auth.uid())
    )
  );

-- [12] public.consent_records
create policy "consent_records_select_own" on public.consent_records
  for select to authenticated
  using (
    user_id = (select auth.uid())
    and (
      customer_id is null
      or exists (
        select 1 from public.customers c
        where c.id = customer_id and c.owner_id = (select auth.uid())
      )
    )
  );

create policy "consent_records_insert_own" on public.consent_records
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and (
      customer_id is null
      or exists (
        select 1 from public.customers c
        where c.id = customer_id and c.owner_id = (select auth.uid())
      )
    )
  );

create policy "consent_records_update_own" on public.consent_records
  for update to authenticated
  using (
    user_id = (select auth.uid())
    and (
      customer_id is null
      or exists (
        select 1 from public.customers c
        where c.id = customer_id and c.owner_id = (select auth.uid())
      )
    )
  )
  with check (
    user_id = (select auth.uid())
    and (
      customer_id is null
      or exists (
        select 1 from public.customers c
        where c.id = customer_id and c.owner_id = (select auth.uid())
      )
    )
  );
