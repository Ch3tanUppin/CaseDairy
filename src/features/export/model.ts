import type { Alignment, DraftContent, LawyerProfile, Letterhead } from '@/db/models';
import { en } from '@/i18n/en';

export interface Artwork {
  data: Uint8Array;
  base64: string;
  width: number;
  height: number;
}
export interface RenderDocument {
  title: string;
  content: DraftContent;
  header: { name: string; details: string; logo?: Artwork; logoAlignment: Alignment; alignment: Alignment };
  signature?: Artwork;
  footer: string;
  font: string;
  size: number;
}
export const disclaimer = en.disclaimer;

export function composeDocument(title: string, content: DraftContent, profile: LawyerProfile, letterhead?: Letterhead,
  logo?: Artwork, signature?: Artwork): RenderDocument {
  return {
    title, content,
    header: {
      name: letterhead?.heading || profile.name,
      details: [letterhead?.subheading, profile.address, [profile.phone, profile.email].filter(Boolean).join(' · ')].filter(Boolean).join('\n'),
      logo, logoAlignment: letterhead?.placement ?? 'center', alignment: letterhead?.alignment ?? 'center',
    },
    signature: content.includeSignatureImage ? signature : undefined,
    footer: letterhead?.footer ?? '',
    font: letterhead?.font === 'Sans serif' ? 'Arial' : letterhead?.font === 'Monospace' ? 'Courier New' : 'Times New Roman',
    size: letterhead?.size ?? 12,
  };
}

export function artworkSize(image: Artwork, width: number, height: number) {
  const scale = Math.min(width / image.width, height / image.height, 1);
  return { width: Math.max(1, Math.round(image.width * scale)), height: Math.max(1, Math.round(image.height * scale)) };
}

export function escapeMarkup(text: string) {
  return text.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\uFFFE\uFFFF]/g, '')
    .replace(/[&<>"']/g, (character) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;',
    })[character] ?? character);
}

