// On the focused slider an arrow key moves the clock one year, across the
// BCE/CE seam and at both ends of the timeline. Run: node tests/slider-keys.mjs
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFile } from 'node:fs/promises';
import * as timeline from '../js/timeline.js';
import { matchingPeriods } from '../js/card-periods.js';
const source = (await readFile(new URL('../js/app.js', import.meta.url), 'utf8'))
  .replace(/^import .*;\r?\n/gm, '').replace(/\r?\nmain\(\);\s*$/, '');
const manifest = JSON.parse(await readFile(new URL('../data/manifest.json', import.meta.url), 'utf8'));
const nodes = new Map(), handlers = {};
const node = () => ({ hidden: false, textContent: '', href: '', value: '', style: {}, dataset: {}, childNodes: [], attrs: {},
  classList: { add() {}, remove() {} }, setAttribute(k, v) { this.attrs[k] = v; }, addEventListener(type, fn) { (this.on ||= {})[type] = fn; },
  replaceChildren() { this.childNodes = []; }, append(...parts) { this.childNodes.push(...parts); } });
const context = vm.createContext({ ...timeline, matchingPeriods, URLSearchParams, console,
  document: { getElementById(id) { if (!nodes.has(id)) nodes.set(id, node()); return nodes.get(id); }, createElement: node,
    addEventListener(type, fn) { handlers[type] = fn; } },
  window: { addEventListener() {} },
  setTimeout: () => 0, clearTimeout() {}, requestAnimationFrame: () => 1, cancelAnimationFrame() {} });
vm.runInContext(source, context);
const run = (code) => vm.runInContext(code, context);
context.anchors = manifest.timeline.anchors;
run(`scale = new TimeScale(${manifest.timeline.start}, ${manifest.timeline.end}, anchors); speeds = [5, 25, 100];
  globe = { setPolities() {} };
  data = { yearStatus: () => ({ state: 'ready' }), isYearReady: () => true, ensureYear: () => Promise.resolve(),
    polities: () => [{}], loadingCount: () => 0, hasFilesFor: () => true };
  bindControls();`);
const slider = nodes.get('slider'); slider.tagName = 'INPUT';
const at = (y) => run(`setYear(${y}, { force: true }); state.year`);
const year = () => run('state.year');
const press = (key, mods = {}, target = slider) => {
  const e = { key, target, shiftKey: false, altKey: false, ctrlKey: false, metaKey: false, ...mods, prevented: false,
    preventDefault() { this.prevented = true; } };
  handlers.keydown(e);
  return e;
};
const value = (y) => String(Math.round(run(`scale.toT(${y})`) * 10000));

// one press, one year, in the crowded modern stretch where the native step
// was a seventh of a year and most presses moved nothing
at(1914);
assert.ok(press('ArrowRight').prevented, 'the native fractional step is replaced');
assert.equal(year(), 1915);
assert.equal(slider.attrs['aria-valuetext'], '1915 CE', 'assistive tech hears the new year');
assert.equal(String(slider.value), value(1915), 'the thumb follows');
press('ArrowLeft'); press('ArrowDown');
assert.equal(year(), 1913);
press('ArrowUp');
assert.equal(year(), 1914);
// and in the Bronze Age, where the native step skipped a year in five
at(-3499);
press('ArrowRight');
assert.equal(year(), -3498, '3498 BCE could not be reached from the slider before');
// there is no year zero: 1 BCE is followed by 1 CE, in both directions
at(-1);
press('ArrowRight');
assert.equal(year(), 1);
assert.equal(slider.attrs['aria-valuetext'], '1 CE');
press('ArrowLeft');
assert.equal(year(), -1);
assert.equal(slider.attrs['aria-valuetext'], '1 BCE');
// shift is ten years, as it is off the slider, and steps over the seam too
at(-5);
press('ArrowRight', { shiftKey: true });
assert.equal(year(), 6, '5 BCE plus ten years is 6 CE');
press('ArrowLeft', { shiftKey: true });
assert.equal(year(), -5);
// the ends hold
at(manifest.timeline.end);
press('ArrowRight');
assert.equal(year(), manifest.timeline.end);
at(manifest.timeline.start);
press('ArrowLeft', { shiftKey: true });
assert.equal(year(), manifest.timeline.start);
// keys that are not ours stay with the browser: Home, End, the page keys,
// and arrows held with a modifier (history, tab switching)
at(1500);
for (const [key, mods] of [['Home', {}], ['End', {}], ['PageUp', {}], ['PageDown', {}], ['ArrowLeft', { altKey: true }], ['ArrowRight', { metaKey: true }], [' ', {}]]) {
  assert.equal(press(key, mods).prevented, false, `${key} is left alone`);
  assert.equal(year(), 1500);
}
// typing in the search box never moves the clock
const search = nodes.get('searchInput'); search.tagName = 'INPUT';
assert.equal(press('ArrowRight', {}, search).prevented, false);
assert.equal(year(), 1500);
// off the inputs an arrow is still one year
press('ArrowRight', {}, { tagName: 'BODY' });
assert.equal(year(), 1501);
console.log('Passed: an arrow on the slider is one year, over the BCE/CE seam and at both ends.');
