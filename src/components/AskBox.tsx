import { useEffect, useRef, useState } from "react";
import { Icon } from "./Icon";
import { ChildPhoto } from "./ui";
import { askRootMap, MAX_QUESTION, type AskResult } from "../lib/ask";
import { ageFromDob } from "../lib/dates";
import { childShortName } from "../lib/children";
import { categoryOptionLabel, localizeActivity, type Copy } from "../lib/i18n";
import { prefersReducedMotion } from "../lib/native";
import type { Activity, Child } from "../types";

// Ask RootMap (DESIGN.md "Screens"): one question, up to 3 activities from the catalog, each opening its own page with
// its steps and safety notes. Every failure shows keyword matches with a calm line, never an error.
export default function AskBox({ childrenData, open, browse, t }: {
  childrenData: Child[];
  open: (id: string) => void;
  // "Browse all activities" when nothing is close: Discover › Activities.
  browse: () => void;
  t: Copy;
}) {
  const [text, setText] = useState("");
  const [chosen, setChosen] = useState<string>();
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<AskResult>();
  // Only the latest question's answer is shown: an earlier or abandoned one is ignored when it arrives.
  const latest = useRef(0);
  const controller = useRef<AbortController>(undefined);
  useEffect(() => () => controller.current?.abort(), []);

  const withAge = childrenData.filter(c => c.dob);
  const child = withAge.find(c => c.id === chosen) ?? withAge[0];
  const years = child ? ageFromDob(child.dob).totalYears : undefined;
  const lang = t.code === "zh" ? "zh" : "en";
  const ready = text.trim().length > 0 && !loading;

  const ask = async () => {
    if (!ready) return;
    const id = ++latest.current;
    controller.current?.abort();
    controller.current = new AbortController();
    setLoading(true);
    setResult(undefined);
    const answer = await askRootMap(text, { years, lang, signal: controller.current.signal });
    if (id !== latest.current) return;
    setResult(answer);
    setLoading(false);
  };
  const reset = () => { latest.current++; controller.current?.abort(); setText(""); setResult(undefined); setLoading(false); };

  const rows: { activity: Activity; reason?: string }[] = !result ? [] : result.kind === "suggestions" ? result.items : result.items.map(activity => ({ activity }));

  return (
    <section className="ask-box" aria-labelledby="ask-title">
      <h2 className="ask-title" id="ask-title"><Icon name="search" size={16} />{t.askTitle}</h2>
      {withAge.length > 1 && (
        <div className="today-for ask-for" role="group" aria-label={t.askFor}>
          {withAge.map(c => (
            <button key={c.id} className={c.id === child?.id ? "active" : ""} aria-pressed={c.id === child?.id} onClick={() => setChosen(c.id)}>
              <ChildPhoto child={c} />{childShortName(c, childrenData)}
            </button>
          ))}
        </div>
      )}
      <form className="ask-form" onSubmit={e => { e.preventDefault(); ask(); }}>
        <textarea
          value={text}
          onChange={e => setText(e.target.value.slice(0, MAX_QUESTION))}
          onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); ask(); } }}
          placeholder={t.askPlaceholder}
          aria-label={t.askPlaceholder}
          rows={2}
          maxLength={MAX_QUESTION}
        />
        <button type="submit" className="ask-button" disabled={!ready}>{t.askButton}</button>
      </form>
      <p className="ask-privacy">{t.askPrivacy}</p>

      {loading && <p className={`ask-status ${prefersReducedMotion() ? "" : "ask-pulse"}`} role="status">{t.askLoading}</p>}

      {result && (
        <div className="ask-results" aria-live="polite">
          {result.kind === "fallback" && (
            <p className="ask-note">{result.why === "limit" ? `${t.askLimit} ` : ""}{rows.length ? t.askClose : t.askNothing}</p>
          )}
          {result.kind === "suggestions" && <p className="ask-heading">{t.askResults}</p>}
          {rows.map(({ activity, reason }) => {
            const a = localizeActivity(activity, t);
            return (
              <button className="ask-row" onClick={() => open(a.id)} key={a.id}>
                <img src={a.image} alt="" />
                <span>
                  <strong>{a.title}</strong>
                  <small>{reason || categoryOptionLabel(a.category, t)}</small>
                </span>
                <Icon name="chevron" size={16} />
              </button>
            );
          })}
          {result.kind === "fallback" && !rows.length && <button className="ask-link" onClick={browse}>{t.askBrowse}</button>}
          <button className="ask-link" onClick={reset}>{t.askAgain}</button>
        </div>
      )}
    </section>
  );
}
