---
sidebar_position: 4
title: "HTTP 優先度 (RFC 9218)"
description: "Structured-Header の Priority 値、PRIORITY_UPDATE フレーム、およびスケジューラ連携です。"
locale: "ja"
canonicalId: "stdlib/net/http3/priority"
canonicalSha256: "72733f257e60a329"
slug: "/ja/docs/stdlib/net/http3/priority"
---

# HTTP 優先度 — RFC 9218 {#http-priority-rfc-9218}

RFC 9218 は、HTTP/2 のストリーム依存木を置き換える簡潔でバージョン横断的な優先度スキームを定義しています。同じスキームが HTTP/2（RFC 9113 §5.3.2）と HTTP/3（本モジュール）の両方に適用されます。

## 型付き優先度 {#typed-priority}

`H3Priority.default()` は緊急度 3、増分配信（incremental）無効を返します。`H3Priority.new(urgency, incremental)` は緊急度を 7 以下にクランプし、0 が最高優先度となります。値を読み取るには `urgency()` と `is_incremental()` を使用します。

## Priority ヘッダー（§4） {#priority-header-4}

ワイヤ形式は、リクエストまたはレスポンスのヘッダーで送信される Structured Field 辞書です。

```
priority: u=3, i
priority: u=0               ← 最高緊急度、非増分
priority: u=6, i=?0         ← 明示的な「非増分」
```

パーサ：

```verum
mount core.net.h3.priority.{H3Priority, parse_header, encode_header};

let p = parse_header("u=0, i".as_bytes()).unwrap();
assert(p.urgency() == 0_u8);
assert(p.is_incremental());

let hdr_value = encode_header(&p);       // エンコード済みヘッダーバイト列
```

サイレントトレランス規則（§4.2）：

- 未知の辞書キーは無視されます。
- `parse_header` は範囲外の緊急度を拒否します。Weft の `PrioritySlot` はパース失敗時にデフォルト値を使用します。パース済みの値が使用されたかどうかを確認するには `is_explicit()` を、その値を取得するには `into_h3_priority()` を使用してください。
- 欠落したキーはデフォルト値にフォールバックします。

[`priority_rfc9218`](#references) を参照してください。

## PRIORITY_UPDATE フレーム（§7） {#priorityupdate-frame-7}

クライアントおよびサーバーは、制御ストリーム上のフレームを通じて、未完了のストリームまたはプッシュの優先度をいつでも更新できます。

```
PRIORITY_UPDATE (リクエストストリーム) — フレーム型 0xF0700
PRIORITY_UPDATE (プッシュ ID)          — フレーム型 0xF0701

Frame Payload {
    Prioritized Element ID (i),     ← stream_id または push_id
    Priority Field Value (..)       ← Structured-Header バイト列
}
```

これらのフレーム型は「拡張、省略可能」(.8) を示すグリースサイズの varint（ワイヤ上で 4 バイト以上）です。

直和型（ADT）：

```verum
public type PriorityUpdate is {
    target: PriorityUpdateTarget,   // Request(stream_id) | Push(push_id)
    field_value: List<Byte>,        // 生の Priority フィールド値
};

implement PriorityUpdate {
    public fn priority(&self) -> Result<H3Priority, PriorityParseError>;
    public fn with_priority(target: PriorityUpdateTarget, p: &H3Priority)
        -> PriorityUpdate;
}

public const PRIORITY_UPDATE_REQUEST: UInt64 = 0xF0700;
public const PRIORITY_UPDATE_PUSH:    UInt64 = 0xF0701;
```

## SETTINGS との相互作用 {#settings-interaction}

サーバーは `SETTINGS_NO_RFC7540_PRIORITIES = 0x09`（値 1）を広告し、従来の HTTP/2 ストリーム依存木を無効化して RFC 9218 のみに依存することを示します。この設定が有効な場合、クライアントは `HEADERS.stream_dependency` の送出を省略してかまいません（MAY）。

## スケジューラ連携 {#scheduler-integration}

優先度層は*パースのみ*を担当し、送信順序付けは実装しません。実際のスケジューラは `core.net.h3.server` / `client` に存在します。このモジュールは型付きの `H3Priority` 値を送信キューへ渡し、送信キューは次の比較器を用いて処理します。

```
1. 緊急度（urgency）の値が小さいものを先に送信する。
2. 同じ緊急度内では、非増分（non-incremental）を増分（incremental）より先に送信する。
3. 同じ緊急度かつ増分性の中では、ラウンドロビンとする。
```

## 参考文献 {#references}

- `core/net/h3/priority.vr`
- `vcs/specs/L2-standard/net/h3/priority_rfc9218.vr`
- `vcs/specs/L2-standard/net/h3/priority_typecheck.vr`
