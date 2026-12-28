---
sidebar_position: 3
title: 運算子
description: 完整運算子一覽表 — 優先順序、結合性與多載協定。
locale: "zh-tw"
canonicalId: "reference/operators"
canonicalSha256: "aee6969a32f2a1a2"
slug: "/zh-tw/docs/reference/operators"
---

# 運算子 {#operators}

依分類列出 Verum 中的所有運算子，包含其優先順序、結合性，以及用來改變其行為的可多載協定。

## 快速開始 {#quick-start}

在一個可執行的範例中演練算術優先順序、位元遮罩、空值合併（`??`）與閉區間範圍（`..=`）：

```verum
fn main() {
    // Arithmetic, bitwise, range, pipe, and null-coalescing operators
    let sum = (3 + 4) * 6;
    assert_eq(sum, 42);
    assert_eq((0x0F & 0x33) | 0x40, 0x43);

    let fallback = Maybe.None ?? 99;
    let present = Maybe.Some(7) ?? 99;
    assert_eq(fallback, 99);
    assert_eq(present, 7);

    let mut total = 0;
    for i in 1..=5 {
        total += i;
    }
    assert_eq(total, 15);
    print(f"operators ok: sum={sum}, total={total}");
}
```

## 優先順序表 {#precedence-table}

從**最緊密**（最先求值）排列至**最寬鬆**。

| 優先順序 | 運算子                                                        | 結合性 | 多載協定                  |
|-----:|------------------------------------------------------------------|--------|---------------------------|
| 1    | `.field`, `.method()`, `?.`, `[idx]`, `()`, `?`, `.await`        | 左結合 | `Index`, `IndexMut`       |
| 2    | `-x`, `!x`, `~x`, `&x`, `&mut x`, `&checked x`, `&checked mut x`, `&unsafe x`, `&unsafe mut x`, `*x` | 前置 | `Neg`, `Not`, `Deref` |
| 3    | `as`（轉型）                                                     | 左結合 | —（編譯器檢查的轉型）     |
| 4    | `**`（指數）                                                     | 右結合 | —（內建數值運算）         |
| 5    | `*`, `/`, `%`                                                    | 左結合 | `Mul`, `Div`, `Rem`       |
| 6    | `+`, `-`                                                         | 左結合 | `Add`, `Sub`              |
| 7    | `<<`, `>>`                                                       | 左結合 | `Shl`, `Shr`              |
| 8    | `&`（位元 AND）                                                  | 左結合 | `BitAnd`                  |
| 9    | `^`（位元 XOR）                                                  | 左結合 | `BitXor`                  |
| 10   | `\|`（位元 OR）                                                  | 左結合 | `BitOr`                   |
| 11   | `==`, `!=`, `<`, `<=`, `>`, `>=`, `in`, `is` / `is not`          | 左結合 | `Eq` / `PartialEq`, `Ord` / `PartialOrd` |
| 12   | `&&`（邏輯 AND）                                                 | 左結合 | 短路求值                  |
| 13   | `\|\|`（邏輯 OR）                                                | 左結合 | 短路求值                  |
| 14   | `..`, `..=`（範圍）                                              | 左結合 | —                         |
| 15   | `??`（空值合併）, `->` / `implies`, `=>`, `<->`（蘊含／雙條件）  | 右結合 | —                         |
| 16   | `=`, `+=`, `-=`, `*=`, `/=`, `%=`, `&=`, `\|=`, `^=`, `<<=`, `>>=` | 右結合 | `AddAssign`, `SubAssign`, … |
| 17   | `\|>`（管線）                                                    | 左結合 | —                         |

**數字越小表示繫結越緊密。**`a + b * c` 會解析為
`a + (b * c)`，因為 `*`（5）比 `+`（6）繫結更緊密。

**範圍比 `??` 與蘊含繫結更緊密，而 `??` 與蘊含運算子共用第 15 級**：`..` / `..=` 在第 14 級為左結合，而 `??`、`->` / `implies`、`=>` 與 `<->` 皆共用右結合的第 15 級（`a ?? b implies c` 會分組為 `a ?? (b implies c)`，`a ?? b ?? c` 會分組為 `a ?? (b ?? c)`，而 `P implies Q implies R` 會分組為 `P implies (Q implies R)`）。關鍵字 `iff` 僅在 `calc { ... }` 證明鏈中作為步驟關係使用，而非一般運算式運算子。

**三個位元運算子屬於三個不同層級，而非同一層級** — 與 C 語言相同，`&`
比 `^` 緊密，`^` 比 `|` 緊密。因此 `a | b & c` 等同於
`a | (b & c)`，而 `diff | a ^ b` 會將 `a ^ b` 累積進 `diff`，而非對
`diff | a` 進行互斥或運算。

**比較運算屬於單一左結合層級**，因此 `a == b < c` 會分組為
`(a == b) < c`。連鎖比較雖可通過語法解析，但接著會被型別檢查器拒絕（將
`Bool` 與數字比較）；請改寫為 `a < b && b < c`。`is` 與 `in` 也位於此層級。

**指派運算會涵蓋整個右側運算式**：`x = a ?? b` 等同於
`x = (a ?? b)`。只有管線 `|>`（第 17 級）比指派更寬鬆，因此 `x = a |> f`
會分組為 `(x = a) |> f` — 若你的本意是將管線運算後的值指派給變數，請加上括號：`x = (a |> f)`。

**前置運算子比 `as` 繫結更緊密**：`-a as Int` 等同於
`(-a) as Int`，而 `-2 ** 2` 等同於 `(-2) ** 2`。

## 可多載運算子 {#overloadable-operators}

為你的型別實作下表列出的協定，即可讓對應的運算子套用於該型別。

| 運算子         | 協定                     | 方法簽章                                              |
|----------------|--------------------------|-------------------------------------------------------|
| `a + b`        | `Add<Rhs = Self>`        | `fn add(self, rhs: Rhs) -> Self.Output`               |
| `a - b`        | `Sub`                    | `fn sub(self, rhs: Rhs) -> Self.Output`               |
| `a * b`        | `Mul`                    | `fn mul(self, rhs: Rhs) -> Self.Output`               |
| `a / b`        | `Div`                    | `fn div(self, rhs: Rhs) -> Self.Output`               |
| `a % b`        | `Rem`                    | `fn rem(self, rhs: Rhs) -> Self.Output`               |
| `-a`           | `Neg`                    | `fn neg(self) -> Self.Output`                         |
| `!a`, `~a`     | `Not`                    | `fn not(self) -> Self.Output`                         |
| `a & b`        | `BitAnd`                 | `fn bitand(self, rhs: Rhs) -> Self.Output`            |
| `a \| b`       | `BitOr`                  | `fn bitor(self, rhs: Rhs) -> Self.Output`             |
| `a ^ b`        | `BitXor`                 | `fn bitxor(self, rhs: Rhs) -> Self.Output`            |
| `a << b`       | `Shl`                    | `fn shl(self, rhs: Rhs) -> Self.Output`               |
| `a >> b`       | `Shr`                    | `fn shr(self, rhs: Rhs) -> Self.Output`               |
| `a += b`       | `AddAssign`              | `fn add_assign(&mut self, rhs: Rhs)`                  |
| `a -= b`       | `SubAssign`              | `fn sub_assign(&mut self, rhs: Rhs)`                  |
| （`*=`, `/=`, `%=`, `&=`, `\|=`, `^=`, `<<=`, `>>=` 亦同） |  |  |
| `a == b`       | `Eq`, `PartialEq`        | `fn eq(&self, other: &Self) -> Bool`                  |
| `a < b`        | `Ord`, `PartialOrd`      | `fn cmp(&self, other: &Self) -> Ordering` / `fn partial_cmp(&self, other: &Self) -> Maybe<Ordering>` |
| `a[i]`         | `Index<Idx>`             | `fn index(&self, i: Idx) -> &Self.Output`             |
| `a[i] = v`     | `IndexMut<Idx>`          | `fn index_mut(&mut self, i: Idx) -> &mut Self.Output` |
| `*a`           | `Deref<Target = T>`      | `fn deref(&self) -> &Self.Target`                     |

對於 `T: Neg<Output = Int>`，即使 `value` 是型別為 `T` 的記錄，`-value` 仍會回傳 `Int`。繼承而來的 `Neg` 約束會提供相同的結果型別。`T` 上的另一個獨立協定可以宣告其自身的 `Output`。

匯入的名義二元運算子（`==`, `!=`, `<`, `<=`, `>`, `>=`, `-` 與
`Ord.cmp` — 包含裸露及套用引數的和型別建構子，例如
`Device.CPU == Device.CPU`、`GPUBackend.Metal` 以及泛型變體包裝器）在
Tier 0 與 Tier 1 AOT 中皆會透過運算元的標準宣告名義擁有者進行解析。另一個模組中同名的型別無法劫持兄弟模組的運算子實作。

## 可呼叫約束 {#closure-protocols}

Verum **不會**定義 Rust 風格的 `Fn` / `FnMut` / `FnOnce` 協定。
取而代之，高階函式會直接使用函式型別語法來約束可呼叫物件：

```verum
fn apply<A, B>(f: fn(A) -> B, x: A) -> B {
    f(x)
}

fn run_with_log<T>(f: fn() -> T using [Logger]) -> T using [Logger] {
    f()
}
```

函式型別亦可與 `async fn(...) -> ...`、`using [...]` 上下文子句，以及二階多型繫結子（`fn<R>(...) -> ...`）組合使用。

## 不可多載運算子 {#non-overloadable-operators}

這些運算子具有固定語意：

| 運算子    | 含義                                                    |
|-----------|---------------------------------------------------------|
| `&&`      | 邏輯 AND，短路求值（若左側為 false 則略過右側）。       |
| `\|\|`    | 邏輯 OR，短路求值。                                     |
| `**`      | 指數運算（內建數值運算；右結合）。                      |
| `=`       | 指派。                                                  |
| `..`      | 半開區間（不含上限）。                                  |
| `..=`     | 閉區間（含上限）。                                      |
| `?`       | 傳播 `Result.Err` / `Maybe.None`。                      |
| `.await`  | Future 暫停點。                                         |
| `is`      | 模式測試（`value is Pattern`, `x is Type`）。           |
| `as`      | 型別轉型（`x as Int`, `&x as *mut T`）。                |
| `\|>`     | 管線 — `a \|> f(args)` 脫糖為 `f(a, args)`。            |
| `??`      | 空值合併 — `a ?? b` = `a.unwrap_or(b)`。                |
| `.`       | 欄位 / 方法存取。                                       |
| `?.`      | 選擇性串接 — `a?.b` = `a.and_then(\|x\| x.b)`。         |
| `..`      | 其餘元素 / 記錄更新（用於模式與記錄運算式）。           |
| `@`       | 模式別名繫結；`x @ Pattern` 會繫結 `x` *並*測試模式。   |
| `->`      | 函式型別 / 回傳型別箭號。                               |
| `=>`      | 比對分支箭號 / 閉包 / lambda。                          |

## 範圍運算子 {#range-operators}

兩個有界範圍運算子都會建構一個 `core.base.iterator.Range<T>`。該值會記錄疊代時是否包含上限。接受 `Range<Int>` 的函式可以接收任一種寫法。

| 運算式     | 產出的值       |
|------------|----------------|
| `1..4`     | 1, 2, 3        |
| `1..=4`    | 1, 2, 3, 4     |
| `2..2`     | 空             |

在切片索引中，你可以省略任一端界限。例如 `&bytes[1..]` 會借用從偏移量 1 開始的後綴，而 `&bytes[0..=1]` 會借用前兩個位元組。疊代範圍需要其元素型別實作疊代器。

## 一元參考運算子 {#unary-reference-operators}

```verum
&x              // Tier 0 受管參考（CBGR < 15 ns 設計目標）
&checked x      // Tier 1 編譯器證明安全（0 ns）
&unsafe x       // Tier 2 程式設計師證明安全（0 ns），需要 `unsafe` 區塊
&mut x          // 可變參考
&checked mut x
&unsafe mut x
*x              // 解參考 — 對 &T / &checked T 安全；對 &unsafe T 與原始指標則不安全
```

參見 [語言 / 參考](/zh-tw/docs/language/references)。

## 複合指派 {#compound-assignment}

`a += b` 是 `a = a + b` 的語法糖，但若實作了 `AddAssign` 協定，編譯器會直接呼叫該協定以避免暫時複本：

```verum
let mut total = 10;
total += 4;                     // 脫糖為 total.add_assign(4)

let mut label = "hello";
label += " world";              // Text 實作了 AddAssign<Text>
```

每個二元算術/位元運算子都有對應的 `*Assign` 協定。

## `is` 運算子 {#the-is-operator}

```verum
if value is Maybe.Some(x)    { ... }                 // 模式測試，繫結 x
while result is Pending()    { poll(); }             // 迴圈條件
if x is not None             { use(x); }             // 否定測試
```

`is` 與 `==`/`<`/`>` 具有相同的優先順序（第 11 級）。它是一種模式**測試**；在可存取的情況下，該模式引入的繫結作用範圍會延伸至測試運算式之外。

:::note{title="is 不接受守衛條件，且型別測試屬於模式"}

**模式後方加上守衛條件屬於語法錯誤。** 沒有 `is P if cond` 這種寫法；
帶有守衛條件的模式測試必須寫成帶有守衛分支的 `match`。

    if v is Some2(n) if n > 0 { ... }
    error<E018>: Parse error: unexpected keyword `if`, expected `{`

**型別測試是「模式（PATTERN）」，而非運算式。** `let flag = value is Int;`
會被拒絕 — 「Pattern 'Int' is not a defined constant」 — 因為文法將
`x is Type` 歸類於模式之下。在模式位置即可正常運作：

    let v: Int = 7;
    match v { x is Int => "Int", _ => "other" }     // "Int"

型別測試會將該值的執行期型別與所宣告的型別進行比較。
它不會將型別名稱字串索引與變體標籤進行比較。

參見 [語言 / 模式](/zh-tw/docs/language/patterns) 與
[語言 / 主動模式](/zh-tw/docs/language/active-patterns)。

:::

## `as` 運算子 {#the-as-operator}

`as` 會在相容的基本型別、數值、字元、布林、指標、參考以及協動物件型別之間執行**由編譯器檢查的轉換**：

```verum
let n: Int = 3.7 as Int;        // 向零截斷為 3（伴隨截斷警告）
let code: Int = 'A' as Int;     // Unicode 純量值（65）
let p: &unsafe Byte = slice.as_ptr();
let b: Byte = n as Byte;
```

`as` **不會**分派至 `From` / `Into` 協定，也無法解析 `Text`（寫成 `"42" as Int` 會造成型別錯誤）。若要解析文字，請使用 `Text.parse_int()` 或 `FromStr.from_str`（例如 `"42".parse_int()` 或 `Int.from_str(&"42")`）。若要進行使用者定義型別的轉換，請呼叫 `From.from(...)`、`.into()`、`TryFrom.try_from(...)` 或 `.try_into()`。

## 管線 `|>` 與方法管線 `|> .method()` {#pipe-and-method-pipe-method}

```verum
let sum =
    list
    |> .filter(|x| x > 0)
    |> .map(|x| x * 2)
    |> .sum();

// 等價於：
let sum = list.filter(|x| x > 0).map(|x| x * 2).sum();
```

對於一般函式：

```verum
value |> transform(extra_arg)
// 脫糖為：
transform(value, extra_arg)
```

方法管線形式（`|> .method(args)`）是文法層級的語法糖，用於可串接的管線流程；參見
[語言 / 語法](/zh-tw/docs/language/syntax)。

## 選擇性串接 `?.` {#optional-chaining}

*等價於：*

| | |
|---|---|
| `user?.address?.city?.name` | 若任一步驟為 None 則回傳 `Maybe.None` |
| `user.and_then(\|u\| u.address)` |  |
| `.and_then(\|a\| a.city)` |  |
| `.and_then(\|c\| c.name)` |  |

每個 `?.method()` 會在遇到 `Maybe.None` 時短路；結果型別為
`Maybe<Final>`。

## 空值合併 `??` {#null-coalesce}

```verum
let name = preferred ?? default ?? "anonymous";
// preferred 與 default 型別皆為 Maybe<Text>；"anonymous" 為最終後備值
```

若 `a.is_some()` 為真，`a ?? b` 回傳 `a.unwrap()`，否則回傳 `b`。採用右結合串接（`a ?? b ?? c` 會分組為 `a ?? (b ?? c)`）。

## 錯誤傳播 `?` {#error-propagation}

```verum
fn load() -> Result<Config, Error> {
    let text = read_file(path)?;                     // 傳播 IoError → Error
    let cfg  = parse(&text)?;                        // 傳播 ParseError → Error
    Result.Ok(cfg)
}
```

`?` 為後置運算子。遇到 `Result.Ok(v)` 時求值為 `v`；遇到
`Result.Err(e)` 時則透過 `From` 轉換內部錯誤型別並提早回傳 `Result.Err(From.from(e))`。

同樣適用於 `Maybe`：

```verum
fn first(xs: &List<Int>) -> Maybe<Int> {
    let head = xs.first()?;                          // 傳播 None
    Maybe.Some(*head * 2)
}
```

## 優先順序範例 {#precedence-examples}

```verum
a + b * c == b * c + a          // 解析為：((a + (b * c)) == ((b * c) + a))
let v = x ?? y |> .foo();       // 解析為：let v = (x ?? y) |> .foo();
a && b || c                     // 解析為：((a && b) || c)
match x is Some(v) && v > 0 { ... }   // 解析為：match (x is Some(v) && v > 0)
-x.y                             // 解析為：-(x.y)
```

對於看似模稜兩可的程式碼，請加上括號。

## 延伸閱讀 {#see-also}

- **[語法](/zh-tw/docs/language/syntax)** — 運算子如何融入文法之中。
- **[協定](/zh-tw/docs/language/protocols)** — `Add`、`Ord`、`Display` 等。
- **[模式](/zh-tw/docs/language/patterns)** — `is` 模式測試。
- **[錯誤處理](/zh-tw/docs/language/error-handling)** — `?` 的實際脈絡應用。
- **[參考](/zh-tw/docs/language/references)** — `&T` / `&checked T` / `&unsafe T`。
