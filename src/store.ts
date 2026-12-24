import { get, set, del, keys, delMany } from "idb-keyval";
import { define, type Video, type Word } from "./core";
export const defaults = {
  theme: "System",
  mode: "Intermediate",
  speed: 1,
  pause: 4,
  size: "small",
  roman: false,
  retain: false,
};
export const db = {
  videos: [] as Video[],
  words: [] as Word[],
  prefs: { ...defaults },
  daily: {} as Record<
    string,
    { seconds: number; words: number; reviews: number; saves: number }
  >,
};
export const files = new Map<string, File>();
export const day = (date = new Date()) => date.toLocaleDateString("sv-SE");
export function activity() {
  return (db.daily[day()] ??= { seconds: 0, words: 0, reviews: 0, saves: 0 });
}
let version = 0;
const listeners = new Set<() => void>();
export const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
};
export const snapshot = () => version;
export function refresh() {
  version++;
  listeners.forEach((f) => f());
}
export function save() {
  refresh();
  set("data", db).catch(() => alert("Browser storage full. Export a backup."));
}
export async function init() {
  Object.assign(db, await get("data"));
}
export async function api(path: string, options: RequestInit = {}) {
  let r = await fetch("/api/" + path, {
    ...options,
    headers: { "x-immersion": "1", ...options.headers },
  });
  let json = await r.json();
  if (!r.ok)
    throw Error(
      typeof json.detail === "string" ? json.detail : "Request failed",
    );
  return json;
}
const pending = new Map<string, Promise<any>>();
export async function lookup(word: string, sentence: string) {
  let key = "tr:" + JSON.stringify([word, sentence]),
    cached = await get(key);
  if (cached) return cached;
  if (!pending.has(key))
    pending.set(
      key,
      api("translate", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ word, sentence }),
      })
        .then(async (data) => {
          await set(key, data);
          return data;
        })
        .finally(() => pending.delete(key)),
    );
  return pending.get(key);
}
export async function clear() {
  await delMany((await keys()).filter((k) => String(k).startsWith("tr:")));
  await api("cache", { method: "DELETE" });
}
export function download(name: string, s: string) {
  let a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([s], { type: "text/plain;charset=utf-8" }),
  );
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
export function saveWord(w: Word) {
  if (!w.meaning) {
    alert("Add an English meaning first.");
    return;
  }
  if (!db.words.some((x) => x.word === w.word && x.sentence === w.sentence)) {
    db.words.unshift({ ...w });
    activity().saves++;
    save();
  }
}
export async function remove(v: Video) {
  db.videos = db.videos.filter((x) => x !== v);
  files.delete(v.id);
  await del("file:" + v.id);
  save();
}
