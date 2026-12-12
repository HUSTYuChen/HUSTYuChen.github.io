import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseScholarProfile, matchScholarArticle } from './google-scholar.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const id = process.env.GOOGLE_SCHOLAR_ID || 'IdX2vO4AAAAJ';
if (!/^[A-Za-z0-9_-]+$/.test(id)) throw new Error('Invalid Scholar ID');
const profile = 'https://scholar.google.com/citations?user=' + id + '&hl=en';
const papers = JSON.parse(await fs.readFile(path.join(root,'_data/publications.json'),'utf8'));
const cachePath = path.join(root,'_data/citations.json');
const summaryPath = path.join(root,'_data/citation_summary.json');
const oldCache = await fs.readFile(cachePath,'utf8').then(JSON.parse).catch(()=>({}));
const oldSummary = await fs.readFile(summaryPath,'utf8').then(JSON.parse).catch(()=>({}));
async function writeJson(file, data) {
  const temporary = file + '.' + process.pid + '.tmp';
  await fs.writeFile(temporary,JSON.stringify(data,null,2)+'\n');
  await fs.rename(temporary,file);
}

try {
  const articles = [];
  let metrics;
  for (let page=0;page<10;page++) {
    const url = new URL(profile);
    url.searchParams.set('cstart',String(page*100));
    url.searchParams.set('pagesize','100');
    const fixtureIndex = process.argv.indexOf('--html');
    const html = fixtureIndex >= 0 ? await fs.readFile(process.argv[fixtureIndex+1],'utf8') : await (async()=>{
      const response = await fetch(url,{headers:{'User-Agent':'Mozilla/5.0','Accept-Language':'en-US,en;q=0.9'},signal:AbortSignal.timeout(20000)});
      if (!response.ok || new URL(response.url).pathname.startsWith('/sorry')) throw new Error('Google Scholar request failed (HTTP '+response.status+'); keeping the previous cache');
      return response.text();
    })();
    const result = parseScholarProfile(html,id);
    metrics ||= result.metrics;
    articles.push(...result.articles);
    if (!result.has_more) break;
    if (fixtureIndex>=0 || page===9 || !result.articles.length) throw new Error('Scholar article pagination is incomplete');
  }
  if (!articles.length) throw new Error('No Scholar articles were returned');
  const date = new Date().toISOString().slice(0,10);
  const cache = {};
  const eligible = papers.filter(p=>p.status==='published'&&!['thesis','competition'].includes(p.category));
  for (const paper of eligible) {
    const match = matchScholarArticle(paper,articles);
    if (match) cache[paper.id]={count:match.count,source:'Google Scholar',url:match.url,citation_id:match.citation_id,updated_at:date,status:'available'};
    else if (oldCache[paper.id]?.source==='Google Scholar'&&oldCache[paper.id]?.status==='available') cache[paper.id]=oldCache[paper.id];
    else cache[paper.id]={source:'Google Scholar',status:'not_indexed'};
  }
  const summary={source:'Google Scholar',scope:'Google Scholar author profile (All)',profile_url:profile,...metrics,indexed_papers:articles.length,total_papers:eligible.length,matched_papers:Object.values(cache).filter(c=>c.status==='available').length,updated_at:date};
  // Validate everything before replacing either cache. Never relabel OpenAlex counts as Scholar.
  await writeJson(cachePath,cache);
  await writeJson(summaryPath,summary);
  console.log(JSON.stringify({status:'fresh',...summary,unmatched:eligible.filter(p=>cache[p.id].status!=='available').map(p=>({id:p.id,title:p.title}))},null,2));
} catch(error) {
  if (oldSummary.source==='Google Scholar'&&oldSummary.profile_url===profile&&Number.isInteger(oldSummary.total_citations)) {
    console.warn('Scholar update unavailable; previous successful values and date were preserved. '+error.message);
  } else {
    throw error;
  }
}
