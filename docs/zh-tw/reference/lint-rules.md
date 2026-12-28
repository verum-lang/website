---
sidebar_position: 12
title: "Lint 規則"
description: "Verum 文件：Lint 規則。"
locale: "zh-tw"
canonicalId: "reference/lint-rules"
canonicalSha256: "2c3c10c6d8c3156f"
slug: "/zh-tw/docs/reference/lint-rules"
---

# Lint 規則目錄 {#lint-rules-catalogue}

此處分組的 Lint 規則分為四個類別——**安全性（safety）**、**驗證（verification）**、**效能（performance）**與**風格（style）**——當你選擇預設集（preset）時，各自具有明確的語意：

- `strict` 預設集會將每條**安全性**與**驗證**警告提升為*錯誤*（error）。需要嚴格「零漏網之魚」把關的 CI 閘門會使用此設定。
- `relaxed` 預設集會將警告降級為*資訊*（info），並將資訊降級為*提示*（hint）。這是適合 IDE 的建議模式，絕不會中斷建置。
- `recommended` 預設集（預設值）會將每條規則維持在其內建的嚴重程度。這是折衷方案。

每條規則都有一個穩定的 kebab-case 名稱。你傳入 `[lint.severity]`、`@allow / @deny / @warn` 屬性以及 `--severity` 篩選條件的，正是這個名稱——Linter 絕不會要求你對同一件事使用兩種不同的拼寫方式。

若要直接從二進位執行檔檢查或列印規則，而不離開終端機：

```bash
verum lint --list-rules                # 依字母順序列出規則與類別
verum lint --explain unused-import     # 顯示單一規則的完整文件與範例
```

關於設定方式，請參閱 **[參考 → Lint 設定](/zh-tw/docs/reference/lint-configuration)**。
關於 CLI 用法，請參閱 **[參考 → CLI 命令 → `verum lint`](/zh-tw/docs/reference/cli-commands#verum-lint)**。

:::tip{title="規則文件範本"}
下方每個規則條目都遵循相同的結構：

- `` ### `<rule-name>` — *<level>* [— <category>] `` 標題。
- 一行摘要，說明該規則捕捉的錯誤型態。
- **觸發範例（fires-on）**——會觸發該規則的最小程式碼片段。
- **靜音範例（silent-on）**——展示修正後的寫法。
- 設定選項（當該規則具有設定項目時），位於 `[lint.<section>]` 之下。
- 相關規則的交叉參考。

當你編寫自訂規則時，請遵循相同的範本——產生的文件頁面就會與目錄的其餘部分維持一致的閱讀體驗。
:::

## 驗證 {#verification}

Verum 獨有功能。這些規則涵蓋精化型別、形式驗證與證明正確性的缺口——這是其他 Linter 無法表達的，因為其他語言並不具備這一層機制。

### `unchecked-refinement` — *warn* {#unchecked-refinement-warn}

具有精化型別參數或回傳值的函式缺少 `@verify` 標註。精化型別描述了一項義務；從未證明它的函式，等於是在要求執行時期替它完成這項檢查。

```verum
// 觸發
public fn divide(a: Int, b: Int{ it != 0 }) -> Int {
    a / b
}

// 消除 lint 警告——此義務現在已受形式化檢查。
@verify(formal)
public fn divide(a: Int, b: Int{ it != 0 }) -> Int {
    a / b
}
```

### `redundant-refinement` — *hint* — AST 驅動 {#redundant-refinement-hint-ast-driven}

總是求值為 `true` 的精化述詞相較於未精化的基底型別沒有任何額外資訊——移除 `{ … }` 即可簡化。

```verum
// 觸發（述詞恆為 true）
type Always is Int{ true };

// 已消除——邊界條件具有實質意義
type Pos is Int{ it > 0 };
```

### `empty-refinement-bound` — *error* — AST 驅動 {#empty-refinement-bound-error-ast-driven}

**沒有任何成員（inhabitants）**的精化邊界——該型別永遠不可能擁有任何值。這幾乎總是複製貼上造成的錯誤。診斷訊息會印出該空範圍：

```verum
type Empty is Int{ it > 100 && it < 50 };
//   ^^^^^ refinement predicate has no inhabitants:
//         bound `101..=49` is empty
```

### `unrefined-public-int` — *warn* {#unrefined-public-int-warn}

公開函式接受或回傳未經精化的原始 `Int` / `Text` 參數。型別系統無法表達使用限制，因此任何呼叫端都能傳入任意值；錯誤只能在執行時期被發現。預設關閉；可透過以下設定啟用：

```toml
[lint.refinement_policy]
public_api_must_refine_int  = true
public_api_must_refine_text = false
```

```verum
// 觸發（原始 Int 參數）
public fn add(a: Int, b: Int) -> Int { a + b }

// 已消除——使用限制已在型別層級明確表達
public fn add(a: Int{ it > 0 }, b: Int{ it > 0 }) -> Int { a + b }
```

### `verify-implied-by-refinement` — *warn* {#verify-implied-by-refinement-warn}

函式在任何簽章位置使用了精化型別，但缺少 `@verify(...)`。此時型別層級的義務只會在執行時期進行檢查，削弱了精化型別的靜態驗證價值。可透過以下設定啟用：

```toml
[lint.refinement_policy]
require_verify_on_refined_fn = true
```

```verum
// 觸發
public fn pos_only(x: Int{ it > 0 }) -> Int { x }

// 已消除——具有 @verify（任意策略皆可）
@verify(formal)
public fn pos_only(x: Int{ it > 0 }) -> Int { x }
```

### `public-must-have-verify` — *hint* {#public-must-have-verify-hint}

每個公開函式都應宣告其驗證策略——`runtime`、`static`、`formal` 等。預設層級為 `hint`，因為並非每個專案都希望對每個公開函式進行形式化驗證。可透過以下設定啟用：

```toml
[lint.verification_policy]
public_must_have_verify = true
```

對於安全性至關重要的程式碼庫，這會將「你忘了加上 @verify」轉為建置錯誤。

## 安全性 {#safety}

### `parse-error` — *error* {#parse-error-error}

中繼規則（Meta-rule）。將剖析器失敗呈現為結構化診斷訊息，讓使用者知道該檔案已跳過 Lint 管線的 AST 那一半。上述文字掃描規則仍會執行；但 AST 驅動的遍歷（精化 / 權能 / 上下文 / 線性度 / 跨檔案）則**不會**執行，因為它們需要已剖析的 `Module`。

每個剖析器錯誤對應一筆問題（當剖析器能夠恢復時，可能會回報一小串清單）。診斷訊息會攜帶剖析器自身的區間（span）與訊息；當存在 `suggestion` 欄位時，即為剖析器的恢復提示。

```text
// 觸發——大括號不成對
fn main() { let x = 1;
            ^                   // parser error: expected `}` before EOF

// 已消除——語法結構正確
fn main() { let x = 1; }
```

此規則永遠開啟。它無法透過 `[lint.severity]` 或 `@allow` 抑制，因為失去 AST 涵蓋範圍絕非使用者的選擇——它永遠代表檔案處於損壞狀態。請修正剖析錯誤以消除此診斷。

### `missing-context-decl` — *error* {#missing-context-decl-error}

函式使用了某個上下文（例如 `Logger.info(...)`），但作用域中缺少相符的 `using [Logger]` 宣告。執行時期會因缺少上下文而發生 panic；此規則可在 Lint 階段即捕捉該問題。

```verum
// 觸發——未宣告 Database
fn save(user: &User) {
    Database.execute("INSERT …", List.new());
}

// 已消除
fn save(user: &User) using [Database] {
    Database.execute("INSERT …", List.new());
}
```

### `mutable-capture-in-spawn` — *error* {#mutable-capture-in-spawn-error}

`mut` 變數被 `spawn` 閉包捕獲。這會帶來資料競爭（data-race）風險——父任務與派生的任務可能同時寫入同一塊記憶體。

```verum
let mut counter: Int = 0;
spawn { counter = counter + 1 };   // 觸發
```

### `missing-error-context` — *warn* {#missing-error-context-warn}

沒有附加上下文的錯誤傳播——`?` 直接重新拋出內部錯誤，卻未說明*當時正嘗試做什麼*。請加上 `.context("…")`，讓產生的錯誤訊息具備可行動性。

```verum
let bytes = fs.read("config.json")?;            // 觸發
let bytes = fs.read("config.json").context("loading project config")?;
```

### `unused-result` — *warn* {#unused-result-warn}

回傳 `Result<T, E>`（或任何 `@must_use` 型別）的函式結果未經檢查就被丟棄。錯誤會默默消失。

```verum
// 觸發——錯誤被丟棄
write_to_disk(&buf);

// 已消除——明確處理
let _ = write_to_disk(&buf);          // 有意丟棄
write_to_disk(&buf)?;                 // 向上傳播
```

### `missing-cleanup` — *warn* {#missing-cleanup-warn}

定義手動資源釋放方法（`close()` 或 `free()`）的型別缺少自動解構子實作。依賴呼叫端記得明確呼叫 `close()`，在提早回傳或錯誤路徑上將會導致資源洩漏。

Verum 標準程式庫 `core.base.protocols` 中的解構子協定為 `Drop`（`fn drop(&mut self)`），當擁有值（owned value）離開作用域時，會由執行時期自動叫用：

```verum
// 觸發——只有手動 close() 而沒有解構子協定
type FileHandle is { fd: Int };

implement FileHandle {
    public fn close(&mut self) { close_fd(self.fd); }
}

// 使用 core.base.protocols.Drop 的慣用 RAII 清理方式
type FileHandle is { fd: Int };

implement Drop for FileHandle {
    fn drop(&mut self) { close_fd(self.fd); }
}
```

:::note{title="目前的文字掃描檢查"}
`missing-cleanup` 文字掃描階段目前檢查的是 `implement Cleanup for <Type>` 標頭，而非 `implement Drop for <Type>`。如果資源型別已實作 `Drop` 卻仍觸發 `missing-cleanup`，請在宣告上使用 `@allow("missing-cleanup", reason = "implements Drop")` 加以抑制。
:::

### `missing-timeout` — *warn* {#missing-timeout-warn}

未設定逾時的阻塞呼叫（`recv`、`await`、`join`）。卡住的對端可能使呼叫端無限期掛起；請明確指定截止時間。

```verum
let v = rx.recv();                              // 觸發——無限期阻塞
let v = timeout(5.secs(), rx.recv_fut()).await; // 已消除
```

並不存在 `recv_with_timeout`。`Receiver` 提供同步的 `recv` / `try_recv` 與可等待的 `recv_fut()`；截止時間來自 `core.async.timer` 中的泛型 `timeout(duration, future)` 組合子。（`send_timeout` 確實存在，為不對稱的另一半——它自己的文件註解提到了從未實作過的 `recv_timeout`。）

### `unsafe-ref-in-public` — *warn* {#unsafe-ref-in-public-warn}

公開函式在其 API 中暴露了 `&unsafe T`。unsafe 層級雖然為零額外負擔，但要求每個呼叫點都必須提供手動安全性證明；將其排除在公開介面之外，能強制將證明責任留在實作方的程式碼中，而非轉嫁給每位使用端。

```verum
// 觸發
public fn raw_buffer(buf: &unsafe [Byte]) -> Int { /* ... */ }

// 已消除——將 unsafe 內部實作封裝在 checked 介面之後
public fn raw_buffer(buf: &checked [Byte]) -> Int {
    // Tier 是參考型別的一部分，而非轉型方法：寫作 `&unsafe x`，
    // 絕非 `x.as_unsafe()`——該方法未在任何地方宣告，也不存在於語法中。
    let n = unsafe { raw_len(&unsafe buf) };
    /* ... */
}
```

### `unsafe-without-capability` — *warn* {#unsafe-without-capability-warn}

函式宣告了 `unsafe { ... }` 區塊，但未帶有 `@cap(...)` 屬性。Verum 的權能系統讓每一次安全性放寬都在型別層級明確可見；此規則將該慣例轉化為靜態檢查。（註：`@cap(...)` 目前在編譯器的屬性驗證器中尚未註冊，使用時會發出 `W0400`；請參閱[屬性登錄表](/zh-tw/docs/reference/attribute-registry)。）

```toml
[lint.capability_policy]
require_cap_for_unsafe = true
```

```verum
fn raw_unsafe() -> Int { unsafe { 42 } }            // 觸發

@cap(name = "memory.unsafe", domain = "low_level")
fn declared_unsafe() -> Int { unsafe { 42 } }       // 已消除
```

### `ffi-without-capability` — *warn* {#ffi-without-capability-warn}

FFI 宣告亦採相同概念。標註了 `@ffi(...)` 或 `@extern(...)` 的項目也應宣告 `@cap(...)`，讓跨越外部邊界的權能維持可追蹤性。

```toml
[lint.capability_policy]
require_cap_for_ffi = true
```

```verum
@ffi("libc")
fn raw_ffi() -> Int { 0 }                           // 觸發

@cap(name = "ffi.libc", domain = "ffi")
@ffi("libc")
fn declared_ffi() -> Int { 0 }                      // 已消除
```

### `forbidden-context` — *error* {#forbidden-context-error}

函式使用了專案 `[lint.context_policy.modules]` 在其模組路徑中禁止使用的上下文（`using [X]`）。預設關閉；透過宣告規則來選擇啟用：

```toml
[lint.context_policy.modules]
"core.*"        = { forbid     = ["Database", "Logger"] }
"core.math.*"   = { forbid_all = true }
"app.handlers"  = { allow      = ["Database", "Logger"] }
```

最具體的比對結果優先（`"core.math.*"` 勝過 `"core.*"`）。診斷訊息會列出模組路徑、違規上下文、相符的 glob 模式以及原因：

```text
error: module `core.math.linalg` may not use context `Database`
       (matched pattern `core.math.*`, forbid_all = true)
       [forbidden-context]
```

## 效能 {#performance}

### `large-copy` — *warn* {#large-copy-warn}

大小大於或等於 256 位元組（預設值）的記錄型別以傳值而非傳參考的方式傳遞，導致每次呼叫都複製大量位元組。

```verum
fn render(scene: Scene) { … }         // 觸發（Scene 很大）
fn render(scene: &Scene) { … }        // 已消除
```

### `cbgr-hotspot` — *info* {#cbgr-hotspot-info}

包含大量由 CBGR（基於權能與世代的參考）管理之參考解參考的緊密迴圈。每次解參考需付出 `< 15 ns` 的目標開銷；將其提升為 `&checked`（由編譯器證明安全）即可降為 0 ns。

```verum
let n = vec.len();
for i in 0..n {
    process(&data[i]);   // 觸發——&data 為受管參考
}
// 提升後：
let data: &checked List<Item> = make_checked(&data);
```

### `unbounded-channel` — *warn* {#unbounded-channel-warn}

未設定容量上限的 `unbounded_channel()` 在生產端不對等時可能持續成長直到發生 OOM。請明確指定容量上限。

```verum
let (tx, rx) = unbounded_channel();              // 觸發
let (tx, rx) = bounded(1024);       // 已消除
```

### `redundant-clone` — *warn* {#redundant-clone-warn}

對之後不再使用的值呼叫 `.clone()`——此處直接移動（move）原本是零成本的。常見於將借用重構移除之後。

```verum
// 觸發——`name` 在最後一次使用時即被消耗，不需要複製
fn greet(name: Text) {
    print(f"hello, {name.clone()}");
}

// 已消除——移動版本少幾個字元且更快
fn greet(name: Text) {
    print(f"hello, {name}");
}
```

`--fix` 會自動移除尾端的 `.clone()`；系統產生的 `fix.edits` 酬載包含供 LSP 程式碼動作使用的精確位元組範圍。

### `cbgr-budget-exceeded` — *warn* {#cbgr-budget-exceeded-warn}

強制執行在 `[lint.cbgr_budgets]` 下宣告的逐模組 CBGR 解參考成本預算。當模組的 `max_check_ns` 預算低於有效的每次解參考成本時，模組內使用的受管 CBGR 參考（`&` / `&mut`）便會觸發此規則；請將熱點參考提升為 `&checked`（編譯器證明安全，0 ns）或 `&unsafe`（手動安全性證明，0 ns）。

```toml
[lint.cbgr_budgets]
default_check_ns = 15
measurements     = "target/cbgr-profile.json"   # 選用的剖析 JSON

[lint.cbgr_budgets.modules]
"app.handlers.*" = { max_check_ns = 30 }
"core.runtime.*" = { max_check_ns = 0 }         # 0 = 禁止受管參考
```

解析規則會選取最具體的模組模式，並退回至 `default_check_ns`。當 `measurements` 指向符合下方結構描述的可讀取 JSON 剖析檔案時，系統會將模組所記錄的 `deref_ns_p99` 與 `max_check_ns` 進行比較（當 `max_check_ns < deref_ns_p99` 時觸發）：

```json
{
  "schema_version": 1,
  "modules": {
    "app.handlers": { "deref_ns_p99": 25 }
  }
}
```

當省略 `measurements`、找不到檔案或無法剖析時，將改用靜態估算的每次解參考 15 ns 進行強制檢查（若已設定的檔案剖析失敗，會在 stderr 發出警告）：任何預算低於 15 ns 的模組都會在靜態階段標記每一個受管 `&` / `&mut` 參考。

## 風格 {#style}

### `unused-import` — *warn* {#unused-import-warn}

一個 `mount` 陳述式所匯入的項目在檔案中從未被使用。當檔案能順利剖析時採用 AST 分析；否則退回文字掃描。

### `deprecated-syntax` — *error* {#deprecated-syntax-error}

無法編譯為有效 Verum 語法的 Rust 風格寫法，或曾經有效但已被移除的舊語法。診斷訊息會印出正確的替代寫法：

| Rust 風格寫法 | Verum |
|---------|-------|
| `Box::new(x)` | `Heap.new(x)` |
| `Vec<T>` | `List<T>` |
| `String` | `Text` |
| `struct Name { … }` | `type Name is { … };` |
| `enum Name { A, B }` | `type Name is A \| B;` |
| `impl Trait for T` | `implement Trait for T` |
| `::` 路徑分隔符號 | `.` |

針對 `Box::new(x)`，請手動套用建議的變更。其他診斷結果（例如 `Vec<T>`）則具備可由 `verum lint --fix` 套用的編輯建議。

### `empty-match-arm` — *warn* {#empty-match-arm-warn}

`match` 分支具有空主體或僅有 `()` 的主體。請移除該分支（交由 `_` 萬用分支處理）或補上實作主體。

### `todo-in-code` — *warn* {#todo-in-code-warn}

在正式環境程式碼（亦即非 `tests/` / `benches/`）中出現 `TODO` / `FIXME` / `HACK` 註解。可透過 `[lint.severity]` 或 `[lint.per_file_overrides]` 設定嚴重程度或依路徑進行抑制。

### `single-variant-match` — *hint* {#single-variant-match-hint}

只有單一非 `_` 分支的 `match`。使用 `if let` 更精簡且更清晰。

```verum
// 觸發
match maybe_value {
    Some(v) => use_value(v),
    _ => {},
}
// 建議寫法
if let Some(v) = maybe_value {
    use_value(v);
}
```

### `missing-type-annotation` — *hint* {#missing-type-annotation-hint}

複雜運算式（鏈式方法呼叫、泛型呼叫）缺少明確的型別標註。型別標註能讓推導出的型別對閱讀者一目了然。

### `shadow-binding` — *info* {#shadow-binding-info}

`let` 繫結遮蔽了外層作用域的繫結。可使用 `@allow("shadow-binding")` 在區域位置抑制，或在 `[lint.severity]` 下調整嚴重程度。

```verum
let x = 1;
{
    let x = 2;     // 觸發
}
```

### `naming-convention` — *warn* {#naming-convention-warn}

識別字不符合專案的 `[lint.naming]` 命名慣例。可依語法結構設定：`fn`、`type`、`const`、`variant`、`field`、`module`、`generic`。支援的設定值如下：

`snake_case | kebab-case | PascalCase | camelCase | SCREAMING_SNAKE_CASE | lowercase | UPPERCASE`。

```toml
[lint.naming]
fn       = "snake_case"
type     = "PascalCase"
const    = "SCREAMING_SNAKE_CASE"

[lint.naming.exempt]
fn   = ["__init", "drop_impl"]    # FFI / 慣例例外
type = ["I32", "F64"]
```

```verum
fn camelFn() { … }       // 觸發（fn 必須為 snake_case）
type bad_type is Int;    // 觸發（type 必須為 PascalCase）
```

### `max-line-length` — *hint* {#max-line-length-hint}

原始碼單行長度超過 `[lint.style].max_line_length` 個字元。計算單位為 UTF-8 *字元數*，而非位元組數。預設為 100；設為 0 可停用。

```toml
[lint.style]
max_line_length = 100
```

### `max-fn-lines` — *hint* {#max-fn-lines-hint}

函式主體超過 `[lint.style].max_fn_lines`。行數是從項目的原始碼區間計算——從 `fn` 關鍵字一路算到結尾大括號。預設為 80。

```toml
[lint.style]
max_fn_lines = 80
```

### `max-fn-params` — *hint* {#max-fn-params-hint}

函式宣告的參數數量超過 `[lint.style].max_fn_params`。預設為 5。

```toml
[lint.style]
max_fn_params = 5
```

### `max-match-arms` — *hint* {#max-match-arms-hint}

`match` 運算式的分支數量超過 `[lint.style].max_match_arms`。此規則會走訪 AST，因此巢狀的 match 會各自獨立檢查。預設為 12。

```toml
[lint.style]
max_match_arms = 12
```

### `public-must-have-doc` — *hint* {#public-must-have-doc-hint}

公開函式或型別缺少 `///` 文件註解。偵測邏輯會掃描緊接在項目上方的原始碼行，跳過空白行與 `@` 屬性，直到遇到 `///`（已消除）或任何其他內容（觸發）。

```toml
[lint.documentation]
public_must_have_doc = true
```

```verum
public fn no_doc() -> Int { 0 }    // 觸發

/// Returns zero.
public fn yes_doc() -> Int { 0 }   // 已消除
```

### `architecture-violation` — *error* {#architecture-violation-error}

`mount` 跨越了分層邊界（不在 `allow_imports` 中）或命中了明確禁止項目。預設關閉；透過宣告分層與（或）禁止規則選擇啟用：

```toml
[lint.architecture.layers]
core   = { allow_imports = ["core"] }
domain = { allow_imports = ["core", "domain"] }

[lint.architecture.bans]
"core.crypto" = ["core.testing"]
"app.ui"      = ["app.persistence", "app.network"]
```

分層解析：最具體的頂層區段前綴比對優先。禁止規則解析：像 `"core.crypto"` 這樣的鍵會涵蓋 `core.crypto` 及其底下的所有巢狀路徑（`core.crypto.sign` 等）；也支援 glob 模式（`"core.*"`）。

```text
error: module `core.util` (layer `core`) may not import `domain.users`
       — not in `allow_imports`
       [architecture-violation]
error: module `core.crypto.sign` may not import `core.testing`
       — explicit ban (matched `core.crypto`)
       [architecture-violation]
```

### `custom-ast-rule` — *warn* {#custom-ast-rule-warn}

涵蓋所有使用者在 `[[lint.custom]]` 中使用 `[lint.custom.ast_match]` 區塊（而非正規表示式 `pattern`）編寫之條目的中繼規則。每條使用者規則都會以各自的 `name` 發出診斷訊息，並參與標準的嚴重程度流程（`[lint.severity]`、逐檔覆寫、原始碼內的 `@allow(...)`、`--severity` 篩選條件）。

AST 比對器提供四種形狀——完整涵蓋大多數團隊無需編寫 Rust 遍歷器便想表達的模式：

| `kind` | 選擇器 | 觸發對象 |
|--------|-----------|----------|
| `method_call` | `method = "<name>"` | `recv.method(args)` 呼叫 |
| `call` | `path = "<a.b.c>"` | 點號路徑自由函式呼叫（`a.b.c(args)`） |
| `attribute` | `name = "<attr>"` | 標註了 `@attr` 的項目 |
| `unsafe_block` | （無） | 每個 `unsafe { … }` 區塊 |

實作範例：

```toml
# verum.toml
[[lint.custom]]
name        = "no-unwrap-in-prod"
description = "use `?` or `expect(\"why\")` instead of unwrap()"
severity    = "error"
paths       = ["src/**"]
exclude     = ["src/legacy/**"]
[lint.custom.ast_match]
kind   = "method_call"
method = "unwrap"
```

```text
error: use `?` or `expect("why")` instead of unwrap() [no-unwrap-in-prod]
  --> src/main.vr:8:13
```

AST 模式規則嚴格比正規表示式規則更精確——它們透過 `verum_ast.Visitor` 走訪已剖析的模組，因此不會誤觸字串常值或註解內的文字。完整結構描述記載於
[`[[lint.custom]]` · AST 模式規則](/zh-tw/docs/reference/lint-configuration#ast-pattern-rules)。

## 跨檔案規則 {#cross-file-rules}

這些規則作用於彙整後的語料庫，而非單一次只看一個檔案。它們位於所有逐檔遍歷執行完畢後的彙整後階段，因此能看到完整的掛載圖（mount graph）＋完整的公開符號集合＋每個檔案的原始碼。適合需要專案全域視角的規則：循環相依偵測、死碼搜尋、公開 API 一致性。

### `circular-import` — *error* {#circular-import-error}

對掛載圖進行 DFS 走訪；針對每個循環在其進入節點回報一次，並在訊息中列出完整鏈結（`a → b → c → a`）。僅對完全位於語料庫內的循環觸發——`mount-cycle-via-stdlib` 則負責捕捉透過標準程式庫重新匯出所掩飾的更棘手變體。

```verum
// 觸發——src/a.vr ↔ src/b.vr
// src/a.vr
mount b;          // a 相依於 b
public fn from_a() { b.from_b(); }

// src/b.vr
mount a;          // 而 b 相依於 a——形成循環
public fn from_b() { a.from_a(); }
```

標準修復方式：將共用型別抽取至兩者皆可掛載的第三個葉節點模組中。

### `orphan-module` — *hint* {#orphan-module-hint}

位於 `src/` 下卻沒有任何其他檔案掛載它的 `.vr` 檔案。會略過進入點慣例（`main.vr` / `lib.vr` / `mod.vr`）以及任何點號名稱前綴已被掛載的檔案——`mount foo` 會隱含涵蓋 `foo.bar`。

### `dead-module` — *hint* {#dead-module-hint}

沿著掛載圖從任何進入點都無法抵達的檔案。與 `orphan-module` 不同：`orphan-module` 是*「沒有人掛載它」*；`dead-module` 則是*「沒有任何從進入點出發的掛載鏈能抵達它」*——當該鏈結本身就是死碼時，檔案可能已被掛載但仍無法抵達。

### `unused-public` — *hint* — 選擇性啟用 {#unused-public-hint-opt-in}

其名稱未在任何其他檔案中作為獨立識別字出現的公開符號。屬啟發式檢查——限定重新命名與反射式使用不在涵蓋範圍內；預設關閉以避免對使用端位於工作區之外的程式庫專案產生干擾回報。可透過以下設定選擇啟用：

```toml
[lint.rules.unused-public]
enabled = true
```

### `unused-private` — *hint* {#unused-private-hint}

在自身檔案內沒有呼叫端的非公開符號。與 `unused-public` 互補；兩者共同涵蓋可見性邊界兩側的死碼。會略過 `main` / `init` / `_start`——執行時期進入點是由外部參考的。

```verum
// 觸發——helper 為私有且從未被呼叫
fn helper() -> Int { 0 }
fn main() {}
```

```verum
// 已消除——main 呼叫了 helper
fn helper() -> Int { 0 }
fn main() { let _ = helper(); }
```

當符號是為了未來使用而刻意保留時，請在宣告上使用 `@allow("unused-private")`；該規則只會對那一個項目保持靜默，而無需在整個檔案停用此規則。

### `inconsistent-public-doc` — *hint* — 選擇性啟用 {#inconsistent-public-doc-hint-opt-in}

一個模組匯出了 K 個公開符號，其中 M 個具有 `///` 文件註解。當 0 < M < K（亦即不一致的情況）時觸發。全有或全無的情況不予介入（某些模組確實不需要文件，這由使用者決定）。可透過以下設定選擇啟用：

```toml
[lint.rules.inconsistent-public-doc]
enabled = true
```

### `mount-cycle-via-stdlib` — *warn* {#mount-cycle-via-stdlib-warn}

使用者語料庫中的檔案掛載了標準程式庫路徑（`core.X`，或舊版的 `stdlib.X`），且其前綴之後的第一個區段與頂層使用者命名空間重疊。負責捕捉因標準程式庫在 Linter 視角中屬於黑箱而讓 `circular-import` 漏掉的往返循環。誤報很少見但仍可能發生——當該路徑確實是不同名稱的合法轉發時，請使用 `@allow("mount-cycle-via-stdlib")` 抑制。

### `pub-exports-unsafe` — *warn* {#pub-exports-unsafe-warn}

公開符號的簽章中提及了 `&unsafe` 或 `unsafe fn`。負責在專案的公開 API 邊界捕捉非預期的 unsafe 介面洩漏。簽章掃描是針對宣告原始碼進行文字層級比對；誤報率極低，因為這些權杖（token）在安全程式碼中幾乎不會出現。

### `bool-eq-in-conjunction` — *warn*

一項 AST 驅動的驗證遍歷（`lint_engine.rs` 中的 `BoolEqInConjunctionPass`），用於標記邏輯合取（logical conjunctions）內的布林相等性檢查（例如 `flag == true && ...` 或 `a == false && ...`），在這類情況下直接使用布林述詞或否定運算會更清晰，也能避免冗餘的 SMT 編碼。

## 嚴重程度 / 類別交叉參考表 {#severity-category-cross-reference}

| 規則 | 類別 | 預設 | 實作方式 |
|------|------|---------|----------------|
| `missing-context-decl` | safety | error | 文字掃描 |
| `deprecated-syntax` | style | error | 文字掃描 + 自動修復 |
| `mutable-capture-in-spawn` | safety | error | 文字掃描 |
| `empty-refinement-bound` | verification | error | **AST**（lint_engine.rs） |
| `unchecked-refinement` | verification | warn | 文字掃描 |
| `bool-eq-in-conjunction` | verification | warn | **AST**（lint_engine.rs） |
| `unused-import` | style | warn | 文字掃描 |
| `missing-error-context` | safety | warn | 文字掃描 |
| `large-copy` | performance | warn | 文字掃描 |
| `unused-result` | safety | warn | 文字掃描 |
| `missing-cleanup` | safety | warn | 文字掃描 |
| `unbounded-channel` | performance | warn | 文字掃描 |
| `missing-timeout` | safety | warn | 文字掃描 |
| `redundant-clone` | performance | warn | 文字掃描 |
| `empty-match-arm` | style | warn | 文字掃描 |
| `todo-in-code` | style | warn | 文字掃描 |
| `unsafe-ref-in-public` | safety | warn | 文字掃描 |
| `cbgr-hotspot` | performance | info | 文字掃描 |
| `single-variant-match` | style | hint | 文字掃描 |
| `missing-type-annotation` | style | hint | 文字掃描 |
| `redundant-refinement` | verification | hint | **AST**（lint_engine.rs） |
| `unrefined-public-int` | verification | warn | **AST**  |
| `verify-implied-by-refinement` | verification | warn | **AST**  |
| `public-must-have-verify` | verification | hint | **AST**  |
| `unsafe-without-capability` | safety | warn | **AST**  |
| `ffi-without-capability` | safety | warn | **AST**  |
| `forbidden-context` | safety | error | **AST**  |
| `architecture-violation` | style | error | **AST**  |
| `cbgr-budget-exceeded` | performance | warn | **AST**  |
| `naming-convention` | style | warn | **AST**  |
| `max-line-length` | style | hint | **AST**  |
| `max-fn-lines` | style | hint | **AST**  |
| `max-fn-params` | style | hint | **AST**  |
| `max-match-arms` | style | hint | **AST**  |
| `public-must-have-doc` | style | hint | **AST**  |
| `circular-import` | style | error | **AST**（語料庫） |
| `orphan-module` | style | hint | **AST**（語料庫） |
| `unused-public` | style | hint | **AST**（語料庫，選擇性啟用） |
| `unused-private` | style | hint | **AST**（語料庫） |
| `dead-module` | style | hint | **AST**（語料庫） |
| `inconsistent-public-doc` | style | hint | **AST**（語料庫，選擇性啟用） |
| `mount-cycle-via-stdlib` | style | warn | **AST**（語料庫） |
| `pub-exports-unsafe` | safety | warn | 文字掃描 |
| `parse-error` | safety | error | 剖析器中繼規則 |
| `custom-ast-rule` | style | warn | **AST**（使用者編寫） |
| `shadow-binding` | style | info | 文字掃描 |

AST 驅動規則（建構於 `verum_ast.Visitor` 之上）在各自關注的面向具有零誤報特性——`redundant-refinement` 不會像文字掃描規則那樣被字串常值或註解中的 `{ true }` 所欺騙。兩種引擎相輔相成：AST 規則讀取*結構*，文字掃描規則讀取*字串*，各自是對應證據型態的最佳工具。

## 編譯器內部 Lint 家族 {#compiler-internal-lint-families}

上述獨立的 `verum lint` 規則使用 **kebab-case** 識別字，並可透過 `verum lint --list-rules` 列舉。另一組編譯器內部 Lint（定義於 `verum_compiler::lint`）會在編譯期間（`verum build`）觸發，用於捕捉內建函式、分階中繼（staged-meta）與標準程式庫子系統中的偏移。這類規則使用 **snake_case** 識別字，以及取自三個範圍的 `Wxxxx` / `Exxxx` 代碼：

* `09xx`——內建函式呼叫診斷（`W0900`–`W0903`、`E0900`–`E0906`）。
* `10xx`——分階中繼求值診斷（`W1000`–`W1002`、`E1000`–`E1005`）。
* `05xx`——標準程式庫 API 風險（`W0505` / `E0500`）。

在 `verum build` 上，`-D <name>`、`-W <name>`、`-A <name>` 與 `-F <name>` 用於設定 `verum_compiler::lint::LintConfig` 所接受的建置 Lint（所有 `intrinsic_*` / `missing_intrinsic` 規則、`missing_docs`、`missing_param_docs`、`doc_integrity` 與 `warnings`）。這些編譯器內部家族獨立於 `verum lint` 目錄之外，不會出現在 `verum lint --list-rules` 中。

### `intrinsic_*` — 內建函式呼叫診斷 {#intrinsic-intrinsic-call-diagnostics}

當標註了 `@intrinsic("name")` 的函式以不符合登錄表結構的方式被參考時觸發。

| 規則                         | 預設 | 警告 / 錯誤代碼 | 觸發對象                                                             |
|------------------------------|---------|-------------------|----------------------------------------------------------------------|
| `missing_intrinsic`          | warn    | `W0901` / `E0901` | 參考了在登錄表中不存在項目的 `@intrinsic("name")`。 |
| `intrinsic_arg_count`        | error   | `W0900` / `E0902` | 已登錄內建函式呼叫點的引數數量錯誤。       |
| `intrinsic_arg_type`         | error   | `W0900` / `E0903` | 引數型別錯誤——內建函式型別檢查拒絕了該呼叫型態。   |
| `intrinsic_protocol_bound`   | error   | `W0900` / `E0904` | 引數型別未滿足內建函式的協定約束（例如 `+` 所需的 `Add`）。 |
| `intrinsic_platform`         | error   | `W0900` / `E0905` | 該內建函式在目前目標平台上無法使用。           |
| `intrinsic_const_eval`       | error   | `W0900` / `E0906` | `@const` 求值的內建函式呼叫發散或產生具型別的錯誤。 |
| `intrinsic_deprecated`       | warn    | `W0902` / `E0900` | 參考了已登錄但已棄用的內建函式；同時建議替代項目。 |
| `intrinsic_unstable`         | warn    | `W0903` / `E0900` | 參考了不穩定的內建函式；提升為 allow 可關閉該警告。 |

### 分階中繼診斷 {#staged-meta-diagnostics}

當違反階段紀律（stage discipline）時，由分階中繼求值器（`meta fn` / `meta(N)` / `@const` / `@derive` / `@cfg` 時期的求值遍歷）觸發。

| 規則                    | 預設 | 警告 / 錯誤代碼 | 觸發對象                                                                                     |
|-------------------------|---------|-------------------|----------------------------------------------------------------------------------------------|
| `stage_mismatch`        | error   | `W1000` / `E1001` | `meta` / `meta(N)` 函式中的 `quote { ... }` 產生了錯誤階段的程式碼（第 N 階段必須產生第 N−1 階段的程式碼）。 |
| `cross_stage_call`      | error   | `W1000` / `E1002` | 較高階段的 `meta` 函式直接呼叫了較低階段的函式，而非產生呼叫它的程式碼。 |
| `stage_overflow`        | error   | `W1000` / `E1003` | 函式宣告的階段超過了 `Verum.toml` 中設定的 `max_stage_level`。            |
| `cyclic_stage`          | error   | `W1000` / `E1004` | `meta` 函式之間的階段呼叫圖包含循環（在編譯時期將無法終止）。 |
| `invalid_stage_escape`  | error   | `W1000` / `E1005` | 階段逸出 `$(stage N){ expr }`（或 `lift(expr)`）指定了無效或未繫結的階段。 |
| `unused_stage`          | warn    | `W1001` / `E1000` | 已定義 `meta(N)` 函式，但在編譯期間從未被叫用。                        |
| `stage_downgrade`       | warn    | `W1002` / `E1000` | `meta(N)` 函式僅為第 N−2 階段或更低階段產生程式碼，可降級至較低階段。 |

### 標準程式庫 API 風險 {#stdlib-api-hazards}

| 規則              | 預設 | 警告 / 錯誤代碼 | 觸發對象                                                                                        |
|-------------------|---------|-------------------|-------------------------------------------------------------------------------------------------|
| `map_get_hazard`  | warn    | `W0505` / `E0500` | 使用了 `Map.get(key)`，而較建議的慣用語為 `Map.get_or(key, default)` 或對回傳的 `Maybe` 進行模式比對。 |

## 如何控制規則嚴重程度 {#how-to-control-rule-severity}

有三種方式，依粒度由細到粗排列：

```toml
# 1. 逐條規則，依名稱設定（最精確）
[lint.severity]
deprecated-syntax = "off"
todo-in-code = "warn"

# 2. 依預設集設定
[lint]
extends = "strict"           # 將安全性／驗證警告提升為錯誤

# 3. 依類別設定——透過上方的預設集對照表隱含套用。
```

此外還可在原始碼內的呼叫點進行控制——kebab-case 規則名稱必須以字串字面值加上引號（若未加引號，`unused-import` 會被剖析為減法運算）。當範圍重疊時，以最具體的原始碼區間為準，且 `@allow` 會在組態嚴重程度查詢執行之前即抑制相符的診斷：

```verum
@allow("unused-import", reason = "needed by derive macro to see it")
mount core.base.protocols.*;

@deny("unused-result")
fn must_use_result() -> Result<Int, Error> { /* ... */ }

@warn("redundant-clone")
type LegacyShim is { /* 將此型別重新納入更嚴格的檢查 */ };
```

傳遞給 `@allow` / `@deny` / `@warn` 的規則名稱，與 `verum lint --list-rules` 顯示的 kebab-case 識別字相同。

## 延伸閱讀 {#see-also}

- **[參考 → Lint 設定](/zh-tw/docs/reference/lint-configuration)**——完整結構描述。
- **[參考 → CLI 命令 → `verum lint`](/zh-tw/docs/reference/cli-commands#verum-lint)**——旗標選項。
- **[參考 → 屬性登錄表](/zh-tw/docs/reference/attribute-registry)**——`@allow` / `@deny` / `@warn`。
