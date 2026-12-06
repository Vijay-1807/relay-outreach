import { cleanProfile, composeDraft, demoProfile, extractFacts, rankFounders } from './outreach.mjs';
import { extractPdfText } from './pdf-text.mjs';

const storageKey = 'relay-workspace-v1';
const inbox = 'review@relay.test';
const directoryPromise = fetch('/startups.json').then((response) => {
  if (!response.ok) throw new Error('Could not load the startup directory.');
  return response.json();
});

function workspace() {
  const data = localStorage.getItem(storageKey);
  return data ? JSON.parse(data) : { profile: demoProfile, drafts: [], saved: [] };
}

function commit(state, result) {
  localStorage.setItem(storageKey, JSON.stringify(state));
  return result;
}

function encode(value) {
  return btoa(String.fromCharCode(...new TextEncoder().encode(value)));
}

function emailContent(draft) {
  const subjectWords = Array.from(draft.subject);
  const subject = [];
  for (let index = 0; index < subjectWords.length; index += 10) {
    subject.push(`=?UTF-8?B?${encode(subjectWords.slice(index, index + 10).join(''))}?=`);
  }
  const body = encode(draft.body.replace(/\r?\n/g, '\r\n')).match(/.{1,76}/g).join('\r\n');
  return [
    'From: Relay Sandbox <no-reply@relay.test>',
    `To: ${inbox}`,
    `Subject: ${subject.join('\r\n ')}`,
    `Date: ${new Date(draft.received).toUTCString().replace('GMT', '+0000')}`,
    `Message-ID: <${draft.id}@relay.test>`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset=UTF-8',
    'Content-Transfer-Encoding: base64',
    '',
    body,
    '',
  ].join('\r\n');
}

async function parseFile(file) {
  if (file.size > 5 * 1024 * 1024) throw new Error('The file is too large.');
  let content = '';
  if (/\.pdf$/i.test(file.name)) {
    try {
      const pdfjs = await import('./pdfjs/pdf.mjs');
      pdfjs.GlobalWorkerOptions.workerSrc = '/pdfjs/pdf.worker.mjs';
      content = await extractPdfText(pdfjs, new Uint8Array(await file.arrayBuffer()));
    } catch {
      throw new Error('This PDF could not be read. Try a text-based PDF, a TXT file, or manual entry.');
    }
  } else if (/\.txt$/i.test(file.name)) {
    content = await file.text();
  }
  if (!content.trim()) throw new Error('No selectable text found. You can enter your background by hand.');
  return extractFacts(content.slice(0, 80000));
}

window.relayHosted = {
  async api(path, method, data) {
    if (path === 'extract' && method === 'POST') return parseFile(data);
    const directory = await directoryPromise;
    const state = workspace();
    if (path === 'profile' && method === 'PUT') {
      const profile = data.demo === true ? demoProfile : cleanProfile(data);
      if (!profile.name) throw new Error('Add your name before saving your background.');
      state.profile = profile;
      return commit(state, profile);
    }
    const founders = directory.flatMap(({ founders, ...company }) => founders.map((founder) => ({ ...company, ...founder })));
    const ranked = rankFounders(state.profile, founders);
    if (path === 'state') return { ...state, companyCount: directory.length, founders: ranked, inbox };
    const [collection, key, action] = path.split('/');
    if (collection === 'founders') {
      const person = ranked.find(({ id }) => id === key);
      if (!person) throw new Error('Founder not found.');
      if (action === 'save' && method === 'PUT') {
        state.saved = state.saved.filter((id) => id !== key);
        if (data.saved === true) state.saved.push(key);
        return commit(state, { saved: data.saved === true });
      }
      if (action === 'draft' && method === 'POST') {
        const existing = state.drafts.find((row) => row.founder === key);
        if (existing) return existing;
        const draft = { id: crypto.randomUUID(), founder: key, ...composeDraft(state.profile, person) };
        state.drafts.unshift(draft);
        return commit(state, draft);
      }
    }
    if (collection === 'drafts') {
      const draft = state.drafts.find(({ id }) => id === key);
      if (!draft) throw new Error('Draft not found.');
      if (!action && method === 'PUT') {
        if (draft.received) throw new Error('This message is already captured.');
        const subject = String(data.subject ?? '').replace(/[\r\n]+/g, ' ').trim().slice(0, 180);
        const body = String(data.body ?? '').trim().slice(0, 7500);
        if (!subject || !body) throw new Error('Add a subject and message.');
        Object.assign(draft, { subject, body });
        return commit(state, draft);
      }
      if (action === 'send' && method === 'POST') {
        if (!draft.received) draft.received = new Date().toISOString();
        return commit(state, draft);
      }
      if (action === 'outcome' && method === 'PUT') {
        if (!draft.received) throw new Error('Capture a test email first.');
        if (!['Test sent', 'Replied', 'Follow-up', 'Closed'].includes(data.status)) throw new Error('Choose a valid outcome.');
        Object.assign(draft, { status: data.status, note: String(data.note ?? '').trim().slice(0, 800) });
        return commit(state, draft);
      }
    }
    throw new Error('This action is unavailable.');
  },
  download(id) {
    const draft = workspace().drafts.find((row) => row.id === id);
    if (!draft?.received) throw new Error('Capture a test email first.');
    const url = URL.createObjectURL(new Blob([emailContent(draft)], { type: 'message/rfc822' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `relay-${draft.founder}.eml`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  },
};

await import('./app.js');
