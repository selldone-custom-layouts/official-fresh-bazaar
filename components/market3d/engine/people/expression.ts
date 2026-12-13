import { Bone, MathUtils, Quaternion, Vector3 } from "three";
import type { Act } from "./person";

const direction = new Vector3();
const rotation = new Quaternion();

// Rocketbox captures drive the body only. The facial bones have their own bind
// transforms under the head (+X up, +Y forward, +Z sideways, in centimetres).
function joint(bones: Map<string, Bone>, name: string) {
  const bone = bones.get("Bip01_" + name);
  return bone && { bone, origin: bone.position.clone(), rest: bone.quaternion.clone() };
}

export class Expression {
  private readonly eyes;
  private readonly jaw;
  private readonly head;
  private blinkIn = Math.random() * 4;
  private gazeX = 0;
  private gazeY = 0;
  private smile = 0;
  private opening = 0;
  private phase = Math.random() * 20;

  constructor(bones: Map<string, Bone>) {
    this.head = bones.get("Bip01_Head");
    this.jaw = joint(bones, "MJaw");
    this.eyes = ["L", "R"].map((side) => ({
      eye: joint(bones, side + "Eye"),
      upper: joint(bones, side + "EyeBlinkTop"),
      lower: joint(bones, side + "EyeBlinkBottom"),
      corner: joint(bones, side + "MouthCorner"),
    }));
  }

  update(dt: number, target: Vector3 | null, act: Act | null) {
    this.phase += dt;
    this.blinkIn -= dt;
    if (this.blinkIn < -0.21) this.blinkIn = Math.random() < 0.1 ? 0.15 : 2 + Math.random() * 4.8;
    // Eyelids close faster than they reopen.
    const blink = MathUtils.smoothstep(-this.blinkIn, 0, 0.075) * (1 - MathUtils.smoothstep(-this.blinkIn, 0.08, 0.21));
    let yaw = 0, pitch = 0;
    if (target && this.head) {
      this.head.getWorldPosition(direction);
      this.head.getWorldQuaternion(rotation);
      direction.subVectors(target, direction).applyQuaternion(rotation.invert());
      direction.x -= 0.1;
      if (direction.y > 0) {
        yaw = MathUtils.clamp(Math.atan2(direction.z, direction.y), -0.32, 0.32);
        pitch = MathUtils.clamp(Math.atan2(direction.x, Math.hypot(direction.y, direction.z)) - 0.15, -0.23, 0.18);
      }
    }
    this.gazeX = MathUtils.damp(this.gazeX, yaw, 22, dt);
    this.gazeY = MathUtils.damp(this.gazeY, pitch, 22, dt);
    this.smile = MathUtils.damp(this.smile, act === "wave" || act === "present" ? 1 : 0, 5, dt);
    for (const { upper, lower, eye, corner } of this.eyes) {
      if (upper && lower) {
        const d = (upper.origin.x - lower.origin.x) * blink;
        upper.bone.position.x = upper.origin.x - d * 0.78;
        lower.bone.position.x = lower.origin.x + d * 0.22;
      }
      if (eye) {
        rotation.setFromAxisAngle(localUp, this.gazeX);
        eye.bone.quaternion.copy(eye.rest).premultiply(rotation);
        eye.bone.quaternion.premultiply(rotation.setFromAxisAngle(localSide, -this.gazeY));
      }
      if (corner) {
        corner.bone.position.x = corner.origin.x + this.smile * 0.25;
        corner.bone.position.z = corner.origin.z * (1 + this.smile * 0.045);
      }
    }
    if (this.jaw) {
      // Quiet articulation, broken into phrases with pauses between them.
      const t = this.phase;
      const syllable = 0.5 + 0.32 * Math.sin(24 * t) + 0.18 * Math.sin(37 * t);
      const phrase = MathUtils.smoothstep(Math.sin(2.6 * t) + Math.sin(4.5 * t), -1.3, 0);
      this.opening = MathUtils.damp(this.opening, act === "talk" ? phrase * syllable * 0.072 : 0, 28, dt);
      this.jaw.bone.quaternion.copy(this.jaw.rest).premultiply(rotation.setFromAxisAngle(localSide, this.opening));
    }
  }
}

const localUp = new Vector3(1, 0, 0);
const localSide = new Vector3(0, 0, 1);
