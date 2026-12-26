---
sidebar_position: 2
title: 你的第一個小時
description: 開啟 Studio 工作區、執行程式與指令碼，並驗證有界函式合約。
locale: "zh-tw"
canonicalId: "getting-started/first-hour"
canonicalSha256: "9c039ec0d42d5b4d"
slug: "/zh-tw/docs/getting-started/first-hour"
---

# 你的 Verum 第一個小時 {#your-first-hour-with-verum}

使用 Studio 編輯並檢視原始碼，再用同一套 Verum 工具鏈來執行程式與驗證函式合約。以下每個範例都是一個完整的檔案。

## 開啟工作區 {#open-a-workspace}

[安裝 Verum](/zh-tw/docs/getting-started/installation)，建立一個空目錄並開啟它：

```bash
mkdir verum-experiments
cd verum-experiments
verum studio .
```

開啟命令列印出的 URL，並妥善保管其中的工作階段憑證。如果你的安裝版本未包含 Studio 命令，請依照[獨立建置 Studio 說明](/zh-tw/docs/tooling/studio#start-a-workspace)進行。

Studio 提供檔案總管、編輯器與結果面板。將滑鼠游標停在動作圖示上，即可查看名稱與快速鍵。開啟設定可變更介面語言或鍵盤快速鍵配置。Studio 在本機執行，並以你的帳號權限執行程式；請務必使用你信任其程式碼的工作區。

## 執行完整程式 {#run-a-complete-program}

將以下內容存為工作區中的 `main.vr`，重新整理檔案總管並開啟它：

```verum
fn square(value: Int) -> Int {
    value * value
}

fn main() {
    print(square(7));
}
```

選擇 **Check source**（**Check** 按鈕），接著選擇 **Run source**（**Run**）。程式會印出 `49`。當編輯器處於焦點時，按 Command/Ctrl + Shift + Enter 會執行 **Check source**，按 Command/Ctrl + Enter 會執行 **Run source**。這兩個動作都會使用已送出的編輯器緩衝區內容，因此尚未存檔的修改也能擁有獨立的結果。按 Command/Ctrl + S 可將原始碼儲存至磁碟。

對應的終端機命令則會使用已儲存的檔案：

```bash
verum check main.vr
verum run --interp main.vr
```

將引數改為 `8` 並再次執行，輸出會變成 `64`。在採用較早的執行結果評估目前程式碼之前，請先在結果面板中確認所選執行的原始碼識別資訊與狀態。執行成功只能確認該筆輸入的執行結果，並不能證明該函式對所有整數皆成立。

## 試用指令碼 {#experiment-with-a-script}

將以下內容存為 `experiment.vr` 並在 Studio 中開啟：

```verum
#!/usr/bin/env verum
let answer = 6 * 7;
print(answer);
```

選擇 **Run source**（**Run**）即可印出 `42`。開頭的 shebang 會啟用指令碼剖析模式，允許在沒有 `fn main()` 的情況下撰寫頂層陳述式。儲存後的同一份指令碼也可以直接執行：

```bash
verum experiment.vr
```

指令碼與應用程式共用 Verum 的語言特性與標準程式庫。關於引數、權限與執行後端，請參閱[指令碼模式](/zh-tw/docs/getting-started/script-mode)。

## 驗證有界合約 {#verify-a-bounded-contract}

將以下完整程式存為 `increment.vr`：

```verum
@verify(formal)
fn increment(value: Int) -> Int
    requires value >= 0 && value <= 99
    ensures result > value
{
    value + 1
}

fn main() {
    print(increment(41));
}
```

前置條件將接受的輸入限制在 `0` 到 `99` 之間，在此範圍內加 1 不會使 `Int` 溢位。後置條件則要求回傳值必須大於輸入值。在終端機中要求驗證此函式：

```bash
verum verify increment.vr --function increment --timeout 15
```

摘要行會分別回報每個結果分類——針對此檔案為：
`Summary: 1 proved, 0 tactic-checked, 0 assumed, 0 admitted, 0 failed, 0 timeout, 0 skipped, 1 without obligations`
（其中 `1 without obligations` 即為 `main`）。請確認 `proved` 為 `1`，且 `failed`、`timeout` 與 `skipped` 皆為 `0`。這是形式化驗證引擎針對所選函式及其宣告合約在驗證器模型下所得出的結果，並不代表對整個應用程式、編譯器或所有執行期行為的證明。逾時或略過的義務（obligation）皆不視為證明成功。

將 `value + 1` 改為 `value - 1` 並執行相同的驗證命令。後置條件會失敗；報告將提供反例，且命令會以失敗狀態結束。繼續前請先還原原本的實作。

Studio 的 **Check a declaration** 動作（Alt + Shift + Enter）可檢查 **Logical theorem** 宣告與 **Finite function contract** 宣告（布林與無欄位變體函式）。對於像 `increment` 這類整數算術函式合約，請使用上方的 CLI `verum verify` 命令；模組檢查與執行成功皆無法取代形式化驗證。

## 繼續學習 {#continue-learning}

- [語言導覽](/zh-tw/docs/getting-started/tour) — 型別、函式與控制流程。
- [Studio](/zh-tw/docs/tooling/studio) — 專案導覽、診斷資訊、經審查的代理人編輯與綁定原始碼的結果。
- [REPL](/zh-tw/docs/tooling/repl) — 適合簡短實驗的終端機互動工作階段。
- [漸進式驗證](/zh-tw/docs/verification/gradual-verification) — 合約與驗證層級。
