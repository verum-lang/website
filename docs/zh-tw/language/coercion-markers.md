---
sidebar_position: 35
title: 強制轉型標記
description: "型別如何明確選擇加入編譯器的跨型別強制轉型 — 以及為何容器絕對不能選擇加入。"
locale: "zh-tw"
canonicalId: "language/coercion-markers"
canonicalSha256: "4f5395a365b236d0"
slug: "/zh-tw/docs/language/coercion-markers"
---

# 強制轉型標記 {#coercion-markers}

Verum 的合一器（unifier）**不會**猜測你的哪些型別可以替代另一種型別。型別必須明確選擇加入，方式是實作來自 `core/base/coercion.vr` 的標記協定（marker protocol）。這些標記是空的協定 — 沒有方法、沒有執行期成本 — 使強制轉型的介面成為**你可以閱讀的宣告**，而非埋藏在編譯器裡的一張表。

```verum
mount core.base.coercion.{IntCoercible};

type Fd is (Int);

implement IntCoercible for Fd {}   // Fd 現在可以替代 Int

fn takes_int(n: Int) -> Int { n + 1 }

takes_int(Fd(7))   // 8
```

標記也適用於你自己的型別，不僅限於標準程式庫的型別。

## 快速開始 {#quick-start}

使用 `implement IntCoercible for CustomFd {}`，明確將自訂的 newtype（`CustomFd`）加入整數強制轉型：

```verum
mount core.base.coercion.{IntCoercible};

type CustomFd is (Int);

implement IntCoercible for CustomFd {}

fn next_fd(n: Int) -> Int {
    n + 1
}

fn main() {
    let fd = CustomFd(7);
    assert_eq(next_fd(fd), 8);
    print(f"coercion-markers ok: next={next_fd(fd)}");
}
```

## 標記一覽 {#the-markers}

| 標記 | 實作它所帶來的效果 | 適合實作於 |
|--------|---------------------------|------------------|
| `IntCoercible` | 該型別與 `Int` 在雙向上都能合一。 | 執行期表示法本身**就是**整數的 newtype：`FileDesc`、`Port`、`Duration`（奈秒）、`MachPort`、`VmAddress`。 |
| `SizedNumeric` | 定長數值型別彼此間可交叉強制轉型（`USize` ↔ `UInt64`、`Int32` ↔ `Int64`、`Duration` ↔ `Int64`）。 | 定長數值純量包裝器，例如 `Duration` 與 `Instant`。在使用者程式碼中極少需要。 |
| `TensorLike` | 在算術運算中支援 `Float ↔ Tensor<Float>`，因此 `tensor + 1.0` 不需要手動提升（lift）。 | 張量形狀的值：`DynTensor`、`Vector`。 |
| `RangeLike` | 該型別可與 `(start, end)` 元組（tuple）合一，使切片記號得以組合使用。 | 呈現區間形狀的型別：`Range`、`RangeInclusive`。 |
| `ArrayCoercible` | 陣列字面值（`[1, 2, 3]`）在使用點會與該型別合一。 | 序列容器：`List`、`Deque`。 |
| `BytewiseFfi` | 該型別在 FFI 中會與 `[Byte]` / `[UInt8]` 合一。 | 記憶體配置本身**就是**緊湊 C 結構位元組鏡像的型別：`Sockaddr`、`SockaddrIn`。絕不用於像 `SocketStream` 這類較高階的包裝器。 |

`ArrayCoercible` 建立的是型別相容性。實作它並不會為容器提供執行期轉換，也不會改變現有值的儲存方式。受支援的[陣列轉清單回傳轉換](./types.md#returning-an-array-as-a-list)會在函式或閉包的回傳邊界進行配置與複製。其他使用點則需要各自支援的轉換。

`Indexable` 同樣位於 `core/base/coercion.vr`，但它僅是**宣告式標記** — 合一器不會讀取它，實作它也不會觸發任何編譯器強制轉型行為。索引存取（`xs[i]`）不需實作它即可運作。

## 何時不該實作標記 {#when-not-to-implement}

| 情境 | 建議作法 | 原因 |
|---|---|---|
| 應避免誤用的領域包裝型別（`UserId` 與 `OrderId`） | 請**勿**實作 `IntCoercible` | 保留型別層級的區隔，而非退化回 `Int` |
| 高階網路或 I/O 控制碼（`TcpStream`、`File`） | 請**勿**實作 `BytewiseFfi` | 僅記憶體配置為緊湊 C 結構位元組鏡像的型別才能與 `[Byte]` 合一 |
| 需要執行期轉換的泛型容器 | 改為實作 `From` / `Into`，而非 `ArrayCoercible` | 標記僅引導合一；它們不會自動合成執行期轉換邏輯 |

## 關鍵規則 {#the-rule-that-matters}

> 只為**本身就是**目標型別的型別實作標記。

`IntCoercible` 代表「此型別的值可用於宣告為 `Int` 的位置，反之亦然」。對於檔案描述子（file descriptor）而言確實如此。但對於 `Maybe`、`List` 或範圍（range）則不然 — 那些型別*包含*東西，它們本身並不是整數。

這項區別並非風格偏好。在容器上加上標記會停用該型別每個值的型別檢查，而且失敗會悄無聲息地發生：

```verum
// 如果 Maybe<T> 是 IntCoercible：
let m: Maybe<Int> = xs.first();
let z: Int = m;        // 被接受 — 沒有任何東西進行轉換
print(z + 1);          // 印出一個每次執行都不同的巨大數字
```

`z` 持有的是 `Maybe` 的原始表示法，而 `z + 1` 則是對一個指標加一。沒有 panic、沒有警告、結束狀態碼為 0。只檢查程式能否*執行*的測試會通過；唯有檢查輸出結果的測試才能抓出問題。

同樣的情況也適用於清單的 `let y: Int = xs;`，以及建構子引數：`Maybe.Some(xs.first())` 在承諾 `Maybe<Int>` 的地方建構了 `Maybe<Maybe<Int>>`。

這三種情況皆會被型別檢查器拒絕：

```
error<E400>: Type mismatch: expected 'Int', found 'List<Int>'
error<E400>: Type mismatch: expected 'Int', found 'None(Unit) | Some(Int)'
error<E400>: Type mismatch: expected 'Int', found 'Maybe<Int>'
```

## 索引存取不需要強制轉型 {#indexing-does-not-need-a-coercion}

常見的誤解是這樣推論：「`xs[i]` 會產出一個定長整數，所以容器必須能與 `Int` 強制轉型」。這並不成立。索引運算式產出的是**元素**，而元素對 `Int` 的擴寬 — 例如當元素為 `USize` 時的 `slice[i] + 1` — 早已由元素型別上的 `IntCoercible` 與 `SizedNumeric` 所涵蓋。容器本身從不參與比較：

```verum
let mut xs: List<Int> = List.new();
xs.push(10); xs.push(20); xs.push(30);

let e: Int = xs[1];      // 元素，不涉及容器強制轉型
let n: Int = xs.len();
for i in 0..3 { ... }    // 範圍亦同
```

## 標記檢查清單 {#marker-checklist}

在為型別加上 `implement <Marker> for MyType {}` 之前，請先回答以下問題：

1. **執行期表示法是否就是同一樣東西？** 包裝 `Int` 的 newtype 符合 `IntCoercible` 的資格；在眾多欄位之中包含一個 `Int` 的記錄型別則不符合。
2. **使用點是否需要執行期轉換？** 單靠標記並不會提供轉換。請確認編譯器或具象方法是否在該使用點提供了所需的轉換；僅有型別相容性是不夠的。
3. **使用方法是否更清楚？** `fd.as_int()` 的成本僅一次呼叫，且不會被意外套用。當強制轉型只是為了便利而非本質同一性時，請優先使用方法。

## 延伸閱讀 {#see-also}

- [型別](./types.md) — 宣告形式、newtype、別名
- [泛型](./generics.md) — 型別參數如何合一
- [FFI](./ffi.md) — `BytewiseFfi` 與位元組緩衝區邊界
