---
sidebar_position: 4
title: "QUIC 密碼學 (RFC 9001)"
description: "初始密鑰衍生、逐封包 AEAD 封裝與開啟、標頭保護、Retry 完整性標籤、金鑰更新以及 CRYPTO 重組。"
status: partial
status_detail: "QUIC 密碼標籤、Initial 金鑰衍生、標頭保護、Retry 完整性標籤、金鑰更新與 CRYPTO 串流重組在 core-tests/net/quic/{crypto/{labels, initial, header_protection, retry}, key_update, connection_sm/{keys, handshake_driver}} 中具備部分直譯器一致性涵蓋；core-tests/net/quic/connection_sm/aead 仍為未驗證狀態。"
locale: "zh-tw"
canonicalId: "stdlib/net/quic/crypto"
canonicalSha256: "4bb4c98c5f3b6c2e"
slug: "/zh-tw/docs/stdlib/net/quic/crypto"
---

# QUIC 密碼學 — RFC 9001 {#quic-cryptography-rfc-9001}

`core.net.quic.crypto` 與 `core.net.quic.connection_sm.keys` 會為每個加密層級與流量方向衍生各自獨立的封包保護金鑰與標頭保護金鑰，並透過不透明的 `QuicSpaceKeys` 控制代碼公開。

## 快速入門 {#quick-start}

```verum
mount core.net.quic.crypto.initial.{derive_initial_secrets};
mount core.net.quic.crypto.retry.{
    compute_retry_integrity_tag, verify_retry_integrity_tag,
};

fn main() {
    // 1. 從 RFC 9001 §A.1 DCID 衍生 QUIC v1 Initial 用戶端與伺服器金鑰。
    let dcid: [Byte; 8] = [
        0x83_u8, 0x94_u8, 0xc8_u8, 0xf0_u8,
        0x3e_u8, 0x51_u8, 0x57_u8, 0x08_u8,
    ];
    let secrets = derive_initial_secrets(&dcid[..]).unwrap();
    assert(secrets.client_packet_keys().is_ok());
    assert(secrets.server_packet_keys().is_ok());

    // 2. 計算並驗證 Retry 完整性標籤，接著拒絕 1 位元竄改。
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

## 初始密鑰衍生（§5.2） {#initial-secret-derivation-5-2}

用戶端的原始目的地連線 ID（destination connection ID）作為 QUIC v1 Initial 金鑰排程的種子：

```text
initial_salt = 0x38762cf7f55934b34d179ae6a4c80cadccbb7f0a

initial_secret          = HKDF-Extract(initial_salt, client_dst_cid)
client_initial_secret   = HKDF-Expand-Label(initial_secret, "client in", "", 32)
server_initial_secret   = HKDF-Expand-Label(initial_secret, "server in", "", 32)

client_key / server_key = HKDF-Expand-Label(role_secret, "quic key", "", 16)
client_iv  / server_iv  = HKDF-Expand-Label(role_secret, "quic iv",  "", 12)
client_hp  / server_hp  = HKDF-Expand-Label(role_secret, "quic hp",  "", 16)
```

RFC 9001 §A.1 針對用戶端 DCID `0x8394c8f03e515708` 的測試向量：

| 輸出 | 預期十六進位值 |
| --- | --- |
| `client_initial_secret` | `c00cf151ca5be075ed0ebfb5c80323c42d6b7db67881289af4008f1f6c357aea` |
| `client_initial_key` | `1f369613dd76d5467730efcbe3b1a22d` |
| `client_initial_iv` | `fa044b2f42a3fd3b46fb255c` |
| `client_initial_hp` | `9f50449e04a0e810283a1e9933adedd2` |

`derive_initial_secrets(dcid)` 接受原始 DCID 並回傳 `Result<InitialSecrets, HkdfError>`；對解包後的 `InitialSecrets` 呼叫 `client_packet_keys()` 或 `server_packet_keys()`，即可取得方向性的 `Result<QuicSpaceKeys, QuicKeyError>`。

## 逐封包 AEAD（§5.3） {#per-packet-aead-5-3}

Initial 封包一律使用 `AES-128-GCM`。針對 Handshake 與 1-RTT 流量，`derive_space_keys(&secret, &suite)` 借用 TLS 1.3 `&TrafficSecret` 與協商後的 `&AeadKind`，支援 `Aes128Gcm`、`Aes256Gcm` 與 `ChaCha20Poly1305`（其他演算法回傳 `QuicKeyError.UnsupportedAlgorithm`）。

```text
nonce      = iv XOR pad_left_64(packet_number, 12 bytes)
aad        = 明文標頭位元組（至封包編號欄位為止）
ciphertext = AEAD_seal(key, nonce, aad, payload)
tag        = ciphertext 的尾端 16 位元組
```

每次收到連入封包後，連線泵（connection pump）會在處理同一資料報（datagram）中後續合併的封包之前，先安裝新可用的 Handshake 金鑰。封包編號空間（`Initial`、`Handshake`、`Application`）維持嚴格獨立且單調遞增的序號。

## 標頭保護（§5.4） {#header-protection-5-4}

AEAD 封裝後，QUIC 會使用從 16 位元組密文樣本衍生出的 5 位元組遮罩來遮罩第一個標頭位元組與封包編號位元組：

```text
sample = wire[pn_offset + 4 .. pn_offset + 20]         // 16 位元組
mask   = 以下結果的前 5 位元組：
           AES-128-ECB / AES-256-ECB(hp_key, sample)   // AES 套件
           ChaCha20(hp_key, counter = u32_le(sample[0..4]),
                    nonce = sample[4..16], zeros)       // ChaCha20 套件
```

- **第一個位元組**：低 4 位元（`0x0F`，長標頭）或低 5 位元（`0x1F`，短標頭）XOR `mask[0]`。
- **封包編號位元組**：位於 `pn_offset + i` 的每個位元組 XOR `mask[1 + i]`。

`HpKey` 攜帶 `AesEcb128([Byte; 16])`、`AesEcb256([Byte; 32])` 或 `ChaCha20Block([Byte; 32])`：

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

## Retry 完整性標籤（§5.8） {#retry-integrity-tag-5-8}

Retry 封包的尾端 16 位元組使用固定的 RFC 9001 §5.8 AES-128-GCM 常數來驗證原始 DCID 與 Retry 標頭：

```text
RETRY_INTEGRITY_KEY_V1   = 0xbe0c690b9f66575a1d766b54e368c84e
RETRY_INTEGRITY_NONCE_V1 = 0x461599d35d632bf2239825bb

pseudo_packet = len(odcid) || odcid || retry_packet_without_tag
integrity_tag = AEAD_AES_128_GCM_tag(key, nonce, aad = pseudo_packet, plain = [])
```

`compute_retry_integrity_tag(pseudo)` 回傳 `[Byte; 16]`，而 `verify_retry_integrity_tag(pseudo, &wire_tag)` 回傳 `Bool`。在連線層級，`core.net.quic.connection_sm.retry.accept_retry(wire, original_dcid, client_scid)` 驗證目的地 CID 與標籤並回傳 `Result<RetryAcceptOutcome, RetryError>`，其 `into_parts()` 產出 `(server_scid, retry_token, client_keys, server_keys)`。

## 金鑰更新（§6） {#key-update-6}

1-RTT 流量金鑰透過 TLS 1.3 應用程式密鑰鏈進行輪替：

```text
secret_{N+1} = HKDF-Expand-Label(secret_N, "quic ku", "", Hash.len)
key_{N+1}    = HKDF-Expand-Label(secret_{N+1}, "quic key", "", key_len)
iv_{N+1}     = HKDF-Expand-Label(secret_{N+1}, "quic iv",  "", 12)
```

`core.net.quic.connection_sm.keys.rotate_space_keys(&secret, &current_keys)` 借用 `&TrafficSecret` 與 `&QuicSpaceKeys`，回傳 `Result<(TrafficSecret, QuicSpaceKeys), QuicKeyError>` 並同時保留標頭保護金鑰。`core.net.quic.key_update.KeyUpdateSm` 依據 RFC 9001 §6.6 追蹤 `KeyPhaseUsage`、機密性限制與完整性限制。

## `CRYPTO` 串流重組 {#crypto-stream-reassembly}

每個加密層級在 `core.net.quic.connection_sm.handshake_driver` 中皆維護一個獨立的 `CryptoStream`。`insert(offset, bytes)` 會緩衝亂序區間、合併連續區段、容忍完全相同的重傳，並以 `TlsError.IllegalParameter` 拒絕衝突的已緩衝位元組或超過 62 位元上限的偏移量。`drain_readable()` 會產出連續位元組供 TLS 交握剖析使用，而 `reserve_outbound(n)` 則配置經過檢查的外送偏移量。

## 另請參閱 {#see-also}

- [`core.net.quic` 概覽](/zh-tw/docs/stdlib/net/quic/) — 模組對照表與狀態。
- [TLS 1.3 金鑰排程](/zh-tw/docs/stdlib/net/tls/keyschedule) — 作為 QUIC 金鑰衍生輸入的 `TrafficSecret`。
- [QUIC 封包](/zh-tw/docs/stdlib/net/quic/packets) — AEAD 與標頭保護如何包裝長標頭與短標頭。
