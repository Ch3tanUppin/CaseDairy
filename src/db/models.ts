export const caseStatuses = ['Active', 'Stayed', 'Disposed', 'Archived'] as const;
export const hearingStatuses = ['Scheduled', 'Completed', 'Cancelled'] as const;
export const fileCategories = ['Petition', 'Order', 'Affidavit', 'Evidence', 'Other'] as const;
export const alignments = ['left', 'center', 'right'] as const;
export const fonts = ['Serif', 'Sans serif', 'Monospace'] as const;

export type CaseStatus = (typeof caseStatuses)[number];
export type HearingStatus = (typeof hearingStatuses)[number];
export type FileCategory = (typeof fileCategories)[number];
export type Alignment = (typeof alignments)[number];
export type LetterheadFont = (typeof fonts)[number];

export interface CaseInput {
  title: string;
  number: string;
  year: string;
  type: string;
  court: string;
  bench: string;
  petitioner: string;
  respondent: string;
  client: string;
  counsel: string;
  status: CaseStatus;
  notes: string;
}
export interface CaseRecord extends CaseInput {
  id: string;
  updated_at: string;
}

export interface HearingInput {
  date: string;
  time: string;
  purpose: string;
  location: string;
  outcome: string;
  next_date: string;
  status: HearingStatus;
}
export interface Hearing extends HearingInput {
  id: string;
  case_id: string;
  source_id: string | null;
  auto_next: 0 | 1;
}
export interface AgendaEntry extends Hearing {
  case_title: string;
  case_number: string;
  court: string;
}

export interface CaseFile {
  id: string;
  case_id: string;
  name: string;
  path: string;
  mime: string;
  category: FileCategory;
  created_at: string;
}

export interface LawyerProfile {
  name: string;
  enrolment: string;
  bar_association_number: string;
  address: string;
  phone: string;
  email: string;
  signature: string;
}
export interface LetterheadInput {
  name: string;
  heading: string;
  subheading: string;
  court: string;
  logo: string;
  placement: Alignment;
  alignment: Alignment;
  font: LetterheadFont;
  size: number;
  footer: string;
}
export interface Letterhead extends LetterheadInput {
  id: string;
}

export type BlockKind = 'heading' | 'paragraph' | 'clause';
export interface DraftBlock {
  kind: BlockKind;
  text: string;
}
export interface DraftContent {
  courtTitle: string;
  causeTitle: string;
  signature: string;
  includeSignatureImage: boolean;
  blocks: DraftBlock[];
}
export interface Draft {
  id: string;
  case_id: string | null;
  letterhead_id: string | null;
  title: string;
  template: string;
  content: DraftContent;
  updated_at: string;
}
export interface ReminderOptions {
  enabled: boolean;
  dayBeforeHour: string;
  morningHour: string;
  leadMinutes: number;
}
export const defaultReminders: ReminderOptions = {
  enabled: false, dayBeforeHour: '18:00', morningHour: '07:00', leadMinutes: 60,
};

