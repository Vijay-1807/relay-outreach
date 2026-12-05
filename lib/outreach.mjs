const catalog = {
  JavaScript: ['javascript', 'js'],
  TypeScript: ['typescript'],
  React: ['react', 'react.js', 'reactjs'],
  'Node.js': ['node.js', 'nodejs', 'node js'],
  Python: ['python'],
  SQL: ['sql', 'postgresql', 'postgres', 'mysql', 'sqlite'],
  APIs: ['api', 'apis', 'rest', 'graphql', 'webhooks'],
  Docker: ['docker'],
  Kubernetes: ['kubernetes', 'k8s'],
  AWS: ['aws', 'amazon web services'],
  'Machine learning': ['machine learning', 'deep learning', 'ml'],
  'Data engineering': ['data engineering', 'data pipelines', 'etl'],
  'Full-stack': ['full-stack', 'full stack', 'fullstack'],
  Backend: ['backend', 'back end'],
  Frontend: ['frontend', 'front end'],
  Fintech: ['fintech', 'payments'],
  'Developer tools': ['developer tools', 'developer tooling', 'devtools'],
  'Open source': ['open source', 'open-source'],
  'AI infrastructure': ['ai infrastructure', 'mlops', 'llmops'],
  Healthcare: ['healthcare', 'healthtech', 'telemedicine'],
  'E-commerce': ['e-commerce', 'ecommerce', 'marketplaces'],
  Logistics: ['logistics', 'supply chain'],
  Security: ['security', 'cybersecurity'],
  Observability: ['observability', 'monitoring', 'opentelemetry'],
  'Product engineering': ['product engineering'],
  'Geospatial data': ['geospatial data', 'gis', 'satellite imagery', 'remote sensing'],
};

export const demoProfile = {
  name: 'Aarav Mehta',
  goal: 'Full-stack engineering internship',
  education: 'B.Tech in Computer Science',
  companies: '',
  skills: 'TypeScript, React, Node.js, APIs, SQL',
  interests: 'Developer tools, Open source, Fintech',
  city: 'Bengaluru',
  project: 'I built a TypeScript dashboard that connects to a REST API and surfaces job processing errors.',
  demo: true,
};

export const profileFields = ['name', 'goal', 'education', 'companies', 'skills', 'interests', 'city', 'project'];
const normal = (value) => value.toLowerCase().replace(/[^a-z0-9+]+/g, ' ').trim();
const split = (value = '') => value.split(/[,;\n]/).map((part) => part.trim()).filter(Boolean);
const contains = (input, term) => Boolean(normal(term)) && ` ${normal(input)} `.includes(` ${normal(term)} `);
const tags = (text) => Object.entries(catalog).filter(([, aliases]) => aliases.some((alias) => contains(text, alias))).map(([label]) => label);

export function cleanProfile(input) {
  return Object.fromEntries(profileFields.map((key) => [key, String(input[key] ?? '').trim().slice(0, key === 'project' ? 600 : 250)]));
}

export function extractFacts(text) {
  const lines = text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  const labeled = (label) => lines.find((line) => label.test(line))?.split(/:\s*/).slice(1).join(': ') ?? '';
  const name = labeled(/^name:/i) || (lines[0]?.match(/^[\p{L}][\p{L}.'’-]+(?: [\p{L}][\p{L}.'’-]+){1,3}$/u) && !/resume|curriculum|developer|engineer|education|skills|experience/i.test(lines[0]) ? lines[0] : '');
  const education = labeled(/^(education|degree|school):/i) || lines.find((line) => /\b(university|institute of technology|b\.?tech|bachelor|m\.?tech|master of|college)\b/i.test(line)) || '';
  const companies = labeled(/^(companies|employer|employers|past companies):/i) || lines.map((line) => line.match(/^(?:[\w /-]{3,70}?)\s+at\s+([^|,–—]{2,65})(?:\||,|–|—|$)/i)?.[1]?.trim()).filter(Boolean).slice(0, 4).join(', ');
  return cleanProfile({
    name, education, companies,
    skills: labeled(/^skills:/i) || tags(text).filter((tag) => Object.keys(catalog).indexOf(tag) <= 14).join(', '),
    interests: labeled(/^interests:/i) || tags(text).filter((tag) => Object.keys(catalog).indexOf(tag) > 14).join(', '),
    city: labeled(/^(city|location):/i), goal: labeled(/^(goal|target role):/i), project: labeled(/^(project|portfolio highlight):/i),
  });
}

export function rankFounders(profile, founders) {
  const skills = split(profile.skills);
  const interests = split(profile.interests);
  const projectTopics = tags(profile.project || '');
  const overlaps = (terms, topics) => topics.filter((topic) => terms.some((term) => {
    const canonical = tags(term);
    return normal(term) === normal(topic) || canonical.includes(topic);
  }));
  return founders.map((person) => {
    const reasons = [];
    const interestHits = overlaps(interests, person.topics);
    const skillHits = overlaps(skills, person.topics).filter((item) => !interestHits.includes(item));
    if (interestHits.length) reasons.push({ kind: 'Interest', values: interestHits, points: Math.min(36, 18 * interestHits.length) });
    if (skillHits.length) reasons.push({ kind: 'Skill', values: skillHits, points: Math.min(40, 10 * skillHits.length) });
    const engineering = (person.engineering || []).map((source) => {
      const projectHits = source.topics.filter((topic) => projectTopics.includes(topic));
      const profileHits = overlaps([...skills, ...interests], source.topics);
      return { ...source, projectHits, profileHits };
    }).sort((a, b) => b.projectHits.length - a.projectHits.length || b.profileHits.length - a.profileHits.length);
    const projectSource = engineering.find((source) => source.projectHits.length);
    if (projectSource) reasons.push({ kind: 'Project fit', values: projectSource.projectHits, points: 12 });
    if (contains(person.location, profile.city ?? '')) reasons.push({ kind: 'Location', values: [profile.city], points: 8 });
    for (const [kind, value, evidence, points] of [
      ['Education', profile.education, person.education, 20],
      ['Past company', profile.companies, person.experience, 20],
    ]) {
      const hits = (evidence || []).filter((item) => split(value).some((term) => contains(term, item)));
      if (hits.length) reasons.push({ kind, values: hits, points });
    }
    const score = Math.min(100, reasons.reduce((sum, reason) => sum + reason.points, 0));
    return { ...person, engineering, score, reasons };
  }).sort((a, b) => b.score - a.score
    || Number(b.reasons.some((reason) => reason.kind === 'Project fit')) - Number(a.reasons.some((reason) => reason.kind === 'Project fit'))
    || a.company.localeCompare(b.company) || a.name.localeCompare(b.name));
}

export function composeDraft(profile, person) {
  const first = person.name.split(' ')[0];
  const shared = person.reasons.find((reason) => reason.kind === 'Education' || reason.kind === 'Past company');
  const interest = person.reasons.find((reason) => reason.kind === 'Interest')?.values[0];
  const skill = person.reasons.find((reason) => reason.kind === 'Skill')?.values[0];
  const evidence = person.engineering?.find((source) => source.projectHits.length || source.profileHits.length);
  const name = profile.name || 'there';
  const goal = (profile.goal || 'an engineering internship').replace(/[.?!]+$/, '');
  const role = /^[a-z]/i.test(goal) && !/^(an?|the)\s/i.test(goal) ? `${/^[aeiou]/i.test(goal) ? 'an' : 'a'} ${goal[0].toLowerCase()}${goal.slice(1)}` : goal;
  const includeProject = Boolean(profile.project && evidence?.projectHits.length);
  const connection = shared ? `I noticed ${shared.values[0]} in your background. It’s part of mine too.`
    : includeProject ? profile.project
      : interest ? `I’m interested in ${interest.toLowerCase()} and would like to learn how your team approaches it.`
        : skill ? `I’ve used ${skill} and would like to learn how your team builds its product.` : '';
  const companyFact = evidence
    ? `I’m interested in ${person.company}’s ${evidence.subject}. ${evidence.fact}`
    : `I was drawn to ${person.company}’s work on ${person.productFocus}.`;
  const subject = /\binternship\b/i.test(goal) ? `Internship inquiry for ${person.company}` : `Engineering introduction to ${person.company}`;
  const body = [
    `Hi ${first},`,
    `I’m ${name}, and I’m looking for ${role}. ${companyFact}`,
    connection,
    `Would you be open to a 15-minute chat about your engineering team and where I could contribute?`,
    `Best,\n${name}`,
  ].filter(Boolean).join('\n\n');
  const context = {
    label: evidence?.title || `${person.company} company profile`,
    url: evidence?.url || person.source,
    fact: evidence?.fact || person.summary,
    project: includeProject && !shared ? profile.project : '',
    topics: evidence ? [...new Set([...evidence.projectHits, ...evidence.profileHits])] : [],
  };
  return { subject, body, context };
}
