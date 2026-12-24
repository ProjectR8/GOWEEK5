import {readStartParam,type DeepLink} from './shareLinks';
import { getApp } from 'firebase/app';
import { getFunctions, httpsCallable } from 'firebase/functions';

// GO-PRIME: вид оформления профиля, который считает сервер.
export type PrimeBanner = {
  type: 'preset' | 'custom';
  preset: string;
  url: string;
};

export type PrimeView = {
  active: boolean;
  founderNo: number;
  theme: string;
  frame: string;
  decor: string;
  banner: PrimeBanner | null;
  spotlight: boolean;
};

export type ApiProfile = {
  uid: string;
  name: string;
  age: number;
  city: string;
  bio: string;
  interests: string[];
  photoUrl?: string;
  username?: string;
  showUsername?: boolean;
  tgSync?: boolean;
  pushEnabled?: boolean;
  ratingAvg?: number;
  ratingCount?: number;
  popularity?: number;
  swipesTotal?: number;
  prime?: PrimeView;
  primeFilters?: PrimeFilters | null;
  walking?: boolean;
  fresh?: boolean;
};

export type ApiLiked = ApiProfile & {
  mutual: boolean;
};

export type ApiMatch = {
  id: string;
  memberUids: string[];
  profile?: ApiProfile | null;
};

export type ApiClub = {
  id: string;
  title: string;
  description: string;
  category: string;
  icon: string;
  memberCount: number;
  joined: boolean;
  ownerUid: string;
  isBuiltin?: boolean;
  // Своя обложка сообщества (ссылка Firebase Storage); у встроенных клубов её нет.
  coverUrl?: string;
};

export type ApiNotification = {
  id: string;
  type: string;
  title: string;
  text: string;
  read: boolean;
  createdAt: number | null;
};

export type ApiPhotoPost = {
  liked?:boolean;
  likeCount?:number;
  id: string;
  photoUrl: string;
  caption: string;
  createdAt: number | null;
};

export type EventKind = 'meetup' | 'gather' | 'drop';

export type CoverFrame = { zoom:number; x:number; y:number };
export type ApiEvent = {
  frame?: CoverFrame | null;
  id: string;
  title: string;
  description: string;
  category: string;
  date: string;
  time: string;
  place: string;
  city?: string;
  createdBy: string;
  participantCount: number;
  capacity: number;
  // Точка на карте; у старых событий её нет.
  lat?: number | null;
  lng?: number | null;
  // Своя обложка события; без неё рисуется картинка по категории.
  coverUrl?: string;
  // GO-СБОР / GO-ДРОП: у старых событий kind = 'meetup'.
  kind?: EventKind;
  dropAt?: number | null;
  myTicket?: number | null;
  joined: boolean;
  status: string;
};

export type GroupRole = 'organizer' | 'member';

export type ApiGroupMember = {
  uid: string;
  name: string;
  photoUrl: string;
  role: GroupRole;
  joinedAt: number | null;
  attended?: boolean;
  prime?: { active: boolean; founderNo: number; frame: string };
};

export type ApiGroupMessage = {
  replyTo?: number;
  deleted?: boolean;
  edited?: boolean;
  revision?: number;
  id: string;
  seq: number;
  uid: string;
  name: string;
  photoUrl: string;
  text: string;
  createdAt: number | null;
  clientId: string;
  role: GroupRole;
};

export type ApiGroupEvent = Omit<ApiEvent, 'joined'>;

export type ApiEventGroup = {
  revision?: number;
  pinnedSeq?: number;
  event: ApiGroupEvent;
  role: GroupRole;
  members: ApiGroupMember[];
  messages: ApiGroupMessage[];
  hasMore: boolean;
  latestSeq: number;
};

export type ApiMessagesPage = {
  changes?: ApiGroupMessage[];
  moreChanges?: boolean;
  revision?: number;
  pinnedSeq?: number;
  messages: ApiGroupMessage[];
  hasMore: boolean;
  latestSeq: number;
  participantCount: number;
};

export type GoPulse = {
  events: ApiEvent[];
  notifications: ApiNotification[];
  matchCount: number;
};

export type GoData = {
  moderationRole?:'owner'|'moderator'|null;
  profile: ApiProfile | null;
  people: ApiProfile[];
  swipedUids: string[];
  liked: ApiLiked[];
  likedMeCount: number;
  events: ApiEvent[];
  matches: ApiMatch[];
  notifications: ApiNotification[];
  photoPosts: ApiPhotoPost[];
  clubMemberships: string[];
  clubCounts: Record<string, number>;
  clubs: ApiClub[];
  totalUsers: number;
};

export type GoLiveData = {
  people: ApiProfile[];
  swipedUids: string[];
  matches: ApiMatch[];
  events: ApiEvent[];
  notifications: ApiNotification[];
  clubMemberships: string[];
  clubCounts: Record<string, number>;
  clubs: ApiClub[];
  totalUsers: number;
};

const call = <I, O>(name: string) => (data: I) =>
  httpsCallable<I, O>(
    getFunctions(getApp(), 'europe-west1'),
    name
  )(data).then((result) => result.data);

export const goGetData = () =>
  call<{link:DeepLink}, GoData>('goGetData')({link:readStartParam()});

export const goGetLiveUpdates = () =>
  call<{link:DeepLink}, GoLiveData>('goGetLiveUpdates')({link:readStartParam()});

export const goCreateClub = call<
  {
    title: string;
    description: string;
    category: string;
    coverUrl?: string;
  },
  {
    success: boolean;
    club: ApiClub;
  }
>('goCreateClub');

export const goSaveProfile = call<
  {
    name: string;
    age: number;
    city: string;
    bio: string;
    interests: string[];
    useTelegram?: boolean;
    showUsername?: boolean;
    photoUrl?: string;
  },
  {
    success: boolean;
  }
>('goSaveProfile');

export const goSetPhotoLike = call<{targetUid:string;postId:string;liked:boolean},
  {liked:boolean;likeCount:number}>('goSetPhotoLike');

export const goCreatePhotoPost = call<
  {
    photoUrl: string;
    caption?: string;
  },
  {
    success: boolean;
    postId: string;
  }
>('goCreatePhotoPost');

export const goDeletePhotoPost = call<
  {
    postId: string;
  },
  {
    success: boolean;
  }
>('goDeletePhotoPost');

export const goDeleteProfile = () =>
  call<Record<string, never>, { success: boolean }>(
    'goDeleteProfile'
  )({});

export const goSwipe = call<
  {
    targetUid: string;
    direction: 'left' | 'right';
  },
  {
    success: boolean;
    matched: boolean;
  }
>('goSwipe');

export const goUnlike = call<
  {
    targetUid: string;
  },
  {
    success: boolean;
  }
>('goUnlike');

export const goRate = call<
  {
    targetUid: string;
    stars: number;
  },
  {
    ratingAvg: number;
    ratingCount: number;
  }
>('goRate');

export const goReport = call<
  {
    reason?:string;
    targetUid: string;
  },
  {
    success: boolean;
  }
>('goReport');

// Сменить обложку своего события или сообщества; пустая ссылка убирает обложку.
export const goSetCover = call<
  {
    kind: 'event' | 'club';
    id: string;
    coverUrl: string;
  },
  {
    success: boolean;
    coverUrl: string;
  }
>('goSetCover');

export const goCreateEvent = call<
  {
    frame?: CoverFrame;
    title: string;
    description: string;
    category: string;
    date: string;
    time: string;
    place: string;
    capacity?: number;
    lat?: number;
    lng?: number;
    coverUrl?: string;
    kind?: EventKind;
    dropAt?: number;
  },
  {
    success: boolean;
    eventId: string;
    kind?: EventKind;
  }
>('goCreateEvent');

export type EventChanges = Pick<ApiEvent,'title'|'description'|'category'|'date'|'time'|'place'|'capacity'>;
export const goUpdateEvent = call<EventChanges & {
  eventId:string; previousCover:string; coverUrl?:string; frame:CoverFrame;
},{success:boolean}>('goUpdateEvent');

export const goJoinEvent = call<
  {
    eventId: string;
  },
  {
    success: boolean;
    joined: boolean;
    participantCount: number;
    ticket?: number | null;
  }
>('goJoinEvent');

export const goLeaveEvent = call<
  {
    eventId: string;
  },
  {
    success: boolean;
    left: boolean;
    participantCount: number;
  }
>('goLeaveEvent');

export const goDeleteEvent = call<
  {
    eventId: string;
  },
  {
    success: boolean;
  }
>('goDeleteEvent');

export const goCheckInEvent = call<
  {
    eventId: string;
    uids: string[];
  },
  {
    success: boolean;
    attended: string[];
    stamped: string[];
    hostStamped: boolean;
  }
>('goCheckInEvent');

export const goToggleClub = call<
  {
    clubId: string;
  },
  {
    joined: boolean;
    count: number;
  }
>('goToggleClub');

export const goMarkNotificationsRead = call<
  {
    notificationIds: string[];
  },
  {
    success: boolean;
    updated: number;
  }
>('goMarkNotificationsRead');

export const goGetPosts = call<
  {
    targetUid: string;
  },
  {
    posts: ApiPhotoPost[];
  }
>('goGetPosts');
// ---------- Группы событий ----------

export const goGetPulse = () =>
  call<{link:DeepLink}, GoPulse>('goGetPulse')({link:readStartParam()});

export const goGetEventGroup = call<
  {
    eventId: string;
    limit?: number;
  },
  ApiEventGroup
>('goGetEventGroup');

export const goGetEventMembers = call<
  {
    eventId: string;
  },
  {
    event: ApiGroupEvent;
    role: GroupRole;
    members: ApiGroupMember[];
  }
>('goGetEventMembers');

export const goGetEventMessages = call<
  {
    eventId: string;
    revision?: number;
    afterSeq?: number;
    beforeSeq?: number;
    limit?: number;
  },
  ApiMessagesPage
>('goGetEventMessages');

export const goSendEventMessage = call<
  {
    eventId: string;
    text: string;
    replyTo?: number;
    clientId: string;
  },
  {
    success: boolean;
    message: ApiGroupMessage;
  }
>('goSendEventMessage');

// Код ошибки callable-функции (permission-denied, not-found ...).
export const errorCode = (error: unknown) =>
  error && typeof error === 'object' && 'code' in error
    ? String((error as { code?: unknown }).code || '').replace(/^functions\//, '')
    : '';

// ---------- Общий чат ----------

export type ApiGlobalChat = {
  revision?: number;
  pinnedSeq?: number;
  messages: ApiGroupMessage[];
  hasMore: boolean;
  latestSeq: number;
};

export const goGetGlobalChat = call<
  {
    limit?: number;
  },
  ApiGlobalChat
>('goGetGlobalChat');

export const goGetGlobalMessages = call<
  {
    revision?: number;
    afterSeq?: number;
    beforeSeq?: number;
    limit?: number;
  },
  ApiMessagesPage
>('goGetGlobalMessages');

export const goSendGlobalMessage = call<
  {
    text: string;
    replyTo?: number;
    clientId: string;
  },
  {
    success: boolean;
    message: ApiGroupMessage;
  }
>('goSendGlobalMessage');

// ---------- Публичный профиль любого участника ----------

export const goGetUserProfile = call<
  {
    targetUid: string;
  },
  {
    profile: ApiProfile;
    matched: boolean;
    posts: ApiPhotoPost[];
    passport?: ApiPassportSummary;
  }
>('goGetUserProfile');

// ---------- GO-ПАСПОРТ ----------

export type ApiPassportSummary = {
  level: number;
  levelName: string;
  stampCount: number;
};

export type ApiStamp = {
  id: string;
  eventId: string;
  title: string;
  kind: EventKind;
  category: string;
  date: string;
  role: 'host' | 'guest';
  createdAt: number | null;
};

export type ApiAchievement = {
  id: string;
  title: string;
  text: string;
  progress: number;
  target: number;
  earned: boolean;
};

export type ApiPassport = {
  stamps: ApiStamp[];
  xp: number;
  stampCount: number;
  level: number;
  levelName: string;
  levelFromXp: number;
  nextLevelXp: number | null;
  achievements: ApiAchievement[];
};

export const goGetPassport = () =>
  call<Record<string, never>, ApiPassport>('goGetPassport')({});

// ---------- Хочу гулять ----------

export type ApiWalker = {
  uid: string;
  name: string;
  age: number;
  city: string;
  photoUrl: string;
  note: string;
  until: number;
  matched: boolean;
  username: string;
};

export type ApiWalkState = {
  me: { on: boolean; walkUntil: number; note: string };
  walkers: ApiWalker[];
};

export const goSetWalk = call<
  { on: boolean; hours?: number; note?: string },
  { success: boolean; on: boolean; walkUntil: number }
>('goSetWalk');

export const goGetWalkers = () =>
  call<Record<string, never>, ApiWalkState>('goGetWalkers')({});

export const goRespondWalk = call<
  { targetUid: string },
  { success: boolean; matched: boolean; created: boolean }
>('goRespondWalk');

export const goSetPush = call<
  { enabled: boolean },
  { success: boolean; enabled: boolean }
>('goSetPush');


// ---------- GO-PRIME ----------

export type PrimeLimits = {
  photos: number | null;
  savedProfiles: number | null;
  themes: number | null;
  customBanner: boolean;
  advancedFilters: boolean;
  insights: boolean;
  spotlightPerWeek: number;
};

export type PrimePlan = {
  id: string;
  days: number;
  stars: number;
  title: string;
};

export type PrimeCollection = {
  id: string;
  title: string;
  access: 'free' | 'prime' | 'founder';
  themes: string[];
  frames: string[];
  banners: string[];
  decor: string[];
};

export type PrimeStyleSelection = {
  theme: string;
  frame: string;
  decor: string;
  bannerType: 'none' | 'preset' | 'custom';
  bannerPreset: string;
  bannerUrl: string;
};

export type PrimeFilters = {
  interests: string[];
  mode: 'any' | 'all';
  minMatch: number;
  walking: boolean;
  fresh: boolean;
  hasPhoto: boolean;
};

export type ApiSpotlightInfo = {
  perWeek: number;
  used: number;
  activeUntil: number;
  nextAvailableAt: number;
  durationMinutes: number;
};

export type ApiPrimeState = {
  nowMs: number;
  tier: 'free' | 'prime';
  subscription: {
    status: 'none' | 'active' | 'expired' | 'cancelled';
    plan: string;
    source: string;
    startedAtMs: number;
    endsAtMs: number;
    daysLeft: number;
  };
  limits: PrimeLimits;
  allLimits: { free: PrimeLimits; prime: PrimeLimits };
  plans: PrimePlan[];
  paymentsEnabled: boolean;
  usage: { photos: number; saved: number; spotlight: ApiSpotlightInfo };
  founder: {
    number: number;
    max: number;
    taken: number;
    spotsLeft: number;
    freeDays: number;
    claimable: boolean;
  };
  style: PrimeStyleSelection;
  filters: PrimeFilters | null;
  collections: PrimeCollection[];
  view: PrimeView;
};

export type ApiInsightsRow = {
  day: string;
  impressions: number;
  opens: number;
  likes: number;
  matches: number;
};

export type ApiInsights = {
  days: 7 | 30;
  series: ApiInsightsRow[];
  totals: Omit<ApiInsightsRow, 'day'>;
  previousTotals: Omit<ApiInsightsRow, 'day'>;
  note: string;
};

export type ApiPollOption = { id: string; text: string; votes: number | null };

export type ApiPoll = {
  id: string;
  title: string;
  description: string;
  options: ApiPollOption[];
  voted: string;
  endsAtMs: number;
};

export const goGetPrimeState = () =>
  call<Record<string, never>, ApiPrimeState>('goGetPrimeState')({});

export const goClaimFounder = () =>
  call<
    Record<string, never>,
    {
      success: boolean;
      granted: boolean;
      already?: boolean;
      reason?: string;
      number?: number;
      max: number;
    }
  >('goClaimFounder')({});

export const goSetPrimeStyle = call<
  {
    theme?: string;
    frame?: string;
    decor?: string;
    bannerType?: 'none' | 'preset';
    bannerPreset?: string;
  },
  { success: boolean; view: PrimeView }
>('goSetPrimeStyle');

export const goSetBanner = call<
  { url: string },
  { success: boolean; view: PrimeView }
>('goSetBanner');

export const goSavePrimeFilters = call<
  PrimeFilters,
  { success: boolean; filters: PrimeFilters }
>('goSavePrimeFilters');

export const goActivateSpotlight = () =>
  call<Record<string, never>, { success: boolean; untilMs: number }>(
    'goActivateSpotlight'
  )({});

export const goTrackImpressions = call<
  { uids: string[] },
  { success: boolean; counted: number }
>('goTrackImpressions');

export const goGetInsights = call<{ days: 7 | 30 }, ApiInsights>(
  'goGetInsights'
);

export const goToggleSaved = call<
  { targetUid: string },
  { success: boolean; saved: boolean; count: number; limit: number | null }
>('goToggleSaved');

export const goGetSaved = () =>
  call<
    Record<string, never>,
    { people: ApiProfile[]; uids: string[]; limit: number | null }
  >('goGetSaved')({});

export const goGetPolls = () =>
  call<Record<string, never>, { founder: boolean; polls: ApiPoll[] }>(
    'goGetPolls'
  )({});

export const goVotePoll = call<
  { pollId: string; optionId: string },
  { success: boolean }
>('goVotePoll');

export const goCreatePrimeInvoice = call<
  { plan: string },
  { success: boolean; link: string }
>('goCreatePrimeInvoice');

// Подробности ошибки callable-функции (например, reason: 'prime_required').
export const errorReason = (error: unknown) => {
  const details =
    error && typeof error === 'object' && 'details' in error
      ? (error as { details?: unknown }).details
      : null;

  return details && typeof details === 'object' && 'reason' in details
    ? String((details as { reason?: unknown }).reason || '')
    : '';
};

export type MessageAction = 'edit'|'delete'|'pin'|'unpin';
type Mutation = { seq:number; action:MessageAction; text?:string; expectedRevision?:number };
type MutationResult = { message?:ApiGroupMessage; pinnedSeq:number };
export const goMutateEventMessage = call<Mutation & {eventId:string}, MutationResult>('goMutateEventMessage');
export const goMutateGlobalMessage = call<Mutation, MutationResult>('goMutateGlobalMessage');

export type ReportTarget={kind:'events'|'clubs'|'photos'|'messages';id:string;parent?:string;seq?:number};
export const goReportContent=call<ReportTarget & {reason:string},{success:boolean}>('goReportContent');
export type ModRow={
  id:string;version:string;uid:string;at:number|null;title:string;body:string;
  hidden?:boolean;fixed?:boolean;photo?:string;role?:string;muted?:boolean;blocked?:boolean;
  closed?:boolean;kind?:string;target?:string;parent?:string;subject?:string;
};
export const goModerate=call<{
  op:'stats'|'list'|'change';tab?:string;parent?:string;cursor?:string;focus?:string;
  id?:string;version?:string;action?:string;reason?:string;
},{level?:GoData['moderationRole'];stats?:Record<string,number>;rows?:ModRow[];next?:string|null;success?:boolean}>('goModerate');
