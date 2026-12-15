export type NotificationLevel = "information" | "reminder" | "warning" | "critical";

export type DeliveryStatus =
  | "pending"
  | "delivered"
  | "displayed"
  | "clicked"
  | "acknowledged"
  | "expired"
  | "failed";

export interface IncidentNotificationPayload {
  incId: string;
  incTitle: string;
  incTypeId?: number;
  incGuidance?: string;
  helloText?: string;
  messageBody?: string;
  teamId?: string;
  responseOptions?: Array<{ id: number; option: string; color?: string }>;
  responseType?: "buttons" | "dropdown";
  level: NotificationLevel;
  creator?: {
    name: string;
    id?: string;
    email?: string;
  } | null;
  sentAt?: string;
}

export interface NotificationTemplate {
  id: string;
  name: string;
  level: NotificationLevel;
  title: string;
  body: string;
  branding?: {
    logoUrl?: string;
    primaryColor?: string;
    companyName?: string;
  };
}

export const NOTIFICATION_LEVEL_ORDER: NotificationLevel[] = [
  "information",
  "reminder",
  "warning",
  "critical",
];

export function notificationLevelRank(level: NotificationLevel): number {
  return NOTIFICATION_LEVEL_ORDER.indexOf(level);
}
