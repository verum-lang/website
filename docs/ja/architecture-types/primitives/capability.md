---
sidebar_position: 2
title: "Capability — 第一級の可能性"
description: "Capability プリミティブ：すべてのアーキテクチャ上の許可は値であり、合成を跨いで保存され、コンテキストシステムと直交する。"
slug: "/ja/docs/architecture-types/primitives/capability"
locale: "ja"
canonicalId: "architecture-types/primitives/capability"
canonicalSha256: "9e782772b3736f23"
---

# Capability — 第一級の可能性 {#capability-first-class-possibility}

**ケイパビリティ（capability）**とは第一級のアーキテクチャ上の許可であり、`Capability` 型の値として明示的に宣言され、cog の合成を跨いで保存され、コンパイル時に検査される。ケイパビリティが答えるのは*「この cog は何をしてよいか？」*という問いであり、*「この cog は実行時に何をする許可を与えられているか」*（それは[コンテキストシステム](../../language/context-system.md)の領域である）でも、*「本体が実際にどのような副作用を伴うか」*（それは[特性システム](../../language/type-properties.md)の領域である）でもない。

これら 3 つの軸の直交性については[3 つの直交する軸](../orthogonality.md)で解説している。このページでは Capability プリミティブそのものに焦点を当てる。

## 1. Capability 型 {#1-the-capability-type}

```verum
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
```

9 つのバリアントがアーキテクチャ上の許可サーフェス全体を覆う。各バリアントは、同じ種類の 2 つのケイパビリティを監査者が区別するのに十分なペイロードを持つ — `Read(File("./config"))` は `Read(File("./users"))` と区別される。

補助的なバリアント型は、各ケイパビリティの*対象（ターゲット）*を記述する。

```verum
public type ResourceTag is
    | Database(Text)
    | File(Text)
    | Memory(Text)
    | Config(Text)
    | Logger
    | Random
    | CustomResource(Text);

public type ExecTarget is
    | Ffi(Text, Text)        // (ライブラリ名, シンボル)
    | Syscall(Int)
    | Program(Text)
    | CustomTarget(Text);

public type PrivilegeRealm is
    | Admin
    | Root
    | Audit
    | CustomRealm(Text);

public type TaskLifetime is
    | ScopedToParent
    | Detached
    | Deadlined(Int);          // Unix 時間デッドライン

public type ExpirationPolicy is
    | AtUnixTime(Int)
    | AfterDuration(Int)       // 秒
    | OnEvent(Text);

public type PersistenceMedium is
    | Disk(Text)
    | DatabaseMedium(Text)
    | DistributedLog(Text);

public type NetProtocol is
    | Tcp
    | Udp
    | Unix
    | Tls
    | Quic
    | Http
    | Http2
    | Http3
    | Grpc
    | WebSocket
    | Mqtt
    | Amqp;

public type NetDirection is
    | Inbound | Outbound | Bidirectional;
```

12 個の NetProtocol バリアントは、ATS-V がアーキテクチャ層で追跡する正準のワイヤプロトコル集合を網羅する。HTTP ファミリーでは `Http`（HTTP/1.1）と `Http2` および `Http3` を区別している。これは、デプロイ済み設定に対する監査プロトコル検査がそれぞれ異なるためである — `Http2` は Rapid-Reset（CVE-2023-44487）の表面を持ち、`Http3` は QUIC トランスポート固有の考慮事項を導入し、`Http`（1.1）には独自の歴史的な CVE 帯域が存在する。`WebSocket` / `Mqtt` / `Amqp` バリアントは、方向意味論が `Bidirectional` である双方向メッセージキュー形式のプロトコルを扱う。

## 2. 2 つのスロット — `exposes` と `requires` {#2-the-two-slots-exposes-vs-requires}

cog の `Shape` は独立して記述される 2 つの制約を保持する。

- **`requires`** はコンポーネントが必要とするケイパビリティを制限する。コンパイラは推論された本体の使用状況とこの制約を比較する。明示的な要求の外にある認識された使用は `AP-001 CapabilityEscalation` となる。
- **`exposes`** は合成のために他のコンポーネントへ提供されるケイパビリティを記述する。これは本体に追加の許可を与えるものではなく、本体の使用推論だけではこの提供サーフェスは検証されない。

省略されたフィールドはそのサーフェスに対していかなる制約も課さない。明示的な空リストはそれを空であることを制約する。`foundation` や `lifecycle` などのメタデータは `requires: []` を含意しない。ケイパビリティ宣言は実行時コンテキストプロバイダをインストールするものではない。それは[コンテキストシステム](../../language/context-system.md)における `provide` と `using` の役割である。

## 3. 合成を跨ぐケイパビリティの保存 {#3-capability-conservation-across-composition}

構造的合成検査は、コンシューマの要求（`requires`）とプロバイダの公開（`exposes`）ケイパビリティを比較する。これは与えられたアーキテクチャ値を検査するものであり、実装が実際にそれらのケイパビリティを提供していること、実行時プロバイダがインストールされていること、あるいはコンポーネントの置き換えが振る舞いとリソース所有権を保存していることを単独で証明するものではない。

コンパイラのケイパビリティ推論は、解決済みの呼び出しを通じて事実を個別に伝播する。ヘルパーを非公開（private）にしても、それが必要とするケイパビリティが取り除かれるわけではない。未解決の呼び出しや開いた行（open rows）はクエリ内で可視のまま残り、不完全なグラフからそれらの不在を推論することはできない。健全な実装対応（implementation-correspondence）の主張には、選択されたコード、設定、および境界契約に対する証拠も必要となる。

## 4. エルゴノミックコンストラクタ {#4-ergonomic-constructors}

ほとんどの本番 cog は `exposes` / `requires` リストを手書きで組み立てるが、`Capability.Network(NetProtocol.Http2, NetDirection.Inbound)` を繰り返し書くのは冗長であり、意図を曇らせるほどである。標準ライブラリは、正準の Capability 値を直接生成する一連の**エルゴノミックビルダー関数（ergonomic builder functions）**を [`core.architecture.types`](https://github.com/verum-lang/verum/blob/main/core/architecture/types.vr) に同梱している。これらは糖衣構文であり、上記の正準バリアントコンストラクタもプログラムによる構築やパターンマッチのために引き続き利用できる。

### 4.1 ネットワークケイパビリティビルダー {#4-1-network-capability-builders}

| ビルダー | 等価な正準形式 | 用途 |
|---|---|---|
| `capability_http_inbound()`       | `Capability.Network(NetProtocol.Http, NetDirection.Inbound)`        | HTTP/1.1 インバウンド（レガシークライアント） |
| `capability_http2_inbound()`      | `Capability.Network(NetProtocol.Http2, NetDirection.Inbound)`       | HTTP/2 インバウンド（ブラウザ + モダン CLI） |
| `capability_http3_inbound()`      | `Capability.Network(NetProtocol.Http3, NetDirection.Inbound)`       | HTTP/3 インバウンド（QUIC） |
| `capability_http_outbound()`      | `Capability.Network(NetProtocol.Http, NetDirection.Outbound)`       | アウトバウンド HTTP（バージョン不問、抽象） |
| `capability_grpc_inbound()`       | `Capability.Network(NetProtocol.Grpc, NetDirection.Inbound)`        | gRPC サーバ |
| `capability_websocket_inbound()`  | `Capability.Network(NetProtocol.WebSocket, NetDirection.Inbound)`   | WebSocket サーバ |

### 4.2 永続化ケイパビリティビルダー {#4-2-persistence-capability-builders}

| ビルダー | 等価な正準形式 | 用途 |
|---|---|---|
| `capability_persist_database(connection_tag: Text)` | `Capability.Persist(PersistenceMedium.DatabaseMedium(connection_tag))` | SQL 接続（例：`"postgres"`, `"mysql/main"`） |
| `capability_persist_disk(path: Text)`               | `Capability.Persist(PersistenceMedium.Disk(path))`                     | ファイルシステム / オブジェクトストア URI（例：`"s3://bucket/prefix/"`） |
| `capability_persist_log(topic: Text)`               | `Capability.Persist(PersistenceMedium.DistributedLog(topic))`          | Kafka / NATS / Redis-Streams トピック |

### 4.3 Spawn ケイパビリティビルダー {#4-3-spawn-capability-builders}

| ビルダー | 等価な正準形式 | 用途 |
|---|---|---|
| `capability_spawn_structured()`                                  | `Capability.Spawn(TaskLifetime.ScopedToParent)`                  | 構造化並行性スポーン（正準デフォルト） |
| `capability_spawn_detached()`                                    | `Capability.Spawn(TaskLifetime.Detached)`                        | 運用者制御のシャットダウンを伴う長期稼働デーモン |
| `capability_spawn_deadlined(d: &Duration)`                       | `Capability.Spawn(TaskLifetime.Deadlined(d.as_millis()))`         | 明示的デッドライン付きワーカー |

### 4.4 時間制限ケイパビリティビルダー {#4-4-time-bound-capability-builders}

| ビルダー | 等価な正準形式 | 用途 |
|---|---|---|
| `capability_time_bounded(d: &Duration)` | `Capability.TimeBound(expiration_after_duration(d))` | 型付き期間の後に期限切れとなるケイパビリティ（セッション、署名付き URL リース） |
| `expiration_after_duration(d: &Duration)` | `ExpirationPolicy.AfterDuration(d.as_millis())` | `Capability.TimeBound(...)` と直接使用するための基盤 ExpirationPolicy 形式 |
| `expiration_at_seconds(unix_seconds: Int)` | `ExpirationPolicy.AtUnixTime(unix_seconds)` | 絶対デッドライン用の基盤 ExpirationPolicy 形式 |

### 4.5 イディオマティック記述と正準記述の比較 {#4-5-idiomatic-vs-canonical-comparison}

**正準**バリアントコンストラクタを用いたレジストリハンドラの宣言：

```verum
@arch_module(
    exposes: [
        Capability.Network(NetProtocol.Http2, NetDirection.Inbound),
        Capability.Network(NetProtocol.Http,  NetDirection.Outbound),
        Capability.Persist(PersistenceMedium.DatabaseMedium("postgres")),
        Capability.Persist(PersistenceMedium.Disk("s3://verum-registry-prod/")),
        Capability.Spawn(TaskLifetime.ScopedToParent),
        Capability.TimeBound(ExpirationPolicy.AfterDuration(3_600_000)),
    ],
)
module verum_registry.root;
```

**エルゴノミックビルダー**を用いた同じ宣言（イディオマティック）：

```verum
@arch_module(
    exposes: [
        capability_http2_inbound(),
        capability_http_outbound(),
        capability_persist_database("postgres".to_text()),
        capability_persist_disk("s3://verum-registry-prod/".to_text()),
        capability_spawn_structured(),
        capability_time_bounded(&Duration.from_hours(1)),
    ],
)
module verum_registry.root;
```

2 つの等価な表面構文は、コンパイル後の `Shape` が同一になる。監査ゲート、カーネルパーサ、およびピンテストはこれら 2 つの形式を区別しない — どちらも同じ Capability バリアント値へと降格される。cog の作成者は、高頻度のケース（HTTP、データベース、spawn、時間制限）ではエルゴノミックビルダーを使用し、珍しいプロトコル／方向の組み合わせやプログラム生成のために正準バリアントコンストラクタを取っておくことが推奨される。

### 4.6 正準バリアントを直接使うべき場面 {#4-6-when-to-use-canonical-variants-directly}

エルゴノミックビルダーは高頻度のケースを網羅する。次の 3 つの状況では正準形式が求められる。

1. **パターンマッチ**：`exposes` アームを走査する監査バンドルのコンシューマは、`Capability.Read(...)` / `Capability.Network(...)` などに対して `match` しなければならない — そこにビルダーは関与しない。
2. **プログラムによる構築**：実行時にケイパビリティを合成するコード（テストフィクスチャ、監査バンドルのリプレイ）では、明確さのために明示的なコンストラクタが好まれる場合がある。
3. **非一般的な形状**：`Capability.Network(NetProtocol.Mqtt, NetDirection.Bidirectional)` にはビルダーが存在しない — メッセージキュープロトコルは使用頻度が低いため、正準形式が唯一のパスとなる。

ピン規律（[cross-side-pin](../cross-side-pin.md)）は、すべてのビルダーが安定したシグネチャで存在し、文書化された正準形式を返すことを検証する。新しいビルダーを追加する際は、連動してピンを更新する必要がある。

## 5. mount からのケイパビリティ推論 {#5-capability-inference-from-mounts}

Verum のコンパイラはインポートグラフから必要なケイパビリティを*推論*できる。`core.io.fs` をマウントする cog は、`core.io.fs` の公開ケイパビリティがそれをインポートするすべてのモジュールに流入するため、自動的に `Capability.Read(ResourceTag.File("**"))` を要求として取得する。

この推論は保守的である — 推論されたケイパビリティは cog の実効的な `requires` リストに追加されるが、cog の*宣言された* `requires` と `exposes` が引き続き権威を持つ。推論された要求が cog の宣言を超えている場合、推論エンジンはヒントを発出する。

```text
hint[ATS-V-INFER-CAP-001]: cog `app.avatar_store` mounts
  `core.io.fs` which exposes `Read(File("**"))`. Consider
  declaring this in `requires` to make the dependency
  explicit.
```

このヒントは情報提供であり、(a) ケイパビリティを明示的に列挙するか、あるいは (b) そのマウントを、Shape がケイパビリティをカプセル化するプライベートなサブ cog の内部に閉じ込めることで抑制できる。

## 6. `consumes` フィールド {#6-the-consumes-field}

`exposes` と `requires` に隣接して `Shape.consumes` フィールドがある。

```verum
public consumes: List<Text>,    // 消費される（CONSUMED）リソースタグ
```

`requires` がランタイムの提供すべきケイパビリティ（典型的には*再生可能*なもの：Logger は呼び出しを跨いで持続する）を列挙するのに対し、`consumes` は*消費される*ケイパビリティを列挙する。`"randomness/4 bytes"` を消費する cog は、ランタイムのエントロピープールから一度限りの引き出しを行っている。アーキテクチャ型システムはこの引き出しを追跡するため、監査者はインポートグラフを走査することでプログラムの総乱数予算を計算できる。

`consumes` の文字列は前方拡張性のために自由形式となっている。正準の語彙は以下の通りである。

| タグ | 意味 |
|---|---|
| `"randomness/N"` | N バイトの暗号学的乱数 |
| `"clock/monotonic"` | 単調増加クロックの 1 回の読み取り |
| `"deadline/N seconds"` | 親タスクのデッドライン予算のうち N 秒 |
| `"file_descriptor/N"` | N 個のファイル記述子の割り当て |
| `"network_socket/N"` | N 個のネットワークソケット |

## 7. Capability・Property・Context：直交性 {#7-capability-property-context-the-orthogonality}

よくある誤解に、「ケイパビリティとは副作用をアーキテクチャ的に書き下したものと同じだ」というものがある。そうではない。これら 3 つの概念は*直交*しており、異なる役割を担う。

| 軸 | 存在する場所 | 検査タイミング | コスト |
|---|---|---|---|
| **Capability** | `@arch_module(exposes: [...])` | コンパイル時アーキテクチャ検査 | 0 ns |
| **Property** | `fn f(...) -> T {...}` が `PropertySet`（Pure / IO / Async / Fallible / Mutates）を保持 | コンパイル時関数型検査 | 0 ns |
| **Context** | `fn` 上の `using [Database, Logger]` 句 | コンパイル時 DI シグネチャ、実行時ルックアップ | ~5–30 ns ルックアップ |

1 つの関数は同時に次の 3 つを持つことができる。

- アーキテクチャ上 `Capability.Network(Grpc, Outbound)` を*公開（expose）*する（cog がアウトバウンド gRPC 呼び出しを行う権利を持つ）。
- 特性 `{Async, Fallible, IO}` を持つ（本体が実際に失敗する可能性のある非同期 I/O を実行する）。
- コンテキスト `using [Logger, MetricsSink]` を要求する（ランタイムがこれらのプロバイダを提供しなければならない）。

3 つの軸はそれぞれ異なる側面をカバーする。

- 本体がネットワーク I/O を*行う*にもかかわらず、cog が `Network` を公開していない関数は `AP-001 CapabilityEscalation` となる。
- `{Pure}` を持つにもかかわらず本体が実際に I/O を行う関数は特性型エラーとなる（ATS-V ではなく値型検査器によって捕捉される）。
- `using [Logger]` を持つにもかかわらず呼び出し箇所が Logger を `provide` していない関数はコンテキスト解決エラーとなる（ATS-V ではなくコンテキストシステムによって捕捉される）。

詳細な議論については[3 つの直交する軸](../orthogonality.md)を参照のこと。

## 8. 部分構造数量（Substructural quantity） {#8-substructural-quantity}

ケイパビリティの「線形性」— すなわち 1 回だけ使用できるか、複数回使用できるか、あるいは決して複製できないか — は `Capability` バリアントの内部では表現*されない*。Verum はすでに `@quantity(0|1|omega)` を通じて束縛に対する部分構造論理（substructural-logic）の規律を備えている。

| 数量（Quantity） | 意味 |
|---|---|
| `0` | 束縛は未使用でもよい（関連論理） |
| `1` | 束縛は厳密に 1 回だけ使用しなければならない（線形） |
| `omega` | 束縛は自由に使用できる（非制限） |

ケイパビリティの*束縛*（実行時にケイパビリティを保持する値）は、それを囲む束縛形式の数量規律を継承する。線形ケイパビリティ（厳密に 1 回だけ行使できるもの）は `@quantity(1)` のもとで束縛される。ケイパビリティ*型*自体は変更されない。

この分解により `Capability` は小さく保たれ（9 バリアント）、線形性は既存の部分構造構文に委譲される。ATS-V は新たな数量機構を一切導入しない。

## 9. Capability とコンテキストシステム — 両者の橋渡し {#9-capability-and-the-context-system-bridging-the-two}

コンテキストシステム（`using [Database, Logger]`）は Verum の実行時 DI 機構であり、Capability プリミティブは Verum のコンパイル時アーキテクチャ機構である。両者は一方向の変換規則を介して協調する。

```text
context  →  capability    : every context entry implies a Read(<resource>) capability
capability ↛ context       : a capability does NOT imply a context (over-declaration is fine)
```

`using [Database, Logger]` と宣言された関数は、それを囲む cog において少なくとも以下を列挙しなければならない。

- Database に対する `Capability.Read(ResourceTag.Database(name))`
- Logger に対する `Capability.Read(ResourceTag.Logger)`

cog の `exposes` リストにこれらのいずれかが欠けている場合、型検査器は cog 宣言箇所だけでなく、*そのコンテキストを使用する呼び出し箇所*で CapabilityEscalation 診断を発出する。これにより診断メッセージが違反コードを正確に指し示すことが保証される。

## 10. カスタムケイパビリティ {#10-custom-capabilities}

正準セットを超えるケイパビリティタグを必要とするコードベースでは `Capability.CustomCapability(Text)` を使用する。テキストは自由形式であり、正準バリアントとまったく同様にケイパビリティ保存に関与する。規約として、カスタムタグには cog の名前空間をプレフィックスとして付ける（例：`"my_app/admin_console"`）。

カスタムケイパビリティは、監査ゲートがそれらを解釈する方法を知らないという意味で第二級である。カスタムケイパビリティは `verum audit --arch-discharges` レポートにそのまま（verbatim）出力され、その意味を理解するのは監査者の責任となる。

## 11. 実例 — ケイパビリティフロー {#11-worked-example-capability-flow}

3 つの cog からなるスタックを考える。

```text
   app.web_handler  ─────► app.avatar_store  ─────►  storage.s3_client
   (HTTP boundary)         (Avatar logic)            (S3 wire calls)
```

アーキテクチャ形状は次の通りである。

```verum
@arch_module(
    exposes: [Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)],
)
module storage.s3_client;

@arch_module(
    exposes:       [Capability.Read(ResourceTag.Database("user_avatars")),
                    Capability.Write(ResourceTag.Database("user_avatars"))],
    composes_with: ["storage.s3_client"],
    // 注意：Network を公開しない — s3_client をカプセル化する
)
module app.avatar_store;

@arch_module(
    exposes:       [Capability.Network(NetProtocol.Http, NetDirection.Inbound)],
    composes_with: ["app.avatar_store"],
)
module app.web_handler;
```

型検査器が確認する内容は以下の通りである。

1. `storage.s3_client` はアウトバウンド TCP を公開する。✓
2. `app.avatar_store` は `s3_client` をインポートしており、推移的にアウトバウンド TCP を取り込むが、`avatar_store` はアウトバウンド Network を公開し*ない*。したがって本体は、公開インターフェースが `Avatar` 値のみを扱う関数の背後にネットワーク呼び出しを*カプセル化*しなければならない。コンパイラは cog 本体を走査し、いずれかのパブリック関数がネットワーク型（TcpStream、GrpcChannel など）を返したり受け取ったりしている場合、`AP-001 CapabilityEscalation` を発火させる。
3. `app.web_handler` はインバウンド HTTP を公開し、`avatar_store` と合成される。web_handler の公開サーフェスは HTTP であり、背後の S3 呼び出しは見え*ない*。✓

この合成はアーキテクチャ層において適切に型付けされている。監査者は関数本体を一切読むことなく、3 つの Shape を読むだけでアーキテクチャ上の意図を読み取ることができる。

## 12. ケイパビリティとセキュリティ境界 {#12-capability-and-security-boundaries}

ATS-V ケイパビリティは*アーキテクチャ上*の規律であり、サンドボックスではない。これらは監査者に*プログラムが何をしてよいか*を伝えるものであり、それ自体で悪意ある cog がシステムコール層に到達するのを防ぐわけではない。実行時サンドボックス化については、同じケイパビリティ語彙のもとで実行時ラベルフロー制御を実装する [security/regions](../../stdlib/security/regions.md) および [security/labels](../../stdlib/security/labels.md) を参照のこと。

アーキテクチャケイパビリティと実行時リージョンは協調する。`Capability.Network(Tcp, Outbound)` を宣言し、実行時にネットワークアクセスを剥奪するリージョン内で実行される cog は、アーキテクチャ的には型適格であるが、実行時チェックに*確実に*引っかかる。これら 2 つの層は独立した品質ゲートである。

## 13. 相互参照 {#13-cross-references}

- [3 つの直交する軸](../orthogonality.md) — Capability / Property / Context。
- [Boundary](./boundary.md) — cog エッジを横断するもの。
- [Shape](./shape.md) — 集約キャリア。
- [アンチパターン AP-001 CapabilityEscalation](../anti-patterns/classical.md#ap-001)
- [アンチパターン AP-022 CapabilityLaundering](../anti-patterns/articulation.md#ap-022)
- [コンテキストシステム](../../language/context-system.md) — ケイパビリティをプロバイダとして公開する実行時 DI 機構。
- [型特性（Type properties）](../../language/type-properties.md) — 関数レベルの計算特性システム。
- [セキュリティケイパビリティ](../../stdlib/security/capabilities.md) — 実行時ラベルフロー強制。
