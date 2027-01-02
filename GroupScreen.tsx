import { avatarTone } from './avatarTone';
import {ReportDialog} from './Actions';
import {
  useMemo, useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
} from 'react';
import {
  Reply, Pencil, Pin, PinOff, AlertCircle, ArrowUp, ArrowDown, CalendarDays, Check, ChevronLeft, Clock3, Crown, LogOut,
  MapPin, MessageCircle, RotateCcw, Trash2, X,
} from 'lucide-react';
import {
  errorCode,
  goMutateEventMessage, goMutateGlobalMessage, type MessageAction,
  goCheckInEvent,
  goGetEventGroup,
  goGetEventMembers,
  goGetEventMessages,
  goGetGlobalChat,
  goGetGlobalMessages,
  goSendEventMessage,
  goSendGlobalMessage,
  type ApiEventGroup,
  type ApiGlobalChat,
  type ApiGroupMember,
  type ApiGroupMessage,
  type ApiProfile,
  type GroupRole,
} from './goApi';
import { MessageGesture, MessageMenu } from './MessageTools';
import type { ReadingPosition } from './previewCache';
import { markSeen } from './chatRead';
import Mascot from './Mascot';
import './chat.css';
import { plural, shortDay } from './format';
import { PrimeBadge, frameClass } from './PrimeKit';

type ChatMessage = ApiGroupMessage & {
  status?: 'sending' | 'failed';
  error?: string;
};

type Props = {
  store: ReturnType<typeof import('./previewCache').makePreviews>;
  eventId: string;
  fallbackTitle: string;
  cover?: string;
  me: ApiProfile;
  onClose: () => void;
  onAccessLost: (message: string) => void;
  onLeave: () => void;
  onDelete: () => void;
  onCountChange: (eventId: string, count: number) => void;
  // Открыть анкету участника (из аватара, имени или списка участников).
  onOpenProfile: (uid: string) => void;
  // Режим общего чата: без вкладки участников, событий и выхода.
  global?: boolean;
};

// Общий чат приводим к тому же виду, что и группа события.
const globalToGroup = (chat: ApiGlobalChat): ApiEventGroup => ({
  event: {
    id: 'global',
    title: 'Общий чат',
    description: '',
    category: '',
    date: '',
    time: '',
    place: '',
    createdBy: '',
    participantCount: 0,
    capacity: 0,
    status: 'published',
  },
  role: 'member',
  members: [],
  revision: chat.revision,
  messages: chat.messages,
  hasMore: chat.hasMore,
  latestSeq: chat.latestSeq,
});

const MAX_LENGTH = 500;
const HISTORY_LIMIT = 180;
const nearEnd = (el: HTMLElement) => el.scrollHeight - el.scrollTop - el.clientHeight < 20;

// Save a message and its displacement, so adding history above it cannot move the reader.
function readingPosition(list: HTMLElement, unseen: number): ReadingPosition {
  const edge = list.getBoundingClientRect().top;
  // Day dividers and author labels can change when a page is prepended.
  for (const row of list.querySelectorAll<HTMLElement>('[data-seq]:not([data-seq="0"])')) {
    if (row.getBoundingClientRect().bottom <= edge) continue;
    const bubble = row.querySelector('.chat-bubble') ?? row;
    return {seq:Number(row.dataset.seq), offset:bubble.getBoundingClientRect().top-edge, unseen};
  }
  return {seq:0, offset:0, unseen};
}

function restorePosition(list: HTMLElement, position: ReadingPosition) {
  const row = list.querySelector<HTMLElement>(`[data-seq="${position.seq}"]`);
  if(!row) { list.scrollTop=0; return; }
  const bubble = row.querySelector('.chat-bubble') ?? row;
  list.scrollTop += bubble.getBoundingClientRect().top
    - list.getBoundingClientRect().top - position.offset;
}
const COLORS = ['blue', 'pink', 'green'];

const colorOf = (uid: string) => {
  let hash = 0;

  for (let i = 0; i < uid.length; i += 1) {
    hash = (hash * 31 + uid.charCodeAt(i)) | 0;
  }

  return COLORS[Math.abs(hash) % COLORS.length];
};

const makeClientId = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `c${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;

const timeOf = (ms: number | null) =>
  ms
    ? new Date(ms).toLocaleTimeString('ru-RU', {
        hour: '2-digit',
        minute: '2-digit',
      })
    : '';

function dayLabel(ms: number | null) {
  if (!ms) return '';

  const date = new Date(ms);
  const today = new Date();
  const yesterday = new Date(Date.now() - 86400000);
  const same = (a: Date, b: Date) => a.toDateString() === b.toDateString();

  if (same(date, today)) return 'Сегодня';
  if (same(date, yesterday)) return 'Вчера';

  return date.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' });
}

// Серверные сообщения по seq + ещё не подтверждённые локальные в конце.
function mergeMessages(
  prev: ChatMessage[],
  incoming: ApiGroupMessage[]
): ChatMessage[] {
  const server = new Map<number, ChatMessage>();
  const pending: ChatMessage[] = [];

  for (const message of prev) {
    if (message.status) pending.push(message);
    else server.set(message.seq, message);
  }

  for (const message of incoming) {
    if ((server.get(message.seq)?.revision || 0) <= (message.revision || 0)) server.set(message.seq, message);
  }

  const confirmed = new Set(
    [...server.values()].map((message) => message.uid+":"+message.clientId)
  );

  return [
    ...[...server.values()].sort((a, b) => a.seq - b.seq),
    ...pending.filter((message) => !confirmed.has(message.uid+":"+message.clientId)),
  ];
}

function Avatar({
  uid,
  name,
  photoUrl,
  size = 34,
  frame,
  onOpen,
}: {
  uid: string;
  name: string;
  photoUrl: string;
  size?: number;
  frame?: string;
  onOpen?: () => void;
}) {
  const face = (
    <span
      className={`g-avatar${frameClass(frame ? { frame } : null)}`}
      style={{ ...avatarTone(uid,photoUrl), width: size, height: size, fontSize: size * 0.42 }}
    >
      {photoUrl ? (
        <img src={photoUrl} alt="" loading="lazy" decoding="async" />
      ) : (
        (name.trim().slice(0, 1) || '?').toUpperCase()
      )}
    </span>
  );

  if (!onOpen) return face;

  return (
    <button
      type="button"
      className="profile-link"
      onClick={onOpen}
      aria-label={`Открыть анкету: ${name}`}
    >
      {face}
    </button>
  );
}

function OrganizerBadge() {
  return (
    <span className="g-badge">
      <Crown size={10} />
      Организатор
    </span>
  );
}

export default function GroupScreen({
  store,
  eventId,
  fallbackTitle,
  cover,
  me,
  onClose,
  onAccessLost,
  onLeave,
  onDelete,
  onCountChange,
  onOpenProfile,
  global: isGlobal = false,
}: Props) {
  const [cached]=useState(()=>store.room(eventId));
  const initial=cached?.group;
  const [group, setGroup] = useState<ApiEventGroup | null>(initial??null);
  const [members, setMembers] = useState<ApiGroupMember[]>(initial?.members??[]);
  const [role, setRole] = useState<GroupRole>(initial?.role??'member');
  const [messages, setMessages] = useState<ChatMessage[]>(initial?.messages??[]);
  const [hasMore, setHasMore] = useState(initial?.hasMore??false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [tab, setTab] = useState<'chat' | 'members'>('chat');
  const [hasText,setHasText]=useState(false);
  const [menuSeq,setMenuSeq]=useState(0);
  const [reportSeq,setReportSeq]=useState(0);
  const [composer,setComposer]=useState<{action:'reply'|'edit';seq:number;revision:number}>();
  const [saving,setSaving]=useState(false);
  const [notice,setNotice]=useState('');
  const [sharedPin,setSharedPin]=useState(initial?.pinnedSeq??0);
  // Older Functions accept a send but ignore replyTo. Wait for the new room schema.
  const supportsActions=typeof group?.revision==='number';
  const shared=supportsActions && !isGlobal && role==='organizer';
  const pinKey='go:pin:'+me.uid+':'+(isGlobal?'global'+(me.age<18?0:1):eventId);
  const [localPin,setLocalPin]=useState(()=>{
    try {return Number(localStorage.getItem(pinKey))||0;} catch {return 0;}
  });
  const revision=useRef(initial?.revision??0);
  const pinGeneration=useRef(0);
  const previousDraft=useRef('');
  // Older pins and quoted messages live outside the paginated list.
  const [extras,setExtras]=useState<ApiGroupMessage[]>([]);
  const bySeq=useMemo(()=>{
    const map=new Map<number,ApiGroupMessage>(extras.map(m=>[m.seq,m]));
    for(const message of messages) if(message.seq) map.set(message.seq,message);
    return map;
  },[messages,extras]);
  const remember=(message:ApiGroupMessage)=>setExtras(prev=>mergeMessages(prev,[message]));
  const labels=useMemo(()=>messages.map(m=>({day:dayLabel(m.createdAt),time:timeOf(m.createdAt)})),[messages]);

  const pinSeq=(!shared && localPin) || sharedPin;
  const target=composer && bySeq.get(composer.seq);
  const menu=bySeq.get(menuSeq);
  const pinned=bySeq.get(pinSeq);
  useEffect(()=>{
    if(!notice) return;
    const id=setTimeout(()=>setNotice(''),3200);
    return ()=>clearTimeout(id);
  },[notice]);
  useEffect(()=>{
    if(!pinSeq || bySeq.has(pinSeq) || !group) return;
    let active=true;
    const args={beforeSeq:pinSeq+1,limit:1};
    void (isGlobal?goGetGlobalMessages(args):goGetEventMessages({...args,eventId})).then(page=>{
      const match=page.messages.find(m=>m.seq===pinSeq);
      if(active && match) remember(match);
    }).catch(()=>{});
    return ()=>{active=false;};
  },[pinSeq,group,isGlobal,eventId]);
  useEffect(()=>{
    if(localPin && pinned?.deleted) {
      setLocalPin(0);
      try {localStorage.removeItem(pinKey);} catch { /* private browsing */ }
    }
  },[localPin,pinned,pinKey]);
  const [unseen, setUnseen] = useState(cached?.position?.unseen ?? 0);
  const unreadRef = useRef(unseen);
  unreadRef.current = unseen;
  // GO-ПАСПОРТ: кому организатор уже поставил штамп в этой сессии.
  const [attendedUids, setAttendedUids] = useState<string[]>([]);
  const [checkBusy, setCheckBusy] = useState(false);
  const [checkNote, setCheckNote] = useState('');

  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const draftRef = useRef('');
  const lastSeq = useRef(cached?.after??0);
  const stick = useRef(!cached?.position);

  const membersInFlight = useRef(false);
  const activityAt = useRef(Date.now());
  const sending = useRef(new Set<string>());
  const pollNow = useRef<() => void>(() => undefined);
  const memberCount = useRef(initial?.event.participantCount??0);
  const restoreScroll = useRef<ReadingPosition | undefined>(cached?.position);
  const forceBottom = useRef(!cached?.position);

  // Колбэки родителя держим в ref, чтобы подписка не пересоздавалась при каждом рендере.
  const cb = useRef({ onAccessLost, onCountChange });
  cb.current = { onAccessLost, onCountChange };

  const loaded = group !== null;
  useLayoutEffect(()=>{
    if(!group)return;
    const committed=messages.filter(m=>!m.status && m.seq>0);
    store.remember(eventId,{
      ...group,members,role,messages:committed.slice(-HISTORY_LIMIT),
      event:{...group.event,participantCount:memberCount.current},
      hasMore:hasMore||committed.length>HISTORY_LIMIT,pinnedSeq:sharedPin,
      revision:supportsActions?revision.current:undefined,
    },lastSeq.current);
  },[store,eventId,group,members,role,messages,hasMore,sharedPin,supportsActions]);

  const refreshMembers = useCallback(async () => {
    if (isGlobal || membersInFlight.current) return;

    membersInFlight.current = true;

    try {
      const result = await goGetEventMembers({ eventId });

      setMembers(result.members);
      setRole(result.role);
      memberCount.current = result.event.participantCount;
      cb.current.onCountChange(eventId, result.event.participantCount);
    } catch (error) {
      const code = errorCode(error);

      if (code === 'permission-denied' || code === 'not-found') {
        cb.current.onAccessLost('Доступ к группе закрыт');
      }
    } finally {
      membersInFlight.current = false;
    }
  }, [eventId, isGlobal]);

  const checkIn = async (uids: string[]) => {
    if (checkBusy || uids.length === 0) return;

    setCheckBusy(true);
    setCheckNote('');

    try {
      const result = await goCheckInEvent({ eventId, uids });

      setAttendedUids((old) => [...new Set([...old, ...result.attended])]);

      setCheckNote(
        result.stamped.length > 0
          ? `Штампов выдано: ${result.stamped.length}`
          : 'Все выбранные уже отмечены'
      );
    } catch (error) {
      const raw =
        error && typeof error === 'object' && 'message' in error
          ? String((error as { message?: unknown }).message)
          : '';

      setCheckNote(raw && raw !== 'internal' ? raw : 'Не удалось отметить. Попробуй ещё раз');
    } finally {
      setCheckBusy(false);
    }
  };

  // Первичная загрузка: участники и последняя страница истории.
  useEffect(() => {
    let cancelled = false;

    if(cached && !attempt)return;
    setGroup(null);
    setLoadError('');

    const request = store.open(eventId,()=>isGlobal
      ? goGetGlobalChat({ limit: 30 }).then(globalToGroup)
      : goGetEventGroup({ eventId, limit: 30 }));

    request
      .then((result) => {
        if (cancelled) return;

        revision.current=result.revision||0;
        setSharedPin(result.pinnedSeq||0);
        setGroup(result);
        setMembers(result.members);
        setRole(result.role);
        setMessages(result.messages);
        setHasMore(result.hasMore);

        lastSeq.current = result.messages.length
          ? result.messages[result.messages.length - 1].seq
          : 0;

        memberCount.current = result.event.participantCount;
        forceBottom.current = true;
      })
      .catch((error: unknown) => {
        if (cancelled) return;

        const code = errorCode(error);

        if (code === 'permission-denied' || code === 'not-found') {
          cb.current.onAccessLost(
            code === 'not-found'
              ? 'Событие больше недоступно'
              : 'Доступ к группе закрыт'
          );
          return;
        }

        const raw =
          error && typeof error === 'object' && 'message' in error
            ? String((error as { message?: unknown }).message)
            : '';

        // «internal» приходит и когда функции чата ещё не задеплоены на сервер.
        setLoadError(
          code === 'internal' || raw === 'internal' || !raw
            ? 'Не удалось загрузить историю. Проверь соединение и попробуй ещё раз.'
            : raw
        );
      });

    return () => {
      cancelled = true;
    };
  }, [eventId, attempt, isGlobal]);

  // Подписка на новые сообщения: только пока экран открыт, только пока вкладка видна,
  // без параллельных запросов. Тихий чат опрашивается реже. Отписка — в cleanup.
  useEffect(() => {
    if (!loaded) return;

    let stopped = false;
    let timer: number | undefined;
    let inFlight = false;
    let requested = false;

    const delay = () => {
      const idle = Date.now() - activityAt.current;

      return idle < 30000 ? 2500 : idle < 120000 ? 5000 : 10000;
    };

    const schedule = () => {
      if (!stopped) timer = window.setTimeout(() => void tick(), delay());
    };

    const tick = async () => {
      if (stopped) return;

      if (document.hidden) return;
      if (inFlight) { requested = true; return; }
      inFlight = true;
      requested = false;

      let again = false;

      try {
        const generation=pinGeneration.current;
        const page = isGlobal
          ? await goGetGlobalMessages({ revision:revision.current, afterSeq: lastSeq.current })
          : await goGetEventMessages({
              eventId,
              revision:revision.current, afterSeq: lastSeq.current,
            });

        if (stopped) return;

        revision.current=page.revision??revision.current;
        if(generation===pinGeneration.current) setSharedPin(page.pinnedSeq||0);
        const changes=page.changes;
        if(changes?.length) {
          const updateLoaded=(prev:ChatMessage[])=>{
            const loadedSeqs=new Set(prev.map(m=>m.seq));
            const delta=changes.filter(m=>loadedSeqs.has(m.seq));
            return delta.length ? mergeMessages(prev,delta) : prev;
          };
          setExtras(updateLoaded);
          setMessages(updateLoaded);
        }
        if (page.messages.length > 0) {
          const last = page.messages[page.messages.length - 1];

          lastSeq.current = Math.max(lastSeq.current, last.seq);
          activityAt.current = Date.now();

          if (!stick.current) {
            const foreign = page.messages.filter(
              (message) => message.uid !== me.uid
            ).length;

            if (foreign) setUnseen((count) => count + foreign);
          }

          setMessages((prev) => mergeMessages(prev, page.messages));
        }

        // Если страница была полной, забираем остальное сразу, без ожидания.
        again = page.hasMore || Boolean(page.moreChanges);

        if (!isGlobal && page.participantCount !== memberCount.current) {
          memberCount.current = page.participantCount;
          void refreshMembers();
        }
      } catch (error) {
        if (stopped) return;
        const code = errorCode(error);

        if (code === 'permission-denied' || code === 'not-found') {
          stopped = true;

          cb.current.onAccessLost(
            code === 'not-found'
              ? 'Событие удалено организатором'
              : 'Доступ к группе закрыт'
          );

          return;
        }
      } finally {
        inFlight = false;
      }

      if (again || requested) {
        void tick();
        return;
      }

      schedule();
    };

    pollNow.current = () => {
      window.clearTimeout(timer);
      void tick();
    };

    const onVisible = () => {
      if (document.visibilityState === 'visible') pollNow.current();
    };

    document.addEventListener('visibilitychange', onVisible);
    if(cached) void tick(); else schedule();

    return () => {
      stopped = true;
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisible);
      pollNow.current = () => undefined;
    };
  }, [eventId, loaded, me.uid, refreshMembers, isGlobal]);

  let latest: number | undefined;
  for(let i=messages.length-1;i>=0;i--) {
    if(!messages[i].status) { latest=messages[i].seq; break; }
  }
  const readBottom = useCallback(()=>{
    const list=listRef.current;
    if (tab==='chat' && latest && list && list.scrollHeight-list.clientHeight-list.scrollTop < 6)
      markSeen(me.uid,eventId,latest);
  },[me.uid,eventId,latest,tab]);
  useEffect(()=>{
    readBottom();
    document.addEventListener('visibilitychange',readBottom);
    return ()=>document.removeEventListener('visibilitychange',readBottom);
  },[readBottom]);

  // A tab switch can detach the old element before the parent's effect cleanup.
  const attachHistory = useCallback((node: HTMLDivElement | null) => {
    const list=listRef.current;
    if (!node && list) {
      const position=nearEnd(list) ? undefined : readingPosition(list, unreadRef.current);
      restoreScroll.current=position;
      store.savePosition(eventId,position);
    }
    listRef.current=node;
  },[store,eventId]);

  useLayoutEffect(() => {
    const el = listRef.current;
    if (!el || tab !== 'chat') return;
    if (restoreScroll.current && !forceBottom.current) {
      restorePosition(el,restoreScroll.current);
      stick.current=nearEnd(el);
    } else if (forceBottom.current || stick.current) {
      el.scrollTop=el.scrollHeight;
      stick.current=true;
      setUnseen(0);
    }
    restoreScroll.current=undefined;
    forceBottom.current=false;
  }, [messages, tab, loaded]);

  // Keep the latest message above a growing composer or the phone keyboard.
  useLayoutEffect(()=>{
    const list=listRef.current;
    if(!loaded||!list||tab!=='chat')return;
    const observer=new ResizeObserver(()=>{
      if(stick.current && !restoreScroll.current)list.scrollTop=list.scrollHeight;
    });
    observer.observe(list);
    return ()=>observer.disconnect();
  },[tab,loaded]);

  const onScroll = () => {
    readBottom();
    const el = listRef.current;

    if (!el) return;

    stick.current = nearEnd(el);

    if (stick.current && unseen) setUnseen(0);
  };

  const scrollToBottom = () => {
    const el = listRef.current;

    if (el) el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });

    setUnseen(0);
  };

  const loadOlder = async () => {
    if (loadingOlder) return;

    const first = messages.find((message) => !message.status);

    if (!first) return;

    setLoadingOlder(true);

    try {
      const page = isGlobal
        ? await goGetGlobalMessages({ beforeSeq: first.seq, limit: 30 })
        : await goGetEventMessages({
            eventId,
            beforeSeq: first.seq,
            limit: 30,
          });

      if(listRef.current) restoreScroll.current = readingPosition(listRef.current,unreadRef.current);
      setMessages((prev) => mergeMessages(prev, page.messages));
      setHasMore(page.hasMore);
    } catch (error) {
      const code = errorCode(error);

      if (code === 'permission-denied' || code === 'not-found') {
        cb.current.onAccessLost('Доступ к группе закрыт');
      }
    } finally {
      setLoadingOlder(false);
    }
  };

  const deliver = async (text: string, clientId: string, replyTo?: number) => {
    // Одно и то же сообщение не отправляется параллельно дважды.
    if (sending.current.has(clientId)) return;

    sending.current.add(clientId);

    try {
      const result = isGlobal
        ? await goSendGlobalMessage({ text, clientId, replyTo })
        : await goSendEventMessage({ eventId, text, clientId, replyTo });

      activityAt.current = Date.now();
      setMessages((prev) => mergeMessages(prev, [result.message]));
      pollNow.current();
    } catch (error) {
      const code = errorCode(error);

      if (code === 'permission-denied' || code === 'not-found') {
        cb.current.onAccessLost('Доступ к группе закрыт');
        return;
      }

      const reason =
        code === 'resource-exhausted'
          ? 'Слишком часто'
          : code==='failed-precondition'?'Исходное сообщение удалено':'Не отправлено';

      setMessages((prev) =>
        prev.map((message) =>
          message.uid === me.uid && message.status === 'sending' && message.clientId === clientId
            ? { ...message, status: 'failed', error: reason }
            : message
        )
      );
    } finally {
      sending.current.delete(clientId);
    }
  };

  const submit = () => {
    const text = draftRef.current.trim();

    if (!text || saving) return;
    if(composer?.action==='edit') {
      if(target && !target.deleted) void mutate('edit',target,text);
      return;
    }
    const replyTo=composer?.seq;
    setComposer(undefined);

    const clientId = makeClientId();

    // Сразу очищаем поле: второй тап/Enter уже видит пустой текст.
    draftRef.current = '';
    setHasText(false);
    if(inputRef.current) inputRef.current.value='';
    if (inputRef.current) inputRef.current.style.height = 'auto';

    const optimistic: ChatMessage = {
      id: `local-${clientId}`,
      seq: 0, replyTo,
      uid: me.uid,
      name: me.name,
      photoUrl: me.photoUrl || '',
      text,
      createdAt: Date.now(),
      clientId,
      role,
      status: 'sending',
    };

    forceBottom.current = true;
    setMessages((prev) => [...prev, optimistic]);
    void deliver(text, clientId, replyTo);
  };

  const retry = (message: ChatMessage) => {
    setMessages((prev) =>
      prev.map((item) =>
        item.uid===me.uid && item.status==='failed' && item.clientId === message.clientId
          ? { ...item, status: 'sending', error: undefined }
          : item
      )
    );

    void deliver(message.text, message.clientId, message.replyTo);
  };

  const discard = (message: ChatMessage) =>
    setMessages((prev) =>
      prev.filter(item => !(item.uid===me.uid && item.status==='failed' && item.clientId===message.clientId))
    );

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (
      event.key === 'Enter' &&
      !event.shiftKey &&
      !event.nativeEvent.isComposing
    ) {
      event.preventDefault();
      submit();
    }
  };

  const onChange = (value: string) => {
    draftRef.current = value;
    setHasText(Boolean(value.trim()));

    const el = inputRef.current;

    if (el) {
      if(el.value!==value) el.value=value;
      el.style.height = 'auto';
      el.style.height = `${Math.min(el.scrollHeight, 112)}px`;
    }
  };

  function cancelComposer(){
    if(composer?.action==='edit') onChange(previousDraft.current);
    setComposer(undefined);
  }
  function compose(action:'edit'|'reply',m:ChatMessage) {
    if(saving || !supportsActions) return;
    if(composer?.action==='edit') onChange(previousDraft.current);
    if(action==='edit'){
      previousDraft.current=draftRef.current;
      onChange(m.text);
    }
    setComposer({action,seq:m.seq,revision:m.revision||0});
    inputRef.current?.focus({preventScroll:true});
  }
  async function mutate(action:MessageAction,m:ApiGroupMessage,text?:string) {
    if(saving) return;
    if(!shared && (action==='pin'||action==='unpin')){
      const seq=action==='pin'?m.seq:0;
      setLocalPin(seq);
      try {localStorage.setItem(pinKey,String(seq));} catch {setNotice('Закреплено только до выхода');}
      return;
    }
    setSaving(true);
    try {
      const args={action,seq:m.seq,text,expectedRevision:composer?.revision};
      const result=isGlobal?await goMutateGlobalMessage(args):await goMutateEventMessage({...args,eventId});
      pinGeneration.current++;
      setSharedPin(result.pinnedSeq);
      const changed=result.message;
      if(changed) {
        setMessages(prev=>prev.some(item=>item.seq===changed.seq)?mergeMessages(prev,[changed]):prev);
        if(extras.some(m=>m.seq===changed.seq)) remember(changed);
      }
      if(action==='edit'||(action==='delete'&&target?.seq===m.seq)) cancelComposer();
      pollNow.current();
    } catch (e) {
      setNotice(errorCode(e)==='aborted'?'Сообщение изменилось. Открой его заново':'Не удалось сохранить. Попробуй ещё раз');
      pollNow.current();
    } finally {setSaving(false);}
  }
  async function jump(seq:number) {
    const node=listRef.current?.querySelector<HTMLElement>('[data-seq="'+seq+'"]');
    if(node){
      const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
      node.scrollIntoView({block:'center',behavior:reduce?'instant':'smooth'});
      if(!reduce) node.animate([{background:'#b68aff42'},{background:'transparent'}],{duration:1100});
      return;
    }
    // Read one old quote without changing either paging cursor.
    try {
      const args={beforeSeq:seq+1,limit:1};
      const page=isGlobal?await goGetGlobalMessages(args):await goGetEventMessages({...args,eventId});
      const old=page.messages.find(m=>m.seq===seq);
      if(!old || old.deleted) return setNotice('Сообщение удалено');
      remember(old);
      setMenuSeq(seq);
    } catch {setNotice('Не удалось открыть сообщение');}
  }
  const event = group?.event;
  const total = members.length || event?.participantCount || 0;
  const panel=useRef<HTMLDivElement>(null);
  const close=()=>{
    if(tab==='members') return setTab('chat');
    const page=panel.current;
    if(!page || matchMedia('(prefers-reduced-motion: reduce)').matches) return onClose();
    if(page.dataset.closing) return;
    page.dataset.closing='true';
    page.animate([{transform:getComputedStyle(page).transform},{transform:'translateX(100%)'}],
      {duration:225,easing:'cubic-bezier(.36,0,.7,.5)',fill:'forwards'}).finished.then(()=>{
        if(page.isConnected) onClose();
      },()=>{delete page.dataset.closing;});
  };

  return (
    <div ref={panel} className="fs-screen group-screen" role="dialog" aria-modal="true">
      <header className="group-head">
        <button className="group-back" onClick={close} aria-label="Назад">
          <ChevronLeft size={22} />
        </button>

        <button type="button" className="group-title" disabled={isGlobal} onClick={()=>setTab(tab==='chat'?'members':'chat')}>
          <b>{event?.title || fallbackTitle}</b>
          <small>{isGlobal ? 'Участники твоего возраста' : tab==='members' ? 'Вернуться в чат'
            : !group ? '\u00a0' : `${total} ${plural(total, ['участник', 'участника', 'участников'])}`}</small>
        </button>
        {!isGlobal && <button className="conversation-face" onClick={()=>setTab(tab==='chat'?'members':'chat')}
          aria-label={tab==='chat'?'Участники и сведения':'Вернуться в чат'}>
          {tab==='members'?<MessageCircle size={21}/>:<>
            {(event?.title || fallbackTitle).slice(0,1)}
            {cover&&<img src={cover} alt="" onError={e=>{e.currentTarget.hidden=true;}}/>}
          </>}
        </button>}
      </header>

      {!group && !loadError && (
        <div className="chat-wait" role="status" aria-label="Загружаем сообщения">
          <span className="spinner" aria-hidden="true" />
        </div>
      )}

      {loadError && (
        <div className="group-state">
          <AlertCircle size={28} />
          <b>Не удалось открыть группу</b>
          <span>{loadError}</span>
          <button className="primary" onClick={() => setAttempt((n) => n + 1)}>
            Повторить
          </button>
        </div>
      )}

      {group && tab === 'chat' && (
        <>
          {pinned && !pinned.deleted && <div className="msg-strip">
            <Pin size={18}/><button className="msg-excerpt" onClick={()=>void jump(pinSeq)}>
              <b>{localPin===pinSeq?'Закреплено у тебя':'Закреплённое сообщение'}</b><span>{pinned.text}</span>
            </button>
            {(shared||localPin===pinSeq)&&<button aria-label="Открепить" onClick={()=>void mutate('unpin',pinned)}><PinOff size={18}/></button>}
          </div>}
          <div className="chat-list" ref={attachHistory} onScroll={onScroll}>
            {hasMore && (
              <button
                className="chat-older"
                onClick={() => void loadOlder()}
                disabled={loadingOlder}
              >
                {loadingOlder ? 'Загружаем…' : 'Показать ранее'}
              </button>
            )}

            {messages.length === 0 ? (
              <div className="chat-empty">
                <Mascot size={150} />
                <b>Здесь пока тихо</b>
                <span>
                  {isGlobal
                    ? 'Напиши первым: поздоровайся со всеми и расскажи, чем занимаешься.'
                    : 'Напиши первым: поздоровайся и договорись о деталях встречи.'}
                </span>

                <div className="chat-ideas">
                  {(isGlobal
                    ? ['Всем привет 👋', 'Кто сегодня гуляет?', 'Ищу компанию']
                    : ['Всем привет 👋', 'Где встречаемся?', 'Я точно приду!']
                  ).map((idea) => (
                    <button
                      type="button"
                      key={idea}
                      onClick={() => {
                        onChange(idea);
                        inputRef.current?.focus();
                      }}
                    >
                      {idea}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((message, index) => {
                const prev = messages[index - 1];
                const mine = message.uid === me.uid;
                const newDay =
                  !prev || labels[index-1].day !== labels[index].day;
                const grouped = Boolean(prev) && !prev.deleted && !newDay && prev.uid === message.uid;
                const next=messages[index+1];
                const follows=next&&!next.deleted&&next.uid===message.uid&&labels[index+1].day===labels[index].day;
                const quote=message.replyTo && bySeq.get(message.replyTo);
                if(message.deleted) return <div key={message.id} data-seq={message.seq}>
                  {newDay && <div className="chat-day">{labels[index].day}</div>}
                  <div className="msg-deleted">Сообщение удалено</div>
                </div>;

                return (
                  <div key={message.uid+":"+(message.clientId || message.id)} data-seq={message.seq}>
                    {newDay && (
                      <div className="chat-day">{labels[index].day}</div>
                    )}

                    <MessageGesture disabled={Boolean(message.status)||saving} open={()=>setMenuSeq(message.seq)}
                      reply={supportsActions?()=>compose('reply',message):undefined}>
                    <div
                      className={`chat-row${mine ? ' mine' : ''}${grouped ? ' grouped' : ''}${follows?' continues':''}`}
                    >
                      {!mine && (
                        <span className="chat-avatar">
                          {!follows && (
                            <Avatar
                              uid={message.uid}
                              name={message.name}
                              photoUrl={message.photoUrl}
                              onOpen={() => onOpenProfile(message.uid)}
                            />
                          )}
                        </span>
                      )}

                      <div className="chat-bubble-wrap">
                        <div
                          className={`chat-bubble${message.status === 'failed' ? ' failed' : ''}${message.status === 'sending' ? ' pending' : ''}`}
                        >
                        {!mine && !grouped && (
                          <div className={'chat-author tone-'+colorOf(message.uid)}>
                            <button
                              type="button"
                              className="profile-link name"
                              onClick={() => onOpenProfile(message.uid)}
                            >
                              {message.name}
                            </button>
                            {message.role === 'organizer' && <OrganizerBadge />}
                          </div>
                        )}

                          {message.replyTo && <button className="msg-quote" onClick={()=>void jump(message.replyTo!)}>
                            {quote && !quote.deleted && <b>{quote.name}</b>}
                            <span>{quote?(quote.deleted?'Сообщение удалено':quote.text):'Открыть исходное сообщение'}</span>
                          </button>}
                          <span className="chat-text">{message.text}</span>
                          <span className="chat-time">{message.edited && "изм. "}
                            {message.status === 'sending'
                              ? 'Отправка…'
                              : labels[index].time}
                            {mine && !message.status && (
                              <Check size={11} className="chat-check" />
                            )}
                          </span>
                        </div>

                        {message.status === 'failed' && (
                          <div className="chat-failed">
                            <AlertCircle size={12} />
                            {message.error || 'Не отправлено'}
                            <button onClick={() => retry(message)}>
                              <RotateCcw size={12} />
                              Повторить
                            </button>
                            <button
                              onClick={() => discard(message)}
                              aria-label="Удалить сообщение"
                            >
                              <X size={12} />
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                    </MessageGesture>
                  </div>
                );
              })
            )}
          </div>

          {unseen > 0 && (
            <button className="chat-new" onClick={scrollToBottom}>
              <ArrowDown size={14} />
              Новые сообщения · {unseen}
            </button>
          )}

        </>
      )}

      {reportSeq>0&&<ReportDialog target={{kind:'messages',id:isGlobal?'global':eventId,seq:reportSeq}} close={()=>setReportSeq(0)}/>}
      {menu && !menu.deleted && <MessageMenu message={menu} supportsActions={supportsActions} mine={menu.uid===me.uid} shared={shared}
        pinned={menu.seq===(shared?sharedPin:localPin)} close={()=>setMenuSeq(0)}
        choose={action=>{
          setMenuSeq(0);
          if(action==='report'){setReportSeq(menu.seq);return;}
          if(action==='edit'||action==='reply') compose(action,menu);
          else void mutate(action,menu);
        }}/>}
      {notice && <div className="msg-error" role="status">{notice}</div>}
      {tab==='chat' && composer && <div className="msg-strip composing">
        {composer.action==='reply'?<Reply size={19}/>:<Pencil size={18}/>}
        <div className="msg-excerpt"><b>{composer.action==='edit'?'Редактирование':'Ответ · '+(target?.name||'')}</b>
          <span>{!target || target.deleted?'Сообщение удалено':target.text}</span></div>
        <button aria-label="Отменить" disabled={saving} onClick={cancelComposer}><X size={19}/></button>
      </div>}
      {tab==='chat' && loaded && !loadError && (
          <form
            className="chat-input" 
            onSubmit={(event) => {
              event.preventDefault();
              submit();
            }}
          >
            <textarea
              key={composer?.action==='edit' && saving?'saving':'draft'}
              readOnly={saving && composer?.action==='edit'}
              ref={inputRef}
              rows={1}
              defaultValue={draftRef.current}
              maxLength={MAX_LENGTH}
              enterKeyHint="send"
              placeholder="Сообщение…"
              onChange={(event) => onChange(event.target.value)}
              onKeyDown={onKeyDown}
            />

            <button
              type="submit"
              className="chat-send"
              disabled={!loaded || !hasText || saving || !!(composer && (!target || target.deleted))}
              aria-label={composer?.action==="edit"?"Сохранить":"Отправить"}
            >
              {composer?.action==='edit'?<Check size={20}/>:<ArrowUp size={25} strokeWidth={3.1} />}
            </button>
          </form>
      )}

      {group && tab === 'members' && event && (
        <div className="group-members">
          <div className="fs-block">
            <h3>О событии</h3>

            <div className="detail-facts">
              <span>
                <CalendarDays size={16} />
                {shortDay(event.date)}
              </span>
              <span>
                <Clock3 size={16} />
                {event.time}
              </span>
              <span>
                <MapPin size={16} />
                {event.place}
              </span>
            </div>

            {event.description && <p className="group-desc">{event.description}</p>}
          </div>

          <div className="fs-block">
            <h3>
              Участники · {total} из {event.capacity}
            </h3>

            {role === 'organizer' && !isGlobal && (
              <div className="checkin-bar">
                <small>
                  В день события отметь тех, кто пришёл: им выдадут штамп в GO-ПАСПОРТ.
                </small>

                <button
                  type="button"
                  className="ghost checkin-all"
                  disabled={checkBusy}
                  onClick={() =>
                    void checkIn(
                      members
                        .filter(
                          (member) =>
                            member.role !== 'organizer' &&
                            !member.attended &&
                            !attendedUids.includes(member.uid)
                        )
                        .map((member) => member.uid)
                    )
                  }
                >
                  <Check size={15} />
                  Отметить всех
                </button>

                {checkNote && <small className="checkin-note">{checkNote}</small>}
              </div>
            )}

            <div className="member-list">
              {members.map((member) => (
                <div
                  className={`member-row${member.uid === me.uid ? '' : ' clickable'}`}
                  key={member.uid}
                  role={member.uid === me.uid ? undefined : 'button'}
                  tabIndex={member.uid === me.uid ? undefined : 0}
                  onClick={() => {
                    if (member.uid !== me.uid) onOpenProfile(member.uid);
                  }}
                  onKeyDown={(keyEvent) => {
                    if (
                      member.uid !== me.uid &&
                      (keyEvent.key === 'Enter' || keyEvent.key === ' ')
                    ) {
                      keyEvent.preventDefault();
                      onOpenProfile(member.uid);
                    }
                  }}
                >
                  <Avatar
                    uid={member.uid}
                    name={member.name}
                    photoUrl={member.photoUrl}
                    size={40}
                    frame={member.prime?.frame}
                  />

                  <span className="member-name">
                    {member.name}
                    <PrimeBadge prime={member.prime} compact />
                    {member.uid === me.uid && <small>это ты</small>}
                  </span>

                  {member.role === 'organizer' && <OrganizerBadge />}

                  {role === 'organizer' &&
                    !isGlobal &&
                    member.role !== 'organizer' &&
                    (member.attended || attendedUids.includes(member.uid) ? (
                      <span className="member-stamped">
                        <Check size={13} />
                        был(а)
                      </span>
                    ) : (
                      <button
                        type="button"
                        className="member-checkin"
                        disabled={checkBusy}
                        onClick={(clickEvent) => {
                          clickEvent.stopPropagation();
                          void checkIn([member.uid]);
                        }}
                        onKeyDown={(keyEvent) => keyEvent.stopPropagation()}
                      >
                        Отметить
                      </button>
                    ))}
                </div>
              ))}
            </div>
          </div>

          {role === 'organizer' ? (
            <button className="ghost danger full-btn" onClick={onDelete}>
              <Trash2 size={16} />
              Удалить событие
            </button>
          ) : (
            <button className="ghost danger full-btn" onClick={onLeave}>
              <LogOut size={16} />
              Покинуть событие
            </button>
          )}
        </div>
      )}
    </div>
  );
}
