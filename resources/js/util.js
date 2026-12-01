// 通用常量与日期/时间工具
export const START_HOUR = 8;
export const END_HOUR = 24;
export const ROW_H = 44;
export const SNAP = 30; // 分钟粒度
export const TOTAL_MIN = (END_HOUR - START_HOUR) * 60;

const WEEK_CN = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

export function pad2(n) {
  return String(n).padStart(2, '0');
}

export function dateKey(d) {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

export function parseKey(key) {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(d, n) {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  x.setDate(x.getDate() + n);
  return x;
}

// 周一为一周起点
export function mondayOf(d) {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const offset = (x.getDay() + 6) % 7;
  return addDays(x, -offset);
}

export function toMin(hm) {
  const [h, m] = hm.split(':').map(Number);
  return h * 60 + m;
}

export function fmtMin(min) {
  return `${pad2(Math.floor(min / 60))}:${pad2(min % 60)}`;
}

export function fmtDuration(min) {
  const h = Math.floor(min / 60);
  const m = min % 60;
  if (h && m) return `${h}小时${m}分`;
  if (h) return `${h}小时`;
  return `${m}分钟`;
}

export function weekLabel(dateStr) {
  return WEEK_CN[parseKey(dateStr).getDay()];
}

export function fmtMD(d) {
  return `${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

export function fmtFullDate(dateStr) {
  return `${dateStr} ${weekLabel(dateStr)}`;
}

export function uid(prefix = 'l') {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function clamp(v, min, max) {
  return Math.min(max, Math.max(min, v));
}

// 按日期聚合：当天总分钟数 + 出现的标签 id（保持首次出现顺序）
export function groupLogsByDate(logs) {
  const map = new Map();
  for (const log of logs) {
    const dur = toMin(log.end) - toMin(log.start);
    let rec = map.get(log.date);
    if (!rec) {
      rec = { min: 0, tagIds: [] };
      map.set(log.date, rec);
    }
    rec.min += Math.max(0, dur);
    const tid = log.tagId || '';
    if (!rec.tagIds.includes(tid)) rec.tagIds.push(tid);
  }
  return map;
}

// 计算范围（周 / 月）的起止日期 key，ref 为该范围内的任意一天
export function rangeOf(mode, ref) {
  if (mode === 'month') {
    const start = new Date(ref.getFullYear(), ref.getMonth(), 1);
    const end = new Date(ref.getFullYear(), ref.getMonth() + 1, 0);
    return [dateKey(start), dateKey(end)];
  }
  const start = mondayOf(ref);
  return [dateKey(start), dateKey(addDays(start, 6))];
}

// 按日期 + 开始时间升序
export function sortLogsAsc(logs) {
  return [...logs].sort((a, b) => {
    if (a.date !== b.date) return a.date < b.date ? -1 : 1;
    return toMin(a.start) - toMin(b.start);
  });
}

// CSV 字段转义：含逗号 / 引号 / 换行时用双引号包裹
export function csvCell(value) {
  const text = value == null ? '' : String(value);
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

// 查找与指定时间段重叠的日志（同一天、排除自身），无冲突返回 null
export function findConflict(logs, date, start, end, excludeId) {
  const s = toMin(start);
  const e = toMin(end);
  for (const log of logs) {
    if (log.date !== date) continue;
    if (excludeId && log.id === excludeId) continue;
    if (toMin(log.start) < e && s < toMin(log.end)) return log;
  }
  return null;
}
