import { stamp } from './constants.js';

export const numberFormat = new Intl.NumberFormat('zh-CN');

export function fmtInt(v) {
  return v === null || v === undefined || Number.isNaN(v) ? '—' : numberFormat.format(v);
}

export function fmtFixed(v, d = 2) {
  return v === null || v === undefined || Number.isNaN(v) ? '—' : Number(v).toFixed(d);
}

export function fmtSigned(v, d = 2) {
  if (v === null || v === undefined || Number.isNaN(v)) return '—';
  return `${v > 0 ? '+' : ''}${Number(v).toFixed(d)}`;
}

export function fmtDurationMinutes(minutes) {
  if (minutes === null || minutes === undefined || Number.isNaN(minutes)) return '—';
  if (minutes < 60) return `${Math.round(minutes)} 分钟`;
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  return `${h} 小时${m ? ` ${m} 分钟` : ''}`;
}

export function fmtStampSlot(slot) {
  return stamp(slot);
}
