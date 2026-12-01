# 笨咪日报（BenmiDaily）

一款 **Windows 本地工作日志工具**：以周日历为主体，在网格上拖拽即可按时间段记录「标签 + 时间段 + 正文」，并提供月视图、年视图与按标签分组回顾。数据全部保存在本机，不联网、不登录。

基于 [Neutralino.js](https://neutralino.js.org/) 构建（原生 HTML/CSS/JS + 系统 WebView2），产物仅约 3–5 MB，无需安装 Node、.NET 等任何运行环境，解压即用。

## 特性

- **周视图**：时间轴 08:00–24:00，7 天网格周一开头；空白处拖拽新建日志（30 分钟对齐），点击块编辑 / 删除；块可上下拖动改时间、跨天拖动、上下边缘拉伸调整起止。
- **月视图**：6×7 月历，标签色点、当天总时长，点某天跳转对应周视图。
- **年视图**：12 个月热力格 + 年度汇总（总时长 / 记录天数 / 标签时长占比），点击日期跳转。
- **分组视图**：按标签分组回顾本周 / 本月，组头显示合计时长与条数。
- **标签管理**：内置 6 个示例标签，支持在设置中新增 / 改名 / 改色（12 色色板）/ 删除；同名标签不允许；删除标签后其日志归为「未分类」不丢数据。
- **搜索**：按关键词匹配正文与标签名，点击结果跳转到对应周视图并高亮。
- **导出**：CSV（本周 / 本月 / 全部，UTF-8 带 BOM，Excel 直接打开不乱码）与 JSON 导出；另有「立即备份」与「打开数据目录」。
- **单实例运行**：再次双击 exe 会聚焦已有窗口。
- **数据与备份**：便携模式，`data/logs.json` 单文件原子写入；每日首次启动自动备份（保留最近 30 份）。

## 界面预览

![QQ_2026-12-01_14-38-14.png](C:\Users\10767\Downloads\QQ_2026-12-01_14-38-14.png)

![QQ_2026-12-01_14-39-40.png](C:\Users\10767\Downloads\QQ_2026-12-01_14-39-40.png)

## 环境要求

- Windows 10 / 11 x64
- 系统自带 **WebView2 运行时**（Windows 11 及正常更新的 Windows 10 默认具备）

## 快速开始

### 直接使用（发行版）

从本仓库的 **Releases** 下载 `BenmiDaily-<版本>.zip`，解压后双击 `BenmiDaily.exe` 即可。首启会在 exe 同目录创建 `data/` 存放数据；拷走整个目录即完成迁移。

### 从源码开发运行

```powershell
# 1) 获取 Neutralinojs 运行时（需要网络；已有发行版可跳过）
npx -y @neutralinojs/neu update

# 2) 开发形态直接运行：BenmiDaily.exe + resources/ 目录（exe 需与资源目录同级）
.\BenmiDaily.exe
```

直接双击 `resources/index.html` 无法运行——需通过 Neutralino 启动才能使用文件读写 API。

### 打包发布

```powershell
# 准备好运行时二进制后
Copy-Item BenmiDaily.exe bin\neutralino-win_x64.exe
npx -y @neutralinojs/neu build

# 重命名并重新注入 exe 图标与版本信息
Move-Item dist\BenmiDaily\BenmiDaily-win_x64.exe dist\BenmiDaily\BenmiDaily.exe -Force
npx -y resedit-cli --in dist\BenmiDaily\BenmiDaily.exe --out dist\BenmiDaily\_build.exe `
  --icon resources\icons\appIcon.ico --product-name "笨咪日报" --file-description "笨咪日报" `
  --file-version 0.1.0.0 --product-version 0.1.0.0 --original-filename BenmiDaily.exe --internal-name BenmiDaily
Move-Item dist\BenmiDaily\_build.exe dist\BenmiDaily\BenmiDaily.exe -Force

# 产物位于 dist\BenmiDaily\
```

> 注意：`neutralino.config.json` 必须是**无 BOM** 的 UTF-8，否则 `neu` 会报 invalid configuration。
> 打包产物 `dist/` 与运行时二进制均不在版本库内，请通过 GitHub Releases 分发。

## 数据与备份

- 数据文件：`data/logs.json`（UTF-8），变更后先写临时文件再原子替换。
- 自动备份：每日首次启动复制到 `data/backup/logs-YYYYMMDD.json`，保留最近 30 份。
- JSON 解析失败时不会覆盖原文件，可从 `data/backup/` 恢复。

## 目录结构

```
daily_work_exe/
├─ neutralino.config.json   # Neutralino 配置（窗口 / 资源 / 权限）
├─ resources/               # 全部前端源码
│  ├─ index.html            # 界面骨架
│  ├─ css/app.css           # 样式
│  ├─ icons/                # 应用图标（appIcon.png / appIcon.ico）
│  └─ js/                   # 逻辑模块（main / store / util / week / month / year / group / editor / search / settings / single）
└─ data/                    # 运行时生成（不入库）：logs.json + backup/
```

各模块职责、关键约定与自动化验证要点详见 [dev.md](dev.md)。

## 开发

- 详细开发说明见 [dev.md](dev.md)：目录职责、数据模型、里程碑、真机验证要点。
- 纯原生 JS，无构建框架；修改 `resources/` 下代码后重启 exe 即可生效。

## 第三方组件

- **Neutralinojs**（运行时 + 客户端库 [`resources/js/neutralino.js`](resources/js/neutralino.js)）— Copyright [Neutralinojs 项目](https://neutralinojs.org)，使用 [MIT 许可证](https://github.com/neutralinojs/neutralino.js/blob/main/LICENSE)（与 GPL-3.0 兼容）。

## 许可证

本项目以 **GNU General Public License v3.0** 发布，完整条款见 [LICENSE](LICENSE)。

Copyright (C) 2026 笨咪日报作者。
