const paths = {
  overview: '<rect x="3" y="3" width="7" height="8" rx="1"/><rect x="14" y="3" width="7" height="5" rx="1"/><rect x="14" y="12" width="7" height="9" rx="1"/><rect x="3" y="15" width="7" height="6" rx="1"/>',
  discover: '<circle cx="12" cy="12" r="9"/><path d="m16 8-2.5 5.5L8 16l2.5-5.5L16 8Z"/>',
  bookmark: '<path d="M6 5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v16l-6-4-6 4z"/>',
  mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>',
  tracker: '<path d="M4 18v-5m5 5V9m5 9v-3m5 3V5M3 21h18"/><path d="m4 8 5-4 5 4 5-6"/>',
  user: '<circle cx="12" cy="8" r="3.5"/><path d="M5 21v-2a7 7 0 0 1 14 0v2"/>',
  arrow: '<path d="M4 12h15m-6-6 6 6-6 6"/>',
  external: '<path d="M13 4h7v7m0-7-9 9m9 0v5a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h5"/>',
  chevron: '<path d="m9 5 7 7-7 7"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 2.5-3 4m.1 3h.01"/>',
  search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4 4"/>',
  spark: '<path d="M12 3c1 5 4 8 9 9-5 1-8 4-9 9-1-5-4-8-9-9 5-1 8-4 9-9Z"/>',
  building: '<rect x="5" y="3" width="14" height="18" rx="1"/><path d="M9 7h1m4 0h1m-6 4h1m4 0h1m-6 4h1m4 0h1m-4 6v-3h2v3"/>',
  pin: '<path d="M19 10c0 5-7 10-7 10s-7-5-7-10a7 7 0 0 1 14 0Z"/><circle cx="12" cy="10" r="2.5"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  edit: '<path d="m14 5 5 5M4 20l4.5-1 12-12a2 2 0 0 0-3-3l-12 12z"/>',
  upload: '<path d="M12 16V4m-5 5 5-5 5 5M4 16v4h16v-4"/>',
  send: '<path d="m3 4 18 8-18 8 4-8-4-8Zm4 8h14"/>',
  inbox: '<path d="M4 7h16l2 7v5H2v-5l2-7Zm-2 7h6l2 3h4l2-3h6"/>',
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  flask: '<path d="M10 3h4m-4 0v7l-5 8a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-5-8V3M8 15h8"/>',
};
const icon = (name, size = 18) => `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">${paths[name] || ''}</svg>`;
const escapeHtml = (value = '') => String(value ?? '').replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);
const initials = (name = '') => name.trim().split(/\s+/).slice(0, 2).map((word) => word[0] || '').join('').toUpperCase();
const $ = (selector) => document.querySelector(selector);
const shell = $('#shell');
const modal = $('#modal');
const navigation = [
  ['overview', 'Overview', 'overview'], ['discover', 'Discover', 'discover'], ['saved', 'Saved founders', 'bookmark'],
  ['drafts', 'Email drafts', 'mail'], ['tracker', 'Outreach tracker', 'tracker'], ['profile', 'My background', 'user'],
];
const outcomes = ['Test sent', 'Replied', 'Follow-up', 'Closed'];
let state;
let page = 'overview';
let mobileOpen = false;
let search = '';
let sector = '';
let order = 'match';
let evidenceFilter = '';
let limit = 9;
let timer;

async function api(path, method = 'GET', data) {
  if (window.relayHosted) return window.relayHosted.api(path, method, data);
  const raw = data instanceof File;
  const response = await fetch(`/api/${path}`, {
    method,
    ...(data !== undefined && { headers: { 'Content-Type': raw ? (data.name.toLowerCase().endsWith('.pdf') ? 'application/pdf' : 'text/plain') : 'application/json' }, body: raw ? data : JSON.stringify(data) }),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || 'Unable to complete the request.');
  return result;
}

function notify(message) {
  const region = $('#toast');
  clearTimeout(timer);
  region.textContent = message;
  region.classList.add('shown');
  timer = setTimeout(() => region.classList.remove('shown'), 4000);
}

function getPage() {
  const hash = location.hash.slice(1);
  return navigation.some(([key]) => key === hash) ? hash : 'overview';
}

function navigate(key) {
  if (page === key) return;
  location.hash = key;
}

function action(label, name, graphic = '', css = 'secondary', value = '') {
  return `<button type="button" class="button ${css}" data-action="${name}" data-value="${escapeHtml(value)}">${graphic ? icon(graphic, 17) : ''}${label}</button>`;
}

function pageHead(title, description, button = '') {
  return `<div class="page-heading"><div><h1>${title}</h1><p>${description}</p></div>${button}</div>`;
}

function countLabel(amount, noun) { return `${amount} ${noun}${amount === 1 ? '' : 's'}`; }
const sentDrafts = () => state.drafts.filter((draft) => draft.received);
const personBy = (id) => state.founders.find((person) => person.id === id);
const dateLabel = (date) => new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(date));

function sidebar() {
  const counts = { saved: state.saved.length, drafts: state.drafts.length - sentDrafts().length };
  const nav = ([key, label, glyph]) => `<a href="#${key}" class="nav-link ${key === page ? 'current' : ''}" ${key === page ? 'aria-current="page"' : ''}>${icon(glyph)}<span>${label}</span>${counts[key] ? `<small>${counts[key]}</small>` : ''}</a>`;
  return `<aside class="sidebar ${mobileOpen ? 'open' : ''}" id="sidebar">
    <a class="brand" href="#overview"><img src="/mark.svg" width="38" height="38" alt=""><div><strong>Relay<span>.</span></strong><small>Startup outreach</small></div></a>
    <nav aria-label="Workspace"><div class="nav-caption">Workspace</div>${navigation.slice(0, 5).map(nav).join('')}
    <div class="nav-caption second">Settings</div>${nav(navigation[5])}</nav>
    <div class="sidebar-bottom">
      <button type="button" class="nav-link guide-link" data-action="guide">${icon('help')} Workspace guide</button>
      <a href="#profile" class="sidebar-account"><span class="avatar account-avatar">${escapeHtml(initials(state.profile.name))}</span><span><strong>${escapeHtml(state.profile.name)}</strong><small>${state.profile.demo ? 'Demo profile' : 'Your profile'}</small></span>${icon('chevron', 15)}</a>
    </div>
  </aside>`;
}

function avatar(person) {
  return `<span class="avatar ${escapeHtml(person.color)}" aria-hidden="true">${escapeHtml(initials(person.name))}</span>`;
}

function score(person) {
  return `<span class="score ${person.score ? '' : 'neutral'}" title="${person.score} relevance points out of 100"><span></span>${person.score ? `${person.score} pts` : 'No overlap'}</span>`;
}

function bookmark(person) {
  const saved = state.saved.includes(person.id);
  return `<button type="button" class="icon-button bookmark ${saved ? 'is-saved' : ''}" data-action="save" data-value="${person.id}" aria-label="${saved ? 'Remove from saved' : 'Save founder'}" aria-pressed="${saved}">${icon('bookmark', 17)}</button>`;
}

function founderRows(founders) {
  return `<div class="founder-table" role="table" aria-label="Founders ranked by relevance">
    <div class="founder-row table-labels" role="row"><span role="columnheader">Founder</span><span role="columnheader">Match signal</span><span role="columnheader">Score</span><span role="columnheader" class="visually-hidden">Actions</span></div>
    ${founders.map((person) => {
      const reason = person.reasons.find((item) => item.kind === 'Project fit') || person.reasons[0];
      return `<div class="founder-row" role="row">
        <div class="person-cell" role="cell">${avatar(person)}<div><button type="button" class="text-button person-name" data-action="person" data-value="${person.id}">${escapeHtml(person.name)}</button><small>${escapeHtml(person.role)} <span>·</span> ${escapeHtml(person.company)}</small></div></div>
        <div class="reason-cell" role="cell">${reason ? `<span class="reason">${escapeHtml(reason.values[0])}</span>${reason.values.length > 1 ? `<small>+${reason.values.length - 1}</small>` : ''}` : '<span class="muted">Company fit only</span>'}</div>
        <div class="score-cell" role="cell">${score(person)}</div>
        <div class="row-actions" role="cell">${bookmark(person)}<button type="button" class="icon-button row-open" aria-label="Open ${escapeHtml(person.name)} profile" data-action="person" data-value="${person.id}">${icon('chevron', 16)}</button></div>
      </div>`;
    }).join('')}
  </div>`;
}

function overview() {
  const sent = sentDrafts().length;
  const steps = [
    ['profile', 'Add your background', state.profile.demo ? 'Replace the demo profile with yours' : 'Your background is saved', !state.profile.demo],
    ['discover', 'Find your people', 'Review match signals and save founders', Boolean(state.saved.length)],
    ['drafts', 'Review your first draft', 'Edit the details before sending a test', Boolean(state.drafts.length)],
    ['tracker', 'Track your outreach', 'Capture a test and log what happened', Boolean(sent)],
  ];
  const progress = steps.filter((step) => step[3]).length;
  const cards = [
    ['discover', 'discover', state.founders.length, 'Founders to explore', `Across ${state.companyCount} Indian startups`],
    ['saved', 'bookmark', state.saved.length, 'Saved founders', 'Your personal shortlist'],
    ['drafts', 'mail', state.drafts.length - sent, 'Email drafts', 'Ready for your review'],
    ['tracker', 'send', sent, 'Test emails sent', 'Captured in your sandbox'],
  ];
  return `<section class="hero">
    <div class="hero-copy"><div class="hero-kicker"><span></span> YOUR OUTREACH WORKSPACE</div>
      <h1>Good outreach<br>starts with a reason.</h1>
      <p>Find founders at Indian startups, see where you connect, and write an introduction worth reading.</p>
      <div class="hero-actions"><a class="button hero-primary" href="#discover">Explore founders ${icon('arrow', 17)}</a><a class="button hero-secondary" href="#profile">Edit background</a></div>
    </div>
  </section>
  <section class="stats" aria-label="Workspace activity">${cards.map(([route, glyph, amount, title, detail]) => `<a href="#${route}" class="stat"><div class="stat-top"><span class="stat-icon">${icon(glyph, 18)}</span>${icon('external', 14)}</div><div class="stat-measure"><strong>${amount}</strong><span>${title}</span></div><small>${detail}</small></a>`).join('')}</section>
  <div class="overview-grid">
    <section class="panel matches-panel"><header class="panel-head"><div><h2>Top founder matches</h2><p>Ranked using your ${state.profile.demo ? 'demo ' : ''}background and interests.</p></div><a class="inline-link" href="#discover">View all ${icon('arrow', 16)}</a></header>${founderRows(state.founders.slice(0, 5))}</section>
    <section class="panel playbook"><header class="panel-head"><div><h2>Your outreach plan</h2><p>${progress} of 4 steps complete</p></div><span class="plan-icon">${icon('tracker', 18)}</span></header>
      <progress max="4" value="${progress}" aria-label="Outreach progress"></progress>
      <ol>${steps.map(([route, title, detail, done], index) => `<li><a href="#${route}"><span class="step-number ${done ? 'done' : ''}">${done ? icon('check', 14) : index + 1}</span><span><strong>${title}</strong><small>${detail}</small></span>${icon('chevron', 15)}</a></li>`).join('')}</ol>
    </section>
  </div>`;
}

function empty(glyph, title, detail, link, label) {
  return `<div class="empty"><span class="empty-icon">${icon(glyph, 25)}</span><h2>${title}</h2><p>${detail}</p>${link ? `<a href="#${link}" class="button primary">${label} ${icon('arrow', 16)}</a>` : ''}</div>`;
}

function discover() {
  const sectors = [...new Set(state.founders.map((person) => person.sector))].sort();
  return `${pageHead('Discover founders', 'Find people doing work you want to be part of.', `<a class="button secondary" href="#profile">${icon('edit', 16)} Edit background</a>`)}
    <div class="info-strip">${icon('spark', 19)}<div><strong>${state.profile.demo ? 'You’re exploring with a demo profile' : `Ranked for ${escapeHtml(state.profile.name)}`}</strong><small>Scores reflect overlap with your background. Open a founder to see the evidence.</small></div><button class="text-button" data-action="scoring">How it works ${icon('arrow', 15)}</button></div>
    <section class="panel directory"><div class="filters">
      <label class="search">${icon('search')}<span class="visually-hidden">Search founders</span><input type="search" id="founder-search" value="${escapeHtml(search)}" placeholder="Search name, startup, or skill"></label>
      <label class="filter"><span class="visually-hidden">Sector</span><select id="sector"><option value="">All sectors</option>${sectors.map((name) => `<option ${sector === name ? 'selected' : ''}>${escapeHtml(name)}</option>`).join('')}</select></label>
      <label class="filter"><span class="visually-hidden">Sort by</span><select id="order"><option value="match" ${order === 'match' ? 'selected' : ''}>Best match</option><option value="company" ${order === 'company' ? 'selected' : ''}>Company A–Z</option></select></label>
      <label class="filter"><span class="visually-hidden">Engineering evidence</span><select id="evidence-filter"><option value="">Any evidence</option><option value="source" ${evidenceFilter === 'source' ? 'selected' : ''}>Has engineering source</option><option value="project" ${evidenceFilter === 'project' ? 'selected' : ''}>Matches my project</option></select></label>
    </div><div id="results"></div></section>`;
}

function renderResults() {
  const results = $('#results');
  if (!results) return;
  const filter = search.trim().toLowerCase();
  const founders = state.founders.filter((person) => (!sector || person.sector === sector)
    && (evidenceFilter !== 'source' || person.engineering.length)
    && (evidenceFilter !== 'project' || person.engineering.some((source) => source.projectHits.length))
    && (!filter || [person.name, person.company, person.role, person.sector, person.location, ...person.topics,
      ...person.engineering.map((source) => source.title)].join(' ').toLowerCase().includes(filter)));
  if (order === 'company') founders.sort((a, b) => a.company.localeCompare(b.company) || a.name.localeCompare(b.name));
  results.innerHTML = `<p class="result-count" aria-live="polite">${countLabel(founders.length, 'founder')} · ${countLabel(new Set(founders.map((person) => person.company)).size, 'startup')}</p>
    ${founders.length ? founderRows(founders.slice(0, limit)) : empty('search', 'No matching founders', 'Try another keyword or change the filters.')}
    ${founders.length > limit ? `<div class="load-more">${action('Show more founders', 'more')}</div>` : ''}`;
}

function saved() {
  const people = state.founders.filter((person) => state.saved.includes(person.id));
  return `${pageHead('Saved founders', 'Keep your shortlist in one place and draft an introduction when you’re ready.', `<a class="button secondary" href="#discover">Discover founders ${icon('arrow', 17)}</a>`)}
  <section class="panel directory">${people.length ? `<header class="panel-head"><h2>${countLabel(people.length, 'saved founder')}</h2></header>${founderRows(people)}` : empty('bookmark', 'Your shortlist is empty', 'Save a founder from Discover to keep their profile handy.', 'discover', 'Explore founders')}</section>`;
}

const fields = [
  ['name', 'Full name', 'e.g. Aarav Mehta', true], ['goal', 'Target role', 'e.g. Full-stack engineering internship'], ['education', 'Education', 'e.g. B.Tech, IIT Delhi'],
  ['companies', 'Previous companies', 'e.g. Unacademy, a campus lab'], ['skills', 'Skills', 'e.g. TypeScript, React, APIs'], ['interests', 'Interests', 'e.g. Developer tools, Fintech'],
  ['city', 'Preferred city', 'e.g. Bengaluru'],
];

function profile() {
  const candidate = state.profile;
  return `${pageHead('My background', 'Choose the facts Relay can use to find and email relevant founders.', action('Load demo profile', 'demo', 'spark'))}
    <div class="profile-grid"><section class="panel profile-card"><header class="panel-head"><div><h2>Profile details</h2><p>${candidate.demo ? 'You’re viewing sample information. Start fresh or edit the fields below.' : 'Update your profile to refresh your founder matches.'}</p></div>${candidate.demo ? action('Start fresh', 'blank') : ''}</header>
      <form id="profile-form">
        <div class="form-grid">${fields.map(([key, label, placeholder, required]) => `<label>${label}${required ? ' <span class="required">*</span>' : ''}<input name="${key}" maxlength="250" placeholder="${placeholder}" value="${escapeHtml(candidate[key])}" ${required ? 'required' : ''}></label>`).join('')}
          <label class="wide">Project or portfolio highlight<textarea name="project" rows="4" maxlength="600" placeholder="Write one sentence in your own voice about something you built.">${escapeHtml(candidate.project)}</textarea><small>This sentence may be included in your draft.</small></label>
        </div>
        <button class="button primary" type="submit">Save background ${icon('arrow', 17)}</button>
      </form></section>
      <aside class="profile-side"><section class="panel upload-panel"><span class="stat-icon">${icon('upload')}</span><h2>Import from a CV</h2><p>Relay pulls out facts for you to review in the form.</p>
        <label class="drop" id="drop">${icon('upload', 22)}<strong>Choose a file or drop it here</strong><small>Text-based PDF or TXT · up to 5 MB</small><input id="resume" type="file" accept=".pdf,.txt,application/pdf,text/plain"></label>
        <p id="upload-status" role="status"></p>
        <a class="inline-link" href="/sample-cv.txt" download>Download an example ${icon('arrow', 15)}</a>
      </section><section class="panel profile-tip"><h2>What affects matches?</h2><p>Skills and interests connect you to the company’s work. A shared location, school, or previous employer can also add points.</p><button class="text-button inline-link" data-action="scoring">See scoring ${icon('arrow', 15)}</button></section></aside></div>`;
}

function drafts() {
  const list = state.drafts.filter((draft) => !draft.received);
  return `${pageHead('Email drafts', 'Review and edit each introduction before sending it to your test inbox.')}
  <div class="info-strip">${icon('flask', 19)}<div><strong>Sandbox delivery</strong><small>All test messages go to ${state.inbox} inside Relay.</small></div></div>
  ${list.length ? `<section class="panel list">${list.map((draft) => {
    const person = personBy(draft.founder);
    return `<article class="list-row">${avatar(person)}<div class="list-text"><h2>${escapeHtml(draft.subject)}</h2><p>${escapeHtml(person.name)} · ${escapeHtml(person.company)}</p></div><span class="status-pill">Draft</span>${action('Open draft', 'edit', 'edit', 'secondary', draft.id)}</article>`;
  }).join('')}</section>` : `<section class="panel">${empty('mail', 'No drafts to review', 'Open a founder profile and choose Draft email to write your first introduction.', 'discover', 'Explore founders')}</section>`}`;
}

function tracker() {
  const sent = sentDrafts();
  return `${pageHead('Outreach tracker', 'See captured test messages and log what happened next.')}
  <div class="info-strip">${icon('inbox', 20)}<div><strong>Test inbox</strong><small>${window.relayHosted ? 'This demo stores test messages and outcomes in this browser.' : 'Receipts come from the local SMTP inbox. Replies and follow-ups are recorded by you.'}</small></div></div>
  ${sent.length ? `<section class="panel list">${sent.map((draft) => {
    const person = personBy(draft.founder);
    return `<article class="list-row">${avatar(person)}<div class="list-text"><h2>${escapeHtml(person.name)} <small>· ${escapeHtml(person.company)}</small></h2><p>${escapeHtml(draft.subject)} · ${dateLabel(draft.received)}</p></div><span class="status-pill capture">${escapeHtml(draft.status || 'Test sent')}</span>${action('View activity', 'receipt', 'inbox', 'secondary', draft.id)}</article>`;
  }).join('')}</section>` : `<section class="panel">${empty('inbox', 'Your test inbox is empty', 'Send a reviewed draft to see the delivery receipt and add an outcome.', 'drafts', 'Go to drafts')}</section>`}`;
}

function render() {
  page = getPage();
  document.title = `${navigation.find(([key]) => key === page)[1]} · Relay`;
  const content = { overview, discover, saved, profile, drafts, tracker }[page]();
  shell.innerHTML = `${sidebar()}<div class="workspace"><header class="topbar">
    <div class="breadcrumb"><button type="button" class="icon-button menu-toggle" data-action="menu" aria-expanded="${mobileOpen}" aria-controls="sidebar" aria-label="Toggle navigation">${icon('menu', 22)}</button><span class="breadcrumb-base">Workspace</span><span class="breadcrumb-arrow">${icon('chevron', 13)}</span><strong>${navigation.find(([key]) => key === page)[1]}</strong></div>
    <div class="top-actions"><span class="sandbox"><span></span> Sandbox mode</span><button type="button" class="icon-button top-help" data-action="guide" aria-label="Workspace guide">${icon('help', 20)}</button></div>
  </header><main id="content" tabindex="-1">${content}</main><footer><span>Relay</span><span>Indian startup directory <b>·</b> Local test delivery</span></footer></div>`;
  renderResults();
}

function openDialog(title, body, subtitle = '') {
  modal.innerHTML = `<header class="dialog-header"><div><h2 id="dialog-title">${title}</h2>${subtitle ? `<p>${subtitle}</p>` : ''}</div><button type="button" class="icon-button" data-action="close" aria-label="Close dialog">${icon('close', 22)}</button></header><div class="dialog-body">${body}<p class="dialog-error" id="dialog-error" role="alert" hidden></p></div>`;
  if (!modal.open) modal.showModal();
  modal.scrollTop = 0;
}

function personDetails(person) {
  const existing = state.drafts.find((draft) => draft.founder === person.id);
  openDialog(escapeHtml(person.name), `
    <div class="person-intro">${avatar(person)}<div><strong>${escapeHtml(person.company)}</strong><small>${icon('pin', 14)} ${escapeHtml(person.location)} · ${escapeHtml(person.sector)}</small></div>${score(person)}</div>
    <section class="detail-block"><h3>Why this founder ranks here</h3>
    ${person.reasons.length ? `<ul class="match-reasons">${person.reasons.map((reason) => `<li><span>${escapeHtml(reason.kind)}<strong>${escapeHtml(reason.values.join(', '))}</strong></span><b>+${reason.points}</b></li>`).join('')}</ul>` : '<p>There’s no scored overlap with your current profile. You can still explore the company and write an introduction around its work.</p>'}</section>
    <section class="detail-block"><h3>Founder background</h3><p>${escapeHtml(person.bio)}</p><h3>Company focus</h3><p>${escapeHtml(person.summary)}</p><div class="topics">${person.topics.map((topic) => `<span class="reason">${escapeHtml(topic)}</span>`).join('')}</div></section>
    ${person.engineering.length ? `<section class="detail-block"><h3>Engineering evidence</h3><div class="evidence-list">
      ${person.engineering.map((item) => `<article class="evidence-card">
        <a class="inline-link" href="${escapeHtml(item.url)}" target="_blank" rel="noopener">${escapeHtml(item.title)} ${icon('external', 14)}</a>
        <p>${escapeHtml(item.fact)}</p>
        ${item.projectHits.length ? `<span class="reason">Project overlap: ${escapeHtml(item.projectHits.join(', '))}</span>` : ''}
      </article>`).join('')}</div></section>` : ''}
    ${person.publicContact ? `<section class="detail-block"><h3>Published contact</h3><p>${escapeHtml(person.publicContact.address)} · ${escapeHtml(person.publicContact.type)}<br>${escapeHtml(person.publicContact.verification)}</p>
      <a class="inline-link" href="${escapeHtml(person.publicContact.source)}" target="_blank" rel="noopener">Contact source ${icon('external', 14)}</a></section>` : ''}
    <div class="source-links"><a href="${escapeHtml(person.source)}" target="_blank" rel="noopener">Source profile ${icon('external', 15)}</a><a href="${escapeHtml(person.site)}" target="_blank" rel="noopener">Company website ${icon('external', 15)}</a>${person.locationSource ? `<a href="${escapeHtml(person.locationSource)}" target="_blank" rel="noopener">India operations ${icon('external', 15)}</a>` : ''}</div>
    <div class="dialog-actions"><button class="button secondary" data-action="save-person" data-value="${person.id}">${icon('bookmark', 16)} ${state.saved.includes(person.id) ? 'Remove from saved' : 'Save founder'}</button>
    ${existing?.received ? action('View activity', 'receipt', 'inbox', 'primary', existing.id) : action(existing ? 'Open draft' : 'Draft email', 'generate', 'mail', 'primary', person.id)}</div>`,
  `${escapeHtml(person.role)} at ${escapeHtml(person.company)}`);
}

function draftEditor(draft) {
  if (draft.received) return receipt(draft);
  const person = personBy(draft.founder);
  openDialog('Review your email', `
    <form id="draft-form" data-id="${draft.id}">
      <div class="address-row"><span>About</span><strong>${escapeHtml(person.name)} · ${escapeHtml(person.company)}</strong></div>
      <div class="address-row"><span>To</span><strong>${state.inbox}</strong><span class="status-pill capture">Sandbox</span></div>
      ${draft.context ? `<details class="message-preview draft-evidence"><summary>Sources used in the original draft</summary>
        <a class="inline-link" href="${escapeHtml(draft.context.url)}" target="_blank" rel="noopener">${escapeHtml(draft.context.label)} ${icon('external', 14)}</a>
        <p>${escapeHtml(draft.context.fact)}</p>
        ${draft.context.project ? `<p><strong>Your confirmed project</strong><br>${escapeHtml(draft.context.project)}</p>` : ''}
      </details>` : ''}
      <label>Subject<input name="subject" maxlength="180" value="${escapeHtml(draft.subject)}" required></label>
      <label>Message<textarea name="body" maxlength="7500" rows="10" required>${escapeHtml(draft.body)}</textarea></label>
      <div class="dialog-actions"><button type="submit" class="button secondary" value="save">Save draft</button><button type="submit" class="button primary" value="send">${icon('send', 17)} Send test email</button></div>
    </form>`, 'Confirm the details and make the message your own.');
}

function receipt(draft) {
  const person = personBy(draft.founder);
  openDialog('Outreach activity', `
    <div class="receipt-box">${icon('check', 21)}<div><strong>${window.relayHosted ? 'Saved in the browser’s test inbox' : 'Captured in the local SMTP inbox'}</strong><small>${state.inbox} · ${dateLabel(draft.received)}</small></div></div>
    <details class="message-preview"><summary>${escapeHtml(draft.subject)}</summary><p>${escapeHtml(draft.body)}</p></details>
    <div class="receipt-export">${window.relayHosted
      ? `<button type="button" class="text-button inline-link" data-action="download-email" data-value="${draft.id}">Download test email (.eml) ${icon('arrow', 15)}</button>`
      : `<a class="inline-link" href="/api/drafts/${draft.id}/receipt" download>Download captured email (.eml) ${icon('arrow', 15)}</a>`}</div>
    <form id="outcome-form" data-id="${draft.id}">
      <label>Outcome<select name="status">${outcomes.map((status) => `<option ${(draft.status || 'Test sent') === status ? 'selected' : ''}>${status}</option>`).join('')}</select></label>
      <label>Notes<textarea name="note" rows="4" maxlength="800" placeholder="Add context or a next step.">${escapeHtml(draft.note)}</textarea></label>
      <div class="dialog-actions"><button type="submit" class="button primary">Save outcome</button></div>
    </form>`, `${escapeHtml(person.name)} · ${escapeHtml(person.company)}`);
}

async function refresh() {
  state = await api('state');
  render();
}

async function upload(file) {
  const status = $('#upload-status');
  const form = $('#profile-form');
  if (!file || !status || !form) return;
  if (!/\.(pdf|txt)$/i.test(file.name) || file.size > 5 * 1024 * 1024) {
    status.textContent = 'Choose a PDF or TXT file up to 5 MB.';
    return;
  }
  status.textContent = 'Reading your CV…';
  try {
    const facts = await api('extract', 'POST', file);
    if (!form.isConnected) return;
    if (state.profile.demo) form.reset();
    for (const [key, value] of Object.entries(facts)) {
      if (value || state.profile.demo) form.elements[key].value = value;
    }
    status.textContent = 'Check the imported facts, then save your background.';
  } catch (error) {
    status.textContent = error.message;
  }
}

function showGuide() {
  openDialog('Workspace guide', `<ol class="guide-list"><li><a href="#profile">Add your background</a><p>Type a few details or import a CV, then confirm the facts.</p></li><li><a href="#discover">Find founders</a><p>Open a match to see its evidence and the original source.</p></li><li><a href="#drafts">Review an email</a><p>Generate a short introduction from a founder profile and edit it before sending a test.</p></li><li><a href="#tracker">Track outreach</a><p>See your test delivery and record a follow-up, reply or closure.</p></li></ol>`);
}

function showScoring() {
  openDialog('How matching works', `<p>Relay adds points for evidence shared between your background and the directory. A score is a ranking signal out of 100.</p>
    <ul class="match-reasons"><li>Interests <b>18 each, up to 36</b></li><li>Skills <b>10 each, up to 40</b></li><li>Project overlap with an engineering source <b>12</b></li><li>Preferred location <b>8</b></li><li>Shared education <b>20</b></li><li>Past company <b>20</b></li></ul><p>Interest and skill tags refer to the company’s work. An engineering source is a public document or repository. School and employer matches require explicit records about the person.</p>`);
}

document.addEventListener('click', async (event) => {
  const button = event.target.closest('[data-action]');
  if (event.target.closest('a[href^="#"]') && modal.open) modal.close();
  if (!button || button.disabled) return;
  const { action: key, value } = button.dataset;
  try {
    if (key === 'download-email') window.relayHosted.download(value);
    if (key === 'menu') {
      mobileOpen = !mobileOpen;
      $('#sidebar').classList.toggle('open', mobileOpen);
      button.setAttribute('aria-expanded', mobileOpen);
    }
    if (key === 'close') modal.close();
    if (key === 'guide') showGuide();
    if (key === 'scoring') showScoring();
    if (key === 'person') personDetails(personBy(value));
    if (key === 'edit') draftEditor(state.drafts.find((draft) => draft.id === value));
    if (key === 'receipt') receipt(state.drafts.find((draft) => draft.id === value));
    if (key === 'blank') {
      $('#profile-form').querySelectorAll('input, textarea').forEach((field) => { field.value = ''; });
      $('#profile-form').elements.name.focus();
    }
    if (key === 'more') { limit += 9; renderResults(); }
    if (['save', 'save-person', 'demo', 'generate'].includes(key)) {
      button.disabled = true;
      if (key === 'save' || key === 'save-person') {
        const keep = !state.saved.includes(value);
        await api(`founders/${value}/save`, 'PUT', { saved: keep });
        await refresh();
        if (key === 'save-person') {
          personDetails(personBy(value));
          modal.querySelector('[data-action="save-person"]').focus();
        } else {
          shell.querySelector(`[data-action="save"][data-value="${value}"]`)?.focus();
        }
        notify(keep ? 'Founder saved to your shortlist.' : 'Founder removed from your shortlist.');
      }
      if (key === 'demo') {
        if (!state.profile.demo && !window.confirm('Replace your saved background with the sample profile?')) return;
        await api('profile', 'PUT', { demo: true });
        await refresh();
        notify('Demo profile loaded.');
      }
      if (key === 'generate') {
        const draft = await api(`founders/${value}/draft`, 'POST');
        await refresh();
        draftEditor(draft);
        modal.querySelector('input[name="subject"]')?.focus();
      }
    }
  } catch (error) {
    notify(error.message);
  } finally {
    button.disabled = false;
  }
});

document.addEventListener('input', (event) => {
  if (event.target.id === 'founder-search') {
    search = event.target.value;
    limit = 9;
    renderResults();
  }
});
document.addEventListener('change', (event) => {
  if (event.target.id === 'resume') {
    upload(event.target.files[0]);
    event.target.value = '';
  }
  if (event.target.id === 'sector') { sector = event.target.value; limit = 9; renderResults(); }
  if (event.target.id === 'order') { order = event.target.value; limit = 9; renderResults(); }
  if (event.target.id === 'evidence-filter') { evidenceFilter = event.target.value; limit = 9; renderResults(); }
});
document.addEventListener('dragover', (event) => {
  const drop = event.target.closest('#drop');
  if (drop) { event.preventDefault(); drop.classList.add('dragging'); }
});
document.addEventListener('dragleave', (event) => {
  if (!event.target.closest('#drop')?.contains(event.relatedTarget)) $('#drop')?.classList.remove('dragging');
});
document.addEventListener('drop', (event) => {
  if (!event.target.closest('#drop')) return;
  event.preventDefault();
  $('#drop').classList.remove('dragging');
  upload(event.dataTransfer.files[0]);
});

document.addEventListener('submit', async (event) => {
  const form = event.target;
  if (!['profile-form', 'draft-form', 'outcome-form'].includes(form.id)) return;
  event.preventDefault();
  const data = Object.fromEntries(new FormData(form));
  const key = form.dataset.id;
  const buttons = [...form.querySelectorAll('button[type="submit"]')];
  buttons.forEach((button) => { button.disabled = true; });
  const inlineError = $('#dialog-error');
  if (inlineError) inlineError.hidden = true;
  try {
    if (form.id === 'profile-form') {
      await api('profile', 'PUT', data);
      await refresh();
      navigate('discover');
      notify('Background saved. Your matches are updated.');
    }
    if (form.id === 'draft-form') {
      await api(`drafts/${key}`, 'PUT', data);
      if (event.submitter?.value === 'send') {
        const captured = await api(`drafts/${key}/send`, 'POST');
        await refresh();
        receipt(captured);
        notify('Test email captured in Relay.');
      } else {
        await refresh();
        modal.close();
        navigate('drafts');
        notify('Draft saved.');
      }
    }
    if (form.id === 'outcome-form') {
      await api(`drafts/${key}/outcome`, 'PUT', data);
      await refresh();
      modal.close();
      navigate('tracker');
      notify('Outcome saved.');
    }
  } catch (error) {
    if (inlineError) {
      inlineError.textContent = error.message;
      inlineError.hidden = false;
      inlineError.scrollIntoView({ block: 'nearest' });
    } else notify(error.message);
  } finally {
    buttons.forEach((button) => { button.disabled = false; });
  }
});

window.addEventListener('hashchange', () => {
  if (location.hash === '#content') { $('#content')?.focus(); return; }
  if (!state) return;
  if (modal.open) modal.close();
  mobileOpen = false;
  render();
  $('#content').focus({ preventScroll: true });
  window.scrollTo(0, 0);
});

shell.innerHTML = '<div class="startup"><img src="/mark.svg" width="48" height="48" alt=""><p>Loading your workspace…</p></div>';
refresh().catch((error) => {
  shell.innerHTML = `<div class="startup"><h1>Relay couldn’t load</h1><p>${escapeHtml(error.message)}</p><a class="button primary" href="/">Try again</a></div>`;
});
