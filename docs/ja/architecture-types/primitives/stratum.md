---
sidebar_position: 8
title: "Stratum — 論理的許容性階層"
description: "MsfsStratum プリミティブ：cog の論理的許容性プロファイル（LFnd / LCls / LClsTop / LAbs — 構成的 / 古典的 / 古典的+反映 / 絶対的）。LAbs は AFN-T α により無条件に許容されません（AP-011）。"
slug: "/ja/docs/architecture-types/primitives/stratum"
locale: "ja"
canonicalId: "architecture-types/primitives/stratum"
canonicalSha256: "32ffea82b3b72ca3"
---

# Stratum — 論理的許容性階層 {#stratum-logical-admissibility-stratum}

ATS-V における **stratum（階層）** とは、cog の**論理的許容性プロファイル**です。すなわち、その内容がどの推論原理を使用することを許されており、階層束を跨いでどのように合成されるかを定めます。Stratum プリミティブは*「この cog はどれだけの論理的コミットメントを負っているか？」*という問いに答えます。

:::info{title="名前の借用 — 𝔐 の MSFS 階層化そのものではない"}
バリアント名 `LFnd` / `LCls` / `LClsTop` / `LAbs` は MSFS（[Sereda 2026, DOI 10.5281/zenodo.19755781](https://doi.org/10.5281/zenodo.19755781)）から借用していますが、ATS-V の stratum が測定するのは**異なるもの**です。本来の MSFS において階層はモジュライ空間 `𝔐` の対象を**役割によって**分類します — `L_Fnd` = 豊かな基礎（R1）–（R5）、`L_Cls` = *分類器*（M1）–（M5）（∞-コスモスや一価基礎などのメタフレームワークであり、「古典的体系」ではない）、`L_Cls^⊤` = 極大分類器 — 一方、ATS-V の stratum は cog の*推論上のコミットメント*を段階付けします：構成的 → 古典的 → 古典的 + 反映 → 絶対的。2 つのラダーが接するのは最上部のみです。ここで `LAbs` が許容されないのは、あちらで AFN-T が `L_Abs = ∅` を証明する*ため*です。定理の論文に忠実な MSFS 座標については、[MSFS 座標](../../verification/msfs-coord.md)を参照してください。
:::

```verum
public type MsfsStratum is
    | LFnd
    | LCls
    | LClsTop
    | LAbs;
```

論理的コミットメントが増大する順に 4 つの階層があります。

| 階層 | タグ（`stratum_tag`） | 解釈 | 許容性（`stratum_is_admissible`） |
|---------|---------------------|---------|-----------------------------------------|
| **`LFnd`** | `"l_fnd"` | 基礎レベル — 構成的な基底内容 | `true`（デフォルト） |
| **`LCls`** | `"l_cls"` | 古典的レベル — 古典的推論原理 | `true` |
| **`LClsTop`** | `"l_cls_top"` | 古典的トップレベル — トップレベル反映を伴う古典的推論 | `true` |
| **`LAbs`** | `"l_abs"` | 絶対的レベル — 絶対的 / 反映的量化 | `false` — AFN-T α（MSFS 定理 5.1）により**無条件に許容されない** |

## 1. なぜ階層化を行うのか？ {#1-why-a-stratification}

MSFS 規律は、形式基盤における根本的な問題に対処します。すなわち、証明論的強度を上げていくと、より強力な推論原理を得られる一方で、より強いメタ理論的コミットメントも負うことになります。明示的な階層化により、強力な内容を*アドレス可能*な状態に保ちつつ、無制限な主張が到達不可能な絶対境界へ達するのを防ぎます。

Verum の `MsfsStratum` はこの階層化を第一級のものにします。cog の階層は `@arch_module(stratum: ...)` で宣言され、[`AP-011 AbsoluteBoundaryAttempt`](../anti-patterns/articulation.md#ap-011) およびコーパス不変条件 [`NoLAbsClaim`](./corpus.md#2-3-nolabsclaim) によって強制されます。

## 2. 4 つの階層の詳細 {#2-the-four-strata-in-detail}

### 2.1 `LFnd` — 基礎的 {#2-1-lfnd-foundational}

基底レベルです。ここの内容は以下に従います。

- 古典的公理（LEM、AC）を用いずに構成的推論を使用する。
- すべての `Foundation` プロファイルの下で許容される。

これは `shape_default_for_unannotated()` におけるデフォルト階層です。ほとんどのアプリケーションおよび標準ライブラリ cog は `LFnd` に留まります。

### 2.2 `LCls` — 古典的 {#2-2-lcls-classical}

古典的レベルです。ここの内容は以下に従います。

- 古典的原理（LEM や AC など）を使用できる。
- 古典的基盤（`ZfcTwoInacc`、`Cic`）と自然に組み合わされる。
- 純粋に構成的な基盤（`Hott`、`Cubical`）の下では、古典的仮定を明示的な条件またはブリッジとして分離すべきである。

### 2.3 `LClsTop` — トップレベル反映を伴う古典的 {#2-3-lclstop-classical-with-top-level-reflection}

古典的トップレベルは、トップレベル反映 — すなわち許容可能なラダーの最上部において反映原理について推論すること — を追加します。

- 古典的原理と反映タワーの証明履行を組み合わせる（[反映タワー](../../verification/reflection-tower.md)を参照）。
- ATS-V において最も高い許容可能階層である（`stratum_is_admissible(LClsTop) == true`）。

### 2.4 `LAbs` — 絶対的 {#2-4-labs-absolute}

絶対的レベルは無制限な絶対的量化を表し、AFN-T α（MSFS 定理 5.1）によって一様に空（`L_Abs = ∅`）であることが証明されています。

- `stratum_is_admissible(MsfsStratum.LAbs)` は無条件に `false` を返します（`core.architecture.types` の `stratum_l_abs_unique_inadmissible()` および `verum_kernel::arch` の `msfs_stratum_l_abs_is_inadmissible` で固定）。
- `stratum: MsfsStratum.LAbs` の宣言は、`Error` 重大度で [`AP-011 AbsoluteBoundaryAttempt`](../anti-patterns/articulation.md#ap-011) およびコーパス不変条件 [`CorpusInvariant.NoLAbsClaim`](./corpus.md#2-3-nolabsclaim) を無条件に失敗させます。

このバリアントが `MsfsStratum` に存在するのは、まさに絶対境界を主張しようとする試みを表現可能かつパース可能にし、黙って無視するのではなく検査器によって決定論的に拒否するためです。

## 3. 階層許容性検査 {#3-the-stratum-admissibility-check}

[`AP-011 AbsoluteBoundaryAttempt`](../anti-patterns/articulation.md#ap-011)（`verum_kernel::arch_anti_pattern::check_stratum_admissible`）は、cog が `stratum: MsfsStratum.LAbs` を宣言したときに常に `Error` 重大度で発火します。

```verum
// ERROR: triggers ATS-V-AP-011 AbsoluteBoundaryAttempt (stratum = l_abs)
@arch_module(stratum: MsfsStratum.LAbs)
module my_app.invalid_absolute;
```

診断サマリ：

```text
error: [ATS-V ATS-V-AP-011] AbsoluteBoundaryAttempt (in `my_app.invalid_absolute`): Inadmissible MSFS stratum: l_abs
note: MSFS Theorem 5.1 (AFN-T α) proves L_Abs is empty. No cog can legitimately declare stratum = LAbs.
note: Suggested fix: Choose stratum from {LFnd, LCls, LClsTop}.
```

対処は常に、cog の実際の推論規律に一致する許容可能階層を `{MsfsStratum.LFnd, MsfsStratum.LCls, MsfsStratum.LClsTop}` から選択することです。

## 4. なぜ `LAbs` にはオーバーライドがないのか — ヘルパーと合成 {#4-why-labs-has-no-override-helpers-and-composition}

ティア横断呼び出し（`@bridge_tier`）や基盤横断の継ぎ目（`@framework(bridge_corpus, ...)`）とは異なり、`MsfsStratum.LAbs` にはオーバーライド属性も証明書のエスケープハッチも**一切存在しません**。AFN-T α はその階層が空であることを証明しているため、単一 cog 検査（`AP-011`）とコーパス全体検査（`CorpusInvariant.NoLAbsClaim`）の両方が無条件に拒否します。

`verum_kernel::arch_composition` における対ごとの合成 `compose(A, B)` においては：

- `A.stratum` または `B.stratum` のいずれかが `LAbs` である場合、合成は `AP-011 AbsoluteBoundaryAttempt` で拒否されます。
- それ以外の場合、合成後の形状は許容可能連鎖 `LFnd < LCls < LClsTop` 上の**下限（meet / `min`）**を取ります。たとえば、`LFnd` cog と `LCls` cog を合成すると `LFnd` が得られます。

`core.architecture.types` の純粋データヘルパー（`verum_kernel::arch::MsfsStratum` にミラーリング）：

- `stratum_tag(s: MsfsStratum) -> Text` — `"l_fnd"`、`"l_cls"`、`"l_cls_top"`、`"l_abs"`。
- `stratum_is_admissible(s: MsfsStratum) -> Bool` — `LAbs` では `false`、`LFnd`、`LCls`、`LClsTop` では `true`。
- `stratum_l_abs_unique_inadmissible() -> Bool` — `LAbs` が唯一の許容不可バリアントであることを表明する健全性ピン。

## 5. MSFS 座標監査と基盤整合性監査 {#5-the-msfs-coordinate-and-foundation-alignment-audits}

ATS-V の cog 単位 `(Foundation, MsfsStratum)` 宣言は、Verum の定理レベル MSFS 座標機構と連携して機能します。

- **`verum audit --arch-corpus`** は注釈付きのすべての cog を走査し、各 cog の `foundation` および `stratum` タグを報告した上で、コーパスに接続済みのアンチパターン検査を実行します — これには [`AP-011 AbsoluteBoundaryAttempt`](../anti-patterns/articulation.md#ap-011)（許容不可な `LAbs`）および [`AP-005 FoundationDrift`](../anti-patterns/classical.md#ap-005) / [`AP-019 FoundationDowngrade`](../anti-patterns/articulation.md#ap-019)（cog 横断の基盤不一致）が含まれます。本体対宣言基盤の検査 [`AP-026 FoundationContentMismatch`](../anti-patterns/articulation.md#ap-026) はコンパイラの `phase_ats_v` で実行されます（`verum audit --arch-corpus` は `foreign_foundation_constructs` を空のままにする点に留意してください）。
- **`verum audit --coord`**、**`--coord-consistency`**、および **`--no-coord`** は、証明項全体にわたる定理レベルの MSFS 座標 `(Framework, ν, τ)` を計算・検証します（[MSFS 座標](../../verification/msfs-coord.md)を参照）。

推奨される `(Foundation, Stratum)` 組み合わせ規律：

| Foundation | Stratum | 典型的な Lifecycle |
|------------|---------|-------------------|
| `ZfcTwoInacc` | `LFnd` | 任意の許容可能ステータス（`Definition`、`Conditional`、`Postulate`、CVE 閉包付き `Theorem`） |
| `ZfcTwoInacc` | `LCls` | 明示的な古典的仮定を伴う `Definition` / `Conditional` / `Theorem` |
| `ZfcTwoInacc` | `LClsTop` | 反映タワーの証明履行の下にある `Postulate` / `Conditional` |
| `Hott` / `Cubical` | `LFnd` | 構成的な一価／キュービカル内容 |
| 任意 | `LAbs` | **禁止**（`AP-011` および `CorpusInvariant.NoLAbsClaim`） |

## 6. Stratum とレジスタ混在パターン {#6-stratum-and-the-register-mixing-pattern}

Stratum（`MsfsStratum`）と [`AP-006 RegisterMixing`](../anti-patterns/classical.md#ap-006) は別個かつ相補的な検査です。

- **`MsfsStratum`** は cog の*論理的推論コミットメント*（`LFnd` / `LCls` / `LClsTop` / 禁止された `LAbs`）を段階付けし、`AP-011` および `CorpusInvariant.NoLAbsClaim` によって強制されます。
- **`AP-006 RegisterMixing`** は CVE L6 の反哲学的レジスタ禁止（`verum_kernel::arch_anti_pattern::check_register_mixing`）を強制します。すなわち、cog がどの許容可能階層に属しているかに関わらず、形式定理は禁止された認識レジスタ（`ForbiddenRegisterKind`：`AuthoritativeAppeal`、`Phenomenological`、`Traditional`、`Interpretive`、`OntologicalDeclaration`）を不可欠な（load-bearing）正当化根拠として引用してはなりません。

`LCls` や `LClsTop` であっても、根拠を担う正当化は構造的、カーネル証明履行済み、あるいは `@framework(...)` を通じて形式的に引用されたものであり続けなければなりません。

## 7. デフォルトの Stratum の振る舞い {#7-default-stratum-behaviour}

明示的な `stratum:` フィールドを持たない cog は、`shape_default_for_unannotated()` によってデフォルトで `MsfsStratum.LFnd` になります。これは最も保守的な許容可能レベルであり、cog はデフォルトで構成的な状態に保たれ、必要な場合にのみ明示的に `LCls` または `LClsTop` へオプトインします。

## 8. 実例 — マルチ階層プロジェクト {#8-worked-example-multi-stratum-project}

```verum
// LFnd 階層：本番コード、構成的基底
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LFnd,
    lifecycle:  Lifecycle.Definition,
)
module my_app.production.payment;

// LCls 階層：古典的定理で用いられる古典的内容
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LCls,
    lifecycle:  Lifecycle.Conditional(["LEM admitted at this stratum"]),
)
module my_app.classical.continuum_proof;

// LClsTop 階層：トップレベル反映を伴う古典的内容
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LClsTop,
    lifecycle:  Lifecycle.Postulate("Pohlers 2009 · iterated reflection"),
)
module my_app.advanced.reflection_proofs;
```

コーパス監査は注釈付きのすべての cog を走査し、その基盤、階層、マウント数、および違反数を出力します。

```text
$ verum audit --arch-corpus

ATS-V whole-corpus cross-cog architectural analysis
─────────────────────────────────────────────────────
  N annotated cogs walked; 0 cross-cog violations.

  Cog                                       Foundation      Stratum    Mounts   Violations
  ────────────────────────────────────────  ──────────────  ─────────  ───────  ──────────
  my_app.production.payment                 zfc_two_inacc   l_fnd      0        0
  my_app.classical.continuum_proof          zfc_two_inacc   l_cls      0        0
  my_app.advanced.reflection_proofs         zfc_two_inacc   l_cls_top  0        0
```

1 cog あたり 1 行が出力され、`Stratum` 列に正準タグ（`l_fnd`、`l_cls`、`l_cls_top`）が表示されます。`target/audit-reports/arch-corpus.json` からプログラムで `stratum` フィールドを検査・集計するには `--format json` を指定してください。

大部分の cog を `LFnd` に保つことが健全なベースラインであり、`LCls` や `LClsTop` へ登ることは意図的かつ明示的であるべきです。

## 9. 相互参照 {#9-cross-references}

- [Foundation プリミティブ](./foundation.md) — Stratum と組になるメタ理論プロファイル。
- [Lifecycle プリミティブ](./lifecycle.md) — CVE 7 シンボル分類体系。
- [Composition プリミティブ](./composition.md) — `LFnd < LCls < LClsTop` 上の下限セマンティクス。
- [Corpus プリミティブ](./corpus.md) — `CorpusInvariant.NoLAbsClaim`。
- [アンチパターン AP-006 RegisterMixing](../anti-patterns/classical.md#ap-006) — CVE L6 禁止認識レジスタの引用。
- [アンチパターン AP-011 AbsoluteBoundaryAttempt](../anti-patterns/articulation.md#ap-011) — 正準の階層許容性検査（`stratum ≠ LAbs`）。
- [アンチパターン AP-026 FoundationContentMismatch](../anti-patterns/articulation.md#ap-026) — 本体対宣言基盤の整合性。
- [検証 → MSFS 座標](../../verification/msfs-coord.md) — 定理レベルの `(Framework, ν, τ)` MSFS 座標機構。
- [検証 → 反映タワー](../../verification/reflection-tower.md) — 反映タワー診断。
