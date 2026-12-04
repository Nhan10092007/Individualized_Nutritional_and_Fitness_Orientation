import * as THREE from "three";

function createPerson({ shirt, pants, skin = 0xf1c27d, hair = 0x1f2937, seated = false }) {
  const root = new THREE.Group();

  const skinMat = new THREE.MeshStandardMaterial({ color: skin, roughness: 0.65 });
  const hairMat = new THREE.MeshStandardMaterial({ color: hair, roughness: 0.7 });
  const shirtMat = new THREE.MeshStandardMaterial({ color: shirt, roughness: 0.55 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: pants, roughness: 0.65 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.5 });

  // Body pivot for squats/bobs
  const body = new THREE.Group();
  root.add(body);

  // Torso
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.54, 0.24), shirtMat);
  torso.position.y = 0.96;
  torso.castShadow = true;
  body.add(torso);

  // Head group
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.36, 0);
  const headMesh = new THREE.Mesh(new THREE.SphereGeometry(0.16, 14, 14), skinMat);
  headMesh.castShadow = true;
  headGroup.add(headMesh);
  const hairCap = new THREE.Mesh(
    new THREE.SphereGeometry(0.168, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55),
    hairMat
  );
  hairCap.position.y = 0.02;
  headGroup.add(hairCap);
  body.add(headGroup);

  // Arms (pivoted at shoulders)
  function makeArm(side) {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.28, 1.18, 0);
    const armMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.065, 0.055, 0.48, 10),
      shirtMat
    );
    armMesh.position.y = -0.22;
    armMesh.castShadow = true;
    pivot.add(armMesh);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 10), skinMat);
    hand.position.y = -0.47;
    pivot.add(hand);
    body.add(pivot);
    return pivot;
  }

  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);

  // Legs (pivoted at hips)
  function makeLeg(side) {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.11, 0.68, 0);
    const legMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.065, 0.58, 10),
      pantsMat
    );
    legMesh.position.y = -0.28;
    legMesh.castShadow = true;
    pivot.add(legMesh);
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.09, 0.22), shoeMat);
    shoe.position.set(0, -0.6, 0.04);
    shoe.castShadow = true;
    pivot.add(shoe);
    root.add(pivot);
    return pivot;
  }

  const leftLeg = makeLeg(-1);
  const rightLeg = makeLeg(1);

  if (seated) {
    body.position.y = -0.18;
    leftLeg.position.y = 0.5;
    rightLeg.position.y = 0.5;
    leftLeg.rotation.x = -Math.PI / 2.2;
    rightLeg.rotation.x = -Math.PI / 2.2;
  }

  return {
    root,
    body,
    headGroup,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
  };
}

function walkAlongPath(person, waypoints, t, speed = 0.55) {
  let totalLen = 0;
  const segLens = [];
  for (let i = 0; i < waypoints.length; i += 1) {
    const a = waypoints[i];
    const b = waypoints[(i + 1) % waypoints.length];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    segLens.push(len);
    totalLen += len;
  }
  let dist = (t * speed) % totalLen;
  for (let i = 0; i < waypoints.length; i += 1) {
    if (dist <= segLens[i] || i === waypoints.length - 1) {
      const a = waypoints[i];
      const b = waypoints[(i + 1) % waypoints.length];
      const ratio = segLens[i] > 0 ? dist / segLens[i] : 0;
      const x = a[0] + (b[0] - a[0]) * ratio;
      const z = a[1] + (b[1] - a[1]) * ratio;
      person.root.position.x = x;
      person.root.position.z = z;
      person.root.rotation.y = Math.atan2(b[0] - a[0], b[1] - a[1]);
      return;
    }
    dist -= segLens[i];
  }
}

export function buildAnimatedPeople() {
  const peopleGroup = new THREE.Group();

  // 1. Gym: Squatter at power rack
  const squatter = createPerson({ shirt: 0xd92b2b, pants: 0x1e293b, hair: 0x111111 });
  squatter.root.position.set(5.4, 0.04, -7.2);
  squatter.root.rotation.y = Math.PI;
  peopleGroup.add(squatter.root);

  // 2. Gym: Treadmill runner
  const runner = createPerson({ shirt: 0x1d4ed8, pants: 0x111827, hair: 0x78350f });
  runner.root.position.set(9.2, 0.18, -7.5);
  runner.root.rotation.y = Math.PI;
  peopleGroup.add(runner.root);

  // 3. Gym: Cable/Lat Pulldown seated user
  const cableUser = createPerson({
    shirt: 0xf5c400,
    pants: 0x1e293b,
    hair: 0x111111,
    seated: true,
  });
  cableUser.root.position.set(9.1, 0.04, -1.5);
  cableUser.root.rotation.y = Math.PI / 2;
  peopleGroup.add(cableUser.root);

  // 4. Gym: Walking member patrolling open gym floor
  const gymWalker = createPerson({ shirt: 0x059669, pants: 0x334155, hair: 0x451a03 });
  gymWalker.root.position.set(5.0, 0.04, 1.0);
  peopleGroup.add(gymWalker.root);
  const gymPath = [
    [5.0, -3.4],
    [5.0, 4.2],
    [0.4, 4.2],
    [0.4, -1.6],
    [5.0, -1.6],
  ];

  // 5. Reception: Receptionist seated at desk
  const receptionist = createPerson({
    shirt: 0x1d4ed8,
    pants: 0x0f172a,
    hair: 0x1f2937,
    seated: true,
  });
  receptionist.root.position.set(6.4, 0.04, 8.6);
  receptionist.root.rotation.y = 0;
  peopleGroup.add(receptionist.root);

  // 6. Reception: Guest pacing near lobby
  const guest = createPerson({ shirt: 0xf5c400, pants: 0x1e293b, hair: 0x7c2d12 });
  guest.root.position.set(5.6, 0.04, 11.7);
  peopleGroup.add(guest.root);
  const receptionPath = [
    [4.4, 11.7],
    [8.2, 11.7],
    [8.2, 10.6],
    [4.4, 10.6],
  ];

  // 7. Kitchen: Cook prepping meal behind island
  const cook = createPerson({ shirt: 0x15803d, pants: 0x1f2937, hair: 0x111111 });
  cook.root.position.set(-4.0, 0.04, -7.6);
  cook.root.rotation.y = 0;
  peopleGroup.add(cook.root);

  // 8. Library: Reader seated at study table holding book
  const reader = createPerson({
    shirt: 0xea580c,
    pants: 0x1e293b,
    hair: 0x451a03,
    seated: true,
  });
  reader.root.position.set(4.0, 0.04, -13.15);
  reader.root.rotation.y = 0;
  const bookMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.28, 0.04, 0.2),
    new THREE.MeshStandardMaterial({ color: 0xf5c400, roughness: 0.5 })
  );
  bookMesh.position.set(0, 0.92, 0.34);
  reader.body.add(bookMesh);
  peopleGroup.add(reader.root);

  // 9. Bathroom: Person showering inside frosted stall
  const showerer = createPerson({ shirt: 0x38bdf8, pants: 0x0284c7, hair: 0x1e293b });
  showerer.root.position.set(-9.5, 0.09, 2.35);
  showerer.root.rotation.y = Math.PI / 2;
  peopleGroup.add(showerer.root);

  // 10. Bathroom: Person checking body scale & mirror
  const scaleUser = createPerson({ shirt: 0xffffff, pants: 0x334155, hair: 0x78350f });
  scaleUser.root.position.set(-3.35, 0.04, 2.55);
  scaleUser.root.rotation.y = Math.PI / 2;
  peopleGroup.add(scaleUser.root);

  // 11. Locker Room: Member walking between lockers & bench
  const lockerUser = createPerson({ shirt: 0xea580c, pants: 0x1e293b, hair: 0x111111 });
  lockerUser.root.position.set(-4.4, 0.04, 11.4);
  peopleGroup.add(lockerUser.root);
  const lockerPath = [
    [-8.9, 10.3],
    [-8.9, 12.2],
    [-3.5, 12.2],
    [-3.5, 10.3],
  ];

  function updatePeople(elapsedSec) {
    // Squatter
    const squatPhase = (Math.sin(elapsedSec * 2.2) + 1) * 0.5;
    squatter.body.position.y = -squatPhase * 0.26;
    squatter.leftLeg.rotation.x = -squatPhase * 0.45;
    squatter.rightLeg.rotation.x = -squatPhase * 0.45;
    squatter.leftArm.rotation.x = -0.95;
    squatter.rightArm.rotation.x = -0.95;

    // Treadmill runner
    const runSwing = Math.sin(elapsedSec * 7.5);
    runner.leftLeg.rotation.x = runSwing * 0.62;
    runner.rightLeg.rotation.x = -runSwing * 0.62;
    runner.leftArm.rotation.x = -runSwing * 0.65 - 0.35;
    runner.rightArm.rotation.x = runSwing * 0.65 - 0.35;
    runner.body.position.y = Math.abs(Math.cos(elapsedSec * 7.5)) * 0.045;

    // Lat pulldown cable user
    const pullPhase = (Math.sin(elapsedSec * 2.4) + 1) * 0.5;
    const armLift = -2.45 + pullPhase * 1.15;
    cableUser.leftArm.rotation.x = armLift;
    cableUser.rightArm.rotation.x = armLift;
    cableUser.body.rotation.x = -0.08 + pullPhase * 0.1;

    // Gym walker
    walkAlongPath(gymWalker, gymPath, elapsedSec, 1.35);
    const gymSwing = Math.sin(elapsedSec * 5.2);
    gymWalker.leftLeg.rotation.x = gymSwing * 0.45;
    gymWalker.rightLeg.rotation.x = -gymSwing * 0.45;
    gymWalker.leftArm.rotation.x = -gymSwing * 0.4;
    gymWalker.rightArm.rotation.x = gymSwing * 0.4;

    // Receptionist typing
    receptionist.leftArm.rotation.x = -0.85 + Math.sin(elapsedSec * 6.0) * 0.09;
    receptionist.rightArm.rotation.x = -0.85 + Math.cos(elapsedSec * 6.5) * 0.09;
    receptionist.headGroup.rotation.y = Math.sin(elapsedSec * 0.9) * 0.22;

    // Reception guest
    walkAlongPath(guest, receptionPath, elapsedSec, 0.85);
    const guestSwing = Math.sin(elapsedSec * 4.0);
    guest.leftLeg.rotation.x = guestSwing * 0.35;
    guest.rightLeg.rotation.x = -guestSwing * 0.35;
    guest.leftArm.rotation.x = -guestSwing * 0.3;
    guest.rightArm.rotation.x = guestSwing * 0.3;

    // Kitchen cook chopping
    cook.leftArm.rotation.x = -0.75 + Math.sin(elapsedSec * 5.0) * 0.22;
    cook.rightArm.rotation.x = -0.75 + Math.cos(elapsedSec * 5.0) * 0.22;
    cook.body.rotation.y = Math.sin(elapsedSec * 1.1) * 0.12;

    // Library reader
    reader.leftArm.rotation.x = -0.9;
    reader.rightArm.rotation.x = -0.9;
    reader.headGroup.rotation.x = 0.18 + Math.sin(elapsedSec * 1.3) * 0.06;

    // Bathroom showerer
    showerer.leftArm.rotation.x = -1.15 + Math.sin(elapsedSec * 3.1) * 0.35;
    showerer.rightArm.rotation.x = -1.15 + Math.cos(elapsedSec * 3.1) * 0.35;
    showerer.body.rotation.y = Math.sin(elapsedSec * 1.5) * 0.18;

    // Bathroom scale / mirror user
    scaleUser.body.position.y = Math.sin(elapsedSec * 2.0) * 0.02;
    scaleUser.rightArm.rotation.x = -0.5 + Math.sin(elapsedSec * 1.8) * 0.2;
    scaleUser.headGroup.rotation.y = Math.sin(elapsedSec * 1.2) * 0.25;

    // Locker room user
    walkAlongPath(lockerUser, lockerPath, elapsedSec, 0.95);
    const lockSwing = Math.sin(elapsedSec * 4.4);
    lockerUser.leftLeg.rotation.x = lockSwing * 0.38;
    lockerUser.rightLeg.rotation.x = -lockSwing * 0.38;
    lockerUser.leftArm.rotation.x = -lockSwing * 0.32;
    lockerUser.rightArm.rotation.x = lockSwing * 0.32;
  }

  function disposePeople() {
    const geos = new Set();
    const mats = new Set();
    peopleGroup.traverse((obj) => {
      if (obj.geometry) geos.add(obj.geometry);
      if (obj.material) mats.add(obj.material);
    });
    geos.forEach((g) => g.dispose());
    mats.forEach((m) => m.dispose());
  }

  return { peopleGroup, updatePeople, disposePeople };
}
