import type { Match } from './types';

export type MatchAction =
  | { kind: 'join' }
  | { kind: 'waitlist' }
  | { kind: 'joined' }
  | { kind: 'waiting' }
  | { kind: 'opens_later'; ms: number }
  | { kind: 'finished' }
  | { kind: 'cancelled' };

/** ما الذي يستطيع اللاعب فعله الآن مع هذه المباراة — مصدر واحد للبطاقة وصفحة المباراة */
export function matchAction(m: Pick<Match, 'my_status' | 'registration_opens_at' | 'ends_at' | 'joined_count' | 'max_players'> & { status?: Match['status'] }, now: number): MatchAction {
  if (m.status === 'cancelled') return { kind: 'cancelled' };
  if (new Date(m.ends_at).getTime() <= now) return { kind: 'finished' };
  if (m.my_status === 'joined') return { kind: 'joined' };
  if (m.my_status === 'waitlist') return { kind: 'waiting' };
  if (m.registration_opens_at) {
    const ms = new Date(m.registration_opens_at).getTime() - now;
    if (ms > 0) return { kind: 'opens_later', ms };
  }
  return m.joined_count < m.max_players ? { kind: 'join' } : { kind: 'waitlist' };
}

/** الانسحاب مسموح لحد 6 ساعات قبل المباراة (الشروط والأحكام، البند 4) */
export const WITHDRAW_CUTOFF_MS = 6 * 3600_000;
/** «تراجع» مباشرة بعد الانضمام يبقى مسموح هالمدة حتى لو المباراة قريبة */
export const UNDO_GRACE_MS = 10 * 60_000;

/**
 * هل يكدر اللاعب ينسحب؟ قائمة الانتظار دائماً، والمنضم لحد 6 ساعات قبل البداية
 * (أو خلال 10 دقايق من انضمامه، للتراجع عن ضغطة غلط).
 */
export function canWithdraw(startsAt: string, status: 'joined' | 'waitlist' | string, joinedAt: string | null | undefined, now: number): boolean {
  if (status === 'waitlist') return true;
  if (status !== 'joined') return false;
  if (new Date(startsAt).getTime() - now >= WITHDRAW_CUTOFF_MS) return true;
  return !!joinedAt && now - new Date(joinedAt).getTime() <= UNDO_GRACE_MS;
}

export const WITHDRAW_CLOSED_MSG = 'الانسحاب متاح لحد 6 ساعات قبل المباراة بس — تواصل ويّا الإدارة إذا عندك ظرف';
