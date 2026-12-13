import { CurvePath, LineCurve3, QuadraticBezierCurve3, Vector3 } from "three";

type Obstacle = { c: Vector3; r: number };

function distanceSq(p: Vector3, a: Vector3, b: Vector3) {
  const x = b.x - a.x, z = b.z - a.z;
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * x + (p.z - a.z) * z) / (x * x + z * z || 1)));
  return (a.x + t * x - p.x) ** 2 + (a.z + t * z - p.z) ** 2;
}

/**
 * Plan only on a click. A small visibility graph lets the camera round the pool, planters and
 * people at eye level. Moving shoppers may clear a gap, so retry with just the fixed obstacles.
 */
export function walkway(from: Vector3, to: Vector3, obstacles: Obstacle[], people: Vector3[], limit: number) {
  // Keep the pool in the graph even when a passer-by pushed us just inside the safety margin.
  const fixed = obstacles.map(({ c, r }) => ({
    c, r: Math.max(0, Math.min(r + 0.32, Math.sqrt(distanceSq(c, from, from)), Math.sqrt(distanceSq(c, to, to))) - 1e-6),
  }));
  const crowd = people.filter(c => distanceSq(c, from, from) > 0.52 ** 2 && distanceSq(c, to, to) > 0.52 ** 2)
    .map(c => ({ c, r: 0.52 }));
  for (const blocks of [fixed.concat(crowd), fixed]) {
    const clear = (a: Vector3, b: Vector3) => blocks.every(({ c, r }) => distanceSq(c, a, b) >= r * r);
    if (clear(from, to)) return null;
    const nodes = [from, to];
    for (const { c, r } of blocks) {
      const n = r > 1.5 ? 20 : 10;
      const radius = (r + 0.11) / Math.cos(Math.PI / n);
      for (let i = 0; i < n; i++) {
        const a = i * Math.PI * 2 / n;
        const p = new Vector3(c.x + Math.cos(a) * radius, from.y, c.z + Math.sin(a) * radius);
        if (p.x ** 2 + p.z ** 2 <= limit ** 2 && clear(p, p)) nodes.push(p);
      }
    }

    // Shortest unobstructed route, prioritising nodes closest to the destination.
    const dist = nodes.map(() => Infinity), prev = nodes.map(() => -1);
    const closed = new Set<number>();
    dist[0] = 0;
    while (true) {
      let next = -1, best = Infinity;
      for (let i = 0; i < nodes.length; i++) {
        if (closed.has(i)) continue;
        const score = dist[i] + nodes[i].distanceTo(to);
        if (score < best) { best = score; next = i; }
      }
      if (next < 0 || next === 1) break;
      closed.add(next);
      const a = nodes[next];
      for (let i = 1; i < nodes.length; i++) {
        if (closed.has(i)) continue;
        const d = dist[next] + a.distanceTo(nodes[i]);
        if (d >= dist[i] || !clear(a, nodes[i])) continue;
        dist[i] = d;
        prev[i] = next;
      }
    }
    if (prev[1] < 0) continue;

    const points = [to];
    for (let i = prev[1]; i >= 0; i = prev[i]) points.unshift(nodes[i]);
    const path = new CurvePath<Vector3>();
    let start = from;
    for (let i = 1; i < points.length - 1; i++) {
      const bend = points[i];
      const entry = bend.clone().lerp(points[i - 1], 0.36);
      const exit = bend.clone().lerp(points[i + 1], 0.36);
      // Round the corner only as far as the free space permits.
      while (!clear(entry, exit) && entry.distanceToSquared(exit) > 0.0001) {
        entry.lerp(bend, 0.5);
        exit.lerp(bend, 0.5);
      }
      path.add(new LineCurve3(start, entry));
      path.add(new QuadraticBezierCurve3(entry, bend, exit));
      start = exit;
    }
    path.add(new LineCurve3(start, to));
    return path;
  }
  return null;
}
