// 月视图：周一开头的 6×7 月历，显示标签色点与当天总时长，点击某天跳转周视图
import { dateKey, addDays, mondayOf, groupLogsByDate } from './util.js';

const DOW = ['周一', '周二', '周三', '周四', '周五', '周六', '周日'];
const NO_TAG_COLOR = '#94A3B8';

function el(tag, cls, text) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text != null) node.textContent = text;
  return node;
}

function hourText(min) {
  if (!min) return '';
  const h = Math.round((min / 60) * 10) / 10;
  return Number.isInteger(h) ? `${h}h` : `${h.toFixed(1)}h`;
}

export function createMonthView({ container, getData, onRangeChange, onOpenDay }) {
  const now = new Date();
  let cursor = new Date(now.getFullYear(), now.getMonth(), 1);

  function render() {
    const data = getData();
    const year = cursor.getFullYear();
    const month = cursor.getMonth();
    const todayKey = dateKey(new Date());
    if (onRangeChange) onRangeChange(`${year}年${month + 1}月`);

    const tagMap = new Map(data.tags.map((t) => [t.id, t]));
    const byDay = groupLogsByDate(data.logs);

    container.innerHTML = '';
    const root = el('div', 'month');

    const dow = el('div', 'month-dow');
    DOW.forEach((name) => dow.appendChild(el('div', 'mdow', name)));
    root.appendChild(dow);

    const grid = el('div', 'month-grid');
    const start = mondayOf(new Date(year, month, 1));
    for (let i = 0; i < 42; i++) {
      const d = addDays(start, i);
      const key = dateKey(d);
      const cell = el('div', 'mcell');
      if (d.getMonth() !== month) cell.classList.add('other');
      if (d.getDay() === 0 || d.getDay() === 6) cell.classList.add('weekend');
      if (key === todayKey) cell.classList.add('today');

      cell.appendChild(el('div', 'mdate', String(d.getDate())));

      const rec = byDay.get(key);
      const foot = el('div', 'mfoot');
      const dots = el('div', 'mdots');
      if (rec) {
        const colors = rec.tagIds.map((id) => {
          const tag = tagMap.get(id);
          return tag ? tag.color : NO_TAG_COLOR;
        });
        colors.slice(0, 3).forEach((color) => {
          const dot = el('span', 'mdot');
          dot.style.background = color;
          dots.appendChild(dot);
        });
        const extra = colors.length - 3;
        if (extra > 0) dots.appendChild(el('span', 'mmore', `+${extra}`));
      }
      foot.appendChild(dots);
      foot.appendChild(el('div', 'mdur', rec ? hourText(rec.min) : ''));
      cell.appendChild(foot);

      cell.addEventListener('click', () => onOpenDay(key));
      grid.appendChild(cell);
    }
    root.appendChild(grid);
    container.appendChild(root);
  }

  return {
    render,
    refresh: render,
    goPrev() {
      cursor = new Date(cursor.getFullYear(), cursor.getMonth() - 1, 1);
      render();
    },
    goNext() {
      cursor = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1);
      render();
    },
    goToday() {
      const n = new Date();
      cursor = new Date(n.getFullYear(), n.getMonth(), 1);
      render();
    },
  };
}
