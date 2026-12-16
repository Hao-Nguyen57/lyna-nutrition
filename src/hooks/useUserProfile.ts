import { useCallback, useEffect, useState } from 'react';
import {
  clearUserProfile,
  loadUserProfile,
  sanitizeProfileSexCondition,
  saveUserProfile,
} from '../services/storage';
import { UserProfile } from '../types/user';

export function useUserProfile() {
  const [profile, setProfile] = useState<UserProfile>(() => loadUserProfile());

  useEffect(() => {
    saveUserProfile(profile);
  }, [profile]);

  const updateProfile = useCallback((patch: Partial<UserProfile>) => {
    setProfile((prev) =>
      sanitizeProfileSexCondition({
        ...prev,
        ...patch,
        updatedAt: new Date().toISOString(),
      })
    );
  }, []);

  const resetProfile = useCallback(() => {
    const fresh = clearUserProfile();
    setProfile(fresh);
  }, []);

  const replaceProfile = useCallback((nextProfile: UserProfile) => {
    setProfile(sanitizeProfileSexCondition(nextProfile));
  }, []);

  return {
    profile,
    updateProfile,
    replaceProfile,
    resetProfile,
  };
}
