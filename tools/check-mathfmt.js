#!/usr/bin/env node
/* OpenStax-style math check. Loads index.html in jsdom with the local games/brand/mathfmt.v1.js and chemparse.v2.js,
   generates questions in every topic (default 40 each) and runs the page's own MT() / MX() (MATHFMT block) on the story,
   every step prompt and every "Why this works" explanation. Fails if the wording changed (ddMath.verify), a centered line is
   empty or holds block content, a phase label, unit box, chemical formula or element symbol is italic, or a letter outside the
   game's variable list is italic. Usage: ~/.local/node/bin/node tools/check-mathfmt.js [perTopic]
   jsdom: run from github.nosync/run-checks.js (it borrows labpractical/tools/check/node_modules) or set NODE_PATH. */
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), GB = path.join(ROOT, '..', 'games', 'brand'), N = +process.argv[2] || 40;
let JSDOM, VirtualConsole;
try { ({ JSDOM, VirtualConsole } = require('jsdom')); } catch (e) { ({ JSDOM, VirtualConsole } = require(path.join(ROOT, '..', 'labpractical', 'tools', 'check', 'node_modules', 'jsdom'))); }
const ddMath = require('../../games/brand/mathfmt.v1.js');
let html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
html = html.replace(/<script src="https?:\/\/itsdrdan\.github\.io\/games\/brand\/(chemparse\.v2|mathfmt\.v1)\.js"[^>]*><\/script>/g, (m, n) => '<script>' + fs.readFileSync(path.join(GB, n + '.js'), 'utf8').replace(/<\/script/g, '<\\/script') + '</script>');
html = html.replace(/<script src="https?:[^"]*"[^>]*><\/script>/g, '');
html = html.replace(/<\/script>(?![\s\S]*<\/script>)/, ';try{window.__X={generators,freshProblem,MT,MX}}catch(e){window.__XERR=String(e)}</script>');
const errors = [], vc = new VirtualConsole(); vc.on('jsdomError', e => errors.push(String(e.message || e)));
const dom = new JSDOM(html, { runScripts: 'dangerously', url: 'https://itsdrdan.github.io/chem1bready/', virtualConsole: vc, pretendToBeVisual: true,
  beforeParse(w) { w.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} }); w.scrollTo = () => {}; w.HTMLElement.prototype.scrollIntoView = () => {}; w.fetch = () => Promise.reject('offline'); w.structuredClone = x => JSON.parse(JSON.stringify(x)); w.crypto = globalThis.crypto; } });
const X = dom.window.__X;
if (!X) { console.error('could not load the page: ' + dom.window.__XERR + ' ' + errors.slice(0, 3).join(' | ')); process.exit(1); }
if (!dom.window.ddMath) { console.error('mathfmt.v1.js did not load in the page'); process.exit(1); }
let checks = 0, fails = 0, eqs = 0, its = 0, n = 0; const seen = new Set();
const ok = (c, m) => { checks++; if (!c) { fails++; if (!seen.has(m) && seen.size < 40) { seen.add(m); console.log('FAIL  ' + m); } } };
const VARS = new Set(['n', 'V', 'P', 'T', 'R', 'M', 'd', 'q', 'm', 'c', 'x', 't', 'k', 'E', 'h', 'λ', 'ν', 'H', 'G', 'S', 'K', 'a', 'b']);
function test(before, after, where) {
  const v = ddMath.verify(before, after); ok(!v.length, `${where}: ${v.join('; ')} :: ${String(before).slice(0, 90)}`);
  ok(!/<span class="(?:da-u|chem)[^"]*">(?:(?!<\/span>)[\s\S])*<i class="dd-v">/.test(after), `${where}: italic inside a unit box or chemical formula`);
  for (const m of after.matchAll(/<i class="dd-v">([^<]*)<\/i>/g)) {
    its++;
    const pre = after.slice(Math.max(0, m.index - 40), m.index), post = after.slice(m.index + m[0].length, m.index + m[0].length + 40);
    ok(VARS.has(m[1]), `${where}: italic "${m[1]}" is not a variable`);
    ok(!(/\($/.test(pre) && /^\)/.test(post) && /^(s|l|g|aq)$/.test(m[1])), `${where}: phase label (${m[1]}) in italic`);
    ok(!/^<sub>\d/.test(post) && !/^[₀-₉]*[A-Z][a-z]?[₀-₉]/.test(post), `${where}: italic element symbol in a formula: [${m[1]}]${post.slice(0, 15)}`);
    ok(!/^[a-z]/.test(post) && !/[A-Za-z]$/.test(pre), `${where}: italic letter inside a word: …${pre.slice(-12)}[${m[1]}]${post.slice(0, 12)}`);
  }
  for (const seg of after.split('<span class="dd-eq">').slice(1)) {
    eqs++;
    ok(seg.replace(/<[^>]+>/g, '').trim().length > 0, `${where}: empty centered line`);
    let d = 1, body = ''; for (const t of seg.split(/(<\/?span\b[^>]*>)/)) { if (/^<span/.test(t)) d++; else if (/^<\/span/.test(t) && !--d) break; body += t; }
    ok(!/<(?:div|table|br|p|ol|ul)\b/.test(body), `${where}: block content inside a centered line`);
    ok(!/<span class="dd-nw"><span class="(?:arrow|chem-separator)">[^<]*<\/span><\/span>/.test(body), `${where}: an arrow or + left alone at a line break`);
  }
}
for (const id of Object.keys(X.generators)) for (let i = 0; i < N; i++) {
  const q = X.freshProblem(id); n++;
  if (q.story) test(q.story, X.MT(q.story, q.topic), id + ' story');
  q.steps.forEach((s, k) => {
    if (s.prompt) test(s.prompt, X.MT(s.prompt, q.topic), `${id} step ${k + 1} prompt`);
    if (s.explain) test(s.explain, X.MX(s.explain, q.topic), `${id} step ${k + 1} explain`);
  });
}
/* hand-picked strings that once went wrong */
const fixed = [['Five d orbitals', 'Five d orbitals', 'geometry'], ['sp<sup>3</sup>d hybridization', 'sp<sup>3</sup>d', 'geometry'], ['T-shaped molecular geometry', 'T-shaped', 'geometry'],
  ['2(+2) + 2(P) + 7(−2) = 0, so P = +5.', 'so P = +5', 'redox'], ['[A] (M) and rate (M/s)', '[A] (M) and rate (M/s)', 'mathgym'], ['converting nm to m.', 'nm to m.', 'physical']];
for (const [t, want, topic] of fixed) ok(X.MT(t, topic).replace(/<\/?span[^>]*>/g, '').includes(want), `fixed case "${t}" came out ${X.MT(t, topic)}`);
ok(errors.length === 0, 'page errors: ' + errors.slice(0, 3).join(' | '));
console.log(`check-mathfmt: ${n} questions, ${eqs} centered lines, ${its} italic variables, ${checks} checks, ${fails} failed`);
process.exit(fails ? 1 : 0);
