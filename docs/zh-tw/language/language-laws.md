---
sidebar_position: 34
title: 語言律則
description: "讓整類缺陷無法表達的良構規則 — 建構子可視範圍界線與布林相等性清晰度。"
locale: "zh-tw"
canonicalId: "language/language-laws"
canonicalSha256: "6eb710511af9503b"
slug: "/zh-tw/docs/language/language-laws"
---

# 語言律則 {#language-laws}

Verum 的設計哲學認為：最有價值的保證，是那些由語言本身使其**無法被違背（inexpressible to violate）**的保證——不是靠 linter 事後捕捉，不是靠編譯器修補，而是根本不屬於這個語言的一部分。本頁記錄了**語言律則（language laws）**：疊加在語法之上的良構規則（well-formedness rules）。語言律則永遠不會改變運算子優先順序或語法解析——它只會拒絕那些語意可能出人意料、悄悄出錯的程式。

語言律則分三個階段推行：**warn**（預設——違規仍可編譯，但會產生診斷訊息）、**strict**（`VERUM_LANGUAGE_LAWS=strict`——違規即視為錯誤），以及最終的預設嚴格模式並保留有文件記載的舊版逃生門。設定 `VERUM_LANGUAGE_LAWS=legacy` 可完全停用這些檢查。

:::caution{title="此模式僅能透過環境變數設定"}
並不存在 `--language-laws` 命令列旗標。執行 `verum check --language-laws=strict` 會以 `error: unexpected argument '--language-laws' found` 失敗結束；該環境變數在每個處理序啟動時讀取一次，因此請在指令前設定：

```bash
VERUM_LANGUAGE_LAWS=strict verum check my_file.vr
```
:::

**Warn 意味著程式仍會編譯成功，且該可疑的名稱解析仍然會發生。** 這正是該階段的設計用意，在閱讀下列律則前值得先看個實例。以下檔案未宣告任何內容，卻提及了一個屬於某個標準程式庫型別、但該檔案從未掛載（mount）的建構子：

```verum
fn main() {
    let x = AdjointReversible;
    print("built");
}
```

```
$ verum check probe.vr
warning<E430>: bare constructor 'AdjointReversible' resolves outside
               this file's mount horizon to 'Reversibility'

$ VERUM_LANGUAGE_LAWS=strict verum check probe.vr
error<E100>: unbound variable: AdjointReversible
error: compilation failed with 1 error
```

請注意 strict 模式會做什麼、不會做什麼：它會撤銷超出可視範圍界線的名稱解析，於是該名稱沒有任何對象可繫結，拒絕便以一般的**未繫結變數（unbound variable）**錯誤呈現。它不會回報成 `E430`，也不會附帶該律則的「請限定名稱或掛載它」提示。當你想知道*為什麼*某個名稱在 strict 模式下變成未繫結時，請查看警告訊息的內容。

## 律則 1 — 建構子可視範圍界線 {#law-1-constructor-visibility-horizon}

裸（未限定的）變體建構子僅在其所屬的和型別位於該檔案的*掛載可視界線（mount horizon）*內時才合法：

* 該型別**宣告於同一個檔案中**，或
* 該型別**被檔案中的明確 `mount` 所指明**（直接指明，或透過大括號清單——掛載一個變體名稱會連帶將其所屬型別帶入可視界線），或
* 該型別屬於三個**前導載體（prelude carriers）**之一：`Maybe`、`Result`、`Ordering`——它們的建構子（`Some`、`None`、`Ok`、`Err`、`Less`、`Equal`、`Greater`）在任何地方皆可裸寫。

在可視界線之外，請以限定寫法書寫建構子：`Type.Variant`。萬用字元掛載（`mount m.*`）會匯入型別與函式，但**不會**擴展裸建構子的可視界線。

```verum
mount core.database.sqlite.native.hooks_api.op.{UpdateOp, UoInsert};

fn ok() -> UpdateOp {
    UoInsert                    // 位於界線內：已明確掛載
}

fn also_ok() -> core.database.sqlite.native.hooks_api.op.UpdateOp {
    UpdateOp.UoInsert           // 限定寫法：永遠合法
}

fn flagged() -> SomeOtherEnum {
    StrayCase                   // E430：位於其型別掛載可視界線之外的裸建構子 ——
                                // 請寫成 `SomeOtherEnum.StrayCase` 或將其掛載。
                                // 在預設階段這是一個 WARNING：此函式仍可編譯，
                                // 而 `StrayCase` 會繫結到所有者解析所選中的目標。
                                // 只有在 `VERUM_LANGUAGE_LAWS=strict` 下才會成為錯誤。
}
```

### 設計原因 {#why}

兩個不同的程式庫模組完全有可能合法地重複使用相同的變體拼字（例如 `UoInsert` 同時作為更新勾點操作*與*稽核事件；十幾個型別都定義了名為 `IoError` 的變體）。若沒有可視界線規則，解析裸建構子就需要仰賴全域消歧義啟發式規則——而任何啟發式規則有時都會*悄悄地*選錯所屬型別，進而建構出錯誤型別或錯誤標籤的值。可視界線讓建構子的所屬型別成為**檔案內的區域性、決定性事實**：要嘛恰好只有一個已掛載的型別宣告了該名稱，要嘛程式中已明確寫明。

診斷碼：`E430`（超出可視界線，並附帶列出候選所有者的「你是不是要找…」建議）與 `E431`（可視界線內有兩個型別宣告了相同的建構子——請使用限定寫法以消除歧義）。

```verum
public type A is Pending | Done;
public type B is Pending | Failed;

let x = Pending;      // E431: bare constructor 'Pending' is ambiguous between visible owners A, B
let y = A.Pending;    // 明確限定：無歧義
```

無論宣告順序為何都會發出 `E431`——調換 `A` 與 `B` 的順序會產生完全相同的歧義診斷，而不會悄悄挑選其中一個所有者。在預設的 **warn** 階段下，型別檢查器會回報 `E431`，且位元組碼降階（bytecode lowering）仍會拒絕未解決的歧義建構子；在 `VERUM_LANGUAGE_LAWS=strict` 下，`E431` 則為硬性錯誤。只要提供預期的所有者型別（例如函式參數或回傳型別標註）或限定建構子（`A.Pending`），就能清楚解決歧義。

## 律則 2 — 布林相等性清晰度 {#law-2-boolean-equality-clarity}

在裸 `&&` / `||` 鏈中，當 `==` 或 `!=` 的**兩個運算元皆為 `Bool`** 且相鄰的合取項（conjunct）同樣是布林原子時，該相等性運算式必須加上括號：

```verum
fn law(a: Bool) -> Bool
    ensures (a && a) == a       // 明確加上括號：沒問題
{
    a
}

fn vacuous(a: Bool) -> Bool
    ensures a && a == a         // E432：會被解析為 `a && (a == a)`，
                                // 其實質上就只是 `a` —— 由於運算元皆為 Bool，
                                // 兩種解讀都能通過型別檢查，因此錯誤解析是無聲的
{
    a
}
```

一般的比較運算不受影響 —— `x == a || x == b` 與 `n >= 0 && flag == true` 皆維持原樣。

### 設計原因 {#why-1}

在 Verum 中如同大多數語言，`==` 的優先順序高於 `&&`，而且這點不會改變——更動優先順序會悄悄重新解析現有程式，這是比任何編譯錯誤都更糟的遷移風險。這裡的問題範圍更精準：當運算元都是布林值時，*兩種*括號結合方式都能通過型別檢查，因此沒有任何機制能告訴你程式的意思與你所想的不同。在 `requires`/`ensures` 子句中，這是最糟糕的失敗模式——一個寫錯的布林律則可能會變成恆真式（tautology）並*虛假地通過證明（prove vacuously）*。這條律則將那種無聲的語意偏差轉化為 `E432`，並將實際的解析樹與兩種加括號後的讀法一併印出。

## 律則 3 — 不可反駁繫結 {#law-3-irrefutable-binding}

有三個位置會恰好對單一值進行恰好一次的繫結，因此用於這些位置的模式（pattern）必須每次都能匹配成功：**函式參數**（匹配呼叫端傳入的任何值）、一般的 **`let`**，以及**推導式中的 `let` 子句**（每一列繫結一次）。

```verum
let n = 5;
let 7 = n;                       // E429：字面值只匹配眾多值中的一個
let 1..=9 = n;                   // E429：範圍模式，同樣的問題
let 1 | 2 = n;                   // E429：多重選項可能匹配失敗

set{ y for x in xs let 7 = x }   // E429：此子句每一列繫結一次
```

可反駁（refutable）的情況有其專屬語法——`let … else { … }`——而推導式則是在繫結*之前*先以 `if` 子句進行過濾：

```verum
let Maybe.Some(x) = v else { return; };

set{ pair.1
     for email in addresses
     if email.split_once(&"@") is Maybe.Some(_)
     let pair = email.split_once(&"@").unwrap() }
```

### 設計原因 {#why-2}

匹配失敗的模式不會繫結任何東西，而且沒有任何提示。這個問題最先是在函式參數上被發現的：宣告為傳回 `Int` 的 `fn handle(Event.Keypress(code): Event)` 在被傳入 `Event.Click(999)` 呼叫時，竟傳回了一個原始變體控制代碼（variant handle）——沒有 panic，也不是 payload，而是錯誤型別的錯誤值。推導式的情況更糟，因為它的降階是一次無條件的繫結且沒有任何匹配檢查：該繫結會持有一個未經檢查的 payload 槽位，第一次讀取其欄位就會解參考空指標（dereference null）。

與律則 1 和律則 2 不同，這條律則沒有分階段推行——E429 在上述三個位置一律直接報錯，沒有警告模式，因為在任何解讀下該程式都不可能正常運作。

:::caution{title="變體部分的檢查尚未強制執行"}
不帶 `else` 的 `let Maybe.Some(x) = v;` 目前仍會被接受，且仍會繫結未經檢查的 payload。要判斷某個變體是否可反駁需要已解析的型別資訊——在單一變體的 newtype 上寫 `let UserId(n) = id;` 永遠能匹配且必須保持合法——然而目前觸發 E429 的檢查只讀取了模式的語法結構。原始碼樹中完全沒有任何不帶 `else` 的限定寫法 `let Type.Variant(…)`，而既有五處解構變體的地方都已經使用了 `let … else`。這項普查只需要一行指令，而它印出的數字正是關鍵所在：

```bash
grep -rnE '^\s*let\s+[A-Z][A-Za-z0-9_]*\.[A-Z][A-Za-z0-9_]*\(' \
     --include='*.vr' core vcs core-tests tests \
  | tee /dev/stderr | grep -vc else
```

標準錯誤輸出會印出五行，而輸出結果為 `0` —— 沒有任何一處缺少 `else`。只要型別擁有多於一個變體，請務必使用 `let … else` 寫法。
:::

## 與驗證的互動 {#interaction-with-verification}

律則 1 與律則 2 最初是為了證明介面而存在的。虛假通過的 `ensures` 比失敗的更危險；繫結到錯誤所有者的建構子會產生針對錯誤型別的證明義務（obligation）。在 `@verify(thorough)` 與決定性（deterministic）設定檔下，這些律則的 strict 模式是隱含啟用的。律則 3 則不需要分階段——未曾發生的繫結根本無法承載關於自身數值的證明義務。
