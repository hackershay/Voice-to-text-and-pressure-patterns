Realtime STT + voice-pressure prototype — scaffold

What I added:
- `backend/` — FastAPI WebSocket server with Vosk incremental STT + librosa-based audio features + explainable stress scorer
- `frontend/demo/` — runnable browser demo (mic → WebSocket) for immediate testing
- `frontend/angular/` — Angular `service` + `component` you can drop into an Angular app

Next steps (pick one):
- Run the backend now and open the demo (recommended)
- I can start the backend and serve the demo for you
- I can add Docker + GitHub Actions

Common commands (PowerShell):

# backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r backend\requirements.txt
cd backend
.\.venv\Scripts\Activate.ps1
uvicorn main:app --reload --port 8000

# serve demo (in a new terminal)
python -m http.server 5173 --directory frontend\demo

Security & privacy:
- Prototype runs locally by default. Do not send sensitive audio to cloud STT without consent.

If you'd like, I can now install dependencies and start the backend + demo server in your environment. Approve and I'll run the commands.