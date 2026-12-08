import type { SQLiteBindValue, SQLiteRunResult } from 'expo-sqlite';

import { validDate, validTime } from '@/features/hearings/dates';

import {
  type AgendaEntry, type CaseFile, type CaseInput, type CaseRecord, type Draft, type DraftContent,
  type Hearing, type HearingInput, type LawyerProfile, type Letterhead, type ReminderOptions, defaultReminders,
} from './models';

type Db = {
  getFirstAsync<T>(statement: string, ...params: SQLiteBindValue[]): Promise<T | null>;
  getAllAsync<T>(statement: string, ...params: SQLiteBindValue[]): Promise<T[]>;
  runAsync(statement: string, ...params: SQLiteBindValue[]): Promise<SQLiteRunResult>;
  execAsync(statement: string): Promise<void>;
};
type RepositoryDb = Db & { withExclusiveTransactionAsync(task: (connection: Db) => Promise<void>): Promise<void> };
type Values = Record<string, SQLiteBindValue>;
type DraftRow = Omit<Draft, 'content'> & { content: string };
type Table = keyof typeof columns;

export const columns = {
  cases: 'id title number year type court bench petitioner respondent client counsel status notes updated_at',
  hearings: 'id case_id date time purpose location outcome next_date status source_id auto_next',
  case_files: 'id case_id name path mime category created_at',
  lawyer_profile: 'id name enrolment bar_association_number address phone email signature',
  letterheads: 'id name heading subheading court logo placement alignment font size footer',
  drafts: 'id case_id letterhead_id title template content updated_at',
  settings: 'key value',
} as const;

export async function put(db: Db, table: Table, values: Values, key = 'id') {
  const allowed = columns[table].split(' ');
  const names = allowed.filter((name) => Object.hasOwn(values, name));
  const assignments = names.filter((name) => name !== key).map((name) => `${name} = excluded.${name}`);
  await db.runAsync(`INSERT INTO ${table} (${names.join(',')})
    VALUES (${names.map(() => '?').join(',')})
    ON CONFLICT (${key}) DO UPDATE SET ${assignments.join(',')}`, ...names.map((name) => values[name]));
}

export const emptyProfile: LawyerProfile = {
  name: '', enrolment: '', bar_association_number: '', address: '', phone: '', email: '', signature: '',
};
const timestamp = () => new Date().toISOString();
const decodeDraft = ({ content, ...row }: DraftRow): Draft => ({ ...row, content: JSON.parse(content) as DraftContent });
const agendaQuery = `SELECT h.*, c.title AS case_title, c.number AS case_number, c.court
  FROM hearings h JOIN cases c ON c.id = h.case_id`;

export function repository(db: RepositoryDb, createId: () => string) {
  return {
    getCase: (id: string) => db.getFirstAsync<CaseRecord>('SELECT * FROM cases WHERE id = ?', id),
    listCases(search = '', court = '', status = '', client = '') {
      const term = search.trim();
      return db.getAllAsync<CaseRecord>(`SELECT * FROM cases
        WHERE (? = '' OR instr(lower(title || ' ' || type || ' ' || number || '/' || year || ' ' || client || ' ' ||
          petitioner || ' ' || respondent || ' ' || court), lower(?)) > 0)
          AND (? = '' OR court = ?) AND (? = '' OR status = ?) AND (? = '' OR client = ?)
        ORDER BY updated_at DESC, id`, term, term, court, court, status, status, client, client);
    },
    async saveCase(input: CaseInput, id = createId()) {
      const title = input.title.trim();
      if (!title || !input.court.trim() || !input.type.trim()) throw new Error('Enter a title, case type and court.');
      if (input.year && !/^\d{4}$/.test(input.year)) throw new Error('Enter a four-digit case year.');
      await put(db, 'cases', { ...input, id, title, court: input.court.trim(), client: input.client.trim(), updated_at: timestamp() });
      return id;
    },
    async deleteCase(id: string) {
      const files: string[] = [];
      await db.withExclusiveTransactionAsync(async (tx) => {
        await tx.execAsync('PRAGMA defer_foreign_keys = ON;');
        files.push(...(await tx.getAllAsync<{ path: string }>('SELECT path FROM case_files WHERE case_id = ?', id)).map((row) => row.path));
        await tx.runAsync('DELETE FROM cases WHERE id = ?', id);
      });
      return files;
    },
    getHearing: (id: string) => db.getFirstAsync<Hearing>('SELECT * FROM hearings WHERE id = ?', id),
    listHearings: (caseId: string) => db.getAllAsync<Hearing>(
      'SELECT * FROM hearings WHERE case_id = ? ORDER BY date DESC, time DESC, id', caseId),
    agenda: (from: string, to: string) => db.getAllAsync<AgendaEntry>(
      `${agendaQuery} WHERE h.date BETWEEN ? AND ? ORDER BY h.date, h.time = '', h.time, h.id`, from, to),
    scheduled: () => db.getAllAsync<AgendaEntry>(
      `${agendaQuery} WHERE h.status = 'Scheduled' AND c.status IN ('Active','Stayed') ORDER BY h.date, h.time, h.id`),
    async saveHearing(caseId: string, input: HearingInput, createNext: boolean, id = createId()) {
      if (!validDate(input.date) || (input.time && !validTime(input.time))) {
        throw new Error('Enter a valid date (YYYY-MM-DD) and time (HH:MM).');
      }
      if (input.next_date && (!validDate(input.next_date) || input.next_date <= input.date)) {
        throw new Error('The next date must be after this hearing.');
      }
      await db.withExclusiveTransactionAsync(async (tx) => {
        const previous = await tx.getFirstAsync<Hearing>('SELECT * FROM hearings WHERE id = ?', id);
        if (previous && previous.case_id !== caseId) throw new Error('This hearing belongs to another case.');
        await put(tx, 'hearings', { ...input, id, case_id: caseId, source_id: null, auto_next: Number(createNext) });
        const generated = await tx.getFirstAsync<Hearing>('SELECT * FROM hearings WHERE source_id = ?', id);
        const shouldCreate = createNext && input.next_date && input.status !== 'Cancelled';
        if (generated && (!shouldCreate || generated.date !== input.next_date)) {
          await tx.runAsync('DELETE FROM hearings WHERE id = ?', generated.id);
        }
        if (!shouldCreate) return;
        const exists = await tx.getFirstAsync('SELECT id FROM hearings WHERE case_id = ? AND date = ? AND status <> ?', caseId, input.next_date, 'Cancelled');
        if (exists) return;
        await put(tx, 'hearings', {
          id: createId(), case_id: caseId, date: input.next_date, time: '', purpose: 'Next hearing',
          location: '', outcome: '', next_date: '', status: 'Scheduled', source_id: id, auto_next: 1,
        });
      });
      return id;
    },
    deleteHearing: (id: string) => db.runAsync('DELETE FROM hearings WHERE id = ?', id),
    listFiles: (caseId: string) => db.getAllAsync<CaseFile>(
      'SELECT * FROM case_files WHERE case_id = ? ORDER BY created_at DESC, id', caseId),
    async addFiles(rows: Omit<CaseFile, 'created_at'>[]) {
      await db.withExclusiveTransactionAsync(async (tx) => {
        for (const row of rows) await put(tx, 'case_files', { ...row, created_at: timestamp() });
      });
    },
    renameFile: (id: string, name: string, category: CaseFile['category']) =>
      db.runAsync('UPDATE case_files SET name = ?, category = ? WHERE id = ?', name, category, id),
    deleteFile: (id: string) => db.runAsync('DELETE FROM case_files WHERE id = ?', id),
    getProfile: async () => await db.getFirstAsync<LawyerProfile>(
      'SELECT name, enrolment, bar_association_number, address, phone, email, signature FROM lawyer_profile WHERE id = 1') ?? emptyProfile,
    saveProfile: (profile: LawyerProfile) => put(db, 'lawyer_profile', { ...profile, id: 1 }),
    listLetterheads: () => db.getAllAsync<Letterhead>('SELECT * FROM letterheads ORDER BY name COLLATE NOCASE, id'),
    getLetterhead: (id: string) => db.getFirstAsync<Letterhead>('SELECT * FROM letterheads WHERE id = ?', id),
    async saveLetterhead(input: Omit<Letterhead, 'id'>, id = createId()) {
      if (!input.name.trim()) throw new Error('Name this letterhead.');
      await put(db, 'letterheads', { ...input, id, name: input.name.trim() });
      return id;
    },
    deleteLetterhead: (id: string) => db.runAsync('DELETE FROM letterheads WHERE id = ?', id),
    async listDrafts(caseId?: string) {
      const rows = caseId
        ? await db.getAllAsync<DraftRow>('SELECT * FROM drafts WHERE case_id = ? ORDER BY updated_at DESC', caseId)
        : await db.getAllAsync<DraftRow>('SELECT * FROM drafts ORDER BY updated_at DESC');
      return rows.map(decodeDraft);
    },
    async getDraft(id: string) {
      const row = await db.getFirstAsync<DraftRow>('SELECT * FROM drafts WHERE id = ?', id);
      return row ? decodeDraft(row) : null;
    },
    async saveDraft(input: Omit<Draft, 'id' | 'updated_at'>, id = createId()) {
      if (!input.title.trim()) throw new Error('Enter a draft title.');
      await put(db, 'drafts', { ...input, id, title: input.title.trim(), content: JSON.stringify(input.content), updated_at: timestamp() });
      return id;
    },
    deleteDraft: (id: string) => db.runAsync('DELETE FROM drafts WHERE id = ?', id),
    async getReminders(): Promise<ReminderOptions> {
      const row = await db.getFirstAsync<{ value: string }>("SELECT value FROM settings WHERE key = 'reminders'");
      return row ? JSON.parse(row.value) as ReminderOptions : defaultReminders;
    },
    saveReminders: (value: ReminderOptions) => put(db, 'settings', { key: 'reminders', value: JSON.stringify(value) }, 'key'),
  };
}
export type Repository = ReturnType<typeof repository>;

