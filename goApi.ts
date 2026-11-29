import { getApp } from 'firebase/app';
import { getFunctions, httpsCallable } from 'firebase/functions';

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
  id: string;
  photoUrl: string;
  caption: string;
  createdAt: number | null;
};

export type EventKind = 'meetup' | 'gather' | 'drop';

export type ApiEvent = {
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
};

export type ApiGroupMessage = {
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
  event: ApiGroupEvent;
  role: GroupRole;
  members: ApiGroupMember[];
  messages: ApiGroupMessage[];
  hasMore: boolean;
  latestSeq: number;
};

export type ApiMessagesPage = {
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
  call<Record<string, never>, GoData>('goGetData')({});

export const goGetLiveUpdates = () =>
  call<Record<string, never>, GoLiveData>('goGetLiveUpdates')({});

export const goCreateClub = call<
  {
    title: string;
    description: string;
    category: string;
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
    targetUid: string;
  },
  {
    success: boolean;
  }
>('goReport');

export const goCreateEvent = call<
  {
    title: string;
    description: string;
    category: string;
    date: string;
    time: string;
    place: string;
    capacity?: number;
    lat?: number;
    lng?: number;
    kind?: EventKind;
    dropAt?: number;
  },
  {
    success: boolean;
    eventId: string;
    kind?: EventKind;
  }
>('goCreateEvent');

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
  call<Record<string, never>, GoPulse>('goGetPulse')({});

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
    afterSeq?: number;
    beforeSeq?: number;
    limit?: number;
  },
  ApiMessagesPage
>('goGetGlobalMessages');

export const goSendGlobalMessage = call<
  {
    text: string;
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
