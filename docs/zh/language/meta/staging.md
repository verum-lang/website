---
sidebar_position: 5
title: 多阶段引用模板
description: "Verum 中的 N 级多阶段元编程——meta(N)、quote(M)、跨阶段 lift、$(stage N){ ... } 与 $$ 转义。"
locale: "zh"
canonicalId: "language/meta/staging"
canonicalSha256: "ae1a75c5dc560a1c"
slug: "/zh/docs/language/meta/staging"
---

# 多阶段引用模板 {#multi-stage-quoting}

在单阶段元编程中，`meta fn` 运行在 **stage 1** 并为 **stage 0**（运行期）生成代码。Verum 将其推广为 **N 阶段引用模板（N-stage quoting）**：stage-2 函数生成 stage-1 元函数，stage-3 函数生成 stage-2 函数，依此类推。

## 快速开始 {#quick-start}

将编译期分阶段求值（求值为 `const` 常量的 `@const fn`）与 `fn main()` 中的 stage-0 运行期执行分离开来：

```verum
@const
fn bytes_for_pages(pages: Int, page_size: Int) -> Int {
    pages * page_size
}

const REGION_BYTES: Int = bytes_for_pages(4, 1024);
const ARENA_BYTES: Int = bytes_for_pages(16, 4096);

fn main() {
    assert_eq(REGION_BYTES, 4096);
    assert_eq(ARENA_BYTES, 65536);
    print(f"meta-staging ok: region={REGION_BYTES}, arena={ARENA_BYTES}");
}
```

## 阶段与阶段算术 {#stages-and-stage-arithmetic}

| 阶段 | 语法 | 生成内容 |
|:----:|------|----------|
| 0 | `fn`（运行期） | 在运行期执行 |
| 1 | `meta fn` / `meta(1) fn` | `quote { ... }` 或 `quote(0) { ... }` → stage-0 代码 |
| 2 | `meta(2) fn` | `quote { ... }` 或 `quote(1) { ... }` → stage-1 `meta fn` 代码 |
| 3 | `meta(3) fn` | `quote { ... }` 或 `quote(2) { ... }` → stage-2 `meta(2) fn` 代码 |

基本的阶段一致性不变量（`grammar/verum.ebnf` `meta_modifier` 与 `quote_expr`，由错误码 **`M405`** 强制检查）：

> 在处于 stage `N` 的函数内部，裸 `quote { ... }` 以 stage `N - 1` 为目标。显式的 `quote(M) { ... }` **必须满足 `M < N`**。

在 `meta(2) fn` 内部直接编写 `quote(2) { ... }` 会触发阶段错误（`M405: Quote stage 2 >= current stage 2`）；stage-2 函数通过 `quote(1) { ... }`（或裸 `quote { ... }`）引用 **stage-1** 代码，而在生成出的那个 stage-1 `meta fn` 内部，再通过 `quote(0) { ... }`（或裸 `quote { ... }`）引用 **stage-0** 代码。

## 何时值得使用多阶段 {#when-multi-stage-is-worth-it}

大多数编译期代码只需要 stage 1。当你遇到真正的两级生成问题时，再选择 `meta(2)`：

- **生成宏的库** — 由库根据用户提供的模式或协议生成特化的 stage-1 派生或编解码器。
- **分阶段特化** — stage 2 生成针对固定维度或内存布局特化的 stage-1 生成器，随后 stage 1 再将其展开为运行期内核。
- **策略生成器** — stage 2 生成可复用的 stage-1 证明策略（proof tactics）。

## 声明 stage-2 函数 {#declaring-a-stage-2-function}

```verum
mount core.meta.token.{Token, TokenStream};
mount core.meta.contexts.{TypeInfo, AstAccess, Hygiene};

meta(2) fn generator_for<T>() -> TokenStream
    using [TypeInfo, AstAccess]
{
    let name = TypeInfo.name_of<T>();
    let fn_ident = Token.ident(f"make_{TypeInfo.simple_name_of<T>().to_lower()}");
    let ty_ident = Token.ident(name);

    // Stage 2 使用 quote(1)（或裸 quote）生成 Stage 1 代码：
    quote(1) {
        meta fn inner() -> TokenStream
            using [TypeInfo, Hygiene]
        {
            // Stage 1 使用 quote(0)（或裸 quote）生成 Stage 0 运行期代码：
            quote(0) {
                fn $$fn_ident() -> $$ty_ident {
                    $$ty_ident.default()
                }
            }
        }
    }
}
```

由外向内阅读：

1. `meta(2) fn generator_for<T>` 在 stage 2 运行。
2. `quote(1) { ... }` 将阶段从 2 降至 1，产生 stage-1 `meta fn inner()` 的 token。
3. 在 `inner()` 内部，`quote(0) { ... }` 将阶段从 1 降至 0，产生运行期函数。

## 跨阶段引用 {#cross-stage-references}

在 stage `N` 创建的绑定**不会隐式可见**于目标为 stage `N - 1` 或更低阶段的引用块中；你必须显式跨越阶段边界。以下三种机制用于处理跨阶段引用：

### `lift(expr)` —— 将值提升为 token {#lift-expr-lift-a-value-into-tokens}

`lift(expr)` 在当前阶段求值 `expr`，并将其值作为 token 字面量嵌入到引用输出中（`$(stage current){ expr }` 的语法糖）：

```verum
meta fn staged() -> TokenStream {
    let x: Int = 6 * 7;          // stage-1 绑定
    quote(0) {
        let y: Int = lift(x);    // 在 stage-0 代码中固化为字面量 42
    }
}
```

### `$(stage N){ expr }` —— 显式阶段逃逸 {#stage-n-expr-explicit-stage-escape}

在 stage `N` 求值 `expr` 并将结果拼接进外层引用模板：

```verum
mount core.meta.token.{Token, TokenStream};

meta(2) fn outer(names: List<Text>) -> TokenStream {
    quote(1) {
        meta fn generated() -> TokenStream {
            let items: List<Text> = $(stage 2){ lift(names) };
            quote(0) {
                $[for item in items {
                    print(${lift(item)});
                }]
            }
        }
    }
}
```

### 多阶段拼接深度（`$`、`$$`、`$$$`） {#multi-stage-splice-depth}

前导 `$` 字符的数量决定了一次拼接向上跨越多少层 quote：

- `$var` — 从紧邻外层 quote 的生成者中拼接（在 stage-`N` 生成器内部为 stage `N - 1`，或在 stage-0 quote 内部为 stage 1）。
- `$$var` — 从更外一层 quote 拼接（从 stage 2 拼接进嵌套在 stage-1 quote 内的 stage-0 quote）。
- `$$$var` — 从更外两层拼接（从 stage 3 拼接进 stage 0）。

同一规则也适用于表达式拼接（`${expr}`、`$${expr}`）与重复拼接（`$[for ...]`、`$$[for ...]`）。

```verum
mount core.meta.token.TokenStream;

meta(2) fn replicate(body: TokenStream) -> TokenStream {
    quote(1) {
        meta fn inner() -> TokenStream {
            quote(0) {
                $$body   // 从 stage 2 原样拼接至 stage 0
            }
        }
    }
}
```

如果在内层 `quote(0)` 中写 `$body`，编译器会查找名为 `body` 的 stage-1 绑定，而不是 stage-2 参数。

## 阶段不匹配错误 {#stage-mismatch-errors}

编译器会追踪每个函数、quote 和绑定的阶段，在违规时抛出结构化的 `M` 系列错误与 `W10xx` lint 警告：

| 错误码 | 原因 | 修复方法 |
|--------|------|----------|
| `M006` | `meta(N)` 或 `quote(M)` 中的阶段级别无效 | 使用有效的非负整数阶段级别 |
| `M007` | 违反阶段一致性 | 保持跨阶段调用按从高阶段到低阶段排序 |
| `M405` | `QuoteStageError`：`quote(target)` 满足 `target >= current` | 确保 `target < current`（例如在 `meta(2) fn` 中使用 `quote(1)`） |
| `M406` | `LiftTypeMismatch`：值无法提升为 token | 在调用 `lift(...)` 前提取可提升的表示（基元类型、`Text`、`TokenStream`、`List`） |
| `W1000` / `W1001` / `W1002` | 阶段 lint：quote 阶段不匹配、未使用的阶段或阶段降级 | 使阶段注解与实际 quote 嵌套层数保持一致 |

## `lift` 的限制 {#lift-limits}

具有规范编译期 token 表示的值可以被提升（如 `Int`、`Float`、`Bool`、`Char`、`Text`、`TokenStream`、`Token` 等基元类型以及可提升值的 `List`）。没有源码表示的值无法被提升，并以 **`M406`** 失败：

- 函数指针或闭包。
- 引用（`&T`、`&checked T`、`&unsafe T`）。
- 不透明运行期句柄（套接字、文件描述符、互斥锁）。

请在调用 `lift(...)` 之前提取可序列化的元数据（名称、计数、基元常量）。

## 分阶段与卫生性 {#staging-and-hygiene}

每个阶段都维护自己的卫生性作用域集合。当生成必须在嵌套阶段之间保持互不相同的标识符时，请使用 `Hygiene.stage_unique_ident(base)`（或 `StageInfo.stage_unique_ident(base)`）：

```verum
mount core.meta.token.{Token, TokenStream};
mount core.meta.contexts.Hygiene;

meta(2) fn cross_hygiene() -> TokenStream using [Hygiene] {
    let outer_name = Token.ident(Hygiene.stage_unique_ident("outer"));

    quote(1) {
        meta fn inner() -> TokenStream using [Hygiene] {
            let inner_name = Token.ident(Hygiene.stage_unique_ident("inner"));
            quote(0) {
                let $$outer_name = 1;  // 互异的 stage-2 生成绑定
                let $inner_name = 2;   // 互异的 stage-1 生成绑定
                $$outer_name + $inner_name
            }
        }
    }
}
```

## 调试多阶段代码 {#debugging-multi-stage-code}

1. **`StageInfo` 上下文（`core.meta.contexts.StageInfo`）** — 直接在 `meta fn` 内查询阶段状态，并通过 `CompileDiag.emit_note(...)` 输出日志：
   - `StageInfo.current_stage() -> UInt32`
   - `StageInfo.quote_target_stage() -> UInt32`
   - `StageInfo.max_stage() -> UInt32`
   - `StageInfo.quote_depth() -> UInt32`
   - `StageInfo.is_valid_transition(from, to) -> Bool`
   - `StageInfo.can_generate(target) -> Bool`
   - `StageInfo.stage_unique_ident(base) -> Text`
   - `StageInfo.generation_chain() -> List<StageRecord>`
   - 每阶段限制：`stage_iteration_limit()`、`stage_recursion_limit()`、`stage_memory_limit()`、`stage_timeout_ms()`。

2. **阶段不匹配诊断** — 在诊断消息中报告出错位置范围、当前阶段、目标阶段与修正提示。

## 实用示例 —— 分阶段核函数特化 {#practical-example-staged-kernel-specialisation}

stage-2 生成器接收编译期张量维度并输出针对该形状定制的 stage-1 元函数，而后者又会输出固化了所算分块大小的 stage-0 运行期函数：

```verum
mount core.meta.token.{Token, TokenStream};
mount core.meta.contexts.{TypeInfo, AstAccess, Hygiene, StageInfo};

public meta(2) fn make_tiled_forward(
    kernel_name: Text,
    shape: List<Int>,
) -> TokenStream
    using [TypeInfo, AstAccess, Hygiene, StageInfo]
{
    let fn_ident = Token.ident(kernel_name);

    quote(1) {
        meta fn emit_for_shape() -> TokenStream
            using [Hygiene]
        {
            let dims: List<Int> = $(stage 2){ lift(shape) };
            let tile: Int = if dims.is_empty() { 16 } else { dims[0] };
            quote(0) {
                public fn $$fn_ident(input: &Tensor<Float32>) -> Tensor<Float32> {
                    tiled_forward_kernel(input, lift(tile))
                }
            }
        }
    }
}
```

## 另请参阅 {#see-also}

- **[编译模型](./compilation-model)** — 多遍流水线与沙箱保证。
- **[引用模板与卫生性](./quote-and-hygiene)** — 单阶段引用模板与作用域集合卫生性。
- **[Token 流 API](./token-api)** — `TokenStream`、`Token`、`MetaSpan` 与 `StageInfo`。
- **[诊断信息](./error-codes)** — `M006`、`M007`、`M405`、`M406` 与 `W1000`–`W1002`。
