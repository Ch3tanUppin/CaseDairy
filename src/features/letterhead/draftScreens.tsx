import { router } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { AppState, Modal, Switch, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';

import { confirm, useAction, useQuery, useStore } from '@/components/store';
import { Button, Card, Empty, Field, Heading, Label, ListRow, optionList, QueryState, Row, Screen, Select } from '@/components/ui';
import type { BlockKind, CaseRecord, Draft, DraftBlock, DraftContent, LawyerProfile, Letterhead } from '@/db/models';
import { composeDocument } from '@/features/export/model';
import { readArtwork, writeExport } from '@/features/export/native';
import { renderHtml } from '@/features/export/pdf';
import { DOCX_MIME, openLocal, shareLocal } from '@/features/files/storage';
import { en } from '@/i18n/en';
import { useTheme } from '@/theme/useTheme';

import { buildDraft, templates } from './templates';

export function DraftsScreen() {
  const { records } = useStore();
  const query = useQuery(useCallback(() => records.listDrafts(), [records]));
  return <Screen top>
    <Heading title="Drafts" detail="Prepare and export your documents."
      action={<Button label="New draft" icon="add" onPress={() => router.push('/draft/new')} />} />
    <Row>
      <Button label="Letterheads" variant="secondary" icon="document-outline" onPress={() => router.push('/letterheads')} />
      <Button label="User profile" variant="secondary" icon="person-outline" onPress={() => router.push('/profile')} />
    </Row>
    {(!query.data || query.error) ? <QueryState error={query.error} retry={query.reload} />
      : query.data.length === 0 ? <Empty title="No drafts yet" detail="Choose a template to begin your first draft." icon="document-text-outline" />
      : query.data.map((row) => <ListRow key={row.id} title={row.title} detail={row.template} icon="document-text-outline"
        onPress={() => router.push({ pathname: '/draft/[id]', params: { id: row.id } })} />)}
    <Label tone="muted">{en.disclaimer}</Label>
  </Screen>;
}

export function DraftScreen({ id, caseId }: { id: string; caseId?: string }) {
  const { records } = useStore();
  const query = useQuery(useCallback(async () => {
    const [cases, letterheads, profile, draft] = await Promise.all([
      records.listCases(), records.listLetterheads(), records.getProfile(),
      id === 'new' ? Promise.resolve(null) : records.getDraft(id),
    ]);
    return { cases, letterheads, profile, draft };
  }, [id, records]));
  if (!query.data || query.error) return <Screen><QueryState error={query.error} retry={query.reload} /></Screen>;
  if (id !== 'new' && !query.data.draft) return <Screen><Empty title="Draft not found" /></Screen>;
  return <DraftForm key={id} {...query.data} caseId={caseId} />;
}

function DraftForm({ cases, letterheads, profile, draft, caseId }: {
  cases: CaseRecord[]; letterheads: Letterhead[]; profile: LawyerProfile; draft: Draft | null; caseId?: string;
}) {
  const { records } = useStore();
  const theme = useTheme();
  const action = useAction();
  const [title, setTitle] = useState(draft?.title ?? templates[0].title);
  const [template, setTemplate] = useState(draft?.template ?? templates[0].title);
  const [linkedCase, setLinkedCase] = useState(draft?.case_id ?? caseId ?? '');
  const [head, setHead] = useState(draft?.letterhead_id ?? '');
  const selected = letterheads.find((row) => row.id === head);
  const [content, setContent] = useState<DraftContent>(() => draft?.content ??
    buildDraft(templates[0], profile, cases.find((row) => row.id === caseId)));
  const [customised, setCustomised] = useState(Boolean(draft));
  const [preview, setPreview] = useState('');
  const [exportOptions, setExportOptions] = useState(false);
  useEffect(() => {
    const state = AppState.addEventListener('change', (value) => {
      if (value === 'background') setPreview('');
    });
    return () => state.remove();
  }, []);
  const blocks = content.blocks;
  const caseOptions = useMemo(() => [{ value: '', label: 'No linked case' },
    ...cases.map((row) => ({ value: row.id, label: row.title }))], [cases]);
  const update = <K extends keyof DraftContent>(key: K, value: DraftContent[K]) => {
    setCustomised(true);
    setContent((old) => ({ ...old, [key]: value }));
  };

  function apply(templateName: string, linkedId: string, letterhead?: Letterhead) {
    const chosen = templates.find((item) => item.title === templateName) ?? templates[0];
    setContent(buildDraft(chosen, profile, cases.find((row) => row.id === linkedId), letterhead));
  }
  function updateBlock(index: number, patch: Partial<DraftBlock>) {
    update('blocks', blocks.map((block, position) => position === index ? { ...block, ...patch } : block));
  }
  function moveBlock(index: number, offset: number) {
    const shifted = [...blocks];
    const target = index + offset;
    [shifted[index], shifted[target]] = [shifted[target], shifted[index]];
    update('blocks', shifted);
  }
  async function document() {
    const [logo, signature] = await Promise.all([
      readArtwork(selected?.logo ?? ''), readArtwork(content.includeSignatureImage ? profile.signature : ''),
    ]);
    return composeDocument(title, content, profile, selected, logo, signature);
  }
  async function deliver(format: 'pdf' | 'docx', mode: 'open' | 'share') {
    const file = await writeExport(await document(), format);
    const mime = format === 'pdf' ? 'application/pdf' : DOCX_MIME;
    await (mode === 'open' ? openLocal(file, mime) : shareLocal(file, mime));
  }
  const leave = () => { if (router.canGoBack()) router.back(); else router.replace('/drafts'); };
  return <Screen>
    <Heading title={draft ? 'Edit draft' : 'New draft'} />
    <Card>
      <Select label="Template" value={template} options={optionList(templates.map((item) => item.title))} onChange={(value) => {
        if (value === template) return;
        const applySelection = () => {
          setTemplate(value);
          if (title === template) setTitle(value);
          apply(value, linkedCase, selected);
        };
        if (customised) confirm('Use a different template?', 'This replaces the draft text with the selected template.', applySelection, 'Use template');
        else applySelection();
      }} />
      <Select label="Linked case" value={linkedCase} options={caseOptions} onChange={(value) => {
        setLinkedCase(value);
        if (!customised) apply(template, value, selected);
      }} />
      <Select label="Letterhead" value={head} options={[{ value: '', label: 'Default lawyer profile' },
        ...letterheads.map((row) => ({ value: row.id, label: row.name }))]} onChange={(value) => {
        setHead(value);
        if (!customised) apply(template, linkedCase, letterheads.find((row) => row.id === value));
      }} />
      <Button label="Fill from template and case" icon="document-text-outline" variant="secondary" onPress={() =>
        confirm('Replace the draft text?', 'The selected template will fill the court heading, cause title, body and signature using current case and profile details.',
          () => apply(template, linkedCase, selected), 'Fill draft')} />
      <Label tone="muted">{en.disclaimer}</Label>
    </Card>
    <Field label="Draft title" value={title} onChangeText={setTitle} />
    <Field label="Court heading" value={content.courtTitle} onChangeText={(value) => update('courtTitle', value)} />
    <Field label="Cause title" value={content.causeTitle} multiline onChangeText={(value) => update('causeTitle', value)} />
    <Label tone="heading">Document body</Label>
    {blocks.map((block, index) => <Card key={index}>
      <Select<BlockKind> label={`Block ${index + 1} type`} value={block.kind}
        options={[{ label: 'Heading', value: 'heading' }, { label: 'Paragraph', value: 'paragraph' }, { label: 'Numbered clause', value: 'clause' }]}
        onChange={(kind) => updateBlock(index, { kind })} />
      <Field label={`Block ${index + 1} text`} value={block.text} multiline onChangeText={(text) => updateBlock(index, { text })} />
      <Row>
        <Button label="Move up" variant="secondary" disabled={index === 0} onPress={() => moveBlock(index, -1)} />
        <Button label="Move down" variant="secondary" disabled={index === blocks.length - 1} onPress={() => moveBlock(index, 1)} />
        <Button label="Remove block" variant="danger" onPress={() => update('blocks', blocks.filter((_, position) => position !== index))} />
      </Row>
    </Card>)}
    <Button label="Add block" icon="add" variant="secondary" onPress={() => update('blocks', [...blocks, { kind: 'paragraph', text: '' }])} />
    <Field label="Signature text" multiline value={content.signature} onChangeText={(value) => update('signature', value)} />
    {!!profile.signature && <Row>
      <View style={{ flex: 1 }}><Label>Include the saved signature image</Label></View>
      <Switch accessibilityLabel="Include the saved signature image" value={content.includeSignatureImage}
        onValueChange={(value) => update('includeSignatureImage', value)} />
    </Row>}
    <Button label={action.busy ? 'Working…' : 'Save draft'} icon="checkmark" disabled={action.busy}
      onPress={() => void action.run(async () => {
        const saved = await records.saveDraft({
          title, content, template, case_id: linkedCase || null, letterhead_id: head || null,
        }, draft?.id);
        if (draft) leave();
        else router.replace({ pathname: '/draft/[id]', params: { id: saved } });
      })} />
    <Row>
      <Button label="Preview draft" icon="eye-outline" variant="secondary" disabled={action.busy}
        onPress={() => void action.run(async () => setPreview(renderHtml(await document())))} />
      <Button label={exportOptions ? 'Hide exports' : 'Export…'} icon="download-outline" variant="secondary" onPress={() => setExportOptions(!exportOptions)} />
    </Row>
    {exportOptions && <Card>
      <Label tone="heading">PDF</Label>
      <Row>
        <Button label="Open PDF" variant="secondary" disabled={action.busy} onPress={() => void action.run(() => deliver('pdf', 'open'))} />
        <Button label="Share PDF" variant="secondary" disabled={action.busy} onPress={() => void action.run(() => deliver('pdf', 'share'))} />
      </Row>
      <Label tone="heading">Editable Word document</Label>
      <Row>
        <Button label="Open DOCX" variant="secondary" disabled={action.busy} onPress={() => void action.run(() => deliver('docx', 'open'))} />
        <Button label="Share DOCX" variant="secondary" disabled={action.busy} onPress={() => void action.run(() => deliver('docx', 'share'))} />
      </Row>
    </Card>}
    {draft && <Button label="Delete draft" variant="danger" disabled={action.busy}
      onPress={() => confirm('Delete draft?', 'The saved draft will be removed from this device.', () => void action.run(async () => {
        await records.deleteDraft(draft.id);
        leave();
      }))} />}
    <Modal visible={Boolean(preview)} animationType="slide" onRequestClose={() => setPreview('')}>
      <SafeAreaView style={{ flex: 1, backgroundColor: theme.background }}>
        <View style={{ padding: 12 }}><Button label="Close preview" variant="secondary" onPress={() => setPreview('')} /></View>
        <WebView originWhitelist={['about:blank']} source={{ html: preview }}
          javaScriptEnabled={false} allowFileAccess={false} incognito />
      </SafeAreaView>
    </Modal>
  </Screen>;
}

