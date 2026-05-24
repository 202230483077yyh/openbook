# OpenBook 环境配置文档

版本：v0.1（对应 Phase 0 架构骨架）
适用平台：macOS / Windows / Linux

本文档说明如何在本地配置 OpenBook 的开发环境，从零启动到能跑通 `pnpm dev`。

---

## 1. 系统要求

| 项 | 最低版本 | 推荐版本 | 说明 |
|---|---|---|---|
| 操作系统 | macOS 12 / Windows 10 / Ubuntu 20.04 | 最新 LTS | Electron 33 兼容 |
| Node.js | 18.x | **22 LTS** | 项目锁定 `.nvmrc = 22` |
| pnpm | 9.x | 9.x 或 10.x | monorepo 包管理 |
| Python | 3.10（仅 Phase 2+ 需要） | 3.11 | paper worker 依赖 |
| 磁盘空间 | 2 GB | 5 GB+ | node_modules + Electron + 论文 |
| 内存 | 8 GB | 16 GB+ | LanceDB / 模型推理 |

> **Phase 0 不需要 Python**，仅 Phase 2 引入 GROBID/OCR pipeline 时需要。

---

## 2. 必装依赖

### 2.1 Node.js 22 LTS

**推荐通过 nvm 安装**（多版本管理友好）：

#### macOS / Linux

```bash
# 安装 nvm
curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.39.7/install.sh | bash

# 重新加载 shell（或重开终端）
export NVM_DIR="$HOME/.nvm"
[ -s "$NVM_DIR/nvm.sh" ] && \. "$NVM_DIR/nvm.sh"

# 安装并切换到 Node 22
nvm install 22
nvm use 22
nvm alias default 22

# 校验
node --version   # 应输出 v22.x.x
```

#### Windows

推荐使用 [nvm-windows](https://github.com/coreybutler/nvm-windows)：

```powershell
# 下载并安装 nvm-windows: https://github.com/coreybutler/nvm-windows/releases
nvm install 22.22.2
nvm use 22.22.2
node --version
```

或直接安装官方 [Node.js 22 LTS Installer](https://nodejs.org/)。

### 2.2 pnpm

```bash
npm install -g pnpm

# 校验
pnpm --version   # 应 >= 9.0.0
```

### 2.3 平台专用：原生模块构建工具

OpenBook 依赖 `better-sqlite3`（原生模块），首次安装需要编译工具链。

#### macOS

```bash
xcode-select --install
```

#### Linux (Ubuntu/Debian)

```bash
sudo apt-get update
sudo apt-get install -y build-essential python3 libnss3 libatk1.0-0 \
  libatk-bridge2.0-0 libxcomposite1 libxdamage1 libxrandr2 libgbm1 \
  libasound2 libpangocairo-1.0-0 libgtk-3-0
```

#### Linux (Fedora/RHEL)

```bash
sudo dnf groupinstall "Development Tools"
sudo dnf install -y nss atk at-spi2-atk libXcomposite libXdamage libXrandr \
  mesa-libgbm alsa-lib pango gtk3
```

#### Windows

```powershell
# 以管理员 PowerShell 执行
npm install -g windows-build-tools
```

或安装 [Visual Studio Build Tools](https://visualstudio.microsoft.com/zh-hans/visual-cpp-build-tools/)（勾选 "Desktop development with C++"）。

### 2.4 Git

```bash
git --version  # 任意 2.x+ 即可
```

---

## 3. 克隆并初始化项目

```bash
# 1. 克隆仓库
git clone <your-repo-url> openbook
cd openbook

# 2. 切换到正确的 Node 版本（如已用 nvm）
nvm use   # 自动读取 .nvmrc

# 3. 安装依赖
pnpm install
```

### 3.1 处理 `pnpm install` 提示

首次安装可能提示：

```
[ERR_PNPM_IGNORED_BUILDS] Ignored build scripts: better-sqlite3, electron, esbuild
```

这是 pnpm v9+ 的安全策略。运行：

```bash
pnpm approve-builds
```

按提示选择允许 `better-sqlite3`、`electron`、`esbuild` 三个包构建（空格选择，回车确认）。然后重新：

```bash
pnpm install
```

如果仍未编译原生模块，强制重建：

```bash
pnpm rebuild better-sqlite3
```

---

## 4. 配置 API Key

OpenBook 不在 .env 文件保存 key，**所有 API key 通过应用内 Settings 页面写入本地 SQLite**（首次启动后填）。

如希望提前测试，可以使用任一 OpenAI 兼容的 endpoint：

| 提供方 | API Key 获取 | 默认模型建议 |
|---|---|---|
| OpenAI | https://platform.openai.com/api-keys | `gpt-4o-mini` |
| Anthropic | https://console.anthropic.com/ | `claude-3-5-sonnet-20241022` |
| OpenRouter | https://openrouter.ai/keys | `anthropic/claude-3.5-sonnet` |
| Ollama (本地) | 无需 key | `llama3.1:8b` |
| LM Studio (本地) | 无需 key | 取决于加载的模型 |

> Phase 0 仅实现了 OpenAI Adapter；其他 provider 可填入 OpenAI 兼容 endpoint（如 OpenRouter、Ollama）使用。Anthropic 原生 Adapter 在 Phase 1 加入。

---

## 5. 目录结构速览

```
openbook/
├── apps/desktop/          # Electron 主程序
│   ├── src/main/          # 主进程：DB、IPC、服务
│   ├── src/preload/       # 预加载脚本（contextBridge）
│   └── src/renderer/      # React UI
├── packages/
│   ├── shared/            # 共享类型定义
│   └── model-gateway/     # Model Gateway + Provider Adapters
├── migrations/            # SQLite schema
├── docs/                  # 项目文档
├── pnpm-workspace.yaml
├── package.json
└── .nvmrc                 # 锁定 Node 22
```

---

## 6. 验证安装

依次执行：

```bash
# 1. 类型检查（应全部通过）
pnpm typecheck

# 2. 启动开发模式
pnpm dev
```

`pnpm dev` 应该：

1. 编译 Electron main + preload
2. 启动 Vite dev server（renderer）
3. 自动打开 OpenBook 桌面窗口

首次启动会在用户数据目录创建 SQLite 数据库：

| 平台 | 路径 |
|---|---|
| macOS | `~/Library/Application Support/openbook/openbook-data/openbook.db` |
| Linux | `~/.config/openbook/openbook-data/openbook.db` |
| Windows | `%APPDATA%\openbook\openbook-data\openbook.db` |

---

## 7. 常见问题

### 7.1 `better-sqlite3` 编译失败

```
gyp ERR! find Python ... Could not find any Python ...
```

**原因**：缺 Python（编译时需要） 或 C++ 工具链。

**解决**：

- macOS：`xcode-select --install`
- Linux：见 §2.3
- Windows：`npm install -g windows-build-tools`

然后：

```bash
pnpm rebuild better-sqlite3
```

### 7.2 Electron 下载慢（中国大陆）

设置镜像后再装：

```bash
# .npmrc 全局
echo 'electron_mirror=https://npmmirror.com/mirrors/electron/' >> ~/.npmrc
echo 'electron_builder_binaries_mirror=https://npmmirror.com/mirrors/electron-builder-binaries/' >> ~/.npmrc

# 重新安装
pnpm install
```

### 7.3 `pnpm dev` 报 `Cannot find module '@openbook/shared'`

workspace 链接未生效。重装：

```bash
rm -rf node_modules
rm -rf apps/*/node_modules packages/*/node_modules
pnpm install
```

### 7.4 macOS 启动报「应用已损坏」

未签名导致。开发期临时绕过：

```bash
xattr -cr /path/to/OpenBook.app
```

正式发版需配置 codesign（见 DEPLOYMENT.md §4）。

### 7.5 Linux 缺少系统库

```
error while loading shared libraries: libatk-1.0.so.0
```

执行 §2.3 的 Linux 依赖安装命令。

### 7.6 端口占用

Vite 默认 5173 被占：

```bash
# apps/desktop/electron-vite.config.ts 添加
renderer: {
  server: { port: 5174 },
  // ...
}
```

---

## 8. 推荐 IDE 配置

### VS Code

推荐插件：

- `dbaeumer.vscode-eslint`
- `esbenp.prettier-vscode`
- `bradlc.vscode-tailwindcss`
- `ms-vscode.vscode-typescript-next`
- `Orta.vscode-jest`（后续测试）

`.vscode/settings.json` 建议：

```json
{
  "typescript.tsdk": "node_modules/typescript/lib",
  "editor.formatOnSave": true,
  "editor.codeActionsOnSave": {
    "source.fixAll.eslint": "explicit"
  },
  "tailwindCSS.experimental.classRegex": [
    ["clsx\\(([^)]*)\\)", "\"([^\"]*)\""]
  ]
}
```

---

## 9. 下一步

环境就绪后，参考：

- [DEPLOYMENT.md](./DEPLOYMENT.md) — 开发运行 / 打包 / 发布
- [openbook-design.md](../openbook-design.md) — 完整架构设计
- 启动后在 Settings 填入 API Key，拖入一份 PDF，开始连续追问

---

## 10. 附：完整一键安装（macOS/Linux）

```bash
# Node + pnpm
curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.39.7/install.sh | bash
export NVM_DIR="$HOME/.nvm"
[ -s "$NVM_DIR/nvm.sh" ] && \. "$NVM_DIR/nvm.sh"
nvm install 22
nvm alias default 22
npm install -g pnpm

# 项目
git clone <your-repo-url> openbook
cd openbook
pnpm install
pnpm approve-builds   # 全选 better-sqlite3, electron, esbuild
pnpm rebuild better-sqlite3
pnpm dev
```
