const classes = attributes => (attribute(attributes, 'class') || '').split(/\s+/);
function attribute(attributes, name) {
  const match = attributes.match(new RegExp('\\b' + name + '\\s*=\\s*(?:"([^"]*)"|\x27([^\x27]*)\x27|([^\\s>]+))', 'i'));
  return match ? match[1] ?? match[2] ?? match[3] : null;
}
function elements(html, tag) {
  return [...html.matchAll(new RegExp('<' + tag + '\\b([^>]*)>([\\s\\S]*?)<\\/' + tag + '>', 'gi'))].map(m => ({ attributes: m[1], html: m[2] }));
}
function decode(text) {
  return text.replace(/&#(x[0-9a-f]+|[0-9]+);/gi, (_, code) => String.fromCodePoint(code[0].toLowerCase() === 'x' ? parseInt(code.slice(1), 16) : Number(code))).replace(/&(amp|quot|apos|lt|gt|nbsp);/g, (_, name) => ({amp:'&',quot:'"',apos:"'",lt:'<',gt:'>',nbsp:' '}[name]));
}
const text = html => decode(html.replace(/<[^>]*>/g, '')).replace(/\s+/g, ' ').trim();
function integer(value) {
  const cleaned = value.replaceAll(',', '').trim();
  if (!/^\d+$/.test(cleaned)) throw new Error('Missing or invalid Google Scholar count');
  const result = Number(cleaned);
  if (!Number.isSafeInteger(result)) throw new Error('Invalid Google Scholar count');
  return result;
}
export function parseScholarProfile(html, scholarId) {
  if (/detected unusual traffic|\/sorry\/|<form[^>]+captcha/i.test(html)) throw new Error('Google Scholar returned an access challenge');
  if (!html.includes(scholarId)) throw new Error('Scholar profile ID does not match');
  const table = elements(html, 'table').find(el => attribute(el.attributes,'id') === 'gsc_rsb_st');
  if (!table) throw new Error('Google Scholar metrics table is missing');
  const metrics = {};
  const keys = {'citations':'total_citations','h-index':'h_index','i10-index':'i10_index'};
  for (const row of elements(table.html,'tr')) {
    const cells = elements(row.html,'td');
    const label = cells.find(c => classes(c.attributes).includes('gsc_rsb_sc1'));
    const all = cells.find(c => classes(c.attributes).includes('gsc_rsb_std'));
    const key = label && keys[text(label.html).toLowerCase()];
    if (key && all) metrics[key] = integer(text(all.html));
  }
  for (const key of Object.values(keys)) if (!Number.isInteger(metrics[key])) throw new Error('Missing Scholar metric: ' + key);
  const articles = [];
  for (const row of elements(html, 'tr').filter(el => classes(el.attributes).includes('gsc_a_tr'))) {
    const links = elements(row.html,'a');
    const title = links.find(el => classes(el.attributes).includes('gsc_a_at'));
    const count = links.find(el => classes(el.attributes).includes('gsc_a_ac'));
    if (!title || !count) throw new Error('Incomplete Google Scholar article row');
    const articleUrl = new URL(decode(attribute(title.attributes,'href') || ''),'https://scholar.google.com');
    const citationId = articleUrl.searchParams.get('citation_for_view');
    if (!citationId?.startsWith(scholarId + ':')) throw new Error('Article belongs to another Scholar profile');
    const citedUrl = new URL(decode(attribute(count.attributes,'href') || articleUrl.href),'https://scholar.google.com');
    if (articleUrl.hostname !== 'scholar.google.com' || citedUrl.hostname !== 'scholar.google.com' || citedUrl.protocol !== 'https:') throw new Error('Unexpected citation link');
    // Scholar explicitly leaves the count empty for an uncited article.
    const value = text(count.html);
    articles.push({title:text(title.html),count:value === '' ? 0 : integer(value),url:citedUrl.href,citation_id:citationId});
  }
  const more = html.match(/<button\b[^>]*\bid=["']gsc_bpf_more["'][^>]*>/i)?.[0];
  return {metrics,articles,has_more:Boolean(more && !/\bdisabled\b/i.test(more))};
}

const normalized = value => value.normalize('NFKD').toLowerCase().replace(/[^a-z0-9\u4e00-\u9fff]+/g,' ').trim();
export function matchScholarArticle(paper, articles) {
  if (paper.scholar_citation_id) return articles.find(a => a.citation_id === paper.scholar_citation_id) || null;
  const title = normalized(paper.title);
  const exact = articles.filter(a => normalized(a.title) === title);
  if (exact.length === 1) return exact[0];
  const words = new Set(title.split(' '));
  const ranked = articles.map(article => {
    const other = new Set(normalized(article.title).split(' '));
    return {article,score:2 * [...words].filter(word => other.has(word)).length / (words.size + other.size)};
  }).sort((a,b)=>b.score-a.score);
  return ranked[0]?.score >= .92 && (!ranked[1] || ranked[0].score-ranked[1].score > .06) ? ranked[0].article : null;
}
