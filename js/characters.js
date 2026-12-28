// Expressive Original Cartoon Snack Fighters with Squash-and-Stretch Animation
import * as THREE from '../vendor/three.module.min.js';
import { makeDinosaur, avatarSettings } from './dinosaurs.js';

export const SNACK_ROSTER = [
  { id: 'citrus', name: 'Sunny Citrus', bodyColor: 0xf97316, accentColor: 0xfef08a, shape: 'round' },
  { id: 'berry', name: 'Berry Blitz', bodyColor: 0x6366f1, accentColor: 0x93c5fd, shape: 'round' },
  { id: 'melon', name: 'Melon Mash', bodyColor: 0x16a34a, accentColor: 0xf43f5e, shape: 'tall' },
  { id: 'banana', name: 'Bana-Pop', bodyColor: 0xfacc15, accentColor: 0xfef9c3, shape: 'tall' },
  { id: 'chili', name: 'Chili Dash', bodyColor: 0xef4444, accentColor: 0xfb923c, shape: 'tall' },
  { id: 'gummy', name: 'Gummy Chief', bodyColor: 0xec4899, accentColor: 0xfbcfe8, shape: 'cube' }
];

export function createSnackFighter(rosterEntry, costumeId = 'classic', gliderId = 'citrus', playerSlot = -1) {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const mainMat = new THREE.MeshToonMaterial({ color: rosterEntry.bodyColor });
  const accentMat = new THREE.MeshToonMaterial({ color: rosterEntry.accentColor });
  const outlineMat = new THREE.MeshBasicMaterial({ color: 0x1e293b, side: THREE.BackSide });
  const whiteMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const darkMat = new THREE.MeshBasicMaterial({ color: 0x0f172a });

  // Torso / snack body with bold cartoon outline
  let bodyGeo;
  if (rosterEntry.shape === 'cube') {
    bodyGeo = new THREE.BoxGeometry(1.15, 1.35, 1.0);
  } else if (rosterEntry.shape === 'tall') {
    bodyGeo = new THREE.CapsuleGeometry(0.56, 0.72, 8, 14);
  } else {
    bodyGeo = new THREE.SphereGeometry(0.76, 16, 14);
  }

  const bodyMesh = new THREE.Mesh(bodyGeo, mainMat);
  bodyMesh.position.y = 1.25;
  bodyMesh.castShadow = true;
  bodyGroup.add(bodyMesh);

  const outline = new THREE.Mesh(bodyGeo, outlineMat);
  outline.position.copy(bodyMesh.position);
  outline.scale.setScalar(1.07);
  bodyGroup.add(outline);

  // Expressive Simpsons-style cartoon eyes & eyebrows (facing -Z forward)
  const eyeGeo = new THREE.SphereGeometry(0.2, 10, 10);
  const pupilGeo = new THREE.SphereGeometry(0.085, 8, 8);
  const browGeo = new THREE.BoxGeometry(0.28, 0.06, 0.06);

  [-0.22, 0.22].forEach((ex, i) => {
    const eye = new THREE.Mesh(eyeGeo, whiteMat);
    eye.position.set(ex, 1.44, -0.62);
    bodyGroup.add(eye);

    const pupil = new THREE.Mesh(pupilGeo, darkMat);
    pupil.position.set(ex, 1.44, -0.78);
    bodyGroup.add(pupil);

    const brow = new THREE.Mesh(browGeo, darkMat);
    brow.position.set(ex, 1.66, -0.68);
    brow.rotation.z = i === 0 ? -0.18 : 0.18;
    bodyGroup.add(brow);
  });

  // Big cartoon smile
  const mouth = new THREE.Mesh(
    new THREE.TorusGeometry(0.18, 0.04, 6, 12, Math.PI),
    darkMat
  );
  mouth.position.set(0, 1.15, -0.69);
  mouth.rotation.z = Math.PI;
  bodyGroup.add(mouth);

  // Animated stubby cartoon arms & legs
  const armGeo = new THREE.CapsuleGeometry(0.13, 0.42, 6, 8);
  const leftArm = new THREE.Mesh(armGeo, accentMat);
  leftArm.position.set(-0.78, 1.2, 0);
  leftArm.rotation.z = 0.35;
  bodyGroup.add(leftArm);

  const rightArm = new THREE.Mesh(armGeo, accentMat);
  rightArm.position.set(0.78, 1.2, -0.15);
  rightArm.rotation.x = 0.9;
  bodyGroup.add(rightArm);

  const legGeo = new THREE.CapsuleGeometry(0.15, 0.36, 6, 8);
  const leftLeg = new THREE.Mesh(legGeo, darkMat);
  leftLeg.position.set(-0.28, 0.36, 0);
  bodyGroup.add(leftLeg);

  const rightLeg = new THREE.Mesh(legGeo, darkMat);
  rightLeg.position.set(0.28, 0.36, 0);
  bodyGroup.add(rightLeg);

  // Unlockable Hat / Costume
  const hatGroup = new THREE.Group();
  hatGroup.position.set(0, 2.02, 0);
  if (costumeId === 'crown' || costumeId === 'royal_glaze') {
    const crown = new THREE.Mesh(
      new THREE.CylinderGeometry(0.45, 0.36, 0.38, 6),
      new THREE.MeshToonMaterial({ color: 0xfacc15 })
    );
    hatGroup.add(crown);
  } else if (costumeId === 'chef') {
    const puff = new THREE.Mesh(new THREE.SphereGeometry(0.46, 10, 10), whiteMat);
    puff.position.y = 0.24;
    hatGroup.add(puff);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.24, 10), whiteMat);
    hatGroup.add(band);
  } else if (costumeId === 'party' || costumeId === 'tropical_pack') {
    const cone = new THREE.Mesh(
      new THREE.ConeGeometry(0.34, 0.72, 10),
      new THREE.MeshToonMaterial({ color: 0xf43f5e })
    );
    cone.position.y = 0.25;
    hatGroup.add(cone);
  } else {
    // Classic fresh leaf sprout
    const leaf = new THREE.Mesh(
      new THREE.ConeGeometry(0.22, 0.55, 6),
      new THREE.MeshToonMaterial({ color: 0x22c55e })
    );
    leaf.rotation.z = -0.4;
    leaf.position.set(0.12, 0.14, 0);
    hatGroup.add(leaf);
  }
  bodyGroup.add(hatGroup);

  // Sky-drop Glider (visible during sky drop)
  const gliderGroup = new THREE.Group();
  const gliderColor = gliderId === 'melon' ? 0xef4444 : gliderId === 'waffle' ? 0xf59e0b : gliderId === 'rainbow' ? 0xa855f7 : 0xfb923c;
  const canopy = new THREE.Mesh(
    new THREE.CylinderGeometry(2.1, 2.1, 0.16, 14, 1, false, 0, Math.PI),
    new THREE.MeshToonMaterial({ color: gliderColor, side: THREE.DoubleSide })
  );
  canopy.rotation.z = Math.PI / 2;
  canopy.rotation.y = Math.PI / 2;
  canopy.position.y = 3.6;
  gliderGroup.add(canopy);
  root.add(gliderGroup);

  const rig = {
    root,
    bodyGroup,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    gliderGroup,
    squash: 1.0,
    squashVel: 0,
    walkPhase: 0
  };
  const custom = playerSlot >= 0 ? avatarSettings(playerSlot) : null;
  if (!custom || custom.enabled) {
    const index = Math.max(0, SNACK_ROSTER.indexOf(rosterEntry));
    makeDinosaur(rig, rosterEntry, playerSlot >= 0 ? playerSlot : index + Math.floor(Math.random()*3), custom);
  }
  return rig;
}

export function animateSnackFighter(rig, dt, speed, isDropping, hitFlash) {
  rig.gliderGroup.visible = isDropping;

  // Spring squash-and-stretch
  const force = (1.0 - rig.squash) * 48;
  rig.squashVel = (rig.squashVel + force * dt) * Math.pow(0.08, dt);
  rig.squash = Math.max(0.65, Math.min(1.42, rig.squash + rig.squashVel * dt));
  const inv = 1 / Math.sqrt(rig.squash);
  rig.bodyGroup.scale.set(inv, rig.squash, inv);

  // Lively Simpsons-style cartoon run cycle
  if (speed > 0.4 && !isDropping) {
    rig.walkPhase += dt * Math.min(16, 6 + speed * 0.7);
    const s = Math.sin(rig.walkPhase);
    rig.leftLeg.rotation.x = s * 0.75;
    rig.rightLeg.rotation.x = -s * 0.75;
    rig.leftArm.rotation.x = -s * 0.6;
    rig.bodyGroup.position.y = Math.abs(Math.cos(rig.walkPhase)) * 0.18;
  } else {
    rig.leftLeg.rotation.x *= 0.85;
    rig.rightLeg.rotation.x *= 0.85;
    rig.bodyGroup.position.y *= 0.85;
  }

  if (hitFlash > 0) {
    rig.bodyGroup.rotation.z = Math.sin(hitFlash * 40) * 0.15;
  } else {
    rig.bodyGroup.rotation.z *= 0.8;
  }
}
