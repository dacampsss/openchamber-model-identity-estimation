import { createHash, randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { createServer, type ServerResponse } from 'node:http';
import { join } from 'node:path';
import { createServiceHost, OPENCHAMBER_SERVICE_DATA_DIR } from '@openchamber/sdk';
import { estimateModel, type Estimate, type Mode } from './dubias';

const host = createServiceHost({ env: process.env });
const token = process.env.OPENCHAMBER_SERVICE_TOKEN;
const port = Number(process.env.OPENCHAMBER_SERVICE_PORT);
if (!token || !Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error('Start this service through OpenChamber.');
}

const dataDirectory = process.env[OPENCHAMBER_SERVICE_DATA_DIR];
if (!dataDirectory) throw new Error('OpenChamber did not provide a service data directory.');
const store = join(dataDirectory, 'estimates');
const running = new Map<string, Mode>();
const failures = new Map<string, string>();

function resultPath(pair: string) {
  return join(store, `${createHash('sha256').update(pair).digest('hex')}.json`);
}

async function loadEstimate(pair: string): Promise<Estimate | null> {
  try {
    return JSON.parse(await readFile(resultPath(pair), 'utf8'));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw error;
  }
}

async function saveEstimate(pair: string, estimate: Estimate) {
  await mkdir(store, { recursive: true, mode: 0o700 });
  const path = resultPath(pair);
  const temporary = `${path}.${randomUUID()}.tmp`;
  try {
    await writeFile(temporary, JSON.stringify(estimate), { flag: 'wx', mode: 0o600 });
    await rename(temporary, path);
  } finally {
    await rm(temporary, { force: true });
  }
}

async function runEstimate(pair: string, directory: string | null, mode: Mode) {
  try {
    const estimate = await estimateModel(host, directory, pair, mode);
    await saveEstimate(pair, estimate).catch(() => {
      throw new Error('The estimate finished, but its result could not be saved.');
    });
  } catch (error) {
    failures.set(pair, error instanceof Error ? error.message : 'The estimate failed.');
  } finally {
    running.delete(pair);
    await host.emit('estimate-changed', pair).catch(() => {});
  }
}

function send(res: ServerResponse, status: number, body: object) {
  res.writeHead(status, { 'Content-Type': 'application/json' }).end(JSON.stringify(body));
}

async function route(method: string | undefined, url: URL, res: ServerResponse) {
  if (method === 'GET' && url.pathname === '/health') return send(res, 200, {});
  if (url.pathname !== '/estimate' || (method !== 'GET' && method !== 'POST')) {
    return send(res, 404, {});
  }
  const pair = url.searchParams.get('pair');
  if (!pair || pair.length > 512) return send(res, 400, { reason: 'No valid session model was provided.' });

  if (method === 'GET') {
    return send(res, 200, {
      estimate: await loadEstimate(pair),
      running: running.get(pair),
      failure: failures.get(pair),
    });
  }

  const mode = url.searchParams.get('mode');
  if (mode !== 'full' && mode !== 'eco') return send(res, 400, { reason: 'Unknown estimation mode.' });
  if (running.size) return send(res, 409, { reason: 'Another estimate is already running.' });
  const directory = url.searchParams.get('directory');
  if (directory && directory.length > 4096) return send(res, 400, { reason: 'The session directory is invalid.' });

  failures.clear();
  running.set(pair, mode);
  send(res, 202, {});
  void runEstimate(pair, directory, mode);
}

createServer((req, res) => {
  if (req.headers.authorization !== `Bearer ${token}`) {
    send(res, 401, {});
    return;
  }
  const url = new URL(req.url ?? '/', 'http://127.0.0.1');
  void route(req.method, url, res).catch(() => {
    send(res, 500, { reason: 'Could not read settings or saved estimates.' });
  });
}).listen(port, '127.0.0.1');
