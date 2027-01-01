---
sidebar_position: 4
title: "QUIC 暗号処理 (RFC 9001)"
description: "Initial シークレット導出、パケットごとの AEAD seal/open、ヘッダ保護、Retry 整合性タグ、鍵更新、および CRYPTO 再構成。"
status: partial
status_detail: "QUIC 暗号ラベル、Initial 鍵導出、ヘッダ保護、Retry 整合性タグ、鍵更新、および CRYPTO ストリーム再構成は core-tests/net/quic/{crypto/{labels, initial, header_protection, retry}, key_update, connection_sm/{keys, handshake_driver}} で部分的なインタプリタ適合性カバレッジを備えています。core-tests/net/quic/connection_sm/aead は未検証のままです。"
locale: "ja"
canonicalId: "stdlib/net/quic/crypto"
canonicalSha256: "4bb4c98c5f3b6c2e"
slug: "/ja/docs/stdlib/net/quic/crypto"
---

# QUIC 暗号処理 — RFC 9001 {#quic-cryptography-rfc-9001}

`core.net.quic.crypto` と `core.net.quic.connection_sm.keys` は、暗号化レベルおよびトラフィック方向ごとに別々のパケット保護鍵とヘッダ保護鍵を導出し、不透明な `QuicSpaceKeys` ハンドルを通じて公開します。

## クイックスタート {#quick-start}

```verum
mount core.net.quic.crypto.initial.{derive_initial_secrets};
mount core.net.quic.crypto.retry.{
    compute_retry_integrity_tag, verify_retry_integrity_tag,
};

fn main() {
    // 1. RFC 9001 §A.1 の DCID から QUIC v1 の Initial クライアント鍵およびサーバー鍵を導出する。
    let dcid: [Byte; 8] = [
        0x83_u8, 0x94_u8, 0xc8_u8, 0xf0_u8,
        0x3e_u8, 0x51_u8, 0x57_u8, 0x08_u8,
    ];
    let secrets = derive_initial_secrets(&dcid[..]).unwrap();
    assert(secrets.client_packet_keys().is_ok());
    assert(secrets.server_packet_keys().is_ok());

    // 2. Retry 整合性タグを計算・検証し、1 ビットの改ざんを拒否する。
    let pseudo: [Byte; 16] = [
        0x08_u8, 0x83_u8, 0x94_u8, 0xc8_u8, 0xf0_u8, 0x3e_u8, 0x51_u8, 0x57_u8,
        0x08_u8, 0xf0_u8, 0x00_u8, 0x00_u8, 0x00_u8, 0x01_u8, 0x00_u8, 0x00_u8,
    ];
    let tag = compute_retry_integrity_tag(&pseudo[..]);
    assert(verify_retry_integrity_tag(&pseudo[..], &tag));

    let mut bad = tag;
    bad[0] = bad[0] ^ 0x01_u8;
    assert(!verify_retry_integrity_tag(&pseudo[..], &bad));
    print("quic initial keys + retry tag ok\n");
}
```

## Initial シークレット導出（§5.2） {#initial-secret-derivation-5-2}

クライアントの元の宛先接続 ID が QUIC v1 Initial 鍵スケジュールのシードになります：

```text
initial_salt = 0x38762cf7f55934b34d179ae6a4c80cadccbb7f0a

initial_secret          = HKDF-Extract(initial_salt, client_dst_cid)
client_initial_secret   = HKDF-Expand-Label(initial_secret, "client in", "", 32)
server_initial_secret   = HKDF-Expand-Label(initial_secret, "server in", "", 32)

client_key / server_key = HKDF-Expand-Label(role_secret, "quic key", "", 16)
client_iv  / server_iv  = HKDF-Expand-Label(role_secret, "quic iv",  "", 12)
client_hp  / server_hp  = HKDF-Expand-Label(role_secret, "quic hp",  "", 16)
```

クライアント DCID `0x8394c8f03e515708` に対する RFC 9001 §A.1 テストベクトル：

| 出力 | 期待される 16 進値 |
| --- | --- |
| `client_initial_secret` | `c00cf151ca5be075ed0ebfb5c80323c42d6b7db67881289af4008f1f6c357aea` |
| `client_initial_key` | `1f369613dd76d5467730efcbe3b1a22d` |
| `client_initial_iv` | `fa044b2f42a3fd3b46fb255c` |
| `client_initial_hp` | `9f50449e04a0e810283a1e9933adedd2` |

`derive_initial_secrets(dcid)` は元の DCID を受け取り、`Result<InitialSecrets, HkdfError>` を返します。アンラップした `InitialSecrets` 上で `client_packet_keys()` または `server_packet_keys()` を呼び出して、方向別の `Result<QuicSpaceKeys, QuicKeyError>` を取得します。

## パケットごとの AEAD（§5.3） {#per-packet-aead-5-3}

Initial パケットは常に `AES-128-GCM` を使用します。Handshake および 1-RTT トラフィックでは、`derive_space_keys(&secret, &suite)` が TLS 1.3 の `&TrafficSecret` とネゴシエート済みの `&AeadKind` を借用し、`Aes128Gcm`、`Aes256Gcm`、および `ChaCha20Poly1305` をサポートします（その他のアルゴリズムは `QuicKeyError.UnsupportedAlgorithm` を返します）。

```text
nonce      = iv XOR pad_left_64(packet_number, 12 bytes)
aad        = plaintext header bytes (パケット番号フィールドまで)
ciphertext = AEAD_seal(key, nonce, aad, payload)
tag        = ciphertext の末尾 16 バイト
```

各受信パケットの後、接続ポンプは同じデータグラム内の後続の合体パケットを処理する前に、新たに利用可能になった Handshake 鍵をインストールします。パケット番号空間（`Initial`、`Handshake`、`Application`）は厳密に独立し単調増加するシーケンス番号を維持します。

## ヘッダ保護（§5.4） {#header-protection-5-4}

AEAD 封緘の後、QUIC は 16 バイトの暗号文サンプルから導出された 5 バイトのマスクを用いて先頭ヘッダバイトとパケット番号バイトをマスクします：

```text
sample = wire[pn_offset + 4 .. pn_offset + 20]         // 16 バイト
mask   = 以下の先頭 5 バイト:
           AES-128-ECB / AES-256-ECB(hp_key, sample)   // AES スイート
           ChaCha20(hp_key, counter = u32_le(sample[0..4]),
                    nonce = sample[4..16], zeros)       // ChaCha20 スイート
```

- **先頭バイト**: 下位 4 ビット（`0x0F`、ロングヘッダ）または下位 5 ビット（`0x1F`、ショートヘッダ）と `mask[0]` の XOR。
- **パケット番号バイト**: `pn_offset + i` にある各バイトと `mask[1 + i]` の XOR。

`HpKey` は `AesEcb128([Byte; 16])`、`AesEcb256([Byte; 32])`、または `ChaCha20Block([Byte; 32])` を保持します：

```verum
mount core.net.quic.crypto.header_protection.{
    HpKey, HpMask, compute_hp_mask, apply_hp_mask,
};

fn protect_header(
    hp_key: &HpKey,
    sample: &[Byte; 16],
    wire: &mut List<Byte>,
    pn_offset: Int,
    pn_len: Int,
) {
    let mask: HpMask = compute_hp_mask(hp_key, sample);
    apply_hp_mask(wire.as_mut_slice(), true, pn_offset, pn_len, &mask);
}

fn main() {
    let key = HpKey.AesEcb128([0x1f as Byte; 16]);
    let sample: [Byte; 16] = [0xaa as Byte; 16];
    let mut wire: List<Byte> = [0xc3_u8, 0x00_u8, 0x00_u8, 0x00_u8, 0x01_u8, 0x00_u8, 0x00_u8, 0x02_u8];
    let orig_first = wire[0];
    protect_header(&key, &sample, &mut wire, 4, 2);
    assert(wire[0] != orig_first || wire[4] != 0x01_u8);
    // Applying the XOR mask a second time restores the header
    protect_header(&key, &sample, &mut wire, 4, 2);
    assert_eq(wire[0], orig_first);
    print("quic hp round-trip ok\n");
}
```

## Retry 整合性タグ（§5.8） {#retry-integrity-tag-5-8}

Retry パケットの末尾 16 バイトは、固定の RFC 9001 §5.8 AES-128-GCM 定数を使用して元の DCID と Retry ヘッダを認証します：

```text
RETRY_INTEGRITY_KEY_V1   = 0xbe0c690b9f66575a1d766b54e368c84e
RETRY_INTEGRITY_NONCE_V1 = 0x461599d35d632bf2239825bb

pseudo_packet = len(odcid) || odcid || retry_packet_without_tag
integrity_tag = AEAD_AES_128_GCM_tag(key, nonce, aad = pseudo_packet, plain = [])
```

`compute_retry_integrity_tag(pseudo)` は `[Byte; 16]` を返し、`verify_retry_integrity_tag(pseudo, &wire_tag)` は `Bool` を返します。接続層では、`core.net.quic.connection_sm.retry.accept_retry(wire, original_dcid, client_scid)` が宛先 CID とタグを検証して `Result<RetryAcceptOutcome, RetryError>` を返し、その `into_parts()` は `(server_scid, retry_token, client_keys, server_keys)` を生成します。

## 鍵更新（§6） {#key-update-6}

1-RTT トラフィック鍵は TLS 1.3 アプリケーションシークレットチェーンを介してローテーションされます：

```text
secret_{N+1} = HKDF-Expand-Label(secret_N, "quic ku", "", Hash.len)
key_{N+1}    = HKDF-Expand-Label(secret_{N+1}, "quic key", "", key_len)
iv_{N+1}     = HKDF-Expand-Label(secret_{N+1}, "quic iv",  "", 12)
```

`core.net.quic.connection_sm.keys.rotate_space_keys(&secret, &current_keys)` は `&TrafficSecret` と `&QuicSpaceKeys` を借用し、ヘッダ保護鍵を保持したまま `Result<(TrafficSecret, QuicSpaceKeys), QuicKeyError>` を返します。`core.net.quic.key_update.KeyUpdateSm` は RFC 9001 §6.6 に準拠して `KeyPhaseUsage`、機密性制限、および整合性制限を追跡します。

## `CRYPTO` ストリーム再構成 {#crypto-stream-reassembly}

各暗号化レベルは `core.net.quic.connection_sm.handshake_driver` 内に独立した `CryptoStream` を維持します。`insert(offset, bytes)` は順序外範囲をバッファリングし、連続セグメントをマージし、同一内容の再送を許容し、競合するバッファ済みバイトや 62 ビット上限を超えるオフセットを `TlsError.IllegalParameter` で拒否します。`drain_readable()` は TLS ハンドシェイクパース用に連続バイト列を返し、`reserve_outbound(n)` はチェック済み送信オフセットを割り当てます。

## 関連項目 {#see-also}

- [`core.net.quic` 概要](/ja/docs/stdlib/net/quic/) — モジュールマップとステータス。
- [TLS 1.3 鍵スケジュール](/ja/docs/stdlib/net/tls/keyschedule) — QUIC 鍵導出への `TrafficSecret` 入力。
- [QUIC パケット](/ja/docs/stdlib/net/quic/packets) — AEAD とヘッダ保護がロングヘッダとショートヘッダを包む仕組み。
