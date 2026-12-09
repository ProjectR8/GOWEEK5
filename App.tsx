import { plural } from './format';
import { lazy, Suspense, useCallback, useEffect, useRef, useState, type PointerEvent } from 'react';
import {
  ArrowRight, ArrowUpRight, Bell, CalendarDays, Check, ChevronRight, Compass, MapPin, Plus, Search, Settings, Sparkles, Users, UsersRound, UserRound, Send, Music2, Dumbbell, X, Clock3, SlidersHorizontal, Trash2, Gamepad2, Palette, Cpu, ChevronLeft, MessageCircle, LogOut, Ellipsis, Share2, Award, Ticket, Footprints, Megaphone, Headset, Bookmark, TrendingUp, Pencil, Heart, Home, ImagePlus, PackageSearch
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
import { readStartParam, shareLink, type ShareKind } from './shareLinks';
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
import { NameLine, PrimeBadge, PrimeMark, ProfileBanner, ProfileNameLine, frameClass } from './PrimeKit';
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

const GroupScreen = lazy(() => import('./GroupScreen'));
const MapScreen = lazy(() => import('./MapScreen'));
const FindScreen = lazy(() => import('./find/FindScreen'));
const WalkScreen = lazy(() => import('./WalkScreen'));
const PrimeScreen = lazy(() => import('./PrimeScreen'));
const PrimeStudio = lazy(() => import('./PrimeStudio'));
const PrimeInsights = lazy(() => import('./PrimeInsights'));
const LocationPicker = lazy(() =>
  import('./MapScreen').then((module) => ({ default: module.LocationPicker }))
);

type TelegramWebApp = {
  initData: string;
  initDataUnsafe?: {
    user?: {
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

type EventItem = {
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
  | { type: 'person'; uid: string }
  | { type: 'event'; id: string }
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
  { id: 'people' as const, label: 'Люди', Icon: Search },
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
            : event.kind === 'gather'
              ? 'Я с вами'
              : 'Присоединиться'}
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
async function prepareCover(file: File): Promise<Blob> {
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
  const ratio = WIDTH / HEIGHT;

  let sw = bmp.width;
  let sh = bmp.height;

  if (sw / sh > ratio) {
    sw = Math.round(sh * ratio);
  } else {
    sh = Math.round(sw / ratio);
  }

  const sx = Math.round((bmp.width - sw) / 2);
  const sy = Math.round((bmp.height - sh) / 2);
  const k = Math.min(1, WIDTH / sw);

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
function CoverArt({ url, category }: { url?: string; category: string }) {
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');

  useEffect(() => {
    setState('loading');
  }, [url]);

  return (
    <>
      <EventArt category={category} />

      {url && state !== 'failed' && (
        <img
          className={`cover-photo${state === 'ready' ? ' is-ready' : ''}`}
          src={url}
          alt=""
          loading="lazy"
          decoding="async"
          onLoad={() => setState('ready')}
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

function EventArt({ category }: { category: string }) {
  const art = artFor(category);
  const key = norm(category).replace(/[^a-zа-я0-9]/g, '') || 'x';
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

      {art.kind === 'crowd' && (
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

      {art.kind === 'city' && (
        <g fill="#0a0518" opacity=".92">
          <path d="M0 300V190h30v-40h26v40h20v-70h30v70h22v-30h24v30h18v-100h34v100h22v-60h26v60h20v-84h30v84h24v-40h28v40h16v-20h30v20h20v110z" />
          <g fill={art.glow} opacity=".55">
            {Array.from({ length: 26 }, (_, i) => (
              <rect key={i} x={20 + (i * 47) % 360} y={170 + ((i * 29) % 100)} width="5" height="7" rx="1" />
            ))}
          </g>
        </g>
      )}

      {art.kind === 'field' && (
        <g fill="none" stroke={art.glow} strokeWidth="3" opacity=".5">
          <ellipse cx="200" cy="280" rx="260" ry="90" />
          <ellipse cx="200" cy="280" rx="170" ry="56" />
          <path d="M200 190v180" />
          <circle cx="200" cy="140" r="28" fill={art.glow} fillOpacity=".25" stroke="none" />
        </g>
      )}

      {art.kind === 'grid' && (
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

function AvatarStack({ count }: { count: number }) {
  const shown = Math.min(3, count);

  return (
    <span className="avatar-stack" aria-hidden="true">
      {Array.from({ length: shown }, (_, i) => (
        <i key={i} className={`as as-${i}`}>
          <UserRound size={13} />
        </i>
      ))}

      {count > 3 && <b>+{count - 3}</b>}
    </span>
  );
}

function shortMonth(date: string) {
  return /^\d{4}-\d{2}-\d{2}$/.test(date)
    ? new Date(`${date}T12:00:00`)
        .toLocaleDateString('ru-RU', { month: 'short' })
        .replace('.', '')
    : '';
}

function DateBadge({ date }: { date: string }) {
  return (
    <div className="date-badge" aria-hidden="true">
      <b>{Number(date.slice(8, 10)) || ''}</b>
      <span>{shortMonth(date)}</span>
    </div>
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

/* [x, ширина, высота] — два плана силуэта города, края скруглены и тают вниз */
const SKY_BACK: Array<[number, number, number]> = [
  [-6, 34, 70], [34, 26, 104], [66, 30, 84], [102, 24, 118], [132, 34, 92],
  [172, 26, 76], [204, 32, 110], [242, 28, 88], [276, 34, 122], [316, 26, 80], [348, 48, 98],
];
const SKY_FRONT: Array<[number, number, number]> = [
  [10, 30, 46], [46, 22, 66], [74, 34, 52], [114, 26, 74], [146, 30, 48],
  [184, 24, 62], [214, 34, 50], [254, 22, 72], [282, 32, 56], [322, 28, 68], [356, 40, 44],
];

const SPLASH_SPARKS: [number, number, number, number][] = [
  [12, 26, 0, 7], [84, 20, 1.2, 8], [22, 58, 2.1, 9], [74, 62, 0.6, 7.5],
  [50, 12, 3, 9], [92, 48, 1.8, 8.5], [6, 70, 2.6, 7],
];

function Splash({
  error,
  onRetry,
}: {
  error: string;
  onRetry: () => void;
}) {
  return (
    <div className="splash" role="status" aria-live="polite">
      <div className="splash-orb" />

      <svg
        className="splash-city"
        viewBox="0 0 390 150"
        preserveAspectRatio="xMidYMax slice"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="skyBack" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#8b5cf6" stopOpacity=".16" />
            <stop offset="1" stopColor="#8b5cf6" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="skyFront" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#a78bfa" stopOpacity=".26" />
            <stop offset="1" stopColor="#6d3fe0" stopOpacity=".02" />
          </linearGradient>
        </defs>
        <g fill="url(#skyBack)">
          {SKY_BACK.map(([x, w, h]) => (
            <rect key={x} x={x} y={150 - h} width={w} height={h} rx="3" />
          ))}
        </g>
        <g fill="url(#skyFront)">
          {SKY_FRONT.map(([x, w, h]) => (
            <rect key={x} x={x} y={150 - h} width={w} height={h} rx="3" />
          ))}
        </g>
      </svg>

      {SPLASH_SPARKS.map(([x, y, d, t], i) => (
        <i
          key={i}
          className="splash-spark"
          style={{ left: `${x}%`, top: `${y}%`, animationDelay: `${d}s`, animationDuration: `${t}s` }}
        />
      ))}

      <div className="splash-logo">
        <div className="splash-emblem">
          <svg className="splash-orbit so-a" viewBox="0 0 100 100" aria-hidden="true">
            <circle cx="50" cy="50" r="48" className="so-ring so-dash" />
            <polygon points="50,2 91.6,74 12.6,64" className="so-link" />
            <circle cx="50" cy="2" r="2.2" className="so-node" />
            <circle cx="91.6" cy="74" r="1.7" className="so-node" />
            <circle cx="12.6" cy="64" r="2.6" className="so-node so-hot" />
          </svg>
          <svg className="splash-orbit so-b" viewBox="0 0 100 100" aria-hidden="true">
            <circle cx="50" cy="50" r="39" className="so-ring" />
            <line x1="83.8" y1="30.5" x2="16.2" y2="69.5" className="so-link" />
            <circle cx="83.8" cy="30.5" r="1.8" className="so-node" />
            <circle cx="16.2" cy="69.5" r="2.2" className="so-node" />
            <circle cx="83.8" cy="30.5" r="2" className="so-ping" />
          </svg>
          <LogoMark glow size={200} className="splash-mark" />
        </div>
        <div className="splash-tag" aria-label="GO. MEET. CONNECT.">
          <span>GO.</span>
          <span>MEET.</span>
          <span className="hot">CONNECT.</span>
        </div>
      </div>

      {error ? (
        <div className="splash-error">
          <p>{error}</p>

          <button className="primary" onClick={onRetry}>
            Повторить
          </button>
        </div>
      ) : (
        <div className="splash-line" aria-label="Загрузка">
          <i />
        </div>
      )}
    </div>
  );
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

function EventTile({
  event,
  onOpen,
}: {
  event: EventItem;
  onOpen: (id: string) => void;
}) {
  return (
    <button
      className={`event-tile hero event-${event.color}`}
      onClick={() => onOpen(event.id)}
    >
      <CoverArt url={event.coverUrl} category={event.category} />
      <div className="cover-shade" />

      <DateBadge date={event.date} />

      <div className="event-body">
        <KindBadge kind={event.kind} />
        <h2>{event.title}</h2>

        <div className="hero-line">
          <MapPin size={14} />
          {event.place}
        </div>

        <div className="hero-line">
          <Clock3 size={14} />
          {event.time} · {event.participantCount}/{event.capacity}
        </div>

        <span className="hero-cta">
          {event.kind === 'drop' ? 'Забрать место' : 'Участвовать'}
          <ArrowRight size={15} />
        </span>
      </div>
    </button>
  );
}

function EventRow({
  event,
  onOpen,
}: {
  event: EventItem;
  onOpen: (id: string) => void;
}) {
  return (
    <button
      className="event-row"
      style={{ ['--ev' as string]: artFor(event.category).glow }}
      onClick={() => onOpen(event.id)}
    >
      <span className="event-row-art">
        <CoverArt url={event.coverUrl} category={event.category} />
      </span>

      <span className="event-row-body">
        <b>
          {event.title}
          <KindBadge kind={event.kind} />
        </b>

        <small>
          <CalendarDays size={12} />
          {displayDate(event.date)} · {event.time}
        </small>

        <span className="event-row-people">
          <AvatarStack count={event.participantCount} />
          <em>
            {event.participantCount}/{event.capacity}
          </em>
        </span>
      </span>

      <ChevronRight size={17} />
    </button>
  );
}

function Intro({ onDone }: { onDone: () => void }) {
  return (
    <div className="intro">
      <div className="intro-bg" />

      <svg className="intro-star" viewBox="0 0 120 120" aria-hidden="true">
        <defs>
          <linearGradient id="star-g" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#fff" stopOpacity=".55" />
            <stop offset="1" stopColor="#8b5cf6" stopOpacity=".15" />
          </linearGradient>
        </defs>
        <path
          d="M60 8l14 32 35 4-26 24 7 34-30-17-30 17 7-34L11 44l35-4z"
          fill="url(#star-g)"
          stroke="rgba(255,255,255,.5)"
          strokeWidth="2"
          strokeLinejoin="round"
        />
      </svg>

      <div className="intro-content">
        <span className="intro-emblem">
          <LogoMark glow size={84} className="intro-logo" />
        </span>

        <h1>
          Больше,
          <br />
          чем просто
          <br />
          события
        </h1>

        <p>Сообщество. Возможности. Новые знакомства.</p>

        <AvatarStack count={3} />
      </div>

      <button className="intro-cta" onClick={onDone}>
        Присоединиться к GO
        <ArrowRight size={18} />
      </button>
    </div>
  );
}

export default function App() {
  const [tab, setTab] = useState<Tab>('home');
  const [swipeDirection, setSwipeDirection] = useState<'left' | 'right' | ''>('');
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
  const [peopleQuery, setPeopleQuery] = useState('');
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
  const [registeredUserCount, setRegisteredUserCount] = useState(0);
  const [initialLoaded, setInitialLoaded] = useState(false);
  const [bootError, setBootError] = useState('');
  const [bootNonce, setBootNonce] = useState(0);
  const [groupId, setGroupId] = useState<string | null>(null);
  const [globalChatOpen, setGlobalChatOpen] = useState(false);
  // Анкеты, которых нет в загруженных списках (открыты из чата и т.п.).
  const [remotePeople, setRemotePeople] = useState<Record<string, Person>>({});
  const [heroIdx, setHeroIdx] = useState(0);
  const [eventTab, setEventTab] = useState<'about' | 'members'>('about');
  const [eventMenu, setEventMenu] = useState(false);
  const [clubCat, setClubCat] = useState('Все');
  const [introSeen, setIntroSeen] = useState(() => {
    try {
      return localStorage.getItem('go_intro_seen') === '1';
    } catch {
      return false;
    }
  });
  const [confirm, setConfirm] = useState<{
    kind: 'leave' | 'delete';
    id: string;
  } | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [clubCreateOpen, setClubCreateOpen] = useState(false);
  const [clubCreating, setClubCreating] = useState(false);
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
  const [clubJoined, setClubJoined] = useState<string[]>([]);
  const [viewPost, setViewPost] = useState<ApiPhotoPost | null>(null);
  const [kbOpen, setKbOpen] = useState(false);
  const [createStarted, setCreateStarted] = useState(false);
  const [eventsOpen, setEventsOpen] = useState(false);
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
  const heroTrackRef = useRef<HTMLDivElement>(null);
  const [brandMenu, setBrandMenu] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [primeScreen, setPrimeScreen] = useState<'' | 'page' | 'studio' | 'insights'>('');
  const [filters, setFilters] = useState<PrimeFilters>(emptyFilters);
  const [filtersSaving, setFiltersSaving] = useState(false);
  const [swipeCount, setSwipeCount] = useState(0);
  const [savedOpen, setSavedOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [savedPeople, setSavedPeople] = useState<ApiProfile[]>([]);
  const [savedUids, setSavedUids] = useState<string[]>([]);
  const [savedLimit, setSavedLimit] = useState<number | null>(null);
  const [savedLoading, setSavedLoading] = useState(false);

  const startX = useRef(0);
  const loadedRef = useRef(false);
  const joinBusy = useRef(new Set<string>());
  const cardRef = useRef<HTMLDivElement>(null);
  const hintNoRef = useRef<HTMLDivElement>(null);
  const hintYesRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef(0);
  const moved = useRef(false);
  const avatarInputRef = useRef<HTMLInputElement>(null);
  const postInputRef = useRef<HTMLInputElement>(null);
  const founderTried = useRef(false);
  const filtersLoadedRef = useRef(false);
  const savedLoadedRef = useRef(false);
  const impressionBuf = useRef<string[]>([]);
  const impressionSeen = useRef(new Set<string>());

  const rankedPeople = [...people]
    .map((person) => ({
      person,
      score: scorePerson(profile, person).score,
    }))
    .sort((a, b) => b.score - a.score)
    .map((item) => item.person);

  const matchLine = (person: Person) => {
    const match = scorePerson(profile, person);

    return match.shared.length
      ? `Общее: ${match.shared.slice(0, 2).join(', ')}`
      : person.interests[0] || 'Новые знакомства';
  };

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

  const currentPerson = swipePeople.find((person) => {
    const search = peopleQuery.trim().toLowerCase();

    if (!search) return true;

    return [
      person.name,
      person.city,
      person.bio,
      ...person.interests,
    ].some((value) => value.toLowerCase().includes(search));
  });

  const gallerySearch = peopleQuery.trim().toLowerCase();
  const galleryPeople = swipePeople
    .filter(
      (person) =>
        person.uid !== currentPerson?.uid &&
        (!gallerySearch ||
          [person.name, person.city, person.bio, ...person.interests].some(
            (value) => value.toLowerCase().includes(gallerySearch)
          ))
    )
    .slice(0, 12);

  const unreadCount = notifications.filter(
    (item) => !item.read
  ).length;

  const currentMatch = currentPerson
    ? scorePerson(profile, currentPerson)
    : null;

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
    tg.setHeaderColor?.('#0a0613');
    tg.setBackgroundColor?.('#0a0613');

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
      setNotice('Firebase не настроен. Проверь GitHub Secrets.');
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
          setBootError(`Не удалось войти: ${errorMessage(error)}`);
          setNotice(`Ошибка входа: ${errorMessage(error)}`);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [bootNonce]);

  const refreshData = async () => {
    if (!firebaseConfigured || authStatus !== 'signed-in') return;

    setDataLoading(true);

    try {
      const data = await goGetData();
      const publicPeople = data.people.map(toPerson);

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
      setNotifications(data.notifications || []);
      setClubJoined(data.clubMemberships || []);
      setClubCounts(data.clubCounts || {});
      setPhotoPosts(data.photoPosts || []);
      setCommunityClubs((data.clubs || []).map(toClub));
      setRegisteredUserCount(Number(data.totalUsers || 0));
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
    } catch (error) {
      console.error('GO data loading error:', error);

      if (!loadedRef.current) {
        setBootError(`Не удалось загрузить данные: ${errorMessage(error)}`);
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

      setNotifications(pulse.notifications || []);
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
    let lastMatchCount: number | null = null;
    let hiddenAt = 0;

    const pullFull = async () => {
      const data = await goGetLiveUpdates();

      if (stopped) return;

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
      setNotifications(data.notifications || []);
      setClubJoined(data.clubMemberships || []);
      setClubCounts(data.clubCounts || {});
      setCommunityClubs((data.clubs || []).map(toClub));
      setRegisteredUserCount(Number(data.totalUsers || 0));
    };

    const pull = async (full: boolean) => {
      if (
        stopped ||
        inFlight ||
        document.visibilityState === 'hidden'
      ) {
        return;
      }

      inFlight = true;

      try {
        if (full) {
          await pullFull();
          return;
        }

        const pulse = await goGetPulse();

        if (stopped) return;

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

        setNotifications(pulse.notifications || []);

        const matchesChanged =
          lastMatchCount !== null && pulse.matchCount !== lastMatchCount;

        lastMatchCount = pulse.matchCount;

        if (matchesChanged || ticks % 6 === 0) {
          await pullFull();
        }
      } catch (error) {
        console.warn('GO live refresh failed:', error);
      } finally {
        inFlight = false;
      }
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        hiddenAt = Date.now();
        return;
      }

      void pull(hiddenAt > 0 && Date.now() - hiddenAt > 60000);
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
    setSavedLoading(true);

    try {
      const result = await goGetSaved();

      setSavedPeople(result.people);
      setSavedUids(result.uids);
      setSavedLimit(result.limit);
      savedLoadedRef.current = true;
    } catch (error) {
      setNotice(`Не удалось загрузить закладки: ${errorMessage(error)}`);
    } finally {
      setSavedLoading(false);
    }
  };

  const openSaved = () => {
    setSavedOpen(true);
    void loadSaved();
  };

  const toggleSaved = async (uid: string) => {
    try {
      const result = await goToggleSaved({ targetUid: uid });

      setSavedUids((old) =>
        result.saved ? [...old.filter((id) => id !== uid), uid] : old.filter((id) => id !== uid)
      );

      setSavedPeople((old) => (result.saved ? old : old.filter((item) => item.uid !== uid)));
      setSavedLimit(result.limit);
      setNotice(result.saved ? 'Анкета сохранена' : 'Убрано из сохранённых');
    } catch (error) {
      setNotice(errorMessage(error), 'error');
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
    if (tab !== 'people' || !currentPerson) return;

    const uid = currentPerson.uid;

    if (!uid.startsWith('tg_') || impressionSeen.current.has(uid)) return;

    impressionSeen.current.add(uid);
    impressionBuf.current.push(uid);

    if (impressionBuf.current.length >= 8) flushImpressions();
  }, [tab, currentPerson?.uid]);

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
  const canGoBack = Boolean(
    confirm || groupId || globalChatOpen || mapOpen || walkOpen || pickerOpen ||
    primeScreen || savedOpen || settingsOpen || detail || notificationsOpen ||
    viewPost || eventsOpen || brandMenu || clubCreateOpen || findOpen ||
    (profileEditing && profile) || tab !== 'home'
  );

  // Есть ли выход из состояния внутри вкладки (не слой): мастер, редактирование, форма клуба.
  const inlineBack =
    (tab === 'create' && createStarted) ||
    (tab === 'profile' && profileEditing && Boolean(profile)) ||
    (tab === 'communities' && clubCreateOpen);

  const goBack = () => {
    if (confirm) {
      if (!confirmBusy) setConfirm(null);
    } else if (brandMenu) {
      setBrandMenu(false);
    } else if (findOpen) {
      // GO FIND: сначала закрываем внутренний слой (форма, объявление), потом сам сервис.
      if (!findBackRef.current?.()) setFindOpen(false);
    } else if (pickerOpen) {
      setPickerOpen(false);
    } else if (detail?.type === 'person' && (groupId || globalChatOpen)) {
      // Анкета открыта поверх чата: сначала закрываем её.
      setDetail(null);
    } else if (globalChatOpen) {
      setGlobalChatOpen(false);
    } else if (groupId) {
      setGroupId(null);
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
      setSettingsOpen(false);
    } else if (savedOpen) {
      setSavedOpen(false);
    } else if (notificationsOpen) {
      setNotificationsOpen(false);
    } else if (viewPost) {
      setViewPost(null);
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

  useEffect(() => {
    setHeroIdx(0);
    if (heroTrackRef.current) heroTrackRef.current.scrollLeft = 0;
  }, [eventFilter]);

  const changeTab = (next: Tab, dir?: 'left' | 'right') => {
    const from = TAB_ORDER.indexOf(tab);
    const to = TAB_ORDER.indexOf(next);
    setTabDir(dir || (to === from ? '' : to > from ? 'left' : 'right'));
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
      setSwipeDirection('');
      applyDrag(0, false);
    }
  };

  const finishSwipe = async (direction: 'left' | 'right') => {
    if (swipeDirection || swipeLock || !currentPerson) return;

    setSwipeDirection(direction);

    try {
      await submitSwipe(currentPerson, direction);
    } finally {
      setSwipeDirection('');
      applyDrag(0, false);
    }
  };

  // Перетаскивание карточки меняет DOM напрямую, без перерисовки всего App.
  const applyDrag = (value: number, animate: boolean) => {
    dragRef.current = value;

    const card = cardRef.current;

    if (card) {
      card.style.transition = animate
        ? 'transform .28s cubic-bezier(.2,.8,.2,1)'
        : 'none';
      card.style.transform = `translateX(${value}px) rotate(${value / 18}deg)`;
    }

    if (hintNoRef.current) {
      hintNoRef.current.style.opacity = String(
        Math.min(1, Math.max(0, -value / 90))
      );
    }

    if (hintYesRef.current) {
      hintYesRef.current.style.opacity = String(
        Math.min(1, Math.max(0, value / 90))
      );
    }
  };

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    startX.current = event.clientX;
    moved.current = false;

    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (startX.current && !swipeLock) {
      if (Math.abs(event.clientX - startX.current) > 6) {
        moved.current = true;
      }

      applyDrag(
        Math.max(
          -150,
          Math.min(150, event.clientX - startX.current)
        ),
        false
      );
    }
  };

  const onPointerUp = () => {
    if (!moved.current && currentPerson && !swipeLock) {
      startX.current = 0;
      applyDrag(0, true);
      openPerson(currentPerson.uid);
      return;
    }

    if (dragRef.current > 90) {
      void finishSwipe('right');
    } else if (dragRef.current < -90) {
      void finishSwipe('left');
    } else {
      applyDrag(0, true);
    }

    startX.current = 0;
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

  const createEvent = async () => {
    if (
      !eventForm.title.trim() ||
      !eventForm.description.trim() ||
      !eventForm.date ||
      !eventForm.time ||
      !eventForm.place.trim() ||
      !Number.isInteger(Number(eventForm.capacity)) ||
      Number(eventForm.capacity) < 2 ||
      Number(eventForm.capacity) > 200
    ) {
      setNotice('Заполни все поля события');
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
        ...(coverUrl ? { coverUrl } : {}),
      });

      created = true;
      setEventCover(null);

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

  const nextEventStep = () => {
    if (eventStep === 0 && !eventForm.title.trim()) {
      setNotice('Сначала придумай название события');
      return;
    }

    if (
      eventStep === 1 &&
      (
        !Number.isInteger(Number(eventForm.capacity)) ||
        Number(eventForm.capacity) < 2 ||
        Number(eventForm.capacity) > 200
      )
    ) {
      setNotice('Укажи от 2 до 200 участников');
      return;
    }

    if (eventStep === 2 && !eventForm.time) {
      setNotice('Выбери время встречи');
      return;
    }

    if (
      eventStep === 3 &&
      eventForm.date &&
      eventForm.date < todayStr()
    ) {
      setNotice('Эта дата уже прошла');
      return;
    }

    if (
      eventStep === 3 &&
      (!eventForm.date || !eventForm.place.trim())
    ) {
      setNotice('Укажи дату и публичное место встречи');
      return;
    }

    if (eventStep === 3 && eventForm.kind === 'drop') {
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

    setEventStep((step) => Math.min(4, step + 1));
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

    try {
      await goSaveProfile({
        name: profileForm.name.trim(),
        age,
        city: profileForm.city.trim(),
        bio: profileForm.bio.trim(),
        interests: profileForm.interests
          .split(/[,;\n]/)
          .map((item) => item.trim())
          .filter(Boolean),
      });

      await refreshData();

      setNotice(
        'Анкета сохранена. Теперь тебя могут найти другие участники GO.'
      );

      setProfileEditing(false);
    } catch (error) {
      setNotice(
        `Не удалось сохранить анкету: ${errorMessage(error)}`
      );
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

      await refreshData();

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
      const blob = await prepareImage(file);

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

      setNotifications((old) =>
        old.map((item) => ({
          ...item,
          read: true,
        }))
      );
    } catch (error) {
      console.error(
        'Notification read status update failed:',
        error
      );
    }
  };

  const openPerson = (uid: string) => {
    // Свою анкету открываем во вкладке «Профиль».
    if (uid === profile?.uid) {
      setGroupId(null);
      setGlobalChatOpen(false);
      changeTab('profile');
      return;
    }

    setDetail({
      type: 'person',
      uid,
    });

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
          setPersonPosts({
            uid,
            posts: result.posts || [],
          });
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

        setPersonPosts({
          uid,
          posts: result.posts || [],
        });
      })
      .catch(() => {
        setDetail((current) =>
          current?.type === 'person' && current.uid === uid ? null : current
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

    try {
      await goSetPush({ enabled: next });
      setProfile({ ...profile, pushEnabled: next });

      setNotice(
        next
          ? 'Пуши в Telegram включены. Если не приходят — запусти бота и нажми Start'
          : 'Пуши в Telegram выключены'
      );
    } catch (error) {
      setNotice(`Не удалось изменить: ${errorMessage(error)}`);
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

  const detailPerson = detail?.type === 'person'
    ? allPeople.find((person) => person.uid === detail.uid) ||
      people.find((person) => person.uid === detail.uid) ||
      remotePeople[detail.uid]
    : undefined;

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

  const heroEvents = filteredEvents.slice(0, 3);
  const listEvents = filteredEvents.slice(3, 11);

  const eventFilters = [
    ['all', 'Все'],
    ['gather', 'GO-СБОР'],
    ['drop', 'GO-ДРОП'],
    ['near', 'Рядом'],
    ['you', 'Для тебя'],
    ['today', 'Сегодня'],
    ['week', '7 дней'],
  ] as const;

  const detailMatch = detailPerson
    ? scorePerson(profile, detailPerson)
    : null;

  const detailIsMatched = detailPerson
    ? matchedPeople.some((person) => person.uid === detailPerson.uid)
    : false;

  const showSplash =
    !initialLoaded &&
    (authStatus === 'checking' ||
      authStatus === 'signed-in' ||
      (authStatus === 'error' && Boolean(bootError)));

  const swipeEnabled =
    !confirm && !groupId && !globalChatOpen && !mapOpen && !walkOpen &&
    !pickerOpen && !primeScreen && !savedOpen && !settingsOpen && !detail &&
    !notificationsOpen && !viewPost && !eventsOpen && !brandMenu && !findOpen &&
    !createStarted && !profileEditing && !clubCreateOpen && !kbOpen;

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
  const deepLinkRef = useRef(readStartParam());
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
    if (!link || authStatus !== 'signed-in' || dataLoading || !profile || !introSeen) return;

    deepLinkRef.current = null;
    const open = deepOpenRef.current;
    if (!open) return;

    if (link.kind === 'user') {
      open.user(link.id);
    } else if (!open[link.kind](link.id)) {
      setNotice(link.kind === 'event' ? 'Событие не найдено или уже завершено' : 'Клуб не найден', 'error');
    }
  }, [authStatus, dataLoading, profile, introSeen, setNotice]);

  if (showSplash) {
    return <Splash error={bootError} onRetry={retryBoot} />;
  }

  if (!introSeen && authStatus === 'signed-in') {
    return (
      <Intro
        onDone={() => {
          try {
            localStorage.setItem('go_intro_seen', '1');
          } catch {
            // хранилище недоступно — покажем заставку снова в следующий раз
          }

          setIntroSeen(true);
        }}
      />
    );
  }

  const confirmEvent = confirm
    ? events.find((event) => event.id === confirm.id)
    : undefined;

  const share = async (kind: ShareKind, id: string, text: string) => {
    const result = await shareLink(kind, id, text);

    if (result === 'unset') setNotice('Ссылка для приглашений пока не настроена', 'error');
    else if (result === 'copied') setNotice('Ссылка скопирована');
  };

  const shareEvent = (event: EventItem) =>
    share('event', event.id, `${event.title} — ${displayDate(event.date)}, ${event.time}, ${event.place}`);

  const visibleClubs = communityClubs.filter(
    (club) =>
      (clubCat === 'Все' || club.category === clubCat) &&
      (club.title.toLowerCase().includes(query.toLowerCase()) ||
        club.description.toLowerCase().includes(query.toLowerCase()))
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
    <div className={`app-shell${kbOpen ? ' kb-open' : ''}`} data-tab={tab}>
      <AuroraBackground tab={tab} />
      <header className="topbar">
        <button
          className="brand"
          onClick={() => setBrandMenu((open) => !open)}
          aria-label="Меню GO"
          aria-expanded={brandMenu}
        >
          <LogoMark size={42} className="brand-logo" />
        </button>

        <div className="top-actions">
          {authStatus === 'signed-in' && profile && (
            <GlassIconButton label="GO FIND: потерянные и найденные вещи" className="find-entry" onClick={() => setFindOpen(true)}>
              <PackageSearch size={22} />
            </GlassIconButton>
          )}
          {authStatus === 'signed-in' && (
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

      {brandMenu && (
        <>
          <button
            className="brand-menu-backdrop"
            aria-label="Закрыть меню"
            onClick={() => setBrandMenu(false)}
          />

          <div className="brand-menu" role="menu">
            <button role="menuitem" onClick={() => { setBrandMenu(false); changeTab('home'); }}>
              <Compass size={17} />
              Главная
            </button>

            <button role="menuitem" onClick={() => { setBrandMenu(false); setPrimeScreen('page'); }}>
              <Sparkles size={17} />
              GO-PRIME
            </button>

            <button role="menuitem" onClick={() => openAppLink(APP_LINKS.ads)}>
              <Megaphone size={17} />
              Купить рекламу
            </button>

            <button role="menuitem" onClick={() => openAppLink(APP_LINKS.channel)}>
              <Send size={17} />
              Наш канал
            </button>

            <button role="menuitem" onClick={() => openAppLink(APP_LINKS.admin)}>
              <Headset size={17} />
              Связь с админом
            </button>
          </div>
        </>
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
                onClick={() => changeTab('profile')}
              >
                <span className="onboard-icon">
                  <UserRound size={20} />
                </span>

                <span>
                  <b>Заполни анкету</b>
                  <small>
                    Так мы подберём людей и события по интересам и возрасту
                  </small>
                </span>

                <ChevronRight size={18} />
              </button>
            )}

            {heroEvents.length > 0 && (
              <div className="hero-wrap">
                <div
                  className="hero-track"
                  ref={heroTrackRef}
                  onScroll={(event) => {
                    const el = event.currentTarget;
                    const index = Math.round(el.scrollLeft / el.clientWidth);

                    if (index !== heroIdx) setHeroIdx(index);
                  }}
                >
                  {heroEvents.map((event) => (
                    <EventTile
                      key={event.id}
                      event={event}
                      onOpen={openEvent}
                    />
                  ))}
                </div>

                {heroEvents.length > 1 && (
                  <div className="hero-dots" aria-hidden="true">
                    {heroEvents.map((event, index) => (
                      <i
                        key={event.id}
                        className={index === heroIdx ? 'on' : ''}
                      />
                    ))}
                  </div>
                )}
              </div>
            )}

            <div className="chip-row chip-scroll">
              {eventFilters.map(([id, label]) => (
                <button
                  key={id}
                  className={`chip ${eventFilter === id ? 'on' : ''}`}
                  onClick={() => setEventFilter(id)}
                >
                  {label}
                </button>
              ))}
            </div>

            {filteredEvents.length > 0 ? (
              listEvents.length > 0 && (
                <section className="section">
                  <div className="section-heading">
                    <h2>Рядом с тобой</h2>

                    <button
                      className="text-button"
                      onClick={() => setEventsOpen(true)}
                    >
                      Все
                      <ArrowRight size={14} />
                    </button>
                  </div>

                  <div className="event-list">
                    {listEvents.map((event) => (
                      <EventRow
                        key={event.id}
                        event={event}
                        onOpen={openEvent}
                      />
                    ))}
                  </div>
                </section>
              )
            ) : upcomingEvents.length > 0 ? (
              <div className="empty-card">
                <CalendarDays size={26} />
                <b>По этому фильтру ничего нет</b>
                <span>Попробуй другой фильтр или покажи все события</span>
                <button
                  className="primary"
                  onClick={() => setEventFilter('all')}
                >
                  Показать все
                </button>
              </div>
            ) : (
              <div className="empty-card">
                <CalendarDays size={26} />
                <b>Пока нет событий</b>
                <span>
                  Создай первое — другие участники увидят его здесь
                </span>
                <button className="primary" onClick={startCreate}>
                  Создать событие
                </button>
              </div>
            )}

            <button className="walk-banner compact" onClick={openWalk}>
              <span className="walk-banner-icon">
                <Footprints size={22} />
              </span>

              <span>
                <b>Хочу гулять</b>
                <small>Узнай, кто ещё сегодня выходит из дома</small>
              </span>

              <ArrowRight size={18} />
            </button>

            {authStatus === 'signed-in' && profile && (
              <button
                className="home-link home-link-wide"
                onClick={() => setGlobalChatOpen(true)}
              >
                <span className="home-link-icon">
                  <MessageCircle size={20} />
                </span>

                <b>Общий чат GO</b>
                <small>Все участники</small>
              </button>
            )}

            <section className="section">
              <div className="section-heading">
                <h2>Люди для тебя</h2>

                <button
                  className="text-button"
                  onClick={() => changeTab('people')}
                >
                  Все
                  <ArrowRight size={14} />
                </button>
              </div>

              <div className="portrait-rail rail">
                {rankedPeople.slice(0, 8).map((person) => {
                  const match = scorePerson(profile, person);

                  return (
                    <button
                      className="portrait"
                      key={person.uid}
                      onClick={() => {
                        setTab('people');
                        openPerson(person.uid);
                      }}
                    >
                      <span className={`portrait-photo ${person.color}`}>
                        {person.photoUrl ? (
                          <img src={person.photoUrl} alt="" loading="lazy" decoding="async" />
                        ) : (
                          <b>{person.initials}</b>
                        )}
                      </span>

                      {match.percent > 0 && (
                        <i className="portrait-pill">{match.percent}%</i>
                      )}

                      <span className="portrait-info">
                        <b>{person.name}, {person.age}</b>
                        <small>{matchLine(person)}</small>
                      </span>
                    </button>
                  );
                })}
              </div>

              {rankedPeople.length === 0 && (
                <p className="muted">
                  Новых анкет пока нет. Загляни позже.
                </p>
              )}
            </section>
          </section>
        )}

        {tab === 'people' && (
          <section className="screen people-page">
            <div className="screen-head">
              <h1 className="page-title">Люди</h1>
            </div>

            <div className="search-row">
              <label className="glass-search">
                <Search size={18} />
                <input
                  value={peopleQuery}
                  onChange={(event) => setPeopleQuery(event.target.value)}
                  placeholder="Поиск…"
                  aria-label="Поиск людей"
                />
              </label>

              <GlassIconButton
                label="Фильтры"
                className={showFilters || ageRange !== 'any' || onlyMyCity ? 'is-on' : ''}
                onClick={() => setShowFilters((value) => !value)}
              >
                <SlidersHorizontal size={19} />
              </GlassIconButton>
            </div>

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

            {matchedPeople.length > 0 && (
              <section className="section">
                <div className="section-heading">
                  <div>
                    <div className="eyebrow">
                      ВЗАИМНЫЙ ИНТЕРЕС
                    </div>
                    <h2>Совпадения</h2>
                  </div>
                </div>

                <div className="people-preview">
                  {matchedPeople.map((person) => (
                    <div
                      className="mini-person match-person"
                      key={person.uid}
                    >
                      <span
                        className={`mini-avatar ${person.color}${frameClass(person.prime)}`}
                        onClick={() => openPerson(person.uid)}
                        role="button"
                        tabIndex={0}
                      >
                        {person.photoUrl ? (
                          <img src={person.photoUrl} alt="" loading="lazy" decoding="async" />
                        ) : (
                          person.initials
                        )}
                      </span>

                      <span
                        className="match-person-info"
                        onClick={() => openPerson(person.uid)}
                        role="button"
                        tabIndex={0}
                      >
                        <b>
                          <NameLine name={person.name} age={person.age} prime={person.prime} compact />
                        </b>
                        <small>
                          {person.username
                            ? `@${person.username}`
                            : 'Telegram username не указан или скрыт'}
                        </small>
                      </span>

                      {person.username ? (
                        <button
                          className="ig-btn ig-btn-accent match-message"
                          type="button"
                          onClick={() => openTelegramChat(person.username || '')}
                          aria-label={`Написать ${person.name}`}
                        >
                          <Send size={15} />
                          Написать
                        </button>
                      ) : (
                        <Check size={17} />
                      )}
                    </div>
                  ))}
                </div>
              </section>
            )}

            {currentPerson ? (
              <>
                <div className="swipe-stage">
                  <div
                    className="swipe-hint hint-no"
                    ref={hintNoRef}
                    style={{ opacity: 0 }}
                  >
                    ПРОПУСК
                  </div>

                  <div
                    className="swipe-hint hint-yes"
                    ref={hintYesRef}
                    style={{ opacity: 0 }}
                  >
                    ИНТЕРЕСНО
                  </div>

                  <div
                    className={`person-card${currentPerson.prime?.active ? ' prime-card' : ''}${frameClass(currentPerson.prime)}`}
                    data-ptheme={currentPerson.prime?.theme}
                    key={currentPerson.uid}
                    ref={cardRef}
                    onPointerDown={onPointerDown}
                    onPointerMove={onPointerMove}
                    onPointerUp={onPointerUp}
                    onPointerCancel={() => {
                      applyDrag(0, true);
                      startX.current = 0;
                    }}
                    style={
                      swipeDirection
                        ? {
                            transform: `translateX(${
                              swipeDirection === 'right' ? 520 : -520
                            }px) rotate(${
                              swipeDirection === 'right' ? 18 : -18
                            }deg)`,
                            transition: 'transform .23s ease-in',
                          }
                        : undefined
                    }
                  >
                    <div className={`person-art ${currentPerson.color}`}>
                      <div className="person-art-orb" />

                      {currentPerson.photoUrl ? (
                        <img
                          className="person-photo"
                          src={currentPerson.photoUrl}
                          alt={currentPerson.name}
                          draggable={false}
                        />
                      ) : (
                        <div className="person-avatar">
                          {currentPerson.initials}
                        </div>
                      )}

                      <div className="person-shade" />

                      <div className="person-badges">
                        <span className="person-number">
                          <Sparkles size={11} />
                          {currentMatch && currentMatch.percent > 0
                            ? `${currentMatch.percent}% совпадение`
                            : 'GO'}
                        </span>

                        {currentPerson.prime?.spotlight && (
                          <span className="spotlight-tag">
                            <Sparkles size={11} />
                            Продвигается
                          </span>
                        )}

                        {Boolean(profile?.city) &&
                          norm(profile?.city || '') === norm(currentPerson.city) && (
                            <span className="person-near">
                              <MapPin size={11} />
                              В твоём городе
                            </span>
                          )}
                      </div>

                      <div className="person-overlay">
                        <h2>
                          {currentPerson.name}
                          <span>, {currentPerson.age}</span>
                          <PrimeBadge prime={currentPerson.prime} compact />
                        </h2>

                        <div className="person-meta">
                          <span className="online-pill">
                            <i />
                            В поиске компании
                          </span>

                          <span className="person-location">
                            <MapPin size={12} />
                            {currentPerson.city}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="person-info">
                      {currentPerson.interests.length > 0 && (
                        <div className="tags">
                          {currentPerson.interests.slice(0, 5).map((tag) => (
                            <span
                              key={tag}
                              className={
                                currentMatch?.shared.some(
                                  (shared) => sameInterest(shared, tag)
                                )
                                  ? 'tag-shared'
                                  : ''
                              }
                            >
                              {tag}
                            </span>
                          ))}
                        </div>
                      )}

                      <button className="profile-open" type="button">
                        Открыть анкету
                        <ArrowUpRight size={15} />
                      </button>
                    </div>
                  </div>
                </div>

                <div className="swipe-actions">
                  <button
                    className="skip"
                    onClick={() => void finishSwipe('left')}
                    aria-label="Пропустить"
                    disabled={swipeLock}
                  >
                    <X size={23} />
                  </button>

                  <button
                    className="like"
                    onClick={() => void finishSwipe('right')}
                    aria-label="Найти компанию"
                    disabled={swipeLock}
                  >
                    <Heart size={19} />
                    <span>Найти компанию</span>
                  </button>
                </div>
              </>
            ) : (
              <div className="section">
                <div className="placeholder-icon">
                  <UsersRound size={27} />
                </div>

                <h2>
                  {people.length === 0
                    ? 'Пока больше никого нет.'
                    : 'Нет анкет по этому запросу.'}
                </h2>

                <p className="muted">
                  Новые участники появятся здесь после заполнения своих анкет.
                </p>

                {(peopleQuery || onlyMyCity || ageRange !== 'any') && (
                  <button
                    className="primary"
                    onClick={() => {
                      setPeopleQuery('');
                      setOnlyMyCity(false);
                      setAgeRange('any');
                    }}
                  >
                    Сбросить фильтры
                  </button>
                )}
              </div>
            )}

            {galleryPeople.length > 0 && (
              <section className="section">
                <div className="section-heading">
                  <h2>Ещё анкеты</h2>
                </div>

                <div className="people-gallery">
                  {galleryPeople.map((person) => (
                    <button
                      className="gallery-card"
                      key={person.uid}
                      onClick={() => openPerson(person.uid)}
                    >
                      <span className={`gallery-photo ${person.color}`}>
                        {person.photoUrl ? (
                          <img src={person.photoUrl} alt="" loading="lazy" decoding="async" />
                        ) : (
                          <b>{person.initials}</b>
                        )}
                      </span>

                      <span className="gallery-info">
                        <b>{person.name}, {person.age}</b>
                        <small>{person.city}</small>
                      </span>
                    </button>
                  ))}
                </div>
              </section>
            )}

            <p className="safety-note">
              GO — для дружбы, общих интересов и совместных активностей.
            </p>
          </section>
        )}

        {tab === 'create' && (
          <section className="screen placeholder-page create-page">
            {!createStarted ? (
              <>
                <div className="eyebrow">
                  ТВОЯ ИДЕЯ — ТВОЁ СОБЫТИЕ
                </div>

                <h1 className="page-title">
                  Создай<br />
                  <span>движение.</span>
                </h1>

                <p>
                  Собери людей на игру, прогулку или проект. Это займёт минуту.
                </p>

                <div className="create-steps">
                  {[
                    'Название',
                    'Участники',
                    'Время',
                    'Дата и место',
                    'Описание',
                  ].map((label, index) => (
                    <div key={label}>
                      <b>{index + 1}</b>
                      <span>{label}</span>
                    </div>
                  ))}
                </div>

                <button
                  className="primary full"
                  onClick={() => setCreateStarted(true)}
                >
                  Создать событие
                </button>

                <p className="safety-note">
                  Встречайтесь в общественных местах. Не публикуй домашние адреса.
                </p>
              </>
            ) : (
              <>
                <div className="wizard-heading">
                  <span>ШАГ {eventStep + 1} ИЗ 5</span>                  <b>
                    {[
                      'Название',
                      'Участники',
                      'Время',
                      'Дата и место',
                      'Описание',
                    ][eventStep]}
                  </b>
                </div>

                <div
                  className="wizard-progress"
                  aria-label={`Шаг ${eventStep + 1} из 5`}
                >
                  {[0, 1, 2, 3, 4].map((step) => (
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

                  {eventStep < 4 ? (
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
                          autoFocus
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
                    </div>
                  )}

                  {eventStep === 1 && (
                    <div className="wizard-step">
                      <div className="wizard-step-number">02</div>

                      <h2>
                        {eventForm.kind === 'drop'
                          ? 'Сколько мест в дропе?'
                          : 'Сколько человек собираем?'}
                      </h2>

                      <p>
                        Ты автоматически попадёшь в список участников после публикации.
                      </p>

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
                        От 2 до 200 человек
                      </span>
                    </div>
                  )}

                  {eventStep === 2 && (
                    <div className="wizard-step">
                      <div className="wizard-step-number">03</div>

                      <h2>Во сколько встречаемся?</h2>

                      <p>
                        Выбери время начала встречи.
                      </p>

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
                    </div>
                  )}

                  {eventStep === 3 && (
                    <div className="wizard-step">
                      <div className="wizard-step-number">04</div>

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

                  {eventStep === 4 && (
                    <div className="wizard-step">
                      <div className="wizard-step-number">05</div>

                      <h2>Расскажи подробности</h2>

                      <p>
                        Что будете делать и кому подойдёт встреча?
                      </p>

                      <CoverPicker
                        blob={eventCover}
                        disabled={coverBusy}
                        onPick={(file) => void pickFormCover(file, setEventCover)}
                        onClear={() => setEventCover(null)}
                      />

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
              <span className="screen-count">{registeredUserCount} в GO</span>
            </div>

            <div className="search-row">
              <label className="glass-search">
                <Search size={18} />
                <input
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Поиск…"
                  aria-label="Поиск сообществ"
                />
              </label>

              <GlassIconButton
                label={clubCreateOpen ? 'Скрыть форму' : 'Создать сообщество'}
                className={clubCreateOpen ? 'is-on' : ''}
                onClick={() => setClubCreateOpen((open) => !open)}
              >
                <Plus size={20} />
              </GlassIconButton>
            </div>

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

            {clubCreateOpen && (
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
                    label={clubJoined.includes(club.id) ? 'Выйти из сообщества' : 'Вступить'}
                    size="sm"
                    className={clubJoined.includes(club.id) ? 'is-on' : ''}
                    onClick={(event) => {
                      event.stopPropagation();
                      void toggleClub(club.id);
                    }}
                  >
                    {clubJoined.includes(club.id) ? (
                      <Check size={17} />
                    ) : (
                      <Plus size={17} />
                    )}
                  </GlassIconButton>

                  <ChevronRight size={18} />
                </div>
              ))}

              {visibleClubs.length === 0 && (
                <p className="muted">
                  Сообщества не найдены.
                </p>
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
                      <span className="ig-avatar">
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
                  <div>
                    <b>{matches.length}</b>
                    <span>{plural(matches.length, ['Совпадение', 'Совпадения', 'Совпадений'])}</span>
                  </div>

                  <div>
                    <b>{events.filter((event) => event.joined).length}</b>
                    <span>{plural(events.filter((event) => event.joined).length, ['Событие', 'События', 'Событий'])}</span>
                  </div>

                  <div>
                    <b>{photoPosts.length}</b>
                    <span>Фото</span>
                  </div>
                </div>

                <button
                  className="pf-prime"
                  onClick={() => setPrimeScreen('page')}
                >
                  <PrimeMark size={16} />
                  <b>{isPrime ? 'Мой GO-PRIME' : 'GO-PRIME'}</b>
                  <ChevronRight size={18} />
                </button>

                {authStatus === 'signed-in' && <PassportCard />}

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
                  <div className="ig-grid">
                    {photoPosts.map((post) => (
                      <button
                        className="ig-tile"
                        key={post.id}
                        onClick={() => setViewPost(post)}
                      >
                        <img
                          src={post.photoUrl}
                          alt={post.caption || 'Публикация'}
                          loading="lazy"
                          decoding="async"
                        />
                      </button>
                    ))}
                  </div>
                ) : (
                  <button
                    className="pf-empty"
                    onClick={() => postInputRef.current?.click()}
                    disabled={photoBusy}
                  >
                    Добавить первое фото
                  </button>
                )}
              </>
            ) : (
              <>
                <h1 className="page-title pf-form-title">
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
                    disabled={photoBusy}
                  >
                    Сохранить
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
        <Suspense
          fallback={
            <div className="group-screen">
              <div className="group-state">Загрузка…</div>
            </div>
          }
        >
          <GroupScreen
            eventId={groupId}
            fallbackTitle={
              events.find((event) => event.id === groupId)?.title ||
              'Событие'
            }
            me={profile}
            onClose={() => setGroupId(null)}
            onAccessLost={(message) => {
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
        </Suspense>
      )}

      {findOpen && profile && (
        <Suspense fallback={<div className="fs-screen find-screen" />}>
          <FindScreen
            profile={{ uid: profile.uid, name: profile.name, city: profile.city || '' }}
            onClose={() => setFindOpen(false)}
            onNotice={setNotice}
            onOpenChat={openTelegramChat}
            backRef={findBackRef}
          />
        </Suspense>
      )}

      {walkOpen && (
        <Suspense fallback={<div className="fs-screen walk-screen" />}>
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
        <Suspense
          fallback={
            <div className="group-screen">
              <div className="group-state">Загрузка…</div>
            </div>
          }
        >
          <GroupScreen
            global
            eventId="global"
            fallbackTitle="Общий чат"
            me={profile}
            onClose={() => setGlobalChatOpen(false)}
            onAccessLost={(message) => {
              setGlobalChatOpen(false);
              setNotice(message, 'error');
            }}
            onLeave={() => undefined}
            onDelete={() => undefined}
            onCountChange={() => undefined}
            onOpenProfile={openPerson}
          />
        </Suspense>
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
        <div className="fs-screen event-page">
          <div className="ep-cover">
            <CoverArt url={detailEvent.coverUrl} category={detailEvent.category} />
            <div className="ep-shade" />

            <div className="ep-bar">
              <button
                className="ep-btn"
                onClick={() => {
                  setEventMenu(false);
                  setDetail(null);
                }}
                aria-label="Назад"
              >
                <ChevronLeft size={22} />
              </button>

              <span className="ep-bar-right">
                <button
                  className="ep-btn"
                  onClick={() => void shareEvent(detailEvent)}
                  aria-label="Поделиться"
                >
                  <Share2 size={18} />
                </button>

                <button
                  className="ep-btn"
                  onClick={() => setEventMenu((open) => !open)}
                  aria-label="Ещё"
                >
                  <Ellipsis size={20} />
                </button>
              </span>
            </div>

            {eventMenu && (
              <div className="ep-menu">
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
                    <>
                      <button
                        disabled={coverBusy}
                        onClick={() => {
                          setEventMenu(false);
                          coverTargetRef.current = { kind: 'event', id: detailEvent.id };
                          coverEditRef.current?.click();
                        }}
                      >
                        <ImagePlus size={15} />
                        {detailEvent.coverUrl ? 'Сменить обложку' : 'Добавить обложку'}
                      </button>

                      {detailEvent.coverUrl && (
                        <button
                          disabled={coverBusy}
                          onClick={() => {
                            setEventMenu(false);
                            void applyCover('event', detailEvent.id, null);
                          }}
                        >
                          <X size={15} />
                          Убрать обложку
                        </button>
                      )}
                    </>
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
              </div>
            )}

            <DateBadge date={detailEvent.date} />
          </div>

          <div className="ep-body">
            <div className="eyebrow">
              {detailEvent.category}
              <KindBadge kind={detailEvent.kind} />
            </div>

            <h1>{detailEvent.title}</h1>

            <div className="ep-facts">
              <span>
                <MapPin size={16} />
                {detailEvent.place}
              </span>

              <span>
                <Clock3 size={16} />
                {displayDate(detailEvent.date)} · {detailEvent.time}
              </span>
            </div>

            <div className="ep-people">
              <AvatarStack count={detailEvent.participantCount} />
              <span>{detailEvent.people}</span>
            </div>

            <p className="ep-desc">{detailEvent.description}</p>

            {detailEvent.kind === 'drop' && detailEvent.joined && detailEvent.myTicket && (
              <div className="ticket">
                <Ticket size={18} />
                <span>
                  <small>Твой билет</small>
                  <b>{ticketLabel(detailEvent.myTicket, detailEvent.capacity)}</b>
                </span>
              </div>
            )}

            <div className="ep-tabs" role="tablist">
              <button
                role="tab"
                aria-selected={eventTab === 'about'}
                className={eventTab === 'about' ? 'on' : ''}
                onClick={() => setEventTab('about')}
              >
                О событии
              </button>

              <button
                role="tab"
                aria-selected={eventTab === 'members'}
                className={eventTab === 'members' ? 'on' : ''}
                onClick={() => setEventTab('members')}
              >
                Участники
              </button>
            </div>

            {eventTab === 'about' ? (
              <div className="ep-panel">
                <div className="ep-row">
                  <CalendarDays size={16} />
                  <span>
                    {displayDate(detailEvent.date)}, {detailEvent.time}
                  </span>
                </div>

                <div className="ep-row">
                  <MapPin size={16} />
                  <span>{detailEvent.place}</span>
                </div>

                {detailEvent.city && (
                  <div className="ep-row">
                    <Compass size={16} />
                    <span>{detailEvent.city}</span>
                  </div>
                )}
              </div>
            ) : (
              <div className="ep-panel">
                <div className="fill-bar">
                  <i
                    style={{
                      width: `${Math.min(
                        100,
                        Math.round(
                          (detailEvent.participantCount /
                            Math.max(1, detailEvent.capacity)) *
                            100
                        )
                      )}%`,
                    }}
                  />
                </div>

                <p className="muted">
                  {detailEvent.joined
                    ? 'Полный список участников — в группе события.'
                    : 'Список участников откроется после вступления в событие.'}
                </p>
              </div>
            )}

            {(!detailEvent.joined || !detailEvent.id.startsWith('demo-')) && (
              <div className="ep-sticky">
                <div className="ep-sticky-info">
                  <b>
                    {detailEvent.participantCount} из {detailEvent.capacity}
                  </b>
                  <small>
                    {detailEvent.joined ? 'ты в списке' : 'участников'}
                  </small>
                </div>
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
                      Открыть группу
                    </button>
                  )}
              </div>
            )}
          </div>
        </div>
      )}

      {detail?.type === 'club' && (
        <div
          className="detail-backdrop"
          onClick={() => setDetail(null)}
        >
          <section
            className="detail-sheet"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="detail-handle" />

            <button
              className="detail-close"
              onClick={() => setDetail(null)}
              aria-label="Закрыть"
            >
              <X size={20} />
            </button>


            {detail.type === 'club' && detailClub && (
              <div className="detail-content club-detail">
                {detailClub.coverUrl ? (
                  <div className="club-cover">
                    <CoverArt url={detailClub.coverUrl} category={detailClub.category || ''} />
                  </div>
                ) : (
                  <div className={`community-symbol big ${detailClub.icon}`}>
                    <ClubIcon id={detailClub.icon} size={28} />
                  </div>
                )}

                <div className="eyebrow">
                  КЛУБ GO
                </div>

                <h1>{detailClub.title}</h1>

                <div className="muted">
                  {Number(clubCounts[detailClub.id] || 0)} участников
                </div>

                <p>{detailClub.description}</p>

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

                        <ChevronRight size={17} />
                      </button>
                    ))}
                  </div>
                ) : (
                  <p className="muted">
                    Пока нет событий. Создай первое для этого клуба.
                  </p>
                )}

                <button
                  className="primary full"
                  onClick={() => void toggleClub(detailClub.id)}
                >
                  {clubJoined.includes(detailClub.id)
                    ? 'Покинуть клуб'
                    : 'Вступить в клуб'}
                </button>

                <button
                  className="ig-btn"
                  onClick={() => void share('club', detailClub.id, `Клуб «${detailClub.title}» в GO`)}
                >
                  <Share2 size={16} />
                  Поделиться клубом
                </button>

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
            )}
          </section>
        </div>
      )}

      {detail?.type === 'person' && detailPerson && (
        <div
          className="fs-screen person-screen"
          role="dialog"
          aria-modal="true"
          data-ptheme={detailPerson.prime?.theme}
        >
          <button
            className="fs-back"
            onClick={() => setDetail(null)}
            aria-label="Назад"
          >
            <ChevronLeft size={22} />
          </button>

          <div className="fs-inner">
            <div className="fs-hero">
              <div className="fs-gallery">
                <div className={`fs-slide ${detailPerson.color}`}>
                  {detailPerson.photoUrl ? (
                    <img
                      src={detailPerson.photoUrl}
                      alt={detailPerson.name}
                    />
                  ) : (
                    <div className="person-avatar large">
                      {detailPerson.initials}
                    </div>
                  )}
                </div>

                {personPosts.uid === detailPerson.uid &&
                  personPosts.posts.map((post) => (
                    <div
                      className={`fs-slide ${detailPerson.color}`}
                      key={post.id}
                    >
                      <img
                        src={post.photoUrl}
                        alt={post.caption || 'Публикация'}
                        loading="lazy"
                      />
                    </div>
                  ))}
              </div>

              <div className="fs-fade" />
            </div>

            <div className="fs-card">
              {detailPerson.prime?.banner && (
                <div className="prime-banner-slot">
                  <ProfileBanner
                    banner={detailPerson.prime.banner}
                    decor={detailPerson.prime.decor}
                  />
                </div>
              )}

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

                {detailMatch && detailMatch.percent > 0 && (
                  <span className="fs-chip">
                    <Sparkles size={12} />
                    {detailMatch.percent}% совпадение
                  </span>
                )}

                {detailPerson.username && (
                  <span className="fs-chip">
                    <Send size={12} />
                    @{detailPerson.username}
                  </span>
                )}
              </div>

              <div className="fs-block">
                <h3>О себе</h3>
                <p>{detailPerson.bio}</p>
              </div>

              {detailPerson.interests.length > 0 && (
                <div className="fs-block">
                  <h3>Интересы</h3>

                  <div className="tags">
                    {detailPerson.interests.map((tag) => (
                      <span
                        key={tag}
                        className={
                          detailMatch?.shared.some(
                            (shared) => sameInterest(shared, tag)
                          )
                            ? 'tag-shared'
                            : ''
                        }
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {personPosts.uid === detailPerson.uid &&
                personPosts.posts.length > 0 && (
                  <div className="fs-block">
                    <h3>Публикации</h3>

                    <div className="ig-grid">
                      {personPosts.posts.map((post) => (
                        <div className="ig-tile" key={post.id}>
                          <img
                            src={post.photoUrl}
                            alt={post.caption || 'Публикация'}
                            loading="lazy"
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                )}
            </div>
          </div>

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
                className={`ghost${savedUids.includes(detailPerson.uid) ? ' bookmark-on' : ''}`}
                onClick={() => void toggleSaved(detailPerson.uid)}
                aria-label={
                  savedUids.includes(detailPerson.uid)
                    ? 'Убрать из сохранённых'
                    : 'Сохранить анкету'
                }
                aria-pressed={savedUids.includes(detailPerson.uid)}
              >
                <Bookmark
                  size={18}
                  fill={savedUids.includes(detailPerson.uid) ? 'currentColor' : 'none'}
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
        <div
          className="detail-backdrop"
          onClick={() => setEventsOpen(false)}
        >
          <section
            className="detail-sheet"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="detail-handle" />

            <button
              className="detail-close"
              onClick={() => setEventsOpen(false)}
              aria-label="Закрыть"
            >
              <X size={20} />
            </button>

            <div className="detail-content">
              <div className="eyebrow">
                ВСЕ СОБЫТИЯ
              </div>

              <h1>Ближайшие встречи</h1>

              <div className="chip-row">
                {([
                  ['all', 'Все'],
                  ['near', 'Рядом'],
                  ['you', 'Для тебя'],
                  ['today', 'Сегодня'],
                  ['week', '7 дней'],
                ] as const).map(([id, label]) => (
                  <button
                    key={id}
                    className={`chip ${eventFilter === id ? 'on' : ''}`}
                    onClick={() => setEventFilter(id)}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {filteredEvents.length > 0 ? (
                <div className="people-preview">
                  {filteredEvents.map((event) => (
                    <button
                      className="mini-person"
                      key={event.id}
                      onClick={() => {
                        setEventsOpen(false);
                        openEvent(event.id);
                      }}
                    >
                      <span className={`mini-avatar event-${event.color}`}>
                        <CalendarDays size={18} />
                      </span>

                      <span>
                        <b>
                          {event.title}
                          {event.forYou ? ' ★' : ''}
                        </b>

                        <small>
                          {displayDate(event.date)} · {event.time} · {event.place} · {event.participantCount}/{event.capacity}
                        </small>
                      </span>

                      <ChevronRight size={17} />
                    </button>
                  ))}
                </div>
              ) : (
                <p className="muted">
                  Ничего не найдено. Попробуй другой фильтр или создай своё событие.
                </p>
              )}

              <button
                className="primary full"
                onClick={() => {
                  setEventsOpen(false);
                  startCreate();
                }}
              >
                Создать событие
              </button>
            </div>
          </section>
        </div>
      )}

      {viewPost && (
        <div
          className="detail-backdrop"
          onClick={() => setViewPost(null)}
        >
          <section
            className="ig-viewer"
            onClick={(event) => event.stopPropagation()}
          >
            <button
              className="detail-close"
              onClick={() => setViewPost(null)}
              aria-label="Закрыть"
            >
              <X size={20} />
            </button>

            <img
              src={viewPost.photoUrl}
              alt={viewPost.caption || ''}
            />

            <div className="ig-viewer-bar">
              <span>
                {viewPost.createdAt
                  ? new Date(viewPost.createdAt).toLocaleDateString(
                      'ru-RU',
                      {
                        day: 'numeric',
                        month: 'long',
                      }
                    )
                  : ''}
              </span>

              <button onClick={() => void deletePost(viewPost)}>
                <Trash2 size={17} />
                Удалить
              </button>
            </div>
          </section>
        </div>
      )}

      {settingsOpen && profile && (
        <div className="detail-backdrop settings-backdrop" onClick={() => setSettingsOpen(false)}>
          <section
            className="detail-sheet settings-sheet"
            role="dialog"
            aria-label="Настройки"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="detail-handle" />

            <button
              className="detail-close"
              onClick={() => setSettingsOpen(false)}
              aria-label="Закрыть"
            >
              <X size={20} />
            </button>

            <div className="detail-content">
              <h1>Настройки</h1>

              <div className="settings-list">
                <button
                  onClick={() => {
                    setSettingsOpen(false);
                    setProfileEditing(true);
                  }}
                >
                  <span className="settings-icon"><Pencil size={17} /></span>
                  <b>Изменить анкету</b>
                  <ChevronRight size={16} />
                </button>

                <button
                  onClick={() => {
                    setSettingsOpen(false);
                    openSaved();
                  }}
                >
                  <span className="settings-icon"><Bookmark size={17} /></span>
                  <b>Сохранённые</b>
                  <ChevronRight size={16} />
                </button>

                <button
                  onClick={() => {
                    setSettingsOpen(false);
                    setPrimeScreen('studio');
                  }}
                >
                  <span className="settings-icon"><Palette size={17} /></span>
                  <b>Оформление</b>
                  <ChevronRight size={16} />
                </button>

                <button
                  onClick={() => {
                    setSettingsOpen(false);
                    setPrimeScreen('insights');
                  }}
                >
                  <span className="settings-icon"><TrendingUp size={17} /></span>
                  <b>Статистика</b>
                  <ChevronRight size={16} />
                </button>

                <button
                  className="push-toggle"
                  onClick={() => void togglePush()}
                  aria-pressed={profile.pushEnabled !== false}
                >
                  <span className="settings-icon"><Bell size={17} /></span>
                  <b>Пуши в Telegram</b>
                  <span className={`switch${profile.pushEnabled === false ? '' : ' on'}`} aria-hidden="true">
                    <i />
                  </span>
                </button>
              </div>
            </div>
          </section>
        </div>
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
        <Suspense fallback={<div className="fs-screen prime-page" />}>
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
        <Suspense fallback={<div className="fs-screen prime-page" />}>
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
        <Suspense fallback={<div className="fs-screen prime-page" />}>
          <PrimeInsights
            onClose={() => setPrimeScreen('')}
            onOpenPrime={() => setPrimeScreen('page')}
            onNotice={setNotice}
            onChanged={() => void refreshData()}
          />
        </Suspense>
      )}

      {notificationsOpen && (
        <div
          className="detail-backdrop"
          onClick={() => setNotificationsOpen(false)}
        >
          <section
            className="detail-sheet"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="detail-handle" />

            <button
              className="detail-close"
              onClick={() => setNotificationsOpen(false)}
              aria-label="Закрыть"
            >
              <X size={20} />
            </button>

            <div className="detail-content">
              <div className="eyebrow">
                ВСЁ ВАЖНОЕ В ОДНОМ МЕСТЕ
              </div>

              <h1>Уведомления</h1>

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
                <p className="muted">
                  Пока уведомлений нет. Когда появится взаимное совпадение
                  или важное событие, оно отобразится здесь.
                </p>
              )}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}