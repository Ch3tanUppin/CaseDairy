import assert from 'node:assert/strict';
import test from 'node:test';
import JSZip from 'jszip';

import { exportDocx } from '@/features/export/docx';
import { disclaimer } from '@/features/export/model';
import { exportPdf, renderHtml } from '@/features/export/pdf';
import { emptyProfile } from '@/db/repository';
import { buildDraft, templates } from '@/features/letterhead/templates';

import { example, logo } from './exportFixture';

test('PDF export sends the full, escaped structured document to the A4 print adapter', async () => {
  const html = renderHtml(example);
  assert.match(html, /^<!DOCTYPE html>/);
  assert.match(html, /Rao &amp; Co\. &lt;Draft&gt;/);
  assert.match(html, /<h1>IN THE HIGH COURT OF KARNATAKA AT BENGALURU<\/h1>/);
  assert.match(html, /<span>1\.<\/span> The applicant/);
  assert.match(html, /<span>2\.<\/span> The supporting papers/);
  assert.match(html, /data:image\/png;base64,/);
  assert.ok(html.includes(disclaimer));
  const result = await exportPdf(example, async (option) => {
    assert.deepEqual(option, { html, width: 595, height: 842 });
    return { uri: 'sample.pdf' };
  });
  assert.equal(result.uri, 'sample.pdf');
});

test('DOCX is a readable OPC package with editable body, structural numbering, header logo and footer', async () => {
  const bytes = await exportDocx(example);
  assert.deepEqual([...bytes.slice(0, 4)], [0x50, 0x4b, 0x03, 0x04]);
  const zip = await JSZip.loadAsync(bytes, { checkCRC32: true });
  const read = async (name: string) => {
    const part = zip.file(name);
    assert.ok(part, `Missing ${name}`);
    return part.async('string');
  };
  assert.match(await read('[Content_Types].xml'), /document\.main\+xml/);
  assert.match(await read('_rels/.rels'), /Target="word\/document\.xml"/);
  assert.match(await read('word/_rels/document.xml.rels'), /Target="header1.xml"/);
  assert.match(await read('word/_rels/header1.xml.rels'), /Target="media\/logo.png"/);
  assert.match(await read('word/header1.xml'), /r:embed="rIdLogo"/);
  assert.deepEqual(await zip.file('word/media/logo.png')?.async('uint8array'), Uint8Array.from(logo.data));
  const document = await read('word/document.xml');
  assert.match(document, /Rao &amp; Co\., requests relief/);
  assert.match(document, /<w:br\/>/);
  assert.match(document, /<w:headerReference w:type="default" r:id="rIdHeader"/);
  assert.equal(document.match(/<w:numId w:val="1"\/>/g)?.length, 2);
  assert.match(await read('word/numbering.xml'), /w:lvlText w:val="%1\."/);
  assert.ok((await read('word/footer1.xml')).includes(disclaimer));
  assert.match(document, /r:embed="rIdSignature"/);
});

test('DOCX omits image relationships when the document has no artwork', async () => {
  const zip = await JSZip.loadAsync(await exportDocx({ ...example, header: { ...example.header, logo: undefined }, signature: undefined }));
  assert.equal(zip.file('word/media/logo.png'), null);
  assert.equal(zip.file('word/_rels/header1.xml.rels'), null);
  assert.equal(zip.file('word/media/signature.png'), null);
});

test('templates fill case and advocate data and leave prompts for missing information', () => {
  const counsel = { ...emptyProfile, name: 'A. Rao', enrolment: 'KAR/123/2026' };
  const record = {
    id: 'case', title: 'Rao v. State', updated_at: '', number: '123', year: '2026',
    type: 'WP', court: 'High Court of Karnataka', bench: 'Court 1', petitioner: 'Rao',
    respondent: 'State', client: 'Rao', counsel: '', status: 'Active' as const, notes: '',
  };
  for (const template of templates) {
    const draft = buildDraft(template, counsel, record);
    assert.ok(draft.blocks.length);
    assert.doesNotMatch(JSON.stringify(draft), /\{\{/);
    assert.match(draft.signature, /KAR\/123\/2026/);
    assert.equal(draft.includeSignatureImage, false);
    if (template.court) {
      assert.match(draft.courtTitle, /HIGH COURT OF KARNATAKA/);
      assert.match(draft.causeTitle, /No\. 123 of 2026/);
    }
  }
  assert.match(buildDraft(templates[0], emptyProfile).causeTitle, /\[case no\]/);
});

