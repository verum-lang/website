---
sidebar_position: 12
title: "labels — 執行時期分類標籤"
description: "標籤值、明確的資料流比較，以及 Labeled 包裝器 API。"
status: partial
status_detail: "Ring 5（領域）。core-tests/security/labels 已在直譯器下通過，涵蓋 Label 變體、Labeled 建構、flows_to 排序與 join；原生 AOT 對等性另行追蹤。"
locale: "zh-tw"
canonicalId: "stdlib/security/labels"
canonicalSha256: "630f57a493af1335"
slug: "/zh-tw/docs/stdlib/security/labels"
---

# `core.security.labels` — 執行時期分類標籤 {#core-security-labels-runtime-classification-tags}

**Ring 5（`domain`）— 執行時期資訊流分類標籤**

`core.security.labels` 將值與分類標籤配對，並提供用於比較與組合這些標籤的函式。標籤是執行時期的值：攜帶 `Secret` 的 `Labeled<Text>` 與攜帶 `Public` 的 `Labeled<Text>` 具有相同的型別。此包裝器不會自動防止資訊流入日誌、回應或其他輸出。

## 快速開始 {#quick-start}

```verum
mount core.security.labels.{Label, labeled, flows_to, join, combine};

fn main() {
    let pub_val = labeled(Label.Public, 10);
    let sec_val = labeled(Label.Secret, 32);
    assert(flows_to(pub_val.label, sec_val.label));
    assert(!flows_to(sec_val.label, pub_val.label));

    let combined = combine(pub_val, sec_val, |a, b| a + b);
    assert_eq(combined.label, Label.Secret);
    assert_eq(combined.value, 42);
}
```

### API 摘要 {#api-summary}

| 符號 | 簽章 | 角色 |
|---|---|---|
| `labeled` | `fn<T>(label: Label, value: T) -> Labeled<T>` | 附加執行期分類標籤（`public label`、`public value`） |
| `flows_to` | `fn(lo: Label, hi: Label) -> Bool` | 檢查標準排序（`Public <= Internal <= Secret <= TopSecret`）或相同的 `Custom { name }` |
| `join` | `fn(a: Label, b: Label) -> Label` | 標準標籤的最小上界（不可比較的自訂標籤會退回 `TopSecret`） |
| `combine` | `fn<T, U>(a: Labeled<T>, b: Labeled<U>, op: fn(T, U) -> T) -> Labeled<T>` | 將 `op` 套用於酬載值並以 `join(a.label, b.label)` 標記結果 |

## 標籤與排序 {#labels-and-ordering}

```verum
mount core.security.labels.{
    Label, Labeled, labeled, flows_to, join, combine,
};

public type Label is
    | Public
    | Internal
    | Secret
    | TopSecret
    | Custom { public name: Text };
```

`Label` 實作了 `PartialEq`、`Eq`、`Clone`、`Display` 與 `Debug`。
`flows_to(lo, hi)` 會根據以下標準排序回傳 `Bool`：

```text
Public ⊑ Internal ⊑ Secret ⊑ TopSecret
```

此函式僅比較標籤；由呼叫端決定如何使用其回傳結果。例如，從 `Secret` 到 `Public` 的比較會回傳 `false`，而反向比較則回傳 `true`。

自訂標籤只會流向具有相同名稱的自訂標籤。它不會流向任何標準標籤（包含 `Public` 與 `TopSecret`），也不會從任何標準標籤流向它。此模組沒有用於宣告額外排序關係的 API。若您的應用程式需要不同的排序規則，必須另外實作並套用該策略。

## `Labeled<T>` 包裝器 {#the-labeled-wrapper}

`Labeled<T>` 公開兩個欄位：`public label: Label` 與 `public value: T`（而 `Label.Custom` 公開 `public name: Text`）。請使用 `labeled` 工廠函式來建構帶標籤的值，並使用 `combine` 跨二元操作傳播標籤；在適當的情況下，外部程式碼可直接檢視 `x.label` 與 `x.value`：

```verum
public fn labeled<T>(label: Label, value: T) -> Labeled<T>;

public fn combine<T, U>(
    a: Labeled<T>,
    b: Labeled<U>,
    op: fn(T, U) -> T,
) -> Labeled<T>;
```

`labeled` 會附加所提供的標籤，而不會驗證該值是如何取得的。`combine` 會以兩個原始值呼叫 `op`，接著將其結果搭配由 `join` 組合的標籤回傳。由於回呼函式回傳 `T`，因此 `combine` 並非從 `Labeled<T>` 到 `Labeled<U>` 的通用轉換。

該回呼函式是一般函式。標籤傳播不會限制其副作用，也不會防止它將引數暴露出去。在機密性至關重要的任何地方，請檢視回呼行為與輸出操作；執行期標籤攜帶明確的分類中繼資料，而非編譯時期的資訊流隔離（information-flow confinement）。

## 比較與組合標籤 {#comparing-and-combining-tags}

```verum
public fn flows_to(lo: Label, hi: Label) -> Bool;
public fn join(a: Label, b: Label) -> Label;
```

| 輸入 | `join` 結果 |
|---|---|
| 兩個標準標籤 | 標準排序中較高的標籤 |
| 具相同名稱的自訂標籤 | 該自訂標籤 |
| 不同的自訂標籤，或一個自訂標籤與一個標準標籤 | `TopSecret` |

針對標準標籤，`join` 計算最小上界（least upper bound）。對於不可比較的自訂標籤回傳 `TopSecret` 僅為一個回傳值：`flows_to` 依然會拒絕從自訂標籤流向 `TopSecret`。切勿將此後備值視為證明兩個輸入在自訂策略下皆可流向該結果。

## 在應用程式中使用標籤 {#using-labels-in-an-application}

在應用程式具備相關標籤的位置，請使用 `Label` 與 `flows_to` 進行明確的分類決策。在您想強制執行策略的操作之前檢查其結果；本模組並未內建受檢日誌或序列化配接器，因此策略強制執行仍須在呼叫端明確進行。

```verum
mount core.security.labels.{Label, Labeled, labeled, flows_to, join, combine};

fn main() {
    assert(flows_to(Label.Public, Label.Secret));
    assert(!flows_to(Label.Secret, Label.Public));

    let a: Labeled<Int> = labeled(Label.Internal, 10);
    let b: Labeled<Int> = labeled(Label.Secret, 20);
    let _sum: Labeled<Int> = combine(a, b, |x, y| x + y);

    let combined_tag = join(Label.Internal, Label.Secret);
    assert(flows_to(combined_tag, Label.TopSecret));
    print("labels: ok");
}
```

請透過產生這些輸出的應用程式碼，將機密資訊排除於日誌與公開回應之外。建立 `Labeled<T>` 並不會讓日誌記錄器追蹤其標籤，且普通的 `Text` 也不會僅因通過此包裝器而變成靜態受限型別。

此模組不提供 `declassify(Labeled<T>)` 操作、自動標籤降級稽核或 `verum analyze --label-lattice` 命令。編譯器分類註記是另一套獨立機制；執行時期 `Label` 欄位並不會設定它們。在依賴註記授權操作之前，請先參閱[權能限制](/zh-tw/docs/stdlib/security/capabilities)。

## 原始碼與相關指引 {#source-and-related-guidance}

- [`core/security/labels.vr`](https://github.com/verum-lang/verum/blob/main/core/security/labels.vr) — 上述函式的宣告與實作。
- [安全性指南](/zh-tw/docs/guides/security) — 應用程式安全實務。
- [區域](/zh-tw/docs/stdlib/security/regions) — 記憶體區域 API 與限制。
