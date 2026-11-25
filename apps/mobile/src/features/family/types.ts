// Aile tarafının kullandığı API tipleri — docs/api-sozlesmesi.md ile birebir.
// Sözleşmede biçimi tam tanımlanmamış alanlar isteğe bağlı (?) işaretlidir ve savunmacı okunur.

export type NotificationsPermission = 'granted' | 'denied' | 'undetermined';

/** Yakının en son görülen cihazına ait durum (Aşama 5). */
export type ElderStatus = {
  notifications_permission: NotificationsPermission | null;
  last_seen_at: string | null;
};

export type CareLinkUser = {
  id: string;
  display_name: string;
  // Sözleşme: "elder bilgisinde notifications_permission ve last_seen_at" — iki olası yer desteklenir.
  notifications_permission?: NotificationsPermission | null;
  last_seen_at?: string | null;
};

export type CareLink = {
  id: string;
  family_user: CareLinkUser;
  elder_user: CareLinkUser;
  consented_at: string;
  created_at: string;
  elder_status?: ElderStatus | null;
};

export type ReminderKind = 'meal' | 'medication' | 'sleep';

export type ReminderRule = {
  id: string;
  elder_user_id: string;
  kind: ReminderKind;
  title: string;
  note: string | null;
  /** "HH:MM", 24 saat */
  local_time: string;
  /** ISO hafta günleri: 1 = Pzt … 7 = Paz */
  weekdays: number[];
  timezone: string;
  ack_window_minutes: number;
  active: boolean;
  created_at: string;
  updated_at: string;
};

export type ReminderRuleInput = {
  kind: ReminderKind;
  title: string;
  note: string | null;
  local_time: string;
  weekdays: number[];
  timezone: string;
  ack_window_minutes: number;
};

export type OccurrenceStatus =
  | 'scheduled'
  | 'acknowledged'
  | 'missed'
  | 'acknowledged_late'
  | 'cancelled';

export type Occurrence = {
  id: string;
  rule_id: string;
  kind: ReminderKind;
  title: string;
  note: string | null;
  /** "YYYY-MM-DD" — kuralın saat dilimine göre gün */
  local_date: string;
  scheduled_at: string;
  deadline_at: string;
  status: OccurrenceStatus;
  acknowledged_at: string | null;
  missed_at: string | null;
  is_late: boolean;
};

export type TodaySummary = {
  total: number;
  acknowledged: number;
  acknowledged_late: number;
  missed: number;
  pending: number;
};

export type TodayResponse = {
  occurrences: Occurrence[];
  summary: TodaySummary;
};

export type CreatedCode = { code: string; expires_at: string };

export type DeliveryStatus = 'pending' | 'accepted_by_provider' | 'provider_confirmed' | 'failed';

export type NotificationDelivery = {
  id: string;
  status: DeliveryStatus;
  platform?: string | null;
  error?: string | null;
  updated_at?: string | null;
};

/** `GET /me/notifications` kaydı (outbox + cihaz başına teslim durumları). */
export type FamilyNotification = {
  id: string;
  kind: 'missed' | 'late_ack';
  status: string;
  created_at: string;
  elder_user?: { id: string; display_name: string } | null;
  occurrence?: Partial<Occurrence> | null;
  title?: string | null;
  body?: string | null;
  deliveries?: NotificationDelivery[];
};
