import { useState } from 'react';
import { View } from 'react-native';

import { confirm, useAction, useStore } from '@/components/store';
import { Button, Card, Empty, Field, Label, optionList, Row, Select } from '@/components/ui';
import { fileCategories, type CaseFile, type FileCategory } from '@/db/models';

import { attachFiles, namedAttachment, openLocal, pickDocuments, pickPhotos, removeManagedFile, shareLocal } from './storage';

export function CaseFiles({ caseId, files, reload }: { caseId: string; files: CaseFile[]; reload: () => void }) {
  const { records } = useStore();
  const action = useAction();
  const [category, setCategory] = useState<FileCategory>('Petition');
  const [editing, setEditing] = useState<CaseFile>();
  async function add(photos: boolean) {
    const selected = photos ? (await pickPhotos(true)).map((image) => ({
      uri: image.uri, name: image.fileName ?? image.uri.split('/').pop() ?? 'Photo.jpg', mimeType: image.mimeType,
    })) : await pickDocuments();
    if (selected.length === 0) return;
    await attachFiles(records, caseId, category, selected);
    reload();
  }
  return <>
    <Label tone="heading">Case files</Label>
    <Card>
      <Select label="Category for new files" value={category} options={optionList(fileCategories)} onChange={setCategory} />
      <Row>
        <Button label="Attach files" icon="attach-outline" variant="secondary" disabled={action.busy} onPress={() => void action.run(() => add(false))} />
        <Button label="Add photos" icon="image-outline" variant="secondary" disabled={action.busy} onPress={() => void action.run(() => add(true))} />
      </Row>
    </Card>
    {files.length === 0 && <Empty title="No attachments" detail="Attach PDFs, Word documents or photos to this case." icon="attach-outline" />}
    {files.map((file) => <Card key={file.id}>
      <View><Label style={{ fontWeight: '700' }}>{file.name}</Label><Label tone="muted">{file.category}</Label></View>
      {editing?.id === file.id ? <>
        <Field label="File name" value={editing.name} maxLength={120} onChangeText={(name) => setEditing({ ...editing, name })} />
        <Select label="File category" value={editing.category} options={optionList(fileCategories)}
          onChange={(value) => setEditing({ ...editing, category: value })} />
        <Row>
          <Button label="Save file details" disabled={action.busy} onPress={() => void action.run(async () => {
            if (!editing.name.trim()) throw new Error('Enter a file name.');
            await records.renameFile(file.id, editing.name.trim(), editing.category);
            setEditing(undefined);
            reload();
          })} />
          <Button label="Cancel" variant="secondary" onPress={() => setEditing(undefined)} />
        </Row>
      </> : <Row>
        <Button label="Open" variant="secondary" disabled={action.busy} onPress={() => void action.run(() => openLocal(namedAttachment(file), file.mime))} />
        <Button label="Share" variant="secondary" disabled={action.busy} onPress={() => void action.run(() => shareLocal(namedAttachment(file), file.mime))} />
        <Button label="Rename" variant="secondary" onPress={() => setEditing(file)} />
        <Button label="Delete" variant="danger" disabled={action.busy} onPress={() =>
          confirm('Delete attachment?', `Remove ${file.name} from this case.`, () => void action.run(async () => {
            await records.deleteFile(file.id);
            removeManagedFile(file.path);
            reload();
          }))} />
      </Row>}
    </Card>)}
  </>;
}

