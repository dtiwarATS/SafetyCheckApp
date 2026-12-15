import type { HomeTab } from "../home/HomeBottomNav";

/** Survives race when HomePanel mounts after navigate emit. */
let pendingHomeTab: HomeTab | null = null;

export function setPendingHomeTab(tab: HomeTab): void {
  pendingHomeTab = tab;
}

export function takePendingHomeTab(): HomeTab | null {
  const tab = pendingHomeTab;
  pendingHomeTab = null;
  return tab;
}
