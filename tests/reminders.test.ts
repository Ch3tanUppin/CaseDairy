import assert from 'node:assert/strict';
import test from 'node:test';

import { defaultReminders, type AgendaEntry } from '@/db/models';
import { planReminders } from '@/features/hearings/schedule';

test('reminder planning uses local dates and changes IDs when a hearing is rescheduled', () => {
  const hearing: AgendaEntry = {
    id: 'hearing', case_id: 'case', case_title: 'Test case', case_number: '1', court: 'Test court', source_id: null, auto_next: 1,
    date: '2026-12-10', time: '07:30', purpose: '', location: '', outcome: '', next_date: '', status: 'Scheduled',
  };
  const settings = { ...defaultReminders, enabled: true };
  const now = new Date(2026, 11, 8, 12);
  const expected = planReminders([hearing], settings, now, 60);
  assert.deepEqual(expected.map((r) => r.at), [new Date(2026, 11, 9, 18).getTime(), new Date(2026, 11, 10, 6, 30).getTime()]);
  assert.notEqual(planReminders([{ ...hearing, time: '09:00' }], settings, now, 60)[1].identifier, expected[1].identifier);
  assert.equal(planReminders([hearing], settings, new Date(2026, 11, 10, 7), 60).length, 0);
  assert.equal(planReminders([hearing], defaultReminders, now, 60).length, 0);
});

