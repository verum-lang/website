---
sidebar_position: 5
title: "HTTP/3 服务器推送（RFC 9114 §4.6 + §7.2.5）"
description: "PushEmitter 预算追踪、PUSH_PROMISE 发送、推送流成帧、MAX_PUSH_ID 与 CANCEL_PUSH。"
status: partial
status_detail: "core.net.h3.{push, frame} 中的 PushEmitter、PushReservation 与推送帧编解码器在 core-tests/net/h3/push 与 core-tests/net/h3/frame 中具备部分解释器一致性覆盖；原生 AOT 对等性另行跟踪。"
locale: "zh"
canonicalId: "stdlib/net/http3/server-push"
canonicalSha256: "6dd26eb50482c0cd"
slug: "/zh/docs/stdlib/net/http3/server-push"
---

# HTTP/3 服务器推送 —— RFC 9114 §4.6 + §7.2.5 {#http-3-server-push-rfc-9114-4-6-7-2-5}

HTTP/3 服务器推送严格为显式启用（opt-in）：客户端通过 `MAX_PUSH_ID` 通告推送预算，服务器在现有请求流上通过 `PUSH_PROMISE` 预留并宣告推送，随后在专用的单向推送流（`0x01`）上交付被推送的响应。

## 快速开始 {#quick-start}

```verum
mount core.collections.List;
mount core.net.h3.frame.{encode_frame};
mount core.net.h3.push.{PushEmitter, PushError};

fn main() {
    let mut emitter = PushEmitter.new();
    let headers: List<Byte> = [0xD1_u8]; // QPACK 索引编码的 :method GET

    // 在客户端通过 MAX_PUSH_ID 授权之前，预留会因 BudgetExhausted 而失败。
    assert(emitter.reserve(headers.clone()) is Result.Err(PushError.BudgetExhausted { .. }));

    // 授权包含端点在内的推送 ID 0..=1，预留 ID 0，并编码其 PUSH_PROMISE 帧。
    emitter.grant(1_u64);
    let reservation = emitter.reserve(headers.clone()).unwrap();
    assert_eq(reservation.id(), 0_u64);

    let promise = reservation.into_frame();
    let mut wire: List<Byte> = List.new();
    encode_frame(&promise, &mut wire);
    assert(wire.len() > 0);

    // 追踪 CANCEL_PUSH 与客户端 GOAWAY 上限。
    emitter.mark_cancelled(1_u64);
    assert(emitter.is_cancelled(1_u64));
    emitter.mark_client_goneaway(1_u64);
    assert(emitter.reserve(headers) is Result.Err(PushError.ClientGoneAway));
    print(f"h3 push ok: {wire.len()}B\n");
}
```

## 生命周期 {#lifecycle}

```text
客户端                    服务器
------                    ------
MAX_PUSH_ID(n) --------->                           // 提升包含式预算上限
                        <----- PUSH_PROMISE(id, H)  // 在请求流上宣告
                        <----- push uni-stream (id) // 类型 0x01 + push_id + HEADERS + DATA
[可选]
CANCEL_PUSH(id) -------->                           // 拒绝待处理的推送
                        <----- CANCEL_PUSH(id)      // 服务器撤回推送
```

## `PushEmitter` (`core.net.h3.push`) {#pushemitter-core-net-h3-push}

`core.net.h3.push`（由 `core.net.h3` 重导出）提供了 `PushEmitter`、`PushReservation`、`PushError` 与 `PUSH_STREAM_TYPE`（`0x01_u8`）。

### API 摘要 {#api-summary}

| 符号 | 签名 / 职责 | 行为 |
|---|---|---|
| `PUSH_STREAM_TYPE` | `UInt8 = 0x01_u8` | 单向推送流前缀字节（RFC 9114 §6.2.2；`Byte` 是 `UInt8` 的别名）。 |
| `PushEmitter.new()` | `() -> PushEmitter` | 创建一个在调用 `grant(...)` 前无推送预算的发射器。 |
| `emitter.grant(max_id)` | `(&mut self, UInt64)` | 提升包含式 `MAX_PUSH_ID` 上限（绝不降低已有授权）。 |
| `emitter.reserve(headers)` | `(&mut self, List<Byte>) -> Result<PushReservation, PushError>` | 在预算内分配下一个推送 ID，或返回 `BudgetExhausted` / `ClientGoneAway`。 |
| `emitter.mark_cancelled(id)` / `is_cancelled(id)` | `(&mut self, UInt64)` / `(&self, UInt64) -> Bool` | 在打开推送流之前追踪 `CANCEL_PUSH` 帧。 |
| `emitter.mark_client_goneaway(max_id)` | `(&mut self, UInt64)` | 将后续预留限制在对端 `GOAWAY` 推送 ID 上限之内。 |
| `reservation.id()` / `into_frame()` | `(&self) -> UInt64` / `(self) -> H3Frame` | 读取已预留的推送 ID 或转换为 `H3Frame.PushPromiseFrame`。 |

- `PushEmitter.new()` 初始无客户端授权；在授权之前调用 `reserve(headers)` 会返回 `PushError.BudgetExhausted { requested, limit }`。
- `grant(max_id)` 设置包含式上限（`grant(0_u64)` 允许推送 ID `0`）。较低或重复的授权会保留已收到的最高上限。
- `reserve(encoded_headers)` 返回 `Result<PushReservation, PushError>`，提供 `id(&self) -> UInt64` 与 `into_frame(self) -> H3Frame`（生成 `H3Frame.PushPromiseFrame`；参见[快速开始](#quick-start)）。
- 在打开推送流之前，使用 `mark_cancelled(push_id)` 记录客户端取消，并使用 `is_cancelled(push_id)` 进行检查。
- 使用 `mark_client_goneaway(max_push_id)` 记录客户端的 `GOAWAY` 上限，使后续大于或等于 `max_push_id` 的预留请求返回 `PushError.ClientGoneAway`。`PushError.AlreadyCancelled(UInt64)` 可供集成层用于取消强制执行。
- `PushEmitter` 在本地追踪推送预算、取消记录与 `GOAWAY` 上限；`H3Connection.on_control_frame` 当前将 `MAX_PUSH_ID` 与 `CANCEL_PUSH` 作为无操作（no-op）接收而不会更新推送状态，因此接入 `PushEmitter` 以及端到端打开/写入推送单向流由服务器集成层处理。

## 线格式成帧 {#wire-framing}

### `PUSH_PROMISE` (`0x05`, §7.2.5) {#pushpromise-0x05-7-2-5}

```text
PUSH_PROMISE Frame {
    Type (i) = 0x05,
    Length (i),
    Push ID (i),
    Encoded Field Section (..),   // QPACK 编码的模拟请求头
}
```

### 推送单向流 (§4.6) {#push-unidirectional-stream-4-6}

```text
[varint 0x01]                     // STREAM_TYPE_PUSH / PUSH_STREAM_TYPE
[varint push_id]                  // 与 PUSH_PROMISE 匹配
[HEADERS 帧]                      // 被推送响应的状态与响应头
[DATA 帧 * N]                     // 被推送响应的主体
[可选尾部 HEADERS]
```

`core.net.h3.frame` 提供了 `STREAM_TYPE_PUSH`、`UniStreamType.PushStream(UInt64)`、`encode_stream_type` 与 `decode_stream_type`。

### `MAX_PUSH_ID` (`0x0D`) 与 `CANCEL_PUSH` (`0x03`) {#maxpushid-0x0d-and-cancelpush-0x03}

- **`H3Frame.MaxPushIdFrame(id)`**：由客户端在其控制流上发送，用于允许最大至 `id`（含）的推送 ID。未发送 `MAX_PUSH_ID` 时服务器推送保持禁用。
- **`H3Frame.CancelPushFrame(push_id)`**：由任一端发送以取消待处理的推送。如果服务器已经打开该推送流，则会使用 `H3ErrorCode.H3_REQUEST_CANCELLED`（`0x010C`）重置该流。

## 另请参阅 {#see-also}

- [`core.net.h3` 概览](/zh/docs/stdlib/net/http3/) — 模块总览与一致性状态。
- [HTTP/3 帧](/zh/docs/stdlib/net/http3/frames) — 控制流与单向流类型。
- [QPACK](/zh/docs/stdlib/net/http3/qpack) — 为 `PUSH_PROMISE` 编码模拟请求头。
