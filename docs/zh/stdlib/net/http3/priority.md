---
sidebar_position: 4
title: "HTTP 优先级（RFC 9218）"
description: "类型化 H3Priority 值、结构化头部 Priority 解析、PRIORITY_UPDATE 帧以及调度器排序。"
status: unverified
status_detail: "RFC 9218 优先级解析、编码与 PRIORITY_UPDATE 类型已在 core.net.h3.priority 中实现；core-tests/net/h3/priority 在 INVENTORY.md 中当前处于未验证状态。"
locale: "zh"
canonicalId: "stdlib/net/http3/priority"
canonicalSha256: "b01d457017a6e4df"
slug: "/zh/docs/stdlib/net/http3/priority"
---

# HTTP 优先级 — RFC 9218 {#http-priority-rfc-9218}

RFC 9218 定义了一套跨版本的 HTTP 优先级方案，用以取代已弃用的 HTTP/2 依赖树。`core.net.h3.priority` 提供了线缆解析器、编码器、类型化 `H3Priority` 模型以及 `PRIORITY_UPDATE` 帧数据结构。

## `H3Priority` {#h3priority}

`DEFAULT_URGENCY` 为 `3_u8`，`MAX_URGENCY` 为 `7_u8`。

- `H3Priority.default()` 返回紧急度为 `3_u8` 且增量投递为 `false` 的默认值。
- `H3Priority.new(urgency: UInt8, incremental: Bool)` 将 `urgency > 7_u8` 钳制至 `7_u8`（`0_u8` 为最高紧急度；`7_u8` 为后台流量）。
- `p.urgency() -> UInt8` 与 `p.is_incremental() -> Bool` 读取私有字段。
- `p.beats(&other) -> Bool` 定义调度器偏好顺序：紧急度数值更小者胜出；紧急度相同时，非增量（`false`）优先于增量（`true`）。

### API 摘要 {#api-summary}

| 符号 | 签名 / 职责 | 行为 |
|---|---|---|
| `H3Priority.default()` | `() -> H3Priority` | 返回 RFC 9218 默认紧急度 `3_u8`，`incremental = false`。 |
| `H3Priority.new(u, inc)` | `(UInt8, Bool) -> H3Priority` | 将高于 `7_u8`（`MAX_URGENCY`）的紧急度钳制为 `7_u8`。 |
| `p.urgency()` / `p.is_incremental()` | `(&self) -> UInt8` / `Bool` | 私有优先级字段的只读访问器。 |
| `p.beats(&other)` | `(&self, &H3Priority) -> Bool` | 严格调度器偏好顺序（先比较更小的 `u`，再比较非增量）。 |
| `parse_header(bytes)` | `(&[Byte]) -> Result<H3Priority, PriorityParseError>` | 解析 RFC 9218 结构化字段字典（`u=0..7`、`i`、`i=?0/?1`）。 |
| `encode_header(&p)` | `(&H3Priority) -> List<Byte>` | 编码规范化的 `Priority` 头部值字节序列（`u=<d>`，当为增量时附加 `, i`）。 |
| `PriorityUpdate.with_priority(target, &p)` | `(PriorityUpdateTarget, &H3Priority) -> PriorityUpdate` | 构造指向请求流或推送 ID 的 `PRIORITY_UPDATE` 载荷。 |
| `update.priority()` | `(&self) -> Result<H3Priority, PriorityParseError>` | 将嵌入的 `field_value` 解码回 `H3Priority`。 |

## `Priority` 头部（§4） {#priority-header-4}

线缆上的头部为结构化字段字典（Structured Field dictionary）：

```text
priority: u=3, i
priority: u=0               // 最高紧急度，非增量
priority: u=6, i=?0         // 显式声明非增量
```

```verum
mount core.net.h3.priority.{H3Priority, parse_header, encode_header, PriorityParseError};

fn roundtrip_priority() -> Result<List<Byte>, PriorityParseError> {
    let p = parse_header("u=0, i".as_bytes())?;
    assert_eq(p.urgency(), 0_u8);
    assert(p.is_incremental());

    let hdr_value = encode_header(&p);
    let reparsed = parse_header(hdr_value.as_slice())?;
    assert_eq(reparsed.urgency(), 0_u8);
    assert(reparsed.beats(&H3Priority.default()));
    Result.Ok(hdr_value)
}

fn main() {
    let encoded = roundtrip_priority().unwrap();
    print(f"h3 priority ok: wire={encoded.len()}B\n");
}
```

### 解析规则（`parse_header`） {#parsing-rules-parseheader}

- 省略的 `u` 或 `i` 键默认设为 `urgency = 3_u8` 与 `incremental = false`。
- 超出 `0..=7` 范围的单位数紧急度值（`u=8`、`u=9`）返回 `PriorityParseError.UrgencyOutOfRange(Int)`。
- 支持紧凑的 RFC 9218 子集（`u=<digit>`、`i`、`i=?1`、`i=?0`，以及逗号/空白符分隔符）；未知键或畸形标记返回 `PriorityParseError.Malformed`。
- Weft 的 `core.net.weft.h3_priority` 除了 `PrioritySlot.from_header_value(bytes)` 外还公开了自由函数 `extract(&req)`，在头部缺失或解析失败时回退为 `PrioritySlot.default()`，并提供 `is_explicit()`、`into_h3_priority()` 与 `before(&other)`。

## `PRIORITY_UPDATE` 帧（§7） {#priorityupdate-frame-7}

客户端与服务端可通过 RFC 9218 扩展帧类型 `0xF0700`（请求流）与 `0xF0701`（推送 ID）在控制流上重新调整活动流或推送的优先级：

```verum
public const PRIORITY_UPDATE_REQUEST: UInt64 = 0xF0700_u64;
public const PRIORITY_UPDATE_PUSH:    UInt64 = 0xF0701_u64;

public type PriorityUpdateTarget is
      RequestStream(UInt64)
    | PushId(UInt64);

public type PriorityUpdate is {
    target: PriorityUpdateTarget,
    field_value: List<Byte>,
};

implement PriorityUpdate {
    public fn priority(&self) -> Result<H3Priority, PriorityParseError>;
    public fn with_priority(target: PriorityUpdateTarget, p: &H3Priority)
        -> PriorityUpdate;
}
```

HTTP/3 不存在 RFC 7540 依赖树，因此 `core.net.h3.frame` 未为 HTTP/2 的 `SETTINGS_NO_RFC7540_PRIORITIES`（`0x09`）保留专用常量；对端提供的任何 `0x09` 条目都会保留在 `H3Settings` 内部（可通过 `to_entries(&self)` 观察；底层的 `extras` 字段为私有）。

## 调度器集成 {#scheduler-integration}

`core.net.h3.priority` 仅对优先级信号进行建模与解析，自身并不执行发送队列重排序。`core.net.h3.server` 与 `core.net.h3.client` 当前按完成顺序输出响应；调度器与 Weft 中间件会显式消费 `H3Priority.beats(&other)` 或 `PrioritySlot.before(&other)`：

1. 紧急度数值更小者先传输。
2. 在相同紧急度内，非增量流先于增量流传输。
3. 紧急度与增量标志均相同时的平局由调用方的调度策略打破（例如轮询）。

## 另请参阅 {#see-also}

- [`core.net.h3` 概览](/zh/docs/stdlib/net/http3/) — 模块地图与一致性状态。
- [HTTP/3 帧](/zh/docs/stdlib/net/http3/frames) — 控制流扩展帧。
- [`core.net.weft`](/zh/docs/stdlib/net/weft/overview) — `core.net.weft.h3_priority.PrioritySlot` 集成。
