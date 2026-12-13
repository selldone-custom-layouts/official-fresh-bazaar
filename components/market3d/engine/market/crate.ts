/*
 * Fresh Market 3D — display crates, punnets, produce piles and price tags.
 */
import {
  BoxGeometry,
  BufferGeometry,
  CanvasTexture,
  Color,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  PlaneGeometry,
  Quaternion,
  Vector2,
  Vector3,
  Euler,
  DoubleSide,
  Box3,
} from "three";
import { merge, paint, solidColor, transformed } from "../util/geo";
import { burlapSet, makeCanvas, toTexture, woodSet } from "../util/textures";
import { NOISE, Rng } from "../util/noise";
import type { ProduceModel } from "../produce/parts";
import { paintTicket } from "./stallSigns";

export const CRATE = { W: 0.6, D: 0.42, H: 0.16, wall: 0.018 };

// On the tilted shelf the ticket faces slightly up towards eye height.
const ticket = { width: 0.339, height: 0.179, x: 0.025, y: 0.123, z: CRATE.D / 2 + 0.067, angle: -0.5 };
let crateGeo: BufferGeometry | null = null;
let crateMat: MeshStandardMaterial | null = null;
let linerGeo: BufferGeometry | null = null;
let linerMat: MeshStandardMaterial | null = null;
let punnetGeo: BufferGeometry | null = null;
let punnetMat: MeshStandardMaterial | null = null;

function crateGeometry(): BufferGeometry {
  if (crateGeo) return crateGeo;
  const { W, D, H, wall } = CRATE;
  const parts: BufferGeometry[] = [];
  const box = (w: number, h: number, d: number, x: number, y: number, z: number, uvScale = 1) => {
    const g = new BoxGeometry(w, h, d);
    const uv = g.getAttribute("uv");
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w * 2.2 * uvScale + x * 1.7, uv.getY(i) * h * 2.2 * uvScale + y * 3.1 + z);
    return transformed(g, [x, y, z]);
  };
  // floor boards
  for (let i = 0; i < 3; i++) parts.push(box(W, 0.014, D / 3 - 0.006, 0, 0.007, -D / 3 + (i * D) / 3));
  // side slats (two per side with a gap)
  for (const [y, h] of [[0.045, 0.06], [0.125, 0.05]] as const) {
    parts.push(box(W, h, wall, 0, y, D / 2 - wall / 2));
    parts.push(box(W, h, wall, 0, y, -D / 2 + wall / 2));
    parts.push(box(wall, h, D - wall * 2, W / 2 - wall / 2, y, 0));
    parts.push(box(wall, h, D - wall * 2, -W / 2 + wall / 2, y, 0));
  }
  // corner posts
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) parts.push(box(0.032, H, 0.032, sx * (W / 2 - 0.016), H / 2, sz * (D / 2 - 0.016)));
  parts.push(transformed(
    box(ticket.width + 0.012, ticket.height + 0.012, 0.012, 0, 0, 0),
    [ticket.x, ticket.y - 0.004, ticket.z - 0.008], [ticket.angle, 0, 0],
  ));
  parts.push(box(0.17, 0.039, 0.066, ticket.x, ticket.y, D / 2 + 0.025));
  crateGeo = merge(parts);
  return crateGeo;
}

function crateMaterial(): MeshStandardMaterial {
  if (crateMat) return crateMat;
  const w = woodSet([168, 122, 78], "crate", 3);
  crateMat = new MeshStandardMaterial({ map: w.map, normalMap: w.normalMap, roughnessMap: w.roughnessMap, roughness: 1 });
  crateMat.normalScale = new Vector2(0.7, 0.7);
  return crateMat;
}

function linerParts(matrices: Matrix4[], size: Vector3): { g: BufferGeometry; m: MeshStandardMaterial } {
  if (!linerGeo) {
    const { W, D, wall } = CRATE;
    const g = new PlaneGeometry(W - wall * 2, D - wall * 2, 18, 12);
    g.rotateX(-Math.PI / 2);
    const pos = g.getAttribute("position");
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const edge = Math.max(Math.abs(x) / (W / 2), Math.abs(z) / (D / 2));
      pos.setY(i, 0.016 + Math.pow(edge, 6) * 0.05 + NOISE.noise(x * 12, z * 12, 3) * 0.004);
    }
    g.computeVertexNormals();
    const uv = g.getAttribute("uv");
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 2, uv.getY(i) * 1.4);
    linerGeo = g;
    const b = burlapSet();
    linerMat = new MeshStandardMaterial({ map: b.map, normalMap: b.normalMap, roughness: 0.95, side: DoubleSide, vertexColors: true });
  }
  // Bake contact shading into the fabric itself. Only the lowest layer casts
  // a local shadow, avoiding extra transparent planes or runtime draws.
  const rx = size.x * 0.74, rz = size.z * 0.74;
  const bottom = matrices.filter((m) => m.elements[13] < 0.02 + 0.45 * size.y);
  const shaded = paint(linerGeo.clone(), (p, _n, _uv, color) => {
    let light = 1;
    for (const { elements: e } of bottom) {
      const dx = (p.x - e[12]) / rx, dz = (p.z - e[14]) / rz;
      const d = dx * dx + dz * dz;
      if (d < 1) light *= 1 - 0.72 * (1 - d) ** 2;
    }
    color.setScalar(Math.max(0.23, light));
  });
  return { g: shaded, m: linerMat! };
}

function punnetParts(w: number, d: number, h: number): { g: BufferGeometry; m: MeshStandardMaterial } {
  if (!punnetGeo) {
    const t = 0.004;
    const parts: BufferGeometry[] = [];
    const b = (ww: number, hh: number, dd: number, x: number, y: number, z: number) => transformed(new BoxGeometry(ww, hh, dd), [x, y, z]);
    // A shadowed raised base keeps paired cherries above the rim.
    parts.push(solidColor(b(w - 2 * t, 0.125, d - 2 * t, 0, -0.0215, 0), "#876449"));
    parts.push(b(w, h, t, 0, h / 2, d / 2 - t / 2));
    parts.push(b(w, h, t, 0, h / 2, -d / 2 + t / 2));
    parts.push(b(t, h, d, w / 2 - t / 2, h / 2, 0));
    parts.push(b(t, h, d, -w / 2 + t / 2, h / 2, 0));
    punnetGeo = merge(parts);
    const ws = woodSet([214, 186, 140], "veneer", 6);
    punnetMat = new MeshStandardMaterial({ map: ws.map, normalMap: ws.normalMap, roughness: 0.8, vertexColors: true });
  }
  return { g: punnetGeo!, m: punnetMat! };
}

// ───────────────────────────── Pile layout ─────────────────────────────

const _q = new Quaternion();
const _e = new Euler();
const _s = new Vector3();
const _p = new Vector3();

function hexLayer(w: number, d: number, r: number, y: number, rng: Rng, shrink = 0): Vector3[] {
  const out: Vector3[] = [];
  const s = r * 2 * 0.98;
  const rowH = s * 0.866;
  const W = w - shrink * 2;
  const D = d - shrink * 2;
  if (W < r * 1.6 || D < r * 1.6) return out;
  const rows = Math.max(1, Math.floor((D - r * 2) / rowH) + 1);
  const z0 = -((rows - 1) * rowH) / 2;
  for (let j = 0; j < rows; j++) {
    const n = Math.max(1, Math.floor((W - r * 2) / s) + 1 - (j % 2));
    const x0 = -((n - 1) * s) / 2;
    for (let i = 0; i < n; i++) {
      out.push(new Vector3(x0 + i * s + rng.range(-0.08, 0.08) * r, y, z0 + j * rowH + rng.range(-0.08, 0.08) * r));
    }
  }
  return out;
}

/** Instance matrices for a pile of `model` inside a w×d tray whose floor is at y = floorY. */
export function pileMatrices(model: ProduceModel, w: number, d: number, floorY: number, rng: Rng, maxCount = 90): Matrix4[] {
  const mats: Matrix4[] = [];
  const sz = model.size;
  let pivot = sz.y / 2;
  const push = (p: Vector3, rot: [number, number, number], scale: number) => {
    _e.set(rot[0], rot[1], rot[2], "YXZ");
    _q.setFromEuler(_e);
    _s.setScalar(scale);
    // Models rest on a bottom pivot. Rotate around the fruit's centre so
    // tilted cherries and pears do not swing into the neighbouring cell.
    const half = pivot * scale;
    _p.set(0, half, 0).applyQuaternion(_q);
    p.y += half;
    p.sub(_p);
    mats.push(new Matrix4().compose(p, _q, _s));
  };
  switch (model.rest) {
    case "round":
    case "small": {
      const small = model.rest === "small";
      const width = Math.max(sz.x, sz.z);
      const tall = !small && sz.y > width * 1.65;
      // Stems give paired cherries a deceptively tall bounding box.
      // Pack by the flesh and pivot around it, leaving the stems free.
      const body = model.parts[0]?.geometry;
      if (small && body && !body.boundingBox) body.computeBoundingBox();
      const fruit = small && body?.boundingBox ? body.boundingBox.getSize(new Vector3()) : sz;
      const pair = small && sz.y > fruit.y * 2;
      const r = pair ? Math.sqrt(fruit.x * fruit.z) * 0.52 : width * (tall ? 0.62 : 0.5);
      const depth = Math.min(fruit.y, width);
      pivot = depth / 2;
      const tilt = small ? 0.72 : 0.48;
      const layers = small || r > 0.047 ? 2 : 3;
      for (let li = 0; li < layers; li++) {
        const height = floorY + li * depth * 0.78;
        const layer = hexLayer(w, d, r, height, rng, li * r * 0.95);
        if (!layer.length || mats.length === maxCount) break;
        // A capped pile of small fruit should taper above the centre,
        // never stop halfway down a row at the instance limit.
        if (layer.length > maxCount - mats.length) {
          const dist = (p: Vector3) => (p.x / w) ** 2 + (p.z / d) ** 2;
          layer.sort((a, b) => dist(a) - dist(b));
          layer.length = maxCount - mats.length;
        }
        for (const p of layer) {
          const heightBias = 1 - (p.x / w) ** 2 - (p.z / d) ** 2;
          p.y += li * depth * (rng.range(-0.04, 0.04) + heightBias * 0.065);
          // Pears rest at the bulb, often tipped on their side against
          // a neighbour, with their necks pointing in different directions.
          const lean = tall ? rng.range(0.42, 1.58) : rng.range(-tilt, tilt);
          const roll = rng.range(-tilt, tilt);
          push(p, [lean, rng.range(0, Math.PI * 2), roll], rng.range(0.92, 1.07) * (pair ? 1.16 : 1));
        }
      }
      break;
    }
    case "long":
    case "bunch": {
      let l = sz.x;
      let wd = sz.z;
      let scale = 1;
      if (l > w * 1.02) {
        scale = (w * 0.98) / l;
        l *= scale;
        wd *= scale;
      }
      const spacing = model.rest === "bunch" ? 0.78 : 1.04;
      const per = Math.max(1, Math.floor(w / (l * 1.02)));
      const rows = Math.max(1, Math.min(Math.floor(d / (wd * spacing)), Math.floor(maxCount / per)));
      const layers = model.rest === "long" && sz.y < 0.06 ? 3 : 2;
      for (let layer = 0; layer < layers; layer++) {
        const lr = Math.max(1, rows - layer);
        const z0 = -((lr - 1) * wd * spacing) / 2;
        for (let j = 0; j < lr; j++) {
          for (let i = 0; i < per; i++) {
            if (mats.length >= maxCount) break;
            const x = -((per - 1) * l * 1.02) / 2 + i * l * 1.02;
            const yaw = model.rest === "bunch" ? rng.range(-0.18, 0.18) : rng.range(-0.06, 0.06);
            const flip = rng.next() < 0.5 ? Math.PI : 0;
            push(
              new Vector3(x + rng.range(-0.01, 0.01), floorY + layer * sz.y * scale * 0.72, z0 + j * wd * spacing),
              [rng.range(-0.08, 0.08), yaw + flip, rng.range(-0.04, 0.04)],
              scale * rng.range(0.95, 1.05),
            );
          }
        }
        if (layer === 0 && rows < 2 && model.rest !== "bunch") break;
      }
      break;
    }
    case "package": {
      // packaged goods stand in neat rows with their label facing the shopper (+z)
      const nx = Math.max(1, Math.floor(w / (sz.x * 1.12)));
      const nz = Math.max(1, Math.floor(d / (sz.z * 1.7)));
      const sx = w / nx;
      const szz = d / nz;
      for (let j = 0; j < nz; j++)
        for (let i = 0; i < nx; i++)
          push(
            new Vector3(-w / 2 + sx * (i + 0.5), floorY, -d / 2 + szz * (j + 0.5)),
            [rng.range(-0.04, 0.04) - 0.06, rng.range(-0.12, 0.12), rng.range(-0.03, 0.03)],
            1,
          );
      break;
    }
    case "single":
    default: {
      // try both orientations, keep the denser one
      const fit = (ax: number, az: number) => [Math.max(1, Math.floor(w / (ax * 1.02))), Math.max(1, Math.floor(d / (az * 1.02)))];
      const a = fit(sz.x, sz.z);
      const b = fit(sz.z, sz.x);
      const useB = b[0] * b[1] > a[0] * a[1];
      const [nx, nz] = useB ? b : a;
      const ax = useB ? sz.z : sz.x;
      const az = useB ? sz.x : sz.z;
      const over = Math.max(ax / w, az / d, 0);
      const scale = over > 1 ? 1 / over : 1;
      const sx = Math.min(ax * scale * 1.02, w / nx);
      const sz2 = Math.min(az * scale * 1.02, d / nz);
      for (let j = 0; j < nz; j++)
        for (let i = 0; i < nx; i++) {
          push(
            new Vector3(-((nx - 1) * sx) / 2 + i * sx, floorY, -((nz - 1) * sz2) / 2 + j * sz2),
            [rng.range(-0.05, 0.05), (useB ? Math.PI / 2 : 0) + rng.range(-0.25, 0.25) + (rng.next() < 0.5 ? Math.PI : 0), rng.range(-0.05, 0.05)],
            scale * rng.range(0.94, 1.04),
          );
        }
      if (nx * nz >= 2 && sz.y < 0.25) {
        push(new Vector3(0, floorY + sz.y * scale * 0.55, 0), [rng.range(-0.2, 0.2), rng.range(0, Math.PI * 2), rng.range(-0.2, 0.2)], scale);
      }
    }
  }
  return mats;
}

function instancesFor(model: ProduceModel, matrices: Matrix4[], parent: Object3D, shadows: boolean, rng: Rng) {
  // Subtle variations in ripeness and light within a pile. Every submesh
  // (skin, stem, leaves) receives the same tint for a given fruit.
  const top = matrices.reduce((y, m) => Math.max(y, m.elements[13]), 0);
  const colors = model.rest === "package" ? null : matrices.map((m) => {
    const warmth = rng.range(-0.08, 0.08);
    const depth = Math.min(1, (top - m.elements[13]) / model.size.y);
    const light = (1 - depth * 0.22) * rng.range(0.88, 1.09);
    return new Color(1 + warmth, 1, 1 - warmth).multiplyScalar(light);
  });
  for (const part of model.parts) {
    const im = new InstancedMesh(part.geometry, part.material, matrices.length);
    matrices.forEach((m, i) => {
      im.setMatrixAt(i, m);
      if (colors) im.setColorAt(i, colors[i]);
    });
    im.instanceMatrix.needsUpdate = true;
    im.castShadow = shadows;
    im.receiveShadow = true;
    im.computeBoundingSphere();
    parent.add(im);
  }
}

// ───────────────────────────── Price tag ─────────────────────────────

export interface TagInfo {
  title: string;
  price: string;
  oldPrice?: string | null;
  unit?: string | null;
  soldOut?: boolean;
  dir?: "ltr" | "rtl";
}

export function drawTag(canvas: HTMLCanvasElement, info: TagInfo) {
  paintTicket(canvas, info);
}

export function makeTagMesh(info: TagInfo): { mesh: Mesh; canvas: HTMLCanvasElement; texture: CanvasTexture } {
  const canvas = makeCanvas(384, 224);
  drawTag(canvas, info);
  const texture = toTexture(canvas, true, false, 8);
  const mat = new MeshStandardMaterial({
    map: texture, roughness: 0.85, metalness: 0,
    emissiveMap: texture, emissive: 0xffffff, emissiveIntensity: 0,
  });
  const g = new PlaneGeometry(ticket.width, ticket.height);
  const mesh = new Mesh(g, mat);
  return { mesh, canvas, texture };
}

// ───────────────────────────── Crate with produce ─────────────────────────────

export interface CrateBuild {
  group: Group;
  pile: Group;
  hit: Mesh;
  tag: { mesh: Mesh; canvas: HTMLCanvasElement; texture: CanvasTexture };
  /** world-space anchor to look at the produce */
  focus: Vector3;
}

const hitMat = new MeshBasicMaterial({ visible: false });

export function buildCrate(model: ProduceModel, info: TagInfo, seed: number, shadows: boolean): CrateBuild {
  const rng = new Rng(seed + 7);
  const group = new Group();
  const crate = new Mesh(crateGeometry(), crateMaterial());
  crate.castShadow = shadows;
  crate.receiveShadow = true;
  group.add(crate);
  const { W, D, wall } = CRATE;
  const iw = W - wall * 2 - 0.01;
  const id = D - wall * 2 - 0.01;
  const pile = new Group();
  group.add(pile);

  // Use a shallow false bottom for short produce. The shelf is still the
  // original size and its slatted rim is 15 cm high.
  const slender = model.rest === "small" && model.size.x > 2 * model.size.z;
  if (model.rest === "small" && !slender) {
    // 3 × 2 chip-wood punnets heaped with small produce
    const pw = iw / 3 - 0.008;
    const pd = id / 2 - 0.008;
    const ph = 0.07;
    const pun = punnetParts(pw, pd, ph);
    const punnets = new InstancedMesh(pun.g, pun.m, 6);
    const fruit: Matrix4[] = [];
    const pose = new Matrix4();
    for (let j = 0; j < 2; j++)
      for (let i = 0; i < 3; i++) {
        const x = -iw / 2 + pw / 2 + 0.004 + i * (pw + 0.008);
        const z = -id / 2 + pd / 2 + 0.004 + j * (pd + 0.008);
        pose.makeRotationY(rng.range(-0.025, 0.025)).setPosition(x, 0.098, z);
        punnets.setMatrixAt(j * 3 + i, pose);
        const mats = pileMatrices(model, pw - 0.01, pd - 0.01, 0.042, rng, 26);
        for (const mat of mats) fruit.push(mat.premultiply(pose));
      }
    punnets.castShadow = shadows;
    punnets.receiveShadow = true;
    pile.add(punnets);
    instancesFor(model, fruit, pile, shadows, rng);
  } else {
    // Narrow peppers are stacked lengthwise like the other long vegetables.
    const produce: ProduceModel = slender ? { ...model, rest: "long" } : model;
    const mats = pileMatrices(produce, iw, id, 0.02, rng, slender ? 60 : 90);
    const liner = linerParts(mats, produce.size);
    const lm = new Mesh(liner.g, liner.m);
    let top = 0;
    for (const m of mats) top = Math.max(top, m.elements[13] + model.size.y);
    lm.position.y = Math.min(0.092, Math.max(0, 0.212 - top));
    for (const m of mats) m.elements[13] += lm.position.y;
    lm.receiveShadow = true;
    group.add(lm);
    instancesFor(produce, mats, pile, shadows, rng);
  }

  const tag = makeTagMesh(info);
  tag.mesh.position.set(ticket.x, ticket.y, ticket.z);
  tag.mesh.rotation.x = ticket.angle;
  group.add(tag.mesh);

  // hit volume (crate + heap)
  const box = new Box3().setFromObject(group);
  const size = new Vector3();
  box.getSize(size);
  const center = new Vector3();
  box.getCenter(center);
  // Keep the rear edge of the hit volume below the next tier's price
  // ticket. A full padded box steals clicks above tall piles of herbs.
  const height = Math.max(size.y, 0.21);
  center.y = height / 2;
  const bounds = new BoxGeometry(Math.max(size.x, W), height, Math.max(size.z, D) + 0.012);
  const corners = bounds.getAttribute("position");
  for (let i = 0; i < corners.count; i++) {
    if (corners.getZ(i) < 0 && corners.getY(i) > 0) {
      corners.setY(i, Math.min(height, 0.265) - center.y);
    }
  }
  const hit = new Mesh(bounds, hitMat);
  hit.position.copy(center);
  group.add(hit);
  return { group, pile, hit, tag, focus: center.clone() };
}
