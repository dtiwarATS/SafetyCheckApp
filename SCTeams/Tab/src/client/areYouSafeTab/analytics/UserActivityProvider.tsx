/**
 * Provides user activity tracking via batched trackEvent and automatic
 * capture of button-like clicks across the Safety Check tab.
 */

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  ReactNode,
} from "react";
import { useAppContext } from "../context/AppContext";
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
} from "../../analytics/userActivityDomCapture";
import {
  initUserActivityTracker,
  trackEvent as trackEventInternal,
  TrackEventInput,
} from "./userActivityTracker";
import { flushUserActivityLogs } from "../service/botService";

type UserActivityContextValue = {
  trackEvent: (input: TrackEventInput) => void;
};

const UserActivityContext = createContext<UserActivityContextValue | null>(
  null,
);

export type UserActivityProviderProps = {
  teamId: string | null;
  userId: string | null;
  children: ReactNode;
};

export const UserActivityProvider: React.FC<UserActivityProviderProps> = ({
  teamId,
  userId,
  children,
}) => {
  const { state } = useAppContext();

  const getTenantId = useCallback((): string | undefined => {
    if (!teamId || !state.userTeamData?.length) {
      return state.userTeamData?.[0]?.tenant_id;
    }
    const match = state.userTeamData.find((t) => t.teamId === teamId);
    return match?.tenant_id ?? state.userTeamData[0]?.tenant_id;
  }, [teamId, state.userTeamData]);

  const getModuleName = useCallback((): string => {
    return `SafetyCheckTab/${state.activeNav}/${state.defaultIncTab}`;
  }, [state.activeNav, state.defaultIncTab]);

  useEffect(() => {
    initUserActivityTracker({
      getUserId: () => userId ?? undefined,
      getTeamId: () => teamId ?? undefined,
      getTenantId,
      getModuleName,
      flushEvents: flushUserActivityLogs,
    });
  }, [userId, teamId, getTenantId, getModuleName]);

  const handleDocumentClick = useCallback(
    (event: MouseEvent) => {
      const el = findTrackableElement(event.target);
      if (!el) {
        return;
      }

      const role = el.getAttribute("role");
      const eventName = inferEventName(el, role);
      const explicitModule = getDataAttr(el, "data-track-module");
      const moduleName = inferModuleName(el, explicitModule);
      const actionName = inferActionName(el);
      const dialogContext = getDialogContext(el);

      trackEventInternal({
        eventName,
        moduleName,
        actionName,
        metadata: {
          ...buildCommonMetadata(el),
          ...dialogContext,
          activeNav: state.activeNav,
          defaultIncTab: state.defaultIncTab,
        },
      });
    },
    [state.activeNav, state.defaultIncTab],
  );

  const handleDocumentChange = useCallback(
    (event: Event) => {
      const target = event.target as HTMLElement | null;
      const el = findTrackableElement(target);
      if (!el) {
        return;
      }
      const eventName = inferChangeEventName(el);
      const explicitModule = getDataAttr(el, "data-track-module");
      const moduleName = inferModuleName(el, explicitModule);
      const actionName = inferActionName(el);
      const dialogContext = getDialogContext(el);
      const fieldIdentity = inferFieldIdentity(el);

      trackEventInternal({
        eventName,
        moduleName,
        actionName,
        metadata: {
          ...buildCommonMetadata(el),
          ...fieldIdentity,
          ...dialogContext,
          activeNav: state.activeNav,
          defaultIncTab: state.defaultIncTab,
        },
      });
    },
    [state.activeNav, state.defaultIncTab],
  );

  useEffect(() => {
    if ((window as any).__globalUserActivityTrackingEnabled) {
      return;
    }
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
