Frontend demo and Angular integration

Files:
- `demo/` — runnable browser demo (open `demo/index.html` or serve with a static server). Immediate way to test the backend.
- `angular/` — Angular `service` + `component` you can drop into an existing Angular app. **The Angular service now includes the full in-browser mic capture + resample logic** so you can use the component out-of-the-box.

Quick test (recommended):
1) Start backend (see `../backend/README.md`).
2) Serve the demo folder locally (or open `demo/index.html` directly):
   - Python simple server: `python -m http.server 5173 --directory frontend/demo`
   - Or use VS Code Live Server extension and open `frontend/demo/index.html`.
3) Click Start (or call `VoiceTranscribeService.startStreaming()` from your app) — the component will stream mic audio to `ws://localhost:8000/ws` by default.

Angular integration:
- Copy `voice-transcribe.service.ts` and `voice-transcribe.component.*` into `src/app/`.
- Declare `VoiceTranscribeComponent` in your `AppModule`.
- Use the service observables (`partial$`, `transcript$`, `features$`, `score$`, `status$`) to hook into UI and telemetry.

Tip: the demo remains the fastest way to iterate; the Angular files are now runnable without extra capture glue.