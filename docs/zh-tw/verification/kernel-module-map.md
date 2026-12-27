---
sidebar_position: 5
title: "核心模組對照表——可信基礎設施清單"
description: "verum_kernel crate 中每個模組的功能、承載的信任層級，以及稽核閘門如何使用它們。"
slug: "/zh-tw/docs/verification/kernel-module-map"
locale: "zh-tw"
canonicalId: "verification/kernel-module-map"
canonicalSha256: "14cec9ce1659390d"
---

# 核心模組對照表 {#kernel-module-map}

`verum_kernel` crate 包含證明檢查器、推論機制、中繼資料註冊表與診斷稽核工具。身處此 crate 之中，並不代表每個模組都具備證明權威。本對照表旨在區分各模組的角色；進行信任審查時，必須沿著憑證實際採用的特定准入路徑追蹤。

關於分層架構的概觀，請參閱[可信核心](./trusted-kernel.md)。關於取用這些模組的稽核閘道，請參閱[稽核協定](../architecture-types/audit-protocol.md)。

---

## 快速開始 {#quick-start}

區分 Verum 位於不可簡約核心（core kernel）與差異稽核層之間的分層信任邊界：

```verum
/// Model Verum's layered trust boundary: minimal core kernel vs differential audit layer.
type TrustLayer is CoreKernel | DifferentialAudit;

fn layer_name(layer: &TrustLayer) -> Text {
    match layer {
        TrustLayer.CoreKernel => "Layer A (irreducible core)",
        TrustLayer.DifferentialAudit => "Layer B (differential audit)",
    }
}

fn main() {
    let a = TrustLayer.CoreKernel;
    assert_eq(layer_name(&a), "Layer A (irreducible core)");
    print(f"kernel-module-map: {layer_name(&a)}");
}
```

## 在 Verum 中檢視型別環境 {#inspecting-a-typing-context-in-verum}

在標準程式庫中，`core.verify.kernel_soundness.judgment.Context` 擁有一組有序的名稱與型別繫結序列。使用 `Context.new()` 建立空的環境，並透過 `bind` 擴展。當兩個繫結共用同一個名稱時，`context_lookup` 會借用最新繫結的型別；若找不到名稱，則傳回 `Maybe.None`。`context_length` 會計算所有繫結，包含被遮蔽的項目。當環境保留其負載內容時，可使用 `core_term_head` 檢視借用項的外層形式。

## 1. 信任層 A——不可簡約的核心 {#1-trust-layer-a-the-irreducible-core}

為了確保健全性而必須信任的最小集合：

| 模組 | 角色 |
|--------|------|
| `proof_checker` | 基於替換的 Π/Σ/Id、一階索引歸納型別與透明 `Let` 檢查器（17 條規則）：雙向 `infer` / `check`、宇宙處理、受燃料限制的 `whnf` 以及避免捕捉的替換。 |
| `proof_checker_nbe` | 採用閉包與層級索引引用（level-indexed quotation）的依求值正規化（Normalization-by-evaluation）檢查器。關於所提供判斷的一致性檢查，請參閱[差異測試](./two-kernel-architecture.md)。 |
| `proof_checker_meta` | 宇宙提升操作，包含 `shift_universes` 與 `shift_universes_in_context`。項變換本身並不構成自我一致性的定理。 |
| `support` | 共用的 `CoreTerm` 正規化器家族（在受 `NORMALIZE_STEP_LIMIT` 限制的驅動程式上執行的 `normalize` / `normalize_full` / `normalize_with_axioms` / `normalize_with_inductives`）、避免捕捉的 `substitute`、`definitional_eq` / `definitional_eq_with_axioms`、立方體面／區間標記（`is_face_top` / `is_face_bot` / `is_interval_one`），以及失效關閉的 `replay_smt_cert` / `replay_smt_cert_with_obligation` 封套驗證器（驗證封套結構描述／雜湊並回傳 `Err(KernelError::UnsupportedSmtCertificate)`）。 |
| `term` | `CoreTerm` 資料型別——證明項的表示法。包含 32 個建構子，涵蓋 `Var` / `Constructor` / `Universe` / Π / Σ + 立方（`PathTy` / `Refl` / `PathOver` / `HComp` / `Transport` / `Glue`）+ 精化 + 商型別（`Quotient` / `QuotIntro` / `QuotElim`）+ 歸納（`Inductive` / `Elim`）+ SMT 封套（`SmtProof`）+ 框架公理 + Diakrisis（`EpsilonOf` / `AlphaOf` / `ModalBox` / `ModalDiamond` / `ModalBigAnd` / `Shape` / `Flat` / `Sharp`）。 |
| `ctx` | 型別環境（`Context`）+ 框架公理歸屬（`FrameworkId`）。介面：`extend` / `lookup` / `depth`；每條註冊的公理皆帶有 `FrameworkId`，使 `verum audit --framework-axioms` 得以列舉完整的外部信任集合。 |
| `errors` | `CheckError` / `KernelError`——核心的錯誤介面。 |
| `verdict` | 標準 `VerificationVerdict`，包含 `StructuralOnly`。彙總時會保留結構性義務；它們不會因為與無關的已接受判斷組合而成為已清償的證明。 |
| `canonical_battery` | 24 項憑證的標準測試組——由 `verum audit --differential-kernel`（同行程 N 核心）與 `--differential-lean-checker`（Rust ↔ Lean）共用的單一事實來源。每個 `CanonicalCert` 皆自帶其 `expected_outcome`（無平行查詢表）。 |
| `equivalence` | 具名 `CoreTerm` 語法的 Alpha 等價性，依據繫結器位置比較已繫結名稱（包含詞法遮蔽），同時保留自由名稱的識別性。 |
| `antichain` | 用於區間與餘纖維化代數的有限分配格正規形式之共用正準化（`minimal`）。 |
| `record_telescope` | 透過有序替換與部分寫入計畫將具名記錄操作繁飾至核心的一般 Σ 規則。 |

`verum_proof` 中的可攜式原生准入路徑使用替換檢查器與正規化檢查器來處理精確的判斷。原始碼認證則在該路徑上加上了剖析器與作用域詳述器（scoped elaborator）。其他 `CoreTerm` 規則、求解器配接器與啟動清單具有各自獨立的信任義務；僅引用原生檢查器並不能確立這些配接器的正確性。

---

## 2. 信任層 B——差異比較與註冊表層 {#2-trust-layer-b-the-differential-and-registry-layer}

| 模組 | 角色 |
|--------|------|
| `differential` | 差異核心測試架構——將每個憑證跑過每一個已註冊的核心。 |
| `differential_fuzz` | 針對核心註冊表的基於屬性的變異模糊測試器（11 種變體的變異文法）。 |
| `kernel_registry` | N 核心註冊表特徵 `KernelChecker`（`name` + `description` + `verify`）+ `KernelV0Kernel`（演算法 C）+ 產生 `AgreementVerdict` 的 `verify_all` 彙總器。 |

這些模組會在稽核階段（`verum audit --differential-kernel{,-fuzz}`）揭露*核心實作*層面的信任問題。

---

## 3. 信任層 C——稽核註冊表與後設健全性 {#3-trust-layer-c-the-audit-registry-meta-soundness}

| 模組 | 角色 |
|--------|------|
| `zfc_self_recognition` | 7 規則的 `KernelRuleId` 稽核註冊表 + 逐規則 ZFC + 不可達基數分解。 |
| `reflection_tower` | 宣告的足跡與有限反射診斷；屬於 `StructuralOnly`，無證明清償（[反射塔](./reflection-tower.md)）。 |
| `reflection` | 後設層級反射原語（哥德爾編碼、項反射）。 |
| `godel_coding` | 用於後設層級證明操作的哥德爾編號。 |

這些模組組織了預期的後設理論及其診斷資訊。有限樣本、宣告的基數足跡或參考文獻條目，並不是該具名數學定理的證明。特別是，此註冊表並未提供繞過哥德爾不完備定理的途徑。

---

## 4. 架構型別系統（ATS-V） {#4-architectural-type-system-ats-v}

| 模組 | 角色 |
|--------|------|
| `arch` | 六項頂層架構原語——`Capability` / `Boundary` / `Lifecycle` / `Foundation` / `Tier` / `Shape`（組合關係位於 `arch_composition`，MSFS 階層分類位於 `MsfsStratum`）。 |
| `arch_parse` | `@arch_module(...)` 具名參數 → `Shape` 剖析器。 |
| `arch_phase` | 架構型別檢查階段——接入編譯器管線的架構型別檢查階段。 |
| `arch_anti_pattern` | 46 種反模式目錄（`ATS-V-AP-001`..`ATS-V-AP-046`），具備穩定的錯誤碼，涵蓋結構架構、MTAC、清晰表達衛生與證明誠實性。 |
| `arch_composition` | 組合代數 `Shape ⊗ Shape`。 |
| `arch_corpus` | 跨 cog 語料庫不變量（循環偵測、遞移生命週期迴歸）。 |
| `arch_mtac` | 模態時序架構演算原語（Decision / Observer / ModalAssertion / TimePoint / ArchProposition）。 |
| `arch_probe` | 可執行的反例探針——每個反模式名冊代碼對應一個可證偽的 `Shape` + `DiagnosticContext` 探針。 |
| `arch_rows` | 推論優先的能力列代數（無頂元素 `⊤` 的格、出處積、`carry(T)` 組合與領域流檢查）。 |
| `arch_counterfactual` | 反事實推理引擎 + 指標擷取。 |
| `arch_adjunction` | 用於重構的伴隨分析器（4 個標準伴隨）。 |
| `arch_yoneda` | 依據 ATS-V 規範 §20.7 的米田等價檢查器。 |
| `arch_capability_inference` | 權能本體——原語呼叫 → `Capability` 解析器，將結果提供給 `PhaseInputs.inferred_used_capabilities`（AP-001 CapabilityEscalation）。 |
| `arch_transitive` | 用於多跳 ATS-V 檢查的遞移同儕圖走訪（AP-019 FoundationDowngrade 等）。 |

關於介面文件，請參閱[架構即型別](../architecture-types/index.md)。

---

## 5. 驗證目標與分派器 {#5-verification-goals-dispatchers}

| 模組 | 角色 |
|--------|------|
| `verification_goal` | 統一的 `VerificationGoal` 型別——涵蓋函式契約、定理命題與精化型別述詞的單一驗證介面。 |
| `separation_logic` | 感知堆積（heap-aware）的分離邏輯原語——針對有狀態程式的驗證介面（[分離邏輯](./separation-logic.md)）。 |
| `cert` | 不受信的 `SmtCertificate` 求解器封套（具結構版本控制，攜帶不透明軌跡位元組與義務雜湊）。由於不透明的求解器軌跡缺乏經過檢查的證明重建，`replay_smt_cert` 會驗證封套中繼資料並以 `KernelError::UnsupportedSmtCertificate` 拒絕所有可辨識的封套；此封套並不會將自動求解器移出 TCB。 |
| `intrinsic_dispatch` | 內建函式診斷分派。計算出的旗標與引用會產生結構性證據；它們並不證明註記所指名的定理。 |
| `inductive` | 歸納型別註冊 + 嚴格正性走訪器（`K-Pos`）。 |
| `infer` | 用於更廣泛核心介面的型別推論機制。 |

---

## 6. 範疇論與立方基礎設施 {#6-categorical-and-cubical-infrastructure}

核心中有相當大一部分提供證明語料庫所使用的 ∞-範疇與立方原語。每個模組皆對應一個具名的數學結構：

| 模組 | 數學結構 |
|--------|----------------------|
| `adjoint_functor` | 伴隨函子定理（HTT 5.5.2.9 / Special AFT）——V0 演算法式核心規則，從解集條件建構伴隨對 L ⊣ R。 |
| `cartesian_fibration` | 笛卡兒／餘笛卡兒纖維化（HTT 3.1）+ 拉直／反拉直（Straightening / Unstraightening，HTT 3.2.0.1）——演算法式核心規則。 |
| `cofibration` | 立方體餘纖維化演算——區間包含關係與面公式代數。 |
| `factorisation` | (∞,1)-範疇上的分解系統——V0 演算法式核心規則（HTT 5.2.8）。 |
| `grothendieck` | ∞-Grothendieck 建構（HTT 5.1.4）——演算法式核心規則。 |
| `infinity_category` | 原生 (∞,n)-範疇核心基礎設施。 |
| `infinity_topos` | (∞,1)-拓樸斯基礎設施——演算法式核心規則（Lurie HTT 6.1）。 |
| `interval` | 自由 De Morgan 區間代數（`IntervalLiteral` / `IntervalExpr`），與端點餘纖維化及纖維化宇宙項有所區隔。 |
| `limits_colimits` | (∞,1)-範疇中的極限與餘極限——演算法式核心規則（HTT 1.2.13 + HTT 5.5.3 + HTT 4.4）。 |
| `pronk_fractions` | Pronk 分數雙範疇（Pronk 1996，*Compositio Mathematica* 102.3）。 |
| `reflective_subcategory` | 反射子範疇（HTT 5.2.7）——演算法式核心規則。 |
| `total_glue`（`total_glue.rs` + `total_glue/equivalence.rs`、`total_glue/partial.rs`、`total_glue/partial/substitution.rs`） | 在總面或有限部分覆蓋（`GlueCover`）上推導出的嚴格 `Glue` 規則，包括特化的 `Equiv<T, A>` 欄位投影與單座標區間替換。 |
| `truncation` | (∞,1)-範疇的 n-截斷 τ_{≤n}——V0 演算法式核心規則（HTT 5.5.6）。 |
| `universe_ascent` | 範疇一致性 `K-Universe-Ascent` 核心規則 + `UniverseTier`——驗證後設分類器應用 `M_stack(α)` 是否健全地沿宇宙階層上升。 |
| `whitehead` | (∞,n)-等價的 Whitehead 準則——V0 演算法式核心規則（推廣自 HTT 1.2.4.3）。 |
| `yoneda` | 米田嵌入 + ∞-Kan 擴張——演算法式核心規則。 |

這些模組引用了已發表的數學文獻；其內容在 `@framework(...)` 標記下准入，並可透過[框架公理稽核](./framework-axioms.md)檢視。

---

## 7. 健全性配接器 {#7-soundness-adapters}

| 模組 | 角色 |
|--------|------|
| `axiom` | `CoreTerm::Axiom` 建構子——從外部引用進入核心可檢查項的唯一路徑。 |
| `framework_citation` | `@framework(name, "...")` → `FrameworkCitation` 資料層 + 清單收集器。 |
| `accessibility` | Adámek-Rosický 1.26——κ-可及範疇的演算法式 λ-濾過餘極限閉包（繼 HTT 5.1.4 Grothendieck 建構之後的第二個 MSFS 承重樞紐；解除 MSFS §6.1 β-部分步驟 4 與基於 AR-AFT 的引理 10.3 (ι, r) 建構之阻塞）。 |
| `foundation_profile` | `FoundationProfile` 列舉——涵蓋 ZFC 家族（`Zfc`、`ZfcOneInaccessible`、`ZfcTwoInaccessibles`、`ZfcThreeInaccessibles`）、MLTT 家族（`Mltt`、`MlttUip`、`PredicativeMltt`）、`Hott`、`Cubical` 與 `Cic` 共 10 種變體。驅動依語料庫劃分的基礎理論分類與稽核篩選。 |
| `foreign_system` | `ForeignSystem` 列舉——Verum 匯出／重新檢查所對應的 7 個外部證明系統之單一事實來源（`Coq`、`Lean4`、`Mizar`、`Isabelle`、`Agda`、`Dedukti`、`Metamath`）。 |
| `diakrisis_bridge` | 為往返檢查與一致性輔助工具的取用者，將明確假設的橋接結果記錄於 `BridgeAudit` 中。 |
| `eps_mu` | 檢查所提供之闡釋項（articulation）與施行項（enactment）上的條件。一般性的 τ-見證仍為橋接假設，因此結構清單省略了一般性的 `K_Eps_Mu` 型別規則。 |
| `depth` | 用於精化家族的 M-迭代深度見證——同時包含 `m_depth`（有限值，Diakrisis T-2f*，由基準 `K-Refine` 使用）與 `m_depth_omega`（透過低於 ε₀ 的 Cantor 正規式前綴所表示的序數值，定理 136.T 超限分層，由 `K-Refine-omega` 使用）。 |

### 7a. `soundness/` 子模組 {#7a-the-soundness-submodule}

`soundness/` 子模組包含針對外部證明輔助工具的規則模型發射器。這些工具獨立於原生原始碼認證之外。產生的模型可能會假設其自有的型別規則、公設化某個結果，或證明關於簡化表示法的宣稱；僅獲外部證明器接受，並不能確立 Verum 實作的健全性，也不能確立其與原始語料庫定理的對應關係。包含的模組如下：

| 模組 | 角色 |
|--------|------|
| `soundness::mod` | 擁有標準規則狀態清單、已註冊的 IOU 假設與漂移檢查。分別記錄原生拒絕與缺少模型判斷的情況。 |
| `soundness::lean` | 在 Lean 中發射支援的抽象 `Typing` 結構及其建構子證明。 |
| `soundness::coq` | 在 Coq 中發射支援的抽象 `Typing` 結構及其建構子證明。 |
| `soundness::isabelle` | 發射涵蓋變數、宇宙、相依函式與相依對之結構片段的證明。 |
| `soundness::agda` | 在 Cubical Agda 中發射規則清單。該產出物僅記錄引用與省略處，不提供型別證明。 |
| `soundness::discharge_status` | 定義啟動與程式碼生成證明清單所使用的獨立 `DischargeStatus`。 |
| `soundness::kernel_v0_manifest` | `kernel_v0` 清單驗證器表（10 條啟動規則：K-Var/K-Univ/K-Pi-Form/…）。 |
| `soundness::apply_graph` | 相依性解析走訪器。將 `dependencies_resolved` 與 `proof_status` 及 `unverified_theorems` 分開回報；它並不對證明應用執行型別檢查。 |
| `soundness::corpus_export` | 依基礎理論劃分的語料庫序列化器。 |
| `soundness::expr_translate` + `soundness::proof_body_translate` | AST → 依基礎理論劃分的運算式／策略指令碼轉譯器。 |

`verum audit --trust-extension-report` 會將 `canonical_rules()` 中的規則分類為 `Proved`、`UnverifiedFrameworkReference`、`Admitted`、`Unsupported` 或 `ModelUnavailable`。`Proved` 分類僅針對抽象規則結構本身。[框架公理](./framework-axioms.md#the-iou-axiom-registry-kernel-rule-trust-extension)

---

## 8. 程式碼生成證明 {#8-codegen-attestation}

| 模組 | 角色 |
|--------|------|
| `codegen_attestation` | 逐 pass 程式碼生成核心清償清單（CompCert 風格的模擬定理）。 |

稽核閘道 `verum audit --codegen-attestation` 會走訪每個程式碼生成 pass 的逐 pass 不變量。

---

## 9. 策略與證明基礎設施 {#9-tactic-proof-infrastructure}

| 模組 | 角色 |
|--------|------|
| `tactic_elaborator` | 策略到證明項的詳述（elaboration）——透過 `CoreTerm` 將 Verum 證明主體（`proof { ... }` 區塊）連接到可由核心檢查的 `Certificate` 值。 |
| `tactics_industrial` | 工業級策略基礎設施——透過決策程序或結構歸納來關閉子目標的正式環境策略（`lia` / `decide` / `induction` / `congruence` / `eauto` / …），**而非**透過 SMT 委派。 |
| `proof_tree` | `KernelProofNode` + 用於 Verum 原生、標準與 ALETHE 證明格式取用的證明樹證明重播基礎。 |
| `proof_view` | 互動式證明狀態探索器——目前用於單步檢視核心推論樹的介面。 |
| `mechanisation_roadmap` | HTT + Adámek-Rosický 機械化路線圖清單——V0 演算法式核心規則，釘選從具名待證條目（cited admits）邁向完全由核心檢查清償的演進軌跡。 |

---

## 10. 往返驗證與跨格式檢查 {#10-round-trip-cross-format}

| 模組 | 角色 |
|--------|------|
| `round_trip` | 透過結構與標準形式操作比較提供的項。`check_round_trip_v2` 會記錄其使用的橋接假設。結構清單省略了一般性的 `K_Round_Trip` 型別規則。 |
| `cross_format_gate` | 跨格式 CI 強制閘道——追蹤哪些證明可匯出至哪個證明器的覆蓋率矩陣，並將缺口呈報給稽核管線。 |

這些模組記錄了轉譯與覆蓋率檢查。公開的[證明匯出](./proof-export.md)准入邊界仍保持獨立：有損的外部定理匯出會遭到拒絕，而不會作為憑證發射。

---

## 11. 效能與快取 {#11-performance-caching}

| 模組 | 角色 |
|--------|------|
| `normalize_cache` | `NormalizeCache`——針對 `support::normalize` / `normalize_with_axioms` / `normalize_with_inductives` 的 DashMap 記憶化快取，以穩定的結構雜湊為鍵；即 `definitional_eq` 的快速路徑。 |
| `ordinal` | 核心的原生序數算術——具備大基數擴充的 Cantor 正規式；由模態深度機制（`depth::m_depth_omega`）與反射塔使用。 |

---

## 12. 程式庫進入點 {#12-the-library-entry-point}

| 模組 | 角色 |
|--------|------|
| `lib` | crate 的 `lib.rs`——重新匯出公開 API 以及整合程式碼（`KERNEL_RULE_NAMES` 常數、公開 API 的 `KernelProofNode` 重新匯出、`record_inference` 輔助函式等）。 |

---

## 13. 模組數量摘要 {#13-module-count-summary}

```text
信任層 A —— 不可簡約的核心與核心語法       : 12 個檔案
信任層 B —— 差異比較 / 註冊表              :  3 個檔案（含 kernel_registry.rs 中的 KernelV0Kernel）
信任層 C —— 後設健全性                     :  4 個檔案
ATS-V                                      : 14 個檔案（含 arch_probe、arch_rows、arch_capability_inference、arch_transitive）
驗證目標 / 分派器                          :  6 個檔案
範疇論與立方基礎設施                       : 19 個檔案（16 個頂層檔案 + total_glue/ 下 3 個檔案）
健全性配接器                               : 20 個檔案（8 個頂層檔案 + soundness/ 下 12 個檔案）
程式碼生成證明                             :  1 個檔案
策略 / 證明樹                              :  5 個檔案
往返驗證 / 跨格式                          :  2 個檔案
效能 / 快取                                :  2 個檔案
程式庫進入點                               :  1 個檔案（lib.rs）
                                           ──────────
                                             共計 89 個 .rs 檔案
```

信任層 A 的不可簡約核心（`proof_checker.rs` + 所有核心規則用於正規化與定義相等性的支援驅動程式 `support.rs`）是可供稽核人員閱讀的可信基礎。其餘所有模組要麼引用信任層 A，要麼取用其輸出。`cargo test -p verum_kernel --lib` 在此邊界上釘選了一組完整的程式庫測試套件與整合測試。

---

## 14. 交叉參考 {#14-cross-references}

- [可信核心](./trusted-kernel.md)——三層規則架構。
- [三核心架構](./two-kernel-architecture.md)——信任層 B。
- [反射塔](./reflection-tower.md)——信任層 C。
- [分離邏輯](./separation-logic.md)——`separation_logic` 模組的使用者介面。
- [框架公理](./framework-axioms.md)——取用 `framework_citation` 的引用清單。
- [架構即型別](../architecture-types/index.md)——`arch_*` 模組群。
- [稽核協定](../architecture-types/audit-protocol.md)——取用上述所有項目的閘道。
