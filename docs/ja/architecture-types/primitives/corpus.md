---
sidebar_position: 10
title: "Corpus — cog 横断プリミティブ"
description: "ATS-V のコーパス側：CorpusInvariant バリアント、@arch_corpus 宣言、推移的ピアウォーカー（AP-019 / AP-024）、および基盤横断ブリッジ。cog ごとの Shape の一段上に位置するアーキテクチャプリミティブ。"
slug: "/ja/docs/architecture-types/primitives/corpus"
locale: "ja"
canonicalId: "architecture-types/primitives/corpus"
canonicalSha256: "9cfd290d8d8a4f87"
---

# Corpus — cog 横断プリミティブ {#corpus-cross-cog-primitives}

8 つの cog 単位プリミティブ（[Capability](./capability.md)、[Boundary](./boundary.md)、[Composition](./composition.md)、[Lifecycle](./lifecycle.md)、[Foundation](./foundation.md)、[Tier](./tier.md)、[Stratum](./stratum.md)、[Shape](./shape.md)）は、*単一の cog* のアーキテクチャ上の意図を記述します。しかし、アーキテクチャ上の欠陥の中には cog ごとではなく、2 つ以上の cog が合成されたときに初めて現れるものがあります。**コーパスプリミティブ（corpus primitives）** は、そうした cog を横断する検査のための仕組みです。

このページでプリミティブのカタログが完結します。cog 単位のプリミティブが「*この* cog はどう見えるか？」に答えるのに対し、コーパスプリミティブは「*cog のグラフ全体*を合わせたときにどう見えるか？」に答えます。

## 1. なぜ独立したプリミティブが必要なのか {#1-why-a-separate-primitive}

cog ごとの `@arch_module(...)` 検査は、その cog 自身のコンパイル時に発火し、ケイパビリティ規律、ライフサイクルの整合性、およびアーキテクチャ欠陥の 46 パターンカタログ（`AP-001`..`AP-046`）を検査します。しかし、cog 単体では次のような事柄を知ることはできません。

- 自身の `composes_with` 連鎖がマルチホップの循環を形成しているかどうか。
- 自身が主張する基盤（foundation）が、推移的に到達するすべての cog と*一貫している*かどうか。
- 自身が `requires` とするケイパビリティが、コーパス内の他のどこかの cog によって*公開（expose）*されているか（あるいは外部として登録されているか）。
- 2 ホップ以上先のどこかの cog が、この cog が主張するランクより低いライフサイクルへ退行していないかどうか。

これらはそれぞれ、合成グラフ全体の創発的特性です。ATS-V はこれらを、`@arch_corpus(...)` 属性スキーマと `verum_kernel::arch_corpus::verify_corpus`（カーネルテストおよび `arch_probe` 経由の `verum audit --arch-discharges` で実行されます）、ならびにコーパス全体の CLI ウォーカー `verum audit --arch-corpus` によってモデル化します。（現時点では `parse_arch_corpus` にはまだコンパイラ／CLI 側の呼び出し元がなく、`verum audit --arch-corpus` は `verify_corpus` を直接呼び出すのではなく、注釈付きモジュールに対して cog 単位のアンチパターンエンジンを実行します。）Verum 側のサーフェスは [`core.architecture.corpus`](https://github.com/verum-lang/verum/blob/main/core/architecture/corpus.vr) にあり、カーネル側の実装は [`crates/verum_kernel/src/arch_corpus.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_kernel/src/arch_corpus.rs) にあります。

## 2. 4 つの正準コーパス不変条件 {#2-the-four-canonical-corpus-invariants}

```verum
public type CorpusInvariant is
    | NoCircularDependencies
    | FoundationConsistency
    | NoLAbsClaim
    | CapabilityClosure;
```

この一覧のサイズは厳密に **4** に固定されています（Verum 側の `corpus_invariant_roster_size_invariant()` およびカーネル側の `architectural_pin_4_invariants_in_canonical_list` によって強制されます。[クロスサイドピン](../cross-side-pin.md)を参照）。

### 2.1 `NoCircularDependencies` {#2-1-nocirculardependencies}

`composes_with` 辺の推移閉包が DAG であることを要求します。循環検出にはグラフ全体が必要であるため、これは cog ごとではなくコーパス単位の不変条件となります。cog `A` が `B` と合成するというローカルな宣言には、`B`（あるいは `B` の推移閉包）が `A` に到達するかどうかについての情報は含まれていないためです。

カーネルは各 cog から開始して `composes_with` グラフ上で深さ優先循環検出（`check_no_circular_dependencies`）を実行し、循環に関与するすべての cog を `affected_cogs` に列挙した `CorpusViolation` を報告します（直接の自己ループとマルチホップの環の両方をカバーします）。

**注意**：cog 単位の欠陥 [`AP-003 DependencyCycle`](../anti-patterns/classical.md#ap-003) は与えられた `composes_graph` に対して個々の cog の循環関与を検査します。`NoCircularDependencies` はコーパス全体にわたるすべての循環 cog を単一のコーパスレベルレポートに集約します。

### 2.2 `FoundationConsistency` {#2-2-foundationconsistency}

コーパス内のすべての cog のペア `(A, B)` は、互換性のある基盤に属していなければなりません。

- `A.foundation == B.foundation` であれば、そのペアは自明に一貫しています。
- 正準の包摂関係 `Mltt → Cic` および `Hott → Cubical` の下で `A.foundation` が `B.foundation` に直接包摂される（あるいはその逆である）場合、そのペアはブリッジなしで一貫しています。
- それ以外の場合、`check_foundation_consistency` は `CorpusViolation` を報告します（`foundation_bridges` や `@framework(...)` マーカーを参照せずにコーパス形状間の同値性と直接包摂のみを検査します。明示的なブリッジは、人間およびフレームワーク公理監査のためにその境界を文書化するものです）。

ブリッジがなければ、`A` の基盤で妥当な篩が `B` の基盤では非互換に評価される可能性があります。直接のピア不一致は [`AP-005 FoundationDrift`](../anti-patterns/classical.md#ap-005) を発火させ、マルチホップ連鎖は推移的ピアウォーカー（§5）を通じて [`AP-019 FoundationDowngrade`](../anti-patterns/articulation.md#ap-019) を発火させます。

### 2.3 `NoLAbsClaim` {#2-3-nolabsclaim}

コーパス内のどの cog も `stratum: MsfsStratum.LAbs` を宣言してはなりません。`LAbs` は AFN-T α（MSFS 定理 5.1）によって排除される空の絶対境界であり、実生産的な cog が主張できるものではありません。cog 単位の欠陥 [`AP-011 AbsoluteBoundaryAttempt`](../anti-patterns/articulation.md#ap-011) がローカルな宣言を捕捉し、`NoLAbsClaim` はレジストリ内のすべての cog にわたるコーパスゲートのセーフティネット鏡像として機能します。

### 2.4 `CapabilityClosure` {#2-4-capabilityclosure}

コーパス内のすべての cog `A` について、`A.requires` の各エントリは以下の少なくとも一方を満たさなければなりません。

- コーパス内のいずれかの cog `B` が一致するケイパビリティを公開している（`B.exposes` に含まれている）。
- そのケイパビリティが、ベースラインの正準ケイパビリティ存在論 [`core.architecture.capability_ontology`](https://github.com/verum-lang/verum/blob/main/core/architecture/capability_ontology.vr)（`ATS_V_CANONICAL_CAPABILITIES`、7 つのベースラインエントリ：`logger`、`metrics`、`tracing`、`config_read`、`config_admin`、`supervisor_spawn`、`kernel_intrinsic` — このうち `config_admin` と `kernel_intrinsic` は `transfers_privilege: true` を設定）にタグが現れるカスタムケイパビリティである。

閉包が成り立たない場合、コーパスには*満たされない要求（unmet requirements）*が存在します。すなわち、ピア cog のいずれも公開しておらず、ベースライン存在論にも外部として登録されていないケイパビリティを cog が要求している状態です。

## 3. 構造化された診断型 {#3-the-structured-diagnostic-types}

```verum
public type CorpusViolation is {
    kind:           CorpusInvariant,
    summary:        Text,
    human_message:  Text,
    affected_cogs:  List<Text>,
};

public type CorpusReport is {
    total_cogs: Int,
    violations: List<CorpusViolation>,
};
```

Rust カーネル側（`verum_kernel::arch_corpus::CorpusViolation`）では、最初のフィールドは `invariant: CorpusInvariant` と命名されています。`CorpusReport` は集約された結果です。`violations` リストが空であれば、コーパスが 4 つの不変条件すべてを通過したことを意味します。

```verum
public fn corpus_report_is_load_bearing(r: CorpusReport) -> Bool {
    r.violations.len() == 0
}
```

`core.architecture.corpus` の随伴純粋データヘルパーには、`corpus_invariant_tag`、`corpus_invariant_name`、`corpus_invariant_full_list`、`corpus_invariant_roster_size_invariant`、および `corpus_report_empty` が含まれます。CLI では、`verum audit --arch-corpus` がコーパス全体の cog 横断解析を実行し、違反が見つかった場合は非ゼロ終了コードで終了します。

## 4. 注釈 — `@arch_corpus(...)` {#4-the-annotation-archcorpus}

`@arch_module(...)` が単一の cog に注釈を付けるのに対し、`@arch_corpus(...)` は複数 cog から成るバイナリまたはライブラリのルートレベル属性スキーマです。カーネルパーサ（`verum_kernel::arch_parse::parse_arch_corpus` — 現在はカーネルのユニットテストで実行されており、コンパイラや CLI ドライバにはまだ接続されていません）は 2 つの任意の名前付きフィールドを `verum_kernel::arch::ArchCorpusAttr` にパースします。

- **`invariants`** — 検査する不変条件を選択する `List<CorpusInvariant>`（省略または `[]` を渡すと、デフォルトで 4 つのベースライン不変条件すべてが選択されます）。
- **`foundation_bridges`** — 指定されたピアに対する基盤横断合成を認可する、2 要素タプル `(peer_cog, framework_corpus_label)` のリスト。

```verum
@arch_corpus(
    invariants: [
        CorpusInvariant.NoCircularDependencies,
        CorpusInvariant.FoundationConsistency,
        CorpusInvariant.NoLAbsClaim,
        CorpusInvariant.CapabilityClosure,
    ],
    foundation_bridges: [
        ("my_app.external_oidc", "zfc_to_cic_bridge"),
    ],
)
module my_app.root;
```

`@arch_corpus(...)` に未認識のフィールド名を渡すと `ArchParseError.UnknownField` が発生します。`invariants` を省略した場合、デフォルトで正準の 4 不変条件一覧すべてが適用されます。

## 5. 推移的ピアウォーカー (AP-019 / AP-024) {#5-transitive-peer-walker-ap-019-ap-024}

46 パターンカタログのうち 2 つのアンチパターンは**マルチホップ**のコーパス解析を実行します。これらは単一ホップ検査の `AP-005` と `AP-009` を補完し、長さ `≥ 2` の `composes_with` 連鎖が述語に違反する cog に到達したときに発火します。

| アンチパターン | 述語（深さ ≥ 2） | リゾルバ |
|---|---|---|
| AP-019 `FoundationDowngrade` | `start.foundation ≠ peer.foundation` かつどちらも他方を直接包摂しない | `resolve_transitive_foundation_downgrades` |
| AP-024 `TransitiveLifecycleRegression` | 連鎖に沿って `peer.lifecycle.rank() < start.lifecycle.rank()` | `resolve_transitive_lifecycle_regressions` |

共有のグラフ理論プリミティブは、`for_each_transitive_peer` を公開する深さ優先ウォーカーとして [`crates/verum_kernel/src/arch_transitive.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_kernel/src/arch_transitive.rs) に置かれています。

| パラメータ | 役割 |
|-----------|------|
| `start`    | 開始点となる cog 名（`&str`）。 |
| `registry` | 名前をキーとする cog 形状レジストリ（`&BTreeMap<String, Shape>`）。 |
| `visit`    | 到達可能なピアごとに 1 回呼び出され、`ControlFlow<()>` を返すコールバック。 |

ウォーカーは深さ `≥ 1` にある到達可能なすべての cog に対して `PeerVisit { path, shape }` を発行し（`start` 自体は発行されません）、`path` には `start` から訪問先 cog までを両端に含む連鎖が記録されます。各 AP リゾルバは `visit.depth() >= 2`（深さ 1 はすでに `AP-005` と `AP-009` でカバーされているため、`path.len() >= 3` と等価）でフィルタリングします。

### 5.1 なぜ共有ウォーカーを用いるのか {#5-1-why-a-shared-walker}

DFS 走査、循環の重複排除、および深さ制限を 1 つのカーネルモジュールに統合することで、マルチホップ検査間のドリフトを防ぎます。

- **一貫した循環セマンティクス** — すべての推移的検査器が同一の訪問済み集合による重複排除を共有します。
- **共有の深さ上限** — 1 つの `MAX_TRANSITIVE_DEPTH` 定数がすべての推移的走査を制限します。
- **単一の再利用ポイント** — 追加のマルチホップ検査（マルチホップの `AP-022 CapabilityLaundering` 解析など）は DFS ロジックを重複させるのではなく `for_each_transitive_peer` の上に構築されます。

### 5.2 循環防止 {#5-2-cycle-prevention}

`composes_with` グラフは非巡回であるべきです（`AP-003` と `NoCircularDependencies` が非巡回性を強制します）。それでもウォーカーは、`AP-003` がまだ発火していない場合やレジストリが部分的にしか構築されていない場合に備えて循環に対する防御を備えています。訪問済みの各 cog 名は `BTreeSet<String>` に記録され、既訪の cog を再訪問すると短絡します。

### 5.3 深さ上限 {#5-3-depth-bound}

`MAX_TRANSITIVE_DEPTH = 32` は、敵対的または退化したグラフにおける再帰の深さを制限します。`path.len() >= MAX_TRANSITIVE_DEPTH` に達すると、ウォーカーはその分岐に沿ったそれ以上の下降を停止し、より深い訪問を発行することなく残りの走査を続行します。

## 6. 基盤横断ブリッジ — `@framework(...)` {#6-cross-foundation-bridges-framework}

コーパスが正準の包摂関係にない基盤を混在させる場合（たとえば `Foundation.ZfcTwoInacc` と `Foundation.Cic`）、ブリッジの出典は橋渡しとなる宣言に `@framework(bridge_corpus, "...")` で記録されます。一方、ティア横断遷移には専用の `@bridge_tier(from: ..., to: ...)` 属性を使用します。

```verum
@framework(bridge_corpus, "ZfcTwoInacc → Cic via Curry-Howard interpretation")
public axiom bridge_zfc_to_cic() -> Bool;

@framework(ats_v, "ATS-V kernel discharge citation for corpus verification")
@kernel_discharge("kernel_arch_corpus_verify")
public axiom kernel_arch_corpus_verify() -> Bool;

@bridge_tier(from: Tier.Aot, to: Tier.Interp)
public fn inspect_in_interpreter() -> ();
```

| 属性 / 形式 | 証明履行 / マーキング対象 | 備考 |
|---|---|---|
| `@framework(bridge_corpus, "...")` | 基盤ブリッジ出典 | `verum audit --framework-axioms` によって列挙されます。カーネル内で再証明することなく、引用する解釈関手を名指しします（`AP-005` / `FoundationConsistency` は抑制しません） |
| `@arch_corpus(foundation_bridges: [...])` | コーパスレベルの `(peer_cog, corpus_label)` ブリッジリスト | `verum_kernel::arch_parse::parse_arch_corpus` によってパースされます（カーネルユニットテスト済み；コンパイラ／CLI 検査にはまだ接続されていません） |
| `@bridge_tier(from: Tier.X, to: Tier.Y)` | ティア横断呼び出し注釈 | `verum_kernel::arch_parse::parse_bridge_tier` によってパースされます（`check_tier_mixing` からはまだ参照されていません） |
| `@framework(ats_v, "...")` | ATS-V カーネル証明履行出典 | カーネル側の証明履行契約を文書化します |

`@framework(...)` マーカーは信頼境界を透明に記録するため、監査者（または [`verification/external/`](https://github.com/verum-lang/verum/blob/main/verification/external/) 配下の外部証明成果物）は `verum audit --framework-axioms` および `verum audit --foundation-profiles` を通じてすべての基盤横断コミットメントをレビューできます。

## 7. コーパスを閉じる cog ごとの規律 {#7-per-cog-discipline-that-closes-the-corpus}

いくつかの cog 単位 ATS-V 注釈は、cog ごとの事実を宣言しているにもかかわらず、コーパス検査にとって不可欠な（load-bearing）役割を果たします。

| cog 単位の宣言 | それを消費するコーパス閉包 |
|---|---|
| `composes_with: [...]` | `NoCircularDependencies` のグラフ辺 + 推移的ピアウォーカー |
| `foundation: F` | `FoundationConsistency` のペアごと検査 + `AP-019` |
| `stratum: S` | `NoLAbsClaim` フィルタ（`LAbs` を拒否） |
| `requires: [...]` / `exposes: [...]` | `CapabilityClosure` の提供側／要求側ペアリング |
| `lifecycle: L` | `AP-024` 推移的ライフサイクル退行チェーン解析 |

これが ATS-V のレバレッジです。cog ごとのすべての主張がコーパスレベルの不変条件へと直接流れ込みます。個々の cog は自身のローカルな `ModuleShape` のみを宣言し、コーパス検査器がレジストリから cog 横断の性質を導出します。

## 8. `@arch_module` との合成 {#8-composition-with-archmodule}

マルチ cog コーパス内の各 cog は `@arch_module(...)` によって cog 単位の意図を宣言し、コーパスルートは `@arch_corpus(...)` によって cog 横断規律を宣言します。両者は*集約（aggregation）*によって合成されます。

```verum
// cog ごと（コーパス内のすべての cog に 1 つずつ付与）
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LCls,
    lifecycle:  Lifecycle.Definition,
    exposes:    [Capability.Read(ResourceTag.Database("postgres"))],
    requires:   [],
)
module my_app.persistence.users;

// コーパスルート（バイナリ／ライブラリごとに 1 つ）
@arch_corpus(
    invariants: [
        CorpusInvariant.NoCircularDependencies,
        CorpusInvariant.FoundationConsistency,
        CorpusInvariant.NoLAbsClaim,
        CorpusInvariant.CapabilityClosure,
    ],
)
module my_app.root;
```

コンパイル中、ATS-V フェーズはモジュールごとに `verum_kernel::arch_phase::run_arch_phase_one_with(...)` を実行し、安定した `ATS-V-AP-NNN` コードを持つ `AntiPatternViolation` 診断を生成します。カーネルコーパスレベルでは、`verum_kernel::arch_corpus::verify_corpus(...)`（`verum audit --arch-discharges` 配下の `arch_probe` およびカーネルユニットテストで実行されます）が形状レジストリに対して 4 つの `CorpusInvariant` 検査すべてを評価し、不変条件タグ（`"no_circular_dependencies"`、`"foundation_consistency"`、`"no_l_abs_claim"`、または `"capability_closure"`）を持つ構造化された `CorpusViolation` レコードを発行します。

## 9. 監査バンドル統合 {#9-audit-bundle-integration}

cog 単位の検査と cog 横断の検査はいずれも `verum audit` を通じて表面化されます。

- **`verum audit --arch-corpus`** は注釈付きのすべての `.vr` ファイルを走査し、解決済み `mount` 辺を `composes_graph` に集約し、マウント済みピア、ピアのティア／基盤／ライフサイクル、および推移的ピア解決を伴ってアンチパターン検査器を実行し（`verify_corpus` の呼び出しや、未接続の本体走査フィールドの設定は行いません）、`target/audit-reports/arch-corpus.json` に書き出します。
- **`verum audit --arch-discharges`** は 20 個の ATS-V カーネル証明履行組み込み（`arch_probe` 経由で `verify_corpus` を実行する `kernel_arch_corpus_verify` を含む）をディスパッチし、`target/audit-reports/arch-discharges.json` に書き出します。
- **`verum audit --bundle`** は監査ゲートスイートを実行し、実行に紐づいた診断を `target/audit-reports/bundle.json` に記録します。

クリーンな `CorpusReport`（`corpus_report_is_load_bearing(r) == true`）と `verum audit --arch-corpus` での違反ゼロにより、検査対象の cog 横断アーキテクチャ特性が確立されます。

## 10. 自己適用 — コーパスは自身を型付けする {#10-self-application-the-corpus-types-itself}

cog `core.architecture.corpus` *自身*が `@arch_module(foundation: Foundation.ZfcTwoInacc, stratum: MsfsStratum.LFnd, lifecycle: Lifecycle.Definition)` を宣言しています。コーパス検査器を含むコーパスは、コーパス検査器によって検査されます。これが[自己適用（self-application）](../self-application.md)の規律であり、ATS-V はユーザーコードに提供するものと同じ仕組みによって自身の実装を型付けします。4 つの正準不変条件は、あらゆるユーザー cog と同様に `core.architecture.corpus` にも適用されます。

- **`NoCircularDependencies`** — `core.architecture.corpus` は、推移的に自身を再インポートするものとは一切合成しません。
- **`FoundationConsistency`** — `core.architecture.corpus` の推移的ピアはすべて `ZfcTwoInacc` を使用します。
- **`NoLAbsClaim`** — `core.architecture.corpus` は `LAbs` ではなく `LFnd` を宣言しています。
- **`CapabilityClosure`** — `core.architecture.corpus` は未提供のケイパビリティを一切要求しません。

## 11. 相互参照 {#11-cross-reference}

- [アンチパターンカタログ概要](../anti-patterns/overview.md)
- [Capability プリミティブ — AT-1 オントロジー](./capability.md)
- [クロスサイドピンテスト](../cross-side-pin.md)
- [運用サーフェス（Operationalisation surface）](../operationalisation.md)
- [自己適用](../self-application.md)
- [敵対的脅威モデリング](../red-team.md)
