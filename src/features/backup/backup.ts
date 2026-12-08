import { CryptoDigestAlgorithm, digest, randomUUID } from 'expo-crypto';
import type { File } from 'expo-file-system';
import { backupDatabaseAsync, deserializeDatabaseAsync, openDatabaseAsync, type SQLiteBindValue, type SQLiteDatabase } from 'expo-sqlite';
import JSZip from 'jszip';

import type { Store } from '@/db/database';
import { applicationId, schemaVersion } from '@/db/migrations';
import { columns, put } from '@/db/repository';
import { cacheFile, managedFile, removeManagedFile, safePath } from '@/features/files/storage';
import { localDate, validDate, validTime } from '@/features/hearings/dates';

import { validContent, validReminders } from './validation';

const maxBytes = 128 * 1024 * 1024;
const maxEntries = 5000;
const tableNames = ['cases', 'hearings', 'case_files', 'lawyer_profile', 'letterheads', 'drafts', 'settings'] as const;
type Table = (typeof tableNames)[number];
type Row = Record<string, SQLiteBindValue>;
type Rows = Record<Table, Row[]>;
type Manifest = { format: 'CaseDairy'; version: 1; schema: number; hashes: Record<string, string> };

function invalid(): never {
  throw new Error('This backup is damaged, unsupported, or exceeds the size limit.');
}

async function sha256(bytes: Uint8Array) {
  const copy = Uint8Array.from(bytes);
  return Array.from(new Uint8Array(await digest(CryptoDigestAlgorithm.SHA256, copy)),
    (value) => value.toString(16).padStart(2, '0')).join('');
}

function pathsIn(rows: Pick<Rows, 'case_files' | 'lawyer_profile' | 'letterheads'>) {
  const unique = new Set<string>();
  const entries = [
    ...rows.case_files.map((row) => ({ row, key: 'path' })),
    ...rows.lawyer_profile.map((row) => ({ row, key: 'signature' })),
    ...rows.letterheads.map((row) => ({ row, key: 'logo' })),
  ];
  return entries.flatMap(({ row, key }) => {
    const path = row[key];
    if (path === '' && key !== 'path') return [];
    if (typeof path !== 'string' || !safePath(path) || unique.has(path)) return invalid();
    if (key !== 'path' && !path.endsWith('.png')) return invalid();
    unique.add(path);
    return [{ row, key, path }];
  });
}

async function readRows(db: SQLiteDatabase, version: number): Promise<Rows> {
  const result = {} as Rows;
  for (const table of tableNames) {
    const projection = columns[table].split(' ').map((name) => {
      if (name === 'source_id' && version === 1) return 'NULL AS source_id';
      if (name === 'auto_next' && version < 3) return '1 AS auto_next';
      if (name === 'bar_association_number' && version < 4) return "'' AS bar_association_number";
      return name;
    }).join(', ');
    result[table] = await db.getAllAsync<Row>(`SELECT ${projection} FROM "${table}"`);
  }
  return result;
}
async function validateDatabase(db: SQLiteDatabase, schema: number) {
  await db.execAsync('PRAGMA query_only = ON; PRAGMA trusted_schema = OFF;');
  const version = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  const app = await db.getFirstAsync<{ application_id: number }>('PRAGMA application_id');
  if (version?.user_version !== schema || app?.application_id !== applicationId) invalid();
  const actual = await db.getAllAsync<{ name: string; type: string; schema: string }>('PRAGMA table_list');
  if (tableNames.some((name) => !actual.some((entry) => entry.name === name && entry.type === 'table' && entry.schema === 'main'))) invalid();
  const integrity = await db.getFirstAsync<{ quick_check: string }>('PRAGMA quick_check(1)');
  if (integrity?.quick_check !== 'ok') invalid();

  const rows = await readRows(db, schema);
  for (const table of tableNames) {
    for (const row of rows[table]) {
      for (const [key, value] of Object.entries(row)) {
        if (key === 'id' && table === 'lawyer_profile') { if (value !== 1) invalid(); }
        else if (key === 'size') { if (!Number.isInteger(value)) invalid(); }
        else if (key === 'auto_next') { if (value !== 0 && value !== 1) invalid(); }
        else if (key === 'source_id' || (table === 'drafts' && (key === 'case_id' || key === 'letterhead_id'))) {
          if (value !== null && typeof value !== 'string') invalid();
        } else if (typeof value !== 'string') invalid();
      }
    }
  }
  if (rows.hearings.some((row) => !validDate(String(row.date)) || (row.time && !validTime(String(row.time)))
    || (row.next_date && !validDate(String(row.next_date))))) invalid();
  if (rows.drafts.some((row) => !validContent(JSON.parse(String(row.content))))) invalid();
  rows.settings = rows.settings.filter((row) => row.key === 'reminders');
  if (rows.settings.some((row) => !validReminders(JSON.parse(String(row.value))))) invalid();
  return rows;
}

export async function createBackup({ database }: Store) {
  const snapshot = await openDatabaseAsync(':memory:', { useNewConnection: true });
  try {
    return await database.exclusive(async (live) => {
      await backupDatabaseAsync({ sourceDatabase: live, destDatabase: snapshot });
      const databaseBytes = await snapshot.serializeAsync();
      // A serialized image from a WAL database needs standalone journal flags when restored in memory.
      databaseBytes[18] = 1;
      databaseBytes[19] = 1;
      const rows = await readRows(snapshot, schemaVersion);
      const files = pathsIn(rows);
      if (files.length >= maxEntries) invalid();
      const zip = new JSZip();
      const hashes: Record<string, string> = { database: await sha256(databaseBytes) };
      const manifest: Manifest = { format: 'CaseDairy', version: 1, schema: schemaVersion, hashes };
      zip.file('database.sqlite', databaseBytes);
      let total = databaseBytes.length;
      for (const { path } of files) {
        const file = managedFile(path);
        if (!file.exists) throw new Error('An attachment, logo or signature is missing. Replace it before retrying.');
        total += file.size;
        if (total > maxBytes) invalid();
        const data = await file.bytes();
        hashes[path] = await sha256(data);
        zip.file(`files/${path}`, data);
      }
      const metadata = JSON.stringify(manifest);
      if (total + metadata.length > maxBytes) invalid();
      zip.file('manifest.json', metadata);
      const file = cacheFile(`CaseDairy-${localDate()}.zip`);
      const bytes = await zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
      if (bytes.length > maxBytes) invalid();
      file.write(bytes);
      return file;
    });
  } finally {
    await snapshot.closeAsync();
  }
}

function readEntry(entry: JSZip.JSZipObject, budget: { remaining: number }): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    const parts: Uint8Array[] = [];
    let length = 0;
    // JSZip exposes this stream at runtime, but omits the entry method from its types.
    const readable = entry as JSZip.JSZipObject & {
      internalStream(type: 'uint8array'): JSZip.JSZipStreamHelper<Uint8Array>;
    };
    const stream = readable.internalStream('uint8array');
    stream.on('data', (part: Uint8Array) => {
      budget.remaining -= part.length;
      if (budget.remaining < 0) {
        stream.pause();
        reject(new Error('The backup expands beyond the supported size.'));
        return;
      }
      length += part.length;
      parts.push(part);
    }).on('error', reject).on('end', () => {
      const result = new Uint8Array(length);
      let offset = 0;
      for (const part of parts) {
        result.set(part, offset);
        offset += part.length;
      }
      resolve(result);
    }).resume();
  });
}

export async function restoreBackup({ database }: Store, file: File) {
  if (!file.exists || file.size > maxBytes) invalid();
  const archive = await JSZip.loadAsync(await file.bytes());
  if (Object.keys(archive.files).length > maxEntries + 3) invalid();
  const meta = archive.file('manifest.json');
  const data = archive.file('database.sqlite');
  if (!meta || !data) return invalid();
  const budget = { remaining: Math.min(maxBytes, 1024 * 1024) };
  const json = await readEntry(meta, budget);
  const manifest = JSON.parse(Array.from(json, (byte) => String.fromCharCode(byte)).join('')) as Manifest;
  if (manifest?.format !== 'CaseDairy' || manifest.version !== 1 || !Number.isInteger(manifest.schema)
    || manifest.schema < 1 || manifest.schema > schemaVersion || !manifest.hashes || typeof manifest.hashes !== 'object') invalid();

  budget.remaining = maxBytes - json.length;
  const databaseBytes = await readEntry(data, budget);
  if (await sha256(databaseBytes) !== manifest.hashes.database) invalid();
  const snapshot = await deserializeDatabaseAsync(databaseBytes, { useNewConnection: true });
  let rows: Rows;
  try {
    rows = await validateDatabase(snapshot, manifest.schema);
  } finally {
    await snapshot.closeAsync();
  }

  const staged: string[] = [];
  const old: string[] = [];
  try {
    const references = pathsIn(rows);
    const expected = new Set(['manifest.json', 'database.sqlite', 'files/', ...references.map(({ path }) => `files/${path}`)]);
    if (Object.entries(archive.files).some(([name, entry]) => !expected.has(name)
      || (entry.unsafeOriginalName !== undefined && entry.unsafeOriginalName !== name))) invalid();
    for (const { path, row, key } of references) {
      const entry = archive.file(`files/${path}`);
      if (!entry) return invalid();
      const content = await readEntry(entry, budget);
      if (await sha256(content) !== manifest.hashes[path]) invalid();
      const stagedPath = `${randomUUID()}.${path.split('.').pop()}`;
      staged.push(stagedPath);
      managedFile(stagedPath).write(content);
      row[key] = stagedPath;
    }

    await database.withExclusiveTransactionAsync(async (db) => {
      const existing = await readRows(db, schemaVersion);
      old.push(...pathsIn(existing).map(({ path }) => path));
      await db.execAsync('PRAGMA defer_foreign_keys = ON;');
      for (const table of [...tableNames].reverse()) await db.runAsync(`DELETE FROM ${table}`);
      for (const table of tableNames) {
        for (const row of rows[table]) await put(db, table, row, table === 'settings' ? 'key' : 'id');
      }
    });
  } catch (error) {
    staged.forEach(removeManagedFile);
    throw error;
  }
  old.forEach(removeManagedFile);
}

