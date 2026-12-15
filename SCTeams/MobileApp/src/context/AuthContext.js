import React, { createContext, useState, useEffect, useCallback } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getStoredAuth, storeAuth, clearAuth, validateCode } from '../services/authService';
import { reRegisterFcmForUser } from '../services/notificationService';
import { setSession, clearSession } from '../services/sessionService';
import { fetchEmergencyContactUsers } from '../services/emergencyContactsService';
import { SAFETY_CHECK_PENDING_KEY } from '../services/safetyCheckNavBus';

export const AuthContext = createContext(null);

/**
 * Fetches adminlist and populates session. Called after login or when restoring stored auth.
 */
async function populateSession(userData) {
  if (!userData) return;
  const userId = userData.aadObjectId ?? userData.userId;
  // Match SOS create (teamid=null / personal all-teams) so contact count matches Teams personal SOS.
  // Using login team_id alone can drop officers that only exist on other teams.
  const { adminlist, initiator } = await fetchEmergencyContactUsers(userId, null);
  setSession(userData, adminlist, initiator);
}

export const AuthProvider = ({ children }) => {
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [userData, setUserData] = useState(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const loadStoredAuth = async () => {
      try {
        const stored = await getStoredAuth();
        if (stored?.isValid && stored.userData) {
          if (__DEV__) {
            console.log('[AuthContext] Using stored auth, showing HomeScreen');
          }
          setIsLoggedIn(true);
          setUserData(stored.userData || null);
          // Re-fetch adminlist and set session so sosApi/ChatScreen get effective config
          await populateSession(stored.userData);
          // Re-bind FCM token to this AAD user (cold start previously skipped this).
          const restoreUserId =
            stored.userData?.aadObjectId ?? stored.userData?.userId;
          if (restoreUserId) {
            reRegisterFcmForUser(restoreUserId).catch((e) =>
              console.warn(
                '[AuthContext] reRegisterFcmForUser on restore failed:',
                e?.message,
              ),
            );
          }
        } else {
          if (__DEV__) {
            console.log('[AuthContext] No valid stored auth, showing LoginScreen');
          }
          setIsLoggedIn(false);
          setUserData(null);
          clearSession();
        }
      } catch {
        if (__DEV__) {
          console.log('[AuthContext] loadStoredAuth failed, showing LoginScreen');
        }
        setIsLoggedIn(false);
        setUserData(null);
        clearSession();
      } finally {
        setIsLoading(false);
      }
    };
    loadStoredAuth();
  }, []);

  const login = useCallback(async (code) => {
    const result = await validateCode(code);
    if (result.success) {
      await storeAuth(result.userData);
      // Populate session with userData + adminlist (replaces hardcoded sosConfig values)
      await populateSession(result.userData);
      setIsLoggedIn(true);
      setUserData(result.userData || null);

      const userId = result.userData?.aadObjectId ?? result.userData?.userId;
      if (userId) {
        reRegisterFcmForUser(userId).catch((e) =>
          console.warn('[AuthContext] reRegisterFcmForUser failed:', e?.message)
        );
      }
      return { success: true };
    }
    return { success: false, error: result.error || 'Invalid code' };
  }, []);

  const logout = useCallback(async () => {
    await clearAuth();
    clearSession();
    try {
      await AsyncStorage.removeItem(SAFETY_CHECK_PENDING_KEY);
    } catch (e) {
      console.warn('[AuthContext] clear pending safety check error:', e?.message);
    }
    setIsLoggedIn(false);
    setUserData(null);
  }, []);

  const value = {
    isLoggedIn,
    userData,
    isLoading,
    login,
    logout,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = () => {
  const ctx = React.useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return ctx;
};
