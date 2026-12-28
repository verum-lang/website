---
sidebar_position: 13
title: "監査プロトコル — ゲートの実行"
description: "アーキテクチャ監査ゲートの実行方法、解釈方法、およびアーカイブ方法。バンドル集約器、ゲートごとの意味論、および二重判定サーフェス。"
slug: "/ja/docs/architecture-types/audit-protocol"
locale: "ja"
canonicalId: "architecture-types/audit-protocol"
canonicalSha256: "86cd2fc7fb9e2bee"
---

# 監査プロトコル — ゲートの実行 {#audit-protocol-running-the-gates}

ATS-V のコンパイル時機構は診断を出力し、**監査プロトコル**はその診断を承認（sign-off）に適したアーカイブ可能なレポートへと変換する実行時ワークフローである。このプロトコルは単一の CLI サーフェス（`verum audit ...`）を中心に構成されており、少数のゲート群がトップレベルの**バンドル集約器（bundle aggregator）**へと合成される。

本ページでは以下を解説する。

1. 監査ゲートのカタログと各ゲートが検証する内容。
2. バンドル集約器とその証拠のスコープ。
3. JSON 出力の読み方、アーカイブ方法、および CI への統合方法。
4. 二重判定サーフェス（開発者向けサマリ＋監査人向け詳細）。

## 0. 宣言された Purpose による終了 {#purpose-termination}

素朴な監査には組み込みの終了基準がない。検査を行うたびに改善点が見つかり、プロトコルは終わりのない洗練へと陥ってしまう。[CVE — 宣言された Purpose による監査終了](./cve/overview.md#purpose-disclosure)に従い、監査は各成果物の**宣言された目的（declared purpose）**——すなわち、K/V/E 軸上の明示的な閾値を伴う、その成果物が構築された役割——に対して閉じる。

Verum 側の `Shape.declarations.purpose: Maybe<Purpose>` がこの宣言を保持する。

```verum
@arch_module(
    lifecycle: Lifecycle.Theorem("v1.0"),
    declarations: ShapeDeclarations {
        purpose: Maybe.Some(Purpose {
            role: "payment.checkout fan-out router",
            k_min: CveThresholdK.FullWitness,
            v_min: CveThresholdV.TypecheckPlusTests,
            e_min: CveThresholdE.StructurallyReady,
        }),
        substrate: Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
        anchoring: Maybe.Some(FormalAnchoring.CurryHowardLawvere),
        e_sense: Maybe.Some(ExecutabilitySense.StructuralReadiness),
    },
)
module my_app.payment.checkout;
```

すべての成果物の構成が宣言された閾値を満たしたとき、監査は**完了**する。宣言された `Purpose` のない Shape に対する strict モードの呼び出しは、正規の [`AP-037 BoundlessAudit`](anti-patterns/articulation.md#ap-037) レジスタ衝突となる。すなわち、監査に終了基準がなく、永続的な批評へと退化する。

**すべての監査ラウンドにおける 4 つの機能**（[CVE — 宣言された Purpose による監査終了](./cve/overview.md#purpose-disclosure)による）。

1. **識別（Differentiating）** — 成果物がどの軸で閉じており、どの軸で閉じていないかを判定する。
2. **目標指向（Goal-directing）** — 観測された構成を宣言された閾値と比較する。
3. **変換（Translating）** — 観測された欠陥を 3 つのアクションのいずれかに変換する：補充（Action A）、降格（Action B）、削除（Action C）。
4. **終了（Terminating）** — 「監査完了」または「もう 1 ラウンド必要」の判定を下す。

第 4 の機能こそが、監査を永続的な批評から区別するものである。明示的な終了機能がなければ、最初の 3 つは空転する。

## 1. 監査ゲートカタログ — `verum audit` {#1-the-catalog-of-audit-gates}

`verum audit` は各ゲートをフラグとして公開する。ゲートフラグは相互排他的な `if / else if` チェーンを通じてディスパッチされる（1 回の呼び出しにつき 1 つのゲートのみ実行される。ゲートと組み合わせられるのは `--format`、`--backend`、`--strict`、`--docker`、`--no-coord`、`--details`、`--direct-only` などの修飾フラグのみである）。カタログではゲートが 8 つのバンドに整理されている。

### 1.1 カーネル健全性バンド {#1-1-kernel-soundness-band}

| フラグ | 検証対象 | 出力 |
|------|----------|--------|
| `--kernel-rules` | 信頼基盤の推論規則リスト（引用付きで規則ごとに 1 行） | stdout (`--format plain\|json`) |
| `--kernel-recheck` | プロジェクト内のすべての定理を信頼基盤に対して再検査する | stdout (`--format plain\|json`) |
| `--kernel-soundness` | 抽象規則インベントリ、バックエンドごとのカバレッジ、および Lean / Coq スキーマファイル | `kernel-soundness/`（複数ファイル） |
| `--trust-extension-report` | 解除／引用ステータスによって各カーネル規則を分類した規則ごとのスナップショット | `trust-extension/report.json` |
| `--external-prover-replay` | Lake（Lean 4）、`coqc`（Coq/Rocq）、および Isabelle を通じてカーネル健全性スキーマカタログを実行。`--backend` と `--strict` をサポート | `external-prover-replay.json` |
| `--differential-lean-checker` | 正規バッテリーに対する証明書ごとの Rust ↔ Lean `ReferenceChecker` の一致検証 | `differential-lean/{battery,agreement}.json` |
| `--kernel-v0-roster` | `kernel_v0` の Verum セルフホストマニフェストとファイルシステムの比較 | `kernel-v0-roster.json` |
| `--kernel-intrinsics` | カーネル組込みレジストリ — すべての `kernel_*` ディスパッチエントリ | stdout (`--format plain\|json`) |
| `--kernel-discharged-axioms` | 組込み証拠インベントリ。構造的ステータスと 0 件の証明解除 | `kernel-discharged-axioms.json` |
| `--differential-kernel` | 3 スロット間のカーネル一致検証（`proof_checker`、`proof_checker_nbe`、`kernel_v0`） | `differential-kernel.json` |
| `--differential-kernel-fuzz` | カーネルレジストリに対する変異プロパティファザー | `differential-kernel-fuzz.json` |
| `--reflection-tower` | 定理リプレイを伴わない、宣言されたフットプリントと有限リフレクション診断 | `reflection-tower.json` |
| `--codegen-attestation` | パスごとのコード生成カーネル解除ステータス（6 個のコード生成パス） | `codegen-attestation.json` |

### 1.2 ATS-V（アーキテクチャ型）バンド {#1-2-ats-v-architectural-types-band}

| フラグ | 検証対象 | 出力 |
|------|----------|--------|
| `--arch-discharges` | 46 パターンアンチパターンカタログと 20 個の ATS-V カーネル組込み関数 | `arch-discharges.json` |
| `--arch-coverage` | アノテーション密度＋Shape 欠落レポート | `arch-coverage.json` |
| `--arch-corpus` | アノテーション付き cog の Lifecycle ごとのインベントリ | `arch-corpus.json` |
| `--counterfactual` | Shape に対する非破壊的シナリオバッテリー | `counterfactual.json` |
| `--adjunctions` | アーキテクチャ随伴検出（4 個の正規ペア） | `adjunctions.json` |
| `--yoneda` | 仕様 §20.7 に準拠した米田同値チェッカー | `yoneda.json` |

### 1.3 フレームワーク公理＋引用バンド {#1-3-framework-axiom-citation-band}

| フラグ | 検証対象 | 出力 |
|------|----------|--------|
| `--framework-axioms` | 引用ロスター — すべての `@framework(name, "...")` マーカー | stdout (`--format plain\|json`) |
| `--framework-conflicts` | 証明が相互に矛盾する引用ペアの検出 | stdout (`--format plain\|json`) |
| `--framework-soundness` | コーパス側の引用メタデータ分類器。参照は証明を保証しない | stdout (`--format plain\|json`) |
| `--foundation-profiles` | cog ごとの Foundation インベントリ（ZFC / HoTT / Cubical / Cic / MLTT / Eff / Custom） | `foundation-profiles.json` |
| `--accessibility` | `@accessibility(λ)` Diakrisis Axi-4 マーカーの列挙 | stdout (`--format plain\|json`) |
| `--soundness-iou` | カテゴリ別の未解決規則（admit、未検証参照、未サポート操作、モデル判定欠如の個別カウント付き） | `soundness-iou.json` |
| `--dependent-theorems <axiom>` | 下流の定理への影響を調べる apply-graph ウォーカー | `dependent-theorems-<axiom>.json` |
| `--apply-graph` | 依存関係解決、および個別に報告される未検証の定理義務 | `apply-graph.json` |
| `--bridge-discharge` | `verum_kernel::dispatch_intrinsic` を通じた証明本体の `apply kernel_*_strict(...)` 呼び出し箇所リプレイ | `bridge-discharge.json` |
| `--bridge-admits` | ブリッジマーカーの admit とその引用 IOU | stdout (`--format plain\|json`) |

### 1.4 衛生＋一貫性バンド {#1-4-hygiene-coherence-band}

| フラグ | 検証対象 | 出力 |
|------|----------|--------|
| `--hygiene` | 明確化衛生チェック：すべての self-X が `(Φ, κ, t)` として分解されること | stdout (`--format plain\|json`) |
| `--hygiene-strict` | トップレベルの自由関数を走査し、未分解の生の `self` 出現（`E_HYGIENE_UNFACTORED_SELF`）を拒否する | stdout (`--format plain\|json`) |
| `--coord` | cog ごとの MSFS 座標列挙（Foundation × Stratum） | stdout (`--format plain\|json`) |
| `--coord-consistency` | cog 間の MSFS 座標整合性（引用された座標の上限ゲート） | stdout (`--format plain\|json`) |
| `--no-coord` | デフォルトの定理ごとの座標監査をスキップする、引数なしの `verum audit` 用修飾子 | 引数なしの `verum audit` 用修飾子 |
| `--coherent` | 運用的一貫性：α/ε 双方向証明書判定 | stdout (`--format plain\|json`) |
| `--epsilon` | ε 側施行監査（Diakrisis 108.T 双対性） | stdout (`--format plain\|json`) |
| `--proof-honesty` | 9 カテゴリにわたる構文的証明本体分類（証明リプレイなし）。`verum_verification::contract_honesty`（`ARH-001..004`）と対をなす | stdout (`--format plain\|json`) |

### 1.5 クロスフォーマット＋エクスポートバンド {#1-5-cross-format-export-band}

| フラグ | 検証対象 | 出力 |
|------|----------|--------|
| `--round-trip` | 108.T AC/OC 双対性ラウンドトリップステータス分類（`Decidable` / `SemiDecidable` / `Undecidable`） | stdout (`--format plain\|json`) |
| `--cross-format-roundtrip` | `coqc` / `lean` によって検査される定理ごとの Coq（`.v`）および Lean 4（`.lean`）出力（`--docker` をサポート） | `cross-format-roundtrip/cross-format-roundtrip.json` |
| `--cross-format` | 必須の外部バックエンド（`Coq`、`Lean4`、`Dedukti`）を横断するクロスフォーマット CI ハードゲート | stdout (`--format plain\|json`) |
| `--owl2-classify` | コーパスに対する OWL 2 FS オントロジー分類グラフ | stdout (`--format plain\|json`) |

### 1.6 機械化・カバレッジバンド {#16-roadmap-coverage-band}

| フラグ | 検証対象 | 出力 |
|------|----------|--------|
| `--htt-roadmap` | Lurie Higher Topos Theory 機械化カバレッジ（`verum_kernel::mechanisation_roadmap`） | stdout (`--format plain\|json`) |
| `--ar-roadmap` | Adámek–Rosický（1994）局所表現可能圏・アクセス可能圏の機械化カバレッジ | stdout (`--format plain\|json`) |
| `--manifest-coverage` | `Verum.toml` マニフェストフィールドの配線ステータス（`load-bearing` / `partial` / `embedder-load-bearing` / `forward-looking`） | `manifest-coverage.json` |
| `--mls-coverage` | マルチレベルセキュリティ（MLS）分類トポロジ（機密指定された関数・パラメータ、`@declassify` 境界、シンクコンテキスト） | `mls-coverage.json` |
| `--verify-ladder` | cog ごとの検証戦略ラダー列挙 | stdout (`--format plain\|json`) |
| `--ladder-monotonicity` | 検証ラダー上の ν-順序数単調性チェック | stdout (`--format plain\|json`) |

### 1.7 ツーリング側バンド {#1-7-tooling-side-band}

| フラグ | 検証対象 | 出力 |
|------|----------|--------|
| `--proof-term-library` | 正規証明項例のインベントリ | `proof-term-library.json` |
| `--signatures` | クロスフォーマットラウンドトリップ来歴署名監査 | `signatures.json` |
| `--attribute-registry` | コンパイラ属性レジストリのエクスポート（`name`、`category`、`doc`） | `attribute-registry.json`（`--format json` 指定時） |
| `--stdlib-layers` | 埋め込み標準ライブラリ層分類（`runtime` / `proof` / `meta`） | `stdlib-layers.{md,json}` |
| `--proof-archive` | 埋め込み VBC 証明アーカイブの定理レシートおよび整合性監査 | `proof-archive.{md,json}` |
| `--docker` | `--cross-format-roundtrip` のコンテナバックエンド修飾子（正規イメージ内で `coqc` / `lean` を実行） | `--cross-format-roundtrip` 用の修飾子 |

### 1.8 集約器 {#1-8-aggregator}

| フラグ | 検証対象 | 出力 |
|------|----------|--------|
| `--bundle` | 実行 ID と実行可能ファイル ID を伴う現在のゲート実行診断。集約された証明主張は含まない | `bundle.json` |

実行に紐づけられたレシート（run-bound receipt）は、入力が変更されていなくても個別の呼び出し識別子を持つ。決定論的な意味的結果が同じであっても、2 つの実行が同一の実行になるわけではない。

## 2. バンドル集約器 {#2-the-bundle-aggregator}

`verum audit --bundle` は構成された監査ゲートを統括実行し、新しい実行 ID と実行可能ファイルハッシュの下に実行結果を記録する。入力と呼び出しが紐づけられていないレガシーなレポートファイルはインポートしない。`checks_passed` は構成されたゲートの実行結果を報告し、`l4_load_bearing` は false である。バンドルは証明の証拠ではなく、リポジトリ内のすべての定理の暗黙的なリプレイでもない。厳密な実行の証明レシートについては、[ネイティブリプレイ](../tooling/native-proof-replay.md)を参照のこと。

成功の意味はゲートごとに異なる。依存関係解決、メタデータの一貫性、有限の診断サンプル、および証明書リプレイは、それぞれ異なる問いに答えている。あるゲートでの肯定的な結果が、別のゲートにおける未検証の義務を解除することはない。`verum_kernel::verdict::VerificationVerdict::StructuralOnly` は判定の集約時にその区別を保持する。

証明承認（proof-admission）ワークフローでは、厳密なソース命題、その明示的な仮定、エラボレーションレシート、およびネイティブ証明書の結果をアーカイブする必要がある。生成されたスキャフォールドに対する緑色のアーキテクチャ監査や外部コンパイルの成功によって、これらの成果物を代替することはできない。

## 3. ゲートごとの意味論 {#3-gate-by-gate-semantics}

### 3.1 `--arch-discharges` — カタログゲート {#3-1-arch-discharges-the-catalog-gate}

20 個の ATS-V カーネル解除組込み関数（基本 8 個、サーフェス 4 個、運用エンジン 4 個、敵対的閉包組込み関数 4 個）をディスパッチし、[46 パターンカタログ](./anti-patterns/overview.md)（`AP-001`..`AP-046`）の全エントリを安定した RFC コードおよびドキュメント URL とともに列挙して、`target/audit-reports/arch-discharges.json` に書き出す。列挙された組込み関数のいずれかがディスパッチに失敗した場合、ゲートは非ゼロで終了する。

cog ごとのアンチパターン検査はコンパイル中の `phase_ats_v` および `--arch-corpus` 下のコーパス全体で実行される。ATS-V には抑制属性（suppression attribute）やグローバルな抑制オーバーライドは**存在しない**。意図的な境界越えは型付きブリッジまたは証人を通じて宣言する（[明示的ブリッジと証人](./anti-patterns/overview.md#6-suppressions-and-exceptions)を参照）。

### 3.2 `--counterfactual` — 非破壊的シナリオバッテリー {#3-2-counterfactual-non-destructive-scenario-battery}

反事実ゲートは、すべての正規 [`ArchProposition`](./mtac.md) と [11 メトリクスのベースライン `ArchMetric` セット](./counterfactual.md)の直積をカバーする合成バッテリーを実行する。バッテリーの各エントリは次の問いを立てる。

> *この Shape が与えられたとき、プリミティブを 1 つ変更しても、不変条件は引き続き成立するか？*

CLI ゲートは固定の 5 エントリのピンバッテリーを実行し、4 つの `InvariantStatus` 結果すべて（エントリ 1 で `HoldsBoth`、エントリ 2 および 3 で `HoldsNeither`、エントリ 4 で `HoldsAltOnly`、エントリ 5 で `HoldsBaseOnly`）を意図的にテストする。すべてのエントリが自身の `expected_status` と一致したとき（`pin_ok: true`）にのみ合格（`load_bearing: true`）となる。

出力 JSON には各バッテリーエントリで観測された `InvariantStatus` と期待される `InvariantStatus`（4 つの分岐：`HoldsBoth` / `HoldsBaseOnly` / `HoldsAltOnly` / `HoldsNeither`）が記録されるため、監査人はゲートを再実行せずに 4 つの分岐すべてが活性を保っていることを確認できる。

### 3.3 `--differential-kernel` — 3 スロットカーネル一致検証 {#3-3-differential-kernel-two-kernel-agreement}

正規証明書バッテリーを **3 スロット**の `verum_kernel::kernel_registry::KernelRegistry::default()` レジストリで実行する。

1. **`proof_checker`**（アルゴリズム A） — 明示的代入 + WHNF を伴う双方向型検査（`verum_proof::proof_checker`、`verum_kernel::proof_checker` に再エクスポート）。LCF スタイルの信頼基盤。
2. **`proof_checker_nbe`**（アルゴリズム B） — クロージャ + レベル添字付きクォートを用いた独立した評価による正規化（normalisation-by-evaluation）実装（`verum_proof::proof_checker_nbe`、`verum_kernel::proof_checker_nbe` に再エクスポート）。
3. **`kernel_v0`**（スロット C） — アルゴリズム A を囲むブートストラップメタデータ整合性ラッパー（`verum_kernel::kernel_registry::KernelV0Kernel`）。証明書の受理に加えてマニフェストの健全性、有界な基礎論的フットプリント、および厳格組込み関数のディスパッチを検査する（独立した項検査実装ではない）。

証明書ごとに、ゲートは `verum_kernel::kernel_registry::AgreementVerdict` を出力する。

- `Unanimous`（JSON タグ `"unanimous_accept"`） — 登録されたすべてのカーネルが証明書を受理。
- `UnanimousReject`（JSON タグ `"unanimous_reject"`） — 登録されたすべてのカーネルが拒否（意図的なネガティブコントロール）。
- `Disagreement`（JSON タグ `"disagreement"`） — カーネル間で不一致。`accepting` と `rejecting` のカーネル名を列挙する（ゲートは失敗する。チェッカーの乖離バグを示す）。
- `Incomplete`（JSON タグ `"incomplete"`） — チェッカーが運用上完了に失敗したか、実行された異なるカーネルが 2 つ未満。

一致検証は提供された証明書に関するものである。すべてのソース定理がエラボレーションおよび検査されたことを意味するわけではなく、チェッカー自身の健全性の証明を構成するものでもない。不一致があれば監査は失敗する。

### 3.4 `--differential-kernel-fuzz` — 変異プロパティファジング {#3-4-differential-kernel-fuzz-mutation-property-fuzzing}

`--differential-kernel` の上に構築される。正規証明書ロスターを取り、11 種類の変異文法（宇宙リフト、部分項スワップ、束縛子書き換え、適用注入など）を適用して、すべての変異体をすべてのカーネルで実行する。プロパティ不変条件は「すべての変異体がカーネル間で全員一致の結果を生むこと」である。いかなる不一致もカーネルのバグである。

このキャンペーンは有界（デフォルト 500 回反復、決定論的 xorshift64* シード）であり、不一致は実行を跨いで再現可能である。

### 3.5 `--reflection-tower` — 構造診断 {#3-5-reflection-tower-structural-diagnostics}

モデルの 4 つの名前付きステージ（`Base`、`StableUnderUniverseAscent`、`BoundedByOneInaccessible`、`AbsoluteBoundaryEmpty`）を検査する。それらのデータは宣言された規則フットプリント、有限の証拠サンプル、および引用から構成される。

レポートは `proof_status: "structural_only"` および `load_bearing: false` を持つ。正のステージ数およびサンプル数は診断情報として利用可能だが、両方の証明解除カウントはゼロである。名前付き数学的義務の証明がリプレイされていないため、コマンドは非ゼロを返す。

宣言された基数インデックスを比較しても無矛盾性境界は確立されない。有限個の宇宙インデックスを検査しても普遍的な安定化は確立されない。完全なフィールド契約については、[リフレクションタワー](../verification/reflection-tower.md)を参照のこと。

### 3.6 `--codegen-attestation` — パスごとの解除ステータス {#3-6-codegen-attestation-per-pass-discharge-status}

Verum のコード生成パイプラインは一連のパス（VBC ローワリング、SSA 構築、レジスタ割り当て、線形スキャンレジスタ割り当て、LLVM 出力、マシンコード出力）で構成される。各パスには公開された健全性不変条件（例：「レジスタ割り当てはプログラムの意味論を保存する」）がある。codegen-attestation ゲートはパスごとに次のいずれかを報告する。

- `Discharged` — 不変条件について Verum 内部の公開済み証明が存在する。
- `DischargedByFramework` — 不変条件は登録済みフレームワーク内の引用された上流証明 `(lemma_path, framework, citation)` によって解決されている。
- `AdmittedWithIou` — 不変条件は外部の公開済み文献（CompCert、Vellvm、CompCertELF など）への引用と対応する `core/verify/codegen_soundness/<tag>.vr` 宣言を伴う、名前付きだが未解決の IOU として容認されている。
- `NotYetAttested` — 不変条件は記録されたアテステーションがなく、コードレビューのみで信頼されている。

`verum_kernel::codegen_attestation::manifest()` 内の 6 つのパスはいずれも文献引用と対応する `.vr` 宣言を伴う `AdmittedWithIou` を持ち、シミュレーション証明が機械化されるにつれて各エントリが個別に `DischargedByFramework` または `Discharged` へと昇格する。

### 3.7 `--framework-axioms` — 引用ロスター {#3-7-framework-axioms-citation-roster}

公理、定理、および補題に付与されたすべての `@framework(name, "citation")` マーカーを走査し、フレームワークごとにグループ化して構造化インベントリを出力する。これこそがプロジェクトの外部信頼境界である。

このインベントリを読む監査人は、プロジェクトの証明の健全性がどの外部コーパスに依存しているかを引用単位で正確に列挙できる。基盤および引用の不一致は [`AP-023 FoundationForgery`](./anti-patterns/articulation.md#ap-023)（宣言された基盤が引用された `@framework` コーパスと矛盾する）および [`AP-026 FoundationContentMismatch`](./anti-patterns/articulation.md#ap-026)（コード本体がブリッジなしに他基盤の構成要素を使用している）によって捕捉され、`--coord-consistency` は `@framework(...)` 引用を欠く検証済み定理にフラグを立てる。

### 3.8 `--kernel-soundness` — 外部規則モデル {#3-8-kernel-soundness-external-rule-models}

`target/audit-reports/kernel-soundness/` 配下に規則モデルファイルを出力する。これらのモデルとその仮定は個別にレビューする必要がある。外部の証明支援系が生成された定義や公理化を受理したとしても、それが Verum の実装やソース定理を忠実に表現していることの証明にはならない。この監査は公開コマンド `verum export` とは別個のものであり、`verum export` は未サポートの外部定理エクスポートを拒否する。[証明のエクスポート](../verification/proof-export.md)を参照のこと。

## 4. JSON スキーマ {#4-json-schema}

スキーマバージョンは個別のレポート種別に属する。コンシューマはすべての監査コマンドが 1 つのスキーマを共有すると仮定してはならず、レポート種別とそれがサポートするバージョンに基づいてディスパッチしなければならない。

| レポート | バージョン | 証明権威フィールド |
|---|---|---|
| `--proof-honesty` | `3` | 9 つの証明本体カテゴリにわたる構文的分類（`crates/verum_cli/src/commands/audit/proof_honesty.rs`）。証明リプレイ結果は含まない。仕様の誠実性（`ARH-001` 空またはデフォルト `true` の命題、`ARH-002` 空虚な事後条件／トートロジー、`ARH-003` 仮定の反復 `ensures ⊆ requires`、`ARH-004` 矛盾する事前条件）は `crates/verum_verification/src/contract_honesty.rs` で深さ制限付き走査（`MAX_ANALYSIS_DEPTH = 256`）により別途強制される。 |
| `--kernel-discharged-axioms` | `3` | `proof_status`、`citation_count`、`discharge_count`、`evidence_breakdown`。 |
| `--kernel-soundness` | `2` | `backend_models` は抽象型付けスキーマの導出を数える。`external_replay` は `not_run`。 |
| `--external-prover-replay` | `2` | `execution_passes`、`schema_elaboration_complete`、`axiom_dependencies`、および `implementation_correspondence`。 |
| `--trust-extension-report` | `2` | 規則分類、未解決引用、および理由。 |
| `--soundness-iou` | `3` | 未解決規則の種類ごとの個別合計と行。 |
| `--reflection-tower` | `4` | `proof_status`、`load_bearing`、`structurally_consistent`、正の診断カウントおよび個別のゼロ解除カウント。 |

apply-graph レポートは、各定理の `dependencies_resolved` を `proof_status` および `unverified_theorems` の合計とは別に公開する。未知のスキーマには明示的なアダプタが必要であり、証明ステータスが欠落している場合に暗黙的に認証成功と解釈してはならない。

組込み関数レポートでは、`computed`、`cited`、`needs_structural_args` が証拠の由来を記述する。リフレクションレポートでは、`diagnostic_holds` が観測結果を記述し、`discharges: false` がその証明の限界を示す。ダッシュボードやアーカイブではこれらの区別を保持すること。

## 5. CI 統合 {#5-ci-integration}

典型的な CI パイプラインは、すべての PR および main ブランチの先端で `verum audit --bundle` を実行する。

```yaml
# .github/workflows/ats-v-audit.yml
name: ATS-V audit

on: [push, pull_request]

jobs:
  bundle:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - name: Install Verum CLI (workspace crate verum_cli)
        run: cargo install --path crates/verum_cli
      - run: verum audit --bundle
      - uses: actions/upload-artifact@v4
        with:
          name: audit-reports
          path: target/audit-reports/
```

確立しておくべき 2 つのパターンがある。

1. **main 上のすべての bundle.json をアーカイブする。** `bundle.json` ファイル群はプロジェクトの*監査記録（audit chronicle）*——各リビジョンの判定を時系列順に記録したもの——を形成する。監査人は最新のスナップショットだけでなく、この記録全体をレビューする。
2. **PR 間でゲートごとの判定の差分を取る。** `arch-discharges` が `ok` から `violations` に反転した PR は、違反の絶対数よりも多くの情報を提供する。CI は差分（delta）を表面に提示すべきである。

## 6. 二重判定サーフェス {#6-the-dual-verdict-surface}

プレーン出力は簡潔な開発者向けサマリを提供し、JSON はレビューとアーカイブのために詳細な観測結果を保持する。どちらも結果のスコープを維持しなければならない。すべての診断フラグが肯定であることを理由に、ユーザーインターフェースが `structural_only` を検証済みバッジ（verified badge）へと変換してはならない。

## 7. 「load-bearing」の意味 {#7-what-load-bearing-means}

`load_bearing` は、それを生成したレポートの契約の下で解釈すること。アーキテクチャの一貫性チェックは、プロジェクト内のすべての定理の証明ではない。ネイティブリプレイの成功は、宣言された仮定の下での特定の形式的判定を確立するものであり、ソースとの対応関係（source correspondence）はソースレベル認証の別の要素である。

組込み関数監査、リフレクション監査、および apply-graph 監査は、それぞれの名前付き数学的義務に必要な証明項を保持していない。それらの構造的観測は依然として有用だが、バンドルサマリ、引用、あるいは別の命題の検査成功を通じて証明権威を獲得することはできない。

## 8. 活性ピン — 監査の監査 {#8-liveness-pins-the-audit-s-audit}

自然な疑問として、*「監査ゲートが黙って通過してしまっていないと、どうしてわかるのか？」*というものがある。Verum の答えは**活性ピン（liveness pins）**——ゲートを*失敗させる*ように設計された合成入力——である。すべてのゲートには少なくとも 1 つの活性ピンが同梱されている。

- `verum_kernel` ユニットテストスイート（`crates/verum_kernel/src/kernel_registry.rs`）は、本物のカーネルと並んで合成の `AlwaysAcceptKernel` をピン留めしており、`KernelRegistry::verify_all` における暗黙の受理の退行があれば CI が失敗するようになっている（一方で、CLI の `--differential-kernel` ゲートは 3 つの実スロットである `proof_checker`、`proof_checker_nbe`、および `kernel_v0` を用いて `KernelRegistry::default()` を実行する）。

これらのネガティブコントロールは、テストされたケースにおける暗黙の受理や壊れた診断を検出する。これらはテスト証拠を強化するが、チェッカー健全性の証明を構成したり、未テストのコーパス宣言を認証したりするものではない。

## 9. 敵対的診断組込み関数 {#9-adversarial-diagnostic-intrinsics}

組込み関数レジストリには、ATS-V 宣言的サーフェスに対する攻撃パターンに対処する検査が含まれている。それらの結果は構造的診断であり、アノテーション付き公理宣言の証明ではない。攻撃カタログについては[敵対的脅威モデリング](./red-team.md)を参照のこと。

| 組込み関数 | パターン | 診断目的 |
|---|---|---|
| `kernel_arch_capability_ontology_check`            | AT-1   | ATS-V フェーズを通過する前に、すべての `Capability.CustomCapability(tag)` の `tag` が登録済みでなければならない。偽の高特権ケイパビリティの注入を阻止する。 |
| `kernel_arch_theorem_cve_required`                 | AT-2   | `Lifecycle.Theorem(...)` は `strict` フラグに関係なく完全な CVE 閉包を要求する——Theorem ステータスは意味論的に CVE+ を含意する。 |
| `kernel_arch_yoneda_canonical_roster_complete`     | AT-3   | 米田同値判定は、`agreements` リストが完全な正規 5-ロスターを網羅する場合にのみ拘束力を持つ。単一観測者による捏造を阻止する。 |
| `kernel_arch_consumes_format_check`                | AT-5   | `consumes` フィールドのエントリは `<resource>/<positive_int> <unit>` に一致しなければならない。形式違反は AP-025 DeclarationDrift として現れる。 |

AT-4（`composes_with` 解決における合成パストラバーサル）はモジュールローダに委譲されており、網羅性のため[敵対的脅威モデリング](./red-team.md)に文書化されている。

これらの名称には Verum 側の宣言と対応する `dispatch_intrinsic` 分岐が存在する。`crates/verum_kernel/tests/k_arch_v_alignment.rs` を含むクロスサイド整合チェックにより、これらのレジストリ間の乖離を検出できる。ただし、整合性はアノテーション付き定理の証明を提供するものではない。その命題、前提、および証明項には依然として実際の検証が必要である。

## 10. 推移的ピア解決層 {#10-the-transitive-peer-resolution-layer}

ほとんどの ATS-V 検査は*局所的（local）*であり、単一の cog の宣言された Shape を自身の本体と照合して検査する。2 つの検査は*cog 間（cross-cog）*レベルで動作する：AP-019 `FoundationDowngrade` と AP-024 `TransitiveLifecycleRegression` である。どちらも `composes_with` グラフを走査するが、その走査は局所的検査と次の 2 点で異なる振る舞いをする。

1. **グラフは増分的に構築される。** 各 cog のパースされた `@arch_module(...)` Shape はコンパイル時に登録され、セッションスコープのピアレジストリを構築する。リゾルバ実行時に未登録のピアは黙ってスキップされる（偽陽性なし）。単一パスアーキテクチャは維持される。
2. **走査は深さを意識する（depth-aware）。** 直接の 1 ホップのドリフトはすでに標準のピア解決検査によって捕捉されている。推移的層は*より深く*——深さ `≥ 2` のみ——を走査するため、厳密に異なる診断クラスを生成する。

### 10.1 推移的ウォーカー {#10-1-the-transitive-walker}

深さ優先ウォーカーは開始 cog からピアグラフを反復し、循環防止機構と **32** ホップの深さヒューズ（これまでに観測されたすべての実世界のグラフに対して十分）を備えて到達可能なすべての cog を訪問する。各訪問では走査した `path`、訪問先 cog の `shape`、および現在の `depth` が運ばれる。呼び出し元は推移的クラスを分離するために `depth ≥ 2` でフィルタリングする。

2 つのポリシーアダプタがこのウォーカーを使用する。

- `resolve_transitive_lifecycle_regressions` — `Lifecycle.rank()` が開始 cog より真に**小さい**（`Theorem(6) > ... > Retracted(0)`）到達可能なピアをすべて報告し、`(intermediate, terminal, regressed_lifecycle)` タプルを出力する。
- `resolve_transitive_foundation_downgrades` — `foundation` が開始 cog の Foundation と異なり、かつ相互に包摂関係にない到達可能なピアをすべて報告し、`(peer, peer_foundation, self_foundation)` タプルを出力する。

両アダプタとも、ピアレジストリスナップショットに対する*純粋関数*であり、再実行可能・決定論的・冪等である。

### 10.2 監査パイプラインへの組み込み {#10-2-wiring-into-the-audit-pipeline}

各 cog の ATS-V フェーズは、セッションのピアレジストリに対してこれら 2 つのアダプタを呼び出し、2 つの新しい診断コンテキストフィールドに値を格納する。その後、通常の AP-019 および AP-024 エミッタが直接エッジの検出結果と併せてこれらを消費するため、単一 cog の監査レポートには直接違反と推移的違反の両方が含まれる。

（ピアレジストリが利用できない場合に使用される）属性単位の高速パスでは、これらのフィールドは空のままとなる。cog 間の主張は、解決前にピアグラフのスナップショットを取るレジストリ認識エントリポイントでのみサポートされる。

### 10.3 この層の検証 {#10-3-verifying-the-layer}

クロスサイドピンスイートには、この層専用の 4 つのピンが含まれている。完全な契約については[クロスサイドピンテスト §7](./cross-side-pin#7-transitive-peer-walker-pins)を参照のこと。

なお、`verum audit --arch-discharges` は 20 個の静的 `arch_intrinsics` をディスパッチし、cog ごとのグラフを走査せずに `AntiPatternCode::full_list()` を列挙する。推移的な Lifecycle および Foundation の解決は、セッション認識コンパイルパス（`phase_ats_v`）の実行中に `verum_kernel::arch_transitive` 経由で実行され、一方で `verum audit --arch-corpus` はパース済みコーパスに対する cog ごとの違反サマリ（`{"code", "name", "summary"}`）を報告する。

### 10.4 ウォーカーの再利用 {#10-4-reusing-the-walker}

深さ認識走査を必要とする cog 間アンチパターンはこのウォーカーを共有でき、循環防止と 32 ホップの深さ境界を監査カタログ全体で統一できる。

- AP-018 `MissingHandoff` — `exposes` から欠落している必須ピアケイパビリティについて直接エッジを検査する。中間 cog を介した推移的なケイパビリティの受け渡しは、この直接エッジ検査の範囲外である。
- AP-022 `CapabilityLaundering` — 推移的ピアウォーカーを共有するのではなく、特権チェーン上で独自のマルチホップ走査を実行する。

*最初の*違反のみを必要とするアダプタは走査を短絡（short-circuit）させることができ、これはファンアウトの高いピアグラフに対する有用な最適化となる。

## 11. 相互参照 {#11-cross-references}

- [アンチパターン概要](./anti-patterns/overview.md) ——`--arch-discharges` ゲートが消費する 46 パターンカタログ。
- [敵対的脅威モデリング](./red-team.md) ——AT-1..AT-10 攻撃ベクトルとその閉包の詳細な解説。
- [クロスサイドピンテスト](./cross-side-pin.md) ——解除カタログの乖離を防ぐカーネル ↔ Verum 間の整合規律。
- [運用化サーフェス](./operationalisation.md) ——監査レポートが引用する純粋データヘルパー。
- [反事実推論](./counterfactual.md) ——`--counterfactual` ゲートの基盤エンジン。
- [随伴（Adjunctions）](./adjunctions.md) ——`--adjunctions` ゲートの認識器。
- [検証 → 健全性ゲート](../verification/soundness-gates.md) ——すべてのゲートの述語レベル形式化。
- [検証 → 信頼カーネル](../verification/trusted-kernel.md) ——kernel-recheck ゲートおよび differential-kernel ゲートが検証対象とする信頼基盤。
- [ツーリング → CLI](../tooling/cli.md) ——完全な `verum audit` CLI サーフェス。
