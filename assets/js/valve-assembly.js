/**
 * JMCP — Realistic 3D Part-by-Part & Packing Assembly Renderer
 * - One-time assembly animation on load and configuration updates (no endless loop)
 * - Explore Part toggle to expand/inspect all parts & packing stacks in 3D space
 * - Full 360-degree multi-axis gimbal-free orbit, mouse wheel zoom, phone 2-finger pinch zoom & UI zoom buttons
 * - Dynamic physical geometry adaptation for all 8 configuration fields (size, config, ends, seal, alloy, pressure, option, series)
 * - Automatic changed-part enlargement (+26%), X-ray body reveal for internal seals, and CAD size/necessity callout pins
 */
(function (global) {
  const BASE_MATS = {
    ss316: { rgb: [192, 202, 214], ambient: 0.34, diff: 0.56, spec: 1.05, shininess: 48, metal: 0.9 },
    machined: { rgb: [228, 235, 242], ambient: 0.36, diff: 0.54, spec: 1.35, shininess: 76, metal: 0.98 },
    castDark: { rgb: [126, 138, 154], ambient: 0.3, diff: 0.62, spec: 0.58, shininess: 26, metal: 0.65 },
    boreDark: { rgb: [34, 40, 50], ambient: 0.22, diff: 0.35, spec: 0.16, shininess: 14, metal: 0.2 },
    carbide: { rgb: [64, 72, 86], ambient: 0.26, diff: 0.55, spec: 1.1, shininess: 64, metal: 0.9 },
    bronze: { rgb: [204, 148, 66], ambient: 0.32, diff: 0.62, spec: 0.96, shininess: 42, metal: 0.85 },
    ptfe: { rgb: [244, 247, 250], ambient: 0.58, diff: 0.44, spec: 0.16, shininess: 14, metal: 0.05 },
    devlon: { rgb: [26, 94, 186], ambient: 0.42, diff: 0.58, spec: 0.44, shininess: 28, metal: 0.18 },
    peek: { rgb: [196, 150, 88], ambient: 0.44, diff: 0.54, spec: 0.36, shininess: 24, metal: 0.14 },
    grafoil: { rgb: [42, 48, 58], ambient: 0.26, diff: 0.52, spec: 0.42, shininess: 24, metal: 0.35 },
    viton: { rgb: [28, 33, 41], ambient: 0.24, diff: 0.5, spec: 0.3, shininess: 18, metal: 0.1 },
    blueCoat: { rgb: [14, 76, 198], ambient: 0.32, diff: 0.64, spec: 0.6, shininess: 34, metal: 0.35 },
    inspectSelect: { rgb: [0, 82, 235], ambient: 0.48, diff: 0.58, spec: 0.96, shininess: 48, metal: 0.62 },
    configChanged: { rgb: [242, 108, 18], ambient: 0.48, diff: 0.62, spec: 1.0, shininess: 48, metal: 0.62 },
  };

  // Alloy tint overrides for metallic parts when user changes Body Alloy Material
  const ALLOY_RGB = {
    SS: [192, 202, 214],
    SSL: [206, 214, 224],
    HC: [158, 162, 152],
    M: [204, 188, 152],
    "625": [172, 182, 196],
    "825": [182, 188, 198],
    MO: [184, 198, 212],
    DX: [168, 186, 204],
  };

  const SIZE_SCALES = {
    "125": 0.78,
    "25": 0.86,
    "375": 0.94,
    "50": 1.0,
    "75": 1.1,
    "100": 1.2,
    "181": 0.94,
    "200": 1.02,
    "206": 1.04,
    "256": 1.12,
    "300": 1.18,
    "312": 1.2,
    "400": 1.26,
    "600": 1.34,
    "800": 1.42,
  };

  const PRESSURE_SCALES = {
    "10K": 1.2,
    "2500": 1.22,
    "6K": 1.08,
    "1500": 1.12,
    "5K": 1.04,
    "900": 1.05,
    "800": 1.0,
    "600": 0.98,
    "3K": 0.92,
    "300": 0.92,
    "150": 0.86,
  };

  const FLANGE_CONFIG_SCALES = {
    MF50: 0.88,
    MF75: 0.95,
    MF100: 1.02,
    MF150: 1.1,
    MF200: 1.18,
    MF250: 1.24,
    MF300: 1.3,
  };

  const MIN_ZOOM = 0.55;
  const MAX_ZOOM = 2.4;

  function clampZoom(z) {
    return Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, z));
  }

  // Screen-space 3x3 rotation matrix helpers (zero gimbal lock across 360 deg)
  function mulMat3(a, b) {
    return [
      a[0] * b[0] + a[1] * b[3] + a[2] * b[6],
      a[0] * b[1] + a[1] * b[4] + a[2] * b[7],
      a[0] * b[2] + a[1] * b[5] + a[2] * b[8],
      a[3] * b[0] + a[4] * b[3] + a[5] * b[6],
      a[3] * b[1] + a[4] * b[4] + a[5] * b[7],
      a[3] * b[2] + a[4] * b[5] + a[5] * b[8],
      a[6] * b[0] + a[7] * b[3] + a[8] * b[6],
      a[6] * b[1] + a[7] * b[4] + a[8] * b[7],
      a[6] * b[2] + a[7] * b[5] + a[8] * b[8],
    ];
  }

  function rotYMat(a) {
    const c = Math.cos(a), s = Math.sin(a);
    return [c, 0, s, 0, 1, 0, -s, 0, c];
  }

  function rotXMat(a) {
    const c = Math.cos(a), s = Math.sin(a);
    return [1, 0, 0, 0, c, -s, 0, s, c];
  }

  function applyMat3(m, p) {
    return [
      m[0] * p[0] + m[1] * p[1] + m[2] * p[2],
      m[3] * p[0] + m[4] * p[1] + m[5] * p[2],
      m[6] * p[0] + m[7] * p[1] + m[8] * p[2],
    ];
  }

  function defaultIsoMatrix() {
    return mulMat3(rotXMat(0.32), rotYMat(-0.54));
  }

  function rotatePointAround(p, rx, ry, rz) {
    let v = [p[0], p[1], p[2]];
    if (rx) {
      const cx = Math.cos(rx), sx = Math.sin(rx);
      v = [v[0], v[1] * cx - v[2] * sx, v[1] * sx + v[2] * cx];
    }
    if (ry) {
      const cy = Math.cos(ry), sy = Math.sin(ry);
      v = [v[0] * cy + v[2] * sy, v[1], -v[0] * sy + v[2] * cy];
    }
    if (rz) {
      const cz = Math.cos(rz), sz = Math.sin(rz);
      v = [v[0] * cz - v[1] * sz, v[0] * sz + v[1] * cz, v[2]];
    }
    return v;
  }

  function subVec(a, b) {
    return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  }

  function cross(a, b) {
    return [
      a[1] * b[2] - a[2] * b[1],
      a[2] * b[0] - a[0] * b[2],
      a[0] * b[1] - a[1] * b[0],
    ];
  }

  function normalize(v) {
    const len = Math.hypot(v[0], v[1], v[2]) || 1;
    return [v[0] / len, v[1] / len, v[2] / len];
  }

  function dot(a, b) {
    return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  }

  function easeOutCubic(t) {
    const c = Math.max(0, Math.min(1, t));
    return 1 - Math.pow(1 - c, 3);
  }

  function partOffset(tGlobal, idx, totalParts, ex, ey, ez) {
    const slot = 1 / Math.max(1, totalParts);
    const start = idx * slot * 0.82;
    const span = Math.max(0.22, slot * 1.4);
    const u = easeOutCubic((tGlobal - start) / span);
    const inv = 1 - u;
    return [ex * inv, ey * inv, ez * inv];
  }

  function activeSlotIndex(tGlobal, totalParts) {
    if (tGlobal >= 0.995) return -1;
    const slot = 1 / Math.max(1, totalParts);
    let best = 0;
    for (let i = 0; i < totalParts; i++) {
      const start = i * slot * 0.82;
      if (tGlobal >= start) best = i;
    }
    return best;
  }

  function toAxisPoint(axis, radialU, radialV, along) {
    if (axis === "y") return [radialU, along, -radialV];
    if (axis === "x") return [along, radialU, radialV];
    return [radialU, radialV, along];
  }

  function pushBox(faces, cx, cy, cz, w, h, d, matKey, partIdx, smooth = false) {
    const hw = w / 2, hh = h / 2, hd = d / 2;
    const v = [
      [cx - hw, cy - hh, cz - hd],
      [cx + hw, cy - hh, cz - hd],
      [cx + hw, cy + hh, cz - hd],
      [cx - hw, cy + hh, cz - hd],
      [cx - hw, cy - hh, cz + hd],
      [cx + hw, cy - hh, cz + hd],
      [cx + hw, cy + hh, cz + hd],
      [cx - hw, cy + hh, cz + hd],
    ];
    const quads = [
      [4, 5, 6, 7],
      [1, 0, 3, 2],
      [7, 6, 2, 3],
      [0, 1, 5, 4],
      [5, 1, 2, 6],
      [0, 4, 7, 3],
    ];
    for (const q of quads) {
      faces.push({ pts: q.map((i) => v[i]), matKey, partIdx, smooth });
    }
  }

  function pushRotBox(faces, cx, cy, cz, w, h, d, rx, ry, rz, matKey, partIdx) {
    const tmp = [];
    pushBox(tmp, 0, 0, 0, w, h, d, matKey, partIdx, false);
    for (const f of tmp) {
      f.pts = f.pts.map((p) => {
        const rp = rotatePointAround(p, rx, ry, rz);
        return [rp[0] + cx, rp[1] + cy, rp[2] + cz];
      });
      faces.push(f);
    }
  }

  function pushLathe(faces, profile, cx, cy, cz, axis, segs, matKey, partIdx, closedStart = true, closedEnd = true, smooth = true) {
    const rings = [];
    for (let j = 0; j < profile.length; j++) {
      const [r, along] = profile[j];
      const ring = [];
      const rad = Math.max(0.01, r);
      for (let i = 0; i < segs; i++) {
        const ang = (i / segs) * Math.PI * 2 + (segs <= 8 ? Math.PI / segs : 0);
        const pt = toAxisPoint(axis, Math.cos(ang) * rad, Math.sin(ang) * rad, along);
        ring.push([cx + pt[0], cy + pt[1], cz + pt[2]]);
      }
      rings.push(ring);
    }

    for (let j = 0; j < rings.length - 1; j++) {
      const rA = rings[j], rB = rings[j + 1];
      for (let i = 0; i < segs; i++) {
        const next = (i + 1) % segs;
        faces.push({ pts: [rA[i], rA[next], rB[next], rB[i]], matKey, partIdx, smooth });
      }
    }

    if (closedStart && profile[0][0] > 0.2) {
      faces.push({ pts: [...rings[0]].reverse(), matKey, partIdx, smooth: false });
    }
    const lastIdx = rings.length - 1;
    if (closedEnd && profile[lastIdx][0] > 0.2) {
      faces.push({ pts: rings[lastIdx], matKey, partIdx, smooth: false });
    }
  }

  function pushCyl(faces, cx, cy, cz, rBottom, rTop, len, axis, segs, matKey, partIdx, smooth = true) {
    const half = len / 2;
    pushLathe(faces, [[rBottom, -half], [rTop, half]], cx, cy, cz, axis, segs, matKey, partIdx, true, true, smooth);
  }

  function pushThreadedShaft(faces, cx, cy, cz, rad, len, grooves, axis, matKey, partIdx) {
    const profile = [];
    const half = len / 2;
    const step = len / Math.max(4, grooves * 2);
    for (let k = 0; k <= grooves * 2; k++) {
      const r = k % 2 === 0 ? rad : rad * 0.76;
      profile.push([r, -half + k * step]);
    }
    pushLathe(faces, profile, cx, cy, cz, axis, 20, matKey, partIdx, true, true, true);
  }

  /**
   * Renders an end port adapter/connector tuned to port gender (FF/MM/MF/OD) & connection standard (N/BT/BP/SW/BW/O).
   * Ensures every change to selector #2 (Body/Port Config), #3 (Size), or #5 (End Connection) visibly alters 3D end geometry.
   */
  function pushConfiguredEndPort(faces, cx, cy, cz, dirSign, axis, isMale, connCode, rOuter, rBore, len, partIdx, pScale) {
    const c = String(connCode || "N").toUpperCase();
    const isOD = c === "O" || c === "OD";
    const isSW = c === "SW";
    const isBW = c === "BW";
    const isBP = c === "BP";
    const pPos = (d) => toAxisPoint(axis, 0, 0, dirSign * d);

    if (isOD) {
      // Twin-ferrule Tube OD compression nut & exposed ferrule cones
      pushCyl(faces, cx, cy, cz, rOuter * 0.92, rOuter * 0.92, len * 0.65, axis, 6, "castDark", partIdx, false);
      const nutOff = pPos(len * 0.45);
      pushCyl(faces, cx + nutOff[0], cy + nutOff[1], cz + nutOff[2], rOuter * 0.88, rOuter * 0.88, len * 0.55, axis, 6, "blueCoat", partIdx, false);
      const ferOff = pPos(len * 0.14);
      pushTorus(faces, cx + ferOff[0], cy + ferOff[1], cz + ferOff[2], rBore * 1.18, 2.8, axis, 18, 6, "machined", partIdx);
      const boreOff = pPos(len * 0.74);
      pushCyl(faces, cx + boreOff[0], cy + boreOff[1], cz + boreOff[2], rBore * 0.88, rBore * 0.88, 3.5, axis, 16, "boreDark", partIdx, false);
      return;
    }

    if (isSW) {
      // Smooth cylindrical socket-weld hub (round outer sleeve + stepped socket bore)
      const rad = rOuter * (0.98 + (pScale - 1) * 0.35);
      pushCyl(faces, cx, cy, cz, rad, rad, len * 1.05, axis, 24, "castDark", partIdx, true);
      const lipOff = pPos(len * 0.46);
      pushAnnulus(faces, cx + lipOff[0], cy + lipOff[1], cz + lipOff[2], rad, rBore * 1.08, 6, axis, "machined", partIdx);
      const boreOff = pPos(len * 0.54);
      pushCyl(faces, cx + boreOff[0], cy + boreOff[1], cz + boreOff[2], rBore * 1.06, rBore * 1.06, 4, axis, 18, "boreDark", partIdx, false);
      return;
    }

    if (isBW) {
      // Smooth beveled 37.5-degree V-prep butt-weld pup end
      const baseR = rOuter * 0.95;
      const tipR = Math.max(rBore * 1.18, baseR * 0.78);
      const off1 = pPos(-len * 0.1);
      pushCyl(faces, cx + off1[0], cy + off1[1], cz + off1[2], baseR, baseR, len * 0.72, axis, 24, "ss316", partIdx, true);
      const off2 = pPos(len * 0.42);
      const rStart = dirSign > 0 ? baseR : tipR;
      const rEnd = dirSign > 0 ? tipR : baseR;
      pushCyl(faces, cx + off2[0], cy + off2[1], cz + off2[2], rStart, rEnd, len * 0.42, axis, 24, "machined", partIdx, true);
      const boreOff = pPos(len * 0.64);
      pushCyl(faces, cx + boreOff[0], cy + boreOff[1], cz + boreOff[2], rBore, rBore, 4, axis, 18, "boreDark", partIdx, false);
      return;
    }

    // Threaded Ports: Male protruding pipe nipple vs Female recessed socket hex
    if (isMale) {
      const hexOff = pPos(-len * 0.14);
      pushCyl(faces, cx + hexOff[0], cy + hexOff[1], cz + hexOff[2], rOuter, rOuter, len * 0.56, axis, 6, "castDark", partIdx, false);
      const threadOff = pPos(len * 0.52);
      const threadRad = Math.max(rBore * 1.28, rOuter * 0.64);
      pushThreadedShaft(faces, cx + threadOff[0], cy + threadOff[1], cz + threadOff[2], threadRad, len * 0.84, 6, axis, "machined", partIdx);
      if (isBP) {
        const sealOff = pPos(len * 0.18);
        pushAnnulus(faces, cx + sealOff[0], cy + sealOff[1], cz + sealOff[2], rOuter * 0.94, threadRad, 3.5, axis, "bronze", partIdx);
      }
      const boreOff = pPos(len * 0.95);
      pushCyl(faces, cx + boreOff[0], cy + boreOff[1], cz + boreOff[2], rBore * 0.9, rBore * 0.9, 3.5, axis, 16, "boreDark", partIdx, false);
    } else {
      const rad = rOuter * (1.04 + (pScale - 1) * 0.28);
      pushCyl(faces, cx, cy, cz, rad, rad, len, axis, 6, "castDark", partIdx, false);
      if (isBP) {
        const faceOff = pPos(len * 0.46);
        pushAnnulus(faces, cx + faceOff[0], cy + faceOff[1], cz + faceOff[2], rad * 0.95, rBore * 1.22, 4, axis, "bronze", partIdx);
      }
      const collarOff = pPos(len * 0.52);
      pushCyl(faces, cx + collarOff[0], cy + collarOff[1], cz + collarOff[2], rBore * 1.15, rBore * 1.15, 4.5, axis, 16, "boreDark", partIdx, false);
    }
  }

  function resolvePortGenders(configCode, style) {
    const cfg = String(configCode || "FF").toUpperCase();
    const st = String(style || "").toLowerCase();
    if (cfg === "OD" || cfg === "SOD" || cfg === "AOD" || cfg === "O" || st.includes("od")) {
      return { leftMale: false, rightMale: false, leftOD: true, rightOD: true };
    }
    if (cfg === "MM" || cfg === "AMM") return { leftMale: true, rightMale: true, leftOD: false, rightOD: false };
    if (cfg === "MF") return { leftMale: true, rightMale: false, leftOD: false, rightOD: false };
    return { leftMale: false, rightMale: false, leftOD: false, rightOD: false };
  }

  function pushFlangeRing(faces, cx, cy, cz, rOuter, rBore, thick, axis, matKey, matBoreKey, partIdx, isRJ = false, boltCount = 8) {
    const h = thick / 2;
    const rf = thick * 0.16;
    const rRaised = (rOuter + rBore) * 0.58;
    const profile = isRJ
      ? [
          [rBore, -h],
          [rOuter, -h],
          [rOuter, h * 0.65],
          [rRaised, h * 0.65],
          [rRaised, h + rf],
          [(rRaised + rBore) * 0.55, h + rf],
          [(rRaised + rBore) * 0.51, h + rf * 0.35],
          [(rRaised + rBore) * 0.45, h + rf],
          [rBore, h + rf],
          [rBore, -h],
        ]
      : [
          [rBore, -h],
          [rOuter, -h],
          [rOuter, h * 0.72],
          [rRaised, h * 0.72],
          [rRaised, h + rf],
          [rBore, h + rf],
          [rBore, -h],
        ];
    const segs = 32;
    const rings = profile.map(([r, along]) => {
      const arr = [];
      for (let i = 0; i < segs; i++) {
        const ang = (i / segs) * Math.PI * 2;
        const p = toAxisPoint(axis, Math.cos(ang) * r, Math.sin(ang) * r, along);
        arr.push([cx + p[0], cy + p[1], cz + p[2]]);
      }
      return arr;
    });
    const innerStep = profile.length - 2;
    for (let j = 0; j < rings.length - 1; j++) {
      const rA = rings[j], rB = rings[j + 1];
      const isInner = j === innerStep;
      for (let i = 0; i < segs; i++) {
        const next = (i + 1) % segs;
        faces.push({
          pts: [rA[i], rA[next], rB[next], rB[i]],
          matKey: isInner ? matBoreKey : matKey,
          partIdx,
          smooth: j === 1 || j === 3 || isInner,
        });
      }
    }
    const pitchR = (rOuter + rRaised) * 0.52;
    if (rOuter >= 44) {
      for (let b = 0; b < boltCount; b++) {
        const ang = (b / boltCount) * Math.PI * 2 + Math.PI / boltCount;
        const bp = toAxisPoint(axis, Math.cos(ang) * pitchR, Math.sin(ang) * pitchR, h * 0.75);
        pushCyl(faces, cx + bp[0], cy + bp[1], cz + bp[2], 3.4, 3.4, 2.5, axis, 8, matBoreKey, partIdx, false);
      }
      const serrationR = (rRaised + rBore) * 0.5;
      const serOff = toAxisPoint(axis, 0, 0, h + rf + 0.3);
      pushTorus(faces, cx + serOff[0], cy + serOff[1], cz + serOff[2], serrationR, 0.85, axis, 24, 4, "castDark", partIdx);
    }
  }

  function pushAnnulus(faces, cx, cy, cz, rOuter, rInner, thick, axis, matKey, partIdx) {
    const h = thick / 2;
    const profile = [
      [rInner, -h],
      [rOuter, -h],
      [rOuter, h],
      [rInner, h],
      [rInner, -h],
    ];
    const segs = 30;
    const rings = profile.map(([r, along]) => {
      const arr = [];
      for (let i = 0; i < segs; i++) {
        const ang = (i / segs) * Math.PI * 2;
        const p = toAxisPoint(axis, Math.cos(ang) * r, Math.sin(ang) * r, along);
        arr.push([cx + p[0], cy + p[1], cz + p[2]]);
      }
      return arr;
    });
    for (let j = 0; j < 4; j++) {
      const rA = rings[j], rB = rings[j + 1];
      for (let i = 0; i < segs; i++) {
        const next = (i + 1) % segs;
        faces.push({ pts: [rA[i], rA[next], rB[next], rB[i]], matKey, partIdx, smooth: j === 1 || j === 3 });
      }
    }
  }

  function pushTorus(faces, cx, cy, cz, majorR, minorR, axis, segU, segV, matKey, partIdx) {
    const grid = [];
    for (let iu = 0; iu < segU; iu++) {
      const u = (iu / segU) * Math.PI * 2;
      const cu = Math.cos(u), su = Math.sin(u);
      const ring = [];
      for (let iv = 0; iv < segV; iv++) {
        const v = (iv / segV) * Math.PI * 2;
        const rDist = majorR + minorR * Math.cos(v);
        const pt = toAxisPoint(axis, rDist * cu, rDist * su, minorR * Math.sin(v));
        ring.push([cx + pt[0], cy + pt[1], cz + pt[2]]);
      }
      grid.push(ring);
    }
    for (let iu = 0; iu < segU; iu++) {
      const nextU = (iu + 1) % segU;
      for (let iv = 0; iv < segV; iv++) {
        const nextV = (iv + 1) % segV;
        faces.push({
          pts: [grid[iu][iv], grid[nextU][iv], grid[nextU][nextV], grid[iu][nextV]],
          matKey,
          partIdx,
          smooth: true,
        });
      }
    }
  }

  function pushHelixSpring(faces, cx, cy, cz, coilR, wireR, height, turns, axis, matKey, partIdx) {
    const steps = turns * 14;
    const ringSegs = 6;
    const rings = [];
    const half = height / 2;
    for (let s = 0; s <= steps; s++) {
      const f = s / steps;
      const ang = f * turns * Math.PI * 2;
      const rCen = toAxisPoint(axis, Math.cos(ang) * coilR, Math.sin(ang) * coilR, -half + f * height);
      const radDir = normalize(toAxisPoint(axis, Math.cos(ang), Math.sin(ang), 0));
      const axDir = toAxisPoint(axis, 0, 0, 1);
      const ring = [];
      for (let k = 0; k < ringSegs; k++) {
        const phi = (k / ringSegs) * Math.PI * 2;
        const cP = Math.cos(phi) * wireR;
        const sP = Math.sin(phi) * wireR;
        ring.push([
          cx + rCen[0] + radDir[0] * cP + axDir[0] * sP,
          cy + rCen[1] + radDir[1] * cP + axDir[1] * sP,
          cz + rCen[2] + radDir[2] * cP + axDir[2] * sP,
        ]);
      }
      rings.push(ring);
    }
    for (let s = 0; s < rings.length - 1; s++) {
      for (let k = 0; k < ringSegs; k++) {
        const nk = (k + 1) % ringSegs;
        faces.push({
          pts: [rings[s][k], rings[s + 1][k], rings[s + 1][nk], rings[s][nk]],
          matKey,
          partIdx,
          smooth: true,
        });
      }
    }
  }

  function pushBoltCircle(faces, cx, cy, cz, pitchR, count, studR, studLen, axis, matStud, matNut, partIdx, addBottomNut = false) {
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2;
      const offset = toAxisPoint(axis, Math.cos(ang) * pitchR, Math.sin(ang) * pitchR, 0);
      const bx = cx + offset[0], by = cy + offset[1], bz = cz + offset[2];
      pushCyl(faces, bx, by, bz, studR * 0.6, studR * 0.6, studLen, axis, 8, matStud, partIdx, true);
      const nutOff = toAxisPoint(axis, 0, 0, studLen * 0.25);
      pushCyl(faces, bx + nutOff[0], by + nutOff[1], bz + nutOff[2], studR * 1.05, studR * 0.96, studLen * 0.3, axis, 6, matNut, partIdx, false);
      if (addBottomNut) {
        const botOff = toAxisPoint(axis, 0, 0, -studLen * 0.25);
        pushCyl(faces, bx + botOff[0], by + botOff[1], bz + botOff[2], studR * 0.96, studR * 1.05, studLen * 0.3, axis, 6, matNut, partIdx, false);
      }
    }
  }

  function pushChevronPack(faces, cx, cy, cz, rInner, rOuter, rings, ringH, axis, matMain, matLantern, partIdx) {
    const total = rings * ringH;
    const startAlong = -total / 2 + ringH / 2;
    for (let r = 0; r < rings; r++) {
      const off = toAxisPoint(axis, 0, 0, startAlong + r * ringH);
      const isMid = rings >= 4 && r === Math.floor(rings / 2);
      pushAnnulus(faces, cx + off[0], cy + off[1], cz + off[2], rOuter, rInner, ringH * 0.84, axis, isMid ? matLantern : matMain, partIdx);
    }
  }

  function pushHandwheel(faces, cx, cy, cz, radius, spokeCount, matRim, matNut, partIdx) {
    pushTorus(faces, cx, cy, cz, radius, 6.2, "y", 28, 10, matRim, partIdx);
    pushCyl(faces, cx, cy, cz, 12.5, 11.5, 14, "y", 16, matRim, partIdx, true);
    pushCyl(faces, cx, cy + 9, cz, 9, 8.5, 7, "y", 6, matNut, partIdx, false);
    for (let i = 0; i < spokeCount; i++) {
      const ang = (i / spokeCount) * Math.PI * 2 + 0.3;
      const midR = radius * 0.5;
      pushRotBox(faces, cx + Math.cos(ang) * midR, cy, cz - Math.sin(ang) * midR, radius - 8, 5.5, 6.5, 0, ang, 0, matRim, partIdx);
    }
  }

  function pushSphereBall(faces, cx, cy, cz, radius, boreAxis, matBall, matBore, partIdx) {
    const pts = [];
    const latSteps = 12;
    for (let i = 0; i <= latSteps; i++) {
      const phi = -Math.PI / 2 + (i / latSteps) * Math.PI;
      pts.push([Math.max(1.2, Math.cos(phi) * radius), Math.sin(phi) * radius]);
    }
    pushLathe(faces, pts, cx, cy, cz, "y", 24, matBall, partIdx, true, true, true);
    pushCyl(faces, cx, cy, cz, radius * 0.52, radius * 0.52, radius * 2.02, boreAxis, 16, matBore, partIdx, false);
  }

  function pushYPatternSub(faces, tmpFaces, pivotX, pivotY, pivotZ, tiltZ) {
    for (const f of tmpFaces) {
      f.pts = f.pts.map((p) => {
        const rp = rotatePointAround([p[0] - pivotX, p[1] - pivotY, p[2] - pivotZ], 0, 0, tiltZ);
        return [rp[0] + pivotX, rp[1] + pivotY, rp[2] + pivotZ];
      });
      faces.push(f);
    }
  }

  // Exact mapping: which 3D component indices correspond to changing each of the 8 config fields
  function getChangedParts(valveType, field) {
    const is8 = valveType === "check";
    const is9 = valveType === "sbb";
    if (!field || field === "initial") return [];
    if (field === "series") return is8 ? [0, 2, 4, 7] : is9 ? [0, 2, 4, 5, 6] : [0, 2, 5, 6, 9];
    if (field === "config") {
      if (valveType === "butterfly" || valveType === "control" || valveType === "gate") return [0];
      return is8 ? [0, 7] : [7];
    }
    if (field === "size") return is8 ? [1, 2, 7] : [1, 2, 7];
    if (field === "material") return is8 ? [0, 7] : is9 ? [0, 4, 7] : [0, 6, 7];
    if (field === "connection") {
      if (valveType === "needle" || valveType === "ball") return [7];
      if (valveType === "check") return [0, 7];
      if (valveType === "dbb") return [1, 9];
      if (valveType === "sbb") return [7];
      return [0, 1];
    }
    if (field === "seal") {
      if (valveType === "needle") return [2, 3];
      if (valveType === "ball") return [1, 3, 5];
      if (valveType === "check") return [1, 5, 6];
      if (valveType === "dbb") return [1, 3, 5, 8];
      if (valveType === "sbb") return [1, 3, 5];
      if (valveType === "control") return [1, 3, 5];
      if (valveType === "butterfly") return [1, 5, 6];
      return [1, 3, 6];
    }
    if (field === "pressure") {
      if (valveType === "needle" || valveType === "ball") return [0, 8];
      if (valveType === "check") return [0, 4, 7];
      return [0, 7, 8];
    }
    if (field === "option") {
      if (valveType === "needle") return [6, 9];
      if (valveType === "ball") return [6, 9];
      if (valveType === "check") return [4, 7];
      if (valveType === "dbb") return [4, 6, 8];
      if (valveType === "sbb") return [4, 6, 8];
      return [8, 9];
    }
    return [];
  }

  /**
   * Scales highlighted / changed components outward around their own cluster centroids
   * so symmetric twin ports/seats enlarge in place cleanly without floating gaps.
   */
  function applyChangedPartEmphasis(faces, focusSet, scaleFactor, explodeAmt) {
    if (!focusSet || focusSet.size === 0 || scaleFactor <= 1.001) return;
    const clusters = new Map();

    const getClusterKey = (face) => {
      let fx = 0;
      for (const p of face.pts) fx += p[0];
      fx /= face.pts.length;
      const side = fx < -14 ? "L" : fx > 14 ? "R" : "C";
      return `${face.partIdx}:${side}`;
    };

    for (const face of faces) {
      if (!focusSet.has(face.partIdx)) continue;
      const key = getClusterKey(face);
      let acc = clusters.get(key);
      if (!acc) {
        acc = { sx: 0, sy: 0, sz: 0, n: 0, side: key.slice(-1) };
        clusters.set(key, acc);
      }
      for (const p of face.pts) {
        acc.sx += p[0];
        acc.sy += p[1];
        acc.sz += p[2];
        acc.n += 1;
      }
    }

    for (const face of faces) {
      if (!focusSet.has(face.partIdx)) continue;
      const acc = clusters.get(getClusterKey(face));
      if (!acc || acc.n === 0) continue;
      const cx = acc.sx / acc.n;
      const cy = acc.sy / acc.n;
      const cz = acc.sz / acc.n;
      const sidePush = acc.side === "L" ? -5 : acc.side === "R" ? 5 : 0;
      const liftY = explodeAmt * 4;
      face.pts = face.pts.map((p) => [
        cx + (p[0] - cx) * scaleFactor + sidePush,
        cy + (p[1] - cy) * scaleFactor + liftY,
        cz + (p[2] - cz) * scaleFactor,
      ]);
    }
  }

  function createValveAssemblyController(canvas, onStateChange) {
    if (!canvas) return null;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;

    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    const logicalW = 880;
    const logicalH = 520;
    canvas.width = logicalW * dpr;
    canvas.height = logicalH * dpr;

    const lightKey = normalize([0.46, 0.86, 0.56]);
    const lightFill = normalize([-0.72, -0.25, 0.44]);

    const state = {
      valveType: "needle",
      seriesCode: "NV",
      style: "inline",
      optionCode: "ST",
      connCode: "N",
      configCode: "FF",
      packingCode: "PF",
      materialCode: "SS",
      pressureCode: "10K",
      sizeCode: "50",
      partNames: [],
      highlightedPart: -1,
      changedParts: new Set(),
      changedField: "",
      changeFieldLabel: "",
      changeShortNote: "",
      progress: 0.02,
      target: 1,
      mode: "assembling", // "assembling" (runs 1x) | "assembled" | "explore" | "inspect"
      rotMat: defaultIsoMatrix(),
      zoom: 1,
      partCount: 10,
      changedAtTs: 0,
    };

    let lastTs = performance.now();
    const activePointers = new Map();
    let dragLastX = 0;
    let dragLastY = 0;
    let pinchStartDist = 0;
    let pinchStartZoom = 1;
    let lastTapTs = 0;

    function getTouchDistance() {
      const pts = Array.from(activePointers.values());
      if (pts.length < 2) return 0;
      return Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
    }

    canvas.addEventListener("pointerdown", (e) => {
      const pid = e.pointerId ?? 0;
      const x = e.clientX ?? 0;
      const y = e.clientY ?? 0;
      activePointers.set(pid, { x, y });
      canvas.setPointerCapture?.(e.pointerId);

      if (activePointers.size === 1) {
        dragLastX = x;
        dragLastY = y;
        const now = performance.now();
        if (now - lastTapTs < 300) {
          state.rotMat = defaultIsoMatrix();
          state.zoom = 1;
          lastTapTs = 0;
        } else {
          lastTapTs = now;
        }
      } else if (activePointers.size === 2) {
        pinchStartDist = Math.max(8, getTouchDistance());
        pinchStartZoom = state.zoom;
      }
    });

    canvas.addEventListener("pointermove", (e) => {
      const pid = e.pointerId ?? 0;
      if (!activePointers.has(pid)) return;
      const x = e.clientX ?? 0;
      const y = e.clientY ?? 0;
      activePointers.set(pid, { x, y });

      if (activePointers.size >= 2) {
        const dist = getTouchDistance();
        if (pinchStartDist > 0 && dist > 0) {
          state.zoom = clampZoom(pinchStartZoom * (dist / pinchStartDist));
        }
        return;
      }

      const dx = x - dragLastX;
      const dy = y - dragLastY;
      dragLastX = x;
      dragLastY = y;
      const spin = mulMat3(rotXMat(dy * 0.0095), rotYMat(dx * 0.0095));
      state.rotMat = mulMat3(spin, state.rotMat);
    });

    const endPointer = (e) => {
      const pid = e?.pointerId ?? 0;
      if (activePointers.has(pid)) {
        activePointers.delete(pid);
      } else {
        activePointers.clear();
      }
      if (activePointers.size === 1) {
        const rem = Array.from(activePointers.values())[0];
        dragLastX = rem.x;
        dragLastY = rem.y;
      }
    };
    canvas.addEventListener("pointerup", endPointer);
    canvas.addEventListener("pointercancel", endPointer);

    canvas.addEventListener(
      "wheel",
      (e) => {
        e.preventDefault();
        const factor = e.deltaY < 0 ? 1.08 : 0.92;
        state.zoom = clampZoom(state.zoom * factor);
      },
      { passive: false }
    );

    canvas.addEventListener("dblclick", () => {
      state.rotMat = defaultIsoMatrix();
      state.zoom = 1;
    });

    function getExplodeAmt() {
      const t = Math.min(1, Math.max(0, state.progress));
      const tailStart = 0.74;
      if (t <= tailStart) return 1;
      return 1 - easeOutCubic((t - tailStart) / (1 - tailStart));
    }

    function project(pt) {
      const explode = getExplodeAmt();
      const pivotShiftY = 62 * explode;
      const p = applyMat3(state.rotMat, [pt[0], pt[1] - pivotShiftY, pt[2]]);
      const camDist = 560;
      const fov = 665 * (1 - 0.38 * explode) * state.zoom;
      const zCam = p[2] - camDist;
      const scale = fov / -zCam;
      return {
        x: logicalW / 2 + p[0] * scale,
        y: logicalH / 2 + 8 - p[1] * scale,
        z: zCam,
      };
    }

    function getPackMatKey() {
      const p = (state.packingCode || "").toUpperCase();
      if (p.includes("DV") && state.valveType !== "control") return "devlon";
      if (p.includes("PK")) return "peek";
      if (p.includes("GF") || p.includes("CBP") || p.includes("LP")) return "grafoil";
      if (p === "V" || p.includes("VT") || p.includes("EP") || p.includes("NR") || p.includes("NP")) return "viton";
      if (p === "M" || p === "ML" || p === "IN") return "carbide";
      return "ptfe";
    }

    function getSizeScale() {
      const sc = String(state.sizeCode || "50");
      return SIZE_SCALES[sc] || 1.0;
    }

    function getPressureScale() {
      const pc = String(state.pressureCode || "10K").toUpperCase();
      return PRESSURE_SCALES[pc] || 1.0;
    }

    function getFlangeInletScale() {
      const cc = String(state.configCode || "").toUpperCase();
      return FLANGE_CONFIG_SCALES[cc] || 1.0;
    }

    function buildGeometry(t) {
      const faces = [];
      const type = state.valveType;
      const style = state.style || "";
      const packMat = getPackMatKey();
      const sScale = getSizeScale();
      const pScale = getPressureScale();
      const fScale = getFlangeInletScale();
      const isOD = state.connCode === "O" || state.configCode === "OD" || state.configCode === "O" || style.includes("od");
      const isRJ = state.connCode === "RJ" || state.connCode === "6AF";
      const boltCount = pScale >= 1.15 ? 12 : pScale >= 1.0 ? 8 : 6;
      const N = type === "check" ? 8 : type === "sbb" ? 9 : 10;
      state.partCount = N;

      const boreScale = (r) => Math.round(r * sScale * 10) / 10;
      const wallScale = (r) => Math.round(r * (0.85 + 0.15 * sScale) * pScale * 10) / 10;
      const portSides = resolvePortGenders(state.configCode, style);
      const effConn = isOD ? "O" : state.connCode;

      if (type === "needle") {
        const isAngle = style.includes("angle");
        const isGauge = style === "gauge";
        const isBleeder = style === "bleeder";
        const isPanel = state.optionCode === "PM" || style.includes("panel");
        const isOY = state.optionCode === "OY";
        const isAT = state.optionCode === "AT";
        const isHL = state.optionCode === "HL";

        const p0 = partOffset(t, 0, N, 0, -24, 0);
        const bodyH = wallScale(50);
        const bodyD = wallScale(56);
        if (isAngle) {
          pushBox(faces, p0[0], -16 + p0[1], p0[2], boreScale(74), bodyH + 10, bodyD + 6, "ss316", 0);
          pushConfiguredEndPort(faces, p0[0], -58 + p0[1], p0[2], -1, "y", portSides.leftMale, effConn, boreScale(23), boreScale(10), 28, 0, pScale);
        } else {
          pushBox(faces, p0[0], -14 + p0[1], p0[2], boreScale(isGauge ? 136 : 122), bodyH, bodyD, "ss316", 0);
          if (isGauge) {
            pushCyl(faces, p0[0], -14 + p0[1], wallScale(34) + p0[2], boreScale(16), boreScale(17), 22, "z", 6, "castDark", 0, false);
            pushCyl(faces, p0[0], -14 + p0[1], -wallScale(34) + p0[2], boreScale(16), boreScale(17), 22, "z", 6, "castDark", 0, false);
          }
        }
        if (isBleeder) {
          pushCyl(faces, p0[0] + 36, -14 + p0[1], wallScale(34) + p0[2], 11, 13, 24, "z", 6, "bronze", 0, false);
        }

        const p1 = partOffset(t, 1, N, 0, 50, 0);
        pushAnnulus(faces, p1[0], 10 + p1[1], p1[2], boreScale(16), boreScale(7), 10, "y", "bronze", 1);
        pushLathe(faces, [[2.5, -14], [10, 4], [8, 12]], p1[0], 24 + p1[1], p1[2], "y", 20, "machined", 1);

        const p2 = partOffset(t, 2, N, 0, 78, 0);
        pushChevronPack(faces, p2[0], 34 + p2[1], p2[2], 8, 15, 4, 5.5, "y", packMat, "bronze", 2);

        const p3 = partOffset(t, 3, N, 0, 98, 0);
        pushAnnulus(faces, p3[0], 20 + p3[1], p3[2], 21, 14, 5, "y", "grafoil", 3);
        pushTorus(faces, p3[0], 48 + p3[1], p3[2], 13, 3.2, "y", 20, 6, packMat, 3);

        const p4 = partOffset(t, 4, N, 0, 120, 0);
        pushCyl(faces, p4[0], 54 + p4[1], p4[2], 18 * pScale, 18 * pScale, 16, "y", 6, "castDark", 4, false);

        const p5 = partOffset(t, 5, N, 0, 142, 0);
        pushThreadedShaft(faces, p5[0], 68 + p5[1], p5[2], 7.5, 58, 7, "y", "machined", 5);

        const p6 = partOffset(t, 6, N, 0, 108, 0);
        pushCyl(faces, p6[0], 32 + p6[1], p6[2], 25 * pScale, 25 * pScale, 22, "y", 6, "castDark", 6, false);
        if (isPanel) pushCyl(faces, p6[0], 46 + p6[1], p6[2], 32, 32, 9, "y", 6, "blueCoat", 6, false);
        if (isOY) {
          pushBox(faces, -20 + p6[0], 68 + p6[1], p6[2], 7, 46, 12, "castDark", 6);
          pushBox(faces, 20 + p6[0], 68 + p6[1], p6[2], 7, 46, 12, "castDark", 6);
          pushBox(faces, p6[0], 90 + p6[1], p6[2], 50, 9, 14, "castDark", 6);
        }

        const p7L = partOffset(t, 7, N, -96, 0, 0);
        const p7R = partOffset(t, 7, N, 96, 0, 0);
        const pRad = boreScale(effConn === "O" ? 19 : 23);
        const pOffsetX = boreScale(62) + 16;
        if (isAngle) {
          pushConfiguredEndPort(faces, boreScale(38) + 16 - p7L[0], -16 + p7L[1], p7L[2], 1, "x", portSides.rightMale, effConn, pRad, boreScale(10), 28, 7, pScale);
        } else {
          pushConfiguredEndPort(faces, -pOffsetX + p7L[0], -14 + p7L[1], p7L[2], -1, "x", portSides.leftMale, effConn, pRad, boreScale(10), 28, 7, pScale);
          pushConfiguredEndPort(faces, pOffsetX + p7R[0], -14 + p7R[1], p7R[2], 1, "x", portSides.rightMale, effConn, pRad, boreScale(10), 28, 7, pScale);
        }

        const p8 = partOffset(t, 8, N, 0, 158, 0);
        pushCyl(faces, p8[0], 96 + p8[1], p8[2], 10 * pScale, 10 * pScale, 7, "y", 6, "bronze", 8, false);
        pushCyl(faces, p8[0], 112 + p8[1], p8[2], 9 * pScale, 9 * pScale, 7, "y", 6, "blueCoat", 8, false);

        const p9 = partOffset(t, 9, N, 0, 182, 0);
        if (isAT) {
          pushCyl(faces, p9[0], 98 + p9[1], p9[2], 18, 18, 30, "y", 20, "grafoil", 9, true);
          pushCyl(faces, p9[0], 114 + p9[1], p9[2], 14, 14, 6, "y", 6, "blueCoat", 9, false);
        } else {
          pushCyl(faces, p9[0], 103 + p9[1], p9[2], 8, 8, 92, "x", 18, "grafoil", 9, true);
          pushBox(faces, p9[0], 103 + p9[1], p9[2], 22, 16, 18, "castDark", 9);
        }
        if (isHL) {
          pushBox(faces, 24 + p9[0], 86 + p9[1], p9[2], 30, 8, 16, "blueCoat", 9);
          pushTorus(faces, 36 + p9[0], 82 + p9[1], p9[2], 8, 2.2, "z", 16, 6, "machined", 9);
        }

      } else if (type === "ball") {
        const is2Pc = style === "round-2pc";
        const is3Way = style.includes("3way");
        const isPM = state.optionCode === "PM" || style.includes("panel");
        const isHL = state.optionCode === "HL";
        const isTM = state.optionCode === "TM";

        const p0 = partOffset(t, 0, N, 0, -24, 0);
        const bodyW = boreScale(78);
        const bodyHD = Math.round((68 * (0.86 + 0.14 * sScale)) * (0.9 + 0.1 * pScale));
        if (is2Pc) {
          pushCyl(faces, p0[0], -10 + p0[1], p0[2], boreScale(40), boreScale(40), bodyW, "x", 26, "ss316", 0, true);
        } else {
          pushBox(faces, p0[0], -10 + p0[1], p0[2], bodyW, bodyHD, bodyHD, "ss316", 0);
        }
        if (is3Way) {
          pushConfiguredEndPort(faces, p0[0], -10 + p0[1], bodyHD * 0.65 + p0[2], 1, "z", portSides.rightMale, effConn, boreScale(22), boreScale(10), 24, 0, pScale);
        }

        const p1L = partOffset(t, 1, N, -58, 0, 0);
        const p1R = partOffset(t, 1, N, 58, 0, 0);
        const seatSpan = boreScale(27);
        pushAnnulus(faces, -seatSpan + p1L[0], -10 + p1L[1], p1L[2], boreScale(24), boreScale(13.5), 11, "x", packMat, 1);
        pushAnnulus(faces, seatSpan + p1R[0], -10 + p1R[1], p1R[2], boreScale(24), boreScale(13.5), 11, "x", packMat, 1);
        pushTorus(faces, -seatSpan - 5 + p1L[0], -10 + p1L[1], p1L[2], boreScale(22), 2.8, "x", 20, 6, "viton", 1);
        pushTorus(faces, seatSpan + 5 + p1R[0], -10 + p1R[1], p1R[2], boreScale(22), 2.8, "x", 20, 6, "viton", 1);

        const p2 = partOffset(t, 2, N, 0, 72, 0);
        pushSphereBall(faces, p2[0], -10 + p2[1], p2[2], boreScale(22.5), "x", "machined", "boreDark", 2);
        if (isTM) {
          // Top & bottom trunnion bearing pins on sphere
          pushCyl(faces, p2[0], -10 - boreScale(26) + p2[1], p2[2], 8.5, 8.5, 16, "y", 16, "machined", 2, true);
        }

        const p3L = partOffset(t, 3, N, -40, -30, 0);
        const p3R = partOffset(t, 3, N, 40, -30, 0);
        pushAnnulus(faces, -boreScale(40) + p3L[0], -10 + p3L[1], p3L[2], boreScale(31), boreScale(26), 4.5, "x", "grafoil", 3);
        pushAnnulus(faces, boreScale(40) + p3R[0], -10 + p3R[1], p3R[2], boreScale(31), boreScale(26), 4.5, "x", "grafoil", 3);

        const p4 = partOffset(t, 4, N, 0, 98, 0);
        pushCyl(faces, p4[0], 30 + p4[1], p4[2], 14, 14, 6, "y", 20, "ptfe", 4, true);
        pushCyl(faces, p4[0], 54 + p4[1], p4[2], 8, 8, 48, "y", 18, "machined", 4, true);

        const p5 = partOffset(t, 5, N, 0, 120, 0);
        pushChevronPack(faces, p5[0], 45 + p5[1], p5[2], 8.5, 16, 4, 4.8, "y", packMat, "bronze", 5);

        const p6 = partOffset(t, 6, N, 0, 142, 0);
        pushAnnulus(faces, p6[0], 58 + p6[1], p6[2], 17, 9, 5, "y", "bronze", 6);
        pushCyl(faces, p6[0], 66 + p6[1], p6[2], 18 * pScale, 18 * pScale, 12, "y", 6, "castDark", 6, false);
        if (isPM) {
          pushCyl(faces, p6[0], 56 + p6[1], p6[2], 32, 32, 9, "y", 6, "blueCoat", 6, false);
          pushBox(faces, p6[0], 48 + p6[1], p6[2], 66, 5, 48, "machined", 6);
        }
        if (isTM) {
          // Bolted lower trunnion support flange underneath ball body
          pushCyl(faces, p6[0], -10 - bodyHD * 0.62 + p6[1], p6[2], 22, 22, 16, "y", 18, "castDark", 6, true);
          pushBoltCircle(faces, p6[0], -10 - bodyHD * 0.65 + p6[1], p6[2], 16, 4, 3.2, 14, "y", "machined", "bronze", 6);
        }

        const p7L = partOffset(t, 7, N, -98, 0, 0);
        const p7R = partOffset(t, 7, N, 98, 0, 0);
        const portX = Math.round(bodyW * 0.5 + 18);
        pushConfiguredEndPort(faces, -portX + p7L[0], -10 + p7L[1], p7L[2], -1, "x", portSides.leftMale, effConn, boreScale(25), boreScale(12), 36, 7, pScale);
        pushConfiguredEndPort(faces, portX + p7R[0], -10 + p7R[1], p7R[2], 1, "x", portSides.rightMale, effConn, boreScale(25), boreScale(12), 36, 7, pScale);

        const p8 = partOffset(t, 8, N, 0, -56, 56);
        const boltSpan = bodyW + 34;
        const studSize = 6.8 * pScale;
        pushBoltCircle(faces, p8[0], -10 + p8[1], p8[2], bodyHD * 0.54, pScale >= 1.15 ? 6 : 4, studSize, boltSpan, "x", "machined", "bronze", 8, true);

        const p9 = partOffset(t, 9, N, 0, 168, 0);
        pushBox(faces, p9[0], 76 + p9[1], p9[2], 38, 5, 28, "castDark", 9);
        pushBox(faces, 46 + p9[0], 84 + p9[1], p9[2], 106, 9, 14, "machined", 9);
        pushBox(faces, 78 + p9[0], 84 + p9[1], p9[2], 62, 12, 17, "blueCoat", 9);
        if (isHL) {
          pushBox(faces, 24 + p9[0], 76 + p9[1], 14 + p9[2], 16, 18, 12, "blueCoat", 9);
          pushTorus(faces, 24 + p9[0], 82 + p9[1], 22 + p9[2], 8, 2.5, "z", 16, 6, "machined", 9);
        }

      } else if (type === "check") {
        const isHex = style === "check-hex" || state.seriesCode.includes("H-CV");

        const p0 = partOffset(t, 0, N, -72, 0, 0);
        const shellR = wallScale(31);
        pushCyl(faces, -40 + p0[0], p0[1], p0[2], shellR, shellR, boreScale(66), "x", isHex ? 6 : 26, "ss316", 0, !isHex);
        pushConfiguredEndPort(faces, -40 - boreScale(33) - 10 + p0[0], p0[1], p0[2], -1, "x", portSides.leftMale, effConn, boreScale(22), boreScale(11), 22, 0, pScale);

        const p1 = partOffset(t, 1, N, -38, 48, 0);
        pushTorus(faces, -16 + p1[0], p1[1], p1[2], boreScale(16), 3.8, "x", 24, 8, packMat, 1);

        const p2 = partOffset(t, 2, N, -8, 64, 0);
        pushLathe(faces, [[4, -22], [boreScale(17), -6], [boreScale(17), 10], [boreScale(10), 14]], -6 + p2[0], p2[1], p2[2], "x", 24, "machined", 2);

        const p3 = partOffset(t, 3, N, 14, -48, 0);
        pushAnnulus(faces, 10 + p3[0], p3[1], p3[2], boreScale(21), boreScale(16), 20, "x", "bronze", 3);

        const p4 = partOffset(t, 4, N, 26, 66, 0);
        pushHelixSpring(faces, 24 + p4[0], p4[1], p4[2], 13, 2.8 * pScale, 40, 5, "x", "machined", 4);

        const p5 = partOffset(t, 5, N, 44, -54, 0);
        pushTorus(faces, 32 + p5[0], p5[1], p5[2], boreScale(24), 3.2, "x", 24, 8, packMat === "ptfe" ? "viton" : packMat, 5);

        const p6 = partOffset(t, 6, N, 58, 52, 0);
        pushAnnulus(faces, 38 + p6[0], p6[1], p6[2], boreScale(25), boreScale(20), 4.5, "x", "ptfe", 6);

        const p7 = partOffset(t, 7, N, 100, 0, 0);
        pushCyl(faces, 54 + p7[0], p7[1], p7[2], shellR, shellR, boreScale(44), "x", 6, "castDark", 7, false);
        pushConfiguredEndPort(faces, 54 + boreScale(22) + 12 + p7[0], p7[1], p7[2], 1, "x", portSides.rightMale, effConn, boreScale(20), boreScale(11), 24, 7, pScale);

      } else if (type === "dbb") {
        const isFlange = style === "dbb-flange" || state.seriesCode === "MF-DBB";
        const hasBalls = style === "dbb-ball" || state.seriesCode === "BALL-DBB";
        const isTM = state.optionCode === "TM";
        const isHL = state.optionCode === "HL";
        const isOY = state.optionCode === "OY";
        const isPM = state.optionCode === "PM";
        const isAT = state.optionCode === "AT";
        const dScale = 0.84 + 0.16 * sScale;
        const bodyL = Math.round(156 * dScale);
        const flangeX = -Math.round(bodyL * 0.5 + 10);

        const p0 = partOffset(t, 0, N, 0, -24, 0);
        pushBox(faces, p0[0], -12 + p0[1], p0[2], bodyL, wallScale(58), wallScale(64), "ss316", 0);
        if (isFlange) {
          pushFlangeRing(faces, flangeX + p0[0], -12 + p0[1], p0[2], Math.round(58 * fScale * dScale), boreScale(18), Math.round(18 * pScale), "x", "ss316", "boreDark", 0, isRJ, boltCount);
        }

        const p1 = partOffset(t, 1, N, -112, 0, 0);
        if (isFlange) {
          pushAnnulus(faces, flangeX - 16 + p1[0], -12 + p1[1], p1[2], Math.round(38 * fScale * dScale), boreScale(19), 5, "x", packMat, 1);
          pushBoltCircle(faces, flangeX + p1[0], -12 + p1[1], p1[2], Math.round(47 * fScale * dScale), boltCount, 5.2 * pScale, 36, "x", "machined", "bronze", 1);
        } else {
          pushConfiguredEndPort(faces, flangeX - 6 + p1[0], -12 + p1[1], p1[2], -1, "x", portSides.leftMale, effConn, boreScale(22), boreScale(10), 26, 1, pScale);
        }

        const p2 = partOffset(t, 2, N, -44, 56, 0);
        if (hasBalls) {
          pushSphereBall(faces, -44 + p2[0], 6 + p2[1], p2[2], 17, "x", "machined", "boreDark", 2);
          pushAnnulus(faces, -60 + p2[0], 6 + p2[1], p2[2], 19, 11, 6, "x", packMat, 2);
        } else {
          pushLathe(faces, [[2.5, -10], [11, 6], [8, 12]], -44 + p2[0], 18 + p2[1], p2[2], "y", 18, "machined", 2);
        }

        const p3 = partOffset(t, 3, N, -44, 92, 0);
        pushChevronPack(faces, -44 + p3[0], 34 + p3[1], p3[2], 6.5, 13, 3, 5, "y", packMat, "bronze", 3);

        const p4 = partOffset(t, 4, N, -44, 128, 0);
        pushCyl(faces, -44 + p4[0], 34 + p4[1], p4[2], 20 * pScale, 20 * pScale, 22, "y", 6, "castDark", 4, false);
        pushCyl(faces, -44 + p4[0], 56 + p4[1], p4[2], 6, 6, 30, "y", 14, "machined", 4, true);
        if (isAT) {
          pushCyl(faces, -44 + p4[0], 68 + p4[1], p4[2], 15, 15, 22, "y", 18, "grafoil", 4, true);
        } else {
          pushBox(faces, hasBalls ? -24 + p4[0] : -44 + p4[0], 74 + p4[1], p4[2], hasBalls ? 76 : 64, 10, 12, "blueCoat", 4);
        }
        if (isPM) pushCyl(faces, -44 + p4[0], 44 + p4[1], p4[2], 26, 26, 6, "y", 6, "blueCoat", 4, false);
        if (isOY) pushBox(faces, -44 + p4[0], 62 + p4[1], p4[2], 32, 6, 12, "castDark", 4);
        if (isHL) pushTorus(faces, -44 + p4[0], 74 + p4[1], 10 + p4[2], 7, 2.2, "z", 14, 6, "machined", 4);
        if (isTM) pushCyl(faces, -44 + p4[0], -52 + p4[1], p4[2], 16, 16, 12, "y", 16, "castDark", 4, true);

        const p5 = partOffset(t, 5, N, 0, 0, 86);
        pushChevronPack(faces, p5[0], -12 + p5[1], 42 + p5[2], 5.5, 11, 3, 4.5, "z", packMat, "bronze", 5);
        pushLathe(faces, [[2, -8], [7, 6]], p5[0], -12 + p5[1], 36 + p5[2], "z", 16, "machined", 5);

        const p6 = partOffset(t, 6, N, 0, 0, 122);
        pushCyl(faces, p6[0], -12 + p6[1], 44 + p6[2], 15, 15, 18, "z", 6, "castDark", 6, false);
        pushCyl(faces, p6[0], -12 + p6[1], 72 + p6[2], 5, 5, 58, "y", 14, "grafoil", 6, true);

        const p7 = partOffset(t, 7, N, 44, 56, 0);
        if (hasBalls) {
          pushSphereBall(faces, 44 + p7[0], 6 + p7[1], p7[2], 17, "x", "machined", "boreDark", 7);
          pushAnnulus(faces, 60 + p7[0], 6 + p7[1], p7[2], 19, 11, 6, "x", packMat, 7);
        } else {
          pushLathe(faces, [[2.5, -10], [11, 6], [8, 12]], 44 + p7[0], 18 + p7[1], p7[2], "y", 18, "machined", 7);
        }

        const p8 = partOffset(t, 8, N, 44, 125, 0);
        pushChevronPack(faces, 44 + p8[0], 34 + p8[1], p8[2], 6.5, 13, 3, 5, "y", packMat, "bronze", 8);
        pushCyl(faces, 44 + p8[0], 34 + p8[1], p8[2], 20 * pScale, 20 * pScale, 22, "y", 6, "castDark", 8, false);
        pushCyl(faces, 44 + p8[0], 56 + p8[1], p8[2], 6, 6, 30, "y", 14, "machined", 8, true);
        if (isAT) {
          pushCyl(faces, 44 + p8[0], 68 + p8[1], p8[2], 15, 15, 22, "y", 18, "grafoil", 8, true);
        } else {
          pushBox(faces, hasBalls ? 64 + p8[0] : 44 + p8[0], 74 + p8[1], p8[2], hasBalls ? 76 : 64, 10, 12, "blueCoat", 8);
        }

        const p9 = partOffset(t, 9, N, 96, -12, 0);
        pushConfiguredEndPort(faces, Math.round(bodyL * 0.5 + 14) + p9[0], -12 + p9[1], p9[2], 1, "x", portSides.rightMale, effConn, boreScale(22), boreScale(10), 28, 9, pScale);
        pushCyl(faces, p9[0], -36 + p9[1], 40 + p9[2], 10, 10, 16, "z", 6, "bronze", 9, false);

      } else if (type === "sbb") {
        const isNeedleOnly = style === "sbb-needle" || state.seriesCode === "NV-SBB";
        const isDualBall = style === "sbb-ball" || state.seriesCode === "SBB-1";
        const isTM = state.optionCode === "TM";
        const isHL = state.optionCode === "HL";
        const sbScale = 0.84 + 0.16 * sScale;
        const bodyL = Math.round(118 * sbScale);

        const p0 = partOffset(t, 0, N, 0, -24, 0);
        pushBox(faces, p0[0], -12 + p0[1], p0[2], bodyL, wallScale(56), wallScale(60), "ss316", 0);

        const p1 = partOffset(t, 1, N, -36, 44, 0);
        pushAnnulus(faces, -28 + p1[0], -12 + p1[1], p1[2], boreScale(20), boreScale(12), 7, "x", packMat, 1);
        pushAnnulus(faces, 8 + p1[0], -12 + p1[1], p1[2], boreScale(20), boreScale(12), 7, "x", packMat, 1);

        const p2 = partOffset(t, 2, N, -18, 60, 0);
        if (isNeedleOnly) {
          pushLathe(faces, [[2.5, -10], [11, 6], [8, 12]], -10 + p2[0], 20 + p2[1], p2[2], "y", 18, "machined", 2);
        } else {
          pushSphereBall(faces, -10 + p2[0], -12 + p2[1], p2[2], boreScale(18), "x", "machined", "boreDark", 2);
        }

        const p3 = partOffset(t, 3, N, -18, 88, 0);
        pushChevronPack(faces, -10 + p3[0], 34 + p3[1], p3[2], 7, 14, 3, 5, "y", packMat, "bronze", 3);

        const p4 = partOffset(t, 4, N, -18, 126, 0);
        pushCyl(faces, -10 + p4[0], 34 + p4[1], p4[2], 21 * pScale, 21 * pScale, 22, "y", 6, "castDark", 4, false);
        pushCyl(faces, -10 + p4[0], 56 + p4[1], p4[2], 7, 7, 34, "y", 16, "machined", 4, true);
        pushBox(faces, isNeedleOnly ? -10 + p4[0] : -36 + p4[0], 76 + p4[1], p4[2], 82, 11, 13, "blueCoat", 4);
        if (isHL) pushTorus(faces, -10 + p4[0], 76 + p4[1], 12 + p4[2], 7, 2.2, "z", 14, 6, "machined", 4);
        if (isTM) pushCyl(faces, -10 + p4[0], -50 + p4[1], p4[2], 16, 16, 12, "y", 16, "castDark", 4, true);

        const p5 = partOffset(t, 5, N, 0, 0, 76);
        pushChevronPack(faces, 24 + p5[0], -10 + p5[1], 40 + p5[2], 5.5, 11, 3, 4.5, "z", packMat, "bronze", 5);
        pushLathe(faces, [[2, -8], [7, 6]], 24 + p5[0], -10 + p5[1], 34 + p5[2], "z", 16, "machined", 5);

        const p6 = partOffset(t, 6, N, 0, 0, 116);
        pushCyl(faces, 24 + p6[0], -10 + p6[1], 42 + p6[2], 15, 15, 18, "z", 6, "castDark", 6, false);
        if (isDualBall) {
          pushBox(faces, 40 + p6[0], -10 + p6[1], 66 + p6[2], 52, 10, 10, "blueCoat", 6);
        } else {
          pushCyl(faces, 24 + p6[0], -10 + p6[1], 72 + p6[2], 5, 5, 56, "y", 14, "grafoil", 6, true);
        }

        const p7 = partOffset(t, 7, N, 94, 0, 0);
        pushConfiguredEndPort(faces, Math.round(bodyL * 0.5 + 15) + p7[0], -12 + p7[1], p7[2], 1, "x", portSides.rightMale, effConn, boreScale(22), boreScale(10), 30, 7, pScale);

        const p8 = partOffset(t, 8, N, 0, -48, 52);
        pushCyl(faces, 24 + p8[0], -34 + p8[1], 38 + p8[2], 10, 10, 16, "z", 6, "bronze", 8, false);

      } else if (type === "gate") {
        const isSlab = style === "gate-slab";
        const isForged = style === "gate-forged";
        const isGear = state.optionCode === "BG";
        const isHA = state.optionCode === "HA";
        const isLO = state.optionCode === "LO";
        const gSpanScale = 0.8 + 0.2 * sScale;
        const halfSpan = Math.round((isForged ? 56 : 70) * gSpanScale);

        const p0 = partOffset(t, 0, N, 0, -24, 0);
        const fOuter = Math.round(52 * fScale * gSpanScale);
        const fThick = Math.round(14 * pScale);
        pushCyl(faces, p0[0], -42 + p0[1], p0[2], boreScale(30), boreScale(30), halfSpan * 1.85, "x", 28, "ss316", 0, true);
        if (isForged) {
          pushConfiguredEndPort(faces, -halfSpan + p0[0], -42 + p0[1], p0[2], -1, "x", false, effConn, boreScale(28), boreScale(16), 28, 0, pScale);
          if (state.configCode === "SF") {
            pushFlangeRing(faces, halfSpan + p0[0], -42 + p0[1], p0[2], fOuter, boreScale(18), fThick, "x", "ss316", "boreDark", 0, isRJ, boltCount);
          } else {
            pushConfiguredEndPort(faces, halfSpan + p0[0], -42 + p0[1], p0[2], 1, "x", false, effConn, boreScale(28), boreScale(16), 28, 0, pScale);
          }
        } else {
          pushFlangeRing(faces, -halfSpan + p0[0], -42 + p0[1], p0[2], fOuter, boreScale(20), fThick, "x", "ss316", "boreDark", 0, isRJ, boltCount);
          pushFlangeRing(faces, halfSpan + p0[0], -42 + p0[1], p0[2], fOuter, boreScale(20), fThick, "x", "ss316", "boreDark", 0, isRJ, boltCount);
        }
        pushCyl(faces, p0[0], -14 + p0[1], p0[2], 38 * pScale, 44 * pScale, 58, "y", 26, "ss316", 0, false);
        pushFlangeRing(faces, p0[0], 14 + p0[1], p0[2], 50 * pScale, 28, 10 * pScale, "y", "ss316", "boreDark", 0);

        const p1L = partOffset(t, 1, N, -44, -22, 0);
        const p1R = partOffset(t, 1, N, 44, -22, 0);
        pushAnnulus(faces, -24 + p1L[0], -42 + p1L[1], p1L[2], boreScale(24), boreScale(16), 7, "x", "bronze", 1);
        pushAnnulus(faces, 24 + p1R[0], -42 + p1R[1], p1R[2], boreScale(24), boreScale(16), 7, "x", "bronze", 1);

        const p2 = partOffset(t, 2, N, 0, 58, 0);
        if (isSlab) {
          pushBox(faces, p2[0], -30 + p2[1], p2[2], 14, 56, boreScale(44), "machined", 2);
          pushCyl(faces, p2[0], -42 + p2[1], p2[2], boreScale(14), boreScale(14), 16, "x", 18, "boreDark", 2, false);
        } else {
          pushCyl(faces, p2[0], -32 + p2[1], p2[2], boreScale(28), boreScale(22), 16, "x", 22, "machined", 2, true);
        }

        const p3 = partOffset(t, 3, N, 0, 66, 0);
        pushAnnulus(faces, p3[0], 20 + p3[1], p3[2], 40 * pScale, 29, 5, "y", "grafoil", 3);

        const p4 = partOffset(t, 4, N, 0, 130, 0);
        pushCyl(faces, p4[0], 34 + p4[1], p4[2], 7.5, 7.5, 58, "y", 18, "machined", 4, true);
        pushThreadedShaft(faces, p4[0], 98 + p4[1], p4[2], 8, 72, 10, "y", "machined", 4);

        const p5 = partOffset(t, 5, N, 0, 100, 0);
        pushFlangeRing(faces, p5[0], 25 + p5[1], p5[2], 50 * pScale, 20, 10 * pScale, "y", "castDark", "boreDark", 5);
        pushCyl(faces, p5[0], 42 + p5[1], p5[2], 22, 18, 26, "y", 22, "castDark", 5, true);
        pushBox(faces, -22 + p5[0], 78 + p5[1], p5[2], 10, 56, 16, "castDark", 5);
        pushBox(faces, 22 + p5[0], 78 + p5[1], p5[2], 10, 56, 16, "castDark", 5);
        pushCyl(faces, p5[0], 108 + p5[1], p5[2], 26, 22, 16, "y", 22, "castDark", 5, true);

        const p6 = partOffset(t, 6, N, 0, 88, 0);
        pushChevronPack(faces, p6[0], 46 + p6[1], p6[2], 8.5, 16, 5, 4.4, "y", packMat, "bronze", 6);

        const p7 = partOffset(t, 7, N, 0, 112, 0);
        pushBox(faces, p7[0], 60 + p7[1], p7[2], 42, 7, 18, "ss316", 7);
        pushCyl(faces, -16 + p7[0], 54 + p7[1], p7[2], 3.5, 3.5, 22, "y", 10, "machined", 7, true);
        pushCyl(faces, 16 + p7[0], 54 + p7[1], p7[2], 3.5, 3.5, 22, "y", 10, "machined", 7, true);

        const p8 = partOffset(t, 8, N, 0, 76, 42);
        pushBoltCircle(faces, p8[0], 20 + p8[1], p8[2], 41 * pScale, boltCount, 5.2 * pScale, 34, "y", "machined", "bronze", 8, true);

        const p9 = partOffset(t, 9, N, 0, 168, 0);
        pushCyl(faces, p9[0], 116 + p9[1], p9[2], 14, 12, 16, "y", 18, "bronze", 9, true);
        if (isGear) {
          pushBox(faces, 18 + p9[0], 122 + p9[1], p9[2], 48, 28, 32, "blueCoat", 9);
          pushTorus(faces, 54 + p9[0], 122 + p9[1], p9[2], 34, 4.5, "x", 22, 8, "machined", 9);
        } else if (isHA) {
          // Hydraulic SSV spring-return cylinder actuator
          pushCyl(faces, p9[0], 136 + p9[1], p9[2], 30, 30, 56, "y", 22, "blueCoat", 9, true);
          pushCyl(faces, 28 + p9[0], 126 + p9[1], p9[2], 6, 6, 12, "x", 10, "bronze", 9, false);
        } else {
          pushHandwheel(faces, p9[0], 124 + p9[1], p9[2], 54, 4, "ss316", "bronze", 9);
        }
        if (isLO) {
          pushBox(faces, 22 + p9[0], 112 + p9[1], 14 + p9[2], 18, 20, 10, "blueCoat", 9);
          pushTorus(faces, 26 + p9[0], 106 + p9[1], 20 + p9[2], 8, 2.4, "z", 14, 6, "machined", 9);
        }

      } else if (type === "globe") {
        const isBellows = style === "globe-bellows" || state.seriesCode === "GLV-BG";
        const isY = style === "globe-y" || state.seriesCode === "GLV-Y";
        const isGear = state.optionCode === "BG";
        const isSC = state.optionCode === "SC";
        const isLD = state.optionCode === "LD";
        const glSpanScale = 0.8 + 0.2 * sScale;
        const glHalf = Math.round(70 * glSpanScale);
        const fOuter = Math.round(50 * fScale * glSpanScale);
        const fThick = Math.round(14 * pScale);

        const p0 = partOffset(t, 0, N, 0, -24, 0);
        pushLathe(faces, [[boreScale(22), -glHalf + 6], [boreScale(30), -30], [42 * pScale, 0], [boreScale(30), 30], [boreScale(22), glHalf - 6]], p0[0], -40 + p0[1], p0[2], "x", 28, "ss316", 0);
        if (state.connCode === "SW" || state.connCode === "BW" || state.connCode === "N") {
          pushConfiguredEndPort(faces, -glHalf + p0[0], -40 + p0[1], p0[2], -1, "x", false, effConn, boreScale(28), boreScale(18), 28, 0, pScale);
          pushConfiguredEndPort(faces, glHalf + p0[0], -40 + p0[1], p0[2], 1, "x", false, effConn, boreScale(28), boreScale(18), 28, 0, pScale);
        } else {
          pushFlangeRing(faces, -glHalf + p0[0], -40 + p0[1], p0[2], fOuter, boreScale(19), fThick, "x", "ss316", "boreDark", 0, isRJ, boltCount);
          pushFlangeRing(faces, glHalf + p0[0], -40 + p0[1], p0[2], fOuter, boreScale(19), fThick, "x", "ss316", "boreDark", 0, isRJ, boltCount);
        }

        const yTilt = isY ? -0.62 : 0;
        const neckTmp = [];
        pushCyl(neckTmp, p0[0], -8 + p0[1], p0[2], 36 * pScale, 40 * pScale, 44, "y", 26, "ss316", 0, false);
        pushFlangeRing(neckTmp, p0[0], 12 + p0[1], p0[2], 50 * pScale, 26, 10 * pScale, "y", "ss316", "boreDark", 0);
        pushYPatternSub(faces, neckTmp, 0, -34 + p0[1], p0[2], yTilt);

        const p1 = partOffset(t, 1, N, 0, 40, 0);
        const sTmp = [];
        pushAnnulus(sTmp, p1[0], -22 + p1[1], p1[2], boreScale(23), boreScale(13), 10, "y", "bronze", 1);
        pushYPatternSub(faces, sTmp, 0, -34 + p1[1], p1[2], yTilt);

        const p2 = partOffset(t, 2, N, 0, 64, 0);
        const dTmp = [];
        pushLathe(dTmp, [[4, -14], [boreScale(17), -2], [boreScale(17), 10], [10, 14]], p2[0], -4 + p2[1], p2[2], "y", 22, "machined", 2);
        if (isSC) pushHelixSpring(dTmp, p2[0], 14 + p2[1], p2[2], 10, 2.4, 18, 4, "y", "bronze", 2);
        pushYPatternSub(faces, dTmp, 0, -34 + p2[1], p2[2], yTilt);

        const p3 = partOffset(t, 3, N, 0, 76, 0);
        const gTmp = [];
        pushAnnulus(gTmp, p3[0], 18 + p3[1], p3[2], 38 * pScale, 27, 5, "y", "grafoil", 3);
        pushYPatternSub(faces, gTmp, 0, -34 + p3[1], p3[2], yTilt);

        const p4 = partOffset(t, 4, N, 0, 128, 0);
        const stTmp = [];
        if (isBellows) pushHelixSpring(stTmp, p4[0], 34 + p4[1], p4[2], 14, 3.2, 34, 6, "y", "machined", 4);
        pushThreadedShaft(stTmp, p4[0], 70 + p4[1], p4[2], 7.5, 92, 10, "y", "machined", 4);
        pushYPatternSub(faces, stTmp, 0, -34 + p4[1], p4[2], yTilt);

        const p5 = partOffset(t, 5, N, 0, 100, 0);
        const bTmp = [];
        pushFlangeRing(bTmp, p5[0], 24 + p5[1], p5[2], 50 * pScale, 18, 10 * pScale, "y", "castDark", "boreDark", 5);
        pushBox(bTmp, -22 + p5[0], 68 + p5[1], p5[2], 10, 56, 15, "castDark", 5);
        pushBox(bTmp, 22 + p5[0], 68 + p5[1], p5[2], 10, 56, 15, "castDark", 5);
        pushCyl(bTmp, p5[0], 98 + p5[1], p5[2], 24, 22, 14, "y", 22, "castDark", 5, true);
        pushYPatternSub(faces, bTmp, 0, -34 + p5[1], p5[2], yTilt);

        const p6 = partOffset(t, 6, N, 0, 90, 0);
        const pkTmp = [];
        pushChevronPack(pkTmp, p6[0], 40 + p6[1], p6[2], 8, 16, 5, 4.2, "y", packMat, "bronze", 6);
        pushYPatternSub(faces, pkTmp, 0, -34 + p6[1], p6[2], yTilt);

        const p7 = partOffset(t, 7, N, 0, 112, 0);
        const flTmp = [];
        pushBox(flTmp, p7[0], 54 + p7[1], p7[2], 40, 7, 16, "ss316", 7);
        if (isLD) {
          pushChevronPack(flTmp, -14 + p7[0], 62 + p7[1], p7[2], 3, 7, 3, 2.5, "y", "bronze", "machined", 7);
          pushChevronPack(flTmp, 14 + p7[0], 62 + p7[1], p7[2], 3, 7, 3, 2.5, "y", "bronze", "machined", 7);
        }
        pushYPatternSub(faces, flTmp, 0, -34 + p7[1], p7[2], yTilt);

        const p8 = partOffset(t, 8, N, 0, 74, 42);
        const btTmp = [];
        pushBoltCircle(btTmp, p8[0], 19 + p8[1], p8[2], 41 * pScale, boltCount, 5.2 * pScale, 32, "y", "machined", "bronze", 8, true);
        pushYPatternSub(faces, btTmp, 0, -34 + p8[1], p8[2], yTilt);

        const p9 = partOffset(t, 9, N, 0, 162, 0);
        const hwTmp = [];
        pushCyl(hwTmp, p9[0], 106 + p9[1], p9[2], 13, 12, 14, "y", 16, "bronze", 9, true);
        if (isGear) {
          pushBox(hwTmp, 18 + p9[0], 116 + p9[1], p9[2], 46, 26, 30, "blueCoat", 9);
          pushTorus(hwTmp, 52 + p9[0], 116 + p9[1], p9[2], 32, 4.5, "x", 22, 8, "machined", 9);
        } else {
          pushHandwheel(hwTmp, p9[0], 116 + p9[1], p9[2], 52, 3, "ss316", "bronze", 9);
        }
        pushYPatternSub(faces, hwTmp, 0, -34 + p9[1], p9[2], yTilt);

      } else if (type === "butterfly") {
        const isWafer = state.configCode === "WAF" || (state.configCode !== "LUG" && state.configCode !== "DF" && (style === "bfv-wafer" || style === "bfv-concentric"));
        const isDoubleFlange = state.configCode === "DF";
        const isGear = state.optionCode === "WG";
        const bfScale = 0.78 + 0.22 * sScale;

        const p0 = partOffset(t, 0, N, 0, -24, 0);
        const rBore = Math.round(44 * bfScale);
        const rOuter = Math.round(62 * bfScale * (0.94 + 0.08 * pScale));
        const bfThick = Math.round(32 * bfScale * pScale);
        pushFlangeRing(faces, p0[0], -18 + p0[1], p0[2], rOuter, rBore, bfThick, "x", "ss316", "boreDark", 0, false, boltCount);
        if (isDoubleFlange) {
          pushFlangeRing(faces, -Math.round(bfThick * 0.55) + p0[0], -18 + p0[1], p0[2], rOuter + 14, rBore, 10, "x", "ss316", "boreDark", 0, false, boltCount);
          pushFlangeRing(faces, Math.round(bfThick * 0.55) + p0[0], -18 + p0[1], p0[2], rOuter + 14, rBore, 10, "x", "ss316", "boreDark", 0, false, boltCount);
        } else if (!isWafer) {
          for (let li = 0; li < 8; li++) {
            const ang = (li / 8) * Math.PI * 2 + 0.39;
            pushCyl(faces, p0[0], -18 + Math.sin(ang) * (rOuter + 8) + p0[1], Math.cos(ang) * (rOuter + 8) + p0[2], 11, 11, Math.round(28 * bfScale * pScale), "x", 16, "ss316", 0, true);
          }
        }
        pushCyl(faces, p0[0], 64 + p0[1], p0[2], 16, 16, 46, "y", 18, "ss316", 0, true);

        const p1 = partOffset(t, 1, N, -78, 0, 0);
        pushAnnulus(faces, 10 + p1[0], -18 + p1[1], p1[2], rBore + 10, rBore - 2, 12, "x", packMat, 1);

        const p2 = partOffset(t, 2, N, 72, 0, 0);
        const tmpDisc = [];
        pushCyl(tmpDisc, 0, 0, 0, rBore - 4, rBore - 4, 10 * pScale, "x", 26, "machined", 2, true);
        for (const f of tmpDisc) {
          f.pts = f.pts.map((pt) => {
            const rp = rotatePointAround(pt, 0, 0.36, 0);
            return [rp[0] + p2[0], rp[1] - 18 + p2[1], rp[2] + p2[2]];
          });
          faces.push(f);
        }

        const p3 = partOffset(t, 3, N, 0, 64, 0);
        pushAnnulus(faces, p3[0], 34 + p3[1], p3[2], 13, 8, 12, "y", "bronze", 3);
        pushAnnulus(faces, p3[0], -68 + p3[1], p3[2], 13, 8, 12, "y", "bronze", 3);

        const p4 = partOffset(t, 4, N, 0, 128, 0);
        pushCyl(faces, p4[0], 18 + p4[1], p4[2], 7.5, 7.5, 198, "y", 18, "machined", 4, true);

        const p5 = partOffset(t, 5, N, 0, -58, 0);
        pushAnnulus(faces, p5[0], -84 + p5[1], p5[2], 22, 6, 4, "y", "grafoil", 5);
        pushCyl(faces, p5[0], -90 + p5[1], p5[2], 22, 22, 10, "y", 18, "castDark", 5, true);

        const p6 = partOffset(t, 6, N, 0, 96, 0);
        pushChevronPack(faces, p6[0], 76 + p6[1], p6[2], 8, 14.5, 4, 4.5, "y", packMat, "bronze", 6);

        const p7 = partOffset(t, 7, N, 0, 120, 0);
        pushFlangeRing(faces, p7[0], 92 + p7[1], p7[2], 32, 10, 8, "y", "castDark", "boreDark", 7);
        pushBoltCircle(faces, p7[0], 92 + p7[1], p7[2], 24, 4, 4.5, 22, "y", "machined", "bronze", 7);

        const p8 = partOffset(t, 8, N, 0, 144, 0);
        pushBox(faces, 14 + p8[0], 104 + p8[1], p8[2], 46, 5, 36, "ss316", 8);

        const p9 = partOffset(t, 9, N, 0, 174, 0);
        if (isGear) {
          pushBox(faces, 16 + p9[0], 118 + p9[1], p9[2], 48, 28, 36, "blueCoat", 9);
          pushTorus(faces, 54 + p9[0], 118 + p9[1], p9[2], 32, 4.5, "x", 22, 8, "machined", 9);
        } else {
          pushCyl(faces, p9[0], 118 + p9[1], p9[2], 14, 14, 20, "y", 18, "castDark", 9, true);
          pushBox(faces, 52 + p9[0], 122 + p9[1], p9[2], 96, 9, 14, "machined", 9);
          pushBox(faces, 86 + p9[0], 122 + p9[1], p9[2], 50, 13, 18, "grafoil", 9);
          pushRotBox(faces, 48 + p9[0], 108 + p9[1], p9[2], 74, 6, 10, 0, 0, -0.14, "castDark", 9);
        }

      } else if (type === "control") {
        const is3Way = style === "ctrl-3way";
        const isCage = style === "ctrl-cage" || state.seriesCode === "CV-CGE";
        const isTM = state.optionCode === "TM";
        const isDA = state.optionCode === "DA";
        const cSpanScale = 0.8 + 0.2 * sScale;
        const cHalf = Math.round(66 * cSpanScale);
        const fOuter = Math.round(48 * fScale * cSpanScale);
        const fThick = Math.round(14 * pScale);

        const p0 = partOffset(t, 0, N, 0, -28, 0);
        pushLathe(faces, [[boreScale(22), -cHalf + 6], [boreScale(30), -28], [42 * pScale, 0], [boreScale(30), 28], [boreScale(22), cHalf - 6]], p0[0], -56 + p0[1], p0[2], "x", 24, "ss316", 0);
        pushFlangeRing(faces, -cHalf + p0[0], -56 + p0[1], p0[2], fOuter, boreScale(18), fThick, "x", "ss316", "boreDark", 0, isRJ, boltCount);
        pushFlangeRing(faces, cHalf + p0[0], -56 + p0[1], p0[2], fOuter, boreScale(18), fThick, "x", "ss316", "boreDark", 0, isRJ, boltCount);
        pushCyl(faces, p0[0], -24 + p0[1], p0[2], 34 * pScale, 38 * pScale, 36, "y", 22, "ss316", 0, false);
        pushBox(faces, p0[0], -6 + p0[1], p0[2], 66 * pScale, 12, 66 * pScale, "ss316", 0);
        if (is3Way) pushFlangeRing(faces, p0[0], -100 + p0[1], p0[2], fOuter * 0.96, boreScale(18), fThick, "y", "ss316", "boreDark", 0, isRJ, boltCount);

        const p1 = partOffset(t, 1, N, 0, 34, 0);
        pushAnnulus(faces, p1[0], -36 + p1[1], p1[2], boreScale(22), boreScale(12), 9, "y", "bronze", 1);

        const p2 = partOffset(t, 2, N, 0, 58, 0);
        pushCyl(faces, p2[0], -20 + p2[1], p2[2], 20, 20, 24, "y", 18, "castDark", 2, true);
        if (isCage) {
          pushAnnulus(faces, p2[0], -20 + p2[1], p2[2], 23, 18, 22, "y", "bronze", 2);
        }
        pushLathe(faces, [[3.5, -12], [boreScale(15), 0], [boreScale(15), 10], [8, 14]], p2[0], -18 + p2[1], p2[2], "y", 18, "machined", 2);

        const p3 = partOffset(t, 3, N, 0, 76, 0);
        pushTorus(faces, p3[0], -14 + p3[1], p3[2], 16, 2.5, "y", 18, 6, packMat, 3);
        pushAnnulus(faces, p3[0], -2 + p3[1], p3[2], 32 * pScale, 22, 5, "y", "grafoil", 3);

        const p4 = partOffset(t, 4, N, 0, 100, 0);
        pushBox(faces, p4[0], 6 + p4[1], p4[2], 66 * pScale, 10, 66 * pScale, "castDark", 4);
        pushCyl(faces, p4[0], 42 + p4[1], p4[2], 6.5, 6.5, 86, "y", 16, "machined", 4, true);
        pushBox(faces, -28 + p4[0], 42 + p4[1], p4[2], 10, 64, 16, "castDark", 4);
        pushBox(faces, 28 + p4[0], 42 + p4[1], p4[2], 10, 64, 16, "castDark", 4);
        pushCyl(faces, p4[0], 74 + p4[1], p4[2], 32, 32, 10, "y", 22, "castDark", 4, true);

        const p5 = partOffset(t, 5, N, 0, 102, 0);
        pushChevronPack(faces, p5[0], 18 + p5[1], p5[2], 7.5, 14, 4, 4.2, "y", packMat, "bronze", 5);

        const p6 = partOffset(t, 6, N, 0, 118, 0);
        pushBox(faces, p6[0], 28 + p6[1], p6[2], 34, 7, 16, "machined", 6);
        pushAnnulus(faces, p6[0], 34 + p6[1], p6[2], 12, 7, 5, "y", "bronze", 6);

        const p7 = partOffset(t, 7, N, 0, 76, 42);
        pushBoltCircle(faces, p7[0], 4 + p7[1], p7[2], 32 * pScale, 4, 4.8 * pScale, 28, "y", "machined", "bronze", 7);
        pushBox(faces, 14 + p7[0], 46 + p7[1], 14 + p7[2], 22, 24, 3, "machined", 7);

        const p8 = partOffset(t, 8, N, 0, 146, 0);
        pushLathe(faces, [[22, 0], [52, 8], [72, 22], [80, 26]], p8[0], 78 + p8[1], p8[2], "y", 28, "blueCoat", 8);
        for (let si = 0; si < 6; si++) {
          const ang = (si / 6) * Math.PI * 2;
          pushHelixSpring(faces, Math.cos(ang) * 34 + p8[0], 54 + p8[1], Math.sin(ang) * 34 + p8[2], 8, 2.2, 32, 4, "y", "machined", 8);
        }
        if (isDA) {
          pushCyl(faces, 52 + p8[0], 90 + p8[1], 24 + p8[2], 6, 6, 12, "x", 12, "bronze", 8, false);
        }

        const p9 = partOffset(t, 9, N, 0, 182, 0);
        pushAnnulus(faces, p9[0], 105 + p9[1], p9[2], 78, 12, 4, "y", "viton", 9);
        pushLathe(faces, [[80, 0], [72, 6], [66, 28], [46, 36], [10, 38]], p9[0], 108 + p9[1], p9[2], "y", 28, "blueCoat", 9);
        pushBoltCircle(faces, p9[0], 106 + p9[1], p9[2], 75, 12, 3.8, 18, "y", "machined", "machined", 9, true);
        if (!isDA) {
          pushCyl(faces, 52 + p9[0], 124 + p9[1], 24 + p9[2], 6, 6, 12, "x", 12, "bronze", 9, false);
        }
        if (isTM) {
          pushThreadedShaft(faces, p9[0], 158 + p9[1], p9[2], 6, 26, 5, "y", "machined", 9);
          pushHandwheel(faces, p9[0], 172 + p9[1], p9[2], 42, 3, "ss316", "bronze", 9);
        }
      }

      return faces;
    }

    function resolveMat(matKey, partIdx) {
      const base = BASE_MATS[matKey] || BASE_MATS.ss316;
      const isAlloyMat = (matKey === "ss316" || matKey === "castDark") && ALLOY_RGB[state.materialCode];
      const alloyRgb = isAlloyMat
        ? (matKey === "ss316"
            ? ALLOY_RGB[state.materialCode]
            : [Math.round(ALLOY_RGB[state.materialCode][0] * 0.66), Math.round(ALLOY_RGB[state.materialCode][1] * 0.69), Math.round(ALLOY_RGB[state.materialCode][2] * 0.72)])
        : base.rgb;

      if (state.highlightedPart === partIdx) return { spec: BASE_MATS.inspectSelect, tag: "inspect" };
      if (state.changedParts.has(partIdx)) {
        if (state.changedField === "seal" || state.changedField === "material") {
          // Preserve distinct Devlon / PEEK / PTFE / Alloy colors while framing with an orange highlight outline
          const warmTint = state.changedField === "material" ? 0.14 : 0.04;
          const rgb = [
            Math.round(alloyRgb[0] * (1 - warmTint) + 242 * warmTint),
            Math.round(alloyRgb[1] * (1 - warmTint) + 108 * warmTint),
            Math.round(alloyRgb[2] * (1 - warmTint) + 18 * warmTint),
          ];
          return { spec: { ...base, rgb }, tag: "changed-truecolor" };
        }
        if (matKey === "boreDark") return { spec: base, tag: "changed" };
        return { spec: BASE_MATS.configChanged, tag: "changed" };
      }
      if (isAlloyMat) return { spec: { ...base, rgb: alloyRgb }, tag: "" };
      return { spec: base, tag: "" };
    }

    // Studio metallic reflection curve + Blinn-Phong specular + cavity ambient occlusion
    function shadePoly(normView, matSpec, cavityAO) {
      const d1 = Math.max(0, dot(normView, lightKey));
      const d2 = Math.max(0, dot(normView, lightFill));
      const halfVec = normalize([lightKey[0], lightKey[1], lightKey[2] + 0.96]);
      const ndh = Math.max(0, dot(normView, halfVec));
      const specPrimary = Math.pow(ndh, matSpec.shininess) * matSpec.spec;
      const specBroad = Math.pow(ndh, Math.max(8, matSpec.shininess * 0.25)) * matSpec.metal * 0.22;

      const envCoord = normView[1] * 0.65 + normView[0] * 0.35;
      const horizonBand = Math.exp(-Math.pow((envCoord - 0.14) * 4.2, 2)) * 0.36 * matSpec.metal;
      const darkPocket = Math.exp(-Math.pow((envCoord + 0.28) * 5.0, 2)) * 0.14 * matSpec.metal;
      const rimBand = Math.pow(1 - Math.max(0, normView[2]), 2.5) * 0.2 * matSpec.metal;

      const shade = Math.max(
        0.15,
        (matSpec.ambient + d1 * matSpec.diff + d2 * 0.26 + normView[1] * 0.08 + horizonBand + rimBand - darkPocket) * cavityAO
      );
      const specBoost = Math.round((specPrimary + specBroad) * 145 * Math.min(1, cavityAO + 0.12));
      const r = Math.min(255, Math.max(0, Math.round(matSpec.rgb[0] * shade) + specBoost));
      const g = Math.min(255, Math.max(0, Math.round(matSpec.rgb[1] * shade) + specBoost));
      const b = Math.min(255, Math.max(0, Math.round(matSpec.rgb[2] * shade) + specBoost));
      return `rgb(${r},${g},${b})`;
    }

    function drawTurntableStage() {
      const floorY = -114 - 16 * getExplodeAmt();
      const outerR = 148;
      const innerR = 102;
      ctx.save();
      ctx.strokeStyle = "rgba(15, 23, 42, 0.13)";
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      for (let i = 0; i <= 48; i++) {
        const ang = (i / 48) * Math.PI * 2;
        const p = project([Math.cos(ang) * outerR, floorY, Math.sin(ang) * outerR]);
        if (i === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      }
      ctx.stroke();

      ctx.strokeStyle = "rgba(0, 65, 205, 0.15)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let i = 0; i <= 40; i++) {
        const ang = (i / 40) * Math.PI * 2;
        const p = project([Math.cos(ang) * innerR, floorY, Math.sin(ang) * innerR]);
        if (i === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      }
      ctx.stroke();

      ctx.strokeStyle = "rgba(15, 23, 42, 0.2)";
      ctx.beginPath();
      for (let i = 0; i < 12; i++) {
        const ang = (i / 12) * Math.PI * 2;
        const p1 = project([Math.cos(ang) * (outerR - 8), floorY, Math.sin(ang) * (outerR - 8)]);
        const p2 = project([Math.cos(ang) * (outerR + 3), floorY, Math.sin(ang) * (outerR + 3)]);
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
      }
      ctx.stroke();
      ctx.restore();
    }

    function render(now) {
      const dt = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;

      if (state.highlightedPart !== -1) {
        state.progress += (0.4 - state.progress) * Math.min(1, dt * 6);
        onStateChange?.(state.progress, "inspect", state.highlightedPart, state.changedParts, state.changeFieldLabel, state.zoom);
      } else if (state.mode === "assembling") {
        state.progress += dt * 0.22;
        if (state.progress >= 1) {
          state.progress = 1;
          state.mode = "assembled";
        }
        onStateChange?.(state.progress, state.mode, activeSlotIndex(state.progress, state.partCount), state.changedParts, state.changeFieldLabel, state.zoom);
      } else if (state.mode === "explore") {
        state.progress += (0.06 - state.progress) * Math.min(1, dt * 5.2);
        onStateChange?.(state.progress, "explore", -1, state.changedParts, state.changeFieldLabel, state.zoom);
      } else {
        onStateChange?.(state.progress, "assembled", -1, state.changedParts, state.changeFieldLabel, state.zoom);
      }

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const bgGrad = ctx.createRadialGradient(logicalW * 0.5, logicalH * 0.42, 40, logicalW * 0.5, logicalH * 0.5, 560);
      bgGrad.addColorStop(0, "#FFFFFF");
      bgGrad.addColorStop(0.65, "#F2F5FA");
      bgGrad.addColorStop(1, "#E2E8F2");
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, logicalW, logicalH);

      const shGrad = ctx.createRadialGradient(logicalW / 2, logicalH - 42, 18, logicalW / 2, logicalH - 42, 240);
      shGrad.addColorStop(0, "rgba(15, 23, 42, 0.14)");
      shGrad.addColorStop(1, "rgba(15, 23, 42, 0)");
      ctx.fillStyle = shGrad;
      ctx.beginPath();
      ctx.ellipse(logicalW / 2, logicalH - 42, 240, 42, 0, 0, Math.PI * 2);
      ctx.fill();

      drawTurntableStage();

      const rawFaces = buildGeometry(state.progress);

      // Enlarge changed/highlighted parts ("make that part big") smoothly in 3D space
      const emphasisSet = new Set(state.changedParts);
      if (state.highlightedPart !== -1) emphasisSet.add(state.highlightedPart);
      if (emphasisSet.size > 0) {
        const ageMs = Math.max(0, now - state.changedAtTs);
        const pulse = ageMs < 1400 ? 0.06 * Math.sin((ageMs / 1400) * Math.PI) : 0;
        applyChangedPartEmphasis(rawFaces, emphasisSet, 1.26 + pulse, getExplodeAmt());
      }

      // Check if an internal component is highlighted/changed without outer body (index 0) selected:
      // If so, reveal it cleanly through semi-transparent X-ray body walls when assembled
      const xrayOuterBody =
        emphasisSet.size > 0 &&
        !emphasisSet.has(0) &&
        Array.from(emphasisSet).some((idx) => idx >= 1 && idx <= 5) &&
        state.progress >= 0.85;

      // Projected 3D silhouette shadow cast dynamically onto turntable plane
      ctx.save();
      ctx.fillStyle = "rgba(15, 23, 42, 0.036)";
      const explode = getExplodeAmt();
      const floorShadowY = -113 - 16 * explode;
      for (let si = 0; si < rawFaces.length; si += 3) {
        const fPts = rawFaces[si].pts;
        if (fPts.length < 3) continue;
        ctx.beginPath();
        for (let k = 0; k < fPts.length; k++) {
          const p = fPts[k];
          const dy = Math.max(0, p[1] - floorShadowY);
          const sp = project([p[0] - dy * 0.24, floorShadowY, p[2] - dy * 0.18]);
          if (k === 0) ctx.moveTo(sp.x, sp.y);
          else ctx.lineTo(sp.x, sp.y);
        }
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();

      if (state.progress < 0.96) {
        const axY1 = project([0, -110 - 16 * explode, 0]), axY2 = project([0, 185 + 95 * explode, 0]);
        const axX1 = project([-175, -18, 0]), axX2 = project([175, -18, 0]);
        ctx.save();
        ctx.setLineDash([5, 5]);
        ctx.strokeStyle = "rgba(0, 65, 205, 0.26)";
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(axY1.x, axY1.y);
        ctx.lineTo(axY2.x, axY2.y);
        ctx.moveTo(axX1.x, axX1.y);
        ctx.lineTo(axX2.x, axX2.y);
        ctx.stroke();
        ctx.restore();
      }

      const polyList = [];
      const partScreenAccum = new Map();

      for (const face of rawFaces) {
        const v0 = face.pts[0], v1 = face.pts[1], v2 = face.pts[2];
        const n = normalize(cross(subVec(v1, v0), subVec(v2, v0)));
        const vn = applyMat3(state.rotMat, n);
        if (vn[2] <= -0.04) continue;

        const proj = face.pts.map(project);
        const avgZ = proj.reduce((acc, p) => acc + p.z, 0) / proj.length;
        const cx = (v0[0] + v2[0]) * 0.5;
        const cy = (v0[1] + v2[1]) * 0.5;
        const cz = (v0[2] + v2[2]) * 0.5;
        const radialDist = Math.hypot(cx, cy * 0.7, cz);
        const cavityAO = Math.max(0.76, Math.min(1.06, 0.85 + Math.min(0.18, radialDist / 340) + n[1] * 0.08));

        const { spec, tag } = resolveMat(face.matKey, face.partIdx);
        const fill = shadePoly(vn, spec, cavityAO);

        if (face.partIdx !== undefined && emphasisSet.has(face.partIdx)) {
          let acc = partScreenAccum.get(face.partIdx);
          if (!acc) {
            acc = { sumX: 0, sumY: 0, n: 0, maxZ: -9999 };
            partScreenAccum.set(face.partIdx, acc);
          }
          acc.sumX += proj[0].x;
          acc.sumY += proj[0].y;
          acc.n += 1;
          if (avgZ > acc.maxZ) acc.maxZ = avgZ;
        }

        const alpha = xrayOuterBody && face.partIdx === 0 ? 0.22 : 1;
        polyList.push({ pts: proj, z: avgZ, fill, smooth: face.smooth, tag, nz: vn[2], alpha });
      }

      polyList.sort((a, b) => a.z - b.z);

      for (const poly of polyList) {
        ctx.save();
        if (poly.alpha < 1) ctx.globalAlpha = poly.alpha;
        ctx.beginPath();
        ctx.moveTo(poly.pts[0].x, poly.pts[0].y);
        for (let i = 1; i < poly.pts.length; i++) {
          ctx.lineTo(poly.pts[i].x, poly.pts[i].y);
        }
        ctx.closePath();
        ctx.fillStyle = poly.fill;
        ctx.fill();
        if (poly.tag === "inspect") {
          ctx.strokeStyle = "rgba(0, 50, 175, 0.9)";
          ctx.lineWidth = 1.25;
        } else if (poly.tag === "changed-truecolor") {
          ctx.strokeStyle = "rgba(234, 88, 12, 0.92)";
          ctx.lineWidth = 1.65;
        } else if (poly.tag === "changed") {
          ctx.strokeStyle = "rgba(180, 55, 0, 0.9)";
          ctx.lineWidth = 1.25;
        } else if (poly.smooth) {
          ctx.strokeStyle = poly.fill;
          ctx.lineWidth = 0.72;
        } else {
          ctx.strokeStyle = poly.nz > 0.45 ? "rgba(255, 255, 255, 0.18)" : "rgba(15, 23, 42, 0.22)";
          ctx.lineWidth = 0.72;
        }
        ctx.stroke();
        ctx.restore();
      }

      // Draw enlarged CAD Callout Pin on highlighted or modified component in 3D space
      const focusIdx =
        state.highlightedPart !== -1
          ? state.highlightedPart
          : state.changedParts.size > 0
            ? Array.from(state.changedParts)[0]
            : -1;
      if (focusIdx !== -1 && partScreenAccum.has(focusIdx)) {
        const acc = partScreenAccum.get(focusIdx);
        const px = acc.sumX / acc.n;
        const py = acc.sumY / acc.n;
        const rawName = state.partNames[focusIdx] || `Component ${focusIdx + 1}`;
        const isBlue = state.highlightedPart !== -1;
        const line1 = isBlue
          ? `Inspecting (+26% Enlarged): ${rawName}`
          : `Changed per Necessity (+26% Enlarged): ${rawName}`;
        const line2 = !isBlue && state.changeShortNote ? state.changeShortNote : "";
        const cardH = line2 ? 44 : 28;

        ctx.save();
        ctx.font = "700 12px Roboto, system-ui, sans-serif";
        const w1 = ctx.measureText(line1).width;
        ctx.font = "500 11px Roboto, system-ui, sans-serif";
        const w2 = line2 ? ctx.measureText(line2).width : 0;
        const tw = Math.min(360, Math.max(w1, w2) + 22);
        const onRight = px < logicalW * 0.56;
        const bx = Math.max(16, Math.min(logicalW - tw - 16, onRight ? px + 44 : px - tw - 44));
        const by = Math.max(18, Math.min(logicalH - cardH - 34, py - 24));

        ctx.strokeStyle = isBlue ? "#0052EB" : "#EA580C";
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(onRight ? bx : bx + tw, by + cardH * 0.45);
        ctx.stroke();

        ctx.fillStyle = isBlue ? "#0052EB" : "#EA580C";
        ctx.beginPath();
        ctx.arc(px, py, 4.4, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = "#FFFFFF";
        ctx.strokeStyle = isBlue ? "#0052EB" : "#EA580C";
        ctx.lineWidth = 1.5;
        ctx.fillRect(bx, by, tw, cardH);
        ctx.strokeRect(bx, by, tw, cardH);

        ctx.font = "700 12px Roboto, system-ui, sans-serif";
        ctx.fillStyle = isBlue ? "#0041CD" : "#C2410C";
        ctx.fillText(line1, bx + 10, by + 18, tw - 20);
        if (line2) {
          ctx.font = "500 11px Roboto, system-ui, sans-serif";
          ctx.fillStyle = "#334155";
          ctx.fillText(line2, bx + 10, by + 35, tw - 20);
        }
        ctx.restore();
      }

      // CAD HUD scale / orbit indicator in viewport corner
      ctx.save();
      ctx.font = "600 11.5px Roboto, system-ui, sans-serif";
      ctx.fillStyle = "rgba(11, 15, 23, 0.58)";
      ctx.fillText(
        `${state.seriesCode} · ${state.configCode} · ${state.pressureCode} · ${state.materialCode} · ${Math.round(state.zoom * 100)}% Zoom (Pinch / Drag 360°)`,
        16,
        logicalH - 14
      );
      ctx.restore();

      requestAnimationFrame(render);
    }

    requestAnimationFrame(render);

    return {
      configure(next, changedField, changeFieldLabel, changeShortNote) {
        Object.assign(state, next);
        state.highlightedPart = -1;
        state.mode = "assembling";
        state.progress = 0.02;
        state.changedAtTs = performance.now();
        state.changedField = changedField || "";
        if (changedField) {
          state.changedParts = new Set(getChangedParts(state.valveType, changedField));
          state.changeFieldLabel = changeFieldLabel || "";
          state.changeShortNote = changeShortNote || "";
        } else {
          state.changedParts = new Set();
          state.changeFieldLabel = "";
          state.changeShortNote = "";
        }
      },
      toggleExplore() {
        state.highlightedPart = -1;
        state.mode = state.mode === "explore" ? "assembling" : "explore";
        return state.mode === "explore";
      },
      isExploring() {
        return state.mode === "explore";
      },
      setHighlightedPart(idx) {
        state.highlightedPart = idx;
      },
      clearChangeHighlight() {
        state.changedParts = new Set();
        state.changedField = "";
        state.changeFieldLabel = "";
        state.changeShortNote = "";
        state.highlightedPart = -1;
      },
      zoomBy(factor) {
        state.zoom = clampZoom(state.zoom * factor);
        return state.zoom;
      },
      setZoom(nextZoom) {
        state.zoom = clampZoom(nextZoom);
        return state.zoom;
      },
      getZoom() {
        return state.zoom;
      },
      resetView() {
        state.rotMat = defaultIsoMatrix();
        state.zoom = 1;
        return state.zoom;
      },
    };
  }

  global.JMCPValveAssembly3D = { init: createValveAssemblyController };
})(window);
