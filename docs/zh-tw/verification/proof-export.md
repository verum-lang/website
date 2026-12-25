---
sidebar_position: 9
title: "證明匯出"
description: "Verum 文件：證明匯出。"
locale: "zh-tw"
canonicalId: "verification/proof-export"
canonicalSha256: "f1d710e5d2eacbc7"
slug: "/zh-tw/docs/verification/proof-export"
---

# 證明匯出 {#proof-export}

`verum export` 目前會在建立輸出檔案之前**拒絕** Lean、Coq、Dedukti、Metamath 與 Agda 證明目標。專案匯出器尚未將確切的有型別原始碼陳述傳遞至這些轉譯器中。印出 `axiom name : Prop`、`sorry`、`Admitted` 或未知的證明主體並無法確立該陳述。來源引文或出處（provenance）輔助檔亦無法彌補這段缺失的轉譯。

這項拒絕動作會保留使用者既有的輸出內容，並發出明確的不支援診斷訊息。重複執行指令不會覆寫舊的產物，也不會靜默將其替換為鷹架。歷史遺留的鷹架無論先前儲存在何處，都會保持為未完成的遷移輸入。

## 不同的產物類型 {#distinct-artifacts}

| 產物 | 意義 |
|---|---|
| `verum-native/1` 判定 | 由可攜式檢查器重播的確切原生陳述與憑證 |
| `verum-native-funext/1` 判定 | 在明確選擇相依函式外延性（dependent function extensionality）下的原生重播 |
| `verum-source-pi-id/1` 載體 | 實際原始碼加上選定的宣告，於明確的邏輯設定檔下進行推敲（elaborated） |
| `verum-source-finite/1` 載體 | 實際有限函式主體與合約，推敲為全輸入的原生判定 |
| `.vproof` | 在自身輸入合約下可為 `check-proof` 接受的最小封閉憑證 |
| `SmtCertificate` | 具備獨立重播信任邊界的求解器封套；結構重播並不具備證明權威 |
| Typed IR | 程式表示法，而非外部定理證明 |
| OWL 2 輸出 | 本體論表示法，不會自動成為原始碼合約的證明 |
| 歷史出處輔助檔 | 來源歸屬資訊，而非定理憑證 |

目前保留的外部轉譯器屬於實作元件，而非已啟用的專案證明准入路徑。支援的應用項（application）會保留每一個明確引數。當遇到無法忠實轉譯的中間命題、作用域繫結或泛型實例化時，轉譯器會予以拒絕；它不會捨棄這些步驟而僅證明最終結論。單靠格式測試無法確立目標檢查器的接受度。針對實際轉譯後之應用項的獨立 Lean 控制測試，會檢查正確應用項並拒絕帶有錯誤引數的同一應用項。這並不構成一般性轉譯健全性（soundness）的證明。針對目前的原始碼／原生檢查需求，請使用[知識系統設定檔](./knowledge-systems.md)或明確的[有限原始碼函式設定檔](../tooling/native-proof-replay.md#finite-source-function-contracts)。

## 啟用證明目標的條件 {#conditions-for-enabling-a-proof-target}

完整的轉譯必須保留完整的原始碼陳述：繫結器（binders）、宇宙層級（universes）、相依型別、前提、定義以及獲准引入的公理。證明項必須居於（inhabit）其轉譯後的陳述之中；命題本身並不是它的證明。目標檢查器必須在不引入未宣告假設或認許缺口（admitted hole）的前提下重播該證明項。同時必須保留來源／目標識別資訊與檢查器結果。

證明保留性（proof preservation）弱於基礎理論之間的守恆性（conservativity）、忠實性（faithfulness）或等價性。這些性質各自需要獨立的證明。單一一個框架標籤無法確立其中任何一項性質。

專案的准入關卡位於 [`commands/export.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/commands/export.rs)。獨立的原始碼推敲器（elaborator）則位於 [`verum_source_proof`](https://github.com/verum-lang/verum/tree/main/crates/verum_source_proof)。
