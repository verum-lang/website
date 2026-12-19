---
sidebar_position: 9
title: "Shape — 集約キャリア"
description: "Shape レコード：cog が宣言するすべてのアーキテクチャプリミティブの集約。@arch_module を通じた Shape の読み書き。"
slug: "/ja/docs/architecture-types/primitives/shape"
locale: "ja"
canonicalId: "architecture-types/primitives/shape"
canonicalSha256: "cff9692f130384a9"
---

# Shape — 集約キャリア {#shape-aggregate-carrier}

ATS-V における **Shape** は集約キャリアです。すなわち、cog が宣言する*すべて*のアーキテクチャプリミティブを保持し、単一の型付き値としてパッケージ化したレコードです。Shape はアーキテクチャ型チェッカーが読み取る対象であり、監査ゲートが消費する対象であり、プロジェクトの合成代数が推論を行う対象です。

ATS-V の詳細解説を 1 つだけ読んで他の知識をまとめるとすれば、これがその 1 本です。すべてのプリミティブを 1 つに結びつけます。

## 1. Shape レコード {#1-the-shape-record}

標準ライブラリ側のキャリアは `core.architecture.types.ModuleShape` です。コンパイラは `verum_kernel::arch::Shape` を使用します。どちらも、格納されるリストとは別にケイパビリティフィールドの存在有無（presence）を保持します。フィールドには次のものが含まれます：

| フィールド | 型 | 保持する内容 |
|------------|-----|--------------|
| `exposes` | `List<Capability>` | 他のコンポーネントに提供されるケイパビリティ |
| `requires` | `List<Capability>` | 本体の使用推論に対して制約される必須ケイパビリティ |
| `capability_fields` | `CapabilityFieldPresence` | 空リストを含め、`requires` および `exposes` が記述されたかどうか |
| `preserves` | `List<BoundaryInvariant>` | cog が遵守する Boundary の不変条件 |
| `consumes` | `List<Text>` | 更新可能 / 一回限りの実行時リソース |
| `at_tier` | `Tier` | 実行配置 |
| `foundation` | `Foundation` | メタ理論プロファイル |
| `stratum` | `MsfsStratum` | MSFS モジュライ階層 |
| `cve_closure` | `CveClosure` | C / V / E トリプルのサマリ |
| `lifecycle` | `Lifecycle` | CVE 7 シンボルステータス |
| `composes_with` | `List<Text>` | 合成許可リスト |
| `strict` | `Bool` | 厳格モードのアンチパターンを適用するかどうか |

8 番目の ATS-V プリミティブである *Boundary* は、単一の Shape フィールドではありません。これは `preserves` + cog の公開関数シグネチャ + プロジェクト全体のワイヤエンコーディング + デプロイターゲットからデフォルト設定される `physical_layer` から*合成*されます。

## 2. CveClosure トリプル {#2-the-cveclosure-triple}

`Shape.cve_closure` は、cog の CVE 軸の姿勢をレコードとして要約します：

```verum
public type CveClosure is {
    constructive:        Maybe<Text>,
    verifiable_strategy: Maybe<VerifyStrategy>,
    executable:          Maybe<Text>,
};
```

3 つのフィールドはそれぞれ `Maybe` 型です：

- **`constructive`** — cog がコンストラクタを提供する場合は自由形式の説明を含む `Some(description)`、記述的（descriptive）であるだけの場合は `None`。
- **`verifiable_strategy`** — cog の内容が[検証ラダー](../../verification/gradual-verification.md)の検証戦略を許容する場合は `Some(strategy)`、それ以外の場合は `None`。
- **`executable`** — cog の内容がコード抽出可能である場合は `Some(extraction_command)`、紙面・仕様のみである場合は `None`。

CveClosure は（すでに C/V/E 状態を符号化している）Lifecycle に対して*冗長*ですが、監査レポート向けに、よりきめ細かい情報を提供します。両者は整合していなければならず、不一致は [`AP-015 DeclarationBodyDrift`](../anti-patterns/articulation.md#ap-015) を発火させます。

## 3. strict フラグ {#3-the-strict-flag}

`Shape.strict: Bool` はアーキテクチャ型チェッカーの厳格さを制御します。デフォルトは `false` です。

`strict: true` モードでは：

- Lifecycle が必須になります。`lifecycle: ...` のない cog は拒否されます。
- `Lifecycle.Interpretation` は禁止されます（[`AP-017`](../anti-patterns/articulation.md#ap-017)）。
- すべての警告がエラーに昇格します。
- ケイパビリティ推論のヒントが必須宣言に格上げされます。

本番用 cog には `strict: true` が推奨設定です。成熟したコードベースではアノテーションされたすべての cog で厳格モードを有効にします。この規律は段階的であり、cog が成熟するにつれて 1 つずつ厳格モードを有効にしていくことができます。

## 4. `@arch_module(...)` 属性 — 完全な構文表面 {#4-the-archmodule-attribute-full-surface}

```verum
@arch_module(
    foundation:    Foundation.ZfcTwoInacc,
    stratum:       MsfsStratum.LFnd,
    lifecycle:     Lifecycle.Theorem("v3.2"),
    at_tier:       Tier.Aot,
    exposes:       [
        Capability.Read(ResourceTag.Database("ledger")),
        Capability.Write(ResourceTag.Database("settlement")),
        Capability.Network(NetProtocol.Grpc, NetDirection.Outbound),
    ],
    requires:      [
        Capability.Read(ResourceTag.Logger),
        Capability.Read(ResourceTag.Clock),
    ],
    preserves:     [
        BoundaryInvariant.AllOrNothing,
        BoundaryInvariant.AuthenticatedFirst,
        BoundaryInvariant.BackpressureHonoured,
    ],
    consumes:      ["randomness/16 bytes per call"],
    composes_with: ["payment.fraud", "payment.audit"],
    cve_closure:   CveClosure {
        constructive:        Some("explicit_settlement_constructor"),
        verifiable_strategy: Some(VerifyStrategy.Certified),
        executable:          Some("verum extract --target=rust"),
    },
    strict:        true,
)
module payment.settlement;
```

すべてのフィールドは省略可能です。デフォルト値は妥当に設定されています：

| フィールド | デフォルト |
|------------|------------|
| `foundation` | `Foundation.ZfcTwoInacc` |
| `stratum` | `MsfsStratum.LFnd` |
| `lifecycle` | `Lifecycle.Plan("unspecified")`（非厳格モード時） |
| `at_tier` | `Tier.Aot` |
| `exposes` | 省略された制約；格納リストは空 |
| `requires` | 省略された制約；格納リストは空 |
| `preserves` | `[]` |
| `consumes` | `[]` |
| `composes_with` | （許容的デフォルト — インポート許可） |
| `cve_closure` | すべて `None` |
| `strict` | `false` |

パーサは各ケイパビリティフィールドが記述されたかどうかを保持します。明示的な `requires: []` は必須ケイパビリティを空集合に制約しますが、フィールドを省略した場合はそのような主張を行いません。`exposes` にも独自の存在フラグがあります。Verum の `ModuleShape` キャリアは両方のフラグを `capability_fields` に保持しており、推論されたリストが記述者の意図として扱われることはありません。

すべてデフォルトの Shape を持つ cog は、その存在以上のアーキテクチャ情報を持ちません。コンパイラはそれを拒否しませんが、監査クロニクルでは `unannotated` として記録され、`verum audit --arch-coverage` はカバレッジギャップとして報告します。

## 5. Shape の検査方法 {#5-how-the-shape-is-checked}

アーキテクチャ型チェッカーは 5 つのフェーズで cog 本体に照らして Shape を検証します：

1. **フィールド検証。** 各フィールドの型が独立して検査されます。不正な値（引用のない `Foundation.UnknownProfile(...)` など）は拒否されます。
2. **本体対 Shape。** 推論された本体のケイパビリティが、明示的に宣言された `requires` 制約と比較されます。その制約外のケイパビリティは `AP-001` を発火させます。省略された要件は制約されないまま残ります。`exposes` は提供されるサーフェスを記述するものであり、本体の権限を広げることはできません。未解決の呼び出しは可視のまま残り、部分的な結果だけで未使用の宣言済みケイパビリティが不要であると結論づけることはできません。
3. **cog 横断グラフ。** `composes_with` のエッジがプロジェクト全体で走査されます。循環は `AP-003` を発火させます。ライフサイクルの順序違反は `AP-009` / `AP-026` を発火させます。基礎の非互換性は `AP-005` を発火させます。
4. **CVE 閉包の整合性。** Lifecycle と CveClosure が相互に整合性検査されます。不一致は `AP-015` を発火させます。
5. **厳格性検査。** `strict: true` の場合、第 3 節のルールが適用されます。

各フェーズは安定した RFC コード付きの独自の診断を出力します。

## 6. プロジェクトの Shape を読み取る {#6-reading-a-project-s-shapes}

`verum audit --arch-corpus` はアノテーションされたすべての cog を走査し、構造化されたインベントリを出力します：

```text
$ verum audit --arch-corpus

corpus: 267 annotated cogs

  by lifecycle:
    Theorem        : 89
    Definition     : 121
    Conditional    : 31
    Postulate      : 17
    Plan           : 4
    Hypothesis     : 4
    Interpretation : 0
    Retracted      : 1
    Obsolete       : 0

  by tier:
    Aot    : 213
    Interp : 38
    Gpu    : 12
    Check  : 4

  by foundation:
    ZfcTwoInacc       : 256
    Hott              : 8
    Cubical           : 1
    CustomFoundation  : 2

  by stratum:
    LFnd     : 256
    LCls     : 8
    LClsTop  : 1

  strict mode: 121 cogs (45%)
  composes_with cycles: 0

  audit duration: 1.4s
```

このインベントリはアーカイブ保存に適しています。あるリビジョンの `arch-corpus.json` は監査クロニクルの一部を構成します。

## 7. プログラムからのアクセス {#7-programmatic-access}

`verum_kernel::arch::Shape` 型は、監査パイプラインで使用される次のアクセサを公開しています：

- `Shape::lifecycle.cve_glyph()` — `&str` としての標準 CVE グリフ。
- `Shape::lifecycle.tag()` — 単一トークンの Lifecycle タグ。
- `Shape::lifecycle.rank()` — 整数ランク。
- `Shape::lifecycle.is_mature_corpus_forbidden()` — その Lifecycle が成熟したコーパスで禁止されている場合（`Interpretation`）に限り true。

IDE やコードレビューボットなど、監査レポートを消費するツールは、値を独自に再導出するのではなく、これらのアクセサを使用する必要があります。

## 8. Shape の消去 {#8-shape-erasure}

`Shape` は*コンパイル時専用*です。ATS-V フェーズが完了すると、コンパイラは Shape を消去し、実行時メタデータを一切出力しません。アーキテクチャ情報は本番バイナリには*存在しません*。

例外が 2 つあります：

1. **`@embed_shape(...)`** — 実行時のイントロスペクション（自己記述型サービスなど、まれな用途）のために、シリアライズされた形式の Shape を定数としてバイナリに埋め込むオプトイン属性。
2. **ケイパビリティの受け渡し** — ネットワーク境界を越えて流れるケイパビリティは、ワイヤフォーマットの一部としてシリアライズされます。受信側の実行時チェックがケイパビリティの不変条件を強制します。これは Shape そのものではなく、Capability 値です。

デフォルトは完全消去です。本番バイナリは ATS-V アノテーションがない場合と比べて、サイズが増えず、遅くならず、メモリ消費も増えません。

## 9. 相互参照 {#9-cross-references}

- [Capability](./capability.md) · [Boundary](./boundary.md) · [Composition](./composition.md) · [Lifecycle](./lifecycle.md) · [Foundation](./foundation.md) · [Tier](./tier.md) · [Stratum](./stratum.md) — Shape が集約する 7 つの型付きプリミティブ。
- [CVE 概要](../cve/overview.md) — CveClosure トリプルの基盤となるフレーム。
- [アンチパターン概要](../anti-patterns/overview.md) — Shape を消費する 32 のパターン。
- [監査プロトコル](../audit-protocol.md) — ゲートランナー。
- [3つの直交軸](../orthogonality.md) — ケイパビリティ対計算特性対コンテキスト。
