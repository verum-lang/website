---
sidebar_position: 20
title: "MSFS 座標（Framework, ν, τ）"
description: "Verum 文件：MSFS 座標（Framework, ν, τ）。"
locale: "zh-tw"
canonicalId: "verification/msfs-coord"
canonicalSha256: "c10ad16c124fab5f"
slug: "/zh-tw/docs/verification/msfs-coord"
---

# MSFS 座標——定理的 `(Framework, ν, τ)` 格 {#msfs-coordinate-framework-ν-τ-lattice-for-theorems}

> Verum 中的每一條定理都有一個標準 MSFS 座標 `(Framework, ν, τ)`：
> 它相依於哪些 Rich 基礎理論、位於哪個 Diakrisis ν-階層，
> 以及其證明是內涵式（intensional，τ=1）還是外延式（extensional，τ=0）。
> 該座標會在稽核時計算，並將定理投影至 MSFS 的分類 2-堆疊（classifying 2-stack）`𝔐` 中。


---

## 快速開始 {#quick-start}

表示有限序數座標三元組，並依字典序比較 MSFS 階層位置：

```verum
/// Finite ordinal coordinate triple modeling an MSFS stratum position.
type Coord is { foundation: Int, stratum: Int, level: Int };

fn coord_le(a: &Coord, b: &Coord) -> Bool {
    if a.foundation != b.foundation { return a.foundation < b.foundation; }
    if a.stratum != b.stratum { return a.stratum < b.stratum; }
    a.level <= b.level
}

fn main() {
    let c0 = Coord { foundation: 0, stratum: 1, level: 0 };
    let c1 = Coord { foundation: 0, stratum: 2, level: 1 };
    assert(coord_le(&c0, &c1));
    print(f"msfs-coord ordered: ({c0.foundation},{c0.stratum},{c0.level}) <= ({c1.foundation},{c1.stratum},{c1.level})");
}
```

## 1. MSFS 分類器 {#1-the-msfs-classifier}

`𝔐` 是形式系統的模空間（moduli space）——即 MSFS 的分類 2-堆疊（[Sereda 2026，DOI 10.5281/zenodo.19755781](https://doi.org/10.5281/zenodo.19755781)）：它的點是 *Rich 基礎理論*（滿足 (R1)–(R5) 的形式理論）的 Morita 等價類，而其 k-態射則為忠實詮釋與可證的自然等價。

定理 T 在 `𝔐` 中擁有一個*座標* `(Fw, ν, τ)`：

- **Fw**——框架足跡：T 所相依的 `@framework(name, citation)` 公理集合。透過走訪 T 的 CoreTerm 並擷取每個 `FrameworkAxiom` 節點來計算。
- **ν**——Diakrisis 深度分層序數：T 的推理經過多少次 M-迭代。對於一般歸納證明為有限值；對於呼叫 ∞-範疇基礎設施的證明為 ω；對於組合多個 ω-階層相依性的證明則為 ω·n+k。
- **τ**——內涵旗標：`true`（內涵式，MLTT 切片）代表遵守內涵相等性的證明；`false`（外延式，ETT 切片）代表相依於算子代數或定義坍縮（例如 Connes 重建、Petz 分類）的證明。

座標會透過以下指令計算與呈現：

```bash
verum audit --coord               # 純文字輸出
verum audit --coord --format json # CI 友善格式
```

該指令會走訪目前專案資訊清單目錄底下的每一個 `.vr` 檔案（不接受位置路徑引數）。

---

## 2. Ordinal 型別 {#2-the-ordinal-type}

ν 是一個*可數序數*；`core.theory_interop.coord` 提供了一種涵蓋 ε₀ 以下所有序數的編碼——遠超過標準六件組所需。此編碼採用低於 ε₀ 的標準 Cantor 正規式前綴：

```verum
@derive(Clone)
public type Ordinal is {
    omega_coefficient: Int,   // 0 ⇒ 有限；1 ⇒ ω；2 ⇒ ω·2；…
    finite_offset:     Int,   // 加法餘數
};
```

數對 `(omega_coefficient, finite_offset)` 編碼了序數 `ω·omega_coefficient + finite_offset`，因此：

| 序數 | `omega_coefficient` | `finite_offset` |
|---|---|---|
| 0 | 0 | 0 |
| 1, 2, 3, … | 0 | 1, 2, 3, … |
| ω | 1 | 0 |
| ω + 1, ω + 2 | 1 | 1, 2 |
| ω·2 | 2 | 0 |
| ω·2 + 1 | 2 | 1 |
| ω·n + k | n | k |

建構子：

```verum
ord_zero()                   // 0
ord_finite(n)                // n
ord_omega()                  // ω
ord_omega_plus(k)            // ω + k
ord_omega_times(n)           // ω · n
ord_omega_times_plus(n, k)   // ω·n + k
```

比較操作 `ord_lt(a, b)` 依該數對進行字典序比較——嚴格忠實於直到 ε₀ 為止的序數 `<` 關係：
`ω·a₁ + b₁ < ω·a₂ + b₂  ⇔  a₁ < a₂ ∨ (a₁ = a₂ ∧ b₁ < b₂)`。
`ord_max` 傳回字典序最大值；`ord_eq` 為結構相等。

相同的編碼亦存在於 `crates/verum_cli/src/commands/audit.rs`（`CliOrdinal`），使 `.vr` 標準程式庫與 CLI 在 ν 的呈現上達成逐位元組一致。此共用編碼是單一事實來源。

---

## 3. 標準六件組 ν 對照表 {#3-the-standard-six-pack-ν-table}

`core.theory_interop.coord.coord_for_framework`（由 `core.theory_interop.coord.coord_of` 取用）提供針對標準基礎套件（[驗證介面](framework-axioms.md)）加上 `owl2_fs` 與中性 Actic 闡釋（articulation）所精選的 `(framework, ν, τ)` 查詢表：

| 框架 | ν | 依據 |
|---|---|---|
| `actic.raw` | 0 | 無基礎理論；格的單位（中性）元素。 |
| `lurie_htt` | ω | ∞-範疇完備化，ω-階層基礎設施。 |
| `schreiber_dcct` | ω + 2 | 凝聚（cohesive）∞-拓樸斯以 `∫ ⊣ ♭ ⊣ ♯`（兩個額外模態）擴充 `lurie_htt`。 |
| `connes_reconstruction` | ω | 算子代數 ∞-表示；與 Lurie HTT 相同深度。 |
| `petz_classification` | 2 | 有限維矩陣度量；受限分析。 |
| `arnold_catastrophe` | 2 | 餘維數 ≤ 4 標準形式分類器；受限餘維數。 |
| `baez_dolan` | ω + 1 | 具備穩定化假設的 n-範疇。 |
| `owl2_fs` | 1 | SROIQ 描述邏輯可判定片段；具受限模態深度的一階邏輯。 |

未知／使用者定義的框架會對應至 `MsfsCoordOrigin.Unregistered`（而 `"diakrisis"` 會對應至 `MsfsCoordOrigin.MetaClassifier`），對此 `coord_label()` 會傳回 `Maybe.None`，而非預設的 `(0, intensional)` 元組。`core/theory_interop/coord.vr` 中的精選目錄目前涵蓋 28 個框架條目以及 `"diakrisis"`。

---

## 4. τ 旗標 {#4-the-τ-flag}

τ 用於區分*內涵式*基礎理論（Per Martin-Löf——型別即命題，相等性即路徑）與*外延式*基礎理論（Bishop——型別即集合，相等性可判定）。Verum 的核心為 τ=1（內涵式，CCHM 立方基底）；若一個框架公理套件的主體探討內涵結構（等價性、路徑、同倫），則其為 τ=1；若其探討外延結構（算子代數、Hilbert 空間投影、受限矩陣度量），則為 τ=0。

| 框架 | τ | 備註 |
|---|---|---|
| `actic.raw` | extensional | 平凡外延式——無基礎理論。 |
| `lurie_htt` | intensional | 擬範疇（quasi-categories）、∞-範疇等價。 |
| `schreiber_dcct` | intensional | 凝聚 ∞-拓樸斯原語為路徑。 |
| `connes_reconstruction` | extensional | 譜三元組（spectral-triple）定義坍縮。 |
| `petz_classification` | extensional | 在定義相等性下判定的算子單調函式。 |
| `arnold_catastrophe` | intensional | 拓樸突變標準形式。 |
| `baez_dolan` | intensional | n-範疇基礎設施為內涵式。 |
| `owl2_fs` | intensional | 描述邏輯語法樹攜帶內涵路徑資訊。 |

`coord_of(α)` 函式傳回 `MsfsCoord { framework: Text, origin: MsfsCoordOrigin }`，其中 `origin` 為 `Catalogue(Ordinal, Bool) | Supplied(Ordinal, Bool) | Unregistered | MetaClassifier`；呼叫 `coord_label(c)` 即可投影出 `Maybe<MsfsLabel>`（`{ ordinal, tau }`）。

---

## 5. `theorem_coord` 投影 {#5-the-theoremcoord-projection}

一條定理通常會相依於**多個**框架公理。`theorem_coord` 將一組 MSFS 座標列表摺疊為 `MsfsTheoremCoord`：

```verum
public type MsfsLabel is {
    public ordinal: Ordinal,
    public tau:     Bool,      // true = 內涵式，false = 外延式
};

public type MsfsTheoremCoord is {
    dependencies:   List<MsfsCoord>,
    dependency_max: Maybe<MsfsLabel>,
};

public fn theorem_coord(coords: List<MsfsCoord>) -> MsfsTheoremCoord;
public fn dependency_coords(t: MsfsTheoremCoord) -> List<MsfsCoord>;
public fn dependency_label(t: MsfsTheoremCoord) -> Maybe<MsfsLabel>;
```

格論語意：

- **`dependencies`**（`dependency_coords`）——依序保留每一個輸入 `MsfsCoord` 及其 `MsfsCoordOrigin`。
- **`dependency_max.ordinal`**——當每個相依項目皆具備有效標籤時，為各公理序數的上確界（字典序最大值）。呼叫 `lurie_htt`（ω）與 `petz_classification`（2）的定理具有 ν = ω；呼叫 `schreiber_dcct`（ω+2）與 `lurie_htt`（ω）的定理則具有 ν = ω+2。
- **`dependency_max.tau`**——*合取式（conjunctive）*：唯有當每一個相依項目皆為內涵式時，定理才為內涵式。只要有一個外延式相依項目，就會將整條定理翻轉為外延式——外延性是 τ-合取的*吸收元素*。

空輸入——或任何包含 `Unregistered`、`MetaClassifier` 或無效序數條目的輸入列表——皆會傳回 `dependency_max: Maybe.None`（`"Empty inputs have no maximum"`）。

### 5.1 實作範例 {#5-1-worked-example}

```verum
mount core.action.articulation;
mount core.theory_interop.coord;

let mut deps: List<MsfsCoord> = List.new();
deps.push(coord_of(articulation_new("lurie_htt", "Lurie 2009", "yoneda")));
deps.push(coord_of(articulation_new("schreiber_dcct", "Schreiber 2013", "shape")));
deps.push(coord_of(articulation_new("petz_classification", "Petz 1996", "monotone")));

let agg: MsfsTheoremCoord = theorem_coord(deps);

// { ω, ω+2, 2 } 的上確界 = ω+2，且 petz_classification 為外延式（tau = false）
match dependency_label(agg.clone()) {
    Maybe.Some(label) => {
        assert(ord_eq(label.ordinal, ord_omega_plus(2)));
        assert(!label.tau);
    },
    Maybe.None => panic("expected complete dependency label"),
}

// 記錄了三個相依項目。
assert(dependency_coords(agg).len() == 3);
```

---

## 6. `verum audit --coord` CLI {#6-the-verum-audit-coord-cli}

`verum audit --coord` 會走訪專案中的每一個 `@framework(name, "citation")` 標記（定理、引理、推論、公理），並將每個不重複的框架投影至其 `(Framework, ν, τ)` 座標。純文字輸出會依框架分組並附上逐條定理（per-theorem）摘要區段；JSON 輸出（`schema_version: 3`）則會發射 `parsed_files`、`skipped_files`、`frameworks`（每項皆包含 `origin` 與結構化的 `ordinal_omega_coefficient`／`ordinal_finite_offset` 數對）、`per_theorem`、`malformed` 與 `invalid_verify`：

```bash
$ verum audit --coord
         --> Computing MSFS coordinate (Framework, ν, τ) per theorem

Declared MSFS framework labels (Framework, ν, τ)
──────────────────────────────────────────────────
  Parsed 1 .vr file(s), skipped 0 unparseable file(s).

  Found 4 theorem-level marker(s) across 4 framework(s):

  ▸ connes_reconstruction  ν=ω  τ=extensional  (1 marker)
    · axiom spectral_reconstruction  —  Connes-Chamseddine 2008  (src/lib.vr)

  ▸ lurie_htt  ν=ω  τ=intensional  (1 marker)
    · axiom yoneda_full  —  Lurie 2009 — HTT 6.2.2.7  (src/lib.vr)

  ▸ petz_classification  ν=2  τ=extensional  (1 marker)
    · axiom monotone_metrics  —  Petz 1996  (src/lib.vr)

  ▸ schreiber_dcct  ν=ω+2  τ=intensional  (1 marker)
    · axiom cohesive_modalities  —  Schreiber arXiv:1310.7930  (src/lib.vr)
```

JSON 輸出（節錄）：

```json
{
  "schema_version": 3,
  "parsed_files": 1,
  "skipped_files": 0,
  "frameworks": [
    {
      "framework": "lurie_htt",
      "origin": "catalogue",
      "ordinal": "ω",
      "ordinal_omega_coefficient": 1,
      "ordinal_finite_offset": 0,
      "tau": true,
      "usages": [
        {
          "item_kind": "axiom",
          "item_name": "yoneda_full",
          "citation": "Lurie 2009 — HTT 6.2.2.7",
          "file": "src/lib.vr"
        }
      ]
    }
  ],
  "per_theorem": [],
  "malformed": [],
  "invalid_verify": []
}
```

結構化數對 `(ordinal_omega_coefficient, ordinal_finite_offset)` 讓儀表板無須剖析 Unicode 字形即可正確排序 `{ω, ω+2, 2, 0}`。

---

## 7. 三種理論互通操作 {#7-the-three-theory-interop-operations}

`core.theory_interop.core` 提供三項核心理論互通操作：

```verum
public fn load_theory(
    registry: &mut TheoryRegistry,
    theory: Theory,
) -> Maybe<LoadedTheory>;                                    // §10.1

public fn translate(
    source: &LoadedTheory,
    target: &LoadedTheory,
    partial_map: &List<(Int, Int)>,
) -> Maybe<TranslationResult>;                               // §10.2

public fn check_coherence(
    registry: &TheoryRegistry,
    translation_pairs: &List<(Text, Text)>,
) -> CoherenceResult;                                        // §10.3
```

### 7.1 `load_theory`——米田嵌入 {#7-1-loadtheory-yoneda-embedding}

將具名 `Theory`（聲明與相依圖）註冊至 `TheoryRegistry` 中，並回傳帶有單調遞增註冊表控制代碼的 `Maybe.Some(LoadedTheory)`（若名稱為空或已註冊則回傳 `Maybe.None`）。

### 7.2 `translate`——Kan 擴張 {#7-2-translate-kan-extension}

依據 `source` 與 `target` 之間的部分聲明索引映射 `partial_map`，計算保守／樂觀聲明界限以及阻礙嚴重度 `Obs(F) ∈ [0, 1]`，並回傳 `Maybe.Some(TranslationResult)`（若索引無效或來源重複則回傳 `Maybe.None`）。

§10.2 裁決閾值設定（位於 `core.theory_interop.coord.TranslationVerdict`）：

| 範圍 | 裁決 | 是否准入？ |
|---|---|---|
| `Obs(F) == 0` | Morita 等價見證 | 是 |
| `(0, 0.05]` | 強轉譯 | 是 |
| `(0.05, 0.20]` | 中等轉譯 | 是 |
| `(0.20, 0.50]` | 弱轉譯 | 是 |
| `(0.50, 1]` | 不可轉譯（拒絕） | 否 |

```verum
let verdict: TranslationVerdict = verdict_of(0.10);
match verdict {
    TranslationVerdict.Moderate => print("translation admitted with caveats"),
    _                           => panic("expected Moderate"),
}
assert(verdict_admits(TranslationVerdict.Moderate));
assert(!verdict_admits(TranslationVerdict.Untranslatable));
```

### 7.3 `check_coherence`——Čech 下降 {#7-3-checkcoherence-čech-descent}

針對 `registry` 檢查 `translation_pairs` 中列出的已註冊兩兩轉譯，並驗證跨重疊處的三角形／複合一致性，回傳帶有已記錄違規項目與阻礙嚴重度的 `CoherenceResult`。

這正是讓理論轉譯*網絡*形成全域一致圖景的**下降操作**：轉譯在三重重疊上一致，因此可黏合為單一的全域截面（global section）。

---

## 8. 程式碼庫中的對應位置 {#8-where-to-look-in-the-codebase}

| 介面 | 原始碼 |
|---------|--------|
| §10.1 `load_theory` | `core/theory_interop/core.vr` |
| §10.2 `translate` 與 `TranslationVerdict` | `core/theory_interop/core.vr`、`core/theory_interop/coord.vr` |
| §10.3 `check_coherence` | `core/theory_interop/core.vr` |
| §10.4 `coord_of(α)` 與 `msfs_coord(...)` | `core/theory_interop/coord.vr` |
| §10.4 `theorem_coord` 多框架上界 | `core/theory_interop/coord.vr` |
| `verum audit --coord` 純文字 + JSON 輸出 | `crates/verum_cli/src/commands/audit.rs` |
| 結構化 `Ordinal` 型別（Cantor 正規式） | `core/theory_interop/coord.vr` |
| 自動誘導 ε(α) 保留輔助函式 | `core/theory_interop/coord.vr`（`auto_induced_epsilon_coord`、`auto_induced_epsilon_coord_preserves`） |

---

## 9. 延伸閱讀 {#9-further-reading}

- [框架公理](framework-axioms.md)——產生此處所取用之 Articulations 的 `@framework(name, citation)` 系統。
- [OC / DC 對偶標準程式庫](actic-dual.md)——對偶關係中以相依性為中心的一側；`Articulation` 與 `Enactment` 的來源。
- [闡釋項潔淨度](articulation-hygiene.md)——針對與框架公理層互動之自指建構的介面潔淨度規範。
- [可信核心](trusted-kernel.md)——取用框架公理的核心規則（`K-FwAx`、`K-Refine`）。
- MSFS 規範——定義了此模組 API 所遵循的模 2-堆疊 `𝔐` 與 `(Fw, ν, τ)` 投影。上游文件（Sereda 預印本，MSFS）是四個階層 `L_Fnd ⊋ L_Cls ⊋ L_Cls_top ⊋ L_Abs` 與 `L_Abs == ∅` 之 AFN-T 證明的規範性參考資料。
