---
sidebar_position: 33
title: 主動模式
description: "F# 風格的使用者自訂模式 — 全模式、部分模式與參數化模式。"
locale: "zh-tw"
canonicalId: "language/active-patterns"
canonicalSha256: "fbf608ccaf50d61f"
slug: "/zh-tw/docs/language/active-patterns"
---

# 主動模式 {#active-patterns}

**主動模式（active pattern）**是一種使用者自訂的匹配分支。它的外觀與使用感受都像建構子模式，但其匹配邏輯是一般的函式主體 — 這表示匹配器可以在決定是否匹配（以及如何匹配）之前，先對輸入進行計算、剖析或探測。

本頁說明：

- 如何**宣告**主動模式（`pattern …`）。
- 如何在 `match` 分支中**使用**主動模式。
- **全模式（total）**與**部分模式（partial）**之間的差異。
- 模式組合子（`&`、`|`）。

## 快速開始 {#quick-start}

立即執行一個全和型別分類器（total sum-type classifier），以在可執行的 Verum 中乾淨地建立自訂模式視圖模型：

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

## 第一個範例 {#a-first-example}

符合 F# 慣例的「偶數」模式：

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

宣告式 `pattern Even(n: Int) -> Bool = n % 2 == 0;` 的語意為：
*「`Even` 是一個接受 `Int` 的模式，並在 `n % 2 == 0` 時匹配。」*

在匹配分支中，`Even()` 不帶括號引數，因為 `n` 本身就是匹配主體。這對空括號表示這是一個**全模式** — 它總是會得出是／否的決定，而不會擷取子值。

## 宣告語法 {#declaration-grammar}

```ebnf
pattern_def         = visibility , 'pattern' , identifier , [ generics ]
                    , [ pattern_type_params ]
                    , '(' , pattern_params , ')'
                    , '->' , type_expr , '=' , expression , ';' ;

pattern_type_params = '(' , param_list , ')' ;   (* 模式的參數 *)
pattern_params      = [ param , { ',' , param } ] ;  (* 匹配主體 *)
```

模式的**結果型別**決定其種類：

| 結果型別 | 種類 | 意義 |
|--------------|---------|-----------------------------------------------|
| `Bool` | 全模式（Total） | 主體是否匹配？不擷取值。 |
| `Maybe<T>` | 部分模式（Partial） | 若主體匹配，則擷取一個 `T`。 |

## 全模式 {#total-patterns}

回傳 `Bool`。可用來將條件當作模式進行測試：

```verum
pattern Positive(n: Int) -> Bool = n > 0;
pattern Empty(t: &Text) -> Bool  = t.is_empty();

match number {
    Positive() => handle_positive(number),
    _ => handle_nonpositive(number),
}
```

搭配 `&` 模式 AND 運算子即可進行組合：

```verum
match number {
    Positive() & Even() => "positive even",
    Positive() & _      => "positive odd",
    _                   => "nonpositive",
}
```

`&` 在**兩個**模式都匹配時才算匹配。與 `|`（or 模式）不同，`&` 不會引入任何分支；它會將同一個主體依序通過兩個條件。

## 參數化模式 {#parameterised-patterns}

除了匹配主體之外，模式還可以接收**模式參數** — 也就是在匹配點提供的值。語法使用兩組括號：

```verum
//                      模式參數                 匹配主體
//                           ↓                     ↓
pattern InRange(lo: Int, hi: Int)(n: Int) -> Bool = lo <= n && n <= hi;

match temperature {
    InRange(60, 72)() => "comfortable",
    InRange(0, 32)() => "freezing",
    InRange(90, 130)() => "hot",
    _ => "extreme",
}
```

**第一組**括號是模式參數；**第二組**是匹配主體。參數化的全模式在匹配分支中總是使用雙重括號：`InRange(0, 100)()`。

:::caution{title="模式參數目前可剖析但尚未接通型別檢查"}

剖析器接受兩組括號的參數化語法（`pattern Name(p: T)(subject: U)`），但在建構 `PatternDecl` 時目前會捨棄第一組參數，且 `verum_types` 僅會登錄匹配主體參數。在參數繫結完成接通至檢查與降階流程之前，針對值參數化的謂詞，請使用無參數的全模式／部分模式，或在 `match` 中搭配 `if` 守衛條件。

:::

## 部分模式 {#partial-patterns}

回傳 `Maybe<T>` 的模式為**部分模式**：在匹配時，它會產生一個 `T`，讓匹配分支能夠進行繫結：

```verum
pattern ParseInt(s: &Text) -> Maybe<Int> = s.parse_int().ok();

match input {
    ParseInt()(n) => print(f"parsed {n}"),
    _ => print("not a number"),
}
```

第二組括號 `(n)` 包含一個**繫結模式** — 這是一般的模式，用來繫結部分模式所擷取出的值。

參數化的部分模式運作方式相同：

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

或者不帶參數的精簡形式：

```verum
pattern HeadTail<T>(xs: &List<T>) -> Maybe<(T, List<T>)> =
    if xs.is_empty() { Maybe.None }
    else { Maybe.Some((xs[0], xs.slice(1, xs.len()))) };

match items {
    HeadTail()((h, t)) => process(h, t),
    _ => handle_empty(),
}
```

## 在巢狀位置使用模式 {#using-patterns-in-nested-positions}

主動模式可以出現在**任何允許模式出現的位置** — 不只限於 `match` 的頂層：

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

它們可與解構（destructuring）、`let else`、if-let 鏈結以及串流模式（stream patterns）組合使用。

## 與守衛條件的互動 {#interaction-with-guards}

主動模式能取代匹配分支中大多數 `if` 守衛條件（guard）的用途。兩種形式可互換，但傳達的意圖不同：

```verum
// 守衛形式：條件是臨時的、僅限於此分支。
match n {
    x if x > 0 && x % 2 == 0 => "positive even",
    _ => "other",
}

// 主動模式形式：條件具名、可重用且可組合。
match n {
    Positive() & Even() => "positive even",
    _ => "other",
}
```

當條件可重用或出現在多處時，優先使用主動模式；僅單次檢查時，則使用守衛條件。

## 可見性 {#visibility}

`public pattern` 與其他任何頂層項目一樣會被匯出；私有模式則僅限於模組內部。主動模式永遠是頂層宣告——`implement` 區塊僅允許函式、相關型別、常數與證明子句，不允許 `pattern` 項目——因此作用於泛型型別的模式必須自行宣告其型別參數：

```verum
public pattern Sorted<T: Ord>(xs: &List<T>) -> Bool =
    forall i in 0..xs.len() - 1. xs[i] <= xs[i + 1];

match numbers {
    Sorted() => "already sorted",
    _ => "needs sort",
}
```

## 泛型模式 {#generic-patterns}

模式可以對其匹配主體的型別進行泛型化：

```verum
pattern NonEmpty<T>(xs: &List<T>) -> Bool = !xs.is_empty();
pattern First<T>(xs: &List<T>) -> Maybe<T> = xs.first();

match list {
    First()(hd) => process(hd),
    _ => handle_empty(),
}
```

型別參數使用一般的泛型語法（角括號）宣告。

## 窮盡性 {#exhaustiveness}

主動模式對窮盡性檢查器而言是**不透明的** — 編譯器一般無法證明一組主動模式是否涵蓋了所有情況。當僅使用主動模式作為選項時，你**必須**包含一個萬用分支 `_ =>`：

```verum
match n {
    Even() => "even",
    Odd()  => "odd",
    _ => unreachable(),      // 即使 Even 與 Odd 在邏輯上已涵蓋 Int，仍須加上此分支
}
```

如果在 `@verify(formal)` 函式下求解器能證明各分支已完備，`unreachable()` 的主體會被最佳化移除 — 請參閱 [證明 DSL](/zh-tw/docs/language/proof-dsl)。

## 宣告速查表 {#declaration-cheatsheet}

| 形式 | 宣告方式 | 匹配點用法 |
|--------------------------------------|---------------------------------------------------------------------------|----------------------|
| 全模式，無參數 | `pattern Even(n: Int) -> Bool = n % 2 == 0;` | `Even()` |
| 全模式，帶參數 | `pattern InRange(lo: Int, hi: Int)(n: Int) -> Bool = lo <= n && n <= hi;` | `InRange(0, 100)()` |
| 部分模式，無參數 | `pattern Parse(s: &Text) -> Maybe<Int> = s.parse_int().ok();` | `Parse()(n)` |
| 部分模式，帶參數 | `pattern Match(re: Regex)(s: &Text) -> Maybe<Text> = re.find(s.clone());` | `Match(rx#"...")(g)` |
| 泛型部分模式 | `pattern First<T>(xs: &List<T>) -> Maybe<T> = xs.first();` | `First()(h)` |

## 語法 {#grammar}

```ebnf
pattern_def     = visibility , 'pattern' , identifier , [ generics ] , [ pattern_type_params ]
                , '(' , pattern_params , ')' , '->' , type_expr , '=' , expression , ';' ;

active_pattern  = identifier , active_pattern_tail ;
active_pattern_tail
    = '(' , ')'                                             (* 全模式，無參數 *)
    | '(' , ')' , '(' , pattern_list_nonempty , ')'         (* 部分模式，無參數 *)
    | '(' , expression_list , ')' , '(' , [ pattern_list ] , ')' ;   (* 帶參數 *)
```

## 延伸閱讀 {#see-also}

- **[模式](/zh-tw/docs/language/patterns)** — 完整的模式語法。
- **[解構](/zh-tw/docs/language/destructuring)** — 繫結中的模式形式。
- **[標籤字面值](/zh-tw/docs/language/tagged-literals)** — `rx#"..."`，`RegexMatch` 最自然的輸入。
