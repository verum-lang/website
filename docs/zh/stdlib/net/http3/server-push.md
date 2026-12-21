---
sidebar_position: 5
title: HTTP/3 服务器推送 (RFC 9114 §4.6 + §7.2.5)
description: PUSH_PROMISE 发送、push_id 生命周期、MAX_PUSH_ID 预算以及 CANCEL_PUSH。
locale: "zh"
canonicalId: "stdlib/net/http3/server-push"
canonicalSha256: "c1b695626a431e12"
slug: "/zh/docs/stdlib/net/http3/server-push"
---

# HTTP/3 服务器推送 — RFC 9114 §4.6 + §7.2.5 {#http-3-server-push-rfc-9114-4-6-7-2-5}

服务器推送允许源站在客户端发起请求之前主动发送客户端所需的响应。HTTP/3 显式界定了服务器推送的作用域：客户端通过宣告 `MAX_PUSH_ID` 上限来选择启用，服务器在已有请求流上使用 `PUSH_PROMISE` 宣告推送，并通过专用的单向推送流交付被推送的响应。

## 生命周期 {#lifecycle}

```
客户端                    服务器
──────                    ──────
MAX_PUSH_ID(n) ────────►                          ← 提升预算上限
                        ◄──── PUSH_PROMISE(id,H)   ← 在请求流上宣告
                        ◄──── 推送流 (id)         ← 打开单向流（类型 0x01）
                              [push_id][HEADERS][DATA...]
[可选]
CANCEL_PUSH(id) ───────►                          ← 拒绝待处理的推送
                        ◄──── CANCEL_PUSH(id)    ← 服务器撤回推送
```

## PushEmitter (RFC 9114 §4.6) {#pushemitter-rfc-9114-4-6}

`core.net.h3.push`（由 `core.net.h3.*` 重新导出）提供 `PushEmitter`、`PushReservation`、`PushError` 和 `PUSH_STREAM_TYPE`。

`PushEmitter.new()` 初始时没有客户端授权。在收到授权前调用 `reserve(headers)` 会返回 `PushError.BudgetExhausted { requested, limit }`。`grant(0)` 允许为推送 ID `0` 进行一次预留；更高的上限包含所宣告的 ID 本身。重复调用 `grant` 或传入更小的值会保留已经收到的最高上限。

成功调用 `reserve(encoded_headers)` 会返回一个 `PushReservation`：

- `id(&self) -> UInt64` 返回分配的推送 ID。
- `into_frame(self) -> H3Frame` 返回一个 `H3Frame.PushPromiseFrame`，其中包含推送 ID 以及传给 `reserve` 的经 QPACK 编码的请求头。

将生成的帧传给 `core.net.h3.frame.encode_frame(&frame, &mut out)`，即可在原始请求流上序列化 `PUSH_PROMISE`：

```verum
mount core.collections.List;
mount core.net.h3.frame.{encode_frame};
mount core.net.h3.push.{PushEmitter, PushError};

let mut emitter = PushEmitter.new();
emitter.grant(3_u64);

let headers: List<Byte> = [0xD1_u8]; // QPACK indexed :method GET
let reservation = emitter.reserve(headers)?;
let push_id = reservation.id();

let promise = reservation.into_frame();
let mut wire: List<Byte> = List.new();
encode_frame(&promise, &mut wire);
```

当客户端取消某个推送 ID 时，使用 `mark_cancelled(push_id)` 记录该取消状态，并在打开或写入推送流之前检查 `is_cancelled(push_id)`。`mark_client_goneaway(max_push_id)` 记录客户端的 `GOAWAY` 阈值，使后续大于等于 `max_push_id` 的预留都返回 `PushError.ClientGoneAway`。`PushError` 还定义了 `AlreadyCancelled(UInt64)`，供调用方在集成层执行取消检查时使用。

`PushEmitter` 在本地管理服务器端的推送 ID 预算、取消集合以及 `GOAWAY` 上限；`H3Connection` 在控制流上接收 `CANCEL_PUSH` 和 `MAX_PUSH_ID` 帧，而端到端打开并写入单向推送流由调用方或服务器集成层驱动。

## PUSH_PROMISE 帧 (§7.2.5) {#pushpromise-frame-7-2-5}

```
PUSH_PROMISE Frame {
    Type (i) = 0x05,
    Length (i),
    Push ID (i),
    Encoded Field Section (..)   ← QPACK 字段区段
}
```

在*请求流*（而非推送流）上发送。`Push ID` 标识承载响应的是哪条单向推送流。`Encoded Field Section` 是服务器模拟的*请求*头部的 QPACK 字段区段。

## 推送单向流主体 (§4.6) {#push-uni-stream-body-4-6}

```
[varint 0x01]                   ← 流类型 = 推送流
[varint push_id]                ← 对应 PUSH_PROMISE
[HEADERS frame]                 ← 响应状态 + 响应头
[DATA frame × N]                ← 响应体
[optional TRAILERS]
```

`core.net.h3.push.PUSH_STREAM_TYPE` 定义了流类型字节 `0x01_u8`。`core.net.h3.frame` 还提供 `STREAM_TYPE_PUSH`、`UniStreamType.PushStream(UInt64)`、`encode_stream_type` 和 `decode_stream_type`，用于封装和解析单向流前缀。

## MAX_PUSH_ID 帧 (§7.2.7) {#maxpushid-frame-7-2-7}

```
MAX_PUSH_ID Frame {
    Type (i) = 0x0D,
    Length (i),
    Max Push ID (i),
}
```

客户端在其控制流上发送 `H3Frame.MaxPushIdFrame(id)` 来提高上限。服务器可以使用不超过（含）该宣告最大值的推送 ID。

## CANCEL_PUSH 帧 (§7.2.3) {#cancelpush-frame-7-2-3}

```
CANCEL_PUSH Frame {
    Type (i) = 0x03,
    Length (i),
    Push ID (i),
}
```

任一对等方都可以发送 `H3Frame.CancelPushFrame(push_id)`：客户端用于拒绝待处理的承诺，服务器用于在打开推送流之前撤回承诺。如果服务器已经打开了该推送流，则使用 `H3ErrorCode.H3_REQUEST_CANCELLED`（`0x010C`）重置该流。

## 配置 {#configuration}

客户端只需不发送 `MAX_PUSH_ID`，即可保持服务器推送处于禁用状态。服务器可以忽略 `PushError.BudgetExhausted` 或 `PushError.ClientGoneAway` 预留错误，继续响应原始请求而不执行推送。

## 参考 {#references}

- `core/net/h3/push.vr`
- `vcs/specs/L2-standard/net/h3/push_emitter_typecheck.vr`
- `core/net/h3/frame.vr` — `PUSH_PROMISE` / `CANCEL_PUSH` / `MAX_PUSH_ID` 与 `UniStreamType` 编码器
- `vcs/specs/L2-standard/net/h3/frame_encode_kat.vr` — `PUSH_PROMISE` + `CANCEL_PUSH` + `MAX_PUSH_ID` 逐字节精确 KAT
