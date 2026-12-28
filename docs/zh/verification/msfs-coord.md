---
sidebar_position: 20
title: "MSFS 坐标 (Framework, ν, τ)"
description: "Verum 文档：MSFS 坐标 (Framework, ν, τ)。"
locale: "zh"
canonicalId: "verification/msfs-coord"
canonicalSha256: "c10ad16c124fab5f"
slug: "/zh/docs/verification/msfs-coord"
---

# MSFS 坐标 — 定理的 `(Framework, ν, τ)` 格 {#msfs-coordinate-framework-ν-τ-lattice-for-theorems}

> Verum 中的每条定理都具有规范的 MSFS 坐标 `(Framework, ν, τ)`：它依赖哪些 Rich 基础、处于何种 Diakrisis ν-层级，以及其证明是内涵的（τ=1）还是外延的（τ=0）。该坐标在审计时计算，并将定理投影到 MSFS 的分类 2-stack `𝔐` 中。


---

## 快速开始 {#quick-start}

表示有限序数坐标三元组，并按字典序比较 MSFS 层级（stratum）位置：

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

## 1. MSFS 分类器 {#1-the-msfs-classifier}

`𝔐` 是形式系统的模空间——MSFS 的分类 2-stack（[Sereda 2026, DOI 10.5281/zenodo.19755781](https://doi.org/10.5281/zenodo.19755781)）：它的点是 *Rich 基础*（满足 (R1)–(R5) 的形式理论）的 Morita 等价类，其 k-态射是忠实解释与可证明的自然等价。

定理 T 在 `𝔐` 中具有一个*坐标* `(Fw, ν, τ)`：

- **Fw** — 框架足迹：T 所依赖的 `@framework(name, citation)` 公理集合。通过遍历 T 的 CoreTerm 并提取每个 `FrameworkAxiom` 节点计算得出。
- **ν** — Diakrisis 深度分层序数：T 的推理具有多少重 M-迭代。对于普通归纳证明为有限值；对于调用 ∞-范畴基础设施的证明为 ω；对于组合多个 ω-层级依赖的证明为 ω·n+k。
- **τ** — 内涵标志：`true`（内涵的，MLTT 切片）表示遵循内涵相等性的证明；`false`（外延的，ETT 切片）表示依赖算子代数坍缩或定义坍缩（例如 Connes 重构、Petz 分类）的证明。

该坐标通过以下命令计算并输出：

```bash
verum audit --coord               # 纯文本输出
verum audit --coord --format json # 适合 CI
```

该命令会遍历当前项目清单目录下的所有 `.vr` 文件（不接受位置路径参数）。

---

## 2. `Ordinal` 类型 {#2-the-ordinal-type}

ν 是一个*可数序数*；`core.theory_interop.coord` 提供了覆盖 ε₀ 以下一切序数的编码——远超标准六元组（six-pack）所需。该编码是 ε₀ 以下的规范康托尔范式前缀：

```verum
@derive(Clone)
public type Ordinal is {
    omega_coefficient: Int,   // 0 ⇒ 有限；1 ⇒ ω；2 ⇒ ω·2；…
    finite_offset:     Int,   // 加法余项
};
```

序对 `(omega_coefficient, finite_offset)` 编码序数 `ω·omega_coefficient + finite_offset`，因此：

| 序数 | `omega_coefficient` | `finite_offset` |
|---|---|---|
| 0 | 0 | 0 |
| 1, 2, 3, … | 0 | 1, 2, 3, … |
| ω | 1 | 0 |
| ω + 1, ω + 2 | 1 | 1, 2 |
| ω·2 | 2 | 0 |
| ω·2 + 1 | 2 | 1 |
| ω·n + k | n | k |

构造子：

```verum
ord_zero()                   // 0
ord_finite(n)                // n
ord_omega()                  // ω
ord_omega_plus(k)            // ω + k
ord_omega_times(n)           // ω · n
ord_omega_times_plus(n, k)   // ω·n + k
```

比较 `ord_lt(a, b)` 对该序对采用字典序——在 ε₀ 以下严格忠实于序数 `<` 关系：`ω·a₁ + b₁ < ω·a₂ + b₂  ⇔  a₁ < a₂ ∨ (a₁ = a₂ ∧ b₁ < b₂)`。`ord_max` 返回字典序最大值；`ord_eq` 为结构相等。

相同的编码也位于 `crates/verum_cli/src/commands/audit.rs`（`CliOrdinal`）中，从而使 `.vr` 标准库与 CLI 在 ν 的呈现上逐字节一致。该共享编码是单一事实来源。

---

## 3. 标准六元组 ν-表 {#3-the-standard-six-pack-ν-table}

`core.theory_interop.coord.coord_for_framework`（由 `core.theory_interop.coord.coord_of` 调用）提供了针对标准基础理论包（[验证接口](framework-axioms.md)）以及 `owl2_fs` 和中性 Actic 表达的精选 `(framework, ν, τ)` 查找表：

| 框架 | ν | 理据 |
|---|---|---|
| `actic.raw` | 0 | 无基础；格的中性元。 |
| `lurie_htt` | ω | ∞-范畴完备化，ω-层级基础设施。 |
| `schreiber_dcct` | ω + 2 | 凝聚 ∞-拓扑斯以 `∫ ⊣ ♭ ⊣ ♯`（两个额外模态）扩展 `lurie_htt`。 |
| `connes_reconstruction` | ω | 算子代数 ∞-呈现；与 Lurie HTT 同深度。 |
| `petz_classification` | 2 | 有限维矩阵度量；有界分析。 |
| `arnold_catastrophe` | 2 | 余维 ≤ 4 的范式分类器；有界余维。 |
| `baez_dolan` | ω + 1 | 带稳定化假设的 n-范畴。 |
| `owl2_fs` | 1 | SROIQ 可判定描述逻辑片段；有界模态深度的一阶逻辑。 |

未知 / 用户自定义框架会映射到 `MsfsCoordOrigin.Unregistered`（而 `"diakrisis"` 会映射到 `MsfsCoordOrigin.MetaClassifier`），对于这些条目，`coord_label()` 会返回 `Maybe.None`，而不是默认的 `(0, intensional)` 元组。`core/theory_interop/coord.vr` 中的精选目录目前包含 28 个框架条目以及 `"diakrisis"`。

---

## 4. τ-标志 {#4-the-τ-flag}

τ 用于区分*内涵*基础（Per Martin-Löf — 类型即命题，相等即路径）与*外延*基础（Bishop — 类型即集合，相等性可判定）。Verum 的内核是 τ=1（内涵的，CCHM 立方体基线）；如果一个框架公理包的主体讨论内涵结构（等价、路径、同伦），则其 τ=1；如果讨论外延结构（算子代数、希尔伯特空间投影、有界矩阵度量），则其 τ=0。

| 框架 | τ | 备注 |
|---|---|---|
| `actic.raw` | extensional | 平凡外延——无基础。 |
| `lurie_htt` | intensional | 拟范畴、∞-范畴等价。 |
| `schreiber_dcct` | intensional | 凝聚 ∞-拓扑斯原语即路径。 |
| `connes_reconstruction` | extensional | 谱三元组定义坍缩。 |
| `petz_classification` | extensional | 在定义相等意义下判定的算子单调函数。 |
| `arnold_catastrophe` | intensional | 拓扑突变范式。 |
| `baez_dolan` | intensional | n-范畴基础设施是内涵的。 |
| `owl2_fs` | intensional | 描述逻辑语法树携带内涵路径信息。 |

`coord_of(α)` 函数返回一个 `MsfsCoord { framework: Text, origin: MsfsCoordOrigin }`，其中 `origin` 为 `Catalogue(Ordinal, Bool) | Supplied(Ordinal, Bool) | Unregistered | MetaClassifier`；调用 `coord_label(c)` 可投影出 `Maybe<MsfsLabel>`（`{ ordinal, tau }`）。

---

## 5. `theorem_coord` 投影 {#5-the-theoremcoord-projection}

一条定理通常依赖**多个**框架公理。`theorem_coord` 将一组 MSFS 坐标折叠为一个 `MsfsTheoremCoord`：

```verum
public type MsfsLabel is {
    public ordinal: Ordinal,
    public tau:     Bool,      // true = 内涵，false = 外延
};

public type MsfsTheoremCoord is {
    dependencies:   List<MsfsCoord>,
    dependency_max: Maybe<MsfsLabel>,
};

public fn theorem_coord(coords: List<MsfsCoord>) -> MsfsTheoremCoord;
public fn dependency_coords(t: MsfsTheoremCoord) -> List<MsfsCoord>;
public fn dependency_label(t: MsfsTheoremCoord) -> Maybe<MsfsLabel>;
```

格论语义：

- **`dependencies`**（`dependency_coords`）— 按顺序保留每一个输入的 `MsfsCoord` 及其 `MsfsCoordOrigin`。
- **`dependency_max.ordinal`** — 当每个依赖项都具有有效标签时，为各公理序数的上确界（字典序最大值）。调用 `lurie_htt` (ω) 和 `petz_classification` (2) 的定理具有 ν = ω；调用 `schreiber_dcct` (ω+2) 和 `lurie_htt` (ω) 的定理具有 ν = ω+2。
- **`dependency_max.tau`** — *合取性的*：仅当每个依赖项都是内涵的，定理才是内涵的。单个外延依赖就会将整条定理翻转为外延——外延性是 τ-合取的*吸收元*。

空输入——或者包含任意 `Unregistered`、`MetaClassifier` 或无效序数条目的输入列表——都会返回 `dependency_max: Maybe.None`（`"Empty inputs have no maximum"`）。

### 5.1 演练示例 {#5-1-worked-example}

```verum
mount core.action.articulation;
mount core.theory_interop.coord;

let mut deps: List<MsfsCoord> = List.new();
deps.push(coord_of(articulation_new("lurie_htt", "Lurie 2009", "yoneda")));
deps.push(coord_of(articulation_new("schreiber_dcct", "Schreiber 2013", "shape")));
deps.push(coord_of(articulation_new("petz_classification", "Petz 1996", "monotone")));

let agg: MsfsTheoremCoord = theorem_coord(deps);

// { ω, ω+2, 2 } 上的上确界 = ω+2，且 petz_classification 是外延的（tau = false）
match dependency_label(agg.clone()) {
    Maybe.Some(label) => {
        assert(ord_eq(label.ordinal, ord_omega_plus(2)));
        assert(!label.tau);
    },
    Maybe.None => panic("expected complete dependency label"),
}

// 记录了三个依赖项。
assert(dependency_coords(agg).len() == 3);
```

---

## 6. `verum audit --coord` CLI {#6-the-verum-audit-coord-cli}

`verum audit --coord` 遍历项目中的每个 `@framework(name, "citation")` 标记（定理、引理、推论、公理），并将每个唯一框架投影到其 `(Framework, ν, τ)` 坐标。纯文本输出按框架分组并附带按定理汇总部分；JSON 输出（`schema_version: 3`）则会发射 `parsed_files`、`skipped_files`、`frameworks`（每项包含 `origin` 及结构化的 `ordinal_omega_coefficient` / `ordinal_finite_offset` 序对）、`per_theorem`、`malformed` 和 `invalid_verify`：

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

JSON 输出（节选）：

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

结构化序对 `(ordinal_omega_coefficient, ordinal_finite_offset)` 使仪表盘无需解析 Unicode 字形即可正确排序 `{ω, ω+2, 2, 0}`。

---

## 7. 三个理论互操作操作 {#7-the-three-theory-interop-operations}

`core.theory_interop.core` 提供了三项核心理论互操作操作：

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

### 7.1 `load_theory` — 米田嵌入 {#7-1-loadtheory-yoneda-embedding}

将具名的 `Theory`（命题及其依赖图）注册到 `TheoryRegistry` 中，并返回带有单调注册表句柄的 `Maybe.Some(LoadedTheory)`（若名称为空或已注册，则返回 `Maybe.None`）。

### 7.2 `translate` — Kan 扩张 {#7-2-translate-kan-extension}

根据 `source` 与 `target` 之间的部分命题索引映射 `partial_map`，计算保守/乐观命题界以及阻碍严重度 `Obs(F) ∈ [0, 1]`，并返回 `Maybe.Some(TranslationResult)`（若索引无效或存在重复源索引，则返回 `Maybe.None`）。

§10.2 裁定阈值划分（位于 `core.theory_interop.coord.TranslationVerdict`）：

| 范围 | 裁定 | 是否准入？ |
|---|---|---|
| `Obs(F) == 0` | Morita 等价见证 | 是 |
| `(0, 0.05]` | 强翻译 | 是 |
| `(0.05, 0.20]` | 中等翻译 | 是 |
| `(0.20, 0.50]` | 弱翻译 | 是 |
| `(0.50, 1]` | 不可翻译（拒绝） | 否 |

```verum
let verdict: TranslationVerdict = verdict_of(0.10);
match verdict {
    TranslationVerdict.Moderate => print("translation admitted with caveats"),
    _                           => panic("expected Moderate"),
}
assert(verdict_admits(TranslationVerdict.Moderate));
assert(!verdict_admits(TranslationVerdict.Untranslatable));
```

### 7.3 `check_coherence` — Čech 下降 {#7-3-checkcoherence-čech-descent}

对照 `registry` 检查 `translation_pairs` 中列出的已注册成对翻译，并验证重叠部分上的三角/复合相干性，返回包含已记录违例与阻碍严重度的 `CoherenceResult`。

这是使理论翻译*网络*形成全局一致图景的**下降操作**：翻译在三重重叠上达成一致，因此它们粘合成单一的全局截面。

---

## 8. 代码库索引 {#8-where-to-look-in-the-codebase}

| 接口 | 源码 |
|------|------|
| §10.1 `load_theory` | `core/theory_interop/core.vr` |
| §10.2 `translate` 与 `TranslationVerdict` | `core/theory_interop/core.vr`、`core/theory_interop/coord.vr` |
| §10.3 `check_coherence` | `core/theory_interop/core.vr` |
| §10.4 `coord_of(α)` 与 `msfs_coord(...)` | `core/theory_interop/coord.vr` |
| §10.4 `theorem_coord` 多框架上界 | `core/theory_interop/coord.vr` |
| `verum audit --coord` 纯文本 + JSON 输出 | `crates/verum_cli/src/commands/audit.rs` |
| 结构化 `Ordinal` 类型（康托尔范式） | `core/theory_interop/coord.vr` |
| 自动诱导 ε(α) 保持辅助函数 | `core/theory_interop/coord.vr`（`auto_induced_epsilon_coord`、`auto_induced_epsilon_coord_preserves`） |

---

## 9. 延伸阅读 {#9-further-reading}

- [框架公理](framework-axioms.md) — 生成此处所消费 Articulation 的 `@framework(name, citation)` 系统。
- [OC / DC 对偶标准库](actic-dual.md) — 对偶中以依赖为中心的一侧；`Articulation` 与 `Enactment` 的来源。
- [表达卫生性](articulation-hygiene.md) — 与框架公理层交互的自指构造的表面卫生性。
- [可信内核](trusted-kernel.md) — 消费框架公理的内核规则（`K-FwAx`、`K-Refine`）。
- MSFS 规范 — 定义了本模块 API 所遵循的模 2-stack `𝔐` 以及 `(Fw, ν, τ)` 投影。上游文档（Sereda 预印本，MSFS）是四个层级 `L_Fnd ⊋ L_Cls ⊋ L_Cls_top ⊋ L_Abs` 以及 `L_Abs == ∅` 的 AFN-T 证明的规范性参考。
