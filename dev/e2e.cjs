// End-to-end check: real page in Chromium + apps-script/Code.gs running on the
// in-memory fake. Players are invented test data.
// Run: NODE_PATH=$(npm root -g) LIBDIR=<folder with jspdf + jspdf-autotable node_modules> node dev/e2e.cjs [shots-dir]
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const { load } = require('./gas-mock.cjs');
const ROOT = path.join(__dirname, '..'), SHOTS = process.argv[2] || '/tmp/tt-shots';
fs.mkdirSync(SHOTS, { recursive: true });
let fails = 0;
const CFG_ORDER = m => ['Daily', 'Juggling', 'Flexibility', 'Core', 'Crossbar', 'Foot tennis', 'Special'].filter(d => m.includes(d)).join();
const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };

const head = ['AdmissionNumber', 'PlayerName', 'Sport', 'Group', 'Gender', 'DateOfBirth', 'PhotoUrl', 'Active', 'ParentPhone', 'MedicalNotes'];
const rows = [head];
['Alpha', 'Bravo', 'Charlie', 'Delta', 'Echo', 'Foxtrot', 'Golf', 'Hotel'].forEach((n, i) =>
  rows.push(['T' + (100 + i), 'Test ' + n, 'Football', 'GROUP ' + (1 + i % 2), i % 2 ? 'Female' : 'Male', new Date(Date.UTC(2012 + i % 5, i, 10)), 'x', i === 7 ? false : true, '000', 'none']));
rows.push(['T900', 'Test Cricket', 'Cricket', 'C', 'Male', '14/03/2015', '', 'TRUE', '', '']);
const gas = load({ sourceRows: rows });
gas.ctx.setup();
const KEY = gas.props.KEY;
const call = p => JSON.parse(gas.ctx.handle_(p).text);

// ---- backend checks ----
ok(call({ action: 'all', key: 'wrong' }).error === 'bad_key', 'wrong key is refused');
const all0 = call({ action: 'all', key: KEY }).data;
ok(all0.players.length === 8, 'reads 8 football players, skips cricket (got ' + all0.players.length + ')');
ok(all0.players.every(p => !('ParentPhone' in p) && !('parentphone' in p) && !('MedicalNotes' in p) && !('PhotoUrl' in p)), 'no contact, medical or photo fields leave the sheet');
ok(all0.players.find(p => p.id === 'a-T107').active === false, 'inactive player marked inactive');
ok(all0.players[0].dob === '2012-01-10', 'date of birth comes back as yyyy-mm-dd');

// ---- installed app updates: own files come fresh from the network, never stale from the HTTP cache ----
const swSrc = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
ok(/cache: "reload"/.test(swSrc) && /fetch\(req, \{ cache: "no-cache" \}\)/.test(swSrc), 'service worker fetches the app fresh so updates show on the next open');

// Chrome resolves the manifest id against the site's origin, not the manifest's folder: "./" would make the id the whole
// sivavis11-sketch.github.io site, the same id as the MMS ASEP app there, and Chrome would treat the two as one app.
const man = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.webmanifest'), 'utf8'));
ok(new URL(man.id, 'https://sivavis11-sketch.github.io/').pathname === '/talent-tracker/' && new URL(man.scope, 'https://sivavis11-sketch.github.io/talent-tracker/manifest.webmanifest').pathname === '/talent-tracker/', 'app id and scope are Talent Tracker\'s own, separate from other apps on the same site');

// ---- serve the app ----
const types = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.webmanifest': 'application/manifest+json' };
const server = http.createServer((q, r) => {
  const f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html'));
  if (!f.startsWith(ROOT) || !fs.existsSync(f)) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'Content-Type': types[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r);
}).listen(0);
const BASE = 'http://127.0.0.1:' + server.address().port + '/';
const API = 'https://script.google.com/macros/s/TEST/exec';
const LIBDIR = process.env.LIBDIR;
const LIBS = { 'jspdf.umd.min.js': 'jspdf/dist/jspdf.umd.min.js', 'jspdf.plugin.autotable.min.js': 'jspdf-autotable/dist/jspdf.plugin.autotable.min.js' };

(async () => {
  const br = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium' });
  const ctx = await br.newContext({ viewport: { width: 390, height: 844 }, acceptDownloads: true });
  const pg = await ctx.newPage();
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  let calls = 0, netDown = false, holdAll = null;
  await ctx.route('https://script.google.com/**', async r => {
    if (netDown) return r.abort('internetdisconnected');
    calls++;
    const req = r.request(), u = new URL(req.url());
    const out = req.method() === 'POST' ? gas.ctx.doPost({ postData: { contents: req.postData() } }) : gas.ctx.doGet({ parameter: Object.fromEntries(u.searchParams) });
    if (holdAll && /"all"|action=all/.test(req.postData() || req.url())) await holdAll;   // answer late, with the sheet as it was when asked
    r.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: out.text });
  });
  await ctx.route('https://cdn.jsdelivr.net/**', r => { const f = Object.keys(LIBS).find(k => r.request().url().endsWith(k)); r.fulfill({ path: path.join(LIBDIR, 'node_modules', LIBS[f]), contentType: 'application/javascript' }); });
  await ctx.route('https://fonts.**', r => r.fulfill({ body: '', contentType: 'text/css' }));
  const shot = n => pg.screenshot({ path: path.join(SHOTS, n + '.png'), fullPage: true });
  const wait = ms => pg.waitForTimeout(ms);

  await pg.goto(BASE); await wait(500); await shot('1-connect');
  ok(await pg.isVisible('#c-api'), 'first open shows the connect screen');
  await pg.fill('#c-api', API); await pg.fill('#c-key', 'nope'); await pg.click('[data-act=connect]'); await wait(400);
  ok((await pg.textContent('#view')).includes("key doesn't match"), 'wrong key explains the problem');
  await pg.fill('#c-key', KEY); await pg.click('[data-act=connect]'); await wait(800);
  ok(await pg.isVisible('.me') && !(await pg.isVisible('#c-api')), 'connects and opens Home');
  await shot('2-home');

  await pg.click('nav [data-tab=points]'); await wait(200);
  await pg.click('[data-set=mlist][data-val="GROUP 2"]'); await wait(100);
  ok((await pg.$$('tbody tr')).length === 3, 'group picker shows only that group\'s active players');
  await pg.click('[data-dom=Flexibility]'); await pg.click('[data-dom=Special]');
  await pg.fill('[data-spname]', 'Weak foot passes'); await pg.press('[data-spname]', 'Tab'); await wait(400);
  const n = (await pg.$$('input[data-cell]')).length;
  for (let i = 0; i < n; i++) { const c = (await pg.$$('input[data-cell]'))[i]; await c.fill(String((i * 7) % 33)); }
  await pg.click('[data-act=save]'); await wait(1500); await shot('3-points');
  const today = await pg.evaluate(() => TODAY);
  const data = gas.books[gas.props.DATA_SHEET_ID];
  const dayRow = data.getSheetByName('Days').rows.find(r => String(r[0]).replace("'", '') === today);
  ok(!!dayRow && JSON.parse(dayRow[1]).marks.Flexibility, 'day saved in the Days tab');
  ok(data.getSheetByName('Points').rows.length > 10, 'readable Points tab filled (' + (data.getSheetByName('Points').rows.length - 1) + ' rows)');
  ok((await pg.textContent('#savestate')).includes('All changes saved'), 'status says all saved');
  ok(await pg.isVisible('#done.ok .mark') && (await pg.textContent('#done')).includes('Points saved') && (await pg.textContent('[data-act=save]')).includes('Saved'), 'Save day shows a big "Points saved" tick and the button says Saved');
  await (await pg.$$('input[data-cell]'))[1].fill('3'); ok((await pg.textContent('[data-act=save]')).trim() === 'Save day', 'changing a score turns the button back to Save day');

  // special challenges belong to one group: naming GROUP 1's challenge leaves GROUP 2's name and points alone
  const g2before = await pg.evaluate(() => ({ names: specials(TODAY, 'GROUP 2').map(s => s.name).join(), pts: inGrp('GROUP 2').map(p => sumRow((dayOf(TODAY).marks.Special || {})[p.id])).join() }));
  await pg.click('[data-set=mlist][data-val="GROUP 1"]'); await wait(200);
  ok(await pg.inputValue('[data-spname]') === '', 'another group opens the same date with its own empty challenge');
  await pg.click('[data-act=addsp]'); await wait(200);
  ok((await pg.$$('[data-spname]')).length === 2 && await pg.evaluate(() => document.activeElement.dataset.spname != null), 'Add another special challenge adds a second challenge box');
  await pg.click('[data-delsp]:last-of-type'); await wait(200);
  await pg.fill('[data-spname]', 'Evening rondo'); await pg.press('[data-spname]', 'Tab'); await wait(400);
  const g2after = await pg.evaluate(() => ({ names: specials(TODAY, 'GROUP 2').map(s => s.name).join(), pts: inGrp('GROUP 2').map(p => sumRow((dayOf(TODAY).marks.Special || {})[p.id])).join(), g1: specials(TODAY, 'GROUP 1').map(s => s.name).join() }));
  ok(g2after.names === 'Weak foot passes' && g2after.pts === g2before.pts && g2after.g1 === 'Evening rondo', 'naming one group\'s challenge does not change the other group\'s challenge or points ' + JSON.stringify({ g2before, g2after }));
  // a day saved before this change (one shared challenge list): renaming for one group splits it off and keeps everyone's points
  const legacy = await pg.evaluate(() => {
    const dt = addDays(TODAY, -5), a = inGrp('GROUP 1')[0].id, b = inGrp('GROUP 2')[0].id;
    DAYS[dt] = { date: dt, marks: { Special: { [a]: { L1: 5 }, [b]: { L1: 7 } } }, specials: [{ id: 'L1', name: 'Morning drill', max: null }] }; bump();
    S.grp = 'GROUP 2'; openPoints(dt); render(); return { dt, a, b };
  });
  await wait(200); await pg.fill('[data-spname]', 'Evening drill'); await pg.press('[data-spname]', 'Tab'); await wait(400);
  const lg = await pg.evaluate(({ dt, a, b }) => { const d = DAYS[dt], m = d.marks.Special;
    return { g1: spOf(d, 'GROUP 1').map(s => s.name).join(), g2: spOf(d, 'GROUP 2').map(s => s.name).join(), a: m[a].L1, b: sumRow(m[b]), bOld: m[b].L1 }; }, legacy);
  ok(lg.g1 === 'Morning drill' && lg.g2 === 'Evening drill' && lg.a === 5 && lg.b === 7 && lg.bOld === undefined, 'an older shared challenge splits per group when renamed, and both groups keep their points ' + JSON.stringify(lg));
  await pg.evaluate(() => { openPoints(TODAY); render(); }); await pg.click('[data-set=mlist][data-val="GROUP 1"]'); await pg.click('[data-set=mlist][data-val="GROUP 2"]'); await wait(1500);
  const pv = data.getSheetByName('Points').rows.filter(r => String(r[0]).replace("'", '') === today && r[1] === 'Special').map(r => r[2] + '|' + r[6]);
  ok(pv.some(x => x === 'Weak foot passes|GROUP 2') && !pv.some(x => x.startsWith('Evening rondo|GROUP 2')), 'Points tab names each group\'s own challenge ' + JSON.stringify([...new Set(pv)]));

  // offline: keep on device, send when back
  netDown = true; await pg.evaluate(() => dispatchEvent(new Event('offline')));
  const c0 = (await pg.$$('input[data-cell]'))[0]; await c0.fill('5'); await wait(1600);
  await pg.click('[data-act=save]'); await wait(600);
  ok(await pg.isVisible('#done.wait') && (await pg.textContent('#done')).includes('Saved on this phone'), 'Save day offline says it is kept on the phone');
  ok((await pg.textContent('#savestate')).includes('Offline'), 'offline change is kept on the phone');
  netDown = false; await pg.evaluate(() => dispatchEvent(new Event('online'))); await wait(1200);
  ok((await pg.textContent('#savestate')).includes('All changes saved'), 'offline change sent when back online');

  // Mark Points opens clean: back on a date with points it shows those domains; an empty date shows an empty Daily sheet
  await pg.click('nav [data-tab=home]'); await wait(200); await pg.click('[data-go=points]'); await wait(300);
  const back = await pg.evaluate(() => ({ doms: S.doms, marked: markedOn(TODAY), filled: [...document.querySelectorAll('input[data-cell]')].filter(i => i.value).length }));
  ok(back.doms.join() === CFG_ORDER(back.marked) && back.filled > 0, 'reopening Mark Points shows the saved domains for today ' + JSON.stringify(back));
  await pg.evaluate(() => { window.__picked = 0; HTMLInputElement.prototype.showPicker = function () { window.__picked++; }; });
  await pg.click('#date'); ok(await pg.evaluate(() => window.__picked > 0), 'tapping the date opens the calendar');
  const past = await pg.evaluate(() => addDays(TODAY, -3));
  await pg.fill('#date', past); await pg.dispatchEvent('#date', 'change'); await wait(300);
  const empty = await pg.evaluate(() => ({ date: S.date, doms: S.doms, filled: [...document.querySelectorAll('input[data-cell]')].filter(i => i.value).length }));
  ok(empty.date === past && empty.doms.join() === 'Daily' && empty.filled === 0, 'a date with no points opens as an empty Daily sheet ' + JSON.stringify(empty));
  await pg.click('nav [data-tab=rank]'); await wait(300); await shot('4-rank');
  await pg.click('.pod.first'); await wait(300);
  await pg.fill('#note', 'Strong week.'); await pg.press('#note', 'Tab'); await wait(800);
  ok(data.getSheetByName('Notes').rows.length === 2, 'coach note saved');
  await shot('5-report');
  const [dl] = await Promise.all([pg.waitForEvent('download', { timeout: 15000 }), pg.click('[data-pdf=card]')]);
  const pdfPath = path.join(SHOTS, 'card.pdf'); await dl.saveAs(pdfPath);
  ok(fs.statSync(pdfPath).size > 20000, 'report card PDF downloads (' + dl.suggestedFilename() + ')');
  await pg.click('[data-act=back]'); await pg.click('nav [data-tab=downloads]'); await wait(200);
  for (const k of ['overall', 'domains', 'days']) {
    const [d] = await Promise.all([pg.waitForEvent('download', { timeout: 15000 }), pg.click(`[data-pdf=${k}]`)]);
    await d.saveAs(path.join(SHOTS, k + '.pdf')); ok(true, k + ' PDF downloads');
  }
  await shot('6-downloads');

  // hide a player, add one by hand, then reload: everything comes back from the sheet
  await pg.click('nav [data-tab=setup]'); await pg.click('[data-set=setMode][data-val=players]'); await wait(200);
  await pg.click('[data-hide="a-T100"]'); await pg.fill('#np-name', 'Test Manual'); await pg.fill('#np-group', 'GROUP 1'); await pg.click('[data-act=addplayer]'); await wait(1000);
  await shot('7-players');
  await pg.reload(); await wait(1200);
  const after = await pg.evaluate(() => ({ n: active().length, hidden: PLAYERS.find(p => p.id === 'a-T100').hidden, manual: PLAYERS.some(p => p.name === 'Test Manual'), days: Object.keys(DAYS).length }));
  ok(after.hidden === true && after.manual && after.n === 7 && after.days >= 1, 'after reload: hidden player, manual player and points all kept ' + JSON.stringify(after));
  await pg.click('nav [data-tab=home]'); await wait(300); await shot('8-home-week');
  ok(await pg.isVisible('nav.tabs [data-tab=rank]') && await pg.isVisible('.hello .rbtn') && await pg.isVisible('.vhero .go[data-go=points]'), 'Home shows the bottom bar, the round menu button and the Open Mark Points button');
  ok(await pg.isVisible('.vhero > img') && await pg.isVisible('.pair .mk') && await pg.isVisible('.pair .topc[data-player]'), 'Home shows the poster hero with a player photo, marked today and the group\'s top player');
  ok(await pg.evaluate(() => S.grp) === 'GROUP 2', 'the chosen group is remembered after reopening the app');
  ok(await pg.isVisible('.trow[data-player]'), 'Home shows this week\'s top players');
  await pg.click('.trow[data-player]'); await wait(300);
  ok(await pg.isVisible('.hero .name') && await pg.isVisible('nav.tabs [data-tab=home]'), 'a top player card opens that player\'s report card');
  // computer screen: the nav stands on the left and every screen uses two columns, with nothing spilling sideways
  await pg.setViewportSize({ width: 1366, height: 860 });
  for (const [t, cls] of [['home', 'home'], ['points', 'points'], ['setup', 'setup'], ['rank', 'rank'], ['downloads', null]]) {
    await pg.click(`nav.tabs [data-tab=${t}]`); await wait(250); await shot('9-desktop-' + t);
    const m = await pg.evaluate(c => {
      const nb = document.querySelector('nav.tabs .nav').getBoundingClientRect(), g = c && document.querySelector('.cols.' + c);
      return { side: nb.height > nb.width && nb.left < 200, cols: g ? getComputedStyle(g).gridTemplateColumns.split(' ').length : 2, wide: document.documentElement.scrollWidth <= innerWidth };
    }, cls);
    ok(m.side && m.cols === 2 && m.wide, 'computer layout for ' + t + ' ' + JSON.stringify(m));
  }
  await pg.click('nav.tabs [data-tab=rank]'); await pg.click('.pod.first'); await wait(300); await shot('9-desktop-report');
  ok(await pg.evaluate(() => getComputedStyle(document.querySelector('.cols.report')).gridTemplateColumns.split(' ').length === 2), 'computer layout for the report card');
  await pg.setViewportSize({ width: 390, height: 844 }); await wait(200);
  ok(await pg.evaluate(() => getComputedStyle(document.querySelector('.cols')).display === 'contents' && document.documentElement.scrollWidth <= innerWidth), 'phone layout still stacks in one column');
  // group-wise: marking and the leaderboard only ever show one group, and there is no "all groups" choice
  await pg.setViewportSize({ width: 390, height: 844 }); await wait(200);
  await pg.click('nav.tabs [data-tab=rank]'); await wait(300);
  const gw = await pg.evaluate(() => { const g = S.grp, ids = [...document.querySelectorAll('.podium [data-player], .ranks [data-player]')].map(b => b.dataset.player);
    return { g, groups: groups(), n: ids.length, size: inGrp(g).length, same: ids.every(id => grpOf(pById(id)) === g), all: !!document.querySelector('[data-set=grp][data-val=All]') }; });
  ok(gw.groups.length > 1 && gw.n === gw.size && gw.same && !gw.all, 'leaderboard ranks one group at a time ' + JSON.stringify(gw));
  const other = gw.groups.find(x => x !== gw.g);
  await pg.click(`[data-set=grp][data-val="${other}"]`); await wait(300);
  const gw2 = await pg.evaluate(() => [...document.querySelectorAll('.podium [data-player], .ranks [data-player]')].map(b => grpOf(pById(b.dataset.player))));
  ok(gw2.length && gw2.every(x => x === other), 'switching group shows only that group ' + JSON.stringify(gw2));
  await pg.click('nav.tabs [data-tab=points]'); await wait(300);
  const pt = await pg.evaluate(() => ({ g: S.grp, rows: [...document.querySelectorAll('input[data-cell]')].map(i => grpOf(pById(i.dataset.cell.split('|')[1]))), all: !!document.querySelector('[data-set=grp][data-val=All]') }));
  ok(pt.g === other && pt.rows.length && pt.rows.every(x => x === other) && !pt.all, 'Mark Points shows the same single group ' + JSON.stringify({ g: pt.g, n: pt.rows.length }));
  // ties: players on the same points share a rank, ranks never skip (1, 1, 2, 2, 3, 4, 4, 5),
  // tied players share the No. 1 poster and the 2nd/3rd cards, and every player still has a button
  await pg.click('nav.tabs [data-tab=rank]'); await wait(200);
  const tie = await pg.evaluate(() => {
    const pts = [50, 50, 40, 40, 30, 20, 20, 10], d = dayOf(TODAY); d.marks.Daily = d.marks.Daily || {};
    pts.forEach((v, i) => { PLAYERS.push({ id: 'tie-' + i, name: 'Tie Player' + i, group: 'GROUP T', ag: 'U12' }); d.marks.Daily['tie-' + i] = { x: v }; });
    S.grp = 'GROUP T'; S.rdomain = 'Overall'; S.period = 'All time'; bump(); render();
    const q = s => [...document.querySelectorAll(s)];
    return { ranks: rankList('Overall', 'GROUP T', range('All time')).map(r => r.r).join(), joint: q('.pod.first.joint .h[data-player]').length,
      second: q('.pod.second.shared .mate[data-player]').length, third: q('.pod.third[data-player]').length,
      rows: q('.ranks .row .n').map(e => e.textContent).join(), tied: q('.ranks .eq').length,
      buttons: q('.podium [data-player], .ranks [data-player]').length, each: !!document.querySelector('.pod.first .score i') };
  });
  ok(tie.ranks === '1,1,2,2,3,4,4,5' && tie.joint === 2 && tie.second === 2 && tie.third === 1 && tie.rows === '4,4,5' && tie.tied === 2 && tie.buttons === 8 && tie.each,
    'tied players share the No. 1 poster and the 2nd card, and ranks never skip ' + JSON.stringify(tie));
  await shot('4b-rank-ties');
  await pg.click('.pod.first .h[data-player="tie-1"]'); await wait(300);
  ok(await pg.evaluate(() => S.player === 'tie-1'), 'tapping a joint No. 1 player opens their report');
  await pg.setViewportSize({ width: 1366, height: 900 }); await pg.click('nav.tabs [data-tab=rank]'); await wait(300); await shot('9-desktop-rank-ties');
  await pg.setViewportSize({ width: 390, height: 844 });
  // Mark Points: with a long list the header rows stay frozen while the players scroll, and the box being typed in lights up its player and column
  await pg.evaluate(() => { for (let i = 8; i < 22; i++) PLAYERS.push({ id: 'tie-' + i, name: 'Tie Player' + i, group: 'GROUP T', ag: 'U12' }); bump(); S.grp = 'GROUP T'; S.tab = 'points'; S.player = null; S.doms = ['Daily', 'Flexibility', 'Special']; render(); });
  await wait(300);
  const box = (await pg.$$('input[data-cell]'))[14 * 11 + 3]; await box.focus(); await box.fill('12');
  await pg.evaluate(() => { const w = document.querySelector('.grid-wrap'); w.scrollTop = document.activeElement.closest('tr').offsetTop - 200; });
  await wait(200);
  const fr = await pg.evaluate(() => { const w = document.querySelector('.grid-wrap').getBoundingClientRect(), r1 = document.querySelector('.grid thead tr th.grp').getBoundingClientRect(),
    r2 = document.querySelector('.grid thead tr+tr th').getBoundingClientRect(), on = document.querySelector('.grid tbody tr.on .nm'), oh = document.querySelector('.grid thead th.on');
    return { scrolled: document.querySelector('.grid-wrap').scrollTop > 0, top1: Math.round(r1.top - w.top), gap: Math.round(r2.top - r1.bottom), row: on && on.firstChild.textContent, col: oh && oh.textContent }; });
  ok(fr.scrolled && fr.top1 === 0 && Math.abs(fr.gap) <= 1 && !!fr.row && !!fr.col, 'Mark Points header rows stay frozen while players scroll, and the typed box lights up its player and column ' + JSON.stringify(fr));
  await pg.evaluate(() => scrollTo(0, document.querySelector('.sheet').getBoundingClientRect().top + scrollY - 70)); await wait(200);
  await pg.screenshot({ path: path.join(SHOTS, '3b-points-frozen.png') });
  await pg.setViewportSize({ width: 1366, height: 900 }); await wait(300); await box.focus(); await shot('9-desktop-points-frozen'); await pg.setViewportSize({ width: 390, height: 844 });
  // combined marking list: GROUP 2 + GROUP 3 can be marked together on Mark Points, while the leaderboard keeps them apart
  await pg.evaluate(() => { for (let i = 0; i < 3; i++) PLAYERS.push({ id: 'g3-' + i, name: 'Third Player' + i, group: 'GROUP 3', ag: 'U14' }); bump(); S.grp = 'GROUP 2'; S.mlist = null; S.tab = 'points'; S.player = null; S.doms = ['Daily', 'Special']; render(); });
  await wait(300);
  await pg.click('[data-set=mlist][data-val="GROUP 2 + GROUP 3"]'); await wait(300);
  const cb = await pg.evaluate(() => ({ rows: [...new Set([...document.querySelectorAll('input[data-cell]')].map(i => i.dataset.cell.split('|')[1]))].map(id => grpOf(pById(id))),
    size: inGrp('GROUP 2').length + inGrp('GROUP 3').length, grp: S.grp }));
  ok(cb.rows.length === cb.size && cb.rows.includes('GROUP 2') && cb.rows.includes('GROUP 3') && cb.grp === 'GROUP 2', 'Mark Points can show GROUP 2 and GROUP 3 together in one list ' + JSON.stringify(cb));
  await pg.fill('[data-spname]', 'Joint relay'); await pg.press('[data-spname]', 'Tab'); await wait(300);
  await pg.evaluate(() => { scrollTo(0, 0); const c = document.querySelector('[data-set=mlist][aria-pressed=true]'); c.parentElement.scrollLeft = c.offsetLeft - 60; }); await pg.screenshot({ path: path.join(SHOTS, '3c-points-combined.png') });
  const sp = await pg.evaluate(() => { const d = dayOf(TODAY); return { g2: spOf(d, 'GROUP 2').map(s => s.name), g3: spOf(d, 'GROUP 3').map(s => s.name), g1: spOf(d, 'GROUP 1').map(s => s.name) }; });
  ok(sp.g2.includes('Joint relay') && sp.g3.includes('Joint relay') && !sp.g1.includes('Joint relay'), 'a challenge set on the combined list belongs to both of its groups only ' + JSON.stringify(sp));
  await pg.click('nav.tabs [data-tab=rank]'); await wait(300);
  const lb = await pg.evaluate(() => ({ chips: [...document.querySelectorAll('[data-set=grp]')].map(b => b.dataset.val), shown: [...new Set([...document.querySelectorAll('.podium [data-player], .ranks [data-player]')].map(b => grpOf(pById(b.dataset.player))))] }));
  ok(!lb.chips.some(c => c.includes('+')) && lb.shown.length === 1, 'the leaderboard still ranks GROUP 2 and GROUP 3 separately ' + JSON.stringify(lb));
  await pg.click('nav.tabs [data-tab=points]'); await wait(300);
  ok(await pg.evaluate(() => curList()) === 'GROUP 2 + GROUP 3', 'Mark Points remembers the combined list');
  await pg.click('[data-set=mlist][data-val="GROUP 3"]'); await wait(300);
  ok(await pg.evaluate(() => S.grp === 'GROUP 3' && curList() === 'GROUP 3' && [...document.querySelectorAll('input[data-cell]')].every(i => grpOf(pById(i.dataset.cell.split('|')[1])) === 'GROUP 3')), 'picking a single group on Mark Points shows only that group again');
  // teams: morning teams are made, named and filled on the Teams screen; a player is in one team per session
  await pg.evaluate(() => { S.grp = 'GROUP 2'; S.mlist = null; render(); });
  await pg.click('nav.tabs [data-tab=teams]'); await wait(300);
  await pg.click('[data-set=sess][data-val=Morning]'); await wait(200);
  await pg.click('button.dashed[data-act=newteam]'); await wait(300);
  await pg.fill('#tname', 'Falcons'); await pg.press('#tname', 'Tab'); await wait(200);
  const g2 = await pg.evaluate(() => inGrp('GROUP 2').map(p => p.id));
  for (const id of g2.slice(0, 2)) { await pg.click(`[data-tadd="${id}"]`); await wait(200); }
  await pg.fill('#tq', 'zzz-nobody'); await wait(100);
  ok(await pg.evaluate(() => !document.querySelector('#tcands [data-tadd]') && document.activeElement.id === 'tq'), 'searching players to add keeps typing in the search box');
  await pg.fill('#tq', ''); await wait(100);
  await shot('10-team-edit');
  await pg.click('[data-act=teamback]'); await wait(200);
  await pg.click('button.dashed[data-act=newteam]'); await wait(300);
  await pg.fill('#tname', 'Tigers'); await pg.press('#tname', 'Tab'); await wait(200);
  await pg.click(`[data-tadd="${g2[2]}"]`); await wait(200);
  await pg.click(`[data-tadd="${g2[1]}"]`); await wait(200);   // already in Falcons: moves
  await pg.click('[data-act=teamback]'); await wait(200);
  const tm = await pg.evaluate(() => { const f = CFG.teams.find(t => t.name === 'Falcons'), t = CFG.teams.find(t => t.name === 'Tigers');
    return { n: teamsIn('Morning').length, f: f && f.members, t: t && t.members, cards: document.querySelectorAll('.tcard[data-team]').length }; });
  ok(tm.n === 2 && tm.cards === 2 && tm.f.length === 1 && tm.f[0] === g2[0] && tm.t.length === 2 && tm.t.includes(g2[1]) && tm.t.includes(g2[2]),
    'teams can be made, named and filled, and adding a player from another morning team moves them ' + JSON.stringify(tm));
  await shot('10-teams');
  // team points: a team's points go to every player in it, separate from (and on top of) individual points
  await pg.click('nav.tabs [data-tab=points]'); await wait(300);
  await pg.click('[data-set=pmode][data-val=teams]'); await wait(300);
  await pg.evaluate(() => { S.doms = ['Daily', 'Special']; render(); }); await wait(200);
  const tig = await pg.evaluate(() => CFG.teams.find(t => t.name === 'Tigers').id), fal = await pg.evaluate(() => CFG.teams.find(t => t.name === 'Falcons').id);
  const before = await pg.evaluate(ids => ids.map(id => overall(id, range('All time'))), g2);
  await pg.fill(`input[data-tcell^="Daily|${tig}|"]`, '7'); await wait(150);
  await pg.fill('[data-spname]', 'Relay race'); await pg.press('[data-spname]', 'Tab'); await wait(300);
  await pg.fill(`input[data-tcell^="Special|${tig}|"]`, '5'); await wait(200);
  const tp = await pg.evaluate(([ids, b, tig]) => { const after = ids.map(id => overall(id, range('All time'))), d = dayOf(TODAY);
    return { gain: after.map((v, i) => v - b[i]), each: document.querySelector(`[data-tte="${tig}"]`).textContent, panel: document.querySelector('#tpanel .big b').textContent,
      teamSp: spOf(d, teamList('Morning')).map(s => s.name), groupSp: spOf(d, 'GROUP 2').map(s => s.name), score: teamScore(tig, 'Overall', range('All time')) }; }, [g2, before, tig]);
  ok(tp.gain[0] === 0 && tp.gain[1] === 12 && tp.gain[2] === 12 && tp.each === '+12' && tp.panel === '+12' && tp.score === 12,
    'a team point goes to every player in that team as their own points, and nobody else ' + JSON.stringify(tp));
  ok(tp.teamSp.includes('Relay race') && !tp.groupSp.includes('Relay race'), 'team special challenges belong to the session\'s teams, not to a group\'s own list ' + JSON.stringify(tp));
  await pg.evaluate(() => { const c = document.querySelector('input[data-tcell]'); c.focus(); }); await wait(100);
  await shot('11-team-points');
  await pg.setViewportSize({ width: 1366, height: 900 }); await wait(300); await shot('9-desktop-team-points'); await pg.setViewportSize({ width: 390, height: 844 });
  await pg.click('[data-set=pmode][data-val=players]'); await wait(300);
  await pg.evaluate(() => { S.doms = ['Daily']; render(); }); await wait(200);
  const cellSel = `input[data-cell^="Daily|${g2[1]}|"]`, was = await pg.evaluate(s => document.querySelector(s).value, cellSel);
  await pg.fill(cellSel, String((+was || 0) + 3)); await wait(200);
  const ind = await pg.evaluate(([id, tig]) => { const r = dayOf(TODAY).marks.Daily[id]; return { team: r[tkey(tig, 'pts')], tot: document.querySelector(`[data-tt="${id}"]`).textContent }; }, [g2[1], tig]);
  ok(ind.team === 7, 'individual points on the same player stay separate from the team points ' + JSON.stringify(ind));
  // a refresh asked for before a change must not put the older copy of the day back (Siva lost an evening team challenge this way)
  await pg.click('[data-set=pmode][data-val=teams]'); await wait(300);
  await pg.evaluate(() => { S.doms = ['Daily', 'Special']; render(); }); await wait(200);
  let release; holdAll = new Promise(r => release = r);
  const slow = pg.evaluate(() => loadAll());
  await wait(300);
  await pg.fill(`input[data-tcell^="Special|${fal}|"]`, '9'); await wait(150);
  await pg.fill('[data-spname]', 'Relay race 2'); await pg.press('[data-spname]', 'Tab'); await wait(300);
  await pg.evaluate(() => flushAll()); await wait(1500);
  release(); holdAll = null; await slow; await wait(300);
  const race = await pg.evaluate(fal => { const d = dayOf(TODAY); return { v: ((d.team.Special || {})[fal] || {}), names: spOf(d, teamList('Morning')).map(s => s.name), box: document.querySelector(`input[data-tcell^="Special|${fal}|"]`).value }; }, fal);
  ok(Object.values(race.v).includes(9) && race.names.includes('Relay race 2') && race.box === '9', 'a refresh that was already on its way does not undo team points or challenge names typed meanwhile ' + JSON.stringify(race));
  // a team challenge whose name row went missing comes back with its points, ready to be named again
  const healed = await pg.evaluate(() => { const d = dayOf(TODAY), ids = Object.keys(Object.values(d.team.Special)[0]); d.specials = d.specials.filter(s => !ids.includes(s.id)); render();
    return { n: spOf(d, teamList('Morning')).filter(s => ids.includes(s.id)).length, boxes: [...document.querySelectorAll('input[data-tcell^="Special|"]')].map(i => i.value).filter(Boolean).length }; });
  ok(healed.n === 1 && healed.boxes >= 1, 'a team challenge that lost its name row shows its points again ' + JSON.stringify(healed));
  await pg.fill('[data-spname]', 'Relay race'); await pg.press('[data-spname]', 'Tab'); await wait(300);
  await pg.click('[data-set=pmode][data-val=players]'); await wait(300);
  await pg.evaluate(() => { S.doms = ['Daily']; render(); }); await wait(200);
  // removing a player from the team changes later team marking, never what they already got
  await pg.click(`nav.tabs [data-tab=teams]`); await wait(200);
  await pg.click(`.tcard[data-team="${tig}"]`); await wait(200);
  await pg.click(`[data-tdel="${g2[2]}"]`); await wait(200);
  ok(await pg.evaluate(([id, tig]) => dayOf(TODAY).marks.Daily[id][tkey(tig, 'pts')] === 7 && !CFG.teams.find(t => t.id === tig).members.includes(id), [g2[2], tig]), 'taking a player out of a team keeps the team points they already got');
  await shot('10-team-edit');
  await pg.click('[data-act=teamback]'); await wait(200);
  // team leaderboard
  await pg.click('nav.tabs [data-tab=rank]'); await wait(200);
  await pg.click('[data-set=rmode][data-val=teams]'); await wait(300);
  const tl = await pg.evaluate(() => ({ top: document.querySelector('.tpod .who b').textContent, pts: document.querySelector('.tpod .score b').textContent, rows: [...document.querySelectorAll('.ranks .row .nm .ell')].map(e => e.textContent) }));
  ok(tl.top === 'Tigers' && tl.pts === '12' && tl.rows.join() === 'Falcons', 'the team leaderboard ranks morning teams by their team points ' + JSON.stringify(tl));
  await shot('12-team-rank');
  await pg.setViewportSize({ width: 1366, height: 900 }); await wait(300); await shot('9-desktop-team-rank');
  await pg.click('nav.tabs [data-tab=teams]'); await wait(300); await shot('9-desktop-teams');
  await pg.click('nav.tabs [data-tab=home]'); await wait(300); await shot('9-desktop-home-teams');
  await pg.setViewportSize({ width: 390, height: 844 }); await wait(200);
  await pg.click('[data-set=rmode][data-val=players]').catch(() => {});
  // team rankings PDF and the day sheet name the team columns
  const tpdf = await pg.evaluate(async () => { const a = await buildPdf('teams'), b = await buildPdf('days');
    const txt = d => d.output().replace(/\s+/g, ' '); return { file: a.file, teams: /Tigers/.test(txt(a.doc)) && /Falcons/.test(txt(a.doc)), team: /Team/.test(txt(b.doc)) }; });
  ok(tpdf.file === 'Team rankings.pdf' && tpdf.teams && tpdf.team, 'Downloads has a team rankings PDF and day sheets show team points ' + JSON.stringify(tpdf));
  // teams and team points reach the sheet
  await pg.evaluate(() => flushAll()); await wait(2500);
  const tback = call({ action: "all", key: KEY }).data;
  ok((tback.config.teams || []).length === 2 && !!(tback.days[await pg.evaluate(() => TODAY)].team || {}).Daily, 'teams and team points are saved to the sheet ' + JSON.stringify({ teams: (tback.config.teams || []).map(t => t.name) }));
  ok(await pg.evaluate(() => { const i = document.querySelector('.nlogo img, .hello .logo'); return !!i && i.complete && i.naturalWidth > 100 && /logo\.png$/.test(i.src); }), 'the app shows Siva\'s logo');
  ok(await pg.evaluate(() => { const b = getComputedStyle(document.body); return /Lexend/.test(b.fontFamily) && b.backgroundColor === 'rgb(236, 236, 232)'; }), 'the app keeps Siva\'s Lexend font and light grey colour');
  await pg.click('nav.tabs [data-tab=downloads]'); await wait(300);
  ok(await pg.evaluate(() => { const i = document.querySelector('.title .logo'); return !!i && /logo\.png$/.test(i.src) && !document.querySelector('img[src*="ball"]'); }), 'Downloads shows Siva\'s logo, not the old football picture');
  ok(errs.length === 0, 'no page errors ' + JSON.stringify(errs));
  console.log('script calls:', calls);
  await br.close(); server.close();
  console.log(fails ? fails + ' CHECK(S) FAILED' : 'ALL CHECKS PASSED'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
