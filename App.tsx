import { avatarTone } from './avatarTone';
import {WinterDecor, WinterIntro, WinterSettings, useWinter} from './Winter';
import {HomeDays, datesForPeriod, type HomePeriod} from './Orbit';
import {ShareDialog,type ShareItem} from './Actions';
import {ShieldCheck} from 'lucide-react';
import {Gallery,Photos} from './Gallery';
import {goSetPhotoLike} from './goApi';
import {EventEditor,EventPhoto,centered,frameStyle,type EditedEvent} from './EventEditor';
import {goUpdateEvent,type CoverFrame} from './goApi';
import { eventCover as coverForEvent } from './eventCover';
import {EventAttendance, useEventMembers} from './EventAttendance';
import { lightAtTouch } from "./glass";
import Subpage from './Subpage';
import { useAppearance } from './useAppearance';
import { makePreviews } from './previewCache';
import { plural, shortDay } from './format';
import { lazy, Suspense, useMemo, useCallback, useEffect, useId, useRef, useState } from 'react';
import {
  Bell, CalendarDays, Check, Star, ChevronRight, Compass, MapPin, Plus, UserRoundSearch, Search, Settings, Sparkles, Users, UsersRound, UserRound, Send, Music2, Dumbbell, X, Clock3, SlidersHorizontal, Trash2, Gamepad2, Palette, Cpu, ChevronLeft, MessageCircle, LogOut, Ellipsis, Share2, Award, Ticket, Megaphone, Headset, Bookmark, TrendingUp, Pencil, Home, ImagePlus, PackageSearch
} from 'lucide-react';
import { AuroraBackground } from './aurora/AuroraBackground';
import { GlassIconButton } from './aurora/ui';
import { useTabSwipe } from './aurora/useTabSwipe';
import { useGestureNav } from './aurora/useGestureNav';
import { firebaseConfigured, storage } from './firebase';
import { deleteObject, getDownloadURL, ref as storageRef, uploadBytes } from 'firebase/storage';
import './profile.css';
import './prime.css';
import './find/findEntry.css';
import { authenticateTelegram } from './telegramAuth';
import { APP_LINKS } from './links';
import LogoMark from './LogoMark';
import { EventWheel } from './EventWheel';
import './people.css';
import Splash from './Splash';
import MatchPopup from './MatchPopup';
import { WalkPreview,OrbitInfo,useEventBookmarks } from './Orbit';
import {Footprints, Map as MapIcon} from 'lucide-react';
import './home.css';
import { PopMenu } from './PopMenu';
import './eventUi.css';
import { EventIcon } from './EventIcon';
import { collapseEventPage, expandEventPage } from './eventTransition';
import { collapsePersonPage, expandPersonPage, recentTapOrigin } from './personTransition';
import { collapseEventsPage, expandEventsPage } from './sheetTransition';
import PersonDeck, { type DeckSlide } from './PersonDeck';
import { success, tick } from './haptics';
import { flushSync } from 'react-dom';
import { readStartParam, type ShareKind } from './shareLinks';
import {
  goCreateEvent,
  goCreatePhotoPost,
  goDeletePhotoPost,
  goGetData,
  goGetLiveUpdates,
  goGetPulse,
  goLeaveEvent,
  goDeleteEvent,
  goCreateClub,
  goSetCover,
  goGetPassport,
  goGetPosts,
  goGetUserProfile,
  goJoinEvent,
  goMarkNotificationsRead,
  goSaveProfile,
  goSetPush,
  goSwipe,
  goToggleClub,
  goClaimFounder,
  goGetSaved,
  goSavePrimeFilters,
  goToggleSaved,
  goTrackImpressions,
  type ApiClub,
  type ApiMatch,
  type ApiPassport,
  type EventKind,
  type ApiNotification,
  type ApiPhotoPost,
  type ApiProfile,
  type GoData,
  type PrimeFilters,
  type PrimeView,
} from './goApi';
import { PrimeBadge, ProfilePrimeMark as PrimeMark, ProfileBanner, ProfileNameLine, frameClass } from './PrimeKit';
import PrimeDiscovery from './PrimeDiscovery';
import SavedSheet from './SavedSheet';
import {
  DEFAULT_LIMITS,
  emptyFilters,
  filtersActive,
  founderLabel,
  passesDiscovery,
  withSpotlight,
} from './primeConfig';

import GroupScreen from './GroupScreen';
import ChatsScreen from './ChatsScreen';
import EventTabs from './EventTabs';
const AppearancePanel = lazy(() => import('./ThemePicker'));
const Welcome = lazy(() => import('./Welcome'));
const MapScreen = lazy(() => import('./MapScreen'));
const FindScreen = lazy(() => import('./find/FindScreen'));
const WalkScreen = lazy(() => import('./WalkScreen'));
const PrimeScreen = lazy(() => import('./PrimeScreen'));
const PrimeStudio = lazy(() => import('./PrimeStudio'));
const PrimeInsights = lazy(() => import('./PrimeInsights'));


function LoadingPage() {
  return <div className="fs-screen go-loading" role="status" aria-label="Загрузка">
    {[1,2,3,4].map(key=><div key={key} className="loading-row" aria-hidden="true"><i/><span/></div>)}
  </div>;
}
const LocationPicker = lazy(() =>
  import('./MapScreen').then((module) => ({ default: module.LocationPicker }))
);

type TelegramWebApp = {
  initData: string;
  initDataUnsafe?: {
    user?: {
      id?: number;
      first_name?: string;
      last_name?: string;
      username?: string;
    };
    start_param?: string;
  };
  ready: () => void;
  expand: () => void;
  disableVerticalSwipes?: () => void;
  setHeaderColor?: (color: string) => void;
  setBackgroundColor?: (color: string) => void;
  openTelegramLink?: (url: string) => void;
  openLink?: (url: string) => void;
  BackButton: {
    show: () => void;
    hide: () => void;
    onClick: (callback: () => void) => void;
    offClick: (callback: () => void) => void;
  };
};

declare global {
  interface Window {
    Telegram?: { WebApp?: TelegramWebApp };
  }
}

type Tab = 'home' | 'people' | 'create' | 'communities' | 'profile';
const TAB_ORDER: readonly Tab[] = ['home', 'people', 'create', 'communities', 'profile'];

type Person = {
  uid: string;
  name: string;
  age: number;
  city: string;
  bio: string;
  interests: string[];
  color: string;
  initials: string;
  activity: string;
  photoUrl?: string;
  username?: string;
  prime?: PrimeView;
  walking?: boolean;
  fresh?: boolean;
};

const Moderation=lazy(()=>import('./Moderation'));
type EventItem = {
  frame?:CoverFrame|null;
  id: string;
  title: string;
  category: string;
  date: string;
  time: string;
  place: string;
  people: string;
  participantCount: number;
  capacity: number;
  joined: boolean;
  color: string;
  description: string;
  forYou?: boolean;
  city?: string;
  nearby?: boolean;
  createdBy?: string;
  lat?: number | null;
  lng?: number | null;
  coverUrl?: string;
  kind: EventKind;
  dropAt: number | null;
  myTicket: number | null;
};

type Club = {
  id: string;
  title: string;
  members: string;
  description: string;
  icon: string;
  keywords: string[];
  perks: string[];
  category?: string;
  ownerUid?: string;
  coverUrl?: string;
};

type Detail =
  | { type: 'person'; uid: string; fromEvent?:string }
  | { type: 'event'; id: string; members?:boolean }
  | { type: 'club'; id: string };

type ProfileForm = {
  name: string;
  age: string;
  city: string;
  bio: string;
  interests: string;
};

type TelegramAuthStatus = 'checking' | 'signed-in' | 'error' | 'not-in-telegram';

const demoPeople: Person[] = [
  {
    uid: 'demo-artem', name: 'Артём', age: 16, city: 'Рядом с тобой',
    bio: 'Ищу компанию для настолок, небольших проектов и прогулок. Люблю придумывать что-то новое.',
    interests: ['Настольные игры', 'Программирование', 'Кино'], color: 'blue', initials: 'А',
    activity: 'Ищет команду на выходные',
  },
  {
    uid: 'demo-sasha', name: 'Саша', age: 15, city: 'Твой город',
    bio: 'Рисую, слушаю музыку и хочу найти друзей, с которыми можно ходить на события.',
    interests: ['Рисование', 'Музыка', 'Прогулки'], color: 'pink', initials: 'С',
    activity: 'Открыта к новым идеям',
  },
  {
    uid: 'demo-misha', name: 'Миша', age: 17, city: 'Твой город',
    bio: 'Люблю футбол, игры и технологии. Буду рад совместным активностям.',
    interests: ['Футбол', 'Игры', 'Технологии'], color: 'green', initials: 'М',
    activity: 'Собирает игровую команду',
  },
];

const demoEvents: EventItem[] = [
  {
    id: 'demo-event-1', title: 'Вечер настолок', category: 'Встреча', date: 'Суббота',
    time: '16:00', place: 'Молодёжный центр', people: '4 из 12 участников',
    participantCount: 4, capacity: 12, joined: false, kind: 'meetup', dropAt: null, myTicket: null, color: 'lavender',
    description: 'Знакомимся, выбираем настольную игру и проводим вечер в хорошей компании. Новичкам тоже рады.',
  },
  {
    id: 'demo-event-2', title: 'Мини-хакатон', category: 'Технологии', date: 'Воскресенье',
    time: '14:00', place: 'Онлайн', people: '3 из 8 участников',
    participantCount: 3, capacity: 8, joined: false, kind: 'meetup', dropAt: null, myTicket: null, color: 'orange',
    description: 'Небольшая командная сессия: идеи, прототипы и обмен опытом. Можно прийти просто посмотреть.',
  },
  {
    id: 'demo-event-3', title: 'Прогулка с фото', category: 'Творчество', date: 'Среда',
    time: '17:30', place: 'Городской парк', people: '5 из 10 участников',
    participantCount: 5, capacity: 10, joined: false, kind: 'meetup', dropAt: null, myTicket: null, color: 'mint',
    description: 'Неспешная прогулка, фотографии на телефон и новые знакомства.',
  },
];

// Старые демо-записи оставлены в исходнике, но не показываются участникам.
void demoPeople;
void demoEvents;

const CITIES = [
  'Москва', 'Санкт-Петербург', 'Новосибирск', 'Екатеринбург', 'Казань', 'Нижний Новгород', 'Челябинск', 'Самара',
  'Омск', 'Ростов-на-Дону', 'Уфа', 'Красноярск', 'Воронеж', 'Пермь', 'Волгоград', 'Краснодар', 'Саратов', 'Тюмень',
  'Тольятти', 'Ижевск', 'Барнаул', 'Ульяновск', 'Иркутск', 'Хабаровск', 'Ярославль', 'Владивосток', 'Махачкала',
  'Томск', 'Оренбург', 'Кемерово', 'Новокузнецк', 'Рязань', 'Астрахань', 'Набережные Челны', 'Пенза', 'Липецк',
  'Киров', 'Чебоксары', 'Калининград', 'Тула', 'Курск', 'Сочи', 'Ставрополь', 'Улан-Удэ', 'Тверь', 'Магнитогорск',
  'Иваново', 'Брянск', 'Белгород', 'Сургут', 'Владимир', 'Нижний Тагил', 'Архангельск', 'Чита', 'Калуга', 'Смоленск',
  'Курган', 'Череповец', 'Орёл', 'Вологда', 'Мурманск', 'Саранск', 'Якутск', 'Йошкар-Ола', 'Тамбов', 'Кострома',
  'Нижневартовск', 'Новороссийск', 'Каменск-Уральский', 'Первоуральск',
];

const CATEGORIES = ['Встреча', 'Игры', 'Творчество', 'Технологии', 'Спорт', 'Музыка', 'Другое'];
const CLUB_CATEGORIES = ['Игры', 'Творчество', 'Технологии', 'Музыка', 'Спорт', 'Общение', 'Другое'];

const clubs: Club[] = [
  {
    id: 'gaming', title: 'Игровой клуб', members: '', category: 'Игры',
    description: 'Для тех, кто любит настолки и видеоигры. Находи команду и ходи на игровые встречи.',
    icon: 'game', keywords: ['игр', 'настол', 'гейм', 'турнир', 'game'],
    perks: ['Все игровые события в одном месте', 'Такие события появляются у тебя в «Для тебя»', 'Можно создать игровую встречу прямо из клуба'],
  },
  {
    id: 'art', title: 'Арт-комьюнити', members: '', category: 'Творчество',
    description: 'Рисование, фото, дизайн и музыка. Для тех, кто любит создавать и делиться.',
    icon: 'art', keywords: ['твор', 'рис', 'арт', 'фото', 'дизайн', 'музык'],
    perks: ['Творческие встречи и прогулки с фото', 'Такие события появляются у тебя в «Для тебя»', 'Можно создать встречу прямо из клуба'],
  },
  {
    id: 'tech', title: 'Технологии', members: '', category: 'Технологии',
    description: 'Код, электроника и пет-проекты. Собирай команду и ходи на хакатоны.',
    icon: 'tech', keywords: ['тех', 'код', 'програм', 'хакатон', 'it', 'робот'],
    perks: ['Хакатоны и встречи для разработчиков', 'Такие события появляются у тебя в «Для тебя»', 'Можно создать встречу прямо из клуба'],
  },
];

const nav = [
  { id: 'home' as const, label: 'Главная', Icon: Home },
  { id: 'people' as const, label: 'Люди', Icon: UserRoundSearch },
  { id: 'create' as const, label: 'Создать', Icon: Plus },
  { id: 'communities' as const, label: 'Сообщества', Icon: UsersRound },
  { id: 'profile' as const, label: 'Профиль', Icon: UserRound },
];

type NoticeTone = 'ok' | 'error';

// Тексты, которые сообщают о проблеме или о том, что действие сейчас недоступно.
const ERROR_NOTICE =
  /не удалось|ошибк|не настро|сначала|заполни|укажи|выбери|нужен вход|нужен файл|только внутри|не прошёл|не прошло|отменена|слишком|недоступн|ещё не|не подключена|уже прош|уже занят|уже использован|может быть до|не указан|открой go|нельзя|подожди/i;

const emptyProfileForm: ProfileForm = {
  name: '', age: '', city: '', bio: '', interests: '',
};

function ClubIcon({ id, size }: { id: string; size: number }) {
  const Icon = id === 'game'
    ? Gamepad2
    : id === 'art'
      ? Palette
      : id === 'tech'
        ? Cpu
        : id === 'music'
          ? Music2
          : id === 'sport'
            ? Dumbbell
            : UsersRound;

  return <Icon size={size} />;
}

const norm = (value: string) => value.trim().toLowerCase();

function sameInterest(a: string, b: string) {
  const x = norm(a);
  const y = norm(b);

  if (!x || !y) return false;

  return x === y ||
    (x.length >= 4 && y.length >= 4 && (x.includes(y) || y.includes(x)));
}

function matchNoticeKey(items: ApiNotification[]) {
  return items.filter(n=>n.type==='match').map(n=>n.id).sort().join(',');
}

function commonInterests(count: number) {
  return count + ' ' + plural(count, ['общий интерес', 'общих интереса', 'общих интересов']);
}

function scorePerson(me: ApiProfile | null, person: Person) {
  if (!me) return { score: 0, percent: 0, shared: [] as string[] };

  const mine = me.interests || [];
  const shared = person.interests.filter(
    (tag) => mine.some((interest) => sameInterest(interest, tag))
  );

  let score = shared.length * 3;

  const sameCity = Boolean(
    me.city &&
    person.city &&
    norm(me.city) === norm(person.city)
  );

  if (sameCity) score += 3;

  const diff = Math.abs((me.age || 0) - person.age);

  score += diff === 0
    ? 3
    : diff === 1
      ? 2
      : diff <= 2
        ? 1
        : 0;

  if (person.photoUrl) score += 1;

  const maxScore =
    Math.min(5, Math.max(1, mine.length, person.interests.length)) * 3 + 7;

  const percent = Math.max(
    5,
    Math.min(99, Math.round((score / maxScore) * 100))
  );

  return { score, percent, shared };
}

function todayStr() {
  const date = new Date();

  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function isUpcoming(date: string) {
  return /^\d{4}-\d{2}-\d{2}$/.test(date)
    ? date >= todayStr()
    : true;
}

function withinDays(date: string, days: number) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;

  const diff =
    (new Date(`${date}T12:00:00`).getTime() - Date.now()) / 86400000;

  return diff <= days;
}

function eventInClub(event: EventItem, club: Club) {
  const value = norm(`${event.category} ${event.title}`);

  return club.keywords.some((word) => value.includes(word));
}

function isForYou(
  me: ApiProfile | null,
  joined: string[],
  event: EventItem,
  clubList: Club[] = clubs
) {
  const byClub = clubList.some(
    (club) => joined.includes(club.id) && eventInClub(event, club)
  );

  const value = norm(`${event.title} ${event.category} ${event.description}`);

  const byInterest = (me?.interests || []).some((tag) => {
    const interest = norm(tag);

    return interest.length >= 3 && value.includes(interest);
  });

  return byClub || byInterest;
}

function initialsFor(name: string) {
  return name.trim().slice(0, 1).toUpperCase() || '?';
}

function colorFor(uid: string) {
  const colors = ['blue', 'pink', 'green'];
  let hash = 0;

  for (let index = 0; index < uid.length; index += 1) {
    hash = (hash * 31 + uid.charCodeAt(index)) | 0;
  }

  return colors[Math.abs(hash) % colors.length];
}

function toPerson(profile: ApiProfile): Person {
  return {
    uid: profile.uid,
    name: profile.name || 'Участник GO',
    age: Number(profile.age || 0),
    city: profile.city || 'Город не указан',
    bio: profile.bio || 'Пока ничего не рассказал о себе.',
    interests: Array.isArray(profile.interests) ? profile.interests : [],
    color: colorFor(profile.uid),
    initials: initialsFor(profile.name || ''),
    activity: 'Открыт к совместным активностям',
    photoUrl: profile.photoUrl || '',
    username: profile.username || '',
    prime: profile.prime,
    walking: profile.walking === true,
    fresh: profile.fresh === true,
  };
}

function toClub(club: ApiClub): Club {
  const category = club.category || 'Другое';

  const icon = club.icon ||
    (
      category === 'Игры'
        ? 'game'
        : category === 'Творчество'
          ? 'art'
          : category === 'Технологии'
            ? 'tech'
            : category === 'Музыка'
              ? 'music'
              : category === 'Спорт'
                ? 'sport'
                : 'users'
    );

  return {
    id: club.id,
    title: club.title,
    members: String(Number(club.memberCount || 0)),
    description: club.description || 'Сообщество участников GO.',
    icon,
    keywords: [norm(category), norm(club.title)].filter(Boolean),
    perks: [
      'Общайся с участниками по интересам',
      'Следи за событиями сообщества',
      'Создавай совместные активности',
    ],
    category,
    ownerUid: club.ownerUid || '',
    coverUrl: club.coverUrl || '',
  };
}

function eventColor(category: string) {
  const value = category.toLowerCase();

  if (
    value.includes('тех') ||
    value.includes('код') ||
    value.includes('онлайн') ||
    value.includes('спорт')
  ) {
    return 'orange';
  }

  if (
    value.includes('твор') ||
    value.includes('фото') ||
    value.includes('арт')
  ) {
    return 'mint';
  }

  return 'lavender';
}

function toEvent(event: GoData['events'][number]): EventItem {
  const count = Number(event.participantCount || 0);
  const capacity = Number(event.capacity || 30);

  return {
    id: event.id,
    title: event.title,
    category: event.category || 'Встреча',
    date: event.date,
    time: event.time,
    place: event.place,
    city: event.city || '',
    people: `${count} из ${capacity} участников`,
    participantCount: count,
    capacity,
    joined: event.joined,
    createdBy: event.createdBy || '',
    color: eventColor(event.category || ''),
    description: event.description,
    lat: event.lat ?? null,
    lng: event.lng ?? null,
    coverUrl: event.coverUrl || '',
    frame:event.frame,
    kind: event.kind || 'meetup',
    dropAt: event.dropAt ?? null,
    myTicket: event.myTicket ?? null,
  };
}

function displayDate(value: string) {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return new Date(`${value}T12:00:00`).toLocaleDateString('ru-RU', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
    });
  }

  return value;
}

const KIND_LABEL: Record<EventKind, string> = {
  meetup: 'Встреча',
  gather: 'GO-СБОР',
  drop: 'GO-ДРОП',
};

function ticketLabel(ticket: number, capacity: number) {
  return `№ ${String(ticket).padStart(3, '0')} / ${capacity}`;
}

function countdownLabel(ms: number) {
  const total = Math.max(0, Math.floor(ms / 1000));
  const days = Math.floor(total / 86400);
  const hours = Math.floor((total % 86400) / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  const two = (value: number) => String(value).padStart(2, '0');

  return days > 0
    ? `${days} д ${two(hours)}:${two(minutes)}:${two(seconds)}`
    : `${two(hours)}:${two(minutes)}:${two(seconds)}`;
}

function KindBadge({ kind }: { kind: EventKind }) {
  if (kind === 'meetup') return null;

  return <i className={`kind-badge kind-${kind}`}>{KIND_LABEL[kind]}</i>;
}

// Кнопка записи на событие. Для GO-ДРОПа сама тикает раз в секунду до открытия.
function JoinButton({
  event,
  onJoin,
}: {
  event: EventItem;
  onJoin: (id: string) => void;
}) {
  const [now, setNow] = useState(() => Date.now());
  const opensIn = event.kind === 'drop' && event.dropAt ? event.dropAt - now : 0;

  useEffect(() => {
    if (event.kind !== 'drop' || !event.dropAt || event.dropAt <= Date.now()) {
      return;
    }

    const timer = window.setInterval(() => {
      const current = Date.now();
      setNow(current);

      if (event.dropAt && current >= event.dropAt) {
        window.clearInterval(timer);
      }
    }, 1000);

    return () => window.clearInterval(timer);
  }, [event.kind, event.dropAt]);

  const full = event.participantCount >= event.capacity;
  const closed = opensIn > 0;

  return (
    <button
      className={`ep-cta${event.kind === 'drop' ? ' ep-cta-drop' : ''}`}
      onClick={() => onJoin(event.id)}
      disabled={full || closed}
    >
      {full
        ? 'Мест больше нет'
        : closed
          ? `Дроп откроется через ${countdownLabel(opensIn)}`
          : event.kind === 'drop'
            ? 'Забрать место'
            : <><MessageCircle size={19}/> Присоединиться</>}
    </button>
  );
}

// GO-ПАСПОРТ: уровень, штампы и достижения. Данные считает сервер.
let passportCache: ApiPassport | null = null;

function PassportCard() {
  const [passport, setPassport] = useState<ApiPassport | null>(passportCache);
  const [error, setError] = useState('');
  const [open, setOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;

    goGetPassport()
      .then((result) => {
        passportCache = result;
        if (!cancelled) setPassport(result);
      })
      .catch((reason: unknown) => {
        if (!cancelled) setError(errorMessage(reason));
      });

    return () => {
      cancelled = true;
    };
  }, []);

  if (error) {
    return (
      <section className="passport passport-mini">
        <div className="passport-fail">
          <span className="toast-mark" aria-hidden="true">!</span>
          Паспорт не загрузился
        </div>
      </section>
    );
  }

  if (!passport) {
    return (
      <section className="passport passport-mini" aria-busy="true">
        <div className="passport-skeleton" />
      </section>
    );
  }

  const span = passport.nextLevelXp
    ? passport.nextLevelXp - passport.levelFromXp
    : 0;

  const percent = passport.nextLevelXp && span > 0
    ? Math.min(100, Math.round(((passport.xp - passport.levelFromXp) / span) * 100))
    : 100;

  const slots = Math.max(6, Math.ceil(passport.stamps.length / 3) * 3);

  return (
    <section className={`passport passport-mini${open ? ' is-open' : ''}`}>
      <button
        type="button"
        className="passport-toggle"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
      >
        <span className="passport-title">
          <b>Уровень {passport.level}</b>
          <small>{passport.levelName}</small>
        </span>

        <span className="passport-count">
          <b>{passport.stampCount}</b>
          <small>{plural(passport.stampCount, ['штамп', 'штампа', 'штампов'])}</small>
        </span>

        <ChevronRight size={18} className="passport-chevron" />
      </button>

      <div className="passport-bar" aria-label={`Опыт ${passport.xp}`}>
        <i style={{ width: `${percent}%` }} />
      </div>

      <div className="passport-more" aria-hidden={!open}>
        <div className="passport-more-inner">
          <small className="passport-next">
            {passport.nextLevelXp
              ? `До следующего уровня: ${passport.nextLevelXp - passport.xp} оч.`
              : 'Максимальный уровень'}
          </small>

          <div className="stamp-grid">
            {Array.from({ length: slots }).map((_, index) => {
              const stamp = passport.stamps[index];

              return stamp ? (
                <div
                  className={`stamp stamp-${stamp.kind}`}
                  key={stamp.id}
                  style={{ ['--tilt' as string]: `${((index * 7) % 11) - 5}deg` }}
                  title={stamp.title}
                >
                  <b>{stamp.title}</b>
                  <small>
                    {stamp.role === 'host' ? 'организатор' : displayDate(stamp.date)}
                  </small>
                </div>
              ) : (
                <div className="stamp stamp-empty" key={`empty-${index}`} />
              );
            })}
          </div>

          <div className="achievements">
            {passport.achievements.map((item) => (
              <div
                className={`achievement${item.earned ? ' earned' : ''}`}
                key={item.id}
              >
                <span className="achievement-icon">
                  <Award size={16} />
                </span>

                <span className="achievement-text">
                  <b>{item.title}</b>
                  <small>{item.text}</small>
                </span>

                <em>
                  {item.progress}/{item.target}
                </em>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

function errorMessage(error: unknown) {
  if (error && typeof error === 'object' && 'message' in error) {
    return String(
      (error as { message?: unknown }).message || 'Неизвестная ошибка'
    );
  }

  return String(error || 'Неизвестная ошибка');
}

async function prepareImage(file: File, max = 1280): Promise<Blob> {
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement('canvas');

  canvas.width = Math.round(bmp.width * k);
  canvas.height = Math.round(bmp.height * k);

  canvas.getContext('2d')!.drawImage(
    bmp,
    0,
    0,
    canvas.width,
    canvas.height
  );

  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) => blob
        ? resolve(blob)
        : reject(new Error('Не удалось обработать фото')),
      'image/jpeg',
      0.85
    )
  );
}

// Обложка: центральная обрезка 16:9. Именно этот кадр видно в превью,
// в карточках и в шапке события, поэтому сюрпризов после публикации нет.
const prepareEventPhoto=(file:File)=>prepareCover(file,true);
async function prepareCover(file: File, full=false): Promise<Blob> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Нужен файл-картинка');
  }

  if (file.size > 25 * 1024 * 1024) {
    throw new Error('Файл слишком большой, выбери до 25 МБ');
  }

  let bmp: ImageBitmap;

  try {
    bmp = await createImageBitmap(file);
  } catch {
    throw new Error('Не удалось открыть фото. Попробуй JPG или PNG');
  }

  const WIDTH = 1280;
  const HEIGHT = 720;
  const ratio = full ? bmp.width/bmp.height : WIDTH / HEIGHT;

  let sw = bmp.width;
  let sh = bmp.height;

  if (sw / sh > ratio) {
    sw = Math.round(sh * ratio);
  } else {
    sh = Math.round(sw / ratio);
  }

  const sx = Math.round((bmp.width - sw) / 2);
  const sy = Math.round((bmp.height - sh) / 2);
  const k = Math.min(1, full ? 1920/Math.max(sw,sh) : WIDTH / sw);

  const canvas = document.createElement('canvas');
  canvas.width = Math.round(sw * k);
  canvas.height = Math.round(sh * k);

  canvas.getContext('2d')!.drawImage(
    bmp, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height
  );

  bmp.close?.();

  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) => blob
        ? resolve(blob)
        : reject(new Error('Не удалось обработать фото')),
      'image/jpeg',
      0.85
    )
  );
}

// Обложка поверх нарисованной картинки по категории: пока фото грузится
// (или если оно не открылось), остаётся привычная заставка, без скачков вёрстки.
// уже загруженные обложки показываем сразу, без повторного проявления
const readyCovers = new Set<string>();

function CoverArt({ url, category, icon, frame }: { frame?:CoverFrame|null; url?: string; category: string; icon?: boolean }) {
  const initial = () => (url && readyCovers.has(url) ? 'ready' : 'loading');
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>(initial);

  useEffect(() => {
    setState(initial());
  }, [url]);

  return (
    <>
      {(!url || state !== 'ready') && <EventArt category={category} icon={icon && (!url || state === 'failed')} />}

      {url && state !== 'failed' && (
        <img
          style={frameStyle(frame)}
          className={`cover-photo${state === 'ready' ? ' is-ready' : ''}`}
          src={url}
          alt=""
          loading={icon ? 'eager' : 'lazy'}
          decoding={state === 'ready' ? 'sync' : 'async'}
          onLoad={() => {
            readyCovers.add(url);
            setState('ready');
          }}
          onError={() => setState('failed')}
        />
      )}
    </>
  );
}

// Выбор обложки в формах: превью в том же кадре 16:9, что увидят участники.
function CoverPicker({
  blob,
  disabled,
  onPick,
  onClear,
}: {
  blob: Blob | null;
  disabled?: boolean;
  onPick: (file: File) => void;
  onClear: () => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState('');

  useEffect(() => {
    if (!blob) {
      setPreview('');
      return;
    }

    const url = URL.createObjectURL(blob);
    setPreview(url);

    return () => URL.revokeObjectURL(url);
  }, [blob]);

  const choose = () => inputRef.current?.click();

  return (
    <div className="cover-picker">
      <input
        ref={inputRef}
        className="visually-hidden-input"
        type="file"
        accept="image/*"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (file) onPick(file);
        }}
      />

      {preview ? (
        <div className="cover-picker-preview">
          <img src={preview} alt="Обложка" />

          <div className="cover-picker-actions">
            <GlassIconButton
              label="Заменить обложку"
              size="sm"
              disabled={disabled}
              onClick={choose}
            >
              <Pencil size={15} />
            </GlassIconButton>

            <GlassIconButton
              label="Убрать обложку"
              size="sm"
              disabled={disabled}
              onClick={onClear}
            >
              <X size={16} />
            </GlassIconButton>
          </div>
        </div>
      ) : (
        <button
          type="button"
          className="cover-picker-empty"
          onClick={choose}
          disabled={disabled}
        >
          <ImagePlus size={22} />
          <b>Добавить обложку</b>
          <small>Необязательно</small>
        </button>
      )}
    </div>
  );
}

// Если у события нет своей обложки, она рисуется по категории.
type ArtKind = 'crowd' | 'city' | 'field' | 'grid';

function artFor(category: string): {
  a: string;
  b: string;
  glow: string;
  kind: ArtKind;
} {
  const value = norm(category);

  if (value.includes('муз')) return { a: '#1a1040', b: '#9874F5', glow: '#E5A0D4', kind: 'crowd' };
  if (value.includes('спорт')) return { a: '#1c1348', b: '#7a5ae0', glow: '#F2A5A0', kind: 'field' };
  if (value.includes('игр')) return { a: '#1d1052', b: '#a06cf0', glow: '#D7C5FF', kind: 'grid' };
  if (value.includes('тех')) return { a: '#15123f', b: '#6a48d8', glow: '#BBA1FF', kind: 'city' };
  if (value.includes('твор') || value.includes('фото') || value.includes('арт')) {
    return { a: '#2a1452', b: '#c068c8', glow: '#F2A5A0', kind: 'city' };
  }

  return { a: '#1c1248', b: '#8a60ea', glow: '#E5A0D4', kind: 'crowd' };
}

function EventArt({ category, icon }: { category: string; icon?: boolean }) {
  const art = artFor(category);
  // у каждой обложки свои id градиентов, иначе при удалении соседней картинка мигает
  const key = useId().replace(/:/g, '');
  const heads = Array.from({ length: 14 }, (_, i) => ({
    x: 14 + i * 28 + (i % 3) * 4,
    y: 236 + ((i * 7) % 5) * 6,
    r: 13 + (i % 4) * 2,
  }));

  return (
    <svg
      className="art"
      viewBox="0 0 400 300"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`art-bg-${key}`} x1="0" y1="0" x2="0.4" y2="1">
          <stop offset="0" stopColor={art.b} />
          <stop offset="1" stopColor={art.a} />
        </linearGradient>
        <radialGradient id={`art-glow-${key}`} cx="50%" cy="30%" r="60%">
          <stop offset="0" stopColor={art.glow} stopOpacity=".75" />
          <stop offset="1" stopColor={art.glow} stopOpacity="0" />
        </radialGradient>
      </defs>

      <rect width="400" height="300" fill={`url(#art-bg-${key})`} />
      <rect width="400" height="300" fill={`url(#art-glow-${key})`} />

      {icon && (
        <g className="event-landscape">
          <defs>
            <linearGradient id={`sky-${key}`} x2="0" y2="1">
              <stop stopColor={art.kind === 'field' ? '#1a4263' : art.a} />
              <stop offset=".34" stopColor={art.kind === 'field' ? '#69b7c8' : art.b} />
              <stop offset=".57" stopColor={art.kind === 'field' ? '#ffd6aa' : art.glow} />
              <stop offset="1" stopColor="#0d1426" />
            </linearGradient>
          </defs>
          <rect width="400" height="300" fill={`url(#sky-${key})`} />
          <circle cx="226" cy="112" r="37" fill="#fff5da" />
          <path fill="#fff" opacity=".34" d="M92 93l75-3 31 3zm122 27 60-5 36 5zm-84 6 36-4 55 4z"/>
          {art.kind === 'field' && (<>
          <path fill="#788da5" d="M0 173L126 109l25 16 24-19 35 33 19-9 24 11 45-36 102 66v90H0Z"/>
          <path fill="#e0eef4" d="M150 126l25-20 35 33-27-18 3 8-14-14-5 10 1-7zM253 141l45-36-16 20 1-6z"/>
          <path fill="#405e7e" d="M0 191l104-69 27 6 57 34 47-12 55-32 110 20v155H0Z"/>
          <path fill="#acd5de" d="M92 164h220v70H92z"/>
          <path fill="#fff3cd" d="M180 166h56l-28 2zm15 5h49l-33 2zm-6 7h44l-35 2z"/>
          <path fill="#233952" d="M0 134l111 8 42 13 43 15-71 2 62 12-73 16H0zm400-6-121 17-52 17 42 6-37 12 168 19z"/>
          <path fill="#102138" d="M0 143l115 35 63 18 115-27 107-3v134H0z"/>
          <g fill="#102138">
            {[109,121,130,135,144,157,259,269,278,285,293].map((x,i) => (
              <path key={x} transform={`translate(${x} ${196-Math.abs(x-178)*.19}) scale(${.5+(i*7%5)*.23})`}
                d="M0-41l-6 17h3l-6 12h4L-12 1h24L5-12h4L3-24h3Z" />
            ))}
          </g>
          </>)}
          {art.kind !== 'field' && (
            <g>
              <rect y="139" width="400" height="161" fill="#343050" />
              {[28,52,36,19,12,25,42,66,34,25,47,51].map((h,i) => (
                <g key={i} transform={`translate(${96+i*18} ${151-h})`}>
                  <rect width="19" height={h+15} fill={i%2 ? '#373055' : '#504773'} />
                  {Array.from({length:Math.floor(h/7)},(_,j) => (
                    <path key={j} stroke="#ffe0ab" strokeWidth="2" opacity={(i+j)%3 ? .7 : .2}
                      d={`M3 ${5+j*7}h3m4 0h4`} />
                  ))}
                </g>
              ))}
              <path fill="#181832" d="M0 140h130v-26h21v40h27v11h39v-7h29v-29h29v14h125v157H0z"/>
              <path stroke="#a49cd4" strokeWidth="2" fill="none" d="M110 135q83 67 178-6M143 152v43m23-34v32m26-26v30m26-33v27m21-32v34m21-44v45"/>
              <path fill="#0c1021" d="M0 174h400v126H0z"/>
            </g>
          )}
        </g>
      )}
      {icon && <EventIcon category={norm(category)} dark={art.a} />}

      {!icon && art.kind === 'crowd' && (
        <>
          <g fill={art.glow} opacity=".2">
            <path d="M70 0l40 0 -70 240z" />
            <path d="M170 0l36 0 -20 240z" />
            <path d="M250 0l36 0 56 240z" />
            <path d="M330 0l30 0 60 200z" />
          </g>
          <g fill="#0a0518">
            {heads.map((h, i) => (
              <g key={i}>
                <circle cx={h.x} cy={h.y} r={h.r} />
                <path
                  d={`M${h.x - h.r - 8} 310c0-40 ${h.r}-52 ${h.r + 8}-52s${h.r + 8} 12 ${h.r + 8} 52z`}
                />
              </g>
            ))}
          </g>
        </>
      )}

      {!icon && art.kind === 'city' && (
        <g fill="#0a0518" opacity=".92">
          <path d="M0 300V190h30v-40h26v40h20v-70h30v70h22v-30h24v30h18v-100h34v100h22v-60h26v60h20v-84h30v84h24v-40h28v40h16v-20h30v20h20v110z" />
          <g fill={art.glow} opacity=".55">
            {Array.from({ length: 26 }, (_, i) => (
              <rect key={i} x={20 + (i * 47) % 360} y={170 + ((i * 29) % 100)} width="5" height="7" rx="1" />
            ))}
          </g>
        </g>
      )}

      {!icon && art.kind === 'field' && (
        <g fill="none" stroke={art.glow} strokeWidth="3" opacity=".5">
          <ellipse cx="200" cy="280" rx="260" ry="90" />
          <ellipse cx="200" cy="280" rx="170" ry="56" />
          <path d="M200 190v180" />
          <circle cx="200" cy="140" r="28" fill={art.glow} fillOpacity=".25" stroke="none" />
        </g>
      )}

      {!icon && art.kind === 'grid' && (
        <g stroke={art.glow} strokeWidth="1.5" opacity=".4" fill="none">
          {Array.from({ length: 9 }, (_, i) => (
            <path key={i} d={`M${200 + (i - 4) * 12} 150L${200 + (i - 4) * 70} 300`} />
          ))}
          {Array.from({ length: 6 }, (_, i) => (
            <path key={i} d={`M0 ${160 + i * i * 6}h400`} />
          ))}
          <rect x="150" y="70" width="100" height="56" rx="14" fill={art.glow} fillOpacity=".18" />
        </g>
      )}
    </svg>
  );
}

function withJoin(event: EventItem, joined: boolean, count: number): EventItem {
  const safe = Math.max(0, count);

  return {
    ...event,
    joined,
    participantCount: safe,
    people: `${safe} из ${event.capacity} участников`,
  };
}



function ConfirmDialog({
  title,
  text,
  confirmLabel,
  busy,
  onConfirm,
  onCancel,
}: {
  title: string;
  text: string;
  confirmLabel: string;
  busy: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <div
      className="confirm-backdrop"
      onClick={() => {
        if (!busy) onCancel();
      }}
    >
      <div
        className="confirm-dialog"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-title"
        onClick={(event) => event.stopPropagation()}
      >
        <h3 id="confirm-title">{title}</h3>
        <p>{text}</p>

        <div className="confirm-actions">
          <button className="ghost" onClick={onCancel} disabled={busy}>
            Отмена
          </button>

          <button className="primary danger" onClick={onConfirm} disabled={busy}>
            {busy ? 'Подожди…' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

export default function App() {
  const {enabled:winter}=useWinter();
  const [introDone,setIntroDone]=useState(false);
  const [period,setPeriod]=useState<HomePeriod>('all');
  const [tab, setTab] = useState<Tab>('home');
  const [swipeLock, setSwipeLock] = useState(false);
  const [tabDir, setTabDir] = useState<'left' | 'right' | ''>('');
  const mainRef = useRef<HTMLElement | null>(null);
  const [detail, setDetail] = useState<Detail | null>(null);
  const [notice, setNoticeText] = useState('');
  const [noticeTone, setNoticeTone] = useState<NoticeTone>('ok');

  // Тон уведомления: ошибки и «нельзя» — со знаком «!», успех — с галочкой.
  // useCallback: функция передаётся в экраны как onNotice, ссылка должна быть стабильной.
  const setNotice = useCallback((message: string, tone?: NoticeTone) => {
    setNoticeText(message);
    setNoticeTone(tone ?? (ERROR_NOTICE.test(message) ? 'error' : 'ok'));
  }, []);
  const [authStatus, setAuthStatus] = useState<TelegramAuthStatus>('checking');
  const [dataLoading, setDataLoading] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  const [query, setQuery] = useState('');
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [profileEditing, setProfileEditing] = useState(false);
  const [profileForm, setProfileForm] = useState<ProfileForm>(emptyProfileForm);
  const [profile, setProfile] = useState<ApiProfile | null>(null);
  const [events, setEvents] = useState<EventItem[]>([]);
  const [allPeople, setAllPeople] = useState<Person[]>([]);
  const [people, setPeople] = useState<Person[]>([]);
  const [clubCounts, setClubCounts] = useState<Record<string, number>>({});
  const [communityClubs, setCommunityClubs] = useState<Club[]>(clubs);
  const [initialLoaded, setInitialLoaded] = useState(false);
  const [bootError, setBootError] = useState('');
  const [bootNonce, setBootNonce] = useState(0);
  const [groupId, setGroupId] = useState<string | null>(null);
  const [globalChatOpen, setGlobalChatOpen] = useState(false);
  // Анкеты, которых нет в загруженных списках (открыты из чата и т.п.).
  const [remotePeople, setRemotePeople] = useState<Record<string, Person>>({});
  const [eventMenu, setEventMenu] = useState(false);
  const [clubCat, setClubCat] = useState('Все');
  const [greeted, setGreeted] = useState(false);
  const [chatsOpen, setChatsOpen] = useState<false|true|'matches'>(false);
  const [matchPopup, setMatchPopup] = useState<string | null>(null);
  const [wheelNonce, setWheelNonce] = useState(0);
  const [centerUid, setCenterUid] = useState('');
  const [themeHint, setThemeHint] = useState(false);
  const [postponed,setPostponed]=useState(false);
  const welcomeBack=useRef<(()=>void)|null>(null);
  const registering=initialLoaded && authStatus==='signed-in' && !profile && !postponed;
  const [confirm, setConfirm] = useState<{
    kind: 'leave' | 'delete';
    id: string;
  } | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [clubCreateOpen, setClubCreateOpen] = useState(false);
  const [clubCreating, setClubCreating] = useState(false);
  const [editingEvent,setEditingEvent]=useState<EventItem|null>(null);
  const [eventFrame,setEventFrame]=useState(centered);
  const [eventCover, setEventCover] = useState<Blob | null>(null);
  const [clubCover, setClubCover] = useState<Blob | null>(null);
  const [coverBusy, setCoverBusy] = useState(false);
  const coverEditRef = useRef<HTMLInputElement>(null);
  const coverTargetRef = useRef<{ kind: 'event' | 'club'; id: string } | null>(null);
  const [clubForm, setClubForm] = useState({
    title: '',
    description: '',
    category: 'Общение',
  });
  const [photoPosts, setPhotoPosts] = useState<ApiPhotoPost[]>([]);
  const [eventStep, setEventStep] = useState(0);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [matches, setMatches] = useState<ApiMatch[]>([]);
  const [notifications, setNotifications] = useState<ApiNotification[]>([]);
  // Only advance the match baseline after the matching profiles have loaded.
  const matchBaseline = useRef({count:0, notices:''});
  const readIds = useRef(new Set<string>());
  const snapshotVersion = useRef(0);
  const applyNotifications = (items: ApiNotification[]) => {
    setNotifications(items.map(n => !n.read && readIds.current.has(n.id) ? {...n,read:true} : n));
  };
  const [clubJoined, setClubJoined] = useState<string[]>([]);
  const [viewPost,setViewPost]=useState<{uid:string;id:string}|null>(null);
  const [likeError,setLikeError]=useState('');
  const pendingLikes=useRef(new Set<string>());
  function openPhoto(uid:string,id:string){setLikeError('');setViewPost({uid,id});}
  async function reactPhoto(post:ApiPhotoPost,liked:boolean){
    if(!viewPost||!profile||pendingLikes.current.has(post.id))return;
    const targetUid=viewPost.uid;
    const update=(reaction:Pick<ApiPhotoPost,'liked'|'likeCount'>)=>{
      const patch=(list:ApiPhotoPost[])=>list.map(p=>p.id===post.id?{...p,...reaction}:p);
      if(targetUid===profile.uid)setPhotoPosts(patch);
      setPersonPosts(old=>old.uid===targetUid?{...old,posts:patch(old.posts)}:old);
    };
    setLikeError('');pendingLikes.current.add(post.id);
    update({liked,likeCount:Math.max(0,(post.likeCount||0)+(liked?1:-1))});
    try{
      update(await goSetPhotoLike({targetUid,postId:post.id,liked}));
    }catch{
      update({liked:post.liked,likeCount:post.likeCount});
      setLikeError('Не удалось сохранить реакцию. Попробуй ещё раз.');
    }finally{pendingLikes.current.delete(post.id);}
  }
  const [kbOpen, setKbOpen] = useState(false);
  const [createStarted, setCreateStarted] = useState(false);
  const [eventsOpen, setEventsOpen] = useState<false|true|'joined'|'saved'>(false);
  const [eventFilter, setEventFilter] = useState<'all' | 'you' | 'near' | 'today' | 'week' | 'gather' | 'drop'>('all');
  const [onlyMyCity, setOnlyMyCity] = useState(false);
  const [cityOther, setCityOther] = useState(false);
  const [ageRange, setAgeRange] = useState<'any' | '1' | '2'>('any');
  const [personPosts, setPersonPosts] = useState<{
    uid: string;
    posts: ApiPhotoPost[];
  }>({
    uid: '',
    posts: [],
  });

  const [eventForm, setEventForm] = useState({
    title: '',
    description: '',
    category: 'Встреча',
    date: '',
    time: '',
    place: '',
    capacity: '12',
    kind: 'meetup' as EventKind,
    dropAt: '',
    lat: null as number | null,
    lng: null as number | null,
  });

  const [mapOpen, setMapOpen] = useState(false);
  const [findOpen, setFindOpen] = useState(false);
  const findBackRef = useRef<(() => boolean) | null>(null);
  const [walkOpen, setWalkOpen] = useState(false);
  const [sharing,setSharing]=useState<ShareItem|null>(null);
  const [level,setLevel]=useState<GoData['moderationRole']>(null);
  const [adminOpen,setAdminOpen]=useState(false);
  const adminBack=useRef<null|(()=>boolean)>(null);
  const [brandMenu, setBrandMenu] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [primeScreen, setPrimeScreen] = useState<'' | 'page' | 'studio' | 'insights'>('');
  const [filters, setFilters] = useState<PrimeFilters>(emptyFilters);
  const [filtersSaving, setFiltersSaving] = useState(false);
  const [swipeCount, setSwipeCount] = useState(0);
  const [savedOpen, setSavedOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState<boolean | 'appearance'>(false);
  const [savedPeople, setSavedPeople] = useState<ApiProfile[]>([]);
  const [savedUids, setSavedUids] = useState<string[]>([]);
  const [savedLimit, setSavedLimit] = useState<number | null>(null);
  const [savedLoading, setSavedLoading] = useState(false);
  const savedFetch = useRef(0);

  const loadedRef = useRef(false);
  const previews = useMemo(() => makePreviews(), [profile?.uid, profile?.age, authStatus]);
  useEffect(()=>{previews.retain(new Set(events.filter(e=>e.joined).map(e=>e.id)));},[previews,events]);
  const pendingOps = useRef(new Set<string>());
  const [optimistic, setOptimistic] = useState<Record<string,boolean>>({});
  const begin = (key:string, value:boolean) => {
    if(pendingOps.current.has(key)) return false;
    pendingOps.current.add(key);
    setOptimistic(old => ({...old,[key]:value}));
    return true;
  };
  const finish = (key:string) => {
    pendingOps.current.delete(key);
    setOptimistic(old => { const next={...old}; delete next[key]; return next; });
  };
  const inClub = (id:string) => optimistic['club:'+id] ?? clubJoined.includes(id);
  const bookmarked = (id:string) => optimistic['saved:'+id] ?? savedUids.includes(id);
  const pushOn = optimistic.push ?? (profile?.pushEnabled !== false);
  const joinBusy = useRef(new Set<string>());
  const [joining, setJoining] = useState<Set<string>>(new Set());
  const avatarInputRef = useRef<HTMLInputElement>(null);
  const postInputRef = useRef<HTMLInputElement>(null);
  const founderTried = useRef(false);
  const filtersLoadedRef = useRef(false);
  const savedLoadedRef = useRef(false);
  const impressionBuf = useRef<string[]>([]);
  const impressionSeen = useRef(new Set<string>());

  const rankedPeople = useMemo(() => people
    .map((person) => ({
      person,
      score: scorePerson(profile, person).score,
    }))
    .sort((a, b) => b.score - a.score)
    .map((item) => item.person), [people, profile]);

  const upcomingEvents: EventItem[] = events
    .filter((event) => isUpcoming(event.date))
    .map((event) => ({
      ...event,
      forYou: isForYou(profile, clubJoined, event, communityClubs),
      nearby: Boolean(
        profile?.city &&
        event.city &&
        norm(profile.city) === norm(event.city)
      ),
    }))
    .sort(
      (a, b) =>
        Number(Boolean(b.nearby)) - Number(Boolean(a.nearby)) ||
        `${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`)
    );

  const filteredEvents = upcomingEvents.filter((event) =>
    eventFilter === 'all'
      ? true
      : eventFilter === 'you'
        ? Boolean(event.forYou)
        : eventFilter === 'near'
          ? Boolean(event.nearby)
          : eventFilter === 'gather' || eventFilter === 'drop'
            ? event.kind === eventFilter
            : eventFilter === 'today'
              ? event.date === todayStr()
              : withinDays(event.date, 7)
  );

  const passesFilters = (person: Person) => {
    if (
      onlyMyCity &&
      profile?.city &&
      norm(person.city) !== norm(profile.city)
    ) {
      return false;
    }

    if (
      ageRange !== 'any' &&
      profile &&
      Math.abs(person.age - profile.age) > Number(ageRange)
    ) {
      return false;
    }

    return true;
  };

  const isPrime = Boolean(profile?.prime?.active);
  const appearance = useAppearance(isPrime);

  // Самые частые интересы среди загруженных анкет — варианты для расширенного поиска.
  const discoveryOptions = (() => {
    const counts = new Map<string, number>();

    for (const person of allPeople) {
      for (const interest of person.interests) {
        const key = interest.trim();

        if (key) counts.set(key, (counts.get(key) || 0) + 1);
      }
    }

    return [...counts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 14)
      .map(([interest]) => interest);
  })();
  const primeFiltersOn = isPrime && filtersActive(filters);

  // Spotlight занимает каждый пятый показ, остальные анкеты идут в прежнем порядке.
  const swipePeople = withSpotlight(
    rankedPeople.filter(
      (person) =>
        passesFilters(person) &&
        (!primeFiltersOn ||
          passesDiscovery(filters, person, scorePerson(profile, person).percent))
    ),
    swipeCount
  );

  const matchedPeople = matches
    .map((match) => {
      // Сервер уже передал профиль напрямую из документа мэтча.
      if (match.profile) {
        return toPerson(match.profile);
      }

      // Резервный вариант для старых записей.
      const otherUid = match.memberUids.find(
        (uid) => uid !== profile?.uid
      );

      return otherUid
        ? allPeople.find((person) => person.uid === otherUid)
        : undefined;
    })
    .filter(
      (person): person is Person => Boolean(person)
    );

  // Вкладка «Люди»: сначала новые анкеты, в конце — те, с кем уже мэтч (их можно открыть и написать, смахнуть нельзя)
  const matchedUidSet = new Set(matchedPeople.map((person) => person.uid));
  const wheelPeople = [
    ...swipePeople,
    ...matchedPeople.filter(
      (person, index, list) =>
        !swipePeople.some((item) => item.uid === person.uid) &&
        list.findIndex((item) => item.uid === person.uid) === index
    ),
  ];
  const portrait = tab === "people" && wheelPeople.find(person => person.uid === centerUid)?.photoUrl;

  const unreadCount = notifications.filter(
    (item) => !item.read
  ).length;

  // Слабые устройства: отключаем backdrop-filter и анимации (класс .lite).
  useEffect(() => {
    const nav = navigator as Navigator & { deviceMemory?: number };

    const weak =
      (nav.deviceMemory !== undefined && nav.deviceMemory <= 2) ||
      (navigator.hardwareConcurrency !== undefined &&
        navigator.hardwareConcurrency <= 2);

    document.documentElement.classList.toggle('lite', weak);
  }, []);

  // Скрываем нижнюю панель, пока открыта клавиатура.
  useEffect(() => {
    const isField = (target: EventTarget | null) =>
      target instanceof HTMLElement &&
      (
        target.tagName === 'TEXTAREA' ||
        (
          target.tagName === 'INPUT' &&
          !['file', 'checkbox', 'radio'].includes(
            (target as HTMLInputElement).type
          )
        )
      );

    const onIn = (event: FocusEvent) => {
      if (isField(event.target)) {
        setKbOpen(true);
      }
    };

    const onOut = () => {
      setTimeout(() => {
        setKbOpen(isField(document.activeElement));
      }, 80);
    };

    document.addEventListener('focusin', onIn);
    document.addEventListener('focusout', onOut);

    return () => {
      document.removeEventListener('focusin', onIn);
      document.removeEventListener('focusout', onOut);
    };
  }, []);

  useEffect(() => {
    if (!notice) return;

    const timer = setTimeout(() => setNotice(''), 4000);

    return () => clearTimeout(timer);
  }, [notice]);

  // Telegram Mini App setup.
  useEffect(() => {
    const tg = window.Telegram?.WebApp;

    if (!tg) return;

    tg.ready();
    tg.expand();
    tg.disableVerticalSwipes?.();

    const telegramName = [
      tg.initDataUnsafe?.user?.first_name,
      tg.initDataUnsafe?.user?.last_name,
    ]
      .filter(Boolean)
      .join(' ')
      .trim();

    if (telegramName) {
      setProfileForm((old) =>
        old.name
          ? old
          : { ...old, name: telegramName }
      );
    }
  }, []);

  // Telegram authentication.
  useEffect(() => {
    let cancelled = false;

    const tg = window.Telegram?.WebApp;
    const initData = tg?.initData;

    if (!tg || !initData) {
      setAuthStatus('not-in-telegram');

      if (firebaseConfigured) {
        setNotice('Открой GO через Telegram');
      }

      return;
    }

    if (!firebaseConfigured) {
      setAuthStatus('error');
      setBootError('Сервис пока недоступен. Попробуй позже.');
      return;
    }

    authenticateTelegram(initData)
      .then(() => {
        if (!cancelled) {
          setAuthStatus('signed-in');
        }
      })
      .catch((error: unknown) => {
        console.error('Telegram auth error:', error);

        if (!cancelled) {
          setAuthStatus('error');
          setBootError('Не удалось войти через Telegram');
        }
      });

    return () => {
      cancelled = true;
    };
  }, [bootNonce]);

  // Only a completed signup requests the hint. A normal profile refresh never does.
  const finishSignup = async () => {
    const created = await refreshData();
    if (created) setThemeHint(true);
    return created;
  };

  const refreshData = async () => {
    if (!firebaseConfigured || authStatus !== 'signed-in') return;

    setDataLoading(true);

    try {
      const data = await goGetData();
      const publicPeople = data.people.map(toPerson);

      setLevel(data.moderationRole);
      snapshotVersion.current++;
      setProfile(data.profile);

      if (data.profile?.primeFilters && !filtersLoadedRef.current) {
        filtersLoadedRef.current = true;
        setFilters({ ...emptyFilters, ...data.profile.primeFilters });
      }

      if (data.profile && !data.profile.prime?.founderNo) {
        void tryClaimFounder();
      }

      setAllPeople(publicPeople);

      setPeople(
        publicPeople.filter(
          (person) => !(data.swipedUids || []).includes(person.uid)
        )
      );

      setEvents(
        data.events
          .map(toEvent)
          .sort((a, b) =>
            `${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`)
          )
      );

      setMatches(data.matches || []);
      matchBaseline.current = {count:data.matches?.length ?? 0, notices:matchNoticeKey(data.notifications || [])};
      applyNotifications(data.notifications || []);
      setClubJoined(data.clubMemberships || []);
      setClubCounts(data.clubCounts || {});
      setPhotoPosts(data.photoPosts || []);
      setCommunityClubs((data.clubs || []).map(toClub));
      loadedRef.current = true;
      setBootError('');
      setInitialLoaded(true);

      if (data.profile) {
        setProfileForm({
          name: data.profile.name || '',
          age: String(data.profile.age || ''),
          city: data.profile.city || '',
          bio: data.profile.bio || '',
          interests: Array.isArray(data.profile.interests)
            ? data.profile.interests.join(', ')
            : '',
        });

        setCityOther(
          Boolean(data.profile.city) &&
          !CITIES.includes(data.profile.city)
        );

        setProfileEditing(false);
      } else {
        setProfileEditing(true);
      }
      return Boolean(data.profile);
    } catch (error) {
      console.error('GO data loading error:', error);

      if (!loadedRef.current) {
        setBootError('Не удалось загрузить встречи');
      } else {
        setNotice(`Не удалось загрузить данные: ${errorMessage(error)}`);
      }
    } finally {
      setDataLoading(false);
    }
  };

  useEffect(() => {
    if (authStatus === 'signed-in') {
      void refreshData();
    }

    // refreshData intentionally runs only when auth status changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authStatus]);

  const syncEvents = async () => {
    try {
      const pulse = await goGetPulse();

      setEvents(
        (pulse.events || [])
          .map(toEvent)
          .sort((a, b) =>
            `${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`)
          )
      );

      applyNotifications(pulse.notifications || []);
    } catch (error) {
      console.warn('GO events sync failed:', error);
    }
  };

  // Лёгкий опрос: события и уведомления раз в 30 секунд, только пока
  // приложение открыто. Анкеты и мэтчи — когда изменился счётчик мэтчей,
  // при возврате в приложение и изредка по таймеру.
  useEffect(() => {
    if (authStatus !== 'signed-in' || !initialLoaded) return;

    let stopped = false;
    let inFlight = false;
    let ticks = 0;
    let resumePending = false;

    const pullFull = async () => {
      const version=snapshotVersion.current;
      const data = await goGetLiveUpdates();
      if (stopped || version!==snapshotVersion.current) return;

      const publicPeople = (data.people || []).map(toPerson);
      const swiped = data.swipedUids || [];

      setAllPeople(publicPeople);

      setPeople(
        publicPeople.filter((person) => !swiped.includes(person.uid))
      );

      // Пока идёт оптимистичное «Присоединиться/Выйти», не затираем событие чужим снимком.
      if (joinBusy.current.size === 0) {
        setEvents(
          (data.events || [])
            .map(toEvent)
            .sort((a, b) =>
              `${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`)
            )
        );
      }

      setMatches(data.matches || []);
      matchBaseline.current = {count:data.matches?.length ?? 0, notices:matchNoticeKey(data.notifications || [])};
      applyNotifications(data.notifications || []);
      setClubJoined(data.clubMemberships || []);
      setClubCounts(data.clubCounts || {});
      setCommunityClubs((data.clubs || []).map(toClub));
    };

    const pull = async (full: boolean) => {
      if (stopped || document.hidden) return;
      if (inFlight) {
        if (full) resumePending=true;
        return;
      }
      inFlight = true;

      try {
        if (full) {
          await pullFull();
          return;
        }

        const version=snapshotVersion.current;
        const pulse = await goGetPulse();
        if (stopped || version!==snapshotVersion.current) return;

        ticks += 1;

        if (joinBusy.current.size === 0) {
          setEvents(
            (pulse.events || [])
              .map(toEvent)
              .sort((a, b) =>
                `${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`)
              )
          );
        }

        applyNotifications(pulse.notifications || []);

        const baseline = matchBaseline.current;
        const changed = Math.min(100,pulse.matchCount) !== baseline.count ||
          matchNoticeKey(pulse.notifications || []) !== baseline.notices;
        if (changed || ticks % 6 === 0) await pullFull();
      } catch (error) {
        console.warn('GO live refresh failed:', error);
      } finally {
        inFlight = false;
        if (resumePending && !stopped) {
          resumePending=false;
          void pull(true);
        }
      }
    };

    const onVisibilityChange = () => {
      if (!document.hidden) void pull(true);
    };

    void pull(false);

    const timer = window.setInterval(() => void pull(false), 30000);

    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      stopped = true;

      window.clearInterval(timer);

      document.removeEventListener(
        'visibilitychange',
        onVisibilityChange
      );
    };
  }, [authStatus, initialLoaded]);

  // Первые 100 участников получают место Основателя. Номер выдаёт только сервер.
  const tryClaimFounder = async () => {
    if (founderTried.current) return;

    founderTried.current = true;

    try {
      if (localStorage.getItem('go_founder_full') === '1') return;
    } catch {
      // Хранилище недоступно — просто спросим сервер.
    }

    try {
      const result = await goClaimFounder();

      if (result.granted) {
        setNotice(
          `Ты — FOUNDING MEMBER №${founderLabel(result.number || 0)}. 12 месяцев GO-PRIME уже включены`
        );

        await refreshData();
      } else if (result.reason === 'full') {
        try {
          localStorage.setItem('go_founder_full', '1');
        } catch {
          // не критично
        }
      }
    } catch {
      // Не критично: попробуем при следующем запуске.
      founderTried.current = false;
    }
  };

  const loadSaved = async () => {
    const request = ++savedFetch.current;
    setSavedLoading(true);

    try {
      const result = await goGetSaved();
      if (request !== savedFetch.current) return;

      setSavedPeople(result.people);
      setSavedUids(result.uids);
      setSavedLimit(result.limit);
      savedLoadedRef.current = true;
    } catch (error) {
      setNotice(`Не удалось загрузить закладки: ${errorMessage(error)}`);
    } finally {
      if (request === savedFetch.current) setSavedLoading(false);
    }
  };

  const openSaved = () => {
    setSavedOpen(true);
    void loadSaved();
  };

  const toggleSaved = async (uid: string) => {
    if (!begin('saved:'+uid, !savedUids.includes(uid))) return;
    try {
      const result = await goToggleSaved({ targetUid: uid });
      if(savedLoading) void loadSaved();

      setSavedUids((old) =>
        result.saved ? [...old.filter((id) => id !== uid), uid] : old.filter((id) => id !== uid)
      );

      setSavedPeople((old) => (result.saved ? old : old.filter((item) => item.uid !== uid)));
      setSavedLimit(result.limit);
      setNotice(result.saved ? 'Анкета сохранена' : 'Убрано из сохранённых');
    } catch (error) {
      setNotice(errorMessage(error), 'error');
    } finally {
      finish('saved:'+uid);
    }
  };

  const saveFilters = async () => {
    setFiltersSaving(true);

    try {
      const result = await goSavePrimeFilters(filters);

      setFilters({ ...emptyFilters, ...result.filters });
      setNotice('Настройки поиска сохранены');
    } catch (error) {
      setNotice(errorMessage(error), 'error');
    } finally {
      setFiltersSaving(false);
    }
  };

  const flushImpressions = () => {
    const uids = impressionBuf.current.splice(0, 20);

    if (!uids.length || authStatus !== 'signed-in') return;

    goTrackImpressions({ uids }).catch(() => undefined);
  };

  // Показы анкет для статистики: пачками, один раз за сессию на человека.
  useEffect(() => {
    if (tab !== 'people' || !centerUid) return;

    const uid = centerUid;

    if (!uid.startsWith('tg_') || impressionSeen.current.has(uid)) return;

    impressionSeen.current.add(uid);
    impressionBuf.current.push(uid);

    if (impressionBuf.current.length >= 8) flushImpressions();
  }, [tab, centerUid]);

  useEffect(() => {
    if (tab !== 'people') flushImpressions();
  }, [tab]);

  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === 'hidden') flushImpressions();
    };

    document.addEventListener('visibilitychange', onHide);

    return () => document.removeEventListener('visibilitychange', onHide);
  });

  // Единый «назад»: кнопка Telegram и свайпы вызывают одну и ту же функцию.
  const showIntro = winter && registering && !introDone;
  const canGoBack = Boolean(
    (registering && greeted && !showIntro) || confirm || matchPopup || chatsOpen || groupId || globalChatOpen || mapOpen || walkOpen || pickerOpen ||
    primeScreen || savedOpen || settingsOpen || detail || notificationsOpen ||
    adminOpen || sharing || viewPost || eventsOpen || brandMenu || clubCreateOpen || findOpen ||
    (profileEditing && profile) || tab !== 'home'
  );

  // Есть ли выход из состояния внутри вкладки (не слой): мастер, редактирование, форма клуба.
  const inlineBack =
    (tab === 'create' && createStarted) ||
    (tab === 'profile' && profileEditing && Boolean(profile)) ||
    (tab === 'communities' && clubCreateOpen);

  const closePerson = () => setDetail(current=>current?.type==='person' && current.fromEvent
    ? {type:'event',id:current.fromEvent,members:true}:null);
  const goBack = () => {
    if(registering){welcomeBack.current?.();return;}
    const tools=document.querySelector<HTMLDialogElement>('.tools-layer[open]');
    if(tools){tools.dispatchEvent(new Event('cancel',{cancelable:true}));return;}
    if(sharing){setSharing(null);return;}
    if(adminOpen){if(!adminBack.current?.())setAdminOpen(false);return;}
    if(viewPost){setViewPost(null);return;}
    if(editingEvent){if(!coverBusy)setEditingEvent(null);return;}
    if (matchPopup) {
      setMatchPopup(null);
      return;
    }
    const messageMenu=document.querySelector<HTMLDialogElement>('.msg-menu[open]');
    if (messageMenu) {
      messageMenu.dispatchEvent(new Event('cancel',{cancelable:true}));
      return;
    }

    if (confirm) {
      if (!confirmBusy) setConfirm(null);
    } else if (brandMenu) {
      setBrandMenu(false);
    } else if (findOpen) {
      // GO FIND: сначала закрываем внутренний слой (форма, объявление), потом сам сервис.
      if (!findBackRef.current?.()) setFindOpen(false);
    } else if (pickerOpen) {
      setPickerOpen(false);
    } else if (detail?.type==='person' && detail.fromEvent) {
      closePerson();
    } else if (detail?.type === 'person' && (groupId || globalChatOpen || chatsOpen)) {
      // Анкета открыта поверх чата: сначала закрываем её.
      setDetail(null);
    } else if (globalChatOpen) {
      setGlobalChatOpen(false);
    } else if (groupId) {
      setGroupId(null);
    } else if (chatsOpen) {
      setChatsOpen(false);
    } else if (walkOpen) {
      setWalkOpen(false);
    } else if (detail && mapOpen) {
      // Событие открыто с карты: возвращаемся на карту.
      setDetail(null);
    } else if (mapOpen) {
      setMapOpen(false);
    } else if (primeScreen) {
      setPrimeScreen('');
    } else if (settingsOpen) {
      setSettingsOpen(settingsOpen === 'appearance');
    } else if (savedOpen) {
      setSavedOpen(false);
    } else if (notificationsOpen) {
      setNotificationsOpen(false);
    } else if (eventsOpen) {
      setEventsOpen(false);
    } else if (detail) {
      setDetail(null);
    } else if (tab === 'create' && createStarted) {
      setCreateStarted(false);
    } else if (clubCreateOpen) {
      setClubCreateOpen(false);
    } else if (profileEditing && profile) {
      setProfileEditing(false);
    } else if (tab !== 'home') {
      setTab('home');
      setTabDir('right');
      setNotice('');
    }
  };

  const backRef = useRef(goBack);
  backRef.current = goBack;

  // Telegram back button.
  useEffect(() => {
    const tg = window.Telegram?.WebApp;

    if (!tg) return;

    const handleBack = () => backRef.current();

    if (canGoBack) {
      tg.BackButton.show();
    } else {
      tg.BackButton.hide();
    }

    tg.BackButton.onClick(handleBack);

    return () => tg.BackButton.offClick(handleBack);
  }, [canGoBack]);

  const changeTab = (next: Tab, dir?: 'left' | 'right') => {
    const from = TAB_ORDER.indexOf(tab);
    const to = TAB_ORDER.indexOf(next);
    setTabDir(dir || (to === from ? '' : to > from ? 'left' : 'right'));
    if (next !== tab) tick();
    setTab(next);
    setNotice('');
    setDetail(null);
    setNotificationsOpen(false);
    setEventsOpen(false);
    setCreateStarted(false);
  };

  const startCreate = () => {
    changeTab('create');
    setCreateStarted(true);
  };

  const startEventInClub = (club: Club) => {
    const category = CATEGORIES.includes(club.category || '')
      ? (club.category as string)
      : 'Встреча';

    setEventForm((old) => ({
      ...old,
      category,
    }));

    changeTab('create');
    setCreateStarted(true);
  };

  const submitSwipe = async (
    person: Person,
    direction: 'left' | 'right'
  ) => {
    if (swipeLock) return;

    if (!firebaseConfigured || person.uid.startsWith('demo-')) {
      setPeople((old) =>
        old.filter((item) => item.uid !== person.uid)
      );

      setNotice(
        direction === 'right'
          ? `Интерес отмечен: ${person.name}. Демо-режим не сохраняет совпадения.`
          : 'Анкета пропущена'
      );

      setDetail(null);
      return;
    }

    if (authStatus !== 'signed-in') {
      setNotice('Сначала войди через Telegram');
      return;
    }

    if (!profile) {
      setNotice('Сначала заполни свою анкету в разделе «Профиль»');
      setDetail(null);
      setTab('profile');
      return;
    }

    setSwipeLock(true);

    try {
      const result = await goSwipe({
        targetUid: person.uid,
        direction,
      });

      snapshotVersion.current++;
      setSwipeCount((count) => count + 1);

      setPeople((old) =>
        old.filter((item) => item.uid !== person.uid)
      );

      setDetail(null);

      setNotice(
        direction === 'right'
          ? result.matched
            ? `Есть взаимное совпадение с ${person.name}!`
            : `Интерес отправлен: ${person.name}`
          : 'Анкета пропущена'
      );

      if (result.matched) {
        await refreshData();
      }
    } catch (error) {
      setNotice(
        `Не удалось сохранить действие: ${errorMessage(error)}`
      );
    } finally {
      setSwipeLock(false);
    }
  };

  const swipeFromWheel = async (uid: string, direction: 'up' | 'down') => {
    const person = swipePeople.find((item) => item.uid === uid);

    if (person) {
      if (direction === 'up') success();
      await submitSwipe(person, direction === 'up' ? 'right' : 'left');
    }

    // колесо собирается заново: при ошибке карточка вернётся на место
    setWheelNonce((value) => value + 1);
  };


  const joinEvent = async (eventId: string) => {
    const item = events.find((event) => event.id === eventId);
    if (!item) return;

    if (!firebaseConfigured || eventId.startsWith('demo-')) {
      setEvents((old) =>
        old.map((event) =>
          event.id === eventId
            ? {
                ...event,
                joined: true,
                participantCount: event.joined
                  ? event.participantCount
                  : event.participantCount + 1,
                people: `${
                  event.joined
                    ? event.participantCount
                    : event.participantCount + 1
                } из ${event.capacity} участников`,
              }
            : event
        )
      );

      setNotice('Ты добавлен в список участников (демо-режим).');
      return;
    }

    if (authStatus !== 'signed-in') {
      setNotice('Сначала войди через Telegram');
      return;
    }

    if (!profile) {
      setPostponed(false);
      return;
    }
    if (
      item.joined ||
      joinBusy.current.has(eventId) ||
      item.participantCount >= item.capacity
    ) {
      return;
    }

    if (item.kind === 'drop' && item.dropAt && item.dropAt > Date.now()) {
      setNotice('Дроп ещё не открыт');
      return;
    }

    // Оптимистичное обновление: интерфейс отвечает сразу, при ошибке откатываем.
    joinBusy.current.add(eventId);
    setJoining(new Set(joinBusy.current));

    setEvents((old) =>
      old.map((event) =>
        event.id === eventId
          ? withJoin(event, true, event.participantCount + 1)
          : event
      )
    );

    try {
      const result = await goJoinEvent({ eventId });

      setEvents((old) =>
        old.map((event) =>
          event.id === eventId
            ? {
                ...withJoin(event, true, Number.isFinite(result.participantCount) ? result.participantCount : event.participantCount),
                myTicket: result.ticket ?? event.myTicket,
              }
            : event
        )
      );

      setNotice(
        result.joined
          ? 'Ты добавлен в список участников.'
          : 'Ты уже участвуешь в этом событии.'
      );
    } catch (error) {
      setEvents((old) =>
        old.map((event) => (event.id === eventId ? item : event))
      );

      setNotice(
        `Не удалось присоединиться: ${errorMessage(error)}`
      );
    } finally {
      joinBusy.current.delete(eventId);
      setJoining(new Set(joinBusy.current));
    }
  };

  const leaveEvent = async (eventId: string): Promise<boolean> => {
    const item = events.find((event) => event.id === eventId);
    if (!item) return false;

    if (!firebaseConfigured || eventId.startsWith('demo-')) {
      setEvents((old) =>
        old.map((event) =>
          event.id === eventId
            ? withJoin(event, false, event.participantCount - 1)
            : event
        )
      );

      setNotice('Ты вышел из события (демо-режим).');
      return true;
    }

    try {
      const result = await goLeaveEvent({ eventId });

      setEvents((old) =>
        old.map((event) =>
          event.id === eventId
            ? withJoin(event, false, Number.isFinite(result.participantCount) ? result.participantCount : event.participantCount - 1)
            : event
        )
      );

      setNotice('Ты вышел из события.');
      return true;
    } catch (error) {
      setNotice(`Не удалось выйти: ${errorMessage(error)}`);
      return false;
    }
  };

  const deleteEvent = async (eventId: string): Promise<boolean> => {
    if (!firebaseConfigured || eventId.startsWith('demo-')) {
      setEvents((old) => old.filter((event) => event.id !== eventId));
      setNotice('Событие удалено (демо-режим).');
      return true;
    }

    const coverUrl = events.find((event) => event.id === eventId)?.coverUrl;

    try {
      await goDeleteEvent({ eventId });

      void dropCover(coverUrl);
      setEvents((old) => old.filter((event) => event.id !== eventId));
      setNotice('Событие удалено.');
      return true;
    } catch (error) {
      setNotice(`Не удалось удалить событие: ${errorMessage(error)}`);
      return false;
    }
  };

  const runConfirm = async () => {
    if (!confirm || confirmBusy) return;

    setConfirmBusy(true);

    const ok =
      confirm.kind === 'leave'
        ? await leaveEvent(confirm.id)
        : await deleteEvent(confirm.id);

    setConfirmBusy(false);
    setConfirm(null);

    if (ok) {
      setGroupId(null);
      setDetail(null);
    }
  };

  const retryBoot = () => {
    setBootError('');

    if (authStatus === 'signed-in') {
      void refreshData();
      return;
    }

    setAuthStatus('checking');
    setBootNonce((value) => value + 1);
  };

  // ---------- обложки событий и сообществ ----------
  const uploadCover = async (blob: Blob): Promise<string> => {
    if (!storage || !profile || authStatus !== 'signed-in') {
      throw new Error('Сначала войди через Telegram');
    }

    const imageRef = storageRef(
      storage,
      `covers/${profile.uid}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`
    );

    const uploaded = await uploadBytes(imageRef, blob, { contentType: 'image/jpeg' });

    return getDownloadURL(uploaded.ref);
  };

  // Удаляем файл, который больше нигде не используется. Не получилось — не страшно.
  const dropCover = async (url?: string) => {
    if (!url || !storage) return;

    try {
      await deleteObject(storageRef(storage, url));
    } catch {
      // файл уже удалён или чужой — ничего не делаем
    }
  };

  const pickFormCover = async (file: File, set: (blob: Blob | null) => void) => {
    try {
      set(await prepareCover(file));
    } catch (error) {
      setNotice(errorMessage(error), 'error');
    }
  };

  // file === null — убрать обложку.
  const applyCover = async (kind: 'event' | 'club', id: string, file: File | null) => {
    if (coverBusy) return;

    const oldUrl = kind === 'event'
      ? events.find((event) => event.id === id)?.coverUrl
      : communityClubs.find((club) => club.id === id)?.coverUrl;

    setCoverBusy(true);

    let newUrl = '';
    let saved = false;

    try {
      if (file) {
        newUrl = await uploadCover(await prepareCover(file));
      }

      await goSetCover({ kind, id, coverUrl: newUrl });
      saved = true;

      void dropCover(oldUrl);
      await refreshData();

      setNotice(file ? 'Обложка обновлена' : 'Обложка убрана');
    } catch (error) {
      if (!saved) void dropCover(newUrl);

      setNotice(`Не удалось изменить обложку: ${errorMessage(error)}`, 'error');
    } finally {
      setCoverBusy(false);
    }
  };

  const saveChanges=async ({photo,frame,...fields}:EditedEvent)=>{
    if(!editingEvent||coverBusy)return;
    const {id,coverUrl:previousCover=''}=editingEvent;
    setCoverBusy(true);
    let uploaded='';
    try{
      if(photo)uploaded=await uploadCover(photo);
      const coverUrl=photo===undefined?previousCover:uploaded;
      await goUpdateEvent({eventId:id,previousCover,...fields,frame,...(photo!==undefined?{coverUrl}:{})});
      setEvents(old=>old.map(e=>e.id===id?{...e,...fields,coverUrl,frame,
        people:e.participantCount+' из '+fields.capacity+' участников',color:eventColor(fields.category),
        ...(fields.place!==e.place?{lat:null,lng:null}:{})}:e)
        .sort((a,b)=>(a.date+a.time).localeCompare(b.date+b.time)));
      if(previousCover && coverUrl!==previousCover)void dropCover(previousCover);
      setEditingEvent(null);
      setNotice('Событие обновлено');
    }catch(error){
      const code=(error as {code?:string})?.code;
      if(uploaded && ['functions/invalid-argument','functions/permission-denied','functions/failed-precondition','functions/aborted'].includes(code??''))void dropCover(uploaded);
      throw new Error(errorMessage(error));
    }finally{setCoverBusy(false);}
  };

  const createEvent = async () => {
    if (
      !eventForm.title.trim() ||
      !eventForm.description.trim() ||
      !eventForm.date ||
      !eventForm.time ||
      !eventForm.place.trim()
    ) {
      setNotice('Заполни все поля события');
      return;
    }
    if (
      !Number.isInteger(Number(eventForm.capacity)) ||
      Number(eventForm.capacity) < 2 ||
      Number(eventForm.capacity) > 200
    ) {
      setNotice('Укажи от 2 до 200 участников');
      return;
    }

    const dropAtMs = eventForm.dropAt ? new Date(eventForm.dropAt).getTime() : NaN;

    if (eventForm.kind === 'drop' && !Number.isFinite(dropAtMs)) {
      setNotice('Укажи, когда откроется запись на дроп');
      return;
    }

    if (!firebaseConfigured || authStatus !== 'signed-in') {
      setNotice(
        'Для публикации события нужен вход через Telegram и Firebase'
      );
      return;
    }

    if (!profile) {
      setNotice('Сначала заполни свою анкету в разделе «Профиль»');
      setTab('profile');
      return;
    }

    if (coverBusy) return;

    setCoverBusy(true);

    let coverUrl = '';
    let created = false;

    try {
      if (eventCover) coverUrl = await uploadCover(eventCover);

      await goCreateEvent({
        title: eventForm.title,
        description: eventForm.description,
        category: eventForm.category,
        date: eventForm.date,
        time: eventForm.time,
        place: eventForm.place,
        capacity: Number(eventForm.capacity),
        kind: eventForm.kind,
        ...(eventForm.kind === 'drop' ? { dropAt: dropAtMs } : {}),
        ...(eventForm.lat !== null && eventForm.lng !== null
          ? { lat: eventForm.lat, lng: eventForm.lng }
          : {}),
        ...(coverUrl ? { coverUrl,frame:eventFrame } : {}),
      });

      created = true;
      setEventCover(null);
      setEventFrame(centered);

      setEventForm({
        title: '',
        description: '',
        category: 'Встреча',
        date: '',
        time: '',
        place: '',
        capacity: '12',
        kind: 'meetup',
        dropAt: '',
        lat: null,
        lng: null,
      });

      setEventStep(0);
      setCreateStarted(false);

      await refreshData();

      setNotice(
        eventForm.kind === 'drop'
          ? 'Дроп опубликован. Запись откроется в назначенное время.'
          : 'Событие опубликовано. Ты добавлен в участники.'
      );
      setTab('home');
    } catch (error) {
      if (!created) void dropCover(coverUrl);

      setNotice(
        `Не удалось опубликовать событие: ${errorMessage(error)}`
      );
    } finally {
      setCoverBusy(false);
    }
  };

  useEffect(() => {
    if (tab === 'create' && createStarted) window.scrollTo(0, 0);
  }, [eventStep, tab, createStarted]);

  const nextEventStep = () => {
    if (eventStep === 0 && !eventForm.title.trim()) {
      setNotice('Сначала придумай название события');
      return;
    }

    if (eventStep === 1 && !eventForm.time) {
      setNotice('Выбери время встречи');
      return;
    }

    if (
      eventStep === 1 &&
      eventForm.date &&
      eventForm.date < todayStr()
    ) {
      setNotice('Эта дата уже прошла');
      return;
    }

    if (
      eventStep === 1 &&
      (!eventForm.date || !eventForm.place.trim())
    ) {
      setNotice('Укажи дату и публичное место встречи');
      return;
    }

    if (eventStep === 1 && eventForm.kind === 'drop') {
      const opens = eventForm.dropAt ? new Date(eventForm.dropAt).getTime() : NaN;

      if (!Number.isFinite(opens)) {
        setNotice('Укажи, когда откроется запись на дроп');
        return;
      }

      if (opens < Date.now() - 60000) {
        setNotice('Время открытия дропа уже прошло');
        return;
      }
    }

    setEventStep((step) => Math.min(2, step + 1));
  };

  const previousEventStep = () =>
    setEventStep((step) => Math.max(0, step - 1));

  const toggleClub = async (clubId: string) => {
    if (!firebaseConfigured || authStatus !== 'signed-in') {
      setNotice(
        'Для вступления в сообщество нужен вход через Telegram'
      );
      return;
    }

    if (!begin('club:'+clubId, !clubJoined.includes(clubId))) return;
    try {
      const result = await goToggleClub({ clubId });

      setClubJoined((old) =>
        result.joined
          ? [...new Set([...old, clubId])]
          : old.filter((id) => id !== clubId)
      );

      setClubCounts((old) => ({
        ...old,
        [clubId]: result.count,
      }));

      setNotice(
        result.joined
          ? 'Ты вступил в сообщество.'
          : 'Ты покинул сообщество.'
      );
    } catch (error) {
      setNotice(
        `Не удалось изменить участие: ${errorMessage(error)}`
      );
    } finally {
      finish('club:'+clubId);
    }
  };

  const createClub = async () => {
    const title = clubForm.title.trim();
    const description = clubForm.description.trim();

    if (
      title.length < 3 ||
      !description ||
      description.length < 10
    ) {
      setNotice(
        'Укажи название от 3 символов и описание от 10 символов'
      );
      return;
    }

    if (authStatus !== 'signed-in' || !profile) {
      setNotice(
        'Сначала войди через Telegram и создай анкету'
      );
      return;
    }

    setClubCreating(true);

    let coverUrl = '';
    let created = false;

    try {
      if (clubCover) coverUrl = await uploadCover(clubCover);

      await goCreateClub({
        title,
        description,
        category: clubForm.category,
        ...(coverUrl ? { coverUrl } : {}),
      });

      created = true;
      setClubCover(null);

      setClubForm({
        title: '',
        description: '',
        category: 'Общение',
      });

      setClubCreateOpen(false);

      await refreshData();

      setNotice(
        'Сообщество создано. Ты автоматически вступил в него.'
      );
    } catch (error) {
      if (!created) void dropCover(coverUrl);

      setNotice(
        `Не удалось создать сообщество: ${errorMessage(error)}`
      );
    } finally {
      setClubCreating(false);
    }
  };

  const saveProfile = async () => {
    const age = Number(profileForm.age);

    if (
      !profileForm.name.trim() ||
      !Number.isInteger(age) ||
      age < 13 ||
      age > 99
    ) {
      setNotice('Укажи имя и возраст от 13 лет');
      return;
    }

    if (authStatus !== 'signed-in') {
      setNotice('Для сохранения анкеты нужен вход через Telegram');
      return;
    }

    if (!begin('profile', true)) return;
    try {
      const changes = {
        name: profileForm.name.trim().slice(0,40),
        age,
        city: profileForm.city.trim().slice(0,60),
        bio: profileForm.bio.trim().slice(0,300),
        interests: [...new Set(profileForm.interests.split(/[,;\n]/)
          .map(item=>item.trim().slice(0,30)).filter(Boolean))].slice(0,10),
      };
      await goSaveProfile(changes);
      // Age and city affect the available audience. Reload that data only when needed.
      if (!profile) {
        await finishSignup();
      } else if (profile.age!==age || profile.city!==changes.city) {
        await refreshData();
      } else {
        setProfile(old=>old?.uid===profile.uid ? {...old,...changes,tgSync:false} : old);
        setProfileForm({...changes,age:String(age),interests:changes.interests.join(', ')});
      }

      if (profile) setNotice(
        'Анкета сохранена. Теперь тебя могут найти другие участники GO.'
      );

      setProfileEditing(false);
    } catch (error) {
      setNotice(
        `Не удалось сохранить анкету: ${errorMessage(error)}`
      );
    } finally {
      finish('profile');
    }
  };

  const uploadAvatar = async (file: File | undefined) => {
    if (!file) return;

    if (!profile || !storage || authStatus !== 'signed-in') {
      setNotice('Сначала сохрани анкету и войди через Telegram');
      return;
    }

    setPhotoBusy(true);

    try {
      const blob = await prepareImage(file);

      const imageRef = storageRef(
        storage,
        `profilePhotos/${profile.uid}/avatar/${Date.now()}.jpg`
      );

      const uploaded = await uploadBytes(
        imageRef,
        blob,
        { contentType: 'image/jpeg' }
      );

      const photoUrl = await getDownloadURL(uploaded.ref);

      await goSaveProfile({
        name: profile.name,
        age: profile.age,
        city: profile.city || '',
        bio: profile.bio || '',
        interests: profile.interests || [],
        photoUrl,
      });

      setProfile(old=>old?.uid===profile.uid ? {...old,photoUrl} : old);

      setNotice('Фото профиля обновлено');
    } catch (error) {
      setNotice(
        `Не удалось загрузить фото: ${errorMessage(error)}`
      );
    } finally {
      setPhotoBusy(false);

      if (avatarInputRef.current) {
        avatarInputRef.current.value = '';
      }
    }
  };

  const createPhotoPost = async (file: File | undefined) => {
    if (!file) return;

    if (!profile || !storage || authStatus !== 'signed-in') {
      setNotice('Сначала создай и сохрани анкету');
      return;
    }

    setPhotoBusy(true);

    try {
      const blob = await prepareImage(file,1920);

      const imageRef = storageRef(
        storage,
        `profilePhotos/${profile.uid}/posts/${Date.now()}.jpg`
      );

      const uploaded = await uploadBytes(
        imageRef,
        blob,
        { contentType: 'image/jpeg' }
      );

      const photoUrl = await getDownloadURL(uploaded.ref);

      await goCreatePhotoPost({
        photoUrl,
        caption: '',
      });

      await refreshData();

      setNotice('Фото опубликовано в профиле');
    } catch (error) {
      setNotice(
        `Не удалось опубликовать фото: ${errorMessage(error)}`
      );
    } finally {
      setPhotoBusy(false);

      if (postInputRef.current) {
        postInputRef.current.value = '';
      }
    }
  };

  const deletePost = async (post: ApiPhotoPost) => {
    if (!window.confirm('Удалить публикацию?')) return;

    try {
      await goDeletePhotoPost({ postId: post.id });

      if (storage) {
        try {
          await deleteObject(storageRef(storage, post.photoUrl));
        } catch {
          // Файл мог уже удалиться.
        }
      }

      setViewPost(null);

      await refreshData();

      setNotice('Публикация удалена');
    } catch (error) {
      setNotice(
        `Не удалось удалить: ${errorMessage(error)}`
      );
    }
  };

  const openNotifications = async () => {
    setNotificationsOpen(true);

    const unreadIds = notifications
      .filter((item) => !item.read)
      .map((item) => item.id);

    if (
      unreadIds.length === 0 ||
      authStatus !== 'signed-in'
    ) {
      return;
    }

    try {
      await goMarkNotificationsRead({
        notificationIds: unreadIds,
      });

      // New arrivals during this request have not been seen yet.
      for (const id of unreadIds) readIds.current.add(id);
      setNotifications(old => old.map(item =>
        readIds.current.has(item.id) ? {...item, read:true} : item
      ));
    } catch (error) {
      console.error(
        'Notification read status update failed:',
        error
      );
    }
  };

  const openPerson = (uid: string, origin?: HTMLElement | null) => {
    // Свою анкету открываем во вкладке «Профиль».
    if (uid === profile?.uid) {
      setGroupId(null);
      setGlobalChatOpen(false);
      setChatsOpen(false);
      changeTab('profile');
      return;
    }

    // из карточки анкета разворачивается, как событие из колеса; открыли из чата,
    // списка участников или «Сохранённых» — разворачиваем из того, по чему нажали
    const from = origin ?? recentTapOrigin();
    const fromEvent=detail?.type==='event'?detail.id:undefined;

    if (from) {
      flushSync(() => setDetail({ type: 'person', uid, fromEvent }));
    } else {
      setDetail({ type: 'person', uid, fromEvent });
    }

    expandPersonPage(from);

    if (!savedLoadedRef.current && authStatus === 'signed-in') void loadSaved();

    setPersonPosts({
      uid,
      posts: [],
    });

    if (!uid.startsWith('tg_') || authStatus !== 'signed-in') return;

    const known =
      allPeople.some((person) => person.uid === uid) ||
      people.some((person) => person.uid === uid);

    if (known) {
      goGetPosts({ targetUid: uid })
        .then((result) => {
          setPersonPosts(old=>old.uid===uid?{uid,posts:result.posts||[]}:old);
        })
        .catch(() => undefined);

      return;
    }

    // Человека нет в загруженных списках: берём анкету и фото с сервера.
    goGetUserProfile({ targetUid: uid })
      .then((result) => {
        setRemotePeople((old) => ({
          ...old,
          [uid]: toPerson(result.profile),
        }));

        setPersonPosts(old=>old.uid===uid?{uid,posts:result.posts||[]}:old);
      })
      .catch(() => {
        setDetail((current) =>
          current?.type === 'person' && current.uid === uid ? (current.fromEvent?{type:'event',id:current.fromEvent,members:true}:null) : current
        );

        setNotice('Анкета недоступна');
      });
  };

  const openEvent = (id: string) => {
    setDetail({
      type: 'event',
      id,
    });
  };

  // из колеса экран события не выезжает сбоку, а разворачивается из карточки
  const openEventFromWheel = (id: string, card: HTMLElement) => {
    flushSync(() => openEvent(id));
    expandEventPage(card);
  };

  // карточку на колесе потянули вниз: страница «Все события» разворачивается из неё
  const openEventsFromPull = (card: HTMLElement | null) => {
    flushSync(() => setEventsOpen(true));
    expandEventsPage(card);
  };

  const openClub = (id: string) => {
    setDetail({
      type: 'club',
      id,
    });
  };

  const openTelegramChat = (username: string) => {
    const clean = username.trim().replace(/^@/, '');

    if (!clean) return;

    const url = `https://t.me/${encodeURIComponent(clean)}`;
    const tg = window.Telegram?.WebApp;

    if (tg?.openTelegramLink) {
      tg.openTelegramLink(url);
    } else {
      window.open(url, '_blank', 'noopener,noreferrer');
    }
  };

  // Открывает ссылку из меню: t.me — внутри Telegram, остальное — как внешняя ссылка.
  const openAppLink = (url: string) => {
    setBrandMenu(false);

    if (!url.trim()) {
      setNotice('Ссылка пока не настроена');
      return;
    }

    const tg = window.Telegram?.WebApp;

    if (/^https:\/\/t\.me\//i.test(url) && tg?.openTelegramLink) {
      tg.openTelegramLink(url);
    } else if (tg?.openLink) {
      tg.openLink(url);
    } else {
      window.open(url, '_blank', 'noopener,noreferrer');
    }
  };

  const togglePush = async () => {
    if (!profile) return;

    const next = profile.pushEnabled === false;

    if (!begin('push', next)) return;
    try {
      await goSetPush({ enabled: next });
      setProfile(old => old ? {...old, pushEnabled: next} : old);

      setNotice(
        next
          ? 'Пуши в Telegram включены. Если не приходят — запусти бота и нажми Start'
          : 'Пуши в Telegram выключены'
      );
    } catch (error) {
      setNotice(`Не удалось изменить: ${errorMessage(error)}`);
    } finally {
      finish('push');
    }
  };

  const openWalk = () => {
    if (authStatus !== 'signed-in') {
      setNotice('Сначала войди через Telegram');
      return;
    }

    if (!profile) {
      setNotice('Сначала заполни свою анкету в разделе «Профиль»');
      setTab('profile');
      return;
    }

    setWalkOpen(true);
  };


  const detailPerson = detail?.type === 'person'
    ? allPeople.find((person) => person.uid === detail.uid) ||
      people.find((person) => person.uid === detail.uid) ||
      remotePeople[detail.uid]
    : undefined;

  const ownGallery=viewPost?.uid===profile?.uid;
  const galleryPosts=ownGallery?photoPosts:personPosts.posts;
  const galleryAuthor=ownGallery?profile:detailPerson;
  const detailEvent = detail?.type === 'event'
    ? events.find((event) => event.id === detail.id)
    : undefined;

  const detailClub = detail?.type === 'club'
    ? communityClubs.find((club) => club.id === detail.id)
    : undefined;

  const clubEvents = detailClub
    ? upcomingEvents.filter(
        (event) => eventInClub(event, detailClub)
      )
    : [];

  const eventMembers = useEventMembers(previews,
    detailEvent?.joined && !joining.has(detailEvent.id) ? detailEvent.id : undefined
  );
  const bookmarks=useEventBookmarks(profile?.uid);
  const [orbitCenter,setOrbitCenter]=useState('');
  const tone=Array.from(orbitCenter).reduce((n,c)=>n+c.charCodeAt(0),0)%5;
  const listedEvents=eventsOpen==='saved'?events.filter(e=>bookmarks.ids.includes(e.id)).map(e=>({...e,forYou:false})):eventsOpen==='joined' ? events.filter(e=>e.joined).map(e=>({...e,forYou:false})) : filteredEvents;
  const days = datesForPeriod(period,todayStr());
  const wheelEvents = (days ? upcomingEvents.filter(event=>days.includes(event.date)) : upcomingEvents).slice(0,10);
  const detailMatch = detailPerson
    ? scorePerson(profile, detailPerson)
    : null;

  const detailIsMatched = detailPerson
    ? matchedPeople.some((person) => person.uid === detailPerson.uid)
    : false;

  const popupPerson = matchPopup
    ? matchedPeople.find((person) => person.uid === matchPopup)
    : undefined;

  const showSplash =
    (!initialLoaded || !greeted) &&
    (authStatus === 'checking' ||
      authStatus === 'signed-in' ||
      (authStatus === 'error' && Boolean(bootError)));

  const showThemeHint = themeHint && !!profile && !showSplash && !kbOpen;
  useEffect(() => {
    if (!showThemeHint) return;
    const timer = window.setTimeout(() => setThemeHint(false), 5800);
    return () => window.clearTimeout(timer);
  }, [showThemeHint]);

  const matchIds = matchedPeople.map((person) => person.uid).join(',');
  const seenMatches = useRef<Set<string> | null>(null);

  useEffect(() => {
    if (!initialLoaded || !profile) return;
    if (matchPopup) {
      if (!popupPerson) setMatchPopup(null);
      return;
    }

    const key = `go_seen_matches_${profile.uid}`;
    const ids = matchIds ? matchIds.split(',') : [];

    if (!seenMatches.current) {
      let stored: string[] | null = null;
      try {
        stored = JSON.parse(localStorage.getItem(key) || 'null');
      } catch {
        // хранилище недоступно
      }
      // при первом запуске старые мэтчи не показываем
      seenMatches.current = new Set(Array.isArray(stored) ? stored : ids);
    }

    // A withdrawn match can be created again for the same pair.
    for (const uid of seenMatches.current) {
      if (!ids.includes(uid)) seenMatches.current.delete(uid);
    }
    const fresh = ids.find((id) => !seenMatches.current!.has(id));
    if (fresh) {
      seenMatches.current.add(fresh);
      setMatchPopup(fresh);
    }

    try {
      localStorage.setItem(key, JSON.stringify([...seenMatches.current]));
    } catch {
      // хранилище недоступно
    }
  }, [initialLoaded, profile?.uid, matchIds, matchPopup]);

  const swipeEnabled =
    !confirm && !matchPopup && !chatsOpen && !groupId && !globalChatOpen && !mapOpen && !walkOpen &&
    !pickerOpen && !primeScreen && !savedOpen && !settingsOpen && !detail &&
    !notificationsOpen && !viewPost && !eventsOpen && !adminOpen && !sharing && !brandMenu && !findOpen &&
    !registering && !createStarted && !profileEditing && !clubCreateOpen && !kbOpen;

  useTabSwipe<Tab>({
    order: TAB_ORDER,
    current: tab,
    enabled: swipeEnabled,
    onChange: (next, dir) => changeTab(next, dir),
    followRef: mainRef,
  });

  useGestureNav({
    onBack: () => backRef.current(),
    inlineBack,
    followRef: mainRef,
  });

  // Открытие по ссылке-приглашению (start_param): событие, клуб или профиль.
  const [initialLink]=useState(readStartParam);
  const deepLinkRef = useRef(initialLink);
  const deepOpenRef = useRef<{
    event: (id: string) => boolean;
    club: (id: string) => boolean;
    user: (id: string) => void;
  } | null>(null);

  deepOpenRef.current = {
    event: (id) => {
      if (!events.some((item) => item.id === id)) return false;
      openEvent(id);
      return true;
    },
    club: (id) => {
      if (!communityClubs.some((item) => item.id === id)) return false;
      openClub(id);
      return true;
    },
    user: (id) => openPerson(id),
  };

  useEffect(() => {
    const link = deepLinkRef.current;
    if (!link || authStatus !== 'signed-in' || dataLoading || !profile) return;

    deepLinkRef.current = null;
    const open = deepOpenRef.current;
    if (!open) return;

    if (link.kind === 'user') {
      open.user(link.id);
    } else if (!open[link.kind](link.id)) {
      setNotice(link.kind === 'event' ? 'Событие не найдено или уже завершено' : 'Клуб не найден', 'error');
    }
  }, [authStatus, dataLoading, profile, setNotice]);

  // Keep the splash mounted while the first screen paints underneath it.
  const splash = showSplash && <Splash key="launch" signedIn={authStatus === 'signed-in'} error={bootError}
    ready={initialLoaded} onRetry={retryBoot} onDone={()=>setGreeted(true)}/>;
  if (showSplash && (!initialLoaded || bootError)) return <>{splash}</>;

  if (authStatus==='not-in-telegram') return <WinterIntro/>;
  if (showIntro) return <>{splash}<WinterIntro inert={showSplash}
    browse={()=>{setIntroDone(true);setPostponed(true);}}
    register={()=>setIntroDone(true)}/></>;

  if (registering) {
    return <>{splash}
      <Suspense fallback={<div className="entry-space" role="status" aria-label="Загружаем анкету"/>}>
        <div inert={showSplash}>
          <Welcome back={welcomeBack} cities={CITIES} appearance={appearance}
            name={window.Telegram?.WebApp?.initDataUnsafe?.user?.first_name || ''}
            postpone={()=>setPostponed(true)}
            save={goSaveProfile}
            reload={finishSignup}/>
        </div>
      </Suspense>
    </>;
  }

  const confirmEvent = confirm
    ? events.find((event) => event.id === confirm.id)
    : undefined;

  const share = (kind: ShareKind, id: string, text: string) => {
    const owner=kind==='user'?id:kind==='club'?detailClub?.ownerUid:detailEvent?.createdBy;
    setSharing({kind,id,text,reportable:!!owner&&owner!==profile?.uid});
  };

  const shareEvent = (event: EventItem) =>
    share('event', event.id, `${event.title} — ${displayDate(event.date)}, ${event.time}, ${event.place}`);

  const clubSearch = query.trim().toLowerCase();
  const openNewClub = () => profile ? setClubCreateOpen(true) : setPostponed(false);
  const visibleClubs = communityClubs.filter(
    (club) =>
      (clubCat === 'Все' || club.category === clubCat) &&
      (club.title.toLowerCase().includes(clubSearch) ||
        club.description.toLowerCase().includes(clubSearch))
  );

  const clubCategories = [
    'Все',
    ...Array.from(
      new Set(
        communityClubs
          .map((club) => club.category || '')
          .filter(Boolean)
      )
    ),
  ];

  return (
    <>{splash}
    <div inert={showSplash} onPointerDownCapture={event => {
      if (themeHint && !(event.target as Element).closest('.theme-drop')) setThemeHint(false);
      if (appearance.glass) lightAtTouch(event);
    }} className={`app-shell${kbOpen ? ' kb-open' : ''}`} data-tab={tab}>
      {appearance.current !== 'aurora' ? <div className="palette-sky" aria-hidden="true"/> :
        winter && tab!=='profile' ? <div className="winter-sky" aria-hidden="true"/> : <AuroraBackground tab={tab} />}
      {!showSplash && tab!=='profile' && <WinterDecor scene={tab==='home'?'home':'indoor'} paused={canGoBack||kbOpen}/>}
      {appearance.current==='aurora'&&!winter&&tab==='home'&&<div className="orbit-sky" aria-hidden><div key={tone} data-tone={tone}/></div>}
      {tab === 'people' && portrait && appearance.glass && (
        <div className="portrait-light" aria-hidden="true">
          <img key={portrait} src={portrait} alt="" />
        </div>
      )}
      <header className="topbar">
        <button
          className="brand"
          onClick={() => setBrandMenu((open) => !open)}
          aria-label="Меню GO"
          aria-expanded={brandMenu}
        >
          <LogoMark size={42} className="brand-logo" />
        </button>

        {showThemeHint && (
          <button type="button" className="theme-drop" aria-label="Сменить тему в настройках оформления"
            onClick={() => { setThemeHint(false); setSettingsOpen('appearance'); }}>
            <span className="theme-drop-glass" aria-hidden="true"/>
            <span className="theme-drop-copy" role="status">
              <b>Сменить тему</b>
              <span>Настройки → Оформление</span>
            </span>
            <ChevronRight size={16} aria-hidden="true"/>
          </button>
        )}
        {tab==='home' && authStatus==='signed-in' && profile && (
          <WalkPreview key={profile.uid} city={profile.city} paused={canGoBack} open={openWalk}/>
        )}
        <div className="top-actions">
          {tab === 'people' && (
            <GlassIconButton
              label="Фильтры"
              className={showFilters || ageRange !== 'any' || onlyMyCity ? 'is-on' : ''}
              onClick={() => setShowFilters((value) => !value)}
            >
              <SlidersHorizontal size={20} />
            </GlassIconButton>
          )}
          {tab!=='home' && authStatus === 'signed-in' && profile && (
            <GlassIconButton label="GO FIND: потерянные и найденные вещи" className="find-entry" onClick={() => setFindOpen(true)}>
              <PackageSearch size={22} />
            </GlassIconButton>
          )}
          {tab!=='home' && authStatus === 'signed-in' && (
            <GlassIconButton label="Карта" onClick={() => setMapOpen(true)}>
              <MapPin size={22} />
            </GlassIconButton>
          )}
          <GlassIconButton
            label="Уведомления"
            dot={unreadCount > 0}
            onClick={() => void openNotifications()}
          >
            <Bell size={22} />
          </GlassIconButton>

        </div>
      </header>

      {sharing&&<ShareDialog item={sharing} close={()=>setSharing(null)}/>}
      {level&&adminOpen&&<Suspense fallback={<Subpage title="Модерация" onClose={()=>setAdminOpen(false)}>Загрузка…</Subpage>}>
        <Moderation level={level} back={adminBack} close={()=>{setAdminOpen(false);setBrandMenu(true);}}
          revoked={()=>{setLevel(null);setAdminOpen(false);setNotice('Доступ к панели закрыт','error');}}/>
      </Suspense>}
      {brandMenu && (
        <Subpage title="GO.WEEK" variant="brand-page" onClose={() => setBrandMenu(false)}>
          <div className="go-emblem"><LogoMark size={62}/></div>
          <div className="go-links">
            {level&&<button onClick={()=>{setBrandMenu(false);setAdminOpen(true);}}><ShieldCheck size={17}/>Модерация</button>}
            <button onClick={() => { setBrandMenu(false); changeTab('home'); }}>
              <Compass size={17} />
              Главная
            </button>

            <button onClick={()=>{setBrandMenu(false);setEventsOpen('saved');}}><Bookmark size={17}/>Сохранённые события</button>
            {authStatus==='signed-in'&&profile&&<button onClick={()=>{setBrandMenu(false);setFindOpen(true);}}><PackageSearch size={17}/>GO FIND</button>}

            <button onClick={() => { setBrandMenu(false); setPrimeScreen('page'); }}>
              <Sparkles size={17} />
              GO-PRIME
            </button>

            <button onClick={() => openAppLink(APP_LINKS.ads)}>
              <Megaphone size={17} />
              Реклама · @nonprada
            </button>

            <button onClick={() => openAppLink(APP_LINKS.channel)}>
              <Send size={17} />
              Канал · @go_week
            </button>

            <button onClick={() => openAppLink(APP_LINKS.admin)}>
              <Headset size={17} />
              Поддержка · @nonprada
            </button>
          </div>
        </Subpage>
      )}

      {!firebaseConfigured && (
        <div className="setup-banner">
          <span className="pulse" />
          Firebase не настроен: загрузка и публикация данных недоступны.
        </div>
      )}

      <main className="main-content" ref={mainRef} data-dir={tabDir}>
        {tab === 'home' && (
          <section className="screen screen-home">
            {authStatus === 'signed-in' && !dataLoading && !profile && (
              <button
                className="onboard-card"
                onClick={() => setPostponed(false)}
              >
                <span className="onboard-icon">
                  <UserRound size={20} />
                </span>

                <span>
                  <b>Заполни анкету</b>
                  <small>
                    Укажи возраст и выбери интересы
                  </small>
                </span>
              </button>
            )}

            <HomeDays period={period} change={setPeriod}/>
            <EventWheel
              key={period}
              memory={'home-'+period}
              events={wheelEvents}
              onCenter={setOrbitCenter}
              onOpen={openEventFromWheel}
              onPull={openEventsFromPull}
              bookmark={event=>{
                const saved=bookmarks.ids.includes(event.id);
                return <button type="button" className="orbit-save" aria-pressed={saved}
                  aria-label={saved?'Убрать из сохранённых':'Сохранить событие'}
                  onClick={()=>{
                    const persisted=bookmarks.toggle(event.id);
                    tick();
                    setNotice(!persisted?'Изменено только до выхода':saved?'Убрано из сохранённых':'Сохранено в меню GO.WEEK');
                  }}><Bookmark size={23} fill={saved?'currentColor':'none'}/></button>;
              }}
              renderCard={(event,center,offset) => (
                <>
                  <CoverArt frame={event.frame} url={coverForEvent(event)} category={event.category} icon />
                  {event.kind==='drop' && <KindBadge kind={event.kind}/>}
                  {center && profile && !event.joined && event.kind!=='drop' && event.participantCount<event.capacity &&
                    <button className="orbit-join" type="button" disabled={joining.has(event.id)}
                      aria-label={'Я иду · '+event.title} onClick={()=>void joinEvent(event.id)}>Я иду</button>}
                  <OrbitInfo item={event} today={todayStr()} store={previews} near={Math.abs(offset)<=1&&!joining.has(event.id)}/>
                </>
              )}
            />

            {/* когда колеса нет (событий нет), список всё равно доступен кнопкой */}
            {wheelEvents.length === 0 && (
              <div className="wheel-all winter-empty">
                <CalendarDays size={34} aria-hidden="true"/>
                <b>{dataLoading?'Ищем встречи…':days?'На эти даты встреч пока нет':'Здесь пока нет встреч'}</b>
                {!dataLoading && (days ?
                  <button type="button" onClick={()=>setPeriod('all')}>Показать все даты</button> :
                  <button type="button" onClick={()=>profile?startCreate():setPostponed(false)}>Создать встречу</button>)}
                {events.length>0&&<button type="button" onClick={()=>setEventsOpen(true)}>Список встреч</button>}
              </div>
            )}

            <div className="home-quick">
              <button
                className="quick-tile quick-walk"
                onClick={openWalk}
                aria-label="Хочу гулять"
              >
                <Footprints size={24}/>
                <b>Гулять</b>
              </button>

              {authStatus === 'signed-in' && profile && (
                <button
                  className="quick-tile quick-chat"
                  onClick={() => setChatsOpen(true)}
                  aria-label="Чаты"
                >
                  <MessageCircle size={24}/>
                  <b>Чаты</b>
                </button>
              )}
              {authStatus==='signed-in'&&<button className="quick-tile quick-map" aria-label="Карта" onClick={()=>setMapOpen(true)}>
                <MapIcon size={24}/><b>Карта</b>
              </button>}
            </div>
          </section>
        )}

        {tab === 'people' && (
          <section className="screen people-page">
            {showFilters && (
              <>
                <div className="chip-row filters-row">
                  <button
                    className={`chip ${onlyMyCity ? 'on' : ''}`}
                    disabled={!profile?.city}
                    onClick={() => setOnlyMyCity((value) => !value)}
                  >
                    <MapPin size={12} />
                    Мой город
                  </button>

                  {([
                    ['any', 'Любой возраст'],
                    ['1', '±1 год'],
                    ['2', '±2 года'],
                  ] as const).map(([id, label]) => (
                    <button
                      key={id}
                      className={`chip ${ageRange === id ? 'on' : ''}`}
                      onClick={() => setAgeRange(id)}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                <PrimeDiscovery
                  active={isPrime}
                  filters={filters}
                  options={discoveryOptions}
                  saving={filtersSaving}
                  onChange={setFilters}
                  onSave={() => void saveFilters()}
                  onOpenPrime={() => setPrimeScreen('page')}
                />
              </>
            )}

            {wheelPeople.length > 0 ? (
              <div className="people-wheel">
                <EventWheel
                  key={wheelNonce}
                  memory="people"
                  events={wheelPeople.map((person) => ({ ...person, id: person.uid, title: person.name }))}
                  onOpen={(uid, card) => openPerson(uid, card)}
                  onSwipe={(uid, direction) => void swipeFromWheel(uid, direction)}
                  onCenter={setCenterUid}
                  canSwipe={(uid) => !matchedUidSet.has(uid)}
                  swipeBusy={swipeLock}
                  renderCard={(person) => {
                    const match = scorePerson(profile, person);
                    const isMatch = matchedUidSet.has(person.uid);

                    return (
                      <>
                        <span className="pw-bg" style={avatarTone(person.uid, person.photoUrl)}>
                          {person.photoUrl && <img src={person.photoUrl} alt="" draggable={false}
                            onError={e => { e.currentTarget.hidden = true; }}/>}
                          <b>{person.initials}</b>
                        </span>
                        {(isMatch || match.shared.length > 0) && (
                          <span className="pw-common">
                            <Sparkles size={15} aria-hidden="true"/>
                            {isMatch ? 'Мэтч · можно писать' : commonInterests(match.shared.length)}
                          </span>
                        )}
                        <span className="pw-info">
                          <span className="pw-name">
                            <b>{person.name}</b><strong>{person.age}</strong>
                            <PrimeBadge prime={person.prime} compact />
                          </span>
                          <span className="pw-location"><MapPin size={15}/>{person.city}</span>
                          {person.bio?.trim() && <span className="pw-bio">{person.bio}</span>}
                          <span className="pw-chips">
                            {[...match.shared, ...person.interests.filter(tag => !match.shared.includes(tag))]
                              .slice(0, 3).map(tag => (
                                <em key={tag} className={match.shared.includes(tag) ? 'same' : ''}>{tag}</em>
                              ))}
                          </span>
                        </span>
                        {!isMatch && <span className="pw-stamp pw-yes">Интересно</span>}
                        {!isMatch && <span className="pw-stamp pw-no">Пропуск</span>}
                      </>
                    );
                  }}
                />
              </div>
            ) : (
              <div className="discovery-empty">
                <UsersRound size={36} strokeWidth={1.6} aria-hidden="true" />
                {!profile ? (
                  <>
                    <h2>С кем пойти?</h2>
                    <p>Заполни анкету, чтобы знакомиться с людьми в своём городе.</p>
                    <button onClick={() => setPostponed(false)}>Создать анкету</button>
                  </>
                ) : people.length > 0 ? (
                  <>
                    <h2>Нет подходящих анкет</h2>
                    <p>Попробуй изменить фильтры поиска.</p>
                    {!showFilters && <button onClick={() => setShowFilters(true)}>Изменить фильтры</button>}
                  </>
                ) : (
                  <>
                    <h2>Новых анкет пока нет</h2>
                    <p>Посмотри, кто идёт на встречи в твоём городе.</p>
                    <button onClick={() => changeTab('home')}>Смотреть встречи</button>
                  </>
                )}
              </div>
            )}
          </section>
        )}

        {tab === 'create' && (
          <section className="screen placeholder-page create-page">
            {!createStarted ? (
              <>

                <div className="invite-art" aria-hidden="true"><span><Music2 size={30}/></span><span><MapPin size={30}/></span><span><CalendarDays size={38}/></span></div>
                <h1 className="page-title">
                  Новое событие
                </h1>

                <p>
                  Куда зовёшь и кто с тобой?
                </p>


                <button
                  className="primary full"
                  onClick={() => setCreateStarted(true)}
                >
                  Создать событие
                </button>

                <p className="safety-note">
                  Встречайтесь в людных местах и не публикуйте домашние адреса.
                </p>
              </>
            ) : (
              <>
                <div className="wizard-heading">
                  <span>Шаг {eventStep + 1} из 3</span>
                  <b>{['Встреча', 'Дата и место', 'Подробности'][eventStep]}</b>
                </div>

                <div
                  className="wizard-progress"
                  aria-label={`Шаг ${eventStep + 1} из 3`}
                >
                  {[0, 1, 2].map((step) => (
                    <span
                      key={step}
                      className={step <= eventStep ? 'filled' : ''}
                    />
                  ))}
                </div>

                <div className="wizard-actions">
                  <button
                    className="wizard-back"
                    onClick={
                      eventStep === 0
                        ? () => setCreateStarted(false)
                        : previousEventStep
                    }
                  >
                    {eventStep === 0 ? 'Отмена' : 'Назад'}
                  </button>

                  {eventStep < 2 ? (
                    <button
                      className="primary wizard-next"
                      onClick={nextEventStep}
                    >
                      Далее
                    </button>
                  ) : (
                    <button
                      className="primary wizard-next"
                      onClick={() => void createEvent()}
                      disabled={dataLoading || photoBusy || coverBusy}
                    >
                      {coverBusy ? 'Публикуем…' : 'Опубликовать'}
                    </button>
                  )}
                </div>

                <div className="wizard-card" key={eventStep}>
                  {eventStep === 0 && (
                    <div className="wizard-step">
                      <div className="wizard-step-number">01</div>

                      <h2>Как назовём встречу?</h2>

                      <div className="chip-label">Формат</div>

                      <div className="kind-picker">
                        {(['meetup', 'gather', 'drop'] as const).map((kind) => (
                          <button
                            type="button"
                            key={kind}
                            className={`kind-option kind-${kind}${eventForm.kind === kind ? ' on' : ''}`}
                            onClick={() =>
                              setEventForm((old) => ({ ...old, kind }))
                            }
                          >
                            <b>{KIND_LABEL[kind]}</b>
                            <small>
                              {kind === 'meetup'
                                ? 'Обычное событие'
                                : kind === 'gather'
                                  ? 'Ищу компанию'
                                  : 'Мест мало, запись по времени'}
                            </small>
                          </button>
                        ))}
                      </div>

                      <p>
                        Название должно коротко объяснять,
                        что вы собираетесь делать.
                      </p>

                      <label>
                        Название события
                        <input
                          value={eventForm.title}
                          onChange={(event) =>
                            setEventForm((old) => ({
                              ...old,
                              title: event.target.value,
                            }))
                          }
                          placeholder="Например, прогулка и фото"
                          maxLength={70}
                        />
                      </label>

                      <EventPhoto blob={eventCover} frame={eventFrame} disabled={coverBusy}
                        onPhoto={setEventCover} onFrame={setEventFrame} prepare={prepareEventPhoto} onBusy={setCoverBusy}/>
                    </div>
                  )}

                  {eventStep === 1 && (
                    <div className="wizard-step">
                      <div className="wizard-step-number">02</div>

                      <h2>Где и когда?</h2>

                      <p>
                        Укажи общественное место, доступное всем участникам.
                      </p>

                      <label>
                        Дата
                        <input
                          type="date"
                          min={todayStr()}
                          value={eventForm.date}
                          onChange={(event) =>
                            setEventForm((old) => ({
                              ...old,
                              date: event.target.value,
                            }))
                          }
                        />
                      </label>

                      <label>
                        Время
                        <input
                          type="time"
                          value={eventForm.time}
                          onChange={(event) =>
                            setEventForm((old) => ({
                              ...old,
                              time: event.target.value,
                            }))
                          }
                        />
                      </label>

                      <label>
                        Публичное место встречи
                        <input
                          value={eventForm.place}
                          onChange={(event) =>
                            setEventForm((old) => ({
                              ...old,
                              place: event.target.value,
                            }))
                          }
                          placeholder="Например, городской парк"
                          maxLength={100}
                        />
                      </label>

                      {eventForm.kind === 'drop' && (
                        <label>
                          Запись откроется
                          <input
                            type="datetime-local"
                            value={eventForm.dropAt}
                            onChange={(event) =>
                              setEventForm((old) => ({
                                ...old,
                                dropAt: event.target.value,
                              }))
                            }
                          />
                        </label>
                      )}

                      <button
                        type="button"
                        className="ghost map-pick-btn"
                        onClick={() => setPickerOpen(true)}
                      >
                        <MapPin size={16} />
                        {eventForm.lat !== null
                          ? 'Место отмечено · изменить'
                          : 'Отметить на карте'}
                      </button>

                      <span className="wizard-hint">
                        Точка на карте необязательна. Не указывай домашний адрес. Город события берётся из твоей анкеты.
                        Событие с точкой появится на карте событий.
                      </span>
                    </div>
                  )}

                  {eventStep === 2 && (
                    <div className="wizard-step">
                      <div className="wizard-step-number">03</div>

                      <h2>Расскажи подробности</h2>

                      <div className="meeting-summary">
                        <b>{eventForm.title}</b>
                        <span>{shortDay(eventForm.date)} · {eventForm.time} · {eventForm.place}</span>
                      </div>

                      <label>
                        Максимум участников
                        <input
                          inputMode="numeric"
                          type="number"
                          min="2"
                          max="200"
                          value={eventForm.capacity}
                          onChange={(event) =>
                            setEventForm((old) => ({
                              ...old,
                              capacity: event.target.value,
                            }))
                          }
                          placeholder="12"
                        />
                      </label>

                      <span className="wizard-hint">
                        От 2 до 200 человек, включая тебя
                      </span>

                      <label>
                        Описание
                        <textarea
                          value={eventForm.description}
                          onChange={(event) =>
                            setEventForm((old) => ({
                              ...old,
                              description: event.target.value,
                            }))
                          }
                          placeholder="Расскажи немного о встрече..."
                          rows={4}
                          maxLength={500}
                        />
                      </label>

                      <div className="chip-label">
                        Категория — по ней событие попадёт в клуб и рекомендации
                      </div>

                      <div className="chip-row">
                        {CATEGORIES.map((category) => (
                          <button
                            type="button"
                            key={category}
                            className={
                              `chip ${
                                eventForm.category === category ? 'on' : ''
                              }`
                            }
                            onClick={() =>
                              setEventForm((old) => ({
                                ...old,
                                category,
                              }))
                            }
                          >
                            {category}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

              </>
            )}
          </section>
        )}

        {tab === 'communities' && (
          <section className="screen communities-page">
            <div className="screen-head">
              <h1 className="page-title">Сообщества</h1>
              {communityClubs.length > 0 && <span className="screen-count">Всего {communityClubs.length}</span>}
            </div>

            {communityClubs.length > 0 && (
              <div className="search-row">
                <label className="glass-search">
                  <Search size={18} />
                  <input
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    placeholder="Поиск сообществ"
                    aria-label="Поиск сообществ"
                  />
                </label>

                <GlassIconButton label="Создать сообщество" onClick={openNewClub}>
                  <Plus size={20} />
                </GlassIconButton>
              </div>
            )}

            {clubCategories.length > 1 && (
              <div className="chip-row chip-scroll">
                {clubCategories.map((category) => (
                  <button
                    key={category}
                    className={`chip ${clubCat === category ? 'on' : ''}`}
                    onClick={() => setClubCat(category)}
                  >
                    {category}
                  </button>
                ))}
              </div>
            )}

            <div className="community-list">
              {visibleClubs.map((club) => (
                <div
                  className="community-card"
                  key={club.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => openClub(club.id)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') openClub(club.id);
                  }}
                >
                  <span className={`community-thumb ${club.icon}`}>
                    <CoverArt url={club.coverUrl} category={club.category || ''} />
                    <span className="community-thumb-icon">
                      <ClubIcon id={club.icon} size={22} />
                    </span>
                  </span>

                  <span className="community-copy">
                    <b>{club.title}</b>

                    {club.description && (
                      <em className="community-desc">{club.description}</em>
                    )}

                    <small>
                      <Users size={12} />
                      {Number(clubCounts[club.id] || 0)}
                      <i aria-hidden="true">·</i>
                      <CalendarDays size={12} />
                      {
                        upcomingEvents.filter(
                          (event) => eventInClub(event, club)
                        ).length
                      }
                    </small>
                  </span>

                  <GlassIconButton
                    label={inClub(club.id) ? 'Выйти из сообщества' : 'Вступить'}
                    size="sm"
                    className={inClub(club.id) ? 'is-on' : ''}
                    aria-pressed={inClub(club.id)}
                    onClick={(event) => {
                      event.stopPropagation();
                      void toggleClub(club.id);
                    }}
                  >
                    {inClub(club.id) ? (
                      <Check size={17} />
                    ) : (
                      <Plus size={17} />
                    )}
                  </GlassIconButton>

                </div>
              ))}

              {visibleClubs.length === 0 && (
                <div className="discovery-empty">
                  {communityClubs.length > 0 ? (
                    <>
                      <Search size={34} strokeWidth={1.6} aria-hidden="true" />
                      <h2>Ничего не нашлось</h2>
                      <p>Попробуй другое название или категорию.</p>
                      <button onClick={() => { setQuery(''); setClubCat('Все'); }}>Показать все сообщества</button>
                    </>
                  ) : (
                    <>
                      <Users size={36} strokeWidth={1.6} aria-hidden="true" />
                      <h2>Сообществ пока нет</h2>
                      <p>{profile ? 'Собери компанию для прогулок, походов в кино или игр.' : 'Заполни анкету, чтобы создать своё сообщество.'}</p>
                      <button onClick={openNewClub}>{profile ? 'Создать сообщество' : 'Создать анкету'}</button>
                    </>
                  )}
                </div>
              )}
            </div>
          </section>
        )}

        {tab === 'profile' && (
          <section className="screen ig-profile" data-ptheme={profile?.prime?.theme}>
            <input
              ref={avatarInputRef}
              className="visually-hidden-input"
              type="file"
              accept="image/*"
              onChange={(event) =>
                void uploadAvatar(event.target.files?.[0])
              }
            />

            <input
              ref={postInputRef}
              className="visually-hidden-input"
              type="file"
              accept="image/*"
              onChange={(event) =>
                void createPhotoPost(event.target.files?.[0])
              }
            />

            {profile && !profileEditing ? (
              <>
                <div className="pf-cover">
                  {profile.prime?.banner ? (
                    <ProfileBanner banner={profile.prime.banner} decor={profile.prime.decor} />
                  ) : (
                    <div className={`pf-cover-default${profile.prime?.active ? ' themed' : ''}`} aria-hidden="true" />
                  )}

                  <GlassIconButton
                    label="Поделиться профилем"
                    size="sm"
                    className="pf-share"
                    onClick={() => void share('user', profile.uid, `${profile.name} в GO`)}
                  >
                    <Share2 size={19} />
                  </GlassIconButton>

                  <GlassIconButton
                    label="Настройки"
                    size="sm"
                    className="pf-settings"
                    onClick={() => setSettingsOpen(true)}
                  >
                    <Settings size={20} />
                  </GlassIconButton>
                </div>

                <div className="pf-main">
                  <div className="ig-avatar-wrap">
                    <button
                      className={`ig-avatar-ring${frameClass(profile.prime)}`}
                      onClick={() => avatarInputRef.current?.click()}
                      disabled={photoBusy}
                      aria-label="Сменить фото профиля"
                    >
                      <span className="ig-avatar" style={avatarTone(profile.uid, profile.photoUrl)}>
                        {profile.photoUrl ? (
                          <img src={profile.photoUrl} alt="" />
                        ) : (
                          initialsFor(profile.name)
                        )}
                      </span>
                    </button>

                    <GlassIconButton
                      label="Изменить анкету"
                      size="sm"
                      tone="crystal"
                      className="ig-edit"
                      onClick={() => setProfileEditing(true)}
                    >
                      <Pencil size={14} />
                    </GlassIconButton>
                  </div>

                  <h1 className="pf-name">
                    <ProfileNameLine name={profile.name} age={profile.age} prime={profile.prime} onHint={(text) => setNotice(text)} />
                  </h1>

                  {(profile.username || profile.city) && (
                    <div className="pf-meta">
                      {profile.username && <span>@{profile.username}</span>}
                      {profile.username && profile.city && <i aria-hidden="true" />}
                      {profile.city && <span>{profile.city}</span>}
                    </div>
                  )}

                  {profile.bio && <p className="pf-bio">{profile.bio}</p>}

                  {(profile.interests || []).length > 0 && (
                    <div className="tags pf-tags">
                      {profile.interests.slice(0, 6).map((interest) => (
                        <span key={interest}>{interest}</span>
                      ))}
                    </div>
                  )}
                </div>

                <div className="ig-stats">
                  <button type="button" onClick={()=>setChatsOpen('matches')}>
                    <b>{matches.length}</b>
                    <span>{plural(matches.length, ['Совпадение', 'Совпадения', 'Совпадений'])}</span>
                  </button>

                  <button type="button" onClick={()=>setEventsOpen('joined')}>
                    <b>{events.filter((event) => event.joined).length}</b>
                    <span>{plural(events.filter((event) => event.joined).length, ['Событие', 'События', 'Событий'])}</span>
                  </button>

                  <button type="button" onClick={()=>photoPosts[0]?openPhoto(profile.uid,photoPosts[0].id):postInputRef.current?.click()}>
                    <b>{photoPosts.length}</b>
                    <span>Фото</span>
                  </button>
                </div>

                <div className="pf-posts-head">
                  <b>Публикации</b>

                  <GlassIconButton
                    label={photoBusy ? 'Загрузка…' : 'Добавить фото'}
                    size="sm"
                    disabled={photoBusy}
                    onClick={() => {
                      const limit = isPrime
                        ? DEFAULT_LIMITS.prime.photos
                        : DEFAULT_LIMITS.free.photos;

                      if (limit !== null && photoPosts.length >= limit) {
                        setNotice(
                          isPrime
                            ? `В анкете может быть до ${limit} фото`
                            : `В анкете может быть до ${limit} фото. В GO-PRIME — до ${DEFAULT_LIMITS.prime.photos}`
                        );
                        return;
                      }

                      postInputRef.current?.click();
                    }}
                  >
                    <Plus size={17} />
                  </GlassIconButton>
                </div>

                {photoPosts.length > 0 ? (
                  <Photos posts={photoPosts} open={id=>openPhoto(profile.uid,id)}/>
                ) : (
                  <button
                    className="pf-empty"
                    onClick={() => postInputRef.current?.click()}
                    disabled={photoBusy}
                  >
                    Добавить первое фото
                  </button>
                )}

                <button
                  className="pf-prime"
                  onClick={() => setPrimeScreen('page')}
                >
                  <PrimeMark size={16} />
                  <b>{isPrime ? 'Мой GO-PRIME' : 'GO-PRIME'}</b>
                </button>

                {authStatus === 'signed-in' && <PassportCard />}
              </>
            ) : (
              <>
                <h1 className="page-title pf-form-title">
                  {profile && <button className="edit-back" aria-label="Назад" onClick={()=>setProfileEditing(false)}><ChevronLeft size={24}/></button>}
                  {profile ? 'Анкета' : 'Расскажи о себе'}
                </h1>

                <div className="form-preview">
                  {profile && (
                    <button
                      type="button"
                      className="avatar-upload-button"
                      onClick={() => avatarInputRef.current?.click()}
                      disabled={photoBusy}
                    >
                      {photoBusy
                        ? 'Загружаем фото…'
                        : 'Изменить фото'}
                    </button>
                  )}

                  <label>
                    Имя
                    <input
                      value={profileForm.name}
                      onChange={(event) =>
                        setProfileForm((old) => ({
                          ...old,
                          name: event.target.value,
                        }))
                      }
                      placeholder="Как тебя зовут?"
                      maxLength={40}
                    />
                  </label>

                  <label>
                    Возраст (от 13)
                    <input
                      type="number"
                      min="13"
                      max="99"
                      value={profileForm.age}
                      onChange={(event) =>
                        setProfileForm((old) => ({
                          ...old,
                          age: event.target.value,
                        }))
                      }
                      placeholder="Например, 16"
                    />
                  </label>

                  <label>
                    Город
                    <select
                      value={cityOther ? '__other' : profileForm.city}
                      onChange={(event) => {
                        const value = event.target.value;

                        if (value === '__other') {
                          setCityOther(true);

                          setProfileForm((old) => ({
                            ...old,
                            city: '',
                          }));
                        } else {
                          setCityOther(false);

                          setProfileForm((old) => ({
                            ...old,
                            city: value,
                          }));
                        }
                      }}
                    >
                      <option value="">Выбери город</option>

                      {CITIES.map((city) => (
                        <option key={city} value={city}>
                          {city}
                        </option>
                      ))}

                      <option value="__other">
                        Другой город…
                      </option>
                    </select>
                  </label>

                  {cityOther && (
                    <label>
                      Название города
                      <input
                        value={profileForm.city}
                        onChange={(event) =>
                          setProfileForm((old) => ({
                            ...old,
                            city: event.target.value,
                          }))
                        }
                        placeholder="Например, Тарко-Сале"
                        maxLength={60}
                      />
                    </label>
                  )}

                  <label>
                    О себе
                    <textarea
                      value={profileForm.bio}
                      onChange={(event) =>
                        setProfileForm((old) => ({
                          ...old,
                          bio: event.target.value,
                        }))
                      }
                      placeholder="Расскажи, что тебе интересно..."
                      rows={3}
                      maxLength={300}
                    />
                  </label>

                  <label>
                    Интересы через запятую
                    <input
                      value={profileForm.interests}
                      onChange={(event) =>
                        setProfileForm((old) => ({
                          ...old,
                          interests: event.target.value,
                        }))
                      }
                      placeholder="Музыка, игры, прогулки"
                    />
                  </label>

                  <button
                    className="primary"
                    onClick={() => void saveProfile()}
                    disabled={photoBusy || optimistic.profile} aria-busy={!!optimistic.profile}
                  >
                    {optimistic.profile ? "Сохраняем…" : "Сохранить"}
                  </button>

                  {profile && (
                    <button
                      className="text-button"
                      onClick={() => setProfileEditing(false)}
                    >
                      Отмена
                    </button>
                  )}
                </div>
              </>
            )}
          </section>
        )}
      </main>

      <input
        ref={coverEditRef}
        className="visually-hidden-input"
        type="file"
        accept="image/*"
        onChange={(event) => {
          const file = event.target.files?.[0];
          const target = coverTargetRef.current;
          event.target.value = '';

          if (file && target) void applyCover(target.kind, target.id, file);
        }}
      />

      {notice && (
        <button
          className={`toast${noticeTone === 'error' ? ' toast-error' : ''}`}
          onClick={() => setNotice('')}
          role={noticeTone === 'error' ? 'alert' : 'status'}
        >
          {noticeTone === 'error' ? (
            <span className="toast-mark" aria-hidden="true">!</span>
          ) : (
            <Check size={16} />
          )}
          <span className="toast-text">{notice}</span>
          <X size={15} />
        </button>
      )}

      <nav className="bottom-nav" aria-label="Основная навигация">
        <i className="nav-glow" aria-hidden="true" />
        {nav.map(({ id, label, Icon }) => (
          <button
            key={id}
            className={`${tab === id ? 'active' : ''}${id === 'create' ? ' nav-create' : ''}`}
            onClick={() => changeTab(id)}
            aria-current={tab === id ? 'page' : undefined}
          >
            <span className="nav-icon">
              <Icon
                size={20}
                strokeWidth={tab === id ? 2.4 : 1.8}
              />
            </span>

            <span>{label}</span>
          </button>
        ))}
      </nav>

      {groupId && profile && (
        <GroupScreen store={previews} key={groupId+profile.uid}
          eventId={groupId}
          cover={coverForEvent(events.find(e=>e.id===groupId) ?? {title:''})}
          fallbackTitle={
            events.find((event) => event.id === groupId)?.title ||
            'Событие'
          }
          me={profile}
          onClose={() => setGroupId(null)}
          onAccessLost={(message) => {
            previews.forget(groupId);
            setGroupId(null);
            setNotice(message, 'error');
            void syncEvents();
          }}
          onLeave={() => setConfirm({ kind: 'leave', id: groupId })}
          onDelete={() => setConfirm({ kind: 'delete', id: groupId })}
          onOpenProfile={openPerson}
          onCountChange={(eventId, count) =>
            setEvents((old) =>
              old.map((event) =>
                event.id === eventId
                  ? { ...event, participantCount: count, people: `${count} из ${event.capacity} участников` }
                  : event
              )
            )
          }
        />
      )}

      {findOpen && profile && (
        <Suspense fallback={<LoadingPage/>}>
          <FindScreen
            profile={{ uid: profile.uid, name: profile.name, city: profile.city || '' }}
            onClose={() => setFindOpen(false)}
            onNotice={setNotice}
            onOpenChat={openTelegramChat}
            backRef={findBackRef}
          />
        </Suspense>
      )}

      {chatsOpen && (
        <ChatsScreen matchesOnly={chatsOpen==='matches'} key={profile?.uid} userId={profile?.uid} store={previews} paused={Boolean(groupId || globalChatOpen)}
          events={events.filter((event) => event.joined)}
          matches={matchedPeople}
          onClose={() => setChatsOpen(false)}
          onOpenGlobal={() => setGlobalChatOpen(true)}
          onOpenEvent={(id) => setGroupId(id)}
          onOpenPerson={openPerson}
          onWrite={openTelegramChat}
        />
      )}

      {popupPerson && profile && (
        <MatchPopup
          me={{ uid:profile.uid, name: profile.name, photoUrl: profile.photoUrl }}
          person={popupPerson}
          onWrite={(username) => {
            setMatchPopup(null);
            openTelegramChat(username);
          }}
          onClose={() => setMatchPopup(null)}
        />
      )}

      {walkOpen && (
        <Suspense fallback={<LoadingPage/>}>
          <WalkScreen
            myCity={profile?.city}
            onClose={() => setWalkOpen(false)}
            onNotice={setNotice}
            onOpenChat={openTelegramChat}
          />
        </Suspense>
      )}

      {mapOpen && (
        <Suspense
          fallback={
            <div className="fs-screen map-screen">
              <div className="group-state">Загружаем карту…</div>
            </div>
          }
        >
          <MapScreen
            events={upcomingEvents}
            myCity={profile?.city}
            onClose={() => setMapOpen(false)}
            onOpenEvent={openEvent}
          />
        </Suspense>
      )}

      {pickerOpen && (
        <Suspense
          fallback={
            <div className="fs-screen map-screen picker-screen">
              <div className="group-state">Загружаем карту…</div>
            </div>
          }
        >
          <LocationPicker
            initial={
              eventForm.lat !== null && eventForm.lng !== null
                ? { lat: eventForm.lat, lng: eventForm.lng }
                : null
            }
            cityHint={profile?.city}
            onClose={() => setPickerOpen(false)}
            onConfirm={(lat, lng) => {
              setEventForm((old) => ({ ...old, lat, lng }));
              setPickerOpen(false);
            }}
          />
        </Suspense>
      )}

      {globalChatOpen && profile && (
        <GroupScreen store={previews} key={profile.uid+":"+profile.age}
          global
          eventId="global"
          fallbackTitle="Общий чат"
          me={profile}
          onClose={() => setGlobalChatOpen(false)}
          onAccessLost={(message) => {
            previews.forget('global');
            setGlobalChatOpen(false);
            setNotice(message, 'error');
          }}
          onLeave={() => undefined}
          onDelete={() => undefined}
          onCountChange={() => undefined}
          onOpenProfile={openPerson}
        />
      )}

      {confirm && (
        <ConfirmDialog
          title={
            confirm.kind === 'leave'
              ? 'Покинуть событие?'
              : 'Удалить событие?'
          }
          text={
            confirm.kind === 'leave'
              ? `Ты выйдешь из «${confirmEvent?.title || 'события'}» и потеряешь доступ к чату группы.`
              : `«${confirmEvent?.title || 'Событие'}» исчезнет у всех участников вместе с перепиской. Это действие нельзя отменить.`
          }
          confirmLabel={confirm.kind === 'leave' ? 'Покинуть' : 'Удалить'}
          busy={confirmBusy}
          onConfirm={() => void runConfirm()}
          onCancel={() => setConfirm(null)}
        />
      )}

      {detail?.type === 'event' && detailEvent && (
        <div className="fs-screen event-page event-deck pc-screen" role="dialog" aria-modal="true" aria-label={detailEvent.title}>
          <button className="fs-back" aria-label="Назад" onClick={()=>{
            setEventMenu(false);
            collapseEventPage(()=>setDetail(null));
          }}><ChevronLeft size={23}/></button>
          <div className="pc-sky fs-banner-default" aria-hidden="true"/>
          <EventTabs key={detailEvent.id} initial={detail.members?2:0}
            slides={[
              {id:'cover', label:'Событие', className:'meeting-poster', content:(
                <div className="ep-cover">
                  {/каток|катк[аеу]|коньк|снег|зим|ёлк|новогод|лыж|сноуборд|ледян/iu.test(detailEvent.title) &&
                    <WinterDecor scene="detail" paused={!!sharing||!!primeScreen||!!confirm}/>}
                  {detailEvent.coverUrl && detailEvent.frame ? <>
                    <img className="frame-backdrop" alt="" src={detailEvent.coverUrl}/>
                    <div className="frame-portrait"><CoverArt frame={detailEvent.frame} url={detailEvent.coverUrl} category={detailEvent.category} icon /></div>
                  </> : <CoverArt url={coverForEvent(detailEvent)} category={detailEvent.category} icon />}
                </div>
              )},
              {id:'details', label:'Детали', className:'meeting-text', content:(
                <div className="meeting-scroll">
                  <span className="meeting-label">{KIND_LABEL[detailEvent.kind]} · {detailEvent.category}</span>
                  <h2>{detailEvent.title}</h2>
                  <p>{detailEvent.description}</p>
                  <div className="meeting-line"><Clock3 size={17}/><span>{displayDate(detailEvent.date)} · {detailEvent.time}</span></div>
                  <div className="meeting-line"><MapPin size={17}/><span>{[detailEvent.city,detailEvent.place].filter(Boolean).join(', ')}</span></div>
                </div>
              )},
              {id:'members', label:'Участники', className:'meeting-text', content:(
                <div className="meeting-scroll">
                  <span className="meeting-label">{detailEvent.title}</span>
                  <h2>{detailEvent.participantCount} из {detailEvent.capacity}</h2>
                  <div className="fill-bar"><i style={{width:Math.min(100,100*detailEvent.participantCount/Math.max(1,detailEvent.capacity))+'%'}}/></div>
                  {!eventMembers.length && <p>{detailEvent.joined ? 'Ты в списке. Все участники — в группе события.' : 'Список участников откроется после вступления в событие.'}</p>}
                  {detailEvent.kind === 'drop' && detailEvent.joined && detailEvent.myTicket && (
                    <div className="ticket">
                      <Ticket size={18} />
                      <span>
                        <small>Твой билет</small>
                        <b>{ticketLabel(detailEvent.myTicket, detailEvent.capacity)}</b>
                      </span>
                    </div>
                  )}
                  {eventMembers.map(member=><button type="button" className="guest-row" key={member.uid} onClick={e=>openPerson(member.uid,e.currentTarget)}>
                    <span style={avatarTone(member.uid, member.photoUrl)}>{member.photoUrl?<img alt="" loading="lazy" src={member.photoUrl}/>:member.name.slice(0,1)}</span>
                    <b>{member.name} <PrimeBadge prime={member.prime} compact/></b>
                    {member.role==='organizer' && <small>Организатор</small>}<ChevronRight size={16}/>
                  </button>)}
                </div>
              )}
            ]}
            footer={showMembers=><div className="pc-foot meeting-summary">
              <h1 className="fs-name">{detailEvent.title}</h1>
              <div className="meeting-line"><CalendarDays size={18}/>{/^\d{4}-\d{2}-\d{2}$/.test(detailEvent.date)
                ? new Date(detailEvent.date+'T12:00:00').toLocaleDateString('ru-RU',{day:'numeric',month:'long'})
                : detailEvent.date}, {detailEvent.time}</div>
              <div className="meeting-line"><MapPin size={18}/>{detailEvent.place}</div>
              {detailEvent.description && <p>{detailEvent.description}</p>}
              <EventAttendance onOpen={showMembers} members={eventMembers} count={detailEvent.participantCount} capacity={detailEvent.capacity}/>
            </div>}
          />
          <div className="fs-actions">
            <button className="ghost" aria-label="Поделиться" onClick={()=>void shareEvent(detailEvent)}><Share2 size={18}/></button>
            <button className="ghost" aria-label="Ещё" aria-expanded={eventMenu} onClick={()=>setEventMenu(open=>!open)}><Ellipsis size={21}/></button>
                {!detailEvent.joined && (
                  <JoinButton
                    event={detailEvent}
                    onJoin={(id) => void joinEvent(id)}
                  />
                )}

                {detailEvent.joined &&
                  !detailEvent.id.startsWith('demo-') && (
                    <button
                      className="ep-cta"
                      disabled={joining.has(detailEvent.id)}
                      onClick={() => {
                        if (joinBusy.current.has(detailEvent.id)) {
                          setNotice('Подожди секунду — присоединяемся…');
                          return;
                        }

                        setGroupId(detailEvent.id);
                        setDetail(null);
                      }}
                    >
                      <MessageCircle size={18} />
                      {joining.has(detailEvent.id) ? 'Вступаем…' : 'Открыть группу'}
                    </button>
                  )}
          </div>
          <PopMenu open={eventMenu} onClose={() => setEventMenu(false)}>
            <button
              onClick={() => {
                setEventMenu(false);
                void shareEvent(detailEvent);
              }}
            >
              <Share2 size={15} />
              Поделиться
            </button>

            {detailEvent.joined &&
              Boolean(profile?.uid) &&
              detailEvent.createdBy !== profile?.uid && (
                <button
                  className="danger"
                  onClick={() => {
                    setEventMenu(false);
                    setConfirm({ kind: 'leave', id: detailEvent.id });
                  }}
                >
                  <LogOut size={15} />
                  Покинуть событие
                </button>
              )}

            {Boolean(profile?.uid) &&
              detailEvent.createdBy === profile?.uid && (
                <button disabled={coverBusy} onClick={()=>{
                  setEventMenu(false);
                  setEditingEvent(detailEvent);
                }}><Pencil size={15}/>Изменить событие</button>
              )}

            {Boolean(profile?.uid) &&
              detailEvent.createdBy === profile?.uid && (
                <button
                  className="danger"
                  onClick={() => {
                    setEventMenu(false);
                    setConfirm({ kind: 'delete', id: detailEvent.id });
                  }}
                >
                  <Trash2 size={15} />
                  Удалить событие
                </button>
              )}
          </PopMenu>

        </div>
      )}

      {editingEvent && detailEvent?.id===editingEvent.id && profile?.uid===detailEvent.createdBy &&
        <EventEditor item={{...editingEvent,participantCount:detailEvent.participantCount}}
          busy={coverBusy} setBusy={setCoverBusy} close={()=>setEditingEvent(null)} save={saveChanges}
          prepare={prepareEventPhoto} categories={CATEGORIES}/>}

      {detail?.type === 'club' && detailClub && (
        <div
          className="fs-screen club-screen"
          role="dialog"
          aria-modal="true"
        >
          <button
            className="fs-back"
            onClick={() => setDetail(null)}
            aria-label="Назад"
          >
            <ChevronLeft size={22} />
          </button>

          <div className="fs-inner club-inner">
            <div className={`club-hero ${detailClub.coverUrl ? 'has-cover' : ''}`}>
              <div className="club-hero-art">
                {detailClub.coverUrl ? (
                  <CoverArt url={detailClub.coverUrl} category={detailClub.category || ''} />
                ) : (
                  <>
                    <i className="club-orb o1" />
                    <i className="club-orb o2" />
                    <div className={`community-symbol big ${detailClub.icon}`}>
                      <ClubIcon id={detailClub.icon} size={34} />
                    </div>
                  </>
                )}
              </div>

              <div className="club-hero-body">
                <span className="eyebrow">КЛУБ GO</span>
                <h1>{detailClub.title}</h1>
                <span className="club-count">
                  {Number(clubCounts[detailClub.id] || 0)}{' '}
                  {plural(Number(clubCounts[detailClub.id] || 0), ['участник', 'участника', 'участников'])}
                </span>
              </div>
            </div>

            <div className="club-body">
              <p className="club-desc">{detailClub.description}</p>

              <div className="club-benefits">
                {detailClub.perks.map((perk) => (
                  <span key={perk}>
                    <Check size={15} />
                    {perk}
                  </span>
                ))}
              </div>

              <h3>События клуба</h3>

              {clubEvents.length > 0 ? (
                <div className="people-preview">
                  {clubEvents.slice(0, 4).map((event) => (
                    <button
                      className="mini-person"
                      key={event.id}
                      onClick={() => openEvent(event.id)}
                    >
                      <span className={`mini-avatar event-${event.color}`}>
                        <CalendarDays size={18} />
                      </span>

                      <span>
                        <b>{event.title}</b>
                        <small>
                          {displayDate(event.date)} · {event.time} · {event.place}
                        </small>
                      </span>
                    </button>
                  ))}
                </div>
              ) : (
                <p className="muted">
                  У клуба ещё нет встреч.
                </p>
              )}

              <button
                className="ig-btn club-create"
                onClick={() => startEventInClub(detailClub)}
              >
                Создать событие в клубе
              </button>

              {Boolean(profile?.uid) && detailClub.ownerUid === profile?.uid && (
                <div className="cover-owner-row">
                  <button
                    className="ig-btn"
                    disabled={coverBusy}
                    onClick={() => {
                      coverTargetRef.current = { kind: 'club', id: detailClub.id };
                      coverEditRef.current?.click();
                    }}
                  >
                    {coverBusy
                      ? 'Загружаем…'
                      : detailClub.coverUrl ? 'Сменить обложку' : 'Добавить обложку'}
                  </button>

                  {detailClub.coverUrl && (
                    <button
                      className="ig-btn"
                      disabled={coverBusy}
                      onClick={() => void applyCover('club', detailClub.id, null)}
                    >
                      Убрать
                    </button>
                  )}
                </div>
              )}
            </div>

            <div className="club-actions">
              <button
                className={`primary club-join${inClub(detailClub.id) ? ' is-leave' : ''}`}
                onClick={() => void toggleClub(detailClub.id)}
              >
                {inClub(detailClub.id)
                  ? 'Покинуть клуб'
                  : 'Вступить в клуб'}
              </button>

              <button
                className="club-share"
                aria-label="Поделиться клубом"
                onClick={() => void share('club', detailClub.id, `Клуб «${detailClub.title}» в GO`)}
              >
                <Share2 size={19} />
              </button>
            </div>
          </div>
        </div>
      )}

      {detail?.type === 'person' && detailPerson && (
        <div
          className="fs-screen person-screen pc-screen"
          role="dialog"
          aria-modal="true"
          data-ptheme={detailPerson.prime?.theme}
        >
          <button
            className="fs-back"
            onClick={() => collapsePersonPage(closePerson)}
            aria-label="Назад"
          >
            <ChevronLeft size={22} />
          </button>

          {detailPerson.prime?.banner ? (
            <div className="fs-banner-bg pc-sky">
              <ProfileBanner
                banner={detailPerson.prime.banner}
                decor={detailPerson.prime.decor}
              />
            </div>
          ) : (
            <div className="fs-banner-bg fs-banner-default pc-sky" aria-hidden="true" />
          )}

          <PersonDeck
            key={detailPerson.uid}
            initial={1}
            footer={
              <div className="pc-foot">
                <h1 className="fs-name">
                  {detailPerson.name}
                  <span>, {detailPerson.age}</span>
                </h1>

                {(detailPerson.prime?.active || detailPerson.prime?.founderNo) && (
                  <div className="fs-meta">
                    <PrimeBadge prime={detailPerson.prime} />
                  </div>
                )}

                <div className="fs-meta">
                  <span className="online-pill">
                    <i />
                    {detailPerson.activity}
                  </span>

                  <span className="fs-chip">
                    <MapPin size={12} />
                    {detailPerson.city}
                  </span>

                  {detailMatch && detailMatch.shared.length > 0 && (
                    <span className="fs-chip">
                      <Sparkles size={12} />
                      {commonInterests(detailMatch.shared.length)}
                    </span>
                  )}

                  {detailPerson.username && (
                    <span className="fs-chip">
                      <Send size={12} />
                      @{detailPerson.username}
                    </span>
                  )}
                </div>
              </div>
            }
            slides={(() => {
              const posts = personPosts.uid === detailPerson.uid ? personPosts.posts : [];
              const deck: DeckSlide[] = [
                {
                  id: 'about',
                  label: 'О себе',
                  className: 'pc-about',
                  content: (
                    <>
                      <span className="pc-kicker">О себе</span>
                      <p className="pc-bio">
                        {detailPerson.bio?.trim() || 'Пока ничего не рассказал о себе.'}
                      </p>
                    </>
                  ),
                },
                {
                  id: 'profile',
                  label: 'Анкета',
                  className: 'pc-hero',
                  content: (
                    <>
                      <div className="pc-photo">
                        <div className={`fs-slide ${detailPerson.color}`} style={avatarTone(detailPerson.uid, detailPerson.photoUrl)}>
                          {detailPerson.photoUrl ? (
                            <img src={detailPerson.photoUrl} alt={detailPerson.name} draggable={false} />
                          ) : (
                            <div className="person-avatar large" style={avatarTone(detailPerson.uid)}>{detailPerson.initials}</div>
                          )}
                        </div>
                      </div>

                    </>
                  ),
                },
                {
                  id: 'interests',
                  label: 'Интересы',
                  className: 'pc-interests',
                  content: (
                    <>
                      <span className="pc-kicker">Интересы</span>
                      {detailPerson.interests.length > 0 ? (
                        <div className="tags">
                          {detailPerson.interests.map((tag) => (
                            <span
                              key={tag}
                              className={
                                detailMatch?.shared.some((shared) => sameInterest(shared, tag))
                                  ? 'tag-shared'
                                  : ''
                              }
                            >
                              {tag}
                            </span>
                          ))}
                        </div>
                      ) : (
                        <p className="pc-bio">Интересы не указаны.</p>
                      )}
                    </>
                  ),
                },
              ];

              if (posts.length > 0) {
                deck.push({
                  id: 'posts',
                  label: 'Фото',
                  className: 'pc-posts',
                  content: (
                    <>
                      <span className="pc-kicker">Публикации</span>
                      <Photos posts={posts} open={id=>openPhoto(detailPerson.uid,id)}/>
                    </>
                  ),
                });
              }

              return deck;
            })()}
          />

          <div className="fs-actions">
            {detailPerson.uid.startsWith('tg_') && (
              <button
                className="ghost"
                onClick={() => void share('user', detailPerson.uid, `${detailPerson.name} в GO`)}
                aria-label="Поделиться профилем"
              >
                <Share2 size={18} />
              </button>
            )}

            {detailPerson.uid.startsWith('tg_') && (
              <button
                className={`ghost${bookmarked(detailPerson.uid) ? ' bookmark-on' : ''}`}
                onClick={() => void toggleSaved(detailPerson.uid)}
                aria-label={
                  bookmarked(detailPerson.uid)
                    ? 'Убрать из сохранённых'
                    : 'Сохранить анкету'
                }
                aria-pressed={bookmarked(detailPerson.uid)}
              >
                <Bookmark
                  size={18}
                  fill={bookmarked(detailPerson.uid) ? 'currentColor' : 'none'}
                />
              </button>
            )}

            {detailIsMatched ? (
              detailPerson.username ? (
                <button
                  className="primary"
                  onClick={() => openTelegramChat(detailPerson.username || '')}
                >
                  <Send size={16} />
                  Написать в Telegram
                </button>
              ) : (
                <div className="muted">
                  У вас взаимный интерес. Username скрыт или не указан.
                </div>
              )
            ) : (
              <>
                <button
                  className="ghost"
                  onClick={() => void submitSwipe(detailPerson, 'left')}
                  disabled={swipeLock}
                  aria-label="Пропустить"
                >
                  <X size={18} />
                </button>

                <button
                  className="primary"
                  onClick={() => void submitSwipe(detailPerson, 'right')}
                  disabled={swipeLock}
                >
                  Предложить активность
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {eventsOpen && (
        <section className="fs-screen events-page" role="dialog" aria-modal="true" aria-label={eventsOpen==='saved'?'Сохранённые события':eventsOpen==='joined'?'Мои события':'Все события'}>
          <header className="ep2-head">
            <button
              type="button"
              className="ep2-back"
              onClick={() => collapseEventsPage(() => setEventsOpen(false))}
              aria-label="Назад"
            >
              <ChevronLeft size={22} />
            </button>

            <div className="ep2-title">
              <h1>{eventsOpen==='saved'?'Сохранённые события':eventsOpen==='joined'?'Мои события':'Все события'}</h1>
              <span>{listedEvents.length > 0 ? `${listedEvents.length} ${plural(listedEvents.length, ['событие', 'события', 'событий'])}` : 'пока пусто'}</span>
            </div>
          </header>

          {eventsOpen===true && <div className="ep2-filters" role="tablist" data-no-back-swipe>
            {([
              ['all', 'Все'],
              ['near', 'Рядом'],
              ['you', 'Для тебя'],
              ['today', 'Сегодня'],
              ['week', '7 дней'],
            ] as const).map(([id, label]) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={eventFilter === id}
                className={`ep2-chip${eventFilter === id ? ' on' : ''}`}
                onClick={() => setEventFilter(id)}
              >
                {label}
              </button>
            ))}
          </div>}

          {listedEvents.length > 0 ? (
            <div className="ep2-list">
              {listedEvents.map((event) => (
                <button
                  type="button"
                  className="ep2-row"
                  key={event.id}
                  onClick={() => {
                    setEventsOpen(false);
                    openEvent(event.id);
                  }}
                >
                  <span className="ep2-cover">
                    <CoverArt frame={event.frame} url={coverForEvent(event)} category={event.category} icon />
                  </span>

                  <span className="ep2-info">
                    <b>
                      {event.title}
                      {event.forYou ? <i aria-label="Для тебя"><Star size={12} fill="currentColor" /></i> : null}
                    </b>
                    <small>{displayDate(event.date)} · {event.time}</small>
                    <small>{event.place}</small>
                  </span>

                  <span className={`ep2-count${event.joined ? ' joined' : ''}`}>
                    {event.joined ? <Check size={13} /> : null}
                    {event.participantCount}/{event.capacity}
                  </span>
                </button>
              ))}
            </div>
          ) : (
            <p className="ep2-empty">
              {eventsOpen==='saved'?'Здесь появятся события, которые ты сохранишь на этом устройстве.':eventsOpen==='joined'?'Ты пока не участвуешь в событиях.':'Нет событий по этим фильтрам.'}
            </p>
          )}

          <button
            type="button"
            className="ep2-create"
            onClick={() => {
              setEventsOpen(false);
              startCreate();
            }}
          >
            <Plus size={18} />
            Создать событие
          </button>
        </section>
      )}

      {viewPost && galleryAuthor && galleryPosts.length>0 &&
        <Gallery id={viewPost.id} posts={galleryPosts} author={galleryAuthor} error={likeError}
          like={reactPhoto} close={()=>setViewPost(null)} remove={viewPost.uid===profile?.uid?deletePost:undefined}/>}

      {tab === 'communities' && clubCreateOpen && (
        <Subpage title="Новое сообщество" onClose={() => setClubCreateOpen(false)}>
              <div className="form-preview community-create-form">
                <CoverPicker
                  blob={clubCover}
                  disabled={clubCreating}
                  onPick={(file) => void pickFormCover(file, setClubCover)}
                  onClear={() => setClubCover(null)}
                />

                <label>
                  Название сообщества
                  <input
                    value={clubForm.title}
                    onChange={(event) =>
                      setClubForm((old) => ({
                        ...old,
                        title: event.target.value,
                      }))
                    }
                    placeholder="Например, любители кино"
                    maxLength={40}
                  />
                </label>

                <label>
                  Категория
                  <select
                    value={clubForm.category}
                    onChange={(event) =>
                      setClubForm((old) => ({
                        ...old,
                        category: event.target.value,
                      }))
                    }
                  >
                    {CLUB_CATEGORIES.map((category) => (
                      <option key={category} value={category}>
                        {category}
                      </option>
                    ))}
                  </select>
                </label>

                <label>
                  Описание
                  <textarea
                    value={clubForm.description}
                    onChange={(event) =>
                      setClubForm((old) => ({
                        ...old,
                        description: event.target.value,
                      }))
                    }
                    placeholder="Чем занимается сообщество и кого вы ищете?"
                    rows={3}
                    maxLength={300}
                  />
                </label>

                <button
                  className="primary full"
                  onClick={() => void createClub()}
                  disabled={clubCreating}
                >
                  {clubCreating
                    ? 'Создаём…'
                    : 'Опубликовать сообщество'}
                </button>
              </div>
        </Subpage>
      )}

      {settingsOpen === 'appearance' && profile && !primeScreen && (
        <Subpage title="Оформление" variant="appearance" onClose={() => setSettingsOpen(true)}>
          <Suspense fallback={<p role="status">Загружаем темы…</p>}>
            <AppearancePanel appearance={appearance}
              onStudio={() => setPrimeScreen('studio')}
              onPrime={() => setPrimeScreen('page')}/>
          </Suspense>
        </Subpage>
      )}

      {settingsOpen === true && profile && (
        <Subpage title="Настройки" variant="preferences" onClose={() => setSettingsOpen(false)}>
          <div className="pref-user">
            <span style={avatarTone(profile.uid, profile.photoUrl)}>{profile.photoUrl ? <img src={profile.photoUrl} alt=""/> : profile.name.slice(0,1)}</span>
            <div><b>{profile.name}</b><small>{profile.city}</small></div>
          </div>
              <div className="settings-list">
                <WinterSettings/>
                <button
                  onClick={() => {
                    setSettingsOpen(false);
                    setProfileEditing(true);
                  }}
                >
                  <span className="settings-icon"><Pencil size={17} /></span>
                  <b>Изменить анкету</b>
                </button>

                <button
                  onClick={() => {
                    setSettingsOpen(false);
                    openSaved();
                  }}
                >
                  <span className="settings-icon"><Bookmark size={17} /></span>
                  <b>Сохранённые</b>
                </button>

                <button
                  onClick={() => setSettingsOpen('appearance')}
                >
                  <span className="settings-icon"><Palette size={17} /></span>
                  <b>Оформление</b>
                </button>

                <button
                  onClick={() => {
                    setSettingsOpen(false);
                    setPrimeScreen('insights');
                  }}
                >
                  <span className="settings-icon"><TrendingUp size={17} /></span>
                  <b>Статистика</b>
                </button>

                <button
                  className="push-toggle"
                  onClick={() => void togglePush()}
                  aria-pressed={pushOn} aria-busy={optimistic.push !== undefined}
                >
                  <span className="settings-icon"><Bell size={17} /></span>
                  <b>Пуши в Telegram</b>
                  <span className={`switch${pushOn ? ' on' : ''}`} aria-hidden="true">
                    <i />
                  </span>
                </button>
              </div>
        </Subpage>
      )}

      {savedOpen && (
        <SavedSheet
          people={savedPeople}
          count={savedUids.length}
          limit={savedLimit}
          loading={savedLoading}
          onClose={() => setSavedOpen(false)}
          onOpen={(uid) => {
            setSavedOpen(false);
            openPerson(uid);
          }}
          onRemove={(uid) => void toggleSaved(uid)}
        />
      )}

      {primeScreen === 'page' && (
        <Suspense fallback={<LoadingPage/>}>
          <PrimeScreen
            me={profile}
            onClose={() => setPrimeScreen('')}
            onOpenStudio={() => setPrimeScreen('studio')}
            onChanged={() => void refreshData()}
            onNotice={setNotice}
          />
        </Suspense>
      )}

      {primeScreen === 'studio' && profile && (
        <Suspense fallback={<LoadingPage/>}>
          <PrimeStudio
            me={profile}
            onClose={() => setPrimeScreen('')}
            onOpenPrime={() => setPrimeScreen('page')}
            onSaved={() => void refreshData()}
            onNotice={setNotice}
          />
        </Suspense>
      )}

      {primeScreen === 'insights' && (
        <Suspense fallback={<LoadingPage/>}>
          <PrimeInsights
            onClose={() => setPrimeScreen('')}
            onOpenPrime={() => setPrimeScreen('page')}
            onNotice={setNotice}
            onChanged={() => void refreshData()}
          />
        </Suspense>
      )}

      {notificationsOpen && (
        <Subpage title="Уведомления" variant="alerts" onClose={() => setNotificationsOpen(false)}>
              {notifications.length > 0 ? (
                <div className="people-preview">
                  {notifications.map((item) => (
                    <div className="mini-person" key={item.id}>
                      <span className="mini-avatar blue">
                        <Bell size={18} />
                      </span>

                      <span>
                        <b>{item.title}</b>
                        <small>{item.text}</small>
                      </span>

                      {!item.read && (
                        <span className="status-on" />
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <div className="go-empty"><Bell size={32}/><b>Новых уведомлений нет</b><span>Здесь появятся новости о встречах и мэтчах.</span></div>
              )}
        </Subpage>
      )}
    </div></>
  );
}