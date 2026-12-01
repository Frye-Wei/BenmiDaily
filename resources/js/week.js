// 周视图：08:00–24:00 小时网格、7 列、拖拽新建、点击编辑
import {
  START_HOUR,
  END_HOUR,
  ROW_H,
  SNAP,
  dateKey,
  parseKey,
  mondayOf,
  addDays,
  toMin,
  fmtMin,
  fmtMD,
  weekLabel,
  clamp,
  findConflict,
} from './util.js';

const BASE_MIN = START_HOUR * 60;
const LIMIT_MIN = END_HOUR * 60;
// 午休时段（仅作背景提示，不参与冲突判断）
const LUNCH_START_H = 11.5;
const LUNCH_END_H = 13.5;

function el(tag, cls, text) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text != null) node.textContent = text;
  return node;
}

// 同一天的日志分簇并分配车道，避免重叠时互相遮挡
function layoutLogs(logs) {
  const sorted = [...logs].sort(
    (a, b) => toMin(a.start) - toMin(b.start) || toMin(a.end) - toMin(b.end)
  );
  const result = new Map();
  let cluster = [];
  let clusterEnd = -1;

  const flush = () => {
    if (!cluster.length) return;
    const laneEnds = [];
    const laneOf = new Map();
    for (const log of cluster) {
      const s = toMin(log.start);
      const e = toMin(log.end);
      let lane = laneEnds.findIndex((end) => end <= s);
      if (lane === -1) {
        lane = laneEnds.length;
        laneEnds.push(e);
      } else {
        laneEnds[lane] = e;
      }
      laneOf.set(log.id, lane);
    }
    for (const log of cluster) {
      result.set(log.id, { lane: laneOf.get(log.id), lanes: laneEnds.length });
    }
    cluster = [];
    clusterEnd = -1;
  };

  for (const log of sorted) {
    const s = toMin(log.start);
    const e = toMin(log.end);
    if (cluster.length && s >= clusterEnd) flush();
    cluster.push(log);
    clusterEnd = Math.max(clusterEnd, e);
  }
  flush();
  return result;
}

function snapFromY(y) {
  const raw = BASE_MIN + (y / ROW_H) * 60;
  const snapped = Math.round(raw / SNAP) * SNAP;
  return clamp(snapped, BASE_MIN, LIMIT_MIN);
}

function clampRange(x, y) {
  let lo = Math.min(x, y);
  let hi = Math.max(x, y);
  if (hi - lo < SNAP) hi = lo + SNAP;
  if (hi > LIMIT_MIN) {
    hi = LIMIT_MIN;
    lo = Math.min(lo, hi - SNAP);
  }
  lo = Math.max(lo, BASE_MIN);
  return [lo, hi];
}

export function createWeekView({ container, getData, openEditor, onRangeChange, onMoveLog }) {
  let weekStart = mondayOf(new Date());
  let scrollEl = null;
  let colRefs = [];
  let highlightId = '';

  function renderDays(inner, days, data, todayKey) {
    const head = el('div', 'week-head');
    head.appendChild(el('div', 'head-time', '时间'));
    days.forEach((d) => {
      const key = dateKey(d);
      const cell = el('div', 'head-day');
      if (key === todayKey) cell.classList.add('today');
      cell.appendChild(el('span', 'dow', weekLabel(key)));
      cell.appendChild(el('span', 'dnum', fmtMD(d)));
      head.appendChild(cell);
    });
    inner.appendChild(head);

    const body = el('div', 'week-body');
    const timeCol = el('div', 'time-col');
    for (let h = START_HOUR; h < END_HOUR; h++) {
      timeCol.appendChild(el('div', 'time-cell', `${String(h).padStart(2, '0')}:00`));
    }
    body.appendChild(timeCol);

    colRefs = [];
    days.forEach((d) => {
      const key = dateKey(d);
      const col = el('div', 'day-col');
      if (d.getDay() === 0 || d.getDay() === 6) col.classList.add('weekend');
      if (key === todayKey) col.classList.add('today');
      col.dataset.date = key;
      body.appendChild(col);
      colRefs.push({ el: col, date: key });

      const lunch = el('div', 'lunch-block');
      lunch.style.top = `${(LUNCH_START_H - START_HOUR) * ROW_H}px`;
      lunch.style.height = `${(LUNCH_END_H - LUNCH_START_H) * ROW_H}px`;
      lunch.appendChild(el('span', 'lunch-label', '午休时间'));
      col.appendChild(lunch);

      renderDayLogs(col, key, data);
      attachDrag(col, key);
    });

    inner.appendChild(body);
  }

  function renderDayLogs(col, dateStr, data) {
    const logs = data.logs.filter(
      (l) => l.date === dateStr && toMin(l.end) > BASE_MIN && toMin(l.start) < LIMIT_MIN
    );
    if (!logs.length) return;
    const placements = layoutLogs(logs);

    for (const log of logs) {
      const p = placements.get(log.id) || { lane: 0, lanes: 1 };
      const s = clamp(toMin(log.start), BASE_MIN, LIMIT_MIN);
      const e = clamp(toMin(log.end), s + SNAP, LIMIT_MIN);
      const height = ((e - s) / 60) * ROW_H - 2;

      const block = el('div', height < 32 ? 'log-block compact' : 'log-block');
      block.dataset.logId = log.id;
      block.style.top = `${((s - BASE_MIN) / 60) * ROW_H}px`;
      block.style.height = `${Math.max(18, height)}px`;
      block.style.left = `calc(${(100 / p.lanes) * p.lane}% + 2px)`;
      block.style.width = `calc(${100 / p.lanes}% - 4px)`;

      const tag = data.tags.find((t) => t.id === log.tagId);
      block.style.setProperty('--c', tag ? tag.color : '#94A3B8');

      block.appendChild(el('div', 'log-title', tag ? tag.name : '未分类'));
      block.appendChild(el('div', 'log-time', `${log.start}–${log.end}`));
      if (log.content && height > 62) {
        block.appendChild(el('div', 'log-content', log.content));
      }

      attachBlockDrag(block, log, col);

      col.appendChild(block);

      if (log.id === highlightId) {
        highlightId = '';
        requestAnimationFrame(() => {
          block.classList.add('flash');
          block.scrollIntoView({ block: 'center', behavior: 'smooth' });
          setTimeout(() => block.classList.remove('flash'), 1900);
        });
      }
    }
  }

  // 已存在的日志块：按住拖动可改时间，横向拖到别的列即换日期；上下边缘拖动可拉伸
  function attachBlockDrag(block, log, col) {
    let suppressClick = false;

    // 上下边缘的拉伸把手
    const topHandle = el('div', 'log-handle top');
    const bottomHandle = el('div', 'log-handle bottom');
    block.append(topHandle, bottomHandle);

    function startResize(edge, ev) {
      if (ev.button !== 0) return;
      ev.preventDefault();
      ev.stopPropagation();

      const start0 = toMin(log.start);
      const end0 = toMin(log.end);
      const origStyle = block.getAttribute('style') || '';
      let cur = edge === 'top' ? start0 : end0;
      let moved = false;

      const hint = el('div', 'drag-hint', `${log.start} – ${log.end}`);
      hint.style.left = `${ev.clientX + 14}px`;
      hint.style.top = `${ev.clientY + 14}px`;
      document.body.appendChild(hint);

      const paint = () => {
        const topPx = ((start0 - BASE_MIN) / 60) * ROW_H;
        const heightPx = ((end0 - BASE_MIN) / 60) * ROW_H - topPx;
        if (edge === 'top') {
          const newTop = ((cur - BASE_MIN) / 60) * ROW_H;
          block.style.top = `${newTop}px`;
          block.style.height = `${Math.max(18, heightPx - (newTop - topPx) - 2)}px`;
          hint.textContent = `${fmtMin(cur)} – ${log.end}`;
        } else {
          const newHeight = ((cur - BASE_MIN) / 60) * ROW_H - topPx;
          block.style.height = `${Math.max(18, newHeight - 2)}px`;
          hint.textContent = `${log.start} – ${fmtMin(cur)}`;
        }
      };

      const onMove = (e) => {
        if (!moved) {
          if (Math.abs(e.clientY - ev.clientY) < 2) return;
          moved = true;
        }
        const rect = col.getBoundingClientRect();
        let m = BASE_MIN + ((e.clientY - rect.top) / ROW_H) * 60;
        m = Math.round(m / SNAP) * SNAP;
        if (edge === 'top') cur = clamp(m, BASE_MIN, end0 - SNAP);
        else cur = clamp(m, start0 + SNAP, LIMIT_MIN);
        paint();
        hint.style.left = `${e.clientX + 14}px`;
        hint.style.top = `${e.clientY + 14}px`;
      };

      const onUp = () => {
        document.removeEventListener('mousemove', onMove);
        document.removeEventListener('mouseup', onUp);
        hint.remove();
        const changed = edge === 'top' ? cur !== start0 : cur !== end0;
        if (!moved || !changed) {
          block.setAttribute('style', origStyle);
          return;
        }
        suppressClick = true;
        const patch =
          edge === 'top'
            ? { date: log.date, start: fmtMin(cur), end: log.end }
            : { date: log.date, start: log.start, end: fmtMin(cur) };
        if (!onMoveLog) {
          block.setAttribute('style', origStyle);
          return;
        }
        const clash = findConflict(getData().logs, patch.date, patch.start, patch.end, log.id);
        onMoveLog(log, patch, clash);
      };

      document.addEventListener('mousemove', onMove);
      document.addEventListener('mouseup', onUp);
    }

    topHandle.addEventListener('mousedown', (ev) => startResize('top', ev));
    bottomHandle.addEventListener('mousedown', (ev) => startResize('bottom', ev));

    block.addEventListener('click', (ev) => {
      ev.stopPropagation();
      if (suppressClick) {
        suppressClick = false;
        return;
      }
      openEditor({ date: log.date, log });
    });

    block.addEventListener('mousedown', (ev) => {
      if (ev.button !== 0) return;
      ev.preventDefault();
      ev.stopPropagation();

      const rect0 = block.getBoundingClientRect();
      const grabX = ev.clientX - rect0.left;
      const grabY = ev.clientY - rect0.top;
      const start0 = toMin(log.start);
      const durMin = toMin(log.end) - start0;
      const origStyle = block.getAttribute('style') || '';
      let moved = false;
      let ghostDate = log.date;
      let ghostStart = start0;
      let clash = null;
      let preview = null;
      let previewTime = null;

      const onMove = (e) => {
        if (!moved) {
          if (Math.abs(e.clientX - ev.clientX) < 4 && Math.abs(e.clientY - ev.clientY) < 4) return;
          moved = true;
          block.classList.add('dragging');
          block.style.width = `${rect0.width}px`;
          block.style.height = `${rect0.height}px`;
        }

        if (scrollEl) {
          const r = scrollEl.getBoundingClientRect();
          if (e.clientY < r.top + 36) scrollEl.scrollTop -= 14;
          else if (e.clientY > r.bottom - 36) scrollEl.scrollTop += 14;
        }

        const left = e.clientX - grabX;
        const top = e.clientY - grabY;
        block.style.left = `${left}px`;
        block.style.top = `${top}px`;

        const cols = colRefs.map((c) => ({ el: c.el, date: c.date, rect: c.el.getBoundingClientRect() }));
        if (!cols.length) return;
        let hit = cols.find((c) => e.clientX >= c.rect.left && e.clientX < c.rect.right);
        if (!hit) {
          let best = cols[0];
          let bestDist = Infinity;
          for (const c of cols) {
            const dist = Math.abs(e.clientX - (c.rect.left + c.rect.width / 2));
            if (dist < bestDist) {
              bestDist = dist;
              best = c;
            }
          }
          hit = best;
        }
        ghostDate = hit.date;

        const relTop = top - hit.rect.top;
        let s = BASE_MIN + (relTop / ROW_H) * 60;
        s = Math.round(s / SNAP) * SNAP;
        s = clamp(s, BASE_MIN, LIMIT_MIN - durMin);
        ghostStart = s;

        clash = findConflict(getData().logs, ghostDate, fmtMin(s), fmtMin(s + durMin), log.id);

        if (!preview) {
          preview = el('div', 'log-preview');
          previewTime = el('div', 'preview-time');
          preview.appendChild(previewTime);
        }
        if (preview.parentElement !== hit.el) hit.el.appendChild(preview);
        preview.classList.toggle('conflict', !!clash);
        preview.style.top = `${((s - BASE_MIN) / 60) * ROW_H}px`;
        preview.style.height = `${(durMin / 60) * ROW_H}px`;
        previewTime.textContent = clash
          ? `${fmtMin(s)} – ${fmtMin(s + durMin)} · 时间重叠`
          : `${fmtMin(s)} – ${fmtMin(s + durMin)}`;
      };

      const onUp = () => {
        document.removeEventListener('mousemove', onMove);
        document.removeEventListener('mouseup', onUp);
        if (!moved) return;

        suppressClick = true;
        block.setAttribute('style', origStyle);
        block.classList.remove('dragging');
        if (preview) {
          preview.remove();
          preview = null;
        }

        if (ghostDate === log.date && ghostStart === start0) return;
        if (onMoveLog) {
          onMoveLog(log, { date: ghostDate, start: fmtMin(ghostStart), end: fmtMin(ghostStart + durMin) }, clash);
        }
      };

      document.addEventListener('mousemove', onMove);
      document.addEventListener('mouseup', onUp);
    });
  }

  function attachDrag(col, dateStr) {
    col.addEventListener('mousedown', (ev) => {
      if (ev.button !== 0) return;
      if (ev.target.closest('.log-block')) return;
      ev.preventDefault();

      const downY = ev.clientY;
      const anchor = snapFromY(downY - col.getBoundingClientRect().top);
      let [a, b] = clampRange(anchor, anchor);
      let moved = false;

      const preview = el('div', 'log-preview');
      const ptime = el('div', 'preview-time');
      preview.appendChild(ptime);
      col.appendChild(preview);

      const paint = () => {
        preview.style.top = `${((a - BASE_MIN) / 60) * ROW_H}px`;
        preview.style.height = `${((b - a) / 60) * ROW_H}px`;
        ptime.textContent = `${fmtMin(a)} – ${fmtMin(b)}`;
      };
      paint();

      const onMove = (e) => {
        if (!moved && Math.abs(e.clientY - downY) < 4) return;
        moved = true;

        // 贴近滚动区域上下边缘时自动滚动
        if (scrollEl) {
          const rect = scrollEl.getBoundingClientRect();
          if (e.clientY < rect.top + 36) scrollEl.scrollTop -= 14;
          else if (e.clientY > rect.bottom - 36) scrollEl.scrollTop += 14;
        }

        const cur = snapFromY(e.clientY - col.getBoundingClientRect().top);
        [a, b] = clampRange(anchor, cur);
        paint();
      };

      const onUp = () => {
        document.removeEventListener('mousemove', onMove);
        document.removeEventListener('mouseup', onUp);
        preview.remove();
        if (!moved) return;
        openEditor({ date: dateStr, start: fmtMin(a), end: fmtMin(b) });
      };

      document.addEventListener('mousemove', onMove);
      document.addEventListener('mouseup', onUp);
    });
  }

  function render() {
    const prevScroll = scrollEl ? scrollEl.scrollTop : 0;
    const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
    const data = getData();
    const todayKey = dateKey(new Date());

    if (onRangeChange) onRangeChange(`${fmtMD(days[0])} ~ ${fmtMD(days[6])}`);

    container.innerHTML = '';
    const week = el('div', 'week');
    const scroll = el('div', 'week-scroll');
    const inner = el('div', 'week-inner');

    renderDays(inner, days, data, todayKey);

    scroll.appendChild(inner);
    week.appendChild(scroll);
    container.appendChild(week);
    scrollEl = scroll;
    scrollEl.scrollTop = prevScroll;
  }

  return {
    render,
    refresh: render,
    goPrev() {
      weekStart = mondayOf(addDays(weekStart, -7));
      render();
    },
    goNext() {
      weekStart = mondayOf(addDays(weekStart, 7));
      render();
    },
    goToday() {
      weekStart = mondayOf(new Date());
      render();
    },
    goDate(dateStr) {
      weekStart = mondayOf(parseKey(dateStr));
      render();
    },
    // 跳到指定日期所在周，并高亮某条日志（搜索跳转用）
    focusLog(dateStr, logId) {
      weekStart = mondayOf(parseKey(dateStr));
      highlightId = logId;
      render();
    },
  };
}
