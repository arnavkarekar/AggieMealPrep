import { ICONS, iconSvg, brandMarkSvg, brandLockupHtml } from "./assets/icons.js";
import {
  FOOD_CATALOG,
  INITIAL_LOG_DAYS,
  WEIGHT_SERIES,
  renderGaugeMarkup,
  renderMacroBarsMarkup,
  mountWeightChart,
  renderGoalBarMarkup,
  renderTimelineRailMarkup,
  renderFoodSheetMarkup,
  computeStrategyPlan,
  renderStrategyMarkup,
  renderTabBarMarkup,
  escapeHtml,
} from "./components/primitives.js";

const shellState = {
  theme: "light",
  mode: "lab", // "lab" | "flow"
};

let toastTimer = null;
function showToast(msg) {
  const el = document.getElementById("toast");
  if (!el) return;
  el.textContent = msg;
  el.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("show"), 2000);
}

function copyText(text, label) {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(
      () => showToast(`Copied ${label}`),
      () => showToast(label)
    );
  } else {
    showToast(label);
  }
}

function syncThemeUi() {
  document.documentElement.setAttribute("data-shell-theme", shellState.theme);
  document.querySelectorAll(".amp").forEach((el) => {
    el.setAttribute("data-theme", shellState.theme);
  });
  const isDark = shellState.theme === "dark";
  document.getElementById("globalThemeLabel").textContent = isDark ? "Theme: Dark" : "Theme: Light";
  document.getElementById("topThemeToggle").textContent = isDark ? "Switch to Light" : "Switch to Dark";
}

function toggleTheme(forcedTheme) {
  shellState.theme = forcedTheme || (shellState.theme === "light" ? "dark" : "light");
  syncThemeUi();
}

// =========================================================================
// 1. ASSET LAB RENDERER
// =========================================================================
function buildLabView() {
  const root = document.getElementById("labView");
  root.innerHTML = `
    <section id="sec-tokens" class="section-block">
      <div class="section-header">
        <div><span class="num">01.A</span><h3>Color &amp; Macro Tokens</h3></div>
        <span class="desc">Sheet &amp; Biro light / neutral near-black dark, TAMU maroon brand, validated macro palette</span>
      </div>
      <div class="specimen" id="spec-tokens"></div>
    </section>

    <section id="sec-brand" class="section-block">
      <div class="section-header">
        <div><span class="num">01.B</span><h3>Brand Lockup &amp; Iconography</h3></div>
        <span class="desc">Scalable SVG app mark, TAMU badge, and 20px vector icon set</span>
      </div>
      <div class="specimen" id="spec-brand"></div>
    </section>

    <section id="sec-buttons" class="section-block">
      <div class="section-header">
        <div><span class="num">02.A</span><h3>Buttons &amp; Tactile Actions</h3></div>
        <span class="desc">Spring lift on hover, 0.97 press compression, loading &amp; disabled states</span>
      </div>
      <div class="specimen" id="spec-buttons"></div>
    </section>

    <section id="sec-inputs" class="section-block">
      <div class="section-header">
        <div><span class="num">02.B</span><h3>Inputs, Search &amp; Selection Controls</h3></div>
        <span class="desc">Text validation, plain search field, filter chips, segmented control, switch</span>
      </div>
      <div class="specimen" id="spec-inputs"></div>
    </section>

    <section id="sec-gauge" class="section-block">
      <div class="section-header">
        <div><span class="num">03.A</span><h3>Calorie Gauge &amp; Macro Breakdown</h3></div>
        <span class="desc">270-degree SVG arc with animated stroke-dashoffset and over-budget alert</span>
      </div>
      <div class="specimen" id="spec-gauge"></div>
    </section>

    <section id="sec-charts" class="section-block">
      <div class="section-header">
        <div><span class="num">03.B</span><h3>Weight Trend Sparkline &amp; Goal Bar</h3></div>
        <span class="desc">Interactive weigh-in scrubbers, range toggles, and milestone progress</span>
      </div>
      <div class="specimen" id="spec-charts"></div>
    </section>

    <section id="sec-rail" class="section-block">
      <div class="section-header">
        <div><span class="num">04.A</span><h3>Timeline Food Log Rail</h3></div>
        <span class="desc">Date-anchored meal cards with macro borders, live filtering, and entry removal</span>
      </div>
      <div class="specimen" id="spec-rail"></div>
    </section>

    <section id="sec-sheet" class="section-block">
      <div class="section-header">
        <div><span class="num">04.B</span><h3>Food Search &amp; Serving Bottom Sheet</h3></div>
        <span class="desc">Source filtering, serving stepper, unit conversion, and live remaining kcal math</span>
      </div>
      <div class="specimen" id="spec-sheet"></div>
    </section>

    <section id="sec-strategy" class="section-block">
      <div class="section-header">
        <div><span class="num">04.C</span><h3>Adaptive Strategy Equation &amp; Weekly Bars</h3></div>
        <span class="desc">Live calorie target derivation and stacked weekly P/F column chart</span>
      </div>
      <div class="specimen" id="spec-strategy"></div>
    </section>

    <section id="sec-settings" class="section-block">
      <div class="section-header">
        <div><span class="num">04.D</span><h3>Settings List &amp; Account Actions</h3></div>
        <span class="desc">Icon-badged grouped rows, unit conversion, theme cycling, destructive guard</span>
      </div>
      <div class="specimen" id="spec-settings"></div>
    </section>

    <section id="sec-nav" class="section-block">
      <div class="section-header">
        <div><span class="num">05</span><h3>Navigation Bar, Auth &amp; Onboarding</h3></div>
        <span class="desc">5-slot tab bar with center action FAB, NetID login card, and goal radio cards</span>
      </div>
      <div class="specimen" id="spec-tabs"></div>
      <div class="specimen" id="spec-auth"></div>
    </section>
  `;

  mountTokensSpecimen();
  mountBrandSpecimen();
  mountButtonsSpecimen();
  mountInputsSpecimen();
  mountGaugeSpecimen();
  mountChartsSpecimen();
  mountRailSpecimen();
  mountFoodSheetSpecimen();
  mountStrategySpecimen();
  mountSettingsSpecimen();
  mountTabsSpecimen();
  mountAuthOnboardingSpecimen();
  syncThemeUi();
}

// Specimen 01.A: Tokens
function mountTokensSpecimen() {
  const host = document.getElementById("spec-tokens");
  const tokenGroups = {
    Brand: [
      { name: "Brand", var: "--brand", light: "#500000", dark: "#A3243A" },
      { name: "Brand Text", var: "--brand-text", light: "#500000", dark: "#F08A98" },
      { name: "Brand Soft", var: "--brand-soft", light: "rgba(80,0,0,0.08)", dark: "rgba(240,138,152,0.11)" },
    ],
    Surfaces: [
      { name: "Canvas BG", var: "--bg", light: "#F4F4F4", dark: "#0E0E0E" },
      { name: "Card Surface", var: "--surface", light: "#FFFFFF", dark: "#1A1A1A" },
      { name: "Raised", var: "--raised", light: "#F8F8F8", dark: "#222222" },
      { name: "Sunken", var: "--sunken", light: "#EDEDED", dark: "#141414" },
      { name: "Track", var: "--track", light: "#E7E7E7", dark: "#2D2D2D" },
      { name: "Primary Ink", var: "--ink", light: "#111111", dark: "#F2F2F2" },
      { name: "Muted Ink", var: "--muted", light: "#666666", dark: "#9A9A9A" },
    ],
    Macros: [
      { name: "Calories (k)", var: "--k", light: "#2E6BE6", dark: "#5B9CF5" },
      { name: "Protein (p)", var: "--p", light: "#CC2E7A", dark: "#EB6AA0" },
      { name: "Carbs (c)", var: "--c", light: "#008562", dark: "#2FAE78" },
      { name: "Fat (f)", var: "--f", light: "#B37A00", dark: "#C4921C" },
      { name: "Expenditure", var: "--exp", light: "#D0521C", dark: "#F08A4B" },
    ],
    Status: [
      { name: "Good", var: "--good", light: "#1F8A4C", dark: "#4CC38A" },
      { name: "Warn", var: "--warn", light: "#9A6500", dark: "#E0B341" },
      { name: "Over / Bad", var: "--bad", light: "#C0352B", dark: "#FF7A70" },
    ],
  };

  let activeGroup = "Macros";
  let lastCopied = "Click any swatch to copy its CSS variable and hex value.";

  host.innerHTML = `
    <div class="specimen-stage"><div class="amp" id="tok-amp"></div></div>
    <div class="specimen-meta">
      <div>
        <h4>Token Swatches</h4>
        <p class="lead">Inspects live CSS custom properties under the current theme. Click any swatch to copy its token.</p>
      </div>
      <div class="ctrl-group">
        <span class="ctrl-label">Group</span>
        <div class="ctrl-row" id="tok-groups"></div>
      </div>
      <div class="ctrl-group">
        <span class="ctrl-label">Theme Parity</span>
        <div class="ctrl-row">
          <button type="button" class="ctrl-btn" id="tok-light">Light (Sheet &amp; Biro)</button>
          <button type="button" class="ctrl-btn" id="tok-dark">Dark (Near-Black)</button>
        </div>
      </div>
      <div class="telemetry" id="tok-log">${lastCopied}</div>
    </div>
  `;

  function draw() {
    const amp = document.getElementById("tok-amp");
    const items = tokenGroups[activeGroup];
    amp.innerHTML = `
      <div class="swatch-grid">
        ${items
          .map((t) => {
            const val = shellState.theme === "dark" ? t.dark : t.light;
            return `
              <button type="button" class="swatch" data-var="${t.var}" data-val="${val}">
                <div class="swatch-chip" style="background:var(${t.var})"></div>
                <div>
                  <b>${t.name}</b>
                  <code>${t.var} · ${val}</code>
                </div>
              </button>
            `;
          })
          .join("")}
      </div>
    `;
    amp.querySelectorAll(".swatch").forEach((sw) => {
      sw.addEventListener("click", () => {
        const text = `var(${sw.dataset.var}) /* ${sw.dataset.val} */`;
        lastCopied = `copied: ${text}`;
        document.getElementById("tok-log").textContent = lastCopied;
        copyText(text, sw.dataset.var);
      });
    });

    const grpRow = document.getElementById("tok-groups");
    grpRow.innerHTML = Object.keys(tokenGroups)
      .map((g) => `<button type="button" class="ctrl-btn ${g === activeGroup ? "on" : ""}" data-g="${g}">${g}</button>`)
      .join("");
    grpRow.querySelectorAll("button").forEach((b) => {
      b.addEventListener("click", () => {
        activeGroup = b.dataset.g;
        draw();
      });
    });

    document.getElementById("tok-light").classList.toggle("on", shellState.theme === "light");
    document.getElementById("tok-dark").classList.toggle("on", shellState.theme === "dark");
    syncThemeUi();
  }

  document.getElementById("tok-light").addEventListener("click", () => {
    toggleTheme("light");
    draw();
  });
  document.getElementById("tok-dark").addEventListener("click", () => {
    toggleTheme("dark");
    draw();
  });

  draw();
}

// Specimen 01.B: Brand & Icons
function mountBrandSpecimen() {
  const host = document.getElementById("spec-brand");
  let strokeWidth = 1.8;
  let selectedIcon = "dashboard";

  host.innerHTML = `
    <div class="specimen-stage"><div class="amp" id="brand-amp"></div></div>
    <div class="specimen-meta">
      <div>
        <h4>Brand Lockup &amp; Vector Icons</h4>
        <p class="lead">Rounded squircle calorie-ring mark paired with 24px viewBox icons. Click any icon to copy its SVG markup.</p>
      </div>
      <div class="ctrl-group">
        <span class="ctrl-label">Stroke Weight</span>
        <div class="ctrl-row">
          <button type="button" class="ctrl-btn on" data-sw="1.8">1.8px Default</button>
          <button type="button" class="ctrl-btn" data-sw="2.2">2.2px Active Tab</button>
        </div>
      </div>
      <div class="telemetry" id="brand-log">icon: dashboard · click an icon tile to copy SVG</div>
    </div>
  `;

  function draw() {
    const amp = document.getElementById("brand-amp");
    amp.innerHTML = `
      <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:14px;padding-bottom:16px;margin-bottom:16px;border-bottom:1px solid var(--line);">
        ${brandLockupHtml()}
        <div style="display:flex;align-items:center;gap:10px;">
          ${brandMarkSvg(20)}
          ${brandMarkSvg(28)}
          ${brandMarkSvg(38)}
        </div>
      </div>
      <div class="icon-grid">
        ${Object.entries(ICONS)
          .map(
            ([key, item]) => `
            <button type="button" class="icon-tile ${selectedIcon === key ? "sel" : ""}" data-icon="${key}">
              <svg class="i" style="stroke-width:${strokeWidth}" viewBox="0 0 24 24">${item.paths}</svg>
              <span>${item.label}</span>
            </button>
          `
          )
          .join("")}
      </div>
    `;

    amp.querySelectorAll(".icon-tile").forEach((tile) => {
      tile.addEventListener("click", () => {
        selectedIcon = tile.dataset.icon;
        const item = ICONS[selectedIcon];
        const svgStr = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${strokeWidth}" stroke-linecap="round" stroke-linejoin="round">${item.paths}</svg>`;
        document.getElementById("brand-log").textContent = `selected: ${selectedIcon} (${item.label})\n${svgStr}`;
        copyText(svgStr, `${item.label} SVG`);
        draw();
      });
    });
  }

  host.querySelectorAll("[data-sw]").forEach((btn) => {
    btn.addEventListener("click", () => {
      strokeWidth = parseFloat(btn.dataset.sw);
      host.querySelectorAll("[data-sw]").forEach((b) => b.classList.toggle("on", b === btn));
      draw();
    });
  });

  draw();
}

// Specimen 02.A: Buttons
function mountButtonsSpecimen() {
  const host = document.getElementById("spec-buttons");
  let btnState = "default"; // default | loading | disabled
  let clicks = 0;

  host.innerHTML = `
    <div class="specimen-stage"><div class="amp" id="btn-amp"></div></div>
    <div class="specimen-meta">
      <div>
        <h4>Button Variants</h4>
        <p class="lead">Pill primary/secondary/destructive actions, filter pills, and circular icon buttons.</p>
      </div>
      <div class="ctrl-group">
        <span class="ctrl-label">Interaction State</span>
        <div class="ctrl-row">
          <button type="button" class="ctrl-btn on" data-bs="default">Interactive</button>
          <button type="button" class="ctrl-btn" data-bs="loading">Loading</button>
          <button type="button" class="ctrl-btn" data-bs="disabled">Disabled</button>
        </div>
      </div>
      <div class="telemetry" id="btn-log">state: interactive · clicks: 0</div>
    </div>
  `;

  function draw() {
    const amp = document.getElementById("btn-amp");
    const dis = btnState === "disabled" ? "disabled" : "";
    const loadClass = btnState === "loading" ? "is-loading" : "";
    const spin = btnState === "loading" ? `<span class="spinner" aria-hidden="true"></span>` : "";

    amp.innerHTML = `
      <div style="display:flex;flex-direction:column;gap:14px;">
        <div style="display:flex;flex-wrap:wrap;gap:10px;align-items:center;">
          <button type="button" class="btn solid ${loadClass}" data-action="Primary CTA" ${dis}>${spin}${btnState === "loading" ? "Saving..." : "Add to today"}</button>
          <button type="button" class="btn line" data-action="Secondary Line" ${dis}>Adjust Strategy</button>
          <button type="button" class="btn danger" data-action="Destructive" ${dis}>Delete account</button>
        </div>
        <div style="display:flex;flex-wrap:wrap;gap:10px;align-items:center;">
          <button type="button" class="pill-btn" data-action="Pill Add" ${dis}>${iconSvg("plus")}Add food to today</button>
          <button type="button" class="icon-btn" data-action="Icon Step Back" aria-label="Previous" ${dis}>${iconSvg("chevronLeft")}</button>
          <button type="button" class="icon-btn" data-action="Icon Close" aria-label="Close" ${dis}>${iconSvg("close")}</button>
          <button type="button" class="icon-btn" data-action="Icon Theme" aria-label="Theme" ${dis}>${iconSvg("theme")}</button>
        </div>
      </div>
    `;

    amp.querySelectorAll("button").forEach((b) => {
      b.addEventListener("click", () => {
        clicks += 1;
        document.getElementById("btn-log").textContent = `fired: ${b.dataset.action} | state: ${btnState} | total clicks: ${clicks}`;
      });
    });
  }

  host.querySelectorAll("[data-bs]").forEach((btn) => {
    btn.addEventListener("click", () => {
      btnState = btn.dataset.bs;
      host.querySelectorAll("[data-bs]").forEach((b) => b.classList.toggle("on", b === btn));
      document.getElementById("btn-log").textContent = `state: ${btnState} | total clicks: ${clicks}`;
      draw();
    });
  });

  draw();
}

// Specimen 02.B: Inputs & Selection Controls
function mountInputsSpecimen() {
  const host = document.getElementById("spec-inputs");
  let email = "jramirez@tamu.edu";
  let forceError = false;
  let chipSel = "Dining halls";
  let segVal = "6 oz";
  let switchOn = true;
  let searchQ = "";

  host.innerHTML = `
    <div class="specimen-stage"><div class="amp" id="inp-amp"></div></div>
    <div class="specimen-meta">
      <div>
        <h4>Inputs &amp; Selection Controls</h4>
        <p class="lead">Type into fields, clear search, toggle chips, switch units, or force validation error.</p>
      </div>
      <div class="ctrl-group">
        <span class="ctrl-label">Validation Mode</span>
        <div class="ctrl-row">
          <button type="button" class="ctrl-btn on" id="inp-valid">Auto Validate</button>
          <button type="button" class="ctrl-btn" id="inp-err">Force Error</button>
        </div>
      </div>
      <div class="telemetry" id="inp-log"></div>
    </div>
  `;

  function updateLog() {
    const validTamu = /^[^\s@]+@tamu\.edu$/i.test(email.trim());
    document.getElementById("inp-log").textContent =
      `email: "${email}" (${validTamu ? "valid tamu.edu" : "invalid"})\n` +
      `chip: "${chipSel}" | unit: "${segVal}" | reminder: ${switchOn}`;
  }

  function draw() {
    const amp = document.getElementById("inp-amp");
    const isErr = forceError || (email.trim().length > 0 && !/^[^\s@]+@tamu\.edu$/i.test(email.trim()));

    amp.innerHTML = `
      <div style="display:flex;flex-direction:column;gap:16px;">
        <div class="field ${isErr ? "has-error" : ""}" style="margin-bottom:0;">
          <label for="spec-email">TAMU email</label>
          <div class="field-wrap">
            <input id="spec-email" type="email" value="${escapeHtml(email)}" placeholder="netid@tamu.edu">
            ${email ? `<button type="button" class="field-clear" id="spec-email-clear" aria-label="Clear email">${iconSvg("close")}</button>` : ""}
          </div>
          ${isErr ? `<span class="field-err">Use your @tamu.edu email address.</span>` : ""}
        </div>

        <div class="search-plain">
          ${iconSvg("search")}
          <input id="spec-search-plain" type="text" value="${escapeHtml(searchQ)}" placeholder="Jump to a date or meal...">
        </div>

        <div>
          <span class="ctrl-label" style="margin-bottom:8px;">Filter Chips</span>
          <div class="chips" id="spec-chips">
            ${["All", "Dining halls", "Restaurants", "My Foods", "Quick add"]
              .map((c) => `<button type="button" class="chip ${chipSel === c ? "on" : ""}" data-chip="${c}">${c}</button>`)
              .join("")}
          </div>
        </div>

        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;">
          <div class="seg" id="spec-seg" role="group" aria-label="Unit">
            ${["6 oz", "100 g"].map((u) => `<button type="button" class="${segVal === u ? "on" : ""}" data-u="${u}">${u}</button>`).join("")}
          </div>
          <div style="display:flex;align-items:center;gap:10px;">
            <span style="font-size:13.5px;color:var(--muted);">Meal reminders</span>
            <button type="button" id="spec-sw" class="sw ${switchOn ? "on" : ""}" role="switch" aria-checked="${switchOn}" aria-label="Meal reminders"></button>
          </div>
        </div>
      </div>
    `;

    const emInput = document.getElementById("spec-email");
    emInput.addEventListener("input", (e) => {
      email = e.target.value;
      const nowErr = forceError || (email.trim().length > 0 && !/^[^\s@]+@tamu\.edu$/i.test(email.trim()));
      emInput.closest(".field").classList.toggle("has-error", nowErr);
      let errNode = emInput.closest(".field").querySelector(".field-err");
      if (nowErr && !errNode) {
        errNode = document.createElement("span");
        errNode.className = "field-err";
        errNode.textContent = "Use your @tamu.edu email address.";
        emInput.closest(".field").appendChild(errNode);
      } else if (!nowErr && errNode) {
        errNode.remove();
      }
      updateLog();
    });

    const clr = document.getElementById("spec-email-clear");
    if (clr) {
      clr.addEventListener("click", () => {
        email = "";
        draw();
        document.getElementById("spec-email").focus();
      });
    }

    document.getElementById("spec-search-plain").addEventListener("input", (e) => {
      searchQ = e.target.value;
      updateLog();
    });

    amp.querySelectorAll("[data-chip]").forEach((ch) => {
      ch.addEventListener("click", () => {
        chipSel = ch.dataset.chip;
        draw();
      });
    });

    amp.querySelectorAll("[data-u]").forEach((s) => {
      s.addEventListener("click", () => {
        segVal = s.dataset.u;
        draw();
      });
    });

    document.getElementById("spec-sw").addEventListener("click", () => {
      switchOn = !switchOn;
      draw();
    });

    updateLog();
  }

  document.getElementById("inp-valid").addEventListener("click", () => {
    forceError = false;
    document.getElementById("inp-valid").classList.add("on");
    document.getElementById("inp-err").classList.remove("on");
    draw();
  });
  document.getElementById("inp-err").addEventListener("click", () => {
    forceError = true;
    document.getElementById("inp-err").classList.add("on");
    document.getElementById("inp-valid").classList.remove("on");
    draw();
  });

  draw();
}

// Specimen 03.A: Calorie Gauge & Macro Bars
function mountGaugeSpecimen() {
  const host = document.getElementById("spec-gauge");
  const state = { eaten: 1295, target: 1850, p: 142, pGoal: 165, c: 97, cGoal: 158, f: 51, fGoal: 62 };

  host.innerHTML = `
    <div class="specimen-stage"><div class="amp" id="gauge-amp"></div></div>
    <div class="specimen-meta">
      <div>
        <h4>Today Calorie Gauge &amp; Macros</h4>
        <p class="lead">Scrub intake or apply a meal preset to watch the arc sweep smoothly and switch into over-target state.</p>
      </div>
      <div class="ctrl-group">
        <span class="ctrl-label"><span>Calories Eaten</span><span id="g-kcal-val">1,295 / 1,850</span></span>
        <input type="range" class="ctrl-range" id="g-slider" min="0" max="2400" step="15" value="1295">
      </div>
      <div class="ctrl-group">
        <span class="ctrl-label">Presets</span>
        <div class="ctrl-row">
          <button type="button" class="ctrl-btn" id="g-empty">0 kcal (Empty)</button>
          <button type="button" class="ctrl-btn on" id="g-nom">1,295 kcal</button>
          <button type="button" class="ctrl-btn" id="g-plus">+260 Chicken</button>
          <button type="button" class="ctrl-btn" id="g-over">2,040 (Over)</button>
        </div>
      </div>
      <div class="telemetry" id="gauge-log"></div>
    </div>
  `;

  function draw() {
    const amp = document.getElementById("gauge-amp");
    amp.innerHTML = `
      <div class="card">
        <div class="sec-t"><h2>Today</h2><span class="more">${Math.round((state.eaten / state.target) * 100)}% of budget</span></div>
        ${renderGaugeMarkup(state.eaten, state.target)}
        <div style="margin-top:16px;">${renderMacroBarsMarkup(state)}</div>
      </div>
    `;
    document.getElementById("g-kcal-val").textContent = `${state.eaten.toLocaleString()} / ${state.target.toLocaleString()}`;
    document.getElementById("g-slider").value = state.eaten;
    const left = state.target - state.eaten;
    document.getElementById("gauge-log").textContent =
      `eaten: ${state.eaten} kcal | target: ${state.target} kcal\n` +
      `status: ${left < 0 ? `${Math.abs(left)} kcal OVER (--bad)` : `${left} kcal left (--brand)`}`;
  }

  document.getElementById("g-slider").addEventListener("input", (e) => {
    const val = parseInt(e.target.value, 10);
    const scale = val / 1295;
    state.eaten = val;
    state.p = Math.round(142 * scale);
    state.c = Math.round(97 * scale);
    state.f = Math.round(51 * scale);
    draw();
  });

  document.getElementById("g-empty").addEventListener("click", () => {
    Object.assign(state, { eaten: 0, p: 0, c: 0, f: 0 });
    draw();
  });
  document.getElementById("g-nom").addEventListener("click", () => {
    Object.assign(state, { eaten: 1295, p: 142, c: 97, f: 51 });
    draw();
  });
  document.getElementById("g-plus").addEventListener("click", () => {
    state.eaten += 260;
    state.p += 48;
    state.f += 6;
    draw();
  });
  document.getElementById("g-over").addEventListener("click", () => {
    Object.assign(state, { eaten: 2040, p: 174, c: 205, f: 74 });
    draw();
  });

  draw();
}

// Specimen 03.B: Weight Trend & Goal Progress
function mountChartsSpecimen() {
  const host = document.getElementById("spec-charts");
  const chartState = { range: "7D", selectedIdx: 6 };
  let currentLb = 164.2;

  host.innerHTML = `
    <div class="specimen-stage"><div class="amp" id="charts-amp"></div></div>
    <div class="specimen-meta">
      <div>
        <h4>Weight Sparkline &amp; Goal Progress</h4>
        <p class="lead">Click any node along the trend line or switch timeframe (7D / 14D / 30D). Drag current weight to test milestone tracking.</p>
      </div>
      <div class="ctrl-group">
        <span class="ctrl-label"><span>Goal Bar Weight</span><span id="c-wt-val">164.2 lb</span></span>
        <input type="range" class="ctrl-range" id="c-wt-slider" min="150" max="178" step="0.2" value="164.2">
      </div>
      <div class="telemetry" id="charts-log"></div>
    </div>
  `;

  function draw() {
    const amp = document.getElementById("charts-amp");
    amp.innerHTML = `
      <div style="display:flex;flex-direction:column;gap:14px;">
        <section class="card" id="spec-weight-card"></section>
        <section class="card" id="spec-goal-card">${renderGoalBarMarkup({ startLb: 178, currentLb, goalLb: 150 })}</section>
      </div>
    `;
    const wCard = document.getElementById("spec-weight-card");
    mountWeightChart(wCard, chartState, (patch) => {
      Object.assign(chartState, patch);
      const pt = WEIGHT_SERIES[chartState.range][chartState.selectedIdx];
      if (pt) {
        currentLb = pt.w;
        document.getElementById("c-wt-slider").value = currentLb;
      }
      draw();
    });

    const pt = WEIGHT_SERIES[chartState.range][chartState.selectedIdx];
    document.getElementById("c-wt-val").textContent = `${currentLb.toFixed(1)} lb`;
    document.getElementById("charts-log").textContent =
      `range: ${chartState.range} | selected point: ${pt.label} (${pt.w.toFixed(1)} lb)\n` +
      `goal progress: ${Math.round(((178 - currentLb) / 28) * 100)}%`;
  }

  document.getElementById("c-wt-slider").addEventListener("input", (e) => {
    currentLb = parseFloat(e.target.value);
    document.getElementById("spec-goal-card").innerHTML = renderGoalBarMarkup({ startLb: 178, currentLb, goalLb: 150 });
    document.getElementById("c-wt-val").textContent = `${currentLb.toFixed(1)} lb`;
    document.getElementById("charts-log").textContent =
      `range: ${chartState.range} | custom weight: ${currentLb.toFixed(1)} lb (${(currentLb - 150).toFixed(1)} lb left)`;
  });

  draw();
}

// Specimen 04.A: Timeline Rail
function mountRailSpecimen() {
  const host = document.getElementById("spec-rail");
  let days = structuredClone(INITIAL_LOG_DAYS);
  let query = "";
  let selectedEntry = null;

  host.innerHTML = `
    <div class="specimen-stage"><div class="amp" id="rail-amp"></div></div>
    <div class="specimen-meta">
      <div>
        <h4>Timeline Food Log Rail</h4>
        <p class="lead">Filter meals by food, dining hall, or day. Click any entry card to inspect or remove it from the day.</p>
      </div>
      <div class="ctrl-group">
        <span class="ctrl-label">Quick Filter</span>
        <div class="ctrl-row">
          <button type="button" class="ctrl-btn on" data-rq="">All</button>
          <button type="button" class="ctrl-btn" data-rq="Duncan">Duncan</button>
          <button type="button" class="ctrl-btn" data-rq="Sbisa">Sbisa</button>
          <button type="button" class="ctrl-btn" data-rq="Salmon">Salmon</button>
        </div>
      </div>
      <div class="ctrl-group">
        <span class="ctrl-label">Actions</span>
        <div class="ctrl-row">
          <button type="button" class="ctrl-btn" id="rail-remove" disabled>Remove Selected</button>
          <button type="button" class="ctrl-btn" id="rail-reset">Restore All</button>
        </div>
      </div>
      <div class="telemetry" id="rail-log">Tap any food card on the timeline rail to inspect it.</div>
    </div>
  `;

  function draw() {
    const amp = document.getElementById("rail-amp");
    amp.innerHTML = `
      <div class="search-plain" style="margin-bottom:16px;">
        ${iconSvg("search")}
        <input id="rail-search" type="text" value="${escapeHtml(query)}" placeholder="Jump to a date or dining hall...">
      </div>
      <div id="rail-list">${renderTimelineRailMarkup(days, query, selectedEntry ? selectedEntry.id : null)}</div>
    `;

    const sInput = document.getElementById("rail-search");
    sInput.addEventListener("input", (e) => {
      query = e.target.value;
      document.getElementById("rail-list").innerHTML = renderTimelineRailMarkup(days, query, selectedEntry ? selectedEntry.id : null);
      wireCards();
    });

    function wireCards() {
      amp.querySelectorAll(".rail-card").forEach((card) => {
        card.addEventListener("click", () => {
          const day = days.find((d) => d.id === card.dataset.dayId);
          const item = day ? day.items.find((i) => i.id === card.dataset.entryId) : null;
          selectedEntry = item ? { ...item, dayId: day.id } : null;
          document.getElementById("rail-remove").disabled = !selectedEntry;
          if (selectedEntry) {
            document.getElementById("rail-log").textContent =
              `selected: ${selectedEntry.name}\n${selectedEntry.kcal} kcal | ${selectedEntry.p}P · ${selectedEntry.f}F · ${selectedEntry.c}C`;
          }
          document.getElementById("rail-list").innerHTML = renderTimelineRailMarkup(days, query, selectedEntry ? selectedEntry.id : null);
          wireCards();
        });
      });

      const addBtn = amp.querySelector("[data-add-today]");
      if (addBtn) {
        addBtn.addEventListener("click", () => {
          days[0].items.push({
            id: `e-${Date.now()}`,
            name: "Grilled chicken breast",
            meta: "Just now · Sbisa",
            kcal: 260,
            p: 48,
            f: 6,
            c: 0,
            color: "var(--p)",
          });
          document.getElementById("rail-log").textContent = "added: Grilled chicken breast (260 kcal) to Tue 25";
          draw();
        });
      }
    }

    wireCards();
  }

  host.querySelectorAll("[data-rq]").forEach((b) => {
    b.addEventListener("click", () => {
      query = b.dataset.rq;
      host.querySelectorAll("[data-rq]").forEach((x) => x.classList.toggle("on", x === b));
      draw();
    });
  });

  document.getElementById("rail-remove").addEventListener("click", () => {
    if (!selectedEntry) return;
    const day = days.find((d) => d.id === selectedEntry.dayId);
    if (day) day.items = day.items.filter((i) => i.id !== selectedEntry.id);
    document.getElementById("rail-log").textContent = `removed: ${selectedEntry.name}`;
    selectedEntry = null;
    document.getElementById("rail-remove").disabled = true;
    draw();
  });

  document.getElementById("rail-reset").addEventListener("click", () => {
    days = structuredClone(INITIAL_LOG_DAYS);
    selectedEntry = null;
    query = "";
    document.getElementById("rail-remove").disabled = true;
    document.getElementById("rail-log").textContent = "restored default 3-day food log";
    draw();
  });

  draw();
}

// Specimen 04.B: Search + Food Bottom Sheet
function mountFoodSheetSpecimen() {
  const host = document.getElementById("spec-sheet");
  let q = "chicken";
  let source = "All";
  let selectedId = "sbisa-chicken";
  let qty = 1;
  let unitIdx = 0;
  let currentKcal = 1360;
  const targetKcal = 1850;
  let sheetOpen = true;

  host.innerHTML = `
    <div class="specimen-stage"><div class="amp" id="sheet-amp"></div></div>
    <div class="specimen-meta">
      <div>
        <h4>Food Search &amp; Serving Sheet</h4>
        <p class="lead">Filter campus dining halls, MSC restaurants, and saved foods. Selecting any row opens the serving stepper sheet.</p>
      </div>
      <div class="ctrl-group">
        <span class="ctrl-label">Sheet Visibility</span>
        <div class="ctrl-row">
          <button type="button" class="ctrl-btn on" id="sh-open">Sheet Open</button>
          <button type="button" class="ctrl-btn" id="sh-closed">Collapsed</button>
        </div>
      </div>
      <div class="ctrl-group">
        <span class="ctrl-label">Daily Budget Baseline</span>
        <div class="ctrl-row">
          <button type="button" class="ctrl-btn on" data-base="1360">1,360 eaten</button>
          <button type="button" class="ctrl-btn" data-base="1720">1,720 (near limit)</button>
        </div>
      </div>
      <div class="telemetry" id="sheet-log"></div>
    </div>
  `;

  function draw() {
    const amp = document.getElementById("sheet-amp");
    const norm = q.trim().toLowerCase();
    const matches = FOOD_CATALOG.filter((f) => {
      const srcOk = source === "All" || f.source === source;
      const qOk = !norm || f.name.toLowerCase().includes(norm) || f.location.toLowerCase().includes(norm);
      return srcOk && qOk;
    });
    const selected = FOOD_CATALOG.find((f) => f.id === selectedId) || matches[0];

    const grouped = new Map();
    matches.forEach((f) => {
      if (!grouped.has(f.section)) grouped.set(f.section, []);
      grouped.get(f.section).push(f);
    });

    amp.innerHTML = `
      <div style="display:flex;flex-direction:column;gap:14px;">
        <div class="field" style="margin:0;">
          <label for="sh-q">Search for a food</label>
          <input id="sh-q" type="text" value="${escapeHtml(q)}" placeholder="Dining hall dish, restaurant item or your food">
        </div>
        <div class="chips">
          ${["All", "Dining halls", "Restaurants", "My Foods"]
            .map((c) => `<button type="button" class="chip ${source === c ? "on" : ""}" data-src="${c}">${c}</button>`)
            .join("")}
        </div>
        <div id="sh-results" style="display:flex;flex-direction:column;gap:12px;">
          ${
            matches.length === 0
              ? `<div class="rail-empty">No campus foods match "${escapeHtml(q)}". Try "chicken", "salmon", or "oats".</div>`
              : Array.from(grouped.entries())
                  .map(
                    ([sec, list]) => `
                    <section>
                      <div class="meal-h"><b>${escapeHtml(sec)}</b><span>${list.length} ${list.length === 1 ? "result" : "results"}</span></div>
                      <div class="rows">
                        ${list
                          .map(
                            (item) => `
                            <button type="button" class="res ${selected && selected.id === item.id ? "sel" : ""}" data-fid="${item.id}">
                              <div class="nm">
                                <b>${escapeHtml(item.name)}</b>
                                <span>${escapeHtml(item.baseUnit)} · ${escapeHtml(item.location)}</span>
                                <div class="mdots">
                                  <span><i style="background:var(--p)"></i>${item.p}P</span>
                                  <span><i style="background:var(--f)"></i>${item.f}F</span>
                                  <span><i style="background:var(--c)"></i>${item.c}C</span>
                                </div>
                              </div>
                              <div class="kc">${item.kcal}<small>kcal</small></div>
                              <span class="plus" aria-hidden="true">${iconSvg("plus")}</span>
                            </button>
                          `
                          )
                          .join("")}
                      </div>
                    </section>
                  `
                  )
                  .join("")
          }
        </div>
        ${sheetOpen && selected ? `<div style="margin:4px -20px -20px;">${renderFoodSheetMarkup(selected, { qty, unitIdx, currentKcal, targetKcal })}</div>` : ""}
      </div>
    `;

    const qInput = document.getElementById("sh-q");
    qInput.addEventListener("input", (e) => {
      q = e.target.value;
      const pos = e.target.selectionStart;
      draw();
      const restored = document.getElementById("sh-q");
      restored.focus();
      restored.setSelectionRange(pos, pos);
    });

    amp.querySelectorAll("[data-src]").forEach((btn) => {
      btn.addEventListener("click", () => {
        source = btn.dataset.src;
        draw();
      });
    });

    amp.querySelectorAll("[data-fid]").forEach((row) => {
      row.addEventListener("click", () => {
        selectedId = row.dataset.fid;
        qty = 1;
        unitIdx = 0;
        sheetOpen = true;
        document.getElementById("sh-open").classList.add("on");
        document.getElementById("sh-closed").classList.remove("on");
        draw();
      });
    });

    amp.querySelectorAll("[data-qty-delta]").forEach((btn) => {
      btn.addEventListener("click", () => {
        qty = Math.max(0.5, Math.round((qty + parseFloat(btn.dataset.qtyDelta)) * 10) / 10);
        draw();
      });
    });

    amp.querySelectorAll("[data-unit-idx]").forEach((btn) => {
      btn.addEventListener("click", () => {
        unitIdx = parseInt(btn.dataset.unitIdx, 10);
        draw();
      });
    });

    amp.querySelectorAll("[data-sheet-close]").forEach((btn) => {
      btn.addEventListener("click", () => {
        sheetOpen = false;
        document.getElementById("sh-open").classList.remove("on");
        document.getElementById("sh-closed").classList.add("on");
        draw();
      });
    });

    const addBtn = amp.querySelector("[data-sheet-add]");
    if (addBtn && selected) {
      addBtn.addEventListener("click", () => {
        const factor = (unitIdx === 1 ? selected.altFactor : 1) * qty;
        const addedKcal = Math.round(selected.kcal * factor);
        currentKcal += addedKcal;
        showToast(`Logged ${selected.name} (+${addedKcal} kcal)`);
        draw();
      });
    }

    if (selected) {
      const factor = (unitIdx === 1 ? selected.altFactor : 1) * qty;
      const kcal = Math.round(selected.kcal * factor);
      document.getElementById("sheet-log").textContent =
        `selected: ${selected.name}\n` +
        `serving: ${qty} x ${unitIdx === 1 ? selected.altUnit : selected.baseUnit} (${kcal} kcal)\n` +
        `sheet: ${sheetOpen ? "open" : "collapsed"} | daily baseline: ${currentKcal} kcal`;
    }
  }

  document.getElementById("sh-open").addEventListener("click", () => {
    sheetOpen = true;
    document.getElementById("sh-open").classList.add("on");
    document.getElementById("sh-closed").classList.remove("on");
    draw();
  });
  document.getElementById("sh-closed").addEventListener("click", () => {
    sheetOpen = false;
    document.getElementById("sh-open").classList.remove("on");
    document.getElementById("sh-closed").classList.add("on");
    draw();
  });
  host.querySelectorAll("[data-base]").forEach((b) => {
    b.addEventListener("click", () => {
      currentKcal = parseInt(b.dataset.base, 10);
      host.querySelectorAll("[data-base]").forEach((x) => x.classList.toggle("on", x === b));
      draw();
    });
  });

  draw();
}

// Specimen 04.C: Strategy Equation & Weekly Macro Bars
function mountStrategySpecimen() {
  const host = document.getElementById("spec-strategy");
  let goal = "lose";
  let rate = -1.0;
  let expenditure = 2350;

  host.innerHTML = `
    <div class="specimen-stage"><div class="amp" id="strat-amp"></div></div>
    <div class="specimen-meta">
      <div>
        <h4>Adaptive Strategy Module</h4>
        <p class="lead">Switch goal mode, weekly pace, or estimated TDEE expenditure to recalculate daily targets and weekly columns.</p>
      </div>
      <div class="ctrl-group">
        <span class="ctrl-label"><span>Expenditure (TDEE)</span><span id="st-exp-val">2,350 kcal</span></span>
        <input type="range" class="ctrl-range" id="st-exp-slider" min="1900" max="2900" step="25" value="2350">
      </div>
      <div class="telemetry" id="strat-log"></div>
    </div>
  `;

  function draw() {
    const amp = document.getElementById("strat-amp");
    amp.innerHTML = renderStrategyMarkup({ goal, rate, expenditure });

    amp.querySelectorAll("[data-goal]").forEach((b) => {
      b.addEventListener("click", () => {
        goal = b.dataset.goal;
        rate = goal === "lose" ? -1.0 : goal === "build" ? 0.5 : 0;
        draw();
      });
    });

    amp.querySelectorAll("[data-rate]").forEach((b) => {
      b.addEventListener("click", () => {
        rate = parseFloat(b.dataset.rate);
        draw();
      });
    });

    const plan = computeStrategyPlan({ goal, rate, expenditure });
    document.getElementById("st-exp-val").textContent = `${expenditure.toLocaleString()} kcal`;
    document.getElementById("strat-log").textContent =
      `goal: ${goal} | pace: ${rate} lb/wk\n` +
      `target: ${plan.target} kcal (${plan.protein}P / ${plan.carbs}C / ${plan.fat}F)`;
  }

  document.getElementById("st-exp-slider").addEventListener("input", (e) => {
    expenditure = parseInt(e.target.value, 10);
    draw();
  });

  draw();
}

// Specimen 04.D: Settings & Account Rows
function mountSettingsSpecimen() {
  const host = document.getElementById("spec-settings");
  let reminders = true;
  let units = "imperial"; // imperial | metric
  let appearance = "System";
  let confirmDelete = false;
  let activeDetail = "Tap any row to toggle, cycle units, or inspect interaction.";

  host.innerHTML = `
    <div class="specimen-stage"><div class="amp" id="set-amp"></div></div>
    <div class="specimen-meta">
      <div>
        <h4>Settings Rows &amp; Account Guards</h4>
        <p class="lead">Grouped settings with icon badges, working Appearance theme toggle, metric/imperial unit swap, and 2-step delete guard.</p>
      </div>
      <div class="telemetry" id="set-log">${activeDetail}</div>
    </div>
  `;

  function draw() {
    const amp = document.getElementById("set-amp");
    const bodyStats = units === "imperial" ? `5'8" · 164.2 lb` : `173 cm · 74.5 kg`;
    const unitLabel = units === "imperial" ? "lb / in" : "kg / cm";

    amp.innerHTML = `
      <div style="display:flex;flex-direction:column;gap:14px;">
        <section class="card" style="display:flex;align-items:center;gap:12px;">
          <div class="av">JR</div>
          <div style="flex:1;">
            <span style="font-size:11.5px;color:var(--muted);display:block;">Welcome</span>
            <b style="font-size:15px;">Jordan Ramirez</b>
          </div>
          <button type="button" class="icon-btn" id="set-profile-btn" aria-label="Profile">${iconSvg("chevronRight")}</button>
        </section>

        <div>
          <div class="grp-t">PROGRAM &amp; PREFERENCES</div>
          <div class="slist">
            <button type="button" class="srow2" id="set-stats">
              <div class="ibadge">${iconSvg("target")}</div>
              <div class="lbl">Body stats<small>${bodyStats}</small></div>
              ${iconSvg("chevronRight")}
            </button>
            <button type="button" class="srow2" id="set-appearance">
              <div class="ibadge">${iconSvg("sun")}</div>
              <div class="lbl">Appearance<small>${appearance}</small></div>
              ${iconSvg("chevronRight")}
            </button>
            <div class="srow2" style="cursor:default;">
              <div class="ibadge">${iconSvg("bell")}</div>
              <div class="lbl">Meal reminders<small>${reminders ? "On · 8:00 AM, 12:30 PM, 6:30 PM" : "Paused"}</small></div>
              <button type="button" class="sw ${reminders ? "on" : ""}" id="set-rem" role="switch" aria-checked="${reminders}" aria-label="Meal reminders"></button>
            </div>
            <button type="button" class="srow2" id="set-units">
              <div class="ibadge">${iconSvg("units")}</div>
              <div class="lbl">Units<small>${unitLabel}</small></div>
              ${iconSvg("chevronRight")}
            </button>
          </div>
        </div>

        <div style="display:flex;gap:10px;">
          <button type="button" class="btn danger" style="flex:1;" id="set-del">${confirmDelete ? "Confirm delete?" : "Delete account"}</button>
          <button type="button" class="btn solid" style="flex:1;" id="set-out">Sign out</button>
        </div>
      </div>
    `;

    document.getElementById("set-profile-btn").addEventListener("click", () => {
      activeDetail = "opened profile summary for jramirez@tamu.edu";
      document.getElementById("set-log").textContent = activeDetail;
    });

    document.getElementById("set-stats").addEventListener("click", () => {
      activeDetail = `body stats: ${bodyStats}`;
      document.getElementById("set-log").textContent = activeDetail;
    });

    document.getElementById("set-appearance").addEventListener("click", () => {
      const order = ["System", "Light", "Dark"];
      appearance = order[(order.indexOf(appearance) + 1) % order.length];
      if (appearance === "Light") toggleTheme("light");
      if (appearance === "Dark") toggleTheme("dark");
      activeDetail = `appearance: ${appearance}`;
      document.getElementById("set-log").textContent = activeDetail;
      draw();
    });

    document.getElementById("set-rem").addEventListener("click", () => {
      reminders = !reminders;
      activeDetail = `meal reminders: ${reminders ? "enabled" : "disabled"}`;
      document.getElementById("set-log").textContent = activeDetail;
      draw();
    });

    document.getElementById("set-units").addEventListener("click", () => {
      units = units === "imperial" ? "metric" : "imperial";
      activeDetail = `units switched to ${units === "imperial" ? "lb / in" : "kg / cm"}`;
      document.getElementById("set-log").textContent = activeDetail;
      draw();
    });

    document.getElementById("set-del").addEventListener("click", () => {
      if (!confirmDelete) {
        confirmDelete = true;
        activeDetail = "destructive guard armed: click again to confirm or click Sign out to reset";
      } else {
        confirmDelete = false;
        activeDetail = "delete request confirmed (demo safe reset)";
        showToast("Demo: account deletion guard verified");
      }
      document.getElementById("set-log").textContent = activeDetail;
      draw();
    });

    document.getElementById("set-out").addEventListener("click", () => {
      confirmDelete = false;
      activeDetail = "sign out pressed";
      showToast("Signed out of demo session");
      document.getElementById("set-log").textContent = activeDetail;
      draw();
    });
  }

  draw();
}

// Specimen 05.A: Tab Bar
function mountTabsSpecimen() {
  const host = document.getElementById("spec-tabs");
  let activeTab = "dashboard";

  host.innerHTML = `
    <div class="specimen-stage"><div class="amp" id="tabs-amp" style="padding:0;overflow:hidden;"></div></div>
    <div class="specimen-meta">
      <div>
        <h4>Bottom Navigation Bar</h4>
        <p class="lead">5-slot iOS tab bar with elevated center + action circle and 2.2px active icon stroke.</p>
      </div>
      <div class="telemetry" id="tabs-log">active tab: dashboard</div>
    </div>
  `;

  function draw() {
    const amp = document.getElementById("tabs-amp");
    amp.innerHTML = renderTabBarMarkup(activeTab);
    amp.querySelectorAll("[data-tab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        activeTab = btn.dataset.tab;
        document.getElementById("tabs-log").textContent = `active tab: ${activeTab}${activeTab === "addfood" ? " (center FAB modal trigger)" : ""}`;
        draw();
      });
    });
  }

  draw();
}

// Specimen 05.B: Auth & Onboarding Option Cards
function mountAuthOnboardingSpecimen() {
  const host = document.getElementById("spec-auth");
  let selectedGoal = "lose";
  let rate = "-1.0 lb/wk";
  let progress = 45;

  host.innerHTML = `
    <div class="specimen-stage"><div class="amp" id="auth-amp"></div></div>
    <div class="specimen-meta">
      <div>
        <h4>Auth Card &amp; Onboarding Selector</h4>
        <p class="lead">TAMU NetID sign-in pattern and step-progress onboarding radio cards with contextual pace chips.</p>
      </div>
      <div class="ctrl-group">
        <span class="ctrl-label"><span>Onboarding Progress</span><span id="ob-prog-val">45%</span></span>
        <input type="range" class="ctrl-range" id="ob-prog-slider" min="11" max="100" step="11" value="45">
      </div>
      <div class="telemetry" id="auth-log">goal: lose | rate: -1.0 lb/wk</div>
    </div>
  `;

  function draw() {
    const amp = document.getElementById("auth-amp");
    const rateList =
      selectedGoal === "lose"
        ? ["−0.5 lb/wk", "−1.0 lb/wk", "−1.5 lb/wk"]
        : selectedGoal === "build"
        ? ["+0.25 lb/wk", "+0.5 lb/wk", "+0.75 lb/wk"]
        : [];

    amp.innerHTML = `
      <div style="display:flex;flex-direction:column;gap:22px;">
        <div class="card" style="padding:20px;">
          <div style="display:flex;justify-content:center;margin-bottom:14px;">${brandLockupHtml()}</div>
          <h3 style="text-align:center;font-size:22px;">Welcome back</h3>
          <p style="text-align:center;color:var(--muted);font-size:13.5px;margin:4px 0 16px;">Log in to see today's targets.</p>
          <button type="button" class="btn line block" id="auth-netid">Continue with TAMU NetID</button>
        </div>

        <div class="card" style="padding:20px;">
          <div style="display:flex;align-items:center;gap:12px;margin-bottom:16px;">
            <button type="button" class="icon-btn" id="ob-back" aria-label="Back">${iconSvg("chevronLeft")}</button>
            <div class="progress-bar"><div style="width:${progress}%"></div></div>
            <span style="font-size:12px;color:var(--muted);font-weight:600;">${Math.max(1, Math.round(progress / 11))}/9</span>
          </div>
          <h3 style="font-size:22px;margin-bottom:12px;">What's your goal?</h3>
          <button type="button" class="opt ${selectedGoal === "lose" ? "on" : ""}" data-og="lose">
            <span class="oi">${iconSvg("arrowDown")}</span>
            <span class="ot"><b>Lose fat</b><span>Eat below expenditure</span></span>
            <span class="radio" aria-hidden="true"></span>
          </button>
          <button type="button" class="opt ${selectedGoal === "maintain" ? "on" : ""}" data-og="maintain">
            <span class="oi">${iconSvg("minus")}</span>
            <span class="ot"><b>Maintain weight</b><span>Eat at expenditure</span></span>
            <span class="radio" aria-hidden="true"></span>
          </button>
          <button type="button" class="opt ${selectedGoal === "build" ? "on" : ""}" data-og="build">
            <span class="oi">${iconSvg("arrowUp")}</span>
            <span class="ot"><b>Build muscle</b><span>Eat above expenditure</span></span>
            <span class="radio" aria-hidden="true"></span>
          </button>
          ${
            rateList.length > 0
              ? `<div style="margin-top:14px;">
                  <span class="eyebrow">Rate</span>
                  <div class="chips" style="margin-top:8px;">
                    ${rateList.map((r) => `<button type="button" class="chip ${rate === r ? "on" : ""}" data-or="${r}">${r}</button>`).join("")}
                  </div>
                </div>`
              : ""
          }
        </div>
      </div>
    `;

    document.getElementById("auth-netid").addEventListener("click", () => {
      showToast("TAMU NetID SSO flow triggered");
      document.getElementById("auth-log").textContent = "triggered: Continue with TAMU NetID";
    });

    amp.querySelectorAll("[data-og]").forEach((opt) => {
      opt.addEventListener("click", () => {
        selectedGoal = opt.dataset.og;
        rate = selectedGoal === "lose" ? "−1.0 lb/wk" : selectedGoal === "build" ? "+0.5 lb/wk" : "0 lb/wk";
        document.getElementById("auth-log").textContent = `goal: ${selectedGoal} | rate: ${rate}`;
        draw();
      });
    });

    amp.querySelectorAll("[data-or]").forEach((ch) => {
      ch.addEventListener("click", () => {
        rate = ch.dataset.or;
        document.getElementById("auth-log").textContent = `goal: ${selectedGoal} | rate: ${rate}`;
        draw();
      });
    });

    document.getElementById("ob-back").addEventListener("click", () => {
      progress = Math.max(11, progress - 11);
      document.getElementById("ob-prog-slider").value = progress;
      document.getElementById("ob-prog-val").textContent = `${progress}%`;
      draw();
    });
  }

  document.getElementById("ob-prog-slider").addEventListener("input", (e) => {
    progress = parseInt(e.target.value, 10);
    document.getElementById("ob-prog-val").textContent = `${progress}%`;
    draw();
  });

  draw();
}

// =========================================================================
// 2. COMPOSED PHONE FLOW PLAYGROUND
// =========================================================================
function buildFlowView() {
  const root = document.getElementById("flowView");

  const appState = {
    screen: "dashboard", // login | onboarding | dashboard | foodlog | addfood | strategy | more
    goal: "lose",
    rate: -1.0,
    expenditure: 2350,
    currentLb: 164.2,
    chartRange: "7D",
    chartIdx: 6,
    logDays: structuredClone(INITIAL_LOG_DAYS),
    searchQ: "chicken",
    sourceFilter: "All",
    selectedFoodId: "sbisa-chicken",
    sheetOpen: true,
    qty: 1,
    unitIdx: 0,
    units: "imperial",
    reminders: true,
    events: ["Initialized AggieMealPrep Composed Flow"],
  };

  function logEvent(msg) {
    const time = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
    appState.events.unshift(`${time} · ${msg}`);
    if (appState.events.length > 20) appState.events.pop();
  }

  function getTodayTotals() {
    const today = appState.logDays[0];
    return today.items.reduce(
      (acc, it) => {
        acc.kcal += it.kcal;
        acc.p += it.p;
        acc.f += it.f;
        acc.c += it.c;
        return acc;
      },
      { kcal: 0, p: 0, f: 0, c: 0 }
    );
  }

  root.innerHTML = `
    <div class="flow-layout">
      <div class="device-bezel">
        <div class="amp phone device-screen" id="flow-phone" data-theme="${shellState.theme}"></div>
      </div>

      <div class="flow-panel">
        <div>
          <span class="ctrl-label">Jump To Screen</span>
          <div class="flow-screen-pills" id="flow-pills" style="margin-top:8px;">
            ${[
              ["login", "Login"],
              ["onboarding", "Onboarding"],
              ["dashboard", "Dashboard"],
              ["foodlog", "Food Log"],
              ["addfood", "Add Food"],
              ["strategy", "Strategy"],
              ["more", "More"],
            ]
              .map(([id, lbl]) => `<button type="button" class="ctrl-btn" data-fscreen="${id}">${lbl}</button>`)
              .join("")}
          </div>
        </div>

        <div style="border-top:1px solid var(--shell-line);padding-top:14px;">
          <span class="ctrl-label">Shared State Summary</span>
          <div class="telemetry" id="flow-summary" style="margin-top:8px;"></div>
        </div>

        <div style="border-top:1px solid var(--shell-line);padding-top:14px;">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
            <span class="ctrl-label">Live Behavior Log</span>
            <button type="button" class="ctrl-btn" id="flow-reset">Reset Flow State</button>
          </div>
          <ul class="event-feed" id="flow-feed"></ul>
        </div>
      </div>
    </div>
  `;

  function renderPhone() {
    const phone = document.getElementById("flow-phone");
    const plan = computeStrategyPlan({
      goal: appState.goal,
      rate: appState.rate,
      expenditure: appState.expenditure,
    });
    const totals = getTodayTotals();

    document.querySelectorAll("[data-fscreen]").forEach((b) => {
      b.classList.toggle("on", b.dataset.fscreen === appState.screen);
    });

    document.getElementById("flow-summary").textContent =
      `screen: ${appState.screen}\n` +
      `today: ${totals.kcal} / ${plan.target} kcal | ${totals.p}P · ${totals.c}C · ${totals.f}F\n` +
      `today entries: ${appState.logDays[0].items.length} | goal: ${appState.goal} (${appState.rate} lb/wk)`;

    document.getElementById("flow-feed").innerHTML = appState.events.map((ev) => `<li>${escapeHtml(ev)}</li>`).join("");

    if (appState.screen === "login") {
      phone.innerHTML = `
        <div class="flow-scroll" style="padding:28px 20px;justify-content:center;">
          <div style="display:flex;justify-content:flex-end;margin-bottom:12px;">
            <button type="button" class="icon-btn" id="fl-theme" aria-label="Switch theme">${iconSvg("theme")}</button>
          </div>
          <div style="display:flex;justify-content:center;margin-bottom:28px;">${brandLockupHtml()}</div>
          <h1 style="font-size:28px;text-align:center;">Welcome back</h1>
          <p style="text-align:center;color:var(--muted);margin:8px 0 24px;font-size:14.5px;">Log in to see today's targets.</p>
          <div class="field"><label for="fl-em">TAMU email</label><input id="fl-em" type="email" value="jramirez@tamu.edu"></div>
          <div class="field"><label for="fl-pw">Password</label><input id="fl-pw" type="password" value="••••••••"></div>
          <button type="button" class="btn solid block" id="fl-login-btn" style="margin-top:6px;">Log in</button>
          <div class="or">or</div>
          <button type="button" class="btn line block" id="fl-netid-btn">Continue with TAMU NetID</button>
          <p style="text-align:center;margin-top:20px;font-size:13.5px;color:var(--muted);">
            New here? <button type="button" class="link" id="fl-go-ob" style="background:none;border:none;padding:0;font:inherit;">Create an account</button>
          </p>
        </div>
      `;
      document.getElementById("fl-theme").addEventListener("click", () => {
        toggleTheme();
        logEvent(`Toggled theme -> ${shellState.theme}`);
        renderPhone();
      });
      document.getElementById("fl-login-btn").addEventListener("click", () => {
        appState.screen = "dashboard";
        logEvent("Logged in -> Dashboard");
        renderPhone();
      });
      document.getElementById("fl-netid-btn").addEventListener("click", () => {
        appState.screen = "dashboard";
        logEvent("Authenticated via TAMU NetID -> Dashboard");
        renderPhone();
      });
      document.getElementById("fl-go-ob").addEventListener("click", () => {
        appState.screen = "onboarding";
        logEvent("Opened Onboarding");
        renderPhone();
      });
      return;
    }

    if (appState.screen === "onboarding") {
      phone.innerHTML = `
        <div class="flow-scroll" style="padding:22px 18px 28px;">
          <div style="display:flex;align-items:center;gap:12px;">
            <button type="button" class="icon-btn" id="fo-back" aria-label="Back">${iconSvg("chevronLeft")}</button>
            <div class="progress-bar"><div style="width:45%"></div></div>
            <button type="button" class="icon-btn" id="fo-theme" aria-label="Theme">${iconSvg("theme")}</button>
          </div>
          <div style="margin-top:32px;flex:1;">
            <span class="eyebrow">Step 4 of 9</span>
            <h1 style="margin-top:8px;font-size:28px;">What's your goal?</h1>
            <p style="color:var(--muted);margin:8px 0 22px;font-size:14.5px;">This sets your calorie target. You can change it any time in Strategy.</p>
            <button type="button" class="opt ${appState.goal === "lose" ? "on" : ""}" data-fg="lose">
              <span class="oi">${iconSvg("arrowDown")}</span>
              <span class="ot"><b>Lose fat</b><span>Eat below expenditure</span></span>
              <span class="radio"></span>
            </button>
            <button type="button" class="opt ${appState.goal === "maintain" ? "on" : ""}" data-fg="maintain">
              <span class="oi">${iconSvg("minus")}</span>
              <span class="ot"><b>Maintain weight</b><span>Eat at expenditure</span></span>
              <span class="radio"></span>
            </button>
            <button type="button" class="opt ${appState.goal === "build" ? "on" : ""}" data-fg="build">
              <span class="oi">${iconSvg("arrowUp")}</span>
              <span class="ot"><b>Build muscle</b><span>Eat above expenditure</span></span>
              <span class="radio"></span>
            </button>
          </div>
          <button type="button" class="btn solid block" id="fo-continue">Continue</button>
        </div>
      `;
      document.getElementById("fo-back").addEventListener("click", () => {
        appState.screen = "login";
        renderPhone();
      });
      document.getElementById("fo-theme").addEventListener("click", () => {
        toggleTheme();
        renderPhone();
      });
      phone.querySelectorAll("[data-fg]").forEach((opt) => {
        opt.addEventListener("click", () => {
          appState.goal = opt.dataset.fg;
          appState.rate = appState.goal === "lose" ? -1.0 : appState.goal === "build" ? 0.5 : 0;
          logEvent(`Onboarding goal set -> ${appState.goal}`);
          renderPhone();
        });
      });
      document.getElementById("fo-continue").addEventListener("click", () => {
        appState.screen = "dashboard";
        logEvent("Completed Onboarding -> Dashboard");
        renderPhone();
      });
      return;
    }

    // Tabbed Main App Screens
    let bodyHtml = "";
    let headerEyebrow = "Tuesday, Nov 25";
    let headerTitle = "Dashboard";
    let headerRight = "";

    if (appState.screen === "dashboard") {
      bodyHtml = `
        <section class="card" aria-label="Today">
          <div class="sec-t"><h2>Today</h2><span class="more">${appState.logDays[0].items.length} items</span></div>
          ${renderGaugeMarkup(totals.kcal, plan.target)}
          <div style="margin-top:16px;">${renderMacroBarsMarkup({
            p: totals.p,
            pGoal: plan.protein,
            c: totals.c,
            cGoal: plan.carbs,
            f: totals.f,
            fGoal: plan.fat,
          })}</div>
        </section>
        <section class="card" id="flow-weight-card"></section>
        <section class="card" id="flow-goal-card">${renderGoalBarMarkup({ startLb: 178, currentLb: appState.currentLb, goalLb: 150 })}</section>
      `;
    } else if (appState.screen === "foodlog") {
      headerEyebrow = "November 2025";
      headerTitle = "Food Log";
      bodyHtml = `
        <div class="search-plain">${iconSvg("search")}<input id="fl-rail-q" type="text" placeholder="Jump to a date or meal..."></div>
        <div id="fl-rail-wrap">${renderTimelineRailMarkup(appState.logDays, "")}</div>
      `;
    } else if (appState.screen === "addfood") {
      headerEyebrow = "Adding to today";
      headerTitle = "Add food";
      headerRight = `<button type="button" class="icon-btn" id="fl-close-add" aria-label="Close">${iconSvg("close")}</button>`;
      const norm = appState.searchQ.trim().toLowerCase();
      const matches = FOOD_CATALOG.filter((f) => {
        const srcOk = appState.sourceFilter === "All" || f.source === appState.sourceFilter;
        const qOk = !norm || f.name.toLowerCase().includes(norm) || f.location.toLowerCase().includes(norm);
        return srcOk && qOk;
      });
      const selected = FOOD_CATALOG.find((f) => f.id === appState.selectedFoodId) || matches[0];
      const grouped = new Map();
      matches.forEach((f) => {
        if (!grouped.has(f.section)) grouped.set(f.section, []);
        grouped.get(f.section).push(f);
      });

      bodyHtml = `
        <div class="field" style="margin:0;">
          <label for="fl-add-q">Search for a food</label>
          <input id="fl-add-q" type="text" value="${escapeHtml(appState.searchQ)}" placeholder="Dining hall dish, restaurant item or your food">
        </div>
        <div class="chips">
          ${["All", "Dining halls", "Restaurants", "My Foods"]
            .map((c) => `<button type="button" class="chip ${appState.sourceFilter === c ? "on" : ""}" data-fl-src="${c}">${c}</button>`)
            .join("")}
        </div>
        ${Array.from(grouped.entries())
          .map(
            ([sec, list]) => `
            <section>
              <div class="meal-h"><b>${escapeHtml(sec)}</b><span>${list.length}</span></div>
              <div class="rows">
                ${list
                  .map(
                    (it) => `
                    <button type="button" class="res ${selected && selected.id === it.id ? "sel" : ""}" data-fl-fid="${it.id}">
                      <div class="nm">
                        <b>${escapeHtml(it.name)}</b>
                        <span>${escapeHtml(it.baseUnit)}</span>
                        <div class="mdots">
                          <span><i style="background:var(--p)"></i>${it.p}P</span>
                          <span><i style="background:var(--f)"></i>${it.f}F</span>
                          <span><i style="background:var(--c)"></i>${it.c}C</span>
                        </div>
                      </div>
                      <div class="kc">${it.kcal}<small>kcal</small></div>
                      <span class="plus">${iconSvg("plus")}</span>
                    </button>
                  `
                  )
                  .join("")}
              </div>
            </section>
          `
          )
          .join("")}
        ${
          appState.sheetOpen && selected
            ? `<div style="margin:4px -14px -24px;">${renderFoodSheetMarkup(selected, {
                qty: appState.qty,
                unitIdx: appState.unitIdx,
                currentKcal: totals.kcal,
                targetKcal: plan.target,
              })}</div>`
            : ""
        }
      `;
    } else if (appState.screen === "strategy") {
      headerEyebrow = "Your plan";
      headerTitle = "Strategy";
      bodyHtml = renderStrategyMarkup({ goal: appState.goal, rate: appState.rate, expenditure: appState.expenditure });
    } else if (appState.screen === "more") {
      headerEyebrow = "Account";
      headerTitle = "More";
      const statsStr = appState.units === "imperial" ? `5'8" · ${appState.currentLb.toFixed(1)} lb` : `173 cm · ${(appState.currentLb * 0.453592).toFixed(1)} kg`;
      bodyHtml = `
        <section class="card" style="display:flex;align-items:center;gap:12px;">
          <div class="av">JR</div>
          <div style="flex:1;"><span style="font-size:11.5px;color:var(--muted);display:block;">Welcome</span><b style="font-size:15px;">Jordan Ramirez</b></div>
        </section>
        <div class="grp-t">PREFERENCES</div>
        <div class="slist">
          <button type="button" class="srow2" id="fl-more-theme">
            <div class="ibadge">${iconSvg("sun")}</div>
            <div class="lbl">Appearance<small>${shellState.theme === "dark" ? "Dark" : "Light"}</small></div>
            ${iconSvg("chevronRight")}
          </button>
          <div class="srow2" style="cursor:default;">
            <div class="ibadge">${iconSvg("bell")}</div>
            <div class="lbl">Meal reminders</div>
            <button type="button" class="sw ${appState.reminders ? "on" : ""}" id="fl-more-rem" aria-label="Meal reminders"></button>
          </div>
          <button type="button" class="srow2" id="fl-more-units">
            <div class="ibadge">${iconSvg("units")}</div>
            <div class="lbl">Units &amp; stats<small>${statsStr}</small></div>
            ${iconSvg("chevronRight")}
          </button>
        </div>
        <div style="display:flex;gap:10px;margin-top:4px;">
          <button type="button" class="btn solid block" id="fl-more-signout">Sign out</button>
        </div>
      `;
    }

    phone.innerHTML = `
      <div class="flow-scroll">
        <header class="p-head">
          <div><span class="eyebrow">${headerEyebrow}</span><h1>${headerTitle}</h1></div>
          ${headerRight}
        </header>
        <main class="p-body">${bodyHtml}</main>
      </div>
      ${renderTabBarMarkup(appState.screen)}
    `;

    // Wire Tab Bar
    phone.querySelectorAll("[data-tab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        appState.screen = btn.dataset.tab;
        if (appState.screen === "addfood") appState.sheetOpen = true;
        logEvent(`Navigated -> ${appState.screen}`);
        renderPhone();
      });
    });

    // Screen-specific hooks
    if (appState.screen === "dashboard") {
      mountWeightChart(
        document.getElementById("flow-weight-card"),
        { range: appState.chartRange, selectedIdx: appState.chartIdx },
        (patch) => {
          if (patch.range) appState.chartRange = patch.range;
          if (typeof patch.selectedIdx === "number") appState.chartIdx = patch.selectedIdx;
          const pt = WEIGHT_SERIES[appState.chartRange][appState.chartIdx];
          if (pt) appState.currentLb = pt.w;
          logEvent(`Inspected weight point: ${pt.label} (${pt.w.toFixed(1)} lb)`);
          renderPhone();
        }
      );
    }

    if (appState.screen === "foodlog") {
      const rq = document.getElementById("fl-rail-q");
      rq.addEventListener("input", (e) => {
        document.getElementById("fl-rail-wrap").innerHTML = renderTimelineRailMarkup(appState.logDays, e.target.value);
        wireAddToday();
      });
      function wireAddToday() {
        const at = phone.querySelector("[data-add-today]");
        if (at) {
          at.addEventListener("click", () => {
            appState.screen = "addfood";
            appState.sheetOpen = true;
            logEvent("Food Log -> Add Food");
            renderPhone();
          });
        }
      }
      wireAddToday();
    }

    if (appState.screen === "addfood") {
      const cl = document.getElementById("fl-close-add");
      if (cl) {
        cl.addEventListener("click", () => {
          appState.screen = "foodlog";
          renderPhone();
        });
      }
      const aq = document.getElementById("fl-add-q");
      aq.addEventListener("input", (e) => {
        appState.searchQ = e.target.value;
        const pos = e.target.selectionStart;
        renderPhone();
        const restored = document.getElementById("fl-add-q");
        if (restored) {
          restored.focus();
          restored.setSelectionRange(pos, pos);
        }
      });
      phone.querySelectorAll("[data-fl-src]").forEach((c) => {
        c.addEventListener("click", () => {
          appState.sourceFilter = c.dataset.flSrc;
          renderPhone();
        });
      });
      phone.querySelectorAll("[data-fl-fid]").forEach((row) => {
        row.addEventListener("click", () => {
          appState.selectedFoodId = row.dataset.flFid;
          appState.qty = 1;
          appState.unitIdx = 0;
          appState.sheetOpen = true;
          renderPhone();
        });
      });
      phone.querySelectorAll("[data-qty-delta]").forEach((b) => {
        b.addEventListener("click", () => {
          appState.qty = Math.max(0.5, Math.round((appState.qty + parseFloat(b.dataset.qtyDelta)) * 10) / 10);
          renderPhone();
        });
      });
      phone.querySelectorAll("[data-unit-idx]").forEach((b) => {
        b.addEventListener("click", () => {
          appState.unitIdx = parseInt(b.dataset.unitIdx, 10);
          renderPhone();
        });
      });
      phone.querySelectorAll("[data-sheet-close]").forEach((b) => {
        b.addEventListener("click", () => {
          appState.sheetOpen = false;
          renderPhone();
        });
      });
      const addSubmit = phone.querySelector("[data-sheet-add]");
      if (addSubmit) {
        addSubmit.addEventListener("click", () => {
          const item = FOOD_CATALOG.find((f) => f.id === appState.selectedFoodId);
          if (!item) return;
          const factor = (appState.unitIdx === 1 ? item.altFactor : 1) * appState.qty;
          const kcal = Math.round(item.kcal * factor);
          appState.logDays[0].items.unshift({
            id: `logged-${Date.now()}`,
            name: item.name,
            meta: `Just now · ${item.location.split("·")[0].trim()}`,
            kcal,
            p: Math.round(item.p * factor),
            f: Math.round(item.f * factor),
            c: Math.round(item.c * factor),
            color: `var(--${item.dominant})`,
          });
          logEvent(`Logged ${item.name} (+${kcal} kcal)`);
          showToast(`Added ${item.name} (+${kcal} kcal)`);
          appState.screen = "dashboard";
          renderPhone();
        });
      }
    }

    if (appState.screen === "strategy") {
      phone.querySelectorAll("[data-goal]").forEach((b) => {
        b.addEventListener("click", () => {
          appState.goal = b.dataset.goal;
          appState.rate = appState.goal === "lose" ? -1.0 : appState.goal === "build" ? 0.5 : 0;
          logEvent(`Strategy updated -> ${appState.goal} (${appState.rate} lb/wk)`);
          renderPhone();
        });
      });
      phone.querySelectorAll("[data-rate]").forEach((b) => {
        b.addEventListener("click", () => {
          appState.rate = parseFloat(b.dataset.rate);
          logEvent(`Weekly pace -> ${appState.rate} lb/wk`);
          renderPhone();
        });
      });
    }

    if (appState.screen === "more") {
      document.getElementById("fl-more-theme").addEventListener("click", () => {
        toggleTheme();
        logEvent(`Theme toggled -> ${shellState.theme}`);
        renderPhone();
      });
      document.getElementById("fl-more-rem").addEventListener("click", () => {
        appState.reminders = !appState.reminders;
        logEvent(`Meal reminders -> ${appState.reminders}`);
        renderPhone();
      });
      document.getElementById("fl-more-units").addEventListener("click", () => {
        appState.units = appState.units === "imperial" ? "metric" : "imperial";
        logEvent(`Units -> ${appState.units}`);
        renderPhone();
      });
      document.getElementById("fl-more-signout").addEventListener("click", () => {
        appState.screen = "login";
        logEvent("Signed out -> Login");
        renderPhone();
      });
    }
  }

  root.querySelectorAll("[data-fscreen]").forEach((b) => {
    b.addEventListener("click", () => {
      appState.screen = b.dataset.fscreen;
      if (appState.screen === "addfood") appState.sheetOpen = true;
      logEvent(`Jumped -> ${appState.screen}`);
      renderPhone();
    });
  });

  document.getElementById("flow-reset").addEventListener("click", () => {
    appState.logDays = structuredClone(INITIAL_LOG_DAYS);
    appState.goal = "lose";
    appState.rate = -1.0;
    appState.currentLb = 164.2;
    appState.screen = "dashboard";
    logEvent("Reset shared state");
    renderPhone();
  });

  renderPhone();
}

// =========================================================================
// 3. SHELL NAVIGATION & INITIALIZATION
// =========================================================================
function setMode(nextMode) {
  shellState.mode = nextMode;
  const isLab = nextMode === "lab";
  document.getElementById("modeLabBtn").classList.toggle("active", isLab);
  document.getElementById("modeLabBtn").setAttribute("aria-selected", String(isLab));
  document.getElementById("modeFlowBtn").classList.toggle("active", !isLab);
  document.getElementById("modeFlowBtn").setAttribute("aria-selected", String(!isLab));

  document.getElementById("labNavGroups").classList.toggle("hidden", !isLab);
  document.getElementById("labView").classList.toggle("hidden", !isLab);
  document.getElementById("flowView").classList.toggle("hidden", isLab);

  document.getElementById("viewKicker").textContent = isLab ? "Interactive Asset Laboratory" : "Composed 390px Device Flow";
  document.getElementById("viewTitle").textContent = isLab ? "UI Assets & Component Behavior" : "End-to-End Asset Wiring";
  document.getElementById("viewSub").textContent = isLab
    ? "Every component below renders with live AggieMealPrep tokens. Interact directly or adjust controls to inspect state transitions, edge cases, and light/dark parity."
    : "All UI assets wired together inside a 390px iPhone frame. Log a food item in Add Food to see Food Log and Dashboard update live.";

  if (!isLab && !document.getElementById("flow-phone")) {
    buildFlowView();
  }
  syncThemeUi();
}

document.getElementById("modeLabBtn").addEventListener("click", () => setMode("lab"));
document.getElementById("modeFlowBtn").addEventListener("click", () => setMode("flow"));
document.getElementById("globalThemeBtn").addEventListener("click", () => toggleTheme());
document.getElementById("topThemeToggle").addEventListener("click", () => toggleTheme());

document.querySelectorAll("[data-jump]").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll("[data-jump]").forEach((b) => b.classList.toggle("active", b === btn));
    const target = document.getElementById(btn.dataset.jump);
    if (target) target.scrollIntoView({ behavior: "smooth", block: "start" });
  });
});

buildLabView();
