// 单实例：data/instance.lock 记录进程号，二次启动时聚焦已有窗口并退出
// 后台进程直接 SetForegroundWindow 会被系统拦截：
// 先 AttachThreadInput 到当前前台线程，再 SetForegroundWindow，可稳定前置已有窗口
const FOCUS_PS = `param([int]$TargetPid)
Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
public class BMFocus {
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("kernel32.dll")] public static extern uint GetCurrentThreadId();
  [DllImport("user32.dll")] public static extern bool AttachThreadInput(uint a, uint b, bool attach);
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("user32.dll")] public static extern bool ShowWindowAsync(IntPtr h, int c);
  [DllImport("user32.dll")] public static extern bool BringWindowToTop(IntPtr h);
}
"@
$p = Get-Process -Id $TargetPid -ErrorAction SilentlyContinue | Where-Object { $_.MainWindowHandle -ne 0 } | Select-Object -First 1
if ($p) {
  $h = $p.MainWindowHandle
  $fg = [BMFocus]::GetForegroundWindow()
  [uint32]$fgPid = 0
  $fgThread = [BMFocus]::GetWindowThreadProcessId($fg, [ref]$fgPid)
  $me = [BMFocus]::GetCurrentThreadId()
  [void][BMFocus]::ShowWindowAsync($h, 9)
  [void][BMFocus]::AttachThreadInput($fgThread, $me, $true)
  [void][BMFocus]::BringWindowToTop($h)
  [void][BMFocus]::SetForegroundWindow($h)
  [void][BMFocus]::AttachThreadInput($fgThread, $me, $false)
}
`;

function appDir() {
  const raw = window.NL_PATH || (window.Neutralino && window.Neutralino.NL_PATH) || '.';
  return String(raw).replace(/[\\/]+$/, '');
}

async function isAlive(pid) {
  try {
    const out = await Neutralino.os.execCommand(`tasklist /FI "PID eq ${pid}" /NH`);
    const text = out && out.stdOut ? out.stdOut : '';
    return /BenmiDaily/i.test(text);
  } catch (e) {
    return false;
  }
}

async function focusExisting(pid, dir) {
  try {
    const script = `${dir}/data/focus.ps1`;
    await Neutralino.filesystem.writeFile(script, FOCUS_PS);
    await Neutralino.os.spawnProcess(
      `powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "${script}" -TargetPid ${pid}`
    );
    // 给 PowerShell 一点启动时间，再退出本进程
    await new Promise((resolve) => setTimeout(resolve, 700));
  } catch (e) {
    // 聚焦失败时直接退出，避免出现两个窗口
  }
}

// 返回 false 表示已有实例在运行（本进程即将退出）
export async function ensureSingleInstance() {
  const dir = appDir();
  const lockPath = `${dir}/data/instance.lock`;
  const myPid = Number(window.NL_PID) || 0;

  try {
    await Neutralino.filesystem.createDirectory(`${dir}/data`);
  } catch (e) {
    // 目录已存在
  }

  let prev = null;
  try {
    prev = JSON.parse(await Neutralino.filesystem.readFile(lockPath));
  } catch (e) {
    prev = null;
  }

  if (prev && prev.pid && prev.pid !== myPid && (await isAlive(prev.pid))) {
    await focusExisting(prev.pid, dir);
    return false;
  }

  try {
    await Neutralino.filesystem.writeFile(lockPath, JSON.stringify({ pid: myPid, ts: Date.now() }));
  } catch (e) {
    // 锁文件写入失败不影响使用
  }

  // 极小概率的并发启动：稍等后确认锁仍归自己，否则让位
  await new Promise((resolve) => setTimeout(resolve, 250));
  try {
    const cur = JSON.parse(await Neutralino.filesystem.readFile(lockPath));
    if (cur && cur.pid && cur.pid !== myPid && (await isAlive(cur.pid))) {
      await focusExisting(cur.pid, dir);
      return false;
    }
  } catch (e) {
    // 忽略
  }

  return true;
}
