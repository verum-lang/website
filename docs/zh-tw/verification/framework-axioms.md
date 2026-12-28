---
sidebar_position: 7
title: "框架公理"
description: "將外部數學成果假設為具明確歸屬的可信公理，並透過 verum audit --framework-axioms 列舉所得的可信邊界。"
locale: "zh-tw"
canonicalId: "verification/framework-axioms"
canonicalSha256: "ea2e2a129fcd7a03"
slug: "/zh-tw/docs/verification/framework-axioms"
---

# 框架公理 {#framework-axioms}

> 有些定理來自數學界的其他領域。Verum 允許您將它們假設為公理，同時讓可信邊界維持**絕對明確**——證明所依賴的每一項外部成果，都會依名稱與引用出處出現在 `verum audit --framework-axioms` 與 `verum audit --coord` 中。

## 快速開始 {#quick-start}

將領域假設明確保留在 `requires` 子句中，而非將其隱藏為未經檢查的公理：

```verum
/// Explicit assumption hygiene: keep every hypothesis visible in `requires` rather than hidden.
theorem guarded_increment(n: Int, cap: Int)
    requires n >= 0 && n < cap && cap <= 1_000_000
    ensures n + 1 <= cap
{
    proof by auto
}

fn step_up(n: Int, cap: Int) -> Int
    requires n >= 0 && n < cap && cap <= 1_000_000
    ensures result <= cap
{
    n + 1
}

fn main() {
    let next = step_up(4, 10);
    assert_eq(next, 5);
    print(f"framework-axioms explicit guard ok: {next}");
}
```

## 為何需要框架公理 {#why-framework-axioms-exist}

並非每一個定理都能、或應該從第一原理重新證明。

- **HTT 6.2.2.7**（Lurie 的《*Higher Topos Theory*》）指出，小 ∞-站點（small ∞-site）上的層（sheaf）所構成的 ∞-範疇是一個 ∞-拓撲斯（∞-topos）。目前在任何證明輔助器中都沒有 HTT 的機械化證明。
- **Connes 2008 公理 (vii)**（Connes–Chamseddine 譜三元組重建定理中的一階條件）是一個著名的 7 公理套件；周圍的重建證明同樣無人加以機械化。
- **Petz 1996** 對矩陣空間上的單調度量進行分類——同樣是已知但尚未機械化的成果。

若堅持在從裸型別理論重新證明每一項此類成果之前拒絕繼續推進，將使非玩具級物理或數學的形式化變得不可行。若假裝這些成果屬於證明本地的一部分，則會使可信邊界對外部審查者隱形。

Verum 的解決方案是一種具型別的屬性：**在公理處明確宣告相依性，並附上可供查證的引用出處。**

## 宣告框架公理 {#declaring-a-framework-axiom}

語法是加在 `axiom`（或任何您想標記為遞移依賴外部成果的 theorem／lemma／corollary）上的一般屬性：

```verum
type SheafInfinityTopos is protocol { fn is_infinity_topos(&self) -> Bool; };
type SpectralTriple is protocol { fn first_order_holds(&self) -> Bool; };

@framework(lurie_htt, "HTT 6.2.2.7")
axiom sheafification_is_topos<C: Site>(c: C) -> Bool
    requires c.is_presentable()
    ensures  c.sheafification().is_infinity_topos();

@framework(connes_reconstruction, "Connes 2008 axiom (vii)")
axiom first_order_condition<A: SpectralTriple>(spectral_triple: A) -> Bool
    ensures spectral_triple.first_order_holds();

@framework(petz_classification, "Petz 1996 monotone metrics")
axiom petz_monotone<N: Nat>(rho: DensityMatrix<N>) -> Bool
    ensures rho.is_monotone_under_cptp();
```

固定為兩個引數，且順序不變：

1. **框架識別碼**——簡短、機器可讀的 `snake_case` 名稱。
   慣例：對應 `core/math/frameworks/<name>.vr` 下的檔案，該框架的完整公理套件即位於該處。標準程式庫提供了十一個典型套件；右欄列出各套件中的公理數量：

   | 識別碼                    | 來源                                                      | 標準程式庫檔案                                       | 公理數 |
   |---------------------------|-----------------------------------------------------------|------------------------------------------------------|-------:|
   | `lurie_htt`               | Lurie, *Higher Topos Theory* (2009)                       | `core/math/frameworks/lurie_htt.vr`                  | 7      |
   | `schreiber_dcct`          | Schreiber, *Differential Cohomology in a Cohesive ∞-Topos* (arXiv:1310.7930) | `core/math/frameworks/schreiber_dcct.vr`             | 5      |
   | `connes_reconstruction`   | Connes (2008) + Connes 2013 Theorem 1.1                   | `core/math/frameworks/connes_reconstruction.vr`      | 8      |
   | `petz_classification`     | Petz, *Monotone metrics on matrix spaces* (1996)          | `core/math/frameworks/petz_classification.vr`        | 4      |
   | `arnold_catastrophe`      | Arnold (1972) + Arnold–Mather (1974) codim ≤ 4            | `core/math/frameworks/arnold_catastrophe.vr`         | 8      |
   | `baez_dolan`              | GPS (1995), Baez–Dolan (1995), Lurie (2009)               | `core/math/frameworks/baez_dolan.vr`                 | 4      |
   | `diakrisis`               | Diakrisis 基礎定理（108.T α/ε 對偶核心）                  | `core/math/frameworks/diakrisis.vr`                  | 5      |
   | `diakrisis_acts`          | Diakrisis Acts 名錄（Articulation Calculus 作用）         | `core/math/frameworks/diakrisis_acts.vr`             | 16     |
   | `diakrisis_biadjunction`  | Diakrisis 雙伴隨（biadjunction）定理                      | `core/math/frameworks/diakrisis_biadjunction.vr`     | 2      |
   | `diakrisis_extensions`    | Diakrisis 基礎擴展                                        | `core/math/frameworks/diakrisis_extensions.vr`       | 4      |
   | `diakrisis_stack_model`   | Diakrisis 疊模型（stack-model）定理                       | `core/math/frameworks/diakrisis_stack_model.vr`      | 5      |

   標準程式庫在 `core/math/frameworks/` 下提供**橫跨 11 個單檔案框架的 68 條框架公理**（另於 `core/math/frameworks/registry.vr` 中提供 2 條公理），以及多模組框架套件（`owl2_fs/`、`msfs/` 與 `bounded_arithmetic/`）。
   新增框架只需將新檔案放入 `core/math/frameworks/` 並從證明中引用即可。稽核 CLI 會自動探索這些檔案；`verum audit --framework-axioms` 會列舉完整清冊。

   每個標準程式庫檔案都遵循共通的結構：

   - 一個載體協定（carrier protocol，例如 `Site`、`InfinityTopos`、`SpectralTriple`、`OperatorMonotoneFunction`、`FunctionGerm`、`Tricategory`），用來見證公理所談論的最小代數資料；
   - 來源著作中每個具名定理對應一條 `@framework(name, "citation")` 公理；
   - `requires` / `ensures` 子句，承載每個定理的前置條件與結論，使下游以 `apply` 為基礎的證明能夠實際取用它們。

2. **引用出處**——自由格式的字串字面值。請提供足夠具體的資訊，讓稽核人員能夠找到確切成果：章節編號、定理編號、公理名稱、頁碼參考。標準程式庫隨附的每條公理皆遵循 `"<short-ref> (<short-description>)"` 模式，例如 `"HTT 6.2.2.7"`、`"DCCT §3.9 (cohesive hexagon)"`、`"Connes 2008 axiom (vii) — Poincaré duality"`。

此屬性透過泛用屬性產生式 `identifier , [ '(' , attribute_args , ')' ]` 獲得語法合法性（參見[語法參考 — 可見性與屬性](../reference/grammar-ebnf.md#2-2-visibility-and-attributes)），並由 `verum_ast::attr::FrameworkAttr` 賦予型別。格式錯誤的 `@framework(...)`（引數數量錯誤、非字串的引用出處）屬於可回報的使用者錯誤，而不會被靜默接受。

## 列舉可信邊界 {#enumerating-the-trusted-boundary}

在接受一份證明語料庫用於發表、稽核或下游使用之前，每位審查者都會想看到它所依賴的外部成果的確切集合。Verum 可依需求輸出該集合：

```bash
$ verum audit --framework-axioms

Framework-axiom trusted boundary
────────────────────────────────────────
  Parsed 42 .vr file(s), skipped 0 unparseable file(s).
  Found 12 marker(s) across 4 framework(s):

  ▸ connes_reconstruction (1 marker)
    · axiom first_order_condition  —  Connes 2008 axiom (vii)  (src/physics.vr)
  ▸ lurie_htt (5 markers)
    · axiom sheafification_is_topos  —  HTT 6.2.2.7      (src/category.vr)
    · axiom presentable_localization —  HTT 5.5.4.15     (src/category.vr)
    · axiom adjoint_functor_thm      —  HTT 5.5.2.9      (src/category.vr)
    · axiom kan_extension_universal  —  HTT 4.3.3.7      (src/category.vr)
    · axiom accessible_inf_cat       —  HTT 5.4.2        (src/category.vr)
  ▸ petz_classification (2 markers)
    · axiom petz_monotone           —  Petz 1996 monotone metrics (src/quantum.vr)
    · axiom uhlmann_fidelity        —  Petz–Uhlmann 1986          (src/quantum.vr)
  ▸ schreiber_dcct (4 markers)
    · axiom cohesive_hexagon         —  DCCT §3.9         (src/cohesive.vr)
    · axiom super_cohesion           —  DCCT §3.10        (src/cohesive.vr)
    · axiom rheonomy_modality        —  DCCT §3.12        (src/cohesive.vr)
    · axiom differential_cohesion    —  DCCT §4.1         (src/cohesive.vr)
```

- 該工具會遍歷專案根目錄下的每一個 `.vr` 檔案，略過 `target/`、隱藏目錄與 `node_modules/`。
- 加在 `axiom`、`theorem`、`lemma` 與 `corollary` 宣告上的標記都會被收集。
- `Item.attributes` 與 `{Theorem,Axiom}Decl.attributes` 兩者皆會被遍歷，因此屬性的放置位置（關鍵字外部或宣告內部）不會影響可見性。
- 格式錯誤的 `@framework(...)` 屬性會使指令以非零狀態碼結束，因此 CI 可以將「無隱藏公理」作為閘門檢查條件：

  ```bash
  $ verum audit --framework-axioms
  ...
  Warning: 1 malformed @framework(...) marker(s) found:
    · src/bad.vr on missing_second_arg  —  expected @framework(<ident>, "<citation>")

  Error: 1 malformed @framework(...) attribute(s) — expected
    @framework(<ident>, "<citation>")
  $ echo $?
  1
  ```

## 匯出與憑證邊界 {#export-and-certificate-boundaries}

`verum export` 目前僅啟用兩個目標：`--to typed-ir`（版本化具型別 AST）與 `--to owl2-fs`（OWL 2 函式風格語法）。外部證明目標（`coq`、`lean`、`dedukti`、`agda` 與 `metamath`）會在寫入任何輸出前以結束代碼 `106` 失效關閉地（fail-closed）拒絕，而 `isabelle` 並非可辨識的 CLI 目標。確切的拒絕原則與准入準則請參閱[證明匯出](./proof-export.md)。

當使用 `verum export --to owl2-fs --with-provenance` 匯出 OWL 2 本體論時，隨附的 `<output>.provenance.json` 附屬檔案會將每項宣告的 `framework_name` 與 `framework_citation` 記錄為歸屬中繼資料（而非經重播的證明憑證）。在最小原生憑證演算（`.vproof` / `verum-native/1`）中並不存在框架公理建構子——任何假設的前提皆須明確陳述於封閉判斷中，或於獨立的設定檔下進行檢查。

## 分層定理標籤 {#stratified-theorem-tags}

對於需要區分*嚴格（rigorous）*、*框架條件式（framework-conditional）*與*分層（stratified）*定理的語料庫，其工作流程如下：

1. 嚴格核心定理本身不帶 `@framework`，僅依賴標記有 `@framework` 的公理。該證明的強度等同於所引用成果的強度。
2. 框架條件式定理自身攜帶 `@framework` 標記，使取用者能立即看出它以 X 為條件。
3. 分層定理會列出所有相關標記，而稽核輸出能讓分層檢查變得像執行一次簡單的 `grep` 一樣容易。

其慣例是：任何審查者都能在數秒內看見每個定理的可信基礎，且出處來源絕不會外洩遺漏。

## 與可信核心的互動 {#interaction-with-the-trusted-kernel}

在原生具名項檢查器（named-term checker）中，`infer` 會於傳入的 `AxiomRegistry` 中依名稱解析 `CoreTerm::Axiom`。查詢成功會回傳註冊表所儲存的型別；未知的名稱則會失敗。當目前定理與已註冊公理兩者皆具備座標（coordinates）時，檢查器也會套用座標策略。使用此公理的授權來自於已註冊的宣告；引用出處則記錄假設的來源。[檢查 API](../architecture/verification-pipeline.md#checking-apis)

## IOU 公理註冊表——核心規則信任擴展 {#the-iou-axiom-registry-kernel-rule-trust-extension}

標記有 `@framework` 的使用者宣告會記錄證明所做的假設。
核心規則清冊（kernel-rule inventory）則說明哪些推論規則具備抽象基模（abstract schema），以及這些規則尚餘哪些義務。
匯出器會讀取 `verum_kernel::soundness` 中的 `canonical_rules()`。

| 狀態 | 清冊所記錄的內容 |
|---|---|
| `Proved` | 基於匯出型別關係（typing relation）的本地規則基模推導。 |
| `UnverifiedFrameworkReference` | 上游參考，附帶 `lemma_path`、`framework` 與 `citation`。其對實作的適用性仍屬開放問題。 |
| `Admitted` | 明確未解決的規則義務及其原因。匯出器會省略該定理。具名 IOU 清冊可透過 `iou_axiom_specs()` 取得。 |
| `Unsupported` | 可執行的拒絕，或沒有原生規則的推論。 |
| `ModelUnavailable` | 原生判斷（native judgment），但其所需證據不存在於匯出內容中。 |

例如，七條附帶參考出處的依賴函式與配對規則，在 Lean 與 Coq 模型中皆有建構子證明（constructor proof）。套用其中一個建構子即可證明所宣告的基模。然而，將所引用的上游成果匯入並實例化給具體檢查器，仍需另一份獨立證明。
`K_FwAx` 本身屬於 `ModelUnavailable`，因為匯出內容缺乏原生檢查器所使用的權威註冊表查詢與座標策略。

### `--trust-extension-report` 稽核 {#the-trust-extension-report-audit}

`verum audit --trust-extension-report --format json` 會列出規則分類、參考出處與原因。在 38 個項目中，包含 21 個分類為 `Proved`、7 個未驗證參考、5 個不支援的規則，以及 5 個模型外部的原生判斷。明確的 `Admitted` 計數與具名 IOU 清單兩者皆為零。這兩項計數僅涵蓋透過該機制註冊的明確假設。外部重播對各後端有不同的涵蓋範圍。[外部證明器驗證](../architecture/external-prover-verification.md)

## 實戰範例——橋接兩套證明系統 {#worked-example-bridging-two-proof-systems}

```verum
// File: src/categorical/grothendieck.vr
mount core.math.frameworks.lurie_htt;

/// A Grothendieck site in the HTT sense.
public type Site is protocol {
    fn is_presentable(self) -> Bool;
    fn sheafification(self) -> SheafInfinityTopos;
};

/// The HTT 6.2.2.7 axiom — the headline result.
@framework(lurie_htt, "HTT 6.2.2.7")
axiom htt_6_2_2_7<C: Site>(c: C)
    requires c.is_presentable()
    ensures  c.sheafification().is_infinity_topos();

/// A theorem that consumes the axiom. Not itself marked with
/// @framework — it is rigorous in Verum *modulo* the registered
/// axiom, and the transitive dependency is visible to
/// `verum audit --framework-axioms`.
theorem bures_topology_is_topos(c: BuresSite) -> Bool
    requires c.is_presentable()
    ensures  c.sheafification().is_infinity_topos()
{
    proof {
        apply htt_6_2_2_7;
    }
}
```

對此檔案執行 `verum audit --framework-axioms` 會印出：

```
  ▸ lurie_htt (1 marker)
    · axiom htt_6_2_2_7  —  HTT 6.2.2.7  (src/categorical/grothendieck.vr)
```

——這正是外部審查者在接受 `bures_topology_is_topos` 為有效成果前所需的可信邊界資訊。

## 延伸閱讀 {#see-also}

- **[漸進式驗證](/zh-tw/docs/verification/gradual-verification#framework-axioms-making-trusted-boundaries-visible)**
  ——在 13 種策略光譜的脈絡下介紹此屬性的章節。
- **[架構 → 可信核心](/zh-tw/docs/architecture/verification-pipeline#trusted-kernel)**
  ——`AxiomRegistry::register` 如何接入 LCF 檢查迴圈。
- **[合約](/zh-tw/docs/verification/contracts)**——公理宣告所使用的 `requires` / `ensures` 語法。
- **[證明](/zh-tw/docs/verification/proofs)**——透過 `apply` 在策略指令碼中套用公理。
