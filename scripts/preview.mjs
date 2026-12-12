// Local preview of the same Markdown, Liquid includes, and CSS used by Jekyll.
// GitHub Pages still uses Jekyll; this tool also works on computers without Ruby.
import fs from 'node:fs/promises';
import path from 'node:path';
import http from 'node:http';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { Liquid } from 'liquidjs';
import MarkdownIt from 'markdown-it';
import { load } from 'js-yaml';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const output = path.join(root, '.preview');
const md = new MarkdownIt({ html: true, linkify: false });
const engine = new Liquid({ root: path.join(root, '_includes'), jekyllInclude: true });
const files = ['index.md', 'publications.md', 'projects.md', 'awards.md', 'blogs.md', 'blogs/Cpp_learning.md', 'publications-zh.md', 'awards-zh.md', 'hobbies.md'];
let rendered = new Map();

function frontMatter(text) {
  const match = text.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n/);
  return match ? { meta: load(match[1]), body: text.slice(match[0].length) } : { meta: {}, body: text };
}
function relativeUrl(value) {
  return '/' + String(value || '').replace(/^\/+/, '');
}
engine.registerFilter('relative_url', relativeUrl);
engine.registerFilter('absolute_url', value => 'https://hustyuchen.github.io' + relativeUrl(value));
engine.registerFilter('markdownify', value => md.render(String(value)));

async function build() {
  const config = load(await fs.readFile(path.join(root, '_config.yml'), 'utf8'));
  const data = {};
  for (const file of await fs.readdir(path.join(root, '_data'))) {
    if (file.endsWith('.json')) data[path.basename(file, '.json')] = JSON.parse(await fs.readFile(path.join(root, '_data', file), 'utf8'));
  }
  const site = { ...config, data, time: new Date() };
  const layout = await fs.readFile(path.join(root, '_layouts/page.html'), 'utf8');
  const next = new Map();
  for (const file of files) {
    const { meta, body } = frontMatter(await fs.readFile(path.join(root, file), 'utf8'));
    const url = meta.permalink || (file === 'index.md' ? '/' : '/' + file.replace(/\.md$/, '/index.html'));
    const context = { site, page: { ...meta, url }, jekyll: { environment: 'development' } };
    const liquid = await engine.parseAndRender(body, context);
    const html = await engine.parseAndRender(layout, { ...context, content: md.render(liquid) });
    const target = path.join(output, url.endsWith('/') ? url + 'index.html' : url);
    await fs.mkdir(path.dirname(target), { recursive: true });
    await fs.writeFile(target, html);
    next.set(url, html);
  }
  rendered = next;
  return data.publications;
}

async function check(papers) {
  assert.equal(new Set(papers.map(p => p.id)).size, papers.length, 'Paper IDs must be unique.');
  const home = rendered.get('/');
  const pubs = rendered.get('/publications/index.html');
  const awards = rendered.get('/awards/index.html');
  const count = html => (html.match(/data-publication-id=/g) || []).length;
  const legacyMissing = new Set();
  const competitions = papers.filter(p => p.category === 'competition').length;
  assert.equal(count(home), papers.filter(p => p.featured).length, 'Every featured work must appear on the homepage.');
  assert.equal(count(pubs), papers.length - competitions, 'Every non-competition record must appear in Publications.');
  assert.equal(count(awards), competitions, 'Every competition manuscript must appear in Awards.');
  assert(home.indexOf('Academic Background') < home.indexOf('Research Interests'));
  assert(home.indexOf('News and Updates') < home.indexOf('Selected Publications'));
  assert(home.includes('tank, core, windings'));
  assert(home.includes('Richard') && home.includes('chen1034429543'));
  assert(!pubs.includes('data-topic="competition"'));
  const citations = JSON.parse(await fs.readFile(path.join(root, '_data/citations.json'), 'utf8'));
  const available = Object.values(citations).filter(c => c.status === 'available');
  assert(available.length > 0, 'Citation cache must contain real data.');
  for (const citation of available) {
    assert(Number.isInteger(citation.count) && citation.count >= 0);
    assert(citation.source === 'Google Scholar');
    assert(citation.url.startsWith('https://scholar.google.com/'));
    assert(/^\d{4}-\d{2}-\d{2}$/.test(citation.updated_at));
  }
  assert(pubs.includes('· Google Scholar</a>'), 'Real citation counts must be rendered as source links.');
  assert(!pubs.includes('引用次数尚未接入'));
  assert(home.includes('Dec 2028') && !home.includes('June 2028'));
  for (const [url, html] of rendered) {
    assert(!html.includes('{%') && !html.includes('{{'), 'Unrendered Liquid in ' + url);
    assert(!html.includes('<pre><code>&lt;li data-topic'), 'Paper HTML was parsed as code in ' + url);
    // Check local file links and images. Cross-page fragments are checked by the target page in a browser.
    for (const match of html.matchAll(/(?:href|src)="([^"#]+)(?:#[^"]*)?"/g)) {
      let link = match[1].replaceAll('&amp;', '&');
      if (!link.startsWith('/') || link.startsWith('//')) continue;
      link = decodeURIComponent(link.split('?')[0]);
      const absolute = path.join(root, link);
      const pageUrl = link.endsWith('/') ? link : link + '/';
      const exists = await fs.stat(absolute).then(s => s.isFile()).catch(() => false);
      const generated = rendered.has(link) || rendered.has(link + 'index.html') || rendered.has(pageUrl + 'index.html');
      if (!exists && !generated && ['/hobbies/index.html', '/publications-zh/index.html', '/awards-zh/index.html'].includes(url)) {
        legacyMissing.add(url + ': ' + link);
      } else {
        assert(exists || generated, 'Missing local resource in ' + url + ': ' + link);
      }
    }
  }
  console.log('Checks passed: ' + rendered.size + ' pages, ' + papers.length + ' records (' + count(pubs) + ' Publications + ' + competitions + ' Awards), ' + count(home) + ' featured works, local links and assets.');
  if (legacyMissing.size) console.warn('Existing resources missing from legacy pages outside the navigation: ' + legacyMissing.size + ' (not changed by this redesign).');
}

const command = process.argv[2] || 'serve';
const papers = await build();
if (command === 'check') {
  await check(papers);
} else if (command === 'build') {
  console.log('Built ' + rendered.size + ' pages in .preview/');
} else if (command === 'serve') {
  // Output is ignored by Git. No directory cleanup or recursive deletion is needed.
  const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.gif': 'image/gif', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.pdf': 'application/pdf' };
  const port = Number(process.env.PREVIEW_PORT || 4174);
  http.createServer(async (req, res) => {
    try {
      const url = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
      if (url.split('/').some(part => part.startsWith('.') || part.startsWith('_'))) { res.writeHead(404); res.end(); return; }
      const normalized = url.endsWith('/') ? url + 'index.html' : url;
      let file = path.resolve(output, '.' + normalized);
      let content;
      if (!file.startsWith(output + path.sep)) { res.writeHead(403); res.end(); return; }
      if (!path.extname(normalized)) { res.writeHead(302, { Location: url + '/' }); res.end(); return; }
      if (normalized.endsWith('.html')) {
        // Re-render on each HTML request so edits in Markdown/data/templates appear on refresh.
        await build();
        content = await fs.readFile(file);
      } else {
        file = path.resolve(root, '.' + normalized);
        if (!file.startsWith(root + path.sep) || !types[path.extname(file)]) { res.writeHead(404); res.end(); return; }
        content = await fs.readFile(file);
      }
      res.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
      res.end(content);
    } catch (error) {
      res.writeHead(error.code === 'ENOENT' ? 404 : 500, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end(error.code === 'ENOENT' ? 'Not found' : 'Preview build failed. See the terminal for details.');
      if (error.code !== 'ENOENT') console.error(error);
    }
  }).listen(port, '127.0.0.1', () => console.log('Source preview: http://127.0.0.1:' + port + '/'));
} else {
  throw new Error('Use build, check, or serve.');
}
