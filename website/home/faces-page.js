// ../../app/src/gauge/fonts.ts
var FONTS = [
  { id: "Barlow Condensed", name: "Condensed", weight: 600, digit: 0.47, dot: 0.24, minus: 0.36, height: 0.7, capital: 0.48 },
  { id: "Oxanium", name: "Square", weight: 600, digit: 0.6, dot: 0.29, minus: 0.42, height: 0.69, capital: 0.66 },
  { id: "B612", name: "Cockpit", weight: 700, digit: 0.67, dot: 0.32, minus: 0.48, height: 0.76, capital: 0.66 },
  { id: "Chakra Petch", name: "Angular", weight: 700, digit: 0.66, dot: 0.26, minus: 0.46, height: 0.7, capital: 0.66 },
  { id: "Orbitron", name: "Wide", weight: 700, digit: 0.84, dot: 0.26, minus: 0.54, height: 0.72, capital: 0.82 },
  { id: "Racing Sans One", name: "Racing", weight: 400, digit: 0.68, dot: 0.29, minus: 0.44, height: 0.64, capital: 0.63 },
  { id: "DSEG7", name: "Segment", weight: 700, digit: 0.82, dot: 0.14, minus: 0.82, height: 1, capital: 0.48, words: "Barlow Condensed" }
];
var getFont = (id) => FONTS.find((f) => f.id === id);
var wordsFont = (id) => getFont(id).words ?? id;
var fontSpec = (id, size) => `${getFont(id).weight} ${size}px "${id}"`;
var charWidth = (ch, size, id) => {
  const f = getFont(id);
  return Math.round(size * (ch === "." ? f.dot : ch === "-" ? f.minus : f.digit));
};
var textWidth = (text, size, id) => [...text].reduce((w, ch) => w + charWidth(ch, size, id), 0);

// ../../app/src/gauge/bands.ts
var reach = (x, r) => ({ from: x.from <= r.min ? -1e9 : x.from, to: x.to >= r.max ? 1e9 : x.to });
function rangeAt(list, v, r) {
  if (!list || v === null) return null;
  const i = list.findIndex((x) => {
    const { from, to } = reach(x, r);
    return v >= from && v <= to;
  });
  return i < 0 ? null : i;
}

// ../../app/src/gauge/sources.ts
var psi = (min, max, step, decimals = 0) => ({ id: "psi", label: "PSI", scale: 0.145038, offset: 0, decimals, min, max, step });
var bar = (min, max, step) => ({ id: "bar", label: "BAR", scale: 0.01, offset: 0, decimals: 2, min, max, step });
var kpa = (min, max, step) => ({ id: "kpa", label: "kPa", scale: 1, offset: 0, decimals: 0, min, max, step });
var SOURCES = [
  {
    id: "boost",
    name: "Boost",
    label: "BOOST",
    warnHigh: 22,
    warnLow: null,
    units: [psi(-15, 30, 5, 1), bar(-1, 2, 0.5), kpa(-100, 200, 50)]
  },
  {
    id: "rpm",
    name: "Engine RPM",
    label: "RPM",
    warnHigh: 6500,
    warnLow: null,
    units: [{ id: "rpm", label: "x1000", scale: 1, offset: 0, decimals: 0, min: 0, max: 8e3, step: 1e3, divideLabels: 1e3 }]
  },
  {
    id: "speed",
    name: "Speed",
    label: "SPEED",
    warnHigh: null,
    warnLow: null,
    units: [
      { id: "mph", label: "MPH", scale: 0.621371, offset: 0, decimals: 0, min: 0, max: 160, step: 20 },
      { id: "kmh", label: "km/h", scale: 1, offset: 0, decimals: 0, min: 0, max: 260, step: 20 }
    ]
  },
  {
    id: "oil_pressure",
    name: "Oil pressure",
    label: "OIL",
    warnHigh: 90,
    warnLow: 15,
    units: [psi(0, 100, 20), bar(0, 7, 1), kpa(0, 700, 100)]
  },
  {
    id: "fuel_pressure",
    name: "Fuel pressure",
    label: "FUEL",
    warnHigh: null,
    warnLow: 35,
    units: [psi(0, 100, 20), bar(0, 7, 1), kpa(0, 700, 100)]
  },
  {
    id: "lambda",
    name: "Air/fuel ratio",
    label: "AFR",
    warnHigh: 16,
    warnLow: null,
    units: [
      { id: "afr", label: "GAS", scale: 14.7, offset: 0, decimals: 1, min: 10, max: 20, step: 2 },
      { id: "lambda", label: "LAMBDA", scale: 1, offset: 0, decimals: 2, min: 0.7, max: 1.3, step: 0.1 }
    ]
  },
  {
    id: "coolant_temp",
    name: "Coolant temperature",
    label: "WATER",
    warnHigh: 230,
    warnLow: null,
    units: [
      { id: "f", label: "\xB0F", scale: 1.8, offset: 32, decimals: 0, min: 120, max: 280, step: 20 },
      { id: "c", label: "\xB0C", scale: 1, offset: 0, decimals: 0, min: 40, max: 140, step: 20 }
    ]
  },
  {
    id: "battery",
    name: "Battery voltage",
    label: "BATTERY",
    warnHigh: 15,
    warnLow: 11.8,
    units: [{ id: "v", label: "VOLTS", scale: 1, offset: 0, decimals: 1, min: 8, max: 16, step: 1 }]
  }
];
var getSource = (id) => SOURCES.find((s) => s.id === id);
var getUnit = (source, id) => source.units.find((u) => u.id === id) ?? source.units[0];

// ../../app/src/gauge/scene.ts
var activeReadings = (s) => s.kind === "custom" && s.custom ? s.custom.readings : s.kind === "quad" ? s.quad : [s.single];
var redNight = { face: "#000000", marks: "#C04A20", live: "#FF5A1E", number: "#E05020", warn: "#FFD0C0" };
var PRESETS = [
  { id: "black", name: "Black", colors: {
    day: { face: "#000000", marks: "#F2F2F2", live: "#FF6E00", number: "#FFFFFF", warn: "#FF3B30" },
    night: redNight
  } },
  { id: "white", name: "White face", colors: {
    day: { face: "#F4F4F0", marks: "#161616", live: "#D01818", number: "#101010", warn: "#C00000" },
    night: { face: "#000000", marks: "#A8B4B8", live: "#FF4030", number: "#C8D4D8", warn: "#FF4030" }
  } },
  { id: "cream", name: "Cream", colors: {
    day: { face: "#EDE0BC", marks: "#2A2118", live: "#8E1B12", number: "#2A2118", warn: "#A80000" },
    night: { face: "#100C04", marks: "#C89848", live: "#F0A030", number: "#D8A858", warn: "#FF5038" }
  } },
  { id: "green", name: "Green glow", colors: {
    day: { face: "#04100C", marks: "#B8F0D0", live: "#30F090", number: "#D8FFE8", warn: "#FF5040" },
    night: { face: "#000000", marks: "#289058", live: "#30C070", number: "#38B870", warn: "#FF5040" }
  } },
  { id: "blue", name: "Blue", colors: {
    day: { face: "#06183C", marks: "#E8F0FF", live: "#FFD028", number: "#FFFFFF", warn: "#FF6050" },
    night: { face: "#000410", marks: "#6888C0", live: "#C8A020", number: "#90A8D8", warn: "#FF5040" }
  } }
];
function defaultReading(id) {
  const s = getSource(id);
  const u = s.units[0];
  return {
    source: id,
    unit: u.id,
    label: s.label,
    min: u.min,
    max: u.max,
    step: u.step,
    minor: 5,
    decimals: u.decimals,
    warnHigh: s.warnHigh,
    warnLow: s.warnLow,
    font: "Barlow Condensed",
    bar: "solid",
    warnBar: "past",
    bands: null,
    fixedNumber: false
  };
}
function defaultScene() {
  return {
    version: 2,
    kind: "single",
    style: "combo",
    single: defaultReading("boost"),
    quad: ["speed", "rpm", "boost", "oil_pressure"].map(defaultReading),
    quadStyles: ["digital", "digital", "digital", "digital"],
    custom: null,
    colors: structuredClone(PRESETS[0].colors),
    image: null,
    imageDim: 40
  };
}

// ../../app/src/gauge/layout.ts
var SIZE = 480;
var C = SIZE / 2;
var START = 135;
var SWEEP = 270;
var MIDDLE = [C, C];
var valueToAngle = (v, min, max, start = START, sweep = SWEEP) => start + sweep * Math.min(1, Math.max(0, (v - min) / (max - min)));
var polar = (angle, r, [cx, cy] = MIDDLE) => {
  const a = angle * Math.PI / 180;
  return [cx + Math.cos(a) * r, cy + Math.sin(a) * r];
};
function ticks(min, max, step) {
  const out = [];
  const n = Math.floor((max - min) / step + 1e-6);
  for (let i = 0; i <= n; i++) out.push(Number((min + i * step).toFixed(6)));
  return out;
}
var formatValue = (v, decimals) => {
  const t = v.toFixed(decimals);
  return Number(t) === 0 ? t.replace("-", "") : t;
};
var widest = (s) => [s.min, s.max].map((v) => formatValue(v, s.decimals)).sort((a, b) => textWidth(b, 100, s.font) - textWidth(a, 100, s.font))[0];
function fitNumber(s, maxWidth, maxSize) {
  let size = Math.floor(maxSize * 0.7 / getFont(s.font).height);
  while (size > 16 && textWidth(widest(s), size, s.font) > maxWidth) size -= 1;
  return size;
}
var zonesOf = (s) => [
  ...s.warnHigh !== null ? [{ from: s.warnHigh, to: s.max }] : [],
  ...s.warnLow !== null ? [{ from: s.min, to: s.warnLow }] : []
];
var rangesFor = (s, part) => s.bands?.list.length && (part === "bar" ? s.bands.bar !== "off" : s.bands[part]) ? s.bands.list : void 0;
var strip = (s, at2, center, r0, r1) => [...rangesFor(s, "strip") ?? []].reverse().flatMap((x) => {
  const { from, to } = reach(x, s);
  const [a, b] = [at2(from), at2(to)];
  return a === b ? [] : [{ type: "arc", center, r0, r1, from: a, to: b, color: "marks", own: x.color }];
});
var fitText = (text, font, max, width) => Math.max(12, Math.min(max, Math.floor(width / (Math.max(1, text.length) * getFont(font).capital))));
var between = (r, small, full) => small + (full - small) * (r - 94) / (235 - 94);
var NEEDLES = [[78, 14, 9, 3, 10], [188, 34, 13, 4, 24], [200, 42, 15, 4, 28]];
function needleShape(length) {
  const l = Math.min(200, length);
  const [a, b] = l <= 188 ? NEEDLES : NEEDLES.slice(1);
  const [tail, baseWidth, tipWidth, capR] = [1, 2, 3, 4].map((i) => a[i] + (b[i] - a[i]) * (l - a[0]) / (b[0] - a[0]));
  return { length, tail, baseWidth, tipWidth, capR: Math.max(4, capR) };
}
function dialParts(it, s) {
  const statics = [];
  const { r, start, sweep } = it;
  const center = [it.x, it.y];
  const font = wordsFont(it.font);
  const zones = zonesOf(s);
  const at2 = (v) => valueToAngle(v, s.min, s.max, start, sweep);
  const color = (v) => zones.some((z) => v >= z.from && v <= z.to) ? "warn" : "marks";
  const outer = r - between(r, 6, 11);
  if (it.zones) for (const z of zones) statics.push({ type: "arc", center, r0: outer, r1: r, from: at2(z.from), to: at2(z.to), color: "warn" });
  if (it.zones) statics.push(...strip(s, at2, center, outer, r));
  const majors = ticks(s.min, s.max, s.step);
  const small = s.step / it.minor;
  const inner = outer - between(r, 13, 30);
  if (it.marks) for (const v of ticks(s.min, s.max, small)) {
    const isMajor = majors.some((m) => Math.abs(m - v) < small / 100);
    statics.push({
      type: "tick",
      center,
      r0: isMajor ? inner : outer - between(r, 7, 16),
      r1: outer,
      angle: at2(v),
      width: isMajor ? between(r, 4, 6) : 2,
      color: color(v)
    });
  }
  if (it.labelEvery) {
    const divide = getUnit(getSource(s.source), s.unit).divideLabels ?? 1;
    const text = (v) => String(Number((v / divide).toFixed(3)));
    const size = it.labelSize;
    const longest2 = Math.max(...majors.map((v) => text(v).length)) * size * getFont(font).digit;
    majors.filter((_, i) => i % it.labelEvery === 0).forEach((v) => {
      const t = text(v);
      const [x, y] = polar(at2(v), inner - between(r, 2, 4) - size * between(r, 0.4, 0.45) - between(r, textWidth(t, size, font) * 0.25, longest2 * 0.235), center);
      statics.push({ type: "text", id: `label ${t}`, text: t, x, y, size, color: color(v), font });
    });
  }
  return { statics, live: it.needle ? [{ type: "needle", reading: it.reading, own: it.own, ranges: rangesFor(s, "needle"), center, min: s.min, max: s.max, start, sweep, ...needleShape(it.needle) }] : [] };
}
var barInner = (it) => it.r - (it.look === "thin" ? 9 : Math.min(it.thick, it.r - 10));
function barParts(it, s) {
  const { start, sweep, r: r1 } = it;
  const center = [it.x, it.y];
  const r0 = barInner(it);
  const pieces = (deg, gap) => ({ segments: Math.round(Math.abs(sweep) / deg), gap });
  const looks = { segments: pieces(9, 2), fine: pieces(3.4, 1.7), marker: { marker: 7 } };
  const look = looks[it.look];
  const at2 = (v) => valueToAngle(v, s.min, s.max, start, sweep);
  const zones = zonesOf(s);
  const ranges = rangesFor(s, "bar");
  const style = ranges ? { place: "bands", whole: "whole", fade: "fade", off: s.warnBar }[s.bands.bar] : s.warnBar;
  return {
    statics: [
      { type: "arc", center, r0, r1, from: start, to: start + sweep, color: "marks", alpha: 0.16, look: it.look === "marker" ? void 0 : look },
      ...zones.map((z) => ({ type: "arc", center, r0: Math.max(0, r0 - 9), r1: Math.max(1, r0 - 4), from: at2(z.from), to: at2(z.to), color: "warn" })),
      ...strip(s, at2, center, Math.max(0, r0 - 9), Math.max(1, r0 - 4)),
      ...(it.marks ? ticks(s.min, s.max, s.step) : []).map((v) => ({
        type: "tick",
        center,
        r0: Math.max(0, r0 - 18),
        r1: Math.max(1, r0 - 5),
        angle: at2(v),
        width: 3,
        color: zones.some((z) => v >= z.from && v <= z.to) ? "warn" : "marks"
      }))
    ],
    live: [{
      type: "arc",
      reading: it.reading,
      own: it.own,
      ranges,
      center,
      min: s.min,
      max: s.max,
      start,
      sweep,
      rInner: r0,
      rOuter: r1,
      look,
      warn: look?.marker && (style === "past" || style === "bands") ? "whole" : style,
      limit: s.warnHigh,
      low: s.warnLow
    }]
  };
}
function wordsText(it, readings, items) {
  if (it.show === "own") return it.text.trim();
  const s = readings[it.reading];
  const unit2 = getUnit(getSource(s.source), s.unit);
  if (it.show === "name") return s.label.trim();
  if (it.show === "min" || it.show === "max") return String(s[it.show]);
  if (it.show === "both") return [s.label.trim(), unit2.divideLabels ? "" : unit2.label].filter(Boolean).join(" ");
  const labeled = items.some((d) => d.type === "dial" && d.reading === it.reading && d.labelEvery);
  return unit2.divideLabels && !labeled ? "RPM" : unit2.label;
}
function itemParts(it, readings, items) {
  const { reading: reading3, x, y, own: own2 } = it;
  const s = readings[reading3];
  if (it.type === "dial") return dialParts(it, s);
  if (it.type === "bar") return barParts(it, s);
  if (it.type === "line") {
    const [[x0, y0], [x1, y1]] = [180, 0].map((turn) => polar(it.angle + turn, it.length / 2, [x, y]));
    return { statics: [{ type: "line", x0, y0, x1, y1, width: it.width, color: "marks", alpha: own2 ? 1 : 0.35, own: own2 }], live: [] };
  }
  if (it.type === "number") return { statics: [], live: [
    { type: "number", reading: reading3, own: own2, ranges: s.fixedNumber ? void 0 : rangesFor(s, "number"), fixed: s.fixedNumber, min: s.min, max: s.max, x, y, font: it.font, size: it.size, decimals: s.decimals, maxChars: widest({ ...s, font: it.font }).length }
  ] };
  const font = wordsFont(it.font);
  if (it.type === "words") {
    const text = wordsText(it, readings, items);
    const edge = it.show === "min" ? s.min : it.show === "max" ? s.max : null;
    const warn = edge !== null && zonesOf(s).some((z) => edge >= z.from && edge <= z.to);
    return { statics: text ? [{
      type: "text",
      id: `${it.show === "both" ? "name" : it.show} ${it.show === "own" ? it.id : reading3}`,
      text,
      x,
      y,
      size: it.size,
      color: warn ? "warn" : "marks",
      font,
      own: warn ? null : own2
    }] : [], live: [] };
  }
  const live = [];
  if (s.warnHigh !== null) live.push({ type: "alert", reading: reading3, x, y, size: it.size, font, text: "HIGH", above: s.warnHigh });
  if (s.warnLow !== null) live.push({ type: "alert", reading: reading3, x, y, size: it.size, font, text: "LOW", below: s.warnLow });
  if (it.lost) live.push({ type: "nodata", reading: reading3, x, y, size: it.lostSize, text: it.lost, font });
  return { statics: [], live };
}
function buildLayout(scene) {
  const readings = activeReadings(scene);
  const items = sceneItems(scene);
  const parts = items.map((it) => itemParts(it, readings, items));
  return { statics: parts.flatMap((p) => p.statics), live: parts.flatMap((p) => p.live) };
}
var sceneItems = (scene) => {
  if (scene.kind === "custom") return scene.custom?.items ?? [];
  return (scene.kind === "quad" ? quadItems(scene) : singleItems(scene)).map((it, i) => ({ ...it, id: i + 1 }));
};
var DIAL_OFFSET = 98;
var base = { id: 0, own: null };
function smallDial(s, reading3, style) {
  const unit2 = getUnit(getSource(s.source), s.unit);
  const x = C + (reading3 % 2 ? 1 : -1) * DIAL_OFFSET;
  const y = C + (reading3 < 2 ? -1 : 1) * DIAL_OFFSET;
  const font = wordsFont(s.font);
  const { capital, digit, minus } = getFont(font);
  const part = { ...base, reading: reading3, x, y, font: s.font };
  const words2 = (show2, dy, size) => ({ ...part, type: "words", show: show2, text: "", y: y + dy, size });
  const every2 = Math.ceil((ticks(s.min, s.max, s.step).length - 1) / 4);
  const dial = {
    ...part,
    type: "dial",
    r: 94,
    start: START,
    sweep: SWEEP,
    needle: 78,
    marks: true,
    zones: true,
    minor: 2,
    labelEvery: style === "combo" ? 0 : Math.max(1, every2),
    labelSize: Math.min(24, Math.round(13.6 / digit))
  };
  if (style === "combo") {
    const name = [s.label.trim(), unit2.divideLabels ? "" : unit2.label].filter(Boolean).join(" ");
    return [
      dial,
      words2("both", -45, fitText(name, font, 24, 118)),
      { ...part, type: "number", y: y + 64, size: fitNumber(s, 100, 60) },
      { ...part, type: "alert", y: y + 27, size: Math.min(26, Math.round(13.5 / capital)), lost: "", lostSize: 20 }
    ];
  }
  const word = Math.min(24, Math.round(12.5 / capital));
  const room = Math.min(...dialParts(dial, s).statics.map((p) => p.type === "text" && Math.abs(p.y - (y - 20)) < (word + p.size) * 0.4 ? Math.abs(p.x - x) - textWidth(p.text, p.size, font) / 2 : 100));
  return [
    dial,
    words2("name", 78, fitText(s.label.trim(), font, 24, 84)),
    words2("unit", 56, fitText(unit2.label, font, 18, 46)),
    { ...part, type: "alert", y: y - 20, size: Math.max(12, Math.min(word, Math.floor(room * 2 / (4 * getFont(font).digit)))), lost: "--", lostSize: Math.min(32, Math.round(15 / minus)) }
  ];
}
function quadItems({ quad, quadStyles }) {
  const items = !quadStyles.includes("digital") ? [] : [0, 90].map((angle) => ({ ...base, type: "line", reading: 0, x: C, y: C, length: 380, angle, width: 2 }));
  const bars = [[184, 82], [356, -82], [94, 82], [86, -82]];
  quad.forEach((s, reading3) => {
    if (quadStyles[reading3] !== "digital") return items.push(...smallDial(s, reading3, quadStyles[reading3]));
    const font = wordsFont(s.font);
    const unit2 = getUnit(getSource(s.source), s.unit);
    const [start, sweep] = bars[reading3];
    const sx = reading3 % 2 ? 1 : -1;
    const sy = reading3 < 2 ? -1 : 1;
    const part = { ...base, reading: reading3, font: s.font };
    if (s.bar !== "none") items.push({ ...base, type: "bar", reading: reading3, x: C, y: C, r: 234, thick: 20, start, sweep, look: s.bar, marks: false });
    const name = [s.label.trim(), unit2.divideLabels ? "" : unit2.label].filter(Boolean).join(" ");
    items.push(
      { ...part, type: "words", show: "both", text: "", x: C + sx * 82, y: C + sy * 119, size: fitText(name, font, 28, 144) },
      { ...part, type: "number", x: C + sx * 92, y: C + sy * 62, size: fitNumber(s, 164, 96) },
      { ...part, type: "alert", x: C + sx * 48, y: C + sy * 160, size: Math.min(36, Math.round(18.7 / getFont(font).capital)), lost: "", lostSize: 28 }
    );
  });
  return items;
}
function singleItems({ single: s, style }) {
  const font = wordsFont(s.font);
  const { digit, capital } = getFont(font);
  const unit2 = getUnit(getSource(s.source), s.unit);
  const part = { ...base, reading: 0, x: C, y: C, font: s.font };
  const words2 = (show2, x, y2, size) => ({ ...part, type: "words", show: show2, text: "", x, y: y2, size });
  const nameSize = (max, width) => fitText(s.label, font, max, width);
  const alert2 = (y2, max, height, lost = "") => ({ ...part, type: "alert", y: y2, size: Math.min(max, Math.round(height / capital)), lost, lostSize: Math.min(34, Math.round(24.5 / capital)) });
  if (style === "digital") {
    const items = [];
    if (s.bar !== "none") {
      items.push({ ...base, type: "bar", reading: 0, x: C, y: C, r: 230, thick: 30, start: START, sweep: SWEEP, look: s.bar, marks: true });
      const endSize = Math.min(26, Math.round(17.7 / digit));
      for (const [id, side] of [["min", -1], ["max", 1]])
        items.push(words2(id, C + side * (118 - textWidth(String(s[id]), endSize, font) / 2), 386, endSize));
    }
    items.push(words2("name", C, 126, nameSize(40, 190)));
    if (!unit2.divideLabels) items.push(words2("unit", C, 340, 34));
    items.push({ ...part, type: "number", y: 236, size: s.bar === "none" ? fitNumber(s, 400, 190) : fitNumber(s, 310, 170) }, alert2(422, 44, 31.7));
    return items;
  }
  const majors = ticks(s.min, s.max, s.step);
  const longest2 = Math.max(...majors.map((v) => String(Number((v / (unit2.divideLabels ?? 1)).toFixed(3))).length));
  const labelSize = Math.max(20, Math.min(42, Math.round(720 / (majors.length * longest2 * digit * 1.08 + 6))));
  const dial = {
    ...part,
    type: "dial",
    r: 235,
    start: START,
    sweep: SWEEP,
    needle: style === "combo" ? 188 : 200,
    marks: true,
    zones: true,
    minor: s.minor,
    labelEvery: 1,
    labelSize
  };
  if (style === "analog")
    return [dial, words2("name", C, 334, nameSize(42, 138)), words2("unit", C, 378, 30), alert2(428, 44, 31.7, "NO DATA")];
  const y = 334;
  const gap = Math.min(...dialParts(dial, s).statics.map((p) => p.type === "text" && Math.abs(p.y - y) < 42 + p.size / 2 ? Math.abs(p.x - C) - textWidth(p.text, p.size, font) / 2 : 100));
  return [
    dial,
    words2("name", C, 152, nameSize(34, 130)),
    { ...part, type: "number", y, size: fitNumber(s, 2 * (gap - 7), 92) },
    unit2.divideLabels ? words2("unit", C, 184, 24) : words2("unit", C, 392, 28),
    alert2(434, 38, 27.4)
  ];
}

// ../../app/src/gauge/edit.ts
var unlock = (scene) => structuredClone({ readings: activeReadings(scene), items: sceneItems(scene) });

// ../../app/src/gauge/gallery-more.ts
var palette = (face2, marks, live, number2, warn) => ({ face: face2, marks, live, number: number2, warn });
var own = (day, night) => ({ day, night });
var reading = (source, font, look = {}) => ({ ...defaultReading(source), font, ...look });
var face = (id, name, colors, readings, items) => ({
  id,
  name,
  colors: "own",
  build: (source) => {
    const r = readings(source);
    return {
      ...defaultScene(),
      kind: "custom",
      colors: structuredClone(colors),
      custom: { readings: r, items: items(r).map((it, i) => ({ own: null, ...it, id: i + 1 })) }
    };
  }
});
var fitNumber2 = (r, font, max, width) => Math.min(max, Math.floor(width / textWidth(widest({ ...r, font }), 100, font) * 100 - 1));
var fitWords = (text, font, max, width) => Math.min(max, Math.floor(width / (text.length * getFont(wordsFont(font)).capital)));
var unitOf = (r) => getUnit(getSource(r.source), r.unit);
var both = (r) => unitOf(r).divideLabels ? r.label : `${r.label} ${unitOf(r).label}`;
var every = (r, most) => Math.ceil(ticks(r.min, r.max, r.step).length / most);
var number = (i, x, y, size, font, color = null) => ({ type: "number", reading: i, x, y, size, font, own: color });
var words = (i, show2, x, y, size, font, color = null) => ({ type: "words", reading: i, x, y, size, show: show2, text: "", font, own: color });
var say = (text, x, y, size, font, color = null) => ({ type: "words", reading: 0, x, y, size, show: "own", text, font, own: color });
var alert = (i, x, y, size, font, lost = "", lostSize = 24) => ({ type: "alert", reading: i, x, y, size, font, lost, lostSize });
var line = (x, y, length, angle, width, color = null) => ({ type: "line", reading: 0, x, y, length, angle, width, own: color });
var meter = face("meter", "Meter", {
  day: palette("#F3E3B8", "#2B1D10", "#1C120A", "#2B1D10", "#B01408"),
  night: palette("#1E1002", "#E8A23C", "#FFC060", "#E8A23C", "#FF6040")
}, (s) => [reading(s, "Barlow Condensed")], ([r]) => [
  line(C, 334, 440, 0, 12, own("#2B1D10", "#8A5A1C")),
  {
    type: "dial",
    reading: 0,
    x: C,
    y: 306,
    r: 240,
    start: 216,
    sweep: 108,
    needle: 206,
    marks: true,
    zones: true,
    minor: 5,
    labelEvery: every(r, 7),
    labelSize: 40,
    font: "Barlow Condensed"
  },
  words(0, "name", C, 372, 46, "Barlow Condensed"),
  words(0, "unit", C, 407, 28, "Barlow Condensed"),
  alert(0, C, 445, 40, "Barlow Condensed", "NO DATA", 32)
]);
var cockpit = face("cockpit", "Cockpit", {
  day: palette("#0B0D0E", "#F4F4EA", "#FFD21E", "#FFD21E", "#FF4A38"),
  night: palette("#000000", "#B4402A", "#F0502E", "#F0502E", "#FFC8B8")
}, (s) => [reading(s, "B612")], ([r]) => [
  {
    type: "dial",
    reading: 0,
    x: C,
    y: C,
    r: 236,
    start: 225,
    sweep: 270,
    needle: 196,
    marks: true,
    zones: true,
    minor: 5,
    labelEvery: 1,
    labelSize: 32,
    font: "B612"
  },
  ...[204, 276].map((y) => line(108, y, 164, 0, 3, own("#F4F4EA", "#B4402A"))),
  ...[27, 189].map((x) => line(x, C, 74, 90, 3, own("#F4F4EA", "#B4402A"))),
  number(0, 108, C, fitNumber2(r, "B612", 66, 153), "B612"),
  words(0, "name", C, 164, fitWords(r.label, "B612", 28, 130), "B612"),
  words(0, "unit", 108, 184, 22, "B612"),
  alert(0, 108, 302, 30, "B612")
]);
var stripe = face("stripe", "Number Board", {
  day: palette("#CDF03A", "#101010", "#101010", "#101010", "#C00014"),
  night: palette("#000000", "#8CA428", "#A0BC30", "#B4D038", "#FF5040")
}, (s) => [reading(s, "Racing Sans One")], ([r]) => [
  ...[134, 342].map((y) => line(C, y, 424, 0, 10, own("#101010", "#8CA428"))),
  { type: "bar", reading: 0, x: C, y: C, r: 234, thick: 26, start: 148, sweep: -116, look: "segments", marks: false },
  words(0, "name", C, 92, 52, "Racing Sans One"),
  number(0, C, 238, fitNumber2(r, "Racing Sans One", 210, 420), "Racing Sans One"),
  words(0, "unit", C, 367, 32, "Racing Sans One"),
  alert(0, C, 407, 42, "Racing Sans One")
]);
var lookout = face("lookout", "Lookout", {
  day: palette("#000000", "#A8B0B6", "#7E8992", "#E4E8EA", "#FF3020"),
  night: palette("#000000", "#667078", "#5E6870", "#8C969C", "#FF3020")
}, (s) => [reading(s, "Barlow Condensed", { warnBar: "fade" })], ([r]) => [
  { type: "bar", reading: 0, x: C, y: C, r: 240, thick: 50, start: 95, sweep: 350, look: "solid", marks: false },
  words(0, "both", C, 118, fitWords(both(r), "Barlow Condensed", 36, 200), "Barlow Condensed"),
  number(0, C, 210, fitNumber2(r, "Barlow Condensed", 150, 320), "Barlow Condensed"),
  alert(0, C, 330, 124, "Barlow Condensed")
]);
var ember = face("ember", "Ember", {
  day: palette("#000000", "#FF7A2A", "#FFB060", "#FF7A2A", "#FFE8D8"),
  night: palette("#000000", "#B0400E", "#E0601C", "#B0400E", "#FFC0A0")
}, (s) => [reading(s, "Chakra Petch")], ([r]) => [
  {
    type: "dial",
    reading: 0,
    x: C,
    y: C,
    r: 240,
    start: 135,
    sweep: 270,
    needle: 150,
    marks: false,
    zones: true,
    minor: 1,
    labelEvery: 1,
    labelSize: ticks(r.min, r.max, r.step).length > 8 && r.max >= 100 && !unitOf(r).divideLabels ? 40 : 46,
    font: "Chakra Petch"
  },
  words(0, "name", C, 336, fitWords(r.label, "Chakra Petch", 32, 130), "Chakra Petch"),
  alert(0, C, 412, 40, "Chakra Petch", "NO DATA", 28)
]);
var clubRacer = face("club-racer", "Club Racer", {
  day: palette("#FFC914", "#141414", "#141414", "#141414", "#B00010"),
  night: palette("#000000", "#C89A10", "#FFD040", "#E0B020", "#FF5040")
}, () => [reading("rpm", "Barlow Condensed"), reading("speed", "Barlow Condensed")], () => [
  {
    type: "dial",
    reading: 0,
    x: C,
    y: C,
    r: 238,
    start: 90,
    sweep: 270,
    needle: 196,
    marks: true,
    zones: true,
    minor: 4,
    labelEvery: 1,
    labelSize: 62,
    font: "Barlow Condensed"
  },
  words(0, "both", C, 158, 28, "Barlow Condensed"),
  number(1, 336, 322, 112, "Barlow Condensed"),
  words(1, "unit", 336, 382, 30, "Barlow Condensed"),
  alert(0, 318, 424, 38, "Barlow Condensed", "NO RPM", 30)
]);
var shiftBands = { bar: "place", needle: false, number: false, strip: false, list: [
  { from: 0, to: 4500, color: { day: "#20D860", night: "#148C3C" } },
  { from: 4500, to: 6500, color: { day: "#FFC81E", night: "#A87C10" } },
  { from: 6500, to: 8e3, color: { day: "#FF2A2A", night: "#D02020" } }
] };
var shiftLights = face("shift-lights", "Shift Lights", {
  day: palette("#08080A", "#C8CCD0", "#20D860", "#FFFFFF", "#FF3A30"),
  night: palette("#000000", "#7C8084", "#148C3C", "#A8ACB0", "#FF3A30")
}, () => [reading("rpm", "Oxanium", { bands: shiftBands }), reading("speed", "Oxanium")], () => [
  { type: "bar", reading: 0, x: C, y: C, r: 238, thick: 58, start: 180, sweep: 180, look: "segments", marks: false },
  number(1, C, 212, 172, "Oxanium"),
  words(1, "unit", C, 296, 30, "Oxanium"),
  line(C, 326, 360, 0, 3),
  number(0, 214, 368, 72, "Oxanium"),
  words(0, "name", 340, 368, 26, "Oxanium"),
  alert(0, C, 428, 40, "Oxanium")
]);
var teal = own("#2CF0DC", "#17887C");
var amber = own("#FFB428", "#A06A10");
var eighties = face("eighties", "Eighties Dash", {
  day: palette("#020A0C", "#8CD8D0", "#2CF0DC", "#2CF0DC", "#FF4A30"),
  night: palette("#000000", "#3C807A", "#17887C", "#17887C", "#FF4A30")
}, () => [reading("speed", "DSEG7"), reading("rpm", "DSEG7"), reading("coolant_temp", "DSEG7"), reading("fuel_pressure", "DSEG7")], () => [
  ...[236, 214, 192].map((r, i) => ({ type: "bar", reading: 1, x: C, y: C, r, thick: 18, start: 166, sweep: 208, look: "segments", marks: false, own: i ? teal : amber })),
  words(1, "name", C, 90, 26, "DSEG7"),
  number(0, C, 184, 112, "DSEG7"),
  words(0, "unit", C, 266, 30, "DSEG7"),
  line(C, 294, 380, 0, 3, teal),
  line(C, 376, 150, 90, 3, teal),
  number(2, 160, 340, 52, "DSEG7", amber),
  number(3, 320, 340, 52, "DSEG7", amber),
  words(2, "both", 166, 388, 28, "DSEG7"),
  words(3, "both", 314, 388, 28, "DSEG7"),
  alert(2, 186, 422, 30, "DSEG7"),
  alert(3, 294, 422, 30, "DSEG7"),
  alert(1, C, 116, 26, "DSEG7", "NO RPM", 26)
]);
var twin = face("twin", "Twin Needle", {
  day: palette("#3A0D14", "#F6E9CC", "#F6E9CC", "#F6E9CC", "#FF8060"),
  night: palette("#0C0204", "#B89A68", "#E8C888", "#B89A68", "#FF6040")
}, () => [reading("oil_pressure", "Barlow Condensed"), reading("coolant_temp", "Barlow Condensed")], (all3) => [
  line(C, C, 400, 90, 3),
  ...all3.flatMap((r, i) => {
    const side = i ? 1 : -1;
    return [
      {
        type: "dial",
        reading: i,
        x: C + side * 34,
        y: C,
        r: 200,
        start: i ? 58 : 122,
        sweep: i ? -116 : 116,
        needle: 158,
        marks: true,
        zones: true,
        minor: 4,
        labelEvery: every(r, 6),
        labelSize: 36,
        font: "Barlow Condensed"
      },
      words(i, "name", C + side * 58, 84, 40, "Barlow Condensed"),
      words(i, "unit", C + side * 58, 118, 28, "Barlow Condensed"),
      alert(i, C + side * 56, 384, 40, "Barlow Condensed", "NO DATA", 28)
    ];
  })
]);
var RING_COLORS = [own("#38B6FF", "#1F6C9C"), own("#B4F02C", "#6C901C"), own("#FF7AC8", "#A04A7C")];
var rings = face("rings", "Rings", {
  day: palette("#000000", "#FFFFFF", "#38B6FF", "#FFFFFF", "#FF3B30"),
  night: palette("#000000", "#8C9498", "#1F6C9C", "#A0A8AC", "#FF3B30")
}, () => ["coolant_temp", "oil_pressure", "battery"].map((s) => reading(s, "Barlow Condensed", { warnBar: "whole" })), (all3) => all3.flatMap((_, i) => {
  const y = 116 + i * 120;
  return [
    { type: "bar", reading: i, x: C, y: C, r: 238 - i * 46, thick: 38, start: 90, sweep: -180, look: "solid", marks: false, own: RING_COLORS[i] },
    number(i, 150, y, 84, "Barlow Condensed"),
    words(i, "both", 150, y + 46, 24, "Barlow Condensed", RING_COLORS[i]),
    alert(i, 268, C + (i - 1) * 62, 40, "Barlow Condensed")
  ];
}));
var checkList = face("check-list", "Check List", {
  day: palette("#E8ECEE", "#14181C", "#14181C", "#14181C", "#C40018"),
  night: palette("#000000", "#788490", "#A4B0BC", "#A4B0BC", "#FF4A3C")
}, () => ["oil_pressure", "coolant_temp", "fuel_pressure", "battery"].map((s) => reading(s, "Barlow Condensed")), (all3) => [
  ...[152, 240, 328].map((y) => line(C, y, y === 240 ? 440 : 390, 0, 3)),
  ...all3.flatMap((r, i) => {
    const y = [108, 196, 284, 372][i];
    const w = textWidth(widest(r), 88, r.font);
    return [
      words(i, "name", 82 + r.label.length * 34 * 0.48 / 2, y, 34, "Barlow Condensed"),
      number(i, 408 - w / 2, y, 88, "Barlow Condensed"),
      alert(i, 236, y, 30, "Barlow Condensed")
    ];
  })
]);
var mixture = { bar: "off", needle: false, number: true, strip: true, list: [
  { from: 10, to: 13.5, color: { day: "#4AA8FF", night: "#2A6CB8" } },
  { from: 13.5, to: 16, color: { day: "#2FD070", night: "#1F9A52" } },
  { from: 16, to: 20, color: { day: "#FF4A3D", night: "#D03A2C" } }
] };
var tuner = face("tuner", "Tuner", {
  day: palette("#0A0A0C", "#E8ECF0", "#FFFFFF", "#FFFFFF", "#FF4A3D"),
  night: palette("#000000", "#8C9094", "#D0D4D8", "#A8ACB0", "#FF4A3D")
}, () => [reading("lambda", "Chakra Petch", { bands: mixture }), reading("boost", "Chakra Petch"), reading("fuel_pressure", "Chakra Petch")], () => [
  // The dials only draw their color strips, side by side as one wide band.
  ...[238, 228, 218].map((r) => ({ type: "dial", reading: 0, x: C, y: C, r, start: 188, sweep: 164, needle: 0, marks: false, zones: true, minor: 1, labelEvery: 0, labelSize: 20, font: "Chakra Petch" })),
  { type: "bar", reading: 0, x: C, y: C, r: 238, thick: 42, start: 188, sweep: 164, look: "marker", marks: false },
  words(0, "name", C, 82, 28, "Chakra Petch"),
  number(0, C, 156, 128, "Chakra Petch"),
  say("RICH", 92, 226, 24, "Chakra Petch", own("#4AA8FF", "#2A6CB8")),
  say("LEAN", 388, 226, 24, "Chakra Petch", own("#FF4A3D", "#D03A2C")),
  alert(0, C, 226, 36, "Chakra Petch"),
  line(C, 258, 440, 0, 3),
  line(C, 356, 190, 90, 3),
  number(1, 142, 308, 68, "Chakra Petch"),
  number(2, 332, 308, 68, "Chakra Petch"),
  words(1, "both", 150, 358, 24, "Chakra Petch"),
  words(2, "both", 330, 358, 24, "Chakra Petch"),
  alert(1, 180, 402, 34, "Chakra Petch"),
  alert(2, 300, 402, 34, "Chakra Petch")
]);
var MORE = [
  { id: "character", name: "Character", about: "Five very different looks, for any one reading.", anyReading: true, faces: [meter, cockpit, stripe, lookout, ember] },
  { id: "drive", name: "Out Driving", about: "Speed and RPM together, from race car to 1980s dash.", anyReading: false, faces: [clubRacer, shiftLights, eighties] },
  { id: "engine", name: "Engine Watch", about: "Two, three or four engine readings, to see that all is well.", anyReading: false, faces: [twin, rings, checkList, tuner] }
];

// ../../app/src/gauge/gallery.ts
var colorSet = (id) => structuredClone(PRESETS.find((p) => p.id === id).colors);
var reading2 = (source, look = {}) => ({ ...defaultReading(source), ...look });
var single = (id, name, style, colors, font = "Barlow Condensed", bar3 = "solid") => ({
  id,
  name,
  colors,
  build: (source) => ({ ...defaultScene(), style, colors: colorSet(colors), single: reading2(source, { font, bar: bar3 }) })
});
var four = (id, name, colors, styles, font = "Barlow Condensed", bar3 = "solid") => ({
  id,
  name,
  colors,
  build: () => {
    const s = defaultScene();
    return { ...s, kind: "quad", colors: colorSet(colors), quadStyles: styles, quad: s.quad.map((r) => ({ ...r, font, bar: bar3 })) };
  }
});
var all = (style) => [style, style, style, style];
var placed = (id, name, colors, readings, items) => ({
  id,
  name,
  colors,
  build: () => {
    const r = readings();
    return {
      ...defaultScene(),
      kind: "custom",
      colors: colorSet(colors),
      custom: { readings: r, items: items().map((it, i) => ({ ...it, id: i + 1, own: null })) }
    };
  }
});
var tachArc = (id, name, colors, font, look, size) => placed(id, name, colors, () => [reading2("rpm", { font }), reading2("speed", { font })], () => [
  { type: "bar", reading: 0, x: C, y: C, r: 232, thick: 34, start: 135, sweep: 270, look, marks: true },
  { type: "number", reading: 1, x: C, y: 226, size, font },
  { type: "words", reading: 1, x: C, y: 330, size: 36, show: "unit", text: "", font },
  { type: "words", reading: 0, x: C, y: 112, size: 28, show: "name", text: "", font },
  { type: "alert", reading: 0, x: C, y: 410, size: 40, lost: "NO DATA", lostSize: 28, font }
]);
var tachDial = (id, name, colors, font) => ({
  id,
  name,
  colors,
  build: () => {
    const from = { ...defaultScene(), style: "combo", single: reading2("rpm", { font }) };
    const { readings, items } = unlock(from);
    const next = items.map((it) => it.type === "number" ? { ...it, reading: 1, size: Math.min(it.size, 80) } : it.type === "alert" ? { ...it, y: 432, size: 30, lost: "NO DATA", lostSize: 26 } : it);
    next.push({ type: "words", id: 99, own: null, reading: 1, x: C, y: 389, size: 26, show: "unit", text: "", font });
    return { ...from, kind: "custom", colors: colorSet(colors), custom: { readings: [...readings, reading2("speed", { font })], items: next } };
  }
});
var pair = (id, name, colors, a, b, font, look, size) => placed(id, name, colors, () => [reading2(a, { font }), reading2(b, { font })], () => [
  { type: "line", reading: 0, x: C, y: C, length: 360, angle: 0, width: 2 },
  ...[0, 1].flatMap((i) => {
    const up = i ? 1 : -1;
    return [
      { type: "bar", reading: i, x: C, y: C, r: 232, thick: 26, start: i ? 170 : 190, sweep: i ? -160 : 160, look, marks: false },
      { type: "number", reading: i, x: C, y: C + up * 62, size, font },
      { type: "words", reading: i, x: C, y: C + up * 128, size: 28, show: "both", text: "", font },
      { type: "alert", reading: i, x: C, y: C + up * 168, size: 30, lost: "", lostSize: 24, font }
    ];
  })
]);
var GALLERY = [
  { id: "classic", name: "Classic Dial", about: "A needle and a full dial, for any one reading.", anyReading: true, faces: [
    single("black", "Black", "analog", "black"),
    single("white", "White", "analog", "white", "B612"),
    single("cream", "Cream", "analog", "cream", "Oxanium"),
    single("blue", "Blue", "analog", "blue"),
    single("green", "Green", "analog", "green", "Chakra Petch"),
    single("race", "Race", "analog", "white", "Racing Sans One")
  ] },
  { id: "combo", name: "Dial and Number", about: "A needle for a quick glance, and a number to be exact.", anyReading: true, faces: [
    single("black", "Black", "combo", "black"),
    single("white", "White", "combo", "white", "Oxanium"),
    single("cream", "Cream", "combo", "cream")
  ] },
  { id: "digital", name: "Digital", about: "One large number with a bar around it.", anyReading: true, faces: [
    single("solid", "Solid", "digital", "black"),
    single("segments", "Segments", "digital", "blue", "Oxanium", "segments"),
    single("fine", "Fine Lines", "digital", "green", "Chakra Petch", "fine"),
    single("thin", "Thin", "digital", "white", "Barlow Condensed", "thin"),
    single("retro", "Retro", "digital", "cream", "DSEG7", "segments"),
    single("plain", "Number Only", "digital", "black", "Racing Sans One", "none")
  ] },
  { id: "tach", name: "Tach and Speed", about: "Engine RPM around the edge, with your speed in the middle.", anyReading: false, faces: [
    tachArc("arc", "Arc", "black", "Barlow Condensed", "solid", 170),
    tachArc("segments", "Segments", "blue", "Oxanium", "segments", 140),
    tachDial("dial", "Dial", "white", "Barlow Condensed")
  ] },
  { id: "pair", name: "Two Readings", about: "Two numbers that belong together, one above the other.", anyReading: false, faces: [
    pair("boost-afr", "Boost and AFR", "black", "boost", "lambda", "Barlow Condensed", "solid", 104),
    pair("oil-water", "Oil and Water", "green", "oil_pressure", "coolant_temp", "Oxanium", "segments", 96),
    pair("fuel-volts", "Fuel and Volts", "cream", "fuel_pressure", "battery", "Barlow Condensed", "fine", 104)
  ] },
  { id: "four", name: "Four Readings", about: "Speed, RPM, boost and oil pressure at once. Change any of them after adding.", anyReading: false, faces: [
    four("digital", "Digital", "black", all("digital")),
    four("segments", "Segments", "blue", all("digital"), "Oxanium", "segments"),
    four("dials", "Dials", "white", all("analog")),
    four("combo", "Combo", "black", all("combo")),
    four("mixed", "Mixed", "green", ["digital", "digital", "combo", "combo"]),
    four("fine", "Fine Lines", "cream", all("digital"), "Barlow Condensed", "fine")
  ] },
  ...MORE
];

// ../../app/src/gauge/color.ts
var hexToRgb = (hex) => {
  const n = parseInt(hex.slice(1), 16);
  return [n >> 16, n >> 8 & 255, n & 255];
};

// ../../app/src/gauge/render.ts
var rad = (deg) => deg * Math.PI / 180;
function band(ctx, r0, r1, from, to, [cx, cy] = [C, C]) {
  if (to === from) return;
  if (to < from) [from, to] = [to, from];
  ctx.beginPath();
  ctx.arc(cx, cy, r1, rad(from), rad(to));
  ctx.arc(cx, cy, r0, rad(to), rad(from), true);
  ctx.closePath();
  ctx.fill();
}
function mix(a, b, share) {
  const [x, y] = [hexToRgb(a), hexToRgb(b)];
  return `rgb(${x.map((v, i) => Math.round(v + (y[i] - v) * share)).join(",")})`;
}
function bar2(ctx, r0, r1, start, sweep, share, look = {}, center, begin = 0, end = 1) {
  const dir = Math.sign(sweep);
  if (look.marker) {
    const mid = start + sweep * share;
    band(ctx, r0 - 5, r1 + 3, mid - look.marker / 2, mid + look.marker / 2, center);
  } else if (look.segments) {
    const each = sweep / look.segments;
    const gap = (look.gap ?? 0) / 2 * dir;
    for (let i = Math.max(0, Math.ceil(begin * look.segments - 0.5)); i < Math.min(Math.round(share * look.segments), end < 1 ? Math.ceil(end * look.segments - 0.5) : Infinity); i++)
      band(ctx, r0, r1, start + each * i + gap, start + each * (i + 1) - gap, center);
  } else if (Math.min(share, end) > begin) {
    band(ctx, r0, r1, start + sweep * begin, start + sweep * Math.min(share, end), center);
  }
}
function baseline(ctx, y) {
  return y + ctx.measureText("0").actualBoundingBoxAscent / 2;
}
function label(ctx, font, text, x, y, size) {
  ctx.font = fontSpec(font, size);
  ctx.textAlign = "center";
  ctx.fillText(text, x, baseline(ctx, y));
}
function drawFace(ctx, s, theme2, image) {
  ctx.fillStyle = s.colors[theme2].face;
  ctx.fillRect(0, 0, SIZE, SIZE);
  if (!image) return;
  ctx.drawImage(image, 0, 0, SIZE, SIZE);
  const dim = s.imageDim / 100;
  const [r, g, b] = theme2 === "night" ? [0, 0, 0] : hexToRgb(s.colors.day.face);
  ctx.fillStyle = `rgba(${r},${g},${b},${theme2 === "night" ? 1 - (1 - dim) * 0.4 : dim})`;
  ctx.fillRect(0, 0, SIZE, SIZE);
}
function drawStatics(ctx, layout, p, theme2) {
  for (const part of layout.statics) {
    ctx.fillStyle = ctx.strokeStyle = "own" in part && part.own?.[theme2] || p[part.color];
    ctx.globalAlpha = "alpha" in part ? part.alpha ?? 1 : 1;
    if (part.type === "arc") {
      if (part.look) bar2(ctx, part.r0, part.r1, part.from, part.to - part.from, 1, part.look, part.center);
      else band(ctx, part.r0, part.r1, part.from, part.to, part.center);
    } else if (part.type === "line") {
      ctx.lineWidth = part.width;
      ctx.beginPath();
      ctx.moveTo(part.x0, part.y0);
      ctx.lineTo(part.x1, part.y1);
      ctx.stroke();
    } else if (part.type === "tick") {
      ctx.lineWidth = part.width;
      ctx.beginPath();
      ctx.moveTo(...polar(part.angle, part.r0, part.center));
      ctx.lineTo(...polar(part.angle, part.r1, part.center));
      ctx.stroke();
    } else {
      label(ctx, part.font, part.text, part.x, part.y, part.size);
    }
  }
  ctx.globalAlpha = 1;
}
function drawLive(ctx, layout, p, theme2, frames) {
  for (const part of layout.live) {
    const f = frames[part.reading];
    const warn = f.alerts.high || f.alerts.low;
    const colorOf = (m, own2) => part.ranges && m.range !== null ? part.ranges[m.range]?.color[theme2] ?? own2 : m.warn ? p.warn : own2;
    const now = (v) => ({ warn, range: "min" in part ? rangeAt(part.ranges, v, part) : null });
    if (part.type === "needle") {
      const v = f.value === null ? part.min : f.shown;
      const angle = valueToAngle(v, part.min, part.max, part.start, part.sweep);
      ctx.save();
      ctx.translate(...part.center);
      ctx.rotate(rad(angle));
      ctx.fillStyle = colorOf(now(f.value), part.own?.[theme2] ?? p.live);
      ctx.beginPath();
      ctx.moveTo(-part.tail, -part.baseWidth / 2);
      ctx.lineTo(part.length, -part.tipWidth / 2);
      ctx.lineTo(part.length, part.tipWidth / 2);
      ctx.lineTo(-part.tail, part.baseWidth / 2);
      ctx.fill();
      ctx.restore();
      ctx.fillStyle = p.marks;
      ctx.beginPath();
      ctx.arc(...part.center, part.capR, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = p.face;
      ctx.beginPath();
      ctx.arc(...part.center, part.capR - (part.capR > 15 ? 4 : 3), 0, Math.PI * 2);
      ctx.fill();
    } else if (part.type === "arc") {
      if (f.value === null) continue;
      const color = part.own?.[theme2] ?? p.live;
      const share = (v) => valueToAngle(v, part.min, part.max, 0, 1);
      const draw = (begin, end) => bar2(ctx, part.rInner, part.rOuter, part.start, part.sweep, share(f.shown), part.look, part.center, begin, end);
      if (part.warn === "bands") {
        ctx.fillStyle = color;
        draw();
        ctx.fillStyle = p.warn;
        if (part.low !== null) draw(0, share(part.low));
        if (part.limit !== null) draw(share(part.limit));
        for (const x of [...part.ranges ?? []].reverse()) {
          const { from, to } = reach(x, part);
          ctx.fillStyle = x.color[theme2];
          if (to > part.min && from < part.max) draw(share(from), share(to));
        }
      } else if (part.warn === "past" && part.limit !== null && part.limit > part.min) {
        ctx.fillStyle = f.alerts.low ? p.warn : color;
        draw();
        ctx.fillStyle = p.warn;
        if (part.limit < part.max) draw(share(part.limit));
      } else {
        const to = colorOf(now(f.value), color);
        ctx.fillStyle = part.warn === "fade" && f.was ? mix(colorOf(f.was, color), to, f.fade ?? 1) : to;
        draw();
      }
    } else if (part.type === "number") {
      const text = f.value === null ? "--" : formatValue(f.value, part.decimals);
      const own2 = part.own?.[theme2] ?? p.number;
      ctx.fillStyle = part.fixed ? own2 : colorOf(now(f.value === null ? null : Number(text)), own2);
      ctx.font = fontSpec(part.font, part.size);
      ctx.textAlign = "center";
      const y = baseline(ctx, part.y);
      let x = part.x - textWidth(text, part.size, part.font) / 2;
      for (const ch of text) {
        const w = charWidth(ch, part.size, part.font);
        ctx.fillText(ch, x + w / 2, y);
        x += w;
      }
    } else if (part.type === "alert") {
      if (part.above !== void 0 ? !f.alerts.high : !f.alerts.low) continue;
      ctx.fillStyle = p.warn;
      label(ctx, part.font, part.text, part.x, part.y, part.size);
    } else if (f.value === null) {
      ctx.fillStyle = p.warn;
      label(ctx, part.font, part.text, part.x, part.y, part.size);
    }
  }
}

// gauge.js
var calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
var REST = { boost: 14.2, rpm: 4200, speed: 62, oil_pressure: 58, fuel_pressure: 52, lambda: 12.4, coolant_temp: 194, battery: 14.1 };
var REV = { boost: 11, rpm: 2600, speed: 60, oil_pressure: 22 };
var clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
var ease = (t) => t * t * (3 - 2 * t);
var Gauge = class {
  constructor(canvas, scene, theme2 = "day") {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.theme = theme2;
    this.back = document.createElement("canvas");
    this.started = calm ? -1e9 : null;
    this.rev = canvas.hasAttribute("data-rev");
    this.use(scene);
    if (canvas.dataset.face) {
      all2.set(canvas, this);
      seen.observe(canvas);
    }
  }
  use(scene) {
    this.scene = scene;
    this.layout = buildLayout(scene);
    this.readings = activeReadings(scene);
    this.size = 0;
    this.last = "";
  }
  /** `values` by reading. Draws only when something changed. */
  draw(values) {
    const size = Math.min(960, Math.round(this.canvas.clientWidth * Math.min(devicePixelRatio, 2)));
    if (!size) return;
    const palette2 = this.scene.colors[this.theme];
    if (size !== this.size) {
      this.size = this.canvas.width = this.canvas.height = this.back.width = this.back.height = size;
      const b = this.back.getContext("2d");
      b.scale(size / 480, size / 480);
      drawFace(b, this.scene, this.theme, null);
      drawStatics(b, this.layout, palette2, this.theme);
      this.ctx.scale(size / 480, size / 480);
      this.last = "";
    }
    const frames = this.readings.map((r) => {
      if (values[r.source] === null) return { shown: r.min, value: null, alerts: { high: false, low: false } };
      const v = clamp(values[r.source], r.min, r.max);
      return { shown: v, value: v, alerts: { high: r.warnHigh !== null && v >= r.warnHigh, low: r.warnLow !== null && v <= r.warnLow } };
    });
    const now = frames.map((f) => f.value?.toFixed(3)).join();
    if (now === this.last) return;
    this.last = now;
    this.ctx.drawImage(this.back, 0, 0, 480, 480);
    drawLive(this.ctx, this.layout, palette2, this.theme, frames);
  }
  /** Lowest to highest and back to `to`, the way a car's gauges sweep when it is switched on. */
  sweep(now, to = REST, extra = 0) {
    if (this.started === null) return this.at(() => 0);
    const t = (now - this.started) / 1e3;
    const up = ease(clamp(t / 0.75)), down = ease(clamp((t - 0.85) / 0.8));
    this.draw(this.at((r, rest) => t < 0.85 ? up : 1 + (rest - 1) * down, to, extra));
  }
  at(share, to = REST, extra = 0) {
    const out = {};
    for (const r of this.readings) {
      const rest = (clamp(to[r.source] + extra * (REV[r.source] ?? 0), r.min, r.max) - r.min) / (r.max - r.min);
      out[r.source] = r.min + (r.max - r.min) * share(r, rest);
    }
    return out;
  }
};
var all2 = /* @__PURE__ */ new Map();
var inView = /* @__PURE__ */ new Set();
var seen = new IntersectionObserver((list) => {
  for (const e of list) {
    const g = all2.get(e.target);
    if (!e.isIntersecting) {
      inView.delete(g);
      continue;
    }
    inView.add(g);
    g.started ??= performance.now() + Number(e.target.dataset.wait ?? 0);
  }
}, { threshold: 0.15 });

// picks.js
function fill(came, picked2) {
  const out = came.map((_, i) => picked2[i] ?? null);
  const left = [...came, ...SOURCES.map((s) => s.id)];
  return out.map((x, i) => {
    if (x) return x;
    const free = [came[i], ...left].find((s) => !out.includes(s));
    out[i] = free;
    return free;
  });
}
var unit = (r) => getUnit(getSource(r.source), r.unit);
var both2 = (r) => unit(r).divideLabels ? r.label : `${r.label} ${unit(r).label}`;
var TEXT = { name: (r) => r.label, unit: (r) => unit(r).label, both: both2 };
var longest = (r) => Math.max(...ticks(r.min, r.max, r.step).map((v) => String(Number((v / (unit(r).divideLabels ?? 1)).toFixed(3))).length));
function withReadings(scene, sources, id) {
  const was = activeReadings(scene);
  if (was.every((r, i) => r.source === sources[i])) return scene;
  const now = was.map((r, i) => r.source === sources[i] ? r : { ...defaultReading(sources[i]), font: r.font, bar: r.bar, warnBar: r.warnBar, fixedNumber: r.fixedNumber });
  if (scene.kind === "quad") return { ...scene, quad: now };
  if (scene.kind !== "custom") return { ...scene, single: now[0] };
  const items = scene.custom.items.flatMap((it) => {
    const a = was[it.reading], b = now[it.reading];
    if (a === b || it.type === "line" || it.type === "bar") return [it];
    if (it.type === "words" && it.show === "own") return [];
    if (it.type === "number") {
      const [from, to] = [a, b].map((r) => textWidth(widest(r), it.size, it.font)), size = Math.floor(it.size * Math.min(1, from / to));
      return [{ ...it, size, x: id === "engine-check-list" ? 408 - textWidth(widest(b), size, it.font) / 2 : it.x }];
    }
    if (it.type === "words" && TEXT[it.show]) {
      const [from, to] = [a, b].map((r) => TEXT[it.show](r).length);
      return id === "engine-check-list" ? [{ ...it, x: it.x + (to - from) * it.size * 0.48 / 2 }] : [{ ...it, size: Math.max(20, Math.floor(it.size * Math.min(1, 1.7 * from / to))) }];
    }
    if (it.type === "dial" && it.labelEvery) {
      const shown = Math.max(6, Math.ceil(ticks(a.min, a.max, a.step).length / it.labelEvery));
      return [{ ...it, labelEvery: Math.ceil(ticks(b.min, b.max, b.step).length / shown), labelSize: Math.floor(it.labelSize * Math.min(1, 1.7 * longest(a) / longest(b))) }];
    }
    return [it];
  });
  return { ...scene, custom: { readings: now, items } };
}

// faces.js
var $ = (id) => document.getElementById(id);
await Promise.allSettled(FONTS.map((f) => document.fonts.load(fontSpec(f.id, 40), "0AZ")));
var faces = GALLERY.flatMap((c) => c.faces.map((f) => ({ c, f, id: `${c.id}-${f.id}` })));
$("count").textContent = faces.length;
var picked = [null, null, null, null];
var theme = "day";
var at = 0;
var move = 50;
var LOOKS = { "pair-boost-afr": "Solid", "pair-oil-water": "Segments", "pair-fuel-volts": "Fine Lines" };
var nameOf = (x) => LOOKS[x.id] && picked.some(Boolean) ? LOOKS[x.id] : x.f.name;
var build = (x) => {
  const scene = x.f.build("boost"), sources = fill(activeReadings(scene).map((r) => r.source), picked);
  return x.c.anyReading ? x.f.build(sources[0]) : withReadings(scene, sources, x.id);
};
for (const c of GALLERY) {
  const set = document.createElement("section");
  set.className = "set";
  set.style.padding = 0;
  set.innerHTML = `<h2>${c.name}</h2><p>${c.about.replace(" Change any of them after adding.", "")}</p><ul></ul>`;
  for (const x of faces.filter((x2) => x2.c === c)) {
    const li = document.createElement("li"), b = document.createElement("button"), canvas = document.createElement("canvas");
    canvas.dataset.face = x.id;
    canvas.setAttribute("aria-hidden", true);
    b.append(canvas, nameOf(x));
    b.setAttribute("aria-label", `${c.name}, ${nameOf(x)}`);
    b.onclick = () => show(faces.indexOf(x));
    li.append(b);
    set.lastChild.append(li);
    x.button = b;
    x.gauge = new Gauge(canvas, build(x));
  }
  $("list").append(set);
}
var big = new Gauge($("big"), build(faces[0]));
var onColor = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => (parseInt(hex.slice(i, i + 2), 16) / 255) ** 2.2);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.18 ? "#000" : "#fff";
};
function wear(scene) {
  const day = scene.colors.day, own2 = (scene.custom?.items ?? []).map((i) => i.own?.day);
  const vivid = (hex) => {
    const v = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
    return Math.max(...v) - Math.min(...v);
  };
  const color = [day.live, ...own2, day.warn].find((x) => x && vivid(x) > 90) ?? "#ff6e00";
  const root = document.documentElement.style, dark = theme === "night";
  root.setProperty("--stage", dark ? "#000" : color);
  root.setProperty("--on", dark ? "#fff" : onColor(color));
  root.setProperty("--page", dark ? "#0d0d0e" : "#f4f4f0");
  root.setProperty("--ink", dark ? "#f4f4f0" : "#101010");
}
function choices(sources) {
  const box = $("picks");
  box.className = sources.length > 1 ? "many" : "";
  while (box.children.length > sources.length) box.lastChild.remove();
  while (box.children.length < sources.length) {
    const i = box.children.length, menu = document.createElement("select");
    for (const s of SOURCES) menu.add(new Option(s.name, s.id));
    menu.setAttribute("aria-label", `Reading ${i + 1}`);
    menu.onchange = () => {
      const other = [...box.children].findIndex((m, k) => k !== i && m.value === menu.value);
      if (other >= 0) picked[other] = menu.dataset.was;
      picked[i] = menu.value;
      rebuild();
    };
    box.append(menu);
  }
  sources.forEach((s, i) => {
    box.children[i].value = box.children[i].dataset.was = s;
  });
  $("original").hidden = !picked.some(Boolean);
}
function show(i, quiet) {
  at = (i + faces.length) % faces.length;
  const { c, id } = faces[at], name = nameOf(faces[at]), scene = build(faces[at]);
  big.theme = theme;
  big.use(scene);
  big.started = calm ? -1e9 : performance.now();
  move = 50;
  $("move").value = 50;
  $("name").textContent = name;
  $("shows").textContent = c.name;
  choices(activeReadings(scene).map((r) => r.source));
  $("big").setAttribute("aria-label", `${c.name}, ${name}`);
  faces.forEach((x, k) => x.button.setAttribute("aria-pressed", k === at));
  wear(scene);
  if (!quiet) try {
    history.replaceState(null, "", `#${id}`);
  } catch {
  }
}
function rebuild() {
  for (const x of faces) {
    x.button.lastChild.textContent = nameOf(x);
    x.button.setAttribute("aria-label", `${x.c.name}, ${nameOf(x)}`);
    x.gauge.theme = theme;
    x.gauge.use(build(x));
  }
  show(at, true);
}
$("prev").onclick = () => show(at - 1);
$("next").onclick = () => show(at + 1);
$("original").onclick = () => {
  picked = picked.map(() => null);
  rebuild();
};
for (const t of ["day", "night"]) $(t).onclick = () => {
  theme = t;
  for (const x of ["day", "night"]) $(x).setAttribute("aria-pressed", x === t);
  rebuild();
};
$("move").oninput = (e) => {
  move = Number(e.target.value);
  big.started = -1e9;
};
var wanted = () => faces.findIndex((x) => `#${x.id}` === location.hash);
addEventListener("hashchange", () => {
  if (wanted() >= 0) show(wanted(), true);
});
show(Math.max(0, wanted()), true);
var moved = () => big.at((r, rest) => move < 50 ? rest * move / 50 : rest + (1 - rest) * (move - 50) / 50);
function frame(now) {
  requestAnimationFrame(frame);
  for (const g of inView) g.sweep(now, REST);
  if (big.started < 0) big.draw(moved());
  else big.sweep(now, REST);
}
requestAnimationFrame(frame);
