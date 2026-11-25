import type { User } from '@/lib/api';

export type ReminderKind = 'meal' | 'medication' | 'sleep';

export type OccurrenceStatus =
  | 'scheduled'
  | 'acknowledged'
  | 'missed'
  | 'acknowledged_late'
  | 'cancelled';

/** `docs/api-sozlesmesi.md` → Aşama 4 */
export type Occurrence = {
  id: string;
  rule_id: string;
  kind: ReminderKind;
  title: string;
  note: string | null;
  local_date: string;
  scheduled_at: string;
  deadline_at: string;
  status: OccurrenceStatus;
  acknowledged_at: string | null;
  missed_at: string | null;
  is_late: boolean;
};

/** Aşama 5'te `User`'a eklenen alan. Ortak `User` tipi değişene kadar burada genişletilir. */
export type ElderUser = User & { lock_screen_details?: boolean };

export type CareLinkPerson = { id: string; display_name: string };

/** `docs/api-sozlesmesi.md` → Aşama 2 */
export type CareLink = {
  id: string;
  family_user: CareLinkPerson;
  elder_user: CareLinkPerson;
  consented_at: string | null;
  created_at: string;
};

export type InviteKind = 'new_elder' | 'link_existing' | 'device_login';

export type InvitePreview = {
  inviter_display_name: string;
  elder_display_name: string | null;
  expires_at: string;
  kind?: InviteKind;
};
