import { resolveMx } from 'node:dns/promises';
import { readFile } from 'node:fs/promises';

const directory = JSON.parse(await readFile(new URL('../data/startups.json', import.meta.url), 'utf8'));
const contacts = directory.flatMap(({ company, publicContact }) => publicContact ? [{ company, ...publicContact }] : []);
const results = await Promise.all(contacts.map(async ({ company, address, type, source }) => {
  const domain = /^[^@\s]+@([\w.-]+\.[a-z]{2,})$/i.exec(address)?.[1];
  const record = { company, address, type, source };
  if (!domain) return { ...record, status: 'Invalid address syntax', mx: [] };
  try {
    const mx = (await resolveMx(domain)).filter(({ exchange }) => exchange && exchange !== '.' && !exchange.endsWith('.invalid'));
    mx.sort((a, b) => a.priority - b.priority || a.exchange.localeCompare(b.exchange));
    return { ...record, status: mx.length ? 'MX observed · mailbox unverified' : 'No usable MX found', mx };
  } catch (error) {
    return { ...record, status: `MX lookup inconclusive (${error.code || 'unknown error'})`, mx: [] };
  }
}));
console.table(results.map(({ company, address, type, status, mx }) => ({
  company, address, type, status, firstMx: mx[0]?.exchange || '',
})));
for (const item of results) console.log(`${item.company} source: ${item.source}`);
if (results.some((item) => !item.mx.length)) process.exitCode = 1;
