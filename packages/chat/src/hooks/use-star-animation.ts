import { useMediaQuery } from "@bayes-platform/frontend-lib"
import { type RefObject, useEffect } from "react"

/** The slots of the loader's nine dots: the centre, then the ring, clockwise from the top. */
export type DotSlots = readonly (readonly [number, number])[]

/**
 * Runs the cycle of the Bayes Impact loader on its SVG, with the Web Animations API, unless the
 * person asks for reduced motion, which leaves the star still. The SVG holds lines (the links of
 * the star, in the order of the ring), circles (the dots, the centre first) and one rect (the
 * sheen).
 */
export function useStarAnimation(ref: RefObject<SVGSVGElement | null>, slots: DotSlots) {
  const isReducedMotion = useMediaQuery("(prefers-reduced-motion: reduce)")

  // The animation runs in the browser, outside React, on the Web Animations API.
  useEffect(() => {
    const svg = ref.current
    if (!svg || isReducedMotion || typeof svg.animate !== "function") return
    return runRandomStar(svg, slots)
  }, [ref, slots, isReducedMotion])
}

/** Runs the loader's cycle; returns the function that stops it. */
function runRandomStar(svg: SVGSVGElement, slots: DotSlots): () => void {
  const links = [...svg.querySelectorAll<SVGLineElement>("line[pathLength]")]
  const dots = [...svg.querySelectorAll<SVGCircleElement>(":scope > circle")]
  const [centre, ...ring] = dots
  const band = svg.querySelector<SVGRectElement>("rect")
  if (!centre) return () => {}
  let stopped = false
  let timer = 0
  const running = new Set<Animation>()
  const play = (element: Element, frames: Keyframe[], options: KeyframeAnimationOptions) => {
    const animation = element.animate(frames, {
      fill: "forwards",
      easing: "cubic-bezier(.45,0,.2,1)",
      ...options,
    })
    running.add(animation)
    animation.finished.then(
      () => running.delete(animation),
      () => running.delete(animation),
    )
  }
  const shuffle = <T>(items: T[]) =>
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
  // Each cycle starts from the plain grid: the links hidden, the dots small and faint. These are
  // the animation's own states, set on the elements as the animations leave them.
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
    const places = shuffle(slots.map((_, slot) => slot))
    dots.forEach((dot, slot) => {
      const [fromX, fromY] = slots[slot] ?? [0, 0]
      const [toX, toY] = slots[places[slot] ?? slot] ?? [fromX, fromY]
      play(
        dot,
        [
          { translate: "0px 0px", opacity: 0.9 },
          { translate: `${toX - fromX}px ${toY - fromY}px`, opacity: 0.9 },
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
    // The still star comes back, as when reduced motion is asked for while the loader runs.
    for (const element of [...links, ...dots]) {
      element.style.opacity = ""
      element.style.transform = ""
    }
  }
}
