---
sidebar_position: 5
title: "カーネルモジュールマップ — 信頼基盤インベントリ"
description: "`kernel` クレート内の各モジュールの役割、担う信頼の範囲、および監査ゲートでの利用方法。"
slug: "/ja/docs/verification/kernel-module-map"
locale: "ja"
canonicalId: "verification/kernel-module-map"
canonicalSha256: "db02cf88d0e0f1e6"
---

# カーネルモジュールマップ {#kernel-module-map}

`verum_kernel` クレートには、証明チェッカー、推論機構、メタデータレジストリ、および診断監査が含まれています。このクレートに属しているからといって、すべてのモジュールが証明権限を持つわけではありません。本マップではそれぞれの役割を区別します。信頼レビューでは、証明書が実際に通る具体的な受理パス（admission path）を追跡する必要があります。

階層化されたアーキテクチャの概要については[信頼カーネル](./trusted-kernel.md)を参照してください。これらのモジュールを利用する監査ゲートについては[監査プロトコル](../architecture-types/audit-protocol.md)を参照してください。

---

## Verum における型付けコンテキストの検査 {#inspecting-a-typing-context-in-verum}

標準ライブラリでは、`core.verify.kernel_soundness.judgment.Context` が名前と型の束縛の順序付き列を所有します。空のコンテキストは `Context.new()` で作成し、`bind` で拡張します。2 つの束縛が同じ名前を共有する場合、`context_lookup` は最も新しい型を借用します。存在しない名前は `Maybe.None` を返します。`context_length` はシャドウイングされた束縛を含めすべての束縛を数えます。コンテキストがペイロードを保持したまま借用された項の外側の形式を検査するには、`core_term_head` を使用します。

## 1. 信頼レイヤー A — 既約コア {#1-trust-layer-a-the-irreducible-core}

健全性のために信頼しなければならない最小限の構成要素は以下のとおりです。

| モジュール | 役割 |
|--------|------|
| `proof_checker` | 代入ベースの Π/Σ/Id チェッカー：双方向の `infer` / `check`、宇宙レベル処理、fuel 制限付き `whnf`、および変数捕捉回避代入。 |
| `proof_checker_nbe` | クロージャとレベル添字付きクォーテーションを用いる NbE（正規化による評価）チェッカー。与えられた判断に対する一致検査については[差分テスト](./two-kernel-architecture.md)を参照してください。 |
| `kernel_registry::KernelV0Kernel` | マニフェスト駆動のブートストラップ検証器。構造検査、宣言されたフットプリント、および組み込み診断は、ネイティブ証明項のリプレイを代替するものではありません。 |
| `proof_checker_meta` | `shift_universes` および `shift_universes_in_context` を含む宇宙レベル引き上げ（universe-lift）操作。項変換は自己無矛盾性の定理を確立するものではありません。 |
| `support` | 共通の CoreTerm 正規化器ファミリー（`NORMALIZE_STEP_LIMIT` で制限されたドライバー上の `normalize` / `normalize_full` / `normalize_with_axioms` / `normalize_with_inductives`）、変数捕捉回避 `substitute`、`definitional_eq` / `definitional_eq_with_axioms`、キュービカル面/区間マーカー（`is_face_top` / `is_face_bot` / `is_interval_one`）、および SMT 証明書リプレイインターフェース（`replay_smt_cert` / `replay_smt_cert_with_obligation`）。Π/Σ/Id の意味でのレイヤー A 信頼対象ではありませんが、正規化器を利用する**すべて**のより広範なカーネル規則にとってはレイヤー A 信頼対象です。 |
| `term` | `CoreTerm` データ型 — 証明項の表現。Π/Σ + キュービカル（PathTy/Refl/PathOver/HComp/Transport/Glue）+ 篩（refinement）+ 商型（Quotient/QuotIntro/QuotElim）+ 帰納型（Inductive/Elim）+ SMT 証明 + フレームワーク公理 + Diakrisis（EpsilonOf/AlphaOf/ModalBox/ModalDiamond/ModalBigAnd/Shape/Flat/Sharp）を網羅する 31 個のコンストラクタ。 |
| `ctx` | 型付けコンテキスト（`Context`）+ フレームワーク公理の帰属（`FrameworkId`）。インターフェースは `extend` / `lookup` / `depth`。登録されたすべての公理は `FrameworkId` を保持するため、`verum audit --framework-axioms` で外部信頼集合の全体を列挙できます。 |
| `errors` | `CheckError` / `KernelError` — カーネルのエラーインターフェース。 |
| `verdict` | `StructuralOnly` を含む標準の `VerificationVerdict`。集約では構造的義務が保持され、無関係な受理済み判断と組み合わせることで解消済み証明に変換されることはありません。 |
| `canonical_battery` | 24 個の証明書からなる標準テスト群（canonical battery） — `verum audit --differential-kernel`（インプロセス N カーネル）と `--differential-lean-checker`（Rust ↔ Lean）で共有される単一の信頼情報源（single source of truth）。各 `CanonicalCert` は自身の `expected_outcome` を保持します（並列のルックアップテーブルはありません）。 |

`verum_proof` におけるポータブルなネイティブ受理パスでは、正確な判断に対して代入チェッカーと正規化チェッカーを使用します。ソース認証では、そのパスにパーサーとスコープ付きエラボレータが追加されます。その他の `CoreTerm` 規則、ソルバーアダプター、およびブートストラップマニフェストにはそれぞれ独立した信頼義務があり、ネイティブチェッカーを参照してもそれらのアダプターの正しさが確立されるわけではありません。

---

## 2. 信頼レイヤー B — 差分テストおよびレジストリレイヤー {#2-trust-layer-b-the-differential-and-registry-layer}

| モジュール | 役割 |
|--------|------|
| `differential` | 差分カーネルテストハーネス — 登録されたすべてのカーネルに対してすべての証明書を実行します。 |
| `differential_fuzz` | カーネルレジストリに対するプロパティベースのミューテーションファザー（11 種類のミューテーション文法）。 |
| `kernel_registry` | N カーネルレジストリトレイト `KernelChecker`（`name` + `description` + `verify`）+ `KernelV0Kernel`（Algorithm C）+ `AgreementVerdict` を生成する `verify_all` アグリゲータ。 |

これらのモジュールは、監査時（`verum audit --differential-kernel{,-fuzz}`）に*カーネル実装*の信頼性を検証します。

---

## 3. 信頼レイヤー C — 監査レジストリとメタ健全性 {#3-trust-layer-c-the-audit-registry-meta-soundness}

| モジュール | 役割 |
|--------|------|
| `zfc_self_recognition` | 7 規則の `KernelRuleId` 監査レジストリ + 規則ごとの ZFC + 到達不能基数分解。 |
| `reflection_tower` | 宣言されたフットプリントと有限リフレクション診断。`StructuralOnly` であり、証明の解消（discharge）は行いません（[リフレクションタワー](./reflection-tower.md)）。 |
| `reflection` | メタレベルのリフレクションプリミティブ（ゲーデル符号化、項リフレクション）。 |
| `godel_coding` | メタレベルの証明操作のためのゲーデル数化。 |
| `proof_checker_meta` | 宇宙レベルシフトラッパー。正確な項変換およびコンテキスト変換にはそれぞれ独自の検査が必要です。 |

これらのモジュールは、意図されたメタ理論とその診断情報を整理します。有限サンプル、宣言された基数フットプリント、または文献エントリは、名付けられた数学的定理の証明ではありません。特に、このレジストリはゲーデルの不完全性定理を回避する手段を確立するものではありません。

---

## 4. アーキテクチャ型システム (ATS-V) {#4-architectural-type-system-ats-v}

| モジュール | 役割 |
|--------|------|
| `arch` | 6 つのトップレベルアーキテクチャプリミティブ — `Capability` / `Boundary` / `Lifecycle` / `Foundation` / `Tier` / `Shape`（合成関係は `arch_composition`、MSFS 階層分類は `MsfsStratum` に配置）。 |
| `arch_parse` | `@arch_module(...)` 名前付き引数 → `Shape` パーサー。 |
| `arch_phase` | アーキテクチャ型検査フェーズ — コンパイラパイプラインに組み込まれたアーキテクチャ型検査フェーズ。 |
| `arch_anti_pattern` | 安定した RFC エラーコード付きの 40 パターンからなるアンチパターンカタログ（AP-001..AP-040）。 |
| `arch_composition` | 合成代数 `Shape ⊗ Shape`。 |
| `arch_corpus` | クロス cog コーパス不変条件（循環検出、推移的ライフサイクル回帰）。 |
| `arch_mtac` | 様相時相アーキテクチャ計算（Modal-Temporal Architectural Calculus）プリミティブ（Decision / Observer / ModalAssertion / TimePoint / ArchProposition）。 |
| `arch_counterfactual` | 反事実推論エンジン + メトリクス抽出。 |
| `arch_adjunction` | リファクタリング用随伴解析器（4 つの標準随伴）。 |
| `arch_yoneda` | ATS-V 仕様 §20.7 に基づく米田同値チェッカー。 |
| `arch_capability_inference` | ケイパビリティオントロジー — `PhaseInputs.inferred_used_capabilities` に供給するプリミティブ呼び出し → `Capability` リゾルバ（AP-001 CapabilityEscalation）。 |
| `arch_transitive` | マルチホップ ATS-V 検査のための推移的ピアグラフ走査（AP-019 FoundationDowngrade など）。 |

表面構文のドキュメントについては[型としてのアーキテクチャ](../architecture-types/index.md)を参照してください。

---

## 5. 検証ゴールおよびディスパッチャ {#5-verification-goals-dispatchers}

| モジュール | 役割 |
|--------|------|
| `verification_goal` | 統合型 `VerificationGoal` — 関数コントラクト、定理命題、および篩型述語を網羅する単一の検証インターフェース。 |
| `separation_logic` | ヒープ認識分離論理プリミティブ — 状態を持つプログラム向けの検証インターフェース（[分離論理](./separation-logic.md)）。 |
| `cert` | バックエンド固有の証明トレースと義務ハッシュを運ぶ `SmtCertificate` エンベロープ（スキーマバージョン管理済み）。Z3 / CVC5 / E / Vampire / Alt-Ergo を **TCB から外す**仕組みであり、バグのあるソルバーによる不正な証明は受理済み定理に漏洩することなくリプレイ時に失敗します。 |
| `intrinsic_dispatch` | 組み込み診断ディスパッチ。計算されたフラグと引用は構造的証拠を生成しますが、アノテーションで名付けられた定理を証明するものではありません。 |
| `inductive` | 帰納型登録 + 厳密正値性ウォーカー（`K-Pos`）。 |
| `infer` | より広範なカーネルインターフェース向けの型推論機構。 |

---

## 6. 圏論インフラストラクチャ {#6-categorical-infrastructure}

カーネルの大部分は、証明コーパスで使用される ∞-圏論プリミティブを備えています。各モジュールは特定の数学的構造に対応しています。

| モジュール | 数学的構造 |
|--------|----------------------|
| `adjoint_functor` | 随伴関手定理（HTT 5.5.2.9 / 特殊 AFT） — 解集合条件から随伴対 L ⊣ R を構成する V0 アルゴリズミックカーネル規則。 |
| `cartesian_fibration` | デカルト / 余デカルトファイブレーション（HTT 3.1）+ 直線化 / 非直線化（HTT 3.2.0.1） — アルゴリズミックカーネル規則。 |
| `cofibration` | キュービカル余ファイブレーション計算 — 区間包摂 + 面論理式代数（M-VVA-FU Sub-2.4-cubical）。 |
| `factorisation` | (∞,1)-圏上の分解系（factorisation systems） — V0 アルゴリズミックカーネル規則（HTT 5.2.8）。 |
| `grothendieck` | ∞-グロタンディーク構成（HTT 5.1.4） — アルゴリズミックカーネル規則。 |
| `infinity_category` | ネイティブ (∞,n)-圏論カーネルインフラストラクチャ。 |
| `infinity_topos` | (∞,1)-トポスインフラストラクチャ — アルゴリズミックカーネル規則（Lurie HTT 6.1）。 |
| `limits_colimits` | (∞,1)-圏における極限および余極限 — アルゴリズミックカーネル規則（HTT 1.2.13 + HTT 5.5.3 + HTT 4.4）。 |
| `pronk_fractions` | Pronk の分数双圏（Pronk 1996, *Compositio Mathematica* 102.3）。 |
| `reflective_subcategory` | 反射的部分圏（HTT 5.2.7） — アルゴリズミックカーネル規則。 |
| `truncation` | (∞,1)-圏の n-切断 τ_{≤n} — V0 アルゴリズミックカーネル規則（HTT 5.5.6）。 |
| `universe_ascent` | 圏論的整合性規則 `K-Universe-Ascent` カーネル規則 + `UniverseTier` — メタ分類子適用 `M_stack(α)` が宇宙階層を健全に上昇することを検証します。 |
| `whitehead` | (∞,n)-同値のための Whitehead 判定基準 — V0 アルゴリズミックカーネル規則（HTT 1.2.4.3 一般化）。 |
| `yoneda` | 米田埋め込み + ∞-カン拡張 — アルゴリズミックカーネル規則。 |

これらのモジュールは公表された数学文献を引用しており、その内容は[フレームワーク公理監査](./framework-axioms.md)で可視化される `@framework(...)` マーカーのもとで受理されます。

---

## 7. 健全性アダプター {#7-soundness-adapters}

| モジュール | 役割 |
|--------|------|
| `axiom` | `CoreTerm::Axiom` コンストラクタ — 外部引用からカーネル検査可能な項への唯一のパス。 |
| `framework_citation` | `@framework(name, "...")` → `FrameworkCitation` データレイヤー + マニフェストコレクタ。 |
| `accessibility` | Adámek-Rosický 1.26 — κ-到達可能圏のアルゴリズミック λ-フィルター余極限閉包（HTT 5.1.4 グロタンディーク構成に次ぐ MSFS 第 2 の基盤ピボット。MSFS §6.1 β 部 Step 4 および AR-AFT ベースの補題 10.3 (ι, r) 構成のブロックを解除します）。 |
| `foundation_profile` | `FoundationProfile` 列挙型 — ZFC ファミリー（`Zfc`, `ZfcOneInaccessible`, `ZfcTwoInaccessibles`, `ZfcThreeInaccessibles`）、MLTT ファミリー（`Mltt`, `MlttUip`, `PredicativeMltt`）、`Hott`、`Cubical`、および `Cic` を網羅する 10 バリアント。コーパスごとの基礎分類と監査フィルタリングを駆動します。 |
| `foreign_system` | `ForeignSystem` 列挙型 — Verum がエクスポート / 再検査の対象とする 7 つの外部証明システム（`Coq`, `Lean4`, `Mizar`, `Isabelle`, `Agda`, `Dedukti`, `Metamath`）の単一の信頼情報源。 |
| `diakrisis_bridge` | ラウンドトリップおよびコヒーレンスヘルパーの利用者向けに、明示的に仮定されたブリッジ結果を `BridgeAudit` に記録します。 |
| `eps_mu` | 与えられた分節（articulation）項および制定（enactment）項の条件を検査します。一般的な τ-証人は依然としてブリッジ仮定のままです。そのため、スキーマインベントリでは一般的な `K_Eps_Mu` 型付け規則を省略しています。 |
| `depth` | 篩ファミリー向けの M 反復深度証人 — `m_depth`（有限値、Diakrisis T-2f*、ベースライン `K-Refine` が使用）と `m_depth_omega`（ε₀ 未満のカントール標準形プレフィックスによる順序数値、定理 136.T 超限層別化、`K-Refine-omega` が使用）の両方を含みます。 |

### 7a. `soundness/` サブモジュール {#7a-the-soundness-submodule}

`soundness/` サブモジュールには、外部証明支援系向けの規則モデル出力器（emitter）が含まれています。これらはネイティブのソース認証とは別個です。生成されたモデルは、独自の型付け規則を仮定したり、結果を公準として仮定したり、簡略化された表現に関する主張を証明したりすることがあります。外部証明器による受理のみでは、Verum 実装の健全性や元のコーパス定理との対応関係は確立されません。含まれるモジュールは以下のとおりです。

| モジュール | 役割 |
|--------|------|
| `soundness::mod` | 標準規則ステータスインベントリ、登録済み IOU 仮定、およびドリフト検査を所有します。ネイティブの拒否および欠落したモデル判断を個別に記録します。 |
| `soundness::lean` | サポートされている抽象 `Typing` スキーマとそのコンストラクタ証明を Lean で出力します。 |
| `soundness::coq` | サポートされている抽象 `Typing` スキーマとそのコンストラクタ証明を Coq で出力します。 |
| `soundness::isabelle` | 変数、宇宙、依存関数、および依存対をカバーする構造的断片の証明を出力します。 |
| `soundness::agda` | Cubical Agda で規則インベントリを出力します。成果物は引用と省略を記録するものであり、型付け証明は提供しません。 |
| `soundness::discharge_status` | ブートストラップおよびコード生成アテステーションマニフェストで使用される独立した `DischargeStatus` を定義します。 |
| `soundness::kernel_v0_manifest` | `kernel_v0` マニフェスト検証テーブル（10 個のブートストラップ規則：K-Var/K-Univ/K-Pi-Form/…）。 |
| `soundness::apply_graph` | 依存関係解決ウォーカー。`dependencies_resolved` を `proof_status` および `unverified_theorems` とは別に報告します。証明適用の型検査は行いません。 |
| `soundness::corpus_export` | 基礎理論ごとのコーパスシリアライザー。 |
| `soundness::expr_translate` + `soundness::proof_body_translate` | AST → 基礎理論ごとの式 / タクティクスクリプト翻訳器。 |

`verum audit --trust-extension-report` は、`canonical_rules()` 内の規則を `Proved`、`UnverifiedFrameworkReference`、`Admitted`、`Unsupported`、または `ModelUnavailable` として分類します。`Proved` 分類は抽象規則スキーマに関するものです。[フレームワーク公理](./framework-axioms.md#the-iou-axiom-registry-kernel-rule-trust-extension)を参照してください。

---

## 8. コード生成アテステーション {#8-codegen-attestation}

| モジュール | 役割 |
|--------|------|
| `codegen_attestation` | パスごとのコード生成カーネル解消マニフェスト（CompCert スタイルのシミュレーション定理）。 |

監査ゲート `verum audit --codegen-attestation` は、すべてのコード生成パスのパスごとの不変条件を走査します。

---

## 9. タクティクおよび証明インフラストラクチャ {#9-tactic-proof-infrastructure}

| モジュール | 役割 |
|--------|------|
| `tactic_elaborator` | タクティクから証明項へのエラボレーション — Verum 証明本体（`proof { ... }` ブロック）を `CoreTerm` 経由でカーネル検査可能な `Certificate` 値に接続します。 |
| `tactics_industrial` | 産業グレードのタクティクインフラストラクチャ — SMT への委譲**ではなく**、決定手続きまたは構造的帰納法によってサブゴールを閉じる本番用タクティク（`lia` / `decide` / `induction` / `congruence` / `eauto` / …）。 |
| `proof_tree` | Z3 `(proof …)` および CVC5 ALETHE 証明形式の消費のための `KernelProofNode` + Phase-2 証明木リプレイ基盤。 |
| `proof_view` | 対話型証明状態エクスプローラー — カーネルの推論木をステップ実行するための現在のインターフェース。 |
| `mechanisation_roadmap` | HTT + Adámek-Rosický 機械化ロードマップマニフェスト — 引用された admit から完全にカーネル検査済みの解消（discharge）への軌道を固定する V0 アルゴリズミックカーネル規則。 |

---

## 10. ラウンドトリップおよびクロスフォーマット {#10-round-trip-cross-format}

| モジュール | 役割 |
|--------|------|
| `round_trip` | 構造的操作および標準形操作を通じて、与えられた項を比較します。`check_round_trip_v2` は使用するブリッジ仮定を記録します。スキーマインベントリでは一般的な `K_Round_Trip` 型付け規則を省略しています。 |
| `cross_format_gate` | クロスフォーマット CI ハードゲート — どの証明がどの証明器にエクスポートされるかを追跡し、ギャップを監査パイプラインに報告するカバレッジマトリクス。 |

これらのモジュールは翻訳およびカバレッジの検査を記録します。公開の[証明エクスポート](./proof-export.md)受理境界はこれとは別であり、情報損失を伴う外部定理のエクスポートは証明書として出力されず拒否されます。

---

## 11. パフォーマンスおよびキャッシュ {#11-performance-caching}

| モジュール | 役割 |
|--------|------|
| `normalize_cache` | `NormalizeCache` — 安定した構造ハッシュをキーとする `support::normalize` / `normalize_with_axioms` / `normalize_with_inductives` 用の DashMap メモ化キャッシュ。`definitional_eq` の高速パス。 |
| `ordinal` | カーネル向けのネイティブ順序数演算 — 巨大基数拡張付きのカントール標準形。様相深度機構（`depth::m_depth_omega`）およびリフレクションタワーで利用されます。 |

（`support` は以前はここに挙げられていましたが、現在はレイヤー A に含まれています。統合された `normalize_core` ドライバーにより、正規化器を利用するすべてのカーネル規則の基盤となっているためです。）

---

## 12. ライブラリエントリポイント {#12-the-library-entry-point}

| モジュール | 役割 |
|--------|------|
| `lib` | クレートの `lib.rs` — パブリック API に加えて統合コード（`KERNEL_RULE_NAMES` 定数、パブリック API の `KernelProofNode` 再エクスポート、`record_inference` ヘルパーなど）を再エクスポートします。 |

---

## 13. モジュール数の要約 {#13-module-count-summary}

```
レイヤー A — 既約コア                   : 10 モジュール
レイヤー B — 差分テスト / レジストリ    :  3 モジュール
レイヤー C — メタ健全性                 :  4 モジュール（proof_checker_meta を含む）
ATS-V                                   : 12 モジュール（arch_capability_inference + arch_transitive を含む）
検証ゴール / ディスパッチャ             :  6 モジュール
圏論インフラストラクチャ                : 14 モジュール
健全性アダプター                        :  8 モジュール + soundness/ サブモジュール（12 ファイル）
コード生成アテステーション              :  1 モジュール
タクティク / 証明木                     :  5 モジュール
ラウンドトリップ / クロスフォーマット   :  2 モジュール
パフォーマンス / キャッシュ             :  2 モジュール
ライブラリエントリポイント                :  1 モジュール（lib.rs）
                                        ─────
                                          合計 79 ファイル
```

レイヤー A の既約コア（`proof_checker.rs` + すべてのカーネル規則が正規化と定義的等価性のために利用するサポート用 `support.rs` ドライバー）が、監査者が可読な信頼基盤です。それ以外のすべては、レイヤー A を参照するかその出力を消費します。`cargo test -p verum_kernel --lib` により、この境界に対して広範なライブラリテストスイートおよび統合テストが固定されています。

---

## 14. 相互参照 {#14-cross-references}

- [信頼カーネル](./trusted-kernel.md) — 3 層規則アーキテクチャ。
- [3 カーネルアーキテクチャ](./two-kernel-architecture.md) — レイヤー B。
- [リフレクションタワー](./reflection-tower.md) — レイヤー C。
- [分離論理](./separation-logic.md) — `separation_logic` モジュールのユーザーインターフェース。
- [フレームワーク公理](./framework-axioms.md) — `framework_citation` を利用する引用インベントリ。
- [型としてのアーキテクチャ](../architecture-types/index.md) — `arch_*` モジュール群。
- [監査プロトコル](../architecture-types/audit-protocol.md) — 上記すべてを利用する監査ゲート群。
