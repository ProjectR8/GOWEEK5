import type { PrimeFilters } from './goApi';
import { emptyFilters } from './primeConfig';
import { PrimeHint, PrimeMark } from './PrimeKit';

type Props = {
  active: boolean;
  filters: PrimeFilters;
  options: string[];
  saving: boolean;
  onChange: (next: PrimeFilters) => void;
  onSave: () => void;
  onOpenPrime: () => void;
};

const MIN_MATCH = [0, 25, 50, 75];

// Расширенный поиск. Бесплатным пользователям показываем объяснение, основной поиск не трогаем.
export default function PrimeDiscovery({
  active,
  filters,
  options,
  saving,
  onChange,
  onSave,
  onOpenPrime,
}: Props) {
  if (!active) {
    return (
      <PrimeHint
        title="Расширенный поиск — в GO-PRIME"
        text="Несколько интересов сразу, фильтры по активности и сохранённые настройки. Обычные фильтры выше работают бесплатно."
        onOpenPrime={onOpenPrime}
      />
    );
  }

  const toggleInterest = (interest: string) =>
    onChange({
      ...filters,
      interests: filters.interests.includes(interest)
        ? filters.interests.filter((item) => item !== interest)
        : [...filters.interests, interest].slice(0, 8),
    });

  return (
    <div className="prime-discovery">
      <div className="prime-discovery-head">
        <PrimeMark size={13} />
        <b>Расширенный поиск</b>
      </div>

      {options.length > 0 && (
        <>
          <div className="chip-row filters-row">
            {options.map((interest) => (
              <button
                key={interest}
                className={`chip ${filters.interests.includes(interest) ? 'on' : ''}`}
                aria-pressed={filters.interests.includes(interest)}
                onClick={() => toggleInterest(interest)}
              >
                {interest}
              </button>
            ))}
          </div>

          <div className="chip-row filters-row">
            <button
              className={`chip ${filters.mode === 'any' ? 'on' : ''}`}
              onClick={() => onChange({ ...filters, mode: 'any' })}
            >
              Любой из выбранных
            </button>

            <button
              className={`chip ${filters.mode === 'all' ? 'on' : ''}`}
              onClick={() => onChange({ ...filters, mode: 'all' })}
            >
              Все сразу
            </button>
          </div>
        </>
      )}

      <div className="chip-row filters-row">
        {MIN_MATCH.map((value) => (
          <button
            key={value}
            className={`chip ${filters.minMatch === value ? 'on' : ''}`}
            onClick={() => onChange({ ...filters, minMatch: value })}
          >
            {value === 0 ? 'Любое совпадение' : `от ${value}%`}
          </button>
        ))}
      </div>

      <div className="chip-row filters-row">
        <button
          className={`chip ${filters.walking ? 'on' : ''}`}
          aria-pressed={filters.walking}
          onClick={() => onChange({ ...filters, walking: !filters.walking })}
        >
          Хотят гулять сейчас
        </button>

        <button
          className={`chip ${filters.fresh ? 'on' : ''}`}
          aria-pressed={filters.fresh}
          onClick={() => onChange({ ...filters, fresh: !filters.fresh })}
        >
          Недавно обновили анкету
        </button>

        <button
          className={`chip ${filters.hasPhoto ? 'on' : ''}`}
          aria-pressed={filters.hasPhoto}
          onClick={() => onChange({ ...filters, hasPhoto: !filters.hasPhoto })}
        >
          Только с фото
        </button>
      </div>

      <div className="prime-discovery-actions">
        <button className="text-button" onClick={() => onChange({ ...emptyFilters })}>
          Сбросить
        </button>

        <button className="ig-btn ig-btn-accent" onClick={onSave} disabled={saving}>
          {saving ? 'Сохраняем…' : 'Сохранить настройки'}
        </button>
      </div>
    </div>
  );
}
