"""FastAPI WebSocket server: receives PCM16LE chunks (base64), runs Vosk incremental STT,
extracts short-term audio features with librosa, and returns transcripts + stress score.

Prototype (local-only). Configure VOSK_MODEL_PATH env var or put model under ./models/
"""
import os
import json
import base64
import asyncio
import time
from typing import Optional

import numpy as np
from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.responses import HTMLResponse
from vosk import Model, KaldiRecognizer

from utils import pcm16_bytes_to_float32, extract_features, StressScorer, SR


app = FastAPI(title="realtime-stt-stress-prototype")

VOSK_MODEL_PATH = os.environ.get("VOSK_MODEL_PATH", "./models/vosk-model-small-en-us-0.15")
if not os.path.exists(VOSK_MODEL_PATH):
    print(f"WARNING: Vosk model not found at {VOSK_MODEL_PATH}. Download and set VOSK_MODEL_PATH or place model in ./models/")
else:
    model = Model(VOSK_MODEL_PATH)


class ConnectionManager:
    def __init__(self):
        self.active_connections: list[WebSocket] = []

    async def connect(self, websocket: WebSocket):
        await websocket.accept()
        self.active_connections.append(websocket)

    def disconnect(self, websocket: WebSocket):
        self.active_connections.remove(websocket)


mgr = ConnectionManager()


@app.get("/")
async def root():
    return HTMLResponse("<html><body><h3>Realtime STT + Stress prototype</h3><p>Use the WebSocket /ws</p></body></html>")


@app.websocket("/ws")
async def websocket_endpoint(websocket: WebSocket):
    await mgr.connect(websocket)
    scorer = StressScorer()

    # recognizer will be created per-connection
    rec = None
    buffer_bytes = bytearray()
    transcript = ""
    words_since_t = 0
    t0 = time.time()

    try:
        while True:
            msg = await websocket.receive_text()
            data = json.loads(msg)
            typ = data.get("type")

            if typ == "chunk":
                # client sends base64-encoded PCM16LE mono at 16kHz
                b = base64.b64decode(data["audio"])
                buffer_bytes.extend(b)

                if rec is None:
                    # create recognizer lazily once we have audio
                    rec = KaldiRecognizer(model, SR)

                # feed to Vosk (it accepts bytes of PCM16)
                is_final = False
                if rec.AcceptWaveform(b):
                    res = json.loads(rec.Result())
                    text = res.get("text", "")
                    if text:
                        transcript += (" " + text)
                        words_since_t += len(text.split())
                        await websocket.send_text(json.dumps({"type": "final_transcript", "text": text}))
                        is_final = True
                else:
                    res = json.loads(rec.PartialResult())
                    partial = res.get("partial", "")
                    if partial:
                        await websocket.send_text(json.dumps({"type": "partial_transcript", "text": partial}))

                # every ~1s analyze the most recent second
                if len(buffer_bytes) >= SR * 2:  # 16-bit -> 2 bytes per sample
                    frame = bytes(buffer_bytes[-SR * 2 :])
                    y = pcm16_bytes_to_float32(frame)
                    feats = extract_features(y, sr=SR)

                    # speech rate (words per minute) — estimate from words since start
                    elapsed = max(1e-3, time.time() - t0)
                    wpm = (words_since_t / elapsed) * 60.0

                    score_pack = scorer.update_and_score(feats, speed_wpm=wpm)

                    await websocket.send_text(
                        json.dumps({"type": "features", "features": feats, "wpm": float(wpm)})
                    )
                    await websocket.send_text(
                        json.dumps({"type": "stress_score", "score": score_pack["score"], "reason": score_pack["z"]})
                    )

            elif typ == "finalize":
                # client finished streaming
                if rec is not None:
                    res = json.loads(rec.FinalResult())
                    text = res.get("text", "")
                    if text:
                        transcript += (" " + text)
                        await websocket.send_text(json.dumps({"type": "final_transcript", "text": text}))
                await websocket.send_text(json.dumps({"type": "session_end", "transcript": transcript.strip()}))
                break

            else:
                await websocket.send_text(json.dumps({"type": "error", "message": "unknown message type"}))

    except WebSocketDisconnect:
        mgr.disconnect(websocket)
    except Exception as exc:
        try:
            await websocket.send_text(json.dumps({"type": "error", "message": str(exc)}))
        except Exception:
            pass
        mgr.disconnect(websocket)
