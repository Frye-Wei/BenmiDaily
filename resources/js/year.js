// 年视图：12 个迷你月历热力格 + 年度汇总（总时长 / 记录天数 / 标签占比）
import { dateKey, addDays, mondayOf, groupLogsByDate, toMin } from './util.js';

const DOW = ['一', '二', '三', '四', '五', '六', '日'];
const NO_TAG_COLOR = '#94A3B8';

function el(tag, cls, text) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text != null) node.textContent = text;
  return node;
}

function hourText(min) {
  if (!min) return '0h';
  const h = Math.round((min / 60) * 10) / 10;
  return Number.isInteger(h) ? `${h}h` : `${h.toFixed(1)}h`;
}

// 热力分档：无记录 / <2h / 2–6h / >6h
function heatClass(min) {
  if (!min) return '';
  if (min < 120) return 'h1';
  if (min <= 360) return 'h2';
  return 'h3';
}

function statBlock(label, value) {
  const box = el('div', 'ystat');
  box.appendChild(el('div', 'lbl', label));
  box.appendChild(el('div', 'val', value));
  return box;
}

function miniCard(year, month, byDay, todayKey, onOpenDay) {
  const card = el('div', 'ycard');
  card.appendChild(el('div', 'ycard-title', `${month + 1}月`));

  const dow = el('div', 'ydow');
  DOW.forEach((t) => dow.appendChild(el('span', 'ydow-c', t)));
  card.appendChild(dow);

  const wrap = el('div', 'ygrid');
  const start = mondayOf(new Date(year, month, 1));
  for (let i = 0; i < 42; i++) {
    const d = addDays(start, i);
    if (d.getMonth() !== month) {
      wrap.appendChild(el('span', 'yday blank'));
      continue;
    }

    const key = dateKey(d);
    const rec = byDay.get(key);
    const cell = el('span', `yday ${heatClass(rec ? rec.min : 0)}`.trim());
    if (key === todayKey) cell.classList.add('today');
    cell.textContent = String(d.getDate());
    cell.title = rec && rec.min
      ? `${month + 1}月${d.getDate()}日 · ${hourText(rec.min)}`
      : `${month + 1}月${d.getDate()}日 · 无记录`;
    cell.addEventListener('click', () => onOpenDay(key));
    wrap.appendChild(cell);
  }
  card.appendChild(wrap);
  return card;
}

export function createYearView({ container, getData, onRangeChange, onOpenDay }) {
  const now = new Date();
  let cursor = now.getFullYear();

  function render() {
    const data = getData();
    const year = cursor;
    const todayKey = dateKey(new Date());
    if (onRangeChange) onRangeChange(`${year}年`);

    const tagMap = new Map(data.tags.map((t) => [t.id, t]));
    const byDay = groupLogsByDate(data.logs);

    const daySet = new Set();
    let totalMin = 0;
    const tagMin = new Map();
    for (const log of data.logs) {
      if (!log.date.startsWith(`${year}-`)) continue;
      const dur = Math.max(0, toMin(log.end) - toMin(log.start));
      totalMin += dur;
      daySet.add(log.date);
      const tid = log.tagId || '';
      tagMin.set(tid, (tagMin.get(tid) || 0) + dur);
    }

    container.innerHTML = '';
    const root = el('div', 'year');

    const legend = el('div', 'year-legend');
    legend.appendChild(el('span', 'lg-text', '记录强度'));
    legend.appendChild(el('span', 'lg-text muted', '少'));
    ['h0', 'h1', 'h2', 'h3'].forEach((cls) => {
      legend.appendChild(el('i', `lg-swatch ${cls}`));
    });
    legend.appendChild(el('span', 'lg-text muted', '多'));
    root.appendChild(legend);

    const grid = el('div', 'year-grid');
    for (let m = 0; m < 12; m++) {
      grid.appendChild(miniCard(year, m, byDay, todayKey, onOpenDay));
    }
    root.appendChild(grid);

    const summary = el('div', 'year-summary');
    const stats = el('div', 'ysum-stats');
    stats.appendChild(statBlock('全年总时长', hourText(totalMin)));
    stats.appendChild(statBlock('记录天数', `${daySet.size} 天`));
    summary.appendChild(stats);

    const tagBox = el('div', 'ysum-tags');
    const rows = [...tagMin.entries()]
      .filter(([, min]) => min > 0)
      .sort((a, b) => b[1] - a[1]);

    if (!rows.length) {
      tagBox.appendChild(el('div', 'ysum-empty', '这一年还没有记录'));
    } else {
      tagBox.appendChild(el('div', 'ysum-sub', '按标签时长占比'));
      for (const [tid, min] of rows) {
        const tag = tagMap.get(tid);
        const color = tag ? tag.color : NO_TAG_COLOR;
        const name = tag ? tag.name : '未分类';
        const pct = totalMin ? Math.round((min / totalMin) * 100) : 0;

        const row = el('div', 'tagbar');
        const nameEl = el('div', 'tb-name');
        nameEl.title = name;
        const dot = el('i', 'tb-dot');
        dot.style.background = color;
        nameEl.appendChild(dot);
        nameEl.appendChild(document.createTextNode(name));

        const track = el('div', 'tb-track');
        const fill = el('div', 'tb-fill');
        fill.style.width = `${Math.max(2, (min / totalMin) * 100)}%`;
        fill.style.setProperty('--c', color);
        track.appendChild(fill);

        row.append(nameEl, track, el('div', 'tb-val', `${hourText(min)} · ${pct}%`));
        tagBox.appendChild(row);
      }
    }
    summary.appendChild(tagBox);
    root.appendChild(summary);
    container.appendChild(root);
  }

  return {
    render,
    refresh: render,
    goPrev() {
      cursor -= 1;
      render();
    },
    goNext() {
      cursor += 1;
      render();
    },
    goToday() {
      cursor = new Date().getFullYear();
      render();
    },
  };
}
