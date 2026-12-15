/* eslint-disable multiline-ternary */
/* eslint-disable indent */
import * as React from "react";
import { Provider, Flex } from "@fluentui/react-northstar";
import {
  tokens,
  Spinner,
  Button,
  Tooltip,
} from "@fluentui/react-components";
import { ShieldCheckmark24Regular, Info16Regular } from "@fluentui/react-icons";
import { useState, useEffect, useCallback } from "react";
import { useTeams } from "msteams-react-base-component";
import { app } from "@microsoft/teams-js";
import { DashboardNew } from "./DashboardNew";
import { tabConfig } from "./tabConfig";
import { tabInfoType } from "./type.tsx";
import { updateLastAccessDateTime } from "./service/botService";
import { checkSignInRequired, getCachedToken, installAuthHeaders, signIn } from "./service/apiAuth";
import ErrorBoundary from "./components/ErrorBoundary";
import { GlobalUserActivityProvider } from "../analytics/GlobalUserActivityProvider";
import { TeamsFluentThemeProvider } from "./theme/teamsFluentTheme";
// (open-in-browser key removed)

export const AreYouSafeTab = () => {
  const [{ inTeams, theme, context }] = useTeams();
  const [entityId, setEntityId] = useState<string | undefined>();
  const [tabInfo, setTabInfo] = useState<tabInfoType | null>(null);
  const [openedInBrowser] = useState(false);
  // Sign-in (SC_API_AUTH = off | log | enforce). Off: no sign-in, no token sent.
  const authOn = !tabConfig.isDevEnv && (tabConfig.authMode || "off") !== "off";
  const [signedIn, setSignedIn] = useState<boolean>(() => !authOn || !!getCachedToken());
  const [signingIn, setSigningIn] = useState(false);
  const [signInError, setSignInError] = useState<string | null>(null);

  // null = still asking the server whether this tenant must sign in.
  const [signInRequired, setSignInRequired] = useState<boolean | null>(null);
  const tenantId = context?.user?.tenant?.id;
  useEffect(() => {
    if (authOn && inTeams === true) installAuthHeaders();
  }, [authOn, inTeams]);
  useEffect(() => {
    if (!authOn || inTeams !== true || !tenantId) return;
    let cancelled = false;
    checkSignInRequired(tenantId).then((required) => {
      if (cancelled) return;
      setSignInRequired(required);
      if (!required) setSignedIn(true);
    });
    return () => {
      cancelled = true;
    };
  }, [authOn, inTeams, tenantId]);

  // Start sign-in automatically once inside Teams. If the popup is blocked (some browsers need
  // a click), the card falls back to the "Sign in with Microsoft" button.
  const autoSignInTried = React.useRef(false);
  useEffect(() => {
    if (!authOn || inTeams !== true || signedIn || signInRequired !== true || autoSignInTried.current) return;
    autoSignInTried.current = true;
    setSigningIn(true);
    signIn()
      .then(() => setSignedIn(true))
      .catch((err) => console.warn("[auth] automatic sign-in did not complete", err))
      .finally(() => setSigningIn(false));
  }, [authOn, inTeams, signedIn, signInRequired]);

  const handleSignIn = useCallback(async () => {
    setSigningIn(true);
    setSignInError(null);
    try {
      await signIn();
      setSignedIn(true);
    } catch (err: any) {
      setSignInError(err?.message || String(err));
    } finally {
      setSigningIn(false);
    }
  }, []);
  const [teamsThemeName, setTeamsThemeName] = useState<string | undefined>(
    () => context?.app?.theme,
  );

  useEffect(() => {
    if (inTeams === true) {
      app.notifySuccess();
    } else {
      setEntityId("Not in Microsoft Teams");
    }
  }, [inTeams]);

  const qs = (param, href) => {
    var hash = window.location.hash;
    var urlparam;
    var url = window.location.href
      .replace(hash, "")
      .slice(window.location.href.replace(hash, "").indexOf("?") + 1)
      .split("&");

    if (href != null) {
      url = href.slice(href.indexOf("?") + 1).split("&");
    }
    for (var i = 0; i < url.length; i++) {
      urlparam = url[i].split("=");
      if (urlparam[0] == param) {
        return urlparam[1];
      }
    }
  };
  useEffect(() => {
    if (context?.app?.theme) {
      setTeamsThemeName(context.app.theme);
    }
  }, [context?.app?.theme]);

  useEffect(() => {
    app.registerOnThemeChangeHandler(function (nextTheme) {
      setTeamsThemeName(nextTheme);
    });
  }, []);

  // Console logs are now enabled for performance debugging

  useEffect(() => {
    let cancelled = false;

    const mountTab = async () => {
      // Language comes from Safety Check Settings (localStorage / DB), not Teams locale.
      if (tabConfig.isDevEnv) {
        if (!cancelled) {
          setTabInfo({
            teamsApp: app,
            teamId: tabConfig.teamId,
            userId: tabConfig.userId,
          });
        }
        return;
      }

      if (context) {
        let teamId: string | null = null;
        let userId: string | null = null;

        if (context.team != null && context.team.internalId != null) {
          teamId = context.team.internalId;
        }
        if (context.user != null && context.user.id != null) {
          userId = context.user.id;
        }
        setEntityId(context.page.id);

        if (!cancelled && (teamId != null || userId != null)) {
          setTabInfo({
            teamsApp: app,
            teamId: teamId,
            userId: userId,
          });
        }
        return;
      }

      // "Open in browser" (?site=<AES of userId,teamId>) is retired: its key shipped in the
      // bundle, so anyone could open the dashboard as any user. Outside Teams (and without
      // SC_DEV_MODE locally) the tab shows nothing.
    };

    void mountTab();
    return () => {
      cancelled = true;
    };
  }, [context]);

  useEffect(() => {
    // Wait for the sign-in decision, so this call never triggers a sign-in on its own.
    if (tabInfo == null || !signedIn) {
      return;
    }
    void updateLastAccessDateTime(tabInfo.teamId, tabInfo.userId).catch(
      (err) => {
        console.error("Failed to update last access date:", err);
      },
    );
  }, [tabInfo, signedIn]);

  return (
    <ErrorBoundary>
      <TeamsFluentThemeProvider themeName={teamsThemeName}>
      <GlobalUserActivityProvider
        userId={tabInfo?.userId ?? tabConfig.userId ?? null}
        teamId={tabInfo?.teamId ?? tabConfig.teamId ?? null}
        tenantId={context?.user?.tenant?.id ?? undefined}
        moduleName="AreYouSafeTab"
      >
        <Provider theme={theme} style={{ padding: "0px" }}>
          <Flex
            fill={true}
            column
            styles={{
              padding: "0px",
            }}
          >
            <Flex.Item>
              <div
                className="areyousafetabcontainer"
                style={{
                  backgroundColor: tokens.colorNeutralBackground3,
                  color: tokens.colorNeutralForeground1,
                  height: "100vh",
                }}
              >
                {!tabConfig.isDevEnv && inTeams === false ? (
                  <CenterCard
                    title="Open Safety Check in Microsoft Teams"
                    text="Safety Check works inside Microsoft Teams. Open Teams and select the Safety Check app (or its tab in your team) to continue."
                  />
                ) : authOn && inTeams === true && !signedIn && signInRequired === null ? (
                  <div></div>
                ) : authOn && inTeams === true && !signedIn ? (
                  <CenterCard
                    title="Connecting to Safety Check"
                    text="Please wait while we verify your Microsoft account and prepare your workspace."
                    status={signingIn ? "Verifying your account…" : null}
                    info={{
                      title: "Why am I seeing this?",
                      body: "We’re continuously improving Safety Check to provide a better and more secure experience. As part of these improvements, we’re updating how your Microsoft account is verified. This is a one-time step on this device.",
                    }}
                    error={signInError}
                    action={signingIn ? undefined : "Sign in with Microsoft"}
                    onAction={signingIn ? undefined : handleSignIn}
                  />
                ) : tabInfo != null ? (
                  <DashboardNew
                    {...tabInfo}
                    openedInBrowser={openedInBrowser}
                  ></DashboardNew>
                ) : (
                  <div></div>
                )}
              </div>
            </Flex.Item>
          </Flex>
        </Provider>
      </GlobalUserActivityProvider>
      </TeamsFluentThemeProvider>
    </ErrorBoundary>
  );
};

/** Plain centered status block (no card background): shield logo, title, text, status/action. */
const CenterCard = (props: {
  title: string;
  text: string;
  error?: string | null;
  status?: string | null;
  info?: { title: string; body: string };
  action?: string;
  onAction?: () => void;
}) => {
  return (
  <div style={{ display: "flex", alignItems: "center", justifyContent: "center", height: "100%", padding: 24 }}>
    <div style={{ maxWidth: 520, textAlign: "center" }}>
      <div
        aria-hidden="true"
        style={{
          width: 48,
          height: 48,
          margin: "0 auto 16px",
          borderRadius: "50%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: tokens.colorNeutralBackground1,
          color: tokens.colorBrandForeground1,
        }}
      >
        <ShieldCheckmark24Regular />
      </div>
      <h2 style={{ fontSize: 20, fontWeight: 600, margin: "0 0 10px", color: tokens.colorNeutralForeground1 }}>
        {props.title}
      </h2>
      <p style={{ margin: 0, color: tokens.colorNeutralForeground2, lineHeight: 1.5 }}>
        {props.text}
        {props.info && (
          <Tooltip
            relationship="description"
            withArrow
            content={
              <div style={{ maxWidth: 300 }}>
                <strong>{props.info.title}</strong>
                <div style={{ marginTop: 4 }}>{props.info.body}</div>
              </div>
            }
          >
            <Button
              appearance="transparent"
              size="small"
              icon={<Info16Regular />}
              aria-label={props.info.title}
              style={{ minWidth: 0, padding: "0 4px", verticalAlign: "middle" }}
            />
          </Tooltip>
        )}
      </p>
      {props.status && (
        <div style={{ marginTop: 18, display: "inline-flex", alignItems: "center", gap: 8 }}>
          <Spinner size="extra-tiny" />
          <span style={{ fontSize: 13, color: tokens.colorNeutralForeground2 }}>{props.status}</span>
        </div>
      )}
      {props.error && (
        <p role="alert" style={{ color: tokens.colorPaletteRedForeground1, marginTop: 12 }}>
          {props.error}
        </p>
      )}
      {props.action && props.onAction && (
        <div>
          <Button appearance="primary" onClick={props.onAction} style={{ marginTop: 18 }}>
            {props.action}
          </Button>
        </div>
      )}
    </div>
  </div>
  );
};
