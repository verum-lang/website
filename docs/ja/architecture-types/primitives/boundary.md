---
sidebar_position: 3
title: "Boundary — 型付き cog 間トラフィック"
description: "Boundary プリミティブ：cog の境界を越えるすべてのメッセージは、メッセージ種別、不変条件、ワイヤエンコーディング、および物理層からなる型付き規律を通過します。"
slug: "/ja/docs/architecture-types/primitives/boundary"
locale: "ja"
canonicalId: "architecture-types/primitives/boundary"
canonicalSha256: "ac4162aa954df659"
---

# Boundary — 型付き cog 間トラフィック {#boundary-typed-cross-cog-traffic}

ATS-V における **boundary（境界）** とは cog のエッジであり、データが cog の内部から外部へ（あるいはその逆へ）横断する地点を指します。`Boundary` レコードは、*何が*エッジを横断するか、そして*どのような規律のもとで*横断するかを記述します。[Capability プリミティブ](./capability.md)が「この cog は*何を*行えるか？」に答えるのに対し、Boundary プリミティブは「cog の*エッジ*を何が、どのように横断するか？」に答えます。

境界は型付けされており、存在論アンチパターン帯を通じて検査されます：[`AP-012 InvariantViolation`](../anti-patterns/articulation.md#ap-012)（宣言された `preserves` 不変条件が守られていない）、[`AP-013 DanglingMessageType`](../anti-patterns/articulation.md#ap-013)（モジュール横断のメッセージ型が未宣言）、および [`AP-014 UnauthenticatedCrossing`](../anti-patterns/articulation.md#ap-014)（`AuthenticatedFirst` を欠くネットワーク境界）。

## 1. Boundary レコード {#1-the-boundary-record}

```verum
public type Boundary is {
    messages_in:        List<MessageType>,
    messages_out:       List<MessageType>,
    capability_handoff: List<Capability>,
    invariants:         List<BoundaryInvariant>,
    wire_encoding:      WireEncoding,
    physical_layer:     BoundaryPhysicalLayer,
};
```

`core.architecture.types.Boundary`（`verum_kernel::arch::Boundary` に対応）にある 6 つのフィールドが、それぞれエッジ横断規律の異なる側面を担います。

## 2. `MessageType` — 境界を越えるメッセージの種類 {#2-messagetype-what-kinds-of-message-cross}

```verum
public type MessageType is
    | TypedMessage(Text, Text)
    | CapabilityTransfer(Text)
    | ControlFrame(Text)
    | RawMessage;
```

4 つのバリアントがあります（カーネル側では `Typed { name, schema_hash }`、`CapabilityTransfer { capability_tag }`、`Control { kind }`、`Raw` として対応します）。

- **`TypedMessage(name, schema_hash)`** — 安定した名前とスキーマ識別子を持つ構造化値（例：`("UserCreated", "user_v3.proto")`）。アプリケーションメッセージにおける標準ケースです。
- **`CapabilityTransfer(capability_tag)`** — 境界を越えて受け渡されるケイパビリティ。境界を越えるケイパビリティはデータとは別に追跡され、アーキテクチャ監査で表面化されます。
- **`ControlFrame(kind)`** — プロトコル内で制御シグナルを運ぶプロトコルレベルのフレーム（`ack`、`ping`、ハンドシェイク、ハートビート）。
- **`RawMessage`** — 不透明なバイト列。検証器がスキーマを把握していない外部プロトコルに使用されます。

`messages_in` に `RawMessage` を列挙した `Boundary` は不透明なバイト列を受け入れ、それらのメッセージに対するより厳格なスキーマ検査を放棄します。境界を越えて未宣言のメッセージ型を送受信すると [`AP-013 DanglingMessageType`](../anti-patterns/articulation.md#ap-013) が発火します。

## 3. `BoundaryInvariant` — 境界を跨いで成立すべき不変条件 {#3-boundaryinvariant-what-must-hold-across-the-edge}

```verum
public type BoundaryInvariant is
    | AllOrNothing
    | DeterministicSerialisation
    | AuthenticatedFirst
    | BackpressureHonoured
    | CustomInvariant(Text);
```

5 つの正準不変条件があります。

- **`AllOrNothing`** — 原子的：メッセージ全体が境界を越えるか、まったく越えないかのどちらかです。インバウンドメッセージの部分的な読み取りやアウトバウンドメッセージの部分的な書き込みはこの不変条件に違反します。
- **`DeterministicSerialisation`** — 同じ値は毎回同じバイト列にシリアライズされます。非正準なエンコーディング（たとえばシリアライズされたペイロード内の順序不定な `Map` 反復順序など）はこの不変条件に違反します。
- **`AuthenticatedFirst`** — いかなるペイロードバイトが処理されるよりも前に認証が完了しなければなりません。カーネルのアンチパターンチェッカ（`verum_kernel::arch_anti_pattern`）では、`AuthenticatedFirst` を省略したネットワーク境界は [`AP-014 UnauthenticatedCrossing`](../anti-patterns/articulation.md#ap-014) を発火させ、失敗した不変条件エントリは [`AP-012 InvariantViolation`](../anti-patterns/articulation.md#ap-012) を発火させます。（現在、これら 3 つの境界チェック — `AP-012`、`AP-013`、`AP-014` — は `arch_probe` とカーネルのユニットテストを通じて実行されており、`phase_ats_v` と `verum audit --arch-corpus` はまだ関数本体の走査からそれらの `DiagnosticContext` 入力を生成していません。）
- **`BackpressureHonoured`** — アウトバウンド書き込みは非有界キューを作らずにフロー制御シグナルを尊重します。これに違反すると `AP-012 InvariantViolation` が発火します。
- **`CustomInvariant(name)`** — 監査時に解決されるプロジェクト固有の名前付き不変条件。

## 4. `WireEncoding` — バイト列の配置形式 {#4-wireencoding-how-bytes-are-laid-out}

```verum
public type WireEncoding is
    | VerumNative
    | ProtoBuf(Text)
    | JsonEncoding(Text)
    | MsgPack
    | RawBytes;
```

5 つのエンコーディングがあります（カーネル側では `VerumNative`、`ProtoBuf { schema_path }`、`Json { schema_url }`、`MsgPack`、`RawBytes` として対応します）。

- **`VerumNative`** — Verum の正準バイナリエンコーディング。Verum 内部トラフィックのデフォルトです。
- **`ProtoBuf(schema_path)`** — `.proto` スキーマパスを参照する Protocol Buffers。
- **`JsonEncoding(schema_url)`** — JSON Schema URL または仕様を参照する JSON。
- **`MsgPack`** — MessagePack エンコーディング。
- **`RawBytes`** — 不透明なバイト列。明示的に正当化されない限りフラグが立てられます。

ワイヤエンコーディングは `BoundaryInvariant` と相互作用します。`VerumNative` は決定論的シリアライズを直接サポートしますが、`JsonEncoding` は `DeterministicSerialisation` を満たすために明示的な正準化ステップ（キーのソートなど）を必要とします。

## 5. `BoundaryPhysicalLayer` — 境界が存在する場所 {#5-boundaryphysicallayer-where-the-boundary-lives}

```verum
public type BoundaryPhysicalLayer is
    | Intracrate
    | Intracess
    | Ipc
    | NetworkLayer;
```

4 つの物理層があります（カーネル側では 4 番目のバリアントは `BoundaryPhysicalLayer::Network` と命名されています）。

- **`Intracrate`** — 単一の Verum コンパイル単位の内部。境界を越えることは直接呼び出しになります。
- **`Intracess`** — 単一の OS プロセス内部で、cog またはスレッドを跨ぐもの（たとえばチャネル経由）。
- **`Ipc`** — 同一ホスト上の 2 つの OS プロセス間（Unix ドメインソケット、共有メモリ、またはパイプ）。
- **`NetworkLayer`** — ネットワークプロトコル（TCP、UDP、TLS、QUIC、HTTP、gRPC、WebSocket、MQTT、AMQP）を介したホスト間。ネットワーク境界では `BoundaryInvariant.AuthenticatedFirst` が必須です（`AP-014`）。

物理層は、どの `WireEncoding` と `BoundaryInvariant` が適切であるかを制約します。`Intracrate` 境界では通常 `VerumNative` と `AllOrNothing` が用いられ、`NetworkLayer` 境界では明示的なシリアライズ、認証、およびバックプレッシャ規律が求められます。

## 6. `Shape.preserves` フィールド {#6-the-shape-preserves-field}

`@arch_module(...)` において、cog は `preserves` フィールドを通じて自身の公開サーフェスが保持する境界不変条件を宣言します。

```verum
@arch_module(
    preserves: [
        BoundaryInvariant.AllOrNothing,
        BoundaryInvariant.AuthenticatedFirst,
        BoundaryInvariant.BackpressureHonoured,
    ],
)
module my_app.api.handler;
```

`preserves` フィールドは `ModuleShape`（カーネルの `Shape.preserves`）上で保持される検査可能な不変条件主張です。完全な `Boundary` レコード（`messages_in`、`messages_out`、`capability_handoff`、`wire_encoding`、および `physical_layer` を含む）は `core.architecture.types.Boundary` に置かれ、カーネルの `DiagnosticContext` 境界検査（`boundary_invariant_status`、`dangling_message_types`、`network_boundaries_without_auth`）へ入力されます。

## 7. 境界チェックの実例 {#7-the-boundary-check-in-action}

`verum_kernel::arch_anti_pattern` によって強制される `AP-012 InvariantViolation` 契約の実例を示します（なお、`phase_ats_v` と `verum audit --arch-corpus` はまだ本体走査から `boundary_invariant_status` を生成していません — 現在この述語は `arch_probe` とカーネルのユニットテストを通じて実行されています）。cog は `AuthenticatedFirst` を宣言しています。

```verum
@arch_module(preserves: [BoundaryInvariant.AuthenticatedFirst])
module my_app.api.handler;

public fn handle_request(req: &Request) -> Response {
    log.info(f"received: {req.body}");           // 認証前に本体を読み取っている
    let auth = req.headers.get("Authorization");
    if !validate_auth(auth) {                    // 読み取り後に認証チェックを行っている
        return Response.new(StatusCode.new(401));
    }
    process(req)
}
```

ハンドラを検査すると、認証前のペイロードアクセスが検出されます。

1. `log.info(f"received: {req.body}")` が認証完了前に `req.body` を観測しています。
2. `validate_auth(auth)` はその後に初めて実行されています。

診断出力の形式（`AP-012 InvariantViolation`、推奨される修正策には `help:` を使用）：

```text
error: [ATS-V ATS-V-AP-012] InvariantViolation (in `my_app.api.handler`): 1 boundary invariant(s) declared but not preserved: api.handler::AuthenticatedFirst
  --> src/handler.vr:8:5
   |
 8 |     log.info(f"received: {req.body}");
   |     ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^ inbound payload read before validate_auth
   |
note: A `@arch_module(preserves: [...])` declaration is a load-bearing claim.
help: Either remove the invariant from `preserves` or move authentication before any access to req.body.
```

修正後のコード：

```verum
public fn handle_request(req: &Request) -> Response {
    let auth = req.headers.get("Authorization");
    if !validate_auth(auth) {
        return Response.new(StatusCode.new(401));
    }
    log.info(f"received: {req.body}");           // 認証の後に配置された
    process(req)
}
```

## 8. 境界を跨ぐケイパビリティの受け渡し {#8-capability-transfer-across-the-boundary}

値として境界を越えるケイパビリティは、`Boundary.capability_handoff` スロットに記録され、`MessageType.CapabilityTransfer(tag)` と対になります。

```verum
@arch_module(
    preserves: [BoundaryInvariant.AllOrNothing],
    exposes:   [Capability.Read(ResourceTag.Database("user_data"))],
)
module my_app.session_factory;

public fn create_session(user_id: UserId) -> SessionToken {
    SessionToken {
        owner:      user_id,
        capability: Capability.Read(ResourceTag.Database("user_data")),
    }
}
```

3 つの独立したアンチパターンが境界および合成のハンドオフを保護します。

- [`AP-013 DanglingMessageType`](../anti-patterns/articulation.md#ap-013) は、境界を横断するメッセージが `messages_in` / `messages_out` に欠落しているときに発火します。
- [`AP-018 MissingHandoff`](../anti-patterns/articulation.md#ap-018) は、合成されるピアがプロバイダの `exposes` に存在しないケイパビリティを要求しているときに発火します。
- [`AP-022 CapabilityLaundering`](../anti-patterns/articulation.md#ap-022) は、マルチホップの合成チェーン（`chain_length >= 2`）が呼び出し元の宣言スコープを超えて権限を昇格させるときに発火します。

## 9. フォーマット間境界 {#9-cross-format-boundaries}

2 つの cog が異なる `WireEncoding` 値を通じて通信する場合（たとえばサービス内部の `WireEncoding.VerumNative` と外部エッジの `WireEncoding.ProtoBuf("api_v1.proto")`）、それぞれの側が型付きの `Boundary` レコードで自身のエッジをモデル化し、変換処理を明示的な境界変換モジュールに配置します。

```verum
mount core.architecture.types.{
    Boundary,
    BoundaryInvariant,
    BoundaryPhysicalLayer,
    MessageType,
    WireEncoding,
};

public fn external_api_boundary() -> Boundary {
    Boundary {
        messages_in:        [MessageType.TypedMessage("Request", "api_v1.proto")],
        messages_out:       [MessageType.TypedMessage("Response", "api_v1.proto")],
        capability_handoff: [],
        invariants:         [
            BoundaryInvariant.AllOrNothing,
            BoundaryInvariant.AuthenticatedFirst,
        ],
        wire_encoding:      WireEncoding.ProtoBuf("api_v1.proto"),
        physical_layer:     BoundaryPhysicalLayer.NetworkLayer,
    }
}
```

`Boundary` 上にワイヤエンコーディングを明示しておくことで、特別な構文を導入することなくスキーマバージョンの固定や `AuthenticatedFirst` 義務を監査可能にできます。

## 10. 機械可読な境界レンダリング {#10-machine-readable-boundary-rendering}

他のすべてのプリミティブと同様に、`Boundary` は監査レポートおよびクロニクル向けにきれいにシリアライズされます。

```json
{
  "cog": "my_app.api.handler",
  "boundary": {
    "messages_in":  ["TypedMessage(\"Request\", \"http_v1.proto\")"],
    "messages_out": ["TypedMessage(\"Response\", \"http_v1.proto\")"],
    "capability_handoff": [],
    "invariants": ["AllOrNothing", "AuthenticatedFirst"],
    "wire_encoding": "ProtoBuf(\"http_v1.proto\")",
    "physical_layer": "NetworkLayer"
  }
}
```

これは cog のエッジのアーキテクチャ型を機械可読な形式で表したものです。

## 11. 相互参照 {#11-cross-references}

- [Capability プリミティブ](./capability.md) — 境界の `capability_handoff` スロットを*通過する*もの。
- [Composition プリミティブ](./composition.md) — 境界が cog を跨いでどのように合成されるか。
- [Shape](./shape.md) — 集約担い手（`preserves`）。
- [アンチパターン AP-012 InvariantViolation](../anti-patterns/articulation.md#ap-012)。
- [アンチパターン AP-013 DanglingMessageType](../anti-patterns/articulation.md#ap-013)。
- [アンチパターン AP-014 UnauthenticatedCrossing](../anti-patterns/articulation.md#ap-014)。
- [アンチパターン AP-018 MissingHandoff](../anti-patterns/articulation.md#ap-018)。
- [アンチパターン AP-022 CapabilityLaundering](../anti-patterns/articulation.md#ap-022)。
- [3 つの直交する軸](../orthogonality.md) — Capability・Property・Context の違い。
