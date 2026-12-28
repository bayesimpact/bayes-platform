// Pass this function directly to scripting.executeScript in the isolated world.
// Only packaged profiles can define rules. Never construct one from page or model output.
export function inspectPage(profile, target = null) {
  const { origin, pathname } = location
  const root = profile.path
  if (
    origin !== profile.origin ||
    !origin.startsWith("https://") ||
    !(pathname === root || pathname.startsWith(`${root}/`)) ||
    window.top !== window
  )
    return { state: "outside" }

  const visible = (node) =>
    !node.closest("[hidden],[inert],[aria-hidden=true],[aria-disabled=true],fieldset:disabled") &&
    !node.matches(":disabled") &&
    node.getClientRects().length > 0 &&
    node.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })
  const normalize = (value) =>
    value
      .slice(0, 320)
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/\s+/g, " ")
      .trim()
  const label = (node) => normalize(node.getAttribute("aria-label") || node.innerText || "")
  const signals = new Set()
  const controls = []
  const rules = profile.signals.map(([key, pattern]) => [key, new RegExp(pattern)])
  const add = (node, item) => {
    const index = controls.length
    controls.push({ index, ...item })
    // Re-check the displayed token. A stale selection must never select another time.
    if (
      target &&
      index === target.index &&
      item.time === target.time &&
      item.date === target.date &&
      item.kind === target.kind
    ) {
      node.scrollIntoView({ block: "center", behavior: "instant" })
      node.animate(
        [
          { outline: "4px solid #097457" },
          { outline: "4px solid #097457" },
          { outline: "0 solid transparent" },
        ],
        2000,
      )
      return true
    }
    return false
  }
  let found = false
  const candidates = document.querySelectorAll(
    "h1,h2,h3,legend,label,button,a[href],summary,[role=button],[role=radio],[role=alert],[role=status],p,th",
  )
  let scanned = 0
  for (const node of candidates) {
    if (++scanned > 2000 || controls.length >= 150) break
    if (!visible(node) || node.isContentEditable) continue
    const text = label(node)
    for (const [key, pattern] of rules) if (pattern.test(text)) signals.add(key)
    if (!node.matches("button,a[href],[role=button],[role=radio],label")) continue
    if (
      node.matches("label") &&
      (!node.control || node.control.disabled || node.control.type !== "radio")
    )
      continue
    if (
      node.getAttribute("aria-pressed") === "true" ||
      node.getAttribute("aria-checked") === "true"
    )
      continue
    const match = /(?:^|\s)([01]?\d|2[0-3])\s*[:h]\s*([0-5]\d)(?:\s|$)/.exec(text)
    if (!match || /(?:\d\s*[:h]\s*\d\d).*\d\s*[:h]\s*\d\d/.test(text)) continue
    const date = /(?:^|\D)(0?[1-9]|[12]\d|3[01])[/.-](0?[1-9]|1[012])(?:[/.-](20\d\d))?(?!\d)/.exec(
      text,
    )
    found =
      add(node, {
        kind: "time",
        time: `${match[1].padStart(2, "0")}:${match[2]}`,
        date: date ? [date[1], date[2], date[3]].filter(Boolean).join("/") : "",
      }) || found
  }
  if (target) return { state: found ? "shown" : "stale" }
  return {
    state: "ready",
    signals: [...signals],
    controls,
    partial: scanned > 2000 || controls.length >= 150,
  }
}

// The panel never gets page text, input values, URLs, cookies or a DOM handle.
export async function inspectTab(browser, tabId, profile, target = null) {
  const [tab] = await browser.tabs.query({ active: true, currentWindow: true })
  if (!tab || tab.id !== tabId || !tab.url || new URL(tab.url).origin !== profile.origin)
    return { state: "outside" }
  const [frame] = await browser.scripting.executeScript({
    target: { tabId, frameIds: [0] },
    world: "ISOLATED",
    func: inspectPage,
    args: [profile, target],
  })
  return frame?.result ?? { state: "outside" }
}
