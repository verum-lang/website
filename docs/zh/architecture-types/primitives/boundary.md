---
sidebar_position: 3
title: "Boundary——类型化的跨 cog 通信"
description: "Boundary 原语：每一条跨越 cog 边缘的消息都必须经过由消息种类、不变量、线缆编码与物理层构成的类型化规范。"
slug: "/zh/docs/architecture-types/primitives/boundary"
locale: "zh"
canonicalId: "architecture-types/primitives/boundary"
canonicalSha256: "ac4162aa954df659"
---

# Boundary——类型化的跨 cog 通信 {#boundary-typed-cross-cog-traffic}

在 ATS-V 中，**边界（boundary）**是 cog 的边缘：即数据从 cog 内部跨越到外部（或反之）的界点。`Boundary` 记录类型描述了*什么*跨越了边缘，以及*在何种规范下*跨越。如果说[Capability 原语](./capability.md)回答的是“这个 cog 可以*做什么*？”，那么 Boundary 原语回答的就是“什么跨越了 cog 的*边缘*，以及如何跨越？”

边界通过本体论反模式谱带接受类型化检查：[`AP-012 InvariantViolation`](../anti-patterns/articulation.md#ap-012)（声明的 `preserves` 不变量未被遵守）、[`AP-013 DanglingMessageType`](../anti-patterns/articulation.md#ap-013)（未声明的跨模块消息类型）以及 [`AP-014 UnauthenticatedCrossing`](../anti-patterns/articulation.md#ap-014)（缺少 `AuthenticatedFirst` 的网络边界）。

## 1. Boundary 记录类型 {#1-the-boundary-record}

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

`core.architecture.types.Boundary`（镜像 `verum_kernel::arch::Boundary`）中的六个字段各自承载跨边缘规范的一个不同侧面。

## 2. `MessageType`——跨越边界的消息种类 {#2-messagetype-what-kinds-of-message-cross}

```verum
public type MessageType is
    | TypedMessage(Text, Text)
    | CapabilityTransfer(Text)
    | ControlFrame(Text)
    | RawMessage;
```

四种变体（在内核侧镜像为 `Typed { name, schema_hash }`、`CapabilityTransfer { capability_tag }`、`Control { kind }` 与 `Raw`）：

- **`TypedMessage(name, schema_hash)`** —— 具有稳定名称与模式标识符的结构化值（例如 `("UserCreated", "user_v3.proto")`）。这是应用消息的标准形式。
- **`CapabilityTransfer(capability_tag)`** —— 跨越边界移交的能力。跨越边界的能力会与普通数据分开跟踪，并呈现在架构审计中。
- **`ControlFrame(kind)`** —— 在协议中承载控制信号的协议级帧（`ack`、`ping`、握手、心跳）。
- **`RawMessage`** —— 不透明字节；用于模式对验证器未知的外部协议。

如果在 `messages_in` 中列出了 `RawMessage`，即表示该 `Boundary` 接受不透明字节，并放弃对这些消息执行更严格的模式检查。跨越边界发送或接收未声明的消息类型会触发 [`AP-013 DanglingMessageType`](../anti-patterns/articulation.md#ap-013)。

## 3. `BoundaryInvariant`——跨越边缘必须保持的性质 {#3-boundaryinvariant-what-must-hold-across-the-edge}

```verum
public type BoundaryInvariant is
    | AllOrNothing
    | DeterministicSerialisation
    | AuthenticatedFirst
    | BackpressureHonoured
    | CustomInvariant(Text);
```

五项规范不变量：

- **`AllOrNothing`** —— 原子性：要么整条消息跨越边缘，要么完全不跨越。入站消息的部分读取或出站消息的部分写入均会违反该不变量。
- **`DeterministicSerialisation`** —— 相同的值每次都序列化为完全相同的字节。非规范编码（例如在序列化负载中使用无序 `Map` 迭代顺序）会违反该不变量。
- **`AuthenticatedFirst`** —— 认证必须在处理任何有效负载字节之前完成。在内核反模式检查器（`verum_kernel::arch_anti_pattern`）中，省略 `AuthenticatedFirst` 的网络边界会触发 [`AP-014 UnauthenticatedCrossing`](../anti-patterns/articulation.md#ap-014)，而失败的不变量条目会触发 [`AP-012 InvariantViolation`](../anti-patterns/articulation.md#ap-012)。（目前这三项边界检查——`AP-012`、`AP-013`、`AP-014`——通过 `arch_probe` 与内核单元测试驱动；`phase_ats_v` 与 `verum audit --arch-corpus` 尚未从函数体遍历填充其 `DiagnosticContext` 输入。）
- **`BackpressureHonoured`** —— 出站写入尊重流控信号且不使用无界队列；违反该性质会触发 `AP-012 InvariantViolation`。
- **`CustomInvariant(name)`** —— 在审计时解析的项目特定具名不变量。

## 4. `WireEncoding`——字节的布局方式 {#4-wireencoding-how-bytes-are-laid-out}

```verum
public type WireEncoding is
    | VerumNative
    | ProtoBuf(Text)
    | JsonEncoding(Text)
    | MsgPack
    | RawBytes;
```

五种编码（在内核侧镜像为 `VerumNative`、`ProtoBuf { schema_path }`、`Json { schema_url }`、`MsgPack` 与 `RawBytes`）：

- **`VerumNative`** —— Verum 的规范二进制编码；Verum 内部通信的默认选项。
- **`ProtoBuf(schema_path)`** —— 引用 `.proto` 模式路径的 Protocol Buffers。
- **`JsonEncoding(schema_url)`** —— 引用 JSON Schema URL 或规范的 JSON。
- **`MsgPack`** —— MessagePack 编码。
- **`RawBytes`** —— 不透明字节；除非显式说明理由，否则会被标记。

线缆编码与 `BoundaryInvariant` 存在交互：`VerumNative` 直接支持确定性序列化，而 `JsonEncoding` 则需要显式的规范化步骤（例如按键排序）才能满足 `DeterministicSerialisation`。

## 5. `BoundaryPhysicalLayer`——边界所处的位置 {#5-boundaryphysicallayer-where-the-boundary-lives}

```verum
public type BoundaryPhysicalLayer is
    | Intracrate
    | Intracess
    | Ipc
    | NetworkLayer;
```

四个物理层（内核侧将第四个变体命名为 `BoundaryPhysicalLayer::Network`）：

- **`Intracrate`** —— 位于单个 Verum 编译单元内部。跨越边界即是一次直接调用。
- **`Intracess`** —— 位于单个操作系统进程内部，跨越 cog 或线程（例如经由通道）。
- **`Ipc`** —— 跨越同一主机上的两个操作系统进程（Unix 域套接字、共享内存或管道）。
- **`NetworkLayer`** —— 经由网络协议（TCP、UDP、TLS、QUIC、HTTP、gRPC、WebSocket、MQTT、AMQP）跨越主机。网络边界要求声明 `BoundaryInvariant.AuthenticatedFirst`（`AP-014`）。

物理层约束了哪些 `WireEncoding` 与 `BoundaryInvariant` 是恰当的。`Intracrate` 边界通常使用 `VerumNative` 与 `AllOrNothing`；`NetworkLayer` 边界则需要显式的序列化、认证与背压纪律。

## 6. `Shape.preserves` 字段 {#6-the-shape-preserves-field}

在 `@arch_module(...)` 中，cog 通过 `preserves` 字段声明其公开表面所保持的边界不变量：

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

`preserves` 字段是承载于 `ModuleShape`（内核 `Shape.preserves`）上的可检查不变量声明。完整的 `Boundary` 记录（包含 `messages_in`、`messages_out`、`capability_handoff`、`wire_encoding` 与 `physical_layer`）位于 `core.architecture.types.Boundary` 中，并输入到内核的 `DiagnosticContext` 边界检查中（`boundary_invariant_status`、`dangling_message_types` 与 `network_boundaries_without_auth`）。

## 7. 边界检查实战 {#7-the-boundary-check-in-action}

下面是 `verum_kernel::arch_anti_pattern` 所强制执行的 `AP-012 InvariantViolation` 契约示例（注意 `phase_ats_v` 与 `verum audit --arch-corpus` 目前尚未从函数体遍历填充 `boundary_invariant_status`——当前该谓词通过 `arch_probe` 与内核单元测试驱动）。cog 声明了 `AuthenticatedFirst`：

```verum
@arch_module(preserves: [BoundaryInvariant.AuthenticatedFirst])
module my_app.api.handler;

public fn handle_request(req: &Request) -> Response {
    log.info(f"received: {req.body}");           // 在认证之前读取消息体
    let auth = req.headers.get("Authorization");
    if !validate_auth(auth) {                    // 认证检查位于读取之后
        return Response.new(StatusCode.new(401));
    }
    process(req)
}
```

检查处理函数可以看到在认证之前就访问了有效负载：

1. `log.info(f"received: {req.body}")` 在认证完成前观测了 `req.body`。
2. `validate_auth(auth)` 在此之后才运行。

诊断输出格式（`AP-012 InvariantViolation`，使用 `help:` 表示建议的修复方式）：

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

修复后的代码：

```verum
public fn handle_request(req: &Request) -> Response {
    let auth = req.headers.get("Authorization");
    if !validate_auth(auth) {
        return Response.new(StatusCode.new(401));
    }
    log.info(f"received: {req.body}");           // 现在位于认证之后
    process(req)
}
```

## 8. 跨边界的能力转移 {#8-capability-transfer-across-the-boundary}

作为值跨越边界的能力会记录在 `Boundary.capability_handoff` 槽位中，并与 `MessageType.CapabilityTransfer(tag)` 配对：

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

三种不同的反模式守护着边界与组合交接：

- [`AP-013 DanglingMessageType`](../anti-patterns/articulation.md#ap-013) 在跨越边界的消息未出现在 `messages_in` / `messages_out` 中时触发。
- [`AP-018 MissingHandoff`](../anti-patterns/articulation.md#ap-018) 在参与组合的对等方所需的能力未出现在提供方的 `exposes` 中时触发。
- [`AP-022 CapabilityLaundering`](../anti-patterns/articulation.md#ap-022) 在多跳组合链（`chain_length >= 2`）将权限提升至超出调用方声明范围时触发。

## 9. 跨格式边界 {#9-cross-format-boundaries}

当两个 cog 跨越不同的 `WireEncoding` 值通信时（例如服务内部使用 `WireEncoding.VerumNative`，而在外部边缘使用 `WireEncoding.ProtoBuf("api_v1.proto")`），两侧分别用带类型的 `Boundary` 记录为其边缘建模，并将转换逻辑放置在显式的边界转换模块中：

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

在 `Boundary` 上保持线缆编码显式化，使模式版本锚定与 `AuthenticatedFirst` 义务无需引入特例语法即可接受审计。

## 10. 机器可读的边界呈现 {#10-machine-readable-boundary-rendering}

与其他所有原语一样，`Boundary` 能够干净地序列化以供审计报告与编年史使用：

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

这就是 cog 边缘的架构类型，已转化为机器可读的形式。

## 11. 交叉引用 {#11-cross-references}

- [Capability 原语](./capability.md) —— *穿过*边界 `capability_handoff` 槽位流动的内容。
- [Composition 原语](./composition.md) —— 边界如何在 cog 之间组合。
- [Shape](./shape.md) —— 聚合载体（`preserves`）。
- [反模式 AP-012 InvariantViolation](../anti-patterns/articulation.md#ap-012)。
- [反模式 AP-013 DanglingMessageType](../anti-patterns/articulation.md#ap-013)。
- [反模式 AP-014 UnauthenticatedCrossing](../anti-patterns/articulation.md#ap-014)。
- [反模式 AP-018 MissingHandoff](../anti-patterns/articulation.md#ap-018)。
- [反模式 AP-022 CapabilityLaundering](../anti-patterns/articulation.md#ap-022)。
- [三条正交轴](../orthogonality.md) —— 能力 vs 属性 vs 上下文。
