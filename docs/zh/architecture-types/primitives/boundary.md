---
sidebar_position: 3
title: "Boundary——类型化的跨 cog 通信"
description: "Boundary 原语：每一条跨越 cog 边缘的消息都必须经过由消息种类、不变量、线缆编码与物理层构成的类型化规范。"
slug: "/zh/docs/architecture-types/primitives/boundary"
locale: "zh"
canonicalId: "architecture-types/primitives/boundary"
canonicalSha256: "997d1f596cb042a5"
---

# Boundary——类型化的跨 cog 通信 {#boundary-typed-cross-cog-traffic}

在 ATS-V 中，**边界（boundary）**是 cog 的边缘：即数据从 cog 内部跨越到外部（或反之）的界点。`Boundary` 记录类型描述了*什么*跨越了边缘，以及*在何种规范下*跨越。如果说[Capability 原语](./capability.md)回答的是“这个 cog 可以*做什么*？”，那么 Boundary 原语回答的就是“什么跨越了 cog 的*边缘*，以及如何跨越？”

边界是类型化的、在编译期接受检查，并且在 [`AP-002 BoundaryViolation`](../anti-patterns/classical.md#ap-002) 反模式中承担承重作用。每一个从 cog 外部接收参数或向外部返回值的公开函数，都必须通过 Boundary 检查。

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

六个字段各自承载跨边缘规范的一个不同侧面。

## 2. `MessageType`——跨越边界的消息种类 {#2-messagetype-what-kinds-of-message-cross}

```verum
public type MessageType is
    | TypedMessage(name: Text, schema: Text)
    | CapabilityTransfer(cap: Text)
    | ControlFrame(name: Text)
    | RawMessage;
```

四种类型：

- **TypedMessage(name, schema)** —— 具有稳定模式（schema）的值（例如 `("UserCreated", "user_v3.proto")`）。这是应用消息最常见的情况。
- **CapabilityTransfer(cap)** —— 跨越边界移交的能力。跨越边界的能力会与普通数据分开跟踪；可通过 `verum audit --arch-discharges` 枚举能力转移的审计编年史。
- **ControlFrame(name)** —— 协议级帧（握手、确认、心跳），不携带有效负载，但参与协议状态流转。
- **RawMessage** —— 不透明字节；用于模式对验证器未知的外部协议。

如果在 `messages_in` 中列出了 `RawMessage`，即表示边界声明“我接受不透明字节”，从而放弃对这些消息的更严格检查。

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

- **AllOrNothing** —— 原子性：要么整条消息跨越边缘，要么完全不跨越。编译器会拒绝入站消息的部分读取和出站消息的部分写入。
- **DeterministicSerialisation** —— 相同的值每次都序列化为完全相同的字节。编译器会拒绝非规范编码（例如在序列化负载中使用 HashMap 迭代顺序）。
- **AuthenticatedFirst** —— 第一个被处理的字节必须参与认证。在完成认证握手之前读取负载字节的函数体将触发 `AP-002 BoundaryViolation`。
- **BackpressureHonoured** —— 函数尊重流控信号；不检查接收方背压标志即向出站写入的函数体将触发 `AP-002`。
- **CustomInvariant(name)** —— 项目特定的不变量；该不变量的消解由项目自身负责。

## 4. `WireEncoding`——字节的布局方式 {#4-wireencoding-how-bytes-are-laid-out}

```verum
public type WireEncoding is
    | VerumNative
    | ProtoBuf(Text)
    | JsonEncoding(Text)
    | MsgPack
    | RawBytes;
```

五种编码：

- **VerumNative** —— Verum 的规范二进制编码。这是 Verum 内部通信的默认选项。
- **ProtoBuf(schema)** —— 带有指定模式的 Google Protocol Buffers。验证器会读取模式并确认 cog 的消息类型与模式一致。
- **JsonEncoding(schema)** —— 带有 JSON-Schema 或 TypeScript 声明的 JSON。模式验证方式与 ProtoBuf 相同。
- **MsgPack** —— MessagePack 规范编码。
- **RawBytes** —— 不透明字节；验证器不检查模式一致性。

线缆编码决定了哪些 `BoundaryInvariant` 是可采纳的。`VerumNative` 编码按构造即满足 `DeterministicSerialisation`；而 `JsonEncoding` 若没有显式的规范化步骤则不满足该不变量（对象键序由实现定义）。

## 5. `BoundaryPhysicalLayer`——边界所处的位置 {#5-boundaryphysicallayer-where-the-boundary-lives}

```verum
public type BoundaryPhysicalLayer is
    | Intracrate
    | Intracess
    | Ipc
    | NetworkLayer;
```

四个物理层：

- **Intracrate** —— 边界位于单个 Verum 编译单元内部。跨越边界即是一次函数调用。
- **Intracess** —— 边界位于单个操作系统进程内部，可能跨越线程。跨越边界可能涉及通道（channel）操作。
- **Ipc** —— 边界跨越同一主机上的两个操作系统进程。跨越涉及 Unix 域套接字、共享内存或类似机制。
- **NetworkLayer** —— 边界跨越主机。跨越涉及 TCP / UDP / Unix-socket / TLS / QUIC / HTTP / gRPC 调用。

物理层约束了哪些 `WireEncoding` 和 `BoundaryInvariant` 是合理的。`Intracrate` 边界通常使用 `VerumNative` 与 `AllOrNothing`；`NetworkLayer` 边界通常使用序列化格式与显式背压。

## 6. `Shape.preserves` 字段 {#6-the-shape-preserves-field}

cog 的 `@arch_module(...)` 注解并不显式声明完整的 `Boundary` 记录，而是声明该 cog 公开接口所保持的*不变量*：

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

编译器会根据 cog 的公开函数签名（消息类型）、项目级线缆编码配置以及 cog 的物理层，综合生成完整的 `Boundary`。`preserves` 字段即是*可检查的声明*——断言所有公开函数都遵守这些不变量。

## 7. 边界检查实战 {#7-the-boundary-check-in-action}

下面是一个附带诊断信息的完整示例。cog 声明了 `AuthenticatedFirst`：

```verum
@arch_module(preserves: [BoundaryInvariant.AuthenticatedFirst])
module my_app.api.handler;

public fn handle_request(req: &Request) -> Response {
    log.info(f"received: {req.body}");           // <-- 读取消息体
    let auth = req.headers.get("Authorization");
    if !validate_auth(auth) {                    // <-- 在读取之后才执行认证检查
        return Response.new(StatusCode.new(401));
    }
    process(req)
}
```

编译器按顺序遍历函数体：

1. `log.info(f"received: {req.body}")` —— 读取 `req.body`。编译器将其记录为对入站消息内容的首次观测。
2. `validate_auth(auth)` —— 本应作为认证器。但编译器已经在第 1 步记录了一次内容读取。

诊断输出：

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

边界检查按源码顺序遍历函数体；诊断信息会精准定位到违反不变量的*第一处*操作，这通常也是最容易修复的位置。

## 8. 跨边界的能力转移 {#8-capability-transfer-across-the-boundary}

能力可以通过 `capability_handoff` 槽位显式地跨越边界。该槽位使能力转移成为一个类型化事件：

```verum
@arch_module(
    preserves: [BoundaryInvariant.AllOrNothing],
    // 隐式规则：capability_handoff 会将出现在公开函数签名中的
    // 每一个 Capability 列为 MessageType.CapabilityTransfer
)
module my_app.session_factory;

public fn create_session(...) -> SessionToken {
    SessionToken { capability: Capability.Read(ResourceTag.Database("user_data")) }
}
```

编译器读取函数的返回类型，发现一个 `Capability` 值，并将对应的 `CapabilityTransfer` 添加到 cog 的有效 `messages_out` 中。审计编年史会记录每一次能力移交。

当某个能力在穿过未标记边界时被*擦除*——即 cog 的 `messages_out` 未列出对应的 `CapabilityTransfer`，但函数体却返回了一个 Capability 值时，[`AP-022 CapabilityLaundering`](../anti-patterns/articulation.md#ap-022) 就会触发。编译器会检测出这一遗漏。

## 9. 跨格式边界——桥接属性 {#9-cross-format-boundaries-the-bridge-attribute}

当两个 cog 使用不同的 `WireEncoding` 时，组合它们需要一个显式桥接：

```verum
@arch_module(wire_encoding: WireEncoding.VerumNative)
module my_app.internal;

@arch_module(wire_encoding: WireEncoding.ProtoBuf("api_v1.proto"))
module my_app.external;

@bridge_encoding(from: WireEncoding.VerumNative,
                 to:   WireEncoding.ProtoBuf("api_v1.proto"))
public fn translate(internal: InternalMsg) -> ExternalMsg;
```

桥接函数本身也是一个架构制品，并作为一项引用在 `--framework-axioms` 清单中接受审计。

## 10. 边界的 `[I]` 呈现形式 {#10-the-boundary-s-i-rendering}

与所有其他原语一样，Boundary 会呈现在审计编年史中。一个 cog 的 Boundary 渲染如下：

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
- [Shape](./shape.md) —— 聚合载体。
- [反模式 AP-002 BoundaryViolation](../anti-patterns/classical.md#ap-002)。
- [反模式 AP-022 CapabilityLaundering](../anti-patterns/articulation.md#ap-022)。
- [三条正交轴](../orthogonality.md) —— 边界 vs 属性 vs 上下文。
