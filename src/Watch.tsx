import React, { useState as state, useRef, useEffect, useMemo } from "react";
import { get } from "idb-keyval";
import {
  Bookmark,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  Repeat,
  Maximize,
  Pencil,
  Play,
  Pause,
  X,
  PanelRight,
  Plus,
} from "lucide-react";
import {
  parse,
  stamp,
  define,
  roman,
  position,
  type Video,
  type Cue,
  type Word,
} from "./core";
import { lookup, db, files, save, activity, api, saveWord } from "./store";
import { modes } from "./Study";
type Player = {
  play: () => void;
  pause: () => void;
  seek: (t: number) => void;
  time: () => number;
  duration: () => number;
  playing: () => boolean;
  speed: (n: number) => void;
};
let youtubeReady: Promise<any> | undefined;
function loadYT() {
  return (youtubeReady ??= new Promise((resolve, reject) => {
    const win = window as any;
    if (win.YT?.Player) return resolve(win.YT);
    win.onYouTubeIframeAPIReady = () => resolve(win.YT);
    let script = document.createElement("script");
    script.src = "https://www.youtube.com/iframe_api";
    script.onerror = () => {
      youtubeReady = undefined;
      reject(
        Error(
          "Cannot load YouTube controls. Check internet access or try a local video.",
        ),
      );
    };
    document.head.append(script);
  }));
}
function Tokens({
  text,
  select,
}: {
  text: string;
  select: (w: string) => void;
}) {
  return (
    <>
      {text.split(/([\p{L}\p{M}\p{N}’']+)/gu).map((w, i) =>
        i % 2 ? (
          <button className="token" key={i} onClick={() => select(w)}>
            {w}
          </button>
        ) : (
          w
        ),
      )}
    </>
  );
}
export default function Watch({ v, home }: { v: Video; home: () => void }) {
  const prefs = db.prefs,
    [time, tick] = state(v.time || 0),
    [playing, run] = state(false),
    [file, setFile] = state(files.get(v.id)),
    [msg, note] = state(""),
    [problem, warn] = state(""),
    [panel, show] = state(true),
    [query, search] = state(""),
    [mode, choose] = state(prefs.mode),
    [practice, train] = state("Continuous"),
    [loop, repeat] = state(false),
    [hi, hindi] = state(true),
    [en, english] = state(mode === "Beginner"),
    [rom, latin] = state(prefs.roman),
    [reveal, display] = state(false),
    [translation, render] = state(""),
    [selected, popup] = state<Word>(),
    [job, track] = state(v.job),
    [busy, working] = state(false),
    [speed, rate] = state(prefs.speed),
    [scroll, move] = state(0);
  const video = useRef<HTMLVideoElement>(null),
    frame = useRef<HTMLDivElement>(null),
    box = useRef<HTMLDivElement>(null),
    list = useRef<HTMLDivElement>(null),
    player = useRef<Player | null>(null),
    waiting = useRef(0),
    last = useRef(-1),
    pausedAt = useRef(-1),
    ticket = useRef(0),
    lookupId = useRef(0);
  const cues = v.cues,
    delay = v.delay || 0,
    idx = position(cues, time - delay),
    current = cues[idx],
    active = current && time - delay < current.end ? current : undefined;
  const visible =
    reveal || ((mode !== "Immersion" || !playing) && practice !== "Listening");
  function jump(i: number, play = true) {
    let c = cues[i],
      p = player.current;
    if (!c || !p) return;
    waiting.current = 0;
    last.current = i;
    pausedAt.current = -1;
    let t = Math.max(0, c.start + delay + 0.005);
    p.seek(t);
    tick(t);
    v.time = t;
    if (play) p.play();
  }
  function toggle() {
    let p = player.current;
    waiting.current = 0;
    if (p?.playing()) p.pause();
    else p?.play();
  }
  useEffect(() => {
    if (!v.yt && !v.cover && !file)
      get("file:" + v.id).then((f) => {
        if (f) setFile(f);
      });
    let alive = true,
      yt: any,
      object = "";
    function ready(p: Player) {
      if (!alive) return;
      player.current = p;
      p.speed(prefs.speed);
      if (v.time && v.time < p.duration() - 0.25) p.seek(v.time);
      v.duration = p.duration();
    }
    if (v.yt) {
      let target = document.createElement("iframe");
      target.title = "YouTube video player";
      target.allow =
        "accelerometer; autoplay; encrypted-media; picture-in-picture; fullscreen";
      target.allowFullscreen = true;
      target.src =
        "https://www.youtube.com/embed/" +
        v.yt +
        "?enablejsapi=1&playsinline=1&origin=" +
        encodeURIComponent(location.origin);
      frame.current!.replaceChildren(target);
      loadYT()
        .then((YT) => {
          if (!alive) return;

          yt = new YT.Player(target, {
            videoId: v.yt,
            playerVars: { playsinline: 1, origin: location.origin },
            events: {
              onReady: () => {
                v.title = yt.getVideoData().title || v.title;
                ready({
                  play: () => yt.playVideo(),
                  pause: () => yt.pauseVideo(),
                  time: () => yt.getCurrentTime(),
                  duration: () => yt.getDuration(),
                  playing: () => yt.getPlayerState() === 1,
                  seek: (t) => yt.seekTo(t, true),
                  speed: (n) => yt.setPlaybackRate(n),
                });
              },
              onError: (e: any) =>
                warn(
                  "YouTube playback unavailable (" +
                    e.data +
                    "). The video may be private, deleted, restricted or embedding disabled.",
                ),
            },
          });
        })
        .catch((e) => warn(String(e)));
      if (!cues.length) {
        let id = ticket.current;
        note("Checking Hindi captions…");
        api("captions?video=" + v.yt)
          .then((r) => {
            if (alive && ticket.current === id) {
              v.cues = parse(r.vtt);
              save();
              note("");
            }
          })
          .catch((e) => {
            if (alive && ticket.current === id) note(String(e));
          });
      }
    } else if (file || v.cover) {
      let el = video.current!;
      el.onloadedmetadata = () =>
        ready({
          play: () =>
            el.play().catch(() => warn("Press play in the video to continue.")),
          pause: () => el.pause(),
          seek: (t) => (el.currentTime = t),
          time: () => el.currentTime,
          playing: () => !el.paused,
          duration: () => el.duration,
          speed: (n) => (el.playbackRate = n),
        });
      el.src = file
        ? (object = URL.createObjectURL(file))
        : "/" + v.id + ".mp4";
    }
    window.addEventListener("pagehide", save);
    let interval = setInterval(save, 10000);
    return () => {
      alive = false;
      window.removeEventListener("pagehide", save);
      clearInterval(interval);
      player.current = null;
      yt?.destroy();
      if (object) URL.revokeObjectURL(object);
      save();
    };
  }, [file]);
  useEffect(() => {
    let prev = performance.now(),
      counted = -1;
    let timer = setInterval(() => {
      let p = player.current;
      if (!p) return;
      let t = p.time(),
        on = p.playing(),
        now = performance.now(),
        i = position(cues, t - delay);
      if (waiting.current && (on || Date.now() >= waiting.current)) {
        waiting.current = 0;
        if (!on) {
          jump(last.current + 1);
          return;
        }
      }
      if (on) {
        activity().seconds += Math.min(0.5, (now - prev) / 1000);
        if (i >= 0 && counted !== i) {
          counted = i;
          activity().words += cues[i].text.trim().split(/\s+/).length;
        }
      }
      prev = now;
      let old = cues[last.current];
      if (old && t < old.end + delay - 0.18) pausedAt.current = -1;
      if (
        old &&
        pausedAt.current !== last.current &&
        t >= old.end + delay - 0.025 &&
        t < old.end + delay + 0.3 &&
        (on || playing) &&
        !waiting.current
      ) {
        if (loop) {
          jump(last.current);
          return;
        }
        if (practice === "Auto pause" || practice === "Shadowing") {
          pausedAt.current = last.current;
          p.pause();
          p.seek(Math.max(0, old.end + delay - 0.05));
          run(false);
          tick(old.end + delay - 0.05);
          if (practice === "Shadowing" && last.current + 1 < cues.length)
            waiting.current = Date.now() + prefs.pause * 1000;
          return;
        }
      }
      if (on) last.current = i;
      v.time = t;
      v.duration = p.duration();
      tick(t);
      run(on);
    }, 75);
    return () => clearInterval(timer);
  }, [cues, delay, practice, loop, playing]);
  useEffect(() => {
    display(false);
    if (!query && list.current)
      list.current.scrollTop = Math.max(0, idx * 84 - 110);
  }, [idx, query, panel]);
  useEffect(() => {
    render("");
    let alive = true;
    if (en && active)
      lookup("", active.text)
        .then((r) => alive && render(r.english))
        .catch(
          () =>
            alive &&
            render("Translation unavailable offline or server disconnected."),
        );
    return () => {
      alive = false;
    };
  }, [active?.text, en]);
  useEffect(() => {
    if (!job) return;
    let live = true,
      timer: number;
    async function poll() {
      try {
        let r = await api("jobs/" + job);
        if (!live) return;
        if (r.status === "error") throw Error(r.detail);
        if (r.status === "done") {
          v.cues = r.cues;
          v.job = undefined;
          track(undefined);
          note("Check the transcription. ⚑ marks low confidence.");
          save();
          return;
        }
        note(r.status + " · " + r.progress + "%");
        timer = window.setTimeout(poll, 1400);
      } catch (e) {
        if (live) {
          note(String(e));
          track(undefined);
          v.job = undefined;
          save();
        }
      }
    }
    poll();
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [job]);
  async function generate() {
    if (
      !file ||
      !confirm(
        "Send this authorized file to your configured server for transcription? This replaces current captions. The first run downloads Whisper.",
      )
    )
      return;
    working(true);
    note("Transferring file…");
    try {
      let r = await api("speech?size=" + prefs.size, {
        method: "POST",
        body: file,
      });
      v.job = r.key;
      track(r.key);
      save();
    } catch (e) {
      note(String(e));
    } finally {
      working(false);
    }
  }
  function select(w: string, c: Cue) {
    player.current?.pause();
    waiting.current = 0;
    let id = ++lookupId.current,
      d = define(w, c.text);
    let word: Word = {
      ...d,
      word: w,
      sentence: c.text,
      source: v.title + " (" + v.id + ")",
      start: c.start,
      date: Date.now(),
      days: 0,
      due: 0,
      status: "Unknown",
    };
    popup(word);
    lookup(w, c.text)
      .then((r) => {
        if (id === lookupId.current)
          popup((old) =>
            old
              ? {
                  ...old,
                  meaning: old.meaning || r.meaning || "",
                  english: r.english || "Unavailable",
                  context: old.context || r.context,
                  phrase: old.phrase || r.phrase,
                  root: old.root || r.root,
                  pos: old.pos || r.pos,
                  grammar: old.grammar || r.grammar,
                  roman: r.roman || old.roman,
                }
              : undefined,
          );
      })
      .catch(() => {
        if (id === lookupId.current)
          popup((old) =>
            old ? { ...old, english: "Translation unavailable" } : undefined,
          );
      });
  }
  function store() {
    if (selected?.meaning) {
      saveWord(selected);
      if (!selected.english) {
        let saved = db.words.find((w) => w.date === selected.date);
        lookup(selected.word, selected.sentence)
          .then((r) => {
            if (saved) {
              saved.english = r.english;
              saved.context ||= r.context;
              save();
            }
          })
          .catch(() => {});
      }
      popup(undefined);
    }
  }
  function full() {
    if (document.fullscreenElement) document.exitFullscreen();
    else if (box.current?.requestFullscreen) box.current.requestFullscreen();
    else (video.current as any)?.webkitEnterFullscreen?.();
  }
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (
        e.ctrlKey ||
        e.altKey ||
        e.metaKey ||
        (e.target as Element).closest("input,select,textarea,[contenteditable]")
      )
        return;
      const actions: Record<string, () => void> = {
        " ": toggle,
        arrowleft: () => jump(idx - 1),
        arrowright: () => jump(idx + 1),
        r: () => jump(idx),
        t: () => {
          english(!en);
          display(true);
        },
        s: store,
        f: full,
        escape: () => popup(undefined),
      };
      let a = actions[e.key.toLowerCase()];
      if (a) {
        e.preventDefault();
        a();
      }
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  function edit(c: Cue) {
    player.current?.pause();
    let text = prompt("Correct subtitle", c.text)?.trim();
    if (!text) return;
    let start = prompt("Start (seconds)", String(c.start)),
      end = prompt("End (seconds)", String(c.end));
    if (!start || !end || !(+start >= 0 && +end > +start && isFinite(+end)))
      return note("Invalid timing. End must follow start.");
    Object.assign(c, { start: +start, end: +end, text, flag: false });
    v.cues = [...cues].sort((a, b) => a.start - b.start);
    save();
  }
  const matched = useMemo(
    () =>
      cues.map((c, i) => ({ c, i })).filter((x) => x.c.text.includes(query)),
    [query, cues],
  );
  let first = Math.max(0, Math.floor(scroll / 84) - 3);
  return (
    <div ref={box} className="watch">
      <div className="row">
        <h3>{v.title}</h3>
        <button onClick={home}>
          <Plus />
          New video
        </button>
      </div>
      <div className={panel ? "split" : ""}>
        <div style={{ minWidth: 0 }}>
          <div className="screen">
            {v.yt ? (
              <div ref={frame} />
            ) : file || v.cover ? (
              <video
                ref={video}
                controls
                playsInline
                onError={() =>
                  warn("Unsupported playback format. Try H.264 MP4 or WebM.")
                }
              />
            ) : (
              <label>
                Reopen {v.title}
                <input
                  type="file"
                  accept="audio/*,video/*"
                  onChange={(e) => {
                    let f = e.target.files?.[0];
                    if (!f) return;
                    if (
                      "local:" + f.name + f.lastModified + ":" + f.size !==
                      v.id
                    )
                      return warn(
                        "Select the original file or open a new video.",
                      );
                    files.set(v.id, f);
                    warn("");
                    setFile(f);
                  }}
                />
              </label>
            )}
          </div>
          {problem && <p role="alert">{problem}</p>}
          <div className="controls">
            <button title="Previous" onClick={() => jump(idx - 1)}>
              <ChevronLeft />
            </button>
            <button title="Play or pause" onClick={toggle}>
              {playing ? <Pause /> : <Play />}
            </button>
            <button title="Next" onClick={() => jump(idx + 1)}>
              <ChevronRight />
            </button>
            <button title="Replay" onClick={() => jump(idx)}>
              <RotateCcw />
            </button>
            <button
              title="Repeat"
              aria-pressed={loop}
              onClick={() => repeat(!loop)}
            >
              <Repeat />
            </button>
            <select
              aria-label="Playback speed"
              value={speed}
              onChange={(e) => {
                rate(+e.target.value);
                player.current?.speed(+e.target.value);
              }}
            >
              {[0.5, 0.75, 1, 1.25, 1.5, 1.75, 2].map((n) => (
                <option key={n} value={n}>
                  {n}×
                </option>
              ))}
            </select>
            <button title="Fullscreen" onClick={full}>
              <Maximize />
            </button>
            <button title="Transcript" onClick={() => show(!panel)}>
              <PanelRight />
            </button>
          </div>
          <div className="panel subtitle">
            {!visible ? (
              <button onClick={() => display(true)}>Reveal subtitles</button>
            ) : active ? (
              <>
                {hi && (
                  <div lang="hi">
                    <Tokens
                      text={active.text}
                      select={(w) => select(w, active)}
                    />
                  </div>
                )}
                {rom && <p>{roman(active.text)}</p>}
                {en && <p>{translation || "Translating…"}</p>}
              </>
            ) : cues.length ? (
              "Play to follow along"
            ) : (
              "Import captions to start learning"
            )}
          </div>
          <div className="controls">
            <select
              aria-label="Learning mode"
              value={mode}
              onChange={(e) => {
                choose(e.target.value);
                english(e.target.value === "Beginner");
                hindi(true);
                latin(false);
                display(false);
              }}
            >
              {modes.map((m) => (
                <option key={m}>{m}</option>
              ))}
            </select>
            <select
              aria-label="Practice"
              value={practice}
              onChange={(e) => {
                waiting.current = 0;
                train(e.target.value);
                display(false);
                show(e.target.value !== "Listening");
              }}
            >
              {["Continuous", "Auto pause", "Shadowing", "Listening"].map(
                (m) => (
                  <option key={m}>{m}</option>
                ),
              )}
            </select>
            {["Hindi", "English", "Roman"].map((n, i) => (
              <button
                key={n}
                aria-pressed={[hi, en, rom][i]}
                onClick={() => {
                  [hindi, english, latin][i](![hi, en, rom][i]);
                  display(true);
                }}
              >
                {n}
              </button>
            ))}
          </div>
          {practice === "Shadowing" && (
            <p>
              Repeat aloud during each {prefs.pause}s pause. Change the length
              in Settings.
            </p>
          )}
          <div className="controls">
            <label className="btn">
              Import captions
              <input
                hidden
                type="file"
                accept=".txt,.srt,.vtt"
                disabled={!!job || busy}
                onChange={async (e) => {
                  let f = e.target.files?.[0];
                  e.target.value = "";
                  if (!f) return;
                  try {
                    v.cues = parse(await f.text(), v.duration);
                    ticket.current++;
                    save();
                    note(
                      f.name.endsWith(".txt")
                        ? "Estimated timing. Edit with the pencil."
                        : "Captions imported.",
                    );
                  } catch (err) {
                    note(String(err));
                  }
                }}
              />
            </label>
            {file && (
              <button
                className="primary"
                disabled={!!job || busy}
                onClick={generate}
              >
                Generate Hindi
              </button>
            )}
            <label>
              Delay (s){" "}
              <input
                type="number"
                step=".1"
                value={delay}
                onChange={(e) => {
                  v.delay = +e.target.value;
                  save();
                }}
              />
            </label>
          </div>
          <p role="status">{msg}</p>
        </div>
        {panel && (
          <article className="panel transcript">
            <h3>Transcript · {cues.length}</h3>
            <input
              placeholder="Search Hindi"
              value={query}
              onChange={(e) => {
                search(e.target.value);
                move(0);
                list.current!.scrollTop = 0;
              }}
            />
            <div
              ref={list}
              className="lines"
              onScroll={(e) => move(e.currentTarget.scrollTop)}
            >
              <div
                style={{ height: matched.length * 84, paddingTop: first * 84 }}
              >
                {matched.slice(first, first + 22).map(({ c, i }) => (
                  <div
                    className={idx === i ? "line active" : "line"}
                    key={i}
                    onClick={() => jump(i)}
                  >
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        jump(i);
                      }}
                    >
                      {stamp(c.start)}
                      {c.flag ? " ⚑" : ""}
                    </button>
                    <button
                      title="Bookmark"
                      onClick={(e) => {
                        e.stopPropagation();
                        c.mark = !c.mark;
                        save();
                      }}
                    >
                      <Bookmark
                        size={15}
                        fill={c.mark ? "currentColor" : "none"}
                      />
                    </button>
                    <button
                      title="Edit"
                      onClick={(e) => {
                        e.stopPropagation();
                        edit(c);
                      }}
                    >
                      <Pencil size={15} />
                    </button>
                    <div
                      lang="hi"
                      onClick={(e) => {
                        if ((e.target as Element).closest("button"))
                          e.stopPropagation();
                      }}
                    >
                      <Tokens text={c.text} select={(w) => select(w, c)} />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </article>
        )}
      </div>
      {selected && (
        <div className="veil" onClick={() => popup(undefined)}>
          <article
            className="panel dialog"
            role="dialog"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="row">
              <h2>
                {selected.word} · {selected.roman}
              </h2>
              <button aria-label="Close" onClick={() => popup(undefined)}>
                <X />
              </button>
            </div>
            <small>
              {define(selected.word, selected.sentence).meaning
                ? "Dictionary"
                : "Model estimate · check before saving"}
            </small>
            <input
              aria-label="English definition"
              value={selected.meaning || ""}
              placeholder="Enter meaning or wait for translation"
              onChange={(e) => popup({ ...selected, meaning: e.target.value })}
            />
            {selected.context && (
              <p>In context (estimate) · {selected.context}</p>
            )}
            {selected.phrase && <p>{selected.phrase}</p>}
            <small>Sentence · machine translation</small>
            <p>
              {selected.sentence}
              <br />
              {selected.english || "Translating sentence…"}
            </p>
            {selected.phrase?.includes(" — ") && (
              <button
                onClick={() => {
                  let [word, meaning] = selected.phrase!.split(" — ");
                  if (meaning) {
                    saveWord({
                      ...selected,
                      word,
                      meaning,
                      roman: roman(word),
                      root: undefined,
                      pos: "expression",
                    });
                    popup(undefined);
                  }
                }}
              >
                Save expression
              </button>
            )}
            <details>
              <summary>Definitions & grammar</summary>
              {selected.meaning?.split(";").map((d) => (
                <p key={d}>{d}</p>
              ))}
              {[selected.root, selected.pos, selected.grammar]
                .filter(Boolean)
                .join(" · ") || "No grammar entry available"}
            </details>
            <div className="controls">
              <button
                className="primary"
                disabled={!selected.meaning}
                onClick={store}
              >
                Save word
              </button>
              <button
                onClick={() => {
                  jump(position(cues, selected.start));
                  popup(undefined);
                }}
              >
                Replay
              </button>
              <button
                onClick={() => {
                  popup(undefined);
                  player.current?.play();
                }}
              >
                Resume
              </button>
            </div>
          </article>
        </div>
      )}
    </div>
  );
}
