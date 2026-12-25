---
id: "page:/zh-tw/blog/architecture-as-types"
slug: "/zh-tw/blog/architecture-as-types"
title: "快取顯示 42。重啟後能留存什麼？"
description: "在 Verum 測試中移動一行程式碼，提前確認寫入完成；接著只遺失請求鍵值，看看為什麼重試會建立版本 43。"
publishedAt: "2026-04-25"
authors: ["Verum Team"]
cover: { src: "/img/blog/architecture-as-types.svg", width: 960, height: 540 }
tags: ["architecture", "ats-v", "testing", "recovery"]
locale: "zh-tw"
canonicalId: "page:/blog/architecture-as-types"
canonicalSha256: "067be108e9dd1c08"
---

# 快取顯示 42。重啟後能留存什麼？ {#architecture-as-types-contracts-that-survive-agent-written-changes}

[Verum 工程部落格](/zh-tw/blog) · 2 / 3 · *發佈於 2026-04-25 · Verum Team*

```text
queued cache=42 recovered=41 ack=true
```

這一行輸出自一個失敗的 Verum 測試。用戶端收到了版本 42 的確認回應。透過快取進行讀取會回傳 42；但只能存取已提交資料列的讀取端，拿到的卻是 41。

只要改動一行程式碼，就能製造出這種落差。我們會把確認回應移到提交操作之前，接著嘗試第二個改動：保留文件內容，但遺失處理重試所需的資訊。整個實驗完全在記憶體中執行，由我們精確決定每次中斷後能留存哪些狀態。

## 用戶端得到了什麼承諾？ {#start-with-questions-the-system-must-answer}

假設有一份文件與一個寫入端。版本 41 的內容為 `"red"`，一個帶有鍵值 7 的請求要求將其替換為 `"blue"`，之後沒有任何後續編輯。我們希望滿足三個條件。

- 一旦用戶端收到成功回應，復原後必須回傳版本 42 與內容 `"blue"`。
- 如果用戶端漏接了回應，以相同鍵值與內容重試已提交的請求時，必須重用版本 42；相同鍵值但內容不同，則必須產生衝突。
- 在未中斷的路徑上，用戶端必須確實收到回應；保持沉默會讓第一個條件變得太容易滿足。

我們會為版本、鍵值與內容的單次原子提交建立模型。快取保存待寫入的資料列，而模擬中斷後只有 `saved` 會留存下來。用戶端會保留自己的觀測狀態 `ack`，因此寫入端發生故障時，無法抹除用戶端已經收到的承諾。

## 在寫入過程的三個時間點停下 {#architectural-analysis-has-a-model-boundary}

在一個空目錄中建立 `tests/recovery.vr`。每次呼叫 `probe` 都會檢視：如果寫入在此刻停止，兩個讀取端分別會看到什麼。接著程式會繼續執行，好讓同一次執行涵蓋下一個中斷點。重試函式只會取得留存下來的資料列與新進請求，其回傳結果則描述接下來該採取什麼行動。

```verum
type Row is { version: Int, key: Int, body: Text };
type Plan is Append(Int) | Reuse(Int) | Conflict;

fn retry(saved: Row, key: Int, body: Text) -> Plan {
    if saved.key != key {
        Plan.Append(saved.version + 1)
    } else if saved.body == body {
        Plan.Reuse(saved.version)
    } else {
        Plan.Conflict
    }
}

fn probe(point: Text, cache: Row, saved: Row, ack: Bool) {
    let warm = cache.version;
    let cold = saved.version;
    print(f"{point} cache={warm} recovered={cold} ack={ack}");
    assert(warm == 42);
    if ack {
        assert(cold == 42);
        assert(saved.body == "blue");
    }
}

fn main() {
    let mut saved = Row { version: 41, key: 6, body: "red" };
    let cache = Row { version: 42, key: 7, body: "blue" };
    let mut ack = false;

    probe("queued", cache, saved, ack);
    assert(retry(saved, 7, "blue") is Plan.Append(42));

    saved = cache;
    probe("committed", cache, saved, ack);
    assert(retry(saved, 7, "blue") is Plan.Reuse(42));
    assert(retry(saved, 7, "red") is Plan.Conflict);

    ack = true;
    probe("delivered", cache, saved, ack);
    assert(ack);
}
```

```sh
verum check tests/recovery.vr
verum run --interp tests/recovery.vr
```

直譯器會印出三行輸出並成功結束。

```text
queued cache=42 recovered=41 ack=false
committed cache=42 recovered=42 ack=false
delivered cache=42 recovered=42 ack=true
```

觀察前兩行輸出。等待回應的用戶端在兩種情況下看到的結果完全相同，透過快取讀取的讀取端也是如此。然而重試時卻必須執行不同的動作：在提交之前必須附加版本 42，在提交之後則必須重用 42。如果測試只檢查重試回傳的版本號，就可能會漏掉這層區別。這正是為什麼斷言同時檢查了變體及其承載資料，也就是 `Append(42)` 或 `Reuse(42)`。

## 讓快取讀取給出虛假的安心感 {#three-axes-three-different-obligations}

將 `ack = true;` 從 `main` 的結尾移到 `probe("queued", cache, saved, ack);` 之前，保留後面的兩個 `probe` 呼叫，並重新執行上述指令。

原始碼依然能通過 `check`。直譯器會印出本文開頭那一行，並以結束碼 1 終止。針對 `warm` 的斷言通過了，但 `if ack` 內的第一個斷言失敗，因為 `cold` 仍然是 41。這正是成功回應存活得比它所描述的資料還久的精確區間。

若要將這段程式保留為[專案測試](/zh-tw/docs/tooling/testing)，請在 `tests` 目錄旁新增一個名為 `Verum.toml` 的檔案。

```toml
[cog]
name = "recovery"
version = "0.1.0"
```

```sh
verum test --interp --test-threads 1
```

測試執行器會找到一個整檔測試。在提前發送回應的情況下，它會回報 `probe` 發生失敗。將那一行放回原本的位置後再執行一次測試，應該會回報一個通過。若缺少清單檔案，測試探索會在程式執行前就停止。

## 只遺失鍵值 {#audit-reports-are-structured-evidence-not-a-blanket-verdict}

從通過測試的版本出發，將 `saved = cache;` 替換為 `saved = Row { version: 42, key: 6, body: "blue" };`，然後再次執行直譯器。前兩行印出的輸出與通過測試那次看起來一模一樣，但預期 `Reuse(42)` 的斷言現在失敗了。

留存下來的資料列帶著前一個請求的鍵值。當鍵值 7 再次送達時，`retry` 會走入第一個分支並提議 `Append(43)`。即使是檢查版本與內容的新讀取端，也會漏看遺失的鍵值。這正是為什麼請求記錄必須與其結果一起提交。

還原該指定陳述式，並試著將 `ack = true;` 完全移除。三次 `probe` 呼叫都會執行完畢，最後的 `assert(ack)` 則會失敗。最後那個斷言檢查的是這支程式中特定的成功路徑；至於真實用戶端必須等待的時間上限，則需要另外的測試來驗證。

## 架構宣告建立了什麼保證？ {#what-the-compiler-actually-checks}

上述兩個改動分別涉及操作順序與資料列內容。你可以在保留完全相同寫入權限的前提下做出這兩種改動。若要查看[架構型別](/zh-tw/docs/architecture-types/primitives)的涵蓋範圍，請將以下宣告另外儲存為 `publisher.vr`。

```verum
@arch_module(
    requires = [Capability.Write(ResourceTag.Database("versions"))],
    lifecycle = Lifecycle.Definition,
)
module example.publisher;
```

```sh
verum arch check publisher.vr --strict --format json
```

在 `modules` 陣列中找出 `example.publisher`。它的 `annotated` 旗標為 true，且 `shape.requires` 記錄了對名為 `versions` 之資料庫的寫入存取權。這個檔案在完全沒有任何寫入端實作的情況下就能通過檢查。

將 `Lifecycle.Definition` 改為 `Lifecycle.Theorem("1.0")` 並再次執行該指令。檢查器會回報 `CveIncomplete`。該生命週期要求具備建構性見證（constructive witness）、驗證策略與可執行產物；單純更改標籤並不會提供上述任何一項。你仍然需要明確指定證據應該要確立寫入端的哪一項性質。

## 該在何處中斷真實的寫入端 {#the-direction-less-annotation-stronger-correspondence}

在這個模型中，單一次指定陳述式就讓整筆資料列變得可復原。在真實的儲存測試中，請找出其合約針對你所關心的故障情形承諾該結果的操作，並在該操作的任一側暫停寫入端。在寫入端之外記錄任何回應、中斷寫入端，然後開啟一個新的讀取端來檢查版本、內容與重試決策；其中也應包含一次在提交後遺失回應的執行情境。

這個範例從未呼叫 `fsync` 或寫入任何檔案。重啟行程可能會讓作業系統快取中的寫入依然完整保留；任何關於斷電復原的主張，都需要能夠捨棄未寫入磁碟資料的測試環境。此外，一旦允許後續編輯，僅保留最近一次請求的鍵值就不再足以辨識更早的重試請求。

[連接埠範例](/zh-tw/blog/verum-examined)展示了看似合理的合約如何放過一個毫無用處的函式；[下一篇文章](/zh-tw/blog/ai-agents-tests-and-proofs)則進一步探討，即使審查者檢查了每一個回傳值，仍可能遺漏什麼。
