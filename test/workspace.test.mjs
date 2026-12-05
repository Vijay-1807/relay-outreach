import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { extractFacts, rankFounders } from '../lib/outreach.mjs';

test('matching de-duplicates interest and skill overlap and ignores partial identities', () => {
  const [match] = rankFounders(
    { skills: 'REST, fintech', interests: 'payments', city: '', education: 'UIUCx' },
    [{ name: 'A', company: 'B', location: 'Pune', topics: ['APIs', 'Fintech'], education: ['UIUC'] }],
  );
  assert.equal(match.score, 28);
  assert.deepEqual(match.reasons.map((reason) => reason.kind), ['Interest', 'Skill']);
  assert.equal(extractFacts('Name: Mira Sharma\nEducation: IIT Delhi\nBackend Developer at Acme').companies, 'Acme');
});

function pdfFixture() {
  const content = 'BT /F1 14 Tf 40 720 Td (Name: Mira Sharma) Tj 0 -20 Td (Skills: React, APIs) Tj ET';
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
  ];
  let pdf = '%PDF-1.4\n';
  const offsets = [];
  for (const [index, object] of objects.entries()) {
    offsets.push(String(pdf.length).padStart(10, '0'));
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
  }
  const crossReference = pdf.length;
  return Buffer.from(pdf + `xref\n0 6\n0000000000 65535 f \n${offsets.map((offset) => `${offset} 00000 n \n`).join('')}trailer\n<< /Root 1 0 R /Size 6 >>\nstartxref\n${crossReference}\n%%EOF\n`);
}

test('CV to edited draft, local SMTP receipt and persisted outcome', { timeout: 20000 }, async () => {
  const directory = await mkdtemp(join(tmpdir(), 'relay-test-'));
  const server = spawn(process.execPath, ['server.mjs'], { env: { ...process.env, PORT: '0', HOST: '127.0.0.1', RELAY_DATA_DIR: directory } });
  const closed = once(server, 'close');
  try {
    const base = await new Promise((resolve, reject) => {
      server.stderr.on('data', (chunk) => {
        if (!chunk.toString().includes('ExperimentalWarning')) process.stderr.write(chunk);
      });
      server.once('error', reject);
      server.once('close', (code) => reject(new Error(`Relay stopped with ${code} before startup`)));
      server.stdout.on('data', (chunk) => {
        const address = chunk.toString().match(/http:\/\/127\.0\.0\.1:\d+/);
        if (address) resolve(address[0]);
      });
    });
    const first = await fetch(`${base}/api/state`);
    const cookie = first.headers.get('set-cookie').split(';')[0];
    const state = await first.json();
    assert.equal(state.companyCount, 14);
    assert.equal(state.founders.length, 21);
    async function request(path, method = 'GET', body, type = 'application/json', session = cookie) {
      const response = await fetch(`${base}/api/${path}`, {
        method, headers: { Cookie: session, 'Content-Type': type },
        ...(body !== undefined && { body: type === 'application/json' ? JSON.stringify(body) : body }),
      });
      return { status: response.status, body: await response.json() };
    }
    const pdf = await request('extract', 'POST', pdfFixture(), 'application/pdf');
    assert.equal(pdf.status, 200, JSON.stringify(pdf.body));
    assert.equal(pdf.body.name, 'Mira Sharma');
    assert.equal(pdf.body.skills, 'React, APIs');
    const txt = await request('extract', 'POST', 'Name: Mira Sharma\nInterests: E-commerce\nCity: Bengaluru', 'text/plain');
    assert.equal(txt.body.interests, 'E-commerce');
    const project = 'I built a Shopify order dashboard driven by a REST API.';
    const saved = await request('profile', 'PUT', { ...pdf.body, interests: txt.body.interests, city: txt.body.city, project });
    assert.equal(saved.status, 200);
    const founder = 'arjun-paul';
    const matched = (await request('state')).body.founders.find(({ id }) => id === founder);
    assert.deepEqual(matched.reasons.find(({ kind }) => kind === 'Project fit'), { kind: 'Project fit', values: ['APIs'], points: 12 });
    await request(`founders/${founder}/save`, 'PUT', { saved: true });
    const generated = await request(`founders/${founder}/draft`, 'POST');
    assert.match(generated.body.body, /Mira Sharma/);
    assert.match(generated.body.body, /Shopify integration/);
    assert.match(generated.body.body, /Shopify order dashboard/);
    assert.match(generated.body.context.url, /how-to-connect-your-shopify-store$/);
    const path = `drafts/${generated.body.id}`;
    assert.equal((await request(`${path}/receipt`)).status, 404);
    const edit = await request(path, 'PUT', { subject: 'A brief hello', body: 'Hi Arjun, this is a sandbox test.' });
    assert.equal(edit.body.subject, 'A brief hello');
    assert.deepEqual(edit.body.context, generated.body.context);
    assert.equal((await request(path, 'PUT', { subject: 'X', body: 'Y' }, 'application/json', 'no-session')).status, 404);
    const captured = await request(`${path}/send`, 'POST');
    assert.equal(captured.status, 200, JSON.stringify(captured.body));
    assert.ok(captured.body.received);
    const repeat = await request(`${path}/send`, 'POST');
    assert.equal(repeat.body.received, captured.body.received);
    assert.equal((await request(path, 'PUT', { subject: 'X', body: 'Y' })).status, 409);
    assert.equal((await request(`${path}/receipt`, 'GET', undefined, 'application/json', 'no-session')).status, 404);
    const download = await fetch(`${base}/api/${path}/receipt`, { headers: { Cookie: cookie } });
    assert.equal(download.headers.get('content-type'), 'message/rfc822');
    assert.match(download.headers.get('content-disposition'), /relay-arjun-paul\.eml/);
    const exported = await download.text();
    const db = new DatabaseSync(join(directory, 'relay.sqlite'), { readOnly: true });
    try {
      const receipts = db.prepare('SELECT content FROM receipts').all();
      assert.equal(receipts.length, 1);
      assert.equal(exported, receipts[0].content);
      assert.match(receipts[0].content, /To: review@relay\.test/i);
      assert.match(receipts[0].content, /Subject: A brief hello/i);
      assert.match(receipts[0].content, /this is a sandbox test/i);
    } finally { db.close(); }
    await request(`${path}/outcome`, 'PUT', { status: 'Follow-up', note: 'Recorded during testing.' });
    const updated = (await request('state')).body;
    assert.deepEqual(updated.saved, [founder]);
    assert.equal(updated.drafts[0].status, 'Follow-up');
    assert.equal(updated.drafts[0].note, 'Recorded during testing.');
  } finally {
    server.kill();
    await closed;
    await rm(directory, { recursive: true, force: true });
  }
});
