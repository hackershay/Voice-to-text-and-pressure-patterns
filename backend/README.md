Realtime STT + voice-pressure prototype (local)

Quick start (Windows PowerShell):

1) Create venv and install

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
```

2) Download a Vosk small model and unpack under `backend/models/` or set `VOSK_MODEL_PATH` env var.

   NOTE: the model directory is excluded from the repository to avoid large binary files. A downloader script is provided:

   ```powershell
   cd backend
   .\download_model.ps1
   ```

Model example and alternate downloads:
https://alphacephei.com/vosk/models

3) Run the server

```powershell
cd backend
.\.venv\Scripts\Activate.ps1
uvicorn main:app --reload --port 8000
```

4) Open the demo client at `frontend/demo/index.html` (served via `Live Server` or open file directly).  The Angular component is provided under `frontend/angular/` for quick integration.

Notes:
- This is a prototype not for clinical use. Tune weights and thresholds for your domain.
- For higher-accuracy batch transcription, run Whisper on recorded files (not included here).