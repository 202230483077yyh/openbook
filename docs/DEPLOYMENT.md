# OpenBook 运行与部署文档

版本：v0.1（对应 Phase 0）
适用：开发运行、打包构建、桌面端分发

前置：已完成 [SETUP.md](./SETUP.md) 的环境配置。

---

## 1. 三种运行模式

| 模式 | 命令 | 用途 |
|---|---|---|
| Dev（开发） | `pnpm dev` | 热更新、调试 |
| Preview（预览） | `pnpm --filter @openbook/desktop preview` | 验证生产构建 |
| Pack（打包） | `pnpm --filter @openbook/desktop build` + electron-builder | 生成可分发安装包 |

---

## 2. 开发模式

### 2.1 启动

项目根目录执行：

```bash
pnpm dev
```

等价于：

```bash
pnpm --filter @openbook/desktop dev
```

`electron-vite` 会：

1. 用 esbuild 编译 `src/main/` → `out/main/`
2. 编译 `src/preload/` → `out/preload/`
3. 启动 Vite dev server（renderer，默认 `http://localhost:5173`）
4. 拉起 Electron 主进程，加载 dev URL
5. 主进程 / renderer 文件改动均触发 HMR

### 2.2 调试

#### Renderer（React）

主窗口按 **F12** 或 **Cmd/Ctrl+Shift+I** 打开 DevTools。

#### Main 进程

通过 VS Code launch 配置：

`.vscode/launch.json`：

```json
{
  "version": "0.2.0",
  "configurations": [
    {
      "name": "Debug Electron Main",
      "type": "node",
      "request": "launch",
      "cwd": "${workspaceFolder}/apps/desktop",
      "runtimeExecutable": "${workspaceFolder}/node_modules/.bin/electron-vite",
      "windows": {
        "runtimeExecutable": "${workspaceFolder}/node_modules/.bin/electron-vite.cmd"
      },
      "args": ["dev"],
      "outputCapture": "std",
      "console": "integratedTerminal"
    }
  ]
}
```

或终端运行：

```bash
NODE_OPTIONS='--inspect=9229' pnpm dev
```

Chrome 访问 `chrome://inspect` 附加调试。

### 2.3 数据库位置（开发期）

开发模式默认使用 **正式应用数据目录**（见 SETUP §6）。如需隔离：

```bash
# macOS/Linux
ELECTRON_USER_DATA_DIR=/tmp/openbook-dev pnpm dev
```

> 当前 Phase 0 未实现该环境变量，需在 `apps/desktop/src/main/index.ts` 内添加：
> ```ts
> if (process.env.ELECTRON_USER_DATA_DIR) {
>   app.setPath("userData", process.env.ELECTRON_USER_DATA_DIR);
> }
> ```

### 2.4 重置本地数据

```bash
# macOS
rm -rf "$HOME/Library/Application Support/openbook/openbook-data"

# Linux
rm -rf "$HOME/.config/openbook/openbook-data"

# Windows (PowerShell)
Remove-Item -Recurse -Force "$env:APPDATA\openbook\openbook-data"
```

---

## 3. 生产构建

### 3.1 编译产物

```bash
pnpm --filter @openbook/desktop build
```

输出到 `apps/desktop/out/`：

```
out/
├── main/index.js        # 主进程编译产物
├── preload/index.js     # 预加载脚本
└── renderer/            # React 静态资源
    ├── index.html
    └── assets/
```

### 3.2 本地预览

验证构建产物可正常运行：

```bash
pnpm --filter @openbook/desktop preview
```

会启动 Electron 加载 `out/` 而非 dev server。

---

## 4. 打包成桌面应用

Phase 0 尚未集成 `electron-builder`。下面给出推荐配置，可按需启用。

### 4.1 安装 electron-builder

```bash
pnpm --filter @openbook/desktop add -D electron-builder
```

### 4.2 配置 `apps/desktop/electron-builder.yml`

```yaml
appId: com.openbook.app
productName: OpenBook
directories:
  output: release/${version}
  buildResources: build
files:
  - out/**/*
  - "!**/*.map"
  - package.json
extraResources:
  - from: ../../migrations
    to: migrations
asar: true
asarUnpack:
  - "**/better-sqlite3/**/*"

mac:
  category: public.app-category.productivity
  target:
    - target: dmg
      arch: [x64, arm64]
    - target: zip
      arch: [x64, arm64]
  hardenedRuntime: true
  gatekeeperAssess: false
  entitlements: build/entitlements.mac.plist
  entitlementsInherit: build/entitlements.mac.plist

win:
  target:
    - target: nsis
      arch: [x64]
  artifactName: ${productName}-${version}-${arch}.${ext}

linux:
  target:
    - AppImage
    - deb
  category: Office
  maintainer: openbook@example.com

publish: null
```

### 4.3 添加打包脚本

`apps/desktop/package.json` scripts：

```json
{
  "scripts": {
    "build:unpack": "electron-vite build && electron-builder --dir",
    "build:mac": "electron-vite build && electron-builder --mac",
    "build:win": "electron-vite build && electron-builder --win",
    "build:linux": "electron-vite build && electron-builder --linux"
  }
}
```

### 4.4 执行打包

```bash
# 当前平台
pnpm --filter @openbook/desktop build:mac     # 仅 macOS
pnpm --filter @openbook/desktop build:win     # 仅 Windows
pnpm --filter @openbook/desktop build:linux   # 仅 Linux

# 仅打包到目录（调试用，不签名）
pnpm --filter @openbook/desktop build:unpack
```

产物在 `apps/desktop/release/<version>/`。

### 4.5 处理 better-sqlite3 原生模块

打包时必须 **针对 Electron 重编译**：

```bash
pnpm --filter @openbook/desktop exec electron-rebuild -f -w better-sqlite3
```

或在 `apps/desktop/package.json` 添加：

```json
{
  "scripts": {
    "postinstall": "electron-builder install-app-deps"
  }
}
```

---

## 5. 代码签名与公证（生产发布）

### 5.1 macOS

需 Apple Developer ID 证书。环境变量：

```bash
export CSC_LINK=/path/to/cert.p12
export CSC_KEY_PASSWORD='your-password'
export APPLE_ID='you@example.com'
export APPLE_APP_SPECIFIC_PASSWORD='abcd-efgh-ijkl-mnop'
export APPLE_TEAM_ID='ABCD123456'

pnpm --filter @openbook/desktop build:mac
```

`build/entitlements.mac.plist`：

```xml
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>com.apple.security.cs.allow-jit</key>
  <true/>
  <key>com.apple.security.cs.allow-unsigned-executable-memory</key>
  <true/>
  <key>com.apple.security.cs.disable-library-validation</key>
  <true/>
  <key>com.apple.security.network.client</key>
  <true/>
  <key>com.apple.security.files.user-selected.read-write</key>
  <true/>
</dict>
</plist>
```

### 5.2 Windows

需 EV / OV 代码签名证书：

```bash
export CSC_LINK=/path/to/win-cert.pfx
export CSC_KEY_PASSWORD='your-password'
pnpm --filter @openbook/desktop build:win
```

### 5.3 Linux

通常无需签名；AppImage / deb 直接分发。

---

## 6. CI/CD（GitHub Actions 示例）

`.github/workflows/release.yml`：

```yaml
name: Release

on:
  push:
    tags: ["v*"]

jobs:
  build:
    strategy:
      fail-fast: false
      matrix:
        os: [macos-latest, windows-latest, ubuntu-latest]
    runs-on: ${{ matrix.os }}
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 22
      - uses: pnpm/action-setup@v3
        with:
          version: 9
      - run: pnpm install --frozen-lockfile
      - run: pnpm typecheck
      - run: pnpm --filter @openbook/desktop build
      - name: Package
        run: pnpm --filter @openbook/desktop exec electron-builder --publish never
        env:
          GH_TOKEN: ${{ secrets.GITHUB_TOKEN }}
          CSC_LINK: ${{ secrets.MAC_CERT }}
          CSC_KEY_PASSWORD: ${{ secrets.MAC_CERT_PASSWORD }}
          APPLE_ID: ${{ secrets.APPLE_ID }}
          APPLE_APP_SPECIFIC_PASSWORD: ${{ secrets.APPLE_APP_PASSWORD }}
          APPLE_TEAM_ID: ${{ secrets.APPLE_TEAM_ID }}
      - uses: actions/upload-artifact@v4
        with:
          name: openbook-${{ matrix.os }}
          path: apps/desktop/release/**/*
```

---

## 7. 环境变量速查

| 变量 | 作用 | 默认 |
|---|---|---|
| `NODE_ENV` | `development` / `production` | electron-vite 自动设置 |
| `ELECTRON_RENDERER_URL` | dev 模式 renderer URL | `http://localhost:5173` |
| `ELECTRON_USER_DATA_DIR` | 自定义用户数据目录（需自行实现） | 系统默认 |
| `OPENBOOK_LOG_LEVEL` | 日志级别（后续阶段） | `info` |
| `CSC_LINK` / `CSC_KEY_PASSWORD` | 代码签名证书 | — |
| `APPLE_*` | macOS 公证 | — |

---

## 8. 自动更新（后续阶段）

`electron-builder` 内置 [electron-updater](https://www.electron.build/auto-update)。MVP 之后可启用：

```ts
// apps/desktop/src/main/updater.ts
import { autoUpdater } from "electron-updater";

export function setupAutoUpdater() {
  autoUpdater.checkForUpdatesAndNotify();
}
```

`electron-builder.yml` 添加：

```yaml
publish:
  provider: github
  owner: your-org
  repo: openbook
```

---

## 9. 故障排查

### 9.1 `pnpm dev` 启动后白屏

1. F12 看 Console 报错
2. 检查 `out/preload/index.js` 是否存在
3. 确认 `electron-vite.config.ts` 中 preload 路径与 `BrowserWindow` 的 `webPreferences.preload` 一致

### 9.2 IPC 调用 `undefined is not a function`

`window.openbook` 未注入。检查：

1. preload 是否被正确加载（DevTools Console → `window.openbook`）
2. `contextIsolation: true` 时必须用 `contextBridge.exposeInMainWorld`
3. preload 编译产物 `.cjs` vs `.js` 后缀（electron-vite 默认 `.js`）

### 9.3 打包后启动报 `Cannot find module 'better-sqlite3'`

未 `asarUnpack`。检查 `electron-builder.yml`：

```yaml
asarUnpack:
  - "**/better-sqlite3/**/*"
```

或对 native module 重编译：

```bash
pnpm --filter @openbook/desktop exec electron-rebuild
```

### 9.4 打包后 SQLite 找不到 migration 文件

`migrations/` 默认不在 asar 内。两种方案：

**方案 A**：通过 `extraResources` 复制（已在 §4.2 配置）；运行时通过 `process.resourcesPath` 寻址：

```ts
const migrationsDir = app.isPackaged
  ? join(process.resourcesPath, "migrations")
  : join(__dirname, "../../../../migrations");
```

**方案 B**：把 SQL 字符串内联到代码（推荐生产用）：

```ts
import migration001 from "../../../migrations/001_initial.sql?raw";
```

需要 vite 配置 `?raw` import；electron-vite 默认支持。

### 9.5 macOS 上启动报 GPU 错误

加入启动参数：

```ts
app.commandLine.appendSwitch("disable-gpu-sandbox");
```

或 `--disable-gpu`（仅作为最后手段）。

### 9.6 日志在哪里

Phase 0 使用 `console.log`，输出到：

| 平台 | 路径 |
|---|---|
| macOS | `~/Library/Logs/openbook/` |
| Linux | `~/.config/openbook/logs/` |
| Windows | `%APPDATA%\openbook\logs\` |

Phase 1 引入 `electron-log` 后会自动落盘。

---

## 10. 性能与资源

| 指标 | Phase 0 期望 | 监控点 |
|---|---|---|
| 冷启动 | < 3s | `app.whenReady()` 到首屏渲染 |
| 内存（空闲） | < 250 MB | Activity Monitor / Task Manager |
| SQLite 大小（10 篇论文） | < 5 MB | 用户数据目录 |
| 首 token 延迟 | 取决于 provider | `cache_events.created_at` 差值 |

后续 Phase 4 引入 cache hit dashboard 可视化这些指标。

---

## 11. 卸载与清理

完整移除 OpenBook 及其本地数据：

```bash
# macOS
rm -rf /Applications/OpenBook.app
rm -rf "$HOME/Library/Application Support/openbook"
rm -rf "$HOME/Library/Logs/openbook"
rm -rf "$HOME/Library/Caches/openbook"

# Linux
rm /usr/local/bin/openbook  # 或者 AppImage 文件
rm -rf "$HOME/.config/openbook"

# Windows
# 控制面板 → 卸载程序 → OpenBook
Remove-Item -Recurse -Force "$env:APPDATA\openbook"
```

---

## 12. 路线图对应

| Phase | 部署相关交付 |
|---|---|
| **Phase 0**（当前） | 本文 §2-3，能 `pnpm dev` 跑通 |
| Phase 1 | + electron-builder 集成、CI 矩阵构建 |
| Phase 2 | + Python paper-worker（独立子进程或 Docker） |
| Phase 4 | + 自动更新、cache dashboard |
| Phase 5 | + 用户数据导入导出、加密存储（SQLCipher） |
| Phase 6 | + 插件市场、MCP server 安装 |

---

## 13. 速查卡

```bash
# 日常开发
pnpm dev

# 类型检查
pnpm typecheck

# 生产构建（不打包）
pnpm --filter @openbook/desktop build

# 打包当前平台（需先配置 electron-builder）
pnpm --filter @openbook/desktop build:mac     # / build:win / build:linux

# 重置数据
rm -rf ~/Library/Application\ Support/openbook    # macOS
rm -rf ~/.config/openbook                          # Linux

# 重建原生模块
pnpm rebuild better-sqlite3
```
