---
sidebar_position: 2
title: "關鍵字"
description: "Verum 保留字、不可繫結字與上下文關鍵字的完整三層級參考。"
locale: "zh-tw"
canonicalId: "reference/keywords"
canonicalSha256: "d34372ffb1a2f2de"
slug: "/zh-tw/docs/reference/keywords"
---

# 關鍵字 {#keywords}

Verum 保持核心語法精簡，同時讓日常識別字保有充裕的命名空間。要理解哪些字詞可以用作變數名稱，可歸納為**三個層級**：

1. **核心保留關鍵字（3 個）** — `let`、`fn`、`is`。在任何地方皆為保留字。
2. **在繫結位置拒絕使用（額外 51 個；共 54 個不可繫結）** —
   無法在 `let <name> = ...`、函式參數或模式繫結中作為一般變數繫結的權杖（包含額外 `45` 個 `E071` 關鍵字，加上 `mut`、`ref`、`true`、`false`、`self`、`Self`）。
3. **上下文關鍵字** — 僅在特定語法位置具有特殊意義，在其他地方仍為有效識別字的字詞。

```verum
// 第一層級與第二層級 — 在繫結位置拒絕使用
// let fn = 1;           // error<E071>: 'fn' is a reserved keyword
// let view = 5;         // error<E071>: 'view' is a reserved keyword
// let async = 42;       // error<E071>: 'async' is a reserved keyword
// let checked = true;   // error<E071>: 'checked' is a reserved keyword
// let match = 0;        // error<E071>: 'match' is a reserved keyword

// 第三層級 — 可作為一般變數使用的上下文關鍵字
let protocol = 6;        // 正常
let result = protocol + 1;
let meta = "header";
let default = 42;
print(f"{protocol}, {result}, {meta}, {default}");
```

:::tip{title="完整權杖比對"}
關鍵字是以完整權杖（whole tokens）進行比對。任何以關鍵字開頭的較長識別字 — 例如 `fn_pointer`、`is_valid`、`view_id` 或 `match_count` — 在任何地方都是一般識別字。
:::

---

## 快速入門 {#quick-start}

查看 Verum 的三個核心保留關鍵字（`let`、`fn`、`is`），以及搭配和型別（sum-type）模式比對與上下文識別字（`status`、`ready`）的用法：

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

## 第一層級 — 核心保留關鍵字（3 個） {#tier-1-core-reserved-keywords-3}

這三個權杖構成 Verum 語法的結構骨幹，**絕不能**在任何位置作為識別字出現：

| 關鍵字 | 角色 |
|---|---|
| `let` | 變數與模式繫結（`let x = ...;`）。 |
| `fn` | 函式與產生器定義（`fn foo() { ... }`、`fn* gen() { ... }`）。 |
| `is` | 統一型別定義分隔符（`type T is ...;`）與模式測試運算子（`x is Some(v)`）。 |

```verum
let fn_pointer = compute;   // 有效 — 僅比對完整權杖
let is_ready = true;        // 有效
```

---

## 第二層級 — 在繫結位置拒絕使用（額外 51 個；共 54 個不可繫結） {#tier-2-refused-in-binding-position-51-additional-54-total-unbindable}

除了 `let`、`fn` 與 `is` 之外，現行的解析器（`crates/verum_fast_parser/src/pattern.rs`）會在變數繫結位置（`let <name> = ...`、函式參數與解構模式繫結）拒絕**額外 51 個權杖**，合計共 **54 個不可繫結識別字**。

### 額外 45 個 `E071` 關鍵字 {#45-additional-e071-keywords}

嘗試繫結下列 45 個字詞中的任何一個（或上述 3 個第一層級關鍵字 — **共計 48 個 `E071` 字詞**），皆會失敗並產生錯誤 `error<E071>: '<name>' is a reserved keyword and cannot be used as an identifier here`：

| 類別 | 關鍵字 |
|---|---|
| **控制流程（9）** | `if`, `else`, `match`, `return`, `for`, `while`, `loop`, `break`, `continue` |
| **繫結、轉型與模式（6）** | `as`, `in`, `move`, `checked`, `view`, `with` |
| **宣告與可見性（8）** | `type`, `where`, `mount`, `const`, `static`, `pub`, `public`, `private` |
| **非同步、錯誤與清理（7）** | `async`, `try`, `throw`, `throws`, `defer`, `errdefer`, `finally` |
| **安全性、FFI 與注入（4）** | `unsafe`, `ffi`, `extern`, `inject` |
| **型別、線性與遞迴（8）** | `affine`, `linear`, `tensor`, `inductive`, `coinductive`, `cofix`, `unknown`, `typeof` |
| **驗證與分期（3）** | `decreases`, `quote`, `lift` |

:::warning{title="會觸發 E071 的常見英文單字"}
命名變數或迴圈繫結時，請留意上表中的短英文名詞與形容詞：`view`、`checked`、`match`、`in`、`as`、`async`、`move`、`type`、`where`、`with`、`try`、`mount`、`lift`、`quote`、`linear`、`unknown`，以及所有控制流程關鍵字（`if`、`else`、`for`、`while`、`loop`、`break`、`continue`、`return`）在繫結位置皆會以 `E071` 失敗。請改用具描述性的名詞或後綴（例如 `view_slice`、`is_checked`、`entry`、`kind`）。
:::

### 6 個特殊繫結、字面值與接收者權杖 {#6-special-binding-literal-and-receiver-tokens}

另有六個詞法分析器權杖無法作為一般變數繫結，因為它們具有專用的模式、字面值或接收者語意：

| 權杖 | 無法繫結一般變數的原因 |
|---|---|
| `mut` | 可變繫結修飾詞（`let mut x = 1;`）；後方必須緊接識別字。 |
| `ref` | 傳參考繫結修飾詞（`let ref x = v;`）；後方必須緊接識別字。 |
| `true` | 布林字面值；會解析為字面值模式而非變數繫結。 |
| `false` | 布林字面值；會解析為字面值模式而非變數繫結。 |
| `self` | 方法接收者值與目前模組路徑區段；非 `let` 繫結模式。 |
| `Self` | `protocol` 與 `implement` 區塊內的實作型別；非 `let` 繫結模式。 |

```verum
// 以下 6 個在一般 `let` 繫結位置皆會失敗：
// let mut = 1;     // expects binding name after `mut`
// let ref = 1;     // expects binding name after `ref`
// let true = 1;    // refutable literal pattern (E429)
// let self = 1;    // unexpected `self` in pattern
// let Self = 1;    // unexpected `Self` in pattern
```

---

## 第三層級 — 上下文關鍵字 {#tier-3-contextual-keywords}

上下文關鍵字僅在預期它們出現的語法位置才具有關鍵字語意。它們分為兩組：模式解析器允許作為繫結名稱的專用詞法分析器權杖，以及對詞法分析器而言僅為一般 `Ident` 權杖的純解析器上下文識別字。

### 上下文詞法關鍵字（58 個權杖） {#contextual-lexer-keywords-58-tokens}

這 58 個權杖宣告於 `crates/verum_lexer/src/token.rs`，並由 `crates/verum_fast_parser/src/pattern.rs` 允許在繫結位置使用：

| 分組 | 關鍵字 |
|---|---|
| **可見性（2）** | `internal`, `protected` |
| **模組與宣告（12）** | `module`, `link`, `implement`, `protocol`, `extends`, `context`, `using`, `provide`, `layer`, `pattern`, `cog`, `super` |
| **修飾詞與分期（4）** | `pure`, `volatile`, `meta`, `stage` |
| **非同步、串流與推導式（9）** | `await`, `spawn`, `select`, `nursery`, `recover`, `yield`, `stream`, `set`, `gen` |
| **合約與驗證（4）** | `requires`, `ensures`, `invariant`, `result` |
| **證明 DSL 與量詞（18）** | `theorem`, `lemma`, `axiom`, `corollary`, `proof`, `calc`, `have`, `show`, `suffices`, `obtain`, `by`, `qed`, `induction`, `cases`, `contradiction`, `forall`, `exists`, `implies` |
| **內建證明策略（9）** | `auto`, `blast`, `simp`, `smt`, `ring`, `field`, `omega`, `trivial`, `assumption` |

:::note{title="陳述式與子句開頭字詞在運算式位置的注意事項"}
雖然上述 58 個權杖皆可通過 `pattern.rs` 的模式解析，但其中一部分宣告與子句開頭字詞 — `await`、`axiom`、`corollary`、`implement`、`lemma`、`module`、`provide`、`pure`、`theorem` 與 `using` — **不會**被解析為裸基本運算式（bare primary expressions），而 `spawn`、`yield`、`forall` 與 `exists` 在出現於運算式開頭時則會啟動各自的運算式形式。請避免將這 14 個字詞用作區域變數名稱；至於日常的上下文名稱如 `protocol`、`context`、`meta`、`result`、`layer`、`pattern`、`field`、`stage`、`link`、`set`、`gen`、`stream`、`select`、`nursery`、`recover`、`internal`、`protected`、`volatile`、`cases`、`proof`、`ring`、`auto` 與 `requires`，皆可同時作為繫結與運算式順暢使用。
:::

主要上下文權杖說明：

- **`cog`**：標準根模組關鍵字（`cog.math.Vector`、`public(cog)`）。詞法分析器亦接受 `crate` 作為相容性別名並產生相同的 `TokenKind::Cog` 權杖，但 `cog` 才是標準的 Verum 拼法。
- **`link`**：`mount_stmt` 中可接受的 `mount` 同義詞；新程式碼請優先使用 `mount`。
- **`layer`**：將 `provide` 陳述式群組為可組合的上下文層（`layer AppLayer { provide Db = db; }`、`layer Full = DbLayer + LogLayer;`）。
- **`volatile`**：用於記憶體映射 I/O（memory-mapped I/O）的指標型別修飾詞（`*volatile UInt32`、`*volatile mut UInt32`）。
- **`set`、`gen`、`stream`**：推導式（comprehension）與串流前綴（`set{x for x in xs}`、`gen{x for x in xs}`、`stream[0..100]`）；只要後方未緊接 `{` 或 `[`，即可作為一般識別字使用。
- **`select`、`nursery`、`calc`**：後方緊接 `{`（或選項與 `{`）時為運算式形式，否則為一般識別字（例如 `select(fd)`）。
- **`result`**：在 `ensures` 後置條件內指代回傳值，在其他地方仍為合法的區域變數名稱。

### 僅限解析器的上下文識別字 {#parser-only-contextual-identifiers}

對詞法分析器而言，這些字詞屬於**一般識別字**（`TokenKind::Ident`）。解析器僅在單一特定語法位置依拼字檢查它們，因此在其他任何地方皆可毫無限制地作為變數、參數與函式名稱：

| 字詞 | 作為關鍵字作用的語法位置 |
|---|---|
| `default` | `implement` 區塊內的可覆寫項目修飾詞（`default fn fmt(&self) -> Text`）。 |
| `codata` | 記錄風格的共歸納型別（coinductive type）定義（`type Str<A> is codata { head: A, tail: Str<A> };`）。 |
| `impl` | 靜態協定型別中 `implement` 的上下文別名（`fn f(x: impl Display)`）。 |
| `biased` | 依優先順序排列的 `select` 運算式（`select biased { ... }`）。 |
| `on_cancel` | 附加於 `nursery` 區塊的取消處理常式（`nursery { ... } on_cancel { ... }`）。 |
| `tactic` | 自訂證明策略宣告（`tactic my_tactic(...) { ... }`）。 |
| `from` | `obtain`、`corollary` 與定理合約中的前提或見證（witness）來源。 |
| `given` | `theorem` 與 `lemma` 宣告中的假設子句。 |
| `ghost` | `theorem` 與 `lemma` 宣告中僅用於證明且會被抹除的合約子句前綴。 |
| `some` | 存在型別（existential type）前綴（`some I: Iterator<Item = Int>`）。 |
| `dyn` | 動態協定物件型別前綴（`dyn Display`）。 |
| `universe` | 泛型中的宇宙層級（universe-level）參數（`fn retain_at<universe u>(value: Type(u)) -> Type(u)`）。 |
| `Type` | 型別宇宙（`Type`、`Type(0)`、`Type(u)`）與種類註記（`F: Type -> Type`）。 |
| `Prop` | 與證明無關之命題宇宙（`Prop : Type(1)`）。 |
| `Level` | 宇宙層級種類註記（`u: Level`）。 |
| `max` | 宇宙層級最大值（`Type(max(u, v))`）。 |

```verum
implement Display for Item {
    default fn fmt(&self, f: &mut Formatter) -> Result<(), FormatError> {
        f.write_str(&self.name)
    }
}

let default = 42;       // 在 `implement` 之外為一般識別字
let tactic = "greedy";  // 在策略宣告之外為一般識別字
let from = 0;           // 在證明子句之外為一般識別字
```

---

## 內建前導（prelude）變體權杖（4 個） {#built-in-prelude-variant-tokens-4}

另有四個大寫前導變體名稱在 `crates/verum_lexer/src/token.rs` 中被詞法分析為專用權杖，使 `Maybe<T>` 與 `Result<T, E>` 的模式與運算式能直接且無歧義地解析：

```
Some    None    Ok    Err
```

詞法分析器的 `TokenKind` 列舉合計定義了 **116** 個關鍵字與變體權杖：**3** 個核心保留關鍵字 + **51** 個額外不可繫結權杖 + **58** 個上下文詞法關鍵字 + **4** 個前導變體權杖。

---

## 非關鍵字的權杖 {#tokens-that-are-not-keywords}

來自其他語言的數個常見符號與字詞在 Verum 中**並非**關鍵字：

- **`!`**：運算子權杖（運算式中的邏輯非 NOT），以及型別位置中的 never／bottom 型別（`fn diverge() -> !`）。Verum 沒有 `!` 後綴巨集。
- **`null`**：並非關鍵字。在安全程式碼中請使用 `Maybe.None`，或針對原始指標使用 `core.intrinsics.memory.null_ptr<T>()` / `null_ptr_mut<T>()`。
- **`Pi`**：並非關鍵字。依賴函式撰寫為一般 `fn` 宣告（`fn replicate<T>(n: Int { self >= 0 }, x: T) -> [T; n]`）。
- **`imax`**：宇宙層級運算式不支援（請改用 `max(u, v)`）。
- **`struct`、`enum`、`trait`**：並非 Verum 關鍵字 — Verum 使用統一的 `type Name is ...;` 定義（`type Point is { ... };`、`type Option<T> is None | Some(T);`、`type Display is protocol { ... };`）。

---

## 語法參考 {#grammar-reference}

權威關鍵字產生式位於 [語法 (EBNF)](/zh-tw/docs/reference/grammar-ebnf) 規格中：

```ebnf
keyword = reserved_keyword | primary_keyword | control_flow
        | async_keywords | modifiers | ffi_keywords
        | module_keywords | additional_keywords | proof_keywords
        | lexer_only_reserved ;
```

## 另請參閱 {#see-also}

- **[語法 (EBNF)](/zh-tw/docs/reference/grammar-ebnf)** — 完整的詞法與句法產生式。
- **[語法概覽](/zh-tw/docs/language/syntax)** — Verum 語法導覽。
- **[運算子](/zh-tw/docs/reference/operators)** — 運算子優先順序與結合性。
- **[內建函式](/zh-tw/docs/reference/builtins)** — 編譯器提供且不帶 `!` 的函式。
