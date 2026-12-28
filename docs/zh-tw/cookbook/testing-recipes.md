---
sidebar_position: 35
title: 測試實戰範例
description: "Verum 文件：測試實戰範例。"
locale: "zh-tw"
canonicalId: "cookbook/testing-recipes"
canonicalSha256: "64ea0a0976ba797d"
slug: "/zh-tw/docs/cookbook/testing-recipes"
---

# 測試實戰範例 {#testing-recipes}

針對最常見測試模式的簡短、可複製貼上即用的程式碼片段。若需要更深入的解說，請參閱**[指南 → 測試最佳實務](/zh-tw/docs/guides/testing-best-practices)**。

## 快速入門 {#quick-start}

使用 Verum 內建的 `assert`、`assert_eq` 與 `assert_ne` 函式（不帶 `!` 巨集後綴）驗證編碼／解碼往返不變式：

```verum
fn encode_pair(a: Int, b: Int) -> Text {
    f"{a}:{b}"
}

fn decode_pair(s: &Text) -> Maybe<(Int, Int)> {
    let parts = s.split(":");
    if parts.len() != 2 {
        return Maybe.None;
    }
    let a = parts[0].parse_int().ok()?;
    let b = parts[1].parse_int().ok()?;
    Maybe.Some((a, b))
}

fn main() {
    let encoded = encode_pair(7, 42);
    assert_eq(encoded, "7:42");
    assert_ne(encoded, "42:7");
    let decoded = decode_pair(&encoded).unwrap();
    assert_eq(decoded.0, 7);
    assert_eq(decoded.1, 42);
    assert(decode_pair(&"invalid").is_none());
    print(f"testing ok: {encoded}");
}
```

## 屬性與斷言速查表 {#testing-cheat-sheet}

| 語法項目 | 用途 |
|---|---|
| `@test` | 探索於 `tests/*.vr` 下的單元測試或整合測試 |
| `@test_case(a, b, expected)` | 參數化表格驅動（table-driven）測試列 |
| `@property` | 隨機化性質測試（預設 `256` 個案例 + 自動縮減 shrinking） |
| `@should_panic` / `@ignore("reason")` | 預期發生 panic 檢查 / 暫時擱置釘選的測試 |
| `assert(cond)` / `assert_eq(a, b)` / `assert_ne(a, b)` | 內建斷言（無 `!` 後綴） |
| `assert_approx_eq(left, right, eps)` | 位置參數式的浮點數容差斷言 |

## 往返性質（編碼 → 解碼 = 恆等） {#round-trip-property-encode-decode-identity}

```verum
mount tx.{encode, decode};

@property
fn encode_decode_round_trip(v: Int) {
    let bytes = encode(v);
    let back = decode(&bytes).unwrap();
    assert_eq(back, v);
}
```

將此模式套用於每一個序列化器：JSON、BSON、Protobuf 或你自訂的二進位格式。測試框架會免費幫你丟入負數、MAX、MIN 與各種邊界案例。

## 代數定律 {#algebraic-laws}

```verum
@property fn add_commutative(a: Int, b: Int)              { assert_eq(a + b, b + a); }
@property fn add_associative(a: Int, b: Int, c: Int)      { assert_eq((a + b) + c, a + (b + c)); }
@property fn add_identity(a: Int)                         { assert_eq(a + 0, a); }
@property fn mul_distributes(a: Int, b: Int, c: Int)      { assert_eq(a * (b + c), a * b + a * c); }
```

代數恆等式是世界上成本最低的性質測試 — 而且能立即捕捉重構造成的迴歸錯誤。

## 參考模型差異比較 {#reference-model-differential}

```verum
mount my_sort.{quicksort};
mount core.collections.{List};

@property
fn matches_stdlib_sort(xs: List<Int>) {
    let mine = quicksort(xs.clone());
    let mut expected = xs.clone();
    expected.sort();                    // 標準程式庫 — 可信（原地排序）
    assert_eq(mine, expected);
}
```

將你的程式碼與一個速度較慢但邏輯顯而易見的參考實作對照測試。兩者的差異就是錯誤所在；該性質涵蓋了整個輸入空間。

## 受限精化型別驅動輸入 {#bounded-refinement-driven-inputs}

```verum
mount core.base.Bytes;

fn buffer_for(len: Int{ 0 <= it && it <= 8192 }) -> Bytes {
    let mut buf: List<Byte> = List.with_capacity(len);
    for _ in 0..len {
        buf.push(0 as Byte);
    }
    buf
}

@property
fn buffer_size_matches_request(len: Int{ 0 <= it && it <= 8192 }) {
    let buf = buffer_for(len);
    assert_eq(buf.len(), len);
    assert(buf.capacity() >= len);
}
```

產生器會讀取精化約束並保持在 `[0, 8192]` 範圍內；縮減器（shrinker）同樣會遵守該邊界。完全不需要額外撰寫 `gen_len_in_range(...)` 輔助函式。

## 冪等性 {#idempotence}

```verum
@property
fn normalize_is_idempotent(s: Text) {
    let n1 = normalize(&s);
    let n2 = normalize(&n1);
    assert_eq(n1, n2);
}
```

任何應收斂至標準形式的運算皆適用：大小寫折疊（case folding）、URL 正規化、JSON 標準化、AST 簡化。

## 互逆配對 {#inverse-pairs}

```verum
@property fn parse_unparse(t: Text) {
    if let Result.Ok(ast) = parse(&t) {
        // parse(unparse(parse(t))) == parse(t) — 透過 AST 進行往返
        let again = parse(&unparse(&ast)).unwrap();
        assert_eq(ast, again);
    }
}
```

每當你擁有 `f` 與 `f_inv` 時，`f_inv(f(x)) == x`（或 `f(f_inv(y)) == y`）這個性質就是免費的測試涵蓋率。

## 附帶逾時的非同步測試 {#async-test-with-timeout}

```verum
mount core.async.timer.{timeout};

@test
async fn fetch_completes_quickly() {
    let result = timeout(100.millis(), fetch_user(42)).await;
    let user = assert_ok(result);
    assert_eq(user.name, "Alice");
}
```

執行器會自動處理 `async fn`；manifest 中的 `[test].timeout_secs` 設定則是外層的安全護欄。

## 模擬上下文（相依注入） {#mocked-context-di}

```verum
mount core.base.result.Error;
mount core.context.standard.{Database, Logger, QueryRow};

type Order is { id: OrderId, customer: Text };

implement Order {
    fn from_row(row: &QueryRow) -> Result<Order, Error> {
        let raw_id = row.get_index(0)
            .ok_or_else(|| Error.new("missing order id column"))?;
        let id_num = raw_id.parse_int()
            .map_err(|e| Error.new(f"invalid order id: {e}"))?;
        let customer = row.get_index(1)
            .ok_or_else(|| Error.new("missing customer column"))?;
        Result.Ok(Order { id: OrderId(id_num), customer: customer.clone() })
    }
}

fn process_order(id: OrderId) -> Result<Order, Error> using [Database, Logger] {
    Logger.info(f"processing {id}");
    let result = Database.query(
        "select id, customer from orders where id = ?",
        [f"{id}"],
    ).map_err(Error.new)?;
    let row = result.rows.first()
        .ok_or_else(|| Error.new(f"order {id} not found"))?;
    Order.from_row(&row)
}

@test
fn process_logs_and_returns_order() {
    let mock_db  = FakeDatabase.with_rows([("0042", "alice")]);
    let mock_log = RecordingLogger.new();
    provide Database = mock_db, Logger = &mock_log {
        let o = process_order(OrderId(42)).unwrap();
        assert_eq(o.id, OrderId(42));
        assert_contains(&mock_log.entries(), &"processing");
    }
}
```

`provide Ctx = value { ... }` 區塊會為模擬實作界定作用域；離開區塊時即還原正式環境的接線。任何在正式環境中標註 `using [X]` 的函式，在測試中都可進行注入。

## 測試 Panic 路徑 {#testing-a-panic-path}

```verum
mount core.base.panic.{catch_unwind, PanicInfo};

fn withdraw(balance: Int, amount: Int) -> Int {
    if amount > balance { panic("insufficient funds"); }
    balance - amount
}

@test
fn withdrawing_more_than_the_balance_panics() {
    let r: Result<Int, PanicInfo> = catch_unwind(|| withdraw(50, 100));
    assert(r.is_err());

    // 同一測試中的另一極性檢查：合法提款「絕不能」被捕捉。
    // 若 catch_unwind 永遠回傳 Err，單側檢查同樣會通過。
    let ok: Result<Int, PanicInfo> = catch_unwind(|| withdraw(100, 40));
    assert(ok.is_ok());
}
```

`catch_unwind` 會回傳 `Result<T, PanicInfo>` — 絕不會是 `Result<T, Text>` — 讓你能檢視所捕捉的 `PanicInfo`，並同時驗證會觸發 panic 與不會觸發 panic 的路徑。對於僅需確認是否發生 panic 且回傳 `Unit` 的簡單斷言，`core.base.panic.assert_panics(f)` 會直接委派給 `catch_unwind(f)`，並在 `f` 正常回傳時失敗。

:::caution{title="捕捉 Panic 時的兩個常見陷阱"}
**執行期陷阱（trap）並非 panic。** `catch_unwind(|| { let _ = 10 / 0; })` **不會**回傳 `Err` — 除以零會在任何堆疊展開（unwind）開始前就以 `Division by zero` 直接中止。只有明確呼叫的 `panic(…)`（以及建立在其上的斷言輔助函式，包含 `assert` 與 `unreachable`）才能被捕捉。

**以陳述式結尾的閉包主體。** 在泛型 `catch_unwind<T, F: fn() -> T>` 中，若閉包主體以分號結尾（`|| { something_bad(); }`），可能會無法推斷出 `T = Unit`。請在區塊結尾明確加上 `()`，或直接將主體寫成運算式 — `|| something_bad()`。
:::

## 參數化迴歸測試 {#parametrised-regression}

```verum
@test
@test_case("",        true)
@test_case("a",       true)
@test_case("ab",      false)
@test_case("aba",     true)
@test_case("racecar", true)
@test_case("hello",   false)
@test_case("É̀É̀É̀",  true)        // 歷史上的 Unicode 錯誤
fn is_palindrome_table(input: Text, expected: Bool) {
    assert_eq(is_palindrome(&input), expected);
}
```

每當發現一個錯誤就新增一列；`[6]` 便成為歷史紀錄。

## 透過標準輸出進行快照比對 {#snapshot-via-stdout}

擷取算繪後的輸出，並與簽入版本庫的黃金檔案（golden file）進行比對。對於合約為*「產出完全一致的文字」*的程式碼特別有用 — 例如錯誤格式化器、程式碼產生器、美觀列印器（pretty-printer）、CLI 說明畫面：

```verum
mount core.io.file;

@test
fn renders_greeting_matches_golden() {
    let out = render_greeting(&"Alice");
    let golden = file.read_to_string(&"tests/fixtures/greeting.golden").unwrap();
    assert_eq(out, golden);
}
```

當輸出是有意變更時，更新黃金檔案：
`file.write(&"tests/fixtures/greeting.golden", &actual)`。

## 鎖定不穩定測試 {#locking-down-a-flake}

```verum
@test
@ignore("depends on network — manual run only")
fn fetches_real_data() { /* 網路呼叫 */ }
```

```bash
verum test                          # 略過此測試
verum test --include-ignored        # 手動執行它
verum test --ignored                # 只執行不穩定 / 略過的測試清單
```

不要刪除不穩定（flaky）的測試 — 它們是某處出了問題的唯一訊號。請先標記它們，之後再行修復。

## CI 中的基準測試迴歸檢查 {#bench-regression-check-in-ci}

```bash
# 變更前：鎖定目前數據（寫入 target/bench/main.json）
verum bench --aot --save-baseline main

# 變更後：印出並排比較表與顯著性檢查
verum bench --aot --baseline main --noise-threshold 5.0

# 機器可讀 JSON (verum-bench/v1)，用於針對 target/bench/main.json 的 CI 閘門
verum bench --aot --format json > current.json
jq -e --slurpfile base target/bench/main.json '
  ($base[0].results | map({(.name): .}) | add) as $b |
  [ .results[] | select($b[.name] != null)
    | . as $c | $b[.name] as $o
    | select((($c.median_ns - $o.median_ns) / $o.median_ns * 100) > 5.0
             and $c.ci95_lo_ns > $o.ci95_hi_ns)
  ] | length == 0
' current.json
```

迴歸 = 中位數變慢超過閾值 **且** 95 % 信賴區間沒有重疊。兩個條件必須同時成立。

## 延伸閱讀 {#see-also}

- **[指南 → 測試最佳實務](/zh-tw/docs/guides/testing-best-practices)** — 設計原則與反模式。
- **[教學 → 測試實作演練](/zh-tw/docs/tutorials/testing-walkthrough)** — 完整的開發者旅程。
- **[工具 → 性質測試](/zh-tw/docs/tooling/property-testing)** — 產生器與縮減器參考。
- **[實戰手冊 → 適合反射的述詞](/zh-tw/docs/cookbook/logic-functions)** — 針對不變量的形式證明 vs PBT。
