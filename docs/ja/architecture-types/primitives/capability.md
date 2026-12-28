---
sidebar_position: 2
title: "Capability — 第一級の可能性"
description: "Capability プリミティブ：すべてのアーキテクチャ上の許可は値であり、合成を跨いで保存され、コンテキストシステムと直交します。"
slug: "/ja/docs/architecture-types/primitives/capability"
locale: "ja"
canonicalId: "architecture-types/primitives/capability"
canonicalSha256: "1291fcbbf6bd40f0"
---

# Capability — 第一級の可能性 {#capability-first-class-possibility}

**ケイパビリティ（capability）**とは第一級のアーキテクチャ上の許可であり、`Capability` 型の値として明示的に宣言され、cog の合成を跨いで保存され、コンパイル時に検査されます。ケイパビリティが答えるのは*「この cog は何をしてよいか？」*という問いであり、*「実行時にどのプロバイダを配線しなければならないか」*（それは[コンテキストシステム](../../language/context-system.md)の領域です）でも、*「本体がどのような計算特性を持っているか」*（それは[計算特性](../../language/functions.md#purity-and-computational-properties)の領域です）でもありません。

これら 3 つの軸の直交性については[3 つの直交する軸](../orthogonality.md)で解説しています。本ページでは Capability プリミティブそのものに焦点を当てます。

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

9 つのバリアントがアーキテクチャ上の許可サーフェス全体を覆います。各バリアントは、同じ種類の 2 つのケイパビリティを監査者が区別するのに十分なペイロードを持ちます — `Read(File("./config"))` は `Read(File("./users"))` と区別されます。

補助的なバリアント型は、各ケイパビリティの*対象（ターゲット）*を記述します。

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
    | Deadlined(Int);        // ミリ秒単位のデッドライン期間

public type ExpirationPolicy is
    | AtUnixTime(Int)        // Unix エポック秒
    | AfterDuration(Int)     // ミリ秒単位の期間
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

12 個の `NetProtocol` バリアントは、ATS-V がアーキテクチャ層で追跡する正準のワイヤプロトコル集合を網羅します。HTTP ファミリーでは `Http`（HTTP/1.x）と `Http2` および `Http3` を区別しています。これは、デプロイ済み設定に対する監査検査がそれぞれ異なるためです — `Http2` は Rapid-Reset（CVE-2023-44487）の表面を持ち、`Http3` は QUIC トランスポート固有の考慮事項を導入し、`Http`（1.x）には独自の運用プロファイルが存在します。`WebSocket`、`Mqtt`、および `Amqp` バリアントは、方向意味論が通常 `Bidirectional` となる双方向メッセージキュー形式のプロトコルを扱います。

## 2. 2 つのスロット — `exposes` と `requires` {#2-the-two-slots-exposes-vs-requires}

cog の `Shape` は独立して記述される 2 つの制約を保持します。

- **`requires`** はコンポーネントが必要とするケイパビリティを制限します。コンパイラは推論された本体の使用状況とこの制約を比較します。明示的な要求の外にある認識された使用は `AP-001 CapabilityEscalation` となります。
- **`exposes`** は合成のために他のコンポーネントへ提供されるケイパビリティを記述します。これは本体に追加の許可を与えるものではなく、本体の使用推論だけではこの提供サーフェスは検証されません。

省略されたフィールドはそのサーフェスに対していかなる制約も課しません。明示的な空リストはそれを空であることに制約します。`foundation` や `lifecycle` などのメタデータは `requires: []` を含意しません。ケイパビリティ宣言は実行時コンテキストプロバイダをインストールするものではありません。それは[コンテキストシステム](../../language/context-system.md)における `provide` と `using` の役割です。

## 3. 合成を跨ぐケイパビリティの保存 {#3-capability-conservation-across-composition}

構造的合成検査は、コンシューマの要求（`requires`）とプロバイダの公開（`exposes`）ケイパビリティを比較します。これは与えられたアーキテクチャ値を検査するものであり、実装が実際にそれらのケイパビリティを提供していること、実行時プロバイダがインストールされていること、あるいはコンポーネントの置き換えが振る舞いとリソース所有権を保存していることを単独で証明するものではありません。

コンパイラのケイパビリティ推論は、解決済みの呼び出しを通じて事実を個別に伝播します。ヘルパーを非公開（private）にしても、それが必要とするケイパビリティが取り除かれるわけではありません。未解決の呼び出しや開いた行（open rows）はクエリ内で可視のまま残り、不完全なグラフからそれらの不在を推論することはできません。健全な実装対応（implementation-correspondence）の主張には、選択されたコード、設定、および境界契約に対する証拠も必要です。

## 4. エルゴノミックコンストラクタ {#4-ergonomic-constructors}

`Capability`、`Boundary`、または `ModuleShape` の値をプログラムから構築する Verum コード（たとえば Verum 側の監査ヘルパー、テストフィクスチャ、Shape ビルダーなど）において、`Capability.Network(NetProtocol.Http2, NetDirection.Inbound)` を繰り返し書くのは冗長です。標準ライブラリは、正準の `Capability` バリアントを直接返す 13 個の**エルゴノミックケイパビリティビルダー**と 2 個の **`ExpirationPolicy` ビルダー**を [`core.architecture.types`](https://github.com/verum-lang/verum/blob/main/core/architecture/types.vr) に同梱しています。

:::note{title="属性構文とライブラリビルダーの違い"}
`@arch_module(requires: [...], exposes: [...])` 属性内では、カーネルパーサ（`verum_kernel::arch_parse::parse_capability`）が AST から直接 **正準の `Capability.<Variant>(...)` コンストラクタ形式**をパースします。`@arch_module(...)` 注釈内では正準コンストラクタを使用し、ライブラリレベルで `Capability` 値を構築する Verum コードでは `capability_*` 関数を使用してください。
:::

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
| `expiration_after_duration(d: &Duration)` | `ExpirationPolicy.AfterDuration(d.as_millis())` | `Capability.TimeBound(...)` と直接使用するための基盤 `ExpirationPolicy` 形式 |
| `expiration_at_seconds(unix_seconds: Int)` | `ExpirationPolicy.AtUnixTime(unix_seconds)` | 絶対デッドライン用の基盤 `ExpirationPolicy` 形式 |

### 4.5 属性宣言とライブラリ構築の比較 {#4-5-attribute-declaration-vs-library-construction}

`@arch_module(...)` 内で**正準**バリアントコンストラクタを使用するモジュール宣言（`arch_parse` によって直接パースされます）：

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

`core.architecture.types` のエルゴノミックビルダーを用いて、**Verum ライブラリコード**内でまったく同じケイパビリティリストを構築する例：

```verum
mount core.architecture.types.{
    Capability,
    capability_http2_inbound,
    capability_http_outbound,
    capability_persist_database,
    capability_persist_disk,
    capability_spawn_structured,
    capability_time_bounded,
};
mount core.time.duration.Duration;

public fn registry_capabilities() -> List<Capability> {
    [
        capability_http2_inbound(),
        capability_http_outbound(),
        capability_persist_database("postgres"),
        capability_persist_disk("s3://verum-registry-prod/"),
        capability_spawn_structured(),
        capability_time_bounded(&Duration.from_hours(1)),
    ]
}
```

どちらもまったく同じ正準の `Capability` バリアント値を生成します。クロスサイドピンスイート（[cross-side-pin](../cross-side-pin.md)、`pin_capability_variants_aligned` 経由）は、`core/architecture/types.vr` と `verum_kernel` の間で 9 個の `Capability` バリアント、`capability_tag`、および `CapabilitySchema` を固定（pin）します。13 個の `capability_*` ヘルパービルダーと 2 個の `expiration_*` ヘルパービルダーは、それらのバリアント上に直接構築された純粋な Verum の利便性コンストラクタです。

### 4.6 正準バリアントを直接使うべき場面 {#4-6-when-to-use-canonical-variants-directly}

次の 3 つの状況では正準コンストラクタが必須または推奨されます。

1. **`@arch_module(...)` 属性**：カーネル属性パーサは正準の `Capability.<Variant>(...)` コンストラクタ形式に直接マッチします。
2. **パターンマッチ**：`exposes` や `requires` を走査する監査コンシューマは、`Capability.Read(...)` や `Capability.Network(...)` などに対してマッチします。
3. **非一般的な形状**：`Capability.Network(NetProtocol.Mqtt, NetDirection.Bidirectional)` にはビルダーが存在しません — 正準コンストラクタは `NetProtocol × NetDirection` 空間全体を網羅します。

## 5. 行ベースのケイパビリティ推論 {#5-row-based-capability-inference}

コンパイラは、行ベースの推移的解析（`verum_kernel::arch_capability_inference` および `phase_ats_v`）を通じて関数本体から必要なケイパビリティを推論します。

- `canonical_ontology()` に登録されたパスへの直接呼び出し（たとえば `core.io.fs.read_file`、`core.net.tcp.connect`、`core.shell.exec`、`core.security.random.bytes`、`core.io.fs.fsync`）は `computed` ケイパビリティアトムを生成します。
- 呼び出しエッジは、ローカルヘルパー（相互再帰の強連結成分 SCC を含む）およびセッション内で先にコンパイルされたモジュールを横断してサマリーを推移的に伝播します。
- プロトコルパラメータ経由の呼び出しは、プロトコルの `@max_shape(...)` 境界を `cited` 事実として寄与します。未解決の呼び出し先や開いたコールバック行は推測されるのではなく明示的に表面化されます。

モジュールが `@arch_module(requires: [...])` を記述している場合、そのピンの外側にある推論済みケイパビリティは `ATS-V-AP-001 CapabilityEscalation` を発火させます。推論されたサーフェス、記述されたピン、昇格、未使用権限（dead rights）、および未解決の呼び出しは次のコマンドで直接確認できます。

```bash
verum arch query --at src/avatar_store.vr --json
```

完全なクエリ契約については[ATS-V-2 推論ファースト・アーキテクチャ](../ats-v2-direction.md#what-ships-today)を参照してください。

## 6. `consumes` フィールド {#6-the-consumes-field}

`ModuleShape` 上で `exposes` と `requires` に隣接しているのが `consumes: List<Text>` であり、これは cog が消費する有界リソース（エントロピーや計算予算など）を宣言します。

```verum
@arch_module(
    consumes: ["randomness/16384 bytes", "compute/1000000 ops"],
)
module my_app.keygen;
```

`requires` が cog 本体に許可されるケイパビリティを列挙するのに対し、`consumes` は明示的な消費エントリを追跡します。下流のアカウンティングへの自由形式文字列インジェクションを防ぐため（`AT-5` 閉包 `kernel_arch_consumes_format_check`）、すべてのエントリは次の正準文法に一致しなければなりません（MUST）。

```text
<resource_kind>/<positive_int> <unit>
```

ここで `<unit>` は `{bytes, ops, ms, ns}` のいずれかです。不正な形式のエントリは `Error` 重大度で [`AP-025 DeclarationDrift`](../anti-patterns/articulation.md#ap-025) を発火させます。

| エントリ例 | 意味 |
|---------------|---------|
| `"randomness/16384 bytes"` | 16,384 バイトの暗号学的乱数 |
| `"compute/1000000 ops"` | 1,000,000 回の有界計算操作 |
| `"deadline/50 ms"` | 50 ミリ秒のデッドライン予算 |
| `"timer/500 ns"` | 500 ナノ秒のタイマー予算 |

## 7. Capability・Property・Context：直交性 {#7-capability-property-context-the-orthogonality}

よくある誤解に、「ケイパビリティとは副作用をアーキテクチャ的に書き下したものと同じだ」というものがあります。そうではありません。これら 3 つの概念は*直交*しており、異なる役割を担います。

| 軸 | 存在する場所 | 検査タイミング | コスト |
|------|----------------|-------------------|------|
| **Capability** | `@arch_module(requires: [...], exposes: [...])` | コンパイル時アーキテクチャ検査 | 0 ns |
| **Property** | `fn f(...) -> T {...}` が `PropertySet`（`Pure` / `IO` / `Async` / `Fallible` / `Mutates` / …）を保持 | コンパイル時関数型検査 | 0 ns |
| **Context** | `fn` 上の `using [Database, Logger]` 句 | コンパイル時 DI シグネチャ、実行時ルックアップ | ~5–30 ns ルックアップ |

1 つの関数は同時に次の 3 つを持つことができます。

- `requires` で `Capability.Network(NetProtocol.Grpc, NetDirection.Outbound)` を許可する cog に属する。
- 計算特性 `{Async, Fallible, IO}` を持つ（本体が実際に失敗する可能性のある非同期 I/O を実行する）。
- コンテキスト `using [Logger, MetricsSink]` を要求する（ランタイムがこれらのプロバイダを提供しなければならない）。

3 つの軸はそれぞれ異なる側面をカバーします。

- 本体が cog の記述された `requires` ピンの外側でネットワーク I/O を行使する関数は `ATS-V-AP-001 CapabilityEscalation` となります。
- 本体が I/O を実行する `pure fn` は計算特性エラーとなります（ATS-V ではなく型検査によって捕捉される `E503`）。
- 呼び出し箇所が `Logger` を `provide` していない `using [Logger]` 関数はコンテキスト解決エラーとなります（ATS-V ではなくコンテキストシステムによって捕捉される `E600`）。

詳細な議論については[3 つの直交する軸](../orthogonality.md)を参照してください。

## 8. 部分構造数量（Substructural quantity） {#8-substructural-quantity}

ケイパビリティの多重度 — 束縛が消去されるか、厳密に 1 回だけ使用されるか、あるいは自由に使用できるか — は `Capability` バリアントの内部では表現*されません*。Verum は `@quantity(0 | 1 | omega)` を通じて束縛に対する量的型理論（QTT：Quantitative Type Theory）の規律を備えています。

| 数量（Quantity） | 意味 |
|----------|---------|
| `0` | 消去（erased） — コンパイル時／証明専用の束縛、実行時の使用はゼロ |
| `1` | 線形（linear） — 束縛は厳密に 1 回だけ使用しなければならない |
| `omega` | 非制限（unrestricted） — 束縛は自由に使用できる（デフォルト） |

ケイパビリティの*束縛*は、その束縛箇所の数量規律を継承します。線形ケイパビリティ — 厳密に 1 回だけ行使できるもの — は `@quantity(1)` のもとで束縛されます（違反は `verum_kernel::arch_anti_pattern` 内の `AP-002 CapabilityLeak` および `AP-016 CapabilityDuplication` に対応しますが、これらはカーネルのテスト／プローブを通じて実行されており、`PhaseInputs` や `verum audit --arch-corpus` にはまだ配線されていません）。`Capability` *型*自体は小さく保たれ（9 バリアント）、多重度は既存の部分構造サーフェスに委譲されます。

## 9. Capability とコンテキストシステム — 両者の橋渡し {#9-capability-and-the-context-system-bridging-the-two}

コンテキストシステム（`using [Database, Logger]`）は Verum の実行時 DI 機構であり、Capability プリミティブは Verum のコンパイル時アーキテクチャ機構です。両者は非対称に協調します。

```text
context    →  capability  : using [Database, Logger] motivates pinning those resources in requires
capability ↛  context     : declaring a capability does NOT install or imply a runtime provider
```

関数が `Database` と `Logger` に依存する cog は、`@arch_module(requires: [...])` 内に一致するアーキテクチャピン — たとえば `Capability.Read(ResourceTag.Database("main"))` と `Capability.Read(ResourceTag.Logger)` — を記録し、一方で呼び出し箇所は `provide` によって実行時実装を供給します。ケイパビリティ宣言が実行時プロバイダを自動合成することは決してなく、実行時の `provide` ブロックが cog の記述された `@arch_module(requires: [...])` ピンを広げることも決してありません。

## 10. カスタムケイパビリティ {#10-custom-capabilities}

組み込みの 8 バリアントを超えるケイパビリティタグを必要とするコードベースでは、Verum 側で `Capability.CustomCapability(Text)`（`@arch_module(...)` 内では `Capability.Custom("tag")`）を使用します。

攻撃ベクトル `AT-1`（`core.architecture.anti_patterns` の `kernel_arch_capability_ontology_check`）を閉じるため、カスタムケイパビリティタグは検証なしの自由形式文字列では**ありません**。`@arch_module(...)` 宣言内で使用されるすべてのカスタムタグは、正準ケイパビリティ存在論（`core.architecture.capability_ontology.ATS_V_CANONICAL_CAPABILITIES`）またはコーパス拡張レジストリに登録されている必要があります。基本登録済みの 7 つのカスタムタグは次のとおりです。

- `"logger"`、`"metrics"`、`"tracing"`（可観測性）
- `"config_read"`、`"config_admin"`（設定；`config_admin` は `transfers_privilege: true` を設定）
- `"supervisor_spawn"`（構造化並行性スーパービジョン）
- `"kernel_intrinsic"`（カーネル放電呼び出し；`transfers_privilege: true`）

未登録のカスタムタグは未検査の権限として静かに通過するのではなく、ATS-V フェーズで拒否されます。

## 11. 実例 — ケイパビリティフロー {#11-worked-example-capability-flow}

3 つの cog からなるスタックを考えます。

```text
   app.web_handler  ─────► app.avatar_store  ─────►  storage.s3_client
   (HTTP boundary)         (Avatar logic)            (S3 wire calls)
```

アーキテクチャ形状は次のとおりです。

```verum
@arch_module(
    requires: [Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)],
    exposes:  [Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)],
)
module storage.s3_client;

@arch_module(
    requires:      [Capability.Network(NetProtocol.Tcp, NetDirection.Outbound),
                    Capability.Read(ResourceTag.Database("user_avatars")),
                    Capability.Write(ResourceTag.Database("user_avatars"))],
    exposes:       [Capability.Read(ResourceTag.Database("user_avatars")),
                    Capability.Write(ResourceTag.Database("user_avatars"))],
    composes_with: ["storage.s3_client"],
    // 注意：Network を公開しない — s3_client をカプセル化する
)
module app.avatar_store;

@arch_module(
    requires:      [Capability.Read(ResourceTag.Database("user_avatars")),
                    Capability.Write(ResourceTag.Database("user_avatars"))],
    exposes:       [Capability.Network(NetProtocol.Http, NetDirection.Inbound)],
    composes_with: ["app.avatar_store"],
)
module app.web_handler;
```

アーキテクチャ検査が確認する内容は以下のとおりです。

1. `storage.s3_client` は `requires` でアウトバウンド TCP を固定し、`exposes` でそれを提供します。
2. `app.avatar_store` は `storage.s3_client`（その `exposes` がアウトバウンド TCP 要件を満たす）と合成され、`Network` を再公開することなくデータベースの読み書きのみを上流の呼び出し元へ公開します。
3. `app.web_handler` は `app.avatar_store`（その `exposes` が `web_handler` のデータベース要件を満たす）と合成され、インバウンド HTTP を公開します。

監査者は 3 つの Shape を読むだけでスタック全体にわたる意図されたケイパビリティのカプセル化を把握でき、`verum arch query` は各 cog の本体を記述された `requires` ピンに対して検証します。

## 12. ケイパビリティとセキュリティ境界 {#12-capability-and-security-boundaries}

ATS-V ケイパビリティは*アーキテクチャ上*の規律であり、サンドボックスではありません。これらは監査者に*プログラムが何をしてよいか*を伝えるものであり、それ自体で悪意ある cog がシステムコール層に到達するのを防ぐわけではありません。実行時サンドボックス化については、同じケイパビリティ語彙のもとで実行時ラベルフロー制御を実装する [security/regions](../../stdlib/security/regions.md) および [security/labels](../../stdlib/security/labels.md) を参照してください。

アーキテクチャケイパビリティと実行時リージョンは協調します。`Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)` を宣言し、実行時にネットワークアクセスを剥奪するリージョン内で実行される cog は、アーキテクチャ的には型適格ですが、実行時チェックに*確実に*引っかかります。これら 2 つの層は独立した品質ゲートです。

## 13. 相互参照 {#13-cross-references}

- [3 つの直交する軸](../orthogonality.md) — Capability / Property / Context。
- [Boundary](./boundary.md) — cog エッジを横断するもの。
- [Shape](./shape.md) — 集約担い手。
- [ATS-V-2 推論ファースト・アーキテクチャ](../ats-v2-direction.md) — 行ベースのケイパビリティ推論と `verum arch query`。
- [アンチパターン AP-001 CapabilityEscalation](../anti-patterns/classical.md#ap-001)
- [アンチパターン AP-022 CapabilityLaundering](../anti-patterns/articulation.md#ap-022)
- [コンテキストシステム](../../language/context-system.md) — 依存関係をプロバイダとして公開する実行時 DI 機構。
- [関数 — 純粋性と計算特性](../../language/functions.md#purity-and-computational-properties) — 関数レベルの計算特性システム。
- [セキュリティケイパビリティ](../../stdlib/security/capabilities.md) — 実行時ラベルフロー強制。
