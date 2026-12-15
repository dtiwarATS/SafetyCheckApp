import AsyncStorage from '@react-native-async-storage/async-storage';
import messaging from '@react-native-firebase/messaging';
import { Platform } from 'react-native';
import config from '../config/sosConfig';

const AUTH_STORAGE_KEY = '@auth_session';
const VERIFY_LOGIN_CODE_PATH = '/areyousafetabhandler/verify-login-code';
const APP_VERSION = require('../../package.json').version;

/** Staging/old API used VarChar(500) for fcm_token — longer tokens caused 500s. */
const FCM_TOKEN_VERIFY_MAX = 500;

/** Required userData fields for stored auth to be considered valid */
const REQUIRED_USER_FIELDS = ['aadObjectId', 'userId'];

function hasRequiredUserData(userData) {
  if (!userData || typeof userData !== 'object') return false;
  return REQUIRED_USER_FIELDS.some((key) => {
    const val = userData[key];
    return val != null && String(val).trim() !== '';
  });
}

function logAuth(message, data) {
  if (__DEV__) {
    console.log('[authService]', message, data !== undefined ? data : '');
  }
}

/** Never show raw HTML / stack traces on the login screen. */
function friendlyErrorMessage(status, resJson, rawText) {
  const msg = String(resJson?.message || '').trim();
  const detail = String(resJson?.detail || '').trim();

  if (msg && !/^<!DOCTYPE|<html/i.test(msg)) {
    if (detail && !/^<!DOCTYPE|<html/i.test(detail) && detail !== msg) {
      // Keep short: unique-key detail is useful once, not as a wall of text
      if (/UNIQUE KEY|duplicate key/i.test(detail)) {
        return 'Device already linked. Please try Connect again.';
      }
      return `${msg}${detail.length < 160 ? ` (${detail})` : ''}`;
    }
    return msg;
  }

  if (status === 401 || status === 400) {
    return 'Invalid or expired code. Generate a new code in Teams and try again.';
  }
  if (status === 404) {
    return 'Login service not found. Check API URL configuration.';
  }
  if (status >= 500) {
    return 'Server error while verifying code. Please try again in a moment.';
  }
  if (rawText && /Cannot POST/i.test(rawText)) {
    return 'Login API path is incorrect. Please update the app and try again.';
  }
  return status
    ? `Could not verify code (server ${status}). Try again.`
    : 'Network error. Please try again.';
}

async function postVerifyLoginCode(url, body) {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(body),
  });
  const text = await response.text();
  let resJson = {};
  if (text) {
    try {
      resJson = JSON.parse(text);
    } catch {
      resJson = {};
    }
  }
  return { response, resJson, text };
}

/**
 * Validate the 6-digit code via backend API.
 * @param {string} code - 6-digit code
 * @returns {Promise<{ success: boolean, userData?: object, error?: string }>}
 */
export const validateCode = async (code) => {
  if (!code || String(code).length !== 6) {
    return { success: false, error: 'Please enter a valid 6-digit code' };
  }

  let fcmToken = '';
  try {
    fcmToken = await messaging().getToken();
  } catch (e) {
    logAuth('getToken failed', e?.message);
  }
  if (!fcmToken || typeof fcmToken !== 'string') {
    fcmToken = `pending-${Platform.OS}-${Date.now()}`;
    logAuth('using placeholder fcm token for verify');
  }

  // Avoid VarChar(500) overflow on older staging verify handlers.
  const tokenForVerify =
    fcmToken.length > FCM_TOKEN_VERIFY_MAX
      ? fcmToken.slice(0, FCM_TOKEN_VERIFY_MAX)
      : fcmToken;

  const base = (config.baseUrl || '').replace(/\/$/, '');
  // areyousafetabhandler routes are at root (not under /api) — same as sosApi.
  const url = `${base}${VERIFY_LOGIN_CODE_PATH}`;
  const body = {
    code: String(code).trim(),
    fcmToken: tokenForVerify,
    platform: Platform.OS === 'ios' ? 'ios' : 'android',
  };

  try {
    logAuth('verify-login-code request', { url, codeLen: body.code.length });
    const { response, resJson, text } = await postVerifyLoginCode(url, body);
    logAuth('verify-login-code response', {
      url,
      status: response.status,
      success: resJson?.success,
      message: resJson?.message,
      detail: resJson?.detail,
    });

    if (response.ok && resJson.success) {
      const { team_id, user_aadobject_id, user_name, email, tenantid } = resJson;
      if (!user_aadobject_id) {
        return {
          success: false,
          error: 'Login succeeded but user id was missing. Try again.',
        };
      }
      return {
        success: true,
        userData: {
          aadObjectId: user_aadobject_id,
          userId: user_aadobject_id,
          team_id,
          user_name,
          email,
          tenantId: tenantid,
        },
      };
    }

    return {
      success: false,
      error: friendlyErrorMessage(response.status, resJson, text),
    };
  } catch (err) {
    console.warn('[authService] validateCode error:', err?.message, url);
    return {
      success: false,
      error: err?.message || 'Network error. Please try again.',
    };
  }
};

/**
 * Get stored auth session from AsyncStorage.
 * Returns null if version changed, userData invalid, or parse error.
 * Invalid/stale auth is cleared from storage.
 * @returns {Promise<{ isValid: boolean, userData?: object, appVersion?: string } | null>}
 */
export const getStoredAuth = async () => {
  try {
    const raw = await AsyncStorage.getItem(AUTH_STORAGE_KEY);
    if (!raw) {
      logAuth('No stored auth');
      return null;
    }
    const parsed = JSON.parse(raw);
    if (parsed?.appVersion && parsed.appVersion !== APP_VERSION) {
      logAuth('App version changed, clearing auth');
      await AsyncStorage.removeItem(AUTH_STORAGE_KEY);
      return null;
    }
    if (!hasRequiredUserData(parsed.userData)) {
      logAuth('Stored userData missing required fields', {
        userData: parsed.userData,
      });
      await AsyncStorage.removeItem(AUTH_STORAGE_KEY);
      return null;
    }
    logAuth('Restored stored auth', {
      userId: parsed.userData?.aadObjectId ?? parsed.userData?.userId,
    });
    return {
      isValid: true,
      userData: parsed.userData,
      appVersion: parsed.appVersion,
    };
  } catch (e) {
    logAuth('getStoredAuth error', e?.message);
    try {
      await AsyncStorage.removeItem(AUTH_STORAGE_KEY);
    } catch (_) {
      /* ignore */
    }
    return null;
  }
};

/**
 * Persist auth session.
 * @param {object} userData - User data to persist
 */
export const storeAuth = async (userData) => {
  const payload = {
    appVersion: APP_VERSION,
    userData: userData || {},
  };
  await AsyncStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(payload));
};

/**
 * Clear auth session.
 */
export const clearAuth = async () => {
  await AsyncStorage.removeItem(AUTH_STORAGE_KEY);
};
