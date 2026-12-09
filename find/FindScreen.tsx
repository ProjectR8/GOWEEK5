import { useCallback, useEffect, useRef, useState, type MutableRefObject, type ReactNode } from 'react';
import {
  CalendarDays, Check, ChevronLeft, ImagePlus, MapPin, PackageCheck, PackageSearch,
  Search, Send, Trash2, X,
} from 'lucide-react';
import {
  FIND_CATEGORIES, dropFindPhoto, findClose, findCreate, findDelete, findGet, findList,
  findReport, formatFindDate, preparePhoto, todayIso, uploadFindPhoto,
  type FindKind, type FindPost,
} from './findApi';
import LogoMark from '../LogoMark';
import './find.css';

/**
 * GO FIND — поиск потерянных и найденных вещей.
 * Самостоятельный экран: свои данные, свои функции, свои стили (find.css).
 * Слои (форма, страница объявления, подтверждение) — соседние .fs-screen,
 * поэтому общая система жестов GOWEEK закрывает их свайпом без доработок.
 */

type Props = {
  profile: { uid: string; name: string; city: string };
  onClose: () => void;
  onNotice: (message: string, tone?: 'error') => void;
  onOpenChat: (username: string) => void;
  /** Родитель вызывает это при «назад»: true — внутренний слой закрыт, false — закрывать весь GO FIND. */
  backRef: MutableRefObject<(() => boolean) | null>;
};

type Tab = 'all' | 'lost' | 'found' | 'mine';

const TABS: Array<[Tab, string]> = [
  ['all', 'Все'],
  ['lost', 'Потеряно'],
  ['found', 'Найдено'],
  ['mine', 'Мои'],
];

const KIND_LABEL: Record<FindKind, string> = { lost: 'Потеряно', found: 'Найдено' };

function errorText(error: unknown, fallback: string) {
  const raw = (error as { message?: string } | null)?.message || '';

  return raw && !/^internal$/i.test(raw) ? raw.replace(/^[a-z-]+\/[a-z-]+:?\s*/i, '') : fallback;
}

function useDebounced<T>(value: T, ms: number) {
  const [state, setState] = useState(value);

  useEffect(() => {
    const id = window.setTimeout(() => setState(value), ms);

    return () => window.clearTimeout(id);
  }, [value, ms]);

  return state;
}

function Thumb({ post }: { post: FindPost }) {
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);

  return (
    <div className={`find-thumb ${post.kind}`}>
      <div className="find-thumb-art" aria-hidden="true">
        {post.kind === 'lost' ? <PackageSearch size={30} /> : <PackageCheck size={30} />}
      </div>

      {post.photoUrl && !failed && (
        <img
          src={post.photoUrl}
          alt=""
          loading="lazy"
          className={ready ? 'is-ready' : ''}
          onLoad={() => setReady(true)}
          onError={() => setFailed(true)}
        />
      )}

      <span className={`find-badge ${post.kind}`}>{KIND_LABEL[post.kind]}</span>

      {post.status !== 'open' && (
        <span className="find-closed-veil">{post.status === 'closed' ? 'Закрыто' : 'На проверке'}</span>
      )}
    </div>
  );
}

function PostCard({ post, onOpen }: { post: FindPost; onOpen: (post: FindPost) => void }) {
  return (
    <button type="button" className="find-card" onClick={() => onOpen(post)}>
      <Thumb post={post} />

      <div className="find-card-body">
        <b>{post.title}</b>

        <span className="find-card-meta">
          <MapPin size={12} />
          <span>{post.place}</span>
        </span>

        <span className="find-card-date">
          {formatFindDate(post.date)}
          {post.city ? ` · ${post.city}` : ''}
        </span>
      </div>
    </button>
  );
}

// ---------------------------------------------------------------------------
// Публикация
// ---------------------------------------------------------------------------

function Compose({
  initialKind,
  profile,
  onClose,
  onCreated,
  onNotice,
  busyRef,
}: {
  initialKind: FindKind;
  profile: Props['profile'];
  onClose: () => void;
  onCreated: () => void;
  onNotice: Props['onNotice'];
  busyRef: MutableRefObject<boolean>;
}) {
  const [kind, setKind] = useState<FindKind>(initialKind);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<string>('Другое');
  const [city, setCity] = useState(profile.city || '');
  const [place, setPlace] = useState('');
  const [date, setDate] = useState(todayIso());
  const [showContact, setShowContact] = useState(true);
  const [photo, setPhoto] = useState<Blob | null>(null);
  const [preview, setPreview] = useState('');
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    busyRef.current = busy;
    return () => {
      busyRef.current = false;
    };
  }, [busy, busyRef]);

  useEffect(() => {
    if (!photo) {
      setPreview('');
      return;
    }

    const url = URL.createObjectURL(photo);
    setPreview(url);

    return () => URL.revokeObjectURL(url);
  }, [photo]);

  const pick = async (file?: File) => {
    if (!file) return;

    try {
      setPhoto(await preparePhoto(file));
    } catch (error) {
      onNotice(errorText(error, 'Не удалось добавить фото'), 'error');
    }
  };

  const ready =
    title.trim().length >= 2 && place.trim().length >= 2 && city.trim().length >= 2 && Boolean(date);

  const submit = async () => {
    if (busy || !ready) return;

    setBusy(true);
    let photoUrl = '';

    try {
      if (photo) photoUrl = await uploadFindPhoto(profile.uid, photo);

      await findCreate({
        kind,
        title: title.trim(),
        description: description.trim(),
        category,
        city: city.trim(),
        place: place.trim(),
        date,
        photoUrl,
        showContact,
      });

      onNotice('Объявление опубликовано');
      onCreated();
    } catch (error) {
      if (photoUrl) void dropFindPhoto(photoUrl);
      onNotice(errorText(error, 'Не получилось опубликовать'), 'error');
      setBusy(false);
    }
  };

  return (
    <div className={`fs-screen find-screen find-compose ${kind}`} role="dialog" aria-modal="true">
      <div className="find-bar">
        <button type="button" className="find-icon-btn" onClick={onClose} disabled={busy} aria-label="Закрыть">
          <X size={20} />
        </button>

        <b>{kind === 'lost' ? 'Я потерял' : 'Я нашёл'}</b>

        <button type="button" className="find-publish" onClick={() => void submit()} disabled={!ready || busy}>
          {busy ? 'Публикуем…' : 'Опубликовать'}
        </button>
      </div>

      <div className="find-inner">
        <div className="find-kind" role="tablist" aria-label="Что случилось">
          {(['lost', 'found'] as FindKind[]).map((item) => (
            <button
              key={item}
              type="button"
              role="tab"
              aria-selected={kind === item}
              className={`${item}${kind === item ? ' is-on' : ''}`}
              onClick={() => setKind(item)}
              disabled={busy}
            >
              {item === 'lost' ? 'Потерял' : 'Нашёл'}
            </button>
          ))}
        </div>

        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          hidden
          onChange={(event) => {
            void pick(event.target.files?.[0]);
            event.target.value = '';
          }}
        />

        {preview ? (
          <div className="find-photo has-photo">
            <img src={preview} alt="Фото вещи" />

            <div className="find-photo-actions">
              <button type="button" onClick={() => fileRef.current?.click()} disabled={busy}>
                Заменить
              </button>
              <button type="button" onClick={() => setPhoto(null)} disabled={busy} aria-label="Убрать фото">
                <X size={16} />
              </button>
            </div>
          </div>
        ) : (
          <button type="button" className="find-photo" onClick={() => fileRef.current?.click()} disabled={busy}>
            <ImagePlus size={26} />
            <b>Добавить фото</b>
            <span>
              {kind === 'found' ? 'По фото владелец узнает свою вещь' : 'Так вещь проще узнать'}
            </span>
          </button>
        )}

        <label className="find-field">
          <span>Что за вещь</span>
          <input
            value={title}
            maxLength={70}
            placeholder={kind === 'lost' ? 'Например, чёрный рюкзак' : 'Например, ключи с брелоком'}
            onChange={(event) => setTitle(event.target.value)}
            disabled={busy}
          />
        </label>

        <div className="find-field">
          <span>Категория</span>
          <div className="find-cats">
            {FIND_CATEGORIES.map((item) => (
              <button
                key={item}
                type="button"
                className={category === item ? 'is-on' : ''}
                onClick={() => setCategory(item)}
                disabled={busy}
              >
                {item}
              </button>
            ))}
          </div>
        </div>

        <label className="find-field">
          <span>Описание</span>
          <textarea
            value={description}
            maxLength={600}
            rows={4}
            placeholder="Цвет, приметы, что внутри. Не пиши номера документов и карт"
            onChange={(event) => setDescription(event.target.value)}
            disabled={busy}
          />
        </label>

        <div className="find-row">
          <label className="find-field">
            <span>Город</span>
            <input
              value={city}
              maxLength={60}
              onChange={(event) => setCity(event.target.value)}
              disabled={busy}
            />
          </label>

          <label className="find-field">
            <span>Когда</span>
            <input
              type="date"
              value={date}
              max={todayIso()}
              onChange={(event) => setDate(event.target.value)}
              disabled={busy}
            />
          </label>
        </div>

        <label className="find-field">
          <span>Примерное место</span>
          <input
            value={place}
            maxLength={100}
            placeholder="Парк, школа, остановка, ТЦ…"
            onChange={(event) => setPlace(event.target.value)}
            disabled={busy}
          />
          <small>Не указывай точный домашний адрес.</small>
        </label>

        <button
          type="button"
          className="find-switch-row"
          onClick={() => setShowContact((value) => !value)}
          aria-pressed={showContact}
          disabled={busy}
        >
          <span>
            <b>Показывать мой Telegram</b>
            <small>Люди смогут написать тебе по объявлению. Выключишь — связаться не получится.</small>
          </span>
          <i className={`switch${showContact ? ' on' : ''}`}>
            <i />
          </i>
        </button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Страница объявления
// ---------------------------------------------------------------------------

function Detail({
  seed,
  onClose,
  onChanged,
  onNotice,
  onOpenChat,
  confirmRef,
}: {
  seed: FindPost;
  onClose: () => void;
  onChanged: () => void;
  onNotice: Props['onNotice'];
  onOpenChat: Props['onOpenChat'];
  confirmRef: MutableRefObject<(() => boolean) | null>;
}) {
  const [post, setPost] = useState<FindPost>(seed);
  const [contact, setContact] = useState('');
  const [loading, setLoading] = useState(true);
  const [missing, setMissing] = useState(false);
  const [dialog, setDialog] = useState<'close' | 'delete' | 'report' | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;

    findGet({ id: seed.id })
      .then((result) => {
        if (!alive) return;
        setPost(result.post);
        setContact(result.contact || '');
      })
      .catch(() => {
        if (alive) setMissing(true);
      })
      .finally(() => {
        if (alive) setLoading(false);
      });

    return () => {
      alive = false;
    };
  }, [seed.id]);

  // «Назад» сначала закрывает диалог.
  useEffect(() => {
    confirmRef.current = () => {
      if (busy) return true;
      if (dialog) {
        setDialog(null);
        return true;
      }
      return false;
    };

    return () => {
      confirmRef.current = null;
    };
  }, [dialog, busy, confirmRef]);

  const run = async (action: () => Promise<void>, done: string) => {
    if (busy) return;
    setBusy(true);

    try {
      await action();
      onNotice(done);
      onChanged();
      onClose();
    } catch (error) {
      onNotice(errorText(error, 'Не получилось. Попробуй ещё раз'), 'error');
      setBusy(false);
      setDialog(null);
    }
  };

  const isOpen = post.status === 'open';
  const resolvedLabel = post.kind === 'lost' ? 'Вещь нашлась' : 'Владелец найден';

  return (
    <>
      <div className={`fs-screen find-screen find-detail ${post.kind}`} role="dialog" aria-modal="true">
        <div className="find-hero">
          <Thumb post={post} />

          <button type="button" className="find-icon-btn find-hero-back" onClick={onClose} aria-label="Назад">
            <ChevronLeft size={22} />
          </button>
        </div>

        <div className="find-inner find-detail-body">
          <span className="find-cat">{post.category}</span>
          <h1>{post.title}</h1>

          {missing && (
            <p className="find-note">Объявление уже закрыто или удалено.</p>
          )}

          <ul className="find-facts">
            <li>
              <MapPin size={16} />
              <span>
                <small>Где</small>
                {post.place}
                {post.city ? `, ${post.city}` : ''}
              </span>
            </li>
            <li>
              <CalendarDays size={16} />
              <span>
                <small>{post.kind === 'lost' ? 'Когда потеряно' : 'Когда найдено'}</small>
                {formatFindDate(post.date)}
              </span>
            </li>
          </ul>

          {post.description && (
            <section className="find-about">
              <h2>Описание</h2>
              <p>{post.description}</p>
            </section>
          )}

          <div className="find-author">Опубликовал(а): {post.authorName || 'участник GO'}</div>

          {post.mine && !isOpen && (
            <p className="find-note">
              {post.status === 'closed' ? 'Объявление закрыто.' : 'Объявление на проверке после жалоб.'}
            </p>
          )}
        </div>

        <div className="find-actions">
          {post.mine ? (
            <>
              {isOpen && (
                <button type="button" className="primary" onClick={() => setDialog('close')} disabled={busy}>
                  <Check size={17} />
                  {resolvedLabel}
                </button>
              )}
              <button type="button" className="ghost danger" onClick={() => setDialog('delete')} disabled={busy}>
                <Trash2 size={16} />
                Удалить
              </button>
            </>
          ) : (
            <>
              {contact ? (
                <button type="button" className="primary" onClick={() => onOpenChat(contact)}>
                  <Send size={16} />
                  Написать автору
                </button>
              ) : (
                <div className="find-note find-note-inline">
                  {loading ? 'Загружаем…' : 'Автор не открыл Telegram для связи.'}
                </div>
              )}

              <button type="button" className="ghost" onClick={() => setDialog('report')} disabled={busy}>
                Пожаловаться
              </button>
            </>
          )}
        </div>
      </div>

      {dialog && (
        <div className="confirm-backdrop" onClick={() => !busy && setDialog(null)}>
          <div className="confirm-dialog" role="alertdialog" aria-modal="true" onClick={(event) => event.stopPropagation()}>
            <h3>
              {dialog === 'close' && 'Закрыть объявление?'}
              {dialog === 'delete' && 'Удалить объявление?'}
              {dialog === 'report' && 'Пожаловаться?'}
            </h3>

            <p>
              {dialog === 'close' &&
                (post.kind === 'lost'
                  ? 'Вещь нашлась — объявление пропадёт из ленты.'
                  : 'Владелец найден — объявление пропадёт из ленты.')}
              {dialog === 'delete' && 'Объявление и фото удалятся без возможности вернуть.'}
              {dialog === 'report' && 'Если несколько человек пожалуются, объявление скроется до проверки.'}
            </p>

            <div className="confirm-actions">
              <button type="button" className="ghost" onClick={() => setDialog(null)} disabled={busy}>
                Отмена
              </button>

              <button
                type="button"
                className={`primary${dialog === 'close' ? '' : ' danger'}`}
                disabled={busy}
                onClick={() => {
                  if (dialog === 'close') {
                    void run(() => findClose({ id: post.id, reason: 'resolved' }).then(() => undefined), 'Объявление закрыто');
                  } else if (dialog === 'delete') {
                    void run(async () => {
                      const result = await findDelete({ id: post.id });
                      void dropFindPhoto(result.photoUrl);
                    }, 'Объявление удалено');
                  } else {
                    void run(() => findReport({ id: post.id }).then(() => undefined), 'Спасибо, мы проверим');
                  }
                }}
              >
                {busy ? 'Подожди…' : dialog === 'close' ? 'Закрыть' : dialog === 'delete' ? 'Удалить' : 'Отправить'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

// ---------------------------------------------------------------------------
// Главный экран
// ---------------------------------------------------------------------------

export default function FindScreen({ profile, onClose, onNotice, onOpenChat, backRef }: Props) {
  const [tab, setTab] = useState<Tab>('all');
  const [category, setCategory] = useState('');
  const [query, setQuery] = useState('');
  const [myCity, setMyCity] = useState(Boolean(profile.city));
  const [items, setItems] = useState<FindPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [more, setMore] = useState<{ has: boolean; next?: number }>({ has: false });
  const [loadingMore, setLoadingMore] = useState(false);
  const [reload, setReload] = useState(0);

  const [composeKind, setComposeKind] = useState<FindKind | null>(null);
  const [opened, setOpened] = useState<FindPost | null>(null);

  const composeBusy = useRef(false);
  const detailBack = useRef<(() => boolean) | null>(null);
  const requestId = useRef(0);

  const debouncedQuery = useDebounced(query.trim(), 350);

  const params = useCallback(
    (before?: number) => ({
      ...(tab === 'lost' || tab === 'found' ? { kind: tab } : {}),
      ...(tab === 'mine' ? { mine: true } : {}),
      ...(category ? { category } : {}),
      ...(debouncedQuery ? { q: debouncedQuery } : {}),
      ...(myCity && profile.city && tab !== 'mine' ? { city: profile.city } : {}),
      ...(before ? { before } : {}),
    }),
    [tab, category, debouncedQuery, myCity, profile.city]
  );

  useEffect(() => {
    const id = ++requestId.current;
    setLoading(true);
    setFailed(false);

    findList(params())
      .then((result) => {
        if (id !== requestId.current) return;
        setItems(result.items);
        setMore({ has: result.hasMore, next: result.next });
      })
      .catch(() => {
        if (id !== requestId.current) return;
        setItems([]);
        setFailed(true);
      })
      .finally(() => {
        if (id === requestId.current) setLoading(false);
      });
  }, [params, reload]);

  const loadMore = async () => {
    if (loadingMore || !more.has || !more.next) return;

    setLoadingMore(true);
    const id = requestId.current;

    try {
      const result = await findList(params(more.next));
      if (id !== requestId.current) return;

      setItems((old) => [...old, ...result.items.filter((item) => !old.some((x) => x.id === item.id))]);
      setMore({ has: result.hasMore, next: result.next });
    } catch {
      onNotice('Не удалось загрузить ещё', 'error');
    } finally {
      setLoadingMore(false);
    }
  };

  // Кнопка «назад» и жест: сначала закрываем верхний внутренний слой.
  useEffect(() => {
    backRef.current = () => {
      if (opened) {
        if (detailBack.current?.()) return true;
        setOpened(null);
        return true;
      }

      if (composeKind) {
        if (!composeBusy.current) setComposeKind(null);
        return true;
      }

      return false;
    };

    return () => {
      backRef.current = null;
    };
  }, [opened, composeKind, backRef]);

  let emptyTitle = 'Пока ничего нет';
  let emptyText = 'Станьте первыми: опубликуйте объявление.';

  if (debouncedQuery || category) {
    emptyTitle = 'Ничего не нашли';
    emptyText = 'Попробуйте другой запрос или уберите фильтры.';
  } else if (tab === 'mine') {
    emptyTitle = 'У тебя нет объявлений';
    emptyText = 'Потерял или нашёл вещь — опубликуй объявление.';
  }

  const hero: Array<{ kind: FindKind; title: string; text: string; icon: ReactNode }> = [
    { kind: 'lost', title: 'Потерял', text: 'Ищу свою вещь', icon: <PackageSearch size={26} /> },
    { kind: 'found', title: 'Нашёл', text: 'Хочу вернуть владельцу', icon: <PackageCheck size={26} /> },
  ];

  return (
    <>
      <div className="fs-screen find-screen find-home" role="dialog" aria-modal="true" aria-label="GO FIND">
        <div className="find-bar find-bar-home">
          <button type="button" className="find-icon-btn" onClick={onClose} aria-label="Назад">
            <ChevronLeft size={22} />
          </button>

          <span className="find-logo" aria-label="GO FIND">
            <LogoMark size={30} className="find-logo-mark" />
            <i>FIND</i>
          </span>

          <span className="find-bar-spacer" />
        </div>

        <div className="find-inner">
          <p className="find-lead">Вернём вещи владельцам</p>

          <div className="find-hero-grid">
            {hero.map((item) => (
              <button
                key={item.kind}
                type="button"
                className={`find-dir ${item.kind}`}
                onClick={() => setComposeKind(item.kind)}
              >
                <span className="find-dir-icon">{item.icon}</span>
                <b>{item.title}</b>
                <small>{item.text}</small>
              </button>
            ))}
          </div>

          <div className="find-search">
            <Search size={18} />
            <input
              type="search"
              value={query}
              placeholder="Поиск: рюкзак, ключи, телефон…"
              onChange={(event) => setQuery(event.target.value)}
              enterKeyHint="search"
            />
            {query && (
              <button type="button" onClick={() => setQuery('')} aria-label="Очистить">
                <X size={16} />
              </button>
            )}
          </div>

          <div className="find-tabs" role="tablist">
            {TABS.map(([id, label]) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={tab === id}
                className={tab === id ? 'is-on' : ''}
                onClick={() => setTab(id)}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="find-cats find-cats-scroll">
            {profile.city && tab !== 'mine' && (
              <button
                type="button"
                className={`city${myCity ? ' is-on' : ''}`}
                onClick={() => setMyCity((value) => !value)}
              >
                <MapPin size={13} />
                {profile.city}
              </button>
            )}

            {FIND_CATEGORIES.map((item) => (
              <button
                key={item}
                type="button"
                className={category === item ? 'is-on' : ''}
                onClick={() => setCategory((current) => (current === item ? '' : item))}
              >
                {item}
              </button>
            ))}
          </div>

          {loading ? (
            <div className="find-grid" aria-busy="true">
              {[0, 1, 2, 3].map((i) => (
                <div className="find-card find-skeleton" key={i} />
              ))}
            </div>
          ) : failed ? (
            <div className="find-empty">
              <b>Не удалось загрузить</b>
              <p>Проверь соединение и попробуй ещё раз.</p>
              <button type="button" className="ghost" onClick={() => setReload((n) => n + 1)}>
                Повторить
              </button>
            </div>
          ) : items.length === 0 ? (
            <div className="find-empty">
              <b>{emptyTitle}</b>
              <p>{emptyText}</p>
            </div>
          ) : (
            <>
              <div className="find-grid">
                {items.map((post) => (
                  <PostCard key={post.id} post={post} onOpen={setOpened} />
                ))}
              </div>

              {more.has && (
                <button type="button" className="ghost find-more" onClick={() => void loadMore()} disabled={loadingMore}>
                  {loadingMore ? 'Загружаем…' : 'Показать ещё'}
                </button>
              )}
            </>
          )}
        </div>
      </div>

      {composeKind && (
        <Compose
          key="compose"
          initialKind={composeKind}
          profile={profile}
          onClose={() => !composeBusy.current && setComposeKind(null)}
          onCreated={() => {
            setComposeKind(null);
            setTab('mine');
            setReload((n) => n + 1);
          }}
          onNotice={onNotice}
          busyRef={composeBusy}
        />
      )}

      {opened && (
        <Detail
          key={opened.id}
          seed={opened}
          onClose={() => setOpened(null)}
          onChanged={() => setReload((n) => n + 1)}
          onNotice={onNotice}
          onOpenChat={onOpenChat}
          confirmRef={detailBack}
        />
      )}
    </>
  );
}
