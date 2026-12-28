---
sidebar_position: 7
title: "測試最佳實務"
description: "Verum 文件：測試最佳實務。"
locale: "zh-tw"
canonicalId: "guides/testing-best-practices"
canonicalSha256: "adf314482f8984ee"
slug: "/zh-tw/docs/guides/testing-best-practices"
---

# 測試最佳實務 {#testing-best-practices}

一份撰寫可維護、快速且*值得信賴*的 Verum 測試套件的完整指南。此處的每一項建議都與測試執行器完全吻合——範例中展示的所有屬性、斷言與 CLI 旗標皆受到 `verum test` 與 `verum bench` 支援。

:::tip{title="以 verum 測試執行器為基礎"}
以下展示的所有斷言呼叫、屬性與 CLI 旗標，皆對應 `test.rs`、`property.rs` 與 `bench.rs` 中的執行器實作，以及 `core/base/panic.vr`。基於上下文系統的模擬（Mock）使用標準的 `provide` 繫結搭配使用者自訂的替身（Fake）實作。
:::

關於面向使用者的功能介面（指令、輸出格式、迴歸資料庫），請參閱 **[工具鏈 → 測試](/zh-tw/docs/tooling/testing)** 與 **[工具鏈 → 屬性測試](/zh-tw/docs/tooling/property-testing)**。本頁聚焦於*如何善用這些工具*。

## 快速開始 {#quick-start}

使用 Verum 內建的 `assert_eq` 與 `assert_ne` 函式，讓單元檢查保持確定性並採用表格驅動形式：

```verum
fn normalize_tag(raw: &Text) -> Text {
    raw.trim().to_lowercase()
}

fn main() {
    // Table-driven cases verify boundary inputs deterministically
    let cases = List.from([
        ("  Alpha ", "alpha"),
        ("BETA", "beta"),
        ("v1.0", "v1.0"),
    ]);
    for pair in &cases {
        assert_eq(normalize_tag(&pair.0), pair.1);
    }
    assert_ne(normalize_tag(&"alpha"), "beta");
    print(f"testing-bp ok: cases={cases.len()}");
}
```

## 重點摘要 {#tl-dr}

1. 只要函式接受帶型別的輸入，預設應優先使用 `@property` 而非 `@test`——由精化型別驅動的產生器提供免費的測試涵蓋率。
2. 每個測試路徑使用一個斷言；讓測試框架的逐測試回報機制告訴你哪一條路徑失敗。
3. 使用 `@ignore("…")` 標記慢速測試，而非將其註解掉——`--include-ignored` 可讓它們隨時維持可執行狀態。
4. 使用 `@test_case` 撰寫表格驅動測試；避免在單一測試中使用 `for` 迴圈——`[N]` 後綴能提供精確的失敗位址。
5. 浮點數比較務必使用 `assert_approx_eq`。永遠如此。
6. 將 `target/test/pbt-regressions.json` 提交至版本控制——它會將偶發失敗永久記錄下來，讓 CI 幫你防範每一次重演。
7. 預設層級之所以是 AOT 是有原因的：`--interp` 適合快速內部迴圈迭代，`--aot` 則用於驗證使用者實際執行的建置產物。
8. 在 CI 中優先使用 `--format junit`；人類閱讀則用 pretty 或 terse 格式。當需要客製化儀表板時再使用 JSON 格式。

## 命名、版面配置與作用域 {#naming-layout-scope}

### 檔案放置位置 {#where-files-live}

```
my_cog/
├── src/
│   └── lib.vr           # 正式環境程式碼
├── tests/
│   ├── arith.vr         # 每個高內聚領域一個 .vr 檔案
│   ├── parser.vr
│   └── fixtures/        # 黃金檔案、快照、JSON 測試夾具
└── verum.toml
```

`verum test` 會遞迴走訪 `tests/*.vr`。每個檔案皆獨立進行剖析與編譯。檔案的基本名稱會成為測試輸出中的模組標籤：`tests/arith.vr` → `arith::test_name`。

### 測試命名 {#naming-tests}

選擇讀起來像*關於系統的陳述*、而非*給測試執行器的指令*的名稱：

```verum
// 良好 — 讀起來像是一項陳述
@test fn empty_list_has_length_zero() { … }
@test fn cache_invalidates_on_write() { … }

// 避免 — 重述顯而易見的事
@test fn test_list() { … }
@test fn check_thing() { … }
```

將相關的陳述分組放在同一個檔案中。埋沒在一堆不相關測試裡的單一測試名稱，日後會很難尋找。

### 一個檔案專注於單一關注點 {#one-concern-per-file}

如果 `tests/parser.vr` 成長到超過約 20 個測試，且涵蓋了互不相干的關注點（例如語彙分析器＋剖析器＋AST 差異比對），請將其拆分。執行器是以檔案為粒度進行編譯的；較小的檔案在編輯後迭代得更快。

## 斷言 — 選擇合適的斷言 {#assertions-pick-the-right-one}

| 情境 | 斷言 |
|-----------|-----------|
| 布林述詞 | `assert(cond, "msg")` |
| `Eq` 型別的相等性檢查 | `assert_eq(left, right)` |
| 不相等檢查 | `assert_ne(a, b)` |
| 浮點數比較 | `assert_approx_eq(a, b, tol)` |
| 範圍檢查 | `assert_between(v, lo, hi)` |
| 遞增排序的 List | `assert_is_sorted(&xs)` |
| 成員檢查 | `assert_contains(&xs, &needle)` |
| 預期發生 panic | `catch_unwind(\|\| risky())`（來自 `core.base.panic`） |
| Optional/Result 成功 | `assert_some(opt)`, `assert_ok(res)` |
| Optional/Result 失敗 | `assert_none`, `assert_err` |

在 `assert_eq` 或 `assert_ne` 傳入第三個字串常值，可為失敗時提供針對該測試的專屬訊息。

### 浮點數比較 — 絕對不要犯的錯誤 {#float-comparison-the-one-bug-to-never-write}

```verum
// 錯誤。在 IEEE 754 中 0.1 + 0.2 != 0.3。此測試在真實 CPU 上會失敗。
@test fn add() { assert_eq(0.1 + 0.2, 0.3); }

// 正確。
@test fn add() { assert_approx_eq(0.1 + 0.2, 0.3, 1e-12); }
```

預設容差為 `1e-9`；請依據運算預期的誤差在每個測試中收緊或放寬。

### 自訂訊息 — 說明問題的原因，而非重複哪裡失敗 {#custom-messages-say-what-s-wrong-not-what-failed}

```verum
// 雜訊 — 斷言巨集本身就已經告訴我 X != Y 了
assert_eq(a, b, "values not equal");

// 有效訊號 — 我現在知道問題可能為何發生
assert_eq(a, b, f"after compaction we expected idempotent merge: {a} vs {b}");
```

## `@test` 與 `@property` — 決策樹 {#test-vs-property-a-decision-tree}

```
函式是否接受可對應至 PBT 產生器的型別化參數
（Bool、Int、精化 Int、Float、Text、Maybe、Result、List、Ordering、元組）？
├── 是
│   ├── 屬性是否為「對定義域 X 內的『所有』輸入，P 皆成立」？  →  @property
│   ├── 僅有少數特定案例？                                    →  @test_case（參數化）
│   └── 單一手動挑選的案例？                                  →  @test
└── 否（會改變狀態、I/O 密集、非同步、PBT 不支援的自訂型別）
    └── @test
```

**範例：**

```verum
// 關於所有整數的陳述 — @property
@property
fn add_commutes(a: Int, b: Int) {
    assert_eq(a + b, b + a);
}

// 手動挑選的邊界案例 — @test_case 接受純量字面值（Int、Float、Bool、Text）
@test
@test_case(0, 0, 0)
@test_case(1, 2, 3)
@test_case(9223372036854775807, 1, -9223372036854775808)   // Int.MAX + 1 會回繞為 Int.MIN
fn wrapping_add_cases(a: Int, b: Int, expected: Int) {
    assert_eq(a.wrapping_add(b), expected);
}

// 會改變狀態、無參數 — 一般 @test
@test
fn cache_grows_with_writes() {
    let mut c: LruCache<Text, Int> = LruCache.new(16);
    c.insert("a", 1);
    c.insert("b", 2);
    assert_eq(c.len(), 2);
}
```

## 屬性測試 — 針對縮減進行設計 {#property-tests-designing-for-shrinking}

測試框架會將每一個反例縮減（Shrink）至最小形式。為了獲得有用的縮減結果，撰寫屬性時應確保**更小的失敗輸入依然是合法輸入**：

```verum
// 良好 — 每個 Int 都是合法輸入，可自由縮減。
@property fn double_is_even(x: Int) { assert((x * 2) % 2 == 0); }

// 不良 — 該屬性僅對非空 List 觸發；由於提早 return，縮減器無法將 xs 縮減為 []，
// 因此失敗會停留在隨機數產生器抽出的任意長度，而非最小的失敗輸入。
@property fn first_unique(xs: List<Int>) {
    if xs.is_empty() { return; }
    let head = xs[0];
    assert_eq(xs.iter().filter(|x| *x == head).count(), 1);
}

// 良好 — 由分開的頭元素與尾列表建構非空列表，
// 讓每個產生的輸入皆合法，且 `tail` 能自由縮減至 []。
@property fn first_unique(head: Int, tail: List<Int>) {
    let mut xs = [head];
    for x in tail.iter() { xs.push(*x); }
    assert_eq(xs[0], head);
}
```

有疑問時，可將 `verum test --filter your_prop` 執行兩次，並查看迴歸資料庫中的種子（Seed）。若重複失敗皆縮減至相同的最小值，代表你的屬性設計良好。

### 選擇 `runs` 與 `seed` {#picking-runs-and-seed}

```verum
// 預設值 — 執行 `[test].proptest_cases`（預設為 256）。
@property fn fast(x: Int) { … }
```

在 `verum.toml` 中設定案例數量與決定性重播種子（`[test].proptest_cases` 與 `[test].property_seed = "0x..."`），或透過 CLI 覆寫（`-Z test.proptest_cases=10000`、`-Z test.property_seed=0xDEADBEEFCAFEBABE`）。（屬性引數處理器目前不會剖析 `@property(runs = ...)` 或 `@property(seed = ...)` 等逐測試具名引數，在執行期會被忽略。）

## `@test_case` — 正確編寫表格驅動測試 {#testcase-table-driven-tests-done-right}

每次 `@test_case` 呼叫都會產生一個 `name[N]` 測試。執行器會獨立回報每一個測試——失敗時可直接指向確切的那一列。

```verum
@test
@test_case("",        0)
@test_case("a",       1)
@test_case("ab",      2)
@test_case("abc",     3)
@test_case("ąść",     3)        // unicode — 計算字元數而非位元組數
@test_case("a\u{0301}", 2)      // 組合字元：a + 結合重音符號
fn char_count(s: Text, expected: Int) {
    assert_eq(s.chars().count(), expected);
}
```

輸出：

```text
test text::char_count[0] ... ok
test text::char_count[1] ... ok
test text::char_count[2] ... ok
test text::char_count[3] ... ok
test text::char_count[4] ... ok
test text::char_count[5] ... FAILED  ← 組合字元列
```

**反模式：在單一測試中使用 `for` 迴圈：**

```verum
@test
fn char_counts() {
    let cases = [("", 0), ("a", 1), ("ab", 2), ("ąść", 3)];
    for (s, expected) in &cases {
        assert_eq(s.chars().count(), *expected);
    }
}
```

第一次失敗就會中斷迴圈；在修好第一個問題之前，你無從得知後續各列的結果。使用 `@test_case` 時，每一列都會獨立執行，讓你一次看見完整的失敗面向。

## 忽略測試 — 留下明確紀錄 {#ignoring-tests-leave-a-paper-trail}

```verum
@test
@ignore("requires external platform fixture")
fn deletes_directory_recursively() { … }
```

執行包含已忽略測試在內的所有測試：
```bash
verum test --include-ignored
```

*僅*執行已忽略的測試（例如在分類處理不穩定測試清單時）：
```bash
verum test --ignored
```

`reason` 引數為選填的說明文字；請務必提供原因，讓被略過的測試保持自我文件化。

## 篩選、精確比對與 `--skip` 逃生艙口 {#filtering-exact-match-and-the-skip-escape-hatch}

```bash
# 子字串比對 — 快速但較寬鬆
verum test --filter parser

# 精確比對 — 當篩選條件太寬鬆時使用
verum test --filter "parser::handles_empty_input" --exact

# 反向篩選 — 排除子字串比對過度匹配的項目。可重複指定。
verum test --filter parser --skip slow_parse --skip wip_parser
```

篩選邏輯：
1. `--filter` 保留任何包含該字串的名稱（或搭配 `--exact` 進行精確比對）。
2. `--skip <PAT>` 移除任何剩餘名稱中包含 `PAT` 的項目。
3. `--ignored` / `--include-ignored` 進一步篩選啟用集合。

## 層級選擇 — 何時使用哪一層 {#tier-choice-when-to-use-which}

`verum test --interp`（Tier 0）：

| 適用情境 | 不適用情境 |
|------------|------------------|
| 開發期間的內部迴圈快速迭代 | 會執行子程序的整合測試 |
| 透過完整診斷資訊重現 `@property` 失敗 | 涵蓋率插樁（`--coverage` 針對 AOT 建置） |
| 大量呼叫 FFI 原語的測試 | 合併前的最終健全性檢查 |

`verum test --aot`（Tier 1，預設）：

| 適用情境 | 不適用情境 |
|------------|------------------|
| CI 閘道與獨立 SDK 驗證 | 快速本機回饋（LLVM 暖機成本顯著） |
| 與發行版本對等的原生驗證 | 除錯期間的單一測試重現 |
| 真實世界的效能斷言 | 互動式內部迴圈編輯 |

當 AOT 與直譯器的結果不一致時，該不一致本身*就是一個臭蟲*。請提交回報。

## 測試並行執行 {#test-parallelism}

在 `verum.toml` 中：

```toml
[test]
parallel     = true        # 預設：true（設為 false 可序列執行）
timeout_secs = 60          # 預設：60；0 = 單一測試無逾時限制
```

當 `parallel = true` 時，可透過 CLI 覆寫執行緒數（預設情況下，`--aot` 使用 2 個工作執行緒以限制並行 LLVM 記憶體用量，而 `--interp` 則使用主機 CPU 核心數）：

```bash
verum test --test-threads 4    # 上限設為 4 個工作執行緒
verum test --test-threads 1    # 即使設定了 [test].parallel 仍序列執行
```

預設已啟用並行執行（`parallel = true`），因此測試不應共享可變的全域狀態。如果某組測試套件依賴共享的外部狀態，請在 `verum.toml` 中設定 `parallel = false`（或傳入 `--test-threads 1`）並註明原因，以便在問題分類時能立即排除並行因素。

### 非同步測試 {#async-tests}

請注意，`verum test` 產生的測試框架包裝函式會以同步方式呼叫每個 `@test` 函式（`public fn {runner}() -> Int { {name}(); 0 }`），因此請透過同步測試包裝函式或本機執行期執行器明確驅動非同步邏輯，而不要預期 `@test` 會自動輪詢單純的 `async fn`；同時請明確斷言 `Result` 值（回傳 `()` 的 `@test` 無法使用 `?` 傳播錯誤）：

```verum
type ApiClient is protocol {
    fn get_profile(&self, id: Int) -> Result<Profile, Error>;
};

@test
fn fetches_user_profile() {
    let client = FakeApiClient.with_alice();
    let profile = assert_ok(client.get_profile(42));
    assert_eq(profile.name, "Alice");
}
```

需要模擬時鐘（Fake clock）或僅限測試的上下文？請參閱 **[實戰手冊 → 韌性模式](/zh-tw/docs/cookbook/resilience)** 中的模擬時鐘測試模式。

## CI 整合 {#ci-integration}

### GitHub Actions {#github-actions}

```yaml
- name: Run tests
  run: verum test --aot --format junit > results.xml
- name: Publish results
  if: always()
  uses: dorny/test-reporter@v1
  with:
    name: Verum tests
    path: results.xml
    reporter: java-junit
```

用於程式碼掃描 / SARIF：

```yaml
- run: verum test --aot --format sarif > results.sarif
- uses: github/codeql-action/upload-sarif@v3
  with:
    sarif_file: results.sarif
```

### GitLab {#gitlab}

```yaml
test:
  script:
    - verum test --aot --format junit > results.xml
  artifacts:
    reports:
      junit: results.xml
```

### 傳統／支援 TAP 的 CI（Jenkins、BuildKite 等） {#classic-tap-aware-ci-jenkins-buildkite-etc}

```bash
verum test --aot --format tap | tee results.tap | prove -e cat -
```

### 自訂儀表板（NDJSON） {#custom-dashboards-ndjson}

```bash
verum test --aot --format json \
  | jq -c 'select(.event == "test")' \
  > test-events.ndjson

verum bench --aot --format json > bench.json
```

JSON 結構描述（Schema）維持穩定，迴歸資料庫遵循 `verum-pbt-regressions/v1`，基準測試結果亦採用類似的結構描述。在 CI 中比較不同執行之間的差異，即可在迴歸進入主線前及早標記。

## 涵蓋率 {#coverage}

```bash
verum test --aot --coverage
```

`--coverage` 會為 AOT 測試二進位檔插樁每個函式的進入計數器陣列，並回報已插樁的函式數量。將這些計數器匯出為外部剖析格式（例如 `.profraw` / `llvm-cov`）的功能尚未實作；確切範圍請參閱 **[工具鏈 → 測試（涵蓋率）](/zh-tw/docs/tooling/testing#coverage)**。

### 應追蹤的指標 {#what-to-track}

評估測試徹底度時，請優先關注**分支涵蓋率**而非單純的行涵蓋率：只包含單一陳述式的 `match` 分支可能被一筆輸入涵蓋，卻仍隱藏著未經測試的分支。對於重視驗證的專案，請將分支測試與精化合約及 `@property` 產生器結合使用。

## 基準測試 — 何時、測什麼、如何測 {#benchmarking-when-what-how}

### 何時編寫 `@bench` {#when-to-write-a-bench}

- 該函式屬於熱路徑——它出現在 `--profile` 火焰圖中，或在你關心的基準測試中佔有可測量的比例。
- 該函式存在已知效能較差的替代方案，而你想證明其效能優勢（例如「字串串接比 Builder 慢 5 倍」）。
- 你想透過 CI 基準線檢查，防止特定熱路徑出現效能迴歸。

### 何時不該編寫 `@bench` {#when-not-to-write-a-bench}

- 該函式不是熱點。對非熱點做基準測試只是徒增雜訊。
- 變異數高到標頭顯示的 ±CI95 比你想偵測的迴歸幅度還寬。請先降低變異數。
- 該函式執行 I/O 或系統呼叫——這些操作會完全掩蓋函式主體中我們真正想測量的時間。微基準測試應專注於純計算。

### 慣例 {#conventions}

```verum
mount core.encoding.json;

const ITERS: Int = 10_000;       // 攤提每次迭代的額外開銷

@bench
fn parse_tiny_json() {
    let mut n: Int = 0;
    while n < ITERS {
        let _ = json.decode(&"42").unwrap();
        n = n + 1;
    }
}
```

挑選適當的 `ITERS`，使單次 `@bench` 呼叫的執行時間落在約 1–10 ms 之間。時間太短會讓計時器雜訊主導結果；太長則會拖慢「編輯—評測」的迭代週期。

對於直譯器模式的基準測試（`--interp`），測試框架會停用 1 億道 VBC（Verum 位元組碼）指令上限——請參閱 **[工具鏈 → 屬性測試](/zh-tw/docs/tooling/property-testing#gotchas)**。

### 基準線 {#baselines}

```bash
# 提交一份基準線，讓所有人都能與之比較差異
verum bench --aot --save-baseline main

# 修改完成後，與已儲存的基準線比較（人類可讀的差異輸出；
# 請注意 `--format json` 會抑制基準線比較輸出，且 `BenchResult`
# 不包含 `regressed` 欄位）
verum bench --aot --baseline main --noise-threshold 5.0
```

顯著性檢定：只有當 (a) 中位數變化超過雜訊閾值，**且** (b) 目前版本與基準線的 95% 信賴區間互不重疊時，才會將其標記為效能迴歸。兩項條件必須同時成立。

## 迴歸資料庫工作流程 {#regression-db-workflow}

請將 `target/test/pbt-regressions.json` 提交至版本控制（它是體積小巧且格式穩定的 JSON 檔案）。在全新 clone 上執行的 CI 會**優先**重新執行每一筆歷史上失敗過的種子，然後才產生新的隨機輸入——你的測試套件會*記住*過去的臭蟲。

當迴歸資料庫中的某個種子通過測試（代表該臭蟲已修復）時，該筆項目會自動移除。修復一個臭蟲＝資料庫少一列，無須手動維護。

如果在重構後資料庫變得過於龐大：
```bash
rm target/test/pbt-regressions.json   # 清除；將在下次失敗時重新產生
```

## 模擬與替身 {#mocks-and-fakes}

Verum 的上下文系統直接處理相依性注入。只要定義一個上下文的替身實作，並在測試期間透過 `provide` 繫結即可：

```verum
mount core.base.result.Error;
mount core.context.standard.{Database, QueryRow};

type Profile is { name: Text, age: Int };

implement Profile {
    fn from_row(row: &QueryRow) -> Result<Profile, Error> {
        let name = row.get_index(0)
            .ok_or_else(|| Error.new("missing name column"))?;
        let raw_age = row.get_index(1)
            .ok_or_else(|| Error.new("missing age column"))?;
        let age = raw_age.parse_int()
            .map_err(|e| Error.new(f"invalid age: {e}"))?;
        Result.Ok(Profile { name: name.clone(), age })
    }
}

// 正式環境
fn fetch_profile(id: UserId) -> Result<Profile, Error> using [Database] {
    let result = Database.query(
        "select name, age from users where id = ?",
        [f"{id}"],
    ).map_err(Error.new)?;
    let row = result.rows.first()
        .ok_or_else(|| Error.new(f"user {id} not found"))?;
    Profile.from_row(&row)
}

// 測試
@test
fn parses_full_profile() {
    let fake = FakeDatabase.with_rows([("alice", 30)]);
    provide Database = fake {
        let p = fetch_profile(UserId(1)).unwrap();
        assert_eq(p.name, "alice");
    }
}
```

具作用域的 `provide Database = fake { ... }` 區塊會在其主體期間繫結替身上下文，並在離開時恢復外層的提供者。此模式非常適合用於對 `using [Logger]`、`using [Clock]`、`using [Random]` 及類似上下文進行決定性測試。

## 常見反模式 {#common-anti-patterns}

### 測試＝將正式環境程式碼加上幾行 `assert` {#test-production-code-with-assert-sprinkled-in}

```verum
// 不良 — 耦合：這種與正式環境程式碼同步重寫的測試，無法抓出正式環境程式碼本身共有的臭蟲類型。
@test
fn bigsum() {
    let mut total: Int = 0;
    for x in &xs { total = total + x; }
    assert_eq(total, big_sum(&xs));
}
```

測試必須*獨立於*正式環境實作之外。請針對**模型**進行測試——亦即一個較慢但一目了然的參考實作、一組手動算出的預期值，或是一項數學不變量。如果你發現自己在測試裡重新實作正式環境邏輯，那你並沒有在進行測試。

### 在測試中使用休眠 {#sleeping-in-tests}

```verum
@test async fn flushes_eventually() {
    spawn_writer();
    sleep_ms(500);
    assert_eq(read_back(), expected);
}
```

`sleep` 是綁定於你當下機器負載狀況的隱藏競爭條件（Race condition）。請透過同步原語、附帶逾時的輪詢迴圈或模擬時鐘，將系統明確驅動至已知狀態後再檢查結果。

### 透過刪除來停用不穩定的測試 {#disabling-a-flaky-test-by-deletion}

不穩定的測試正是系統的預警金絲雀，千萬不要將它刪除。使用 `@ignore("requires external platform fixture")` 可讓該失敗在 `--list` 與 `--include-ignored` 執行時依然保持可見，同時不致破壞 CI。接著，*真正去修復那個臭蟲*。

### 將邏輯隱藏在測試輔助函式中 {#hiding-logic-in-a-test-helper}

```verum
fn make_request(...) { /* 60 行的前置設定 */ }

@test fn handles_redirect() { let r = make_request(…); assert_eq(r.status, 301); }
@test fn handles_404()      { let r = make_request(…); assert_eq(r.status, 404); }
```

輔助函式本身沒問題；有問題的是將分支邏輯隱藏在測試主體之外的輔助函式。如果 `make_request` 內部有自己的決策樹，上述測試實際上測的是輔助函式本身，而不是你的系統。

## 測試套件本身的效能提示 {#performance-tips-for-the-test-suite-itself}

- **每個測試檔案只編譯一次。** 執行器會自動處理這點；切勿僅為了呼叫單一輔助函式而 `mount` 龐大的遞移相依樹。
- **僅限 `--release` 的斷言**應放在 `@cfg(debug_assertions)` 中，而非測試裡。讓開發期間的測試保持快速。
- **大型測試夾具資料**應放在 `tests/fixtures/` 中，並以 `fs.read_to_string` 載入。切勿將長達一萬行的 JSON 常值直接貼進測試檔案——剖析器每次重新編譯都得為此付出代價。
- **將相關測試分組**，讓檔案只保留少量的匯入項目。20 個測試共享同一個掛載模組，編譯速度會比 20 個各自掛載一份副本的檔案快上許多。
- **適度設定 `[test].proptest_cases`。** 預設的 256 次案例對開發迴圈而言已經夠快；針對夜間 CI 可透過 `-Z test.proptest_cases=10000` 提高次數。

## 延伸閱讀 {#see-also}

- **[工具鏈 → 測試](/zh-tw/docs/tooling/testing)** — 旗標層級參考。
- **[工具鏈 → 屬性測試](/zh-tw/docs/tooling/property-testing)** — 屬性測試（PBT）深入探討。
- **[參考 → CLI 指令](/zh-tw/docs/reference/cli-commands#verum-test)** — 完整旗標清單。
- **[參考 → 屬性登錄表](/zh-tw/docs/reference/attribute-registry#testing)** — 完整屬性清單。
- **[參考 → verum.toml](/zh-tw/docs/reference/verum-toml)** — `[test]` 組態結構描述。
- **[從 Rust 遷移 → 測試](/zh-tw/docs/migrating/from-rust#testing)** — `cargo test` ↔ `verum test` 速查表。
