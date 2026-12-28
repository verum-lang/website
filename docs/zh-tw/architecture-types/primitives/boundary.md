---
sidebar_position: 3
title: "邊界 — 型別化的跨 cog 流量"
description: "Boundary 原語：跨越 cog 邊緣的每則訊息都會經過由訊息種類、不變量、線路編碼與實體層組成的型別化紀律。"
slug: "/zh-tw/docs/architecture-types/primitives/boundary"
locale: "zh-tw"
canonicalId: "architecture-types/primitives/boundary"
canonicalSha256: "ac4162aa954df659"
---

# 邊界 — 型別化的跨 cog 流量 {#boundary-typed-cross-cog-traffic}

在 ATS-V 中，**邊界（boundary）**是 cog 的邊緣：資料從 cog 內部跨越到外部（或反之）的接點。`Boundary` 記錄描述了*什麼*跨越了邊緣，以及*依據何種紀律*跨越。[權能原語](./capability.md)回答「這個 cog 可以*做*什麼？」，而邊界原語則回答「什麼跨越了 cog 的*邊緣*，以及如何跨越？」

邊界會透過本體反模式區段進行型別化與檢查：
[`AP-012 InvariantViolation`](../anti-patterns/articulation.md#ap-012)（未遵守已宣告的 `preserves` 不變量）、
[`AP-013 DanglingMessageType`](../anti-patterns/articulation.md#ap-013)（未宣告的跨模組訊息型別），以及
[`AP-014 UnauthenticatedCrossing`](../anti-patterns/articulation.md#ap-014)（未具備 `AuthenticatedFirst` 的網路邊界）。

## 1. Boundary 記錄 {#1-the-boundary-record}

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

`core.architecture.types.Boundary` 中的六個欄位（鏡像 `verum_kernel::arch::Boundary`），各自承載跨邊緣紀律的一個不同面向。

## 2. `MessageType` — 跨越邊界的訊息種類 {#2-messagetype-what-kinds-of-message-cross}

```verum
public type MessageType is
    | TypedMessage(Text, Text)
    | CapabilityTransfer(Text)
    | ControlFrame(Text)
    | RawMessage;
```

四個變體（在核心端鏡像為 `Typed { name, schema_hash }`、`CapabilityTransfer { capability_tag }`、`Control { kind }` 與 `Raw`）：

- **`TypedMessage(name, schema_hash)`** — 具有穩定名稱與結構描述（schema）識別字的結構化值（例如 `("UserCreated", "user_v3.proto")`）。這是應用程式訊息的標準情況。
- **`CapabilityTransfer(capability_tag)`** — 跨越邊界傳遞的權能。跨越邊界的權能會與資料分開追蹤，並呈現於架構稽核中。
- **`ControlFrame(kind)`** — 協定層級的訊框（`ack`、`ping`、交握、心跳），在協定中承載控制訊號。
- **`RawMessage`** — 不透明位元組；用於驗證器未知其結構描述的外部協定。

若 `Boundary` 在其 `messages_in` 中列出了 `RawMessage`，即表示接受不透明位元組，並放棄對該些訊息進行更嚴格的結構描述檢查。在邊界上發送或接收未宣告的訊息型別會觸發 [`AP-013 DanglingMessageType`](../anti-patterns/articulation.md#ap-013)。

## 3. `BoundaryInvariant` — 跨越邊緣必須成立的不變量 {#3-boundaryinvariant-what-must-hold-across-the-edge}

```verum
public type BoundaryInvariant is
    | AllOrNothing
    | DeterministicSerialisation
    | AuthenticatedFirst
    | BackpressureHonoured
    | CustomInvariant(Text);
```

五個標準不變量：

- **`AllOrNothing`** — 具原子性：要嘛整則訊息跨越邊緣，要嘛完全不跨越。部分讀取傳入訊息或部分寫入傳出訊息皆違反此不變量。
- **`DeterministicSerialisation`** — 相同的值每次都會序列化為相同的位元組。非標準編碼（例如在序列化酬載中使用無序的 `Map` 疊代順序）會違反此不變量。
- **`AuthenticatedFirst`** — 在處理任何酬載位元組之前，必須先完成驗證。在核心反模式檢查器（`verum_kernel::arch_anti_pattern`）中，省略 `AuthenticatedFirst` 的網路邊界會觸發 [`AP-014 UnauthenticatedCrossing`](../anti-patterns/articulation.md#ap-014)，而失敗的不變量項目則會觸發 [`AP-012 InvariantViolation`](../anti-patterns/articulation.md#ap-012)。（目前這三項邊界檢查 — `AP-012`、`AP-013`、`AP-014` — 皆透過 `arch_probe` 與核心單元測試進行驗證；`phase_ats_v` 與 `verum audit --arch-corpus` 尚未從函式主體走訪填入其 `DiagnosticContext` 輸入。）
- **`BackpressureHonoured`** — 傳出寫入遵循流量控制訊號，不使用無界佇列；違反它會觸發 `AP-012 InvariantViolation`。
- **`CustomInvariant(name)`** — 專案特定的具名不變量，於稽核時解析。

## 4. `WireEncoding` — 位元組的排列方式 {#4-wireencoding-how-bytes-are-laid-out}

```verum
public type WireEncoding is
    | VerumNative
    | ProtoBuf(Text)
    | JsonEncoding(Text)
    | MsgPack
    | RawBytes;
```

五種編碼（在核心端鏡像為 `VerumNative`、`ProtoBuf { schema_path }`、`Json { schema_url }`、`MsgPack` 與 `RawBytes`）：

- **`VerumNative`** — Verum 的標準二進位編碼；Verum 內部流量的預設值。
- **`ProtoBuf(schema_path)`** — 參考 `.proto` 結構描述路徑的 Protocol Buffers。
- **`JsonEncoding(schema_url)`** — 參考 JSON Schema URL 或規格的 JSON。
- **`MsgPack`** — MessagePack 編碼。
- **`RawBytes`** — 不透明位元組；除非有明確理由，否則會被標記警告。

線路編碼會與 `BoundaryInvariant` 互動：`VerumNative` 直接支援決定性序列化，而 `JsonEncoding` 則需要明確的標準化步驟（例如鍵排序）才能遵守 `DeterministicSerialisation`。

## 5. `BoundaryPhysicalLayer` — 邊界所在的位置 {#5-boundaryphysicallayer-where-the-boundary-lives}

```verum
public type BoundaryPhysicalLayer is
    | Intracrate
    | Intracess
    | Ipc
    | NetworkLayer;
```

四個實體層（核心端將第四個變體命名為 `BoundaryPhysicalLayer::Network`）：

- **`Intracrate`** — 位於單一 Verum 編譯單元內部。跨越邊界是一次直接呼叫。
- **`Intracess`** — 位於單一作業系統行程內部，跨越不同的 cog 或執行緒（例如透過通道）。
- **`Ipc`** — 跨越同一台主機上的兩個作業系統行程（Unix domain socket、共用記憶體或管線）。
- **`NetworkLayer`** — 透過網路協定跨越不同主機（TCP、UDP、TLS、QUIC、HTTP、gRPC、WebSocket、MQTT、AMQP）。網路邊界要求 `BoundaryInvariant.AuthenticatedFirst`（`AP-014`）。

實體層會限制哪些 `WireEncoding` 與 `BoundaryInvariant` 是適當的。`Intracrate` 邊界通常使用 `VerumNative` 與 `AllOrNothing`；`NetworkLayer` 邊界則要求明確的序列化、驗證與背壓紀律。

## 6. `Shape.preserves` 欄位 {#6-the-shape-preserves-field}

在 `@arch_module(...)` 中，cog 透過 `preserves` 欄位宣告其公開表面所保留的邊界不變量：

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

`preserves` 欄位是攜帶於 `ModuleShape`（核心 `Shape.preserves`）上的可檢查不變量主張。完整的 `Boundary` 記錄（包含 `messages_in`、`messages_out`、`capability_handoff`、`wire_encoding` 與 `physical_layer`）位於 `core.architecture.types.Boundary`，並饋入核心的 `DiagnosticContext` 邊界檢查（`boundary_invariant_status`、`dangling_message_types` 與 `network_boundaries_without_auth`）。

## 7. 實際運作中的邊界檢查 {#7-the-boundary-check-in-action}

一個由 `verum_kernel::arch_anti_pattern` 強制執行的 `AP-012 InvariantViolation` 合約實作範例（請注意，`phase_ats_v` 與 `verum audit --arch-corpus` 尚未從主體走訪填入 `boundary_invariant_status` — 目前此述詞透過 `arch_probe` 與核心單元測試進行驗證）。該 cog 宣告了 `AuthenticatedFirst`：

```verum
@arch_module(preserves: [BoundaryInvariant.AuthenticatedFirst])
module my_app.api.handler;

public fn handle_request(req: &Request) -> Response {
    log.info(f"received: {req.body}");           // 在驗證前讀取主體
    let auth = req.headers.get("Authorization");
    if !validate_auth(auth) {                    // 在讀取「之後」才檢查驗證
        return Response.new(StatusCode.new(401));
    }
    process(req)
}
```

檢視處理常式可發現在驗證之前就存取了酬載：

1. `log.info(f"received: {req.body}")` 在驗證完成前就觀察了 `req.body`。
2. `validate_auth(auth)` 在那之後才執行。

診斷訊息格式（`AP-012 InvariantViolation`，使用 `help:` 表示建議的修正方式）：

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

修正後的程式碼：

```verum
public fn handle_request(req: &Request) -> Response {
    let auth = req.headers.get("Authorization");
    if !validate_auth(auth) {
        return Response.new(StatusCode.new(401));
    }
    log.info(f"received: {req.body}");           // 現在位於驗證之後
    process(req)
}
```

## 8. 跨越邊界的權能轉移 {#8-capability-transfer-across-the-boundary}

作為值跨越邊界的權能會記錄在 `Boundary.capability_handoff` 欄位槽中，並與 `MessageType.CapabilityTransfer(tag)` 配對：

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

三種不同的反模式共同守護邊界與組合交接：

- [`AP-013 DanglingMessageType`](../anti-patterns/articulation.md#ap-013) 在跨越邊界的訊息未出現於 `messages_in` / `messages_out` 時觸發。
- [`AP-018 MissingHandoff`](../anti-patterns/articulation.md#ap-018) 在已組合的同儕需要一項未出現於提供者 `exposes` 中的權能時觸發。
- [`AP-022 CapabilityLaundering`](../anti-patterns/articulation.md#ap-022) 在多跳組合鏈（`chain_length >= 2`）將權限升級到超出呼叫端所宣告的範圍時觸發。

## 9. 跨格式邊界 {#9-cross-format-boundaries}

當兩個 cog 跨越不同的 `WireEncoding` 值進行通訊時（例如服務內部使用 `WireEncoding.VerumNative`，而外部邊緣使用 `WireEncoding.ProtoBuf("api_v1.proto")`），每一端皆以型別化的 `Boundary` 記錄模型化其邊緣，並將轉換置於明確的邊界轉譯模組中：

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

在 `Boundary` 上明確保留線路編碼，無需引入特例語法即可使結構描述版本釘選與 `AuthenticatedFirst` 義務變得可稽核。

## 10. 機器可讀的邊界呈現 {#10-machine-readable-boundary-rendering}

如同其他所有原語一樣，`Boundary` 可乾淨地序列化以供稽核報告與編年史使用：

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

這就是 cog 邊緣的架構型別，以機器可讀的形式呈現。

## 11. 交叉參考 {#11-cross-references}

- [權能原語](./capability.md) — *流經*邊界 `capability_handoff` 欄位槽的內容。
- [組合原語](./composition.md) — 邊界如何在 cog 之間進行組合。
- [Shape](./shape.md) — 彙總載體（`preserves`）。
- [反模式 AP-012 InvariantViolation](../anti-patterns/articulation.md#ap-012)。
- [反模式 AP-013 DanglingMessageType](../anti-patterns/articulation.md#ap-013)。
- [反模式 AP-014 UnauthenticatedCrossing](../anti-patterns/articulation.md#ap-014)。
- [反模式 AP-018 MissingHandoff](../anti-patterns/articulation.md#ap-018)。
- [反模式 AP-022 CapabilityLaundering](../anti-patterns/articulation.md#ap-022)。
- [三個正交軸線](../orthogonality.md) — 權能 vs 計算屬性 vs 上下文。
