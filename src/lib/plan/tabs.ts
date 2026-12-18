import type { Tab } from "../../ui/TabBar"
import type { KeyValueStore } from "./trips"

export const tabOrder: Tab[] = ["plan", "saved", "status", "city", "play", "lines", "help"]
export const optionalTabs = ["city", "play", "lines"] as const
export type OptionalTab = (typeof optionalTabs)[number]

const KEY = "dms-tabs"

export function isOptionalTab(tab: Tab): tab is OptionalTab {
  return (optionalTabs as readonly string[]).includes(tab)
}

/** Optional tabs the person turned on. Every optional tab is hidden by default. */
export function readShownTabs(store: KeyValueStore): Set<OptionalTab> {
  try {
    const raw = store.getItem(KEY)
    if (!raw) return new Set()
    const parsed = JSON.parse(raw) as unknown
    if (!Array.isArray(parsed)) return new Set()
    return new Set(optionalTabs.filter((tab) => parsed.includes(tab)))
  } catch {
    return new Set()
  }
}

export function toggleShownTab(store: KeyValueStore, tab: OptionalTab): Set<OptionalTab> {
  const next = readShownTabs(store)
  if (next.has(tab)) next.delete(tab)
  else next.add(tab)
  if (next.size === 0) store.removeItem(KEY)
  else store.setItem(KEY, JSON.stringify(optionalTabs.filter((item) => next.has(item))))
  return new Set(optionalTabs.filter((item) => next.has(item)))
}

export function clearShownTabs(store: KeyValueStore): void {
  store.removeItem(KEY)
}

/** The open tab stays in the bar so a link into a hidden screen still marks where you are. */
export function visibleTabs(shown: ReadonlySet<OptionalTab>, current: Tab): Tab[] {
  return tabOrder.filter((tab) => !isOptionalTab(tab) || shown.has(tab) || tab === current)
}
