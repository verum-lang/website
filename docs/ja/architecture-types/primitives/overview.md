---
sidebar_position: 1
title: "8 つのアーキテクチャプリミティブ"
description: "Capability、Boundary、Composition、Lifecycle、Foundation、Tier、Stratum、Shape — ATS-V を構成する 8 つの Verum ネイティブプリミティブ。"
slug: "/ja/docs/architecture-types/primitives"
locale: "ja"
canonicalId: "architecture-types/primitives/overview"
canonicalSha256: "879facd600e53d30"
---

# アーキテクチャプリミティブ {#the-architectural-primitives}

Verum アーキテクチャ型システム（ATS-V: Architectural Type System for Verum）は、外部の概念を一切導入しません。ケイパビリティ、境界、ライフサイクル、合成規律といったあらゆるアーキテクチャ上の主張は、バリアント、レコード、属性、プロトコルといった*既存の Verum 構文*で表現されます。以下に示すプリミティブがその正準語彙です。

最初の 8 つ（cog 単位のプリミティブ）は、単一の cog のアーキテクチャ上の意図を記述します。9 番目（CVE）は、cog が自身の構成的（Constructive）/ 検証可能（Verifiable）/ 実行可能（Executable）な証明履行（discharge）をどのように証言するかを扱います。10 番目（Corpus）は、単一の cog だけでは証言できない、cog を横断する性質を扱います。

このページは全体像の案内です。各プリミティブには表からリンクされた個別の詳細解説ドキュメントがあります。ATS-V を初めて読む方は、まずこのページを順番に読み、その後ご自身の作業に現れる順序で各詳細解説を参照してください。

## 1. プリミティブ一覧 {#1-the-primitives-at-a-glance}

### cog 単位のプリミティブ {#per-cog-primitives}

| # | プリミティブ | Verum 構文表面 | 答える問い | 詳細 |
|---|--------------|----------------|------------|------|
| 1 | **Capability** | `type Capability is …`（バリアント） | この cog は何を*行って*よいか？ | [詳細](./capability.md) |
| 2 | **Boundary** | `type Boundary is { … }`（レコード） | cog のエッジを何が、どのように横断するか？ | [詳細](./boundary.md) |
| 3 | **Composition** | `composes_with: List<Text>` | この cog はどのピア cog と合成するか？ | [詳細](./composition.md) |
| 4 | **Lifecycle** | `type Lifecycle is …`（バリアント） | この成果物はどの CVE 段階にあるか？ | [詳細](./lifecycle.md) |
| 5 | **Foundation** | `type Foundation is …`（バリアント） | 証明コーパスを支えるメタ理論プロファイルはどれか？ | [詳細](./foundation.md) |
| 6 | **Tier** | `type Tier is …`（バリアント） | このコードはどこで実行されるか？ | [詳細](./tier.md) |
| 7 | **Stratum** | `type MsfsStratum is …`（バリアント） | どの論理的許容性階層に属するか？ | [詳細](./stratum.md) |
| 8 | **Shape** | `type ModuleShape is { … }`（カーネル `Shape`） | 集約担い手 — `ModuleShape` *そのもの*がアーキテクチャの指紋です。 | [詳細](./shape.md) |

### 証明履行証言プリミティブ {#discharge-attestation-primitive}

| # | プリミティブ | Verum 構文表面 | 答える問い | 詳細 |
|---|--------------|----------------|------------|------|
| 9 | **CVE** | `type ShapeDeclarations is { … }` + `Purpose` / `CognitiveSubstrate` / `FormalAnchoring` / `ExecutabilitySense` / `SelfReferenceWitness` | cog は自身の構成的 / 検証可能 / 実行可能な証明履行をどのように証言するか？ | [詳細](./cve.md) |

### cog 横断プリミティブ {#cross-cog-primitive}

| # | プリミティブ | Verum 構文表面 | 答える問い | 詳細 |
|---|--------------|----------------|------------|------|
| 10 | **Corpus** | `type CorpusInvariant is …` + `@arch_corpus(...)` | *cog のグラフ全体*は統合してどのような姿をしているか？ | [詳細](./corpus.md) |

## 2. 集約担い手 — `Shape` {#2-the-aggregate-shape}

すべての cog は `@arch_module(...)` 属性を通じて自身のアーキテクチャ上の意図を宣言します。コンパイラはこの属性をカーネル担い手 `verum_kernel::arch::Shape` に読み込みます。標準ライブラリではこれが `core.architecture.types.ModuleShape` としてミラーリングされています。これは、cog 単位のプリミティブ、記述されたケイパビリティの存在フラグ、CVE 閉包トリプル、任意の CVE 宣言、および厳格性フラグを組み合わせた 13 フィールドのレコードです。

```verum
public type CapabilityFieldPresence is {
    requires: Bool,
    exposes:  Bool,
};

public type ModuleShape is {
    exposes:           List<Capability>,
    requires:          List<Capability>,
    capability_fields: CapabilityFieldPresence,
    preserves:         List<BoundaryInvariant>,
    consumes:          List<Text>,
    at_tier:           Tier,
    foundation:        Foundation,
    stratum:           MsfsStratum,
    cve_closure:       CveClosure,
    lifecycle:         Lifecycle,
    composes_with:     List<Text>,
    strict:            Bool,
    declarations:      Maybe<ShapeDeclarations>,
};
```

`ModuleShape` は cog のアーキテクチャ型です。互換性のある形状を持つ 2 つの cog は `A ⊗ B` の下で直接合成されます。基盤や実行ティアが一致しない cog 同士には明示的なブリッジが必要です（[合成](./composition.md)を参照）。

## 3. `@arch_module` が `Shape` にどう読み込まれるか {#3-how-archmodule-reads-onto-shape}

この注釈は名前付き引数を任意の順序で受け付けます。ソフトモードではすべてのフィールドが省略可能であり、`shape_default_for_unannotated()` のデフォルト値が適用されます。最小限の注釈は次のとおりです。

```verum
@arch_module(lifecycle: Lifecycle.Definition)
module my_app.checkout;
```

…これにより、`exposes` / `requires` 制約が省略された形状（`capability_fields: CapabilityFieldPresence { requires: false, exposes: false }`）、`Tier.MultiTier([Tier.Interp, Tier.Aot])`、`Foundation.ZfcTwoInacc`（デフォルト）、`MsfsStratum.LFnd`、`strict: false`、および `declarations: Maybe.None` が生成されます。

完全な厳格モードの `Theorem` 宣言では、CVE 閉包と `ShapeDeclarations` を指定します。

```verum
@arch_module(
    foundation:    Foundation.ZfcTwoInacc,
    stratum:       MsfsStratum.LFnd,
    lifecycle:     Lifecycle.Theorem("v1.0"),
    exposes:       [Capability.Read(ResourceTag.File("./config")),
                    Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)],
    requires:      [Capability.Read(ResourceTag.File("./config")),
                    Capability.Network(NetProtocol.Tcp, NetDirection.Outbound),
                    Capability.Read(ResourceTag.Logger),
                    Capability.Read(ResourceTag.Random)],
    preserves:     [BoundaryInvariant.AllOrNothing,
                    BoundaryInvariant.AuthenticatedFirst],
    composes_with: ["my_app.crypto", "my_app.config"],
    at_tier:       Tier.Aot,
    cve_closure:   CveClosure {
        constructive:        Maybe.Some("my_app.fetcher.fetch"),
        verifiable_strategy: Maybe.Some(VerifyStrategy.Certified),
        executable:          Maybe.Some("verum build"),
    },
    declarations:  ShapeDeclarations {
        purpose: Maybe.Some(Purpose {
            role:  "Authenticated outbound configuration fetcher",
            k_min: CveThresholdK.FullWitness,
            v_min: CveThresholdV.FullFormalProof,
            e_min: CveThresholdE.StructurallyReady,
        }),
        substrate:      Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
        anchoring:      Maybe.Some(FormalAnchoring.CurryHowardLawvere),
        e_sense:        Maybe.Some(ExecutabilitySense.StructuralReadiness),
        self_reference: Maybe.None,
    },
    strict:        true,
)
module my_app.fetcher;
```

コンパイラはパース時に各フィールドを個別に検証し、続いて cog の本体とピアレジストリに対してその形状を検査します。本体が行使していないケイパビリティを `requires` に宣言することは保守的です（呼び出しグラフが閉じている場合、`verum arch query` によって `dead_rights` として表面化されるか、該当するケイパビリティに対して `AP-017 OrphanCapability` の警告が出ます）。反対に、本体が記述された `requires` リストの外側にある認識済みケイパビリティを行使する場合は、[`AP-001 CapabilityEscalation`](../anti-patterns/classical.md#ap-001) となります。

## 4. 「新しい文法を増やさない」という規律 {#4-the-discipline-of-no-new-grammar}

すべてのプリミティブは、既存の 3 つの Verum 文法形式のいずれかを使用します。

- **バリアント型**（`type X is A | B(T) | …`）は列挙を表現します：`Capability`、`Lifecycle`、`Foundation`、`Tier`、`MsfsStratum`、`BoundaryInvariant`、`WireEncoding` など。
- **レコード型**（`type X is { … }`）は集約を表現します：`Boundary`、`ModuleShape`、`CveClosure`、`ShapeDeclarations`、`Purpose`。
- **属性**（`@arch_module(...)`、`@arch_corpus(...)`、`@bridge_tier(...)`、`@deterministic`、`@mtac_decision(...)`、`@framework(...)`、`@verify(...)`）は宣言に付与される注釈を表現します。

`architecture` キーワードは存在しません。`capability` キーワードも存在しません。アーキテクチャ cog 用の特別な `module …` 宣言構文もありません。この規律は*厳格*です。新しい文法生成規則を必要とする拡張は、そのプリミティブが正準セットに属さないことの証左となります。

これには 3 つの利点があります。

1. **ツールの再利用。** LSP、フォーマッタ、パーサ、型検査器、マクロ展開器のすべてが、特別な分岐文法規則なしで ATS-V コード上で動作します。
2. **移行の容易さ。** コードベースは一斉移行日（flag day）、パーサのバージョン分岐、言語サーバのアップグレードなしに、1 cog ずつ段階的に ATS-V を導入できます。
3. **自己適用。** ATS-V 自身の `core.architecture.types` cog も `@arch_module(...)` で注釈されています。アプリケーションコードを検証する型検査器が、ATS-V 自身のプリミティブも検証します。特権的な抜け道はありません。

## 5. 文脈なしでプリミティブを読む {#5-reading-primitives-without-context}

各プリミティブの詳細解説ページは自己完結しています。[Boundary](./boundary.md) を先に読まなくても [Capability](./capability.md) を読むことができます。詳細解説内の相互参照はすべて、このカテゴリ内の他のドキュメントおよび関連する `core/` 標準ライブラリ型を指しており、内部仕様を参照することはありません。

アーキテクチャ型付けの予備知識がない読者が最も効率よく理解するには、次の順序で読むことをお勧めします。

1. **[Lifecycle](./lifecycle.md)** — CVE 7 シンボル分類体系。Lifecycle は最も単純なプリミティブであり、コードレビューで最も頻繁に参照されます。
2. **[Capability](./capability.md)** — 第一級の「許可」型。ケイパビリティはアーキテクチャ上の権限の単位であり、合成を跨いで保存されます。
3. **[Shape](./shape.md)** — 集約担い手。Lifecycle と Capability に慣れれば、`ModuleShape` の残りのフィールドは容易に読み解けます。
4. **[Foundation](./foundation.md)** — メタ理論プロファイル。証明コーパスを混在させるチームにとって特に重要です。
5. **[Tier](./tier.md)** + **[Stratum](./stratum.md)** — 実行配置と論理的許容性の位置づけ。ほとんどの cog はデフォルト（`MultiTier([Interp, Aot])` または `Aot`、`LFnd`）を使用します。これらは主にティア横断ブリッジや証明コーパスの階層化において重要になります。
6. **[Boundary](./boundary.md)** + **[Composition](./composition.md)** — cog 横断トラフィックの規律。ほとんどの cog は妥当なデフォルト値を使用しますが、マルチ cog プロジェクトでは不可欠な（load-bearing）役割を果たします。

## 6. 実例で見る規律 {#6-the-discipline-by-example}

小さな実例によって、各プリミティブがどのように噛み合うかを示します。次のアーキテクチャ上の意図を持つ決済精算 cog を考えます。

- *Theorem クラス*の成果物（根拠を担い、完全な CVE 閉包と宣言された `Purpose` / `CognitiveSubstrate` を持つ）。
- 台帳データベースの読み取り、精算の書き込み、不正検知器へのアウトバウンド gRPC 通信、およびロガー／設定の読み取りを要求し、上流の呼び出し元に対して精算の永続化を提供する。
- `payment.fraud` および `payment.audit` と合成する。
- ZFC + 2-inacc 基盤、階層 `LFnd` において、AOT Tier 1 で実行される。

```verum
@arch_module(
    lifecycle:     Lifecycle.Theorem("v3.2"),
    foundation:    Foundation.ZfcTwoInacc,
    stratum:       MsfsStratum.LFnd,
    at_tier:       Tier.Aot,
    requires:      [
        Capability.Read(ResourceTag.Database("ledger")),
        Capability.Write(ResourceTag.Database("settlement")),
        Capability.Network(NetProtocol.Grpc, NetDirection.Outbound),
        Capability.Read(ResourceTag.Logger),
        Capability.Read(ResourceTag.Config("settlement")),
    ],
    exposes:       [
        Capability.Write(ResourceTag.Database("settlement")),
    ],
    preserves:     [
        BoundaryInvariant.AllOrNothing,
        BoundaryInvariant.AuthenticatedFirst,
        BoundaryInvariant.BackpressureHonoured,
    ],
    composes_with: ["payment.fraud", "payment.audit"],
    cve_closure:   CveClosure {
        constructive:        Maybe.Some("payment.settlement.settle"),
        verifiable_strategy: Maybe.Some(VerifyStrategy.Certified),
        executable:          Maybe.Some("verum build"),
    },
    declarations:  ShapeDeclarations {
        purpose: Maybe.Some(Purpose {
            role:  "Payment settlement ledger commit and fraud-check coordinator",
            k_min: CveThresholdK.FullWitness,
            v_min: CveThresholdV.FullFormalProof,
            e_min: CveThresholdE.StructurallyReady,
        }),
        substrate:      Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
        anchoring:      Maybe.Some(FormalAnchoring.CurryHowardLawvere),
        e_sense:        Maybe.Some(ExecutabilitySense.StructuralReadiness),
        self_reference: Maybe.None,
    },
    strict:        true,
)
module payment.settlement;
```

ATS-V フェーズはこれを 8 つの連動する義務として読み取ります。

1. **Lifecycle** — `[T]` Theorem を宣言します。完全な CVE 閉包が必須（`AP-010`）であり、厳格モードでは `Purpose`（`AP-037`）および `CognitiveSubstrate`（`AP-038`）が要求されます。
2. **Foundation** — 証明コーパスは `ZfcTwoInacc` を使用します。HoTT や Cubical への外部引用には関手ブリッジが必要です（`AP-005`、`AP-026`）。
3. **Stratum** — `LFnd` に位置づけられます。`LAbs` の宣言は無条件に拒否されます（`AP-011 AbsoluteBoundaryAttempt`）。
4. **Tier** — 本体は AOT Tier 1 をターゲットとします。互換性のないピアティアは `AP-004 TierMixing` を発火させます（`@bridge_tier(...)` パーサは `verum_kernel::arch_parse` に存在しますが、`check_tier_mixing` はまだ不一致を抑制するために `@bridge_tier` を参照していません）。
5. **Capability `requires`** — 本体が何を行使してよいか（台帳読み取り、精算書き込み、アウトバウンド gRPC、ロガー、設定）を固定します。`requires` の外側にある認識済み本体ケイパビリティは `AP-001 CapabilityEscalation` を発火させます。
6. **Capability `exposes`** — 合成先のピアへ提供されるサーフェスを宣言します（`B.requires ⊆ A.exposes`、`verum_kernel::arch_composition` およびカーネルプローブ内の `AP-018 MissingHandoff` によって強制。`phase_ats_v` には未配線）。これは本体自身の権限を広げるものではありません。
7. **Boundary invariants** — All-or-Nothing セマンティクス、認証優先処理、およびバックプレッシャ遵守を宣言します（`AP-012 InvariantViolation` および `AP-014 UnauthenticatedCrossing` は `verum_kernel::arch_anti_pattern` に置かれており、現在 `phase_ats_v` の本体走査から入力されるのではなく `arch_probe` / ユニットテストによって実行されます）。
8. **Composition** — ピアのライフサイクル順序（`AP-009` / `AP-024`）およびピアの基盤互換性（`AP-005` / `AP-019`）の検査のため、`payment.fraud` および `payment.audit` への外向きピア辺を宣言します。循環検出（`AP-003`）は解決済みの `mount` 辺に対して `verum audit --arch-corpus` 内で実行されます（`phase_ats_v` において `composes_with` からはまだ配線されていません）。

これらの義務は型システム内に存在します。ATS-V フェーズは通常の型エラーと並んで、各違反に対して安定した `ATS-V-AP-NNN` 診断を発行します。

## 7. 各プリミティブとシステム他部との接続 {#7-where-each-primitive-plumbs-into-the-rest-of-the-system}

| プリミティブ | 接続先 … |
|--------------|----------|
| **Capability** | 計算特性システム（`PropertySet`）、コンテキストシステム（`using [...]`）、行ベースのケイパビリティ推論（`verum arch query`）、および[3 つの直交する軸](../orthogonality.md)。 |
| **Boundary** | ワイヤエンコーディング（`core.encoding`）、バックプレッシャ（`core.runtime`）、および認証（`core.security`）。 |
| **Composition** | モジュールシステム（`mount`）、`core.architecture.composition`、および cog パッケージ依存関係（`verum package`）。 |
| **Lifecycle** | CVE（[7 つのシンボル](../cve/seven-symbols.md)）、監査レポート、および証明コーパスの成熟。 |
| **Foundation** | フレームワーク公理インベントリ（`verum audit --framework-axioms`）、基盤分類（`verum audit --foundation-profiles`）、および証明エクスポート。 |
| **Tier** | VBC バイトコード + LLVM AOT + GPU パイプライン；`verum run --interp` 対 `--aot`。 |
| **Stratum** | 論理的許容性（`AP-011`）および [MSFS 座標](../../verification/msfs-coord.md)規律。 |
| **Shape** | 集約担い手 — `verum arch check`、`verum arch query`、`verum inspect`、およびすべての ATS-V 監査ゲートによって消費されます。 |

各接続の詳細は、対応する詳細解説ドキュメントに記載されています。

## 8. ATS-V 注釈では*ない*もの {#8-what-ats-v-annotation-is-not}

よくある誤解を防ぐためのいくつかの明確化です。

- **`@arch_module(...)` は実行時権限システムではありません。** これは*型*であり、本体とピアグラフに対して検査される静的なアーキテクチャ仕様です。実行時の依存関係配線は[コンテキストシステム](../../language/context-system.md)の役割です。
- **`ModuleShape` には呼び出しごとの実行時表現が存在しません。** コンパイラはコンパイル時に `Shape` を静的に検査し、実行時のディスパッチオーバーヘッドはゼロです。ソースコードなしでのサプライチェーン監査のために、AOT バイナリには `verum inspect <binary> [--json]` で読み取り可能な読み取り専用の `VERUM_SHAPE_MANIFEST_v1` JSON マニフェストが埋め込まれます。
- **`requires` の過剰宣言は保守的であり、昇格エラーではありません。** *過少宣言*（本体が記述された `requires` リストの外側で X を使用すること）が `AP-001` を発火させます。過剰宣言された未使用エントリは、呼び出しグラフが閉じられた後に `verum arch query` で `dead_rights` として表示されます（また該当する未使用ケイパビリティには `AP-017` による警告が出ます）。
- **`requires: []` と `requires` の省略は同じではありません。** 明示的な空リストは本体の必須ケイパビリティをゼロ個に制約します（`capability_fields.requires == true`）。一方、`requires` の省略は本体を未制約のままにします（`capability_fields.requires == false`）。対照的に、`composes_with: []` は外向きの合成ピアが宣言されていないことを表すのみです。

## 9. 相互参照 {#9-cross-references}

- [Capability — 第一級の可能性](./capability.md)
- [Boundary — 型付き cog 間トラフィック](./boundary.md)
- [Composition — cog 合成代数](./composition.md)
- [Lifecycle — CVE 7 シンボル分類体系](./lifecycle.md)
- [Foundation — メタ理論プロファイル](./foundation.md)
- [Tier — 実行配置](./tier.md)
- [Stratum — 論理的許容性階層](./stratum.md)
- [Shape — 集約担い手](./shape.md)
- [CVE — 構成的 / 検証可能 / 実行可能プリミティブ](./cve.md)
- [Corpus — cog 横断プリミティブ](./corpus.md)
- [3 つの直交する軸](../orthogonality.md) — Capability・Property・Context の違い。
- [アンチパターン概要](../anti-patterns/overview.md) — ATS-V が 5 つの帯域にわたって検出する 46 個の正準欠陥（`AP-001`..`AP-046`）。
- [監査プロトコル](../audit-protocol.md) — Shape を消費する監査ゲートの実行方法。
