export interface OrganizationPolicy {
  canExitAgent: boolean;
  canDisableStartup: boolean;
  canTriggerSos: boolean;
  canViewLogs: boolean;
  canChangeSettings: boolean;
  canDelayUpdates: boolean;
  canDismissCriticalAlerts: boolean;
}

export const DEFAULT_ORGANIZATION_POLICY: OrganizationPolicy = {
  canExitAgent: true,
  canDisableStartup: false,
  canTriggerSos: true,
  canViewLogs: true,
  canChangeSettings: true,
  canDelayUpdates: false,
  canDismissCriticalAlerts: false,
};
