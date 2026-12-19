---
sidebar_position: 5
title: HTTP/3 服务器推送 (RFC 9114 §4.6 + §7.2.5)
description: PUSH_PROMISE 发送、push_id 生命周期、MAX_PUSH_ID 预算以及 CANCEL_PUSH。
locale: "zh"
canonicalId: "stdlib/net/http3/server-push"
canonicalSha256: "dbebc3c33830ba5c"
slug: "/zh/docs/stdlib/net/http3/server-push"
---

# HTTP/3 服务器推送 — RFC 9114 §4.6 + §7.2.5 {#http-3-server-push-rfc-9114-4-6-7-2-5}

服务器推送允许源站在客户端请求之前主动发送其所需的资源。与 HTTP/2 推送（在实践中已被淘汰）不同，HTTP/3 推送的作用域界定清晰：客户端通过 `MAX_PUSH_ID` 显式选择启用，服务器使用 `PUSH_PROMISE` 宣告，并且服务器为每个资源打开一条推送单向流。

## 生命周期 {#lifecycle}

```
Client                    Server
──────                    ──────
MAX_PUSH_ID(n) ────────►                          ← 提升预算上限
                        ◄──── PUSH_PROMISE(id,H)   ← 在请求流上宣告
                        ◄──── push stream id=1   ← 打开单向流 (类型 0x01)
                              [push_id][HEADERS][DATA...]
[可选]
CANCEL_PUSH(id) ───────►                          ← 拒绝未完成的推送
                        ◄──── CANCEL_PUSH(id)    ← 服务器撤回
```

## PushEmitter (RFC 9114 §4.6) {#pushemitter-rfc-9114-4-6}

`PushEmitter.new()` 初始时没有客户端授权。在对端通告最大推送 ID 之前，`reserve(headers)` 会返回 `PushError.BudgetExhausted`。`grant(0)` 允许恰好一次预留（对应 ID 0）。更高的上限包含所通告的 ID 本身。重复授予或传入更低的值会保留已收到的最高上限。

预留成功后，可通过 `id()` 获取其 ID。将其 `into_frame()` 的结果传给 `encode_frame`，即可在请求流上写入一条 PUSH_PROMISE。该帧携带相同的 ID 以及传给 `reserve` 的 QPACK 标头字节。解释器可以编码这些帧。在 macOS 上，本地调用 `encode_frame` 可能会以退出码 1 终止程序，即便对于单字节的 DATA 帧也是如此。

当客户端取消某个 ID 时，将其传给 `mark_cancelled(id)`，并在继续发送数据前检查 `is_cancelled(id)`。`mark_client_goneaway(cap)` 会拒绝后续所有大于或等于 `cap` 的预留请求。

## PUSH_PROMISE 帧 (§7.2.5) {#pushpromise-frame-7-2-5}

```
PUSH_PROMISE Frame {
    Type (i) = 0x05,
    Length (i),
    Push ID (i),
    Encoded Field Section (..)   ← QPACK 字段节
}
```

在*请求流*（而非推送流）上发出。`Push ID` 用于标识后续由哪条推送单向流承载响应。`Encoded Field Section` 是服务器正在模拟的*请求*标头的 QPACK 线格式。

## 推送单向流主体 (§4.6) {#push-uni-stream-body-4-6}

```
[varint 0x01]                   ← 流类型 = Push Stream（推送流）
[varint push_id]                ← 与 PUSH_PROMISE 匹配
[HEADERS frame]                 ← 响应状态 + 响应标头
[DATA frame × N]                ← 响应主体
[可选 TRAILERS]
```

## MAX_PUSH_ID 帧 (§7.2.7) {#maxpushid-frame-7-2-7}

```
MAX_PUSH_ID Frame {
    Type (i) = 0x0D,
    Length (i),
    Max Push ID (i),
}
```

客户端通过发送 MAX_PUSH_ID 来提高上限。服务器可以使用不超过（含）所通告最大值的 ID。

## CANCEL_PUSH 帧 (§7.2.3) {#cancelpush-frame-7-2-3}

```
CANCEL_PUSH Frame {
    Type (i) = 0x03,
    Length (i),
    Push ID (i),
}
```

任意对端均可发送：客户端用于拒绝未完成的承诺；服务器用于在打开推送流之前撤回承诺。如果服务器已经打开该流，则使用 `H3_REQUEST_CANCELLED` 重置。

## 配置 {#configuration}

客户端可以通过省略 MAX_PUSH_ID 来保持服务器推送处于禁用状态。服务器可以跳过被拒绝的预留，并继续处理原始请求。

## 参考资料 {#references}

- `core/net/h3/push.vr`
- `vcs/specs/L2-standard/net/h3/push_emitter_typecheck.vr`
- `core/net/h3/frame.vr` — PUSH_PROMISE / CANCEL_PUSH / MAX_PUSH_ID 编码器
- `vcs/specs/L2-standard/net/h3/frame_encode_kat.vr` — PUSH_PROMISE + CANCEL_PUSH + MAX_PUSH_ID 逐字节精确测试
