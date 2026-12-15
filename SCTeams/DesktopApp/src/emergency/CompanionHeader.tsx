import safetyCheckLogo from "../assets/safety-check-logo.png";

export function CompanionHeader() {
  return (
    <div className="companion-header">
      <img
        className="companion-logo"
        src={safetyCheckLogo}
        alt=""
        aria-hidden="true"
      />
      <span className="companion-brand">Safety Check</span>
    </div>
  );
}
