import React, { useState } from "react";
import { fmtDate, plural, errorMessage, lifecycle, APP_NAME } from "../format";
import { CancelDialog } from "../components/CancelDialog";
import { UninstallStepsDialog } from "../components/UninstallStepsDialog";
import { CheckIcon, InfoIcon, WarnIcon } from "../components/Icons";
import { useToast } from "../components/Toasts";
import { SIGN_IN_URL } from "../graph";

/** "Contact your billing admin, Jane Doe (jane@contoso.com), to …" for viewers who aren't the purchaser. */
function billingAdminText(name, email, what) {
  if (!name && !email) return `Only the person who purchased ${APP_NAME} can ${what}.`;
  const who = name && email && name.toLowerCase() !== email.toLowerCase() ? `${name} (${email})` : name || email;
  return `Contact your billing admin, ${who}, to ${what}.`;
}

/** Info icon with a hover/focus tooltip, shown next to a billing control the viewer can't use. */
function BillingAdminInfo({ text, id }) {
  return (
    <span className="tb-step-wrap has-tip tb-billing-info" tabIndex={0} role="img" aria-label={text}>
      <InfoIcon />
      <span id={id} className="tb-step-tip" aria-hidden="true">
        {text}
      </span>
    </span>
  );
}

function Banners({ o, onGoUsers }) {
  const phase = lifecycle(o);
  const out = [];
  if (phase === "expired") {
    out.push(
      <div key="expired" className="tb-banner danger">
        <span>
          <strong>Subscription expired</strong> on {fmtDate(o.termEnd)}. Users no longer have access to premium features.
        </span>
      </div>,
    );
  } else if (phase === "cancelled") {
    out.push(
      <div key="cancelled" className="tb-banner warn">
        <span>
          <strong>Subscription cancelled.</strong> The account is on the Free plan.
        </span>
      </div>,
    );
  } else if (o.status === "Suspended") {
    out.push(
      <div key="susp" className="tb-banner danger">
        <span>
          <strong>Subscription suspended.</strong> Microsoft couldn't collect payment. Update your payment method to restore access.
        </span>
      </div>,
    );
  }
  if (o.overLimitBy > 0 && !phase) {
    out.push(
      <div key="over" className="tb-banner warn">
        <span>
          <strong>{plural(o.overLimitBy, "more user")} licensed than you have licenses.</strong> Remove {plural(o.overLimitBy, "license")} or buy more.
        </span>
        <button className="tb-btn sm" onClick={onGoUsers}>
          Manage users
        </button>
      </div>,
    );
  }
  return out;
}

/** Overview tab: subscription information only (no license buying or reducing). */
export function Overview({ overview: o, onGoUsers, cancelSubscription, canCancelNow, isPurchaser }) {
  const toast = useToast();
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [stepsOpen, setStepsOpen] = useState(false);

  const L = o.quantity ?? 0;
  const a = o.assigned ?? 0;
  const avail = L - a;
  const pct = L ? Math.min(100, (a / L) * 100) : 0;
  const phase = lifecycle(o);
  const canCancel = typeof cancelSubscription === "function" && !phase;

  const confirmCancel = async () => {
    setCancelling(true);
    try {
      await cancelSubscription();
    } catch (e) {
      setCancelOpen(false);
      toast(errorMessage(e), "error", 9000);
      setCancelling(false);
    }
    // On success the page switches to the "subscription cancelled" screen.
  };

  const editorNote = phase
    ? `Licenses can't be changed on a ${phase === "expired" ? "expired" : "cancelled"} subscription.`
    : o.status === "Suspended"
      ? "Licenses can be changed only while the subscription is active."
      : "Assign or remove licenses for individual users on the Users tab.";

  let cancelRow;
  if (phase) {
    cancelRow = (
      <div className="tb-flex" style={{ color: phase === "expired" ? "var(--tb-danger)" : "var(--tb-green)" }} role="status">
        {phase === "expired" ? <WarnIcon /> : <CheckIcon />}
        <div style={{ color: "var(--tb-ink)" }}>
          <div className="tb-t">{phase === "expired" ? "Subscription expired" : "Subscription cancelled"}</div>
          <div className="tb-muted tb-small">
            {phase === "expired" ? `It ended on ${fmtDate(o.termEnd)}. Users no longer have access to premium features.` : "Your account is on the Free plan."}
          </div>
        </div>
      </div>
    );
  } else {
    cancelRow = (
      <>
        <div className="tb-txt">
          <div className="tb-t">Cancel subscription</div>
          <div className="tb-muted tb-small">Your account is downgraded to the Free plan and licenses stop working. This does not uninstall the app.</div>
        </div>
        {canCancel &&
          (canCancelNow ? (
            <button className="tb-btn danger-outline" onClick={() => setCancelOpen(true)}>
              Cancel subscription
            </button>
          ) : isPurchaser ? (
            // The purchaser opened the portal from the Teams tab: cancelling needs a Microsoft sign-in first.
            <a className="tb-btn danger-outline" href={SIGN_IN_URL} title="For your security, confirm with Microsoft sign-in before cancelling.">
              Sign in with Microsoft to cancel
            </a>
          ) : (
            // Only the purchaser may cancel: show the button disabled, with who to contact.
            <div className="tb-flex" style={{ alignItems: "center", gap: 8 }}>
              <BillingAdminInfo id="tb-cancel-locked-tip" text={billingAdminText(o.purchaserName, o.purchaserEmail, "cancel the subscription")} />
              <button className="tb-btn danger-outline" disabled>
                Cancel subscription
              </button>
            </div>
          ))}
      </>
    );
  }

  return (
    <div className="tb-stack tb-overview">
      <Banners o={o} onGoUsers={onGoUsers} />

      <div className="tb-grid">
        <div className="tb-col-main">
          <section className="tb-card tb-pad">
            <div className="tb-row-between" style={{ alignItems: "flex-end" }}>
              <div>
                <h2 className="tb-card-title">Licenses</h2>
                <div className="tb-big">
                  <b>{a}</b>
                  <span>of {L} assigned</span>
                </div>
              </div>
              <button className="tb-link-btn" onClick={onGoUsers}>
                Manage who has a license &rarr;
              </button>
            </div>
            <div className={`tb-bar ${o.overLimitBy > 0 ? "over" : ""}`} role="img" aria-label={`${a} of ${L} licenses assigned`}>
              <i style={{ width: `${pct}%` }} />
            </div>
            <div className="tb-bar-legend">
              <span className="tb-muted">{a} in use</span>
              <span className={`tb-avail ${avail <= 0 ? "none" : ""}`}>{Math.max(0, avail)} available</span>
            </div>
            <div className="tb-editor tb-muted tb-small">{editorNote}</div>
          </section>

          <section className="tb-card tb-rows">
            <div>{cancelRow}</div>
            <div>
              <div className="tb-txt">
                <div className="tb-t">Uninstall {APP_NAME}</div>
                <div className="tb-muted tb-small">Removes the app from your team. This does not cancel your subscription.</div>
              </div>
              <button className="tb-btn" onClick={() => setStepsOpen(true)}>
                Steps to uninstall
              </button>
            </div>
          </section>
        </div>

        <aside className="tb-col-side">
          <section className="tb-card tb-side-pad">
            <h2 className="tb-card-title">Plan</h2>
            <div className="tb-plan">{o.planName}</div>
            <div className="tb-muted tb-small" style={{ marginTop: 2 }}>
              {o.plan ? `${o.plan} · billed through Microsoft` : "Billed through Microsoft"}
            </div>
            <dl className="tb-facts">
              <dt>{phase ? (phase === "expired" ? "Ended on" : "Ends on") : "Renews on"}</dt>
              <dd>{fmtDate(o.termEnd)}</dd>
              <dt>Purchased by</dt>
              <dd>{o.purchaserEmail || "—"}</dd>
              <dt>Purchased on</dt>
              <dd>{fmtDate(o.purchasedOn)}</dd>
              {o.teamCount !== undefined && (
                <>
                  <dt>Teams</dt>
                  <dd>{o.teamCount}</dd>
                </>
              )}
            </dl>
          </section>
        </aside>
      </div>

      {cancelOpen && (
        <CancelDialog
          show={cancelOpen}
          busy={cancelling}
          onKeep={() => setCancelOpen(false)}
          onConfirm={confirmCancel}
          onUninstallSteps={() => {
            setCancelOpen(false);
            setStepsOpen(true);
          }}
        />
      )}
      <UninstallStepsDialog show={stepsOpen} onClose={() => setStepsOpen(false)} />
    </div>
  );
}
