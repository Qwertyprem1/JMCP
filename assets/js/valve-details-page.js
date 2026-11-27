/**
 * JMCP Valve Details & Configuration Controller
 * - Highlights active valve in the unified Product Navbar
 * - Matches widescreen studio photo framing cleanly on every valve detail page
 * - Tracks which of the 8 configuration fields changed, enlarges & highlights affected 3D sections,
 *   and informs the user clearly with updated size, bore, face-to-face, and necessity feedback
 * - Supports phone pinch-zoom, UI +/- zoom buttons, Explore Part, and 360° angle reset
 */
(function () {
  const catalog = window.JMCPValveCatalog;
  const assemblyApi = window.JMCPValveAssembly3D;
  if (!catalog) return;

  const params = new URLSearchParams(window.location.search);
  const initialKey = (params.get("valve") || "needle").toLowerCase();
  const valve = catalog.valves[initialKey] || catalog.valves.needle;

  document.title = `${valve.name} — JMCP`;

  const crumbEl = document.getElementById("valveBreadcrumb");
  const titleEl = document.getElementById("valveTitle");
  const summaryEl = document.getElementById("valveSummary");
  const stdsEl = document.getElementById("valveStandards");
  const photoEl = document.getElementById("valvePhoto");
  const seriesDescEl = document.getElementById("seriesDesc");

  if (crumbEl) crumbEl.textContent = valve.name;
  if (titleEl) titleEl.textContent = valve.name;
  if (summaryEl) summaryEl.textContent = valve.summary;
  if (stdsEl) stdsEl.textContent = valve.standards;
  if (photoEl) {
    photoEl.setAttribute("src", valve.image);
    photoEl.setAttribute("alt", valve.name);
    photoEl.classList.add("is-widescreen-photo");
  }

  document.querySelectorAll(".product-subnav__link[data-valve]").forEach((link) => {
    link.classList.toggle("is-active", link.dataset.valve === valve.id);
  });

  const seriesSel = document.getElementById("cfgSeries");
  const configSel = document.getElementById("cfgConfig");
  const sizeSel = document.getElementById("cfgSize");
  const matSel = document.getElementById("cfgMaterial");
  const connSel = document.getElementById("cfgConnection");
  const sealSel = document.getElementById("cfgSeal");
  const pressSel = document.getElementById("cfgPressure");
  const optSel = document.getElementById("cfgOption");

  const partCodeEl = document.getElementById("partCodeValue");
  const orificeEl = document.getElementById("specOrificeValue");
  const quoteLinkEl = document.getElementById("quoteConfigLink");

  function fillSelect(sel, items, valueKey = "code", labelKey = "label") {
    if (!sel) return;
    const prev = sel.value;
    sel.innerHTML = "";
    items.forEach((item) => {
      const opt = document.createElement("option");
      opt.value = item[valueKey];
      opt.textContent = item[labelKey];
      sel.appendChild(opt);
    });
    if (items.some((i) => i[valueKey] === prev)) {
      sel.value = prev;
    }
  }

  fillSelect(seriesSel, valve.series, "code", "name");
  fillSelect(matSel, catalog.materials);

  const canvas = document.getElementById("valveAssemblyCanvas");
  const pctEl = document.getElementById("assemblyPercent");
  const labelEl = document.getElementById("activeAssemblyLabel");
  const sizeBarEl = document.getElementById("assemblySizeBar");
  const changeNoteEl = document.getElementById("assemblyChangeNote");
  const exploreBtn = document.getElementById("explorePartsBtn");
  const resetAngleBtn = document.getElementById("resetAngleBtn");
  const clearChangeBtn = document.getElementById("clearChangeBtn");
  const zoomOutBtn = document.getElementById("zoomOutBtn");
  const zoomInBtn = document.getElementById("zoomInBtn");
  const zoomBadgeEl = document.getElementById("zoomPercentBadge");
  const partsListEl = document.getElementById("partsChecklist");

  let partButtons = [];
  let selectedManualPart = -1;
  let activeChangedSet = new Set();
  let lastZoomShown = -1;
  let prevMetrics = null;
  let prevValues = null;
  let lastNecessityMessage = "";

  const SIZE_SCALE_FACTORS = {
    "125": 0.78, "25": 0.86, "375": 0.94, "50": 1.0, "75": 1.1, "100": 1.2,
    "181": 0.94, "200": 1.02, "206": 1.04, "256": 1.12, "300": 1.18, "312": 1.2,
    "400": 1.26, "600": 1.34, "800": 1.42,
  };
  const PRESSURE_FACTORS = {
    "10K": 1.2, "2500": 1.22, "6K": 1.08, "1500": 1.12, "5K": 1.04,
    "900": 1.05, "800": 1.0, "600": 0.98, "3K": 0.92, "300": 0.92, "150": 0.86,
  };

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function computeMetrics(s, sizeObj, configCode, connCode, pressCode, optCode) {
    const sc = String(sizeObj?.code || "50");
    const sizeScale = SIZE_SCALE_FACTORS[sc] || 1.0;
    const pressScale = PRESSURE_FACTORS[String(pressCode || "10K").toUpperCase()] || 1.0;
    const baseLen = valve.id === "gate" || valve.id === "globe" || valve.id === "control" ? 178 : valve.id === "dbb" ? 162 : valve.id === "butterfly" ? 56 : 86;
    const maleBonus = configCode === "MM" ? 22 : configCode === "MF" || configCode === "AMM" ? 11 : 0;
    const weldAdj = connCode === "SW" || connCode === "BW" ? -4 : connCode === "O" ? 14 : 0;
    const faceToFaceMm = Math.round(baseLen * sizeScale * (0.94 + 0.06 * pressScale) + maleBonus + weldAdj);

    const baseHeight = valve.id === "control" ? 310 : valve.id === "gate" || valve.id === "globe" ? 245 : valve.id === "dbb" ? 186 : 118;
    const optHeightBonus = optCode === "OY" || optCode === "TM" || optCode === "HA" || optCode === "BG" || optCode === "WG" ? 32 : 0;
    const heightMm = Math.round(baseHeight * (0.9 + 0.1 * sizeScale) * (0.95 + 0.05 * pressScale) + optHeightBonus);

    return {
      sizeLabel: sizeObj?.label || '1/2"',
      orifice: sizeObj?.orifice || "5.20 mm",
      sizeScale,
      pressScale,
      faceToFaceMm,
      heightMm,
    };
  }

  function syncZoomBadge(zoom) {
    const pct = Math.round((zoom || 1) * 100);
    if (zoomBadgeEl && pct !== lastZoomShown) {
      zoomBadgeEl.textContent = `${pct}%`;
      lastZoomShown = pct;
    }
  }

  function renderPartsList(activeStep) {
    if (!partsListEl) return;
    if (partButtons.length === 0) {
      partsListEl.innerHTML = "";
      valve.parts.forEach((p, idx) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "part-step-btn";
        btn.innerHTML = `
          <span class="part-step__title">${escapeHtml(p.name)}<span class="part-step__badge" hidden>Changed &middot; Enlarged</span></span>
          <span class="part-step__mat">${escapeHtml(p.material)}</span>
          <span class="part-step__role">${escapeHtml(p.role)}</span>
        `;
        btn.addEventListener("click", () => {
          selectedManualPart = selectedManualPart === idx ? -1 : idx;
          ctrl?.setHighlightedPart(selectedManualPart);
          if (exploreBtn) exploreBtn.textContent = "Explore Part";
          partButtons.forEach((b, i) =>
            b.classList.toggle("is-active", i === selectedManualPart)
          );
          if (labelEl) {
            labelEl.textContent =
              selectedManualPart !== -1
                ? `Inspecting (+26% Enlarged): ${p.name}`
                : "Assembled (Drag 360° or Pinch to Zoom)";
          }
        });
        partsListEl.appendChild(btn);
        partButtons.push(btn);
      });
    }

    partButtons.forEach((btn, i) => {
      const isChanged = activeChangedSet.has(i);
      const badge = btn.querySelector(".part-step__badge");
      btn.classList.toggle("is-changed", isChanged);
      if (badge) badge.hidden = !isChanged;
      if (selectedManualPart === -1) {
        btn.classList.toggle("is-active", i === activeStep && !isChanged);
      } else {
        btn.classList.toggle("is-active", i === selectedManualPart);
      }
    });
  }

  const ctrl = assemblyApi
    ? assemblyApi.init(canvas, (progress, mode, activeIdx, changedSet, changeLabel, zoom) => {
        activeChangedSet = changedSet || new Set();
        if (pctEl) pctEl.textContent = `${Math.round(progress * 100)}%`;
        syncZoomBadge(zoom);

        if (clearChangeBtn) {
          clearChangeBtn.hidden = activeChangedSet.size === 0 && selectedManualPart === -1;
        }

        if (changeNoteEl) {
          if (activeChangedSet.size > 0 && lastNecessityMessage) {
            changeNoteEl.style.display = "block";
            changeNoteEl.innerHTML = lastNecessityMessage;
          } else {
            changeNoteEl.style.display = "none";
          }
        }

        if (labelEl) {
          if (selectedManualPart !== -1) {
            const mp = valve.parts[selectedManualPart];
            if (mp) labelEl.textContent = `Inspecting (+26% Enlarged): ${mp.name}`;
          } else if (mode === "explore") {
            labelEl.textContent = `Explore Part Active — Drag 360° / Pinch Across ${valve.parts.length} Pieces`;
          } else if (mode === "assembled") {
            labelEl.textContent = "Assembled (Drag 360° / Pinch or +/− to Zoom)";
          } else {
            const ap = valve.parts[activeIdx];
            labelEl.textContent = ap ? `Assembling: ${ap.name}` : "Assembling components...";
          }
        }
        renderPartsList(mode === "assembled" || mode === "explore" ? -1 : activeIdx);
      })
    : null;

  renderPartsList(0);

  function getActiveSeries() {
    const code = seriesSel?.value || valve.series[0].code;
    return valve.series.find((s) => s.code === code) || valve.series[0];
  }

  function syncSeriesDependencies(changedField, changeLabel) {
    const s = getActiveSeries();
    if (seriesDescEl) seriesDescEl.textContent = s.desc;

    fillSelect(configSel, s.configs);
    fillSelect(sizeSel, s.sizes);
    fillSelect(connSel, s.connections);
    fillSelect(sealSel, s.packings);
    fillSelect(pressSel, s.pressures);
    fillSelect(optSel, s.options);

    updateConfiguration(changedField, changeLabel);
  }

  function updateConfiguration(changedField, changeLabel) {
    const s = getActiveSeries();
    const sizeObj = s.sizes.find((sz) => sz.code === sizeSel?.value) || s.sizes[0];
    const orifice = sizeObj?.orifice || "5.20 mm";
    if (orificeEl) orificeEl.textContent = orifice;

    const configCode = configSel?.value || s.configs[0].code;
    const sizeCode = sizeSel?.value || s.sizes[0].code;
    const materialCode = matSel?.value || "SS";
    const connCode = connSel?.value || s.connections[0].code;
    const packingCode = sealSel?.value || s.packings[0].code;
    const pressureCode = pressSel?.value || s.pressures[0].code;
    const optionCode = optSel?.value || s.options[0].code;

    const currValues = {
      series: seriesSel?.selectedOptions[0]?.textContent || s.name,
      config: configSel?.selectedOptions[0]?.textContent || configCode,
      size: sizeObj?.label || sizeCode,
      material: matSel?.selectedOptions[0]?.textContent || materialCode,
      connection: connSel?.selectedOptions[0]?.textContent || connCode,
      seal: sealSel?.selectedOptions[0]?.textContent || packingCode,
      pressure: pressSel?.selectedOptions[0]?.textContent || pressureCode,
      option: optSel?.selectedOptions[0]?.textContent || optionCode,
    };

    const metrics = computeMetrics(s, sizeObj, configCode, connCode, pressureCode, optionCode);

    if (sizeBarEl) {
      sizeBarEl.innerHTML = `
        <span>Port Size: <strong>${escapeHtml(metrics.sizeLabel)}</strong> (Orifice ${escapeHtml(metrics.orifice)})</span>
        <span>Face-to-Face: <strong>${metrics.faceToFaceMm} mm</strong></span>
        <span>Height: <strong>${metrics.heightMm} mm</strong></span>
        <span>Port Scale: <strong>${metrics.sizeScale.toFixed(2)}&times;</strong></span>
        <span>Wall Factor: <strong>${metrics.pressScale.toFixed(2)}&times;</strong></span>
      `;
    }

    let canvasShortNote = "";
    if (changedField && prevMetrics && prevValues) {
      const newVal = currValues[changedField] || changeLabel;
      const oldVal = prevValues[changedField] || "";
      const sizeDelta =
        `Port: ${prevMetrics.sizeLabel} (${prevMetrics.orifice}) → ${metrics.sizeLabel} (${metrics.orifice})` +
        ` · Face-to-Face: ${prevMetrics.faceToFaceMm} mm → ${metrics.faceToFaceMm} mm` +
        ` · Height: ${prevMetrics.heightMm} mm → ${metrics.heightMm} mm` +
        ` · Port Scale: ${prevMetrics.sizeScale.toFixed(2)}× → ${metrics.sizeScale.toFixed(2)}×` +
        ` · Wall: ${prevMetrics.pressScale.toFixed(2)}× → ${metrics.pressScale.toFixed(2)}×`;
      canvasShortNote = `Size: ${metrics.sizeLabel} (${metrics.orifice}) · L=${metrics.faceToFaceMm}mm · Wall ${metrics.pressScale.toFixed(2)}×`;
      lastNecessityMessage = `
        <strong>Changed as per your necessity:</strong> ${escapeHtml(changeLabel)} updated${oldVal && oldVal !== newVal ? ` (was ${escapeHtml(oldVal)})` : ""} — <strong>Modified 3D parts enlarged (+26%) &amp; highlighted in orange</strong>.
        <span class="assembly-change-note__delta"><strong>Size &amp; Assembly Dimensions:</strong> ${escapeHtml(sizeDelta)}</span>
      `;
    } else {
      lastNecessityMessage = "";
    }

    prevMetrics = metrics;
    prevValues = currValues;

    const codeParts = [
      s.code,
      configCode,
      sizeCode,
      materialCode,
      connCode,
      packingCode,
      pressureCode,
      optionCode,
    ];
    const partNumber = codeParts.join("-");
    if (partCodeEl) partCodeEl.textContent = partNumber;

    if (quoteLinkEl) {
      const equipParam = encodeURIComponent("Combined Package / Multi-Unit");
      const partParam = encodeURIComponent(`${valve.name} — ${partNumber}`);
      quoteLinkEl.setAttribute(
        "href",
        `request-service.html?equipment=${equipParam}&part=${partParam}`
      );
    }

    if (ctrl) {
      selectedManualPart = -1;
      if (exploreBtn) exploreBtn.textContent = "Explore Part";
      ctrl.configure(
        {
          valveType: valve.id,
          seriesCode: s.code,
          style: s.style,
          optionCode,
          connCode,
          configCode,
          packingCode,
          materialCode,
          pressureCode,
          sizeCode,
          partNames: valve.parts.map((p) => p.name),
        },
        changedField,
        changeLabel,
        canvasShortNote
      );
    }
  }

  seriesSel?.addEventListener("change", () =>
    syncSeriesDependencies("series", `Valve Series (${seriesSel.selectedOptions[0]?.textContent || ""})`)
  );

  const FIELD_MAP = [
    { el: configSel, key: "config", label: "Body / Port Configuration" },
    { el: sizeSel, key: "size", label: "Port / Flange Size" },
    { el: matSel, key: "material", label: "Body Alloy Material" },
    { el: connSel, key: "connection", label: "End Connection" },
    { el: sealSel, key: "seal", label: "Packing / Seat Material" },
    { el: pressSel, key: "pressure", label: "Pressure Rating / ASME Class" },
    { el: optSel, key: "option", label: "Bonnet / Handle Option" },
  ];

  FIELD_MAP.forEach(({ el, key, label }) => {
    el?.addEventListener("change", () => {
      const optText = el.selectedOptions[0]?.textContent || el.value;
      updateConfiguration(key, `${label} — ${optText}`);
    });
  });

  exploreBtn?.addEventListener("click", () => {
    selectedManualPart = -1;
    const exploring = ctrl?.toggleExplore();
    exploreBtn.textContent = exploring ? "Close Explore View" : "Explore Part";
  });

  resetAngleBtn?.addEventListener("click", () => {
    syncZoomBadge(ctrl?.resetView());
  });

  clearChangeBtn?.addEventListener("click", () => {
    selectedManualPart = -1;
    lastNecessityMessage = "";
    ctrl?.clearChangeHighlight();
    renderPartsList(-1);
  });

  zoomInBtn?.addEventListener("click", () => {
    syncZoomBadge(ctrl?.zoomBy(1.18));
  });

  zoomOutBtn?.addEventListener("click", () => {
    syncZoomBadge(ctrl?.zoomBy(1 / 1.18));
  });

  syncSeriesDependencies(null, "");
})();
