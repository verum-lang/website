---
sidebar_position: 4
title: "QUIC 暗号処理 (RFC 9001)"
description: "Initial シークレット導出、パケットごとの AEAD seal/open、ヘッダ保護、Retry 整合性タグ、および鍵更新。"
locale: "ja"
canonicalId: "stdlib/net/quic/crypto"
canonicalSha256: "ad9376a46c3df12e"
slug: "/ja/docs/stdlib/net/quic/crypto"
---

# QUIC 暗号処理 — RFC 9001 {#quic-cryptography-rfc-9001}

QUIC v1 の鍵スケジュールは、各通信方向に対して別々の鍵を導出します。
パケット操作は不透明な `QuicSpaceKeys` 値を受け取ります。

## Initial シークレット導出 (§5.2) {#initial-secret-derivation-5-2}

クライアントの宛先 CID が Initial 鍵スケジュールのシードになります。

```
initial_salt = 0x38762cf7f55934b34d179ae6a4c80cadccbb7f0a

initial_secret          = HKDF-Extract(initial_salt, client_dst_cid)
client_initial_secret   = HKDF-Expand-Label(initial_secret, "client in", "", 32)
server_initial_secret   = HKDF-Expand-Label(initial_secret, "server in", "", 32)

client_key / server_key = HKDF-Expand-Label(role_secret, "quic key", "", 16)
client_iv  / server_iv  = HKDF-Expand-Label(role_secret, "quic iv",  "", 12)
client_hp  / server_hp  = HKDF-Expand-Label(role_secret, "quic hp",  "", 16)
```

クライアント DCID `0x8394c8f03e515708` に対する RFC 9001 §A.1 の既知解答（KAT）：

| 出力 | 期待値 |
|------|--------|
| `client_initial_secret` | `c00cf151ca5be075ed0ebfb5c80323c4 2d6b7db67881289af4008f1f6c357aea` |
| `client_initial_key` | `1f369613dd76d5467730efcbe3b1a22d` |
| `client_initial_iv` | `fa044b2f42a3fd3b46fb255c` |
| `client_initial_hp` | `9f50449e04a0e810283a1e9933adedd2` |

`derive_initial_secrets(dcid)` はクライアントの Initial から得た元の宛先接続 ID を受け取ります。
クライアントが送信するパケットにはその結果に対して `client_packet_keys()` を、サーバーが送信する
パケットには `server_packet_keys()` を呼び出します。どちらのメソッドも `Result<QuicSpaceKeys, QuicKeyError>` を返します。

[`rfc9001_initial_secret_kat`](#references) および
[`initial_salt_label_kat`](#references) を参照してください。

## パケットごとの AEAD (§5.3) {#per-packet-aead-5-3}

接続は Initial パケットに AES-128-GCM を使用します。ハンドシェイクおよびアプリケーショントラフィックでは、
`derive_space_keys(secret, suite)` が TLS の `TrafficSecret` とネゴシエートされた `AeadKind` を
受け取ります。AES-128-GCM、AES-256-GCM、および ChaCha20-Poly1305 をサポートしています。
その他のスイートは `QuicKeyError.UnsupportedAlgorithm` を返します。

各パケットを受信した後、接続ポンプは同じデータグラム内の次のパケットを開く前に、
TLS から利用可能になった Handshake 鍵をインストールします。クライアントはクライアントハンドシェイク
トラフィックシークレットで送信し、サーバーはサーバーハンドシェイクトラフィックシークレットで送信します。

```
nonce       = iv XOR pad_left_64(packet_number, 12 bytes)
aad         = plaintext header bytes (up through PN field)
ciphertext  = AEAD_seal(key, nonce, aad, payload)
tag         = last 16 bytes of ciphertext
```

シーケンスカウンタは厳密に単調増加します — `seal` / `open` が成功するたびに、
その空間の次 PN カウンタがちょうど 1 だけ増加します（V8 定理、
[`v8_aead_seq_theorem`](#references)）。異なる PN 空間間で PN 境界をまたいでも
相互に結び付けられることはありません。Initial、Handshake、Application は独立しています
（V4 定理、[`v4_pn_monotonic_theorem`](#references)）。

## ヘッダ保護 (§5.4) {#header-protection-5-4}

ペイロードを暗号化（seal）した後、QUIC は暗号文のサンプルから導出したマスクを用いて
先頭バイトとパケット番号バイトを保護します。

```
sample = ciphertext[offset_of_PN_start + 4 ..= offset_of_PN_start + 19]   (16 バイト)
mask   = 以下の先頭 5 バイト:
           * AES-128-ECB / AES-256-ECB(hp_key, sample) — AES-128 / AES-256 スイート
           * ChaCha20(hp_key, counter = u32_le(sample[0..4]),
                              nonce   = sample[4..16],
                              zeros)                  — ChaCha20 スイート
```

適用ビット：

- **先頭バイト:** 下位 4 ビット（ロングヘッダ）または下位 5 ビット（ショートヘッダ）を
  `mask[0]` と XOR します。
- **パケット番号バイト:** PN フィールド内の各バイトを `mask[1 + i]` と XOR します。

HP 鍵の種類は、`HpKey.AesEcb128([Byte;16])`、`HpKey.AesEcb256([Byte;32])`、
または `HpKey.ChaCha20Block([Byte;32])` として表現され、AEAD ファミリに基づいて
鍵導出時に構築されます。

API：

```verum
mount core.net.quic.crypto.header_protection.{
    HpKey, HpMask, compute_hp_mask, apply_hp_mask,
};

let mask: HpMask = compute_hp_mask(&hp_key, &sample);
apply_hp_mask(&mut wire, /* is_long */ true, pn_offset, pn_len, &mask);
```

KAT：

- [`hp_mask_aes_roundtrip`](#references) — AES-128 / AES-256 マスクの決定性 +
  適用が XOR 逆変換であること + 先頭バイトのクランプ（ロングは 0x0F、ショートは 0x1F）。
- [`rfc9001_chacha20_hp_kat`](#references) — ChaCha20 HP 導出。

## Retry 整合性タグ (§5.8) {#retry-integrity-tag-5-8}

Retry パケットは暗号化されたペイロードを持ちません。末尾の 16 バイトが、
Retry ヘッダ全体と元の DCID を認証します。

```
pseudo_packet  = len(odcid) || odcid || retry_packet_without_tag
integrity_tag  = AEAD_AES_128_GCM_tag(
                   key    = RETRY_INTEGRITY_KEY_V1,
                   nonce  = RETRY_INTEGRITY_NONCE_V1,
                   aad    = pseudo_packet,
                   plain  = [])
```

固定定数：

```
RETRY_INTEGRITY_KEY_V1   = 0xbe0c690b9f66575a1d766b54e368c84e
RETRY_INTEGRITY_NONCE_V1 = 0x461599d35d632bf2239825bb
```

長さプレフィックス付きの元の宛先 ID とタグの直前までの受信済み Retry バイト列を
1 つのスライスとして `compute_retry_integrity_tag(pseudo)` に渡すと、`[Byte; 16]` の
タグが直接返されます。`verify_retry_integrity_tag(pseudo, &wire_tag)` は 16 バイトの
タグを検証し、`Bool` を返します。

接続層（`core.net.quic.connection_sm.retry`）では、受信したパケット全体を渡して
`accept_retry(wire, original_dcid, client_scid)` を呼び出します。この関数は
`Result<RetryAcceptOutcome, RetryError>` を返し、宛先 ID を検証するとともに、
先頭バイトの下位 4 ビットを含む元のヘッダバイト列を認証します。成功すると、
`into_parts()` が `(ConnectionId, List<Byte>, QuicSpaceKeys, QuicSpaceKeys)` —
サーバーの送信元 ID、Retry トークン、クライアント書き込み鍵、およびサーバー書き込み鍵 — を返します。
次の Initial の宛先としてその ID を使用してください。不透明な鍵ハンドルは、それぞれの方向における
QUIC パケット保護をサポートします。
[RFC 9001 Appendix A.4](https://www.rfc-editor.org/rfc/rfc9001#appendix-A.4)

## 鍵更新 (§6) {#key-update-6}

RFC 9001 §6 は、TLS 1.3 アプリケーショントラフィックシークレットチェーンを介して
1-RTT トラフィック鍵をローテーションします。

```
current_secret_N+1 = HKDF-Expand-Label(current_secret_N, "quic ku", "", Hash.len)
key_N+1            = HKDF-Expand-Label(current_secret_N+1, "quic key", "", key_len)
iv_N+1             = HKDF-Expand-Label(current_secret_N+1, "quic iv",  "", 12)
```

`rotate_space_keys(secret, current_keys)`（`core.net.quic.connection_sm.keys`）は、
次の方向のトラフィックシークレット、パケット鍵、および IV を含む
`Result<(TrafficSecret, QuicSpaceKeys), QuicKeyError>` を返します。返されるパケット鍵は
ヘッダ保護鍵を保持します。ショートヘッダの Key Phase ビットが連続する世代を区別します。
送信者は、現在の世代のパケットを ACK が確認した後に、次の更新を開始できます。
[RFC 9001 §6](https://www.rfc-editor.org/rfc/rfc9001.html#section-6)

## CRYPTO ストリーム再構成 {#crypto-stream-reassembly}

各暗号化レベルには、`core.net.quic.connection_sm.handshake_driver` 内に独立した
`CryptoStream` があります。その `insert(offset, bytes)` メソッドは Result を返します。
順不同な範囲をバッファリングし、隣接する範囲を結合し、一致する再送を受理します。
矛盾するバッファ済み重複および 62 ビットストリーム上限を超えるオフセットは
`TlsError.IllegalParameter` を返します。読み取りカーソルより前のバイトはすでに配信済みです。
`drain_readable()` は連続したプレフィックスを返し、`reserve_outbound(n)` は送信用バイトの
チェック済み範囲を予約します。

ハンドシェイクドライバは、TLS の状態を進行させる前に完全な TLS ハンドシェイクヘッダとボディを待機します。
`completion()` は完了したクライアントまたはサーバーのハンドシェイク結果を借用します。
ポンプはエンドポイントの役割に応じてアプリケーションの送受信鍵を導出します。

## 参照 {#references}

- `vcs/specs/L2-standard/net/kat/rfc9001_client_initial.vr`
- `vcs/specs/L2-standard/net/kat/rfc9001_server_initial.vr`
- `vcs/specs/L2-standard/net/quic/initial_salt_label_kat.vr`
- `vcs/specs/L2-standard/net/quic/rfc9001_initial_secret_kat.vr`
- `vcs/specs/L2-standard/net/quic/rfc9001_retry_integrity_kat.vr`
- `vcs/specs/L2-standard/net/quic/rfc9001_chacha20_hp_kat.vr`
- `vcs/specs/L2-standard/net/quic/hp_mask_aes_roundtrip.vr`
- `vcs/specs/L2-standard/net/quic/retry_constants_surface.vr`
- `vcs/specs/L2-standard/net/quic/key_update_actions.vr`
- `vcs/specs/L2-standard/net/quic/key_update_limits.vr`
- `vcs/specs/L2-standard/net/quic/key_update_typecheck.vr`
- `vcs/specs/L2-standard/net/tls13/v2_key_update_theorem.vr`
- `vcs/specs/L2-standard/net/tls13/v8_aead_seq_theorem.vr`
- `vcs/specs/L2-standard/net/quic/v4_pn_monotonic_theorem.vr`
