import { DynamicDrawUsage, InstancedMesh, MeshBasicMaterial, Object3D, PlaneGeometry, Vector3 } from "three";
import { blobShadowTexture } from "../util/textures";

/** One draw for the whole cast, including devices without skinned shadow maps. */
export function contactShadows(group: Object3D, people: Object3D[]) {
  const feet = people.flatMap(person => {
    const pairs = ["Bip01_L_", "Bip01_R_"].map(prefix => person.getObjectByName(prefix + "Toe0"))
      .filter((toe): toe is Object3D => !!toe?.parent);
    // The lightweight procedural actor has no bones.
    return pairs.length ? pairs : [person];
  });
  const shadows = new InstancedMesh(
    new PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
    new MeshBasicMaterial({ map: blobShadowTexture(), transparent: true, depthWrite: false, opacity: 0.67 }),
    feet.length,
  );
  shadows.frustumCulled = false;
  shadows.instanceMatrix.setUsage(DynamicDrawUsage);
  group.add(shadows);

  const toe = new Vector3(), ankle = new Vector3(), transform = new Object3D();
  return () => {
    let visible = 0;
    for (const foot of feet) {
      foot.getWorldPosition(toe);
      if (toe.y > 0.22) continue;
      if (foot.name.endsWith("Toe0")) {
        // The toe's parent is the ankle. Both points follow the motion-capture clip.
        ankle.setFromMatrixPosition(foot.parent!.matrixWorld);
        const weight = Math.max(0, 1 - Math.max(0, toe.y - 0.015) / 0.20);
        transform.rotation.y = Math.atan2(toe.x - ankle.x, toe.z - ankle.z);
        transform.scale.set(0.31 * weight, 1, 0.51 * weight);
        toe.lerp(ankle, 0.44);
      } else {
        transform.rotation.y = foot.rotation.y;
        transform.scale.set(0.8, 1, 0.6);
      }
      transform.position.set(toe.x, 0.016, toe.z);
      transform.updateMatrix();
      shadows.setMatrixAt(visible++, transform.matrix);
    }
    shadows.count = visible;
    shadows.instanceMatrix.needsUpdate = true;
  };
}
