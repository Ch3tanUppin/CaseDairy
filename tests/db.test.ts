import assert from 'node:assert/strict';
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import test from 'node:test';
import type { SQLiteBindValue } from 'expo-sqlite';

import { applicationId, migrate, migrations, schemaVersion } from '@/db/migrations';
import type { CaseInput, HearingInput } from '@/db/models';
import { emptyProfile, repository } from '@/db/repository';

function fixture() {
  const sqlite = new DatabaseSync(':memory:');
  const sqlValue = (value: SQLiteBindValue): SQLInputValue =>
    typeof value === 'boolean' ? Number(value) : value instanceof ArrayBuffer ? new Uint8Array(value) : value;
  const connection = {
    async execAsync(statement: string) { sqlite.exec(statement); },
    async getFirstAsync<T>(statement: string, ...params: SQLiteBindValue[]) {
      return (sqlite.prepare(statement).get(...params.map(sqlValue)) as T | undefined) ?? null;
    },
    async getAllAsync<T>(statement: string, ...params: SQLiteBindValue[]) {
      return sqlite.prepare(statement).all(...params.map(sqlValue)) as T[];
    },
    async runAsync(statement: string, ...params: SQLiteBindValue[]) {
      const result = sqlite.prepare(statement).run(...params.map(sqlValue));
      return { lastInsertRowId: Number(result.lastInsertRowid), changes: Number(result.changes) };
    },
  };
  const db = {
    ...connection,
    async withExclusiveTransactionAsync(action: (db: typeof connection) => Promise<void>) {
      sqlite.exec('BEGIN IMMEDIATE');
      try {
        await action(connection);
        sqlite.exec('COMMIT');
      } catch (error) {
        sqlite.exec('ROLLBACK');
        throw error;
      }
    },
  };
  let sequence = 0;
  return { db, records: repository(db, () => `id-${++sequence}`), close: () => sqlite.close() };
}

const caseInput: CaseInput = {
  title: 'Rao v. State', number: '123', year: '2026', type: 'WP', court: 'High Court of Karnataka',
  bench: 'Court 1', petitioner: 'Rao', respondent: 'State', client: 'Rao', counsel: '', status: 'Active', notes: '',
};
const hearingInput: HearingInput = {
  date: '2026-12-08', time: '10:30', purpose: 'Admission', status: 'Scheduled', location: 'Item 3', outcome: '', next_date: '2026-12-22',
};

test('migrations create a fresh database, and reruns preserve existing data', async (t) => {
  const { db, records, close } = fixture();
  t.after(close);
  await migrate(db);
  await records.saveCase(caseInput);
  await migrate(db);
  assert.equal((await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version'))?.user_version, schemaVersion);
  assert.equal((await db.getFirstAsync<{ application_id: number }>('PRAGMA application_id'))?.application_id, applicationId);
  assert.equal((await records.listCases())[0].title, caseInput.title);
  assert.equal((await db.getAllAsync("SELECT name FROM sqlite_schema WHERE type='table'")).length, 7);
});

test('version 1 upgrades without dropping case data and newer versions are rejected', async (t) => {
  const { db, records, close } = fixture();
  t.after(close);
  await db.execAsync(migrations[0] + 'PRAGMA user_version = 1;');
  const id = await records.saveCase(caseInput);
  await migrate(db);
  assert.equal((await records.getCase(id))?.title, caseInput.title);
  const hearingColumns = await db.getAllAsync<{ name: string }>('PRAGMA table_info(hearings)');
  assert.ok(hearingColumns.some((column) => column.name === 'source_id'));
  assert.ok(hearingColumns.some((column) => column.name === 'auto_next'));
  await db.execAsync(`PRAGMA user_version = ${schemaVersion + 1};`);
  await assert.rejects(migrate(db), /newer version/);
});

test('existing user profiles keep their details and save both registration numbers independently', async (t) => {
  const { db, records, close } = fixture();
  t.after(close);
  await db.execAsync(migrations.slice(0, 3).join('\n') + 'PRAGMA user_version = 3;');
  const legacy = {
    name: 'A. Rao', email: 'rao@example.com', phone: '+91 98765 43210',
    enrolment: 'KAR/123/2026', address: 'Bengaluru', signature: 'advocate.png',
  };
  await db.runAsync(
    'INSERT INTO lawyer_profile (id, name, email, phone, enrolment, address, signature) VALUES (1, ?, ?, ?, ?, ?, ?)',
    legacy.name, legacy.email, legacy.phone, legacy.enrolment, legacy.address, legacy.signature,
  );
  await migrate(db);
  const profile = await records.getProfile();
  assert.deepEqual({ ...profile }, { ...legacy, bar_association_number: '' });
  const updated = { ...profile, bar_association_number: 'BAR/0042-A' };
  await records.saveProfile(updated);
  assert.deepEqual({ ...await records.getProfile() }, updated);
});

test('case search and filters, edits, cascade deletes and retained draft links', async (t) => {
  const { db, records, close } = fixture();
  t.after(close);
  await migrate(db);
  const id = await records.saveCase(caseInput);
  await records.saveCase({ ...caseInput, title: 'Singh v. Union', client: 'Singh', status: 'Stayed' });
  assert.equal((await records.listCases('rao', caseInput.court, 'Active', 'Rao'))[0].id, id);
  assert.equal((await records.listCases('123', '', 'Stayed')).length, 1);
  assert.equal((await records.listCases('%')).length, 0);
  await records.saveCase({ ...caseInput, notes: 'Updated' }, id);
  assert.equal((await records.getCase(id))?.notes, 'Updated');
  await records.saveHearing(id, hearingInput, true);
  await records.addFiles([{ id: 'file', case_id: id, name: 'order.pdf', path: 'order.pdf', category: 'Order', mime: 'application/pdf' }]);
  const content = { courtTitle: '', causeTitle: '', signature: '', includeSignatureImage: false, blocks: [] };
  const draft = await records.saveDraft({ case_id: id, letterhead_id: null, template: 'Application', title: 'Draft', content });
  await records.saveProfile({ ...emptyProfile, name: 'A. Advocate' });
  assert.equal((await records.getProfile()).name, 'A. Advocate');
  assert.deepEqual(await records.deleteCase(id), ['order.pdf']);
  assert.equal(await records.getCase(id), null);
  assert.deepEqual(await records.listHearings(id), []);
  assert.deepEqual(await records.listFiles(id), []);
  assert.equal((await records.getDraft(draft))?.case_id, null);
  assert.deepEqual((await records.getDraft(draft))?.content, content);
});

test('generated hearings are deduplicated, rescheduled and preserved after independent editing', async (t) => {
  const { db, records, close } = fixture();
  t.after(close);
  await migrate(db);
  const id = await records.saveCase(caseInput);
  const source = await records.saveHearing(id, hearingInput, true);
  await records.saveHearing(id, hearingInput, true, source);
  assert.equal((await records.listHearings(id)).length, 2);
  await records.saveHearing(id, { ...hearingInput, next_date: '2026-12-23' }, true, source);
  const next = (await records.listHearings(id)).find((row) => row.source_id === source);
  assert.equal(next?.date, '2026-12-23');
  assert.ok(next);
  await records.saveHearing(id, { ...next, purpose: 'Independent hearing' }, false, next.id);
  await records.saveHearing(id, { ...hearingInput, next_date: '2026-12-24' }, true, source);
  assert.equal((await records.listHearings(id)).length, 3);
  assert.equal((await records.getHearing(next.id))?.purpose, 'Independent hearing');
  assert.equal((await records.getHearing(next.id))?.auto_next, 0);
  await assert.rejects(records.saveHearing(id, { ...hearingInput, date: '2026-02-30' }, true), /valid date/);
  const agenda = await records.agenda('2026-12-23', '2026-12-24');
  assert.deepEqual(agenda.map((row) => row.date), ['2026-12-23', '2026-12-24']);
});

