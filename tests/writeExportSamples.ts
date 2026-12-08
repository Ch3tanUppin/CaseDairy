import { mkdir, writeFile } from 'node:fs/promises';

import { exportDocx } from '@/features/export/docx';
import { exportPdf } from '@/features/export/pdf';

import { example } from './exportFixture';

async function writeSamples() {
  const target = process.argv[2] ?? 'dist/export-samples';
  await mkdir(target, { recursive: true });
  await Promise.all([
    exportPdf(example, ({ html }) => writeFile(`${target}/sample.html`, html)),
    exportDocx(example).then((bytes) => writeFile(`${target}/sample.docx`, bytes)),
  ]);
}

void writeSamples().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});

