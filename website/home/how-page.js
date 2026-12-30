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

// ../../app/src/gauge/gallery-umbrella.ts
var C = 240;
var FONT = '"Barlow Condensed"';
var palette = (face3, number2, warn) => ({ face: face3, marks: "#FFFFFF", live: "#FF7A00", number: number2, warn });
var sign = (gap, text, y, size, outline, places) => places.map(([x, from, to]) => ({
  type: "label",
  text,
  x,
  y,
  size,
  color: "number",
  outline,
  show: { ...from === void 0 ? {} : { from }, ...to === void 0 ? {} : { to }, gap }
}));
var TINTS = {
  cold: { name: "Umbrella, cold", day: "#2E7FD0", night: "#1C4C7C" },
  normal: { name: "Umbrella, normal", day: "#F2E6C8", night: "#8C7C5C" },
  hot: { name: "Umbrella, too hot", day: "#E23A2C", night: "#8C2018" },
  shaft: { name: "Shaft", day: "#D9DEE4", night: "#84888C" },
  hook: { name: "Hook", day: "#C07A34", night: "#70461E" },
  lines: { name: "Lines", day: "#0A0E16", night: "#040608" },
  sky: { name: "Sky", day: "#0A162C", night: "#03070E" }
};
var RAINY = { storm: { name: "Rainy sky", day: "#1E242E", night: "#090B0E" } };
var LAST = {
  rain: { name: "Rain", day: "#9CD0F8", night: "#3E5C74" },
  alarm: { name: "HIGH", day: "#FF5A48", night: "#D8442E" },
  words: { name: "COOLANT", day: "#9CC8E8", night: "#54708A" },
  lost: { name: "NO DATA", day: "#FF5A48", night: "#D04418" },
  outline: { name: "Outline", day: "#000000", night: "#000000" }
};
var LINES = ["#0A0E16", "#040608", "lines"];
var SHAFT = ["#D9DEE4", "#84888C", "shaft"];
var TONES = ["cold", "normal", "hot"];
var PANEL = {
  cold: [["#2E7FD0", "#1C4C7C", "cold"], ["#2468B0", "#153C64", "cold"], ["#FFFFFF", "#B0B8C0", { on: "cold" }]],
  normal: [["#F2E6C8", "#8C7C5C", "normal"], ["#DCCBA0", "#786A4C", "normal"], ["#14202E", "#080C10", { on: "normal" }]],
  hot: [["#E23A2C", "#8C2018", "hot"], ["#BE2A20", "#701610", "hot"], ["#FFFFFF", "#C8B0A8", { on: "hot" }]]
};
var K = { a: "#FF0000", b: "#00FF00", lines: "#000000", tip: "#0000FF", ink: "#FFFF00", edge: "#FF00FF", high: "#00FFFF" };
var KEYS = Object.values(K);
var canopy = (t) => {
  const [a, b, ink] = PANEL[t];
  return [a, b, LINES, SHAFT, ink, a, t === "normal" ? ["#B80018", "#4C0008", "hot"] : ink];
};
var looks = ({ stage }, colors) => [1, 2].map((i) => ({ show: stage(i), colors: colors(TONES[i]) }));
var dial = (unit2, wide, labels) => {
  const [middle, step2] = unit2 === "c" ? [90, 10] : [200, 20];
  const first = -(labels - 1) / 2;
  return { min: middle - wide * step2, max: middle + wide * step2, step: step2, numbers: Array.from({ length: labels }, (_, i) => ({ n: middle + (first + i) * step2, place: first + i })) };
};
var rad = (deg) => deg * Math.PI / 180;
var around = (deg, r) => [C + Math.sin(rad(deg)) * r, C - Math.cos(rad(deg)) * r];
function digits(x, n, [px, py], size, fill2, edge2, width = 8) {
  x.font = `600 ${size}px ${FONT}`;
  x.textAlign = "center";
  x.textBaseline = "alphabetic";
  x.lineJoin = "round";
  const y = py + size * 0.35;
  if (edge2) {
    x.lineWidth = width;
    x.strokeStyle = edge2;
    x.strokeText(String(n), px, y);
  }
  x.fillStyle = fill2;
  x.fillText(String(n), px, y);
}
function dome(x, panels, top, side2, bend, wave) {
  const u = (i) => i / panels * 2 - 1;
  x.lineJoin = x.lineCap = "round";
  x.lineWidth = 3;
  x.strokeStyle = K.lines;
  for (let i = 0; i < panels; i++) {
    const [a, b] = [side2(u(i)), side2(u(i + 1))];
    x.beginPath();
    x.moveTo(...top);
    x.quadraticCurveTo(...bend(u(i)), ...a);
    x.quadraticCurveTo((a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - wave, ...b);
    x.quadraticCurveTo(...bend(u(i + 1)), ...top);
    x.closePath();
    x.fillStyle = i % 2 ? K.b : K.a;
    x.fill();
    x.stroke();
  }
  x.strokeStyle = K.tip;
  x.lineWidth = 7;
  x.beginPath();
  x.moveTo(top[0], top[1] - 2);
  x.lineTo(top[0], top[1] - 13);
  x.stroke();
}
var H = { lines: "#000000", shaft: "#0000FF", hook: "#00FF00", tip: "#FF0000" };
var HANDLE = [LINES, SHAFT, ["#C07A34", "#70461E", "hook"], ["#FFFFFF", "#A4A8AC", "shaft"]];
function shaft(x, up, down, r, c) {
  x.lineCap = "round";
  for (const [color, width] of [[c.lines, 17], [c.shaft, 9]]) {
    x.strokeStyle = color;
    x.lineWidth = width;
    x.beginPath();
    x.moveTo(0, -up);
    x.lineTo(0, down - 36);
    x.stroke();
  }
  for (const [color, width] of [[c.lines, 23], [c.hook, 15]]) {
    x.strokeStyle = color;
    x.lineWidth = width;
    x.beginPath();
    x.moveTo(0, down - 44);
    x.lineTo(0, down - r);
    x.arc(r, down - r, r, Math.PI, 0, true);
    x.lineTo(2 * r, down - r - 7);
    x.stroke();
  }
}
function handle(up, down, r) {
  const pivot = { x: 18, y: up + 30 };
  return { pivot, art: { w: 2 * r + 34, h: up + down + 44, frames: 1, scale: 1, colors: HANDLE, keys: Object.values(H), draw: (x) => {
    x.translate(pivot.x, pivot.y);
    shaft(x, up, down, r, H);
    x.beginPath();
    x.moveTo(0, -up - 22);
    x.lineTo(12, -up + 6);
    x.lineTo(-12, -up + 6);
    x.closePath();
    x.lineJoin = "round";
    x.lineWidth = 8;
    x.strokeStyle = H.lines;
    x.stroke();
    x.fillStyle = H.tip;
    x.fill();
    x.beginPath();
    x.arc(0, 0, 15, 0, 7);
    x.fillStyle = H.lines;
    x.fill();
    x.beginPath();
    x.arc(0, 0, 10, 0, 7);
    x.fillStyle = H.shaft;
    x.fill();
  } } };
}
var sky = { w: 480, h: 480, frames: 1, scale: 1, solid: true, colors: [["#0A162C", "#03070E", "sky"]], draw: (x) => {
  x.fillStyle = "#0A162C";
  x.fillRect(0, 0, 480, 480);
} };
var skies = ({ stage }) => ({ type: "base", art: sky, looks: [{ show: stage(2), colors: [["#1E242E", "#090B0E", "storm"]] }] });
var DROPS = [[30, 158], [54, 108], [92, 66], [140, 37], [194, 22], [286, 22], [340, 37], [388, 66], [426, 108], [450, 158]];
var splash = { w: 232, h: 84, frames: 8, scale: 2, colors: [["#9CD0F8", "#3E5C74", "rain"]], draw: (x, f) => {
  x.translate(-8, 0);
  x.fillStyle = "#9CD0F8";
  DROPS.forEach(([px, py], i) => {
    const p = (f + i * 3) % 8 / 8;
    if (p < 0.8) for (const d of [-1, 1]) {
      x.beginPath();
      x.arc(px + d * (8 + p * 13), py - 4 - Math.sin(p * Math.PI) * 14, 4.5 - p * 1.5, 0, 7);
      x.fill();
    }
  });
} };
var words = ({ gap, stage }, y, size, places, high) => {
  const at = [[places[0], void 0, 99.5 - gap], [places[1], 99.5 - gap, void 0]];
  return [
    { type: "number", x: 234, y, size, outline: 7, warns: true, show: stage(0, 2) },
    ...sign(gap, "\xB0", y, size, 7, at),
    // The same sign on top of it in the color of a warning, like the number.
    ...sign(gap, "\xB0", y, size, 7, at).map((p) => ({ type: "warning", at: "high", text: "\xB0", x: p.x, y, size, color: ["#FF5A48", "#D8442E", "alarm"], show: p.show })),
    { type: "warning", at: "high", text: "HIGH", x: high[0], y: high[1], size: high[2], color: ["#FF5A48", "#D8442E", "alarm"], outline: 6, flash: 2 }
  ];
};
var lost = (y, big, small) => [
  { type: "nodata", text: "COOLANT", x: C, y: y - big * 0.8, size: small, color: ["#9CC8E8", "#54708A", "words"], outline: 5 },
  { type: "nodata", text: "NO DATA", x: C, y, size: big, color: ["#FF5A48", "#D04418", "lost"], outline: 6 }
];
var RAIN = ["#9CD0F8", "#3E5C74", "rain"];
var common = {
  source: "coolant_temp",
  font: "Barlow Condensed",
  still: 95,
  gap: 1.2,
  range: [5, 135],
  colors: { day: palette("#0A162C", "#FFFFFF", "#FF5A48"), night: palette("#03070E", "#E0A080", "#D8442E") },
  // Red is there just before HIGH, which starts at 230 °F.
  stages: [{ name: "Cold" }, { name: "Normal", from: 76.5 }, { name: "Too hot", from: 108.5 }]
};
var sideHandle = handle(104, 138, 16);
var side = {
  ...common,
  id: "umbrella-side",
  name: "Umbrella",
  about: "The handle swings to the temperature. It rains when the engine is too hot.",
  tints: { ...TINTS, ...RAINY, ...LAST },
  build: (t) => {
    const { min, max: max2, numbers } = dial(t.unit, 3.5, 7), hot = t.start(2);
    const art = t.picture(`side ${hot}`, () => ({ w: 456, h: 262, frames: 1, scale: 1, colors: canopy("cold"), keys: KEYS, draw: (x) => {
      x.translate(-12, -2);
      dome(x, 7, [C, 22], (u) => [C + u * 224, 252 - Math.abs(u) ** 2 * 14], (u) => [C + u * 212 * (1 + 0.12 * Math.abs(u)), 26 + Math.abs(u) ** 3 * 18], 24);
      for (const { n, place } of numbers) {
        const [px, py] = around(place * 25, 174);
        digits(x, n, [px, py + 6], 44, n >= hot ? K.high : K.ink, K.edge);
      }
    } }));
    return [
      skies(t),
      { type: "particles", motion: "rain", count: 44, color: RAIN, show: t.stage(2) },
      { type: "sprite", art, x: 12, y: 2, looks: looks(t, canopy), show: t.stage(0, 2) },
      { type: "sprite", art: splash, x: 8, y: 0, fps: 12, show: t.stage(2) },
      ...words(t, 428, 76, [283, 300], [360, 338, 50]),
      { type: "pointer", ...sideHandle, x: C, y: C, min, max: max2, start: 182.5, sweep: 175, show: t.stage(0, 2) },
      ...lost(260, 72, 40)
    ];
  }
};
var aboveHandle = handle(108, 74, 14);
var P = { cold: ["#FF0000", "#800000"], normal: ["#00FF00", "#008000"], hot: ["#0000FF", "#000080"], none: ["#FFFF00", "#808000"], sky: "#FF00FF", lines: "#000000", ink: { cold: "#00FFFF", normal: "#FFFFFF", hot: "#808080" } };
var above = {
  ...common,
  id: "umbrella-above",
  name: "Umbrella from Above",
  about: "A number in each panel, and rings of rain when the engine is too hot.",
  tints: { ...TINTS, ...LAST },
  build: (t) => {
    const { min, max: max2, numbers } = dial(t.unit, 4.5, 9), [warm, hot] = [t.start(1), t.start(2)];
    const art = t.picture(`above ${warm} ${hot}`, () => ({
      w: 480,
      h: 480,
      frames: 1,
      scale: 1,
      solid: true,
      colors: [...TONES.flatMap((k) => PANEL[k].slice(0, 2)), ["#1E2A3E", "#0C1016", "sky"], ["#162338", "#080C12", "sky"], ["#0A162C", "#03070E", "sky"], LINES, ...TONES.map((k) => PANEL[k][2])],
      keys: [...P.cold, ...P.normal, ...P.hot, ...P.none, P.sky, P.lines, P.ink.cold, P.ink.normal, P.ink.hot],
      draw: (x) => {
        x.fillStyle = P.sky;
        x.fillRect(0, 0, 480, 480);
        x.lineJoin = "round";
        for (let i = 0; i < 12; i++) {
          const mid = (i - 4) * 30, n = numbers[i]?.n;
          const tone = n === void 0 ? "none" : n < warm ? "cold" : n < hot ? "normal" : "hot";
          x.beginPath();
          x.moveTo(C, C);
          x.lineTo(...around(mid - 15, 234));
          x.quadraticCurveTo(...around(mid, 206), ...around(mid + 15, 234));
          x.closePath();
          x.fillStyle = P[tone][i % 2];
          x.fill();
          x.strokeStyle = P.lines;
          x.lineWidth = 3;
          x.stroke();
          if (n !== void 0 && tone !== "none") digits(x, n, around(mid, 176), 44, P.ink[tone], null);
        }
      }
    }));
    return [
      { type: "base", art },
      { type: "particles", motion: "ripple", count: 10, color: RAIN, show: t.stage(2) },
      { type: "pointer", ...aboveHandle, x: C, y: C, min, max: max2, start: 135, sweep: 270, show: t.stage(0, 2) },
      ...words(t, 392, 84, [289, 308], [C, 448, 42]),
      ...lost(404, 52, 30)
    ];
  }
};
var W = { x: 172, y: 238 };
var turningArt = { w: 344, h: 354, frames: 1, scale: 1, keys: [K.a, K.b, K.lines, K.tip, K.ink], colors: turningColors("cold"), draw: (x) => {
  x.translate(W.x, W.y);
  shaft(x, 110, 108, 15, { lines: K.lines, shaft: K.tip, hook: K.ink });
  dome(x, 5, [0, -222], (u) => [u * 164, -98 + u * u * 2], (u) => [u * 138 * (1 + 0.22 * Math.abs(u)), -214 + Math.abs(u) * 8], 20);
} };
function turningColors(t) {
  return [PANEL[t][0], PANEL[t][1], LINES, SHAFT, ["#C07A34", "#70461E", "hook"]];
}
var NUMBERS = [K.ink, K.edge, K.high];
var numberColors = (t) => {
  const c = canopy(t);
  return [c[4], c[5], c[6]];
};
var turning = {
  ...common,
  id: "umbrella-turning",
  name: "Turning Umbrella",
  about: "The whole umbrella tilts with the temperature, and uncovers the numbers below it.",
  tints: { ...TINTS, ...RAINY, ...LAST },
  build: (t) => {
    const { min, max: max2, numbers } = dial(t.unit, 4, 9), hot = t.start(2);
    const art = t.picture(`numbers ${hot}`, () => ({ w: 380, h: 246, frames: 1, scale: 1, colors: numberColors("cold"), keys: NUMBERS, draw: (x) => {
      x.translate(-50, -56);
      for (const { n, place } of numbers) digits(x, n, around(place * 25, 156), 48, n >= hot ? K.high : K.ink, K.edge);
    } }));
    return [
      skies(t),
      { type: "particles", motion: "rain", count: 48, color: RAIN, show: t.stage(2) },
      ...words(t, 428, 76, [283, 300], [110, 196, 54]),
      { type: "pointer", art: turningArt, pivot: W, looks: looks(t, turningColors), x: C, y: C, min, max: max2, start: 170, sweep: 200, reveal: { art, x: 50, y: 56, looks: looks(t, numberColors) }, show: t.stage(0, 2) },
      ...lost(260, 72, 40)
    ];
  }
};
var UMBRELLAS = [side, above, turning];

// ../../app/src/gauge/gallery-animated.ts
var R = (i, k) => {
  const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5;
  return v - Math.floor(v);
};
var TURN = Math.PI * 2;
function flake(x, cx, cy, r, turn2, color, melt, more) {
  x.translate(cx, cy);
  x.rotate(turn2);
  x.strokeStyle = color;
  x.lineCap = "round";
  x.lineWidth = 13 + melt * 10 + more;
  for (let i = 0; i < 6; i++) {
    x.rotate(Math.PI / 3);
    x.beginPath();
    x.moveTo(0, 0);
    x.lineTo(r, 0);
    for (const [p, l] of [[0.45, 0.3], [0.72, 0.24]]) {
      const q = l * (1 - melt * 0.8);
      for (const side2 of [1, -1]) {
        x.moveTo(r * p, 0);
        x.lineTo(r * (p + q * 0.6), r * q * side2);
      }
    }
    x.stroke();
  }
}
function tongue(x, cx, y0, w, h, p, s) {
  const left = [], right = [];
  for (let i = 0; i <= 24; i++) {
    const u = i / 24;
    const half = Math.max(0, w * Math.sin(Math.PI * (u * 0.93 + 0.07) ** 0.55) * (1 - u * 0.25) + w * 0.06 * Math.sin(u * 9 + s - p * 2) * u);
    const sway = (Math.sin(u * 3.5 + s - p) * 0.22 + Math.sin(u * 6 + s * 2 - p * 2) * 0.1) * w * u * 1.6;
    left.push([cx + sway - half, y0 - h * u]);
    right.push([cx + sway + half, y0 - h * u]);
  }
  x.beginPath();
  for (const q of [...left, ...right.reverse()]) x.lineTo(...q);
  x.closePath();
}
function fire(x, cx, y, s, p, edge2 = 0) {
  for (const [c, k] of [["#E8260C", 1], ["#FF7A00", 0.74], ["#FFC81E", 0.5], ["#FFF3B0", 0.26]]) {
    const shape2 = (draw) => {
      if (edge2 && k === 1) {
        x.strokeStyle = "#741306";
        x.lineWidth = edge2;
        x.lineJoin = "round";
        draw();
        x.stroke();
      }
    };
    const shapes = [
      () => tongue(x, cx - 58 * s, y, 50 * s * k, (150 + 18 * Math.sin(p)) * s * k, p, 1),
      () => tongue(x, cx + 58 * s, y, 50 * s * k, (165 + 18 * Math.sin(p + 2)) * s * k, p, 3),
      () => tongue(x, cx, y, 78 * s * k, (262 + 14 * Math.sin(p * 2)) * s * k, p, 5),
      () => {
        x.beginPath();
        x.ellipse(cx, y - 2 * s, 100 * s * k, 34 * s * k, 0, 0, 7);
      }
    ];
    shapes.forEach(shape2);
    x.fillStyle = c;
    for (const draw of shapes) {
      draw();
      x.fill();
    }
  }
}
var FIRE = [["#741306", "#3C0A02", "outer"], ["#E8260C", "#8A1808", "outer"], ["#F45006", "#953104", ["outer", "middle"]], ["#FF7A00", "#A04A00", "middle"], ["#FFA10F", "#A46308", ["middle", "inner"]], ["#FFC81E", "#A87C10", "inner"], ["#FFDE67", "#A8883C", ["inner", "core"]], ["#FFF3B0", "#A89468", "core"]];
var flat = (day, night, tint) => ({ w: 480, h: 480, frames: 1, scale: 1, solid: true, colors: [[day, night, tint]], draw: (x) => {
  x.fillStyle = day;
  x.fillRect(0, 0, 480, 480);
} });
var cold = flat("#041A3A", "#020C1C", "sky");
var snowflake = { w: 120, h: 120, frames: 12, scale: 2, colors: [["#5E829D", "#2E4460", "snow"], ["#BEE8FF", "#5A7A98", "snow"]], draw: (x, f) => {
  for (const [c, more] of [["#5E829D", 3], ["#BEE8FF", 0]]) {
    x.save();
    flake(x, 120, 120, 104, f * Math.PI / 36, c, 0, more);
    x.restore();
  }
} };
var MELT = 10;
var melting = {
  w: 120,
  h: 160,
  frames: MELT,
  scale: 2,
  colors: [["#24506C", "#122838", "water"], ["#BEE8FF", "#5A7A98", "snow"], ["#A0D8FF", "#4C7090", "snow"], ["#82CCFF", "#406688", ["snow", "water"]], ["#64BCFF", "#345C80", "water"], ["#58B4FF", "#2C5478", "water"]],
  draw: (x, f) => {
    const m = (f + 0.5) / MELT;
    for (const more of [3, 0]) {
      x.save();
      flake(x, 120, 120, 104 * (0.2 + 0.8 * (1 - m * m)), m * 1.5, more ? "#24506C" : `rgb(${190 - 120 * m},${232 - 72 * m},255)`, m, more);
      x.restore();
    }
    for (let i = 0; i < 4; i++) {
      const cx = 70 + i * 34, y = 196 + (i * 37 + f * 43) % 90;
      const drop = () => {
        x.beginPath();
        x.moveTo(cx, y - 19);
        x.lineTo(cx + 8, y - 2);
        x.arc(cx, y, 8.5, -0.2, Math.PI + 0.2);
        x.closePath();
      };
      drop();
      x.strokeStyle = "#24506C";
      x.lineWidth = 3;
      x.lineJoin = "round";
      x.stroke();
      drop();
      x.fillStyle = "#58B4FF";
      x.fill();
    }
  }
};
var flame = { w: 80, h: 100, frames: 10, scale: 1, colors: FIRE, draw: (x, f) => fire(x, 40, 90, 0.33, f / 10 * TURN, 1.5) };
var campfire = { w: 120, h: 142, frames: 12, scale: 2, colors: FIRE, draw: (x, f) => fire(x, 120, 262, 0.9, f / 12 * TURN, 3) };
var blaze = { w: 240, h: 240, frames: 8, scale: 2, solid: true, colors: [["#460600", "#200200", "heat"], ["#7F0D00", "#420600", ["heat", "outer"]], ["#B81400", "#640A00", "outer"], ...FIRE.slice(1), ["#FF5A00", "#983400", ["outer", "middle"]]], draw: (x, f) => {
  const p = f / 8 * TURN;
  x.fillStyle = "#460600";
  x.fillRect(0, 0, 480, 480);
  for (let i = 0; i < 9; i++) {
    x.fillStyle = i % 2 ? "#B81400" : "#E8260C";
    tongue(x, i * 60, 500, 62, 260 + R(i, 6) * 190, p, i * 1.7);
    x.fill();
  }
  for (let i = 0; i < 8; i++) {
    x.fillStyle = i % 2 ? "#FF5A00" : "#FF7A00";
    tongue(x, 30 + i * 60, 500, 44, 150 + R(i, 8) * 150, p, i * 2.3);
    x.fill();
  }
  fire(x, 240, 338, 1.3, p);
} };
var thaw = {
  id: "thaw",
  name: "Snow to Fire",
  about: "A snowflake melts into a campfire as the engine warms up, and the screen burns when it is too hot.",
  source: "coolant_temp",
  font: "Barlow Condensed",
  still: 95,
  gap: 1.2,
  range: [5, 135],
  colors: { day: palette("#000000", "#FFFFFF", "#FF3B30"), night: palette("#000000", "#E0A080", "#FF5A1E") },
  tints: {
    snow: { name: "Snowflake", day: "#BEE8FF", night: "#5A7A98" },
    sky: { name: "Cold background", day: "#041A3A", night: "#020C1C" },
    water: { name: "Water drops", day: "#58B4FF", night: "#2C5478" },
    outer: { name: "Flame, outside", day: "#E8260C", night: "#8A1808" },
    middle: { name: "Flame, middle", day: "#FF7A00", night: "#A04A00" },
    inner: { name: "Flame, inside", day: "#FFC81E", night: "#A87C10" },
    core: { name: "Flame, center", day: "#FFF3B0", night: "#A89468" },
    heat: { name: "Hot background", day: "#460600", night: "#200200" },
    words: { name: "Words", day: "#9CC8E8", night: "#54708A" },
    alarm: { name: "HIGH", day: "#FFFFFF", night: "#FFD0C0" },
    lost: { name: "NO DATA", day: "#FF3B30", night: "#D04418" },
    outline: { name: "Outline", day: "#000000", night: "#000000" }
  },
  // The fire is there just before HIGH, which starts at 230 °F, so READY never shows with it.
  stages: [{ name: "Cold" }, { name: "Melting", from: 41 }, { name: "Small flame", from: 77 }, { name: "Ready", from: 86 }, { name: "Too hot", from: 108.5 }],
  build: ({ stage, start: start2, gap }) => [
    { type: "backdrop", art: cold, show: stage(0) },
    { type: "particles", motion: "fall", count: 16, color: ["#BFE6FF", "#5A7A98", "snow"], show: stage(0) },
    { type: "sprite", art: snowflake, x: 120, y: 70, fps: 6, show: stage(0) },
    { type: "sprite", art: melting, x: 120, y: 70, through: { from: start2(1), to: start2(2) }, show: stage(1) },
    { type: "sprite", art: flame, x: 200, y: 226, fps: 10, show: stage(2) },
    { type: "sprite", art: campfire, x: 120, y: 50, fps: 12, show: stage(3) },
    { type: "sprite", art: blaze, x: 0, y: 0, fps: 10, show: stage(4) },
    { type: "particles", motion: "burst", count: 24, color: ["#FFC81E", "#A87C10", "inner"], show: stage(4) },
    { type: "number", x: 234, y: 392, size: 112, outline: 10, show: stage(0, 4) },
    ...sign(gap, "\xB0", 392, 112, 10, [[306, void 0, 99.5 - gap], [332, 99.5 - gap, void 0]]),
    { type: "label", text: "COLD", x: 240, y: 452, size: 28, color: ["#9CC8E8", "#54708A", "words"], show: stage(0) },
    { type: "label", text: "WARMING UP", x: 240, y: 452, size: 28, color: ["#9CC8E8", "#54708A", "words"], show: stage(1, 2) },
    { type: "label", text: "READY", x: 240, y: 452, size: 28, color: ["#FFC81E", "#A87C10", "inner"], show: stage(3) },
    { type: "warning", at: "high", text: "HIGH", x: 240, y: 64, size: 64, color: ["#FFFFFF", "#FFD0C0", "alarm"], outline: 8, flash: 2 },
    { type: "nodata", text: "COOLANT", x: 240, y: 180, size: 40, color: ["#9CC8E8", "#54708A", "words"] },
    { type: "nodata", text: "NO DATA", x: 240, y: 240, size: 72, color: ["#FF3B30", "#D04418", "lost"] }
  ]
};
var INK = "#2A1014";
function limb(x, px, py, a, b, l1, l2, w, c, ink = false) {
  const kx = px + Math.sin(a) * l1, ky = py + Math.cos(a) * l1, ex = kx + Math.sin(b) * l2, ey = ky + Math.cos(b) * l2;
  x.strokeStyle = ink ? INK : c;
  x.lineWidth = ink ? w + 5 : w;
  x.lineCap = x.lineJoin = "round";
  x.beginPath();
  x.moveTo(px, py);
  x.lineTo(kx, ky);
  x.lineTo(ex, ey);
  x.stroke();
  return [ex, ey];
}
function runner(x, px, py, p, ink) {
  const more = ink ? 5 : 0, tint = (c) => ink ? INK : c;
  const hip = py - 54 - Math.abs(Math.sin(p)) * 6, sx = px + 9, sy = hip - 40;
  const leg = (q, c) => {
    const a = Math.sin(q) * 0.95, [ex, ey] = limb(x, px, hip, a, a - 0.25 - Math.max(0, Math.cos(q)) * 1.3, 27, 28, 11, c, ink);
    x.beginPath();
    x.moveTo(ex, ey);
    x.lineTo(ex + 9, ey);
    x.strokeStyle = tint("#F4F4F0");
    x.stroke();
  };
  limb(x, sx, sy, Math.sin(p), Math.sin(p) + 1.3, 19, 18, 8, "#A8683C", ink);
  leg(p + Math.PI, "#1D2C54");
  x.strokeStyle = tint("#F4F4F0");
  x.lineWidth = 20 + more;
  x.lineCap = "round";
  x.beginPath();
  x.moveTo(px, hip - 6);
  x.lineTo(sx, sy + 4);
  x.stroke();
  leg(p, "#2C4380");
  x.fillStyle = tint("#C98A5A");
  x.beginPath();
  x.arc(sx + 7, sy - 20, 13 + more / 2, 0, 7);
  x.fill();
  x.fillStyle = tint("#3A2010");
  x.beginPath();
  x.arc(sx + 4, sy - 24, 13 + more / 2, 2.6, 6.1);
  x.fill();
  const swing = Math.sin(p + Math.PI) * 0.45, hand = limb(x, sx, sy + 3, swing, swing + 0.2, 20, 18, 8, "#C98A5A", ink);
  x.translate(...hand);
  x.rotate(-swing * 0.6);
  if (ink) {
    x.fillStyle = INK;
    x.beginPath();
    x.roundRect(-19.5, 0.5, 39, 39, 7);
    x.fill();
    x.fillRect(-11.5, -5.5, 23, 10);
    return;
  }
  x.fillStyle = "#8C0E0A";
  x.fillRect(-9, -3, 18, 7);
  x.fillStyle = "#E8241A";
  x.beginPath();
  x.roundRect(-17, 3, 34, 34, 5);
  x.fill();
  x.strokeStyle = "#8C0E0A";
  x.lineWidth = 3;
  x.beginPath();
  x.moveTo(-10, 11);
  x.lineTo(10, 29);
  x.moveTo(10, 11);
  x.lineTo(-10, 29);
  x.stroke();
  x.strokeStyle = "#FFC81E";
  x.lineWidth = 6;
  x.beginPath();
  x.moveTo(14, 4);
  x.lineTo(23, -6);
  x.stroke();
}
function car(x, cx, y) {
  x.fillStyle = "#1E9AA8";
  x.beginPath();
  x.moveTo(cx - 88, y - 14);
  x.lineTo(cx - 88, y - 42);
  x.quadraticCurveTo(cx - 86, y - 50, cx - 56, y - 52);
  x.lineTo(cx - 34, y - 82);
  x.lineTo(cx + 22, y - 82);
  x.lineTo(cx + 48, y - 52);
  x.quadraticCurveTo(cx + 88, y - 48, cx + 88, y - 34);
  x.lineTo(cx + 88, y - 14);
  x.closePath();
  x.fill();
  x.fillStyle = "#0C3A48";
  x.beginPath();
  x.moveTo(cx - 44, y - 53);
  x.lineTo(cx - 28, y - 74);
  x.lineTo(cx - 8, y - 74);
  x.lineTo(cx - 8, y - 53);
  x.moveTo(cx, y - 53);
  x.lineTo(cx, y - 74);
  x.lineTo(cx + 18, y - 74);
  x.lineTo(cx + 34, y - 53);
  x.fill();
  for (const w of [-52, 52]) {
    x.fillStyle = "#101014";
    x.beginPath();
    x.arc(cx + w, y - 14, 18, 0, 7);
    x.fill();
    x.fillStyle = "#C8CCD0";
    x.beginPath();
    x.arc(cx + w, y - 14, 8, 0, 7);
    x.fill();
  }
}
var desert = {
  w: 480,
  h: 480,
  frames: 1,
  scale: 1,
  solid: true,
  colors: [
    ["#4A1C50", "#1A0A1E", "skyTop"],
    ["#8E2C50", "#34101E", "skyTop"],
    ["#D4503C", "#501E16", "horizon"],
    ["#F58A34", "#603412", "horizon"],
    ["#FFD860", "#8A7432", "sun"],
    ["#8A3428", "#34140E", "hills"],
    ["#D98A48", "#4C3018", "sand"],
    ["#2C5A34", "#102214", "cactus"],
    ["#38343C", "#141216", "road"],
    ["#F2E4C0", "#6A6452", "lines"],
    ["#FFC81E", "#806410", "lines"],
    ["#B06A34", "#3E2412", "sand"],
    ["#1E9AA8", "#0E444A", "car"],
    ["#0C3A48", "#04161C", "car"],
    ["#101014", "#060608", "wheels"],
    ["#C8CCD0", "#585A5C", "wheels"]
  ],
  draw: (x) => {
    for (const [c, y] of [["#4A1C50", 0], ["#8E2C50", 90], ["#D4503C", 165], ["#F58A34", 225]]) {
      x.fillStyle = c;
      x.fillRect(0, y, 480, 480);
    }
    x.fillStyle = "#FFD860";
    x.beginPath();
    x.arc(150, 282, 44, 0, 7);
    x.fill();
    x.fillStyle = "#8A3428";
    x.beginPath();
    x.moveTo(0, 290);
    x.lineTo(0, 250);
    x.lineTo(62, 250);
    x.lineTo(84, 290);
    x.moveTo(288, 290);
    x.lineTo(306, 232);
    x.lineTo(380, 232);
    x.lineTo(392, 256);
    x.lineTo(440, 256);
    x.lineTo(456, 290);
    x.fill();
    x.fillStyle = "#D98A48";
    x.fillRect(0, 288, 480, 200);
    x.strokeStyle = "#2C5A34";
    x.lineCap = x.lineJoin = "round";
    x.lineWidth = 13;
    x.beginPath();
    x.moveTo(236, 318);
    x.lineTo(236, 250);
    x.moveTo(236, 292);
    x.lineTo(214, 292);
    x.lineTo(214, 270);
    x.moveTo(236, 282);
    x.lineTo(257, 282);
    x.lineTo(257, 262);
    x.stroke();
    x.fillStyle = "#38343C";
    x.fillRect(0, 352, 480, 76);
    x.fillStyle = "#F2E4C0";
    x.fillRect(0, 354, 480, 4);
    x.fillStyle = "#FFC81E";
    for (let i = 0; i < 7; i++) x.fillRect(8 + i * 76, 404, 44, 6);
    x.fillStyle = "#B06A34";
    x.fillRect(0, 428, 480, 60);
    car(x, 352, 368);
  }
};
var running = {
  w: 110,
  h: 144,
  frames: 8,
  scale: 1,
  colors: [[INK, "#0A0406", "hair"], ["#A8683C", "#523420", "skin"], ["#C98A5A", "#6A4A34", "skin"], ["#F4F4F0", "#74746E", "shirt"], ["#1D2C54", "#0C1226", "pants"], ["#2C4380", "#141E3A", "pants"], ["#3A2010", "#1A0E06", "hair"], ["#8C0E0A", "#420604", "can"], ["#E8241A", "#6E100C", "can"], ["#FFC81E", "#806410", "can"], ["#F0CC98", "#64503A", "sand"], ["#BDEBFF", "#50707C", "sweat"]],
  draw: (x, f) => {
    x.fillStyle = "#F0CC98";
    for (let i = 0; i < 3; i++) {
      const d = (f / 8 + i / 3) % 1;
      x.beginPath();
      x.arc(36 - d * 26, 138 - d * 12, 3 + d * 5, 0, 7);
      x.fill();
    }
    x.fillStyle = "#BDEBFF";
    for (let i = 0; i < 2; i++) {
      const d = (f / 8 + i / 2) % 1;
      x.beginPath();
      x.arc(46 - d * 24, 18 - d * 8 + d * d * 26, 3, 0, 7);
      x.fill();
    }
    for (const ink of [true, false]) {
      x.save();
      runner(x, 50, 140, f * Math.PI / 4, ink);
      x.restore();
    }
  }
};
var blinkers = { w: 190, h: 28, frames: 2, scale: 1, colors: [["#E08820", "#7A480E", "lights"], ["#FFE070", "#A08C44", "lights"], ["#7A3A08", "#341804", "lights"]], draw: (x, f) => {
  for (const w of [0, 164]) {
    if (!f) {
      x.fillStyle = "#E08820";
      x.beginPath();
      x.arc(w + 13, 14, 12, 0, 7);
      x.fill();
    }
    x.fillStyle = f ? "#7A3A08" : "#FFE070";
    x.fillRect(w + 10, 8, 7, 12);
  }
} };
var tank = {
  id: "tank",
  name: "Fuel Tank",
  about: "The screen is the tank. Nearly empty, someone has a long walk ahead.",
  source: "fuel_level",
  font: "Barlow Condensed",
  still: 62,
  gap: 0.5,
  range: [0, 100],
  colors: { day: palette("#0A0A0C", "#FFFFFF", "#FF3B30"), night: palette("#0A0A0C", "#E0A080", "#FF5A1E") },
  tints: {
    liquid: { name: "Fuel", day: "#F09A10", night: "#8A5004" },
    low: { name: "Fuel when low", day: "#D42A1C", night: "#8A1008" },
    alarm: { name: "LOW and EMPTY", day: "#FFFFFF", night: "#FFD0C0" },
    lost: { name: "NO DATA", day: "#FF3B30", night: "#D04418" },
    outline: { name: "Outline", day: "#000000", night: "#000000" },
    skyTop: { name: "Sky, top", day: "#4A1C50", night: "#1A0A1E" },
    horizon: { name: "Sky, horizon", day: "#F58A34", night: "#603412" },
    sun: { name: "Sun", day: "#FFD860", night: "#8A7432" },
    hills: { name: "Hills", day: "#8A3428", night: "#34140E" },
    sand: { name: "Sand", day: "#D98A48", night: "#4C3018" },
    cactus: { name: "Cactus", day: "#2C5A34", night: "#102214" },
    road: { name: "Road", day: "#38343C", night: "#141216" },
    lines: { name: "Road lines", day: "#FFC81E", night: "#806410" },
    car: { name: "Car", day: "#1E9AA8", night: "#0E444A" },
    wheels: { name: "Wheels", day: "#101014", night: "#060608" },
    lights: { name: "Hazard lights", day: "#E08820", night: "#7A480E" },
    skin: { name: "Skin", day: "#C98A5A", night: "#6A4A34" },
    hair: { name: "Hair", day: "#3A2010", night: "#1A0E06" },
    shirt: { name: "Shirt", day: "#F4F4F0", night: "#74746E" },
    pants: { name: "Pants", day: "#2C4380", night: "#141E3A" },
    can: { name: "Gas can", day: "#E8241A", night: "#6E100C" },
    sweat: { name: "Sweat", day: "#BDEBFF", night: "#50707C" }
  },
  // 10.5, so that the desert is there whenever the number says 10.
  stages: [{ name: "Out of gas" }, { name: "Tank", from: 10.5 }],
  build: ({ stage, start: start2, gap }) => [
    { type: "backdrop", art: desert, show: stage(0) },
    { type: "fill", top: 10, bottom: 470, wave: 9, bubbles: 14, color: ["#F09A10", "#8A5004", "liquid"], warn: ["#D42A1C", "#8A1008", "low"], show: stage(1) },
    { type: "sprite", art: blinkers, x: 254, y: 319, fps: 2, show: stage(0) },
    { type: "sprite", art: running, x: -10, y: 256, fps: 12, travel: { x: 154, y: 256, seconds: 8 }, show: stage(0) },
    { type: "number", x: 212, y: 240, size: 170, outline: 10, show: stage(1) },
    ...sign(gap, "%", 240, 88, 8, [[282, start2(1), 9.5 - gap], [324, Math.max(start2(1), 9.5 - gap), 99.5 - gap], [366, 99.5 - gap, void 0]]),
    { type: "number", x: 222, y: 100, size: 118, outline: 9, show: stage(0) },
    ...sign(gap, "%", 100, 72, 7, [[276, void 0, Math.min(9.5 - gap, start2(1))], [303, 9.5 - gap, start2(1)]]),
    { type: "label", text: "FUEL", x: 240, y: 128, size: 40, color: "number", outline: 6, show: stage(1) },
    { type: "warning", at: "low", text: "LOW", x: 240, y: 356, size: 56, color: ["#FFFFFF", "#FFD0C0", "alarm"], outline: 7, flash: 2, show: stage(1) },
    { type: "label", text: "LOW", x: 240, y: 184, size: 44, color: ["#FFFFFF", "#FFD0C0", "alarm"], outline: 6, flash: 2, show: { from: 0.5, to: start2(1), gap } },
    { type: "label", text: "EMPTY", x: 240, y: 184, size: 44, color: ["#FFFFFF", "#FFD0C0", "alarm"], outline: 6, flash: 2, show: { to: 0.5, gap } },
    { type: "nodata", text: "FUEL", x: 240, y: 180, size: 40, color: ["#F0B050", "#8A5A1C", "liquid"] },
    { type: "nodata", text: "NO DATA", x: 240, y: 240, size: 72, color: ["#FF3B30", "#D04418", "lost"] }
  ]
};
var ANIMATIONS = [thaw, tank, ...UMBRELLAS];
var getAnimation = (id) => ANIMATIONS.find((a) => a.id === id);

// ../../app/src/gauge/color.ts
function toScreenColors(px) {
  for (let i = 0; i < px.length; i += 4) {
    px[i] = px[i] & 248 | px[i] >> 5;
    px[i + 1] = px[i + 1] & 252 | px[i + 1] >> 6;
    px[i + 2] = px[i + 2] & 248 | px[i + 2] >> 5;
  }
}
var hexToRgb = (hex) => {
  const n = parseInt(hex.slice(1), 16);
  return [n >> 16, n >> 8 & 255, n & 255];
};
function luminance([r, g, b]) {
  const f = (v) => (v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}
var contrast = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
var rgbToHex = (rgb) => "#" + rgb.map((v) => Math.min(255, Math.max(0, Math.round(v))).toString(16).padStart(2, "0")).join("").toUpperCase();
function toLab(hex) {
  const [r, g, b] = hexToRgb(hex).map((v) => (v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  const [l, m, s] = [0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b, 0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b, 0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b].map(Math.cbrt);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7821217994 * m - 0.808675766 * s];
}
function fromLab([L, a, b]) {
  const [l, m, s] = [L + 0.3963377774 * a + 0.2158037573 * b, L - 0.1055613458 * a - 0.0638541728 * b, L - 0.0894841775 * a - 1.291485548 * b].map((v) => v ** 3);
  return rgbToHex([4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s].map((v) => 255 * (v <= 31308e-7 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055)));
}
function shadeOf(shade, was, now) {
  if (was.toUpperCase() === now.toUpperCase()) return shade.toUpperCase();
  if (shade.toUpperCase() === was.toUpperCase()) return now.toUpperCase();
  const [S, W2, N] = [shade, was, now].map(toLab);
  const L = S[0] <= W2[0] ? N[0] * (S[0] / Math.max(W2[0], 0.01)) : 1 - (1 - N[0]) * ((1 - S[0]) / Math.max(1 - W2[0], 0.01));
  const strength = Math.hypot(W2[1], W2[2]);
  if (strength < 0.03) return fromLab([L, N[1], N[2]]);
  const [c, s] = [(W2[1] * N[1] + W2[2] * N[2]) / strength ** 2, (W2[1] * N[2] - W2[2] * N[1]) / strength ** 2];
  return fromLab([L, S[1] * c - S[2] * s, S[1] * s + S[2] * c]);
}
var between = (a, b) => {
  const [x, y] = [toLab(a), toLab(b)];
  return fromLab([(x[0] + y[0]) / 2, (x[1] + y[1]) / 2, (x[2] + y[2]) / 2]);
};
function readable(ink, on) {
  const back = luminance(hexToRgb(on));
  if (contrast(luminance(hexToRgb(ink)), back) >= 4.5) return ink.toUpperCase();
  return contrast(luminance(hexToRgb("#101014")), back) > contrast(1, back) ? "#101014" : "#FFFFFF";
}

// ../../app/src/gauge/needles.ts
var LENGTH = 170;
var INK2 = "#0A0E16";
var path = (x, fill2, edge2, width) => {
  x.lineJoin = "round";
  x.lineWidth = width;
  x.strokeStyle = edge2;
  x.stroke();
  x.fillStyle = fill2;
  x.fill();
};
var SHAPES = [
  { id: "umbrella", name: "Umbrella", box: [66, 176, 68], colors: [["#E23A2C"], [INK2], ["#D9DEE4"], ["#C07A34"]], draw: (x) => {
    x.scale(0.62, 0.62);
    x.lineCap = "round";
    for (const [c, w] of [[INK2, 17], ["#D9DEE4", 9]]) {
      x.strokeStyle = c;
      x.lineWidth = w;
      x.beginPath();
      x.moveTo(0, -150);
      x.lineTo(0, 60);
      x.stroke();
    }
    for (const [c, w] of [[INK2, 23], ["#C07A34", 15]]) {
      x.strokeStyle = c;
      x.lineWidth = w;
      x.beginPath();
      x.moveTo(0, 52);
      x.lineTo(0, 81);
      x.arc(15, 81, 15, Math.PI, 0, true);
      x.lineTo(30, 74);
      x.stroke();
    }
    x.translate(0, -10);
    x.beginPath();
    x.moveTo(0, -262);
    x.bezierCurveTo(60, -258, 92, -210, 96, -160);
    for (const q of [64, 32, 0, -32, -64, -96]) x.quadraticCurveTo(q + 16, -178, q, -160);
    x.bezierCurveTo(-92, -210, -60, -258, 0, -262);
    path(x, "#E23A2C", INK2, 9);
  } },
  { id: "bottle", name: "Bottle", box: [31, 178, 42], colors: [["#2F9E62"], ["#D8FFE8", true], ["#F2E6C8"], ["#FFC81E"]], draw: (x) => {
    x.beginPath();
    x.moveTo(-9, -164);
    x.lineTo(9, -164);
    x.lineTo(10, -122);
    x.bezierCurveTo(12, -96, 25, -90, 25, -66);
    x.lineTo(25, 28);
    x.quadraticCurveTo(25, 38, 14, 38);
    x.lineTo(-14, 38);
    x.quadraticCurveTo(-25, 38, -25, 28);
    x.lineTo(-25, -66);
    x.bezierCurveTo(-25, -90, -12, -96, -10, -122);
    x.closePath();
    path(x, "#2F9E62", "#D8FFE8", 7);
    x.fillStyle = "#F2E6C8";
    x.beginPath();
    x.moveTo(0, -58);
    x.lineTo(17, -30);
    x.lineTo(0, -2);
    x.lineTo(-17, -30);
    x.closePath();
    x.fill();
    x.fillStyle = "#FFC81E";
    x.fillRect(-12, -175, 24, 13);
  } },
  { id: "wrench", name: "Wrench", box: [32, 174, 68], colors: [["#C8D0D8"], [INK2]], draw: (x) => {
    x.beginPath();
    x.moveTo(-9, 28);
    x.lineTo(-9, -112);
    x.bezierCurveTo(-30, -122, -32, -150, -14, -168);
    x.lineTo(-14, -140);
    x.lineTo(0, -130);
    x.lineTo(14, -140);
    x.lineTo(14, -168);
    x.bezierCurveTo(32, -150, 30, -122, 9, -112);
    x.lineTo(9, 28);
    x.arc(0, 44, 18, -1, Math.PI + 1);
    x.closePath();
    path(x, "#C8D0D8", INK2, 6);
    x.fillStyle = INK2;
    x.beginPath();
    x.arc(0, 44, 9, 0, 7);
    x.fill();
  } },
  { id: "bolt", name: "Lightning", box: [32, 178, 50], colors: [["#FFD21E"], [INK2]], draw: (x) => {
    x.beginPath();
    x.moveTo(6, -170);
    x.lineTo(-24, -60);
    x.lineTo(-2, -64);
    x.lineTo(-14, 44);
    x.lineTo(26, -90);
    x.lineTo(4, -86);
    x.closePath();
    path(x, "#FFD21E", INK2, 7);
  } },
  { id: "sword", name: "Sword", box: [34, 178, 64], colors: [["#D4DCE4"], [INK2], ["#C89A30"], ["#6A3A20"]], draw: (x) => {
    x.beginPath();
    x.moveTo(-6, 10);
    x.lineTo(6, 10);
    x.lineTo(6, 44);
    x.lineTo(-6, 44);
    x.closePath();
    path(x, "#6A3A20", INK2, 6);
    x.beginPath();
    x.arc(0, 50, 9, 0, 7);
    path(x, "#C89A30", INK2, 6);
    x.beginPath();
    x.moveTo(0, -170);
    x.lineTo(10, -144);
    x.lineTo(10, 4);
    x.lineTo(-10, 4);
    x.lineTo(-10, -144);
    x.closePath();
    path(x, "#D4DCE4", INK2, 6);
    x.beginPath();
    x.moveTo(-28, 0);
    x.lineTo(28, 0);
    x.lineTo(28, 11);
    x.lineTo(-28, 11);
    x.closePath();
    path(x, "#C89A30", INK2, 6);
    x.fillStyle = INK2;
    x.fillRect(-1.5, -130, 3, 112);
  } },
  { id: "pencil", name: "Pencil", box: [18, 178, 62], colors: [["#FFB81E"], [INK2], ["#F2D6A8"], ["#F08A9C"], ["#C8D0D8"], ["#7A8490"]], draw: (x) => {
    x.beginPath();
    x.moveTo(-13, 34);
    x.lineTo(13, 34);
    x.lineTo(13, 48);
    x.quadraticCurveTo(13, 56, 5, 56);
    x.lineTo(-5, 56);
    x.quadraticCurveTo(-13, 56, -13, 48);
    x.closePath();
    path(x, "#F08A9C", INK2, 6);
    x.beginPath();
    x.moveTo(0, -170);
    x.lineTo(13, -122);
    x.lineTo(-13, -122);
    x.closePath();
    path(x, "#F2D6A8", INK2, 6);
    x.beginPath();
    x.moveTo(0, -172);
    x.lineTo(6, -148);
    x.lineTo(-6, -148);
    x.closePath();
    x.fillStyle = "#7A8490";
    x.fill();
    x.beginPath();
    x.moveTo(-13, -122);
    x.lineTo(13, -122);
    x.lineTo(13, 24);
    x.lineTo(-13, 24);
    x.closePath();
    path(x, "#FFB81E", INK2, 6);
    x.fillStyle = INK2;
    for (const at of [-5, 4]) x.fillRect(at - 1, -119, 2, 140);
    x.beginPath();
    x.moveTo(-13, 24);
    x.lineTo(13, 24);
    x.lineTo(13, 35);
    x.lineTo(-13, 35);
    x.closePath();
    path(x, "#C8D0D8", INK2, 6);
  } },
  { id: "rocket", name: "Rocket", box: [38, 178, 70], colors: [["#E8ECF0"], [INK2], ["#E23A2C"], ["#38A8E8"], ["#FFB81E"]], draw: (x) => {
    x.beginPath();
    x.moveTo(-11, 14);
    x.quadraticCurveTo(-16, 38, 0, 64);
    x.quadraticCurveTo(16, 38, 11, 14);
    x.closePath();
    path(x, "#FFB81E", INK2, 6);
    for (const d of [-1, 1]) {
      x.beginPath();
      x.moveTo(d * 16, -44);
      x.quadraticCurveTo(d * 34, -20, d * 32, 22);
      x.lineTo(d * 12, 8);
      x.closePath();
      path(x, "#E23A2C", INK2, 6);
    }
    x.beginPath();
    x.moveTo(0, -170);
    x.bezierCurveTo(26, -128, 24, -40, 14, 14);
    x.lineTo(-14, 14);
    x.bezierCurveTo(-24, -40, -26, -128, 0, -170);
    x.closePath();
    path(x, "#E8ECF0", INK2, 6);
    x.beginPath();
    x.arc(0, -84, 10, 0, 7);
    path(x, "#38A8E8", INK2, 6);
  } }
];
var NEEDLES = [{ id: "plain", name: "Plain" }, ...SHAPES];
var SHAPED = 0.7;
var drawn = /* @__PURE__ */ new Map();
function needleArt(id, length) {
  const key = `${id} ${length}`;
  const old = drawn.get(key);
  if (old) return old;
  const s = SHAPES.find((n) => n.id === id);
  const k = length / LENGTH;
  const [side2, up, down] = s.box.map((v) => Math.ceil(v * k) + 1);
  const art = {
    w: side2 * 2,
    h: up + down,
    frames: 1,
    scale: 1,
    colors: s.colors.map(([c]) => [c, c]),
    draw: (x) => {
      x.translate(side2, up);
      x.scale(k, k);
      s.draw(x);
    }
  };
  if (drawn.size > 60) drawn.clear();
  const out = { art, pivot: { x: side2, y: up } };
  drawn.set(key, out);
  return out;
}
function paintNeedle(id, art, [day, night]) {
  const { colors } = SHAPES.find((n) => n.id === id);
  const main = colors[0][0];
  return { ...art, base: art.base ?? art, colors: colors.map(([c, follows], i) => {
    const dim = shadeOf(c, "#FFFFFF", "#A09080");
    return i === 0 ? [day, night] : follows ? [shadeOf(c, main, day), shadeOf(c, main, night)] : [c, c === INK2 ? c : dim];
  }) };
}

// ../../app/src/gauge/animation.ts
var hold = (held, v, gap) => v === null || held === null ? v : Math.min(Math.max(held, v - gap), v);
var isThere = (s, held) => !s || held !== null && held >= (s.from ?? -Infinity) && held < (s.to ?? Infinity);
var stageShow = (starts, gap, first, last = first) => ({
  ...first > 0 ? { from: starts[first - 1] } : {},
  ...last < starts.length ? { to: starts[last] } : {},
  gap
});
function scatter(i, k) {
  let h = (Math.imul(i, 73856093) ^ Math.imul(k, 19349663) + 83492791) >>> 0;
  h = Math.imul(h ^ h >>> 13, 1274126177) >>> 0;
  return ((h ^ h >>> 16) & 65535) / 65536;
}
var turn = (t) => t - Math.floor(t);
var round = Math.trunc;
function dotsAt(motion, count, time, cx, cy, { surface = 0, wave = 0, reach: reach2 = 300 } = {}) {
  return Array.from({ length: count }, (_, i) => {
    const [a, b, c, size] = [1, 2, 3, 4].map((k) => scatter(i, k));
    const sway = Math.sin(turn(time * (motion === "rise" ? 0.32 : 0.16) + b) * Math.PI * 2);
    if (motion === "fall") return { x: round(c * 480 + sway * 10), y: round(turn(a + time * (18 + b * 26) / 520) * 520 - 20), r: round(2 + size * 3), alpha: 18 / 32 };
    if (motion === "burst") {
      const p2 = turn(time * (0.5 + a * 0.7) + b), angle = c * Math.PI * 2;
      return { x: round(cx + Math.cos(angle) * p2 * reach2), y: round(cy + Math.sin(angle) * p2 * reach2), r: round(3 + size * 5), alpha: round((1 - p2) * 32) / 32 };
    }
    if (motion === "rain") {
      const p2 = turn(a + time * (1.5 + size * 0.5));
      return { x: round(c * 540 - 10 - p2 * 45), y: round(p2 * 540 - 40), r: round(18 + size * 14), alpha: round(13 + size * 14) / 32 };
    }
    if (motion === "ripple") {
      const turns = time * 1.2 + a, k = i + 50 * (Math.floor(turns) & 1023), p2 = turn(turns);
      const angle = scatter(k, 5) * Math.PI * 2, far = Math.sqrt(scatter(k, 6)) * 225;
      return { x: round(cx + Math.cos(angle) * far), y: round(cy + Math.sin(angle) * far), r: round(3 + p2 * 19), alpha: round((1 - p2) * 30) / 32 };
    }
    const p = turn(time * (0.08 + a * 0.12) + b), y = 480 - p * (480 - surface - 16);
    return { x: round(60 + c * 360 + sway * 6), y: round(y), r: round(3 + size * 5), alpha: y > surface + 18 + wave ? 22 / 32 : 0 };
  });
}
function surfacesAt(level, wave, time) {
  const front = new Float32Array(480), rear = new Float32Array(480);
  for (let x = 0; x < 480; x++) {
    const shared = level + Math.sin(-time * 1.3 + x * 0.035) * wave * 0.45;
    front[x] = shared + Math.sin(time * 2.1 + 1 + x * 0.018) * wave;
    rear[x] = shared + (Math.sin(-time * 1.6 + x * 0.018) - 1) * wave;
  }
  return { front, rear };
}
var flashOn = (flash, time) => !flash || turn(time * flash) < 0.75;
function frameAt(p, v, time) {
  if (p.through) return Math.min(p.art.frames - 1, Math.max(0, Math.floor((v - p.through.from) / (p.through.to - p.through.from) * p.art.frames)));
  return Math.floor(time * (p.fps ?? 0)) % p.art.frames;
}

// ../../app/node_modules/fflate/esm/browser.js
var u8 = Uint8Array;
var u16 = Uint16Array;
var i32 = Int32Array;
var fleb = new u8([
  0,
  0,
  0,
  0,
  0,
  0,
  0,
  0,
  1,
  1,
  1,
  1,
  2,
  2,
  2,
  2,
  3,
  3,
  3,
  3,
  4,
  4,
  4,
  4,
  5,
  5,
  5,
  5,
  0,
  /* unused */
  0,
  0,
  /* impossible */
  0
]);
var fdeb = new u8([
  0,
  0,
  0,
  0,
  1,
  1,
  2,
  2,
  3,
  3,
  4,
  4,
  5,
  5,
  6,
  6,
  7,
  7,
  8,
  8,
  9,
  9,
  10,
  10,
  11,
  11,
  12,
  12,
  13,
  13,
  /* unused */
  0,
  0
]);
var clim = new u8([16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15]);
var freb = function(eb, start2) {
  var b = new u16(31);
  for (var i = 0; i < 31; ++i) {
    b[i] = start2 += 1 << eb[i - 1];
  }
  var r = new i32(b[30]);
  for (var i = 1; i < 30; ++i) {
    for (var j = b[i]; j < b[i + 1]; ++j) {
      r[j] = j - b[i] << 5 | i;
    }
  }
  return { b, r };
};
var _a = freb(fleb, 2);
var fl = _a.b;
var revfl = _a.r;
fl[28] = 258, revfl[258] = 28;
var _b = freb(fdeb, 0);
var fd = _b.b;
var revfd = _b.r;
var rev = new u16(32768);
for (i = 0; i < 32768; ++i) {
  x = (i & 43690) >> 1 | (i & 21845) << 1;
  x = (x & 52428) >> 2 | (x & 13107) << 2;
  x = (x & 61680) >> 4 | (x & 3855) << 4;
  rev[i] = ((x & 65280) >> 8 | (x & 255) << 8) >> 1;
}
var x;
var i;
var hMap = (function(cd, mb, r) {
  var s = cd.length;
  var i = 0;
  var l = new u16(mb);
  for (; i < s; ++i) {
    if (cd[i])
      ++l[cd[i] - 1];
  }
  var le = new u16(mb);
  for (i = 1; i < mb; ++i) {
    le[i] = le[i - 1] + l[i - 1] << 1;
  }
  var co;
  if (r) {
    co = new u16(1 << mb);
    var rvb = 15 - mb;
    for (i = 0; i < s; ++i) {
      if (cd[i]) {
        var sv = i << 4 | cd[i];
        var r_1 = mb - cd[i];
        var v = le[cd[i] - 1]++ << r_1;
        for (var m = v | (1 << r_1) - 1; v <= m; ++v) {
          co[rev[v] >> rvb] = sv;
        }
      }
    }
  } else {
    co = new u16(s);
    for (i = 0; i < s; ++i) {
      if (cd[i]) {
        co[i] = rev[le[cd[i] - 1]++] >> 15 - cd[i];
      }
    }
  }
  return co;
});
var flt = new u8(288);
for (i = 0; i < 144; ++i)
  flt[i] = 8;
var i;
for (i = 144; i < 256; ++i)
  flt[i] = 9;
var i;
for (i = 256; i < 280; ++i)
  flt[i] = 7;
var i;
for (i = 280; i < 288; ++i)
  flt[i] = 8;
var i;
var fdt = new u8(32);
for (i = 0; i < 32; ++i)
  fdt[i] = 5;
var i;
var flrm = /* @__PURE__ */ hMap(flt, 9, 1);
var fdrm = /* @__PURE__ */ hMap(fdt, 5, 1);
var max = function(a) {
  var m = a[0];
  for (var i = 1; i < a.length; ++i) {
    if (a[i] > m)
      m = a[i];
  }
  return m;
};
var bits = function(d, p, m) {
  var o = p / 8 | 0;
  return (d[o] | d[o + 1] << 8) >> (p & 7) & m;
};
var bits16 = function(d, p) {
  var o = p / 8 | 0;
  return (d[o] | d[o + 1] << 8 | d[o + 2] << 16) >> (p & 7);
};
var shft = function(p) {
  return (p + 7) / 8 | 0;
};
var slc = function(v, s, e) {
  if (s == null || s < 0)
    s = 0;
  if (e == null || e > v.length)
    e = v.length;
  return new u8(v.subarray(s, e));
};
var ec = [
  "unexpected EOF",
  "invalid block type",
  "invalid length/literal",
  "invalid distance",
  "stream finished",
  "no stream handler",
  ,
  // determined by compression function
  "no callback",
  "invalid UTF-8 data",
  "invalid extra field",
  "date not in range 1980-2099",
  "filename too long",
  "stream finishing",
  "invalid zip data",
  // determined by unknown compression method
  "comment too long"
];
var err = function(ind, msg, nt) {
  var e = new Error(msg || ec[ind]);
  e.code = ind;
  if (Error.captureStackTrace)
    Error.captureStackTrace(e, err);
  if (!nt)
    throw e;
  return e;
};
var inflt = function(dat, st, buf, dict) {
  var sl = dat.length, dl = dict ? dict.length : 0, tbts = sl * 8;
  var noBuf = !buf, fst = st.i;
  var resize = noBuf || fst != 2;
  var final = st.f || 0, pos = st.p || 0, bt = st.b || 0, lm = st.l, dm = st.d, lbt = st.m, dbt = st.n;
  if (!sl || final && !lm)
    return noBuf ? new u8(0) : buf.subarray(0, st.b || 0);
  if (noBuf)
    buf = new u8(sl * 3);
  var cbuf = function(l2) {
    var bl = buf.length;
    if (l2 > bl) {
      var nbuf = new u8(Math.max(bl * 2, l2));
      nbuf.set(buf);
      buf = nbuf;
    }
  };
  do {
    if (!lm) {
      final = bits(dat, pos, 1);
      var type = bits(dat, pos + 1, 3);
      pos += 3;
      if (!type) {
        var s = shft(pos) + 4, l = dat[s - 4] | dat[s - 3] << 8, t = s + l;
        if (t > sl) {
          if (fst)
            err(0);
          break;
        }
        if (resize)
          cbuf(bt + l);
        buf.set(dat.subarray(s, Math.min(t, s + buf.length - bt)), bt);
        st.b = bt += l, st.p = pos = t * 8, st.f = final;
        continue;
      } else if (type == 1)
        lm = flrm, dm = fdrm, lbt = 9, dbt = 5;
      else if (type == 2) {
        var hLit = bits(dat, pos, 31) + 257, hcLen = bits(dat, pos + 10, 15) + 4;
        var tl = hLit + bits(dat, pos + 5, 31) + 1;
        pos += 14;
        var ldt = new u8(tl);
        var clt = new u8(19);
        for (var i = 0; i < hcLen; ++i) {
          clt[clim[i]] = bits(dat, pos + i * 3, 7);
        }
        pos += hcLen * 3;
        var clb = max(clt), clbmsk = (1 << clb) - 1;
        var clm = hMap(clt, clb, 1);
        for (var i = 0; i < tl; ) {
          var r = clm[bits(dat, pos, clbmsk)];
          pos += r & 15;
          var s = r >> 4;
          if (s < 16) {
            ldt[i++] = s;
          } else {
            var c = 0, n = 0;
            if (s == 16)
              n = 3 + bits(dat, pos, 3), pos += 2, c = ldt[i - 1];
            else if (s == 17)
              n = 3 + bits(dat, pos, 7), pos += 3;
            else if (s == 18)
              n = 11 + bits(dat, pos, 127), pos += 7;
            while (n--)
              ldt[i++] = c;
          }
        }
        var lt = ldt.subarray(0, hLit), dt = ldt.subarray(hLit);
        lbt = max(lt);
        dbt = max(dt);
        lm = hMap(lt, lbt, 1);
        dm = hMap(dt, dbt, 1);
      } else
        err(1);
      if (pos > tbts) {
        if (fst)
          err(0);
        break;
      }
    }
    if (resize)
      cbuf(bt + 131072);
    var lms = (1 << lbt) - 1, dms = (1 << dbt) - 1;
    var lpos = pos;
    for (; ; lpos = pos) {
      var c = lm[bits16(dat, pos) & lms], sym = c >> 4;
      pos += c & 15;
      if (pos > tbts) {
        if (fst)
          err(0);
        break;
      }
      if (!c)
        err(2);
      if (sym < 256)
        buf[bt++] = sym;
      else if (sym == 256) {
        lpos = pos, lm = null;
        break;
      } else {
        var add = sym - 254;
        if (sym > 264) {
          var i = sym - 257, b = fleb[i];
          add = bits(dat, pos, (1 << b) - 1) + fl[i];
          pos += b;
        }
        var d = dm[bits16(dat, pos) & dms], dsym = d >> 4;
        if (!d)
          err(3);
        pos += d & 15;
        var dt = fd[dsym];
        if (dsym > 3) {
          var b = fdeb[dsym];
          dt += bits16(dat, pos) & (1 << b) - 1, pos += b;
        }
        if (pos > tbts) {
          if (fst)
            err(0);
          break;
        }
        if (resize)
          cbuf(bt + 131072);
        var end = bt + add;
        if (bt < dt) {
          var shift = dl - dt, dend = Math.min(dt, end);
          if (shift + bt < 0)
            err(3);
          for (; bt < dend; ++bt)
            buf[bt] = dict[shift + bt];
        }
        for (; bt < end; ++bt)
          buf[bt] = buf[bt - dt];
      }
    }
    st.l = lm, st.p = lpos, st.b = bt, st.f = final;
    if (lm)
      final = 1, st.m = lbt, st.d = dm, st.n = dbt;
  } while (!final && (resize || bt < buf.length));
  return bt != buf.length && noBuf ? slc(buf, 0, bt) : buf.subarray(0, bt);
};
var et = /* @__PURE__ */ new u8(0);
function inflateSync(data, opts) {
  return inflt(data, { i: 2 }, opts && opts.out, opts && opts.dictionary);
}
var td = typeof TextDecoder != "undefined" && /* @__PURE__ */ new TextDecoder();
var tds = 0;
try {
  td.decode(et, { stream: true });
  tds = 1;
} catch (e) {
}

// ../../app/src/gauge/sources.ts
var psi = (min, max2, step2, decimals = 0) => ({ id: "psi", label: "PSI", scale: 0.145038, offset: 0, decimals, min, max: max2, step: step2 });
var bar = (min, max2, step2) => ({ id: "bar", label: "BAR", scale: 0.01, offset: 0, decimals: 2, min, max: max2, step: step2 });
var kpa = (min, max2, step2) => ({ id: "kpa", label: "kPa", scale: 1, offset: 0, decimals: 0, min, max: max2, step: step2 });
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
  },
  {
    id: "oil_temp",
    name: "Oil temperature",
    label: "OIL TEMP",
    warnHigh: 260,
    warnLow: null,
    units: [
      { id: "f", label: "\xB0F", scale: 1.8, offset: 32, decimals: 0, min: 100, max: 300, step: 20 },
      { id: "c", label: "\xB0C", scale: 1, offset: 0, decimals: 0, min: 40, max: 160, step: 20 }
    ]
  },
  {
    id: "intake_temp",
    name: "Intake temperature",
    label: "INTAKE",
    warnHigh: 160,
    warnLow: null,
    units: [
      { id: "f", label: "\xB0F", scale: 1.8, offset: 32, decimals: 0, min: 0, max: 200, step: 20 },
      { id: "c", label: "\xB0C", scale: 1, offset: 0, decimals: 0, min: -20, max: 100, step: 20 }
    ]
  },
  {
    id: "fuel_level",
    name: "Fuel level",
    label: "FUEL LEVEL",
    warnHigh: null,
    warnLow: 20,
    units: [{ id: "percent", label: "%", scale: 1, offset: 0, decimals: 0, min: 0, max: 100, step: 20 }]
  }
];
var getSource = (id) => SOURCES.find((s) => s.id === id);
var isCustom = (id) => id.startsWith("x_");
var CUSTOM_UNIT = "own";
var sourceOf = ({ source, custom: c }) => !isCustom(source) ? getSource(source) : {
  id: source,
  name: c.name,
  label: c.name.toUpperCase().slice(0, 12).trim(),
  warnHigh: c.warnHigh,
  warnLow: c.warnLow,
  // The gauge gets these values as they are, so there is nothing to convert.
  units: [{ id: CUSTOM_UNIT, label: c.unit, scale: 1, offset: 0, decimals: c.decimals, min: c.min, max: c.max, step: niceStep(c.min, c.max) }]
};
function niceStep(min, max2) {
  const rough = (max2 - min) / 10;
  const unit2 = 10 ** Math.floor(Math.log10(rough));
  return Number(([1, 2, 5, 10].find((k) => k * unit2 >= rough * 0.999) * unit2).toPrecision(6));
}
var getUnit = (source, id) => source.units.find((u) => u.id === id) ?? source.units[0];
var roundTo = (v, decimals) => Number(v.toFixed(decimals));
var convert = (v, from, to) => roundTo((v - from.offset) / from.scale * to.scale + to.offset, to.decimals);

// ../../app/src/gauge/clips.ts
var rowOf = (w) => Math.ceil(w / 2);
function unpack({ w, h, frames, data }) {
  const frame2 = rowOf(w) * h, out = new Uint8Array(frame2 * frames);
  try {
    const packed = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
    out.set(inflateSync(packed, { out: new Uint8Array(out.length) }).subarray(0, out.length));
  } catch {
    return out;
  }
  for (let i = frame2; i < out.length; i++) out[i] ^= out[i - frame2];
  return out;
}
var arts = /* @__PURE__ */ new Map();
function clipArt(c) {
  const old = arts.get(c.data);
  if (old && old.w === c.w && old.scale === c.scale && old.colors.length === c.colors.length) return old;
  const art = {
    w: c.w,
    h: c.h,
    frames: c.frames,
    scale: c.scale,
    solid: c.solid,
    // Night lets less light through, as for other pictures.
    colors: c.colors.map((x) => [x, shadeOf(x, "#FFFFFF", "#A09080")]),
    draw: () => {
    },
    ready: () => {
      const bytes = unpack(c), row = rowOf(c.w), out = new Uint8Array(c.w * c.h * c.frames);
      for (let i = 0; i < out.length; i++) {
        const x = i % c.w, b = bytes[Math.floor(i / c.w) * row + (x >> 1)];
        out[i] = x & 1 ? b & 15 : b >> 4;
      }
      return out;
    }
  };
  if (arts.size > 12) arts.clear();
  arts.set(c.data, art);
  return art;
}
function rangeOf(c, r) {
  if (c.source !== r.source) return null;
  const s = sourceOf(r), [a, b] = [getUnit(s, c.unit), getUnit(s, r.unit)];
  const now = (v) => v === null || a.id === b.id ? v : Number(convert(v, a, b).toFixed(3));
  return { from: now(c.from), to: now(c.to) };
}
function showOf(c, r) {
  const at = c.plays === "range" ? rangeOf(c, r) : null;
  if (!at || at.from === null && at.to === null) return void 0;
  return { ...at.from === null ? {} : { from: at.from }, ...at.to === null ? {} : { to: at.to }, gap: Number(((r.max - r.min) * 0.01).toFixed(4)) };
}
function followOf(c, r) {
  if (c.plays !== "follow" || c.frames < 2) return void 0;
  const at = rangeOf(c, r);
  const [from, to] = [at?.from ?? r.min, at?.to ?? r.max];
  return from < to ? { from, to } : { from: r.min, to: r.max };
}

// ../../app/src/gauge/ownneedle.ts
var MOST_PIXELS = 5e4;
function unpack2({ w, h, colors, pixels }) {
  const bytes = atob(pixels), row = Math.ceil(w / 2);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d"), out = ctx.createImageData(w, h), list = colors.map(hexToRgb);
  for (let i = 0; i < w * h; i++) {
    const x = i % w, b = bytes.charCodeAt(Math.floor(i / w) * row + (x >> 1));
    const c = list[(x & 1 ? b & 15 : b >> 4) - 1];
    if (c) out.data.set([...c, 255], i * 4);
  }
  ctx.putImageData(out, 0, 0);
  return canvas;
}
var drawn2 = /* @__PURE__ */ new WeakMap();
function ownNeedle(p, length) {
  const lengths = drawn2.get(p) ?? drawn2.set(p, /* @__PURE__ */ new Map()).get(p);
  const old = lengths.get(length);
  if (old) return old;
  const k = Math.min(length * p.size / 100 / (p.y * p.h), Math.sqrt(MOST_PIXELS / (p.w * p.h)), 470 / Math.max(p.w, p.h));
  const w = Math.max(1, Math.round(p.w * k)), h = Math.max(1, Math.round(p.h * k));
  const art = {
    w,
    h,
    frames: 1,
    scale: 1,
    // Night lets less light through, as for the shapes.
    colors: p.colors.map((c) => [c, shadeOf(c, "#FFFFFF", "#A09080")]),
    draw: (x) => {
      x.imageSmoothingQuality = "high";
      x.drawImage(unpack2(p), 0, 0, w, h);
    }
  };
  const out = { art, pivot: { x: Math.round(p.x * w), y: Math.round(p.y * h) } };
  lengths.set(length, out);
  return out;
}

// ../../app/src/gauge/tints.ts
function tintOf(made, tints, id) {
  const { day, night } = made.tints[id];
  const mine2 = Object.hasOwn(tints, id) ? tints[id] : {};
  const now = mine2.day ?? day;
  return [now, mine2.night ?? shadeOf(night, day, now)];
}
function resolve(made, tints, [day, night, tint]) {
  if (!tint) return [day, night];
  const shade = (id) => {
    const was = made.tints[id], now = tintOf(made, tints, id);
    return [shadeOf(day, was.day, now[0]), shadeOf(night, was.night, now[1])];
  };
  const same = (id) => !Object.hasOwn(tints, id) || !(tints[id].day || tints[id].night);
  if (typeof tint === "string") return same(tint) ? [day, night] : shade(tint);
  if ("on" in tint) {
    const back = tintOf(made, tints, tint.on);
    return same(tint.on) ? [day, night] : [readable(day, back[0]), readable(night, back[1])];
  }
  const [a, b] = tint;
  if (same(a) && same(b)) return [day, night];
  const [x, y] = [tintOf(made, tints, a), tintOf(made, tints, b)];
  return [between(x[0], y[0]), between(x[1], y[1])];
}
function tintArt(made, tints, art) {
  const colors = art.colors.map((c) => resolve(made, tints, c));
  return colors.every((c, i) => c[0] === art.colors[i][0] && c[1] === art.colors[i][1]) ? art : { ...art, colors, base: art };
}
var wear = (made, tints, art, looks2 = []) => looks2.map(({ show, colors }) => ({ show, art: { ...art, colors: colors.map((c) => resolve(made, tints, c)), base: art.base ?? art } }));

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

// ../../app/src/gauge/scene.ts
var activeReadings = (s) => s.kind === "animated" && s.animated ? [s.animated.reading] : s.kind === "custom" && s.custom ? s.custom.readings : s.kind === "quad" ? s.quad : [s.single];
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
function defaultReading(id, custom) {
  const s = sourceOf({ source: id, custom });
  const u = s.units[0];
  return {
    source: id,
    ...custom ? { custom } : {},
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
    quad: ["speed", "rpm", "boost", "oil_pressure"].map((id) => defaultReading(id)),
    quadStyles: ["digital", "digital", "digital", "digital"],
    custom: null,
    animated: null,
    outline: null,
    needlePicture: null,
    clips: [],
    colors: structuredClone(PRESETS[0].colors),
    image: null,
    imageDim: 40
  };
}
var stageGap = (a) => Number((getAnimation(a.id).gap * Math.abs(getUnit(sourceOf(a.reading), a.reading.unit).scale)).toFixed(3));
function stillValue(s) {
  if (s.kind !== "animated" || !s.animated) return null;
  const { reading: reading2, id } = s.animated;
  const u = getUnit(sourceOf(reading2), reading2.unit);
  return getAnimation(id).still * u.scale + u.offset;
}
function inRange(id, r) {
  const made = getAnimation(id);
  const u = getUnit(sourceOf(r), r.unit);
  const [min, max2] = made.range.map((v) => roundTo(v * u.scale + u.offset, 0));
  return { ...r, min, max: max2 };
}
function animatedScene(id) {
  const made = getAnimation(id);
  const reading2 = inRange(id, { ...defaultReading(made.source), font: made.font });
  const u = getUnit(getSource(made.source), reading2.unit);
  return {
    ...defaultScene(),
    kind: "animated",
    colors: structuredClone(made.colors),
    animated: { id, reading: reading2, tints: {}, starts: made.stages.slice(1).map((x) => roundTo(x.from * u.scale + u.offset, 1)) }
  };
}

// ../../app/src/gauge/layout.ts
var SIZE = 480;
var C2 = SIZE / 2;
var START = 135;
var SWEEP = 270;
var MIDDLE = [C2, C2];
var valueToAngle = (v, min, max2, start2 = START, sweep = SWEEP) => start2 + sweep * Math.min(1, Math.max(0, (v - min) / (max2 - min)));
var polar = (angle, r, [cx, cy] = MIDDLE) => {
  const a = angle * Math.PI / 180;
  return [cx + Math.cos(a) * r, cy + Math.sin(a) * r];
};
function ticks(min, max2, step2) {
  const out = [];
  const n = Math.floor((max2 - min) / step2 + 1e-6);
  for (let i = 0; i <= n; i++) out.push(Number((min + i * step2).toFixed(6)));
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
var strip = (s, at, center, r0, r1) => [...rangesFor(s, "strip") ?? []].reverse().flatMap((x) => {
  const { from, to } = reach(x, s);
  const [a, b] = [at(from), at(to)];
  return a === b ? [] : [{ type: "arc", center, r0, r1, from: a, to: b, color: "marks", own: x.color }];
});
var fitText = (text, font, max2, width) => Math.max(10, Math.min(max2, Math.floor(width / (Math.max(1, text.length) * getFont(font).capital))));
var between2 = (r, small, full) => small + (full - small) * (r - 94) / (235 - 94);
var NEEDLES2 = [[78, 14, 9, 3, 10], [188, 34, 13, 4, 24], [200, 42, 15, 4, 28]];
function needleShape(length) {
  const l = Math.min(200, length);
  const [a, b] = l <= 188 ? NEEDLES2 : NEEDLES2.slice(1);
  const [tail, baseWidth, tipWidth, capR] = [1, 2, 3, 4].map((i) => a[i] + (b[i] - a[i]) * (l - a[0]) / (b[0] - a[0]));
  return { length, tail, baseWidth, tipWidth, capR: Math.max(4, capR) };
}
var NEEDLE_LOOKS = 3;
var needleOf = (s, length) => !s.needle || s.needle === "plain" ? { needle: length } : { needle: Math.round(length * SHAPED), shape: s.needle };
function shapedNeedle(it, s, { colors: { day, night }, needlePicture }) {
  const id = it.shape;
  const turns = { reading: it.reading, center: [it.x, it.y], min: s.min, max: s.max, start: it.start, sweep: it.sweep };
  if (id === "own") return { type: "pointer", ...turns, ...ownNeedle(needlePicture, it.needle), looks: [] };
  const { art, pivot } = needleArt(id, it.needle);
  const paint = (c) => paintNeedle(id, art, [c.day, c.night]);
  const warn = { day: day.warn, night: night.warn };
  const past = (v) => v + Math.max(1, Math.abs(v)) * 1e-6;
  const looks2 = [
    ...(rangesFor(s, "needle") ?? []).map((x) => ({ show: reach(x, s), color: x.color })),
    ...s.warnHigh !== null ? [{ show: { from: s.warnHigh }, color: warn }] : [],
    ...s.warnLow !== null ? [{ show: { to: past(s.warnLow) }, color: warn }] : []
  ].slice(0, NEEDLE_LOOKS).map(({ show, color }) => ({ show: { ...show, gap: 0 }, art: paint(color) }));
  return { type: "pointer", ...turns, own: it.own, art: paint(it.own ?? { day: day.live, night: night.live }), looks: looks2, pivot, length: it.needle };
}
var MEASURE = { get colors() {
  return PRESETS[0].colors;
}, needlePicture: null };
function dialParts(it, s, face3) {
  const statics = [];
  const { r, start: start2, sweep } = it;
  const center = [it.x, it.y];
  const font = wordsFont(it.font);
  const zones = zonesOf(s);
  const at = (v) => valueToAngle(v, s.min, s.max, start2, sweep);
  const color = (v) => zones.some((z) => v >= z.from && v <= z.to) ? "warn" : "marks";
  const outer = r - between2(r, 6, 11);
  if (it.zones) for (const z of zones) statics.push({ type: "arc", center, r0: outer, r1: r, from: at(z.from), to: at(z.to), color: "warn" });
  if (it.zones) statics.push(...strip(s, at, center, outer, r));
  const majors = ticks(s.min, s.max, s.step);
  const small = s.step / it.minor;
  const inner = outer - between2(r, 13, 30);
  if (it.marks) for (const v of ticks(s.min, s.max, small)) {
    const isMajor = majors.some((m) => Math.abs(m - v) < small / 100);
    statics.push({
      type: "tick",
      center,
      r0: isMajor ? inner : outer - between2(r, 7, 16),
      r1: outer,
      angle: at(v),
      width: isMajor ? between2(r, 4, 6) : 2,
      color: color(v)
    });
  }
  if (it.labelEvery) {
    const divide = getUnit(sourceOf(s), s.unit).divideLabels ?? 1;
    const text = (v) => String(Number((v / divide).toFixed(3)));
    const size = it.labelSize;
    const longest = Math.max(...majors.map((v) => text(v).length)) * size * getFont(font).digit;
    majors.filter((_, i) => i % it.labelEvery === 0).forEach((v) => {
      const t = text(v);
      const [x, y] = polar(at(v), inner - between2(r, 2, 4) - size * between2(r, 0.4, 0.45) - between2(r, textWidth(t, size, font) * 0.25, longest * 0.235), center);
      statics.push({ type: "text", id: `label ${t}`, text: t, x, y, size, color: color(v), font });
    });
  }
  if (it.needle && it.shape && it.shape !== "plain" && (it.shape !== "own" || face3.needlePicture)) return { statics, live: [shapedNeedle(it, s, face3)] };
  return { statics, live: it.needle ? [{ type: "needle", reading: it.reading, own: it.own, ranges: rangesFor(s, "needle"), center, min: s.min, max: s.max, start: start2, sweep, ...needleShape(it.needle) }] : [] };
}
var barInner = (it) => it.r - (it.look === "thin" ? 9 : Math.min(it.thick, it.r - 10));
function barParts(it, s) {
  const { start: start2, sweep, r: r1 } = it;
  const center = [it.x, it.y];
  const r0 = barInner(it);
  const pieces = (deg, gap) => ({ segments: Math.round(Math.abs(sweep) / deg), gap });
  const looks2 = { segments: pieces(9, 2), fine: pieces(3.4, 1.7), marker: { marker: 7 } };
  const look = looks2[it.look];
  const at = (v) => valueToAngle(v, s.min, s.max, start2, sweep);
  const zones = zonesOf(s);
  const ranges = rangesFor(s, "bar");
  const style = ranges ? { place: "bands", whole: "whole", fade: "fade", off: s.warnBar }[s.bands.bar] : s.warnBar;
  return {
    statics: [
      { type: "arc", center, r0, r1, from: start2, to: start2 + sweep, color: "marks", alpha: 0.16, look: it.look === "marker" ? void 0 : look },
      ...zones.map((z) => ({ type: "arc", center, r0: Math.max(0, r0 - 9), r1: Math.max(1, r0 - 4), from: at(z.from), to: at(z.to), color: "warn" })),
      ...strip(s, at, center, Math.max(0, r0 - 9), Math.max(1, r0 - 4)),
      ...(it.marks ? ticks(s.min, s.max, s.step) : []).map((v) => ({
        type: "tick",
        center,
        r0: Math.max(0, r0 - 18),
        r1: Math.max(1, r0 - 5),
        angle: at(v),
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
      start: start2,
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
  const unit2 = getUnit(sourceOf(s), s.unit);
  if (it.show === "name") return s.label.trim();
  if (it.show === "min" || it.show === "max") return String(s[it.show]);
  if (it.show === "both") return [s.label.trim(), unit2.divideLabels ? "" : unit2.label].filter(Boolean).join(" ");
  const labeled = items.some((d) => d.type === "dial" && d.reading === it.reading && d.labelEvery);
  return unit2.divideLabels && !labeled ? "RPM" : unit2.label;
}
function itemParts(it, readings, items, face3) {
  const { reading: reading2, x, y, own: own2 } = it;
  const s = readings[reading2];
  if (it.type === "dial") return dialParts(it, s, face3);
  if (it.type === "bar") return barParts(it, s);
  if (it.type === "line") {
    const [[x0, y0], [x1, y1]] = [180, 0].map((turn2) => polar(it.angle + turn2, it.length / 2, [x, y]));
    return { statics: [{ type: "line", x0, y0, x1, y1, width: it.width, color: "marks", alpha: own2 ? 1 : 0.35, own: own2 }], live: [] };
  }
  if (it.type === "number") return { statics: [], live: [
    { type: "number", reading: reading2, own: own2, ranges: s.fixedNumber ? void 0 : rangesFor(s, "number"), fixed: s.fixedNumber, min: s.min, max: s.max, x, y, font: it.font, size: it.size, decimals: s.decimals, maxChars: widest({ ...s, font: it.font }).length }
  ] };
  const font = wordsFont(it.font);
  if (it.type === "words") {
    const text = wordsText(it, readings, items);
    const edge2 = it.show === "min" ? s.min : it.show === "max" ? s.max : null;
    const warn = edge2 !== null && zonesOf(s).some((z) => edge2 >= z.from && edge2 <= z.to);
    return { statics: text ? [{
      type: "text",
      id: `${it.show === "both" ? "name" : it.show} ${it.show === "own" ? it.id : reading2}`,
      text,
      x,
      y,
      size: it.size,
      color: warn ? "warn" : "marks",
      font,
      own: warn ? null : own2
    }] : [], live: [] };
  }
  const live2 = [];
  if (s.warnHigh !== null) live2.push({ type: "alert", reading: reading2, x, y, size: it.size, font, text: "HIGH", above: s.warnHigh });
  if (s.warnLow !== null) live2.push({ type: "alert", reading: reading2, x, y, size: it.size, font, text: "LOW", below: s.warnLow });
  if (it.lost) live2.push({ type: "nodata", reading: reading2, x, y, size: it.lostSize, text: it.lost, font });
  return { statics: [], live: live2 };
}
var FLAT = { w: SIZE, h: SIZE, frames: 1, scale: 1, solid: true, colors: [["#000000", "#000000"]], draw: () => {
} };
var pictures = /* @__PURE__ */ new Map();
function animatedLayout({ animated, colors }) {
  if (!animated) return { statics: [], live: [] };
  const made = getAnimation(animated.id);
  const s = animated.reading;
  const unit2 = getUnit(sourceOf(s), s.unit);
  const gap = stageGap(animated);
  const parts = made.build({
    stage: (first, last) => stageShow(animated.starts, gap, first, last),
    gap,
    unit: unit2.id,
    picture: (key, make) => {
      const id = `${made.id} ${unit2.id} ${key}`;
      return pictures.get(id) ?? pictures.set(id, make()).get(id);
    },
    start: (i) => i ? animated.starts[i - 1] : s.min,
    value: (base2) => base2 * unit2.scale + unit2.offset
    // Moving a stage can leave a part no room, and the gauge refuses a range that ends before it begins.
  }).filter(({ show }) => !show || (show.from ?? -Infinity) < (show.to ?? Infinity));
  const font = s.font;
  const pair2 = (c) => {
    const [day2, night2] = resolve(made, animated.tints, c);
    return { day: day2, night: night2 };
  };
  const colorOf = (c) => c === "number" ? { day: colors.day.number, night: colors.night.number } : pair2(c);
  const [day, night] = made.tints.outline ? tintOf(made, animated.tints, "outline") : ["#000000", "#000000"];
  const tinted = /* @__PURE__ */ new Map();
  const artOf = (art) => tinted.get(art) ?? tinted.set(art, tintArt(made, animated.tints, art)).get(art);
  const looksOf = (p) => ({ art: artOf(p.art), looks: wear(made, animated.tints, p.art, p.looks) });
  const live2 = parts.flatMap((p) => {
    const base2 = { reading: 0, show: p.show, flash: p.flash, ..."outline" in p ? { outline: p.outline, edge: { day, night } } : {} };
    switch (p.type) {
      case "backdrop":
      case "base":
        return [];
      case "pointer":
        return [{
          ...base2,
          type: "pointer",
          ...looksOf(p),
          center: [p.x, p.y],
          pivot: p.pivot,
          min: p.min,
          max: p.max,
          start: p.start,
          sweep: p.sweep,
          ...p.reveal ? { reveal: { ...looksOf(p.reveal), x: p.reveal.x, y: p.reveal.y } } : {}
        }];
      case "sprite":
        return [{ ...base2, type: "sprite", ...looksOf(p), x: p.x, y: p.y, fps: p.fps, through: p.through, travel: p.travel }];
      case "fill":
        return [{ ...base2, type: "fill", min: s.min, max: s.max, top: p.top, bottom: p.bottom, wave: p.wave, bubbles: p.bubbles, own: pair2(p.color), warnColor: pair2(p.warn) }];
      case "particles":
        return [{ ...base2, type: "particles", motion: p.motion, count: p.count, x: p.x ?? C2, y: p.y ?? C2, reach: p.reach, own: pair2(p.color) }];
      case "number":
        return [{ ...base2, type: "number", fixed: !p.warns, min: s.min, max: s.max, x: p.x, y: p.y, size: p.size, decimals: s.decimals, maxChars: widest(s).length, font }];
      case "warning": {
        const limit = p.at === "high" ? s.warnHigh : s.warnLow;
        return limit === null ? [] : [{ ...base2, type: "alert", x: p.x, y: p.y, size: p.size, text: p.text, font: wordsFont(font), own: pair2(p.color), ...p.at === "high" ? { above: limit } : { below: limit } }];
      }
      case "label":
      case "nodata":
        return [{ ...base2, type: p.type, x: p.x, y: p.y, size: p.size, text: p.text, font: wordsFont(font), own: colorOf(p.color) }];
    }
  });
  const behind = parts.find((p) => p.type === "base");
  return {
    statics: [],
    live: live2,
    backdrops: parts.flatMap((p) => p.type === "backdrop" ? [{ ...looksOf(p), show: p.show }] : []),
    plainBase: !behind,
    base: behind ? looksOf(behind) : { art: { ...FLAT, colors: [[colors.day.face, colors.night.face]], base: FLAT }, looks: [] }
  };
}
var edgeWidth = (size, width) => 1 + Math.max(1, Math.round(size * width / 100));
function outlined({ statics, live: live2 }, { width, on, day, night }) {
  const edge2 = { day, night };
  return {
    statics: statics.map((p) => p.type === "text" && (on === "all" || /^(label|min|max) /.test(p.id)) ? { ...p, outline: edgeWidth(p.size, width), edge: edge2 } : p),
    live: live2.map((p) => p.type === "number" || on === "all" && (p.type === "alert" || p.type === "nodata") ? { ...p, outline: edgeWidth(p.size, width), edge: edge2 } : p)
  };
}
function buildLayout(scene) {
  if (scene.kind === "animated") return animatedLayout(scene);
  const readings = activeReadings(scene);
  const items = sceneItems(scene);
  const parts = items.map((it) => itemParts(it, readings, items, scene));
  const layout = { statics: parts.flatMap((p) => p.statics), live: parts.flatMap((p) => p.live) };
  if (scene.clips.length) layout.clips = scene.clips.map((c) => {
    const reading2 = readings[c.reading] ? c.reading : 0, r = readings[reading2], art = clipArt(c);
    return { type: "sprite", reading: reading2, art, looks: [], x: Math.round(c.x - c.w * c.scale / 2), y: Math.round(c.y - c.h * c.scale / 2), fps: c.fps, through: followOf(c, r), show: showOf(c, r) };
  });
  return scene.outline ? { ...outlined(layout, scene.outline), clips: layout.clips } : layout;
}
var sceneItems = (scene) => {
  if (scene.kind === "custom") return scene.custom?.items ?? [];
  if (scene.kind === "animated") return [];
  return (scene.kind === "quad" ? quadItems(scene) : singleItems(scene)).map((it, i) => ({ ...it, id: i + 1 }));
};
var DIAL_OFFSET = 98;
var base = { id: 0, own: null };
function smallDial(s, reading2, style) {
  const unit2 = getUnit(sourceOf(s), s.unit);
  const x = C2 + (reading2 % 2 ? 1 : -1) * DIAL_OFFSET;
  const y = C2 + (reading2 < 2 ? -1 : 1) * DIAL_OFFSET;
  const font = wordsFont(s.font);
  const { capital, digit, minus } = getFont(font);
  const part = { ...base, reading: reading2, x, y, font: s.font };
  const words4 = (show, dy, size) => ({ ...part, type: "words", show, text: "", y: y + dy, size });
  const every2 = Math.ceil((ticks(s.min, s.max, s.step).length - 1) / 4);
  const dial2 = {
    ...part,
    type: "dial",
    r: 94,
    start: START,
    sweep: SWEEP,
    ...needleOf(s, 78),
    marks: true,
    zones: true,
    minor: 2,
    labelEvery: style === "combo" ? 0 : Math.max(1, every2),
    labelSize: Math.min(24, Math.round(13.6 / digit))
  };
  if (style === "combo") {
    const name = [s.label.trim(), unit2.divideLabels ? "" : unit2.label].filter(Boolean).join(" ");
    return [
      dial2,
      words4("both", -45, fitText(name, font, 24, 118)),
      { ...part, type: "number", y: y + 64, size: fitNumber(s, 100, 60) },
      { ...part, type: "alert", y: y + 27, size: Math.min(26, Math.round(13.5 / capital)), lost: "", lostSize: 20 }
    ];
  }
  const word = Math.min(24, Math.round(12.5 / capital));
  const room = Math.min(...dialParts(dial2, s, MEASURE).statics.map((p) => p.type === "text" && Math.abs(p.y - (y - 20)) < (word + p.size) * 0.4 ? Math.abs(p.x - x) - textWidth(p.text, p.size, font) / 2 : 100));
  return [
    dial2,
    words4("name", 78, fitText(s.label.trim(), font, 24, 84)),
    words4("unit", 56, fitText(unit2.label, font, 18, 46)),
    { ...part, type: "alert", y: y - 20, size: Math.max(12, Math.min(word, Math.floor(room * 2 / (4 * getFont(font).digit)))), lost: "--", lostSize: Math.min(32, Math.round(15 / minus)) }
  ];
}
function quadItems({ quad, quadStyles }) {
  const items = !quadStyles.includes("digital") ? [] : [0, 90].map((angle) => ({ ...base, type: "line", reading: 0, x: C2, y: C2, length: 380, angle, width: 2 }));
  const bars = [[184, 82], [356, -82], [94, 82], [86, -82]];
  quad.forEach((s, reading2) => {
    if (quadStyles[reading2] !== "digital") return items.push(...smallDial(s, reading2, quadStyles[reading2]));
    const font = wordsFont(s.font);
    const unit2 = getUnit(sourceOf(s), s.unit);
    const [start2, sweep] = bars[reading2];
    const sx = reading2 % 2 ? 1 : -1;
    const sy = reading2 < 2 ? -1 : 1;
    const part = { ...base, reading: reading2, font: s.font };
    if (s.bar !== "none") items.push({ ...base, type: "bar", reading: reading2, x: C2, y: C2, r: 234, thick: 20, start: start2, sweep, look: s.bar, marks: false });
    const name = [s.label.trim(), unit2.divideLabels ? "" : unit2.label].filter(Boolean).join(" ");
    items.push(
      { ...part, type: "words", show: "both", text: "", x: C2 + sx * 82, y: C2 + sy * 119, size: fitText(name, font, 28, 144) },
      { ...part, type: "number", x: C2 + sx * 92, y: C2 + sy * 62, size: fitNumber(s, 164, 96) },
      { ...part, type: "alert", x: C2 + sx * 48, y: C2 + sy * 160, size: Math.min(36, Math.round(18.7 / getFont(font).capital)), lost: "", lostSize: 28 }
    );
  });
  return items;
}
function singleItems({ single: s, style }) {
  const font = wordsFont(s.font);
  const { digit, capital } = getFont(font);
  const unit2 = getUnit(sourceOf(s), s.unit);
  const part = { ...base, reading: 0, x: C2, y: C2, font: s.font };
  const words4 = (show, x, y2, size) => ({ ...part, type: "words", show, text: "", x, y: y2, size });
  const nameSize = (max2, width) => fitText(s.label, font, max2, width);
  const alert2 = (y2, max2, height, lost3 = "") => ({ ...part, type: "alert", y: y2, size: Math.min(max2, Math.round(height / capital)), lost: lost3, lostSize: Math.min(34, Math.round(24.5 / capital)) });
  if (style === "digital") {
    const items = [];
    if (s.bar !== "none") {
      items.push({ ...base, type: "bar", reading: 0, x: C2, y: C2, r: 230, thick: 30, start: START, sweep: SWEEP, look: s.bar, marks: true });
      const endSize = Math.min(26, Math.round(17.7 / digit));
      for (const [id, side2] of [["min", -1], ["max", 1]])
        items.push(words4(id, C2 + side2 * (118 - textWidth(String(s[id]), endSize, font) / 2), 386, endSize));
    }
    items.push(words4("name", C2, 126, nameSize(40, 190)));
    if (!unit2.divideLabels) items.push(words4("unit", C2, 340, 34));
    items.push({ ...part, type: "number", y: 236, size: s.bar === "none" ? fitNumber(s, 400, 190) : fitNumber(s, 310, 170) }, alert2(422, 44, 31.7));
    return items;
  }
  const majors = ticks(s.min, s.max, s.step);
  const longest = Math.max(...majors.map((v) => String(Number((v / (unit2.divideLabels ?? 1)).toFixed(3))).length));
  const labelSize2 = Math.max(20, Math.min(42, Math.round(720 / (majors.length * longest * digit * 1.08 + 6))));
  const dial2 = {
    ...part,
    type: "dial",
    r: 235,
    start: START,
    sweep: SWEEP,
    ...needleOf(s, style === "combo" ? 188 : 200),
    marks: true,
    zones: true,
    minor: s.minor,
    labelEvery: 1,
    labelSize: labelSize2
  };
  if (style === "analog")
    return [dial2, words4("name", C2, 334, nameSize(42, 138)), words4("unit", C2, 378, 30), alert2(428, 44, 31.7, "NO DATA")];
  const y = 334;
  const gap = Math.min(...dialParts(dial2, s, MEASURE).statics.map((p) => p.type === "text" && Math.abs(p.y - y) < 42 + p.size / 2 ? Math.abs(p.x - C2) - textWidth(p.text, p.size, font) / 2 : 100));
  return [
    dial2,
    words4("name", C2, 152, nameSize(34, 130)),
    { ...part, type: "number", y, size: fitNumber(s, 2 * (gap - 7), 92) },
    unit2.divideLabels ? words4("unit", C2, 184, 24) : words4("unit", C2, 392, 28),
    alert2(434, 38, 27.4)
  ];
}

// ../../app/src/gauge/edit.ts
var unlock = (scene) => structuredClone({ readings: activeReadings(scene), items: sceneItems(scene) });

// ../../app/src/gauge/fit.ts
var reading = ({ source, custom }, look = {}) => ({ ...defaultReading(source, custom), ...look });
var fitNumber2 = (r, font, max2, width) => Math.max(16, Math.min(max2, Math.floor(width / textWidth(widest({ ...r, font }), 100, font) * 100 - 1)));
var fitWords = (text, font, max2, width) => Math.max(12, Math.min(max2, Math.floor(width / (Math.max(1, text.length) * getFont(wordsFont(font)).capital))));
var unitOf = (r) => getUnit(sourceOf(r), r.unit);
var both = (r) => unitOf(r).divideLabels ? r.label : `${r.label} ${unitOf(r).label}`.trim();
var every = (r, most) => Math.ceil(ticks(r.min, r.max, r.step).length / most);
function labelSize(r, size, chars) {
  const longest = Math.max(...ticks(r.min, r.max, r.step).map((v) => String(Number((v / (unitOf(r).divideLabels ?? 1)).toFixed(3))).length));
  return Math.max(16, Math.min(size, Math.floor(size * chars / longest)));
}
var tag = (r) => r.source === "speed" ? { show: "unit", text: unitOf(r).label } : { show: "both", text: both(r) };

// ../../app/src/gauge/picks.ts
function fill(own2, picks) {
  const out = own2.map((_, i) => picks[i] ?? null);
  const free = (id) => !out.some((s) => s?.source === id);
  own2.forEach((id, i) => {
    if (!out[i] && free(id)) out[i] = { source: id };
  });
  return out.map((s, i) => s ?? (out[i] = { source: [...own2, ...SOURCES.map((x) => x.id)].find(free) }));
}

// ../../app/src/gauge/gallery-more.ts
var palette2 = (face3, marks, live2, number2, warn) => ({ face: face3, marks, live: live2, number: number2, warn });
var own = (day, night) => ({ day, night });
var ONE = [["Reading", "boost"]];
var face = (id, name, colors, places, look, items) => ({
  id,
  name,
  colors: "own",
  places,
  build: (shows) => {
    const r = shows.map((s) => {
      const r2 = reading(s);
      return { ...r2, ...typeof look === "function" ? look(r2) : look };
    });
    return {
      ...defaultScene(),
      kind: "custom",
      colors: structuredClone(colors),
      custom: { readings: r, items: items(r).map((it, i) => ({ own: null, ...it, id: i + 1 })) }
    };
  }
});
var number = (i, x, y, size, font, color = null) => ({ type: "number", reading: i, x, y, size, font, own: color });
var words2 = (i, show, x, y, size, font, color = null) => ({ type: "words", reading: i, x, y, size, show, text: "", font, own: color });
var say = (text, x, y, size, font, color = null) => ({ type: "words", reading: 0, x, y, size, show: "own", text, font, own: color });
var alert = (i, x, y, size, font, lost3 = "", lostSize = 24) => ({ type: "alert", reading: i, x, y, size, font, lost: lost3, lostSize });
var line = (x, y, length, angle, width, color = null) => ({ type: "line", reading: 0, x, y, length, angle, width, own: color });
var warnToo = (r, x, y, size, font) => r.source === "speed" ? [] : [alert(1, x, y, size, font)];
var meter = face("meter", "Meter", {
  day: palette2("#F3E3B8", "#2B1D10", "#1C120A", "#2B1D10", "#B01408"),
  night: palette2("#1E1002", "#E8A23C", "#FFC060", "#E8A23C", "#FF6040")
}, ONE, { font: "Barlow Condensed" }, ([r]) => [
  line(C2, 334, 440, 0, 12, own("#2B1D10", "#8A5A1C")),
  {
    type: "dial",
    reading: 0,
    x: C2,
    y: 306,
    r: 240,
    start: 216,
    sweep: 108,
    needle: 206,
    marks: true,
    zones: true,
    minor: 5,
    labelEvery: every(r, 7),
    labelSize: labelSize(r, 40, 3),
    font: "Barlow Condensed"
  },
  words2(0, "name", C2, 372, fitWords(r.label, "Barlow Condensed", 46, 310), "Barlow Condensed"),
  words2(0, "unit", C2, 407, 28, "Barlow Condensed"),
  alert(0, C2, 445, 40, "Barlow Condensed", "NO DATA", 32)
]);
var cockpit = face("cockpit", "Cockpit", {
  day: palette2("#0B0D0E", "#F4F4EA", "#FFD21E", "#FFD21E", "#FF4A38"),
  night: palette2("#000000", "#B4402A", "#F0502E", "#F0502E", "#FFC8B8")
}, ONE, { font: "B612" }, ([r]) => [
  {
    type: "dial",
    reading: 0,
    x: C2,
    y: C2,
    r: 236,
    start: 225,
    sweep: 270,
    needle: 196,
    marks: true,
    zones: true,
    minor: 5,
    labelEvery: every(r, 14),
    labelSize: labelSize(r, 32, 3),
    font: "B612"
  },
  ...[204, 276].map((y) => line(108, y, 164, 0, 3, own("#F4F4EA", "#B4402A"))),
  ...[27, 189].map((x) => line(x, C2, 74, 90, 3, own("#F4F4EA", "#B4402A"))),
  number(0, 108, C2, fitNumber2(r, "B612", 66, 153), "B612"),
  words2(0, "name", C2, 164, fitWords(r.label, "B612", 28, 130), "B612"),
  words2(0, "unit", 108, 184, fitWords(unitOf(r).label, "B612", 22, 130), "B612"),
  alert(0, 108, 302, 30, "B612")
]);
var stripe = face("stripe", "Number Board", {
  day: palette2("#CDF03A", "#101010", "#101010", "#101010", "#C00014"),
  night: palette2("#000000", "#8CA428", "#A0BC30", "#B4D038", "#FF5040")
}, ONE, { font: "Racing Sans One" }, ([r]) => [
  ...[134, 342].map((y) => line(C2, y, 424, 0, 10, own("#101010", "#8CA428"))),
  { type: "bar", reading: 0, x: C2, y: C2, r: 234, thick: 26, start: 148, sweep: -116, look: "segments", marks: false },
  words2(0, "name", C2, 92, fitWords(r.label, "Racing Sans One", 52, 300), "Racing Sans One"),
  number(0, C2, 238, fitNumber2(r, "Racing Sans One", 210, 420), "Racing Sans One"),
  words2(0, "unit", C2, 367, 32, "Racing Sans One"),
  alert(0, C2, 407, 42, "Racing Sans One")
]);
var lookout = face("lookout", "Lookout", {
  day: palette2("#000000", "#A8B0B6", "#7E8992", "#E4E8EA", "#FF3020"),
  night: palette2("#000000", "#667078", "#5E6870", "#8C969C", "#FF3020")
}, ONE, { font: "Barlow Condensed", warnBar: "fade" }, ([r]) => [
  { type: "bar", reading: 0, x: C2, y: C2, r: 240, thick: 50, start: 95, sweep: 350, look: "solid", marks: false },
  words2(0, "both", C2, 118, fitWords(both(r), "Barlow Condensed", 36, 200), "Barlow Condensed"),
  number(0, C2, 210, fitNumber2(r, "Barlow Condensed", 150, 320), "Barlow Condensed"),
  alert(0, C2, 330, 124, "Barlow Condensed")
]);
var ember = face("ember", "Ember", {
  day: palette2("#000000", "#FF7A2A", "#FFB060", "#FF7A2A", "#FFE8D8"),
  night: palette2("#000000", "#B0400E", "#E0601C", "#B0400E", "#FFC0A0")
}, ONE, { font: "Chakra Petch" }, ([r]) => [
  {
    type: "dial",
    reading: 0,
    x: C2,
    y: C2,
    r: 240,
    start: 135,
    sweep: 270,
    needle: 150,
    marks: false,
    zones: true,
    minor: 1,
    labelEvery: every(r, 10),
    labelSize: Math.min(labelSize(r, 46, 3), ticks(r.min, r.max, r.step).length > 8 && r.max >= 100 && !unitOf(r).divideLabels ? 40 : 46),
    font: "Chakra Petch"
  },
  words2(0, "name", C2, 336, fitWords(r.label, "Chakra Petch", 32, 130), "Chakra Petch"),
  alert(0, C2, 412, 40, "Chakra Petch", "NO DATA", 28)
]);
var clubRacer = face("club-racer", "Club Racer", {
  day: palette2("#FFC914", "#141414", "#141414", "#141414", "#B00010"),
  night: palette2("#000000", "#C89A10", "#FFD040", "#E0B020", "#FF5040")
}, [["Dial", "rpm"], ["Number", "speed"]], { font: "Barlow Condensed" }, ([dial2, num]) => [
  {
    type: "dial",
    reading: 0,
    x: C2,
    y: C2,
    r: 238,
    start: 90,
    sweep: 270,
    needle: 196,
    marks: true,
    zones: true,
    minor: 4,
    labelEvery: every(dial2, 10),
    labelSize: labelSize(dial2, 62, 2),
    font: "Barlow Condensed"
  },
  words2(0, "both", C2, 158, fitWords(both(dial2), "Barlow Condensed", 28, 140), "Barlow Condensed"),
  number(1, 336, 322, fitNumber2(num, "Barlow Condensed", 112, 165), "Barlow Condensed"),
  words2(1, tag(num).show, 336, 382, fitWords(tag(num).text, "Barlow Condensed", 30, 150), "Barlow Condensed"),
  alert(0, 318, 424, 38, "Barlow Condensed", dial2.source === "rpm" ? "NO RPM" : "NO DATA", 30),
  ...warnToo(num, 336, 270, 30, "Barlow Condensed")
]);
var shiftBands = { bar: "place", needle: false, number: false, strip: false, list: [
  { from: 0, to: 4500, color: { day: "#20D860", night: "#148C3C" } },
  { from: 4500, to: 6500, color: { day: "#FFC81E", night: "#A87C10" } },
  { from: 6500, to: 8e3, color: { day: "#FF2A2A", night: "#D02020" } }
] };
var shiftLights = face("shift-lights", "Shift Lights", {
  day: palette2("#08080A", "#C8CCD0", "#20D860", "#FFFFFF", "#FF3A30"),
  night: palette2("#000000", "#7C8084", "#148C3C", "#A8ACB0", "#FF3A30")
}, [["Lights", "rpm"], ["Large number", "speed"]], (r) => ({ font: "Oxanium", bands: r.source === "rpm" ? shiftBands : null }), ([lights, big]) => [
  { type: "bar", reading: 0, x: C2, y: C2, r: 238, thick: 58, start: 180, sweep: 180, look: "segments", marks: false },
  number(1, C2, 212, fitNumber2(big, "Oxanium", 172, big.source === "speed" ? 330 : 290), "Oxanium"),
  words2(1, tag(big).show, C2, 296, fitWords(tag(big).text, "Oxanium", 30, 330), "Oxanium"),
  line(C2, 326, 360, 0, 3),
  number(0, 214, 368, fitNumber2(lights, "Oxanium", 72, 190), "Oxanium"),
  words2(0, "name", lights.label.length > 3 ? 370 : 340, 368, fitWords(lights.label, "Oxanium", 26, 116), "Oxanium"),
  alert(0, C2, 428, 40, "Oxanium"),
  ...warnToo(big, C2, 134, 28, "Oxanium")
]);
var teal = own("#2CF0DC", "#17887C");
var amber = own("#FFB428", "#A06A10");
var eighties = face("eighties", "Eighties Dash", {
  day: palette2("#020A0C", "#8CD8D0", "#2CF0DC", "#2CF0DC", "#FF4A30"),
  night: palette2("#000000", "#3C807A", "#17887C", "#17887C", "#FF4A30")
}, [["Large number", "speed"], ["Bars", "rpm"], ["Left", "coolant_temp"], ["Right", "fuel_pressure"]], { font: "DSEG7" }, ([big, bars, left, right]) => [
  ...[236, 214, 192].map((r, i) => ({ type: "bar", reading: 1, x: C2, y: C2, r, thick: 18, start: 166, sweep: 208, look: "segments", marks: false, own: i ? teal : amber })),
  words2(1, "both", C2, 90, fitWords(both(bars), "DSEG7", 26, 170), "DSEG7"),
  number(0, C2, 184, fitNumber2(big, "DSEG7", 112, big.source === "speed" ? 290 : 262), "DSEG7"),
  // Speed comes without limits. Anything else needs its own warning word.
  ...big.source === "speed" ? [words2(0, "unit", C2, 266, 30, "DSEG7")] : [words2(0, "both", 196, 266, fitWords(both(big), "DSEG7", 28, 190), "DSEG7"), alert(0, 350, 266, 30, "DSEG7")],
  line(C2, 294, 380, 0, 3, teal),
  line(C2, 376, 150, 90, 3, teal),
  number(2, 160, 340, fitNumber2(left, "DSEG7", 52, 140), "DSEG7", amber),
  number(3, 320, 340, fitNumber2(right, "DSEG7", 52, 140), "DSEG7", amber),
  words2(2, "both", 166, 388, fitWords(both(left), "DSEG7", 28, 134), "DSEG7"),
  words2(3, "both", 314, 388, fitWords(both(right), "DSEG7", 28, 134), "DSEG7"),
  alert(2, 186, 422, 30, "DSEG7"),
  alert(3, 294, 422, 30, "DSEG7"),
  alert(1, C2, 116, 26, "DSEG7", bars.source === "rpm" ? "NO RPM" : "NO DATA", 26)
]);
var twin = face("twin", "Twin Needle", {
  day: palette2("#3A0D14", "#F6E9CC", "#F6E9CC", "#F6E9CC", "#FF8060"),
  night: palette2("#0C0204", "#B89A68", "#E8C888", "#B89A68", "#FF6040")
}, [["Left", "oil_pressure"], ["Right", "coolant_temp"]], { font: "Barlow Condensed" }, (all4) => [
  line(C2, C2, 400, 90, 3),
  ...all4.flatMap((r, i) => {
    const side2 = i ? 1 : -1;
    return [
      {
        type: "dial",
        reading: i,
        x: C2 + side2 * 34,
        y: C2,
        r: 200,
        start: i ? 58 : 122,
        sweep: i ? -116 : 116,
        needle: 158,
        marks: true,
        zones: true,
        minor: 4,
        labelEvery: every(r, 6),
        labelSize: labelSize(r, 36, 3),
        font: "Barlow Condensed"
      },
      words2(i, "name", C2 + side2 * 58, 84, fitWords(r.label, "Barlow Condensed", 40, 104), "Barlow Condensed"),
      words2(i, "unit", C2 + side2 * 58, 118, fitWords(unitOf(r).label, "Barlow Condensed", 28, 72), "Barlow Condensed"),
      alert(i, C2 + side2 * 56, 384, 40, "Barlow Condensed", "NO DATA", 28)
    ];
  })
]);
var RING_COLORS = [own("#38B6FF", "#1F6C9C"), own("#B4F02C", "#6C901C"), own("#FF7AC8", "#A04A7C")];
var rings = face("rings", "Rings", {
  day: palette2("#000000", "#FFFFFF", "#38B6FF", "#FFFFFF", "#FF3B30"),
  night: palette2("#000000", "#8C9498", "#1F6C9C", "#A0A8AC", "#FF3B30")
}, [["Outer ring", "coolant_temp"], ["Middle ring", "oil_pressure"], ["Inner ring", "battery"]], { font: "Barlow Condensed", warnBar: "whole" }, (all4) => all4.flatMap((r, i) => {
  const y = 116 + i * 120;
  return [
    { type: "bar", reading: i, x: C2, y: C2, r: 238 - i * 46, thick: 38, start: 90, sweep: -180, look: "solid", marks: false, own: RING_COLORS[i] },
    number(i, 150, y, fitNumber2(r, "Barlow Condensed", 84, 170), "Barlow Condensed"),
    words2(i, "both", 150, y + 46, fitWords(both(r), "Barlow Condensed", 24, 150), "Barlow Condensed", RING_COLORS[i]),
    alert(i, 268, C2 + (i - 1) * 62, 40, "Barlow Condensed")
  ];
}));
var checkList = face("check-list", "Check List", {
  day: palette2("#E8ECEE", "#14181C", "#14181C", "#14181C", "#C40018"),
  night: palette2("#000000", "#788490", "#A4B0BC", "#A4B0BC", "#FF4A3C")
}, [["First row", "oil_pressure"], ["Second row", "coolant_temp"], ["Third row", "fuel_pressure"], ["Fourth row", "battery"]], { font: "Barlow Condensed" }, (all4) => [
  ...[152, 240, 328].map((y) => line(C2, y, y === 240 ? 440 : 390, 0, 3)),
  ...all4.flatMap((r, i) => {
    const y = [108, 196, 284, 372][i];
    const size = fitNumber2(r, r.font, 88, 149), w = textWidth(widest(r), size, r.font);
    const name = fitWords(r.label, r.font, 34, 118);
    return [
      words2(i, "name", 82 + r.label.length * name * 0.48 / 2, y, name, "Barlow Condensed"),
      number(i, 408 - w / 2, y, size, "Barlow Condensed"),
      alert(i, Math.min(236, 408 - w - 28), y, 30, "Barlow Condensed")
    ];
  })
]);
var mixture = { bar: "off", needle: false, number: true, strip: true, list: [
  { from: 10, to: 13.5, color: { day: "#4AA8FF", night: "#2A6CB8" } },
  { from: 13.5, to: 16, color: { day: "#2FD070", night: "#1F9A52" } },
  { from: 16, to: 20, color: { day: "#FF4A3D", night: "#D03A2C" } }
] };
var tuner = face("tuner", "Tuner", {
  day: palette2("#0A0A0C", "#E8ECF0", "#FFFFFF", "#FFFFFF", "#FF4A3D"),
  night: palette2("#000000", "#8C9094", "#D0D4D8", "#A8ACB0", "#FF4A3D")
}, [["Top", "lambda"], ["Left", "boost"], ["Right", "fuel_pressure"]], (r) => ({ font: "Chakra Petch", bands: r.source === "lambda" ? mixture : null }), ([top, left, right]) => [
  // The dials only draw their color strips, side by side as one wide band.
  ...[238, 228, 218].map((r) => ({ type: "dial", reading: 0, x: C2, y: C2, r, start: 188, sweep: 164, needle: 0, marks: false, zones: true, minor: 1, labelEvery: 0, labelSize: 20, font: "Chakra Petch" })),
  { type: "bar", reading: 0, x: C2, y: C2, r: 238, thick: 42, start: 188, sweep: 164, look: "marker", marks: false },
  words2(0, top.source === "lambda" ? "name" : "both", C2, 82, fitWords(both(top), "Chakra Petch", 28, 190), "Chakra Petch"),
  number(0, C2, 156, fitNumber2(top, "Chakra Petch", 128, 290), "Chakra Petch"),
  ...top.source === "lambda" ? [say("RICH", 92, 226, 24, "Chakra Petch", own("#4AA8FF", "#2A6CB8")), say("LEAN", 388, 226, 24, "Chakra Petch", own("#FF4A3D", "#D03A2C"))] : [],
  alert(0, C2, 226, 36, "Chakra Petch"),
  line(C2, 258, 440, 0, 3),
  line(C2, 356, 190, 90, 3),
  number(1, 142, 308, fitNumber2(left, "Chakra Petch", 68, 192), "Chakra Petch"),
  number(2, 332, 308, fitNumber2(right, "Chakra Petch", 68, 180), "Chakra Petch"),
  words2(1, "both", 150, 358, fitWords(both(left), "Chakra Petch", 24, 160), "Chakra Petch"),
  words2(2, "both", 330, 358, fitWords(both(right), "Chakra Petch", 24, 160), "Chakra Petch"),
  alert(1, 180, 402, 34, "Chakra Petch"),
  alert(2, 300, 402, 34, "Chakra Petch")
]);
var MORE = [
  { id: "character", name: "Character", about: "Five very different looks, for any one reading.", faces: [meter, cockpit, stripe, lookout, ember] },
  { id: "drive", name: "Out Driving", about: "Speed and RPM together, from race car to 1980s dash.", faces: [clubRacer, shiftLights, eighties] },
  { id: "engine", name: "Engine Watch", about: "Two, three or four engine readings, to see that all is well.", faces: [twin, rings, checkList, tuner] }
];

// ../../app/src/gauge/gallery.ts
var ownOf = (f) => f.places.map(([, id]) => id);
var colorSet = (id) => structuredClone(PRESETS.find((p) => p.id === id).colors);
var ONE2 = [["Reading", "boost"]];
var single = (id, name, style, colors, font = "Barlow Condensed", bar3 = "solid") => ({
  id,
  name,
  colors,
  places: ONE2,
  build: ([s]) => ({ ...defaultScene(), style, colors: colorSet(colors), single: reading(s, { font, bar: bar3 }) })
});
var four = (id, name, colors, styles, font = "Barlow Condensed", bar3 = "solid") => ({
  id,
  name,
  colors,
  places: [["Top left", "speed"], ["Top right", "rpm"], ["Bottom left", "boost"], ["Bottom right", "oil_pressure"]],
  build: (shows) => ({ ...defaultScene(), kind: "quad", colors: colorSet(colors), quadStyles: styles, quad: shows.map((s) => reading(s, { font, bar: bar3 })) })
});
var all = (style) => [style, style, style, style];
var placed = (id, name, colors, font, places, items) => ({
  id,
  name,
  colors,
  places,
  build: (shows) => {
    const r = shows.map((s) => reading(s, { font }));
    return {
      ...defaultScene(),
      kind: "custom",
      colors: colorSet(colors),
      custom: { readings: r, items: items(r).map((it, i) => ({ ...it, id: i + 1, own: null })) }
    };
  }
});
var EDGE = [["Edge", "rpm"], ["Middle", "speed"]];
var tachArc = (id, name, colors, font, look, size) => placed(id, name, colors, font, EDGE, ([rim, mid]) => [
  { type: "bar", reading: 0, x: C2, y: C2, r: 232, thick: 34, start: 135, sweep: 270, look, marks: true },
  { type: "number", reading: 1, x: C2, y: 226, size: fitNumber2(mid, font, size, 340), font },
  { type: "words", reading: 1, x: C2, y: 330, size: fitWords(tag(mid).text, font, 36, 270), show: tag(mid).show, text: "", font },
  { type: "words", reading: 0, x: C2, y: 112, size: fitWords(tag(rim).text, font, 28, 220), show: tag(rim).show, text: "", font },
  { type: "alert", reading: 0, x: C2, y: 410, size: 40, lost: "NO DATA", lostSize: 28, font },
  // Speed comes without limits, and anything else needs its own warning word.
  ...mid.source === "speed" ? [] : [{ type: "alert", reading: 1, x: C2, y: 370, size: 28, lost: "", lostSize: 24, font }]
]);
var tachDial = (id, name, colors, font) => ({
  id,
  name,
  colors,
  places: EDGE,
  build: ([rim, middle]) => {
    const from = { ...defaultScene(), style: "combo", single: reading(rim, { font }) };
    const mid = reading(middle, { font });
    const { readings, items } = unlock(from);
    const next = items.map((it) => it.type === "number" ? { ...it, reading: 1, size: fitNumber2(mid, font, Math.min(it.size, 80), 150) } : it.type === "alert" ? { ...it, y: 432, size: 30, lost: "NO DATA", lostSize: 26 } : it.type === "words" && it.show === "unit" ? { ...it, y: 184, size: Math.min(it.size, 24) } : it);
    next.push({ type: "words", id: 99, own: null, reading: 1, x: C2, y: 389, size: fitWords(tag(mid).text, font, 26, 150), show: tag(mid).show, text: "", font });
    if (mid.source !== "speed") next.push({ type: "alert", id: 100, own: null, reading: 1, x: C2, y: 300, size: 28, lost: "", lostSize: 24, font });
    return { ...from, kind: "custom", colors: colorSet(colors), custom: { readings: [...readings, mid], items: next } };
  }
});
var pair = (id, name, colors, a, b, font, look, size) => placed(id, name, colors, font, [["Top", a], ["Bottom", b]], (all4) => [
  { type: "line", reading: 0, x: C2, y: C2, length: 360, angle: 0, width: 2 },
  ...all4.flatMap((r, i) => {
    const up = i ? 1 : -1;
    return [
      { type: "bar", reading: i, x: C2, y: C2, r: 232, thick: 26, start: i ? 170 : 190, sweep: i ? -160 : 160, look, marks: false },
      { type: "number", reading: i, x: C2, y: C2 + up * 62, size: fitNumber2(r, font, size, 330), font },
      { type: "words", reading: i, x: C2, y: C2 + up * 128, size: fitWords(tag(r).text, font, 28, 250), show: "both", text: "", font },
      { type: "alert", reading: i, x: C2, y: C2 + up * 168, size: 30, lost: "", lostSize: 24, font }
    ];
  })
]);
var GALLERY = [
  { id: "classic", name: "Classic Dial", about: "A needle and a full dial, for any one reading.", faces: [
    single("black", "Black", "analog", "black"),
    single("white", "White", "analog", "white", "B612"),
    single("cream", "Cream", "analog", "cream", "Oxanium"),
    single("blue", "Blue", "analog", "blue"),
    single("green", "Green", "analog", "green", "Chakra Petch"),
    single("race", "Race", "analog", "white", "Racing Sans One")
  ] },
  { id: "combo", name: "Dial and Number", about: "A needle for a quick glance, and a number to be exact.", faces: [
    single("black", "Black", "combo", "black"),
    single("white", "White", "combo", "white", "Oxanium"),
    single("cream", "Cream", "combo", "cream")
  ] },
  { id: "digital", name: "Digital", about: "One large number with a bar around it.", faces: [
    single("solid", "Solid", "digital", "black"),
    single("segments", "Segments", "digital", "blue", "Oxanium", "segments"),
    single("fine", "Fine Lines", "digital", "green", "Chakra Petch", "fine"),
    single("thin", "Thin", "digital", "white", "Barlow Condensed", "thin"),
    single("retro", "Retro", "digital", "cream", "DSEG7", "segments"),
    single("plain", "Number Only", "digital", "black", "Racing Sans One", "none")
  ] },
  { id: "tach", name: "Tach and Speed", about: "Engine RPM around the edge, with your speed in the middle. Or any other two.", faces: [
    tachArc("arc", "Arc", "black", "Barlow Condensed", "solid", 170),
    tachArc("segments", "Segments", "blue", "Oxanium", "segments", 140),
    tachDial("dial", "Dial", "white", "Barlow Condensed")
  ] },
  { id: "pair", name: "Two Readings", about: "Two numbers that belong together, one above the other.", faces: [
    pair("boost-afr", "Boost and AFR", "black", "boost", "lambda", "Barlow Condensed", "solid", 104),
    pair("oil-water", "Oil and Water", "green", "oil_pressure", "coolant_temp", "Oxanium", "segments", 96),
    pair("fuel-volts", "Fuel and Volts", "cream", "fuel_pressure", "battery", "Barlow Condensed", "fine", 104)
  ] },
  { id: "four", name: "Four Readings", about: "Any four readings at once.", faces: [
    four("digital", "Digital", "black", all("digital")),
    four("segments", "Segments", "blue", all("digital"), "Oxanium", "segments"),
    four("dials", "Dials", "white", all("analog")),
    four("combo", "Combo", "black", all("combo")),
    four("mixed", "Mixed", "green", ["digital", "digital", "combo", "combo"]),
    four("fine", "Fine Lines", "cream", all("digital"), "Barlow Condensed", "fine")
  ] },
  ...MORE,
  {
    id: "animated",
    name: "Animated",
    about: "Faces that move with the reading.",
    faces: ANIMATIONS.map((a) => ({ id: a.id, name: a.name, colors: "own", places: [], build: () => animatedScene(a.id) }))
  }
];

// ../../app/src/gauge/art.ts
var cache = /* @__PURE__ */ new WeakMap();
var shown = /* @__PURE__ */ new WeakMap();
function drawArt(art) {
  if (art.base) return drawArt(art.base);
  const old = cache.get(art);
  if (old) return old;
  if (art.ready) return keep(art, art.ready());
  const { w, h, frames, scale, solid, keys } = art;
  const pixels = keys ? drawKeys(art, keys) : new Uint8Array(w * h * frames);
  if (keys) return keep(art, pixels);
  const colors = art.colors.map(([day]) => hexToRgb(day));
  const first = solid ? 0 : 1;
  const known = /* @__PURE__ */ new Map();
  const nearest = (r, g, b) => {
    const key = r << 16 | g << 8 | b;
    let at = known.get(key);
    if (at === void 0) {
      const far = colors.map((c) => Math.abs(c[0] - r) + Math.abs(c[1] - g) + Math.abs(c[2] - b));
      known.set(key, at = first + far.indexOf(Math.min(...far)));
    }
    return at;
  };
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  for (let f = 0; f < frames; f++) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.scale(1 / scale, 1 / scale);
    ctx.save();
    art.draw(ctx, f);
    ctx.restore();
    const px = ctx.getImageData(0, 0, w, h).data;
    for (let i = 0; i < w * h; i++) pixels[f * w * h + i] = !solid && px[i * 4 + 3] < 128 ? 0 : nearest(px[i * 4], px[i * 4 + 1], px[i * 4 + 2]);
  }
  return keep(art, pixels);
}
var keep = (art, pixels) => {
  const out = { pixels };
  cache.set(art, out);
  return out;
};
function drawKeys({ w, h, frames, scale, solid, draw }, keys) {
  const FINE = 4, first = solid ? 0 : 1;
  const pixels = new Uint8Array(w * h * frames);
  const known = new Map(keys.map((k, i) => {
    const [r, g, b] = hexToRgb(k);
    return [r << 16 | g << 8 | b, i + first];
  }));
  const canvas = document.createElement("canvas");
  canvas.width = w * FINE;
  canvas.height = h * FINE;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  const votes = new Uint8Array(17);
  for (let f = 0; f < frames; f++) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, w * FINE, h * FINE);
    ctx.scale(FINE / scale, FINE / scale);
    ctx.save();
    draw(ctx, f);
    ctx.restore();
    const px = ctx.getImageData(0, 0, w * FINE, h * FINE).data;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      votes.fill(0);
      for (let j = 0; j < FINE * FINE; j++) {
        const at = ((y * FINE + (j >> 2)) * w * FINE + x * FINE + (j & 3)) * 4;
        const i = px[at + 3] === 255 ? known.get(px[at] << 16 | px[at + 1] << 8 | px[at + 2]) : void 0;
        if (i !== void 0) votes[i]++;
        else if (!solid && px[at + 3] < 128) votes[0]++;
      }
      pixels[(f * h + y) * w + x] = votes.indexOf(Math.max(...votes));
    }
  }
  return pixels;
}
function artFrame(art, frame2, theme) {
  const drawn3 = drawArt(art);
  if (!shown.has(art)) shown.set(art, {});
  const list = shown.get(art)[theme] ??= [];
  const old = list[frame2];
  if (old) return old;
  const canvas = document.createElement("canvas");
  canvas.width = art.w;
  canvas.height = art.h;
  const ctx = canvas.getContext("2d");
  const out = ctx.createImageData(art.w, art.h);
  const colors = art.colors.map((c) => hexToRgb(c[theme === "day" ? 0 : 1]));
  const from = frame2 * art.w * art.h;
  for (let i = 0; i < art.w * art.h; i++) {
    const c = colors[drawn3.pixels[from + i] - (art.solid ? 0 : 1)];
    if (c) out.data.set([...c, 255], i * 4);
  }
  ctx.putImageData(out, 0, 0);
  return list[frame2] = canvas;
}

// ../../app/src/gauge/render.ts
var rad2 = (deg) => deg * Math.PI / 180;
var newCanvas = () => {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = SIZE;
  return [canvas, canvas.getContext("2d", { willReadFrequently: true })];
};
function band(ctx, r0, r1, from, to, [cx, cy] = [C2, C2]) {
  if (to === from) return;
  if (to < from) [from, to] = [to, from];
  ctx.beginPath();
  ctx.arc(cx, cy, r1, rad2(from), rad2(to));
  ctx.arc(cx, cy, r0, rad2(to), rad2(from), true);
  ctx.closePath();
  ctx.fill();
}
function mix(a, b, share) {
  const [x, y] = [hexToRgb(a), hexToRgb(b)];
  return `rgb(${x.map((v, i) => Math.round(v + (y[i] - v) * share)).join(",")})`;
}
function bar2(ctx, r0, r1, start2, sweep, share, look = {}, center, begin = 0, end = 1) {
  const dir = Math.sign(sweep);
  if (look.marker) {
    const mid = start2 + sweep * share;
    band(ctx, r0 - 5, r1 + 3, mid - look.marker / 2, mid + look.marker / 2, center);
  } else if (look.segments) {
    const each = sweep / look.segments;
    const gap = (look.gap ?? 0) / 2 * dir;
    for (let i = Math.max(0, Math.ceil(begin * look.segments - 0.5)); i < Math.min(Math.round(share * look.segments), end < 1 ? Math.ceil(end * look.segments - 0.5) : Infinity); i++)
      band(ctx, r0, r1, start2 + each * i + gap, start2 + each * (i + 1) - gap, center);
  } else if (Math.min(share, end) > begin) {
    band(ctx, r0, r1, start2 + sweep * begin, start2 + sweep * Math.min(share, end), center);
  }
}
function baseline(ctx, y) {
  return y + ctx.measureText("0").actualBoundingBoxAscent / 2;
}
function label(ctx, font, text, x, y, size, edged = false) {
  ctx.font = fontSpec(font, size);
  ctx.textAlign = "center";
  if (edged) ctx.strokeText(text, x, baseline(ctx, y));
  else ctx.fillText(text, x, baseline(ctx, y));
}
function drawFace(ctx, s, theme, image) {
  ctx.fillStyle = s.colors[theme].face;
  ctx.fillRect(0, 0, SIZE, SIZE);
  if (!image) return;
  ctx.drawImage(image, 0, 0, SIZE, SIZE);
  const dim = s.imageDim / 100;
  const [r, g, b] = theme === "night" ? [0, 0, 0] : hexToRgb(s.colors.day.face);
  ctx.fillStyle = `rgba(${r},${g},${b},${theme === "night" ? 1 - (1 - dim) * 0.4 : dim})`;
  ctx.fillRect(0, 0, SIZE, SIZE);
}
function drawStatics(ctx, layout, p, theme) {
  for (const part of layout.statics) {
    ctx.fillStyle = ctx.strokeStyle = "own" in part && part.own?.[theme] || p[part.color];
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
      words3(ctx, part, part.own?.[theme] ?? p[part.color], theme);
    }
  }
  ctx.globalAlpha = 1;
}
function drawOver(layout, p, theme, plain) {
  const [, ctx] = newCanvas();
  drawStatics(ctx, layout, p, theme);
  const px = ctx.getImageData(0, 0, SIZE, SIZE), d = px.data;
  for (let i = 0; i < d.length; i += 4) {
    const a = d[i + 3];
    if (a < 110) {
      d[i] = plain.data[i];
      d[i + 1] = plain.data[i + 1];
      d[i + 2] = plain.data[i + 2];
    }
    d[i + 3] = a < 72 ? 0 : 255;
  }
  return px;
}
var words3 = (ctx, part, color, theme) => {
  if (part.outline) edge(ctx, part.outline, part.edge?.[theme], () => label(ctx, part.font, part.text, part.x, part.y, part.size, true));
  ctx.fillStyle = color;
  label(ctx, part.font, part.text, part.x, part.y, part.size);
};
function edge(ctx, pad, color = "#000000", draw) {
  ctx.strokeStyle = color;
  ctx.lineWidth = pad * 2 - 2;
  ctx.lineJoin = "round";
  draw();
}
var worn = ({ art, looks: looks2 }, held) => looks2.find((l) => isThere(l.show, held))?.art ?? art;
var paper;
function drawPointer(ctx, part, value, held, theme) {
  paper ??= newCanvas()[1];
  const p = paper, size = part.art.scale;
  const turn2 = Math.round((valueToAngle(value, part.min, part.max, part.start, part.sweep) + 90) * 4) / 4;
  p.setTransform(1, 0, 0, 1, 0, 0);
  p.globalCompositeOperation = "source-over";
  p.clearRect(0, 0, SIZE, SIZE);
  p.imageSmoothingEnabled = true;
  p.translate(part.center[0] + 0.5, part.center[1] + 0.5);
  p.rotate(rad2(turn2));
  p.drawImage(artFrame(worn(part, held), 0, theme), -part.pivot.x * size, -part.pivot.y * size, part.art.w * size, part.art.h * size);
  if (part.reveal) {
    p.setTransform(1, 0, 0, 1, 0, 0);
    p.globalCompositeOperation = "source-atop";
    p.drawImage(artFrame(worn(part.reveal, held), 0, theme), part.reveal.x, part.reveal.y);
  }
  ctx.drawImage(p.canvas, 0, 0);
}
function drawDots(ctx, dots, color, motion) {
  ctx.fillStyle = ctx.strokeStyle = color;
  for (const d of dots) {
    if (!d.alpha) continue;
    ctx.globalAlpha = d.alpha;
    if (motion === "rain") {
      for (let y = 0; y <= d.r; y += 12) ctx.fillRect(d.x - y / 12, d.y + y, 2, Math.min(12, d.r + 1 - y));
      continue;
    }
    if (motion === "ripple") {
      const out = Math.sqrt(d.r * d.r + d.r), hole = Math.sqrt(Math.max(0, d.r * d.r - 5 * d.r));
      ctx.lineWidth = out - hole;
      ctx.beginPath();
      ctx.arc(d.x + 0.5, d.y + 0.5, (out + hole) / 2, 0, Math.PI * 2);
      ctx.stroke();
      continue;
    }
    ctx.beginPath();
    ctx.arc(d.x + 0.5, d.y + 0.5, d.r + 0.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}
function drawLiquid(ctx, level, wave, time, color) {
  const { front, rear } = surfacesAt(level, wave, time);
  for (const [line2, c] of [[rear, mix("#000000", color, 13 / 32)], [front, color]]) {
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.moveTo(0, SIZE);
    for (let x = 0; x < SIZE; x++) ctx.lineTo(x + 0.5, line2[x]);
    ctx.lineTo(SIZE, line2[SIZE - 1]);
    ctx.lineTo(SIZE, SIZE);
    ctx.fill();
  }
}
function drawLive(ctx, layout, p, theme, frames, moving) {
  const time = moving?.time ?? 0;
  for (const part of layout.live) {
    const f = frames[part.reading];
    const held = moving ? moving.held[part.reading] : f.value;
    if (part.show || part.flash) {
      const there = isThere(part.show, held);
      if (!there || !flashOn(part.flash, time)) continue;
    }
    const warn = f.alerts.high || f.alerts.low;
    const colorOf = (m, own2) => part.ranges && m.range !== null ? part.ranges[m.range]?.color[theme] ?? own2 : m.warn ? p.warn : own2;
    const now = (v) => ({ warn, range: "min" in part ? rangeAt(part.ranges, v, part) : null });
    if (part.type === "needle") {
      const v = f.value === null ? part.min : f.shown;
      const angle = valueToAngle(v, part.min, part.max, part.start, part.sweep);
      ctx.save();
      ctx.translate(...part.center);
      ctx.rotate(rad2(angle));
      ctx.fillStyle = colorOf(now(f.value), part.own?.[theme] ?? p.live);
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
      const color = part.own?.[theme] ?? p.live;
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
          ctx.fillStyle = x.color[theme];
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
      const own2 = part.own?.[theme] ?? p.number;
      ctx.fillStyle = part.fixed ? own2 : colorOf(now(f.value === null ? null : Number(text)), own2);
      ctx.font = fontSpec(part.font, part.size);
      ctx.textAlign = "center";
      const y = baseline(ctx, part.y);
      const each = (draw) => {
        let x = part.x - textWidth(text, part.size, part.font) / 2;
        for (const ch of text) {
          const w = charWidth(ch, part.size, part.font);
          draw(ch, x + w / 2);
          x += w;
        }
      };
      if (part.outline) edge(ctx, part.outline, part.edge?.[theme], () => each((ch, x) => ctx.strokeText(ch, x, y)));
      each((ch, x) => ctx.fillText(ch, x, y));
    } else if (part.type === "alert") {
      if (part.above !== void 0 ? !f.alerts.high : !f.alerts.low) continue;
      words3(ctx, part, part.own?.[theme] ?? p.warn, theme);
    } else if (part.type === "nodata") {
      if (f.value === null) words3(ctx, part, part.own?.[theme] ?? p.warn, theme);
    } else if (f.value === null) {
      continue;
    } else if (part.type === "label") {
      words3(ctx, part, part.own?.[theme] ?? p.marks, theme);
    } else if (part.type === "sprite") {
      const { travel } = part, art = worn(part, held);
      const at = part.fps ? Math.floor(time * part.fps) / part.fps : time;
      const way2 = travel ? at % travel.seconds / travel.seconds : 0;
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(
        artFrame(art, frameAt(part, f.value, time), theme),
        Math.round(part.x + ((travel?.x ?? part.x) - part.x) * way2),
        Math.round(part.y + ((travel?.y ?? part.y) - part.y) * way2),
        art.w * art.scale,
        art.h * art.scale
      );
    } else if (part.type === "pointer") {
      drawPointer(ctx, part, f.shown, held, theme);
    } else if (part.type === "fill") {
      const level = part.bottom - Math.min(1, Math.max(0, (f.shown - part.min) / (part.max - part.min))) * (part.bottom - part.top);
      const color = (warn ? part.warnColor : part.own)[theme];
      drawLiquid(ctx, level, part.wave, time, color);
      drawDots(ctx, dotsAt("rise", part.bubbles, time, 0, 0, { surface: level, wave: part.wave }), mix(color, "#FFFFFF", 11 / 32));
    } else if (part.type === "particles") {
      drawDots(ctx, dotsAt(part.motion, part.count, time, part.x, part.y, { reach: part.reach }), part.own[theme], part.motion);
    }
  }
}
var GaugePainter = class {
  fixed;
  /** What is drawn on the face, when something moves behind it. */
  over = null;
  layout;
  palette;
  theme;
  moving = { time: 0, held: [] };
  /** One for each reading, or two parts could change at different values. */
  gaps = [];
  constructor(scene, theme, image) {
    const [canvas, ctx] = newCanvas();
    this.fixed = canvas;
    this.layout = buildLayout(scene);
    this.palette = scene.colors[theme];
    this.theme = theme;
    const { live: live2, backdrops = [], base: base2, clips = [] } = this.layout;
    const widen = (reading2, all4) => {
      for (const { show } of all4) this.gaps[reading2] = Math.max(this.gaps[reading2] ?? 0, show?.gap ?? 0);
    };
    for (const p of [...live2, ...clips]) widen(p.reading, [p, ..."looks" in p ? p.looks : [], ..."reveal" in p && p.reveal ? p.reveal.looks : []]);
    for (const b of backdrops) widen(0, [b, ...b.looks]);
    if (base2) widen(0, base2.looks);
    drawFace(ctx, scene, theme, image);
    drawStatics(ctx, this.layout, this.palette, theme);
    if (!clips.length) return;
    const [over, top] = newCanvas();
    top.putImageData(drawOver(this.layout, this.palette, theme, ctx.getImageData(0, 0, SIZE, SIZE)), 0, 0);
    this.over = over;
  }
  /** `time` is in seconds, for animated faces. */
  paint(ctx, frames, time = 0) {
    const m = this.moving;
    m.time = time;
    ctx.drawImage(this.fixed, 0, 0);
    m.held = frames.map((f, i) => hold(m.held[i] ?? null, f.value, this.gaps[i] ?? 0));
    const backdrop = this.layout.backdrops?.find((b) => isThere(b.show, m.held[0]));
    const behind = backdrop ?? this.layout.base;
    if (behind) ctx.drawImage(artFrame(worn(behind, m.held[0]), 0, this.theme), 0, 0);
    if (this.over) {
      drawLive(ctx, { statics: [], live: this.layout.clips }, this.palette, this.theme, frames, m);
      for (const c of this.layout.clips) if (frames[c.reading].value !== null && isThere(c.show, m.held[c.reading])) {
        const x = Math.max(0, c.x), y = Math.max(0, c.y), w = Math.min(SIZE, c.x + c.art.w * c.art.scale) - x, h = Math.min(SIZE, c.y + c.art.h * c.art.scale) - y;
        if (w > 0 && h > 0) ctx.drawImage(this.over, x, y, w, h, x, y, w, h);
      }
    }
    drawLive(ctx, this.layout, this.palette, this.theme, frames, m);
    const px = ctx.getImageData(0, 0, SIZE, SIZE);
    toScreenColors(px.data);
    ctx.putImageData(px, 0, 0);
  }
};

// gauge.js
var calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
var REST = { boost: 14.2, rpm: 4200, speed: 62, oil_pressure: 58, fuel_pressure: 52, lambda: 12.4, coolant_temp: 194, battery: 14.1, oil_temp: 215, intake_temp: 95, fuel_level: 62 };
var REV = { boost: 11, rpm: 2600, speed: 60, oil_pressure: 22 };
var clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
var ease = (t) => t * t * (3 - 2 * t);
var build = (face3, picks = []) => face3.build(fill(ownOf(face3), picks.map((source) => source ? { source } : null)));
var Gauge = class {
  constructor(canvas, scene, theme = "day") {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.theme = theme;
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
    this.painter = scene.kind === "animated" ? new GaugePainter(scene, this.theme, null) : null;
    this.drawn = 0;
    this.still = stillValue(scene);
  }
  /** `values` by reading. Draws only when something changed. */
  draw(values) {
    const size = Math.min(960, Math.round(this.canvas.clientWidth * Math.min(devicePixelRatio, 2)));
    if (!size) return;
    const palette3 = this.scene.colors[this.theme];
    if (size !== this.size) {
      this.size = this.canvas.width = this.canvas.height = this.back.width = this.back.height = size;
      const b = this.back.getContext("2d");
      b.scale(size / 480, size / 480);
      drawFace(b, this.scene, this.theme, null);
      drawStatics(b, this.layout, palette3, this.theme);
      this.ctx.scale(size / 480, size / 480);
      this.last = "";
    }
    const frames = this.readings.map((r) => {
      if (values[r.source] === null) return { shown: r.min, value: null, alerts: { high: false, low: false } };
      const v = clamp(values[r.source], r.min, r.max);
      return { shown: v, value: v, alerts: { high: r.warnHigh !== null && v >= r.warnHigh, low: r.warnLow !== null && v <= r.warnLow } };
    });
    const now = frames.map((f) => f.value?.toFixed(3)).join();
    const time = this.painter && !calm ? performance.now() / 1e3 : 0;
    if (now === this.last && (!this.painter || calm || time - this.drawn < 0.032)) return;
    this.last = now;
    this.drawn = time;
    if (this.painter) {
      this.screen ??= Object.assign(document.createElement("canvas"), { width: 480, height: 480 }).getContext("2d", { willReadFrequently: true });
      this.painter.paint(this.screen, frames, time);
      this.ctx.drawImage(this.screen.canvas, 0, 0, 480, 480);
      return;
    }
    this.ctx.drawImage(this.back, 0, 0, 480, 480);
    drawLive(this.ctx, this.layout, palette3, this.theme, frames);
  }
  /** Lowest to highest and back to `to`, the way a car's gauges sweep when it is switched on. */
  sweep(now, to = REST, extra = 0) {
    if (this.started === null) return this.at(() => 0);
    const t = (now - this.started) / (this.painter ? 5e3 : 1e3);
    const up = ease(clamp(t / 0.75)), down = ease(clamp((t - 0.85) / 0.8));
    this.draw(this.at((r, rest) => t < 0.85 ? up : 1 + (rest - 1) * down, to, extra));
  }
  at(share, to = REST, extra = 0) {
    const out = {};
    for (const r of this.readings) {
      const rest = (clamp((this.still ?? to[r.source]) + extra * (REV[r.source] ?? 0), r.min, r.max) - r.min) / (r.max - r.min);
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

// how.js
var $ = (id) => document.getElementById(id);
var all3 = (s) => [...document.querySelectorAll(s)];
await Promise.allSettled(FONTS.map((f) => document.fonts.load(fontSpec(f.id, 40), "0AZ")));
var face2 = (c, f, source) => build(GALLERY.find((x) => x.id === c).faces.find((x) => x.id === f), [source]);
var mine = () => ({ ...face2("digital", "segments"), colors: colorSet("cream") });
var start = (g) => {
  g.started = calm ? -1e9 : performance.now();
  g.last = "";
};
var story = document.querySelector(".story");
var pin = document.querySelector(".pin");
var rows = all3(".steps li");
var screens = all3(".phone img");
var phone = document.querySelector(".phone");
var unit = new Gauge($("unit"), mine());
var fly = new Gauge($("fly"), mine());
var COLORS = ["#ffd028", "#ff6e00", "#38b6ff", "#30f090"];
var step = -1;
var live = false;
function say2(lines) {
  const g = unit, size = Math.min(960, Math.round(g.canvas.clientWidth * Math.min(devicePixelRatio, 2))), id = `${size}${lines.join()}`;
  if (g.last === id) return;
  g.size = 0;
  g.last = id;
  g.canvas.width = g.canvas.height = size;
  const c = g.ctx;
  c.scale(size / 480, size / 480);
  c.fillStyle = "#000";
  c.fillRect(0, 0, 480, 480);
  c.fillStyle = "#fff";
  c.textAlign = "center";
  c.textBaseline = "middle";
  for (const [text, y, px] of lines) {
    c.font = `600 ${px}px "Barlow Condensed"`;
    c.fillText(text, 240, y);
  }
}
function tell(now) {
  const r = story.getBoundingClientRect(), p = clamp(-r.top / (r.height - innerHeight)) * 4;
  const n = Math.min(3, Math.floor(p));
  if (n !== step) {
    step = n;
    rows.forEach((x, i) => x.classList.toggle("on", i === n));
    document.documentElement.style.setProperty("--bg", COLORS[n]);
  }
  const t = p - 3, sent = t > 0.5, shot = n === 3 ? sent ? 3 : 1 : n;
  screens.forEach((x, i) => x.classList.toggle("on", i === shot));
  if (sent !== live) {
    live = sent;
    if (sent) start(unit);
  }
  if (n < 2) say2([["Open the app", 212, 52], ["to set me up", 268, 52]]);
  else if (n === 2) say2([["Code", 176, 44], ["418206", 262, 128]]);
  else if (!sent) say2([]);
  else unit.sweep(now, REST);
  const go = clamp((t - 0.06) / 0.4), f = $("fly");
  f.style.opacity = go > 0 && go < 1 ? Math.min(1, go * 8, (1 - go) * 8) : 0;
  if (go > 0 && go < 1) {
    const at = pin.getBoundingClientRect(), a = phone.getBoundingClientRect(), b = unit.canvas.getBoundingClientRect(), e = ease(go), w = f.clientWidth;
    const x = a.left + a.width / 2 + (b.left + b.width / 2 - a.left - a.width / 2) * e, y = a.top + a.height * 0.31 + (b.top + b.height / 2 - a.top - a.height * 0.31) * e - Math.sin(Math.PI * e) * 60;
    f.style.transform = `translate(${x - at.left - w / 2}px,${y - at.top - w / 2}px) scale(${1 + e * 0.9})`;
    fly.draw(REST);
  }
}
var WAYS = {
  sensor: { color: "#b01408", scene: () => face2("digital", "solid"), text: "Boost, oil pressure, fuel pressure and a wideband\u2019s AFR come from sensors with a 0-5 V output, wired to the gauge. In the app you say which sensor it is, or what each voltage means." },
  car: { color: "#1f6cd0", scene: () => face2("tach", "segments"), text: "Speed, RPM and coolant can come from the car\u2019s OBD2 plug, if your car offers them. The gauge only asks for current readings. It cannot clear codes or change anything in the car." },
  power: { color: "#d86a00", scene: () => face2("digital", "solid", "battery"), text: "A fused 12 volt wire that is live with the key on. The gauge starts with the car and is fully off when the car is off." }
};
var NODES = {
  // x, y, width, height, words. The board sits right behind the screen. The first set is for wide screens, the second for phones.
  wide: { size: [900, 520], sensor: [120, 80, 230, 104, "Sensors", "0-5 V"], car: [120, 260, 230, 104, "OBD2 plug", "data only"], power: [120, 440, 230, 104, "12 V wire", "on with the key"], board: [585, 260, 370, 236], label: [491, 252], gauge: [735, 260, 300] },
  tall: { size: [440, 660], sensor: [76, 60, 136, 100, "Sensors", "0-5 V"], car: [220, 60, 136, 100, "OBD2 plug", "data only"], power: [364, 60, 136, 100, "12 V wire", "with the key"], board: [220, 390, 270, 260], label: [220, 300], gauge: [220, 500, 290] }
};
var svg = document.querySelector(".plan svg");
var fed = new Gauge($("fed"), WAYS.sensor.scene());
var way = "sensor";
var shape = "";
function plan() {
  const kind = innerWidth > 760 ? "wide" : "tall";
  if (kind !== shape) {
    shape = kind;
    const N = NODES[kind], [w, h] = N.size, [bx, by, bw, bh] = N.board, [lx, ly] = N.label, [gx, gy, gs] = N.gauge;
    const path2 = (id) => {
      const [x, y, nw, nh] = N[id], i = ["sensor", "car", "power"].indexOf(id) - 1;
      if (kind === "wide") {
        const a2 = x + nw / 2, b2 = bx - bw / 2, m2 = (a2 + b2) / 2, end2 = by + i * 50;
        return `M${a2} ${y}C${m2} ${y} ${m2} ${end2} ${b2} ${end2}`;
      }
      const a = y + nh / 2, b = by - bh / 2, m = (a + b) / 2, end = bx + i * 60;
      return `M${x} ${a}C${x} ${m} ${end} ${m} ${end} ${b}`;
    };
    const node = (id) => {
      const [x, y, nw, nh, a, b] = N[id];
      return `<g class="node" data-node="${id}"><rect x="${x - nw / 2}" y="${y - nh / 2}" width="${nw}" height="${nh}" rx="8"/><text x="${x}" y="${y - 4}">${a}</text><text class="sm" x="${x}" y="${y + 24}">${b}</text></g>`;
    };
    svg.setAttribute("viewBox", `0 0 ${w} ${h}`);
    svg.innerHTML = Object.keys(WAYS).map((id) => `<path class="wire" d="${path2(id)}"/><path class="run" data-run="${id}" d="${path2(id)}"/>`).join("") + `<g class="pcb"><rect x="${bx - bw / 2}" y="${by - bh / 2}" width="${bw}" height="${bh}" rx="10"/>${[[-1, -1], [-1, 1], [1, -1], [1, 1]].map(([i, j]) => `<circle cx="${bx + i * (bw / 2 - 16)}" cy="${by + j * (bh / 2 - 16)}" r="6"/>`).join("")}<text x="${lx}" y="${ly}">Circuit board</text><text class="sm" x="${lx}" y="${ly + 27}">behind the screen</text></g><circle cx="${gx}" cy="${gy}" r="${gs / 2 + 9}" fill="#1a1a1a"/>` + Object.keys(WAYS).map(node).join("");
    const c = $("fed").style;
    c.left = `${gx / w * 100}%`;
    c.top = `${gy / h * 100}%`;
    c.width = `${gs / w * 100}%`;
  }
  const { color, text } = WAYS[way];
  svg.style.setProperty("--c", color);
  for (const p of svg.querySelectorAll(".run")) {
    p.style.stroke = color;
    if (p.dataset.run) p.classList.toggle("on", p.dataset.run === way);
  }
  for (const g of svg.querySelectorAll(".node")) g.classList.toggle("on", g.dataset.node === way);
  for (const b of all3(".ways button")) b.setAttribute("aria-pressed", b.dataset.way === way);
  $("says").textContent = text;
}
for (const b of all3(".ways button")) b.onclick = () => {
  way = b.dataset.way;
  fed.use(WAYS[way].scene());
  start(fed);
  plan();
};
addEventListener("resize", plan);
plan();
var lost2 = new Gauge($("lost"), face2("combo", "white", "oil_pressure"));
var near = (el) => {
  const r = el.getBoundingClientRect();
  return r.bottom > -50 && r.top < innerHeight + 50;
};
var met = false;
function frame(now) {
  requestAnimationFrame(frame);
  if (near(story)) tell(now);
  if (near(fed.canvas)) {
    if (!met) {
      met = true;
      start(fed);
    }
    fed.sweep(now, REST);
  }
  if (near(lost2.canvas)) {
    const t = now / 1e3 % 6;
    lost2.draw({ oil_pressure: calm || t > 3 ? null : 56 + Math.sin(t * 2.1) * 5 });
  }
}
requestAnimationFrame(frame);
