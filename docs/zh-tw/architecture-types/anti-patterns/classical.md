---
sidebar_position: 2
title: "權能 / 組合核心 (AP-001 .. AP-010)"
description: "前十項 ATS-V 反模式：權能紀律、組合代數、生命週期排序、基礎偏移、語彙層混用、交易 / 資源跨越、CVE 閉包完整性。"
slug: "/zh-tw/docs/architecture-types/anti-patterns/classical"
locale: "zh-tw"
canonicalId: "architecture-types/anti-patterns/classical"
canonicalSha256: "3b834e9daff1f655"
---

# 權能 / 組合核心 (AP-001 .. AP-010) {#capability-composition-core-ap-001-ap-010}

第 1 區段涵蓋直接衍生自八個 [ATS-V 原語](../primitives/overview.md) 與 [CVE 閉包](../cve/overview.md) 紀律的十項核心架構缺陷。本區段中的模式會在 **arch-check**（逐 cog 檢查）或 **post-arch**（跨 cog 協作夥伴解析）期間觸發，且每項都具備針對性的補救方案。

本頁作為操作參考手冊：每個條目均列出 `crates/verum_kernel/src/arch_anti_pattern.rs` 所檢查的述詞、其重要性、具代表性的診斷輸出，以及標準補救方法。

關於目錄的整體結構，請參閱[反模式總覽](./overview.md)。關於述詞層級的形式化定義，請參閱[驗證 → 健全性閘道](../../verification/soundness-gates.md)。

---

## AP-001 — CapabilityEscalation {#ap-001}

**嚴重性：** 嚴格模式下為 error，寬鬆模式下為 warning · **階段：** arch-check · **區段：** core

**述詞。** 當撰寫 `@arch_module(requires: [...])` 時，`forall c ∈ inferred_used_capabilities(cog). c ∈ Shape.requires`。省略 `requires` 欄位不會被視為空約束；一旦明確宣告了 `requires`，cog 本體便不得呼叫該清單之外的任何權能。

**重要性。** 權能宣告是架構的稽核軌跡：若一個 cog *使用了*其未*宣告*的項目，就會形成未經稽核的暴露面。閱讀 `@arch_module` 屬性的稽核員會判定該 cog 無害，但執行期行為卻與之相悖。

**診斷訊息。**
```text
ATS-V-AP-001 [error] in cog `my_app.checkout`:
  Capability/ies not declared in @arch_module(requires): network, persist
  Cog uses 2 capability/ies that are not declared in its
  @arch_module(requires). Add them to the requires list, or remove the usage.
```

**補救方法。** 將推論出的權能加入 `requires` 清單，或從本體中移除該處使用。

```verum
// 變更前 — 本體使用了資料庫讀取，但屬性僅宣告記錄器讀取。
@arch_module(requires: [Capability.Read(ResourceTag.Logger)])
module my_app.checkout;

// 變更後 — 宣告與推論出的權能介面一致。
@arch_module(requires: [
    Capability.Read(ResourceTag.Database("main")),
    Capability.Read(ResourceTag.Logger),
])
module my_app.checkout;
```

---

## AP-002 — CapabilityLeak {#ap-002}

**嚴重性：** error · **階段：** arch-check · **區段：** core

**述詞。** `forall c : Linear ∈ uses(cog). c.scope ⊆ cog.scope`。線性 / 仿射權能（標記為 `@quantity(1)`）必須在核發作用域內消耗完畢，不得逃逸。

**重要性。** 線性權能編碼了不可複製的資源（一次性權杖、必須關閉的檔案控制代碼、必須行使的授權）。讓此類權能逃逸出其核發作用域會破壞多重性契約——呼叫端可能會在無意間重複使用。

**診斷訊息。**
```text
ATS-V-AP-002 [error] in cog `my_app.payment`:
  3 linear/affine capability/ies escape their scope
  A capability marked linear or affine via @quantity(1) was passed beyond
  its declared scope. Linear capabilities must be consumed exactly once
  within their issuing scope.
```

**補救方法。** 在作用域內消耗該權能；若可接受複製使用，則將 `@quantity(1)` 改為 `@quantity(omega)`。

---

## AP-003 — DependencyCycle {#ap-003}

**嚴重性：** error · **階段：** post-arch · **區段：** core

**述詞。** `acyclic(composes_with_graph)`。Cog 不得參與 `@arch_module(composes_with: [...])` 宣告所構成的任何循環。

**重要性。** 架構組合是一片森林，而非一般圖結構。出現循環代表架構沒有良基的建構順序——各 cog 互相依賴且缺乏基底案例。這通常意味著缺少一個用來打破循環的協定邊界。

**偵測範圍。** 任何包含該 cog 的循環（自環，或兩個以上 cog 構成的強連通分量）皆會觸發此規則。僅可達下游*某個*循環分量**不會**觸發——此檢查只問該 cog 本身是否參與循環，而非是否能到達下游的循環。

**診斷訊息。**
```text
ATS-V-AP-003 [error] in cog `my_app.alpha`:
  Cog my_app.alpha participates in a dependency cycle
  Cog my_app.alpha appears in a cycle of @arch_module(composes_with)
  declarations. Architectural composition graphs must be acyclic.
```

**補救方法。** 透過引入協定邊界（讓兩個 cog 共同使用的 `type ... is protocol { ... }`）或將共用關注點抽取至第三個 cog 來打破循環。

---

## AP-004 — TierMixing {#ap-004}

**嚴重性：** error · **階段：** arch-check · **區段：** core

**述詞。** `forall callee_tier. caller.at_tier.compatible_with(callee_tier)`。層級相容性（依 `tier_compatible_with` 與核心 `verum_kernel::arch::Tier::compatible_with`）：

- 同層級組合永遠相容。
- `MultiTier(allowed)` 與 `allowed` 中的每個層級相容。
- `Check` 層級與所有執行期層級（`Interp`、`Aot`、`Gpu`）皆不相容，因為它僅用於型別檢查。
- 若無明確的層級橋接，不同執行期層級之間不相容。

**重要性。** Tier 0（`Interp`）、Tier 1（`Aot`）與 Tier 2（`Gpu`）各自具有不同的執行語意、呼叫慣例與執行期不變量。未經明確橋接而跨層級呼叫會破壞層級隔離。

**補救方法。** 將 `at_tier` 改為包含被呼叫層級的 `MultiTier`，或引入明確的 `@bridge_tier(from: Tier.X, to: Tier.Y)` 標註（由 `verum_kernel::arch_parse::parse_bridge_tier` 解析）來描述跨層級邊界。

---

## AP-005 — FoundationDrift {#ap-005}

**嚴重性：** error · **階段：** post-arch · **區段：** core

**述詞。**
`forall (A, B) ∈ composes. A.foundation = B.foundation ∨ A.foundation ⊑ B.foundation ∨ B.foundation ⊑ A.foundation`。
兩個 cog 僅在其基礎相同，或其中一方被另一方*直接包含*（僅限典型包含關係：`Mltt → Cic` 與 `Hott → Cubical`）時才可組合。跨典範組合需要透過 `@framework(bridge_corpus, ...)` 或 `@arch_corpus(foundation_bridges: [...])` 引用明確的函子橋接。

**重要性。** 基礎（Foundation）承載了後設理論強度假設。將 HoTT cog 與純 ZFC cog 組合會混用截然不同的宇宙提升 / 累積性紀律；若無橋接，在一個基礎中證明的定理便無法在另一個基礎中引用。

**補救方法。** 將基礎對齊（使組合中的 cog 處於相同基礎），或加入能夠忠實轉譯述詞的函子橋接宣告。

---

## AP-006 — RegisterMixing {#ap-006}

**嚴重性：** error · **階段：** arch-check · **區段：** core

**述詞。** `forall citation ∈ proof_body(cog). citation.register ∉ Forbidden`。
依據 CVE §6.7（L6 反哲學不變量），形式定理不得引用權威訴求、現象學、傳統、詮釋性或本體論宣告來源作為承重依據。禁止的語彙層分類定義於 [`ForbiddenRegisterKind`](../../reference/glossary)（`AuthoritativeAppeal`、`Phenomenological`、`Traditional`、`Interpretive`、`OntologicalDeclaration`）。

**重要性。** 形式證明的承重依據必須是結構性的、由核心消解的，或經形式引用的。訴諸權威（「某人如此說」）在證明層級屬於架構缺陷：它無法在遞移引用紀律下進行組合。

**補救方法。** 將遭禁止的語彙層引用替換為結構性 / 核心消解 / 形式引用的參考依據。

---

## AP-007 — TxStraddling {#ap-007}

**嚴重性：** error · **階段：** arch-check · **區段：** core

**述詞。** `forall tx : Affine. !crosses_async(tx)`。仿射交易（於 `@quantity(1)` 下持有）不得跨越其非同步作用域存活。

**重要性。** 跨越 `await` 點持有的交易會造成語意模糊——暫停中的任務是否仍持有該交易的鎖？不同的非同步執行期對此給出不同答案；此架構規則透過結構性禁止來消除該歧義。

**補救方法。** 在 `await` 點之前提交 / 回滾，或將承載交易的區塊重構至 `nursery { ... }` 內，讓結構化並行強制管理作用域。

---

## AP-008 — ResourceStraddling {#ap-008}

**嚴重性：** error · **階段：** arch-check · **區段：** core

**述詞。** `forall h : LinearResource. !escapes_scope(h)`。檔案控制代碼、資料庫連線、互斥鎖——每項線性資源都必須在其核發作用域內釋放（明確關閉或在離開作用域時卸除）。

**重要性。** 線性資源帶有型別系統追蹤的不變量：已關閉的檔案控制代碼不應可讀，已釋放的互斥鎖不應被持有兩次。讓資源逃逸其作用域，意味著這些不變量會洩漏到無法強制執行它們的上下文中。

**補救方法。** 使用 `defer resource.close()` 確保每條退出路徑都在作用域內釋放控制代碼，或透過 `@quantity(1)` 明確將所有權回傳給呼叫端。

---

## AP-009 — LifecycleRegression {#ap-009}

**嚴重性：** error · **階段：** post-arch · **區段：** core

**述詞。** `forall (citing, cited) ∈ citations. citing.lifecycle.rank() ≤ cited.lifecycle.rank()`。
較高階級的產物不得引用階級嚴格更低的產物（只要 `citing.lifecycle.rank() > cited.lifecycle.rank()` 即觸發違規）。階級排序為固定值（依 `lifecycle_rank` 與核心 `verum_kernel::arch::Lifecycle::rank`）：

`Theorem(6) > {Definition, Conditional}(5) > Postulate(4) > Plan(3) > Hypothesis(2) > Interpretation(1) > {Retracted, Obsolete}(0)`。

**重要性。** 引用會傳遞承重強度：一個引用 Hypothesis `[H]` 的 Theorem `[T]`，其強度頂多等同於該假設。標榜為成熟語料的文件不能透過向後引用來暗中削弱自身強度。

**診斷訊息。**
```text
ATS-V-AP-009 [error] in cog `my_app.checkout`:
  Lifecycle theorem cog cites lower-rank: my_app.experimental.zk_proof (hypothesis)
  A cog at lifecycle stage [theorem] cites cogs at lower stages.
  Higher-confidence artifacts must not depend on lower-confidence ones.
```

**補救方法。** 將被引用的產物成熟化至至少與引用方產物相同的階級，或明確將引用方產物降級。

---

## AP-010 — CveIncomplete {#ap-010}

**嚴重性：** 嚴格模式下與針對 `Lifecycle.Theorem` 時為 error（未滿足之義務） · **階段：** arch-check · **區段：** core

**述詞。** `Shape.strict ⇒ Shape.cve_closure.is_fully_closed()`，且無條件成立 `Shape.lifecycle = Theorem(…) ⇒ Shape.cve_closure.is_fully_closed()`。符合任一前提的 cog 必須宣告全部三個 CVE 閉包軸線：

- **C** — 建構性見證（函式或建構子路徑）。
- **V** — 驗證策略（九個 `@verify(...)` 階梯層級之一）。
- **E** — 可執行產物（進入點或稽核指令）。

在 `arch_anti_pattern.rs` 中，當 `strict: true` 時 `check_cve_incomplete` 會發出 `Error`（對非嚴格 cog 則回傳 `None`），而伴隨的 AT-2 閉包檢查 `check_theorem_cve_required_v` 無論是否為 `strict`，都會對 `Lifecycle.Theorem(…)` 以 `Error` 嚴重性發出 `CveIncomplete`（參閱[生命週期 §4.1](../primitives/lifecycle.md)與[紅隊閉包](../red-team.md)）。由於 `AntiPatternCode.CveIncomplete` 被歸類為未滿足之義務（`is_unmet_obligation()`），一般編譯會以相同的穩定代碼將其顯示為警告，而 `verum arch check --strict` 與 `verum audit` 則將其視為失敗錯誤。另請注意，`@arch_module(strict: true)` 在解析階段即要求具備全部三個 CVE 軸線（`ArchParseError.MissingRequired`）。

**重要性。** CVE 閉包是操作層面的工程契約：每個宣告都必須具備建構性見證、驗證機制與可執行產物。缺少任何一個軸線，該宣告便無法在 CVE 紀律下進行組合。

**補救方法。** 補齊缺失的軸線——可採用記錄寫法

```verum
@arch_module(
    cve_closure: CveClosure {
        constructive:        Maybe.Some("explicit_constructor_path"),
        verifiable_strategy: Maybe.Some(VerifyStrategy.Certified),
        executable:          Maybe.Some("verum extract --target=rust"),
    },
)
module my_app.checkout;
```

或採用扁平欄位 `cve_closure_C: "…", cve_closure_V_strategy: Certified, cve_closure_E: "…"`（兩種寫法皆填入相同的三元組）——**或者**將生命週期降級為誠實的狀態（`Definition` / `Conditional` / `Postulate` / `Plan` / `Hypothesis`）。

---

## 另請參閱 {#see-also}

- [反模式目錄總覽](./overview.md) — 包含完整 46 項表格與證明誠實區段（AP-041..AP-046）的索引頁。
- [邊界 / 生命週期 / 權能本體論 + CVE 表達衛生 (AP-011..AP-026 + AP-033..AP-040)](./articulation.md)
- [模態時序反模式 (AP-027..AP-032)](./mtac.md)
- [CVE 三軸閉包](../cve/overview.md)
- [ATS-V 原語 — 權能、基礎、層級、生命週期](../primitives/overview.md)
