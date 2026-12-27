---
sidebar_position: 8
title: 崩溃诊断
description: Verum 工具链如何捕获 panic 与致命信号，以及如何检查它生成的结构化崩溃报告。
locale: "zh"
canonicalId: "tooling/diagnostics"
canonicalSha256: "7b05d54b226b97d9"
slug: "/zh/docs/tooling/diagnostics"
---

# 崩溃诊断 {#crash-diagnostics}

`verum` 二进制文件会在进程启动时安装崩溃报告器。每次 panic 以及每次致命信号（Unix 上的 `SIGSEGV`、`SIGBUS`、`SIGILL`、`SIGFPE`、`SIGABRT`；Windows 上的 `SetUnhandledExceptionFilter`）都会在磁盘上生成一份结构化报告，包含以下内容：

- 用户运行的命令、工作目录（cwd），以及经过过滤的进程环境变量视图（疑似密钥的键名会被脱敏）；
- 固化的构建身份信息 —— `verum` 版本、Git SHA、构建 profile、目标三元组、`rustc --version`；
- 通过流水线维护的 RAII **面包屑轨迹（breadcrumb trail）** 记录的故障发生时所处的编译器阶段；
- Rust 调用栈回溯（当二进制文件附带 DWARF 行表时可解析为 `file:line`，参见 [调试信息配置](#debug-info-profile)）。

构建元数据来自安装该报告器的可执行文件。`verum` CLI 与其 `lsp` 命令使用相同的内嵌身份信息，包括 Git 修订号与脏状态（dirty state）、目标与构建宿主三元组、编译器版本、构建 profile 及时间戳。不含 Git 元数据的源码归档会将修订号与脏状态报告为 `unknown`。

报告保存在 `~/.verum/crashes/` 下，成对出现为 `.log`（人类可读）与 `.json`（带模式版本）。报告器默认保留最近 50 份，并自动轮转清理较旧的报告。

`verum diagnose` 子命令是面向用户的报告存储库操作接口 —— 包括列出、查看、脱敏、打包和提交。

## 快速开始 {#quick-start}

从 `core.diagnostics` 组装包含 `Location` 与线程元数据的结构化 `PanicReport`，并检查其格式化后的 `file:line:column` 上下文：

```verum
mount core.diagnostics.{Location, PanicInfo, PanicReport};

fn main() {
    let info = PanicInfo {
        message: "index out of range",
        location: Maybe.Some(Location { file: "src/main.vr", line: 42, column: 9 }),
    };
    let report = PanicReport.from_info(info).with_thread_name("worker-1");
    let ctx = report.format_panic_context();
    assert(ctx.contains("src/main.vr:42:9"));
    assert(ctx.contains("worker-1"));
    print("tooling-diag ok");
}
```

## 报告布局 {#report-layout}

```
~/.verum/crashes/
  verum-2026-04-19T05-08-22-d6b3-abcdef-0.log   ← 人类可读
  verum-2026-04-19T05-08-22-d6b3-abcdef-0.json  ← 结构化（schema v1）
```

文件名按时间顺序排列（采用 ISO-8601 日期格式，并用 `-` 代替 `:` 以确保文件系统可移植性）。

### `.log` 示例 {#log-example}

```
=== Verum crash report ===========================================
Report ID:   1538d-19da2a45011-0
Timestamp:   1776550170641 (unix-ms)
Kind:        fatal signal SIGSEGV (11)
Thread:      verum-main
Message:     received fatal signal SIGSEGV (11)

Build:       verum 0.1.0 (release, aarch64-apple-darwin, rustc 1.93.0, git abc1234 clean)
Host:        macos aarch64 (16 cores)
PID:         86925
Cwd:         /Users/me/projects/demo
Args:        verum build ./src/main.vr

Context:
  command:    build
  input:      ./src/main.vr

Breadcrumbs (most recent last):
  [  1611ms] compiler.run_native_compilation     ./src/main.vr   [thread=verum-main]
  [   313ms] compiler.phase.generate_native      ./src/main.vr   [thread=verum-main]
  [    12ms] compiler.codegen.vbc_to_llvm        project          [thread=verum-main]

Backtrace:
   …

Environment (filtered):
  HOME=/Users/me
  LANG=en_US.UTF-8
  TMPDIR=/Users/me/.tmp
  RUST_BACKTRACE=1
===================================================================
```

### `.json` 示例 {#json-example}

```json
{
  "schema_version": 1,
  "report_id": "1538d-19da2a45011-0",
  "timestamp_ms": 1776550170641,
  "kind": { "type": "signal", "name": "SIGSEGV", "signo": 11 },
  "message": "received fatal signal SIGSEGV (11)",
  "location": null,
  "backtrace": "…",
  "thread_name": "verum-main",
  "breadcrumbs": [
    { "phase": "compiler.run_native_compilation", "detail": "./src/main.vr", "thread": "verum-main", "age_ms": 1611 },
    { "phase": "compiler.phase.generate_native",  "detail": "./src/main.vr", "thread": "verum-main", "age_ms": 313  }
  ],
  "context": { "command": "build", "input_file": "./src/main.vr" },
  "environment": {
    "verum_version": "0.1.0",
    "build_profile": "release",
    "build_target":  "aarch64-apple-darwin",
    "build_rustc":   "rustc 1.93.0",
    "build_git_sha": "abc1234",
    "build_git_dirty": "clean",
    "os": "macos",
    "arch": "aarch64",
    "cpu_cores": 16,
    "pid": 86925,
    "cwd": "/Users/me/projects/demo",
    "argv": ["verum", "build", "./src/main.vr"],
    "env": { "HOME": "/Users/me", "RUST_BACKTRACE": "1", … }
  }
}
```

## 面包屑 {#breadcrumbs}

编译流水线通过 RAII 面包屑为其主要阶段插桩 —— 即导向崩溃的阶段名称与各阶段详情轨迹。典型阶段包括：

| 阶段 | 触发时机 |
|-------|------|
| `compiler.run_native_compilation` | AOT 构建驱动器 |
| `compiler.phase.stdlib_loading` | 嵌入式标准库 |
| `compiler.phase.project_modules` | 同级模块 |
| `compiler.phase.load_source` / `.parse` | 前端 |
| `compiler.phase.type_check` | 类型推导 |
| `compiler.phase.verify` | 精化 / SMT |
| `compiler.phase.cbgr_analysis` | CBGR（基于能力与代际的引用）层级分析 |
| `compiler.phase.ffi_validation` | FFI 边界检查 |
| `compiler.phase.rayon_fence` | 在进入 LLVM 前等待 rayon 工作线程 |
| `compiler.phase.generate_native` | LLVM 代码生成 |
| `compiler.codegen.vbc_to_llvm` | 内部 VBC（Verum 字节码）→ LLVM 降级 |
| `compiler.phase.interpret` | Tier 0（VBC 解释器） |

嵌入了 `verum_compiler` / `verum_vbc` 的第三方代码可以通过从 `verum_error::breadcrumb::enter("mytool.stage", file_path)`（Rust 编译器 crate API）获取作用域守卫来推入自己的面包屑。守卫在离开作用域时会自动弹出，因此面包屑的生命周期不会超出其所属的工作范围。

该轨迹容量有界（64 条），并会镜像到跨线程快照中，从而即使故障线程的 TLS 不可访问，信号处理器也依然能够包含它。

## 敏感数据 {#sensitive-data}

报告器对所捕获的内容采取保守策略：

- `argv`、`cwd` 以及面包屑详情会**原样保留**在磁盘报告中。它们仅供运行该构建的开发者本地查看 —— 报告保存在本地，不会自动上传。
- 环境变量会经过过滤。只有 `VERUM_*`、`RUST*`、`CARGO*` 以及精选白名单（`HOME`、`USER`、`LANG`、`TERM`、`TMPDIR`、`LLVM_*` 等）中的变量会被保留。任何名称中包含 `PASSWORD`、`SECRET`、`TOKEN`、`APIKEY`、`PRIVATE`、`SESSION`、`COOKIE`、`CREDENTIAL`、`AUTH` 或 `PASSPHRASE` 的变量，即使本身在白名单中，也会被替换为 `<redacted>`。

对外分享报告时，请使用 `--scrub-paths` 将输出中的 `$HOME` 替换为 `~`，并将当前用户名替换为 `<user>`。磁盘上的原始文件不会被修改。

## `verum diagnose` 命令 {#the-verum-diagnose-command}

```bash
verum diagnose <subcommand> [options]
```

### `list` {#list}

按时间倒序（最新的排在最前）列出 `~/.verum/crashes/` 中的近期报告，每条附带一行摘要（类型、消息、构建信息、最后已知阶段）。

```bash
verum diagnose list                # 最近 20 条
verum diagnose list --limit 50     # 扩大展示窗口
```

### `show` {#show}

将完整报告打印到标准输出（stdout）。默认显示最近的一份报告。

```bash
verum diagnose show                                # 最新的 .log
verum diagnose show path/to/report.log
verum diagnose show --json                         # 结构化格式
verum diagnose show --scrub-paths                  # 可安全分享的输出渲染
```

### `bundle` {#bundle}

将近期的报告（同时包含 `.log` 和 `.json`）打包为单个 `.tar.gz` 压缩包，便于附加到 Issue 中。压缩包内附带的 README 说明了上传位置。

```bash
verum diagnose bundle                              # 最近 5 份 → ./verum-crash-bundle-<ts>.tar.gz
verum diagnose bundle --recent 3 -o report.tgz
verum diagnose bundle --scrub-paths                # 对压缩包内的每个文件进行脱敏
```

`--scrub-paths` 会重写打包后的每个文件 —— `~/.verum/crashes` 下的原始文件保持不变。

### `submit` {#submit}

通过 `gh` CLI 打开一个新的 GitHub Issue。上传前路径始终会进行脱敏；系统会打印 `.tar.gz` 的路径以便用户手动附加（`gh` CLI 在创建 Issue 时不支持直接附加文件）。

```bash
verum diagnose submit                                # verum-lang/verum
verum diagnose submit --repo my/fork --recent 3
verum diagnose submit --dry-run                      # 打印 gh 调用命令
```

需要先执行 `gh auth login`。

### `env` {#env}

打印报告器在安装时捕获的构建/宿主环境快照 —— 无需发生崩溃即可用于诊断“我当前运行的是哪个 `verum`”这类问题。

```bash
verum diagnose env
verum diagnose env --json
```

### `clean` {#clean}

删除 `~/.verum/crashes/` 中的所有报告。

```bash
verum diagnose clean          # 提示确认
verum diagnose clean --yes    # 无人值守模式
```

## 调试信息配置 {#debug-info-profile}

主 `[profile.release]` 为兼顾二进制体积与运行时稳定性而保持剥离调试信息（在 release 中保留 DWARF 会在 macOS 上重新引入 LLVM pass 注册竞态 —— 详见下方说明）。一个专用的配置 profile 会保留行表，从而使崩溃报告的回溯能解析到 `file:line`：

```bash
cargo build --profile release-debug-tables --bin verum
```

这会生成 `target/release-debug-tables/verum` 以及位于二进制文件旁的外部 `.dSYM`（macOS）或 `.dwp`（Linux）调试包。主二进制文件体积保持不变；额外数据存放在调试包中，`backtrace` crate 在解析栈帧时会自动查阅该调试包。

请将 `debug-tables` 构建分发给正在排查已报告缺陷的用户；在生产路径上保持使用主 `release` 构建。**切勿**将 `debug = "line-tables-only"` 并入 `[profile.release]` —— 额外的 DWARF 发射器 pass 会扩大与 rayon 工作线程唤醒路径产生竞态的惰性初始化表面，从而在 `phase_generate_native` 代码生成步骤中重新引入约 70% 的 SIGSEGV 发生率。

## 链接自定义 panic hook {#chaining-your-own-panic-hook}

`crash.install` 会链接到在其之前设置的任何 hook。如果在生成崩溃报告之外你还需要自定义的 panic 指标，请先安装你自己的 hook，然后再调用 `verum_error.crash.install(...)` —— 崩溃报告器会在执行自身逻辑前先委派给先前安装的 hook。

Verum CLI 本身默认**不会**安装来自 `verum_error.panic_handler` 的标准 `PanicLogger`。基准测试表明，这个额外的 hook 会在代码生成竞态路径上显著降低 release 构建的稳定性；而崩溃报告器生成的结构化报告已经包含了 `PanicLogger` 会记录的所有信息，并额外附带面包屑轨迹与环境快照。

## 信号安全注意事项 {#signal-safety-caveats}

该报告器采取尽最大努力（best-effort）的异步信号安全策略，而非严格的异步信号安全。它会：

- 安装在备用信号栈（`sigaltstack`）上，以便即使发生栈溢出也仍能进入处理器；
- 在安装时预先创建报告目录；
- 使用 `backtrace` crate 从信号路径中捕获栈帧（务实的选择 —— 并非严格信号安全，但在开发工具中行之有效）；
- 在写入报告后重新抛出原始信号，以便在 `ulimit -c` 允许的情况下内核仍能生成核心转储（core dump）。

严重故障可能会使全局分配器处于中毒（poisoned）状态；在此情况下 JSON 写入可能会失败，仅保留简短的 stderr 提示。该提示仍会包含报告 ID，以便后续运行能够关联这两个事件。

## 配置 {#configuration}

上述所有行为均由 `verum_error.crash.CrashReporterConfig` 控制：

| 字段 | 默认值 | 控制内容 |
|-------|---------|------------------|
| `app_name` | `"verum"` | 原样用于五个位置的品牌字符串：`=== {Titlecased} crash report ===` 日志头部（首字母自动大写）、人类可读报告中的 `Build: {app_name} {ver} (...)` 行、JSON 信封 `environment` 块中的 `app_name` 字段、`{app_name}: internal compiler error...` 标准错误输出前缀，以及崩溃后显示的 `` run `{app_name} diagnose bundle` `` 提示。嵌入方可覆盖此字段以在一个位置统一更改所有展示面的品牌标识。 |
| `app_version` | `env!("CARGO_PKG_VERSION")` | 镜像到 `EnvSnapshot.verum_version`（为保持模式稳定性而沿用该名称），并渲染在人类可读报告的 Build 行中。 |
| `build` | `BuildIdentity::default()` | 宿主可执行文件的 profile、目标、构建宿主、编译器版本、Git 修订号、脏状态与时间戳。未指定的字段显示为 `not supplied`；CLI 会传入其自身内嵌的身份信息。 |
| `report_dir` | `None` | 未设置时使用 `default_report_dir()`：当 `HOME`（或 `USERPROFILE`）可解析时为 `~/.verum/crashes/`，否则为 `$TMPDIR/verum-crashes` —— 无头 CI 容器通常会命中后者。目录在安装时预先创建，因此信号处理器无需自行创建。 |
| `retention` | `50` | 每次成功写入后轮转清理较旧的报告 —— 轮转器按修改时间（mtime）优先删除最旧的文件。 |
| `capture_backtrace` | `true` | 同时强制设置 `RUST_BACKTRACE=1`，以便即使用户未设置该环境变量，符号化器也能捕获栈帧。 |
| `install_signal_handlers` | `true` | Unix：通过 `sigaltstack` 在备用信号栈上处理 `SIGSEGV` / `SIGBUS` / `SIGILL` / `SIGFPE` / `SIGABRT`。Windows：`SetUnhandledExceptionFilter`。如果宿主进程维护自己的处理器，可设为 `false`。 |
| `redact_sensitive_env` | `true` | 为 true 时，名称匹配 `PASSWORD`/`SECRET`/`TOKEN`/`APIKEY`/`PRIVATE`/`SESSION`/`COOKIE`/`CREDENTIAL`/`AUTH`/`PASSPHRASE`（不区分大小写的子串匹配）的环境变量即使通过了保留列表，也会渲染为 `<redacted>`。仅在需要原始环境变量的调试环境中设为 `false`。 |
| `issue_tracker_url` | `https://github.com/verum-lang/verum/issues/new` | 在崩溃提示的 "Please file an issue at:" 行下原样输出。嵌入方可将其指向自己的问题追踪系统。 |

嵌入编译器的下游工具应当使用适合自身的 `app_name` + `issue_tracker_url` 进行安装，以便其崩溃界面将用户引导至正确的缺陷追踪器。`app_name` 会流经每一个面向用户的渲染表面 —— 日志头部、构建行、JSON 信封、stderr 品牌标识、diagnose-bundle 提示 —— 因此单次覆盖即可在不修改任何渲染代码的情况下重塑整个报告器的品牌形象：

在实践中，嵌入方会构造一个 `CrashReporterConfig`，将 `app_name` 和 `issue_tracker_url` 设为自己的标识符，通过 `build` 提供其内嵌的 `BuildIdentity`，然后调用 `verum_error.crash.install(cfg)`。错误处理库不会从自身的编译过程或运行时环境变量中推导应用身份。

日志头部会将首字母大写，因此 `myapp` 会渲染为 `Myapp`。小写的 `app_name` 会原样用于 stderr 前缀与 `diagnose bundle` 提示，符合小写工具名称的 shell 惯例。

## 渲染配置开关 {#render-configuration-knobs}

直接驱动 `verum_diagnostics::Renderer` 的嵌入方通过 `RenderConfig` 控制输出形态。每个有文档记录的字段都会被消费端遵循（不存在惰性防御选项）：

| 字段                | 默认值 | 控制行为                                          |
|----------------------|---------|--------------------------------------------------------|
| `colors`             | `true`  | 在严重级别 / 源码跨度周围输出 ANSI 转义码。 |
| `context_lines`      | `2`     | 每个标注行上方 / 下方显示的上下文行数。 |
| `show_line_numbers`  | `true`  | 为 `false` 时，行号槽会以等宽空格填充，以保持管道符对齐供下游解析器使用。 |
| `max_line_width`     | `120`   | 限制源码行渲染长度。超过上限的行会以省略号后缀渲染（基于 UTF-8 安全的字符计数切片）。设为 `0` 可禁用截断，用于在压缩源码工作负载下限制诊断大小。 |
| `show_source`        | `true`  | 文件代码片段块的总开关。 |
| `show_suggestions`   | `true`  | 切换是否显示内联修复建议（fix-it）。 |
| `show_doc_urls`      | `true`  | 切换是否显示 `verum-lang.org/errors/<code>` URL 页脚。 |
| `unicode_output`     | `true`  | 使用制表符框线与箭头字形，还是回退为 ASCII。 |
| `terminal_width`     | `80`    | 通过 `Renderer::terminal_width()` 读取的镜像值。渲染器本身不执行软换行（终端会自动处理）；暴露该值是为了让外部组合器（封装进 JSON-RPC 的 LSP 服务器、CI 美化打印器）能够查阅配置的宽度设定。 |
| `relative_paths`     | `false` | 为 `true` 时，文件代码片段头部会从绝对路径中剥离 CWD 前缀。若发生任何失败（CWD 查询错误、跨文件系统挂载、路径不是 CWD 的子路径），则回退到原始路径。 |

## 另请参阅 {#see-also}

- **[参考 → CLI 命令 — `verum diagnose`](/zh/docs/reference/cli-commands#verum-diagnose)** — 完整标志参考。
- **[指南 → 故障排查](/zh/docs/guides/troubleshooting)** — 常见错误排查方案。
- **[社区 → 参与贡献](/zh/docs/community/contributing)** — 如何报告编译器缺陷。
