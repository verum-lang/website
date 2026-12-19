---
sidebar_position: 3
title: "QUIC パケット (RFC 9000 §17)"
description: "ロングヘッダおよびショートヘッダのパケットレイアウト、Version Negotiation、Retry、およびパース／構築パイプライン。"
locale: "ja"
canonicalId: "stdlib/net/quic/packets"
canonicalSha256: "e15a4cf96bf42324"
slug: "/ja/docs/stdlib/net/quic/packets"
---

# QUIC パケット — RFC 9000 §17 {#quic-packets-rfc-9000-17}

パケット層は `core.net.quic.packet` です。3 つのバリアントを持つ `Packet` 直和型
— `Long(LongPacket)`、`Short(ShortHeader)`、`VersionNegotiation { dcid, scid, versions }` —
に加えて、UDP トランスポートとフレームデコーダの間に位置するパース関数および構築関数を公開しています。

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
| [Initial のみ]     |
|   Token Length (i) |
|   Token (..)       |
+-------------------+
| Length (i)         |  ← PN バイト + ペイロード + 16 バイト AEAD タグをカバー
| Packet Number (1..4) |
| Payload (..)         |
+-------------------+
```

ロング型ビット `TT` がサブタイプを選択します：

| 型ビット | サブタイプ | 先頭バイト（HP 解除後） |
|:--------:|------------|-------------------------|
| `00` | Initial | `0xC0 \| pn_len−1` |
| `01` | 0-RTT | `0xD0 \| pn_len−1` |
| `10` | Handshake | `0xE0 \| pn_len−1` |
| `11` | Retry | `0xF0`（PN なし） |

予約ビット `RR` はヘッダ保護除去後に 0 でなければなりません（MUST）。セットされている場合、
受信者は PROTOCOL_VIOLATION で接続をクローズしなければなりません（MUST）。

### Initial パケット (§17.2.2) {#initial-packet-17-2-2}

Initial パケットはハンドシェイクの最初の CRYPTO フレーム（ClientHello / ServerHello）と
ACK を運びます。Token フィールドはサーバーの Retry トークン（Retry 後）または `NEW_TOKEN`
トークン（再開接続時）をエコーし、それ以外の場合は空です。

空トークン・最小 DCID の Initial におけるワイヤレイアウト：

```
0xC0                                       ← 先頭バイト, pn_len=1
0x00 0x00 0x00 0x01                        ← VERSION_1
0x04 0xAA 0xBB 0xCC 0xDD                   ← 4 バイト DCID
0x00                                       ← 空 SCID
0x00                                       ← 空トークン長
0x04                                       ← Length = 4 (1 PN + 3 ペイロード)
0x02                                       ← packet_number = 2
0x01 0x02 0x03                             ← ペイロード
```

[`initial_handshake_parse_kat`](#references) はこの正確なレイアウトに加えて、
4 バイトトークン（"tokn"）バリアントおよび切り詰められたトークンの拒否を検証します。

### Handshake と 0-RTT (§17.2.3 / §17.2.4) {#handshake-and-0-rtt-17-2-3-17-2-4}

Token フィールドを除いて Initial と同一であり、型ビットのみが異なります。Handshake パケットは
`handshake_secret` から導出されたハンドシェイク段階の AEAD 鍵で暗号化され、0-RTT は再開時に
導出されたアーリーデータ鍵を使用します。

### Retry (§17.2.5) {#retry-17-2-5}

QUIC v1 の Retry は、サーバーが選択した送信元接続 ID、トークン、および 16 バイトの整合性タグを
運びます。宛先 ID はクライアントの Initial パケットの送信元 ID をエコーします。

```
0xF0–0xFF                                  ← 先頭バイト, type=11 (Retry)
0x00 0x00 0x00 0x01                        ← VERSION_1
[DCID length + DCID]
[SCID length + SCID]
[Retry Token (可変)]
[Integrity Tag (16 バイト固定)]
```

タグは RFC 9001 §5.8 の固定鍵／ナンスを用いた AEAD_AES_128_GCM です。

```
RETRY_INTEGRITY_KEY_V1   = 0xbe0c690b9f66575a1d766b54e368c84e
RETRY_INTEGRITY_NONCE_V1 = 0x461599d35d632bf2239825bb
```

AAD は長さプレフィックス付きの元の宛先 ID の後に、タグの直前までの受信済み Retry の
すべてのバイト列を続けたものです。パケットを構築するには、バージョン、元の宛先 ID、
クライアント送信元 ID、サーバー Retry 送信元 ID、およびトークンを
`core.net.quic.connection_sm.retry` の `build_server_retry` に渡します。サーバーの Retry
送信元 ID は、次の Initial 鍵のための HKDF 入力鍵マテリアルとなります。
[RFC 9001 §5.2](https://www.rfc-editor.org/rfc/rfc9001#section-5.2)

### Version Negotiation (§17.2.1) {#version-negotiation-17-2-1}

特殊な先頭バイト形式です — 型ビットに関わらず Version フィールド = `0x00000000` が
VN 分岐を選択します。本体は 4 バイトのサポート対象バージョンのリストです。

```
[先頭バイト: 任意]
0x00 0x00 0x00 0x00                        ← version = 0 → VN センチネル
[DCID length + DCID]
[SCID length + SCID]
[Supported Versions: 各 4 バイト, N ≥ 1]
```

`parse_long` は `version == 0` を観測すると VN パースにディスパッチします。
RFC 9369 QUIC v2 (0x6B3343CF) は v1 (0x00000001) とともに現れ、さらに RFC 8701 に
準拠した greased バージョン（各バイトの下位ニブルが 0xA — 例：`0xAABAAAAA` は仕様通り greased）が
加わります。[`version_greased_predicate`](#references) および [`retry_vn_parse_kat`](#references) を
参照してください。

## ショートヘッダパケット (§17.3) {#short-header-packets-17-3}

1-RTT パケットはコンパクトなヘッダを使用し、DCID 長は *ワイヤ上に含まれません* —
受信者は CID 発行コンテキストからそれを把握しています。

```
+-+-+-+-+-+-+-+-+
|0|1|S|R R|K|P P|    ← form(0) | fixed(1) | spin | reserved(2) | key_phase | pn_len-1(2)
+-+-+-+-+-+-+-+-+
| Destination CID (dcid_len バイト)      |
| Packet Number (1..4 バイト)            |
| Payload (..)                           |
```

ビットの意味：

- **ビット 7 (form)** = ショートヘッダでは 0。
- **ビット 6 (fixed)** = 1。GREASE ネゴシエーションなしで 0 を受信した場合、受信者は
  PROTOCOL_VIOLATION でクローズしなければなりません（MUST）。
- **ビット 5 (spin)** — RFC 9000 §17.4 のレイテンシスピンビット。任意のパッシブ RTT シグナル。
- **ビット 4-3 (reserved)** — HP 解除後は 0 でなければなりません（MUST）。
- **ビット 2 (key phase)** — RFC 9001 §6 鍵更新シグナル（ローテーションごとに反転）。
- **ビット 1-0 (pn_len-1)** — 00→1B、01→2B、10→3B、11→4B。

ヘッダ保護はビット 0-4（下位 5 ビット）と PN バイト列をマスクします。ビット 5-7
（spin / fixed / form）は観測可能なまま残ります。[`short_header_fields`](#references) および
[`short_header_parse_roundtrip`](#references) を参照してください。

## パケット番号エンコーディング (§17.1) {#packet-number-encoding-17-1}

パケット番号は完全な 62 ビット値ですが、ワイヤ形式はフラグビットに応じて 1〜4 バイトに
切り詰められます。`encode_packet_number_len(pn, largest_acked)` は、切り詰められた形式が
曖昧にならない最小の幅を選択します。

```
range_of_interest = 2 × (pn - largest_acked)
pn_nbits = ceil(log2(range_of_interest))
pn_len = (pn_nbits + 7) / 8
```

デコーダは標準のウィンドウ復元アルゴリズム（RFC 9000 §A.3）を用いて
`decode_packet_number(largest_pn, truncated_pn, pn_nbits)` によりこれを逆変換します。
[`pn_encoding_kat`](#references) を参照してください。

## 構築パイプライン {#build-pipeline}

```
frames: List<QuicFrame>
  → 各要素に対して encode_frame (→ ペイロードバイト列)
  → ヘッダ構築 (first byte | version | CIDs | [token] | length | pn)
  → AEAD-seal(aead_key, nonce = iv XOR pn, aad = header, payload)
  → sample = ciphertext[4..20] から HP マスクを適用
  → ワイヤデータグラム
```

`core.net.quic.connection_sm.tx` のパケットビルダーは借用された入力を受け取ります。
`LongPacketInput.new` はロングパケット型、バージョン、宛先および送信元接続 ID、トークン、
パケット番号、最大確認応答番号、フレーム列、および方向鍵を受け取ります。`ShortPacketInput.new` は
宛先 ID、スピンビット、鍵フェーズ、パケット番号、最大確認応答番号、フレーム列、および方向鍵を
受け取ります。入力を `build_long_packet` または `build_short_packet` に渡します。たとえば、
1 バイトのパケット番号と 1 バイトの PING には、ヘッダ保護サンプルを提供するために 2 バイトの
PADDING が必要です。パケット番号は 2⁶² 未満でなければなりません。Retry パケットは独自の
整合性タグ形式を使用します。

[`build_long_packet_integration_kat`](#references) は RFC 9001 §A.1 の Initial 鍵を用いて
パイプライン全体を駆動し、HP 後の構造的不変条件（form/fixed ビット、ビッグエンディアンバージョン、
DCID 保存、AEAD 拡張の上限）をアサートします。
[`build_short_packet_integration_kat`](#references) はその 1-RTT 版です。

パケットをコアレス（結合）するには、`CoalescedPacket.initial`、`.zero_rtt`、`.handshake`、
または `.one_rtt` の値のリストを `CoalescePlan.new(version, dcid, scid, packets, pad_to)` に渡し、
`assemble(&plan)` を呼び出します。各パケットの番号空間に対してパケット番号、最大確認応答番号、
および方向鍵を供給してください。ショートヘッダパケットは末尾に 1 回だけ配置できます。

`pad_to` は最小データグラムサイズをバイト単位で設定します。最後のパケットが、認証されたペイロード内に
追加の PADDING フレームを運びます。ロングパケットの Length にはそのパディングが含まれ、
Length エンコーディングの境界をまたぐと要求された最小値よりわずかに大きいデータグラムになることが
あります。`pad_to` が 0 の場合、空のプランは空のデータグラムを生成することがあります。

受信関数 `parse_long_packet` および `parse_short_packet` は `InboundPacket` を返します。
その `consumed()` メソッドは、Version Negotiation パケットを含むパケットのワイヤバイト数を返します。
`Long` および `Short` バリアントでは、`packet_number()` が復元された番号を返し、`payload()` が
認証されたフレームバイト列を借用します。タグ検証の失敗は `RxError.AeadFailure` を返します。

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
