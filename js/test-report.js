"use strict";
const $ = (id) => document.getElementById(id);
const html = document.documentElement;
html.dataset.theme =
  localStorage.getItem("nc-theme") ||
  (matchMedia("(prefers-color-scheme:light)").matches ? "light" : "dark");
$("theme").onclick = () =>
  (html.dataset.theme = html.dataset.theme === "light" ? "dark" : "light");
const suites = [
  "Power integrity",
  "Signal acquisition",
  "Sampling & timing",
  "Data storage",
];
const rules = [
  ["Input supply", "V", 11.5, 12.5],
  ["Logic rail", "V", 3.2, 3.4],
  ["Reference voltage", "V", 2.45, 2.55],
  ["Idle current", "mA", 38, 55],
  ["Load current", "mA", 75, 110],
  ["Zero offset", "mV", -3, 3],
  ["Gain error", "%", -0.5, 0.5],
  ["Channel isolation", "dB", 65, 90],
  ["Baseline noise", "mV", 0, 1.5],
  ["Temperature reading", "°C", 18, 28],
  ["Sample interval", "ms", 9.9, 10.1],
  ["Clock drift", "ppm", -20, 20],
  ["Packet latency", "ms", 0, 12],
  ["Channel skew", "µs", 0, 50],
  ["Buffer utilization", "%", 20, 75],
  ["Write throughput", "MB/s", 4, 9],
  ["Flush time", "ms", 0, 50],
  ["Log rotation time", "ms", 0, 120],
  ["Read throughput", "MB/s", 6, 15],
  ["Archive size", "MB", 18, 24],
];
const pad = (n) => String(n).padStart(2, "0");
const time = (n) =>
  new Date(Date.UTC(2026, 11, 14, 10, 30, n)).toISOString().slice(11, 19);
const pct = (n, d) => ((100 * n) / d).toFixed(0) + "%";
let elapsed = 0;
const steps = rules.map(([name, unit, lo, hi], i) => {
  const start = elapsed,
    duration = 12 + ((i * 7) % 19);
  elapsed += duration;
  const values = Array.from({ length: 48 }, (_, j) => {
    let value =
      lo +
      (hi - lo) *
        (0.5 + 0.14 * Math.cos(j * 0.67 + i) + 0.09 * Math.sin(j * 2.36 - i));
    if (i === 1 && j >= 20 && j <= 23) value = 3.17 - (j - 20) * 0.01;
    if (i === 12 && j === 32) value = 14.8;
    return +value.toFixed(3);
  });
  const bad = values
    .map((v, j) => (v < lo || v > hi ? j : -1))
    .filter((j) => j >= 0);
  return {
    id: i + 1,
    label: "TC-" + pad(i + 1),
    name,
    unit,
    lo,
    hi,
    values,
    bad,
    start,
    duration,
    status: bad.length ? "fail" : "pass",
  };
});
const failed = (rows) => rows.filter((s) => s.bad.length);
const failures = failed(steps);
const badge = (n, m = 1) =>
  '<span class="badge ' +
  (n ? "fail" : "pass") +
  '">' +
  (n ? (m === 1 ? "Fail" : n + " failed") : "Pass") +
  "</span>";
$("result").innerHTML = badge(failures.length);
$("meta").innerHTML = [
  ["Device under test", "DAQ-04"],
  ["Run", "DEMO-014"],
  ["Start · UTC", time(0)],
  ["End · UTC", time(elapsed)],
  ["Duration", Math.floor(elapsed / 60) + "m " + (elapsed % 60) + "s"],
  ["Pass rate", pct(steps.length - failures.length, steps.length)],
]
  .map(([k, v]) => "<div><small>" + k + "</small>" + v + "</div>")
  .join("");
$("totals").textContent =
  steps.length - failures.length + " passed · " + failures.length + " failed";
function plot(s) {
  const { values: v, lo, hi, bad } = s;
  const floor = Math.min(lo, ...v),
    ceil = Math.max(hi, ...v);
  const x = (i) => 12 + (i * 416) / (v.length - 1),
    y = (a) => 12 + (104 * (ceil - a)) / (ceil - floor);
  return (
    "<figure><figcaption><span>" +
    s.unit +
    " · 48 samples</span><span>Shaded acceptance band</span></figcaption>" +
    '<svg viewBox="0 0 440 135" role="img" aria-label="' +
    s.name +
    " with " +
    bad.length +
    ' samples outside limits">' +
    '<rect x="12" width="416" y="' +
    y(hi) +
    '" height="' +
    (y(lo) - y(hi)) +
    '" fill="var(--pass)" fill-opacity=".08" stroke="var(--pass)" stroke-opacity=".6" stroke-dasharray="4 4"/>' +
    '<polyline fill="none" stroke="var(--accent)" stroke-width="2" points="' +
    v.map((a, i) => x(i) + "," + y(a)).join(" ") +
    '"/>' +
    v
      .map(
        (a, i) =>
          '<circle cx="' +
          x(i) +
          '" cy="' +
          y(a) +
          '" r="' +
          (bad.includes(i) ? 4 : 3) +
          '" fill="' +
          (bad.includes(i) ? "var(--fail)" : "var(--accent)") +
          '"><title>Sample ' +
          (i + 1) +
          " · " +
          a +
          " " +
          s.unit +
          "</title></circle>",
      )
      .join("") +
    "</svg><figcaption><span>" +
    time(s.start) +
    "</span><span>" +
    time(s.start + s.duration) +
    "</span></figcaption></figure>"
  );
}
function detail(s) {
  const fields = [
    ["Low limit", s.lo],
    ["High limit", s.hi],
    ["Failures", s.bad.length + " / " + s.values.length],
    ["Minimum", Math.min(...s.values)],
    ["Maximum", Math.max(...s.values)],
    [
      "Mean",
      +(s.values.reduce((a, b) => a + b, 0) / s.values.length).toFixed(3),
    ],
  ];
  return (
    '<details class="step ' +
    s.status +
    '" id="step-' +
    s.id +
    '"><summary><span class="id">' +
    s.label +
    "</span><strong>" +
    s.name +
    "</strong><time>" +
    time(s.start) +
    " · " +
    s.duration +
    " s</time>" +
    badge(s.bad.length) +
    "</summary>" +
    '<div class="detail"><div><h3>' +
    s.name +
    " (" +
    s.unit +
    ")</h3><p>Every reading must fall between " +
    s.lo +
    " and " +
    s.hi +
    " " +
    s.unit +
    ', inclusive.</p><p class="flag">' +
    (s.bad.length
      ? "Outside limits at sample " + s.bad.map((j) => j + 1).join(", ") + "."
      : "All readings within limits.") +
    "</p><dl>" +
    fields
      .map(([k, v]) => "<div><dt>" + k + "</dt><dd>" + v + "</dd></div>")
      .join("") +
    "</dl></div>" +
    plot(s) +
    "</div></details>"
  );
}
let visible = [],
  cursor = 0;
function render() {
  const n = +$("size").value,
    term = $("find").value.trim().toLowerCase();
  visible = steps.filter(
    (s) =>
      (!$("status").value || s.status === $("status").value) &&
      [s.label, s.name, s.unit, suites[Math.floor((s.id - 1) / 5)]]
        .join(" ")
        .toLowerCase()
        .includes(term),
  );
  let content = "";
  for (let i = 0; i < steps.length; i += n) {
    const batch = visible.filter((s) => s.id > i && s.id <= i + n);
    if (!batch.length) continue;
    const fail = failed(batch).length;
    const name =
      n === 5 ? suites[i / 5] : "Steps " + pad(i + 1) + " – " + pad(i + n);
    content +=
      '<details class="group" ' +
      (fail || term || n > 5 || !content ? "open" : "") +
      "><summary><span>" +
      name +
      "</span><small>" +
      batch.length +
      " checks</small>" +
      badge(fail, batch.length) +
      "</summary>" +
      batch.map(detail).join("") +
      "</details>";
  }
  $("groups").innerHTML =
    content || "<p>No matching checks. Try another ID or result.</p>";
  $("export").disabled = $("print").disabled = !visible.length;
  document
    .querySelectorAll("#rail button")
    .forEach((b) => b.removeAttribute("aria-current"));
}
function jump(s) {
  $("find").value = $("status").value = "";
  render();
  const row = $("step-" + s.id);
  row.parentElement.open = row.open = true;
  $("rail").children[s.id - 1].setAttribute("aria-current", "step");
  row.querySelector("summary").focus({ preventScroll: true });
  row.scrollIntoView({
    block: "center",
    behavior: matchMedia("(prefers-reduced-motion:reduce)").matches
      ? "auto"
      : "smooth",
  });
}
steps.forEach((s) => {
  const b = document.createElement("button");
  b.textContent = pad(s.id);
  b.title = s.label + " · " + s.name + " · " + s.status;
  b.setAttribute("aria-label", b.title);
  b.className = s.status;
  b.onclick = () => jump(s);
  $("rail").append(b);
});
$("find").oninput = $("size").onchange = $("status").onchange = render;
$("next").onclick = () => jump(failures[cursor++ % failures.length]);
$("next").disabled = !failures.length;
const expand = (open) =>
  document.querySelectorAll("#groups details").forEach((d) => (d.open = open));
$("expand").onclick = () => expand(true);
$("collapse").onclick = () => expand(false);
let closed = [];
window.onbeforeprint = () => {
  closed = Array.from(document.querySelectorAll("#groups details:not([open])"));
  expand(true);
};
window.onafterprint = () => closed.forEach((el) => (el.open = false));
$("print").onclick = () => window.print();
$("export").onclick = () => {
  const rows = [
    "Step,Check,Unit,Start UTC,Duration s,Low,High,Sample,Value,Result",
  ];
  for (const s of visible)
    s.values.forEach((v, i) =>
      rows.push(
        [
          s.label,
          s.name,
          s.unit,
          time(s.start),
          s.duration,
          s.lo,
          s.hi,
          i + 1,
          v,
          s.bad.includes(i) ? "fail" : "pass",
        ].join(","),
      ),
    );
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([rows.join("\r\n")], { type: "text/csv;charset=utf-8" }),
  );
  a.download = "demo-014.csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
};
render();
$("step-2").open = true;
