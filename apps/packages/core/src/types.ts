/** Job payloads shared by the API (producer) and the worker (consumer). */

export interface NotificationContent {
  /** SMS text, email plain text, or push body */
  text: string;
  /** Email subject or push title */
  subject?: string;
  html?: string;
}

export interface NotificationJobData {
  notificationId: string;
}

export type PubSubEvent = {
  event: string;
  data: Record<string, unknown>;
};
