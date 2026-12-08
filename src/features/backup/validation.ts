import type { DraftContent, ReminderOptions } from '@/db/models';
import { validTime } from '@/features/hearings/dates';

export function validContent(value: unknown): value is DraftContent {
  if (!value || typeof value !== 'object') return false;
  const content = value as DraftContent;
  return typeof content.courtTitle === 'string' && typeof content.causeTitle === 'string'
    && typeof content.signature === 'string' && typeof content.includeSignatureImage === 'boolean'
    && Array.isArray(content.blocks) && content.blocks.every((block) => block && typeof block.text === 'string'
      && (block.kind === 'clause' || block.kind === 'heading' || block.kind === 'paragraph'));
}
export function validReminders(value: unknown): value is ReminderOptions {
  if (!value || typeof value !== 'object') return false;
  const settings = value as ReminderOptions;
  return typeof settings.enabled === 'boolean' && typeof settings.dayBeforeHour === 'string'
    && typeof settings.morningHour === 'string' && validTime(settings.dayBeforeHour) && validTime(settings.morningHour)
    && Number.isInteger(settings.leadMinutes) && settings.leadMinutes >= 0 && settings.leadMinutes <= 720;
}

