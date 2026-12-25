---
sidebar_position: 4
title: "HTTP 優先順序（RFC 9218）"
description: "結構化標頭 Priority 值、PRIORITY_UPDATE 訊框與排程器整合。"
locale: "zh-tw"
canonicalId: "stdlib/net/http3/priority"
canonicalSha256: "d884a01e18ba6420"
slug: "/zh-tw/docs/stdlib/net/http3/priority"
---

# HTTP 優先順序 — RFC 9218 {#http-priority-rfc-9218}

RFC 9218 定義了一套精簡、跨版本的優先順序機制，用以取代 HTTP/2 串流相依樹（stream-dependency tree）。相同的機制同時適用於 HTTP/2（RFC 9113 §5.3.2）與 HTTP/3（`core.net.h3.priority`）。

## 具型別優先順序 {#typed-priority}

`DEFAULT_URGENCY` 為 `3_u8`，而 `MAX_URGENCY` 為 `7_u8`。`H3Priority.default()` 回傳急迫度 `3_u8` 且停用漸進式傳遞（`false`）。`H3Priority.new(urgency, incremental)` 會將超過 `7_u8` 的急迫度鉗位至 `7_u8`，其中 `0_u8` 代表最高優先順序，而 `7_u8` 用於背景流量。請使用 `urgency()` 與 `is_incremental()` 讀取數值，並使用 `beats(&other)` 比較兩個優先順序（較低急迫度優先；平手時偏好非漸進式流量）。

## Priority 標頭（§4） {#priority-header-4}

線路形式為在請求或回應標頭中發出的結構化欄位字典（Structured Field dictionary）：

```
priority: u=3, i
priority: u=0               ← 最高急迫度、非漸進式
priority: u=6, i=?0         ← 明確標示「非漸進式」
```

剖析器與編碼器：

```verum
mount core.net.h3.priority.{H3Priority, parse_header, encode_header};

fn roundtrip_priority() {
    let p = parse_header("u=0, i".as_bytes()).unwrap();
    assert(p.urgency() == 0_u8);
    assert(p.is_incremental());

    let hdr_value = encode_header(&p);       // 已編碼的標頭位元組
    assert(parse_header(hdr_value.as_slice()).unwrap().urgency() == 0_u8);
}
```

`core.net.h3.priority.parse_header` 的剖析規則：

- 缺少 `u` 或 `i` 鍵時會退回 RFC 9218 預設值（`urgency = 3_u8`、`incremental = false`）。
- 超出 `0..=7` 的單位數急迫度值（`u=8`、`u=9`）會回傳 `PriorityParseError.UrgencyOutOfRange(Int)`。
- 剖析器實作最小的 RFC 9218 子集（`u=<digit>`、`i`、`i=?1`、`i=?0` 與以空白分隔的逗號）；未知的字典鍵或格式錯誤的權杖會回傳 `PriorityParseError.Malformed`。
- 每當標頭缺席或 `parse_header` 失敗時，Weft 的 `core.net.weft.h3_priority.PrioritySlot`（`extract(&req)` / `PrioritySlot.from_header_value(bytes)`）會退回 `PrioritySlot.default()`。使用 `is_explicit()` 檢查是否採用了剖析後的標頭，使用 `into_h3_priority()` 取得 `H3Priority`，並使用 `before(&other)` 比較槽位。

請參閱 [`priority_rfc9218`](#references)。

## PRIORITY_UPDATE 訊框（§7） {#priorityupdate-frame-7}

用戶端與伺服器可隨時透過控制串流訊框更新尚未完成之串流或推送的優先順序：

```
PRIORITY_UPDATE (request streams) — 訊框型別 0xF0700
PRIORITY_UPDATE (push IDs)        — 訊框型別 0xF0701

Frame Payload {
    Prioritized Element ID (i),     ← stream_id 或 push_id
    Priority Field Value (..)       ← 結構化標頭位元組
}
```

這些訊框型別為 4 位元組的 QUIC 變長整數，表示當對端不支援時可忽略的擴充訊框（RFC 9114 §7.2.8）。

`core.net.h3.priority` 中的型別與常數：

```verum
public type PriorityUpdateTarget is
      RequestStream(UInt64)
    | PushId(UInt64);

public type PriorityUpdate is {
    target: PriorityUpdateTarget,
    field_value: List<Byte>,        // 原始 Priority 欄位值位元組
};

implement PriorityUpdate {
    public fn priority(&self) -> Result<H3Priority, PriorityParseError>;
    public fn with_priority(target: PriorityUpdateTarget, p: &H3Priority)
        -> PriorityUpdate;
}

public const PRIORITY_UPDATE_REQUEST: UInt64 = 0xF0700_u64;
public const PRIORITY_UPDATE_PUSH:    UInt64 = 0xF0701_u64;
```

## SETTINGS 互動 {#settings-interaction}

RFC 9218 §5.1 定義了 `SETTINGS_NO_RFC7540_PRIORITIES`（`0x09`，值為 `1`），供 HTTP/2 對端發出訊號表示已停用舊版 RFC 7540 串流相依樹並改用 RFC 9218。HTTP/3 並無 RFC 7540 串流相依樹，因此 `core.net.h3.frame` 未針對 `0x09` 定義專用常數；任何對端宣告的 `0x09` 條目皆會保留在 `H3Settings.extras` 中傳遞。

## 排程器整合 {#scheduler-integration}

`core.net.h3.priority` 是一個線路編解碼器與優先順序模型——它本身並不執行傳送佇列排程。排序由 `H3Priority.beats(&other)` 表達（並由 `PrioritySlot.before(&other)` 為 Weft 處理常式進行封裝）：

```
1. 急迫度數值較低者先傳送。
2. 相同急迫度內，非漸進式優先於漸進式傳送。
3. 急迫度與漸進式旗標皆相等時的平手處理，則交由排程器決定（例如輪詢 round-robin）。
```

`core.net.h3.server` 與 `core.net.h3.client` 目前依完成順序發出回應，並不會自動依 `H3Priority` 重新排序出站串流；排程器與 Weft 層會明確取用 `H3Priority` / `PrioritySlot`。

## 參考資料 {#references}

- `core/net/h3/priority.vr`
- `vcs/specs/L2-standard/net/h3/priority_rfc9218.vr`
- `vcs/specs/L2-standard/net/h3/priority_typecheck.vr`
