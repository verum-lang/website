---
sidebar_position: 9
title: 屬性測試
description: "Verum 文件：屬性測試。"
locale: "zh-tw"
canonicalId: "tooling/property-testing"
canonicalSha256: "2f7b9043da9ce408"
slug: "/zh-tw/docs/tooling/property-testing"
---

# 基於屬性的測試 {#property-based-testing}

Verum 內建一流的基於屬性的測試（property-based testing）。只需為函式標上 `@property` 並指定具型別的參數，測試架構（harness）就會餵入隨機輸入——預設為 256 次（`[test].proptest_cases = 256`）——並在失敗時執行整合式縮減（integrated shrinking）。無需外部 crate，也無需繁瑣的 `Arbitrary` 樣板程式碼。精化型別同時可作為產生器規格：`Int{ it > 0 && it <= 100 }` 會自動在界限範圍內產生數值。

:::tip{title="本頁所有程式碼片段皆可通過 verum check"}
本頁中的範例皆使用 `verum check` 與 `verum test` 所支援的屬性、產生器與斷言（`@property`、`@property(runs = N, seed = 0x…)`、內建產生器、精化驅動的 `Int{…}` 界限，以及來自 `core.base.panic` 的斷言）。您可以將其中任何範例直接複製到 `tests/*.vr` 中執行。
:::

```verum
@property
fn addition_is_commutative(x: Int, y: Int) {
    assert_eq(x + y, y + x);
}
```

## 快速開始 {#quick-start}

在將測試提升為 `verum test` 下的隨機化 `@property` 測試之前，先直接在 `fn main()` 中驗證對合性質（involution property：`reverse(reverse(xs)) == xs`）：

```verum
fn reverse_list(xs: &List<Int>) -> List<Int> {
    let mut out: List<Int> = List.new();
    let mut i = xs.len();
    while i > 0 {
        i -= 1;
        out.push(xs[i]);
    }
    out
}

fn main() {
    // Involution property: reverse(reverse(xs)) == xs
    let xs = List.from([1, 2, 3, 4, 5]);
    let twice = reverse_list(&reverse_list(&xs));
    assert_eq(twice.len(), xs.len());
    for i in 0..xs.len() {
        assert_eq(twice[i], xs[i]);
    }
    print(f"property-testing ok: len={twice.len()}");
}
```

## 可執行的範例 {#a-working-example}

```verum
// tests/arith.vr

@property
fn sign_is_preserved_on_doubling(x: Int{ it != 0 }) {
    let doubled = x * 2;
    assert((x < 0) == (doubled < 0));
}

@property(runs = 10_000)
fn bytes_round_trip(b: Int{ 0 <= it && it <= 255 }) {
    assert_eq(decode_byte(encode_byte(b)), b);
}

@property
fn title_case_idempotent(s: Text) {
    let t1 = title_case(&s);
    let t2 = title_case(&t1);
    assert_eq(t1, t2);
}
```

執行這些測試：

```text
$ verum test --interp
running 3 tests (tier=interpret, parallel=false)
test arith.sign_is_preserved_on_doubling ... ok (0.24ms)
test arith.bytes_round_trip              ... ok (1.83ms)
test arith.title_case_idempotent         ... ok (0.52ms)
test result: ok. 3 passed; 0 failed; 0 ignored
```

`ok (N.NNms)` 顯示的耗時是所有 N 次反覆運算的累計牆上時鐘時間（而非單次反覆運算時間），與一般 `@test` 的顯示方式一致。

## 屬性的執行方式 {#how-a-property-is-run}

測試架構會反射函式參數的 AST 型別，為每個參數挑選對應的產生器，並在同一個行程（in-process）內驅動 VBC（Verum 位元組碼）直譯器：

```
@property discovered   →   read param types from AST
                       →   pick Generator per parameter
                       →   loop N times (default 256):
                             ├─  fresh SplitMix64 seed per iteration
                             ├─  sample each parameter independently
                             ├─  encode → VBC Value, call function
                             └─  catch Panic / AssertionFailed
                       →   on failure:
                             ├─  shrink (greedy, bounds-respecting)
                             ├─  print replay seed + minimal args
                             └─  record seed in target/test/pbt-regressions.json
```

屬性測試一律透過 Tier 0 直譯器執行，即使指定 `--aot` 亦然。每次反覆運算皆需進行行程內 `Value` 建構以注入引數，若使用原生二進位檔則必須每次反覆運算都重新啟動整個行程，其額外開銷會完全淹沒屬性測試所需的基準測試級效能。

## 支援的型別（產生器登錄表） {#supported-types-generator-registry}

| 型別 | 產生器 | 邊界案例偏重（Edge-case bias） |
|------|--------|-------------------------------|
| `Bool` | 公平硬幣（fair coin） | — |
| `Int`, `Int64`, `ISize` | 偏重較小數量級，呈指數向外分佈 | 15% 機率產生 `{0, 1, -1, MIN, MAX, 2, -2, 100, -100}` |
| `Int8`, `Int16`, `Int32`（及 `I8`, `I16`, `I32`） | 在有號位元寬度的精確範圍內均勻分佈 | — |
| `UInt8`/`Byte`, `UInt16`, `UInt32`（及 `U8`, `U16`, `U32`） | 在無號位元寬度的精確範圍內均勻分佈 | — |
| `UInt64`, `U64`, `USize`, `Nat` | 非負有號 64 位元範圍 `[0, 2^63 - 1]` | — |
| `Int{ lo <= it && it <= hi }`（或 `> 0`、`< N` 等） | 在界限內均勻分佈 | — |
| `Float`, `F32`, `F64` | IEEE 754 f64 | 15% 機率產生 `{±0, ±1, ±∞, NaN, MIN_POSITIVE, EPSILON, MAX, MIN}` |
| `Text` | 長度 ∈ `[0..32]`，80% 為可列印 ASCII，20% 為特殊字元（NUL、DEL、組合標記、CJK、emoji、補充平面字元） | 空字串是低成本的縮減目標 |
| `Ordering` | 在 `Less`、`Equal`、`Greater` 之間均勻分佈 | 朝 `Equal` 縮減 |
| `Unit` / `()` | 單位值 `()` | — |
| `Maybe<T>` | `None` 或 `Some(gen(T))` | 將 `Some(v)` 朝 `None` 縮減並縮減內部值 |
| `Result<T, E>` | `Ok(gen(T))` 或 `Err(gen(E))` | 縮減內部負載 |
| `List<T>` | 長度 ∈ `[0..8]`，元素來自 `gen(T)` | 移除元素、長度減半、縮減元素 |
| `(T1, T2, …)` | 依各分量產生器逐元素產生元組 | 獨立縮減每個位置 |
| `&T`, `&mut T`, `&checked T`, `&unsafe T`, `Heap<T>`, `Shared<T>` | 針對 `gen(T)` 的透明包裝器 | 繼承內部縮減行為 |

不在此登錄表內的型別（例如使用者自訂記錄或自訂和型別）會記錄一則警告，並退回使用單位值 `()`，而不會合成結構化欄位。

## 精化驅動的產生器 {#refinement-driven-generators}

Verum 的精化型別在型別層級描述有效的值域。PBT 測試架構會讀取這些述詞，並僅在界限範圍內產生資料——無需撰寫任何額外策略：

```verum
@property
fn tiny_positive(x: Int{ it > 0 && it <= 100 }) {
    // 每次呼叫都會收到 1 ≤ x ≤ 100，無一例外。
    assert(x * x >= 1);
}
```

在底層，`extract_bounds` 會走訪述詞 AST，並收集針對隱含繫結變數 `it` 的任何簡單整數比較。可辨識的形式如下：

| 形式 | 詮釋 |
|------|------|
| `it == N` | 精確相等 — 產生器每次皆輸出 `N` |
| `it < N`, `it <= N` | 上界 |
| `it > N`, `it >= N` | 下界 |
| `N < it`, `N <= it`, `N > it`, `N >= it` | 相同，反向表示 |
| `P1 && P2 && …` | 上述條件的交集 |

任何更複雜的形式（非 `it` 繫結、函式呼叫、Sigma 型別）皆會退回該基底型別的無界產生器。這是刻意為之的設計：Verum 的精化語法面是 PBT 測試架構能有效離散化範圍的超集合，而退回機制能維持行為的可預測性。

## 整合式縮減（Hedgehog 風格） {#integrated-shrinking-hedgehog-style}

當屬性失敗時，測試架構會執行貪婪式縮減（greedy shrinking）以找出最小反例。每個產生出來的值都攜帶自己的縮減配方，**包含**產生時所依據的界限——因此縮減永遠不會逸出精化值域：

- `Int { value, lo, hi }` 會透過折半與鄰近值朝 0 縮減，但會略過任何超出 `[lo, hi]` 範圍的候選值。
- `Text { value, max_len }` 會透過移除字元與長度減半來縮減，同時遵守 `max_len`。
- `Float(x)` 會依序朝 0、`trunc(x)`，接著 `x/2` 縮減。
- `Bool(true)` 會縮減為 `false`；`false` 已是最小單位。
- `Ordering` 會將 `Less` 與 `Greater` 縮減為 `Equal`。
- `Maybe<T>`、`Result<T, E>`、`List<T>` 與元組會進行結構化縮減（優先採用 `None` 或較短串列）並遞迴縮減內部數值。

縮減器會獨立走訪每個輸入位置，嘗試每個候選值，並接受第一個仍會導致失敗的候選值。當某個位置無法再縮減時便繼續下一個位置，每個失敗屬性最多執行固定預算 500 次縮減嘗試。

一個極端範例——刻意寫錯的恆等式：

```verum
@property
fn bogus(x: Int) {
    assert_eq(x + 1, x);    // 當 x != ∞ 時恆為假
}
```

首次執行會產生：

```text
test bogus ... FAILED (4ms)

failures:

  --- bogus ---
  property failed after 1 iterations
    seed: 0x22e0bfe6f2e1b043
    original: (-6305485829015946)
    shrunk: (0) [1 shrink steps]
    error: AssertionFailed { message: "assertion failed", pc: 15 }
    replay: verum test --filter 'bogus' -Z test.property_seed=0x22e0bfe6f2e1b043
```

測試架構僅用單一次縮減步驟，便將一個龐大的任意整數縮減為 `0`——仍會破壞該屬性的最小值。

## 確定性重播與回歸測試資料庫 {#deterministic-replay-the-regression-db}

每個失敗的種子碼（seed）都會被寫入 `target/test/pbt-regressions.json`：

```json
{
  "schema": "verum-pbt-regressions/v1",
  "entries": [
    {
      "test": "arith::bogus",
      "seed": "0x22e0bfe6f2e1b043",
      "first_seen": "2026-04-24T20:46:01.466413Z",
      "shrunk_input": "(0)"
    }
  ]
}
```

在之後每一次執行 `verum test` 時，這些種子碼會以 `pinned_seed = true, runs = 1` **優先重播**。這帶來三個效果：

1. **百萬分之一的失敗會成為永久紀錄。** 執行器一旦碰上壞掉的種子碼，該案例便會永遠留存——直到您修正該錯誤為止。
2. **修正後會自動清除。** 當重播的種子碼如今順利通過時，代表它曾捕捉到的錯誤已不復存在，該筆項目會立即從資料庫中移除。
3. **可安全提交至版本控制系統。** 該檔案體積小、人類可讀，且跨版本保持穩定（`schema: verum-pbt-regressions/v1`）。

建議將此資料庫納入版本控制。在新複製（clone）的環境中，您的 CI 會在開始隨機化之前先重新執行所有歷史失敗種子碼——讓測試套件*記住*過去曾發生過的錯誤。

## `@property` 屬性 {#the-property-attribute}

此屬性支援具名引數：

```verum
@property(runs = 10_000, seed = 0x0123456789abcdef)
fn thorough(x: Int) { ... }
```

| 鍵值 | 型別 | 預設值 | 意義 |
|-----|------|--------|------|
| `runs` | `Int` | `256` | 正數反覆運算次數。套用於該單一屬性的個別覆寫值（預設為 `[test].proptest_cases`）。 |
| `seed` | `Int` | 隨機 | 將執行固定為單一種子碼。設定後測試架構只會執行恰好一次反覆運算，使該屬性實際上等同於具有寫死輸入的 `@test`。用於 CI 回歸鎖定。 |

在屬性上加上 `@ignore` 即可像一般 `@test` 一樣略過它：

```verum
@ignore(reason = "slow on CI")
@property(runs = 1_000_000)
fn exhaustive(x: Int) { ... }
```

## 實用範例集 {#recipes}

### 編解碼器往返測試 {#encoder-decoder-round-trip}

```verum
@property
fn json_round_trip(v: Int) {
    let text = json.encode(v);
    let decoded = json.decode<Int>(&text).unwrap();
    assert_eq(decoded, v);
}
```

### 交換律、結合律與單位元素 {#commutativity-associativity-identities}

```verum
@property fn add_commutative(a: Int, b: Int) { assert_eq(a + b, b + a); }
@property fn add_associative(a: Int, b: Int, c: Int) { assert_eq((a + b) + c, a + (b + c)); }
@property fn add_identity(a: Int)                     { assert_eq(a + 0, a); }
```

### 對照參考模型測試 {#against-a-reference-model}

```verum
@property
fn my_sort_matches_stdlib(xs: List<Int>) {
    let mine = my_sort(&xs);
    let ref_ = xs.clone().sort();     // 標準程式庫 — 可信實作
    assert_eq(mine, ref_);
}
```

這種*「對照模型測試自己的程式碼」*風格能抓出單元測試容易遺漏的錯誤——模型涵蓋規格，產生器涵蓋輸入空間，而兩者的歧異就是錯誤所在。

### 有界資料 {#bounded-data}

```verum
@property
fn buffer_fits(len: Int{ 0 <= it && it <= 8192 }) {
    let buf = alloc_buffer(len);
    assert_eq(buf.len(), len);
}
```

精化界限產生器能保證我們只測試有效的大小範圍——完全不需要額外撰寫客製化的 `gen_len_in_range(0, 8192)` 輔助函式。

## 設計原理 {#design-rationale}

Verum 的 PBT 實作借鑑了數十年來既有研究的精華：

| 框架 | 借鑑之處 |
|------|----------|
| **QuickCheck**（Haskell, 2000） | 核心概念：屬性 + 隨機輸入 + 縮減。 |
| **Hypothesis**（Python） | 回歸資料庫、優先重播語意、邊界案例偏重、修正後自動清除。 |
| **Hedgehog**（Haskell/F#） | 整合式縮減——縮減邏輯是產生值的一部分，而非獨立的 `Shrink` typeclass。徹底消除了「縮減器與產生器狀態不一致」這類錯誤。 |
| **PropTest**（Rust） | 檔案型回歸資料庫慣例、雜訊門檻回歸偵測。 |
| **FastCheck**（JS） | 透過短字串重播——即我們的 `-Z test.property_seed=0x…` 重播旗標。 |

表格中的每一項都是 Verum 使用者*免費*獲得的能力：產生器子系統、回歸資料庫以及失敗重播的開發體驗，皆非外掛程式庫，而是直接內建於 `verum test` 之中。

## 注意事項與常見陷阱 {#gotchas}

- **PBT 執行器內部會停用直譯器的 1 億次運算上限。** 否則執行緊密內迴圈的基準測試或屬性測試便會觸發 Tier 0 安全限制。CLI 執行器會同時為 `verum bench` 與 `@property` 的執行解除此限制。
- **`@property` 一律使用直譯器。** 在 CLI 指定 `--aot` 並不會改變這點：原生二進位檔無法在不重新啟動行程的情況下接受每次反覆運算的引數注入。在同一份檔案中混用 `@property` 與 `@test` 完全沒問題——`@test` 會正常遵守 `--tier` 設定。
- **僅限 AST 可見的界限。** 帶有具名常數 `N` 的 `Int{ it > 0 && it <= N }` 只有在解析期間該常數被內嵌（inlined）時才會生效；否則測試架構會退回使用無界產生器。供 `@property` 使用的精化條件建議優先採用內嵌常值（inline literals）。
- **縮減是貪婪式的，未必是全域最佳解。** 對於非常龐大的輸入樹，貪婪式走訪可能會停在距離真正最小案例還差兩步縮減的區域最小值。每個失敗屬性的縮減預算固定為 500 次嘗試，且 `verum test` 不接受用來覆寫該值的 CLI 旗標。

## 相關文件 {#related}

- **[工具 → 測試](/zh-tw/docs/tooling/testing)** — 整體測試指南。
- **[語言 → 精化型別](/zh-tw/docs/language/refinement-types)** — 產生器所讀取的型別。
- **[參考 → 屬性登錄表](/zh-tw/docs/reference/attribute-registry)** — 包含 `@property` 在內的完整屬性語意。
- **[參考 → CLI 命令](/zh-tw/docs/reference/cli-commands)** — 所有 `verum test` 旗標。
