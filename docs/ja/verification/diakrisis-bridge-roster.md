---
sidebar_position: 7
title: "Diakrisis ブリッジ・ロスター"
description: "信頼境界サーフェス — プレプリント待ちの型理論的結果を Verum カーネルへ公開する、明示的で名前付きの admit 機構。"
locale: "ja"
canonicalId: "verification/diakrisis-bridge-roster"
canonicalSha256: "480f10170612960f"
slug: "/ja/docs/verification/diakrisis-bridge-roster"
---

# Diakrisis ブリッジ・ロスター {#diakrisis-bridge-roster}

**Diakrisis ブリッジ**機構は、Verum カーネルにおけるプレプリント依存関係を証明本体の中で暗黙化するのではなく、**カーネルサーフェス上で明示的**にします。各ブリッジ admit は特定の Diakrisis の結果（段落番号＋定理番号）を名指しし、[`BridgeAudit`](#bridgeaudit-api) 監査証跡を通じて公開されます。

## クイックスタート {#quick-start}

各ブリッジ識別子とその解消判定を対にしたブリッジ・ロスターのレコードをモデル化します：

```verum
/// Bridge witness record pairing a named bridge entry with its verification verdict.
type BridgeVerdict is Proved | Pending;

type BridgeEntry is {
    id: Text,
    verdict: BridgeVerdict,
};

fn count_proved(entries: &List<BridgeEntry>) -> Int {
    let mut n = 0;
    let mut i = 0;
    while i < entries.len() {
        if entries[i].verdict is BridgeVerdict.Proved {
            n = n + 1;
        }
        i = i + 1;
    }
    n
}

fn main() {
    let roster: List<BridgeEntry> = [
        BridgeEntry { id: "B01", verdict: BridgeVerdict.Proved },
        BridgeEntry { id: "B02", verdict: BridgeVerdict.Proved },
    ];
    let proved = count_proved(&roster);
    assert_eq(proved, 2);
    print(f"diakrisis-bridge roster proved = {proved}/{roster.len()}");
}
```

## なぜブリッジが必要なのか {#why-bridges}

証明カーネルが決定可能フラグメント外の型理論的証明義務に遭遇した際、**拒否**（証明の失敗）と**暗黙の admit**（暗黙の仮定によるゴールの解決）の二択では、監査可能な証明支援系として不十分です。

名前付きブリッジ admit は第 3 の選択肢を提供します。カーネルは**どの** Diakrisis の結果が admit されているかを記録し、そのアルゴリズム的決定可能性の区分を分類して構造化された監査証跡を生成し、`verum audit --bridge-admits` を通じて下流の監査者へ依存関係を公開します。

## ロスター {#roster}

`verum_kernel::diakrisis_bridge::BridgeId` にあるブリッジ admit の完全な一覧は、Diakrisis §16 の決定可能性三分法（`DecidableOnDConv`、`UndecidableRequiresWitness`、および `ConditionalAxiom`）に従います。

| `BridgeId` | 監査文字列 | 決定可能性区分 | Diakrisis の結果 | カーネルコンシューマー |
|---|---|---|---|---|
| `ConfluenceOfModalRewrite` | `diakrisis-16.10` | `DecidableOnDConv` | 定理 16.5 & 16.10（`D_conv` 上の様相書換え合流性） | `verum_kernel::round_trip::canonical_form` |
| `QuotientCanonicalRepresentative` | `diakrisis-16.10-dconv` | `DecidableOnDConv` | 定理 16.5 & 16.10（`D_conv` に制限された商の正規代表元選択） | `admit_quotient_canonical_representative` / `select_quotient_representative` |
| `GeneralGaugeEquivalenceWitness` | `diakrisis-16.7-witness` | `UndecidableRequiresWitness` | 定理 16.7（一般 `~_gauge` の決定不能性）＋ 定理 16.6（`Σ₁` 証人検証） | `admit_general_gauge_equivalence_with_witness` / `select_quotient_representative` |
| `CohesiveAdjunctionUnitCounit` | `diakrisis-14.3` | `ConditionalAxiom` | 定理 14.3（凝集三重随伴 `(∫ ⊣ ♭ ⊣ ♯)`） | `admit_cohesive_adjunction_unit_counit` |
| `EpsMuTauWitness` | `diakrisis-A-3` | `ConditionalAxiom` | 命題 5.1 [C] / MSFS `(O-AC2)` / 公理 A-3（`σ_α / π_α` の `τ`-証人） | `verum_kernel::eps_mu::check_eps_mu_coherence_v3_final` |
| `DrakeReflectionExtended` | `diakrisis-131.L4` | `ConditionalAxiom` | 補題 131.L4（`κ_2` を超える拡張 Drake 反射） | `verum_kernel::universe_ascent::check_universe_ascent_v2` |

### Diakrisis 16.10 — 様相書換えの合流性 {#diakrisis-16-10-confluence-of-modal-rewrite}

**主張**（プレプリント要約）：様相演算子 `Box`、`Diamond`、`Shape`、`Flat`、`Sharp`（凝集様相）上の書換え系は、収束フラグメント `D_conv`（定義 16.3a、定理 16.5 & 16.10）において合流かつ正規化可能です。`D_conv` 内の様相付き項に対する 2 つの異なる簡約は共通の簡約先へ合流します。

**プレプリント依存の理由**：証明は凝集三重随伴 `(∫ ⊣ ♭ ⊣ ♯)` と `Box`/`Diamond` 必然化規則の相互作用に依存しており、カーネル内に構造的な共通簡約先計算アルゴリズムがありません。Diakrisis プレプリントに証明が収録されており、構造アルゴリズムが外部にとどまる間、カーネルは明示的なブリッジ admit を記録します。

**呼び出し箇所**：`verum_kernel::round_trip::canonical_form` — 反復予算（`CANONICALIZE_ITERATION_BUDGET = 64`）を使い切ったとき、`admit_confluence_of_modal_rewrite` が `BridgeId::ConfluenceOfModalRewrite`（`diakrisis-16.10`）を記録します。

**昇格パス**：`admit_confluence_of_modal_rewrite` の本体を構造的な共通簡約先計算で置き換えると、以前に admit されていた呼び出し箇所は `audit = {diakrisis-16.10}` から `audit = {}` へ遷移し、信頼境界が単調に縮小します。

### Diakrisis 16.10（`D_conv`）— 商の正規代表元 {#diakrisis-16-10-dconv-quotient-canonical-representative}

**主張**：`Quotient(base, equiv)` に対する決定可能な正規代表元選択であり、**収束フラグメント `D_conv` に厳格に制限されます**（定義 16.3a、定理 16.5 & 16.10）。

**重要な境界**：このブリッジは定理 16.7 を引用してはなりません。定理 16.7 は正反対の事実 — すなわち、一般の `~_gauge` 同値性は有限公理化理論に対してさえアルゴリズム的に決定不能である（Novikov–Boone / Adian–Rabin 経由）ことを証明しています。一般の有限公理化表現や帰納的可算表現は `BridgeAudit` を変更せずに `QuotientSelectionError::UndecidableOutsideDConv` で拒否されます。

**前提条件（`ConvergentFragmentCert`）**：`check_d_conv_membership` および `admit_quotient_canonical_representative` は、`diakrisis-16.10-dconv` を記録する前に定義 16.3a の 3 つの要件をすべて検証します。

1. `presentation` が `EquationalPresentation::GroundCongruenceClosure` または検証済み `EquationalPresentation::ConvergentTrs`（向き付けられた規則、空でない合流性証明書、整礎な停止測度）であること — `GeneralFinitelyAxiomatized` および `RecursivelyEnumerable` は不可。
2. `finite_skeleton_objects` が `Syn_fin(α)` に対する空でない有限対象骨格であること。
3. `gauge_orbit_bound` が `|Orb_D(α)|` に対する正の有限上界であること。

**呼び出し箇所**：`admit_quotient_canonical_representative`、および `QuotientSelectionGate::ConvergentDConv` 下での統合エントリポイント `select_quotient_representative`。

### Diakrisis 16.7 / 16.6 — 一般ゲージ同値性の証人 {#diakrisis-16-7-16-6-general-gauge-equivalence-witness}

**主張**：`D_conv` の外部では、一般の `~_gauge` 同値性はアルゴリズム的に決定不能であり（定理 16.7）、明示的な有限同値証明書の検証による高々 `Σ₁` 半決定可能にとどまります（定理 16.6）。

**検証（`GaugeEquivalenceWitness`）**：`D_conv` 外の呼び出し元は、端点 `(lhs, rhs)`、空でない `forward_morphism` / `inverse_morphism`、および可逆な 2-セル証人 `left_round_trip_cell` / `right_round_trip_cell` を備えた `GaugeEquivalenceWitness` を渡します（未証明の `CoreTerm::PathTy` 形成や端点が一致しない `Refl(_)` は、`BridgeAudit` を変更せずに `QuotientSelectionError::InvalidGaugeWitness` で拒否されます）。

**呼び出し箇所**：`admit_general_gauge_equivalence_with_witness`、および `QuotientSelectionGate::ExplicitGaugeWitness` 下での `select_quotient_representative`。`BridgeId::GeneralGaugeEquivalenceWitness`（`diakrisis-16.7-witness`）を記録します。

### Diakrisis 14.3 — 凝集随伴の単位・余単位 {#diakrisis-14-3-cohesive-adjunction-unit-counit}

**主張**：凝集三重随伴 `(∫ ⊣ ♭ ⊣ ♯)` に対する単位・余単位の自然性。

**プレプリント依存の理由**：適切な随伴側での `Flat(Sharp(x))` および `Sharp(Flat(x))` の簡約に必要です。Diakrisis 14.3 に証明が収録されています。

**呼び出し箇所**：`admit_cohesive_adjunction_unit_counit`（`canonical_form` には未接続；凝集随伴書換え用に予約）。

### Diakrisis A-3 — K-Eps-Mu τ-証人 {#diakrisis-a-3-k-eps-mu-τ-witness}

**主張**：`K-Eps-Mu` 自然性規則に対する `σ_α / π_α` の `τ`-証人構成（命題 5.1 [C] / MSFS `(O-AC2)` / 公理 A-3）。具体的には、2-関手 `M` と分節 `α` が与えられたとき、自然同値 `τ : ε ∘ M ≃ A ∘ ε` を構成します。

**プレプリント依存の理由**：証人は `Code_S` 射と公理 A-3 を介した `Perform_{ε_math}` 自然性の組み合わせです。プレプリントに完全な構成が収録されており、カーネル内での機械化は保留されています。

**呼び出し箇所**：`verum_kernel::eps_mu::check_eps_mu_coherence_v3_final` は、決定可能な構造ゲートが受理した後の非恒等な正規自然性四角形に対して `EpsMuTauWitness`（`diakrisis-A-3`）を記録します。

**決定可能ゲートのカバレッジ**：深さ保存、自由変数保存、および β-正規化不変性の各ゲートは決定可能でありブリッジを呼び出しません。これらは中核の決定可能フラグメントと `K-Adj-Unit/Counit` 恒等サブケースをカバーします。

### Diakrisis 131.L4 — 拡張 Drake 反射 {#diakrisis-131-l4-extended-drake-reflection}

**主張**：定理 134.T のタイトな `κ_2` 境界を超える、任意の到達不能基数レベル `n ≥ 3` における `κ_n → κ_n` Drake 反射。

**プレプリント依存の理由**：定理 134.T は `(∞,2)`-スタックモデルに `κ_2` 宇宙で十分であることを確立します。補題 131.L4 は多段階上昇の議論によって Drake 反射閉性を上位の `κ`-タワーレベルへ拡張しますが、その議論はカーネル内で未機械化のままです。

**呼び出し箇所**：`verum_kernel::universe_ascent::check_universe_ascent_v2` は、`n ≥ 3` の `KappaN(n)` を含む任意の上昇、または `t > s + 1` の多段階ジャンプ `κ_s → κ_t` に対してこれを admit します。

## BridgeAudit API {#bridgeaudit-api}

監査証跡は `verum_kernel::diakrisis_bridge::BridgeAudit` です。そのサーフェスは次のとおりです。

`BridgeAudit` は以下の操作を提供する不透明な監査コレクタです。

| 操作 | 効果 |
|---|---|
| `new()` | 空の監査を構築します。 |
| `record(bridge, context)` | `context` で `bridge` が admit されたことを記録します。`(bridge, context)` ペアに関して冪等です。 |
| `admits()` | 記録された `BridgeAdmit` エントリを挿入順で返します。 |
| `is_decidable()` | 監査証跡が空である（ブリッジ admit が 1 件も記録されていない）場合に限り `true` を返します。 |
| `bridges()` | この監査証跡に記録された `as_audit_str()` 識別子をソート・重複排除して返します。 |

**冪等性不変条件**：`record(bridge, ctx)` は `(bridge, context)` ペアに関して冪等です。同一の呼び出し箇所から同一のブリッジが呼ばれても 1 回のみ記録されます。

**決定可能性不変条件**：`audit.is_decidable() == audit.admits().is_empty()`。決定可能フラグメント内で完結した実行では監査は空のままとなります。

## 厳密により強い不変条件 {#strict-stronger-invariant}

ブリッジ拡張されたすべてのチェッカは、中核の決定可能フラグメントより**厳密に強力**です。

> 中核の決定可能チェッカが受理する任意のペア `p` について、`p` はブリッジ拡張チェッカでも空の監査（`audit.is_decidable() == true`）で受理されます。

ブリッジ admit を必要とするペアは**空でない監査証跡**を生成します。ブリッジがカーネル内の構造アルゴリズムに置き換えられるにつれて、信頼境界は単調に縮小します。

## 監査者ワークフロー {#auditor-workflow}

外部監査者は `verum audit --bridge-admits`（スキーマバージョン 1 JSON）を使用して、コーパス内でブリッジ admit に依存するすべての定理を列挙します。クリーンな実行では次のように報告されます。

```
scanned files: N
theorems with bridge-admits: 0
  (decidable corpus — every theorem proves within the decidable fragment)
```

空でないフットプリントの例：

```
scanned files: N
theorems with bridge-admits: 12

by bridge:
  diakrisis-16.10       3
  diakrisis-A-3         9

per-theorem footprint:
  msfs_lemma_3_4_outputs_in_s_s_global   diakrisis-A-3 :: core/math/s_definable/lemma_3_4.vr
  ...
```

## 外部証明エクスポート境界 {#foreign-proof-export-boundary}

`verum export` は現在、厳密な言明保存型のプロジェクト変換がまだ有効化されていないため、出力ファイルを作成・変更する前に外部証明ターゲット（`lean`、`coq`、`agda`、`dedukti`、および `metamath`）を**拒否**します（終了コード `106`）。受理要件および現在有効なターゲット（`typed-ir` と `owl2-fs`）については[証明エクスポート](proof-export.md)を参照してください。

内部の `verum_codegen::proof_export` レンダリングコンポーネント内では、ブリッジ admit は暗黙の導出ではなく明示的なターゲットレベルの仮定として表現されます：

| ターゲットレンダラ | ブリッジ admit の表現 |
|---|---|
| Lean 4 | `axiom diakrisis_16_10 : ...` |
| Coq | `Axiom diakrisis_16_10 : ...` |
| Agda | `postulate diakrisis-16-10 : ...` |
| Dedukti | `diakrisis_16_10 : ...`（本体なしシンボル） |
| Metamath | 対応するラベルにおける `$a` 公理文 |

外部証明エクスポートが完全な言明保存とターゲットチェッカーのリプレイを満たすまで、`verum audit --bridge-admits` がブリッジ仮定に関する権威ある監査証跡となります。

## ブリッジを構造アルゴリズムへ昇格させる {#v3-promotion-roadmap}

Diakrisis ブリッジが機械化可能になったとき、カーネル内アルゴリズムへの昇格は局所的な変更で完了します。

1. `admit_<bridge>` の本体を構造アルゴリズムで置き換えます。
2. `BridgeAudit` の仕組みは変更不要です。以前に admit を記録していた各呼び出し箇所は、`audit.record` を呼ばずに完了します。
3. `verum audit --bridge-admits` ウォーカーは、解消されたブリッジについて `0` を報告します。
4. 下流の監査証跡および将来の外部証明エクスポータが、その規則に対するブリッジ仮定を保持しなくなります。

信頼境界は単調に縮小します。

## 監査レポート {#audit-reports}

ブリッジ admit 監査は、`--format json` 付きで呼び出されると、標準出力に機械解析可能な JSON（`schema_version: 1`）を出力します（`audit-reports/bridge-admits.json` などのファイルへリダイレクト可能です）。サンプルは以下のとおりです。

```json
{
  "schema_version": 1,
  "scanned_files": 245,
  "total_with_admits": 12,
  "by_bridge": {
    "diakrisis-16.10": 3,
    "diakrisis-A-3": 9
  },
  "rows": [
    {
      "theorem": "msfs_lemma_3_4_outputs_in_s_s_global",
      "file": "core/math/s_definable/lemma_3_4.vr",
      "bridges": ["diakrisis-A-3"]
    }
  ]
}
```

CI での利用例：

```yaml
- name: Bridge-admit footprint must not grow
  run: |
    verum audit --bridge-admits --format json > audit-reports/bridge-admits.json
    # ベースラインと比較し、ブリッジ数が増加していれば失敗させます。
    python3 scripts/audit-bridge-diff.py \
      --baseline baseline/bridge-admits.json \
      --current  audit-reports/bridge-admits.json
```

## 関連項目 {#see-also}

- [信頼カーネル](trusted-kernel.md) — 中核 K-規則リファレンス
- [証明の誠実性](proof-honesty.md) — コーパス全体の定理本体監査
- [証明エクスポート](proof-export.md) — 有効なエクスポートターゲット、外部証明ターゲットの拒否、および証明書境界
- [フレームワーク公理](framework-axioms.md) — `@framework(name, "citation")` の帰属表示
