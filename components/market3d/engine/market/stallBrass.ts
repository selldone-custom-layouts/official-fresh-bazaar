/*
 * A suspended two-pan balance, embossed trays and hardware. Each assembly is
 * baked into the stall's single batch of patinated and polished metal parts.
 */
import {
  BufferGeometry,
  CylinderGeometry,
  Mesh,
  MeshStandardMaterial,
  TorusGeometry,
  Vector3,
} from "three";
import { alignY, lathe, merge, paint, solidColor, transformed } from "../util/geo";
import { NOISE } from "../util/noise";

const brass = new MeshStandardMaterial({
  vertexColors: true, roughness: 0.38, metalness: 0.66,
});

type Point = [number, number, number];

export function metalRod(a: Point, b: Point, r: number, color: string) {
  const axis = new Vector3(...b).sub(new Vector3(...a));
  const g = alignY(new CylinderGeometry(r, r, axis.length(), 6), axis);
  return transformed(solidColor(g, color), axis.multiplyScalar(0.5).add(new Vector3(...a)));
}

export function fittings(parts: BufferGeometry[], index: number, bz: number) {
  const bronze = "#a36b34", gold = "#e7b45b", iron = "#4d382b";
  const side = index % 2 ? -1 : 1;

  // Hanging balance on the merchant's side. The pans hang by three cords each.
  const x = side * 0.985, z = bz + 0.385, y = 2.027;
  parts.push(metalRod([x, 2.19, z], [x, y, z], 0.008, iron));
  parts.push(transformed(solidColor(new TorusGeometry(0.044, 0.008, 6, 16), gold), [x, y, z]));
  parts.push(metalRod([x - 0.25, y, z], [x + 0.25, y, z], 0.012, bronze));
  for (const sign of [-1, 1]) {
    const cx = x + sign * 0.244;
    const pan = lathe([[0, -0.049], [0.07, -0.047], [0.127, -0.027], [0.147, 0], [0.138, -0.002], [0.113, -0.021], [0, -0.039]], 24, 10);
    parts.push(transformed(solidColor(pan, gold), [cx, y - 0.29, z]));
    for (let j = 0; j < 3; j++) {
      const a = j * Math.PI * 2 / 3;
      parts.push(metalRod([cx, y, z], [cx + 0.14 * Math.cos(a), y - 0.29, z + 0.14 * Math.sin(a)], 0.003, bronze));
    }
  }

  // Shallow chased copper plates, hung opposite the scale on the timber wall.
  const plates = index % 3 === 1 ?
    [[0.855, 1.77, 0.27], [1.32, 1.89, 0.16], [1.29, 1.555, 0.12]] :
    [[1.21, 1.761, 0.30], [0.722, 1.87, 0.149], [0.755, 1.53, 0.125]];
  for (const [i, [cx, cy, r]] of plates.entries()) {
    const profile: [number, number][] = [[0, 0], [0.16, 0.07], [0.23, 0.045], [0.53, 0.056], [0.63, 0.04], [0.69, 0.1],
      [0.75, 0.073], [0.87, 0.16], [0.94, 0.16], [1, 0.212], [1, 0.16], [0.91, 0.08], [0.67, -0.025], [0, -0.025]];
    const tray = lathe(profile.reverse(), 32, 18);
    // Face local +Y towards the customer. Patina and tooling break up the surface.
    paint(tray, (p, _n, uv, out) => {
      const stamped = Math.sin(uv.x * Math.PI * 40) ** 2 * Math.sin(uv.y * Math.PI * 18) ** 2;
      out.set(i % 2 === index % 2 ? "#cb743d" : "#c9954e");
      out.multiplyScalar(0.94 + 0.17 * NOISE.noise(p.x * 10, p.z * 10, i) - 0.32 * stamped);
    });
    parts.push(transformed(tray, [-side * cx, cy, bz + 0.026], [Math.PI / 2, 0, 0], r));
  }
  return new Mesh(merge(parts), brass);
}
