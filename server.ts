import dotenv from 'dotenv';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';

dotenv.config();

const PORT = 3000;
const app = express();
app.use(express.json({ limit: '1mb' }));

// Initialize Gemini SDK server-side only
const apiKey = process.env.GEMINI_API_KEY;
const ai = apiKey
  ? new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    })
  : null;

// Lightweight local persistence mimicking Supabase clinic_saves table
const SAVE_DIR = path.resolve(process.cwd(), '.therason_cache');
const SAVE_FILE = path.join(SAVE_DIR, 'clinic_saves.json');

function readSaves(): Record<string, unknown> {
  try {
    if (!fs.existsSync(SAVE_FILE)) return {};
    return JSON.parse(fs.readFileSync(SAVE_FILE, 'utf-8'));
  } catch {
    return {};
  }
}

function writeSaves(data: Record<string, unknown>) {
  try {
    if (!fs.existsSync(SAVE_DIR)) {
      fs.mkdirSync(SAVE_DIR, { recursive: true });
    }
    fs.writeFileSync(SAVE_FILE, JSON.stringify(data, null, 2));
  } catch {
    // Ignore filesystem errors in read-only sandboxes
  }
}

// 1. Background Sync Endpoint (Lightweight JSON of grid coordinates & item IDs)
app.post('/api/clinic/sync', (req, res) => {
  const payload = req.body;
  if (!payload || !payload.studentId) {
    res.status(400).json({ error: 'Missing studentId' });
    return;
  }
  const saves = readSaves();
  const syncedAt = new Date().toISOString();
  saves[payload.studentId] = { ...payload, syncedAt };
  writeSaves(saves);
  res.json({ ok: true, syncedAt });
});

app.get('/api/clinic/load/:studentId', (req, res) => {
  const saves = readSaves();
  const record = saves[req.params.studentId];
  if (!record) {
    res.status(404).json({ error: 'Not found' });
    return;
  }
  res.json(record);
});

// Server-side quota cooldown & transient retry helpers
let geminiQuotaCooldownUntil = 0;
let geminiQuotaLastWarnAt = 0;

interface ParsedGeminiError {
  status: number;
  code: string;
  message: string;
  retryAfterSeconds?: number;
}

function parseGeminiError(err: unknown): ParsedGeminiError {
  const raw = err as {
    status?: number;
    code?: number;
    message?: string;
    error?: { code?: number; status?: string; message?: string; details?: Array<{ retryDelay?: string }> };
  };

  let status = typeof raw?.status === 'number' ? raw.status : typeof raw?.code === 'number' ? raw.code : 500;
  let code = 'UPSTREAM_ERROR';
  let message = raw?.message || 'Gemini request failed';
  let retryAfterSeconds: number | undefined;

  // @google/genai ApiError often embeds JSON inside err.message
  const jsonStart = message.indexOf('{');
  if (jsonStart !== -1) {
    try {
      const parsed = JSON.parse(message.slice(jsonStart));
      const inner = parsed?.error || parsed;
      if (typeof inner?.code === 'number') status = inner.code;
      if (typeof inner?.status === 'string') code = inner.status;
      if (typeof inner?.message === 'string') message = inner.message;
      if (Array.isArray(inner?.details)) {
        for (const d of inner.details) {
          if (typeof d?.retryDelay === 'string') {
            const match = d.retryDelay.match(/(\d+(?:\.\d+)?)s/);
            if (match) retryAfterSeconds = Math.ceil(Number(match[1]));
          }
        }
      }
    } catch {
      // Keep outer message
    }
  }

  if (status === 429 || message.includes('RESOURCE_EXHAUSTED') || message.includes('quota')) {
    status = 429;
    code = 'RESOURCE_EXHAUSTED';
  } else if (status === 403 || message.includes('PERMISSION_DENIED')) {
    status = 403;
    code = 'PERMISSION_DENIED';
  } else if (status === 400 && (message.includes('API_KEY_INVALID') || message.includes('API key'))) {
    status = 400;
    code = 'API_KEY_INVALID';
  } else if (status === 404 || message.includes('NOT_FOUND')) {
    status = 404;
    code = 'NOT_FOUND';
  }

  return { status, code, message, retryAfterSeconds };
}

async function callGeminiWithBackoff<T>(fn: () => Promise<T>, maxRetries = 2): Promise<T> {
  if (Date.now() < geminiQuotaCooldownUntil) {
    const remainingSec = Math.max(1, Math.ceil((geminiQuotaCooldownUntil - Date.now()) / 1000));
    const cooldownErr = new Error(
      JSON.stringify({
        error: {
          code: 429,
          status: 'RESOURCE_EXHAUSTED',
          message: 'Gemini API quota cooldown active.',
          details: [{ retryDelay: `${remainingSec}s` }],
        },
      })
    );
    throw cooldownErr;
  }

  let attempt = 0;
  while (true) {
    try {
      return await fn();
    } catch (err) {
      const parsed = parseGeminiError(err);
      const isShortRateLimit = parsed.status === 429 && (parsed.retryAfterSeconds ?? 60) <= 5;
      const isTransientServer = parsed.status === 500 || parsed.status === 502 || parsed.status === 503 || parsed.status === 504;

      if (attempt < maxRetries && (isShortRateLimit || isTransientServer)) {
        const delayMs = 600 * Math.pow(2, attempt);
        attempt += 1;
        await new Promise((resolve) => setTimeout(resolve, delayMs));
        continue;
      }

      if (parsed.status === 429) {
        const cooldownMs = Math.min((parsed.retryAfterSeconds ?? 300) * 1000, 15 * 60 * 1000);
        geminiQuotaCooldownUntil = Math.max(geminiQuotaCooldownUntil, Date.now() + cooldownMs);
      }
      throw err;
    }
  }
}

function respondWithGeminiError(endpoint: string, err: unknown, res: express.Response) {
  const parsed = parseGeminiError(err);

  if (parsed.status === 429) {
    const now = Date.now();
    if (now - geminiQuotaLastWarnAt > 60_000) {
      geminiQuotaLastWarnAt = now;
      console.warn(`[${endpoint}] Gemini quota exhausted (429). Entering cooldown.`);
    }
    res.status(429).json({
      error:
        'Gemini API quota exceeded. Upgrade to a paid tier or select a billing-enabled API key in Settings > Secrets.',
      code: parsed.code,
      retryAfterSeconds: parsed.retryAfterSeconds ?? 300,
    });
    return;
  }

  if (parsed.status === 400 || parsed.status === 403) {
    console.warn(`[${endpoint}] Gemini API key error (${parsed.status}): ${parsed.code}`);
    res.status(parsed.status).json({
      error: 'Gemini API key error. Please check your API key in Settings > Secrets.',
      code: parsed.code,
    });
    return;
  }

  console.warn(`[${endpoint}] Gemini upstream error (${parsed.status}): ${parsed.message}`);
  res.status(parsed.status >= 400 && parsed.status < 600 ? parsed.status : 502).json({
    error: 'Gemini service temporarily unavailable.',
    code: parsed.code,
  });
}

// 2. Gemini AI: Senior PT Clinical Mentor Evaluation
app.post('/api/clinical/evaluate-plan', async (req, res) => {
  if (!ai) {
    res.status(503).json({
      error: 'Gemini AI is unavailable because no API key is configured.',
      code: 'AI_UNAVAILABLE',
    });
    return;
  }

  const {
    clinicalCase,
    redFlagCorrect,
    selectedDiagnosis,
    diagnosisCorrect,
    selectedTreatment,
    treatmentCorrect,
    plannedSessions,
    frequencyPerWeek,
    selectedModalities,
    homePrecautions,
    studentNote,
    language = 'ar',
  } = req.body || {};

  if (!clinicalCase) {
    res.status(400).json({ error: 'Missing clinicalCase' });
    return;
  }

  const rxSummary =
    typeof plannedSessions === 'number'
      ? `Custom Prescription: ${plannedSessions} sessions at ${frequencyPerWeek ?? 2}x/week; Modalities=[${
          Array.isArray(selectedModalities) && selectedModalities.length > 0
            ? selectedModalities.join(', ')
            : 'None'
        }]; Home/Precautions=[${
          Array.isArray(homePrecautions) && homePrecautions.length > 0
            ? homePrecautions.join(', ')
            : 'None'
        }].`
      : '';

  try {
    const response = await callGeminiWithBackoff(() =>
      ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `You are a senior physiotherapy clinical instructor evaluating a PT student.
Case: ${clinicalCase.chiefComplaintEn}. Clinical Pearl: ${clinicalCase.clinicalPearlEn}.
Student results: Red Flag Screening Correct=${redFlagCorrect}, Diagnosis Chosen="${selectedDiagnosis}" (Correct=${diagnosisCorrect}), Treatment Chosen="${selectedTreatment}" (Correct=${treatmentCorrect}).
${rxSummary}
Student rationale note: "${studentNote || 'None provided'}".
Write concise, encouraging, high-yield clinical mentor feedback in 2-3 sentences in ${language === 'ar' ? 'Arabic (with English medical terms where helpful)' : 'English'}, briefly commenting on their diagnosis and customized session/modality plan.`,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        },
      })
    );

    res.json({ feedback: (response.text ?? '').trim() });
  } catch (err) {
    respondWithGeminiError('/api/clinical/evaluate-plan', err, res);
  }
});

async function startServer() {
  // Never cache the Service Worker or versioned HTML shell so returning users receive updates immediately
  app.use((req, res, next) => {
    if (req.path === '/sw.js' || req.path === '/' || req.path.endsWith('.html')) {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
      res.setHeader('Pragma', 'no-cache');
      res.setHeader('Expires', '0');
    }
    next();
  });

  // Encourage browser & SW caching for static 3D GLB assets and splash artwork
  app.use(['/models', '/assets/aistudio'], (_req, res, next) => {
    res.setHeader('Cache-Control', 'public, max-age=86400, stale-while-revalidate=604800');
    next();
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(
      express.static(distPath, {
        maxAge: '1d',
        setHeaders: (res, filePath) => {
          if (filePath.endsWith('.html') || filePath.endsWith('sw.js')) {
            res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
            res.setHeader('Pragma', 'no-cache');
            res.setHeader('Expires', '0');
          } else if (/\.(glb|webp|png|js|css|woff2)$/i.test(filePath)) {
            res.setHeader('Cache-Control', 'public, max-age=604800, stale-while-revalidate=2592000');
          }
        },
      })
    );
    app.get('*', (_req, res) => {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`THERASON CLINIC server running on http://localhost:${PORT}`);
  });
}

startServer();
