import { useCallback, useEffect, useState } from 'react';
import {
  clearUserProfile,
  DEFAULT_USER_PROFILE,
  loadUserProfile,
  sanitizeProfileSexCondition,
  saveUserProfile,
} from '../services/storage';
import { UserProfile } from '../types/user';

export interface UseUserProfileOptions {
  storageMode?: 'local' | 'cloud';
  initialProfile?: UserProfile;
}

export function useUserProfile(options?: UseUserProfileOptions) {
  const isCloudMode = options?.storageMode === 'cloud';

  const [profile, setProfile] = useState<UserProfile>(() => {
    if (isCloudMode && options?.initialProfile) {
      return sanitizeProfileSexCondition(options.initialProfile);
    }
    return loadUserProfile();
  });

  useEffect(() => {
    if (isCloudMode) return;
    saveUserProfile(profile);
  }, [isCloudMode, profile]);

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
    if (isCloudMode) {
      setProfile((prev) =>
        sanitizeProfileSexCondition({
          ...DEFAULT_USER_PROFILE,
          id: prev.id,
          name: prev.name,
          updatedAt: new Date().toISOString(),
        })
      );
      return;
    }
    const fresh = clearUserProfile();
    setProfile(fresh);
  }, [isCloudMode]);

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
