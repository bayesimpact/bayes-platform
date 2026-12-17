import { cn } from "cn"
import { useEffect, useId, useRef } from "react"

const C = 12
// The eight outer dots, clockwise from the top.
const RING = [
  [12, 6],
  [18, 6],
  [18, 12],
  [18, 18],
  [12, 18],
  [6, 18],
  [6, 12],
  [6, 6],
] as const
const SLOTS = [[C, C], ...RING] as const
// The logo's proportions: dots half the spacing across, links as wide as a dot, so the whole star
// is the logo itself.
const R = 1.5
const LINK = 3

export type DotGridLoaderProps = {
  className?: string
}

/**
 * The Bayes Impact loader, shared with the chat widget partners embed: the eight links of the
 * logo's star come in a random order, each drawn from either end, and stay; each dot lights with
 * a small bounce as a link reaches it; once the star is whole a sheen crosses it, the links
 * withdraw and the nine dots swap places before the next draw. People who ask for reduced motion
 * see the star, still and faint. It says nothing to a screen reader: the text beside it does.
 */
export function DotGridLoader({ className }: DotGridLoaderProps) {
  const ref = useRef<SVGSVGElement>(null)
  const id = useId().replace(/:/g, "")

  // The animation runs in the browser, outside React, on the Web Animations API.
  useEffect(() => {
    const svg = ref.current
    if (!svg || typeof svg.animate !== "function") return
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return
    return runRandomStar(svg)
  }, [])

  return (
    <svg
      ref={ref}
      aria-hidden="true"
      viewBox="0 0 24 24"
      overflow="visible"
      className={cn("chat-star size-4 shrink-0 text-primary", className)}
    >
      <defs>
        <linearGradient id={`${id}g`} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="8" y2="8">
          <stop offset="0" stopColor="#fff" stopOpacity="0" />
          <stop offset=".5" stopColor="#fff" stopOpacity=".9" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
        <mask id={`${id}m`} maskUnits="userSpaceOnUse" x="0" y="0" width="24" height="24">
          {RING.map(([x, y]) => (
            <line
              key={`${x}-${y}`}
              x1={C}
              y1={C}
              x2={x}
              y2={y}
              stroke="#fff"
              strokeWidth={LINK + 0.2}
              strokeLinecap="round"
            />
          ))}
          {SLOTS.map(([x, y]) => (
            <circle key={`${x}-${y}`} cx={x} cy={y} r={R + 0.3} fill="#fff" />
          ))}
        </mask>
      </defs>
      <g>
        {RING.map(([x, y]) => (
          <line
            key={`${x}-${y}`}
            className="chat-star-link"
            x1={C}
            y1={C}
            x2={x}
            y2={y}
            pathLength={1}
            stroke="currentColor"
            strokeWidth={LINK}
            strokeLinecap="round"
          />
        ))}
      </g>
      {SLOTS.map(([x, y], slot) => (
        <circle
          key={`${x}-${y}`}
          className={slot ? "chat-star-dot" : "chat-star-dot chat-star-centre"}
          cx={x}
          cy={y}
          r={R}
          fill="currentColor"
        />
      ))}
      <g mask={`url(#${id}m)`} pointerEvents="none">
        <rect
          className="chat-star-sheen"
          x="-8"
          y="-8"
          width="8"
          height="8"
          fill={`url(#${id}g)`}
          transform="scale(4) translate(-1 -1)"
          opacity="0"
        />
      </g>
    </svg>
  )
}

/** Runs the loader's cycle with the Web Animations API; returns the function that stops it. */
function runRandomStar(svg: SVGSVGElement): () => void {
  const links = [...svg.querySelectorAll<SVGLineElement>(".chat-star-link")]
  const dots = [...svg.querySelectorAll<SVGCircleElement>(".chat-star-dot")]
  const [centre, ...ring] = dots
  const band = svg.querySelector<SVGRectElement>(".chat-star-sheen")
  if (!centre) return () => {}
  svg.classList.add("chat-star--js")
  let stopped = false
  let timer = 0
  const running = new Set<Animation>()
  const play = (el: Element, frames: Keyframe[], opts: KeyframeAnimationOptions) => {
    const animation = el.animate(frames, {
      fill: "forwards",
      easing: "cubic-bezier(.45,0,.2,1)",
      ...opts,
    })
    running.add(animation)
    animation.finished.then(
      () => running.delete(animation),
      () => running.delete(animation),
    )
  }
  const shuffle = <T,>(items: T[]) =>
    items
      .map((item) => [Math.random(), item] as const)
      .sort((first, second) => first[0] - second[0])
      .map(([, item]) => item)
  // Up past its size, a little under, then still.
  const light = (dot: Element, delay: number) =>
    play(
      dot,
      [
        { transform: "scale(.75)", opacity: 0.45 },
        { transform: "scale(1.2)", opacity: 1, offset: 0.45 },
        { transform: "scale(.95)", opacity: 1, offset: 0.75 },
        { transform: "scale(1)", opacity: 1 },
      ],
      { duration: 550, delay, easing: "cubic-bezier(.3,.7,.4,1)" },
    )
  const reset = () => {
    for (const animation of running) animation.cancel()
    running.clear()
    for (const link of links) link.style.opacity = "0"
    for (const dot of dots) {
      dot.style.opacity = ".45"
      dot.style.transform = "scale(.75)"
    }
  }
  const cycle = () => {
    if (stopped) return
    reset()
    const step = 150
    const draw = 260
    let centreAt = Number.POSITIVE_INFINITY
    shuffle(links.map((_, linkIndex) => linkIndex)).forEach((linkIndex, order) => {
      const link = links[linkIndex]
      const dot = ring[linkIndex]
      if (!link || !dot) return
      const outward = Math.random() < 0.5
      const delay = 120 + order * step
      // Drawn from the centre (the dash starts at x1) or towards it (the dash runs backwards).
      play(
        link,
        [
          { strokeDashoffset: outward ? 1 : -1, opacity: 0.9 },
          { strokeDashoffset: 0, opacity: 0.9 },
        ],
        { duration: draw, delay },
      )
      light(dot, outward ? delay + draw * 0.8 : delay)
      centreAt = Math.min(centreAt, outward ? delay : delay + draw * 0.8)
    })
    light(centre, centreAt)
    let at = 120 + 7 * step + draw
    if (band)
      play(
        band,
        [
          { transform: "scale(4) translate(-1px, -1px)", opacity: 1 },
          { transform: "scale(4) translate(1px, 1px)", opacity: 1 },
        ],
        { duration: 650, delay: at + 80, easing: "ease-in-out" },
      )
    at += 80 + 650 + 250
    for (const link of links)
      play(
        link,
        [
          { strokeDashoffset: 0, opacity: 0.9 },
          { strokeDashoffset: 1, opacity: 0.2 },
        ],
        { duration: 300, delay: at },
      )
    at += 280
    // The dots slide to one another's places; identical, they return to their own in one frame
    // without it showing, and the next cycle starts from the plain grid.
    const places = shuffle(SLOTS.map((_, slot) => slot))
    dots.forEach((dot, slot) => {
      const [x0, y0] = SLOTS[slot] ?? [C, C]
      const [x1, y1] = SLOTS[places[slot] ?? slot] ?? [x0, y0]
      play(
        dot,
        [
          { translate: "0px 0px", opacity: 0.9 },
          { translate: `${x1 - x0}px ${y1 - y0}px`, opacity: 0.9 },
        ],
        { duration: 520, delay: at, easing: "cubic-bezier(.65,0,.35,1)" },
      )
    })
    timer = window.setTimeout(cycle, at + 560)
  }
  cycle()
  return () => {
    stopped = true
    window.clearTimeout(timer)
    for (const animation of running) animation.cancel()
    svg.classList.remove("chat-star--js")
  }
}
