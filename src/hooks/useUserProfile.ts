import { useCallback, useEffect, useState } from 'react';
import {
  clearUserProfile,
  loadUserProfile,
  saveUserProfile,
} from '../services/storage';
import { UserProfile } from '../types/user';

export function useUserProfile() {
  const [profile, setProfile] = useState<UserProfile>(() => loadUserProfile());

  useEffect(() => {
    saveUserProfile(profile);
  }, [profile]);

  const updateProfile = useCallback((patch: Partial<UserProfile>) => {
    setProfile((prev) => ({
      ...prev,
      ...patch,
      updatedAt: new Date().toISOString(),
    }));
  }, []);

  const resetProfile = useCallback(() => {
    const fresh = clearUserProfile();
    setProfile(fresh);
  }, []);

  const replaceProfile = useCallback((nextProfile: UserProfile) => {
    setProfile(nextProfile);
  }, []);

  return {
    profile,
    updateProfile,
    replaceProfile,
    resetProfile,
  };
}
