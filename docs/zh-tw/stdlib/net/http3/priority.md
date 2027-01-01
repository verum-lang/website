---
sidebar_position: 4
title: "HTTP 優先順序（RFC 9218）"
description: "具型別 H3Priority 值、結構化標頭 Priority 剖析、PRIORITY_UPDATE 訊框與排程器排序。"
status: partial
status_detail: "core.net.h3.priority 中的 RFC 9218 優先順序剖析、編碼與 PRIORITY_UPDATE 型別在 core-tests/net/h3/priority 中具備部分直譯器一致性涵蓋；原生 AOT 對等性另行追蹤。"
locale: "zh-tw"
canonicalId: "stdlib/net/http3/priority"
canonicalSha256: "e77e15417c15a2ac"
slug: "/zh-tw/docs/stdlib/net/http3/priority"
---

# HTTP 優先順序 — RFC 9218 {#http-priority-rfc-9218}

RFC 9218 定義了一套跨版本的 HTTP 優先順序配置機制，用以取代已棄用的 HTTP/2 相依樹。`core.net.h3.priority` 提供線路剖析器、編碼器、具型別 `H3Priority` 模型與 `PRIORITY_UPDATE` 訊框資料結構。

## 快速入門 {#quick-start}

```verum
mount core.net.h3.priority.{
    H3Priority, PriorityUpdate, PriorityUpdateTarget,
    parse_header, encode_header,
};

fn main() {
    // 剖析結構化欄位 Priority 標頭，並與 RFC 預設值（u=3, i=false）比較。
    let urgent = parse_header("u=0, i".as_bytes()).unwrap();
    assert_eq(urgent.urgency(), 0_u8);
    assert(urgent.is_incremental());
    assert(urgent.beats(&H3Priority.default()));

    // 正準線路編碼可完整往返。
    let wire = encode_header(&urgent);
    let reparsed = parse_header(wire.as_slice()).unwrap();
    assert_eq(reparsed.urgency(), 0_u8);

    // 超出範圍的急迫度會鉗位至 MAX_URGENCY（7）；PRIORITY_UPDATE 會內嵌標頭位元組。
    let bg = H3Priority.new(99_u8, false);
    assert_eq(bg.urgency(), 7_u8);
    let upd = PriorityUpdate.with_priority(PriorityUpdateTarget.RequestStream(4_u64), &urgent);
    assert_eq(upd.priority().unwrap().urgency(), 0_u8);
    print(f"h3 priority ok: wire={wire.len()}B\n");
}
```

## `H3Priority` {#h3priority}

`DEFAULT_URGENCY` 為 `3_u8`，而 `MAX_URGENCY` 為 `7_u8`。

- `H3Priority.default()` 回傳急迫度 `3_u8` 且停用漸進式傳遞（`false`）。
- `H3Priority.new(urgency: UInt8, incremental: Bool)` 會將 `urgency > 7_u8` 鉗位至 `7_u8`（`0_u8` 為最高急迫度；`7_u8` 為背景流量）。
- `p.urgency() -> UInt8` 與 `p.is_incremental() -> Bool` 讀取私有欄位。
- `p.beats(&other) -> Bool` 定義排程器的偏好順序：較低急迫度勝出；在相同急迫度下，非漸進式（`false`）優先於漸進式（`true`）。

### API 摘要 {#api-summary}

| 符號 | 簽章／角色 | 行為 |
|---|---|---|
| `H3Priority.default()` | `() -> H3Priority` | 回傳 RFC 9218 預設急迫度 `3_u8`、`incremental = false`。 |
| `H3Priority.new(u, inc)` | `(UInt8, Bool) -> H3Priority` | 將高於 `7_u8`（`MAX_URGENCY`）的急迫度鉗位至 `7_u8`。 |
| `p.urgency()` / `p.is_incremental()` | `(&self) -> UInt8` / `Bool` | 讀取私有優先順序欄位的唯讀存取子。 |
| `p.beats(&other)` | `(&self, &H3Priority) -> Bool` | 嚴格排程器偏好順序（`u` 較低者優先，其次為非漸進式）。 |
| `parse_header(bytes)` | `(&[Byte]) -> Result<H3Priority, PriorityParseError>` | 剖析 RFC 9218 結構化欄位字典（`u=0..7`、`i`、`i=?0/?1`）。 |
| `encode_header(&p)` | `(&H3Priority) -> List<Byte>` | 編碼正準的 `Priority` 標頭值位元組（`u=<d>`，若為漸進式則加上 `, i`）。 |
| `PriorityUpdate.with_priority(target, &p)` | `(PriorityUpdateTarget, &H3Priority) -> PriorityUpdate` | 建構針對請求串流或推送 ID 的 `PRIORITY_UPDATE` 酬載。 |
| `update.priority()` | `(&self) -> Result<H3Priority, PriorityParseError>` | 將內嵌的 `field_value` 解碼回 `H3Priority`。 |

## `Priority` 標頭（§4） {#priority-header-4}

線路標頭為結構化欄位字典（Structured Field dictionary）：

```text
priority: u=3, i
priority: u=0               // 最高急迫度、非漸進式
priority: u=6, i=?0         // 明確標示非漸進式
```

使用 `parse_header` 與 `encode_header` 往返編解碼標頭值（參閱[快速入門](#quick-start)）。

### 剖析規則（`parse_header`） {#parsing-rules-parseheader}

- 省略 `u` 或 `i` 鍵時預設為 `urgency = 3_u8` 與 `incremental = false`。
- 超出 `0..=7` 的單數字急迫度值（`u=8`、`u=9`）會回傳 `PriorityParseError.UrgencyOutOfRange(Int)`。
- 支援精簡的 RFC 9218 子集（`u=<digit>`、`i`、`i=?1`、`i=?0`、逗號／空白分隔符號）；未知鍵或畸形語彙基元會回傳 `PriorityParseError.Malformed`。
- Weft 的 `core.net.weft.h3_priority` 同時公開了自由函式 `extract(&req)` 與 `PrioritySlot.from_header_value(bytes)`，當標頭不存在或剖析失敗時皆會退回 `PrioritySlot.default()`，並提供 `is_explicit()`、`into_h3_priority()` 與 `before(&other)`。

## `PRIORITY_UPDATE` 訊框（§7） {#priorityupdate-frame-7}

用戶端與伺服器可透過 RFC 9218 擴充訊框型別 `0xF0700`（請求串流）與 `0xF0701`（推播 ID），在控制串流上重新指派作用中串流或推播的優先順序：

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

HTTP/3 沒有 RFC 7540 相依樹，因此 `core.net.h3.frame` 未替 HTTP/2 的 `SETTINGS_NO_RFC7540_PRIORITIES`（`0x09`）保留專用常數；任何對端送來的 `0x09` 項目皆會保留於 `H3Settings` 內部（可透過 `to_entries(&self)` 觀察；底層的 `extras` 欄位為私有）。

## 排程器整合 {#scheduler-integration}

`core.net.h3.priority` 僅對優先順序訊號建立模型與進行剖析，本身不執行傳送佇列重排。`core.net.h3.server` 與 `core.net.h3.client` 目前依完成順序輸出回應；排程器與 Weft 中介軟體則會明確取用 `H3Priority.beats(&other)` 或 `PrioritySlot.before(&other)`：

1. 較低急迫度優先傳輸。
2. 在相同急迫度內，非漸進式串流優先於漸進式串流傳輸。
3. 相同急迫度且相同漸進式旗標時的平手決斷，交由呼叫端的排程器策略（例如輪詢，round-robin）決定。

## 另請參閱 {#see-also}

- [`core.net.h3` 總覽](/zh-tw/docs/stdlib/net/http3/) — 模組對照表與一致性狀態。
- [HTTP/3 訊框](/zh-tw/docs/stdlib/net/http3/frames) — 控制串流擴充訊框。
- [`core.net.weft`](/zh-tw/docs/stdlib/net/weft/overview) — `core.net.weft.h3_priority.PrioritySlot` 整合。
