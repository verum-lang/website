---
sidebar_position: 2
title: 編譯模型
description: Verum 編譯器如何排程元程式設計 — 多趟編譯架構、meta 沙盒、決定性保證與資源限制。
locale: "zh-tw"
canonicalId: "language/meta/compilation-model"
canonicalSha256: "6a920236c2dfa04c"
slug: "/zh-tw/docs/language/meta/compilation-model"
---

# 元程式設計編譯模型 {#the-metaprogramming-compilation-model}

元程式設計直接內建於 Verum 的編譯管線中，而非事後外掛上去的文字前處理器。本頁說明編譯期程式碼**何時**執行、沙盒**允許與禁止**哪些行為，以及**哪些**資源限制保護著每一次求值。

## 快速入門 {#quick-start}

在編譯期求值期間計算對齊佈局常數，並在執行期重複使用同一個 `@const` 函式：

```verum
@const
fn align_up(size: Int, align: Int) -> Int {
    ((size + align - 1) / align) * align
}

const HEADER_ALIGNED: Int = align_up(20, 8);

fn main() {
    assert_eq(HEADER_ALIGNED, 24);
    assert_eq(align_up(16, 8), 16);
    print(f"meta-compilation ok: aligned={HEADER_ALIGNED}");
}
```

## 先有雞還是先有蛋的問題 {#the-chicken-and-egg-problem}

在天真的單趟（single-pass）管線中，名稱解析希望每個產生的項目在執行前就已經存在，而巨集展開則希望在展開前就能看見已宣告的型別與跨檔案項目。

Verum 透過**多趟編譯模型（multi-pass compilation model）**避免了這項衝突：在執行任何展開或語意檢查之前，先跨所有模組登錄宣告。

### Pass 1 — 解析 + 登錄 {#pass-1-parse-register}

cog 中的原始碼檔案會被剖析為 AST，而元登錄階段（`crates/verum_compiler/src/phases/meta_registry_phase.rs`）會在任何巨集展開執行前掃描頂層宣告：

- 將 `meta fn` 宣告、`@derive_macro("Name")` 處理器、`@tagged_literal("tag")` 處理器、`@interpolation_handler("name")` 處理器以及 `@differentiable` 宣告登錄至 `MetaRegistry` 與 `LiteralRegistry`。
- 記錄 `extern` FFI 宣告，讓 meta 沙盒能阻擋編譯期對外部函式的呼叫。
- 檢查元函式之間的循環相依性（`M005`）。

在 Pass 1 結束時，無論檔案或宣告順序為何，編譯器都已具備所有已登錄處理器的跨檔案視圖。

### Pass 2 — 展開巨集 {#pass-2-expand-macros}

`MacroExpansionPhase`（`crates/verum_compiler/src/phases/macro_expansion.rs`，接線至 `verum_compiler::api::compile_with_config`）利用 Pass 1 的登錄表展開編譯期建構：

1. 內建衍生會產生一般的 `implement` 區塊（`verum_compiler::api::compile_with_config` 會在 Pass 1 之前針對 `Clone`、`PartialEq`、`Eq`、`Hash`、`TypedRow` 與 `MysqlTypedRow` 執行 `expand_source_derives`；`MacroExpansionPhase` 使用 `DeriveRegistry::new()`，除上述六項外還涵蓋 `Debug`、`Default`、`Serialize`、`Deserialize`、`Display`、`Error`、`Builder`、`ShellRender` 與 `Command`，而 `Ord` 則於 `pipeline/derive_inject.rs` 中的專案剖析路徑注入）。
2. 標記字面值（`LiteralKind::Tagged`）透過 `LiteralRegistry` 進行剖析與驗證。
3. `MetaLinter` 分析元函式是否含有不安全模式（`@safe`/`@unsafe`）。
4. 在衛生性系統下展開 `quote` 拼接（splice），接著進行拼接後衛生性檢查以捕捉意外的名稱捕獲（accidental capture）。

:::note{title="預設 CLI 管線 vs MacroExpansionPhase"}

預設的 CLI `CompilationPipeline`（`verum check`、`verum run`、`verum build`）不會對標籤字面值呼叫 `LiteralRegistry::parse_literal`：`verum_fast_parser` 僅檢查 `json#` 與 `sh#` 的基本結構，`verum_types` 指派名義標籤型別，而 `verum_vbc` 則將 `sh#` 直接降階為 `ShellCommand.new(...)`。確切的管線邊界請參閱 **[標籤字面值](/zh-tw/docs/language/tagged-literals)** 與 **[字面值處理器](./literal-handlers)**。

:::

### Pass 3 — 語意分析 {#pass-3-semantic-analysis}

展開完成後，型別推論、精化檢查、CBGR（基於權能與世代的參考）分析、上下文檢查與驗證會在展開後的 AST 上執行。錯誤訊息與 LSP 診斷會作用於展開後的程式碼，其原始碼範圍（source span）會回指至最初的起源位置。

### 實務上的跨檔案解析 {#cross-file-resolution-in-practice}

```verum
// 檔案：domain/user.vr
public type User is { id: Int, name: Text, email: Text };

// 檔案：api/endpoints.vr
mount domain.user.User;

@derive(Clone, PartialEq, Hash)
public type UserRecord is {
    user: User,
    active: Bool,
};
```

由於 Pass 1 會在 Pass 2 展開屬性之前先跨所有模組登錄宣告，因此 `UserRecord` 的衍生能夠直接看見 `User`，無需手動排列檔案順序或撰寫前置宣告。

## Meta 沙盒 {#the-meta-sandbox}

因為 `meta fn` 在編譯器內部執行，不受限的 I/O、時鐘、亂數或子行程會破壞可重現建置與增量快取。Verum 在剖析、靜態 lint 檢查與求值階段皆對編譯期執行強制實施**沙盒（sandbox）**。

### 沙盒允許的操作 {#what-the-sandbox-allows}

| 類別 | 允許的操作 |
|----------|--------------------|
| 純計算 | 所有算術、邏輯、控制流程、模式匹配 |
| 集合 | `List`、`Map`、`Set`、`Text` |
| 引用（Quoting） | `quote { ... }`、`QuoteBuilder`、`TokenStream` 操作 |
| 反射 | `TypeInfo`、`AstAccess`、`SourceMap`、`DepGraph`、`ProjectInfo`、`CodeSearch`、`Schema` |
| 診斷 | `CompileDiag.emit_error`、`emit_warning`、`emit_note`、`emit_help`、`diagnostic()` |
| 衛生性 | `Hygiene.gensym`、`call_site`、`def_site`、`mixed_site`、`invocation_id`、`stage_unique_ident` |
| 建置資產 | `BuildAssets.load`、`load_text`、`exists`、`list_dir`、`metadata`（專案範圍唯讀） |
| 快取 | `MacroState.cache_get`、`cache_set`、`memo`、`depend_on_file`、`depend_on_type` |
| 平行 meta 工作 | 用於 CPU 密集型編譯期工作的 `meta async fn` |

### 沙盒禁止的操作 {#what-the-sandbox-forbids}

| 類別 | 禁止的操作 | 錯誤碼 |
|----------|----------------------|------------|
| 網路 I/O | Socket、HTTP 用戶端、任何網路呼叫 | `M306` |
| 未受限檔案 I/O | 任何檔案系統寫入，或任何超出 `BuildAssets` / 專案根目錄的讀取（`..` 或絕對路徑） | `M306`、`M308` |
| 時鐘與亂數 | 系統時鐘、單調計時器、亂數產生器（RNG） | `M301` |
| 行程產生與 FFI | 子行程執行與 `extern` FFI 呼叫 | `M301` |
| `unsafe` 區塊 | meta 程式碼中的原始指標 / `unsafe` 建構 | `M307` |
| 可變全域狀態 | 跨呼叫共享的可變全域狀態 | `M301` |

被禁止的操作會在靜態階段或求值進入點遭到拒絕，並回報沙盒診斷（`M301`–`M308`）。

### 決定性保證 {#determinism-guarantees}

1. **由輸入決定的輸出。** 給定相同的原始碼語彙記號與 `BuildAssets` 輸入，元函式在每次建置時皆會產生完全一致的輸出。
2. **可快取。** `MacroState.cache_get` / `cache_set` 與編譯器的增量快取皆以輸入指紋作為結果鍵值。
3. **可重現建置。** 在不同機器上編譯相同的 cog 會產生完全相同的 VBC（Verum 位元組碼）輸出與證明中繼資料。
4. **安全的 cog 散佈。** 消費者無需信任作者的建置主機，即可驗證攜帶證明的 cog（proof-carrying cogs）。

### `BuildAssets` — 專案範圍的唯讀檔案 {#buildassets-project-scoped-read-only-files}

載入版本檔案、結構描述（schema）或靜態範本時，請使用 `BuildAssets` 上下文：

```verum
mount core.meta.token.TokenStream;
mount core.meta.contexts.{BuildAssets, CompileDiag, Hygiene};

meta fn embed_version() -> TokenStream
    using [BuildAssets, CompileDiag, Hygiene]
{
    match BuildAssets.load_text("VERSION") {
        Result.Ok(v) => quote { const VERSION: Text = ${lift(v.trim())}; },
        Result.Err(e) => {
            CompileDiag.emit_error(
                f"failed to read VERSION: {e.message()}",
                Hygiene.call_site(),
            );
            TokenStream.empty()
        }
    }
}
```

`BuildAssets` 強制執行的規則：

- 路徑會相對於專案根目錄或設定的資產目錄進行解析；絕對路徑與 `..` 遍歷會被阻擋（`M308`）。
- 解析到專案根目錄之外的符號連結（symlink）會在讀取前遭到拒絕。
- 不存在任何寫入 API；元函式無法變更檔案系統。
- 資產讀取會整合至相依性追蹤（`MacroState.depend_on_file`）。

## Meta 非同步函式 {#meta-async-functions}

`meta async fn` 支援 CPU 密集型的平行編譯期工作（例如並行處理獨立的型別或結構描述）：

```verum
mount core.meta.token.TokenStream;
mount core.meta.contexts.{TypeInfo, AstAccess};

meta async fn generate_all(names: List<Text>) -> TokenStream
    using [TypeInfo, AstAccess]
{
    let mut out = TokenStream.empty();
    for name in names {
        let part = generate_one(name).await;
        out = out.append(part);
    }
    out
}
```

`meta async fn` 內部仍嚴格強制執行沙盒規則：執行期 I/O 上下文（`Http`、`FileSystem`、`Database`）在編譯期絕不會處於作用域內。

## Meta Lint 檢查器 {#the-meta-linter}

除了硬性的沙盒檢查外，`MetaLinter`（`crates/verum_compiler/src/meta/linter/`）還會對 `meta fn` 主體進行靜態分析，以找出安全性與安全防護風險：

- **安全性模式（錯誤）：** SQL 注入、指令注入、路徑遍歷、動態程式碼執行、不安全記憶體存取、隱藏式 I/O、全域狀態變更，以及敏感資料外洩。
- **安全性與效能警告：** 使用外部輸入進行未跳脫的字串串接或格式化、未經檢查的轉型、可能的編譯期 panic（`panic` / `unwrap`）、無界遞迴或迴圈、執行期 API 存取、非決定性操作，以及過高的循環複雜度。
- **安全性註記：** 標註為 `@safe` 的 `meta fn` 若偵測到任何不安全模式即會導致 lint 檢查失敗；未標註的函式若偵測到不安全模式則會收到警告，並自動標記為 `@unsafe`。

完整的診斷目錄請參閱[診斷](./error-codes)。

## 編譯期資源限制 {#compilation-time-resource-limits}

每次 meta 呼叫皆在 `ResourceLimiter`（`crates/verum_compiler/src/meta/sandbox/resource_limits.rs`）強制執行的顯式資源限制下運作：

| 資源 | 沙盒預設值 | 嚴格設定檔 | 寬鬆設定檔 | 錯誤碼 |
|----------|-----------------|---------------------|--------------------|------------|
| 迴圈反覆次數 | `1_000_000` | `10_000` | `100_000_000` | `M304` |
| 遞迴深度 | `1_000`（`core.meta` 中 `DEFAULT_RECURSION_LIMIT = 256`） | `100` | `10_000` | `M303` |
| 記憶體配置 | `100 MB`（`core.meta` 中 `DEFAULT_MEMORY_LIMIT = 64 MB`） | `10 MB` | `1 GB` | `M302` |
| 執行逾時 | `30_000 ms`（30 秒） | `5_000 ms`（5 秒） | `300_000 ms`（5 分鐘） | `M305` |

`meta fn` 可透過 `MetaRuntime`（`MetaRuntime.recursion_limit()`、`iteration_limit()`、`memory_limit()`、`timeout_ms()`）在編譯期檢視目前的作用中限制，或透過 `StageInfo` 依階段檢視（`stage_recursion_limit()`、`stage_iteration_limit()`、`stage_memory_limit()`、`stage_timeout_ms()`）。

當巨集接近資源預算時，請使用 `MacroState.memo` / `MacroState.cache_set` 快取重複的子運算，而非依賴調高限制。

## 可觀測性 {#observability}

透過 `CompileDiag` 發出的編譯期診斷會直接顯示在 `verum build`、`verum check` 與 LSP 中，且 `MetaBench` 在 meta 程式碼內部公開了編譯期計時器與記憶體計數器。目前在 `verum build` 或 `verum check` 上尚未實作專用於傾印展開後原始碼的 CLI 旗標（例如 `--show-expansions`）。

## 延伸閱讀 {#see-also}

- **[巨集種類](./macro-kinds)** — 衍生、屬性、類函式與宣告式巨集形式。
- **[引用與衛生性](./quote-and-hygiene)** — `quote { ... }`、`QuoteBuilder` 與作用域集合衛生性。
- **[分階段](./staging)** — N 階段引用、`lift` 與跨階段參考。
- **[語彙記號串流 API](./token-api)** — `TokenStream`、`Token`、`Literal` 與 `MetaSpan`。
- **[診斷](./error-codes)** — meta 子系統發出的所有 `M0xx`–`M6xx`、`E0410`、`E0441`–`E0446` 與 `W04xx` 代碼。
