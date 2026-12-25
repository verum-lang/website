---
id: "page:/zh-tw/blog/ai-agents-tests-and-proofs"
slug: "/zh-tw/blog/ai-agents-tests-and-proofs"
title: "審查通過所有輸入案例的 AI 修補程式"
description: "修改分支條件後，全部八個斷言都通過；改為破壞其中一個斷言，證明卻依然通過。在 Verum 中重現這兩種結果。"
publishedAt: "2026-10-28"
authors: ["Verum Team"]
cover: { src: "/img/blog/ai-agents-tests-and-proofs.svg", width: 960, height: 540 }
tags: ["ai-agents", "testing", "contracts", "verification"]
locale: "zh-tw"
canonicalId: "page:/blog/ai-agents-tests-and-proofs"
canonicalSha256: "07b16a8cf9907e44"
---

# 審查通過所有輸入案例的 AI 修補程式 {#when-ai-agents-write-the-tests-a-green-build-is-not-enough}

[Verum 工程部落格](/zh-tw/blog) · 3 / 3 · *發佈於 2026-10-28 · Verum Team*

試著和寫程式的 AI 代理進行這項審查練習。詢問它把 `if ready && requested` 簡化為 `if requested` 是否安全。支持簡化的顯然理由是：輔助函式在計算結果時已經檢查了 `ready`，而且測試涵蓋了三個布林輸入的所有組合。

在下方範例中，修改後的程式確實通過了全部八個斷言。驗證器則識別出有兩個輸入會讓呼叫違反輔助函式的合約。我們可以先重現這兩種結果，再反轉實驗，改成只破壞一個斷言。

## 完整的回傳值對照表 {#the-feedback-loop-can-validate-its-own-misunderstanding}

將這份 [Verum 範例](https://github.com/verum-lang/verum/blob/main/crates/verum_source_proof/tests/fixtures/contracted_transition.vr) 儲存為 `contracted_transition.vr`。進入點會針對 `publish` 的每一組輸入各測試一次。這裡的發佈只是一個布林決策，不會有任何訊息離開此行程。

```verum
fn finish(ready: Bool, accepted: Bool) -> Bool
    requires ready
    ensures result == accepted
{
    ready && accepted
}

fn checked_finish(ready: Bool, accepted: Bool) -> Bool
    requires ready
    ensures result == accepted
{
    let permission = ready;
    finish(permission, accepted)
}

fn publish(ready: Bool, requested: Bool, accepted: Bool) -> Bool
    ensures result == (ready && requested && accepted)
{
    if ready && requested {
        checked_finish(ready, accepted)
    } else {
        false
    }
}

fn main() {
    assert(!publish(false, false, false));
    assert(!publish(false, false, true));
    assert(!publish(false, true, false));
    assert(!publish(false, true, true));
    assert(!publish(true, false, false));
    assert(!publish(true, false, true));
    assert(!publish(true, true, false));
    assert(publish(true, true, true));
    print("contracted-transition: all input cases passed");
}
```

請分別執行這三個指令，以免其中一個失敗而掩蓋下一個結果。

```sh
verum check contracted_transition.vr
verum run --interp contracted_transition.vr
verum verify contracted_transition.vr
```

程式會印出 `contracted-transition: all input cases passed`。[驗證報告](/zh-tw/docs/architecture/verification-pipeline)會顯示三個已證明的函式以及 `main: no obligations`。請記住最後這一行。

## 移除一個防護條件 {#more-execution-is-not-necessarily-more-discrimination}

只在 `publish` 中做出這項修改，並重複執行上述三個指令。

```diff
-    if ready && requested {
+    if requested {
```

`check` 成功通過。直譯器印出完全相同的訊息。在驗證報告中，`finish` 與 `checked_finish` 依然通過。失敗出現在 `publish`。

```text
Counterexample:
  ready = false
  requested = true

Violates: call to 'checked_finish' requires ready (precondition)
```

為什麼一個有三個引數的函式，其反例卻沒有包含 `accepted`？把驗證器給我們的兩個值代進去看看。

| `accepted` | 原始路徑 | 修改後路徑 | 兩者回傳值 |
|---|---|---|---|
| `false` | 略過呼叫 | `checked_finish(false, false)` | `false` |
| `true` | 略過呼叫 | `checked_finish(false, true)` | `false` |

這兩個呼叫在 `accepted` 的值產生影響之前就已經違反了 `requires ready`。在直譯器執行過程中，於 `finish` 內求值 `ready && accepted` 仍會得出 `false`。這正好符合第三和第四個斷言的預期。在這張表格中增加再多列，也無法區分這兩條路徑。

如果 AI 代理把兩個輔助函式的 `requires ready` 都刪掉會怎樣？那會改變所有呼叫端被允許做的事，同時也會產生新的驗證義務。對於 `finish(false, true)`，函式本體會得出 `false`，但 `ensures result == accepted` 卻要求 `true`。對合約的任何修改都需要獨立審查。

## 改為破壞測試 {#the-evaluator-itself-can-be-wrong}

還原原本的分支，只修改 `main` 中的最後一個斷言。

```diff
-    assert(publish(true, true, true));
+    assert(!publish(true, true, true));
```

這一次直譯器會在該斷言處中止。驗證器依然回報三個已證明的函式以及 `main: no obligations`。該斷言要求了錯誤的答案，而這三個函式上的合約都沒有任何改變。

以下是各項結果的並排比較。每次修改都從原始檔案開始。

| 原始碼 | `check` | `run --interp` | `verify` |
|---|---|---|---|
| 原始版本 | 通過 | 八個全部通過 | 三個皆已證明 |
| 移除 `ready &&` | 通過 | 八個全部通過 | `publish` 中呼叫前置條件失敗 |
| 反轉最後一個斷言 | 通過 | `main` 中斷言失敗 | 三個皆已證明 |

這兩項小改動本身就在測試審查流程。如果你的自動化流程接受了其中任何一項，你就能看出是哪一項觀察資訊遺失了。

## 檢視單一宣告的證據 {#the-verum-workflow-we-want-to-make-ordinary}

還有第二種檢查該呼叫的方式。這需要 `jq` 與獨立的 [原生原始碼重播工作程式](/zh-tw/docs/tooling/native-proof-replay)。請針對三個版本的 `contracted_transition.vr` 分別在不同的目錄執行以下指令區塊，以保留全部三份報告。

```sh
jq -Rs '{profile: "verum-source-finite/1", declaration: "publish", source: .}' \
  < contracted_transition.vr > request.json
verum-source-replay --worker < request.json > report.json
jq '{status, accepted: .native.accepted, cases: .implementation.input_cases,
     obligations: [.implementation.obligations[]? |
       [.owner.declaration, .kind, .callee.declaration]], diagnostic}' report.json
```

對於原始檔案，結果為 `verified`，且 `accepted` 為 `true`。所選函式有八個輸入案例。報告列出五個驗證義務，其中三個是 `function_contract` 項目，另外兩個 `body_call` 項目分別描述從 `publish` 呼叫 `checked_finish` 以及從 `checked_finish` 呼叫 `finish`。這是原始碼中的兩個呼叫點；我們前面表格中的兩列則是抵達同一個呼叫點的不同輸入。

修改分支後的版本會得到 `rejected`、`accepted` 為 `false`，以及診斷代碼 `type_mismatch`。訊息會點名 `publish` 中的 `BodyCall` 義務。這份原始碼先前已經通過 `verum check`；此處的不匹配是在原生檢查器檢查證明時產生的。

反轉斷言的檔案依然會得到 `verified`。請查看完整報告中的 `source.sha256` 與 `source.span.sha256`：檔案雜湊改變了，而所選宣告的雜湊則維持不變。`main` 會呼叫 `publish`，但檢查 `publish` 及其觸及的輔助函式，並不會檢查其呼叫端的預期。

## 應向 AI 代理要求什麼 {#what-exists-and-what-remains-to-build}

三個工作程式行程都以結束碼 0 退出，包括拒絕證明的那一個。請將請求與完整回應連同確切的原始碼、工具識別資訊與結束狀態一併保存。務必確認所選的宣告與判定結果。如果負向測試的目的是揭露錯誤呼叫，請務必確認報告中出現針對該呼叫的診斷訊息。不支援的語法或資源上限都會讓實驗處於未決狀態。

針對這項修補，請要求 AI 代理說明該防護條件如何在呼叫點確立 `ready`。原本的防護條件做得到，提議的替代寫法卻無法。即使所有回傳值都吻合，上述表格中的任一列都足以說明為什麼應該拒絕這項修補。

[連接埠範例](/zh-tw/blog/verum-examined)測試合約是否完整捕捉了全部需求。[復原範例](/zh-tw/blog/architecture-as-types)則展示兩次重試如何在執行不同工作的情況下產生相同的版本號。
