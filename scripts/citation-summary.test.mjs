import test from 'node:test';
import assert from 'node:assert/strict';
import { summarizeCitations } from './citation-summary.mjs';

const paper = (id, status = 'published', category = 'transformer') => ({ id, status, category });
const citation = (count, url, date = '2026-12-12') => ({ count, url, updated_at: date, status: 'available' });

test('h-index uses the rank threshold and includes genuine zero counts', () => {
  const papers = [1,2,3,4,5].map(id => paper(String(id)));
  const counts = [100,3,3,1,0];
  const cache = Object.fromEntries(counts.map((n,i) => [String(i+1),citation(n,'work-'+i)]));
  const summary = summarizeCitations(papers,cache);
  assert.equal(summary.h_index,3);
  assert.equal(summary.i10_index,1);
  assert.equal(summary.total_citations,107);
  assert.equal(summary.indexed_papers,5);
});

test('duplicate works, submissions and missing data cannot inflate metrics', () => {
  const papers = [paper('a'),paper('b'),paper('c'),paper('d','submitted'),paper('e','published','competition')];
  const cache = { a:citation(8,'same','2026-12-11'),b:citation(9,'same'),c:{status:'not_indexed'},d:citation(1000,'submission'),e:citation(1000,'competition') };
  const summary = summarizeCitations(papers,cache);
  assert.equal(summary.total_citations,9);
  assert.equal(summary.h_index,1);
  assert.equal(summary.indexed_papers,1);
  assert.equal(summary.total_papers,3);
  assert.equal(summary.updated_at,'2026-12-12');
});

test('unknown counts remain unknown and negative counts are rejected', () => {
  assert.equal(summarizeCitations([paper('a')],{}).updated_at,null);
  assert.throws(() => summarizeCitations([paper('a')],{a:citation(-1,'a')}));
});
