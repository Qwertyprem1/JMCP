/**
 * JMCP Valves — Frontend Interactions
 * - 3D 5-Manifold Valve Loader + live remaining time countdown
 * - Homepage animated hydraulic/piping flow schematic background
 * - Auto-advancing, hover-pausing Carousels (Equipment Specs & Products)
 * - Animated Supply & Maintenance Process pipeline
 * - About Us division switcher (inspired by valves.co.uk/about/)
 * - Request Service frontend Netlify Forms handling
 */
(function () {
  const prefersReduced =
    window.matchMedia &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // 1. Mobile Navigation Toggle
  const menuToggle = document.getElementById("menuToggle");
  const mobileNav = document.getElementById("mobileNav");
  if (menuToggle && mobileNav) {
    menuToggle.addEventListener("click", () => {
      const open = mobileNav.classList.toggle("is-open");
      menuToggle.setAttribute("aria-expanded", String(open));
    });
    mobileNav.querySelectorAll("a").forEach((link) => {
      link.addEventListener("click", () => {
        mobileNav.classList.remove("is-open");
        menuToggle.setAttribute("aria-expanded", "false");
      });
    });
  }

  // 2. 3D 5-Manifold Valve Custom Reloading Screen + Remaining Time Countdown
  const loaderEl = document.getElementById("jmcpLoader");
  const loaderCanvas = document.getElementById("manifold3dCanvas");
  const loaderBar = document.getElementById("loaderProgressBar");
  const loaderTimer = document.getElementById("loaderTimer");

  let manifoldCtrl = null;
  if (loaderCanvas && window.JMCPManifold3D) {
    manifoldCtrl = window.JMCPManifold3D.init(loaderCanvas);
  }

  if (loaderEl) {
    const isStandalone = loaderEl.classList.contains("jmcp-loader--standalone");

    if (isStandalone) {
      const cycleMs = 3000;
      const startCycle = performance.now();
      function tickStandalone(now) {
        if (!loaderEl.isConnected) return;
        const elapsed = (now - startCycle) % cycleMs;
        const pct = Math.min(100, (elapsed / cycleMs) * 100);
        if (loaderBar) loaderBar.style.width = `${pct.toFixed(1)}%`;
        if (loaderTimer) loaderTimer.textContent = `${Math.round(pct)}%`;
        if (!prefersReduced) {
          requestAnimationFrame(tickStandalone);
        }
      }
      if (prefersReduced) {
        if (loaderBar) loaderBar.style.width = "100%";
        if (loaderTimer) loaderTimer.textContent = "100%";
      } else {
        requestAnimationFrame(tickStandalone);
      }
    } else {
      const durationMs = 1200;
      const startTime = performance.now();
      let closed = false;

      const hideLoader = () => {
        if (closed) return;
        closed = true;
        loaderEl.classList.add("is-hidden");
        loaderEl.setAttribute("aria-hidden", "true");
        if (manifoldCtrl) {
          manifoldCtrl.stop();
        }
      };

      if (prefersReduced) {
        if (loaderBar) loaderBar.style.width = "100%";
        if (loaderTimer) loaderTimer.textContent = "100%";
        hideLoader();
      } else {
        function tickOverlay(now) {
          if (closed) return;
          const elapsed = now - startTime;
          const pct = Math.min(100, (elapsed / durationMs) * 100);
          if (loaderBar) loaderBar.style.width = `${pct.toFixed(1)}%`;
          if (loaderTimer) loaderTimer.textContent = `${Math.round(pct)}%`;

          if (elapsed >= durationMs && document.readyState === "complete") {
            hideLoader();
          } else {
            requestAnimationFrame(tickOverlay);
          }
        }
        requestAnimationFrame(tickOverlay);
        window.setTimeout(hideLoader, 2400);
      }
    }
  }

  // 3. Home Full-Bleed Background Video Playback & Safe Loop Controller
  const heroBgVideo = document.getElementById("heroBgVideo");
  if (heroBgVideo) {
    if (prefersReduced) {
      heroBgVideo.pause();
    } else {
      heroBgVideo.muted = true;
      heroBgVideo.defaultMuted = true;
      heroBgVideo.playsInline = true;

      let fallbackActive = false;
      let fallbackTimer = null;
      let fallbackImgs = [];
      let videoConfirmedPlaying = false;

      const startHeroVideo = () => {
        const playPromise = heroBgVideo.play();
        if (playPromise && typeof playPromise.catch === "function") {
          playPromise.catch(() => {});
        }
      };

      const hideFallbackSlides = () => {
        if (!fallbackActive) return;
        fallbackActive = false;
        if (fallbackTimer) {
          window.clearInterval(fallbackTimer);
          fallbackTimer = null;
        }
        fallbackImgs.forEach((img) => img.remove());
        fallbackImgs = [];
        heroBgVideo.style.display = "";
      };

      const onVideoProgress = () => {
        if (!heroBgVideo.paused && heroBgVideo.currentTime > 0.12) {
          videoConfirmedPlaying = true;
          hideFallbackSlides();
        }
      };

      heroBgVideo.addEventListener("timeupdate", onVideoProgress);
      heroBgVideo.addEventListener("playing", onVideoProgress);

      // Explicit ended restart fallback for hosts without 206 byte-range seeking
      heroBgVideo.addEventListener("ended", () => {
        try {
          heroBgVideo.currentTime = 0;
        } catch (err) {
          // Ignore seek errors on non-range streams
        }
        startHeroVideo();
      });

      heroBgVideo.addEventListener("canplay", startHeroVideo, { once: true });
      heroBgVideo.addEventListener("loadeddata", startHeroVideo, { once: true });
      startHeroVideo();

      // Guarantee continuous multi-scene hero motion if browser codec or host stalls playback
      const activateMultiSceneFallback = () => {
        if (fallbackActive || prefersReduced || videoConfirmedPlaying) return;
        const heroSection = heroBgVideo.parentElement;
        if (!heroSection) return;
        fallbackActive = true;
        heroBgVideo.style.display = "none";
        const sources = [
          "assets/images/hero-industrial.jpg",
          "assets/images/whcp-panel.jpg",
          "assets/images/christmas-tree.jpg",
          "assets/images/chemical-skid.jpg",
          "assets/images/valve-gate.jpg",
          "assets/images/valve-control.jpg",
        ];
        const overlayEl = heroSection.querySelector(".hero__overlay");
        fallbackImgs = sources.map((src, idx) => {
          const img = document.createElement("img");
          img.src = src;
          img.alt = "";
          img.className = "hero__fallback-slide";
          img.setAttribute("aria-hidden", "true");
          if (idx === 0) img.classList.add("is-visible");
          heroSection.insertBefore(img, overlayEl || null);
          return img;
        });
        let cur = 0;
        fallbackTimer = window.setInterval(() => {
          if (!fallbackImgs.length) return;
          fallbackImgs[cur].classList.remove("is-visible");
          cur = (cur + 1) % fallbackImgs.length;
          void fallbackImgs[cur].offsetWidth;
          fallbackImgs[cur].classList.add("is-visible");
        }, 4200);
      };

      heroBgVideo.addEventListener("error", activateMultiSceneFallback);
      window.setTimeout(() => {
        if (heroBgVideo.error || (!videoConfirmedPlaying && (heroBgVideo.currentTime <= 0.05 || heroBgVideo.readyState < 2))) {
          activateMultiSceneFallback();
        }
      }, 6000);
    }
  }

  // 4. Auto-Moving Hover-Pausing Product-by-Product Carousels
  function initHoverCarousel(rootId, intervalMs) {
    const root = document.getElementById(rootId);
    if (!root) return;

    const viewport = root.querySelector(".hover-carousel__viewport");
    const track = root.querySelector(".hover-carousel__track");
    const slides = Array.from(root.querySelectorAll(".hover-carousel__slide"));
    const prevBtn = root.querySelector(".carousel-arrow--prev");
    const nextBtn = root.querySelector(".carousel-arrow--next");
    const dots = Array.from(root.querySelectorAll(".carousel-dot"));
    const statusEl = root.querySelector(".carousel-status");

    if (!track || slides.length === 0) return;

    let active = 0;
    let paused = false;

    function syncViewportHeight() {
      if (!viewport || !slides[active]) return;
      const h = slides[active].offsetHeight;
      if (h > 0) {
        viewport.style.height = `${h}px`;
      }
    }

    function updateStatus() {
      if (!statusEl) return;
      const title = slides[active].dataset.title || `Item ${active + 1}`;
      statusEl.textContent = paused
        ? `Paused — ${active + 1} / ${slides.length}: ${title}`
        : `${active + 1} / ${slides.length}: ${title}`;
    }

    function goTo(index) {
      active = (index + slides.length) % slides.length;
      track.style.transform = `translateX(-${active * 100}%)`;
      dots.forEach((dot, idx) => {
        dot.classList.toggle("is-active", idx === active);
      });
      syncViewportHeight();
      updateStatus();
    }

    slides.forEach((slide) => {
      slide.querySelectorAll("img").forEach((img) => {
        if (!img.complete) {
          img.addEventListener("load", syncViewportHeight, { once: true });
        }
      });
    });
    window.addEventListener("resize", syncViewportHeight);

    prevBtn?.addEventListener("click", () => goTo(active - 1));
    nextBtn?.addEventListener("click", () => goTo(active + 1));
    dots.forEach((dot, idx) => {
      dot.addEventListener("click", () => goTo(idx));
    });

    root.addEventListener("mouseenter", () => {
      paused = true;
      updateStatus();
    });

    root.addEventListener("mouseleave", () => {
      paused = false;
      updateStatus();
    });

    root.addEventListener("focusin", () => {
      paused = true;
      updateStatus();
    });

    root.addEventListener("focusout", (ev) => {
      if (!root.contains(ev.relatedTarget)) {
        paused = false;
        updateStatus();
      }
    });

    goTo(0);

    if (!prefersReduced && slides.length > 1) {
      window.setInterval(() => {
        if (!paused) {
          goTo(active + 1);
        }
      }, intervalMs);
    }
  }

  initHoverCarousel("specsCarousel", 3800);
  initHoverCarousel("productsCarousel", 4200);

  // 5. Animated Supply & Maintenance Process Pipeline
  const processRoot = document.getElementById("processPipeline");
  if (processRoot) {
    const stepBtns = Array.from(processRoot.querySelectorAll(".process-step-btn"));
    const fillBar = document.getElementById("processTrackFill");
    const detailTitle = document.getElementById("processDetailTitle");
    const detailDesc = document.getElementById("processDetailDesc");
    const detailLink = document.getElementById("processDetailLink");

    const stageData = [
      {
        title: "01. Technical Requirement & Tag Review",
        desc: "Review asset tag numbers, operating pressure classes, fluid compatibility, and reported valve or panel faults before preparing the parts bill and service plan.",
        linkText: "Go to Request Service →",
        linkHref: "request-service.html",
      },
      {
        title: "02. Fabrication, Overhaul & Parts Supply",
        desc: "Disassemble gate valves, actuators, and metering pumps, replace worn seats, packing, and tubing with 316 stainless and elastomer seals, or build new panel assemblies.",
        linkText: "View Maintenance Services →",
        linkHref: "services.html",
      },
      {
        title: "03. Hydrostatic & Functional Testing",
        desc: "Run body, seat, and hold-time pressure tests on valves, verify ESD/PSD pilot trip points on WHCP cabinets, charge accumulators, and calibrate chemical dosing flow rates.",
        linkText: "Explore Equipment Specs →",
        linkHref: "#specs-section",
      },
      {
        title: "04. Commissioning & Field Handover",
        desc: "Install serviced assemblies on site, inspect connections under working line pressure for zero leaks, and deliver pressure test records and maintenance handover notes.",
        linkText: "About Us →",
        linkHref: "about.html",
      },
    ];

    let activeStep = 0;
    let processPaused = false;

    function setProcessStep(idx) {
      activeStep = (idx + stageData.length) % stageData.length;
      const pct = ((activeStep + 1) / stageData.length) * 100;
      if (fillBar) fillBar.style.width = `${pct}%`;

      stepBtns.forEach((btn, i) => {
        const isCurrent = i === activeStep;
        btn.classList.toggle("is-active", isCurrent);
        btn.setAttribute("aria-selected", String(isCurrent));
      });

      const d = stageData[activeStep];
      if (detailTitle) detailTitle.textContent = d.title;
      if (detailDesc) detailDesc.textContent = d.desc;
      if (detailLink) {
        detailLink.textContent = d.linkText;
        detailLink.setAttribute("href", d.linkHref);
      }
    }

    stepBtns.forEach((btn, idx) => {
      btn.addEventListener("click", () => setProcessStep(idx));
    });

    processRoot.addEventListener("mouseenter", () => {
      processPaused = true;
    });
    processRoot.addEventListener("mouseleave", () => {
      processPaused = false;
    });
    processRoot.addEventListener("focusin", () => {
      processPaused = true;
    });
    processRoot.addEventListener("focusout", (ev) => {
      if (!processRoot.contains(ev.relatedTarget)) {
        processPaused = false;
      }
    });

    setProcessStep(0);

    if (!prefersReduced) {
      window.setInterval(() => {
        if (!processPaused) {
          setProcessStep(activeStep + 1);
        }
      }, 3400);
    }
  }

  // 6. About Us Interactive Engineering Division Split (inspired by valves.co.uk/about/)
  const aboutRoot = document.getElementById("aboutDivisions");
  if (aboutRoot) {
    const tabs = Array.from(aboutRoot.querySelectorAll(".division-tab"));
    const prevBtn = document.getElementById("divisionPrevBtn");
    const nextBtn = document.getElementById("divisionNextBtn");
    const idxEl = document.getElementById("divisionIndex");
    const titleEl = document.getElementById("divisionTitle");
    const copyEl = document.getElementById("divisionCopy");
    const imgEl = document.getElementById("divisionImage");

    const divisionData = [
      {
        num: "01",
        title: "Wellhead Control Panels (WHCP)",
        p1: "JMCP Valves builds and maintains single-well and multi-well 316 stainless steel control panels rated up to 15,000 PSI hydraulic and 150 PSI pneumatic operating pressure.",
        p2: "Scope covers emergency and process shutdown (ESD/PSD) logic verification, Hi-Lo pressure sensor calibration, 3-way relay diagnostics, reservoir flushing, and nitrogen accumulator charging.",
        img: "assets/images/whcp-panel.jpg",
        alt: "Stainless steel Wellhead Control Panel inside testing bay",
      },
      {
        num: "02",
        title: "Christmas Tree Assemblies & Valves",
        p1: "Our technicians service API 6A surface wellhead equipment rated from 2,000 PSI to 15,000 PSI across master, wing, swab, and choke valve assemblies.",
        p2: "Work includes full valve disassembly, seat lapping, stem repacking, SSV/USV actuator seal refurbishment, cavity flushing and greasing, and witnessed hydrostatic body and seat hold tests.",
        img: "assets/images/christmas-tree.jpg",
        alt: "API 6A Christmas Tree assembly with actuator and gate valves",
      },
      {
        num: "03",
        title: "Chemical Injection Skids",
        p1: "Modular 316L stainless steel dosing packages designed for continuous injection of methanol, corrosion inhibitor, scale inhibitor, and demulsifiers.",
        p2: "We handle pneumatic and electric metering pump diaphragm/plunger rebuilds, graduated column drawdown flow calibration, pulsation dampener charging, and PRV/check valve testing.",
        img: "assets/images/chemical-skid.jpg",
        alt: "Stainless steel Chemical Injection Skid with metering pumps and calibration column",
      },
    ];

    let activeDiv = 0;

    function renderDivision(index) {
      activeDiv = (index + divisionData.length) % divisionData.length;
      const d = divisionData[activeDiv];
      tabs.forEach((t, i) => {
        const current = i === activeDiv;
        t.classList.toggle("is-active", current);
        t.setAttribute("aria-selected", String(current));
      });
      if (idxEl) idxEl.textContent = d.num;
      if (titleEl) titleEl.textContent = d.title;
      if (copyEl) {
        copyEl.innerHTML = `<p>${d.p1}</p><p>${d.p2}</p>`;
      }
      if (imgEl) {
        imgEl.setAttribute("src", d.img);
        imgEl.setAttribute("alt", d.alt);
      }
    }

    tabs.forEach((t, i) => {
      t.addEventListener("click", () => renderDivision(i));
    });
    prevBtn?.addEventListener("click", () => renderDivision(activeDiv - 1));
    nextBtn?.addEventListener("click", () => renderDivision(activeDiv + 1));

    renderDivision(0);
  }

  // 6b. About Us Connected Partner Collaboration Graph
  const partnerGraphRoot = document.getElementById("partnerGraph");
  if (partnerGraphRoot) {
    const canvasEl = document.getElementById("partnerGraphCanvas");
    const svgEl = document.getElementById("partnerGraphSvg");
    const labelsEl = document.getElementById("partnerGraphLabels");
    const filterBtns = Array.from(partnerGraphRoot.querySelectorAll(".partner-filter-btn"));
    const nodeBtns = Array.from(partnerGraphRoot.querySelectorAll(".graph-node"));
    const detailChainEl = document.getElementById("partnerDetailChain");
    const detailTitleEl = document.getElementById("partnerDetailTitle");
    const detailDescEl = document.getElementById("partnerDetailDesc");
    const detailScopeEl = document.getElementById("partnerDetailScope");

    const PARTNER_META = {
      all: {
        chain: "Virgo + Needle Global → JMCP Workshop & Hydro Test Bay → WHCP, Christmas Trees & Chemical Skids",
        title: "Connected Collaboration Network Overview",
        desc: "JMCP Valves bridges partner valve supply with workshop assembly, actuator calibration, and 15,000 PSI hydrostatic pressure testing across surface wellhead control panels, API 6A Christmas trees, and chemical injection skids.",
        scope: [
          "Actuated Flow Control",
          "High-Pressure Needle & DBB Isolation",
          "316L Stainless Tubing Hookups",
          "Witnessed Hydrostatic Testing",
        ],
        nodes: ["partner-virgo", "partner-needle", "hub-jmcp", "sys-whcp", "sys-tree", "sys-skid"],
      },
      "partner-virgo": {
        chain: "Virgo → JMCP Integration & Test Bay → Wellhead Control Panels & API 6A Christmas Trees",
        title: "Virgo × JMCP Valves — Actuated Flow & Wellhead Isolation",
        desc: "Worked alongside Virgo to supply, integrate, and pressure-test actuated ball and gate valve assemblies for API 6A Christmas trees and surface Wellhead Control Panel emergency shutdown hookups.",
        scope: [
          "Actuated Ball & Gate Supply",
          "Christmas Tree Master & Wing Isolation",
          "SSV / USV Shutdown Actuator Timing",
          "15,000 PSI Body & Seat Hydro Tests",
        ],
        nodes: ["partner-virgo", "hub-jmcp", "sys-whcp", "sys-tree"],
      },
      "partner-needle": {
        chain: "Needle Global → JMCP Tubing & Calibration Bay → Wellhead Control Panels & Chemical Injection Skids",
        title: "Needle Global × JMCP Valves — High-Pressure Instrumentation & Dosing Loops",
        desc: "Coordinated with Needle Global on high-pressure needle valves, double-block-and-bleed (DBB) isolation hardware, and 316/316L stainless tubing loops mounted inside WHCP cabinets and chemical injection skids.",
        scope: [
          "High-Pressure Needle & DBB Valves",
          "316L Instrumentation Tubing Loops",
          "WHCP Pilot & Gauge Isolation",
          "Chemical Skid 10,000 PSI Check & Calibration",
        ],
        nodes: ["partner-needle", "hub-jmcp", "sys-whcp", "sys-skid"],
      },
      "hub-jmcp": {
        chain: "Virgo & Needle Global Supply → JMCP Workshop Overhaul & 15,000 PSI Test Bay → Field Handover",
        title: "JMCP Valves — Engineering Integration, Overhaul & Test Hub",
        desc: "Central workshop and field crew connecting OEM valve hardware from Virgo and Needle Global with seat lapping, stem repacking, nitrogen accumulator charging, and documented hydrostatic commissioning.",
        scope: [
          "Workshop Disassembly & Seat Lapping",
          "ESD/PSD Logic & Pilot Calibration",
          "Accumulator Nitrogen Pre-Charging",
          "On-Site Field Preventive Maintenance",
        ],
        nodes: ["partner-virgo", "partner-needle", "hub-jmcp", "sys-whcp", "sys-tree", "sys-skid"],
      },
      "sys-whcp": {
        chain: "Virgo (Actuation) + Needle Global (316 SST Tubing) → JMCP WHCP Bay → Wellhead Control Panels",
        title: "Wellhead Control Panels (WHCP) — Partner & JMCP Scope",
        desc: "Combines actuated shutdown integration alongside Virgo and stainless instrumentation valves and tubing runs alongside Needle Global into tested single-well and multi-well ESD/PSD control cabinets.",
        scope: [
          "Up to 15,000 PSI Hydraulic Circuits",
          "Hi-Lo Pilot & 3-Way Relay Testing",
          "Fusible Loop & ESD Trip Verification",
        ],
        nodes: ["partner-virgo", "partner-needle", "hub-jmcp", "sys-whcp"],
      },
      "sys-tree": {
        chain: "Virgo (Isolation Hardware) → JMCP API 6A Overhaul Bay → Christmas Tree Assemblies",
        title: "API 6A Christmas Trees — Actuated Isolation & Overhaul",
        desc: "Links Virgo flow-control hardware with JMCP master, wing, and swab gate valve overhaul, cavity greasing, actuator seal replacement, and witnessed body/seat pressure hold certification.",
        scope: [
          "2,000 – 15,000 PSI API 6A Trees",
          "Master, Wing & Swab Gate Overhaul",
          "Actuator Stroke & Seal Servicing",
        ],
        nodes: ["partner-virgo", "hub-jmcp", "sys-tree"],
      },
      "sys-skid": {
        chain: "Needle Global (Needle & DBB Hardware) → JMCP Dosing Calibration Bay → Chemical Injection Skids",
        title: "Chemical Injection Skids — Instrumentation & Metering Packages",
        desc: "Pairs Needle Global needle, check, and DBB valves with JMCP metering pump diaphragm/plunger rebuilds, graduated cylinder drawdown calibration, and 316L injection line pressure testing.",
        scope: [
          "Up to 10,000 PSI 316L Piping",
          "Graduated Pot Flow Calibration",
          "Relief, Check & Needle Servicing",
        ],
        nodes: ["partner-needle", "hub-jmcp", "sys-skid"],
      },
    };

    const PARTNER_EDGES = [
      { id: "virgo-jmcp", from: "partner-virgo", to: "hub-jmcp", label: "Actuated Valves", fromY: 0.5, toY: 0.34, match: ["all", "partner-virgo", "hub-jmcp", "sys-whcp", "sys-tree"] },
      { id: "needle-jmcp", from: "partner-needle", to: "hub-jmcp", label: "Needle & DBB", fromY: 0.5, toY: 0.66, match: ["all", "partner-needle", "hub-jmcp", "sys-whcp", "sys-skid"] },
      { id: "jmcp-whcp", from: "hub-jmcp", to: "sys-whcp", label: "ESD & Tubing", fromY: 0.28, toY: 0.5, match: ["all", "partner-virgo", "partner-needle", "hub-jmcp", "sys-whcp"] },
      { id: "jmcp-tree", from: "hub-jmcp", to: "sys-tree", label: "API 6A Overhaul", fromY: 0.5, toY: 0.5, match: ["all", "partner-virgo", "hub-jmcp", "sys-tree"] },
      { id: "jmcp-skid", from: "hub-jmcp", to: "sys-skid", label: "Dosing Loops", fromY: 0.72, toY: 0.5, match: ["all", "partner-needle", "hub-jmcp", "sys-skid"] },
    ];

    let activeFocus = "all";
    const nodeById = {};
    nodeBtns.forEach((btn) => {
      if (btn.dataset.node) nodeById[btn.dataset.node] = btn;
    });

    function drawPartnerEdges() {
      if (!canvasEl || !svgEl || !labelsEl) return;
      const canvasRect = canvasEl.getBoundingClientRect();
      const w = Math.max(1, Math.round(canvasRect.width));
      const h = Math.max(1, Math.round(canvasRect.height));
      svgEl.setAttribute("viewBox", `0 0 ${w} ${h}`);
      svgEl.innerHTML = "";
      labelsEl.innerHTML = "";

      if (!canvasRect.width || !canvasRect.height) return;

      PARTNER_EDGES.forEach((edge) => {
        const fromEl = nodeById[edge.from];
        const toEl = nodeById[edge.to];
        if (!fromEl || !toEl) return;
        const fRect = fromEl.getBoundingClientRect();
        const tRect = toEl.getBoundingClientRect();
        if (tRect.left <= fRect.right + 16) return;

        const x1 = fRect.right - canvasRect.left;
        const y1 = fRect.top - canvasRect.top + fRect.height * edge.fromY;
        const x2 = tRect.left - canvasRect.left;
        const y2 = tRect.top - canvasRect.top + tRect.height * edge.toY;
        const xMid = (x1 + x2) / 2;
        const yMid = (y1 + y2) / 2;

        const isHighlighted = edge.match.includes(activeFocus);
        const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
        path.setAttribute("d", `M ${x1.toFixed(1)} ${y1.toFixed(1)} C ${xMid.toFixed(1)} ${y1.toFixed(1)}, ${xMid.toFixed(1)} ${y2.toFixed(1)}, ${x2.toFixed(1)} ${y2.toFixed(1)}`);
        path.setAttribute("class", `partner-graph__edge ${isHighlighted ? "is-active" : "is-dimmed"}`);
        svgEl.appendChild(path);

        const dot = document.createElementNS("http://www.w3.org/2000/svg", "circle");
        dot.setAttribute("cx", x1.toFixed(1));
        dot.setAttribute("cy", y1.toFixed(1));
        dot.setAttribute("r", "4");
        dot.setAttribute("class", `partner-graph__port ${isHighlighted ? "is-active" : "is-dimmed"}`);
        svgEl.appendChild(dot);

        const arrow = document.createElementNS("http://www.w3.org/2000/svg", "polygon");
        const ax = x2 - 2;
        arrow.setAttribute("points", `${ax.toFixed(1)},${y2.toFixed(1)} ${(ax - 8).toFixed(1)},${(y2 - 4.5).toFixed(1)} ${(ax - 8).toFixed(1)},${(y2 + 4.5).toFixed(1)}`);
        arrow.setAttribute("class", `partner-graph__arrow ${isHighlighted ? "is-active" : "is-dimmed"}`);
        svgEl.appendChild(arrow);

        const pill = document.createElement("span");
        pill.className = `partner-graph__edge-label ${isHighlighted ? "is-active" : "is-dimmed"}`;
        pill.style.left = `${xMid.toFixed(1)}px`;
        pill.style.top = `${yMid.toFixed(1)}px`;
        pill.textContent = edge.label;
        labelsEl.appendChild(pill);
      });
    }

    function applyPartnerFocus(key) {
      activeFocus = PARTNER_META[key] ? key : "all";
      const meta = PARTNER_META[activeFocus];

      filterBtns.forEach((btn) => {
        btn.classList.toggle("is-active", btn.dataset.filter === activeFocus);
      });

      nodeBtns.forEach((btn) => {
        const nid = btn.dataset.node;
        const isExact = nid === activeFocus;
        const inChain = meta.nodes.includes(nid);
        btn.classList.toggle("is-active", isExact);
        btn.classList.toggle("is-connected", activeFocus !== "all" && inChain && !isExact);
        btn.classList.toggle("is-dimmed", activeFocus !== "all" && !inChain);
        btn.setAttribute("aria-pressed", String(isExact));
      });

      if (detailChainEl) detailChainEl.textContent = meta.chain;
      if (detailTitleEl) detailTitleEl.textContent = meta.title;
      if (detailDescEl) detailDescEl.textContent = meta.desc;
      if (detailScopeEl) {
        detailScopeEl.innerHTML = meta.scope.map((item) => `<span class="partner-scope-chip">${item}</span>`).join("");
      }

      drawPartnerEdges();
    }

    filterBtns.forEach((btn) => {
      btn.addEventListener("click", () => applyPartnerFocus(btn.dataset.filter || "all"));
    });

    nodeBtns.forEach((btn) => {
      btn.addEventListener("click", () => {
        const nid = btn.dataset.node || "all";
        applyPartnerFocus(activeFocus === nid ? "all" : nid);
      });
    });

    if (typeof ResizeObserver === "function" && canvasEl) {
      const ro = new ResizeObserver(drawPartnerEdges);
      ro.observe(canvasEl);
    }
    window.addEventListener("resize", drawPartnerEdges);
    applyPartnerFocus("all");
    window.requestAnimationFrame(drawPartnerEdges);
  }

  // 7. Request Service Page — Query Param Pre-fill & Frontend Netlify Forms Submit
  const form = document.getElementById("inquiryForm");
  if (form) {
    const params = new URLSearchParams(window.location.search);
    const equipParam = params.get("equipment");
    const partParam = params.get("part");
    const equipSelect = document.getElementById("equipmentType");
    const notesField = document.getElementById("technicalNotes");
    if (equipParam && equipSelect) {
      for (const opt of equipSelect.options) {
        if (opt.value === equipParam) {
          equipSelect.value = equipParam;
          break;
        }
      }
    }
    if (partParam && notesField && !notesField.value.trim()) {
      notesField.value = `Configured Valve Part Code: ${partParam}\nQuantity / Additional Requirements: `;
    }

    if (typeof form.checkValidity === "function") {
      form.noValidate = true;
    }

    const clearFieldError = (el) => {
      const group = el.closest?.(".form-group");
      el.classList.remove("is-invalid");
      el.removeAttribute("aria-invalid");
      const wrap = el.closest?.(".theme-select");
      if (wrap) {
        wrap.classList.remove("is-invalid");
        wrap.querySelector(".theme-select__btn")?.removeAttribute("aria-invalid");
      }
      group?.querySelector(".field-error")?.remove();
    };

    const setFieldError = (el, message) => {
      clearFieldError(el);
      const group = el.closest?.(".form-group");
      el.classList.add("is-invalid");
      el.setAttribute("aria-invalid", "true");
      const wrap = el.closest?.(".theme-select");
      if (wrap) {
        wrap.classList.add("is-invalid");
        wrap.querySelector(".theme-select__btn")?.setAttribute("aria-invalid", "true");
      }
      if (group) {
        const err = document.createElement("span");
        err.className = "field-error";
        err.setAttribute("role", "alert");
        err.textContent = message || "Please fill out this field.";
        group.appendChild(err);
      }
    };

    const clearAllFormErrors = () => {
      form.querySelectorAll(".is-invalid").forEach((n) => {
        n.classList.remove("is-invalid");
        n.removeAttribute("aria-invalid");
      });
      form.querySelectorAll(".field-error").forEach((n) => n.remove());
    };

    // Theme-matched navbar dropdown replacement for form selects (preserves native validation & FormData)
    const themeSelectSyncs = [];
    const closeAllThemeSelects = (exceptWrap) => {
      document.querySelectorAll(".theme-select.is-open").forEach((wrap) => {
        if (wrap !== exceptWrap) {
          wrap.classList.remove("is-open");
          wrap.querySelector(".theme-select__btn")?.setAttribute("aria-expanded", "false");
        }
      });
    };

    form.querySelectorAll("select.form-control").forEach((sel) => {
      const wrap = document.createElement("div");
      wrap.className = "theme-select";
      sel.parentNode.insertBefore(wrap, sel);
      wrap.appendChild(sel);
      sel.classList.add("theme-select__native");
      sel.tabIndex = -1;

      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "theme-select__btn";
      btn.setAttribute("aria-haspopup", "listbox");
      btn.setAttribute("aria-expanded", "false");

      const valSpan = document.createElement("span");
      const caret = document.createElement("span");
      caret.className = "theme-select__caret";
      caret.setAttribute("aria-hidden", "true");
      caret.innerHTML = "&#9662;";
      btn.append(valSpan, caret);

      const menu = document.createElement("div");
      menu.className = "theme-select__menu";
      menu.setAttribute("role", "listbox");

      const optButtons = [];
      Array.from(sel.options).forEach((opt) => {
        const item = document.createElement("button");
        item.type = "button";
        item.className = "theme-select__option";
        item.setAttribute("role", "option");
        item.dataset.value = opt.value;
        item.textContent = opt.textContent;
        item.addEventListener("click", () => {
          sel.value = opt.value;
          sel.dispatchEvent(new Event("change", { bubbles: true }));
          wrap.classList.remove("is-open");
          btn.setAttribute("aria-expanded", "false");
          btn.focus();
        });
        menu.appendChild(item);
        optButtons.push(item);
      });

      wrap.append(btn, menu);

      const syncSelectDisplay = () => {
        const currentOpt = sel.options[sel.selectedIndex] || sel.options[0];
        valSpan.textContent = currentOpt ? currentOpt.textContent : "";
        btn.classList.toggle("is-placeholder", !sel.value);
        optButtons.forEach((ob) => {
          const isMatch = ob.dataset.value === sel.value;
          ob.classList.toggle("is-selected", isMatch);
          ob.setAttribute("aria-selected", isMatch ? "true" : "false");
        });
      };

      btn.addEventListener("click", () => {
        const willOpen = !wrap.classList.contains("is-open");
        closeAllThemeSelects(wrap);
        wrap.classList.toggle("is-open", willOpen);
        btn.setAttribute("aria-expanded", willOpen ? "true" : "false");
      });

      btn.addEventListener("keydown", (ev) => {
        if (ev.key === "ArrowDown" || ev.key === "ArrowUp") {
          ev.preventDefault();
          closeAllThemeSelects(wrap);
          wrap.classList.add("is-open");
          btn.setAttribute("aria-expanded", "true");
          const targetIdx = ev.key === "ArrowDown" ? 0 : Math.max(0, optButtons.length - 1);
          optButtons[targetIdx]?.focus();
        }
      });

      sel.addEventListener("focus", () => {
        btn.focus();
      });

      sel.addEventListener("change", () => {
        syncSelectDisplay();
        if (sel.value) clearFieldError(sel);
      });
      sel.addEventListener("invalid", () => {
        closeAllThemeSelects(wrap);
        wrap.classList.add("is-open");
        btn.setAttribute("aria-expanded", "true");
        btn.focus();
      });

      themeSelectSyncs.push(syncSelectDisplay);
      syncSelectDisplay();
    });

    form.querySelectorAll("input.form-control, textarea.form-control").forEach((ctrlEl) => {
      ctrlEl.addEventListener("input", () => clearFieldError(ctrlEl));
    });

    document.addEventListener("click", (ev) => {
      if (!ev.target.closest?.(".theme-select")) {
        closeAllThemeSelects(null);
      }
    });

    document.addEventListener("keydown", (ev) => {
      if (ev.key === "Escape") {
        closeAllThemeSelects(null);
      }
    });

    const resetAllSelectDisplays = () => {
      clearAllFormErrors();
      window.requestAnimationFrame(() => themeSelectSyncs.forEach((fn) => fn()));
    };

    const submitBtn = document.getElementById("submitBtn");
    const receipt = document.getElementById("submissionReceipt");
    const receiptTitle = document.getElementById("receiptTitle");
    const receiptBody = document.getElementById("receiptBody");

    const host = window.location.hostname;
    const isLocalPreview =
      host === "localhost" ||
      host === "127.0.0.1" ||
      host.startsWith("192.168.") ||
      host.startsWith("100.") ||
      window.location.protocol === "file:";

    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      clearAllFormErrors();

      if (typeof form.checkValidity === "function" && !form.checkValidity()) {
        const controls = Array.from(form.querySelectorAll("input, select, textarea"));
        let firstInvalid = null;
        controls.forEach((el) => {
          if (el.disabled || el.type === "hidden" || typeof el.checkValidity !== "function") return;
          if (!el.checkValidity()) {
            const msg =
              el.tagName === "SELECT"
                ? "Please choose an option from the list."
                : el.validationMessage || "Please fill out this field.";
            setFieldError(el, msg);
            if (!firstInvalid) firstInvalid = el;
          }
        });
        if (receipt) receipt.hidden = true;
        closeAllThemeSelects(null);
        if (firstInvalid) {
          const invalidWrap = firstInvalid.closest?.(".theme-select");
          if (invalidWrap) {
            invalidWrap.classList.add("is-open");
            const btn = invalidWrap.querySelector(".theme-select__btn");
            btn?.setAttribute("aria-expanded", "true");
            btn?.focus();
            invalidWrap.scrollIntoView?.({ behavior: "smooth", block: "center" });
          } else {
            firstInvalid.focus();
            firstInvalid.scrollIntoView?.({ behavior: "smooth", block: "center" });
          }
        }
        return;
      }

      const formNameInput = form.querySelector('input[name="form-name"]');
      const formNameVal = form.getAttribute("name") || "jmcp-service-input";
      if (formNameInput) formNameInput.value = formNameVal;

      const equipEl = document.getElementById("equipmentType");
      const compEl = document.getElementById("companyName");
      const equipPreview = String(equipEl?.value || "").trim();
      const compPreview = String(compEl?.value || "").trim();
      const subjectLine = `JMCP Service Request: ${equipPreview || "Equipment"} — ${compPreview || "Client"}`;
      const subjectInput = document.getElementById("formSubject");
      if (subjectInput) subjectInput.value = subjectLine;

      const formData = new FormData(form);
      const company = String(formData.get("companyName") || compPreview).trim();
      const equip = String(formData.get("equipmentType") || equipPreview).trim();

      if (submitBtn) submitBtn.disabled = true;

      try {
        if (!isLocalPreview && window.location.protocol.startsWith("http")) {
          const encoded = new URLSearchParams();
          for (const [k, v] of formData.entries()) {
            encoded.append(k, String(v));
          }
          encoded.set("form-name", formNameVal);
          encoded.set("subject", subjectLine);
          const postTarget = form.getAttribute("action") || "/";
          const res = await fetch(postTarget, {
            method: "POST",
            headers: { "Content-Type": "application/x-www-form-urlencoded" },
            body: encoded.toString(),
          });
          if (!res.ok) {
            throw new Error(`HTTP ${res.status}`);
          }
          if (receipt && receiptTitle && receiptBody) {
            receiptTitle.textContent = "Service Request Sent";
            receiptBody.textContent = `Thank you. Your inquiry for ${equip} (${company}) has been received by JMCP Valves.`;
            receipt.hidden = false;
            receipt.scrollIntoView?.({ behavior: "smooth", block: "nearest" });
          }
          form.reset();
          resetAllSelectDisplays();
        } else {
          if (receipt && receiptTitle && receiptBody) {
            receiptTitle.textContent = "Request Validated";
            receiptBody.textContent = `Your inquiry for ${equip} (${company}) has been validated in preview mode and is ready for live submission once published.`;
            receipt.hidden = false;
            receipt.scrollIntoView?.({ behavior: "smooth", block: "nearest" });
          }
          form.reset();
          resetAllSelectDisplays();
        }
      } catch {
        if (receipt && receiptTitle && receiptBody) {
          receiptTitle.textContent = "Submission Error";
          receiptBody.textContent =
            "Your request could not be sent right now. Please email sales@jmcpvalves.example or try again shortly.";
          receipt.hidden = false;
        }
      } finally {
        if (submitBtn) submitBtn.disabled = false;
      }
    });
  }
})();
