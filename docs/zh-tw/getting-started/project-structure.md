---
sidebar_position: 6
title: 專案結構
description: Verum 專案的結構剖析——檔案、模組、可見性與工作區。
locale: "zh-tw"
canonicalId: "getting-started/project-structure"
canonicalSha256: "ac9ca3dfc4318729"
slug: "/zh-tw/docs/getting-started/project-structure"
---

# 專案結構 {#project-structure}

Verum 專案稱為一個 **cog**。本頁說明專案配置、資訊檔（manifest）、模組系統，以及這些元素如何協同運作。

## Cog 的結構剖析 {#anatomy-of-a-cog}

執行 `verum new my-project --profile application` 後：

```
my-project/
├── verum.toml            # package manifest (also accepts Verum.toml)
├── README.md             # scaffolded
├── .gitignore            # scaffolded
├── src/
│   └── main.vr           # entry point
├── tests/
│   └── main_test.vr      # integration tests
├── benches/              # built-in benchmarks (verum bench)
└── examples/             # executable examples
```

隨著專案成長，你可以將 `src/` 組織為模組——即 `.vr` 檔案與包含 `mod.vr` 的目錄：

```
my-project/src/
├── main.vr
├── lib.vr                # optional library root
├── config.vr             # module: my_project.config
├── handlers/             # directory module: my_project.handlers
│   ├── mod.vr            #   the module's root
│   ├── user.vr           #   submodule: my_project.handlers.user
│   └── order.vr          #   submodule: my_project.handlers.order
└── protocols.vr          # module: my_project.protocols
```

建置系統會自動辨識的選用專案層級子目錄：

| 目錄 | 用途 |
|------|------|
| `tests/` | 整合測試——每個檔案對應一個執行檔 |
| `benches/` | 內建統計基準測試，可使用 `verum bench` 執行 |
| `examples/` | 可執行範例，可使用 `verum run examples/<name>.vr` 執行 |
| `proofs/` | 選用的定理憑證目錄（`verum elaborate-proof` 預設輸出至 `<source-dir>/elaborated/*.vproof`；可用 `--output-dir` 覆寫；一般的跨專案外部證明匯出目前不可用） |
| `target/` | 建置產物（已加入 gitignore）：`debug/`、`release/`、`doc/`，以及使用 `--closure-cache` 時產生的 `target/.verum_cache/closure-hashes/`。預設的驗證快取位於 `.verum/verify-cache`（可透過 `[verify].cache_dir` 設定）。 |
| `verum.lock` | 相依性鎖定檔案（亦接受大寫開頭的 `Verum.lock`） |

必要項目只有三個：`verum.toml`、`src/`，以及 `src/` 內的 `main.vr` 或 `lib.vr` 其中之一。

## `verum.toml` —— 資訊檔 {#verum-toml-the-manifest}

資訊檔描述 cog 的識別資訊與相依性。CLI 會先偵測 `Verum.toml`，若無則退回讀取 `verum.toml`（目前 `verum new` 會產生此檔名）。每個專案請只保留一份資訊檔。

:::info{title="核心標準程式庫與外部相依性"}
`core`（Verum 的標準程式庫）已預先編譯並內嵌於 `verum` 工具鏈中——無須下載外部套件即可使用 `mount core.*`。諸如 `verum new` 產生的範本仍可能在 `[dependencies]` 中記錄 `stdlib = "0.1"` 作為相容性標記，而第三方 cog 則會透過登錄檔版本、本機 `path` 項目或 `git` 座標進行解析。
:::

```toml
[cog]
name        = "my-project"
version     = "0.1.0"
description = "Verum URL shortener"
license     = "Apache-2.0 OR MIT"
authors     = ["Alice Smith <alice@example.com>"]
keywords    = []
categories  = []

[language]
profile     = "application"     # application | systems | research

[dependencies]
stdlib       = "0.1"
serde        = "1.4"
http         = { version = "0.8", features = ["tls"] }
my-utils     = { path = "../utils" }
security     = { git = "https://github.com/verum-lang/security-ext", tag = "v0.3" }
optional-dep = { version = "2.0", optional = true }

[dev_dependencies]
test-helpers = { path = "../test-helpers" }
proptest     = "1.0"

[features]
default      = ["tls"]
tls          = []
metrics      = ["dep:optional-dep"]

[verify]
default_strategy       = "formal"   # runtime | static | formal | proof | fast | thorough | reliable | certified | synthesize
solver_timeout_ms      = 10000
enable_telemetry       = true
persist_stats          = true
fail_on_divergence     = true
profile_slow_functions = true

[build]
# `strict_codegen` 與 `windows_subsystem` 已在程式碼產生中生效；
# `target`、`opt_level`、`incremental`、`lto`、`codegen_units` 與 `panic`
# 為前瞻性設定（目前生效的控制項：[llvm].target_triple / --target、
# [profile.*] 與 [linker].lto）。
target       = "native"        # "native" = host
opt_level    = 2               # 0..3
incremental  = false
lto          = false
panic        = "unwind"        # unwind | abort

[profile.release]
tier            = "1"
verification    = "runtime"
opt_level       = 3
debug           = false
overflow_checks = false
lto             = true

[runtime]
cbgr_mode            = "mixed"   # managed | checked | mixed | unsafe
async_scheduler      = "work_stealing"
async_worker_threads = 0         # 0 = CPU count
futures              = true
nurseries            = true

[types]
dependent              = true
refinement             = true
cubical                = true
higher_kinded          = true
universe_polymorphism  = false
coinductive            = true
quotient               = true
instance_search        = true
coherence_check_depth  = 16
```

這份範例對應執行 `verum new --profile application` 後產生的典型 `verum.toml`，為便於閱讀做了精簡。完整結構還涵蓋 `[codegen]`、`[meta]`、`[protocols]`、`[context]`、`[safety]`、`[test]`、`[debug]`、`[lsp]`、`[registry]` 與 `[verify.modules]` 等區段。

`[verify].default_strategy` 接受九種數值：`runtime`、`static`、`formal`、`proof`、`fast`、`thorough`、`reliable`、`certified` 與 `synthesize`（任何其他數值皆無法通過資訊檔驗證）。`[profile.*].verification` 接受 `none`、上述九種策略，以及無底線的小寫拼寫 `complexitytyped`、`coherentstatic`、`coherentruntime` 與 `coherent`（設定檔層級沒有 `assume`）。全部十三種策略——包含帶底線拼寫的 `complexity_typed`、`coherent_static`、`coherent_runtime` 與 `coherent`——以及會留存稽核紀錄的 `assume` 逃脫機制，皆可用於原始碼層級的 `@verify(...)` / `@assume(...)` 屬性。（在 CBGR 原則方面，`[runtime].cbgr_mode` 接受 `managed`、`checked`、`mixed` 或 `unsafe`，而 `[profile.*].cbgr_checks` 則接受 `all`、`optimized`、`proven` 或 `audit-points`。）各項策略的具體行為請參閱[漸進式驗證](/zh-tw/docs/verification/gradual-verification)。

完整結構與所有可設定欄位請參閱 [reference/verum-toml](/zh-tw/docs/reference/verum-toml)。

### 設定檔 {#profiles}

`[language].profile` 決定專案的預設語言能力與驗證設定：

| 設定檔 | `unsafe` 區塊 | 預設驗證（`dev` / `release`） | 典型用途 |
|--------|---------------|-------------------------------|----------|
| `application`（預設） | 禁止 | `runtime` / `runtime` | 服務、CLI 工具、Web API（預設安全）。 |
| `systems` | 允許 | `runtime` / `runtime` | 配置器、驅動程式、FFI、作業系統與底層程式碼。 |
| `research` | 禁止 | `formal` / `certified` | 相依型別、形式化證明、大量使用 SMT 的研究專案。 |

你可以透過 `[verify]`、`[safety]`、`[llvm]`、`[linker]` 或 `[profile.*]` 覆寫任何個別設定。

## 模組系統 {#the-module-system}

### 模組檔案 {#module-files}

資訊檔中的 cog 名稱決定每個模組路徑的第一段。對於名為 `my-project` 的 cog，編譯器會將 `src/main.vr` 註冊為 `my_project.main`，將 `src/model.vr` 註冊為 `my_project.model`。重新命名檢出目錄不會影響這兩個路徑。巢狀檔案會為每層目錄加上一個路徑段，例如 `src/handlers/mod.vr` 擁有 `my_project.handlers`。

巢狀 cog 擁有自己獨立的原始碼樹。當你建置或執行專案時，編譯器會從解析出的進入點檔案出發，並在遇到包含自身 `verum.toml` 或 `Verum.toml` 的目錄時停止收集同層模組。因此你可以在裡面保留第二個專案，而不會將其函式或 `main` 納入父 cog 中。

### 掛載模組 {#mounting-modules}

在空目錄中從這份資訊檔開始：

```toml
[cog]
name = "my-project"
version = "0.1.0"
```

在 `src/model.vr` 中，讓同一個 cog 的其他模組可以存取讀數值：

```verum
module my_project.model;

public type Reading is {
    public(cog) value: Int,
};

public fn read() -> Result<Reading, Text> {
    Result.Ok(Reading { value: 40 })
}
```

在 `src/main.vr` 中掛載（mount）該函式。`reading` 的型別來自其回傳簽章，因此呼叫端不需另外掛載 `Reading` 即可使用該欄位。

```verum
module my_project.main;
mount my_project.model.{read};

fn main() {
    let reading = read().unwrap();
    print(reading.value + 2);
}
```

在包含資訊檔的目錄中執行 `verum check`，接著執行 `verum run --tier interpret`。程式會印出 `42`。從欄位宣告移除 `public(cog)` 後再檢查一次，編譯器會在存取欄位處回報 `E202`，因為 `value` 現在僅對 `my_project.model` 私有。

### 路徑 {#paths}

| 根路徑 | 意義 |
|--------|------|
| `cog` | 目前 cog 的根模組 |
| `self` | 目前模組 |
| `super` | 父模組 |

:::note{title="目前也會剖析 crate"}
`crate` 在詞法分析階段會對應到與 `cog` 相同的詞符（token），因此 `crate.types.User` 與 `public(crate)` 也會被接受。但 `cog` 才是正規名稱：它是這個編譯單元的正式稱呼、診斷訊息印出的名稱，也是文法規格所指定的名稱。請撰寫 `cog`。
:::

### 可見性 {#visibility}

可見性屬於每個宣告。`public` 是正規關鍵字（`pub` 作為同義詞亦被接受）；未標記的宣告則為私有。

當項目進入模組存取檢查器時，會套用以下規則：

| 修飾詞 | 可存取範圍 |
|--------|------------|
| `public` | 任何模組。 |
| `public(cog)` | 同一個 cog 內的模組。 |
| `public(super)` | 僅限直接父模組。 |
| `public(in net)` | 指定模組及其子樹。 |
| `private` 或無修飾詞 | 僅限定義模組本身。 |
| `internal` 或 `protected` | 在目前的檢查器中僅限定義模組本身。 |

`internal` 與 `public(cog)` 不同。透過此檢查，`protected` 並不會賦予實作型別或子模組存取權限。原始碼匯出擷取（source export extraction）可能在檢查作用域之前就拒絕受限宣告；專案載入與限定存取（qualified access）也有其限制。在依賴修飾詞建立匯入邊界之前，請先參閱[模組 → 可見性](/zh-tw/docs/language/modules#visibility)。

## 進入點 {#entry-points}

當你將原始碼檔案傳給 `verum run --tier interpret` 時，直譯器會在該檔案的模組中尋找 `main`。同層檔案可以為程式提供宣告，而不會搶走進入點的控制權。對於沒有 `main` 的一般模組，該命令會回報錯誤。可執行指令碼仍可使用頂層陳述式。

- **二進位執行檔**（`verum new my-app`，預設 `--template binary`）：將 `src/main.vr` 編譯為執行檔。進入點為 `fn main()`，其亦可為 `async`。
- **程式庫**（`verum new my-lib --lib` 或 `--template library`）：將 `src/lib.vr` 編譯為可重用的 cog。
- **兩者兼具**：一個 cog 可以同時包含 `src/main.vr` 與 `src/lib.vr`。
- **語言設定檔**（`[language].profile`：`application`、`systems` 或 `research`）與二進位／程式庫目錄配置彼此正交。

最精簡的 `main.vr`：

```verum
fn main() {
    print("Hello, World!");
}
```

最精簡的 `lib.vr`：

```verum
public type UserId is (Int) { self > 0 };

public fn create_user(name: Text) -> User { ... }
```

## 測試 {#tests}

測試位於 `tests/`。支援三種風格，皆會自動探索並執行：

```verum
// tests/arith.vr

// Plain unit test — passes iff no panic.
@test
fn addition_commutes() {
    assert(1 + 2 == 2 + 1);
}

// Property-based test — harness generates 256 random List<Int> inputs
// by default and shrinks any failure to a minimal counterexample.
@property
fn sort_is_idempotent(xs: List<Int>) {
    assert_eq(xs.sorted().sorted(), xs.sorted());
}

// Parametrised table-driven test — expands into add[0]..add[2].
@test
@test_case(0, 0, 0)
@test_case(1, 2, 3)
@test_case(-5, 5, 0)
fn add(a: Int, b: Int, expected: Int) {
    assert_eq(a + b, expected);
}
```

每個檔案會各自編譯為獨立的頂層程式；它們共用專案的相依性，但彼此獨立執行。包含 `fn main()` 且未帶屬性的檔案，會被視為單一的整檔測試（結束代碼為 0 表示通過）。

完整指南請參閱**[工具 → 測試](/zh-tw/docs/tooling/testing)**，深入了解 `@property` 測試架構請參閱**[工具 → 屬性測試](/zh-tw/docs/tooling/property-testing)**。

執行測試：

```bash
verum test
verum test --filter "addition"             # substring match by name
verum test --interp                        # Tier 0 interpreter (--tier interpret)
verum test --aot                           # Tier 1 native AOT (--tier aot, default)
```

## 基準測試 {#benchmarks}

Verum 內建統計基準測試架構（`verum bench`），具備暖機預算（warm-up budgets）、自適應取樣、離群值報告與基準線儲存功能。基準測試位於 `benches/`：

```verum
@bench
fn sort_1000_random() {
    let mut xs = random_ints(1000);
    xs.sort();
}
```

`verum bench` 會探索零引數的 `@bench` 函式並直接計時（使用 `--interp` 時於 Tier 0 同行程內執行，預設則透過合成的驅動二進位檔於 Tier 1 AOT 執行）。

執行：

```bash
verum bench
verum bench --filter "sort"
verum bench --save-baseline main
verum bench --baseline main
verum bench --interp                       # Tier 0 in-process (--tier interpret)
```

## 範例 {#examples}

可執行的範例位於 `examples/`：

```
examples/
├── quickstart.vr       # verum run examples/quickstart.vr
└── http_server.vr      # verum run examples/http_server.vr
```

每個範例都是一個完整的 Verum 程式（各自擁有 `fn main`）。

## 工作區 {#workspaces}

多 cog 工作區共用同一份鎖定檔案與建置目標目錄：

```
my-workspace/
├── verum.toml                 # workspace root
├── verum.lock                 # shared lock (Verum.lock also recognised)
├── target/                    # shared build target
├── core/
│   ├── verum.toml
│   └── src/lib.vr
├── api/
│   ├── verum.toml
│   └── src/main.vr
└── cli/
    ├── verum.toml
    └── src/main.vr
```

工作區資訊檔：

```toml
# my-workspace/verum.toml
[workspace]
members = ["core", "api", "cli", "tools/*"]
exclude = ["experiments/*"]
```

個別成員的資訊檔透過 `path` 參考本機同儕 cog，並明確宣告外部版本：

```toml
# api/verum.toml
[cog]
name    = "api"
version = "0.1.0"

[language]
profile = "application"

[dependencies]
core  = { path = "../core" }
serde = "1.4"
http  = "0.8"
```

工作區建置語意請參閱 [tooling/build-system](/zh-tw/docs/tooling/build-system)，發布流程請參閱 [tooling/cog-packages](/zh-tw/docs/tooling/cog-packages)。

## 編譯期作業——沒有建置指令碼 {#compile-time-work-there-is-no-build-script}

Verum **沒有 `build.vr`**，傳統建置指令碼通常承擔的兩項工作，在 Verum 中都改由一般原始碼處理。這是刻意與 Cargo 做出的區別：建置指令碼相當於用另一套約定語言寫的第二支程式，其輸出結果無法被型別檢查器看見。以下兩種替代機制皆由檢查其餘 cog 程式碼的同一套編譯器負責檢查。

**連結原生程式庫**採用宣告式寫法——`@ffi` 指定程式庫名稱，`extern` 宣告其符號，而連結器旗標則依模組實際使用的符號自動推導：

```verum
@ffi("sqlite3")
extern {
    fn sqlite3_libversion_number() -> Int32;
}
```

**在編譯期讀取資產**則交由 `meta` 函式處理。它在編譯期間搭配唯讀的 `BuildAssets` 上下文執行——提供 `load`、`load_text`、`exists`、`list_dir`、`metadata`、`project_root`、`asset_dirs`——並透過 `CompileDiag` 回報問題，因此缺少資產時會直接在對應程式碼區間產生編譯錯誤，而非只印出 stderr 訊息：

```verum
mount core.meta.contexts.{BuildAssets, CompileDiag};
mount core.meta.span.{MetaSpan};

meta fn schema_text() -> Text using [BuildAssets, CompileDiag] {
    match BuildAssets.load_text("assets/schema.sql") {
        Result.Ok(text) => text,
        Result.Err(_) => {
            CompileDiag.emit_error("assets/schema.sql is missing", MetaSpan.call_site());
            ""
        }
    }
}
```

`BuildAssets` 無法寫入，也無法讀取專案邊界以外的檔案：包含 `..` 的路徑會被拒絕。需要產生程式碼的 `meta` 函式則回傳 `TokenStream`——請參閱 [meta/overview](/zh-tw/docs/language/meta/overview)。

## `target/` 目錄 {#the-target-directory}

`target/` 存放所有建置產物。目錄配置如下：

```
target/
├── debug/                      # `verum build` output
│   ├── my-project              # compiled binary (`target/<debug|release>/<cog.name>`)
│   └── deps/                   # per-cog object files
├── release/                    # `verum build --release` output
├── cog-vbca/                   # `verum cog precompile` archives (`.vbca`)
├── doc/                        # `verum doc` output (HTML docs)
└── .verum_cache/
    └── closure-hashes/         # `verum verify --closure-cache` incremental cache
```

刪除 `target/` 是安全的，系統會從頭重新產生。預設的磁碟驗證快取位於 `target/` 之外的 `.verum/verify-cache`（可透過 `[verify].cache_dir` 設定）——保留它可大幅加速後續驗證。

## 忽略模式 {#ignore-patterns}

最基本的 `.gitignore`：

```
target/
verum.lock              # applications: commit  |  libraries: don't commit
```

對於應用程式，請提交 `verum.lock`（或 `Verum.lock`）以維持建置可重現性；對於程式庫則不要提交，讓使用端自行解析相依版本。CLI 會先偵測 `Verum.lock`，若無則退回讀取 `verum.lock`。

## 最小 `verum.toml` {#verum-toml-minimum}

最精簡的專案資訊檔只需要宣告 cog 的識別資訊與語言設定檔：

```toml
[cog]
name = "hello"
version = "0.1.0"

[language]
profile = "application"
```

還沒有 `src/main.vr`？執行 `verum new hello` 即可同時產生兩者。

## 下一步 {#next}

- **[Hello, World](/zh-tw/docs/getting-started/hello-world)** — 建置並執行第一個程式。
- **[語言導覽](/zh-tw/docs/getting-started/tour)** — 在 10 分鐘內快速瀏覽語言特性。
- **[tooling/build-system](/zh-tw/docs/tooling/build-system)** — 了解 `verum build` 的運作方式、設定檔與建置目標。
- **[tooling/cog-packages](/zh-tw/docs/tooling/cog-packages)** — 發布與使用 cog 套件。
- **[reference/verum-toml](/zh-tw/docs/reference/verum-toml)** — 完整的資訊檔欄位說明。
- **[language/modules](/zh-tw/docs/language/modules)** — 完整的模組與可見性機制說明。
