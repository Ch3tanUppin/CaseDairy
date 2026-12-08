type Connection = {
  execAsync(statement: string): Promise<void>;
  getFirstAsync<T>(statement: string): Promise<T | null>;
};
type MigrationDatabase = Connection & {
  withExclusiveTransactionAsync(task: (connection: Connection) => Promise<void>): Promise<void>;
};

export const migrations = [
  `
  CREATE TABLE cases (
    id TEXT PRIMARY KEY NOT NULL,
    title TEXT NOT NULL, number TEXT NOT NULL, year TEXT NOT NULL, type TEXT NOT NULL,
    court TEXT NOT NULL, bench TEXT NOT NULL, petitioner TEXT NOT NULL, respondent TEXT NOT NULL,
    client TEXT NOT NULL, counsel TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('Active','Stayed','Disposed','Archived')),
    notes TEXT NOT NULL, updated_at TEXT NOT NULL
  ) STRICT;
  CREATE TABLE hearings (
    id TEXT PRIMARY KEY NOT NULL, case_id TEXT NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
    date TEXT NOT NULL, time TEXT NOT NULL, purpose TEXT NOT NULL, location TEXT NOT NULL,
    outcome TEXT NOT NULL, next_date TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('Scheduled','Completed','Cancelled'))
  ) STRICT;
  CREATE TABLE case_files (
    id TEXT PRIMARY KEY NOT NULL, case_id TEXT NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
    name TEXT NOT NULL, path TEXT NOT NULL UNIQUE, mime TEXT NOT NULL,
    category TEXT NOT NULL CHECK (category IN ('Petition','Order','Affidavit','Evidence','Other')),
    created_at TEXT NOT NULL
  ) STRICT;
  CREATE TABLE lawyer_profile (
    id INTEGER PRIMARY KEY CHECK (id = 1), name TEXT NOT NULL, enrolment TEXT NOT NULL,
    address TEXT NOT NULL, phone TEXT NOT NULL, email TEXT NOT NULL, signature TEXT NOT NULL
  ) STRICT;
  CREATE TABLE letterheads (
    id TEXT PRIMARY KEY NOT NULL, name TEXT NOT NULL, heading TEXT NOT NULL,
    subheading TEXT NOT NULL, court TEXT NOT NULL, logo TEXT NOT NULL,
    placement TEXT NOT NULL CHECK (placement IN ('left','center','right')),
    alignment TEXT NOT NULL CHECK (alignment IN ('left','center','right')),
    font TEXT NOT NULL CHECK (font IN ('Serif','Sans serif','Monospace')),
    size INTEGER NOT NULL CHECK (size BETWEEN 10 AND 16), footer TEXT NOT NULL
  ) STRICT;
  CREATE TABLE drafts (
    id TEXT PRIMARY KEY NOT NULL, case_id TEXT REFERENCES cases(id) ON DELETE SET NULL,
    letterhead_id TEXT REFERENCES letterheads(id) ON DELETE SET NULL,
    title TEXT NOT NULL, template TEXT NOT NULL, content TEXT NOT NULL CHECK (json_valid(content)),
    updated_at TEXT NOT NULL
  ) STRICT;
  CREATE TABLE settings (key TEXT PRIMARY KEY NOT NULL, value TEXT NOT NULL) STRICT;
  `,
  `
  ALTER TABLE hearings ADD COLUMN source_id TEXT REFERENCES hearings(id) ON DELETE SET NULL;
  CREATE INDEX hearings_case_date ON hearings(case_id, date, time);
  CREATE INDEX hearings_date ON hearings(date, time);
  CREATE UNIQUE INDEX hearings_generated_source ON hearings(source_id) WHERE source_id IS NOT NULL;
  CREATE INDEX case_files_case ON case_files(case_id);
  CREATE INDEX drafts_case ON drafts(case_id);
  CREATE INDEX drafts_letterhead ON drafts(letterhead_id);
  CREATE INDEX cases_filters ON cases(court, status, client);
  `,
  `
  ALTER TABLE hearings ADD COLUMN auto_next INTEGER NOT NULL DEFAULT 1 CHECK (auto_next IN (0, 1));
  `,
  `
  ALTER TABLE lawyer_profile ADD COLUMN bar_association_number TEXT NOT NULL DEFAULT '';
  `,
] as const;
export const schemaVersion = migrations.length;
export const applicationId = 0x43415345;

export async function migrate(db: MigrationDatabase) {
  const version = (await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version'))?.user_version ?? 0;
  if (version > schemaVersion) throw new Error('This database requires a newer version of CaseDairy.');
  await db.execAsync('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
  if (version === schemaVersion) return;
  await db.withExclusiveTransactionAsync(async (tx) => {
    for (let index = version; index < schemaVersion; index++) {
      await tx.execAsync(migrations[index]);
    }
    await tx.execAsync(`PRAGMA application_id = ${applicationId}; PRAGMA user_version = ${schemaVersion};`);
  });
}

