---
sidebar_position: 6
title: "Foundation — メタ理論プロファイル"
description: "Foundation プリミティブ：ZfcTwoInacc、Hott、Cubical、Cic、Mltt、Eff、および CustomFoundation — 各 cog は自身の証明コーパスが依拠する基盤プロファイルを宣言します。"
slug: "/ja/docs/architecture-types/primitives/foundation"
locale: "ja"
canonicalId: "architecture-types/primitives/foundation"
canonicalSha256: "aef57ac7ef4c4b2b"
---

# Foundation — メタ理論プロファイル {#foundation-meta-theoretic-profile}

ATS-V における **foundation（基盤）** とは、cog の証明コーパスが依拠するメタ理論プロファイルを指します。Verum の検証機構は複数の基盤を許容しますが、すべてのペアが自動的に互換性を持つわけではありません。明示的な関手ブリッジ（functor-bridge）なしに互いに矛盾する基盤を持つ 2 つの cog を合成すると、[`AP-005 FoundationDrift`](../anti-patterns/classical.md#ap-005) が発火します。

Foundation プリミティブは*「この cog の証明コーパスはどの数学的宇宙の下で生きているのか？」*という問いに答えます。基盤横断の出典および基盤プロファイルは、`verum audit --framework-axioms`、`verum audit --foundation-profiles`、`verum audit --framework-conflicts`、および `verum audit --arch-corpus` によって監査可能です。

## 1. Foundation バリアント {#1-the-foundation-variant}

```verum
public type Foundation is
    | ZfcTwoInacc
    | Hott
    | Cubical
    | Cic
    | Mltt
    | Eff
    | CustomFoundation(Text, Text);   // (name, framework_corpus)
```

6 つの正準プロファイルに加え、カスタム用のエスケープハッチがあります（カーネル側では `verum_kernel::arch::Foundation::Custom { name, framework_corpus }` としてミラーリングされます）。

| Foundation | タグ（`foundation_tag`） | 解釈 | 典型的な用途 |
|------------|------------------------|---------|-------------|
| **`ZfcTwoInacc`** | `"zfc_two_inacc"` | Zermelo-Fraenkel 集合論 + 2 つの強到達不能基数 | デフォルト。Verum のカーネル規則はこのプロファイルの下で健全です。 |
| **`Hott`** | `"hott"` | ホモトピー型理論（一価基盤 / Univalent Foundations） | 高次帰納型、同値としての等号。 |
| **`Cubical`** | `"cubical"` | キュービカル型理論 | HoTT のパス型の計算的解釈。 |
| **`Cic`** | `"cic"` | Calculus of Inductive Constructions | Coq/Rocq スタイルの依存帰納型理論。 |
| **`Mltt`** | `"mltt"` | Martin-Löf 型理論 | 依存型理論の直観主義的核心。 |
| **`Eff`** | `"eff"` | 実効トポス（Effective Topos） | Hyland の実現可能性トポス（構成的実現可能性意味論）。 |
| **`CustomFoundation(name, framework_corpus)`** | `"custom"` | プロジェクト固有 | 登録済みフレームワークコーパスを引用するユーザー定義基盤。 |

## 2. デフォルト — `ZfcTwoInacc` {#2-the-default-zfctwoinacc}

`@arch_module(...)` が基盤を指定しない場合、コンパイラはデフォルトで `Foundation.ZfcTwoInacc` を適用します。これは以下の性質が成り立つ基盤です。

- Verum のカーネル規則の健全性が証明されている。
- 信頼基盤（trusted-base）カーネルの宇宙階層が解釈可能である。
- 反映タワー（reflection tower）の有限反映診断が証明履行される。

### タグ使用規約 {#tag-usage-convention}

`Foundation` バリアント型には 7 つのコンストラクタがありますが、`core/math/hott.vr` や `core/math/cubical.vr` を含め、`core/` 全体で標準タグとして用いられるのは `ZfcTwoInacc` です。これらのモジュールは HoTT およびキュービカルのプリミティブを*公開*していますが、その `.vr` ソース自体は Verum の標準的な ZFC メタ理論の中で実装されています。

非 ZFC の正準バリアント（`Hott`、`Cubical`、`Cic`、`Mltt`、`Eff`）は、自身の `.vr` 意味論の健全性のためにその基盤の公理を必要とする cog のために予約されています。`verum_kernel::arch_anti_pattern` において、引用された公理と矛盾する基盤を主張することは [`AP-023 FoundationForgery`](../anti-patterns/articulation.md#ap-023) に該当します（現在はカーネルテスト／プローブで実行されており、`foundation_forgeries` は `phase_ats_v` や `verum audit --arch-corpus` ではまだ設定されません）。

## 3. Foundation 互換性テーブル {#3-foundation-compatibility-table}

`foundation_directly_subsumed_by(src, target)`（`verum_kernel::arch::Foundation::directly_subsumed_by` をミラーリング）は、明示的なブリッジなしで許容される関係として、同一性および 2 つの非対称な正準包摂関係のみを認識します。

| `src` | `target` | 根拠 |
|-------|----------|---------------|
| `F` | `F`（任意の正準 `F`） | 同一性（反射律） |
| `Mltt` | `Cic` | CIC は Martin-Löf 型理論を包摂する（MLTT + 帰納族） |
| `Hott` | `Cubical` | キュービカル型理論は Book HoTT を包摂する |

`foundation_directly_subsumed_by` は意図的に**非対称**です。`foundation_directly_subsumed_by(Cic, Mltt)` は `false` であり、`foundation_directly_subsumed_by(Cubical, Hott)` も `false` です（`core.architecture.types` の `foundation_canonical_inclusions_hold()` で固定されています）。

2 つの cog `A` と `B` を合成する際、`check_foundation_drift`（`AP-005`）、`compose(A, B)`、および `CorpusInvariant.FoundationConsistency` は、`A.foundation == B.foundation` であるか、いずれかの方向に直接包摂関係が成り立つ場合（`Mltt ↔ Cic`、`Hott ↔ Cubical`）に限りそのペアを受理します。パラダイム横断のすべてのペア — たとえば `ZfcTwoInacc ↔ Hott`、`ZfcTwoInacc ↔ Cic`、`ZfcTwoInacc ↔ Mltt`、または `CustomFoundation` を含む任意のペア — には明示的な関手ブリッジが必要です。

## 4. 基盤の橋渡し — `@framework(bridge_corpus, ...)` と `@arch_corpus` {#4-bridging-foundations-framework-bridgecorpus-and-archcorpus}

互換性のない基盤にある 2 つの cog を合成する必要がある場合、ATS-V は 2 つの属性サーフェスを通じて基盤横断の継ぎ目を文書化します。

1. **`@framework(bridge_corpus, "...")` による橋渡し公理または定理上の出典マーカー**：

```verum
@framework(bridge_corpus, "Voevodsky 2014 — simplicial set model of UF (Hott → ZfcTwoInacc)")
public axiom lift_hott_to_zfc() -> Bool;
```

2. **`@arch_corpus(foundation_bridges: [...])` によるコーパスレベルのブリッジ宣言**（`verum_kernel::arch_parse::parse_arch_corpus` によってパースされます。なお、現時点ではカーネルのユニットテスト以外にコンパイラ／CLI の呼び出し元はありません）：

```verum
@arch_corpus(
    invariants: [
        CorpusInvariant.NoCircularDependencies,
        CorpusInvariant.FoundationConsistency,
        CorpusInvariant.NoLAbsClaim,
        CorpusInvariant.CapabilityClosure,
    ],
    foundation_bridges: [
        ("my_app.research.eq_proofs", "hott_to_zfc_simplicial_bridge"),
    ],
)
module my_app.root;
```

現在の検査器接続に関する注意：

- `@framework(bridge_corpus, "...")` は、プロジェクトの機械可読な信頼境界の一部として `verum audit --framework-axioms` および `verum audit --foundation-profiles` に現れ、監査者に対して解釈定理を明示します。
- 現時点では、`check_foundation_drift`（`AP-005`）も `check_foundation_consistency`（`CorpusInvariant.FoundationConsistency`）も、`foundation_bridges` や `@framework(bridge_corpus, ...)` に基づいて非互換な基盤ペアを抑制することはありません。ブリッジを認識した自動抑制は、コンパイラや CLI にはまだ接続されていません。

## 5. なぜ基盤が重要か — 健全性への帰結 {#5-why-foundations-matter-soundness-consequences}

ATS-V が任意の基盤横断合成を無条件に許さず、基盤を明示的に追跡する理由は 2 つあります。

### 5.1 基盤が異なれば公理も非互換になる {#5-1-different-foundations-have-incompatible-axioms}

Voevodsky の一価性公理（univalence axiom）は `Hott` および `Cubical` では成り立ちますが、古典的な `MlttUip` / `Cic` 環境における UIP（同一性証明の一意性：uniqueness of identity proofs）とは非互換です。一価性に依存する cog と UIP に依存する cog を、分離も明示的なブリッジもなしに合成すると矛盾が導かれます。

Foundation プリミティブは暗黙のパラダイム横断合成を防ぎ、直接の辺は [`AP-005 FoundationDrift`](../anti-patterns/classical.md#ap-005) で、マルチホップ連鎖（`depth ≥ 2`）は [`AP-019 FoundationDowngrade`](../anti-patterns/articulation.md#ap-019) で捕捉します。

### 5.2 基盤が異なれば宇宙階層も異なる {#5-2-different-foundations-have-different-universe-hierarchies}

`ZfcTwoInacc` は 2 つの強到達不能基数（`κ₁ < κ₂`）によって宇宙をモデル化するのに対し、`Cic`、`Mltt`、および `Hott` はそれぞれ異なる累積性および宇宙多相の規律を持ちます。明示的な解釈なしに異なる基盤間で宇宙に関する仮定を混在させると、宇宙レベル推論が不健全になります。

## 6. 基盤とフレームワーク出典の監査 {#6-auditing-foundations-and-framework-citations}

4 つの `verum audit` フラグがプロジェクトの基盤サーフェスを検査します。

- **`verum audit --framework-axioms`** — `axiom`、`theorem`、`lemma`、および `corollary` 宣言に付与されたすべての `@framework(name, "citation")` マーカーを列挙し、フレームワーク名ごとにグループ化します。

```text
$ verum audit --framework-axioms

Framework-axiom trusted boundary
────────────────────────────────────────
  Parsed 42 .vr file(s), skipped 0 unparseable file(s).

  Found 4 marker(s) across 2 framework(s):

  ▸ bridge_corpus (1 marker)
    · axiom lift_hott_to_zfc  —  Voevodsky 2014 — simplicial set model of UF  (src/bridges/hott_to_zfc.vr)

  ▸ lurie_htt (3 markers)
    · axiom sheafification_is_topos  —  HTT 6.2.2.7  (src/category.vr)
    · axiom adjoint_functor_thm      —  HTT 5.5.2.9  (src/category.vr)
    · axiom accessible_inf_cat       —  HTT 5.4.2    (src/category.vr)
```

- **`verum audit --foundation-profiles`** — すべての `@framework(...)` 出典をその背後にある論理基盤（`verum_kernel::foundation_profile` の `FoundationProfile`）に分類し、基盤ごとの件数と未解決のフレームワーク名を出力し、非互換ペア（UIP ⊥ 一価性など）にフラグを立て、`target/audit-reports/foundation-profiles.json` に書き出します。
- **`verum audit --framework-conflicts`** — 引用された異なるフレームワーク名を既知の非互換マトリクスと照合し、競合があれば非ゼロで終了します。
- **`verum audit --arch-corpus`** — 注釈付きのすべての cog が宣言した `@arch_module(foundation: ...)` タグを、cog 横断の `AP-005` / `AP-019` 違反とともに `target/audit-reports/arch-corpus.json` へ報告します。

## 7. カスタム基盤 {#7-custom-foundations}

6 つの正準プロファイル以外の基盤を必要とするプロジェクトでは、Verum 側で `Foundation.CustomFoundation(name, framework_corpus)` を構築します（`verum_kernel::arch::Foundation::Custom { name, framework_corpus }` をミラーリング）。

```verum
mount core.architecture.types.{Foundation, foundation_tag};

public fn lambda_pi_foundation() -> Foundation {
    Foundation.CustomFoundation(
        "lambda_pi_modulo",
        "Cousineau-Dowek 2007 — lambda-Pi calculus modulo",
    )
}
```

カスタム基盤には以下の性質があります。

- 人間可読な `name` と `framework_corpus` 出典の両方を保持し、`foundation_tag` を通じてタグ `"custom"` として出力されます。
- `foundation_directly_subsumed_by` に対して**不透明（opaque）**です — 他の基盤とのあらゆる合成には明示的なブリッジが必要です。
- 明示的な `declarations.anchoring` フィールドなしに `Lifecycle.Theorem(...)` と組み合わせると [`AP-039 AnchoringOverextension`](../anti-patterns/articulation.md#ap-039) を発火させます（カスタム基盤は 6 つの CHL ドメインプロファイルの外側にあるため）。

**パーサの制限：** `verum_kernel::arch_parse::parse_foundation` は `@arch_module(foundation: ...)` 内で 6 つの正準ユニットバリアント（`ZfcTwoInacc`、`Hott`、`Cubical`、`Cic`、`Mltt`、`Eff`）を受理します。カスタム基盤の下で動作する cog は、プログラム上の `Foundation.CustomFoundation(...)` 値と併せて `@framework(<corpus>, "<citation>")` を通じて外部コーパスを引用します。

## 8. 基盤アンチパターン {#8-foundation-anti-patterns}

4 つのアンチパターンが宣言、本体、および cog 横断グラフにわたる基盤規律を強制します。

| アンチパターン | スコープ | トリガー |
|--------------|-------|---------|
| [`AP-005 FoundationDrift`](../anti-patterns/classical.md#ap-005) | 直接合成 | ブリッジなしに、等しくも直接包摂関係（`Mltt → Cic`、`Hott → Cubical`）にもない 2 つの cog を合成する |
| [`AP-019 FoundationDowngrade`](../anti-patterns/articulation.md#ap-019) | マルチホップ（`depth ≥ 2`） | 推移的な `composes_with` 連鎖がブリッジなしに非互換の基盤へ到達する |
| [`AP-023 FoundationForgery`](../anti-patterns/articulation.md#ap-023) | 宣言 ↔ 出典 | 宣言された `Shape.foundation` が引用されたフレームワーク公理と矛盾する（テスト／プローブで実行されるカーネル述語；`foundation_forgeries` はコンパイラ／CLI では未接続） |
| [`AP-026 FoundationContentMismatch`](../anti-patterns/articulation.md#ap-026) | 宣言 ↔ 本体 | 本体が、`Shape.foundation` に直接包摂されない外部基盤の構成要素を引用している |

さらに、[`AP-039 AnchoringOverextension`](../anti-patterns/articulation.md#ap-039) は、6 つの CHL ドメイン基盤の外側にある `[T]` `Theorem` cog に対し、`declarations.anchoring` の明示的な宣言を要求します。

## 9. 実例 — マルチ基盤プロジェクト {#9-worked-example-multi-foundation-project}

ZFC 基盤の本番 cog、HoTT 基盤の研究 cog、および明示的なコーパスブリッジを組み合わせるプロジェクトの例です。

```verum
// 本番 cog — ZFC 基盤
@arch_module(
    lifecycle:  Lifecycle.Definition,
    foundation: Foundation.ZfcTwoInacc,
)
module my_app.production.payment;

// 研究用 cog — HoTT 基盤
@arch_module(
    lifecycle:  Lifecycle.Conditional(["univalence axiom admitted"]),
    foundation: Foundation.Hott,
)
module my_app.research.eq_proofs;

// ブリッジ cog — 明示的なフレームワーク出典
@arch_module(
    lifecycle:  Lifecycle.Postulate("Voevodsky 2014 · simplicial set model"),
    foundation: Foundation.ZfcTwoInacc,
)
module my_app.bridges.hott_to_zfc;

@framework(bridge_corpus, "Voevodsky 2014 — simplicial set model (Hott → ZfcTwoInacc)")
public axiom interpret_hott_in_zfc() -> Bool;
```

`verum audit --arch-corpus` は各 cog の宣言済み基盤を列挙し（ブリッジのない基盤横断ピアを `AP-005` / `AP-019` でフラグ付けし）、一方で `verum audit --framework-axioms` および `verum audit --foundation-profiles` は不可欠な（load-bearing）`@framework(bridge_corpus, ...)` 出典を表面化させます。（`@arch_corpus(foundation_bridges: ...)` はカーネルテストにおいて `verum_kernel::arch_parse::parse_arch_corpus` によってパースされますが、CLI で `AP-005` を抑制する接続はまだ行われていません。）

## 10. 相互参照 {#10-cross-references}

- [Lifecycle プリミティブ](./lifecycle.md) — Foundation と併せて合成される CVE 7 シンボル分類体系。
- [Stratum プリミティブ](./stratum.md) — Foundation と組になる論理的許容性階層。
- [Shape](./shape.md) — 集約担い手。
- [アンチパターン AP-005 FoundationDrift](../anti-patterns/classical.md#ap-005)。
- [アンチパターン AP-019 FoundationDowngrade](../anti-patterns/articulation.md#ap-019)。
- [アンチパターン AP-023 FoundationForgery](../anti-patterns/articulation.md#ap-023)。
- [アンチパターン AP-026 FoundationContentMismatch](../anti-patterns/articulation.md#ap-026)。
- [検証 → フレームワーク公理](../../verification/framework-axioms.md) — `@framework(...)` 出典およびインベントリ機構。
- [検証 → 反映タワー](../../verification/reflection-tower.md) — Foundation が関与するメタ理論的階層。
