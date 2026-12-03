import { useCallback, useEffect, useState } from 'react';
import { ChevronLeft, Footprints, MapPin, Send } from 'lucide-react';
import {
  goGetWalkers,
  goRespondWalk,
  goSetWalk,
  type ApiWalker,
  type ApiWalkState,
} from './goApi';

type Props = {
  myCity?: string;
  onClose: () => void;
  onNotice: (text: string, tone?: 'ok' | 'error') => void;
  onOpenChat: (username: string) => void;
};

const HOURS = [1, 3, 6] as const;
const AVATAR_COLORS = ['', 'blue', 'pink', 'green'];

const norm = (value: string | undefined) => (value || '').trim().toLowerCase();

const colorOf = (uid: string) => {
  let hash = 0;

  for (let i = 0; i < uid.length; i += 1) {
    hash = (hash * 31 + uid.charCodeAt(i)) | 0;
  }

  return AVATAR_COLORS[Math.abs(hash) % AVATAR_COLORS.length];
};

const leftLabel = (until: number) => {
  const minutes = Math.max(0, Math.round((until - Date.now()) / 60000));

  if (minutes < 60) return `ещё ${Math.max(1, minutes)} мин`;

  return `ещё ${Math.floor(minutes / 60)} ч ${String(minutes % 60).padStart(2, '0')} мин`;
};

const messageOf = (error: unknown) =>
  error && typeof error === 'object' && 'message' in error
    ? String((error as { message?: unknown }).message || '')
    : '';

export default function WalkScreen({ myCity, onClose, onNotice, onOpenChat }: Props) {
  const [state, setState] = useState<ApiWalkState | null>(null);
  const [loadError, setLoadError] = useState('');
  const [hours, setHours] = useState<number>(3);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [respondingUid, setRespondingUid] = useState('');
  const [onlyMyCity, setOnlyMyCity] = useState(Boolean(myCity));

  const load = useCallback(async () => {
    try {
      const next = await goGetWalkers();
      setState(next);
      setLoadError('');
    } catch (error) {
      setLoadError(messageOf(error) || 'Не удалось загрузить список');
    }
  }, []);

  useEffect(() => {
    void load();

    // Список живой: подтягиваем новых людей и убираем тех, у кого время вышло.
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void load();
    }, 20000);

    return () => window.clearInterval(timer);
  }, [load]);

  const toggleWalk = async (on: boolean) => {
    if (busy) return;

    setBusy(true);

    try {
      await goSetWalk({ on, hours, note });
      await load();

      onNotice(
        on
          ? 'Готово: тебя видят те, кто тоже хочет гулять'
          : 'Сигнал выключен'
      );
    } catch (error) {
      onNotice(messageOf(error) || 'Не удалось изменить статус', 'error');
    } finally {
      setBusy(false);
    }
  };

  const respond = async (walker: ApiWalker) => {
    if (respondingUid) return;

    setRespondingUid(walker.uid);

    try {
      await goRespondWalk({ targetUid: walker.uid });
      await load();

      onNotice(`Вы на связи с ${walker.name}. Контакт — в разделе «Совпадения»`);
    } catch (error) {
      onNotice(messageOf(error) || 'Не удалось откликнуться', 'error');
      void load();
    } finally {
      setRespondingUid('');
    }
  };

  const walkers = (state?.walkers || []).filter(
    (walker) => !onlyMyCity || !myCity || norm(walker.city) === norm(myCity)
  );

  const on = Boolean(state?.me.on);

  return (
    <div className="fs-screen walk-screen">
      <div className="walk-top">
        <button className="ep-btn" onClick={onClose} aria-label="Назад">
          <ChevronLeft size={22} />
        </button>

        <div className="eyebrow">ХОЧУ ГУЛЯТЬ</div>
      </div>

      <div className="walk-body">
        <h1 className="page-title">
          Выйти<br />
          <span>погулять.</span>
        </h1>

        <p className="muted">
          Нажми кнопку — тебя увидят те, кто тоже хочет прогуляться сегодня.
          Показываем только людей твоего возраста.
        </p>

        {on ? (
          <div className="walk-me on">
            <span className="walk-pulse" />
            <div>
              <b>Ты ищешь компанию</b>
              <small>
                {state ? leftLabel(state.me.walkUntil) : ''}
                {state?.me.note ? ` · ${state.me.note}` : ''}
              </small>
            </div>

            <button
              className="ghost"
              onClick={() => void toggleWalk(false)}
              disabled={busy}
            >
              Выключить
            </button>
          </div>
        ) : (
          <div className="walk-me">
            <div className="chip-label">На сколько часов</div>

            <div className="chip-row">
              {HOURS.map((value) => (
                <button
                  type="button"
                  key={value}
                  className={`chip ${hours === value ? 'on' : ''}`}
                  onClick={() => setHours(value)}
                >
                  {value} ч
                </button>
              ))}
            </div>

            <input
              value={note}
              onChange={(event) => setNote(event.target.value)}
              placeholder="Куда и когда? Например, набережная в 19:00"
              maxLength={60}
            />

            <button
              className="primary full walk-cta"
              onClick={() => void toggleWalk(true)}
              disabled={busy}
            >
              <Footprints size={18} />
              Хочу гулять
            </button>
          </div>
        )}

        <div className="walk-list-head">
          <h2>Тоже хотят гулять</h2>

          {myCity && (
            <div className="chip-row">
              <button
                type="button"
                className={`chip ${onlyMyCity ? 'on' : ''}`}
                onClick={() => setOnlyMyCity(true)}
              >
                {myCity}
              </button>

              <button
                type="button"
                className={`chip ${!onlyMyCity ? 'on' : ''}`}
                onClick={() => setOnlyMyCity(false)}
              >
                Все города
              </button>
            </div>
          )}
        </div>

        {loadError && <p className="muted">{loadError}</p>}

        {!state && !loadError && <p className="muted">Загружаем…</p>}

        {state && walkers.length === 0 && (
          <div className="empty-card">
            <Footprints size={26} />
            <b>Пока никого нет</b>
            <span>
              Включи «Хочу гулять» — когда кто-то появится, он будет здесь.
            </span>
          </div>
        )}

        <div className="walk-list">
          {walkers.map((walker) => (
            <div className="walker-card" key={walker.uid}>
              <span
                className={`g-avatar ${colorOf(walker.uid)}`}
                style={{ width: 52, height: 52, fontSize: 21 }}
              >
                {walker.photoUrl ? (
                  <img src={walker.photoUrl} alt="" loading="lazy" decoding="async" />
                ) : (
                  (walker.name.trim().slice(0, 1) || '?').toUpperCase()
                )}
              </span>

              <span className="walker-info">
                <b>
                  {walker.name}, {walker.age}
                </b>

                <small>
                  <MapPin size={12} />
                  {walker.city || 'Город не указан'} · {leftLabel(walker.until)}
                </small>

                {walker.note && <em>{walker.note}</em>}
              </span>

              {walker.matched ? (
                walker.username ? (
                  <button
                    className="walker-btn walker-btn-open"
                    onClick={() => onOpenChat(walker.username)}
                  >
                    <Send size={14} />
                    Написать
                  </button>
                ) : (
                  <span className="walker-done">Вы на связи</span>
                )
              ) : (
                <button
                  className="walker-btn"
                  onClick={() => void respond(walker)}
                  disabled={Boolean(respondingUid) || !on}
                  title={on ? undefined : 'Сначала включи «Хочу гулять»'}
                >
                  Откликнуться
                </button>
              )}
            </div>
          ))}
        </div>

        {!on && walkers.length > 0 && (
          <p className="muted walk-hint">
            Чтобы откликнуться, сначала включи «Хочу гулять».
          </p>
        )}

        <p className="safety-note">
          Встречайтесь в людных общественных местах и не называйте домашний адрес.
        </p>
      </div>
    </div>
  );
}
