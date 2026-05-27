import express, { type Request, type Response } from 'express';
import { spawn, type ChildProcess } from 'node:child_process';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const REPORT_DIR = path.join(ROOT, 'playwright-report');
const SUMMARY_FILE = path.join(REPORT_DIR, 'summary.json');
const PUBLIC_DIR = path.join(__dirname, 'public');
const PORT = Number(process.env.PORT ?? 3000);

type RunStatus = 'idle' | 'running' | 'done';

interface RunState {
  runId: number;
  status: RunStatus;
  startedAt: string | null;
  finishedAt: string | null;
  durationMs: number | null;
  exitCode: number | null;
  log: string[]; // capped tail of stdout/stderr
}

const LOG_CAP = 400; // last N lines kept in memory

let state: RunState = {
  runId: 0,
  status: 'idle',
  startedAt: null,
  finishedAt: null,
  durationMs: null,
  exitCode: null,
  log: [],
};
let child: ChildProcess | null = null;

function appendLog(chunk: Buffer | string): void {
  const text = typeof chunk === 'string' ? chunk : chunk.toString('utf8');
  for (const line of text.split(/\r?\n/)) {
    if (!line) continue;
    state.log.push(line);
    if (state.log.length > LOG_CAP) state.log.shift();
  }
}

function startRun(): RunState {
  if (state.status === 'running') return state;

  const runId = state.runId + 1;
  const startedAt = new Date();
  state = {
    runId,
    status: 'running',
    startedAt: startedAt.toISOString(),
    finishedAt: null,
    durationMs: null,
    exitCode: null,
    log: [],
  };

  // Use `npx playwright test` so the wrapper stays a thin layer over the
  // standalone suite — same command a reviewer would run by hand.
  child = spawn('npx', ['playwright', 'test'], {
    cwd: ROOT,
    env: { ...process.env, CI: '1', FORCE_COLOR: '0' },
  });

  child.stdout?.on('data', appendLog);
  child.stderr?.on('data', appendLog);
  child.on('close', (code) => {
    const finishedAt = new Date();
    state.status = 'done';
    state.finishedAt = finishedAt.toISOString();
    state.durationMs = finishedAt.getTime() - startedAt.getTime();
    state.exitCode = code;
    child = null;
  });

  return state;
}

async function readSummary(): Promise<unknown | null> {
  try {
    const raw = await readFile(SUMMARY_FILE, 'utf8');
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

const app = express();
app.use(express.json());

app.post('/run', (_req: Request, res: Response) => {
  if (state.status === 'running') {
    return res.status(409).json({ error: 'a run is already in progress', state });
  }
  const next = startRun();
  res.status(202).json(next);
});

app.get('/status', (_req: Request, res: Response) => {
  res.json(state);
});

app.get('/summary', async (_req: Request, res: Response) => {
  const summary = await readSummary();
  if (!summary) return res.status(404).json({ error: 'no summary yet — run the tests first' });
  res.json(summary);
});

// Static HTML report (Playwright's built-in reporter output).
app.use('/report', express.static(REPORT_DIR, { fallthrough: true, index: 'index.html' }));
app.get('/report', async (_req: Request, res: Response) => {
  try {
    await stat(path.join(REPORT_DIR, 'index.html'));
    res.redirect('/report/');
  } catch {
    res.status(404).send('No report yet. POST /run first.');
  }
});

// Wrapper SPA.
app.use('/', express.static(PUBLIC_DIR, { index: 'index.html' }));

app.listen(PORT, () => {
  console.log(`[ludigames-qa] wrapper listening on http://0.0.0.0:${PORT}`);
});
