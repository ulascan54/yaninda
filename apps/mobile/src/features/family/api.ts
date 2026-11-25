import { api, type User } from '@/lib/api';

import type {
  CareLink,
  CreatedCode,
  FamilyNotification,
  Occurrence,
  ReminderRule,
  ReminderRuleInput,
  TodayResponse,
} from './types';

const enc = encodeURIComponent;

// --- Bağlantılar (Aşama 2) ---

export const listCareLinks = () => api<CareLink[]>('/care-links');

export const removeCareLink = (linkId: string) =>
  api<void>(`/care-links/${enc(linkId)}`, { method: 'DELETE' });

export const createNewElderInvite = (elderDisplayName: string) =>
  api<CreatedCode & { elder_display_name: string }>('/elder-invites', {
    method: 'POST',
    body: { kind: 'new_elder', elder_display_name: elderDisplayName },
  });

export const createLinkExistingCode = () =>
  api<CreatedCode>('/elder-invites', { method: 'POST', body: { kind: 'link_existing' } });

export const createDeviceLoginCode = (elderId: string) =>
  api<CreatedCode>(`/elders/${enc(elderId)}/login-codes`, { method: 'POST' });

// --- Hatırlatma kuralları (Aşama 3) ---

export const listReminderRules = (elderId: string) =>
  api<ReminderRule[]>(`/elders/${enc(elderId)}/reminder-rules`);

export const createReminderRule = (elderId: string, input: ReminderRuleInput) =>
  api<ReminderRule>(`/elders/${enc(elderId)}/reminder-rules`, { method: 'POST', body: input });

export const updateReminderRule = (ruleId: string, input: Partial<ReminderRuleInput>) =>
  api<ReminderRule>(`/reminder-rules/${enc(ruleId)}`, { method: 'PATCH', body: input });

export const deleteReminderRule = (ruleId: string) =>
  api<void>(`/reminder-rules/${enc(ruleId)}`, { method: 'DELETE' });

// --- Takip ve geçmiş (Aşama 7) ---

export const getElderToday = (elderId: string) =>
  api<TodayResponse>(`/elders/${enc(elderId)}/today`);

export const listElderOccurrences = (elderId: string, from: Date, to: Date) =>
  api<Occurrence[]>(
    `/elders/${enc(elderId)}/occurrences?from=${enc(from.toISOString())}&to=${enc(to.toISOString())}`
  );

export async function listMyNotifications(limit = 50): Promise<FamilyNotification[]> {
  // Sözleşme yanıtın dizi olduğunu varsayıyor; sayfalı bir zarf ({items}) gelirse de çalışsın.
  const body = await api<FamilyNotification[] | { items: FamilyNotification[] }>(
    `/me/notifications?limit=${limit}`
  );
  return Array.isArray(body) ? body : (body?.items ?? []);
}

// --- Profil ---

export const updateMyDisplayName = (displayName: string) =>
  api<User>('/me', { method: 'PATCH', body: { display_name: displayName } });
