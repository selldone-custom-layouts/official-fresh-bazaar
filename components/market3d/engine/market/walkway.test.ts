import { Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { walkway } from "./walkway";

// Seven-stall courtyard, from the entrance to the counter opposite it.
const eye = (x: number, z: number) => new Vector3(x, 1.62, z);
const entrance = eye(0, 5.78);
const counter = eye(0, -5.84);
const limit = 7.25;
const pool = { c: new Vector3(), r: 1.9 };
const planters = [-2.28, 2.28].map(x => ({ c: new Vector3(x, 0, -3.38), r: 0.7 }));
const fixed = [pool, ...planters];
const distance = (a: Vector3, b: Vector3) => Math.hypot(a.x - b.x, a.z - b.z);

function detour(from: Vector3, to: Vector3, people: Vector3[] = []) {
  const path = walkway(from, to, fixed, people, limit);
  expect(path).not.toBeNull();
  // Sample the smoothed path, not just the graph nodes. The engine reuses a target vector.
  const points = Array.from({ length: 201 }, (_, i) => {
    const position = new Vector3();
    path!.getPoint(i / 200, position);
    return position;
  });
  expect(points[0].distanceTo(from)).toBeLessThan(1e-6);
  expect(points[200].distanceTo(to)).toBeLessThan(1e-6);
  expect(points.every(p => Math.hypot(p.x, p.z) <= limit && Math.abs(p.y - 1.62) < 1e-6)).toBe(true);
  for (const { c, r } of fixed) {
    const clearance = Math.min(r + 0.32, distance(from, c), distance(to, c));
    expect(Math.min(...points.map(p => distance(p, c)))).toBeGreaterThanOrEqual(clearance - 1e-5);
  }
  return points;
}

describe("market walkway", () => {
  it("uses direct interpolation along clear paving and on a repeated tap", () => {
    expect(walkway(entrance, eye(2, 4), fixed, [], limit)).toBeNull();
    expect(walkway(entrance, entrance, fixed, [], limit)).toBeNull();
  });

  it("rounds the pool and planters without clipping their corners", () => {
    detour(entrance, counter);
    detour(eye(-5.8, -2), eye(0, -5));
    detour(eye(5.8, -2), eye(0, -5));
  });

  it("keeps the pool solid after a shopper nudges the visitor close to its rim", () => {
    detour(eye(0, 2.05), counter);
  });

  it("accounts for people beside the pool even outside the direct line of travel", () => {
    const people = [-2.52, 2.52].map(x => new Vector3(x, 0, 0));
    const points = detour(entrance, counter, people);
    for (const person of people) {
      expect(Math.min(...points.map(p => distance(p, person)))).toBeGreaterThanOrEqual(0.52);
    }
  });

  it("keeps a safe route around the pool when the crowd blocks both sides", () => {
    const crowd = Array.from({ length: 17 }, (_, i) => new Vector3(i - 8, 0, 0));
    detour(entrance, counter, crowd);
  });

  it("goes around shoppers standing between the visitor and a counter", () => {
    const shopper = new Vector3(1, 0, 4.89);
    const points = detour(entrance, eye(2, 4), [shopper]);
    expect(Math.min(...points.map(p => distance(p, shopper)))).toBeGreaterThanOrEqual(0.52);
  });
});
