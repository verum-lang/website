---
sidebar_position: 11
title: 張量型別
description: CPU 張量字面值、形狀推論與逐元素算術的早期診斷。
locale: "zh-tw"
canonicalId: "language/tensor-types"
canonicalSha256: "423b1b7a3eed0d84"
slug: "/zh-tw/docs/language/tensor-types"
---

# 張量型別 {#tensor-types}

張量沿著一個或多個軸儲存數值。在 CPU 上，於數值前撰寫 `tensor<2,3> Float32` 以指定兩列與三行。

## 為何需要具形狀型別的張量？ {#why-shape-typed-tensors}

編譯器會透過 `let` 繫結追蹤張量的形狀，並能在結合數值的運算式處標記出不相符的軸對。

## 型別 {#the-type}

形狀 `[2,3]` 的秩為 2。字面值最多允許 8 個軸。請選擇 `Float32`、`Float64` 或 `Float`，並對兩個運算元使用相同的元素型別。

## 第一個範例：具形狀檢查的點積 {#first-example-shape-checked-dot-product}

將每一列乘以權重。第二列從平坦索引 3 開始，其乘積總和為 `4 + 10 + 18 = 32`。若總和相符，程式會回傳 0。

```verum
fn main() -> Int {
    let matrix = tensor<2,3> Float32 { { 1.0, 2.0, 3.0 }, { 4.0, 5.0, 6.0 } };
    let weights = tensor<3> Float32 { 1.0, 2.0, 3.0 };
    let terms = matrix * weights;
    let x: Float = @vbc(TENSOR_GET_SCALAR, terms, 3);
    let y: Float = @vbc(TENSOR_GET_SCALAR, terms, 4);
    let z: Float = @vbc(TENSOR_GET_SCALAR, terms, 5);
    if x + y + z == 32.0 { 0 } else { 1 }
}
```

## 張量運算快速參考 {#tensor-ops-reference}

| 運算 | 形狀規則 | 範例 | 不相符時的診斷 |
|---|---|---|---|
| 逐元素 `+`、`-`、`*`、`/` | 從右側對齊廣播；大小 `1` 會自動擴展 | `[2,3] * [3] → [2,3]` | 大於 1 的不相容維度會觸發 `E405` |
| 矩陣乘法 | 收縮內層維度 | `[2,3] × [3,4] → [2,4]` | 執行前即檢查出形狀不相符 |
| 軸歸約 | 移除被歸約的軸 | `[2,3] → [2]` | 軸索引超出秩範圍 |
| 重塑 | 保留元素總數 | `[2,3] → [6]` | 元素總數不相符 |
| 填零字面值 | 空 `{}` 會將所有元素初始化為 `0.0` | `tensor<2,3> Float32 {}` | 拒絕秩 &gt; 8 的張量 |

## 形狀算術 {#shape-arithmetic}

將各維度大小相乘即可計算元素總數。`[2,3]` 與 `[3,2]` 皆容納六個值，但兩者的軸配置不同。

## 廣播 {#broadcasting}

對於 `+`、`-`、`*` 與 `/`，會從右側對齊各軸。缺少的前導軸視為大小 1。相同的大小會互相匹配，而大小 1 會擴展為另一方的大小。兩個大於 1 的不同大小會在執行前觸發 `E405`。

```text
[2,3] + [3] → [2,3]
[2,3] + [2] → E405
```

## 矩陣乘法 {#matrix-multiplication}

矩陣乘法會收縮一個軸。上述的 `*` 運算子則是將對應元素相乘並保留兩個軸。

```text
[2,3] × [3,4] → [2,4]
```

## 歸約 {#reductions}

對每一列求和會得到兩個值。上方範例僅讀取計算第二列總和所需的三個乘積。

```text
[2,3] → [2]
```

## 重塑 {#reshape}

重塑會保留元素總數。變更形狀並不會轉置列與行。

```text
[2,3] → [6]
```

## 張量字面值 {#tensor-literals}

請明確撰寫浮點數值，例如 `1.0`。空的初始設定式會以零填滿張量。

```text
tensor<2,3> Float32 {}
```

## 與相依型別的互動 {#interaction-with-dependent-types}

此處的形狀推論是從具體維度大小開始，並不證明涉及符號維度的恆等式。

## 與自動微分的互動 {#interaction-with-autodiff}

請分開檢查梯度形狀。前向傳遞的求和可能會掩蓋錯誤的軸選擇。

## 實用範例集 {#cookbook}

以下形狀展示偏置（bias）或遮罩（mask）套用的位置。

### 全連接層 {#a-fully-connected-layer}

跨越四個樣本，為每個輸出欄加上一個偏置。

```text
[4,3] + [3] → [4,3]
```

### 多頭注意力頭 {#a-multi-head-attention-head}

跨批次與注意力頭重用一個方形遮罩。

```text
[2,4,8,8] + [8,8] → [2,4,8,8]
```

### 卷積（簡化版） {#convolution-simplified}

採用通道優先（channels first）配置時，對每個通道使用一個偏置並搭配大小為 1 的空間軸。

```text
[1,8,4,4] + [8,1,1] → [1,8,4,4]
```

## 與其他特性的互動 {#interaction-with-other-features}

使用 `let` 為中間值命名，以隔離出引入形狀不相符的運算。

## 常見陷阱 {#common-pitfalls}

### 「編譯器說 `[3, 4]` 與 `[A, B]` 無法合一」 {#the-compiler-says-3-4-and-a-b-don-t-unify}

在字面值中使用具體大小，並分別檢查每個運算元。

### 「即使乘積相符，我的 `reshape` 依然失敗」 {#my-reshape-fails-even-though-the-products-match}

除了元素總數之外，也請檢查所請求的記憶體配置與軸順序。

### 「廣播顯示『維度 2：7 對 7』卻仍然失敗」 {#broadcasting-says-dimension-2-7-vs-7-and-still-fails}

請比較每一個軸。這裡的尾端大小相符，但前導大小彼此衝突。

```text
[2,7] + [3,7] → E405
```

### 「`shape[0]` 通過編譯，但 `shape[i]` 卻報錯」 {#shape-0-compiled-but-shape-i-complains}

在讀取某個軸之前，先對照秩（rank）檢查動態索引。

## 形狀驗證器組態 {#shape-verifier-configuration}

將範例儲存為 `tensor_example.vr` 並執行 `verum check tensor_example.vr`。將權重替換為 `tensor<2> Float32 { 1.0, 2.0 }` 即可看到 `E405`。

## 實作狀態 {#implementation-status}

此項檢查涵蓋 CPU 字面值及其逐元素運算式。型別註記與動態張量 API 則適用不同的規則。

## 常見問答 {#faq}

**如何改為對列（row）而非欄（column）進行縮放？** 使用 `[2,1]` 來為每一列指定一個權重。形狀為 `[2]` 的向量將會對齊三個欄。

## 延伸閱讀 {#see-also}

- [型別](./types.md)
- [精化型別](./refinement-types.md)
- [相依型別](./dependent-types.md)
- [小型神經網路教學](../tutorials/small-nn.md)
- [語法參考 — 型別](../reference/grammar-ebnf.md#2-7-types)
