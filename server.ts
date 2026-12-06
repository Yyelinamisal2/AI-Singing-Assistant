import 'dotenv/config';
import crypto from 'crypto';
import express, { NextFunction, Request, Response } from 'express';
import fs from 'fs';
import multer from 'multer';
import path from 'path';
import { analyzeAudioFile, generateSampleVocalWavBuffer } from './server/audioAnalyzer.ts';
import {
  createSession,
  createUser,
  deleteAnalysis,
  deleteSession,
  getAnalysisById,
  getUserByEmail,
  getUserBySessionToken,
  getUserProgressSummary,
  listAnalysesByUser,
  listPracticeSessions,
  logPracticeSession,
  SafeUser,
  saveAnalysis,
  updateUserProfile,
  verifyPassword,
} from './server/database.ts';
import { buildAnalysisPdfBuffer } from './server/pdfReport.ts';

const PORT = 3000;
const UPLOAD_DIR = path.resolve(process.cwd(), 'uploads');
if (!fs.existsSync(UPLOAD_DIR)) {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

const ALLOWED_EXTENSIONS = new Set(['.wav', '.mp3', '.ogg', '.webm', '.m4a', '.flac', '.aac']);
const MAX_UPLOAD_BYTES = 20 * 1024 * 1024; // 20 MB

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOAD_DIR),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '.webm').toLowerCase();
    const safeExt = ALLOWED_EXTENSIONS.has(ext) ? ext : '.webm';
    cb(null, `vocal_${Date.now()}_${crypto.randomBytes(6).toString('hex')}${safeExt}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: MAX_UPLOAD_BYTES },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    const isAudioMime = file.mimetype.startsWith('audio/') || file.mimetype === 'video/webm';
    if (ALLOWED_EXTENSIONS.has(ext) || isAudioMime) {
      cb(null, true);
    } else {
      cb(new Error('Unsupported file type. Please upload WAV, MP3, OGG, M4A, FLAC, or WebM audio.'));
    }
  },
});

interface AuthedRequest extends Request {
  user?: SafeUser;
  authToken?: string;
}

function extractBearerToken(req: Request): string {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return '';
  return header.slice(7).trim();
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const token = extractBearerToken(req);
  const user = getUserBySessionToken(token);
  if (!user) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }
  req.user = user;
  req.authToken = token;
  next();
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  // Health endpoint
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  // Auth routes
  app.post('/api/auth/register', (req, res) => {
    const { name, email, password, voiceGoal } = req.body ?? {};
    if (typeof name !== 'string' || name.trim().length < 2 || name.trim().length > 80) {
      res.status(400).json({ error: 'Please enter your name (2–80 characters).' });
      return;
    }
    if (typeof email !== 'string' || !EMAIL_RE.test(email.trim())) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    if (typeof password !== 'string' || password.length < 8 || password.length > 128) {
      res.status(400).json({ error: 'Password must be between 8 and 128 characters.' });
      return;
    }

    const existing = getUserByEmail(email);
    if (existing) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }

    const user = createUser(name, email, password, typeof voiceGoal === 'string' ? voiceGoal : 'General Singing');
    const token = createSession(user.id);
    res.status(201).json({ token, user });
  });

  app.post('/api/auth/login', (req, res) => {
    const { email, password } = req.body ?? {};
    if (typeof email !== 'string' || typeof password !== 'string') {
      res.status(400).json({ error: 'Email and password are required.' });
      return;
    }
    const existing = getUserByEmail(email);
    if (!existing || !verifyPassword(password, existing.password_hash)) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    const token = createSession(existing.id);
    res.json({
      token,
      user: {
        id: existing.id,
        name: existing.name,
        email: existing.email,
        voiceGoal: existing.voice_goal,
        createdAt: existing.created_at,
      },
    });
  });

  app.post('/api/auth/logout', requireAuth, (req: AuthedRequest, res) => {
    if (req.authToken) {
      deleteSession(req.authToken);
    }
    res.json({ ok: true });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res) => {
    res.json({ user: req.user });
  });

  app.patch('/api/auth/profile', requireAuth, (req: AuthedRequest, res) => {
    const { name, voiceGoal } = req.body ?? {};
    if (typeof name !== 'string' || name.trim().length < 2 || name.trim().length > 80) {
      res.status(400).json({ error: 'Name must be between 2 and 80 characters.' });
      return;
    }
    const updated = updateUserProfile(
      req.user!.id,
      name,
      typeof voiceGoal === 'string' ? voiceGoal.slice(0, 60) : 'General Singing'
    );
    res.json({ user: updated });
  });

  // Dashboard & Progress
  app.get('/api/dashboard', requireAuth, (req: AuthedRequest, res) => {
    const summary = getUserProgressSummary(req.user!.id);
    res.json({
      user: req.user,
      summary,
    });
  });

  app.get('/api/progress', requireAuth, (req: AuthedRequest, res) => {
    const summary = getUserProgressSummary(req.user!.id);
    res.json(summary);
  });

  // Sample vocal audio stream (real synthesized harmonic C4-D4-E4-G4-E4-C4 scale)
  app.get('/api/sample-audio', (_req, res) => {
    const wavBuf = generateSampleVocalWavBuffer();
    res.setHeader('Content-Type', 'audio/wav');
    res.setHeader('Content-Disposition', 'inline; filename="sample_vocal_scale.wav"');
    res.send(wavBuf);
  });

  // Analyze uploaded or recorded audio
  app.post('/api/analyses/upload', requireAuth, (req: AuthedRequest, res) => {
    upload.single('audio')(req, res, async (err) => {
      if (err) {
        res.status(400).json({ error: err.message || 'Audio upload failed.' });
        return;
      }
      if (!req.file) {
        res.status(400).json({ error: 'Please select or record an audio file to analyse.' });
        return;
      }

      const filePath = path.resolve(req.file.path);
      try {
        const rawTitle = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
        const sourceType = req.body?.sourceType === 'recording' ? 'recording' : 'upload';
        const title =
          rawTitle.slice(0, 80) ||
          (sourceType === 'recording'
            ? `Microphone Take · ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
            : path.basename(req.file.originalname, path.extname(req.file.originalname)).slice(0, 80) || 'Uploaded Vocal');

        const analysis = await analyzeAudioFile(filePath, UPLOAD_DIR);
        const saved = saveAnalysis({
          userId: req.user!.id,
          title,
          sourceType,
          durationSec: analysis.durationSec,
          overallScore: analysis.overallScore,
          pitchConsistencyScore: analysis.pitchConsistencyScore,
          volumeScore: analysis.volumeScore,
          stabilityScore: analysis.stabilityScore,
          lowestNote: analysis.lowestNote,
          highestNote: analysis.highestNote,
          lowestHz: analysis.lowestHz,
          highestHz: analysis.highestHz,
          vocalRange: analysis.vocalRange,
          avgRmsDb: analysis.avgRmsDb,
          detectedNotes: analysis.detectedNotes,
          unstableSections: analysis.unstableSections,
          waveform: analysis.waveform,
          pitchContour: analysis.pitchContour,
          coachFeedback: analysis.coachFeedback,
        });

        res.status(201).json({ analysis: saved });
      } catch (analyzeErr: any) {
        res.status(422).json({
          error: analyzeErr?.message || 'Unable to analyse this audio file. Please try a clearer vocal recording.',
        });
      } finally {
        await fs.promises.unlink(filePath).catch(() => {});
      }
    });
  });

  // Analyze synthesized sample vocal scale through the exact same real DSP pipeline
  app.post('/api/analyses/sample', requireAuth, async (req: AuthedRequest, res) => {
    const sampleFilename = `sample_${Date.now()}_${crypto.randomBytes(4).toString('hex')}.wav`;
    const samplePath = path.resolve(UPLOAD_DIR, sampleFilename);
    try {
      const wavBuf = generateSampleVocalWavBuffer();
      await fs.promises.writeFile(samplePath, wavBuf);
      const analysis = await analyzeAudioFile(samplePath, UPLOAD_DIR);
      const saved = saveAnalysis({
        userId: req.user!.id,
        title: 'Sample Vocal Scale (C4–G4)',
        sourceType: 'sample',
        durationSec: analysis.durationSec,
        overallScore: analysis.overallScore,
        pitchConsistencyScore: analysis.pitchConsistencyScore,
        volumeScore: analysis.volumeScore,
        stabilityScore: analysis.stabilityScore,
        lowestNote: analysis.lowestNote,
        highestNote: analysis.highestNote,
        lowestHz: analysis.lowestHz,
        highestHz: analysis.highestHz,
        vocalRange: analysis.vocalRange,
        avgRmsDb: analysis.avgRmsDb,
        detectedNotes: analysis.detectedNotes,
        unstableSections: analysis.unstableSections,
        waveform: analysis.waveform,
        pitchContour: analysis.pitchContour,
        coachFeedback: analysis.coachFeedback,
      });
      res.status(201).json({ analysis: saved });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Sample analysis failed.' });
    } finally {
      await fs.promises.unlink(samplePath).catch(() => {});
    }
  });

  app.get('/api/analyses', requireAuth, (req: AuthedRequest, res) => {
    const analyses = listAnalysesByUser(req.user!.id, 50);
    res.json({ analyses });
  });

  app.get('/api/analyses/:id', requireAuth, (req: AuthedRequest, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid analysis ID.' });
      return;
    }
    const analysis = getAnalysisById(id, req.user!.id);
    if (!analysis) {
      res.status(404).json({ error: 'Analysis not found.' });
      return;
    }
    res.json({ analysis });
  });

  app.delete('/api/analyses/:id', requireAuth, (req: AuthedRequest, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid analysis ID.' });
      return;
    }
    const deleted = deleteAnalysis(id, req.user!.id);
    if (!deleted) {
      res.status(404).json({ error: 'Analysis not found.' });
      return;
    }
    res.json({ ok: true });
  });

  app.get('/api/analyses/:id/report.pdf', requireAuth, async (req: AuthedRequest, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid analysis ID.' });
      return;
    }
    const analysis = getAnalysisById(id, req.user!.id);
    if (!analysis) {
      res.status(404).json({ error: 'Analysis not found.' });
      return;
    }
    try {
      const pdfBuffer = await buildAnalysisPdfBuffer(analysis, req.user!);
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="vocal-report-${analysis.id}.pdf"`);
      res.send(pdfBuffer);
    } catch {
      res.status(500).json({ error: 'Failed to generate PDF report.' });
    }
  });

  // Practice sessions
  app.post('/api/practice-sessions', requireAuth, (req: AuthedRequest, res) => {
    const { exerciseId, exerciseName, durationSec } = req.body ?? {};
    if (typeof exerciseId !== 'string' || !exerciseId.trim() || typeof exerciseName !== 'string' || !exerciseName.trim()) {
      res.status(400).json({ error: 'Exercise ID and name are required.' });
      return;
    }
    const safeDuration = Math.max(5, Math.min(3600, Math.round(Number(durationSec) || 60)));
    const session = logPracticeSession(req.user!.id, exerciseId.trim(), exerciseName.trim(), safeDuration);
    res.status(201).json({ session });
  });

  app.get('/api/practice-sessions', requireAuth, (req: AuthedRequest, res) => {
    const sessions = listPracticeSessions(req.user!.id, 50);
    res.json({ sessions });
  });

  // Vite integration in development / static dist in production
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`AI Singing Assistant running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
