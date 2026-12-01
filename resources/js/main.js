// 应用入口：初始化数据、视图路由（周 / 月 / 年 / 分组）、编辑弹窗、搜索与设置
import { openStore } from './store.js';
import { createWeekView } from './week.js';
import { createMonthView } from './month.js';
import { createYearView } from './year.js';
import { createGroupView } from './group.js';
import { initEditor } from './editor.js';
import { initSearch } from './search.js';
import { initSettings } from './settings.js';
import { ensureSingleInstance } from './single.js';
import { findConflict } from './util.js';

const N = window.Neutralino;

const VIEW_META = {
  week: { today: '本周', prev: '上一周', next: '下一周' },
  month: { today: '本月', prev: '上一月', next: '下一月' },
  year: { today: '今年', prev: '上一年', next: '下一年' },
  group: { today: '本周', prev: '上一周', next: '下一周' },
};

let toastTimer = null;

function toast(msg) {
  const box = document.getElementById('toast');
  box.textContent = msg;
  box.hidden = false;
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    box.hidden = true;
  }, 3200);
}

function showFatal(err) {
  const view = document.getElementById('view');
  view.innerHTML = '';
  const box = document.createElement('div');
  box.className = 'fatal';
  const head = document.createElement('h3');
  head.textContent = '数据加载失败';
  const body = document.createElement('div');
  body.style.whiteSpace = 'pre-wrap';
  body.textContent = err && err.message ? err.message : String(err);
  box.append(head, body);
  view.appendChild(box);
}

async function boot() {
  N.init();

  // 单实例：已有窗口在运行时聚焦它并退出本进程
  const first = await ensureSingleInstance();
  if (!first) {
    try {
      await N.app.exit();
    } catch (e) {
      // 忽略退出异常
    }
    return;
  }

  const viewEl = document.getElementById('view');
  const rangeEl = document.getElementById('weekRange');
  const todayBtn = document.getElementById('todayBtn');
  const prevBtn = document.getElementById('prevWeek');
  const nextBtn = document.getElementById('nextWeek');
  const tabs = Array.from(document.querySelectorAll('.tab'));

  const alertMask = document.getElementById('alertMask');
  const alertTitle = document.getElementById('alertTitle');
  const alertText = document.getElementById('alertText');

  function showAlert(title, message) {
    alertTitle.textContent = title;
    alertText.textContent = message;
    alertMask.hidden = false;
  }

  function hideAlert() {
    alertMask.hidden = true;
  }

  document.getElementById('alertOk').addEventListener('click', hideAlert);
  document.getElementById('alertClose').addEventListener('click', hideAlert);
  alertMask.addEventListener('click', (ev) => {
    if (ev.target === alertMask) hideAlert();
  });
  document.addEventListener('keydown', (ev) => {
    if (!alertMask.hidden && ev.key === 'Escape') {
      ev.preventDefault();
      hideAlert();
    }
  });

  viewEl.innerHTML = '<div class="boot">正在读取本地数据…</div>';

  let store;
  try {
    store = await openStore();
  } catch (err) {
    showFatal(err);
    return;
  }

  let current = 'week';
  let editor = null;
  const views = {};

  const setRange = (text) => {
    rangeEl.textContent = text;
  };

  function setActive(name) {
    current = name;
    for (const tab of tabs) {
      tab.classList.toggle('active', tab.dataset.view === name);
    }
    const meta = VIEW_META[name];
    todayBtn.textContent = meta.today;
    todayBtn.title = `回到${meta.today}`;
    prevBtn.title = meta.prev;
    nextBtn.title = meta.next;
  }

  function switchView(name) {
    if (!views[name]) return;
    setActive(name);
    views[name].render();
  }

  // 月 / 年视图点击日期 → 跳到该天所在周视图
  function openDay(dateStr) {
    setActive('week');
    views.week.goDate(dateStr);
  }

  function describeLog(log) {
    const tag = store.data.tags.find((t) => t.id === log.tagId);
    return `${tag ? tag.name : '未分类'} ${log.start}–${log.end}`;
  }

  // 拖动已有日志：改时间或换天，冲突时提示并恢复原位
  function moveLog(log, patch, clash) {
    const conflict =
      clash || findConflict(store.data.logs, patch.date, patch.start, patch.end, log.id);
    if (conflict) {
      showAlert('时间冲突', `目标时间段与已有日志「${describeLog(conflict)}」重叠，已恢复原位。`);
      views[current].refresh();
      return;
    }
    log.date = patch.date;
    log.start = patch.start;
    log.end = patch.end;
    log.updatedAt = new Date().toISOString();
    store
      .save()
      .then(() => views[current].refresh())
      .catch((e) => {
        toast(`保存失败：${e && e.message ? e.message : e}`);
        views[current].refresh();
      });
  }

  views.week = createWeekView({
    container: viewEl,
    getData: () => store.data,
    openEditor: (opts) => editor.open(opts),
    onRangeChange: setRange,
    onMoveLog: moveLog,
  });

  views.month = createMonthView({
    container: viewEl,
    getData: () => store.data,
    onRangeChange: setRange,
    onOpenDay: openDay,
  });

  views.year = createYearView({
    container: viewEl,
    getData: () => store.data,
    onRangeChange: setRange,
    onOpenDay: openDay,
  });

  views.group = createGroupView({
    container: viewEl,
    getData: () => store.data,
    onRangeChange: setRange,
    onMeta: (mode) => {
      const label = mode === 'month' ? '本月' : '本周';
      todayBtn.textContent = label;
      todayBtn.title = `回到${label}`;
      prevBtn.title = mode === 'month' ? '上一月' : '上一周';
      nextBtn.title = mode === 'month' ? '下一月' : '下一周';
    },
  });

  const settings = initSettings({
    store,
    toast,
    onTagsChange: () => {
      views[current].refresh();
    },
  });

  const search = initSearch({
    getData: () => store.data,
    onPick: (log) => {
      setActive('week');
      views.week.focusLog(log.date, log.id);
    },
  });

  document.getElementById('searchBtn').addEventListener('click', () => search.open());
  document.getElementById('settingsBtn').addEventListener('click', () => settings.open());

  editor = initEditor({
    getTags: () => store.data.tags,
    onValidate: (log) => {
      const c = findConflict(store.data.logs, log.date, log.start, log.end, log.id);
      if (!c) return null;
      return `该时间段与已有日志「${describeLog(c)}」重叠，请调整时间。`;
    },
    onSubmit: async (log, isNew) => {
      const data = store.data;
      const idx = data.logs.findIndex((l) => l.id === log.id);
      if (isNew || idx === -1) data.logs.push(log);
      else data.logs[idx] = log;

      try {
        await store.save();
      } catch (e) {
        toast(`保存失败：${e && e.message ? e.message : e}`);
        return;
      }
      views[current].refresh();
    },
    onDelete: async (id) => {
      const data = store.data;
      const idx = data.logs.findIndex((l) => l.id === id);
      if (idx >= 0) data.logs.splice(idx, 1);
      try {
        await store.save();
      } catch (e) {
        toast(`删除失败：${e && e.message ? e.message : e}`);
        return;
      }
      views[current].refresh();
    },
  });

  for (const tab of tabs) {
    if (tab.disabled) continue;
    tab.addEventListener('click', () => switchView(tab.dataset.view));
  }
  prevBtn.addEventListener('click', () => views[current].goPrev());
  nextBtn.addEventListener('click', () => views[current].goNext());
  todayBtn.addEventListener('click', () => views[current].goToday());

  setActive('week');
  views.week.render();
}

window.addEventListener('DOMContentLoaded', boot);
