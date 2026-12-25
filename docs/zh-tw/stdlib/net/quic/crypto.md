---
sidebar_position: 4
title: QUIC 密碼學 (RFC 9001)
description: 初始密鑰衍生、逐封包 AEAD 封裝／開啟、標頭保護、Retry 完整性標籤與金鑰更新。
locale: "zh-tw"
canonicalId: "stdlib/net/quic/crypto"
canonicalSha256: "ad9376a46c3df12e"
slug: "/zh-tw/docs/stdlib/net/quic/crypto"
---

# QUIC 密碼學 — RFC 9001 {#quic-cryptography-rfc-9001}

QUIC v1 金鑰排程會為每個流量方向衍生各自獨立的金鑰。封包操作接受一個不透明的 `QuicSpaceKeys` 值。

## 初始密鑰衍生（§5.2） {#initial-secret-derivation-5-2}

用戶端的目的地連線 ID（destination CID）作為 Initial 金鑰排程的種子：

```
initial_salt = 0x38762cf7f55934b34d179ae6a4c80cadccbb7f0a

initial_secret          = HKDF-Extract(initial_salt, client_dst_cid)
client_initial_secret   = HKDF-Expand-Label(initial_secret, "client in", "", 32)
server_initial_secret   = HKDF-Expand-Label(initial_secret, "server in", "", 32)

client_key / server_key = HKDF-Expand-Label(role_secret, "quic key", "", 16)
client_iv  / server_iv  = HKDF-Expand-Label(role_secret, "quic iv",  "", 12)
client_hp  / server_hp  = HKDF-Expand-Label(role_secret, "quic hp",  "", 16)
```

RFC 9001 §A.1 針對用戶端 DCID `0x8394c8f03e515708` 的已知答案：

| 輸出 | 預期值 |
|--------|----------|
| `client_initial_secret` | `c00cf151ca5be075ed0ebfb5c80323c4 2d6b7db67881289af4008f1f6c357aea` |
| `client_initial_key` | `1f369613dd76d5467730efcbe3b1a22d` |
| `client_initial_iv` | `fa044b2f42a3fd3b46fb255c` |
| `client_initial_hp` | `9f50449e04a0e810283a1e9933adedd2` |

`derive_initial_secrets(dcid)` 接受來自用戶端 Initial 封包的原始目的地連線 ID。在其結果上呼叫 `client_packet_keys()` 可取得由用戶端傳送之封包的金鑰，呼叫 `server_packet_keys()` 則可取得由伺服器傳送之封包的金鑰。這兩個方法皆傳回 `Result<QuicSpaceKeys, QuicKeyError>`。

請參閱 [`rfc9001_initial_secret_kat`](#references) 與 [`initial_salt_label_kat`](#references)。

## 逐封包 AEAD（§5.3） {#per-packet-aead-5-3}

連線在 Initial 封包中使用 AES-128-GCM。對於交握與應用程式流量，`derive_space_keys(secret, suite)` 接受 TLS `TrafficSecret` 及其協商後的 `AeadKind`。它支援 AES-128-GCM、AES-256-GCM 與 ChaCha20-Poly1305。其他套件將傳回 `QuicKeyError.UnsupportedAlgorithm`。

在收到每個封包之後，連線幫浦會先安裝 TLS 所提供的任何 Handshake 金鑰，再開啟同一資料報中的下一個封包。用戶端使用用戶端交握流量密鑰進行傳送，而伺服器使用伺服器交握流量密鑰進行傳送。

```
nonce       = iv XOR pad_left_64(packet_number, 12 bytes)
aad         = plaintext header bytes (up through PN field)
ciphertext  = AEAD_seal(key, nonce, aad, payload)
tag         = last 16 bytes of ciphertext
```

序號計數器是嚴格單調遞增的——每次成功的 `seal` / `open` 都會將該空間的 next-PN 計數器恰好遞增 1（V8 定理，[`v8_aead_seq_theorem`](#references)）。跨 PN 空間的 PN 邊界不會互相綁定：Initial、Handshake 與 Application 彼此獨立（V4 定理，[`v4_pn_monotonic_theorem`](#references)）。

## 標頭保護（§5.4） {#header-protection-5-4}

在封裝酬載之後，QUIC 會使用從密文樣本衍生出的遮罩來保護第一個位元組與封包編號位元組：

```
sample = ciphertext[offset_of_PN_start + 4 ..= offset_of_PN_start + 19]   (16 bytes)
mask   = first 5 bytes of:
           * AES-128-ECB / AES-256-ECB(hp_key, sample) — AES-128 / AES-256 套件
           * ChaCha20(hp_key, counter = u32_le(sample[0..4]),
                              nonce   = sample[4..16],
                              zeros)                  — ChaCha20 套件
```

套用位元：

- **第一個位元組：** 低 4 位元（長標頭）或低 5 位元（短標頭）與 `mask[0]` 進行 XOR。
- **封包編號位元組：** PN 欄位中的每個位元組與 `mask[1 + i]` 進行 XOR。

HP 金鑰種類以 `HpKey.AesEcb128([Byte;16])`、`HpKey.AesEcb256([Byte;32])` 或 `HpKey.ChaCha20Block([Byte;32])` 表示——於金鑰衍生階段依據 AEAD 家族建構。

API：

```verum
mount core.net.quic.crypto.header_protection.{
    HpKey, HpMask, compute_hp_mask, apply_hp_mask,
};

let mask: HpMask = compute_hp_mask(&hp_key, &sample);
apply_hp_mask(&mut wire, /* is_long */ true, pn_offset, pn_len, &mask);
```

KAT 測試：

- [`hp_mask_aes_roundtrip`](#references) — AES-128 / AES-256 遮罩具決定性、套用操作為 XOR 反運算，以及第一位元組位元遮罩限制（長標頭 0x0F，短標頭 0x1F）。
- [`rfc9001_chacha20_hp_kat`](#references) — ChaCha20 HP 衍生。

## Retry 完整性標籤（§5.8） {#retry-integrity-tag-5-8}

Retry 封包不承載加密酬載；其尾端 16 個位元組用於驗證整個 Retry 標頭加上原始 DCID：

```
pseudo_packet  = len(odcid) || odcid || retry_packet_without_tag
integrity_tag  = AEAD_AES_128_GCM_tag(
                   key    = RETRY_INTEGRITY_KEY_V1,
                   nonce  = RETRY_INTEGRITY_NONCE_V1,
                   aad    = pseudo_packet,
                   plain  = [])
```

固定常數：

```
RETRY_INTEGRITY_KEY_V1   = 0xbe0c690b9f66575a1d766b54e368c84e
RETRY_INTEGRITY_NONCE_V1 = 0x461599d35d632bf2239825bb
```

將附帶長度前綴的原始目的地 ID 與標籤之前收到的 Retry 位元組作為單一切片傳入 `compute_retry_integrity_tag(pseudo)`，即可直接傳回 `[Byte; 16]` 標籤。`verify_retry_integrity_tag(pseudo, &wire_tag)` 則在檢查 16 位元組標籤後傳回 `Bool`。

在連線層（`core.net.quic.connection_sm.retry`）中，以整個收到的封包呼叫 `accept_retry(wire, original_dcid, client_scid)`。它會傳回 `Result<RetryAcceptOutcome, RetryError>`，檢查目的地 ID 並驗證原始標頭位元組（包含第一個位元組的低四個位元）。成功時，`into_parts()` 傳回 `(ConnectionId, List<Byte>, QuicSpaceKeys, QuicSpaceKeys)`——分別為伺服器的來源 ID、retry 權杖（token）、用戶端寫入金鑰與伺服器寫入金鑰。請將該 ID 作為下一個 Initial 封包的目的地。這些不透明的金鑰控制代碼在各自方向上支援 QUIC 封包保護。[RFC 9001 附錄 A.4](https://www.rfc-editor.org/rfc/rfc9001#appendix-A.4)

## 金鑰更新（§6） {#key-update-6}

RFC 9001 §6 透過 TLS 1.3 應用程式流量密鑰鏈輪替 1-RTT 流量金鑰：

```
current_secret_N+1 = HKDF-Expand-Label(current_secret_N, "quic ku", "", Hash.len)
key_N+1            = HKDF-Expand-Label(current_secret_N+1, "quic key", "", key_len)
iv_N+1             = HKDF-Expand-Label(current_secret_N+1, "quic iv",  "", 12)
```

`rotate_space_keys(secret, current_keys)`（`core.net.quic.connection_sm.keys`）傳回 `Result<(TrafficSecret, QuicSpaceKeys), QuicKeyError>`，內含下一個方向性流量密鑰、封包金鑰與 IV。傳回的封包金鑰會保留標頭保護金鑰。短標頭中的 Key Phase 位元用於區分連續的世代。當 ACK 確認了當前世代的封包後，傳送端即可發起另一次更新。[RFC 9001 §6](https://www.rfc-editor.org/rfc/rfc9001.html#section-6)

## CRYPTO 串流重組 {#crypto-stream-reassembly}

在 `core.net.quic.connection_sm.handshake_driver` 中，每個加密層級都有各自的 `CryptoStream`。其 `insert(offset, bytes)` 方法會傳回一個結果；它能緩衝亂序的區段、接合相鄰區段並接受內容相符的重傳。緩衝區重疊衝突以及超出 62 位元串流上限的位移會傳回 `TlsError.IllegalParameter`。低於讀取游標的位元組代表已經交付完畢。`drain_readable()` 會傳回連續的前綴，而 `reserve_outbound(n)` 則為傳出位元組保留經檢查的範圍。

交握驅動程式會等待完整的 TLS 交握標頭與主體到齊後才推進 TLS 狀態。`completion()` 借用已完成的用戶端或伺服器交握結果。連線幫浦會根據端點角色衍生應用程式的傳送與接收金鑰。

## 參考資料 {#references}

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
