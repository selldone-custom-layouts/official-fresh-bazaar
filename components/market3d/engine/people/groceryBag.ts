import {
  Bone, BufferGeometry, CatmullRomCurve3, DoubleSide, Group, MathUtils, Matrix4, Mesh,
  MeshStandardMaterial, Quaternion, SphereGeometry, Vector3,
} from "three";
import { merge, paint, solidColor, surface, sweep } from "../util/geo";

/** Canvas tote, handles and groceries in one draw. Its origin is the grip. */
function tote(green: boolean) {
  const trim = green ? "#365e41" : "#973e27";
  const parts: BufferGeometry[] = [];
  const bag = surface(36, 24, (u, v, p) => {
    const a = u * Math.PI * 2;
    const round = (t: number) => Math.sign(t) * Math.pow(Math.abs(t), 0.55);
    const fold = 1 + 0.032 * Math.cos(9 * a + v * 3) + 0.018 * Math.sin(14 * a - v * 5);
    const base = Math.min(1, v * 24);
    const x = round(Math.cos(a)) * (0.078 + 0.014 * Math.sin(v * Math.PI));
    const z = round(Math.sin(a)) * (0.138 + 0.026 * v);
    const sag = 0.012 * Math.cos(4 * a) + 0.004 * Math.sin(8 * a);
    p.set(x * base * fold, -0.472 + v * 0.306 - sag * v ** 4, z * base * fold);
  });
  parts.push(paint(bag, (p, _n, uv, c) => {
    const row = Math.round(uv.y * 24);
    const hem = row <= 4 || row === 7 || row >= 23;
    c.set(hem ? trim : "#ddd0ae").multiplyScalar(0.82 + uv.y * 0.15 + 0.06 * Math.sin(p.z * 140 + p.y * 8));
  }));
  for (const sign of [-1, 1]) {
    const strap = new CatmullRomCurve3([
      new Vector3(sign * 0.083, -0.24, -0.082),
      new Vector3(sign * 0.076, -0.16, -0.082),
      new Vector3(sign * 0.006, -0.01, -0.046),
      new Vector3(sign * 0.004, 0, 0),
      new Vector3(sign * 0.006, -0.01, 0.046),
      new Vector3(sign * 0.076, -0.16, 0.082),
      new Vector3(sign * 0.083, -0.24, 0.082),
    ]);
    parts.push(solidColor(sweep(strap, { radial: 6, length: 20, radius: () => 0.006 }), trim));
  }
  // Mixed fruit and a bunch of greens peeking out of the open top.
  for (let i = 0; i < 6; i++) {
    const fruit = new SphereGeometry(0.043, 10, 7);
    fruit.translate(i % 2 ? 0.032 : -0.032, -0.187 + 0.009 * Math.sin(i * 3.8), 0.083 * (Math.floor(i / 2) - 1));
    parts.push(solidColor(fruit, i % 3 ? (green ? "#c83e25" : "#f2ab30") : "#879738"));
  }
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4;
    const leaf = surface(4, 7, (u, v, p) => {
      const side = (u - 0.5) * 0.054 * Math.sin(v * Math.PI);
      const bend = v ** 2 * (0.05 + (i % 3) * 0.018);
      p.set(side, -0.202 + v * (0.158 + 0.016 * (i % 4)) - bend - Math.abs(side) * 0.6, bend);
      p.applyAxisAngle(up, a).z += 0.13;
    }, false);
    parts.push(paint(leaf, (_p, _n, uv, c) => c.set(i % 2 ? "#729339" : "#47702c").multiplyScalar(0.4 + uv.y * 0.8)));
  }
  return new Mesh(merge(parts), new MeshStandardMaterial({ vertexColors: true, side: DoubleSide, roughness: 0.9 }));
}

const x = new Vector3(), y = new Vector3(), z = new Vector3();
const up = new Vector3(0, 1, 0);
const basis = new Matrix4(), inverse = new Quaternion(), world = new Quaternion();

export class GroceryBag {
  private readonly mesh;
  private readonly arm: Bone;
  private readonly elbow: Bone;
  private readonly hand: Bone;
  private readonly knuckle: Bone;
  private readonly fingers: Bone[];
  private tilt = 0;
  private velocity = 0;

  constructor(private root: Group, bones: Map<string, Bone>, green: boolean, shadows: boolean) {
    this.mesh = tote(green);
    this.mesh.castShadow = shadows;
    this.mesh.receiveShadow = true;
    root.add(this.mesh);
    this.arm = bones.get("Bip01_L_UpperArm")!;
    this.elbow = bones.get("Bip01_L_Forearm")!;
    this.hand = bones.get("Bip01_L_Hand")!;
    this.knuckle = bones.get("Bip01_L_Finger2")!;
    this.fingers = [...bones.values()].filter((b) => /^Bip01_L_Finger[1-4]/.test(b.name));
  }

  // The loaded arm hangs under gravity while walking or gesturing. Rocketbox
  // arm bones point along local X. Preserve the opposite arm's full capture.
  private aim(bone: Bone, outward: number, forward: number, wrist = false) {
    x.set(outward, -1, forward).normalize();
    if (wrist) y.set(-1, 0, 0);
    else y.set(0, 0, -1);
    z.crossVectors(x, y).normalize();
    y.crossVectors(z, x);
    world.setFromRotationMatrix(basis.makeBasis(x, y, z)).premultiply(this.root.quaternion);
    bone.parent!.getWorldQuaternion(inverse).invert();
    bone.quaternion.multiplyQuaternions(inverse, world);
  }

  update(dt: number, stride: number, turn: number) {
    this.arm.getWorldPosition(x);
    const offset = MathUtils.clamp((0.335 - this.root.worldToLocal(x).x) * 2.1, 0.1, 0.48);
    this.aim(this.arm, offset, -0.09 + stride * 0.13);
    this.aim(this.elbow, offset, 0.28 + stride * 0.16);
    this.aim(this.hand, 0.02, 0.14, true);
    // Curve the fingers around the loop, independent of the talking gesture.
    for (const finger of this.fingers) {
      const segment = finger.name.slice("Bip01_L_Finger".length + 1);
      finger.rotation.set(0, 0, segment === "1" ? 1.21 : segment === "2" ? 0.83 : 0.74);
    }
    this.knuckle.getWorldPosition(this.mesh.position);
    this.root.worldToLocal(this.mesh.position).add(x.set(-0.027, -0.008, -0.012));
    // Damped pendulum driven by the gait. Small substeps are stable at low FPS.
    const steps = Math.max(1, Math.ceil(dt * 60));
    for (let i = 0; i < steps; i++) {
      this.velocity += ((-stride * 0.14 - this.tilt) * 35 - this.velocity * 5) * (dt / steps);
      this.tilt += this.velocity * (dt / steps);
    }
    this.mesh.rotation.set(this.tilt, MathUtils.clamp(-turn * 0.07, -0.2, 0.2), 0.038);
  }

  dispose() {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
