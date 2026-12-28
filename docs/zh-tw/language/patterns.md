---
sidebar_position: 9
title: 模式
description: "Verum 文件：模式。"
locale: "zh-tw"
canonicalId: "language/patterns"
canonicalSha256: "f0e48fd72746ec25"
slug: "/zh-tw/docs/language/patterns"
---

# 模式 {#patterns}

模式（Patterns）會出現在 `match` 分支、`let` 繫結、函式參數、`if let`、`while let` 與 `for` 之中。

## 簡單模式 {#simple-patterns}

| 模式 | 匹配對象 |
|------|----------|
| `42`, `"str"`, `true`, `'c'` | 確切的字面值 |
| `x`, `name` | 繫結該值 |
| `_` | 任意值，不進行繫結 |
| `..` | 其餘部分（用於元組／陣列／記錄） |
| `mut x` | 繫結並標記為可變 |
| `ref x` | 不可變借用所匹配的值 |
| `ref mut x` | 可變借用所匹配的值 |

## 借用變體酬載 {#borrowing-variant-payloads}

請依據您需要檢視還是修改原始值，來選擇 `match` 的輸入。匹配 `&value` 會不可變借用其酬載（payloads）；匹配 `&mut value` 則會可變借用其酬載。在可變酬載繫結上呼叫方法會更新原始酬載，即使該變體位於記錄欄位中亦同。

酬載參考也可以作為 `match` 的結果。在模式的作用域結束後，它仍會繼續借用其來源：只要該參考仍然存活，原始變體便無法被替換。每個到達接續點（continuation）的分支都會貢獻其可能的來源；從函式直接回傳的分支則不會在那裡貢獻結果。回傳區域儲存空間的參考並不會延長該儲存空間的生命週期。

部分借用會保守地保留至其外圍區塊結束。若後續程式碼需要在檢視後修改原始值，請使用回傳擁有值（owned result）的區塊。

```verum
fn main() {
    let mut description: Maybe<Text> = Maybe.Some("A cog");
    match &mut description {
        Maybe.Some(text) => text.push_str(&" for image processing"),
        Maybe.None => {},
    }
    match description {
        Maybe.Some(text) => assert_eq(text, "A cog for image processing"),
        Maybe.None => panic("expected a description"),
    }
}
```

明確的 `ref mut` 模式可借用單一酬載欄位。這同時適用於元組變體與具名欄位變體。透過 `*binding = value` 即可經由該參考進行指派：

```verum
type Counter is Value { amount: Int, untouched: Int } | Empty;

fn main() {
    let mut counter = Counter.Value { amount: 1, untouched: 7 };
    match counter {
        Counter.Value { amount: ref mut value, .. } => { *value = *value + 2; },
        Counter.Empty => {},
    }
    match counter {
        Counter.Value { amount, untouched } => {
            assert_eq(amount, 3);
            assert_eq(untouched, 7);
        },
        Counter.Empty => panic("expected a counter"),
    }
}
```

`mut binding` 會讓區域繫結本身變成可重新指派；它並不會要求對原始欄位進行可變借用。當變更必須寫回原始值時，請使用 `ref mut` 或可變的 `match` 輸入。不可變借用不允許進行修改。上述範例皆可透過直譯器執行。

## 元組與陣列 {#tuples-and-arrays}

```verum
match point {
    (0, 0)       => "origin",
    (0, _)       => "on y-axis",
    (_, 0)       => "on x-axis",
    (x, y) if x == y => "diagonal",
    _            => "elsewhere",
}

match items {
    []             => "empty",
    [only]         => f"one: {only}",
    [first, ..]    => f"first is {first}",
    [first, .., last] => f"{first}..{last}",
}
```

## 記錄 {#records}

```verum
match user {
    User { age: 0..18, .. }           => "minor",
    User { email, age: 18..=120, .. } => f"adult: {email}",
    User { .. }                       => "other",
}

// 亦支援欄位簡寫語法
let User { id, email, .. } = user;
```

## 變體 {#variants}

```verum
match shape {
    Shape.Circle   { radius }       => 3.14 * radius * radius,
    Shape.Square   { side }         => side * side,
    Shape.Triangle (a, b, c)        => heron(a, b, c),
}
```

## 範圍 {#ranges}

```verum
match code {
    0..100     => "low",
    100..=999  => "mid",
    _          => "high",
}
```

`..` 為排除上界；`..=` 為包含上界。

## 或模式（Or-patterns） {#or-patterns}

```verum
match event {
    Key.Up | Key.W     => move_up(),
    Key.Down | Key.S   => move_down(),
    Key.Q | Key.Escape => quit(),
    _ => (),
}
```

## 且模式（And-patterns） {#and-patterns}

`&` 要求每一個組成模式都必須匹配。繫結並不會移除另一個組成模式的限制條件：

```verum
fn small_positive(value: Int) -> Int {
    match value {
        (n & 1..100) => n,
        _ => 0,
    }
}
```

## 守衛條件（Guards） {#guards}

守衛條件（guard）是在模式匹配成功後求值的布林條件：

```verum
fn sign(value: Int) -> Int {
    match value {
        n if n < 0 => -1,
        0 => 0,
        _ => 1,
    }
}
```

條件式分支不提供無條件的涵蓋度。一般原始碼檢查器不會自動證明任意的守衛運算式：即使是數學上互補的條件，除非其涵蓋度能由受支援的證明路徑獨立確立，否則仍需要一個無條件的涵蓋分支。

## 涵蓋度檢查 {#coverage-checking}

編譯器會針對標註與推斷運算式中的布林、和型別、`Int` 與 `Float` 進行涵蓋度檢查。`Int` 範圍會在完整的 64 位元有號整數域上檢查，並精確區分包含與排除端點。例如，以下分割不需萬用字元：

```verum
fn side(value: Int) -> Int {
    match value {
        ..0 => -1,
        0.. => 1,
    }
}
```

整數精化可限縮必須涵蓋的值域。原始碼檢查器能辨識宣告主體與整數字面值之間以 `&&`、`||` 和 `!` 組合的比較運算（包含巢狀精化）：

```verum
fn bounded(value: Int{it >= 0 && it <= 100}) -> Int {
    match value {
        0..=100 => value + 1,
    }
}
```

不受支援的述詞不會確立更窄的值域，也不會作為反例的依據。例如，當涵蓋度檢查器無法確定模數約束的可容許值時，便需要無條件的涵蓋分支。僅檢查範圍內的少數幾個值，永遠不足以確立整個範圍的涵蓋度。

`Float` 字面值模式採用 IEEE 相等性。請務必包含備援分支：`NaN` 不等於任何浮點數字面值。或模式會合併涵蓋範圍；且模式則會取交集。

已確立的遺漏情況會產生 `E0601`。當條件式分支使涵蓋度無法確立時，診斷訊息會明確指出**涵蓋度未確立（coverage is not established）**；它不會將未經證明的候選值呈現為反例。Studio 與 LSP 皆保留此區別。

涵蓋度分析對於所有複合模式並非完全完備。某些巢狀記錄、陣列、型別測試與視圖模式在無法確立涵蓋度時會產生 `W0601`。此警告並不保證全域窮舉性。若執行時期沒有任何分支匹配，直譯器會回報非窮舉匹配（non-exhaustive match），而不會無條件執行最後一個分支。

## 型別測試 {#type-tests}

```verum
match value {
    x is Int   => process_int(x),
    x is Text  => process_text(x),
    _          => reject(),
}
```

`x is T` 是一種模式，能匹配執行時期型別為 `T` 的值並限縮該繫結的型別。它也可以作為布林述詞運算式使用：

```verum
if value is Maybe.Some(x) && x > 0 { ... }
```

## 參考模式 {#reference-patterns}

```verum
match &pair {
    &(a, b)      => ...,     // 解參考後再解構
    &(ref a, _)  => ...,     // 將 `a` 保留為參考
}
```

## 主動模式（Active patterns） {#active-patterns}

主動模式是具名且由使用者自訂的模式匹配器，分為兩種形式：

### 完全模式（布林回傳） {#total-boolean-return}

```verum
fn is_even(n: Int) -> Bool { n % 2 == 0 }
pattern Even(n: Int) -> Bool = is_even(n);

match n {
    Even()  => "even",
    _       => "odd",
}
```

### 部分模式（`Maybe` 回傳 — 擷取值） {#partial-maybe-return-extracts-a-value}

```verum
fn parse_int(s: Text) -> Maybe<Int> { ... }
pattern ParseInt(s: Text) -> Maybe<Int> = parse_int(s);

match input {
    ParseInt()(n) => f"got {n}",
    _             => "not a number",
}
```

## 其餘項目（Rest） {#rest}

`..` 會略過欄位或元素：

```verum
let Point { x, .. } = p;              // 忽略其他欄位
let [first, .., last] = xs;           // 取得首尾，忽略中間元素
match tuple { (a, _, _, d) => ..., }  // 依位置匹配（適用於元組）
```

## 窮舉性檢查 {#exhaustiveness}

`match` 運算式會針對 `Bool`、和型別（`Variant`）、`Int` 與 `Float`（包含參考與可辨識的整數精化）進行涵蓋度檢查。遺漏的情況會產生 `E0601`；無法確立完整矩陣涵蓋度的複雜巢狀模式則會發出 `W0601`（請參閱[涵蓋度檢查](#coverage-checking)）。

### 如何判定窮舉性 {#how-exhaustiveness-is-decided}

每個分支會成為涵蓋度矩陣中的一列；每一欄則對應被檢視值（scrutinee）的一個組成部分。演算法會詢問兩個問題：

1. **每個值是否都可到達？** — 針對被檢視型別的每個建構子，檢查是否有某一列涵蓋它。遺漏的建構子會產生 `E0601`。
2. **每個分支是否都有用？** — 較後面的列只有在能匹配到前面所有列都未匹配的項目時，才算是*有用的（useful）*。多餘的列會產生 `W0602 unreachable pattern`。

每種模式的涵蓋度處理方式如下：

| 模式種類 | 處理方式 |
|----------|----------|
| 萬用字元／識別字 | 涵蓋所有情況（終止分析） |
| 字面值 | 恰好涵蓋單一值 |
| 變體／記錄／元組 | 遞迴：積（product）或和（sum）分解 |
| 範圍 | 區間算術 — 偵測缺口與重疊 |
| Or | 選項聯集 |
| And | 保守交集（比任一側更為嚴格） |
| Guard | **保守處理** — 視為*可能失敗* |
| 主動模式（`Bool`） | 保守處理，如同守衛條件 |
| 主動模式（`Maybe<T>`） | 建構子匹配，如同 `Some/None` |
| 主動模式（回傳變體） | 對回傳變體進行完整窮舉性檢查 |
| 型別測試（`x is T`） | 涵蓋受測型別的各個變體 |
| 串流 | 空串流（Nil）／單一元素／兩個以上元素的情況 |

### 守衛條件預設不證明窮舉性 {#guards-never-prove-exhaustiveness-by-default}

由於守衛條件可能求值為 false，因此所有分支都帶有守衛條件的 `match` **並不**具窮舉性：

```verum
match n {
    x if x > 0 => positive(),
    x if x < 0 => negative(),
    // E0601: `0` 未被涵蓋 — 當 x == 0 時兩個守衛條件皆為 false
}
```

請加入一個無守衛的分支（`0 => zero()` 或 `_ => other()`）來閉合該 `match`。

### 使用 SMT 驗證守衛條件 {#guard-verification-with-smt}

當 SMT 守衛驗證已啟用時，透過 `@verify(formal)` 即可選擇啟用布林與算術守衛條件的形式化 SMT 驗證：

```verum
@verify(formal)
fn classify(n: Int) -> Text {
    match n {
        x if x > 0   => "pos",
        x if x < 0   => "neg",
        x if x == 0  => "zero",   // SMT 證明這三個守衛條件分割了整個 Int
    }
}
```

求解器會證明（或反駁）這些守衛條件的析取是否涵蓋被檢視型別。無法證明的情況會降級為 `W0603 match with all guarded patterns (may fail)`，而非靜默通過。

### 回傳變體的主動模式 {#variant-returning-active-patterns}

回傳*和型別*的自訂主動模式，即使看起來是使用者自訂的匹配邏輯，也能讓編譯器證明其窮舉性：

```verum
type Parity is Even | Odd;
pattern Parity(n: Int) -> Parity =
    if n % 2 == 0 { Parity.Even } else { Parity.Odd };

match Parity(x) {
    Parity.Even => "even",
    Parity.Odd  => "odd",   // 已證明具窮舉性 — 不需萬用字元
}
```

### 範圍重疊偵測 {#range-overlap-detection}

重疊的範圍會觸發 `W0606`，且編譯器會建議不重疊的分割方式：

```
warning[W0606]: range patterns `1..=10` and `5..=15` overlap in `5..=10`
  --> src/main.vr:12:9
   |
11 |         1..=10  => "low",
12 |         5..=15  => "medium",
   |         ^^^^^^^
   |
   = help: consider non-overlapping ranges: 1..=4, 5..=10, 11..=15
```

### 錯誤與警告代碼 {#error-and-warning-codes}

| 代碼 | 嚴重性 | 意義 |
|------|--------|------|
| E0601 | 錯誤 | 非窮舉的模式匹配 |
| W0602 | 警告 | 無法到達的模式 |
| W0603 | 警告 | 所有分支皆有守衛條件 — 匹配可能失敗 |
| E0604 | 錯誤 | 不適用於被檢視值型別的無效模式 |
| W0605 | 警告 | 對具體型別使用 `is T`（多餘） |
| W0606 | 警告 | 範圍模式重疊 |
| W0607 | 警告 | 範圍已被較早的分支完全涵蓋 |

### 組態設定項目 {#configuration-knobs}

窮舉性檢查器公開了四個組態介面，每個介面上的各個欄位都會直接控制分析行為。主要的 `ExhaustivenessConfig` 與相依模式變體共用相同的診斷發射語意——透過任一檢查器切換 `warn_all_guarded` 或 `max_witnesses` 都會產生相同的可觀察行為。

#### `ExhaustivenessConfig`（主路徑） {#exhaustivenessconfig-main-path}

| 欄位 | 預設值 | 控制的行為 |
|------|--------|------------|
| `max_witnesses` | `3` | 在標準／精化感知檢查填滿清單後，截斷未涵蓋情況的列舉數量。`0` 代表「無上限」；任何正整數皆會限制列舉數量，以在基數爆炸的被檢視值上界定診斷訊息大小。 |
| `check_redundancy` | `true` | 切換矩陣上的冗餘檢查通道。 |
| `warn_all_guarded` | `true` | 當非空 `match` 中的每個模式都帶有守衛條件時，向結果的 `warnings` 清單發出 W0603 `AllGuarded` 警告。 |
| `use_refinement` | `true` | 將精化型別（例如 `Int{x: x > 0}`）導向精化感知分析，以消除不可能出現的情況。 |
| `use_smt_guards` | `false` | 支援 SMT 守衛條件驗證路徑的總開關。該路徑同時要求 `guard_verifier` 為 `Some`（呼叫端會從 `verum_smt::exhaustiveness_backend::SmtGuardVerifier` 注入）。 |
| `smt_timeout_ms` | `100` | 當執行形式化守衛驗證時，轉發至 `SmtGuardConfig.timeout_ms`。 |
| `guard_verifier` | `None` | 選用的注入 `&dyn GuardVerifier`（位於 `verum_types` 的編譯器內部 Rust trait；具體配接器實作則位於 `verum_smt`）。 |

#### `CacheConfig` {#cacheconfig}

| 欄位 | 預設值 | 控制的行為 |
|------|--------|------------|
| `max_entries` | `10_000` | 類 LRU 逐出機制的觸發上限。 |
| `max_age` | `5 min` | 項目重新計算前的過期時間。 |
| `enable_structural_cache` | `true` | 總開關。當設為 `false` 時，`get` 僅回傳未命中（miss-only）且 `put` 為空操作——適合用於鎖定正確性或除錯快取不變量。 |
| `track_type_definitions` | `true` | 將型別定義雜湊至快取鍵中，使重新定義型別時能使相依項目失效。 |

#### `DependentExhaustivenessConfig` {#dependentexhaustivenessconfig}

| 欄位 | 預設值 | 控制的行為 |
|------|--------|------------|
| `max_witnesses` | `3` | 限制所列舉的未涵蓋情況數量。 |
| `check_redundancy` | `true` | 切換矩陣上的冗餘檢查通道。 |
| `warn_all_guarded` | `true` | 當每個模式都帶有守衛條件時，發出 W0603 `AllGuarded` 診斷訊息。透過 `warn_all_guarded_enabled()` 對外提供。 |
| `use_smt_for_guards` | `false` | 透過 `use_smt_for_guards_enabled()` 對外提供。以 `SmtGuardVerifier`（來自 `verum_smt`）包裝檢查器的下游協調器，會在宣告 `match` 具窮舉性前查詢此項，以決定是否將帶守衛的模式送交 SMT 處理。 |
| `track_index_refinements` | `true` | 追蹤相依與索引被檢視值（indexed scrutinees）的逐模式索引精化。 |

#### `SmtGuardConfig`（verum_types 介面，verum_smt 實作） {#smtguardconfig-verumtypes-interface-verumsmt-implementation}

| 欄位 | 預設值 | 控制的行為 |
|------|--------|------------|
| `timeout_ms` | `100` | 轉發至作用中求解器配接器的單次查詢逾時時間。 |
| `max_guards` | `10` | 當守衛條件數量超過此上限時略過 SMT 分析——退回純語法判定並標記 `skipped: true`。 |
| `extract_witnesses` | `true` | 是否將可滿足性（SAT）反例呈現為 `SmtWitness` 項目。 |
| `max_witnesses` | `1` | 限制每個 `match` 所擷取的 SMT 守衛條件反例見證數量上限。 |
| `detect_redundancy` | `true` | 是否在涵蓋度檢查的同時執行冗餘檢查通道。 |

## 反例見證產生 {#witness-generation}

當涵蓋度檢查確立了遺漏情況時，`E0601` 會直接回報具體的未涵蓋反例見證模式（`non-exhaustive patterns: \`...\` not covered`，數量受 `max_witnesses` 上限限制）。當條件式守衛或不受支援的複雜模式使系統無法確立具體反例時，診斷訊息會明確回報匹配涵蓋度未確立，而不會憑空捏造反例見證。

IDE 會透過 LSP 即時呈現這些診斷訊息。

## 效能 {#performance}

有用性（usefulness）演算法在典型情況下為 O(n²)，並透過 LRU 快取在各 `match` 運算式之間進行記憶化（memoised）。目標預算：一般 `match` 低於 10 ms，包含數十個或模式且深度巢狀的 `match` 則低於 100 ms。

## 不可反駁模式 {#irrefutable-patterns}

在 `let` 與函式參數中，模式必須能匹配該型別的每一個值（即不可反駁，irrefutable）。`Point { x, y }` 是不可反駁的（記錄只有一種形狀）；`Shape.Circle { .. }` 則不是（它只是多種變體中的其中一種）。

## 延伸閱讀 {#see-also}

- **[函式](/zh-tw/docs/language/functions)** — 窮舉性如何與 `ensures` 及完全性（totality）互動。
- **[精化型別](/zh-tw/docs/language/refinement-types)** — 透過守衛模式限縮繫結型別。
- **[相依型別](/zh-tw/docs/language/dependent-types)** — 依長度與形狀索引的模式匹配。
- **[實戰手冊 → 精化模式](/zh-tw/docs/cookbook/refinements)**。
