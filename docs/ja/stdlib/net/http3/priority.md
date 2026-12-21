---
sidebar_position: 4
title: "HTTP 優先度 (RFC 9218)"
description: "Structured Field 形式の Priority 値、PRIORITY_UPDATE フレーム、およびスケジューラ連携。"
locale: "ja"
canonicalId: "stdlib/net/http3/priority"
canonicalSha256: "d884a01e18ba6420"
slug: "/ja/docs/stdlib/net/http3/priority"
---

# HTTP 優先度 — RFC 9218 {#http-priority-rfc-9218}

RFC 9218 は、HTTP/2 のストリーム依存木を置き換えるコンパクトなクロスバージョン優先度スキームを定義しています。同じスキームが HTTP/2（RFC 9113 §5.3.2）および HTTP/3（`core.net.h3.priority`）に適用されます。

## 型付き優先度 {#typed-priority}

`DEFAULT_URGENCY` は `3_u8`、`MAX_URGENCY` は `7_u8` です。`H3Priority.default()` は緊急度 `3_u8`・インクリメンタル配信無効（`false`）の値を返します。`H3Priority.new(urgency, incremental)` は `7_u8` を超える緊急度を `7_u8` にクランプします。`0_u8` が最高優先度、`7_u8` がバックグラウンドトラフィックを表します。値の読み取りには `urgency()` と `is_incremental()` を、2 つの優先度の比較には `beats(&other)` を使用します（緊急度が低いほど優先され、同値の場合は非インクリメンタルトラフィックが優先されます）。

## Priority ヘッダ (§4) {#priority-header-4}

ワイヤ形式は、リクエストまたはレスポンスのヘッダに出力される Structured Field ディクショナリです。

```
priority: u=3, i
priority: u=0               ← 最高緊急度、非インクリメンタル
priority: u=6, i=?0         ← 明示的に「非インクリメンタル」
```

パーサとエンコーダ:

```verum
mount core.net.h3.priority.{H3Priority, parse_header, encode_header};

fn roundtrip_priority() {
    let p = parse_header("u=0, i".as_bytes()).unwrap();
    assert(p.urgency() == 0_u8);
    assert(p.is_incremental());

    let hdr_value = encode_header(&p);       // エンコード済みヘッダバイト列
    assert(parse_header(hdr_value.as_slice()).unwrap().urgency() == 0_u8);
}
```

`core.net.h3.priority.parse_header` におけるパース規則:

- `u` または `i` キーが省略された場合、RFC 9218 のデフォルト値（`urgency = 3_u8`、`incremental = false`）にフォールバックします。
- `0..=7` の範囲外となる 1 桁の緊急度値（`u=8`、`u=9`）は `PriorityParseError.UrgencyOutOfRange(Int)` を返します。
- パーサは RFC 9218 の最小サブセット（`u=<digit>`、`i`、`i=?1`、`i=?0`、および空白を含むカンマ区切り）を実装しており、未知のディクショナリキーや不正なトークンは `PriorityParseError.Malformed` を返します。
- Weft の `core.net.weft.h3_priority.PrioritySlot`（`extract(&req)` / `PrioritySlot.from_header_value(bytes)`）は、ヘッダが存在しないか `parse_header` が失敗した場合に常に `PrioritySlot.default()` へフォールバックします。パースされたヘッダが使われたかを確認するには `is_explicit()`、`H3Priority` を取り出すには `into_h3_priority()`、スロット同士を比較するには `before(&other)` を使用します。

[`priority_rfc9218`](#references) を参照してください。

## PRIORITY_UPDATE フレーム (§7) {#priorityupdate-frame-7}

クライアントおよびサーバーは、制御ストリームフレームを使って進行中のストリームやプッシュの優先度をいつでも更新できます。

```
PRIORITY_UPDATE (request streams) — frame type 0xF0700
PRIORITY_UPDATE (push IDs)        — frame type 0xF0701

Frame Payload {
    Prioritized Element ID (i),     ← stream_id または push_id
    Priority Field Value (..)       ← Structured-Header バイト列
}
```

フレーム型は 4 バイトの QUIC 可変長整数であり、非対応のピアが無視してもよい拡張フレームであることを示します（RFC 9114 §7.2.8）。

`core.net.h3.priority` の型と定数:

```verum
public type PriorityUpdateTarget is
      RequestStream(UInt64)
    | PushId(UInt64);

public type PriorityUpdate is {
    target: PriorityUpdateTarget,
    field_value: List<Byte>,        // 生の Priority フィールド値バイト列
};

implement PriorityUpdate {
    public fn priority(&self) -> Result<H3Priority, PriorityParseError>;
    public fn with_priority(target: PriorityUpdateTarget, p: &H3Priority)
        -> PriorityUpdate;
}

public const PRIORITY_UPDATE_REQUEST: UInt64 = 0xF0700_u64;
public const PRIORITY_UPDATE_PUSH:    UInt64 = 0xF0701_u64;
```

## SETTINGS との相互作用 {#settings-interaction}

RFC 9218 §5.1 は、HTTP/2 ピアが従来の RFC 7540 ストリーム依存木を無効化し RFC 9218 を優先することを通知するため、`SETTINGS_NO_RFC7540_PRIORITIES`（`0x09`、値 `1`）を定義しています。HTTP/3 には RFC 7540 のストリーム依存木が存在しないため、`core.net.h3.frame` は `0x09` 用の専用定数を定義しておらず、ピアが広告した `0x09` エントリはそのまま `H3Settings.extras` に格納されます。

## スケジューラ連携 {#scheduler-integration}

`core.net.h3.priority` はワイヤコーデック兼優先度モデルであり、送信キューのスケジューリング自体は行いません。順序付けは `H3Priority.beats(&other)`（および Weft ハンドラ向けラッパーの `PrioritySlot.before(&other)`）によって表現されます。

```
1. 緊急度（urgency）の値が小さいものが先に送信される。
2. 同じ緊急度内では、非インクリメンタルがインクリメンタルより先に送信される。
3. 緊急度とインクリメンタルフラグがともに等しい場合の順序はスケジューラに委ねられる（ラウンドロビンなど）。
```

現在、`core.net.h3.server` と `core.net.h3.client` は完了順にレスポンスを送出しており、`H3Priority` に基づく送信ストリームの自動並び替えは行いません。スケジューラおよび Weft 層が `H3Priority` / `PrioritySlot` を明示的に消費します。

## 参照 {#references}

- `core/net/h3/priority.vr`
- `vcs/specs/L2-standard/net/h3/priority_rfc9218.vr`
- `vcs/specs/L2-standard/net/h3/priority_typecheck.vr`
