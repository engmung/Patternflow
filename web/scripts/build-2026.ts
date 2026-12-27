/**
 * Makes web/public/2026/, the sheet of graph paper that /2026 and /2026/en open:
 *
 *   npx tsx scripts/build-2026.ts "<the folder the sheet is drawn in>"
 *
 * The sheet was drawn for a talk, as one 45 MB HTML file to double-click. The
 * folder it is drawn in has private notes beside it and is not in this
 * repository, so this runs by hand and its output is committed. The first scene
 * is the one that differs from the talk, and it is written below. To change a
 * Korean word anywhere else, change it in that folder and run this again. Its
 * line in src/app/2026/words.en.ts goes by the Korean, so change it there too.
 * An English word needs no run.
 *
 * sheet.js is the folder's own code with its comments gone, inside one
 * function that YearSheet.tsx calls with a canvas. The parts swapped below are
 * the ones a talk on one laptop did not need:
 *
 * - Cloudflare takes no file over 25 MiB, so the pictures and videos are files
 *   of their own. Each is fetched when its scene is two ahead or in view.
 * - The sheet keeps every stroke drawn in advance, and it kept them at two
 *   sizes, 638 MB of canvas. The small size alone is 134 MB, and with only
 *   that the camera moved at the same 60 frames a second in Chrome slowed
 *   four times.
 * - An iPhone plays a video only from a server that sends it in parts, and
 *   patternflow.work answers a Range request with the whole file. So a video
 *   is fetched first and played from memory.
 * - Two fingers zoom.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { transformSync } from "esbuild";

const OUT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../public/2026");
const URL_BASE = "/2026";

/** tools/page.mjs in the sheet's folder: an asset is [width, height, file] or, for a video, [width, height, file, poster]. */
type Page = {
  root: string;
  assets(): Record<string, [number, number, string, string?]>;
  kitFiles(): string[];
  regionFiles(): string[];
};

/** Replaces the one place where `from` stands, or the one stretch that starts with from[0] and ends with from[1]. */
function swap(code: string, from: string | [string, string], to: string): string {
  const [head, tail] = typeof from === "string" ? [from, ""] : from;
  const at = code.indexOf(head);
  if (at < 0 || code.indexOf(head, at + 1) >= 0) throw new Error(`the sheet's code has "${head.slice(0, 60)}" ${at < 0 ? "nowhere" : "twice"}`);
  const end = code.indexOf(tail, at + head.length);
  if (end < 0) throw new Error(`"${tail.slice(0, 60)}" does not follow "${head.slice(0, 60)}"`);
  return code.slice(0, at) + to + code.slice(end + tail.length);
}

// ── The parts that change ──

// The talk opened with its own title and a page on what Patternflow is and who
// was speaking. Whoever comes to /2026 knows both. The new title stands where
// the talk's did, at the same size, so the whole sheet at the end has it in the
// same corner. The camera is closer because there is nothing else to see.
const FIRST_SCENE = `S.step('title', [-16.5, -206.6, 80]);
  S.text('2026년 패턴플로우 연말정산', -42, -212.4, 3.66);
  S.text('이승훈', -42, -206, 2.68);`;

const LOAD_PIC = `
  const LATE = new Map();
  const later = (name, src, it) => { IMG[name] ??= { M: null, ok: false }; if (LATE.has(name)) LATE.get(name).its.push(it); else LATE.set(name, { src, its: [it] }); };
  function fetchPic(name, late) {
    const o = IMG[name], im = new Image(); im.src = late.src; LATE.delete(name);
    im.decode().then(() => { o.M = makeMips(im, im.naturalWidth, im.naturalHeight); o.ok = true; dirty = true; const r = rectOf(view); if (late.its.some((it) => hit(it.box, r))) epoch++; }, () => setTimeout(() => LATE.set(name, late), 4000));
  }
  const fetchNear = (r) => { for (const [name, late] of LATE) if (late.its.some((it) => it.step.n >= cur - 1 ? it.step.n <= cur + 2 : hit(it.box, r))) fetchPic(name, late); };`;

const LOAD_ALL = `for (const st of seq) for (const it of st.items) {
      if (it.k === 'pic' || it.k === 'vid') later(it.name, ASSET_URL(it.name, 1), it);
      if (it.k === 'tiles') { later('@' + it.atlas, ATLAS_INFO[it.atlas].src, it); ATLAS[it.atlas] = IMG['@' + it.atlas]; }
    }`;

const VIDEO_OF = `function videoOf(name) {
    let v = VID[name];
    if (!v) {
      v = VID[name] = document.createElement('video'); v.muted = v.loop = v.playsInline = true;
      fetch(ASSET_URL(name)).then((r) => r.ok ? r.blob() : Promise.reject(r.status)).then((b) => { if (isOpen) v.src = URL.createObjectURL(b); }).catch(() => setTimeout(() => { delete VID[name]; }, 4000));
    }
    return v;
  }`;

// Dragging and zooming both keep the point of the sheet that was under the
// fingers there. A press that stays where it is does what it did: the picture
// under it, or the next scene. A finger is allowed 10 px of slip.
const POINTERS = `const down = new Map(); let from = null, moved = false;
    const at = (x, y, v = view) => { const s = px(v) / dpr; return [v[0] + (x - innerWidth / 2) / s, v[1] + (y - innerHeight / 2) / s]; };
    const hand = () => { const p = [...down.values()], n = p.length; return { x: p.reduce((a, q) => a + q[0], 0) / n, y: p.reduce((a, q) => a + q[1], 0) / n, gap: n > 1 ? Math.hypot(p[0][0] - p[1][0], p[0][1] - p[1][1]) : 0 }; };
    const hold = () => { from = down.size ? { ...hand(), view } : null; };
    cv.addEventListener('pointerdown', (e) => { cv.setPointerCapture(e.pointerId); moved = down.size > 0; down.set(e.pointerId, [e.clientX, e.clientY]); hold(); });
    addEventListener('pointermove', (e) => {
      if (!down.has(e.pointerId)) return;
      down.set(e.pointerId, [e.clientX, e.clientY]);
      const h = hand(); moved ||= Math.hypot(h.x - from.x, h.y - from.y) > (e.pointerType === 'touch' ? 10 : 4); if (!moved) return;
      const w = from.gap && h.gap ? clamp(from.view[2] * from.gap / h.gap, 12, 620) : from.view[2], p = at(from.x, from.y, from.view), s = px([0, 0, w]) / dpr;
      fly = null; view = [p[0] - (h.x - innerWidth / 2) / s, p[1] - (h.y - innerHeight / 2) / s, w]; dirty = true;
    });
    const lift = (e) => {
      if (!down.delete(e.pointerId)) return;
      hold(); if (moved || down.size || e.type !== 'pointerup' || e.button !== 0) return;
      const p = at(e.clientX, e.clientY), it = [...past, ...seq[cur].items].reverse().find((i) => (i.k === 'pic' || i.k === 'vid') && (i.step !== seq[cur] || prog(i) >= 1) && p[0] > i.tb[0] && p[0] < i.tb[2] && p[1] > i.tb[1] && p[1] < i.tb[3]);
      if (peek) unpeek(); else if (it) look([it.x + it.w / 2, it.y + it.h / 2, Math.max(it.w * 1.35, it.h * 1.25 * 16 / 9)]); else next();
    };
    addEventListener('pointerup', lift); addEventListener('pointercancel', lift);
    addEventListener('wheel', (e) => { e.preventDefault(); fly = null; const p = at(e.clientX, e.clientY), z = clamp(view[2] * Math.exp(e.deltaY * (e.ctrlKey ? .012 : .0012)), 12, 620) / view[2]; view = [p[0] + (view[0] - p[0]) * z, p[1] + (view[1] - p[1]) * z, view[2] * z]; dirty = true; }, { passive: false });`;

// Everything written on the sheet goes through S.text and S.measure. Whoever
// opens the sheet may hand it a function that says a piece of writing in
// another language, src/app/2026/words.en.ts. Without one these two do what
// they did. The hand takes as long as it took over the Korean.
const SAY = `const said = (s) => { const t = words?.(String(s), st?.id) ?? String(s); return typeof t === 'string' ? [t, {}] : t; };
    S.say = (s) => said(s)[0]; S.sizeOf = (s) => said(s)[1].k ?? 1;
    S.measure = (s, size = 1.6 * U) => measure(said(s)[0], size * S.sizeOf(s));
    S.lineOf = (b, s, part, size) => { const z = size * S.sizeOf(s), p = S.say(part), L = S.say(s).split('\\n'), n = L.findIndex((l) => l.includes(p)); return bx(b.x + measure(L[n].slice(0, L[n].indexOf(p)), z), b.y + n * z * 1.46, measure(p, z), z); };`;

const TEXT = `S.text = (korean, x, y, size, o = {}) => {
      const [str, fit] = said(korean); x += (fit.dx ?? 0) * U; y += (fit.dy ?? 0) * U; size *= fit.k ?? 1;
      o = { ...o, dur: o.dur ?? clamp(String(korean).replace(/\\s/g, '').length * .042, .18, 2.2) };`;

/** Scenes that took a Korean word apart, or underlined one at a width written down. */
function forAnyLanguage(scenes: string): string {
  // Letters that curl up like the corner of a print, one angle to each of the
  // seven letters in Korean.
  scenes = swap(
    scenes,
    "[...str].forEach((ch, i) => { const a = deg[i] * Math.PI / 180,",
    "[...S.say(str)].forEach((ch, i, all) => { const q = i * (deg.length - 1) / (all.length - 1), d = deg[Math.floor(q)] + (deg[Math.ceil(q)] - deg[Math.floor(q)]) * (q % 1), a = d * Math.PI / 180,",
  );
  scenes = swap(scenes, "{ rot: -deg[i], over: true,", "{ rot: -d, over: true,");
  scenes = swap(scenes, "HAND.write(i + 1 + '층', 0, 0, .78)", "HAND.write(S.say(i + 1 + '층'), 0, 0, .78)");
  scenes = swap(
    scenes,
    ["[...'어질어질'].forEach((ch, i) =>", "[-14, 10, -9, 15][i],"],
    "[...S.say('어질어질')].forEach((ch, i, all) => S.text(ch, -12 + (words ? S.measure(all.slice(0, i).join(''), 1.9 * S.U) : i * .84), -120.4 + [0, .22, -.1, .16][i % 4], 1.35 * S.U, { rot: [-14, 10, -9, 15][i % 4],",
  );
  // One word inside a longer piece, for a circle or a line under it.
  scenes = swap(scenes, ["const word = (b, str, sub, n = 0,", "return S.box(x, y, w, size); };"], "const word = (b, str, sub) => S.lineOf(b, str, sub, S.size(1.6));");
  scenes = swap(scenes, ["part = (b, full, sub) => {", "b.h); };"], "part = (b, full, sub) => S.lineOf(b, full, sub, S.size(SZ));");
  // The laugh is drawn between two pieces of one sentence. In English the first
  // piece is the whole sentence.
  scenes = swap(scenes, ", w = S.measure('약자더라 ', z);", ";");
  scenes = swap(scenes, ["S.note('약자더라', x, y4);", "x + w + 1.86 * z, y4);"], `if (S.say('약자더라')) {
    const w = S.measure('약자더라 ', z); S.note('약자더라', x, y4); kk(x + w, y4); S.note('."', x + w + 1.86 * z, y4);
  }`);
  scenes = swap(scenes, "S.under({ ...q, w: 17, r: q.x + 17, cx: q.x + 8.5 });", `const w = words ? S.measure(S.say('"결국에는 하던 패턴플로우에나\\n집중하자로 돌아온다."').split('\\n')[1]) : 17;
  S.under({ ...q, w, r: q.x + w, cx: q.x + w / 2 });`);
  return scenes;
}

function forTheWeb(code: string): string {
  code = code.replaceAll("document.getElementById('c')", "canvas");
  code = swap(code, "S.measure = (s, size = 1.6 * U) => measure(s, size);", SAY);
  code = swap(code, "S.text = (str, x, y, size, o = {}) => {", TEXT);
  code = swap(code, "LV = [9, 24]", "LV = [9]");
  code = swap(code, ["  function loadPic(name, src) {", "im.src = src; }"], LOAD_PIC);
  code = swap(code, ["for (const st of seq) for (const it of st.items) { if (it.k === 'pic') loadPic(", "IMG['@' + it.atlas]; } }"], LOAD_ALL);
  code = swap(code, "r = rectOf(view), nowItems =", "r = rectOf(view), asked = fetchNear(r), nowItems =");
  code = swap(code, ["function videoOf(name) {", "return v; }"], VIDEO_OF);
  code = swap(code, "function size() {", "function size() { cv.style.width = innerWidth + 'px'; cv.style.height = innerHeight + 'px';");
  // Enter on the page's own link and arrows is theirs.
  code = swap(code, "if (e.ctrlKey || e.metaKey || e.altKey) return;", "if (e.ctrlKey || e.metaKey || e.altKey || (k === 'Enter' || k === ' ') && e.target.closest?.('a, button')) return;");
  return swap(code, ["let grab = null, far = 0;", "{ passive: true });"], POINTERS);
}

// The sheet listens on window and draws every frame, for as long as its page
// is there. Here that ends with close(), so the two are stood in for. A frame
// asked for before close() must not run after it: it would start the videos
// again.
const wrap = (code: string, assets: unknown) => `
window.openYearSheet = function (canvas, onChange, words) {
  const off = new AbortController(); let isOpen = true;
  const addEventListener = (type, run, o) => window.addEventListener(type, run, { ...(typeof o === 'object' ? o : { capture: !!o }), signal: off.signal });
  const requestAnimationFrame = (run) => window.requestAnimationFrame((now) => { if (isOpen) run(now); });
  window.ASSET = ${JSON.stringify(assets)};
  window.ASSET_URL = (name, poster) => { const a = ASSET[name]; return a[poster && a[3] ? 3 : 2]; };
${code}
  SHEET.start();
  let told = '';
  const tell = () => {
    const { cur, seg, seq } = SHEET, now = { first: !cur && !seg, last: cur === seq.length - 1 && seg === seq[cur].segs.length - 1, drawn: !SHEET.running() }, key = JSON.stringify(now);
    if (key !== told) { told = key; onChange(now); }
    requestAnimationFrame(tell);
  };
  tell();
  return { next: SHEET.next, back: SHEET.back, close() { isOpen = false; off.abort(); SHEET.closeVideos(); } };
};`;

async function main() {
  const folder = process.argv[2];
  if (!folder || !fs.existsSync(path.join(folder, "tools", "page.mjs"))) {
    throw new Error('say which folder the sheet is drawn in: npx tsx scripts/build-2026.ts "<folder>"');
  }
  const { root, assets, kitFiles, regionFiles }: Page = await import(pathToFileURL(path.resolve(folder, "tools", "page.mjs")).href);
  const read = (f: string) => fs.readFileSync(path.join(root, f), "utf8");
  const regions = regionFiles().filter((f) => !path.basename(f).startsWith("_"));

  fs.rmSync(OUT, { recursive: true, force: true });
  let bytes = 0;
  const put = (file: string, dir: "img" | "vid") => {
    const to = path.join(OUT, dir, path.basename(file));
    fs.mkdirSync(path.dirname(to), { recursive: true });
    fs.copyFileSync(path.join(root, file), to);
    bytes += fs.statSync(to).size;
    return `${URL_BASE}/${dir}/${path.basename(file)}`;
  };

  const scenes = forAnyLanguage(swap(regions.map(read).join("\n"), ["S.step('title', ", "S.under(m, gone);"], FIRST_SCENE));
  // Only what a scene shows. The folder holds more than that.
  const used = Object.entries(assets()).filter(([name]) => new RegExp(`['"\`]${name}['"\`]`).test(scenes));
  const map = Object.fromEntries(
    used.map(([name, [w, h, file, poster]]) => [name, poster ? [w, h, put(file, "vid"), put(poster, "img")] : [w, h, put(file, "img")]]),
  );

  const kit = kitFiles().map((f) => (f === "kit/data.js" ? read(f).replace(/assets\/atlas\/[\w.]+/g, (atlas) => put(atlas, "img")) : read(f)));
  const code = [...kit, scenes].join("\n");
  const closeVideos = "closeVideos() { for (const v of Object.values(VID)) { v.pause(); URL.revokeObjectURL(v.src); } }, ";
  const sheet = wrap(swap(forTheWeb(code), "return { REGION, CARD, start,", `return { ${closeVideos}REGION, CARD, start,`), map);

  const banner = "// GENERATED by web/scripts/build-2026.ts. Do not edit: the words and drawings are in the sheet's own folder.\n";
  // Twice: esbuild keeps the comments inside arrays unless it drops the
  // whitespace too, and the second pass puts the lines back.
  const js = [true, false].reduce((c, minifyWhitespace) => transformSync(c, { loader: "js", charset: "utf8", legalComments: "none", minifyWhitespace }).code, sheet);
  fs.writeFileSync(path.join(OUT, "sheet.js"), banner + js);
  console.log(`${used.length} pictures and videos, ${(bytes / 1e6).toFixed(1)} MB; sheet.js ${(js.length / 1e3).toFixed(0)} KB`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
