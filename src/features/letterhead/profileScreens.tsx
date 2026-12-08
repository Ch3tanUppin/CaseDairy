import { router } from 'expo-router';
import type { ImagePickerAsset } from 'expo-image-picker';
import { useCallback, useState } from 'react';
import { Image } from 'react-native';

import { confirm, useAction, useQuery, useStore } from '@/components/store';
import { Button, Card, Empty, Field, Heading, Label, ListRow, optionList, QueryState, Row, Screen, Select } from '@/components/ui';
import { alignments, fonts, type LawyerProfile, type LetterheadInput } from '@/db/models';
import { createArtwork, managedFile, pickPhotos, removeManagedFile } from '@/features/files/storage';

import { courtPresets } from './courts';

type ArtworkState = { useSaved: boolean; picked?: ImagePickerAsset };
function ArtworkField({ path, state, onChange, name }: {
  path: string; state: ArtworkState; onChange: (value: ArtworkState) => void; name: string;
}) {
  const action = useAction();
  const uri = state.picked?.uri || (state.useSaved && path ? managedFile(path).uri : '');
  return <Card>
    <Label tone="heading">{name}</Label>
    {uri ? <Image source={{ uri }} accessibilityLabel={name} resizeMode="contain" style={{ height: 108, width: '100%' }} />
      : <Label tone="muted">No image selected.</Label>}
    <Row>
      <Button label={uri ? 'Replace image' : 'Choose image'} icon="image-outline" variant="secondary"
        disabled={action.busy} onPress={() => void action.run(async () => {
          const [picked] = await pickPhotos();
          if (picked) onChange({ useSaved: false, picked });
        })} />
      {!!uri && <Button label="Remove image" variant="secondary" onPress={() => onChange({ useSaved: false })} />}
    </Row>
  </Card>;
}

async function saveArtwork(original: string, state: ArtworkState, save: (path: string) => Promise<unknown>) {
  const path = state.picked ? await createArtwork(state.picked) : state.useSaved ? original : '';
  try {
    await save(path);
  } catch (error) {
    if (path !== original) removeManagedFile(path);
    throw error;
  }
  if (path !== original) removeManagedFile(original);
}

export function ProfileScreen() {
  const { records } = useStore();
  const query = useQuery(useCallback(() => records.getProfile(), [records]));
  if (!query.data || query.error) return <Screen><QueryState error={query.error} retry={query.reload} /></Screen>;
  return <ProfileForm profile={query.data} />;
}

function ProfileForm({ profile }: { profile: LawyerProfile }) {
  const { records } = useStore();
  const [input, setInput] = useState(profile);
  const [artwork, setArtwork] = useState<ArtworkState>({ useSaved: true });
  const action = useAction();
  return <Screen>
    <Heading title="User profile" />
    <Field label="Name" value={input.name} autoComplete="name" onChangeText={(name) => setInput({ ...input, name })} />
    <Field label="Email" value={input.email} keyboardType="email-address" autoComplete="email"
      autoCapitalize="none" autoCorrect={false} onChangeText={(email) => setInput({ ...input, email })} />
    <Field label="Phone number" value={input.phone} keyboardType="phone-pad" autoComplete="tel"
      onChangeText={(phone) => setInput({ ...input, phone })} />
    <Field label="Bar association number" value={input.bar_association_number} autoCorrect={false}
      onChangeText={(bar_association_number) => setInput({ ...input, bar_association_number })} />
    <Field label="Enrollment number" value={input.enrolment} autoCorrect={false}
      onChangeText={(enrolment) => setInput({ ...input, enrolment })} />
    <Field label="Chamber address" value={input.address} multiline onChangeText={(address) => setInput({ ...input, address })} />
    <ArtworkField path={profile.signature} state={artwork} onChange={setArtwork} name="Signature image" />
    <Button label={action.busy ? 'Saving…' : 'Save profile'} icon="checkmark" disabled={action.busy}
      onPress={() => void action.run(async () => {
        await saveArtwork(profile.signature, artwork, (signature) => records.saveProfile({ ...input, signature }));
        if (router.canGoBack()) router.back(); else router.replace('/settings');
      })} />
  </Screen>;
}

export function LetterheadsScreen() {
  const { records } = useStore();
  const query = useQuery(useCallback(() => records.listLetterheads(), [records]));
  return <Screen>
    <Heading title="Letterheads" detail="Save layouts for different chambers or courts."
      action={<Button label="New" icon="add" onPress={() => router.push('/letterhead/new')} />} />
    {(!query.data || query.error) ? <QueryState error={query.error} retry={query.reload} />
      : query.data.length === 0 ? <Empty title="No saved letterheads" icon="document-outline" />
      : query.data.map((row) => <ListRow key={row.id} title={row.name} detail={row.court || row.heading}
        icon="document-outline" onPress={() => router.push({ pathname: '/letterhead/[id]', params: { id: row.id } })} />)}
  </Screen>;
}

const defaultLetterhead: LetterheadInput = {
  name: '', heading: '', subheading: '', court: '', logo: '', placement: 'center', alignment: 'center',
  font: 'Serif', size: 12, footer: '',
};

export function LetterheadScreen({ id }: { id: string }) {
  const { records } = useStore();
  const query = useQuery(useCallback(() => id === 'new'
    ? Promise.resolve(defaultLetterhead) : records.getLetterhead(id), [records, id]));
  if (!query.data || query.error) return <Screen>{query.data === null && !query.error
    ? <Empty title="Letterhead not found" />
    : <QueryState error={query.error} retry={query.reload} />}</Screen>;
  return <LetterheadForm key={id} id={id === 'new' ? undefined : id} initial={query.data} />;
}

function LetterheadForm({ id, initial }: { id?: string; initial: LetterheadInput }) {
  const { records } = useStore();
  const action = useAction();
  const [input, setInput] = useState(initial);
  const [artwork, setArtwork] = useState<ArtworkState>({ useSaved: true });
  const update = <K extends keyof LetterheadInput>(key: K, value: LetterheadInput[K]) => setInput((old) => ({ ...old, [key]: value }));
  const leave = () => { if (router.canGoBack()) router.back(); else router.replace('/letterheads'); };
  return <Screen>
    <Heading title={id ? 'Edit letterhead' : 'New letterhead'} />
    <Field label="Letterhead name" value={input.name} onChangeText={(value) => update('name', value)} />
    <Field label="Main heading" value={input.heading} placeholder="Uses the advocate name if blank" onChangeText={(value) => update('heading', value)} />
    <Field label="Subheading" value={input.subheading} onChangeText={(value) => update('subheading', value)} />
    <Select label="Court preset for new drafts" value={input.court}
      options={[{ label: 'Use the case court', value: '' }, ...courtPresets]} onChange={(value) => update('court', value)} />
    <ArtworkField path={initial.logo} state={artwork} onChange={setArtwork} name="Your logo or seal" />
    <Select label="Image placement" options={optionList(alignments)} value={input.placement} onChange={(value) => update('placement', value)} />
    <Select label="Text alignment" options={optionList(alignments)} value={input.alignment} onChange={(value) => update('alignment', value)} />
    <Select label="Typeface" options={optionList(fonts)} value={input.font} onChange={(value) => update('font', value)} />
    <Select label="Body font size" options={Array.from({ length: 7 }, (_, index) => ({ label: `${10 + index} pt`, value: String(10 + index) }))}
      value={String(input.size)} onChange={(value) => update('size', Number(value))} />
    <Field label="Footer text" value={input.footer} multiline onChangeText={(value) => update('footer', value)} />
    <Button label={action.busy ? 'Saving…' : 'Save letterhead'} icon="checkmark" disabled={action.busy} onPress={() => void action.run(async () => {
      await saveArtwork(initial.logo, artwork, (logo) => records.saveLetterhead({ ...input, logo }, id));
      leave();
    })} />
    {id && <Button label="Delete letterhead" variant="danger" disabled={action.busy} onPress={() =>
      confirm('Delete letterhead?', 'Drafts using this letterhead will use the default profile layout.', () => void action.run(async () => {
        await records.deleteLetterhead(id);
        removeManagedFile(initial.logo);
        leave();
      }))} />}
  </Screen>;
}

