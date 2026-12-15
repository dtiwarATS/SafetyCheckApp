/**
 * SOS API configuration - static values only.
 * User-specific values (userId, userName, teamId, adminlist) come from session
 * and are populated on login via verify-login-code + getEmergencyContactUsers.
 */
export default {
  baseUrl: 'https://api-teams.safetycheck.in', // Replace with your API base URL
  // baseUrl: 'http://10.0.2.2:3978', // Android emulator - reaches host PC localhost
  // Socket.IO server (same host/port as Node server where socketService.attach(server) runs).
  socketUrl: 'https://api-teams.safetycheck.in',
  // FCM token registration: primary URL. On failure, falls back to baseUrl.
  fcmRegisterBaseUrl: 'https://api-teams.safetycheck.in',
  // Optional path prefix when using baseUrl as fallback (e.g. /api if Azure routes are under /api).
  fcmRegisterPathPrefix: '/api',
  // Optional path prefix for sendNotification. Set to '/api' only if Azure routes are under /api. Default: root (no prefix).
  sendNotificationPathPrefix: undefined,
};
