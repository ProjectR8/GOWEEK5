import {
  createContext,
  memo,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react"
import { ArrowRight, Snowflake, Wind } from "lucide-react"
import LogoMark from "./LogoMark"
import { APP_LINKS } from "./links"
import { buildShareLink, readStartParam } from "./shareLinks"

const base = import.meta.env.BASE_URL
const pic = (file: string) => base + "winter/" + file + ".webp"
const reduced = window.matchMedia("(prefers-reduced-motion: reduce)")
const effectsKey = "go:winter:effects"
const seasonKey = "go:winter:enabled"

function preference(key: string) {
  try {
    return localStorage.getItem(key) !== "off"
  } catch {
    return true
  }
}
function savePreference(key: string, value: boolean) {
  try {
    localStorage.setItem(key, value ? "on" : "off")
  } catch {
    /* In-memory preference in restricted webviews. */
  }
}
const WinterContext = createContext({
  enabled: true,
  still: false,
  animate: true,
  toggle: () => {},
  toggleMotion: () => {},
})
export const useWinter = () => useContext(WinterContext)

export function WinterMode({ children }: { children: ReactNode }) {
  const [enabled, setEnabled] = useState(() => preference(seasonKey))
  const [animate, setAnimate] = useState(() => preference(effectsKey))
  const [quiet, setQuiet] = useState(reduced.matches)
  useEffect(() => {
    const sync = () => setQuiet(reduced.matches)
    reduced.addEventListener("change", sync)
    return () => reduced.removeEventListener("change", sync)
  }, [])
  const lowMemory = ((navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8) <= 2
  const still = quiet || !animate || lowMemory || (navigator.hardwareConcurrency || 4) <= 2
  useLayoutEffect(() => {
    const root = document.documentElement
    root.toggleAttribute("data-winter", enabled)
    root.toggleAttribute("data-still", still)
    return () => {
      root.removeAttribute("data-winter")
      root.removeAttribute("data-still")
    }
  }, [enabled, still])
  const toggle = () => {
    setEnabled(!enabled)
    savePreference(seasonKey, !enabled)
  }
  const toggleMotion = () => {
    setAnimate(!animate)
    savePreference(effectsKey, !animate)
  }
  return (
    <WinterContext.Provider value={{ enabled, still, animate, toggle, toggleMotion }}>
      {children}
    </WinterContext.Provider>
  )
}
export function WinterSettings() {
  const { enabled, animate, toggle, toggleMotion } = useWinter()
  return (
    <>
      <button type="button" className="push-toggle" aria-pressed={enabled} onClick={toggle}>
        <span className="settings-icon">
          <Snowflake size={17} />
        </span>
        <b>Зимнее оформление</b>
        <span className={"switch" + (enabled ? " on" : "")} aria-hidden>
          <i />
        </span>
      </button>
      {enabled && (
        <button type="button" className="push-toggle" aria-pressed={!animate} onClick={toggleMotion}>
          <span className="settings-icon">
            <Wind size={17} />
          </span>
          <b>Меньше эффектов</b>
          <span className={"switch" + (!animate ? " on" : "")} aria-hidden>
            <i />
          </span>
        </button>
      )}
    </>
  )
}

export const snowCovers = [
  { id: "midnight", title: "Новогодняя ночь", src: pic("midnight") },
  { id: "park", title: "Зимний парк", src: pic("park") },
  { id: "bridge", title: "Огни моста", src: pic("bridge") },
  { id: "ice", title: "На катке", src: base + "orbit-ice.webp" },
  { id: "cafe", title: "Вечер в кафе", src: pic("cafe") },
]
export const WinterBanner = memo(function WinterBanner({ paused = false }: { paused?: boolean }) {
  const { enabled, still } = useWinter()
  return enabled ? (
    <div className="pbanner winter-banner" aria-hidden="true">
      <img src={pic("midnight")} alt="" decoding="async" draggable={false} />
      <Snowfall zone="banner" still={still || paused} />
    </div>
  ) : null
})
export function WinterIntro({ browse, register }: { browse?: () => void; register?: () => void }) {
  const { still, enabled } = useWinter()
  const invitation = readStartParam()
  const destination = invitation && buildShareLink(invitation.kind, invitation.id)
  return (
    <main className="winter-intro">
      <div className="winter-stage">
        <div className="winter-brand">
          <LogoMark size={30} />
          GO.WEEK <span>2027</span>
        </div>
        {enabled && <StringLights long />}
        <div className="winter-photos" aria-hidden="true">
          <img alt="" src={pic("cafe")} />
          <img alt="" src={pic("bridge")} />
          <img alt="" src={base + "orbit-ice.webp"} fetchPriority="high" />
        </div>
        {enabled && <Snowfall zone="welcome" still={still} />}
        <div className="winter-copy">
          <h1>
            Куда пойдём
            <br />
            на праздниках?
          </h1>
          <p>Каток, какао или вечерняя прогулка? Смотри, кто идёт, и присоединяйся.</p>
        </div>
        <div className="winter-start">
          {browse ? (
            <button type="button" onClick={browse}>
              Смотреть встречи <ArrowRight size={20} />
            </button>
          ) : (
            <a href={destination || APP_LINKS.miniApp + "?startapp"}>
              Открыть в Telegram <ArrowRight size={20} />
            </a>
          )}
          {register && (
            <button type="button" className="winter-signup" onClick={register}>
              Создать анкету
            </button>
          )}
        </div>
      </div>
    </main>
  )
}

export const WinterDecor = memo(function WinterDecor({
  scene,
  paused = false,
}: {
  scene: "entry" | "home" | "indoor" | "prime" | "detail"
  paused?: boolean
}) {
  const { enabled, still } = useWinter()
  if (!enabled) return null
  return (
    <>
      {scene === "entry" && <StringLights long />}
      <Snowfall zone={scene === "entry" ? "welcome" : scene} still={still || paused} />
    </>
  )
})
export const WinterLights = memo(function WinterLights() {
  return useWinter().enabled ? <StringLights /> : null
})

// The two strings have different arcs. Positions are exported in the camera's
// orthographic coordinates alongside the transparent renders.
const fixtures = {
  gala: [
    [8, 24.116, 3.788, "Champagne"],
    [46, 41.675, 4.098, "Apricot"],
    [74, 47.202, 4.181, "Champagne"],
    [102, 52.428, 4.49, "Arctic"],
    [128, 50.368, 4.172, "Peach"],
    [157, 52.096, 3.854, "Champagne"],
    [187, 47.286, 4.182, "Apricot"],
    [216, 49.527, 4.077, "Arctic"],
    [245, 52.171, 3.887, "Champagne"],
    [273, 51.279, 4.783, "Apricot"],
    [303, 45.377, 4.75, "Champagne"],
    [330, 42.54, 4.318, "Arctic"],
    [359, 40.782, 4.767, "Peach"],
    [391, 26.173, 4.696, "Apricot"],
  ],
  festoon: [
    [8, 10.825, 2.342, "Champagne"],
    [39, 19.878, 3.025, "Apricot"],
    [68, 18.416, 2.529, "Champagne"],
    [97, 19.436, 2.905, "Arctic"],
    [128, 18.682, 2.195, "Peach"],
    [158, 21.555, 2.477, "Champagne"],
    [188, 24.672, 2.47, "Apricot"],
    [216, 28.01, 2.552, "Arctic"],
    [247, 26.883, 2.499, "Champagne"],
    [276, 23.277, 2.205, "Apricot"],
    [306, 20.032, 2.652, "Champagne"],
    [333, 15.577, 2.429, "Arctic"],
    [360, 14.284, 2.306, "Peach"],
    [391, 14.929, 2.726, "Apricot"],
  ],
} as const
const glowColors = {
  Champagne: "255,173,69",
  Apricot: "255,125,32",
  Arctic: "169,156,255",
  Peach: "255,88,79",
}
function StringLights({ long = false }: { long?: boolean }) {
  const key = long ? "gala" : "festoon",
    height = long ? 152 : 54
  return (
    <div className={"stringLights " + key} aria-hidden="true">
      <img src={pic(key)} alt="" draggable={false} />
      {fixtures[key].map(([x, y, r, hue], i) => (
        <i
          key={x}
          style={
            {
              left: x / 4 + "%",
              top: (y * 100) / height + "%",
              width: r * (long ? 3.5 : 4.25) + "%",
              "--lamp": glowColors[hue],
              animationDelay: -i * 1.66 + "s",
              animationDuration: 3.4 + 0.68 * (i % 4) + "s",
            } as CSSProperties
          }
        />
      ))}
    </div>
  )
}
// A small camera-space particle field. A flake travels through successive
// planes of focus. Its apparent velocity, scale and drift depend on depth.
// Sprites are prepared once, not rebuilt during animation.
function makeSoftDot(stops: number[]) {
  const stamp = document.createElement("canvas")
  stamp.width = stamp.height = 64
  const c = stamp.getContext("2d")
  if (!c) return stamp
  const radial = c.createRadialGradient(32, 32, 0, 32, 32, 32)
  stops.forEach((v, i) => radial.addColorStop(i / (stops.length - 1), "rgba(238,244,255," + v + ")"))
  c.fillStyle = radial
  c.fillRect(0, 0, 64, 64)
  return stamp
}
const spriteSet = {
  sharp: makeSoftDot([1, 1, 0.95, 0.6, 0.18, 0.04, 0]),
  soft: makeSoftDot([1, 0.83, 0.43, 0.13, 0.02, 0]),
  bokeh: makeSoftDot([0.48, 0.46, 0.43, 0.46, 0.25, 0.04, 0]),
}
let crystal: HTMLImageElement | undefined
const easeIn = (a: number, b: number, x: number) => {
  const u = Math.max(0, Math.min(1, (x - a) / (b - a)))
  return u * u * (3 - 2 * u)
}
const band = (x: number, a: number, b: number, p: number) => easeIn(a - p, a, x) * (1 - easeIn(b, b + p, x))
const wrap01 = (v: number) => v - Math.floor(v)
type Zone = "welcome" | "home" | "indoor" | "banner" | "prime" | "detail"
function Snowfall({ zone, still = false }: { zone: Zone; still?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const el = ref.current
    const c = el?.getContext("2d", { alpha: true })
    if (!el || !c) return
    const flakeArt = (crystal ??= new Image())
    if (!flakeArt.src) flakeArt.src = pic("crystal")
    const hero = zone === "welcome",
      home = zone === "home",
      small = zone === "banner" || zone === "detail" || zone === "prime",
      quiet = zone === "indoor"
    const scale = Math.min(
      window.devicePixelRatio || 1,
      quiet ? 1 : small ? 2 : window.innerWidth > 640 ? 1 : 1.6,
    )
    let w = 0,
      h = 0,
      frame = 0,
      last = -1,
      elapsed = 0,
      stopped = false,
      visible = true,
      seed = 20271230
    const rand = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
      return seed / 4294967296
    }
    const dust = hero ? 234 : home ? 196 : quiet ? 46 : small ? 61 : 64
    const count = hero ? 17 : home ? 12 : small ? 4 : 0
    const particles = Array.from({ length: dust + count }, (_, i) => {
      const star = i >= dust
      const depth = star ? 0.115 + 0.25 * rand() : rand()
      return {
        u: rand(),
        v: rand(),
        depth,
        phase: rand() * Math.PI * 2,
        rate: 0.7 + rand() * 0.63,
        spin: (rand() - 0.5) * 1.48,
        size: rand(),
        star,
      }
    }).sort((a, b) => b.depth - a.depth)
    function draw(t: number) {
      if (!c || !w || !h) return
      c.setTransform(scale, 0, 0, scale, 0, 0)
      c.clearRect(0, 0, w, h)
      const gust = Math.sin(0.69 * t) * 4.2 + Math.cos(0.43 * t) * 2.6
      const artReady = flakeArt.complete && flakeArt.naturalWidth > 0
      for (const f of particles) {
        const z = 0.52 + 1.93 * f.depth + 0.072 * Math.sin(t * 0.43 + f.phase)
        const magnification = 1 / z,
          slip = f.phase + t * f.rate
        const drift = (Math.sin(slip * 0.76) * 9 + gust + Math.sin(slip * 0.28) * 8) * magnification
        const sizeAtRest = 1 / (0.52 + 1.93 * f.depth)
        const speed = (f.star ? 32 : 42) * f.rate * sizeAtRest
        let y = wrap01(f.v + (speed * t) / (h + 60)) * (h + 60) - 30 + 3 * Math.sin(slip)
        let x = wrap01(f.u + (6 * t * sizeAtRest + drift) / (w + 72)) * (w + 72) - 36
        const py = y / h,
          px = x / w
        if (x < -23 || y < -23 || x > w + 23 || y > h + 23) continue
        const edge = Math.abs(px - 0.5)
        const center = 1 - easeIn(0.28, 0.44, edge)
        const protect = home
          ? Math.max(band(py, 0.085, 0.16, 0.04), band(py, 0.53, 0.68, 0.045), easeIn(0.78, 0.82, py)) *
            center
          : hero
            ? Math.max(band(py, 0.075, 0.137, 0.03), band(py, 0.69, 0.923, 0.06)) * center
            : quiet
              ? center
              : 0
        const fade =
          (1 - protect * 0.83) *
          (1 - (hero || home ? 0.7 * band(py, 0.333, 0.462, 0.04) * (1 - easeIn(0.2, 0.33, edge)) : 0))
        let b = fade * (0.84 + 0.16 * Math.cos(2.3 * slip))
        if (f.star && artReady) {
          const d = (small ? 7 : 13 + f.size * 10.4) * magnification
          c.save()
          c.translate(x, y)
          c.rotate(f.phase + t * f.spin)
          c.scale(0.69 + 0.31 * Math.sin(slip * 0.92), 1)
          c.globalAlpha = b * (small ? 0.5 : hero ? 0.88 : 0.73)
          c.drawImage(flakeArt, -d * 0.5, -d * 0.5, d, d)
          c.restore()
        } else {
          const near = f.depth < 0.094 && !quiet
          const size = (near ? 7 + f.size * 11 : 2.8 + f.size * 4.3) * magnification * (small ? 0.78 : 1)
          c.globalAlpha = Math.min(1, b * (quiet ? 0.46 : 1) * (near ? 0.72 : 0.9 - 0.18 * f.depth))
          const texture = near
            ? f.size > 0.62
              ? spriteSet.bokeh
              : spriteSet.soft
            : f.depth > 0.78
              ? spriteSet.soft
              : spriteSet.sharp
          c.drawImage(texture, x - size / 2, y - size / 2, size, size)
        }
      }
      c.globalAlpha = 1
    }
    function resize() {
      if (!el || stopped) return
      w = el.clientWidth
      h = el.clientHeight
      el.width = Math.round(w * scale)
      el.height = Math.round(h * scale)
      draw(elapsed)
    }
    function tick(time: number) {
      if (stopped || !visible || document.hidden || still) return
      if (last === -1) last = time
      if (time - last >= 1000 / 30 - 0.6) {
        elapsed += Math.min(0.075, (time - last) / 1000)
        last = time
        draw(elapsed)
      }
      frame = requestAnimationFrame(tick)
    }
    function play() {
      cancelAnimationFrame(frame)
      last = -1
      if (visible && !still && !stopped && !document.hidden && !quiet) frame = requestAnimationFrame(tick)
    }
    const ready = () => {
      if (!stopped) draw(elapsed)
    }
    const observer =
      !still && small && typeof IntersectionObserver !== "undefined"
        ? new IntersectionObserver(([entry]) => {
            visible = entry.isIntersecting
            play()
          })
        : undefined
    observer?.observe(el)
    const ro = new ResizeObserver(resize)
    ro.observe(el)
    resize()
    flakeArt.addEventListener("load", ready)
    document.addEventListener("visibilitychange", play)
    play()
    return () => {
      stopped = true
      observer?.disconnect()
      ro.disconnect()
      cancelAnimationFrame(frame)
      flakeArt.removeEventListener("load", ready)
      document.removeEventListener("visibilitychange", play)
    }
  }, [zone, still])
  return <canvas className={"snowFall snow-" + zone} ref={ref} aria-hidden="true" />
}
