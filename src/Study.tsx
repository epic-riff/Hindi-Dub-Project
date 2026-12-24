import { useState } from "react";
import { db, activity, day, save, download, clear, defaults } from "./store";
import { schedule, stamp, type Word } from "./core";
import { Bookmark, Trash2, Pencil } from "lucide-react";
export const modes = ["Beginner", "Intermediate", "Advanced", "Immersion"];
const statuses = ["Unknown", "Learning", "Mastered"];
function past(n: number) {
  let d = new Date();
  d.setDate(d.getDate() - n);
  return day(d);
}
export function streak() {
  let start = db.daily[day()] ? 0 : 1,
    i = start;
  while (db.daily[past(i)]) i++;
  return i - start;
}
export function Stats() {
  let history = Object.values(db.daily),
    days = Array.from({ length: 14 }, (_, i) => past(13 - i));
  let totals = [
    Math.round(history.reduce((s, x) => s + x.seconds, 0) / 60),
    history.reduce((s, x) => s + x.words, 0),
    db.words.length,
    db.words.filter((w) => w.status === "Mastered").length,
    history.reduce((s, x) => s + x.reviews, 0),
    streak(),
  ];
  return (
    <>
      <div className="tiles">
        {[
          "Minutes watched",
          "Words encountered",
          "Words saved",
          "Mastered",
          "Cards reviewed",
          "Day streak",
        ].map((n, i) => (
          <article className="panel" key={n}>
            <h2>{totals[i]}</h2>
            {n}
          </article>
        ))}
      </div>
      {["Watch time in seconds", "Vocabulary growth"].map((title, i) => {
        let values = days.map((d) =>
          i
            ? db.words.filter((w) => day(new Date(w.date)) <= d).length
            : Math.round(db.daily[d]?.seconds || 0),
        );
        return (
          <div className="panel graph" key={title}>
            <h3>{title} · Last 14 days</h3>
            <div>
              {days.map((d, j) => (
                <span key={d} title={d}>
                  {values[j]}
                  <i
                    style={{
                      height: 2 + (80 * values[j]) / Math.max(1, ...values),
                    }}
                  />
                  {d.slice(-2)}
                </span>
              ))}
            </div>
          </div>
        );
      })}
      <h2>Recently watched</h2>
    </>
  );
}
function exportWords(csv: boolean) {
  let rows = db.words.map((w) =>
    csv
      ? [
          w.word,
          w.meaning,
          w.roman,
          w.root,
          w.pos,
          w.context,
          w.sentence,
          w.english,
          w.source,
          stamp(w.start),
          new Date(w.date).toISOString(),
          w.status,
        ]
      : [w.word, [w.meaning, w.roman, w.sentence].join(" · ")],
  );
  if (csv)
    rows.unshift(
      "Hindi Meaning Roman Root POS Context Sentence English Source Timestamp Saved Status".split(
        " ",
      ),
    );
  download(
    csv ? "words.csv" : "anki.tsv",
    rows
      .map((row) =>
        row
          .map((v) => {
            let s = (v || "").replace(/[\n\r\t]/g, " ");
            if (/^[=+@-]/.test(s)) s = "'" + s;
            return csv ? '"' + s.replaceAll('"', '""') + '"' : s;
          })
          .join(csv ? "," : "\t"),
      )
      .join("\r\n"),
  );
}
export function Vocabulary() {
  let [q, search] = useState(""),
    [status, filter] = useState("All"),
    [sort, order] = useState("Newest");
  let words = db.words.filter(
    (w) =>
      (status === "All" || status === w.status) &&
      [w.word, w.meaning, w.roman, w.sentence]
        .join(" ")
        .toLowerCase()
        .includes(q.toLowerCase()),
  );
  if (sort === "Hindi")
    words.sort((a, b) => a.word.localeCompare(b.word, "hi"));
  if (sort === "Oldest") words.reverse();
  return (
    <>
      <div className="controls">
        <input
          placeholder="Search vocabulary"
          value={q}
          onChange={(e) => search(e.target.value)}
        />
        <select
          aria-label="Status filter"
          onChange={(e) => filter(e.target.value)}
        >
          {["All", ...statuses].map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
        <select aria-label="Sort" onChange={(e) => order(e.target.value)}>
          {["Newest", "Oldest", "Hindi"].map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
        <button onClick={() => exportWords(true)}>CSV</button>
        <button onClick={() => exportWords(false)}>Anki TSV</button>
      </div>
      {!words.length && (
        <p>No matching words. Click a Hindi word in Watch to save it.</p>
      )}
      {words.map((w) => (
        <article className="panel entry" key={w.date}>
          <h2>
            {w.word} · {w.roman}
          </h2>
          <p>
            {w.meaning} {w.context && " · " + w.context}
          </p>
          {w.sentence}
          <small>
            {w.source} · {stamp(w.start)} ·{" "}
            {new Date(w.date).toLocaleDateString()}
          </small>
          <div className="controls">
            <select
              value={w.status}
              onChange={(e) => {
                w.status = e.target.value;
                save();
              }}
            >
              {statuses.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
            <button
              onClick={() => {
                let m = prompt("English meaning", w.meaning);
                if (m?.trim()) {
                  w.meaning = m;
                  save();
                }
              }}
            >
              <Pencil />
              Edit
            </button>
            <button
              onClick={() => {
                if (confirm("Delete word?")) {
                  db.words = db.words.filter((x) => x !== w);
                  save();
                }
              }}
            >
              <Trash2 />
              Delete
            </button>
          </div>
        </article>
      ))}
    </>
  );
}
export function Cards() {
  const [mode, choose] = useState(0),
    [answer, flip] = useState(false),
    [practice, all] = useState(false),
    [index, advance] = useState(0),
    [choice, pick] = useState("");
  const due = db.words.filter((w) => w.due <= Date.now()),
    w = practice ? db.words[index % db.words.length] : due[0];
  function reset() {
    flip(false);
    pick("");
  }
  return (
    <>
      <select
        aria-label="Card mode"
        value={mode}
        onChange={(e) => {
          choose(+e.target.value);
          reset();
        }}
      >
        {[
          "Hindi → English",
          "English → Hindi",
          "Fill in the blank",
          "Word recognition",
          "Sentence comprehension",
        ].map((n, i) => (
          <option key={n} value={i}>
            {n}
          </option>
        ))}
      </select>
      <article className="panel card">
        {!w ? (
          <>
            <h2>{db.words.length ? "No cards due" : "Save a word to begin"}</h2>
            {!!db.words.length && (
              <button onClick={() => all(true)}>Practice all</button>
            )}
          </>
        ) : (
          <>
            <small>{practice ? "Free practice" : due.length + " due"}</small>
            <h1>
              {
                [
                  w.word,
                  w.meaning,
                  w.sentence.replaceAll(w.word, "____"),
                  w.word,
                  w.sentence,
                ][mode]
              }
            </h1>
            {!answer && mode === 3 && db.words.length > 1 ? (
              [
                ...new Set([
                  w.meaning,
                  ...db.words
                    .filter((x) => x !== w)
                    .slice(0, 3)
                    .map((x) => x.meaning),
                ]),
              ]
                .sort()
                .map((m) => (
                  <button
                    key={m}
                    onClick={() => {
                      pick(m === w.meaning ? "Correct" : "Try again");
                      flip(true);
                    }}
                  >
                    {m}
                  </button>
                ))
            ) : !answer ? (
              <button className="primary" onClick={() => flip(true)}>
                Show answer
              </button>
            ) : (
              <>
                <h3>{choice}</h3>
                <p>
                  {
                    [
                      w.meaning,
                      w.word,
                      w.word,
                      w.meaning,
                      w.english || "Sentence translation unavailable",
                    ][mode]
                  }
                </p>
                {w.roman}
                <div className="controls">
                  {["Again", "Hard", "Good", "Easy"].map((r, i) => (
                    <button
                      key={r}
                      onClick={() => {
                        Object.assign(w, schedule(w.days, i));
                        activity().reviews++;
                        save();
                        advance(index + 1);
                        reset();
                      }}
                    >
                      {r}
                    </button>
                  ))}
                </div>
              </>
            )}
          </>
        )}
      </article>
    </>
  );
}
export function Preferences() {
  const p = db.prefs;
  function option<K extends keyof typeof p>(
    title: string,
    key: K,
    values: (typeof p)[K][],
  ) {
    return (
      <label>
        {title}
        <select
          value={String(p[key])}
          onChange={(e) => {
            p[key] = values[e.target.selectedIndex];
            save();
          }}
        >
          {values.map((v) => (
            <option key={String(v)} value={String(v)}>
              {typeof v === "boolean" ? (v ? "On" : "Off") : v}
            </option>
          ))}
        </select>
      </label>
    );
  }
  return (
    <article className="panel prefs">
      {option("Theme", "theme", ["System", "Light", "Dark"])}
      {option("Learning mode", "mode", modes)}
      {option("Roman pronunciation", "roman", [true, false])}
      {option("Playback speed", "speed", [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2])}
      {option(
        "Shadowing pause (seconds)",
        "pause",
        [1, 2, 3, 4, 5, 6, 8, 10, 15],
      )}
      {option("Whisper model", "size", ["tiny", "base", "small", "medium"])}
      {option("Keep new local files offline in this browser", "retain", [
        true,
        false,
      ])}
      <p>
        Hindi audio · English definitions. Files stay on your device unless you
        choose Generate Hindi. Large files may exceed browser storage.
      </p>
      <div className="controls">
        <button onClick={() => download("immersion.json", JSON.stringify(db))}>
          Export learning data
        </button>
        <label className="btn">
          Restore backup
          <input
            type="file"
            hidden
            accept=".json"
            onChange={async (e) => {
              try {
                let d = JSON.parse(await e.target.files![0].text());
                if (
                  !Array.isArray(d.videos) ||
                  !Array.isArray(d.words) ||
                  !d.daily ||
                  !d.prefs ||
                  d.videos.some(
                    (v: any) =>
                      !Array.isArray(v.cues) ||
                      typeof v.id !== "string" ||
                      (v.cover && !/^\/[\w-]+\.jpg$/.test(v.cover)),
                  )
                )
                  throw Error();
                if (
                  confirm("Replace current learning data with this backup?")
                ) {
                  db.videos = d.videos;
                  db.words = d.words;
                  db.daily = d.daily;
                  db.prefs = { ...defaults, ...d.prefs };
                  save();
                }
              } catch {
                alert("Invalid backup file");
              }
            }}
          />
        </label>
        <button
          onClick={() =>
            clear()
              .then(() =>
                alert("Translation and server transcription caches cleared."),
              )
              .catch(() => alert("Server cache unavailable."))
          }
        >
          Clear caches
        </button>
      </div>
      <small>
        Backups exclude media. Use only your own backups. Remove videos in My
        Videos to erase stored copies.
      </small>
    </article>
  );
}
