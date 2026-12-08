import type { CaseRecord, DraftBlock, DraftContent, LawyerProfile, Letterhead } from '@/db/models';

import { courtTitle } from './courts';

type Template = { title: string; court: boolean; blocks: DraftBlock[] };
export const templates: Template[] = [
  { title: 'Application', court: true, blocks: [
    { kind: 'heading', text: 'APPLICATION FOR [RELIEF SOUGHT]' },
    { kind: 'clause', text: 'The applicant, {{client}}, respectfully states the following.' },
    { kind: 'clause', text: '[Set out the material facts and grounds for the relief.]' },
    { kind: 'heading', text: 'Prayer' },
    { kind: 'paragraph', text: 'The applicant requests that this Court [state the precise order sought].' },
  ] },
  { title: 'Affidavit', court: true, blocks: [
    { kind: 'heading', text: 'AFFIDAVIT' },
    { kind: 'clause', text: 'I, {{client}}, residing at [address], solemnly affirm the following.' },
    { kind: 'clause', text: '[State each fact separately and identify the source of any information relied upon.]' },
    { kind: 'heading', text: 'Verification' },
    { kind: 'paragraph', text: 'Verified at [place] on [date]. [State which paragraphs are based on personal knowledge, information or belief.]' },
    { kind: 'paragraph', text: 'Deponent: ____________________\n[Attestation block, where required]' },
  ] },
  { title: 'Vakalatnama', court: true, blocks: [
    { kind: 'heading', text: 'VAKALATNAMA' },
    { kind: 'paragraph', text: 'I/We, {{client}}, appoint {{advocate_name}}, Advocate, enrolment {{enrolment_no}}, to appear and act on my/our behalf in the above matter.' },
    { kind: 'paragraph', text: '[Set out the scope of authority and use the form prescribed for the filing court.]' },
    { kind: 'paragraph', text: 'Place: [place]    Date: [date]\nClient signature(s): ____________________\nAccepted by counsel: ____________________' },
  ] },
  { title: 'Memo of Appearance', court: true, blocks: [
    { kind: 'heading', text: 'MEMO OF APPEARANCE' },
    { kind: 'paragraph', text: 'Please record the appearance of {{advocate_name}}, Advocate, enrolment {{enrolment_no}}, for {{client}} in the above matter.' },
    { kind: 'paragraph', text: 'Address for service: {{chamber_address}}\nContact: {{phone}} / {{email}}\nPlace: [place]    Date: [date]' },
  ] },
  { title: 'Adjournment Application', court: true, blocks: [
    { kind: 'heading', text: 'APPLICATION FOR ADJOURNMENT' },
    { kind: 'clause', text: 'The matter is listed on [hearing date] before {{judge_bench}}.' },
    { kind: 'clause', text: 'The applicant, {{client}}, seeks an adjournment because [state the reason and relevant circumstances].' },
    { kind: 'paragraph', text: 'It is therefore requested that the hearing be adjourned to [proposed date or period].' },
  ] },
  { title: 'Legal Notice', court: false, blocks: [
    { kind: 'heading', text: 'LEGAL NOTICE' },
    { kind: 'paragraph', text: 'Date: [date]\nTo: [recipient name and address]\nSubject: [subject of the notice]' },
    { kind: 'clause', text: 'Under instructions from {{client}}, I address you concerning [identify the matter].' },
    { kind: 'clause', text: '[State the material facts, obligations and alleged breach.]' },
    { kind: 'clause', text: '[Specify what the recipient is asked to do, the deadline and how to respond.]' },
    { kind: 'paragraph', text: '[State any reservation of rights and enclosures as appropriate.]' },
  ] },
];

export function buildDraft(template: Template, profile: LawyerProfile, record?: CaseRecord, letterhead?: Letterhead): DraftContent {
  const court = record?.court || letterhead?.court || '';
  const values: Record<string, string | undefined> = {
    case_no: record?.number, year: record?.year, court_name: court, petitioner: record?.petitioner,
    respondent: record?.respondent, client: record?.client, judge_bench: record?.bench,
    advocate_name: profile.name, enrolment_no: profile.enrolment, chamber_address: profile.address,
    phone: profile.phone, email: profile.email,
  };
  const fill = (input: string) => input.replace(/\{\{(\w+)\}\}/g,
    (_match, key: string) => values[key]?.trim() || `[${key.replace(/_/g, ' ')}]`);
  return {
    courtTitle: template.court ? courtTitle(court) || fill('IN THE {{court_name}}').toUpperCase() : '',
    causeTitle: template.court ? fill(
      `${record?.type ? `${record.type} ` : ''}No. {{case_no}} of {{year}}\n{{petitioner}} … Petitioner / Applicant\nVersus\n{{respondent}} … Respondent`) : '',
    signature: [profile.name || '[Advocate name]', profile.enrolment && `Enrolment No. ${profile.enrolment}`].filter(Boolean).join('\n'),
    includeSignatureImage: false,
    blocks: template.blocks.map((block) => ({ ...block, text: fill(block.text) })),
  };
}

