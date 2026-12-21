---
sidebar_position: 4
title: architecture
description: ATS-V アーキテクチャ型システムライブラリ — 正準型、46 パターンのアンチパターンカタログ、MTAC、反実仮想、随伴、米田、合成、コーパス、フェーズオーケストレーション。
status: regression-only
locale: "ja"
canonicalId: "stdlib/architecture"
canonicalSha256: "c950692efd120ef3"
slug: "/ja/docs/stdlib/architecture"
---

# `core.architecture` — ATS-V アーキテクチャ型システム {#core-architecture-ats-v-architectural-type-system}

`core.architecture` は **Architectural Type System（ATS-V）** の Verum ネイティブ側ライブラリです。`crates/verum_kernel/tests/k_arch_v_alignment.rs` の両側ピンテストを通じて `crates/verum_kernel/src/arch*.rs` のカーネル側プリミティブを鏡映しており、わずかな乖離でも CI が失敗します。

## 発明より再利用の規律 {#reuse-over-invention-discipline}

ATS-V 拡張は意図的に独立した別個の型システムにせず、既存の言語サーフェスを再利用します。

1. **1 つの型付き属性** — `@arch_module(...)` — `grammar/verum.ebnf` の汎用 `identifier(args)` 形式を用い、コンパイラ内部ディスパッチで認識します。
2. **本ライブラリ** — カーネル側プリミティブを鏡映する Verum ネイティブの `type X is variant_list` およびレコード宣言。
3. **モジュール単位のカーネル放電ブリッジ** — `core.verify.separation_soundness` や `core.verify.codegen_soundness` と同じく、アーキテクチャサブシステムごとに `@kernel_discharge(<intrinsic>)` 公理として宣言します。

新しいキーワードも新しい文法生成規則も導入せず、すべて既存の属性・公理・両側ピン機構を再利用します。

## モジュール宣言とカバレッジ {#module-declarations-and-coverage}

`core/` 配下のすべてのモジュールにはパース可能な `@arch_module(...)` 宣言が必要です。`crates/verum_kernel/tests/k_arch_v_alignment.rs` の `pin_universal_arch_module_coverage_in_core` ゲートがモジュール属性を検査し、アーキテクチャ属性パーサで引数を検証します。属性名を含むコメントは宣言になりません。このゲートは欠落や不正形式を報告するものであり、モジュールの機能的正しさやアーキテクチャ解析の完全性を保証するものではありません。

`Lifecycle.Definition` は証明済み定理ではなく定義であることを示します。カバレッジを満たすためだけに定理ラベルや保存不変条件、証明証人を追加しないでください。モジュールが実際に提供する制約と根拠だけを記述します。特に `requires` や `exposes` の省略は作者による制約を課さない一方、明示的な空リストはそのサーフェスを空に制約します。推論値や既定値は作者の意図の証拠にはなりません。

型付き語彙は `core.architecture.types` と共有されます。宣言はコンパイラの解決済み操作、利用可能な解析入力、および独立に検証された証拠と併せて解釈する必要があります。宣言・推論依存・証明義務の役割分担については[推論および固定アーキテクチャ](../architecture-types/ats-v2-direction.md)を参照してください。

## モジュール一覧 {#module-roster}

| ファイル | 提供内容 |
|---|---|
| `types.vr` | 正準プリミティブ — `Capability`、`Boundary`、`Lifecycle`、`Foundation`、`Tier`、`MsfsStratum`、`VerifyStrategy`、`CveClosure`、`ModuleShape`、`CapabilitySchema`、および CVE アーキテクチャ仕様型（`ExecutabilitySense`、`CognitiveSubstrate`、`FormalAnchoring`、`Purpose`、`SelfReferenceWitness`） |
| `anti_patterns.vr` | 46 パターンカタログ — `AntiPatternCode`、`AntiPatternViolation`、`Severity`、`DiagnosticContext`、純粋ヘルパー、20 本のカーネル放電ブリッジ |
| `mtac.vr` | 様相時相アーキテクチャ計算（MTAC）— `TimePoint`、`Decision`、`Observer`、`ArchProposition`、`ModalAssertion`、`ArchEvolution`、`CounterfactualPair`、`AdjunctionWitness`、および正準 5 観測者名簿 |
| `adjunction.vr` | リファクタリング用随伴解析器 — `CanonicalAdjunction`、`RefactoringDirection`、`Refactoring`、`AdjunctionVerdict`、`AdjunctionAnalysis`、`RefactoringChain`、`ChainAnalysis` |
| `counterfactual.vr` | 非破壊的反実仮想推論 — `ArchMetric`、`MetricValue`、`InvariantStatus`、`MetricComparison`、`InvariantEvaluation`、`CounterfactualReport` |
| `yoneda.vr` | 米田同値チェッカ — `ShapeObservation`、`AgreementStatus`、`ObserverAgreement`、`YonedaVerdict` |
| `phase.vr` | ATS-V コンパイルフェーズ・オーケストレータ表面 — `ModuleArchResult`、`ArchPhaseReport`、`CompositionStep`、`CompositionVerificationReport` |
| `corpus.vr` | コグ横断不変条件 — `CorpusInvariant`、`CorpusViolation`、`CorpusReport`、4 つの基本検査 |
| `composition.vr` | 型付き合成 `A ⊗ B` — `CompositionResult` と結合律ピン |
| `parse.vr` | `@arch_module(...)` パーサエラー型 — `ArchParseError`（5 バリアント）および 13 フィールド正準名簿ピン（`arch_module_canonical_fields`） |
| `capability_ontology.vr` | 登録済みカスタムケイパビリティ名（`CapabilityRegistration`、`ATS_V_CANONICAL_CAPABILITIES`） |
| `mod.vr` | モジュールルートと再エクスポート |

## 正準プリミティブ (`types.vr`) {#canonical-primitives-types-vr}

以下の各バリアントは `core/architecture/types.vr` で宣言されています。ケイパビリティはコグがタグ付きリソースに対して実行してよい操作を指定します。

```verum
public type Capability is
    | Read(ResourceTag)
    | Write(ResourceTag)
    | Exec(ExecTarget)
    | Escalate(PrivilegeRealm)
    | Spawn(TaskLifetime)
    | TimeBound(ExpirationPolicy)
    | Persist(PersistenceMedium)
    | Network(NetProtocol, NetDirection)
    | CustomCapability(Text);   // capability_ontology.vr に登録

public type Foundation is
    | ZfcTwoInacc               // @arch_module での既定値
    | Hott
    | Cubical
    | Cic
    | Mltt
    | Eff
    | CustomFoundation(Text, Text);

public type MsfsStratum is
    | LFnd                      // 基礎層 — 大半のモジュールがここに属する
    | LCls
    | LClsTop
    | LAbs;

// 9 つのライフサイクル段階。多くは根拠 Text または条件リストを保持する。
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

モジュールヘッダは証明を主張せずに定義であることを記述できます。例えば Windows エラーコードモジュールは次のように宣言しています。

```verum
@arch_module(lifecycle = Lifecycle.Definition)
module core.sys.windows.winerror;
```

## アンチパターン名簿 (`anti_patterns.vr`) {#anti-pattern-roster-antipatterns-vr}

5 つの帯域に整理された 46 個の正準アンチパターンがあり、それぞれ `anti_pattern_code_str` が返す安定したコード文字列 `ATS-V-AP-NNN` を持ちます。

- **AP-001..010** — ケイパビリティおよび合成コア（例：`CapabilityEscalation`、`CapabilityLeak`、`DependencyCycle`、`LifecycleRegression`）。
- **AP-011..026** — 境界・ライフサイクル・ケイパビリティオントロジー拡張（例：`AbsoluteBoundaryAttempt`、`FoundationDowngrade`、`DeclarationDrift`）。
- **AP-027..032** — MTAC 様相時相アーム（例：`TemporalInconsistency`、`CounterfactualBrittleness`、`YonedaInequivalentRefactor`）。
- **AP-033..040** — CVE 記述衛生帯域（例：`RetractedCitationUse`、`BoundlessAudit`、`SelfReferenceWithoutOperator`）。
- **AP-041..046** — 証明誠実性および報酬ハッキング防止帯域（`VacuousContract`、`SilentAdmitLeak`、`BareBoolWitnessField`、`MissingNonVacuityWitness`、`UncertifiedBuiltinOrAxiom`、`MissingNegativeControl`）。

各 `AntiPatternViolation` は `code`、`severity`、`summary`、`human_message`、`auto_fix_suggestion: Maybe<Text>` を持ち、`DiagnosticContext` は `cog_name` と `parent_module` を供給します。

```verum
public type Severity is
    | Error     // 厳格監査を失敗させるハードエラー
    | Warning   // 非ブロッキング（ソフトモード既定）
    | Hint;     // 改善のための助言
```

## 様相時相アーキテクチャ計算 (`mtac.vr`) {#modal-temporal-architectural-calculus-mtac-vr}

MTAC は `TimePoint`、`Decision`、`Observer`、`ArchProposition`、`ModalAssertion`、`ArchEvolution`、`CounterfactualPair`、`AdjunctionWitness` を用いて、アーキテクチャ Shape の時間推移と意思決定分岐を形式化します。

```verum
public type ModalAssertion is
    | Necessity(ArchProposition)
    | Possibility(ArchProposition)
    | Eventually(ArchProposition)
    | Always(ArchProposition)
    | Until(ArchProposition, ArchProposition)
    | CounterfactualImpl(ArchProposition, ArchProposition);

public fn modal_is_temporal(m: ModalAssertion) -> Bool;
public fn modal_is_modal(m: ModalAssertion) -> Bool;
public fn time_point_precedes(a: TimePoint, b: TimePoint) -> Bool;
public fn observer_full_canonical_roster() -> List<Observer>;
public fn adjunction_witness_is_adjoint_of(
    a: AdjunctionWitness, b: AdjunctionWitness
) -> Bool;
```

## 反実仮想推論 (`counterfactual.vr`) {#counterfactual-reasoning-counterfactual-vr}

アーキテクチャメトリクスに対する非破壊的な「もしも」分析（「別の意思決定を選んでいたら不変条件 X は保たれるか」）を行います。双方の意思決定は型付き Shape のまま保たれ、ソースレジストリを書き換えることなく比較メトリクスを算出します。

```verum
public type ArchMetric is
    | ExposedCapabilityCount
    | RequiredCapabilityCount
    | ReadCapabilityCount
    | WriteCapabilityCount
    | NetworkCapabilityCount
    | BoundaryInvariantCount
    | CompositionDegree
    | LinearResourceCount
    | StratumOrdinal
    | CveCompleteness
    | StrictModeFlag
    | CustomMetric(Text);

public type CounterfactualReport is {
    schema_version:          Int,
    pair_name:               Text,
    base_decision:           Text,
    alt_decision:            Text,
    metric_comparisons:      List<MetricComparison>,
    invariant_evaluations:   List<InvariantEvaluation>,
    overall_stable:          Bool,
    diverging_metric_count:  Int,
};
```

`overall_stable` は、`invariant_evaluations` が空でなく、すべての評価が `InvariantStatus.HoldsBoth` であるときに限り真となります。

## 随伴解析器 (`adjunction.vr`) {#adjunction-analyzer-adjunction-vr}

アーキテクチャのリファクタリングを随伴関手対 `F: Old → New ⊣ G: New → Old` としてモデル化し、4 つの正準随伴（`InlineExtract`、`SpecialiseGeneralise`、`DecomposeCompose`、`StrengthenWeaken`）と `CustomAdjunction(Text)` を認識します。解析は `Accepted`、`BrokenAdjointPair`、`PreservationFailure`、`GainClaimFailure` の判定を持つ `AdjunctionAnalysis` を返し、`RefactoringChain` / `ChainAnalysis` によって連鎖を合成します。

## 米田同値チェッカ (`yoneda.vr`) {#yoneda-equivalence-checker-yoneda-vr}

`YonedaVerdict` は正準 5 観測者名簿（`EndUser`、`PeerCog`、`Stakeholder`、`Auditor`、`Adversary`）全体での一致状況をまとめるレコードです。

```verum
public type YonedaVerdict is {
    schema_version:     Int,
    agreements:         List<ObserverAgreement>,
    equivalent:         Bool,
    disagreement_count: Int,
};
```

2 つのアーキテクチャ Shape が米田同値であるための必要十分条件は、`agreements` が空でなく、すべての正準観測者が `AgreementStatus.Agree` を射影することです。各観測者の基準・代替 `ShapeObservation` と不一致の特定には `agreements` を直接参照してください。`disagreement_count` は `Disagree` エントリ数を集計します。

## 合成 (`composition.vr`) {#composition-composition-vr}

型付き合成 `A ⊗ B` は `CompositionResult`（`Composed(ModuleShape) | Rejected(List<AntiPatternViolation>)`）を生成し、対ごとに合成可能なすべての 3 つ組について結合律ピン `(A ⊗ B) ⊗ C ≡ A ⊗ (B ⊗ C)` の対象になります。

## コーパス不変条件 (`corpus.vr`) {#corpus-invariants-corpus-vr}

コグ横断不変条件は単一モジュールではなく依存グラフ全体に成立します。4 つの正準 `CorpusInvariant` 検査は次の通りです。

- `NoCircularDependencies` — すべてのコグにわたって合成グラフが非巡回であること。
- `FoundationConsistency` — 全コグが同一基盤を共有するか、異基盤ペアが明示的な `@framework(bridge_corpus, ...)` を宣言すること。
- `NoLAbsClaim` — いずれのコグも `MsfsStratum.LAbs` を宣言しないこと。
- `CapabilityClosure` — 要求されるすべてのケイパビリティが、いずれかの提供コグによって公開されているか、`capability_ontology` に `transfers_privilege: true` で登録されていること。

各 `CorpusViolation` は `kind`、`summary`、`human_message`、`affected_cogs` を保持します。

## フェーズオーケストレータ (`phase.vr`) {#phase-orchestrator-phase-vr}

`core.architecture.phase` は型推論と VBC コード生成の間で実行される `verum_kernel::arch_phase`（`crates/verum_compiler/src/pipeline/ats_v_phase.rs` で接続）を鏡映します。Verum 側サーフェスは `ModuleArchResult`、`ArchPhaseReport`、`CompositionStep`、`CompositionVerificationReport`、純粋な判定・集計ヘルパー（`module_arch_result_is_load_bearing`、`arch_phase_report_is_load_bearing`、`arch_phase_report_total_violations`、`composition_verification_is_load_bearing`）、および `verum_kernel::arch_phase::run_arch_phase` に裏打ちされた `@kernel_discharge("kernel_arch_phase_orchestrator")` ブリッジを提供します。

## ステータス {#status}

| ファイル | ステータス |
|---|---|
| `mod.vr` | **undocumented** — モジュールルートと再エクスポート |
| `types.vr` | **unverified** — 正準プリミティブ — [core-tests/architecture/types](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/types) |
| `anti_patterns.vr` | **unverified** — 46 パターンカタログとブリッジ — [core-tests/architecture/anti_patterns](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/anti_patterns) |
| `mtac.vr` | **unverified** — MTAC プリミティブとヘルパー — [core-tests/architecture/mtac](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/mtac) |
| `counterfactual.vr` | **unverified** — 反実仮想メトリクスとレポート — [core-tests/architecture/counterfactual](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/counterfactual) |
| `adjunction.vr` | **unverified** — 解析器とリファクタリング連鎖 — [core-tests/architecture/adjunction](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/adjunction) |
| `yoneda.vr` | **unverified** — チェッカと観測者名簿 — [core-tests/architecture/yoneda](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/yoneda) |
| `composition.vr` | **regression-only** — `⊗` 合成と結合律ピン — [core-tests/architecture/composition](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/composition) |
| `corpus.vr` | **regression-only** — 4 つの基本不変条件 — [core-tests/architecture/corpus](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/corpus) |
| `phase.vr` | **regression-only** — オーケストレータ表面 — [core-tests/architecture/phase](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/phase) |
| `parse.vr` | **regression-only** — パーサエラーと 13 フィールド名簿ピン — [core-tests/architecture/parse](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/parse) |
| `capability_ontology.vr` | **unverified** — カスタムケイパビリティレジストリ — [core-tests/architecture/capability_ontology](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/capability_ontology) |

## 両側の整合性 {#cross-side-alignment}

カーネル側プリミティブは `crates/verum_kernel/src/arch*.rs` に配置されています。`crates/verum_kernel/tests/k_arch_v_alignment.rs` が両側ピンであり、片側への新規バリアント追加、フィールド改名、重大度帯域のずれがあればマージ前に CI を失敗させます。

これは `crates/verum_common/src/well_known_types.rs` ↔ `core/base/primitives.vr` と同じ整合性規律です。カーネル側に単一の正準な真実源を置き、ライブラリ側に Verum ネイティブ射影を持ち、ドリフト時に失敗するピンテストで固定します。
