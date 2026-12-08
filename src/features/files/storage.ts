import { randomUUID } from 'expo-crypto';
import * as DocumentPicker from 'expo-document-picker';
import { Directory, File, Paths } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import * as Sharing from 'expo-sharing';

import type { CaseFile, FileCategory } from '@/db/models';
import type { Repository } from '@/db/repository';

import { attachments } from './paths';

export const DOCX_MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const mimeTypes: Record<string, string> = {
  pdf: 'application/pdf', doc: 'application/msword', docx: DOCX_MIME,
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif',
  webp: 'image/webp', heic: 'image/heic', heif: 'image/heif', bmp: 'image/bmp',
  tif: 'image/tiff', tiff: 'image/tiff', avif: 'image/avif',
};
export type PickedFile = { uri: string; name: string; mimeType?: string };
export const safePath = (path: string) => /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\.[a-z0-9]{2,5}$/.test(path);
const extension = (name: string) => name.toLowerCase().split('.').pop() ?? '';

export function managedFile(path: string): File {
  if (!safePath(path)) throw new Error('The saved file path is invalid.');
  return new File(attachments, path);
}

export function removeManagedFile(path: string) {
  if (!path) return;
  try {
    const file = managedFile(path);
    if (file.exists) file.delete();
  } catch {
    // A missing or inaccessible blob must not undo the database change.
  }
}

export function cacheFile(name: string) {
  const folder = new Directory(Paths.cache, 'outgoing', randomUUID());
  folder.create({ intermediates: true });
  const clean = name.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').replace(/^\.+/, '').trim().slice(0, 140);
  return new File(folder, clean || 'CaseDairy document');
}

export async function pickDocuments() {
  const result = await DocumentPicker.getDocumentAsync({
    type: ['application/pdf', 'application/msword', DOCX_MIME, 'image/*'],
    multiple: true, copyToCacheDirectory: true,
  });
  return result.canceled ? [] : result.assets;
}

export async function pickPhotos(multiple = false) {
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'], allowsMultipleSelection: multiple, quality: 1,
  });
  return result.canceled ? [] : result.assets;
}

export async function createArtwork(asset: ImagePicker.ImagePickerAsset) {
  const context = ImageManipulator.manipulate(asset.uri);
  if (Math.max(asset.width, asset.height) > 800) {
    context.resize(asset.width >= asset.height ? { width: 800 } : { height: 800 });
  }
  const image = await context.renderAsync();
  const saved = await image.saveAsync({ format: SaveFormat.PNG });
  const file = new File(saved.uri);
  const path = `${randomUUID()}.png`;
  try {
    file.copy(managedFile(path));
    return path;
  } catch (error) {
    removeManagedFile(path);
    throw error;
  } finally {
    if (file.exists) file.delete();
  }
}

export async function attachFiles(records: Repository, caseId: string, category: FileCategory, selected: PickedFile[]) {
  const rows: Omit<CaseFile, 'created_at'>[] = [];
  try {
    for (const item of selected) {
      const extFromName = extension(item.name);
      const ext = Object.hasOwn(mimeTypes, extFromName) ? extFromName
        : Object.keys(mimeTypes).find((key) => mimeTypes[key] === item.mimeType);
      if (!ext) throw new Error(`Unsupported file type: ${item.name}`);
      const id = randomUUID();
      const path = `${id}.${ext}`;
      const name = item.name.trim() || `Attachment.${ext}`;
      rows.push({ id, name, path, mime: mimeTypes[ext], case_id: caseId, category });
      new File(item.uri).copy(managedFile(path));
    }
    await records.addFiles(rows);
  } catch (error) {
    rows.forEach((row) => removeManagedFile(row.path));
    throw error;
  }
}

export async function shareLocal(file: File, mimeType: string) {
  if (!file.exists) throw new Error('This file is missing from local storage.');
  if (!await Sharing.isAvailableAsync()) throw new Error('Sharing is unavailable on this device.');
  await Sharing.shareAsync(file.uri, { mimeType });
}

export async function openLocal(file: File, mimeType: string) {
  if (!file.exists) throw new Error('This file is missing from local storage.');
  try {
    if (await file.canPreview({ mimeType })) {
      await file.preview({ mimeType });
      return;
    }
  } catch {
    // The device may lack a viewer for this file type. Offer the system share sheet.
  }
  await shareLocal(file, mimeType);
}

export function namedAttachment(row: CaseFile): File {
  const stored = managedFile(row.path);
  const ext = extension(row.path);
  const name = row.name.trim().slice(0, 120);
  const file = cacheFile(extension(name) === ext ? name : `${name}.${ext}`);
  stored.copy(file);
  return file;
}

