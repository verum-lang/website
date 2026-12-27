---
sidebar_position: 2
title: 語法
description: Verum 的完整詞法與語法表層結構。
locale: "zh-tw"
canonicalId: "language/syntax"
canonicalSha256: "4a486258e0f74b73"
slug: "/zh-tw/docs/language/syntax"
---

# 語法 {#syntax}

Verum 的具體語法由[語法參考](/zh-tw/docs/reference/grammar-ebnf)定義。本頁是適合讀者瀏覽的導覽，位階在 EBNF 語法之下、各特性參考頁面之上。

如果您來自 Rust、TypeScript、Go 或 C++，建議先閱讀**[心智模型與羅塞塔石碑](/zh-tw/docs/getting-started/mental-model)**，取得關鍵表層慣例的並排對照圖：

- **單一型別形式**：`type Name is ...;` 用於定義記錄型別、和型別、新型別（newtype）、別名、精化型別與協定。
- **全面使用點號**：`.` 用來分隔模組、型別、變體與關聯項目——Verum 從不使用 `::`。
- **編譯期一律用 `@`，絕不用 `!`**：屬性（`@derive(...)`）、元函式（`@cfg(...)`）與巨集（`@sql_query(...)`）皆使用 `@`；內建函式（`print(...)`、`assert(...)`、`panic(...)`）則是一般函式呼叫。
- **運算式導向區塊**：`if`、`match`、`loop` 與 `{ ... }` 皆會產生值；結尾的 `;` 會將區塊的值捨棄為 `()`。

```verum
mount core.io.print;

type Point is { x: Float, y: Float };

public fn norm_sq(p: &Point) -> Float
    ensures result >= 0.0
{
    p.x * p.x + p.y * p.y
}

fn main() {
    let origin = Point { x: 3.0, y: 4.0 };
    print(f"norm^2 = {norm_sq(&origin)}");
}
```

## 語法快速參考表 {#syntax-quick-reference}

| 語法結構 | Verum 語法 | 備註 |
|---|---|---|
| 記錄（struct） | `type Point is { x: Float, y: Float };` | 以分號結束 `type` 宣告 |
| 和型別（enum） | `type Result<T, E> is Ok(T) \| Err(E);` | 使用 `.` 限定（`Result.Ok(v)`） |
| 協定（trait） | `type Show is protocol { fn show(&self) -> Text; };` | 透過 `implement Show for T { ... }` 實作 |
| 新型別與精化型別 | `type Port is Int { 1 <= self && self <= 65535 };` | 靜態或透過 SMT 檢查 |
| 匯入 | `mount core.collections.{List, Map};` | 全面使用點號 —— 絕不使用 `::` |
| 格式化字串 | `f"x={x}, y={y:.2}"` | 沒有 `format!` 巨集 |
| 內建函式與巨集 | `print("hi")`, `assert(ok)`, `@derive(Clone)` | 編譯時期使用 `@`；絕不使用 `!` |
| 模式測試 | `val is Maybe.Some(x)` | 取代 `matches!` |

## 詞法結構 {#lexical-structure}

### 關鍵字 {#keywords}

Verum 將核心保留字彙保持精簡：在整份語法中，只有 **3 個核心關鍵字**是無條件保留的：

```
let   fn   is
```

此外，另有 **51 個關鍵字**在繫結位置（`let <name> = ...`、函式參數與模式繫結）會遭到拒絕——涵蓋控制流程字詞（`if`、`else`、`match`、`for`、`while`、`loop`、`return`、`break`、`continue`）、宣告與修飾字詞（`type`、`mount`、`async`、`mut`、`ref`、`const`、`static`、`unsafe`、`public`、`pub`、`private`、`where`、`move`、`with`、`checked`、`view`）以及布林字面值（`true`、`false`）。

其餘關鍵字皆為**上下文相關（contextual）**——僅在語法預期它們出現的位置作為關鍵字，在其他位置則是一般的識別碼。例如，`protocol` 在 `type Show is protocol { ... };` 中引入一個協定，而在 `let protocol = "https";` 中則是一個普通的變數名稱。

關鍵字分類（完整的 3 個核心保留關鍵字、51 個繫結位置拒絕的關鍵字及所有上下文相關關鍵字之規範明細，請參閱**[關鍵字](/zh-tw/docs/reference/keywords)**）：

| 類別               | 代表性成員                                                           |
|--------------------|----------------------------------------------------------------------|
| **核心保留**       | `let`, `fn`, `is`                                                    |
| **主要**           | `type`, `where`, `using`                                             |
| **控制流程**       | `if`, `else`, `match`, `for`, `while`, `loop`, `break`, `continue`, `return`, `in` |
| **非同步與錯誤**   | `async`, `await`, `spawn`, `defer`, `errdefer`, `yield`, `throw`, `throws`, `select`, `nursery`, `biased`, `try`, `recover`, `finally`, `on_cancel` |
| **修飾詞**         | `mut`, `const`, `unsafe`, `pure`, `static`, `meta`, `cofix`, `extern`, `move`, `ref`, `volatile`, `default` |
| **可見性**         | `public`, `pub`, `internal`, `protected`, `private`                  |
| **模組與上下文**   | `module`, `mount`, `link`, `implement`, `context`, `protocol`, `extends`, `self`, `super`, `cog`, `as`, `provide`, `inject`, `layer`, `ffi` |
| **契約**           | `requires`, `ensures`, `invariant`, `decreases`, `result`, `some`    |
| **證明**           | `theorem`, `lemma`, `axiom`, `corollary`, `proof`, `calc`, `have`, `show`, `suffices`, `obtain`, `by`, `qed`, `induction`, `cases`, `contradiction`, `forall`, `exists`, `implies`, `tactic` |
| **型別**           | `affine`, `linear`, `inductive`, `coinductive`, `stream`, `tensor`, `dyn`, `checked`, `view`, `with`, `unknown`, `typeof`, `Self`, `Type`, `Prop`, `Level`, `universe` |
| **數值字面**       | `true`, `false`                                                      |

Verum 沒有 `null` 關鍵字或字面值；缺席狀態以 `Maybe.None` 表示。完整列舉屬於規範性質，載於**[關鍵字](/zh-tw/docs/reference/keywords)**。

### 識別碼 {#identifiers}

```ebnf
ident_start    = letter | '_' ;
ident_continue = letter | digit | '_' ;
identifier     = ident_start , { ident_continue } ;
```

識別碼是由 Unicode 字母、數字與底線組成的序列，且必須以字母或底線開頭。慣例上，型別名稱與建構子採用 `UpperCamelCase`；函式與變數採用 `snake_case`；常數採用 `SCREAMING_SNAKE_CASE`。編譯器並不強制要求這些命名慣例。

### 數值字面值 {#numeric-literals}

整數與浮點數字面值可包含底線作為數字分隔符號，以及選用的型別後綴。

```verum
42             // Int（預設，64 位元有號整數）
42i32          // Int32
42u64          // UInt64
1_000_000      // 底線分隔符號
0xFF           // 十六進位
0o77           // 八進位
0b1010         // 二進位
0xDEAD_BEEF    // 含分隔符號的十六進位
0xFF_u8        // 含後綴的十六進位（底線將十六進位數字與後綴分隔）

3.14           // Float（預設，Float64）
3.14f32        // Float32
2.7e-3         // 科學記號
1.5e10f64      // 明確指定 Float64
```

十進位、二進位與八進位整數字面值接受直接後綴（`42u64`、`0b1010u8`）或以底線分隔的後綴（`42_u64`）。十六進位字面值則必須在後綴前加上底線（`0xFF_u8`），使十六進位數字 `a–f` 不致產生歧義。

整數後綴：

```
i8  i16  i32  i64  i128  isize
u8  u16  u32  u64  u128  usize
```

浮點數後綴：

```
f32  f64
```

### 字串字面值 {#string-literals}

共有四種形式：

```verum
"hello"                           // 一般字串，會處理跳脫序列
"""raw
multiline
no \n escapes"""                  // 原始多行字串

b"bytes only, ASCII"              // 位元組字串 — 產生 &[Byte]
f"interpolated {expr}"            // 格式化字面值 — 產生 Text
```

位元組字串字面值會產生不可變的 `&[Byte]` 值。其長度包含內嵌的零位元組。`\xNN` 跳脫序列編碼一個位元組。將繫結設為可變允許替換該參考，同時仍保留字面值的唯讀儲存區。

### `format(fmt, …args)` {#format-fmt-args}

`format("…", args…)` 是一個**編譯期去糖（compile-time desugar）**，會重寫為內插字串字面值，並與 `f"…"` 共用相同的降階管線。兩種形式皆產生 `Text` 值。

```verum
format("released_{}", id)          // ≡  f"released_{id}"
format("a={}, b={}", 1, 2)         // ≡  f"a={1}, b={2}"
format("spec {:?}", v)             // ≡  f"spec {v}"  （格式規格會被剝除）
format("escaped {{ and }}")        // ≡  f"escaped {{ and }}"
```

`format` 支援的預留位置（placeholder）形式：

| 形式         | 意義                                  |
|--------------|---------------------------------------|
| `{}`         | 匿名位置內插                          |
| `{:spec}`    | 帶格式規格的匿名內插（規格會被捨棄）  |
| `{{` / `}}`  | 跳脫後的字面 `{` / `}`                |

`format(...)` 去糖**不**支援位置索引預留位置（`{0}`）與具名預留位置（`{x}`）。進行具名內插請直接使用 `f"{x}"`。

引數數量規則：`{…}` 預留位置的數量必須等於 `fmt` 之後所提供引數的數量。若數量不相符，呼叫將保持原樣不變，而型別檢查會回報 `undefined function: format`。

### `f"…"` 中的格式規格 {#format-specifiers-in-f}

與上述會捨棄格式規格的 `format(...)` 去糖不同，**f-string 字面值會實際呈現**這些規格。以下形式會套用於內插值：

| 格式規格 | 效果 | 範例 → 輸出 |
|----------|------|-------------|
| `{:?}` | 除錯表示法 | `f"{Some(5):?}"` → `Some(5)` |
| `{:x}` / `{:X}` | 十六進位，小寫 / 大寫 | `f"{255:x}"` → `ff` |
| `{:b}` | 二進位 | `f"{5:b}"` → `101` |
| `{:o}` | 八進位 | `f"{8:o}"` → `10` |
| `{:N}` | 最小寬度 `N` | `f"[{42:6}]"` → `[    42]` |
| `{:0N}` | 補零寬度 | `f"{42:06}"` → `000042` |
| `{:<N}` / `{:>N}` | 靠左 / 靠右對齊 | `f"[{42:<6}]"` → `[42    ]` |
| `{:^N}` | 置中對齊 | `f"[{42:^6}]"` → `[  42  ]` |
| `{:.N}` | 浮點數精度（`N` 位小數） | `f"{3.14159:.2}"` → `3.14` |
| `{:+}` | 明確顯示正負號 | `f"{42:+}"` → `+42` |

數字預設靠右對齊；`<`、`>` 與 `^` 可覆寫對齊方式。精度與寬度可組合使用（`f"{3.14159:8.2}"` → `    3.14`）。

:::note{title="`{:e}` 會被接受但遭忽略"}
`f"{31415.9:e}"` 會印出 `31415.9`，而非 `3.14159e4`——該格式規格會被剖析後直接丟棄，而非遭到拒絕，因此要求科學記號的程式會收到普通的十進位輸出且無任何診斷訊息。`LowerExp` 與 `UpperExp` 協定已存在於 `core/text/format.vr`，但格式規格降階尚未分派至它們。
:::

原始多行字串（`"""..."""`）不會處理跳脫序列也不會進行內插。內嵌的 `"` 與 `""` 無需跳脫；三個以上連續的 `"` 會結束該字面值，而超出結尾 `"""` 的多餘引號則保留為字面結尾引號：

```verum
let r1 = """content with " inside""";        // content with " inside
let r2 = """"quoted value"""";               // "quoted value"（4 個結尾引號 -> 1 個字面 " + """）
let r3 = """""double-quoted""""";            // ""double-quoted""（5 個結尾引號 -> 2 個字面 "" + """）
```

若需要支援內插的多行字串，請使用 `f"""..."""`（支援 `{expr}` 內插與原始字面區段）或帶標籤的多行字面值，例如 `sql#"""..."""`（支援 `${expr}` 內插）。

### 標籤字面值 {#tagged-literals}

```verum
json#"{...}"           sql#"""SELECT..."""
rx#"[0-9]+"            url#"https://example.com"
d#"2026-04-17"         ip#"2001:db8::1"
```

標籤字面值攜帶領域標籤，賦予名義型別（`Json`、`SqlQuery`、`Regex`、`Uri`、`DateTime`、`IpAddr`、`ShellCommand` …）而非普通的 `Text`。在預設的 CLI 管線中，`json#` 與 `sh#` 會進行剖析期結構檢查，且 `sh#` 會直接降階為 `ShellCommand`；透過 `LiteralRegistry` 進行的完整編譯期內容剖析則執行於 `MacroExpansionPhase`（`verum_compiler::api::compile_with_config`）。完整登錄表與目前的驗證邊界請參閱**[標籤字面值](/zh-tw/docs/language/tagged-literals)**。

### 字元字面值 {#character-literals}

```verum
'a'          // 簡單 Unicode 純量
'\n'         // 跳脫字元
'\\'         // 反斜線
'\''         // 單引號
'\x7F'       // 十六進位位元組
'\u{1F600}'  // 以十六進位碼位表示的 Unicode 純量
```

單一位元組字元字面值使用 `b` 前綴（`b'a'`、`b'\n'`、`b'\x41'`），其型別為 `Byte`。

### 跳脫序列 {#escape-sequences}

| 跳脫序列      | 意義                  |
|---------------|-----------------------|
| `\n`          | 換行                  |
| `\r`          | 歸位                  |
| `\t`          | 定位字元（tab）       |
| `\0`          | 空位元組（null byte） |
| `\a`          | 響鈴                  |
| `\b`          | 退格                  |
| `\f`          | 換頁                  |
| `\v`          | 垂直定位              |
| `\\`          | 反斜線                |
| `\'`          | 單引號                |
| `\"`          | 雙引號                |
| `\xNN`        | 十六進位位元組        |
| `\u{NN..NN}`  | Unicode 碼位          |

跳脫序列會在 `"..."` 與 `f"..."` 中處理，但**不會**在 `"""..."""`、`f"""..."""` 或原始標籤字面值（`tag#"""..."""`）中處理。

### 布林字面值 {#boolean-literals}

```verum
true   false
```

### 上下文自適應字面值 {#context-adaptive-literals}

十六進位色彩字面值擁有專屬的獨立字面值語法：

```verum
#FF0000             // 十六進位色彩（RGB — 6 位十六進位數字）
#FF0000FF           // 十六進位色彩（RGBA — 8 位十六進位數字）
```

十六進位色彩字面值接受 6 位（RGB）或 8 位（RGBA）十六進位數字，且不帶型別後綴。其他前置符號形式皆屬於特定語法上下文，而非獨立字面值：`@name(...)` 用於呼叫編譯期元函式（未知名稱會引發 `E0410`），而 `$ident`／`${expr}` 則是僅在 `quote { ... }`／`meta` 主體內有效的階段拼接（staging splice；於其外部使用會引發 `M401`）。

### 註解 {#comments}

```verum
// 單行註解
/* 區塊註解 /* 支援巢狀區塊註解 */ */
/// 文件註解 — 附著於後方項目
//! 內部文件註解 — 附著於外圍項目
```

區塊註解（`/* ... */`）支援任意深度的**乾淨巢狀結構**，因此您可以直接註解掉內部已包含區塊註解的區域。

### 運算子 {#operators}

完整的優先序與協定多載表格請參閱**[運算子](/zh-tw/docs/reference/operators)**。高階類別如下：

| 家族                | 運算子                                           |
|---------------------|--------------------------------------------------|
| 算術                | `+` `-` `*` `/` `%` `**`                         |
| 比較                | `==` `!=` `<` `>` `<=` `>=`                      |
| 邏輯                | `&&` `\|\|` `!`                                  |
| 位元                | `&` `\|` `^` `<<` `>>` `~`                       |
| 指派                | `=` `+=` `-=` `*=` `/=` `%=` `&=` `\|=` `^=` `<<=` `>>=` |
| 範圍                | `..` `..=`                                       |
| 管線                | `\|>`                                            |
| 箭頭                | `->` `=>`                                        |
| 規格                | `implies` `<->`                                  |
| 選用                | `?.` `??` `?`                                    |
| 路徑 / 成員         | `.`                                              |

Verum 統一使用 `.` 處理模組路徑、關聯項目、變體建構子、欄位存取與方法呼叫——絕不使用 `::`。

具備類似關鍵字行為的特殊運算子：

- `is` — 模式與型別測試（`value is Some(x)`、`x is Int`、`value is not None`）。
- `as` — 型別轉換 / 轉型（`x as Int`、`x as &T`）。
- `in` — 成員資格測試（`k in keys`）以及迴圈 / 量詞疊代。
- `.await` — 等待 Future 完成（`fut.await`）。

## 頂層項目 {#top-level-items}

一個檔案（模組）是一系列項目的序列。一個**項目（item）**可以是下列任何一種：

```verum
mount core.io;                                           // 匯入（標準程式庫模組）
public type Color is Red | Green | Blue;                 // 型別定義
public const MAX: Int = 1024;                            // 常數
public static mut LOG_LEVEL: Int = 0;                    // 可變靜態變數
module net { /* nested module */ }                       // 子模組
fn main() { /* … */ }                                    // 函式
implement Display for Color { /* … */ }                  // 協定實作
context Database { /* … */ }                             // 上下文定義
layer AppLayer { provide Database = Pool.new(); }        // 上下文層
type Serializable is protocol { /* … */ };               // 協定（作為一種型別種類）
extern "C" { fn c_fn(x: Int) -> Int; }                   // 外部 FFI 區塊
ffi OpenSSL extends Crypto { /* … */ }                   // FFI 邊界
pattern Even(n: Int) -> Bool = n % 2 == 0;               // 主動模式
meta fn derive_eq<T>() -> TokenStream { /* … */ }        // 元函式
theorem add_comm(a: Int, b: Int) -> Bool
    ensures a + b == b + a
{ proof by auto }                                        // 定理
@framework(lurie_htt, "HTT 6.1.0.6")
axiom infinity_topos_presentable<E: InfinityTopos>(e: E) -> Bool
    ensures e.is_presentable();                          // 框架公理
@verify(formal) fn critical() { /* … */ }                // 具屬性的項目
```

### 可見性 {#visibility}

`public` 是規範的可見性修飾詞（亦接受 `pub` 作為等價簡寫）。當宣告到達模組存取檢查器時，檢查器會區分以下形式：

- `public` — 對任何模組皆可見。
- `public(cog)` — 在同一個 cog 內可見。
- `public(super)` — 僅對直接父模組可見。
- `public(in path)` — 在指定模組及其子樹內可見。
- *（無修飾詞）*或 `private` — 僅限於定義該項目的模組私有。
- `internal` 與 `protected` — 目前檢查器將其限制為僅在定義模組內可見。`internal` 並非 `public(cog)` 的別名；`protected` 亦不授予實作型別或子模組存取權。

原始碼匯入可能在套用上述規則前即拒絕受限的宣告，且部分專案載入路徑並未保留其限制條件。關於匯入與限定存取的限制，請參閱**[模組 → 可見性](/zh-tw/docs/language/modules#visibility)**。

### 項目上的屬性 {#attributes-on-items}

項目之前可加上一個或多個 `@` 屬性：

```verum
@derive(Clone, Eq)
@repr(C)
public type Point is { x: Float, y: Float };

@verify(formal)
fn transfer(from: &mut Account, to: &mut Account, amount: Money)
    requires amount > 0, from.balance >= amount
    ensures  to.balance - old(to.balance) == amount
{
    from.balance -= amount;
    to.balance   += amount;
}
```

請參閱**[屬性](/zh-tw/docs/language/attributes)**與**[屬性登錄表](/zh-tw/docs/reference/attribute-registry)**。

## 運算式導向 {#expression-oriented}

幾乎所有結構皆為運算式。`if`、`match`、`{}`、`loop` 與控制流程建構皆會產生值。

```verum
let status = if code < 300 {
    "ok"
} else if code < 500 {
    "client-error"
} else {
    "server-error"
};

let count = match classify(msg) {
    Priority.High   => 10,
    Priority.Normal => 1,
    Priority.Low    => 0,
};
```

區塊 `{ s1; s2; expr }` 會回傳 `expr`。結尾加上 `;` 會將 `expr` 轉換為值為 `()` 的陳述式。

```verum
fn two() -> Int { 1 + 1 }       // 回傳 2
fn unit() -> ()  { 1 + 1; }     // 回傳 ()
```

### 發散運算式 {#divergent-expressions}

永不回傳的運算式具有型別 `!`（never）。編譯器會將跟在它們之後的任何運算式視為不可達（unreachable）。

```verum
fn choose(x: Int) -> Int {
    if x < 0 { panic("negative") }     // panic : !
    else     { x }
}
```

`panic`、`unreachable`、`unimplemented`、`todo`、`return`、`break`、`continue` 與 `throw` 皆屬於發散運算式。

## 陳述式 {#statements}

```verum
let x = 42;                        // 繫結
let (a, b) = pair;                 // 解構繫結
let mut counter = 0;               // 可變繫結
let Some(user) = find(id) else {   // `let else` — 模式比對失敗時發散
    return not_found();
};
counter += 1;                      // 指派
(a, b) = (b, a);                   // 解構指派
defer cleanup();                   // 一律在離開作用域時執行
errdefer log_error();              // 僅在發生錯誤離開時執行
provide Clock = SystemClock.new(); // 提供上下文
foo();                             // 運算式陳述式
```

除了位於陳述式位置的類區塊運算式（`if`、`match`、`loop`、`{}`）會自動終止之外，陳述式皆以 `;` 結尾。

### 模式位置 {#pattern-positions}

模式會出現在：

- `match` 分支
- `let` 繫結
- 函式參數
- `if let` / `while let` 守衛
- `for` 迴圈繫結
- `let else`（可反駁模式）
- 解構指派目標

```verum
for User { id, name, email: _ } in users { ... }
if let Maybe.Some(x) = opt && x > 0 { ... }
while let Maybe.Some(line) = reader.next() { ... }
```

完整語法請參閱**[模式](/zh-tw/docs/language/patterns)**。

## 換行與分號 {#line-endings-and-semicolons}

分號用於分隔陳述式。區塊中的最後一個運算式即為其值，其後**不**加上 `;`。加上 `;` 會將其轉變為求值為 `()` 的陳述式。

```verum
fn two() -> Int { 1 + 1 }          // 回傳 2
fn unit() -> ()  { 1 + 1; }        // 回傳 ()
```

換行本身不具語法意義——Verum 程式對陳述式寫在單行或跨多行並不敏感。

## 路徑 {#paths}

**路徑（path）**是以點號分隔的識別碼序列，用來命名一個項目：

| 路徑 | 角色 |
|------|------|
| `core.io.print` | 標準程式庫函式 |
| `core.collections.Map` | 標準程式庫型別 |
| `core.math.frameworks.lurie_htt.infinity_topos_characterization` | 框架公理 |
| `self.field` | 目前執行個體或目前模組 |
| `super.function` | 父模組項目 |
| `cog.types.User` | 目前 cog 根項目 |

根路徑：

- `core` — 隨每次 Verum 安裝一同打包的標準程式庫根目錄（`core.io`、`core.collections`、`core.math`、`core.async`、`core.net`、`core.security` 等）。
- `cog` — 目前 cog（套件）的根目錄。
- `self` — 目前模組。
- `super` — 父模組。

## 泛型與型別引數 {#generics-and-type-arguments}

型別參數寫在項目名稱後的角括號內：

```verum
fn identity<T>(x: T) -> T { x }

type Pair<A, B> is (A, B);

implement<T: Ord> SortedList for List<T> { ... }
```

以明確型別進行呼叫時也使用相同的角括號——無論在型別位置或作為呼叫端型別引數皆然：

```verum
let xs: List<Int> = List.new();
let xs = List.new<Int>();
let n  = identity<Text>("hi");
```

Verum **沒有 Rust 風格的 turbofish**：在[語法參考](/zh-tw/docs/reference/grammar-ebnf)中，`::<T>` 並非合法的 Verum 語法。剖析器僅透過前瞻（lookahead）即可區分 `foo<T>(args)` 與 `foo < T`。

## `using` 上下文子句 {#using-context-clauses}

`using [...]` 子句宣告執行期相依性（上下文），規範位置為函式或函式型別的回傳型別之後：

```verum
fn fetch(url: &Url) -> Response using [Http];

fn send_to_all(msg: &Text) -> ()
    using [Database, Logger, Metrics]
{
    ...
}
```

單一上下文可省略中括號：

```verum
fn read(path: &Path) -> Text using FileSystem;
```

完整語法支援**負向（negative）**、**條件式（conditional）**、**轉換式（transformed）**與**別名（aliased）**上下文規格：

```verum
fn pure_calc() using [!IO, !Random, !State<_>]       // 負向 — 不可使用
fn maybe_track() using [Analytics if cfg.prod]       // 條件式
fn tx() using [Database.transactional()]             // 轉換式
fn dual() using [Database as primary,                // 別名
                 Database as replica]
```

:::note{title="上下文轉換語法與實際內建轉換器"}
轉換式上下文透過語法中的 `transformed_context = context_path, context_transform, { ... }` 與 `context_transform = '.', identifier, ['(', [transform_args], ')']` 進行剖析。轉換位置可接受任何識別碼；諸如 `transactional()` 與 `scoped()` 等名稱僅用於示範語法形狀，並非 `core/` 中隨附的內建轉換器。
:::

詳情請參閱**[上下文系統](/zh-tw/docs/language/context-system)**。

## Where 子句與契約 {#where-clauses-and-contracts}

```verum
fn sort<T>(xs: &mut List<T>) where T: Ord { ... }

fn process<T, U>(xs: &List<T>) -> List<U>
    where T: Clone + Debug,
          U: From<T>,
          type U.Item: Display
{ ... }

@verify(formal)
fn transfer(from: &mut Account, to: &mut Account, amount: Money)
    requires amount > 0, from.balance >= amount
    ensures  to.balance == old(to.balance) + amount
    ensures  from.balance == old(from.balance) - amount
{ ... }

fn abs(x: Int) -> Int where ensures result >= 0 {
    if x >= 0 { x } else { -x }
}
```

簽章約束與契約子句遵循四種明確形式：

- **`where T: Bound`** / **`where type U.Item: Bound`** — 泛型與關聯型別約束。
- **`where meta ...`** — 針對泛型 meta 參數的編譯期不變式。
- **獨立的 `requires` / `ensures` / `decreases`** — 函式與定理簽章上的契約子句。以逗號連接的運算式（`requires a > 0, b > 0` / `ensures result >= a, result >= b`）與分寫於多行的重複子句皆可剖析，並會將其述詞以邏輯合取（conjoin）結合。`decreases m, n` 宣告字典序（lexicographic）終止度量。
- **`where ensures ...`** — 精簡的事後條件簡寫（`where ensures result >= 0`，或以逗號連接的 `where ensures p1, ensures p2`），適用於單行簽章。事前條件一律使用獨立的 `requires`（`where requires` 無法通過剖析）。

任何契約子句皆可加上 `@ghost` 前綴，作為僅供證明使用、於執行期擦除的規格；此外亦接受 `contract#"..."` / `contract#"""..."""` 契約字面值。完整契約語意請參閱**[驗證 → 契約](/zh-tw/docs/verification/contracts)**。

## 註記與精化型別 {#annotations-and-refinements}

型別與函式可攜帶精化條件（必須成立的述詞）：

```verum
type Probability is Float { 0.0 <= self && self <= 1.0 };

fn safe_divide(a: Int, b: Int { self != 0 }) -> Int { a / b }
```

請參閱**[精化型別](/zh-tw/docs/language/refinement-types)**。

## 指派 {#assignments}

解構指派重用了模式語法。完整形式矩陣請參閱**[解構](/zh-tw/docs/language/destructuring)**。

```verum
(a, b) = (b, a);
[first, ..rest] = items;
Point { x, y, .. } = origin();
(x, y) += (dx, dy);
```

## 本頁省略的內容 {#what-this-page-omits}

許多特性都有各自的專門頁面。本頁涵蓋**結構性**表層——語法的形狀與終端符號規則。語意與詳細規範請見：

- 型別：**[型別](/zh-tw/docs/language/types)**
- 函式：**[函式](/zh-tw/docs/language/functions)**
- 模式：**[模式](/zh-tw/docs/language/patterns)**
- 記憶體：**[記憶體模型](/zh-tw/docs/language/memory-model)**與**[參考](/zh-tw/docs/language/references)**
- 非同步：**[非同步與並行](/zh-tw/docs/language/async-concurrency)**
- 上下文：**[上下文系統](/zh-tw/docs/language/context-system)**
- 證明：**[證明 DSL](/zh-tw/docs/language/proof-dsl)**

## 延伸閱讀 {#see-also}

- **[心智模型與羅塞塔石碑](/zh-tw/docs/getting-started/mental-model)** — 來自 Rust、TypeScript、Go 與 C++ 的快速語法對照圖。
- **[語法（EBNF）](/zh-tw/docs/reference/grammar-ebnf)** — 規範性語法定義。
- **[關鍵字](/zh-tw/docs/reference/keywords)** — 完整關鍵字清單。
- **[運算子](/zh-tw/docs/reference/operators)** — 優先序表。
- **[標籤字面值](/zh-tw/docs/language/tagged-literals)** — 標籤登錄表。
