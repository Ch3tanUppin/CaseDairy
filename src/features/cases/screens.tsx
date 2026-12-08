import { useCallback, useState } from 'react';
import { router } from 'expo-router';
import { View } from 'react-native';

import { confirm, useAction, useQuery, useStore } from '@/components/store';
import { Button, Card, Empty, Field, Heading, Label, ListRow, optionList, QueryState, Row, Screen, Select } from '@/components/ui';
import { caseStatuses, type CaseInput, type CaseRecord } from '@/db/models';
import { CaseFiles } from '@/features/files/CaseFiles';
import { removeManagedFile } from '@/features/files/storage';
import { formatDate, formatTime } from '@/features/hearings/dates';
import { refreshReminders } from '@/features/hearings/reminders';
import { courtPresets } from '@/features/letterhead/courts';

const caseTypes = ['SLP', 'WP', 'Crl.A', 'CS', 'Appeal', 'Other'];
const initial: CaseInput = {
  title: '', number: '', year: String(new Date().getFullYear()), type: 'WP', court: '',
  bench: '', petitioner: '', respondent: '', client: '', counsel: '', status: 'Active', notes: '',
};

export function caseReference(row: CaseRecord): string {
  return [row.type, row.number && [row.number, row.year].filter(Boolean).join('/')].filter(Boolean).join(' ');
}

export function CasesScreen() {
  const { records } = useStore();
  const [search, setSearch] = useState('');
  const [court, setCourt] = useState('');
  const [client, setClient] = useState('');
  const [status, setStatus] = useState('');
  const [filters, setFilters] = useState(false);
  const results = useQuery(useCallback(() => records.listCases(search, court, status, client), [records, search, court, status, client]));
  const all = useQuery(useCallback(() => records.listCases(), [records]));
  const courtOptions = [...new Set(all.data?.map((row) => row.court))].sort();
  const clientOptions = [...new Set(all.data?.map((row) => row.client).filter(Boolean))].sort();
  const filtered = Boolean(search || court || client || status);
  return <Screen top>
    <Heading title="Cases" detail="Manage your case records." action={<Button label="New case" icon="add" onPress={() => router.push('/case/new')} />} />
    <Field label="Search cases" placeholder="Title, number, client or party" value={search} onChangeText={setSearch} autoCorrect={false} />
    <Row>
      <Button label={filters ? 'Hide filters' : 'Filters'} icon="options-outline" variant="secondary" onPress={() => setFilters(!filters)} />
      {filtered && <Button label="Clear search and filters" variant="secondary" onPress={() => {
        setSearch(''); setStatus(''); setClient(''); setCourt('');
      }} />}
    </Row>
    {filters && <Card>
      <Select label="Court" options={[{ value: '', label: 'All courts' }, ...optionList(courtOptions)]} value={court} onChange={setCourt} />
      <Select label="Status" options={[{ value: '', label: 'All statuses' }, ...optionList(caseStatuses)]} value={status} onChange={setStatus} />
      <Select label="Client" options={[{ value: '', label: 'All clients' }, ...optionList(clientOptions)]} value={client} onChange={setClient} />
    </Card>}
    {(!results.data || results.error) ? <QueryState error={results.error} retry={results.reload} />
      : results.data.length === 0 ? <Empty title={filtered ? 'No matching cases' : 'No cases yet'}
        detail={filtered ? 'Try a different search or clear your filters.' : 'Add a case to start organising hearings and files.'} icon="briefcase-outline" />
      : <>
        <Label tone="label">{results.data.length} {results.data.length === 1 ? 'case' : 'cases'}</Label>
        {results.data.map((row) => <ListRow key={row.id} title={row.title}
          detail={[caseReference(row), row.court, row.status].filter(Boolean).join(' · ')}
          icon="briefcase-outline" onPress={() => router.push({ pathname: '/case/[id]', params: { id: row.id } })} />)}
      </>}
  </Screen>;
}

export function CaseEditor({ id }: { id?: string }) {
  const { records } = useStore();
  const query = useQuery(useCallback(() => id ? records.getCase(id) : Promise.resolve(initial), [id, records]));
  if (!query.data || query.error) return <Screen>{query.data === null && !query.error
    ? <Empty title="Case not found" />
    : <QueryState error={query.error} retry={query.reload} />}</Screen>;
  return <CaseForm key={id ?? 'new'} existing={query.data} id={id} />;
}

function CaseForm({ id, existing }: { id?: string; existing: CaseInput }) {
  const { records } = useStore();
  const [input, setInput] = useState(existing);
  const [courtMode, setCourtMode] = useState(() => courtPresets.some((preset) => preset.value === existing.court)
    ? existing.court : existing.court.includes('District Court') ? 'District Court' : 'Other court');
  const [typeMode, setTypeMode] = useState(caseTypes.includes(existing.type) ? existing.type : 'Other');
  const action = useAction();
  const update = <K extends keyof CaseInput>(key: K, value: CaseInput[K]) => setInput((previous) => ({ ...previous, [key]: value }));
  return <Screen>
    <Heading title={id ? 'Edit case' : 'New case'} />
    <Field label="Case title" value={input.title} placeholder="For example, Rao v. State" onChangeText={(value) => update('title', value)} />
    <Row>
      <View style={{ flex: 2, minWidth: 120 }}><Field label="Case number" value={input.number} onChangeText={(value) => update('number', value)} /></View>
      <View style={{ flex: 1, minWidth: 95 }}><Field label="Year" value={input.year} keyboardType="number-pad" maxLength={4} onChangeText={(value) => update('year', value)} /></View>
    </Row>
    <Select label="Case type" value={typeMode} options={optionList(caseTypes)} onChange={(value) => {
      setTypeMode(value); update('type', value);
    }} />
    {typeMode === 'Other' && <Field label="Custom case type" value={input.type} onChangeText={(value) => update('type', value)} />}
    <Select label="Court" value={courtMode} options={[...courtPresets, ...optionList(['District Court', 'Other court'])]} onChange={(value) => {
      setCourtMode(value); update('court', value === 'Other court' ? '' : value);
    }} />
    {(courtMode === 'Other court' || courtMode === 'District Court') &&
      <Field label="Court name and location" value={input.court} onChangeText={(value) => update('court', value)} />}
    <Field label="Bench or judge" value={input.bench} onChangeText={(value) => update('bench', value)} />
    <Field label="Petitioner / claimant" value={input.petitioner} onChangeText={(value) => update('petitioner', value)} />
    <Field label="Respondent / defendant" value={input.respondent} onChangeText={(value) => update('respondent', value)} />
    <Field label="Client" value={input.client} onChangeText={(value) => update('client', value)} />
    <Field label="Opposing counsel" value={input.counsel} onChangeText={(value) => update('counsel', value)} />
    <Select label="Status" value={input.status} options={optionList(caseStatuses)} onChange={(value) => update('status', value)} />
    <Field label="Notes" value={input.notes} multiline onChangeText={(value) => update('notes', value)} />
    <Button label={action.busy ? 'Saving…' : 'Save case'} icon="checkmark" disabled={action.busy} onPress={() => void action.run(async () => {
      const savedId = await records.saveCase(input, id);
      await refreshReminders(records);
      if (id) router.back();
      else router.replace({ pathname: '/case/[id]', params: { id: savedId } });
    })} />
  </Screen>;
}

export function CaseDetail({ id }: { id: string }) {
  const { records } = useStore();
  const query = useQuery(useCallback(async () => {
    const [record, hearings, files, drafts] = await Promise.all([
      records.getCase(id), records.listHearings(id), records.listFiles(id), records.listDrafts(id),
    ]);
    return { record, hearings, files, drafts };
  }, [records, id]));
  const action = useAction();
  if (!query.data || query.error) return <Screen><QueryState error={query.error} retry={query.reload} /></Screen>;
  const { record, hearings, files, drafts } = query.data;
  if (!record) return <Screen><Empty title="Case not found" /></Screen>;
  const details = [
    ['Bench or judge', record.bench], ['Petitioner / claimant', record.petitioner],
    ['Respondent / defendant', record.respondent], ['Client', record.client], ['Opposing counsel', record.counsel],
  ];
  return <Screen>
    <Heading title={record.title} detail={[caseReference(record), record.status].filter(Boolean).join(' · ')} />
    <Card>
      <Label tone="heading">{record.court}</Label>
      {details.filter(([, value]) => value).map(([name, value]) =>
        <View key={name}><Label tone="label">{name}</Label><Label>{value}</Label></View>)}
      {!!record.notes && <View><Label tone="label">Notes</Label><Label>{record.notes}</Label></View>}
      <Row><Button label="Edit case" icon="create-outline" variant="secondary"
        onPress={() => router.push({ pathname: '/case/[id]/edit', params: { id } })} /></Row>
    </Card>
    <Row>
      <View style={{ flex: 1 }}><Label tone="heading">Hearings</Label></View>
      <Button label="Add hearing" icon="add" onPress={() => router.push({ pathname: '/case/[id]/hearing/[hearingId]', params: { id, hearingId: 'new' } })} />
    </Row>
    {hearings.length === 0 && <Empty title="No hearings entered" icon="calendar-outline" />}
    {hearings.map((hearing) => <ListRow key={hearing.id} title={hearing.purpose || 'Hearing'} icon="calendar-outline"
      detail={`${formatDate(hearing.date)} · ${formatTime(hearing.time)} · ${hearing.status}`}
      onPress={() => router.push({ pathname: '/case/[id]/hearing/[hearingId]', params: { id, hearingId: hearing.id } })} />)}
    <CaseFiles caseId={id} files={files} reload={query.reload} />
    <Row>
      <View style={{ flex: 1 }}><Label tone="heading">Drafts</Label></View>
      <Button label="New draft" icon="add" variant="secondary"
        onPress={() => router.push({ pathname: '/draft/new', params: { caseId: id } })} />
    </Row>
    {drafts.length === 0 && <Empty title="No drafts for this case" icon="document-text-outline" />}
    {drafts.map((draft) => <ListRow key={draft.id} title={draft.title} detail={draft.template} icon="document-text-outline"
      onPress={() => router.push({ pathname: '/draft/[id]', params: { id: draft.id } })} />)}
    <Button label="Delete case" icon="trash-outline" variant="danger" disabled={action.busy}
      onPress={() => confirm('Delete this case?', 'Its hearings and case files will be removed. Drafts will be kept without the case link.',
        () => void action.run(async () => {
          const paths = await records.deleteCase(id);
          paths.forEach(removeManagedFile);
          await refreshReminders(records);
          router.replace('/cases');
        }))} />
  </Screen>;
}

