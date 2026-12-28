---
sidebar_position: 6
title: "项目结构"
description: "Verum 项目的组成结构 —— 文件、模块、可见性与工作区。"
locale: "zh"
canonicalId: "getting-started/project-structure"
canonicalSha256: "ac9ca3dfc4318729"
slug: "/zh/docs/getting-started/project-structure"
---

# 项目结构 {#project-structure}

Verum 项目被称为 **cog**。本页介绍项目布局、清单文件、模块系统，以及这些部分如何协同工作。

## cog 的结构 {#anatomy-of-a-cog}

执行 `verum new my-project --profile application` 后：

```
my-project/
├── verum.toml            # 包清单文件（也接受 Verum.toml）
├── README.md             # 脚手架生成的说明文档
├── .gitignore            # 脚手架生成的忽略配置
├── src/
│   └── main.vr           # 程序入口点
├── tests/
│   └── main_test.vr      # 集成测试
├── benches/              # 内置基准测试（verum bench）
└── examples/             # 可执行示例
```

随着项目规模增长，你可以将 `src/` 组织为多个模块 —— `.vr` 文件与包含 `mod.vr` 的目录：

```
my-project/src/
├── main.vr
├── lib.vr                # 可选的库根文件
├── config.vr             # 模块：my_project.config
├── handlers/             # 目录模块：my_project.handlers
│   ├── mod.vr            #   该模块的根文件
│   ├── user.vr           #   子模块：my_project.handlers.user
│   └── order.vr          #   子模块：my_project.handlers.order
└── protocols.vr          # 模块：my_project.protocols
```

构建系统会自动识别的可选项目级子树：

| 目录 | 用途 |
|---------------|-----------------------------------------------------|
| `tests/` | 集成测试 —— 每个文件对应一个独立二进制测试程序 |
| `benches/` | 内置统计基准测试，可通过 `verum bench` 运行 |
| `examples/` | 可执行示例，可通过 `verum run examples/<name>.vr` 运行 |
| `proofs/` | 可选的定理证书目录（`verum elaborate-proof` 默认输出到 `<source-dir>/elaborated/*.vproof`；可通过 `--output-dir` 覆盖；通用的外部项目证明导出尚不可用） |
| `target/` | 构建产物（已加入 gitignore）：`debug/`、`release/`、`doc/`，以及使用 `--closure-cache` 时生成的 `target/.verum_cache/closure-hashes/`。默认验证缓存位于 `.verum/verify-cache`（可通过 `[verify].cache_dir` 配置）。 |
| `verum.lock` | 依赖锁文件（首字母大写的 `Verum.lock` 同样受支持） |

只有三项是必需的：`verum.toml`、`src/`，以及 `src/` 内的 `main.vr` 或 `lib.vr` 之一。

## `verum.toml` —— 项目清单 {#verum-toml-the-manifest}

项目清单描述了 cog 的身份标识与依赖项。CLI 会优先探测 `Verum.toml`，若不存在则回退到 `verum.toml`（`verum new` 当前默认生成 `verum.toml`）。每个项目只保留一个清单文件即可。

:::info{title="核心标准库与外部依赖"}
`core`（Verum 标准库）已预编译并内置于 `verum` 工具链中——你可以直接 `mount core.*`，无需下载外部包。`verum new` 等模板仍可能在 `[dependencies]` 中记录 `stdlib = "0.1"` 作为兼容性标记，而第三方 cog 则通过注册表版本、本地 `path` 条目或 `git` 坐标解析。
:::

```toml
[cog]
name        = "my-project"
version     = "0.1.0"
description = "Verum URL shortener"
license     = "Apache-2.0 OR MIT"
authors     = ["Alice Smith <alice@example.com>"]
keywords    = []
categories  = []

[language]
profile     = "application"     # application | systems | research

[dependencies]
stdlib       = "0.1"
serde        = "1.4"
http         = { version = "0.8", features = ["tls"] }
my-utils     = { path = "../utils" }
security     = { git = "https://github.com/verum-lang/security-ext", tag = "v0.3" }
optional-dep = { version = "2.0", optional = true }

[dev_dependencies]
test-helpers = { path = "../test-helpers" }
proptest     = "1.0"

[features]
default      = ["tls"]
tls          = []
metrics      = ["dep:optional-dep"]

[verify]
default_strategy       = "formal"   # runtime | static | formal | proof | fast | thorough | reliable | certified | synthesize
solver_timeout_ms      = 10000
enable_telemetry       = true
persist_stats          = true
fail_on_divergence     = true
profile_slow_functions = true

[build]
# `strict_codegen` 与 `windows_subsystem` 已在代码生成中生效；
# `target`、`opt_level`、`incremental`、`lto`、`codegen_units` 与 `panic`
# 为前瞻性配置项（当前有效控制项为 [llvm].target_triple / --target、
# [profile.*] 以及 [linker].lto）。
target       = "native"        # "native" = 宿主机目标
opt_level    = 2               # 0..3
incremental  = false
lto          = false
panic        = "unwind"        # unwind | abort

[profile.release]
tier            = "1"
verification    = "runtime"
opt_level       = 3
debug           = false
overflow_checks = false
lto             = true

[runtime]
cbgr_mode            = "mixed"   # managed | checked | mixed | unsafe
async_scheduler      = "work_stealing"
async_worker_threads = 0         # 0 = CPU 核心数
futures              = true
nurseries            = true

[types]
dependent              = true
refinement             = true
cubical                = true
higher_kinded          = true
universe_polymorphism  = false
coinductive            = true
quotient               = true
instance_search        = true
coherence_check_depth  = 16
```

以上内容反映了执行 `verum new --profile application` 后具有代表性的 `verum.toml`，为便于阅读已做精简。完整模式还涵盖 `[codegen]`、`[meta]`、`[protocols]`、`[context]`、`[safety]`、`[test]`、`[debug]`、`[lsp]`、`[registry]` 以及 `[verify.modules]` 等节。

`[verify].default_strategy` 接受九个值：`runtime`、`static`、`formal`、`proof`、`fast`、`thorough`、`reliable`、`certified` 和 `synthesize`（任何其他值都会导致清单校验失败）。`[profile.*].verification` 接受 `none`、上述同样的九种策略，以及不带下划线的小写拼写 `complexitytyped`、`coherentstatic`、`coherentruntime` 和 `coherent`（不存在 `assume` 配置档级别）。全部十三种策略——包括带下划线的 `complexity_typed`、`coherent_static`、`coherent_runtime` 和 `coherent` 拼写——以及受审计追踪的 `assume` 逃逸舱门，均可在源码级的 `@verify(...)` / `@assume(...)` 属性中使用。（对于 CBGR 策略，`[runtime].cbgr_mode` 接受 `managed`、`checked`、`mixed` 或 `unsafe`，而 `[profile.*].cbgr_checks` 接受 `all`、`optimized`、`proven` 或 `audit-points`。）有关每种策略的具体行为，请参阅[渐进式验证](/zh/docs/verification/gradual-verification)。

完整模式与每个可配置字段请参阅 [reference/verum-toml](/zh/docs/reference/verum-toml)。

### 配置档案（Profiles） {#profiles}

`[language].profile` 用于选择项目的默认语言能力与验证设置：

| 配置档案 | `unsafe` 块 | 默认验证策略（`dev` / `release`） | 典型用途 |
|---------|-----------------|------------------------------------------|-------------|
| `application`（默认） | 禁止 | `runtime` / `runtime` | 服务端、CLI 工具、Web API（默认安全）。 |
| `systems` | 允许 | `runtime` / `runtime` | 分配器、驱动、FFI、操作系统及底层代码。 |
| `research` | 禁止 | `formal` / `certified` | 依赖类型、形式化证明、SMT 密集型工作。 |

你可以在 `[verify]`、`[safety]`、`[llvm]`、`[linker]` 或 `[profile.*]` 中覆盖任意单项设置。

## 模块系统 {#the-module-system}

### 模块文件 {#module-files}

清单中的 cog 名称决定了每个模块路径的第一部分。对于名为 `my-project` 的 cog，编译器会将 `src/main.vr` 注册为 `my_project.main`，将 `src/model.vr` 注册为 `my_project.model`。重命名检出目录不会改变这两个路径。嵌套文件会为每一层目录添加一个路径段。例如，`src/handlers/mod.vr` 拥有 `my_project.handlers`。

嵌套 cog 拥有各自独立的源码树。当你构建或运行一个项目时，编译器会从解析出的入口文件出发，一旦遇到带有独立 `verum.toml` 或 `Verum.toml` 的目录，便停止收集同级模块。你可以在其中存放第二个项目，而不会将其函数或 `main` 加入父 cog。

### 挂载模块 {#mounting-modules}

先在一个空目录中创建如下清单文件。

```toml
[cog]
name = "my-project"
version = "0.1.0"
```

在 `src/model.vr` 中，让本 cog 内的其他模块能够访问读数的 `value` 字段。

```verum
module my_project.model;

public type Reading is {
    public(cog) value: Int,
};

public fn read() -> Result<Reading, Text> {
    Result.Ok(Reading { value: 40 })
}
```

在 `src/main.vr` 中挂载该函数。`reading` 的类型来自其返回签名，因此调用方无需单独挂载 `Reading` 即可使用该字段。

```verum
module my_project.main;
mount my_project.model.{read};

fn main() {
    let reading = read().unwrap();
    print(reading.value + 2);
}
```

在包含清单文件的目录中运行 `verum check`，随后运行 `verum run --tier interpret`。程序将输出 `42`。若从字段声明中移除 `public(cog)` 并再次检查，编译器会在字段访问处报告 `E202`，因为 `value` 此时仅对 `my_project.model` 私有。

### 路径 {#paths}

| 根路径 | 含义 |
|------|---------|
| `cog` | 当前 cog 的根模块 |
| `self` | 当前模块 |
| `super` | 父模块 |

:::note{title="目前 crate 同样可被解析"}
`crate` 会被词法分析为与 `cog` 相同的标记，因此 `crate.types.User` 和 `public(crate)` 也能被接受。`cog` 是规范名称：它是该编译单元的正式称呼、诊断信息打印的名称，也是文法所指定的名称。请始终编写 `cog`。
:::

### 可见性 {#visibility}

可见性归属于每条声明。`public` 是规范关键字（`pub` 作为同义词也被接受）；未加修饰的声明默认为私有。

当条目进入模块访问检查器时，检查器使用以下规则：

| 修饰符 | 可访问范围 |
|----------|-----------------|
| `public` | 任意模块。 |
| `public(cog)` | 同一 cog 内的模块。 |
| `public(super)` | 仅直接父模块。 |
| `public(in net)` | 指定模块及其子树。 |
| `private` 或无修饰符 | 仅定义该条目的模块。 |
| `internal` 或 `protected` | 在当前检查器中仅定义该条目的模块。 |

`internal` 不同于 `public(cog)`。`protected` 并不会通过此检查向实现类型或子模块授予访问权限。源码导出提取阶段可能会在检查作用域之前就拒绝受限声明；项目加载与限定路径访问也存在限制。在依赖修饰符来建立导入边界之前，请参阅[模块 → 可见性](/zh/docs/language/modules#visibility)。

## 入口点 {#entry-points}

当你将源文件传给 `verum run --tier interpret` 时，解释器会在该文件的模块中查找 `main`。同级文件可以为程序提供声明，而不会接管程序入口。对于没有 `main` 的常规模块，该命令会报错。可执行脚本仍可使用顶层语句。

- **二进制程序**（`verum new my-app`，默认 `--template binary`）：将 `src/main.vr` 编译为可执行文件。入口点是 `fn main()`，它可以是 `async` 的。
- **库**（`verum new my-lib --lib` 或 `--template library`）：将 `src/lib.vr` 编译为可复用的 cog。
- **两者兼具**：一个 cog 可以同时包含 `src/main.vr` 和 `src/lib.vr`。
- **语言配置档案**（`[language].profile`：`application`、`systems` 或 `research`）与二进制/库目录布局相互正交。

一个最简的 `main.vr`：

```verum
fn main() {
    print("Hello, World!");
}
```

一个最简的 `lib.vr`：

```verum
public type UserId is (Int) { self > 0 };

public fn create_user(name: Text) -> User { ... }
```

## 测试 {#tests}

测试位于 `tests/` 目录。以下三种风格都会被自动发现：

```verum
// tests/arith.vr

// 普通单元测试 —— 当且仅当未发生 panic 时通过。
@test
fn addition_commutes() {
    assert(1 + 2 == 2 + 1);
}

// 基于属性的测试 —— 测试框架默认生成 256 组随机 List<Int> 输入，
// 并将任何失败用例缩减为最小反例。
@property
fn sort_is_idempotent(xs: List<Int>) {
    assert_eq(xs.sorted().sorted(), xs.sorted());
}

// 参数化表驱动测试 —— 展开为 add[0]..add[2]。
@test
@test_case(0, 0, 0)
@test_case(1, 2, 3)
@test_case(-5, 5, 0)
fn add(a: Int, b: Int, expected: Int) {
    assert_eq(a + b, expected);
}
```

每个文件都会作为独立的顶层程序进行编译；它们共享项目的依赖项，但彼此独立运行。带有 `fn main()` 且没有任何属性的测试文件会被视为一个整文件测试（退出码为 0 即表示通过）。

完整指南请参阅 **[工具链 → 测试](/zh/docs/tooling/testing)**，深入了解 `@property` 测试框架请参阅 **[工具链 → 基于属性的测试](/zh/docs/tooling/property-testing)**。

运行测试：

```bash
verum test
verum test --filter "addition"             # 按名称子串匹配
verum test --interp                        # Tier 0 解释器（--tier interpret）
verum test --aot                           # Tier 1 原生 AOT（--tier aot，默认）
```

## 基准测试 {#benchmarks}

Verum 内置了一套统计学基准测试框架（`verum bench`），支持预热预算、自适应采样、异常值报告以及保存基准线。基准测试位于 `benches/` 目录：

```verum
@bench
fn sort_1000_random() {
    let mut xs = random_ints(1000);
    xs.sort();
}
```

`verum bench` 会自动发现无参数的 `@bench` 函数并直接计时运行（使用 `--interp` 时在 Tier 0 进程内运行，默认情况下则通过合成驱动二进制文件在 Tier 1 AOT 上运行）。

运行：

```bash
verum bench
verum bench --filter "sort"
verum bench --save-baseline main
verum bench --baseline main
verum bench --interp                       # Tier 0 进程内执行（--tier interpret）
```

## 示例 {#examples}

可运行的示例位于 `examples/` 目录：

```
examples/
├── quickstart.vr       # verum run examples/quickstart.vr
└── http_server.vr      # verum run examples/http_server.vr
```

每个示例都是一个完整的 Verum 程序（拥有自己的 `fn main`）。

## 工作区 {#workspaces}

多 cog 工作区共享同一个锁文件与构建目标目录：

```
my-workspace/
├── verum.toml                 # 工作区根配置
├── verum.lock                 # 共享锁文件（也识别 Verum.lock）
├── target/                    # 共享构建目标目录
├── core/
│   ├── verum.toml
│   └── src/lib.vr
├── api/
│   ├── verum.toml
│   └── src/main.vr
└── cli/
    ├── verum.toml
    └── src/main.vr
```

工作区清单文件：

```toml
# my-workspace/verum.toml
[workspace]
members = ["core", "api", "cli", "tools/*"]
exclude = ["experiments/*"]
```

各个成员清单通过 `path` 引用本地同级 cog，并显式声明外部依赖的版本：

```toml
# api/verum.toml
[cog]
name    = "api"
version = "0.1.0"

[language]
profile = "application"

[dependencies]
core  = { path = "../core" }
serde = "1.4"
http  = "0.8"
```

有关工作区构建语义请参阅 [tooling/build-system](/zh/docs/tooling/build-system)，有关发布请参阅 [tooling/cog-packages](/zh/docs/tooling/cog-packages)。

## 编译期工作 —— 没有构建脚本 {#compile-time-work-there-is-no-build-script}

Verum **没有 `build.vr`**，通常由构建脚本承担的两项工作改由普通源码直接处理。这是与 Cargo 刻意为之的设计差异：构建脚本本质上是第二个程序，使用一套约定俗成的第二语言，其输出对类型检查器而言是不可见的。下面两种替代方案都由检查 cog 其余代码的同一个编译器进行检查。

**链接原生库**是声明式的 —— `@ffi` 指定库名，`extern` 声明其符号，而链接器参数行会根据模块实际使用的符号自动推导：

```verum
@ffi("sqlite3")
extern {
    fn sqlite3_libversion_number() -> Int32;
}
```

**在编译期读取资源文件**由 `meta` 函数完成。它在编译期间携带只读的 `BuildAssets` 上下文运行 —— 提供 `load`、`load_text`、`exists`、`list_dir`、`metadata`、`project_root`、`asset_dirs` —— 并通过 `CompileDiag` 报告问题，因此缺失资源文件会表现为带源码位置的编译错误，而不是打印到 stderr 的消息：

```verum
mount core.meta.contexts.{BuildAssets, CompileDiag};
mount core.meta.span.{MetaSpan};

meta fn schema_text() -> Text using [BuildAssets, CompileDiag] {
    match BuildAssets.load_text("assets/schema.sql") {
        Result.Ok(text) => text,
        Result.Err(_) => {
            CompileDiag.emit_error("assets/schema.sql is missing", MetaSpan.call_site());
            ""
        }
    }
}
```

`BuildAssets` 无法执行写入操作，也无法读取项目边界之外的路径：包含 `..` 的路径会被拒绝。需要生成代码的 `meta` 函数会返回一个 `TokenStream` —— 请参阅 [meta/overview](/zh/docs/language/meta/overview)。

## `target/` 目录 {#the-target-directory}

`target/` 存放所有构建产物。其目录布局如下：

```
target/
├── debug/                      # `verum build` 输出
│   ├── my-project              # 已编译的二进制文件（`target/<debug|release>/<cog.name>`）
│   └── deps/                   # 按 cog 划分的目标文件
├── release/                    # `verum build --release` 输出
├── cog-vbca/                   # `verum cog precompile` 归档文件（`.vbca`）
├── doc/                        # `verum doc` 输出（HTML 文档）
└── .verum_cache/
    └── closure-hashes/         # `verum verify --closure-cache` 增量缓存
```

删除 `target/` 是安全的，它会从头重新生成。默认的磁盘验证缓存位于 `target/` 之外的 `.verum/verify-cache`（可通过 `[verify].cache_dir` 配置）——保留它可以加快后续验证速度。

## 忽略规则 {#ignore-patterns}

一个最小化的 `.gitignore`：

```
target/
verum.lock              # 应用程序：提交  |  库：不要提交
```

对于应用程序，请提交 `verum.lock`（或 `Verum.lock`）以保证构建可复现；对于库项目，请勿提交它，以便使用方自行解析依赖版本。CLI 会优先探测 `Verum.lock`，然后回退到 `verum.lock`。

## 最小化 verum.toml {#verum-toml-minimum}

最简项目清单只需声明 cog 的身份信息与语言配置档案：

```toml
[cog]
name = "hello"
version = "0.1.0"

[language]
profile = "application"
```

还没有 `src/main.vr`？运行 `verum new hello` 即可同时生成两者。

## 下一步 {#next}

- **[Hello, World](/zh/docs/getting-started/hello-world)** —— 构建一个可运行的程序。
- **[语言导览](/zh/docs/getting-started/tour)** —— 在 10 分钟内快速浏览语言特性。
- **[tooling/build-system](/zh/docs/tooling/build-system)** —— `verum build` 的工作原理、配置档案与构建目标。
- **[tooling/cog-packages](/zh/docs/tooling/cog-packages)** —— 发布与使用 cog 包。
- **[reference/verum-toml](/zh/docs/reference/verum-toml)** —— 清单文件的全部字段参考。
- **[language/modules](/zh/docs/language/modules)** —— 完整的模块与可见性机制说明。
