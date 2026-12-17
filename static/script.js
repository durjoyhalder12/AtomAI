/* AtomAI v56 — Editorial UI + Server-Side Paginated & Sorted Search */
(function () {
  "use strict";

  /* -------------------------------------------------------------
     1. Theme switch (light / dark)
     ------------------------------------------------------------- */
  const root = document.documentElement;
  const themeBtn = document.getElementById("themeToggle");
  function applyTheme(theme) {
    root.setAttribute("data-theme", theme);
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
     2. Mobile navigation drawer & scrollspy
     ------------------------------------------------------------- */
  const navToggle = document.getElementById("navToggle");
  const navLinksEl = document.getElementById("navLinks");
  function setNav(open) {
    if (!navToggle || !navLinksEl) return;
    navLinksEl.classList.toggle("is-open", open);
    navToggle.setAttribute("aria-expanded", open ? "true" : "false");
  }
  if (navToggle && navLinksEl) {
    navToggle.addEventListener("click", () => setNav(!navLinksEl.classList.contains("is-open")));
    navLinksEl.querySelectorAll("a[data-nav]").forEach((a) => {
      a.addEventListener("click", () => {
        const key = a.dataset.nav;
        navLinksEl.querySelectorAll("a[data-nav]").forEach((l) => l.classList.toggle("active", l.dataset.nav === key));
        setNav(false);
      });
    });
    window.addEventListener("resize", () => { if (window.innerWidth > 920) setNav(false); });
  }

  const navLinks = Array.from(document.querySelectorAll(".topbar__nav a[data-nav]"));
  const sections = Array.from(document.querySelectorAll("[data-section]"));
  if (navLinks.length && sections.length && "IntersectionObserver" in window) {
    const spy = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          const key = entry.target.dataset.section;
          if (!navLinks.some((l) => l.dataset.nav === key)) return;
          navLinks.forEach((l) => l.classList.toggle("active", l.dataset.nav === key));
        });
      },
      { rootMargin: "-35% 0px -55% 0px", threshold: 0 }
    );
    sections.forEach((sec) => spy.observe(sec));
  }

  /* -------------------------------------------------------------
     3. Unified modal controller (Material, Families, Team)
     ------------------------------------------------------------- */
  let activeModal = null;
  let lastTrigger = null;

  function openModal(overlay, trigger) {
    if (!overlay) return;
    if (activeModal && activeModal !== overlay) closeModal(activeModal);
    activeModal = overlay;
    lastTrigger = trigger || document.activeElement;
    overlay.classList.add("is-open");
    overlay.setAttribute("aria-hidden", "false");
    document.body.style.overflow = "hidden";
    const closeBtn = overlay.querySelector("[data-close-modal]");
    closeBtn && closeBtn.focus();
  }

  function closeModal(overlay) {
    const target = overlay || activeModal;
    if (!target) return;
    target.classList.remove("is-open");
    target.setAttribute("aria-hidden", "true");
    if (target === activeModal) activeModal = null;
    document.body.style.overflow = "";
    if (lastTrigger && typeof lastTrigger.focus === "function") {
      lastTrigger.focus();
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

  const teamBtn = document.getElementById("teamModalBtn");
  const teamOverlay = document.getElementById("teamModalOverlay");
  if (teamBtn && teamOverlay) {
    teamBtn.addEventListener("click", () => openModal(teamOverlay, teamBtn));
  }

  document.querySelectorAll("[data-open-modal]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const target = document.getElementById(btn.dataset.openModal);
      if (target) openModal(target, btn);
    });
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      if (activeModal) closeModal(activeModal);
      setNav(false);
    }
  });

  /* -------------------------------------------------------------
     4. Chemical notation & formatting helpers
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
     5. Shared Material Detail Renderer (Formula cards + Modal)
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
     6. Formula search — JSON POST /api/formula-search
     ------------------------------------------------------------- */
  const form = document.getElementById("searchForm");
  const resultsWrapper = document.getElementById("resultsWrapper");
  const searchBtn = document.getElementById("searchBtn");

  if (form && resultsWrapper) {
    form.querySelectorAll("input").forEach((i) =>
      i.addEventListener("input", () => i.classList.remove("is-invalid"))
    );

    form.addEventListener("submit", async (e) => {
      e.preventDefault();

      const requiredInputs = Array.from(form.querySelectorAll("input[required]"));
      const empty = requiredInputs.filter((i) => !i.value.trim());
      requiredInputs.forEach((i) => i.classList.toggle("is-invalid", !i.value.trim()));
      if (empty.length) {
        resultsWrapper.innerHTML =
          '<div class="notice notice--error"><strong>Missing elements</strong><p>Please provide all four site elements (A, A\u2032, B, B\u2032).</p></div>';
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

      try {
        const res = await fetch("/api/formula-search", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        const data = await res.json();

        if (data.submitted) {
          ["A", "Ap", "B", "Bp"].forEach((id) => {
            const el = form.querySelector("#" + id);
            if (el && data.submitted[id] != null) el.value = data.submitted[id];
          });
        }

        if (!data.materials || !data.materials.length) {
          resultsWrapper.innerHTML = `<div class="notice notice--error"><strong>No match found</strong><p>${escapeHtml(data.message || "No Double Perovskite Oxide found.")}</p></div>`;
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
      } catch (err) {
        form.submit();
      } finally {
        searchBtn.disabled = false;
        searchBtn.textContent = originalLabel;
      }
    });
  }

  /* -------------------------------------------------------------
     7. Server-side paginated & sorted Property Search
        POST /api/band-gap-search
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
      materials: [],
      abortController: null,
    };

    function selectedApplication() {
      const r = document.querySelector('#applicationChoice input[name="application"]:checked');
      return r ? r.value : null;
    }

    function activeStatuses() {
      if (!bgStatusToggle) return [];
      return Array.from(bgStatusToggle.querySelectorAll(".segmented__btn.is-active")).map((b) => b.dataset.status);
    }

    function renderServerTable() {
      if (!queryState.materials.length) {
        bgResultsWrapper.innerHTML =
          '<div class="notice notice--empty"><strong>No matches</strong><p>No Double Perovskite materials were found in that range. Try different search criteria.</p></div>';
        return;
      }

      const theadCells = TABLE_COLUMNS.map((c) => {
        const isSorted = queryState.sortKey === c.key;
        const arrow = isSorted ? (queryState.sortDir === "asc" ? "\u25b2" : "\u25bc") : "\u25b2";
        return `<th data-key="${c.key}" class="${isSorted ? "is-sorted" : ""}">${c.label}<span class="sort-arrow">${arrow}</span></th>`;
      }).join("");

      const appNote = queryState.application ? `<span>Application: <strong>${escapeHtml(queryState.application)}</strong></span>` : "";

      bgResultsWrapper.innerHTML = `
        <div class="table-toolbar">
          <span><strong>${queryState.totalMatches.toLocaleString()}</strong> material${queryState.totalMatches === 1 ? "" : "s"} found</span>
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
      bgMin.classList.toggle("is-invalid", Number.isNaN(min));
      bgMax.classList.toggle("is-invalid", Number.isNaN(max));
      if (Number.isNaN(min) || Number.isNaN(max)) {
        bgResultsWrapper.innerHTML =
          '<div class="notice notice--error"><strong>Missing values</strong><p>Please provide both a minimum and maximum band gap.</p></div>';
        return;
      }

      if (queryState.abortController) queryState.abortController.abort();
      queryState.abortController = new AbortController();

      const originalLabel = bgSearchBtn.textContent;
      bgSearchBtn.disabled = true;
      bgSearchBtn.textContent = "Searching\u2026";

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
        if (data.error) {
          bgResultsWrapper.innerHTML = `<div class="notice notice--error"><strong>Search failed</strong><p>${escapeHtml(data.error)}</p></div>`;
          return;
        }
        queryState.materials = data.materials || [];
        queryState.totalMatches = data.total_matches || 0;
        queryState.totalPages = data.total_pages || 1;
        queryState.page = data.page || 1;
        queryState.hasMore = Boolean(data.has_more);
        queryState.application = data.application || null;
        queryState.sortKey = data.sortKey || queryState.sortKey;
        queryState.sortDir = data.sortDir || queryState.sortDir;
        renderServerTable();
      } catch (err) {
        if (err && err.name === "AbortError") return;
        bgResultsWrapper.innerHTML =
          '<div class="notice notice--error"><strong>Network error</strong><p>Please try again.</p></div>';
      } finally {
        bgSearchBtn.disabled = false;
        bgSearchBtn.textContent = originalLabel;
      }
    }

    [bgMin, bgMax].forEach((el) => {
      el.addEventListener("input", () => el.classList.remove("is-invalid"));
      el.addEventListener("keydown", (e) => { if (e.key === "Enter") runBandGapSearch(1); });
    });

    if (bgStatusToggle) {
      bgStatusToggle.querySelectorAll(".segmented__btn").forEach((btn) => {
        btn.addEventListener("click", () => {
          const on = btn.classList.toggle("is-active");
          btn.setAttribute("aria-pressed", on ? "true" : "false");
          if (bgMin.value !== "" && bgMax.value !== "") runBandGapSearch(1);
        });
      });
    }

    bgSearchBtn.addEventListener("click", () => runBandGapSearch(1));
  }
})();
