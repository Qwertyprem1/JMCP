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
      const cycleMs = 1500;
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
      let alreadyVisited = false;
      try {
        alreadyVisited = window.sessionStorage?.getItem("jmcp_loaded") === "1";
        window.sessionStorage?.setItem("jmcp_loaded", "1");
      } catch {
        alreadyVisited = false;
      }
      const durationMs = alreadyVisited ? 200 : 340;
      const startTime = performance.now();
      let closed = false;

      const hideLoader = () => {
        if (closed) return;
        closed = true;
        loaderEl.classList.add("is-hidden");
        loaderEl.setAttribute("aria-hidden", "true");
        window.setTimeout(() => {
          if (closed) loaderEl.style.display = "none";
        }, 170);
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

          if (elapsed >= durationMs && document.readyState !== "loading") {
            if (loaderBar) loaderBar.style.width = "100%";
            if (loaderTimer) loaderTimer.textContent = "100%";
            hideLoader();
          } else {
            requestAnimationFrame(tickOverlay);
          }
        }
        requestAnimationFrame(tickOverlay);
        window.setTimeout(hideLoader, 700);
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

  // 6b. About Us Multi-Company Directed & Undirected Network Graph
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

    const ALL_COMPANY_NODES = [
      "co-proserv",
      "co-petronash",
      "co-slb",
      "co-technip",
      "co-score",
      "co-flowserve",
      "co-swagelok",
      "co-milton",
    ];
    const ALL_SYS_NODES = ["sys-whcp", "sys-tree", "sys-skid"];

    const PARTNER_META = {
      all: {
        chain: "8 Industry OEM / MRO Companies ↔ JMCP Workshop & Test Bay → 01 WHCP, 02 Christmas Trees & 03 Chemical Skids",
        title: "Connected Multi-Company Collaboration Network",
        desc: "JMCP Valves maintains, calibrates, and integrates valves, actuators, pumps, and stainless tubing across multi-vendor oilfield systems—connecting OEM hardware and peer maintenance partners cleanly into site-ready WHCP, Christmas tree, and chemical skid installations.",
        scope: [
          "Directed: OEM Supply → Hydro Testing",
          "Undirected: Peer MRO & Field Sync",
          "API 6A Gate, SSV & Choke Overhaul",
          "API 675 Pump & DBB Calibration",
        ],
        nodes: [...ALL_COMPANY_NODES, "hub-jmcp", ...ALL_SYS_NODES],
      },
      directed: {
        chain: "Directed Flow (→): Hardware & Valves → JMCP Integration & 15,000 PSI Test Bay → Field Commissioning",
        title: "Directed Supply, Integration & Test Workflows (→)",
        desc: "Traces directional engineering work: sourcing, integrating, and bench-certifying OEM control panels, API 6A gate/choke valves, actuators, 10,000 PSI instrumentation tubing, and API 675 pumps through JMCP into active field assets.",
        scope: [
          "OEM Valve & Pump Supply → JMCP",
          "Workshop Assembly & Seat Lapping →",
          "15,000 PSI Witnessed Hold Testing →",
          "Commissioned WHCP, Tree & Skid Systems",
        ],
        nodes: [...ALL_COMPANY_NODES, "hub-jmcp", ...ALL_SYS_NODES],
      },
      undirected: {
        chain: "Undirected Peer Ties (—): Cross-Vendor MRO ↔ Joint Turnaround Crew ↔ Panel-Tree-Skid Interlocks",
        title: "Undirected Peer Maintenance & Field Interlock Links (—)",
        desc: "Shows bidirectional peer collaboration: joint valve recertification alongside MRO specialists, cross-brand pilot/relay interoperability, shared SSV hydraulic ESD loops between WHCP & Christmas trees, and wellhead chemical tie-ins.",
        scope: [
          "Proserv — Petronash Control Sync",
          "SLB (Cameron) — TechnipFMC API 6A Scope",
          "Score Group — Flowserve & Emerson MRO",
          "WHCP — Tree SSV Trip & Tree — Skid Tie-In",
        ],
        nodes: [...ALL_COMPANY_NODES, "hub-jmcp", ...ALL_SYS_NODES],
      },
      "hub-jmcp": {
        chain: "8 Companies ↔ JMCP Workshop, Seat Lapping & 15,000 PSI Test Hub → WHCP, Trees & Chemical Skids",
        title: "JMCP Valves — Multi-Vendor Integration & Hydrostatic Test Hub",
        desc: "Central workshop and mobile site crew uniting multi-OEM flow control hardware with complete disassembly, seat lapping, stem repacking, nitrogen accumulator pre-charging, and documented hydrostatic commissioning up to 15,000 PSI.",
        scope: [
          "Multi-Brand Valve Disassembly & Lapping",
          "ESD/PSD Logic & Hi-Lo Pilot Testing",
          "Witnessed Body & Seat Hydro Testing",
          "Preventive Maintenance Shutdown Crews",
        ],
        nodes: [...ALL_COMPANY_NODES, "hub-jmcp", ...ALL_SYS_NODES],
      },
      "sys-whcp": {
        chain: "Proserv + Petronash + SLB + Flowserve/Emerson + Swagelok/Parker ↔ JMCP → 01 WHCP Systems",
        title: "01 WHCP Systems — Multi-Company Panel & Shutdown Network",
        desc: "Covers hydraulic, pneumatic, and solar Wellhead Control Panels (WHCP) up to 15,000 PSI alongside ESD/PSD trip testing with Proserv and Petronash architectures, Emerson pilots/relays, and Swagelok/Parker 316L instrumentation tubing loops.",
        scope: [
          "Up to 15,000 PSI Hydraulic Circuits",
          "Hi-Lo Pilots & 3-Way Relay Diagnostics",
          "Fusible Loop & SSV Trip Interlock Sync",
          "316L Stainless Tubing Re-Ferruling",
        ],
        nodes: ["co-proserv", "co-petronash", "co-slb", "co-flowserve", "co-swagelok", "hub-jmcp", "sys-whcp", "sys-tree"],
      },
      "sys-tree": {
        chain: "SLB (Cameron) + TechnipFMC + Score Group + Flowserve/Emerson ↔ JMCP → 02 Christmas Trees",
        title: "02 Christmas Trees — API 6A Wellhead & Valve Overhaul Network",
        desc: "Full lifecycle servicing on 2,000–15,000 PSI API 6A surface Christmas trees spanning master, wing, swab, and choke gate valves plus SSV/USV actuator timing across SLB (Cameron), TechnipFMC, NOV, Parveen, and Score Group workflows.",
        scope: [
          "Master, Wing & Swab Gate Overhaul",
          "Cavity Flushing & High-Pressure Greasing",
          "SSV/USV Actuator Seal Kits & Timing",
          "WHCP — Christmas Tree ESD Verification",
        ],
        nodes: ["co-slb", "co-technip", "co-score", "co-flowserve", "hub-jmcp", "sys-tree", "sys-whcp", "sys-skid"],
      },
      "sys-skid": {
        chain: "Petronash + Milton Roy & LEWA + Swagelok/Parker + Flowserve/Emerson ↔ JMCP → 03 Chemical Skids",
        title: "03 Chemical Skids — Metering Pump & High-Pressure Dosing Network",
        desc: "Covers methanol, corrosion, and scale injection skids up to 10,000 PSI—uniting Milton Roy, LEWA, and Pulsafeeder API 675 pump rebuilds with Swagelok/Parker DBB, needle, check, and pressure-relief valve testing.",
        scope: [
          "API 675 Plunger & Diaphragm Rebuilds",
          "Graduated Column Drawdown Calibration",
          "10,000 PSI Needle, Check & DBB Servicing",
          "Tree — Skid Injection Line Interlocks",
        ],
        nodes: ["co-petronash", "co-milton", "co-swagelok", "co-flowserve", "hub-jmcp", "sys-skid", "sys-tree"],
      },
      "co-proserv": {
        chain: "Proserv — Petronash ↔ JMCP Control & Pilot Bay → 01 WHCP Systems",
        title: "Proserv × JMCP — Single/Multi-Well WHCP & Brownfield Overhaul",
        desc: "Supports pneumatic and hydraulic Proserv control panel servicing, brownfield logic upgrades, accumulator nitrogen charging, and ESD shutdown loop certification.",
        scope: ["WHCP Panel Flushing", "Accumulator N2 Pre-Charge", "ESD / PSD Loop Verification"],
        nodes: ["co-proserv", "co-petronash", "hub-jmcp", "sys-whcp"],
      },
      "co-petronash": {
        chain: "Petronash — Proserv ↔ JMCP Panel & Skid Test Bay → 01 WHCP & 03 Chemical Skids",
        title: "Petronash × JMCP — Engineered WHCP Cabinets & Dosing Skids",
        desc: "Combines modular Petronash WHCP and chemical dosing packages with JMCP pressure testing, instrument isolation manifold upgrades, and field turnaround maintenance.",
        scope: ["Solar & Hydraulic WHCP", "Multi-Point Dosing Skids", "Joint Panel & Skid MRO"],
        nodes: ["co-petronash", "co-proserv", "hub-jmcp", "sys-whcp", "sys-skid"],
      },
      "co-slb": {
        chain: "SLB (Cameron) — TechnipFMC → JMCP API 6A Test Bay → 01 WHCP & 02 Christmas Trees",
        title: "SLB (Cameron) × JMCP — Surface Safety & API 6A Valve Integrity",
        desc: "Servicing and hydrostatic recertification on API 6A surface wellhead gate valves, SSV/SCSSV actuators, and surface hydraulic shutdown interfaces connected to WHCP systems.",
        scope: ["API 6A Gate Servicing", "SSV / SCSSV Actuator Seals", "15,000 PSI Body & Seat Hold"],
        nodes: ["co-slb", "co-technip", "hub-jmcp", "sys-tree", "sys-whcp"],
      },
      "co-technip": {
        chain: "TechnipFMC — SLB (Cameron) → JMCP Overhaul Bay → 02 Christmas Trees",
        title: "TechnipFMC × JMCP — Wellhead Unihead Trees, Gates & Chokes",
        desc: "Workshop stripping, seat lapping, choke trim servicing, and cavity greasing for API 6A surface wellhead and Christmas tree equipment up to 15,000 PSI.",
        scope: ["Choke Trim & Seat Lapping", "Stem Repacking & Greasing", "Witnessed PSL Hydro Testing"],
        nodes: ["co-technip", "co-slb", "hub-jmcp", "sys-tree"],
      },
      "co-score": {
        chain: "Score Group — Flowserve/Emerson ↔ JMCP MRO Hub → 02 Christmas Trees & 01 WHCP",
        title: "Score Group × JMCP — Peer Valve MRO, Diagnostics & Recertification",
        desc: "Undirected field & workshop maintenance coordination spanning multi-brand wellhead valve management, actuator diagnostics, seat machining, and recertification records.",
        scope: ["Joint Valve Recertification", "Multi-OEM Gate & Ball Repair", "15,000 PSI Integrity Testing"],
        nodes: ["co-score", "co-flowserve", "hub-jmcp", "sys-tree", "sys-whcp"],
      },
      "co-flowserve": {
        chain: "Flowserve & Emerson — Score Group → JMCP Calibration Bay → 01 WHCP, 02 Trees & 03 Skids",
        title: "Flowserve & Emerson × JMCP — Control, Pilot & Actuation Lifecycle MRO",
        desc: "Calibration and overhaul across control valves, Anderson Greenwood instrument manifolds, safety pilots, pneumatic actuators, and pressure relief valves across all three divisions.",
        scope: ["Control & Relief Valve Repair", "Pilot & Relay Calibration", "Pneumatic Actuator Servicing"],
        nodes: ["co-flowserve", "co-score", "hub-jmcp", "sys-whcp", "sys-tree", "sys-skid"],
      },
      "co-swagelok": {
        chain: "Swagelok & Parker — Milton Roy & LEWA → JMCP Tubing & Valve Bay → 01 WHCP & 03 Skids",
        title: "Swagelok & Parker × JMCP — 10,000 PSI Needle, Ball, DBB & Tubing",
        desc: "High-pressure barstock needle valves, DBB/SBB manifolds, check valves, and twin-ferrule 316/316L stainless tubing assemblies integrated across control panels and dosing skids.",
        scope: ["Needle, Ball & DBB/SBB Valves", "316L Twin-Ferrule Tubing", "Pneumatic Nitrogen Leak Tests"],
        nodes: ["co-swagelok", "co-milton", "hub-jmcp", "sys-whcp", "sys-skid"],
      },
      "co-milton": {
        chain: "Milton Roy & LEWA — Swagelok & Parker → JMCP Skid Bay → 03 Chemical Skids",
        title: "Milton Roy & LEWA × JMCP — API 675 Metering Pumps & Check Valves",
        desc: "Plunger/diaphragm rebuilds, dampener pre-charging, PRV testing, and graduated column drawdown verification for high-pressure API 675 injection skids.",
        scope: ["API 675 Diaphragm & Plunger Kits", "Calibration Pot Drawdown", "Suction/Discharge Check Repair"],
        nodes: ["co-milton", "co-swagelok", "hub-jmcp", "sys-skid"],
      },
    };

    // Mix of Directed (supply/integration ->) and Undirected (peer MRO & system interlocks --) edges
    const PARTNER_EDGES = [
      // Tier 1 horizontal Undirected peer company links
      { id: "peer-whcp", from: "co-proserv", to: "co-petronash", directed: false, kind: "horiz", label: "Spec Sync", match: ["all", "undirected", "co-proserv", "co-petronash", "sys-whcp"] },
      { id: "peer-tree", from: "co-slb", to: "co-technip", directed: false, kind: "horiz", label: "API 6A", match: ["all", "undirected", "co-slb", "co-technip", "sys-tree"] },
      { id: "peer-mro", from: "co-score", to: "co-flowserve", directed: false, kind: "horiz", label: "Joint MRO", match: ["all", "undirected", "co-score", "co-flowserve", "sys-tree"] },
      { id: "peer-skid", from: "co-swagelok", to: "co-milton", directed: false, kind: "horiz", label: "Dosing", match: ["all", "undirected", "co-swagelok", "co-milton", "sys-skid"] },

      // Tier 1 -> Tier 2 (JMCP Hub): row-0 routed safely via outer/column alleys; row-1 routed straight down
      { id: "proserv-jmcp", from: "co-proserv", to: "hub-jmcp", directed: true, kind: "outerL", toX: 0.14, toY: 0.5, label: "WHCP Logic", match: ["all", "directed", "co-proserv", "hub-jmcp", "sys-whcp"] },
      { id: "petronash-jmcp", from: "co-petronash", to: "hub-jmcp", directed: false, kind: "alleyL", toX: 0.28, label: "Co-Engineered", match: ["all", "undirected", "co-petronash", "hub-jmcp", "sys-whcp", "sys-skid"] },
      { id: "slb-jmcp", from: "co-slb", to: "hub-jmcp", directed: true, kind: "alleyR", toX: 0.72, label: "SSV & Trees", match: ["all", "directed", "co-slb", "hub-jmcp", "sys-whcp", "sys-tree"] },
      { id: "technip-jmcp", from: "co-technip", to: "hub-jmcp", directed: true, kind: "outerR", toX: 0.86, toY: 0.5, label: "API 6A Chokes", match: ["all", "directed", "co-technip", "hub-jmcp", "sys-tree"] },

      { id: "score-jmcp", from: "co-score", to: "hub-jmcp", directed: false, kind: "vdrop", toX: 0.2, label: "Valve MRO Sync", match: ["all", "undirected", "co-score", "hub-jmcp", "sys-tree"] },
      { id: "flowserve-jmcp", from: "co-flowserve", to: "hub-jmcp", directed: true, kind: "vdrop", toX: 0.4, label: "Pilots & Control", match: ["all", "directed", "co-flowserve", "hub-jmcp", "sys-whcp", "sys-tree", "sys-skid"] },
      { id: "swagelok-jmcp", from: "co-swagelok", to: "hub-jmcp", directed: true, kind: "vdrop", toX: 0.6, label: "Needle & DBB", match: ["all", "directed", "co-swagelok", "hub-jmcp", "sys-whcp", "sys-skid"] },
      { id: "milton-jmcp", from: "co-milton", to: "hub-jmcp", directed: true, kind: "vdrop", toX: 0.8, label: "API 675 Pumps", match: ["all", "directed", "co-milton", "hub-jmcp", "sys-skid"] },

      // Tier 2 -> Tier 3 (Directed Commissioning Flows)
      { id: "jmcp-whcp", from: "hub-jmcp", to: "sys-whcp", directed: true, kind: "vdrop", fromX: 0.24, toX: 0.5, label: "ESD & Tubing Test", match: ["all", "directed", "hub-jmcp", "sys-whcp", "co-proserv", "co-petronash", "co-slb", "co-flowserve", "co-swagelok"] },
      { id: "jmcp-tree", from: "hub-jmcp", to: "sys-tree", directed: true, kind: "vdrop", fromX: 0.5, toX: 0.5, label: "15K Hydro & Lapping", match: ["all", "directed", "hub-jmcp", "sys-tree", "co-slb", "co-technip", "co-score", "co-flowserve"] },
      { id: "jmcp-skid", from: "hub-jmcp", to: "sys-skid", directed: true, kind: "vdrop", fromX: 0.76, toX: 0.5, label: "Drawdown & PRV Test", match: ["all", "directed", "hub-jmcp", "sys-skid", "co-petronash", "co-milton", "co-swagelok", "co-flowserve"] },

      // Tier 3 horizontal Undirected System Interlocks
      { id: "sync-whcp-tree", from: "sys-whcp", to: "sys-tree", directed: false, kind: "horiz", label: "SSV Sync", match: ["all", "undirected", "sys-whcp", "sys-tree"] },
      { id: "sync-tree-skid", from: "sys-tree", to: "sys-skid", directed: false, kind: "horiz", label: "Tie-In", match: ["all", "undirected", "sys-tree", "sys-skid"] },
    ];

    let activeFocus = "all";
    const nodeById = {};
    nodeBtns.forEach((btn) => {
      if (btn.dataset.node) nodeById[btn.dataset.node] = btn;
    });

    function addArrowHead(tipX, tipY, angleRad, isHighlighted, isDirected) {
      if (!isDirected) {
        const dotEnd = document.createElementNS("http://www.w3.org/2000/svg", "circle");
        dotEnd.setAttribute("cx", tipX.toFixed(1));
        dotEnd.setAttribute("cy", tipY.toFixed(1));
        dotEnd.setAttribute("r", "4");
        dotEnd.setAttribute("class", `partner-graph__port partner-graph__port--undirected ${isHighlighted ? "is-active" : "is-dimmed"}`);
        svgEl.appendChild(dotEnd);
        return;
      }
      const len = 8.5;
      const spread = 0.48;
      const p1x = tipX - len * Math.cos(angleRad - spread);
      const p1y = tipY - len * Math.sin(angleRad - spread);
      const p2x = tipX - len * Math.cos(angleRad + spread);
      const p2y = tipY - len * Math.sin(angleRad + spread);
      const arrow = document.createElementNS("http://www.w3.org/2000/svg", "polygon");
      arrow.setAttribute("points", `${tipX.toFixed(1)},${tipY.toFixed(1)} ${p1x.toFixed(1)},${p1y.toFixed(1)} ${p2x.toFixed(1)},${p2y.toFixed(1)}`);
      arrow.setAttribute("class", `partner-graph__arrow ${isHighlighted ? "is-active" : "is-dimmed"}`);
      svgEl.appendChild(arrow);
    }

    function drawPartnerEdges() {
      if (!canvasEl || !svgEl || !labelsEl) return;
      const canvasRect = canvasEl.getBoundingClientRect();
      const w = Math.max(1, Math.round(canvasRect.width));
      const h = Math.max(1, Math.round(canvasRect.height));
      svgEl.setAttribute("viewBox", `0 0 ${w} ${h}`);
      svgEl.innerHTML = "";
      labelsEl.innerHTML = "";

      if (!canvasRect.width || !canvasRect.height || w < 720) return;

      const cLeft = canvasRect.left;
      const cTop = canvasRect.top;
      const r00 = nodeById["co-proserv"]?.getBoundingClientRect();
      const r01 = nodeById["co-petronash"]?.getBoundingClientRect();
      const r02 = nodeById["co-slb"]?.getBoundingClientRect();
      const r03 = nodeById["co-technip"]?.getBoundingClientRect();
      const laneL = r00 && r01 ? (r00.right + r01.left) * 0.5 - cLeft : w * 0.25;
      const laneR = r02 && r03 ? (r02.right + r03.left) * 0.5 - cLeft : w * 0.75;

      PARTNER_EDGES.forEach((edge, idx) => {
        const fromEl = nodeById[edge.from];
        const toEl = nodeById[edge.to];
        if (!fromEl || !toEl) return;
        const fRect = fromEl.getBoundingClientRect();
        const tRect = toEl.getBoundingClientRect();

        let d = "";
        let x1 = 0, y1 = 0, x2 = 0, y2 = 0;
        let lblX = 0, lblY = 0, endAngle = Math.PI / 2;

        if (edge.kind === "horiz") {
          if (tRect.left <= fRect.right + 4) return;
          x1 = fRect.right - cLeft;
          y1 = fRect.top - cTop + fRect.height * 0.5;
          x2 = tRect.left - cLeft;
          y2 = tRect.top - cTop + tRect.height * 0.5;
          d = `M ${x1.toFixed(1)} ${y1.toFixed(1)} L ${x2.toFixed(1)} ${y2.toFixed(1)}`;
          lblX = (x1 + x2) * 0.5;
          lblY = (y1 + y2) * 0.5;
          endAngle = 0;
        } else if (edge.kind === "outerL" || edge.kind === "outerR") {
          const isLeft = edge.kind === "outerL";
          x1 = (isLeft ? fRect.left : fRect.right) - cLeft;
          y1 = fRect.top - cTop + fRect.height * 0.5;
          x2 = (isLeft ? tRect.left : tRect.right) - cLeft;
          y2 = tRect.top - cTop + tRect.height * (edge.toY ?? 0.5);
          const railX = isLeft ? Math.max(10, x1 - 16) : Math.min(w - 10, x1 + 16);
          d = `M ${x1.toFixed(1)} ${y1.toFixed(1)} L ${railX.toFixed(1)} ${y1.toFixed(1)} L ${railX.toFixed(1)} ${y2.toFixed(1)} L ${x2.toFixed(1)} ${y2.toFixed(1)}`;
          lblX = isLeft ? Math.max(62, x2 - 52) : Math.min(w - 62, x2 + 52);
          lblY = y2;
          endAngle = isLeft ? 0 : Math.PI;
        } else if (edge.kind === "alleyL" || edge.kind === "alleyR") {
          const isL = edge.kind === "alleyL";
          x1 = (isL ? fRect.left : fRect.right) - cLeft + (isL ? 10 : -10);
          y1 = fRect.bottom - cTop;
          const alleyX = isL ? laneL : laneR;
          x2 = tRect.left - cLeft + tRect.width * (edge.toX ?? 0.5);
          y2 = tRect.top - cTop;
          const midY = y2 - 26;
          d = `M ${x1.toFixed(1)} ${y1.toFixed(1)} C ${alleyX.toFixed(1)} ${(y1 + 18).toFixed(1)}, ${alleyX.toFixed(1)} ${(midY - 12).toFixed(1)}, ${alleyX.toFixed(1)} ${midY.toFixed(1)} S ${x2.toFixed(1)} ${(y2 - 8).toFixed(1)}, ${x2.toFixed(1)} ${y2.toFixed(1)}`;
          lblX = (alleyX + x2) * 0.5;
          lblY = y2 - 22;
          endAngle = Math.PI / 2;
        } else {
          x1 = fRect.left - cLeft + fRect.width * (edge.fromX ?? 0.5);
          y1 = fRect.bottom - cTop;
          x2 = tRect.left - cLeft + tRect.width * (edge.toX ?? 0.5);
          y2 = tRect.top - cTop;
          const yMid = (y1 + y2) * 0.5;
          d = `M ${x1.toFixed(1)} ${y1.toFixed(1)} C ${x1.toFixed(1)} ${yMid.toFixed(1)}, ${x2.toFixed(1)} ${yMid.toFixed(1)}, ${x2.toFixed(1)} ${y2.toFixed(1)}`;
          const tPos = idx % 2 === 0 ? 0.28 : 0.42;
          lblX = x1 + (x2 - x1) * tPos;
          lblY = y1 + (y2 - y1) * tPos;
          endAngle = Math.PI / 2;
        }

        const isHighlighted = edge.match.includes(activeFocus);
        const typeCls = edge.directed ? "partner-graph__edge--directed" : "partner-graph__edge--undirected";
        const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
        path.setAttribute("d", d);
        path.setAttribute("class", `partner-graph__edge ${typeCls} ${isHighlighted ? "is-active" : "is-dimmed"}`);
        svgEl.appendChild(path);

        const dot = document.createElementNS("http://www.w3.org/2000/svg", "circle");
        dot.setAttribute("cx", x1.toFixed(1));
        dot.setAttribute("cy", y1.toFixed(1));
        dot.setAttribute("r", "3.8");
        dot.setAttribute("class", `partner-graph__port ${edge.directed ? "" : "partner-graph__port--undirected"} ${isHighlighted ? "is-active" : "is-dimmed"}`);
        svgEl.appendChild(dot);

        addArrowHead(x2, y2, endAngle, isHighlighted, edge.directed);

        if (isHighlighted && (activeFocus !== "all" || edge.kind === "vdrop" || edge.kind === "horiz")) {
          const pill = document.createElement("span");
          pill.className = `partner-graph__edge-label ${edge.directed ? "" : "partner-graph__edge-label--undirected"} is-active`;
          pill.style.left = `${lblX.toFixed(1)}px`;
          pill.style.top = `${lblY.toFixed(1)}px`;
          pill.textContent = edge.label;
          labelsEl.appendChild(pill);
        }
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
            "Your request could not be sent right now. Please email sales@jmcpvalves.com or try again shortly.";
          receipt.hidden = false;
        }
      } finally {
        if (submitBtn) submitBtn.disabled = false;
      }
    });
  }
})();
