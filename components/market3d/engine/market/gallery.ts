import { BoxGeometry, Color, Group, InstancedMesh, Matrix4, MeshStandardMaterial, PlaneGeometry } from "three";
import { lathe, merge, transformed } from "../util/geo";
import { makeCanvas, toTexture } from "../util/textures";
import { Rng } from "../util/noise";

/** Recessed orsi windows. Light through individual panes sits behind a real timber balustrade. */
export function addGallery(group: Group, bays: Matrix4[], sill: number, shadows: boolean) {
  const rng = new Rng(625);
  const canvas = makeCanvas(512, 512);
  const ctx = canvas.getContext("2d")!;
  const glass = ["#ae5428", "#327675", "#235780", "#886d47", "#c98640", "#437075"];
  ctx.fillStyle = "#301e14";
  ctx.fillRect(0, 0, 512, 512);
  ctx.strokeStyle = "#482915";
  ctx.lineWidth = 5;
  for (let row = 0; row <= 10; row++) {
    for (let col = 0; col <= 8; col++) {
      ctx.save();
      ctx.translate(col * 64 + (row % 2) * 32, row * 52);
      ctx.fillStyle = glass[rng.int(0, glass.length - 1)];
      ctx.beginPath();
      ctx.moveTo(0, -50);
      ctx.lineTo(32, 0);
      ctx.lineTo(0, 50);
      ctx.lineTo(-32, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }
  // Eight-pointed shamsa in the transom.
  ctx.save();
  ctx.translate(256, 200);
  for (let i = 0; i < 16; i++) {
    ctx.rotate(Math.PI / 8);
    ctx.fillStyle = i % 2 ? "#30888c" : "#c66635";
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(-19, -60);
    ctx.lineTo(0, i % 2 ? -112 : -82);
    ctx.lineTo(19, -60);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
  const shade = ctx.createRadialGradient(256, 225, 52, 256, 225, 305);
  shade.addColorStop(0, "rgba(255,185,83,0.12)");
  shade.addColorStop(1, "rgba(20,10,5,0.82)");
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, 512, 512);

  const map = toTexture(canvas, true, false);
  const panes = new InstancedMesh(
    new PlaneGeometry(1.9, 2.15).translate(0, sill + 1.05, -0.57),
    new MeshStandardMaterial({ map, roughness: 0.26, emissive: "#ffdbab", emissiveMap: map, emissiveIntensity: 0.22 }),
    bays.length,
  );
  const beam = (w: number, h: number, d: number, x: number, y: number, z: number) =>
    transformed(new BoxGeometry(w, h, d), [x, sill + y, z]);
  const frame = [
    beam(1.88, 0.08, 0.32, 0, 0.025, -0.02),
    beam(1.78, 0.07, 0.11, 0, 0.56, 0.03),
    beam(1.78, 0.045, 0.09, 0, 0.09, 0.03),
    beam(1.78, 0.07, 0.09, 0, 0.86, -0.51),
    beam(0.055, 0.87, 0.09, 0, 0.43, -0.51),
  ];
  for (const sign of [-1, 1]) {
    frame.push(beam(0.05, 2.05, 0.1, sign * 0.44, 1.02, -0.51));
    frame.push(beam(0.075, 0.61, 0.12, sign * 0.8, 0.31, 0.03));
  }
  const spindle = lathe([[0.034, 0], [0.016, 0.09], [0.037, 0.16], [0.014, 0.31], [0.03, 0.43]], 6, 8);
  for (let i = -5; i <= 5; i++) frame.push(spindle.clone().translate(i * 0.137, sill + 0.1, 0.03));
  const rail = new InstancedMesh(merge(frame), new MeshStandardMaterial({ roughness: 0.72 }), bays.length);
  const light = new Color();
  bays.forEach((m, i) => {
    panes.setMatrixAt(i, m);
    panes.setColorAt(i, light.set(i % 4 === 1 ? "#654d39" : "#f4d8af").multiplyScalar(rng.range(0.55, 1)));
    rail.setMatrixAt(i, m);
    rail.setColorAt(i, light.set("#79482a").multiplyScalar(rng.range(0.7, 1.08)));
  });
  rail.castShadow = shadows;
  rail.receiveShadow = panes.receiveShadow = true;
  group.add(panes, rail);
}
