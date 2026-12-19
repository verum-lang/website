---
sidebar_position: 10
title: "3 つの直交する軸 — Capability・Property・Context"
description: "Verum がなぜ 3 つの独立した静的追跡の次元を持つのか、それぞれが何を追跡するのか、そしてそれらを統合することがなぜカテゴリー錯誤なのかを解説する。"
slug: "/ja/docs/architecture-types/orthogonality"
locale: "ja"
canonicalId: "architecture-types/orthogonality"
canonicalSha256: "4ae8917a2aee52c0"
---

# 3 つの直交する軸 — Capability・Property・Context {#three-orthogonal-axes-capability-property-context}

Verum についてよくある誤解に、*「ケイパビリティ、計算特性（Property）、コンテキストシステムはどれも関数が何をするかを記述しているのだから、要するに 3 通りの構文で同じものを書いているだけではないか？」*というものがある。実際にはそうではない。これら 3 つは**直交**しており、それぞれ異なる側面を追跡し、異なるフェーズで動作し、異なるコストを伴い、異なる理由で失敗する。これらを混同することはカテゴリー錯誤であり、コードベースの仕様を微妙に不十分なまま放置する原因となる。

このページでは、Verum がなぜこれら 3 つを区別し続けるのか、どのように協調するのか、そして他では捉えられないどのような種類のバグをそれぞれが検出するのかを実例とともに説明する。

## 1. 3 つの軸の概要 {#1-the-three-axes-at-a-glance}

| 軸 | 存在する場所 | 追跡対象 | フェーズ | コスト | 失敗モード |
|---|---|---|---|---|---|
| **Capability** | `@arch_module(exposes: [...], requires: [...])` | cog が行うことを*許可*されている操作 | コンパイル時アーキテクチャ検査 | 0 ns | `AP-001 CapabilityEscalation` — 本体が必要とする X が明示的な要求制約を超えている |
| **Property** | 関数型が保持する `PropertySet` | 関数の*本体*が実際に行う計算 | コンパイル時関数型検査 | 0 ns | 特性システムの不一致 — `{Pure}` 関数が `{IO}` 関数を呼び出している |
| **Context** | `fn` 上の `using [Database, Logger]` 句 | ランタイムが*その場で*注入すべきプロバイダ | コンパイル時 DI シグネチャ、実行時ルックアップ | ~5–30 ns | `unresolved_provider` — 呼び出し箇所に `provide` ブロックが欠落している |

3 つの軸、3 つのフェーズ、3 つの失敗サーフェス — これらが選ばれているのは、レビュアーが関数に対して投げかける 3 つの異なる*工学的問い*に対応しているからである。

- *「システムのこの領域でこれは許可されているか？」* — Capability。
- *「この関数は実際に何を計算するか？」* — Property。
- *「この関数は呼び出しの瞬間に何を必要とするか？」* — Context。

単一の機構では、少なくとも 2 つの側面で精度を失わずに 3 つすべてに答えることはできない。

## 2. 直交性の実証 {#2-the-orthogonality-demonstrated}

3 つの軸の異なる組み合わせを持つ 4 つの関数を考える。

### 2.1 純粋な算術 — 3 つとも不要 {#2-1-pure-arithmetic-none-of-the-three}

```verum
fn square(x: Int) -> Int { x * x }
```

- **Capability:** なし — 純粋計算。
- **Property:** `{Pure}` — 副作用なし。
- **Context:** なし — プロバイダ不要。

最も単純な関数である。3 つの軸すべてがゼロにある。型検査器はそれぞれを個別に確認し、いずれかが他を含意することはない。

### 2.2 ロギング — Property + Context、Capability なし {#2-2-logging-property-context-no-capability}

```verum
fn log_result(x: Int) -> Int
    using [Logger]
{
    Logger.info(f"got {x}");
    x
}
```

- **Capability:** *cog* は自身の `requires` に `Capability.Read(ResourceTag.Logger)` を宣言しなければならない。関数自体は新しいケイパビリティを導入しない。
- **Property:** `{IO}` — 本体は Logger 経由で I/O を実行する。
- **Context:** `using [Logger]` — ランタイムは Logger プロバイダを注入しなければならない。

コンテキストを*使用する*関数は、cog レベルで対応するケイパビリティを暗黙的に*要求する*。一方、計算特性を持つ関数が必ずしもコンテキストを必要とするわけではない（たとえば、コンテキストプロバイダを介さずに直接ファイルシステムコールを行うことで生じる `{IO}` など）。

### 2.3 直接ファイル書き込み — Capability + Property、Context なし {#2-3-direct-file-write-capability-property-no-context}

```verum
mount core.io.file.write_bytes;
mount core.io.protocols.IoResult;

fn dump_to_disk(data: &[Byte]) -> IoResult<()> {
    write_bytes(&"/tmp/dump", data)
}
```

- **Capability:** cog は `Capability.Write(ResourceTag.File("/tmp/dump"))` を公開（expose）しなければならない。
- **Property:** `{IO, Fallible}` — 本体は失敗する可能性のあるファイル I/O を実行する。
- **Context:** なし — `write_bytes` は `core.io.file` 内の自由関数であり、プロバイダから取得されるケイパビリティではない。

ここでは Capability と Property は連動して動くが、Context は動かない。この関数はシステムコールに到達するステートレスな層を通じてファイルにアクセスするため、実行時コンテキストは空である。

### 2.4 3 つすべて — gRPC 送信 + DI + Property {#2-4-the-full-triple-grpc-outbound-di-property}

```verum
fn fetch_score(user: UserId) -> Result<FraudScore, Error>
    using [FraudClient, Logger, Tracer]
{
    let span = Tracer.start_span("fetch_score");
    Logger.info(f"checking user {user}");
    let result = FraudClient.score(user);
    Tracer.end_span(span);
    result
}
```

- **Capability:** cog は `Capability.Network(NetProtocol.Grpc, NetDirection.Outbound)` を公開し（FraudClient がアウトバウンド gRPC 通信を行うため）、`Capability.Read(ResourceTag.Logger)` と `Read(Tracer)` を要求する。
- **Property:** `{Async, Fallible, IO}`。
- **Context:** `using [FraudClient, Logger, Tracer]`。

3 つの軸すべてが非自明であり、それぞれが異なる種類のバグを捕捉する。

- *Capability* が捕捉するバグ：cog がアウトバウンド gRPC 通信を行わ*ない*と主張しているにもかかわらず、本体が FraudClient を呼び出している — `AP-001`。
- *Property* が捕捉するバグ：`{Pure}` と宣言された呼び出し元関数が `fetch_score` を呼び出している — 特性システムのエラー。
- *Context* が捕捉するバグ：呼び出し箇所で FraudClient を `provide` していない — 実行時 DI エラー。

いずれか 1 つの軸を取り除くと、これらのバグクラスのいずれかが静かにすり抜けることになる。

## 3. なぜ統合しないのか {#3-why-not-unify-them}

「冗長に見えるので 3 つすべてを 1 つの機構にまとめよう」というのは自然な設計上の発想である。しかし、それに反対する理由は以下の通りである。

### 3.1 抽象レベルの相違 {#3-1-different-abstraction-levels}

- **Capability** は *cog* レベルに位置する — コンパイル単位に関する静的なアーキテクチャ上の事実。
- **Property** は*関数*レベルに位置する — 特定の関数本体に関する静的な事実。
- **Context** は*呼び出し*レベルに位置する — 呼び出しごとに解決される動的な依存関係。

それぞれが異なるスコープにおいて意味を持つ。これらのスコープのいずれか 1 つに単一の軸を置くと、他のスコープの情報が失われる。

### 3.2 対象読者の相違 {#3-2-different-audiences}

- Capability は**アーキテクト / 監査者**に向けたものである：「この cog は何をすることが許可されているか？」
- Property は**呼び出し元**に向けたものである：「これを呼び出したとき何を予期すべきか？」
- Context は**ランタイム / 運用者**に向けたものである：「どのプロバイダを組み込む必要があるか？」

統合された機構では、あらゆる利用者が他の利用者に向けられた情報をふるい分ける必要が生じてしまう。

### 3.3 コストプロファイルの相違 {#3-3-different-cost-profiles}

- Capability および Property の検査は純粋にコンパイル時に行われ、ゼロコストである。
- Context の解決は実行時に行われ、プロバイダのルックアップには呼び出しあたり ~5–30 ns のコストがかかる。

Context をアーキテクチャレベル（Capability）へ昇格させると動的ディスパッチが失われ、Capability を実行時へ降格させるとコンパイル時の強制力が失われる。このコストの非対称性が分離を必然とする。

### 3.4 失敗回復の相違 {#3-4-different-failure-recoveries}

- Capability の失敗は*アーキテクチャ*エラーである — コードはレビューを通過せず、コンパイルも通らない。
- Property の不一致は*型*エラーである — 呼び出し元の前提が誤っている。
- Context 解決の失敗は*デプロイメント*エラーである — バイナリ自体は正しいが、ランタイムの構成が誤っている。

各エラーカテゴリにはそれぞれ異なる是正規律が求められる。

## 4. 協調の仕組み — 含意の連鎖 {#4-how-they-cooperate-the-implication-chain}

3 つの軸は失敗においては独立しているが、十分性においては関連している。

```text
context     →  capability   :  using [Database] implies cog requires Read(Database)
property    →  capability   :  body's {IO} property implies cog touches some I/O resource
capability  ↛  property     :  exposing a capability does NOT imply the body uses it
property    ↛  context      :  body's {IO} does NOT imply context-driven I/O
```

コンパイラはこの含意関係を活用する。

- `using [Database]` と宣言された関数は、その cog の実効的な `requires` リストに自動的に寄与する。cog の*宣言された* `requires` に `Read(Database)` が欠けている場合、ヒントが発出される。
- 本体が `{Network}` 特性を持つ関数（計算特性型検査器によって捕捉される）は、ネットワーク操作がアウトバウンドである場合、cog の `exposes` に自動的に寄与する。

これらの含意は保守的である — 過剰な宣言は許容され、過小な宣言がエラーとなる。

## 5. コンパイル時と実行時の分離 {#5-the-compile-time-runtime-split}

コンパイル時の処理は 3 つの連続したフェーズで行われる。

```text
   ┌─────────────────────────────────────┐
   │  Phase 1: value type-check          │
   │  (Hindley-Milner + refinements)     │
   │                                     │
   │  → checks property mismatches       │
   │  → checks context resolution sigs   │
   └────────────┬────────────────────────┘
                │
                ▼
   ┌─────────────────────────────────────┐
   │  Phase 2: ATS-V architectural check │
   │  (Shape against body)               │
   │                                     │
   │  → checks capability discipline     │
   │  → checks boundary preservation     │
   │  → checks lifecycle ordering        │
   └────────────┬────────────────────────┘
                │
                ▼
   ┌─────────────────────────────────────┐
   │  Phase 3: anti-pattern catalog      │
   │  (32 RFC-coded checks)              │
   │                                     │
   │  → AP-001 .. AP-032                 │
   └─────────────────────────────────────┘
```

Phase 1 と Phase 2 は独立している — Property/Context の検査はアーキテクチャ検査を参照せず、その逆も同様である。Phase 3 は両者の出力を消費する。

実行時には、コンテキストシステムの DI のみが残存する。Capability と Property は消去され、コンパイル時のみに存在する。

## 6. 具体的な診断インターフェース {#6-concrete-diagnostic-surfaces}

各軸は独自の診断ファミリーを持ち、安定したエラーコードと逆リンク URL を備えている。

### 6.1 Capability の診断 — `ATS-V-AP-NNN` {#6-1-capability-diagnostics-ats-v-ap-nnn}

```text
error[ATS-V-AP-001]: capability escalation
  --> src/payment.vr:42:5
   |
42 |     net.tcp.connect("fraud.svc:443")
   |     ^^^^^^^^^^^^^^^ body opens outbound TCP, but cog
   |                     does not expose Network capability.
   |
note: cog `payment.settlement` declares
        @arch_module(exposes: [Capability.Read(Database("ledger"))])
note: this body requires Capability.Network(Tcp, Outbound)
help: add `Capability.Network(Tcp, Outbound)` to `exposes`,
      or move the network call into a child cog whose Shape
      encapsulates the capability.
```

### 6.2 Property の診断 — `VERUM-TYPE-PROP-NNN` {#6-2-property-diagnostics-verum-type-prop-nnn}

```text
error[VERUM-TYPE-PROP-002]: property mismatch
  --> src/lib.vr:11:12
   |
11 |     pure_calc(fetch_score(user))
   |               ^^^^^^^^^^^^^^^^^ this expression has
   |                                 properties {Async, IO},
   |                                 but `pure_calc` requires
   |                                 properties {Pure}.
```

### 6.3 Context の診断 — `VERUM-CTX-NNN` {#6-3-context-diagnostics-verum-ctx-nnn}

```text
error[VERUM-CTX-003]: unresolved provider
  --> src/main.vr:7:5
   |
7  |     fetch_score(user_id)
   |     ^^^^^^^^^^^^^^^^^^^ requires `FraudClient` provider.
   |
help: add a `provide { FraudClient = …; }` block at the
      enclosing scope, or wire FraudClient into the
      application's root context.
```

これら 3 つの診断ファミリーはバージョン間で安定しており、[リファレンス → 診断レジストリ](/ja/docs/reference/glossary) に索引付けされている。

## 7. 実例 — 同じコードを 3 つの視点から見る {#7-worked-example-the-same-code-three-perspectives}

1 つの関数を各軸から眺める。

```verum
@arch_module(
    exposes:  [Capability.Network(Grpc, Outbound),
               Capability.Read(ResourceTag.Database("users"))],
    requires: [Capability.Read(ResourceTag.Logger),
               Capability.Read(ResourceTag.Clock)],
)
module payment.score;

public fn score_user(uid: UserId) -> Result<FraudScore, Error>
    using [FraudClient, Logger, Clock]
{
    let now = Clock.now();
    Logger.info(f"scoring user {uid} at {now}");
    let raw = users_db.lookup(uid)?;
    FraudClient.score(raw)
}
```

同じ関数をそれぞれの角度から見た結果は以下の通りである。

| 視点 | 読み取れる情報 |
|---|---|
| **アーキテクト**（Capability 軸） | この cog はアウトバウンド gRPC 通信を行い、`users` データベースを読み取る。周囲のシステムから Logger と Clock を必要とする。 |
| **呼び出し元**（Property 軸） | この関数は `{Async, Fallible, IO}` である — 中断し得て、失敗する可能性があり、I/O を実行する。 |
| **運用者**（Context 軸） | 実行時、呼び出し箇所は FraudClient、Logger、および Clock を `provide` しなければならない。 |

3 つの対象読者、3 つの独立した仕様が、すべて同一のコードによって担われている。3 つのいずれも、情報を失うことなく他から導出することはできない。

## 8. 直交性の実践 — 適切な軸の選択 {#8-the-orthogonality-applied-choosing-the-right-axis}

コードレビュアー向けの指針は次の通りである。

- *「この cog はディスクに書き込んではならない。」* → **Capability** の制約。`@arch_module(exposes: [...])` で表現し、AP-001 による強制に委ねる。
- *「この関数はブロックしてはならない。」* → **Property** の制約。関数の `PropertySet` を通じて表現する（たとえばホットループ内で `{IO}` を拒否する）。
- *「この呼び出しは今すぐロガーを必要とする。」* → **Context** の制約。関数上の `using [Logger]` で表現する。

粒度に一致する軸を選ぶことが重要である。Capability 制約は cog 内の*すべての*コードに適用され、Property 制約は *1 つの*関数に適用され、Context 制約は *1 回の*呼び出しに適用される。

## 9. よくある誤解の解消 {#9-common-confusions-resolved}

### 「`using [Logger]` はすでにケイパビリティではないのか？」 {#isn-t-using-logger-already-a-capability}

違う。`using [Logger]` は*実行時 DI バインディング*であり、呼び出し箇所でロガー値が利用可能でなければならないことを意味する。対応するケイパビリティは `Capability.Read(ResourceTag.Logger)` であり、これはアーキテクチャ上の許可である。`using [Logger]` を持つ関数は cog がそのケイパビリティを要求しなければならないことを*含意*し（コンパイラがこれを強制する）、しかし両者は異なる層に存在する。

### 「これは代数的エフェクトそのものではないのか？」 {#aren-t-algebraic-effects-exactly-this}

Verum には Koka のような意味での代数的エフェクトは*存在しない*。計算特性システムは*非代数的*なエフェクトトラッカーであり、関数型に `PropertySet` のタグを付けるものの、ハンドラ機構は提供しない。コンテキストシステムはエフェクトシステムでは*まったくなく*、ケイパビリティ型付けを備えた依存性注入である。「計算特性（properties）」を「エフェクト」と混同することは、Verum 特有のカテゴリー錯誤である。

### 「なぜ cog ではなく関数にケイパビリティを付けないのか？」 {#why-not-put-capabilities-on-functions-instead-of-cogs}

関数ごとのケイパビリティは推論されたビューとして存在する（計算特性システムが関数本体の動作を追跡する）。*宣言される*ケイパビリティが cog レベルに置かれているのは、アーキテクチャレビューが cog 単位だからである — 監査者が関心を持つのは*関数*ではなく*モジュール*である。関数ごとのケイパビリティ宣言は、精度を高めることなく注釈の負担を 100 倍に増やしてしまう。

## 10. 相互参照 {#10-cross-references}

- [Capability プリミティブ](./primitives/capability.md) — アーキテクチャ上の許可型。
- [型特性（Type properties）](../language/type-properties.md) — 関数レベルのエフェクトトラッカー。
- [コンテキストシステム](../language/context-system.md) — 実行時 DI 機構。
- [アンチパターン AP-001 CapabilityEscalation](./anti-patterns/classical.md#ap-001)。
- [アンチパターン AP-022 CapabilityLaundering](./anti-patterns/articulation.md#ap-022) — 境界で同じ軸が悪用されるケース。
- [検証 → 健全性ゲート](../verification/soundness-gates.md) — リリース間で 3 つの軸が独立したままであることの監査レベルの確認。
