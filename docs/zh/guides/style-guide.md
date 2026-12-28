---
sidebar_position: 2
title: 代码风格指南
description: 命名、格式化、导入与惯用法——标准库所遵循的编码规范。
locale: "zh"
canonicalId: "guides/style-guide"
canonicalSha256: "ad008d407bb423d9"
slug: "/zh/docs/guides/style-guide"
---

# 代码风格指南 {#style-guide}

`core/` 与编译器自身所遵循的编码规范。由 `verum fmt` 自动应用，并由 `verum lint`（支持覆写）强制检查。

## 快速开始 {#quick-start}

以下参考片段遵循本指南中的每一项命名与格式规范（`SCREAMING_SNAKE_CASE` 常量、`UpperCamelCase` 类型与变体、`snake_case` 函数以及限定变体匹配）：

```verum
const MAX_RETRIES: Int = 3;

type JobId is (Int);

type JobStatus is Queued | Running | Completed(Int);

fn format_job(id: JobId, status: &JobStatus) -> Text {
    match status {
        JobStatus.Queued => f"job#{id.0}:queued",
        JobStatus.Running => f"job#{id.0}:running",
        JobStatus.Completed(ms) => f"job#{id.0}:done({ms}ms)",
    }
}

fn main() {
    let id = JobId(42);
    let summary = format_job(id, &JobStatus.Completed(18));
    assert_eq(MAX_RETRIES, 3);
    assert_eq(summary, "job#42:done(18ms)");
    print(f"style-guide ok: {summary}");
}
```

## 规范速查一览 {#style-cheat-sheet}

| 要素 | 规范 | 示例 |
|---|---|---|
| 类型、记录、和类型变体、协议 | `UpperCamelCase` | `type UserId is (Int);`、`Maybe.Some(v)` |
| 函数、方法、局部变量、字段、模块 | `snake_case` | `fn parse_header(&self)`、`core.net.http` |
| 常量与静态变量 | `SCREAMING_SNAKE_CASE` | `const MAX_RETRIES: Int = 5;` |
| 可见性 | `public`、`public(cog)`、`public(super)`、默认私有 | `public fn open(...)` |
| 格式化（`verum.toml` `[fmt]`） | 4 个空格、`max_width = 100`、尾随逗号、有序 `mount` | `verum fmt --check` |
| 测试 | `tests/*.vr` 下的顶层 `@test` / `@property` | `verum test` |

## 命名 {#naming}

### 类型 {#types}

使用 `UpperCamelCase`（大驼峰命名法）。类型构造器（变体）采用相同格式。

```verum
type User is { id: UserId, name: Text };
type Shape is Circle | Square | Triangle;
type HttpError is Timeout | ConnectionReset | InvalidStatus(Int);
```

### 协议 {#protocols}

使用 `UpperCamelCase`，通常为动词或形容词。

```verum
type Serializable is protocol { ... };
type Ord          is protocol { ... };
type IntoIterator is protocol { ... };
```

### 函数、方法与变量 {#functions-methods-variables}

使用 `snake_case`（蛇形命名法）。

```verum
fn build_query(filter: &Filter) -> Query { ... }
let request_count = 0;
```

### 常量与静态变量 {#constants-statics}

使用 `UPPER_SNAKE_CASE`（全大写蛇形命名法）。

```verum
const MAX_RETRIES: Int = 3;
const DEFAULT_BUF_CAPACITY: Int = 8192;
static mut COUNTER: AtomicU64 = AtomicU64.new(0);
```

### 模块 {#modules}

使用 `lower_snake_case`（全小写蛇形命名法）；表示单一概念时用单数，表示实例集合时用复数。

```
core.net.tcp           // 单一概念
core.collections       // 类型集合
core.math.linalg       // 子领域
```

### 泛型参数 {#generic-parameters}

使用单个大写字母，并在可能时体现语义。单个类型参数使用 `T`，键/值使用 `K`/`V`，错误使用 `E`，函数使用 `F`，状态使用 `S`，迭代器使用 `I`。

```verum
fn fold<I, T, B, F>(iter: I, init: B, f: F) -> B
    where I: Iterator<Item = T>, F: fn(B, T) -> B
```

### 生命周期 {#lifetimes}

Verum 在函数签名中不要求生命周期标注——引用安全由 CBGR 与逃逸分析负责管理。解析器会出于可读性或从其他语言迁移的需要接受生命周期标记（`'a`、`'b`），但这些标记会被直接丢弃，并不会强制施加借用约束。在惯用的 Verum 代码中应将其省略。

## 格式化 {#formatting}

`verum fmt` 是最终裁决者。它强制执行的核心规则包括：

- **4 空格缩进。** 禁止使用制表符（Tab）。
- **行宽限制 100 个字符。** URL 与超长字面量除外。
- **尾随逗号** 适用于多行列表 / 元组 / 记录。
- **每行一条语句。** 例外情况：长度不超过 80 字符的单行控制流（`if x { foo() } else { bar() }`）。
- **类型标注紧跟绑定**：`let x: Int = 42;`，而不是 `let x = 42 : Int;`。

### 花括号 {#braces}

左花括号与声明位于同一行：

```verum
fn foo(x: Int) -> Int {
    x + 1
}
```

绝不要这样写：

```verum
fn foo(x: Int) -> Int
{
    x + 1
}
```

### 字段初始化器 {#field-initialisers}

```verum
let u = User {
    id: UserId(42),
    name: "Alice",
    email: "alice@example.com",
};
```

记录更新语法 `..other` 放在最后，且不带尾随逗号：

```verum
let v2 = User { name: "Bob", ..user };
```

## 导入 {#imports}

### 排序 {#ordering}

1. 标准库（`mount core.*`）。
2. 外部 cog。
3. 当前 cog（`mount self.*`、`mount super.*`、`mount cog.*`，或子模块相对路径 `mount .submod.*`）。

各组之间保留一个空行。每组内部按字母顺序排列。

```verum
mount core.collections.{List, Map};
mount core.io.*;
mount core.time.Duration;

// 示例性外部 cog
mount http.{Request, Response};
mount serde.Deserialize;

mount self.config.Config;
mount self.util.*;
```

### 通配符导入 {#glob-imports}

允许用于 prelude 风格的模块（`mount core.*`）。其他地方应尽量避免，显式列出你所引入的符号。

## 可见性 {#visibility}

- 默认为私有。对导出 API 使用 `public`（`pub` 为受支持的同义词）。
- 使用 `public(cog)`（或 `pub(cog)`）表达 cog 作用域内的访问权限。`internal` 是另一独立的修饰符，在访问检查器中仍仅限于定义它的模块内部使用。
- 在依赖受限访问权限前，请先查阅[导入可见性限制](/zh/docs/language/modules#visibility)：源码导入可能会拒绝此类条目，且部分项目加载路径不会保留这些限制。
- 所有已建档的公开条目都应附上 `///` 文档注释。

## 文档 {#documentation}

- `///` 文档注释附着于紧随其后的条目。
- `//!` 内部文档注释附着于外层模块。
- 优先编写富含示例的文档注释；标准库大量采用了这种写法。

```verum
/// 将值翻倍，并在 `Int.MAX` 处饱和截断。
///
/// # Examples
///
/// ```verum
/// assert_eq(double_sat(5), 10);
/// assert_eq(double_sat(Int.MAX), Int.MAX);
/// ```
fn double_sat(x: Int) -> Int { x.saturating_add(x) }
```

## 错误 {#errors}

- 对于非平凡函数，优先使用带类型的错误和类型而非文本错误：

  ```verum
  type ParseError is
      | UnexpectedEof
      | InvalidToken(Text, Int)
      | UnclosedDelimiter(Char);
  ```

- 将 `core.base.Error`（基于文本的通用兜底错误）留给快速脚本和最内层的包装器。
- 为你的错误类型显式实现 `Display`（以及在有用时实现 `Debug`），以确保错误链清晰渲染，并使用 `@derive(Clone, Eq)` 实现结构相等性与克隆（避免在普通源码路径上使用 `@derive(Debug, Display, Error)`，这会触发 `W0507`）。

## 精化规范 {#refinement-conventions}

- 保持精化谓词简短且可判定。较长的谓词应放入带有具名谓词的纯辅助函数中。

  ```verum
  // 良好写法
  type Positive is Int { self > 0 };

  // 重构提取
  public pure fn is_valid_checksum(xs: &List<Byte>) -> Bool { ... }
  type Validated is List<Byte> { is_valid_checksum(&self) };
  ```

- 不要为了装饰而添加精化条件。如果没有任何调用方或被调方从中受益，请去掉该精化。

## 引用 {#references}

- 默认使用 `&T`。让逃逸分析自动完成提升。
- 当你需要编译期保证检查已被消除（关键热路径）时，使用 `&checked T`。
- 仅在附上解释安全义务的 `// SAFETY: ...` 注释时，才使用 `&unsafe T`。

## 上下文子句 {#context-clauses}

- 按逻辑顺序排列注入的依赖：数据资源类在前，日志或通知上下文居中，仪表化/度量监控类在后。（上下文通过 `using [...]` 声明运行时依赖注入；编译器推断的计算属性如 `Pure`、`IO`、`Async` 或 `Mutates` 则单独追踪，绝不出现在 `using` 中。）

  ```verum
  fn handle(req: Request) using [Database, Logger, Metrics] { ... }
  ```

- 仅声明实际用到的上下文——不要“以防万一”而多写。静态分析器会标记未使用的上下文。

## 异步 {#async}

- 以任务语义命名异步 future，而非状态：`fetch_user`，而不是 `user_future`。
- 优先使用简短的 `.await` 链，而非对 `Poll` 进行深层嵌套 `match`。
- 对于需要在调用方返回前完成的并发工作，优先使用 `nursery { }` 而非独立的 `spawn`。

## 测试 {#tests}

- 将测试放在 `tests/` 目录下，与 `src/` 分开——`verum test` 会递归发现 `tests/` 下的 `.vr` 文件。
- 单元测试和集成测试使用 `@test`，参数化用例使用 `@test_case(...)`，基于属性的测试使用 `@property`。
- 测试函数命名为 `fn test_<what>_<circumstance>()` 或 `fn <what>_should_<outcome>()`。

```verum
@test
fn test_divide_rejects_zero_denominator() {
    assert(divide(10, 0).is_err());
}
```

## 提交信息（cog 通用规范） {#commit-messages-cog-wide-convention}

```
feat(area): ...       - 新特性
fix(area): ...        - 缺陷修复
perf(area): ...       - 性能优化
refactor(area): ...   - 非功能性重构
docs(area): ...       - 仅文档变更
test(area): ...       - 仅测试变更
build(area): ...      - 构建系统变更
```

## 格式化器配置 {#formatter-configuration}

在 `verum.toml`（或 `.verum.toml`）中配置 `verum fmt`：

```toml
[fmt]
max_width = 100
indent_size = 4
use_spaces = true
trailing_comma = true
sort_imports = true

[fmt.policy]
on_parse_error = "error"     # fallback | skip | error
```

在 CI 中使用 `verum fmt --check`，在编辑器的保存时格式化集成中使用 `verum fmt --stdin`。`verum fmt` 不识别 `fmt: off` 等行内注释标记；如需按次覆写解析错误处理策略，请使用 `--on-parse-error fallback|skip|error`。

## 另请参阅 {#see-also}

- **[最佳实践](/zh/docs/guides/best-practices)** —— 更宏观的设计模式。
- **[常见问题](/zh/docs/guides/faq)** —— 常见问题的快速解答。
