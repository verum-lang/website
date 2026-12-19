---
sidebar_position: 4
title: "HTTP 优先级（RFC 9218）"
description: "结构化头部 Priority 值、PRIORITY_UPDATE 帧以及调度器集成。"
locale: "zh"
canonicalId: "stdlib/net/http3/priority"
canonicalSha256: "72733f257e60a329"
slug: "/zh/docs/stdlib/net/http3/priority"
---

# HTTP 优先级 — RFC 9218 {#http-priority-rfc-9218}

RFC 9218 定义了一套小巧、跨版本的优先级方案，取代了 HTTP/2 的流依赖树。同一套方案同时适用于 HTTP/2（RFC 9113 §5.3.2）和 HTTP/3（本模块）。

## 类型化优先级 {#typed-priority}

`H3Priority.default()` 返回紧急度为 3 且禁用增量交付的值。`H3Priority.new(urgency, incremental)` 将紧急度钳位至 7，其中 0 为最高优先级。使用 `urgency()` 和 `is_incremental()` 读取这两个值。

## Priority 头（§4） {#priority-header-4}

线缆形式是在请求或响应头中发出的结构化字段（Structured Field）字典：

```
priority: u=3, i
priority: u=0               ← 最高紧急度，非增量
priority: u=6, i=?0         ← 显式声明“非增量”
```

解析器：

```verum
mount core.net.h3.priority.{H3Priority, parse_header, encode_header};

let p = parse_header("u=0, i".as_bytes()).unwrap();
assert(p.urgency() == 0_u8);
assert(p.is_incremental());

let hdr_value = encode_header(&p);       // 编码后的头字节
```

静默容错规则（§4.2）：

- 未知的字典键会被忽略。
- `parse_header` 会拒绝超出范围的紧急度。当解析失败时，Weft 的 `PrioritySlot` 使用其默认值。使用 `is_explicit()` 检查是否使用了已解析的值，并使用 `into_h3_priority()` 获取该值。
- 缺失的键回退到默认值。

参见 [`priority_rfc9218`](#references)。

## `PRIORITY_UPDATE` 帧（§7） {#priorityupdate-frame-7}

客户端与服务端可以随时通过控制流帧更新正在处理的流或推送的优先级：

```
PRIORITY_UPDATE（请求流） — 帧类型 0xF0700
PRIORITY_UPDATE（推送 ID） — 帧类型 0xF0701

Frame Payload {
    Prioritized Element ID (i),     ← stream_id 或 push_id
    Priority Field Value (..)       ← 结构化头字节
}
```

这些帧类型是具有 GREASE 规格的 varint（在线缆上 ≥ 4 字节），表示“扩展字段，可缺省”（参见 §7.2.8）。

ADT：

```verum
public type PriorityUpdate is {
    target: PriorityUpdateTarget,   // Request(stream_id) | Push(push_id)
    field_value: List<Byte>,        // 原始 Priority 字段值
};

implement PriorityUpdate {
    public fn priority(&self) -> Result<H3Priority, PriorityParseError>;
    public fn with_priority(target: PriorityUpdateTarget, p: &H3Priority)
        -> PriorityUpdate;
}

public const PRIORITY_UPDATE_REQUEST: UInt64 = 0xF0700;
public const PRIORITY_UPDATE_PUSH:    UInt64 = 0xF0701;
```

## 与 SETTINGS 的交互 {#settings-interaction}

服务端通告 `SETTINGS_NO_RFC7540_PRIORITIES = 0x09`（值为 1），表示已禁用旧版 HTTP/2 流依赖树并完全依赖 RFC 9218。当设置了该项时，客户端**可以**跳过发送 `HEADERS.stream_dependency`。

## 调度器集成 {#scheduler-integration}

优先级层*仅负责解析*——它**不**实现发送排序。实际的调度器位于 `core.net.h3.server` / `client` 中。本模块将类型化的 `H3Priority` 值交给发送队列，后者通过比较器消费它们：

```
1. 紧急度数值更小者优先发送。
2. 同一紧急度内，非增量优先于增量发送。
3. 同一紧急度且增量属性相同时，轮询调度。
```

## 参考文献 {#references}

- `core/net/h3/priority.vr`
- `vcs/specs/L2-standard/net/h3/priority_rfc9218.vr`
- `vcs/specs/L2-standard/net/h3/priority_typecheck.vr`
