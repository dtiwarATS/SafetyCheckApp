import React, {
  createContext,
  ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
} from "react";
import {
  buildCommonMetadata,
  findTrackableElement,
  getDataAttr,
  getDialogContext,
  inferActionName,
  inferChangeEventName,
  inferEventName,
  inferFieldIdentity,
  inferModuleName,
} from "./userActivityDomCapture";
import {
  initUserActivityTracker,
  trackEvent as trackEventInternal,
  TrackEventInput,
} from "../areYouSafeTab/analytics/userActivityTracker";
import { flushUserActivityLogs } from "../areYouSafeTab/service/botService";

type UserActivityContextValue = {
  trackEvent: (input: TrackEventInput) => void;
};

const UserActivityContext = createContext<UserActivityContextValue | null>(null);

export type GlobalUserActivityProviderProps = {
  userId?: string | null;
  teamId?: string | null;
  tenantId?: string | null;
  /**
   * Caller-provided module name (e.g. "SafetyCheckTab" or "ConfigPage").
   * Defaults to "Client".
   */
  moduleName?: string;
  children: ReactNode;
};

export const GlobalUserActivityProvider: React.FC<
  GlobalUserActivityProviderProps
> = ({ userId, teamId, tenantId, moduleName, children }) => {
  const getTenantId = useCallback((): string | undefined => {
    return tenantId ?? undefined;
  }, [tenantId]);

  const getModuleName = useCallback((): string => {
    return moduleName?.trim() ? moduleName : "Client";
  }, [moduleName]);

  useEffect(() => {
    // Prevent duplicate tracking if legacy scoped providers are also mounted.
    (window as any).__globalUserActivityTrackingEnabled = true;
    initUserActivityTracker({
      getUserId: () => userId ?? undefined,
      getTeamId: () => teamId ?? undefined,
      getTenantId,
      getModuleName,
      flushEvents: flushUserActivityLogs,
    });
    return () => {
      (window as any).__globalUserActivityTrackingEnabled = false;
    };
  }, [userId, teamId, getTenantId, getModuleName]);

  const handleDocumentClick = useCallback((event: MouseEvent) => {
    const el = findTrackableElement(event.target);
    if (!el) return;

    const role = el.getAttribute("role");
    const eventName = inferEventName(el, role);
    const explicitModule = getDataAttr(el, "data-track-module");
    const inferredModule = inferModuleName(el, explicitModule);
    const actionName = inferActionName(el);
    const dialogContext = getDialogContext(el);

    trackEventInternal({
      eventName,
      moduleName: inferredModule,
      actionName,
      metadata: {
        ...buildCommonMetadata(el),
        ...dialogContext,
      },
    });
  }, []);

  const handleDocumentChange = useCallback((event: Event) => {
    const target = event.target as HTMLElement | null;
    const el = findTrackableElement(target);
    if (!el) return;

    const eventName = inferChangeEventName(el);
    const explicitModule = getDataAttr(el, "data-track-module");
    const inferredModule = inferModuleName(el, explicitModule);
    const actionName = inferActionName(el);
    const dialogContext = getDialogContext(el);
    const fieldIdentity = inferFieldIdentity(el);

    trackEventInternal({
      eventName,
      moduleName: inferredModule,
      actionName,
      metadata: {
        ...buildCommonMetadata(el),
        ...fieldIdentity,
        ...dialogContext,
      },
    });
  }, []);

  useEffect(() => {
    document.addEventListener("click", handleDocumentClick, true);
    document.addEventListener("change", handleDocumentChange, true);
    document.addEventListener("input", handleDocumentChange, true);
    return () => {
      document.removeEventListener("click", handleDocumentClick, true);
      document.removeEventListener("change", handleDocumentChange, true);
      document.removeEventListener("input", handleDocumentChange, true);
    };
  }, [handleDocumentClick, handleDocumentChange]);

  const trackEvent = useCallback((input: TrackEventInput) => {
    trackEventInternal(input);
  }, []);

  const contextValue = useMemo(() => ({ trackEvent }), [trackEvent]);

  return (
    <UserActivityContext.Provider value={contextValue}>
      {children}
    </UserActivityContext.Provider>
  );
};

export function useTrackEvent(): (input: TrackEventInput) => void {
  const ctx = useContext(UserActivityContext);
  if (!ctx) {
    return () => {};
  }
  return ctx.trackEvent;
}

