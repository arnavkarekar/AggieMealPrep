import { iconSvg, brandLockupHtml } from "../assets/icons.js";

// Shared Domain Data for AggieMealPrep Assets
export const FOOD_CATALOG = [
  {
    id: "sbisa-chicken",
    name: "Grilled chicken breast",
    source: "Dining halls",
    location: "Sbisa · Mongolian Grill",
    section: "Sbisa · Today",
    sectionMeta: "Mongolian Grill",
    baseUnit: "6 oz",
    altUnit: "100 g",
    altFactor: 0.588,
    kcal: 260,
    p: 48,
    f: 6,
    c: 0,
    dominant: "p",
  },
  {
    id: "sbisa-stirfry",
    name: "Chicken & broccoli stir-fry",
    source: "Dining halls",
    location: "Sbisa · Mongolian Grill",
    section: "Sbisa · Today",
    sectionMeta: "Mongolian Grill",
    baseUnit: "1 cup",
    altUnit: "100 g",
    altFactor: 0.48,
    kcal: 240,
    p: 24,
    f: 9,
    c: 14,
    dominant: "p",
  },
  {
    id: "sbisa-rice",
    name: "Chicken fried rice",
    source: "Dining halls",
    location: "Sbisa · Mongolian Grill",
    section: "Sbisa · Today",
    sectionMeta: "Mongolian Grill",
    baseUnit: "1 cup",
    altUnit: "100 g",
    altFactor: 0.52,
    kcal: 330,
    p: 14,
    f: 11,
    c: 42,
    dominant: "k",
  },
  {
    id: "cfa-sandwich",
    name: "Grilled chicken sandwich",
    source: "Restaurants",
    location: "Chick-fil-A · MSC",
    section: "Restaurants · Northgate & MSC",
    sectionMeta: "MSC",
    baseUnit: "1 sandwich",
    altUnit: "100 g",
    altFactor: 0.45,
    kcal: 420,
    p: 43,
    f: 15,
    c: 40,
    dominant: "p",
  },
  {
    id: "cfa-nuggets",
    name: "Grilled nuggets",
    source: "Restaurants",
    location: "Chick-fil-A · MSC",
    section: "Restaurants · Northgate & MSC",
    sectionMeta: "MSC",
    baseUnit: "8 ct",
    altUnit: "12 ct",
    altFactor: 1.5,
    kcal: 130,
    p: 25,
    f: 3,
    c: 1,
    dominant: "p",
  },
  {
    id: "duncan-oats",
    name: "Steel-cut oats & berries",
    source: "Dining halls",
    location: "Duncan · Breakfast Bar",
    section: "Duncan · Today",
    sectionMeta: "Breakfast Bar",
    baseUnit: "1 cup",
    altUnit: "100 g",
    altFactor: 0.44,
    kcal: 180,
    p: 6,
    f: 3,
    c: 32,
    dominant: "k",
  },
  {
    id: "duncan-salmon",
    name: "Baked salmon fillet",
    source: "Dining halls",
    location: "Duncan · Chef Line",
    section: "Duncan · Today",
    sectionMeta: "Chef Line",
    baseUnit: "5 oz",
    altUnit: "100 g",
    altFactor: 0.705,
    kcal: 300,
    p: 32,
    f: 18,
    c: 0,
    dominant: "p",
  },
  {
    id: "my-alfredo",
    name: "Mom's chicken alfredo",
    source: "My Foods",
    location: "My Foods · 350 g bowl",
    section: "My Foods",
    sectionMeta: "Saved recipe",
    baseUnit: "1 bowl",
    altUnit: "0.5 bowl",
    altFactor: 0.5,
    kcal: 610,
    p: 34,
    f: 22,
    c: 58,
    dominant: "k",
  },
  {
    id: "my-shake",
    name: "Whey isolate shake",
    source: "My Foods",
    location: "My Foods · 1 scoop",
    section: "My Foods",
    sectionMeta: "Saved recipe",
    baseUnit: "1 scoop",
    altUnit: "2 scoops",
    altFactor: 2.0,
    kcal: 130,
    p: 27,
    f: 1,
    c: 2,
    dominant: "p",
  },
];

export const INITIAL_LOG_DAYS = [
  {
    id: "2025-11-25",
    dayNum: "25",
    dow: "Tue",
    today: true,
    items: [
      { id: "e1", name: "Egg White & Spinach Scramble", meta: "7:42 AM · Duncan", kcal: 230, p: 28, f: 5, c: 6, color: "var(--k)" },
      { id: "e2", name: "Steel-Cut Oats, 1 cup", meta: "7:45 AM · Duncan", kcal: 180, p: 6, f: 3, c: 32, color: "var(--k)" },
      { id: "e3", name: "Grilled Chicken Burrito Bowl", meta: "12:18 PM · Chipotle", kcal: 520, p: 46, f: 16, c: 48, color: "var(--p)" },
      { id: "e4", name: "Baked Salmon, 5oz", meta: "6:30 PM · Duncan", kcal: 300, p: 32, f: 18, c: 0, color: "var(--p)" },
      { id: "e5", name: "Protein Shake", meta: "6:32 PM · My Foods", kcal: 130, p: 27, f: 1, c: 2, color: "var(--f)" },
    ],
  },
  {
    id: "2025-11-24",
    dayNum: "24",
    dow: "Mon",
    today: false,
    items: [
      { id: "e6", name: "Overnight Oats", meta: "7:30 AM · My Foods", kcal: 310, p: 18, f: 7, c: 42, color: "var(--brand)" },
      { id: "e7", name: "Chicken Caesar Wrap", meta: "12:40 PM · Sbisa", kcal: 460, p: 36, f: 18, c: 38, color: "var(--brand)" },
      { id: "e8", name: "Roasted Salmon", meta: "6:45 PM · Duncan", kcal: 340, p: 34, f: 20, c: 4, color: "var(--brand)" },
    ],
  },
  {
    id: "2025-11-23",
    dayNum: "23",
    dow: "Sun",
    today: false,
    items: [
      { id: "e9", name: "Greek Yogurt Bowl", meta: "8:10 AM · My Foods", kcal: 240, p: 22, f: 4, c: 28, color: "var(--brand)" },
      { id: "e10", name: "Turkey Club, Panera", meta: "1:05 PM · Restaurant", kcal: 480, p: 31, f: 19, c: 44, color: "var(--brand)" },
    ],
  },
];

export const WEIGHT_SERIES = {
  "7D": [
    { label: "Nov 19", w: 165.4 },
    { label: "Nov 20", w: 165.1 },
    { label: "Nov 21", w: 165.3 },
    { label: "Nov 22", w: 164.8 },
    { label: "Nov 23", w: 164.5 },
    { label: "Nov 24", w: 164.9 },
    { label: "Nov 25", w: 164.2 },
    { label: "Nov 26", w: 164.3 },
  ],
  "14D": [
    { label: "Nov 12", w: 166.8 },
    { label: "Nov 14", w: 166.2 },
    { label: "Nov 16", w: 166.5 },
    { label: "Nov 18", w: 165.6 },
    { label: "Nov 20", w: 165.1 },
    { label: "Nov 22", w: 164.8 },
    { label: "Nov 24", w: 164.9 },
    { label: "Nov 25", w: 164.2 },
  ],
  "30D": [
    { label: "Oct 27", w: 168.4 },
    { label: "Nov 01", w: 167.9 },
    { label: "Nov 05", w: 167.2 },
    { label: "Nov 09", w: 166.9 },
    { label: "Nov 13", w: 166.3 },
    { label: "Nov 17", w: 165.7 },
    { label: "Nov 21", w: 165.1 },
    { label: "Nov 25", w: 164.2 },
  ],
};

// Arc geometry: r=90, sweep=270deg (135deg to 405deg)
const ARC_LENGTH = 2 * Math.PI * 90 * (270 / 360); // 424.115

export function renderGaugeMarkup(eaten, target) {
  const safeTarget = Math.max(1, target);
  const ratio = Math.max(0, Math.min(1, eaten / safeTarget));
  const diff = target - eaten;
  const over = diff < 0;
  const dashOffset = ARC_LENGTH * (1 - ratio);
  const strokeColor = over ? "var(--bad)" : "var(--brand)";
  const primaryNum = Math.abs(diff).toLocaleString();
  const subLabel = over ? "kcal over" : "kcal left";

  return `
    <div class="gaugewrap ${over ? "is-over" : ""}" role="img" aria-label="${eaten.toLocaleString()} of ${target.toLocaleString()} kcal eaten, ${primaryNum} ${subLabel}">
      <svg viewBox="0 0 220 196" aria-hidden="true">
        <path d="M46.36,173.64 A90,90 0 1 1 173.64,173.64"
          fill="none" stroke="var(--track)" stroke-width="14" stroke-linecap="round"></path>
        <path class="gauge-fill" d="M46.36,173.64 A90,90 0 1 1 173.64,173.64"
          fill="none" stroke="${strokeColor}" stroke-width="14" stroke-linecap="round"
          stroke-dasharray="${ARC_LENGTH.toFixed(2)}"
          stroke-dashoffset="${dashOffset.toFixed(2)}"
          style="opacity:${ratio <= 0 ? 0 : 1}"></path>
      </svg>
      <div class="mid">
        <b>${primaryNum}</b>
        <span>${subLabel}<br>${eaten.toLocaleString()} of ${target.toLocaleString()}</span>
      </div>
    </div>
  `;
}

export function renderMacroBarsMarkup({ p, pGoal, c, cGoal, f, fGoal }) {
  const pct = (val, goal) => Math.max(0, Math.min(100, Math.round((val / Math.max(1, goal)) * 100)));
  return `
    <div class="mtot">
      <div class="mt">
        <div class="lab"><i style="background:var(--p)"></i>Protein</div>
        <b>${Math.round(p)}g<small>/${pGoal}g</small></b>
        <div class="tr"><div style="width:${pct(p, pGoal)}%;background:var(--p)"></div></div>
      </div>
      <div class="mt">
        <div class="lab"><i style="background:var(--c)"></i>Carbs</div>
        <b>${Math.round(c)}g<small>/${cGoal}g</small></b>
        <div class="tr"><div style="width:${pct(c, cGoal)}%;background:var(--c)"></div></div>
      </div>
      <div class="mt">
        <div class="lab"><i style="background:var(--f)"></i>Fat</div>
        <b>${Math.round(f)}g<small>/${fGoal}g</small></b>
        <div class="tr"><div style="width:${pct(f, fGoal)}%;background:var(--f)"></div></div>
      </div>
    </div>
  `;
}

export function mountWeightChart(container, state, onSelectPoint) {
  const series = state.series || WEIGHT_SERIES[state.range || "7D"];
  const selectedIdx = typeof state.selectedIdx === "number" ? state.selectedIdx : series.length - 2;
  const active = series[Math.max(0, Math.min(series.length - 1, selectedIdx))];
  const first = series[0];
  const delta = active.w - first.w;
  const deltaSign = delta <= 0 ? "↓" : "↑";

  const minW = Math.min(...series.map((d) => d.w)) - 0.6;
  const maxW = Math.max(...series.map((d) => d.w)) + 0.6;
  const span = Math.max(0.5, maxW - minW);

  const coords = series.map((pt, i) => {
    const x = 10 + (i / Math.max(1, series.length - 1)) * 300;
    const y = 84 - ((pt.w - minW) / span) * 58;
    return { ...pt, x, y, i };
  });

  const pathD = coords.map((pt, i) => `${i === 0 ? "M" : "L"}${pt.x.toFixed(1)},${pt.y.toFixed(1)}`).join(" ");
  const selPt = coords[Math.max(0, Math.min(coords.length - 1, selectedIdx))];
  const pillX = Math.max(36, Math.min(284, selPt.x));
  const pillY = Math.max(16, selPt.y - 26);

  container.innerHTML = `
    <div class="chart-head">
      <div class="stat">
        <b>${active.w.toFixed(1)}<small style="font-size:14px;font-weight:400;"> lb</small></b>
        <span>${deltaSign} ${Math.abs(delta).toFixed(1)} lb since ${first.label} · ${active.label}</span>
      </div>
      <div class="seg" role="group" aria-label="Trend range">
        ${["7D", "14D", "30D"].map((r) => `<button type="button" data-range="${r}" class="${(state.range || "7D") === r ? "on" : ""}">${r}</button>`).join("")}
      </div>
    </div>
    <svg class="bigchart" viewBox="0 0 320 112" style="height:112px;">
      <line x1="10" y1="26" x2="310" y2="26" stroke="var(--line)" stroke-dasharray="3 3"></line>
      <line x1="10" y1="56" x2="310" y2="56" stroke="var(--line)" stroke-dasharray="3 3"></line>
      <line x1="10" y1="86" x2="310" y2="86" stroke="var(--line)" stroke-dasharray="3 3"></line>
      <path d="${pathD}" fill="none" stroke="var(--ink)" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"></path>
      <line x1="${selPt.x.toFixed(1)}" y1="${selPt.y.toFixed(1)}" x2="${selPt.x.toFixed(1)}" y2="92" stroke="var(--brand-text)" stroke-width="1" stroke-dasharray="2 2"></line>
      ${coords
        .map(
          (pt) => `
          <g class="chart-hit" data-idx="${pt.i}" tabindex="0" role="button" aria-label="${pt.label}: ${pt.w.toFixed(1)} lb">
            <circle cx="${pt.x.toFixed(1)}" cy="${pt.y.toFixed(1)}" r="12" fill="transparent"></circle>
            <circle cx="${pt.x.toFixed(1)}" cy="${pt.y.toFixed(1)}" r="${pt.i === selPt.i ? 4.5 : 2.5}"
              fill="${pt.i === selPt.i ? "var(--surface)" : "var(--ink)"}"
              stroke="${pt.i === selPt.i ? "var(--brand-text)" : "none"}"
              stroke-width="2.2"></circle>
          </g>
        `
        )
        .join("")}
      <rect x="${(pillX - 33).toFixed(1)}" y="${(pillY - 12).toFixed(1)}" width="66" height="20" rx="10" fill="var(--sunken)" stroke="var(--line-strong)"></rect>
      <text x="${pillX.toFixed(1)}" y="${(pillY + 2).toFixed(1)}" text-anchor="middle" font-size="10.5" font-weight="600" style="fill:var(--ink)">${selPt.w.toFixed(1)} lb</text>
    </svg>
  `;

  container.querySelectorAll("[data-range]").forEach((btn) => {
    btn.addEventListener("click", () => {
      onSelectPoint({ range: btn.dataset.range, selectedIdx: WEIGHT_SERIES[btn.dataset.range].length - 1 });
    });
  });

  container.querySelectorAll("[data-idx]").forEach((hit) => {
    const idx = parseInt(hit.dataset.idx, 10);
    hit.addEventListener("click", () => onSelectPoint({ selectedIdx: idx }));
    hit.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        onSelectPoint({ selectedIdx: idx });
      }
    });
  });
}

export function renderGoalBarMarkup({ startLb = 178, currentLb = 164.2, goalLb = 150 }) {
  const totalSpan = Math.max(1, startLb - goalLb);
  const doneSpan = startLb - currentLb;
  const pct = Math.max(0, Math.min(100, (doneSpan / totalSpan) * 100));
  const remaining = Math.max(0, currentLb - goalLb);
  const weeksLeft = Math.ceil(remaining); // 1 lb/wk pace
  const targetDate = new Date(2025, 10, 25);
  targetDate.setDate(targetDate.getDate() + weeksLeft * 7);
  const dateLabel = targetDate.toLocaleDateString("en-US", { month: "short", day: "numeric" });

  return `
    <div class="sec-t">
      <h2>Goal Progress</h2>
      <span class="more">${startLb} → ${goalLb} lb</span>
    </div>
    <div class="pbar" role="progressbar" aria-valuenow="${Math.round(pct)}" aria-valuemin="0" aria-valuemax="100">
      <div class="pbar-fill" style="width:${pct.toFixed(1)}%"></div>
      <span class="tick" style="left:${pct.toFixed(1)}%"></span>
    </div>
    <div class="kv">
      <span>${remaining.toFixed(1)} lb to goal (${Math.round(pct)}%)</span>
      <b>${remaining === 0 ? "Goal reached" : `${dateLabel} target`}</b>
    </div>
  `;
}

export function renderTimelineRailMarkup(days, query = "", selectedEntryId = null) {
  const normQ = query.trim().toLowerCase();
  const filtered = days
    .map((d) => {
      const dayMatch = `${d.dayNum} ${d.dow}`.toLowerCase().includes(normQ);
      const items = normQ
        ? d.items.filter((it) => dayMatch || it.name.toLowerCase().includes(normQ) || it.meta.toLowerCase().includes(normQ))
        : d.items;
      return { ...d, items };
    })
    .filter((d) => !normQ || d.items.length > 0);

  if (filtered.length === 0) {
    return `<div class="rail-empty">No meals match "${escapeHtml(query)}". Try "Duncan", "Sbisa", or a day number.</div>`;
  }

  return `
    <div class="rail">
      ${filtered
        .map(
          (day) => `
          <div class="rail-day">
            <div class="rail-date ${day.today ? "today" : ""}">
              <b>${day.dayNum}</b>
              <span>${day.dow}</span>
            </div>
            <div class="rail-events">
              ${
                day.items.length === 0
                  ? `<div class="rail-empty">No foods logged yet for ${day.dow} ${day.dayNum}.</div>`
                  : day.items
                      .map(
                        (item) => `
                      <button type="button" class="rail-card" data-entry-id="${item.id}" data-day-id="${day.id}"
                        style="border-left-color:${item.color};${selectedEntryId === item.id ? "background:var(--brand-soft);" : ""}">
                        <div class="nm">
                          <b>${escapeHtml(item.name)}</b>
                          <span>${escapeHtml(item.meta)}</span>
                        </div>
                        <div class="kc">${item.kcal}<small>kcal</small></div>
                      </button>
                    `
                      )
                      .join("")
              }
              ${
                day.today
                  ? `<button type="button" class="pill-btn" data-add-today="true" style="width:100%;justify-content:center;margin-top:2px;">
                      ${iconSvg("plus")}Add food to today
                    </button>`
                  : ""
              }
            </div>
          </div>
        `
        )
        .join("")}
    </div>
  `;
}

export function renderFoodSheetMarkup(food, { qty = 1, unitIdx = 0, currentKcal = 1295, targetKcal = 1850 } = {}) {
  if (!food) return "";
  const factor = (unitIdx === 1 ? food.altFactor : 1) * qty;
  const kcal = Math.round(food.kcal * factor);
  const p = Math.round(food.p * factor);
  const f = Math.round(food.f * factor);
  const c = Math.round(food.c * factor);
  const pPct = Math.min(100, Math.round((p / 165) * 100));
  const fPct = Math.min(100, Math.round((f / 62) * 100));
  const cPct = Math.min(100, Math.round((c / 158) * 100));
  const afterLeft = targetKcal - (currentKcal + kcal);
  const over = afterLeft < 0;

  return `
    <section class="sheet" aria-label="Selected food">
      <div class="grab" data-sheet-close="true" title="Collapse sheet"></div>
      <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;">
        <div>
          <span class="eyebrow">${escapeHtml(food.location)}</span>
          <h2 style="margin:4px 0 14px;">${escapeHtml(food.name)}</h2>
        </div>
        <button type="button" class="icon-btn" data-sheet-close="true" aria-label="Close food sheet" style="width:32px;height:32px;">
          ${iconSvg("close")}
        </button>
      </div>
      <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;">
        <div class="qty">
          <button type="button" class="icon-btn" data-qty-delta="-0.5" aria-label="Decrease serving" ${qty <= 0.5 ? "disabled" : ""}>${iconSvg("minus")}</button>
          <span class="num">${qty}</span>
          <button type="button" class="icon-btn" data-qty-delta="0.5" aria-label="Increase serving">${iconSvg("plus")}</button>
        </div>
        <div class="seg" role="group" aria-label="Serving unit">
          <button type="button" data-unit-idx="0" class="${unitIdx === 0 ? "on" : ""}" aria-pressed="${unitIdx === 0}">${escapeHtml(food.baseUnit)}</button>
          <button type="button" data-unit-idx="1" class="${unitIdx === 1 ? "on" : ""}" aria-pressed="${unitIdx === 1}">${escapeHtml(food.altUnit)}</button>
        </div>
      </div>
      <div class="big-k" style="margin:18px 0 8px;">${kcal}<small>kcal</small></div>
      <div class="mrow"><span class="lab"><i style="background:var(--p)"></i>Protein</span><div class="tr"><div style="width:${pPct}%;background:var(--p)"></div></div><b>${p} g</b></div>
      <div class="mrow"><span class="lab"><i style="background:var(--f)"></i>Fat</span><div class="tr"><div style="width:${fPct}%;background:var(--f)"></div></div><b>${f} g</b></div>
      <div class="mrow"><span class="lab"><i style="background:var(--c)"></i>Carbs</span><div class="tr"><div style="width:${cPct}%;background:var(--c)"></div></div><b>${c} g</b></div>
      <div class="after ${over ? "is-over" : ""}">
        <span>After adding</span>
        <b>${Math.abs(afterLeft).toLocaleString()} kcal ${over ? "over" : "left"}</b>
      </div>
      <button type="button" class="btn solid block" data-sheet-add="true">Add to today (${kcal} kcal)</button>
    </section>
  `;
}

export function computeStrategyPlan({ goal = "lose", rate = -1.0, expenditure = 2350 }) {
  const delta = goal === "maintain" ? 0 : Math.round(rate * 500);
  const target = Math.max(1200, expenditure + delta);
  const protein = goal === "build" ? 175 : 165;
  const fat = Math.round((target * 0.3) / 9);
  const carbs = Math.max(40, Math.round((target - protein * 4 - fat * 9) / 4));
  const goalChip =
    goal === "maintain"
      ? "Goal: Maintain weight"
      : goal === "build"
      ? `Goal: Gain ${Math.abs(rate).toFixed(1)} lb / week`
      : `Goal: Lose ${Math.abs(rate).toFixed(1)} lb / week`;
  const op = delta < 0 ? "−" : "+";
  const opLabel = delta < 0 ? "Deficit" : delta === 0 ? "Adjustment" : "Surplus";
  const pH = Math.max(24, Math.min(54, Math.round((protein / 200) * 54)));
  const fH = Math.max(18, Math.min(40, Math.round((fat / 100) * 40)));
  return { delta, target, protein, fat, carbs, goalChip, op, opLabel, pH, fH };
}

export function renderStrategyMarkup({ goal = "lose", rate = -1.0, expenditure = 2350 } = {}) {
  const plan = computeStrategyPlan({ goal, rate, expenditure });
  const days = ["S", "M", "T", "W", "T", "F", "S"];
  const rateOptions =
    goal === "lose"
      ? [-0.5, -1.0, -1.5]
      : goal === "build"
      ? [0.25, 0.5, 0.75]
      : [0];

  const explainer =
    goal === "maintain"
      ? `Based on your logged weight and intake, we estimate you burn about <b style="color:var(--ink);font-weight:600;">${expenditure.toLocaleString()} kcal</b> a day. To maintain your current weight, your daily target matches your expenditure.`
      : goal === "build"
      ? `Based on your logged weight and intake, we estimate you burn about <b style="color:var(--ink);font-weight:600;">${expenditure.toLocaleString()} kcal</b> a day. To gain <b style="color:var(--ink);font-weight:600;">${Math.abs(rate)} lb a week</b>, we add a <b style="color:var(--ink);font-weight:600;">${Math.abs(plan.delta)} kcal</b> surplus to support lean muscle growth.`
      : `Based on your logged weight and intake, we estimate you burn about <b style="color:var(--ink);font-weight:600;">${expenditure.toLocaleString()} kcal</b> a day. To lose <b style="color:var(--ink);font-weight:600;">${Math.abs(rate)} lb a week</b>, we set your target <b style="color:var(--ink);font-weight:600;">${Math.abs(plan.delta)} kcal</b> below that for steady campus energy.`;

  return `
    <div style="display:flex;flex-direction:column;gap:14px;">
      <div class="seg" style="width:100%;" role="group" aria-label="Goal mode">
        <button type="button" style="flex:1;" data-goal="lose" class="${goal === "lose" ? "on" : ""}">Lose fat</button>
        <button type="button" style="flex:1;" data-goal="maintain" class="${goal === "maintain" ? "on" : ""}">Maintain</button>
        <button type="button" style="flex:1;" data-goal="build" class="${goal === "build" ? "on" : ""}">Build</button>
      </div>
      ${
        goal !== "maintain"
          ? `<div class="chips" role="group" aria-label="Weekly pace">
              ${rateOptions
                .map(
                  (r) =>
                    `<button type="button" data-rate="${r}" class="chip ${Math.abs(rate - r) < 0.01 ? "on" : ""}">${r > 0 ? "+" : "−"}${Math.abs(r)} lb/wk</button>`
                )
                .join("")}
            </div>`
          : ""
      }
      <div class="chip" style="background:var(--brand-soft);border-color:transparent;color:var(--brand-text);font-weight:600;width:max-content;cursor:default;">${plan.goalChip}</div>
      <section class="card" aria-label="How your target was set">
        <div class="sec-t"><h2>How we set your target</h2></div>
        <svg class="bigchart" viewBox="0 0 320 62" style="height:62px;margin-top:0;" preserveAspectRatio="none">
          <path d="M4,20 L50,24 L96,18 L142,28 L188,22 L234,30 L280,24 L316,32" fill="none" stroke="var(--exp)" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"></path>
        </svg>
        <p style="font-size:13.5px;color:var(--muted);line-height:1.58;margin-top:10px;">${explainer}</p>
        <div class="eq">
          <div class="t"><b>${expenditure.toLocaleString()}</b><span><i style="background:var(--exp)"></i>Expenditure</span></div>
          <span class="op" aria-hidden="true">${plan.op}</span>
          <div class="t"><b>${Math.abs(plan.delta)}</b><span>${plan.opLabel}</span></div>
          <span class="op" aria-hidden="true">=</span>
          <div class="t"><b>${plan.target.toLocaleString()}</b><span>Target</span></div>
        </div>
      </section>
      <section class="card" aria-label="This week's targets">
        <div class="sec-t"><h2>This Week's Targets</h2><span class="more">${plan.carbs}g Carbs</span></div>
        <div class="prog">
          ${days
            .map(
              (d) => `
              <div class="pcol">
                <div class="kt">${plan.target}</div>
                <div class="blk" style="height:${plan.pH}%;background:var(--p);color:var(--on-p)">${plan.protein}g</div>
                <div class="blk" style="height:${plan.fH}%;background:var(--f);color:var(--on-f)">${plan.fat}g</div>
                <div class="dl">${d}</div>
              </div>
            `
            )
            .join("")}
        </div>
      </section>
    </div>
  `;
}

export function renderTabBarMarkup(activeTab = "dashboard") {
  const items = [
    { id: "dashboard", label: "Dashboard", icon: "dashboard" },
    { id: "foodlog", label: "Food Log", icon: "foodLog" },
    { id: "addfood", label: "Log food", icon: "plus", plus: true },
    { id: "strategy", label: "Strategy", icon: "strategy" },
    { id: "more", label: "More", icon: "more" },
  ];
  return `
    <nav class="v2-tabs" aria-label="Main navigation">
      ${items
        .map((it) =>
          it.plus
            ? `<button type="button" class="tab-plus" data-tab="${it.id}" aria-label="${it.label}">${iconSvg(it.icon)}</button>`
            : `<button type="button" class="${activeTab === it.id ? "on" : ""}" data-tab="${it.id}">${iconSvg(it.icon)}${it.label}</button>`
        )
        .join("")}
    </nav>
  `;
}

export function renderBrandLockup() {
  return brandLockupHtml();
}

export function escapeHtml(str) {
  return String(str)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}
