import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { AppState, Image, Pressable, StyleSheet, Switch, View } from 'react-native';

import { confirm, useAction, useQuery, useStore } from '@/components/store';
import { Button, Card, Empty, Field, Heading, IconButton, Label, ListRow, optionList, QueryState, Row, Screen, Select } from '@/components/ui';
import { hearingStatuses, type AgendaEntry, type Hearing, type HearingInput } from '@/db/models';
import { useTheme } from '@/theme/useTheme';

import { addDays, dateFromKey, formatDate, formatTime, localDate } from './dates';
import { refreshReminders } from './reminders';

export function openHearing(hearing: { case_id: string; id: string }) {
  router.push({ pathname: '/case/[id]/hearing/[hearingId]', params: { id: hearing.case_id, hearingId: hearing.id } });
}

function HearingRow({ hearing, showDate = false }: { hearing: AgendaEntry; showDate?: boolean }) {
  return <ListRow title={hearing.case_title} icon="calendar-outline"
    detail={[showDate ? formatDate(hearing.date) : '', formatTime(hearing.time), hearing.purpose, hearing.location, hearing.status].filter(Boolean).join(' · ')}
    onPress={() => openHearing(hearing)} />;
}

const buckets = ['Today', 'Tomorrow', 'This Week', 'Overdue'] as const;
type Bucket = (typeof buckets)[number];

export function HomeScreen() {
  const { records } = useStore();
  const theme = useTheme();
  const [active, setActive] = useState<Bucket>('Today');
  const agenda = useQuery(useCallback(async () => {
    const now = new Date();
    const today = localDate(now);
    const tomorrow = addDays(today, 1);
    const weekEnd = addDays(today, (7 - dateFromKey(today).getDay()) % 7);
    const daily = await records.scheduled();
    return {
      today, next: daily.find((hearing) => hearing.date > today || (hearing.date === today
        && (!hearing.time || new Date(`${today}T${hearing.time}:00`) >= now))),
      groups: {
        Today: daily.filter((hearing) => hearing.date === today),
        Tomorrow: daily.filter((hearing) => hearing.date === tomorrow),
        'This Week': daily.filter((hearing) => hearing.date >= today && hearing.date <= weekEnd),
        Overdue: daily.filter((hearing) => hearing.date < today).reverse(),
      },
    };
  }, [records]));
  const { reload } = agenda;
  useEffect(() => {
    const state = AppState.addEventListener('change', (value) => { if (value === 'active') reload(); });
    return () => state.remove();
  }, [reload]);
  const next = agenda.data?.next;
  return <Screen top>
    <View style={styles.masthead}>
      <Image source={require('../../../assets/icon.png')} accessibilityIgnoresInvertColors style={{ width: 42, height: 42, borderRadius: 12 }} />
      <Label tone="heading" style={{ flex: 1, fontSize: 22 }}>CaseDairy</Label>
      <IconButton label="Settings" icon="settings-outline" onPress={() => router.push('/settings')} />
    </View>
    <Heading title="Your diary" detail={formatDate(agenda.data?.today ?? localDate(), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })} />
    {(!agenda.data || agenda.error) ? <QueryState error={agenda.error} retry={agenda.reload} /> : <>
      <View style={[styles.feature, { backgroundColor: theme.brand }]}>
        <View style={styles.masthead}>
          <Ionicons name="time-outline" size={23} color={theme.gold} />
          <Label tone="label" style={{ color: theme.gold }}>NEXT HEARING</Label>
        </View>
        <Label tone="heading" style={{ color: theme.onBrand, fontSize: 24, lineHeight: 30 }}>{next?.case_title ?? 'Your schedule is clear'}</Label>
        <Label style={{ color: theme.onBrand }}>{next
          ? `${formatDate(next.date)} · ${formatTime(next.time)}`
          : 'Add a hearing to a case to see it here.'}</Label>
        <Row><Button label={next ? 'Open hearing' : 'View cases'} variant="secondary"
          onPress={() => next ? openHearing(next) : router.push('/cases')} /></Row>
      </View>
      <Label tone="heading">Hearings</Label>
      <Row>
        {buckets.map((bucket) => <Pressable key={bucket} accessibilityRole="button"
          accessibilityState={{ selected: active === bucket }} onPress={() => setActive(bucket)}
          style={[styles.bucket, {
            backgroundColor: active === bucket ? theme.selected : theme.surface,
            borderColor: active === bucket ? theme.onSelected : theme.border,
          }]}>
          <Label tone="label" style={{ color: active === bucket ? theme.onSelected : theme.text }}>
            {bucket} · {agenda.data?.groups[bucket].length ?? 0}
          </Label>
        </Pressable>)}
      </Row>
      {agenda.data.groups[active].length > 0
        ? agenda.data.groups[active].map((hearing) => <HearingRow key={hearing.id} hearing={hearing} showDate />)
        : <Empty title={active === 'Overdue' ? 'No overdue hearings' : 'No scheduled hearings'}
          detail={active === 'Overdue' ? 'Past hearings still marked scheduled will appear here.' : 'Look at another date in the calendar.'} icon="calendar-outline" />}
    </>}
    <Row>
      <Button label="New case" icon="add" onPress={() => router.push('/case/new')} />
      <Button label="Open calendar" icon="calendar-outline" variant="secondary" onPress={() => router.push('/calendar')} />
    </Row>
  </Screen>;
}

export function CalendarScreen() {
  const theme = useTheme();
  const { records } = useStore();
  const [selected, setSelected] = useState(localDate);
  const month = `${selected.slice(0, 7)}-01`;
  const date = dateFromKey(month);
  const mondayOffset = (date.getDay() + 6) % 7;
  const first = addDays(month, -mondayOffset);
  const last = addDays(first, 41);
  const query = useQuery(useCallback(() => records.agenda(first, last), [first, last, records]));
  const onDay = query.data?.filter((hearing) => hearing.date === selected) ?? [];
  const marked = new Set(query.data?.map((hearing) => hearing.date));
  function moveMonth(offset: number) {
    const target = dateFromKey(month);
    target.setMonth(target.getMonth() + offset);
    setSelected(localDate(target));
  }
  return <Screen top>
    <Heading title="Calendar" detail="Browse hearings by date." action={<Button label="Today" variant="secondary" onPress={() => setSelected(localDate())} />} />
    <Card>
      <View style={styles.masthead}>
        <IconButton label="Previous month" icon="chevron-back" onPress={() => moveMonth(-1)} />
        <Label tone="heading" style={{ flex: 1, textAlign: 'center' }}>{formatDate(month, { month: 'long', year: 'numeric' })}</Label>
        <IconButton label="Next month" icon="chevron-forward" onPress={() => moveMonth(1)} />
      </View>
      <View style={styles.grid}>
        {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((day, index) =>
          <Label key={index} tone="label" style={{ width: '14.28%', textAlign: 'center', paddingVertical: 8 }}>{day}</Label>)}
        {Array.from({ length: 42 }, (_, index) => {
          const key = addDays(first, index);
          const chosen = key === selected;
          const hasHearing = marked.has(key);
          return <Pressable key={key} accessibilityRole="button" accessibilityState={{ selected: chosen }}
            accessibilityLabel={`${formatDate(key)}${hasHearing ? ', hearings scheduled' : ''}`}
            onPress={() => setSelected(key)} style={[styles.day, chosen && { backgroundColor: theme.brand },
              key === localDate() && !chosen && { borderWidth: 1, borderColor: theme.border }]}>
            <Label style={{ color: chosen ? theme.onBrand : key.slice(0, 7) === month.slice(0, 7) ? theme.text : theme.muted }}>
              {Number(key.slice(-2))}
            </Label>
            {hasHearing && <View style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: chosen ? theme.gold : theme.secondary }} />}
          </Pressable>;
        })}
      </View>
    </Card>
    <Label tone="heading">{formatDate(selected)}</Label>
    {(!query.data || query.error) ? <QueryState error={query.error} retry={query.reload} />
      : onDay.length ? onDay.map((hearing) => <HearingRow key={hearing.id} hearing={hearing} />)
      : <Empty title="No hearings on this date" icon="calendar-outline" />}
  </Screen>;
}

export function HearingEditor({ id, hearingId }: { id: string; hearingId: string }) {
  const { records } = useStore();
  const query = useQuery(useCallback(async () => {
    const [record, hearing] = await Promise.all([
      records.getCase(id), hearingId === 'new' ? Promise.resolve(null) : records.getHearing(hearingId),
    ]);
    return { record, hearing };
  }, [records, id, hearingId]));
  if (!query.data || query.error) return <Screen><QueryState error={query.error} retry={query.reload} /></Screen>;
  if (!query.data.record || (hearingId !== 'new' && query.data.hearing?.case_id !== id)) return <Screen><Empty title="Hearing not found" /></Screen>;
  return <HearingForm key={hearingId} caseId={id} title={query.data.record.title} hearing={query.data.hearing} />;
}

function HearingForm({ caseId, title, hearing }: { caseId: string; title: string; hearing: Hearing | null }) {
  const { records } = useStore();
  const theme = useTheme();
  const [input, setInput] = useState<HearingInput>(hearing ?? {
    date: localDate(), time: '', purpose: '', location: '', outcome: '', next_date: '', status: 'Scheduled',
  });
  const [createNext, setCreateNext] = useState(hearing ? hearing.auto_next === 1 : true);
  const action = useAction();
  const update = <K extends keyof HearingInput>(key: K, value: HearingInput[K]) => setInput((previous) => ({ ...previous, [key]: value }));
  function leave() {
    if (router.canGoBack()) router.back();
    else router.replace({ pathname: '/case/[id]', params: { id: caseId } });
  }
  return <Screen>
    <Heading title={hearing ? 'Edit hearing' : 'Add hearing'} detail={title} />
    <Button label="Open case" icon="briefcase-outline" variant="secondary"
      onPress={() => router.push({ pathname: '/case/[id]', params: { id: caseId } })} />
    <Field label="Hearing date" value={input.date} placeholder="YYYY-MM-DD" onChangeText={(value) => update('date', value)} />
    <Field label="Time (24-hour, optional)" value={input.time} placeholder="HH:MM" onChangeText={(value) => update('time', value)} />
    <Field label="Purpose" value={input.purpose} onChangeText={(value) => update('purpose', value)} />
    <Field label="Court hall or item number" value={input.location} onChangeText={(value) => update('location', value)} />
    <Select label="Status" value={input.status} options={optionList(hearingStatuses)} onChange={(value) => update('status', value)} />
    <Field label="Outcome" value={input.outcome} multiline onChangeText={(value) => update('outcome', value)} />
    <Field label="Next date (optional)" value={input.next_date} placeholder="YYYY-MM-DD" onChangeText={(value) => update('next_date', value)} />
    <View style={styles.masthead}>
      <Label style={{ flex: 1 }}>Add an upcoming hearing for the next date</Label>
      <Switch accessibilityLabel="Add an upcoming hearing for the next date" value={createNext}
        onValueChange={setCreateNext} trackColor={{ true: theme.brand }} />
    </View>
    <Button label={action.busy ? 'Saving…' : 'Save hearing'} icon="checkmark" disabled={action.busy} onPress={() => void action.run(async () => {
      await records.saveHearing(caseId, input, createNext, hearing?.id);
      await refreshReminders(records);
      leave();
    })} />
    {hearing && <Button label="Delete hearing" variant="danger" icon="trash-outline" disabled={action.busy}
      onPress={() => confirm('Delete hearing?', 'This hearing and its reminders will be removed.', () => void action.run(async () => {
        await records.deleteHearing(hearing.id);
        await refreshReminders(records);
        leave();
      }))} />}
  </Screen>;
}
const styles = StyleSheet.create({
  masthead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  feature: { gap: 13, borderRadius: 19, padding: 20 },
  bucket: { minHeight: 46, borderWidth: 1, borderRadius: 12, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 11 },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  day: { width: '14.28%', minHeight: 44, borderRadius: 8, justifyContent: 'center', alignItems: 'center' },
});

