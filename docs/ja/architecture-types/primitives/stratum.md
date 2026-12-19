---
sidebar_position: 8
title: "Stratum — 論理的許容性階層"
description: "MsfsStratum プリミティブ：cog の論理的許容性プロファイル（LFnd / LCls / LClsTop / LAbs — 構成的 / 古典的 / 古典的+反映 / 絶対的）。LAbs は AFN-T α により許容されません。"
slug: "/ja/docs/architecture-types/primitives/stratum"
locale: "ja"
canonicalId: "architecture-types/primitives/stratum"
canonicalSha256: "090e61af192a65d7"
---

# Stratum — 論理的許容性階層 {#stratum-logical-admissibility-stratum}

ATS-V における **stratum**（階層）とは、cog の**論理的許容性プロファイル**です。すなわち、その内容がどの推論原理を使用することを許されており、したがってどの Foundation プロファイルの下で許容されるかを定めます。Stratum プリミティブは「*この cog はどれだけの論理的コミットメントを負っているか？*」という問いに答えます。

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

論理的コミットメントが増大する順に 4 つの階層があります：

| 階層 | 読み方 | 許容性 |
|------|--------|--------|
| **LFnd** | 基礎レベル — 基底の内容 | 常に許容される |
| **LCls** | 古典的レベル — 古典的推論 | 古典的基礎の下で許容される |
| **LClsTop** | 古典的トップレベル — トップレベル反映を伴う古典的推論 | 反映タワーの証明履行の下で許容される |
| **LAbs** | 絶対的レベル — 絶対的 / 反映的量化 | AFN-T α（MSFS 定理 5.1）により**許容されない** |

## 1. なぜ階層化を行うのか？ {#1-why-a-stratification}

MSFS 規律は、基礎数学におけるよく知られた問題に対処します。すなわち、証明論的強度を上げていくと、より強力な推論原理を得られる一方で、無矛盾性が損なわれるリスクも増大します。健全な階層化は、強力な内容を*アドレス可能*な状態に保ちつつ（それについて推論したり、階層をまたいで結果を輸送したりできる）、強力な内容がより弱い階層を*汚染*するのを防ぎます。

Verum の `MsfsStratum` はこの階層化をファーストクラスにします。cog の階層は明示的に宣言され、[`AP-007 StratumAdmissibility`](../anti-patterns/classical.md#ap-007) において基盤的な役割を果たします。

## 2. 4つの階層の詳細 {#2-the-four-strata-in-detail}

### 2.1 `LFnd` — 基礎的 {#2-1-lfnd-foundational}

基底レベルです。ここの内容は：

- 構成的推論のみを使用します。
- 古典的原理（LEM、AC）を回避します。
- すべての Foundation プロファイルの下で許容されます。

これはアプリケーションコードのデフォルト階層です。明示的な階層宣言のないほとんどの cog はデフォルトで `LFnd` になります。

### 2.2 `LCls` — 古典的 {#2-2-lcls-classical}

古典的レベルです。ここの内容は：

- 古典的原理（LEM、AC）を使用できます。
- それらの原理を許容する基礎（`ZfcTwoInacc`、`Cic`）の下で許容されます。
- 純粋に構成的な基礎（`Hott`、`Cubical`）の下では*許容されません*。

`LCls` にある cog が `Hott` 基礎の cog とやり取りするには、明示的な推論ブリッジが必要です。

### 2.3 `LClsTop` — トップレベル反映を伴う古典的 {#2-3-lclstop-classical-with-top-level-reflection}

古典的トップレベルは、トップレベル反映 — すなわちトップレベルでメタ理論自身の真理述語について推論する能力 — を追加します。ここの内容は：

- 古典的原理に加えて反映を使用します。
- 必要な k に対してメタ理論が REF^k を満たす基礎の下で許容されます（[反映タワー](../../verification/reflection-tower.md)を参照）。

`LClsTop` は、絶対的量化の異常を引き起こすリスクなしに許容される最も強い階層です。

### 2.4 `LAbs` — 絶対的 {#2-4-labs-absolute}

絶対的レベルです。ここの内容は：

- 絶対的 / 反映的量化を使用します。
- AFN-T α（MSFS 定理 5.1）により**許容されません**。
- cog を `LAbs` として宣言すると階層許容性検査が発動します。この検査には明示的な強制拡大（forcing-extension）証明が必要です。

実際には、本番コードが `LAbs` に置かれることはありません。このバリアントは、意図しないエスカレーションを*防ぐ*ために型システム内に存在します。`LAbs` の内容を参照する必要がある cog は、暗黙の継承ではなく、明示的な許容性証明書を通じてそれを行わなければなりません。

## 3. 階層許容性検査 {#3-the-stratum-admissibility-check}

`AP-007 StratumAdmissibility` は、非 `LAbs` の cog が許容性証明書なしに `LAbs` 階層の内容を参照した場合に発火します：

```verum
@arch_module(stratum: MsfsStratum.LFnd)
module my_app.production;

mount core.meta.absolute_reflective;     // <-- 例示用の名前；
                                         //     LAbs 階層の内容

// AP-007 が発火：LFnd の cog が LAbs の内容を参照している。
```

診断は次のいずれかを提案します：

1. 強制拡大の議論を文書化した明示的な `@admissibility_certificate(...)` 属性とともに、その内容を `LAbs` cog へ移動する。
2. その内容を削除する（通常、本番コードは絶対的反映を必要としません）。
3. 明示的な反映の証明履行を伴う `LClsTop` の内容に置き換える。

## 4. `@admissibility_certificate(...)` 属性 {#4-the-admissibilitycertificate-attribute}

高度な証明コーパスなどで `LAbs` の内容が真に必要とされる場合、許容性証明書によってその許容を明示的にします：

```verum
@arch_module(stratum: MsfsStratum.LAbs)
@admissibility_certificate(
    method:    "forcing extension",
    citation:  "Shoenfield 1971 — absoluteness of forcing",
    condition: "ground model is L (the constructible hierarchy)",
)
module my_app.advanced.absolute_proof;
```

この証明書は：

- この特定の cog に対して AFN-T α の許容不可制限を解除します。
- 引用をフレームワーク公理インベントリに追加します。
- プロジェクトの監査クロニクルにおいて基盤的な役割を担います — プロジェクトの健全性は引用された絶対性定理に依拠することになります。

## 5. MSFS 座標監査 {#5-the-msfs-coordinate-audit}

`verum audit --bundle` はアノテーションされたすべての cog を走査し、*座標* — すなわち (Foundation, Stratum) の組 — を検証します。座標は cog が主張する Lifecycle の下で許容されなければなりません：

| Foundation | Stratum | 許容される Lifecycle |
|------------|---------|---------------------|
| ZfcTwoInacc | LFnd | すべて |
| ZfcTwoInacc | LCls | Definition / Conditional / Theorem（LEM/AC の引用付き） |
| ZfcTwoInacc | LClsTop | Postulate / Conditional |
| ZfcTwoInacc | LAbs | Postulate（許容性証明書付き） |
| Hott | LFnd | すべて |
| Hott | LCls | Conditional（古典的アドオンとして LEM を許容） |
| Hott | LClsTop | Postulate |
| Hott | LAbs | Postulate（許容性証明書付き） |

この表にない座標は、cog が `LAbs` への所属を主張する場合は [`AP-011 AbsoluteBoundaryAttempt`](../anti-patterns/articulation.md#ap-011) を、本体が宣言されたものとは異なる基礎の構成要素を使用する場合は [`AP-026 FoundationContentMismatch`](../anti-patterns/articulation.md#ap-026) を発火させます。

## 6. Stratum とレジスタ混在パターン {#6-stratum-and-the-register-mixing-pattern}

繊細な相互作用があります。`AP-006 RegisterMixing` アンチパターンは、単一の証明本体が明示的なレジスタブリッジタクティクなしに 2 つの MSFS *レジスタ*（α-直接、ε-間接、古典的、構成的）を混在させていないかを検査します。レジスタは階層よりも*細かい粒度*であり、単一の階層が複数のレジスタをサポートします。

両者の関係は次のとおりです：

| Stratum | 許容されるレジスタ |
|---------|-------------------|
| LFnd | α-構成的、ε-構成的 |
| LCls | α-古典的、ε-古典的、および LFnd のレジスタ |
| LClsTop | すべてのレジスタ |
| LAbs | すべてのレジスタ、および絶対的レジスタ |

複数のレジスタを許容する階層に属する cog はそれらの使用を許されますが、単一の証明本体内で混在させる場合には依然としてレジスタブリッジタクティクが必要です。

## 7. デフォルトの Stratum の振る舞い {#7-default-stratum-behaviour}

明示的な階層宣言のない cog はデフォルトで `LFnd` になります。これは*最も制限の厳しい*デフォルトであり、cog は次のいずれかを先に行わなければ古典的な内容を参照できません：

1. `@arch_module(stratum: ...)` を通じてより高い階層を宣言する。
2. ブリッジを介して古典的な内容をインポートする。

このデフォルトにより、`LFnd` cog は構成上安全になります。

## 8. 実例 — マルチ階層プロジェクト {#8-worked-example-multi-stratum-project}

```verum
// LFnd 階層：本番コード、完全に構成的
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LFnd,
    lifecycle:  Lifecycle.Theorem("v1.0"),
)
module my_app.production.payment;

// LCls 階層：よく知られた古典的定理で用いられる古典的内容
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

監査はコーパスを走査し、各 cog の階層を報告します：

```
$ verum audit --arch-corpus

ATS-V whole-corpus cross-cog architectural analysis
─────────────────────────────────────────────────────
  N annotated cogs walked; M cross-cog violations.

  Cog                     Foundation      Stratum   Modality
  ──────────────────────  ──────────────  ────────  ────────
  …
```

Stratum 列を持つ 1 cog あたり 1 行の表が出力されます。`--filter` や分布サマリはありませんので、集計したい場合は列をカウントしてください。

ほとんどの cog が `LFnd` にある状態が健全です。階層ラダーを登ることは許容されますが、意図的に行うべきです。

## 9. 相互参照 {#9-cross-references}

- [Foundation プリミティブ](./foundation.md) — Stratum と相互作用するメタ理論プロファイル。
- [Lifecycle プリミティブ](./lifecycle.md) — 階層の強度によって制約される CVE 7 シンボル分類。
- [アンチパターン AP-006 RegisterMixing](../anti-patterns/classical.md#ap-006)。
- [アンチパターン AP-007 StratumAdmissibility](../anti-patterns/classical.md#ap-007)。
- [アンチパターン AP-011 AbsoluteBoundaryAttempt](../anti-patterns/articulation.md#ap-011) — 標準の階層許容性検査。
- [アンチパターン AP-026 FoundationContentMismatch](../anti-patterns/articulation.md#ap-026) — 本体対宣言基礎の整合性。
- [検証 → MSFS 座標](../../verification/msfs-coord.md) — 運用上の MSFS 座標メカニズム。
- [検証 → 反映タワー](../../verification/reflection-tower.md) — 証明履行ラダー。
