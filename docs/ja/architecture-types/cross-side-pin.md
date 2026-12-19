---
sidebar_position: 92
title: "クロスサイド整合性 — カーネル ↔ Verum ピンテスト"
description: "リリースを跨いで Verum 側の `core.architecture.*` 宣言と Rust 側の `verum_kernel::arch::*` 列挙型およびヘルパーの整合性を維持する仕組み。ピン規律、ドリフト検出、および整合性テスト契約を解説します。"
slug: "/ja/docs/architecture-types/cross-side-pin"
locale: "ja"
canonicalId: "architecture-types/cross-side-pin"
canonicalSha256: "9c4ed70e9ee53e12"
---

# クロスサイド整合性 — カーネル ↔ Verum ピンテスト {#cross-side-alignment-kernel-verum-pin-tests}

ATS-V はその実装を 2 つのサイドに分割しています。

- **Verum 側**（`core/architecture/*.vr`）は、cog が `@arch_module(...)` を記述する際に参照するサーフェスです。型、バリアント、ヘルパー関数、カーネル検証公理（kernel-discharge axioms）が含まれます。
- **カーネル側**（`crates/verum_kernel/src/arch*.rs`）は、実際に `@arch_module(...)` を構文解析し、Shape を構築し、40 パターンのカタログを実行して、組込み（intrinsics）を通じてアーキテクチャ不変条件を検証（discharge）する Rust 実装です。

両サイドは一致していなければなりません。パーサーは `Tier::Check` を構築するためにバリアント文字列 `"Check"` を受け取ります。もし Verum 側の型名が `Tier.TierCheck` であれば、どの cog も構文解析可能な宣言を生成できません。クロスサイド・ピンテストは、このような種類のサイレントドリフトを排除します。

## 1. 同期対象の範囲 {#1-what-stays-in-sync}

ピン規律は、アーキテクチャ型システムの**すべてのバリアント、すべてのバリアントタグ、すべてのヘルパー関数、すべてのロスターサイズ、およびすべての安定版 RFC コード**を対象とします。具体的には以下のとおりです（すべてのバリアント数は 53 ピン基準時点のもの。双方向の完全なインベントリについては §10 を参照してください）。

### 1.1 ケイパビリティ／境界プリミティブ {#1-1-capability-boundary-primitives}

| 要素 | Verum 側 | カーネル側 | バリアント |
|---|---|---|---|
| `Capability`            | `core.architecture.types.Capability`            | `verum_kernel::arch::Capability`            | 9 |
| `ResourceTag`           | `core.architecture.types.ResourceTag`           | `verum_kernel::arch::ResourceTag`           | 7 |
| `ExecTarget`            | `core.architecture.types.ExecTarget`            | `verum_kernel::arch::ExecTarget`            | 4 |
| `PrivilegeRealm`        | `core.architecture.types.PrivilegeRealm`        | `verum_kernel::arch::PrivilegeRealm`        | 4 |
| `TaskLifetime`          | `core.architecture.types.TaskLifetime`          | `verum_kernel::arch::TaskLifetime`          | 3 |
| `ExpirationPolicy`      | `core.architecture.types.ExpirationPolicy`      | `verum_kernel::arch::ExpirationPolicy`      | 3 |
| `PersistenceMedium`     | `core.architecture.types.PersistenceMedium`     | `verum_kernel::arch::PersistenceMedium`     | 3 |
| `NetProtocol`           | `core.architecture.types.NetProtocol`           | `verum_kernel::arch::NetProtocol`           | 12 |
| `NetDirection`          | `core.architecture.types.NetDirection`          | `verum_kernel::arch::NetDirection`          | 3 |
| `Boundary`（レコード）  | `core.architecture.types.Boundary`              | `verum_kernel::arch::Boundary`              | 6 フィールド |
| `MessageType`           | `core.architecture.types.MessageType`           | `verum_kernel::arch::MessageType`           | 4 |
| `BoundaryInvariant`     | `core.architecture.types.BoundaryInvariant`     | `verum_kernel::arch::BoundaryInvariant`     | 5 |
| `WireEncoding`          | `core.architecture.types.WireEncoding`          | `verum_kernel::arch::WireEncoding`          | 5 |
| `BoundaryPhysicalLayer` | `core.architecture.types.BoundaryPhysicalLayer` | `verum_kernel::arch::BoundaryPhysicalLayer` | 4 |
| `CapabilitySchema`      | `core.architecture.types.CapabilitySchema`      | `verum_kernel::arch::CapabilitySchema`      | レコード |

### 1.2 ライフサイクル／基礎／ティア／階層（Stratum） {#1-2-lifecycle-foundation-tier-stratum}

| 要素 | Verum 側 | カーネル側 | バリアント |
|---|---|---|---|
| `Lifecycle`        | `core.architecture.types.Lifecycle`        | `verum_kernel::arch::Lifecycle`        | 9（正規 7 + レガシー 2） |
| `ConfidenceLevel`  | `core.architecture.types.ConfidenceLevel`  | `verum_kernel::arch::ConfidenceLevel`  | 3 |
| `Foundation`       | `core.architecture.types.Foundation`       | `verum_kernel::arch::Foundation`       | 7 |
| `Tier`             | `core.architecture.types.Tier`             | `verum_kernel::arch::Tier`             | 5 |
| `MsfsStratum`      | `core.architecture.types.MsfsStratum`      | `verum_kernel::arch::MsfsStratum`      | 4 |
| `VerifyStrategy`   | `core.architecture.types.VerifyStrategy`   | `verum_kernel::arch::VerifyStrategy`   | 9 |

### 1.3 CVE プリミティブ（構成可能／検証可能／実行可能） {#1-3-cve-primitives-constructive-verifiable-executable}

| 要素 | Verum 側 | カーネル側 | バリアント |
|---|---|---|---|
| `Purpose`（レコード）  | `core.architecture.types.Purpose`             | `verum_kernel::arch::Purpose`             | 4 フィールド（role + K/V/E） |
| `ShapeDeclarations`    | `core.architecture.types.ShapeDeclarations`   | `verum_kernel::arch::ShapeDeclarations`   | 5 フィールド |
| `Shape`                | `core.architecture.types.Shape`               | `verum_kernel::arch::Shape`               | レコード |
| `ExecutabilitySense`   | `core.architecture.types.ExecutabilitySense`  | `verum_kernel::arch::ExecutabilitySense`  | 3 |
| `CognitiveSubstrate`   | `core.architecture.types.CognitiveSubstrate`  | `verum_kernel::arch::CognitiveSubstrate`  | 4 |
| `FormalAnchoring`      | `core.architecture.types.FormalAnchoring`     | `verum_kernel::arch::FormalAnchoring`     | 7 |
| `CveThresholdK`        | `core.architecture.types.CveThresholdK`       | `verum_kernel::arch::CveThresholdK`       | 3 |
| `CveThresholdV`        | `core.architecture.types.CveThresholdV`       | `verum_kernel::arch::CveThresholdV`       | 3 |
| `CveThresholdE`        | `core.architecture.types.CveThresholdE`       | `verum_kernel::arch::CveThresholdE`       | 3 |
| `CveAxisMode`          | `core.architecture.types.CveAxisMode`         | `verum_kernel::arch::CveAxisMode`         | 列挙型 |
| `CveClosure`（レコード）| `core.architecture.types.CveClosure`         | `verum_kernel::arch::CveClosure`          | レコード |
| `SelfReferenceWitness` | `core.architecture.types.SelfReferenceWitness`| `verum_kernel::arch::SelfReferenceWitness`| 3 フィールド |
| `FixpointClass`        | `core.architecture.types.FixpointClass`       | `verum_kernel::arch::FixpointClass`       | 3 フィールド |
| `FixpointCategory`     | `core.architecture.types.FixpointCategory`    | `verum_kernel::arch::FixpointCategory`    | 4 |
| `EndomorphismClass`    | `core.architecture.types.EndomorphismClass`   | `verum_kernel::arch::EndomorphismClass`   | 4 |
| `FixpointTheorem`      | `core.architecture.types.FixpointTheorem`     | `verum_kernel::arch::FixpointTheorem`     | 4 |

### 1.4 欠陥分類体系 {#1-4-defect-taxonomy}

| 要素 | Verum 側 | カーネル側 | バリアント |
|---|---|---|---|
| `ArchitecturalDefect`  | `core.architecture.types.ArchitecturalDefect`         | `verum_kernel::arch::ArchitecturalDefect`            | レコード |
| `DefectKind`           | `core.architecture.types.DefectKind`                  | `verum_kernel::arch::DefectKind`                     | 4 |
| `Resolution`           | `core.architecture.types.Resolution`                  | `verum_kernel::arch::Resolution`                     | 3 |
| `AntiPatternCode`      | `core.architecture.anti_patterns.AntiPatternCode`     | `verum_kernel::arch_anti_pattern::AntiPatternCode`   | 40 |
| `AntiPatternViolation` | `core.architecture.anti_patterns.AntiPatternViolation`| `verum_kernel::arch_anti_pattern::AntiPatternViolation` | レコード |
| `Severity`             | `core.architecture.anti_patterns.Severity`            | `verum_kernel::arch_anti_pattern::Severity`          | 3 |
| `DiagnosticContext`    | `core.architecture.anti_patterns.DiagnosticContext`   | `verum_kernel::arch_anti_pattern::DiagnosticContext` | レコード |

### 1.5 コーパスレベル {#1-5-corpus-level}

| 要素 | Verum 側 | カーネル側 | バリアント |
|---|---|---|---|
| `CorpusInvariant`   | `core.architecture.corpus.CorpusInvariant`   | `verum_kernel::arch_corpus::CorpusInvariant`   | 4 |
| `CorpusViolation`   | `core.architecture.corpus.CorpusViolation`   | `verum_kernel::arch_corpus::CorpusViolation`   | レコード |
| `CorpusReport`      | `core.architecture.corpus.CorpusReport`      | `verum_kernel::arch_corpus::CorpusReport`      | レコード |

### 1.6 ヘルパー関数の整合性 {#1-6-helper-function-alignment}

ピンテストは、カーネル側のすべての `tag()` / `code()` / `name()` メソッドに対して、対応する Verum 側の `public fn <tag>` アームが存在することを強制します。

  - `tier_compatible_with`, `lifecycle_rank`, `lifecycle_cve_glyph`
  - `foundation_directly_subsumed_by`, `stratum_is_admissible`
  - `cve_closure_degree`, `verify_strategy_rank`
  - `executability_sense_tag`, `executability_sense_is_canonical_e`
  - `cognitive_substrate_tag`, `cognitive_substrate_default`
  - `formal_anchoring_tag`, `formal_anchoring_default`
  - `cve_threshold_k_tag`, `cve_threshold_v_tag`, `cve_threshold_e_tag`
  - `fixpoint_category_tag`, `endomorphism_class_tag`,
    `fixpoint_theorem_tag`, `fixpoint_class_tag`
  - `anti_pattern_code_str`, `anti_pattern_full_roster`
  - `corpus_invariant_full_list`, `corpus_invariant_tag`
  - `arch_module_canonical_fields`
  - 13 個のエルゴノミクスなケイパビリティコンストラクタ
    （`capability_time_bounded`, `capability_spawn_structured`, …）
  - 2 個のエルゴノミクスな `ExpirationPolicy` コンストラクタ
    （`expiration_after_duration`, `expiration_at_seconds`）

## 2. ピンテスト契約 {#2-the-pin-test-contract}

クロスサイド・ピンテストは `crates/verum_kernel/tests/k_arch_v_alignment.rs` に配置されており、3 つの基礎すべてにわたる 38 ルールの実タイピング（real-Typing）、完全なアンチパターン閉包、および推移的マルチホップ閉包を対象とする **53 個のピンテスト**を強制します。ピンテストは次の 8 つのバンドに分類されます。

| バンド | ピン数 | 対象範囲 |
|---|---|---|
| バリアント整合性       | 14 | 共有される各列挙型のバリアント集合 ↔ Verum 側の対 |
| ロスターサイズ         |  5 | 全ロスターヘルパーの厳密な整数値ピン留め |
| モジュール存在確認     |  4 | composition / corpus / phase / parse モジュールが Verum 側に存在すること |
| ヘルパー存在確認       |  6 | 型付き属性パーサー / 補助属性 / レッドチーム / 反事実 / 随伴 / 米田ヘルパー |
| 普遍カバレッジ         |  6 | `core/`、`core/math/`、`core/verify/`、`core/proof/` 配下の全 cog が `@arch_module(...)` を持つこと |
| コンパイラ配線         |  9 | フェーズ入力、セッションヘルパー、監査バンドル配線 |
| ケイパビリティオントロジー |  3 | AT-1 閉包レジストリ；正規 7 タグロスター |
| 推移ウォーカー         |  4 | ウォーカー存在確認 + フェーズ入力フィールド + セッションリゾルバ + 機能的正当性ライブネス |

**3 つの構造的不変条件：**

1. **バリアント集合の等価性。** §1 で追跡されるすべての列挙型について、カーネル側の `tag()` / `code()` / `name()` メソッドが算出するバリアントタグの集合は、同じ名前の Verum 側ヘルパーが算出するバリアントタグの集合と等しくなければなりません。
2. **ロスターサイズのピン留め。** すべての全ロスターヘルパー（`observer_full_canonical_roster`、`anti_pattern_full_roster`、`corpus_invariant_full_list`、`arch_module_canonical_fields`、`seven_configurations_closure_exhaustive`）は、テスト内で厳密な整数値に固定されています。ロスターサイズを変更するにはテストの明示的な更新が必要であり、これはカタログの暗黙の拡張を防ぐガードとなります。
3. **ヘルパーの存在。** 上記に列挙されたすべてのヘルパーは、両サイドに同じ名前とシグネチャで存在しなければなりません。`core/architecture/*.vr` に対する grep によって `public fn <helper_name>` を検査し、カーネル側は Rust の型システムを通じて存在を強制します。

CI がピンテストを実行した際、どちらの方向へのドリフトであっても、欠落または不一致の要素を明示した具体的なメッセージとともに失敗します。

## 3. コメントではなく実際のテストを用いる理由 {#3-why-a-real-test-rather-than-a-comment}

以前の `core.architecture.types` のドラフトには、「クロスサイド整合性はカーネルテストスイートによってピン留めされている」と主張するコメントが書かれていました。しかしそのコメントは*偽りの不変条件（lying invariant）*でした — そのようなテストは存在しなかったのです。Verum 側のバリアント `Tier.TierCheck` はカーネルの `Tier::Check` と何ヶ月もの間一致していませんでしたが、実際に `TierCheck` 宣言を書く cog がなかったため、パーサーがそれを暗黙のうちに拒否していたことに誰も気づきませんでした。

ピンテストはそのコメントを真実にします。偽りの不変条件はそれ自体がアーキテクチャ上の欠陥です。それらは誤った安全感を生み出し、チームが真の安全性に投資することを妨げてしまいます。

## 4. 新しいバリアントの追加 — ワークフロー {#4-adding-a-new-variant-the-workflow}

新しいアーキテクチャ概念（新しい `Capability` バリアント、新しい `Lifecycle` ステージ、新しいアンチパターンコード）を追加する際は、定型の変更セット（change-set）に従います。

1. **最初にカーネル側を更新する。** `crates/verum_kernel/src/arch*.rs` に Rust の列挙型バリアントを追加し、さらにその `tag()` / `code()` / `name()` アームと、必要な `impl` メソッドの拡張を追加します。
2. **Verum 側を更新する。** 対応する `core/architecture/*.vr` ファイルにバリアントを追加し、あわせて `public fn` ヘルパーアームを追加します。
3. **ピンテストを更新する。** `k_arch_v_alignment.rs` 内の期待されるロスターサイズを増やし、正規リストに新しいタグを追加します。
4. **ドキュメントを更新する。** 関連するカタログページ（アンチパターン、プリミティブ、MTAC など）を拡張して新しいバリアントを説明します。

これらのステップのいずれかが欠けた変更セットは CI で失敗します。ピンテストがドリフトを捕捉するか、Verum 側とカーネル側の不一致を型チェッカーが捕捉するかのどちらかになります。

## 5. 標準ライブラリ規律ピン {#5-stdlib-discipline-pins}

カーネル ↔ Verum サーフェス整合性に加えて、ピンテストファイルは Verum 標準ライブラリ（`core/`）全体に対して以下の規律レベル不変条件を強制します。

### `pin_math_cogs_have_arch_module` {#pinmathcogshavearchmodule}

`core/math/` 直下のすべての `.vr` ファイルは、`@arch_module(foundation, stratum, lifecycle)` 自己証明宣言を持たなければなりません。これは、周囲の 60 以上の兄弟ファイルが属性を持っているにもかかわらず 4 つのファイル（`distributed.vr`、`guardrails.vr`、`examples.vr`、`stack_model.vr`）で属性が欠落していた ATS-V アノテーションのギャップを埋めるものでした。このピンはディレクトリ直下の各 `.vr` を読み取り、属性の存在をアサートします。サブディレクトリ（`frameworks/`、`foundations/`）はそれぞれ独自のピンによって検査されます。

### `pin_registry_covers_mod_mounts` {#pinregistrycoversmodmounts}

`frameworks/mod.vr` 内のすべての公開 `mount core.math.frameworks.X` 宣言は、`frameworks/registry.vr` 内のどこかに一致する `framework_record_new(...)` 呼び出しを持たなければなりません。具体的には以下のとおりです。

- 15 個の mount 対象（`lurie_htt`、`schreiber_dcct`、…、`diakrisis*`、`msfs`、`bounded_arithmetic`、…）がすべて `mod.vr` に出現すること。
- 29 個の登録済みフレームワーク（Standard ティア 15 個 — 引用パッケージ 7 個 + 基礎実装 6 個 + メタ分類器 + 特殊 `actic.raw` — さらに VerifiedExtension エントリ 14 個 — diakrisis 拡張 4 個 + MSFS カタログ 4 個 + 有界算術エントリ 6 個）がすべて `registry.vr` に `registry_register(r, framework_record_new(...))` 呼び出しとして出現すること。
- 公表されている `expected_full_canonical_count()` が正確に 29 を返し、リテラルカウント監査と一致すること。

このピンは、`registry.vr` の docstring が「Standard frameworks: ZFC, HoTT, MLTT, CIC, NCG, ∞-topos, cohesive」と主張しながら実際にはそれらを登録していなかった以前の docstring ドリフトを解消します。現在、Standard ティアには `zfc_two_inacc`、`hott`、`cubical`、`mltt`、`cic`、`eff` の基礎実装エントリが実際に含まれており、それぞれが対応する `core/math/<tag>.vr` cog を指しています。

### `pin_no_internal_references_in_arch_vr` {#pinnointernalreferencesinarchvr}

`core/architecture/*.vr` には、非公開の仕様や未公開のリポジトリパスへの相互参照を含めてはなりません — そのような参照はすべて、ATS-V 強化スイープの際に詳細なインライン解説へと置き換えられました。

### `pin_capability_ontology_aligned` {#pincapabilityontologyaligned}

カーネル静的な `arch::canonical_capability_registry()` は、Verum 側の `core/architecture/capability_ontology.vr::ATS_V_CANONICAL_CAPABILITIES` が宣言するのと同じ 7 つの正規ケイパビリティタグ（`logger` / `metrics` / `tracing` / `config_read` / `config_admin` / `supervisor_spawn` / `kernel_intrinsic`）を返します。新しい正規ケイパビリティを追加するには、両サイドとこのピンの両方を同一の変更セット内で更新する必要があります。

### `pin_phase_inputs_wires_red_team_data` {#pinphaseinputswiresredteamdata}

`run_arch_phase_one_with`（コンパイラパイプラインが呼び出すエントリ）は、カーネル静的な正規ロスターから `DiagnosticContext.capability_ontology_registry` を設定します。これにより実際のビルドで AT-1 閉包が有効になります — この配線がなければ、閉包は単体テストでのみ発火することになります（サイレントリグレッションのリスク）。

### `pin_compiler_phase_wires_foreign_foundation_constructs` {#pincompilerphasewiresforeignfoundationconstructs}

コンパイラ側の `verum_compiler::pipeline::ats_v_phase` は、素の `run_arch_phase_one` ではなく `run_arch_phase_one_with` を呼び出し、`@framework(corpus, "...")` 本体アノテーションから設定された `foreign_foundation_constructs` を用いて `PhaseInputs` を構築します。これにより実際のビルドで AP-026 `FoundationContentMismatch` チェックが有効になります。

### `pin_verify_cogs_have_arch_module` / `pin_proof_cogs_have_arch_module` {#pinverifycogshavearchmodule-pinproofcogshavearchmodule}

`@arch_module(...)` アノテーション規律は `core/verify/*.vr` および `core/proof/*.vr` にも適用されます。検証スタック内の各 cog が自己証明を行います。

### `pin_universal_arch_module_coverage_in_core` {#pinuniversalarchmodulecoverageincore}

**普遍ピン。** `core/` 配下のすべての `.vr` ファイル（再帰的、執筆時点で 2158 cog）は `@arch_module(...)` を持たなければなりません。これは標準ライブラリが行う最も強いアーキテクチャ上の約束です。ATS-V アノテーション規律はオプトインでもディレクトリ限定でもなく — すべての cog が署名する普遍的契約です。

このピンは `core/` を再帰的に走査し（`target/` ビルド成果物を除く）、`^module core.X.Y;` 宣言によって cog を数え上げ、すべての cog がこの属性を持っていることをアサートします。また、誤ってディレクトリを削除してしまう事故に対する健全性境界として、1500 cog の下限もアサートされます。

新しい cog を追加するには、`@arch_module(...)` でアノテーションを付与するか、根拠を添えてピンに明示的な免除を追加するかのいずれかが必要です。`module` 宣言を持たないファイル（補助ヘルパー、フィクスチャ）は自動的に免除されます。

### `pin_counterfactual_helpers_present` / `pin_adjunction_helpers_present` / `pin_yoneda_helpers_present` {#pincounterfactualhelperspresent-pinadjunctionhelperspresent-pinyonedahelperspresent}

3 つの運用化ピンは、各 cog が完全なヘルパーサーフェス（タグ関数、述語ヘルパー、健全性ピン）を備えていることをアサートします。新しいバリアントの追加またはヘルパーの削除には、対応するピンを連動して更新する必要があります。

## 7. 推移的ピアウォーカー・ピン {#7-transitive-peer-walker-pins}

推移的マルチホップ閉包（AP-019 + AP-024）は独自のピンバンドを導入します — すなわち、cog 間の DFS 走査に対するカーネル ↔ コンパイラ境界を固定する 4 つの追加ピンです。

ウォーカー自体はカーネル側に存在します。2 つのポリシーアダプタ（`resolve_transitive_lifecycle_regressions`、`resolve_transitive_foundation_downgrades`）が `for_each_transitive_peer` に対して合成され、`depth ≥ 2` で訪問をフィルタリングします — 直接の 1 ホップのバンドは、すでに標準のピア解決サーフェスによってカバーされています。コンパイラ側の `Session` は 2 つのヘルパー（`resolve_transitive_lifecycle_regressions`、`resolve_foundation_downgrades`）を公開しており、これらは `arch_shape_registry` のスナップショットを取得してカーネルへディスパッチします。`PhaseInputs` には対応する 2 つのフィールド（`transitive_lifecycle_regressions`、`foundation_downgrades`）が追加され、これらが `DiagnosticContext` へ伝播します。

### `pin_transitive_walker_present` {#pintransitivewalkerpresent}

`crates/verum_kernel/src/arch_transitive.rs` が次の正規サーフェスを提供していることをアサートします。

- `pub fn for_each_transitive_peer`
- `pub fn resolve_transitive_lifecycle_regressions`
- `pub fn resolve_transitive_foundation_downgrades`
- `pub const MAX_TRANSITIVE_DEPTH`
- `pub struct PeerVisit`

ウォーカーの改名、深さ上限の削除、または公開アダプタの削除はピンを失敗させます。`MAX_TRANSITIVE_DEPTH = 32` はデフォルトの循環防止下限であり、コーパス内で観測されたすべての実世界グラフに対して十分です。

### `pin_phase_inputs_transitive_fields_present` {#pinphaseinputstransitivefieldspresent}

`PhaseInputs` が 2 つの新しいフィールド（`transitive_lifecycle_regressions`、`foundation_downgrades`）を公開していること、および `run_arch_phase_one_with` がそれらを `DiagnosticContext` に伝播させていることの両方をアサートします。この伝播がなければ、リゾルバが入力を設定しても診断エミッタがそれを参照せず、違反が単体テストでしか表面化しないことになります。

### `pin_session_transitive_resolvers_present` {#pinsessiontransitiveresolverspresent}

コンパイラクレートが 2 つの `Session` ヘルパーを公開していること、および `verum_compiler/src/pipeline/ats_v_phase.rs` がそれらを呼び出していることをアサートします。これにより「単体テストでは配線されているが実際のビルドでは配線されていない」という障害モードを閉じます。このピンは、`crates/verum_compiler/src/session.rs` から `resolve_transitive_lifecycle_regressions` / `resolve_foundation_downgrades` 宣言を、`ats_v_phase.rs` から対応する呼び出し箇所と設定済みフィールド参照を読み取ります。

### `pin_transitive_resolver_correctness` {#pintransitiveresolvercorrectness}

3 つの cog から成るレジストリ（定理 `start` → 定理 `A` → 仮説 `B`）を構築し、`resolve_transitive_lifecycle_regressions` を呼び出して、`intermediate = "A"` および `terminal = "B"` を持つ回帰チェーンが正確に 1 つ報告されることをアサートする小規模な機能ピンです。直接エッジ `start → A` は回帰しません（どちらも定理であるため）。`A` を経由して `B` に至る深さ 2 のチェーンのみが違反します。

このピンはリゾルバの*ライブネスピン（liveness pin）*です。深さ `≥2` フィルタが反転していたり、循環防止が過剰だったり、再帰の基底到達が誤っていたりすると失敗します。

これら 4 つの推移的閉包ピンは、クロスサイド整合性サーフェス全体をカバーする **合計 53 個のピン**の一部です。同じバンドに新しいリゾルバ（たとえば、同様に深さ `≥2` のセマンティクスを必要とする将来の `CompositionPathDeception` アダプタなど）を追加する場合は、`for_each_transitive_peer` に対して合成する必要があります — 別ファイルで DFS を再実装するとレビューで不合格になります。

## 8. 診断バンドル統合 {#8-diagnostic-bundle-integration}

監査バンドルアグリゲータ（`verum audit --bundle`）は、すべての ATS-V カーネル検証公理を走査し、cog ごとおよびコーパスごとの検証ステータスを集約します。このリリース以降、バンドルは 12 個の正規カーネル検証組込みすべてをカバーします。

- `kernel_arch_capability_discipline`
- `kernel_arch_boundary_check`
- `kernel_arch_composition_check`
- `kernel_arch_lifecycle_check`
- `kernel_arch_foundation_consistency`
- `kernel_arch_anti_pattern_check`
- `kernel_arch_cve_closure`
- `kernel_arch_soundness_v0`
- `kernel_arch_capability_ontology_check`（AT-1 閉包）
- `kernel_arch_yoneda_canonical_roster_complete`（AT-3 閉包）
- `kernel_arch_theorem_cve_required`（AT-2 閉包）
- `kernel_arch_consumes_format_check`（AT-5 閉包）

ピンテストは、カーネルの組込みテーブル内のすべてのディスパッチエントリに対して、対応する Verum 側の `axiom` 宣言が存在することを検証し、カーネル側のみの検証が Verum 宣言をすり抜けて漏れることを防ぎます。

## 9. 相互参照 {#9-cross-reference}

- [運用化サーフェス](./operationalisation.md)
- [敵対的脅威モデリング — 閉じられた攻撃ベクトル](./red-team.md)
- [アンチパターンカタログ概要](./anti-patterns/overview.md)

## 10. 双方向インベントリ完全差分 {#10-full-bidirectional-inventory-diff}

ピンテストは*整合サーフェス* — すなわちカーネルと Verum の境界を越えて一致しなければならない型とヘルパー — をカバーします。しかしアーキテクチャ型エコシステムには、意図的に片側にのみ存在するゾーンもあります。本節ではこれら 3 つのゾーンを列挙します。

### 10.1 共有ゾーン（47 型）— 整合性ピン留め済み {#10-1-shared-zone-47-types-alignment-pinned}

`pub enum` / `pub struct`（Rust）と `public type`（Verum）の両方の宣言が存在し、すべてのバリアントまたはフィールドが `k_arch_v_alignment.rs` 内のテストによってピン留めされています。いかなるドリフトも具体的な診断とともに CI で失敗します。

47 個の共有型は上記の §1 に列挙されており、5 つの意味的バンド（ケイパビリティ／境界、ライフサイクル／基礎、CVE プリミティブ、欠陥分類体系、コーパスレベル）に分割されています。

### 10.2 カーネル専用ゾーン（9 型）— パーサー内部属性 {#10-2-kernel-only-zone-9-types-parser-internal-attributes}

これらの Rust 型は**内部属性表現**であるため、カーネル側にのみ存在します — カーネルはインラインの `@arch_module(...)` / `@arch_corpus(...)` / `@framework(...)` 構文をこれらの構造体へと構文解析し、それらに対して解析を実行した後に破棄します。これらはユーザーが記述する Verum コードには一切現れません。ユーザーが参照すべき対象がないため、`core/architecture/*.vr` に対応する `public type` は存在しません。

| カーネル専用型 | ファイル | 役割 |
|---|---|---|
| `ArchCorpusAttr`        | `arch.rs`              | 構文解析された `@arch_corpus(...)` ペイロード |
| `MtacDecisionAttr`      | `arch.rs`              | 構文解析された `@mtac_decision(...)` ペイロード |
| `BridgeTier`            | `arch.rs`              | `@framework(bridge_tier, ...)` から構文解析されたティアブリッジ宣言 |
| `DeterministicMarker`   | `arch.rs`              | `@deterministic` マーカー |
| `ShapeDelta`            | `arch_anti_pattern.rs` | 宣言された Shape と推論された Shape の差分 — AP-025 に供給 |
| `ForbiddenCitation`     | `arch_anti_pattern.rs` | AP-009 / AP-024 違反のための引用グラフエントリ |
| `ForbiddenRegisterKind` | `arch_anti_pattern.rs` | AP-006 のためのレジスタ混在分類器 |
| `MtacModality`          | `arch.rs`              | `ModalAssertion` が構築される前のパーサー内部様相タグ（□ / ◇ など） |
| `PeerVisit`             | `arch_transitive.rs`   | DFS ウォーカーのステップごとの状態；ウォーカー外部には決して流出しない |

**公開しない根拠。** これらの型はそれぞれ、(a) カーネルがソーステキストから生成するパーサー中間体、(b) ユーザーコードから観測可能であるべきではない内部ウォーカー状態、または (c) 単一の `arch_phase_one` 呼び出しに生存期間が限定された欠陥検出成果物のいずれかです。これらを公開すると、一時的な状態に対してワイヤーフォーマットの安定性を約束しなければならなくなり — 見合うユーザー価値のない保守負担が生じます。

### 10.3 Verum 専用ゾーン（37 型）— 解析ライブラリ {#10-3-verum-only-zone-37-types-analysis-libraries}

これらの `public type` 宣言は、共有プリミティブの上に構築された**標準ライブラリ解析ライブラリ**であるため、Verum 側にのみ存在します。これらは純粋なユーザーランドコードです。反事実評価の計算、観測者間の一致性の監査、または随伴証人の検証を行いたい cog は、カーネルがそれらを知る必要なくこれらの型を使用します。

| モジュール | Verum 専用型 | 目的 |
|---|---|---|
| `core.architecture.composition`     | `CompositionResult` | `compose_cogs(a, b)` のための 2 アーム Ok/Err 戻り値 |
| `core.architecture.adjunction`      | `CanonicalAdjunction`, `RefactoringDirection`, `Refactoring`, `RefactoringChain`, `AdjunctionVerdict`, `AdjunctionAnalysis`, `AdjunctionWitness`, `Reversibility`, `PreservedCoverage`, `GainedCoverage`, `ChainAnalysis` | [`adjunctions.md`](./adjunctions.md) に準拠したリファクタリングとしての随伴計算 |
| `core.architecture.capability_ontology` | `CapabilityRegistration` | AT-1 閉包のための cog ごとのオントロジーエントリ |
| `core.architecture.counterfactual`  | `ArchMetric`, `MetricValue`, `InvariantStatus`, `MetricComparison`, `InvariantEvaluation`, `CounterfactualPair`, `CounterfactualReport`, `ArchEvolution` | [`counterfactual.md`](./counterfactual.md) に準拠した様相反事実推論 |
| `core.architecture.mtac`            | `TimePoint`, `DecisionOption`, `Decision`, `Observer`, `ArchProposition`, `ModalAssertion`, `ComplexityClass` | [`mtac.md`](./mtac.md) に準拠した様相時相アーキテクチャ計算 |
| `core.architecture.parse`           | `ArchParseError` | カーネル構文解析エラーの 5 アーム Verum 側ミラー（カーネルは独自の内部エラー型を返し、これがコンシューマ向けに安定したサーフェスを再公開します） |
| `core.architecture.phase`           | `ModuleArchResult`, `ArchPhaseReport`, `CompositionStep`, `CompositionVerificationReport` | `arch_phase_one` によって出力される cog ごとおよびコーパスごとのフェーズ結果 |
| `core.architecture.yoneda`          | `ShapeObservation`, `AgreementStatus`, `ObserverAgreement`, `YonedaVerdict` | [`audit-protocol.md`](./audit-protocol.md) に準拠した米田流の観測者クロスチェック |

**ピン留めしない根拠。** これらの型はそれぞれカーネル境界の**下流**で動作します。カーネルは共有ゾーンの値（`Shape`、`ArchitecturalDefect`、`AntiPatternViolation`）を出力し、Verum 専用の型はその値を取り込んでより高水準の解析成果物（反事実メトリクス系列、随伴証人チェーン、観測者一致判定）を生成します。カーネル側の対となる型を追加すると循環依存が生じます。すなわち、解析ライブラリがカーネル内に存在しなければならなくなり、カーネルはカーネル／ユーザーランド分離を失うことになります。

ピン規律は*推移的*には依然として適用されます。共有ゾーンの値を消費するすべての Verum 専用型は、型検査時にその共有値のバリアント集合に対して検査されます。カーネルが新しい `Lifecycle` バリアントを追加すると、Verum 型 `counterfactual.ArchEvolution` の `match` アームはそれを処理するまで壊れ — 網羅性検査によって明示的なピンなしにドリフト検出が強制されます。

### 10.4 インベントリの読み方 {#10-4-reading-the-inventory}

ある概念の整合性ステータス（例：「`ResourceTag` は適切に同期されているか？」）を監査するには、次のようにします。

1. §1 のサブテーブルでその型を調べ、N 個のバリアントがピン留めされた共有ゾーンにあることを確認します。
2. `crates/verum_kernel/tests/k_arch_v_alignment.rs` を開き、`pin_<name>_variants_aligned` テストを検索します。存在すれば、バリアントの整合性が強制されています。
3. 特定のピンが存在しない場合、その型は普遍カバレッジピン（`pin_universal_arch_module_coverage_in_core`、`pin_mod_re_exports_full_surface`）によってカバーされています — 公開サーフェスがドリフトすると `mod.vr` 再エクスポートピンが失敗します。

Verum 専用の解析ライブラリ（例：`core.architecture.mtac.ModalAssertion`）を監査するには、次のようにします。

1. `core/architecture/` 配下の対応する解析ライブラリファイルを開きます。
2. そのファイルが §2 バンド 3 の `pin_<module>_module_present` ロスターに含まれていることを確認します。
3. ヘルパー存在確認ピン（`counterfactual` / `adjunction` / `yoneda` に対する `pin_<helper>_helpers_present`）がその cog のエクスポートされたヘルパーをカバーしていることを確認します。
