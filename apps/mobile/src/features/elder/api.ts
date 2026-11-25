import { api } from '@/lib/api';

import type { CareLink, ElderUser, InvitePreview, Occurrence } from './types';

/** `GET /me/occurrences?from=&to=` — zamanlar ISO 8601 UTC. */
export function fetchMyOccurrences(range: { from: Date; to: Date }): Promise<Occurrence[]> {
  const query = `from=${encodeURIComponent(range.from.toISOString())}&to=${encodeURIComponent(
    range.to.toISOString()
  )}`;
  return api<Occurrence[]>(`/me/occurrences?${query}`);
}

/** `POST /occurrences/{id}/acknowledge` — idempotent; erken veya iptal edilmişse 409. */
export function acknowledgeOccurrence(id: string): Promise<Occurrence> {
  return api<Occurrence>(`/occurrences/${encodeURIComponent(id)}/acknowledge`, { method: 'POST' });
}

/** `PATCH /me` */
export function updateMe(patch: { lock_screen_details?: boolean }): Promise<ElderUser> {
  return api<ElderUser>('/me', { method: 'PATCH', body: patch });
}

/** `GET /care-links` — yaşlı birey için: kendisini takip eden aile bireyleri. */
export function fetchCareLinks(): Promise<CareLink[]> {
  return api<CareLink[]>('/care-links');
}

/** `DELETE /care-links/{id}` */
export function removeCareLink(id: string): Promise<void> {
  return api<void>(`/care-links/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

/** `POST /elder-invites/preview` — `link_existing` kodu yalnızca oturumu açık yaşlı bireyle önizlenir. */
export function previewInviteCode(code: string): Promise<InvitePreview> {
  return api<InvitePreview>('/elder-invites/preview', { method: 'POST', body: { code } });
}

/** `POST /elder-invites/accept-link` → 201 `CareLink` */
export function acceptLinkCode(code: string): Promise<CareLink> {
  return api<CareLink>('/elder-invites/accept-link', { method: 'POST', body: { code } });
}
