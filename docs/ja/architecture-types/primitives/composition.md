---
sidebar_position: 4
title: "Composition — cog 合成の代数"
description: "Composition プリミティブ：cog がどのように合成されるか、保存則、および composes_with の規律。"
slug: "/ja/docs/architecture-types/primitives/composition"
locale: "ja"
canonicalId: "architecture-types/primitives/composition"
canonicalSha256: "4b4a72fa535e8623"
---

# Composition — cog 合成の代数 {#composition-cog-composition-algebra}

ATS-V における **composition（合成）** とは、一方の cog が他方をマウント（インポート／使用）する 2 つの cog 間の関係を指します。Composition プリミティブは 8 つのプリミティブの中で最も単純であり、`Shape` 上の単一のフィールドとして表れます。

```verum
public composes_with: List<Text>,    // この cog が合成を許可する cog 名のリスト
```

この単純なフィールドの背後には、どの cog が他のどの cog と適法に合成できるか、合成を通じて何が流れるか、そして合成がどのような保存則を満たすかという**代数（algebra）**が存在します。

## 1. composes_with フィールド {#1-the-composeswith-field}

各 cog は、自身が*適法に合成し得る* cog の集合を宣言します。

```verum
@arch_module(
    composes_with: ["my_app.crypto", "my_app.config"],
)
module my_app.payment.checkout;
```

3 つの意味論的レジームがあります。

- **`composes_with: ["a", "b", "c"]`** — 明示的な許可リストです。この cog は `a`、`b`、`c` からのみ（再エクスポートを通じて推移的に）インポートできます。
- **`composes_with: []`** — 明示的な空リストです。この cog は他のどの cog とも合成*できません*。エンドユーザー向けバイナリや、意図的に分離された末端（leaf）cog に対して使用します。
- **フィールドの省略** — 許容的なデフォルトです。ケーパビリティおよび境界のチェックを満たす限り、インポートが許可されます。

ここには非対称性があります。明示的な `[]` は「他の cog との合成を拒否する」ことを意味し、明示的な許可リストは「リストにない cog との合成を拒否する」ことを意味します。この 2 つが組み合わさることで、精密な許容性フィルタが形成されます。

## 2. 合成グラフ {#2-the-composition-graph}

プロジェクト全体において、`composes_with` 宣言は有向グラフを誘導します。cog A の許可リストに B が含まれている場合（または A がフィールドを省略し、ケーパビリティ／境界チェックによってインポートが許容される場合）、cog A から cog B への辺が張られます。

このグラフはプロジェクトの*アーキテクチャ上の骨格（architectural skeleton）*です。次の 3 つの性質が重要となります。

1. **非巡回性（Acyclicity）。** グラフは DAG（有向非巡回グラフ）でなければなりません。循環があると [`AP-003 DependencyCycle`](../anti-patterns/classical.md#ap-003) が発火します。
2. **ケーパビリティ保存の下での閉性。** A が B と合成されるとき、A が明示的にカプセル化しない限り、A の実効ケーパビリティ集合は（推移的に）B の公開ケーパビリティを獲得します。[Capability プリミティブ](./capability.md#3-capability-conservation-across-composition)を参照してください。
3. **ライフサイクル順序の下での閉性。** A が B と合成され、A の Lifecycle がランク R を持つ場合、B の Lifecycle はランク ≥ R を持たなければなりません。[Lifecycle プリミティブ](./lifecycle.md#3-lifecycle-ordering-and-citation-discipline)を参照してください。

これら 3 つの閉性が*合成代数（composition algebra）*を構成します。

## 3. 4 つの標準合成操作 {#3-the-four-canonical-composition-moves}

[随伴解析器（adjunction analyzer）](../adjunctions.md)は、合成グラフ上の 4 つの操作を認識します。

| 操作 | グラフへの効果 |
|------|-----------------|
| **Inline** | ノードを削除し、入出力の辺を呼び出し元にマージします。 |
| **Extract** | 1 つのノードを 2 つに分割し、辺を再配分します。 |
| **Compose** | 隣接する 2 つのノードを 1 つに統合し、それぞれの Shape を結合します。 |
| **Decompose** | 1 つのノードを境界線に沿って分割し、別個の Shape を持つ 2 つのノードを生成します。 |

各操作には、[随伴（adjunctions）](../adjunctions.md)で文書化されている保存／利得マニフェスト（preservation/gain manifest）が定義されています。

## 4. cog を跨ぐケーパビリティの流れ {#4-cross-cog-capability-flow}

cog A が cog B と合成されるとき、アーキテクチャ型システムは次のデータフローを強制します。

```text
   B exposes:  [Cap1, Cap2, Cap3]
   B requires: [Cap_x]
                    │
                    │ A "composes_with B"
                    ▼
   A の実効ビュー:
     - B を通じて Cap1, Cap2, Cap3 を行使可能（推移的に A.exposes へ寄与）
     - 実行時に Cap_x を満たす必要あり（A が提供するか、推移的に require する）
```

A の実効 `requires` リストは `B.requires` の分だけ増えます。また、A がケーパビリティをカプセル化しない限り（すなわち、プライベートコード内に使用を閉じ込めて、A の公開サーフェスからケーパビリティが漏れ出ないようにしない限り）、A の実効 `exposes` リストは `B.exposes` の分だけ増えます。

[`AP-001 CapabilityEscalation`](../anti-patterns/classical.md#ap-001) と [`AP-022 CapabilityLaundering`](../anti-patterns/articulation.md#ap-022) は協働して、A の*宣言された*ケーパビリティがその実効ケーパビリティを正確に反映しているかを検査します。

## 5. 結合法則 {#5-the-associativity-law}

アーキテクチャ上の合成は**結合的（associative）**でなければなりません。

```text
   (A ∘ B) ∘ C   ≡   A ∘ (B ∘ C)
```

同じ cog 群を異なる括弧付けで合成しても、等価な Shape が生成されなければなりません。手書きの合成ではこれは自明に成り立ちますが、この法則が真に重要になるのは*マクロ生成された*合成の場合です。`@derive(...)` マクロが括弧付けに依存する合成的依存関係を注入する可能性があるためです。

結合法則は、`core.architecture.composition` で宣言されたカーネル解除公理 [`kernel_arch_composition_associative`](../operationalisation.md) によって強制されます。カーネルの architecture-composition モジュールにある proptest ハーネスは、有効な Shape の三つ組をサンプリングし、入力空間全体にわたって左畳み込み ≡ 右畳み込み（left-fold ≡ right-fold）が成り立つことをアサートします。違反は標準 40 パターンカタログ（AP-001..AP-040）内の独立した AP-NNN コードではなく、エンジンの健全性ピン（soundness-pin）の失敗として直接表面化します。

## 6. 単位元 {#6-the-identity-element}

合成代数には単位元が存在します。すなわち、空の `exposes`、空の `requires`、および `composes_with: ["*"]` を持つ Shape を宣言することで、あらゆるものと*空虚に（vacuously）*合成する cog です。このような cog はアーキテクチャ上の内容を一切追加せず、これと合成しても周囲の Shape は変化しません。

実務上、単位元が明示的に宣言されることはほとんどありません。これは主に*単体テスト*として、アーキテクチャ型検査器が単位元を正しく扱うことを確認するために有用です。[随伴解析器](../adjunctions.md)は保存マニフェストの一部として単位元則を検証します。

## 7. cog パッケージ合成とソースツリー合成 {#7-cog-package-composition-vs-source-tree-composition}

`composes_with` フィールドはファイルパスではなく *cog 名*ベースです。合成される cog が以下のどこに存在していても、同一の合成規則が適用されます。

- 同一ソースツリー内（ローカル cog）。
- ワークスペース依存関係（兄弟 cog）。
- レジストリから取得された cog パッケージ（リモート cog）。

アーキテクチャ型検査器は物理的な配置に関わらず cog 名グラフを走査します。これにより、リファクタリング（ファイル間、パッケージ間、リポジトリ間での cog の移動）に対して合成代数が不変になります。

## 8. 推移的合成の規律 {#8-the-transitive-composition-discipline}

ここで繊細な問いが生じます。*A が B と合成し、B が C と合成するとき、A は C と合成するのでしょうか？*

答えは B の Boundary 規律に依存します。B の公開サーフェスが C の内容を再エクスポートする場合、A は C と*推移的に*合成します。一方、B が C を*カプセル化*して自身の公開サーフェスのみを公開している場合、アーキテクチャ的な意味において A は C と合成せず、A と C の間に辺はありません。

Boundary プリミティブの `messages_in` / `messages_out` スロットはこの通過を明示化します。再エクスポートは B の `messages_out` に現れますが、カプセル化された依存関係は現れません。

## 9. composes_with と CVE Lifecycle {#9-composeswith-and-cve-lifecycle}

`composes_with` 宣言は、[CVE](../cve/overview.md) の意味における引用（citation）*そのもの*です。B と合成する cog は、自身の基盤として B の内容を*引用*しています。これには 3 つの帰結があります。

1. **Lifecycle の順序** — B の Lifecycle ランクは A のランク以上でなければなりません（違反すると `AP-009 LifecycleRegression`）。
2. **Foundation の互換性** — B の Foundation は A の Foundation と合成可能でなければなりません（違反すると `AP-005 FoundationDrift`）。
3. **Stratum の許容性** — B がより上位の stratum の内容に言及している場合、A はそれを受け入れるかブリッジを使用する必要があります。

したがって、合成代数は自由モノイド（free monoid）では*なく*、軸ごとの許容性ルールによって制約されています。

## 10. 実行エンジン — `core.architecture.composition` {#10-the-operational-engine-core-architecture-composition}

これまでの議論は*宣言的（declarative）*なサーフェス、すなわち `composes_with` フィールド、許容性ルール、保存則を扱ってきました。ATS-V はこれに加え、カーネル側の `verum_kernel::arch_composition` モジュールをミラーリングする独立した Verum 側 cog `core.architecture.composition` として*運用的（operational）*なサーフェスも提供しています。

運用的サーフェスは以下を公開します。

```verum
public type CompositionResult is
    | Composed(Shape)
    | Rejected(List<AntiPatternViolation>);

public fn composition_result_is_composed(r: CompositionResult) -> Bool
public fn composition_result_tag(r: CompositionResult) -> Text
public fn composition_result_violation_count(r: CompositionResult) -> Int

@kernel_discharge("kernel_arch_composition_engine")
public axiom kernel_arch_composition_engine() -> Bool
@kernel_discharge("kernel_arch_composition_associative")
public axiom kernel_arch_composition_associative() -> Bool
```

このエンジンは、ATS-V フェーズ 6.5 においてモジュール横断ウォーカー（[`core.architecture.phase`](../operationalisation.md#2-6-core-architecture-phase) 内の `verify_composition_chain`）によって呼び出されます。cog グラフ上で A が B をマウントするすべてのペア `(A, B)` に対して、エンジンは 5 つの合成規則（ケーパビリティフロー、基盤互換性、ティア互換性、階層許容性、非循環性）を評価し、統合された `Shape`、または標準 40 パターン（AP-001..AP-040）の RFC コードを伴う構造化された違反リストのいずれかを返します。

結合性ピン `kernel_arch_composition_associative` は、三つ組が対ごとに互換である場合に常に規則 `(A ⊗ B) ⊗ C ≡ A ⊗ (B ⊗ C)` を解除します。カーネル側の proptest ハーネスは有効な Shape の三つ組をサンプリングし、入力空間全体にわたって左畳み込み ≡ 右畳み込みをアサートします。

## 11. 相互参照 {#11-cross-references}

- [Capability プリミティブ](./capability.md) — 合成を通じて流れるもの。
- [Lifecycle プリミティブ](./lifecycle.md) — 合成が尊重しなければならないランク規律。
- [Foundation プリミティブ](./foundation.md) — 合成が尊重しなければならないメタ理論プロファイル。
- [Stratum プリミティブ](./stratum.md) — 合成が尊重しなければならない MSFS 階層。
- [Boundary プリミティブ](./boundary.md) — 合成の通過が起こるエッジトラフィックの規律。
- [Shape](./shape.md) — 集約キャリア。
- [随伴（Adjunctions）](../adjunctions.md) — 合成グラフ上の 4 つの標準操作。
- [運用サーフェス（Operationalisation surface）](../operationalisation.md) — 純粋データヘルパーと健全性ピンの完全なカタログ。
- [クロスサイドピンテスト](../cross-side-pin.md) — 整合規律。
- [アンチパターン AP-003 DependencyCycle](../anti-patterns/classical.md#ap-003)。
- [アンチパターン AP-008 ResourceStraddling](../anti-patterns/classical.md#ap-008)。
- [アンチパターン AP-009 LifecycleRegression](../anti-patterns/classical.md#ap-009)。
- [アンチパターン AP-018 MissingHandoff](../anti-patterns/articulation.md)。
