---
sidebar_position: 33
title: 主动模式
description: F# 风格的用户自定义模式 —— 全模式、偏模式与参数化模式。
locale: "zh"
canonicalId: "language/active-patterns"
canonicalSha256: "fbf608ccaf50d61f"
slug: "/zh/docs/language/active-patterns"
---

# 主动模式 {#active-patterns}

**主动模式**（active pattern）是一种用户自定义的匹配分支。它在外观与使用体验上类似于构造器模式，但其匹配逻辑是一个普通的函数体——这意味着匹配器可以在决定是否（以及如何）匹配之前，对输入进行计算、解析或探测。

本页介绍以下内容：

- 如何**声明**一个主动模式（`pattern …`）。
- 如何在 `match` 分支中**使用**主动模式。
- **全模式**（total pattern）与**偏模式**（partial pattern）之间的区别。
- 模式组合子（`&`、`|`）。

## 快速开始 {#quick-start}

现在即可使用全和类型分类器，在可执行的 Verum 代码中清晰地建模自定义模式视图：

```verum
/// Executable classifier helper pairing `match` with custom parity decomposition.
type Parity is Even(Int) | Odd(Int);

fn classify_parity(n: Int) -> Parity {
    if n % 2 == 0 { Parity.Even(n / 2) } else { Parity.Odd(n) }
}

fn main() {
    let half = match classify_parity(14) {
        Parity.Even(k) => k,
        Parity.Odd(_) => -1,
    };
    assert_eq(half, 7);
    print(f"active-patterns parity split: 14 = 2 * {half}");
}
```

## 第一个示例 {#a-first-example}

经典的 F# 风格“偶数”模式：

```verum
pattern Even(n: Int) -> Bool = n % 2 == 0;

fn describe(n: Int) -> Text {
    match n {
        0 => "zero",
        Even() => f"{n} is even",
        _ => f"{n} is odd",
    }
}
```

声明 `pattern Even(n: Int) -> Bool = n % 2 == 0;` 的含义是：
*“`Even` 是一个接受 `Int` 的模式，当 `n % 2 == 0` 时匹配。”*

在 `match` 分支中，`Even()` 不带圆括号参数，因为 `n` 本身就是匹配目标（subject）。空括号表明这是一个**全模式**——它总是得出“是/否”的判定结果，而不会提取子值。

## 声明语法 {#declaration-grammar}

```ebnf
pattern_def         = visibility , 'pattern' , identifier , [ generics ]
                    , [ pattern_type_params ]
                    , '(' , pattern_params , ')'
                    , '->' , type_expr , '=' , expression , ';' ;

pattern_type_params = '(' , param_list , ')' ;   (* 模式自身的参数 *)
pattern_params      = [ param , { ',' , param } ] ;  (* 匹配目标 *)
```

模式的**返回类型**决定了它的类别：

| 返回类型     | 类别    | 含义                                          |
|--------------|---------|-----------------------------------------------|
| `Bool`       | 全模式  | 目标是否匹配？不进行值提取。                  |
| `Maybe<T>`   | 偏模式  | 若目标匹配，则提取出一个 `T`。                |

## 全模式 {#total-patterns}

返回 `Bool`。用于将条件测试写作模式：

```verum
pattern Positive(n: Int) -> Bool = n > 0;
pattern Empty(t: &Text) -> Bool  = t.is_empty();

match number {
    Positive() => handle_positive(number),
    _ => handle_nonpositive(number),
}
```

配合 `&`（模式与，pattern-AND），它们可以组合使用：

```verum
match number {
    Positive() & Even() => "positive even",
    Positive() & _      => "positive odd",
    _                   => "nonpositive",
}
```

当**两个**模式都匹配时，`&` 才匹配。与 `|`（或模式）不同，`&` 不会引入分支；它将同一个匹配目标依次穿过两个条件。

## 参数化模式 {#parameterised-patterns}

除了匹配目标之外，模式还可以接收**模式参数**——即在匹配点传入的值。该语法使用两组圆括号：

```verum
//                         模式参数                匹配目标
//                           ↓                     ↓
pattern InRange(lo: Int, hi: Int)(n: Int) -> Bool = lo <= n && n <= hi;

match temperature {
    InRange(60, 72)() => "comfortable",
    InRange(0, 32)() => "freezing",
    InRange(90, 130)() => "hot",
    _ => "extreme",
}
```

**第一组**圆括号是模式参数；**第二组**是匹配目标。参数化的全模式在 `match` 分支中始终使用双括号：`InRange(0, 100)()`。

:::caution{title="模式参数目前仅被解析，尚未接入类型检查"}

解析器接受两组括号的参数化语法（`pattern Name(p: T)(subject: U)`），但目前在构造 `PatternDecl` 时会丢弃第一组参数，且 `verum_types` 仅注册匹配目标参数。在参数绑定接入类型检查和降级流程之前，对于值参数化谓词，请使用无参数的全主动模式/偏主动模式或 `match` `if` 守卫。

:::

## 偏模式 {#partial-patterns}

返回 `Maybe<T>` 的模式是**偏模式**：匹配成功时，它会产出一个 `T`，供 `match` 分支进行绑定：

```verum
pattern ParseInt(s: &Text) -> Maybe<Int> = s.parse_int().ok();

match input {
    ParseInt()(n) => print(f"parsed {n}"),
    _ => print("not a number"),
}
```

第二组圆括号 `(n)` 中包含一个**绑定模式**——用于绑定偏模式提取结果的普通模式。

参数化的偏模式同理：

```verum
mount core.text.regex.Regex;

pattern RegexMatch(re: Text)(s: &Text) -> Maybe<List<Text>> =
    match Regex.new(re) {
        Result.Ok(compiled) => compiled.captures(s.clone()),
        Result.Err(_) => Maybe.None,
    };

fn describe(email: &Text) {
    match email {
        RegexMatch("^([^@]+)@([^@]+)$")(groups) =>
            print(f"user = {groups[1]}, domain = {groups[2]}"),
        _ => print("invalid email"),
    }
}
```

或者采用不带模式参数的精简形式：

```verum
pattern HeadTail<T>(xs: &List<T>) -> Maybe<(T, List<T>)> =
    if xs.is_empty() { Maybe.None }
    else { Maybe.Some((xs[0], xs.slice(1, xs.len()))) };

match items {
    HeadTail()((h, t)) => process(h, t),
    _ => handle_empty(),
}
```

## 在嵌套位置使用模式 {#using-patterns-in-nested-positions}

主动模式可以出现在**任何允许模式出现的位置**——不仅限于 `match` 的顶层：

```verum
let [Positive() & Even() & first, ..] = numbers
    else { fallback() };

for (InRange(0, 255)() & byte, offset) in stream.enumerate() {
    write_at(offset, byte);
}

if let ParseInt()(n) = text.trim() && n > 100 {
    print(f"big number: {n}");
}
```

它们可以与解构、`let else`、if-let 链以及流模式自由组合。

## 与守卫条件的关系 {#interaction-with-guards}

主动模式可替代 `match` 分支中大多数 `if` 守卫条件的用法。这两种形式可以互换，但表达的意图不同：

```verum
// 守卫形式：条件是临时的、仅局部用于该分支。
match n {
    x if x > 0 && x % 2 == 0 => "positive even",
    _ => "other",
}

// 主动模式形式：条件具有命名、可复用且可组合。
match n {
    Positive() & Even() => "positive even",
    _ => "other",
}
```

当条件需要复用或出现在多处时，优先使用主动模式；一次性检查则优先使用守卫条件。

## 可见性 {#visibility}

`public pattern` 会像其他顶层项一样被导出。私有模式仅在当前模块内可见。主动模式始终是顶层声明——`implement` 块允许函数、关联类型、常量和证明子句，而不允许 `pattern` 项——因此作用域限定于泛型类型的模式需要自行声明其类型参数：

```verum
public pattern Sorted<T: Ord>(xs: &List<T>) -> Bool =
    forall i in 0..xs.len() - 1. xs[i] <= xs[i + 1];

match numbers {
    Sorted() => "already sorted",
    _ => "needs sort",
}
```

## 泛型模式 {#generic-patterns}

模式可以对其匹配目标的类型进行泛型化：

```verum
pattern NonEmpty<T>(xs: &List<T>) -> Bool = !xs.is_empty();
pattern First<T>(xs: &List<T>) -> Maybe<T> = xs.first();

match list {
    First()(hd) => process(hd),
    _ => handle_empty(),
}
```

类型参数使用常规的泛型语法（尖括号）声明。

## 穷尽性检查 {#exhaustiveness}

对于穷尽性检查器而言，主动模式是**不透明的**——编译器通常无法证明一组主动模式覆盖了所有情况。当分支仅由主动模式构成时，你**必须**包含一个兜底分支 `_ =>`：

```verum
match n {
    Even() => "even",
    Odd()  => "odd",
    _ => unreachable(),      // 即使 Even 与 Odd 在逻辑上覆盖了 Int，仍必须编写该分支
}
```

在 `@verify(formal)` 函数下，如果求解器能够证明各分支已经完备，`unreachable()` 体会被优化消除——详见[证明 DSL](/zh/docs/language/proof-dsl)。

## 声明速查表 {#declaration-cheatsheet}

| 形态                                 | 声明                                                                      | 匹配点用法           |
|--------------------------------------|---------------------------------------------------------------------------|----------------------|
| 全模式，无参数                       | `pattern Even(n: Int) -> Bool = n % 2 == 0;`                              | `Even()`             |
| 全模式，带参数                       | `pattern InRange(lo: Int, hi: Int)(n: Int) -> Bool = lo <= n && n <= hi;` | `InRange(0, 100)()`  |
| 偏模式，无参数                       | `pattern Parse(s: &Text) -> Maybe<Int> = s.parse_int().ok();`             | `Parse()(n)`         |
| 偏模式，带参数                       | `pattern Match(re: Regex)(s: &Text) -> Maybe<Text> = re.find(s.clone());` | `Match(rx#"...")(g)` |
| 泛型偏模式                           | `pattern First<T>(xs: &List<T>) -> Maybe<T> = xs.first();`                | `First()(h)`         |

## 语法 {#grammar}

```ebnf
pattern_def     = visibility , 'pattern' , identifier , [ generics ] , [ pattern_type_params ]
                , '(' , pattern_params , ')' , '->' , type_expr , '=' , expression , ';' ;

active_pattern  = identifier , active_pattern_tail ;
active_pattern_tail
    = '(' , ')'                                             (* 全模式，无参数 *)
    | '(' , ')' , '(' , pattern_list_nonempty , ')'         (* 偏模式，无参数 *)
    | '(' , expression_list , ')' , '(' , [ pattern_list ] , ')' ;   (* 带参数 *)
```

## 另请参阅 {#see-also}

- **[模式](/zh/docs/language/patterns)** —— 完整的模式语法。
- **[解构](/zh/docs/language/destructuring)** —— 绑定中的模式形式。
- **[标签字面量](/zh/docs/language/tagged-literals)** —— `rx#"..."`，`RegexMatch` 的自然输入。
