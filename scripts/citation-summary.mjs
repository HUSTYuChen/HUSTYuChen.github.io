import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Calculate metrics from the papers listed on this site, never a potentially
// merged author profile. An OpenAlex work is counted once if listed twice.
export function summarizeCitations(papers, citations) {
  const eligible = papers.filter(p => p.status === 'published' && !['thesis', 'competition'].includes(p.category));
  const works = new Map();
  for (const paper of eligible) {
    const citation = citations[paper.id];
    if (citation?.status !== 'available') continue;
    if (!Number.isInteger(citation.count) || citation.count < 0 || !/^\d{4}-\d{2}-\d{2}$/.test(citation.updated_at)) throw new Error('Invalid citation cache entry: ' + paper.id);
    const key = citation.url || citation.doi || paper.id;
    const previous = works.get(key);
    if (!previous || citation.updated_at > previous.updated_at || (citation.updated_at === previous.updated_at && citation.count > previous.count)) works.set(key, citation);
  }
  const records = [...works.values()];
  const counts = records.map(c => c.count).sort((a, b) => b - a);
  const dates = records.map(c => c.updated_at).sort();
  let hIndex = 0;
  counts.forEach((count, index) => { if (count >= index + 1) hIndex = index + 1; });
  return {
    source: 'OpenAlex',
    scope: 'Publications listed on this website',
    total_citations: counts.reduce((total, count) => total + count, 0),
    h_index: hIndex,
    i10_index: counts.filter(count => count >= 10).length,
    indexed_papers: counts.length,
    total_papers: eligible.length,
    updated_at: dates.at(-1) || null,
    earliest_update: dates[0] || null
  };
}

export async function writeCitationSummary(root) {
  const papers = JSON.parse(await fs.readFile(path.join(root, '_data/publications.json'), 'utf8'));
  const citations = JSON.parse(await fs.readFile(path.join(root, '_data/citations.json'), 'utf8'));
  if (Object.values(citations).some(c => c.source === 'Google Scholar')) throw new Error('Google Scholar author metrics must be read from the profile. Use npm run citations instead of recomputing them from the website subset.');
  const summary = summarizeCitations(papers, citations);
  await fs.writeFile(path.join(root, '_data/citation_summary.json'), JSON.stringify(summary, null, 2) + '\n');
  return summary;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  console.log(JSON.stringify(await writeCitationSummary(root), null, 2));
}
