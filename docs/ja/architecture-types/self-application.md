---
sidebar_position: 15
title: "自己適用 — ATS-V による ATS-V 自身のアノテーション"
description: "ATS-V は自分自身を型付けします。アーキテクチャ型システムのすべてのプリミティブは、まさに同じアーキテクチャ型チェッカーによって自身の Shape が検査される Verum cog 内で宣言されています。"
slug: "/ja/docs/architecture-types/self-application"
locale: "ja"
canonicalId: "architecture-types/self-application"
canonicalSha256: "12837c3db477460e"
---

# 自己適用 — ATS-V による ATS-V 自身のアノテーション {#self-application-ats-v-annotated-by-ats-v}

他者を分類するシステムにおける健全性の主張は、*そのシステム自身が自らの分類に耐え抜いて初めて*根拠あるものとなります。自分自身を型付けできない型システム、自身の正しさを検証できない検証フレームワーク、自身のプリミティブにアノテーションを付けられないアーキテクチャ型システムは、それぞれ構成上、自身が統治すると主張する成果物よりも弱いことになります。

ATS-V は**自己適用可能**です。アーキテクチャ型システムのすべてのプリミティブ — `Capability`、`Boundary`、`Composition`、`Lifecycle`、`Foundation`、`Tier`、`Stratum`、`Shape` — は、まさに同じアーキテクチャ型チェッカーによって自身の `Shape` が検査される Verum cog 内で宣言されています。

このページではその自己適用について文書化します。すなわち、どの cog が ATS-V の型を宣言しているか、その Shape が何を主張しているか、そしてなぜ自己適用が単なる美学以上のものであるのか — それは ATS-V のプリミティブが十分であることの*テスト*なのです。

## 1. ATS-V を宣言する cog {#1-the-cog-that-declares-ats-v}

ATS-V のプリミティブは `core.architecture.types` に置かれています。この cog 自身の `@arch_module(...)` アノテーションは次のとおりです：

```verum
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LFnd,
    lifecycle:  Lifecycle.Theorem("v0.1"),
)
module core.architecture.types;

// `Bool`、`Int`、`Maybe`、`List`、および `Text` は組み込みであり、
// それらをマウントするための `core.prelude` は存在せず、マウントも不要です。

// =====================================================================
// 8つのアーキテクチャプリミティブ — ここで宣言され、ATS-V によって検査される
// =====================================================================

public type Capability is
    | Read(ResourceTag)
    | Write(ResourceTag)
    | Exec(ExecTarget)
    | Escalate(PrivilegeRealm)
    | Spawn(TaskLifetime)
    | TimeBound(ExpirationPolicy)
    | Persist(PersistenceMedium)
    | Network(NetProtocol, NetDirection)
    | CustomCapability(Text);

public type Boundary is { ... };

public type Lifecycle is
    | Hypothesis(ConfidenceLevel)
    | Plan(Text)
    | Postulate(Text)
    | Definition
    | Conditional(List<Text>)
    | Theorem(Text)
    | Interpretation(Text)
    | Retracted(Text, Maybe<Text>)
    | Obsolete(Text, Maybe<Text>);

// ... 残りのプリミティブ ...
```

この cog は自身を `[T]` Theorem、基礎 ZFC + 2-inacc、階層 LFnd として宣言しています。コンパイラは、他のアノテーション付き cog に対して行うのとまったく同じように、これらの主張を本体に照らして検証します。

## 2. 規律 — 特権的な抜け道なし {#2-the-discipline-no-privileged-escape}

最も重要な規律は、**特権的な抜け道が存在しない**ことです。アプリケーションコードを検証するアーキテクチャ型チェッカーが、`core.architecture.types` *も検証します*。アーキテクチャ型システムがある Shape を拒否するなら、そこには自身の実装に属する Shape も含まれます。

具体的な帰結は 3 つあります：

1. **cog の `[T]` Lifecycle により、すべての公開関数に `@verify(...)` を付与することが求められます。** そして実際に付与されています — 型定義は `Definition` クラスの宣言であり、その証明履行は自明です。
2. **cog の `Foundation.ZfcTwoInacc` 宣言は、そのインポートに対して検査されます。** この cog は（それ自体が ZFC に基づく）`core.prelude` のみをマウントするため、基礎の規律が遵守されます。
3. **cog の `composes_with` 規律が検査されます。** この cog は `core.architecture.checks` および他の多くの cog によってマウントされており、cog 横断グラフはライフサイクル順序とケイパビリティ規律を尊重しています。

## 3. なぜ自己適用は単なる美学以上なのか {#3-why-self-application-is-more-than-aesthetics}

ATS-V 自身がそれを必要としているのに自身のサーフェスで表現できないプリミティブは、構成上、標準セットに*属さない*プリミティブです。自己適用は、プリミティブが十分であることの*テスト*なのです。

3 つのテスト例を挙げます：

### 3.1 テスト：ATS-V は自身の基礎的性格を表現できるか？ {#3-1-test-can-ats-v-express-its-own-foundational-character}

この cog は `Foundation.ZfcTwoInacc` と `MsfsStratum.LFnd` を宣言しています。これらのプリミティブで十分であり、この cog を型付けするために Foundation や Stratum バリアントへの拡張は必要ありません。✓

### 3.2 テスト：ATS-V は自身のケイパビリティ規律を表現できるか？ {#3-2-test-can-ats-v-express-its-own-capability-discipline}

この cog は空の `exposes` と空の `requires` を持ちます — 型定義のみを提供し、何の操作も*実行*しないからです。このケースには Capability プリミティブの `[]`（空リスト）で十分です。✓

### 3.3 テスト：ATS-V は自身の合成ルールを表現できるか？ {#3-3-test-can-ats-v-express-its-own-composition-rules}

この cog は `core.prelude` をマウントし、多くの下流 cog によってマウントされます。（ケイパビリティ / ライフサイクル保存ルールを伴う）`composes_with` プリミティブで、この cog のインポートグラフを型付けするのに十分です。✓

これらのテストのいずれかが*失敗*したとしたら — すなわち、その cog を自身のプリミティブで型付けできなかったとしたら — それはプリミティブが欠落していることを示します。Verum のプリミティブはまさにこうしたテストによって時間をかけて成長してきたものであり、今日の 8 つが*最小限の十分集合*です。

## 4. Lifecycle.Theorem によって基礎づけられる再帰 {#4-the-recursion-grounded-by-lifecycle-theorem}

潜在的なアンチパターンとして、型システムの正しさがそれ自身の正しさに依存する無限後退が挙げられます。根拠づけのない自己適用は循環的になってしまいます — この cog の `Lifecycle.Theorem` 主張はアーキテクチャ型システムの健全性に依存しており、それこそがこの cog が定義しているものだからです。

この再帰は 2 つの要因によって*基礎づけ*られています：

1. **Lifecycle が `Theorem("v0.1")` であること** — すなわち*特定*のバージョンです。将来のバージョンは `Theorem("v0.2")` などになるかもしれませんが、現在のバージョンの健全性は将来のバージョンに依存しません。
2. **信頼基盤が独立していること。** ATS-V のプリミティブは Verum で定義されていますが、*チェッカー*は `verum_kernel::arch` において Rust で実装されています。Rust 実装は独立して監査可能であり、Verum 側のプリミティブはその整合性がカーネル側テストによって固定された*ミラー*です。

したがって、この再帰は*証明（attestation）*の再帰（cog が自身の Shape を証明すること）ではあっても、*ブートストラップ*の再帰（検査対象のまさにその Verum コードの中でチェッカーが動いているわけではないこと）ではありません。

## 5. CVE 7 層の視点 {#5-the-cve-seven-layer-perspective}

自己適用は CVE-L6 の問いです：*フレームワークは自分自身に適用されたときに C-V-E であるか？* L6 レジスタ禁止規律については [CVE — 表現衛生](./cve/articulation-hygiene.md)を参照してください。

ATS-V の自己適用は L6 に肯定的に答えます：

- **C:** プリミティブは Verum 型として実現されている — ✓。
- **V:** cog はアーキテクチャ型システムによって型検査されている — ✓。
- **E:** 型定義は自明に抽出可能である — ✓。

L6 において 3 つすべてを満たします。このフレームワークは自己適用に耐えます。

## 6. 監査クロニクルの記録 {#6-the-audit-chronicle-s-record}

`verum audit --arch-corpus` は `core.architecture.types` をそのインベントリに含めます。この cog のエントリは次のとおりです：

```json
{
  "cog":         "core.architecture.types",
  "lifecycle":   { "variant": "Theorem", "since": "v0.1", "rank": 6 },
  "foundation":  "ZfcTwoInacc",
  "stratum":     "LFnd",
  "at_tier":     "Aot",
  "exposes":     [],
  "requires":    [],
  "composes_with": [],   // 許容的デフォルト
  "self_attesting": true
}
```

`self_attesting: true` フィールドは情報提供用であり、ATS-V 自身の実装に寄与する cog を示します。監査者はこれらの cog の Shape が監査の残りの部分の基盤となるため、特別な注意を払ってこれらを検査します。

## 7. カーネル側のミラー {#7-the-kernel-side-mirror}

Verum 側の `core.architecture.types` には、信頼カーネルの `arch` モジュール内にカーネル側のミラーがあります。両者はカーネルのテストスイートによって同期が保たれており、一方に追加されたすべてのバリアントは他方にも対応するバリアントを持ちます。

このミラー自体が 1 つのアーキテクチャ成果物です。カーネル側が*信頼基盤*（検査を実行するカーネル）であり、Verum 側が*自己適用サーフェス*（カーネルが検査する型定義）です。両者の間のズレは、カーネルテストスイートにおけるテスト失敗として現れます。

この規律は複数のリビジョンを通じてズレなく運用されてきました。ATS-V が 6 つのプリミティブから 8 つへ成長した際の新しいプリミティブも、テストスイートが同等性を強制する中で、両側に同期して追加されました。

## 8. 最終的な閉包 {#8-the-final-closure}

自己適用はこのフレームワークを閉じます。ATS-V は次のように述べています：*すべての cog は自身の Shape を宣言する；Shape は検査される；欠陥は RFC コード付きの診断として表出する*。このフレームワークは「すべての cog」の中に自分自身を含めており、そしてその検査を通過します。

この閉包こそが、ATS-V を単なる規約ではなく基盤としてふさわしいものにしています。自身の規律から免除されたフレームワークは、構成上、自身の規律よりも弱いからです。ATS-V は免除されません。

## 9. 相互参照 {#9-cross-references}

- [型としてのアーキテクチャ概要](./index.md) — ユーザーコードに適用されるフレームワーク。
- [8つのアーキテクチャプリミティブ](./primitives/overview.md) — 自己適用がテストする標準セット。
- [CVE — 表現衛生](./cve/articulation-hygiene.md) — 自己適用が満たす L6 レジスタ禁止規律。
- [監査プロトコル](./audit-protocol.md) — 自己証明を記録する監査クロニクル。
