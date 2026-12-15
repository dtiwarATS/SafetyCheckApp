import React, { useEffect, useRef, useState } from "react";
import Spinner from "react-bootstrap/Spinner";
import { exchangeHandoffCode, onSignedOut } from "../graph";
import { getSession, setSession, clearSession, onSessionChange } from "../portalSession";
import { SignInCard, NOTICES } from "./SignInCard";

/** Removes the query string and #fragment from the address bar so a one-time code can't be copied or reused. */
const clearQueryString = () => {
  window.history.replaceState(null, "", window.location.pathname);
};

// The Teams tab opens /#opening at once (so the user sees the real portal address), then
// sends the same window to /#code=<key> when its server has the key. A fragment is never
// sent to a server, so the key stays out of server/proxy logs and the Referer header.
const OPENING_HASH = "#opening";
const OPENING_TIMEOUT_MS = 20000;

const codeFromHash = (hash = window.location.hash) =>
  new URLSearchParams(hash.replace(/^#/, "")).get("code");

const OPENING_TIMEOUT_NOTICE = {
  tone: "warn",
  title: "We couldn't open the portal from Teams",
  body: "It took too long to get your sign-in link. Sign in with Microsoft to continue, or open Manage Subscription from Teams again.",
};

/** Reads and deletes the display-only cookie naming the account that was refused. */
const takeDeniedAccount = () => {
  const match = document.cookie.match(/(?:^|;\s*)sc_denied_account=([^;]*)/);
  document.cookie = "sc_denied_account=; Max-Age=0; path=/";
  if (!match) return "";
  try {
    return decodeURIComponent(match[1]);
  } catch (e) {
    return "";
  }
};

/**
 * Shows its children only with a valid portal session. The session comes from a one-time
 * handoff key (?code=, from the Teams tab or from Microsoft sign-in) or from this tab's
 * sessionStorage. Nothing else in the URL (tenant id, email, ...) is used.
 */
export function AuthGate({ children }) {
  const [state, setState] = useState({ phase: "checking" });
  const exchanging = useRef(false);
  // The address as the page opened, read once: the effect clears it, and React StrictMode
  // (development) runs the effect twice.
  const initialUrl = useRef(null);
  if (initialUrl.current === null) {
    initialUrl.current = { search: window.location.search, hash: window.location.hash };
  }

  useEffect(() => {
    let openingTimer = null;
    const stopWaiting = () => {
      if (openingTimer) clearTimeout(openingTimer);
      openingTimer = null;
      window.removeEventListener("hashchange", onHashChange);
    };

    const exchange = (code) => {
      if (exchanging.current) return;
      exchanging.current = true;
      clearSession();
      exchangeHandoffCode(code)
        .then((session) => {
          setSession(session);
          setState({ phase: "ready" });
        })
        .catch((err) => {
          setState({
            phase: "signin",
            notice:
              err.code === "link_expired"
                ? "link_expired"
                : { tone: "warn", title: "We couldn't open the portal", body: err.message },
          });
        });
    };

    // /#opening -> /#code=<key> is a same-page navigation: only a hashchange event fires.
    function onHashChange() {
      const code = codeFromHash();
      if (!code) return;
      stopWaiting();
      clearQueryString();
      exchange(code);
    }

    const { search, hash } = initialUrl.current;
    const params = new URLSearchParams(search);
    const error = params.get("error");
    // #code= from the Teams tab; ?code= from the Microsoft sign-in redirect and older links.
    const code = codeFromHash(hash) || params.get("code");
    const opening = hash === OPENING_HASH;
    if (window.location.search || window.location.hash) clearQueryString();

    if (error) {
      clearSession();
      setState({
        phase: "signin",
        notice: NOTICES[error] ? error : "signin_failed",
        account: error === "not_admin" ? takeDeniedAccount() : "",
      });
      return undefined;
    }
    if (code) {
      exchange(code);
      return undefined;
    }
    if (opening) {
      // Stay on "Signing you in…" until the tab sends the key, or give up after a while.
      clearSession();
      window.addEventListener("hashchange", onHashChange);
      openingTimer = setTimeout(() => {
        stopWaiting();
        setState({ phase: "signin", notice: OPENING_TIMEOUT_NOTICE });
      }, OPENING_TIMEOUT_MS);
      return stopWaiting;
    }
    setState(getSession() ? { phase: "ready" } : { phase: "signin" });
    return undefined;
  }, []);

  // "Sign out" in the account menu clears the session; show the sign-in screen.
  useEffect(
    () =>
      onSessionChange(() => {
        if (!getSession()) {
          setState((s) => (s.phase === "ready" ? { phase: "signin", notice: "signed_out" } : s));
        }
      }),
    []
  );
  // A 401 from the API (session expired or no longer valid).
  useEffect(() => onSignedOut(() => setState({ phase: "signin", notice: "session_expired" })), []);

  if (state.phase === "checking") {
    return (
      <div className="tb-center">
        <Spinner animation="border" variant="primary" />
        <div className="tb-muted">Signing you in…</div>
      </div>
    );
  }

  if (state.phase === "signin") {
    return <SignInCard notice={state.notice} account={state.account} />;
  }

  return children(getSession());
}
