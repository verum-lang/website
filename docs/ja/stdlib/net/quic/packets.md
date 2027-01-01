---
sidebar_position: 3
title: "QUIC パケット (RFC 9000 §17)"
description: "ロングヘッダおよびショートヘッダのパケットレイアウト、Version Negotiation、Retry、パケット番号符号化、および保護付き構築／受信パイプライン。"
status: partial
status_detail: "パケットヘッダコーデック、結合（coalescing）、および TX/RX/Retry パイプラインは core-tests/net/quic/packet および core-tests/net/quic/connection_sm/{tx, rx, coalesce, retry} にわたって部分的なインタプリタ適合性カバレッジを備えています。ネイティブ AOT パリティは別途追跡されています。"
locale: "ja"
canonicalId: "stdlib/net/quic/packets"
canonicalSha256: "40f566b52b8d963b"
slug: "/ja/docs/stdlib/net/quic/packets"
---

# QUIC パケット — RFC 9000 §17 {#quic-packets-rfc-9000-17}

平文パケットコーデックは `core.net.quic.packet` にあり、`Packet` 直和型（`Long(LongPacket)`、`Short(ShortHeader)`、`VersionNegotiation { .. }`）とともに `parse_long`、`parse_short`、`encode_packet_number_len`、および `decode_packet_number` を公開します（`LongHeader`、`LongBody`、`LongPacket`、`ShortHeader`、および `Packet.VersionNegotiation` のすべてのフィールドは `core.net.quic.packet` に非公開です）。AEAD シールとヘッダ保護を組み合わせた保護付き TX、RX、結合（coalescing）、および Retry パイプラインは `core.net.quic.connection_sm.{tx, rx, coalesce, retry}` にあります。

## クイックスタート {#quick-start}

```verum
mount core.net.quic.version.{is_supported, is_greased};
mount core.net.quic.packet.{
    Packet, parse_long, encode_packet_number_len, decode_packet_number,
};

fn main() {
    // QUIC v1 のサポートと RFC 8701 の GREASE バージョン検出を確認する。
    assert(is_supported(0x00000001_u32));
    assert(is_greased(0x0A1A2A3A_u32));

    // largest_acked = 0x0001_0000 を指定してパケット番号 0x0001_0005 を切り詰める。
    let (truncated, pn_bytes) = encode_packet_number_len(65541_u64, Maybe.Some(65536_u64));
    let recovered = decode_packet_number(65536_u64, truncated, (pn_bytes as UInt32) * 8_u32);
    assert_eq(recovered, 65541_u64);

    // 平文の Initial パケットをデコードする（1 バイト PN、4 バイト DCID、空の SCID／トークン）。
    let raw: [Byte; 17] = [
        0xC0_u8,
        0x00_u8, 0x00_u8, 0x00_u8, 0x01_u8,
        0x04_u8, 0xAA_u8, 0xBB_u8, 0xCC_u8, 0xDD_u8,
        0x00_u8, 0x00_u8, 0x04_u8, 0x02_u8,
        0x01_u8, 0x02_u8, 0x03_u8,
    ];
    let packet = parse_long(&raw[..]).unwrap();
    assert(packet is Packet.Long(_));
    print(f"quic packet decode ok: pn={recovered}\n");
}
```

## ロングヘッダパケット (§17.2) {#long-header-packets-17-2}

```text
+-+-+-+-+-+-+-+-+
|1|1|T T|R R|P P|    // form(1) | fixed(1) | type(2) | reserved(2) | pn_len-1(2)
+-+-+-+-+-+-+-+-+
|     Version (32)   |
+--------------------+
| DCID Length (8)    |
| DCID (0..160)      |
| SCID Length (8)    |
| SCID (0..160)      |
+--------------------+
| [Initial only]     |
|   Token Length (i) |
|   Token (..)       |
+--------------------+
| Length (i)         |  // PN バイト + ペイロード + 16 バイト AEAD タグ
| Packet Number (1..4) |
| Payload (..)       |
+--------------------+
```

ロング型ビット `TT` が `LongPacketType` を選択します。

| 型ビット | サブタイプ | 先頭バイト（HP 解除後） |
| :---: | --- | --- |
| `00` | `Initial` | `0xC0 \| (pn_len - 1)` |
| `01` | `ZeroRtt` | `0xD0 \| (pn_len - 1)` |
| `10` | `Handshake` | `0xE0 \| (pn_len - 1)` |
| `11` | `Retry` | `0xF0`（パケット番号なし） |

RFC 9000 §17.2 に従い、予約ビット `RR` はヘッダ保護解除後に `0` でなければなりません（非ゼロのビットに対しては `TransportErrorCode.PROTOCOL_VIOLATION`；HP 解除後の予約ビットおよび固定ビットの検証は、`packet.vr` / `rx.vr` ではまだ自動的には強制されていません）。

### Initial、Handshake、および 0-RTT (§17.2.2–§17.2.4) {#initial-handshake-and-0-rtt-17-2-2-17-2-4}

Initial パケットは初期の `CRYPTO` および `ACK` フレームに加え、任意の Retry または `NEW_TOKEN` トークンを運びます。4 バイト DCID を持つ空トークンの Initial パケットの平文レイアウト例:

```text
0xC0                                       // 先頭バイト、pn_len = 1
0x00 0x00 0x00 0x01                        // VERSION_1
0x04 0xAA 0xBB 0xCC 0xDD                   // 4 バイト DCID
0x00                                       // 空の SCID
0x00                                       // 空のトークン長
0x04                                       // Length = 4 (1 PN + 3 ペイロード)
0x02                                       // packet_number = 2
0x01 0x02 0x03                             // ペイロード
```

Handshake パケットと 0-RTT パケットは Token フィールドを除き同じヘッダレイアウトを使用し、型ビットと暗号化鍵のみが異なります。

### Retry (§17.2.5) {#retry-17-2-5}

QUIC v1 Retry パケットは、サーバーが選択した送信元 CID、不透明な Retry トークン、および RFC 9001 §5.8 の固定鍵とノンス（`core.net.quic.crypto.retry`）で計算された 16 バイトの `AEAD_AES_128_GCM` 完全性タグを運びます。

```text
0xF0..0xFF                                 // 先頭バイト、type = 11 (Retry)
0x00 0x00 0x00 0x01                        // VERSION_1
[DCID length + DCID]
[SCID length + SCID]
[Retry Token (可変長)]
[Integrity Tag (16 バイト)]
```

サーバー側では `core.net.quic.connection_sm.retry.build_server_retry` を、クライアント側では `accept_retry` を使用してください。`accept_retry` はタグを検証し、サーバーの Retry SCID から新しい Initial 鍵を導出します（[RFC 9001 §5.2](https://www.rfc-editor.org/rfc/rfc9001#section-5.2)）。

### Version Negotiation (§17.2.1) {#version-negotiation-17-2-1}

`Version == 0x00000000`（`VERSION_NEGOTIATION`）のとき、`parse_long` は 4 バイトのサポート対象バージョンのリストを含む Version Negotiation パケットをデコードします。`core.net.quic.version` は `VERSION_1`（`0x00000001`）、`VERSION_2`（`0x6B3343CF`、RFC 9369）、および `VERSION_NEGOTIATION`（`0x00000000`）を定義します。`is_supported(v)` は `VERSION_1` を受理し、`is_greased(v)` は `0x?A?A?A?A` 形式の RFC 8701 GREASE 値に一致します。

## ショートヘッダパケット (§17.3) {#short-header-packets-17-3}

1-RTT パケットはワイヤ上から DCID 長を省略します（ローカル CID 長から既知であるため）。

```text
+-+-+-+-+-+-+-+-+
|0|1|S|R R|K|P P|    // form(0) | fixed(1) | spin | reserved(2) | key_phase | pn_len-1(2)
+-+-+-+-+-+-+-+-+
| Destination CID (dcid_len バイト)     |
| Packet Number (1..4 バイト)           |
| Payload (..)                          |
```

- ビット 7 (`form`) = `0`、ビット 6 (`fixed`) = `1`（GREASE ビットがネゴシエートされない限り必須）。
- ビット 5 (`spin`) = RFC 9000 §17.4 レイテンシスピンビット。
- ビット 4–3 (`reserved`) = HP 解除後に `0` でなければならない。
- ビット 2 (`key_phase`) = RFC 9001 §6 の鍵ローテーションごとにトグル。
- ビット 1–0 (`pn_len - 1`) = 1、2、3、または 4 PN バイト。

ヘッダ保護は先頭バイトの下位 5 ビットと PN バイトをマスクし、`form`、`fixed`、および `spin` ビットは観測可能なまま残します。

## パケット番号の符号化 (§17.1) {#packet-number-encoding-17-1}

パケット番号はワイヤ上で 1〜4 バイトに切り詰められる 62 ビット整数です。`encode_packet_number_len(pn: UInt64, largest_acked: Maybe<UInt64>) -> (UInt32, UInt8)` は曖昧さのない最短のエンコーディングを選択します。

```text
range_of_interest = 2 * (pn - largest_acked)
pn_nbits = floor(log2(range_of_interest)) + 1   // RFC 9000 §A.2
pn_len   = (pn_nbits + 7) / 8
```

`decode_packet_number(largest_pn, truncated_pn, pn_nbits)` は RFC 9000 §A.3 に従って完全なパケット番号を復元します。

## 保護付き TX、結合、および RX パイプライン {#protected-tx-coalescing-and-rx-pipelines}

```text
frames: List<QuicFrame>
  -> 各フレームに encode_frame
  -> 平文ヘッダの構築 (先頭バイト、バージョン、CID 群、[トークン]、長さ、PN)
  -> AEAD seal(key, nonce = iv XOR pn, aad = header, payload)
  -> sample = wire[pn_offset + 4 .. pn_offset + 20] からヘッダ保護マスクを適用
  -> ワイヤデータグラム
```

- **TX (`core.net.quic.connection_sm.tx`)**: `LongPacketInput.new` および `ShortPacketInput.new` は CID、フレーム、および方向別の `QuicSpaceKeys` を借用し、`build_long_packet` または `build_short_packet` へ渡します。短いペイロード（1 バイト PN + 1 バイト `PING` など）は、`PADDING` を手動で追加しなくても 16 バイトのヘッダ保護サンプルを確保できるよう、`encode_frames` によって少なくとも `4 - pn_len` バイトまで自動的にパディングされます。`>= 2⁶²` のパケット番号は `TxError.InvalidPacketNumber` で失敗し、`LongPacketType.Retry` を渡すと `TxError.InvalidLongPacketType` を返します。
- **結合 (`core.net.quic.connection_sm.coalesce`)**: `CoalescedPacket.{initial, zero_rtt, handshake, one_rtt}` エントリを `CoalescePlan.new(version, dcid, scid, packets, pad_to)` に渡し、`assemble(&plan)` を呼び出します。ショートヘッダパケットは最大 1 つのみ、かつ末尾にのみ配置できます（`CoalesceError.MultipleShortHeaders` / `CoalesceError.ShortHeaderNotLast`）。`pad_to` は最後のパケットの認証済みペイロード内に `PADDING` を追加することで、最大 `MAX_PLPMTU` までの最小データグラム長を設定します（非ゼロの `pad_to` を伴う空のプランは `CoalesceError.InvalidDatagramSize` を返します）。
- **RX (`core.net.quic.connection_sm.rx`)**: `parse_long_packet` と `parse_short_packet` は `Result<InboundPacket, RxError>` を返します。`InboundPacket.consumed()` はすべてのバリアントにわたって消費されたワイヤバイト数を報告し、`InboundLongPacket` と `InboundShortPacket` は `packet_number()` と `payload()` を公開します。タグ検証の失敗は `RxError.AeadFailure` を返します。

## 関連項目 {#see-also}

- [`core.net.quic` の概要](/ja/docs/stdlib/net/quic/) — モジュールマップと適合性ステータス。
- [QUIC フレーム](/ja/docs/stdlib/net/quic/frames) — ペイロードフレームのエンコーディング。
- [QUIC 暗号処理](/ja/docs/stdlib/net/quic/crypto) — AEAD 鍵、ヘッダ保護、および Retry タグ。
