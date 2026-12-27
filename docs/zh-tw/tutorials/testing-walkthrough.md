---
sidebar_position: 12
title: "測試實戰導覽"
description: "Verum 文件：測試實戰導覽。"
locale: "zh-tw"
canonicalId: "tutorials/testing-walkthrough"
canonicalSha256: "25751323b195cc18"
slug: "/zh-tw/docs/tutorials/testing-walkthrough"
---

# 測試實戰導覽——從零到成熟的測試套件 {#testing-walkthrough-from-zero-to-a-mature-suite}

這是一份動手實作教學：我們將建立一個小型的文字工具套件（cog），並讓它的測試套件從單一的基礎斷言，一路成長為涵蓋性質測試（property-based testing）、參數化測試案例、迴歸鎖定、基準測試（benchmark）與 CI 輸出的完整套件。每段程式碼片段都能在隨附發行的 `verum` 執行檔上編譯通過——不含任何假想語法。

如果你想要查閱參考資料而非逐步實作，請直接前往 **[工具 → 測試](/zh-tw/docs/tooling/testing)**。

## 快速開始 {#quick-start}

在建立完整的 `verum test` 專案骨架之前，先執行一個自包含的文字工具檢查，展示具體斷言與冪等性（idempotence）性質：

```verum
fn slugify(input: &Text) -> Text {
    input.trim().to_lowercase().replace(" ", "-")
}

fn main() {
    assert_eq(slugify(&"  Hello Verum  "), "hello-verum");
    assert_eq(slugify(&"Quick Start"), "quick-start");
    // Idempotence property: slugify(slugify(s)) == slugify(s)
    let once = slugify(&"Refinement Types");
    assert_eq(slugify(&once), once);
    print(f"testing-walkthrough ok: {once}");
}
```

## 環境建置 {#setup}

```bash
verum new tx --lib --profile application
cd tx
```

我們將建立一個小型的文字處理程式庫：`reverse`、`is_palindrome`、`title_case`。將 `src/lib.vr` 替換為以下內容：

```verum
// src/lib.vr
public fn reverse(s: &Text) -> Text {
    let mut chars: List<Char> = [];
    for c in s.chars() {
        chars.push(c);
    }
    chars.reverse();
    let mut out = Text.with_capacity(s.len());
    for c in chars.iter() {
        out.push(*c);
    }
    out
}

public fn is_palindrome(s: &Text) -> Bool {
    let r = reverse(s);
    *s == r
}

public fn title_case(s: &Text) -> Text {
    let mut out = Text.new();
    let mut start_of_word = true;
    for c in s.chars() {
        if c.is_whitespace() {
            out.push(c);
            start_of_word = true;
        } else if start_of_word && !c.is_uppercase() {
            out.push(c.to_uppercase());
            start_of_word = false;
        } else {
            out.push(c.to_lowercase());
            start_of_word = false;
        }
    }
    out
}
```

請注意藏在 `title_case` 中的細微臭蟲：我們原本想跳過對已經大寫的字元再轉大寫，結果反而讓這些字元落入 `else` 分支而被轉成小寫。步驟 4 將讓性質測試自動找出並縮減（shrink）這個錯誤案例。

在加入我們的測試檔案之前，請先移除自動產生的 `tests/lib_test.vr`。

## 步驟 1 —— 第一個 `@test` {#step-1-the-first-test}

建立 `tests/reverse.vr`：

```verum
// tests/reverse.vr
mount tx.lib.{reverse};

@test
fn reverse_hello() {
    assert_eq(reverse(&"hello"), "olleh");
}
```

執行測試：

```bash
$ verum test
     Testing tx v0.1.0 (aot)

running 1 test (tier=aot, threads=2)
test reverse::reverse_hello ... ok

test result: ok. 1 passed; 0 failed; 0 ignored; 1 total
```

有兩件事需要注意：

- 測試執行器因為 `@test` 屬性而找到 `reverse_hello`，並將其命名為 `reverse::reverse_hello`（`檔案::函式`）。
- 預設的 AOT 層級會為每個測試檔案編譯出原生執行檔。若想在開發迴圈中快速迭代，請使用 `--interp`：

```bash
$ verum test --interp
test reverse::reverse_hello ... ok
```

## 步驟 2 —— 使用 `@test_case` 撰寫多個案例 {#step-2-many-cases-with-testcase}

我們大可以把 `reverse_world`、`reverse_empty` 等寫成各自獨立的函式。更好的做法是：在同一個函式上疊加多個 `@test_case`，讓執行器自動展開它們。

```verum
@test
@test_case("",        "")
@test_case("a",       "a")
@test_case("ab",      "ba")
@test_case("hello",   "olleh")
@test_case("racecar", "racecar")
fn reverse_table(input: Text, expected: Text) {
    assert_eq(reverse(&input), expected);
}
```

每個案例都會成為獨立的測試名稱：

```text
test reverse::reverse_table[0] ... ok
test reverse::reverse_table[1] ... ok
test reverse::reverse_table[2] ... ok
test reverse::reverse_table[3] ... ok
test reverse::reverse_table[4] ... ok
```

如果第 3 列失敗，你會看到 `reverse::reverse_table[3] ... FAILED`——不必閱讀失敗訊息就能立刻知道是哪一列壞掉。相較之下，把所有案例塞進一個大 `for` 迴圈的反模式，只要第一筆失敗就會中斷迴圈，掩蓋後續每一列的結果。

透過精確字串比對即可篩選並單獨執行某一列：

```bash
verum test --filter "reverse::reverse_table[3]" --exact
```

## 步驟 3 —— 第一個性質測試 {#step-3-the-first-property-test}

我們注意到「對每一個 `Text` 而言，`reverse(reverse(x)) == x`」。這正是一項性質——讓測試框架自動產生隨機輸入（預設為 256 筆，可透過 `verum.toml` 中的 `[test].proptest_cases` 設定）：

```verum
mount tx.lib.{reverse};

@property
fn reverse_is_involutive(s: Text) {
    assert_eq(reverse(&reverse(&s)), s);
}
```

```bash
$ verum test --interp --filter reverse_is_involutive
test reverse::reverse_is_involutive ... ok
```

測試框架會從 `Text` 產生器生成隨機字串（包含 ASCII 可列印字元以及多位元組 Unicode 碼點）。

如果你想進行更徹底的探索：

```verum
@property(runs = 10_000)
fn reverse_is_involutive(s: Text) {
    assert_eq(reverse(&reverse(&s)), s);
}
```

## 步驟 4 —— 用 PBT 找出臭蟲 {#step-4-find-a-bug-with-pbt}

現在測試 `is_palindrome` 與 `title_case`。建立 `tests/props.vr`：

```verum
// tests/props.vr
mount tx.lib.{reverse, is_palindrome, title_case};

@property
fn palindrome_after_reverse(s: Text) {
    if is_palindrome(&s) {
        assert_eq(reverse(&s), s);
    }
}

@property
fn title_case_idempotent(s: Text) {
    let t1 = title_case(&s);
    let t2 = title_case(&t1);
    assert_eq(t1, t2);
}
```

執行測試：

```bash
$ verum test --interp
     Testing tx v0.1.0 (interpret)

running 9 tests (tier=interpret, threads=16)
test reverse::reverse_hello                   ... ok
test reverse::reverse_table[0]                ... ok
test reverse::reverse_table[1]                ... ok
test reverse::reverse_table[2]                ... ok
test reverse::reverse_table[3]                ... ok
test reverse::reverse_table[4]                ... ok
test reverse::reverse_is_involutive           ... ok
test props::palindrome_after_reverse          ... ok
test props::title_case_idempotent             ... FAILED

failures:

  --- props::title_case_idempotent ---
  property failed after 4 iterations
  seed: 0x81940c8c2cace531
  original: ("c6 2A1.l`G(QmXVI")
  shrunk: ("c") [9 shrink steps]
  error: AssertionFailed { message: "assertion failed: left != right\n  left:  C6 2a1.l`g(qmxvi\n  right: c6 2a1.l`g(qmxvi", ... }
  replay: verum test --exact --filter 'props::title_case_idempotent' -Z test.property_seed=0x81940c8c2cace531

test result: FAILED. 8 passed; 1 failed; 0 ignored; 9 total
```

測試框架執行了以下動作：

1. 持續抽取隨機字串，直到某個輸入破壞了該性質（第 4 次迭代）。
2. 將 16 個字元的失敗輸入縮減（shrink）為單一字元 `("c")`。
3. 將隨機種子（seed）儲存在 `target/test/pbt-regressions.json`。
4. 印出一行即可重播的指令。

檢視已儲存的種子：

```bash
$ cat target/test/pbt-regressions.json
{
  "schema": "verum-pbt-regressions/v1",
  "entries": [
    {
      "test": "props::title_case_idempotent",
      "seed": "0x81940c8c2cace531",
      "first_seen": "2026-01-15T08:11:33+00:00",
      "shrunk_input": "(\"c\")"
    }
  ]
}
```

將這個檔案提交進版本庫。從今以後每次 CI 執行都會**優先重播這個種子**；若該臭蟲未來復發，你的測試套件會立刻捕捉到它。

## 步驟 5 —— 修復臭蟲並觀察資料庫自動修剪 {#step-5-fix-the-bug-watch-the-db-prune}

縮減後的輸入 `("c")` 立刻揭露了缺陷所在：第 1 輪將 `"c"` 轉成 `"C"`，而在第 2 輪時 `start_of_word && !c.is_uppercase()` 為 `false`，因此 `else` 分支就把 `"C"` 又轉回小寫 `"c"`。修正 `src/lib.vr` 中的 `title_case`：

```verum
public fn title_case(s: &Text) -> Text {
    let mut out = Text.new();
    let mut start_of_word = true;
    for c in s.chars() {
        if c.is_whitespace() {
            out.push(c);
            start_of_word = true;
        } else if start_of_word {
            out.push(c.to_uppercase());
            start_of_word = false;
        } else {
            out.push(c.to_lowercase());
        }
    }
    out
}
```

重新執行：

```bash
$ verum test --interp --filter title_case
test props::title_case_idempotent ... ok
```

系統先重播了迴歸資料庫中的種子（依然固定使用該失敗種子），修復後的程式碼通過測試，而該筆紀錄隨即被**自動修剪**：

```bash
$ cat target/test/pbt-regressions.json
{ "schema": "verum-pbt-regressions/v1", "entries": [] }
```

這個資料庫只會保留*目前仍失敗*的種子。修復臭蟲後不需要任何手動維護。

## 步驟 6 —— 以精化型別驅動的有界產生器 {#step-6-bounded-refinement-driven-generators}

加入一個長度檢查測試：

```verum
@property
fn reverse_preserves_length(s: Text) {
    assert_eq(reverse(&s).len(), s.len());
}
```

這已經很簡潔了。但假設你想測試一個*要求*輸入值必須很小的函式，精化型別會直接引導產生器：

```verum
fn fast_path_only(n: Int{ it >= 1 && it <= 64 }) -> Int {
    // 針對小數值 n 手動最佳化；邊界由型別檢查保證。
    n * n
}

@property
fn small_squares_in_bound(n: Int{ it >= 1 && it <= 64 }) {
    let y = fast_path_only(n);
    assert_between(y, 1, 4096);
}
```

產生器會讀取 `Int{ it >= 1 && it <= 64 }` 並產出該範圍內的數值；縮減器同樣會維持在該範圍內。零樣板程式碼。

## 步驟 7 —— 使用 `seed` 鎖定迴歸案例 {#step-7-locking-down-a-regression-with-seed}

假設首字大寫的臭蟲在某次重構中又重新出現。修復之後，你希望將那個*精確*的歷史種子永遠寫死在測試套件中：

```verum
// 迴歸測試 —— title_case 中單字首字元轉大寫
@property(seed = 0x81940c8c2cace531)
fn title_case_idempotent_regression(s: Text) {
    let t1 = title_case(&s);
    let t2 = title_case(&t1);
    assert_eq(t1, t2);
}
```

設定 `seed` 之後，測試框架會以該種子*精確執行一次迭代*。它實質上就是一個附帶具名歷史輸入的 `@test`。

## 步驟 8 —— 有意識地選擇執行層級 {#step-8-pick-a-tier-on-purpose}

預設層級為 AOT。開發期間使用 `--interp` 取得快速回饋，CI 建置則使用 `--aot`：

```bash
verum test --interp                       # 開發迴圈
verum test --interp --filter title_case   # 聚焦於單一區域
verum test --aot                          # 合併前基本檢查
verum test --aot --coverage               # 檢測每個函式的進入計數器
```

`--coverage` 會為 AOT 測試二進位檔加上每個函式的進入計數器檢測，並回報已檢測的函式數量（匯出至 `.profraw` / `llvm-cov` 等外部格式的功能尚未實作）。無論 `--tier` 為何，性質測試**永遠**透過直譯器執行——請參閱 **[工具 → 性質測試](/zh-tw/docs/tooling/property-testing#how-a-property-is-run)**。

## 步驟 9 —— 串接至 CI {#step-9-wire-it-into-ci}

```yaml
# .github/workflows/test.yml
name: tests
on: [push, pull_request]
jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: verum-lang/setup-verum@v1
      - run: verum test --aot --format junit > target/test/results.xml
      - uses: dorny/test-reporter@v1
        if: always()
        with:
          name: Verum tests
          path: target/test/results.xml
          reporter: java-junit
```

若要使用 Code Scanning（讓失敗直接行內顯示於 PR 差異上）：

```yaml
      - run: verum test --aot --format sarif > results.sarif
      - uses: github/codeql-action/upload-sarif@v3
        with: { sarif_file: results.sarif }
```

針對支援 TAP 的基礎設施：

```bash
verum test --aot --format tap | prove -e cat -
```

別忘了提交 `target/test/pbt-regressions.json`——這是一個小巧的 JSON 檔案，能將歷史上每次 PBT 失敗永遠鎖定在測試套件中。

## 步驟 10 —— 撰寫基準測試 {#step-10-write-a-benchmark}

若要量測 `reverse` 的成本，請在相同輸入上反覆執行並比較變更前後的結果。`verum bench` 會在暖機（warm-up）與量測階段中反覆呼叫每個無參數的 `@bench` 函式：

```verum
// benches/reverse_bench.vr
mount tx.lib.{reverse};

const ITERS: Int = 10_000;

@bench
fn reverse_short() {
    let mut n: Int = 0;
    while n < ITERS {
        let _ = reverse(&"hello");
        n = n + 1;
    }
}

@bench
fn reverse_long() {
    let mut n: Int = 0;
    while n < ITERS {
        let _ = reverse(&"a long enough string that the inner loop dominates");
        n = n + 1;
    }
}
```

```bash
$ verum bench --aot --warm-up-time 0.5 --measurement-time 1.5
```

在最佳化之前先儲存基準線（baseline）：

```bash
verum bench --aot --save-baseline pre-opt
```

修改完成後，與基準線進行比對：

```bash
verum bench --aot --baseline pre-opt --noise-threshold 5.0
```

只有在效能變化超過 5% **且**目前結果與基準線的 95% 信賴區間互不重疊時，測試框架才會回報效能退化——必須同時滿足這兩項條件，因此單次受雜訊干擾的執行不會觸發誤報。

## 步驟 11 —— 除錯特定失敗 {#step-11-debugging-a-specific-failure}

每次失敗時印出的種子讓除錯只需一行指令：

```bash
verum test --exact --filter 'props::title_case_idempotent' \
  -Z test.property_seed=0x81940c8c2cace531
```

透過互動式直譯器更進一步——印出中間值、縮小問題範圍：

```verum
@property(seed = 0x81940c8c2cace531)
fn title_case_idempotent_repro(s: Text) {
    let t1 = title_case(&s);
    print(f"first pass: {t1:?}");          // 單次迭代 -> 可安全印出
    let t2 = title_case(&t1);
    print(f"second pass: {t2:?}");
    assert_eq(t1, t2);
}
```

```bash
verum test --interp --filter repro --nocapture
```

`--nocapture` 會讓輸出訊息直接顯示在你的終端機上。

## 步驟 12 —— 常用指令速查表 {#step-12-summary-of-muscle-memory}

| 任務 | 指令 |
|------|---------|
| 快速本機回饋 | `verum test --interp` |
| 只跑單一測試 | `verum test --interp --filter foo` |
| 重播單一性質失敗 | `verum test --exact --filter 'suite::test' -Z test.property_seed=0x…` |
| 合併前檢查 | `verum test --aot` |
| 列出探索到的測試 | `verum test --list` |
| 只執行已忽略的測試 | `verum test --ignored` |
| 執行包含已忽略在內的所有測試 | `verum test --include-ignored` |
| CI：JUnit | `verum test --aot --format junit > results.xml` |
| CI：SARIF | `verum test --aot --format sarif > results.sarif` |
| 覆蓋率 | `verum test --aot --coverage` |
| 儲存基準測試基準線 | `verum bench --aot --save-baseline main` |
| 與基準線比對差異 | `verum bench --aot --baseline main` |

## 下一步 {#what-next}

- **[工具 → 測試](/zh-tw/docs/tooling/testing)** —— 完整參考手冊。
- **[工具 → 性質測試](/zh-tw/docs/tooling/property-testing)** —— 深入探討產生器與縮減器。
- **[指南 → 測試最佳實務](/zh-tw/docs/guides/testing-best-practices)** —— 設計慣例與反模式。
- **[參考 → CLI 指令](/zh-tw/docs/reference/cli-commands#verum-test)** —— 所有命令列旗標。
- **[參考 → 屬性登錄表](/zh-tw/docs/reference/attribute-registry#testing)** —— 所有屬性。
