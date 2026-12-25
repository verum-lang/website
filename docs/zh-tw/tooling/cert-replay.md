---
sidebar_position: 20
title: SMT 憑證檢查
description: "Verum 文件：SMT 憑證檢查。"
locale: "zh-tw"
canonicalId: "tooling/cert-replay"
canonicalSha256: "5fda9d1c9065a9b1"
slug: "/zh-tw/docs/tooling/cert-replay"
---

# SMT 憑證檢查 {#smt-certificate-inspection}

`verum cert-replay` 用於檢查 SMT 憑證格式並收集配接器（adapter）結果。僅限核心（kernel-only）的配接器會檢查主體雜湊、已辨識的理論、語法與已註冊的規則名稱。它**不會**驗證從前提到結論之每一步推論的邏輯有效性。其成功結果為 `StructuralOnly`，而非 `Accepted`。

一份憑證可能包含錯誤的結論，卻同時擁有一個新鮮計算且完全吻合的雜湊值。同樣地，辨識出名稱 `refl` 並不能證明其結論中的兩個項相等。完整性與規則名稱涵蓋率是實用的診斷資訊，但兩者皆無法將 SMT 求解器從可信計算基（TCB）中移除。

針對原生證明項，請使用[原生判斷重播](./native-proof-replay.md)，它會使用兩個 Verum 原生檢查器來檢查精確的陳述。

## 命令 {#commands}

```sh
verum cert-replay replay --backend kernel_only --cert proof.cert.json --output json
verum cert-replay cross-check --cert proof.cert.json --require-consensus --output json
verum cert-replay formats --output json
verum cert-replay backends --output json
```

`replay` 與 `cross-check` 永遠會保留核心檢查結果。當僅有結構性證據可用時，兩者都會傳回非零結束狀態，包括未指定 `--require-consensus` 的 `cross-check`。失敗時仍可取得純文字、JSON 與 Markdown 格式的報告。缺少所請求的配接器或工具也會導致無法成功；移除 `--require-consensus` 並不會繞過這些要求。

外部推論重播配接器尚未實作。選取任何外部求解器重播配接器都會產生一個 `Error`，指出該缺席的配接器名稱。安裝求解器執行檔並不會實作該配接器。測試替身（test doubles）僅存在於單元測試建置中，無法透過 CLI 選取。列出某個後端或格式並不代表支援語意重播。

## 結果權威性 {#result-authority}

| 結果 | 意義 |
| --- | --- |
| `StructuralOnly` | 已檢查完整性與語法；推論有效性尚未確立。 |
| `Accepted` | 所選配接器回報重播成功。必須明確識別其實作與信任邊界。 |
| `Rejected` | 檢查或重播拒絕了該產物；請檢視診斷階段。 |
| `ToolMissing` | 所請求的配接器無法執行。 |
| `Error` | 重播未能產生可用的結果。 |

原生定理認證需要良構（well-formed）的陳述、針對該陳述完成檢查的證明項、明確的假設，以及忠實於原始碼的推演（elaboration）。跨格式認證另外還需要保留陳述語意的翻譯，以及目標系統的實際檢查。單憑憑證檔案名稱或成功的匯出命令，皆無法證明已滿足這些義務。
