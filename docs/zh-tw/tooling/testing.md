---
sidebar_position: 8
title: 測試
description: "Verum 文件：測試。"
locale: "zh-tw"
canonicalId: "tooling/testing"
canonicalSha256: "871bee634414414e"
slug: "/zh-tw/docs/tooling/testing"
---

# Verum 中的測試 {#testing-in-verum}

Verum 的測試介面內建於 `verum` 二進位檔之中。你不需要額外安裝獨立的測試執行器，也不需要預先建立組態檔，更不會有類似 `cargo test` 與 `nextest`、`proptest`、`insta`、`criterion`、`tap-junit` 之間分歧的選擇 —— 正式環境程式碼庫所需的各種測試風格，全都只需透過單一指令即可執行。

本頁中的所有範例均採用標準屬性、標準程式庫斷言，以及 `verum test` 與 `verum bench` 所支援的 CLI 旗標。各節在適當時機皆附有更深入的參考文件連結。

```bash
verum test                    # 執行所有 @test、@property、@test_case
verum test --interp           # 相同測試，但改由 Tier-0 直譯器執行
verum test --list             # 不執行，僅印出探索到的測試項目
verum test --format junit     # 輸出供 CI 使用的 JUnit XML
verum bench                   # 以時間預算取樣執行所有 @bench
```

## 快速開始 {#quick-start}

在將案例整理至 `@test` 之下前，先使用 Verum 內建的 `assert_eq` 與 `assert_ne` 函式（無 `!` 巨集後綴）檢查邊界行為：

```verum
fn clamp_unit(x: Float) -> Float {
    if x < 0.0 { 0.0 } else if x > 1.0 { 1.0 } else { x }
}

fn main() {
    assert_eq(clamp_unit(-0.5), 0.0);
    assert_eq(clamp_unit(0.4), 0.4);
    assert_eq(clamp_unit(1.8), 1.0);
    assert_ne(clamp_unit(0.4), 0.5);
    print(f"tooling-testing ok: {clamp_unit(0.4)}");
}
```

## 選擇測試或驗證風格 {#choosing-a-testing-style}

| 機制 | 涵蓋範圍 | 適用時機 |
|---|---|---|
| `@test` | 具體範例／迴歸測試 | `tests/` 下的特定情境、邊界案例與整合流程 |
| `@test_case(...)` | 參數化測試表 | 針對精選的輸入／輸出資料列執行同一組斷言主體 |
| `@property` | 隨機測試（預設 `256` 組案例 + 縮減） | 涵蓋廣泛輸入域的代數定律、往返轉換（round-trip）與不變量 |
| `@bench` | 時間預算統計取樣 | 透過 `verum bench` 進行效能追蹤與基準比較 |
| `verum verify` | 窮舉式 SMT 證明 | 對*所有*輸入提供數學保證（`requires`、`ensures`、精化型別） |

## 測試探索 {#discovery}

僅當套件名稱為 `core` 且所在的 `core/` 目錄含有 `mod.vr` 時，才會額外搜尋 `../core-tests/`。

`verum test` 會遞迴遍歷 `tests/*.vr` 和 `core-tests/*.vr` 並收集以下項目：

| 屬性 | 轉換結果 |
|------|----------|
| `@test fn f() { … }` | 一個名為 `modulename::f` 的測試項目 |
| `@property fn f(args…) { … }` | 一個**基於屬性的（property-based）**測試項目 —— 測試架構會餵入隨機輸入，並在失敗時進行縮減（shrink） |
| 同一函式上的 `@test_case(args…)` | N 個項目，分別為 `modulename::f[0]`、`modulename::f[1]`、… |
| `@ignore` / `@ignored` | 項目存在但預設略過 |
| 整檔測試（檔案包含 `fn main()` 且沒有 `@test`、`@test_case` 或 `@property`） | 一個以該檔案命名的項目 |

若 `tests/` 底下的測試夾具（fixture）包含帶有專屬 `Verum.toml` 或 `verum.toml` 的套件，測試探索會略過該套件的 `target/` 建置目錄。當 `tests/` 沒有套件資訊清單（manifest）時，你仍然可以將 `tests/target/` 用於存放一般測試原始碼。

執行器會在列出或執行測試之前解析每個檔案並求值 `@cfg`。測試模式會啟用 `@cfg(test)`。資訊清單的 `[features].default` 清單則提供已啟用的功能旗標。被停用的測試不會留下任何項目，即使同一個檔案中定義了輔助函式 `main` 亦然。若所有測試皆被停用，JSON 測試套件與摘要報告將回報零個測試。

直譯器會分別編譯每個測試檔案。`tests/` 或 `core-tests/` 底下的兩個檔案可以各自定義同名的 `main` 與私有輔助函式。在套件根目錄執行指令碼時，不會將這些測試目錄作為應用程式模組載入；而像 `src/tests/` 這類目錄則仍屬於應用程式的一部分。

請使用 `src/lib.vr` 來放置與測試共用的宣告。在僅以 `src/main.vr` 作為原始碼進入點的套件中，定義了自身 `main` 的測試檔案會獨立於應用程式進入點執行；沒有 `main` 的測試檔案則可以使用來自應用程式進入點的宣告。

語法錯誤與格式錯誤的 `@cfg` 條件會中止探索流程，錯誤訊息會指向執行器解析檔案時所在的列號與欄號。函式主體缺失或模稜兩可時，會在執行測試時引發編譯錯誤。直譯器會在其原始碼檔案中檢查所選定的宣告，即使另一個模組也定義了同名函式亦然。

若要檢視目前作用中的測試清單，可執行下列任一指令：

```bash
verum test --list
verum test --list --format json     # 機器可讀格式
```

## 執行層級 {#execution-tiers}

如同 `verum run`，測試執行器可以驅動 VBC（Verum 位元組碼）直譯器或 AOT 編譯的原生二進位檔。兩者在測試通過時表現完全一致，差異僅在於失敗模式的回報方式與效能：

|  | 直譯器（`--interp`） | AOT（`--aot`，預設） |
|--|----------------------|----------------------|
| 測試執行方式 | 編譯已檢查的原始碼 → VBC | 編譯檔案 → 原生二進位檔 → 衍生子行程 |
| Panic 回報 | Verum `Panic` 列舉型別、完整的直譯器診斷資訊 | 結束代碼 + 擷取的 stdout／stderr |
| `@property` | 支援（唯一支援 PBT 的層級 —— 每次疊代的引數注入需要行程內 Value 建構） | 自動降級至直譯器執行 |
| 覆蓋率（`--coverage`） | 不適用 | 每函式進入計數器插樁（僅限記憶體內；不匯出磁碟設定檔） |
| 典型用途 | 快速本地疊代、不穩定測試重現 | CI、發行驗證 |

`--interp` — 選取多個測試檔案時，Verum 通常會為每個檔案啟動獨立的行程。

`--interp` 與 `--aot` 皆直接針對 `verum` 二進位檔內嵌的預編譯標準程式庫封存檔（`runtime.vbca` 與 `runtime.core_metadata`）執行，因此獨立的 SDK 二進位檔無需相鄰的 `core/` 原始碼目錄即可執行測試。

使用同一狀態目錄的 `--interp` 和 `--aot` 執行作業共用兩個工作名額。使用 `--test-threads 1` 可循序執行測試套件。 每次申請工作名額最多等待 120 秒。鎖定檔預設位於 `~/.verum/state/test-workers`。將 `VERUM_STATE_DIR` 設為絕對路徑可變更狀態目錄。

`verum test --interp` 會對選定的測試檔案、cog 根模組（當存在 `src/lib.vr` 或 `src/main.vr` 時），以及其匯入的同級 `src` 模組進行型別檢查與編譯。根函式可以在簽章中使用同級型別、呼叫同級函式，或傳回透過 `@const` 計算的值。任何型別不符都會指向發生問題的那一列，即使該錯誤位於測試從未呼叫的同級函式中亦然。格式錯誤的根模組同樣會在執行前中止測試。透過 `--ignored` 或 `--include-ignored` 選取的被忽略測試也會經過相同的檢查流程。

CLI 旗標與 `verum run` 完全相同：

```bash
verum test --interp                  # Tier 0
verum test --aot                     # Tier 1（預設）
verum test --tier interpret          # 長格式，等同於 --interp
```

你也可以在 `verum.toml` 中固定預設值：

```toml
[codegen]
tier = "interpret"     # 全專案偏好層級

[test]
parallel = true        # 在 rayon 執行緒池上執行作用中的測試
timeout_secs = 30      # 終止執行超過此秒數的測試
deny_warnings = true   # 以 -D warnings 編譯
coverage = false
```

## 過濾 {#filtering}

支援來自 `cargo test`／libtest 的所有慣用過濾方式：

```bash
verum test --filter my_module        # 依名稱子字串比對
verum test --filter foo --exact      # 要求完全相符
verum test --skip slow               # 依子字串排除（可重複指定）
verum test --include-ignored         # 一併執行標記為 @ignore 的項目
verum test --ignored                 # 僅執行標記為 @ignore 的項目
```

## 輸出格式 —— `verum test` {#output-formats}

只需一個旗標即可切換呈現方式；執行器會收集結果並輸出所選定的序列化格式。格式分為兩大類：

**人類可讀格式**（預設為 `pretty`，另提供 `terse`）：

```text
     Testing my_cog v0.1.0 (interpret)

running 4 tests (tier=interpret, parallel=false)
test arith.add        ... ok (0.21ms)
test arith.overflow   ... FAILED (0.35ms)
test math.commutative ... ok (0.24ms)
test math.unsupported ... ignored

failures:

  --- arith.overflow ---
  property failed after 1 iterations
    seed: 0x22e0bfe6f2e1b043
    original: (-6305485829015946)
    shrunk: (0) [1 shrink steps]
    error: AssertionFailed { message: "overflow", pc: 15 }
    replay: verum test --filter 'arith.overflow' -Z test.property_seed=0x22e0bfe6f2e1b043

test result: FAILED. 2 passed; 1 failed; 1 ignored; 4 total; finished in 4ms
```

**機器可讀格式** —— 省略前言並輸出單一可解析文件：

| `--format …` | 消費端 |
|--------------|--------|
| `json` | 以換行符分隔的 JSON，包含一個 `suite` 事件、每個結果各一個具名 `test` 事件，以及最終的 `summary` 事件。 |
| `junit` / `junit-xml` | JUnit XML 2.x —— GitHub Actions、GitLab、Jenkins、CircleCI、Buildkite。 |
| `tap` | 附帶 YAML 錯誤區塊的 TAP v13 —— 傳統 CI 中繼執行器、Perl 工具鏈、`prove` 與多數企業級儀表板。 |
| `sarif` | SARIF 2.1.0 —— GitHub Code Scanning 上傳、Azure DevOps 安全性儀表板、靜態分析彙總管線。 |

已執行的測試會回報其 `outcome` 與 `duration_ms`。編譯拒絕的結果狀態為 `compile-error`，其 `error` 欄位包含編譯器的錯誤原因，並在可用時附上原始碼診斷代碼與訊息。針對互相衝突的可呼叫宣告（例如測試檔案重新宣告了 `src/main.vr` 中已定義的輔助函式），`--interp` 與 `--aot` 在 `pretty` 和 `json` 輸出中都會同時回報兩者的實體 `file:line:column` 原始碼位置，且不暴露內部函式識別符。
當擷取的 `stdout` 與 `stderr` 非空時會一併顯示。隔離的 AOT 失敗會在已知時包含測試行程的 `exit_code` 或 Unix `signal`。若工作執行緒在產生原生測試狀態前即失敗，則會回報其自身的終止狀態。

範例（精簡）：

```bash
verum test --interp --format junit > target/test/results.xml
verum test --interp --format tap  | prove -
verum test --interp --format sarif > target/test/results.sarif
```

## 斷言 {#assertions}

來自 `core.base.panic` —— 會自動匯入，無需任何額外手續：

```verum
// 核心斷言
assert(cond, "optional message");
assert_eq(left, right);
assert_ne(left, right);

// Optional / Result
assert_some(value);
assert_none(value);
assert_ok(result);
assert_err(result);

// 為參考品質測試所新增的斷言
assert_approx_eq(left, right, 1e-9);              // Float 比較（位置參數容許誤差）
assert_between(value, lo, hi);                    // 含端點區間
assert_is_sorted(&list);                          // 遞增順序
assert_contains(&list, &needle);                  // 成員包含
```

每個斷言在失敗時都會以穩定的訊息前綴觸發 panic；執行器會讀取所產生的 `InterpreterError.Panic` 或行程結束代碼 1，並將該測試標記為失敗。

:::caution{title="使用 catch_unwind 斷言預期的 panic"}
對於預期會觸發 panic 的測試，請直接呼叫 `catch_unwind`，而非使用 `assert_panics`：

```verum
mount core.base.panic.{catch_unwind, PanicInfo};

let r: Result<Int, PanicInfo> = catch_unwind(|| withdraw(50, 100));
assert(r.is_err());
```

閉包主體必須產生具體的運算式型別。以分號結尾的區塊 —— `|| { something_bad(); }` —— 無法繫結泛型傳回型別，並會因 `expected '_', found 'Unit'` 而遭拒絕；傳回 Unit 的區塊請務必在結尾明確加上 `()`。諸如除以零之類的執行時期陷阱（trap）會直接中止行程而非展開堆疊（unwind），因此 `catch_unwind` 無法攔截它們。
:::

## 屬性測試 {#property-based-testing}

屬性測試接受具型別參數。測試架構會依據參數型別（包含**精化型別** —— 因此 `Int{ it > 0 && it < 1024 }` 會自動在範圍內產生測資）合成產生器（generator），預設執行該函式 256 次（`[test].proptest_cases = 256`），並將任何失敗縮減至最小的反例。

```verum
@property
fn addition_is_commutative(x: Int, y: Int) {
    assert_eq(x + y, y + x);
}

@property(runs = 10_000)
fn bounded_square(x: Int{ it > 0 && it <= 100 }) {
    let y = x * x;
    assert_between(y, 1, 10_000);
}
```

更深入的完整說明請參閱專屬頁面：**[工具 → 屬性測試](/zh-tw/docs/tooling/property-testing)**。

## 參數化測試 {#parametrised-tests}

每個 `@test_case` 提供一列引數，此時可省略 `@test`。執行器會為每一列個別回報結果，因此斷言失敗時能精確指出是哪一組輸入導致錯誤。以下範例定義了四列測資：

```verum
@test_case(0, 0, 0)
@test_case(1, 2, 3)
@test_case(-5, 5, 0)
@test_case(100, -50, 50)
fn add_table(a: Int, b: Int, expected: Int) {
    assert_eq(a + b, expected);
}
```

若將此檔案存為 `tests/prop_cases.vr`，`verum test --list` 將會列出 `prop_cases::add_table[0]` 到 `prop_cases::add_table[3]`。

請為每個位置參數提供一個字面值；若為 `@property` 測試，請使用獨立的函式。

- 整數字面值必須同時符合參數型別與任何明確的後綴。`Int` 為有號 64 位元整數。`UInt64` 參數可接受 `9223372036854775808u64`。`Byte` 參數可接受 0 到 255 之間的值。
- 浮點數字面值必須為有限值。`Float32` 參數或 `f32` 後綴亦要求單精度下的結果為有限值。
- `Bool` 請使用 `true` 或 `false`。`Text` 參數會接收不含前後引號的字串內容。若輔助函式需要 `&Text`，請讓測試接收 `input: Text` 並在測試內部將 `&input` 傳入輔助函式。

探索階段會拒絕缺少引數、超出範圍的字面值，以及諸如 `1 + 2` 的運算式。被忽略的測試列可排除於一般執行之外；當你列出測試清單、依確切名稱請求該列，或透過 `--ignored`／`--include-ignored` 選取時，執行器會驗證其引數。語法錯誤仍會中止探索流程。

兩個執行層級皆會對每一列選取的呼叫進行型別檢查。若只要執行上述第三列，請使用 `verum test --exact --filter 'prop_cases::add_table[2]'`。過濾條件會限制執行器產生哪些呼叫。測試檔案中作用中函式主體內的型別錯誤仍可能導致無法編譯。

## 覆蓋率 {#coverage}

```bash
verum test --coverage
```

為每個 AOT 測試二進位檔插樁每函式進入計數器陣列（`__verum_coverage_counters`），並印出總共插樁了多少個函式。

:::caution{title="僅限記憶體內計數器（不會匯出磁碟設定檔）"}
`--coverage` 會在編譯出的 AOT 測試二進位檔中產生一個內部 `__verum_coverage_counters` 計數器陣列，於每次進入函式時遞增，但計數器僅保留在行程記憶體中而不會寫入磁碟。工具鏈不會產生供 `llvm-cov` 使用的 `.profraw` 或 `.profdata` 檔案。
:::

## 效能基準測試 {#benchmarking}

`verum bench` 與 `verum test` 相對應：它會探索 `src/`、`tests/`、`benches/` 底下的 `@bench` 函式，逐一編譯，並採用源自 Criterion 的預算驅動取樣慣例進行量測。

```bash
verum bench                                            # 預設值
verum bench --interp                                   # Tier 0
verum bench --filter hot_path                          # 過濾
verum bench --warm-up-time 0.5 --measurement-time 3.0  # 調整時間預算
verum bench --save-baseline main
verum bench --baseline main --noise-threshold 2.0      # 迴歸差異比較
verum bench --format json | tee target/bench/latest.json
```

每項基準測試會回報：

- **中位數（Median）**（主要指標）、**平均值（mean）**、**標準差（stddev）**、**最小值（min）**、**MAD**（中位數絕對偏差）。
- 中位數的 **95 % 自助法信賴區間（bootstrap CI）**（1,000 次重抽樣） —— 以 `±X%` 顯示，協助你判斷效能迴歸是真實變化還是雜訊。
- **Tukey 離群值界線**（1.5 × IQR 與 3 × IQR） —— 以計數回報（`N/M` 離群值對樣本數比例），而非靜默捨棄。

基準線（baseline）為存放在 `target/bench/` 底下的 JSON 檔案，且包含完整的樣本向量，方便你進行任意的離線分析。

迴歸偵測同時採用雜訊門檻與 95 % 信賴區間重疊判定 —— 若主要指標的變化小於門檻，**或**信賴區間有所重疊，系統會回報為 *noise*；唯有高於門檻且區間互不重疊的變化，才會標記為 *slower* 或 *faster*。

## 迴歸資料庫（PBT） {#regression-database-pbt}

當某個 `@property` 失敗時，產生該失敗的種子值（seed）會被儲存至 `target/test/pbt-regressions.json`。之後的每一次執行都會**優先重播這些種子**，再抽取新的種子。這帶來兩項實用的特性：

1. **偶發失敗不再偶發。** 命中特定種子的百萬分之一機率錯誤，在你修復它之前都會成為測試套件的永久固定成員。
2. **修復後自動修剪。** 當重播的種子如今能夠通過測試，代表其捕捉的缺陷已不存在 —— 該筆紀錄會自動從資料庫中移除。

每次失敗都會印出一行重播指令：

```text
replay: verum test --filter 'my_mod.prop' -Z test.property_seed=0x…
```

將該行複製貼上至終端機即可重現完全相同的失敗情境，完全無需翻查 Git 歷史。

## 專案組態（`verum.toml`） {#project-configuration-verum-toml}

與測試相關的組態鍵值：

```toml
[test]
parallel = true              # 以 rayon 執行緒池執行作用中的測試
timeout_secs = 30            # 0 = 無時間限制
deny_warnings = false        # 在逐測試建置期間啟用 -D warnings
coverage = false             # 為此專案永遠啟用覆蓋率

[codegen]
tier = "aot"                 # run/test/bench 的預設層級
```

完整資訊清單結構描述（schema）請參閱 **[參考 → `verum.toml`](/zh-tw/docs/reference/verum-toml)**。

## 功能總覽 {#capability-overview}

測試與基準測試執行器的功能層級摘要：

| 功能 | 提供能力 |
|------|----------|
| `@test`、`@test_case`、`@property` | 三種測試形態 —— 單一測試、參數化測試、隨機化測試 —— 全部由單一 CLI 驅動 |
| 擴充斷言 | `assert_approx_eq`、`assert_between`、`assert_is_sorted`、`assert_contains`，外加用於預期 panic 的 `catch_unwind` —— 每一項都會印出結構化診斷資訊，而非僅顯示 *「assertion failed」* |
| 屬性執行器 | Hedgehog 風格的整合式縮減、精化型別驅動的產生器、基於種子的重播、自動修剪的迴歸資料庫 |
| CI 整合 | JUnit XML、TAP v13、SARIF 2.1.0、NDJSON 輸出格式 —— 全數採用穩定結構描述 |
| 覆蓋率 | `verum test --coverage` 為 AOT 測試二進位檔插樁每函式進入計數器（僅限記憶體內；不匯出磁碟設定檔） |
| 基準測試架構 | Criterion 風格的時間預算、自助法 95 % 信賴區間、Tukey 離群值分類、基準線儲存／載入／差異比較 |
