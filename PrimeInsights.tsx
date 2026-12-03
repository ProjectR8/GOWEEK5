import { useCallback, useEffect, useState } from 'react';
import { ChevronLeft, Clock3, Sparkles } from 'lucide-react';
import {
  errorCode,
  goActivateSpotlight,
  goGetInsights,
  goGetPrimeState,
  type ApiInsights,
  type ApiPrimeState,
} from './goApi';
import { PrimeHint } from './PrimeKit';

type Props = {
  onClose: () => void;
  onOpenPrime: () => void;
  onNotice: (text: string, tone?: 'ok' | 'error') => void;
  onChanged: () => void;
};

type Metric = 'impressions' | 'opens' | 'likes' | 'matches';

const METRICS: { id: Metric; title: string; hint: string }[] = [
  { id: 'impressions', title: 'Показы', hint: 'Сколько раз твою анкету показали в поиске' },
  { id: 'opens', title: 'Переходы', hint: 'Сколько раз её открыли целиком' },
  { id: 'likes', title: 'Симпатии', hint: 'Сколько людей отметили «Найти компанию»' },
  { id: 'matches', title: 'Совпадения', hint: 'Сколько знакомств стали взаимными' },
];

const errText = (error: unknown) =>
  error && typeof error === 'object' && 'message' in error
    ? String((error as { message?: unknown }).message)
    : 'Что-то пошло не так';

const shortDay = (day: string) => `${day.slice(8, 10)}.${day.slice(5, 7)}`;

function delta(current: number, previous: number) {
  if (!previous) return current ? 'впервые' : '—';

  const pct = Math.round(((current - previous) / previous) * 100);

  return `${pct > 0 ? '+' : ''}${pct}%`;
}

function formatLeft(ms: number) {
  const minutes = Math.max(0, Math.ceil(ms / 60000));
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;

  return h ? `${h} ч ${m} мин` : `${m} мин`;
}

export default function PrimeInsights({ onClose, onOpenPrime, onNotice, onChanged }: Props) {
  const [state, setState] = useState<ApiPrimeState | null>(null);
  const [days, setDays] = useState<7 | 30>(7);
  const [data, setData] = useState<ApiInsights | null>(null);
  const [metric, setMetric] = useState<Metric>('impressions');
  const [picked, setPicked] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const loadState = useCallback(async () => {
    try {
      setState(await goGetPrimeState());
    } catch (e) {
      setError(errText(e));
    }
  }, []);

  useEffect(() => {
    void loadState();
  }, [loadState]);

  const active = state?.tier === 'prime';

  useEffect(() => {
    if (!active) return;

    let cancelled = false;

    setData(null);
    setPicked(null);

    goGetInsights({ days })
      .then((result) => {
        if (!cancelled) setData(result);
      })
      .catch((e) => {
        if (!cancelled) setError(errText(e));
      });

    return () => {
      cancelled = true;
    };
  }, [active, days]);

  const spotlight = state?.usage.spotlight;
  const spotlightLeft = spotlight && spotlight.activeUntil ? spotlight.activeUntil - (state?.nowMs || Date.now()) : 0;

  const start = async () => {
    setBusy(true);

    try {
      await goActivateSpotlight();
      onNotice('Spotlight включён');
      onChanged();
      await loadState();
    } catch (e) {
      const code = errorCode(e);

      onNotice(
        code === 'resource-exhausted'
          ? 'На этой неделе Spotlight уже использован'
          : code === 'already-exists'
            ? 'Spotlight уже работает'
            : errText(e),
        'error'
      );

      await loadState();
    } finally {
      setBusy(false);
    }
  };

  const series = data ? data.series : [];
  const max = Math.max(1, ...series.map((row) => row[metric]));
  const current = picked !== null ? series[picked] : null;

  return (
    <div className="fs-screen prime-page" role="dialog" aria-modal="true" aria-label="Статистика и Spotlight">
      <button className="fs-back" onClick={onClose} aria-label="Назад">
        <ChevronLeft size={22} />
      </button>

      <div className="fs-inner prime-inner">
        <header className="studio-head">
          <h1 className="prime-h1">Статистика</h1>
          <p className="prime-muted">Только числа. Кто именно смотрел анкету — не хранится и не показывается.</p>
        </header>

        {error && <p className="prime-muted">Ошибка: {error}</p>}

        {state && !active && (
          <PrimeHint
            title="Подробная статистика — в GO-PRIME"
            text="Показы, переходы и симпатии за неделю и месяц с графиком по дням."
            onOpenPrime={onOpenPrime}
          />
        )}

        {active && (
          <section className="prime-section">
            <div className="studio-chips">
              {([7, 30] as const).map((value) => (
                <button key={value} className={`chip${days === value ? ' on' : ''}`} onClick={() => setDays(value)}>
                  {value === 7 ? 'Неделя' : 'Месяц'}
                </button>
              ))}
            </div>

            {!data && !error && <p className="prime-muted">Считаем…</p>}

            {data && (
              <>
                <div className="insight-tiles">
                  {METRICS.map((item) => (
                    <button
                      key={item.id}
                      className={`insight-tile${metric === item.id ? ' on' : ''}`}
                      onClick={() => {
                        setMetric(item.id);
                        setPicked(null);
                      }}
                      aria-pressed={metric === item.id}
                    >
                      <span>{item.title}</span>
                      <b>{data.totals[item.id]}</b>
                      <small>{delta(data.totals[item.id], data.previousTotals[item.id])} к прошлому периоду</small>
                    </button>
                  ))}
                </div>

                <p className="prime-muted">{METRICS.find((item) => item.id === metric)?.hint}</p>

                <div className="insight-chart">
                  <div className="insight-readout" aria-live="polite">
                    {current ? (
                      <>
                        <b>{current[metric]}</b>
                        <span>{shortDay(current.day)}</span>
                      </>
                    ) : (
                      <span>Нажми на столбец, чтобы увидеть день</span>
                    )}
                  </div>

                  <svg
                    viewBox={`0 0 ${series.length * 10} 100`}
                    preserveAspectRatio="none"
                    role="img"
                    aria-label={`${METRICS.find((item) => item.id === metric)?.title}: всего ${data.totals[metric]}`}
                  >
                    {series.map((row, index) => {
                      const h = Math.max(row[metric] ? 3 : 1, (row[metric] / max) * 96);

                      return (
                        <g key={row.day} onClick={() => setPicked(index)}>
                          <rect x={index * 10} y={0} width={10} height={100} fill="transparent" />
                          <rect
                            className={`insight-bar${picked === index ? ' on' : ''}`}
                            x={index * 10 + 2}
                            y={100 - h}
                            width={6}
                            height={h}
                            rx={2}
                          />
                        </g>
                      );
                    })}
                  </svg>

                  <div className="insight-axis">
                    <span>{series.length ? shortDay(series[0].day) : ''}</span>
                    <span>{series.length ? shortDay(series[series.length - 1].day) : ''}</span>
                  </div>
                </div>

                <p className="prime-muted">Данные копятся с момента запуска статистики.</p>
              </>
            )}
          </section>
        )}

        <section className="prime-section">
          <h2 className="prime-h2">Spotlight</h2>

          <p className="prime-muted">
            Твоя анкета чаще попадается в рекомендациях на {spotlight?.durationMinutes ?? 180} минут. Это не гарантирует
            взаимной симпатии и не убирает других людей из ленты — у анкеты появляется пометка «Продвигается».
          </p>

          {state && !active && (
            <PrimeHint
              title="Spotlight — в GO-PRIME"
              text="Один запуск в неделю, понятная длительность, без подавления остальных."
              onOpenPrime={onOpenPrime}
            />
          )}

          {state && active && spotlight && (
            <div className="spotlight-card">
              <div className="spotlight-state">
                {spotlightLeft > 0 ? (
                  <>
                    <Sparkles size={16} />
                    <b>Работает ещё {formatLeft(spotlightLeft)}</b>
                  </>
                ) : (
                  <>
                    <Clock3 size={16} />
                    <b>
                      Использовано на этой неделе: {spotlight.used} из {spotlight.perWeek}
                    </b>
                  </>
                )}
              </div>

              {spotlightLeft <= 0 && spotlight.nextAvailableAt > 0 && (
                <p className="prime-muted">
                  Следующий запуск — {new Date(spotlight.nextAvailableAt).toLocaleString('ru-RU', {
                    day: 'numeric',
                    month: 'long',
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </p>
              )}

              <button
                className="prime-cta"
                onClick={() => void start()}
                disabled={busy || spotlightLeft > 0 || spotlight.used >= spotlight.perWeek}
              >
                {busy ? 'Включаем…' : 'Включить Spotlight'}
              </button>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
