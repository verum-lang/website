---
sidebar_position: 15
title: "自己適用 — ATS-V による ATS-V 自身のアノテーション"
description: "ATS-V は自分自身を型付けします。アーキテクチャ型システムのすべてのプリミティブは、まさに同じアーキテクチャ型チェッカーによって自身の ModuleShape が検査される Verum cog 内で宣言されています。"
slug: "/ja/docs/architecture-types/self-application"
locale: "ja"
canonicalId: "architecture-types/self-application"
canonicalSha256: "a4b641d7a7935b9e"
---

# 自己適用 — ATS-V による ATS-V 自身のアノテーション {#self-application-ats-v-annotated-by-ats-v}

他者を分類するシステムにおける健全性の主張は、*そのシステム自身が自らの分類に耐え抜いたとき*により強固なものとなります。自身のプリミティブにアノテーションを付けられないアーキテクチャ型システムは、自身が統治すると主張する成果物よりも弱いことになります。

ATS-V は**自己適用可能**です。アーキテクチャ型システムのすべてのプリミティブ — `Capability`、`Boundary`、`Composition`、`Lifecycle`、`Foundation`、`Tier`、`MsfsStratum`、および `CveClosure` が `ModuleShape`（カーネルの `verum_kernel::arch::Shape` のミラー）に集約されたもの — は、まさに同じアーキテクチャ型チェッカーによって自身の `@arch_module(...)` Shape が検査される Verum モジュール内で宣言されています。

このページではその自己適用について文書化します。すなわち、どの cog が ATS-V の型を宣言しているか、その Shape が何を主張しているか、循環なしに再帰がどのように基礎づけられているか、そして `verum audit --arch-corpus` が何を記録するかを説明します。

## 1. ATS-V を宣言する cog {#1-the-cog-that-declares-ats-v}

ATS-V のプリミティブは `core.architecture.types` に置かれています。`core/architecture/types.vr` における実際の `@arch_module(...)` 宣言とマウントは次のとおりです：

```verum
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum: MsfsStratum.LFnd,
    lifecycle: Lifecycle.Definition
)
module core.architecture.types;

mount core.prelude.{Maybe, List, Text};
mount core.io.{File};

public type Capability is
    | Read(ResourceTag)
    | Write(ResourceTag)
    | Exec(ExecTarget)
    | Escalate(PrivilegeRealm)
    | Spawn(TaskLifetime)
    | TimeBound(ExpirationPolicy)
    | Persist(PersistenceMedium)
    | Network(NetProtocol, NetDirection)
    | CustomCapability(Text);

public type Boundary is {
    messages_in: List<MessageType>,
    messages_out: List<MessageType>,
    capability_handoff: List<Capability>,
    invariants: List<BoundaryInvariant>,
    wire_encoding: WireEncoding,
    physical_layer: BoundaryPhysicalLayer,
};

public type Lifecycle is
    | Hypothesis(ConfidenceLevel)
    | Plan(Text)
    | Postulate(Text)
    | Definition
    | Conditional(List<Text>)
    | Theorem(Text)
    | Interpretation(Text)
    | Retracted(Text, Maybe<Text>)
    | Obsolete(Text, Maybe<Text>);
```

`core.architecture.types` は、`core/architecture/` 配下の兄弟モジュール（`mod`、`types`、`capability_ontology`、`mtac`、`counterfactual`、`adjunction`、`yoneda`、`composition`、`corpus`、`phase`、`parse`）と同様に、自身を `Lifecycle.Definition`、`Foundation.ZfcTwoInacc`、`MsfsStratum.LFnd` として宣言しています（`anti_patterns` は `@arch_module(lifecycle = Lifecycle.Definition)` を記述し、デフォルトの `Foundation.ZfcTwoInacc` と `MsfsStratum.LFnd` を `Shape::default_for_unannotated()` から継承しています）。その自己証明の規律は標準ライブラリ全体におよびます。`core/` 配下のモジュールを含む `.vr` ファイルの **100%** が `@arch_module(...)` 宣言を備えており、これは `crates/verum_kernel/tests/k_arch_v_alignment.rs` の `pin_universal_arch_module_coverage_in_core` によって構造的に強制されています。コンパイラは、他のアノテーション付き cog を検査するのとまったく同じように、これらの主張を各モジュールに照らして検査します。

## 2. 規律 — 特権的な抜け道なし {#2-the-discipline-no-privileged-escape}

**特権的な抜け道は存在しません。** アプリケーションコードを検証するアーキテクチャ型チェッカーが、`core.architecture.types` およびその兄弟モジュールである `core.architecture.*` も検証します。標準ライブラリの ATS-V モジュールにおける Shape 違反はすべて、ユーザーコードと同じ診断パイプラインを通じて表出します。

具体的な帰結は 3 つあります：

1. **Definition レベルのライフサイクルの誠実性。** `core.architecture.types` は外部の証明本体に対する独立した定理を主張するのではなく、型と純粋データヘルパ関数を定義しているため、`Lifecycle.Definition`（`[D]`）を宣言しています — これは定義が構成的かつ実行可能で検証が自明であるとする CVE 分類と一致します。
2. **マウント先に対する基礎の一貫性。** その `Foundation.ZfcTwoInacc` 宣言は、マウント先のピア（`core.io`、こちらも `ZfcTwoInacc` に属する）に照らして検査されます。
3. **cog 横断グラフの規律。** `core.architecture` 内の下流モジュール — `anti_patterns`、`composition`、`corpus`、`phase`、`mtac`、`counterfactual`、`adjunction`、`yoneda` を含む — は、循環（`AP-003`）やライフサイクル後退（`AP-009`）を起こすことなく `core.architecture.types` をクリーンにマウントしています。

## 3. なぜ自己適用は単なる美学以上なのか {#3-why-self-application-is-more-than-aesthetics}

ATS-V 自身がそれを必要としているのに自身のサーフェスで表現できないプリミティブがあれば、語彙が不完全であることを示す兆候となります。自己適用は、標準プリミティブが ATS-V 自身のモジュールを記述するのに十分であることをテストします。

3 つの具体的な検査を挙げます：

### 3.1 テスト：ATS-V は自身の基礎的性格を表現できるか？ {#3-1-test-can-ats-v-express-its-own-foundational-character}

`core.architecture.types` は `Foundation.ZfcTwoInacc` と `MsfsStratum.LFnd` を宣言しています。ATS-V 自身のモジュールを型付けするために、特別な基礎バリアントや階層バリアントは必要ありません。

### 3.2 テスト：ATS-V は自身のケイパビリティ規律を表現できるか？ {#3-2-test-can-ats-v-express-its-own-capability-discipline}

`core.architecture.types` は、アンビエントなケイパビリティを公開することも要求することもなく、純粋なデータ型と全域ヘルパ関数（`tier_tag`、`tier_compatible_with`、`lifecycle_rank`、`stratum_is_admissible`、`foundation_directly_subsumed_by`、および健全性ピン）を定義しています。`exposes` と `requires` を省略すること（`CapabilityFieldPresence` に未記述フラグを伴う空リストがデフォルトになる）で、これを直接表現できます。

### 3.3 テスト：ATS-V は自身の合成ルールを表現できるか？ {#3-3-test-can-ats-v-express-its-own-composition-rules}

`core.architecture.types` は `core.io` をマウントし、他の `core.architecture.*` サブモジュールによってマウントされます。標準の非巡回合成グラフ、基礎互換性、およびライフサイクル順序ルールは、例外なしでこれらの関係を型付けします。

## 4. 循環なしに再帰を基礎づける {#4-the-recursion-grounded-by-lifecycle-theorem}

チェッカーの健全性が、検査対象である Verum 定義そのものの実行に依存しているとしたら、自己適用は循環的になってしまいます。この再帰は 2 つの構造的境界によって基礎づけられています：

1. **`Lifecycle.Definition` により循環的な証明主張を回避する。** `core.architecture.types` は根拠づけのない自己参照的な `[T]` Theorem ではなく、`[D]` Definition を宣言しています。その純粋データ健全性ピン（`lifecycle_rank_strict_order_holds`、`stratum_l_abs_unique_inadmissible`、`foundation_canonical_inclusions_hold`、`tier_check_runs_nothing`）は、これらの定義上の決定可能な全域関数です。
2. **信頼チェッカー基盤が独立している。** ATS-V のサーフェス型は Verum（`core/architecture/*.vr`）に置かれていますが、アーキテクチャパーサ、合成代数、およびアンチパターンチェッカーは `crates/verum_kernel/src/arch*.rs` において Rust で実装されています。Rust カーネルは独立して監査可能であり、Verum モジュールはその型をミラーリングしています。

したがって、この再帰は循環的な*ブートストラップ*（カーネルが自分自身の検証を Verum ミラーに依存すること）ではなく、*自己記述*（ATS-V のサーフェスモジュールがコンパイラによって検査される有効な ATS-V アノテーションを担っていること）の再帰です。

## 5. CVE 7 層の視点 {#5-the-cve-seven-layer-perspective}

自己適用は CVE-L6 の問いです：*フレームワークは自分自身に適用されたときに C-V-E 規律を満たすか？* L6 レジスタ禁止ルールについては [CVE — 表現衛生](./cve/articulation-hygiene.md)を参照してください。

`[D]` Definition にある `core.architecture.types` については次のとおりです：

- **C（Constructive / 構成的）：** プリミティブと純粋データヘルパは、Verum の型および関数として直接実現されている。
- **V（Verifiable / 検証可能）：** モジュールはコンパイル時に ATS-V によって検査され、整合性テストによって Rust カーネルに固定されている。
- **E（Executable / 実行可能）：** 型と純粋データヘルパ関数は、標準の Verum 標準ライブラリコードとしてコンパイル・実行される。

## 6. 監査クロニクルの記録 {#6-the-audit-chronicle-s-record}

`verum audit --arch-corpus` はプロジェクト全体と `core/` にわたるすべてのアノテーション付き `.vr` ファイルを走査し、グローバルな cog 横断マウントグラフを構築して、cog ごとに `check_all_anti_patterns` を実行し、`target/audit-reports/arch-corpus.json` を書き出します。`cogs` 内の各 cog エントリは、`audit_arch_corpus_with_format` によって出力される次のスキーマを持ちます：

```json
{
  "cog": "core.architecture.types",
  "foundation": "zfc_two_inacc",
  "stratum": "l_fnd",
  "lifecycle_tag": "definition",
  "mount_count": 2,
  "annotated_mount_count": 1,
  "violation_count": 0,
  "violations": []
}
```

外側のレポートには `schema_version`、`kernel_version`、`discipline`（`"ats_v_arch_corpus"`）、`load_bearing`（`total_violation_count == 0` のときに限り `true`）、`annotated_cog_count`、`total_violation_count`、`violations_by_code`、および `cogs` が記録されます。コーパスレポートは、`core.architecture.types` を他のすべてのアノテーション付き cog とまったく同じスキーマおよび違反検査で扱います — 特別な免除フラグは存在しません。

## 7. カーネル側のミラー {#7-the-kernel-side-mirror}

Verum 側の `core.architecture.*` モジュールは、`crates/verum_kernel/src/arch*.rs` 配下の Rust モジュール（`arch`、`arch_parse`、`arch_anti_pattern`、`arch_composition`、`arch_corpus`、`arch_phase`、`arch_mtac`、`arch_counterfactual`、`arch_adjunction`、`arch_yoneda`）をミラーリングしています。`crates/verum_kernel/tests/k_arch_v_alignment.rs` にあるクロスサイド整合性テストスイートは、両側でバリアント一覧、ヘルパ関数、ケイパビリティオントロジエントリ、およびカーネル検証公理名を検証します。

カーネル側がアーキテクチャ検査を実行する*信頼基盤*であり、Verum 側が Verum ライブラリや監査ツールから利用可能な*自己適用サーフェス*です。両者の間のズレはすべて `k_arch_v_alignment` の失敗として表出します。

## 8. 最終的な閉包 {#8-the-final-closure}

自己適用はフレームワークの規律を閉じます。すなわち、すべてのアノテーション付き cog が自身の `ModuleShape` を宣言し、カーネルがその Shape をアンチパターンカタログに照らして検査し、違反は RFC コード付きの診断（`ATS-V-AP-NNN`）として表出します。ATS-V は自身の標準ライブラリモジュールを免除するのではなく、この検査の対象に含めています。

## 9. 相互参照 {#9-cross-references}

- [型としてのアーキテクチャ概要](./index.md) — ユーザーコードに適用されるフレームワーク。
- [8つのアーキテクチャプリミティブ](./primitives/overview.md) — 自己適用が行使する標準セット。
- [CVE — 表現衛生](./cve/articulation-hygiene.md) — 自己適用が満たす L6 レジスタ禁止規律。
- [監査プロトコル](./audit-protocol.md) — 監査ワークフローとコーパスレポート。
