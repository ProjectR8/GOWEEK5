import { useState } from 'react';
import { Check, CheckCheck, ChevronRight, Gem, Layers, LockKeyhole, PanelsTopLeft } from 'lucide-react';
import { tick } from './haptics';
import { palettes, type Appearance, type Palette } from './useAppearance';
import './themePicker.css';

// Small vector landscapes. The sky, message fills and accents use the same
// CSS tokens as the full-size UI. No external images or animation loops.
function Landscape({ id }: { id: Palette }) {
  return (
    <svg className="theme-land" viewBox="0 0 120 68" fill="none" aria-hidden="true" focusable="false">
      {id === 'aurora' && <>
        <path d="M-5 41 Q32 42 57 19 T125 16 L125 75 H-5Z" fill="#ccaaff" opacity=".21"/>
        <path d="M-5 54 Q25 16 72 33 T125 23 V70 H-5Z" fill="#351981" opacity=".52"/>
        <path d="M-5 53 C27 56 70 -12 130 23 M-5 48 C27 53 73 -18 130 23" stroke="#ffdefb" opacity=".44" strokeWidth=".7"/>
        {[16, 36, 48, 65, 92, 102].map((x,i) => <circle key={x} cx={x} cy={[15,30,7,27,38,19][i]} r={i%2 ? 1 : .65} fill="white"/>)}
        <path d="M26 7 Q27 17 35 17 Q27 18 26 27 Q25 18 17 17 Q25 16 26 7" fill="#fff5ff"/>
      </>}
      {id === 'graphite' && <>
        <path d="M45 8A16 16 0 1 0 64 30A19 19 0 0 1 45 8Z" fill="#eef1f4"/>
        <path d="M-5 54 25 36 42 42 74 28 130 44 V72 H-5Z" fill="#45484e"/>
        <path d="M-5 61 43 48 73 53 95 43 130 54 V72 H-5Z" fill="#242529"/>
      </>}
      {id === 'lagoon' && <>
        <circle cx="35" cy="21" r="11" fill="#a2ffe9" opacity=".8"/>
        {[0, 9, 18, 27].map((y,i) => <path key={y} transform={'translate(0 '+y+')'}
          d="M-4 30 C32 8 45 48 80 25 Q102 11 124 23 V70 H-4Z" fill={['#098d9b','#096b8e','#064662','#092b48'][i]} stroke="#a4faff" strokeWidth=".65"/>)}
      </>}
      {id === 'sunset' && <>
        <circle cx="57" cy="30" r="21" fill="#ffe4a8"/>
        <path d="M-3 20 38 38 94 27 123 31 V70 H-3Z" fill="#723348"/>
        <path d="M-3 42 Q15 37 61 40 T123 38 V70 H-3Z" fill="#421e37"/>
        <path d="M38 40h36m-23 4h13m-22 4h17m-3 4h8m-14 3h7" stroke="#ffc79b" strokeWidth="1.5" strokeLinecap="round"/>
      </>}
      {id === 'pine' && <>
        <circle cx="70" cy="18" r="12" fill="#daffdd" opacity=".75"/>
        <path d="M-4 12 50 35 125 23 V69 H-4Z" fill="#28665b"/>
        {[2, 20, 33, 54, 72, 92, 115].map((x,i)=><path key={x}
          d="M0 0 -7 17 -4 16 -12 29 -7 28 -17 44 H17 L7 28 12 29 4 16 7 17Z"
          transform={'translate('+x+' '+[29,7,22,32,28,21,6][i]+')'} fill={i%2?'#0c312b':'#124339'}/>)}
        <path d="M-4 44 62 57 125 41 V72 H-4Z" fill="#0b2623"/>
      </>}
      {id === 'onyx' && <>
        {Array.from({ length: 10 }, (_,i) => <path key={i} d={'M-8 '+(34+i*2.7)+' C36 '+(88-i*5)+' 72 '+(i*6-18)+' 129 '+(19+i*2.3)}
          stroke="#ffdb92" strokeWidth={i===2?1.15:.45} opacity={.88-i*.06}/>)}
        <path d="M34 6 36 15 44 17 36 19 34 28 32 19 24 17 32 15Z" fill="#ffdfa1"/>
      </>}
    </svg>
  );
}

function Sample({ id }: { id: Palette }) {
  return (
    <div className="theme-sample" data-palette={id} aria-hidden="true">
      <div>На каток в семь? <time>16:20</time></div>
      <div>Да, встречаемся у входа! <time>16:21 <CheckCheck size={14}/></time></div>
    </div>
  );
}

export function ThemePicker({ appearance, compact = false, onPrime }: {
  appearance: Appearance;
  compact?: boolean;
  onPrime?: () => void;
}) {
  const { current, prime, choose, temporary } = appearance;
  const [inspect, setInspect] = useState(false);
  const previewOnly = inspect && !prime;
  const selected = previewOnly ? 'onyx' : current;
  const title = palettes.find(p => p.id === selected)!.title;
  return (
    <section className={'theme-picker' + (compact ? ' compact' : '')} aria-label="Тема приложения">
      <div className="theme-caption">
        <h2>Тема приложения</h2>
        <span aria-live="polite">{previewOnly ? 'Примерка' : title}</span>
      </div>
      {(!compact || previewOnly) && <Sample id={selected}/>}
      <div className="theme-grid" role="group" aria-label="Выбери тему">
        {palettes.map(({ id, title }) => {
          const locked = !prime && id === 'onyx';
          return <button key={id} type="button" className="theme-choice" data-palette={id}
            aria-label={title + (locked ? ', предпросмотр GO-PRIME' : '')} aria-pressed={id === current}
            data-preview={locked && previewOnly || undefined}
            onClick={() => {
              tick();
              setInspect(locked && !previewOnly);
              if (!locked) choose(id);
            }}>
            <span className="theme-art">
              <Landscape id={id}/>
              {current === id ? <i><Check size={13} strokeWidth={3.2}/></i> :
                locked ? <i className="theme-lock"><LockKeyhole size={12}/></i> : null}
            </span>
            <span>{title}</span>
          </button>;
        })}
      </div>
      <div className="theme-feedback" role="status">
        {previewOnly ? <>
          <span>«Оникс» доступен с GO-PRIME.</span>
          {onPrime && <button type="button" onClick={onPrime}><Gem size={15}/>О GO-PRIME<ChevronRight size={16}/></button>}
        </> : temporary ? 'Тема действует до закрытия приложения.' :
          compact ? 'Потом можно поменять в настройках.' : 'Тему видишь только ты на этом устройстве.'}
      </div>
    </section>
  );
}

export default function AppearancePanel({ appearance, onStudio, onPrime }: {
  appearance: Appearance;
  onStudio: () => void;
  onPrime: () => void;
}) {
  return <>
    <ThemePicker appearance={appearance} onPrime={onPrime}/>
    <button type="button" className="material-switch" role="switch" aria-checked={appearance.glass}
      aria-label="Жидкое стекло" aria-describedby="material-summary"
      onClick={() => { tick(); appearance.toggleGlass(); }}>
      <Layers size={22} aria-hidden="true"/>
      <span><b>Жидкое стекло</b>
        <span id="material-summary">{appearance.glass ? 'Размытие и блики при касании' : 'Непрозрачные панели без бликов'}</span>
      </span>
      <i aria-hidden="true"/>
    </button>
    {appearance.glassTemporary && <p className="theme-feedback" role="status">Настройка действует до закрытия приложения.</p>}
    <button className="theme-studio" type="button" onClick={onStudio}>
      <PanelsTopLeft size={22} />
      <span><b>Оформление профиля</b><span>Баннер, рамка и украшения</span></span>
      <ChevronRight size={20}/>
    </button>
  </>;
}
