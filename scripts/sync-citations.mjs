import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dataPath = path.join(root, '_data/citations.json');
const papers = JSON.parse(await fs.readFile(path.join(root, '_data/publications.json'), 'utf8'));
const previous = await fs.readFile(dataPath, 'utf8').then(JSON.parse).catch(error => {
  if (error.code === 'ENOENT') return {};
  throw error;
});
const next = { ...previous };
const normalize = text => String(text).normalize('NFKD').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const compact = text => normalize(text).replaceAll(' ', '');
function similarity(a, b) {
  if (compact(a) === compact(b)) return 1;
  const left = new Set(normalize(a).split(' '));
  const right = new Set(normalize(b).split(' '));
  return 2 * [...left].filter(word => right.has(word)).length / (left.size + right.size);
}
const cleanDoi = value => String(value || '').replace(/^https?:\/\/(?:dx\.)?doi\.org\//i, '').trim().toLowerCase();
async function request(url) {
  const target = new URL(url);
  if (target.hostname === 'api.openalex.org' && process.env.OPENALEX_API_KEY) target.searchParams.set('api_key', process.env.OPENALEX_API_KEY);
  // Only the host and status are logged on errors, so optional keys never enter logs.
  for (let attempt = 0; attempt < 3; attempt++) {
    const response = await fetch(target, { headers: { Accept: 'application/json', 'User-Agent': 'YuChen-Academic-Website' }, signal: AbortSignal.timeout(30000) });
    if (response.status === 429 && attempt < 2) {
      const retry = Number(response.headers.get('retry-after'));
      await new Promise(resolve => setTimeout(resolve, Number.isFinite(retry) && retry > 0 ? Math.min(retry, 20) * 1000 : (attempt + 1) * 5000));
      continue;
    }
    if (!response.ok) throw new Error(target.hostname + ' returned HTTP ' + response.status);
    return response.json();
  }
}
const eligible = papers.filter(p => p.status === 'published' && !['thesis', 'competition'].includes(p.category));
const missing = eligible.filter(p => !p.doi && !previous[p.id]?.doi);
let orcidWorks = [];
if (missing.length) {
  try {
    const record = await request('https://pub.orcid.org/v3.0/0000-0001-5468-1380/works');
    orcidWorks = (record.group || []).flatMap(group => (group['work-summary'] || []).map(work => ({
      title: work.title?.title?.value || '',
      doi: work['external-ids']?.['external-id']?.find(id => id['external-id-type'] === 'doi')?.['external-id-value'] || ''
    }))).filter(work => work.doi);
  } catch (error) { console.warn('ORCID lookup unavailable: ' + error.message); }
}
const resolved = new Map();
for (const paper of eligible) {
  let doi = cleanDoi(paper.doi || previous[paper.id]?.doi || (paper.url?.includes('doi.org/') ? paper.url : ''));
  if (!doi) {
    const candidates = orcidWorks.map(work => ({ ...work, score: similarity(paper.title, work.title) })).sort((a,b) => b.score - a.score);
    if (candidates[0]?.score >= 0.92 && (!candidates[1] || candidates[0].score - candidates[1].score > 0.05)) doi = cleanDoi(candidates[0].doi);
  }
  if (doi) resolved.set(paper.id, doi);
}
const found = new Map();
let lookupFailed = false;
const doiValues = [...new Set(resolved.values())];
if (doiValues.length) {
  try {
    const url = new URL('https://api.openalex.org/works');
    url.searchParams.set('filter', 'doi:' + doiValues.join('|'));
    url.searchParams.set('per_page', '100');
    url.searchParams.set('select', 'id,doi,title,cited_by_count');
    const result = await request(url);
    for (const work of result.results || []) found.set(cleanDoi(work.doi), work);
  } catch (error) { lookupFailed = true; console.warn('OpenAlex batch unavailable: ' + error.message); }
}
for (const paper of eligible) {
  const doi = resolved.get(paper.id) || '';
  let work = found.get(doi);
  let failed = lookupFailed;
  // Some conference / Chinese-language works have no DOI in the ORCID profile.
  // Require a near-exact title, the author's name, and an unambiguous best result.
  if (!doi) {
    try {
      const url = new URL('https://api.openalex.org/works');
      url.searchParams.set('search', paper.title);
      url.searchParams.set('per_page', '5');
      url.searchParams.set('select', 'id,doi,title,cited_by_count,authorships');
      const result = await request(url);
      const candidates = (result.results || []).filter(w => (w.authorships || []).some(a => ['yu chen','chen yu'].includes(normalize(a.author?.display_name)))).map(w => ({ work: w, score: similarity(paper.title, w.title) })).sort((a,b) => b.score - a.score);
      if (candidates[0]?.score >= 0.96 && (!candidates[1] || candidates[0].score - candidates[1].score > 0.05)) work = candidates[0].work;
    } catch (error) { failed = true; console.warn(paper.id + ' lookup unavailable: ' + error.message); }
  }
  if (work && Number.isInteger(work.cited_by_count) && work.cited_by_count >= 0) {
    next[paper.id] = { count: work.cited_by_count, source: 'OpenAlex', url: work.id, doi: cleanDoi(work.doi || doi), updated_at: new Date().toISOString().slice(0,10), status: 'available' };
  } else if (previous[paper.id]?.status === 'available') {
    // Keep the last successful count and date when the API is temporarily unavailable.
    next[paper.id] = previous[paper.id];
  } else {
    next[paper.id] = { source: 'OpenAlex', doi, status: failed ? 'unavailable' : 'not_indexed' };
  }
}
const sorted = Object.fromEntries(Object.entries(next).sort(([a],[b]) => a.localeCompare(b)));
await fs.writeFile(dataPath, JSON.stringify(sorted, null, 2) + '\n');
const available = eligible.filter(p => next[p.id]?.status === 'available');
console.log(JSON.stringify({ eligible: eligible.length, matched: available.length, pending: eligible.filter(p => next[p.id]?.status !== 'available').map(p => ({ id: p.id, title: p.title, status: next[p.id]?.status })) }, null, 2));
if (!available.length) throw new Error('No citation data could be retrieved; deployment must not proceed with an empty initial cache.');
