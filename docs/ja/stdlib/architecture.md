---
sidebar_position: 4
title: architecture
description: "ATS-V アーキテクチャ型システムライブラリ — 正準プリミティブ、スマートコンストラクタ、CVE 仕様型、46 パターンのアンチパターンカタログ、MTAC、反実仮想、随伴、米田、合成、コーパス、ケーパビリティオントロジー、およびフェーズオーケストレーション。"
status: partial
status_detail: "core-tests/architecture の全 11 サブモジュールスイート（types、parse、capability_ontology、anti_patterns、mtac、counterfactual、adjunction、yoneda、composition、corpus、および phase）にわたってインタプリタ適合性テストが合格しています。カーネル放電ブリッジおよびネイティブ AOT パリティは個別に追跡されています。"
locale: "ja"
canonicalId: "stdlib/architecture"
canonicalSha256: "d2b13755a638b494"
slug: "/ja/docs/stdlib/architecture"
---

# `core.architecture` — ATS-V アーキテクチャ型システム {#core-architecture-ats-v-architectural-type-system}

`core.architecture` は **Architectural Type System（ATS-V）** の Verum ネイティブ側ライブラリです。`crates/verum_kernel/tests/k_arch_v_alignment.rs` の両側整合性テストスイートによってドリフトから保護された状態で、`crates/verum_kernel/src/arch*.rs` の証明カーネル側プリミティブを鏡映しています。

- **Ring レイヤー:** `core/rings.toml` の Ring 5（`domain`）。
- **マウントパス:** `core.architecture`（`types`、`capability_ontology`、`anti_patterns`、`mtac`、`counterfactual`、`adjunction`、`yoneda`、`composition`、`corpus`、`phase`、および `parse` から型、純粋ヘルパー、およびカーネル放電ブリッジを再エクスポート）。
- **`core.architecture` と代替手段の使い分け:** cog レベルのアーキテクチャ境界、ケーパビリティ、基礎理論（foundation）、ライフサイクル、およびリファクタリング不変条件を宣言・検査するには `@arch_module(...)` および `core.architecture` を使用してください。実行時依存性注入には [`core.context`](./context.md) を、証明証明書およびタクティク放電には [`core.proof`](./proof.md) を使用してください。

## 発明より再利用の規律 {#reuse-over-invention-discipline}

ATS-V は独立した別の型システムや新しい文法生成規則を導入せず、既存の 3 つの Verum 機構の上に構築されています。

1. **1 つの型付き属性** — `@arch_module(...)` — `grammar/verum.ebnf` の標準的な属性引数構文でパースされます。
2. **本ライブラリ** — カーネル側プリミティブを鏡映する通常の Verum 直和型、レコード、および純粋関数。
3. **カーネル放電ブリッジ** — `core.verify.separation_soundness` や `core.verify.codegen_soundness` と同じパターンに従い、決定不能な静的解析を証明カーネルへ結び付ける `@kernel_discharge("<intrinsic>")` 公理。

サブストラクチュラルな使用規律（`Linear`、`Affine`、`Relevant`、`Unrestricted`）は、`Capability` バリアントを重複させるのではなく、束縛箇所に `@quantity(...)` を介して直交的に付与されます。

## ATS-V サブモジュールの選び方 {#choosing-an-atsv-submodule}

| 用途 | 使用するモジュール | 主なサーフェス |
| --- | --- | --- |
| モジュールのケーパビリティ、境界、ティア、階層、およびライフサイクルを宣言する | `core.architecture.types`、`core.architecture.parse` | `Capability`、`capability_*`、`Boundary`、`Foundation`、`Tier`、`MsfsStratum`、`Lifecycle`、`arch_module_canonical_fields`、`ArchParseError` |
| カスタムケーパビリティを登録する、または 46 パターンのアンチパターンカタログを検査する | `core.architecture.capability_ontology`、`core.architecture.anti_patterns` | `CapabilityRegistration`、`ATS_V_CANONICAL_CAPABILITIES`、`AntiPatternCode`、`AntiPatternViolation`、`anti_pattern_code_str` |
| アーキテクチャの進化、反実仮想のトレードオフ、および随伴リファクタリングをモデル化する | `core.architecture.mtac`、`core.architecture.counterfactual`、`core.architecture.adjunction` | `ArchEvolution`、`ModalAssertion`、`CounterfactualReport`、`Refactoring`、`AdjunctionVerdict`、`RefactoringChain` |
| 5 観測者米田同値、型付き `A ⊗ B` 合成、およびコーパス不変条件を検証する | `core.architecture.yoneda`、`core.architecture.composition`、`core.architecture.corpus`、`core.architecture.phase` | `YonedaVerdict`、`CompositionResult`、`CorpusInvariant`、`CorpusReport`、`ArchPhaseReport` |
| 実行時依存性注入または形式的な証明証明書の放電 | [`core.context`](./context.md)、[`core.proof`](./proof.md) | `context` / `provide` / `using [...]`、`ProofCertificate` |

## クイックスタート {#quick-start}

```verum
@arch_module(
    exposes: [Capability.Network(NetProtocol.Http2, NetDirection.Inbound)],
    requires: [Capability.Persist(PersistenceMedium.DatabaseMedium("postgres/main"))],
    at_tier: Tier.Aot,
    foundation: Foundation.ZfcTwoInacc,
    stratum: MsfsStratum.LFnd,
    lifecycle: Lifecycle.Definition
)
module example.order_gateway;

mount core.architecture.types.{
    Foundation,
    Lifecycle,
    MsfsStratum,
    capability_http2_inbound,
    capability_persist_database,
    capability_tag,
    foundation_directly_subsumed_by,
    lifecycle_rank,
    stratum_is_admissible,
};
mount core.architecture.anti_patterns.{AntiPatternCode, anti_pattern_code_str};

fn main() {
    let ingress = capability_http2_inbound();
    let db = capability_persist_database("postgres/main");
    assert_eq(capability_tag(ingress), "network");
    assert_eq(capability_tag(db), "persist");
    assert(stratum_is_admissible(MsfsStratum.LFnd));
    assert(!stratum_is_admissible(MsfsStratum.LAbs));
    assert(foundation_directly_subsumed_by(Foundation.Mltt, Foundation.Cic));
    assert(lifecycle_rank(Lifecycle.Theorem("v1")) > lifecycle_rank(Lifecycle.Definition));
    assert_eq(anti_pattern_code_str(AntiPatternCode.CapabilityEscalation), "ATS-V-AP-001");
    print("architecture invariants ok\n");
}
```

## モジュール宣言、属性構文、およびカバレッジ {#module-declarations-attribute-syntax-and-coverage}

### 強制スコープ {#enforcement-scope}

- **標準ライブラリカバレッジゲート:** `core/` 全体にわたる `@arch_module(...)` アテステーションカバレッジは完全であり、`module core;` または `module core.<path>;` ファイルヘッダを持つすべての `.vr` ファイルは有効にパースされた単一の `@arch_module(...)` モジュール境界を宣言しており、これは `crates/verum_kernel/tests/k_arch_v_alignment.rs` の両側整合性テスト `pin_universal_arch_module_coverage_in_core` によって継続的に強制されています。
- **除外または拒否されるもの:** `module core...;` ヘッダを持たないファイルは、その標準ライブラリカバレッジゲートでは検査されません。`@arch_module` に言及するコメント、関数に付与された属性、およびインライン子モジュールに付与された属性はファイルレベルの宣言とはみなされません。同一モジュール境界に対する重複した `@arch_module(...)` 属性、または 1 つの属性内でのフィールド名の重複は、重複宣言として拒否されます。
- **未アノテーションのユーザーモジュール:** コンパイル時、`@arch_module(...)` 宣言を持たないモジュールには `shape_default_for_unannotated()` が付与され、ソフトモード（`strict: false`）で空虚にチェックをパスします。
- **チェックの範囲:** カバレッジゲートは属性の存在と引数構文を検証するものであり、モジュールのアーキテクチャ解析における機能的正しさや完全性を保証するものではありません。

### 属性引数構文（`:` 対 `=`） {#attribute-argument-syntax-vs}

規範的な `@arch_module(...)` 構文はコロン区切りの名前付き引数（`field: value`）を使用します。

```verum
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum: MsfsStratum.LFnd,
    lifecycle: Lifecycle.Definition
)
module core.architecture.types;
```

カーネルの属性パーサ（`crates/verum_kernel/src/arch_parse.rs`）は、次のようなイコール区切りの名前付き引数（`field = value`）も受け付けます。

```verum
@arch_module(lifecycle = Lifecycle.Definition)
module core.sys.windows.winerror;
```

どちらの形式も同じ 13 フィールドのパーサディスパッチにマッピングされます。フィールド名のない位置引数は常に `ArchParseError.InvalidValue` で拒否されます。

### 作者の意図と `Lifecycle.Definition` {#authored-intent-and-lifecycle-definition}

`Lifecycle.Definition` は証明済みの定理ではなく定義であることを識別します。カバレッジを満たすためだけに定理ラベル、保存不変条件、または証明証人を追加しないでください。モジュールが実際に提供する制約と根拠のみを記述してください。特に、`requires` または `exposes` フィールドを省略すると `ModuleShape.capability_fields`（`CapabilityFieldPresence`）に `false` が記録されて作者による制約は課されませんが、明示的な空リスト（`requires: []`）を指定すると `true` が記録され、そのサーフェスが空であることが制約されます。

宣言は依然として、コンパイラの解決済み操作、利用可能な解析入力、および独立してチェックされた任意の根拠と併せて解釈されなければなりません。宣言、推論された依存関係、および証明義務のそれぞれの役割については、[推論されたアーキテクチャと固定されたアーキテクチャ](../architecture-types/ats-v2-direction.md)を参照してください。

## モジュール一覧 {#module-roster}

| ファイル | 役割 |
| --- | --- |
| `types.vr` | 正準プリミティブ（`Capability`、`Boundary`、`Lifecycle`、`Foundation`、`Tier`、`MsfsStratum`、`VerifyStrategy`、`CveClosure`、`CveAxisMode`、`ModuleShape`、`CapabilityFieldPresence`、`CapabilitySchema`、`ShapeDeclarations`）、`capability_*` スマートコンストラクタ、CVE 仕様型、および純粋ヘルパー |
| `parse.vr` | `@arch_module(...)` パースエラー型（`ArchParseError`）および 13 フィールドの正準一覧（`arch_module_canonical_fields`） |
| `capability_ontology.vr` | カスタムケーパビリティレジストリ（`CapabilityRegistration`、`ATS_V_CANONICAL_CAPABILITIES`） |
| `anti_patterns.vr` | 46 パターンカタログ（`AntiPatternCode`、`AntiPatternViolation`、`Severity`、`DiagnosticContext`）、純粋一覧ヘルパー、およびカーネル放電ブリッジ |
| `mtac.vr` | 様相時相アーキテクチャ計算（`TimePoint`、`Decision`、`DecisionOption`、`Observer`、`ArchProposition`、`ModalAssertion`、`ArchEvolution`、`ComplexityClass`、`Reversibility`、`CounterfactualPair`、`AdjunctionWitness`） |
| `counterfactual.vr` | 非破壊的な反実仮想推論（`ArchMetric`、`MetricValue`、`InvariantStatus`、`MetricComparison`、`InvariantEvaluation`、`CounterfactualReport`） |
| `adjunction.vr` | リファクタリング随伴解析器（`CanonicalAdjunction`、`RefactoringDirection`、`Refactoring`、`AdjunctionVerdict`、`PreservedCoverage`、`GainedCoverage`、`AdjunctionAnalysis`、`RefactoringChain`、`ChainAnalysis`） |
| `yoneda.vr` | 米田同値チェッカー（`ShapeObservation`、`AgreementStatus`、`ObserverAgreement`、`YonedaVerdict`） |
| `composition.vr` | 型付き `A ⊗ B` 合成（`CompositionResult`）および結合律ブリッジ |
| `corpus.vr` | cog 間不変条件（`CorpusInvariant`、`CorpusViolation`、`CorpusReport`） |
| `phase.vr` | コンパイルフェーズオーケストレータサーフェス（`ModuleArchResult`、`ArchPhaseReport`、`CompositionStep`、`CompositionVerificationReport`） |
| `mod.vr` | アンブレラモジュールルートおよび再エクスポート |

## 正準 `@arch_module` フィールドおよびパーサエラー（`parse.vr`） {#canonical-archmodule-fields-and-parser-errors-parse-vr}

`arch_module_canonical_fields()` は、`arch_module_field_count_invariant()` によって固定された、`@arch_module(...)` 内で受け付けられる正確な 13 個のフィールド名を返します。

| フィールド | 受け付ける値の形状 | 意味 |
| --- | --- | --- |
| `exposes` | `List<Capability>` | モジュールによって外部へ公開されるケーパビリティ |
| `requires` | `List<Capability>` | ピアモジュールから要求されるケーパビリティ |
| `preserves` | `List<BoundaryInvariant>` | 内部呼び出しを跨いで遵守される境界不変条件 |
| `consumes` | `List<Text>` | `<resource_kind>/<positive_int> <unit>` 形式の線形／アフィンリソース予算（`bytes`、`ops`、`ms`、または `ns`） |
| `at_tier` | `Tier` | 許可される実行ティア（`Interp`、`Aot`、`Gpu`、`Check`、または `MultiTier([...])`） |
| `foundation` | `Foundation` | メタ理論的基礎プロファイル（デフォルトは `Foundation.ZfcTwoInacc`） |
| `stratum` | `MsfsStratum` | MSFS モジュライ空間における位置（デフォルトは `MsfsStratum.LFnd`、`LAbs` は禁止） |
| `lifecycle` | `Lifecycle` | 認識論的成熟段階 |
| `cve_closure_C` | `Text` | 構成的証人パス（`CveClosure` の K/C 軸） |
| `cve_closure_V_strategy` | `VerifyStrategy` | 検証ラダーステップ（`CveClosure` の V 軸） |
| `cve_closure_E` | `Text` | 実行可能エントリポイントまたは監査コマンド（`CveClosure` の E 軸） |
| `composes_with` | `List<Text>` | この cog と合成されるピアモジュールパス |
| `strict` | `Bool` | 厳格モードトグル（`true` は欠落した CVE 閉包およびソフト警告をハードエラーにする） |

### `ArchParseError` {#archparseerror}

`core.architecture.parse` は、`Display`、`Debug`、`PartialEq`、および `Eq` を実装する 5 バリアントの `ArchParseError` 列挙型とともに、`arch_parse_error_tag(e: ArchParseError) -> Text` を公開します：

| バリアント | `arch_parse_error_tag` | 発生条件 |
| --- | --- | --- |
| `UnknownField { name: Text, suggestion: Maybe<Text> }` | `"unknown_field"` | フィールド名が 13 フィールド一覧の範囲外（利用可能な場合は近い綴りの提案を含む） |
| `InvalidValue { field: Text, expected: Text }` | `"invalid_value"` | 引数値の AST 形状が誤っているか、位置引数として渡された |
| `MissingRequired { field: Text }` | `"missing_required"` | 厳格モードで必須フィールドが省略された |
| `UnknownVariant { kind: Text, value: Text }` | `"unknown_variant"` | `ResourceTag`、`ExecTarget`、`PrivilegeRealm`、`Tier` などに対する未認識のバリアント名 |
| `NotAnArchModuleAttribute` | `"not_an_arch_module_attribute"` | パーサに渡された式が `@arch_module(...)` 呼び出しではない |

カーネル側（`crates/verum_kernel/src/arch_parse.rs`）では、重複した `@arch_module` 属性または単一属性内の重複フィールド名も重複宣言エラーとして追加で拒否されます。

## 正準プリミティブとスマートコンストラクタ（`types.vr`） {#canonical-primitives-and-smart-constructors-types-vr}

### ケーパビリティとタグファミリー {#capabilities-and-tag-families}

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
    | CustomCapability(Text);
```

補助タグ型：

- `ResourceTag`: `Database(Text)`、`File(Text)`、`Memory(Text)`、`Config(Text)`、`Logger`、`Random`、`CustomResource(Text)`。
- `ExecTarget`: `Ffi(Text, Text)`、`Syscall(Int)`、`Program(Text)`、`CustomTarget(Text)`。
- `PrivilegeRealm`: `Admin`、`Root`、`Audit`、`CustomRealm(Text)`。
- `TaskLifetime`: `ScopedToParent`、`Detached`、`Deadlined(Int)`。
- `ExpirationPolicy`: `AtUnixTime(Int)`、`AfterDuration(Int)`（ミリ秒）、`OnEvent(Text)`。ヘルパー `expiration_after_duration(d: &core.time.duration.Duration) -> ExpirationPolicy` および `expiration_at_seconds(unix_seconds: Int) -> ExpirationPolicy` を備えます。
- `PersistenceMedium`: `Disk(Text)`、`DatabaseMedium(Text)`、`DistributedLog(Text)`。
- `NetProtocol`: `Tcp`、`Udp`、`Unix`、`Tls`、`Quic`、`Http`、`Http2`、`Http3`、`Grpc`、`WebSocket`、`Mqtt`、`Amqp`。
- `NetDirection`: `Inbound`、`Outbound`、`Bidirectional`。
- `CapabilitySchema { description: Text, transfers_privilege: Bool, subsumed_by: List<Text> }`。保守的フォールバック `capability_schema_inferred_default()` を備えます。

#### `Capability` スマートコンストラクタ（`capability_*`） {#capability-smart-constructors-capability}

| コンストラクタ | シグネチャ | 等価な `Capability` 値 |
| --- | --- | --- |
| `capability_time_bounded` | `fn(d: &core.time.duration.Duration) -> Capability` | `Capability.TimeBound(ExpirationPolicy.AfterDuration(d.as_millis()))` |
| `capability_spawn_structured` | `fn() -> Capability` | `Capability.Spawn(TaskLifetime.ScopedToParent)` |
| `capability_spawn_detached` | `fn() -> Capability` | `Capability.Spawn(TaskLifetime.Detached)` |
| `capability_spawn_deadlined` | `fn(d: &core.time.duration.Duration) -> Capability` | `Capability.Spawn(TaskLifetime.Deadlined(d.as_millis()))` |
| `capability_persist_database` | `fn(connection_tag: Text) -> Capability` | `Capability.Persist(PersistenceMedium.DatabaseMedium(connection_tag))` |
| `capability_persist_disk` | `fn(path: Text) -> Capability` | `Capability.Persist(PersistenceMedium.Disk(path))` |
| `capability_persist_log` | `fn(topic: Text) -> Capability` | `Capability.Persist(PersistenceMedium.DistributedLog(topic))` |
| `capability_http_inbound` | `fn() -> Capability` | `Capability.Network(NetProtocol.Http, NetDirection.Inbound)` |
| `capability_http2_inbound` | `fn() -> Capability` | `Capability.Network(NetProtocol.Http2, NetDirection.Inbound)` |
| `capability_http3_inbound` | `fn() -> Capability` | `Capability.Network(NetProtocol.Http3, NetDirection.Inbound)` |
| `capability_http_outbound` | `fn() -> Capability` | `Capability.Network(NetProtocol.Http, NetDirection.Outbound)` |
| `capability_grpc_inbound` | `fn() -> Capability` | `Capability.Network(NetProtocol.Grpc, NetDirection.Inbound)` |
| `capability_websocket_inbound` | `fn() -> Capability` | `Capability.Network(NetProtocol.WebSocket, NetDirection.Inbound)` |

### 境界、基礎理論、ティア、階層、およびライフサイクル {#boundaries-foundations-tiers-strata-and-lifecycles}

```verum
public type Boundary is {
    messages_in:        List<MessageType>,
    messages_out:       List<MessageType>,
    capability_handoff: List<Capability>,
    invariants:         List<BoundaryInvariant>,
    wire_encoding:      WireEncoding,
    physical_layer:     BoundaryPhysicalLayer,
};

public type Foundation is
    | ZfcTwoInacc
    | Hott
    | Cubical
    | Cic
    | Mltt
    | Eff
    | CustomFoundation(Text, Text);

public type Tier is
    | Interp
    | Aot
    | Gpu
    | Check
    | MultiTier(List<Tier>);

public type MsfsStratum is
    | LFnd
    | LCls
    | LClsTop
    | LAbs;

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

- **境界ヘルパー型:** `MessageType`（`TypedMessage(Text, Text)`、`CapabilityTransfer(Text)`、`ControlFrame(Text)`、`RawMessage`）、`BoundaryInvariant`（`AllOrNothing`、`DeterministicSerialisation`、`AuthenticatedFirst`、`BackpressureHonoured`、`CustomInvariant(Text)`）、`WireEncoding`（`VerumNative`、`ProtoBuf(Text)`、`JsonEncoding(Text)`、`MsgPack`、`RawBytes`）、および `BoundaryPhysicalLayer`（`Intracrate`、`Intracess`、`Ipc`、`NetworkLayer`）。
- **基礎理論の包摂（`foundation_directly_subsumed_by`）:** すべての非カスタムバリアント上で反射的であり、さらにブリッジなしの 2 つの正準包含関係 — `Mltt` から `Cic` へ、および `Hott` から `Cubical` へ — が成り立ちます。パラダイムを跨ぐペア（`ZfcTwoInacc` と `Hott` など）には明示的な `@framework(bridge_corpus, ...)` が必要です。標準 Verum（`ZfcTwoInacc`）で実装されたコードに `Foundation.Hott` または `Foundation.Cubical` をタグ付けすると `FoundationForgery`（`ATS-V-AP-023`）が発生します。
- **ティア互換性（`tier_compatible_with`）:** `Interp`、`Aot`、および `Gpu` 上で反射的であり、`MultiTier` に対して集合所属判定を行います。`Tier.Check`（型検査のみ）はすべての実行可能ティアと非互換です。
- **階層許容性（`stratum_is_admissible`）:** `LFnd`、`LCls`、および `LClsTop` に対して `true`、`LAbs` に対してのみ `false` です（`LAbs` の主張は `ATS-V-AP-011` を引き起こします）。
- **ライフサイクル順位半順序（`lifecycle_rank` および `lifecycle_cve_glyph`）:**
  `Theorem`（ランク 6、`"T"`）`>` `Definition` / `Conditional`（ランク 5、`"D"` / `"C"`）`>` `Postulate`（ランク 4、`"P"`）`>` `Plan`（ランク 3、`"Plan"`）`>` `Hypothesis`（ランク 2、`"H"`）`>` `Interpretation`（ランク 1、`"I"`、成熟コーパスでは `lifecycle_is_mature_corpus_forbidden` により拒否）`>` `Retracted` / `Obsolete`（ランク 0、`"✗"` / `"O"`）。
- **CVE 閉包（`VerifyStrategy`、`CveClosure`、`CveAxisMode`）:** `VerifyStrategy` は `verify_strategy_rank` を介して `Runtime` (0) から `Static`、`Fast`、`Formal`、`Proof`、`Thorough`、`Reliable`、`Certified`、`Synthesize` (8) までの 9 つの戦略を順序付けます。`cve_closure_degree(cve)` は設定された軸の数（`0..=3`）を数え、`cve_closure_is_fully_closed(cve)` は 3 軸すべてが設定されている場合に限り成り立ちます。`CveAxisMode`（`Positive`、`Partial`、`Absent`）および `seven_configurations_closure_witness(c, v, e)` は、27 セルの構成空間内のすべての三つ組をその正準な生産的ライフサイクルグリフ（`"[T]"`、`"[C]"`、`"[H]"`、または `"[I]"`）にマッピングします。

### `ModuleShape` と純粋健全性ピン {#moduleshape-and-pure-soundness-pins}

`ModuleShape` は `@arch_module(...)` から構築される集約フィンガープリントです（`exposes`、`requires`、`capability_fields: CapabilityFieldPresence`、`preserves`、`consumes`、`at_tier`、`foundation`、`stratum`、`cve_closure`、`lifecycle`、`composes_with`、`strict`、および `declarations: Maybe<ShapeDeclarations>`）。純粋タグヘルパー（`tier_tag`、`stratum_tag`、`foundation_tag`、`lifecycle_tag`、`verify_strategy_tag`、`capability_tag`、`cve_axis_mode_tag`）および決定可能な不変条件ピン（`lifecycle_rank_strict_order_holds`、`stratum_l_abs_unique_inadmissible`、`foundation_canonical_inclusions_hold`、`tier_check_runs_nothing`、`seven_configurations_closure_exhaustive`）は、カーネルへ越境することなく Verum 内で直接実行されます。

## CVE 仕様型（`types.vr`） {#cve-specification-types-types-vr}

`core.architecture.types` は、`ShapeDeclarations`（`shape_declarations_empty()` で空構築）内に任意にパッケージ化される CVE アーキテクチャ法則プリミティブを運用化します。

| 型 | バリアント / フィールド | 純粋ヘルパーとセマンティクス |
| --- | --- | --- |
| `ExecutabilitySense` | `StructuralReadiness` \| `CurrentExecution` \| `PostFactumChronicle` | `executability_sense_tag`、`executability_sense_is_canonical_e`、`executability_sense_canonical_unique`。`StructuralReadiness` のみが CVE-E 軸の正準な内容です。 |
| `CognitiveSubstrate` | `AnalyticDecompositional` \| `HolisticRelational` \| `ActionCentric` \| `TraditionTransmitting` | `cognitive_substrate_tag`、`cognitive_substrate_default`（`AnalyticDecompositional`）、`cognitive_substrate_default_is_analytic`。明示的開示のない厳格モードの `[T]` cog は `ATS-V-AP-038` を引き起こします。 |
| `FormalAnchoring` | `CurryHowardLawvere` \| `AutomataTheory` \| `ControlTheory` \| `DistributedProtocols` \| `FunctionalSystems` \| `InstitutionalDesign` \| `CustomAnchoring(Text)` | `formal_anchoring_tag`、`formal_anchoring_default`（`CurryHowardLawvere`）、`formal_anchoring_default_is_chl`。アンカリングなしの非 CHL 主張は `ATS-V-AP-039` を引き起こします。 |
| `CveThresholdK` | `FullWitness` \| `TypedSchema` \| `ReferenceImplBounded` | `cve_threshold_k_tag` — 十分な構成軸しきい値 |
| `CveThresholdV` | `FullFormalProof` \| `TypecheckPlusTests` \| `NamedCertification` | `cve_threshold_v_tag` — 十分な検証軸しきい値 |
| `CveThresholdE` | `StructurallyReady` \| `DeployedInOneEnv` \| `FunctorialOnly` | `cve_threshold_e_tag` — 十分な構造的準備性しきい値 |
| `Purpose` | `{ role: Text, k_min: CveThresholdK, v_min: CveThresholdV, e_min: CveThresholdE }` | `purpose_default()`、`purpose_default_is_complete()`。しきい値が満たされた時点で厳格監査を終了します。厳格モードで省略すると `ATS-V-AP-037`（`BoundlessAudit`）を引き起こします。 |
| `DefectKind` | `FalseRejection` \| `FalseAcceptance` \| `InterLayerLeak` \| `OtherDefect(Text)` | `defect_kind_tag` |
| `Resolution` | `L4Revision` \| `L2Refinement` \| `OtherResolution(Text)` | `resolution_tag`（`L4Revision` はアーキテクチャ法則を改訂し、`L2Refinement` は方法論を洗練します） |
| `ArchitecturalDefect` | `{ short_name, arch_version, submitted_on, submitter, kind, witness_artefact, application_context, observed_result, expected_result, proposed_resolution }` | アーキテクチャ自体に対して提出された欠陥の構造化来歴レコード |
| `FixpointClass` | `{ category: FixpointCategory, endomorphism_class: EndomorphismClass, theorem: FixpointTheorem }` | スマートコンストラクタ `fixpoint_class_banach()`、`fixpoint_class_tarski()`、`fixpoint_class_adamek()`、`fixpoint_class_custom_fixpoint(citation)`、`fixpoint_class_tag`、`fixpoint_class_is_canonical`、`fixpoint_class_tags_distinct`、`fixpoint_class_canonical_triples` を備えた普遍性不動点分類器 |
| `SelfReferenceWitness` | `{ operator: Text, fixed_point: Text, fixpoint_class: FixpointClass }` | 自己参照的なモジュール形状を `(T_X, Fix(T_X))` として再分節化します。自己参照形状における欠如は `ATS-V-AP-040`（`SelfReferenceWithoutOperator`）を引き起こします。テストプレースホルダー：`self_reference_witness_unspecified()`。 |

`FixpointCategory` にはバリアント `CompleteMetricSpace`、`CompleteLattice`、`CocompleteCategory`、および `CustomCategory(Text)` があり、`EndomorphismClass` には `Contracting`、`Monotone`、`ContinuousFunctor`、および `CustomEndomorphismClass(Text)` があり、`FixpointTheorem` には `Banach`、`Tarski`、`Adamek`、および `Custom(Text)` があります。

## カスタムケーパビリティオントロジー（`capability_ontology.vr`） {#custom-capability-ontology-capabilityontology-vr}

`@arch_module(...)` 宣言で使用されるすべての `Capability.CustomCapability(name)` は、`ATS_V_CANONICAL_CAPABILITIES`（またはコーパス拡張レジストリ）に登録されていなければなりません。未登録のカスタム名はケーパビリティオントロジーチェックに失敗するため、cog がインラインで特権タグを偽造することはできません。

```verum
public type CapabilityRegistration is {
    name:                Text,
    description:         Text,
    transfers_privilege: Bool,
    deprecation:         Maybe<Text>,
};
```

### `ATS_V_CANONICAL_CAPABILITIES` {#atsvcanonicalcapabilities}

| `name` | `transfers_privilege` | 説明 |
| --- | --- | --- |
| `"logger"` | `false` | ログレコードを出力するための構造化ロギングシンク |
| `"metrics"` | `false` | カウンタ、ゲージ、およびヒストグラム用のメトリクスエミッタ |
| `"tracing"` | `false` | 分散トレーシングスパンエミッタ |
| `"config_read"` | `false` | 設定ストアへの読み取り専用アクセス |
| `"config_admin"` | `true` | 管理者レベルの設定変更 |
| `"supervisor_spawn"` | `false` | 構造化スーパービジョンツリー内で子タスクをスポーンする |
| `"kernel_intrinsic"` | `true` | `@kernel_discharge` を介してカーネル組み込み関数を呼び出す |

すべての正準エントリは現在 `deprecation: Maybe.None` を保持しています。

## アンチパターン一覧（`anti_patterns.vr`） {#anti-pattern-roster-antipatterns-vr}

`AntiPatternCode` は 5 つのバンドにわたる 46 個の正準アンチパターンを列挙し、それぞれが `anti_pattern_code_str` によって安定した `ATS-V-AP-NNN` コードに、`anti_pattern_name` によって短い識別子にマッピングされます。`anti_pattern_full_roster()` は 46 個のエントリすべてを返し（`anti_pattern_roster_size_invariant()` によって固定）、`anti_pattern_is_proof_honesty` は証明誠実性バンドを識別します。

| バンド | コード | 代表的なパターン |
| --- | --- | --- |
| ケーパビリティと合成コア | `ATS-V-AP-001`..`010` | `CapabilityEscalation`、`CapabilityLeak`、`DependencyCycle`、`TierMixing`、`FoundationDrift`、`RegisterMixing`、`TxStraddling`、`ResourceStraddling`、`LifecycleRegression`、`CveIncomplete` |
| 境界、ライフサイクル、オントロジー拡張 | `ATS-V-AP-011`..`026` | `AbsoluteBoundaryAttempt`、`InvariantViolation`、`DanglingMessageType`、`UnauthenticatedCrossing`、`DeterministicViolation`、`CapabilityDuplication`、`OrphanCapability`、`MissingHandoff`、`FoundationDowngrade`、`TimeBoundLeakage`、`PersistenceMismatch`、`CapabilityLaundering`、`FoundationForgery`、`TransitiveLifecycleRegression`、`DeclarationDrift`、`FoundationContentMismatch` |
| MTAC 様相時相アーム | `ATS-V-AP-027`..`032` | `TemporalInconsistency`、`CounterfactualBrittleness`、`MissedAdjoint`、`UniversalPropertyViolation`、`PhantomEvolution`、`YonedaInequivalentRefactor` |
| CVE 分節化衛生バンド | `ATS-V-AP-033`..`040` | `RetractedCitationUse`、`HypothesisWithoutMaturationPlan`、`InterpretationInMatureCorpus`、`ObserverImpersonation`、`BoundlessAudit`、`ImplicitSubstrate`、`AnchoringOverextension`、`SelfReferenceWithoutOperator` |
| 証明誠実性と報酬ハッキング対策バンド | `ATS-V-AP-041`..`046` | `VacuousContract`、`SilentAdmitLeak`、`BareBoolWitnessField`、`MissingNonVacuityWitness`、`UncertifiedBuiltinOrAxiom`、`MissingNegativeControl` |

各 `AntiPatternViolation` は `code`、`severity: Severity`（`Error`、`Warning`、または `Hint`、`severity_tag` によりタグ付け）、`summary`、`human_message`、および `auto_fix_suggestion: Maybe<Text>` を保持します。`DiagnosticContext` は `cog_name` および `parent_module: Maybe<Text>` を提供します（デフォルトは `diagnostic_context_default()`）。

## 様相時相アーキテクチャ計算（`mtac.vr`） {#modal-temporal-architectural-calculus-mtac-vr}

MTAC は `TimePoint`（`Past(Int)`、`Now`、`Future(Int)`、`Counterfactual(Text)`）、`Decision` / `DecisionOption`、`Observer`（`EndUser`、`PeerCog`、`Stakeholder`、`Auditor`、`Adversary`）、`ArchProposition`（`HasCapability(Text)`、`FoundationStable`、`PublicApiUnchanged`、`CustomProposition(Text)`）、`ModalAssertion`、`ArchEvolution`（`ComplexityClass`、`Reversibility`）、`CounterfactualPair`、および `AdjunctionWitness` を用いて、時間・決定・観測者からモジュール形状への関手としてアーキテクチャをモデル化します。

```verum
public type ModalAssertion is
    | Necessity(ArchProposition)
    | Possibility(ArchProposition)
    | Eventually(ArchProposition)
    | Always(ArchProposition)
    | Until(ArchProposition, ArchProposition)
    | CounterfactualImpl(ArchProposition, ArchProposition);
```

純粋ヘルパーと健全性ピン：`time_point_tag`、`time_point_precedes`（非線形束、異なる反実仮想分岐は比較不能）、`decision_is_resolved`、`observer_tag`、`observer_full_canonical_roster`（正確な 5 観測者一覧、`observer_roster_size_invariant` によって固定）、`modal_assertion_tag`、`modal_is_temporal`、`modal_is_modal`（`modal_temporal_disjoint`）、`arch_proposition_tag`、`adjunction_witness_is_adjoint_of`（`adjunction_mirror_symmetry`）、および `time_counterfactual_branches_isolated`。

## 反実仮想推論（`counterfactual.vr`） {#counterfactual-reasoning-counterfactual-vr}

非破壊的な「もしも（what if）」評価は、11 個のベースライン `ArchMetric` 射影と `CustomMetric(Text)`（`MetricValue`: `IntegerMetric`、`FloatMetric`、`CategoricalMetric`、`UnknownMetric`）にわたって基本と代替の `ModuleShape` 決定を比較し、各安定性命題を `InvariantStatus`（`HoldsBoth`、`HoldsBaseOnly`、`HoldsAltOnly`、`HoldsNeither`）へ評価します。

```verum
public type CounterfactualReport is {
    schema_version:         Int,
    pair_name:              Text,
    base_decision:          Text,
    alt_decision:           Text,
    metric_comparisons:     List<MetricComparison>,
    invariant_evaluations:  List<InvariantEvaluation>,
    overall_stable:         Bool,
    diverging_metric_count: Int,
};
```

純粋ヘルパーとピン：`arch_metric_tag`、`metric_value_tag`、`invariant_status_tag`、`invariant_status_is_stable`、`report_overall_stable_predicate`（`invariant_evaluations` が空でなく、すべてのエントリが `InvariantStatus.HoldsBoth` であるときに限り `true` を返す）、`report_diverging_metric_count_predicate`、`invariant_status_uniqueness_pin`、および `empty_invariants_unstable_pin`。

## 随伴解析器（`adjunction.vr`） {#adjunction-analyzer-adjunction-vr}

リファクタリングを、4 つの正準認識器（`InlineExtract`、`SpecialiseGeneralise`、`DecomposeCompose`、`StrengthenWeaken`）と `CustomAdjunction(Text)` にわたる随伴関手ペア `F: Old → New ⊣ G: New → Old` および `RefactoringDirection`（`Forward` または `Backward`）としてモデル化します。解析は `PreservedCoverage`、`GainedCoverage`、および `AdjunctionVerdict`（`Accepted`、`BrokenAdjointPair`、`PreservationFailure`、`GainClaimFailure`）を保持する `AdjunctionAnalysis` を返します。逐次連鎖は `RefactoringChain` と `ChainAnalysis` を介して合成され、空の連鎖は `chain_acceptance_predicate` によって拒否されます（`empty_chain_rejected_pin` および `verdict_acceptance_uniqueness_pin` によって固定）。純粋ヘルパー：`canonical_adjunction_tag`、`refactoring_direction_tag`、`adjunction_verdict_tag`、`adjunction_verdict_is_accepted`、`all_preservation_holds`、および `all_gain_holds`。

## 米田同値チェッカー（`yoneda.vr`） {#yoneda-equivalence-checker-yoneda-vr}

`YonedaVerdict` は、正準な 5 観測者一覧にわたる `ShapeObservation` 射影（`EndUserView`、`PeerCogView`、`StakeholderView`、`AuditorView`、`AdversaryView`）を比較する `ObserverAgreement` レコード（`AgreementStatus`: `Agree` または `Disagree`）を集約します。

```verum
public type YonedaVerdict is {
    schema_version:     Int,
    agreements:         List<ObserverAgreement>,
    equivalent:         Bool,
    disagreement_count: Int,
};
```

`yoneda_verdict_equivalent_predicate` は `agreements` が空でなく `all_agreements_agree` が成り立つときに限り `true` を返し、`count_disagreements` は `Disagree` エントリを集計し、カーネルブリッジ `kernel_arch_yoneda_canonical_roster_complete` は 5 観測者一覧すべてが揃っていることを要求します。補助ヘルパーとピン：`observation_observer_tag`、`agreement_status_tag`、`empty_agreements_not_equivalent_pin`、および `agreement_status_disjoint_pin`。

## 合成（`composition.vr`） {#composition-composition-vr}

型付き `A ⊗ B` 合成は、ヘルパー `composition_result_is_composed`、`composition_result_tag`、および `composition_result_violation_count` とともに `CompositionResult`（`Composed(ModuleShape)` または `Rejected(List<AntiPatternViolation>)`）を返します。整形式な合成はケーパビリティフロー（`B.requires ⊆ A.exposes`）、基礎理論互換性、ティア互換性、階層許容性（`LAbs` 禁止）、および非循環性を検査します。結合律 `(A ⊗ B) ⊗ C ≡ A ⊗ (B ⊗ C)` は `kernel_arch_composition_associative` によって支えられています。

## コーパス不変条件（`corpus.vr`） {#corpus-invariants-corpus-vr}

cog 間検証は、マウントされた依存グラフ全体にわたって 4 つの正準 `CorpusInvariant` 規則（`corpus_invariant_full_list` によって返され、`corpus_invariant_roster_size_invariant` によって固定）を検査します。

- `NoCircularDependencies`（`"no_circular_dependencies"`）— 合成グラフがすべての cog にわたって非循環であること。
- `FoundationConsistency`（`"foundation_consistency"`）— cog 同士が基礎理論を共有しているか、明示的な `@framework(bridge_corpus, ...)` を宣言していること。
- `NoLAbsClaim`（`"no_l_abs_claim"`）— `MsfsStratum.LAbs` を宣言する cog が存在しないこと。
- `CapabilityClosure`（`"capability_closure"`）— 要求されたすべてのケーパビリティがプロデューサー cog によって公開されているか、`capability_ontology` 内で `transfers_privilege: true` として登録されていること。

`CorpusReport` はヘルパー `corpus_invariant_tag`、`corpus_invariant_name`、`corpus_report_empty()`、および `corpus_report_is_load_bearing` とともに `total_cogs` と `violations: List<CorpusViolation>` を集約します。

## フェーズオーケストレータ（`phase.vr`） {#phase-orchestrator-phase-vr}

`core.architecture.phase` は `crates/verum_kernel/src/arch_phase.rs` のカーネルフェーズドライバーを鏡映しています（`crates/verum_compiler/src/pipeline/ats_v_phase.rs` において型推論と VBC コード生成の間のコンパイラパイプラインに組み込まれています）。このフェーズは早期終了なしにすべてのモジュールを走査するため、すべてのパースエラーとアンチパターン違反が 1 パスで表面化します。

`ModuleArchResult`、`ArchPhaseReport`、`CompositionStep`、`CompositionVerificationReport`、および純粋ヘルパー `module_arch_result_is_load_bearing`、`arch_phase_report_empty`、`arch_phase_report_is_load_bearing`、`arch_phase_report_total_violations`、`arch_phase_report_total_parse_errors`、`arch_phase_report_annotated_count`、および `composition_verification_is_load_bearing` を公開します。

## カーネル放電ブリッジ（`@kernel_discharge`） {#kernel-discharge-bridges-kerneldischarge}

`core.architecture` 内の決定不能なすべてのアーキテクチャ検査は、証明カーネルへ直接ルーティングされる `@kernel_discharge("<intrinsic>")` アノテーションを持つ `@framework(ats_v, ...)` 公理として宣言されています。

| サブモジュール | `@kernel_discharge` 公理 | 放電される関心事 |
| --- | --- | --- |
| `anti_patterns.vr`（基本コア） | `kernel_arch_capability_discipline`、`kernel_arch_boundary_check`、`kernel_arch_composition_check`、`kernel_arch_lifecycle_check`、`kernel_arch_foundation_consistency`、`kernel_arch_anti_pattern_check`、`kernel_arch_cve_closure`、`kernel_arch_soundness_v0` | コアケーパビリティ、境界、合成、ライフサイクル、基礎理論、CVE 閉包、46 パターン全体のディスパッチ、およびエンドツーエンドの健全性証人 |
| `anti_patterns.vr`（強化閉包） | `kernel_arch_capability_ontology_check`、`kernel_arch_yoneda_canonical_roster_complete`、`kernel_arch_theorem_cve_required`、`kernel_arch_consumes_format_check` | 登録済みカスタムケーパビリティ検証、完全な 5 観測者米田完全性、`Lifecycle.Theorem` に対する無条件 CVE 閉包、および `consumes` リソース文法検証 |
| `anti_patterns.vr`（CVE 分節化衛生） | `kernel_arch_retracted_citation_check`、`kernel_arch_hypothesis_plan_check`、`kernel_arch_interpretation_in_mature_check`、`kernel_arch_observer_impersonation_check`、`kernel_arch_boundless_audit_check`、`kernel_arch_implicit_substrate_check`、`kernel_arch_anchoring_overextension_check`、`kernel_arch_self_reference_check` | `ATS-V-AP-033` から `ATS-V-AP-040` までのパターン別放電 |
| `mtac.vr` | `kernel_arch_mtac_calculus` | 様相時相の構造不変条件および `ATS-V-AP-027`..`032` |
| `counterfactual.vr` | `kernel_arch_counterfactual_engine` | 非破壊的反実仮想メトリクスおよび不変条件エンジン |
| `adjunction.vr` | `kernel_arch_adjunction_analyzer` | 随伴リファクタリング分類および連鎖解析 |
| `yoneda.vr` | `kernel_arch_yoneda_equivalence` | 5 観測者米田同値チェッカー |
| `composition.vr` | `kernel_arch_composition_engine`、`kernel_arch_composition_associative` | `A ⊗ B` 整形式性および結合律ピン |
| `corpus.vr` | `kernel_arch_corpus_verify` | cog 間コーパス不変条件ウォーカー（`verify_corpus`） |
| `phase.vr` | `kernel_arch_phase_orchestrator` | コンパイラ ATS-V フェーズドライバー（`run_arch_phase`） |

## 両側整合性 {#cross-side-alignment}

カーネル側プリミティブは `crates/verum_kernel/src/arch*.rs` に配置されており、`crates/verum_kernel/tests/k_arch_v_alignment.rs` が両側を固定しているため、バリアント、フィールド、タグ、またはヘルパーの乖離があればマージ前に CI が失敗します。これは `crates/verum_common/src/well_known_types.rs` と `core/base/primitives.vr` と同じ単一信頼源（single-source-of-truth）規律に従います。

## ステータス {#status}

| ファイル | ステータス | 適合性スイート |
| --- | --- | --- |
| `mod.vr` | **partial** | —（検証済みサブモジュールのアンブレラ再エクスポート） |
| `types.vr` | **partial** | [core-tests/architecture/types](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/types) |
| `anti_patterns.vr` | **partial** | [core-tests/architecture/anti_patterns](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/anti_patterns) |
| `mtac.vr` | **partial** | [core-tests/architecture/mtac](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/mtac) |
| `counterfactual.vr` | **partial** | [core-tests/architecture/counterfactual](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/counterfactual) |
| `adjunction.vr` | **partial** | [core-tests/architecture/adjunction](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/adjunction) |
| `yoneda.vr` | **partial** | [core-tests/architecture/yoneda](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/yoneda) |
| `capability_ontology.vr` | **partial** | [core-tests/architecture/capability_ontology](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/capability_ontology) |
| `composition.vr` | **partial** | [core-tests/architecture/composition](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/composition) |
| `corpus.vr` | **partial** | [core-tests/architecture/corpus](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/corpus) |
| `phase.vr` | **partial** | [core-tests/architecture/phase](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/phase) |
| `parse.vr` | **partial** | [core-tests/architecture/parse](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/parse) |

## 関連項目 {#see-also}

- [推論されたアーキテクチャと固定されたアーキテクチャ](../architecture-types/ats-v2-direction.md) — 作者による宣言、推論された依存関係、および証明義務のそれぞれの役割。
- [Stdlib → proof](./proof.md) — 証明カーネルの放電と証明書。
- [Stdlib → math](./math.md) — `@arch_module` が参照する MSFS 階層およびフレームワークレジストリ。
- [Stdlib → action](./action.md) — DC 側のエンアクトメントおよび整合性検証。
