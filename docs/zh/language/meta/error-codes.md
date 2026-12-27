---
sidebar_position: 9
title: 元系统诊断
description: "元系统错误码（M0xx–M6xx）、表达式位置元函数错误（E0410、E0441–E0446）、属性警告（W0400–W0403）、阶段警告（W1000–W1002）以及元代码检查器提示的完整参考。"
locale: "zh"
canonicalId: "language/meta/error-codes"
canonicalSha256: "612e7e3ea94f4c53"
slug: "/zh/docs/language/meta/error-codes"
---

# 元子系统诊断 {#meta-subsystem-diagnostics}

元编程子系统通过标准的编译器诊断管线（`verum build`、`verum check` 与 LSP）发出结构化诊断信息。

本页记录由以下模块发出的全部诊断码：

1. **元函数与属性校验**（`crates/verum_error/src/registry.rs`、`verum_fast_parser::attr_validation`、`verum_types::infer`）—— `E0410`、`E0441`–`E0446`、`W0400`–`W0403`、`W0507`、`W1000`–`W1002`。
2. **元求值器、沙箱、引用生成与卫生性**（`crates/verum_compiler/src/meta/error.rs::MetaError`）—— `M001`–`M607`。
3. **元代码检查器**（`crates/verum_compiler/src/meta/linter/`）—— 针对 `meta fn` 函数体的安全性与可靠性检查。

## 快速开始 {#quick-start}

调用已实现的表达式位置元函数（`@file()`、`@stringify(...)`），其精确参数数量由编译器注册表校验：

```verum
fn main() {
    let src_file = @file();
    let label = @stringify(meta_ok);
    assert(src_file.len() > 0);
    assert_eq(label, "meta_ok");
    print(f"meta-errors ok: {label} in {src_file}");
}
```

## 表达式位置元函数错误（`E0410`、`E0441`–`E0446`） {#expression-position-meta-function-errors-e0410-e0441-e0446}

在类型推导之前，依据单一权威 `verum_ast::meta_fn::REGISTRY` 进行校验：

| 诊断码 | 条件 |
|------|-----------|
| `E0410` | 未知元函数：`@name(...)` 既不是已注册的编译器元函数，也不是 `@builtin_*`，也不是作用域内已声明的 `meta` 函数。 |
| `E0441` | `@name(...)` 指代作用域内已声明的 `meta` 宏，但表达式级宏展开尚未实现降级。 |
| `E0442` | `@name(...)` 已注册为 `Status::Unimplemented`（语言保留名称，尚无降级实现）。 |
| `E0443` | 调用元函数时参数数量错误（违反 `Arity`）。 |
| `E0444` | 元函数参数违反其 `ArgKind`（`TextLiteral`、`Ident`、`Numeric`、`Float`、`Interval`），或在值位置使用了立方类型标记。 |
| `E0445` | 由程序自身的 `@error("...")` 调用引发的编译期错误。 |
| `E0446` | 非零元数元函数未加括号而以裸名称引用（不能直接作为值传递；请包裹在 lambda 中）。 |
| `E0000` / `W0000` | 在 `meta fn` 内部通过 `compile_error` / `compile_warning` 内建函数（`using [CompileDiag]`）引发的诊断；在表达式位置，请使用 `@error("...")`（`E0445`）或 `@warning("...")`。 |

## 声明属性、派生与阶段警告 {#declaration-attribute-derive-and-stage-warnings}

| 诊断码 | 类别 | 含义 |
|------|----------|---------|
| `W0400` | 属性 | 未知属性（在默认校验模式下作为无操作警告接受）。 |
| `W0401` | 属性 | 合法属性被置于不支持的目标上（注意：函数上的 `@repr` 为无条件编译错误）。 |
| `W0402` | 属性 | 同一项上存在相互冲突的属性（例如 `@cold` + `@hot`），或在严格模式（`allow_unknown = false`）下被拒绝的未知属性。 |
| `W0403` | 属性 | 同一项上重复出现不可重复属性（例如两个 `@verify` 或两个 `@inline` 属性）。 |
| `W0507` | 派生 | `@derive(...)` 在语法上被接受，但未在该类型上为所请求的协议生成实现。 |
| `W1000` | 分阶段 | `quote` 表达式中的阶段不匹配。 |
| `W1001` | 分阶段 | 未使用的元阶段。 |
| `W1002` | 分阶段 | 阶段降级警告。 |

## 元求值器错误码（`M0xx`–`M6xx`） {#meta-evaluator-error-codes-m0xx-m6xx}

`MetaError`（`crates/verum_compiler/src/meta/error.rs`）将编译期求值错误分为七个编号家族。部分错误码还带有等价的标准 `E` 码后缀（标于括号内），以便与工具链兼容。

### `M0xx` —— 核心元错误 {#m0xx-core-meta-errors}

| 诊断码 | 变体 | 含义 |
|------|---------|---------|
| `M001` | `MetaFunctionNotFound`（`E100`） | 作用域中未找到元函数 |
| `M002` | `MetaArityMismatch` | 传给元函数的参数数量错误 |
| `M003` | `TypeMismatch`（`E101`） | 元表达式中的类型不匹配 |
| `M004` | `MetaEvaluationFailed` | 通用编译期求值失败 |
| `M005` | `CircularDependency` | 元函数之间存在循环调用依赖 |
| `M006` | `InvalidMetaStage` | `meta(N)` 或 `quote(M)` 中的阶段层级无效 |
| `M007` | `MetaStageMismatch` | 阶段一致性违规（`current` 与 `target` 不一致） |
| `M008` | `MetaFunctionNotPure` | 元函数具有编译期禁止的副作用 |

### `M1xx` —— 元内建函数错误 {#m1xx-meta-builtin-errors}

| 诊断码 | 变体 | 含义 |
|------|---------|---------|
| `M101` | `UnknownBuiltin` | 未知的元内建函数名 |
| `M102` | `ArityMismatch` | 传给元内建函数的参数数量错误 |
| `M103` | `TypeMismatchBuiltin`（`E101`） | 参数类型与内建函数签名不匹配 |
| `M104` | `BuiltinEvalError` | 元内建函数执行失败 |
| `M105` | `BuiltinNotAvailable` | 该内建函数在当前阶段不可用 |
| `M106` | `AssertionFailed` | 编译期执行期间断言失败 |

### `M2xx` —— 元上下文错误 {#m2xx-meta-context-errors}

| 诊断码 | 变体 | 含义 |
|------|---------|---------|
| `M201` | `MissingContext`（`E100/E101`） | 内建函数要求某个未在 `using [...]` 中声明的上下文 |
| `M202` | `UnknownContext`（`E100`） | `using` 子句中存在未知上下文名 |
| `M203` | `ContextCapabilityDenied` | 操作被当前活跃上下文的能力集拒绝 |
| `M204` | `ContextScopeViolation` | 元上下文在其有效作用域之外使用 |
| `M205` | `DuplicateContext` | 同一上下文在 `using [...]` 中被列出多次 |

### `M3xx` —— 沙箱与资源限制错误 {#m3xx-sandbox-and-resource-limit-errors}

| 诊断码 | 变体 | 含义 |
|------|---------|---------|
| `M301` | `ForbiddenOperation`（`E103`） | 元沙箱中禁止的操作（时钟、RNG、派生进程、FFI、可变全局变量） |
| `M302` | `MemoryLimitExceeded` | 超出内存预算（沙箱默认：`100 MB`） |
| `M303` | `RecursionLimitExceeded` | 超出递归深度（沙箱默认：`1_000`） |
| `M304` | `IterationLimitExceeded` | 超出循环迭代次数预算（沙箱默认：`1_000_000`） |
| `M305` | `TimeoutExceeded` | 超出执行时间预算（沙箱默认：`30_000 ms`） |
| `M306` | `IONotAllowed`（`E103`） | 试图在元上下文中执行文件或网络 I/O |
| `M307` | `UnsafeNotAllowed`（`E103`） | 试图在元上下文中使用 `unsafe` 构造 |
| `M308` | `PathTraversalBlocked` | 在 `BuildAssets` 中拦截了绝对路径、`..` 路径穿越或逃逸符号链接 |

遇到 `M301` 或 `M306` 时，请改用受认可的编译期替代方案：使用 `BuildAssets.load_text` / `BuildAssets.load` 读取项目作用域内的只读文件，使用 `ProjectInfo.package_version()` / `ProjectInfo.target_triple()` 获取确定性构建元数据，并使用 `Hygiene.gensym(...)` 生成唯一标识符。

### `M4xx` —— 引用生成与卫生性错误 {#m4xx-quote-and-hygiene-errors}

| 诊断码 | 变体 | 含义 |
|------|---------|---------|
| `M400` | `InvalidQuoteSyntax` | `quote { ... }` 代码块内存在畸形语法 |
| `M401` | `UnquoteOutsideQuote` | 在任何外围 `quote` 代码块之外使用了 `$` 拼接 |
| `M402` | `HygieneViolation` | 卫生性检查检测到意外的名称捕获 |
| `M403` | `GensymCollision` | 内部生成的符号发生碰撞 |
| `M404` | `ScopeResolutionFailed` | 生成代码中的绑定无法解析 |
| `M405` | `QuoteStageError` | 目标阶段无效（`quote(target)` 中 `target >= current`） |
| `M406` | `LiftTypeMismatch` | 对缺少编译期记号表示的类型调用了 `lift(...)` |
| `M407` | `InvalidTokenTree` | 引用块内存在畸形的记号树 |
| `M408` | `CaptureNotDeclared` | 捕获了未经显式绑定或参数拼接声明的标识符 |
| `M409` | `RepetitionMismatch` | `$[for ...]` 展开中的序列长度不匹配 |

### `M5xx` —— 类型级计算错误 {#m5xx-type-level-computation-errors}

| 诊断码 | 变体 | 含义 |
|------|---------|---------|
| `M501` | `TypeReductionFailed` | 类型级计算未能归约 |
| `M502` | `NormalizationDiverged` | 类型规范化超过迭代次数上限 |
| `M503` | `SMTVerificationFailed` | SMT 求解器无法验证类型约束 |
| `M504` | `ProofConstructionFailed` | 未能为目标构造证明项 |
| `M505` | `RefinementViolation` | 在编译期违反了精化谓词 |
| `M506` | `MetaWhereUnsatisfied` | `where meta` 约束未满足 |

### `M6xx` —— 常量求值错误 {#m6xx-const-evaluation-errors}

| 诊断码 | 变体 | 含义 |
|------|---------|---------|
| `M601` | `NonConstExpression` | 表达式无法在编译期求值 |
| `M602` | `ConstOverflow` | 常量求值期间发生整数溢出 |
| `M603` | `DivisionByZero` | 常量求值期间发生除以零 |
| `M604` | `ConstTypeMismatch` | 常量表达式中的类型不匹配 |
| `M605` | `IndexOutOfBounds` | 常量求值中数组或切片索引越界 |
| `M606` | `PatternNotExhaustive` | 常量 `match` 中的模式未穷尽 |
| `M607` | `NoMatchingArm` | 常量 `match` 中没有匹配的分支 |

## 从元函数发出诊断（`CompileDiag`） {#emitting-diagnostics-from-meta-functions-compilediag}

元编程作者通过 `core.meta.contexts.CompileDiag` 报告面向调用方的诊断信息：

```verum
CompileDiag.emit_error(message, span);
CompileDiag.emit_warning(message, span);
CompileDiag.emit_note(message, span);
CompileDiag.emit_help(message, span);
CompileDiag.emit_error_with_code(code, message, span);
CompileDiag.emit_warning_with_code(code, message, span);
```

没有 `abort` 方法：请发出诊断并返回 `TokenStream.empty()`，以便编译过程在单遍内报告全部发现的问题。`CompileDiag.has_errors()`、`.error_count()` 和 `.warning_count()` 用于检查累计计数。

对于带修复建议的多跨度诊断，请使用 `DiagnosticBuilder`：

```verum
CompileDiag.diagnostic()
    .error("unsupported variant")
    .primary_span(v.span, "this variant uses a tuple shape")
    .secondary_span(t.span, "this generator only handles records")
    .help("convert the variant to a record or write an explicit implement block")
    .emit();
```

## 元代码检查器提示（`MetaLinter`） {#meta-linter-advisories-metalinter}

`MetaLinter`（`crates/verum_compiler/src/meta/linter/patterns.rs`）针对十八种安全与可靠性模式检查 `meta fn` 函数体：

- **安全错误（始终为 `error`）：** SQL 注入、命令注入、路径穿越、动态代码执行、不安全内存访问、隐藏 I/O、全局状态修改以及敏感数据暴露。
- **安全性与性能警告（默认为 `warning`）：** 与外部输入拼接字符串、不安全的格式化插值、类型混淆、未检查的类型转换、可能的编译期 panic（`panic` / `unwrap`）、无界递归、无界循环、访问运行时 API、非确定性操作、过高的资源使用以及超出阈值的圈复杂度。
- **注解强制执行：** 标记为 `@safe` 的函数若触发任何不安全模式，将以检查错误失败；未标注的函数若存在不安全模式，则会收到警告并被自动标记为 `@unsafe`。

## 解读诊断信息 {#reading-a-diagnostic}

每条诊断都会报告严重级别、诊断码、消息、主源码跨度，以及可选的次要跨度、附注与帮助行：

```text
error[M402]: Hygiene violation for 'x': accidental capture of caller binding
  --> src/macros.vr:24:17
   |
24 |         let y = x + 1;
   |                 ^ resolves to caller's `x` without being spliced
   |
   = help: pass `x` as a parameter to the meta function and splice it with `$x`
```

`verum build` 与 `verum check` 会在标准错误输出（stderr）上以人类可读的格式渲染诊断信息（这两个命令当前均不接受 `--format json` 标志）。机器可读的 JSON 诊断信息可通过 LSP 以及支持 JSON 输出的命令获取，例如 `verum lint --format json`、`verum test --format json`、`verum bench --format json`、`verum audit --format json` 和 `verum verify --lsp-mode`。

## 另请参阅 {#see-also}

- **[编译模型](./compilation-model)** —— 沙箱规则与资源预算。
- **[引用生成与卫生性](./quote-and-hygiene)** —— 作用域集（sets-of-scopes）卫生性与 `M400`–`M409`。
- **[分阶段编译](./staging)** —— 阶段算术与 `M006` / `M007` / `M405` / `M406`。
- **[参考 → 元函数](/zh/docs/reference/meta-functions)** —— `E0410` 与 `E0441`–`E0446`。
- **[标准库 → meta](/zh/docs/stdlib/meta)** —— `CompileDiag` API 参考。
