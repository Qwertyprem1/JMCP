/**
 * JMCP Valves — Frontend Interactions
 * - Custom Reloading Screen + live remaining time countdown
 * - Homepage animated hydraulic/piping flow schematic background
 * - Auto-advancing, hover-pausing Maintenance Scope Carousel
 * - Interactive Classified Maintenance Gallery & Service Thumbnail Switcher
 * - Animated Maintenance & Part Repair Process pipeline
 * - About Us division switcher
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
          "assets/images/maintenance/whcp-cabinet-hydraulic.jpg",
          "assets/images/maintenance/tree-wellhead-ssv.jpg",
          "assets/images/maintenance/skid-yellow-dosing-units.jpg",
          "assets/images/maintenance/whcp-multiwell-cabinet.jpg",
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

  // 4. Auto-Moving Hover-Pausing Maintenance Scope Carousels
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

  // 5. Animated Maintenance & Part Repair Process Pipeline
  const processRoot = document.getElementById("processPipeline");
  if (processRoot) {
    const stepBtns = Array.from(processRoot.querySelectorAll(".process-step-btn"));
    const fillBar = document.getElementById("processTrackFill");
    const detailTitle = document.getElementById("processDetailTitle");
    const detailDesc = document.getElementById("processDetailDesc");
    const detailLink = document.getElementById("processDetailLink");

    const stageData = [
      {
        title: "01. Technical Requirement & Fault Review",
        desc: "Review asset tag numbers, operating pressure classes, passing valve or pilot symptoms, and leak points before scheduling workshop teardown or field servicing.",
        linkText: "Go to Request Service →",
        linkHref: "request-service.html",
      },
      {
        title: "02. Teardown, Part Repair & Overhaul",
        desc: "Disassemble panel regulators, gate valves, actuators, and metering pumps; lap seats, replace worn stem packing, seal kits, diaphragm heads, and 316L tubing.",
        linkText: "View Maintenance Services →",
        linkHref: "services.html",
      },
      {
        title: "03. Hydrostatic & Functional Testing",
        desc: "Run body, seat, and hold-time hydrostatic tests up to 15,000 PSI, verify ESD/PSD pilot trip points on WHCP cabinets, pre-charge accumulators, and calibrate chemical dosing flow rates.",
        linkText: "Explore Maintenance Scope →",
        linkHref: "#specs-section",
      },
      {
        title: "04. Commissioning & Field Handover",
        desc: "Reinstall serviced assemblies on site, inspect connections under working line pressure for zero leaks, and deliver pressure test records and maintenance handover notes.",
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
        title: "Wellhead Control Panel (WHCP) Servicing",
        p1: "JMCP Valves repairs and maintains single-well and multi-well 316 stainless steel control panels rated up to 15,000 PSI hydraulic and 150 PSI pneumatic operating pressure.",
        p2: "Component servicing covers Pressure Tech regulators, hydraulic hand pumps, LG-1 tank gauges, 10,000 PSI needle/ball isolation valves, ESD push-pull pilots, pressure transmitters, 3-way relays, and nitrogen accumulator charging.",
        img: "assets/images/maintenance/whcp-cabinet-hydraulic.jpg?v=20261210",
        alt: "Hydraulic Wellhead Control Panel cabinet internals inside maintenance bay",
      },
      {
        num: "02",
        title: "Christmas Tree Maintenance & Overhaul",
        p1: "Our technicians service API 6A surface wellhead equipment rated from 2,000 PSI to 15,000 PSI across master, wing, swab, and choke valve assemblies.",
        p2: "Component repair includes gate and seat lapping, ACME stem & bonnet repacking, vertical SSV/USV actuator seal rebuilding, 5,000 PSI safety valve (SSSV) ferrule & seal checks, cavity flushing, and witnessed hydrostatic hold tests.",
        img: "assets/images/maintenance/tree-wellhead-ssv.jpg?v=20261210",
        alt: "Onshore API 6A Christmas Tree assembly with vertical SSV actuator and gate valves",
      },
      {
        num: "03",
        title: "Chemical Injection Skid Servicing",
        p1: "Component-level overhaul and calibration for modular 316L stainless steel dosing skids handling methanol, corrosion inhibitor, scale inhibitor, and demulsifiers.",
        p2: "We rebuild API 675 pneumatic and electric metering pump diaphragms and plungers, verify graduated pot drawdown flow, charge pulsation dampeners, clean strainers, and test check, needle, and PRV relief valves.",
        img: "assets/images/maintenance/skid-yellow-dosing-units.jpg?v=20261210",
        alt: "Modular yellow-frame Chemical Injection Skids with stainless dosing vessels and headers",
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

  // 6b. Homepage Classified Maintenance Photo Gallery Filter
  const galleryRoot = document.getElementById("maintenanceGallery");
  if (galleryRoot) {
    const gBtns = Array.from(galleryRoot.querySelectorAll(".gallery-filter-btn"));
    const gCards = Array.from(galleryRoot.querySelectorAll(".maintenance-card"));

    function applyGalleryFilter(cat) {
      const target = cat || "all";
      gBtns.forEach((btn) => {
        const active = (btn.dataset.gallery || "all") === target;
        btn.classList.toggle("is-active", active);
        btn.setAttribute("aria-pressed", String(active));
      });
      gCards.forEach((card) => {
        const match = target === "all" || card.dataset.category === target;
        card.classList.toggle("is-hidden", !match);
        card.hidden = !match;
      });
    }

    gBtns.forEach((btn) => {
      btn.addEventListener("click", () => applyGalleryFilter(btn.dataset.gallery || "all"));
    });
    applyGalleryFilter("all");
  }

  // 6c. Services Page — Multi-Photo Thumbnail Switcher inside Equipment Cards
  const thumbGroups = Array.from(document.querySelectorAll("[data-service-gallery]"));
  thumbGroups.forEach((group) => {
    const thumbs = Array.from(group.querySelectorAll(".service-thumb"));
    thumbs.forEach((thumb) => {
      thumb.addEventListener("click", () => {
        const targetImg = document.getElementById(thumb.dataset.target || "");
        const nextSrc = thumb.dataset.src;
        const nextAlt = thumb.dataset.alt;
        if (targetImg && nextSrc) {
          targetImg.setAttribute("src", nextSrc);
          if (nextAlt) targetImg.setAttribute("alt", nextAlt);
        }
        thumbs.forEach((t) => t.classList.toggle("is-active", t === thumb));
      });
    });
  });

  // 7. Request Service Page — Query Param Pre-fill & Frontend Netlify Forms Submit
  const form = document.getElementById("inquiryForm");
  if (form) {
    const params = new URLSearchParams(window.location.search);
    const equipParam = params.get("equipment");
    const equipSelect = document.getElementById("equipmentType");
    if (equipParam && equipSelect) {
      for (const opt of equipSelect.options) {
        if (opt.value === equipParam) {
          equipSelect.value = equipParam;
          break;
        }
      }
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
