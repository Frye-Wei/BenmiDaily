// 数据层：logs.json 读写、原子写入、每日备份
import { dateKey } from './util.js';

const DEFAULT_TAGS = [
  { id: 't_award', name: '报奖', color: '#F59E0B' },
  { id: 't_lab', name: '实验室', color: '#8B5CF6' },
  { id: 't_proj', name: '项目', color: '#4C8DFF' },
  { id: 't_meet', name: '会议', color: '#EF4444' },
  { id: 't_doc', name: '文件', color: '#10B981' },
  { id: 't_other', name: '其他', color: '#94A3B8' },
];

const BACKUP_KEEP = 30;

export class StoreError extends Error {}

function appDir() {
  const n = window.Neutralino || {};
  const raw = window.NL_PATH || n.NL_PATH || '.';
  return String(raw).replace(/[\\/]+$/, '');
}

const DATA_DIR = `${appDir()}/data`;
const BACKUP_DIR = `${DATA_DIR}/backup`;
const DATA_FILE = `${DATA_DIR}/logs.json`;

async function exists(path) {
  try {
    await Neutralino.filesystem.getStats(path);
    return true;
  } catch (e) {
    return false;
  }
}

async function ensureDir(path) {
  if (await exists(path)) return;
  try {
    await Neutralino.filesystem.createDirectory(path);
  } catch (e) {
    // 目录已存在或并发创建，忽略
  }
}

// 先写临时文件再替换，尽量避免写坏原文件
async function writeAtomic(path, text) {
  const tmp = `${path}.tmp`;
  try {
    await Neutralino.filesystem.writeFile(tmp, text);
    try {
      await Neutralino.filesystem.move(tmp, path);
    } catch (e) {
      try {
        await Neutralino.filesystem.remove(path);
      } catch (_) {
        // 目标文件不存在时忽略
      }
      await Neutralino.filesystem.move(tmp, path);
    }
  } catch (e) {
    await Neutralino.filesystem.writeFile(path, text);
    try {
      await Neutralino.filesystem.remove(tmp);
    } catch (_) {
      // 忽略清理失败
    }
  }
}

async function persist(data) {
  await writeAtomic(DATA_FILE, JSON.stringify(data, null, 2));
}

async function pruneBackups() {
  try {
    const entries = await Neutralino.filesystem.readDirectory(BACKUP_DIR);
    const files = entries
      .filter((e) => e.type === 'FILE' && /^logs-\d{8}\.json$/.test(e.entry))
      .map((e) => e.entry)
      .sort();
    const overflow = files.slice(0, Math.max(0, files.length - BACKUP_KEEP));
    for (const name of overflow) {
      try {
        await Neutralino.filesystem.remove(`${BACKUP_DIR}/${name}`);
      } catch (e) {
        // 单个备份删除失败不影响主流程
      }
    }
  } catch (e) {
    // 备份目录读取失败时跳过清理
  }
}

async function backupIfNeeded() {
  const today = dateKey(new Date()).replace(/-/g, '');
  const target = `${BACKUP_DIR}/logs-${today}.json`;
  if (await exists(target)) return;
  if (!(await exists(DATA_FILE))) return;
  try {
    await Neutralino.filesystem.copy(DATA_FILE, target);
    await pruneBackups();
  } catch (e) {
    // 备份失败不阻塞正常使用
  }
}

// 立刻把当前数据复制到当日备份（覆盖同名文件）
async function backupNow() {
  await ensureDir(BACKUP_DIR);
  const today = dateKey(new Date()).replace(/-/g, '');
  const target = `${BACKUP_DIR}/logs-${today}.json`;
  if (!(await exists(DATA_FILE))) return null;
  if (await exists(target)) {
    try {
      await Neutralino.filesystem.remove(target);
    } catch (e) {
      // 删除失败时仍尝试覆盖
    }
  }
  await Neutralino.filesystem.copy(DATA_FILE, target);
  await pruneBackups();
  return target;
}

export async function openStore() {
  await ensureDir(DATA_DIR);
  await ensureDir(BACKUP_DIR);

  const hadFile = await exists(DATA_FILE);
  let data = null;

  if (hadFile) {
    let text = '';
    try {
      text = await Neutralino.filesystem.readFile(DATA_FILE);
    } catch (e) {
      throw new StoreError(`读取数据文件失败：${DATA_FILE}`);
    }
    if (text && text.trim()) {
      try {
        data = JSON.parse(text.replace(/^\uFEFF/, ''));
      } catch (e) {
        throw new StoreError(
          `数据文件内容无法解析，为避免覆盖已停止读写。\n文件位置：${DATA_FILE}\n可从 data/backup/ 中的备份恢复。`
        );
      }
    }
    await backupIfNeeded();
  }

  if (!data) {
    data = { version: 1, tags: DEFAULT_TAGS.map((t) => ({ ...t })), logs: [] };
    await persist(data);
  }

  if (!Array.isArray(data.tags)) data.tags = [];
  if (!Array.isArray(data.logs)) data.logs = [];

  return {
    data,
    paths: { appDir: appDir(), dataDir: DATA_DIR, dataFile: DATA_FILE, backupDir: BACKUP_DIR },
    async save() {
      await persist(data);
    },
    backupNow,
  };
}
