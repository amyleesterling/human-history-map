// The view a share link opens with is held to the same bounds as every view
// after it. Run: node tests/globe-view-bounds.mjs
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
for (const path of ['d3/d3-array.min.js', 'd3/d3-geo.min.js']) {
  vm.runInThisContext(await readFile(new URL('../vendor/' + path, import.meta.url), 'utf8'));
}
// the least of a browser the renderer needs to be constructed: a canvas
// whose context swallows every call, a size, and a frame clock that never fires
const ctx = new Proxy({}, { get: (t, k) => (k in t ? t[k] : () => {}), set: (t, k, v) => { t[k] = v; return true; } });
const canvas = () => ({ getContext: () => ctx, style: {}, width: 0, height: 0, parentElement: null,
  getBoundingClientRect: () => ({ left: 0, top: 0, width: 390, height: 600 }), addEventListener() {} });
globalThis.document = { createElement: canvas };
globalThis.window = { devicePixelRatio: 2 };
globalThis.ResizeObserver = class { observe() {} disconnect() {} };
let frames = 0;
globalThis.requestAnimationFrame = () => ++frames;
globalThis.cancelAnimationFrame = () => {};
const { Globe, MIN_ZOOM, MAX_ZOOM } = await import('../js/globe.js');
const open = (view, opts = {}) => new Globe(canvas(), { interactive: false, view, ...opts });

// a sound link is taken as written
assert.deepEqual(open({ lon: 38, lat: 28, zoom: 1 }).getView(), { lon: 38, lat: 28, zoom: 1 });
{
  // (wrapping costs a last-place rounding, far below the 0.1 degree the URL keeps)
  const v = open({ lon: -122.4, lat: -33.9, zoom: 12.5 }).getView();
  assert.ok(Math.abs(v.lon + 122.4) < 1e-9);
  assert.deepEqual([v.lat, v.zoom], [-33.9, 12.5]);
}
// the default view when the link gives none, or gives part of one
assert.deepEqual(open(undefined).getView(), { lon: 30, lat: 25, zoom: 1 });
assert.deepEqual(open({ lon: 10 }).getView(), { lon: 10, lat: 25, zoom: 1 });
// z=0 and z=-3 drew nothing or a mirrored globe; z=1e9 is far past the deepest zoom
assert.equal(open({ zoom: 0 }).getView().zoom, MIN_ZOOM);
assert.equal(open({ zoom: -3 }).getView().zoom, MIN_ZOOM);
assert.equal(open({ zoom: 1e9 }).getView().zoom, MAX_ZOOM);
// latitude stops at the poles; longitude goes round, the antimeridian included
assert.equal(open({ lat: 500 }).getView().lat, 90);
assert.equal(open({ lat: -91 }).getView().lat, -90);
assert.equal(open({ lon: 190 }).getView().lon, -170);
assert.equal(open({ lon: -540 }).getView().lon, -180);
assert.equal(open({ lon: 180 }).getView().lon, -180);
// not a number at all: the default, never NaN on the projection
for (const bad of [NaN, Infinity, undefined, null, '12']) {
  assert.deepEqual(open({ lon: bad, lat: bad, zoom: bad }).getView(), { lon: 30, lat: 25, zoom: 1 });
}
for (const mode of ['globe', 'flat']) {
  const g = open({ lon: 999, lat: 999, zoom: 0 }, { mode });
  const p = g.projection([g.view.lon, g.view.lat]);
  assert.ok(p && p.every(Number.isFinite), `${mode}: the centre projects to a point on the canvas`);
  assert.ok(g.projection.scale() > 0, `${mode}: the map has a size`);
}
// with reduced motion asked for, a flight to a polity lands at once (no
// animation frames beyond the one redraw) and still reports the new view;
// without it the glide is left to the frame clock as before
{
  let told = null;
  const g = open({ lon: 0, lat: 0, zoom: 1 }, { onViewChange: (v) => { told = v; } });
  g._reduced = true;
  g.animateTo({ lon: 100, lat: 40, zoom: 8 });
  assert.equal(g._anim, null, 'no glide is running');
  assert.deepEqual(g.getView(), { lon: 100, lat: 40, zoom: 8 });
  assert.deepEqual(told, { lon: 100, lat: 40, zoom: 8 }, 'the URL hears of the new view');
  g.animateTo({ lat: 500, zoom: 1e9 });
  assert.deepEqual(g.getView(), { lon: 100, lat: 90, zoom: MAX_ZOOM });
  g._reduced = false;
  g.animateTo({ lon: -20, lat: 10, zoom: 2 });
  assert.ok(g._anim, 'the glide runs when motion is welcome');
  assert.deepEqual(g.getView(), { lon: 100, lat: 90, zoom: MAX_ZOOM }, 'and has not jumped');
}
console.log('Passed: the opening view is bounded like every later one, and reduced motion skips the glide.');
