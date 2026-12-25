---
sidebar_position: 7
title: 衍生協定實作
description: 從 Verum 型別的欄位自動產生經過檢查的 Clone、相等性、雜湊、排序、預設值以及具型別資料庫列實作。
locale: "zh-tw"
canonicalId: "language/meta/derives"
canonicalSha256: "cd7b2aed8aaacfbd"
slug: "/zh-tw/docs/language/meta/derives"
---

# 衍生協定實作 {#derived-protocol-implementations}

當型別的行為可直接由其儲存的欄位推導出來時，請使用 `@derive`。編譯器會產生一般的 `implement` 區塊並通過常規型別檢查器，因此泛型呼叫端可以在其簽章中要求這些協定界限（protocol bounds）。

| 屬性 | 目標 | 行為 |
| --- | --- | --- |
| `@derive(Clone)` | 具名記錄或和型別 | 從欄位重建該記錄或作用中的變體。 |
| `@clone(copy)` | 衍生 `Clone` 型別中的具名欄位 | 直接複製儲存的值。要求其載體實作 `Copy`，並保留該欄位所宣告的精化（refinement）。 |
| `@derive(PartialEq)` | 具名記錄或和型別 | 透過對應欄位各自宣告的相等運算進行比較。不同變體的比較結果為不相等。 |
| `@derive(Eq)` | 具名記錄或和型別 | 產生結構化比較，並要求其組成部分支援反身相等性（`Eq`）。 |
| `@derive(Hash)` | 具名記錄或和型別 | 依宣告順序對欄位進行雜湊。和型別亦會雜湊其作用中變體的判別子（discriminator）。 |
| `@derive(Ord)` | 非空專案記錄 | 依宣告順序產生字典序比較。標準程式庫會透過針對 `Ord` 的覆蓋實作（blanket implementation）提供 `PartialOrd`。 |
| `@derive(Default)` | 非空專案記錄 | 透過呼叫每個欄位型別的 `Default.default()` 來建構記錄。 |
| `@derive(TypedRow)` / `@derive(MysqlTypedRow)` | 資料庫列記錄 | 為 PostgreSQL/SQLite 或 MySQL 結果列產生具型別的 SQL 列解碼實作。 |

## Clone {#clone}

產生的方法會借用來源值。對於每個一般欄位，它會呼叫確切儲存型別的 `Clone` 實作。自訂實作可以配置記憶體、共享儲存空間或計算新值；容器會繼承這些選擇。和型別會保留其判別子，且僅走訪所選變體的酬載（payload）。

具名欄位可以使用 `@clone(copy)` 顯式請求精確的值複製。該欄位的載體必須實作 `Copy`。對於精化欄位，編譯器會以其完整的宣告型別讀取原值，並保留其述詞（predicate）；若改為呼叫任意載體的 `clone` 則無法提供此保證。

```verum
@derive(Clone)
type Sample<T> is { @clone(copy) sequence: Int { >= 1 }, value: T };

fn copy_sample<T: Clone>(sample: &Sample<T>) -> Sample<T> {
    sample.clone()
}
```

在此範例中，`sequence` 會原封不動地複製，而 `value` 則使用其自身的 `Clone` 實作。持有 `Sample<T>` 的呼叫端必須提供 `T: Clone` 的證據。為型別定義一個名為 `clone` 的固有方法（inherent method）僅會提供該方法本身；協定界限則需要協定實作。

當複製相依於跨欄位的不變量，或某個欄位需要領域專屬操作才能維持其不變量時，請使用手動撰寫的 `implement Clone for T`。該實作必須建構出一個完整的值。關於指派與持有儲存空間的語意，請參閱[值複製契約](/zh-tw/docs/language/memory-model#copy-depth)。

## 相等性與雜湊 {#equality-and-hashing}

對於允許非反身值的關係（例如浮點數 `NaN`），請使用 `PartialEq`。僅當每個儲存的組成部分都支援反身相等性時，才選用 `Eq`。

手動為鍵（key）定義相等性或雜湊時，請確保相等的鍵會將相同的資料饋送給雜湊器（hasher）。對於衍生的和型別，作用中變體的判別子會同時參與相等性比較與雜湊計算。

## 排序與預設值 {#ordering-and-defaults}

在專案建置中，編譯器會為非空記錄產生 `Ord` 與 `Default`：

- 衍生的 `Ord` 會依宣告順序使用 `Ordering.then` 串接 `self.<field>.cmp(&other.<field>)`。標準程式庫會透過覆蓋實作 `implement<T: Ord> PartialOrd for T` 來提供 `PartialOrd`。
- 衍生的 `Default` 會對每個欄位呼叫 `<FieldType>.default()` 來建構記錄。

## 不支援的衍生 {#unsupported-derives}

在專案原始碼中請求未套用的 `@derive(...)` 會產生警告 `W0507`。這包含使用者自訂的衍生名稱，以及沒有一般原始碼產生器的協定（例如 `Copy`、`Debug`、`Display`、`Serialize`、`Deserialize` 或 `Builder`）。請為這些協定提供顯式的 `implement Proto for T` 區塊。完整的衍生表格請參閱[屬性登錄表](/zh-tw/docs/reference/attribute-registry#derive)。
