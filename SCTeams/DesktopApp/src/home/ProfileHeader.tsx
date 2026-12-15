import { useAppStore } from "../stores/appStore";
import { getInitials } from "./utils";

interface ProfileHeaderProps {
  /** When set, shows a back control on the top-left (same row as initials). */
  onBack?: () => void;
}

export function ProfileHeader({ onBack }: ProfileHeaderProps) {
  const pairedDevice = useAppStore((state) => state.pairedDevice);
  const socketConnected = useAppStore((state) => state.socketConnected);

  if (!pairedDevice) {
    return null;
  }

  const initials = getInitials(pairedDevice.userName);
  const presenceLabel = socketConnected ? "Online" : "Offline";

  return (
    <header className="profile-header">
      {onBack ? (
        <button
          type="button"
          className="dashboard-sos-back"
          aria-label="Back"
          onClick={onBack}
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.25"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M15 18l-6-6 6-6" />
          </svg>
        </button>
      ) : (
        <span className="profile-header-spacer" aria-hidden="true" />
      )}
      <div
        className="profile-avatar-wrap"
        title={`${pairedDevice.userName} — ${presenceLabel}`}
        aria-label={`${pairedDevice.userName}, ${presenceLabel}`}
      >
        <div className="profile-avatar" aria-hidden="true">
          {initials}
        </div>
        <span
          className={`presence-dot avatar-dot ${socketConnected ? "online" : "offline"}`}
          aria-hidden="true"
        />
      </div>
    </header>
  );
}
