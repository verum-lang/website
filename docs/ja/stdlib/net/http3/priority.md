---
sidebar_position: 4
title: "HTTP 優先度 (RFC 9218)"
description: "型付き H3Priority 値、Structured-Header Priority パース、PRIORITY_UPDATE フレーム、およびスケジューラ順序付け。"
status: partial
status_detail: "core.net.h3.priority の RFC 9218 優先度のパース、エンコード、および PRIORITY_UPDATE 型は core-tests/net/h3/priority で部分的なインタプリタ適合性カバレッジを備えています。ネイティブ AOT パリティは別途追跡されています。"
locale: "ja"
canonicalId: "stdlib/net/http3/priority"
canonicalSha256: "e77e15417c15a2ac"
slug: "/ja/docs/stdlib/net/http3/priority"
---

# HTTP 優先度 — RFC 9218 {#http-priority-rfc-9218}

RFC 9218 は、非推奨となった HTTP/2 依存関係木を置き換えるバージョン横断の HTTP 優先度付けスキームを定義しています。`core.net.h3.priority` は、ワイヤパーサー、エンコーダ、型付き `H3Priority` モデル、および `PRIORITY_UPDATE` フレームデータ構造を提供します。

## クイックスタート {#quick-start}

```verum
mount core.net.h3.priority.{
    H3Priority, PriorityUpdate, PriorityUpdateTarget,
    parse_header, encode_header,
};

fn main() {
    // Structured Field の Priority ヘッダをパースし、RFC のデフォルト値 (u=3, i=false) と比較します。
    let urgent = parse_header("u=0, i".as_bytes()).unwrap();
    assert_eq(urgent.urgency(), 0_u8);
    assert(urgent.is_incremental());
    assert(urgent.beats(&H3Priority.default()));

    // 正規のワイヤエンコーディングはきれいに往復変換できます。
    let wire = encode_header(&urgent);
    let reparsed = parse_header(wire.as_slice()).unwrap();
    assert_eq(reparsed.urgency(), 0_u8);

    // 範囲外の緊急度は MAX_URGENCY (7) にクランプされ、PRIORITY_UPDATE はヘッダバイト列を埋め込みます。
    let bg = H3Priority.new(99_u8, false);
    assert_eq(bg.urgency(), 7_u8);
    let upd = PriorityUpdate.with_priority(PriorityUpdateTarget.RequestStream(4_u64), &urgent);
    assert_eq(upd.priority().unwrap().urgency(), 0_u8);
    print(f"h3 priority ok: wire={wire.len()}B\n");
}
```

## `H3Priority` {#h3priority}

`DEFAULT_URGENCY` は `3_u8`、`MAX_URGENCY` は `7_u8` です。

- `H3Priority.default()` は緊急度 `3_u8`・インクリメンタル配信 `false` を返します。
- `H3Priority.new(urgency: UInt8, incremental: Bool)` は `urgency > 7_u8` を `7_u8` にクランプします（`0_u8` が最高緊急度、`7_u8` がバックグラウンドです）。
- `p.urgency() -> UInt8` および `p.is_incremental() -> Bool` はプライベートフィールドを読み取ります。
- `p.beats(&other) -> Bool` はスケジューラの優先順序を定義します：より低い緊急度が優先され、同じ緊急度の場合は非インクリメンタル（`false`）がインクリメンタル（`true`）より優先されます。

### API サマリー {#api-summary}

| シンボル | シグネチャ / 役割 | 振る舞い |
|---|---|---|
| `H3Priority.default()` | `() -> H3Priority` | RFC 9218 のデフォルト緊急度 `3_u8`、`incremental = false` を返します。 |
| `H3Priority.new(u, inc)` | `(UInt8, Bool) -> H3Priority` | `7_u8`（`MAX_URGENCY`）を超える緊急度を `7_u8` にクランプします。 |
| `p.urgency()` / `p.is_incremental()` | `(&self) -> UInt8` / `Bool` | プライベートな優先度フィールドに対する読み取り専用アクセサです。 |
| `p.beats(&other)` | `(&self, &H3Priority) -> Bool` | 厳格なスケジューラ優先順序（より低い `u` が優先、同値なら非インクリメンタルが優先）です。 |
| `parse_header(bytes)` | `(&[Byte]) -> Result<H3Priority, PriorityParseError>` | RFC 9218 Structured Field ディクショリ（`u=0..7`、`i`、`i=?0/?1`）をパースします。 |
| `encode_header(&p)` | `(&H3Priority) -> List<Byte>` | 正規の `Priority` ヘッダ値バイト列（`u=<d>`、インクリメンタルの場合は `, i` を付加）をエンコードします。 |
| `PriorityUpdate.with_priority(target, &p)` | `(PriorityUpdateTarget, &H3Priority) -> PriorityUpdate` | リクエストストリームまたはプッシュ ID を対象とする `PRIORITY_UPDATE` ペイロードを構築します。 |
| `update.priority()` | `(&self) -> Result<H3Priority, PriorityParseError>` | 埋め込まれた `field_value` を `H3Priority` にデコードし直します。 |

## `Priority` ヘッダ (§4) {#priority-header-4}

ワイヤヘッダは Structured Field ディクショナリです：

```text
priority: u=3, i
priority: u=0               // 最高緊急度、非インクリメンタル
priority: u=6, i=?0         // 明示的な非インクリメンタル
```

ヘッダ値の往復変換には `parse_header` と `encode_header` を使用します（[クイックスタート](#quick-start) を参照）。

### パース規則 (`parse_header`) {#parsing-rules-parseheader}

- 省略された `u` または `i` キーは、デフォルトで `urgency = 3_u8` および `incremental = false` になります。
- `0..=7` 範囲外の 1 桁の緊急度値（`u=8`、`u=9`）は `PriorityParseError.UrgencyOutOfRange(Int)` を返します。
- コンパクトな RFC 9218 サブセット（`u=<digit>`、`i`、`i=?1`、`i=?0`、カンマ／空白区切り）をサポートします。未知のキーまたは不正なトークンは `PriorityParseError.Malformed` を返します。
- Weft の `core.net.weft.h3_priority` は `PrioritySlot.from_header_value(bytes)` とともに自由関数 `extract(&req)` を公開しており、ヘッダが存在しないかパースに失敗したときは常に `PrioritySlot.default()` へフォールバックし、`is_explicit()`、`into_h3_priority()`、および `before(&other)` を備えています。

## `PRIORITY_UPDATE` フレーム (§7) {#priorityupdate-frame-7}

クライアントおよびサーバーは、制御ストリーム上で RFC 9218 拡張フレームタイプ `0xF0700`（リクエストストリーム）および `0xF0701`（プッシュ ID）を通じてアクティブなストリームまたはプッシュを再優先度付けできます：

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

HTTP/3 には RFC 7540 依存関係木がないため、`core.net.h3.frame` は HTTP/2 の `SETTINGS_NO_RFC7540_PRIORITIES`（`0x09`）用の専用定数を予約していません。ピアから供給された `0x09` エントリは `H3Settings` の内部に保持されます（`to_entries(&self)` 経由で確認可能で、内部の `extras` フィールドはプライベートです）。

## スケジューラ連携 {#scheduler-integration}

`core.net.h3.priority` は優先度シグナルのモデル化とパースを行いますが、自身で送信キューの並べ替えを行うわけではありません。`core.net.h3.server` と `core.net.h3.client` は現在完了順でレスポンスを送出しており、スケジューラおよび Weft ミドルウェアが `H3Priority.beats(&other)` または `PrioritySlot.before(&other)` を明示的に消費します：

1. 緊急度の低い（数値の小さい）ストリームが先に送信されます。
2. 同じ緊急度内では、非インクリメンタルストリームがインクリメンタルストリームより先に送信されます。
3. 緊急度とインクリメンタルフラグが同等の場合のタイブレークは、呼び出し側のスケジューラポリシー（例：ラウンドロビン）によって決まります。

## 関連項目 {#see-also}

- [`core.net.h3` 概要](/ja/docs/stdlib/net/http3/) — モジュールマップと適合性ステータス。
- [HTTP/3 フレーム](/ja/docs/stdlib/net/http3/frames) — 制御ストリーム拡張フレーム。
- [`core.net.weft`](/ja/docs/stdlib/net/weft/overview) — `core.net.weft.h3_priority.PrioritySlot` 連携。
