/*
 * Each stall uses one woven textile, cut for the roof, scalloped valance,
 * counter skirt and hanging runner. All four pieces share a single draw.
 */
import { BufferGeometry, DoubleSide, Float32BufferAttribute, Mesh, MeshStandardMaterial } from "three";
import { merge, paint, surface } from "../util/geo";
import { Rng } from "../util/noise";
import { makeCanvas, toTexture } from "../util/textures";

const dyes = new Map<string, MeshStandardMaterial>();

/** One repeat of the dyed warp stripe and the embroidered border at its foot. */
function wovenFabric(dye: string, ivory: string) {
  const cached = dyes.get(dye);
  if (cached) return cached;
  const w = 192, h = 384;
  const canvas = makeCanvas(w, h);
  const c = canvas.getContext("2d")!;
  c.fillStyle = dye;
  c.fillRect(0, 0, w, h);
  c.fillStyle = ivory;
  for (const x of [0, w]) {
    c.fillRect(x - 25, 0, 50, h);
    for (const sign of [-1, 1]) {
      c.fillRect(x + 30 * sign - 1, 0, 2, h);
      c.fillRect(x + 36 * sign - 1, 0, 2, h);
    }
  }
  c.fillStyle = "rgba(57,26,13,.4)";
  c.fillRect(0, 0, 2, h);
  c.fillRect(w - 2, 0, 2, h);

  // Indigo selvedge with linked lozenges in unbleached and saffron thread.
  c.fillStyle = "#182f3c";
  c.fillRect(0, 278, w, 104);
  c.fillStyle = ivory;
  for (const y of [281, 291, 366, 376]) c.fillRect(0, y, w, 3);
  const diamond = (x: number, radius: number, color: string) => {
    c.fillStyle = color;
    c.beginPath();
    c.moveTo(x, 330 - radius);
    c.lineTo(x + radius, 330);
    c.lineTo(x, 330 + radius);
    c.lineTo(x - radius, 330);
    c.fill();
  };
  for (const x of [48, 144]) {
    diamond(x, 33, ivory);
    diamond(x, 25, dye);
    diamond(x, 15, "#e5aa50");
    diamond(x, 7, "#182f3c");
    for (const offset of [-46, 46]) diamond(x + offset, 11, "#e5aa50");
  }
  // Alternate warp/weft and slight yarn-to-yarn variations, baked once per dye.
  const rng = new Rng(349);
  const pixels = c.getImageData(0, 0, w, h);
  for (let y = 0; y < h; y++) {
    const row = rng.range(0.9, 1);
    for (let x = 0; x < w; x++) {
      const k = (y * w + x) * 4;
      const shade = row + rng.range(-0.06, 0.06) + ((x ^ y) & 2 ? 0.06 : -0.06);
      for (let ch = 0; ch < 3; ch++) pixels.data[k + ch] *= shade;
    }
  }
  c.putImageData(pixels, 0, 0);
  const mat = new MeshStandardMaterial({
    map: toTexture(canvas, true, true, 8),
    side: DoubleSide,
    vertexColors: true,
    roughness: 0.93,
  });
  dyes.set(dye, mat);
  return mat;
}

export function stallCloth(
  index: number,
  dye: string,
  ivory: string,
  frame: { width: number; fz: number; bz: number; fH: number; bH: number },
) {
  const { width, fz, bz, fH, bH } = frame;
  const { PI, sin, cos } = Math;
  const phase = index * 3.79;
  const count = index % 2 ? 9 : 10;
  const crest = (u: number) => fH + 0.074 + 0.006 * cos(2 * PI * count * u) - 0.024 * sin(u * PI);
  const roof = surface(count * 8, 10, (u, v, out) => {
    const sag = 0.115 * sin(u * PI) * sin(v * PI);
    const pleat = sin(v * PI) * sin(u * 64 + 2.8 * v + phase) * 0.009;
    out.set(
      (u - 0.5) * width,
      crest(u) + (bH - fH) * v - sag + pleat,
      fz + 0.12 + (bz - fz - 0.2) * v,
    );
  }, false);
  const valance = surface(count * 12, 5, (u, v, out) => {
    const scallop = Math.abs(sin(u * PI * count)) ** 0.7;
    const fold = 0.016 * cos(2 * PI * count * u) + 0.008 * sin(u * 43 + phase + v);
    out.set(
      (u - 0.5) * width,
      crest(u) - (1 - v) * (0.17 + 0.112 * scallop),
      fz + 0.12 + (1 - v) * (fold + 0.016),
    );
  }, false);
  const skirt = surface(100, 8, (u, v, out) => {
    const slack = Math.abs(sin(PI * 4 * u));
    const fold = sin(92 * u + 2 * slack * v + phase) + 0.4 * cos(147 * u + v);
    out.set(
      (u - 0.5) * 3.23,
      0.083 + 0.68 * v - (1 - v) * (0.038 * slack + 0.009 * fold),
      0.721 + (0.019 * fold + 0.03 * slack) * (1 - 0.8 * v),
    );
  }, false);
  // A folded length draped over the rail, behind the counter.
  const runner = surface(36, 7, (u, v, out) => {
    const fold = 0.027 * sin(28 * u + 0.55 * v + phase) + 0.008 * sin(70 * u + phase);
    out.set(
      (u - 0.5) * 0.93,
      1.18 + 1.04 * v + (1 - v) * 0.02 * sin(7 * u + phase),
      bz + 0.129 + fold,
    );
  }, false);

  const panels = [roof, valance, skirt, runner];
  const vertices = panels.reduce((sum, panel) => sum + panel.getAttribute("position").count, 0);
  const waves = [new Float32Array(vertices * 3), new Float32Array(vertices * 3)];
  let offset = 0;
  const finish = (panel: BufferGeometry, repeats: number, hem: number, sway: number) => {
    const uv = panel.getAttribute("uv");
    paint(panel, (p, _n, t, out) => {
      const occlusion = panel === skirt ? 0.78 + (p.z - 0.726) * 4 :
        panel === runner ? 0.73 + (p.z - bz - 0.129) * 5 : 1;
      out.setScalar(occlusion * (1 - 0.1 * Math.cos(t.x * 2 * PI * repeats)));
    });
    for (let i = 0; i < uv.count; i++) {
      const u = uv.getX(i), v = uv.getY(i);
      uv.setXY(i, u * repeats, hem + (0.985 - hem) * v);
      // Fixed seam, increasing freedom towards the lower hem. Two spatial
      // modes in quadrature let a ripple travel across the fabric on the GPU.
      const magnitude = sway * (1 - v) ** 2;
      const angle = 13 * u + 1.7 * v + phase;
      const k = (i + offset) * 3;
      waves[0][k + 2] = magnitude * cos(angle);
      waves[1][k + 2] = magnitude * sin(angle);
    }
    offset += uv.count;
  };
  finish(roof, count, 0.32, 0);
  finish(valance, count, 0.012, 0.03);
  finish(skirt, 8, 0.012, 0.012);
  finish(runner, 3, 0.012, 0.006);

  const cloth = merge(panels);
  cloth.morphTargetsRelative = true;
  cloth.morphAttributes.position = waves.map((a) => new Float32BufferAttribute(a, 3));
  const mesh = new Mesh(cloth, wovenFabric(dye, ivory));
  const wind = mesh.morphTargetInfluences!;
  return {
    mesh,
    updateCloth(t: number) {
      const gust = 0.6 + 0.38 * sin(t * 0.73 + phase);
      const angle = t * 2.1 + 0.52 * sin(t * 1.67 + phase);
      wind[0] = gust * sin(angle);
      wind[1] = gust * cos(angle);
    },
  };
}
