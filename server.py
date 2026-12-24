import hashlib, json, os, sqlite3, subprocess, tempfile, threading, zipfile, re
from difflib import SequenceMatcher
from functools import lru_cache
from pathlib import Path
from typing import Literal
import requests
from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException, Request, Query
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

load_dotenv()
app = FastAPI()
jobs = {}
worker = threading.Lock()


@app.middleware("http")
async def local_api(request: Request, call_next):
    if (
        request.url.path.startswith("/api/")
        and request.headers.get("x-immersion") != "1"
    ):
        from fastapi.responses import Response

        return Response(status_code=403)
    return await call_next(request)


@app.get("/api/captions")
def captions(video: str = Query(pattern=r"^[a-zA-Z0-9_-]{11}$")):
    token = os.getenv("YOUTUBE_TOKEN")
    if not token:
        raise HTTPException(
            403, "No authorized YouTube caption access. Import SRT, VTT or text below."
        )
    url = "https://www.googleapis.com/youtube/v3/captions"
    headers = {"Authorization": "Bearer " + token}
    try:
        r = requests.get(
            url,
            headers=headers,
            params={"part": "snippet", "videoId": video},
            timeout=15,
        )
        r.raise_for_status()
        track = next(
            t
            for t in r.json()["items"]
            if t["snippet"]["language"].split("-")[0] == "hi"
        )
        r = requests.get(
            url + "/" + track["id"], headers=headers, params={"tfmt": "vtt"}, timeout=30
        )
        r.raise_for_status()
        return {"vtt": r.content.decode("utf-8-sig")}
    except (requests.RequestException, StopIteration, KeyError):
        raise HTTPException(
            403,
            "Hindi captions unavailable or permission denied. Import your own transcript.",
        )


@lru_cache(maxsize=1)
def translator():
    import ctranslate2, sentencepiece

    folder = Path("models/hi_en")
    if not folder.exists():
        with tempfile.TemporaryDirectory() as tmp:
            data = requests.get(
                "https://argos-net.com/v1/translate-hi_en-1_1.argosmodel", timeout=90
            ).content
            if (
                hashlib.sha256(data).hexdigest()
                != "f99eadf297073c0f5a320df5d634ebb73e9ab0b819404edf7bd0a0daf6b1ce43"
            ):
                raise RuntimeError("Model checksum mismatch")
            archive = Path(tmp) / "model.zip"
            archive.write_bytes(data)
            with zipfile.ZipFile(archive) as z:
                z.extractall("models")
    return (
        ctranslate2.Translator(str(folder / "model"), device="cpu"),
        sentencepiece.SentencePieceProcessor(
            model_file=str(folder / "sentencepiece.model")
        ),
    )


class Lookup(BaseModel):
    sentence: str = Field(max_length=3000)
    word: str = Field(default="", max_length=150)


translation_lock = threading.Lock()


@app.post("/api/translate")
def translate(q: Lookup):
    if os.getenv("OLLAMA_MODEL") and q.word:
        try:
            prompt = (
                "Explain the selected Hindi/Hinglish word in its sentence. Return JSON strings: "
                "meaning (literal English), context (sense here), english (sentence translation), "
                "roman, root (Hindi), pos, grammar (gender number register conjugation), phrase (idiom if any). Data: "
            )
            r = requests.post(
                "http://127.0.0.1:11434/api/generate",
                json={
                    "model": os.environ["OLLAMA_MODEL"],
                    "stream": False,
                    "format": "json",
                    "prompt": prompt + q.model_dump_json(),
                },
                timeout=60,
            )
            result = json.loads(r.json()["response"])
            return {k: v for k, v in result.items() if isinstance(v, str)}
        except Exception:
            pass
    try:
        with translation_lock:
            model, sp = translator()
        texts = [q.sentence] + ([q.word] if q.word else [])
        if q.word and q.word in q.sentence and q.word != q.sentence:
            texts.append(q.sentence.replace(q.word, "", 1))
        out = model.translate_batch([sp.encode(s, out_type=str) for s in texts])
        values = ["".join(t.hypotheses[0]).replace("▁", " ").strip() for t in out]
        result = dict(zip(["english", "meaning"], values))
        # Estimate the contribution of the selected word by contrasting translations.
        if len(values) == 3:
            full, reduced = [
                re.findall(r"[A-Za-z’']+", t.lower()) for t in (values[0], values[2])
            ]
            changes = [
                full[a:b]
                for op, a, b, _, _ in SequenceMatcher(None, full, reduced).get_opcodes()
                if op in ("delete", "replace")
            ]
            if (
                len(changes) == 1
                and 0 < len(changes[0]) <= 3
                and len(changes[0]) < len(full)
            ):
                guess = " ".join(changes[0])
                if guess not in {"a", "the", "an", "to", "of", "and"}:
                    result["context"] = guess
        return result
    except Exception as exc:
        raise HTTPException(
            503, "Local translation failed. Check model download and server."
        ) from exc


def database():
    con = sqlite3.connect("speech.sqlite")
    con.execute("create table if not exists results(id text primary key, data text)")
    return con


@lru_cache(maxsize=1)
def recognizer(size):
    from faster_whisper import WhisperModel

    return WhisperModel(size, device="cpu", compute_type="int8")


def transcribe(path, key, size):
    import numpy as np

    job = jobs[key]
    try:
        with worker:
            job["status"] = "Loading Whisper (first use downloads model)"
            model = recognizer(size)
            opts = ["-protocol_whitelist", "file,pipe", "-i", path]
            duration_raw = subprocess.check_output(
                [
                    "ffprobe",
                    "-protocol_whitelist",
                    "file,pipe",
                    "-v",
                    "error",
                    "-show_entries",
                    "format=duration",
                    "-of",
                    "csv=p=0",
                    path,
                ]
            ).strip()
            duration = float(duration_raw) if duration_raw not in (b"", b"N/A") else 0
            cues = []
            offset = 0
            with subprocess.Popen(
                [
                    "ffmpeg",
                    "-v",
                    "error",
                    "-nostdin",
                    *opts,
                    "-ac",
                    "1",
                    "-ar",
                    "16000",
                    "-f",
                    "s16le",
                    "-",
                ],
                stdout=subprocess.PIPE,
            ) as proc:
                while chunk := proc.stdout.read(32000 * 60):
                    job["status"] = (
                        f"Transcribing {offset:.0f} / {duration:.0f} seconds"
                        if duration
                        else f"Transcribed {offset:.0f} seconds"
                    )
                    segments, _ = model.transcribe(
                        np.frombuffer(chunk, dtype="<i2").astype("float32") / 32768,
                        language="hi",
                        initial_prompt="नमस्ते। यह बातचीत हिंदी में है।",
                        word_timestamps=True,
                        vad_filter=True,
                    )
                    for segment in segments:
                        group = []
                        for i, w in enumerate(segment.words or []):
                            group.append(w)
                            if (
                                (
                                    i + 1 < len(segment.words)
                                    and segment.words[i + 1].start - w.end > 0.55
                                )
                                or len(group) >= 10
                                or w.end - group[0].start >= 5
                                or w.word.endswith(("।", "?", "!", "."))
                                or i == len(segment.words) - 1
                            ):
                                cues.append(
                                    dict(
                                        start=offset + group[0].start,
                                        end=offset + w.end,
                                        text="".join(x.word for x in group).strip(),
                                        flag=any(x.probability < 0.55 for x in group),
                                    )
                                )
                                group = []
                    offset += len(chunk) / 32000
                    job["progress"] = (
                        min(99, round(100 * offset / duration)) if duration else 0
                    )
                if proc.wait() or not cues:
                    raise ValueError("No readable speech")
            with database() as db:
                db.execute(
                    "insert or replace into results values(?,?)",
                    (key, json.dumps(cues)),
                )
            job.update(status="done", progress=100)
    except Exception as exc:
        job.update(
            status="error",
            detail="Transcription failed. Check FFmpeg, audio and model availability. "
            + str(exc)[:130],
        )
    finally:
        Path(path).unlink(missing_ok=True)


@app.post("/api/speech")
async def speech(
    request: Request, size: Literal["tiny", "base", "small", "medium"] = "small"
):
    digest = hashlib.sha256(("v2" + size).encode())
    with tempfile.NamedTemporaryFile(delete=False) as f:
        try:
            async for part in request.stream():
                f.write(part)
                digest.update(part)
        except BaseException:
            f.close()
            os.unlink(f.name)
            raise
    key = digest.hexdigest()
    with database() as db:
        cached = db.execute("select 1 from results where id=?", (key,)).fetchone()
    if cached or jobs.get(key, {}).get("status") not in (None, "error", "done"):
        os.unlink(f.name)
    else:
        jobs[key] = {"status": "Queued", "progress": 0}
        threading.Thread(
            target=transcribe, args=(f.name, key, size), daemon=True
        ).start()
    return {"key": key}


@app.get("/api/jobs/{key}")
def status(key: str):
    with database() as db:
        row = db.execute("select data from results where id=?", (key,)).fetchone()
    if row:
        return {"status": "done", "cues": json.loads(row[0])}
    job = jobs.get(key)
    if not job or job["status"] == "done":
        raise HTTPException(404, "Job expired. Generate again.")
    return job


@app.delete("/api/cache")
def clear():
    with database() as db:
        db.execute("delete from results")
    return {}


app.mount("/", StaticFiles(directory="dist", html=True, check_dir=False))
