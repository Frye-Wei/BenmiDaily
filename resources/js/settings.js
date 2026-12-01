// 设置面板：标签管理（新增 / 改名 / 改色 / 删除）+ 数据操作（打开目录 / 备份 / 导出）
import { toMin, csvCell, rangeOf, sortLogsAsc } from './util.js';

const PALETTE = [
  '#F59E0B',
  '#EF4444',
  '#EC4899',
  '#8B5CF6',
  '#6366F1',
  '#4C8DFF',
  '#06B6D4',
  '#10B981',
  '#84CC16',
  '#EAB308',
  '#F97316',
  '#94A3B8',
];

function el(tag, cls, text) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text != null) node.textContent = text;
  return node;
}

function pickPath(res) {
  if (!res) return '';
  if (typeof res === 'string') return res;
  return res.path || '';
}

function stamp() {
  const d = new Date();
  return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
}

export function initSettings({ store, toast, onTagsChange }) {
  const mask = document.getElementById('settingsMask');
  const closeBtn = document.getElementById('settingsClose');
  const tagList = document.getElementById('tagList');
  const newTagName = document.getElementById('newTagName');
  const newTagPalette = document.getElementById('newTagPalette');
  const addTagBtn = document.getElementById('addTagBtn');
  const dataPathText = document.getElementById('dataPathText');
  const csvRange = document.getElementById('csvRange');

  let newColor = PALETTE[0];
  let openPaletteId = '';
  let confirmTimer = null;

  function persist() {
    return store
      .save()
      .then(() => {
        if (onTagsChange) onTagsChange();
      })
      .catch((e) => toast(`保存失败：${e && e.message ? e.message : e}`));
  }

  function buildPalette(selected, onPick) {
    const box = el('div', 'palette');
    for (const color of PALETTE) {
      const sw = el('button', `swatch${color === selected ? ' sel' : ''}`);
      sw.type = 'button';
      sw.style.background = color;
      sw.title = color;
      sw.addEventListener('click', () => onPick(color));
      box.appendChild(sw);
    }
    return box;
  }

  function renderTagList() {
    tagList.innerHTML = '';
    for (const tag of store.data.tags) {
      const row = el('div', 'tag-row');

      const colorBtn = el('button', 'tag-color');
      colorBtn.type = 'button';
      colorBtn.style.background = tag.color;
      colorBtn.title = '修改颜色';

      const nameInput = el('input');
      nameInput.type = 'text';
      nameInput.value = tag.name;
      nameInput.maxLength = 12;

      const delBtn = el('button', 'btn danger tag-del', '删除');
      delBtn.type = 'button';

      const palette = buildPalette(tag.color, (color) => {
        tag.color = color;
        persist();
        renderTagList();
      });
      palette.hidden = openPaletteId !== tag.id;

      colorBtn.addEventListener('click', () => {
        openPaletteId = openPaletteId === tag.id ? '' : tag.id;
        renderTagList();
      });

      nameInput.addEventListener('change', () => {
        const name = nameInput.value.trim();
        if (!name) {
          toast('标签名称不能为空');
          nameInput.value = tag.name;
          return;
        }
        if (name === tag.name) {
          nameInput.value = name;
          return;
        }
        if (store.data.tags.some((t) => t.id !== tag.id && t.name === name)) {
          toast('已存在同名标签');
          nameInput.value = tag.name;
          return;
        }
        tag.name = name;
        nameInput.value = name;
        persist();
      });

      delBtn.addEventListener('click', () => {
        if (!delBtn.dataset.confirm) {
          delBtn.dataset.confirm = '1';
          delBtn.textContent = '确认删除';
          confirmTimer = setTimeout(() => {
            delBtn.dataset.confirm = '';
            delBtn.textContent = '删除';
          }, 3000);
          return;
        }
        if (confirmTimer) clearTimeout(confirmTimer);
        store.data.tags = store.data.tags.filter((t) => t.id !== tag.id);
        for (const log of store.data.logs) {
          if (log.tagId === tag.id) log.tagId = '';
        }
        if (openPaletteId === tag.id) openPaletteId = '';
        persist();
        renderTagList();
        toast(`已删除标签「${tag.name}」，相关日志归为未分类`);
      });

      row.append(colorBtn, nameInput, delBtn);
      tagList.append(row, palette);
    }
  }

  function renderNewPalette() {
    newTagPalette.innerHTML = '';
    const box = buildPalette(newColor, (color) => {
      newColor = color;
      renderNewPalette();
    });
    while (box.firstChild) newTagPalette.appendChild(box.firstChild);
  }

  function addTag() {
    const name = newTagName.value.trim();
    if (!name) {
      toast('请输入标签名称');
      return;
    }
    if (store.data.tags.some((t) => t.name === name)) {
      toast('已存在同名标签');
      return;
    }
    store.data.tags.push({
      id: `t_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`,
      name,
      color: newColor,
    });
    newTagName.value = '';
    persist();
    renderTagList();
  }

  function buildCsv(scope) {
    const data = store.data;
    let logs = data.logs;
    if (scope !== 'all') {
      const [from, to] = rangeOf(scope, new Date());
      logs = logs.filter((log) => log.date >= from && log.date <= to);
    }
    const tagMap = new Map(data.tags.map((t) => [t.id, t]));
    const rows = [['日期', '开始', '结束', '时长（分钟）', '标签', '正文']];
    for (const log of sortLogsAsc(logs)) {
      rows.push([
        log.date,
        log.start,
        log.end,
        String(Math.max(0, toMin(log.end) - toMin(log.start))),
        (tagMap.get(log.tagId) || {}).name || '未分类',
        log.content || '',
      ]);
    }
    const body = rows.map((r) => r.map(csvCell).join(',')).join('\r\n');
    return `\uFEFF${body}`;
  }

  async function saveAs(defaultName, text) {
    let res;
    try {
      res = await Neutralino.os.showSaveDialog('导出', { defaultPath: defaultName });
    } catch (e) {
      toast(`打开保存对话框失败：${e && e.message ? e.message : e}`);
      return '';
    }
    const path = pickPath(res);
    if (!path) return '';
    try {
      await Neutralino.filesystem.writeFile(path, text);
    } catch (e) {
      toast(`写入文件失败：${e && e.message ? e.message : e}`);
      return '';
    }
    return path;
  }

  addTagBtn.addEventListener('click', addTag);
  newTagName.addEventListener('keydown', (ev) => {
    if (ev.key === 'Enter') {
      ev.preventDefault();
      addTag();
    }
  });

  document.getElementById('openDataDir').addEventListener('click', async () => {
    try {
      await Neutralino.os.open(store.paths.dataDir);
    } catch (e) {
      toast(`打开目录失败：${e && e.message ? e.message : e}`);
    }
  });

  document.getElementById('backupNow').addEventListener('click', async () => {
    try {
      const path = await store.backupNow();
      if (path) toast(`已备份到 ${path.replace(store.paths.appDir, '').replace(/^[\\/]/, '')}`);
      else toast('当前没有可备份的数据文件');
    } catch (e) {
      toast(`备份失败：${e && e.message ? e.message : e}`);
    }
  });

  document.getElementById('exportJson').addEventListener('click', async () => {
    const text = JSON.stringify(store.data, null, 2);
    const path = await saveAs(`笨咪日报-${stamp()}.json`, text);
    if (path) toast(`已导出 JSON：${path}`);
  });

  document.getElementById('exportCsv').addEventListener('click', async () => {
    const text = buildCsv(csvRange.value);
    const path = await saveAs(`笨咪日报-${csvRange.value}-${stamp()}.csv`, text);
    if (path) toast(`已导出 CSV：${path}`);
  });

  function close() {
    mask.hidden = true;
  }

  closeBtn.addEventListener('click', close);
  mask.addEventListener('click', (ev) => {
    if (ev.target === mask) close();
  });
  document.addEventListener('keydown', (ev) => {
    if (mask.hidden) return;
    if (ev.key === 'Escape') {
      ev.preventDefault();
      close();
    }
  });

  return {
    open() {
      openPaletteId = '';
      renderTagList();
      renderNewPalette();
      dataPathText.textContent = store.paths.dataFile;
      mask.hidden = false;
    },
  };
}
