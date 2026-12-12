import test from 'node:test';
import assert from 'node:assert/strict';
import { parseScholarProfile, matchScholarArticle } from './google-scholar.mjs';

const id='Example123';
const row=(label,all,recent)=>`<tr><td class="gsc_rsb_sc1"><a>${label}</a></td><td class="gsc_rsb_std">${all}</td><td class="gsc_rsb_std">${recent}</td></tr>`;
const article=(count='')=>`<tr class="gsc_a_tr"><td><a class="gsc_a_at" href="/citations?user=${id}&amp;citation_for_view=${id}:paper">Winding &amp; core modeling</a></td><td><a class="gsc_a_ac" href="https://scholar.google.com/scholar?cites=123">${count}</a></td></tr>`;
const page=()=>`<a href="?user=${id}"></a><table id="gsc_rsb_st">${row('Citations','1,234','999')}${row('h-index','8','7')}${row('i10-index','6','5')}</table>${article()}<button id="gsc_bpf_more" disabled>More</button>`;

test('Scholar metrics use All, not Since columns, and decode article links',()=>{
  const result=parseScholarProfile(page(),id);
  assert.deepEqual(result.metrics,{total_citations:1234,h_index:8,i10_index:6});
  assert.equal(result.articles[0].count,0);
  assert.equal(result.articles[0].title,'Winding & core modeling');
  assert.equal(result.articles[0].citation_id,id+':paper');
  assert.equal(result.has_more,false);
});
test('challenges and missing metrics cannot be mistaken for zero counts',()=>{
  assert.throws(()=>parseScholarProfile('detected unusual traffic',id));
  assert.throws(()=>parseScholarProfile(page().replace('i10-index','missing'),id));
  assert.throws(()=>parseScholarProfile(page().replace('gsc_a_ac','missing'),id));
  assert.throws(()=>parseScholarProfile(page(),'DifferentID'));
});
test('explicit Scholar IDs match translated titles without fuzzy guesses',()=>{
  const articles=[{title:'中文标题',citation_id:id+':paper',count:3}];
  assert.equal(matchScholarArticle({title:'English translation',scholar_citation_id:id+':paper'},articles).count,3);
  assert.equal(matchScholarArticle({title:'English translation'},articles),null);
  assert.equal(matchScholarArticle({title:'Same title'},[{title:'Same title'},{title:'Same title'}]),null);
});
