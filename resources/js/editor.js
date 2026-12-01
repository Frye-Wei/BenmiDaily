// 日志编辑弹窗
import { START_HOUR, END_HOUR, SNAP, toMin, fmtMin, fmtDuration, fmtFullDate, uid } from './util.js';

export function initEditor({ getTags, onSubmit, onDelete, onValidate }) {
  const mask = document.getElementById('modalMask');
  const title = document.getElementById('modalTitle');
  const fieldDate = document.getElementById('fieldDate');
  const startSel = document.getElementById('startSel');
  const endSel = document.getElementById('endSel');
  const durationHint = document.getElementById('durationHint');
  const tagPicker = document.getElementById('tagPicker');
  const contentInput = document.getElementById('contentInput');
  const errBox = document.getElementById('modalErr');
  const deleteBtn = document.getElementById('deleteBtn');
  const saveBtn = document.getElementById('saveBtn');
  const cancelBtn = document.getElementById('cancelBtn');
  const closeBtn = document.getElementById('modalClose');

  let state = null;
  let confirmTimer = null;

  function showErr(msg) {
    errBox.textContent = msg;
    errBox.hidden = false;
  }

  function clearErr() {
    errBox.hidden = true;
  }

  function fillOptions(select, from, to, selected) {
    select.innerHTML = '';
    for (let m = from; m <= to; m += SNAP) {
      const opt = document.createElement('option');
      opt.value = String(m);
      opt.textContent = fmtMin(m);
      if (m === selected) opt.selected = true;
      select.appendChild(opt);
    }
  }

  function updateHint() {
    const s = Number(startSel.value);
    const e = Number(endSel.value);
    durationHint.textContent = e > s ? `共 ${fmtDuration(e - s)}` : '';
  }

  function renderTags() {
    tagPicker.innerHTML = '';
    const tags = getTags();
    const options = [{ id: '', name: '未分类', color: '#94A3B8' }, ...tags];
    for (const tag of options) {
      const pill = document.createElement('button');
      pill.type = 'button';
      pill.className = 'tag-pill';
      pill.style.setProperty('--c', tag.color);
      if ((state.tagId || '') === (tag.id || '')) pill.classList.add('selected');
      const dot = document.createElement('span');
      dot.className = 'dot';
      dot.style.background = tag.color;
      pill.appendChild(dot);
      pill.appendChild(document.createTextNode(tag.name));
      pill.addEventListener('click', () => {
        state.tagId = tag.id;
        renderTags();
      });
      tagPicker.appendChild(pill);
    }
  }

  function resetDeleteConfirm() {
    deleteBtn.dataset.confirm = '';
    deleteBtn.textContent = '删除';
    if (confirmTimer) {
      clearTimeout(confirmTimer);
      confirmTimer = null;
    }
  }

  function open({ date, start, end, log }) {
    const s = log ? toMin(log.start) : toMin(start);
    const e = log ? toMin(log.end) : toMin(end);
    state = {
      date,
      log: log || null,
      tagId: log ? log.tagId || '' : '',
    };

    title.textContent = log ? '编辑日志' : '新建日志';
    fieldDate.textContent = fmtFullDate(date);
    fillOptions(startSel, START_HOUR * 60, END_HOUR * 60 - SNAP, s);
    fillOptions(endSel, s + SNAP, END_HOUR * 60, Math.max(e, s + SNAP));
    updateHint();
    renderTags();
    contentInput.value = log ? log.content || '' : '';
    deleteBtn.hidden = !log;
    resetDeleteConfirm();
    clearErr();

    mask.hidden = false;
    contentInput.focus();
    contentInput.setSelectionRange(contentInput.value.length, contentInput.value.length);
  }

  function close() {
    mask.hidden = true;
    state = null;
    resetDeleteConfirm();
  }

  function submit() {
    if (!state) return;
    const s = Number(startSel.value);
    const e = Number(endSel.value);
    if (!(e > s)) {
      showErr('结束时间必须晚于开始时间');
      return;
    }
    if (e - s < SNAP) {
      showErr('最短记录时间为 30 分钟');
      return;
    }

    const now = new Date().toISOString();
    const log = {
      id: state.log ? state.log.id : uid(),
      date: state.date,
      start: fmtMin(s),
      end: fmtMin(e),
      tagId: state.tagId || '',
      content: contentInput.value.trim(),
      createdAt: state.log ? state.log.createdAt : now,
      updatedAt: now,
    };

    const problem = onValidate ? onValidate(log) : null;
    if (problem) {
      showErr(problem);
      return;
    }

    onSubmit(log, !state.log);
    close();
  }

  startSel.addEventListener('change', () => {
    const s = Number(startSel.value);
    const currentEnd = Number(endSel.value);
    fillOptions(endSel, s + SNAP, END_HOUR * 60, Math.max(currentEnd, s + SNAP));
    updateHint();
    clearErr();
  });
  endSel.addEventListener('change', () => {
    updateHint();
    clearErr();
  });

  saveBtn.addEventListener('click', submit);
  cancelBtn.addEventListener('click', close);
  closeBtn.addEventListener('click', close);

  deleteBtn.addEventListener('click', () => {
    if (!state || !state.log) return;
    if (!deleteBtn.dataset.confirm) {
      deleteBtn.dataset.confirm = '1';
      deleteBtn.textContent = '确认删除';
      confirmTimer = setTimeout(resetDeleteConfirm, 3000);
      return;
    }
    const id = state.log.id;
    resetDeleteConfirm();
    onDelete(id);
    close();
  });

  document.addEventListener('keydown', (ev) => {
    if (mask.hidden) return;
    if (ev.key === 'Escape') {
      ev.preventDefault();
      close();
    } else if (ev.key === 'Enter' && (ev.ctrlKey || ev.metaKey)) {
      ev.preventDefault();
      submit();
    }
  });

  return { open, close };
}
