export type HomeTab = "dashboard" | "chat";

interface HomeBottomNavProps {
  activeTab: HomeTab;
  onTabChange: (tab: HomeTab) => void;
}

export function HomeBottomNav({
  activeTab,
  onTabChange,
}: HomeBottomNavProps) {
  return (
    <nav className="home-bottom-nav" aria-label="Main">
      <button
        type="button"
        className={
          activeTab === "dashboard"
            ? "home-bottom-nav-tab home-bottom-nav-tab-active"
            : "home-bottom-nav-tab"
        }
        aria-current={activeTab === "dashboard" ? "page" : undefined}
        onClick={() => onTabChange("dashboard")}
      >
        <span className="home-bottom-nav-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="22" height="22" fill="none">
            <path
              d="M4 10.5L12 4l8 6.5V20a1 1 0 0 1-1 1h-5v-6H10v6H5a1 1 0 0 1-1-1v-9.5z"
              stroke="currentColor"
              strokeWidth="1.75"
              strokeLinejoin="round"
            />
          </svg>
        </span>
        <span className="home-bottom-nav-label">Dashboard</span>
      </button>

      <button
        type="button"
        className={
          activeTab === "chat"
            ? "home-bottom-nav-tab home-bottom-nav-tab-active"
            : "home-bottom-nav-tab"
        }
        aria-current={activeTab === "chat" ? "page" : undefined}
        onClick={() => onTabChange("chat")}
      >
        <span className="home-bottom-nav-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="22" height="22" fill="none">
            <path
              d="M5 6.5A2.5 2.5 0 0 1 7.5 4h9A2.5 2.5 0 0 1 19 6.5v7a2.5 2.5 0 0 1-2.5 2.5H11l-4 3v-3H7.5A2.5 2.5 0 0 1 5 13.5v-7z"
              stroke="currentColor"
              strokeWidth="1.75"
              strokeLinejoin="round"
            />
          </svg>
        </span>
        <span className="home-bottom-nav-label">Chat</span>
      </button>
    </nav>
  );
}
