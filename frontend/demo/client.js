// Demo client: capture mic, convert to 16kHz PCM16, send base64 chunks to websocket
// Works with the backend at ws://localhost:8000/ws

const WS_URL = (location.protocol === 'https:' ? 'wss:' : 'ws:') + '//localhost:8000/ws';
let ws = null;
let mediaStream = null;
let recorder = null;
let sending = false;

const btnStart = document.getElementById('btnStart');
const btnStop = document.getElementById('btnStop');
const statusEl = document.getElementById('status');
const transcriptEl = document.getElementById('transcript');
const wpmEl = document.getElementById('wpm');
const pitchEl = document.getElementById('pitch');
const rmsEl = document.getElementById('rms');
const scoreEl = document.getElementById('score');
const reasonEl = document.getElementById('reason');

btnStart.onclick = start;
btnStop.onclick = stop;

function setStatus(s){ statusEl.textContent = s }

async function start(){
  setStatus('requesting mic');
  mediaStream = await navigator.mediaDevices.getUserMedia({ audio: true });
  ws = new WebSocket(WS_URL);
  ws.addEventListener('open', () => setStatus('connected'));
  ws.addEventListener('message', onMessage);
  ws.addEventListener('close', () => setStatus('disconnected'));

  // use MediaRecorder to get small blobs and decode to PCM
  recorder = new MediaRecorder(mediaStream, { mimeType: 'audio/webm;codecs=opus' });
  recorder.ondataavailable = async (ev) => {
    if (!sending) return;
    const base64 = await blobToBase6416k(ev.data);
    ws.send(JSON.stringify({ type: 'chunk', audio: base64, ts: Date.now() }));
  };
  recorder.start(250); // 250ms blobs

  sending = true;
  btnStart.disabled = true;
  btnStop.disabled = false;
  setStatus('streaming');
}

async function stop(){
  sending = false;
  btnStart.disabled = false;
  btnStop.disabled = true;
  if (recorder && recorder.state !== 'inactive') recorder.stop();
  if (ws && ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type: 'finalize' }));
  if (mediaStream){ mediaStream.getTracks().forEach(t=>t.stop()); mediaStream = null }
  setStatus('stopped');
}

async function onMessage(ev){
  try{
    const msg = JSON.parse(ev.data);
    if (msg.type === 'partial_transcript'){
      transcriptEl.textContent = msg.text;
    } else if (msg.type === 'final_transcript'){
      transcriptEl.textContent = (transcriptEl.textContent + '\n' + msg.text).trim();
    } else if (msg.type === 'features'){
      wpmEl.textContent = Math.round(msg.wpm || 0);
      pitchEl.textContent = Math.round((msg.features && msg.features.pitch_median_hz) || 0);
      rmsEl.textContent = (msg.features && msg.features.rms).toFixed(3);
    } else if (msg.type === 'stress_score'){
      scoreEl.textContent = msg.score;
      reasonEl.textContent = `(pitch_z:${(msg.reason && msg.reason.pitch_z||0).toFixed(2)})`;
    } else if (msg.type === 'session_end'){
      setStatus('session ended');
    }
  }catch(e){ console.error(e) }
}

// Helpers: decode recorded blob -> AudioBuffer -> resample to 16k -> PCM16 base64
async function blobToBase6416k(blob){
  const ab = await blob.arrayBuffer();
  const ac = new AudioContext();
  const decoded = await ac.decodeAudioData(ab);
  const offline = new OfflineAudioContext(1, Math.ceil(decoded.duration * 16000), 16000);
  const src = offline.createBufferSource();
  // mix to mono
  const mono = offline.createBuffer(1, decoded.length, decoded.sampleRate);
  const inData = decoded.getChannelData(0);
  if (decoded.numberOfChannels > 1){
    // simple average for second channel
    const ch1 = decoded.getChannelData(1);
    for (let i=0;i<inData.length;i++) mono.getChannelData(0)[i] = (inData[i] + ch1[i]) * 0.5;
  } else {
    mono.copyToChannel(inData, 0);
  }
  src.buffer = mono;
  src.connect(offline.destination);
  src.start(0);
  const rendered = await offline.startRendering();
  const float32 = rendered.getChannelData(0);
  // convert to 16-bit PCM
  const pcm16 = floatTo16BitPCM(float32);
  const b64 = arrayBufferToBase64(pcm16.buffer);
  ac.close();
  return b64;
}

function floatTo16BitPCM(float32){
  const l = float32.length;
  const buf = new ArrayBuffer(l * 2);
  const view = new DataView(buf);
  let offset = 0;
  for (let i = 0; i < l; i++, offset += 2){
    let s = Math.max(-1, Math.min(1, float32[i]));
    view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  return new Uint8Array(buf);
}

function arrayBufferToBase64(buffer){
  let binary = '';
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}
