// 分组视图：按标签分组回顾本周 / 本月，组头显示合计时长与条数
import { addDays, toMin, fmtDuration, weekLabel, rangeOf } from './util.js';

const NO_TAG = { name: '未分类', color: '#94A3B8' };

function el(tag, cls, text) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text != null) node.textContent = text;
  return node;
}

export function createGroupView({ container, getData, onRangeChange, onMeta }) {
  let mode = 'week';
  let cursor = new Date();

  function shift(delta) {
    if (mode === 'month') {
      cursor = new Date(cursor.getFullYear(), cursor.getMonth() + delta, 1);
    } else {
      cursor = addDays(cursor, delta * 7);
    }
  }

  function render() {
    const data = getData();
    const [from, to] = rangeOf(mode, cursor);
    const label =
      mode === 'month' ? `${from.slice(0, 4)}年${Number(from.slice(5, 7))}月` : `${from.slice(5)} ~ ${to.slice(5)}`;

    if (onRangeChange) onRangeChange(label);
    if (onMeta) onMeta(mode);

    const tagMap = new Map(data.tags.map((t) => [t.id, t]));
    const buckets = new Map();
    for (const log of data.logs) {
      if (log.date < from || log.date > to) continue;
      const tid = log.tagId && tagMap.has(log.tagId) ? log.tagId : '';
      if (!buckets.has(tid)) buckets.set(tid, []);
      buckets.get(tid).push(log);
    }

    const order = data.tags.filter((t) => buckets.has(t.id)).map((t) => t.id);
    if (buckets.has('')) order.push('');

    container.innerHTML = '';
    const root = el('div', 'group');

    const bar = el('div', 'group-toolbar');
    const seg = el('div', 'seg');
    [
      ['week', '本周'],
      ['month', '本月'],
    ].forEach(([m, text]) => {
      const btn = el('button', `seg-btn${m === mode ? ' active' : ''}`, text);
      btn.addEventListener('click', () => {
        if (mode === m) return;
        mode = m;
        render();
      });
      seg.appendChild(btn);
    });
    bar.append(seg, el('div', 'group-range', label));
    root.appendChild(bar);

    const list = el('div', 'group-list');
    if (!order.length) {
      list.appendChild(el('div', 'group-empty', '这个范围还没有记录'));
    }

    for (const tid of order) {
      const logs = buckets.get(tid);
      const tag = tagMap.get(tid);
      const name = tag ? tag.name : NO_TAG.name;
      const color = tag ? tag.color : NO_TAG.color;
      const total = logs.reduce((sum, log) => sum + Math.max(0, toMin(log.end) - toMin(log.start)), 0);

      const card = el('div', 'gcard');
      const head = el('div', 'ghead');
      const dot = el('i', 'gdot');
      dot.style.background = color;
      head.append(dot, el('span', 'gname', name));
      head.appendChild(el('span', 'gsum', `合计 ${fmtDuration(total)} · ${logs.length} 条`));
      card.appendChild(head);

      const sorted = [...logs].sort((a, b) => {
        if (a.date !== b.date) return a.date < b.date ? 1 : -1;
        return toMin(b.start) - toMin(a.start);
      });
      for (const log of sorted) {
        const row = el('div', 'grow');
        row.appendChild(el('div', 'gdate', `${log.date.slice(5)} ${weekLabel(log.date)}`));
        row.appendChild(el('div', 'gtime', `${log.start}–${log.end}`));
        const text = el('div', 'gtext', log.content || '（无正文）');
        if (!log.content) text.classList.add('empty');
        row.appendChild(text);
        card.appendChild(row);
      }
      list.appendChild(card);
    }

    root.appendChild(list);
    container.appendChild(root);
  }

  return {
    render,
    refresh: render,
    goPrev() {
      shift(-1);
      render();
    },
    goNext() {
      shift(1);
      render();
    },
    goToday() {
      cursor = new Date();
      render();
    },
  };
}
