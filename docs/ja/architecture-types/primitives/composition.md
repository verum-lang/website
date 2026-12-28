---
sidebar_position: 4
title: "Composition — cog 合成代数"
description: "Composition プリミティブ：cog がどのように合成されるか、保存則、および composes_with の規律。"
slug: "/ja/docs/architecture-types/primitives/composition"
locale: "ja"
canonicalId: "architecture-types/primitives/composition"
canonicalSha256: "f08de1201b04dbe2"
---

# Composition — cog 合成代数 {#composition-cog-composition-algebra}

ATS-V における **composition（合成）** とは、一方の cog が他方と合成（マウント／引用）する 2 つの cog 間の型付き関係を指します。宣言的な `ModuleShape` の構文表面において、Composition は単一のリストフィールドとして現れます。

```verum
composes_with: List<Text>,    // この cog が合成するピア cog 名のリスト
```

このフィールドの背後には、`verum_kernel::arch_composition` に実装され `core.architecture.composition` にミラーリングされている型付き**合成代数（composition algebra）** `A ⊗ B` が存在します。すなわち、どの cog 同士が適法に合成できるか、境界を跨いでケイパビリティとメタデータがどのように結合されるか、そして結果として得られるグラフがどの不変条件を満たさなければならないかを定めます。

## 1. composes_with フィールド {#1-the-composeswith-field}

すべての cog は `@arch_module(composes_with: [...])` を通じて自身が合成するピア cog を宣言します。

```verum
@arch_module(
    composes_with: ["my_app.crypto", "my_app.config"],
)
module my_app.payment.checkout;
```

`composes_with` を規律する 2 つのレジームがあります。

- **`composes_with: ["a", "b", "c"]`** — 明示的なピアリストです。ATS-V フェーズおよび cog 横断検査器はセッション形状レジストリ内で `"a"`、`"b"`、`"c"` を解決し、直接および推移的な基盤互換性（`AP-005` / `AP-019`）、ライフサイクル順序（`AP-009` / `AP-024`）、ティア互換性（`AP-004`）、および撤回済み引用（`AP-033`）を検査します。非巡回性（`AP-003` / `CorpusInvariant.NoCircularDependencies`）は `verum_kernel::arch_anti_pattern` および `verum_kernel::arch_corpus` に存在します（`composes_with` から `phase_ats_v` へはまだ接続されていません）。
- **`composes_with: []`（または省略）** — 外向きの合成ピアは宣言されていません（`shape_default_for_unannotated()` は `composes_with` を `[]` で初期化します）。コーパス監査レベルでは、`verum audit --arch-corpus` は（`composes_with` 宣言からではなく、また `verify_corpus` を呼び出すことなく）`.vr` ファイル全体の解決済み `mount` 辺から `AP-003` 用の `composes_graph` を構築します。

## 2. 合成グラフ {#2-the-composition-graph}

プロジェクト全体において、`composes_with` 宣言がピア検査を駆動する一方、`verum audit --arch-corpus` は `.vr` ファイル全体の解決済み `mount` 辺から `AP-003` 循環グラフを構築します。これらが相まって有向依存グラフをモデル化します。cog `A` から cog `B` への辺は、`A` が `B` に依存する、または `B` と合成することを記録します。

このグラフはプロジェクトの*アーキテクチャ上の骨格（architectural skeleton）*です。次の 3 つの性質が重要です。

1. **非巡回性（Acyclicity）。** グラフは DAG でなければなりません。循環に関与する cog は [`AP-003 DependencyCycle`](../anti-patterns/classical.md#ap-003) を発火させ、コーパスレベルの検査 [`CorpusInvariant.NoCircularDependencies`](./corpus.md#2-1-nocirculardependencies) がグラフ全体にわたるマルチホップ循環を捕捉します。
2. **ケイパビリティ受け渡し規律（Capability handoff discipline）。** 対ごとの合成 `A ⊗ B` において、`B.requires` 内のすべてのケイパビリティは `A.exposes` によって満たされなければなりません（`B.requires ⊆ A.exposes`）。不足しているケイパビリティがあれば [`AP-018 MissingHandoff`](../anti-patterns/articulation.md#ap-018) が発火します。[Capability プリミティブ](./capability.md#3-capability-conservation-across-composition)を参照してください。
3. **ライフサイクル順序の下での閉性。** `A` が `B` を引用し、`A` の `Lifecycle` がランク `R` を持つ場合、`B` の `Lifecycle` はランク `≥ R` を持たなければなりません（直接：`AP-009`、推移的：`AP-024`）。[Lifecycle プリミティブ](./lifecycle.md#3-lifecycle-ordering-and-citation-discipline)を参照してください。

これらの検査が*合成代数*の構造的規律を形成します。

## 3. 4 つの正準合成操作 {#3-the-four-canonical-composition-moves}

[随伴解析器（adjunction analyzer）](../adjunctions.md)（`core.architecture.adjunction`、`verum_kernel::arch_adjunction` をミラーリング）は、アーキテクチャ上のリファクタリングを 4 つの正準随伴対 `F ⊣ G`（および `CustomAdjunction(Text)`）に分類します。

| 随伴対（`CanonicalAdjunction`） | 順方向（`F`）/ 逆方向（`G`） | 形状差分認識器 |
|--------------------------------------|--------------------------------|------------------------|
| **`InlineExtract`** | `Inline ⊣ Extract` | 合成次数の減少 / 増加 |
| **`SpecialiseGeneralise`** | `Specialise ⊣ Generalise` | 特殊化 / 一般化の間、基盤と階層が安定に保たれる |
| **`DecomposeCompose`** | `Decompose ⊣ Compose` | 継ぎ目に沿って cog を分割・統合する際に `composes_with` が増加 / 減少する |
| **`StrengthenWeaken`** | `Strengthen ⊣ Weaken` | `preserves` の増加 / 減少 |

各操作は、`analyze_refactoring` によって検証され[随伴（adjunctions）](../adjunctions.md)に文書化された保存／利得カバレッジマニフェストを持ちます。

## 4. cog を跨ぐケイパビリティの流れ {#4-cross-cog-capability-flow}

`verum_kernel::arch_composition` 内で `compose(A, B)`（`A ⊗ B`）が 2 つの形状を評価するとき、ケイパビリティの受け渡しを強制し、合成後の `ModuleShape` フィールドを決定論的に計算します。

```text
   A exposes:  [Cap1, Cap2]         A requires: [Cap0]
   B exposes:  [Cap3]               B requires: [Cap1]
                        │
                        │ A ⊗ B  (requires B.requires ⊆ A.exposes)
                        ▼
   Composed (A ⊗ B):
     exposes  = (A.exposes ∪ B.exposes) \ (B.requires ∩ A.exposes) = [Cap2, Cap3]
     requires = A.requires ∪ (B.requires \ A.exposes)              = [Cap0]
```

具体的には、`compose(A, B)` は以下のマージ規則を適用します。

- **`exposes`**：`A.exposes` と `B.exposes` の和集合から、`B.requires` によって消費された `A.exposes` のケイパビリティを差し引いたもの（消費されたものは内部ハンドオフとなり、外部には公開されなくなります）。
- **`requires`**：`A.requires` と、`A.exposes` によって満たされなかった `B.requires` の和集合（規則 1 が成功するとき、`B.requires` はすべて `A.exposes` によって満たされるため、`requires` は `A.requires` と等しくなります）。
- **`preserves`**、**`consumes`**、**`composes_with`**：両側の集合的な和集合（統合された `preserves` エントリは宣言のまま残り、それ自体で振る舞い上の保存を証明するものではありません）。
- **`foundation`**：`directly_subsumed_by`（`Mltt ⊑ Cic`、`Hott ⊑ Cubical`）の下でより具体的な基盤。
- **`at_tier`**：ティアの共通部分（`compose_tiers`）。具象ティアは `MultiTier` 集合を狭め、2 つの `MultiTier` 集合は共通部分を取ります。
- **`stratum`**：`LFnd < LCls < LClsTop` 上の下限（meet）（`LAbs` は拒否されます）。
- **`lifecycle`**：低い方のランクのライフサイクル（`min(A.rank, B.rank)` — 合成の成熟度は最も弱い構成要素に制約されます）。
- **`cve_closure`**：各軸にわたる下限（各軸は両側が閉じている場合にのみ閉じます。`verifiable_strategy` は低い方のランクの戦略を取ります）。
- **`strict`**：論理積（`A.strict && B.strict`）。
- **`capability_fields`**：合成は新しい宣言を記述するのではなく値を導出するため、`CapabilityFieldPresence { requires: false, exposes: false }` となります。

`B.requires` にあるケイパビリティが `A.exposes` に欠落している場合、`A ⊗ B` は [`AP-018 MissingHandoff`](../anti-patterns/articulation.md#ap-018) で拒否されます。cog 本体レベルおよびマルチホップレベルでは、[`AP-001 CapabilityEscalation`](../anti-patterns/classical.md#ap-001) および [`AP-022 CapabilityLaundering`](../anti-patterns/articulation.md#ap-022) が未宣言の本体使用とマルチホップの権限昇格を防ぎます。

## 5. 結合法則 {#5-the-associativity-law}

アーキテクチャ上の合成は、対ごとに互換性のある三つ組に対して**結合的（associative）**であることが意図されています。

```text
   (A ⊗ B) ⊗ C   ≡   A ⊗ (B ⊗ C)
```

互換性のある三つ組に対して異なる括弧付けを行っても、結果の形状フィールド（`foundation`、`stratum`、`tier`、`strict`、`lifecycle`）は一致しなければなりません。これは特に、マクロやマルチ cog ビルドパイプラインが機械的に合成を組み立てる場面で重要になります。

Verum 側では `core.architecture.composition` がカーネル証明履行ブリッジ `kernel_arch_composition_associative` を宣言し、カーネル側では `verum_kernel::arch_composition` に対する単体テストおよびプロパティテストがメタデータ代数を直接検証します（プロパティテストは合成された実装の振る舞い上の詳細化を証明するのではなく、代数のメタデータ挙動を検証します）。この失敗は正準 46 パターンカタログ（`AP-001`..`AP-046`）内の独立した `AP-NNN` コードではなく、カーネル合成テストスイートの直接の失敗となります。

## 6. 単位元 {#6-the-identity-element}

自明な単位形状は `shape_default_for_unannotated()`（`verum_kernel::arch::Shape::default_for_unannotated()`）です。

- `exposes: []`、`requires: []`、`preserves: []`、`consumes: []`、`composes_with: []`
- `at_tier: Tier.MultiTier([Tier.Interp, Tier.Aot])`
- `foundation: Foundation.ZfcTwoInacc`
- `stratum: MsfsStratum.LFnd`
- `strict: false`、`declarations: Maybe.None`

2 つのデフォルト形状の合成は自明に成功し（`compose(u, u)` は `CompositionResult.Composed(...)` を返します）、注釈のない cog を互換性のある任意の ZFC/LFnd 形状と合成しても、新しいケイパビリティ要求や公開は追加されません。

## 7. cog パッケージ合成とソースツリー合成 {#7-cog-package-composition-vs-source-tree-composition}

`composes_with` フィールドはファイルパスではなく *cog 名*ベースです。合成される cog が以下のどこに存在していても、同一の合成規則が適用されます。

- 同一ソースツリー内（ローカル cog）。
- ワークスペース依存関係（兄弟 cog）。
- レジストリから取得された cog パッケージ（リモート cog）。

アーキテクチャ検査器は物理的なファイル配置に関わらず cog 名グラフを走査するため、合成宣言はファイルやリポジトリの移動に対して不変に保たれます。

## 8. 推移的合成の規律 {#8-the-transitive-composition-discipline}

ここで繊細な問いが生じます。*`A` が `B` と合成し、`B` が `C` と合成するとき、`C` は `A` にどう影響するのでしょうか？*

2 つの異なる仕組みが適用されます。

- **ケイパビリティサーフェス**：`A ⊗ B` において、`B.requires` によって消費された `A.exposes` のケイパビリティは内部ハンドオフとなり、合成後の `exposes` リストから取り除かれます。`B` が再公開しないケイパビリティは `B` の `Boundary`（`messages_in` / `messages_out`）の背後にカプセル化されたまま残ります。
- **推移的ピア規律**：推移的ピアウォーカー（`verum_kernel::arch_transitive::for_each_transitive_peer`、深さ上限 `32`）は引き続き `composes_with` 辺に沿って `A → B → C` を走査し、マルチホップのライフサイクル退行（[`AP-024 TransitiveLifecycleRegression`](../anti-patterns/articulation.md#ap-024)）およびマルチホップの基盤ダウングレード（[`AP-019 FoundationDowngrade`](../anti-patterns/articulation.md#ap-019)）を捕捉します。

カプセル化は内部ケイパビリティを上流の呼び出し元から隠蔽しますが、より弱い基盤や未証明のライフサイクルを推移的監査ウォーカーから隠すことは決してありません。

## 9. composes_with と CVE Lifecycle {#9-composeswith-and-cve-lifecycle}

`composes_with` にピアを宣言することは、[CVE](../cve/overview.md) の意味における引用（citation）として機能します。これにより、直接および推移的な 3 つの帰結が生じます。

1. **ライフサイクル順序** — すべての直接ピア `B` の `Lifecycle` ランクは `A` のランク以上でなければならず（違反すると `AP-009 LifecycleRegression`）、深さ `≥ 2` で推移的に到達可能なすべてのピアも同様に `rank ≥ A.rank` を満たさなければなりません（違反すると `AP-024 TransitiveLifecycleRegression`）。任意のアクティブなライフサイクルから `[✗]` `Retracted` cog を引用すると `AP-033 RetractedCitationUse` が発火します。
2. **基盤互換性** — `B` の `Foundation` は `A` の基盤と等しいか直接包摂関係になければなりません（違反すると直接では `AP-005 FoundationDrift`、推移的では `AP-019 FoundationDowngrade`）。
3. **階層許容性** — いずれの側も `MsfsStratum.LAbs` を宣言してはなりません（`AP-011 AbsoluteBoundaryAttempt`）。

したがって、合成代数は自由モノイド（free monoid）では*なく*、軸ごとの許容性ルールによって制約されています。

## 10. 実行エンジン — `core.architecture.composition` {#10-the-operational-engine-core-architecture-composition}

これまでの議論は*宣言的（declarative）*なサーフェス、すなわち `composes_with` フィールド、許容性ルール、保存則を扱ってきました。ATS-V はこれに加え、カーネル側の `verum_kernel::arch_composition` モジュールをミラーリングする Verum 側の cog `core.architecture.composition` として*運用的（operational）*なサーフェスも公開しています。

運用的サーフェスは以下を公開します。

```verum
public type CompositionResult is
    | Composed(ModuleShape)
    | Rejected(List<AntiPatternViolation>);

public fn composition_result_is_composed(r: CompositionResult) -> Bool;
public fn composition_result_tag(r: CompositionResult) -> Text;
public fn composition_result_violation_count(r: CompositionResult) -> Int;

@kernel_discharge("kernel_arch_composition_engine")
public axiom kernel_arch_composition_engine() -> Bool;

@kernel_discharge("kernel_arch_composition_associative")
public axiom kernel_arch_composition_associative() -> Bool;
```

カーネルエンジン `verum_kernel::arch_composition::compose` は、`verum_kernel::arch_phase`（[`core.architecture.phase`](../operationalisation.md#2-6-core-architecture-phase) にミラーリング）内の `verify_composition_chain` によってマルチモジュール連鎖にわたり呼び出されます。連鎖内の各ステップ `(A, B)` に対して、`compose(A, B)` は 4 つの対ごとのメタデータ規則を評価します。

1. ケイパビリティフロー（`B.requires ⊆ A.exposes`、違反すると `AP-018 MissingHandoff`）。
2. 基盤互換性（`directly_subsumed_by`、違反すると `AP-005 FoundationDrift`）。
3. ティア互換性（`tier_compatible_with`、違反すると `AP-004 TierMixing`）。
4. 階層許容性（いずれの側も `LAbs` でないこと、違反すると `AP-011 AbsoluteBoundaryAttempt`）。

非巡回性（`AP-003 DependencyCycle` および `CorpusInvariant.NoCircularDependencies`）は、完全な `composes_with` グラフが利用可能なグラフおよびコーパスレベルで強制されます。成功時、`compose` は `CompositionResult.Composed(merged_shape)` を返し、失敗時には正準 46 パターンカタログ（`AP-001`..`AP-046`）からの安定したコードを伴う `CompositionResult.Rejected(violations)` を返します。

`compose` は与えられたアーキテクチャメタデータを検査するものであり、実装本体の検査、振る舞い上の詳細化の証明、あるいは実行時所有権の対応関係の確立を行うものではありません。

## 11. 相互参照 {#11-cross-references}

- [Capability プリミティブ](./capability.md) — 合成を通じて流れるもの。
- [Lifecycle プリミティブ](./lifecycle.md) — 合成が尊重しなければならないランク規律。
- [Foundation プリミティブ](./foundation.md) — 合成が尊重しなければならないメタ理論プロファイル。
- [Stratum プリミティブ](./stratum.md) — 合成が尊重しなければならない論理的許容性階層。
- [Boundary プリミティブ](./boundary.md) — 合成の通過が起こるエッジトラフィックの規律。
- [Shape](./shape.md) — 集約担い手。
- [Corpus](./corpus.md) — cog 横断不変条件と推移的ピアウォーカー。
- [随伴（Adjunctions）](../adjunctions.md) — リファクタリンググラフ上の 4 つの正準随伴対。
- [運用サーフェス（Operationalisation surface）](../operationalisation.md) — 純粋データヘルパーと健全性ピンの完全なカタログ。
- [クロスサイドピンテスト](../cross-side-pin.md) — 整合規律。
- [アンチパターン AP-003 DependencyCycle](../anti-patterns/classical.md#ap-003)。
- [アンチパターン AP-008 ResourceStraddling](../anti-patterns/classical.md#ap-008)。
- [アンチパターン AP-009 LifecycleRegression](../anti-patterns/classical.md#ap-009)。
- [アンチパターン AP-018 MissingHandoff](../anti-patterns/articulation.md#ap-018)。
