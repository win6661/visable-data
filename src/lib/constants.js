// 时间统一按 UTC 算术处理：数据中的时间是“服务器时钟”的无时区字符串，
// 这样无论浏览器位于哪个时区，显示出来的都是数据里的钟点。
export const START_MS = Date.UTC(2020, 3, 6, 0, 0, 0);
export const SLOT_MS = 5 * 60 * 1000;
export const SLOT_COUNT = 1441; // 2020-04-06 00:00 .. 2020-04-11 00:00
export const LAST_SLOT = 1440;
export const DEFAULT_RANGE = [679, 1008]; // 04/08 08:35 .. 04/09 12:00（均含）
export const BASELINE_END = 672; // 04/08 08:00 之前
export const BASELINE_HOURS = 56;
export const DEFAULT_PAIR = [3, 11, 19, 8, 7, 13, 1];

export const NAMES = [
  'Palace Hills',
  'Northwest',
  'Old Town',
  'Safe Town',
  'Southwest',
  'Downtown',
  'Wilson Forest',
  'Scenic Vista',
  'Broadview',
  'Chapparal',
  'Terrapin Springs',
  'Pepper Mill',
  'Cheddarford',
  'Easton',
  'Weston',
  'Southton',
  'Oak Willow',
  'East Parton',
  'West Parton',
];

export const EVENTS = [
  { slot: 174.6, label: '4/6 14:33 小震', quake: true },
  { slot: 679, label: '4/8 08:35 主震', quake: true },
  { slot: 1008, label: '4/9 12:00 开始修复', quake: false },
  { slot: 1044, label: '4/9 15:00 余震', quake: true },
];

function hex2rgb(h) {
  const v = h.replace('#', '');
  return [0, 2, 4].map((i) => parseInt(v.slice(i, i + 2), 16));
}

function rgb2hex(rgb) {
  return '#' + rgb.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
}

export function ramp(anchors, n) {
  const out = [];
  for (let i = 0; i < n; i += 1) {
    const t = (i / (n - 1)) * (anchors.length - 1);
    const k = Math.min(Math.floor(t), anchors.length - 2);
    const f = t - k;
    const a = hex2rgb(anchors[k]);
    const b = hex2rgb(anchors[k + 1]);
    out.push(rgb2hex(a.map((v, j) => v + (b[j] - v) * f)));
  }
  return out;
}

export const RED = ramp(
  ['#fff5f0', '#fee0d2', '#fcbba1', '#fc9272', '#fb6a4a', '#de2d26', '#a50f15'],
  11,
);
export const DIV = [
  '#08306b',
  '#14488a',
  '#2f6cad',
  '#6f9dc6',
  '#bfd4e4',
  '#f2f1ee',
  '#f7c9be',
  '#ef8d77',
  '#dd5b45',
  '#b02a1b',
  '#78090d',
];
export const CNT_RAMP = ['#f6f8fa', '#dde7ef', '#b9cfdf', '#8aaec6', '#5d86a3', '#33597a', '#1c3a54'];
export const GRAY_NA = '#d9d7d0';
export const INK = '#1d1d1d';
export const MUTED = '#6d6d6d';
export const FAINT = '#9a9a9a';
export const ACCENT = '#2b6cb0';

export function clamp(v, a, b) {
  return Math.max(a, Math.min(b, v));
}

export function slotToDate(slot) {
  return new Date(START_MS + slot * SLOT_MS);
}

/** 与 Python 原型一致的显示格式：YYYY-MM-DD HH:MM（按 UTC 取钟点）。 */
export function stamp(slot) {
  const d = slotToDate(slot);
  return d.toISOString().slice(0, 16).replace('T', ' ');
}

export function shortStamp(slot) {
  return stamp(slot).slice(5, 16);
}

/** 5 分钟时间：MM/DD HH:MM */
export function dayTime(slot) {
  return stamp(slot).slice(5, 16).replace('-', '/');
}

export function parseStampInput(value) {
  if (!value) return NaN;
  const text = value.length === 16 ? `${value}:00Z` : `${value}Z`;
  const ms = Date.parse(text);
  if (!Number.isFinite(ms)) return NaN;
  return (ms - START_MS) / SLOT_MS;
}

export function slotToInput(slot) {
  return stamp(slot).replace(' ', 'T');
}

export function quantile(values, p) {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = (sorted.length - 1) * p;
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (idx - lo);
}

export function darken(hex, f) {
  return rgb2hex(hex2rgb(hex).map((v) => v * f));
}

export function sum(values) {
  let total = 0;
  for (const v of values) total += v;
  return total;
}
