import { File } from 'expo-file-system';
import { printToFileAsync } from 'expo-print';

import { cacheFile, managedFile } from '@/features/files/storage';

import { exportDocx } from './docx';
import { type Artwork, type RenderDocument } from './model';
import { exportPdf } from './pdf';

export async function readArtwork(path: string): Promise<Artwork | undefined> {
  if (!path) return;
  const file = managedFile(path);
  if (!file.exists) throw new Error('A selected logo or signature is missing from local storage.');
  const [data, base64] = await Promise.all([file.bytes(), file.base64()]);
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  if (data.length < 24 || view.getUint32(0) !== 0x89504e47 || view.getUint32(12) !== 0x49484452) {
    throw new Error('The selected logo or signature is not a valid PNG.');
  }
  const width = view.getUint32(16);
  const height = view.getUint32(20);
  if (!width || !height) throw new Error('The selected logo or signature has invalid dimensions.');
  return { data, base64, width, height };
}

export async function writeExport(document: RenderDocument, format: 'pdf' | 'docx') {
  const file = cacheFile(`${document.title.trim().slice(0, 110) || 'CaseDairy draft'}.${format}`);
  if (format === 'pdf') {
    const result = await exportPdf(document, printToFileAsync);
    new File(result.uri).move(file);
  } else {
    file.write(await exportDocx(document));
  }
  return file;
}

