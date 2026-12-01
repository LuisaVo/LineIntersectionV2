(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.SweepEngine = api;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this), function () {
  'use strict';

  const EPS = 1e-9;
  const close = (a, b) => Math.abs(a - b) <= EPS * Math.max(1, Math.abs(a), Math.abs(b));
  const pointEqual = (a, b) => close(a.x, b.x) && close(a.y, b.y);
  const labelFor = n => n < 26 ? String.fromCharCode(65 + n) : String.fromCharCode(65 + (n % 26)) + Math.floor(n / 26);
  const cleanNumber = n => Object.is(n, -0) ? 0 : Number(n.toPrecision(12));

  function upperLower(seg) {
    const firstUpper = seg.y1 > seg.y2 || (close(seg.y1, seg.y2) && seg.x1 <= seg.x2);
    return firstUpper
      ? { upper: { x: seg.x1, y: seg.y1 }, lower: { x: seg.x2, y: seg.y2 } }
      : { upper: { x: seg.x2, y: seg.y2 }, lower: { x: seg.x1, y: seg.y1 } };
  }

  function parseSegments(text) {
    const segments = [];
    const errors = [];
    String(text == null ? '' : text).split(/\r?\n/).forEach((raw, i) => {
      const line = raw.trim();
      if (!line || line.startsWith('#')) return;
      const values = line.match(/[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/g);
      if (!values || values.length !== 4 || /[^\d\s,+\-.eE;()]/.test(line)) {
        errors.push(`Line ${i + 1}: expected four numeric coordinates.`);
        return;
      }
      const nums = values.map(Number);
      if (nums.some(n => !Number.isFinite(n))) {
        errors.push(`Line ${i + 1}: coordinates must be finite numbers.`);
        return;
      }
      if (close(nums[0], nums[2]) && close(nums[1], nums[3])) {
        errors.push(`Line ${i + 1}: zero-length segments are not allowed.`);
        return;
      }
      segments.push({ id: labelFor(segments.length), x1: nums[0], y1: nums[1], x2: nums[2], y2: nums[3] });
    });
    return { segments, errors };
  }

  function formatSegments(segments) {
    return (segments || []).map(s => `${s.x1},${s.y1},${s.x2},${s.y2}`).join('\n');
  }

  function randomSegments(n, seed, opts) {
    const options = opts || {};
    const size = Number.isFinite(options.size) && options.size > 0 ? options.size : 20;
    let state = (Number(seed) || 0) >>> 0;
    const random = () => {
      state += 0x6D2B79F5;
      let t = state;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    const max = Math.floor(size);
    const segments = [];
    const endpointKeys = new Set();
    let attempts = 0;
    while (segments.length < Math.max(0, Math.floor(n)) && attempts++ < Math.max(100, n * 100)) {
      let x1 = Math.floor(random() * (max + 1));
      let y1 = Math.floor(random() * (max + 1));
      let x2 = Math.floor(random() * (max + 1));
      let y2 = Math.floor(random() * (max + 1));
      if (x1 === x2 && y1 === y2) continue;
      if (!options.allowHorizontal && y1 === y2) continue;
      if (Math.hypot(x1 - x2, y1 - y2) < Math.max(2, max * 0.18)) continue;
      const k1 = `${x1},${y1}`, k2 = `${x2},${y2}`;
      if (endpointKeys.has(k1) || endpointKeys.has(k2)) continue;
      endpointKeys.add(k1); endpointKeys.add(k2);
      segments.push({ id: labelFor(segments.length), x1, y1, x2, y2 });
    }
    return segments;
  }

  function intersect(a, b) {
    const aPoint = close(a.x1, a.x2) && close(a.y1, a.y2);
    const bPoint = close(b.x1, b.x2) && close(b.y1, b.y2);
    if (aPoint || bPoint) {
      if (aPoint && bPoint) return close(a.x1, b.x1) && close(a.y1, b.y1)
        ? { type: 'point', x: cleanNumber(a.x1), y: cleanNumber(a.y1) }
        : { type: 'none' };
      const point = aPoint ? { x: a.x1, y: a.y1 } : { x: b.x1, y: b.y1 };
      const other = aPoint ? b : a;
      return pointOnSegment(point, other, true)
        ? { type: 'point', x: cleanNumber(point.x), y: cleanNumber(point.y) }
        : { type: 'none' };
    }
    const rx = a.x2 - a.x1, ry = a.y2 - a.y1;
    const sx = b.x2 - b.x1, sy = b.y2 - b.y1;
    const qx = b.x1 - a.x1, qy = b.y1 - a.y1;
    const cross = (x1, y1, x2, y2) => x1 * y2 - y1 * x2;
    const den = cross(rx, ry, sx, sy);
    const scale = Math.max(1, Math.hypot(rx, ry) * Math.hypot(sx, sy));
    if (Math.abs(den) <= EPS * scale) {
      if (Math.abs(cross(qx, qy, rx, ry)) > EPS * Math.max(1, Math.hypot(qx, qy) * Math.hypot(rx, ry))) return { type: 'none' };
      const useX = Math.abs(rx) >= Math.abs(ry);
      const av = useX ? [a.x1, a.x2] : [a.y1, a.y2];
      const bv = useX ? [b.x1, b.x2] : [b.y1, b.y2];
      const lo = Math.max(Math.min(...av), Math.min(...bv));
      const hi = Math.min(Math.max(...av), Math.max(...bv));
      if (hi < lo - EPS) return { type: 'none' };
      const at = v => {
        const t = (v - (useX ? a.x1 : a.y1)) / (useX ? rx : ry);
        return { x: cleanNumber(a.x1 + t * rx), y: cleanNumber(a.y1 + t * ry) };
      };
      if (close(lo, hi)) {
        const p = at((lo + hi) / 2);
        return { type: 'point', x: p.x, y: p.y };
      }
      const p1 = at(lo), p2 = at(hi);
      const ordered = p1.y > p2.y || (close(p1.y, p2.y) && p1.x <= p2.x);
      const first = ordered ? p1 : p2, last = ordered ? p2 : p1;
      return { type: 'overlap', x1: first.x, y1: first.y, x2: last.x, y2: last.y };
    }
    const t = cross(qx, qy, sx, sy) / den;
    const u = cross(qx, qy, rx, ry) / den;
    if (t < -EPS || t > 1 + EPS || u < -EPS || u > 1 + EPS) return { type: 'none' };
    return { type: 'point', x: cleanNumber(a.x1 + t * rx), y: cleanNumber(a.y1 + t * ry) };
  }

  function pointOnSegment(p, s, includeEnds) {
    const dx = s.x2 - s.x1, dy = s.y2 - s.y1;
    const cross = (p.x - s.x1) * dy - (p.y - s.y1) * dx;
    if (Math.abs(cross) > EPS * Math.max(1, Math.hypot(dx, dy))) return false;
    const dot = (p.x - s.x1) * dx + (p.y - s.y1) * dy;
    const len2 = dx * dx + dy * dy;
    return includeEnds ? dot >= -EPS && dot <= len2 + EPS : dot > EPS && dot < len2 - EPS;
  }

  function computeSteps(input) {
    const segments = (input || []).filter(s => s && Number.isFinite(s.x1) && Number.isFinite(s.y1) && Number.isFinite(s.x2) && Number.isFinite(s.y2) && !(close(s.x1, s.x2) && close(s.y1, s.y2)));
    const steps = [];
    const queue = [];
    let status = [];
    let found = [];
    const push = step => steps.push(Object.assign({
      index: steps.length, kind: 'init', phase: '', message: '', warning: null, sweepY: null, event: null,
      queue: [], status: [], statusPending: false, compare: null, compareResult: null, newEvent: null,
      found: [], highlight: { added: [], removed: [], crossing: [] }
    }, step, {
      index: steps.length,
      queue: (step.queue || []).map(q => ({ x: q.x, y: q.y, kind: q.kind, segs: q.segs.slice() })),
      status: (step.status || []).slice(), found: (step.found || []).map(f => ({ x: f.x, y: f.y, segs: f.segs.slice() })),
      highlight: step.highlight ? { added: step.highlight.added.slice(), removed: step.highlight.removed.slice(), crossing: step.highlight.crossing.slice() } : { added: [], removed: [], crossing: [] }
    }));
    const sortQueue = () => queue.sort((a, b) => b.y - a.y || a.x - b.x || (a.kind === b.kind ? 0 : a.kind === 'endpoint' ? -1 : 1));
    const queueAdd = (p, kind, ids) => {
      let q = queue.find(item => pointEqual(item, p));
      if (!q) { q = { x: cleanNumber(p.x), y: cleanNumber(p.y), kind, segs: [] }; queue.push(q); }
      if (q.kind !== 'endpoint' && kind === 'endpoint') q.kind = 'endpoint';
      (ids || []).forEach(id => { if (!q.segs.includes(id)) q.segs.push(id); });
      q.segs.sort((a, b) => segments.findIndex(s => s.id === a) - segments.findIndex(s => s.id === b));
      sortQueue();
      return q;
    };
    const queueSnapshot = () => queue.map(q => ({ x: q.x, y: q.y, kind: q.kind, segs: q.segs.slice() }));
    const statusSnapshot = () => status.slice();
    const foundSnapshot = () => found.map(f => ({ x: f.x, y: f.y, segs: f.segs.slice() }));
    const segById = id => segments.find(s => s.id === id);
    const recordFound = (p, ids) => {
      const existing = found.find(f => pointEqual(f, p));
      if (existing) ids.forEach(id => { if (!existing.segs.includes(id)) existing.segs.push(id); });
      else found.push({ x: cleanNumber(p.x), y: cleanNumber(p.y), segs: ids.slice().sort((a,b) => segments.findIndex(s => s.id === a) - segments.findIndex(s => s.id === b)) });
    };
    const activeStatusOrder = (ids, p) => {
      const delta = Math.max(1e-7, Math.abs(p.y) * 1e-8);
      return ids.slice().sort((ia, ib) => {
        const a = segById(ia), b = segById(ib);
        const ah = close(a.y1, a.y2), bh = close(b.y1, b.y2);
        if (ah !== bh) return ah ? 1 : -1;
        if (ah && bh) return Math.min(a.x1, a.x2) - Math.min(b.x1, b.x2) || ia.localeCompare(ib);
        const xa = a.x1 + (p.y - delta - a.y1) * (a.x2 - a.x1) / (a.y2 - a.y1);
        const xb = b.x1 + (p.y - delta - b.y1) * (b.x2 - b.x1) / (b.y2 - b.y1);
        if (!close(xa, xb)) return xa - xb;
        const sa = (a.x2 - a.x1) / (a.y2 - a.y1), sb = (b.x2 - b.x1) / (b.y2 - b.y1);
        return -sa + sb || ia.localeCompare(ib);
      });
    };

    segments.forEach(s => {
      const ends = upperLower(s);
      queueAdd(ends.upper, 'endpoint', [s.id]);
      queueAdd(ends.lower, 'endpoint', [s.id]);
    });
    push({ kind: 'init', phase: 'Initialize sweep', message: `The sweep line starts above all segments. Endpoint event points are placed in queue Q; status T is empty. ${segments.length} segments (${segments.map(s => `${s.id}: (${s.x1}, ${s.y1})–(${s.x2}, ${s.y2})`).join('; ') || 'none'}) are ready.`, sweepY: null, queue: queueSnapshot(), status: [], found: [] });

    while (queue.length) {
      const current = queue.shift();
      const p = { x: current.x, y: current.y };
      const upper = [], lower = [], crossing = [];
      segments.forEach(s => {
        const ends = upperLower(s);
        if (pointEqual(ends.upper, p)) upper.push(s.id);
        else if (pointEqual(ends.lower, p)) lower.push(s.id);
        else if (pointOnSegment(p, s, false)) crossing.push(s.id);
      });
      const oldStatus = status.slice();
      const through = Array.from(new Set(upper.concat(lower, crossing)));
      const eventKinds = (upper.length ? 1 : 0) + (lower.length ? 1 : 0) + (crossing.length || (current.kind === 'intersection' && !upper.length && !lower.length) ? 1 : 0);
      const type = eventKinds > 1 ? 'mixed' : upper.length ? 'upper' : lower.length ? 'lower' : 'intersection';
      const setText = (name, ids) => `${name}={${ids.length ? ids.join(', ') : '∅'}}`;
      const coordText = `(${cleanNumber(p.x)}, ${cleanNumber(p.y)})`;
      push({ kind: 'event', phase: 'Next event', message: `Event point p=${coordText} is next from queue Q. ${setText('U(p)', upper)}, ${setText('L(p)', lower)}, and ${setText('C(p)', crossing)}; status T is still unchanged.`, sweepY: p.y, event: { x: p.x, y: p.y, type, U: upper.slice(), L: lower.slice(), C: crossing.slice() }, queue: queueSnapshot(), status: oldStatus, statusPending: true, found: foundSnapshot() });

      let warning = null;
      const overlaps = [];
      for (let i = 0; i < segments.length; i++) for (let j = i + 1; j < segments.length; j++) {
        const hit = intersect(segments[i], segments[j]);
        if (hit.type === 'overlap') {
          overlaps.push({ hit, ids: [segments[i].id, segments[j].id] });
          if (pointEqual(p, { x: hit.x1, y: hit.y1 }) || pointEqual(p, { x: hit.x2, y: hit.y2 })) warning = 'overlapping segments: simplified handling';
        }
      }
      if (through.length > 1) {
        const ids = through.slice();
        recordFound(p, ids);
        push({ kind: 'found', phase: 'Intersection found', message: `The event point ${coordText} lies on segments ${ids.join(', ')}. These upper/lower endpoints or interior crossings form an intersection reported by the sweep.`, warning, sweepY: p.y, event: { x: p.x, y: p.y, type, U: upper.slice(), L: lower.slice(), C: crossing.slice() }, queue: queueSnapshot(), status: oldStatus, found: foundSnapshot(), highlight: { added: [], removed: [], crossing: crossing.slice() } });
      }
      for (const pair of overlaps) for (const point of [{ x: pair.hit.x1, y: pair.hit.y1 }, { x: pair.hit.x2, y: pair.hit.y2 }]) {
        if (pointEqual(p, point)) recordFound(point, pair.ids);
        else if (!found.some(f => pointEqual(f, point))) queueAdd(point, 'intersection', pair.ids);
      }

      const removed = Array.from(new Set(lower.concat(crossing)));
      const inserted = Array.from(new Set(upper.concat(crossing)));
      status = status.filter(id => !removed.includes(id));
      inserted.forEach(id => { if (!status.includes(id)) status.push(id); });
      status = activeStatusOrder(status, p);
      const statusChanged = status.length !== oldStatus.length || status.some((id, i) => id !== oldStatus[i]);
      if (statusChanged) {
        push({ kind: 'update', phase: 'Update status', message: `Remove L(p)∪C(p) and insert U(p)∪C(p) in their order just below p=${coordText}. Status T is now ${status.join(' → ') || 'empty'}.`, warning, sweepY: p.y, event: { x: p.x, y: p.y, type, U: upper.slice(), L: lower.slice(), C: crossing.slice() }, queue: queueSnapshot(), status: statusSnapshot(), found: foundSnapshot(), highlight: { added: inserted.filter(id => !oldStatus.includes(id)), removed: removed.filter(id => oldStatus.includes(id)), crossing: crossing.slice() } });
      }

      let candidates = [];
      if (inserted.length) {
        const positions = inserted.map(id => status.indexOf(id)).filter(i => i >= 0);
        if (positions.length) {
          const left = Math.min(...positions), right = Math.max(...positions);
          if (left > 0) candidates.push([status[left - 1], status[left]]);
          if (right + 1 < status.length) candidates.push([status[right], status[right + 1]]);
          for (let i = left; i < right; i++) candidates.push([status[i], status[i + 1]]);
        }
      } else {
        let at = status.findIndex(id => {
          const s = segById(id);
          const x = close(s.y1, s.y2) ? Math.min(s.x1, s.x2) : s.x1 + (p.y - s.y1) * (s.x2 - s.x1) / (s.y2 - s.y1);
          return x >= p.x - EPS;
        });
        if (at > 0) candidates.push([status[at - 1], status[at]]);
      }
      const uniquePairs = [];
      for (const pair of candidates) {
        if (!pair[0] || !pair[1] || pair[0] === pair[1]) continue;
        const i = status.indexOf(pair[0]), j = status.indexOf(pair[1]);
        if (Math.abs(i - j) !== 1) continue;
        const ordered = i < j ? pair : [pair[1], pair[0]];
        if (!uniquePairs.some(q => q[0] === ordered[0] && q[1] === ordered[1])) uniquePairs.push(ordered);
      }
      for (const pair of uniquePairs) {
        const hit = intersect(segById(pair[0]), segById(pair[1]));
        let result = 'none';
        let candidatePoint = null;
        if (hit.type === 'point') {
          candidatePoint = { x: hit.x, y: hit.y };
          if (found.some(f => pointEqual(f, candidatePoint)) || pointEqual(p, candidatePoint)) result = 'already-known';
          else if (hit.y > p.y + EPS || (close(hit.y, p.y) && hit.x < p.x - EPS)) result = 'above';
          else result = queue.some(q => pointEqual(q, candidatePoint)) ? 'already-known' : 'point';
        } else if (hit.type === 'overlap') {
          warning = 'overlapping segments: simplified handling';
          const ends = [{ x: hit.x1, y: hit.y1 }, { x: hit.x2, y: hit.y2 }];
          candidatePoint = ends.find(pt => (pt.y < p.y - EPS || (close(pt.y, p.y) && pt.x > p.x + EPS)) && !queue.some(q => pointEqual(q, pt)) && !found.some(f => pointEqual(f, pt))) || null;
          result = candidatePoint ? 'point' : 'already-known';
        }
        push({ kind: 'compare', phase: 'Test neighbours', message: `Test adjacent neighbours ${pair[0]} and ${pair[1]} in status T at p=${coordText}. ${hit.type === 'point' ? `Their segments meet at (${hit.x}, ${hit.y}).` : hit.type === 'overlap' ? 'Their segments overlap collinearly.' : 'Their segments do not intersect.'}`, warning, sweepY: p.y, event: { x: p.x, y: p.y, type, U: upper.slice(), L: lower.slice(), C: crossing.slice() }, queue: queueSnapshot(), status: statusSnapshot(), compare: pair.slice(), compareResult: result, found: foundSnapshot() });
        if (result === 'point' && candidatePoint) {
          const segs = pair.slice();
          queueAdd(candidatePoint, 'intersection', segs);
          push({ kind: 'insert-event', phase: 'Insert event', message: `Segments ${pair[0]} and ${pair[1]} meet at (${candidatePoint.x}, ${candidatePoint.y}) below or to the right of p, so that point is inserted into queue Q.`, warning: hit.type === 'overlap' ? 'overlapping segments: simplified handling' : null, sweepY: p.y, event: { x: p.x, y: p.y, type, U: upper.slice(), L: lower.slice(), C: crossing.slice() }, queue: queueSnapshot(), status: statusSnapshot(), newEvent: { x: candidatePoint.x, y: candidatePoint.y, segs }, found: foundSnapshot() });
        }
      }
      const tested = new Set(uniquePairs.map(pair => pair.slice().sort().join('|')));
      for (const horizontalId of status.filter(id => close(segById(id).y1, segById(id).y2))) {
        const horizontal = segById(horizontalId);
        const left = Math.min(horizontal.x1, horizontal.x2);
        const right = Math.max(horizontal.x1, horizontal.x2);
        const hits = status.filter(id => id !== horizontalId).map(id => ({ id, hit: intersect(horizontal, segById(id)) }))
          .filter(item => item.hit.type === 'point' && item.hit.x >= left - EPS && item.hit.x <= right + EPS &&
            (item.hit.y < p.y - EPS || (close(item.hit.y, p.y) && item.hit.x > p.x + EPS)))
          .sort((a, b) => a.hit.x - b.hit.x);
        for (const item of hits) {
          const key = [horizontalId, item.id].sort().join('|');
          if (tested.has(key)) continue;
          tested.add(key);
          const comparisonStatus = status.filter(id => id !== horizontalId);
          const targetIndex = comparisonStatus.indexOf(item.id);
          comparisonStatus.splice(targetIndex + 1, 0, horizontalId);
          const pair = [item.id, horizontalId];
          const candidatePoint = { x: item.hit.x, y: item.hit.y };
          const result = queue.some(q => pointEqual(q, candidatePoint)) || found.some(f => pointEqual(f, candidatePoint)) ? 'already-known' : 'point';
          push({ kind: 'compare', phase: 'Test neighbours', message: `As horizontal segment ${horizontalId} runs left-to-right, test it against adjacent segment ${item.id} at (${item.hit.x}, ${item.hit.y}).`, warning: null, sweepY: p.y, event: { x: p.x, y: p.y, type, U: upper.slice(), L: lower.slice(), C: crossing.slice() }, queue: queueSnapshot(), status: comparisonStatus, compare: pair, compareResult: result, found: foundSnapshot() });
          if (result === 'point') {
            queueAdd(candidatePoint, 'intersection', pair);
            push({ kind: 'insert-event', phase: 'Insert event', message: `Segments ${pair[0]} and ${pair[1]} meet at (${candidatePoint.x}, ${candidatePoint.y}); that horizontal intersection is inserted into queue Q.`, sweepY: p.y, event: { x: p.x, y: p.y, type, U: upper.slice(), L: lower.slice(), C: crossing.slice() }, queue: queueSnapshot(), status: comparisonStatus, newEvent: { x: candidatePoint.x, y: candidatePoint.y, segs: pair.slice() }, found: foundSnapshot() });
          }
        }
      }
    }
    status = [];
    push({ kind: 'done', phase: 'Finished', message: `The sweep is complete: n=${segments.length} segments and I=${found.length} distinct intersection points were reported${found.length ? ` (${found.map(f => `${f.segs.join('/') } at (${f.x}, ${f.y})`).join('; ')})` : ''}. Queue Q and status T are empty.`, sweepY: null, queue: [], status: [], found: foundSnapshot() });
    return steps;
  }

  return { parseSegments, formatSegments, randomSegments, computeSteps, intersect, upperLower };
});
