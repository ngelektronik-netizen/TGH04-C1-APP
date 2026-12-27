import { Player, TaktikAnimationFrame, TaktikPositionSlot } from '../types/football';

interface GifFrameInput {
  rgba: Uint8ClampedArray;
  delayCs: number; // Delay in 1/100th seconds (e.g. 10 = 100ms)
}

// Build a deterministic 256-color palette:
// 0..215 = 6x6x6 RGB cube
// 216..255 = Exact pitch, line, jersey, badge & grayscale stops for razor-sharp tactics graphics
const EXTRA_PALETTE: Array<[number, number, number]> = [
  [6, 78, 59],     // 216: #064e3b emerald-900
  [6, 95, 70],     // 217: #065f46 emerald-800
  [4, 120, 87],    // 218: #047857 emerald-700
  [5, 150, 105],   // 219: #059669 emerald-600
  [16, 185, 129],  // 220: #10b981 emerald-500
  [220, 38, 38],   // 221: #dc2626 red-600
  [185, 28, 28],   // 222: #b91c1c red-700
  [153, 27, 27],   // 223: #991b1b red-800
  [239, 68, 68],   // 224: #ef4444 red-500
  [15, 23, 42],    // 225: #0f172a slate-900
  [30, 41, 59],    // 226: #1e293b slate-800
  [51, 65, 85],    // 227: #334155 slate-700
  [245, 158, 11],  // 228: #f59e0b amber-500
  [251, 191, 36],  // 229: #fbbf24 amber-400
  [254, 240, 138], // 230: #fef08a yellow-200
  [255, 255, 255], // 231: pure white
  [0, 0, 0],       // 232: pure black
  [241, 245, 249], // 233: #f1f5f9
  [203, 213, 225], // 234: #cbd5e1
  [148, 163, 184], // 235: #94a3b8
  [22, 101, 52],   // 236: #166534
  [20, 83, 45],    // 237: #14532d
  [13, 94, 65],    // 238: stripe dark
  [18, 112, 77],   // 239: stripe light
];

const PALETTE: Array<[number, number, number]> = (() => {
  const pal: Array<[number, number, number]> = [];
  for (let r = 0; r < 6; r++) {
    for (let g = 0; g < 6; g++) {
      for (let b = 0; b < 6; b++) {
        pal.push([r * 51, g * 51, b * 51]);
      }
    }
  }
  for (const extra of EXTRA_PALETTE) {
    pal.push(extra);
  }
  while (pal.length < 256) {
    pal.push([0, 0, 0]);
  }
  return pal;
})();

function quantizePixelToIndex(r: number, g: number, b: number): number {
  // Fast nearest match checking custom tactical palette first for key saturated/pitch colors
  let bestIdx = 0;
  let bestDist = Infinity;

  // Check tactical stops (216..239)
  for (let i = 216; i < 240; i++) {
    const pr = PALETTE[i][0];
    const pg = PALETTE[i][1];
    const pb = PALETTE[i][2];
    const dr = r - pr;
    const dg = g - pg;
    const db = b - pb;
    const dist = dr * dr + dg * dg + db * db;
    if (dist < 196) return i;
    if (dist < bestDist) {
      bestDist = dist;
      bestIdx = i;
    }
  }

  // O(1) lookup in 6x6x6 cube
  const ri = Math.min(5, Math.max(0, Math.round(r / 51)));
  const gi = Math.min(5, Math.max(0, Math.round(g / 51)));
  const bi = Math.min(5, Math.max(0, Math.round(b / 51)));
  const cubeIdx = ri * 36 + gi * 6 + bi;
  const cr = PALETTE[cubeIdx][0];
  const cg = PALETTE[cubeIdx][1];
  const cb = PALETTE[cubeIdx][2];
  const cDist = (r - cr) * (r - cr) + (g - cg) * (g - cg) + (b - cb) * (b - cb);

  return cDist < bestDist ? cubeIdx : bestIdx;
}

function lzwEncode(indices: Uint8Array, minCodeSize = 8): Uint8Array {
  const clearCode = 1 << minCodeSize;
  const eoiCode = clearCode + 1;

  const outBytes: number[] = [];
  let bitBuffer = 0;
  let bitCount = 0;

  const writeBits = (code: number, size: number) => {
    bitBuffer |= code << bitCount;
    bitCount += size;
    while (bitCount >= 8) {
      outBytes.push(bitBuffer & 0xff);
      bitBuffer >>>= 8;
      bitCount -= 8;
    }
  };

  let codeSize = minCodeSize + 1;
  let nextCode = eoiCode + 1;
  // Dictionary maps 32-bit key ((prefix << 12) | suffix) -> code
  let dict = new Map<number, number>();

  const resetDict = () => {
    dict = new Map<number, number>();
    codeSize = minCodeSize + 1;
    nextCode = eoiCode + 1;
  };

  writeBits(clearCode, codeSize);

  if (indices.length === 0) {
    writeBits(eoiCode, codeSize);
    if (bitCount > 0) outBytes.push(bitBuffer & 0xff);
    return new Uint8Array(outBytes);
  }

  let prefix = indices[0];

  for (let i = 1; i < indices.length; i++) {
    const k = indices[i];
    const key = (prefix << 12) | k;
    const hit = dict.get(key);
    if (hit !== undefined) {
      prefix = hit;
    } else {
      writeBits(prefix, codeSize);
      if (nextCode < 4096) {
        dict.set(key, nextCode++);
        if (nextCode > 1 << codeSize && codeSize < 12) {
          codeSize++;
        }
      } else {
        writeBits(clearCode, codeSize);
        resetDict();
      }
      prefix = k;
    }
  }

  writeBits(prefix, codeSize);
  writeBits(eoiCode, codeSize);
  if (bitCount > 0) {
    outBytes.push(bitBuffer & 0xff);
  }

  return new Uint8Array(outBytes);
}

export function encodeGif89a(
  width: number,
  height: number,
  frames: GifFrameInput[]
): Blob {
  const bytes: number[] = [];

  const pushStr = (s: string) => {
    for (let i = 0; i < s.length; i++) {
      bytes.push(s.charCodeAt(i));
    }
  };

  const pushU16 = (v: number) => {
    bytes.push(v & 0xff, (v >> 8) & 0xff);
  };

  // 1. Header
  pushStr('GIF89a');

  // 2. Logical Screen Descriptor
  pushU16(width);
  pushU16(height);
  bytes.push(0xf7); // Global color table = 1, color res = 7, sort = 0, size = 7 (2^(7+1) = 256)
  bytes.push(0x00); // Background color index
  bytes.push(0x00); // Pixel aspect ratio

  // 3. Global Color Table (256 * 3 bytes)
  for (let i = 0; i < 256; i++) {
    const [r, g, b] = PALETTE[i];
    bytes.push(r, g, b);
  }

  // 4. Netscape 2.0 Application Extension (infinite loop)
  bytes.push(0x21, 0xff, 0x0b);
  pushStr('NETSCAPE2.0');
  bytes.push(0x03, 0x01, 0x00, 0x00, 0x00);

  // 5. Image Frames
  const pixelIndices = new Uint8Array(width * height);
  for (const frame of frames) {
    // Graphic Control Extension
    bytes.push(0x21, 0xf9, 0x04);
    bytes.push(0x00); // Disposal none, no transparency
    pushU16(Math.max(2, Math.round(frame.delayCs)));
    bytes.push(0x00); // Transparent index
    bytes.push(0x00); // Block terminator

    // Image Descriptor
    bytes.push(0x2c);
    pushU16(0);
    pushU16(0);
    pushU16(width);
    pushU16(height);
    bytes.push(0x00); // No local color table

    // Quantize RGBA -> 256 palette indices
    const rgba = frame.rgba;
    for (let p = 0, j = 0; p < pixelIndices.length; p++, j += 4) {
      pixelIndices[p] = quantizePixelToIndex(rgba[j], rgba[j + 1], rgba[j + 2]);
    }

    const minCodeSize = 8;
    bytes.push(minCodeSize);
    const lzwData = lzwEncode(pixelIndices, minCodeSize);

    // Sub-blocks up to 255 bytes
    for (let offset = 0; offset < lzwData.length; offset += 255) {
      const len = Math.min(255, lzwData.length - offset);
      bytes.push(len);
      for (let k = 0; k < len; k++) {
        bytes.push(lzwData[offset + k]);
      }
    }
    bytes.push(0x00); // Data end
  }

  // 6. GIF Trailer
  bytes.push(0x3b);

  return new Blob([new Uint8Array(bytes)], { type: 'image/gif' });
}

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

export async function renderTaktikSequenceToGif(params: {
  frames: TaktikAnimationFrame[];
  baseSlots: TaktikPositionSlot[];
  players: Player[];
  formationName: string;
  speedMultiplier?: number;
}): Promise<Blob> {
  const { frames, baseSlots, players, formationName, speedMultiplier = 1 } = params;
  const width = 390;
  const height = 520;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    throw new Error('Canvas 2D nicht verfügbar');
  }

  const drawBoardFrame = (
    interpPositions: Array<{ slot: TaktikPositionSlot; x: number; y: number }>,
    ballPos: { x: number; y: number },
    trails: Array<{ x1: number; y1: number; x2: number; y2: number; isBall?: boolean }>,
    sceneLabel: string,
    sceneNumber: number,
    totalScenes: number
  ) => {
    // Grass stripes
    const stripes = 10;
    const stripeH = height / stripes;
    for (let i = 0; i < stripes; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#065f46' : '#047857';
      ctx.fillRect(0, i * stripeH, width, stripeH + 1);
    }

    // White pitch lines
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.strokeRect(18, 18, width - 36, height - 36);

    // Center line & circle
    ctx.beginPath();
    ctx.moveTo(18, height / 2);
    ctx.lineTo(width - 18, height / 2);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(width / 2, height / 2, 42, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(width / 2, height / 2, 3, 0, Math.PI * 2);
    ctx.fill();

    // Top penalty area
    ctx.strokeRect(width * 0.25, 18, width * 0.5, 66);
    ctx.strokeRect(width * 0.36, 18, width * 0.28, 24);

    // Bottom penalty area
    ctx.strokeRect(width * 0.25, height - 84, width * 0.5, 66);
    ctx.strokeRect(width * 0.36, height - 42, width * 0.28, 24);

    ctx.beginPath();
    ctx.arc(width / 2, height - 48, 3, 0, Math.PI * 2);
    ctx.fill();

    // Motion trails
    for (const tr of trails) {
      const dist = Math.hypot(tr.x2 - tr.x1, tr.y2 - tr.y1);
      if (dist < 1.5) continue;
      ctx.save();
      ctx.setLineDash([5, 4]);
      ctx.strokeStyle = tr.isBall ? '#fef08a' : '#fbbf24';
      ctx.lineWidth = tr.isBall ? 2.5 : 2;
      ctx.beginPath();
      ctx.moveTo((tr.x1 / 100) * width, (tr.y1 / 100) * height);
      ctx.lineTo((tr.x2 / 100) * width, (tr.y2 / 100) * height);
      ctx.stroke();
      ctx.restore();
    }

    // Header badge inside GIF
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(24, 24, width - 48, 24);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(`TG Hilgen 04 · ${formationName}`, 32, 36);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#fbbf24';
    ctx.fillText(`Szene ${sceneNumber}/${totalScenes}: ${sceneLabel}`, width - 32, 36);

    // Draw players
    for (const item of interpPositions) {
      const px = (item.x / 100) * width;
      const py = (item.y / 100) * height;
      const assigned = players.find((p) => p.id === item.slot.assignedPlayerId);

      // Outer white ring + red jersey circle
      ctx.beginPath();
      ctx.arc(px, py, 16, 0, Math.PI * 2);
      ctx.fillStyle = assigned ? '#dc2626' : '#1e293b';
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();

      // Number / Role text inside circle
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 11px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(assigned ? `#${assigned.number}` : item.slot.role || 'POS', px, py);

      // Label tag underneath
      const tag = assigned ? `${assigned.firstName}` : item.slot.role || 'Frei';
      ctx.font = 'bold 10px sans-serif';
      const tw = Math.min(72, ctx.measureText(tag).width + 10);
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(px - tw / 2, py + 18, tw, 14);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(tag, px, py + 25);
    }

    // Draw soccer ball
    const bx = (ballPos.x / 100) * width;
    const by = (ballPos.y / 100) * height;
    ctx.beginPath();
    ctx.arc(bx, by, 9, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#0f172a';
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(bx, by, 3.5, 0, Math.PI * 2);
    ctx.fillStyle = '#0f172a';
    ctx.fill();
  };

  const getFrameSlotPos = (frame: TaktikAnimationFrame, slot: TaktikPositionSlot) => {
    const found = frame.positions.find((p) => p.slotId === slot.id);
    return found ? { x: found.x, y: found.y } : { x: slot.x, y: slot.y };
  };

  const gifFrames: GifFrameInput[] = [];
  const safeFrames = frames.length > 0 ? frames : [];

  for (let i = 0; i < safeFrames.length; i++) {
    const fromFrame = safeFrames[i];
    const toFrame = safeFrames[(i + 1) % safeFrames.length];

    const fromBall = fromFrame.ball || { x: 50, y: 50 };
    const toBall = toFrame.ball || { x: 50, y: 50 };

    const trails: Array<{ x1: number; y1: number; x2: number; y2: number; isBall?: boolean }> =
      baseSlots.map((slot) => {
        const p1 = getFrameSlotPos(fromFrame, slot);
        const p2 = getFrameSlotPos(toFrame, slot);
        return { x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y };
      });
    trails.push({ x1: fromBall.x, y1: fromBall.y, x2: toBall.x, y2: toBall.y, isBall: true });

    // Hold keyframe briefly (45cs = 0.45s scaled by speed)
    const holdDelayCs = Math.max(12, Math.round(45 / speedMultiplier));
    const exactPositions = baseSlots.map((slot) => ({
      slot,
      ...getFrameSlotPos(fromFrame, slot),
    }));
    drawBoardFrame(exactPositions, fromBall, trails, fromFrame.label, i + 1, safeFrames.length);
    gifFrames.push({
      rgba: ctx.getImageData(0, 0, width, height).data,
      delayCs: holdDelayCs,
    });

    // Smoothly interpolate 7 sub-frames to next scene
    if (safeFrames.length > 1) {
      const steps = 7;
      const stepDelayCs = Math.max(
        4,
        Math.round(((fromFrame.durationMs || 1100) / speedMultiplier / steps) / 10)
      );
      for (let s = 1; s <= steps; s++) {
        const eased = easeInOutCubic(s / (steps + 1));
        const interp = baseSlots.map((slot) => {
          const p1 = getFrameSlotPos(fromFrame, slot);
          const p2 = getFrameSlotPos(toFrame, slot);
          return {
            slot,
            x: p1.x + (p2.x - p1.x) * eased,
            y: p1.y + (p2.y - p1.y) * eased,
          };
        });
        const interpBall = {
          x: fromBall.x + (toBall.x - fromBall.x) * eased,
          y: fromBall.y + (toBall.y - fromBall.y) * eased,
        };
        drawBoardFrame(
          interp,
          interpBall,
          trails,
          `${fromFrame.label} → ${toFrame.label}`,
          i + 1,
          safeFrames.length
        );
        gifFrames.push({
          rgba: ctx.getImageData(0, 0, width, height).data,
          delayCs: stepDelayCs,
        });
      }
    }
  }

  return encodeGif89a(width, height, gifFrames);
}
