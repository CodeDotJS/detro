import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"
import { copy } from "../../i18n/copy"
import { normalizeJourney } from "../dmrc/normalize"
import firstLastRiKg from "../../../tests/fixtures/dmrc/first-last-ri-kg.json"
import routeFareRemoved from "../../../tests/fixtures/dmrc/route-ri-kg.fare-removed.json"
import routeRiKg from "../../../tests/fixtures/dmrc/route-ri-kg.json"
import routeRiRck from "../../../tests/fixtures/dmrc/route-ri-rck.json"
import { journeySteps } from "../transit/present"
import { HelpView } from "../../ui/HelpView"
import { PlayView } from "../../ui/PlayView"
import { PlanView } from "../../ui/PlanView"
import { SavedView } from "../../ui/SavedView"
import { SignalMark, TabBar } from "../../ui/TabBar"
import { loadSnapshot } from "../dmrc/snapshot"
import coordinatesFile from "../../../data/en/coordinates.json"
import platformsFile from "../../../data/en/platforms.json"
import { PlayQuiz } from "../../ui/PlayQuiz"
import { buildGameNetwork } from "../play/network"
import { platformQuestions, type PlatformTable } from "../play/platform"
import { emptyPlayProgress } from "../play/progress"
import { mulberry32 } from "../play/rng"

const network = buildGameNetwork(
  loadSnapshot().lines,
  (coordinatesFile as { stations: Record<string, { lat: number; lng: number }> }).stations,
)
const platformTable = (platformsFile as { stations: PlatformTable }).stations
import { createPlanState, planReducer, routeBlockReason } from "./state"

describe("station selection", () => {
  it("stores the chosen station code and ignores an unknown one", () => {
    let state = planReducer(createPlanState(), { type: "focus", field: "from" })
    state = planReducer(state, { type: "type", field: "from", query: "Rith" })
    state = planReducer(state, {
      type: "suggestions",
      field: "from",
      stations: [
        { code: "RI", name: "RITHALA", lines: [] },
        { code: "RCK", name: "RAJIV CHOWK", lines: [] },
      ],
    })
    const missed = planReducer(state, { type: "select", field: "from", code: "RITHALA" })
    expect(missed.from).toBeNull()
    const selected = planReducer(state, { type: "select", field: "from", code: "RI" })
    expect(selected.from).toEqual({ code: "RI", name: "RITHALA" })
    const edited = planReducer(selected, { type: "type", field: "from", query: "RITHAL" })
    expect(edited.from).toBeNull()
  })

  it("swaps origin and destination without dropping codes", () => {
    let state = planReducer(createPlanState(), { type: "focus", field: "from" })
    state = planReducer(state, {
      type: "suggestions",
      field: "from",
      stations: [{ code: "RI", name: "RITHALA", lines: [] }],
    })
    state = planReducer(state, { type: "select", field: "from", code: "RI" })
    state = planReducer(state, { type: "focus", field: "to" })
    state = planReducer(state, {
      type: "suggestions",
      field: "to",
      stations: [{ code: "KG", name: "KASHMERE GATE", lines: [] }],
    })
    state = planReducer(state, { type: "select", field: "to", code: "KG" })
    const swapped = planReducer(state, { type: "swap" })
    expect(swapped.from).toEqual({ code: "KG", name: "KASHMERE GATE" })
    expect(swapped.to).toEqual({ code: "RI", name: "RITHALA" })
    const cleared = planReducer(swapped, { type: "clear" })
    expect(cleared).toEqual(createPlanState())
  })

  it("highlights a suggestion whose code matches the typed text", () => {
    let state = planReducer(createPlanState(), { type: "focus", field: "from" })
    state = planReducer(state, { type: "type", field: "from", query: "gnpk" })
    state = planReducer(state, {
      type: "suggestions",
      field: "from",
      stations: [
        { code: "GNPK", name: "GREEN PARK", lines: [] },
        { code: "XX", name: "SOME GNPK PLACE", lines: [] },
      ],
    })
    expect(state.highlight).toBe(0)
  })

  it("ignores suggestions for a field that is no longer active", () => {
    let state = planReducer(createPlanState(), { type: "focus", field: "from" })
    state = planReducer(state, { type: "focus", field: "to" })
    state = planReducer(state, {
      type: "suggestions",
      field: "from",
      stations: [{ code: "RI", name: "RITHALA", lines: [] }],
    })
    expect(state.suggestions).toEqual([])
    expect(state.suggestionStatus).toBe("idle")
  })

  it("asks for two different stations before a request", () => {
    const from = { code: "RI", name: "RITHALA" }
    expect(routeBlockReason(from, null, copy)).toBe(copy.needBoth)
    expect(routeBlockReason(from, from, copy)).toBe(copy.sameStation)
    expect(routeBlockReason(from, { code: "KG", name: "KASHMERE GATE" }, copy)).toBeNull()
  })
})

describe("readable steps", () => {
  it("writes a direct journey with a platform", () => {
    const result = normalizeJourney(routeRiKg, null, "2026-09-30T12:00:00.000Z")
    if (!result.ok) throw new Error("expected journey")
    expect(journeySteps(result.journey, copy)).toEqual([
      "Go to RITHALA.",
      "Take the Red Line towards SHAHEED STHAL ( NEW BUS ADDA). Platform: Platform No. 2.",
      "Travel 13 stops.",
      "Get off at KASHMERE GATE.",
    ])
  })

  it("writes the change on a two-leg journey", () => {
    const result = normalizeJourney(routeRiRck, null, "2026-09-30T12:00:00.000Z")
    if (!result.ok) throw new Error("expected journey")
    const steps = journeySteps(result.journey, copy)
    expect(steps).toContain("Change at KASHMERE GATE.")
    expect(steps).toContain(
      "Take the Yellow Line towards MILLENNIUM CITY CENTRE GURUGRAM. Platform: Platform No. 1.",
    )
    expect(steps.at(-1)).toBe("Get off at RAJIV CHOWK.")
  })

  it("omits a platform line when the leg has none", () => {
    const result = normalizeJourney(routeRiKg, null, "2026-09-30T12:00:00.000Z")
    if (!result.ok) throw new Error("expected journey")
    const journey = {
      ...result.journey,
      legs: result.journey.legs.map((leg) => ({ ...leg, platform: null })),
    }
    expect(journeySteps(journey, copy).some((step) => step.includes("Platform"))).toBe(false)
  })
})

describe("plan screen", () => {
  const handlers = {
    onLang: () => undefined,
    onType: () => undefined,
    onFocus: () => undefined,
    onSelect: () => undefined,
    onHighlight: () => undefined,
    onSwap: () => undefined,
    onSubmit: () => undefined,
  }

  it("shows the English planning controls", () => {
    const html = renderToStaticMarkup(
      <PlanView
        copy={copy}
        lang="en"
        state={createPlanState()}
        phase="idle"
        message={null}
        journey={null}
        {...handlers}
      />,
    )
    expect(html).toContain("Where do you want to go?")
    expect(html).toContain("From")
    expect(html).toContain("To")
    expect(html).toContain("Swap stations")
    expect(html).toContain("Show my route")
    expect(html).toContain("Play Taj Mahal")
    expect(html).toContain("stroke=\"var(--ink)\"")
    expect(html).not.toContain("Not an official DMRC app")
    expect(html).not.toContain("not been reviewed")
    expect(html).not.toContain("not a live planner")
  })

  it("shows the selected station line color beside From and To", () => {
    const html = renderToStaticMarkup(
      <PlanView
        copy={copy}
        lang="en"
        state={{
          ...createPlanState(),
          from: { code: "SAKT", name: "SAKET" },
          fromQuery: "SAKET",
          to: { code: "RI", name: "RITHALA" },
          toQuery: "RITHALA",
        }}
        phase="idle"
        message={null}
        journey={null}
        lines={[
          {
            code: "LN2",
            show: true,
            label: { en: { name: "Line 2", colorName: "Yellow Line", color: "#f6d71a" }, hi: { name: "Line 2", colorName: "Yellow Line", color: "#f6d71a" } },
            stations: [{ code: "SAKT", names: { en: "SAKET" } }],
          },
          {
            code: "LN1",
            show: true,
            label: { en: { name: "Line 1", colorName: "Red Line", color: "#c0282c" }, hi: { name: "Line 1", colorName: "Red Line", color: "#c0282c" } },
            stations: [{ code: "RI", names: { en: "RITHALA" } }],
          },
        ]}
        {...handlers}
      />,
    )
    expect(html).toContain("#f6d71a")
    expect(html).toContain("#c0282c")
    expect(html.indexOf("#f6d71a")).toBeLessThan(html.indexOf("#c0282c"))
  })

  it("keeps the independent notice and snapshot note on More", () => {
    const html = renderToStaticMarkup(
      <HelpView
        copy={copy}
        textSize={16}
        snapshotDate="2026-09-30"
        notice={null}
        journeyAt="2026-09-30T12:00:00.000"
        statusAt="2026-10-10 08:00:00"
        onTextSize={() => undefined}
        onClear={() => undefined}
        onDismissNotice={() => undefined}
        shownTabs={new Set()}
        onToggleTab={() => undefined}
      />,
    )
    expect(html).toContain("Not an official DMRC app")
    expect(html).not.toContain("हिन्दी")
    expect(html).toContain("not a live planner")
    expect(html).toContain("Open Status for the closed list. On Plan, Alternative is the ride via the nearest open gate.")
    expect(html).toContain("Turn on Play under Tabs to name the next stop, find where to change, pick the right platform")
    expect(html).toContain("Theme")
    expect(html).toContain("Day")
    expect(html).toContain("Theme: Day. Switch theme.")
  })

  it("names a control that removes one saved trip", () => {
    const html = renderToStaticMarkup(
      <SavedView
        copy={copy}
        lines={loadSnapshot().lines}
        lang="en"
        trips={[{ fromCode: "RI", toCode: "KG", fromName: "RITHALA", toName: "KASHMERE GATE" }]}
        onOpenTrip={() => undefined}
        onRemoveTrip={() => undefined}
      />,
    )
    expect(html).toContain("Saved")
    expect(html).toContain("RITHALA")
    expect(html).toContain("KASHMERE GATE")
    expect(html).toContain("Red Line")
    expect(html).toContain("No changes")
    expect(html).toContain('aria-label="Remove RITHALA → KASHMERE GATE"')
    expect(html).not.toContain("Where do you want to go?")
  })

  it("keeps saved trips off the plan form", () => {
    const html = renderToStaticMarkup(
      <PlanView
        copy={copy}
        lang="en"
        state={createPlanState()}
        phase="idle"
        message={null}
        journey={null}
        {...handlers}
      />,
    )
    expect(html).toContain("Where do you want to go?")
    expect(html).not.toContain("saved-list")
    expect(html).not.toContain("Save a trip from Plan")
  })

  it("hides Play, City, and Lines until More turns them on", () => {
    const html = renderToStaticMarkup(<TabBar copy={copy} tab="plan" onTab={() => undefined} shown={new Set()} />)
    expect(html).toContain('href="/"')
    expect(html).toContain('href="/status"')
    expect(html).toContain('href="/saved"')
    expect(html).toContain('href="/help"')
    expect(html).not.toContain('href="/city"')
    expect(html).not.toContain('href="/play"')
    expect(html).not.toContain('href="/lines"')
  })

  it("offers a switch for each optional tab on More", () => {
    const html = renderToStaticMarkup(
      <HelpView
        copy={copy}
        textSize={12}
        snapshotDate="2026-09-30"
        notice={null}
        journeyAt="2026-09-30 12:00"
        statusAt="2026-10-12 23:23"
        onTextSize={() => undefined}
        onClear={() => undefined}
        onDismissNotice={() => undefined}
        shownTabs={new Set(["lines"])}
        onToggleTab={() => undefined}
      />,
    )
    expect(html).toContain(copy.tabsTitle)
    expect(html.match(/role="switch"/g)?.length).toBe(3)
    expect(html).toMatch(/aria-checked="true"[^>]*>[\s\S]*?Lines/)
  })

  it("lists tabs as Plan Saved Status City Play Lines More", () => {
    const html = renderToStaticMarkup(
      <TabBar copy={copy} tab="plan" onTab={() => undefined} shown={new Set(["city", "play", "lines"])} />,
    )
    expect(html.indexOf('href="/"')).toBeGreaterThan(-1)
    expect(html.indexOf('href="/saved"')).toBeGreaterThan(html.indexOf('href="/"'))
    expect(html.indexOf('href="/status"')).toBeGreaterThan(html.indexOf('href="/saved"'))
    expect(html.indexOf('href="/city"')).toBeGreaterThan(html.indexOf('href="/status"'))
    expect(html.indexOf('href="/play"')).toBeGreaterThan(html.indexOf('href="/city"'))
    expect(html.indexOf('href="/lines"')).toBeGreaterThan(html.indexOf('href="/play"'))
    expect(html.indexOf('href="/help"')).toBeGreaterThan(html.indexOf('href="/lines"'))
    expect(html).toContain("Status")
    expect(html).toContain("Lines")
    expect(html).toContain("Play")
    expect(html).not.toContain("Online")
  })

  it("opens Play on the four games", () => {
    const snapshot = loadSnapshot()
    const html = renderToStaticMarkup(
      <PlayView
        lines={snapshot.lines}
        fetchedAt={snapshot.fetchedAt}
        progress={emptyPlayProgress()}
        onProgress={() => undefined}
        seed={21}
      />,
    )
    for (const game of ["Next stop", "Change here", "Platform", "Faster or cheaper"]) expect(html).toContain(game)
    expect(html).toMatch(/0 of \d+ platforms learned/)
    expect(html).toMatch(/0 of \d+ interchanges learned/)
    expect(html).not.toContain("Next stop: pick a line")
    expect(html).toMatch(/0 of \d+ stations stamped/)
    expect(html).toContain("Not played yet")
    expect(html).not.toContain("FOB")
    expect(html).not.toContain("Where do you want to go?")
  })

  it("asks a platform question from the saved platforms", () => {
    const questions = platformQuestions(network, platformTable, mulberry32(4))
    const html = renderToStaticMarkup(
      <PlayQuiz
        mode="platform"
        title="Platform"
        hue="#b45309"
        questions={questions}
        progress={emptyPlayProgress()}
        onProgress={() => undefined}
        onAgain={() => undefined}
        onPassport={() => undefined}
      />,
    )
    expect(html).toContain(questions[0].prompt)
    expect(html).toContain(questions[0].kicker)
    for (const choice of questions[0].choices) expect(html).toContain(choice.label)
    expect(html).toContain("3 tokens left")
    expect(html).toContain("Leave ride")
    expect(html).not.toContain("Continue")
  })

  it("asks the next stop on a ride without naming it on the track", () => {
    const snapshot = loadSnapshot()
    const ride = { lineCode: "LN3", codes: ["RCK", "BRKR", "MDHS", "PTMD"], towardsCode: "NECC", behindCode: "RKAM" }
    const html = renderToStaticMarkup(
      <PlayView
        lines={snapshot.lines}
        fetchedAt={snapshot.fetchedAt}
        progress={emptyPlayProgress()}
        onProgress={() => undefined}
        seed={21}
        startRide={ride}
      />,
    )
    expect(html).toContain("Blue Line")
    expect(html).toContain("Towards NOIDA ELECTRONIC CITY")
    expect(html).toContain("RAJIV CHOWK")
    expect(html).toContain("Next stop?")
    expect(html).toContain("Next stop towards NOIDA ELECTRONIC CITY?")
    expect(html).toContain("2 more stops")
    expect(html).toContain("3 tokens left")
    expect(html).toContain("Leave ride")
    const track = html.slice(html.indexOf("play-track"), html.indexOf("play-question"))
    expect(track).toContain("RAMAKRISHNA ASHRAM MARG")
    expect(track).toContain("Last stop")
    expect(track.indexOf("RAMAKRISHNA ASHRAM MARG")).toBeLessThan(track.indexOf("RAJIV CHOWK"))
    expect(track).not.toContain("BARAKHAMBA ROAD")
    expect(html.slice(html.indexOf("play-question"))).not.toContain("RAMAKRISHNA ASHRAM MARG")
    expect(html.slice(html.indexOf("play-question"))).toContain("BARAKHAMBA ROAD")
  })

  it("names the network status on its own mark", () => {
    expect(renderToStaticMarkup(<SignalMark copy={copy} online={true} />)).toContain("Online")
    expect(renderToStaticMarkup(<SignalMark copy={copy} online={false} />)).toContain("Offline")
  })

  it("marks the field filled from the map", () => {
    const html = renderToStaticMarkup(
      <PlanView
        copy={copy}
        lang="en"
        state={createPlanState()}
        phase="idle"
        message="SHAHEED STHAL is where you start. Now choose where you are going."
        journey={null}
        placedField="from"
        {...handlers}
      />,
    )
    expect(html).toContain("field-placed")
    expect(html).toContain("SHAHEED STHAL is where you start")
  })

  it("shows an unavailable fare instead of a number", () => {
    const result = normalizeJourney(routeFareRemoved, null, "2026-09-30T12:00:00.000Z")
    if (!result.ok) throw new Error("expected journey")
    const html = renderToStaticMarkup(
      <PlanView
        copy={copy}
        lang="en"
        state={createPlanState()}
        phase="ready"
        message={null}
        journey={result.journey}
        {...handlers}
      />,
    )
    expect(html).toContain("Fare unavailable")
    expect(html).toContain("Least distance")
    expect(html).toContain("About 26 minutes")
    expect(html).toContain("Save trip")
    expect(html).toContain('aria-pressed="false"')
    expect(html).not.toContain("₹0")
  })

  it("shows a bookmarked Saved control when this ride is already stored", () => {
    const result = normalizeJourney(routeFareRemoved, null, "2026-09-30T12:00:00.000Z")
    if (!result.ok) throw new Error("expected journey")
    const html = renderToStaticMarkup(
      <PlanView
        copy={copy}
        lang="en"
        state={createPlanState()}
        phase="ready"
        message={null}
        journey={result.journey}
        saved
        {...handlers}
      />,
    )
    expect(html).toContain("Saved")
    expect(html).toContain('aria-pressed="true"')
    expect(html).toContain("is-saved")
    expect(html).not.toContain("Save trip")
  })

  it("shows the line, direction, and platform on the timeline", () => {
    const result = normalizeJourney(routeRiKg, null, "2026-09-30T12:00:00.000Z")
    if (!result.ok) throw new Error("expected journey")
    const html = renderToStaticMarkup(
      <PlanView
        copy={copy}
        lang="en"
        state={createPlanState()}
        phase="ready"
        message={null}
        journey={result.journey}
        {...handlers}
      />,
    )
    expect(html).toContain("Red Line")
    expect(html).toContain("Towards SHAHEED STHAL ( NEW BUS ADDA)")
    expect(html).toContain("Platform No. 2")
    expect(html).toContain("13 stops")
    expect(html).toContain("Stations on this train")
    expect(html).toContain("stops-chevron")
    expect(html).not.toContain("stops in between")
    expect(html).not.toContain("Take the")
  })

  it("shows fewest changes beside least distance when the second ride differs", () => {
    const result = normalizeJourney(routeRiKg, null, "2026-09-30T12:00:00.000Z")
    if (!result.ok) throw new Error("expected journey")
    const html = renderToStaticMarkup(
      <PlanView
        copy={copy}
        lang="en"
        state={createPlanState()}
        phase="ready"
        message={null}
        journey={result.journey}
        alternate={{ ...result.journey, criterion: "fewest-changes", changes: 1, durationMinutes: 44 }}
        {...handlers}
      />,
    )
    expect(html).toContain("Least distance")
    expect(html).toContain("Fewest changes")
    expect(html).toContain("1 change")
    expect(html).toContain("About 44 minutes")
  })

  it("offers Alternative beside Least and Fewest when a closed gate has one open substitute", () => {
    const result = normalizeJourney(routeRiKg, null, "2026-09-30T12:00:00.000Z")
    if (!result.ok) throw new Error("expected journey")
    const html = renderToStaticMarkup(
      <PlanView
        copy={copy}
        lang="en"
        state={createPlanState()}
        phase="ready"
        message={null}
        journey={result.journey}
        alternate={{ ...result.journey, criterion: "fewest-changes", changes: 1, durationMinutes: 44 }}
        bypass={{ ...result.journey, originName: "PATEL CHOWK" }}
        bypassVia="Start at PATEL CHOWK"
        bypassSwap={{
          askedFrom: "RAJIV CHOWK",
          askedTo: "KASHMERE GATE",
          rideFrom: "PATEL CHOWK",
          rideTo: "KASHMERE GATE",
          replacedFrom: true,
          replacedTo: false,
        }}
        {...handlers}
      />,
    )
    expect(html).toContain("Least distance")
    expect(html).toContain("Fewest changes")
    expect(html).toContain("Alternative")
    expect(html).toContain("Start at PATEL CHOWK")
    expect(html).toContain("You asked for RAJIV CHOWK")
    expect(html).toContain("RAJIV CHOWK is closed. Begin at PATEL CHOWK instead.")
    expect(html).toContain("Begin here")
    expect(html).toContain('aria-pressed="true"')
    expect(html).toMatch(/aria-pressed="true"[^>]*>[\s\S]*Alternative/)
    expect(html).toContain("is-three")
    expect(html).not.toContain("Before on the")
    expect(html).not.toContain("After on the")
  })

  it("shows where to change on a two-line journey", () => {
    const result = normalizeJourney(routeRiRck, null, "2026-09-30T12:00:00.000Z")
    if (!result.ok) throw new Error("expected journey")
    const html = renderToStaticMarkup(
      <PlanView
        copy={copy}
        lang="en"
        state={createPlanState()}
        phase="ready"
        message={null}
        journey={result.journey}
        {...handlers}
      />,
    )
    expect(html).toContain("Change here for the Yellow Line")
    expect(html).toContain("change-note")
  })

  it("shows first and last trains from the saved pair", () => {
    const result = normalizeJourney(routeRiKg, null, "2026-09-30T12:00:00.000Z", firstLastRiKg)
    if (!result.ok) throw new Error("expected journey")
    const html = renderToStaticMarkup(
      <PlanView
        copy={copy}
        lang="en"
        state={createPlanState()}
        phase="ready"
        message={null}
        journey={result.journey}
        {...handlers}
      />,
    )
    expect(html.indexOf("Red Line")).toBeGreaterThan(-1)
    expect(html.indexOf("Red Line")).toBeLessThan(html.indexOf("Scheduled"))
    expect(html.indexOf("Fare")).toBeLessThan(html.indexOf("Scheduled"))
    expect(html).toContain("First train")
    expect(html).toContain("6:00")
    expect(html).toContain("am")
    expect(html).toContain("6:34")
    expect(html).toContain("Last train")
    expect(html).toContain("11:00")
    expect(html).toContain("pm")
    expect(html).toContain("11:25")
    expect(html).toContain("Scheduled")
    expect(html).not.toContain("06:00:02")
    expect(html).not.toContain("Leaves 06:00:02")
    expect(html).toContain("not a live departure")
  })

  it("omits first and last trains when the saved pair has none", () => {
    const result = normalizeJourney(routeRiKg, null, "2026-09-30T12:00:00.000Z")
    if (!result.ok) throw new Error("expected journey")
    const html = renderToStaticMarkup(
      <PlanView
        copy={copy}
        lang="en"
        state={createPlanState()}
        phase="ready"
        message={null}
        journey={result.journey}
        {...handlers}
      />,
    )
    expect(html).not.toContain("First train")
    expect(html).not.toContain("Last train")
  })

  it("shows a friendly no-results state", () => {
    const state = {
      ...createPlanState(),
      activeField: "from" as const,
      fromQuery: "zzzz",
      suggestionStatus: "empty" as const,
    }
    const html = renderToStaticMarkup(
      <PlanView
        copy={copy}
        lang="en"
        state={state}
        phase="idle"
        message={null}
        journey={null}
        {...handlers}
      />,
    )
    expect(html).toContain("No stations match that name")
  })

  it("shows an error without a sample journey", () => {
    const html = renderToStaticMarkup(
      <PlanView
        copy={copy}
        lang="en"
        state={createPlanState()}
        phase="error"
        message={copy.serviceError}
        journey={null}
        {...handlers}
      />,
    )
    expect(html).toContain(copy.serviceError)
    expect(html).not.toContain("Take the")
  })

  it("asks before substituting a closed station", () => {
    const html = renderToStaticMarkup(
      <PlanView
        copy={copy}
        lang="en"
        state={createPlanState()}
        phase="idle"
        message={null}
        journey={null}
        gateOffer={{
          closed: [
            {
              name: "JANPATH",
              openName: "CHANDNI CHOWK",
              note: "Due to security reasons, Janpath metro Station is closed till further instructions.",
              phrase: "Station Closed",
              title: "Service Update",
            },
          ],
        }}
        onAcceptGate={() => undefined}
        onKeepGate={() => undefined}
        {...handlers}
      />,
    )
    expect(html).toContain('role="dialog"')
    expect(html).toContain("Closed gates")
    expect(html).toContain("JANPATH")
    expect(html).toContain("Closed")
    expect(html).toContain("Service Update")
    expect(html).toContain("Due to security reasons, Janpath metro Station is closed till further instructions.")
    expect(html).toContain("Use CHANDNI CHOWK, closer to where you asked?")
    expect(html).toContain("Suggest this route")
    expect(html).toContain("Keep my stations")
    expect(html).not.toContain("No board")
  })
})
