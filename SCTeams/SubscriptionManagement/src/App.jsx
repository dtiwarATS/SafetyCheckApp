import React, { useEffect, useRef, useState } from "react";
import Spinner from "react-bootstrap/Spinner";
import { PageLayout } from "./components/PageLayout";
import { ToastProvider } from "./components/Toasts";
import { AuthGate } from "./components/AuthGate";
import { SignInCard } from "./components/SignInCard";
import { Manage } from "./pages/Manage";
import { getTenantLicenses, activateFromMarketplace, cancelTenantSubscription } from "./graph";

const Centered = ({ children }) => <div className="tb-center">{children}</div>;

const ErrorBanner = ({ message }) => (
  <Centered>
    <div className="tb-banner danger" role="alert">
      <span>{message}</span>
    </div>
  </Centered>
);

const CancelledScreen = () => (
  <Centered>
    <h2 className="h4">Your subscription has been cancelled</h2>
    <p className="tb-muted" style={{ maxWidth: 520 }}>
      Your Safety Check bot Premium subscription has been cancelled at your request and your account has been downgraded to the Free Plan.
    </p>
  </Centered>
);

/**
 * Landing page opened from the Microsoft marketplace (?token=). The token only activates the
 * subscription: no data is shown, managing licenses needs a sign-in.
 */
const MarketplaceLanding = ({ token }) => {
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    activateFromMarketplace(token)
      .then((r) => setResult(r.status))
      .catch((e) => setError(e.message));
  }, [token]);

  if (error) return <ErrorBanner message={error} />;
  if (!result) {
    return (
      <Centered>
        <Spinner animation="border" variant="primary" />
        <div className="tb-muted">Activating your subscription…</div>
      </Centered>
    );
  }
  if (result === "unsubscribed") return <CancelledScreen />;
  if (result === "expired") {
    return (
      <SignInCard
        title="Welcome to Safety Check!"
        intro="To manage your subscription and licenses, sign in with your Microsoft work account."
        notice={{
          tone: "info",
          title: "This activation link has expired or was already used",
          body: "If you've just bought Safety Check, your subscription may already be active.",
        }}
      />
    );
  }
  return (
    <SignInCard
      title="Your Safety Check subscription is active"
      intro="Install the Safety Check bot in your team(s), then sign in to assign licenses."
      notice={{ tone: "info", title: "Thanks for subscribing", body: "We've activated your subscription with Microsoft." }}
    />
  );
};

/** Loads and shows the signed-in organization's subscription and licenses. */
const ManageLicenses = ({ session }) => {
  const [data, setData] = useState(null);
  // Who is looking (purchaser? may cancel?). Kept apart from `data`, which license updates replace.
  const [viewer, setViewer] = useState(null);
  const [loadError, setLoadError] = useState("");
  const [notInstalled, setNotInstalled] = useState(false);
  const [cancelled, setCancelled] = useState(false);

  useEffect(() => {
    getTenantLicenses()
      .then((tenantData) => {
        setViewer(tenantData.viewer || null);
        if (!tenantData.isBotInstalledInTeam) setNotInstalled(true);
        else setData(tenantData);
      })
      .catch((e) => {
        // A 401 is handled by AuthGate (back to sign-in).
        if (e.status !== 401) setLoadError(e.message);
      });
  }, []);

  const onCancelSubscription = async () => {
    await cancelTenantSubscription();
    setCancelled(true);
  };

  if (cancelled) return <CancelledScreen />;
  if (loadError) return <ErrorBanner message={loadError} />;
  if (notInstalled) {
    return (
      <div className="tb-overview tb-stack">
        <section className="tb-card tb-pad">
          <h2 className="tb-card-title">To get started</h2>
          <ul className="tb-install-steps">
            <li>Install the Safety Check bot in your team(s).</li>
            <li>Assign your purchased licenses by entering Help in the Safety Check chat window and clicking on the Manage License button.</li>
          </ul>
        </section>
      </div>
    );
  }
  if (!data) {
    return (
      <Centered>
        <Spinner animation="border" variant="primary" />
        <div className="tb-muted">Loading…</div>
      </Centered>
    );
  }
  return (
    <Manage
      data={data}
      onDataChange={setData}
      cancelSubscription={onCancelSubscription}
      canCancelNow={!!viewer?.canCancel}
      isPurchaser={!!viewer?.isPurchaser}
    />
  );
};

// URLSearchParams turns "+" into a space; marketplace tokens can contain "+".
const marketplaceToken = () => {
  const token = new URLSearchParams(window.location.search).get("token");
  return token ? token.replace(/ /g, "+") : null;
};

export default function App() {
  // Read once: the marketplace token is the only query value used outside AuthGate.
  const [token] = useState(marketplaceToken);
  useEffect(() => {
    if (token) window.history.replaceState(null, "", window.location.pathname);
  }, [token]);

  return (
    <ToastProvider>
      <PageLayout>
        {token ? (
          <MarketplaceLanding token={token} />
        ) : (
          <AuthGate>{(session) => <ManageLicenses session={session} />}</AuthGate>
        )}
      </PageLayout>
    </ToastProvider>
  );
}
