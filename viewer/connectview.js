// "How are they related?": any two people, and only the path between them, in a dialog over the tree. Each
// pair has its own link, #related/<id>/<id>. Runs after render.js and fanview.js; connect.js finds the path.

const relDlg = $('relDlg'), relResults = $('relResults'), relIn = [$('relA'), $('relB')];
const relWho = [null, null];
let relHits = [], relCur = -1, relAt = 1;
const relHash = () => '#related/' + relWho.filter(Boolean).map(n => encodeURIComponent(n.id)).join('/');
function openRelated(a, b) {
  relWho[0] = a; relWho[1] = b;
  if (!relDlg.open) relDlg.showModal();
  drawRelated();
  if (a && b) $('relClose').focus(); else relIn[a ? 1 : 0].focus();
}
function drawRelated() {
  const [a, b] = relWho, chart = $('relChart'), say = $('relSay');
  relWho.forEach((n, i) => { relIn[i].value = n ? n.n : ''; });
  relShow([]);
  if (a || b) history.replaceState(null, '', relHash());
  chart.innerHTML = '';
  chart.removeAttribute('style');
  if (!a || !b) { say.innerHTML = '<p>Pick two people to see how they’re connected.</p>'; return; }
  const path = kinStretches(M, a, b);
  if (!path) { say.innerHTML = '<h3>No connection on the tree yet</h3>'; return; }
  const words = kinWords(M, a, b, path);
  say.innerHTML = '<h3>' + esc(words.head) + '</h3>' + (words.say ? '<p>' + esc(words.say) + '</p>' : '');
  // Narrower cards on a phone, so one shared couple and both lines fit.
  const small = innerWidth <= 720, W = small ? 150 : 180, H = 62, GAP = small ? 20 : 28, ROW = H + 30, WED = 76;
  const K = kinLayout(M, path);
  // Wide enough for the longest kin label's pill and a bit of dotted line each side.
  const KIN = Math.max(small ? 106 : 116, ...K.kin.map(k => k.text.length * 6.3 + 40));
  // A marriage, or a row of cousins, needs a wider gap, for its label.
  const at = [0];
  for (let c = 1; c < K.cols; c++) at[c] = at[c - 1] + W + (K.weds.some(w => w.b.c === c) ? WED : K.kin.some(k => k.c + 1 === c) ? KIN : GAP);
  // Room above the top row for "View in tree" over a lone shared ancestor.
  // Plus room for the inset panel round the shared couple.
  const PAD = (K.tops.some(t => t.a.y === 0 && t.a === t.b) ? 38 : 0) + (K.tops.length ? 12 : 0);
  const X = c => Number.isInteger(c) ? at[c] : (at[c - .5] + at[c + .5]) / 2, mid = k => X(k.c) + W / 2, Y = k => k.y * ROW + PAD;
  const d = K.lines.map(({ top, kid }) => {
    const y = Y(kid), x = mid(kid);
    const px = top.reduce((t, k) => t + mid(k), 0) / top.length;
    const py = top.length > 1 ? Y(top[0]) + H / 2 : Y(top[0]) + H;
    return "<path d='M" + px + ' ' + py + 'V' + (y - 15) + 'H' + x + 'V' + y + "'/>";
  });
  K.lines.filter(l => l.top.length > 1).forEach(({ top: [p, q] }) => d.push("<path d='M" + (X(p.c) + W) + ' ' + (Y(p) + H / 2) + 'H' + X(q.c) + "'/>"));
  // A kin label sits in the gap between columns k.c and k.c + 1; its dotted line reaches only the cards in its row.
  const kinAt = k => ({ x0: X(k.c) + W, x1: X(k.c + 1), y: Y(k.a || k.b) + H / 2 });
  K.kin.forEach(k => {
    const { x0, x1, y } = kinAt(k), m = (x0 + x1) / 2;
    d.push("<path class='kin' d='M" + (k.a ? x0 + 4 : m) + ' ' + y + 'H' + (k.b ? x1 - 4 : m) + "'/>");
  });
  K.weds.forEach(w => d.push("<path class='wed' d='M" + (X(w.a.c) + W) + ' ' + (Y(w.a) + H / 2) + 'H' + X(w.b.c) + "'/>"));
  chart.style.width = at[K.cols - 1] + W + 'px';
  chart.style.height = (K.rows - 1) * ROW + H + PAD + 'px';
  // Each family the path crosses into by marriage has its own colour.
  // The shared couple (or lone shared ancestor) sits in its own inset panel.
  chart.innerHTML = K.tops.map(t => {
    const l = Math.min(X(t.a.c), X(t.b.c)), r = Math.max(X(t.a.c), X(t.b.c)) + W;
    return "<span class='rel-top-box' style='left:" + (l - 12) + 'px;top:' + (Y(t.a) - 12) + 'px;width:' + (r - l + 24) + 'px;height:' + (H + 24) + "px'></span>";
  }).join('') +
    "<svg aria-hidden='true'>" + d.join('') + '</svg>' +
    K.cards.map(k => "<button type='button' class='rel-card" + (k.n === a || k.n === b ? ' end' : '') + "' data-go='" + k.n.uid + "' title='" + esc(k.n.n).replace(/'/g, '&#39;') +
      "' style='--c:" + segColor(k.part) + ';left:' + X(k.c) + 'px;top:' + Y(k) + 'px;width:' + W + 'px;height:' + H + "px'><b>" + esc(k.n.n) +
      '</b><span>' + esc(lifeLine(k.n)) + '</span></button>').join('') +
    K.weds.map(w => "<span class='rel-wed' style='left:" + (X(w.a.c) + W + X(w.b.c)) / 2 + 'px;top:' + (Y(w.a) + H / 2) + "px'>" + (w.unwed ? 'partners' : 'married') + '</span>').join('') +
    K.kin.map(k => { const { x0, x1, y } = kinAt(k); return "<span class='rel-kin' style='left:" + (x0 + x1) / 2 + 'px;top:' + y + "px'>" + esc(k.text) + '</span>'; }).join('') +
    // On the line between a shared couple; over a lone shared ancestor.
    K.tops.map(t => {
      const pair = t.a !== t.b, at = pair ? 'left:' + (X(t.a.c) + W + X(t.b.c)) / 2 + 'px;top:' + (Y(t.a) + H / 2) : 'left:' + mid(t.a) + 'px;top:' + (Y(t.a) - 8);
      return "<button type='button' class='rel-centre" + (pair ? ' pair' : '') + "' data-centre='" + t.n.uid + "' style='" + at + "px'>View in tree</button>";
    }).join('');
  $('relBody').scrollTo(0, 0);
}
// Names under the two boxes. An empty box offers the person the tree is from.
function relShow(list) { relHits = list; relCur = list.length ? 0 : -1; relPaint(); }
function relPaint() {
  relResults.hidden = !relHits.length;
  relResults.innerHTML = relHits.map((n, i) => "<button type='button' data-i='" + i + "'" + (i === relCur ? " class='cur'" : '') + '>' + esc(n.n) +
    ' <span class="dim">' + esc(lifeLine(n)) + '</span></button>').join('');
  const cur = relResults.querySelector('.cur');
  if (cur) cur.scrollIntoView({ block: 'nearest' });
}
function relSearch(i) {
  relAt = i;
  const t = fold(relIn[i].value.trim());
  if (!t) return relShow(relWho.includes(S.base) ? [] : [S.base]);
  relShow(M.people.filter(p => nameHas(p.n, t)).slice(0, 12));
  if (!relHits.length && t.length > 1) { relResults.hidden = false; relResults.innerHTML = "<div class='none'>No one by that name.</div>"; }
}
function relPick(i) {
  const n = relHits[i];
  if (!n) return;
  relWho[relAt] = n;
  drawRelated();
  const empty = relWho.indexOf(null);
  if (empty >= 0) relIn[empty].focus(); else relIn[relAt].blur();
}
relIn.forEach((box, i) => {
  box.addEventListener('focus', () => { relAt = i; if (relWho[i]) { box.select(); relShow([]); } else relSearch(i); });
  box.addEventListener('input', () => relSearch(i));
  // Leaving a box half typed puts back who was in it.
  box.addEventListener('blur', () => { box.value = relWho[i] ? relWho[i].n : ''; });
  box.addEventListener('keydown', e => {
    if (e.key === 'Escape' && !relResults.hidden) { e.preventDefault(); box.value = relWho[i] ? relWho[i].n : ''; relShow([]); return; }
    if (!relHits.length) return;
    if (e.key === 'ArrowDown') { e.preventDefault(); relCur = (relCur + 1) % relHits.length; relPaint(); }
    if (e.key === 'ArrowUp') { e.preventDefault(); relCur = (relCur - 1 + relHits.length) % relHits.length; relPaint(); }
    if (e.key === 'Enter') { e.preventDefault(); relPick(relCur); }
  });
});
// Pressing a name keeps the typing box focused until the click picks it.
relResults.addEventListener('mousedown', e => e.preventDefault());
relResults.addEventListener('click', e => { const b = e.target.closest('[data-i]'); if (b) relPick(+b.dataset.i); });
$('relSwap').onclick = () => { relWho.reverse(); drawRelated(); };
$('relClose').onclick = () => relDlg.close();
relDlg.addEventListener('click', e => {
  if (e.target === relDlg) { relDlg.close(); return; }
  // The tree centred on the shared couple: they, their parents above, their children below.
  const centre = e.target.closest('[data-centre]');
  if (centre) { relDlg.close(); if (fanOn) showView(false); centreTree(M.byUid.get(centre.dataset.centre)); return; }
  const go = e.target.closest('[data-go]');
  if (go) { relDlg.close(); goTo(M.byUid.get(go.dataset.go)); return; }
  if (!e.target.closest('.rel-pick')) relShow([]);
});
// Closed, the link goes back to what's showing behind it.
relDlg.addEventListener('close', viewLink);
