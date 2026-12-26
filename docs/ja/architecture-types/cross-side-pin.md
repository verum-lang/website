---
sidebar_position: 92
title: "クロスサイド整合性 — カーネル ↔ Verum ピンテスト"
description: "Verum 側の `core.architecture.*` 宣言と Rust 側の `verum_kernel::arch*` 列挙型・構造体・ヘルパーの整合性を維持する仕組み。ピン規律、ドリフト検出、および双方向の完全なインベントリを解説します。"
slug: "/ja/docs/architecture-types/cross-side-pin"
locale: "ja"
canonicalId: "architecture-types/cross-side-pin"
canonicalSha256: "6c1cfbf9019146ef"
---

# クロスサイド整合性 — カーネル ↔ Verum ピンテスト {#cross-side-alignment-kernel-verum-pin-tests}

ATS-V はその実装を 2 つのサイドに分割しています。

- **Verum 側**（`core/architecture/*.vr`）は、cog が `@arch_module(...)` や純粋データの解析ヘルパーを記述する際に参照するサーフェスです。型、バリアント、ヘルパー関数、および `@kernel_discharge(...)` 公理が含まれます。
- **カーネル側**（`crates/verum_kernel/src/arch*.rs`）は、`@arch_module(...)` を構文解析し、`Shape` を構築し、46 パターンのカタログ（`AP-001`..`AP-046`）を実行して、組込み（intrinsics）を通じてアーキテクチャ不変条件を検証（discharge）する Rust 実装です。

両サイドは一致していなければなりません。パーサーは `verum_kernel::arch::Tier::Check` を構築するためにバリアント文字列 `"Check"` を受け取ります。もし Verum 側の型名が `Tier.TierCheck` であれば、どの cog も構文解析可能な宣言を生成できません。クロスサイド・ピンテストスイートは、このような種類のサイレントドリフトを排除します。

## 1. 同期対象の範囲 {#1-what-stays-in-sync}

ピン規律は、アーキテクチャ型システムにおける**すべての共有バリアント、すべてのバリアントタグ、すべてのピン留めされたヘルパー関数、すべてのロスターサイズ、およびすべての安定版 RFC コード**を対象とします。`core/architecture/*.vr` および `crates/verum_kernel/src/arch*.rs` の全モジュールにわたる双方向の完全なインベントリについては §10 を参照してください。

### 1.1 ケイパビリティ／境界プリミティブ {#1-1-capability-boundary-primitives}

| 要素 | Verum 側 | カーネル側 | 形状／バリアント |
|---|---|---|---|
| `Capability` | `core.architecture.types.Capability` | `verum_kernel::arch::Capability` | 9 |
| `ResourceTag` | `core.architecture.types.ResourceTag` | `verum_kernel::arch::ResourceTag` | 7 |
| `ExecTarget` | `core.architecture.types.ExecTarget` | `verum_kernel::arch::ExecTarget` | 4 |
| `PrivilegeRealm` | `core.architecture.types.PrivilegeRealm` | `verum_kernel::arch::PrivilegeRealm` | 4 |
| `TaskLifetime` | `core.architecture.types.TaskLifetime` | `verum_kernel::arch::TaskLifetime` | 3 |
| `ExpirationPolicy` | `core.architecture.types.ExpirationPolicy` | `verum_kernel::arch::ExpirationPolicy` | 3 |
| `PersistenceMedium` | `core.architecture.types.PersistenceMedium` | `verum_kernel::arch::PersistenceMedium` | 3 |
| `NetProtocol` | `core.architecture.types.NetProtocol` | `verum_kernel::arch::NetProtocol` | 12 |
| `NetDirection` | `core.architecture.types.NetDirection` | `verum_kernel::arch::NetDirection` | 3 |
| `Boundary`（レコード） | `core.architecture.types.Boundary` | `verum_kernel::arch::Boundary` | 6 フィールド |
| `MessageType` | `core.architecture.types.MessageType` | `verum_kernel::arch::MessageType` | 4 |
| `BoundaryInvariant` | `core.architecture.types.BoundaryInvariant` | `verum_kernel::arch::BoundaryInvariant` | 5 |
| `WireEncoding` | `core.architecture.types.WireEncoding` | `verum_kernel::arch::WireEncoding` | 5 |
| `BoundaryPhysicalLayer` | `core.architecture.types.BoundaryPhysicalLayer` | `verum_kernel::arch::BoundaryPhysicalLayer` | 4 |
| `CapabilitySchema` | `core.architecture.types.CapabilitySchema` | `verum_kernel::arch::CapabilitySchema` | 3 フィールド |

### 1.2 ライフサイクル／基礎／ティア／階層（Stratum） {#1-2-lifecycle-foundation-tier-stratum}

| 要素 | Verum 側 | カーネル側 | バリアント |
|---|---|---|---|
| `Lifecycle` | `core.architecture.types.Lifecycle` | `verum_kernel::arch::Lifecycle` | 9（正規 7 + レガシー 2） |
| `ConfidenceLevel` | `core.architecture.types.ConfidenceLevel` | `verum_kernel::arch::ConfidenceLevel` | 3 |
| `Foundation` | `core.architecture.types.Foundation` | `verum_kernel::arch::Foundation` | 7 |
| `Tier` | `core.architecture.types.Tier` | `verum_kernel::arch::Tier` | 5 |
| `MsfsStratum` | `core.architecture.types.MsfsStratum` | `verum_kernel::arch::MsfsStratum` | 4 |
| `VerifyStrategy` | `core.architecture.types.VerifyStrategy` | `verum_kernel::arch::VerifyStrategy` | 9 |

### 1.3 CVE プリミティブ（構成可能／検証可能／実行可能） {#1-3-cve-primitives-constructive-verifiable-executable}

| 要素 | Verum 側 | カーネル側 | 形状／バリアント |
|---|---|---|---|
| `Purpose`（レコード） | `core.architecture.types.Purpose` | `verum_kernel::arch::Purpose` | 4 フィールド（`role`、`k_min`、`v_min`、`e_min`） |
| `ShapeDeclarations` | `core.architecture.types.ShapeDeclarations` | `verum_kernel::arch::ShapeDeclarations` | 5 フィールド |
| `CapabilityFieldPresence` | `core.architecture.types.CapabilityFieldPresence` | `verum_kernel::arch::CapabilityFieldPresence` | 2 フィールド（`requires`、`exposes`） |
| `ModuleShape` / `Shape` | `core.architecture.types.ModuleShape` | `verum_kernel::arch::Shape` | 13 フィールド |
| `ExecutabilitySense` | `core.architecture.types.ExecutabilitySense` | `verum_kernel::arch::ExecutabilitySense` | 3 |
| `CognitiveSubstrate` | `core.architecture.types.CognitiveSubstrate` | `verum_kernel::arch::CognitiveSubstrate` | 4 |
| `FormalAnchoring` | `core.architecture.types.FormalAnchoring` | `verum_kernel::arch::FormalAnchoring` | 7 |
| `CveThresholdK` | `core.architecture.types.CveThresholdK` | `verum_kernel::arch::CveThresholdK` | 3 |
| `CveThresholdV` | `core.architecture.types.CveThresholdV` | `verum_kernel::arch::CveThresholdV` | 3 |
| `CveThresholdE` | `core.architecture.types.CveThresholdE` | `verum_kernel::arch::CveThresholdE` | 3 |
| `CveAxisMode` | `core.architecture.types.CveAxisMode` | `verum_kernel::arch::CveAxisMode` | 3 |
| `CveClosure`（レコード） | `core.architecture.types.CveClosure` | `verum_kernel::arch::CveClosure` | 3 フィールド |
| `SelfReferenceWitness` | `core.architecture.types.SelfReferenceWitness` | `verum_kernel::arch::SelfReferenceWitness` | 3 フィールド |
| `FixpointClass` | `core.architecture.types.FixpointClass` | `verum_kernel::arch::FixpointClass` | 3 フィールド |
| `FixpointCategory` | `core.architecture.types.FixpointCategory` | `verum_kernel::arch::FixpointCategory` | 4 |
| `EndomorphismClass` | `core.architecture.types.EndomorphismClass` | `verum_kernel::arch::EndomorphismClass` | 4 |
| `FixpointTheorem` | `core.architecture.types.FixpointTheorem` | `verum_kernel::arch::FixpointTheorem` | 4 |

### 1.4 欠陥分類体系 {#1-4-defect-taxonomy}

| 要素 | Verum 側 | カーネル側 | 形状／バリアント |
|---|---|---|---|
| `ArchitecturalDefect` | `core.architecture.types.ArchitecturalDefect` | `verum_kernel::arch::ArchitecturalDefect` | 10 フィールド |
| `DefectKind` | `core.architecture.types.DefectKind` | `verum_kernel::arch::DefectKind` | 4 |
| `Resolution` | `core.architecture.types.Resolution` | `verum_kernel::arch::Resolution` | 3 |
| `AntiPatternCode` | `core.architecture.anti_patterns.AntiPatternCode` | `verum_kernel::arch_anti_pattern::AntiPatternCode` | 46 |
| `AntiPatternViolation` | `core.architecture.anti_patterns.AntiPatternViolation` | `verum_kernel::arch_anti_pattern::AntiPatternViolation` | 5 フィールド |
| `Severity` | `core.architecture.anti_patterns.Severity` | `verum_kernel::arch_anti_pattern::Severity` | 3 |
| `DiagnosticContext` | `core.architecture.anti_patterns.DiagnosticContext` | `verum_kernel::arch_anti_pattern::DiagnosticContext` | レコード（Verum 側の要約ミラー／カーネル側の完全コンテキスト） |

### 1.5 コーパスレベル {#1-5-corpus-level}

| 要素 | Verum 側 | カーネル側 | 形状／バリアント |
|---|---|---|---|
| `CorpusInvariant` | `core.architecture.corpus.CorpusInvariant` | `verum_kernel::arch_corpus::CorpusInvariant` | 4 |
| `CorpusViolation` | `core.architecture.corpus.CorpusViolation` | `verum_kernel::arch_corpus::CorpusViolation` | レコード |
| `CorpusReport` | `core.architecture.corpus.CorpusReport` | `verum_kernel::arch_corpus::CorpusReport` | レコード |

属性のパースについては、`core.architecture.parse.ArchParseError` が 5 つの正規 Verum エラーバリアント（`UnknownField`、`InvalidValue`、`MissingRequired`、`UnknownVariant`、`NotAnArchModuleAttribute`）をミラーリングし、`Display`、`Debug`、`PartialEq`、`Eq` を実装している一方、`verum_kernel::arch_parse::ArchParseError` は暗黙のオーバーライド優先順位を持たない重複宣言または重複フィールド向けに 6 つ目のカーネル専用バリアント `DuplicateDeclaration` を追加しています。

### 1.6 ヘルパー関数の整合性 {#1-6-helper-function-alignment}

ピンテストスイートは、ピン留めされたカーネル側の `tag()` / `code()` / `rank()` / 述語メソッドに対して、`core/architecture/*.vr` 全体で対応する Verum 側の `public fn` ヘルパーが存在することを強制します。

- `tier_tag`、`tier_compatible_with`、`stratum_tag`、`stratum_is_admissible`
- `foundation_tag`、`foundation_directly_subsumed_by`
- `lifecycle_tag`、`lifecycle_rank`、`lifecycle_cve_glyph`、`lifecycle_is_mature_corpus_forbidden`
- `capability_tag`、`cve_closure_degree`、`cve_closure_is_fully_closed`、`verify_strategy_tag`、`verify_strategy_rank`
- `executability_sense_tag`、`executability_sense_is_canonical_e`、`executability_sense_canonical_unique`
- `cognitive_substrate_tag`、`cognitive_substrate_default`
- `formal_anchoring_tag`、`formal_anchoring_default`
- `cve_threshold_k_tag`、`cve_threshold_v_tag`、`cve_threshold_e_tag`、`purpose_default`、`shape_declarations_empty`
- `defect_kind_tag`、`resolution_tag`、`self_reference_witness_unspecified`
- `fixpoint_class_tag`、`fixpoint_class_is_canonical`、`fixpoint_class_banach`、`fixpoint_class_tarski`、`fixpoint_class_adamek`、`fixpoint_class_custom_fixpoint`、`fixpoint_class_tags_distinct`、`fixpoint_class_canonical_triples`
- `cve_axis_mode_tag`、`seven_configurations_closure_witness`、`seven_configurations_closure_exhaustive`
- `anti_pattern_code_str`、`anti_pattern_name`、`anti_pattern_full_roster`
- `corpus_invariant_full_list`、`corpus_invariant_roster_size_invariant`、`corpus_invariant_tag`
- `arch_module_canonical_fields`、`arch_module_field_count_invariant`
- `observer_full_canonical_roster`、`observer_roster_size_invariant`、`modal_is_temporal`、`modal_is_modal`
- `core/architecture/types.vr` 内の 13 個のエルゴノミクスなケイパビリティコンストラクタ（`capability_time_bounded`、`capability_spawn_structured`、`capability_spawn_detached`、`capability_spawn_deadlined`、`capability_persist_database`、`capability_persist_disk`、`capability_persist_log`、`capability_http_inbound`、`capability_http2_inbound`、`capability_http3_inbound`、`capability_http_outbound`、`capability_grpc_inbound`、`capability_websocket_inbound`）
- 2 個のエルゴノミクスな `ExpirationPolicy` コンストラクタ（`expiration_after_duration`、`expiration_at_seconds`）

## 2. ピンテスト契約 {#2-the-pin-test-contract}

クロスサイド・ピンテストスイートは `crates/verum_kernel/tests/k_arch_v_alignment.rs` に配置されており（`cargo test -p verum_kernel --test k_arch_v_alignment` で実行）、不変条件を 9 つの構造的バンドに分類しています。

| バンド | 対象範囲 |
|---|---|
| バリアントおよび形式の整合性 | 共有されるすべての列挙型のバリアント集合とタグ文字列（`Tier`、`MsfsStratum`、`Foundation`、`Lifecycle`、`Capability`、`VerifyStrategy`、`AntiPatternCode`、CVE プリミティブ、`FixpointClass`、`SelfReferenceWitness`、`ArchitecturalDefect`、`Observer`、`ModalAssertion`、`CveClosure`、`CapabilityFieldPresence`） |
| ロスターおよび閉包ピン | 厳密なロスターサイズ（`AntiPatternCode` = 46、`Observer` = 5、`CorpusInvariant` = 4、`arch_module_canonical_fields` = 13）と、網羅的な 27 セルの `seven_configurations_closure_exhaustive` |
| モジュールおよび再エクスポートの存在 | `composition.vr`、`corpus.vr`、`phase.vr`、`parse.vr`、および `core/architecture/mod.vr` 内の兄弟モジュール再エクスポート |
| ヘルパー、パーサー、およびチェックの存在 | 全 46 アンチパターンに対する `check_*` 関数、レッドチームのチェックと公理、型付き属性パーサー、補助属性型、および `counterfactual`・`adjunction`・`yoneda` 向けの運用化ヘルパー |
| 標準ライブラリカバレッジおよびレジストリ | `core/math/`、`core/verify/`、`core/proof/` にわたる `@arch_module(...)` カバレッジ、`core/` 全体にわたる普遍カバレッジ、および `frameworks/registry.vr` 対 `frameworks/mod.vr` |
| ケイパビリティオントロジーおよびレッドチームデータ | カーネル側の `canonical_capability_registry()`（7 つの正規タグ）↔ `capability_ontology.vr`、および `PhaseInputs` 伝播 |
| コンパイラパイプラインおよびケイパビリティ推論 | `Session.arch_shape_registry`、cog 間 `PhaseInputs` スロット、モジュール全体の `@framework` 引用集約、本体レベルのケイパビリティ推論オントロジーおよび AST ウォーカー |
| 推移的ピアウォーカー | `arch_transitive.rs` の DFS ウォーカー、`PhaseInputs` 伝播、`Session` リゾルバ、および深さ `≥ 2` のライブネスチェック |
| 公開ファイル衛生 | `pin_no_internal_references_in_arch_vr` により、`core/architecture/*.vr` に内部仕様パス参照が含まれないことを保証 |

**3 つの構造的不変条件：**

1. **バリアント集合の等価性。** §1 のピン留めされたすべての列挙型について、カーネル側の `tag()` / `code()` / `name()` メソッドが生成するバリアントタグ集合がピン留めされた正規ロスターと等しく、対応するすべてのバリアントトークンが Verum 側に存在すること。
2. **ロスターサイズのピン留め。** すべての全ロスターヘルパー（`observer_full_canonical_roster`、`anti_pattern_full_roster`、`corpus_invariant_full_list`、`arch_module_canonical_fields`、`seven_configurations_closure_exhaustive`）が、厳密なサイズまたは網羅的ドメインに固定されていること。カタログを拡張するには、同一の変更セットでピンを更新する必要があります。
3. **ヘルパーの存在。** すべての運用化ヘルパーが `core/architecture/*.vr` 内に `public fn <helper_name>` として存在し、カーネル側の対応物は Rust の型システムによって強制されていること。

CI がピンテストスイートを実行した際、どちらの方向へのドリフトであっても、欠落または不一致の要素を明示した診断とともに失敗します。

## 3. コメントではなく実際のテストを用いる理由 {#3-why-a-real-test-rather-than-a-comment}

実行可能なテストを伴わずに「クロスサイド整合性はピン留めされている」と主張するコメントは、*偽りの不変条件（lying invariant）*を生み出します。Verum 側の宣言がカーネルパーサーから静かに乖離しても気づけないからです（たとえば、`verum_kernel::arch_parse::parse_tier` が `"Check"` しか受け付けないのに `| TierCheck` を宣言してしまう場合など）。`pin_tier_variants_aligned` は `| Check` が存在し、かつ `| TierCheck` が存在しないことの両方を明示的にアサートし、整合性規則を散文ではなくビルド時に強制されるチェックへと変えます。

## 4. 新しいバリアントの追加 — ワークフロー {#4-adding-a-new-variant-the-workflow}

新しいアーキテクチャ概念（新しい `Capability` バリアント、新しい `Lifecycle` ステージ、または新しいアンチパターンコード）を追加する際は、定型の変更セット（change-set）に従います。

1. **最初にカーネル側を更新する。** `crates/verum_kernel/src/arch*.rs` に Rust の列挙型バリアントを追加し、その `tag()` / `code()` / `name()` アーム、さらに必要な `impl` メソッドや `check_*` 拡張を追加します。
2. **Verum 側を更新する。** 対応する `core/architecture/*.vr` ファイルにバリアントと `public fn` ヘルパーアームを追加し、該当する場合は `core/architecture/mod.vr` の再エクスポートも更新します。
3. **ピンテストを更新する。** `crates/verum_kernel/tests/k_arch_v_alignment.rs` で期待されるロスターサイズを増やし、新しいバリアント・タグ・チェックを追加します。
4. **ドキュメントを更新する。** 関連するカタログページ（アンチパターン、プリミティブ、MTAC、CVE）を拡張して新しいバリアントを説明します。

コードに関するステップのいずれかが欠けた変更セットは、CI で即座に失敗します。

## 5. 標準ライブラリ規律ピン {#5-stdlib-discipline-pins}

カーネル ↔ Verum サーフェス整合性に加えて、`k_arch_v_alignment.rs` は `core/` 全体に対して標準ライブラリ規律の不変条件を強制します。

### `pin_math_cogs_have_arch_module` {#pinmathcogshavearchmodule}

`core/math/` 直下のすべての `.vr` ファイルは `@arch_module(...)` 自己証明宣言を持たなければなりません（下限として少なくとも 60 ファイル）。サブディレクトリ（`frameworks/`、`foundations/`）は、普遍カバレッジピンおよびレジストリピンによって検査されます。

### `pin_registry_covers_mod_mounts` {#pinregistrycoversmodmounts}

`core/math/frameworks/mod.vr` 内のすべての公開 `mount core.math.frameworks.X` 対象は、`core/math/frameworks/registry.vr` 内で `registry_register(r, framework_record_new(...))` により登録されていなければなりません。

- 15 個の正規 mount 対象（`lurie_htt`、`schreiber_dcct`、`connes_reconstruction`、`petz_classification`、`arnold_catastrophe`、`baez_dolan`、`owl2_fs`、`diakrisis`、`diakrisis_biadjunction`、`diakrisis_stack_model`、`diakrisis_extensions`、`diakrisis_acts`、`bounded_arithmetic`、`registry`、`msfs`）がすべて `mod.vr` に出現すること。
- 29 個の登録済みフレームワークすべて — Standard ティア 15 個（引用パッケージ 7 個 + 基礎実装 6 個 `zfc_two_inacc`、`hott`、`cubical`、`mltt`、`cic`、`eff` + `diakrisis` + `actic.raw`）および VerifiedExtension エントリ 14 個（diakrisis 拡張 4 個 + MSFS カタログ 4 個 + 有界算術エントリ 6 個） — が `registry.vr` に出現すること。
- `populate_full_canonical` と `expected_full_canonical_count()` が公開されており、正確なリテラル登録数である 29 と一致すること。

### `pin_no_internal_references_in_arch_vr` {#pinnointernalreferencesinarchvr}

`core/architecture/*.vr` 配下の全 12 ファイルには内部仕様パスへの参照を含めてはならず、標準ライブラリサーフェスを自己完結に保ちます。

### `pin_capability_ontology_aligned` {#pincapabilityontologyaligned}

カーネル静的な `verum_kernel::arch::canonical_capability_registry()` は、`core/architecture/capability_ontology.vr` で宣言されているのと同じ 7 つの正規ケイパビリティタグ（`logger`、`metrics`、`tracing`、`config_read`、`config_admin`、`supervisor_spawn`、`kernel_intrinsic`）を返します。新しい正規ケイパビリティを追加するには、両サイドとこのピンを一緒に更新する必要があります。

### `pin_phase_inputs_wires_red_team_data` {#pinphaseinputswiresredteamdata}

`verum_kernel::arch_phase::run_arch_phase_one_with` は、デフォルトで `canonical_capability_registry()` から `DiagnosticContext.capability_ontology_registry` を設定し、孤立した単体テストだけでなく実際のコンパイラビルドにおいて AT-1 カスタムケイパビリティ・オントロジーチェックを有効化します。

### `pin_compiler_phase_wires_foreign_foundation_constructs` {#pincompilerphasewiresforeignfoundationconstructs}

`crates/verum_compiler/src/pipeline/ats_v_phase.rs` は素の `run_arch_phase_one` ではなく `run_arch_phase_one_with` を呼び出し、`extract_foreign_foundation_constructs` で抽出した `foreign_foundation_constructs` を用いて `PhaseInputs` を構築することで、実際のビルドで `AP-026 FoundationContentMismatch` を有効化します。

### `pin_verify_cogs_have_arch_module` / `pin_proof_cogs_have_arch_module` {#pinverifycogshavearchmodule-pinproofcogshavearchmodule}

`core/verify/` および `core/proof/` 直下のすべての `.vr` ファイルは、`@arch_module(...)` 自己証明宣言を持たなければなりません。

### `pin_universal_arch_module_coverage_in_core` {#pinuniversalarchmodulecoverageincore}

`core/` 標準ライブラリはモジュールを持つすべての `.vr` ファイルにわたって **100% の `@arch_module` カバレッジ**を維持しています。`core/` 配下（`target/` を除く）を再帰的に走査し、`module core...;` ヘッダとして構文解析されるすべての `.vr` ファイルは、`verum_fast_parser::FastParser` および `verum_kernel::arch_parse::declared_arch_shape_of_module` に受理される有効なモジュール境界 `@arch_module(...)` メタデータを持たなければなりません。これは（証明カバレッジやモジュール適合性ではなく）未注釈のモジュールファイルがゼロである完全な宣言カバレッジをアサートするものであり、誤ったディレクトリ削除に対する `k_arch_v_alignment.rs` 内の回帰健全性下限（少なくとも 1500 個のアノテーション付き cog）によって裏付けられています。`module core...;` ヘッダを持たないファイルは自動的にスキップされます。

### `pin_counterfactual_helpers_present` / `pin_adjunction_helpers_present` / `pin_yoneda_helpers_present` {#pincounterfactualhelperspresent-pinadjunctionhelperspresent-pinyonedahelperspresent}

3 つの運用化ピンは、`core/architecture/counterfactual.vr`、`adjunction.vr`、および `yoneda.vr` がそれぞれ完全な `public fn` タグ・述語・健全性ピンヘルパーサーフェスを備えていることをアサートします。

## 6. コンパイラパイプラインおよびケイパビリティ推論ピン {#6-compiler-pipeline-and-capability-inference-pins}

6 つのピンが `verum_kernel` と `verum_compiler` の境界を固定し、cog 間解決および本体レベルのケイパビリティ推論が実際のコンパイルで動作することを保証します。

- **`pin_phase_inputs_cross_cog_fields_present`** — `PhaseInputs` が `composed_foundations`、`cited_lifecycles`、`callee_tiers` を公開しており、`run_arch_phase_one_with` がこれら 3 つすべてを `DiagnosticContext` に伝播させること（`AP-005`、`AP-009`、`AP-004` の有効化）を検証します。
- **`pin_compiler_session_arch_shape_registry_present`** — `verum_compiler::session::Session` が `arch_shape_registry`、`register_arch_shape`、`resolve_composed_foundations`、`resolve_cited_lifecycles`、`resolve_callee_tiers` を公開しており、`ats_v_phase.rs` が `run_arch_phase_for_attrs_registry_aware` を通じてこれらを呼び出すことを検証します。
- **`pin_compiler_phase_aggregates_module_wide_framework_citations`** — `ats_v_phase.rs` が `collect_module_wide_foreign_foundations(module)` を通じて `module.items` を走査し、`AP-026` がモジュール本体全体の `@framework(...)` 引用を参照できることを検証します。
- **`pin_capability_inference_ontology_present`** — `verum_kernel::arch_capability_inference::ontology_size()` が少なくとも 30 エントリ以上あり、正規の標準ライブラリパス（`core.io.fs.read_file`、`core.net.http.get`、`core.shell.exec` など）が `lookup_capability` で解決され、未知のパスは `None` を返すことを検証します。
- **`pin_phase_inputs_inferred_used_capabilities_present`** — `AP-001` のために `PhaseInputs.inferred_used_capabilities` が `DiagnosticContext.inferred_used_capabilities` に伝播されることを検証します。
- **`pin_compiler_phase_walks_body_for_capability_inference`** — `ats_v_phase.rs` が `lookup_capability` を通じて、項目ごとの走査（`infer_used_capabilities_in_item`）と行ベースの推移的モジュール推論（`infer_module_summaries`、`extract_module_facts`、`walk_expr_for_facts`）の両方を配線していることを検証します。

## 7. 推移的ピアウォーカー・ピン {#7-transitive-peer-walker-pins}

推移的マルチホップ閉包（`AP-019` + `AP-024`）には、cog 間の DFS 走査に対するカーネル ↔ コンパイラ境界を固定する独自の 4 ピン構成のバンドがあります。

ウォーカーはカーネル側の `crates/verum_kernel/src/arch_transitive.rs` に配置されています。2 つのポリシーアダプタ（`resolve_transitive_lifecycle_regressions`、`resolve_transitive_foundation_downgrades`）が `for_each_transitive_peer` に対して合成され、`depth ≥ 2` で訪問をフィルタリングします。直接の 1 ホップ検査は、すでに標準のピア解決サーフェスによって処理されています。コンパイラの `Session` は `resolve_transitive_lifecycle_regressions` と `resolve_foundation_downgrades` を公開し、対応する `PhaseInputs` フィールド（`transitive_lifecycle_regressions`、`foundation_downgrades`）を設定して `DiagnosticContext` へ伝播させます。

### `pin_transitive_walker_present` {#pintransitivewalkerpresent}

`crates/verum_kernel/src/arch_transitive.rs` が次の正規サーフェスを提供していることをアサートします。

- `pub fn for_each_transitive_peer`
- `pub fn resolve_transitive_lifecycle_regressions`
- `pub fn resolve_transitive_foundation_downgrades`
- `pub const MAX_TRANSITIVE_DEPTH`
- `pub struct PeerVisit`

`MAX_TRANSITIVE_DEPTH = 32` は循環安全な深さ上限です。

### `pin_phase_inputs_transitive_fields_present` {#pinphaseinputstransitivefieldspresent}

`PhaseInputs` が `transitive_lifecycle_regressions` と `foundation_downgrades` を公開していること、および `run_arch_phase_one_with` がそれらを `DiagnosticContext` へ伝播させていることの両方をアサートします。

### `pin_session_transitive_resolvers_present` {#pinsessiontransitiveresolverspresent}

`crates/verum_compiler/src/session.rs` が `resolve_transitive_lifecycle_regressions` と `resolve_foundation_downgrades` を公開しており、`crates/verum_compiler/src/pipeline/ats_v_phase.rs` がそれらを呼び出して対応する `PhaseInputs` フィールドを設定していることをアサートします。

### `pin_transitive_resolver_correctness` {#pintransitiveresolvercorrectness}

3 つの cog から成るレジストリ（定理 `start` → 定理 `A` → 仮説 `B`）を構築し、`resolve_transitive_lifecycle_regressions` を呼び出して、`intermediate = "A"` および `terminal = "B"` を持つ回帰チェーンが正確に 1 つ報告されることをアサートする機能的ライブネスピンです。直接エッジ `start → A` は回帰せず、`A` を経由して `B` に至る深さ 2 のチェーンのみが違反となります。

このバンドに追加されるマルチホップリゾルバは、DFS 走査と循環防止を重複実装するのではなく、`for_each_transitive_peer` に対して合成します。

## 8. 診断バンドル統合 {#8-diagnostic-bundle-integration}

`verum audit --arch-discharges` ゲート（実行に紐づく診断を `l4_load_bearing: false` で出力する `verum audit --bundle` からも呼び出されます）は、`crates/verum_cli/src/commands/audit.rs` 内の静的な `arch_intrinsics` リストを反復処理します。`pin_audit_bundle_walks_all_ats_v_intrinsics` は、`audit.rs` が走査する全 **20** エントリをピン留めしています。

- **ベース（8）：** `kernel_arch_capability_discipline`、`kernel_arch_boundary_check`、`kernel_arch_composition_check`、`kernel_arch_lifecycle_check`、`kernel_arch_foundation_consistency`、`kernel_arch_anti_pattern_check`、`kernel_arch_cve_closure`、`kernel_arch_soundness_v0`
- **サーフェス（4）：** `kernel_arch_mtac_calculus`、`kernel_arch_counterfactual_engine`、`kernel_arch_adjunction_analyzer`、`kernel_arch_yoneda_equivalence`
- **運用エンジン（4）：** `kernel_arch_composition_engine`、`kernel_arch_composition_associative`、`kernel_arch_corpus_verify`、`kernel_arch_phase_orchestrator`
- **レッドチーム閉包（4）：** `kernel_arch_capability_ontology_check`（AT-1）、`kernel_arch_yoneda_canonical_roster_complete`（AT-3）、`kernel_arch_theorem_cve_required`（AT-2）、`kernel_arch_consumes_format_check`（AT-5）

これに加えて、`crates/verum_kernel/src/intrinsic_dispatch.rs` と `core/architecture/anti_patterns.vr` には **8 つの CVE-AH 組込み**（`kernel_arch_retracted_citation_check`、`kernel_arch_hypothesis_plan_check`、`kernel_arch_interpretation_in_mature_check`、`kernel_arch_observer_impersonation_check`、`kernel_arch_boundless_audit_check`、`kernel_arch_implicit_substrate_check`、`kernel_arch_anchoring_overextension_check`、`kernel_arch_self_reference_check`）が登録されており、カーネルディスパッチテーブル全体で合計 28 個の `kernel_arch_*` 組込みが存在します。

## 9. 相互参照 {#9-cross-reference}

- [運用化サーフェス](./operationalisation.md)
- [敵対的脅威モデリング — 閉じられた攻撃ベクトル](./red-team.md)
- [アンチパターンカタログ概要](./anti-patterns/overview.md)

## 10. 双方向インベントリ完全差分 {#10-full-bidirectional-inventory-diff}

アーキテクチャ型エコシステムは、`core/architecture/*.vr` と `crates/verum_kernel/src/arch*.rs` にわたって 3 つのゾーンに分かれています。

### 10.1 共有ミラーゾーン（84 型） {#10-1-shared-zone-47-types-alignment-pinned}

10 個の対になるモジュールにわたり、Rust（`crates/verum_kernel/src/arch*.rs` の `pub enum` / `pub struct`）と Verum（`core/architecture/*.vr` の `public type`）の双方の宣言が **84 型**について存在します。

| 対になるモジュール（`core/architecture/` ↔ `verum_kernel::`） | 型数 | 型一覧 |
|---|---|---|
| `types.vr` ↔ `arch.rs` | 41 | §1.1〜§1.4 に列挙されたケイパビリティ／境界、ライフサイクル／基礎／ティア／階層、CVE、不動点、欠陥、`CapabilityFieldPresence`、および `ModuleShape`/`Shape` プリミティブ |
| `anti_patterns.vr` ↔ `arch_anti_pattern.rs` | 4 | `AntiPatternCode`、`Severity`、`AntiPatternViolation`、`DiagnosticContext` |
| `corpus.vr` ↔ `arch_corpus.rs` | 3 | `CorpusInvariant`、`CorpusViolation`、`CorpusReport` |
| `composition.vr` ↔ `arch_composition.rs` | 1 | `CompositionResult` |
| `parse.vr` ↔ `arch_parse.rs` | 1 | `ArchParseError`（`Display`、`Debug`、`PartialEq`、`Eq` を実装する 5 つの Verum バリアント。カーネル側は 6 つ目の `DuplicateDeclaration` バリアントを追加） |
| `phase.vr` ↔ `arch_phase.rs` | 4 | `ModuleArchResult`、`ArchPhaseReport`、`CompositionStep`、`CompositionVerificationReport` |
| `mtac.vr` ↔ `arch_mtac.rs` | 11 | `TimePoint`、`DecisionOption`、`Decision`、`Observer`、`ArchProposition`、`ModalAssertion`、`ComplexityClass`、`Reversibility`、`ArchEvolution`、`CounterfactualPair`、`AdjunctionWitness` |
| `counterfactual.vr` ↔ `arch_counterfactual.rs` | 6 | `ArchMetric`、`MetricValue`、`InvariantStatus`、`MetricComparison`、`InvariantEvaluation`、`CounterfactualReport` |
| `adjunction.vr` ↔ `arch_adjunction.rs` | 9 | `CanonicalAdjunction`、`RefactoringDirection`、`Refactoring`、`AdjunctionVerdict`、`PreservedCoverage`、`GainedCoverage`、`AdjunctionAnalysis`、`RefactoringChain`、`ChainAnalysis` |
| `yoneda.vr` ↔ `arch_yoneda.rs` | 4 | `ShapeObservation`、`AgreementStatus`、`ObserverAgreement`、`YonedaVerdict` |

これら 10 モジュールにわたる中核列挙型、ロスターサイズ、およびヘルパーサーフェスは `crates/verum_kernel/tests/k_arch_v_alignment.rs` によってピン留めされており、`core/architecture/mod.vr` を通じて再エクスポートされます。

### 10.2 カーネル専用ゾーン（24 型）— パーサー、フェーズ、およびソルバ内部表現 {#10-2-kernel-only-zone-9-types-parser-internal-attributes}

これらの Rust 型は、ユーザーの `.vr` コードが直接構築することのない**内部属性表現、フェーズ配線、プローブ記述子、行推論状態、または DFS ウォーカー状態**であるため、カーネル側にのみ存在します。

| ファイル | カーネル専用型 | 役割 |
|---|---|---|
| `arch.rs` | `LifecycleMeta`、`BridgeTier`、`DeterministicMarker`、`MtacDecisionAttr`、`MtacModality`、`ArchCorpusAttr` | バリアントごとのライフサイクルメタデータ表、および構文解析された `@bridge_tier(...)`・`@deterministic`・`@mtac_decision(...)`・`@arch_corpus(...)` 属性ペイロード |
| `arch_anti_pattern.rs` | `AntiPatternBand`、`AntiPatternCodeMeta`、`ForbiddenCitation`、`ForbiddenRegisterKind`、`ShapeDelta` | カタログバンド分類・メタデータ、および `AP-006`・`AP-009`・`AP-024`・`AP-025` 向けの内部欠陥入力 |
| `arch_capability_inference.rs` | `OntologyEntry` | 本体レベル推論のための静的呼び出しパス → `Capability` オントロジーテーブルエントリ |
| `arch_phase.rs` | `PhaseInputs` | `run_arch_phase_one_with` によって `DiagnosticContext` へ転送されるコンパイラ供給入力 |
| `arch_probe.rs` | `ProbeOutcome`、`AntiPatternProbe` | アンチパターン自己テスト用の合成ライブネスプローブ・ハーネス型 |
| `arch_rows.rs` | `RowVar`、`AtomFact`、`Row`、`Summary`、`FnFacts`、`ModuleFacts`、`UnresolvedEdge`、`ModuleSummaries` | 行多相（row-polymorphic）手続き間ケイパビリティ推論ソルバ状態 |
| `arch_transitive.rs` | `PeerVisit` | `for_each_transitive_peer` が出力するステップごとの訪問レコード |

一時的なパーサー、フェーズ、およびソルバの内部表現をカーネル側に留めることで、ユーザー向け `.vr` モジュールが不安定なコンパイラ内部レイアウトに依存することを防いでいます。

### 10.3 Verum 専用ゾーン（1 型）— ケイパビリティオントロジーレジストリレコード {#10-3-verum-only-zone-37-types-analysis-libraries}

| モジュール | Verum 専用型 | 目的 |
|---|---|---|
| `core.architecture.capability_ontology` | `CapabilityRegistration` | AT-1 閉包のために `ATS_V_CANONICAL_CAPABILITIES` を支えるケイパビリティごとのレジストリレコード（`name`、説明、特権フラグ、非推奨メタデータ） |

カーネル側では、`verum_kernel::arch::canonical_capability_registry()` が正規タグ名を直接 `Vec<String>` として公開しており、`pin_capability_ontology_aligned` が両サイド間の厳密なタグ集合の等価性を検証します。

### 10.4 インベントリの読み方 {#10-4-reading-the-inventory}

特定の概念（たとえば `ResourceTag` や `CounterfactualReport`）の整合性状態を監査するには、次のように進めます。

1. §1 または §10.1 でその型を探し、Verum 側モジュールとカーネル側の対応物を確認します。
2. `crates/verum_kernel/tests/k_arch_v_alignment.rs` を開き、一致するピンを検索します。
   - バリアントレベルのピン（`pin_tier_variants_aligned`、`pin_lifecycle_variants_aligned`、`pin_capability_variants_aligned`、`pin_anti_pattern_code_count_canonical`、`pin_observer_canonical_roster_size_five`、`pin_modal_assertion_six_operators` など）。
   - モジュール／ヘルパーピン（`pin_composition_module_present`、`pin_corpus_module_present`、`pin_phase_module_present`、`pin_parse_module_present`、`pin_counterfactual_helpers_present`、`pin_adjunction_helpers_present`、`pin_yoneda_helpers_present`）。
   - 再エクスポートおよび標準ライブラリカバレッジピン（`pin_mod_re_exports_full_surface`、`pin_universal_arch_module_coverage_in_core`）。
