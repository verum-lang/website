---
sidebar_position: 1
title: "8つのアーキテクチャプリミティブ"
description: "Capability、Boundary、Composition、Lifecycle、Foundation、Tier、Stratum、Shape — ATS-V を構成する 8 つの Verum ネイティブプリミティブ。"
slug: "/ja/docs/architecture-types/primitives"
locale: "ja"
canonicalId: "architecture-types/primitives/overview"
canonicalSha256: "c24da45f2987ce5d"
---

# アーキテクチャプリミティブ {#the-architectural-primitives}

Verum アーキテクチャ型システム（ATS-V: Architectural Type System for Verum）は、外部の概念を一切導入しません。ケイパビリティ、境界、ライフサイクル、合成規律といったあらゆるアーキテクチャ上の主張は、バリアント、レコード、属性、プロトコルといった*既存の Verum 構文*で表現されます。以下に示すプリミティブがその標準語彙です。

最初の 8 つ（cog 単位のプリミティブ）は、単一の cog のアーキテクチャ上の意図を記述します。9 番目（CVE）は、cog が自身の構成可能性（Constructive）/ 検証可能性（Verifiable）/ 実行可能性（Executable）の証明履行（discharge）をどのように証明するかを扱います。10 番目（Corpus）は、単一の cog だけでは証明できない、cog を横断する性質を扱います。

このページは全体像の案内です。各プリミティブには表からリンクされた個別の詳細解説ドキュメントがあります。ATS-V を初めて読む方は、まずこのページを順番に読み、その後ご自身の作業に現れる順序で各詳細解説を参照してください。

## 1. プリミティブ一覧 {#1-the-primitives-at-a-glance}

### cog 単位のプリミティブ {#per-cog-primitives}

| # | プリミティブ | Verum 構文表面 | 答える問い | 詳細 |
|---|--------------|----------------|------------|------|
| 1 | **Capability** | `type Capability is …`（バリアント） | この cog は何を*実行*してよいか？ | [詳細](./capability.md) |
| 2 | **Boundary** | `type Boundary is { … }`（レコード） | cog の境界を何が、どのように越えるか？ | [詳細](./boundary.md) |
| 3 | **Composition** | `composes_with: List<Text>` | この cog と正当に合成できる他の cog はどれか？ | [詳細](./composition.md) |
| 4 | **Lifecycle** | `type Lifecycle is …`（バリアント） | この成果物はどの CVE 段階にあるか？ | [詳細](./lifecycle.md) |
| 5 | **Foundation** | `type Foundation is …`（バリアント） | 証明コーパスを支えるメタ理論プロファイルはどれか？ | [詳細](./foundation.md) |
| 6 | **Tier** | `type Tier is …`（バリアント） | このコードはどこで実行されるか？ | [詳細](./tier.md) |
| 7 | **Stratum** | `type MsfsStratum is …`（バリアント） | どのモジュラー階層化基礎（MSFS）レベルに属するか？ | [詳細](./stratum.md) |
| 8 | **Shape** | `type Shape is { … }`（レコード） | 集約キャリア — `Shape` *そのもの*がアーキテクチャの指紋です。 | [詳細](./shape.md) |

### 証明履行証明プリミティブ {#discharge-attestation-primitive}

| # | プリミティブ | Verum 構文表面 | 答える問い | 詳細 |
|---|--------------|----------------|------------|------|
| 9 | **CVE** | `type ShapeDeclarations is { … }` + `Purpose` / `CognitiveSubstrate` / `FormalAnchoring` / `ExecutabilitySense` / `SelfReferenceWitness` | cog は自身の構成可能性 / 検証可能性 / 実行可能性の証明履行をどのように証明するか？ | [詳細](./cve.md) |

### cog 横断プリミティブ {#cross-cog-primitive}

| # | プリミティブ | Verum 構文表面 | 答える問い | 詳細 |
|---|--------------|----------------|------------|------|
| 10 | **Corpus** | `type CorpusInvariant is …` + `@arch_corpus(...)` | *cog のグラフ全体*は統合してどのような姿をしているか？ | [詳細](./corpus.md) |

## 2. 集約 — `Shape` {#2-the-aggregate-shape}

すべての cog は `@arch_module(...)` 属性を通じて自身のアーキテクチャ上の意図を宣言します。コンパイラはこの属性を `Shape` 値として読み込みます。`Shape` は、8 つのプリミティブのうち 7 つと厳格性フラグ、および CVE 閉包トリプルをフィールドに持つレコードです：

```verum
public type Shape is {
    exposes:        List<Capability>,
    requires:       List<Capability>,
    preserves:      List<BoundaryInvariant>,
    consumes:       List<Text>,                  // リソースタグのリスト
    at_tier:        Tier,
    foundation:     Foundation,
    stratum:        MsfsStratum,
    cve_closure:    CveClosure,
    lifecycle:      Lifecycle,
    composes_with:  List<Text>,
    strict:         Bool,
};
```

`Shape` は cog のアーキテクチャ型です。同じ `Shape` を持つ 2 つの cog はアーキテクチャ上互換性があります。異なる `Shape` を持つ 2 つの cog を合成するには、明示的な関手ブリッジ（functor-bridge）が必要です（[合成](./composition.md)を参照）。

## 3. `@arch_module` が `Shape` にどう読み込まれるか {#3-how-archmodule-reads-onto-shape}

このアノテーションのフィールド順序は自由であり、すべてのフィールドは省略可能で、妥当な無操作（no-op）デフォルト値を持ちます。最小限のアノテーションは次のとおりです：

```verum
@arch_module(lifecycle: Lifecycle.Theorem("v1.0"))
module my_app.checkout;
```

…これは空の `exposes` / `requires`、`Tier.Aot`、`Foundation.ZfcTwoInacc`（デフォルト）、`MsfsStratum.LFnd`、および `strict: false` を持つ `Shape` に展開されます。完全な記述形式は次のとおりです：

```verum
@arch_module(
    foundation:    Foundation.ZfcTwoInacc,
    stratum:       MsfsStratum.LFnd,
    lifecycle:     Lifecycle.Theorem("v1.0"),
    exposes:       [Capability.Read(ResourceTag.File("./config")),
                    Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)],
    requires:      [Capability.Read(ResourceTag.Logger),
                    Capability.Read(ResourceTag.Random)],
    preserves:     [BoundaryInvariant.AllOrNothing,
                    BoundaryInvariant.AuthenticatedFirst],
    composes_with: ["my_app.crypto", "my_app.config"],
    at_tier:       Tier.Aot,
    cve_closure:   CveClosure {
        constructive:        Some("explicit_constructor"),
        verifiable_strategy: Some(VerifyStrategy.Certified),
        executable:          Some("verum extract --target=rust"),
    },
    strict:        true,
)
module my_app.fetcher;
```

コンパイラはまず各フィールドを個別に検証し、次にその*組み合わせ*を cog の本体に対して検証します。本体が実際には行使していない `Capability.Network(Tcp, Outbound)` を宣言することは許容されます（過剰宣言は保守的であるため）。反対に、本体がネットワーク呼び出しを行っているにもかかわらず、明示的な `requires` リストにそれが欠落している場合は、[`AP-001 CapabilityEscalation`](../anti-patterns/classical.md#ap-001) となります。

## 4. 「新しい文法を増やさない」という規律 {#4-the-discipline-of-no-new-grammar}

すべてのプリミティブは、既存の 3 つの Verum 文法形式のいずれかを使用します：

- **バリアント型**（`type X is A | B(T) | …`）は列挙を表現します：`Capability`、`Lifecycle`、`Foundation`、`Tier`、`MsfsStratum`、`BoundaryInvariant`、`WireEncoding` など。
- **レコード型**（`type X is { … }`）は集約を表現します：`Boundary`、`Shape`、`CveClosure`。
- **属性**（`@arch_module(...)`、`@framework(...)`、`@verify(...)`）は宣言に付与されるアノテーションを表現します。

`architecture` キーワードは存在しません。`capability` キーワードも存在しません。アーキテクチャ cog 用の特別な `module …` 宣言構文もありません。この規律は*厳格*です。新しい文法規則を必要とする拡張は、そのプリミティブが標準セットに属さないことの証左となります。

これには 3 つの利点があります：

1. **ツールの再利用。** LSP、フォーマッタ、パーサ、型チェッカー、マクロ展開器のすべてが、特別な分岐ロジックなしで ATS-V コード上で動作します。
2. **移行の容易さ。** コードベースは一斉移行日（flag day）、パーサのバージョン分岐、言語サーバのアップグレードなしに、1 cog ずつ段階的に ATS-V を導入できます。
3. **自己適用。** ATS-V 自身の `core.architecture.types` cog も `@arch_module(...)` でアノテーションされています。アプリケーションコードを検証する型チェッカーが、ATS-V 自身のプリミティブも検証します。特権的な抜け道はありません。

## 5. 文脈なしでプリミティブを読む {#5-reading-primitives-without-context}

各プリミティブの詳細解説ページは自己完結しています。[Boundary](./boundary.md) を先に読まなくても [Capability](./capability.md) を読むことができます。詳細解説内の相互参照はすべて、このカテゴリ内の他のドキュメントおよび関連する `core/` 標準ライブラリ型を指しており、内部仕様を参照することはありません。

アーキテクチャ型付けの予備知識がない読者が最も効率よく理解するには、次の順序で読むことをお勧めします：

1. **[Lifecycle](./lifecycle.md)** — CVE 7 シンボル分類。Lifecycle は最も単純なプリミティブであり、コードレビューで最も頻繁に参照されます。
2. **[Capability](./capability.md)** — ファーストクラスの「権限」型。ケイパビリティはアーキテクチャ上の権限の単位であり、合成において保存されます。
3. **[Shape](./shape.md)** — 集約。Lifecycle と Capability に慣れれば、`Shape` の残りのフィールドは容易に理解できます。
4. **[Foundation](./foundation.md)** — メタ理論プロファイル。証明コーパスを混在させるチームにとって特に重要です。
5. **[Tier](./tier.md)** + **[Stratum](./stratum.md)** — 実行配置と MSFS の位置づけ。ほとんどの cog はデフォルト（`Aot`、`LFnd`）を使用します。これらは主にティア横断 FFI や証明コーパスの移行時に重要になります。
6. **[Boundary](./boundary.md)** + **[Composition](./composition.md)** — cog 横断通信の規律。ほとんどの cog は妥当なデフォルト値を使用しますが、マルチ cog プロジェクトでは基盤的な役割を果たします。

## 6. 実例で見る規律 {#6-the-discipline-by-example}

小さな実例によって、8 つのプリミティブがどのように噛み合うかを示します。次のアーキテクチャ上の意図を持つ決済処理 cog を考えます：

- *Theorem クラス*の成果物（基盤的であり、完全に証明済み）。
- 台帳（ledger）の状態を読み取り、精算（settlement）レコードを書き込む。
- 不正検知器に対してアウトバウンドで gRPC 通信を行う。
- 同じセキュリティ境界に属する cog とのみ合成する。
- ZFC + 2-inacc 基礎、MSFS 階層 `LFnd` において、AOT Tier 1 で実行される。

```verum
@arch_module(
    lifecycle:     Lifecycle.Theorem("v3.2"),
    foundation:    Foundation.ZfcTwoInacc,
    stratum:       MsfsStratum.LFnd,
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
    composes_with: ["payment.fraud", "payment.audit"],
    strict:        true,
)
module payment.settlement;
```

ATS-V フェーズはこれを 8 つの義務として読み取ります：

1. **Lifecycle** — 本体は完全に証明されており、すべての公開関数に `@verify(certified)` が期待されます。
2. **Foundation** — 証明コーパスは ZFC + 2-inacc を使用します。HoTT や Cubical への外部参照には関手ブリッジが必要です。
3. **Stratum** — `LFnd` に位置づけられます。この cog は階層許容性検査なしに `LAbs` 型のオブジェクトを*参照できません*。
4. **Tier** — 本体は AOT 向けのコードを出力します。ティア混在の呼び出し箇所はフラグが立てられます。
5. **Capability exposes** — 台帳の読み取り、精算の書き込み、アウトバウンド gRPC 通信を行います。本体が*それ以外の何か*を行えば、AP-001 違反となります。
6. **Capability requires** — 実行時コンテキストに Logger と Clock のプロバイダを必要とします。
7. **Boundary invariants** — すべての公開関数は、All-or-Nothing セマンティクスを保持し、最初のバイトの前に認証を行い、バックプレッシャ信号に従わなければなりません。
8. **Composition** — この cog からインポートできるのは `payment.fraud` と `payment.audit` のみです。他の cog からのインポートは、*値型が一致していても*アーキテクチャエラーになります。

これら 8 つの義務は型システム内に存在します。型チェッカーは各違反に対して安定した RFC コード付きの診断を出力します。独立した「アーキテクチャレビュー」手順は存在しません。

## 7. 各プリミティブとシステム他部との接続 {#7-where-each-primitive-plumbs-into-the-rest-of-the-system}

| プリミティブ | 接続先 … |
|--------------|----------|
| **Capability** | 計算特性システム（`PropertySet`）、コンテキストシステム（`using [...]`）、および[直交性](../orthogonality.md)ドキュメント。 |
| **Boundary** | ワイヤエンコーディング（`stdlib/encoding`）、バックプレッシャ（`stdlib/runtime`）、認証（`stdlib/security`）。 |
| **Composition** | モジュールシステム（マウンティング）、cog パッケージレジストリ（`tooling/cog-packages`）。 |
| **Lifecycle** | CVE（[7つのシンボル](../cve/seven-symbols.md)）、監査レポート、証明コーパスの移行。 |
| **Foundation** | フレームワーク公理インベントリ（`verum audit --framework-axioms`）、証明エクスポート。 |
| **Tier** | VBC（Verum バイトコード）+ LLVM AOT パイプライン；`verum run --interp` 対 `--aot`。 |
| **Stratum** | [MSFS 座標](../../verification/msfs-coord.md)規律。 |
| **Shape** | 集約キャリア — すべての監査ゲートから参照されます。 |

各接続の詳細は、対応する詳細解説ドキュメントに記載されています。

## 8. ATS-V アノテーションでは*ない*もの {#8-what-ats-v-annotation-is-not}

よくある誤解を防ぐためのいくつかの明確化です。

- **`@arch_module(...)` は権限システムではありません。** これは*型*であり、cog が自身について主張する静的な記述です。実行時の権限強制は[コンテキストシステム](../../language/context-system.md)の役割です。
- **`Shape` は実行時オブジェクトではありません。** コンパイラはアーキテクチャ型検査の後に `Shape` を消去します。`@embed_shape(...)` で明示的にオプトインしない限り、本番バイナリにはアーキテクチャメタデータは含まれません。
- **過剰宣言されたケイパビリティはエラーではありません。** 保守的であることは常に許容されます。*過少宣言*（本体が X を行っているのに Shape が X を列挙していないこと）がエラーになります。この非対称性は、Tier 0 参照における `unsafe` と所有権の仕組みを反映しています。
- **`composes_with: []` と `composes_with` の省略は同じではありません。** 明示的な空リストは最も厳格な合成宣言、すなわち*他のどの cog もこの cog をインポートできない*ことを意味します。合成宣言の省略は*許容的*なデフォルトであり、ケイパビリティ / 境界検査を条件としてインポートが許可されます。

## 9. 相互参照 {#9-cross-references}

- [Capability — ファーストクラスの可能性](./capability.md)
- [Boundary — 型付けされた cog 横断通信](./boundary.md)
- [Composition — cog 合成代数](./composition.md)
- [Lifecycle — CVE 7 シンボル分類](./lifecycle.md)
- [Foundation — メタ理論プロファイル](./foundation.md)
- [Tier — 実行配置](./tier.md)
- [Stratum — MSFS モジュライ階層](./stratum.md)
- [Shape — 集約キャリア](./shape.md)
- [3つの直交軸](../orthogonality.md) — ケイパビリティ対計算特性対コンテキスト。
- [アンチパターン概要](../anti-patterns/overview.md) — ATS-V が検出する 40 の標準欠陥（基本 32 + CVE 表現衛生帯域 8）。
- [監査プロトコル](../audit-protocol.md) — Shape を消費する監査ゲートの実行方法。
