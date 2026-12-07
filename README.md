# AI Singing Assistant – Your Personal AI Vocal Coach

> **Tagline:** *"Discover Your Voice. Improve Your Singing."*

---

## 1. Project Title
**AI Singing Assistant – Your Personal AI Vocal Coach**  
*(Individual College CIA-3 AI Agent & Full-Stack Audio Analysis Project)*

---

## 2. Project Introduction
**AI Singing Assistant** is an interactive web-based vocal coaching studio built to help beginner and intermediate singers understand their voice using real acoustic signal processing. Singers can record directly from their browser microphone or upload vocal clips (`.wav`, `.mp3`, `.ogg`, `.m4a`, `.flac`, `.webm`), view real-time waveforms and pitch contours, inspect their estimated vocal range, receive personalized rule-based coaching feedback, practise guided vocal exercises with built-in reference tones, track progress over time, and download PDF performance reports.

---

## 3. Problem Statement
Beginner vocalists often practise without objective feedback on whether they are singing sharp, flat, unsteady, or too quietly. Professional vocal lessons and studio hardware are expensive and inaccessible for daily practice, while generic audio recorders do not translate raw sound waves into musical notes, vocal range metrics, or actionable coaching advice.

---

## 4. Project Objectives
1. Capture live singing audio via the browser microphone and validate uploaded vocal files.
2. Extract real acoustic features—fundamental frequency ($f_0$), musical notes (`C2`–`C6`), vocal range, pitch consistency, voice stability, and RMS volume—from actual audio signals.
3. Provide an explainable, rule-based **AI Vocal Coach** that generates beginner-friendly strengths, improvement tips, and exercise recommendations without requiring paid external AI APIs.
4. Persist user accounts, singing analysis history, practice logs, and improvement trends in a relational **SQLite** database.
5. Visualize vocal waveforms, pitch contours, and score history using **Chart.js**, and export detailed **PDF** reports.

---

## 5. Technologies Used

### Live Full-Stack Studio (Port 3000)
- **Frontend:** React 19, TypeScript, Tailwind CSS v4, Chart.js, Lucide Icons, Web Audio API (`MediaRecorder` + `AnalyserNode`)
- **Backend:** Node.js + Express + Multer (multipart audio uploads) + FFmpeg (universal audio decoding to 22.05 kHz Mono PCM)
- **AI & DSP Engine:** Custom YIN Fundamental Frequency ($f_0$) Pitch Detector + RMS Volume & Stability Analyzer + Rule-Based AI Vocal Coach (`server/audioAnalyzer.ts`, `server/aiCoach.ts`)
- **Database:** SQLite (`better-sqlite3`, stored in `data/vocal_studio.db`)
- **PDF Reports:** PDFKit (`server/pdfReport.ts`)

### Python / Flask + Librosa Reference Backend (`/ai-singing-assistant-flask/`)
- **Framework:** Python 3.11 + Flask + Werkzeug password hashing
- **Audio DSP:** Librosa (`librosa.yin`, `librosa.feature.rms`), NumPy, SoundFile
- **Database & PDF:** SQLite (`sqlite3`) + ReportLab

---

## 6. System Architecture

```text
┌─────────────────────────────────────────────────────────────────────────┐
│                        Browser Studio (React + Chart.js)                │
│  • Landing & Auth (Register / Login)   • Live Mic Recorder + Waveform   │
│  • Upload Audio / Sample Scale         • Interactive Exercise Timer     │
│  • Results Graphs & PDF Export         • Progress Tracker Dashboard     │
└──────────────────────────────────┬──────────────────────────────────────┘
                                   │ HTTPS / REST + Bearer Token
                                   ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                      Backend API Server (Express / Flask)               │
│  • Scrypt/Werkzeug Auth & Session Check                                 │
│  • Multer File Validation (max 20 MB, temp cleanup after analysis)      │
│  • FFmpeg / Librosa Audio Decoding (22,050 Hz Mono Float32 PCM)         │
│  • YIN Pitch Detection -> Note Mapping -> Range & Stability Scoring     │
│  • Rule-Based AI Vocal Coach Engine -> Personalized Recommendations     │
│  • PDFKit / ReportLab Report Builder                                    │
└──────────────────────────────────┬──────────────────────────────────────┘
                                   │ Parameterized SQL Queries
                                   ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                           SQLite Database                               │
│  users  |  sessions  |  singing_analyses  |  practice_sessions  |  ...  │
└─────────────────────────────────────────────────────────────────────────┘
```

---

## 7. Frontend Explanation
The interface uses a **Red & Black Studio Theme** (`#0B0B0B` deep black canvas, `#171717` charcoal surfaces, `#FF2020` / `#DC143C` crimson accents, and crisp white/silver typography):
- **Landing Page (`LandingPage.tsx`):** Introduces capabilities, studio workflow, and calls to action.
- **Authentication (`AuthPage.tsx`):** Registration (Name, Email, Password, Vocal Focus) and Sign In with validation.
- **Dashboard (`DashboardView.tsx`):** Displays welcome banner, quick-launch Record/Upload buttons, 4 summary KPI cards, performance trend Chart.js graph, and recent analyses.
- **Recording & Upload Studio (`StudioAnalyzer.tsx`):** Requests browser microphone permission, draws a live oscilloscope canvas via `AnalyserNode`, tracks recording duration, supports playback and `.webm` download, validates uploaded `.wav`/`.mp3`/`.ogg`/`.m4a`/`.flac` files, and includes a **Sample Vocal Scale** option.
- **Results Page (`ResultsView.tsx`):** Displays Overall Score, Pitch Consistency, Voice Stability, Vocal Range, Chart.js Pitch Contour & Waveform graphs, AI Coach strengths/suggestions, detected notes table, and one-click PDF download.
- **Exercises (`ExercisesView.tsx`):** 6 structured drills (Humming, Breathing, Pitch Matching with Web Audio reference tones, Vocal Warm-up, Scale Practice, Voice Stability) with countdown timer and completion tracking.
- **Progress Tracker (`ProgressView.tsx`):** Searchable history table, improvement delta, and Chart.js progress lines.

---

## 8. Backend Explanation
The backend exposes REST endpoints under `/api/*`:
- `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/logout`, `PATCH /api/auth/profile`
- `GET /api/dashboard`, `GET /api/progress`
- `POST /api/analyses/upload` (validates file type/size, decodes audio, analyses pitch, deletes temporary file immediately in `finally`)
- `POST /api/analyses/sample` (synthesizes a real `C4–G4` harmonic scale WAV and runs the exact DSP pipeline)
- `GET /api/analyses/:id`, `DELETE /api/analyses/:id`, `GET /api/analyses/:id/report.pdf`
- `POST /api/practice-sessions`

All user-owned routes enforce session token verification and parameterized SQL queries.

---

## 9. AI Agent Functionality (How the Acoustic & Coaching Engine Works)
1. **Audio Decoding:** Any uploaded or browser-recorded file is converted into mono `22,050 Hz` PCM samples.
2. **Pitch Detection (YIN Algorithm):** Each `2048`-sample frame (`~93 ms`, hop `512` samples) runs the Cumulative Mean Normalized Difference Function (CMNDF) with parabolic interpolation between `65 Hz` (`C2`) and `1050 Hz` (`C6`), followed by 3-frame median smoothing.
3. **Musical Note Conversion:** Frequencies ($f$) map to MIDI notes via $m = 69 + 12 \log_2(f / 440)$, yielding note names (`C4`, `D4`, etc.) and cent errors (`-50` to `+50`).
4. **Vocal Range & Stability:** Uses the 5th and 95th percentile voiced frequencies for range (`lowestNote – highestNote`), and flags consecutive frames jumping `> 45 cents` as unstable sections.
5. **Rule-Based AI Vocal Coach (`server/aiCoach.ts` & `ai-singing-assistant-flask/ai_coach.py`):** Evaluates pitch consistency, stability, RMS dBFS loudness, and range breadth against pedagogical rules to produce tailored strengths, corrections, and daily exercise assignments.

---

## 10. Database Explanation
SQLite stores all state across 5 normalized tables:
- `users`: User accounts (`id`, `name`, `email`, `password_hash`, `voice_goal`, `created_at`).
- `sessions`: Active session token hashes with expiration timestamps.
- `singing_analyses`: Saved acoustic metrics, JSON waveforms, pitch contours, detected notes, and AI coach feedback tied to `user_id`.
- `practice_sessions`: Completed vocal exercises and durations.
- `user_progress`: Cached summary statistics (`total_analyses`, `best_score`, `latest_score`, `average_score`, `total_practice_sessions`).

---

## 11. Installation & How to Run

### Running the Full-Stack Studio (Node.js + Vite + FFmpeg)
```bash
npm install
npm run dev
```
Open `http://localhost:3000` in your browser.

### Running the Python Flask + Librosa Backend (Standalone Reference)
```bash
cd ai-singing-assistant-flask
python3 -m venv venv
source venv/bin/activate
pip install -r requirements.txt
python app.py
```

---

## 12. Simple Workflow Summary (For Presentation)
1. **Sign Up / Log In:** Create a personal singer profile.
2. **Capture Voice:** Sing into your microphone (or upload a `.wav`/`.mp3` file, or test the Sample Scale).
3. **Acoustic Analysis:** The server measures your exact notes, vocal range, pitch steadiness, and volume.
4. **Coach Feedback:** The AI Vocal Coach explains what went well and what to practise next.
5. **Practice & Track:** Complete timed vocal drills, re-test your voice, watch your Chart.js score graph rise, and export a PDF report.

---

## 13. Features & Limitations
**Features:** Real browser mic recording, multi-format audio upload, YIN pitch extraction, vocal range & stability detection, Chart.js graphs, rule-based AI coach, 6 timed exercises with reference tones, SQLite history, and PDF reports.  
**Limitations:** Best suited for solo/unaccompanied singing (a cappella); loud background music can confuse single-pitch $f_0$ tracking. Scores are approximate indicators for daily practice, not professional vocal grading.

---

## 14. Future Enhancements
- Real-time karaoke-style target pitch track overlay while singing.
- Vocal separation (Demucs/Spleeter) to analyse singing over instrumental backing tracks.
- Vibrato rate/extent characterization and breath-phrase timing detection.
## Project Demonstration Video

Watch the AI Singing Assistant project demonstration:

[Click here to watch the video](https://drive.google.com/file/d/13_9jRVMkCdO7YOFvR-mP702vqjU2PWUE/view?usp=drive_link)
