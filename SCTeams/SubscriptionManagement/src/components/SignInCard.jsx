import React from "react";
import { SIGN_IN_URL } from "../graph";
import { APP_NAME, APP_LOGO_URL } from "../format";

/** Microsoft's four-square logo, as required for "Sign in with Microsoft" buttons. */
const MicrosoftLogo = () => (
  <svg width="21" height="21" viewBox="0 0 21 21" aria-hidden="true" focusable="false">
    <rect x="1" y="1" width="9" height="9" fill="#f25022" />
    <rect x="11" y="1" width="9" height="9" fill="#7fba00" />
    <rect x="1" y="11" width="9" height="9" fill="#00a4ef" />
    <rect x="11" y="11" width="9" height="9" fill="#ffb900" />
  </svg>
);

const NoticeIcon = ({ tone }) =>
  tone === "info" ? (
    <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true" focusable="false">
      <circle cx="10" cy="10" r="9" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <path d="M10 9v5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <circle cx="10" cy="6.2" r="1.1" fill="currentColor" />
    </svg>
  ) : (
    <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true" focusable="false">
      <path d="M10 2.2 18.4 17H1.6L10 2.2Z" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
      <path d="M10 8v4.2" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <circle cx="10" cy="14.6" r="1.05" fill="currentColor" />
    </svg>
  );

/**
 * What the card says for each situation. `tone` picks the notice colour.
 * `retry` changes the button to "Sign in with a different account".
 */
export const NOTICES = {
  not_admin: {
    tone: "warn",
    title: "This account can't manage the subscription",
    body: "Only Safety Check admins (the person who installed Safety Check in a team, or its super users) and the person who bought the subscription can manage licenses.",
    retry: true,
  },
  signin_failed: {
    tone: "warn",
    title: "Sign-in didn't complete",
    body: "Something interrupted the Microsoft sign-in. Please try again.",
  },
  link_expired: {
    tone: "info",
    title: "This link has expired",
    body: "Links opened from Teams work once and only for a minute. Open Manage License in Safety Check again, or sign in below.",
  },
  signed_out: {
    tone: "info",
    title: "You've signed out",
    body: "Sign in again to manage the subscription. To use another account, pick it on the Microsoft sign-in page.",
  },
  session_expired: {
    tone: "info",
    title: "You've been signed out",
    body: "For your security, sessions end after an hour. Sign in again to continue.",
  },
};

/**
 * The sign-in screen: Safety Check branding, an optional notice explaining why the user is
 * here, and Microsoft's sign-in button. Also used by the marketplace landing page
 * (title / intro / notice overrides).
 */
const CheckDot = () => (
  <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true" focusable="false">
    <circle cx="9" cy="9" r="9" fill="rgba(255,255,255,0.16)" />
    <path d="M5.2 9.2 7.7 11.6 12.8 6.4" fill="none" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const FEATURES = [
  "See your plan, renewal date and license usage",
  "Assign or remove licenses across all your teams",
  "Cancel or review your Microsoft subscription",
];

export function SignInCard({ notice, account, title, intro, showTeamsHint = true }) {
  const n = typeof notice === "string" ? NOTICES[notice] : notice;
  return (
    <div className="sc-signin">
      <section className="sc-signin-card" aria-labelledby="sc-signin-title">
        <aside className="sc-signin-brand">
          <div className="sc-signin-brand-logo">
            <img src={APP_LOGO_URL} alt={APP_NAME} />
          </div>
          <div className="sc-signin-brand-eyebrow">{APP_NAME} for Microsoft Teams</div>
          <div className="sc-signin-brand-title">Subscription &amp; licenses</div>
          <ul className="sc-signin-features">
            {FEATURES.map((f) => (
              <li key={f}>
                <CheckDot />
                <span>{f}</span>
              </li>
            ))}
          </ul>
          <div className="sc-signin-brand-note">
            For {APP_NAME} admins and the person who bought the subscription.
          </div>
        </aside>

        <div className="sc-signin-main">
          <h2 id="sc-signin-title" className="sc-signin-title">
            {title || "Sign in"}
          </h2>
          <p className="sc-signin-intro">
            {intro || `Use the Microsoft work account you use with ${APP_NAME} in Teams.`}
          </p>
  
          {n && (
            <div className={`sc-notice ${n.tone || "warn"}`} role="alert">
              <NoticeIcon tone={n.tone} />
              <div>
                <div className="sc-notice-title">{n.title}</div>
                {account && (
                  <div className="sc-notice-account">
                    Signed in as <strong>{account}</strong>
                  </div>
                )}
                {n.body && <div className="sc-notice-body">{n.body}</div>}
              </div>
            </div>
          )}
  
          <a className="sc-ms-button" href={SIGN_IN_URL}>
            <MicrosoftLogo />
            <span>{n && n.retry ? "Sign in with a different account" : "Sign in with Microsoft"}</span>
          </a>
  
          {showTeamsHint && (
            <>
              <div className="sc-signin-divider" role="separator">
                <span>or open it from Teams</span>
              </div>
              <ol className="sc-signin-steps">
                <li>
                  Open <strong>{APP_NAME}</strong> in Microsoft Teams
                </li>
                <li>
                  Select <strong>Help</strong>, then <strong>Subscription</strong>
                </li>
                <li>
                  Select <strong>Manage subscription</strong>. No sign-in needed.
                </li>
              </ol>
            </>
          )}
        </div>
      </section>
    </div>
  );
}
