---
sidebar_position: 3
title: "QUIC パケット (RFC 9000 §17)"
description: "ロングヘッダおよびショートヘッダのパケットレイアウト、Version Negotiation、Retry、およびパース／構築パイプライン。"
locale: "ja"
canonicalId: "stdlib/net/quic/packets"
canonicalSha256: "edebf42889a2bdb9"
slug: "/ja/docs/stdlib/net/quic/packets"
---

# QUIC パケット — RFC 9000 §17 {#quic-packets-rfc-9000-17}

平文パケット層は `core.net.quic.packet` です。3 つのバリアントを持つ直和型 `Packet`（`Long(LongPacket)`、`Short(ShortHeader)`、`VersionNegotiation { dcid, scid, versions }`）に加えて、平文ヘッダおよびパケット番号のコーデック（`parse_long`、`parse_short`、`encode_packet_number_len`、`decode_packet_number`）を公開します。AEAD シールとヘッダ保護を組み合わせた保護付き構築・受信・結合・Retry パイプラインは `core.net.quic.connection_sm.{tx, rx, coalesce, retry}` にあります。

## ロングヘッダパケット (§17.2) {#long-header-packets-17-2}

```
+-+-+-+-+-+-+-+-+
|1|1|T T|R R|P P|    ← 先頭バイト: long(1) | fixed(1) | type(2) | reserved(2) | pn_len-1(2)
+-+-+-+-+-+-+-+-+
|     Version (32)   |
+-------------------+
| DCID Length (8)    |
| DCID (0..160)      |
| SCID Length (8)    |
| SCID (0..160)      |
+-------------------+
| [Initial only]     |
|   Token Length (i) |
|   Token (..)       |
+-------------------+
| Length (i)         |  ← PN バイト + ペイロード + 16 バイト AEAD タグを包含
| Packet Number (1..4) |
| Payload (..)         |
+-------------------+
```

ロング型ビット `TT` がサブタイプ（`LongPacketType`）を選択します。

| 型ビット | サブタイプ | 先頭バイト（HP 解除後） |
|:---------:|---------|----------------------|
| `00` | Initial | `0xC0 \| pn_len−1` |
| `01` | 0-RTT | `0xD0 \| pn_len−1` |
| `10` | Handshake | `0xE0 \| pn_len−1` |
| `11` | Retry | `0xF0`（PN なし） |

予約ビット `RR` はヘッダ保護の解除後に 0 でなければなりません。0 でない場合、受信側は `TransportErrorCode.PROTOCOL_VIOLATION` で接続を閉じなければなりません。

### Initial パケット (§17.2.2) {#initial-packet-17-2-2}

Initial パケットはハンドシェイク最初の `CRYPTO` フレーム（`ClientHello` / `ServerHello`）と ACK を運びます。Token フィールドにはサーバー Retry トークン（Retry 後）または `NEW_TOKEN` トークン（再開接続時）を格納し、それ以外は空です。

空トークン・最小 DCID の Initial ワイヤレイアウト:

```
0xC0                                       ← 先頭バイト、pn_len=1
0x00 0x00 0x00 0x01                        ← VERSION_1
0x04 0xAA 0xBB 0xCC 0xDD                   ← 4 バイト DCID
0x00                                       ← 空 SCID
0x00                                       ← 空トークン長
0x04                                       ← Length = 4 (1 PN + 3 ペイロード)
0x02                                       ← packet_number = 2
0x01 0x02 0x03                             ← ペイロード
```

[`initial_handshake_parse_kat`](#references) はこのレイアウトに加えて、4 バイトトークン（`"tokn"`）版および途中切断トークンの拒否を検証します。

### Handshake と 0-RTT (§17.2.3 / §17.2.4) {#handshake-and-0-rtt-17-2-3-17-2-4}

Token フィールドを除いて Initial と同一であり、型ビットのみが変わります。Handshake パケットは `handshake_secret` から導出したハンドシェイク段階の AEAD 鍵で暗号化され、0-RTT は再開時に導出したアーリーデータ鍵を使用します。

### Retry (§17.2.5) {#retry-17-2-5}

QUIC v1 Retry は、サーバーが選択した送信元接続 ID、トークン、および 16 バイトの完全性タグを運びます。宛先 ID にはクライアントの Initial パケットの送信元 ID をそのまま返します。

```
0xF0–0xFF                                  ← 先頭バイト、type=11 (Retry)
0x00 0x00 0x00 0x01                        ← VERSION_1
[DCID 長 + DCID]
[SCID 長 + SCID]
[Retry トークン（可変長）]
[完全性タグ（固定 16 バイト）]
```

タグは RFC 9001 §5.8 の固定鍵・ナンスによる `AEAD_AES_128_GCM` です（`core.net.quic.crypto.retry`）。

```
RETRY_INTEGRITY_KEY_V1   = 0xbe0c690b9f66575a1d766b54e368c84e
RETRY_INTEGRITY_NONCE_V1 = 0x461599d35d632bf2239825bb
```

AAD は長さプレフィックス付きの元の宛先 ID に、タグ直前までの受信 Retry 全バイトを連結したものです。サーバー側で Retry を構築するには、バージョン、元の宛先 ID、クライアント送信元 ID、サーバー Retry 送信元 ID、およびトークンを `core.net.quic.connection_sm.retry.build_server_retry` に渡します。クライアント側では `accept_retry` が完全性タグを検証し、サーバーの Retry 送信元 ID を HKDF 入力鍵素材として次の Initial パケット保護鍵を導出します。[RFC 9001 §5.2](https://www.rfc-editor.org/rfc/rfc9001#section-5.2)

### Version Negotiation (§17.2.1) {#version-negotiation-17-2-1}

特殊な先頭バイト形式であり、Version フィールドが `0x00000000`（`VERSION_NEGOTIATION`）であれば型ビットにかかわらず VN 分岐が選択されます。本体は 4 バイトの対応バージョン一覧です。

```
[先頭バイト: 任意]
0x00 0x00 0x00 0x00                        ← version = 0 → VN センチネル
[DCID 長 + DCID]
[SCID 長 + SCID]
[対応バージョン: 各 4 バイト、N ≥ 1]
```

`parse_long` は `version == 0` を観測すると VN パースへ分岐します。`core.net.quic.version` は `VERSION_1` (`0x00000001`)、`VERSION_2` (`0x6B3343CF`、RFC 9369)、`VERSION_NEGOTIATION` (`0x00000000`) を定義します。`is_supported(v)` は現在 `VERSION_1` のみを受理し、`VERSION_2` は Version Negotiation パース用に定義されています。`is_greased(v)` は RFC 8701 の `0x?A?A?A?A` パターン（全バイトの下位ニブルが `0xA`、例: `0xAABAAAAA`）を認識します。[`version_greased_predicate`](#references) および [`retry_vn_parse_kat`](#references) を参照してください。

## ショートヘッダパケット (§17.3) {#short-header-packets-17-3}

1-RTT パケットは DCID 長が*ワイヤ上に現れない*コンパクトなヘッダを使用します。受信側は CID 発行コンテキストから長さを把握しています。

```
+-+-+-+-+-+-+-+-+
|0|1|S|R R|K|P P|    ← form(0) | fixed(1) | spin | reserved(2) | key_phase | pn_len-1(2)
+-+-+-+-+-+-+-+-+
| Destination CID (dcid_len bytes)      |
| Packet Number (1..4 bytes)            |
| Payload (..)                           |
```

各ビットの意味:

- **Bit 7 (form)** = 0（ショートヘッダ）。
- **Bit 6 (fixed)** = 1。GREASE ネゴシエーションなしで 0 を受信した場合、受信側は `TransportErrorCode.PROTOCOL_VIOLATION` で接続を閉じなければなりません。
- **Bit 5 (spin)** — RFC 9000 §17.4 レイテンシスピンビット（任意の受動的 RTT シグナル）。
- **Bits 4-3 (reserved)** — HP 解除後は 0 でなければなりません。
- **Bit 2 (key phase)** — RFC 9001 §6 鍵更新シグナル（ローテーションごとに反転）。
- **Bits 1-0 (pn_len-1)** — `00`→1B、`01`→2B、`10`→3B、`11`→4B。

ヘッダ保護はビット 0–4（下位 5 ビット）と PN バイトをマスクし、ビット 5–7（spin / fixed / form）は観測可能なまま残ります。[`short_header_fields`](#references) および [`short_header_parse_roundtrip`](#references) を参照してください。

## パケット番号エンコーディング (§17.1) {#packet-number-encoding-17-1}

パケット番号は 62 ビットの完全値ですが、ワイヤ形式ではフラグビットに従い 1〜4 バイトに切り詰められます。`encode_packet_number_len(pn: UInt64, largest_acked: Maybe<UInt64>) -> (UInt32, UInt8)` は切り詰め形式が一意に復元できる最小幅を選択します。

```
range_of_interest = 2 × (pn - largest_acked)
pn_nbits = ceil(log2(range_of_interest))
pn_len = (pn_nbits + 7) / 8
```

デコーダは `decode_packet_number(largest_pn, truncated_pn, pn_nbits)` により標準のウィンドウ復元アルゴリズム（RFC 9000 §A.3）で逆変換します。[`pn_encoding_kat`](#references) を参照してください。

## 構築パイプライン {#build-pipeline}

```
frames: List<QuicFrame>
  → 各フレームを encode_frame（→ ペイロードバイト列）
  → ヘッダ構築（先頭バイト | バージョン | CID 群 | [トークン] | 長さ | PN）
  → AEAD-seal(aead_key, nonce = iv XOR pn, aad = header, payload)
  → sample = wire[pn_offset+4..pn_offset+20] から HP マスクを適用
  → ワイヤデータグラム
```

`core.net.quic.connection_sm.tx` のパケットビルダーは借用入力を受け取ります。`LongPacketInput.new` はロングパケット種別、バージョン、宛先・送信元接続 ID、トークン、パケット番号、最大確認応答番号、フレーム列、および方向別鍵（`QuicSpaceKeys`）を受け取ります。`ShortPacketInput.new` は宛先 ID、スピンビット、鍵フェーズ、パケット番号、最大確認応答番号、フレーム列、方向別鍵を受け取ります。これらを `build_long_packet` または `build_short_packet` に渡します。たとえば 1 バイトのパケット番号と 1 バイトの `PING` の場合、PN フィールド先頭から 4 バイト後に始まる 16 バイトのヘッダ保護サンプルを確保するために 2 バイトの `PADDING` が必要になります。パケット番号は 2⁶² 未満でなければならず（`TxError.InvalidPacketNumber`）、`LongPacketType.Retry` は独自の完全性タグ形式を持つため `TxError.InvalidLongPacketType` で拒否されます。

[`build_long_packet_integration_kat`](#references) は RFC 9001 §A.1 の初期鍵を用いてパイプライン全体を駆動し、HP 適用後の構造不変条件（form/fixed ビット、ビッグエンディアンバージョン、DCID 保存、AEAD 拡張長の上界）を検証します。[`build_short_packet_integration_kat`](#references) は 1-RTT 版です。

複数パケットの結合には `core.net.quic.connection_sm.coalesce` を使用します。`CoalescedPacket.initial`、`.zero_rtt`、`.handshake`、`.one_rtt` のリストを `CoalescePlan.new(version, dcid, scid, packets, pad_to)` に渡して `assemble(&plan)` を呼び出します。各パケット番号空間のパケット番号・最大確認応答番号・方向別鍵を指定してください。ショートヘッダパケットはデータグラム末尾に最大 1 つまで含められます（`CoalesceError.MultipleShortHeaders` / `CoalesceError.ShortHeaderNotLast`）。

`pad_to` はデータグラムの最小バイト長（上限 `MAX_PLPMTU`）を指定します。末尾のパケットが認証済みペイロード内に追加の `PADDING` フレームを運びます。ロングパケットの Length はこのパディングを含み、Length エンコード境界を跨ぐと要求最小値よりわずかに大きくなる場合があります。空のプランは `pad_to == 0` なら空のデータグラムを返し、`pad_to > 0` では `CoalesceError.InvalidDatagramSize` を返します。

`core.net.quic.connection_sm.rx` の `parse_long_packet` と `parse_short_packet` は `Result<InboundPacket, RxError>` を返します。`InboundPacket.consumed()` はすべてのバリアント（`VersionNegotiation` を含む）で消費したワイヤバイト数を返します。`InboundPacket.Long(packet)` または `InboundPacket.Short(packet)` にマッチすると `InboundLongPacket` / `InboundShortPacket` が得られ、`packet_number()` で復元済みパケット番号、`payload()` で認証済みフレームバイト列の借用を取得できます。AEAD タグ検証失敗は `RxError.AeadFailure` を返します。

## 参照 {#references}

- `vcs/specs/L2-standard/net/quic/initial_handshake_parse_kat.vr`
- `vcs/specs/L2-standard/net/quic/retry_vn_parse_kat.vr`
- `vcs/specs/L2-standard/net/quic/short_header_fields.vr`
- `vcs/specs/L2-standard/net/quic/short_header_parse_roundtrip.vr`
- `vcs/specs/L2-standard/net/quic/long_packet_type_bits.vr`
- `vcs/specs/L2-standard/net/quic/pn_encoding_kat.vr`
- `vcs/specs/L2-standard/net/quic/build_long_packet_integration_kat.vr`
- `vcs/specs/L2-standard/net/quic/build_short_packet_integration_kat.vr`
- `vcs/specs/L2-standard/net/quic/version_greased_predicate.vr`
- `vcs/specs/L2-standard/net/quic/version_negotiation_parse.vr`
- `vcs/specs/L2-standard/net/quic/rfc9001_retry_integrity_kat.vr`
