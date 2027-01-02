import { avatarTone } from './avatarTone';
import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import { useWinter, snowCovers } from './Winter';
import { Check, ChevronLeft, Lock, Trash2, Upload } from 'lucide-react';
import { deleteObject, getDownloadURL, ref as storageRef, uploadBytes } from 'firebase/storage';
import { storage } from './firebase';
import {
  errorReason,
  goGetPrimeState,
  goSetBanner,
  goSetPrimeStyle,
  type ApiPrimeState,
  type ApiProfile,
  type PrimeView,
} from './goApi';
import { BANNER_SPEC, BANNERS, DECOR, FRAMES, THEME_ORDER, THEMES } from './primeConfig';
import { NameLine, PrimeHint, ProfileBanner, frameClass } from './PrimeKit';

type Props = {
  me: ApiProfile;
  onClose: () => void;
  onOpenPrime: () => void;
  onSaved: () => void;
  onNotice: (text: string, tone?: 'ok' | 'error') => void;
};

type Draft = {
  theme: string;
  frame: string;
  decor: string;
  bannerType: 'none' | 'preset' | 'custom';
  bannerPreset: string;
  customBlob: Blob | null;
  customPreview: string;
};

type Kind = 'themes' | 'frames' | 'banners' | 'decor';

const errText = (error: unknown) =>
  error && typeof error === 'object' && 'message' in error
    ? String((error as { message?: unknown }).message)
    : 'Что-то пошло не так';

// Что сейчас реально видят другие: считает сервер, поэтому сравнение идёт с ним, а не с сырыми настройками.
function baseOf(state: ApiPrimeState) {
  const view = state.view;

  return {
    theme: view.theme,
    frame: view.frame,
    decor: view.decor,
    bannerType: (view.banner ? view.banner.type : 'none') as Draft['bannerType'],
    bannerPreset: view.banner ? view.banner.preset : '',
  };
}

// The built-in winter covers use the same permission, size and upload path as a custom banner.
// Preview the local file directly. Only encode it after the owner chooses Save.
async function winterCover(src: string) {
  const img = new Image();
  img.src = src;
  await img.decode();
  const canvas = document.createElement('canvas');
  const {width,height,targetBytes} = BANNER_SPEC;
  canvas.width = width;
  canvas.height = height;
  const scale = Math.max(width/img.naturalWidth,height/img.naturalHeight);
  const w = img.naturalWidth*scale, h = img.naturalHeight*scale;
  const ctx=canvas.getContext('2d');
  if (!ctx) throw new Error('Не удалось подготовить баннер');
  ctx.drawImage(img,(width-w)/2,(height-h)/2,w,h);
  for (const q of [.94,.85,.75]) {
    const blob = await new Promise<Blob|null>(resolve=>canvas.toBlob(resolve,'image/jpeg',q));
    if (blob && blob.size <= targetBytes) return blob;
  }
  throw new Error('Не удалось сжать баннер');
}

// ---------- кадрирование баннера ----------

function BannerCropper({
  file,
  onCancel,
  onDone,
}: {
  file: File;
  onCancel: () => void;
  onDone: (blob: Blob) => void;
}) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const bmpRef = useRef<ImageBitmap | null>(null);
  const dragRef = useRef<{ x: number; y: number; ox: number; oy: number } | null>(null);

  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');
  const [width, setWidth] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [busy, setBusy] = useState(false);

  const height = Math.round((width * BANNER_SPEC.height) / BANNER_SPEC.width);

  useEffect(() => {
    let cancelled = false;

    createImageBitmap(file)
      .then((bmp) => {
        if (cancelled) {
          bmp.close();
          return;
        }

        bmpRef.current = bmp;
        setReady(true);
      })
      .catch(() => setError('Не удалось прочитать изображение. Выбери JPEG, PNG или WebP'));

    return () => {
      cancelled = true;
      bmpRef.current?.close();
      bmpRef.current = null;
    };
  }, [file]);

  useEffect(() => {
    const node = wrapRef.current;

    if (!node) return undefined;

    const measure = () => setWidth(node.clientWidth);

    measure();

    window.addEventListener('resize', measure);

    return () => window.removeEventListener('resize', measure);
  }, []);

  // Геометрия: изображение всегда покрывает рамку, зум от 1 до 3.
  const geometry = useCallback(
    (w: number, h: number, z: number, o: { x: number; y: number }) => {
      const bmp = bmpRef.current;

      if (!bmp || !w || !h) return null;

      const base = Math.max(w / bmp.width, h / bmp.height);
      const dw = bmp.width * base * z;
      const dh = bmp.height * base * z;
      const maxX = Math.max(0, (dw - w) / 2);
      const maxY = Math.max(0, (dh - h) / 2);
      const x = Math.min(maxX, Math.max(-maxX, o.x));
      const y = Math.min(maxY, Math.max(-maxY, o.y));

      return { dw, dh, x, y, left: w / 2 - dw / 2 + x, top: h / 2 - dh / 2 + y };
    },
    []
  );

  useEffect(() => {
    const canvas = canvasRef.current;
    const bmp = bmpRef.current;
    const g = geometry(width, height, zoom, offset);

    if (!canvas || !bmp || !g) return;

    const ratio = Math.min(2, window.devicePixelRatio || 1);

    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);

    const ctx = canvas.getContext('2d');

    if (!ctx) return;

    ctx.scale(ratio, ratio);
    ctx.drawImage(bmp, g.left, g.top, g.dw, g.dh);
  }, [ready, width, height, zoom, offset, geometry]);

  const down = (event: PointerEvent<HTMLCanvasElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = { x: event.clientX, y: event.clientY, ox: offset.x, oy: offset.y };
  };

  const move = (event: PointerEvent<HTMLCanvasElement>) => {
    const drag = dragRef.current;

    if (!drag) return;

    const g = geometry(width, height, zoom, {
      x: drag.ox + event.clientX - drag.x,
      y: drag.oy + event.clientY - drag.y,
    });

    if (g) setOffset({ x: g.x, y: g.y });
  };

  const up = () => {
    dragRef.current = null;
  };

  const changeZoom = (value: number) => {
    setZoom(value);

    const g = geometry(width, height, value, offset);

    if (g) setOffset({ x: g.x, y: g.y });
  };

  // Итоговое изображение 16:5. Качество снижается, пока файл не станет достаточно лёгким.
  const confirm = async () => {
    const bmp = bmpRef.current;
    const g = geometry(width, height, zoom, offset);

    if (!bmp || !g) return;

    setBusy(true);

    try {
      const out = document.createElement('canvas');

      out.width = BANNER_SPEC.width;
      out.height = BANNER_SPEC.height;

      const k = BANNER_SPEC.width / width;
      const ctx = out.getContext('2d');

      if (!ctx) throw new Error('canvas');

      ctx.drawImage(bmp, g.left * k, g.top * k, g.dw * k, g.dh * k);

      let blob: Blob | null = null;

      for (const quality of [0.88, 0.78, 0.68, 0.58]) {
        blob = await new Promise<Blob | null>((resolve) =>
          out.toBlob(resolve, 'image/jpeg', quality)
        );

        if (blob && blob.size <= BANNER_SPEC.targetBytes) break;
      }

      if (!blob) throw new Error('blob');

      onDone(blob);
    } catch {
      setError('Не удалось подготовить изображение');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="studio-crop">
      <div className="studio-crop-frame" ref={wrapRef} data-no-back-swipe>
        {error ? (
          <p className="prime-muted studio-crop-error">{error}</p>
        ) : (
          <canvas
            ref={canvasRef}
            style={{ width: '100%', height }}
            onPointerDown={down}
            onPointerMove={move}
            onPointerUp={up}
            onPointerCancel={up}
            aria-label="Перетащи изображение, чтобы выбрать положение"
          />
        )}
      </div>

      <label className="studio-zoom">
        Масштаб
        <input
          type="range"
          min={1}
          max={3}
          step={0.01}
          value={zoom}
          onChange={(event) => changeZoom(Number(event.target.value))}
          disabled={!ready || Boolean(error)}
        />
      </label>

      <div className="studio-row">
        <button className="ig-btn" type="button" onClick={onCancel} disabled={busy}>
          Отмена
        </button>

        <button
          className="ig-btn ig-btn-accent"
          type="button"
          onClick={() => void confirm()}
          disabled={!ready || Boolean(error) || busy}
        >
          Использовать
        </button>
      </div>
    </div>
  );
}

// ---------- студия ----------

export default function PrimeStudio({ me, onClose, onOpenPrime, onSaved, onNotice }: Props) {
  const [state, setState] = useState<ApiPrimeState | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [cropFile, setCropFile] = useState<File | null>(null);
  const [tab, setTab] = useState<'preset' | 'custom'>('preset');
  const [busy, setBusy] = useState(false);
  const [showHint, setShowHint] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const previewUrlRef = useRef('');

  const load = useCallback(async () => {
    try {
      const next = await goGetPrimeState();

      setState(next);

      const base = baseOf(next);

      setDraft({ ...base, customBlob: null, customPreview: '' });

      setTab(base.bannerType === 'custom' ? 'custom' : 'preset');
    } catch (error) {
      onNotice(errText(error), 'error');
    }
  }, [onNotice]);

  useEffect(() => {
    void load();

    return () => {
      if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    };
  }, [load]);

  const {enabled:winter}=useWinter();
  const selectedWinter = draft?.bannerType==='custom' && snowCovers.find(cover=>cover.src===draft.customPreview);
  const active = state?.tier === 'prime';
  const isFounder = Boolean(state && state.founder.number > 0);

  const accessOf = useCallback(
    (kind: Kind, id: string) => {
      const found = state?.collections.find((collection) => collection[kind].includes(id));

      return found ? found.access : 'free';
    },
    [state]
  );

  const locked = useCallback(
    (kind: Kind, id: string) => {
      const access = accessOf(kind, id);

      return (access === 'prime' && !active) || (access === 'founder' && !isFounder);
    },
    [accessOf, active, isFounder]
  );

  const savedUrl = state?.view.banner?.type === 'custom' ? state.view.banner.url : '';

  const preview: PrimeView | null = useMemo(() => {
    if (!state || !draft) return null;

    const banner =
      draft.bannerType === 'preset' && draft.bannerPreset
        ? { type: 'preset' as const, preset: draft.bannerPreset, url: '' }
        : draft.bannerType === 'custom' && (draft.customPreview || savedUrl)
          ? { type: 'custom' as const, preset: '', url: draft.customPreview || savedUrl }
          : null;

    return {
      active: true,
      founderNo: state.founder.number,
      theme: draft.theme,
      frame: draft.frame,
      decor: draft.decor,
      banner,
      spotlight: false,
    };
  }, [state, draft, savedUrl]);

  const patch = (changes: Partial<Draft>) => {
    setShowHint('');
    setDraft((old) => (old ? { ...old, ...changes } : old));
  };

  const pickFile = (file: File | undefined) => {
    if (fileRef.current) fileRef.current.value = '';

    if (!file) return;

    if (!BANNER_SPEC.types.includes(file.type)) {
      onNotice('Нужен файл JPEG, PNG или WebP');
      return;
    }

    if (file.size > BANNER_SPEC.maxInputBytes) {
      onNotice('Файл слишком большой. Выбери изображение до 12 МБ');
      return;
    }

    setCropFile(file);
  };

  const cropped = (blob: Blob) => {
    if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);

    previewUrlRef.current = URL.createObjectURL(blob);

    patch({ bannerType: 'custom', customBlob: blob, customPreview: previewUrlRef.current });
    setCropFile(null);
  };

  const save = async () => {
    if (!state || !draft || busy) return;

    const style = baseOf(state);

    // Платное оформление без подписки не сохраняется — объясняем, но не блокируем экран.
    const needsPrime =
      (draft.theme !== style.theme && locked('themes', draft.theme)) ||
      (draft.frame !== style.frame && locked('frames', draft.frame)) ||
      (draft.decor !== style.decor && locked('decor', draft.decor)) ||
      (draft.bannerType === 'preset' && locked('banners', draft.bannerPreset)) ||
      Boolean(draft.customBlob || selectedWinter);

    if (needsPrime && !active) {
      setShowHint('Оформление можно примерить, а сохранить — в GO-PRIME.');
      return;
    }

    setBusy(true);

    let uploadedRef: ReturnType<typeof storageRef> | null = null;

    try {
      const upload = selectedWinter ? await winterCover(selectedWinter.src) : draft.customBlob;
      const body: Parameters<typeof goSetPrimeStyle>[0] = {};

      if (draft.theme !== style.theme) body.theme = draft.theme;
      if (draft.frame !== style.frame) body.frame = draft.frame;
      if (draft.decor !== style.decor) body.decor = draft.decor;

      if (!upload) {
        if (draft.bannerType === 'none' && style.bannerType !== 'none') {
          body.bannerType = 'none';
        } else if (
          draft.bannerType === 'preset' &&
          (style.bannerType !== 'preset' || style.bannerPreset !== draft.bannerPreset)
        ) {
          body.bannerType = 'preset';
          body.bannerPreset = draft.bannerPreset;
        }
      }

      if (Object.keys(body).length) await goSetPrimeStyle(body);

      if (upload) {
        if (!storage) throw new Error('Хранилище недоступно');

        uploadedRef = storageRef(storage, `profilePhotos/${me.uid}/banners/${Date.now()}.jpg`);

        const uploaded = await uploadBytes(uploadedRef, upload, {
          contentType: 'image/jpeg',
          cacheControl: 'public,max-age=31536000,immutable',
        });

        const url = await getDownloadURL(uploaded.ref);

        await goSetBanner({ url });

        uploadedRef = null;
      }

      onNotice('Оформление сохранено');
      onSaved();
      await load();
    } catch (error) {
      // Загруженный, но не принятый сервером файл убираем сами.
      if (uploadedRef) {
        try {
          await deleteObject(uploadedRef);
        } catch {
          // Файл мог не успеть загрузиться.
        }
      }

      if (errorReason(error) === 'prime_required') {
        setShowHint('Подписка GO-PRIME не активна, поэтому оформление не сохранено.');
      } else {
        onNotice(`Не удалось сохранить: ${errText(error)}`);
      }
    } finally {
      setBusy(false);
    }
  };

  const base = state ? baseOf(state) : null;

  const dirty =
    Boolean(base && draft) &&
    (draft!.theme !== base!.theme ||
      draft!.frame !== base!.frame ||
      draft!.decor !== base!.decor ||
      draft!.bannerType !== base!.bannerType ||
      (draft!.bannerType === 'preset' && draft!.bannerPreset !== base!.bannerPreset) ||
      Boolean(draft!.customBlob || selectedWinter));

  const themeIds = state
    ? THEME_ORDER.filter((id) => state.collections.some((c) => c.themes.includes(id)))
    : [];

  const frameIds = state ? Object.keys(FRAMES).filter((id) => state.collections.some((c) => c.frames.includes(id))) : [];
  const decorIds = state ? Object.keys(DECOR).filter((id) => state.collections.some((c) => c.decor.includes(id))) : [];
  const bannerIds = state ? Object.keys(BANNERS).filter((id) => state.collections.some((c) => c.banners.includes(id))) : [];

  return (
    <div className="fs-screen prime-page" role="dialog" aria-modal="true" aria-label="Оформление профиля">
      <button className="fs-back" onClick={onClose} aria-label="Назад">
        <ChevronLeft size={22} />
      </button>

      <input
        ref={fileRef}
        className="visually-hidden-input"
        type="file"
        accept="image/jpeg,image/png,image/webp"
        onChange={(event) => pickFile(event.target.files?.[0])}
      />

      <div className="fs-inner prime-inner">
        <header className="studio-head">
          <h1 className="prime-h1">Оформление профиля</h1>
          <p className="prime-muted">{state&&!active?'Примерь обложку. Для сохранения своего баннера нужен GO-PRIME.':'Всё можно примерить до сохранения.'}</p>
        </header>

        {!state || !draft || !preview ? (
          <p className="prime-muted">Загружаем…</p>
        ) : (
          <>
            <div className="studio-preview" data-ptheme={preview.theme}>
              <div className={`prime-demo-card${frameClass(preview)}`}>
                {preview.banner ? <ProfileBanner banner={preview.banner} decor={preview.decor} /> :
                  <div className="pbanner" aria-hidden="true"><div className={active ? 'pf-cover-default themed' : 'pf-cover-default'}/></div>}

                <div className="prime-demo-body">
                  <span style={me ? avatarTone(me.uid,me.photoUrl) : undefined} className={`prime-demo-avatar${frameClass(preview)}`}>
                    {me.photoUrl ? (
                      <img src={me.photoUrl} alt="" decoding="async" />
                    ) : (
                      me.name.slice(0, 1).toUpperCase()
                    )}
                  </span>

                  <NameLine name={me.name} age={me.age} prime={{ active, founderNo: state.founder.number }} />

                  <small>{me.city || 'GOWEEK'}</small>
                </div>
              </div>
            </div>

            {winter && !cropFile && <section className="prime-section winter-covers">
              <h2 className="prime-h2">Зимние баннеры</h2>
              <div>
                {snowCovers.map(cover=>{
                  const chosen = Boolean(selectedWinter && cover.id===selectedWinter.id);
                  return <button key={cover.id} type="button" aria-label={cover.title}
                    aria-pressed={chosen} disabled={busy} onClick={()=>{
                      if(chosen)return;
                      setTab('preset');
                      patch({bannerType: 'custom',customBlob:null,customPreview:cover.src});
                    }}>
                    <img alt="" src={cover.src} decoding="async" />
                    {chosen && <Check size={17}/>}
                  </button>
                })}
              </div>
              <p>{selectedWinter ? selectedWinter.title : 'Выбери обложку для примерки'}</p>
            </section>}

            <section className="prime-section">
              <h2 className="prime-h2">Тема</h2>

              <div className="studio-swatches">
                {themeIds.map((id) => (
                  <button
                    key={id}
                    className={`studio-swatch${draft.theme === id ? ' on' : ''}`}
                    onClick={() => patch({ theme: id })}
                    aria-pressed={draft.theme === id}
                  >
                    <i style={{ background: THEMES[id].css }} />
                    <span>{THEMES[id].title}</span>
                    {locked('themes', id) && <Lock size={11} aria-label="Нужен GO-PRIME" />}
                  </button>
                ))}
              </div>
            </section>

            <section className="prime-section">
              <h2 className="prime-h2">Рамка и украшения</h2>

              <p className="studio-label">Рамка</p>
              <div className="studio-chips">
                {frameIds.map((id) => (
                  <button
                    key={id}
                    className={`chip${draft.frame === id ? ' on' : ''}`}
                    onClick={() => patch({ frame: id })}
                    aria-pressed={draft.frame === id}
                  >
                    {FRAMES[id].title}
                    {locked('frames', id) && <Lock size={11} />}
                  </button>
                ))}
              </div>

              <p className="studio-label">Украшения</p>
              <div className="studio-chips">
                {decorIds.map((id) => (
                  <button
                    key={id}
                    className={`chip${draft.decor === id ? ' on' : ''}`}
                    onClick={() => patch({ decor: id })}
                    aria-pressed={draft.decor === id}
                  >
                    {DECOR[id].title}
                    {locked('decor', id) && <Lock size={11} />}
                  </button>
                ))}
              </div>
            </section>

            <section className="prime-section">
              <h2 className="prime-h2">Баннер</h2>

              <div className="studio-chips">
                <button className={`chip${tab === 'preset' ? ' on' : ''}`} onClick={() => setTab('preset')}>
                  Готовые
                </button>

                <button className={`chip${tab === 'custom' ? ' on' : ''}`} onClick={() => setTab('custom')}>
                  Свой
                  {!active && <Lock size={11} />}
                </button>
              </div>

              {tab === 'preset' && (
                <div className="studio-banners">
                  {bannerIds.map((id) => (
                    <button
                      key={id}
                      className={`studio-banner${draft.bannerType === 'preset' && draft.bannerPreset === id ? ' on' : ''}`}
                      style={{ background: BANNERS[id].css }}
                      onClick={() => patch({ bannerType: 'preset', bannerPreset: id, customBlob: null })}
                      aria-label={BANNERS[id].title}
                      aria-pressed={draft.bannerType === 'preset' && draft.bannerPreset === id}
                    >
                      <span>{BANNERS[id].title}</span>
                      {locked('banners', id) && <Lock size={12} />}
                    </button>
                  ))}
                </div>
              )}

              {tab === 'custom' && !cropFile && (
                <div className="studio-upload">
                  <p className="prime-muted">
                    Лучше всего подходит изображение с пропорциями 16:5. JPEG, PNG или WebP до 12 МБ —
                    перед загрузкой оно сожмётся.
                  </p>

                  <div className="studio-row">
                    <button className="ig-btn ig-btn-accent" type="button" onClick={() => fileRef.current?.click()}>
                      <Upload size={15} />
                      {draft.customPreview || savedUrl ? 'Выбрать другое' : 'Загрузить'}
                    </button>

                    {draft.bannerType !== 'none' && (
                      <button
                        className="ig-btn"
                        type="button"
                        onClick={() => patch({ bannerType: 'none', customBlob: null, customPreview: '' })}
                      >
                        <Trash2 size={15} />
                        Убрать баннер
                      </button>
                    )}
                  </div>
                </div>
              )}

              {tab === 'custom' && cropFile && (
                <BannerCropper file={cropFile} onCancel={() => setCropFile(null)} onDone={cropped} />
              )}
            </section>

            {showHint && (
              <PrimeHint title={showHint} text="Подписка открывает все темы, рамки и свой баннер." onOpenPrime={onOpenPrime} />
            )}

            <div className="studio-save">
              <button className="prime-cta" onClick={() => void save()} disabled={!dirty || busy}>
                {busy ? 'Сохраняем…' : (
                  <>
                    <Check size={16} />
                    Сохранить оформление
                  </>
                )}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
