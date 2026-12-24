import React, {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { createRoot } from "react-dom/client";
import {
  Home,
  MonitorPlay,
  LibraryBig,
  BookOpen,
  Layers,
  ChartColumn,
  Settings,
  Moon,
  Sun,
  ArrowRight,
  UploadCloud,
  FileText,
  Plus,
  Play,
  ChevronRight,
  Flame,
  Trash2,
  Menu,
  X,
  Clock3,
  Bookmark,
} from "lucide-react";
import { set } from "idb-keyval";
import "@fontsource/inter/latin-400.css";
import "@fontsource/inter/latin-500.css";
import "@fontsource/inter/latin-600.css";
import "@fontsource/inter/latin-700.css";
import "@fontsource/noto-sans-devanagari/devanagari-500.css";
import "./style.css";
import { db, save, init, subscribe, snapshot, files, remove } from "./store";
import { parse, youtube, stamp, type Video, type Cue } from "./core";
import lessons from "./lessons";
import Watch from "./Watch";
import { Cards, Vocabulary, Stats, Preferences, streak } from "./Study";
const nav = [
    Home,
    MonitorPlay,
    LibraryBig,
    BookOpen,
    Layers,
    ChartColumn,
    Settings,
  ],
  names = [
    "Home",
    "Watch",
    "My Videos",
    "Vocabulary",
    "Flashcards",
    "Statistics",
    "Settings",
  ];
function App() {
  useSyncExternalStore(subscribe, snapshot);
  const [page, go] = useState(0),
    [menu, toggle] = useState(false),
    [url, input] = useState(""),
    [error, message] = useState(""),
    [sub, attach] = useState<File>(),
    [session, reset] = useState(0);
  const upload = useRef<HTMLInputElement>(null),
    caption = useRef<HTMLInputElement>(null);
  const prefs = db.prefs,
    v = db.videos[0],
    sys = matchMedia("(prefers-color-scheme: dark)");
  useEffect(() => {
    let apply = () =>
      document.documentElement.classList.toggle(
        "dark",
        prefs.theme === "Dark" || (prefs.theme === "System" && sys.matches),
      );
    apply();
    sys.onchange = apply;
    return () => {
      sys.onchange = null;
    };
  }, [prefs.theme]);
  function navigate(i: number) {
    toggle(false);
    go(i);
    message("");
    window.scrollTo(0, 0);
  }
  function open(item: Video, t?: number, cues?: Cue[]) {
    let video: Video =
      db.videos.find((x) => x.id === item.id) || structuredClone(item);
    if (t !== undefined) video.time = t;
    if (cues) {
      video.cues = cues;
      video.job = undefined;
    }
    video.date = Date.now();
    db.videos = [video, ...db.videos.filter((x) => x.id !== item.id)];
    save();
    attach(undefined);
    reset((x) => x + 1);
    navigate(1);
  }
  async function load(f?: File) {
    try {
      let yt = youtube(url);
      if (!f && !yt)
        throw Error("Enter a valid YouTube watch, Shorts or youtu.be link.");
      let cues = sub ? parse(await sub.text()) : undefined;
      if (f) {
        let id = "local:" + f.name + f.lastModified + ":" + f.size;
        files.set(id, f);
        if (prefs.retain) await set("file:" + id, f);
        open({ id, title: f.name, cues: [] }, undefined, cues);
      } else {
        open(
          { id: "yt:" + yt, yt, title: "YouTube · " + yt, cues: [] },
          undefined,
          cues,
        );
        input("");
      }
    } catch (e) {
      message(String(e));
    }
  }
  function tiles(list: Video[], library = false) {
    return (
      <div className="tiles">
        {list.map((item) => (
          <article key={item.id}>
            <button className="tile" onClick={() => open(item)}>
              <div
                className="photo"
                style={{
                  backgroundImage: item.cover
                    ? "url(" + item.cover + ")"
                    : undefined,
                }}
              >
                <span>
                  <Play fill="currentColor" size={17} />
                </span>
                <small>
                  {item.duration
                    ? stamp(item.duration)
                    : item.yt
                      ? "YouTube"
                      : item.cover
                        ? stamp(item.cues.at(-1)!.end)
                        : "Local"}
                </small>
                {item.duration && (
                  <progress value={item.time || 0} max={item.duration} />
                )}
              </div>
              <b>{item.title}</b>
              <span className="muted">
                {item.date
                  ? "Resume at " + stamp(item.time || 0)
                  : "Listening practice"}{" "}
                · {item.cues.length} sentences
              </span>
            </button>
            {library && (
              <>
                <button
                  aria-label="Delete video"
                  onClick={() => {
                    if (confirm("Remove video history and captions?"))
                      remove(item);
                  }}
                >
                  <Trash2 size={16} />
                  Remove
                </button>
                {item.cues
                  .filter((c) => c.mark)
                  .map((c) => (
                    <button
                      key={c.start}
                      onClick={() => open(item, c.start + (item.delay || 0))}
                    >
                      <Bookmark size={15} />
                      {c.text}
                    </button>
                  ))}
              </>
            )}
          </article>
        ))}
      </div>
    );
  }
  return (
    <>
      <aside className={menu ? "show" : ""}>
        <div className="brand">
          <span>अ</span>Hindi Immersion
          <button className="mobile" onClick={() => toggle(false)}>
            <X />
          </button>
        </div>
        <nav>
          {names.map((n, i) => {
            let Icon = nav[i];
            return (
              <button
                key={i}
                className={page === i ? "active" : ""}
                onClick={() => navigate(i)}
              >
                <Icon />
                {n}
              </button>
            );
          })}
        </nav>
        <button
          className="theme"
          onClick={() => {
            prefs.theme = document.documentElement.classList.contains("dark")
              ? "Light"
              : "Dark";
            save();
          }}
        >
          <Moon className="night" />
          <Sun className="day" />
          Switch theme
        </button>
      </aside>
      <main>
        <header>
          <button
            aria-label="Menu"
            className="mobile"
            onClick={() => toggle(true)}
          >
            <Menu />
          </button>
          <h2>{names[page]}</h2>
          <div className="spacer" />
          <span className="streak">
            <Flame size={18} fill="#ffb740" color="#eb8a21" />
            {streak()} day streak
          </span>
          <button aria-label="Settings" onClick={() => navigate(6)}>
            <Settings />
          </button>
        </header>
        <section className="wrap">
          {(page === 0 || (page === 1 && !v)) && (
            <>
              <div className="hero">
                <div className="eyebrow">नमस्ते !</div>
                <h1>Learn Hindi in context</h1>
                <p>Turn any video into an interactive Hindi lesson.</p>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    load();
                  }}
                >
                  <svg width="25" height="20" viewBox="0 0 25 18">
                    <rect width="25" height="18" rx="5" fill="#ff2020" />
                    <path fill="white" d="M10 5v8l7-4Z" />
                  </svg>
                  <input
                    aria-label="YouTube URL"
                    placeholder="Paste a YouTube link"
                    value={url}
                    onChange={(e) => input(e.target.value)}
                  />
                  <button className="primary">
                    Load Video
                    <ArrowRight size={17} />
                  </button>
                </form>
                {error && <p role="alert">{error}</p>}
              </div>
              <div className="imports">
                <button
                  className="panel"
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    load(e.dataTransfer.files[0]);
                  }}
                  onClick={() => upload.current?.click()}
                >
                  <i>
                    <UploadCloud />
                  </i>
                  <span>
                    <b>Open local video</b>
                    <small>MP4, WebM or other media</small>
                  </span>
                  <Plus />
                </button>
                <button
                  className="panel"
                  onClick={() => caption.current?.click()}
                >
                  <i>
                    <FileText />
                  </i>
                  <span>
                    <b>{sub?.name || "Import subtitles"}</b>
                    <small>
                      {sub ? "Attached to your next video" : "SRT, VTT or TXT"}
                    </small>
                  </span>
                  <Plus />
                </button>
              </div>
              {sub && (
                <button onClick={() => attach(undefined)}>
                  Remove attachment
                </button>
              )}
              <input
                hidden
                type="file"
                ref={upload}
                accept="video/*,audio/*"
                onChange={(e) => {
                  if (e.target.files?.length) load(e.target.files[0]);
                  e.target.value = "";
                }}
              />
              <input
                hidden
                type="file"
                ref={caption}
                accept=".vtt,.srt,.txt"
                onChange={(e) => {
                  attach(e.target.files?.[0]);
                  e.target.value = "";
                }}
              />
              {v && (
                <>
                  <div className="row">
                    <h2>Continue watching</h2>
                    <button className="link" onClick={() => navigate(2)}>
                      View all
                      <ChevronRight />
                    </button>
                  </div>
                  {tiles(db.videos.slice(0, 3))}
                </>
              )}
              <div className="row">
                <h2>Quick lessons</h2>
                <span className="muted">
                  <Clock3 size={16} /> Under a minute
                </span>
              </div>
              {tiles(lessons)}
            </>
          )}
          {page === 1 && v && (
            <Watch key={session} v={v} home={() => navigate(0)} />
          )}
          {page === 2 &&
            (v ? (
              tiles(db.videos, true)
            ) : (
              <button className="primary" onClick={() => navigate(0)}>
                Open your first video
              </button>
            ))}
          {page === 3 && <Vocabulary />}
          {page === 4 && <Cards />}
          {page === 5 && (
            <>
              <Stats />
              {tiles(db.videos.slice(0, 3))}
            </>
          )}
          {page === 6 && <Preferences />}
        </section>
      </main>
    </>
  );
}
init().then(() => createRoot(document.getElementById("root")!).render(<App />));
if (import.meta.env.PROD && "serviceWorker" in navigator)
  navigator.serviceWorker.register("/sw.js");
