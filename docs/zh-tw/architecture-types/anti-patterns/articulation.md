---
sidebar_position: 3
title: "邊界 / 生命週期 / 權能本體論 + CVE 表達衛生 (AP-011..AP-026 + AP-033..AP-040)"
description: "邊界、生命週期與權能本體論反模式 (AP-011..AP-026) 以及 CVE 表達衛生區段 (AP-033..AP-040)：階層可容許性、邊界不變量、訊息宣告、驗證、決定性、權能風格、生命週期遞移性、宣告偏移、基礎對齊與 CVE 表達紀律。"
slug: "/zh-tw/docs/architecture-types/anti-patterns/articulation"
locale: "zh-tw"
canonicalId: "architecture-types/anti-patterns/articulation"
canonicalSha256: "1ddb5d6f5c568d50"
---

# 邊界 / 生命週期 / 權能本體論 + CVE 表達衛生 (AP-011..AP-026 + AP-033..AP-040) {#boundary-lifecycle-capability-ontology-cve-articulation-hygiene-ap-011-ap-026-ap-033-ap-040}

本頁涵蓋取自兩個區段的 **24 項反模式**：

- **AP-011..AP-026（16 項模式）** — 邊界、生命週期與權能本體論。涵蓋**權能本體論**（線性 / 仿射 / 相關 / 無限制風格）、**邊界紀律**（訊息宣告、驗證、不變量）與**生命週期 / 基礎遞移性**（遞移引用鏈、宣告與本體偏移、基礎與內容對齊）。
- **AP-033..AP-040（8 項模式）** — CVE 表達衛生。涵蓋 cog 如何*表達*其建構性 / 可驗證性 / 可執行性（Constructive / Verifiable / Executable）的消解：使用已撤回引用、缺乏成熟計畫的假設、成熟語料中的詮釋、觀察者冒用、無界稽核、隱式基底、錨定過度延伸，以及沒有明確算子見證的自我參照。

本頁上的模式會在 **arch-check**（針對 `Shape` 與 [`DiagnosticContext`](../../reference/glossary) 的逐 cog 述詞）或 **post-arch**（遍歷 cog 圖的遞移述詞）時觸發。

每個條目皆改寫自 `crates/verum_kernel/src/arch_anti_pattern.rs` 所強制執行的述詞。關於完整的 46 項模式目錄索引，請參閱[反模式總覽](./overview.md)與[目錄索引](./coherence.md)。

---

## AP-011 — AbsoluteBoundaryAttempt {#ap-011}

**嚴重性：** error · **階段：** arch-check · **區段：** ontology

**述詞。** `Shape.stratum ≠ MsfsStratum.LAbs`。宣告 `stratum: MsfsStratum.LAbs` 的 cog 違反了 AFN-T α（MSFS 定理 5.1）：絕對基礎階層依構造即恆為空。

**重要性。** `LAbs` 是 MSFS 層級體系中代表「體系之外」的標記；一個*宣稱*隸屬 `LAbs` 的 cog 等同於斷言已被 AFN-T α 反駁的命題。此檢查旨在保護[反射塔](../../verification/reflection-tower)免於無聲的階層損毀。

**補救方法。** 依據該 cog 在模空間（moduli space）中的實際位置，將階層變更為 `{LFnd, LCls, LClsTop}` 之一。

---

## AP-012 — InvariantViolation {#ap-012}

**嚴重性：** error · **階段：** post-arch · **區段：** ontology

**述詞。** `forall (boundary, invariant, holds) ∈ DiagnosticContext.boundary_invariant_status. holds == true`。在 `preserves` 中宣告的每一項 `BoundaryInvariant`（`AllOrNothing`、`DeterministicSerialisation`、`AuthenticatedFirst`、`BackpressureHonoured`、`CustomInvariant(Text)`）都必須由該 cog 的實作所維持。

**重要性。** 邊界不變量是雙方共同釘選的契約。一個*宣告*了 `AllOrNothing` 卻允許部分狀態流量的邊界，其交易語意並不健全——下游消費者仰賴該契約獲得遵守。

**補救方法。** 從 `preserves` 移除該不變量（承認較寬鬆的契約），或重構本體以遵守該不變量（例如透過協調器或兩階段提交來包裝狀態更新）。

---

## AP-013 — DanglingMessageType {#ap-013}

**嚴重性：** error · **階段：** arch-check · **區段：** ontology

**述詞。** `DiagnosticContext.dangling_message_types.is_empty()`。cog 本體所傳送或接收的每一個跨模組訊息型別，都必須在邊界的 `messages_in` 或 `messages_out` 清單中宣告。

**重要性。** 未宣告的跨模組流量會造成無聲的結構描述偏移：消費者無法驗證跨越邊界的內容，稽核器也無法驗證傳送端與接收端之間的相容性。

**補救方法。** 將每一個跨邊界型別以已宣告的 `MessageType`（例如 `core.architecture.types` 中的 `MessageType.TypedMessage(name, schema_hash)`）加入邊界的 `messages_in` / `messages_out` 清單，並搭配具型別的 `WireEncoding`（`VerumNative`、`ProtoBuf(Text)`、`JsonEncoding(Text)` 或 `MsgPack`；避免使用無正當理由的 `RawBytes`）。

---

## AP-014 — UnauthenticatedCrossing {#ap-014}

**嚴重性：** error · **階段：** arch-check · **區段：** ontology

**述詞。** `boundary.physical_layer == BoundaryPhysicalLayer.NetworkLayer ⇒ BoundaryInvariant.AuthenticatedFirst ∈ boundary.invariants`（透過 `DiagnosticContext.network_boundaries_without_auth` 檢查）。每一個網路邊界都必須宣告 `BoundaryInvariant.AuthenticatedFirst`。

**重要性。** 未啟用優先驗證的網路流量會允許未經驗證的指令跨越信任邊界。此檢查將「在處理酬載前先進行對等方驗證」列為明確的架構要求。

**補救方法。** 將 `BoundaryInvariant.AuthenticatedFirst` 加入邊界的 `invariants` 清單，並接上對應的驗證機制（mTLS、TLS 用戶端憑證、OAuth2 bearer 權杖或 SPIFFE 身分）。

---

## AP-015 — DeterministicViolation {#ap-015}

**嚴重性：** error · **階段：** arch-check · **區段：** ontology

**述詞。** `DiagnosticContext.deterministic_violations.is_empty()`。每個標註 `@deterministic` 的函式皆不得呼叫非決定性原語（系統時間、亂數產生、檔案系統 mtime 或網路排序）。

**重要性。** `@deterministic` 函式支撐著重播驗證與決定性模擬測試（DST）：跨越不同執行次數、主機與時鐘域時，其輸出必須是輸入與種子的純函式。

**補救方法。** 移除 `@deterministic`，或將非決定性依賴明確作為[上下文](../../language/context-system)（`using [Clock, Rng]`）或參數注入，並在測試中提供決定性實作。

---

## AP-016 — CapabilityDuplication {#ap-016}

**嚴重性：** error · **階段：** arch-check · **區段：** ontology

**述詞。** `forall c : Linear ∈ Shape.requires. multiplicity(c, Shape.exposes ∪ uses(cog)) ≤ 1`（透過 `DiagnosticContext.linear_capability_duplications` 檢查）。線性權能（`@quantity(1)`）在每個繫結中最多只能被消耗一次。

**重要性。** 線性代表多重性為 1；將線性權能使用兩次等同於憑空偽造新的權能，這會違反支撐 ATS-V 資源會計的子結構邏輯紀律。

**補救方法。** 僅消耗該權能一次；若可接受複製使用，則將該繫結從 `@quantity(1)` 提升為 `@quantity(omega)`；或者在資源支援分割時，使用明確的分割組合子。

---

## AP-017 — OrphanCapability {#ap-017}

**嚴重性：** warning · **階段：** arch-check · **區段：** ontology

**述詞。** `forall c : Relevant ∈ Shape.requires. exercised(c, body(cog))`（透過 `DiagnosticContext.relevant_capability_orphans` 檢查）。在 `requires` 中宣告的相關權能（relevant capability）必須在 cog 本體中至少被行使一次。

**重要性。** 相關權能帶有「至少一次」的契約。未使用的相關權能意味著存在無效程式碼，或是過時的 `requires` 宣告過度陳述了該 cog 的實際需求。

**補救方法。** 從 `requires` 移除該孤立權能，或在本體中補上遺漏的消耗位置。

---

## AP-018 — MissingHandoff {#ap-018}

**嚴重性：** error · **階段：** post-arch · **區段：** ontology

**述詞。** 對於每一個組合 `A ⊗ B`，皆有 `B.requires ⊆ A.exposes`（透過 `DiagnosticContext.composition_handoff_gaps` 檢查）。`composes_with` 中協作 cog 所需要的每一項權能，都必須在交接中予以暴露。

**重要性。** 當協作方所需的權能未被傳送端 cog 暴露時，組合 `A ⊗ B` 便無法通過型別檢查；未經記錄的交接會向稽核器隱藏權能流向。

**補救方法。** 將缺少的權能加入 `exposes`，或將該協作方從 `composes_with` 移除，改經由提供該交接的中介 cog 路由。

---

## AP-019 — FoundationDowngrade {#ap-019}

**嚴重性：** error · **階段：** post-arch · **區段：** ontology

**述詞。** `forall (A → ... → B) ∈ proof_chain. A.foundation.strength ≥ B.foundation.strength ∨ exists bridge(A, B)`（透過 `DiagnosticContext.foundation_downgrades` 檢查）。一條證明鏈——無論直接或遞移——都不得在未經明確函子橋接的情況下於步驟間暗中降級基礎。

**重要性。** 與基礎嚴格較弱的協作方組合會暗中降級承重證明。在遞移情況下，諸如 `Cubical → HoTT → ZFC` 的多跳鏈條在局部看來或許合理，但端到端卻降低了基礎強度。

**實作方式。** 此檢查同時在直接單跳邊緣表面與由 `verum_kernel::arch_transitive::for_each_transitive_peer` 支援的遞移層上執行。間接違規會在 `PhaseInputs.foundation_downgrades` 中以 `depth ≥ 2` 呈現；AP-019 檢查器會消耗這兩種來源。參閱[稽核協定 → 遞移協作夥伴解析層](../audit-protocol#10-the-transitive-peer-resolution-layer)。

**補救方法。** 透過 `@framework(bridge_corpus, ...)` 或 `@arch_corpus(foundation_bridges: [...])` 引用加入函子橋接，或將整條證明鏈對齊至相容的基礎。

---

## AP-020 — TimeBoundLeakage {#ap-020}

**嚴重性：** error · **階段：** arch-check · **區段：** ontology

**述詞。** `forall c : TimeBound ∈ Shape.requires. exercised_within(c.until, c)`（透過 `DiagnosticContext.time_bound_leaks` 檢查）。`Capability.TimeBound` 不得在超過其宣告 TTL 後使用。

**重要性。** 在宣告到期後使用有時效限制的權能，在權能生命週期上等同於釋放後使用（use-after-free）：核發方假設該權利在呼叫點執行前即已過期。

**補救方法。** 收緊核發作用域或調整 TTL 以涵蓋使用視窗，或者將較晚執行的操作拆分至一個會取得新時效權能的獨立 cog 中。

---

## AP-021 — PersistenceMismatch {#ap-021}

**嚴重性：** warning · **階段：** arch-check · **區段：** ontology

**述詞。** `forall c : Persist ∈ Shape.requires. durable(operations_under(c))`（透過 `DiagnosticContext.persistence_mismatches` 檢查）。`Capability.Persist` 宣告必須對應至具備持久語意的操作。

**重要性。** 為記憶體內緩衝區寫入宣告 `Capability.Persist(PersistenceMedium.Disk(path))`（或 `capability_persist_disk(path)`）會過度誇大持久性保證：即使狀態在程序結束時便會消失，稽核編年史仍會記錄為持久保存。

**補救方法。** 為該操作加入持久性屏障（fsync、資料庫提交或持久日誌附加），或將 `Persist` 替換為非持久性權能（例如 `Write`）。

---

## AP-022 — CapabilityLaundering {#ap-022}

**嚴重性：** error · **階段：** post-arch · **區段：** ontology

**述詞。** `DiagnosticContext.capability_laundering_chain_length < 2`。透過中介 cog 進行且缺少逐跳明確正當理由的多跳提權鏈（例如 `Escalate → Persist → Network`）將遭拒絕。

**重要性。** 權能漂白（Capability laundering）在架構上相當於多跳權限提升：鏈條末端實際行使的權限超出了任何單一宣告所明確賦予的正當範圍。

**補救方法。** 在傳送端 cog 的 `composes_with` / `exposes` 清單與接收端 cog 的 `requires` 清單中明確記錄每一跳的提權，或將該鏈條合併為單一可審查的提權點。

---

## AP-023 — FoundationForgery {#ap-023}

**嚴重性：** error · **階段：** post-arch · **區段：** ontology

**述詞。** `DiagnosticContext.foundation_forgeries.is_empty()`——`Shape.foundation` 必須與 cog 內部 `@framework(...)` 宣告所引用的公理語料相符。

**重要性。** 一個宣告 `foundation: Foundation.Hott` 卻引用了需要 ZFC 之公理的 cog，會從錯誤的後設理論宇宙引入假設，使局部證明語料陷入不一致。

**補救方法。** 將引用的語料對齊至宣告的基礎、修改 `Shape.foundation` 以符合引用的語料，或插入明確的基礎橋接。

---

## AP-024 — TransitiveLifecycleRegression {#ap-024}

**嚴重性：** error · **階段：** post-arch · **區段：** ontology

**述詞。** `forall path = (A_1 → ... → A_n) ∈ citation_chain. A_1.lifecycle.rank() ≤ A_n.lifecycle.rank()`。Cog 不得遞移引用生命週期階級嚴格較低的產物（只要任何可達的終端 cog 滿足 `lc.rank() < self_rank` 即觸發違規）。這將 [AP-009 LifecycleRegression](./classical.md#ap-009) 提升至多跳鏈條。

**重要性。** 即使直接引用看似無害，若定理 `[T]` 引用了一個條件式 `[C]`，而該條件式又引用了假設 `[H]` 或詮釋 `[I]`，該定理依然建立在未經證明的基礎之上。

**實作方式。** 透過 `verum_kernel::arch_transitive::resolve_transitive_lifecycle_regressions` 進行檢查，該函式是 `Session.arch_shape_registry` 上的深度優先走訪器，具備循環防止與 `MAX_TRANSITIVE_DEPTH = 32` 限制。深度為 1 的退化由 AP-009 捕捉；多跳鏈條（`depth ≥ 2`）則會在保留中介 cog 路徑的情況下呈現於 `PhaseInputs.transitive_lifecycle_regressions`。

**補救方法。** 將鏈條中的每一個環節成熟化至至少達到引用方產物的階級，或者撤回 / 降級引用方依賴。

---

## AP-025 — DeclarationDrift {#ap-025}

**嚴重性：** 警告（針對 AT-5 格式錯誤的 `consumes` 條目為 error） · **階段：** arch-check · **區段：** ontology

**述詞。** `Shape == infer_shape(body(cog))`（透過 `DiagnosticContext.declaration_drift` 檢查），且 `Shape.consumes` 中的每一個條目都必須符合 `<resource>/<positive_int> <unit>`，其中 `unit ∈ {bytes, ops, ms, ns}`（由 `check_consumes_format_v` 檢查，並以 `Error` 嚴重性發出 `AP-025`）。

**重要性。** 宣告偏移表示 `@arch_module(...)` 指紋與本體實際執行的操作不一致——要不是遺漏了已使用的權能（隱藏介面），就是宣稱了未使用的權能（過時足跡）。自由格式的 `consumes` 字串也會破壞下游的資源會計。

**補救方法。** 更新 `@arch_module(...)` 以符合推論出的形狀（或調整本體以符合宣告），並將任何 `consumes` 條目重寫為標準形式（例如 `"randomness/16384 bytes"` 或 `"compute/1000000 ops"`）。

---

## AP-026 — FoundationContentMismatch {#ap-026}

**嚴重性：** error · **階段：** arch-check · **區段：** ontology

**述詞。** `forall (construct, f) ∈ DiagnosticContext.foreign_foundation_constructs. f.directly_subsumed_by(&Shape.foundation)`。本體中使用的每一個特定於基礎的構造都必須屬於該 cog 宣告的基礎，或直接被其包含的基礎（恆等關係、`Mltt → Cic`、`Hott → Cubical`）。

**重要性。** 相較於 AP-023 在「宣告對語料」層級檢查基礎偽造，AP-026 則捕捉本體內部的外部基礎構造（例如在未經橋接的情況下，於宣告為 HoTT 的 cog 內使用僅限 CIC 的消去子）。

**補救方法。** 為該構造插入基礎橋接、將 `Shape.foundation` 變更為包含該構造的基礎，或改用宣告基礎原生的構造重寫本體。

---

## CVE 表達衛生區段 (AP-033 .. AP-040) {#cve-articulation-hygiene-band-ap-033--ap-040}

CVE 表達衛生區段將 [CVE 架構](../cve/overview.md) 的承重概念落實為可執行規則：包括 [E 軸的三種意義](../cve/three-axes.md#three-senses)、[七符號表達紀律](../cve/seven-symbols.md)、[認知基底揭露](../cve/overview.md#substrate-disclosure)、[形式錨定邊界](../cve/overview.md#anchoring-disclosure)、[透過宣告目的終止稽核](../cve/overview.md#purpose-disclosure)、L6 語彙層紀律，以及自我參照的算子加不動點規則。AP-040 負責強制執行[架構修訂不變量 **R4**](../cve/architectural-revisions.md)。

本區段中的模式會在 **arch-check**（檢查 `Shape.lifecycle` 與 `Shape.declarations` 的逐 cog 述詞）或 **post-arch**（圖與編年史檢查）時觸發。

---

## AP-033 — RetractedCitationUse {#ap-033}

**嚴重性：** error · **階段：** post-arch · **區段：** cve-ah

**述詞。** `¬ matches(Shape.lifecycle, Lifecycle.Retracted(..)) ⇒ forall (_, lc) ∈ DiagnosticContext.cited_lifecycles. ¬ matches(lc, Lifecycle.Retracted(..))`。任何有效（未撤回）的 cog 皆不得引用 `[✗]` `Lifecycle.Retracted` cog。

**重要性。** 與 [AP-009 LifecycleRegression](./classical.md#ap-009) 不同：AP-009 針對一般的階級退化觸發；AP-033 則無論引用方的階級為何，專門針對 `[✗]` 引用觸發。撤回紀錄中的理由欄位具有承重意義——依據 [cve-architecture 規格 §3.5](../cve/seven-symbols.md#37-retracted--withdrawn)，無聲的引用會破壞稽核編年史中負向範例的角色。

**補救方法。** 移除該引用，或遷移至撤回紀錄中所宣告的替代產物。

---

## AP-034 — HypothesisWithoutMaturationPlan {#ap-034}

**嚴重性：** 嚴格模式下為 error，否則為 warning · **階段：** arch-check · **區段：** cve-ah

**述詞。**
`matches(Shape.lifecycle, Lifecycle.Hypothesis(..)) ⇒ DiagnosticContext.has_plan_attribute`。

**重要性。** 依據 [cve-architecture 規格 §3.5](../cve/seven-symbols.md#3-5-h-hypothesis-speculative-with-a-plan)，`[H]` 假設在結構上承載了對明確成熟路徑的承諾。若缺少 `@plan(...)`，該 cog 在操作上便退化為 `[I]` 詮釋——成為未經承認的 CVE 違規者。

**補救方法。** 為該 cog 加上 `@plan(target: "...", milestones: [...])`，或明確降級為 `Lifecycle.Interpretation("...")`。

---

## AP-035 — InterpretationInMatureCorpus {#ap-035}

**嚴重性：** error · **階段：** arch-check · **區段：** cve-ah

**述詞。**
`matches(Shape.lifecycle, Lifecycle.Interpretation(..)) ⇒ ¬ Shape.strict ∧ ¬ DiagnosticContext.in_mature_corpus`。

**重要性。** 依據 [cve-architecture 規格 §3.4 + §6.7 L6](../cve/seven-layers.md#9-l6--the-frame-itself)，成熟或嚴格語料中必須包含零個 `[I]` 條目。`[I]` 狀態標記了全部三個 CVE 軸線皆缺席且無形式化計畫。應透過完成證明（`[T]`/`[C]`）、降級為附帶 `@plan(...)` 的 `[H]`，或移除該 cog 來關閉每一個 `[I]`。

**補救方法。** 套用上述三種轉換之一，切勿將 `[I]` 條目留在嚴格或成熟語料中。

---

## AP-036 — ObserverImpersonation {#ap-036}

**嚴重性：** error · **階段：** post-arch · **區段：** cve-ah

**述詞。** `DiagnosticContext.observer_role_register_mismatches.is_empty()`。稽核編年史中每一個帶有觀察者標籤的輸出，其斷言語彙層都必須與所宣告的觀察者角色相符。

**重要性。** 依據 [cve-architecture 規格 §6.7 L6 + §16](../cve/articulation-hygiene.md)，跨觀察者角色的語彙層衝突（例如將 `EndUser` 斷言附掛至屬於 `Auditor` 或 `Architect` 語彙層的架構形狀宣稱上）會在稽核編年史中引入無聲的缺陷。這與 [AP-029 MissedAdjoint](./mtac.md#ap-029) 不同：AP-029 針對未配對的重構觸發；AP-036 則針對編年史散文中的觀察者 / 語彙層不匹配觸發。

**補救方法。** 將觀察者角色縮窄為與斷言內容相符的角色，或對該斷言加上限定詞以指明其涵蓋的層級。這是一項表達審查準則；`verum audit --bundle` 並不會對此性質建立全域的 L6 證明。

---

## AP-037 — BoundlessAudit {#ap-037}

**嚴重性：** error · **階段：** arch-check · **區段：** cve-ah

**述詞。**
`Shape.strict ⇒ Shape.declarations.is_some() ∧ Shape.declarations.purpose.is_some()`。

**重要性。** 依據 [cve-architecture 規格 §14.6](../audit-protocol.md#purpose-termination)，稽核會相對於已宣告的 `Purpose` 而終止。若缺乏目的宣告，該協定便沒有停機準則，並會退化為無止盡的潤飾。

**補救方法。** 在 `@arch_module(declarations: ...)` 內加入 `Purpose`：

```verum
@arch_module(
    strict: true,
    cve_closure_C: "my_app.service.new",
    cve_closure_V_strategy: VerifyStrategy.Formal,
    cve_closure_E: "verum test",
    declarations: ShapeDeclarations {
        purpose: Maybe.Some(Purpose {
            role: "order_validation",
            k_min: CveThresholdK.FullWitness,        // 或 TypedSchema、ReferenceImplBounded
            v_min: CveThresholdV.TypecheckPlusTests, // 或 FullFormalProof、NamedCertification
            e_min: CveThresholdE.StructurallyReady,  // 或 DeployedInOneEnv、FunctorialOnly
        }),
        ..shape_declarations_empty()
    },
)
module my_app.service;
```

---

## AP-038 — ImplicitSubstrate {#ap-038}

**嚴重性：** error · **階段：** arch-check · **區段：** cve-ah

**述詞。**
`(matches(Shape.lifecycle, Lifecycle.Theorem(..)) ∧ Shape.strict) ⇒ Shape.declarations.substrate.is_some()`。

**重要性。** 依據 [cve-architecture 規格 §1.5](../cve/overview.md#substrate-disclosure)，宣告認知基底（cognitive substrate）屬於操作衛生的一部分——CVE 會主動揭露其分析模式，而非將自身包裝為中立且普適的裝置。

**補救方法。** 在 `@arch_module(declarations: ...)` 中加入 `substrate`：

```verum
@arch_module(
    lifecycle: Lifecycle.Theorem("v1.0"),
    strict: true,
    cve_closure_C: "my_app.proof.witness",
    cve_closure_V_strategy: VerifyStrategy.Certified,
    cve_closure_E: "verum audit --arch-discharges",
    declarations: ShapeDeclarations {
        substrate: Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
        // ... 或 HolisticRelational、ActionCentric、TraditionTransmitting
        ..shape_declarations_empty()
    },
)
module my_app.proof;
```

---

## AP-039 — AnchoringOverextension {#ap-039}

**嚴重性：** 嚴格模式下為 error，否則為 warning · **階段：** arch-check · **區段：** cve-ah

**述詞。**
`(matches(Shape.lifecycle, Lifecycle.Theorem(..)) ∧ ¬ in_chl_domain(Shape.foundation)) ⇒ Shape.declarations.anchoring.is_some()`。

CHL 域為 `{ZfcTwoInacc, Cic, Mltt, Hott, Cubical, Eff}`；`CustomFoundation(name, corpus)` 則位於 CHL 域**之外**。

**重要性。** 依據 [cve-architecture 規格 §4.5](../cve/overview.md#anchoring-disclosure)，將 CVE 法則延伸至 Curry-Howard-Lawvere 錨定之外的領域（自動機理論、控制理論、分散式協定、函式系統、制度設計）時，需要明確宣告，以免該產物暗中繼承它並未滿足的 CHL 語意。

**補救方法。** 每當 `Lifecycle.Theorem(...)` cog 在非 CHL 自訂基礎下運作時，請在 `ShapeDeclarations` 中提供 `anchoring`。由於 `verum_kernel::arch_parse::parse_foundation` 目前在 `@arch_module(foundation: ...)` 中僅接受六種標準 CHL 裸變體（`ZfcTwoInacc`、`Hott`、`Cubical`、`Cic`、`Mltt`、`Eff`），並會以 `ArchParseError.UnknownVariant` 拒絕 `CustomFoundation(...)`，因此自訂基礎需於 `ModuleShape` 上以程式方式建構（或搭配屬性宣告以 `@framework(<corpus>, "<citation>")` 引用）：

```verum
mount core.architecture.types.{
    FormalAnchoring, Foundation, Lifecycle, ModuleShape,
    ShapeDeclarations, shape_declarations_empty,
    shape_default_for_unannotated,
};

public fn automaton_shape() -> ModuleShape {
    ModuleShape {
        lifecycle:  Lifecycle.Theorem("v1.0"),
        foundation: Foundation.CustomFoundation("automata", "dfa_corpus"),
        declarations: Maybe.Some(ShapeDeclarations {
            anchoring: Maybe.Some(FormalAnchoring.AutomataTheory),
            // ... 或 ControlTheory、DistributedProtocols、FunctionalSystems、
            //     InstitutionalDesign、CustomAnchoring("...")
            ..shape_declarations_empty()
        }),
        ..shape_default_for_unannotated()
    }
}
```

在外部語料庫位於 CHL 之外的模組上使用 `@arch_module(...)` 時，請附加 `@framework(dfa_corpus, "...")` 並直接在屬性上宣告 `declarations: ShapeDeclarations { anchoring: Maybe.Some(FormalAnchoring.AutomataTheory), ..shape_declarations_empty() }`。

---

## AP-040 — SelfReferenceWithoutOperator {#ap-040}

**嚴重性：** 嚴格模式下為 error，否則為 warning · **階段：** arch-check · **區段：** cve-ah

**述詞。**
`(self_path ∈ shape.composes_with
   ∨ ∃ c ∈ shape.exposes ∪ shape.requires.
       capability_target_text(c) ⊇ self_path)
⟹ shape.declarations.self_reference.is_some()`,
其中 `self_path` 為該 cog 的完整限定模組路徑（`DiagnosticContext.self_module_path`；當其為空時略過偵測）。

**重要性。** 依據 [cve-architecture 規格 §16](../cve/articulation-hygiene.md#self-reference-spec) 的表達衛生規範，每一項自我指涉（self-X）宣稱都必須重新表達為 `(operator T_X, fixed point Fix(T_X))`，並附上所引用的不動點類別定理。若缺少見證，單純的自我指涉斷言（cog 在 `composes_with` 中引用自身，或在權能中鎖定自身路徑）將無法與不健全的循環建構區分。AP-040 負責強制執行[架構修訂不變量 **R4**](../cve/architectural-revisions.md#7-open-invariants)。

**偵測範圍。** 此檢查會檢視三個文字表面：

1. `shape.composes_with` — 直接自我引用。
2. `shape.exposes` 與 `shape.requires` — 目標文字包含 `self_path` 的 `Read`/`Write` 資源標籤與 `CustomCapability` 標籤：
   - 由 `synarc.governance.constitution` 所宣告的 `Capability.Read(ResourceTag.Database("synarc.governance.constitution"))`。
   - 由路徑符合 `<self>` 的 cog 所宣告的 `Capability.CustomCapability("synarc:holon/<self>")`。
3. 此檢查屬於**字串層級**而非語意層級；多 cog 循環會由 [AP-003 `DependencyCycle`](./classical.md#ap-003) 捕捉。

**補救方法。** 使用 `core.architecture.types` 中的其中一個 `FixpointClass` 智慧建構子（由 `verum_kernel::arch_parse::parse_fixpoint_class` 解析），在 `@arch_module(...)` 中加入 `declarations.self_reference: Maybe.Some(...)`：

```verum
@arch_module(
    composes_with: ["synarc.governance.constitution"],
    declarations: ShapeDeclarations {
        self_reference: Maybe.Some(SelfReferenceWitness {
            operator:       "path.to.operator_cog",     // T_X
            fixed_point:    "path.to.fixed_point_cog",  // Fix(T_X)
            fixpoint_class: fixpoint_class_banach(),
            // 或 fixpoint_class_tarski() / fixpoint_class_adamek()
            // 或 fixpoint_class_custom_fixpoint("citation")
        }),
        ..shape_declarations_empty()
    },
)
module synarc.governance.constitution;
```

`FixpointClass` 是一個記錄型別 `{ category: FixpointCategory, endomorphism_class: EndomorphismClass, theorem: FixpointTheorem }`，其智慧建構子用來選定負責消解 `Fix(T_X)` 之存在性（以及適用情況下之唯一性）的定理：

| 智慧建構子 | `FixpointTheorem` | 範疇與自同態類別 |
|---|---|---|
| `fixpoint_class_banach()` | `Banach` | `CompleteMetricSpace` · `Contracting` |
| `fixpoint_class_tarski()` | `Tarski` | `CompleteLattice` · `Monotone` |
| `fixpoint_class_adamek()` | `Adamek` | `CocompleteCategory` · `ContinuousFunctor` |
| `fixpoint_class_custom_fixpoint(citation)` | `Custom(citation)` | 使用者引用的定理（需要 `@framework(...)`） |

算子 cog 必須具備 ≥ `Conditional` 的生命週期，並消解所引用之不動點類別的義務。

**實作範例。** 未附帶見證與附帶見證的憲章修訂 cog 對照：

```verum
// 在嚴格模式下會觸發 AP-040：
@arch_module(
    composes_with: ["synarc.governance.constitution"],  // SELF
    strict:        true,
    cve_closure_C: "synarc.governance.constitution.ratify",
    cve_closure_V_strategy: VerifyStrategy.Certified,
    cve_closure_E: "verum audit --arch-discharges",
    // 省略了 declarations
)
module synarc.governance.constitution;
```

```verum
// 可容許（將憲章表達為修訂算子的不動點）：
@arch_module(
    composes_with: ["synarc.governance.constitution"],
    strict:        true,
    cve_closure_C: "synarc.governance.constitution.ratify",
    cve_closure_V_strategy: VerifyStrategy.Certified,
    cve_closure_E: "verum audit --arch-discharges",
    declarations: ShapeDeclarations {
        self_reference: Maybe.Some(SelfReferenceWitness {
            operator:       "synarc.governance.amendment_operator",
            fixed_point:    "synarc.governance.constitution",
            fixpoint_class: fixpoint_class_banach(),
        }),
        ..shape_declarations_empty()
    },
)
module synarc.governance.constitution;
```

第二種寫法將單純的自我指涉重新表達為 `synarc.governance.amendment_operator` 在 Banach 不動點定理下的唯一不動點。修訂算子 cog 負責消解壓縮係數界限；由於見證存在，AP-040 便容許該 cog。

---

## 另請參閱 {#see-also}

- [反模式目錄總覽](./overview.md) — 包含完整 46 項表格與證明誠實區段（AP-041..AP-046）的索引頁。
- [權能 / 組合核心 (AP-001..AP-010)](./classical.md)
- [模態時序反模式 (AP-027..AP-032)](./mtac.md)
- [反射塔](../../verification/reflection-tower) — AP-011（`LAbs`）所依據的 MSFS 定理 5.1。
- [三層參考模型](../../language/memory-model) — 與 AP-016 `CapabilityDuplication` 相關的子結構紀律。
- [CVE 總覽](../cve/overview.md) — 由 CVE-AH 區段（AP-033..AP-040）落實的原語。
- [稽核協定 — 透過 Purpose 終止](../audit-protocol.md#purpose-termination) — AP-037 的終止紀律。
- [表達衛生 — 自我參照](../cve/articulation-hygiene.md#self-reference-spec) — AP-040 背後的算子加不動點紀律。
- [架構修訂編年史 — R4 閉包](../cve/architectural-revisions.md) — 由 AP-040 強制執行的不變量。
