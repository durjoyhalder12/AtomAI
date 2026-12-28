/* AtomAI v101 — Single-Flow Scrollspy, Gliding Tab Indicator, Animated Expand Transitions & Lightbox */
(function () {
  "use strict";

  const root = document.documentElement;
  const body = document.body;
  const isHome = body.classList.contains("is-home");
  const reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const EXPAND_DURATION_MS = 960;
  const MIN_SEARCH_LOAD_MS = reduceMotion ? 0 : 480;

  function showSearchLoading(container, label, accent) {
    if (!container) return;
    container.classList.remove("is-fade-in");
    const cls = accent === "teal" ? "search-loading search-loading--teal" : "search-loading";
    container.innerHTML = `<div class="${cls}" role="status"><span class="search-loading__spinner" aria-hidden="true"></span><p class="search-loading__text">${label}</p></div>`;
  }

  function triggerResultFade(container) {
    if (!container || reduceMotion) return;
    container.classList.remove("is-fade-in");
    void container.offsetWidth;
    container.classList.add("is-fade-in");
  }

  function waitMinDelay(startTs) {
    const elapsed = performance.now() - startTs;
    const rem = MIN_SEARCH_LOAD_MS - elapsed;
    return rem > 0 ? new Promise((r) => setTimeout(r, rem)) : Promise.resolve();
  }
  const BACK_DURATION_MS = 168;
  let isNavigating = false;

  const ptOverlay = document.getElementById("pageTransitionOverlay");
  const ptTitle = document.getElementById("ptTitle");
  const ptSub = document.getElementById("ptSub");
  const ptBar = document.getElementById("ptBar");

  /* -------------------------------------------------------------
     0. Gliding Topbar Indicator + Scrollspy + Tab Navigation
     ------------------------------------------------------------- */
  const topbarEl = document.getElementById("topbar");
  const navToggle = document.getElementById("navToggle");
  const navLinksEl = document.getElementById("navLinks");
  const navIndicator = document.getElementById("navIndicator");
  const navTabs = navLinksEl ? Array.from(navLinksEl.querySelectorAll(".nav-tab[data-nav]")) : [];
  const brandHomeEl = document.querySelector(".brand[data-nav='top']");
  let indicatorVisible = false;

  function hideIndicator() {
    if (!navIndicator) return;
    navIndicator.style.opacity = "0";
    indicatorVisible = false;
  }

  function setNav(open) {
    if (!navToggle || !navLinksEl) return;
    navLinksEl.classList.toggle("is-open", open);
    navToggle.setAttribute("aria-expanded", open ? "true" : "false");
  }

  function positionIndicator(tabEl, animate) {
    if (!navIndicator || !navLinksEl || !tabEl) return;
    if (window.innerWidth <= 920) return;
    const x = tabEl.offsetLeft;
    const w = tabEl.offsetWidth;
    const shouldGlide = animate && indicatorVisible && !reduceMotion;

    if (!shouldGlide) {
      navIndicator.classList.remove("is-animated");
    } else {
      navIndicator.classList.add("is-animated");
    }

    navIndicator.style.width = w + "px";
    navIndicator.style.transform = `translate3d(${x}px, -50%, 0)`;

    if (!indicatorVisible && animate && !reduceMotion) {
      // Snap position/width while invisible, then fade in cleanly behind the tab
      void navIndicator.offsetWidth;
      navIndicator.classList.add("is-animated");
    }

    navIndicator.style.opacity = "1";
    indicatorVisible = true;
    navLinksEl.classList.add("has-indicator");

    if (!shouldGlide && !reduceMotion) {
      void navIndicator.offsetWidth;
      navIndicator.classList.add("is-animated");
    }
  }

  function setActiveTab(key, animate = true) {
    let matched = null;
    navTabs.forEach((t) => {
      const isActive = t.dataset.nav === key;
      t.classList.toggle("active", isActive);
      if (isActive) {
        t.setAttribute("aria-current", "page");
        matched = t;
      } else {
        t.removeAttribute("aria-current");
      }
    });
    const activeKey = matched ? key : "top";
    if (brandHomeEl) {
      const isTop = activeKey === "top";
      brandHomeEl.classList.toggle("is-active", isTop);
      if (isTop) {
        brandHomeEl.setAttribute("aria-current", "page");
      } else {
        brandHomeEl.removeAttribute("aria-current");
      }
    }
    if (navLinksEl) navLinksEl.dataset.activeNav = activeKey;
    if (topbarEl) topbarEl.dataset.activeNav = activeKey;
    body.dataset.activeNav = activeKey;

    if (matched) {
      positionIndicator(matched, animate);
    } else {
      hideIndicator();
    }
  }

  // Reliable Home section reveal & arrival-pulse engine (defined early for scroll/arrival hooks)
  const revealEls = isHome ? Array.from(document.querySelectorAll("[data-reveal]")) : [];
  const enterTimers = new WeakMap();
  const pulseTimers = new WeakMap();
  let revealRaf = null;
  let revealAllowReset = false;

  function revealSection(el, animate = true) {
    if (!el) return;
    if (el.classList.contains("is-revealed")) return;
    const prevT = enterTimers.get(el);
    if (prevT) {
      clearTimeout(prevT);
      enterTimers.delete(el);
    }
    if (!animate || reduceMotion || root.classList.contains("is-back-entering")) {
      el.classList.remove("is-entering", "is-section-arrive");
      el.classList.add("is-revealed");
      return;
    }
    el.classList.add("is-entering");
    void el.offsetHeight;
    el.classList.add("is-revealed");
    const t = setTimeout(() => {
      el.classList.remove("is-entering");
      enterTimers.delete(el);
    }, 780);
    enterTimers.set(el, t);
  }

  function resetSection(el) {
    if (!el || !el.classList.contains("is-revealed") || el.classList.contains("is-entering")) return;
    const prevE = enterTimers.get(el);
    if (prevE) { clearTimeout(prevE); enterTimers.delete(el); }
    const prevP = pulseTimers.get(el);
    if (prevP) { clearTimeout(prevP); pulseTimers.delete(el); }
    el.classList.remove("is-revealed", "is-entering", "is-section-arrive");
  }

  function pulseSection(el) {
    if (!el || reduceMotion || !el.classList.contains("is-revealed") || el.classList.contains("is-entering")) return;
    const prevP = pulseTimers.get(el);
    if (prevP) {
      clearTimeout(prevP);
      pulseTimers.delete(el);
    }
    el.classList.remove("is-section-arrive");
    void el.offsetWidth;
    el.classList.add("is-section-arrive");
    const t = setTimeout(() => {
      el.classList.remove("is-section-arrive");
      pulseTimers.delete(el);
    }, 480);
    pulseTimers.set(el, t);
  }

  function syncReveals(allowReset = true) {
    if (!isHome || !revealEls.length) return;
    const vh = window.innerHeight || document.documentElement.clientHeight || 800;
    for (let i = 0; i < revealEls.length; i++) {
      const el = revealEls[i];
      const rect = el.getBoundingClientRect();
      if (rect.bottom <= 0) {
        // Already scrolled above the viewport: keep revealed immediately (no blank scroll-up)
        revealSection(el, false);
      } else if (rect.top < vh * 0.94) {
        revealSection(el, true);
      } else if (allowReset && scrollLockedKey === null && rect.top > vh + 120) {
        resetSection(el);
      }
    }
  }

  function scheduleRevealSync(allowReset = true) {
    if (!isHome || !revealEls.length) return;
    if (allowReset) revealAllowReset = true;
    if (revealRaf !== null) return;
    revealRaf = requestAnimationFrame(() => {
      const doReset = revealAllowReset;
      revealRaf = null;
      revealAllowReset = false;
      syncReveals(doReset);
    });
  }

  // Scrollspy (only on Home "/")
  const sections = isHome ? Array.from(document.querySelectorAll("[data-section]")) : [];
  let scrollLockTimer = null;
  let scrollLockedKey = null;
  let pendingArriveTarget = null;
  let pinnedBottomKey = null;

  function computeActiveSection() {
    if (!sections.length) return "top";
    const scrollY = window.scrollY || window.pageYOffset;
    if (scrollY < 100) return "top";
    const docH = document.documentElement.scrollHeight;
    if (scrollY + window.innerHeight >= docH - 40) {
      return sections[sections.length - 1].dataset.section;
    }
    const topbarH = parseInt(getComputedStyle(root).getPropertyValue("--topbar-h"), 10) || 68;
    const triggerLine = scrollY + topbarH + window.innerHeight * 0.28;
    let current = sections[0].dataset.section;
    for (let i = 0; i < sections.length; i++) {
      const sec = sections[i];
      const top = sec.getBoundingClientRect().top + scrollY;
      if (top <= triggerLine) {
        current = sec.dataset.section;
      } else {
        break;
      }
    }
    return current;
  }

  function finishScrollLock() {
    if (scrollLockTimer) {
      clearTimeout(scrollLockTimer);
      scrollLockTimer = null;
    }
    const arrivedKey = scrollLockedKey;
    const arrivedEl = pendingArriveTarget;
    scrollLockedKey = null;
    pendingArriveTarget = null;

    if (arrivedEl) {
      if (!arrivedEl.classList.contains("is-revealed")) {
        revealSection(arrivedEl, true);
      } else {
        pulseSection(arrivedEl);
      }
    }
    syncReveals(false);

    if (arrivedKey && arrivedEl) {
      const rect = arrivedEl.getBoundingClientRect();
      const vh = window.innerHeight || 800;
      const computed = computeActiveSection();
      // Keep the clicked near-bottom tab (e.g. Documents) selected if it's cleanly in view
      if (computed !== arrivedKey && rect.top >= 0 && rect.top < vh * 0.65) {
        pinnedBottomKey = arrivedKey;
        return;
      }
    }
    pinnedBottomKey = null;
    if (arrivedKey !== null) {
      setActiveTab(computeActiveSection(), true);
    }
  }

  function scrollToHomeSection(key, smooth = true) {
    const target = key === "top" ? document.getElementById("top") : document.getElementById(key);
    if (!target) return;
    if (scrollLockTimer) clearTimeout(scrollLockTimer);
    pinnedBottomKey = null;
    scrollLockedKey = key;
    setActiveTab(key, true);

    // Reveal sections above target immediately so sweeping down leaves no blank gaps
    if (key !== "top" && revealEls.length) {
      for (let i = 0; i < revealEls.length; i++) {
        if (revealEls[i] === target) break;
        revealSection(revealEls[i], false);
      }
    }

    pendingArriveTarget = (smooth && !reduceMotion && key !== "top" && target.classList.contains("section-block"))
      ? target
      : null;

    const currentY = window.scrollY || window.pageYOffset;
    const topbarH = parseInt(getComputedStyle(root).getPropertyValue("--topbar-h"), 10) || 68;
    const targetY = key === "top" ? 0 : Math.max(0, target.getBoundingClientRect().top + currentY - topbarH - 28);
    const dist = Math.abs(targetY - currentY);

    if (key === "top") {
      window.scrollTo({ top: 0, behavior: smooth && !reduceMotion ? "smooth" : "instant" });
    } else {
      target.scrollIntoView({ behavior: smooth && !reduceMotion ? "smooth" : "instant", block: "start" });
    }
    try { history.replaceState(null, "", key === "top" ? "/" : "/#" + key); } catch (e) {}

    if (!smooth || reduceMotion) {
      if (key !== "top" && target.classList.contains("section-block")) {
        revealSection(target, false);
      }
      scrollLockTimer = setTimeout(finishScrollLock, 60);
    } else if (dist < 8) {
      scrollLockTimer = setTimeout(finishScrollLock, 80);
    } else {
      const fallbackMs = Math.max(340, Math.min(920, Math.round(dist * 0.45) + 220));
      scrollLockTimer = setTimeout(finishScrollLock, fallbackMs);
    }
  }

  if (navToggle && navLinksEl) {
    navToggle.addEventListener("click", () => setNav(!navLinksEl.classList.contains("is-open")));
    window.addEventListener("resize", () => {
      if (window.innerWidth > 920) {
        setNav(false);
        const current = navLinksEl.querySelector(".nav-tab.active");
        if (current) positionIndicator(current, false);
      }
      scheduleRevealSync(false);
    });
  }

  if (isHome && sections.length) {
    let ticking = false;
    const releaseManualScroll = () => {
      pinnedBottomKey = null;
      if (scrollLockedKey !== null) {
        if (scrollLockTimer) { clearTimeout(scrollLockTimer); scrollLockTimer = null; }
        scrollLockedKey = null;
        pendingArriveTarget = null;
      }
    };
    window.addEventListener("wheel", releaseManualScroll, { passive: true });
    window.addEventListener("touchmove", releaseManualScroll, { passive: true });
    window.addEventListener("keydown", (e) => {
      if (["ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End", " "].includes(e.key)) {
        releaseManualScroll();
      }
    });

    const onScroll = () => {
      scheduleRevealSync(true);
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(() => {
        ticking = false;
        if (scrollLockedKey !== null || pinnedBottomKey !== null) return;
        const nextKey = computeActiveSection();
        const curEl = navLinksEl && navLinksEl.querySelector(".nav-tab.active");
        const curKey = curEl ? curEl.dataset.nav : "top";
        if (curKey !== nextKey) {
          setActiveTab(nextKey, true);
        }
      });
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    if ("onscrollend" in window) {
      window.addEventListener("scrollend", () => {
        if (scrollLockedKey !== null) {
          finishScrollLock();
        }
      });
    }
  }

  /* -------------------------------------------------------------
     1. Page Transitions (Expand ~0.96s + Back/Nav Curtain) & Restore
     ------------------------------------------------------------- */
  function resetTransitionState() {
    isNavigating = false;
    root.classList.remove("is-page-leaving", "is-expand-entering", "is-back-entering", "is-expand-revealing");
    if (ptOverlay) {
      ptOverlay.classList.remove("is-active", "is-curtain-only", "is-card-fading");
      ptOverlay.setAttribute("aria-hidden", "true");
    }
    if (ptBar) {
      ptBar.classList.remove("is-running");
      ptBar.style.transform = "scaleX(0)";
    }
    try { sessionStorage.removeItem("atomai-transition-mode"); } catch (e) {}
  }

  function revealAllHomeSections() {
    revealEls.forEach((el) => revealSection(el, false));
  }

  // Handle arrival transitions & scroll restoration
  (function handleArrival() {
    let shouldRestore = false;
    let savedY = null;
    try {
      if (isHome && sessionStorage.getItem("atomai-restore-scroll-now") === "1") {
        const raw = sessionStorage.getItem("atomai-return-scroll");
        if (raw !== null && /^\d+$/.test(raw)) {
          savedY = parseInt(raw, 10);
          shouldRestore = true;
        }
        sessionStorage.removeItem("atomai-restore-scroll-now");
      }
    } catch (e) {}

    if (shouldRestore && savedY !== null) {
      revealAllHomeSections();
      window.scrollTo({ top: savedY, left: 0, behavior: "instant" });
      requestAnimationFrame(() => {
        window.scrollTo({ top: savedY, left: 0, behavior: "instant" });
        setActiveTab(computeActiveSection(), false);
        if ("scrollRestoration" in history) history.scrollRestoration = "auto";
      });
    } else if (isHome) {
      const hashKey = (window.location.hash || "").replace(/^#/, "");
      const hashEl = hashKey && hashKey !== "top" ? document.getElementById(hashKey) : null;
      if (hashEl && hashEl.hasAttribute("data-section")) {
        for (let i = 0; i < revealEls.length; i++) {
          revealSection(revealEls[i], false);
          if (revealEls[i] === hashEl) break;
        }
        setActiveTab(hashKey, false);
      } else {
        const vh = window.innerHeight || 800;
        revealEls.forEach((el) => {
          if (el.getBoundingClientRect().top < vh * 0.96) revealSection(el, false);
        });
        setActiveTab(computeActiveSection(), false);
      }
    } else {
      setActiveTab(body.dataset.activeNav || "top", false);
    }

    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(() => {
        const cur = navLinksEl && navLinksEl.querySelector(".nav-tab.active");
        if (cur) positionIndicator(cur, false);
      });
    }

    if (root.classList.contains("is-expand-entering")) {
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          root.classList.remove("is-expand-entering");
          root.classList.add("is-expand-revealing");
          try { sessionStorage.removeItem("atomai-transition-mode"); } catch (e) {}
          setTimeout(() => root.classList.remove("is-expand-revealing"), 312);
        });
      });
    } else if (root.classList.contains("is-back-entering")) {
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          root.classList.remove("is-back-entering");
          try { sessionStorage.removeItem("atomai-transition-mode"); } catch (e) {}
        });
      });
    } else {
      try { sessionStorage.removeItem("atomai-transition-mode"); } catch (e) {}
    }
  })();

  window.addEventListener("pageshow", () => {
    resetTransitionState();
    if ("scrollRestoration" in history) history.scrollRestoration = "auto";
    if (isHome) {
      syncReveals(false);
      setActiveTab(computeActiveSection(), false);
    } else {
      setActiveTab(body.dataset.activeNav || "top", false);
    }
  });

  function startExpandTransition(href, title, sub, accent) {
    if (isNavigating) return;
    isNavigating = true;

    // Save Home scroll position only when leaving "/"
    if (isHome) {
      try {
        sessionStorage.setItem("atomai-return-scroll", String(Math.max(0, Math.round(window.scrollY || window.pageYOffset))));
      } catch (e) {}
    }

    if (reduceMotion || !ptOverlay) {
      window.location.href = href;
      return;
    }

    // Warm the destination HTML in browser cache during the transition
    try { fetch(href, { credentials: "same-origin" }).catch(() => {}); } catch (e) {}

    const chosenAccent = accent || "cobalt";
    root.setAttribute("data-pt-accent", chosenAccent);
    try {
      sessionStorage.setItem("atomai-transition-mode", "expand");
      sessionStorage.setItem("atomai-transition-accent", chosenAccent);
    } catch (e) {}

    if (ptTitle) ptTitle.textContent = title || "Opening…";
    if (ptSub) {
      ptSub.classList.remove("is-swapping");
      ptSub.textContent = sub || "Preparing workspace…";
    }
    if (ptBar) {
      ptBar.classList.remove("is-running");
      ptBar.style.transform = "";
      void ptBar.offsetWidth;
    }

    ptOverlay.classList.remove("is-curtain-only", "is-card-fading");
    ptOverlay.setAttribute("aria-hidden", "false");
    root.classList.add("is-page-leaving");
    ptOverlay.classList.add("is-active");

    requestAnimationFrame(() => {
      if (ptBar) ptBar.classList.add("is-running");
    });

    // Subtle mid-way status update
    setTimeout(() => {
      if (!ptSub || !isNavigating) return;
      ptSub.classList.add("is-swapping");
      setTimeout(() => {
        if (!ptSub || !isNavigating) return;
        ptSub.textContent = "Opening page…";
        ptSub.classList.remove("is-swapping");
      }, 102);
    }, 504);

    // Fade the centered card out slightly before swapping so the arrival curtain is seamless
    setTimeout(() => {
      if (ptOverlay && isNavigating) ptOverlay.classList.add("is-card-fading");
    }, EXPAND_DURATION_MS - 156);

    setTimeout(() => {
      window.location.href = href;
    }, EXPAND_DURATION_MS);
  }

  function startCurtainTransition(href, mode = "back") {
    if (isNavigating) return;
    isNavigating = true;

    if (reduceMotion || !ptOverlay) {
      window.location.href = href;
      return;
    }

    try {
      sessionStorage.setItem("atomai-transition-mode", mode);
    } catch (e) {}

    ptOverlay.classList.remove("is-card-fading");
    ptOverlay.classList.add("is-curtain-only", "is-active");
    ptOverlay.setAttribute("aria-hidden", "false");
    root.classList.add("is-page-leaving");

    setTimeout(() => {
      window.location.href = href;
    }, BACK_DURATION_MS);
  }

  // Intercept topbar tabs & brand clicks
  document.querySelectorAll("[data-home-section]").forEach((link) => {
    link.addEventListener("click", (e) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
      const key = link.dataset.homeSection;
      setNav(false);
      if (isHome) {
        e.preventDefault();
        scrollToHomeSection(key, true);
      } else {
        e.preventDefault();
        try {
          sessionStorage.removeItem("atomai-restore-scroll-now");
          sessionStorage.removeItem("atomai-return-scroll");
        } catch (err) {}
        startCurtainTransition(link.href, "nav");
      }
    });
  });

  // Intercept expandable links -> ~0.96s animated transition
  document.querySelectorAll("[data-expand-transition]").forEach((link) => {
    link.addEventListener("click", (e) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
      if (link.target && link.target !== "_self") return;
      e.preventDefault();
      startExpandTransition(
        link.href,
        link.dataset.expandTransition,
        link.dataset.expandSub,
        link.dataset.expandAccent
      );
    });
  });

  // Intercept uniform "← Back to Home" buttons (top & bottom)
  document.querySelectorAll("[data-back-home]").forEach((link) => {
    link.addEventListener("click", (e) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
      e.preventDefault();
      let hasSaved = false;
      try {
        const raw = sessionStorage.getItem("atomai-return-scroll");
        if (raw !== null && /^\d+$/.test(raw)) {
          sessionStorage.setItem("atomai-restore-scroll-now", "1");
          hasSaved = true;
        }
      } catch (err) {}
      const targetUrl = hasSaved ? "/" : link.href;
      startCurtainTransition(targetUrl, "back");
    });
  });

  /* -------------------------------------------------------------
     2. Smooth editorial scroll-reveal observer on Home sections
        (Pairs with rAF scroll fallback so no block ever stays hidden)
     ------------------------------------------------------------- */
  if (isHome && revealEls.length) {
    if (reduceMotion || !("IntersectionObserver" in window)) {
      revealAllHomeSections();
    } else {
      const revealIO = new IntersectionObserver(
        () => scheduleRevealSync(true),
        { threshold: 0, rootMargin: "0px 0px -4% 0px" }
      );
      revealEls.forEach((el) => revealIO.observe(el));
    }
  }

  /* -------------------------------------------------------------
     Helper: smooth hardware-accelerated view switcher (for tabs)
     ------------------------------------------------------------- */
  function showView(targetEl, groupEls) {
    groupEls.forEach((el) => {
      if (!el || el === targetEl) return;
      el.hidden = true;
      el.classList.remove("is-active", "is-entering");
    });
    if (!targetEl) return;
    targetEl.hidden = false;
    targetEl.classList.add("is-entering");
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        targetEl.classList.remove("is-entering");
        targetEl.classList.add("is-active");
      });
    });
  }

  /* -------------------------------------------------------------
     3. Theme switch (light / dark)
     ------------------------------------------------------------- */
  const themeBtn = document.getElementById("themeToggle");
  function applyTheme(theme) {
    root.setAttribute("data-theme", theme);
    root.style.backgroundColor = theme === "dark" ? "#030303" : "#f4f6f9";
    if (themeBtn) {
      themeBtn.setAttribute("aria-label", theme === "dark" ? "Switch to light mode" : "Switch to dark mode");
      themeBtn.setAttribute("aria-pressed", theme === "dark" ? "true" : "false");
    }
    try { localStorage.setItem("atomai-theme", theme); } catch (e) {}
  }
  if (themeBtn) {
    applyTheme(root.getAttribute("data-theme") === "dark" ? "dark" : "light");
    themeBtn.addEventListener("click", () => {
      applyTheme(root.getAttribute("data-theme") === "dark" ? "light" : "dark");
    });
  }

  /* -------------------------------------------------------------
     4. Modal controller (Material Details & Material Families)
     ------------------------------------------------------------- */
  let activeModal = null;
  let lastTrigger = null;
  const lightboxOverlay = document.getElementById("lightboxOverlay");
  const bgShellEls = [
    document.querySelector("header.topbar"),
    document.querySelector("main.page"),
    document.querySelector("footer.footer"),
  ].filter(Boolean);

  function syncOverlayBackground() {
    const hasModal = Boolean(activeModal && activeModal.classList.contains("is-open"));
    const hasLightbox = Boolean(lightboxOverlay && lightboxOverlay.classList.contains("is-open"));
    const locked = hasModal || hasLightbox;
    document.documentElement.classList.toggle("has-active-overlay", locked);
    document.body.classList.toggle("has-active-overlay", locked);
    document.body.style.overflow = locked ? "hidden" : "";
    bgShellEls.forEach((el) => {
      if (locked) {
        el.setAttribute("aria-hidden", "true");
        el.setAttribute("inert", "");
        try { el.inert = true; } catch (e) {}
      } else {
        el.removeAttribute("aria-hidden");
        el.removeAttribute("inert");
        try { el.inert = false; } catch (e) {}
      }
    });
    if (activeModal) {
      if (hasLightbox) {
        activeModal.setAttribute("inert", "");
        try { activeModal.inert = true; } catch (e) {}
      } else {
        activeModal.removeAttribute("inert");
        try { activeModal.inert = false; } catch (e) {}
      }
    }
  }

  function openModal(overlay, trigger) {
    if (!overlay) return;
    setNav(false);
    if (activeModal && activeModal !== overlay) closeModal(activeModal, false);
    activeModal = overlay;
    lastTrigger = trigger || document.activeElement;
    overlay.removeAttribute("inert");
    try { overlay.inert = false; } catch (e) {}
    overlay.classList.add("is-open");
    overlay.setAttribute("aria-hidden", "false");
    syncOverlayBackground();
    const closeBtn = overlay.querySelector("[data-close-modal]");
    if (closeBtn) {
      try { closeBtn.focus({ preventScroll: true }); } catch (e) { closeBtn.focus(); }
    }
  }

  function closeModal(overlay, restoreFocus = true) {
    const target = overlay || activeModal;
    if (!target) return;
    target.classList.remove("is-open");
    target.setAttribute("aria-hidden", "true");
    target.removeAttribute("inert");
    try { target.inert = false; } catch (e) {}
    if (target === activeModal) activeModal = null;
    if (target.id === "pdfViewerOverlay") {
      const frame = document.getElementById("pdfViewerFrame");
      if (frame) frame.src = "about:blank";
      const stageEl = document.getElementById("pdfViewerStage");
      if (stageEl) stageEl.classList.remove("is-loaded");
    }
    syncOverlayBackground();
    if (restoreFocus && lastTrigger && typeof lastTrigger.focus === "function") {
      try { lastTrigger.focus({ preventScroll: true }); } catch (e) { lastTrigger.focus(); }
      lastTrigger = null;
    }
  }

  document.querySelectorAll(".modal-overlay").forEach((overlay) => {
    overlay.addEventListener("click", (e) => {
      if (e.target === overlay) closeModal(overlay);
    });
    overlay.querySelectorAll("[data-close-modal]").forEach((btn) => {
      btn.addEventListener("click", () => closeModal(overlay));
    });
  });

  const familiesBtn = document.getElementById("familiesModalBtn");
  const familiesOverlay = document.getElementById("familiesModalOverlay");
  if (familiesBtn && familiesOverlay) {
    familiesBtn.addEventListener("click", () => openModal(familiesOverlay, familiesBtn));
  }


  /* -------------------------------------------------------------
     4b. In-Site PDF Document Viewer (Modal + Dedicated Reader Page)
     ------------------------------------------------------------- */
  const pdfOverlay = document.getElementById("pdfViewerOverlay");
  const pdfFrame = document.getElementById("pdfViewerFrame");
  const pdfStage = document.getElementById("pdfViewerStage");
  const pdfTitleEl = document.getElementById("pdfViewerTitle");
  const pdfSubEl = document.getElementById("pdfViewerSub");
  const pdfLoadingTitleEl = document.getElementById("pdfViewerLoadingTitle");
  const pdfLoadingSubEl = document.getElementById("pdfViewerLoadingSub");
  const pdfDownloadEl = document.getElementById("pdfViewerDownload");
  const pdfDriveEl = document.getElementById("pdfViewerDrive");
  let pdfLoadTimer = null;

  function markPdfLoaded(stageEl) {
    if (stageEl) stageEl.classList.add("is-loaded");
  }

  if (pdfFrame && pdfStage) {
    pdfFrame.addEventListener("load", () => {
      if (pdfFrame.src && pdfFrame.src !== "about:blank") {
        if (pdfLoadTimer) { clearTimeout(pdfLoadTimer); pdfLoadTimer = null; }
        markPdfLoaded(pdfStage);
      }
    });
  }

  function openPdfViewer(trigger) {
    if (!pdfOverlay || !pdfFrame || !trigger) return;
    const title = trigger.dataset.pdfTitle || "Document";
    const sub = trigger.dataset.pdfSub || "PDF Document";
    const previewUrl = trigger.dataset.pdfPreview || "";
    const driveUrl = trigger.dataset.pdfDrive || "#";
    const downloadUrl = trigger.dataset.pdfDownload || "#";

    if (pdfTitleEl) pdfTitleEl.textContent = title;
    if (pdfSubEl) pdfSubEl.textContent = sub;
    if (pdfLoadingTitleEl) pdfLoadingTitleEl.textContent = `Loading ${title}\u2026`;
    if (pdfLoadingSubEl) pdfLoadingSubEl.textContent = "Preparing embedded PDF preview";
    if (pdfDownloadEl) pdfDownloadEl.href = downloadUrl;
    if (pdfDriveEl) pdfDriveEl.href = driveUrl;

    if (pdfStage) pdfStage.classList.remove("is-loaded");
    if (pdfLoadTimer) clearTimeout(pdfLoadTimer);
    pdfFrame.title = `${title} — PDF Preview`;
    pdfFrame.src = previewUrl;
    openModal(pdfOverlay, trigger);

    // Fallback: reveal iframe after 9s even if cross-origin load event fires late
    pdfLoadTimer = setTimeout(() => markPdfLoaded(pdfStage), 9000);
  }

  document.querySelectorAll("[data-open-pdf]").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
      if (!pdfOverlay || !pdfFrame) return;
      e.preventDefault();
      openPdfViewer(btn);
    });
  });

  // Dedicated /documents/<slug> page reader loading indicator
  const inlineReader = document.getElementById("inlineDocReader");
  if (inlineReader) {
    const stageEl = inlineReader.querySelector("[data-pdf-stage]");
    const frameEl = inlineReader.querySelector("[data-pdf-frame]");
    if (frameEl && stageEl) {
      const t = setTimeout(() => markPdfLoaded(stageEl), 9000);
      frameEl.addEventListener("load", () => {
        clearTimeout(t);
        markPdfLoaded(stageEl);
      });
    }
  }

  // Close mobile nav menu when tapping outside topbar
  if (navToggle && navLinksEl) {
    document.addEventListener("click", (e) => {
      if (window.innerWidth > 920) return;
      if (!navLinksEl.classList.contains("is-open")) return;
      if (topbarEl && topbarEl.contains(e.target)) return;
      setNav(false);
    });
  }

  /* -------------------------------------------------------------
     5. Discovery 3-Model Switcher (/discovery)
     ------------------------------------------------------------- */
  const modelTabs = Array.from(document.querySelectorAll("[data-model-tab]"));
  const modelPanels = Array.from(document.querySelectorAll("[data-model-panel]"));
  if (modelTabs.length && modelPanels.length) {
    modelTabs.forEach((tab) => {
      tab.addEventListener("click", () => {
        const key = tab.dataset.modelTab;
        modelTabs.forEach((t) => {
          const active = t.dataset.modelTab === key;
          t.classList.toggle("is-active", active);
          t.setAttribute("aria-selected", active ? "true" : "false");
        });
        const targetPanel = modelPanels.find((p) => p.dataset.modelPanel === key);
        showView(targetPanel, modelPanels);
      });
    });
  }

  /* -------------------------------------------------------------
     6. Click-to-Zoom Lightbox (Discovery figures & Team photos)
     ------------------------------------------------------------- */
  const lightboxImg = document.getElementById("lightboxImg");
  const lightboxCaption = document.getElementById("lightboxCaption");
  const lightboxClose = document.getElementById("lightboxClose");
  const lightboxPrev = document.getElementById("lightboxPrev");
  const lightboxNext = document.getElementById("lightboxNext");
  const lbState = { items: [], index: 0, trigger: null };

  function renderLightbox() {
    if (!lbState.items.length || !lightboxImg) return;
    const item = lbState.items[lbState.index];
    lightboxImg.src = item.src;
    lightboxImg.alt = item.alt || "";
    if (lightboxCaption) lightboxCaption.textContent = item.caption || "";
    const multi = lbState.items.length > 1;
    if (lightboxPrev) lightboxPrev.hidden = !multi;
    if (lightboxNext) lightboxNext.hidden = !multi;
  }

  function openLightbox(items, index, trigger) {
    if (!lightboxOverlay || !items.length) return;
    setNav(false);
    lbState.items = items;
    lbState.index = (index + items.length) % items.length;
    lbState.trigger = trigger || document.activeElement;
    renderLightbox();
    lightboxOverlay.classList.add("is-open");
    lightboxOverlay.setAttribute("aria-hidden", "false");
    syncOverlayBackground();
    if (lightboxClose) {
      try { lightboxClose.focus({ preventScroll: true }); } catch (e) { lightboxClose.focus(); }
    }
  }

  function closeLightbox() {
    if (!lightboxOverlay || !lightboxOverlay.classList.contains("is-open")) return;
    lightboxOverlay.classList.remove("is-open");
    lightboxOverlay.setAttribute("aria-hidden", "true");
    if (lightboxImg) lightboxImg.src = "";
    syncOverlayBackground();
    if (lbState.trigger && typeof lbState.trigger.focus === "function") {
      try { lbState.trigger.focus({ preventScroll: true }); } catch (e) { lbState.trigger.focus(); }
      lbState.trigger = null;
    }
  }

  function stepLightbox(delta) {
    if (lbState.items.length <= 1) return;
    lbState.index = (lbState.index + delta + lbState.items.length) % lbState.items.length;
    renderLightbox();
  }

  document.querySelectorAll("[data-zoom]").forEach((img) => {
    const triggerEl = img.closest(".fig-frame, .gallery-frame") || img;
    triggerEl.addEventListener("click", () => {
      const groupEl = img.closest("[data-lightbox-group]");
      const imgs = groupEl ? Array.from(groupEl.querySelectorAll("[data-zoom]")) : [img];
      const items = imgs.map((el) => {
        const fig = el.closest("figure");
        const cap = fig ? (fig.querySelector("figcaption")?.textContent || "").trim() : "";
        return { src: el.src, alt: el.alt, caption: cap || el.alt };
      });
      openLightbox(items, Math.max(0, imgs.indexOf(img)), triggerEl);
    });
  });

  document.querySelectorAll("[data-zoom-src]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const groupEl = btn.closest("[data-lightbox-group]");
      const btns = groupEl ? Array.from(groupEl.querySelectorAll("[data-zoom-src]")) : [btn];
      const items = btns.map((b) => ({
        src: b.dataset.zoomSrc,
        alt: b.dataset.zoomAlt || b.querySelector("img")?.alt || "",
        caption: b.dataset.zoomCaption || "",
      }));
      openLightbox(items, Math.max(0, btns.indexOf(btn)), btn);
    });
  });

  if (lightboxClose) lightboxClose.addEventListener("click", closeLightbox);
  if (lightboxPrev) lightboxPrev.addEventListener("click", () => stepLightbox(-1));
  if (lightboxNext) lightboxNext.addEventListener("click", () => stepLightbox(1));
  if (lightboxOverlay) {
    lightboxOverlay.addEventListener("click", (e) => {
      if (e.target === lightboxOverlay) closeLightbox();
    });
  }

  document.addEventListener("keydown", (e) => {
    if (lightboxOverlay && lightboxOverlay.classList.contains("is-open")) {
      if (e.key === "Escape") closeLightbox();
      else if (e.key === "ArrowLeft") stepLightbox(-1);
      else if (e.key === "ArrowRight") stepLightbox(1);
      else if (e.key === "Tab") {
        const focusables = Array.from(lightboxOverlay.querySelectorAll('button:not([disabled]), [tabindex]:not([tabindex="-1"])'))
          .filter((el) => !el.hidden && el.offsetParent !== null);
        if (focusables.length) {
          const first = focusables[0];
          const last = focusables[focusables.length - 1];
          if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
          else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
        }
      }
      return;
    }
    if (e.key === "Escape") {
      if (activeModal) closeModal(activeModal);
      setNav(false);
      return;
    }
    if (e.key === "Tab" && activeModal && activeModal.classList.contains("is-open")) {
      const focusables = Array.from(activeModal.querySelectorAll(
        'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), iframe, [tabindex]:not([tabindex="-1"])'
      )).filter((el) => !el.hidden && el.offsetParent !== null);
      if (focusables.length) {
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    }
  });

  /* -------------------------------------------------------------
     7. Chemical notation & formatting helpers
     ------------------------------------------------------------- */
  function escapeHtml(str) {
    const div = document.createElement("div");
    div.textContent = str == null ? "" : String(str);
    return div.innerHTML;
  }

  function chem(str) {
    return escapeHtml(str).replace(/(\d+)/g, "<sub>$1</sub>");
  }

  function formatIons(scope) {
    scope.querySelectorAll(".ion").forEach((el) => {
      const raw = el.dataset.ion || el.textContent.trim();
      const m = raw.match(/^([A-Za-z]+)(\d+)([+-])$/);
      if (m) el.innerHTML = `${m[1]}<sup>${m[2]}${m[3]}</sup>`;
    });
  }
  formatIons(document);

  function fmtNum(v, digits) {
    return typeof v === "number" && !Number.isNaN(v) ? v.toFixed(digits) : "\u2014";
  }

  function sci(v) {
    const n = parseFloat(v);
    if (Number.isNaN(n)) return "\u2014";
    const t = n.toFixed(4).replace(/0+$/, "").replace(/\.$/, "");
    return t === "" || t === "-0" ? "0" : t;
  }

  /* -------------------------------------------------------------
     8. Shared Material Detail Renderer (Formula cards + Modal)
     ------------------------------------------------------------- */
  const SITE_LABELS = ["A", "A\u2032", "B", "B\u2032"];

  function renderMaterialDetailHTML(m) {
    const atomsRow = (m.atoms || [])
      .map((a) => `<span class="ion" data-ion="${escapeHtml(a.Atom_Key)}">${escapeHtml(a.Atom_Key)}</span>`)
      .join("");

    const atomRows = (m.atoms || [])
      .map(
        (a, i) => `
        <tr>
          <td class="t-left t-site">${SITE_LABELS[i] || ""}</td>
          <td class="t-left"><span class="ion" data-ion="${escapeHtml(a.Atom_Key)}">${escapeHtml(a.Atom_Key)}</span></td>
          <td>${sci(a.radii)}</td>
          <td>${sci(a.Electronegativity)}</td>
          <td>${sci(a.Ionization_Energy)}</td>
          <td>${sci(a.Electron_Affinity)}</td>
          <td>${sci(a.Atomic_Volume)}</td>
          <td>${sci(a.HOMO)}</td>
          <td>${sci(a.LUMO)}</td>
          <td>${escapeHtml(a.Group)}</td>
          <td>${escapeHtml(a.Period)}</td>
          <td>${sci(a.Thermal_Conductivity)}</td>
        </tr>`
      )
      .join("");

    const pattern = m.dpo_type_pattern
      ? `<span class="result__pattern">${chem(m.dpo_type_pattern)}</span>`
      : "";
    const typeLabel = escapeHtml((m.dpo_type_label || "").replace(/\s+/g, "-"));
    const confidence =
      m.mean_confidence != null
        ? `<div class="metric"><dt>Confidence</dt><dd>${fmtNum(m.mean_confidence * 100, 1)}<small>%</small></dd></div>`
        : "";

    return `
      <div class="result__header">
        <div>
          <p class="result__type">${typeLabel} DPO ${pattern}</p>
          <h3 class="formula">${chem(m.Formula)}</h3>
        </div>
        <div class="badges">
          <span class="badge ${m.stable ? "badge--stable" : "badge--unstable"}">${m.stable ? "Stable" : "Unstable"}</span>
          <span class="badge ${m.Material_Status === "Known" ? "badge--known" : "badge--predicted"}">${m.Material_Status === "Known" ? "Known" : "Predicted by ML"}</span>
        </div>
      </div>
      <dl class="metrics">
        <div class="metric metric--wide"><dt>Formula with oxidation state</dt><dd class="ion-row">${atomsRow}</dd></div>
        <div class="metric"><dt>Tolerance factor</dt><dd>${fmtNum(m.tolerance_factor, 4)}</dd></div>
        <div class="metric"><dt>Octahedral factor (&mu;)</dt><dd>${fmtNum(m.mu, 4)}</dd></div>
        <div class="metric"><dt>Band gap</dt><dd>${fmtNum(m.Band_Gap, 4)}<small>eV</small></dd></div>
        ${confidence}
      </dl>
      <h4 class="atoms-title">Ionic composition</h4>
      <div class="table-scroll">
        <table class="data-table">
          <thead><tr>
            <th class="t-left">Site</th><th class="t-left">Ion</th><th>Radius (\u00c5)</th><th>Electronegativity</th>
            <th>Ionization energy (kJ/mol)</th><th>Electron affinity (kJ/mol)</th><th>Atomic volume (cm\u00b3/mol)</th>
            <th>HOMO (eV)</th><th>LUMO (eV)</th><th>Group</th><th>Period</th><th>Thermal cond. (W/m\u00b7K)</th>
          </tr></thead>
          <tbody>${atomRows}</tbody>
        </table>
      </div>`;
  }

  const materialModalOverlay = document.getElementById("materialModalOverlay");
  const materialModalBody = document.getElementById("materialModalBody");

  function openMaterialModal(material, trigger) {
    if (!materialModalOverlay || !materialModalBody) return;
    materialModalBody.innerHTML = renderMaterialDetailHTML(material);
    formatIons(materialModalBody);
    openModal(materialModalOverlay, trigger);
  }

  /* -------------------------------------------------------------
     9. Formula search — JSON POST /api/formula-search (/compositions/formula)
     ------------------------------------------------------------- */
  const form = document.getElementById("searchForm");
  const resultsWrapper = document.getElementById("resultsWrapper");
  const searchBtn = document.getElementById("searchBtn");

  if (form && resultsWrapper) {
    let allElements = [];
    try { allElements = JSON.parse(form.dataset.elements || "[]"); } catch (e) {}

    function normalizeElementInput(inputEl) {
      const raw = inputEl.value;
      if (!raw) return;
      const cleaned = raw.replace(/[^A-Za-z]/g, "");
      const formatted = cleaned ? cleaned.charAt(0).toUpperCase() + cleaned.slice(1).toLowerCase() : "";
      if (formatted !== raw) {
        const pos = inputEl.selectionStart != null ? Math.min(inputEl.selectionStart, formatted.length) : formatted.length;
        inputEl.value = formatted;
        try { inputEl.setSelectionRange(pos, pos); } catch (e) {}
      }
    }

    function getTop5Matches(query) {
      const q = (query || "").trim().toLowerCase();
      if (!q) return [];
      const exact = [];
      const starts = [];
      const contains = [];
      for (let i = 0; i < allElements.length; i++) {
        const el = allElements[i];
        const low = el.toLowerCase();
        if (low === q) exact.push(el);
        else if (low.startsWith(q)) starts.push(el);
        else if (low.includes(q)) contains.push(el);
      }
      return exact.concat(starts, contains).slice(0, 5);
    }

    function closeAllSuggests(except) {
      form.querySelectorAll(".el-suggest").forEach((ul) => {
        if (ul !== except) ul.hidden = true;
      });
    }

    const elInputs = Array.from(form.querySelectorAll("input[data-el-input]"));

    elInputs.forEach((inputEl, inputIdx) => {
      const field = inputEl.closest(".field") || inputEl.parentElement;
      const listEl = document.createElement("ul");
      listEl.className = "el-suggest";
      listEl.setAttribute("role", "listbox");
      listEl.hidden = true;
      field.appendChild(listEl);

      let matches = [];
      let activeIdx = -1;

      function hideList() {
        listEl.hidden = true;
        activeIdx = -1;
      }

      function renderList() {
        const val = inputEl.value.trim();
        matches = getTop5Matches(val);
        activeIdx = -1;
        if (!matches.length || (matches.length === 1 && matches[0].toLowerCase() === val.toLowerCase())) {
          hideList();
          listEl.innerHTML = "";
          return;
        }
        closeAllSuggests(listEl);
        listEl.innerHTML = matches
          .map((sym, idx) => `<li class="el-suggest__item" role="option" data-idx="${idx}">${escapeHtml(sym)}</li>`)
          .join("");
        listEl.hidden = false;
      }

      function highlight(idx) {
        const items = listEl.querySelectorAll(".el-suggest__item");
        items.forEach((li, i) => li.classList.toggle("is-active", i === idx));
      }

      function pick(sym) {
        inputEl.value = sym;
        inputEl.classList.remove("is-invalid");
        hideList();
        inputEl.focus();
      }

      inputEl.addEventListener("input", () => {
        inputEl.classList.remove("is-invalid");
        normalizeElementInput(inputEl);
        renderList();
      });

      inputEl.addEventListener("change", () => {
        normalizeElementInput(inputEl);
        hideList();
      });

      inputEl.addEventListener("focus", () => {
        closeAllSuggests(listEl);
        renderList();
      });

      inputEl.addEventListener("blur", () => {
        hideList();
      });

      inputEl.addEventListener("keydown", (e) => {
        if (e.key === "ArrowDown" && !listEl.hidden && matches.length) {
          e.preventDefault();
          activeIdx = (activeIdx + 1) % matches.length;
          highlight(activeIdx);
        } else if (e.key === "ArrowUp" && !listEl.hidden && matches.length) {
          e.preventDefault();
          activeIdx = (activeIdx - 1 + matches.length) % matches.length;
          highlight(activeIdx);
        } else if (e.key === "Enter") {
          if (!listEl.hidden && activeIdx >= 0 && matches[activeIdx]) {
            e.preventDefault();
            pick(matches[activeIdx]);
            return;
          }
          closeAllSuggests(null);
          if (inputEl.value.trim()) {
            const nextEmpty =
              elInputs.slice(inputIdx + 1).find((el) => !el.value.trim()) ||
              elInputs.find((el) => !el.value.trim());
            if (nextEmpty) {
              e.preventDefault();
              nextEmpty.focus();
            }
          }
        } else if (e.key === "Tab") {
          closeAllSuggests(null);
        } else if (e.key === "Escape" && !listEl.hidden) {
          e.preventDefault();
          hideList();
        }
      });

      listEl.addEventListener("mousedown", (e) => {
        const li = e.target.closest(".el-suggest__item");
        if (!li) return;
        e.preventDefault();
        const idx = parseInt(li.dataset.idx, 10);
        if (matches[idx]) pick(matches[idx]);
      });
    });

    document.addEventListener("click", (e) => {
      if (!e.target.closest("#searchForm .field")) closeAllSuggests(null);
    });

    form.querySelectorAll("[data-fill-formula]").forEach((btn) => {
      btn.addEventListener("click", () => {
        closeAllSuggests(null);
        const parts = btn.dataset.fillFormula.split(",");
        ["A", "Ap", "B", "Bp"].forEach((id, idx) => {
          const el = form.querySelector("#" + id);
          if (el && parts[idx] !== undefined) {
            el.value = parts[idx].trim();
            el.classList.remove("is-invalid");
          }
        });
        form.requestSubmit ? form.requestSubmit() : form.dispatchEvent(new Event("submit", { cancelable: true }));
      });
    });

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      closeAllSuggests(null);

      const requiredInputs = Array.from(form.querySelectorAll("input[required]"));
      const empty = requiredInputs.filter((i) => !i.value.trim());
      requiredInputs.forEach((i) => i.classList.toggle("is-invalid", !i.value.trim()));
      if (empty.length) {
        resultsWrapper.innerHTML =
          '<div class="notice notice--error"><strong>Missing elements</strong><p class="justify-text">Please provide all four site elements (A, A\u2032, B, B\u2032).</p></div>';
        empty[0].focus();
        return;
      }

      const payload = {
        A: form.querySelector("#A").value.trim(),
        Ap: form.querySelector("#Ap").value.trim(),
        B: form.querySelector("#B").value.trim(),
        Bp: form.querySelector("#Bp").value.trim(),
      };

      const originalLabel = searchBtn.textContent;
      searchBtn.disabled = true;
      searchBtn.textContent = "Searching\u2026";
      const loadStart = performance.now();
      showSearchLoading(resultsWrapper, "Searching compounds\u2026", "teal");

      try {
        const res = await fetch("/api/formula-search", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        const data = await res.json();
        await waitMinDelay(loadStart);

        if (data.submitted) {
          ["A", "Ap", "B", "Bp"].forEach((id) => {
            const el = form.querySelector("#" + id);
            if (el && data.submitted[id] != null) el.value = data.submitted[id];
          });
        }

        if (!data.materials || !data.materials.length) {
          const noticeType = data.notice_type === "error" ? "error" : "info";
          const title =
            data.title ||
            (noticeType === "error" ? "Unable to search" : "This combination is not structurally feasible");
          const msg =
            data.message ||
            "No valid AA\u2032BB\u2032O\u2086 double perovskite oxide is available for this cation arrangement. With these elements on the selected A/A\u2032 and B/B\u2032 sites, charge neutrality cannot be satisfied or the composition is not favorable for the double perovskite geometry.";
          resultsWrapper.innerHTML = `<div class="notice notice--${noticeType}"><strong>${escapeHtml(title)}</strong><p class="justify-text">${escapeHtml(msg)}</p></div>`;
          triggerResultFade(resultsWrapper);
          return;
        }

        const headerNote =
          data.materials.length > 1
            ? `<p class="match-count">${data.materials.length} matching compounds found for this site combination.</p>`
            : "";
        resultsWrapper.innerHTML =
          headerNote +
          data.materials.map((m) => `<article class="result">${renderMaterialDetailHTML(m)}</article>`).join("");
        formatIons(resultsWrapper);
        triggerResultFade(resultsWrapper);
      } catch (err) {
        form.submit();
      } finally {
        searchBtn.disabled = false;
        searchBtn.textContent = originalLabel;
      }
    });
  }

  /* -------------------------------------------------------------
     10. Server-side paginated & sorted Property Search
         POST /api/band-gap-search (/compositions/properties)
     ------------------------------------------------------------- */
  const TABLE_COLUMNS = [
    { key: "Formula", label: "Formula" },
    { key: "dpo_type_label", label: "DPO Type" },
    { key: "Band_Gap", label: "Band Gap (eV)" },
    { key: "tolerance_factor", label: "Tolerance Factor" },
    { key: "mu", label: "\u03bc" },
    { key: "stable", label: "Stability" },
    { key: "Material_Status", label: "Status" },
    { key: "mean_confidence", label: "Confidence" },
  ];

  const bgCard = document.getElementById("bandGapCard");
  const bgResultsWrapper = document.getElementById("bgResultsWrapper");
  const bgSearchBtn = document.getElementById("bgSearchBtn");
  const bgStatusToggle = document.getElementById("bgStatusToggle");
  const bgMin = document.getElementById("bgMin");
  const bgMax = document.getElementById("bgMax");

  if (bgResultsWrapper && bgSearchBtn && bgMin && bgMax) {
    const queryState = {
      page: 1,
      pageSize: 25,
      sortKey: "Band_Gap",
      sortDir: "asc",
      totalMatches: 0,
      totalPages: 1,
      hasMore: false,
      application: null,
      min: null,
      max: null,
      statuses: ["Known"],
      materials: [],
      abortController: null,
    };

    function selectedApplication() {
      const r = document.querySelector('#applicationChoice input[name="application"]:checked:not(:disabled)');
      return r && r.value === "Photocatalyst" ? r.value : "Photocatalyst";
    }

    function activeStatuses() {
      if (!bgStatusToggle) return ["Known"];
      const active = bgStatusToggle.querySelector(".seg-btn.is-active");
      return [active ? active.dataset.status : "Known"];
    }

    function renderServerTable() {
      if (!queryState.materials.length) {
        const statusText = (queryState.statuses && queryState.statuses.length)
          ? queryState.statuses.join(" or ").toLowerCase() + " "
          : "";
        const rangeText = (queryState.min != null && queryState.max != null)
          ? `between ${escapeHtml(String(queryState.min))} and ${escapeHtml(String(queryState.max))} eV`
          : "in this band gap range";
        bgResultsWrapper.innerHTML =
          `<div class="notice notice--info"><strong>No matching compounds found</strong><p class="justify-text no-hyphen">No ${statusText}double perovskite oxides were found ${rangeText}. Try widening the band gap range, switching between Known and Predicted status, or clicking &ldquo;See Band Gap Distribution&rdquo; to inspect the indexed range.</p></div>`;
        return;
      }

      const theadCells = TABLE_COLUMNS.map((c) => {
        const isSorted = queryState.sortKey === c.key;
        const arrow = isSorted ? (queryState.sortDir === "asc" ? "\u25b2" : "\u25bc") : "\u25b2";
        return `<th data-key="${c.key}" class="${isSorted ? "is-sorted" : ""}">${c.label}<span class="sort-arrow">${arrow}</span></th>`;
      }).join("");

      const appNote = queryState.application ? `<span>Application: <strong>${escapeHtml(queryState.application)}</strong></span>` : "";

      const startIdx = (queryState.page - 1) * queryState.pageSize + 1;
      const endIdx = Math.min(queryState.page * queryState.pageSize, queryState.totalMatches);
      bgResultsWrapper.innerHTML = `
        <div class="table-toolbar">
          <span>Showing <strong>${startIdx.toLocaleString()}&ndash;${endIdx.toLocaleString()}</strong> of <strong>${queryState.totalMatches.toLocaleString()}</strong> compound${queryState.totalMatches === 1 ? "" : "s"}</span>
          ${appNote}
        </div>
        <div class="ion-table-wrap">
          <table class="ion-table"><thead><tr>${theadCells}</tr></thead><tbody></tbody></table>
        </div>
        <div class="pagination">
          <button type="button" data-page="prev" ${queryState.page <= 1 ? "disabled" : ""}>&larr; Prev</button>
          <span>Page ${queryState.page.toLocaleString()} of ${queryState.totalPages.toLocaleString()}</span>
          <button type="button" data-page="next" ${!queryState.hasMore && queryState.page >= queryState.totalPages ? "disabled" : ""}>Next &rarr;</button>
        </div>`;

      const tbody = bgResultsWrapper.querySelector(".ion-table tbody");
      queryState.materials.forEach((m) => {
        const tr = document.createElement("tr");
        tr.tabIndex = 0;
        tr.innerHTML = `
          <td>${chem(m.Formula)}</td>
          <td>${escapeHtml(m.dpo_type_label)}</td>
          <td>${fmtNum(m.Band_Gap, 4)}</td>
          <td>${fmtNum(m.tolerance_factor, 4)}</td>
          <td>${fmtNum(m.mu, 4)}</td>
          <td>${m.stable ? "Stable" : "Unstable"}</td>
          <td>${escapeHtml(m.Material_Status)}</td>
          <td>${m.mean_confidence != null ? fmtNum(m.mean_confidence * 100, 1) + "%" : "\u2014"}</td>`;
        tr.addEventListener("click", () => openMaterialModal(m, tr));
        tr.addEventListener("keydown", (e) => { if (e.key === "Enter") openMaterialModal(m, tr); });
        tbody.appendChild(tr);
      });

      bgResultsWrapper.querySelectorAll(".ion-table thead th").forEach((th) => {
        th.addEventListener("click", () => {
          const key = th.dataset.key;
          if (queryState.sortKey === key) {
            queryState.sortDir = queryState.sortDir === "asc" ? "desc" : "asc";
          } else {
            queryState.sortKey = key;
            queryState.sortDir = "asc";
          }
          runBandGapSearch(1);
        });
      });

      const prevBtn = bgResultsWrapper.querySelector('[data-page="prev"]');
      const nextBtn = bgResultsWrapper.querySelector('[data-page="next"]');
      if (prevBtn) prevBtn.addEventListener("click", () => { if (queryState.page > 1) runBandGapSearch(queryState.page - 1); });
      if (nextBtn) nextBtn.addEventListener("click", () => { if (queryState.hasMore || queryState.page < queryState.totalPages) runBandGapSearch(queryState.page + 1); });
    }

    async function runBandGapSearch(targetPage = 1) {
      const min = parseFloat(bgMin.value);
      const max = parseFloat(bgMax.value);
      const minMissing = !Number.isFinite(min);
      const maxMissing = !Number.isFinite(max);
      bgMin.classList.toggle("is-invalid", minMissing);
      bgMax.classList.toggle("is-invalid", maxMissing);
      if (minMissing || maxMissing) {
        bgResultsWrapper.innerHTML =
          '<div class="notice notice--error"><strong>Missing band gap values</strong><p class="justify-text">Please provide both a valid minimum and maximum band gap (eV).</p></div>';
        (minMissing ? bgMin : bgMax).focus();
        return;
      }
      if (min < 0 || max < 0) {
        bgMin.classList.toggle("is-invalid", min < 0);
        bgMax.classList.toggle("is-invalid", max < 0);
        bgResultsWrapper.innerHTML =
          '<div class="notice notice--error"><strong>Invalid band gap range</strong><p class="justify-text">Band gap values cannot be negative. Enter values of 0 eV or greater.</p></div>';
        (min < 0 ? bgMin : bgMax).focus();
        return;
      }
      if (min > max) {
        bgMin.classList.add("is-invalid");
        bgMax.classList.add("is-invalid");
        bgResultsWrapper.innerHTML =
          '<div class="notice notice--error"><strong>Invalid band gap range</strong><p class="justify-text">The minimum band gap cannot be greater than the maximum band gap. Adjust the range and try again.</p></div>';
        bgMin.focus();
        return;
      }

      if (queryState.abortController) queryState.abortController.abort();
      queryState.abortController = new AbortController();

      const originalLabel = bgSearchBtn.textContent;
      bgSearchBtn.disabled = true;
      bgSearchBtn.textContent = "Searching\u2026";
      const loadStart = performance.now();
      showSearchLoading(bgResultsWrapper, "Filtering compounds\u2026", "teal");

      try {
        const res = await fetch("/api/band-gap-search", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: queryState.abortController.signal,
          body: JSON.stringify({
            min,
            max,
            statuses: activeStatuses(),
            application: selectedApplication(),
            page: targetPage,
            pageSize: queryState.pageSize,
            sortKey: queryState.sortKey,
            sortDir: queryState.sortDir,
          }),
        });
        const data = await res.json();
        await waitMinDelay(loadStart);
        if (data.error) {
          const errTitle = data.title || "Search failed";
          bgResultsWrapper.innerHTML = `<div class="notice notice--error"><strong>${escapeHtml(errTitle)}</strong><p class="justify-text">${escapeHtml(data.error)}</p></div>`;
          return;
        }
        queryState.materials = data.materials || [];
        queryState.totalMatches = data.total_matches || 0;
        queryState.totalPages = data.total_pages || 1;
        queryState.page = data.page || 1;
        queryState.hasMore = Boolean(data.has_more);
        queryState.application = data.application || null;
        queryState.min = data.min != null ? data.min : min;
        queryState.max = data.max != null ? data.max : max;
        queryState.statuses = Array.isArray(data.statuses) && data.statuses.length ? data.statuses : activeStatuses();
        queryState.sortKey = data.sortKey || queryState.sortKey;
        queryState.sortDir = data.sortDir || queryState.sortDir;
        renderServerTable();
        triggerResultFade(bgResultsWrapper);
      } catch (err) {
        if (err && err.name === "AbortError") return;
        bgResultsWrapper.innerHTML =
          '<div class="notice notice--error"><strong>Network error</strong><p class="justify-text">Please try again.</p></div>';
      } finally {
        bgSearchBtn.disabled = false;
        bgSearchBtn.textContent = originalLabel;
      }
    }

    if (bgCard) {
      bgCard.querySelectorAll("[data-fill-bg]").forEach((btn) => {
        btn.addEventListener("click", () => {
          if (btn.disabled || btn.classList.contains("jump-pill--disabled")) return;
          const [minVal, maxVal, appVal] = btn.dataset.fillBg.split(",");
          bgMin.value = minVal;
          bgMax.value = maxVal;
          bgMin.classList.remove("is-invalid");
          bgMax.classList.remove("is-invalid");
          document.querySelectorAll('#applicationChoice input[name="application"]').forEach((r) => {
            r.checked = r.value === appVal;
          });
          runBandGapSearch(1);
        });
      });
    }

    [bgMin, bgMax].forEach((el) => {
      el.addEventListener("input", () => {
        bgMin.classList.remove("is-invalid");
        bgMax.classList.remove("is-invalid");
      });
      el.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          if (el === bgMin && bgMin.value.trim() && !bgMax.value.trim()) {
            bgMax.focus();
          } else {
            el.blur();
            runBandGapSearch(1);
          }
        } else if (e.key === "Escape") {
          el.blur();
        }
      });
    });

    if (bgStatusToggle) {
      const statusBtns = Array.from(bgStatusToggle.querySelectorAll(".seg-btn"));
      function selectStatusBtn(targetBtn, moveFocus = false) {
        const wasActive = targetBtn.classList.contains("is-active");
        statusBtns.forEach((b) => {
          const isSelected = b === targetBtn;
          b.classList.toggle("is-active", isSelected);
          b.setAttribute("aria-checked", isSelected ? "true" : "false");
          b.setAttribute("tabindex", isSelected ? "0" : "-1");
        });
        if (moveFocus) targetBtn.focus();
        if (!wasActive && bgMin.value !== "" && bgMax.value !== "") {
          runBandGapSearch(1);
        }
      }
      statusBtns.forEach((btn, idx) => {
        btn.addEventListener("click", () => selectStatusBtn(btn));
        btn.addEventListener("keydown", (e) => {
          if (e.key === "ArrowRight" || e.key === "ArrowDown") {
            e.preventDefault();
            selectStatusBtn(statusBtns[(idx + 1) % statusBtns.length], true);
          } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
            e.preventDefault();
            selectStatusBtn(statusBtns[(idx - 1 + statusBtns.length) % statusBtns.length], true);
          }
        });
      });
    }

    bgSearchBtn.addEventListener("click", () => runBandGapSearch(1));

    if (bgCard && bgCard.dataset.autorun === "1") {
      runBandGapSearch(1);
    }
  }


  /* -------------------------------------------------------------
     Hero Video Player Module (static/AtomAI.mp4)
     ------------------------------------------------------------- */
  const vmWrap = document.getElementById("heroVideoModule");
  const vmVideo = document.getElementById("heroVideo");
  if (vmWrap && vmVideo) {
    const vmOverlay = document.getElementById("heroVideoOverlay");
    const vmFallback = document.getElementById("heroVideoFallback");
    const vmHud = document.getElementById("heroVideoHud");
    const vmTime = document.getElementById("heroVideoTime");
    const vmScrub = document.getElementById("heroVideoScrub");
    const vmTooltip = document.getElementById("heroVideoTooltip");
    const vmSeek = document.getElementById("heroVideoSeek");
    const vmPlayBtn = document.getElementById("heroVideoPlayBtn");
    const vmMute = document.getElementById("heroVideoMute");
    const vmSpeed = document.getElementById("heroVideoSpeed");
    const vmFs = document.getElementById("heroVideoFs");
    const vmSource = vmVideo.querySelector("source");
    const originalSrc = (vmSource && vmSource.getAttribute("src")) || vmVideo.getAttribute("src") || "";

    let isDragging = false;
    let videoActive = false;
    let pendingSeekRatio = null;
    let lockedSeekTime = null;
    let seekLockTimer = null;
    let seekVerifyTimer = null;
    let lastDragCommitTs = 0;
    let lastCommittedRatio = null;
    let lastRequestedTarget = null;
    let lastSeekOrigin = 0;

    let blobState = "idle"; // "idle" | "loading" | "ready" | "failed"
    let blobUrl = null;
    let blobPendingTarget = null;
    let hudTimer = null;

    function fmtTime(sec) {
      if (!isFinite(sec) || sec < 0) return "00:00";
      const s = Math.floor(sec);
      const m = Math.floor(s / 60);
      const r = s % 60;
      return String(m).padStart(2, "0") + ":" + String(r).padStart(2, "0");
    }

    function getDuration() {
      const d = vmVideo.duration;
      return isFinite(d) && d > 0 ? d : 0;
    }

    function showHud(label, durationMs = 700) {
      if (!vmHud) return;
      vmHud.textContent = label;
      vmHud.classList.add("is-visible");
      if (hudTimer) clearTimeout(hudTimer);
      hudTimer = setTimeout(() => {
        vmHud.classList.remove("is-visible");
        hudTimer = null;
      }, durationMs);
    }

    function isFullscreen() {
      const fsEl = document.fullscreenElement || document.webkitFullscreenElement;
      return fsEl === vmWrap || fsEl === vmVideo;
    }

    function isVideoInView() {
      const rect = vmWrap.getBoundingClientRect();
      const vh = window.innerHeight || document.documentElement.clientHeight || 800;
      return rect.width > 0 && rect.height > 0 && rect.bottom > 60 && rect.top < vh - 40;
    }

    function isModalOrLightboxOpen() {
      if (activeModal) return true;
      if (lightboxOverlay && lightboxOverlay.classList.contains("is-open")) return true;
      if (pdfOverlay && pdfOverlay.classList.contains("is-open")) return true;
      return false;
    }

    function isSeekableTarget(t) {
      try {
        const sr = vmVideo.seekable;
        if (!sr || !sr.length) return false;
        for (let i = 0; i < sr.length; i++) {
          if (t >= sr.start(i) - 0.5 && t <= sr.end(i) + 0.5) return true;
        }
      } catch (e) {}
      return false;
    }

    function setVisualProgress(ratio, displayTime) {
      const clamped = Math.min(1, Math.max(0, ratio));
      const pct = clamped * 100;
      if (vmSeek) {
        vmSeek.value = String(Math.round(pct * 10));
        vmSeek.style.setProperty("--vm-pct", pct.toFixed(2) + "%");
      }
      if (vmTime) {
        const dur = getDuration();
        const t = typeof displayTime === "number" ? displayTime : clamped * dur;
        vmTime.textContent = fmtTime(t) + " / " + fmtTime(dur);
      }
    }

    function syncBuffered() {
      if (!vmSeek) return;
      const dur = getDuration();
      let bufEnd = 0;
      if (dur > 0 && vmVideo.buffered && vmVideo.buffered.length) {
        const cur = vmVideo.currentTime || 0;
        for (let i = 0; i < vmVideo.buffered.length; i++) {
          if (vmVideo.buffered.start(i) <= cur + 0.5 && vmVideo.buffered.end(i) > bufEnd) {
            bufEnd = vmVideo.buffered.end(i);
          }
        }
        if (bufEnd === 0) bufEnd = vmVideo.buffered.end(vmVideo.buffered.length - 1);
      }
      const bufPct = blobState === "ready" ? 100 : (dur > 0 ? Math.min(100, Math.max(0, (bufEnd / dur) * 100)) : 0);
      vmSeek.style.setProperty("--vm-buf", bufPct.toFixed(2) + "%");
    }

    function syncProgress() {
      syncBuffered();
      if (isDragging) return;
      const dur = getDuration();
      if (blobState === "loading" && blobPendingTarget !== null) {
        setVisualProgress(dur > 0 ? blobPendingTarget / dur : 0, blobPendingTarget);
        return;
      }
      if (lockedSeekTime !== null) {
        if (!vmVideo.seeking && Math.abs((vmVideo.currentTime || 0) - lockedSeekTime) < 1.0) {
          lockedSeekTime = null;
          if (seekLockTimer) { clearTimeout(seekLockTimer); seekLockTimer = null; }
        } else {
          setVisualProgress(dur > 0 ? lockedSeekTime / dur : 0, lockedSeekTime);
          return;
        }
      }
      const cur = vmVideo.currentTime || 0;
      setVisualProgress(dur > 0 ? cur / dur : 0, cur);
    }

    // Fallback when a server/proxy ignores HTTP 206 Range or the MP4 lacks faststart:
    // fetches the video once into an in-memory Blob URL so every timestamp is seekable.
    async function enableBlobFallback(targetTime) {
      blobPendingTarget = targetTime;
      if (blobState !== "idle" || !originalSrc || typeof fetch !== "function" || typeof URL === "undefined" || !URL.createObjectURL) {
        return;
      }
      blobState = "loading";
      showHud("Loading video for seeking\u2026", 15000);
      try {
        const res = await fetch(originalSrc, { credentials: "same-origin" });
        if (!res.ok) throw new Error("HTTP " + res.status);
        const blob = await res.blob();
        blobUrl = URL.createObjectURL(blob);

        const wasPlaying = !vmVideo.paused && !vmVideo.ended;
        const savedMuted = vmVideo.muted;
        const savedVol = vmVideo.volume;
        const savedRate = vmVideo.playbackRate;

        if (vmSource) vmSource.remove();
        vmVideo.src = blobUrl;
        vmVideo.muted = savedMuted;
        vmVideo.volume = savedVol;
        vmVideo.playbackRate = savedRate;

        await new Promise((resolve) => {
          const done = () => {
            vmVideo.removeEventListener("loadedmetadata", done);
            vmVideo.removeEventListener("error", done);
            resolve();
          };
          vmVideo.addEventListener("loadedmetadata", done, { once: true });
          vmVideo.addEventListener("error", done, { once: true });
          vmVideo.load();
        });

        blobState = "ready";
        const dur = getDuration();
        const jumpTo = blobPendingTarget !== null ? Math.min(dur || blobPendingTarget, Math.max(0, blobPendingTarget)) : 0;
        blobPendingTarget = null;
        if (dur > 0) {
          lockedSeekTime = jumpTo;
          vmVideo.currentTime = jumpTo;
          setVisualProgress(jumpTo / dur, jumpTo);
        }
        if (vmHud) {
          vmHud.classList.remove("is-visible");
          if (hudTimer) { clearTimeout(hudTimer); hudTimer = null; }
        }
        syncBuffered();
        if (wasPlaying) {
          const p = vmVideo.play();
          if (p && typeof p.catch === "function") p.catch(() => {});
        }
      } catch (e) {
        blobState = "failed";
        blobPendingTarget = null;
        if (vmHud) vmHud.classList.remove("is-visible");
        lockedSeekTime = null;
        syncProgress();
      }
    }

    window.addEventListener("pagehide", () => {
      if (blobUrl) {
        try { URL.revokeObjectURL(blobUrl); } catch (e) {}
        blobUrl = null;
      }
    });

    function maybeTriggerBlobFallback(target, origin) {
      if (blobState !== "idle") return;
      if (Math.abs(target - origin) < 1.5) return;
      if (Math.abs((vmVideo.currentTime || 0) - target) <= 1.5) return;
      enableBlobFallback(target);
    }

    function commitSeekTime(targetSec, force = false) {
      const dur = getDuration();
      if (dur <= 0) return;
      const target = Math.min(dur, Math.max(0, targetSec));
      const ratio = target / dur;

      if (blobState === "loading") {
        blobPendingTarget = target;
        lockedSeekTime = target;
        setVisualProgress(ratio, target);
        return;
      }

      if (!force && lastCommittedRatio !== null && Math.abs(ratio - lastCommittedRatio) < 0.0015 && lockedSeekTime !== null) {
        return;
      }

      if (target < dur - 0.15) vmWrap.classList.remove("is-ended");
      pendingSeekRatio = null;
      lastCommittedRatio = ratio;
      lastSeekOrigin = vmVideo.currentTime || 0;
      lastRequestedTarget = target;
      lockedSeekTime = target;

      if (seekLockTimer) clearTimeout(seekLockTimer);
      if (seekVerifyTimer) clearTimeout(seekVerifyTimer);

      setVisualProgress(ratio, target);

      // If the browser explicitly reports this position is outside seekable ranges,
      // wait briefly after assigning currentTime in case it fires a 206 fetch, then fall back.
      const seekableNow = isSeekableTarget(target);

      try {
        vmVideo.currentTime = target;
      } catch (e) {
        pendingSeekRatio = ratio;
        return;
      }

      // Chrome silently ignores currentTime when a server doesn't support Range requests
      // (vmVideo.seeking stays false and no "seeked" event fires). Catch that quickly.
      seekVerifyTimer = setTimeout(() => {
        seekVerifyTimer = null;
        if (isDragging || blobState !== "idle") return;
        if (!vmVideo.seeking && Math.abs((vmVideo.currentTime || 0) - target) > 1.5) {
          maybeTriggerBlobFallback(target, lastSeekOrigin);
        }
      }, seekableNow ? 450 : 220);

      seekLockTimer = setTimeout(() => {
        seekLockTimer = null;
        if (blobState === "loading") return;
        if (!vmVideo.seeking && !isSeekableTarget(target)) {
          maybeTriggerBlobFallback(target, lastSeekOrigin);
        }
        lockedSeekTime = null;
        syncProgress();
      }, 2200);
    }

    function commitSeekRatio(ratio, force = false) {
      const clamped = Math.min(1, Math.max(0, ratio));
      const dur = getDuration();
      if (dur <= 0) {
        pendingSeekRatio = clamped;
        lastCommittedRatio = clamped;
        setVisualProgress(clamped, 0);
        if (vmVideo.readyState === 0) {
          try { vmVideo.load(); } catch (e) {}
        }
        return;
      }
      commitSeekTime(clamped * dur, force);
    }

    function seekByDelta(deltaSec) {
      const dur = getDuration();
      if (dur <= 0) {
        if (vmVideo.readyState === 0) {
          try { vmVideo.load(); } catch (e) {}
        }
        return;
      }
      const base = lockedSeekTime !== null ? lockedSeekTime : (vmVideo.currentTime || 0);
      const next = Math.min(dur, Math.max(0, base + deltaSec));
      commitSeekTime(next, true);
      const sign = deltaSec > 0 ? "+" : "\u2212";
      showHud(`${sign}${Math.abs(deltaSec)}s  (${fmtTime(next)})`);
    }

    function ratioFromPointer(e) {
      const el = vmSeek || vmScrub;
      if (!el) return 0;
      const rect = el.getBoundingClientRect();
      if (!rect.width) return 0;
      return Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    }

    function updateTooltip(ratio) {
      if (!vmTooltip) return;
      const clamped = Math.min(1, Math.max(0, ratio));
      vmTooltip.textContent = fmtTime(clamped * getDuration());
      vmTooltip.style.left = (clamped * 100).toFixed(2) + "%";
    }

    function syncPlayState() {
      const playing = !vmVideo.paused && !vmVideo.ended;
      vmWrap.classList.toggle("is-playing", playing);
      if (vmPlayBtn) vmPlayBtn.setAttribute("aria-label", playing ? "Pause video" : "Play video");
      if (vmOverlay) vmOverlay.setAttribute("aria-label", playing ? "Pause AtomAI video" : "Play AtomAI video");
    }

    function activateVideo() {
      videoActive = true;
      try { vmWrap.focus({ preventScroll: true }); } catch (e) {}
    }

    function togglePlay() {
      if (vmFallback && !vmFallback.hidden) return;
      activateVideo();
      if (vmVideo.paused || vmVideo.ended) {
        vmWrap.classList.remove("is-ended");
        if (vmVideo.ended) vmVideo.currentTime = 0;
        const p = vmVideo.play();
        if (p && typeof p.catch === "function") p.catch(() => {});
      } else {
        vmVideo.pause();
      }
    }

    function toggleMute() {
      activateVideo();
      vmVideo.muted = !vmVideo.muted;
      showHud(vmVideo.muted ? "Muted" : "Unmuted");
    }

    function toggleFullscreen() {
      activateVideo();
      const fsEl = document.fullscreenElement || document.webkitFullscreenElement;
      if (fsEl) {
        (document.exitFullscreen || document.webkitExitFullscreen || function () {}).call(document);
      } else {
        const target = vmWrap.requestFullscreen ? vmWrap : vmVideo;
        if (target.requestFullscreen) target.requestFullscreen().catch(() => {});
        else if (target.webkitRequestFullscreen) target.webkitRequestFullscreen();
      }
    }

    function showFallback() {
      if (blobState === "loading") return;
      vmWrap.classList.remove("is-ended");
      if (vmFallback) vmFallback.hidden = false;
      if (vmOverlay) vmOverlay.hidden = true;
      if (vmPlayBtn) vmPlayBtn.disabled = true;
    }

    function syncVideoAspect() {
      if (vmVideo.videoWidth > 0 && vmVideo.videoHeight > 0) {
        vmWrap.style.setProperty("--vm-ar", (vmVideo.videoWidth / vmVideo.videoHeight).toFixed(6));
      }
    }

    function onMetadataReady() {
      if (vmFallback) vmFallback.hidden = true;
      if (vmOverlay) vmOverlay.hidden = false;
      if (vmPlayBtn) vmPlayBtn.disabled = false;
      syncVideoAspect();
      if (pendingSeekRatio !== null && getDuration() > 0) {
        const r = pendingSeekRatio;
        pendingSeekRatio = null;
        commitSeekRatio(r, true);
      } else {
        syncProgress();
      }
      syncPlayState();
    }

    if (vmVideo.readyState >= 1) {
      onMetadataReady();
    } else {
      syncProgress();
      syncPlayState();
    }

    vmVideo.addEventListener("loadedmetadata", onMetadataReady);
    vmVideo.addEventListener("durationchange", onMetadataReady);
    vmVideo.addEventListener("loadeddata", syncProgress);
    vmVideo.addEventListener("canplay", syncProgress);
    vmVideo.addEventListener("progress", syncBuffered);

    vmVideo.addEventListener("error", showFallback);
    if (vmSource) vmSource.addEventListener("error", showFallback);

    vmVideo.addEventListener("timeupdate", syncProgress);
    vmVideo.addEventListener("seeked", () => {
      if (seekVerifyTimer) { clearTimeout(seekVerifyTimer); seekVerifyTimer = null; }
      if (seekLockTimer) { clearTimeout(seekLockTimer); seekLockTimer = null; }
      const target = lastRequestedTarget;
      const origin = lastSeekOrigin;
      if (!isDragging && target !== null && blobState === "idle" && Math.abs((vmVideo.currentTime || 0) - target) > 1.5 && Math.abs(target - origin) >= 1.5) {
        maybeTriggerBlobFallback(target, origin);
        return;
      }
      lockedSeekTime = null;
      lastRequestedTarget = null;
      syncProgress();
    });
    vmVideo.addEventListener("play", () => {
      vmWrap.classList.remove("is-ended");
      if (vmOverlay) vmOverlay.classList.remove("is-pressing");
      syncPlayState();
    });
    vmVideo.addEventListener("playing", () => {
      vmWrap.classList.remove("is-ended");
    });
    vmVideo.addEventListener("seeking", () => {
      const dur = getDuration();
      if (dur <= 0 || (vmVideo.currentTime || 0) < dur - 0.15) {
        vmWrap.classList.remove("is-ended");
      }
    });
    vmVideo.addEventListener("pause", syncPlayState);
    vmVideo.addEventListener("ended", () => {
      lockedSeekTime = null;
      lastRequestedTarget = null;
      vmWrap.classList.add("is-ended");
      syncProgress();
      syncPlayState();
    });
    vmVideo.addEventListener("volumechange", () => {
      const muted = vmVideo.muted || vmVideo.volume === 0;
      vmWrap.classList.toggle("is-muted", muted);
      if (vmMute) vmMute.setAttribute("aria-label", muted ? "Unmute video" : "Mute video");
    });

    function syncFullscreenState() {
      const active = isFullscreen();
      vmWrap.classList.toggle("is-fullscreen", active);
      if (vmOverlay) vmOverlay.classList.remove("is-pressing");
      if (vmFs) vmFs.setAttribute("aria-label", active ? "Exit fullscreen" : "Fullscreen");
    }
    document.addEventListener("fullscreenchange", syncFullscreenState);
    document.addEventListener("webkitfullscreenchange", syncFullscreenState);

    if (vmPlayBtn) vmPlayBtn.addEventListener("click", togglePlay);
    if (vmOverlay) {
      let pressStartX = 0;
      let pressStartY = 0;
      const clearOverlayPress = () => vmOverlay.classList.remove("is-pressing");

      vmOverlay.addEventListener("pointerdown", (e) => {
        if (vmFallback && !vmFallback.hidden) return;
        if (e.pointerType === "touch" || e.pointerType === "pen") {
          vmWrap.classList.add("is-touch-input");
        } else if (e.pointerType === "mouse") {
          vmWrap.classList.remove("is-touch-input");
        }
        if (e.button === undefined || e.button === 0) {
          pressStartX = e.clientX || 0;
          pressStartY = e.clientY || 0;
          vmOverlay.classList.add("is-pressing");
        }
      });
      vmOverlay.addEventListener("pointermove", (e) => {
        if (!vmOverlay.classList.contains("is-pressing")) return;
        if (Math.hypot((e.clientX || 0) - pressStartX, (e.clientY || 0) - pressStartY) > 8) {
          clearOverlayPress();
        }
      });
      vmOverlay.addEventListener("pointerup", clearOverlayPress);
      vmOverlay.addEventListener("pointercancel", clearOverlayPress);
      vmOverlay.addEventListener("pointerleave", clearOverlayPress);
      vmOverlay.addEventListener("click", () => {
        clearOverlayPress();
        togglePlay();
        vmOverlay.blur();
      });
    }
    if (vmMute) vmMute.addEventListener("click", toggleMute);
    if (vmSpeed) {
      vmSpeed.addEventListener("change", () => {
        const rate = parseFloat(vmSpeed.value);
        if (isFinite(rate) && rate > 0) vmVideo.playbackRate = rate;
        activateVideo();
      });
    }
    if (vmFs) vmFs.addEventListener("click", toggleFullscreen);

    // Track whether the user is interacting with the video vs elsewhere on the page
    vmWrap.addEventListener("pointerdown", (e) => {
      videoActive = true;
      if (e.pointerType === "touch" || e.pointerType === "pen") {
        vmWrap.classList.add("is-touch-input");
      } else if (e.pointerType === "mouse") {
        vmWrap.classList.remove("is-touch-input");
      }
    });
    document.addEventListener("pointerdown", (e) => {
      if (!vmWrap.contains(e.target)) videoActive = false;
      if (vmOverlay && !vmOverlay.contains(e.target)) vmOverlay.classList.remove("is-pressing");
    });

    // Unified click/drag scrubbing on the entire .video-module__scrub hit area
    if (vmScrub && vmSeek) {
      let didMoveDuringDrag = false;

      const finishDrag = (e) => {
        if (!isDragging) return;
        isDragging = false;
        vmScrub.classList.remove("is-dragging");
        if (didMoveDuringDrag) {
          const ratio = e && typeof e.clientX === "number" ? ratioFromPointer(e) : parseFloat(vmSeek.value) / 1000;
          commitSeekRatio(ratio, true);
        }
        window.removeEventListener("pointermove", onDragMove);
        window.removeEventListener("pointerup", finishDrag);
        window.removeEventListener("pointercancel", finishDrag);
      };

      const onDragMove = (e) => {
        if (!isDragging) return;
        didMoveDuringDrag = true;
        const ratio = ratioFromPointer(e);
        setVisualProgress(ratio);
        updateTooltip(ratio);
        const now = performance.now();
        if (now - lastDragCommitTs >= 140) {
          lastDragCommitTs = now;
          commitSeekRatio(ratio, true);
        }
      };

      vmScrub.addEventListener("pointerdown", (e) => {
        if (e.button !== undefined && e.button !== 0) return;
        if (vmFallback && !vmFallback.hidden) return;
        e.preventDefault();
        activateVideo();
        isDragging = true;
        didMoveDuringDrag = false;
        vmScrub.classList.add("is-dragging", "is-hovering");
        const ratio = ratioFromPointer(e);
        setVisualProgress(ratio);
        updateTooltip(ratio);
        lastDragCommitTs = performance.now();
        commitSeekRatio(ratio, true);
        if (vmScrub.setPointerCapture && e.pointerId !== undefined) {
          try { vmScrub.setPointerCapture(e.pointerId); } catch (err) {}
        }
        window.addEventListener("pointermove", onDragMove);
        window.addEventListener("pointerup", finishDrag);
        window.addEventListener("pointercancel", finishDrag);
      });

      vmScrub.addEventListener("pointermove", (e) => {
        if (isDragging) return;
        updateTooltip(ratioFromPointer(e));
        vmScrub.classList.add("is-hovering");
      });

      vmScrub.addEventListener("pointerleave", () => {
        if (!isDragging) vmScrub.classList.remove("is-hovering");
      });

      // Sync if vmSeek is changed programmatically or via assistive tech
      vmSeek.addEventListener("input", () => {
        if (isDragging) return;
        const ratio = parseFloat(vmSeek.value) / 1000;
        setVisualProgress(ratio);
        commitSeekRatio(ratio, true);
      });
    }

    // Keyboard controls for the hero video
    document.addEventListener("keydown", (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (vmFallback && !vmFallback.hidden) return;
      if (isModalOrLightboxOpen()) return;

      const target = e.target;
      const tag = target && target.tagName ? target.tagName.toUpperCase() : "";
      if ((tag === "INPUT" && target !== vmSeek) || tag === "TEXTAREA" || tag === "SELECT" || (target && target.isContentEditable)) {
        return;
      }

      const playing = !vmVideo.paused && !vmVideo.ended;
      const fs = isFullscreen();
      const focused = target && vmWrap.contains(target);
      const engaged = playing || fs || focused || (videoActive && isVideoInView());
      const inView = isVideoInView();

      const key = e.key;
      const lower = key.length === 1 ? key.toLowerCase() : key;

      if (key === "ArrowRight" || key === "ArrowLeft") {
        if (target && target.closest && target.closest('[role="radiogroup"], [role="tablist"], [role="menu"]')) return;
        if (!engaged && !inView) return;
        e.preventDefault();
        const step = e.shiftKey ? 10 : 5;
        seekByDelta(key === "ArrowRight" ? step : -step);
        return;
      }

      if (!engaged) return;

      if (lower === "l" || lower === "j") {
        e.preventDefault();
        seekByDelta(lower === "l" ? 10 : -10);
      } else if (lower === "k") {
        e.preventDefault();
        togglePlay();
      } else if (key === " ") {
        if (tag === "BUTTON") return;
        e.preventDefault();
        togglePlay();
      } else if (lower === "m") {
        e.preventDefault();
        toggleMute();
      } else if (lower === "f") {
        e.preventDefault();
        toggleFullscreen();
      } else if ((key === "Home" || key === "End") && (focused || fs)) {
        e.preventDefault();
        commitSeekRatio(key === "Home" ? 0 : 1, true);
        showHud(key === "Home" ? "00:00" : fmtTime(getDuration()));
      } else if (key >= "0" && key <= "9") {
        e.preventDefault();
        const pct = parseInt(key, 10) * 10;
        commitSeekRatio(pct / 100, true);
        showHud(`${pct}%`);
      }
    });
  }
})();
