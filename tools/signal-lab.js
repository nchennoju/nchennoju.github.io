"use strict";
const $ = (id) => document.getElementById(id),
  root = document.documentElement;
try {
  root.dataset.theme =
    localStorage.getItem("nc-theme") ||
    (matchMedia("(prefers-color-scheme:light)").matches ? "light" : "dark");
} catch {}
const css = (k) =>
  getComputedStyle(root)
    .getPropertyValue("--" + k)
    .trim();
const fmt = (x) => (Number.isFinite(x) ? String(+x.toPrecision(6)) : "—");
const finite = Number.isFinite;
const sum = (a) => a.reduce((s, v) => s + v, 0),
  mean = (a) => sum(a) / a.length;
function median(a) {
  const v = a.slice().sort((x, y) => x - y);
  return (v[Math.floor(v.length / 2)] + v[Math.floor((v.length - 1) / 2)]) / 2;
}
function stats(a) {
  const v = a.filter(finite),
    m = mean(v),
    variance =
      v.length < 2
        ? NaN
        : v.every((x) => x === v[0])
          ? 0
          : sum(v.map((x) => (x - m) ** 2)) / (v.length - 1);
  return {
    m,
    variance,
    n: v.length,
    std: Math.sqrt(variance),
    rms: Math.sqrt(mean(v.map((x) => x * x))),
  };
}
function node(tag, text) {
  let n = document.createElement(tag);
  n.textContent = text;
  return n;
}
function warn(s = "") {
  $("notice").hidden = !s;
  $("notice").textContent = s;
}
function csvRows(src) {
  const arr = [],
    first = src.split(/\r?\n/, 1)[0],
    sep = [",", ";", "\t", "|"].sort(
      (a, b) => first.split(b).length - first.split(a).length,
    )[0];
  let quoted = false,
    row = [],
    field = "";
  for (let i = 0; i <= src.length; i++) {
    const c = src[i] ?? "\n";
    if (c === '"') {
      if (quoted && src[i + 1] === '"') {
        field += '"';
        i++;
      } else quoted = !quoted;
    } else if (!quoted && (c === sep || c === "\n" || c === "\r")) {
      row.push(field);
      field = "";
      if (c !== sep) {
        if (row.length > 1 || row[0].trim()) arr.push(row);
        row = [];
        if (arr.length > 100001)
          throw Error(
            "Browser limit is 100,000 samples. Use the desktop console for larger files.",
          );
      }
    } else field += c;
  }
  if (quoted) throw Error("Unclosed CSV quote.");
  return arr;
}
function parse(src) {
  const [header, ...rows] = csvRows(src.replace(/^\uFEFF/, ""));
  if (rows.length > 0 && rows.length * header.length > 1500000)
    throw Error("Use the desktop console for more than 1.5 million cells.");
  if (rows.length < 2 || header.length < 2)
    throw Error("Choose a CSV with a header, time column and numeric samples.");
  const ti = Math.max(
    0,
    header.findIndex((h) =>
      /\b(time|timestamp|datetime|date|elapsed)\b/i.test(
        h.replaceAll("_", " "),
      ),
    ),
  );
  const time = header[ti],
    unit = time.toLowerCase().match(/\b(ns|us|ms|s|min|h)\b|[µμ]s/)?.[0] || "s";
  const factor =
    { ns: 1e-9, us: 1e-6, ms: 0.001, s: 1, min: 60, h: 3600 }[unit] || 1e-6;
  const stamps = rows.map((r) => r[ti]?.trim());
  if (stamps.some((v) => !v)) throw Error("Missing timestamp.");
  const integer = stamps.every((v) => /^[+-]?\d+$/.test(v));
  const seconds = integer
    ? stamps.map((v) => Number(BigInt(v) - BigInt(stamps[0])) * factor)
    : stamps.map((v) =>
        finite(Number(stamps[0]))
          ? (Number(v) - Number(stamps[0])) * factor
          : (Date.parse(v) - Date.parse(stamps[0])) / 1000,
      );
  if (
    seconds.some((v, i) => !finite(v) || v < seconds[i - 1]) ||
    seconds.at(-1) <= 0
  )
    throw Error(
      "Use increasing numeric or ISO timestamps. Put time first or label the column Time.",
    );
  const channels = [],
    pairs = new Map();
  header.forEach((h, i) => {
    if (i === ti) return;
    const y = rows.map((r) =>
      r[i]?.trim() && finite(Number(r[i])) ? Number(r[i]) : NaN,
    );
    if (!y.some(finite)) return;
    const u = h.match(/[\[(]([^\])]+)[\])]\s*$/)?.[1] || "";
    const ch = { name: h, y, u };
    channels.push(ch);
    const m = h
      .trim()
      .match(
        /^(.+?)[ ._-]+(min(?:imum)?|max(?:imum)?)\s*(?:\([^)]*\)|\[[^\]]*\])?$/i,
      );
    if (m) {
      const key = m[1] + "|" + u;
      if (!pairs.has(key)) pairs.set(key, { name: m[1], u });
      pairs.get(key)[m[2].slice(0, 3).toLowerCase()] = y;
    }
  });
  for (const { name, u, min, max } of pairs.values())
    if (min && max) {
      for (const kind of ["Midpoint", "Span"])
        channels.push({
          name: name + " " + kind + (u ? " (" + u + ")" : ""),
          u,
          y: min.map((v, i) =>
            kind === "Span" ? max[i] - v : v / 2 + max[i] / 2,
          ),
          mid: kind === "Midpoint",
        });
    }
  if (!channels.length) throw Error("No numeric measurements found.");
  return { time, stamps, t: seconds, channels };
}
let data,
  ch,
  view = "Signal",
  seed = 15,
  dt,
  regular,
  zoom = null,
  series = [],
  page = 0;
function synthetic() {
  let s = seed;
  const rand = () =>
    ((s = (Math.imul(1664525, s) + 1013904223) >>> 0) + 0.5) / 4294967296;
  const t = Array.from({ length: 2400 }, (_, i) => i / 100);
  const channels = ["Bridge A", "Bridge B", "Bridge C"].map((name, j) => {
    const truth = t.map((x) => {
      let a = x * (1 + j * 0.3);
      return (
        1.25 +
        j +
        {
          "Mixed sine": Math.sin(a * 1.65) * 0.75 + Math.sin(a * 4.95) * 0.19,
          Step: a > 9 ? 1 : 0,
          Ramp: a / 20,
          Constant: 0,
        }[$("shape").value]
      );
    });
    const y = truth.map(
      (v, i) =>
        v +
        Number($("noise").value) *
          Math.sqrt(-2 * Math.log(rand())) *
          Math.cos(2 * Math.PI * rand()) +
        ($("spikes").checked && [341, 1020, 1836].includes(i)
          ? i === 1020
            ? -1.25
            : 1.2
          : 0),
    );
    return { name: name + " (V)", u: "V", y, truth };
  });
  $("sigma").textContent = $("noise").value;
  load(
    { time: "Time (s)", stamps: t, t, channels, synthetic: true },
    "Synthetic / " + $("shape").value,
  );
}
function load(d, name) {
  warn();
  data = d;
  const diffs = d.t.slice(1).map((v, i) => v - d.t[i]);
  dt = median(diffs.filter((v) => v > 0));
  regular = diffs.every((v) => Math.abs(v - dt) < 0.02 * dt);
  $("filename").textContent = name;
  $("synthetic").hidden = !d.synthetic;
  $("search").value = "";
  $("window").value = d.synthetic
    ? 2
    : Math.min(1800, Math.max(dt * 10, d.t.at(-1) / 20));
  choose(d.channels.find((c) => c.mid) || d.channels[0]);
}
function choose(c) {
  ch = c;
  view = "Signal";
  zoom = null;
  page = 0;
  $("from").value = c.tare?.a ?? 0;
  $("to").value =
    c.tare?.b ?? +Math.min(data.t.at(-1), +(dt * 100).toPrecision(8));
  channels();
  render();
}
function channels() {
  const list = $("channels");
  list.replaceChildren();
  const results = data.channels.filter((c) =>
    c.name.toLowerCase().includes($("search").value.toLowerCase()),
  );
  $("count").textContent = data.channels.length;
  results.forEach((c) => {
    const b = node("button", c.name);
    if (c === ch) b.className = "selected";
    if (c.tare)
      b.append(node("small", "Tared · " + fmt(c.tare.offset) + " " + c.u));
    b.onclick = () => choose(c);
    list.append(b);
  });
  if (!results.length) list.textContent = "No matches";
}
function preview() {
  const a = +$("from").value,
    b = +$("to").value;
  const valid =
    $("from").value !== "" &&
    $("to").value !== "" &&
    a >= 0 &&
    a <= b &&
    b <= data.t.at(-1);
  const vals = valid
    ? ch.y.filter((v, i) => finite(v) && data.t[i] >= a && data.t[i] <= b)
    : [];
  const offset = mean(vals);
  $("mean").textContent = vals.length
    ? fmt(offset) + " " + ch.u + " · " + vals.length + " valid"
    : "Choose a valid interval";
  $("tare").disabled = !finite(offset);
  $("clear").disabled = !ch.tare;
  $("applied").textContent = ch.tare
    ? "Applied " +
      fmt(ch.tare.offset) +
      " " +
      ch.u +
      " · " +
      fmt(ch.tare.a) +
      "–" +
      fmt(ch.tare.b) +
      " s"
    : "";
  return { offset, a, b };
}
function kalman(y, q) {
  const diff = y
      .slice(1)
      .map((x, i) => x - y[i])
      .filter(finite),
    m = median(diff);
  const R = Math.max(
    1e-14,
    (median(diff.map((d) => Math.abs(d - m))) / 0.95387) ** 2 || 0,
  );
  let x = NaN,
    v = 0,
    a = 1,
    b = 0,
    c = 1;
  return y.map((z, i) => {
    if (!finite(x)) {
      x = z;
      return x;
    }
    const h = (data.t[i] - data.t[i - 1]) / 60,
      Q = (R * 10 ** q) / (dt / 60) ** 3;
    x += h * v;
    a += 2 * h * b + h * h * c + (Q * h ** 3) / 3;
    b += h * c + (Q * h * h) / 2;
    c += Q * h;
    if (!finite(z)) return NaN;
    const k = a / (a + R),
      l = b / (a + R),
      e = z - x;
    x += k * e;
    v += l * e;
    c -= l * b;
    b *= 1 - k;
    a *= 1 - k;
    return x;
  });
}
function rolling(y, w, fn) {
  return y.map((v, i) =>
    finite(v) ? fn(y.slice(Math.max(0, i - w + 1), i + 1).filter(finite)) : NaN,
  );
}
function ema(y, p) {
  let x = NaN;
  return y.map((v) =>
    !finite(v) ? NaN : (x = finite(x) ? p * v + (1 - p) * x : v),
  );
}
const filters = [
  ["Kalman", "blue", -6, 0, 0.25, -2, kalman, "log₁₀ relative process noise"],
  [
    "Moving average",
    "purple",
    2,
    101,
    1,
    15,
    (y, w) => rolling(y, w, mean),
    "samples",
  ],
  ["Exponential", "red", 0.01, 1, 0.01, 0.18, ema, "EMA weight"],
  ["Median", "gold", 3, 51, 2, 9, (y, w) => rolling(y, w, median), "samples"],
  [
    "Hampel + EMA",
    "accent",
    3,
    51,
    2,
    11,
    (y, w) =>
      ema(
        y.map((v, i) => {
          const win = y.slice(Math.max(0, i - w), i).filter(finite),
            m = median(win);
          return finite(v) &&
            win.length >= 3 &&
            Math.abs(v - m) > 4.4478 * median(win.map((x) => Math.abs(x - m)))
            ? m
            : v;
        }),
        0.22,
      ),
    "past samples · 3σ · α 0.22",
  ],
];
let timer;
function schedule() {
  clearTimeout(timer);
  timer = setTimeout(render, 80);
}
filters.forEach(([name, color, min, max, step, val, fn, unit], i) => {
  const label = node("label", ""),
    box = node("input", ""),
    dot = node("i", ""),
    slider = node("input", ""),
    out = node("output", "");
  dot.style.background = "var(--" + color + ")";
  Object.assign(box, { type: "checkbox", checked: i < 2, id: "enable" + i });
  Object.assign(slider, {
    type: "range",
    min,
    max,
    step,
    value: val,
    id: "p" + i,
    hidden: !box.checked,
    title: unit,
  });
  slider.setAttribute("aria-label", name + " " + unit);
  label.title = unit;
  function refresh() {
    slider.hidden = !box.checked;
    out.textContent = box.checked ? (i === 0 ? "10^" : "") + slider.value : "";
  }
  box.onchange = slider.oninput = () => {
    refresh();
    schedule();
  };
  refresh();
  label.append(box, dot, name, out);
  $("filters").append(label, slider);
});

function spectrum(y) {
  const n = 2 ** Math.floor(Math.log2(y.length)),
    r = y.slice(0, n),
    m = mean(r),
    im = new Float64Array(n);
  for (let i = 0; i < n; i++) r[i] -= m;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    while (j & bit) {
      j ^= bit;
      bit >>= 1;
    }
    j ^= bit;
    if (i < j) [r[i], r[j]] = [r[j], r[i]];
  }
  for (let size = 2; size <= n; size *= 2)
    for (let start = 0; start < n; start += size)
      for (let j = 0; j < size / 2; j++) {
        const angle = (-2 * Math.PI * j) / size,
          k = start + j,
          l = k + size / 2;
        const a = r[l] * Math.cos(angle) - im[l] * Math.sin(angle),
          b = r[l] * Math.sin(angle) + im[l] * Math.cos(angle);
        r[l] = r[k] - a;
        im[l] = im[k] - b;
        r[k] += a;
        im[k] += b;
      }
  return r
    .slice(0, n / 2 + 1)
    .map((x, i) => (Math.hypot(x, im[i]) * (i === n / 2 ? 1 : 2)) / n);
}
function variance(y, w) {
  const bins = Array.from(
    { length: Math.floor(data.t.at(-1) / w) + 1 },
    () => [],
  );
  y.forEach((v, i) => bins[Math.floor(data.t[i] / w)].push(v));
  return bins.map((a) => stats(a).variance);
}
function flags(y) {
  const gate = +$("gate").value;
  return y.map((v, i) => {
    if (!finite(v)) return NaN;
    const win = y.slice(Math.max(0, i - 7), i + 8).filter(finite),
      m = median(win);
    return win.length >= 5 &&
      Math.abs(v - m) > gate * 1.4826 * median(win.map((x) => Math.abs(x - m)))
      ? v
      : NaN;
  });
}
function displayTable(header, rows) {
  const table = node("table", ""),
    tr = node("tr", ""),
    body = node("tbody", "");
  header.forEach((s) => tr.append(node("th", s)));
  table.createTHead().append(tr);
  rows.forEach((row) => {
    const r = node("tr", "");
    row.forEach((v) =>
      r.append(node("td", typeof v === "number" ? fmt(v) : v)),
    );
    body.append(r);
  });
  table.append(body);
  $("table").replaceChildren(table);
  if (view === "Samples") {
    const div = node("div", "");
    div.className = "bar";
    for (const [label, step] of [
      ["Previous", -1],
      ["Next", 1],
    ]) {
      const b = node("button", label);
      b.disabled = page + step < 0 || (page + step) * 100 >= data.t.length;
      b.onclick = () => {
        page += step;
        $("table").scrollTop = 0;
        render();
      };
      div.append(b);
    }
    div.append("Page " + (page + 1) + " / " + Math.ceil(data.t.length / 100));
    $("table").prepend(div);
  }
}
function render() {
  const t = data.t,
    offset = ch.tare?.offset ?? 0,
    y = ch.y.map((v) => v - offset),
    u = ch.u || "units";
  const raw = stats(y),
    f = flags(y),
    num = f.filter(finite).length;
  series = [{ name: ch.tare ? "Tared" : "Measured", y, color: "measured" }];
  filters.forEach(([name, color, , , , , fn], i) => {
    if ($("enable" + i).checked)
      series.push({ name, color, y: fn(y, +$("p" + i).value) });
  });
  if (ch.truth)
    series.push({
      name: "Reference",
      color: "gold",
      y: ch.truth.map((v) => v - offset),
    });
  preview();
  $("stats").replaceChildren();
  for (const [name, value] of [
    ["Samples", t.length.toLocaleString()],
    ["Duration", fmt(t.at(-1)) + " s"],
    ["Median rate", fmt(1 / dt) + " Hz"],
    ["Mean", fmt(raw.m) + " " + ch.u],
    ["Std dev", fmt(raw.std) + " " + ch.u],
    ["Flags", num],
  ]) {
    const d = node("div", "");
    d.append(node("span", name), value);
    $("stats").append(d);
  }
  for (const b of $("tabs").children) {
    b.className = b.textContent === view ? "selected" : "";
    b.setAttribute("aria-pressed", String(b.textContent === view));
  }
  $("title").textContent = ch.name + (ch.tare ? " · tared" : "");
  const table = view === "Statistics" || view === "Samples";
  $("chart").hidden = $("fit").hidden = $("png").hidden = table;
  $("table").hidden = !table;
  let note =
    "Drag to zoom and set the tare window. Double-click to reset. Click a legend item to hide a trace.";
  let axis = u,
    xlabel = "Elapsed time (s)",
    lines = [];
  const line = (s, x, v) => ({
    type: "scatter",
    x,
    y: v.map((z) => (finite(z) ? z : null)),
    name: s.name,
    mode: "lines",
    line: {
      color: css(s.color),
      width: s === series[0] ? 1.1 : 1.9,
      dash: s.name === "Reference" ? "dash" : "solid",
    },
  });
  if (view === "Statistics") {
    note =
      "Sample variance uses N − 1. Residuals compare each trace with the measured signal.";
    displayTable(
      [
        "Trace",
        "Valid",
        "Mean",
        "σ",
        "Variance (" + u + "²)",
        "Reduction %",
        "Residual RMS",
      ],
      series.map((s) => {
        const q = stats(s.y);
        return [
          s.name,
          q.n,
          q.m,
          q.std,
          q.variance,
          raw.variance ? 100 * (1 - q.variance / raw.variance) : NaN,
          stats(y.map((v, i) => v - s.y[i])).rms,
        ];
      }),
    );
  } else if (view === "Samples") {
    note = "Original timestamps · 100 rows per page";
    displayTable(
      [data.time, ...series.map((s) => s.name)],
      t.slice(page * 100, page * 100 + 100).map((_, j) => {
        const i = page * 100 + j;
        return [String(data.stamps[i]), ...series.map((s) => s.y[i])];
      }),
    );
  } else if (view === "Variance") {
    const w = +$("window").value;
    axis = u + "²";
    if (!(w > 0) || t.at(-1) / w > 10000)
      note = "Choose a positive duration with at most 10,000 windows.";
    else {
      note =
        "Non-overlapping windows · sample variance · fewer than two valid readings leaves a gap.";
      lines = series.map((s) => {
        const v = variance(s.y, w),
          d = line(
            s,
            v.map((_, i) => i * w),
            v,
          );
        d.mode = "lines+markers";
        return d;
      });
    }
  } else if (view === "Spectrum") {
    xlabel = "Frequency (Hz)";
    if (!regular || raw.n !== t.length)
      note =
        "FFT needs uniform intervals and complete data. Use the desktop console for explicit resampling.";
    else {
      const n = 2 ** Math.floor(Math.log2(t.length));
      note =
        "FFT amplitude · first " +
        n +
        " samples · DC removed · Nyquist " +
        fmt(0.5 / dt) +
        " Hz";
      lines = series.map((s) => {
        const v = spectrum(s.y);
        return line(
          s,
          v.map((_, i) => i / (dt * n)),
          v,
        );
      });
    }
  } else if (view === "Residuals") {
    lines = series
      .slice(1)
      .filter((s) => s.name !== "Reference")
      .map((s) =>
        line(
          s,
          t,
          y.map((v, i) => v - s.y[i]),
        ),
      );
    note = lines.length
      ? "Measured minus filtered · look for structure in the residual."
      : "Enable a filter to view residuals.";
  } else if (view === "Anomalies") {
    lines = [
      line(series[0], t, y),
      {
        ...line({ name: "Review", color: "red" }, t, f),
        mode: "markers",
        marker: {
          symbol: "circle-open",
          size: 10,
          color: css("red"),
          line: { width: 2 },
        },
      },
    ];
    note =
      num +
      " candidates · centered 15-sample median and scaled MAD · " +
      (y.length - raw.n) +
      " missing. Review flags before drawing conclusions.";
  } else lines = series.map((s) => line(s, t, s.y));
  $("info").textContent = (regular ? "" : "Irregular intervals · ") + note;
  if (table) return;
  const grid = {
    gridcolor: css("line"),
    zerolinecolor: css("muted"),
    automargin: true,
  };
  const plot = $("chart");
  Plotly.react(
    plot,
    lines,
    {
      paper_bgcolor: css("panel"),
      plot_bgcolor: css("plot"),
      font: { family: "Consolas, monospace", color: css("muted"), size: 11 },
      margin: { l: 55, t: 8, b: 52, r: 18 },
      hovermode: "x unified",
      legend: { orientation: "h", y: 1.02, yanchor: "bottom" },
      showlegend: true,
      xaxis: {
        ...grid,
        title: { text: xlabel },
        ...(zoom ? { range: zoom, autorange: false } : { autorange: true }),
      },
      yaxis: { ...grid, title: { text: axis }, autorange: true },
      annotations: lines.length
        ? []
        : [{ text: "See analysis note below", showarrow: false }],
    },
    { responsive: true, displaylogo: false, displayModeBar: false },
  );
  if (!plot.bound) {
    plot.bound = true;
    plot.on("plotly_relayout", (e) => {
      if (e["xaxis.autorange"]) zoom = null;
      if (finite(e["xaxis.range[0]"])) {
        zoom = [e["xaxis.range[0]"], e["xaxis.range[1]"]];
        if (view === "Signal") {
          $("from").value = Math.max(0, zoom[0]);
          $("to").value = Math.min(data.t.at(-1), zoom[1]);
          preview();
        }
      }
    });
  }
}
$("tabs").onclick = (e) => {
  if (e.target.tagName === "BUTTON") {
    view = e.target.textContent;
    zoom = null;
    page = 0;
    render();
  }
};
$("fit").onclick = () => {
  zoom = null;
  Plotly.relayout($("chart"), {
    "xaxis.autorange": true,
    "yaxis.autorange": true,
  });
};
$("png").onclick = () =>
  Plotly.downloadImage("chart", {
    format: "png",
    filename: "signal-lab",
    scale: 2,
  });
$("theme").onclick = () => {
  root.dataset.theme = root.dataset.theme === "light" ? "dark" : "light";
  render();
};
$("from").oninput = $("to").oninput = preview;
$("tare").onclick = () => {
  const q = preview();
  if (finite(q.offset)) {
    ch.tare = q;
    channels();
    render();
  }
};
$("clear").onclick = () => {
  delete ch.tare;
  channels();
  render();
};
$("window").onchange = $("gate").onchange = render;
$("search").oninput = channels;
$("demo").onclick =
  $("shape").onchange =
  $("noise").oninput =
  $("spikes").onchange =
    synthetic;
$("new").onclick = () => {
  seed++;
  synthetic();
};
$("open").onclick = () => $("file").click();
async function openFile(file) {
  if (!file) return;
  try {
    if (file.size > 12 * 1024 ** 2)
      throw Error(
        "Demo limit is 12 MiB. Use the desktop console for larger files.",
      );
    load(parse(await file.text()), file.name);
  } catch (e) {
    warn(e.message);
  }
}
$("file").onchange = (e) => {
  openFile(e.target.files[0]);
  e.target.value = "";
};
document.ondragover = (e) => e.preventDefault();
document.ondrop = (e) => {
  e.preventDefault();
  openFile(e.dataTransfer.files[0]);
};
$("save").onclick = () => {
  const quote = (v) => '"' + String(v).replaceAll('"', '""') + '"';
  const header = [
    data.time,
    ...series.map((s) => ch.name + " | " + s.name),
  ].map((x) => quote(/^\s*[=+@-]/.test(x) ? "'" + x : x));
  const rows = data.t.map((_, i) =>
    [
      quote(data.stamps[i]),
      ...series.map((s) => (finite(s.y[i]) ? s.y[i] : "")),
    ].join(","),
  );
  const a = node("a", "");
  a.href = URL.createObjectURL(
    new Blob([[header.join(","), ...rows].join("\r\n")], { type: "text/csv" }),
  );
  a.download = "signal-lab.csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
};
synthetic();
