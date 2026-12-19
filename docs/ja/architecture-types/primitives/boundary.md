---
sidebar_position: 3
title: "Boundary — 型付き cog 間トラフィック"
description: "Boundary プリミティブ：cog の境界を越えるすべてのメッセージは、メッセージ種別、不変条件、ワイヤエンコーディング、および物理層からなる型付き規律を通過する。"
slug: "/ja/docs/architecture-types/primitives/boundary"
locale: "ja"
canonicalId: "architecture-types/primitives/boundary"
canonicalSha256: "997d1f596cb042a5"
---

# Boundary — 型付き cog 間トラフィック {#boundary-typed-cross-cog-traffic}

ATS-V における **boundary（境界）** とは cog のエッジであり、データが cog の内部から外部へ（あるいはその逆へ）横断する地点を指す。`Boundary` レコードは、*何が*エッジを横断するか、そして*どのような規律のもとで*横断するかを記述する。[Capability プリミティブ](./capability.md)が「この cog は*何を*行えるか？」に答えるのに対し、Boundary プリミティブは「cog の*エッジ*を何が、どのように横断するか？」に答える。

境界は型付けされており、コンパイル時に検査され、[`AP-002 BoundaryViolation`](../anti-patterns/classical.md#ap-002) アンチパターンにおいて負荷支持（load-bearing）の役割を果たす。cog の外部から引数を受け取るか、外部へ値を返すパブリック関数はすべて、Boundary チェックを通過する。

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

6 つのフィールドが、それぞれエッジ横断規律の異なる側面を担う。

## 2. `MessageType` — 境界を越えるメッセージの種類 {#2-messagetype-what-kinds-of-message-cross}

```verum
public type MessageType is
    | TypedMessage(name: Text, schema: Text)
    | CapabilityTransfer(cap: Text)
    | ControlFrame(name: Text)
    | RawMessage;
```

4 つの種別がある。

- **TypedMessage(name, schema)** — 安定したスキーマを持つ値（例：`("UserCreated", "user_v3.proto")`）。アプリケーションメッセージで最も一般的なケースである。
- **CapabilityTransfer(cap)** — 境界を越えて受け渡されるケイパビリティ。境界を越えるケイパビリティはデータとは別に追跡され、ケイパビリティ受け渡しの監査クロニクルは `verum audit --arch-discharges` で列挙できる。
- **ControlFrame(name)** — ペイロードを持たないがプロトコルに関与するプロトコルレベルのフレーム（ハンドシェイク、確認応答、ハートビート）。
- **RawMessage** — 不透明なバイト列。検証器がスキーマを把握していない外部プロトコルに使用される。

`messages_in` に `RawMessage` を列挙した Boundary は、「不透明なバイト列を受け入れる」と宣言していることになり、それらのメッセージに対するより厳格な検査を放棄する。

## 3. `BoundaryInvariant` — 境界を跨いで成立すべき不変条件 {#3-boundaryinvariant-what-must-hold-across-the-edge}

```verum
public type BoundaryInvariant is
    | AllOrNothing
    | DeterministicSerialisation
    | AuthenticatedFirst
    | BackpressureHonoured
    | CustomInvariant(Text);
```

5 つの正準不変条件がある。

- **AllOrNothing** — 原子的：メッセージ全体が境界を越えるか、まったく越えないかのどちらかである。コンパイラは受信メッセージの部分的な読み取りおよび送信メッセージの部分的な書き込みを拒否する。
- **DeterministicSerialisation** — 同じ値は毎回同じバイト列にシリアライズされる。コンパイラは非正準なエンコーディング（たとえばシリアライズされたペイロード内の HashMap イテレーション順序など）を拒否する。
- **AuthenticatedFirst** — 最初に処理されるバイトが認証に関与していなければならない。認証ハンドシェイクを完了する前にペイロードのバイトを読み取る関数本体は `AP-002 BoundaryViolation` を発火させる。
- **BackpressureHonoured** — 関数がフロー制御シグナルを尊重する。受信側のバックプレッシャフラグを確認せずに送信書き込みを行う本体は `AP-002` を発火させる。
- **CustomInvariant(name)** — プロジェクト固有の不変条件。その不変条件の放電（discharge）はプロジェクト側の責任となる。

## 4. `WireEncoding` — バイト列の配置形式 {#4-wireencoding-how-bytes-are-laid-out}

```verum
public type WireEncoding is
    | VerumNative
    | ProtoBuf(Text)
    | JsonEncoding(Text)
    | MsgPack
    | RawBytes;
```

5 つのエンコーディングがある。

- **VerumNative** — Verum の正準バイナリエンコーディング。Verum 内部トラフィックのデフォルト。
- **ProtoBuf(schema)** — 指定されたスキーマを用いた Google Protocol Buffers。検証器はスキーマを読み取り、cog のメッセージ型がスキーマと整合していることを確認する。
- **JsonEncoding(schema)** — JSON-Schema または TypeScript 宣言を伴う JSON。ProtoBuf と同様のスキーマ検証を行う。
- **MsgPack** — MessagePack 正準エンコーディング。
- **RawBytes** — 不透明なバイト列。検証器はスキーマ整合性を検査しない。

ワイヤエンコーディングはどの `BoundaryInvariant` が許容されるかに影響する。`VerumNative` エンコーディングは構成上 `DeterministicSerialisation` を満たすが、`JsonEncoding` は明示的な正準化ステップなしには満たさない（オブジェクトのキー順序が実装依存であるため）。

## 5. `BoundaryPhysicalLayer` — 境界が存在する場所 {#5-boundaryphysicallayer-where-the-boundary-lives}

```verum
public type BoundaryPhysicalLayer is
    | Intracrate
    | Intracess
    | Ipc
    | NetworkLayer;
```

4 つの物理層がある。

- **Intracrate** — 境界は単一の Verum コンパイル単位の内部にある。境界を越えることは関数呼び出しに相当する。
- **Intracess** — 境界は単一の OS プロセス内部にあり、場合によってはスレッドを跨ぐ。境界を越えることにはチャネル操作が伴う場合がある。
- **Ipc** — 境界は同一ホスト上の 2 つの OS プロセスに跨がる。横断には Unix ドメインソケットや共有メモリなどが関わる。
- **NetworkLayer** — 境界はホストを跨ぐ。横断には TCP / UDP / Unix ソケット / TLS / QUIC / HTTP / gRPC 呼び出しが関わる。

物理層は、どの `WireEncoding` と `BoundaryInvariant` が妥当であるかを制約する。`Intracrate` 境界では通常 `VerumNative` と `AllOrNothing` が用いられ、`NetworkLayer` 境界では通常シリアライゼーション形式と明示的なバックプレッシャが用いられる。

## 6. `Shape.preserves` フィールド {#6-the-shape-preserves-field}

cog の `@arch_module(...)` 注釈は、完全な `Boundary` レコードを明示的に宣言するわけではない。代わりに、cog のパブリックインターフェースが保持する*不変条件*を宣言する。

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

コンパイラは、cog のパブリック関数シグネチャ（メッセージ型）、プロジェクト全体のワイヤエンコーディング設定、および cog の物理層から完全な `Boundary` を合成する。`preserves` フィールドは*検査可能な主張*であり、パブリック関数が遵守すると表明する不変条件である。

## 7. 境界チェックの実例 {#7-the-boundary-check-in-action}

診断メッセージを含む実例を示す。cog は `AuthenticatedFirst` を宣言している。

```verum
@arch_module(preserves: [BoundaryInvariant.AuthenticatedFirst])
module my_app.api.handler;

public fn handle_request(req: &Request) -> Response {
    log.info(f"received: {req.body}");           // <-- 本体を読み取る
    let auth = req.headers.get("Authorization");
    if !validate_auth(auth) {                    // <-- 読み取り後の認証チェック
        return Response.new(StatusCode.new(401));
    }
    process(req)
}
```

コンパイラは本体を上から順に走査する。

1. `log.info(f"received: {req.body}")` — `req.body` を読み取る。コンパイラはこれをインバウンドメッセージ内容の最初の観測として記録する。
2. `validate_auth(auth)` — 本来これが認証器となるべき箇所である。しかしコンパイラはすでにステップ 1 で内容の読み取りを記録している。

診断出力は次のようになる。

```text
error[ATS-V-AP-002]: boundary violation
  --> src/handler.vr:8:5
   |
 8 |     log.info(f"received: {req.body}");
   |     ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^ first byte of inbound
   |                                     message is consumed
   |                                     BEFORE validate_auth.
   |
note: cog declares preserves [AuthenticatedFirst, ...]
help: move authentication BEFORE any access to req.body.
```

修正後のコードは次の通りである。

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

境界チェックは関数本体をソース記述順に走査する。診断メッセージは不変条件に違反する*最初の*操作を特定するため、通常はそれが最も修正しやすい箇所となる。

## 8. 境界を跨ぐケイパビリティの受け渡し {#8-capability-transfer-across-the-boundary}

ケイパビリティは `capability_handoff` スロットを通じて明示的に境界を越えることが許可されている。このスロットはその受け渡しを型付きイベントにする。

```verum
@arch_module(
    preserves: [BoundaryInvariant.AllOrNothing],
    // 暗黙的：capability_handoff はパブリック関数シグネチャに現れるすべての
    // Capability を MessageType.CapabilityTransfer として列挙する
)
module my_app.session_factory;

public fn create_session(...) -> SessionToken {
    SessionToken { capability: Capability.Read(ResourceTag.Database("user_data")) }
}
```

コンパイラは関数の戻り値型を読み取り、`Capability` 値を見つけると、対応する `CapabilityTransfer` を cog の実効的な `messages_out` に追加する。監査クロニクルはすべてのケイパビリティ受け渡しを記録する。

[`AP-022 CapabilityLaundering`](../anti-patterns/articulation.md#ap-022) は、マークされていない境界を通過することでケイパビリティが*消去*された場合に発火する — すなわち、cog の `messages_out` に対応する `CapabilityTransfer` が列挙されていないにもかかわらず、本体が Capability 値を返している場合である。コンパイラはその欠落を検出する。

## 9. フォーマット間境界 — ブリッジ属性 {#9-cross-format-boundaries-the-bridge-attribute}

2 つの cog が異なる `WireEncoding` を使用する場合、それらの合成には明示的なブリッジが必要となる。

```verum
@arch_module(wire_encoding: WireEncoding.VerumNative)
module my_app.internal;

@arch_module(wire_encoding: WireEncoding.ProtoBuf("api_v1.proto"))
module my_app.external;

@bridge_encoding(from: WireEncoding.VerumNative,
                 to:   WireEncoding.ProtoBuf("api_v1.proto"))
public fn translate(internal: InternalMsg) -> ExternalMsg;
```

ブリッジ関数自体もアーキテクチャ成果物であり、`--framework-axioms` インベントリにおける引用（citation）として監査される。

## 10. 境界の `[I]` 表現 {#10-the-boundary-s-i-rendering}

他のすべてのプリミティブと同様に、Boundary も監査クロニクルに出現する。cog の Boundary は次のように出力される。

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

これは cog のエッジのアーキテクチャ型を機械可読な形式で表したものである。

## 11. 相互参照 {#11-cross-references}

- [Capability プリミティブ](./capability.md) — 境界の `capability_handoff` スロットを*通過する*もの。
- [Composition プリミティブ](./composition.md) — 境界が cog を跨いでどのように合成されるか。
- [Shape](./shape.md) — 集約キャリア。
- [アンチパターン AP-002 BoundaryViolation](../anti-patterns/classical.md#ap-002)。
- [アンチパターン AP-022 CapabilityLaundering](../anti-patterns/articulation.md#ap-022)。
- [3 つの直交する軸](../orthogonality.md) — Boundary と Property と Context の違い。
