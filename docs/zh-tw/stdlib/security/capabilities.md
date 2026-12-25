---
sidebar_position: 14
title: "capabilities — 支援的邊界"
description: "值層級的權能限制、執行時期權限閘控、未支援的授權註解，以及與執行時期分類標籤的區別。"
locale: "zh-tw"
canonicalId: "stdlib/security/capabilities"
canonicalSha256: "adc0aa766d09b70d"
slug: "/zh-tw/docs/stdlib/security/capabilities"
---

# 權能與分類邊界 {#capabilities-and-classification-boundaries}

`core.security.capabilities` 並非可用的標準程式庫模組，
而 `@cap(...)` 也不是內建的授權契約。請勿使用它們來建立
誰可以呼叫函式或釋出敏感資料的規則。未識別的屬性可能會在
發出警告的情況下被接受；編譯成功並不代表該註解會強制執行策略。
請參閱[屬性登錄表](/zh-tw/docs/reference/attribute-registry)。

針對系統呼叫與資源範圍的明確執行時期權限檢查，標準程式庫
提供了獨立的模組 `core.security.permission`
（包含 `check_permission`、`PermissionScope`、`PermissionDenied`），
其運作獨立於值層級權能型別與編譯器分類註解之外。

## 值層級的權能限制 {#capability-restrictions-on-values}

語言本身提供了一種獨立的權能限制型別形式
`T with [Read, Write]`。它描述的是對某個值的限制，
而非授予函式權限。關於支援的型別關係與其限制，
請參閱[權能衰減](/zh-tw/docs/architecture/overview#9-a-capability-may-be-given-away-never-acquired)。

這些限制不會實作使用者驗證，也不會從執行時期安全性標籤
推導權限。應用程式程式碼必須在受保護的操作執行之前，
自行驗證憑證並套用其授權策略。

## 執行時期標籤與降級解密 {#runtime-labels-and-declassification}

[`core.security.labels`](/zh-tw/docs/stdlib/security/labels)
提供執行時期的分類標籤。`Labeled<T>` 具有一個執行時期的
`Label` 欄位，而非標籤型別參數。其 API 沒有 `declassify(Labeled<T>)`
函式、受權能閘控的提取器，也沒有針對標籤變更的自動稽核機制。

該模組的 `combine` 回呼會接收原始值。其輸出標籤並不會限制
該回呼可以傳送至日誌或其他輸出的內容。請直接檢視這些操作，
不要依賴 `@cap` 註解或推斷出的降級解密報告。

## 編譯器分類註解 {#compiler-classification-annotations}

編譯器對 `@classification` 與 `@declassify` 的處理與執行時期的
`Labeled<T>` 標籤是分開的。在分類向下流走訪器
（classification down-flow walker）中，函式上的 `@declassify`
會使該函式的主體被略過。它不會提取 `Labeled<T>`、不會要求
`@cap` 授權，也不會證明釋出資料是安全的。

一般編譯管線會在較高的 `mls_level` 下強制執行宣告與
上下文邊界檢查。呼叫分類走訪器並未整合至該管線中，且其
分類輔助資料（sidecar）也不提供詞法或匯入簽章的追蹤。
因此，通過宣告檢查並不能證明無干擾性（noninterference），
也無法防止所有跨程序的資訊洩漏。

註解讀取器與走訪器定義於
[`verum_types::infer`](https://github.com/verum-lang/verum/blob/main/crates/verum_types/src/infer/mod.rs)
與
[`infer/env.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_types/src/infer/env.rs)。
執行時期標籤不會自動設定此分析。在檢視資料流時，
請將註解處理、應用程式授權與執行時期標籤比較
視為各自獨立的關注點。

## 相關指引 {#related-guidance}

- [標籤](/zh-tw/docs/stdlib/security/labels) — 匯出的 API、標籤排序
  與回呼限制。
- [安全性指南](/zh-tw/docs/guides/security) — 應用程式安全性實務。
- [權能限制型別](/zh-tw/docs/language/types#capability-restricted-types)
  — 值層級的型別語法。
