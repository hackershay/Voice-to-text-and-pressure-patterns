import { Injectable, NgZone } from '@angular/core';
import { Subject } from 'rxjs';

@Injectable({ providedIn: 'root' })
export class VoiceTranscribeService {
  ws: WebSocket | null = null;
  transcript$ = new Subject<string>();
  partial$ = new Subject<string>();
  features$ = new Subject<any>();
  score$ = new Subject<number>();
  status$ = new Subject<string>();
  error$ = new Subject<string>();

  // capture state
  private mediaStream: MediaStream | null = null;
  private recorder: MediaRecorder | null = null;
  private sending = false;

  constructor(private zone: NgZone) {}

  connect(wsUrl: string = 'ws://localhost:8000/ws') {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) return this.ws;
    this.ws = new WebSocket(wsUrl);
    this.ws.onopen = () => this.zone.run(() => this.status$.next('ws_open'));
    this.ws.onclose = () => this.zone.run(() => this.status$.next('ws_closed'));
    this.ws.onerror = (ev) => this.zone.run(() => this.error$.next('WebSocket error'));
    this.ws.onmessage = (ev) => {
      const msg = JSON.parse(ev.data);
      this.zone.run(() => {
        if (msg.type === 'partial_transcript') this.partial$.next(msg.text);
        else if (msg.type === 'final_transcript') this.transcript$.next(msg.text);
        else if (msg.type === 'features') this.features$.next(msg.features);
        else if (msg.type === 'stress_score') this.score$.next(msg.score);
        else if (msg.type === 'session_end') this.status$.next('session_end');
      });
    };
    return this.ws;
  }

  async startStreaming(wsUrl?: string) {
    try {
      this.status$.next('requesting_mic');
      this.mediaStream = await navigator.mediaDevices.getUserMedia({ audio: true });
      this.connect(wsUrl);

      if (!this.ws) throw new Error('WebSocket not available');

      this.recorder = new MediaRecorder(this.mediaStream, { mimeType: 'audio/webm;codecs=opus' });
      this.recorder.ondataavailable = async (ev: BlobEvent) => {
        if (!this.sending) return;
        try {
          const base64 = await this.blobToBase6416k(ev.data);
          this.sendChunk(base64);
        } catch (err: any) {
          this.zone.run(() => this.error$.next(err?.message || String(err)));
        }
      };
      this.recorder.onstart = () => this.zone.run(() => this.status$.next('streaming'));
      this.recorder.onstop = () => this.zone.run(() => this.status$.next('stopped'));
      this.sending = true;
      this.recorder.start(250);
    } catch (err: any) {
      this.error$.next(err?.message || String(err));
      this.status$.next('error');
      this.cleanupStream();
      throw err;
    }
  }

  stopStreaming() {
    this.sending = false;
    if (this.recorder && this.recorder.state !== 'inactive') this.recorder.stop();
    if (this.ws && this.ws.readyState === WebSocket.OPEN) this.finalize();
    this.cleanupStream();
  }

  private cleanupStream() {
    if (this.mediaStream) {
      this.mediaStream.getTracks().forEach((t) => t.stop());
      this.mediaStream = null;
    }
    this.recorder = null;
  }

  sendChunk(base64Pcm16: string) {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    this.ws.send(JSON.stringify({ type: 'chunk', audio: base64Pcm16, ts: Date.now() }));
  }

  finalize() {
    if (!this.ws) return;
    this.ws.send(JSON.stringify({ type: 'finalize' }));
  }

  // --- helpers (ported from demo) ---
  private async blobToBase6416k(blob: Blob): Promise<string> {
    const ab = await blob.arrayBuffer();
    const AudioCtx = (window as any).AudioContext || (window as any).webkitAudioContext;
    const OfflineAudioCtx = (window as any).OfflineAudioContext || (window as any).webkitOfflineAudioContext;
    if (!AudioCtx || !OfflineAudioCtx) throw new Error('Web Audio API not supported');

    const ac = new AudioCtx();
    const decoded = await ac.decodeAudioData(ab.slice(0));

    const targetRate = 16000;
    const offline = new OfflineAudioCtx(1, Math.ceil(decoded.duration * targetRate), targetRate);

    // mix to mono
    const mono = offline.createBuffer(1, decoded.length, decoded.sampleRate);
    const inData = decoded.getChannelData(0);
    if (decoded.numberOfChannels > 1) {
      const ch1 = decoded.getChannelData(1);
      const out = mono.getChannelData(0);
      for (let i = 0; i < inData.length; i++) out[i] = (inData[i] + ch1[i]) * 0.5;
    } else {
      mono.copyToChannel(inData, 0);
    }

    const src = offline.createBufferSource();
    src.buffer = mono;
    src.connect(offline.destination);
    src.start(0);
    const rendered = await offline.startRendering();
    const float32 = rendered.getChannelData(0);
    const pcm16 = this.floatTo16BitPCM(float32);
    const b64 = this.arrayBufferToBase64(pcm16.buffer);
    ac.close();
    return b64;
  }

  private floatTo16BitPCM(float32: Float32Array): Uint8Array {
    const l = float32.length;
    const buf = new ArrayBuffer(l * 2);
    const view = new DataView(buf);
    let offset = 0;
    for (let i = 0; i < l; i++, offset += 2) {
      let s = Math.max(-1, Math.min(1, float32[i]));
      view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
    }
    return new Uint8Array(buf);
  }

  private arrayBufferToBase64(buffer: ArrayBuffer): string {
    let binary = '';
    const bytes = new Uint8Array(buffer);
    const chunkSize = 0x8000;
    for (let i = 0; i < bytes.length; i += chunkSize) {
      binary += String.fromCharCode.apply(null, Array.prototype.slice.call(bytes, i, i + chunkSize));
    }
    return btoa(binary);
  }
}
