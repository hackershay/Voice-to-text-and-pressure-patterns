import { Component, OnDestroy, OnInit } from '@angular/core';
import { VoiceTranscribeService } from './voice-transcribe.service';
import { Subscription } from 'rxjs';

@Component({
  selector: 'app-voice-transcribe',
  templateUrl: './voice-transcribe.component.html',
  styles: [`.transcript { white-space: pre-wrap; background:#111; color:#0f0; padding:12px; min-height:120px }`]
})
export class VoiceTranscribeComponent implements OnInit, OnDestroy {
  partial = '';
  transcript = '';
  pitch = 0;
  rms = 0;
  wpm = 0;
  score = 0;
  status = 'idle';
  private subs: Subscription[] = [];

  constructor(public svc: VoiceTranscribeService) {}

  ngOnInit() {
    this.svc.connect('ws://localhost:8000/ws');
    this.subs.push(this.svc.partial$.subscribe(p => this.partial = p));
    this.subs.push(this.svc.transcript$.subscribe(t => this.transcript = this.transcript + '\n' + t));
    this.subs.push(this.svc.features$.subscribe(f => { this.pitch = Math.round(f.pitch_median_hz); this.rms = f.rms; }));
    this.subs.push(this.svc.score$.subscribe(s => this.score = s));
    this.subs.push(this.svc.status$.subscribe(s => this.status = s));
    this.subs.push(this.svc.error$.subscribe(e => console.error('STT error:', e)));
  }

  ngOnDestroy(){ this.subs.forEach(s=>s.unsubscribe()); }

  async startMic(){
    try {
      await this.svc.startStreaming();
    } catch (err) {
      console.error(err);
      alert('Failed to start microphone: ' + (err as any).message);
    }
  }

  stop(){ this.svc.stopStreaming(); }
}
