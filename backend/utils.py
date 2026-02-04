"""Audio processing helpers: PCM conversion, short-window feature extraction, and a simple running scaler for stress scoring."""
import base64
import io
import numpy as np
import librosa

SR = 16000


def pcm16_bytes_to_float32(b: bytes) -> np.ndarray:
    arr = np.frombuffer(b, dtype=np.int16).astype(np.float32) / 32768.0
    return arr


def resample_if_needed(y: np.ndarray, orig_sr: int) -> np.ndarray:
    if orig_sr == SR:
        return y
    return librosa.resample(y, orig_sr=orig_sr, target_sr=SR)


class RunningStats:
    """Simple exponential running mean/std for online z-scoring."""

    def __init__(self, decay=0.99, eps=1e-6):
        self.decay = decay
        self.eps = eps
        self.mean = 0.0
        self.sq_mean = 0.0
        self.initialized = False

    def update(self, x: float):
        if not self.initialized:
            self.mean = x
            self.sq_mean = x * x
            self.initialized = True
            return
        self.mean = self.decay * self.mean + (1 - self.decay) * x
        self.sq_mean = self.decay * self.sq_mean + (1 - self.decay) * (x * x)

    def zscore(self, x: float) -> float:
        var = max(self.sq_mean - self.mean * self.mean, self.eps)
        std = np.sqrt(var)
        return (x - self.mean) / std


# feature extraction for a short audio frame (1s or shorter)
def extract_features(y: np.ndarray, sr: int = SR):
    """Return dict with pitch_median_hz, pitch_var, rms, energy_spikes (count), duration_s"""
    if y.size == 0:
        return {"pitch_median_hz": 0.0, "pitch_var": 0.0, "rms": 0.0, "energy_spikes": 0, "duration_s": 0.0}

    y = resample_if_needed(y, orig_sr=sr)
    duration = y.shape[0] / SR

    # RMS energy
    rms = float(np.mean(librosa.feature.rms(y=y, frame_length=1024, hop_length=512)))

    # Pitch (f0) using a robust estimator (yin) on short frames
    try:
        f0 = librosa.yin(y, fmin=50, fmax=500, sr=SR, frame_length=2048, hop_length=256)
        f0 = f0[~np.isnan(f0)]
        if f0.size:
            pitch_median = float(np.median(f0))
            pitch_var = float(np.var(f0))
        else:
            pitch_median = 0.0
            pitch_var = 0.0
    except Exception:
        pitch_median = 0.0
        pitch_var = 0.0

    # energy spikes (quick heuristic: count frames where rms > 2x median)
    try:
        frame_rms = librosa.feature.rms(y=y, frame_length=512, hop_length=256)[0]
        spikes = int(np.sum(frame_rms > 2.0 * np.median(frame_rms)))
    except Exception:
        spikes = 0

    return {
        "pitch_median_hz": float(pitch_median),
        "pitch_var": float(pitch_var),
        "rms": float(rms),
        "energy_spikes": int(spikes),
        "duration_s": float(duration),
    }


class StressScorer:
    """Combine normalized feature signals into a 0-100 stress score."""

    def __init__(self):
        self.stats = {
            "pitch_var": RunningStats(),
            "rms": RunningStats(),
            "speed_wpm": RunningStats(),
            "spikes": RunningStats(),
        }
        # configurable weights
        self.weights = {"pitch_var": 0.3, "rms": 0.3, "speed_wpm": 0.2, "spikes": 0.2}

    def update_and_score(self, feats: dict, speed_wpm: float) -> dict:
        # update running stats
        self.stats["pitch_var"].update(feats.get("pitch_var", 0.0))
        self.stats["rms"].update(feats.get("rms", 0.0))
        self.stats["spikes"].update(feats.get("energy_spikes", 0))
        self.stats["speed_wpm"].update(speed_wpm)

        # compute z-scores
        z = {
            "pitch_z": float(self.stats["pitch_var"].zscore(feats.get("pitch_var", 0.0))),
            "rms_z": float(self.stats["rms"].zscore(feats.get("rms", 0.0))),
            "speed_z": float(self.stats["speed_wpm"].zscore(speed_wpm)),
            "spikes_z": float(self.stats["spikes"].zscore(feats.get("energy_spikes", 0))),
        }

        # weighted sum -> map to 0..100
        raw = (
            max(0.0, z["pitch_z"]) * self.weights["pitch_var"]
            + max(0.0, z["rms_z"]) * self.weights["rms"]
            + max(0.0, z["speed_z"]) * self.weights["speed_wpm"]
            + max(0.0, z["spikes_z"]) * self.weights["spikes"]
        )
        # heuristic scaling
        score = float(np.tanh(raw) * 100.0)
        return {"score": int(np.clip(score, 0, 100)), "z": z}
