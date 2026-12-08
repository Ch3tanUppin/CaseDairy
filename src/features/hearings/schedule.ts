import type { AgendaEntry, ReminderOptions } from '@/db/models';

import { addDays } from './dates';

export function planReminders(hearings: AgendaEntry[], options: ReminderOptions, now: Date, limit: number) {
  if (!options.enabled) return [];
  return hearings.flatMap((hearing) => {
    const previous = new Date(`${addDays(hearing.date, -1)}T${options.dayBeforeHour}:00`);
    const morning = new Date(`${hearing.date}T${options.morningHour}:00`);
    const start = hearing.time ? new Date(`${hearing.date}T${hearing.time}:00`).getTime() : undefined;
    const morningAt = start === undefined ? morning.getTime()
      : Math.min(morning.getTime(), start - options.leadMinutes * 60_000);
    // Keep the morning notification on the hearing day when the hearing starts very early.
    const midnight = new Date(`${hearing.date}T00:00:00`).getTime();
    const times = [
      { kind: 'previous', at: previous.getTime() },
      { kind: 'morning', at: Math.max(midnight, morningAt) },
    ];
    return times.filter(({ at }) => at > now.getTime() && (start === undefined || at < start)).map(({ kind, at }) => ({
      identifier: `casedairy-hearing-${hearing.id}-${kind}-${at}`,
      at, kind, hearingId: hearing.id, caseId: hearing.case_id,
    }));
  }).sort((a, b) => a.at - b.at || a.identifier.localeCompare(b.identifier)).slice(0, limit);
}

