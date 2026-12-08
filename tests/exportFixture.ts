import { readFileSync } from 'node:fs';

import { emptyProfile } from '@/db/repository';
import { composeDocument, type Artwork } from '@/features/export/model';

const data = readFileSync('assets/icon.png');
export const logo: Artwork = { data, base64: data.toString('base64'), width: 1024, height: 1024 };

export const example = composeDocument('Rao & Co. <Draft>', {
  courtTitle: 'IN THE HIGH COURT OF KARNATAKA AT BENGALURU',
  causeTitle: 'WP No. 123 of 2026\nRao … Petitioner\nVersus\nState … Respondent',
  signature: 'A. Rao\nAdvocate',
  includeSignatureImage: true,
  blocks: [
    { kind: 'heading', text: 'APPLICATION' },
    { kind: 'clause', text: 'The applicant, Rao & Co., requests relief.' },
    { kind: 'paragraph', text: 'Filed at Bengaluru.' },
    { kind: 'clause', text: 'The supporting papers are attached.' },
  ],
}, { ...emptyProfile, name: 'A. Rao', address: 'Bengaluru', phone: '555 0100' }, {
  id: 'layout', name: 'Chamber', heading: 'RAO & CO.', subheading: 'Advocates', court: '',
  logo: '', placement: 'right', alignment: 'center', font: 'Serif', size: 12, footer: 'CaseDairy verification sample',
}, logo, logo);

