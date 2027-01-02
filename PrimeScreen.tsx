import { avatarTone } from './avatarTone';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Check, ChevronLeft, Minus, Palette } from 'lucide-react';
import {
  errorReason,
  goClaimFounder,
  goCreatePrimeInvoice,
  goGetPolls,
  goGetPrimeState,
  goVotePoll,
  type ApiPoll,
  type ApiPrimeState,
  type ApiProfile,
  type PrimePlan,
} from './goApi';
import {
  DEFAULT_LIMITS,
  FEATURES,
  formatDate,
  founderLabel,
  limitLabel,
} from './primeConfig';
import { WinterDecor, useWinter, WinterBanner } from './Winter';
import { PrimeBadge, PrimeMark, ProfileBanner, NameLine, frameClass } from './PrimeKit';

type Props = {
  me: ApiProfile | null;
  onClose: () => void;
  onOpenStudio: () => void;
  onChanged: () => void;
  onNotice: (text: string, tone?: 'ok' | 'error') => void;
};

type TelegramInvoiceApp = {
  Telegram?: {
    WebApp?: {
      openInvoice?: (url: string, callback?: (status: string) => void) => void;
    };
  };
};

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const errText = (error: unknown) =>
  error && typeof error === 'object' && 'message' in error
    ? String((error as { message?: unknown }).message)
    : 'Что-то пошло не так';

function Cell({ value }: { value: boolean | string }) {
  if (value === true) return <Check size={15} aria-label="Да" />;
  if (value === false) return <Minus size={15} aria-label="Нет" />;

  return <>{value}</>;
}

export default function PrimeScreen({ me, onClose, onOpenStudio, onChanged, onNotice }: Props) {
  const [state, setState] = useState<ApiPrimeState | null>(null);
  const [loadError, setLoadError] = useState('');
  const [planId, setPlanId] = useState('year');
  const [busy, setBusy] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const [polls, setPolls] = useState<ApiPoll[]>([]);
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;

    return () => {
      alive.current = false;
    };
  }, []);

  const load = useCallback(async () => {
    try {
      const next = await goGetPrimeState();

      if (!alive.current) return null;

      setState(next);
      setLoadError('');

      return next;
    } catch (error) {
      if (alive.current) setLoadError(errText(error));

      return null;
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const isFounder = Boolean(state && state.founder.number > 0);

  useEffect(() => {
    if (!isFounder) return;

    goGetPolls()
      .then((result) => {
        if (alive.current) setPolls(result.polls);
      })
      .catch(() => undefined);
  }, [isFounder]);

  const limits = state?.allLimits || DEFAULT_LIMITS;
  const plans = state?.plans || [];
  const plan = plans.find((item) => item.id === planId) || plans[0];
  const monthly = plans.find((item) => item.id === 'month');
  const isActive = state?.tier === 'prime';

  const perMonth = (p: PrimePlan) => Math.round((p.stars / p.days) * 30);

  const saving = (p: PrimePlan) =>
    monthly && p.id !== monthly.id
      ? Math.round((1 - p.stars / p.days / (monthly.stars / monthly.days)) * 100)
      : 0;

  const buy = async () => {
    if (!state || !plan || busy) return;

    setBusy(true);

    try {
      const { link } = await goCreatePrimeInvoice({ plan: plan.id });
      const app = window as unknown as TelegramInvoiceApp;
      const open = app.Telegram?.WebApp?.openInvoice;

      if (!open) {
        onNotice('Оплата доступна только внутри Telegram');
        return;
      }

      const before = state.subscription.endsAtMs;

      const status = await new Promise<string>((resolve) => {
        open(link, resolve);
      });

      if (status !== 'paid') {
        onNotice(status === 'cancelled' ? 'Оплата отменена' : 'Платёж не прошёл');
        return;
      }

      // Подписка включается только после того, как сервер получил подтверждение от Telegram.
      setWaiting(true);

      for (let attempt = 0; attempt < 10; attempt += 1) {
        await sleep(1500);

        const next = await load();

        if (next && next.tier === 'prime' && next.subscription.endsAtMs > before) {
          onNotice('GO-PRIME активен');
          onChanged();
          return;
        }
      }

      onNotice('Платёж обрабатывается. Статус обновится в течение пары минут');
    } catch (error) {
      onNotice(
        errorReason(error) === 'payments_disabled'
          ? 'Оплата GO-PRIME пока не подключена'
          : errText(error),
        'error'
      );
    } finally {
      if (alive.current) {
        setBusy(false);
        setWaiting(false);
      }
    }
  };

  const claim = async () => {
    setBusy(true);

    try {
      const result = await goClaimFounder();

      if (result.granted) {
        onNotice(`Ты — FOUNDING MEMBER №${founderLabel(result.number || 0)}`);
        onChanged();
      } else if (result.reason === 'full') {
        onNotice('Все 100 мест Основателей уже заняты');
      } else {
        onNotice('Сначала заполни анкету');
      }

      await load();
    } catch (error) {
      onNotice(errText(error), 'error');
    } finally {
      setBusy(false);
    }
  };

  const vote = async (pollId: string, optionId: string) => {
    try {
      await goVotePoll({ pollId, optionId });

      const result = await goGetPolls();

      setPolls(result.polls);
    } catch (error) {
      onNotice(errText(error), 'error');
    }
  };

  const {enabled:winter}=useWinter();
  const demoName = me?.name || 'GO.WEEK';
  const demoAge = me?.age;

  const demoBanner = { type: 'preset', preset: 'b-orbit', url: '' } as const;

  const status = state?.subscription.status || 'none';

  const rows: [string, boolean | string, boolean | string][] = [
    ['Фотографии в анкете', limitLabel(limits.free.photos), limitLabel(limits.prime.photos)],
    ['Сохранённые анкеты', limitLabel(limits.free.savedProfiles), limitLabel(limits.prime.savedProfiles)],
    ['Темы профиля', String(limits.free.themes ?? 'Все'), limitLabel(limits.prime.themes).replace('Без ограничений', 'Все')],
    ['Свой баннер', limits.free.customBanner, limits.prime.customBanner],
    ['Расширенные фильтры', limits.free.advancedFilters, limits.prime.advancedFilters],
    ['Подробная статистика', limits.free.insights, limits.prime.insights],
    [
      'Spotlight',
      limits.free.spotlightPerWeek ? `${limits.free.spotlightPerWeek} в неделю` : false,
      limits.prime.spotlightPerWeek ? `${limits.prime.spotlightPerWeek} в неделю` : false,
    ],
  ];

  return (
    <div className="fs-screen prime-page" role="dialog" aria-modal="true" aria-label="GO-PRIME">
      <button className="fs-back" onClick={onClose} aria-label="Назад">
        <ChevronLeft size={22} />
      </button>

      <div className="fs-inner prime-inner">
        <header className="prime-hero">
          <div className="winter-gem" aria-hidden="true">
            <WinterDecor scene="prime" />
            <PrimeMark size={120} />
          </div>
          <h1 className="prime-wordmark">
            <span>GO</span>
            <i aria-hidden="true" />
            <span>PRIME</span>
          </h1>

          <p className="prime-lead">
            Твой стиль в GO.WEEK
          </p>

          <div className="prime-demo" aria-label="Пример премиального профиля">
            {!isActive && <p className="prime-example">Так может выглядеть твой профиль</p>}
            <div className={`prime-demo-card${frameClass({ frame: 'prime' })}`} data-ptheme="aurora">
              {winter && !me?.prime?.banner ? <WinterBanner paused/> :
                <ProfileBanner banner={me?.prime?.banner || demoBanner} decor={me?.prime?.decor || "sparks"}/>}

              <div className="prime-demo-body">
                <span style={me ? avatarTone(me.uid,me.photoUrl) : undefined} className={`prime-demo-avatar${frameClass({ frame: 'prime' })}`}>
                  {me?.photoUrl ? (
                    <img src={me.photoUrl} alt="" loading="lazy" decoding="async" />
                  ) : (
                    demoName.slice(0, 1).toUpperCase()
                  )}
                </span>

                <NameLine name={demoName} age={demoAge} prime={{ active: true, founderNo: 0 }} />

                <small>{me?.city || 'Пример оформления'}</small>
              </div>
            </div>

            <div className="prime-demo-row" aria-hidden="true">
              <span className="prime-demo-mini">
                <i className="pframe pframe-prime">{demoName.slice(0, 1).toUpperCase()}</i>
                <span>
                  <b>{demoName}{demoAge?', '+demoAge:''}</b>
                  <PrimeBadge prime={{ active: true, founderNo: 0 }} compact />
                </span>
              </span>

              <span className="prime-demo-note">Так выглядит значок в поиске</span>
            </div>
          </div>
        </header>

        <section className="prime-section prime-status" aria-live="polite">
          {!state && !loadError && <p className="prime-muted">Загружаем статус…</p>}

          {loadError && <p className="prime-muted">Не удалось загрузить статус: {loadError}</p>}

          {state && (
            <>
              <div className="prime-status-head">
                <span className={`prime-status-dot ${isActive ? 'on' : ''}`} />

                <b>
                  {isActive
                    ? 'GO-PRIME активен'
                    : status === 'expired'
                      ? 'GO-PRIME закончился'
                      : status === 'cancelled'
                        ? 'GO-PRIME отменён'
                        : 'У тебя тариф FREE'}
                </b>
              </div>

              {isActive && (
                <p className="prime-muted">
                  До {formatDate(state.subscription.endsAtMs)} · осталось {state.subscription.daysLeft} дн.
                  {state.subscription.source === 'founder' && ' Год от Основателей.'}
                </p>
              )}

              {!isActive && (
                <p className="prime-muted">
                  Всё основное в GOWEEK остаётся бесплатным: знакомства, события, сообщества и чаты.
                </p>
              )}

              {isActive && (
                <button className="prime-link-btn" onClick={onOpenStudio}>
                  <Palette size={15} />
                  Оформить профиль
                </button>
              )}
            </>
          )}
        </section>

        <section className="prime-section">
          <h2 className="prime-h2">Что входит</h2>

          <ul className="prime-features">
            {FEATURES.map((feature) => (
              <li key={feature.id}>
                <PrimeMark size={14} />

                <span>
                  <b>{feature.title}</b>
                  <small>{feature.text}</small>
                </span>
              </li>
            ))}
          </ul>
        </section>

        <section className="prime-section">
          <h2 className="prime-h2">FREE и PRIME</h2>

          <div className="prime-table" role="table">
            <div className="prime-tr prime-th" role="row">
              <span role="columnheader">Возможность</span>
              <span role="columnheader">FREE</span>
              <span role="columnheader" className="is-prime">PRIME</span>
            </div>

            {rows.map(([label, free, prime]) => (
              <div className="prime-tr" role="row" key={label}>
                <span role="cell">{label}</span>
                <span role="cell"><Cell value={free} /></span>
                <span role="cell" className="is-prime"><Cell value={prime} /></span>
              </div>
            ))}
          </div>
        </section>

        <section className="prime-section">
          <h2 className="prime-h2">Выбери срок</h2>

          <div className="prime-plans" role="radiogroup" aria-label="Период подписки">
            {plans.map((item) => (
              <button
                key={item.id}
                role="radio"
                aria-checked={planId === item.id}
                className={`prime-plan${planId === item.id ? ' on' : ''}`}
                onClick={() => setPlanId(item.id)}
              >
                <b>{item.title}</b>
                <span>{item.stars} ⭐</span>
                <small>
                  {perMonth(item)} ⭐ в месяц
                  {saving(item) > 0 ? ` · выгода ${saving(item)}%` : ''}
                </small>
              </button>
            ))}
          </div>

          <button
            className="prime-cta"
            onClick={() => void buy()}
            disabled={!state || !state.paymentsEnabled || busy}
          >
            {waiting
              ? 'Ждём подтверждение платежа…'
              : !state
                ? 'Загрузка…'
                : !state.paymentsEnabled
                  ? 'Оплата скоро'
                  : busy
                    ? 'Открываем счёт…'
                    : isActive
                      ? 'Продлить GO-PRIME'
                      : 'Оформить GO-PRIME'}
          </button>

          {state && !state.paymentsEnabled && (
            <p className="prime-muted prime-center">
              Оплата Telegram Stars ещё не подключена, поэтому подписку нельзя купить.
              Статус не меняется от нажатия кнопок.
            </p>
          )}
        </section>

        <section className="prime-section prime-founders">
          <h2 className="prime-h2">Основатели GOWEEK</h2>

          <p className="prime-muted">
            Первые {state?.founder.max ?? 100} участников получают 12 месяцев GO-PRIME, личный номер,
            значок FOUNDING MEMBER, особую рамку и голос в решениях о развитии платформы.
            Статус остаётся навсегда.
          </p>

          {state && (
            <>
              <div
                className="prime-meter"
                role="img"
                aria-label={`Занято ${state.founder.taken} из ${state.founder.max}`}
              >
                <i style={{ width: `${Math.min(100, (state.founder.taken / state.founder.max) * 100)}%` }} />
              </div>

              <p className="prime-muted">
                Занято {state.founder.taken} из {state.founder.max}
                {state.founder.spotsLeft > 0 ? ` · осталось ${state.founder.spotsLeft}` : ''}
              </p>

              {state.founder.number > 0 && (
                <div className="prime-founder-card">
                  <PrimeBadge prime={{ active: false, founderNo: state.founder.number }} />
                  <span>Твой номер — {founderLabel(state.founder.number)}</span>
                </div>
              )}

              {state.founder.claimable && (
                <button className="prime-link-btn" onClick={() => void claim()} disabled={busy}>
                  Занять место Основателя
                </button>
              )}

              {!state.founder.number && state.founder.spotsLeft === 0 && (
                <p className="prime-muted">Все места уже заняты.</p>
              )}
            </>
          )}

          {polls.map((poll) => (
            <div className="prime-poll" key={poll.id}>
              <b>{poll.title}</b>
              {poll.description && <small>{poll.description}</small>}

              {poll.options.map((option) => (
                <button
                  key={option.id}
                  className={`prime-poll-option${poll.voted === option.id ? ' on' : ''}`}
                  disabled={Boolean(poll.voted)}
                  onClick={() => void vote(poll.id, option.id)}
                >
                  <span>{option.text}</span>
                  {option.votes !== null && <em>{option.votes}</em>}
                </button>
              ))}

              {!poll.voted && <small>Голос можно отдать один раз, результаты откроются после него.</small>}
            </div>
          ))}
        </section>
      </div>
    </div>
  );
}
