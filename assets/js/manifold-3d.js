/**
 * JMCP Valves — Real-Time 3D 5-Valve Manifold Canvas Renderer
 * Perspective-projected, flat-shaded 3D manifold block with 5 upright
 * octagonal valve bonnets and 5 sequentially rotating 3D T-bar knobs (V1–V5).
 */
(function (global) {
  function hexToRgb(hex) {
    const clean = hex.replace("#", "");
    const num = parseInt(clean, 16);
    return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
  }

  function shadeColor(rgb, factor) {
    const r = Math.max(0, Math.min(255, Math.round(rgb[0] * factor)));
    const g = Math.max(0, Math.min(255, Math.round(rgb[1] * factor)));
    const b = Math.max(0, Math.min(255, Math.round(rgb[2] * factor)));
    return `rgb(${r},${g},${b})`;
  }

  function rotateY(p, angle) {
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    return [p[0] * c + p[2] * s, p[1], -p[0] * s + p[2] * c];
  }

  function rotateX(p, angle) {
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    return [p[0], p[1] * c - p[2] * s, p[1] * s + p[2] * c];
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

  function createBoxFaces(cx, cy, cz, w, h, d, baseRgb, knobAngle, pivotX, pivotZ) {
    const hw = w / 2;
    const hh = h / 2;
    const hd = d / 2;
    const localVerts = [
      [-hw, -hh, -hd], // 0: L B Back
      [hw, -hh, -hd],  // 1: R B Back
      [hw, hh, -hd],   // 2: R T Back
      [-hw, hh, -hd],  // 3: L T Back
      [-hw, -hh, hd],  // 4: L B Front
      [hw, -hh, hd],   // 5: R B Front
      [hw, hh, hd],    // 6: R T Front
      [-hw, hh, hd],   // 7: L T Front
    ];

    const worldVerts = localVerts.map((v) => {
      let wx = cx + v[0];
      let wy = cy + v[1];
      let wz = cz + v[2];
      if (knobAngle) {
        const rel = rotateY([wx - pivotX, wy, wz - pivotZ], knobAngle);
        wx = pivotX + rel[0];
        wy = rel[1];
        wz = pivotZ + rel[2];
      }
      return [wx, wy, wz];
    });

    // Verified CCW outward winding in right-handed (X right, Y up, Z toward camera) space
    const quadIndices = [
      [4, 5, 6, 7], // front (+Z)
      [1, 0, 3, 2], // back (-Z)
      [7, 6, 2, 3], // top (+Y)
      [0, 1, 5, 4], // bottom (-Y)
      [5, 1, 2, 6], // right (+X)
      [0, 4, 7, 3], // left (-X)
    ];

    return quadIndices.map((idx) => ({
      pts: idx.map((i) => worldVerts[i]),
      baseRgb,
    }));
  }

  function init3DManifold(canvas) {
    if (!canvas) return null;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const logicalW = 640;
    const logicalH = 260;
    canvas.width = logicalW * dpr;
    canvas.height = logicalH * dpr;

    const cBody = hexToRgb("#263347");
    const cDarkSteel = hexToRgb("#111827");
    const cFlange = hexToRgb("#526075");
    const cStem = hexToRgb("#B8C4D4");
    const cBlue = hexToRgb("#0041CD");
    const cBlack = hexToRgb("#161D2B");
    const lightDir = normalize([0.42, 0.84, 0.56]);

    const camYaw = -0.34;
    const camPitch = 0.42;
    const camDist = 470;
    const fov = 490;

    function project(pt) {
      let p = rotateY(pt, camYaw);
      p = rotateX(p, camPitch);
      const zCam = p[2] - camDist;
      const scale = fov / -zCam;
      return {
        x: logicalW / 2 + p[0] * scale,
        y: logicalH / 2 + 12 - p[1] * scale,
        z: zCam,
      };
    }

    const valveXs = [-144, -72, 0, 72, 144];
    const startTime = performance.now();
    let rafId = null;

    const prefersReduced =
      window.matchMedia &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    function drawFrame(now) {
      const elapsedSec = (now - startTime) / 1000;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, logicalW, logicalH);

      const faces = [];

      // Solid 3D base plate, machined manifold block, side flanges & front flow strip
      faces.push(...createBoxFaces(0, -34, 0, 392, 10, 86, cDarkSteel, 0, 0, 0));
      faces.push(...createBoxFaces(0, -10, 0, 356, 38, 62, cBody, 0, 0, 0));
      faces.push(...createBoxFaces(-190, -10, 0, 24, 54, 74, cFlange, 0, 0, 0));
      faces.push(...createBoxFaces(190, -10, 0, 24, 54, 74, cFlange, 0, 0, 0));
      faces.push(...createBoxFaces(0, -10, 32, 340, 8, 3, cBlue, 0, 0, 0));

      // 5 upright 3D valve bonnets, stems & rotating 3D T-handle knobs
      valveXs.forEach((vx, idx) => {
        const isBleed = idx === 2;
        const knobColor = isBleed ? cBlack : cBlue;
        const capColor = isBleed ? cBlue : cBlack;

        // Stepped packing nut + bonnet collar + polished stem
        faces.push(...createBoxFaces(vx, 16, 0, 28, 14, 28, cFlange, 0, vx, 0));
        faces.push(...createBoxFaces(vx, 27, 0, 20, 10, 20, cDarkSteel, 0, vx, 0));
        faces.push(...createBoxFaces(vx, 40, 0, 10, 18, 10, cStem, 0, vx, 0));

        // Rotating 3D T-handle + cross-arm + top nut
        const angle = prefersReduced ? idx * 0.45 : elapsedSec * 2.5 + idx * 0.45;
        faces.push(...createBoxFaces(vx, 54, 0, 52, 10, 11, knobColor, angle, vx, 0));
        faces.push(...createBoxFaces(vx, 54, 0, 11, 10, 32, knobColor, angle, vx, 0));
        faces.push(...createBoxFaces(vx, 61, 0, 14, 6, 14, capColor, angle, vx, 0));
      });

      const renderList = [];
      for (const face of faces) {
        const v0 = face.pts[0];
        const v1 = face.pts[1];
        const v2 = face.pts[2];
        const n = normalize(cross(subVec(v1, v0), subVec(v2, v0)));

        let vn = rotateY(n, camYaw);
        vn = rotateX(vn, camPitch);
        if (vn[2] <= -0.02) continue;

        const projected = face.pts.map(project);
        const avgZ =
          (projected[0].z + projected[1].z + projected[2].z + projected[3].z) / 4;

        const diffuse = Math.max(0.32, dot(n, lightDir));
        const fill = shadeColor(face.baseRgb, 0.45 + diffuse * 0.72);

        renderList.push({
          pts: projected,
          z: avgZ,
          fill,
        });
      }

      renderList.sort((a, b) => a.z - b.z);

      for (const poly of renderList) {
        ctx.beginPath();
        ctx.moveTo(poly.pts[0].x, poly.pts[0].y);
        ctx.lineTo(poly.pts[1].x, poly.pts[1].y);
        ctx.lineTo(poly.pts[2].x, poly.pts[2].y);
        ctx.lineTo(poly.pts[3].x, poly.pts[3].y);
        ctx.closePath();
        ctx.fillStyle = poly.fill;
        ctx.fill();
        ctx.strokeStyle = "rgba(11, 15, 23, 0.35)";
        ctx.lineWidth = 0.9;
        ctx.stroke();
      }

      if (!prefersReduced && canvas.isConnected && !canvas.closest(".is-hidden")) {
        rafId = requestAnimationFrame(drawFrame);
      }
    }

    drawFrame(startTime);

    return {
      stop() {
        if (rafId !== null) {
          cancelAnimationFrame(rafId);
          rafId = null;
        }
      },
    };
  }

  global.JMCPManifold3D = { init: init3DManifold };
})(window);
