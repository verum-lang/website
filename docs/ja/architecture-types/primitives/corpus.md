---
sidebar_position: 10
title: "Corpus — cog 横断プリミティブ"
description: "ATS-V のコーパス側：CorpusInvariant バリアント、@arch_corpus / @framework 宣言、推移的ピアウォーカー（AP-019 / AP-024）、bridge_corpus + bridge_tier フレームワーク引用。cog ごとの Shape の一段上に位置するアーキテクチャプリミティブ。"
slug: "/ja/docs/architecture-types/primitives/corpus"
locale: "ja"
canonicalId: "architecture-types/primitives/corpus"
canonicalSha256: "b31e69b2e5a6a3b0"
---

# Corpus — cog 横断プリミティブ {#corpus-cross-cog-primitives}

8 つの cog ごとのプリミティブ（[Capability](./capability.md)、[Boundary](./boundary.md)、[Composition](./composition.md)、[Lifecycle](./lifecycle.md)、[Foundation](./foundation.md)、[Tier](./tier.md)、[Stratum](./stratum.md)、[Shape](./shape.md)）は、*単一の cog* のアーキテクチャ上の意図を記述します。しかし、アーキテクチャ上の欠陥の中には cog ごとではなく、2 つ以上の cog を合成したときに初めて現れるものがあります。**コーパスプリミティブ（corpus primitives）** は、そうした cog を跨ぐ検査のための仕組みです。

このページでプリミティブのカタログが完結します。cog ごとのプリミティブが「*この* cog はどう見えるか？」に答えるのに対し、コーパスプリミティブは「*cog のグラフ全体*を合わせたときにどう見えるか？」に答えます。

## 1. なぜ独立したプリミティブが必要なのか {#1-why-a-separate-primitive}

cog ごとの `@arch_module(...)` 検査は、その cog 自身のコンパイル時に実行され、ケーパビリティ規律、ライフサイクルの整合性、単一 cog 欠陥の 40 パターンカタログなどを検査します。しかし、cog 単体では次のような事柄を知ることはできません。

- 自身の `composes_with` 連鎖が循環（サイクル）を形成しているかどうか。
- 自身が主張する基盤（foundation）が、推移的に到達するすべての cog と*一貫している*かどうか。
- 自身が `requires` とする権限を、コーパス内の他のどこかの cog が*生成可能（producible）*かどうか。
- 3 ホップ先のどこかの cog が、この cog が主張するランクよりも低いライフサイクルへ退行（regress）していないかどうか。

これらはそれぞれ、合成グラフ全体の創発的特性です。ATS-V はこれらを、最上位バイナリまたはライブラリの cog ルート `mod.vr` に付与される独立したアノテーション `@arch_corpus(...)` で扱います。Verum 側のサーフェスは [`core.architecture.corpus`](https://github.com/verum-lang/verum/blob/main/core/architecture/corpus.vr) にあり、カーネル側の実装は [`crates/verum_kernel/src/arch_corpus.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_kernel/src/arch_corpus.rs) にあります。

## 2. 4 つの標準コーパス不変条件 {#2-the-four-canonical-corpus-invariants}

```verum
public type CorpusInvariant is
    | NoCircularDependencies
    | FoundationConsistency
    | NoLAbsClaim
    | CapabilityClosure;
```

この一覧のサイズはちょうど **4** に固定されています。5 つ目を追加するには、RFC ATS-V-008 の策定、カーネル側の enum 更新、およびピンテストの更新が必要です（[クロスサイドピン](../cross-side-pin.md)を参照）。

### 2.1 `NoCircularDependencies` {#2-1-nocirculardependencies}

`composes_with` 辺の推移閉包が DAG であることを要求します。循環検出にはグラフ全体が必要であるため、これは cog ごとではなくコーパス単位の不変条件となります。cog A が B と合成するというローカルな宣言には、B（あるいは B の推移閉包）が A に到達するかどうかについての情報は含まれていないためです。

カーネルは合成グラフの強連結成分（SCC）を計算し、サイズ ≥ 2 のすべての SCC に対して `CorpusViolation` を報告します。各違反は循環全体を `affected_cogs` として列挙します。

**注意**：cog ごとの欠陥 AP-003 `DependencyCycle` は、単一 cog の*直接の*ピアが循環を形成する場合（a → b → a で、a の宣言から両方の辺が見える場合）に発火します。このコーパス不変条件は、単一の cog の宣言からは環全体が見えないマルチホップのケース（a → b → c → a）を捕捉します。

### 2.2 `FoundationConsistency` {#2-2-foundationconsistency}

`composes_with` 辺で結ばれたすべての cog のペア `(A, B)` について：

- `A.foundation == B.foundation` であれば、そのペアは自明に一貫しています。
- `A.foundation ≠ B.foundation` の場合、コーパス内のどこかに、篩述語の真理値を保存する関手（functor）を名指しした明示的な `@framework(bridge_corpus, "A → B", ...)` 宣言が存在しなければなりません。

ブリッジがなければ、コーパスは一貫した証明宇宙では*ありません* — `A` の基盤で妥当な篩が `B` の基盤では無意味に評価される可能性があります。単一 cog の AP-005 `FoundationDrift` は直接の辺を捕捉し、コーパス不変条件はピアウォーカー（§5）を通じて推移的なケースを捕捉します。

### 2.3 `NoLAbsClaim` {#2-3-nolabsclaim}

コーパス内のどの cog も `stratum = LAbs` を宣言してはなりません。`LAbs` はモジュラー階層化基盤（Modular-Stratified Foundation）モジュライ空間の絶対境界であり、AFN-T α 境界そのもののために予約された階層であって、実運用上の cog が主張できるものではありません。cog ごとの欠陥 AP-011 `AbsoluteBoundaryAttempt` がローカルな宣言を捕捉し、このコーパス不変条件はコーパスゲートにおけるセーフティネットの鏡像として機能し、将来のどのようなリファクタリングでも両方のアラームを発火させずに `LAbs` を導入できないようにします。

### 2.4 `CapabilityClosure` {#2-4-capabilityclosure}

コーパス内のすべての cog `A` について、`A.requires` の各エントリは以下の少なくとも一方を満たさなければなりません。

- 他のいずれかの cog `B` が一致するケーパビリティを公開している（`B.exposes` に含まれている）。
- そのケーパビリティが [`core.architecture.capability_ontology`](https://github.com/verum-lang/verum/blob/main/core/architecture/capability_ontology.vr)（AT-1 閉包レジストリ — 現在の標準エントリは `logger`、`metrics`、`tracing`、`config_read`、`config_admin`、`supervisor_spawn`、`kernel_intrinsic` の 7 つ）に `transfers_privilege: true` として登録されている。

閉包が成り立たない場合、コーパスには*満たされない requires* が存在することになります。つまり cog が誰も提供していないものを要求しており、実行時に `A` の事前条件を実際に満たす実行経路が存在しないことを意味します。cog ごとの AT-1 閉包検査は A 自身の requires のみを見ますが、コーパス不変条件は cog を跨いだ提供側（producer side）を検証します。

## 3. 構造化された診断型 {#3-the-structured-diagnostic-types}

```verum
public type CorpusViolation is {
    kind:           CorpusInvariant,
    summary:        Text,
    human_message:  Text,
    affected_cogs:  List<Text>,
};

public type CorpusReport is {
    total_cogs: Int,
    violations: List<CorpusViolation>,
};
```

`CorpusReport` は集約された結果です。`violations` リストが空であれば、コーパスがすべての不変条件を通過したことを意味します。監査ゲートは `corpus_report_is_load_bearing(r) == true` をリリースビルド昇格の青信号として扱います。

次の単一のヘルパー関数：

```verum
public fn corpus_report_is_load_bearing(r: CorpusReport) -> Bool {
    r.violations.len() == 0
}
```

は、`verum audit --gate` が本番デプロイを許可する前に確認する条件そのものです。

## 4. アノテーション — `@arch_corpus(...)` {#4-the-annotation-archcorpus}

`@arch_module(...)` が単一の cog にアノテーションを付けるのに対し、`@arch_corpus(...)` は複数 cog から成るバイナリまたはライブラリの*ルート*にアノテーションを付けます。このアノテーションは、cog ルート `mod.vr` の先頭にあるエントリポイントの `module ...;` 宣言に付与します。

```verum
@arch_corpus(
    bridge_tier:   [],                        // BridgeTier リスト — §6 を参照
    bridge_corpus: ["app → external_oidc"],   // 基盤ブリッジ
    invariants:    [
        CorpusInvariant.NoCircularDependencies,
        CorpusInvariant.FoundationConsistency,
        CorpusInvariant.NoLAbsClaim,
        CorpusInvariant.CapabilityClosure,
    ],
)
module my_app.root;
```

省略された場合、カーネルは標準の 4 つの不変条件すべてをコーパス内のすべての cog に適用します — これが推奨されるデフォルトです。不変条件を明示的に列挙する意味があるのは、コーパスが意図的にそのうちの 1 つを*オプトアウト*する場合（例えば、まだ基盤の一貫性に収束していない初期探索段階のコーパスなど）のみです。監査バンドルはそのオプトアウトを記録し、明示的な警告として表面化させます。

## 5. 推移的ピアウォーカー (AP-019 / AP-024) {#5-transitive-peer-walker-ap-019-ap-024}

40 個のアンチパターンのうち 2 つは**マルチホップ**のコーパス解析を必要とします。これらは直接のピア（単一ホップの AP-005 / AP-009 でカバーされます）ではなく、長さ ≥ 2 の連鎖が述語に違反する cog に到達した場合にのみ発火します。

| アンチパターンの種類 | 述語（深さ ≥ 2） | リゾルバ |
|---|---|---|
| AP-019 `FoundationDowngrade` | 連鎖に沿って `self.foundation > terminal.foundation` | `resolve_transitive_foundation_downgrades` |
| AP-024 `TransitiveLifecycleRegression` | 連鎖に沿って `self.lifecycle.rank > terminal.lifecycle.rank` | `resolve_transitive_lifecycle_regressions` |

共有のグラフ理論プリミティブは、深さ優先ウォーカーとして [`crates/verum_kernel/src/arch_transitive.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_kernel/src/arch_transitive.rs) に実装されています。

このウォーカーは単一のエントリポイント `for_each_transitive_peer` を公開しています。入力は次のとおりです。

| パラメータ | 役割 |
|-----------|------|
| `registry`| cog 名をキーとする完全な cog レジストリ。 |
| `start`   | 開始点となる cog。 |
| `visit`   | 到達可能なピアごとに 1 回呼び出されるコールバック。 |

ウォーカーは固定の最大推移深さ `32` を使用します。これは本節の他の箇所で文書化されている監査コーパスの深さ上限と一致しています。

ウォーカーは深さ `≥ 1` にある到達可能なすべての cog に対して `PeerVisit { path, shape }` を発行し、`path` には完全な連鎖が記録されます。各 AP リゾルバはビジットストリームを消費して独自の述語を適用し、`path.len() ≥ 3`（`path` には両端が含まれるため、開始点と終端点の間の深さ ≥ 2 に相当）でフィルタリングします。

### 5.1 なぜ共有ウォーカーを用いるのか {#5-1-why-a-shared-walker}

ウォーカー導入以前は、各推移的 AP が独自の循環防止と深さ上限を備えた DFS を再実装する必要がありました。それにより次の 3 つの問題が生じていました。

- **2 次オーダーのコスト** — N 個の推移的 AP が同じグラフを N 回走査することになる。
- **ドリフトのリスク** — 異なるウォーカー間で循環セマンティクスや深さ制限が食い違う恐れがある。
- **健全性の隙間** — 再実装が標準ウォーカーで処理されるエッジケースを見落とす可能性がある。

このプリミティブを 1 度だけ提供することで、将来のすべての推移的 AP（例えば計画中の深さ ≥ 2 の AP-018 `CompositionPathDeception`）は、独自の実装を作るのではなく `for_each_transitive_peer` 上に合成できます。

### 5.2 循環防止 {#5-2-cycle-prevention}

`composes_with` グラフは非巡回でなければなりません（AP-003 が直接の循環を強制し、コーパス不変条件 `NoCircularDependencies` が推移的な循環を強制します）。それでもウォーカーは、AP-003 がまだ発火していない場合やレジストリが構築途中の場合に備えて循環に対する防御を備えています。訪問済みの各 cog 名は `BTreeSet<&str>` に追加され、再訪問時には短絡（ショートサーキット）します。

### 5.3 深さ上限 {#5-3-depth-bound}

`MAX_TRANSITIVE_DEPTH = 32` — 32 ホップもの深さを持つ cog グラフは病的な構造であるか、ロード途中です。この上限は敵対的入力に対するスタックオーバーフローを防ぎます。正当なコーパスの深さは `≪ 32`（中規模ライブラリで深さ 4〜8、アプリケーションで深さ 1〜3 が典型的）です。ウォーカーが深さ上限で切り捨てを行った場合、その切り捨てはビジットストリームで報告されるため、呼び出し元は（通常は警告として）フラグを立てることができます。

## 6. 基盤横断ブリッジ — `@framework(...)` {#6-cross-foundation-bridges-framework}

コーパスが真に異なる基盤を混在させる必要がある場合（例えば、`Foundation.ZfcTwoInacc` に基づいて書かれたアプリケーションが、暗号プリミティブを `Foundation.Cic` に基づいて書かれた cog に委譲する場合）、ブリッジは `@framework(...)` 属性によって宣言されます。これには 3 つの形式があります。

```verum
@framework(bridge_corpus, "ZfcTwoInacc → Cic via Curry-Howard")
@framework(bridge_tier,   "Aot → Interp via thin-wrapper FFI")
@framework(ats_v,         "<AT-discharge 用の説明的な出典表記>")
```

| 形式 | 解除対象 | 備考 |
|---|---|---|
| `bridge_corpus` | 指定された辺に対する `FoundationConsistency` | 関手の名前を指定します。カーネルはその関手の正当性を検査せず、出典表記が存在することのみを検査します。 |
| `bridge_tier`   | ティア横断合成（Aot ↔ Interp ↔ Gpu） | Foundation ブリッジとは異なります — 基盤は同じでランタイムが異なります。 |
| `ats_v`         | cog 自身の AT-N カーネル解除公理 | 不透明なテキスト — 監査者がこれを読んで判断します。 |

カーネルは出典表記を記録しますが、ブリッジの数学的な検証は行いません — その責務は監査者（または [`verification/external/`](https://github.com/verum-lang/verum/blob/main/verification/external/) 内の専用の証明アーティファクト）にあります。このアノテーションは*コミットメントマーカー*であり、コーパス作者が特定のブリッジにコミットしたこと、そして監査バンドルがどのブリッジが宣言されどの関手がそれらを解除したかを記録することを示します。

## 7. コーパスを閉じる cog ごとの規律 {#7-per-cog-discipline-that-closes-the-corpus}

いくつかの cog ごとの ATS-V アノテーションは、cog ごとの事実を宣言しているにもかかわらず、コーパス検査にとって不可欠な（load-bearing）役割を果たします。

| cog ごとの宣言 | それを消費するコーパス閉包 |
|---|---|
| `composes_with: [...]` | `NoCircularDependencies` のグラフ辺 |
| `foundation: F` | `FoundationConsistency` のペアごと検査 |
| `stratum: S` | `NoLAbsClaim` フィルタ（`LAbs` を拒否する必要あり） |
| `requires: [...]` / `exposes: [...]` | `CapabilityClosure` の提供側／要求側ペアリング |
| `lifecycle: L` | AP-024 推移的退行チェーン解析 |

これが ATS-V の「レバレッジ」です。cog ごとのすべての主張が、コーパスレベルの不変条件へと直接流れ込みます。どの cog もコーパス全体について知る必要はありません — コーパス検査器が cog ごとの `Shape` レジストリからすべてを導出します。

## 8. @arch_module との合成 {#8-composition-with-archmodule}

マルチ cog コーパスに参加する cog は `@arch_module(...)` によって cog ごとの意図を宣言し、コーパスルートは `@arch_corpus(...)` によって cog 横断規律を宣言します。両者は継承ではなく*集約（aggregation）*によって合成されます。

```verum
// cog ごと（コーパス内のすべての cog に 1 つずつ付与）
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LCls,
    lifecycle:  Lifecycle.Theorem("v0.1"),
    exposes:    [Capability.Read(ResourceTag.Database("postgres"))],
    requires:   [],
)
module my_app.persistence.users;

// コーパスルート（バイナリ／ライブラリごとに厳密に 1 つ）
@arch_corpus(
    invariants: [
        CorpusInvariant.NoCircularDependencies,
        CorpusInvariant.FoundationConsistency,
        CorpusInvariant.NoLAbsClaim,
        CorpusInvariant.CapabilityClosure,
    ],
)
module my_app.root;
```

カーネルが `arch_phase_one_with(...)` を実行すると、すべての `@arch_module(...)` を走査して cog ごとの `Shape` を構築し、その後レジストリ全体に対してコーパス不変条件を実行します。いずれのフェーズでの失敗も、安定した RFC コードを持つ構造化された `ArchitecturalDefect` を生成します（cog ごと：`ATS-V-AP-NNN`、コーパス：`ATS-V-CORPUS-<name>`）。

## 9. 監査バンドル統合 {#9-audit-bundle-integration}

cog ごとの検査とコーパス単位の検査は、どちらも `verum audit --bundle` アグリゲータに統合されます。バンドル JSON には以下が含まれます。

- cog ごと：AP-001..AP-040 によって生成されたすべての `ArchitecturalDefect`
- コーパス単位：4 つの標準不変条件から生じたすべての `CorpusViolation`
- 一覧サマリ：ライフサイクル分布、AP 頻度、フレームワーク引用グラフ
- 解除証明：cog ごとおよび全体のすべての `kernel_arch_*` 公理の判定結果

リリースを昇格させる際に監査ゲートが検査するのは、バンドルのコーパスレベルの部分です。空の `CorpusReport.violations` が load-bearing な述語となります — §3 のヘルパーを参照してください。

## 10. 自己適用 — コーパスは自身を型付けする {#10-self-application-the-corpus-types-itself}

cog `core.architecture.corpus` *自身*が `@arch_module(foundation: ZfcTwoInacc, stratum: LFnd, lifecycle: Theorem("v0.1"))` を宣言しています。コーパス検査器を含むコーパスは、コーパス検査器によって検査されます。これが[自己適用（self-application）](../self-application.md)の規律であり、ATS-V はユーザーコードに提供するものと同じ仕組みによって自身の実装を型付けします。4 つの標準不変条件は、あらゆるユーザー cog と同様に `core.architecture.corpus` にも適用されます。

- **NoCircularDependencies** — `core.architecture.corpus` は、推移的に自身を再インポートするものとは一切合成しません。
- **FoundationConsistency** — `core.architecture.corpus` の推移的ピアはすべて `ZfcTwoInacc` です。
- **NoLAbsClaim** — `core.architecture.corpus` は `LAbs` ではなく `LFnd` を宣言しています。
- **CapabilityClosure** — `core.architecture.corpus` は標準のカーネル解除組み込み（intrinsic）以外の権限を要求しません。

この閉性こそが ATS-V のコーパス側を信頼可能にしている理由です。検証器の検証器は、検証器そのものなのです。

## 11. 相互参照 {#11-cross-reference}

- [アンチパターンカタログ概要](../anti-patterns/overview.md)
- [ケーパビリティオントロジー — AT-1 閉包](../primitives/capability.md)
- [クロスサイドピンテスト](../cross-side-pin.md)
- [運用サーフェス（Operationalisation surface）](../operationalisation.md)
- [自己適用](../self-application.md)
- [敵対的脅威モデリング](../red-team.md)
