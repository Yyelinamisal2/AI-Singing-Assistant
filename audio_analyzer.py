import math
import librosa
import numpy as np
from ai_coach import generate_coach_feedback

NOTE_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"]


def hz_to_note_info(hz: float) -> tuple[str, int, int]:
    midi_float = 69 + 12 * math.log2(hz / 440.0)
    midi = int(round(midi_float))
    cents = int(round((midi_float - midi) * 100))
    note = f"{NOTE_NAMES[midi % 12]}{(midi // 12) - 1}"
    return note, midi, cents


def analyze_vocal_audio(file_path: str) -> dict:
    y, sr = librosa.load(file_path, sr=22050, mono=True)
    duration_sec = round(float(librosa.get_duration(y=y, sr=sr)), 2)

    if duration_sec < 0.8:
        raise ValueError("Audio clip is too short (minimum 0.8 seconds).")

    # Fundamental frequency estimation using Librosa YIN
    f0 = librosa.yin(y, fmin=librosa.note_to_hz("C2"), fmax=librosa.note_to_hz("C6"), sr=sr, frame_length=2048, hop_length=512)
    rms = librosa.feature.rms(y=y, frame_length=2048, hop_length=512)[0]
    times = librosa.times_like(f0, sr=sr, hop_length=512)

    rms_db = librosa.amplitude_to_db(rms, ref=1.0)
    voiced_mask = (rms_db > -48.0) & np.isfinite(f0) & (f0 >= 65.0) & (f0 <= 1050.0)
    voiced_f0 = f0[voiced_mask]

    if len(voiced_f0) < 4:
        raise ValueError("No clear vocal pitch detected. Try singing closer to the microphone.")

    low_hz = float(np.percentile(voiced_f0, 5))
    high_hz = float(np.percentile(voiced_f0, 95))
    low_note, low_midi, _ = hz_to_note_info(low_hz)
    high_note, high_midi, _ = hz_to_note_info(high_hz)
    vocal_range = f"{low_note} - {high_note} ({max(0, high_midi - low_midi)} semitones)"

    cents_errors = []
    note_counts = {}
    pitch_contour = []

    for t, freq, db, is_v in zip(times, f0, rms_db, voiced_mask):
        if is_v:
            note, _, cents = hz_to_note_info(float(freq))
            cents_errors.append(abs(cents))
            note_counts[note] = note_counts.get(note, 0) + 1
            pitch_contour.append({"time_sec": round(float(t), 2), "hz": round(float(freq), 1), "note": note, "cents": cents, "rms_db": round(float(db), 1)})
        else:
            pitch_contour.append({"time_sec": round(float(t), 2), "hz": None, "note": None, "cents": None, "rms_db": round(float(db), 1)})

    median_cents = float(np.median(cents_errors)) if cents_errors else 25.0
    pitch_consistency_score = int(np.clip(round(100 - median_cents * 1.45), 25, 100))

    # Stability via frame-to-frame cent deltas
    jumps = 0
    pairs = 0
    unstable_sections = []
    for i in range(1, len(pitch_contour)):
        p, c = pitch_contour[i - 1], pitch_contour[i]
        if p["hz"] and c["hz"]:
            pairs += 1
            cents_diff = abs(1200.0 * math.log2(c["hz"] / p["hz"]))
            if 45.0 < cents_diff < 250.0:
                jumps += 1
                unstable_sections.append({"start_sec": p["time_sec"], "end_sec": c["time_sec"], "issue": "Pitch fluctuation"})

    jump_ratio = jumps / max(1, pairs)
    stability_score = int(np.clip(round(100 - jump_ratio * 210 - min(len(unstable_sections), 6) * 4), 25, 100))

    avg_rms_db = round(float(np.mean(rms_db[rms_db > -55.0])) if np.any(rms_db > -55.0) else -60.0, 1)
    volume_score = int(np.clip(round(88 - max(0.0, -26.0 - avg_rms_db) * 2.4), 25, 95))
    overall_score = int(np.clip(round(pitch_consistency_score * 0.48 + stability_score * 0.34 + volume_score * 0.18), 20, 99))

    # Waveform downsampled to 140 bins
    bins = np.array_split(np.abs(y), 140)
    waveform = [round(float(np.max(b)), 3) if len(b) else 0.0 for b in bins]
    detected_notes = [{"note": n, "count": cnt} for n, cnt in note_counts.items() if cnt >= 2]

    metrics = {
        "duration_sec": duration_sec,
        "overall_score": overall_score,
        "pitch_consistency_score": pitch_consistency_score,
        "stability_score": stability_score,
        "volume_score": volume_score,
        "lowest_note": low_note,
        "highest_note": high_note,
        "vocal_range": vocal_range,
        "avg_rms_db": avg_rms_db,
        "detected_notes": detected_notes,
        "unstable_sections": unstable_sections[:6],
        "waveform": waveform,
        "pitch_contour": pitch_contour[:160],
    }
    metrics["coach_feedback"] = generate_coach_feedback(metrics)
    return metrics
