---
sidebar_position: 7
title: "Diakrisis ブリッジ・ロスター"
description: "信頼境界サーフェス — プレプリント待ちの型理論的結果を Verum カーネルへ公開する、明示的で名前付きの admit 機構。"
locale: "ja"
canonicalId: "verification/diakrisis-bridge-roster"
canonicalSha256: "fea6b06226f67b20"
slug: "/ja/docs/verification/diakrisis-bridge-roster"
---

# Diakrisis ブリッジ・ロスター {#diakrisis-bridge-roster}

**Diakrisis ブリッジ**機構は、Verum カーネルにおけるプレプリント依存関係を証明本体の中で暗黙化するのではなく、**カーネルサーフェス上で明示的**にします。各ブリッジ admit は特定の Diakrisis の結果（段落番号＋定理番号）を名指しし、[`BridgeAudit`](#bridgeaudit-api) 監査証跡を通じて公開されます。

## なぜブリッジが必要なのか {#why-bridges}

V2 以前のカーネルでは、決定可能フラグメント外の型理論的証明義務に遭遇した際、二択しかありませんでした：**拒否**（証明の失敗）するか、**暗黙に admit**（任意のユーザー `axiom` が暗黙に解決する）するかです。産業用証明支援系にとって、どちらも許容できるものではありません。

名前付きブリッジのサポートは第 3 の選択肢を導入します：**名前付きブリッジ admit** — カーネルは**どの**プレプリント結果が admit されているかを記録し、構造化された監査証跡を生成して、`verum audit --bridge-admits` を通じて下流の監査者へ依存関係を公開します。

## ロスター {#roster}

ブリッジ admit の完全な一覧は次のとおりです。

| `BridgeId` | 監査文字列 | Diakrisis の結果 | K 規則コンシューマー |
|------------|--------------|------------------|------------------|
| `ConfluenceOfModalRewrite` | `diakrisis-16.10` | 定理 16.10（様相書き換えの合流性） | K-Round-Trip V2 |
| `QuotientCanonicalRepresentative` | `diakrisis-16.7` | 定理 16.7（商の標準代表元） | K-Round-Trip V2 |
| `CohesiveAdjunctionUnitCounit` | `diakrisis-14.3` | 定理 14.3（連接三重随伴） | K-Round-Trip V2 |
| `EpsMuTauWitness` | `diakrisis-A-3` | 公理 A-3（σ_α / π_α τ-証人） | K-Eps-Mu V3-final |
| `DrakeReflectionExtended` | `diakrisis-131.L4` | 補題 131.L4（拡張 Drake 反映原理） | K-Universe-Ascent V2 |

### Diakrisis 16.10 — 様相書き換えの合流性 {#diakrisis-16-10-confluence-of-modal-rewrite}

**主張**（プレプリント、言い換え）: 様相演算子 `Box`、`Diamond`、`Shape`、`Flat`、`Sharp`（連接様相）上の書き換え系は合流的（confluent）です。様相を含む項の異なる 2 つの簡約は、共通のさらなる簡約先で合流します。

**プレプリント待ちである理由**: この証明は連接三重随伴 `(∫ ⊣ ♭ ⊣ ♯)` と `Box`/`Diamond` 必然化との相互作用に依存しており、Verum カーネル内の構造的アルゴリズムとしてまだ着地していません。Diakrisis プレプリントに完全な証明が含まれており、その結果が機械化されるまで V2 では admit します。

**呼び出し箇所**: `verum_kernel::round_trip::canonical_form` — 反復バジェット（`CANONICALIZE_ITERATION_BUDGET = 64`）を使い果たした際に `admit_confluence_of_modal_rewrite` が記録されます。

**V3 昇格パス**: `admit_confluence_of_modal_rewrite` の本体を構造的な共通簡約先計算に置き換えます。以前は admit されていたすべての呼び出し箇所が `audit = {16.10}` から `audit = {}` へと変化し、信頼境界が単調に縮小します。

### Diakrisis 16.7 — 商の標準代表元 {#diakrisis-16-7-quotient-canonical-representative}

**主張**: `Quotient(base, equiv)` に対する、同値関係を法とした商代表元の決定可能な等価性。

**プレプリント待ちである理由**: 標準代表元セレクタは射影写像の切断（section）の選択に依存しており、非有限商に対しては非自明です。Diakrisis 16.7 は定義可能性の仮定のもとで存在を確立していますが、アルゴリズム的内容はまだ機械化されていません。

**呼び出し箇所**: `canonical_form` にはまだ接続されていません。V2.5 の商書き換え拡張のために予約されています。

### Diakrisis 14.3 — 連接随伴の単位・余単位 {#diakrisis-14-3-cohesive-adjunction-unit-counit}

**主張**: `(∫ ⊣ ♭ ⊣ ♯)` 連接随伴三重の単位・余単位の自然性。

**プレプリント待ちである理由**: 適切な随伴側での `Flat(Sharp(x))` および `Sharp(Flat(x))` の簡約（collapse）に必要です。Diakrisis 14.3 に証明が含まれています。

**呼び出し箇所**: `canonical_form` にはまだ接続されていません — 連接随伴書き換え拡張のために予約されています。

### Diakrisis A-3 — K-Eps-Mu τ-証人 {#diakrisis-a-3-k-eps-mu-τ-witness}

**主張**: K-Eps-Mu 自然性規則のための σ_α / π_α τ-証人の構成。具体的には、2-関手 `M` と分節化 `α` が与えられたとき、自然同値 `τ : ε ∘ M ≃ A ∘ ε` を構成します。

**プレプリント待ちである理由**: 証人は `Code_S` 射と公理 A-3 を通じた `Perform_{ε_math}` 自然性の組み合わせです。プレプリントに完全な構成が含まれており、機械化待ちです。

**呼び出し箇所**: `verum_kernel::eps_mu::check_eps_mu_coherence_v3_final` は、非恒等な正規自然性四角形に対して（V3-incremental ゲートが受理した後に）`EpsMuTauWitness` を記録します。

**V3-incremental のカバー範囲**: 深さ保存、自由変数保存、および β-正規化不変性のゲートは決定可能でありブリッジを呼び出しません — これらは V0/V1 の admit 集合と K-Adj-Unit/Counit 恒等サブケースを完全にカバーします。

### Diakrisis 131.L4 — 拡張 Drake 反映原理 {#diakrisis-131-l4-extended-drake-reflection}

**主張**: 定理 134.T のタイトな `κ_2` 境界を超えた、任意の到達不可能レベル `n ≥ 3` における `κ_n → κ_n` Drake 反映原理。

**プレプリント待ちである理由**: 定理 134.T は κ_2 宇宙が (∞,2)-スタックモデルに対して十分であることを確立しています。補題 131.L4 は Drake 反映閉包を上位の κ-タワーレベルへ拡張しますが、まだ機械化されていない多段階上昇（multi-step ascent）の議論を必要とします。

**呼び出し箇所**: `verum_kernel::universe_ascent::check_universe_ascent_v2` は、`n ≥ 3` の `KappaN(n)` を含む上昇、または `t > s + 1` の多段階ジャンプ `κ_s → κ_t` に対してこれを admit します。

## BridgeAudit API {#bridgeaudit-api}

監査証跡は `verum_kernel::diakrisis_bridge::BridgeAudit` です。そのサーフェスは次のとおりです。

`BridgeAudit` は以下の操作を持つ不透明な監査コレクタです。

| 操作            | 効果 |
|-----------------|--------|
| `new()`         | 空の監査を構築します。 |
| `record(bridge, context)` | `bridge` が `context` で admit されたことを記録します。`(bridge, context)` の組に対してべき等です。 |
| `admits()`      | 記録された admit を挿入順で返します。 |
| `is_decidable()`| すべての admit が決定可能ブリッジコーパス内に収まる場合にのみ `true` を返します。 |
| `bridges()`     | コーパスが認識している静的ブリッジ識別子を列挙します。 |

**べき等性不変条件**: `record(bridge, ctx)` は `(bridge, context)` の組に対してべき等です。同じ呼び出し箇所から同じブリッジが呼び出されても 1 回だけ記録されます。

**決定可能性不変条件**: `audit.is_decidable() == audit.admits().is_empty()`。V0/V1 の決定可能フラグメント内で完了する実行は、監査を空のままにします。

## 厳密単調強化不変条件 {#strict-stronger-invariant}

すべての V2/V3 昇格は、その V0/V1 の前身より**厳密に強力（strictly stronger）**です。

> V0/V1 で受理されるすべての組 `p` について、`p` は V2/V3 でも空の監査（`audit.is_decidable() == true`）で受理されます。

V2/V3 では受理されるが V0/V1 では拒否される組は、**空でない監査証跡**を生成します。ブリッジが構造的アルゴリズムへと昇格するにつれて、信頼境界は単調に縮小します。

## 監査者のワークフロー {#auditor-workflow}

外部の監査者は `verum audit --bridge-admits`（`schema_v=1` JSON 出力付き）を使用して、コーパス内でブリッジ admit に依存するすべての定理を列挙します。クリーンな実行では次のように報告されます。

```
scanned files: N
theorems with bridge-admits: 0
  (decidable corpus — every theorem proves within V0/V1 fragment)
```

空でないフットプリントの場合は次のようになります。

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

## クロスフォーマットへの影響 {#cross-format-implications}

5 フォーマット証明エクスポートパイプライン（`verum_codegen::proof_export`）は、エクスポート可能なすべての定理に対して **Lean 4 / Coq / Agda / Dedukti / Metamath** の項を出力します。ブリッジ admit はエクスポートされた項の中で次のように現れます。

| フォーマット | ブリッジ admit のローワリング先 |
|--------|-------------------------|
| Lean 4 | `axiom diakrisis_16_10 : ...`（`@axiom` 属性付き） |
| Coq | `Axiom diakrisis_16_10 : ...`（モジュールレベルの `Admitted.`） |
| Agda | `postulate diakrisis-16-10 : ...` |
| Dedukti | `diakrisis_16_10 : ...`（本体なし — Dedukti のシンボル） |
| Metamath | 対応するラベルでの `$a`（公理ステップ） |

下流の検証器は Verum 監査者と同じ信頼境界サーフェスを目にします — すべての外部検証は同じブリッジ admit を法として証明を再検証します。

## V3 昇格ロードマップ {#v3-promotion-roadmap}

Diakrisis ブリッジが機械化可能になったとき、V3 への昇格は**単一コミット**の変更になります。

1. `admit_<bridge>` の本体を構造的アルゴリズムに置き換えます。
2. `BridgeAudit` の仕組みは変更されません — 以前 admit を記録していたすべての呼び出し箇所が（構造的アルゴリズムが `audit.record` を呼ばずに成功するため）静かに完了するようになります。
3. `verum audit --bridge-admits` ウォーカーは、新たに解決されたブリッジに対して `0` を報告します。
4. `proof_export` 経由で出力される外部検証器ファイルは対応する公理を参照しなくなります — Lean の `axiom` は `theorem` に、Coq の `Admitted` は `Qed` に、Agda の `postulate` は定義になります。

信頼境界は単調に縮小します。

## 監査レポート {#audit-reports}

ブリッジ admit 監査は、`--format json` 付きで呼び出されると、`audit-reports/bridge-admits.json`（`schema_v=1`）に機械解析可能な JSON を生成します。サンプルは以下のとおりです。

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

- [信頼カーネル](trusted-kernel.md) — V0/V1 K-規則リファレンス
- [証明の誠実性](proof-honesty.md) — コーパス全体の定理本体監査
- [証明エクスポート](proof-export.md) — 5 フォーマット横断検証器出力
- [フレームワーク公理](framework-axioms.md) — `@framework(name, "citation")` の帰属表示
