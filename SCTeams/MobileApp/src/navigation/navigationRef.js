import { createNavigationContainerRef } from '@react-navigation/native';

export const navigationRef = createNavigationContainerRef();

const pendingNavigations = [];

function flushPendingNavigations() {
  if (!navigationRef.isReady()) return;
  while (pendingNavigations.length > 0) {
    const next = pendingNavigations.shift();
    try {
      navigationRef.navigate(next.name, next.params);
    } catch (e) {
      console.warn('[navigationRef] navigate error:', e?.message);
    }
  }
}

export function navigate(name, params) {
  if (navigationRef.isReady()) {
    try {
      navigationRef.navigate(name, params);
    } catch (e) {
      console.warn('[navigationRef] navigate error:', e?.message);
      pendingNavigations.push({ name, params });
    }
    return;
  }
  console.log('[navigationRef] not ready — queuing', name);
  pendingNavigations.push({ name, params });
}

/** Call when NavigationContainer is ready / app becomes active. */
export function flushNavigationQueue() {
  flushPendingNavigations();
}
