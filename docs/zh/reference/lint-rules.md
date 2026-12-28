---
sidebar_position: 12
title: Lint 规则
description: "Verum 文档：Lint 规则。"
locale: "zh"
canonicalId: "reference/lint-rules"
canonicalSha256: "2c3c10c6d8c3156f"
slug: "/zh/docs/reference/lint-rules"
---

# Lint 规则目录 {#lint-rules-catalogue}

此处收录的 lint 规则分为四大类别——**安全性（safety）**、**验证（verification）**、**性能（performance）**与**代码风格（style）**——当你选择不同预设时，每个类别具有明确语义：

- `strict` 预设会将所有**安全性**与**验证**警告提升为 *error*。需要严格“零容忍”门禁的 CI 流水线会使用此预设。
- `relaxed` 预设会将 warning 降级为 *info*，将 info 降级为 *hint*。适合在 IDE 中作为友好的建议模式使用，绝不中断构建。
- `recommended` 预设（默认）使每条规则保持其内置严重级别，是二者的折中方案。

每条规则都有一个稳定的 kebab-case 名称。无论是在 `[lint.severity]`、`@allow / @deny / @warn` 属性中，还是在 `--severity` 过滤器中，你传入的都是同一个名称——linter 从不要求你为同一规则记忆两种拼写。

如需直接从命令行二进制文件查看或打印规则，无需离开终端：

```bash
verum lint --list-rules                # 按字母顺序列出所有规则及其类别
verum lint --explain unused-import     # 查看单条规则的完整文档与示例
```

关于配置方式，请参阅 **[参考 → Lint 配置](/zh/docs/reference/lint-configuration)**。
关于 CLI 用法，请参阅 **[参考 → CLI 命令 → `verum lint`](/zh/docs/reference/cli-commands#verum-lint)**。

:::tip{title="规则文档模板"}
下文每条规则的条目均遵循统一结构：

- `` ### `<rule-name>` — *<level>* [— <category>] `` 标题。
- 一句话摘要，说明该规则捕获的缺陷模式。
- **触发示例（fires-on）**——能够触发该规则的最简代码片段。
- **静默示例（silent-on）**——展示修正后的写法。
- 配置选项（若该规则提供配置项），位于 `[lint.<section>]` 下。
- 相关规则的交叉引用。

编写自定义规则时也请遵循相同模板——生成的文档页面将与目录的其余部分保持一致风格。
:::

## 验证（Verification） {#verification}

Verum 独有。这些规则覆盖了精化类型、形式化验证以及证明正确性方面的缺口——其他语言因缺少这一语义层而无法表达这些检查。

### `unchecked-refinement` — *warn* {#unchecked-refinement-warn}

带有精化类型参数或返回值的函数缺少 `@verify` 注解。精化类型描述了一项静态义务；从不证明它的函数相当于把检查工作推给运行时。

```verum
// 触发
public fn divide(a: Int, b: Int{ it != 0 }) -> Int {
    a / b
}

// 静默该 lint — 此义务现已受到形式化检查。
@verify(formal)
public fn divide(a: Int, b: Int{ it != 0 }) -> Int {
    a / b
}
```

### `redundant-refinement` — *hint* — AST 驱动 {#redundant-refinement-hint-ast-driven}

恒为 `true` 的精化谓词相对未精化的基础类型没有增加任何约束——去掉 `{ … }` 以简化类型。

```verum
// 触发（谓词恒为 true）
type Always is Int{ true };

// 静默 — 该约束边界具有实际意义
type Pos is Int{ it > 0 };
```

### `empty-refinement-bound` — *error* — AST 驱动 {#empty-refinement-bound-error-ast-driven}

精化约束范围**没有任何栖居值（no inhabitants）**——该类型永远不可能有合法值。这几乎总是复制粘贴错误。诊断信息会打印出空区间：

```verum
type Empty is Int{ it > 100 && it < 50 };
//   ^^^^^ refinement predicate has no inhabitants:
//         bound `101..=49` is empty
```

### `unrefined-public-int` — *warn* {#unrefined-public-int-warn}

公共函数接收或返回未经精化的原始 `Int` / `Text` 参数。类型系统无法表达使用约束，因此任何调用方都可以传入任意值，bug 只能在运行时暴露。默认关闭；通过以下配置开启：

```toml
[lint.refinement_policy]
public_api_must_refine_int  = true
public_api_must_refine_text = false
```

```verum
// 触发（原始 Int 参数）
public fn add(a: Int, b: Int) -> Int { a + b }

// 静默 — 用法已在类型层面显式约束
public fn add(a: Int{ it > 0 }, b: Int{ it > 0 }) -> Int { a + b }
```

### `verify-implied-by-refinement` — *warn* {#verify-implied-by-refinement-warn}

函数在任意签名位置使用了精化类型，但缺少 `@verify(...)`。此时类型层面表达的义务只会在运行时检查，失去了精化类型的静态验证价值。通过以下配置开启：

```toml
[lint.refinement_policy]
require_verify_on_refined_fn = true
```

```verum
// 触发
public fn pos_only(x: Int{ it > 0 }) -> Int { x }

// 静默 — 带有 @verify（任意策略）
@verify(formal)
public fn pos_only(x: Int{ it > 0 }) -> Int { x }
```

### `public-must-have-verify` — *hint* {#public-must-have-verify-hint}

每个公共函数都应当声明其验证策略——`runtime`、`static`、`formal` 等。默认级别为 `hint`，因为并非每个项目都要求所有公共函数都经过形式化验证。通过以下配置开启：

```toml
[lint.verification_policy]
public_must_have_verify = true
```

对于安全关键型代码库，这会将“忘记标注 @verify”直接变成构建错误。

## 安全性（Safety） {#safety}

### `parse-error` — *error* {#parse-error-error}

元规则（Meta-rule）。将解析器失败表面化为结构化诊断信息，使用户明确得知该文件跳过了 lint 流水线的 AST 检查阶段。上文的文本扫描规则仍会运行；但 AST 驱动的 Pass（精化 / 能力 / 上下文 / 线性性 / 跨文件分析）**不会**运行，因为它们需要成功解析出的 `Module`。

每个解析器错误对应一条诊断（当解析器能够错误恢复时可能会报告一个小列表）。诊断信息携带解析器自身的源码跨度与消息；当存在 `suggestion` 字段时，即为解析器的恢复提示。

```text
// 触发 — 花括号不匹配
fn main() { let x = 1;
            ^                   // parser error: expected `}` before EOF

// 静默 — 语法完整
fn main() { let x = 1; }
```

该规则始终启用，无法通过 `[lint.severity]` 或 `@allow` 抑制，因为丢失 AST 覆盖范围绝非用户有意选择——它必然反映文件本身已损坏。修复解析错误即可消除该诊断。

### `missing-context-decl` — *error* {#missing-context-decl-error}

函数使用了某个上下文（例如 `Logger.info(...)`），但作用域内缺少匹配的 `using [Logger]` 声明。运行时将因缺少上下文而 panic；此规则在 lint 阶段提前捕获该问题。

```verum
// 触发 — 未声明 Database
fn save(user: &User) {
    Database.execute("INSERT …", List.new());
}

// 静默
fn save(user: &User) using [Database] {
    Database.execute("INSERT …", List.new());
}
```

### `mutable-capture-in-spawn` — *error* {#mutable-capture-in-spawn-error}

`spawn` 闭包捕获了 `mut` 变量。这存在数据竞争风险——父任务与派生任务可能同时写入同一块内存。

```verum
let mut counter: Int = 0;
spawn { counter = counter + 1 };   // 触发
```

### `missing-error-context` — *warn* {#missing-error-context-warn}

缺少上下文信息的错误传播——`?` 直接向上抛出内部错误，却未说明*当时正在尝试执行什么操作*。添加 `.context("…")` 使最终错误消息具备可操作性。

```verum
let bytes = fs.read("config.json")?;            // 触发
let bytes = fs.read("config.json").context("loading project config")?;
```

### `unused-result` — *warn* {#unused-result-warn}

返回 `Result<T, E>`（或任意 `@must_use` 类型）的函数返回值未经过检查就被丢弃。错误会悄无声息地消失。

```verum
// 触发 — 错误被丢弃
write_to_disk(&buf);

// 静默 — 显式处理
let _ = write_to_disk(&buf);          // 有意丢弃
write_to_disk(&buf)?;                 // 向上传播
```

### `missing-cleanup` — *warn* {#missing-cleanup-warn}

定义了手动资源释放方法（`close()` 或 `free()`）却缺少自动析构器实现的类型。依赖调用方记住显式调用 `close()` 会在提前返回或错误路径上造成资源泄漏。

Verum 标准库在 `core.base.protocols` 中提供的析构协议是 `Drop`（`fn drop(&mut self)`），当拥有所有权的值离开作用域时由运行时自动调用：

```verum
// 触发 — 手动 close()，但未实现析构协议
type FileHandle is { fd: Int };

implement FileHandle {
    public fn close(&mut self) { close_fd(self.fd); }
}

// 符合惯用法的 RAII 清理，使用 core.base.protocols.Drop
type FileHandle is { fd: Int };

implement Drop for FileHandle {
    fn drop(&mut self) { close_fd(self.fd); }
}
```

:::note{title="当前的文本扫描检查"}
`missing-cleanup` 文本扫描 Pass 目前检查的是 `implement Cleanup for <Type>` 头部，而非 `implement Drop for <Type>`。如果某个资源类型实现了 `Drop` 却仍然触发 `missing-cleanup`，请在声明上使用 `@allow("missing-cleanup", reason = "implements Drop")` 进行抑制。
:::

### `missing-timeout` — *warn* {#missing-timeout-warn}

未设置超时的阻塞调用（`recv`、`await`、`join`）。卡死的对端可能会让调用方永久挂起；请显式指定截止时间。

```verum
let v = rx.recv();                              // 触发 — 永久阻塞
let v = timeout(5.secs(), rx.recv_fut()).await; // 静默
```

标准库中并不存在 `recv_with_timeout`。`Receiver` 提供同步的 `recv` / `try_recv` 与可 await 的 `recv_fut()`；超时控制来自 `core.async.timer` 中的通用组合器 `timeout(duration, future)`。（`send_timeout` 确实存在，属于不对称的另一半——它自身的文档注释中提到了一个从未实现过的 `recv_timeout`。）

### `unsafe-ref-in-public` — *warn* {#unsafe-ref-in-public-warn}

公共函数在 API 中暴露了 `&unsafe T`。unsafe 层级虽然零开销，但要求在每个调用点手动提供安全性证明；将其隔离在公共接口之外，能迫使安全性证明集中在实现者代码中，而非分散到每个调用方。

```verum
// 触发
public fn raw_buffer(buf: &unsafe [Byte]) -> Int { /* ... */ }

// 静默 — 将 unsafe 内部实现封装在 checked 接口之后
public fn raw_buffer(buf: &checked [Byte]) -> Int {
    // 层级是引用本身的一部分，而非类型转换方法：应写作 `&unsafe x`，
    // 绝不要写 `x.as_unsafe()` — 该方法既未在任何地方声明，也不在语法中。
    let n = unsafe { raw_len(&unsafe buf) };
    /* ... */
}
```

### `unsafe-without-capability` — *warn* {#unsafe-without-capability-warn}

函数声明了 `unsafe { ... }` 块，但未携带 `@cap(...)` 属性。Verum 的能力系统让每一次安全性放宽都在类型层面显式可见；该规则将这一约定转化为静态检查。（注意：`@cap(...)` 目前在编译器的属性验证器中尚未注册，使用时会发出 `W0400`；请参阅[属性注册表](/zh/docs/reference/attribute-registry)。）

```toml
[lint.capability_policy]
require_cap_for_unsafe = true
```

```verum
fn raw_unsafe() -> Int { unsafe { 42 } }            // 触发

@cap(name = "memory.unsafe", domain = "low_level")
fn declared_unsafe() -> Int { unsafe { 42 } }       // 静默
```

### `ffi-without-capability` — *warn* {#ffi-without-capability-warn}

FFI 声明也是同样的道理。带有 `@ffi(...)` 或 `@extern(...)` 注解的条目也应当声明 `@cap(...)`，以便跨语言边界的能力保持可追踪。

```toml
[lint.capability_policy]
require_cap_for_ffi = true
```

```verum
@ffi("libc")
fn raw_ffi() -> Int { 0 }                           // 触发

@cap(name = "ffi.libc", domain = "ffi")
@ffi("libc")
fn declared_ffi() -> Int { 0 }                      // 静默
```

### `forbidden-context` — *error* {#forbidden-context-error}

函数使用了项目在 `[lint.context_policy.modules]` 中对其所属模块路径禁止使用的上下文（`using [X]`）。默认关闭；通过声明规则按需开启：

```toml
[lint.context_policy.modules]
"core.*"        = { forbid     = ["Database", "Logger"] }
"core.math.*"   = { forbid_all = true }
"app.handlers"  = { allow      = ["Database", "Logger"] }
```

最具体的模式匹配优先（`"core.math.*"` 胜过 `"core.*"`）。诊断信息会指出模块路径、违规上下文、匹配的 glob 模式及原因：

```text
error: module `core.math.linalg` may not use context `Database`
       (matched pattern `core.math.*`, forbid_all = true)
       [forbidden-context]
```

## 性能（Performance） {#performance}

### `large-copy` — *warn* {#large-copy-warn}

大于等于 256 字节（默认值）的记录类型按值传递而非按引用传递，导致每次调用复制大量字节。

```verum
fn render(scene: Scene) { … }         // 触发（Scene 体积较大）
fn render(scene: &Scene) { … }        // 静默
```

### `cbgr-hotspot` — *info* {#cbgr-hotspot-info}

包含大量 CBGR（基于能力与代际的引用）受管引用解引用的紧凑循环。每次解引用付出 `< 15 ns` 的目标开销；提升为 `&checked`（由编译器证明安全）可将其降为 0 ns。

```verum
let n = vec.len();
for i in 0..n {
    process(&data[i]);   // 触发 — &data 是受管引用
}
// 提升之后：
let data: &checked List<Item> = make_checked(&data);
```

### `unbounded-channel` — *warn* {#unbounded-channel-warn}

未设置容量上限的 `unbounded_channel()` 在不公平的生产环境下可能持续增长直至 OOM。请显式指定容量上界。

```verum
let (tx, rx) = unbounded_channel();               // 触发
let (tx, rx) = bounded(1024);       // 静默
```

### `redundant-clone` — *warn* {#redundant-clone-warn}

对之后不再使用的值调用 `.clone()`——此处直接移动本可以零开销完成。常出现在移除借用、重构代码之后。

```verum
// 触发 — `name` 在最后一次使用处被消费，无需 clone
fn greet(name: Text) {
    print(f"hello, {name.clone()}");
}

// 静默 — 移动版本既少几个字符又更快
fn greet(name: Text) {
    print(f"hello, {name}");
}
```

`--fix` 会自动剥离末尾的 `.clone()`；工具提供的 `fix.edits` 载荷包含供 LSP 代码操作使用的精确字节范围。

### `cbgr-budget-exceeded` — *warn* {#cbgr-budget-exceeded-warn}

强制执行在 `[lint.cbgr_budgets]` 下声明的每模块 CBGR 解引用开销预算。若某模块的 `max_check_ns` 预算低于实际单次解引用开销，且在模块内使用了受管 CBGR 引用（`&` / `&mut`），则会触发此规则；请将热点引用提升为 `&checked`（编译器证明安全，0 ns）或 `&unsafe`（手动安全证明，0 ns）。

```toml
[lint.cbgr_budgets]
default_check_ns = 15
measurements     = "target/cbgr-profile.json"   # 可选的性能分析 JSON

[lint.cbgr_budgets.modules]
"app.handlers.*" = { max_check_ns = 30 }
"core.runtime.*" = { max_check_ns = 0 }         # 0 = 禁止受管引用
```

解析时会选取最具体的模块模式，未匹配时回退到 `default_check_ns`。当 `measurements` 指向符合以下格式的可读 JSON 性能分析文件时，会将该模块记录的 `deref_ns_p99` 与 `max_check_ns` 进行比较（当 `max_check_ns < deref_ns_p99` 时触发）：

```json
{
  "schema_version": 1,
  "modules": {
    "app.handlers": { "deref_ns_p99": 25 }
  }
}
```

当省略 `measurements`、文件缺失或无法解析时，检查将采用静态估算值——每次解引用 15 ns（如果配置的 JSON 文件解析失败，会在 stderr 输出警告）：任何预算低于 15 ns 的模块都会在静态阶段标记每一处受管 `&` / `&mut` 引用。

## 代码风格（Style） {#style}

### `unused-import` — *warn* {#unused-import-warn}

文件中从未使用的 `mount` 语句导入。当文件可成功解析时基于 AST 检查；否则回退到文本扫描。

### `deprecated-syntax` — *error* {#deprecated-syntax-error}

Rust 风格写法或其他已弃用语法，它们无法编译为合法的 Verum 代码，或曾一度合法但现已移除。诊断信息会打印正确的替代写法：

| Rust 风格写法 | Verum 写法 |
|---------------|------------|
| `Box::new(x)` | `Heap.new(x)` |
| `Vec<T>` | `List<T>` |
| `String` | `Text` |
| `struct Name { … }` | `type Name is { … };` |
| `enum Name { A, B }` | `type Name is A \| B;` |
| `impl Trait for T` | `implement Trait for T` |
| `::` 路径分隔符 | `.` |

对于 `Box::new(x)`，请手动应用建议的修改。对于其他命中项（例如 `Vec<T>`），则自带可由 `verum lint --fix` 自动应用的编辑。

### `empty-match-arm` — *warn* {#empty-match-arm-warn}

带有空分支体或仅含 `()` 分支体的 `match` 分支。要么移除该分支（交由 `_` 通配分支处理），要么补充实际逻辑。

### `todo-in-code` — *warn* {#todo-in-code-warn}

生产代码（即不在 `tests/` / `benches/` 下）中的 `TODO` / `FIXME` / `HACK` 注释。可通过 `[lint.severity]` 或 `[lint.per_file_overrides]` 配置严重级别或按路径抑制。

### `single-variant-match` — *hint* {#single-variant-match-hint}

仅包含单个非 `_` 分支的 `match`。使用 `if let` 更简洁清晰。

```verum
// 触发
match maybe_value {
    Some(v) => use_value(v),
    _ => {},
}
// 推荐写法
if let Some(v) = maybe_value {
    use_value(v);
}
```

### `missing-type-annotation` — *hint* {#missing-type-annotation-hint}

缺少显式类型注解的复杂表达式（链式方法调用、泛型调用）。显式注解能让读者直观看到推导出的类型。

### `shadow-binding` — *info* {#shadow-binding-info}

`let` 绑定遮蔽（shadow）了外层作用域中的绑定。可使用 `@allow("shadow-binding")` 局部抑制，或在 `[lint.severity]` 下调整严重级别。

```verum
let x = 1;
{
    let x = 2;     // 触发
}
```

### `naming-convention` — *warn* {#naming-convention-warn}

标识符不符合项目的 `[lint.naming]` 规范。支持按语法构造分别配置：`fn`、`type`、`const`、`variant`、`field`、`module`、`generic`。可识别的值：

`snake_case | kebab-case | PascalCase | camelCase | SCREAMING_SNAKE_CASE | lowercase | UPPERCASE`。

```toml
[lint.naming]
fn       = "snake_case"
type     = "PascalCase"
const    = "SCREAMING_SNAKE_CASE"

[lint.naming.exempt]
fn   = ["__init", "drop_impl"]    # FFI / 惯例例外
type = ["I32", "F64"]
```

```verum
fn camelFn() { … }       // 触发（fn 必须使用 snake_case）
type bad_type is Int;    // 触发（type 必须使用 PascalCase）
```

### `max-line-length` — *hint* {#max-line-length-hint}

源码行超过 `[lint.style].max_line_length` 指定的字符数。按 UTF-8 *字符数*而非字节数统计。默认 100；设为 0 可禁用。

```toml
[lint.style]
max_line_length = 100
```

### `max-fn-lines` — *hint* {#max-fn-lines-hint}

函数体超过 `[lint.style].max_fn_lines`。长度按条目的源码跨度计算——从 `fn` 关键字起至右花括号止。默认 80。

```toml
[lint.style]
max_fn_lines = 80
```

### `max-fn-params` — *hint* {#max-fn-params-hint}

函数声明的参数数量超过 `[lint.style].max_fn_params`。默认 5。

```toml
[lint.style]
max_fn_params = 5
```

### `max-match-arms` — *hint* {#max-match-arms-hint}

`match` 表达式的分支数超过 `[lint.style].max_match_arms`。遍历 AST，因此嵌套的 `match` 会独立检查。默认 12。

```toml
[lint.style]
max_match_arms = 12
```

### `public-must-have-doc` — *hint* {#public-must-have-doc-hint}

公共函数或类型缺少 `///` 文档注释。检测会扫描紧邻条目上方的源码行，跳过空行与 `@` 属性，直到遇到 `///`（静默）或其他任何内容（触发）。

```toml
[lint.documentation]
public_must_have_doc = true
```

```verum
public fn no_doc() -> Int { 0 }    // 触发

/// Returns zero.
public fn yes_doc() -> Int { 0 }   // 静默
```

### `architecture-violation` — *error* {#architecture-violation-error}

`mount` 跨越了分层边界（不在 `allow_imports` 中）或命中了显式禁用列表。默认关闭；通过声明层与/或禁用列表按需开启：

```toml
[lint.architecture.layers]
core   = { allow_imports = ["core"] }
domain = { allow_imports = ["core", "domain"] }

[lint.architecture.bans]
"core.crypto" = ["core.testing"]
"app.ui"      = ["app.persistence", "app.network"]
```

层解析：采用最具体的顶段前缀匹配。
禁用解析：类似 `"core.crypto"` 的键会覆盖 `core.crypto` 及其下的所有嵌套路径（`core.crypto.sign` 等）；同样支持 glob 模式（`"core.*"`）。

```text
error: module `core.util` (layer `core`) may not import `domain.users`
       — not in `allow_imports`
       [architecture-violation]
error: module `core.crypto.sign` may not import `core.testing`
       — explicit ban (matched `core.crypto`)
       [architecture-violation]
```

### `custom-ast-rule` — *warn* {#custom-ast-rule-warn}

元规则，覆盖 `[[lint.custom]]` 中所有使用 `[lint.custom.ast_match]` 块（而非正则 `pattern`）的用户自定义条目。每条用户规则都会以自身的 `name` 发出诊断，并参与标准的严重级别流程（`[lint.severity]`、按文件覆盖、源码内 `@allow(...)` 以及 `--severity` 过滤）。

AST 匹配器暴露了四种形态——无需编写 Rust Pass 即可完整覆盖大多数团队希望表达的模式：

| `kind` | 选择器 | 触发对象 |
|--------|--------|----------|
| `method_call` | `method = "<name>"` | `recv.method(args)` 调用 |
| `call` | `path = "<a.b.c>"` | 点分路径自由函数调用（`a.b.c(args)`） |
| `attribute` | `name = "<attr>"` | 带有 `@attr` 注解的条目 |
| `unsafe_block` | （无） | 每一个 `unsafe { … }` 块 |

完整示例：

```toml
# verum.toml
[[lint.custom]]
name        = "no-unwrap-in-prod"
description = "use `?` or `expect(\"why\")` instead of unwrap()"
severity    = "error"
paths       = ["src/**"]
exclude     = ["src/legacy/**"]
[lint.custom.ast_match]
kind   = "method_call"
method = "unwrap"
```

```text
error: use `?` or `expect("why")` instead of unwrap() [no-unwrap-in-prod]
  --> src/main.vr:8:13
```

AST 模式规则的精确度严格高于正则规则——它们通过 `verum_ast.Visitor` 遍历已解析模块，因此不会在字符串字面量或注释中的文本上误报。完整模式定义见[`[[lint.custom]]` · AST 模式规则](/zh/docs/reference/lint-configuration#ast-pattern-rules)。

## 跨文件规则 {#cross-file-rules}

这些规则作用于汇总后的整个语料库，而非逐个文件运行。它们在所有单文件 Pass 运行完毕后的后聚合阶段执行，因此能够看到完整的 mount 图、全部公共符号集合以及每个文件的源码。适用于需要项目全局视角的检查：循环依赖检测、死代码搜索、公共 API 一致性。

### `circular-import` — *error* {#circular-import-error}

在 mount 图上执行 DFS；每个环仅在其入口节点报告一次，并在消息中给出完整链路（`a → b → c → a`）。仅当环完全位于当前语料库内部时触发——`mount-cycle-via-stdlib` 用于捕获通过标准库重导出“洗白”的更隐蔽环依赖变体。

```verum
// 触发 — src/a.vr ↔ src/b.vr
// src/a.vr
mount b;          // a 依赖 b
public fn from_a() { b.from_b(); }

// src/b.vr
mount a;          // 同时 b 依赖 a — 形成循环
public fn from_b() { a.from_a(); }
```

标准修复方式：将共享类型提取到第三个叶模块中，供两者共同挂载。

### `orphan-module` — *hint* {#orphan-module-hint}

位于 `src/` 下但没有任何其他文件挂载的 `.vr` 文件。跳过惯例入口文件（`main.vr` / `lib.vr` / `mod.vr`），以及点分名称的前缀已被挂载的任意文件——`mount foo` 会隐式覆盖 `foo.bar`。

### `dead-module` — *hint* {#dead-module-hint}

沿着 mount 图从任意入口点都无法到达的文件。与 `orphan-module` 的区别在于：`orphan-module` 指*“没有任何文件挂载它”*；`dead-module` 指*“不存在从入口点出发到达它的挂载链”*——当挂载链本身就是死链时，文件可能已被挂载但依然不可达。

### `unused-public` — *hint* — 按需启用 {#unused-public-hint-opt-in}

其名称未在任何其他文件中作为独立标识符出现的公共符号。属于启发式规则——限定重命名与反射用法不在覆盖范围内；默认关闭，以免对消费方位于工作区之外的库项目产生误报干扰。通过以下配置按需启用：

```toml
[lint.rules.unused-public]
enabled = true
```

### `unused-private` — *hint* {#unused-private-hint}

在自身所在文件内没有任何调用方的非公共符号。与 `unused-public` 互补，共同覆盖可见性边界两侧的死代码。跳过 `main` / `init` / `_start`——运行时入口点由外部引用。

```verum
// 触发 — helper 为私有且从未被调用
fn helper() -> Int { 0 }
fn main() {}
```

```verum
// 静默 — main 调用了 helper
fn helper() -> Int { 0 }
fn main() { let _ = helper(); }
```

当某符号是有意保留以供将来使用时，可在声明处添加 `@allow("unused-private")`；规则会仅对该条目保持静默，而无需在整个文件中禁用。

### `inconsistent-public-doc` — *hint* — 按需启用 {#inconsistent-public-doc-hint-opt-in}

模块导出了 K 个公共符号，其中 M 个带有 `///` 文档注释。当 0 < M < K（即文档覆盖不一致）时触发。全有或全无的情况均不报（有些模块确实不需要文档，由用户自行决定）。通过以下配置按需启用：

```toml
[lint.rules.inconsistent-public-doc]
enabled = true
```

### `mount-cycle-via-stdlib` — *warn* {#mount-cycle-via-stdlib-warn}

用户语料库中的文件挂载了一个标准库路径（`core.X`，或旧式的 `stdlib.X`），而其紧接前缀之后的首个路径段与顶层用户命名空间重叠。该规则用于捕获 `circular-import` 因将标准库视为黑盒而遗漏的往返循环依赖。误报较为罕见但有可能发生——当该路径确实是指向不同名称的合法转发时，可通过 `@allow("mount-cycle-via-stdlib")` 抑制。

### `pub-exports-unsafe` — *warn* {#pub-exports-unsafe-warn}

公共符号的签名中出现了 `&unsafe` 或 `unsafe fn`。用于在项目公共 API 边界处捕获无意间泄露的 unsafe 接口。签名扫描在声明源码的文本级别执行；由于这些词法单元几乎不会出现在安全代码中，误报率极低。

### `bool-eq-in-conjunction` — *warn* {#bool-eq-in-conjunction-warn}

一个基于 AST 驱动的验证 Pass（位于 `lint_engine.rs` 中的 `BoolEqInConjunctionPass`），用于标记逻辑合取内部的布尔相等性检查（例如 `flag == true && ...` 或 `a == false && ...`）；在这些场景下，直接使用布尔谓词或逻辑取反更为清晰，且能避免冗余的 SMT 编码。

## 严重级别与类别交叉索引 {#severity-category-cross-reference}

| 规则 | 类别 | 默认级别 | 实现方式 |
|------|------|----------|----------|
| `missing-context-decl` | safety | error | 文本扫描 |
| `deprecated-syntax` | style | error | 文本扫描 + 自动修复 |
| `mutable-capture-in-spawn` | safety | error | 文本扫描 |
| `empty-refinement-bound` | verification | error | **AST** (lint_engine.rs) |
| `unchecked-refinement` | verification | warn | 文本扫描 |
| `bool-eq-in-conjunction` | verification | warn | **AST** (lint_engine.rs) |
| `unused-import` | style | warn | 文本扫描 |
| `missing-error-context` | safety | warn | 文本扫描 |
| `large-copy` | performance | warn | 文本扫描 |
| `unused-result` | safety | warn | 文本扫描 |
| `missing-cleanup` | safety | warn | 文本扫描 |
| `unbounded-channel` | performance | warn | 文本扫描 |
| `missing-timeout` | safety | warn | 文本扫描 |
| `redundant-clone` | performance | warn | 文本扫描 |
| `empty-match-arm` | style | warn | 文本扫描 |
| `todo-in-code` | style | warn | 文本扫描 |
| `unsafe-ref-in-public` | safety | warn | 文本扫描 |
| `cbgr-hotspot` | performance | info | 文本扫描 |
| `single-variant-match` | style | hint | 文本扫描 |
| `missing-type-annotation` | style | hint | 文本扫描 |
| `redundant-refinement` | verification | hint | **AST** (lint_engine.rs) |
| `unrefined-public-int` | verification | warn | **AST** |
| `verify-implied-by-refinement` | verification | warn | **AST** |
| `public-must-have-verify` | verification | hint | **AST** |
| `unsafe-without-capability` | safety | warn | **AST** |
| `ffi-without-capability` | safety | warn | **AST** |
| `forbidden-context` | safety | error | **AST** |
| `architecture-violation` | style | error | **AST** |
| `cbgr-budget-exceeded` | performance | warn | **AST** |
| `naming-convention` | style | warn | **AST** |
| `max-line-length` | style | hint | **AST** |
| `max-fn-lines` | style | hint | **AST** |
| `max-fn-params` | style | hint | **AST** |
| `max-match-arms` | style | hint | **AST** |
| `public-must-have-doc` | style | hint | **AST** |
| `circular-import` | style | error | **AST**（语料库） |
| `orphan-module` | style | hint | **AST**（语料库） |
| `unused-public` | style | hint | **AST**（语料库，按需启用） |
| `unused-private` | style | hint | **AST**（语料库） |
| `dead-module` | style | hint | **AST**（语料库） |
| `inconsistent-public-doc` | style | hint | **AST**（语料库，按需启用） |
| `mount-cycle-via-stdlib` | style | warn | **AST**（语料库） |
| `pub-exports-unsafe` | safety | warn | 文本扫描 |
| `parse-error` | safety | error | 解析器元规则 |
| `custom-ast-rule` | style | warn | **AST**（用户编写） |
| `shadow-binding` | style | info | 文本扫描 |

基于 AST 驱动的规则（构建于 `verum_ast.Visitor` 之上）在其关注点上具有零误报特性——`redundant-refinement` 绝不会像文本扫描规则那样被字符串字面量或注释中的 `{ true }` 所欺骗。两种引擎相辅相成：AST 规则读取*结构*，文本扫描规则读取*字符串*，各自对应一类证据形态的最佳工具。

## 编译器内部 Lint 规则族 {#compiler-internal-lint-families}

上述独立的 `verum lint` 规则使用 **kebab-case** 标识符，并可通过 `verum lint --list-rules` 列出。另一组编译器内部 lint（定义于 `verum_compiler::lint`）会在编译期间（`verum build`）触发，用于捕获内置函数（intrinsic）、阶段元编程（staged-meta）与标准库子系统中的偏差。这些规则使用 **snake_case** 标识符以及选自三个号段的 `Wxxxx` / `Exxxx` 诊断代码：

* `09xx` — 内置函数（intrinsic）调用诊断（`W0900`–`W0903`、`E0900`–`E0906`）。
* `10xx` — 阶段元编程（staged-meta）求值诊断（`W1000`–`W1002`、`E1000`–`E1005`）。
* `05xx` — 标准库 API 隐患（`W0505` / `E0500`）。

在 `verum build` 中，`-D <name>`、`-W <name>`、`-A <name>` 和 `-F <name>` 用于配置 `verum_compiler::lint::LintConfig` 所接受的构建 lint（包括所有 `intrinsic_*` / `missing_intrinsic` 规则、`missing_docs`、`missing_param_docs`、`doc_integrity` 和 `warnings`）。这些编译器内部规则族独立于 `verum lint` 目录，不会出现在 `verum lint --list-rules` 中。

### `intrinsic_*` — 内置函数（intrinsic）调用诊断 {#intrinsic-intrinsic-call-diagnostics}

当带有 `@intrinsic("name")` 注解的函数以不符合注册表形态的方式被引用时触发。

| 规则                         | 默认 | Warn / Error 代码 | 触发条件                                                             |
|------------------------------|------|-------------------|----------------------------------------------------------------------|
| `missing_intrinsic`          | warn | `W0901` / `E0901` | 引用了注册表中不存在条目的 `@intrinsic("name")`。                    |
| `intrinsic_arg_count`        | error | `W0900` / `E0902` | 已注册内置函数调用点处的参数数量错误。                               |
| `intrinsic_arg_type`         | error | `W0900` / `E0903` | 参数类型错误 — 内置函数类型检查拒绝了该调用形态。                    |
| `intrinsic_protocol_bound`   | error | `W0900` / `E0904` | 参数类型未满足内置函数的协议约束（例如 `+` 所需的 `Add`）。          |
| `intrinsic_platform`         | error | `W0900` / `E0905` | 该内置函数在当前目标平台上不可用。                                   |
| `intrinsic_const_eval`       | error | `W0900` / `E0906` | `@const` 求值的内置函数调用出现分歧或产生类型化错误。                |
| `intrinsic_deprecated`       | warn | `W0902` / `E0900` | 引用了已注册但已弃用的内置函数；并提示替代项。                       |
| `intrinsic_unstable`         | warn | `W0903` / `E0900` | 引用了不稳定内置函数；允许该规则可关闭此警告。                       |

### 阶段元编程（Staged-meta）诊断 {#staged-meta-diagnostics}

当违反阶段纪律时，由阶段元编程求值器（`meta fn` / `meta(N)` / `@const` / `@derive` / `@cfg` 编译期求值 Pass）触发。

| 规则                    | 默认  | Warn / Error 代码 | 触发条件                                                                                     |
|-------------------------|-------|-------------------|----------------------------------------------------------------------------------------------|
| `stage_mismatch`        | error | `W1000` / `E1001` | `meta` / `meta(N)` 函数中的 `quote { ... }` 为错误阶段生成代码（阶段 N 必须生成阶段 N−1 的代码）。 |
| `cross_stage_call`      | error | `W1000` / `E1002` | 高阶段 `meta` 函数直接调用了低阶段函数，而非生成调用它的代码。                               |
| `stage_overflow`        | error | `W1000` / `E1003` | 函数声明的阶段超出了 `Verum.toml` 中配置的 `max_stage_level`。                               |
| `cyclic_stage`          | error | `W1000` / `E1004` | `meta` 函数之间的阶段调用图存在环（会导致编译期无法终止）。                                  |
| `invalid_stage_escape`  | error | `W1000` / `E1005` | 阶段转义 `$(stage N){ expr }`（或 `lift(expr)`）指定了无效或未绑定的阶段。                   |
| `unused_stage`          | warn  | `W1001` / `E1000` | 定义了 `meta(N)` 函数，但在编译期间从未被调用。                                              |
| `stage_downgrade`       | warn  | `W1002` / `E1000` | `meta(N)` 函数仅为阶段 N−2 或更低阶段生成代码，可降级至更低阶段。                            |

### 标准库 API 隐患 {#stdlib-api-hazards}

| 规则              | 默认 | Warn / Error 代码 | 触发条件                                                                                        |
|-------------------|------|-------------------|-------------------------------------------------------------------------------------------------|
| `map_get_hazard`  | warn | `W0505` / `E0500` | 在推荐使用 `Map.get_or(key, default)` 或对返回的 `Maybe` 进行模式匹配的场景使用了 `Map.get(key)`。 |

## 如何控制规则严重级别 {#how-to-control-rule-severity}

提供三种控制方式，粒度由细到粗：

```toml
# 1. 按规则名称单独设置（最精确）
[lint.severity]
deprecated-syntax = "off"
todo-in-code = "warn"

# 2. 通过预设设置
[lint]
extends = "strict"           # 将安全性 / 验证警告提升为 error

# 3. 按类别设置 — 通过上文的预设表隐式控制。
```

此外还支持在源码内部进行调用点级别的控制——kebab-case 规则名称必须用字符串字面量引号括起（不加引号时，`unused-import` 会被解析为减法）。出现重叠时最具体的源码跨度（span）胜出，且 `@allow` 会在配置严重级别查找运行之前抑制匹配的诊断：

```verum
@allow("unused-import", reason = "needed by derive macro to see it")
mount core.base.protocols.*;

@deny("unused-result")
fn must_use_result() -> Result<Int, Error> { /* ... */ }

@warn("redundant-clone")
type LegacyShim is { /* 将此类型重新纳入更严格的检查 */ };
```

传给 `@allow` / `@deny` / `@warn` 的规则名称与 `verum lint --list-rules` 显示的 kebab-case 标识符完全一致。

## 另请参阅 {#see-also}

- **[参考 → Lint 配置](/zh/docs/reference/lint-configuration)** — 完整配置模式。
- **[参考 → CLI 命令 → `verum lint`](/zh/docs/reference/cli-commands#verum-lint)** — 命令行标志。
- **[参考 → 属性注册表](/zh/docs/reference/attribute-registry)** — `@allow` / `@deny` / `@warn`。
