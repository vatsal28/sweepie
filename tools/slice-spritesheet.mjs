#!/usr/bin/env node
/**
 * Sweepie Pixel-Art Sprite Sheet Slicer & Aligner
 *
 * Takes a 4x4 chroma-keyed sprite sheet PNG (green #00FF00 or magenta #FF00FF)
 * and outputs crisp, background-free, foot-aligned horizontal animation strips ready for Sweepie!
 *
 * Usage:
 *   node tools/slice-spritesheet.mjs <input.png> <outputDir> [--size 96] [--chroma green|magenta]
 */

import fs from 'node:fs';
import path from 'node:path';
import { PNG } from 'pngjs';

function isChromaKey(r, g, b, a, bg, mode) {
  if (a < 20) return true;
  if (mode === 'magenta') {
    const rbMin = Math.min(r, b);
    const excessMagenta = rbMin - g;
    if (r >= 150 && b >= 150 && excessMagenta >= 50) return true;
    // Also strip dark-magenta cast shadows (e.g. jump shadows on magenta key)
    if (r >= 95 && b >= 95 && g <= 65 && excessMagenta >= 45) return true;
    const dist = Math.hypot(r - bg.r, g - bg.g, b - bg.b);
    if (dist < 72 && excessMagenta >= 30) return true;
    return false;
  }
  // Default: pure chroma green detector (safe for non-green characters)
  const excessGreen = g - Math.max(r, b);
  if (g >= 140 && excessGreen >= 48) return true;
  const dist = Math.hypot(r - bg.r, g - bg.g, b - bg.b);
  if (dist < 68 && excessGreen >= 28) return true;
  return false;
}

function detectChromaMode(bg, explicitMode) {
  if (explicitMode === 'magenta' || explicitMode === 'green') return explicitMode;
  if (bg.r > 180 && bg.b > 180 && bg.g < 80) return 'magenta';
  return 'green';
}

function sampleBackground(png) {
  const pts = [
    [2, 2],
    [png.width - 3, 2],
    [2, png.height - 3],
    [png.width - 3, png.height - 3]
  ];
  let r = 0, g = 0, b = 0;
  for (const [x, y] of pts) {
    const idx = (y * png.width + x) * 4;
    r += png.data[idx];
    g += png.data[idx + 1];
    b += png.data[idx + 2];
  }
  return {
    r: Math.round(r / pts.length),
    g: Math.round(g / pts.length),
    b: Math.round(b / pts.length)
  };
}

function findGridCuts(png, bg, mode, axis, count = 4, rangeStart = 0, rangeEnd = null) {
  const len = axis === 'x' ? png.width : png.height;
  const otherStart = rangeStart;
  const otherEnd = rangeEnd ?? (axis === 'x' ? png.height : png.width);
  const density = new Int32Array(len);

  for (let i = 0; i < len; i++) {
    let fg = 0;
    for (let j = otherStart; j < otherEnd; j++) {
      const x = axis === 'x' ? i : j;
      const y = axis === 'x' ? j : i;
      const idx = (y * png.width + x) * 4;
      if (!isChromaKey(png.data[idx], png.data[idx + 1], png.data[idx + 2], png.data[idx + 3], bg, mode)) {
        fg++;
      }
    }
    density[i] = fg;
  }

  const cuts = [0];
  for (let k = 1; k < count; k++) {
    const ideal = Math.round((len * k) / count);
    const radius = Math.round(len * 0.06);
    const lo = Math.max(1, ideal - radius);
    const hi = Math.min(len - 2, ideal + radius);

    let minVal = Infinity;
    for (let p = lo; p <= hi; p++) {
      if (density[p] < minVal) minVal = density[p];
    }

    // Pick the midpoint of the widest contiguous run at minVal (dead-center of the empty gap)
    let bestStart = ideal;
    let bestLen = 0;
    let curStart = -1;
    for (let p = lo; p <= hi; p++) {
      if (density[p] === minVal) {
        if (curStart === -1) curStart = p;
        const runLen = p - curStart + 1;
        if (runLen > bestLen) {
          bestLen = runLen;
          bestStart = curStart;
        }
      } else {
        curStart = -1;
      }
    }
    cuts.push(Math.round(bestStart + (bestLen - 1) / 2));
  }
  cuts.push(len);
  return cuts;
}

function extractCleanCell(png, x0, y0, x1, y1, bg, mode) {
  const w = x1 - x0;
  const h = y1 - y0;
  const rgba = new Uint8Array(w * h * 4);
  const bgMask = new Uint8Array(w * h);

  // Copy pixels and mark strong chroma-key pixels
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const srcIdx = ((y0 + y) * png.width + (x0 + x)) * 4;
      const dstIdx = (y * w + x) * 4;
      const r = png.data[srcIdx];
      const g = png.data[srcIdx + 1];
      const b = png.data[srcIdx + 2];
      const a = png.data[srcIdx + 3];
      rgba[dstIdx] = r;
      rgba[dstIdx + 1] = g;
      rgba[dstIdx + 2] = b;
      rgba[dstIdx + 3] = a;

      if (isChromaKey(r, g, b, a, bg, mode)) {
        bgMask[y * w + x] = 1;
      }
    }
  }

  // Soft fringe expansion (1 pass) for anti-aliased chroma edge pixels touching background
  const fringe = new Uint8Array(w * h);
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const pos = y * w + x;
      if (bgMask[pos]) continue;
      const touchesBg =
        bgMask[pos - 1] || bgMask[pos + 1] || bgMask[pos - w] || bgMask[pos + w];
      if (!touchesBg) continue;

      const idx = pos * 4;
      const r = rgba[idx], g = rgba[idx + 1], b = rgba[idx + 2];
      if (mode === 'magenta') {
        const excess = Math.min(r, b) - g;
        if (excess >= 28 && r >= 100 && b >= 100) {
          fringe[pos] = 1;
        } else if (excess > 8) {
          const cap = Math.max(g, Math.round((r + b) * 0.35));
          rgba[idx] = Math.min(r, cap);
          rgba[idx + 2] = Math.min(b, cap);
        }
      } else {
        const excess = g - Math.max(r, b);
        if (excess >= 26 && g >= 95) {
          fringe[pos] = 1;
        } else if (excess > 8) {
          rgba[idx + 1] = Math.max(r, b);
        }
      }
    }
  }

  for (let i = 0; i < w * h; i++) {
    if (bgMask[i] || fringe[i]) {
      rgba[i * 4 + 3] = 0;
    }
  }

  // Second subtle despill pass on new outline boundary
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const pos = y * w + x;
      const idx = pos * 4;
      if (rgba[idx + 3] === 0) continue;
      const touchesTrans =
        rgba[(pos - 1) * 4 + 3] === 0 ||
        rgba[(pos + 1) * 4 + 3] === 0 ||
        rgba[(pos - w) * 4 + 3] === 0 ||
        rgba[(pos + w) * 4 + 3] === 0;
      if (touchesTrans) {
        const r = rgba[idx], g = rgba[idx + 1], b = rgba[idx + 2];
        if (mode === 'magenta') {
          if (Math.min(r, b) > g + 12) {
            rgba[idx] = Math.min(r, g + 12);
            rgba[idx + 2] = Math.min(b, g + 12);
          }
        } else if (g > Math.max(r, b) + 6) {
          rgba[idx + 1] = Math.max(r, b);
        }
      }
    }
  }

  // Remove tiny isolated stray dots (< 12 connected pixels)
  const visited = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const start = y * w + x;
      if (visited[start] || rgba[start * 4 + 3] === 0) continue;
      const queue = [start];
      visited[start] = 1;
      let head = 0;
      while (head < queue.length) {
        const cur = queue[head++];
        const cx = cur % w;
        const cy = (cur - cx) / w;
        const neighbors = [
          cx > 0 ? cur - 1 : -1,
          cx < w - 1 ? cur + 1 : -1,
          cy > 0 ? cur - w : -1,
          cy < h - 1 ? cur + w : -1
        ];
        for (const n of neighbors) {
          if (n >= 0 && !visited[n] && rgba[n * 4 + 3] > 0) {
            visited[n] = 1;
            queue.push(n);
          }
        }
      }
      let touchesSideBorder = false;
      for (const px of queue) {
        const cx = px % w;
        if (cx <= 1 || cx >= w - 2) {
          touchesSideBorder = true;
          break;
        }
      }
      if (queue.length < 8 || (touchesSideBorder && queue.length < 180)) {
        for (const px of queue) {
          rgba[px * 4 + 3] = 0;
        }
      }
    }
  }

  // Tight bounding box
  let minX = w, minY = h, maxX = -1, maxY = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (rgba[(y * w + x) * 4 + 3] > 0) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX < minX || maxY < minY) {
    return { w: 1, h: 1, rgba: new Uint8Array(4) };
  }

  const cw = maxX - minX + 1;
  const ch = maxY - minY + 1;
  const cropped = new Uint8Array(cw * ch * 4);
  for (let y = 0; y < ch; y++) {
    for (let x = 0; x < cw; x++) {
      const srcIdx = ((minY + y) * w + (minX + x)) * 4;
      const dstIdx = (y * cw + x) * 4;
      cropped[dstIdx] = rgba[srcIdx];
      cropped[dstIdx + 1] = rgba[srcIdx + 1];
      cropped[dstIdx + 2] = rgba[srcIdx + 2];
      cropped[dstIdx + 3] = rgba[srcIdx + 3];
    }
  }
  // Compute horizontal center of mass (ignores tiny sparkles/dust puffs for rock-steady centering)
  let sumX = 0;
  let countOpaque = 0;
  for (let y = 0; y < ch; y++) {
    for (let x = 0; x < cw; x++) {
      if (cropped[(y * cw + x) * 4 + 3] > 0) {
        sumX += x;
        countOpaque++;
      }
    }
  }
  const comX = countOpaque > 0 ? sumX / countOpaque : cw / 2;
  return { w: cw, h: ch, comX, rgba: cropped };
}

function renderAlignedFrame(cell, frameSize, scale) {
  const out = new Uint8Array(frameSize * frameSize * 4);
  const drawW = Math.max(1, Math.round(cell.w * scale));
  const drawH = Math.max(1, Math.round(cell.h * scale));
  const rawOffsetX = Math.round(frameSize / 2 - cell.comX * scale);
  const offsetX = Math.max(0, Math.min(frameSize - drawW, rawOffsetX));
  const bottomPad = Math.max(2, Math.round(frameSize * 0.04));
  const offsetY = Math.max(0, frameSize - bottomPad - drawH);

  // Nearest-neighbor crisp pixel sampling
  for (let dy = 0; dy < drawH; dy++) {
    const ty = offsetY + dy;
    if (ty < 0 || ty >= frameSize) continue;
    const sy = Math.min(cell.h - 1, Math.floor((dy + 0.5) / scale));
    for (let dx = 0; dx < drawW; dx++) {
      const tx = offsetX + dx;
      if (tx < 0 || tx >= frameSize) continue;
      const sx = Math.min(cell.w - 1, Math.floor((dx + 0.5) / scale));
      const srcIdx = (sy * cell.w + sx) * 4;
      if (cell.rgba[srcIdx + 3] < 128) continue;
      const dstIdx = (ty * frameSize + tx) * 4;
      out[dstIdx] = cell.rgba[srcIdx];
      out[dstIdx + 1] = cell.rgba[srcIdx + 1];
      out[dstIdx + 2] = cell.rgba[srcIdx + 2];
      out[dstIdx + 3] = 255;
    }
  }
  return out;
}

function writeStrip(frames, frameSize, outPath) {
  const png = new PNG({ width: frameSize * frames.length, height: frameSize });
  for (let f = 0; f < frames.length; f++) {
    const buf = frames[f];
    for (let y = 0; y < frameSize; y++) {
      for (let x = 0; x < frameSize; x++) {
        const srcIdx = (y * frameSize + x) * 4;
        const dstIdx = (y * png.width + (f * frameSize + x)) * 4;
        png.data[dstIdx] = buf[srcIdx];
        png.data[dstIdx + 1] = buf[srcIdx + 1];
        png.data[dstIdx + 2] = buf[srcIdx + 2];
        png.data[dstIdx + 3] = buf[srcIdx + 3];
      }
    }
  }
  fs.writeFileSync(outPath, PNG.sync.write(png));
}

function writeContactPreview(alignedCells, frameSize, outPath) {
  const png = new PNG({ width: frameSize * 4, height: frameSize * 4 });
  // Subtle dark/light checkerboard so transparency & edge halos are easy to verify
  for (let y = 0; y < png.height; y++) {
    for (let x = 0; x < png.width; x++) {
      const idx = (y * png.width + x) * 4;
      const dark = ((x >> 3) + (y >> 3)) % 2 === 0;
      const v = dark ? 44 : 62;
      png.data[idx] = v;
      png.data[idx + 1] = v;
      png.data[idx + 2] = v + 8;
      png.data[idx + 3] = 255;
    }
  }
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      const buf = alignedCells[r * 4 + c];
      for (let y = 0; y < frameSize; y++) {
        for (let x = 0; x < frameSize; x++) {
          const srcIdx = (y * frameSize + x) * 4;
          if (buf[srcIdx + 3] === 0) continue;
          const dstIdx = ((r * frameSize + y) * png.width + (c * frameSize + x)) * 4;
          png.data[dstIdx] = buf[srcIdx];
          png.data[dstIdx + 1] = buf[srcIdx + 1];
          png.data[dstIdx + 2] = buf[srcIdx + 2];
          png.data[dstIdx + 3] = 255;
        }
      }
    }
  }
  fs.writeFileSync(outPath, PNG.sync.write(png));
}

function main() {
  const args = process.argv.slice(2);
  if (args.length < 2) {
    console.error('Usage: node tools/slice-spritesheet.mjs <input.png> <outputDir> [--size 96]');
    process.exit(1);
  }
  const inputPath = args[0];
  const outputDir = args[1];
  const sizeFlagIdx = args.indexOf('--size');
  const frameSize = sizeFlagIdx >= 0 ? Number(args[sizeFlagIdx + 1]) || 96 : 96;
  const chromaFlagIdx = args.indexOf('--chroma');
  const explicitChroma = chromaFlagIdx >= 0 ? args[chromaFlagIdx + 1] : null;

  const rawBuf = fs.readFileSync(inputPath);
  const png = PNG.sync.read(rawBuf);
  const bg = sampleBackground(png);
  const mode = detectChromaMode(bg, explicitChroma);
  const yCuts = findGridCuts(png, bg, mode, 'y', 4);

  console.log(`Loaded ${inputPath} (${png.width}x${png.height}), bg=rgb(${bg.r},${bg.g},${bg.b}), chroma=${mode}`);
  console.log(`Grid Y cuts: ${yCuts.join(', ')}`);

  const rawCells = [];
  let maxDim = 1;
  for (let r = 0; r < 4; r++) {
    const xCuts = findGridCuts(png, bg, mode, 'x', 4, yCuts[r], yCuts[r + 1]);
    console.log(`  Row ${r} X cuts: ${xCuts.join(', ')}`);
    for (let c = 0; c < 4; c++) {
      const cell = extractCleanCell(png, xCuts[c], yCuts[r], xCuts[c + 1], yCuts[r + 1], bg, mode);
      rawCells.push(cell);
      maxDim = Math.max(maxDim, cell.w, cell.h);
    }
  }

  const usable = Math.round(frameSize * 0.88);
  const scale = usable / maxDim;
  const aligned = rawCells.map((cell) => renderAlignedFrame(cell, frameSize, scale));

  fs.mkdirSync(outputDir, { recursive: true });
  writeStrip(aligned.slice(0, 4), frameSize, path.join(outputDir, 'idle.png'));
  writeStrip(aligned.slice(4, 8), frameSize, path.join(outputDir, 'walk.png'));
  writeStrip(aligned.slice(8, 12), frameSize, path.join(outputDir, 'sweep.png'));
  writeStrip([aligned[0], aligned[3]], frameSize, path.join(outputDir, 'inspect.png'));
  writeStrip(aligned.slice(12, 14), frameSize, path.join(outputDir, 'celebrate.png'));
  writeStrip(aligned.slice(14, 16), frameSize, path.join(outputDir, 'sleep.png'));
  writeContactPreview(aligned, frameSize, path.join(outputDir, '_preview-contact.png'));

  console.log(`Sliced and foot-aligned 16 frames (${frameSize}x${frameSize}) into ${outputDir}`);
}

main();
