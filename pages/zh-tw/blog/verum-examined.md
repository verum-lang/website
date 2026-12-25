---
id: "page:/zh-tw/blog/verum-examined"
slug: "/zh-tw/blog/verum-examined"
title: "為何 Verum 在一處接受連接埠 0，卻在另一處拒絕它"
description: "比較兩個標準程式庫呼叫、捕捉 65535 處的錯誤，並了解為何驗證器會通過一個拒絕所有連接埠的函式。"
publishedAt: "2026-04-17"
authors: ["Verum Team"]
cover: { src: "/img/blog/verum-examined.svg", width: 960, height: 540 }
tags: ["scripting", "testing", "contracts", "verification"]
locale: "zh-tw"
canonicalId: "page:/blog/verum-examined"
canonicalSha256: "d9c57ff91a5882ba"
---

# 為何 Verum 在一處接受連接埠 0，卻在另一處拒絕它 {#verum-examined-making-program-intent-checkable}

[Verum 工程部落格](/zh-tw/blog) · 1 / 3 · *發表於 2026-04-17 · Verum Team*

零在 Verum 標準程式庫的某個部分可以正常運作，在另一部分卻會失敗。使用連接埠 0 建立 IPv4 socket 位址，你可以讀回 0；將同一個整數傳入 shell 設定剖析器，卻會得到錯誤。驗證器應該遵循哪一個？

我們需要一個指定**固定連接埠**的設定欄位。這給了我們一條精確的規則：接受從 1 到 65535 的每個整數，並拒絕其他所有值。我們將把一個小型實作與標準程式庫做比較、引入一個相差一位數的錯誤，然後交給驗證器一個差勁得多、但它卻能證明正確的實作。

## 哪個操作會接受零？ {#a-language-surface-that-exposes-intent}

[`SocketAddrV4.new`](https://github.com/verum-lang/verum/blob/main/core/net/addr.vr) 會建構一個位址，其範圍包含零。[`PortNumber.parse`](https://github.com/verum-lang/verum/blob/main/core/shell/verify.vr) 接受一個整數並回傳 `Result`，其下界為一。我們無須開啟 socket 就能呼叫這兩者。

將以下內容儲存為 `ports.vr`。第一行會讓檔案進入[指令碼模式](/zh-tw/docs/getting-started/script-mode)，使呼叫能直接與函式宣告寫在一起。

```verum
#!/usr/bin/env verum
mount core.shell.verify.{PortNumber};
mount core.net.addr.{Ipv4Addr, SocketAddrV4};

fn valid_port(n: Int) -> Bool { n > 0 && n < 65536 }

fn sample(n: Int, expected: Bool) {
    let parsed = PortNumber.parse(n).is_ok();
    let ours = valid_port(n);
    print(f"{n} parser={parsed} policy={ours}");
    assert(parsed == expected);
    assert(ours == expected);
}

let addr = SocketAddrV4.new(Ipv4Addr.localhost(), 0);
assert(addr.port() == 0);
sample(443, true);
sample(-1, false);
sample(0, false);
sample(1, true);
sample(65534, true);
sample(65535, true);
sample(65536, false);
```

```sh
verum check ports.vr
verum run --interp ports.vr
```

位址斷言通過。直譯器印出以下幾列並成功結束。

```text
443 parser=true policy=true
-1 parser=false policy=false
0 parser=false policy=false
1 parser=true policy=true
65534 parser=true policy=true
65535 parser=true policy=true
65536 parser=false policy=false
```

既然我們已經有兩個實作可以比較，為何還要提供 `expected`？如果兩者碰巧都接受零，它們會彼此一致，卻違反設定規則。每個斷言都是將結果與寫入測試案例中的判定做比較。

## 斷言失敗前的最後一行 {#verification-results-have-different-meanings}

僅在 `valid_port` 中，將 `n < 65536` 改為 `n < 65535`，並執行相同指令。兩個運算式的型別都是 `Bool`，因此 `check` 依然會成功。直譯器則會執行到這兩列。

```text
65534 parser=true policy=true
65535 parser=true policy=false
```

`sample` 中的第二個斷言失敗，程序以結束碼 1 終止。閱讀測試報告時，缺少 65536 那一列很關鍵：該案例確實存在於檔案中，但這次執行從未觸及它。請還原原本的比較式。

## 找出打破規則的輸入 {#types-and-contracts-make-requirements-inspectable}

將述詞放入獨立檔案 `policy.vr`。使用需求中的含端點上下界來撰寫[後置條件](/zh-tw/docs/verification/contracts)，並在函式主體中保留不含端點的上界。

```verum
fn valid_port(n: Int) -> Bool
    ensures result == (1 <= n && n <= 65535)
{
    n > 0 && n < 65536
}
```

```sh
verum check policy.vr
verum verify policy.vr
```

驗證報告顯示 `1 proved`。為了尋找違規情況，驗證器需要找出一個讓函式主體與後置條件結果不一致的整數。在整數域中，嚴格小於 65536 的最大值是 65535；在另一端，大於零的最小整數是一。這兩個運算式在該範圍內外皆完全一致。

在 `policy.vr` 的函式主體中進行相同修改，並保持 `ensures` 不變。這次 `verify` 會以失敗結束並給出以下反例。

```text
n = 65535
result = false
```

驗證器沒有收到任何連接埠範例清單。它的輸入只有一個函式，以及一項關於其回傳值的斷言。若發生逾時，或報告中沒有任何驗證義務，這項斷言就會處於未決狀態。

## 一個通過驗證卻拒絕所有連接埠的函式 {#packages-and-foundations-need-an-auditable-trust-boundary}

程式碼審查中常見的一則看似合理的意見是：「確保所有被接受的連接埠都在範圍內」。請試著在 `weak.vr` 中寫下這項需求。

```verum
fn valid_port(n: Int) -> Bool
    ensures !result || (1 <= n && n <= 65535)
{
    false
}
```

```sh
verum verify weak.vr
```

報告再次顯示 `1 proved`。從左到右閱讀 `!result || …`：每當函式拒絕一個連接埠時，第一項就已經為真，沒有任何輸入會迫使第二項發揮作用。

只將 `!result ||` 替換為 `result ==`，並再次驗證該檔案。在原本的雙向等價規則下，我們的執行找出了 `n = 1` 與 `result = false`。任何落在允許範圍內的整數都會暴露同一個缺陷。

## 測試套件中應該保留什麼 {#dependencies-computation-and-architecture-answer-different-questions}

將零的案例保留在兩個程式庫呼叫旁邊，它記錄了哪個 API 符合這個欄位。保留 65535 的案例，因為它能區分兩種上界寫法。此外，在審查新合約時，試著把函式主體替換為常數；如果證明依然能通過，請檢查你寫下的需求究竟涵蓋了哪一個推論方向。

`policy.vr` 的證明涵蓋了整數述詞；指令碼則在七組輸入上檢查了剖析器。這兩個練習都沒有剖析設定字串，也沒有嘗試繫結位址。部署檢查仍然需要進行實際繫結並處理連接埠已被佔用的情況。

[下一篇文章](/zh-tw/blog/architecture-as-types)探討寫入端何時可以確認一項變更；[第三篇文章](/zh-tw/blog/ai-agents-tests-and-proofs)則檢視一個在保留所有輸出的同時，卻破壞呼叫端條件的變更。
