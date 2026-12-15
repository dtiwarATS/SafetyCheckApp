import React, { useEffect, useRef, useState } from "react";
import Modal from "react-bootstrap/Modal";
import { initials } from "../format";
import { useSession, clearSession } from "../portalSession";

const ChevronDown = () => (
  <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" focusable="false">
    <path d="M4 6l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const SignOutIcon = ({ size = 16 }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" aria-hidden="true" focusable="false">
    <path d="M6 2.5H3.5a1 1 0 0 0-1 1v9a1 1 0 0 0 1 1H6" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    <path d="M10.5 5 13.5 8l-3 3M13.5 8H6.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const MicrosoftMark = () => (
  <svg width="12" height="12" viewBox="0 0 21 21" aria-hidden="true" focusable="false">
    <rect x="1" y="1" width="9" height="9" fill="#f25022" />
    <rect x="11" y="1" width="9" height="9" fill="#7fba00" />
    <rect x="1" y="11" width="9" height="9" fill="#00a4ef" />
    <rect x="11" y="11" width="9" height="9" fill="#ffb900" />
  </svg>
);

const TeamsMark = () => (
  <svg width="12" height="12" viewBox="0 0 16 16" aria-hidden="true" focusable="false">
    <rect x="1" y="3" width="9" height="10" rx="2" fill="#5b5fc7" />
    <path d="M3.4 6h4.2M5.5 6v4.6" stroke="#fff" strokeWidth="1.4" strokeLinecap="round" />
    <circle cx="12.6" cy="5" r="1.9" fill="#7b83eb" />
    <path d="M11 8h3.4a.8.8 0 0 1 .8.8v2.4a2.4 2.4 0 0 1-4.2 1.6" fill="#7b83eb" />
  </svg>
);

const ClockIcon = () => (
  <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true" focusable="false">
    <circle cx="8" cy="8" r="6.3" fill="none" stroke="currentColor" strokeWidth="1.4" />
    <path d="M8 4.8V8l2.2 1.4" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const fmtTime = (iso) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
};

/** Confirmation before signing out (unsaved license changes on the Users tab would be lost). */
function SignOutDialog({ show, onCancel, onConfirm }) {
  return (
    <Modal show={show} onHide={onCancel} centered className="tb-modal sc-signout-modal" aria-labelledby="sc-signout-title">
      <Modal.Body>
        <div className="sc-signout-icon" aria-hidden="true">
          <SignOutIcon size={22} />
        </div>
        <h2 id="sc-signout-title">Sign out of the subscription portal?</h2>
        <p className="mt-2 mb-0">
          You'll need to sign in with Microsoft again, or reopen the portal from Safety Check in Teams, to manage licenses.
          Any license changes you haven't saved will be lost.
        </p>
        <div className="sc-signout-actions">
          <button type="button" className="tb-btn" onClick={onCancel} autoFocus>
            Stay signed in
          </button>
          <button type="button" className="tb-btn danger" onClick={onConfirm}>
            Sign out
          </button>
        </div>
      </Modal.Body>
    </Modal>
  );
}

/**
 * Top-right account menu: initials + name with a chevron; opens to show who is signed in,
 * how, until when, and a "Sign out" button (with confirmation). Hidden without a session.
 */
export function AccountMenu() {
  const session = useSession();
  const [open, setOpen] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const rootRef = useRef(null);
  const buttonRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const onPointer = (e) => {
      if (rootRef.current && !rootRef.current.contains(e.target)) setOpen(false);
    };
    const onKey = (e) => {
      if (e.key === "Escape") {
        setOpen(false);
        buttonRef.current?.focus();
      }
    };
    document.addEventListener("mousedown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (!session) return null;

  const name = session.user?.name || "";
  const email = session.user?.email || "";
  const label = name || email || "Signed in";
  const viaMicrosoft = !!session.verified;
  const endsAt = fmtTime(session.expiresAt);

  const askSignOut = () => {
    setOpen(false);
    setConfirming(true);
  };

  const signOut = () => {
    setConfirming(false);
    // Sessions are short-lived bearer tokens kept only in this tab; dropping it signs out here.
    clearSession();
  };

  return (
    <div className="sc-account" ref={rootRef}>
      <button
        ref={buttonRef}
        type="button"
        className={`sc-account-button ${open ? "open" : ""}`}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        <span className="sc-account-avatar" aria-hidden="true">
          {initials(name, email)}
        </span>
        <span className="sc-account-name">{label}</span>
        <ChevronDown />
      </button>

      {open && (
        <div className="sc-account-menu" role="menu" aria-label="Account">
          <div className="sc-account-head">
            <span className="sc-account-avatar lg" aria-hidden="true">
              {initials(name, email)}
            </span>
            <div className="sc-account-who-text">
              <div className="sc-account-who-name">{name || email}</div>
              {name && email && <div className="sc-account-who-email" title={email}>{email}</div>}
              <span className={`sc-account-source ${viaMicrosoft ? "ms" : "teams"}`}>
                {viaMicrosoft ? <MicrosoftMark /> : <TeamsMark />}
                {viaMicrosoft ? "Microsoft account" : "Opened from Teams"}
              </span>
            </div>
          </div>

          {endsAt && (
            <div className="sc-account-meta">
              <ClockIcon />
              <span>Session ends at {endsAt}</span>
            </div>
          )}

          <div className="sc-account-foot">
            <button type="button" role="menuitem" className="sc-account-signout" onClick={askSignOut}>
              <SignOutIcon />
              Sign out
            </button>
          </div>
        </div>
      )}

      <SignOutDialog show={confirming} onCancel={() => setConfirming(false)} onConfirm={signOut} />
    </div>
  );
}
