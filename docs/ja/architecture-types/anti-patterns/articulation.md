---
sidebar_position: 3
title: "境界 / ライフサイクル / ケイパビリティ存在論 + CVE 分節衛生（AP-011..AP-026 + AP-033..AP-040）"
description: "境界、ライフサイクル、ケイパビリティ存在論のアンチパターン（AP-011..AP-026）および CVE 分節衛生バンド（AP-033..AP-040）: 階層許容性、境界不変条件、メッセージ宣言、認証、決定論性、ケイパビリティフレーバー、ライフサイクル推移性、宣言ドリフト、基盤整合性、および CVE 分節規律。"
slug: "/ja/docs/architecture-types/anti-patterns/articulation"
locale: "ja"
canonicalId: "architecture-types/anti-patterns/articulation"
canonicalSha256: "1ddb5d6f5c568d50"
---

# 境界 / ライフサイクル / ケイパビリティ存在論 + CVE 分節衛生（AP-011..AP-026 + AP-033..AP-040） {#boundary-lifecycle-capability-ontology-cve-articulation-hygiene-ap-011-ap-026-ap-033-ap-040}

本ページでは、2 つのバンドから成る **24 個のアンチパターン**を扱います。

- **AP-011..AP-026（16 パターン）** — 境界 / ライフサイクル / ケイパビリティ存在論。これらは**ケイパビリティ存在論**（線形 / アフィン / 関連 / 無制限の各フレーバー）、**境界規律**（メッセージ宣言、認証、不変条件）、および**ライフサイクル / 基盤の推移性**（推移的引用連鎖、宣言と本体の乖離、基盤と内容の整合性）に関わります。
- **AP-033..AP-040（8 パターン）** — CVE 分節衛生（articulation-hygiene）。これらは cog がその構成的（Constructive）/ 検証可能（Verifiable）/ 実行可能（Executable）な解消をどのように*分節化（articulate）*するかに関わります — 撤回済み引用の使用、成熟計画なき仮説、成熟コーパス内の解釈、観測者なりすまし、無際限な監査、暗黙の基盤（substrate）、アンカリングの過剰拡張、および明示的な演算子証人のない自己参照が含まれます。

本ページのパターンは、**arch-check**（`Shape` と [`DiagnosticContext`](../../reference/glossary) に対する cog ごとの述語）または **post-arch**（cog グラフを走査する推移的述語）のいずれかで発火します。

各エントリでは `crates/verum_kernel/src/arch_anti_pattern.rs` で強制される述語を言い換えて説明します。全 46 パターンのカタログ索引については、[アンチパターン概要](./overview.md)および[カタログ索引](./coherence.md)を参照してください。

---

## AP-011 — AbsoluteBoundaryAttempt {#ap-011}

**重大度:** エラー · **フェーズ:** arch-check · **バンド:** ontology

**述語.** `Shape.stratum ≠ MsfsStratum.LAbs`。`stratum: MsfsStratum.LAbs` を宣言する cog は AFN-T α（MSFS 定理 5.1）に違反します。絶対基盤階層（absolute foundation stratum）は構成上、一様に空です。

**重要な理由.** `LAbs` は MSFS 階層における「階層の外部」を示すマーカーです。`LAbs` への帰属を*主張*する cog は、AFN-T α が反証するものを主張していることになります。このチェックは暗黙の階層破損から[リフレクションタワー](../../verification/reflection-tower)を保護します。

**是正策.** モジュライ空間における cog の実際の位置に応じて、階層を `{LFnd, LCls, LClsTop}` のいずれかに変更します。

---

## AP-012 — InvariantViolation {#ap-012}

**重大度:** エラー · **フェーズ:** post-arch · **バンド:** ontology

**述語.** `forall (boundary, invariant, holds) ∈
DiagnosticContext.boundary_invariant_status. holds == true`。`preserves` に宣言されたすべての `BoundaryInvariant`（`AllOrNothing`、`DeterministicSerialisation`、`AuthenticatedFirst`、`BackpressureHonoured`、`CustomInvariant(Text)`）は、cog の実装によって保存されなければなりません。

**重要な理由.** 境界不変条件は両側が固定する契約です。`AllOrNothing` を*宣言*しながら部分状態トラフィックを許容する境界は、トランザクションセマンティクスが不健全です — 下流のコンシューマは契約が遵守されることに依存しています。

**是正策.** `preserves` からその不変条件を削除する（緩和された契約を認める）か、それを遵守するように本体を再構成します（たとえば状態更新をコーディネータまたは二相コミットでラップします）。

---

## AP-013 — DanglingMessageType {#ap-013}

**重大度:** エラー · **フェーズ:** arch-check · **バンド:** ontology

**述語.** `DiagnosticContext.dangling_message_types.is_empty()`。cog 本体が送受信するすべてのモジュール間メッセージ型は、境界の `messages_in` または `messages_out` リストで宣言されていなければなりません。

**重要な理由.** 未宣言のモジュール間トラフィックは暗黙のスキーマドリフトを引き起こします。コンシューマはエッジを通過するデータを検証できず、監査ツールも送信側と受信側の互換性を検証できません。

**是正策.** 境界を通過するすべての型を、宣言された `MessageType`（たとえば `core.architecture.types` の `MessageType.TypedMessage(name, schema_hash)`）として、型付きの `WireEncoding`（`VerumNative`、`ProtoBuf(Text)`、`JsonEncoding(Text)`、または `MsgPack`。正当化のない `RawBytes` は避けること）と組み合わせて境界の `messages_in` / `messages_out` リストに追加します。

---

## AP-014 — UnauthenticatedCrossing {#ap-014}

**重大度:** エラー · **フェーズ:** arch-check · **バンド:** ontology

**述語.** `boundary.physical_layer == BoundaryPhysicalLayer.NetworkLayer ⇒
BoundaryInvariant.AuthenticatedFirst ∈ boundary.invariants`（`DiagnosticContext.network_boundaries_without_auth` を介して検査）。すべてのネットワーク境界は `BoundaryInvariant.AuthenticatedFirst` を宣言しなければなりません。

**重要な理由.** 認証ファースト（authenticated-first）のないネットワークトラフィックは、信頼境界を越えて未認証のコマンドを許容してしまいます。このチェックは、ペイロード処理前のピア認証を明示的なアーキテクチャ要件とします。

**是正策.** 境界の `invariants` リストに `BoundaryInvariant.AuthenticatedFirst` を追加し、対応する認証機構（mTLS、TLS クライアント証明書、OAuth2 ベアラートークン、または SPIFFE アイデンティティ）を接続します。

---

## AP-015 — DeterministicViolation {#ap-015}

**重大度:** エラー · **フェーズ:** arch-check · **バンド:** ontology

**述語.** `DiagnosticContext.deterministic_violations.is_empty()`。`@deterministic` アノテーションが付与されたすべての関数は、非決定論的プリミティブ（システム時刻、乱数生成、ファイルシステムの mtime、またはネットワーク順序）を呼び出してはなりません。

**重要な理由.** `@deterministic` 関数はリプレイ検証および決定論的シミュレーションテスト（DST）を支えます。その出力は実行、ホスト、クロックドメインを越えて入力とシードの純粋な関数でなければなりません。

**是正策.** `@deterministic` を削除するか、非決定論的依存性を[コンテキスト](../../language/context-system)（`using [Clock, Rng]`）またはパラメータとして明示的に注入し、テストでは決定論的な実装を供給します。

---

## AP-016 — CapabilityDuplication {#ap-016}

**重大度:** エラー · **フェーズ:** arch-check · **バンド:** ontology

**述語.** `forall c : Linear ∈ Shape.requires.
multiplicity(c, Shape.exposes ∪ uses(cog)) ≤ 1`（`DiagnosticContext.linear_capability_duplications` を介して検査）。線形ケイパビリティ（`@quantity(1)`）は 1 つの束縛につき最大 1 回しか消費できません。

**重要な理由.** 線形性（linearity）は多重度 1 を意味します。線形ケイパビリティを 2 回使用することは新たなケイパビリティを偽造するのと同等であり、ATS-V のリソース会計を支える部分構造論理（substructural-logic）規律に違反します。

**是正策.** ケイパビリティを 1 回だけ消費するか、複製が許容される場合は束縛を `@quantity(1)` から `@quantity(omega)` へ昇格させるか、リソースが分割に対応している場合は明示的な分割コンビネータを使用します。

---

## AP-017 — OrphanCapability {#ap-017}

**重大度:** 警告 · **フェーズ:** arch-check · **バンド:** ontology

**述語.** `forall c : Relevant ∈ Shape.requires.
exercised(c, body(cog))`（`DiagnosticContext.relevant_capability_orphans` を介して検査）。`requires` で宣言された関連（Relevant）ケイパビリティは、cog 本体の少なくとも 1 箇所で行使されなければなりません。

**重要な理由.** 関連ケイパビリティは「少なくとも 1 回使用される」という契約を伴います。未使用の関連ケイパビリティは、デッドコードが存在するか、cog が実際に必要とする以上に過大な古い `requires` 宣言が残っていることを示しています。

**是正策.** `requires` から孤立したケイパビリティを削除するか、本体に欠落している消費箇所を追加します。

---

## AP-018 — MissingHandoff {#ap-018}

**重大度:** エラー · **フェーズ:** post-arch · **バンド:** ontology

**述語.** すべての合成 `A ⊗ B` について、`B.requires ⊆ A.exposes`（`DiagnosticContext.composition_handoff_gaps` を介して検査）。`composes_with` に含まれるピア cog が要求するすべてのケイパビリティは、受け渡し（handoff）において公開されていなければなりません。

**重要な理由.** 送信元 cog が公開していないケイパビリティをピアが要求している場合、合成 `A ⊗ B` は型検査を通過できません。記録されていない受け渡しは、監査ツールからケイパビリティのフローを隠蔽してしまいます。

**是正策.** 欠落しているケイパビリティを `exposes` に追加するか、`composes_with` からそのピアを削除して受け渡しを提供する中間 cog を経由させます。

---

## AP-019 — FoundationDowngrade {#ap-019}

**重大度:** エラー · **フェーズ:** post-arch · **バンド:** ontology

**述語.** `forall (A → ... → B) ∈ proof_chain.
A.foundation.strength ≥ B.foundation.strength ∨
exists bridge(A, B)`（`DiagnosticContext.foundation_downgrades` を介して検査）。直接的であれ推移的であれ、証明連鎖は明示的な関手ブリッジ（functor-bridge）なしにステップ間で基盤を暗黙のうちにダウングレードしてはなりません。

**重要な理由.** 基盤が厳密に弱いピアと合成すると、荷重を担う証明が暗黙のうちに降格されます。推移的なケースでは、`Cubical → HoTT → ZFC` のようなマルチホップ連鎖が局所的には妥当に見えながらも、エンドツーエンドでは基盤を低下させてしまうことがあります。

**実装.** このチェックは直接の 1 ホップエッジサーフェスと、`verum_kernel::arch_transitive::for_each_transitive_peer` に支えられた推移層の双方で実行されます。間接的な違反は `depth ≥ 2` とともに `PhaseInputs.foundation_downgrades` に現れ、AP-019 チェッカが両方のソースを消費します。[監査プロトコル → 推移的ピア解決層](../audit-protocol#10-the-transitive-peer-resolution-layer)を参照してください。

**是正策.** `@framework(bridge_corpus, ...)` または `@arch_corpus(foundation_bridges: [...])` を通じて引用される関手ブリッジを追加するか、証明連鎖全体を通じて互換性のある基盤に揃えます。

---

## AP-020 — TimeBoundLeakage {#ap-020}

**重大度:** エラー · **フェーズ:** arch-check · **バンド:** ontology

**述語.** `forall c : TimeBound ∈ Shape.requires.
exercised_within(c.until, c)`（`DiagnosticContext.time_bound_leaks` を介して検査）。`Capability.TimeBound` は、宣言された TTL を超えて使用してはなりません。

**重要な理由.** 宣言された有効期限を過ぎて時間制約付きケイパビリティを使用することは、ケイパビリティ生存期間における解放後使用（use-after-free）に相当します。発行側は呼び出し箇所が実行される前に権利が失効しているものと想定しているためです。

**是正策.** 発行スコープを狭めるか使用ウィンドウをカバーするように TTL を調整するか、あるいは遅延した操作を新たな時間制約付きケイパビリティを取得する別の cog に分離します。

---

## AP-021 — PersistenceMismatch {#ap-021}

**重大度:** 警告 · **フェーズ:** arch-check · **バンド:** ontology

**述語.** `forall c : Persist ∈ Shape.requires.
durable(operations_under(c))`（`DiagnosticContext.persistence_mismatches` を介して検査）。`Capability.Persist` 宣言は、永続的セマンティクスを持つ操作に対応していなければなりません。

**重要な理由.** インメモリバッファへの書き込みに対して `Capability.Persist(PersistenceMedium.Disk(path))`（または `capability_persist_disk(path)`）を宣言すると、耐久性保証を誇張することになります。プロセス終了時に状態が揮発するにもかかわらず、監査記録には永続化済みとして記録されてしまいます。

**是正策.** 操作に耐久性バリア（fsync、データベースコミット、または永続ログ追記）を追加するか、`Persist` を `Write` のような非永続ケイパビリティに置き換えます。

---

## AP-022 — CapabilityLaundering {#ap-022}

**重大度:** エラー · **フェーズ:** post-arch · **バンド:** ontology

**述語.** `DiagnosticContext.capability_laundering_chain_length < 2`。ホップごとの明示的な正当化を欠いたまま中間 cog を介して行われるマルチホップの権限昇格連鎖（`Escalate → Persist → Network` など）は拒否されます。

**重要な理由.** ケイパビリティロンダリング（capability laundering）は、マルチホップの権限昇格のアーキテクチャ上の類似物です。連鎖の末尾で行使される実効権限が、単一の宣言によって明示的に正当化された範囲を超えてしまいます。

**是正策.** 権限を昇格させる各ホップを、送信元 cog の `composes_with` / `exposes` リストおよび受信側 cog の `requires` リストで明示的に宣言するか、連鎖をレビュー可能な単一の昇格箇所に統合します。

---

## AP-023 — FoundationForgery {#ap-023}

**重大度:** エラー · **フェーズ:** post-arch · **バンド:** ontology

**述語.** `DiagnosticContext.foundation_forgeries.is_empty()` — `Shape.foundation` は、cog 内の `@framework(...)` 宣言によって引用される公理コーパスと一致しなければなりません。

**重要な理由.** `foundation: Foundation.Hott` を宣言しながら ZFC を必要とする公理を引用する cog は、誤ったメタ理論的宇宙から仮定をインポートしており、局所的な証明コーパスを矛盾させてしまいます。

**是正策.** 引用するコーパスを宣言された基盤に合わせるか、引用するコーパスに一致するよう `Shape.foundation` を変更するか、あるいは明示的な基盤ブリッジを挿入します。

---

## AP-024 — TransitiveLifecycleRegression {#ap-024}

**重大度:** エラー · **フェーズ:** post-arch · **バンド:** ontology

**述語.** `forall path = (A_1 → ... → A_n) ∈ citation_chain.
A_1.lifecycle.rank() ≤ A_n.lifecycle.rank()`。cog は、厳密に低いライフサイクル順位の成果物を推移的に引用してはなりません（到達可能な終端 cog のいずれかが `lc.rank() < self_rank` を満たすたびに違反が発火します）。これは [AP-009 LifecycleRegression](./classical.md#ap-009) をマルチホップ連鎖へ持ち上げたものです。

**重要な理由.** 定理 `[T]` が条件付き `[C]` を引用し、それがさらに仮説 `[H]` や解釈 `[I]` を引用している場合、直接の引用が無害に見えても、その定理は未証明の基盤の上に立っていることになります。

**実装.** `Session.arch_shape_registry` 上を循環防止機構と `MAX_TRANSITIVE_DEPTH = 32` を備えて深さ優先走査する `verum_kernel::arch_transitive::resolve_transitive_lifecycle_regressions` を通じて検査されます。depth-1 の退行は AP-009 によって捕捉され、マルチホップ連鎖（`depth ≥ 2`）は中間 cog パスを保持したまま `PhaseInputs.transitive_lifecycle_regressions` に出力されます。

**是正策.** 連鎖内のすべてのリンクを少なくとも引用元成果物の順位まで成熟させるか、引用している依存関係を撤回 / ダウングレードします。

---

## AP-025 — DeclarationDrift {#ap-025}

**重大度:** 警告（AT-5 不正形式 `consumes` エントリについてはエラー） · **フェーズ:** arch-check · **バンド:** ontology

**述語.** `Shape == infer_shape(body(cog))`（`DiagnosticContext.declaration_drift` を介して検査）、かつ `Shape.consumes` 内のすべてのエントリは `<resource>/<positive_int> <unit>`（ただし `unit ∈ {bytes, ops, ms, ns}`）に一致しなければなりません（`check_consumes_format_v` によって検査され、`Error` 重大度で `AP-025` を出力します）。

**重要な理由.** 宣言ドリフト（declaration drift）は、`@arch_module(...)` のフィンガープリントが本体の実際の動作と食い違っていることを意味します — 使用中のケイパビリティの欠落（隠れたサーフェス）か、未使用のケイパビリティの主張（古いフットプリント）のいずれかです。自由形式の `consumes` 文字列も下流のリソース会計を破壊します。

**是正策.** 推論された Shape に一致するように `@arch_module(...)` を更新する（または宣言に一致するよう本体を調整する）とともに、`consumes` エントリを正準形式（たとえば `"randomness/16384 bytes"` や `"compute/1000000 ops"`）に書き換えます。

---

## AP-026 — FoundationContentMismatch {#ap-026}

**重大度:** エラー · **フェーズ:** arch-check · **バンド:** ontology

**述語.** `forall (construct, f) ∈
DiagnosticContext.foreign_foundation_constructs.
f.directly_subsumed_by(&Shape.foundation)`。本体内で使用されるすべての基盤固有の構成要素は、cog の宣言された基盤、またはそれに直接包含される基盤（恒等関係、`Mltt → Cic`、`Hott → Cubical`）に属していなければなりません。

**重要な理由.** AP-023 が宣言とコーパスのレベルで基盤偽造を検査するのに対し、AP-026 は本体内部における他基盤の構成要素そのもの（たとえばブリッジなしに HoTT 宣言の cog 内で使用された CIC 専用エリミネータ）を捕捉します。

**是正策.** その構成要素のための基盤ブリッジを挿入するか、それを包含する基盤へ `Shape.foundation` を変更するか、宣言された基盤に固有の構成要素を用いて本体を書き換えます。

---

## CVE 分節衛生バンド（AP-033 .. AP-040） {#cve-articulation-hygiene-band-ap-033--ap-040}

CVE 分節衛生バンドは、[CVE アーキテクチャ](../cve/overview.md)の荷重を担う概念を運用可能にするものです。すなわち、[E 軸の 3 つの意味](../cve/three-axes.md#three-senses)、[7 記号の分節規律](../cve/seven-symbols.md)、[認知基盤（cognitive substrate）の開示](../cve/overview.md#substrate-disclosure)、[形式的アンカリング境界](../cve/overview.md#anchoring-disclosure)、[宣言された目的に基づく監査の停止](../cve/overview.md#purpose-disclosure)、L6 レジスタ規律、および自己参照に対する演算子+不動点規則です。AP-040 は[アーキテクチャ改訂不変条件 **R4**](../cve/architectural-revisions.md) を強制します。

このバンド内のパターンは、**arch-check**（`Shape.lifecycle` と `Shape.declarations` を検査する cog ごとの述語）または **post-arch**（グラフおよび記録の検査）のいずれかで発火します。

---

## AP-033 — RetractedCitationUse {#ap-033}

**重大度:** エラー · **フェーズ:** post-arch · **バンド:** cve-ah

**述語.** `¬ matches(Shape.lifecycle, Lifecycle.Retracted(..)) ⇒
forall (_, lc) ∈ DiagnosticContext.cited_lifecycles.
¬ matches(lc, Lifecycle.Retracted(..))`。アクティブな（撤回されていない）cog は、`[✗]` `Lifecycle.Retracted` の cog を引用してはなりません。

**重要な理由.** [AP-009 LifecycleRegression](./classical.md#ap-009) とは異なります。AP-009 は順位の退行全般に対して発火しますが、AP-033 は引用元の順位にかかわらず `[✗]` の引用に対して特異的に発火します。撤回の理由フィールドは荷重を担っており、暗黙的な引用は [cve-architecture 仕様 §3.5](../cve/seven-symbols.md#37-retracted--withdrawn) に定められた監査記録の負例（negative-example）としての役割を損ないます。

**是正策.** 引用を削除するか、撤回レコードで宣言された代替成果物へ移行します。

---

## AP-034 — HypothesisWithoutMaturationPlan {#ap-034}

**重大度:** strict モードではエラー、それ以外では警告 · **フェーズ:** arch-check · **バンド:** cve-ah

**述語.**
`matches(Shape.lifecycle, Lifecycle.Hypothesis(..)) ⇒
DiagnosticContext.has_plan_attribute`。

**重要な理由.** [cve-architecture 仕様 §3.5](../cve/seven-symbols.md#3-5-h-hypothesis-speculative-with-a-plan) に従い、`[H]` Hypothesis（仮説）は分節化された成熟パスへの構造的コミットメントを伴います。`@plan(...)` がない場合、その cog は運用上 `[I]` Interpretation（解釈）— 未認識の CVE 違反者 — へと劣化してしまいます。

**是正策.** cog に `@plan(target: "...", milestones: [...])` を追加するか、明示的に `Lifecycle.Interpretation("...")` へダウングレードします。

---

## AP-035 — InterpretationInMatureCorpus {#ap-035}

**重大度:** エラー · **フェーズ:** arch-check · **バンド:** cve-ah

**述語.**
`matches(Shape.lifecycle, Lifecycle.Interpretation(..)) ⇒
¬ Shape.strict ∧ ¬ DiagnosticContext.in_mature_corpus`。

**重要な理由.** [cve-architecture 仕様 §3.4 + §6.7 L6](../cve/seven-layers.md#9-l6--the-frame-itself) に従い、成熟したコーパスや strict なコーパスには `[I]` エントリがゼロでなければなりません。`[I]` ステータスは、3 つの CVE 軸すべてが欠如しており形式化計画もないことを示します。すべての `[I]` は、証明する（`[T]`/`[C]`）、`@plan(...)` 付きで `[H]` にダウングレードする、または cog を削除することによって閉じてください。

**是正策.** strict コーパスや成熟コーパス内に `[I]` エントリを残すのではなく、上記 3 つの変換のいずれかを適用します。

---

## AP-036 — ObserverImpersonation {#ap-036}

**重大度:** エラー · **フェーズ:** post-arch · **バンド:** cve-ah

**述語.** `DiagnosticContext.observer_role_register_mismatches.is_empty()`。監査記録内の観測者タグ付き出力はすべて、そのアサーションレジスタが宣言された観測者ロールと一致していなければなりません。

**重要な理由.** [cve-architecture 仕様 §6.7 L6 + §16](../cve/articulation-hygiene.md) に従い、観測者ロール間でのレジスタ衝突（たとえば、`Auditor` または `Architect` レジスタにおけるアーキテクチャ Shape の主張に `EndUser` アサーションが付与されている場合など）は、監査記録に暗黙の欠陥をもたらします。[AP-029 MissedAdjoint](./mtac.md#ap-029) とは異なります。AP-029 は対になっていないリファクタリングに対して発火し、AP-036 は監査記録の散文における観測者/レジスタの不一致に対して発火します。

**是正策.** アサーション内容に一致するものへ観測者ロールを絞り込むか、アサーションがどの層を対象としているかを明示するよう修飾します。これは分節レビューの基準であり、`verum audit --bundle` はこの性質の普遍的な L6 証明を確立するものではありません。

---

## AP-037 — BoundlessAudit {#ap-037}

**重大度:** エラー · **フェーズ:** arch-check · **バンド:** cve-ah

**述語.**
`Shape.strict ⇒ Shape.declarations.is_some() ∧ Shape.declarations.purpose.is_some()`。

**重要な理由.** [cve-architecture 仕様 §14.6](../audit-protocol.md#purpose-termination) に従い、監査は宣言された `Purpose` に対して停止します。これがない場合、プロトコルには停止基準がなくなり、際限のない磨き上げ（open-ended polishing）へと退化します。

**是正策.** `@arch_module(declarations: ...)` 内に `Purpose` を追加します。

```verum
@arch_module(
    strict: true,
    cve_closure_C: "my_app.service.new",
    cve_closure_V_strategy: VerifyStrategy.Formal,
    cve_closure_E: "verum test",
    declarations: ShapeDeclarations {
        purpose: Maybe.Some(Purpose {
            role: "order_validation",
            k_min: CveThresholdK.FullWitness,        // または TypedSchema, ReferenceImplBounded
            v_min: CveThresholdV.TypecheckPlusTests, // または FullFormalProof, NamedCertification
            e_min: CveThresholdE.StructurallyReady,  // または DeployedInOneEnv, FunctorialOnly
        }),
        ..shape_declarations_empty()
    },
)
module my_app.service;
```

---

## AP-038 — ImplicitSubstrate {#ap-038}

**重大度:** エラー · **フェーズ:** arch-check · **バンド:** cve-ah

**述語.**
`(matches(Shape.lifecycle, Lifecycle.Theorem(..)) ∧ Shape.strict) ⇒
Shape.declarations.substrate.is_some()`。

**重要な理由.** [cve-architecture 仕様 §1.5](../cve/overview.md#substrate-disclosure) に従い、認知基盤（cognitive substrate）を宣言することは運用衛生の一部です — CVE は自身を中立で普遍的な装置として提示するのではなく、その分析モードを開示します。

**是正策.** `@arch_module(declarations: ...)` に `substrate` を追加します。

```verum
@arch_module(
    lifecycle: Lifecycle.Theorem("v1.0"),
    strict: true,
    cve_closure_C: "my_app.proof.witness",
    cve_closure_V_strategy: VerifyStrategy.Certified,
    cve_closure_E: "verum audit --arch-discharges",
    declarations: ShapeDeclarations {
        substrate: Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
        // ... または HolisticRelational, ActionCentric, TraditionTransmitting
        ..shape_declarations_empty()
    },
)
module my_app.proof;
```

---

## AP-039 — AnchoringOverextension {#ap-039}

**重大度:** strict モードではエラー、それ以外では警告 · **フェーズ:** arch-check · **バンド:** cve-ah

**述語.**
`(matches(Shape.lifecycle, Lifecycle.Theorem(..)) ∧ ¬ in_chl_domain(Shape.foundation))
⇒ Shape.declarations.anchoring.is_some()`。

CHL ドメインは `{ZfcTwoInacc, Cic, Mltt, Hott, Cubical, Eff}` です。`CustomFoundation(name, corpus)` は CHL ドメインの**外側**にあります。

**重要な理由.** [cve-architecture 仕様 §4.5](../cve/overview.md#anchoring-disclosure) に従い、CVE 法をカリー・ハワード・ローヴェア（Curry-Howard-Lawvere）アンカリングの範囲外（オートマトン理論、制御理論、分散プロトコル、機能システム、制度設計）へ拡張するには明示的な宣言が必要です。これにより、成果物が自身の満たしていない CHL セマンティクスを暗黙のうちに継承することを防ぎます。

**是正策.** `Lifecycle.Theorem(...)` cog が非 CHL カスタム基盤のもとで動作する場合は、常に `ShapeDeclarations` 内に `anchoring` を指定します。現在 `verum_kernel::arch_parse::parse_foundation` は `@arch_module(foundation: ...)` において 6 つの正規 CHL 裸バリアント（`ZfcTwoInacc`、`Hott`、`Cubical`、`Cic`、`Mltt`、`Eff`）のみを受理し、`CustomFoundation(...)` を `ArchParseError.UnknownVariant` として拒否するため、カスタム基盤は `ModuleShape` 上でプログラム的に構築します（または属性宣言と並べて `@framework(<corpus>, "<citation>")` で引用します）。

```verum
mount core.architecture.types.{
    FormalAnchoring, Foundation, Lifecycle, ModuleShape,
    ShapeDeclarations, shape_declarations_empty,
    shape_default_for_unannotated,
};

public fn automaton_shape() -> ModuleShape {
    ModuleShape {
        lifecycle:  Lifecycle.Theorem("v1.0"),
        foundation: Foundation.CustomFoundation("automata", "dfa_corpus"),
        declarations: Maybe.Some(ShapeDeclarations {
            anchoring: Maybe.Some(FormalAnchoring.AutomataTheory),
            // ... または ControlTheory, DistributedProtocols, FunctionalSystems,
            //     InstitutionalDesign, CustomAnchoring("...")
            ..shape_declarations_empty()
        }),
        ..shape_default_for_unannotated()
    }
}
```

外部コーパスが CHL の外側にあるモジュールで `@arch_module(...)` を使用する場合は、`@framework(dfa_corpus, "...")` を付与し、属性上で直接 `declarations: ShapeDeclarations { anchoring: Maybe.Some(FormalAnchoring.AutomataTheory), ..shape_declarations_empty() }` を宣言してください。

---

## AP-040 — SelfReferenceWithoutOperator {#ap-040}

**重大度:** strict モードではエラー、それ以外では警告 · **フェーズ:** arch-check · **バンド:** cve-ah

**述語.**
`(self_path ∈ shape.composes_with
   ∨ ∃ c ∈ shape.exposes ∪ shape.requires.
       capability_target_text(c) ⊇ self_path)
⟹ shape.declarations.self_reference.is_some()`、
ここで `self_path` は cog の完全修飾モジュールパス（`DiagnosticContext.self_module_path`。空の場合は検出をスキップ）です。

**重要な理由.** [cve-architecture 仕様 §16](../cve/articulation-hygiene.md#self-reference-spec) の分節衛生に従い、すべての自己言及的主張（self-X claim）は、引用された不動点クラス定理を伴う `(operator T_X, fixed point Fix(T_X))` として再分節化されなければなりません。裸の自己言及的アサーション（cog が `composes_with` で自身を引用する、あるいはケイパビリティで自身のパスを対象とする）は、証人がなければ不健全な循環構成と区別できません。AP-040 は[アーキテクチャ改訂不変条件 **R4**](../cve/architectural-revisions.md#7-open-invariants) を強制します。

**検出範囲.** このチェックは次の 3 つのテキストサーフェスを検査します。

1. `shape.composes_with` — 直接の自己引用。
2. `shape.exposes` および `shape.requires` — ターゲットテキストに `self_path` を含む `Read`/`Write` リソースタグおよび `CustomCapability` タグ:
   - `synarc.governance.constitution` によって宣言された `Capability.Read(ResourceTag.Database("synarc.governance.constitution"))`。
   - パスが `<self>` に一致する cog によって宣言された `Capability.CustomCapability("synarc:holon/<self>")`。
3. このチェックは意味論的ではなく**文字列レベル**です。複数 cog にわたる循環は [AP-003 `DependencyCycle`](./classical.md#ap-003) によって捕捉されます。

**是正策.** `core.architecture.types` の `FixpointClass` スマートコンストラクタ（`verum_kernel::arch_parse::parse_fixpoint_class` によってパースされる）のいずれかを使用し、`@arch_module(...)` に `declarations.self_reference: Maybe.Some(...)` を追加します。

```verum
@arch_module(
    composes_with: ["synarc.governance.constitution"],
    declarations: ShapeDeclarations {
        self_reference: Maybe.Some(SelfReferenceWitness {
            operator:       "path.to.operator_cog",     // T_X
            fixed_point:    "path.to.fixed_point_cog",  // Fix(T_X)
            fixpoint_class: fixpoint_class_banach(),
            // または fixpoint_class_tarski() / fixpoint_class_adamek()
            // あるいは fixpoint_class_custom_fixpoint("citation")
        }),
        ..shape_declarations_empty()
    },
)
module synarc.governance.constitution;
```

`FixpointClass` はレコード `{ category: FixpointCategory, endomorphism_class: EndomorphismClass, theorem: FixpointTheorem }` であり、そのスマートコンストラクタは `Fix(T_X)` の存在性（および該当する場合は一意性）を解消する定理を選択します。

| スマートコンストラクタ | `FixpointTheorem` | 圏 & 自己準同型クラス |
|---|---|---|
| `fixpoint_class_banach()` | `Banach` | `CompleteMetricSpace` · `Contracting` |
| `fixpoint_class_tarski()` | `Tarski` | `CompleteLattice` · `Monotone` |
| `fixpoint_class_adamek()` | `Adamek` | `CocompleteCategory` · `ContinuousFunctor` |
| `fixpoint_class_custom_fixpoint(citation)` | `Custom(citation)` | ユーザー引用定理（`@framework(...)` が必要） |

演算子 cog は `Conditional` 以上のライフサイクルを持ち、引用された不動点クラスの責務を解消しなければなりません。

**具体例.** 証人のない憲章改正 cog と証人のある憲章改正 cog の比較:

```verum
// strict モードで AP-040 をトリガーする:
@arch_module(
    composes_with: ["synarc.governance.constitution"],  // SELF
    strict:        true,
    cve_closure_C: "synarc.governance.constitution.ratify",
    cve_closure_V_strategy: VerifyStrategy.Certified,
    cve_closure_E: "verum audit --arch-discharges",
    // declarations を省略
)
module synarc.governance.constitution;
```

```verum
// 許容される（改正演算子の不動点としての憲章）:
@arch_module(
    composes_with: ["synarc.governance.constitution"],
    strict:        true,
    cve_closure_C: "synarc.governance.constitution.ratify",
    cve_closure_V_strategy: VerifyStrategy.Certified,
    cve_closure_E: "verum audit --arch-discharges",
    declarations: ShapeDeclarations {
        self_reference: Maybe.Some(SelfReferenceWitness {
            operator:       "synarc.governance.amendment_operator",
            fixed_point:    "synarc.governance.constitution",
            fixpoint_class: fixpoint_class_banach(),
        }),
        ..shape_declarations_empty()
    },
)
module synarc.governance.constitution;
```

2 番目の形式は、裸の自己言及をバナッハの不動点定理の下での `synarc.governance.amendment_operator` の唯一の不動点として再分節化しています。改正演算子 cog が縮小係数の境界を解消するため、証人が存在する AP-040 はこの cog を許容します。

---

## 関連項目 {#see-also}

- [アンチパターンカタログ概要](./overview.md) — 全 46 エントリの表と証明の誠実性バンド（AP-041..AP-046）を含む索引ページ。
- [ケイパビリティ / 合成コア（AP-001..AP-010）](./classical.md)
- [様相・時相アンチパターン（AP-027..AP-032）](./mtac.md)
- [リフレクションタワー](../../verification/reflection-tower) — AP-011（`LAbs`）の MSFS 定理 5.1 による裏付け。
- [3 層参照モデル](../../language/memory-model) — AP-016 `CapabilityDuplication` に関連する部分構造規律。
- [CVE 概要](../cve/overview.md) — CVE-AH バンド（AP-033..AP-040）によって運用可能になるプリミティブ。
- [監査プロトコル — 目的による停止](../audit-protocol.md#purpose-termination) — AP-037 の停止規律。
- [分節衛生 — 自己参照](../cve/articulation-hygiene.md#self-reference-spec) — AP-040 の背後にある演算子+不動点規律。
- [アーキテクチャ改訂記録 — R4 閉包](../cve/architectural-revisions.md) — AP-040 によって強制される不変条件。
