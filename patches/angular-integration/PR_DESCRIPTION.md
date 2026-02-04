Title: feat(stt): add realtime voice-transcribe Angular component + service

Summary
- Adds a drop-in `VoiceTranscribeComponent` and `VoiceTranscribeService` that stream microphone audio to a local FastAPI WebSocket (`ws://localhost:8000/ws`).
- Includes in-browser resampling to 16 kHz PCM16, incremental transcript handling, live audio features (pitch, RMS, WPM), and an explainable 0–100 voice-stress score.

Files changed
- src/app/voice-transcribe.service.ts (new)
- src/app/voice-transcribe.component.ts (new)
- src/app/voice-transcribe.component.html (new)

Why
- Provides a ready-to-use UI + service for real-time speech→text and voice-pressure detection. Matches the existing local FastAPI backend prototype.

How to test
1. Start the backend (FastAPI + Vosk): see backend/README.md
2. Serve frontend or run the Angular app and include `VoiceTranscribeComponent` in a page
3. Click Start, speak, verify transcript, features and stress score update

Suggested commit message
feat(stt): add realtime voice-transcribe component + service (mic capture, resample, WS streaming, stress scoring)

Notes
- This is a prototype; tune scoring weights and thresholds for your domain before production.
- Ensure microphone permission and secure the WS endpoint when deploying.

Reviewer checklist
- [ ] Confirm coding style and imports match project conventions
- [ ] Ensure AppModule imports/declares the new component
- [ ] Verify E2E smoke test for microphone capture (optional)