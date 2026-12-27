---
sidebar_position: 7
title: "脚本模式"
description: "零样板单文件 Verum 脚本：支持内联求值、按需脚本 prelude、退出码传播、细粒度权限控制，以及解释器或原生 AOT 执行。"
locale: "zh"
canonicalId: "getting-started/script-mode"
canonicalSha256: "fe391abadaafbd1e"
slug: "/zh/docs/getting-started/script-mode"
---

# 脚本模式 {#script-mode}

Verum 脚本是包含顶层语句的单个 `.vr` 文件。
无需 `verum.toml`、显式 `fn main()` 或重复的 `mount` 样板代码，即可使用语言完整的类型系统、内存模型和标准库。

本页介绍脚本模式支持的能力、Verum 脚本的编写与运行方式，以及解析器、CLI 和运行时共同强制执行的契约。

---

## 快速开始 {#quick-start}

将此独立文件保存为 `squares.vr`，并直接使用 `verum run squares.vr` 运行——无需 `Verum.toml` 清单文件：

```verum
fn sum_squares(nums: &List<Int>) -> Int {
    let mut total = 0;
    for n in nums {
        total += n * n;
    }
    total
}

fn main() {
    let values = List.from([1, 2, 3, 4]);
    assert_eq(sum_squares(&values), 30);
    print(f"script-mode ok: sum_squares={sum_squares(&values)}");
}
```

## 源码形式与执行后端 {#two-execution-roles-three-invocation-modes}

Verum 区分 `.vr` 源码可扮演的两种**角色**：

- **Verum 应用程序**声明 `fn main()` 且不含脚本头部。它可在解释器中运行（`verum run file.vr`），也可编译为原生二进制文件（`verum run --aot file.vr` / `verum build file.vr`）。

- **Verum 脚本**在字节偏移 0 处以 `#!` shebang 开头（兼容 UTF-8 BOM），或包含 PEP-723 风格的内联元数据块 `// /// script`。顶层语句会通过合成的入口包装器按源码顺序执行。如果 shebang 可执行文件希望使用显式入口函数，也可以不写顶层语句而声明 `fn main()`。

执行后端决定该入口在 VBC 解释器（Tier 0）还是编译后的原生二进制文件（Tier 1 AOT）中执行：

| 后端 | 源码形式 | 调用方式 | 触发信号 |
|---|---|---|---|
| **解释器** | 应用程序 | `verum run file.vr [-- args…]` | `fn main()`（同步或异步） |
| **AOT** | 应用程序 | `verum run --aot file.vr` / `verum build file.vr` | `fn main()` |
| **解释器** | 脚本 | `verum file.vr [args…]` *或* `./file.vr` | 字节 0 处的 `#!` shebang |
| **解释器** | 脚本 | `verum run [--interp] file.vr [-- args…]` | `#!` 或 `// /// script` |
| **AOT** | 脚本 | `verum run --aot file.vr [-- args…]` | `#!` 或 `// /// script` |
| **独立二进制** | 脚本 | `verum build file.vr` | `#!` 或 `// /// script` |
| **内联 / Stdin** | 脚本 | `verum -e '<code_or_expr>'` / `verum -` | 隐式脚本模式 |
| **监听重跑** | 脚本 | `verum watch file.vr [--aot] [--clear] [-- args…]` | 保存时自动重跑 |

没有 shebang 的 `.vr` 文件不能使用省略形式 `verum file.vr`；直接调用会输出明确的操作提示：

```text
$ verum hello.vr
error: `hello.vr` looks like a Verum source file but is missing a `#!` shebang line.

The bare `verum hello.vr` shorthand is reserved for **scripts**, which must
declare a shebang at byte 0 (e.g. `#!/usr/bin/env verum`). Choose one of:

  • Run as a library/binary entry point:  verum run hello.vr
  • Convert to a script:                  add `#!/usr/bin/env verum` as the first line
```

---

## 你的第一个脚本 {#your-first-script}

将以下内容保存为 `hello.vr` 并添加可执行权限：

```verum
#!/usr/bin/env verum
print("hello from Verum");
```

```bash
chmod +x hello.vr
./hello.vr                  # 操作系统 shebang 执行
verum hello.vr              # 直接调用（Tier 0，缓存 VBC）
verum run --aot hello.vr    # 原生二进制（Tier 1，带 execve 的缓存 AOT）
verum build hello.vr        # 独立原生可执行文件
```

（`verum build` 上的 `-o <FILE>` 专用于配合 `--emit-obj` 或 `--emit-asm` 进行终态产物输出；构建独立原生可执行文件时会写入 `verum build` 打印的默认输出路径。）

编译后的字节码缓存在 `~/.verum/script-cache/`（LZ4 压缩并带自动 LRU 淘汰），编译后的原生二进制缓存在 `~/.verum/script-aot-cache/`。两套缓存都会对入口源码、编译器标识、执行标志、权限策略、语言特性、内置标准库摘要以及所有传递本地依赖进行哈希校验。

---

## 内联求值与标准输入 {#inline-eval-and-stdin}

编写一行命令或 Shell 管道时，可通过 `-e` / `--eval` 直接传入代码，或通过 `-` 从标准输入读取脚本：

```bash
verum -e '21 * 2'                        # 纯表达式自动打印结果：42
verum -e 'let x = 21; print(x * 2)'      # 多语句脚本按原样执行
echo 'print(f"sum={6 * 7}");' | verum -  # 从标准输入读取脚本
```

`-e` 与 `-` 调用完全在内存中执行，既不生成临时文件也不污染磁盘脚本缓存；无论当前工作目录是否存在 `verum.toml`，诊断都会以 `<eval>` 或 `<stdin>` 报告精确的 1 起始行号。

---

## 零样板按需脚本 Prelude {#script-prelude}

日常脚本任务无需编写重复的 `mount` 声明。当脚本引用以下任意未绑定标识符时，编译器只会按需自动注入实际用到的精确 `mount` 声明——对未使用的模块零开销，也不会污染库级 `core.prelude`：

- **进程与环境**：`args`、`arg`、`args_count`、`env`、`env_var`、
  `var`、`var_opt`、`set_var`、`remove_var`、`exit`、`die`
- **文件与路径**：`read_file`、`read_to_string`、`write_file`、`read_bytes`、
  `write_bytes`、`File`、`Path`、`PathBuf`、`fs`
- **数据、文本与 Shell**：`json`、`JsonValue`、`toml`、`Regex`、`sh`、
  `sh_check`、`ShellCommand`、`Escaper`、`glob`、`glob_files`、`glob_dirs`
- **时间与 HTTP**：`Duration`、`Instant`、`Http1Client`

用户声明、显式 `mount` 语句以及顶层 `let` 绑定始终拥有更高优先级，可以干净地遮蔽 prelude 名称。

```verum
#!/usr/bin/env verum
let path = args()[1];
let raw = read_file(&path)?;
let doc = json.parse(&raw)?;
print(f"loaded {raw.len()} bytes");
```

---

## 顶层语句、`?` 传播与 `sh#` 字面量 {#top-level-statements}

在脚本模式下，语句和声明可以按源码顺序自由混写：

```verum
#!/usr/bin/env verum

// 1. let 绑定与顶层 `?` 错误传播（支持 Result 或 Maybe）。
let raw = read_file(&"config.json")?;
let doc = json.parse(&raw)?;

// 2. Shell 命令字面量，对 ${expr} 自动执行 POSIX 转义。
let user_input = "hello world";
let cmd = sh#"echo ${user_input}";
print(cmd.as_text());

// 3. 顶层 defer / errdefer 与 unsafe 块。
defer print("(cleanup ran)");

// 4. 与语句并列的辅助声明。
fn shout(s: Text) -> Text {
    s.to_uppercase()
}

print(shout("done"));
```

- **顶层 `?`**：无需声明返回类型，即可在脚本中同时用于 `Result<T, E>` 和 `Maybe<T>`。遇到 `Err(e)` 或 `None` 时，Tier 0 与 Tier 1 AOT 都会将错误信息输出到 `stderr` 并以非零退出码终止。
- **作用域感知的 `await` 检测**：仅当 `await` 出现在顶层时，脚本才会变为异步。嵌套在 `async { ... }` 块、闭包或 `async fn` 声明内部的 `await` 不会强行将顶层脚本转为异步。
- **Shell 字面量（`sh#"..."`）**：每个 `${expr}` 插值在构造 `ShellCommand` 之前都会通过 `Escaper.posix` 自动完成 Shell 转义。仅在有意拼接受信任的 Shell 语法时才使用 `$unsafe{expr}`。

---

## 退出码 {#exit-codes}

脚本尾部表达式的值在 Tier 0 与 Tier 1 AOT 中按完全一致的规则决定进程退出状态：

### 规则 1 — 尾部 `Int` 直接作为退出码 {#rule-1-tail-int-becomes-the-exit-code}

```verum
#!/usr/bin/env verum
print("doing work");
42
```

```bash
$ ./script.vr; echo "exit=$?"
doing work
exit=42
```

### 规则 2 — 尾部 `Bool` 遵循 Unix 惯例 {#rule-2-tail-bool-follows-unix-convention}

`true` 以 `0`（成功）退出；`false` 以 `1`（失败）退出：

```verum
#!/usr/bin/env verum
let ok = check_thing();
ok
```

### 规则 3 — 其他值均以 `0` 退出 {#rule-3-anything-else-exits-0}

除非脚本发生 panic、通过 `?` 传播失败或调用 `exit(code)`，否则 `Unit`（`()`）、`Float`、`Text` 及结构化值均以 `0` 退出。

---

## 内联元数据（`// /// script`）与 `[profile]` {#frontmatter}

脚本可在可选 shebang 之后（或无 shebang 时的文件开头）使用 `// /// script` … `// ///` 行注释嵌入 TOML 元数据：

```verum
#!/usr/bin/env verum
// /// script
// verum = ">=0.1.0"
// dependencies = [
//   { name = "helpers", path = "./helpers" }
// ]
// permissions = ["fs:read=./data", "env=APP_MODE"]
//
// [profile]
// tier = 1
// opt-level = 2
// verify = "auto"
// ///

let mode = var(&"APP_MODE")?;
print(f"mode={mode}");
```

支持的字段：

- `verum`：最低 Verum 工具链版本要求（semver 约束，执行前检查）。
- `dependencies`：内联 cog 依赖，支持简写形式（`"json@1"`）或表格式写法（`{ name = "helpers", path = "./helpers", version = "...", git = "..." }`）。本地 `path` 依赖同样会被 `verum lsp` 自动解析，用于悬停提示、补全、诊断和跳转定义。
- `permissions`：由运行时强制执行的细粒度权限授予。
- `edition`：语言版本代号（信息性字段）。
- `[profile]`：脚本级默认执行配置（`tier = 0 | 1`、`opt-level = 0..=3`、`verify = "auto" | "runtime" | "proof" | "thorough" | "certified"`）。设置 `tier = 1` 后，无需传递 `--aot` 即可自动采用缓存的 Tier 1 AOT 执行。
- `[run]`：运行期默认设置（包括 `default-permissions = [...]`），会与 `permissions` 和 CLI `--allow` 标志合并生效。

---

## 监听模式 {#watch-mode}

使用 `verum watch` 可在脚本文件或同目录 `.vr` 文件保存时自动重新运行独立脚本：

```bash
verum watch deploy.vr --clear               # Tier 0 解释器
verum watch bench.vr --aot -- --iterations 5 # 透传参数的 Tier 1 AOT
```

---

## 为什么在可验证语言中编写脚本 {#why-scripts-in-a-verified-language}

Verum 脚本继承与编译型应用完全相同的安全与验证保障：

- **精化类型（Refinement types）**：`let port: Int { self >= 1024 && self <= 65535 } = …` 会在脚本执行 I/O 之前完成约束校验。
- **内存安全**：三层 CBGR（**Capability-Based Generational References**）以 `< 15 ns` 的检查预算保护默认 `&T` 引用，而 `&checked T` 在编译期静态证明安全且运行时开销为 `0 ns`。
- **计算属性与显式上下文**：编译期计算属性（`Pure`、`IO`、`Async`、`Fallible`、`Mutates`）与显式 `using [...]` 依赖上下文在脚本和二进制程序中行为一致。
- **完整标准库**：开箱即用 JSON、TOML、HTTP、SQLite、正则、glob、Shell DSL 与结构化并发 nursery。
- **同一套形式化验证器**：为脚本中的函数添加 `@verify(formal)`，即可使用审计库代码所用的同一条验证流水线来验证脚本契约。

---

## 使用权限沙箱隔离脚本 {#sandboxing-scripts-with-permissions}

CLI 在运行时与原生代码检查门控上共同执行显式权限策略。
既未在 frontmatter 中声明 `permissions`、也未传入 CLI 权限标志的源码保持无限制执行。
显式指定 `permissions = []`、`default-permissions = []` 或 `--deny-all` 会启用零授权的全拒绝策略。

### 声明权限 {#declaring-grants}

每项授权由**类型（kind）**与可选的逗号分隔**目标列表**组成：

| 类型 | 含义 | 支持目标限定 |
|---|---|---|
| `fs:read` | 读取文件与元数据 | 是（`fs:read=./data`）— 带词法 `..` 规范化的路径前缀 |
| `fs:write` | 写入、创建、重命名或删除文件 | 是（`fs:write=./out`）— 与 `fs:read` 独立隔离 |
| `net` | TCP/UDP/HTTP 出站与监听 | 是（`net=api.example.com:443`、`net=*.example.com:443`、`net=:8080`） |
| `env` | 读取、枚举（`env.vars()`）与修改环境变量 | 是（`env=PATH,APP_MODE`） |
| `run` | 启动子进程与 Shell 命令 | 是（`run=git`、`run=/usr/bin/env`） |
| `ffi` | 原始 FFI / 系统调用边界 | 是（符号名） |
| `time` | 特权时钟修改 | 否（仅全局授权） |
| `random` | 宿主 CSPRNG 播种 | 否（仅全局授权） |

文件系统授权严格分离读与写并执行词法路径规范化：授予 `fs:read=./data` 允许读取 `./data/file.txt`，拒绝写入 `./data/file.txt`，并阻止 `./data/../secret.txt` 等路径穿越逃逸。环境变量授权既过滤 `env.vars()` 的枚举结果，也门控读取（`var`、`var_opt`）与修改（`set_var`、`remove_var`）。

### CLI 覆盖 {#cli-overrides}

```bash
verum run --allow=fs:read=./logs script.vr    # 添加只读路径前缀授权
verum run --allow=env=APP_MODE script.vr      # 授权单个环境变量键
verum run --deny-all script.vr                # 拒绝所有权限
verum run --allow-all script.vr               # 授予全部作用域
verum script.vr                               # 使用 frontmatter 中的策略
```

CLI 的 `--allow` 标志会在 frontmatter 授权基础上叠加。`--deny-all` 与 `--allow-all` 互斥并覆盖先前的授权配置。权限模式与授权列表都会混入 VBC 和 AOT 缓存键，确保受限运行绝不会复用无限制缓存条目。

### 执行机制：跨层一致的策略模型 {#enforcement-same-policy-model-across-tiers}

* **解释器（Tier 0）**：`PermissionRouter` 在热路径 `(scope, target_id)` 缓存背后同时检查哈希键策略（`PermissionAssert` / 原始系统调用）和结构化字符串目标策略（`check_target`）。被拒绝的文件系统、网络和 Shell 操作返回带类型的 `PermissionDenied` 错误；被拒绝的环境变量或原始系统调用检查则触发权限拒绝 panic。

* **AOT（Tier 1）**：解析后的策略在编译期直接固化进原生二进制文件。无条件允许的 `PermissionAssert` 检查点会被完全消除；被拒绝的检查点降级为无条件错误中止；指定目标的授权则降级为紧凑的目标 ID 检查。

### 强制范围限制 {#enforcement-limits}

脚本权限是语言运行时层的能力控制机制，并非操作系统级容器或内核沙箱。运行时边界表之外的未分类原始 FFI 符号会绕过 FFI 门控，且 `Memory` 与 `Cryptography` 作用域默认保持开放。嵌入式 `Engine`、编译态 `Session` 以及嵌套 `World` 执行路径各自独立管理能力继承。运行不受信任的代码时，应将 Verum 脚本权限与操作系统级隔离机制（容器、seccomp 或 macOS 沙箱配置）结合使用。

### 线格式契约 {#wire-format-contract}

解释器与原生后端针对 `PermissionAssert` 共享稳定的字节标签映射：

| 字节 | 作用域 |
|---|---|
| 0 | `Syscall` |
| 1 | `FileSystem` |
| 2 | `Network` |
| 3 | `Process` |
| 4 | `Memory` |
| 5 | `Cryptography` |
| 6 | `Time` |
| 7 | `FsRead` |
| 8 | `FsWrite` |
| 9 | `EnvRead` |
| 10 | `EnvWrite` |

未知字节值（`>= 11`）统一折叠为 `Syscall`，使畸形调用点在更严格的门控下按默认拒绝失败。

---

## 契约 {#the-contract}

1. **显式脚本信号**：字节 0 处的 `#!` shebang（兼容 BOM）、内联 `// /// script` frontmatter 块，或显式内联／标准输入模式（`verum -e` / `verum -`）会激活脚本解析。
2. **与应用程序清晰隔离**：不含脚本头部的库和应用模块不受影响，不产生任何包装器开销。
3. **跨层一致性**：解释器（Tier 0）与原生 AOT（Tier 1）在入口解析、退出码、顶层 `?` 错误处理、`sh#` 转义以及缓存失效行为上保持一致。
