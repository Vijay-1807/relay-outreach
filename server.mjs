import { createServer } from 'node:http';
import { createHash, randomUUID } from 'node:crypto';
import { mkdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import nodemailer from 'nodemailer';
import { SMTPServer } from 'smtp-server';
import { cleanProfile, composeDraft, demoProfile, extractFacts, rankFounders } from './lib/outreach.mjs';

const directory = JSON.parse(readFileSync(new URL('./data/startups.json', import.meta.url), 'utf8'));
const founders = directory.flatMap(({ founders, ...startup }) => founders.map((founder) => ({ ...startup, ...founder })));
const matchFounder = (profile, id) => rankFounders(profile, founders).find((founder) => founder.id === id);
const DATA_DIR = resolve(process.env.RELAY_DATA_DIR || '.relay');
mkdirSync(DATA_DIR, { recursive: true });
const db = new DatabaseSync(resolve(DATA_DIR, 'relay.sqlite'));
db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA busy_timeout = 3000;
  CREATE TABLE IF NOT EXISTS workspaces (id TEXT PRIMARY KEY, profile TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS saved (workspace TEXT NOT NULL, founder TEXT NOT NULL, PRIMARY KEY(workspace, founder));
  CREATE TABLE IF NOT EXISTS drafts (
    id TEXT PRIMARY KEY, workspace TEXT NOT NULL, founder TEXT NOT NULL, subject TEXT NOT NULL,
    body TEXT NOT NULL, updated TEXT NOT NULL, UNIQUE(workspace, founder)
  );
  CREATE TABLE IF NOT EXISTS receipts (draft TEXT PRIMARY KEY, content TEXT NOT NULL, received TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS draft_context (draft TEXT PRIMARY KEY, evidence TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS outcomes (
    draft TEXT PRIMARY KEY, status TEXT NOT NULL, note TEXT NOT NULL, updated TEXT NOT NULL
  );
`);
const query = (sql, ...args) => db.prepare(sql).get(...args);
const all = (sql, ...args) => db.prepare(sql).all(...args);
const run = (sql, ...args) => db.prepare(sql).run(...args);
const now = () => new Date().toISOString();
const inbox = 'review@relay.test';
const smtpPassword = randomUUID();
const smtp = new SMTPServer({
  disabledCommands: ['STARTTLS'],
  allowInsecureAuth: true,
  size: 48 * 1024,
  onAuth(auth, _session, callback) {
    if (auth.username !== 'relay' || auth.password !== smtpPassword) {
      return callback(Object.assign(new Error('Invalid sandbox credentials'), { responseCode: 535 }));
    }
    callback(null, { user: 'relay' });
  },
  onRcptTo(address, _session, callback) {
    callback(address.address === inbox ? null : new Error('Only the sandbox inbox accepts mail'));
  },
  onData(stream, _session, callback) {
    const chunks = [];
    stream.on('data', (chunk) => chunks.push(chunk));
    stream.on('error', callback);
    stream.on('end', () => {
      const content = Buffer.concat(chunks).toString('utf8');
      const id = content.match(/^X-Relay-Draft: ([a-f0-9-]{36})\r?$/mi)?.[1];
      if (stream.sizeExceeded || !id || !query('SELECT id FROM drafts WHERE id = ?', id)) {
        return callback(new Error('Invalid test message'));
      }
      try {
        run('INSERT OR IGNORE INTO receipts VALUES (?, ?, ?)', id, content, now());
        callback(null, 'Captured in the local inbox');
      } catch (error) {
        callback(error);
      }
    });
  },
});
await new Promise((resolve, reject) => {
  smtp.once('error', reject);
  smtp.listen(0, '127.0.0.1', resolve);
});
const mailer = nodemailer.createTransport({
  host: '127.0.0.1', port: smtp.server.address().port, ignoreTLS: true,
  auth: { user: 'relay', pass: smtpPassword },
  disableFileAccess: true, disableUrlAccess: true,
  connectionTimeout: 4000, socketTimeout: 6000,
});

const files = new Map([
  ['/', ['index.html', 'text/html; charset=utf-8']],
  ['/styles.css', ['styles.css', 'text/css; charset=utf-8']],
  ['/app.js', ['app.js', 'text/javascript; charset=utf-8']],
  ['/mark.svg', ['mark.svg', 'image/svg+xml']],
  ['/sample-cv.txt', ['sample-cv.txt', 'text/plain; charset=utf-8']],
  ['/hero.webp', ['hero.webp', 'image/webp']],
  ['/manrope.woff2', ['manrope.woff2', 'font/woff2']],
  ['/inter.woff2', ['inter.woff2', 'font/woff2']],
].map(([route, [file, type]]) => [route, { data: readFileSync(new URL(`./public/${file}`, import.meta.url)), type }]));

class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

function send(response, status, body) {
  response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  response.end(JSON.stringify(body));
}

async function readBody(request, limit) {
  let total = 0;
  const chunks = [];
  if (Number(request.headers['content-length']) > limit) throw new HttpError(413, 'The file or request is too large.');
  for await (const chunk of request) {
    total += chunk.length;
    if (total > limit) throw new HttpError(413, 'The file or request is too large.');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

async function jsonBody(request) {
  if (!request.headers['content-type']?.startsWith('application/json')) throw new HttpError(415, 'Expected JSON.');
  try {
    const value = JSON.parse((await readBody(request, 48 * 1024)).toString('utf8'));
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error();
    return value;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw new HttpError(400, 'The request was not valid JSON.');
  }
}

function workspace(request, response) {
  const token = request.headers.cookie?.match(/(?:^|;\s*)relay_session=([a-f0-9-]{36})(?:;|$)/i)?.[1];
  const digest = (value) => createHash('sha256').update(value).digest('hex');
  const existing = token && query('SELECT * FROM workspaces WHERE id = ?', digest(token));
  if (existing) return existing;
  const next = randomUUID();
  const profile = JSON.stringify(demoProfile);
  const id = digest(next);
  run('INSERT INTO workspaces VALUES (?, ?)', id, profile);
  response.setHeader('Set-Cookie', `relay_session=${next}; Path=/; HttpOnly; SameSite=Strict; Max-Age=31536000${process.env.RELAY_SECURE_COOKIE === '1' ? '; Secure' : ''}`);
  return { id, profile };
}

const pending = new Set();
const draftQuery = `SELECT d.*, r.received, o.status, o.note, o.updated AS outcomeUpdated, c.evidence
  FROM drafts d LEFT JOIN receipts r ON r.draft = d.id LEFT JOIN outcomes o ON o.draft = d.id
  LEFT JOIN draft_context c ON c.draft = d.id`;
const draftResponse = (row) => {
  const { evidence, ...draft } = row;
  return { ...draft, context: evidence ? JSON.parse(evidence) : null };
};

async function extract(request) {
  const type = request.headers['content-type']?.split(';')[0];
  const data = await readBody(request, 5 * 1024 * 1024);
  let text = '';
  if (type === 'text/plain') {
    text = data.toString('utf8');
  } else if (type === 'application/pdf') {
    let loading;
    try {
      const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
      loading = pdfjs.getDocument({ data: new Uint8Array(data), isEvalSupported: false, disableFontFace: true, verbosity: 0 });
      const doc = await loading.promise;
      for (let page = 1; page <= Math.min(doc.numPages, 10); page += 1) {
        const content = await (await doc.getPage(page)).getTextContent();
        text += content.items.map((item) => item.str + (item.hasEOL ? '\n' : ' ')).join('') + '\n';
      }
    } catch {
      throw new HttpError(422, 'This PDF could not be read. Try a text-based PDF, a TXT file, or manual entry.');
    } finally {
      await loading?.destroy();
    }
  } else {
    throw new HttpError(415, 'Choose a PDF or TXT file.');
  }
  if (!text.trim()) throw new HttpError(422, 'No selectable text found. You can enter your background by hand.');
  return extractFacts(text.slice(0, 80000));
}

async function api(request, response, path) {
  if (request.method !== 'GET') {
    const origin = request.headers.origin;
    if (origin && new URL(origin).host !== request.headers.host) throw new HttpError(403, 'Cross-origin request blocked.');
  }
  const { id, profile: savedProfile } = workspace(request, response);
  const profile = JSON.parse(savedProfile);
  const getDraft = (key) => query(`${draftQuery} WHERE d.id = ? AND d.workspace = ?`, key, id);
  if (path === '/api/state' && request.method === 'GET') {
    return send(response, 200, {
      profile, founders: rankFounders(profile, founders), companyCount: directory.length, inbox,
      saved: all('SELECT founder FROM saved WHERE workspace = ?', id).map(({ founder }) => founder),
      drafts: all(`${draftQuery} WHERE d.workspace = ? ORDER BY d.updated DESC`, id).map(draftResponse),
    });
  }
  if (path === '/api/extract' && request.method === 'POST') return send(response, 200, await extract(request));
  if (path === '/api/profile' && request.method === 'PUT') {
    const input = await jsonBody(request);
    const updated = input.demo === true ? demoProfile : cleanProfile(input);
    if (!updated.name && !input.demo) throw new HttpError(422, 'Add your name before saving your background.');
    run('UPDATE workspaces SET profile = ? WHERE id = ?', JSON.stringify(updated), id);
    return send(response, 200, updated);
  }
  const founderRoute = path.match(/^\/api\/founders\/([\w-]+)\/(save|draft)$/);
  if (founderRoute) {
    const [, key, action] = founderRoute;
    const person = matchFounder(profile, key);
    if (!person) throw new HttpError(404, 'Founder not found.');
    if (action === 'save' && request.method === 'PUT') {
      const { saved: keep } = await jsonBody(request);
      if (keep === true) run('INSERT OR IGNORE INTO saved VALUES (?, ?)', id, key);
      else run('DELETE FROM saved WHERE workspace = ? AND founder = ?', id, key);
      return send(response, 200, { saved: keep === true });
    }
    if (action === 'draft' && request.method === 'POST') {
      const { subject, body, context } = composeDraft(profile, person);
      const draftId = randomUUID();
      db.exec('BEGIN IMMEDIATE');
      try {
        const result = run('INSERT OR IGNORE INTO drafts VALUES (?, ?, ?, ?, ?, ?)', draftId, id, key, subject, body, now());
        if (result.changes) run('INSERT INTO draft_context VALUES (?, ?)', draftId, JSON.stringify(context));
        db.exec('COMMIT');
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      }
      return send(response, 200, draftResponse(query(`${draftQuery} WHERE d.workspace = ? AND d.founder = ?`, id, key)));
    }
  }
  const draftRoute = path.match(/^\/api\/drafts\/([a-f0-9-]{36})(?:\/(send|outcome|receipt))?$/);
  if (draftRoute) {
    const [, key, action] = draftRoute;
    const draft = getDraft(key);
    if (!draft) throw new HttpError(404, 'Draft not found.');
    if (action === 'receipt' && request.method === 'GET') {
      const receipt = query('SELECT content FROM receipts WHERE draft = ?', key);
      if (!receipt) throw new HttpError(404, 'Capture a test email first.');
      response.writeHead(200, {
        'Content-Type': 'message/rfc822',
        'Content-Disposition': `attachment; filename="relay-${draft.founder}.eml"`,
        'Cache-Control': 'no-store',
      });
      return response.end(receipt.content);
    }
    if (!action && request.method === 'PUT') {
      const input = await jsonBody(request);
      if (getDraft(key).received || pending.has(key)) throw new HttpError(409, 'This message is already being sent or captured.');
      const subject = String(input.subject ?? '').replace(/[\r\n]+/g, ' ').trim().slice(0, 180);
      const body = String(input.body ?? '').trim().slice(0, 7500);
      if (!subject || !body) throw new HttpError(422, 'Add a subject and message.');
      run('UPDATE drafts SET subject = ?, body = ?, updated = ? WHERE id = ?', subject, body, now(), key);
      return send(response, 200, draftResponse(getDraft(key)));
    }
    if (action === 'send' && request.method === 'POST') {
      if (draft.received) return send(response, 200, draftResponse(draft));
      if (pending.has(key)) throw new HttpError(409, 'A test send is already in progress.');
      pending.add(key);
      try {
        await mailer.sendMail({
          from: 'Relay Sandbox <no-reply@relay.test>', to: inbox, subject: draft.subject, text: draft.body,
          headers: { 'X-Relay-Draft': key },
        });
        return send(response, 200, draftResponse(getDraft(key)));
      } finally {
        pending.delete(key);
      }
    }
    if (action === 'outcome' && request.method === 'PUT') {
      if (!draft.received) throw new HttpError(409, 'Send a test before adding an outcome.');
      const { status, note } = await jsonBody(request);
      if (!['Test sent', 'Replied', 'Follow-up', 'Closed'].includes(status)) throw new HttpError(422, 'Choose a valid outcome.');
      run(`INSERT INTO outcomes VALUES (?, ?, ?, ?) ON CONFLICT(draft)
        DO UPDATE SET status = excluded.status, note = excluded.note, updated = excluded.updated`, key, status, String(note ?? '').trim().slice(0, 800), now());
      return send(response, 200, draftResponse(getDraft(key)));
    }
  }
  throw new HttpError(404, 'This endpoint does not exist.');
}

const server = createServer(async (request, response) => {
  response.setHeader('X-Content-Type-Options', 'nosniff');
  response.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  response.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; object-src 'none'; base-uri 'none'");
  try {
    const path = new URL(request.url, 'http://localhost').pathname;
    if (path.startsWith('/api/')) return await api(request, response, path);
    const asset = files.get(path);
    if (!asset || !['GET', 'HEAD'].includes(request.method)) throw new HttpError(404, 'Page not found.');
    response.writeHead(200, { 'Content-Type': asset.type, 'Cache-Control': 'no-cache' });
    response.end(request.method === 'HEAD' ? undefined : asset.data);
  } catch (error) {
    if (!error.status) console.error(error);
    if (!response.headersSent) send(response, error.status || 500, { error: error.status ? error.message : 'Something went wrong. Please try again.' });
  }
});

server.listen(Number(process.env.PORT ?? 4173), process.env.HOST || '127.0.0.1', () => {
  console.log(`Relay listening on http://${process.env.HOST || '127.0.0.1'}:${server.address().port}`);
});
