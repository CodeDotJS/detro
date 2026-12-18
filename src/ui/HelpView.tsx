import type { Copy } from "../i18n/copy"
import { playCopy } from "../i18n/play"
import { optionalTabs, type OptionalTab } from "../lib/plan/tabs"
import { textMax, textMin } from "../lib/plan/textSize"
import { Notice } from "./Notice"
import { tabLabel } from "./TabBar"
import { ThemeCycle } from "./ThemeCycle"

export function HelpView({
  copy,
  textSize,
  snapshotDate,
  notice,
  journeyAt,
  statusAt,
  onTextSize,
  onClear,
  onDismissNotice,
  shownTabs,
  onToggleTab,
}: {
  copy: Copy
  textSize: number
  snapshotDate: string
  notice: string | null
  journeyAt: string
  statusAt: string
  onTextSize: (size: number) => void
  onClear: () => void
  onDismissNotice: () => void
  shownTabs: ReadonlySet<OptionalTab>
  onToggleTab: (tab: OptionalTab) => void
}) {
  return (
    <main className="sheet">
      <h1>{copy.help}</h1>
      <section>
        <h2>{copy.howToUse}</h2>
        <ol className="steps">
          <li>{copy.howStep1}</li>
          <li>{copy.howStep2}</li>
          <li>{copy.howStep3}</li>
          <li>{copy.howStep4}</li>
          <li>{playCopy.howTo}</li>
        </ol>
      </section>
      <section>
        <h2>{copy.textSize}</h2>
        <div className="text-size">
          <span className="text-size-end">{copy.textSmall}</span>
          <input
            type="range"
            min={textMin}
            max={textMax}
            step={1}
            value={textSize}
            aria-label={copy.textSize}
            aria-valuemin={textMin}
            aria-valuemax={textMax}
            aria-valuenow={textSize}
            onChange={(event) => onTextSize(Number(event.target.value))}
          />
          <span className="text-size-end">{copy.textLarger}</span>
        </div>
      </section>
      <section>
        <h2>{copy.theme}</h2>
        <ThemeCycle copy={copy} named />
      </section>
      <section>
        <h2>{copy.tabsTitle}</h2>
        <p>{copy.tabsHelp}</p>
        <div className="tab-toggles">
          {optionalTabs.map((tab) => {
            const on = shownTabs.has(tab)
            return (
              <button
                key={tab}
                type="button"
                role="switch"
                aria-checked={on}
                className="tab-toggle"
                onClick={() => onToggleTab(tab)}
              >
                <span className="tab-toggle-label">{tabLabel(tab, copy)}</span>
                <span className="tab-toggle-track" aria-hidden="true">
                  <span className="tab-toggle-knob" />
                </span>
              </button>
            )
          })}
        </div>
      </section>
      <section>
        <h2>{copy.freshnessTitle}</h2>
        <p>{copy.networkSaved(snapshotDate)}</p>
        <p>{copy.offlineHelp(snapshotDate)}</p>
        <p>{copy.snapshotNote(snapshotDate)}</p>
        <p>{copy.journeysSaved(journeyAt)}</p>
        <p>{copy.statusHelp(statusAt)}</p>
        <p>{copy.locationHelp}</p>
        <p>{copy.offlineLimit}</p>
        <p>{copy.independent}</p>
      </section>
      <button type="button" className="primary" onClick={onClear}>
        {copy.clearData}
      </button>
      {notice ? <Notice message={notice} closeLabel={copy.close} onClose={onDismissNotice} /> : null}
      <p className="credit">
        © {new Date().getFullYear()} Delhi Metro Simple. Built by <a href="https://rishi.rest">Rishi Giri</a>.
      </p>
    </main>
  )
}
