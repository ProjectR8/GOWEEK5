/** «Чаты»: мэтчи с переходом в Telegram, общий чат и чаты событий, где ты участвуешь. */
import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, MessageCircle, Send } from 'lucide-react';
import { goGetEventMessages, goGetGlobalMessages, type ApiGroupMessage } from './goApi';
import './chats.css';

type ChatEvent = { id: string; title: string; date: string; time: string; coverUrl?: string; participantCount: number };
type ChatMatch = { uid: string; name: string; age: number; photoUrl?: string; username?: string; initials: string };

const PREVIEWS = 12; // не больше стольких запросов за последними сообщениями

const clock = (value: number | null) =>
  value ? new Date(value).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }) : '';

export default function ChatsScreen({
  events,
  matches,
  onClose,
  onOpenGlobal,
  onOpenEvent,
  onOpenPerson,
  onWrite,
}: {
  events: ChatEvent[];
  matches: ChatMatch[];
  onClose: () => void;
  onOpenGlobal: () => void;
  onOpenEvent: (id: string) => void;
  onOpenPerson: (uid: string, origin?: HTMLElement | null) => void;
  onWrite: (username: string) => void;
}) {
  const [last, setLast] = useState<Record<string, ApiGroupMessage | undefined>>({});
  const ids = events.slice(0, PREVIEWS).map((event) => event.id).join(',');

  useEffect(() => {
    let alive = true;
    const put = (id: string, messages: ApiGroupMessage[]) => {
      if (alive) setLast((old) => ({ ...old, [id]: messages[messages.length - 1] }));
    };

    goGetGlobalMessages({ limit: 1 }).then((page) => put('global', page.messages)).catch(() => undefined);
    ids.split(',').filter(Boolean).forEach((eventId) => {
      goGetEventMessages({ eventId, limit: 1 }).then((page) => put(eventId, page.messages)).catch(() => undefined);
    });

    return () => {
      alive = false;
    };
  }, [ids]);

  const preview = (id: string, fallback: string) => {
    const message = last[id];
    return message ? `${message.name}: ${message.text}` : fallback;
  };

  return (
    <div className="fs-screen chats-screen">
      <header className="chats-head">
        <button className="ep-btn" onClick={onClose} aria-label="Назад">
          <ChevronLeft size={22} />
        </button>
        <h1>Чаты</h1>
      </header>

      <div className="chats-body">
        {matches.length > 0 && (
          <section>
            <h2>Мэтчи</h2>
            <div className="chats-matches">
              {matches.map((person) => (
                <article className="match-card" key={person.uid}>
                  <button
                    className="match-face"
                    onClick={(event) => onOpenPerson(person.uid, event.currentTarget)}
                    aria-label={`Анкета: ${person.name}`}
                  >
                    {person.photoUrl ? <img src={person.photoUrl} alt="" /> : <span>{person.initials}</span>}
                  </button>
                  <b>{person.name}, {person.age}</b>
                  <small>{person.username ? `@${person.username}` : 'username скрыт'}</small>
                  <button
                    className="match-write"
                    disabled={!person.username}
                    onClick={() => onWrite(person.username || '')}
                  >
                    <Send size={14} />
                    Написать
                  </button>
                </article>
              ))}
            </div>
          </section>
        )}

        <button className="cl-global" onClick={onOpenGlobal}>
          <span className="cl-icon">
            <MessageCircle size={22} />
          </span>
          <span className="cl-text">
            <b>Глобальный чат</b>
            <small>{preview('global', 'Все участники GO твоего возраста')}</small>
          </span>
          <ChevronRight size={18} />
        </button>

        <section>
          <h2>События</h2>
          {events.length === 0 ? (
            <p className="chats-empty">Чат откроется, когда ты присоединишься к событию.</p>
          ) : (
            events.map((event, index) => (
              <button
                className="cl-row"
                key={event.id}
                style={{ animationDelay: `${Math.min(index, 8) * 55}ms` }}
                onClick={() => onOpenEvent(event.id)}
              >
                <span className="cl-avatar">
                  {event.coverUrl ? <img src={event.coverUrl} alt="" /> : <b>{event.title.slice(0, 1).toUpperCase()}</b>}
                </span>
                <span className="cl-text">
                  <b>{event.title}</b>
                  <small>{preview(event.id, `${event.participantCount} в чате`)}</small>
                </span>
                <time>{clock(last[event.id]?.createdAt ?? null)}</time>
              </button>
            ))
          )}
        </section>
      </div>
    </div>
  );
}
