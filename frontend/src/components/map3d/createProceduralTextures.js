import * as THREE from "three";

function configureTexture(canvas, repeatX = 1, repeatY = 1) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.needsUpdate = true;
  return tex;
}

export function createWoodPlankTexture(
  baseHex = "#e2cba8",
  seamHex = "#c7ab82",
  repeatX = 3,
  repeatY = 3
) {
  const size = 512;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);

  const planks = 6;
  const plankH = size / planks;
  for (let i = 0; i < planks; i += 1) {
    const y = i * plankH;
    // Slight subtle tonal shift per plank
    ctx.fillStyle = i % 2 === 0 ? "rgba(255,255,255,0.06)" : "rgba(120,85,45,0.05)";
    ctx.fillRect(0, y, size, plankH);

    // Soft wood grain streaks
    ctx.strokeStyle = "rgba(130, 92, 50, 0.08)";
    ctx.lineWidth = 1.5;
    for (let g = 0; g < 6; g += 1) {
      const gy = y + 8 + ((g * 13 + i * 7) % (plankH - 14));
      ctx.beginPath();
      ctx.moveTo(0, gy);
      ctx.bezierCurveTo(size * 0.3, gy - 2, size * 0.7, gy + 2, size, gy);
      ctx.stroke();
    }

    // Plank horizontal seam
    ctx.fillStyle = seamHex;
    ctx.fillRect(0, y, size, 2);

    // Staggered vertical plank joint
    const jointX = ((i * 173 + 90) % (size - 80)) + 40;
    ctx.fillRect(jointX, y, 2, plankH);
  }

  return configureTexture(canvas, repeatX, repeatY);
}

export function createTileGridTexture(
  baseHex = "#f3f0e8",
  groutHex = "#d8d2c5",
  repeatX = 4,
  repeatY = 4,
  tilesPerSide = 4
) {
  const size = 512;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);

  const step = size / tilesPerSide;
  for (let r = 0; r < tilesPerSide; r += 1) {
    for (let c = 0; c < tilesPerSide; c += 1) {
      const shade = ((r + c) % 2 === 0 ? 0.03 : -0.025);
      ctx.fillStyle =
        shade > 0 ? "rgba(255,255,255,0.28)" : "rgba(100,95,85,0.035)";
      ctx.fillRect(c * step + 2, r * step + 2, step - 4, step - 4);
    }
  }

  ctx.fillStyle = groutHex;
  for (let i = 0; i <= tilesPerSide; i += 1) {
    const p = Math.round(i * step);
    ctx.fillRect(p, 0, 3, size);
    ctx.fillRect(0, p, size, 3);
  }

  return configureTexture(canvas, repeatX, repeatY);
}

export function createGymRubberTexture(repeatX = 4, repeatY = 6) {
  const size = 512;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");

  ctx.fillStyle = "#485260";
  ctx.fillRect(0, 0, size, size);

  const tiles = 4;
  const step = size / tiles;

  // Fine matte rubber speckles
  for (let i = 0; i < 900; i += 1) {
    const sx = (i * 97) % size;
    const sy = (i * 53 + Math.floor(i / 7) * 19) % size;
    ctx.fillStyle =
      i % 3 === 0 ? "rgba(255,255,255,0.06)" : "rgba(17,24,39,0.14)";
    ctx.fillRect(sx, sy, 2, 2);
  }

  // Subtle interlocking tile lines
  ctx.fillStyle = "rgba(17, 24, 39, 0.34)";
  for (let i = 0; i <= tiles; i += 1) {
    const p = Math.round(i * step);
    ctx.fillRect(p, 0, 2, size);
    ctx.fillRect(0, p, size, 2);
  }

  return configureTexture(canvas, repeatX, repeatY);
}

export function createWallPlasterTexture(baseHex = "#f5f5f5") {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);

  // Very delicate architectural plaster vertical & speckle grain
  for (let i = 0; i < 480; i += 1) {
    const x = (i * 73) % size;
    const y = (i * 41) % size;
    ctx.fillStyle =
      i % 2 === 0 ? "rgba(255,255,255,0.12)" : "rgba(0,0,0,0.032)";
    ctx.fillRect(x, y, 3, 2);
  }

  ctx.fillStyle = "rgba(0,0,0,0.025)";
  for (let x = 0; x < size; x += 64) {
    ctx.fillRect(x, 0, 1, size);
  }

  return configureTexture(canvas, 2, 1);
}

export function createCarpetTexture() {
  const size = 512;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");

  ctx.fillStyle = "#f4efe4";
  ctx.fillRect(0, 0, size, size);

  // Subtle Bauhaus geometric woven blocks in soft tones
  ctx.fillStyle = "#e8dfc9";
  ctx.fillRect(28, 28, size - 56, size - 56);

  ctx.fillStyle = "rgba(245, 196, 0, 0.38)";
  ctx.fillRect(54, 54, 150, 140);

  ctx.fillStyle = "rgba(29, 78, 216, 0.22)";
  ctx.fillRect(240, 220, 218, 236);

  ctx.strokeStyle = "#171717";
  ctx.lineWidth = 6;
  ctx.strokeRect(26, 26, size - 52, size - 52);

  return configureTexture(canvas, 1, 1);
}

export function createBlurredLibraryPanoramaTexture() {
  const w = 1024;
  const h = 512;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");

  // Warm soft cream library wall base
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, "#f5f0e4");
  grad.addColorStop(0.55, "#ede5d3");
  grad.addColorStop(1, "#dfd3bc");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Draw out-of-focus bookshelves & soft warm daylight windows with blur filter
  ctx.save();
  ctx.filter = "blur(9px)";

  const shelfColors = ["#d6be9b", "#ccb18b", "#dec9a8"];
  const mutedSpines = ["#cbbba0", "#b8c7d4", "#d9c69e", "#c9b3a7", "#bfc9ba"];

  for (let x = 24; x < w; x += 180) {
    if (x > 360 && x < 540) {
      // Soft tall daylight library window
      ctx.fillStyle = "#faf8f2";
      ctx.fillRect(x, 60, 140, 320);
      ctx.fillStyle = "rgba(255,255,255,0.65)";
      ctx.fillRect(x + 14, 76, 112, 288);
      continue;
    }

    // Bookshelf frame
    ctx.fillStyle = shelfColors[(x / 180) % shelfColors.length];
    ctx.fillRect(x, 70, 148, 360);

    // 4 soft shelves of muted book silhouettes
    for (let row = 0; row < 4; row += 1) {
      const sy = 90 + row * 82;
      ctx.fillStyle = "#bfa37a";
      ctx.fillRect(x + 10, sy + 56, 128, 10);
      for (let b = 0; b < 7; b += 1) {
        ctx.fillStyle = mutedSpines[(b + row) % mutedSpines.length];
        ctx.fillRect(x + 14 + b * 17, sy + 10 + (b % 3) * 4, 13, 46 - (b % 3) * 4);
      }
    }
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}
