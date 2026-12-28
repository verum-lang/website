---
sidebar_position: 1
title: "アンチパターンカタログ — 概要"
description: "ATS-V が 5 つのバンド（コア、存在論、MTAC、CVE 分節衛生、証明の誠実性）にわたって検出する 46 個の正準アーキテクチャ欠陥。"
slug: "/ja/docs/architecture-types/anti-patterns"
locale: "ja"
canonicalId: "architecture-types/anti-patterns/overview"
canonicalSha256: "99c69018e900d95e"
---

# アンチパターンカタログ — 概要 {#anti-pattern-catalog-overview}

Verum のアーキテクチャ型システム（Architectural Type System for Verum, ATS-V）は **46 個のアーキテクチャ欠陥の正準カタログ**を管理しており、各項目は `crates/verum_kernel/src/arch_anti_pattern.rs` で検査される述語として登録され、`core/architecture/anti_patterns.vr` にミラーリングされている。本ページはこのカタログを索引化し、証明の誠実性バンド（`AP-041` .. `AP-046`）を解説するとともに、バンド別のリファレンスページへのリンクを提供する。

閉じた列挙型 `AntiPatternCode` が唯一の信頼できる情報源（single source of truth）であり、ドキュメントはカタログに直接従う。カタログは `verum audit --arch-discharges` によって*列挙可能（enumerable）*であり、かつ*追記専用（append-only）*である。将来のバージョンで新しいコードが追加されることはあっても、既存のコードが番号付けし直されたり再利用されたりすることはない。

## `AP-001` 違反の診断と修正 {#diagnose-and-fix-ap-001}

`src/fetcher.vr` が `@arch_module` の `requires` リストに `Capability.Network` を宣言せずにアウトバウンド TCP 接続を開いているとします：

```verum
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LFnd,
    lifecycle:  Lifecycle.Definition,
    requires:   [],
)
module app.fetcher;
```

1. **モジュールを確認する:** `verum arch query --at src/fetcher.vr --json` を実行して本体から推論されたケイパビリティ面と記述された `@arch_module(...)` ピン留めとの差分を確認するか、`verum check` / `verum build`（`phase_ats_v`）を実行してコンパイル時診断 `ATS-V-AP-NNN` を出力します（`verum arch check src/fetcher.vr` は本体のケイパビリティ推論を行わず、`@arch_module(...)` 属性の整合性のみを検査します）。
2. **診断を読む:** 推論された本体が `requires` に存在しない `Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)` を使用しているため、ATS-V は **`AP-001` (`CapabilityEscalation`)** を報告します。
3. **次のいずれかの方法で修正する:**
   - `requires: [...]` に `Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)` を追加して**ケイパビリティを認可する**（ネットワーク境界を越える場合は `AP-014` を避けるため `preserves: [...]` に `BoundaryInvariant.AuthenticatedFirst` も追加します）。
   - 本体が `requires: []` と一致するように**意図しない呼び出しを削除する**（たとえばテストで読み取り専用のモックコンテキストを注入します）。
4. `verum arch query --at src/fetcher.vr --json` と `verum check`（およびカタログ / イントリンシックの自己検査として `verum audit --arch-discharges`）を**再実行して**違反がゼロであることを確認します。

## 1. 5 つのバンド {#1-the-four-bands}

46 個のパターンは `verum_kernel::arch_anti_pattern::AntiPatternBand` に対応する 5 つのバンドに分割される。

| バンド | 範囲 | 関心事 | ページ |
|---|---|---|---|
| **ケイパビリティ / 合成コア**（`Core`） | AP-001 .. AP-010 | ケイパビリティ規律、合成代数、ライフサイクル順序、Foundation ドリフト、レジスタ混在、トランザクション / リソース跨ぎ、CVE 閉包の完全性 | [classical](./classical.md) |
| **境界 / ライフサイクル / ケイパビリティ存在論**（`Base`） | AP-011 .. AP-026 | 階層許容性、境界不変条件、メッセージ宣言、認証、`@deterministic` 規律、線形 / アフィン / 関連ケイパビリティ種別、永続性と時間制約契約、推移的ライフサイクル、宣言と本体の乖離、Foundation と内容の整合性 | [ontology](./articulation.md) |
| **様相・時相アーキテクチャ計算**（`Mtac`） | AP-027 .. AP-032 | 時相的安定性、反事実的脆弱性、リファクタリング随伴、普遍性の一意性、進化トリガーの充足可能性、米田観測者関手の不変性 | [mtac](./mtac.md) |
| **CVE 分節衛生**（`CveAh`） | AP-033 .. AP-040 | [CVE-architecture](../cve/overview.md) プリミティブを運用化: 撤回済み引用の使用、成熟計画のない仮説、成熟コーパス内の解釈、観測者のなりすまし、無際限な監査、暗黙の認知基盤、アンカリングの過剰拡張、演算子+不動点のない自己参照 | [cve-ah](./articulation.md#cve-articulation-hygiene-band-ap-033--ap-040) |
| **証明の誠実性 & 報酬ハッキング防止**（`ProofHonesty`） | AP-041 .. AP-046 | 証明の誠実性不変条件を運用化: 空虚な契約、暗黙の `admit`/`sorry` 漏洩、裸の `bool` 証人フィールド、非空虚性証人の欠落、未認定の組み込み/公理、意味的負対照の欠落 | [proof-honesty](#proof-honesty-band-ap-041--ap-046) |

`Core` バンドと `Base` バンドは、cog ごとの Shape と cog 間ピアグラフから決定可能な静的アーキテクチャ欠陥をカバーする。`Mtac` バンドは様相・時相サーフェス（非線形時間束、反事実ペア、リファクタリング随伴、米田観測者）を扱う。`CveAh` バンドは CVE の開示および分節規則（宣言された `Purpose`、`CognitiveSubstrate`、`FormalAnchoring`、`SelfReferenceWitness`、および `[I]` / `[H]` / `[✗]` のライフサイクル衛生）を強制する。`ProofHonesty` バンドは、空虚な仕様、未追跡の仮定受容（admission）、および反証不能な検証主張を防止する。

## 2. カタログ一覧 {#2-the-catalog-at-a-glance}

| コード | 名称 | バンド | 発火条件 |
|---|---|---|---|
| AP-001 | CapabilityEscalation | core | 本体が記述済みの `requires` で宣言されていないケイパビリティを使用している |
| AP-002 | CapabilityLeak | core | 線形 / アフィンケイパビリティが宣言されたスコープを超えて渡されている |
| AP-003 | DependencyCycle | core | `composes_with` グラフに循環が含まれている |
| AP-004 | TierMixing | core | tier-N の cog がブリッジなしで非互換な tier-M を呼び出している |
| AP-005 | FoundationDrift | core | 非互換な Foundation を持つ cog 同士をブリッジなしで合成している |
| AP-006 | RegisterMixing | core | 証明 / 解消が禁止レジスタを引用している |
| AP-007 | TxStraddling | core | アフィントランザクションがスコープなしで `await` 境界を跨いで生存している |
| AP-008 | ResourceStraddling | core | 線形リソース（ファイルハンドル、DB 接続）がスコープを超えて生存している |
| AP-009 | LifecycleRegression | core | 直接引用が厳密に低いライフサイクル順位へ退行している |
| AP-010 | CveIncomplete | core | strict モードまたは `Lifecycle.Theorem` の cog に CVE 閉包軸が欠落している |
| AP-011 | AbsoluteBoundaryAttempt | ontology | cog が `MsfsStratum.LAbs` を宣言している（AFN-T α 違反） |
| AP-012 | InvariantViolation | ontology | `preserves` に宣言された `BoundaryInvariant` が遵守されていない |
| AP-013 | DanglingMessageType | ontology | モジュール間メッセージ型が `messages_in` / `messages_out` で宣言されていない |
| AP-014 | UnauthenticatedCrossing | ontology | ネットワーク境界に `BoundaryInvariant.AuthenticatedFirst` がない |
| AP-015 | DeterministicViolation | ontology | `@deterministic` 関数が非決定論的プリミティブを呼び出している |
| AP-016 | CapabilityDuplication | ontology | 線形（`@quantity(1)`）ケイパビリティが 2 回以上消費されている |
| AP-017 | OrphanCapability | ontology | 関連（relevant）ケイパビリティが `requires` で宣言されているが一度も行使されていない |
| AP-018 | MissingHandoff | ontology | `composes_with` 内のピアが `exposes` にないケイパビリティを要求している |
| AP-019 | FoundationDowngrade | ontology | 強い Foundation がブリッジなしで弱い Foundation へダウングレードされている |
| AP-020 | TimeBoundLeakage | ontology | `Capability.TimeBound` が宣言された TTL を超えて使用されている |
| AP-021 | PersistenceMismatch | ontology | 非永続的操作に対して `Capability.Persist` が宣言されている |
| AP-022 | CapabilityLaundering | ontology | マルチホップの権限昇格連鎖（`chain_length >= 2`） |
| AP-023 | FoundationForgery | ontology | 宣言された Foundation が引用された `@framework` コーパスと矛盾している |
| AP-024 | TransitiveLifecycleRegression | ontology | マルチホップの推移的引用が低いライフサイクル順位に到達している |
| AP-025 | DeclarationDrift | ontology | 宣言された `@arch_module` の Shape が推論された Shape と乖離している（または `consumes` の形式不正） |
| AP-026 | FoundationContentMismatch | ontology | コード本体がブリッジなしで他 Foundation の構成要素を使用している |
| AP-027 | TemporalInconsistency | mtac | サンプリングされた時点間で Foundation がドリフトしている |
| AP-028 | CounterfactualBrittleness | mtac | `CounterfactualPair` が `stability_invariants` を省略している |
| AP-029 | MissedAdjoint | mtac | リファクタリングが逆随伴の対応物なしで宣言されている |
| AP-030 | UniversalPropertyViolation | mtac | `uniqueness_witness` のない普遍性の一意性の主張 |
| AP-031 | PhantomEvolution | mtac | 宣言された `ArchEvolution` が空または `"never"` のトリガーを持っている |
| AP-032 | YonedaInequivalentRefactor | mtac | リファクタリングが正準的観測者の射影を変更している、または正準的観測者を省略している |
| AP-033 | RetractedCitationUse | cve-ah | アクティブな cog が `[✗]` `Lifecycle.Retracted` 成果物を引用している |
| AP-034 | HypothesisWithoutMaturationPlan | cve-ah | `@plan(...)` のない `[H]` `Lifecycle.Hypothesis` cog |
| AP-035 | InterpretationInMatureCorpus | cve-ah | strict モードまたは成熟コーパス内の `[I]` `Lifecycle.Interpretation` |
| AP-036 | ObserverImpersonation | cve-ah | 監査記録の散文において観測者ロールがアサーションレジスタと不一致 |
| AP-037 | BoundlessAudit | cve-ah | 宣言された `Purpose` 停止基準のない strict モード cog |
| AP-038 | ImplicitSubstrate | cve-ah | 宣言された `CognitiveSubstrate` のない strict `[T]` `Lifecycle.Theorem` cog |
| AP-039 | AnchoringOverextension | cve-ah | 宣言された `FormalAnchoring` のない非 CHL Foundation 下の `[T]` cog |
| AP-040 | SelfReferenceWithoutOperator | cve-ah | 宣言された `SelfReferenceWitness` のない自己参照 `Shape` |
| AP-041 | VacuousContract | proof-honesty | 契約、定理、または公理が空虚（`ensures true`）、仮定の反復（`requires == ensures`）、または充足不能な前提を持つ |
| AP-042 | SilentAdmitLeak | proof-honesty | 証明の不完全性を記録せずに `admit` / `sorry` で証明目標を閉じている |
| AP-043 | BareBoolWitnessField | proof-honesty | 検証済みカーネル証明項の代わりに裸の `Bool` 証人フィールドを使用している |
| AP-044 | MissingNonVacuityWitness | proof-honesty | 仕様または検証ゲートに非空虚性（充足可能性）の証人が欠落している |
| AP-045 | UncertifiedBuiltinOrAxiom | proof-honesty | カーネルリプレイなしで未認定の組み込み、イントリンシック、または公理を証明権限として主張している |
| AP-046 | MissingNegativeControl | proof-honesty | 検証主張またはテストスイートに反証可能性を示す意味的負対照が欠落している |

## 証明の誠実性 & 報酬ハッキング防止バンド（AP-041 .. AP-046） {#proof-honesty-band-ap-041--ap-046}

パターン `AP-041` .. `AP-046` は、仕様、証明項、および検証ゲート全体にわたって機械検証の誠実性を強制する。6 つすべてが `arch-check` / `ats_v_phase` 解析中に `Error` 重大度で発火する（[証明の誠実性監査](../../verification/proof-honesty.md)も参照）。

### AP-041 — VacuousContract {#ap-041}

**重大度:** エラー · **フェーズ:** arch-check · **バンド:** proof-honesty

**述語.** `DiagnosticContext.vacuous_contracts.is_empty()`。事後条件が自明に真である契約・定理・公理（`ensures true`、`x == x`、`x - x == 0`）、自身の事前条件を繰り返すもの（`requires == ensures`）、または充足不能な事前条件を仮定するもの（`requires false`、`P && !P`）を検出する。

**是正策.** 空虚な句を、入力・事前状態・出力を関連付ける実質的な仕様に置き換え、事前条件の充足可能性を検証する。

### AP-042 — SilentAdmitLeak {#ap-042}

**重大度:** エラー · **フェーズ:** arch-check · **バンド:** proof-honesty

**述語.** `DiagnosticContext.silent_admit_leaks.is_empty()`。検証結果または監査サーフェスに証明の不完全性を記録することなく `admit` または `sorry` によって解消された証明責務を検出する。

**是正策.** `admit`/`sorry` を使わずに証明本体を完成させるか、`allow_admits = false` で評価器を実行し不完全な目標を明示的に記録するようにする。

### AP-043 — BareBoolWitnessField {#ap-043}

**重大度:** エラー · **フェーズ:** arch-check · **バンド:** proof-honesty

**述語.** `DiagnosticContext.bare_bool_witness_fields.is_empty()`。カーネルで検証された証明項の代わりに、未検査の `Bool` フラグ（`has_universal_property: Bool` など）を保持する証明構造体や圏論的証人構造体を検出する。

**是正策.** 裸のブール値証人フィールドをカーネル検査可能な型付き証明項に置き換えるか、モジュールを明示的に `verum_kernel::mechanisation_roadmap::MechanisationStatus::SkeletonOnly` として分類する。

### AP-044 — MissingNonVacuityWitness {#ap-044}

**重大度:** エラー · **フェーズ:** arch-check · **バンド:** proof-honesty

**述語.** `DiagnosticContext.missing_non_vacuity_witnesses.is_empty()`。前提が同時に充足可能であることを示す非空虚性証人（non-vacuity witness）を欠く仕様、事前条件、または検証ゲートを検出する。

**是正策.** 宣言された事前条件が少なくとも 1 つの有効な元（inhabitant）を許容することを示す具体的なモデルまたは充足可能性証人を提供する。

### AP-045 — UncertifiedBuiltinOrAxiom {#ap-045}

**重大度:** エラー · **フェーズ:** arch-check · **バンド:** proof-honesty

**述語.** `DiagnosticContext.uncertified_builtins_or_axioms.is_empty()`。命題に束縛されたカーネル検証やリプレイを経ずに証明権限として依拠されている組み込み機能、カーネルイントリンシック、またはフレームワーク公理を検出する。

**是正策.** `verum_kernel::verify_full` を通じて証明項をリプレイするか、依存性を `verum_kernel::intrinsic_dispatch::Evidence::Computed` ではなく未検証引用として明示的に記録する。

### AP-046 — MissingNegativeControl {#ap-046}

**重大度:** エラー · **フェーズ:** arch-check · **バンド:** proof-honesty

**述語.** `DiagnosticContext.missing_negative_controls.is_empty()`。不正または空虚な入力が拒否されることを証明する意味的負対照を欠く検証主張、アンチパターンチェッカ、またはテストスイートを検出する。

**是正策.** 正対照に対して、チェッカが不正または空虚な入力を拒否することを表明する反証用の反例テストを組み合わせる。

## 3. アンチパターンの構造 {#3-the-anatomy-of-an-anti-pattern}

カタログの各エントリは同一の構造を持つ。すべてのパターンは篩レベルの述語であり、すべての診断は構造化された反例である。

```text
┌─ AP-NNN — name ──────────────────────────────────────────────────┐
│                                                                   │
│  Severity:    error / warning / hint                              │
│  Band:        core | ontology | mtac | cve-ah | proof-honesty     │
│  Phase:       arch-check | post-arch | bundle                     │
│  Stable:      yes (RFC-locked)                                    │
│                                                                   │
│  Predicate:   forall Shape s, DiagnosticContext ctx.              │
│               P(s, ctx) → defect                                  │
│                                                                   │
│  Diagnostic:  [summary + human_message + auto_fix_suggestion]     │
│                                                                   │
│  Remediation: [canonical fix recipe]                              │
│                                                                   │
│  Probe:       smallest synthetic Shape + ctx counterexample       │
│                                                                   │
└───────────────────────────────────────────────────────────────────┘
```

次の 3 つの特性が要（load-bearing）となる。

1. **RFC コードは安定している。** `ATS-V-AP-001` は常に `CapabilityEscalation` を識別する。監査レポートを消費するツールは、このコードを永続的な識別子として信頼できる。
2. **述語は公開されている。** `check_all_anti_patterns` によって呼び出されるすべてのチェックは、`verum_kernel::arch_anti_pattern::AntiPatternCode::full_list()` に登録されたエントリに対応している。
3. **すべてのパターンに実行可能なプローブがある。** `verum_kernel::arch_probe` は各コードに対して違反反例（正対照）とクリーンなデフォルトベースライン（負対照）の双方を組み合わせており、チェッカの暗黙の削除や無差別な発火を防止する。

## 4. 重大度レベル {#4-severity-levels}

`Severity` は 3 つの診断レベルを定義する。

- **Error** — コンパイラ / 監査エラーとして報告される厳格な違反。
- **Warning** — コンパイラおよび `verum audit` によって出力される非ブロッキングな診断。ソフトモードでの昇格対象（`strict: false` の場合の `AP-001`、`AP-034`、`AP-039`、`AP-040`）および助言的チェック（`AP-017`、`AP-021`、`AP-025`、`AP-028`、`AP-029`、`AP-031`）に使用される。
- **Hint** — 低優先度の提案のために `Severity` で定義されているレベル（`Error | Warning | Hint`）。

重大度の選択は `verum_kernel::arch_anti_pattern` 内の各 `check_*` 関数にエンコードされている。4 つのチェック（`AP-001`、`AP-034`、`AP-039`、`AP-040`）は `@arch_module(strict: true)` が設定されると `Warning` から `Error` へ昇格する。さらに `AP-010`（`CveIncomplete`）は `verum_kernel::arch_anti_pattern::AntiPatternCode::is_unmet_obligation()` によって未充足責務として分類される。未返済の証明負債が依存モジュールへ連鎖しないよう通常のコンパイルでは同一の安定コードを持つ警告として表示される一方、`verum arch check --strict` および `verum audit` はこれを失敗エラーとして扱う。

## 5. フェーズ {#5-phases}

パターンは 3 つのアーキテクチャ検査フェーズにわたって発火する。

- **arch-check** — `phase_ats_v`（`verum_compiler::pipeline::ats_v_phase`。各モジュールが `on_module_parsed` を通じてパースされた後、コード生成／実行の前に呼び出される）中に cog ごとに実行される。コアのケイパビリティ / CVE チェック、存在論チェック、局所的な CVE-AH チェック、および証明の誠実性チェックがここで発火する。
- **post-arch** — cog 間ピアレジストリおよび推移的依存グラフを走査して実行される（`AP-003`、`AP-005`、`AP-009`、`AP-012`、`AP-018`、`AP-019`、`AP-022`、`AP-023`、`AP-024`、`AP-033`、`AP-036`）。
- **bundle** — 監査時に `verum audit --bundle` がプロジェクト全体の様相・時相入力を評価するときに実行される（`verum_kernel::arch_anti_pattern::DiagnosticContext` フィールド `temporal_samples`、`counterfactual_pairs`、`refactorings_without_adjoint`、`claimed_universal_property`、`declared_evolutions`、および `yoneda_observer_diff` を介した `AP-027` .. `AP-032`）。

## 6. 明示的なブリッジと証人（暗黙の抑制なし） {#6-suppressions-and-exceptions}

ATS-V にはグローバルな抑制フラグも `@allow(...)` エスケープハッチも存在せず、アーキテクチャ欠陥はコンパイラおよび監査出力において常に観測可能である。境界横断や構造パターンが意図的である場合、作成者は診断を黙らせるのではなく、対応する型付きブリッジまたは証人を宣言する。

- **異種 Foundation 間の合成**（`AP-005`、`AP-019`、`AP-023`、`AP-026`）— `@framework(bridge_corpus, ...)` または `@arch_corpus(foundation_bridges: [...])` を介してブリッジを宣言する。
- **ティア間呼び出し**（`AP-004`）— `@bridge_tier(from: Tier.X, to: Tier.Y)` を宣言するか、`at_tier: Tier.MultiTier([...])` に許可するティアを列挙する。
- **意図的な自己参照**（`AP-040`）— `@arch_module(declarations: ShapeDeclarations { ... })` 内に `SelfReferenceWitness` を指定する。
- **段階的な導入** — cog を準拠状態に移行する間は `strict: true` を省略することで、strict 昇格対象チェック（`AP-001`、`AP-034`、`AP-039`、`AP-040`）がエラーではなく警告として出力されるようにする。

## 7. カタログの拡張 {#7-catalog-growth}

カタログは追記専用である。

- 新しいパターンは次の未使用 RFC コード（`ATS-V-AP-NNN`）として末尾に追加される。
- 既存のコードが再利用されることはない。パターンの削除または非推奨化には、少なくとも 2 回のマイナーリリースにわたる非推奨化サイクルが必要である。
- コードの追加には、同一の変更内で `verum_kernel::arch_anti_pattern::AntiPatternCode`、その `check_*` 関数、`verum_kernel::arch_probe` のプローブ、`core/architecture/anti_patterns.vr`、およびクロスサイド整合テスト `crates/verum_kernel/tests/k_arch_v_alignment.rs` をすべて更新する必要がある。

## 8. 監査ゲート {#8-the-audit-gate}

`verum audit --arch-discharges` は ATS-V カーネル解消イントリンシックをディスパッチし、`verum_kernel::arch_anti_pattern::AntiPatternCode::full_list()` を列挙して `target/audit-reports/arch-discharges.json` に書き出す。

```json
{
  "schema_version": 1,
  "kernel_version": "0.1.0",
  "discipline": "ats_v_architectural_type_system",
  "spec": "ats-v spec",
  "load_bearing": true,
  "intrinsics": [
    {
      "intrinsic": "kernel_arch_capability_discipline",
      "description": "Capability discipline (AP-001 + AP-002)",
      "holds": true,
      "reason": "..."
    }
  ],
  "anti_pattern_catalog": {
    "patterns": [
      {
        "code": "ATS-V-AP-001",
        "name": "CapabilityEscalation",
        "docs_url": "https://verum-lang.org/docs/architecture-types/anti-patterns/classical/#ap-001",
        "is_mtac": false,
        "stability": "v1.0"
      }
    ]
  }
}
```

JSON レポートを標準出力へ直接出力するには `--format json` を渡す。列挙されたカーネルイントリンシックのいずれかがディスパッチに失敗した場合、コマンドは非ゼロの終了コードで終了する。

## 9. デフォルトの重大度一覧 {#9-default-severity-at-a-glance}

`strict: true` モードにおいて、`crates/verum_kernel/src/arch_anti_pattern.rs` 内の 46 個の `check_*` 関数の内訳は次の通りである。

| 重大度 | 件数 | パターン |
|---|---|---|
| Error | 40 | `AP-001`..`AP-010`（core）、`AP-011`..`AP-016`、`AP-018`..`AP-020`、`AP-022`..`AP-024`、`AP-026`（ontology）、`AP-027`、`AP-030`、`AP-032`（mtac）、`AP-033`..`AP-040`（cve-ah）、`AP-041`..`AP-046`（proof-honesty） |
| Warning | 6 | `AP-017`（`OrphanCapability`）、`AP-021`（`PersistenceMismatch`）、`AP-025`（`DeclarationDrift`。ただし AT-5 不正形式 `consumes` は `Error` を出力）、`AP-028`（`CounterfactualBrittleness`）、`AP-029`（`MissedAdjoint`）、`AP-031`（`PhantomEvolution`） |
| Hint | 0 | `Severity.Hint` は列挙型に定義されているが、46 個のデフォルトチェックはいずれも `Hint` を出力しない |

`strict: false` の場合、4 つの strict モードエラー（`AP-001`、`AP-034`、`AP-039`、`AP-040`）は `Warning` に緩和され、`AP-010`（`CveIncomplete`）は（AT-2 閉包チェックを通じて）`lifecycle` が `Lifecycle.Theorem(...)` の場合にのみ発火する。

## 10. Verum 側サーフェス {#10-verum-side-surface}

46 パターンカタログは、Verum 側では `core.architecture.anti_patterns` のファーストクラスの直和型として公開されている。

```verum
public type AntiPatternCode is
    | CapabilityEscalation       // AP-001
    | CapabilityLeak             // AP-002
    // ... さらに 43 個のバリアント
    | MissingNegativeControl;    // AP-046

public fn anti_pattern_code_str(c: AntiPatternCode) -> Text;      // "ATS-V-AP-NNN"
public fn anti_pattern_name(c: AntiPatternCode) -> Text;          // "PascalCase"
public fn anti_pattern_full_roster() -> List<AntiPatternCode>;    // 全 46 件
public fn anti_pattern_roster_size_invariant() -> Bool;           // ピン: == 46
public fn anti_pattern_is_proof_honesty(c: AntiPatternCode) -> Bool;
```

Verum の cog は `anti_pattern_full_roster()` を反復して実行時ウォークを構築できる。ロスターサイズは `crates/verum_kernel/tests/k_arch_v_alignment.rs`（`pin_anti_pattern_code_count_canonical`）および `verum_kernel::arch_probe` の実行可能プローブ（`every_roster_code_has_a_probe` は反証できないロスターエントリを拒否する）によって固定されている。

関連する補助型は次の通りである。

```verum
public type Severity is | Error | Warning | Hint;
public fn severity_tag(s: Severity) -> Text;

public type AntiPatternViolation is {
    code: AntiPatternCode,
    severity: Severity,
    summary: Text,
    human_message: Text,
    auto_fix_suggestion: Maybe<Text>,
};

public type DiagnosticContext is {
    cog_name: Text,
    parent_module: Maybe<Text>,
};

public fn diagnostic_context_default() -> DiagnosticContext;
```

`AntiPatternViolation` は、人間が読める説明と機械可読な RFC コードという二重の対象向けペイロードを運び、ATS-V フェーズによって構造化されたコンパイラ診断として出力される。

## 11. 実装状況 {#11-implementation-status}

正準 46 パターンロスターの各コードには、`crates/verum_kernel/src/arch_anti_pattern.rs` 内に対応する `pub fn check_*` 実装が存在する。

| AP コード | 検査関数 | バンド |
|---|---|---|
| AP-001 | `check_capability_escalation` | core |
| AP-002 | `check_capability_leak` | core |
| AP-003 | `check_dependency_cycle` | core |
| AP-004 | `check_tier_mixing` | core |
| AP-005 | `check_foundation_drift` | core |
| AP-006 | `check_register_mixing` | core |
| AP-007 | `check_tx_straddling` | core |
| AP-008 | `check_resource_straddling` | core |
| AP-009 | `check_lifecycle_regression` | core |
| AP-010 | `check_cve_incomplete` | core |
| AP-011 | `check_stratum_admissible` | ontology |
| AP-012 | `check_invariant_violation` | ontology |
| AP-013 | `check_dangling_message_type` | ontology |
| AP-014 | `check_unauthenticated_crossing` | ontology |
| AP-015 | `check_deterministic_violation` | ontology |
| AP-016 | `check_capability_duplication` | ontology |
| AP-017 | `check_orphan_capability` | ontology |
| AP-018 | `check_missing_handoff` | ontology |
| AP-019 | `check_foundation_downgrade` | ontology |
| AP-020 | `check_time_bound_leakage` | ontology |
| AP-021 | `check_persistence_mismatch` | ontology |
| AP-022 | `check_capability_laundering` | ontology |
| AP-023 | `check_foundation_forgery` | ontology |
| AP-024 | `check_transitive_lifecycle_regression` | ontology |
| AP-025 | `check_declaration_drift` | ontology |
| AP-026 | `check_foundation_content_mismatch` | ontology |
| AP-027 | `check_temporal_inconsistency` | mtac |
| AP-028 | `check_counterfactual_brittleness` | mtac |
| AP-029 | `check_missed_adjoint` | mtac |
| AP-030 | `check_universal_property_violation` | mtac |
| AP-031 | `check_phantom_evolution` | mtac |
| AP-032 | `check_yoneda_inequivalent_refactor` | mtac |
| AP-033 | `check_retracted_citation_use` | cve-ah |
| AP-034 | `check_hypothesis_without_maturation_plan` | cve-ah |
| AP-035 | `check_interpretation_in_mature_corpus` | cve-ah |
| AP-036 | `check_observer_impersonation` | cve-ah |
| AP-037 | `check_boundless_audit` | cve-ah |
| AP-038 | `check_implicit_substrate` | cve-ah |
| AP-039 | `check_anchoring_overextension` | cve-ah |
| AP-040 | `check_self_reference_without_operator` | cve-ah |
| AP-041 | `check_vacuous_contract` | proof-honesty |
| AP-042 | `check_silent_admit_leak` | proof-honesty |
| AP-043 | `check_bare_bool_witness_field` | proof-honesty |
| AP-044 | `check_missing_non_vacuity_witness` | proof-honesty |
| AP-045 | `check_uncertified_builtin_or_axiom` | proof-honesty |
| AP-046 | `check_missing_negative_control` | proof-honesty |

各検査関数は `Option<AntiPatternViolation>` を返す — `None` は述語が成立（違反なし）を意味し、`Some(v)` は構造化された診断を運ぶ。`check_all_anti_patterns` は 46 個すべてのチェッカと 4 つの敵対的閉包チェックを実行し、違反を集約する。整合テスト `crates/verum_kernel/tests/k_arch_v_alignment.rs::pin_all_canonical_codes_have_check_function` は、`AntiPatternCode` のすべてのバリアントが対応する `pub fn check_*` 実装を持つことを検証している。

## 12. パターンの解消方法 {#12-how-a-pattern-is-discharged}

`@kernel_discharge("kernel_arch_…")` 引用は、`verum_kernel::arch_probe` にある当該パターンのカーネルプローブを呼び出す。カーネルはライブドライバ `check_all_anti_patterns` に対してそのパターンの正準反例を次の両対照（control）のもとで実行する。

- 違反反例はそのパターンのコードとともに報告されなければならない。したがって、削除・未接続・空虚なチェックは失敗（`CheckerSilent`）となる。
- クリーンなベースライン（空の `verum_kernel::arch_anti_pattern::DiagnosticContext` を伴う `verum_kernel::arch::Shape::default_for_unannotated()`）は沈黙を保たなければならない。したがって、無差別に発火するチェックは失敗（`CheckerIndiscriminate`）となる。

これにより、46 個すべてのパターンが個別に反証可能な診断プローブとなる。判定は*計算された（computed）*診断チェックと形式証明リプレイを区別する — 証拠の種類がどのように記録・監査されるかについては、[証明の誠実性](/ja/docs/verification/proof-honesty#evidence-not-just-a-count)を参照のこと。

### 敵対的閉包公理 {#adversarial-closure-axioms}

46 個の宣言的パターンに加えて、`core.architecture.anti_patterns` は宣言的サーフェスに対する既知の攻撃ベクトルを閉じるカーネル解消公理を宣言している。

- `kernel_arch_capability_ontology_check`（AT-1）— `Capability.CustomCapability(Text)`（`core/architecture/types.vr`）のレジストリ検証。
- `kernel_arch_theorem_cve_required`（AT-2）— `Lifecycle.Theorem(...)` は `strict` にかかわらず完全な CVE 閉包を要求する。
- `kernel_arch_yoneda_canonical_roster_complete`（AT-3）— 米田同値判定は 5 つの正準的観測者すべてを網羅しなければならない。
- `kernel_arch_consumes_format_check`（AT-5）— `consumes` エントリは `<resource>/<positive_int> <unit>` に一致しなければならない。

CVE 分節衛生バンド（`AP-033` .. `AP-040`）は個別の解消エンドポイントを公開している。すなわち、`kernel_arch_retracted_citation_check`、`kernel_arch_hypothesis_plan_check`、`kernel_arch_interpretation_in_mature_check`、`kernel_arch_observer_impersonation_check`、`kernel_arch_boundless_audit_check`、`kernel_arch_implicit_substrate_check`、`kernel_arch_anchoring_overextension_check`、および `kernel_arch_self_reference_check` である。

攻撃ベクトルの分析については、[敵対的脅威モデリング](../red-team.md)を参照のこと。

## 13. 相互参照 {#13-cross-references}

- [ケイパビリティ / 合成コア（AP-001 .. AP-010）](./classical.md)
- [境界 / ライフサイクル / ケイパビリティ存在論 + CVE 分節衛生（AP-011 .. AP-026 + AP-033 .. AP-040）](./articulation.md)
- [様相・時相アンチパターン（AP-027 .. AP-032）](./mtac.md)
- [全パターン索引（AP-001 .. AP-046）](./coherence.md)
- [証明の誠実性監査](../../verification/proof-honesty.md) — 構文的な証明本体監査および証拠分類。
- [監査プロトコル](../audit-protocol.md) — ゲートの実行。
- [敵対的脅威モデリング](../red-team.md) — 攻撃ベクトルとその閉包公理。
- [運用化サーフェス](../operationalisation.md) — アンチパターン列挙サーフェスを含む純粋データヘルパーのカタログ。
- [クロスサイド・ピンテスト](../cross-side-pin.md) — 46 パターンロスターを固定するカーネル ↔ Verum 間の整合規律。
- [3 つの直交軸](../orthogonality.md) — `AP-001` が計算特性システムとは異なるクラスの欠陥を捕捉する理由。
