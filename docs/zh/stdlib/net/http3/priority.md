---
sidebar_position: 4
title: "HTTP 优先级（RFC 9218）"
description: "结构化头部 Priority 值、PRIORITY_UPDATE 帧以及调度器集成。"
locale: "zh"
canonicalId: "stdlib/net/http3/priority"
canonicalSha256: "d884a01e18ba6420"
slug: "/zh/docs/stdlib/net/http3/priority"
---

# HTTP 优先级 — RFC 9218 {#http-priority-rfc-9218}

RFC 9218 定义了一套轻量、跨版本的优先级方案，用以取代 HTTP/2 的流依赖树。同一套方案适用于 HTTP/2（RFC 9113 §5.3.2）和 HTTP/3（`core.net.h3.priority`）。

## 类型化优先级 {#typed-priority}

`DEFAULT_URGENCY` 为 `3_u8`，`MAX_URGENCY` 为 `7_u8`。`H3Priority.default()` 返回紧急度为 `3_u8` 且禁用增量传输（`false`）的默认值。`H3Priority.new(urgency, incremental)` 会将大于 `7_u8` 的紧急度钳制到 `7_u8`，其中 `0_u8` 表示最高优先级，`7_u8` 表示后台流量。使用 `urgency()` 与 `is_incremental()` 读取对应字段，使用 `beats(&other)` 比较两个优先级（紧急度数值更小者优先；紧急度相同时，非增量流量优先于增量流量）。

## Priority 头部（§4） {#priority-header-4}

线缆上的表示形式为出现在请求头或响应头中的结构化字段字典（Structured Field dictionary）：

```
priority: u=3, i
priority: u=0               ← 最高紧急度，非增量
priority: u=6, i=?0         ← 显式声明“非增量”
```

解析器与编码器：

```verum
mount core.net.h3.priority.{H3Priority, parse_header, encode_header};

fn roundtrip_priority() {
    let p = parse_header("u=0, i".as_bytes()).unwrap();
    assert(p.urgency() == 0_u8);
    assert(p.is_incremental());

    let hdr_value = encode_header(&p);       // 编码后的头部字节
    assert(parse_header(hdr_value.as_slice()).unwrap().urgency() == 0_u8);
}
```

`core.net.h3.priority.parse_header` 的解析规则：

- 缺失的 `u` 或 `i` 键回退到 RFC 9218 默认值（`urgency = 3_u8`、`incremental = false`）。
- 超出 `0..=7` 范围的单位数紧急度值（如 `u=8`、`u=9`）返回 `PriorityParseError.UrgencyOutOfRange(Int)`。
- 解析器实现 RFC 9218 的最小子集（`u=<digit>`、`i`、`i=?1`、`i=?0` 及以空白分隔的逗号）；未知字典键或格式错误的词元返回 `PriorityParseError.Malformed`。
- 当头部缺失或 `parse_header` 失败时，Weft 的 `core.net.weft.h3_priority.PrioritySlot`（`extract(&req)` / `PrioritySlot.from_header_value(bytes)`）会回退到 `PrioritySlot.default()`。可通过 `is_explicit()` 检查是否使用了显式解析的头部，通过 `into_h3_priority()` 获取 `H3Priority`，并通过 `before(&other)` 比较两个槽位。

参见 [`priority_rfc9218`](#references)。

## PRIORITY_UPDATE 帧（§7） {#priorityupdate-frame-7}

客户端与服务端可随时通过控制流帧更新在途请求流或推送流的优先级：

```
PRIORITY_UPDATE (request streams) — 帧类型 0xF0700
PRIORITY_UPDATE (push IDs)        — 帧类型 0xF0701

Frame Payload {
    Prioritized Element ID (i),     ← stream_id 或 push_id
    Priority Field Value (..)       ← 结构化头部字节
}
```

这两个帧类型均为 4 字节 QUIC 变长整数，表示扩展帧；当对端不支持时可依据 RFC 9114 §7.2.8 忽略。

`core.net.h3.priority` 中的类型与常量：

```verum
public type PriorityUpdateTarget is
      RequestStream(UInt64)
    | PushId(UInt64);

public type PriorityUpdate is {
    target: PriorityUpdateTarget,
    field_value: List<Byte>,        // 原始 Priority 字段值字节
};

implement PriorityUpdate {
    public fn priority(&self) -> Result<H3Priority, PriorityParseError>;
    public fn with_priority(target: PriorityUpdateTarget, p: &H3Priority)
        -> PriorityUpdate;
}

public const PRIORITY_UPDATE_REQUEST: UInt64 = 0xF0700_u64;
public const PRIORITY_UPDATE_PUSH:    UInt64 = 0xF0701_u64;
```

## 与 SETTINGS 的交互 {#settings-interaction}

RFC 9218 §5.1 定义了 `SETTINGS_NO_RFC7540_PRIORITIES`（`0x09`，值为 `1`），供 HTTP/2 对等端宣告已禁用遗留的 RFC 7540 流依赖树并改用 RFC 9218。由于 HTTP/3 本身不存在 RFC 7540 流依赖树，`core.net.h3.frame` 未为 `0x09` 定义专用常量；对端通告的任何 `0x09` 条目都会原样透传保存在 `H3Settings.extras` 中。

## 调度器集成 {#scheduler-integration}

`core.net.h3.priority` 是线缆编解码器与优先级数据模型，其本身不执行发送队列调度。顺序关系由 `H3Priority.beats(&other)` 表达（并在 Weft 处理器层由 `PrioritySlot.before(&other)` 包装）：

```
1. 紧急度数值更低者先发送。
2. 紧急度相同时，非增量流量先于增量流量发送。
3. 紧急度与增量标志均相同时的调度顺序交由调度器决定（例如轮询）。
```

`core.net.h3.server` 和 `core.net.h3.client` 目前按完成顺序输出响应，不会自动依据 `H3Priority` 重排外发流；调度器与 Weft 中间层可显式消费 `H3Priority` / `PrioritySlot`。

## 参考实现与测试 {#references}

- `core/net/h3/priority.vr`
- `vcs/specs/L2-standard/net/h3/priority_rfc9218.vr`
- `vcs/specs/L2-standard/net/h3/priority_typecheck.vr`
