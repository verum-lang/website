---
title: "何時使用 &checked T、&T 與 &unsafe T"
description: "三種參考層級，一個決策。"
locale: "zh-tw"
canonicalId: "cookbook/references"
canonicalSha256: "2f0e16130080d67c"
slug: "/zh-tw/docs/cookbook/references"
---

# 參考層級 — 決策流程圖 {#reference-tiers-a-decision-flowchart}

**請依序自問以下問題：**

### 1. 我會在意每次解參考 1.2–1.7 ns 的開銷嗎？ {#1-do-i-care-about-the-1-2-1-7-ns-per-deref}

- **不在意** → 使用 `&T`。這是 90% 以上程式碼的預設選擇。
- **在意** → 繼續下一步。

### 2. 編譯器能否證明參考絕對不會比其目標活得更久？ {#2-can-the-compiler-prove-the-reference-never-outlives-its-target}

- **可以，且自動完成** — 逃逸分析會自動將 `&T` 升級為 `&checked T`。
  成本為 0 ns，你不需要額外做任何事。
- **可以，但我想要明確保證** — 明確要求使用 `&checked T`。
  若逃逸分析無法證明參考不逃逸，編譯器會直接拒絕升級，而不會悄悄退回執行期檢查。
- **不行，但我願意自行證明安全性** → `&unsafe T`。

### 3. 其他情況 {#3-otherwise}

使用 `&T`。在 **1.2–1.7 ns**（遠低於 15 ns 目標）的成本下，這個檢查在幾乎所有程式碼中都是無感的。

## 快速入門 {#quick-start}

在一般 API 中使用預設的 `&T` 參考，並在需要零額外開銷的編譯時期逃逸驗證處明確使用 `&checked T`：

```verum
type Rect2D is { width: Float, height: Float };

fn area(r: &Rect2D) -> Float {
    r.width * r.height
}

fn dot3(a: &checked [Float; 3], b: &checked [Float; 3]) -> Float {
    a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
}

fn main() {
    let rect = Rect2D { width: 4.0, height: 5.0 };
    assert_eq(area(&rect), 20.0);

    let u = [1.0, 2.0, 3.0];
    let v = [4.0, 5.0, 6.0];
    assert_eq(dot3(&checked u, &checked v), 32.0);
    print(f"references ok: area={area(&rect)}");
}
```

## 三種層級比較 {#three-tier-comparison}

| 層級 | 語法 | 每次解參考成本 | 安全權威機制 | 典型觸發條件／使用情境 |
|---|---|---|---|---|
| **Tier 0** | `&T` / `&mut T` | ~1.2–1.7 ns（目標 &lt; 15 ns） | 執行時期 CBGR 世代＋紀元檢查 | 90% 以上程式碼的預設選擇；存入集合、回傳或跨越不透明邊界的參考 |
| **Tier 1** | `&checked T` / `&checked mut T` | 0 ns | 編譯時期逃逸分析 | 熱點內層迴圈與數值運算核心，期望借用意外逃逸時產生編譯錯誤 |
| **Tier 2** | `&unsafe T` / `&unsafe mut T` | 0 ns | 呼叫端撰寫的 `// SAFETY:` 證明 | FFI 邊界、`core.mem` 中的自訂配置器，以及經驗證的無鎖資料結構 |

---

## 預設情況 {#default-case}

```verum
fn area(r: &Rectangle) -> Float {
    r.width * r.height                // 經 CBGR 檢查的解參考
}
```

在 95% 的情況下，這正是你需要的寫法。逃逸分析通常會在 AOT 編譯期間消除這項檢查。

---

## 明確指定 `&checked T` {#explicit-checked-t}

```verum
fn dot_product(a: &checked [Float; 3], b: &checked [Float; 3]) -> Float {
    a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
}
```

在以下情況使用 `&checked T`：

- 該函式位於效能關鍵路徑上（且經效能剖析確認）。
- 你希望編譯器拒絕任何需要執行期檢查的程式碼。
- 呼叫端在整個呼叫期間自然持有該參考（例如區域堆疊變數，中間沒有額外儲存動作）。

當逃逸分析無法確認 `&checked T` 參考始終保持在其目標的生命週期內時——例如該參考被存入可變欄位、逃逸出作用域，或跨越不透明邊界——編譯器會拒絕升級。此時請在這些位置保留 `&T`、重構程式碼以避免借用逃逸，或改用帶有明確安全性論證的 `&unsafe T`。關於編譯器診斷訊息的呈現方式，請參閱 [工具鏈 → LSP](/zh-tw/docs/tooling/lsp#diagnostics)。

---

## `&unsafe T` {#unsafe-t}

```verum
unsafe fn memcpy_like(dst: &unsafe mut [Byte], src: &unsafe [Byte]) {
    // SAFETY: 呼叫端保證 dst.len() >= src.len() 且兩個記憶體區域互不重疊。
    for i in 0..src.len() {
        unsafe { dst[i] = src[i]; }
    }
}
```

在以下情況使用 `&unsafe T`：

- 撰寫 FFI 包裝函式 — 指標來自 C 程式碼。
- 在 `core.mem` 中實作底層原語。
- 你需要零開銷，且編譯器無法證明其安全性，而你能在註解中清楚闡述為何它是安全的。

每一次使用 `&unsafe T` 都必須附上充分理由。慣例寫法如下：

```verum
// SAFETY: <你所依賴的不變量，以及如何確保該不變量成立>.
let out: &unsafe T = ...;
```

---

## 升級檢查 {#promotion-inspection}

```bash
verum analyze --escape
```

```text
  -> Promotion Opportunities:

  -> process (main.vr)
    39 of 42 refs promoted to &checked T (0ns)
    Promotion rate: 92.9%

  ! References Kept at Tier 0 (~1.5ns CBGR):

  ! vec_sum (main.vr)
    44 ref(s) at Tier 0
      - Escapes scope: 12
      - Stored to mutable field: 32

  Summary:
    Functions analyzed: 3
    Total references:   114
    Tier 1 (0ns):       65 (57.0%)
    Tier 0 (~1.5ns):    47
    Tier 2 (unsafe):    2
```

- **Tier 0** = 帶有執行期 CBGR（基於權能與世代的參考）檢查的 `&T`。
- **Tier 1** = `&checked T`（明確指定或自動升級）。
- **Tier 2** = `&unsafe T`。

若熱點函式的升級率偏低，表示編譯器必須保留執行期檢查。請進行排查 —— `--escape` 報告的常見原因包括：

- 參考逃逸出作用域，或被存入可變欄位。
- 參考跨越了 async/await 或例外處理邊界。
- 參考被傳遞給外部函式或不透明邊界（閉包、協定物件）。
- 配置點未能支配（dominate）所有使用點，或分析信心度低於升級門檻。

---

## 慣用寫法 {#idioms}

### 迴圈中的短生命週期借用 {#short-lived-borrow-in-a-loop}

```verum
for item in &items {       // &item 為 &Item，通常會自動升級
    process(item);
}
```

幾乎總是零成本的 `&checked`。

### 儲存參考 → 改為擁有它 {#stored-reference-own-it-instead}

```verum
// 語法可解析，但 `'a` 會被捨棄 — 它不提供任何保證
type Cache<'a> is { data: &'a Map<Key, Value> };

// 表達真實意圖：記錄擁有一個具參考計數的控制代碼
type Cache is { data: Shared<Map<Key, Value>> };
```

`Shared<T>` 儲存的是具參考計數的堆積控制代碼；而 `&T` 則攜帶 16 位元組的 `ThinRef`（指標 + 世代 + 時期/權能）或 32 位元組的 `FatRef`。對於長生命週期的記錄型別，擁有 `Shared<T>` 能清楚劃定所有權邊界，並避免將參考停留在 Tier 0。

### 鏈式方法呼叫 {#chained-methods}

```verum
user.address.city.name       // 除非已升級，否則每次 `.` 解參考為 1.2–1.7 ns
```

最佳化器通常會將相鄰的 CBGR 檢查合併為鏈首的單一次驗證。

---

## 延伸閱讀 {#see-also}

- **[語言 → CBGR](/zh-tw/docs/language/cbgr)** — CBGR 檢查的運作原理。
- **[架構 → CBGR 內部實作](/zh-tw/docs/architecture/cbgr-internals)** — 資料結構、逃逸分析與升級演算法。
- **[效能指南](/zh-tw/docs/guides/performance)** — 何時連 1.2–1.7 ns 的開銷都至關重要。
