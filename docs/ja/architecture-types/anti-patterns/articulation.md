---
sidebar_position: 3
title: "境界 / ライフサイクル / ケイパビリティ存在論 + CVE 分節衛生（AP-011..AP-026 + AP-033..AP-040）"
description: "ATS-V アンチパターンの中間バンドおよび CVE 分節衛生バンド: 階層許容性、境界不変条件、ワイヤエンコーディング、認証、ケイパビリティフレーバー、ライフサイクル推移性、宣言ドリフト、基盤・内容整合性、撤回済み引用の使用、計画なき仮説、観測者なりすまし、無際限な監査、暗黙の基盤（Substrate）、アンカリングの過剰拡張、演算子なき自己参照。"
slug: "/ja/docs/architecture-types/anti-patterns/articulation"
locale: "ja"
canonicalId: "architecture-types/anti-patterns/articulation"
canonicalSha256: "d0a9e6a4873dee0e"
---

# 境界 / ライフサイクル / ケイパビリティ存在論 + CVE 分節衛生（AP-011..AP-026 + AP-033..AP-040） {#boundary-lifecycle-capability-ontology-cve-articulation-hygiene-ap-011-ap-026-ap-033-ap-040}

本ページでは、隣接する 2 つのバンドから成る **24 個のアンチパターン**を扱います。

  - **AP-011..AP-026（16 パターン）** — 狭義の境界 / ライフサイクル / ケイパビリティ存在論。これらは**ケイパビリティ存在論**（線形 / アフィン / 関連 / 無制限の各フレーバー）、**境界規律**（ワイヤエンコーディング、認証、不変条件）、および**ライフサイクル / 基盤の推移性**（推移的引用連鎖、宣言と本体の乖離、基盤と内容の不一致）に関わります。
  - **AP-033..AP-040（8 パターン）** — CVE 分節衛生（articulation-hygiene）。これらは cog がその構成的（Constructive）/ 検証可能（Verifiable）/ 実行可能（Executable）な解消をどのように*分節化（articulate）*するかに関わります — 撤回済み引用の使用、成熟計画なき仮説、成熟コーパス内の解釈、観測者なりすまし、無際限な監査、暗黙の基盤（substrate）、アンカリングの過剰拡張、演算子なき自己参照が含まれます。

CVE 分節パターンは cog がその解消をどのように分節化するかを記述しており、既存の AP-011..026 バンドの分節規律と構造的に近接しているため、両バンドは単一ページに統合されました。バンドの履歴全体については [anti-patterns/coherence](./coherence.md) §2 を参照してください。

この統合バンド内のパターンは、**arch-check**（`Shape` と [`DiagnosticContext`](../../reference/glossary) のみを参照する cog ごとの述語）または **post-arch**（cog グラフを走査する推移的述語）のいずれかで発火します。

本ページでは、正準アンチパターンカタログおよびそのパターン別述語から各エントリの述語を言い換えて説明します。カタログの全体構造については[アンチパターン概要](./overview.md)を参照してください。

---

## AP-011 — AbsoluteBoundaryAttempt {#ap-011}

**重大度:** エラー · **フェーズ:** arch-check · **安定版導入:** v0.2

**述語.** `Shape.stratum ≠ MsfsStratum::LAbs`.
`stratum: LAbs` を宣言する cog は AFN-T α（MSFS 定理 5.1）に違反します。絶対基盤階層（absolute foundation stratum）は構成上、一様に空です。

**重要な理由.** `LAbs` は MSFS 階層における「階層の外部」を示すマーカーです。`LAbs` への帰属を*主張*するアルゴリズムは、AFN-T α が反証するものを主張していることになります。このチェックは暗黙の階層破損から[リフレクションタワー](../../verification/reflection-tower)を保護します。

**是正策.** モジュライ空間における cog の実際の位置に応じて、階層を `{LFnd, LCls, LClsTop}` のいずれかに変更します。

---

## AP-012 — InvariantViolation {#ap-012}

**重大度:** エラー · **フェーズ:** post-arch · **安定版導入:** v0.2

**述語.** `forall b : Boundary.
forall i ∈ b.invariants. preserves(traffic(b), i)`.
宣言されたすべての `BoundaryInvariant`（`AllOrNothing`、`DeterministicSerialisation`、`AuthenticatedFirst`、`BackpressureHonoured`、`Custom { name }`）は、その境界の実際のトラフィックによって保存されなければなりません。

**重要な理由.** 境界不変条件は両側が固定する契約です。`AllOrNothing` を*宣言*しながら部分状態トラフィックを許容する境界は、トランザクションセマンティクスが不健全です — 下流のコンシューマは契約が遵守されることに依存しています。

**是正策.** 境界宣言からその不変条件を削除する（緩和された契約を認める）か、それを遵守するようにトラフィックを再構成します（通常はコーディネータまたは二相コミットでラップします）。

---

## AP-013 — DanglingMessageType {#ap-013}

**重大度:** 警告 · **フェーズ:** arch-check · **安定版導入:** v0.2

**述語.** `forall m : MessageType ∈ boundary.messages.
exists e : WireEncoding ∈ boundary.wire_encoding. e.supports(m)`.
境界を跨いで伝達されるすべてのメッセージ型は、設定済みのワイヤエンコーディングを持たなければなりません。

**重要な理由.** エンコーディングのないメッセージ型は実装不能です。実行時に境界がメッセージをシリアライズできず、監査ツールも何が境界を通過しているかを検査できません。

**是正策.** `@arch_module(boundary: { wire_encoding: ProtoBuf { schema_path: "..." } })`、または他の 4 つの正準エンコーディング（`VerumNative`、`Json`、`MsgPack`、`RawBytes` — なお `RawBytes` 自体は明示的に正当化されない限りアンチパターンであることに注意してください）のいずれかを設定します。

---

## AP-014 — UnauthenticatedCrossing {#ap-014}

**重大度:** エラー · **フェーズ:** arch-check · **安定版導入:** v0.2

**述語.** `boundary.physical_layer = Network ⇒
BoundaryInvariant::AuthenticatedFirst ∈ boundary.invariants`.
すべての `Network` 境界は `AuthenticatedFirst` 不変条件を宣言しなければなりません。

**重要な理由.** 認証ファースト（authenticated-first）のないネットワークトラフィックは、セキュリティアーキテクチャの観点から典型的なアンチパターンです。未認証のコマンドを許容し、ほとんどの侵害カテゴリの根本原因となります。このチェックにより、契約がアーキテクチャ層で可視化されます。

**是正策.** 境界の不変条件に `BoundaryInvariant::AuthenticatedFirst` を追加し、対応する認証機構（TLS クライアント証明書、OAuth2 ベアラートークン、mTLS など）を接続します。

---

## AP-015 — DeterministicViolation {#ap-015}

**重大度:** エラー · **フェーズ:** arch-check · **安定版導入:** v0.2

**述語.** `Shape.tag = "dst_test" ⇒ ∀ deps. deterministic(deps)`.
決定論的シミュレーションテスト（DST）cog は、非決定論的プリミティブ（システム時刻、乱数、ネットワーク順序、ファイルシステム列挙順序）に依存してはなりません。

**重要な理由.** DST テストは再現性が極めて重要です。その判定はシードのみの関数でなければなりません。`Time::now()` や `Random::default()` を使用するテストは不安定な結果を生み、監査記録が信頼できなくなります。

**是正策.** 非決定性のソースを[コンテキスト](../../language/context-system)（`using [Clock, Rng]`）として注入し、テストハーネスで決定論的な実装を接続します。

---

## AP-016 — CapabilityDuplication {#ap-016}

**重大度:** エラー · **フェーズ:** arch-check · **安定版導入:** v0.2

**述語.** `forall c : Linear ∈ Shape.requires.
multiplicity(c, Shape.exposes ∪ uses(cog)) ≤ 1`.
線形ケイパビリティは最大 1 回しか使用できません。

**重要な理由.** 線形性（linearity）は多重度 1 を意味します。線形ケイパビリティを 2 回使用することは、Verum の安全性を支える部分構造論理（substructural logic）規律に違反します。

**是正策.** ケイパビリティを厳密に 1 回消費するか、そのケイパビリティで複製が許容される場合は `@quantity(1)` を `@quantity(omega)` に弱めます。

---

## AP-017 — OrphanCapability {#ap-017}

**重大度:** 警告 · **フェーズ:** arch-check · **安定版導入:** v0.2

**述語.** `forall c : Relevant ∈ Shape.requires.
exercised(c, body(cog))`.
`requires` で宣言された関連（Relevant）ケイパビリティは、cog 本体のどこかで実際に行使されなければなりません。

**重要な理由.** 関連ケイパビリティ（部分構造多重度 ≥ 1）は*使用されることが必須*です。孤立した関連ケイパビリティは、過剰に宣言されたサーフェス（削除すべき）か、欠落した実装（本体を修正すべき）のいずれかです。いずれにせよ、アーキテクチャが cog の実際の動作について嘘をついていることになります。

**是正策.** `requires` からそのケイパビリティを削除するか、本体に欠落している使用箇所を追加します。

---

## AP-018 — MissingHandoff {#ap-018}

**重大度:** エラー · **フェーズ:** post-arch · **安定版導入:** v0.2

**述語.** `forall composition c. c.passes_capability ⇒
c.target ∈ Shape.composes_with`.
別の cog にケイパビリティを受け渡す cog は、その cog を `composes_with` に列挙しなければなりません。

**重要な理由.** ケイパビリティの受け渡しは副作用を伴う合成です。受け取る側の cog が、送信元の cog の `composes_with` リストから監査ツールが追跡できないものを保持することになります。このチェックにより、すべての受け渡しがアーキテクチャ上で可視化されます。

**是正策.** 送信元の cog の `composes_with` リストに、受信側の cog の識別子を追加します。

---

## AP-019 — FoundationDowngrade {#ap-019}

**重大度:** エラー · **フェーズ:** post-arch · **安定版導入:** v0.2

**述語.** `forall (A → ... → B) ∈ proof_chain.
A.foundation.strength ≥ B.foundation.strength ∨
exists bridge(A, B)`.
直接的であれ推移的であれ、証明連鎖は明示的な関手ブリッジ（functor-bridge）なしにステップ間で基盤を暗黙のうちにダウングレードしてはなりません。

**重要な理由.** 基盤の強度は証明の合成に対して単調です。Cubical の証明を HoTT コンテキストにインポートすることはできますが、逆方向には保存契約を証明するブリッジが必要です。暗黙のダウングレードは、上流の基盤においてその証明がもはや荷重を担っていないという事実を隠蔽します。*推移的*なケースはさらに微妙です。`Cubical → HoTT → ZFC` という連鎖は、隣接する各エッジではローカルなブリッジ主張の下でパスしながらも、エンドツーエンドの合成では 2 階層も低下してしまいます。

**実装.** このチェックは 2 つの層で実行されます — （`peer_resolution` バンドに既に存在する）直接の 1 ホップエッジサーフェスに加え、`verum_kernel::arch_transitive::for_each_transitive_peer` に対して合成される推移層です。間接的な違反は `depth ≥ 2` を伴って `PhaseInputs.foundation_downgrades` に現れ、通常の AP-019 エミッタが両方のソースを消費します。[監査プロトコル → 推移的ピア解決層](../audit-protocol#10-the-transitive-peer-resolution-layer) を参照してください。

**是正策.** `@framework(bridge_corpus, ...)` を通じて引用される関手ブリッジを追加するか、証明連鎖全体をより弱い基盤で機能するように揃えます。

---

## AP-020 — TimeBoundLeakage {#ap-020}

**重大度:** 警告 · **フェーズ:** arch-check · **安定版導入:** v0.2

**述語.** `forall c : TimeBound ∈ Shape.requires.
exercised_within(c.until, c)`.
時間制約付きケイパビリティは、宣言された有効期限前に行使されなければなりません。

**重要な理由.** 行使される前に期限が切れてしまう可能性のある時間制約付きケイパビリティは、アーキテクチャレベルでのデッドコードです — どの境界も保護することなく監査予算を消費します。

**是正策.** 期限前にケイパビリティが行使されるように発行スコープを狭めるか、実際の使用ウィンドウをカバーするように有効期限ポリシーを延長します。

---

## AP-021 — PersistenceMismatch {#ap-021}

**重大度:** 警告 · **フェーズ:** arch-check · **安定版導入:** v0.2

**述語.** `forall c : Persist ∈ Shape.requires.
durable(operations_under(c))`.
`Persist` ケイパビリティは、実際に永続的セマンティクスを持つ操作を保護しなければなりません。

**重要な理由.** バッファへの書き込みしか行わない操作に対して `Persist { medium: Disk { path } }` を宣言することはカテゴリーエラーです。監査記録には「永続化済み」と記録される一方で、プロセス終了時に操作結果が蒸発してしまいます。

**是正策.** 操作を永続媒体（実際のディスク書き込み、データベースコミット、分散ログ追記）に移すか、ケイパビリティを非永続フレーバーにダウングレードします。

---

## AP-022 — CapabilityLaundering {#ap-022}

**重大度:** エラー · **フェーズ:** post-arch · **安定版導入:** v0.2

**述語.** `forall (A → B → C) ∈ capability_chain.
A.privilege ≤ C.privilege ⇒ visible_handoff(A, B) ∧ visible_handoff(B, C)`.
マルチホップの権限昇格は、すべてのステップで可視的な境界を通じて追跡可能でなければなりません。

**重要な理由.** ケイパビリティロンダリング（capability laundering）は、セキュリティコンテキストにおける権限昇格のアーキテクチャ上の類似物です。最終的な cog が、監査ツールから特定のソースに帰属させることのできない昇格された権限を持つことになります。記録が完全な連鎖を再構築できるよう、すべてのホップで受け渡す内容を宣言しなければなりません。

**是正策.** 権限を昇格させるすべての受け渡しを、送信元 cog の `composes_with` リストと受信側 cog の `requires` リストで明示的に宣言します。

---

## AP-023 — FoundationForgery {#ap-023}

**重大度:** エラー · **フェーズ:** post-arch · **安定版導入:** v0.2

**述語.** `Shape.foundation.consistent_with(cited_axioms)`.
`foundation: Hott` を宣言する cog は、HoTT が解釈できない基盤の `@framework(corpus, ...)` 公理を引用してはなりません。

**重要な理由.** 基盤偽造（foundation forgery）は最も見抜きにくいアーキテクチャ上の欠陥の 1 つです。Shape を読む監査者には「この cog は HoTT を使用している」と見える一方で、本体は ZFC + 追加の到達不能基数を必要とする公理に依存しています。監査判定は紙の上では荷重を担っているように見えて、実際にはそうではないことになります。

**是正策.** 引用するコーパスを宣言された基盤に合わせるか、宣言された基盤を、引用されたすべての公理を許容するものに変更します。

---

## AP-024 — TransitiveLifecycleRegression {#ap-024}

**重大度:** エラー · **フェーズ:** post-arch · **安定版導入:** v0.2

**述語.** `forall path = (A_1 → ... → A_n) ∈ citation_chain.
∀ i. A_i.lifecycle.rank() ≥ A_{i+1}.lifecycle.rank()`.
直接引用の退行規則（AP-009）を推移的連鎖に持ち上げたものです。

**重要な理由.** 定理 `[T]` が公準 `[P]` を正当に引用し、その公準が別の定理 `[T]` を正当に引用している場合でも、その連鎖が仮説 `[H]` を一度でも経由すれば、個々の引用に退行がなくても元の定理は仮説の強度を継承してしまいます。推移的走査がこれを表面化させます。

**実装.** この述語は、`Session.arch_shape_registry` 上を循環防止機構と `MAX_TRANSITIVE_DEPTH = 32` を備えて深さ優先走査する `verum_kernel::arch_transitive::resolve_transitive_lifecycle_regressions` を通じてチェックされます。フィルタは `depth ≥ 2` です。depth-1（直接）の退行は AP-009 によって捕捉されます。違反は完全な中間 cog パスとともに `PhaseInputs.transitive_lifecycle_regressions` に出力されるため、監査出力は連鎖を保持します。

**是正策.** 連鎖内のすべてのリンクを少なくとも引用元成果物の順位まで成熟させるか、推移的主張を断ち切る明示的なダウングレードマーカーを挿入します。

---

## AP-025 — DeclarationDrift {#ap-025}

**重大度:** エラー · **フェーズ:** arch-check · **安定版導入:** v0.2

**述語.** `Shape == infer_shape(body(cog))`.
宣言された `@arch_module(...)` の Shape は、cog 本体から推論された Shape と一致しなければなりません。

**重要な理由.** 宣言ドリフト（declaration drift）は包括的なアーキテクチャ上の欠陥です。本体が行っていることで宣言が捉えていないもの（およびその逆）はすべて、アーキテクチャレベルにおける虚偽となります。属性を読む監査者は真実を読んでいるのでなければなりません。

**是正策.** 本体に合わせて宣言を更新する（監査側の推奨修正）か、宣言が許容しない本体の内容を削除します。

---

## AP-026 — FoundationContentMismatch {#ap-026}

**重大度:** 警告 · **フェーズ:** arch-check · **安定版導入:** v0.2

**述語.** `forall construct ∈ body(cog).
construct.foundation ⊆ Shape.foundation.admitted_constructs()`.
cog の本体は、宣言されたものとは異なる基盤に属する言語構成要素を呼び出してはなりません。

**重要な理由.** ZFC 基盤の cog 内に Cubical 専用構成要素（`Path`、`hcomp`、`transp`）があるということは、cog の宣言が誤っているか、その構成要素が非形式的に使用されているかのいずれかを意味します。どちらの場合でも、監査ツールの基盤強度推論が誤ることになります。

**是正策.** `Shape.foundation` をその構成要素を許容するものに変更するか、他基盤の構成要素を避けるように本体を書き換えます。

---

## CVE 分節衛生バンド（AP-033 .. AP-040） {#cve-articulation-hygiene-band-ap-033--ap-040}

CVE-AH バンドは、ATS-V が最初の正準リリースで欠いていた [CVE アーキテクチャ](../cve/overview.md)の荷重を担う概念を運用可能にするものです。すなわち、[E 軸の 3 つの意味](../cve/three-axes.md#three-senses)、[7 記号の分節規律](../cve/seven-symbols.md)、[認知基盤（cognitive substrate）の開示](../cve/overview.md#substrate-disclosure)、[形式的アンカリング境界](../cve/overview.md#anchoring-disclosure)、[宣言された目的に基づく監査の停止](../cve/overview.md#purpose-disclosure)、L6 レジスタ禁止事項（§16）、および自己参照に対する演算子+不動点規律（§16）です。AP-040 は[アーキテクチャ改訂不変条件 **R4**](../cve/architectural-revisions.md) を閉じます。

このバンド内のパターンは、**arch-check**（`Shape.declarations` を参照する cog ごとの述語）または **post-arch**（cog グラフを走査する推移的述語）のいずれかで発火します。

---

## AP-033 — RetractedCitationUse {#ap-033}

**重大度:** エラー · **フェーズ:** post-arch · **安定版導入:** v0.3

**述語.** `forall c ∈ Shape.composes_with. ¬ matches(lifecycle(c), Lifecycle::Retracted{..})`
（ただし引用元 cog 自身が `Lifecycle::Retracted` である場合を除く）。

**重要な理由.** [AP-009 LifecycleRegression](./classical.md#ap-009) とは異なります。AP-009 は順位の退行全般に対して発火しますが、AP-033 は引用元の順位にかかわらず `[✗]` の引用に対して特異的に発火します。撤回の `reason` フィールドは荷重を担うように意図されており、暗黙的な引用は [cve-architecture 仕様 §3.5](../cve/seven-symbols.md#37-retracted--withdrawn) に定められた監査記録の**負例（negative-example）**としての役割を損ないます。

**是正策.** 引用を削除するか、撤回レコードで宣言された `replacement` 成果物へ移行します。

---

## AP-034 — HypothesisWithoutMaturationPlan {#ap-034}

**重大度:** strict モードではエラー、それ以外では警告 · **フェーズ:** arch-check · **安定版導入:** v0.3

**述語.**
`matches(Shape.lifecycle, Lifecycle::Hypothesis{..}) ⇒ has_attribute(@plan(...))`.

**重要な理由.** [cve-architecture 仕様 §3.5](../cve/seven-symbols.md#3-5-h-hypothesis-speculative-with-a-plan) に従い、`[H]` Hypothesis（仮説）は分節化された成熟パスへの構造的コミットメントです。`@plan(...)` がない場合、その cog は劣化を明示することなく `[I]` Interpretation（解釈）— 隠れた CVE 違反者 — へと劣化してしまいます。AP-034 はこの暗黙の劣化という欠陥を閉じます。

**是正策.** cog に `@plan(target: "v0.X", milestones: [...])` を追加するか、明示的に `Lifecycle::Interpretation { reason: "..." }` へダウングレードします。

---

## AP-035 — InterpretationInMatureCorpus {#ap-035}

**重大度:** エラー · **フェーズ:** arch-check · **安定版導入:** v0.3

**述語.**
`matches(Shape.lifecycle, Lifecycle::Interpretation{..}) ⇒ ¬ Shape.strict ∧ ¬ in_mature_corpus(cog)`.

**重要な理由.** [cve-architecture 仕様 §3.4 + §6.7 L6](../cve/seven-layers.md#9-l6--the-frame-itself) に従い、成熟したコーパスには `[I]` エントリがゼロでなければなりません。`[I]` ステータスは典型的な CVE 違反者です。3 つの軸すべてが欠如しており、形式化の計画もありません。成熟したプラクティスでは、すべての `[I]` を 3 つの変換のいずれかによって閉じます。すなわち、証明して `[T]`/`[C]` にする、`@plan(...)` 付きで `[H]` にダウングレードする、または cog を削除する、のいずれかです。

**是正策.** 上記の 3 つの変換のいずれかを適用します。「todo」や「draft」ではなく `[I]` というステータス名を付けることで、暗黙の劣化を許さず選択を強制します。

---

## AP-036 — ObserverImpersonation {#ap-036}

**重大度:** エラー · **フェーズ:** post-arch · **安定版導入:** v0.3

**述語.** 監査記録内の観測者タグ付き出力はすべて、そのアサーションレジスタが観測者ロールと一致していなければなりません。

**重要な理由.** [cve-architecture 仕様 §6.7 L6 + §16](../cve/articulation-hygiene.md) に従い、観測者ロール間でのレジスタ衝突（たとえば、`Architect` レジスタに属するアーキテクチャ Shape の主張に `EndUser` アサーションが付与されている場合など）は、監査記録における暗黙の欠陥です。[AP-029 MissedAdjoint](./mtac.md#ap-029) とは異なります。AP-029 はアーキテクチャ上の決定に対して発火し、AP-036 は監査記録の散文に対して発火します。

**是正策.** アサーション内容に一致するものへ観測者ロールを絞り込むか、アサーションがどの層を対象としているかを明示するよう修飾します。これは分節レビューの基準であり、現在の `verum audit --bundle` はこの性質の普遍的な L6 証明を確立するものではありません。

---

## AP-037 — BoundlessAudit {#ap-037}

**重大度:** エラー · **フェーズ:** arch-check · **安定版導入:** v0.3

**述語.**
`Shape.strict ⇒ Shape.declarations.is_some() ∧ Shape.declarations.purpose.is_some()`.

**重要な理由.** [cve-architecture 仕様 §14.6](../audit-protocol.md#purpose-termination) に従い、監査は宣言された `Purpose` に対して停止します。これがない場合、プロトコルには停止基準がなくなり、無限の磨き上げ（infinite polishing）へと退化します — チューリング完全なシステムに対してはライスの定理により禁じられており、訓練済みモデルに対しては高次元重みの自然な不透明性により禁じられています。

**是正策.** `@arch_module(...)` に以下を追加します。

```verum
declarations: ShapeDeclarations {
    purpose: Some(Purpose {
        role: "...",
        k_min: CveThresholdK.FullWitness,        // または TypedSchema, ReferenceImplBounded
        v_min: CveThresholdV.TypecheckPlusTests, // または FullFormalProof, NamedCertification
        e_min: CveThresholdE.StructurallyReady,  // または DeployedInOneEnv, FunctorialOnly
    }),
    ..ShapeDeclarations.empty()
}
```

---

## AP-038 — ImplicitSubstrate {#ap-038}

**重大度:** エラー · **フェーズ:** arch-check · **安定版導入:** v0.3

**述語.**
`(matches(Shape.lifecycle, Lifecycle::Theorem{..}) ∧ Shape.strict) ⇒ Shape.declarations.substrate.is_some()`.

**重要な理由.** [cve-architecture 仕様 §1.5](../cve/overview.md#substrate-disclosure) に従い、認知基盤（cognitive substrate）を宣言することは運用衛生の一部です — CVE は自身のモードを認識しており、普遍的で中立な装置であるかのように装うことはありません。明示的な基盤のない strict モードの `[T]` cog は、運用上、空虚な普遍性の主張と区別がつきません。

**是正策.** `@arch_module(...)` に以下を追加します。

```verum
declarations: ShapeDeclarations {
    substrate: Some(CognitiveSubstrate.AnalyticDecompositional),
    // ... またはデフォルト以外の基盤ドメインの cog に対しては
    //     HolisticRelational, ActionCentric, TraditionTransmitting
    ..ShapeDeclarations.empty()
}
```

---

## AP-039 — AnchoringOverextension {#ap-039}

**重大度:** strict モードではエラー、それ以外では警告 · **フェーズ:** arch-check · **安定版導入:** v0.3

**述語.**
`(matches(Shape.lifecycle, Lifecycle::Theorem{..}) ∧ ¬ in_chl_domain(Shape.foundation))
⇒ Shape.declarations.anchoring.is_some()`.

CHL ドメインは `{ZfcTwoInacc, Cic, Mltt, Hott, Cubical, Eff}` です。`CustomFoundation { ... }` は CHL ドメインの**外側**にあります。

**重要な理由.** [cve-architecture 仕様 §4.5](../cve/overview.md#anchoring-disclosure) に従い、CHL アンカリングは 7 つのアンカリングの中で最も発達したものです。CVE 法を他のドメイン（オートマトン理論、制御理論、分散プロトコル、機能システム、制度設計）へ拡張するには明示的な宣言が必要です。それがない場合、成果物は自身が満たしていない CHL セマンティクスを暗黙のうちに継承してしまいます。

**是正策.** `@arch_module(...)` に以下を追加します。

```verum
declarations: ShapeDeclarations {
    anchoring: Some(FormalAnchoring.AutomataTheory),
    // ... または実際の形式化ドメインに応じて ControlTheory, DistributedProtocols,
    //     FunctionalSystems, InstitutionalDesign, CustomAnchoring("...")
    ..ShapeDeclarations.empty()
}
```

---

## AP-040 — SelfReferenceWithoutOperator {#ap-040}

**重大度:** strict モードではエラー、それ以外では警告 · **フェーズ:** arch-check · **安定版導入:** v0.4

**述語.**
`(self_path ∈ shape.composes_with
   ∨ ∃ c ∈ shape.exposes ∪ shape.requires.
       capability_target_text(c) ⊇ self_path)
⟹ shape.declarations.self_reference.is_some()`,
ここで `self_path` は cog の完全修飾モジュールパスです。

**重要な理由.** [cve-architecture 仕様 §16](../cve/articulation-hygiene.md#self-reference-spec) の分節衛生に従い、すべての自己言及的主張（self-X claim）は、引用された不動点クラス定理を伴う `(operator T_X, fixed point Fix(T_X))` として再分節化されなければなりません。裸の自己言及的アサーション（cog が `composes_with` で自身を引用する、ケイパビリティが cog 自身のホロンを対象とする、憲章が自身の改正プロセスを批准するなど）は、運用上、ラッセルのパラドックス的構成と区別がつきません。証人がなければ、連鎖の監査者は正当な不動点と循環的自己参照を区別できません。AP-040 は[アーキテクチャ改訂の未解決不変条件 **R4**](../cve/architectural-revisions.md#7-open-invariants) を閉じます。

**検出範囲.** このチェックは次の 3 つのテキストサーフェスを検査します。

1. `shape.composes_with` — 直接の自己引用（最も一般的）。
2. `shape.exposes` および `shape.requires` — ターゲットテキストに cog 自身のパスを含むケイパビリティターゲット（`Read`/`Write` リソースタグ、`Custom` ケイパビリティタグ）。例:
   - `synarc.governance.constitution` cog によって宣言された `Capability.Read(ResourceTag.Database("synarc.governance.constitution"))` → ケイパビリティターゲットを介した自己言及。
   - パスが `<self>` に一致する cog によって宣言された `Capability.CustomCapability("synarc:holon/<self>")` → カスタムタグを介した自己言及。
3. このチェックは意味論的ではなく**文字列レベル**であり、裸のアサーションを捕捉します。微妙な意味論的自己参照（たとえば、別の cog を参照し、その cog が最初の cog を参照するような場合）は AP-003 `DependencyCycle` によって抑止されます。

**是正策.** `@arch_module(...)` に `declarations.self_reference: Some(...)` を追加します。

```verum
declarations: ShapeDeclarations {
    self_reference: Some(SelfReferenceWitness {
        operator:       "path.to.operator_cog",     // T_X
        fixed_point:    "path.to.fixed_point_cog",  // Fix(T_X)
        fixpoint_class: FixpointClass.Banach,
        //          // または Tarski / Adamek / CustomFixpoint("...")
    }),
    ..ShapeDeclarations.empty()
}
```

演算子 cog は `Conditional` 以上のライフサイクルを持ち、引用された不動点クラスの責務を解消しなければなりません。不動点クラスは、`Fix(T_X)` の存在性（および該当する場合は一意性）をどの定理が閉じるかを指定します。

| クラス | 定理 | 引用すべき場面 |
|-------|---------|--------------|
| `Banach` | バナッハの不動点定理 | 完備距離空間上の縮小写像 |
| `Tarski` | タルスキー・クナスターの定理 | 完備束上の単調演算子 |
| `Adamek` | 始代数に関するアダメクの定理 | 余完備圏上の連続関手 |
| `CustomFixpoint(citation)` | ユーザー引用定理 | `@framework(...)` 属性が必要 |

**具体例.** 証人のない憲章改正 cog と証人のある憲章改正 cog の比較:

```verum
// strict モードで AP-040 をトリガーする:
@arch_module(
    composes_with: ["synarc.governance.constitution"],  // SELF
    strict:        true,
    // declarations を省略
)
module synarc.governance.constitution;
```

```verum
// 許容される（改正演算子の不動点としての憲章）:
@arch_module(
    composes_with: ["synarc.governance.constitution"],
    strict:        true,
    declarations: ShapeDeclarations {
        self_reference: Some(SelfReferenceWitness {
            operator:       "synarc.governance.amendment_operator",
            fixed_point:    "synarc.governance.constitution",
            fixpoint_class: FixpointClass.Banach,
        }),
        ..ShapeDeclarations.empty()
    },
)
module synarc.governance.constitution;
```

2 番目の形式は、裸の自己言及を「憲章はバナッハの定理の下で改正演算子の唯一の不動点である」として再分節化しています。改正演算子 cog が縮小係数の境界を解消するため、証人が存在する AP-040 はこの cog を許容します。

---

## 関連項目 {#see-also}

- [アンチパターンカタログ概要](./overview.md) — 全 40 エントリの表を含む索引ページ。
- [ケイパビリティ / 合成コア（AP-001..AP-010）](./classical.md)
- [様相・時相アンチパターン（AP-027..AP-032）](./mtac.md)
- [リフレクションタワー](../../verification/reflection-tower) — AP-011 `LAbs` 主張の MSFS 定理 5.1 による裏付け。
- [3 層参照モデル](../../language/memory-model) — AP-016 `CapabilityDuplication` の線形性規律。
- [CVE 概要](../cve/overview.md) — CVE-AH バンド（AP-033..AP-040）が運用可能にする cve-architecture 仕様プリミティブ。
- [監査プロトコル — 目的による停止](../audit-protocol.md#purpose-termination) — AP-037 における CVE-AH バンドの荷重を担う概念。
- [分節衛生 §8 — 自己参照](../cve/articulation-hygiene.md#self-reference-spec) — AP-040 の背後にある演算子+不動点規律。
- [アーキテクチャ改訂記録 §7 — R4 閉包](../cve/architectural-revisions.md) — AP-040 が閉じる未解決不変条件。
