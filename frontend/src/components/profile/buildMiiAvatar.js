import * as THREE from "three";

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function computeBodyMetrics(stats) {
  const heightCm = clamp(Number(stats?.height_cm) || 170, 125, 200);
  const weightKg = clamp(Number(stats?.weight_kg) || 65, 35, 150);
  const age = clamp(Number(stats?.age) || 22, 10, 70);
  const isFemale = stats?.gender === "female";

  const heightM = heightCm / 100;
  const bmi = weightKg / (heightM * heightM);

  const heightScale = clamp(heightCm / 170, 0.78, 1.18);
  const widthScale = clamp(0.84 + (bmi - 21) * 0.036, 0.76, 1.42);
  const shoulderScale = widthScale * (isFemale ? 0.91 : 1.06);
  const hipScale = widthScale * (isFemale ? 1.06 : 0.96);
  const limbScale = clamp(0.86 + (bmi - 21) * 0.025, 0.8, 1.28);

  return {
    heightScale,
    widthScale,
    shoulderScale,
    hipScale,
    limbScale,
    isFemale,
    isSenior: age >= 55,
  };
}

export function buildMiiAvatar(initialStats) {
  const rootGroup = new THREE.Group();

  // Studio Bauhaus circular pedestal
  const pedestalGroup = new THREE.Group();
  const baseMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.45 });
  const accentBlueMat = new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.4 });
  const accentRedMat = new THREE.MeshStandardMaterial({ color: 0xd92b2b, roughness: 0.4 });
  const accentYellowMat = new THREE.MeshStandardMaterial({ color: 0xf5c400, roughness: 0.4 });

  const baseDisc = new THREE.Mesh(
    new THREE.CylinderGeometry(0.76, 0.82, 0.09, 36),
    baseMat
  );
  baseDisc.position.y = -0.045;
  baseDisc.receiveShadow = true;
  pedestalGroup.add(baseDisc);

  const rimRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.77, 0.026, 10, 40),
    rimMat
  );
  rimRing.rotation.x = Math.PI / 2;
  rimRing.position.y = 0.0;
  pedestalGroup.add(rimRing);

  // Subtle soft floor shadow catcher beneath pedestal
  const shadowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(3.2, 3.2),
    new THREE.ShadowMaterial({ opacity: 0.14 })
  );
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = -0.092;
  shadowPlane.receiveShadow = true;
  pedestalGroup.add(shadowPlane);

  // Bauhaus front directional marker on pedestal so 360 spin is unmistakable
  const frontMarker = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.024, 0.09), accentBlueMat);
  frontMarker.position.set(0, 0.01, 0.68);
  pedestalGroup.add(frontMarker);
  rootGroup.add(pedestalGroup);

  // Character Root (scaled dynamically for height)
  const charRoot = new THREE.Group();
  rootGroup.add(charRoot);

  // Shared materials
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xf7cbb0, roughness: 0.62 });
  const blushMat = new THREE.MeshStandardMaterial({
    color: 0xf43f5e,
    roughness: 0.6,
    transparent: true,
    opacity: 0.28,
  });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x2a1d17, roughness: 0.68 });
  const blackMat = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.45 });
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.45 });
  const navyMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.55 });
  const tankMat = new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.48 });
  const shortsMat = new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.6 });
  const proShirtMat = new THREE.MeshStandardMaterial({ color: 0x171717, roughness: 0.42 });
  const proPantsMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.5 });

  // Pelvis / Center of mass pivot
  const bodyRoot = new THREE.Group();
  bodyRoot.position.y = 0.82;
  charRoot.add(bodyRoot);

  // Torso group (scaled by width / shoulder)
  const torsoGroup = new THREE.Group();
  bodyRoot.add(torsoGroup);

  // Base naked/skin torso core
  const coreTorso = new THREE.Mesh(
    new THREE.CylinderGeometry(0.23, 0.2, 0.58, 18),
    skinMat
  );
  coreTorso.position.y = 0.3;
  coreTorso.castShadow = true;
  torsoGroup.add(coreTorso);

  // Neck
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.095, 0.14, 14), skinMat);
  neck.position.y = 0.63;
  torsoGroup.add(neck);

  // ---- Torso Outfit Meshes (3 levels) ----
  const teeMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.58 });
  const torsoOutfitBeginner = new THREE.Group();
  const shirtBody = new THREE.Mesh(
    new THREE.CylinderGeometry(0.252, 0.232, 0.6, 18),
    teeMat
  );
  shirtBody.position.y = 0.3;
  shirtBody.castShadow = true;
  torsoOutfitBeginner.add(shirtBody);
  const crewCollar = new THREE.Mesh(
    new THREE.TorusGeometry(0.115, 0.016, 8, 18),
    navyMat
  );
  crewCollar.rotation.x = Math.PI / 2;
  crewCollar.position.y = 0.59;
  torsoOutfitBeginner.add(crewCollar);
  torsoGroup.add(torsoOutfitBeginner);

  const torsoOutfitExperienced = new THREE.Group();
  const tankBody = new THREE.Mesh(
    new THREE.CylinderGeometry(0.245, 0.22, 0.58, 18),
    tankMat
  );
  tankBody.position.y = 0.3;
  tankBody.castShadow = true;
  torsoOutfitExperienced.add(tankBody);
  const tankStripe = new THREE.Mesh(
    new THREE.BoxGeometry(0.1, 0.5, 0.04),
    accentYellowMat
  );
  tankStripe.position.set(0, 0.3, 0.22);
  torsoOutfitExperienced.add(tankStripe);
  torsoGroup.add(torsoOutfitExperienced);

  const torsoOutfitAdvanced = new THREE.Group();
  const proBody = new THREE.Mesh(
    new THREE.CylinderGeometry(0.255, 0.215, 0.6, 18),
    proShirtMat
  );
  proBody.position.y = 0.3;
  proBody.castShadow = true;
  torsoOutfitAdvanced.add(proBody);
  const proChestBar = new THREE.Mesh(
    new THREE.BoxGeometry(0.36, 0.07, 0.04),
    accentRedMat
  );
  proChestBar.position.set(0, 0.42, 0.23);
  torsoOutfitAdvanced.add(proChestBar);
  const proChestBar2 = new THREE.Mesh(
    new THREE.BoxGeometry(0.26, 0.045, 0.04),
    accentYellowMat
  );
  proChestBar2.position.set(0, 0.34, 0.225);
  torsoOutfitAdvanced.add(proChestBar2);
  torsoGroup.add(torsoOutfitAdvanced);

  // ---- Head & Expressive Face ----
  const headPivot = new THREE.Group();
  headPivot.position.y = 0.72;
  bodyRoot.add(headPivot);

  const headMesh = new THREE.Mesh(new THREE.SphereGeometry(0.275, 24, 22), skinMat);
  headMesh.scale.set(1.0, 1.08, 0.96);
  headMesh.position.y = 0.26;
  headMesh.castShadow = true;
  headPivot.add(headMesh);

  // Ears
  [-1, 1].forEach((side) => {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 10), skinMat);
    ear.position.set(side * 0.27, 0.25, 0);
    headPivot.add(ear);
  });

  // Cheeks (blush)
  [-1, 1].forEach((side) => {
    const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 10), blushMat);
    cheek.scale.set(1.2, 0.7, 0.4);
    cheek.position.set(side * 0.145, 0.2, 0.235);
    headPivot.add(cheek);
  });

  // Nose
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.032, 10, 10), skinMat);
  nose.position.set(0, 0.24, 0.275);
  headPivot.add(nose);

  // Eyes with cursor-tracking pupil groups
  function createEye(side) {
    const eyeRoot = new THREE.Group();
    eyeRoot.position.set(side * 0.095, 0.29, 0.238);

    const sclera = new THREE.Mesh(new THREE.SphereGeometry(0.046, 14, 14), whiteMat);
    sclera.scale.set(1.05, 1.15, 0.45);
    eyeRoot.add(sclera);

    const pupilGroup = new THREE.Group();
    pupilGroup.position.z = 0.019;

    const iris = new THREE.Mesh(
      new THREE.CylinderGeometry(0.024, 0.024, 0.012, 14),
      accentBlueMat
    );
    iris.rotation.x = Math.PI / 2;
    pupilGroup.add(iris);

    const pupil = new THREE.Mesh(
      new THREE.CylinderGeometry(0.014, 0.014, 0.014, 12),
      blackMat
    );
    pupil.rotation.x = Math.PI / 2;
    pupil.position.z = 0.002;
    pupilGroup.add(pupil);

    const shine = new THREE.Mesh(new THREE.SphereGeometry(0.006, 8, 8), whiteMat);
    shine.position.set(0.008, 0.008, 0.009);
    pupilGroup.add(shine);

    eyeRoot.add(pupilGroup);
    headPivot.add(eyeRoot);
    return { eyeRoot, pupilGroup };
  }

  const leftEye = createEye(-1);
  const rightEye = createEye(1);

  // Eyebrows
  const browGeo = new THREE.BoxGeometry(0.085, 0.022, 0.02);
  const leftBrow = new THREE.Mesh(browGeo, hairMat);
  leftBrow.position.set(-0.095, 0.365, 0.248);
  headPivot.add(leftBrow);

  const rightBrow = new THREE.Mesh(browGeo, hairMat);
  rightBrow.position.set(0.095, 0.365, 0.248);
  headPivot.add(rightBrow);

  // Mouth expressions (swap visibility cleanly)
  const mouthGroup = new THREE.Group();
  mouthGroup.position.set(0, 0.145, 0.252);
  headPivot.add(mouthGroup);

  const mouthNeutral = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.018, 0.02), blackMat);
  mouthGroup.add(mouthNeutral);

  const mouthSmile = new THREE.Mesh(
    new THREE.TorusGeometry(0.048, 0.01, 8, 16, Math.PI),
    blackMat
  );
  mouthSmile.rotation.z = Math.PI;
  mouthSmile.position.y = 0.015;
  mouthGroup.add(mouthSmile);

  const mouthGrin = new THREE.Group();
  const grinBg = new THREE.Mesh(
    new THREE.CylinderGeometry(0.055, 0.055, 0.02, 16, 1, false, 0, Math.PI),
    whiteMat
  );
  grinBg.rotation.x = Math.PI / 2;
  grinBg.rotation.z = Math.PI / 2;
  grinBg.position.y = 0.015;
  mouthGrin.add(grinBg);
  const grinRim = new THREE.Mesh(
    new THREE.TorusGeometry(0.055, 0.01, 8, 16, Math.PI),
    blackMat
  );
  grinRim.rotation.z = Math.PI;
  grinRim.position.y = 0.015;
  mouthGrin.add(grinRim);
  mouthGroup.add(mouthGrin);

  const mouthSad = new THREE.Mesh(
    new THREE.TorusGeometry(0.046, 0.01, 8, 16, Math.PI),
    blackMat
  );
  mouthSad.position.y = -0.022;
  mouthGroup.add(mouthSad);

  const mouthWince = new THREE.Mesh(
    new THREE.TorusGeometry(0.035, 0.011, 8, 14),
    blackMat
  );
  mouthWince.scale.set(1.2, 0.65, 1);
  mouthGroup.add(mouthWince);

  // Male & Female Hairstyles
  const maleHairGroup = new THREE.Group();
  const mCap = new THREE.Mesh(
    new THREE.SphereGeometry(0.288, 22, 16, 0, Math.PI * 2, 0, Math.PI * 0.56),
    hairMat
  );
  mCap.position.y = 0.28;
  maleHairGroup.add(mCap);
  const mBangs = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.08, 0.14), hairMat);
  mBangs.position.set(0, 0.44, 0.18);
  mBangs.rotation.x = 0.28;
  maleHairGroup.add(mBangs);
  headPivot.add(maleHairGroup);

  const femaleHairGroup = new THREE.Group();
  const fCap = new THREE.Mesh(
    new THREE.SphereGeometry(0.292, 22, 16, 0, Math.PI * 2, 0, Math.PI * 0.58),
    hairMat
  );
  fCap.position.y = 0.28;
  femaleHairGroup.add(fCap);
  const fBack = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.42, 0.2), hairMat);
  fBack.position.set(0, 0.18, -0.15);
  femaleHairGroup.add(fBack);
  // Twin braids like Image 2!
  [-1, 1].forEach((side) => {
    const braid = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.028, 0.46, 10), hairMat);
    braid.position.set(side * 0.25, 0.08, 0.06);
    braid.rotation.z = side * 0.08;
    femaleHairGroup.add(braid);
  });
  headPivot.add(femaleHairGroup);

  // ---- Articulated Arms & Outfit Sleeves ----
  function makeArm(side) {
    const shoulderPivot = new THREE.Group();
    shoulderPivot.position.set(side * 0.31, 0.54, 0);

    const upperArmGroup = new THREE.Group();
    shoulderPivot.add(upperArmGroup);

    const upperSkin = new THREE.Mesh(
      new THREE.CylinderGeometry(0.066, 0.058, 0.26, 12),
      skinMat
    );
    upperSkin.position.y = -0.12;
    upperSkin.castShadow = true;
    upperArmGroup.add(upperSkin);

    const sleeveBeginner = new THREE.Mesh(
      new THREE.CylinderGeometry(0.076, 0.072, 0.16, 12),
      teeMat
    );
    sleeveBeginner.position.y = -0.065;
    upperArmGroup.add(sleeveBeginner);

    const sleeveAdvanced = new THREE.Mesh(
      new THREE.CylinderGeometry(0.074, 0.065, 0.25, 12),
      proShirtMat
    );
    sleeveAdvanced.position.y = -0.11;
    upperArmGroup.add(sleeveAdvanced);

    const elbowPivot = new THREE.Group();
    elbowPivot.position.y = -0.25;
    upperArmGroup.add(elbowPivot);

    const foreSkin = new THREE.Mesh(
      new THREE.CylinderGeometry(0.056, 0.048, 0.24, 12),
      skinMat
    );
    foreSkin.position.y = -0.11;
    foreSkin.castShadow = true;
    elbowPivot.add(foreSkin);

    const foreAdvanced = new THREE.Mesh(
      new THREE.CylinderGeometry(0.062, 0.054, 0.22, 12),
      proShirtMat
    );
    foreAdvanced.position.y = -0.1;
    elbowPivot.add(foreAdvanced);

    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.058, 12, 12), skinMat);
    hand.position.y = -0.24;
    hand.castShadow = true;
    elbowPivot.add(hand);

    bodyRoot.add(shoulderPivot);
    return {
      shoulderPivot,
      elbowPivot,
      sleeveBeginner,
      sleeveAdvanced,
      foreAdvanced,
    };
  }

  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);

  // ---- Articulated Legs & Outfit Trousers/Shorts ----
  function makeLeg(side) {
    const hipPivot = new THREE.Group();
    hipPivot.position.set(side * 0.135, 0.82, 0);

    const legSkin = new THREE.Mesh(
      new THREE.CylinderGeometry(0.082, 0.066, 0.68, 12),
      skinMat
    );
    legSkin.position.y = -0.34;
    legSkin.castShadow = true;
    hipPivot.add(legSkin);

    // Mid-calf pants (quần đến giữa chân) for beginner
    const pantsBeginner = new THREE.Mesh(
      new THREE.CylinderGeometry(0.095, 0.082, 0.48, 12),
      navyMat
    );
    pantsBeginner.position.y = -0.24;
    pantsBeginner.castShadow = true;
    hipPivot.add(pantsBeginner);

    const shortsExperienced = new THREE.Mesh(
      new THREE.CylinderGeometry(0.096, 0.09, 0.34, 12),
      shortsMat
    );
    shortsExperienced.position.y = -0.17;
    shortsExperienced.castShadow = true;
    hipPivot.add(shortsExperienced);

    const pantsAdvanced = new THREE.Mesh(
      new THREE.CylinderGeometry(0.09, 0.072, 0.66, 12),
      proPantsMat
    );
    pantsAdvanced.position.y = -0.33;
    pantsAdvanced.castShadow = true;
    hipPivot.add(pantsAdvanced);

    const shoeMat = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.45 });
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.1, 0.25), shoeMat);
    shoe.position.set(0, -0.74, 0.05);
    shoe.castShadow = true;
    hipPivot.add(shoe);

    charRoot.add(hipPivot);
    return { hipPivot, pantsBeginner, shortsExperienced, pantsAdvanced, shoe };
  }

  const leftLeg = makeLeg(-1);
  const rightLeg = makeLeg(1);

  // ---- Full-Body Puff-Cloud Burst Group (feet to neck on outfit swap!) ----
  const cloudGroup = new THREE.Group();
  cloudGroup.position.y = 0;
  cloudGroup.visible = false;
  const cloudPuffs = [];
  const cloudMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.9,
    transparent: true,
    opacity: 0.95,
  });
  const cloudRings = [0.18, 0.56, 0.96, 1.34];
  cloudRings.forEach((ringY, rIdx) => {
    for (let i = 0; i < 6; i += 1) {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(0.26, 12, 12), cloudMat);
      const angle = (i / 6) * Math.PI * 2 + rIdx * 0.45;
      const radius = rIdx >= 2 ? 0.56 : 0.44;
      puff.userData.baseY = ringY;
      puff.userData.dir = new THREE.Vector3(
        Math.cos(angle) * radius,
        (rIdx - 1.5) * 0.14,
        Math.sin(angle) * radius
      );
      cloudGroup.add(puff);
      cloudPuffs.push(puff);
    }
  });
  charRoot.add(cloudGroup);

  // ---- Medical Pain Pulse Rings ----
  const painMat = new THREE.MeshStandardMaterial({
    color: 0xd92b2b,
    emissive: 0xd92b2b,
    emissiveIntensity: 0.8,
    transparent: true,
    opacity: 0.85,
  });
  const kneeRing = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.024, 8, 22), painMat);
  kneeRing.rotation.x = Math.PI / 2;
  kneeRing.position.set(0.14, 0.45, 0.08);
  kneeRing.visible = false;
  charRoot.add(kneeRing);

  const headRing = new THREE.Mesh(new THREE.TorusGeometry(0.35, 0.022, 8, 26), painMat);
  headRing.rotation.x = Math.PI / 2;
  headRing.position.set(0, 1.85, 0);
  headRing.visible = false;
  charRoot.add(headRing);

  // ---- Golden Sparkles for Very Happy Budget ----
  const sparklesGroup = new THREE.Group();
  sparklesGroup.visible = false;
  const sparkleMat = new THREE.MeshStandardMaterial({
    color: 0xf5c400,
    emissive: 0xf5c400,
    emissiveIntensity: 0.65,
    roughness: 0.3,
  });
  const sparkles = [];
  for (let i = 0; i < 6; i += 1) {
    const sp = new THREE.Mesh(new THREE.OctahedronGeometry(0.08, 0), sparkleMat);
    sparklesGroup.add(sp);
    sparkles.push(sp);
  }
  charRoot.add(sparklesGroup);

  // State tracked for smooth morphing & swaps
  let targetMetrics = computeBodyMetrics(initialStats);
  const currentMetrics = { ...targetMetrics };
  let activeOutfit = initialStats?.fitness_level || "beginner";
  let pendingOutfit = null;
  let cloudTimer = -1;

  function applyOutfitVisibility(level) {
    const isBeg = level === "beginner";
    const isExp = level === "experienced";
    const isAdv = level === "advanced";

    torsoOutfitBeginner.visible = isBeg;
    torsoOutfitExperienced.visible = isExp;
    torsoOutfitAdvanced.visible = isAdv;

    [leftArm, rightArm].forEach((arm) => {
      arm.sleeveBeginner.visible = isBeg;
      arm.sleeveAdvanced.visible = isAdv;
      arm.foreAdvanced.visible = isAdv;
    });

    [leftLeg, rightLeg].forEach((leg) => {
      leg.pantsBeginner.visible = isBeg;
      leg.shortsExperienced.visible = isExp;
      leg.pantsAdvanced.visible = isAdv;
      leg.shoe.material.color.setHex(isBeg ? 0x111111 : isExp ? 0x1d4ed8 : 0xd92b2b);
    });
  }

  function applyMouth(kind) {
    mouthNeutral.visible = kind === "neutral";
    mouthSmile.visible = kind === "smile";
    mouthGrin.visible = kind === "grin";
    mouthSad.visible = kind === "sad";
    mouthWince.visible = kind === "wince";
  }

  function applyStats(stats) {
    targetMetrics = computeBodyMetrics(stats);
    maleHairGroup.visible = !targetMetrics.isFemale;
    femaleHairGroup.visible = targetMetrics.isFemale;
    hairMat.color.setHex(targetMetrics.isSenior ? 0x94a3b8 : 0x2a1d17);
    applyOutfitVisibility(activeOutfit);
  }

  function triggerOutfitCloud(nextLevel) {
    if (!nextLevel || nextLevel === activeOutfit) return;
    pendingOutfit = nextLevel;
    cloudTimer = 0;
    cloudGroup.visible = true;
  }

  applyStats(initialStats);
  applyOutfitVisibility(activeOutfit);
  applyMouth("smile");

  const smoothState = {
    eyeX: 0,
    eyeY: 0,
    headRotX: 0,
    headRotY: 0,
    headRotZ: 0,
  };

  function update(elapsedSec, deltaSec, { pointer, reactionType }) {
    const dt = Math.min(0.05, deltaSec || 0.016);
    const mLerp = Math.min(1, dt * 7);

    // 1. Smoothly morph body proportions
    currentMetrics.heightScale = lerp(currentMetrics.heightScale, targetMetrics.heightScale, mLerp);
    currentMetrics.widthScale = lerp(currentMetrics.widthScale, targetMetrics.widthScale, mLerp);
    currentMetrics.shoulderScale = lerp(currentMetrics.shoulderScale, targetMetrics.shoulderScale, mLerp);
    currentMetrics.hipScale = lerp(currentMetrics.hipScale, targetMetrics.hipScale, mLerp);
    currentMetrics.limbScale = lerp(currentMetrics.limbScale, targetMetrics.limbScale, mLerp);

    charRoot.scale.setScalar(currentMetrics.heightScale);
    torsoGroup.scale.set(
      currentMetrics.shoulderScale,
      1,
      currentMetrics.widthScale
    );
    [leftArm, rightArm].forEach((arm, idx) => {
      const side = idx === 0 ? -1 : 1;
      arm.shoulderPivot.position.x = side * (0.29 * currentMetrics.shoulderScale + 0.02);
      arm.shoulderPivot.scale.set(currentMetrics.limbScale, 1, currentMetrics.limbScale);
    });
    [leftLeg, rightLeg].forEach((leg, idx) => {
      const side = idx === 0 ? -1 : 1;
      leg.hipPivot.position.x = side * (0.125 * currentMetrics.hipScale + 0.015);
      leg.hipPivot.scale.set(currentMetrics.limbScale, 1, currentMetrics.limbScale);
    });

    // 2. Full-body puff-cloud animation on outfit swap (feet to neck)
    if (cloudTimer >= 0) {
      cloudTimer += dt;
      const dur = 0.72;
      const t = clamp(cloudTimer / dur, 0, 1);
      if (t >= 0.28 && pendingOutfit) {
        activeOutfit = pendingOutfit;
        pendingOutfit = null;
        applyOutfitVisibility(activeOutfit);
      }
      const scalePop = Math.sin(t * Math.PI) * 1.55;
      cloudMat.opacity = Math.sin(t * Math.PI) * 0.96;
      cloudPuffs.forEach((puff, i) => {
        const d = puff.userData.dir;
        const spread = 0.42 + t * 0.92;
        puff.position.set(
          d.x * spread,
          puff.userData.baseY + d.y * spread,
          d.z * spread
        );
        const s = Math.max(0.01, scalePop * (0.8 + (i % 3) * 0.16));
        puff.scale.setScalar(s);
      });
      if (t >= 1) {
        cloudTimer = -1;
        cloudGroup.visible = false;
      }
    }

    // 3. Natural eye blink every ~4.2s
    const blinkCycle = elapsedSec % 4.2;
    const blinkScale = blinkCycle > 4.06 ? 0.14 : 1;
    leftEye.eyeRoot.scale.y = blinkScale;
    rightEye.eyeRoot.scale.y = blinkScale;

    // 4. Cursor eye tracking (gentle override during thinking/pain)
    let targetEyeX = clamp(pointer?.x || 0, -1, 1) * 0.022;
    let targetEyeY = clamp(pointer?.y || 0, -1, 1) * 0.016;
    if (reactionType === "thinking") {
      targetEyeX = 0.016;
      targetEyeY = 0.015;
    }
    smoothState.eyeX = lerp(smoothState.eyeX, targetEyeX, dt * 11);
    smoothState.eyeY = lerp(smoothState.eyeY, targetEyeY, dt * 11);
    leftEye.pupilGroup.position.x = smoothState.eyeX;
    leftEye.pupilGroup.position.y = smoothState.eyeY;
    rightEye.pupilGroup.position.x = smoothState.eyeX;
    rightEye.pupilGroup.position.y = smoothState.eyeY;

    // 5. Animation state machine
    let targetBodyY = 0.82 + Math.sin(elapsedSec * 2.1) * 0.014;
    let targetBodyRotX = 0;
    let targetBodyRotZ = Math.sin(elapsedSec * 1.3) * 0.025;
    let targetHeadX = -clamp(pointer?.y || 0, -1, 1) * 0.14;
    let targetHeadY = clamp(pointer?.x || 0, -1, 1) * 0.24;
    let targetHeadZ = 0;

    let lArmX = 0.06 + Math.sin(elapsedSec * 1.4) * 0.04;
    let lArmZ = 0.14;
    let lElbowX = -0.15;

    let rArmX = 0.06 - Math.sin(elapsedSec * 1.4) * 0.04;
    let rArmZ = -0.14;
    let rElbowX = -0.15;

    let lLegX = 0;
    let rLegX = 0;

    let browY = 0.365;
    let browTilt = 0;
    let mouthKind = "smile";
    blushMat.opacity = 0.25;
    kneeRing.visible = false;
    headRing.visible = false;
    sparklesGroup.visible = false;

    if (reactionType === "thinking") {
      // Thinking pose inspired by Image 2: head tilted up-right, right index at temple
      targetHeadX = -0.14;
      targetHeadY = 0.22;
      targetHeadZ = -0.16;
      targetBodyRotZ = -0.04;
      rArmX = -1.65;
      rArmZ = -0.35;
      rElbowX = -1.35;
      lArmX = -0.65;
      lArmZ = 0.45;
      lElbowX = -1.0;
      browY = 0.382;
      browTilt = 0.14;
      mouthKind = "smile";
    } else if (reactionType === "pain_knee") {
      targetBodyY = 0.68 + Math.sin(elapsedSec * 5) * 0.018;
      targetBodyRotX = 0.28;
      targetHeadX = 0.18;
      targetHeadZ = 0.08;
      lLegX = -0.38;
      rLegX = -0.45;
      rArmX = -0.95 + Math.sin(elapsedSec * 8) * 0.1;
      rArmZ = -0.05;
      rElbowX = -0.45;
      lArmX = -0.45;
      lArmZ = 0.22;
      lElbowX = -0.6;
      browY = 0.348;
      browTilt = -0.26;
      mouthKind = "wince";
      kneeRing.visible = true;
      kneeRing.scale.setScalar(1 + Math.sin(elapsedSec * 8) * 0.18);
    } else if (reactionType === "pain_hypertension") {
      targetBodyRotZ = Math.sin(elapsedSec * 2.8) * 0.08;
      targetHeadZ = Math.sin(elapsedSec * 3.5) * 0.18;
      targetHeadX = 0.08;
      rArmX = -1.75;
      rArmZ = -0.22;
      rElbowX = -1.45;
      lArmX = -0.85;
      lArmZ = 0.55;
      lElbowX = -1.25;
      browY = 0.35;
      browTilt = -0.22;
      mouthKind = "wince";
      blushMat.opacity = 0.72;
      headRing.visible = true;
      headRing.scale.setScalar(1 + Math.sin(elapsedSec * 7) * 0.12);
    } else if (reactionType === "budget_sad") {
      targetBodyY = 0.77;
      targetBodyRotX = 0.14;
      targetHeadX = 0.24;
      lArmX = 0.12;
      rArmX = 0.12;
      lArmZ = 0.06;
      rArmZ = -0.06;
      browY = 0.348;
      browTilt = 0.24;
      mouthKind = "sad";
      blushMat.opacity = 0.12;
    } else if (reactionType === "budget_ok") {
      targetHeadX = Math.sin(elapsedSec * 4.5) * 0.12;
      browY = 0.368;
      mouthKind = "smile";
    } else if (reactionType === "budget_happy") {
      targetBodyY = 0.82 + Math.abs(Math.sin(elapsedSec * 5.2)) * 0.06;
      lArmX = -0.7;
      lArmZ = 0.45;
      rArmX = -0.7;
      rArmZ = -0.45;
      browY = 0.378;
      mouthKind = "grin";
      blushMat.opacity = 0.42;
    } else if (reactionType === "budget_very_happy") {
      const hop = Math.abs(Math.sin(elapsedSec * 7.2));
      targetBodyY = 0.82 + hop * 0.14;
      lLegX = hop * 0.25;
      rLegX = hop * 0.25;
      lArmX = -2.45 + Math.sin(elapsedSec * 8) * 0.2;
      lArmZ = 0.45;
      rArmX = -2.45 - Math.sin(elapsedSec * 8) * 0.2;
      rArmZ = -0.45;
      browY = 0.388;
      mouthKind = "grin";
      blushMat.opacity = 0.55;
      sparklesGroup.visible = true;
      sparkles.forEach((sp, i) => {
        const a = elapsedSec * 2.6 + (i / sparkles.length) * Math.PI * 2;
        sp.position.set(
          Math.cos(a) * 0.72,
          1.25 + Math.sin(elapsedSec * 3.5 + i) * 0.32,
          Math.sin(a) * 0.72
        );
        sp.rotation.y = elapsedSec * 3 + i;
      });
    } else if (reactionType === "wave") {
      targetHeadZ = -0.1;
      targetHeadY = 0.05;
      rArmX = -2.45;
      rArmZ = -0.45 + Math.sin(elapsedSec * 9.5) * 0.35;
      rElbowX = -0.35 + Math.sin(elapsedSec * 9.5) * 0.25;
      lArmX = 0.05;
      lArmZ = 0.18;
      browY = 0.38;
      mouthKind = "grin";
      blushMat.opacity = 0.45;
    }

    applyMouth(mouthKind);

    const pLerp = Math.min(1, dt * 9);
    bodyRoot.position.y = lerp(bodyRoot.position.y, targetBodyY, pLerp);
    bodyRoot.rotation.x = lerp(bodyRoot.rotation.x, targetBodyRotX, pLerp);
    bodyRoot.rotation.z = lerp(bodyRoot.rotation.z, targetBodyRotZ, pLerp);

    smoothState.headRotX = lerp(smoothState.headRotX, targetHeadX, pLerp);
    smoothState.headRotY = lerp(smoothState.headRotY, targetHeadY, pLerp);
    smoothState.headRotZ = lerp(smoothState.headRotZ, targetHeadZ, pLerp);
    headPivot.rotation.set(smoothState.headRotX, smoothState.headRotY, smoothState.headRotZ);

    leftArm.shoulderPivot.rotation.x = lerp(leftArm.shoulderPivot.rotation.x, lArmX, pLerp);
    leftArm.shoulderPivot.rotation.z = lerp(leftArm.shoulderPivot.rotation.z, lArmZ, pLerp);
    leftArm.elbowPivot.rotation.x = lerp(leftArm.elbowPivot.rotation.x, lElbowX, pLerp);

    rightArm.shoulderPivot.rotation.x = lerp(rightArm.shoulderPivot.rotation.x, rArmX, pLerp);
    rightArm.shoulderPivot.rotation.z = lerp(rightArm.shoulderPivot.rotation.z, rArmZ, pLerp);
    rightArm.elbowPivot.rotation.x = lerp(rightArm.elbowPivot.rotation.x, rElbowX, pLerp);

    leftLeg.hipPivot.rotation.x = lerp(leftLeg.hipPivot.rotation.x, lLegX, pLerp);
    rightLeg.hipPivot.rotation.x = lerp(rightLeg.hipPivot.rotation.x, rLegX, pLerp);

    leftBrow.position.y = lerp(leftBrow.position.y, browY, pLerp);
    rightBrow.position.y = lerp(rightBrow.position.y, browY, pLerp);
    leftBrow.rotation.z = lerp(leftBrow.rotation.z, browTilt, pLerp);
    rightBrow.rotation.z = lerp(rightBrow.rotation.z, -browTilt, pLerp);
  }

  function dispose() {
    const geos = new Set();
    const mats = new Set();
    rootGroup.traverse((obj) => {
      if (obj.geometry) geos.add(obj.geometry);
      if (obj.material) {
        if (Array.isArray(obj.material)) obj.material.forEach((m) => mats.add(m));
        else mats.add(obj.material);
      }
    });
    geos.forEach((g) => g.dispose());
    mats.forEach((m) => m.dispose());
  }

  return {
    avatarGroup: rootGroup,
    applyStats,
    triggerOutfitCloud,
    update,
    dispose,
  };
}
