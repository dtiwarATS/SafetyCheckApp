/**
 * Tiny in-app pub/sub for SOS realtime updates (Socket.IO + FCM).
 * No dependencies; consumers should subscribe/unsubscribe on mount/unmount.
 */
export const SOS_UPDATE_TYPES = {
  FIRST_RESPONDER_ASSIGNED: 'sos_first_responder_assigned',
};

// AsyncStorage key used to persist a last-seen SOS update (e.g. from background handler).
export const SOS_LAST_UPDATE_KEY = '@sos_last_update';

const listeners = new Set();

export function emitSosUpdate(update) {
  if (!update) return;
  listeners.forEach((fn) => {
    try {
      fn(update);
    } catch (e) {
      // Never let a subscriber crash the emitter.
      // eslint-disable-next-line no-console
      console.warn('[sosUpdateBus] listener error:', e?.message);
    }
  });
}

export function subscribeToSosUpdates(listener) {
  if (typeof listener !== 'function') {
    return () => {};
  }
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

