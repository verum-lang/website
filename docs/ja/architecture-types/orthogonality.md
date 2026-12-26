---
sidebar_position: 10
title: "3 つの直交する軸 — Capability・Property・Context"
description: "Verum がなぜ 3 つの独立した静的追跡の次元を持つのか、それぞれが何を追跡するのか、そしてそれらを統合することがなぜカテゴリー錯誤なのかを解説します。"
slug: "/ja/docs/architecture-types/orthogonality"
locale: "ja"
canonicalId: "architecture-types/orthogonality"
canonicalSha256: "640b4e8855328911"
---

# 3 つの直交する軸 — Capability・Property・Context {#three-orthogonal-axes-capability-property-context}

Verum についてよくある誤解に、*「ケイパビリティ、計算特性（Property）、コンテキストシステムはどれも関数が何をするかを記述しているのだから、要するに 3 通りの構文で同じものを書いているだけではないか？」* というものがあります。実際にはそうではありません。これら 3 つは**直交**しており、それぞれ異なる側面を追跡し、異なるフェーズで動作し、異なるコストを伴い、異なる理由で失敗します。これらを混同することはカテゴリー錯誤であり、コードベースの仕様を微妙に不十分なまま放置する原因となります。

本ページでは、Verum がなぜこれら 3 つを区別し続けるのか、どのように協調するのか、そして他では捉えられないどのような種類のバグをそれぞれが検出するのかを実例とともに説明します。

## 1. 3 つの軸の概要 {#1-the-three-axes-at-a-glance}

| 軸 | 存在する場所 | 追跡対象 | フェーズ | コスト | 失敗モード |
|------|----------------|----------------|-------|------|--------------|
| **Capability** | `@arch_module(exposes: [...], requires: [...])` | cog が行うことを*許可*されている操作 | コンパイル時アーキテクチャ検査 | 0 ns | `ATS-V-AP-001 CapabilityEscalation` — 本体が明示的な `requires` 制約を超えるケイパビリティを行使している |
| **Property** | 関数型が保持する `PropertySet`（`pure fn` 検査） | 関数の*本体*が実際に行う計算 | コンパイル時関数型検査 | 0 ns | `E503` — `pure fn` が `IO`、`Async`、`Mutates`、`FFI`、または `Spawns` 操作を呼び出している |
| **Context** | `fn` 上の `using [Database, Logger]` 句 | ランタイムが*今*注入すべきプロバイダ | コンパイル時 DI シグネチャ、実行時ルックアップ | ~5–30 ns | `E600` / `E613` — 呼び出し箇所に `provide` が欠落しているか、`using [...]` にコンテキストが未宣言である |

3 つの軸、3 つのフェーズ、3 つの失敗サーフェス — これらが選ばれているのは、レビュアーが関数に対して投げかける 3 つの異なる*工学的問い*に対応しているからです。

- *「システムのこの領域でこれは許可されているか？」* — Capability。
- *「この関数は実際に何を計算するか？」* — Property。
- *「この関数は呼び出しの瞬間に何を必要とするか？」* — Context。

単一の機構では、少なくとも 2 つの側面で精度を失わずに 3 つすべてに答えることはできません。

## 2. 直交性の実証 {#2-the-orthogonality-demonstrated}

3 つの軸の異なる組み合わせを持つ 4 つの関数を考えます。

### 2.1 純粋な算術 — 3 つとも不要 {#2-1-pure-arithmetic-none-of-the-three}

```verum
pure fn square(x: Int) -> Int { x * x }
```

- **Capability:** なし — 純粋計算。
- **Property:** `{Pure}` — I/O、非同期処理、変更（mutation）、外部読み書きはいずれもなし。
- **Context:** なし — プロバイダ不要。

最も単純な関数です。3 つの軸すべてがゼロにあります。型検査器はそれぞれを個別に確認し、いずれかが他を含意することはありません。

### 2.2 ロギング — Property + Context、cog レベルの Capability {#2-2-logging-property-context-cog-level-capability}

```verum
fn log_result(x: Int) -> Int
    using [Logger]
{
    Logger.info(f"got {x}");
    x
}
```

- **Capability:** *cog* は自身のアーキテクチャ上のケイパビリティサーフェスを固定（pin）する際、`requires` に `Capability.Read(ResourceTag.Logger)`（または `@arch_module(...)` 内で `Capability.Custom("logger")` と綴られ、`core.architecture.types.Capability` の Verum バリアント `Capability.CustomCapability("logger")` に対応する正準カスタムケイパビリティ）を宣言します。関数自体は新しいアーキテクチャ宣言を導入しません。
- **Property:** `{IO}` — 本体は `Logger` 経由で I/O を実行します。
- **Context:** `using [Logger]` — ランタイムは `Logger` プロバイダを注入しなければなりません。

コンテキストを*使用する*関数は実行時 DI 要件を伴い、一方で cog はアーキテクチャ上のケイパビリティを別個に固定します。計算特性を持つ関数が必ずしもコンテキストを必要とするわけではありません（たとえば、コンテキストプロバイダを介さずに直接ファイル操作を行うことで生じる `{IO}` など）。

### 2.3 直接ファイル書き込み — Capability + Property、Context なし {#2-3-direct-file-write-capability-property-no-context}

```verum
mount core.io.file.write_bytes;
mount core.io.protocols.IoResult;

fn dump_to_disk(data: &[Byte]) -> IoResult<()> {
    write_bytes(&"/tmp/dump", data)
}
```

- **Capability:** cog のアーキテクチャピンは `Capability.Write(ResourceTag.File("/tmp/dump"))` を計上します。
- **Property:** `{IO, Fallible}` — 本体は失敗する可能性のあるファイル I/O を実行します。
- **Context:** なし — `write_bytes` は `core.io.file` 内の自由関数であり、`using [...]` から取得されるプロバイダではありません。

ここでは Capability と Property は連動して動きますが、Context は動きません。この関数はステートレスなライブラリ層を通じてファイルにアクセスするため、実行時コンテキストリストは空です。

### 2.4 3 つすべて — gRPC 送信 + DI + Property {#2-4-the-full-triple-grpc-outbound-di-property}

```verum
async fn fetch_score(user: UserId) -> Result<FraudScore, Error>
    using [FraudClient, Logger, Tracer]
{
    let span = Tracer.start_span("fetch_score");
    Logger.info(f"checking user {user}");
    let result = FraudClient.score(user).await;
    Tracer.end_span(span);
    result
}
```

- **Capability:** cog は `Capability.Network(NetProtocol.Grpc, NetDirection.Outbound)`（アウトバウンド gRPC 用）、`Capability.Read(ResourceTag.Logger)`、および `@arch_module(...)` 内の `Capability.Custom("tracing")`（Verum の `Capability` 列挙型上の `Capability.CustomCapability("tracing")` として表現され、`core.architecture.capability_ontology` に登録されています）を固定します。
- **Property:** `{Async, Fallible, IO}`。
- **Context:** `using [FraudClient, Logger, Tracer]`。

3 つの軸すべてが非自明であり、それぞれが異なる種類のバグを捕捉します。

- *Capability* が捕捉するバグ：cog がアウトバウンド gRPC を許可せずに `requires` を固定しているにもかかわらず、本体がそれを行使している — `ATS-V-AP-001`。
- *Property* が捕捉するバグ：`pure fn` が `fetch_score` を呼び出している — 計算特性エラー（`E503`）。
- *Context* が捕捉するバグ：呼び出し箇所で `FraudClient` を `provide` していない — コンテキスト検査エラー（`E600`）。

いずれか 1 つの軸を取り除くと、これらのバグクラスのいずれかが静かにすり抜けることになります。

## 3. なぜ統合しないのか？ {#3-why-not-unify-them}

「冗長に見えるので 3 つすべてを 1 つの機構にまとめよう」というのは自然な設計上の発想です。しかし、それに反対する理由は以下のとおりです。

### 3.1 抽象レベルの相違 {#3-1-different-abstraction-levels}

- **Capability** は *cog* レベルに位置します — コンパイル単位に関する静的なアーキテクチャ上の事実。
- **Property** は*関数*レベルに位置します — 特定の関数本体および呼び出し先に関する静的な事実。
- **Context** は*呼び出し*レベルに位置します — `provide` スコープを通じて呼び出しごとに解決される動的な依存関係。

それぞれが異なるスコープにおいて意味を持ちます。これらのスコープのいずれか 1 つに単一の軸を置くと、他のスコープの情報が失われます。

### 3.2 対象読者の相違 {#3-2-different-audiences}

- Capability は**アーキテクト / 監査者**に向けたものです：「この cog は何をすることが許可されているか？」
- Property は**呼び出し元**に向けたものです：「これを呼び出したとき何を予期すべきか？」
- Context は**ランタイム / 運用者**に向けたものです：「どのプロバイダを組み込む必要があるか？」

統合された機構では、あらゆる利用者が他の利用者に向けられた情報をふるい分ける必要が生じてしまいます。

### 3.3 コストプロファイルの相違 {#3-3-different-cost-profiles}

- Capability および Property の検査は純粋にコンパイル時に行われ、ゼロコストです。
- Context の解決は実行時に行われ、プロバイダのルックアップには呼び出しあたり ~5–30 ns のコストがかかります。

Context をアーキテクチャレベル（Capability）へ昇格させると動的ディスパッチが失われ、Capability を実行時へ降格させるとコンパイル時の強制力が失われます。このコストの非対称性が分離を必然とします。

### 3.4 失敗回復の相違 {#3-4-different-failure-recoveries}

- Capability の失敗は*アーキテクチャ*上の欠陥です — cog の実際の呼び出しが宣言された `requires` ピンを超えています。
- Property の不一致は*関数契約*エラーです — `pure fn` が純粋性境界に違反しています。
- Context 解決の失敗は*配線（wiring）*エラーです — 囲むスコープが必要な依存関係を `provide` していません。

各エラーカテゴリにはそれぞれ異なる是正規律が求められます。

## 4. 協調の仕組み — 含意の連鎖 {#4-how-they-cooperate-the-implication-chain}

3 つの軸は失敗においては独立していますが、十分性においては関連しています。

```text
context     →  capability   :  using [Database] motivates pinning Read(Database) in requires
property    →  capability   :  body's {IO} / Reads(Network) / Writes(FileSystem) reflects cog I/O
capability  ↛  property     :  declaring a capability does NOT imply every function body uses it
property    ↛  context      :  body's {IO} does NOT imply context-driven DI
```

現在コンパイラが境界を検査する仕組みは次のとおりです。

- 行ベースのケイパビリティ推論（`phase_ats_v` および `verum arch query`）は、関数本体内の認識済みプリミティブ呼び出しからケイパビリティアトムを抽出し、解決済みの呼び出しおよびプロトコルの `@max_shape` 境界を通じてそれらを推移的に伝播させ、記述された `@arch_module(requires: [...])` ピンと照合します。
- `exposes` は合成時（`B.requires ⊆ A.exposes`）にピア cog へ提供するサーフェスを独立に宣言するものであり、本体に行使を許可する範囲を広げるものではありません。
- 過剰な宣言は、推論されたサーフェスが閉じている場合に `dead_rights` として別途表面化されます。明示的な `requires` ピンに対する過小な宣言が `AP-001` 昇格エラーとなります。

## 5. コンパイル時と実行時の分離 {#5-the-compile-time-runtime-split}

コンパイル時の処理は連続したフェーズで行われます。

```text
   ┌─────────────────────────────────────┐
   │  Phase 1: value type-check          │
   │  (Hindley-Milner + refinements)     │
   │                                     │
   │  → checks computational properties  │
   │  → checks context signatures (E6xx) │
   └────────────┬────────────────────────┘
                │
                ▼
   ┌─────────────────────────────────────┐
   │  Phase 2: ATS-V architectural check │
   │  (phase_ats_v: Shape + row infer)   │
   │                                     │
   │  → checks capability discipline     │
   │  → checks boundary & lifecycle pins │
   │  → checks proof-honesty inputs      │
   └────────────┬────────────────────────┘
                │
                ▼
   ┌─────────────────────────────────────┐
   │  Phase 3: anti-pattern catalog      │
   │  (46 RFC-coded checks)              │
   │                                     │
   │  → AP-001 .. AP-046                 │
   └─────────────────────────────────────┘
```

値型検査と ATS-V アーキテクチャ検査は独立したレイヤーです。46 パターンのカタログは、パース済みの `Shape`、推論されたケイパビリティサーフェス、cog 横断レジストリ、および証明誠実性入力を消費します。

実行時には、コンテキストシステムの DI *のみ*が残存します。Capability と計算特性は消去され、コンパイル時のみに存在します。

## 6. 具体的な診断インターフェース {#6-concrete-diagnostic-surfaces}

各軸は独自の診断ファミリーと安定したエラーコードを備えています。

### 6.1 Capability の診断 — `ATS-V-AP-NNN` {#6-1-capability-diagnostics-ats-v-ap-nnn}

```text
error: [ATS-V ATS-V-AP-001] CapabilityEscalation (in `payment.settlement`): Capability/ies not declared in @arch_module(requires): network
  --> src/payment.vr:42:5
   |
42 |     core.net.tcp.connect("fraud.svc:443")
   |     ^^^^^^^^^^^^^^^^^^^^ body opens outbound TCP, but cog
   |                          does not declare Network in `requires`.
   |
note: cog `payment.settlement` declares
        @arch_module(requires: [Capability.Read(ResourceTag.Database("ledger"))])
note: Suggested fix: Add to @arch_module(requires: [..., Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)])
```

### 6.2 計算特性の診断 — `E503` / `E504` {#6-2-computational-property-diagnostics-e503-e504}

```text
error<E503>: a pure function has side effects
  --> src/lib.vr:11:12
   |
11 |     pure_calc(fetch_score(user))
   |               ^^^^^^^^^^^^^^^^^ calls a function with computational
   |                                 properties {Async, IO}, excluded by `pure fn`.
```

### 6.3 Context の診断 — `E600` / `E613` {#6-3-context-diagnostics-e600-e613}

```text
error<E600>: context not provided
  --> src/main.vr:7:5
   |
7  |     fetch_score(user_id)
   |     ^^^^^^^^^^^^^^^^^^^^ requires `FraudClient` provider in scope.
   |
help: add `provide FraudClient = …;` in an enclosing scope, or
      declare `using [FraudClient]` on the enclosing function.
```

正準の用語集および `ATS-V-AP-NNN` レジストリについては、[用語集](/ja/docs/reference/glossary)および[アンチパターン概要](./anti-patterns/overview.md)を参照してください。

## 7. 実例 — 同じコードを 3 つの視点から見る {#7-worked-example-the-same-code-three-perspectives}

1 つの関数を各軸から眺めます。

```verum
@arch_module(
    requires: [Capability.Network(NetProtocol.Grpc, NetDirection.Outbound),
               Capability.Read(ResourceTag.Database("users")),
               Capability.Read(ResourceTag.Logger),
               Capability.Read(ResourceTag.Config("fraud"))],
    exposes:  [Capability.Read(ResourceTag.Database("users"))],
)
module payment.score;

public async fn score_user(uid: UserId) -> Result<FraudScore, Error>
    using [FraudClient, Logger, Config]
{
    let threshold = Config.get("fraud_threshold");
    Logger.info(f"scoring user {uid} against {threshold}");
    let raw = users_db.lookup(uid)?;
    FraudClient.score(raw).await
}
```

同じ関数をそれぞれの角度から見た結果は以下のとおりです。

| 視点 | 読み取れる情報 |
|-------|------------------|
| **アーキテクト**（Capability 軸） | この cog の `requires` ピンは、アウトバウンド gRPC、`users` データベースの読み取り、ロギング、および `fraud` 設定の読み取りを許可します。また `exposes` サーフェスはピアに対してデータベース読み取りを提供します。 |
| **呼び出し元**（Property 軸） | この関数は `{Async, Fallible, IO}` を持ちます — 中断し得て、`Err` を返す可能性があり、I/O を実行します。 |
| **運用者**（Context 軸） | 実行時、呼び出し箇所は `FraudClient`、`Logger`、および `Config` プロバイダを `provide` しなければなりません。 |

3 つの対象読者、3 つの独立した仕様が、すべて同一のコードによって担われています。3 つのいずれも、情報を失うことなく他から導出することはできません。

## 8. 直交性の実践 — 適切な軸の選択 {#8-the-orthogonality-applied-choosing-the-right-axis}

コードレビュアー向けの指針は次のとおりです。

- *「この cog はディスクに書き込んではならない。」* → **Capability** の制約。`@arch_module(requires: [...])` で表現し、`AP-001`（および `verum arch query`）による強制に委ねます。
- *「この関数は I/O を実行したり呼び出し元の状態を変更したりしてはならない。」* → **Property** の制約。関数を `pure fn` としてマークし、コンパイラが `IO`、`Async`、`Mutates`、`ReadsExternal`、`WritesExternal`、`FFI`、および `Spawns` を拒否するようにします。
- *「この呼び出しは今すぐロガーを必要とする。」* → **Context** の制約。関数上の `using [Logger]` で表現します。

粒度に一致する軸を選ぶことが重要です。Capability 制約は cog 内の*すべての*コードに適用され、Property 制約は *1 つの*関数に適用され、Context 制約は *1 回の*呼び出しに適用されます。

## 9. よくある誤解の解消 {#9-common-confusions-resolved}

### 「`using [Logger]` はすでにケイパビリティではないのか？」 {#isn-t-using-logger-already-a-capability}

いいえ。`using [Logger]` は*実行時 DI バインディング*であり、呼び出し箇所で `provide` を通じて `Logger` プロバイダが供給されなければならないことを意味します。対応するアーキテクチャ上のケイパビリティは `Capability.Read(ResourceTag.Logger)`（または `@arch_module(...)` 上の表記 `Capability.Custom("logger")` であり、`core.architecture.types.Capability` では `Capability.CustomCapability("logger")` として表現されます）であり、これは `@arch_module(...)` 内のコンパイル時アーキテクチャ許可です。両者は異なる層に存在し、異なる問いに答えます。

### 「これは代数的エフェクトそのものではないのか？」 {#aren-t-algebraic-effects-exactly-this}

Verum には代数的エフェクトは*存在しません*。計算特性システムは、ハンドラ機構を一切持たずにコンパイル時で `PropertySet`（`Pure`、`IO`、`Async`、`Fallible`、`Mutates`、`Divergent`、`Allocates`、`Deallocates`、`ReadsExternal`、`WritesExternal`、`FFI`、`Spawns`、およびリソースタグ付きの `Reads` / `Writes` / `SpawnsKind`）を追跡します。コンテキストシステムは静的な要件検査を備えた依存性注入であり、代数的エフェクトハンドラではありません。計算特性を「代数的エフェクト」と呼ぶことは、双方の機構を誤って表現することになります。

### 「なぜ cog ではなく関数にケイパビリティを付けないのか？」 {#why-not-put-capabilities-on-functions-instead-of-cogs}

関数ごとのケイパビリティ行は*推論された*ビューとして存在します（`verum arch query` は関数ごとの `functions[].atoms` および `open_over` 行変数を出力し、プロトコル境界は `@max_shape(...)` によって実装を制約します）。主要な*宣言される*ケイパビリティピンが cog レベルに置かれているのは、アーキテクチャレビューが cog 単位だからです — 監査者はすべての非公開ヘルパーに重複した注釈を保守するのではなく、モジュールと合成境界を検査します。

## 10. 相互参照 {#10-cross-references}

- [Capability プリミティブ](./primitives/capability.md) — アーキテクチャ上の許可型。
- [関数 — 純粋性と計算特性](../language/functions.md#purity-and-computational-properties) — 関数レベルの `pure fn` と `PropertySet` 検査。
- [コンテキストシステム](../language/context-system.md) — 実行時 DI 機構（`context`、`provide`、`using`）。
- [ATS-V-2 推論ファースト・アーキテクチャ](./ats-v2-direction.md) — 行ベースのケイパビリティ推論と `verum arch query`。
- [アンチパターン AP-001 CapabilityEscalation](./anti-patterns/classical.md#ap-001)。
- [アンチパターン AP-022 CapabilityLaundering](./anti-patterns/articulation.md#ap-022) — 合成チェーンを跨ぐマルチホップのケイパビリティ昇格。
- [検証 → 健全性ゲート](../verification/soundness-gates.md) — リリース横断の監査レベル検証ゲート。
