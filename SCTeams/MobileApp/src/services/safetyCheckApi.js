import { getEffectiveConfig } from './sessionService';

/**
 * Submit a Safety Check reply from the mobile app.
 * POST /areyousafetabhandler/trackSafetyCheckResponse/
 *
 * @param {object} params
 * @param {string|number} params.incId
 * @param {string} [params.teamId]
 * @param {string} params.userAadObjId
 * @param {string|number} params.responseOption - option id (1, 2, 3…) or "I am safe" / "I need assistance"
 * @param {string} [params.comment]
 * @returns {Promise<{ success: boolean, error?: string }>}
 */
export async function submitSafetyCheckResponse({
  incId,
  teamId,
  userAadObjId,
  responseOption,
  comment,
}) {
  const config = getEffectiveConfig();
  const baseUrl = (config.baseUrl || '').replace(/\/$/, '');
  const url = `${baseUrl}/areyousafetabhandler/trackSafetyCheckResponse/`;

  // Prefer numeric option id (custom buttons are 3+); keep label text as fallback for backend lookup
  const parsedId = Number.parseInt(String(responseOption ?? '').trim(), 10);
  const normalizedOption =
    Number.isFinite(parsedId) && parsedId >= 1
      ? parsedId
      : responseOption;

  const body = {
    incId,
    teamId: teamId ?? config.teamId ?? null,
    userAadObjId: userAadObjId || config.userId,
    responseOption: normalizedOption,
    comment: comment || '',
  };

  console.log('[safetyCheckApi] submitSafetyCheckResponse', { url, body });

  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

  const text = await response.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = null;
  }

  if (!response.ok) {
    throw new Error(
      data?.error ||
        `submitSafetyCheckResponse failed: ${response.status} ${response.statusText}`,
    );
  }

  if (data && data.success === false) {
    throw new Error(data.error || 'Failed to submit safety check response');
  }

  return data || { success: true };
}

/**
 * Submit an additional comment after a Safety Check response.
 * POST /smscomment
 */
export async function submitSafetyCheckComment({
  incId,
  userAadObjId,
  comment,
}) {
  const config = getEffectiveConfig();
  const baseUrl = (config.baseUrl || '').replace(/\/$/, '');
  const url = `${baseUrl}/smscomment`;

  const body = {
    userId: userAadObjId || config.userId,
    eventId: String(incId),
    comments: comment,
    isfrom: 'Mobile',
  };

  console.log('[safetyCheckApi] submitSafetyCheckComment', { url, body });

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 30000);

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: controller.signal,
    });

    const text = await response.text();
    let data = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      data = null;
    }

    if (!response.ok) {
      throw new Error(
        data?.error ||
          text ||
          `submitSafetyCheckComment failed: ${response.status}`,
      );
    }

    if (data && data.success === false) {
      throw new Error(data.error || 'Failed to submit comment');
    }

    return data || { success: true };
  } catch (err) {
    if (err?.name === 'AbortError') {
      throw new Error('Comment request timed out. Please try again.');
    }
    throw err;
  } finally {
    clearTimeout(timeoutId);
  }
}
