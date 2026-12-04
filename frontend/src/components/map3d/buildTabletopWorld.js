import * as THREE from "three";
import {
  createBlurredLibraryPanoramaTexture,
  createWoodPlankTexture,
} from "./createProceduralTextures";

export function buildTabletopWorld() {
  const worldGroup = new THREE.Group();
  const textures = [];

  const deskTex = createWoodPlankTexture("#e5cea9", "#cbb086", 5, 5);
  const panoTex = createBlurredLibraryPanoramaTexture();
  textures.push(deskTex, panoTex);

  const deskMat = new THREE.MeshStandardMaterial({
    map: deskTex,
    roughness: 0.74,
    metalness: 0.02,
  });
  const deskTrimMat = new THREE.MeshStandardMaterial({
    color: 0xcab087,
    roughness: 0.78,
  });
  const deskPadMat = new THREE.MeshStandardMaterial({
    color: 0xeae4d7,
    roughness: 0.9,
  });
  const creamMat = new THREE.MeshStandardMaterial({ color: 0xf8f5ee, roughness: 0.65 });
  const warmStoneMat = new THREE.MeshStandardMaterial({ color: 0xd9d2c5, roughness: 0.6 });
  const mutedBlueMat = new THREE.MeshStandardMaterial({ color: 0x94a8bd, roughness: 0.7 });
  const mutedSageMat = new THREE.MeshStandardMaterial({ color: 0xa4b8a6, roughness: 0.7 });
  const mutedClayMat = new THREE.MeshStandardMaterial({ color: 0xc9a594, roughness: 0.7 });
  const mutedAmberMat = new THREE.MeshStandardMaterial({ color: 0xd9c28a, roughness: 0.68 });
  const graphiteMat = new THREE.MeshStandardMaterial({ color: 0x4b5563, roughness: 0.55 });

  function addMesh(geo, mat, pos, rot = [0, 0, 0], cast = true, receive = true) {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(...pos);
    mesh.rotation.set(...rot);
    mesh.castShadow = cast;
    mesh.receiveShadow = receive;
    worldGroup.add(mesh);
    return mesh;
  }

  // 1. Light-Oak Library Study Desk supporting the gym plinth (y = -0.405)
  addMesh(
    new THREE.BoxGeometry(74, 1.4, 62),
    deskMat,
    [0, -1.105, -0.5],
    [0, 0, 0],
    false,
    true
  );
  addMesh(
    new THREE.BoxGeometry(74.4, 0.25, 62.4),
    deskTrimMat,
    [0, -1.68, -0.5],
    [0, 0, 0],
    false,
    false
  );

  // Subtle neutral studio desk mat directly beneath the miniature gym
  addMesh(
    new THREE.BoxGeometry(27.5, 0.02, 34.0),
    deskPadMat,
    [0, -0.402, -0.5],
    [0, 0, 0],
    false,
    true
  );

  // 2. South-West: Open Ruled Notebook & Pencil
  const nbGroup = new THREE.Group();
  nbGroup.position.set(-18.8, -0.4, 10.6);
  nbGroup.rotation.y = 0.22;
  const nbCover = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.16, 8.8), mutedBlueMat);
  nbCover.position.y = 0.08;
  nbCover.castShadow = true;
  nbCover.receiveShadow = true;
  nbGroup.add(nbCover);
  const pageL = new THREE.Mesh(new THREE.BoxGeometry(3.15, 0.24, 8.3), creamMat);
  pageL.position.set(-1.64, 0.22, 0);
  pageL.castShadow = true;
  nbGroup.add(pageL);
  const pageR = new THREE.Mesh(new THREE.BoxGeometry(3.15, 0.24, 8.3), creamMat);
  pageR.position.set(1.64, 0.22, 0);
  pageR.castShadow = true;
  nbGroup.add(pageR);
  // Subtle ruled lines on right page
  for (let i = -3; i <= 3; i += 1) {
    const line = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.02, 0.05), warmStoneMat);
    line.position.set(1.64, 0.35, i * 0.95);
    nbGroup.add(line);
  }
  // Wooden pencil resting across notebook
  const pencil = new THREE.Mesh(
    new THREE.CylinderGeometry(0.16, 0.16, 6.2, 10),
    mutedAmberMat
  );
  pencil.position.set(0.8, 0.48, 0.6);
  pencil.rotation.set(Math.PI / 2, 0, -0.48);
  pencil.castShadow = true;
  nbGroup.add(pencil);
  const pencilTip = new THREE.Mesh(
    new THREE.ConeGeometry(0.16, 0.55, 10),
    graphiteMat
  );
  pencilTip.position.set(-0.68, 0.48, -2.35);
  pencilTip.rotation.set(-Math.PI / 2, 0, 0.48);
  nbGroup.add(pencilTip);
  worldGroup.add(nbGroup);

  // 3. West: Wooden Scale Ruler
  const rulerGroup = new THREE.Group();
  rulerGroup.position.set(-16.2, -0.32, -2.5);
  rulerGroup.rotation.y = -0.08;
  const rulerBody = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.16, 13.5), mutedAmberMat);
  rulerBody.castShadow = true;
  rulerBody.receiveShadow = true;
  rulerGroup.add(rulerBody);
  for (let i = -5; i <= 5; i += 1) {
    const tick = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.02, 0.07), graphiteMat);
    tick.position.set(0.55, 0.09, i * 1.1);
    rulerGroup.add(tick);
  }
  worldGroup.add(rulerGroup);

  // 4. North-West: Ceramic Pencil Cup & Sticky Notes
  const cupGroup = new THREE.Group();
  cupGroup.position.set(-17.8, -0.4, -14.8);
  const cupBody = new THREE.Mesh(
    new THREE.CylinderGeometry(1.25, 1.05, 3.1, 20),
    warmStoneMat
  );
  cupBody.position.y = 1.55;
  cupBody.castShadow = true;
  cupGroup.add(cupBody);
  const penDefs = [
    { x: -0.3, z: 0.2, rz: 0.18, rx: 0.08, mat: mutedBlueMat },
    { x: 0.35, z: -0.15, rz: -0.22, rx: -0.1, mat: mutedClayMat },
    { x: 0.05, z: 0.35, rz: 0.06, rx: 0.2, mat: mutedSageMat },
    { x: -0.2, z: -0.3, rz: -0.12, rx: -0.18, mat: mutedAmberMat },
  ];
  penDefs.forEach((p) => {
    const pen = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 4.4, 10), p.mat);
    pen.position.set(p.x, 2.75, p.z);
    pen.rotation.set(p.rx, 0, p.rz);
    pen.castShadow = true;
    cupGroup.add(pen);
  });
  worldGroup.add(cupGroup);

  // Sticky note pad next to cup
  addMesh(
    new THREE.BoxGeometry(3.4, 0.45, 3.4),
    mutedAmberMat,
    [-14.2, -0.18, -17.2],
    [0, 0.18, 0]
  );

  // 5. North-East: Warm Architect Desk Lamp
  const lampGroup = new THREE.Group();
  lampGroup.position.set(17.8, -0.4, -13.5);
  lampGroup.rotation.y = -0.65;
  const lampBase = new THREE.Mesh(
    new THREE.CylinderGeometry(2.2, 2.4, 0.45, 24),
    warmStoneMat
  );
  lampBase.position.y = 0.22;
  lampBase.castShadow = true;
  lampGroup.add(lampBase);
  const lowerArm = new THREE.Mesh(new THREE.BoxGeometry(0.34, 6.8, 0.34), graphiteMat);
  lowerArm.position.set(0, 3.5, -0.35);
  lowerArm.rotation.x = -0.18;
  lowerArm.castShadow = true;
  lampGroup.add(lowerArm);
  const upperArm = new THREE.Mesh(new THREE.BoxGeometry(0.3, 5.4, 0.3), graphiteMat);
  upperArm.position.set(0, 7.6, 1.35);
  upperArm.rotation.x = 0.72;
  upperArm.castShadow = true;
  lampGroup.add(upperArm);
  const lampShade = new THREE.Mesh(
    new THREE.ConeGeometry(1.75, 2.1, 20),
    creamMat
  );
  lampShade.position.set(0, 8.6, 3.35);
  lampShade.rotation.x = 0.42;
  lampShade.castShadow = true;
  lampGroup.add(lampShade);
  worldGroup.add(lampGroup);

  // 6. South-East: Stack of Muted Library Books & Coffee Mug
  const booksGroup = new THREE.Group();
  booksGroup.position.set(17.8, -0.4, 8.5);
  booksGroup.rotation.y = -0.28;
  const book1 = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.9, 7.6), mutedSageMat);
  book1.position.y = 0.45;
  book1.castShadow = true;
  booksGroup.add(book1);
  const book2 = new THREE.Mesh(new THREE.BoxGeometry(5.1, 0.8, 7.0), mutedClayMat);
  book2.position.set(0.15, 1.3, -0.1);
  book2.rotation.y = 0.12;
  book2.castShadow = true;
  booksGroup.add(book2);
  const book3 = new THREE.Mesh(new THREE.BoxGeometry(4.5, 0.72, 6.2), mutedBlueMat);
  book3.position.set(-0.1, 2.06, 0.15);
  book3.rotation.y = -0.09;
  book3.castShadow = true;
  booksGroup.add(book3);
  worldGroup.add(booksGroup);

  // Ceramic Coffee Mug on coaster
  const mugGroup = new THREE.Group();
  mugGroup.position.set(16.4, -0.4, 16.0);
  const coaster = new THREE.Mesh(
    new THREE.CylinderGeometry(1.75, 1.75, 0.14, 22),
    warmStoneMat
  );
  coaster.position.y = 0.07;
  mugGroup.add(coaster);
  const mugBody = new THREE.Mesh(
    new THREE.CylinderGeometry(1.2, 1.05, 2.3, 22),
    creamMat
  );
  mugBody.position.y = 1.25;
  mugBody.castShadow = true;
  mugGroup.add(mugBody);
  const coffeeSurface = new THREE.Mesh(
    new THREE.CylinderGeometry(1.06, 1.06, 0.06, 20),
    new THREE.MeshStandardMaterial({ color: 0x6f4e37, roughness: 0.3 })
  );
  coffeeSurface.position.y = 2.25;
  mugGroup.add(coffeeSurface);
  const mugHandle = new THREE.Mesh(
    new THREE.TorusGeometry(0.62, 0.16, 10, 18, Math.PI),
    creamMat
  );
  mugHandle.position.set(1.18, 1.25, 0);
  mugHandle.rotation.z = -Math.PI / 2;
  mugGroup.add(mugHandle);
  worldGroup.add(mugGroup);

  // 7. Extra Desk Study Supplies (Calculator, Eraser, Stapler, Glasses, Succulent)
  // 7a. Retro Pocket Calculator (West-South)
  const calcGroup = new THREE.Group();
  calcGroup.position.set(-16.2, -0.4, 4.2);
  calcGroup.rotation.y = 0.28;
  const calcBody = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.34, 4.1), warmStoneMat);
  calcBody.position.y = 0.17;
  calcBody.castShadow = true;
  calcGroup.add(calcBody);
  const calcLcd = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.05, 0.9), mutedSageMat);
  calcLcd.position.set(0, 0.35, -1.25);
  calcGroup.add(calcLcd);
  for (let r = 0; r < 4; r += 1) {
    for (let c = 0; c < 4; c += 1) {
      const btn = new THREE.Mesh(
        new THREE.BoxGeometry(0.36, 0.08, 0.36),
        r === 3 && c === 3 ? mutedClayMat : graphiteMat
      );
      btn.position.set(-0.75 + c * 0.5, 0.36, -0.25 + r * 0.52);
      calcGroup.add(btn);
    }
  }
  worldGroup.add(calcGroup);

  // 7b. Two-Tone Eraser (South-West)
  const eraserGroup = new THREE.Group();
  eraserGroup.position.set(-15.0, -0.4, 16.0);
  eraserGroup.rotation.y = -0.42;
  const eraserPink = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.42, 1.3), mutedClayMat);
  eraserPink.position.set(0, 0.21, -0.45);
  eraserPink.castShadow = true;
  eraserGroup.add(eraserPink);
  const eraserBlue = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.42, 0.8), mutedBlueMat);
  eraserBlue.position.set(0, 0.21, 0.6);
  eraserBlue.castShadow = true;
  eraserGroup.add(eraserBlue);
  worldGroup.add(eraserGroup);

  // 7c. Desk Stapler (East)
  const staplerGroup = new THREE.Group();
  staplerGroup.position.set(16.0, -0.4, -4.4);
  staplerGroup.rotation.y = -0.35;
  const staplerBase = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.24, 4.2), graphiteMat);
  staplerBase.position.y = 0.12;
  staplerBase.castShadow = true;
  staplerGroup.add(staplerBase);
  const staplerTop = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.48, 3.8), mutedBlueMat);
  staplerTop.position.set(0, 0.58, 0.05);
  staplerTop.rotation.x = 0.12;
  staplerTop.castShadow = true;
  staplerGroup.add(staplerTop);
  worldGroup.add(staplerGroup);

  // 7d. Reading Glasses (East-Center)
  const glassesGroup = new THREE.Group();
  glassesGroup.position.set(16.4, -0.4, 2.0);
  glassesGroup.rotation.y = 0.48;
  [-0.95, 0.95].forEach((gx) => {
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.66, 0.08, 8, 20), graphiteMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.set(gx, 0.12, 0);
    glassesGroup.add(rim);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.12, 2.8), graphiteMat);
    arm.position.set(gx * 1.45, 0.12, 1.4);
    glassesGroup.add(arm);
  });
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.08, 0.1), graphiteMat);
  bridge.position.set(0, 0.12, 0);
  glassesGroup.add(bridge);
  worldGroup.add(glassesGroup);

  // 7e. Small Potted Succulent (North-West)
  const succGroup = new THREE.Group();
  succGroup.position.set(-14.6, -0.4, -10.8);
  const succPot = new THREE.Mesh(
    new THREE.CylinderGeometry(1.05, 0.85, 1.4, 16),
    mutedClayMat
  );
  succPot.position.y = 0.7;
  succPot.castShadow = true;
  succGroup.add(succPot);
  for (let i = 0; i < 6; i += 1) {
    const ang = (i / 6) * Math.PI * 2;
    const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1.15, 8), mutedSageMat);
    leaf.position.set(Math.cos(ang) * 0.42, 1.65, Math.sin(ang) * 0.42);
    leaf.rotation.set(Math.sin(ang) * 0.45, 0, -Math.cos(ang) * 0.45);
    leaf.castShadow = true;
    succGroup.add(leaf);
  }
  worldGroup.add(succGroup);

  // 7. Softly Blurred 360° Outer Library Room Cylinder
  const libraryWallGeo = new THREE.CylinderGeometry(62, 62, 46, 40, 1, true);
  const libraryWallMat = new THREE.MeshBasicMaterial({
    map: panoTex,
    side: THREE.BackSide,
  });
  const libraryWall = new THREE.Mesh(libraryWallGeo, libraryWallMat);
  libraryWall.position.set(0, 16, 0);
  worldGroup.add(libraryWall);

  const ceilingGeo = new THREE.CircleGeometry(62, 32);
  const ceilingMat = new THREE.MeshBasicMaterial({
    color: 0xf5f0e4,
    side: THREE.DoubleSide,
  });
  const ceiling = new THREE.Mesh(ceilingGeo, ceilingMat);
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.y = 39;
  worldGroup.add(ceiling);

  // 8. Two Stylized Library Patrons Strolling Past the Outer Desk
  function createLibraryPatron({ coatHex, pantsHex, hairHex, bookMat }) {
    const root = new THREE.Group();
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xf2c9ac, roughness: 0.7 });
    const coatMat = new THREE.MeshStandardMaterial({ color: coatHex, roughness: 0.72 });
    const pantsMat = new THREE.MeshStandardMaterial({ color: pantsHex, roughness: 0.75 });
    const hairMat = new THREE.MeshStandardMaterial({ color: hairHex, roughness: 0.75 });

    const bodyPivot = new THREE.Group();
    root.add(bodyPivot);

    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.78, 0.34), coatMat);
    torso.position.y = 1.25;
    bodyPivot.add(torso);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 14, 14), skinMat);
    head.position.y = 1.86;
    bodyPivot.add(head);

    const hair = new THREE.Mesh(
      new THREE.SphereGeometry(0.252, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.56),
      hairMat
    );
    hair.position.y = 1.89;
    bodyPivot.add(hair);

    function makeArm(side) {
      const pivot = new THREE.Group();
      pivot.position.set(side * 0.4, 1.54, 0);
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.08, 0.64, 10), coatMat);
      arm.position.y = -0.3;
      pivot.add(arm);
      bodyPivot.add(pivot);
      return pivot;
    }
    const leftArm = makeArm(-1);
    const rightArm = makeArm(1);

    // Muted library book carried under left arm
    const carriedBook = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.42, 0.32), bookMat);
    carriedBook.position.set(-0.08, -0.45, 0.14);
    leftArm.add(carriedBook);

    function makeLeg(side) {
      const pivot = new THREE.Group();
      pivot.position.set(side * 0.16, 0.86, 0);
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.09, 0.84, 10), pantsMat);
      leg.position.y = -0.42;
      pivot.add(leg);
      root.add(pivot);
      return pivot;
    }
    const leftLeg = makeLeg(-1);
    const rightLeg = makeLeg(1);

    root.scale.setScalar(11.8);
    return { root, bodyPivot, leftArm, rightArm, leftLeg, rightLeg };
  }

  const patron1 = createLibraryPatron({
    coatHex: 0x9aa99b,
    pantsHex: 0x6b7280,
    hairHex: 0x5c4033,
    bookMat: mutedClayMat,
  });
  patron1.root.position.set(-64, -18.5, -39.5);
  worldGroup.add(patron1.root);

  const patron2 = createLibraryPatron({
    coatHex: 0xc2b29b,
    pantsHex: 0x57534e,
    hairHex: 0x2f241f,
    bookMat: mutedBlueMat,
  });
  patron2.root.position.set(44.5, -18.5, -62);
  worldGroup.add(patron2.root);

  function updateOccasionalMistWalk(
    patron,
    pA,
    pB,
    elapsedSec,
    walkDur,
    waitDur,
    offsetSec,
    stridePhase
  ) {
    const cycle = walkDur + waitDur;
    const tInCycle = (elapsedSec + offsetSec) % cycle;

    if (tInCycle > walkDur) {
      // Off-stage hidden inside outer mist until next stroll
      patron.root.visible = false;
      return;
    }

    patron.root.visible = true;
    const progress = tInCycle / walkDur;
    const tripIndex = Math.floor((elapsedSec + offsetSec) / cycle);
    const reverse = tripIndex % 2 === 1;
    const startPt = reverse ? pB : pA;
    const endPt = reverse ? pA : pB;

    patron.root.position.x = startPt[0] + (endPt[0] - startPt[0]) * progress;
    patron.root.position.z = startPt[1] + (endPt[1] - startPt[1]) * progress;
    patron.root.rotation.y = Math.atan2(
      endPt[0] - startPt[0],
      endPt[1] - startPt[1]
    );

    const sway = Math.sin(elapsedSec * 3.1 + stridePhase);
    patron.leftLeg.rotation.x = sway * 0.42;
    patron.rightLeg.rotation.x = -sway * 0.42;
    patron.leftArm.rotation.x = -0.35;
    patron.rightArm.rotation.x = sway * 0.3;
    patron.bodyPivot.rotation.z = Math.cos(elapsedSec * 3.1 + stridePhase) * 0.035;
    patron.bodyPivot.position.y = Math.abs(sway) * 0.03;
  }

  function updateWorld(elapsedSec) {
    // Patron 1 walks occasionally from mist across back of desk, then disappears into mist
    updateOccasionalMistWalk(
      patron1,
      [-64, -39.5],
      [64, -39.5],
      elapsedSec,
      12,
      14,
      3,
      0
    );

    // Patron 2 walks occasionally from mist past right side of desk, then back into mist
    updateOccasionalMistWalk(
      patron2,
      [44.5, -62],
      [44.5, 62],
      elapsedSec,
      13,
      17,
      14,
      1.4
    );
  }

  function disposeWorld() {
    textures.forEach((t) => t.dispose());
    const geos = new Set();
    const mats = new Set();
    worldGroup.traverse((obj) => {
      if (obj.geometry) geos.add(obj.geometry);
      if (obj.material) {
        if (Array.isArray(obj.material)) obj.material.forEach((m) => mats.add(m));
        else mats.add(obj.material);
      }
    });
    geos.forEach((g) => g.dispose());
    mats.forEach((m) => m.dispose());
  }

  return { worldGroup, updateWorld, disposeWorld };
}
