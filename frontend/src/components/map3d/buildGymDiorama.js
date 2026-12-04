import * as THREE from "three";
import { MAP3D_ROOMS } from "../../constants/map3dRooms";
import { buildAnimatedPeople } from "./buildAnimatedPeople";
import {
  createCarpetTexture,
  createGymRubberTexture,
  createTileGridTexture,
  createWallPlasterTexture,
  createWoodPlankTexture,
} from "./createProceduralTextures";

const PALETTE = {
  plinth: 0xe6e1d6,
  wallWhite: 0xfbfaf7,
  wallTrim: 0x111111,
  floorWood: 0xe8dac6,
  floorTile: 0xf3f0e8,
  floorBath: 0xe8f4fa,
  floorGym: 0x4b5563,
  glass: 0xcbe7ff,
  frostedGlass: 0xe0f2fe,
  bauhausRed: 0xd92b2b,
  bauhausBlue: 0x1d4ed8,
  bauhausYellow: 0xf5c400,
  bauhausGreen: 0x15803d,
  bauhausOrange: 0xea580c,
  bauhausBlack: 0x171717,
  steel: 0xcbd5e1,
  plantGreen: 0x16a34a,
  terracotta: 0xc26d4a,
};

function makeMat(color, options = {}) {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: options.roughness ?? 0.68,
    metalness: options.metalness ?? 0.06,
    ...options,
  });
}

function addBox(parent, size, pos, material, castShadow = true, receiveShadow = true) {
  const geo = new THREE.BoxGeometry(size[0], size[1], size[2]);
  const mesh = new THREE.Mesh(geo, material);
  mesh.position.set(pos[0], pos[1], pos[2]);
  mesh.castShadow = castShadow;
  mesh.receiveShadow = receiveShadow;
  parent.add(mesh);
  return mesh;
}

function addCylinder(
  parent,
  radiusTop,
  radiusBottom,
  height,
  pos,
  material,
  radialSegments = 18
) {
  const geo = new THREE.CylinderGeometry(radiusTop, radiusBottom, height, radialSegments);
  const mesh = new THREE.Mesh(geo, material);
  mesh.position.set(pos[0], pos[1], pos[2]);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function addWallArt(parent, cx, wallZ, accentHex, facing = "south") {
  const dir = facing === "south" ? 1 : -1;
  const blackMat = makeMat(PALETTE.bauhausBlack, { roughness: 0.4 });
  const whiteMat = makeMat(0xffffff, { roughness: 0.5 });
  const accentMat = makeMat(accentHex, { roughness: 0.45 });
  const yellowMat = makeMat(PALETTE.bauhausYellow, { roughness: 0.45 });
  const blueMat = makeMat(PALETTE.bauhausBlue, { roughness: 0.45 });

  addBox(parent, [2.1, 1.15, 0.05], [cx, 1.62, wallZ + dir * 0.04], blackMat);
  addBox(parent, [1.92, 0.98, 0.05], [cx, 1.62, wallZ + dir * 0.065], whiteMat);
  addBox(parent, [0.52, 0.52, 0.04], [cx - 0.5, 1.65, wallZ + dir * 0.085], accentMat);
  addBox(parent, [0.4, 0.28, 0.04], [cx + 0.5, 1.46, wallZ + dir * 0.085], blueMat);

  const circle = addCylinder(
    parent,
    0.24,
    0.24,
    0.04,
    [cx + 0.04, 1.68, wallZ + dir * 0.085],
    yellowMat,
    22
  );
  circle.rotation.x = Math.PI / 2;
}

function buildLibraryFurniture(group, textures) {
  const shelfMat = makeMat(0xffffff, { roughness: 0.5 });
  const blackMat = makeMat(PALETTE.bauhausBlack, { roughness: 0.4 });
  const woodMat = makeMat(0xd4b483, { roughness: 0.6 });
  const blueMat = makeMat(PALETTE.bauhausBlue, { roughness: 0.48 });
  const redMat = makeMat(PALETTE.bauhausRed, { roughness: 0.48 });
  const yellowMat = makeMat(PALETTE.bauhausYellow, { roughness: 0.48 });
  const bookMats = [
    redMat,
    blueMat,
    yellowMat,
    makeMat(PALETTE.bauhausGreen),
    blackMat,
  ];

  // Cozy Bauhaus Woven Carpet under study & computer zone
  const carpetTex = createCarpetTexture();
  textures.push(carpetTex);
  addBox(
    group,
    [7.4, 0.025, 3.2],
    [1.7, 0.052, -12.0],
    makeMat(0xffffff, { map: carpetTex, roughness: 0.92 }),
    false,
    true
  );

  // Row of tall bookshelves along North wall (Z = -14.4)
  [-1.2, 1.1, 3.4, 6.2, 8.6].forEach((bx, idx) => {
    const shelf = new THREE.Group();
    shelf.position.set(bx, 0.04, -14.42);
    addBox(shelf, [1.85, 2.05, 0.46], [0, 1.02, 0], shelfMat);
    [0.45, 1.0, 1.55].forEach((sy, r) => {
      addBox(shelf, [1.72, 0.05, 0.48], [0, sy, 0.02], blackMat);
      for (let i = 0; i < 6; i += 1) {
        const bMat = bookMats[(i + r + idx) % bookMats.length];
        addBox(shelf, [0.2, 0.38, 0.34], [-0.62 + i * 0.245, sy + 0.21, 0.04], bMat);
      }
    });
    group.add(shelf);
  });

  // Computer Desk Setup on West side (dual monitors + PC tower + swivel chair)
  addBox(group, [2.4, 0.08, 1.05], [-0.4, 0.78, -12.1], woodMat);
  [
    [-1.05, -0.4],
    [1.05, -0.4],
    [-1.05, 0.4],
    [1.05, 0.4],
  ].forEach(([lx, lz]) => {
    addBox(group, [0.07, 0.74, 0.07], [-0.4 + lx, 0.37, -12.1 + lz], blackMat);
  });
  // Dual monitors
  [-0.82, -0.02].forEach((mx) => {
    addBox(group, [0.68, 0.42, 0.04], [mx, 1.12, -12.36], blackMat);
    addBox(
      group,
      [0.6, 0.34, 0.05],
      [mx, 1.12, -12.34],
      makeMat(0xdbeafe, { emissive: 0x93c5fd, emissiveIntensity: 0.25 })
    );
    addBox(group, [0.08, 0.14, 0.06], [mx, 0.88, -12.36], blackMat);
  });
  // Keyboard, mouse & PC tower
  addBox(group, [0.52, 0.025, 0.18], [-0.45, 0.83, -11.9], makeMat(0xe2e8f0));
  addBox(group, [0.34, 0.56, 0.56], [0.55, 0.32, -12.15], blackMat);
  addBox(group, [0.05, 0.38, 0.04], [0.55, 0.34, -11.86], blueMat);
  // Swivel chair
  addBox(group, [0.5, 0.08, 0.5], [-0.45, 0.46, -11.15], blackMat);
  addBox(group, [0.46, 0.44, 0.08], [-0.45, 0.7, -10.92], redMat);
  addCylinder(group, 0.05, 0.05, 0.42, [-0.45, 0.23, -11.15], blackMat, 12);

  // Reading study table & chairs in center (clear of doorway X: 5.8..8.2, Z: -10)
  addBox(group, [2.6, 0.08, 1.15], [4.0, 0.78, -12.1], woodMat);
  [
    [-1.1, -0.45],
    [1.1, -0.45],
    [-1.1, 0.45],
    [1.1, 0.45],
  ].forEach(([lx, lz]) => {
    addBox(group, [0.08, 0.74, 0.08], [4.0 + lx, 0.37, -12.1 + lz], blackMat);
  });
  addCylinder(group, 0.09, 0.14, 0.06, [4.85, 0.85, -12.1], blackMat, 14);
  addBox(group, [0.05, 0.36, 0.05], [4.85, 1.04, -12.1], blackMat);
  addCylinder(group, 0.11, 0.22, 0.18, [4.75, 1.24, -12.1], yellowMat, 16);
  addBox(group, [0.48, 0.05, 0.34], [3.5, 0.85, -12.1], makeMat(0xffffff));

  // Chair where reader sits
  addBox(group, [0.54, 0.08, 0.54], [4.0, 0.46, -13.15], blueMat);
  addBox(group, [0.52, 0.46, 0.08], [4.0, 0.72, -13.38], blueMat);
  addCylinder(group, 0.05, 0.05, 0.42, [4.0, 0.23, -13.15], blackMat, 12);

  // Cozy 2-Seater Sofa + Plushie Teddy Bear on East side
  addBox(group, [1.85, 0.4, 0.92], [9.4, 0.24, -12.4], yellowMat);
  addBox(group, [1.85, 0.5, 0.18], [9.4, 0.66, -12.78], yellowMat);
  addBox(group, [0.18, 0.34, 0.92], [8.52, 0.5, -12.4], yellowMat);
  addBox(group, [0.18, 0.34, 0.92], [10.28, 0.5, -12.4], yellowMat);
  // Throw pillow
  addBox(group, [0.38, 0.32, 0.14], [8.95, 0.6, -12.56], blueMat);

  // Cute Plushie Teddy Bear sitting on sofa
  const plushMat = makeMat(0xb45309, { roughness: 0.85 });
  const plushBellyMat = makeMat(0xfde68a, { roughness: 0.85 });
  const bear = new THREE.Group();
  bear.position.set(9.75, 0.45, -12.35);
  bear.rotation.y = -0.35;
  const bearBody = new THREE.Mesh(new THREE.SphereGeometry(0.2, 14, 14), plushMat);
  bearBody.position.y = 0.16;
  bear.add(bearBody);
  const bearBelly = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 12), plushBellyMat);
  bearBelly.position.set(0, 0.15, 0.1);
  bear.add(bearBelly);
  const bearHead = new THREE.Mesh(new THREE.SphereGeometry(0.16, 14, 14), plushMat);
  bearHead.position.y = 0.42;
  bear.add(bearHead);
  [-1, 1].forEach((s) => {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 10), plushMat);
    ear.position.set(s * 0.13, 0.55, 0);
    bear.add(ear);
    const arm = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 10), plushMat);
    arm.position.set(s * 0.2, 0.22, 0.08);
    bear.add(arm);
    const leg = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 10), plushMat);
    leg.position.set(s * 0.11, 0.06, 0.16);
    bear.add(leg);
  });
  const snout = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 10), plushBellyMat);
  snout.position.set(0, 0.4, 0.14);
  bear.add(snout);
  group.add(bear);

  addCylinder(group, 0.24, 0.18, 0.42, [10.0, 0.25, -11.05], makeMat(PALETTE.terracotta), 14);
  addCylinder(group, 0.05, 0.32, 0.55, [10.0, 0.72, -11.05], makeMat(PALETTE.plantGreen), 8);
}

function buildKitchenFurniture(group) {
  const cabinetMat = makeMat(0xffffff, { roughness: 0.4 });
  const counterTopMat = makeMat(0xe5e7eb, { roughness: 0.25 });
  const greenMat = makeMat(PALETTE.bauhausGreen, { roughness: 0.45 });
  const yellowMat = makeMat(PALETTE.bauhausYellow, { roughness: 0.45 });
  const redMat = makeMat(PALETTE.bauhausRed, { roughness: 0.45 });
  const blackMat = makeMat(PALETTE.bauhausBlack, { roughness: 0.4 });
  const steelMat = makeMat(PALETTE.steel, { roughness: 0.25, metalness: 0.55 });

  // Long counter along North wall (Z = -9.35)
  addBox(group, [7.6, 0.88, 0.88], [-6.2, 0.48, -9.35], cabinetMat);
  addBox(group, [7.7, 0.08, 0.94], [-6.2, 0.95, -9.35], counterTopMat);
  // Stove & sink
  addBox(group, [1.05, 0.05, 0.66], [-8.4, 1.01, -9.35], blackMat);
  addBox(group, [0.95, 0.05, 0.6], [-5.2, 1.01, -9.35], steelMat);
  // Overhead wall cabinets
  addBox(group, [4.6, 0.68, 0.44], [-6.2, 2.08, -9.55], greenMat);

  // Double-door Fridge at North-East corner
  addBox(group, [1.35, 2.1, 0.95], [1.65, 1.09, -9.25], steelMat);
  addBox(group, [0.04, 1.95, 0.04], [1.65, 1.09, -8.76], blackMat);

  // Large central prep island (cook stands behind at [-4.0, -7.6])
  addBox(group, [3.6, 0.84, 1.15], [-3.8, 0.46, -6.5], greenMat);
  addBox(group, [3.8, 0.09, 1.3], [-3.8, 0.92, -6.5], cabinetMat);
  // Fruit bowls on island
  addCylinder(group, 0.26, 0.16, 0.14, [-4.4, 1.04, -6.5], yellowMat, 16);
  addCylinder(group, 0.1, 0.1, 0.16, [-4.38, 1.14, -6.5], redMat, 12);
  addCylinder(group, 0.22, 0.14, 0.12, [-2.9, 1.03, -6.5], makeMat(0xffffff), 16);

  // 3 bar stools on south side of island (clear of doorway X: -7.8..-5.2)
  [-4.9, -3.8, -2.7].forEach((sx, idx) => {
    addCylinder(group, 0.06, 0.06, 0.62, [sx, 0.35, -5.45], blackMat, 12);
    addCylinder(
      group,
      0.24,
      0.24,
      0.08,
      [sx, 0.68, -5.45],
      idx === 1 ? yellowMat : redMat,
      18
    );
  });

  // Pantry shelf cabinet on West wall (X = -10.35, Z = -6.5)
  addBox(group, [0.68, 2.05, 2.2], [-10.35, 1.06, -6.5], cabinetMat);
  [0.6, 1.15, 1.7].forEach((sy, rIdx) => {
    addBox(group, [0.7, 0.05, 2.1], [-10.35, sy, -6.5], blackMat);
    addCylinder(
      group,
      0.13,
      0.13,
      0.26,
      [-10.32, sy + 0.16, -7.0 + rIdx * 0.4],
      rIdx % 2 === 0 ? yellowMat : greenMat,
      12
    );
    addBox(group, [0.28, 0.24, 0.36], [-10.32, sy + 0.15, -6.1], redMat);
  });

  // Counter appliances: Microwave, Coffee Machine, Protein Blender
  addBox(group, [0.78, 0.46, 0.52], [-9.6, 1.22, -9.35], blackMat);
  addBox(group, [0.46, 0.32, 0.03], [-9.66, 1.22, -9.08], makeMat(PALETTE.glass));
  // Espresso coffee machine
  addBox(group, [0.42, 0.48, 0.44], [-6.8, 1.24, -9.35], redMat);
  addBox(group, [0.24, 0.16, 0.2], [-6.8, 1.18, -9.1], steelMat);
  // Protein blender
  addBox(group, [0.24, 0.18, 0.24], [-3.4, 1.08, -9.35], blackMat);
  addCylinder(
    group,
    0.13,
    0.1,
    0.34,
    [-3.4, 1.34, -9.35],
    makeMat(0xdcfce7, { transparent: true, opacity: 0.72 }),
    14
  );

  // Cutting board & fresh veggies on prep island
  addBox(group, [0.65, 0.04, 0.46], [-3.5, 0.99, -6.4], makeMat(0xd4b483));
  addBox(group, [0.16, 0.08, 0.16], [-3.55, 1.04, -6.4], makeMat(PALETTE.plantGreen));
  addBox(group, [0.14, 0.08, 0.14], [-3.32, 1.04, -6.36], redMat);

  // Dining table & chairs on East side + plates & cups
  addBox(group, [1.6, 0.08, 1.1], [1.0, 0.78, -6.2], makeMat(0xd4b483));
  addCylinder(group, 0.08, 0.14, 0.72, [1.0, 0.4, -6.2], blackMat, 14);
  addCylinder(group, 0.22, 0.18, 0.04, [1.0, 0.84, -6.5], cabinetMat, 16);
  addCylinder(group, 0.22, 0.18, 0.04, [1.0, 0.84, -5.9], cabinetMat, 16);
  addCylinder(group, 0.07, 0.06, 0.14, [1.35, 0.89, -6.45], makeMat(PALETTE.glass), 12);
  addBox(group, [0.46, 0.45, 0.46], [1.0, 0.26, -7.15], yellowMat);
  addBox(group, [0.46, 0.45, 0.46], [1.0, 0.26, -5.25], yellowMat);

  addWallArt(group, -1.6, -9.82, PALETTE.bauhausGreen, "south");
}

function buildGymEquipment(group, textures) {
  const gymTex = createGymRubberTexture(4, 7);
  textures.push(gymTex);
  const matDark = makeMat(0xffffff, { map: gymTex, roughness: 0.88 });
  const redMat = makeMat(PALETTE.bauhausRed, { roughness: 0.42 });
  const blueMat = makeMat(PALETTE.bauhausBlue, { roughness: 0.45 });
  const yellowMat = makeMat(PALETTE.bauhausYellow, { roughness: 0.45 });
  const blackMat = makeMat(PALETTE.bauhausBlack, { roughness: 0.35, metalness: 0.25 });
  const steelMat = makeMat(PALETTE.steel, { roughness: 0.28, metalness: 0.72 });
  const hexLedMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xffffff,
    emissiveIntensity: 0.85,
    roughness: 0.2,
  });

  // Rubber workout mats (strictly inside Gym bounds at y = 0.045, zero Z-fighting)
  addBox(group, [7.2, 0.025, 15.6], [7.0, 0.05, -1.5], matDark, false, true);
  addBox(group, [8.8, 0.025, 4.2], [-4.2, 0.05, -1.5], matDark, false, true);

  // Suspended Hexagon LED Ceiling Light Grid (inspired by Image 2)
  const hexGroup = new THREE.Group();
  hexGroup.position.set(7.0, 2.88, -1.5);
  const hexPositions = [
    [-1.4, -4.2],
    [0.9, -4.2],
    [-0.25, -2.2],
    [2.05, -2.2],
    [-1.4, -0.2],
    [0.9, -0.2],
    [-0.25, 1.8],
    [2.05, 1.8],
  ];
  hexPositions.forEach(([hx, hz]) => {
    const ringGeo = new THREE.TorusGeometry(1.18, 0.045, 6, 6);
    const ring = new THREE.Mesh(ringGeo, hexLedMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(hx, 0, hz);
    hexGroup.add(ring);
  });
  group.add(hexGroup);

  // 1. Power Squat Rack + Barbell (North-West of right wing, squatter at [5.4, -7.2])
  const rx = 5.4;
  const rz = -8.1;
  [
    [-0.68, -0.45],
    [0.68, -0.45],
    [-0.68, 0.45],
    [0.68, 0.45],
  ].forEach(([px, pz]) => {
    addBox(group, [0.12, 2.1, 0.12], [rx + px, 1.09, rz + pz], redMat);
  });
  addBox(group, [1.48, 0.1, 0.1], [rx, 2.12, rz - 0.45], blackMat);
  addBox(group, [1.48, 0.1, 0.1], [rx, 2.12, rz + 0.45], blackMat);
  addBox(group, [0.1, 0.1, 1.0], [rx - 0.68, 2.12, rz], blackMat);
  addBox(group, [0.1, 0.1, 1.0], [rx + 0.68, 2.12, rz], blackMat);
  const bar = addCylinder(group, 0.032, 0.032, 2.1, [rx, 1.32, rz + 0.45], steelMat, 12);
  bar.rotation.z = Math.PI / 2;
  [-0.88, 0.88].forEach((ox) => {
    const plate = addCylinder(group, 0.27, 0.27, 0.09, [rx + ox, 1.32, rz + 0.45], blackMat, 18);
    plate.rotation.z = Math.PI / 2;
  });

  // 2. Two Treadmills at North-East (runner at [9.2, -7.5])
  [9.2, 7.6].forEach((tx) => {
    addBox(group, [0.95, 0.14, 1.9], [tx, 0.12, -7.6], blackMat);
    addBox(group, [0.08, 1.05, 0.1], [tx - 0.38, 0.68, -8.35], blackMat);
    addBox(group, [0.08, 1.05, 0.1], [tx + 0.38, 0.68, -8.35], blackMat);
    addBox(group, [0.86, 0.36, 0.16], [tx, 1.24, -8.38], redMat);
  });

  // 3. Lat Pulldown / Cable Tower along East wall (cableUser at [9.1, -1.5])
  addBox(group, [0.95, 2.15, 1.05], [10.1, 1.12, -1.5], blackMat);
  addBox(group, [0.6, 1.5, 0.6], [10.05, 0.95, -1.5], steelMat);
  addBox(group, [1.25, 0.12, 0.12], [9.55, 2.14, -1.5], redMat);
  addBox(group, [0.85, 0.1, 0.44], [9.1, 0.48, -1.5], blackMat);
  addBox(group, [0.12, 0.42, 0.12], [9.1, 0.25, -1.5], steelMat);

  // 4. Flat Bench Press station at [9.2, +2.0]
  addBox(group, [0.48, 0.12, 1.5], [9.2, 0.48, 2.0], blackMat);
  addBox(group, [0.12, 0.38, 0.12], [9.2, 0.24, 1.45], steelMat);
  addBox(group, [0.12, 0.38, 0.12], [9.2, 0.24, 2.55], steelMat);
  addBox(group, [0.1, 1.15, 0.1], [8.55, 0.62, 1.5], redMat);
  addBox(group, [0.1, 1.15, 0.1], [9.85, 0.62, 1.5], redMat);
  const benchBar = addCylinder(group, 0.03, 0.03, 1.8, [9.2, 1.14, 1.5], steelMat, 12);
  benchBar.rotation.z = Math.PI / 2;

  // 5. Rowing Machine & Stationary Spin Bike at South-East corner
  addBox(group, [2.1, 0.16, 0.42], [7.2, 0.16, 4.7], blackMat);
  addCylinder(group, 0.28, 0.28, 0.22, [8.1, 0.38, 4.7], redMat, 18);
  addBox(group, [0.4, 0.1, 0.36], [6.9, 0.28, 4.7], blueMat);

  addBox(group, [0.58, 0.12, 1.1], [9.8, 0.12, 5.1], blackMat);
  addCylinder(group, 0.26, 0.26, 0.12, [9.8, 0.45, 5.45], yellowMat, 18);
  addBox(group, [0.12, 0.62, 0.12], [9.8, 0.52, 4.8], blackMat);
  addBox(group, [0.46, 0.08, 0.14], [9.8, 1.05, 5.45], blackMat);

  // 6. Mid Hall Equipment (X: -11..+3, Z: -4..+1 — clear of Kitchen door at -7.8..-5.2 & Bath door at -7.8..-5.2)
  // Dumbbell Rack along North Mid-Wall (X: -1.8..+1.8, Z: -3.4)
  addBox(group, [3.2, 0.82, 0.56], [0.0, 0.45, -3.45], blackMat);
  for (let i = 0; i < 6; i += 1) {
    addBox(group, [0.36, 0.16, 0.34], [-1.25 + i * 0.5, 0.94, -3.45], redMat);
  }
  // Pull-up / Dip Tower
  addBox(group, [1.2, 0.12, 1.1], [-2.5, 0.1, -2.9], blackMat);
  addBox(group, [0.12, 2.15, 0.12], [-3.0, 1.12, -3.2], yellowMat);
  addBox(group, [0.12, 2.15, 0.12], [-2.0, 1.12, -3.2], yellowMat);
  addBox(group, [1.3, 0.1, 0.1], [-2.5, 2.18, -3.2], blackMat);

  // Kettlebells & Plyo Boxes in Lower-Mid Bay (X: -2..3, Z: 1..7)
  addBox(group, [0.76, 0.54, 0.76], [2.1, 0.32, 5.4], yellowMat);
  addBox(group, [0.62, 0.4, 0.62], [1.1, 0.25, 5.4], blueMat);
  addCylinder(group, 0.16, 0.2, 0.28, [2.1, 0.18, 3.6], redMat, 14);
  addCylinder(group, 0.16, 0.2, 0.28, [1.6, 0.18, 3.6], blackMat, 14);

  // Stretching / Yoga Mat in West Mid Hall
  addBox(group, [1.8, 0.03, 0.9], [-9.4, 0.08, -1.5], blueMat, false, true);

  // 7. Cable Crossover Dual-Column Frame in West Mid Hall (clear of Kitchen door -7.8..-5.2)
  addBox(group, [0.42, 2.25, 0.42], [-10.35, 1.16, -3.45], blackMat);
  addBox(group, [0.42, 2.25, 0.42], [-8.35, 1.16, -3.45], blackMat);
  addBox(group, [2.42, 0.12, 0.2], [-9.35, 2.26, -3.45], redMat);

  // 8. Angled Leg Press Machine in Lower-Mid Bay (clear of gymWalker at x=0.4)
  addBox(group, [1.1, 0.14, 1.8], [-0.9, 0.11, 5.2], blackMat);
  const legSled = addBox(group, [0.88, 0.14, 1.2], [-0.9, 0.72, 4.9], redMat);
  legSled.rotation.x = 0.55;
  addBox(group, [0.54, 0.56, 0.16], [-0.9, 0.48, 5.85], blueMat);

  // 9. Incline Dumbbell Bench & Olympic Weight Plate Tree + Stability Balls
  addBox(group, [0.46, 0.12, 1.35], [7.2, 0.52, -4.6], blackMat);
  addBox(group, [0.12, 0.42, 0.12], [7.2, 0.24, -5.1], steelMat);
  addBox(group, [0.12, 0.42, 0.12], [7.2, 0.24, -4.1], steelMat);

  // Weight Plate Tree
  addBox(group, [0.7, 0.1, 0.7], [7.2, 0.09, 1.7], blackMat);
  addBox(group, [0.12, 1.25, 0.12], [7.2, 0.7, 1.7], blackMat);
  const treePlate1 = addCylinder(group, 0.28, 0.28, 0.08, [7.2, 0.55, 1.45], redMat, 16);
  treePlate1.rotation.x = Math.PI / 2;
  const treePlate2 = addCylinder(group, 0.24, 0.24, 0.08, [7.2, 0.95, 1.95], blueMat, 16);
  treePlate2.rotation.x = Math.PI / 2;

  // Two Stability / Yoga Balls
  const ball1 = new THREE.Mesh(
    new THREE.SphereGeometry(0.36, 18, 16),
    makeMat(PALETTE.bauhausBlue, { roughness: 0.35 })
  );
  ball1.position.set(6.9, 0.4, 3.1);
  ball1.castShadow = true;
  group.add(ball1);
  const ball2 = new THREE.Mesh(
    new THREE.SphereGeometry(0.3, 18, 16),
    makeMat(PALETTE.bauhausYellow, { roughness: 0.35 })
  );
  ball2.position.set(7.6, 0.34, 3.6);
  ball2.castShadow = true;
  group.add(ball2);

  // Wall Mirror on East Wall (X = 10.72)
  addBox(group, [0.05, 1.55, 5.4], [10.72, 1.48, -4.0], blackMat);
  addBox(
    group,
    [0.06, 1.38, 5.2],
    [10.7, 1.48, -4.0],
    makeMat(PALETTE.glass, { roughness: 0.1, metalness: 0.35 })
  );
}

function buildBathroomFurniture(group) {
  const ceramicMat = makeMat(0xffffff, { roughness: 0.25 });
  const blueMat = makeMat(0x0284c7, { roughness: 0.4 });
  const frostedMat = makeMat(PALETTE.frostedGlass, {
    roughness: 0.25,
    transparent: true,
    opacity: 0.65,
  });
  const blackMat = makeMat(PALETTE.bauhausBlack, { roughness: 0.4 });
  const steelMat = makeMat(PALETTE.steel, { roughness: 0.2, metalness: 0.7 });
  const woodMat = makeMat(0xd4b483, { roughness: 0.6 });

  // 2 Frosted-Glass Shower Cubicles along West wall (X = -10.8..-8.4)
  [2.35, 4.65].forEach((sz) => {
    addBox(group, [2.1, 0.08, 1.95], [-9.65, 0.06, sz], makeMat(0xcbd5e1), false, true);
    // Frosted glass partition walls
    addBox(group, [2.1, 2.05, 0.06], [-9.65, 1.08, sz + 0.96], frostedMat, false, false);
    addBox(group, [0.06, 2.05, 1.35], [-8.6, 1.08, sz - 0.25], frostedMat, false, false);
    // Chrome showerhead on west wall
    addBox(group, [0.35, 0.06, 0.06], [-10.55, 2.02, sz], steelMat);
    addCylinder(group, 0.15, 0.18, 0.05, [-10.35, 1.96, sz], steelMat, 14);
  });

  // Double-Sink Vanity & Mirror along East wall (X = -2.2..-2.85)
  addBox(group, [0.76, 0.85, 3.2], [-2.55, 0.46, 3.8], ceramicMat);
  addBox(group, [0.8, 0.08, 3.28], [-2.55, 0.9, 3.8], blueMat);
  [3.0, 4.6].forEach((vz) => {
    addBox(group, [0.5, 0.14, 0.62], [-2.55, 0.98, vz], ceramicMat);
    addBox(group, [0.1, 0.16, 0.06], [-2.32, 1.08, vz], steelMat);
  });
  addBox(group, [0.05, 1.15, 2.8], [-2.22, 1.68, 3.8], blackMat);
  addBox(
    group,
    [0.06, 1.02, 2.66],
    [-2.24, 1.68, 3.8],
    makeMat(PALETTE.glass, { roughness: 0.1, metalness: 0.35 })
  );

  // Digital body-composition scale (scaleUser stands at [-3.35, 2.55])
  addBox(group, [0.58, 0.06, 0.58], [-3.35, 0.06, 2.55], blackMat);
  addBox(group, [0.46, 0.07, 0.46], [-3.35, 0.07, 2.55], ceramicMat);

  // Bench + folded towels near South-East (clear of door X: -7.8..-5.2)
  addBox(group, [1.6, 0.09, 0.56], [-3.6, 0.48, 6.2], woodMat);
  addBox(group, [0.12, 0.42, 0.48], [-4.2, 0.24, 6.2], blackMat);
  addBox(group, [0.12, 0.42, 0.48], [-3.0, 0.24, 6.2], blackMat);
  addBox(group, [0.46, 0.16, 0.36], [-3.4, 0.6, 6.2], blueMat);

  // Glossy Wet Floor Puddles / Damp Spots outside showers & vanity
  const puddleMat = new THREE.MeshStandardMaterial({
    color: 0x7dd3fc,
    roughness: 0.05,
    metalness: 0.25,
    transparent: true,
    opacity: 0.46,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  [
    { x: -7.85, z: 2.3, rx: 0.62, rz: 0.48 },
    { x: -7.35, z: 2.6, rx: 0.38, rz: 0.32 },
    { x: -7.95, z: 4.55, rx: 0.56, rz: 0.52 },
    { x: -3.55, z: 4.15, rx: 0.48, rz: 0.68 },
  ].forEach((p) => {
    const puddle = new THREE.Mesh(
      new THREE.CylinderGeometry(1, 1, 0.012, 20),
      puddleMat
    );
    puddle.scale.set(p.rx, 1, p.rz);
    puddle.position.set(p.x, 0.044, p.z);
    puddle.receiveShadow = true;
    group.add(puddle);
  });

  // Wet Floor Warning Sign (Bauhaus Yellow A-frame)
  const signYellow = makeMat(PALETTE.bauhausYellow, { roughness: 0.45 });
  const signA = addBox(group, [0.34, 0.48, 0.04], [-7.5, 0.26, 5.75], signYellow);
  signA.rotation.x = -0.22;
  const signB = addBox(group, [0.34, 0.48, 0.04], [-7.5, 0.26, 5.93], signYellow);
  signB.rotation.x = 0.22;
}

function buildLockerFurniture(group) {
  const lockerBodyMat = makeMat(0xf8fafc, { roughness: 0.45 });
  const blackMat = makeMat(PALETTE.bauhausBlack, { roughness: 0.35 });
  const woodMat = makeMat(0xd4b483, { roughness: 0.65 });
  const doorColors = [
    makeMat(PALETTE.bauhausOrange, { roughness: 0.45 }),
    makeMat(PALETTE.bauhausYellow, { roughness: 0.45 }),
    makeMat(PALETTE.bauhausBlue, { roughness: 0.45 }),
    makeMat(0xffffff, { roughness: 0.45 }),
    makeMat(PALETTE.bauhausRed, { roughness: 0.45 }),
  ];

  // 1. Long West Wall Locker Bank (7 lockers along X = -10.35, Z: 8.1..13.1)
  for (let i = 0; i < 7; i += 1) {
    const lz = 8.15 + i * 0.78;
    addBox(group, [0.68, 2.0, 0.72], [-10.35, 1.04, lz], lockerBodyMat);
    addBox(group, [0.05, 1.84, 0.64], [-9.99, 1.04, lz], doorColors[i % doorColors.length]);
    addBox(group, [0.04, 0.24, 0.05], [-9.95, 1.08, lz + 0.18], blackMat);
  }

  // 2. Central Double-Sided Island Bank of Lockers (X = -6.2, Z: 9.1..12.3, 4 per side)
  // Keeps clear corridors on West (X = -8.9), East (X = -3.5), North doors, and East door!
  for (let i = 0; i < 4; i += 1) {
    const lz = 9.35 + i * 0.8;
    // West-facing row
    addBox(group, [0.62, 1.85, 0.74], [-6.52, 0.96, lz], lockerBodyMat);
    addBox(group, [0.05, 1.7, 0.66], [-6.84, 0.96, lz], doorColors[(i + 1) % doorColors.length]);
    addBox(group, [0.04, 0.22, 0.05], [-6.88, 1.0, lz + 0.16], blackMat);
    // East-facing row
    addBox(group, [0.62, 1.85, 0.74], [-5.88, 0.96, lz], lockerBodyMat);
    addBox(group, [0.05, 1.7, 0.66], [-5.56, 0.96, lz], doorColors[(i + 3) % doorColors.length]);
    addBox(group, [0.04, 0.22, 0.05], [-5.52, 1.0, lz - 0.16], blackMat);
  }

  // 3. Changing benches + gym duffel bags (clear of lockerPath & doorways)
  // Bench #1 in East-South area
  addBox(group, [2.1, 0.1, 0.62], [-1.0, 0.48, 12.6], woodMat);
  addBox(group, [0.12, 0.44, 0.52], [-1.85, 0.24, 12.6], blackMat);
  addBox(group, [0.12, 0.44, 0.52], [-0.15, 0.24, 12.6], blackMat);
  addBox(group, [0.58, 0.3, 0.38], [-0.6, 0.68, 12.6], makeMat(PALETTE.bauhausBlue));

  // Bench #2 in North-East area (clear of Gym door X:-1.4..1.4 and East door Z:9.2..11.6)
  addBox(group, [0.62, 0.1, 1.8], [-2.2, 0.48, 10.6], woodMat);
  addBox(group, [0.52, 0.44, 0.12], [-2.2, 0.24, 9.85], blackMat);
  addBox(group, [0.52, 0.44, 0.12], [-2.2, 0.24, 11.35], blackMat);

  // Full-length Wall Mirror on South wall (X = -3.8, Z = 13.78)
  addBox(group, [1.8, 1.4, 0.05], [-3.8, 1.35, 13.78], blackMat);
  addBox(
    group,
    [1.64, 1.24, 0.06],
    [-3.8, 1.35, 13.75],
    makeMat(PALETTE.glass, { roughness: 0.1, metalness: 0.35 })
  );
}

function buildReceptionFurniture(group) {
  const deskMat = makeMat(0xffffff, { roughness: 0.45 });
  const blueMat = makeMat(PALETTE.bauhausBlue, { roughness: 0.45 });
  const yellowMat = makeMat(PALETTE.bauhausYellow, { roughness: 0.45 });
  const blackMat = makeMat(PALETTE.bauhausBlack, { roughness: 0.4 });
  const woodMat = makeMat(0xd4b483, { roughness: 0.65 });
  const greenMat = makeMat(PALETTE.plantGreen, { roughness: 0.6 });
  const potMat = makeMat(PALETTE.terracotta, { roughness: 0.7 });

  // Reception desk facing South (receptionist at [6.4, 8.6])
  addBox(group, [2.8, 0.88, 0.74], [6.4, 0.48, 9.4], deskMat);
  addBox(group, [2.65, 0.6, 0.08], [6.4, 0.45, 9.79], blueMat);
  addBox(group, [2.95, 0.08, 0.84], [6.4, 0.94, 9.4], woodMat);
  // Dual monitors
  addBox(group, [0.62, 0.38, 0.05], [5.9, 1.18, 9.35], blackMat);
  addBox(group, [0.62, 0.38, 0.05], [6.8, 1.18, 9.35], blackMat);
  // Receptionist chair
  addBox(group, [0.54, 0.08, 0.54], [6.4, 0.46, 8.6], blackMat);
  addBox(group, [0.5, 0.5, 0.08], [6.4, 0.74, 8.36], blueMat);
  addCylinder(group, 0.05, 0.05, 0.42, [6.4, 0.23, 8.6], blackMat, 12);

  // Waiting sofa & Bauhaus coffee table on East side
  addBox(group, [0.88, 0.42, 2.3], [9.85, 0.25, 11.4], yellowMat);
  addBox(group, [0.18, 0.54, 2.3], [10.22, 0.66, 11.4], yellowMat);
  addBox(group, [0.65, 0.32, 1.1], [8.75, 0.2, 11.4], woodMat);

  // Potted plants
  [
    [3.1, 8.0],
    [9.9, 8.1],
  ].forEach(([px, pz]) => {
    addCylinder(group, 0.26, 0.2, 0.4, [px, 0.24, pz], potMat, 14);
    addCylinder(group, 0.06, 0.36, 0.58, [px, 0.72, pz], greenMat, 8);
    addCylinder(group, 0.04, 0.26, 0.42, [px, 1.06, pz], greenMat, 8);
  });

  addWallArt(group, 6.4, 7.13, PALETTE.bauhausBlue, "south");
}

export function buildGymDiorama() {
  const rootGroup = new THREE.Group();
  const roomHitMeshes = [];
  const roomHighlightFrames = new Map();
  const textures = [];

  const woodFloorTex = createWoodPlankTexture("#e8dac6", "#cfb99a", 3, 2);
  const tileFloorTex = createTileGridTexture("#f3f0e8", "#d7d1c4", 3, 3, 4);
  const bathFloorTex = createTileGridTexture("#e8f4fa", "#bfdceb", 3, 3, 5);
  const wallPlasterTex = createWallPlasterTexture("#ffffff");
  textures.push(woodFloorTex, tileFloorTex, bathFloorTex, wallPlasterTex);

  const plinthMat = makeMat(PALETTE.plinth, { roughness: 0.85 });
  const wallMat = makeMat(PALETTE.wallWhite, { map: wallPlasterTex, roughness: 0.74 });
  const trimMat = makeMat(PALETTE.wallTrim, { roughness: 0.4 });
  const glassRailMat = makeMat(PALETTE.glass, {
    roughness: 0.15,
    metalness: 0.1,
    transparent: true,
    opacity: 0.55,
  });

  // Asymmetric stepped architectural plinth (strictly non-overlapping blocks!)
  // Main block: X -11.35..11.35 (w=22.7), Z -10.0..14.35 (d=24.35)
  addBox(rootGroup, [22.7, 0.4, 24.35], [0, -0.2, 2.175], plinthMat, false, true);
  // Library wing: X -3.35..11.35 (w=14.7), Z -15.35..-10.0 (d=5.35)
  addBox(rootGroup, [14.7, 0.4, 5.35], [4.0, -0.2, -12.675], plinthMat, false, true);
  // Bauhaus black base stripe
  addBox(rootGroup, [22.84, 0.08, 24.49], [0, -0.36, 2.175], trimMat, false, false);
  addBox(rootGroup, [14.84, 0.08, 5.49], [4.0, -0.36, -12.675], trimMat, false, false);

  // Room floor slabs (y = 0.02, height = 0.04) + perimeter hover rim + raycast hitboxes
  MAP3D_ROOMS.forEach((room) => {
    const floorTex =
      room.id === "library" || room.id === "locker"
        ? woodFloorTex
        : room.id === "bathroom"
        ? bathFloorTex
        : tileFloorTex;
    const floorMat = makeMat(0xffffff, { map: floorTex, roughness: 0.78 });

    const rimMat = new THREE.MeshStandardMaterial({
      color: room.accentColor,
      emissive: room.accentColor,
      emissiveIntensity: 0.08,
      roughness: 0.4,
      transparent: true,
      opacity: 0.42,
    });
    const rimMeshes = [];

    room.rects.forEach(({ x1, z1, x2, z2 }) => {
      const w = x2 - x1;
      const d = z2 - z1;
      const cx = (x1 + x2) / 2;
      const cz = (z1 + z2) / 2;

      addBox(rootGroup, [w, 0.04, d], [cx, 0.02, cz], floorMat, false, true);

      // Thin perimeter bars at y = 0.048 (zero Z-fighting!)
      const inset = 0.22;
      const barThick = 0.14;
      const northBar = addBox(
        rootGroup,
        [w - inset * 2, 0.015, barThick],
        [cx, 0.048, z1 + inset],
        rimMat,
        false,
        false
      );
      const southBar = addBox(
        rootGroup,
        [w - inset * 2, 0.015, barThick],
        [cx, 0.048, z2 - inset],
        rimMat,
        false,
        false
      );
      const westBar = addBox(
        rootGroup,
        [barThick, 0.015, d - inset * 2],
        [x1 + inset, 0.048, cz],
        rimMat,
        false,
        false
      );
      const eastBar = addBox(
        rootGroup,
        [barThick, 0.015, d - inset * 2],
        [x2 - inset, 0.048, cz],
        rimMat,
        false,
        false
      );
      rimMeshes.push(northBar, southBar, westBar, eastBar);

      // Raycast hit box
      const hitGeo = new THREE.BoxGeometry(w, 2.75, d);
      const hitMat = new THREE.MeshBasicMaterial({ visible: false });
      const hitMesh = new THREE.Mesh(hitGeo, hitMat);
      hitMesh.position.set(cx, 1.38, cz);
      hitMesh.userData.roomId = room.id;
      rootGroup.add(hitMesh);
      roomHitMeshes.push(hitMesh);
    });

    roomHighlightFrames.set(room.id, { meshes: rimMeshes, material: rimMat });
  });

  // Structural Non-Overlapping White Walls (H = 2.75, T = 0.26)
  const H = 2.75;
  const T = 0.26;

  function wallX(z, x1, x2, h = H) {
    const len = x2 - x1;
    const cx = (x1 + x2) / 2;
    addBox(rootGroup, [len, h, T], [cx, h / 2, z], wallMat);
    addBox(rootGroup, [len + 0.02, 0.06, T + 0.03], [cx, h + 0.03, z], trimMat, false, false);
  }

  function wallZ(x, z1, z2, h = H) {
    const len = z2 - z1;
    const cz = (z1 + z2) / 2;
    addBox(rootGroup, [T, h, len], [x, h / 2, cz], wallMat);
    addBox(rootGroup, [T + 0.03, 0.06, len + 0.02], [x, h + 0.03, cz], trimMat, false, false);
  }

  // W1: Library North Outer Wall (Z = -15)
  wallX(-15, -3.13, 11.13);
  // W2: Library West Outer Wall (X = -3)
  wallZ(-3, -14.87, -10.13);
  // W3: Kitchen North + Library/Gym Wall (Z = -10, door X: 5.8..8.2)
  wallX(-10, -11.13, 5.8);
  wallX(-10, 8.2, 11.13);
  // W4: East Outer Wall (X = +11)
  wallZ(11, -14.87, 14.13);
  // W5: West Outer Wall (X = -11)
  wallZ(-11, -9.87, 14.13);
  // W6: Kitchen East Wall (X = +3)
  wallZ(3, -9.87, -3.87);
  // W7: Kitchen–Gym South Wall (Z = -4, door X: -7.8..-5.2)
  wallX(-4, -10.87, -7.8);
  wallX(-4, -5.2, 2.87);
  // W8: Bathroom–Gym East Wall (X = -2)
  wallZ(-2, 0.87, 6.87);
  // W9: Bathroom–Gym North Wall (Z = +1, door X: -7.8..-5.2)
  wallX(1, -10.87, -7.8);
  wallX(1, -5.2, -2.13);
  // W10: Locker–Bathroom/Gym/Reception Wall (Z = +7, doors X: -7.8..-5.2 & -1.4..+1.4)
  wallX(7, -10.87, -7.8);
  wallX(7, -5.2, -1.4);
  wallX(7, 1.4, 10.87);
  // W11: Locker–Reception Wall (X = +2, door Z: 9.2..11.6)
  wallZ(2, 7.13, 9.2);
  wallZ(2, 11.6, 13.87);
  // W12: Front South Cutaway Wall (Z = +14, low cutaway height 0.56, entrance X: 5.3..7.9)
  const frontH = 0.56;
  wallX(14, -10.87, 5.3, frontH);
  wallX(14, 7.9, 10.87, frontH);
  addBox(rootGroup, [16.1, 0.34, 0.06], [-2.8, frontH + 0.2, 14], glassRailMat, false, false);
  addBox(rootGroup, [2.95, 0.34, 0.06], [9.4, frontH + 0.2, 14], glassRailMat, false, false);

  // Distinct Bright Painted Wall Cladding per Room (offset 0.155 from wall center -> ZERO Z-fighting!)
  function paintNorthWall(x1, x2, z, colorHex, accentHex) {
    const len = x2 - x1;
    const cx = (x1 + x2) / 2;
    addBox(rootGroup, [len, 2.52, 0.03], [cx, 1.3, z + 0.15], makeMat(colorHex, { map: wallPlasterTex, roughness: 0.76 }), false, true);
    addBox(rootGroup, [len, 0.12, 0.035], [cx, 2.5, z + 0.152], makeMat(accentHex, { roughness: 0.45 }), false, false);
  }
  function paintEastWall(x, z1, z2, colorHex, accentHex) {
    const len = z2 - z1;
    const cz = (z1 + z2) / 2;
    addBox(rootGroup, [0.03, 2.52, len], [x - 0.15, 1.3, cz], makeMat(colorHex, { map: wallPlasterTex, roughness: 0.76 }), false, true);
    addBox(rootGroup, [0.035, 0.12, len], [x - 0.152, 2.5, cz], makeMat(accentHex, { roughness: 0.45 }), false, false);
  }
  function paintWestWall(x, z1, z2, colorHex, accentHex) {
    const len = z2 - z1;
    const cz = (z1 + z2) / 2;
    addBox(rootGroup, [0.03, 2.52, len], [x + 0.15, 1.3, cz], makeMat(colorHex, { map: wallPlasterTex, roughness: 0.76 }), false, true);
    addBox(rootGroup, [0.035, 0.12, len], [x + 0.152, 2.5, cz], makeMat(accentHex, { roughness: 0.45 }), false, false);
  }

  // Library (#FEF3C7 / #F5C400)
  paintNorthWall(-2.8, 10.8, -15, 0xfef3c7, PALETTE.bauhausYellow);
  paintWestWall(-3, -14.8, -10.2, 0xfef3c7, PALETTE.bauhausYellow);
  // Kitchen (#DCFCE7 / #15803D)
  paintNorthWall(-10.8, 2.8, -10, 0xdcfce7, PALETTE.bauhausGreen);
  paintWestWall(-11, -9.8, -4.2, 0xdcfce7, PALETTE.bauhausGreen);
  // Gym (#E8EAEE / #D92B2B)
  paintNorthWall(3.2, 5.75, -10, 0xe8eaee, PALETTE.bauhausRed);
  paintNorthWall(8.25, 10.8, -10, 0xe8eaee, PALETTE.bauhausRed);
  paintEastWall(11, -9.8, 6.8, 0xe8eaee, PALETTE.bauhausRed);
  paintNorthWall(-5.15, 2.8, -4, 0xe8eaee, PALETTE.bauhausRed);
  // Bathroom (#E0F2FE / #0284C7)
  paintNorthWall(-10.8, -7.85, 1, 0xe0f2fe, 0x0284c7);
  paintNorthWall(-5.15, -2.2, 1, 0xe0f2fe, 0x0284c7);
  paintWestWall(-11, 1.2, 6.8, 0xe0f2fe, 0x0284c7);
  // Locker (#FFEDD5 / #EA580C)
  paintNorthWall(-10.8, -7.85, 7, 0xffedd5, PALETTE.bauhausOrange);
  paintNorthWall(-5.15, -1.45, 7, 0xffedd5, PALETTE.bauhausOrange);
  paintWestWall(-11, 7.2, 13.8, 0xffedd5, PALETTE.bauhausOrange);
  // Reception (#DBEAFE / #1D4ED8)
  paintNorthWall(2.2, 10.8, 7, 0xdbeafe, PALETTE.bauhausBlue);
  paintEastWall(11, 7.2, 13.8, 0xdbeafe, PALETTE.bauhausBlue);

  // Populate all 6 rooms with rich geometric equipment
  buildLibraryFurniture(rootGroup, textures);
  buildKitchenFurniture(rootGroup);
  buildGymEquipment(rootGroup, textures);
  buildBathroomFurniture(rootGroup);
  buildLockerFurniture(rootGroup);
  buildReceptionFurniture(rootGroup);

  // Add 11 animated 3D characters across all 6 rooms
  const { peopleGroup, updatePeople, disposePeople } = buildAnimatedPeople();
  rootGroup.add(peopleGroup);

  function disposeDiorama() {
    disposePeople();
    textures.forEach((t) => t.dispose());
    const geometries = new Set();
    const materials = new Set();
    rootGroup.traverse((obj) => {
      if (obj.geometry) geometries.add(obj.geometry);
      if (obj.material) {
        if (Array.isArray(obj.material)) {
          obj.material.forEach((m) => materials.add(m));
        } else {
          materials.add(obj.material);
        }
      }
    });
    geometries.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
  }

  return {
    rootGroup,
    roomHitMeshes,
    roomHighlightFrames,
    updatePeople,
    disposeDiorama,
  };
}
