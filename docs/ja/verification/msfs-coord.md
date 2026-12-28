---
sidebar_position: 20
title: "MSFS 座標 (Framework, ν, τ)"
description: "Verum ドキュメント：MSFS 座標 (Framework, ν, τ)。"
locale: "ja"
canonicalId: "verification/msfs-coord"
canonicalSha256: "c10ad16c124fab5f"
slug: "/ja/docs/verification/msfs-coord"
---

# MSFS 座標 — 定理の `(Framework, ν, τ)` 束 {#msfs-coordinate-framework-ν-τ-lattice-for-theorems}

> Verum のすべての定理には標準的な MSFS 座標 `(Framework, ν, τ)` が存在します。すなわち、どの Rich 基礎理論に依存するか、どの Diakrisis ν 階層に位置するか、そしてその証明が内包的（intensional, τ=1）か外延的（extensional, τ=0）かを表します。座標は監査時に計算され、定理を MSFS の分類 2-スタック `𝔐` へと射影します。


---

## クイックスタート {#quick-start}

有限順序数の座標三つ組を表現し、MSFS 階層位置を辞書式に比較します：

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

`𝔐` は形式体系のモジュライ空間 — MSFS の分類 2-スタック（[Sereda 2026, DOI 10.5281/zenodo.19755781](https://doi.org/10.5281/zenodo.19755781)）です。その点は *Rich 基礎理論*（(R1)–(R5) を満たす形式理論）の森田同値類であり、k-射は忠実な解釈および証明可能な自然同値です。

定理 T は `𝔐` において*座標* `(Fw, ν, τ)` を持ちます。

- **Fw** — フレームワークフットプリント：T が依存する `@framework(name, citation)` 公理の集合。T の CoreTerm を走査し、すべての `FrameworkAxiom` ノードを抽出することで計算されます。
- **ν** — Diakrisis 深度階層化順序数：T の推論がどれほど M 反復されているかを表します。通常の帰納的証明では有限、∞-圏論インフラストラクチャを呼び出す証明では ω、複数の ω 階層依存関係を合成する証明では ω·n+k となります。
- **τ** — 内包フラグ：内包的等価性を尊重する証明では `true`（内包的、MLTT スライス）、作用素代数的または定義的崩壊（例：Connes 再構成、Petz 分類）に依存する証明では `false`（外延的、ETT スライス）となります。

座標は以下のコマンドで計算および表示されます。

```bash
verum audit --coord               # プレーン出力
verum audit --coord --format json # CI 向け出力
```

このコマンドは現在のプロジェクトマニフェストディレクトリ配下のすべての `.vr` ファイルを走査します（位置引数としてのパスは受け付けません）。

---

## 2. `Ordinal` 型 {#2-the-ordinal-type}

ν は*可算順序数*です。`core.theory_interop.coord` は、ε₀ 未満のすべてをカバーするエンコーディングを提供しており、標準 6 種（standard six-pack）が必要とする範囲をはるかに超えています。このエンコーディングは、ε₀ 未満の標準的なカントール標準形プレフィックスです。

```verum
@derive(Clone)
public type Ordinal is {
    omega_coefficient: Int,   // 0 ⇒ 有限; 1 ⇒ ω; 2 ⇒ ω·2; …
    finite_offset:     Int,   // 加法剰余
};
```

対 `(omega_coefficient, finite_offset)` は順序数 `ω·omega_coefficient + finite_offset` を符号化するため、以下のようになります。

| 順序数 | `omega_coefficient` | `finite_offset` |
|---|---|---|
| 0 | 0 | 0 |
| 1, 2, 3, … | 0 | 1, 2, 3, … |
| ω | 1 | 0 |
| ω + 1, ω + 2 | 1 | 1, 2 |
| ω·2 | 2 | 0 |
| ω·2 + 1 | 2 | 1 |
| ω·n + k | n | k |

コンストラクタ：

```verum
ord_zero()                   // 0
ord_finite(n)                // n
ord_omega()                  // ω
ord_omega_plus(k)            // ω + k
ord_omega_times(n)           // ω · n
ord_omega_times_plus(n, k)   // ω·n + k
```

比較 `ord_lt(a, b)` は対に対する辞書式順序であり、ε₀ までの順序数 `<` 関係に厳密に忠実です。
`ω·a₁ + b₁ < ω·a₂ + b₂  ⇔  a₁ < a₂ ∨ (a₁ = a₂ ∧ b₁ < b₂)`。
`ord_max` は辞書式最大値を返し、`ord_eq` は構造的等価性を表します。

同じエンコーディングは `crates/verum_cli/src/commands/audit.rs`（`CliOrdinal`）にも存在するため、`.vr` 標準ライブラリと CLI は ν のレンダリングにおいてバイト単位で一致します。この共有エンコーディングが単一の信頼情報源です。

---

## 3. 標準 6 種（six-pack）の ν テーブル {#3-the-standard-six-pack-ν-table}

`core.theory_interop.coord.coord_for_framework`（`core.theory_interop.coord.coord_of` から利用）は、標準基礎パッケージ群（[検証インターフェース](framework-axioms.md)）と `owl2_fs`、および中立的な Actic 分節（articulation）に対するキュレーション済み `(framework, ν, τ)` ルックアップテーブルを提供します。

| フレームワーク | ν | 根拠 |
|---|---|---|
| `actic.raw` | 0 | 基礎理論なし。束の中立元。 |
| `lurie_htt` | ω | ∞-圏完備化、ω 階層インフラストラクチャ。 |
| `schreiber_dcct` | ω + 2 | 凝集 ∞-トポスは `lurie_htt` を `∫ ⊣ ♭ ⊣ ♯`（2 つの追加様相）で拡張します。 |
| `connes_reconstruction` | ω | 作用素代数的 ∞-表現。Lurie HTT と同じ深度。 |
| `petz_classification` | 2 | 有限次元行列計量。有界解析。 |
| `arnold_catastrophe` | 2 | 余次元 ≤ 4 標準形分類器。有界余次元。 |
| `baez_dolan` | ω + 1 | 安定化仮説を伴う n-圏。 |
| `owl2_fs` | 1 | SROIQ 記述論理決定可能断片。有界様相深度を持つ一階述語論理。 |

未知のフレームワークやユーザー定義フレームワークは `MsfsCoordOrigin.Unregistered` に写像され（また `"diakrisis"` は `MsfsCoordOrigin.MetaClassifier` に写像され）、これらに対して `coord_label()` はデフォルトの `(0, intensional)` タプルではなく `Maybe.None` を返します。`core/theory_interop/coord.vr` 内のキュレーション済みカタログは現在、28 個のフレームワークエントリと `"diakrisis"` を網羅しています。

---

## 4. τ フラグ {#4-the-τ-flag}

τ は、*内包的*基礎理論（Per Martin-Löf — 型は命題、等価性はパス）と*外延的*基礎理論（Bishop — 型は集合、等価性は決定可能）を分離します。Verum のカーネルは τ=1（内包的、CCHM キュービカルベースライン）です。フレームワーク公理パッケージは、その本体が内包的構造（同値、パス、ホモトピー）について語る場合は τ=1 となり、外延的構造（作用素代数、ヒルベルト空間射影、有界行列計量）について語る場合は τ=0 となります。

| フレームワーク | τ | 備考 |
|---|---|---|
| `actic.raw` | extensional | 自明に外延的 — 基礎理論なし。 |
| `lurie_htt` | intensional | 準圏、∞-圏論的同値。 |
| `schreiber_dcct` | intensional | 凝集 ∞-トポスプリミティブはパスです。 |
| `connes_reconstruction` | extensional | スペクトル三つ組の定義的崩壊。 |
| `petz_classification` | extensional | 定義的等価性のもとで決定される作用素単調関数。 |
| `arnold_catastrophe` | intensional | 位相的カタストロフィー標準形。 |
| `baez_dolan` | intensional | n-圏論インフラストラクチャは内包的です。 |
| `owl2_fs` | intensional | DL 構文木は内包的パス情報を保持します。 |

`coord_of(α)` 関数は `MsfsCoord { framework: Text, origin: MsfsCoordOrigin }` を返します。ここで `origin` は `Catalogue(Ordinal, Bool) | Supplied(Ordinal, Bool) | Unregistered | MetaClassifier` であり、`coord_label(c)` を呼び出すことで `Maybe<MsfsLabel>`（`{ ordinal, tau }`）を射影できます。

---

## 5. `theorem_coord` 射影 {#5-the-theoremcoord-projection}

定理は通常、**複数**のフレームワーク公理に依存します。`theorem_coord` は、MSFS 座標のリストを `MsfsTheoremCoord` へと畳み込みます。

```verum
public type MsfsLabel is {
    public ordinal: Ordinal,
    public tau:     Bool,      // true = 内包的、false = 外延的
};

public type MsfsTheoremCoord is {
    dependencies:   List<MsfsCoord>,
    dependency_max: Maybe<MsfsLabel>,
};

public fn theorem_coord(coords: List<MsfsCoord>) -> MsfsTheoremCoord;
public fn dependency_coords(t: MsfsTheoremCoord) -> List<MsfsCoord>;
public fn dependency_label(t: MsfsTheoremCoord) -> Maybe<MsfsLabel>;
```

束論的意味論：

- **`dependencies`**（`dependency_coords`） — 入力されたすべての `MsfsCoord` をその `MsfsCoordOrigin` とともに順序を保って保持します。
- **`dependency_max.ordinal`** — すべての依存関係が有効なラベルを持つ場合の、公理ごとの順序数の上限（辞書式最大値）。`lurie_htt` (ω) と `petz_classification` (2) を呼び出す定理は ν = ω となり、`schreiber_dcct` (ω+2) と `lurie_htt` (ω) を呼び出す定理は ν = ω+2 となります。
- **`dependency_max.tau`** — *連言的*：すべての依存関係が内包的な場合にのみ、定理は内包的になります。1 つでも外延的な依存関係があると定理全体が外延的に反転します。外延性は τ-連言の*吸収元*です。

空の入力、または `Unregistered`・`MetaClassifier`・無効な順序数のエントリを含む入力リストは、`dependency_max: Maybe.None`（`"Empty inputs have no maximum"`）を返します。

### 5.1 具体例 {#5-1-worked-example}

```verum
mount core.action.articulation;
mount core.theory_interop.coord;

let mut deps: List<MsfsCoord> = List.new();
deps.push(coord_of(articulation_new("lurie_htt", "Lurie 2009", "yoneda")));
deps.push(coord_of(articulation_new("schreiber_dcct", "Schreiber 2013", "shape")));
deps.push(coord_of(articulation_new("petz_classification", "Petz 1996", "monotone")));

let agg: MsfsTheoremCoord = theorem_coord(deps);

// { ω, ω+2, 2 } 上の上限（sup）= ω+2、かつ petz_classification は外延的（tau = false）
match dependency_label(agg.clone()) {
    Maybe.Some(label) => {
        assert(ord_eq(label.ordinal, ord_omega_plus(2)));
        assert(!label.tau);
    },
    Maybe.None => panic("expected complete dependency label"),
}

// 3 つの依存関係が記録される。
assert(dependency_coords(agg).len() == 3);
```

---

## 6. `verum audit --coord` CLI {#6-the-verum-audit-coord-cli}

`verum audit --coord` は、プロジェクト内のすべての `@framework(name, "citation")` マーカー（定理、補題、系、公理）を走査し、一意な各フレームワークを `(Framework, ν, τ)` 座標へ射影します。プレーン出力では定理ごとのサマリーセクションを添えてフレームワークごとにグループ化し、JSON 出力（`schema_version: 3`）では `parsed_files`、`skipped_files`、`frameworks`（それぞれ `origin` と構造化された `ordinal_omega_coefficient` / `ordinal_finite_offset` 対を含む）、`per_theorem`、`malformed`、および `invalid_verify` を出力します。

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

JSON 出力（一部省略）：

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

構造化対 `(ordinal_omega_coefficient, ordinal_finite_offset)` により、ダッシュボードは Unicode グリフをパースすることなく `{ω, ω+2, 2, 0}` を正しくソートできます。

---

## 7. 3 つの理論相互運用操作 {#7-the-three-theory-interop-operations}

`core.theory_interop.core` は 3 つの主要な理論相互運用操作を提供します。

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

### 7.1 `load_theory` — 米田埋め込み {#7-1-loadtheory-yoneda-embedding}

名前付き `Theory`（主張と依存グラフ）を `TheoryRegistry` に登録し、単調なレジストリハンドルとともに `Maybe.Some(LoadedTheory)` を返します（名前が空であるか登録済みの場合は `Maybe.None` を返します）。

### 7.2 `translate` — カン拡張 {#7-2-translate-kan-extension}

`source` と `target` の間の部分主張インデックス対応 `partial_map` から、保守的／楽観的な主張境界と障害深刻度 `Obs(F) ∈ [0, 1]` を計算し、`Maybe.Some(TranslationResult)` を返します（無効なインデックスや重複ソースの場合は `Maybe.None`）。

§10.2 判定しきい値（`core.theory_interop.coord.TranslationVerdict`）：

| 範囲 | 判定 | 受理するか |
|---|---|---|
| `Obs(F) == 0` | 森田同値証人（Morita-equivalence witness） | はい |
| `(0, 0.05]` | 強い翻訳（Strong translation） | はい |
| `(0.05, 0.20]` | 中程度の翻訳（Moderate translation） | はい |
| `(0.20, 0.50]` | 弱い翻訳（Weak translation） | はい |
| `(0.50, 1]` | 翻訳不能（拒否）（Untranslatable） | いいえ |

```verum
let verdict: TranslationVerdict = verdict_of(0.10);
match verdict {
    TranslationVerdict.Moderate => print("translation admitted with caveats"),
    _                           => panic("expected Moderate"),
}
assert(verdict_admits(TranslationVerdict.Moderate));
assert(!verdict_admits(TranslationVerdict.Untranslatable));
```

### 7.3 `check_coherence` — チェック降下（Čech descent） {#7-3-checkcoherence-čech-descent}

`translation_pairs` に列挙された登録済みの対ごとの翻訳を `registry` に対して検査し、重なり部分にわたる三角／合成の一貫性を検証して、記録された違反と障害深刻度を含む `CoherenceResult` を返します。

これは理論翻訳の*ウェブ*が大域的に整合的な描像を形成できるようにする**降下操作**です。翻訳が 3 重の重なり上で一致するため、それらは単一の大域的切断（global section）へと貼り合わされます。

---

## 8. コードベース内の参照箇所 {#8-where-to-look-in-the-codebase}

| インターフェース | ソース |
|---------|--------|
| §10.1 `load_theory` | `core/theory_interop/core.vr` |
| §10.2 `translate` および `TranslationVerdict` | `core/theory_interop/core.vr`, `core/theory_interop/coord.vr` |
| §10.3 `check_coherence` | `core/theory_interop/core.vr` |
| §10.4 `coord_of(α)` および `msfs_coord(...)` | `core/theory_interop/coord.vr` |
| §10.4 `theorem_coord` 複数フレームワーク上限 | `core/theory_interop/coord.vr` |
| `verum audit --coord` プレーン + JSON 出力 | `crates/verum_cli/src/commands/audit.rs` |
| 構造化 `Ordinal` 型（カントール標準形） | `core/theory_interop/coord.vr` |
| 自動誘導 ε(α) 保存ヘルパー | `core/theory_interop/coord.vr` (`auto_induced_epsilon_coord`, `auto_induced_epsilon_coord_preserves`) |

---

## 9. 関連資料 {#9-further-reading}

- [フレームワーク公理](framework-axioms.md) — ここで消費される Articulation を生成する `@framework(name, citation)` システム。
- [OC / DC 双対標準ライブラリ](actic-dual.md) — 双対性の依存関係中心側であり、`Articulation` と `Enactment` の源泉。
- [分節の健全な取り扱い](articulation-hygiene.md) — フレームワーク公理レイヤーと相互作用する自己言及的構成要素の表面健全性ルール。
- [信頼カーネル](trusted-kernel.md) — フレームワーク公理を消費するカーネル規則（`K-FwAx`, `K-Refine`）。
- MSFS 仕様 — 本モジュールの API が従うモジュライ 2-スタック `𝔐` および `(Fw, ν, τ)` 射影を定義しています。アップストリームの文書（Sereda プレプリント、MSFS）は、4 つの階層 `L_Fnd ⊋ L_Cls ⊋ L_Cls_top ⊋ L_Abs` および `L_Abs == ∅` を示す AFN-T 証明に対する規範的リファレンスです。
