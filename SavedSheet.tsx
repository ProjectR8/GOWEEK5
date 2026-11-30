import { Bookmark, X } from 'lucide-react';
import type { ApiProfile } from './goApi';
import { NameLine, frameClass } from './PrimeKit';

type Props = {
  people: ApiProfile[];
  count: number;
  limit: number | null;
  loading: boolean;
  onClose: () => void;
  onOpen: (uid: string) => void;
  onRemove: (uid: string) => void;
};

// Список сохранённых анкет. Лимит приходит с сервера (FREE 20, PRIME 100).
export default function SavedSheet({ people, count, limit, loading, onClose, onOpen, onRemove }: Props) {
  return (
    <div className="detail-backdrop" onClick={onClose}>
      <section className="detail-sheet" onClick={(event) => event.stopPropagation()}>
        <div className="detail-handle" />

        <button className="detail-close" onClick={onClose} aria-label="Закрыть">
          <X size={20} />
        </button>

        <div className="detail-content">
          <div className="eyebrow">Закладки</div>

          <h1>Сохранённые анкеты</h1>

          <p className="muted">
            {count}
            {limit !== null ? ` из ${limit}` : ''}
          </p>

          {loading && <p className="muted">Загружаем…</p>}

          {!loading && people.length === 0 && (
            <p className="muted">
              Пока пусто. Открой анкету и нажми «Сохранить», чтобы вернуться к ней позже.
            </p>
          )}

          <div className="people-preview saved-list">
            {people.map((person) => (
              <div className="mini-person match-person" key={person.uid}>
                <span
                  className={`mini-avatar${frameClass(person.prime)}`}
                  onClick={() => onOpen(person.uid)}
                  role="button"
                  tabIndex={0}
                >
                  {person.photoUrl ? (
                    <img src={person.photoUrl} alt="" loading="lazy" decoding="async" />
                  ) : (
                    (person.name || '?').slice(0, 1).toUpperCase()
                  )}
                </span>

                <span className="match-person-info" onClick={() => onOpen(person.uid)} role="button" tabIndex={0}>
                  <b>
                    <NameLine name={person.name} age={person.age} prime={person.prime} compact />
                  </b>
                  <small>{person.city || 'Город не указан'}</small>
                </span>

                <button
                  className="ig-btn saved-remove"
                  type="button"
                  onClick={() => onRemove(person.uid)}
                  aria-label={`Убрать из сохранённых: ${person.name}`}
                >
                  <Bookmark size={15} fill="currentColor" />
                </button>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
