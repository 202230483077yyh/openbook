#!/usr/bin/env bash
# OpenBook 一键启动脚本
# 用法: ./start.sh [选项]
#
# 选项:
#   --clean       清理 node_modules 后重新安装
#   --reset-data  清空本地 SQLite 数据
#   --skip-deps   跳过依赖安装，直接启动
#   --rebuild     强制重建 better-sqlite3
#   -h, --help    显示帮助

set -e

# ── 颜色 ──
if [ -t 1 ]; then
  RED=$(tput setaf 1)
  GREEN=$(tput setaf 2)
  YELLOW=$(tput setaf 3)
  BLUE=$(tput setaf 4)
  CYAN=$(tput setaf 6)
  BOLD=$(tput bold)
  RESET=$(tput sgr0)
else
  RED= GREEN= YELLOW= BLUE= CYAN= BOLD= RESET=
fi

log()  { echo "${CYAN}[openbook]${RESET} $*"; }
ok()   { echo "${GREEN}[ ok ]${RESET} $*"; }
warn() { echo "${YELLOW}[warn]${RESET} $*"; }
err()  { echo "${RED}[fail]${RESET} $*" >&2; }
step() { echo ""; echo "${BOLD}${BLUE}==>${RESET} ${BOLD}$*${RESET}"; }

# ── 解析参数 ──
CLEAN=0
RESET_DATA=0
SKIP_DEPS=0
REBUILD=0

for arg in "$@"; do
  case "$arg" in
    --clean)       CLEAN=1 ;;
    --reset-data)  RESET_DATA=1 ;;
    --skip-deps)   SKIP_DEPS=1 ;;
    --rebuild)     REBUILD=1 ;;
    -h|--help)
      grep '^#' "$0" | sed 's/^# \?//' | head -15
      exit 0
      ;;
    *)
      err "未知选项: $arg"
      exit 1
      ;;
  esac
done

# ── 切到脚本所在目录 ──
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

step "OpenBook 一键启动 — $(date '+%Y-%m-%d %H:%M:%S')"

# ── 1. 检测平台 ──
OS="$(uname -s)"
case "$OS" in
  Darwin)  PLATFORM="macos"  ;;
  Linux)   PLATFORM="linux"  ;;
  MINGW*|MSYS*|CYGWIN*) PLATFORM="windows" ;;
  *) err "不支持的系统: $OS"; exit 1 ;;
esac
ok "平台: $PLATFORM"

# ── 2. 加载 nvm（如有） ──
load_nvm() {
  export NVM_DIR="${NVM_DIR:-$HOME/.nvm}"
  if [ -s "$NVM_DIR/nvm.sh" ]; then
    # shellcheck disable=SC1091
    \. "$NVM_DIR/nvm.sh"
    return 0
  fi
  return 1
}
load_nvm || true

# ── 3. 检测/安装 Node 22 ──
step "检查 Node.js"

NODE_OK=0
if command -v node >/dev/null 2>&1; then
  NODE_VERSION="$(node --version | sed 's/v//')"
  NODE_MAJOR="${NODE_VERSION%%.*}"
  if [ "$NODE_MAJOR" -ge 18 ]; then
    ok "Node $NODE_VERSION"
    NODE_OK=1
  else
    warn "Node $NODE_VERSION 太旧，需要 >= 18"
  fi
fi

if [ "$NODE_OK" -eq 0 ]; then
  if load_nvm; then
    log "用 nvm 安装 Node 22..."
    nvm install 22
    nvm use 22
    nvm alias default 22
    ok "Node $(node --version)"
  else
    log "nvm 未安装，正在安装..."
    if [ "$PLATFORM" = "windows" ]; then
      err "Windows 请先安装 nvm-windows: https://github.com/coreybutler/nvm-windows/releases"
      exit 1
    fi
    curl -fsSL -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.39.7/install.sh | bash
    load_nvm
    nvm install 22
    nvm use 22
    nvm alias default 22
    ok "Node $(node --version)"
    warn "请重开终端使 nvm 在新会话生效"
  fi
fi

# ── 4. 检测/安装 pnpm ──
step "检查 pnpm"

if command -v pnpm >/dev/null 2>&1; then
  ok "pnpm $(pnpm --version)"
else
  log "安装 pnpm..."
  npm install -g pnpm
  ok "pnpm $(pnpm --version)"
fi

# ── 5. 平台原生模块工具链提示 ──
step "检查原生模块工具链"

case "$PLATFORM" in
  macos)
    if ! xcode-select -p >/dev/null 2>&1; then
      warn "Xcode CLT 未安装，better-sqlite3 编译会失败"
      log "运行: xcode-select --install"
      log "等待安装完成后重新执行本脚本"
      exit 1
    fi
    ok "Xcode CLT 已安装"
    ;;
  linux)
    MISSING=()
    command -v gcc >/dev/null 2>&1 || MISSING+=("build-essential")
    command -v python3 >/dev/null 2>&1 || MISSING+=("python3")
    if [ ${#MISSING[@]} -gt 0 ]; then
      warn "缺少: ${MISSING[*]}"
      if command -v apt-get >/dev/null 2>&1; then
        log "运行: sudo apt-get install -y build-essential python3 libnss3 libatk1.0-0 libatk-bridge2.0-0 libxcomposite1 libxdamage1 libxrandr2 libgbm1 libasound2 libpangocairo-1.0-0 libgtk-3-0"
      elif command -v dnf >/dev/null 2>&1; then
        log "运行: sudo dnf groupinstall 'Development Tools' && sudo dnf install -y nss atk at-spi2-atk libXcomposite libXdamage libXrandr mesa-libgbm alsa-lib pango gtk3"
      fi
      exit 1
    fi
    ok "gcc + python3 已就绪"
    ;;
  windows)
    ok "Windows 跳过工具链检测（请确保已装 windows-build-tools）"
    ;;
esac

# ── 6. 清理（可选） ──
if [ "$CLEAN" -eq 1 ]; then
  step "清理 node_modules"
  rm -rf node_modules
  rm -rf apps/*/node_modules packages/*/node_modules
  ok "已清理"
fi

# ── 7. 重置数据（可选） ──
if [ "$RESET_DATA" -eq 1 ]; then
  step "清空本地数据"
  case "$PLATFORM" in
    macos)   DATA_DIR="$HOME/Library/Application Support/openbook" ;;
    linux)   DATA_DIR="$HOME/.config/openbook" ;;
    windows) DATA_DIR="$APPDATA/openbook" ;;
  esac
  if [ -d "$DATA_DIR" ]; then
    rm -rf "$DATA_DIR"
    ok "已删除: $DATA_DIR"
  else
    log "数据目录不存在，跳过"
  fi
fi

# ── 8. 安装依赖 ──
if [ "$SKIP_DEPS" -eq 0 ]; then
  step "安装依赖"

  # 中国大陆镜像（可选；通过 OPENBOOK_USE_CN_MIRROR=1 启用）
  if [ "${OPENBOOK_USE_CN_MIRROR:-0}" = "1" ]; then
    log "启用中国大陆镜像"
    export ELECTRON_MIRROR="https://npmmirror.com/mirrors/electron/"
    export ELECTRON_BUILDER_BINARIES_MIRROR="https://npmmirror.com/mirrors/electron-builder-binaries/"
  fi

  pnpm install

  # 自动批准原生模块构建（pnpm v9+）
  if [ -f node_modules/.modules.yaml ] && ! grep -q "better-sqlite3" node_modules/.modules.yaml 2>/dev/null; then
    log "批准原生模块构建脚本..."
    pnpm config set --location=project enable-pre-post-scripts true 2>/dev/null || true
  fi

  ok "依赖安装完成"
fi

# ── 9. 重建 better-sqlite3（可选） ──
if [ "$REBUILD" -eq 1 ] || [ ! -f node_modules/.pnpm/better-sqlite3*/node_modules/better-sqlite3/build/Release/better_sqlite3.node ]; then
  step "重建 better-sqlite3"
  pnpm rebuild better-sqlite3 || warn "rebuild 失败，启动时若报错请手动执行: pnpm rebuild better-sqlite3"
fi

# ── 10. 类型检查（轻量，失败仅警告） ──
step "类型检查"
if pnpm typecheck 2>&1 | tail -5; then
  ok "类型检查通过"
else
  warn "类型检查有警告，继续启动..."
fi

# ── 11. 启动 ──
step "启动 OpenBook"
log "应用窗口即将打开。按 Ctrl+C 退出。"
echo ""

exec pnpm dev
