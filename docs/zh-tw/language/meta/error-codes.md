---
sidebar_position: 9
title: Meta 診斷
description: "meta 系統錯誤碼（M0xx–M6xx）、運算式位置元函式錯誤（E0410、E0441–E0446）、屬性警告（W0400–W0403）、階段警告（W1000–W1002）與 meta lint 建議的完整參考。"
locale: "zh-tw"
canonicalId: "language/meta/error-codes"
canonicalSha256: "612e7e3ea94f4c53"
slug: "/zh-tw/docs/language/meta/error-codes"
---

# Meta 子系統診斷 {#meta-subsystem-diagnostics}

元程式設計子系統透過標準編譯器診斷管線（`verum build`、`verum check` 與 LSP）發出結構化診斷訊息。

本頁記錄以下元件發出的所有代碼：

1. **元函式與屬性驗證**（`crates/verum_error/src/registry.rs`、`verum_fast_parser::attr_validation`、`verum_types::infer`）— `E0410`、`E0441`–`E0446`、`W0400`–`W0403`、`W0507`、`W1000`–`W1002`。
2. **Meta 求值器、沙盒、引用與衛生性**（`crates/verum_compiler/src/meta/error.rs::MetaError`）— `M001`–`M607`。
3. **Meta Lint 檢查器**（`crates/verum_compiler/src/meta/linter/`）— 對 `meta fn` 主體進行的安全性與安全防護檢查。

## 快速入門 {#quick-start}

呼叫已實作的運算式位置元函式（`@file()`、`@stringify(...)`），其精確引數個數會由編譯器註冊表驗證：

```verum
fn main() {
    let src_file = @file();
    let label = @stringify(meta_ok);
    assert(src_file.len() > 0);
    assert_eq(label, "meta_ok");
    print(f"meta-errors ok: {label} in {src_file}");
}
```

## 運算式位置的元函式錯誤（`E0410`、`E0441`–`E0446`） {#expression-position-meta-function-errors-e0410-e0441-e0446}

在型別推論之前，依據單一權威來源 `verum_ast::meta_fn::REGISTRY` 進行驗證：

| 代碼 | 條件 |
|------|-----------|
| `E0410` | 未知的元函式：`@name(...)` 既未指向已登錄的編譯器元函式，也非 `@builtin_*`，亦非作用域內的 `meta` 宣告。 |
| `E0441` | `@name(...)` 指向作用域內已宣告的 `meta` 巨集，但運算式層級的巨集展開尚未降階（lowered）。 |
| `E0442` | `@name(...)` 以 `Status::Unimplemented` 登錄（由語言保留，尚無降階實作）。 |
| `E0443` | 呼叫元函式時的引數數量錯誤（違反 `Arity`）。 |
| `E0444` | 元函式引數違反其 `ArgKind`（`TextLiteral`、`Ident`、`Numeric`、`Float`、`Interval`），或在值位置使用了立方（cubical）型別標記。 |
| `E0445` | 由程式自身的 `@error("...")` 呼叫所引發的編譯期錯誤。 |
| `E0446` | 具非零元數（non-zero-arity）的元函式未加括號而裸名參考（無法作為值傳遞；請以 lambda 包裝）。 |
| `E0000` / `W0000` | 在 `meta fn` 內部透過 `compile_error` / `compile_warning` 內建函式（`using [CompileDiag]`）引發的診斷；在運算式位置請使用 `@error("...")`（`E0445`）或 `@warning("...")`。 |

## 宣告屬性、衍生與階段警告 {#declaration-attribute-derive-and-stage-warnings}

| 代碼 | 類別 | 意義 |
|------|----------|---------|
| `W0400` | 屬性 | 未知屬性（在預設驗證模式下以無操作警告接受）。 |
| `W0401` | 屬性 | 合法屬性被放置於不支援的目標上（注意：函式上的 `@repr` 為無條件編譯錯誤）。 |
| `W0402` | 屬性 | 同一項目上出現互相衝突的屬性（例如 `@cold` + `@hot`），或在嚴格模式（`allow_unknown = false`）下遭拒絕的未知屬性。 |
| `W0403` | 屬性 | 同一項目上重複出現不可重複的屬性（例如兩個 `@verify` 或兩個 `@inline` 屬性）。 |
| `W0507` | 衍生 | `@derive(...)` 在語法上獲得接受，但未對此型別所請求的協定產生實作。 |
| `W1000` | 分階段 | `quote` 運算式中的階段不符。 |
| `W1001` | 分階段 | 未使用的 meta 階段。 |
| `W1002` | 分階段 | 階段降級警告。 |

## Meta 求值器錯誤碼（`M0xx`–`M6xx`） {#meta-evaluator-error-codes-m0xx-m6xx}

`MetaError`（`crates/verum_compiler/src/meta/error.rs`）將編譯期求值錯誤分為七個編號家族。為相容於工具鏈，部分代碼亦帶有對應的標準 `E` 代碼後綴（標註於括號內）。

### `M0xx` — 核心 meta 錯誤 {#m0xx-core-meta-errors}

| 代碼 | 變體 | 意義 |
|------|---------|---------|
| `M001` | `MetaFunctionNotFound`（`E100`） | 在作用域內找不到元函式 |
| `M002` | `MetaArityMismatch` | 元函式的引數數量錯誤 |
| `M003` | `TypeMismatch`（`E101`） | meta 運算式中的型別不符 |
| `M004` | `MetaEvaluationFailed` | 一般編譯期求值失敗 |
| `M005` | `CircularDependency` | 元函式之間存在循環呼叫相依性 |
| `M006` | `InvalidMetaStage` | `meta(N)` 或 `quote(M)` 中的階段層級無效 |
| `M007` | `MetaStageMismatch` | 階段一致性違反（`current` 與 `target`） |
| `M008` | `MetaFunctionNotPure` | 元函式包含編譯期不允許的副作用 |

### `M1xx` — Meta 內建函式錯誤 {#m1xx-meta-builtin-errors}

| 代碼 | 變體 | 意義 |
|------|---------|---------|
| `M101` | `UnknownBuiltin` | 未知的 meta 內建函式名稱 |
| `M102` | `ArityMismatch` | meta 內建函式的引數數量錯誤 |
| `M103` | `TypeMismatchBuiltin`（`E101`） | 引數型別與內建函式簽章不符 |
| `M104` | `BuiltinEvalError` | meta 內建函式執行失敗 |
| `M105` | `BuiltinNotAvailable` | 內建函式在目前階段不可用 |
| `M106` | `AssertionFailed` | 編譯期執行期間斷言失敗 |

### `M2xx` — Meta 上下文錯誤 {#m2xx-meta-context-errors}

| 代碼 | 變體 | 意義 |
|------|---------|---------|
| `M201` | `MissingContext`（`E100/E101`） | 內建函式需要某個未在 `using [...]` 中宣告的上下文 |
| `M202` | `UnknownContext`（`E100`） | `using` 子句中出現未知的上下文名稱 |
| `M203` | `ContextCapabilityDenied` | 作用中上下文的權能拒絕該操作 |
| `M204` | `ContextScopeViolation` | meta 上下文於其有效作用域之外遭到使用 |
| `M205` | `DuplicateContext` | 同一上下文在 `using [...]` 中重複列出超過一次 |

### `M3xx` — 沙盒與資源限制錯誤 {#m3xx-sandbox-and-resource-limit-errors}

| 代碼 | 變體 | 意義 |
|------|---------|---------|
| `M301` | `ForbiddenOperation`（`E103`） | meta 沙盒禁止的操作（時鐘、亂數產生器、產生子行程、FFI、可變全域狀態） |
| `M302` | `MemoryLimitExceeded` | 超出記憶體預算（沙盒預設：`100 MB`） |
| `M303` | `RecursionLimitExceeded` | 超出遞迴深度（沙盒預設：`1_000`） |
| `M304` | `IterationLimitExceeded` | 超出迴圈反覆次數預算（沙盒預設：`1_000_000`） |
| `M305` | `TimeoutExceeded` | 超出執行時間預算（沙盒預設：`30_000 ms`） |
| `M306` | `IONotAllowed`（`E103`） | 在 meta 上下文中嘗試進行檔案或網路 I/O |
| `M307` | `UnsafeNotAllowed`（`E103`） | 在 meta 上下文中嘗試使用 `unsafe` 建構 |
| `M308` | `PathTraversalBlocked` | 在 `BuildAssets` 中阻擋絕對路徑、`..` 遍歷或逃逸符號連結 |

當遭遇 `M301` 或 `M306` 時，請改用受核准的編譯期替代方案：使用 `BuildAssets.load_text` / `BuildAssets.load` 讀取專案範圍的唯讀檔案、使用 `ProjectInfo.package_version()` / `ProjectInfo.target_triple()` 取得決定性建置中繼資料，以及使用 `Hygiene.gensym(...)` 產生唯一識別符。

### `M4xx` — 引用與衛生性錯誤 {#m4xx-quote-and-hygiene-errors}

| 代碼 | 變體 | 意義 |
|------|---------|---------|
| `M400` | `InvalidQuoteSyntax` | `quote { ... }` 區塊內的語法格式錯誤 |
| `M401` | `UnquoteOutsideQuote` | 在任何外圍 `quote` 區塊之外使用 `$` 拼接 |
| `M402` | `HygieneViolation` | 衛生性檢查偵測到意外的名稱捕獲 |
| `M403` | `GensymCollision` | 內部產生符號衝突 |
| `M404` | `ScopeResolutionFailed` | 產生的程式碼中無法解析繫結（binding） |
| `M405` | `QuoteStageError` | 無效的目標階段（`quote(target)` 中 `target >= current`） |
| `M406` | `LiftTypeMismatch` | 對沒有編譯期語彙記號表示法的型別呼叫 `lift(...)` |
| `M407` | `InvalidTokenTree` | 引用內部的語彙記號樹（token tree）格式錯誤 |
| `M408` | `CaptureNotDeclared` | 識別符未經顯式繫結或參數拼接即被捕獲 |
| `M409` | `RepetitionMismatch` | `$[for ...]` 展開中的序列長度不符 |

### `M5xx` — 型別層級計算錯誤 {#m5xx-type-level-computation-errors}

| 代碼 | 變體 | 意義 |
|------|---------|---------|
| `M501` | `TypeReductionFailed` | 型別層級計算無法化簡（reduce） |
| `M502` | `NormalizationDiverged` | 型別正規化超出反覆次數上限 |
| `M503` | `SMTVerificationFailed` | SMT 求解器無法驗證某個型別約束 |
| `M504` | `ProofConstructionFailed` | 無法為目標建構證明項 |
| `M505` | `RefinementViolation` | 編譯期違反精化述詞 |
| `M506` | `MetaWhereUnsatisfied` | 未滿足 `where meta` 約束 |

### `M6xx` — Const 求值錯誤 {#m6xx-const-evaluation-errors}

| 代碼 | 變體 | 意義 |
|------|---------|---------|
| `M601` | `NonConstExpression` | 運算式無法在編譯期求值 |
| `M602` | `ConstOverflow` | const 求值期間發生整數溢位 |
| `M603` | `DivisionByZero` | const 求值期間除以零 |
| `M604` | `ConstTypeMismatch` | const 運算式中的型別不符 |
| `M605` | `IndexOutOfBounds` | const 求值期間陣列或切片索引超出邊界 |
| `M606` | `PatternNotExhaustive` | const `match` 中的模式未窮舉 |
| `M607` | `NoMatchingArm` | const `match` 中沒有符合的分支 |

## 從元函式發出診斷（`CompileDiag`） {#emitting-diagnostics-from-meta-functions-compilediag}

巨集作者透過 `core.meta.contexts.CompileDiag` 回報面向呼叫端的診斷訊息：

```verum
CompileDiag.emit_error(message, span);
CompileDiag.emit_warning(message, span);
CompileDiag.emit_note(message, span);
CompileDiag.emit_help(message, span);
CompileDiag.emit_error_with_code(code, message, span);
CompileDiag.emit_warning_with_code(code, message, span);
```

這裡沒有 `abort` 方法：請發出診斷並傳回 `TokenStream.empty()`，讓編譯器在單趟編譯中回報所有發現的問題。`CompileDiag.has_errors()`、`.error_count()` 與 `.warning_count()` 可用於檢視累計數量。

若要發出附帶修正建議的多範圍診斷，請使用 `DiagnosticBuilder`：

```verum
CompileDiag.diagnostic()
    .error("unsupported variant")
    .primary_span(v.span, "this variant uses a tuple shape")
    .secondary_span(t.span, "this generator only handles records")
    .help("convert the variant to a record or write an explicit implement block")
    .emit();
```

## Meta Lint 檢查器建議（`MetaLinter`） {#meta-linter-advisories-metalinter}

`MetaLinter`（`crates/verum_compiler/src/meta/linter/patterns.rs`）會針對十八種安全性與安全防護模式檢查 `meta fn` 主體：

- **安全性錯誤（永遠為 `error`）：** SQL 注入、指令注入、路徑遍歷、動態程式碼執行、不安全記憶體存取、隱藏式 I/O、全域狀態變更，以及敏感資料外洩。
- **安全性與效能警告（預設為 `warning`）：** 使用外部輸入進行字串串接、不安全的格式插值、型別混淆、未經檢查的轉型、可能的編譯期 panic（`panic` / `unwrap`）、無界遞迴、無界迴圈、執行期 API 存取、非決定性操作、過度的資源使用，以及超過閾值的循環複雜度。
- **註記強制執行：** 標記為 `@safe` 的函式若觸發任何不安全模式，將會以 lint 錯誤失敗；未標註的函式若帶有不安全模式，則會收到警告並自動標記為 `@unsafe`。

## 閱讀診斷訊息 {#reading-a-diagnostic}

每筆診斷都會回報嚴重性、代碼、訊息、主要範圍，以及可選的次要範圍、註記與說明行：

```text
error[M402]: Hygiene violation for 'x': accidental capture of caller binding
  --> src/macros.vr:24:17
   |
24 |         let y = x + 1;
   |                 ^ resolves to caller's `x` without being spliced
   |
   = help: pass `x` as a parameter to the meta function and splice it with `$x`
```

`verum build` 與 `verum check` 會在 stderr 上以人類可讀的形式輸出診斷訊息（這兩個指令目前皆不接受 `--format json` 旗標）。機器可讀的 JSON 診斷可透過 LSP 以及支援 JSON 輸出的指令取得，例如 `verum lint --format json`、`verum test --format json`、`verum bench --format json`、`verum audit --format json` 與 `verum verify --lsp-mode`。

## 延伸閱讀 {#see-also}

- **[編譯模型](./compilation-model)** — 沙盒規則與資源預算。
- **[引用與衛生性](./quote-and-hygiene)** — 作用域集合衛生性與 `M400`–`M409`。
- **[分階段](./staging)** — 階段算術與 `M006` / `M007` / `M405` / `M406`。
- **[參考 → 元函式](/zh-tw/docs/reference/meta-functions)** — `E0410` 與 `E0441`–`E0446`。
- **[標準程式庫 → meta](/zh-tw/docs/stdlib/meta)** — `CompileDiag` API 參考。
