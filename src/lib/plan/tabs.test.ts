import { describe, expect, it } from "vitest"
import { clearShownTabs, readShownTabs, toggleShownTab, visibleTabs } from "./tabs"
import type { KeyValueStore } from "./trips"

function memory(): KeyValueStore {
  const data = new Map<string, string>()
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value)
    },
    removeItem: (key) => {
      data.delete(key)
    },
  }
}

describe("optional tabs", () => {
  it("hides Play, City, and Lines until they are turned on", () => {
    expect([...readShownTabs(memory())]).toEqual([])
  })

  it("turns a tab on and off again", () => {
    const store = memory()
    expect([...toggleShownTab(store, "city")]).toEqual(["city"])
    expect([...readShownTabs(store)]).toEqual(["city"])
    expect([...toggleShownTab(store, "city")]).toEqual([])
    expect([...readShownTabs(store)]).toEqual([])
  })

  it("ignores stored names that are not optional tabs", () => {
    const store = memory()
    store.setItem("dms-tabs", JSON.stringify(["lines", "plan", "nope", 4]))
    expect([...readShownTabs(store)]).toEqual(["lines"])
  })

  it("survives a broken stored value", () => {
    const store = memory()
    store.setItem("dms-tabs", "{")
    expect([...readShownTabs(store)]).toEqual([])
  })

  it("clears the stored choice", () => {
    const store = memory()
    toggleShownTab(store, "play")
    clearShownTabs(store)
    expect([...readShownTabs(store)]).toEqual([])
  })

  it("keeps tab order and shows a hidden tab while it is open", () => {
    expect(visibleTabs(new Set(), "plan")).toEqual(["plan", "saved", "status", "help"])
    expect(visibleTabs(new Set(["lines", "play"]), "plan")).toEqual(["plan", "saved", "status", "play", "lines", "help"])
    expect(visibleTabs(new Set(), "city")).toEqual(["plan", "saved", "status", "city", "help"])
  })
})
