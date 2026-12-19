---
sidebar_position: 4
title: "architecture（アーキテクチャ型システム）"
description: "ATS-V アーキテクチャ型システムライブラリ — 規範型 + 32 パターンのアンチパターン + MTAC + 反事実 / 随伴 / 米田 / 合成 / コーパス / フェーズオーケストレーション。"
status: regression-only
locale: "ja"
canonicalId: "stdlib/architecture"
canonicalSha256: "0b9f4b909a06ac43"
slug: "/ja/docs/stdlib/architecture"
---

# `core.architecture` — ATS-V アーキテクチャ型システム {#core-architecture-ats-v-architectural-type-system}

`core.architecture` は **Architectural Type System v6.5（ATS-V）** の Verum ネイティブ側です。これは `crates/verum_kernel::arch*` にあるカーネル側プリミティブを、`crates/verum_kernel/tests/k_arch_v_alignment.rs` のクロスサイドピンテストを介してミラーリングしており、いかなる乖離が生じても CI が失敗するようになっています。

## 発明より再利用の規律 {#reuse-over-invention-discipline}

ATS-V 拡張は、意図的に独立した型システムにはしていません。既存の言語サーフェスを再利用しています。

1. **1 つの型付き属性** — `@arch_module(...)` — コンパイラ内部ディスパッチによって認識されます。V8.1 META1 アーキテクチャ原則および `grammar/verum.ebnf` の汎用 `identifier(args)` 形式に従います。
2. **このライブラリ** — カーネル側プリミティブをミラーリングする Verum ネイティブの `type X is variant_list` 宣言です。
3. **モジュールごとのカーネル解消ブリッジ** — `@kernel_discharge(<intrinsic>)` 公理として宣言され、アーキテクチャサブシステムごとに 1 つ存在します。`core.verify.separation_soundness` および `core.verify.codegen_soundness` と同じパターンです。

新しいキーワードも新しいコンパイラフェーズもゼロであり、すべてが既存の属性 + 公理 + クロスサイドピン機構を再利用します。

## モジュール宣言とカバレッジ {#module-declarations-and-coverage}

`core/` 配下のすべてのモジュールには、パース可能な `@arch_module(...)` 宣言が必要です。`pin_universal_arch_module_coverage_in_core` ゲートはモジュール属性を検査し、アーキテクチャ属性パーサーを通じてその引数を検証します。属性名を含むコメントは宣言ではありません。このゲートは欠落または不正な形式の宣言を報告しますが、モジュールのアーキテクチャ解析の機能的正当性や完全性を確立するものではありません。

`Lifecycle.Definition` は証明された定理ではなく定義を識別します。カバレッジを満たすためだけに定理ラベル、保存不変条件、または証明の証人を追加しないでください。そのモジュールが実際に提供する制約と証拠のみを追加してください。特に、`requires` または `exposes` フィールドを省略した場合は記述上の制約を課しませんが、明示的に空リストを指定すると、そのサーフェスが空であるように制約されます。推論値やデフォルト値は、記述された意図の証拠にはなりません。

型付き語彙は `core.architecture.types` と共有されます。宣言は依然として、コンパイラの解決済み演算、利用可能な解析入力、および独立してチェックされた任意の証拠と並べて解釈する必要があります。宣言、推論された依存関係、および証明義務のそれぞれの役割については、[推論されたアーキテクチャと固定されたアーキテクチャ](../architecture-types/ats-v2-direction.md)を参照してください。

## モジュール一覧（12 ファイル、4,703 行） {#module-roster-12-files-4-703-lines}

| ファイル | 行数 | 内容 |
|---|---:|---|
| `types.vr`              | 1767 | 規範プリミティブ — Capability / Boundary / Composition / Lifecycle / Foundation / Tier / MsfsStratum / CveClosure / Shape / CapabilitySchema |
| `anti_patterns.vr`      |  691 | 32 パターンの一覧 — AntiPatternCode / AntiPatternViolation / Severity / DiagnosticContext + 12 個のカーネル解消ブリッジ |
| `mtac.vr`               |  458 | 様相時相アーキテクチャ計算 — 様相 / 時相 / 随伴の証人 + 規範オブザーバ一覧 |
| `adjunction.vr`         |  294 | リファクタリング向け随伴アナライザ — CanonicalAdjunction / Refactoring / AdjunctionAnalysis / RefactoringChain |
| `counterfactual.vr`     |  283 | 非破壊的な反事実推論 — ArchMetric / MetricValue / InvariantStatus / CounterfactualReport |
| `yoneda.vr`             |  244 | 米田同値チェッカー — ShapeObservation / AgreementStatus / YonedaVerdict |
| `phase.vr`              |  183 | ATS-V フェーズ 6.5 オーケストレータ — ModuleArchResult / ArchPhaseReport / CompositionStep / CompositionVerificationReport |
| `corpus.vr`             |  143 | クロス cog 不変条件 — CorpusInvariant / CorpusViolation / CorpusReport + 4 つのベースラインチェック |
| `composition.vr`        |  128 | A ⊗ B 型付き演算 — CompositionResult + 結合律ピン |
| `parse.vr`              |  117 | `@arch_module(...)` パーサーエラー型 — ArchParseError（5 バリアント）+ 規範フィールド一覧ピン |
| `capability_ontology.vr`|  112 | 登録済みの Custom ケイパビリティ名 |
| `mod.vr`                |  283 | 再エクスポート + モジュールヘッダ |

## 規範プリミティブ（`types.vr`） {#canonical-primitives-types-vr}

以下の各バリアントは `core/architecture/types.vr` から読み取ったものです。ケイパビリティは、タグ付けされたリソースに対して cog が実行できる操作を指定します。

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
    | ZfcTwoInacc               // @arch_module におけるデフォルト
    | Hott
    | Cubical
    | Cic
    | Mltt
    | Eff
    | CustomFoundation(Text, Text);

public type MsfsStratum is
    | LFnd                      // 基盤層 — ほとんどのモジュールはここに属する
    | LCls
    | LClsTop
    | LAbs;

// 9 つのライフサイクル段階。ほとんどが正当化理由の Text を伴う。
// `Sketch`、`Lemma`、`Deprecated` は存在しない。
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

モジュールヘッダでは、証明を主張することなく定義を記述できます。たとえば、Windows エラーコードモジュールでは次のように宣言します。

```verum
@arch_module(lifecycle = Lifecycle.Definition)
module core.sys.windows.winerror;
```

## アンチパターン一覧（`anti_patterns.vr`） {#anti-pattern-roster-antipatterns-vr}

32 個の規範的アンチパターンがあり、それぞれが安定した AntiPatternCode（例：`AP001_GodModule`、`AP017_FoundationDowngrade`、`AP032_CorpusObservationGap`）を持ちます。各違反は DiagnosticContext（モジュール / スパン / 重大度 / カーネル解消の証人）とともに現れ、標準の診断パイプラインを通過します — サイドチャネルによる報告はありません。

重大度バンド：`Hint | Info | Warning | Error | KernelBlock`。最上位バンド（`KernelBlock`）は検証フェーズを即座に失敗させますが、それ以外は停止させずに診断として表面化します。

## 様相時相アーキテクチャ計算（`mtac.vr`） {#modal-temporal-architectural-calculus-mtac-vr}

MTAC はアーキテクチャ形状の時相的な発展を形式化します。

```verum
public type ModalKind is Necessity | Possibility | Strict | Weak;
public type TemporalKind is Always | Eventually | Until | Since;

public fn modal_is_temporal(m: &ModalKind) -> Bool;
public fn modal_is_modal(m: &ModalKind) -> Bool;
public fn time_point_precedes(a: &TimePoint, b: &TimePoint) -> Bool;
public fn observer_full_canonical_roster() -> List<Observer>;
public fn adjunction_witness_is_adjoint_of(
    w: &AdjunctionWitness, f: &Functor, g: &Functor
) -> Bool;
```

## 反事実推論（`counterfactual.vr`） {#counterfactual-reasoning-counterfactual-vr}

アーキテクチャメトリクスに対する非破壊的な「what if」解析（「このリファクタリングを適用した場合、不変条件 X は保存されるか？」）です。エンジンは信頼できる唯一の情報源（source-of-truth）レジストリを変更することは決してなく、すべての反事実は一時的なオーバーレイ上で計算されて破棄されます。

```verum
// 10 個のメトリクス。それぞれ 1 次元上の「カウント」または序数であり、
// 以前このページに掲載されていた 5 つの集計名ではありません。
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
    | CveCompleteness;

// レポートは比較対象の 2 つの「決定」を明示し、メトリクスごとおよび不変条件ごとの
// 結果を保持します。baseline/counterfactual マップペアや `is_safe` はありません。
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

## 随伴アナライザ（`adjunction.vr`） {#adjunction-analyzer-adjunction-vr}

コードベース内の規範的な随伴を識別し、それらを保存するリファクタリング連鎖を提案します。パターン「F ⊣ G」は構造的に検出され（呼び出し境界で証人が与えられた Hom 集合同型）、随伴を損なうリファクタリングは診断として表面化します。

## 米田同値チェッカー（`yoneda.vr`） {#yoneda-equivalence-checker-yoneda-vr}

`YonedaVerdict` は直和型ではなく**レコード**です。

```verum
public type YonedaVerdict is {
    schema_version:     Int,
    agreements:         List<ObserverAgreement>,
    equivalent:         Bool,
    disagreement_count: Int,
};
```

2 つのアーキテクチャ形状は、すべてのオブザーバに関して一致する場合に限り米田同値であり、それを `equivalent` が報告します。チェッカーは規範オブザーバ一覧を列挙し、すべてのオブザーバの一致結果を `agreements` に記録し、`disagreement_count` をサマリーとして保持します。一致しなかったオブザーバは `agreements` から読み取ります — 判定結果が単一の反例を直接保持することはありません。

判定型および観測型は `core/architecture/yoneda.vr` で宣言されています。

## 合成（`composition.vr`） {#composition-composition-vr}

結合律ピンを伴う A ⊗ B 演算です。合成可能なすべての 3 つ組に対して `(A ⊗ B) ⊗ C ≡ A ⊗ (B ⊗ C)` が成立する必要があります。ピンテストは `CompositionResult` のセマンティクスに何らかの乖離が生じると CI を失敗させます。

## コーパス不変条件（`corpus.vr`） {#corpus-invariants-corpus-vr}

モジュール単位ではなくコーパスレベルで、依存関係グラフ全体にわたり成立するクロス cog 不変条件です。4 つのベースラインチェック（基盤単調性、ライフサイクル単調性、階層遵守、CVE 閉包保存）があります。各違反には関係する 2 つの cog と証人が含まれます。

## フェーズオーケストレータ（`phase.vr`） {#phase-orchestrator-phase-vr}

ATS-V フェーズ 6.5 のエントリーポイントです。モジュールごとのコンパイルは `phase::run_module(...)` を通過し、モジュール間の合成は `phase::compose(...)` を通過します。どちらも完全な診断ペイロードを含む構造化レポートを返します。

## ステータス {#status}

| ファイル | ステータス |
|---|---|
| `mod.vr` / `types.vr` | **undocumented** — 規範プリミティブ + 再エクスポート — 適合性スイートはまだありません |
| `anti_patterns.vr` | **unverified** — 全 32 パターン一覧 — [core-tests/architecture/anti_patterns](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/anti_patterns) |
| `mtac.vr` | **unverified** — 全 MTAC プリミティブ + ヘルパー — [core-tests/architecture/mtac](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/mtac) |
| `counterfactual.vr` | **unverified** — 全レポートサーフェス — [core-tests/architecture/counterfactual](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/counterfactual) |
| `adjunction.vr` | **unverified** — アナライザ + リファクタリング連鎖 — [core-tests/architecture/adjunction](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/adjunction) |
| `yoneda.vr` | **unverified** — チェッカー + オブザーバ一覧 — [core-tests/architecture/yoneda](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/yoneda) |
| `composition.vr` | **regression-only** — ⊗ + 結合律ピン — [core-tests/architecture/composition](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/composition) |
| `corpus.vr` | **regression-only** — 4 つのベースライン不変条件 — [core-tests/architecture/corpus](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/corpus) |
| `phase.vr` | **regression-only** — オーケストレータサーフェス — [core-tests/architecture/phase](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/phase) |
| `parse.vr` | **regression-only** — パーサーエラー + 一覧ピン — [core-tests/architecture/parse](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/parse) |
| `capability_ontology.vr` | **unverified** — Custom ケイパビリティレジストリ — [core-tests/architecture/capability_ontology](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/capability_ontology) |

## サイド間の整合性 {#cross-side-alignment}

カーネル側プリミティブは `crates/verum_kernel::arch*` に存在します。`crates/verum_kernel/tests/k_arch_v_alignment.rs` がクロスサイドピンであり、あらゆる乖離（片側での新しいバリアント、もう一方でのフィールド名変更、重大度バンドの再配置）はマージ前に CI を失敗させます。

これは `crates/verum_common/src/well_known_types.rs` ↔ `core/base/primitives.vr` と同じ整合性規律です — カーネル側に単一の規範的な信頼できる唯一の情報源があり、ライブラリ側に Verum ネイティブの射影があり、乖離するとピンテストが失敗します。
