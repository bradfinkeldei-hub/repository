# /// script
# requires-python = "==3.11.*"
# dependencies = [
#   "chatterbox-tts==0.1.7",
#   "fastapi>=0.115",
#   "uvicorn>=0.30",
#   "python-multipart>=0.0.9",
#   "imageio-ffmpeg>=0.5",
#   "setuptools<81",  # the watermarker needs pkg_resources, removed in newer versions
# ]
# ///
"""Voice Studio: clone a voice from an audio file, on your own computer."""

import json
import os
import queue
import re
import shutil
import subprocess
import tempfile
import threading
import time
import traceback
import uuid
import webbrowser
from contextlib import asynccontextmanager
from pathlib import Path

import imageio_ffmpeg
import numpy as np
from fastapi import FastAPI, File, Form, HTTPException, Request, UploadFile
from fastapi.responses import FileResponse, JSONResponse
from pydantic import BaseModel, Field
from starlette.middleware.trustedhost import TrustedHostMiddleware

HERE = Path(__file__).resolve().parent
DATA = Path(os.environ.get("VOICE_STUDIO_DATA", HERE / "data"))
VOICES, CLIPS = DATA / "voices", DATA / "clips"
PORT = int(os.environ.get("VOICE_STUDIO_PORT", "7788"))
FFMPEG = imageio_ffmpeg.get_ffmpeg_exe()

RATE = 24000
MIN_SECONDS, MAX_SECONDS = 6, 30
MAX_UPLOAD = 500 * 1024 * 1024
MAX_TEXT = 5000
IDLE_EXIT = int(os.environ.get("VOICE_STUDIO_IDLE_EXIT", "0"))  # seconds; 0 = never


# ---------- audio ----------

def clean_sample(src: Path, dst: Path) -> np.ndarray:
    """Turn any audio or video file into a level, silence-trimmed mono sample."""
    filters = (
        "highpass=f=60,loudnorm=I=-20:TP=-2,"
        "silenceremove=start_periods=1:start_threshold=-45dB:"
        "stop_periods=-1:stop_duration=0.6:stop_silence=0.3:stop_threshold=-45dB"
    )
    run = subprocess.run(
        [FFMPEG, "-nostdin", "-y", "-v", "error", "-t", "180", "-i", str(src), "-vn",
         "-af", filters, "-ar", str(RATE), "-ac", "1", "-t", str(MAX_SECONDS),
         "-c:a", "pcm_s16le", "-f", "wav", str(dst)],
        capture_output=True,
    )
    if run.returncode or not dst.exists():
        raise ValueError("That file has no audio we can read. Try an MP3, WAV or M4A.")
    raw = subprocess.run(
        [FFMPEG, "-nostdin", "-v", "error", "-i", str(dst), "-f", "s16le", "-"],
        capture_output=True,
    ).stdout
    audio = np.frombuffer(raw, dtype=np.int16).astype(np.float32) / 32768
    if len(audio) < MIN_SECONDS * RATE:
        raise ValueError(
            f"Only {len(audio) / RATE:.0f} seconds of speech found. "
            f"Use a file with at least {MIN_SECONDS}; 15 or more is best."
        )
    return audio


def save_mp3(audio: np.ndarray, dst: Path) -> None:
    pcm = (np.clip(audio, -1, 1) * 32767).astype(np.int16).tobytes()
    tmp = dst.with_suffix(".part")
    subprocess.run(
        [FFMPEG, "-y", "-v", "error", "-f", "s16le", "-ar", str(RATE), "-ac", "1",
         "-i", "pipe:0", "-b:a", "192k", "-f", "mp3", str(tmp)],
        input=pcm, check=True, capture_output=True,
    )
    tmp.replace(dst)


def peaks(audio: np.ndarray, bars: int = 96) -> list[float]:
    levels = np.array([np.sqrt(np.mean(part ** 2)) for part in np.array_split(audio, bars)])
    return [round(float(x), 3) for x in levels / (levels.max() or 1)]


def split_text(text: str, limit: int = 280) -> list[tuple[str, float]]:
    """Break text into short parts the engine reads well, each with a pause after it."""
    parts: list[tuple[str, float]] = []
    for paragraph in re.split(r"\n+", text):
        line, lines = "", []
        for sentence in re.split(r"(?<=[.!?…])\s+", paragraph.strip()):
            while len(sentence) > limit:
                cut = max(sentence.rfind(mark, 0, limit) for mark in (", ", "; ", ": "))
                cut = cut + 1 if cut > limit // 3 else sentence.rfind(" ", 0, limit)
                cut = cut if cut > 0 else limit
                if line:
                    lines.append(line)
                    line = ""
                lines.append(sentence[:cut].strip())
                sentence = sentence[cut:].strip()
            if line and len(line) + len(sentence) + 1 > limit:
                lines.append(line)
                line = sentence
            else:
                line = f"{line} {sentence}".strip()
        if line:
            lines.append(line)
        lines = [item for item in lines if re.search(r"\w", item)]
        parts += [(item, 0.5 if i == len(lines) - 1 else 0.2) for i, item in enumerate(lines)]
    return parts


# ---------- voice engine ----------

class Engine:
    """Chatterbox by Resemble AI (MIT). Watermarks everything it makes."""

    def __init__(self):
        self.status, self.model, self.device = "loading", None, None

    def load(self):
        if self.model:
            return
        self.status = "loading"
        try:
            import torch
            from chatterbox.tts import ChatterboxTTS

            self.device = self.device or (
                "cuda" if torch.cuda.is_available()
                else "mps" if torch.backends.mps.is_available() else "cpu")
            self.model = ChatterboxTTS.from_pretrained(device=self.device)
            self.status = "ready"
        except Exception:
            self.status = "error"
            raise

    def use_cpu(self) -> bool:
        """Fall back from a Mac's graphics chip. True if there was something to change."""
        if self.device != "mps":
            return False
        self.model, self.device = None, "cpu"
        return True

    def prepare(self, sample: Path, energy: float):
        self.model.prepare_conditionals(str(sample), exaggeration=energy)

    def say(self, text: str, energy: float) -> np.ndarray:
        # A livelier delivery speeds up; a lower cfg_weight slows it back down.
        cfg = float(np.clip(0.5 - (energy - 0.5) * 0.5, 0.3, 0.5))
        return self.model.generate(text, exaggeration=energy, cfg_weight=cfg).squeeze(0).numpy()


engine = Engine()
jobs: queue.Queue = queue.Queue()
clips: dict[str, dict] = {}  # clips waiting, running or failed; finished ones live on disk


def make_clip(clip: dict) -> None:
    engine.load()
    clip["state"] = "working"
    parts = split_text(clip["text"])
    clip.update(total=len(parts), done=0)
    engine.prepare(VOICES / clip["voice_id"] / "sample.wav", clip["energy"])
    audio = []
    for text, pause in parts:
        if clip["id"] not in clips:  # deleted while running
            return
        audio += [engine.say(text, clip["energy"]), np.zeros(int(pause * RATE), np.float32)]
        clip["done"] += 1
    joined = np.concatenate(audio[:-1])
    save_mp3(joined, CLIPS / f"{clip['id']}.mp3")
    clip.update(state="ready", seconds=round(len(joined) / RATE, 1))
    write_json(CLIPS / f"{clip['id']}.json", clip)
    if clips.pop(clip["id"], None) is None:
        remove_clip_files(clip["id"])


def worker() -> None:
    try:
        engine.load()
    except Exception:
        traceback.print_exc()
    while True:
        clip = jobs.get()
        if clip["id"] not in clips:
            continue
        try:
            try:
                make_clip(clip)
            except Exception:
                if not engine.use_cpu():
                    raise
                traceback.print_exc()
                make_clip(clip)
        except Exception:
            traceback.print_exc()
            clip["state"] = "failed"
            clip["error"] = (
                "The voice engine couldn't load. Check your internet connection and try again."
                if engine.status == "error" else "That didn't work. Please try again."
            )


last_seen = time.monotonic()


def stop() -> None:
    os._exit(0)  # the engine thread can't be interrupted; files are written atomically


def stop_when_idle() -> None:
    """Free the memory once the page has been closed for a while."""
    while True:
        time.sleep(min(30, IDLE_EXIT))
        busy = engine.status == "loading" or any(
            c["state"] in ("waiting", "working") for c in list(clips.values()))
        if not busy and time.monotonic() - last_seen > IDLE_EXIT:
            stop()


# ---------- storage ----------

def write_json(path: Path, data: dict) -> None:
    tmp = path.with_suffix(".tmp")
    tmp.write_text(json.dumps(data), encoding="utf-8")
    tmp.replace(path)


def read_all(paths) -> list[dict]:
    items = [json.loads(p.read_text(encoding="utf-8")) for p in paths]
    return sorted(items, key=lambda item: item["created"], reverse=True)


def checked(item_id: str) -> str:
    if not re.fullmatch(r"[0-9a-f]{32}", item_id):
        raise HTTPException(404, "Not found.")
    return item_id


def existing(path: Path) -> Path:
    if not path.exists():
        raise HTTPException(404, "Not found.")
    return path


def remove_clip_files(clip_id: str) -> None:
    for ext in ("mp3", "json"):
        (CLIPS / f"{clip_id}.{ext}").unlink(missing_ok=True)


# ---------- web ----------

@asynccontextmanager
async def lifespan(_: FastAPI):
    VOICES.mkdir(parents=True, exist_ok=True)
    CLIPS.mkdir(parents=True, exist_ok=True)
    threading.Thread(target=worker, daemon=True).start()
    if IDLE_EXIT:
        threading.Thread(target=stop_when_idle, daemon=True).start()
    yield


app = FastAPI(lifespan=lifespan, docs_url=None, redoc_url=None, openapi_url=None)


@app.middleware("http")
async def same_site_only(request: Request, call_next):
    """Stop other websites open in the browser from using the studio."""
    origin = request.headers.get("origin")
    if request.method != "GET" and origin and origin != f"http://{request.headers.get('host')}":
        return JSONResponse({"detail": "Not allowed."}, 403)
    return await call_next(request)


app.add_middleware(TrustedHostMiddleware, allowed_hosts=["127.0.0.1", "localhost"])


@app.get("/")
def home():
    return FileResponse(HERE / "index.html", headers={"Cache-Control": "no-cache"})


@app.get("/api/state")
def state():
    global last_seen
    last_seen = time.monotonic()
    waiting = sorted(list(clips.values()), key=lambda c: c["created"], reverse=True)
    return {
        "engine": engine.status,
        "voices": read_all(VOICES.glob("*/voice.json")),
        "clips": waiting + read_all(CLIPS.glob("*.json")),
    }


@app.post("/api/voices")
def add_voice(file: UploadFile = File(...), name: str = Form(...), consent: bool = Form(False)):
    if not consent:
        raise HTTPException(400, "Please confirm you have permission to use this voice.")
    name = " ".join(name.split())[:60]
    if not name:
        raise HTTPException(400, "Give the voice a name.")
    if (file.size or 0) > MAX_UPLOAD:
        raise HTTPException(413, "That file is over 500 MB. Try a shorter one.")
    voice_id = uuid.uuid4().hex
    folder = VOICES / voice_id
    with tempfile.TemporaryDirectory() as tmp:
        src = Path(tmp) / "upload"
        with src.open("wb") as out:
            shutil.copyfileobj(file.file, out)
        folder.mkdir()
        try:
            audio = clean_sample(src, folder / "sample.wav")
        except Exception as error:
            shutil.rmtree(folder)
            if isinstance(error, ValueError):
                raise HTTPException(400, str(error))
            raise
    voice = {"id": voice_id, "name": name, "created": time.time(),
             "seconds": round(len(audio) / RATE, 1), "peaks": peaks(audio)}
    write_json(folder / "voice.json", voice)
    return voice


@app.get("/api/voices/{voice_id}/audio")
def voice_audio(voice_id: str):
    return FileResponse(existing(VOICES / checked(voice_id) / "sample.wav"))


@app.delete("/api/voices/{voice_id}")
def delete_voice(voice_id: str):
    shutil.rmtree(existing(VOICES / checked(voice_id)))
    return {"ok": True}


class Speak(BaseModel):
    voice_id: str
    text: str = Field(max_length=MAX_TEXT)
    energy: float = Field(0.5, ge=0.25, le=1.0)


@app.post("/api/clips")
def speak(body: Speak):
    voice = json.loads(existing(VOICES / checked(body.voice_id) / "voice.json").read_text("utf-8"))
    if not split_text(body.text):
        raise HTTPException(400, "Type something for the voice to say.")
    clip = {"id": uuid.uuid4().hex, "voice_id": voice["id"], "voice": voice["name"],
            "text": body.text.strip(), "energy": body.energy, "created": time.time(),
            "state": "waiting", "done": 0, "total": 0}
    clips[clip["id"]] = clip
    jobs.put(clip)
    return clip


@app.get("/api/clips/{clip_id}/audio")
def clip_audio(clip_id: str):
    return FileResponse(existing(CLIPS / f"{checked(clip_id)}.mp3"), media_type="audio/mpeg")


@app.delete("/api/clips/{clip_id}")
def delete_clip(clip_id: str):
    clips.pop(checked(clip_id), None)
    remove_clip_files(clip_id)
    return {"ok": True}


@app.post("/api/quit")
def quit_app():
    threading.Timer(0.5, stop).start()
    return {"ok": True}


if __name__ == "__main__":
    import uvicorn

    url = f"http://localhost:{PORT}"
    print(f"\n  Voice Studio is opening at {url}\n  Keep this window open while you use it.\n")
    if not os.environ.get("VOICE_STUDIO_NO_BROWSER"):
        threading.Timer(1.5, webbrowser.open, [url]).start()
    uvicorn.run(app, host="127.0.0.1", port=PORT, log_level="warning")
