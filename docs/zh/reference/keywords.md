---
sidebar_position: 2
title: 关键字
description: Verum 保留关键字、不可绑定关键字及上下文关键字的完整三层参考。
locale: "zh"
canonicalId: "reference/keywords"
canonicalSha256: "d34372ffb1a2f2de"
slug: "/zh/docs/reference/keywords"
---

# 关键字 {#keywords}

Verum 保持核心语法紧凑精炼，同时为日常标识符留出充足的命名空间。判断哪些词可以用作变量名，可归结为**三个层级**：

1. **核心保留关键字（3 个）** — `let`、`fn`、`is`。在任何位置均受保留。
2. **绑定位置禁用关键字（另 51 个；共 54 个不可绑定）** — 不能在 `let <name> = ...`、函数参数或模式绑定中作为普通变量绑定的词法单元（另外 `45` 个 `E071` 关键字，加上 `mut`、`ref`、`true`、`false`、`self`、`Self`）。
3. **上下文关键字** — 仅在特定语法槽位中具有特殊含义，在其他位置仍为合法标识符的词语。

```verum
// Tier 1 与 Tier 2 — 在绑定位置被拒绝
// let fn = 1;           // error<E071>: 'fn' is a reserved keyword
// let view = 5;         // error<E071>: 'view' is a reserved keyword
// let async = 42;       // error<E071>: 'async' is a reserved keyword
// let checked = true;   // error<E071>: 'checked' is a reserved keyword
// let match = 0;        // error<E071>: 'match' is a reserved keyword

// Tier 3 — 可用作普通变量的上下文关键字
let protocol = 6;        // 合法
let result = protocol + 1;
let meta = "header";
let default = 42;
print(f"{protocol}, {result}, {meta}, {default}");
```

:::tip{title="整词匹配"}
关键字按完整词法单元（whole token）进行匹配。任何以关键字开头的更长标识符——例如 `fn_pointer`、`is_valid`、`view_id` 或 `match_count`——在任何位置都是普通标识符。
:::

---

## 快速开始 {#quick-start}

在一个示例中查看 Verum 的三个核心保留关键字（`let`、`fn`、`is`）以及和类型匹配与上下文标识符（`status`、`ready`）：

```verum
type Status is Ready | Busy(Int);

fn describe(s: &Status) -> Text {
    match s {
        Status.Ready => "ready",
        Status.Busy(n) => f"busy:{n}",
    }
}

fn main() {
    // Only let, fn, and is are core vocabulary; contextual names remain usable
    let status = Status.Busy(3);
    let ready = status is Status.Ready;
    assert(!ready);
    assert_eq(describe(&status), "busy:3");
    print(f"keywords ok: {describe(&status)}");
}
```

## Tier 1 — 核心保留关键字（3 个） {#tier-1-core-reserved-keywords-3}

这三个词法单元构成 Verum 语法的结构主干，**绝不能**在任何位置作为标识符出现：

| 关键字 | 作用 |
|---|---|
| `let` | 变量与模式绑定（`let x = ...;`）。 |
| `fn` | 函数与生成器定义（`fn foo() { ... }`、`fn* gen() { ... }`）。 |
| `is` | 统一类型定义分隔符（`type T is ...;`）与模式测试运算符（`x is Some(v)`）。 |

```verum
let fn_pointer = compute;   // 合法 — 仅整词匹配
let is_ready = true;        // 合法
```

---

## Tier 2 — 绑定位置禁用关键字（另 51 个；共 54 个不可绑定） {#tier-2-refused-in-binding-position-51-additional-54-total-unbindable}

除 `let`、`fn` 与 `is` 之外，当前解析器（`crates/verum_fast_parser/src/pattern.rs`）还在变量绑定位置（`let <name> = ...`、函数参数与解构模式绑定）拒绝**另外 51 个词法单元**，使**不可绑定标识符总数达到 54 个**。

### 另 45 个 `E071` 关键字 {#45-additional-e071-keywords}

尝试绑定以下 45 个词中的任意一个（或上述 3 个 Tier 1 关键字——**共 48 个 `E071` 词**）都会报错失败：`error<E071>: '<name>' is a reserved keyword and cannot be used as an identifier here`：

| 类别 | 关键字 |
|---|---|
| **控制流（9 个）** | `if`、`else`、`match`、`return`、`for`、`while`、`loop`、`break`、`continue` |
| **绑定、类型转换与模式（6 个）** | `as`、`in`、`move`、`checked`、`view`、`with` |
| **声明与可见性（8 个）** | `type`、`where`、`mount`、`const`、`static`、`pub`、`public`、`private` |
| **异步、错误与清理（7 个）** | `async`、`try`、`throw`、`throws`、`defer`、`errdefer`、`finally` |
| **安全性、FFI 与注入（4 个）** | `unsafe`、`ffi`、`extern`、`inject` |
| **类型、线性性与递归（8 个）** | `affine`、`linear`、`tensor`、`inductive`、`coinductive`、`cofix`、`unknown`、`typeof` |
| **验证与多阶段元编程（3 个）** | `decreases`、`quote`、`lift` |

:::warning{title="会触发 E071 的常见英文单词"}
命名变量或循环绑定时，请留意上表中的短英文名词和形容词：`view`、`checked`、`match`、`in`、`as`、`async`、`move`、`type`、`where`、`with`、`try`、`mount`、`lift`、`quote`、`linear`、`unknown` 以及所有控制流关键字（`if`、`else`、`for`、`while`、`loop`、`break`、`continue`、`return`）在绑定位置都会触发 `E071` 错误。请使用更具描述性的名词或后缀重命名（例如 `view_slice`、`is_checked`、`entry`、`kind`）。
:::

### 6 个特殊绑定、字面量与接收者词法单元 {#6-special-binding-literal-and-receiver-tokens}

另有六个词法单元因具有专门的模式、字面量或接收者含义，不能绑定为普通变量：

| 词法单元 | 不能绑定为普通变量的原因 |
|---|---|
| `mut` | 可变绑定修饰符（`let mut x = 1;`）；其后必须跟一个标识符。 |
| `ref` | 按引用绑定修饰符（`let ref x = v;`）；其后必须跟一个标识符。 |
| `true` | 布尔字面量；解析为字面量模式而非变量绑定。 |
| `false` | 布尔字面量；解析为字面量模式而非变量绑定。 |
| `self` | 方法接收者值及当前模块路径段；不是 `let` 绑定模式。 |
| `Self` | `protocol` 与 `implement` 块内的实现类型；不是 `let` 绑定模式。 |

```verum
// 这 6 个在普通 `let` 绑定位置均会失败：
// let mut = 1;     // `mut` 后期望绑定名称
// let ref = 1;     // `ref` 后期望绑定名称
// let true = 1;    // 可反驳字面量模式（E429）
// let self = 1;    // 模式中出现意外的 `self`
// let Self = 1;    // 模式中出现意外的 `Self`
```

---

## Tier 3 — 上下文关键字 {#tier-3-contextual-keywords}

上下文关键字仅在期望它们的语法槽位中才取其关键字含义。它们分为两组：模式解析器允许作为绑定名称的专用词法单元，以及在词法分析器中属于普通 `Ident` 词法单元、仅由解析器按上下文识别的标识符。

### 上下文词法关键字（58 个词法单元） {#contextual-lexer-keywords-58-tokens}

这 58 个词法单元声明于 `crates/verum_lexer/src/token.rs`，并由 `crates/verum_fast_parser/src/pattern.rs` 允许在绑定位置使用：

| 分组 | 关键字 |
|---|---|
| **可见性（2 个）** | `internal`、`protected` |
| **模块与声明（12 个）** | `module`、`link`、`implement`、`protocol`、`extends`、`context`、`using`、`provide`、`layer`、`pattern`、`cog`、`super` |
| **修饰符与多阶段（4 个）** | `pure`、`volatile`、`meta`、`stage` |
| **异步、流与推导式（9 个）** | `await`、`spawn`、`select`、`nursery`、`recover`、`yield`、`stream`、`set`、`gen` |
| **契约与验证（4 个）** | `requires`、`ensures`、`invariant`、`result` |
| **证明 DSL 与量词（18 个）** | `theorem`、`lemma`、`axiom`、`corollary`、`proof`、`calc`、`have`、`show`、`suffices`、`obtain`、`by`、`qed`、`induction`、`cases`、`contradiction`、`forall`、`exists`、`implies` |
| **内置证明策略（9 个）** | `auto`、`blast`、`simp`、`smt`、`ring`、`field`、`omega`、`trivial`、`assumption` |

:::note{title="语句与子句引导词在表达式位置的注意事项"}
虽然上述全部 58 个词法单元都能通过 `pattern.rs` 的模式解析，但其中一部分声明与子句引导词——`await`、`axiom`、`corollary`、`implement`、`lemma`、`module`、`provide`、`pure`、`theorem` 和 `using`——**不会**被解析为裸主表达式（bare primary expression），而 `spawn`、`yield`、`forall` 和 `exists` 在表达式开头出现时会引导各自对应的表达式形式。请避免将这 14 个词用作局部变量名；诸如 `protocol`、`context`、`meta`、`result`、`layer`、`pattern`、`field`、`stage`、`link`、`set`、`gen`、`stream`、`select`、`nursery`、`recover`、`internal`、`protected`、`volatile`、`cases`、`proof`、`ring`、`auto` 和 `requires` 等常见上下文名称则可顺畅地同时用作绑定与表达式。
:::

重点上下文词法单元说明：

- **`cog`**：规范的根模块关键字（`cog.math.Vector`、`public(cog)`）。词法分析器也接受 `crate` 作为兼容别名，并生成相同的 `TokenKind::Cog` 词法单元，但 `cog` 是 Verum 的规范拼写。
- **`link`**：`mount_stmt` 中可接受的 `mount` 同义词；新代码中建议优先使用 `mount`。
- **`layer`**：将 `provide` 语句组合为可组合的上下文层（`layer AppLayer { provide Db = db; }`、`layer Full = DbLayer + LogLayer;`）。
- **`volatile`**：用于内存映射 I/O 的指针类型修饰符（`*volatile UInt32`、`*volatile mut UInt32`）。
- **`set`、`gen`、`stream`**：推导式与流前缀（`set{x for x in xs}`、`gen{x for x in xs}`、`stream[0..100]`）；只要其后不跟 `{` 或 `[`，即可用作普通标识符。
- **`select`、`nursery`、`calc`**：后接 `{`（或选项加 `{`）时构成表达式形式，否则作为普通标识符使用（例如 `select(fd)`）。
- **`result`**：在 `ensures` 后置条件内指代返回值，在其他位置仍是合法的局部变量名。

### 仅解析器识别的上下文标识符 {#parser-only-contextual-identifiers}

这些词在词法分析器看来是**普通标识符**（`TokenKind::Ident`）。解析器仅在特定语法位置按拼写检查它们，因此在其他任何位置它们都可以完全不受限制地用作变量名、参数名和函数名：

| 词 | 作为关键字生效的语法槽位 |
|---|---|
| `default` | `implement` 块内的可重写项修饰符（`default fn fmt(&self) -> Text`）。 |
| `codata` | 记录风格的余归纳类型定义（`type Str<A> is codata { head: A, tail: Str<A> };`）。 |
| `impl` | 静态协议类型中 `implement` 的上下文别名（`fn f(x: impl Display)`）。 |
| `biased` | 按优先级排序的 `select` 表达式（`select biased { ... }`）。 |
| `on_cancel` | 附加到 `nursery` 块的取消处理器（`nursery { ... } on_cancel { ... }`）。 |
| `tactic` | 自定义证明策略声明（`tactic my_tactic(...) { ... }`）。 |
| `from` | `obtain`、`corollary` 与定理契约中的前提或见证来源。 |
| `given` | `theorem` 与 `lemma` 声明中的假设子句。 |
| `ghost` | `theorem` 与 `lemma` 声明中的仅证明擦除契约子句前缀。 |
| `some` | 存在类型前缀（`some I: Iterator<Item = Int>`）。 |
| `dyn` | 动态协议对象类型前缀（`dyn Display`）。 |
| `universe` | 泛型中的宇宙层级参数（`fn retain_at<universe u>(value: Type(u)) -> Type(u)`）。 |
| `Type` | 类型宇宙（`Type`、`Type(0)`、`Type(u)`）与种类注解（`F: Type -> Type`）。 |
| `Prop` | 证明无关命题宇宙（`Prop : Type(1)`）。 |
| `Level` | 宇宙层级种类注解（`u: Level`）。 |
| `max` | 宇宙层级最大值（`Type(max(u, v))`）。 |

```verum
implement Display for Item {
    default fn fmt(&self, f: &mut Formatter) -> Result<(), FormatError> {
        f.write_str(&self.name)
    }
}

let default = 42;       // 在 `implement` 外部为普通标识符
let tactic = "greedy";  // 在策略声明外部为普通标识符
let from = 0;           // 在证明子句外部为普通标识符
```

---

## 内置 prelude 变体词法单元（4 个） {#built-in-prelude-variant-tokens-4}

四个大写的 prelude 变体名称也在 `crates/verum_lexer/src/token.rs` 中被词法分析为专用词法单元，以便 `Maybe<T>` 与 `Result<T, E>` 的模式和表达式能够无歧义地直接解析：

```
Some    None    Ok    Err
```

词法分析器的 `TokenKind` 枚举总计定义了 **116** 个关键字与变体词法单元：**3** 个核心保留关键字 + **51** 个额外不可绑定关键字 + **58** 个上下文词法关键字 + **4** 个 prelude 变体词法单元。

---

## 非关键字的词法单元 {#tokens-that-are-not-keywords}

其他语言中常见的一些符号和词语在 Verum 中**并非**关键字：

- **`!`**：在表达式中为运算符词法单元（逻辑非），在类型位置中为 never/底类型（`fn diverge() -> !`）。Verum 没有带 `!` 后缀的宏。
- **`null`**：不是关键字。在安全代码中使用 `Maybe.None`，对于裸指针则使用 `core.intrinsics.memory.null_ptr<T>()` / `null_ptr_mut<T>()`。
- **`Pi`**：不是关键字。依赖函数写为普通的 `fn` 声明（`fn replicate<T>(n: Int { self >= 0 }, x: T) -> [T; n]`）。
- **`imax`**：宇宙层级表达式中不支持（请使用 `max(u, v)`）。
- **`struct`、`enum`、`trait`**：不是 Verum 关键字——Verum 使用统一的 `type Name is ...;` 定义（`type Point is { ... };`、`type Option<T> is None | Some(T);`、`type Display is protocol { ... };`）。

---

## 语法参考 {#grammar-reference}

权威的关键字产生式位于[语法 (EBNF)](/zh/docs/reference/grammar-ebnf) 规范中：

```ebnf
keyword = reserved_keyword | primary_keyword | control_flow
        | async_keywords | modifiers | ffi_keywords
        | module_keywords | additional_keywords | proof_keywords
        | lexer_only_reserved ;
```

## 另请参阅 {#see-also}

- **[语法 (EBNF)](/zh/docs/reference/grammar-ebnf)** — 完整的词法与句法产生式。
- **[语法概览](/zh/docs/language/syntax)** — Verum 语法导览。
- **[运算符](/zh/docs/reference/operators)** — 运算符优先级与结合性。
- **[内置函数](/zh/docs/reference/builtins)** — 编译器提供的无 `!` 函数。
