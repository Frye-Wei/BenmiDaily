// 搜索：关键词匹配正文与标签名，结果按时间倒序，点击跳转到周视图并高亮
import { toMin, weekLabel } from './util.js';

export function initSearch({ getData, onPick }) {
  const mask = document.getElementById('searchMask');
  const input = document.getElementById('searchInput');
  const results = document.getElementById('searchResults');
  const closeBtn = document.getElementById('searchClose');

  function close() {
    mask.hidden = true;
  }

  function empty(text) {
    const box = document.createElement('div');
    box.className = 'search-empty';
    box.textContent = text;
    results.appendChild(box);
  }

  function render() {
    const q = input.value.trim().toLowerCase();
    results.innerHTML = '';
    if (!q) {
      empty('输入关键词开始搜索，例如「实验室」或「周报」。');
      return;
    }

    const tokens = q.split(/\s+/).filter(Boolean);
    const data = getData();
    const tagMap = new Map(data.tags.map((t) => [t.id, t]));

    const hits = data.logs
      .filter((log) => {
        const tagName = (tagMap.get(log.tagId) || {}).name || '';
        const hay = `${log.content || ''} ${tagName}`.toLowerCase();
        return tokens.every((t) => hay.includes(t));
      })
      .sort((a, b) => {
        if (a.date !== b.date) return a.date < b.date ? 1 : -1;
        return toMin(b.start) - toMin(a.start);
      });

    if (!hits.length) {
      empty('没有匹配的日志');
      return;
    }

    for (const log of hits) {
      const tag = tagMap.get(log.tagId);
      const item = document.createElement('div');
      item.className = 'search-item';

      const line = document.createElement('div');
      line.className = 'sline';
      const date = document.createElement('span');
      date.textContent = `${log.date} ${weekLabel(log.date)}`;
      const time = document.createElement('span');
      time.textContent = `${log.start}–${log.end}`;

      const stag = document.createElement('span');
      stag.className = 'stag';
      const dot = document.createElement('i');
      dot.style.background = tag ? tag.color : '#94A3B8';
      stag.append(dot, document.createTextNode(tag ? tag.name : '未分类'));

      line.append(date, time, stag);

      const content = document.createElement('div');
      content.className = `scontent${log.content ? '' : ' empty'}`;
      content.textContent = log.content || '（无正文）';

      item.append(line, content);
      item.addEventListener('click', () => {
        close();
        onPick(log);
      });
      results.appendChild(item);
    }
  }

  input.addEventListener('input', render);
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
      mask.hidden = false;
      input.value = '';
      render();
      input.focus();
    },
  };
}
