---
sidebar_position: 9
title: 元编程诊断
description: 元编程子系统发出的诊断类别——结构化错误、静态检查（linter）建议以及每条消息的格式。
locale: "zh"
canonicalId: "language/meta/error-codes"
canonicalSha256: "1e4f447d05b12fbc"
slug: "/zh/docs/language/meta/error-codes"
---

# 元子系统诊断 {#meta-subsystem-diagnostics}

元编程子系统发出诊断的格式与编译器其余部分一致：严重级别、消息、一个带标注源码片段的主跨度（primary span）、零个或多个次跨度（secondary spans），以及在传入 `--format json` 时可被机器解析的 JSON 格式。

本页编录了**诊断类别（diagnostic categories）**——即元子系统可能产生的错误和警告形态。具体的错误代码与措辞在次要版本之间保持稳定，但在主版本之间可能会变化；当某个错误代码发生变更时，发行说明中会予以指出。

## 诊断类别 {#diagnostic-categories}

元编程诊断分为五个结构化类别，内部各自对应一个独立的错误类型：

| 类别 | 触发来源 |
|---|---|
| `ParseError` | 格式错误的 quote、不平衡的拼接（splice）、出现在 quote 之外的游离 `$` |
| `MacroError` | 展开期失败——形态不匹配、参数错误 |
| `SandboxError` | 试图在元函数中执行被禁止的操作 |
| `TypeError` (meta) | 拼接后的表达式在拼接点处未能通过类型检查 |
| `InterpreterError` | 展开期间违反资源限制或非确定性约束 |

这五类诊断全部接入标准诊断流水线：它们会出现在 `verum build` 输出中，由 LSP 内联展示，并且 CI 可以按类别名称对其进行过滤。

## `ParseError` —— quote / 拼接语法 {#parseerror-quote-splice-syntax}

当元子系统的解析器拒绝某个 quote 体或拼接形式时触发。典型诱因包括：

- `quote { ... }` 内部的花括号不平衡。
- 在任何外层 `quote` 之外出现了 `$ident` 或 `${expr}`。
- 格式错误的迭代：`$[for x in xs { ... ]` 缺少闭合的 `]`，或分隔符与重复模式不匹配。
- 无效的阶段说明符（stage specifier）：`quote(abc)` 或 `$(stage bad){ expr }`。
- 分词后包含未知字符的 token 树。

该诊断总会标出引发问题的字符，并在上下文允许时给出正确写法的建议：

```
error: unbalanced quote body
  --> src/macros.vr:24:12
   |
24 |     quote { let x = 1 ;
   |            ^ opening `{` is never closed
   |
   = help: add `}` at the end of the quote body, or use `$[for …]` for
           iteration that produces multiple statements.
```

## `MacroError` —— 展开期失败 {#macroerror-expansion-time-failure}

当宏完成了展开，但输出形态不符合拼接点的预期时触发。典型诱因包括：

- 拼接点处于表达式位置，而宏产出了一个项（item），或反之亦然。
- 宏的 `using [...]` 子句遗漏了必需的元上下文。
- 宏按字符串字面量解析某个参数，却收到了非字面量的 token 树。
- 派生宏运行在它无法处理的类型上（协议类型、无字段类型，或泛型无法施加约束的类型）。
- 宏的 `TypeInfo` 驱动分支通过 `CompileDiag.emit_error(...)` 发出了诊断，随后返回了拼接点无法使用的流。

该诊断通常携带两个跨度：宏调用点，以及生成输出中存在问题的构造。

## `SandboxError` —— 禁止的编译期操作 {#sandboxerror-forbidden-compile-time-operation}

当元函数体引用了沙盒拒绝允许的操作时触发。被禁止的操作及其受认可的替代方案在[编译模型 → 元沙盒](./compilation-model#the-meta-sandbox)中有完整列举；简明列表如下：

- 系统时钟（`Clock.*`、`Time.*`）——禁止。如需确定性标记，请使用 `ProjectInfo.build_id()`。
- 随机性（`Random.*`）——禁止。如需每次调用确定的标识符，请使用 `Hygiene.gensym(...)`。
- 网络 I/O（`Http`、`tcp_*`、`udp_*`）——在任何阶段均禁止。外部数据必须通过构建系统流入。
- 文件系统（通用）——在 `BuildAssets` 之外禁止，且仅限项目声明的资产根目录内部。
- 进程派生——完全禁止。

只要存在受认可的替代方案，每条 `SandboxError` 消息末尾都会附带一行 **help** 提示指向它。

## `TypeError`（在拼接点） {#typeerror-at-splice-site}

当宏生成的代码进入 Pass-3 类型检查器并被拒绝时触发。这是新编写的派生宏和属性宏中最常见的一类错误。典型形态包括：

- 生成的调用传入了错误数量的参数（通常是 `$[for ...]` 中遗漏或重复某项导致的 bug）。
- 生成的表达式类型错误（通常是 `lift` 了一个值，而其 `Quotable` 实现产出的类型与拼接点预期不符）。
- 生成的函数引用了一个在拼接点作用域内不可见的标识符——要么是因为卫生模型拒绝了捕获，要么是因为拼接该标识符时使用了错误的上下文。

该诊断的主跨度是**拼接点**，而不是产出错误代码的 quote。次跨度会指回对应的 quote。这一点至关重要：bug 通常出在宏里，但错误显现在用户的源文件中。输出中的两个跨度让这种关联一目了然。

## `InterpreterError` —— 资源限制 {#interpretererror-resource-limits}

当宏超出其某项预算时触发：

- **递归深度限制**——默认 256 层嵌套调用。
- **时间限制**——每次调用默认 10 秒。
- **内存限制**——每次调用默认 256 MB。
- **非确定性触发**——增量缓存在相同输入下观测到了不一致的输出。理论上不可能发生；出现即表明存在编译器 bug。

这四项限制都可以通过在元函数声明上添加 `@meta[recursion_limit = N]`、`@meta[timeout = N]`、`@meta[memory = N]` 属性来（针对特定元函数）放宽。

## 严重级别 {#severity}

每条元编程诊断都具有以下四种严重级别之一，继承自更广泛的诊断系统：

| 严重级别 | 行为 |
|---|---|
| `error` | 导致构建失败。展开中止，不产出输出。 |
| `warning` | 打印输出但不使构建失败。可通过 `[lint]` 配置。 |
| `note` | 随主消息一同发出；仅承载上下文信息。 |
| `help` | 指向受认可的修复方式。始终可选。 |

宏作者通过 `CompileDiag` 上下文发出这些诊断：

```verum
CompileDiag.emit_error(message, span);
CompileDiag.emit_warning(message, span);
CompileDiag.emit_note(message, span);
CompileDiag.emit_help(message, span);
CompileDiag.emit_error_with_code(code, message, span);
CompileDiag.emit_warning_with_code(code, message, span);
```

这里没有 `abort`。无法继续执行的宏只需发出诊断并返回 `TokenStream.empty()`；由于已发出错误，构建自然会失败。`CompileDiag.has_errors()`、`.error_count()` 和 `.warning_count()` 让宏可以查看自己已经报告了多少诊断。

或者，为了发出带多个跨度的完整结构化诊断，可以从上下文获取一个构建器——每个方法都返回该构建器，而 `emit` 会消耗它：

```verum
CompileDiag.diagnostic()
    .error("unsupported variant")
    .primary_span(v.span, "this variant uses a tuple shape")
    .secondary_span(t.span, "but the derive only handles records")
    .help("convert the variant to a record, or add `@derive(ClonePartial)`")
    .emit();
```

## 静态检查（Linter）建议（默认为警告） {#linter-advisories-warnings-by-default}

除硬性错误外，静态分析 Pass 还会针对那些虽然被允许但颇为可疑的模式发出建议。代表性类别包括：

- **没有可见基准情形的递归宏。**
- **宏输出在 quote 内部引用了仅限运行时的上下文**——拼接点将无法访问该上下文。
- **未使用的已声明元上下文**——宏请求了它从未使用的能力。
- **由派生宏产出的空 `implement` 块。**
- **缺少安全属性的插值处理器**——处理器在未声明转义行为的情况下发出用户可控文本；项目可通过 `[lint.require_interpolation_safety = "error"]` 将其提升为错误。
- **循环派生依赖**——`@derive(A)` 依赖 B，而 B 又依赖 A。
- **属性顺序不一致**——例如，在通常约定 `@verify` 在前的情况下将 `@verify` 放在 `@derive` 之后。

每条建议都可以在 `verum.toml` 的 `[lint]` 下单独静默、降级为 note 或提升为 error：

```toml
[lint]
meta = "warn"                              # 默认值
"meta.recursive_macro" = "error"
"meta.unused_context" = "allow"
"meta.interpolation_safety_missing" = "error"
```

## 阅读诊断信息 {#reading-a-diagnostic}

每条元编程诊断都具有一致的格式：

```
error: hygiene violation — accidental capture
  --> src/macros.vr:24:21
   |
24 |         let y = x + 1;
   |                 ^ this identifier resolves to the caller's `x`
   |
   = help: receive `x` as a parameter to the macro and splice it with `${x}`,
           or apply `@capture(x)` to the meta function to inherit the
           caller's binding explicitly.
   = note: see https://verum-lang.org/docs/language/meta/quote-and-hygiene
```

四个强制组成部分：

1. **严重级别**（`error`）与**消息**（人类可读的摘要）。
2. **主跨度**（`--> file:line:col`）——光标应定位的位置。
3. **带标注的源码行**——高亮显示有问题的构造。
4. **帮助行（Help line）**——受认可的修复方案，或指向更深入解释的链接。

在相关情况下，诊断还会包含**次跨度**（相关位置：触发派生的类型声明、不匹配的参数等）以及链接回本文档的 **note**。

## JSON 输出 {#json-output}

`verum build --format json` 为每条诊断输出一个 JSON 对象：

```json
{
  "level": "error",
  "class": "MacroError",
  "message": "hygiene violation — accidental capture",
  "primary_span": {
    "file": "src/macros.vr",
    "start_line": 24, "start_col": 21,
    "end_line": 24,   "end_col": 22
  },
  "secondary_spans": [],
  "help": [
    "receive `x` as a parameter to the macro and splice it with `${x}`"
  ],
  "notes": [
    "see https://verum-lang.org/docs/language/meta/quote-and-hygiene"
  ]
}
```

适合接入编辑器插件、CI 仪表板或自定义测试框架。

## 另请参阅 {#see-also}

- **[编译模型](./compilation-model)**——这些诊断在编译流水线中的产生位置。
- **[Quote 与卫生性](./quote-and-hygiene)**——大多数 `MacroError` / 卫生性相关诊断的来源。
- **[宏的种类](./macro-kinds)**——四种宏形式以及各自容易产生的诊断。
- **[标准库 → meta → `CompileDiag`](/zh/docs/stdlib/meta)**——宏作者用于发出诊断的 API。
