---
sidebar_position: 4
title: 项目结构
description: "剖析 Verum 项目结构——文件、模块、可见性与工作区。"
locale: "zh"
canonicalId: "getting-started/project-structure"
canonicalSha256: "1d8e98cf1df28025"
slug: "/zh/docs/getting-started/project-structure"
---

# 项目结构 {#project-structure}

Verum 项目称为 **cog**。本页介绍项目布局、清单文件、模块系统以及它们如何协同工作。

## cog 的结构剖析 {#anatomy-of-a-cog}

执行 `verum new my-project --profile application` 后：

```
my-project/
├── verum.toml            # 包清单文件（也接受 Verum.toml）
├── README.md             # 脚手架生成
├── .gitignore            # 脚手架生成
├── src/
│   └── main.vr           # 入口文件
├── tests/
│   └── main_test.vr      # 集成测试
├── benches/              # criterion 风格的基准测试
└── examples/             # 可执行示例
```

随着项目规模增长，你可以将 `src/` 组织为模块——即 `.vr` 文件和包含 `mod.vr` 的目录：

```
my-project/src/
├── main.vr
├── lib.vr                # 可选的库根模块
├── config.vr             # 模块：my_project.config
├── handlers/             # 目录模块：my_project.handlers
│   ├── mod.vr            #   该模块的根文件
│   ├── user.vr           #   子模块：my_project.handlers.user
│   └── order.vr          #   子模块：my_project.handlers.order
└── protocols.vr          # 模块：my_project.protocols
```

构建系统会自动识别的可选项目级子目录：

| 目录          | 用途                                                |
|---------------|-----------------------------------------------------|
| `tests/`      | 集成测试——每个文件对应一个独立二进制文件            |
| `benches/`    | Criterion 风格的基准测试                            |
| `examples/`   | 可通过 `verum run --example <name>` 运行的可执行示例 |
| `proofs/`     | 导出的 `.verum-cert` 证明包（由 `@verify(certified)` 生成） |
| `target/`     | 构建产物（已加入 gitignore）。包含 `debug/`、`release/` 以及 `target/smt-cache/`（基于内容寻址的 SMT 结果缓存）。 |
| `verum.lock`  | 依赖锁定文件                                        |

真正必需的只有三项：`verum.toml`、`src/`，以及 `src/` 下的 `main.vr` 或 `lib.vr` 之一。

## `verum.toml` — 清单文件 {#verum-toml-the-manifest}

清单文件描述了 cog 的身份信息和依赖项。规范的文件名为 `verum.toml`（全小写——`verum new` 所生成的形式）；为保持向后兼容，编译器也接受历史上的 `Verum.toml` 拼写，但新项目应坚持使用小写文件名。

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
target       = ""              # "" = host
opt_level    = 0               # 0..3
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
cbgr_mode            = "mixed"   # all | mixed | optimized
async_scheduler      = "work_stealing"
async_worker_threads = 0         # 0 = CPU count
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

这里展示的是执行 `verum new --profile application` 后具有代表性的 `verum.toml`（为便于阅读进行了精简）。完整模式还涵盖 `[codegen]`、`[meta]`、`[protocols]`、`[context]`、`[safety]`、`[test]`、`[debug]`、`[lsp]`、`[registry]` 以及 `[verify.modules]` 等额外配置节。

全部九个 `verify_strategy` 名称——`runtime`、`static`、`formal`、`proof`、`fast`、`thorough`、`reliable`、`certified`、`synthesize`——均可在 `default_strategy` 中使用。各自的具体含义请参阅[渐进式验证](/zh/docs/verification/gradual-verification)。

完整配置模式和所有可配置字段请参阅 [reference/verum-toml](/zh/docs/reference/verum-toml)。

### 配置档案 {#profiles}

`[cog].profile` 为项目选择默认的验证和构建设置：

| 配置档案       | 默认策略         | 构建优化           | 典型用途                     |
|----------------|------------------|--------------------|------------------------------|
| `application`  | `static`         | `balanced`         | 服务端程序、CLI 工具。       |
| `systems`      | `formal`         | `aggressive`       | 系统级代码（操作系统、网络）。 |
| `research`     | `thorough`       | `balanced`         | 以证明为主的探索性开发。     |

你可以在 `[verify]` / `[build]` 配置节中覆盖任意单项设置。

## 模块系统 {#the-module-system}

### 模块文件 {#module-files}

清单中的 cog 名称决定了每个模块路径的第一段。对于名为 `my-project` 的 cog，编译器会将 `src/main.vr` 注册为 `my_project.main`，将 `src/model.vr` 注册为 `my_project.model`。重命名检出目录不会改变这两个路径。嵌套文件会为每一层目录增加一段路径。例如，`src/handlers/mod.vr` 对应 `my_project.handlers`。

嵌套的 cog 拥有自己独立的源码树。当你构建或运行项目时，编译器会从解析出的入口文件开始，一旦遇到包含自身 `verum.toml` 或 `Verum.toml` 的目录，就会停止收集同级模块。因此你可以在其中保留第二个项目，而不会将其函数或其 `main` 并入父 cog。

### 挂载模块 {#mounting-modules}

先在一个空目录中创建如下清单文件：

```toml
[cog]
name = "my-project"
version = "0.1.0"
```

在 `src/model.vr` 中，让同一 cog 内的其他模块能够访问读数结构体的字段值：

```verum
module my_project.model;

public type Reading is {
    public(cog) value: Int,
};

public fn read() -> Result<Reading, Text> {
    Result.Ok(Reading { value: 40 })
}
```

在 `src/main.vr` 中挂载该函数。`reading` 的类型来自其返回签名，因此调用方无需单独挂载 `Reading` 即可使用该字段：

```verum
module my_project.main;
mount my_project.model.{read};

fn main() {
    let reading = read().unwrap();
    print(reading.value + 2);
}
```

在包含清单文件的目录中运行 `verum check`，然后运行 `verum run --tier interpret`。程序将输出 `42`。从字段声明中移除 `public(cog)` 后再次检查。编译器会在字段访问处报告 `E202`，因为 `value` 现在对 `my_project.model` 是私有的。

### 路径 {#paths}

| 根路径  | 含义 |
|---------|------|
| `cog`   | 当前 cog 的根模块 |
| `self`  | 当前模块 |
| `super` | 父模块 |

:::note{title="目前也支持解析 `crate`"}
`crate` 在词法上会被解析为与 `cog` 相同的记号，因此 `crate.types.User` 和 `public(crate)` 也会被接受。`cog` 是规范名称：它是编译单元的正式名称，诊断信息输出的是它，语法规范指定的也是它。请始终编写 `cog`。
:::

### 可见性 {#visibility}

可见性属于每一条声明。`public` 与 `pub` 等价；未加修饰符的声明默认为私有。

当声明到达模块访问检查器时，检查器采用以下规则：

| 修饰符 | 可访问范围 |
|--------|------------|
| `pub` | 任意模块。 |
| `pub(cog)` 或 `pub(crate)` | 同一 cog 中的模块。 |
| `pub(super)` | 仅直接父模块。 |
| `pub(in net)` | 指定模块及其子树。 |
| `private` 或无修饰符 | 仅定义该项的模块。 |
| `internal` 或 `protected` | 在当前检查器中仅定义该项的模块。 |

`internal` 与 `pub(cog)` 不同。在当前检查器中，`protected` 不会向实现类型或子模块授予访问权限。源码导出提取阶段可能会在检查作用域之前就拒绝受限声明；项目加载和限定访问也存在限制。在依赖某个修饰符来建立导入边界之前，请参阅[模块 → 可见性](/zh/docs/language/modules#visibility)。

## 入口点 {#entry-points}

当你向 `verum run --tier interpret` 传入一个源文件时，解释器会在该文件的模块中查找 `main`。同级文件可以为程序提供声明，而不会取代其成为入口点。对于没有 `main` 的普通模块，该命令会报错。可执行脚本仍然可以使用顶层语句。

- **应用程序**（`profile = "application"`）：将 `src/main.vr` 编译为可执行文件。入口点为 `fn main()`，也可以是 `async`。
- **库**（`profile = "systems"` 或 `"research"`）：将 `src/lib.vr` 编译为可分发的 cog。
- **两者兼具**：一个项目可以同时包含这两个文件——`verum build` 会同时生成两种产物。

一个最简的 `main.vr`：

```verum
fn main() {
    print("Hello, World!");
}
```

一个最简的 `lib.vr`：

```verum
pub type UserId is (Int) { self > 0 };

pub fn create_user(name: Text) -> User { ... }
```

## 测试 {#tests}

测试位于 `tests/` 目录。支持三种风格，均会自动发现：

```verum
// tests/arith.vr

// 普通单元测试——不发生 panic 即通过。
@test
fn addition_commutes() {
    assert(1 + 2 == 2 + 1);
}

// 基于属性的测试——测试框架选取 100 组随机 (Int, Int) 对，
// 并将任何失败收缩为最小反例。
@property
fn sort_is_idempotent(xs: List<Int>) {
    assert_eq(xs.sorted().sorted(), xs.sorted());
}

// 参数化表驱动测试——展开为 add[0]..add[2]。
@test
@test_case(0, 0, 0)
@test_case(1, 2, 3)
@test_case(-5, 5, 0)
fn add(a: Int, b: Int, expected: Int) {
    assert_eq(a + b, expected);
}
```

每个文件都会作为独立的顶层程序进行编译；它们共享项目的依赖项，但彼此独立运行。带有 `fn main()` 且没有任何属性的测试文件会被视为一个整文件测试（退出码为 0 即表示通过）。

完整指南请参阅 **[工具链 → 测试](/zh/docs/tooling/testing)**，关于 `@property` 测试框架的深入介绍请参阅 **[工具链 → 基于属性的测试](/zh/docs/tooling/property-testing)**。

运行测试：

```bash
verum test
verum test --filter "addition"             # 按名称过滤
verum test --tier integration              # 仅运行 integration/
verum test --tier aot                      # 在 Tier 1 下运行测试套件
```

## 基准测试 {#benchmarks}

基准测试位于 `benches/` 目录：

```verum
@bench
fn sort_1000_random() using [Benchmark] {
    // 上下文是 `Benchmark`；它为你提供 `Bencher`。
    let xs = random_ints(1000);
    let mut b = Benchmark.new("sort_1000_random");
    b.iter(|| xs.clone().sort());
}
```

运行：

```bash
verum bench
verum bench --filter "sort"
verum bench --baseline baseline
```

## 示例 {#examples}

可运行的示例位于 `examples/` 目录：

```
examples/
├── quickstart.vr       # verum run --example quickstart
└── http_server.vr      # verum run --example http_server
```

每个示例都是一个完整的 Verum 程序（各自包含 `fn main`）。

## 工作区 {#workspaces}

多 cog 工作区共享同一个锁定文件和构建目标目录：

```
my-workspace/
├── verum.toml                 # 工作区根配置
├── Verum.lock                 # 共享锁定文件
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

工作区清单：

```toml
# my-workspace/verum.toml
[workspace]
members = ["core", "api", "cli", "tools/*"]
exclude = ["experiments/*"]

[workspace.dependencies]
# 共享依赖版本
serde = "1.4"
http  = "0.8"
```

各个成员清单可以继承工作区配置：

```toml
# api/verum.toml
[cog]
name    = "api"
version = "0.1.0"

[dependencies]
core  = { path = "../core" }
serde = { workspace = true }       # 从工作区继承
http  = { workspace = true }
```

工作区构建语义请参阅 [tooling/build-system](/zh/docs/tooling/build-system)，发布流程请参阅 [tooling/cog-packages](/zh/docs/tooling/cog-packages)。

## 编译期工作——无需构建脚本 {#compile-time-work-there-is-no-build-script}

Verum **没有 `build.vr`**，构建脚本通常承担的两项工作改为在普通源码中直接完成。这是与 Cargo 刻意做出的差异：构建脚本本质上是使用另一套约定语言编写的第二个程序，类型检查器无法看到它的输出。下面的两种替代方案都由检查 cog 其余部分的同一个编译器进行检查。

**链接原生库**是声明式的——`@ffi` 指明库名，`extern` 声明其符号，链接器命令行则根据模块实际使用的符号自动推导：

```verum
@ffi("sqlite3")
extern {
    fn sqlite3_libversion_number() -> Int32;
}
```

**在编译期读取资源**通过 `meta` 函数完成。它在编译期间配合只读的 `BuildAssets` 上下文运行——提供 `load`、`load_text`、`exists`、`list_dir`、`metadata`、`project_root`、`asset_dirs`——并通过 `CompileDiag` 报告错误，因此缺失资源会成为带有源码位置跨度（span）的编译错误，而不仅仅是输出到 stderr 的一条消息：

```verum
mount core.meta.contexts.{BuildAssets, CompileDiag};
mount core.meta.span.{Span};

meta fn schema_text() -> Text using [BuildAssets, CompileDiag] {
    match BuildAssets.load_text("assets/schema.sql") {
        Result.Ok(text) => text,
        Result.Err(_) => {
            CompileDiag.emit_error("assets/schema.sql is missing", Span.call_site());
            ""
        }
    }
}
```

`BuildAssets` 不能执行写入操作，也不能读取项目边界之外的路径：包含 `..` 的路径会被拒绝。需要生成代码的 `meta` 函数会返回一个 `TokenStream`——请参阅 [meta/overview](/zh/docs/language/meta/overview)。

## `target/` 目录 {#the-target-directory}

`target/` 保存所有构建产物。其目录布局如下：

```
target/
├── debug/              # `verum build` 输出
│   ├── my-project      # 二进制文件（或库的 my-project.cog）
│   └── deps/           # 按 cog 划分的目标文件
├── release/            # `verum build --release` 输出
├── doc/                # `verum doc` 输出（HTML 文档）
├── proof-cache/        # SMT 求解器备忘录（加速重新验证）
└── expand/             # `verum expand` 输出（宏展开结果）
```

`target/` 可以安全删除；它会从头重新生成。`proof-cache/` 值得保留——它保存了已缓存的 SMT 结果，可加速后续验证。

## 忽略规则 {#ignore-patterns}

最小化的 `.gitignore`：

```
target/
Verum.lock              # 应用程序：提交  |  库：不要提交
```

对于应用程序请提交 `Verum.lock`（以保证构建可重现）；对于库则不要提交（由调用方自行决定依赖版本）。

## 最简 verum.toml {#verum-toml-minimum}

绝对最简配置只需四行：

```toml
[cog]
name = "hello"
version = "0.1.0"
edition = "2026"
```

还没有 `src/main.vr`？运行 `verum new hello` 会同时生成清单与入口文件。

## 下一步 {#next}

- **[Hello, World](/zh/docs/getting-started/hello-world)** — 构建一个可运行的程序。
- **[语言概览](/zh/docs/getting-started/tour)** — 10 分钟快速浏览语言特性。
- **[tooling/build-system](/zh/docs/tooling/build-system)** — `verum build` 的工作原理、配置档案与目标平台。
- **[tooling/cog-packages](/zh/docs/tooling/cog-packages)** — 发布与使用 cog 包。
- **[reference/verum-toml](/zh/docs/reference/verum-toml)** — 每个清单字段的完整说明。
- **[language/modules](/zh/docs/language/modules)** — 完整的模块与可见性机制详解。
