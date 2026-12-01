'use strict';
const assert = require('node:assert/strict');
const Engine = require('../js/engine.js');

const parsed = Engine.parseSegments(`# sample\n(0,8) (8,0)\n8,6; 0,2\n\n1 6 7 5\n0,0,0,0\nbad`);
assert.equal(parsed.segments.length, 3);
assert.equal(parsed.segments[0].id, 'A');
assert.equal(parsed.segments[2].id, 'C');
assert.equal(parsed.errors.length, 2);
assert.match(parsed.errors[0], /line 6/i);
assert.equal(Engine.parseSegments(Array.from({ length: 28 }, () => '0,1,1,0').join('\n')).segments[26].id, 'A1');
assert.equal(Engine.formatSegments(parsed.segments), '0,8,8,0\n8,6,0,2\n1,6,7,5');
assert.deepEqual(Engine.randomSegments(8, 123, { size: 20 }), Engine.randomSegments(8, 123, { size: 20 }));
assert(Engine.randomSegments(8, 123, { size: 20 }).every(s => s.y1 !== s.y2));

const lecture = [
  { id: 'A', x1: 0, y1: 8, x2: 8, y2: 0 },
  { id: 'B', x1: 8, y1: 6, x2: 0, y2: 2 },
  { id: 'C', x1: 1, y1: 6, x2: 7, y2: 5 },
  { id: 'D', x1: -2, y1: 7, x2: -2, y2: 1 },
  { id: 'E', x1: 10, y1: 7, x2: 10, y2: 1 }
];
const trace = Engine.computeSteps(lecture);
const final = trace[trace.length - 1];
assert.equal(final.kind, 'done');
const hitmap = new Map(final.found.map(f => [key(f.x, f.y), f.segs.slice().sort().join('')]));
assert.equal(final.found.length, 3);
assert.equal(hitmap.get(key(2.2, 5.8)), 'AC');
assert.equal(hitmap.get(key(6.25, 5.125)), 'BC');
assert.equal(hitmap.get(key(4, 4)), 'AB');
const firstEvent = trace.find(s => s.kind === 'event');
assert.deepEqual([firstEvent.event.x, firstEvent.event.y], [0, 8]);
const cStart = trace.find(s => s.kind === 'update' && s.event.x === 1 && s.event.y === 6);
assert.deepEqual(cStart.status, ['D', 'C', 'A', 'E']);
assert(trace.some(s => s.kind === 'compare' && s.compare.join('/') === 'D/C'));
assert(trace.some(s => s.kind === 'compare' && s.compare.join('/') === 'C/A'));
const sevenFive = trace.find(s => s.kind === 'update' && s.event.x === 7 && s.event.y === 5);
assert.deepEqual(sevenFive.status, ['D', 'A', 'B', 'E']);

function key(x, y) { return `${Math.round(x * 1e6)},${Math.round(y * 1e6)}`; }
function brute(segments) {
  const set = new Set();
  for (let i = 0; i < segments.length; i++) for (let j = i + 1; j < segments.length; j++) {
    const hit = Engine.intersect(segments[i], segments[j]);
    if (hit.type === 'point') set.add(key(hit.x, hit.y));
  }
  return set;
}
function verifyTrace(segments) {
  const steps = Engine.computeSteps(segments);
  assert.equal(steps[steps.length - 1].kind, 'done');
  assert.deepEqual(steps.map(s => s.index), steps.map((_, i) => i));
  let previousFound = new Set();
  for (const step of steps) {
    assert.deepEqual(step.queue.slice().sort((a, b) => b.y - a.y || a.x - b.x), step.queue);
    const nowFound = new Set(step.found.map(f => key(f.x, f.y)));
    for (const p of previousFound) assert(nowFound.has(p), 'found set must not shrink');
    previousFound = nowFound;
    if (step.kind === 'compare') {
      const a = step.status.indexOf(step.compare[0]), b = step.status.indexOf(step.compare[1]);
      assert(a >= 0 && b >= 0 && Math.abs(a - b) === 1, `compare pair not adjacent: ${step.compare}`);
    }
  }
  const expected = brute(segments);
  const hasOverlap = segments.some((a, i) => segments.slice(i + 1).some(b => Engine.intersect(a, b).type === 'overlap'));
  if (!hasOverlap) assert.deepEqual(new Set(steps[steps.length - 1].found.map(f => key(f.x, f.y))), expected);
}

for (let seed = 0; seed < 300; seed++) {
  const segs = Engine.randomSegments(2 + seed % 11, seed * 17 + 3, { size: 12, allowHorizontal: seed % 2 === 0 });
  verifyTrace(segs);
}
const degeneracies = [
  [{id:'A',x1:0,y1:4,x2:4,y2:0},{id:'B',x1:0,y1:0,x2:4,y2:4},{id:'C',x1:2,y1:5,x2:2,y2:-1}],
  [{id:'A',x1:0,y1:2,x2:4,y2:2},{id:'B',x1:2,y1:4,x2:2,y2:0}],
  [{id:'A',x1:0,y1:4,x2:4,y2:0},{id:'B',x1:2,y1:3,x2:5,y2:0}],
  [{id:'A',x1:0,y1:4,x2:4,y2:0},{id:'B',x1:2,y1:2,x2:5,y2:5}],
  [{id:'A',x1:0,y1:3,x2:4,y2:0},{id:'B',x1:0,y1:3,x2:3,y2:5}]
];
degeneracies.forEach(verifyTrace);
assert.equal(Engine.intersect({x1:0,y1:0,x2:5,y2:0},{x1:2,y1:0,x2:8,y2:0}).type, 'overlap');
console.log('engine tests passed');
