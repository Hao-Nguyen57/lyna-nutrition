export type AccountStatus = 'active' | 'deletion_requested';

export type AuthModalMode =
  | 'login'
  | 'register'
  | 'forgot_password'
  | 'reset_password'
  | 'verify_email';

export type ConsentType =
  | 'account_terms'
  | 'account_privacy'
  | 'customer_data_processing';

export const LEGAL_POLICY_VERSIONS = {
  TERMS: 'v1.0-2026-12',
  PRIVACY: 'v1.0-2026-12',
  CUSTOMER_DATA_PROCESSING: 'v1.0-2026-12',
} as const;

export interface AccountProfile {
  id: string;
  fullName: string;
  email: string;
  phone: string | null;
  roleTitle: string | null;
  accountStatus: AccountStatus;
  deletionRequestedAt: string | null;
  deletionRequestReason: string | null;
  termsAcceptedAt: string | null;
  termsVersion: string | null;
  privacyAcceptedAt: string | null;
  privacyVersion: string | null;
  defaultCustomerId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ConsentRecord {
  id: string;
  userId: string;
  customerId: string | null;
  consentType: ConsentType;
  policyVersion: string;
  granted: boolean;
  grantedAt: string;
  revokedAt: string | null;
  metadata: Record<string, unknown>;
  createdAt: string;
}

export interface SignUpInput {
  fullName: string;
  email: string;
  password: string;
  acceptedTerms: boolean;
  acceptedPrivacy: boolean;
}

export interface AccountProfileUpdateInput {
  fullName: string;
  phone?: string | null;
  roleTitle?: string | null;
}
