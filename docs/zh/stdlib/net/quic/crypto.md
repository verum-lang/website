---
sidebar_position: 4
title: QUIC 密码学 (RFC 9001)
description: 初始密钥派生、逐包 AEAD 封装/解封、标头保护、Retry 完整性标签与密钥更新。
locale: "zh"
canonicalId: "stdlib/net/quic/crypto"
canonicalSha256: "ad9376a46c3df12e"
slug: "/zh/docs/stdlib/net/quic/crypto"
---

# QUIC 密码学 — RFC 9001 {#quic-cryptography-rfc-9001}

QUIC v1 密钥调度为每个流量方向派生不同的密钥。数据包操作接受一个不透明的 `QuicSpaceKeys` 值。

## 初始密钥派生 (§5.2) {#initial-secret-derivation-5-2}

客户端的目标 CID 作为 Initial 密钥调度的种子：

```
initial_salt = 0x38762cf7f55934b34d179ae6a4c80cadccbb7f0a

initial_secret          = HKDF-Extract(initial_salt, client_dst_cid)
client_initial_secret   = HKDF-Expand-Label(initial_secret, "client in", "", 32)
server_initial_secret   = HKDF-Expand-Label(initial_secret, "server in", "", 32)

client_key / server_key = HKDF-Expand-Label(role_secret, "quic key", "", 16)
client_iv  / server_iv  = HKDF-Expand-Label(role_secret, "quic iv",  "", 12)
client_hp  / server_hp  = HKDF-Expand-Label(role_secret, "quic hp",  "", 16)
```

RFC 9001 §A.1 针对客户端 DCID `0x8394c8f03e515708` 的已知答案向量：

| 输出 | 预期值 |
|--------|----------|
| `client_initial_secret` | `c00cf151ca5be075ed0ebfb5c80323c4 2d6b7db67881289af4008f1f6c357aea` |
| `client_initial_key` | `1f369613dd76d5467730efcbe3b1a22d` |
| `client_initial_iv` | `fa044b2f42a3fd3b46fb255c` |
| `client_initial_hp` | `9f50449e04a0e810283a1e9933adedd2` |

`derive_initial_secrets(dcid)` 接受来自客户端 Initial 数据包的原始目标连接 ID。对其返回值调用 `client_packet_keys()` 可获取客户端发送数据包所需的密钥，调用 `server_packet_keys()` 则可获取服务器发送数据包所需的密钥。两个方法均返回 `Result<QuicSpaceKeys, QuicKeyError>`。

参见 [`rfc9001_initial_secret_kat`](#references) 与 [`initial_salt_label_kat`](#references)。

## 逐包 AEAD (§5.3) {#per-packet-aead-5-3}

连接对 Initial 数据包使用 AES-128-GCM。对于握手和应用流量，`derive_space_keys(secret, suite)` 接收一个 TLS `TrafficSecret` 及其协商得到的 `AeadKind`。它支持 AES-128-GCM、AES-256-GCM 和 ChaCha20-Poly1305。其他套件返回 `QuicKeyError.UnsupportedAlgorithm`。

每收到一个数据包后，连接泵都会在解封同一数据报中的下一个数据包之前，先安装由 TLS 提供的所有 Handshake 密钥。客户端使用客户端握手流量密钥发送，服务器使用服务器握手流量密钥发送。

```
nonce       = iv XOR pad_left_64(packet_number, 12 bytes)
aad         = plaintext header bytes (up through PN field)
ciphertext  = AEAD_seal(key, nonce, aad, payload)
tag         = last 16 bytes of ciphertext
```

序列计数器严格单调递增——每次成功的 `seal` / `open` 都会将该空间的下一个 PN 计数器精确加一（V8 定理，[`v8_aead_seq_theorem`](#references)）。跨包编号空间不会使各空间的 PN 边界相互耦合：Initial、Handshake 与 Application 彼此独立（V4 定理，[`v4_pn_monotonic_theorem`](#references)）。

## 标头保护 (§5.4) {#header-protection-5-4}

封装载荷之后，QUIC 使用由密文样本派生的掩码来保护首字节和包编号字节：

```
sample = ciphertext[offset_of_PN_start + 4 ..= offset_of_PN_start + 19]   (16 字节)
mask   = 以下结果的前 5 个字节：
           * AES-128-ECB / AES-256-ECB(hp_key, sample) — AES-128 / AES-256 套件
           * ChaCha20(hp_key, counter = u32_le(sample[0..4]),
                              nonce   = sample[4..16],
                              zeros)                  — ChaCha20 套件
```

应用的比特位：

- **首字节：** 低 4 位（长标头）或低 5 位（短标头）与 `mask[0]` 异或。
- **包编号字节：** PN 字段中的每个字节均与 `mask[1 + i]` 异或。

HP 密钥的变体类型编码为 `HpKey.AesEcb128([Byte;16])`、`HpKey.AesEcb256([Byte;32])` 或 `HpKey.ChaCha20Block([Byte;32])`——在密钥派生阶段根据 AEAD 家族构造。

API：

```verum
mount core.net.quic.crypto.header_protection.{
    HpKey, HpMask, compute_hp_mask, apply_hp_mask,
};

let mask: HpMask = compute_hp_mask(&hp_key, &sample);
apply_hp_mask(&mut wire, /* is_long */ true, pn_offset, pn_len, &mask);
```

KAT：

- [`hp_mask_aes_roundtrip`](#references) — AES-128 / AES-256 掩码确定性 + 应用即异或逆运算 + 首字节掩码钳位（长标头 0x0F，短标头 0x1F）。
- [`rfc9001_chacha20_hp_kat`](#references) — ChaCha20 HP 派生。

## Retry 完整性标签 (§5.8) {#retry-integrity-tag-5-8}

Retry 数据包不携带加密载荷；其末尾 16 字节对整个 Retry 标头以及原始 DCID 进行认证：

```
pseudo_packet  = len(odcid) || odcid || retry_packet_without_tag
integrity_tag  = AEAD_AES_128_GCM_tag(
                   key    = RETRY_INTEGRITY_KEY_V1,
                   nonce  = RETRY_INTEGRITY_NONCE_V1,
                   aad    = pseudo_packet,
                   plain  = [])
```

固定常量：

```
RETRY_INTEGRITY_KEY_V1   = 0xbe0c690b9f66575a1d766b54e368c84e
RETRY_INTEGRITY_NONCE_V1 = 0x461599d35d632bf2239825bb
```

将带长度前缀的原始目标 ID 与标签之前收到的 Retry 字节作为单个切片传给 `compute_retry_integrity_tag(pseudo)`，该函数直接返回 `[Byte; 16]` 标签。`verify_retry_integrity_tag(pseudo, &wire_tag)` 在校验这 16 字节标签后返回 `Bool`。

在连接层（`core.net.quic.connection_sm.retry`），使用收到的完整数据包调用 `accept_retry(wire, original_dcid, client_scid)`。它返回 `Result<RetryAcceptOutcome, RetryError>`，检查目标 ID 并认证原始标头字节，包括首字节的低四位。成功后，`into_parts()` 返回 `(ConnectionId, List<Byte>, QuicSpaceKeys, QuicSpaceKeys)`——服务器的源 ID、重试令牌、客户端写入密钥和服务器写入密钥。将该 ID 用作下一个 Initial 的目标 ID。不透明密钥句柄在其各自方向上支持 QUIC 数据包保护。[RFC 9001 附录 A.4](https://www.rfc-editor.org/rfc/rfc9001#appendix-A.4)

## 密钥更新 (§6) {#key-update-6}

RFC 9001 §6 通过 TLS 1.3 应用流量密钥链轮换 1-RTT 流量密钥：

```
current_secret_N+1 = HKDF-Expand-Label(current_secret_N, "quic ku", "", Hash.len)
key_N+1            = HKDF-Expand-Label(current_secret_N+1, "quic key", "", key_len)
iv_N+1             = HKDF-Expand-Label(current_secret_N+1, "quic iv",  "", 12)
```

`rotate_space_keys(secret, current_keys)`（`core.net.quic.connection_sm.keys`）返回 `Result<(TrafficSecret, QuicSpaceKeys), QuicKeyError>`，其中包含下一个方向的流量密钥、数据包密钥和 IV。返回的数据包密钥保留原有的标头保护密钥。短标头的 Key Phase 位用于区分连续的代次。当 ACK 确认了来自当前代次的数据包后，发送端即可发起另一次更新。[RFC 9001 §6](https://www.rfc-editor.org/rfc/rfc9001.html#section-6)

## CRYPTO 流重组 {#crypto-stream-reassembly}

每个加密级别在 `core.net.quic.connection_sm.handshake_driver` 中都拥有一个独立的 `CryptoStream`。其 `insert(offset, bytes)` 方法返回一个结果。它会缓冲乱序范围、合并相邻范围，并接受相匹配的重传。相互冲突的缓冲重叠以及超出 62 位流上限的偏移量会返回 `TlsError.IllegalParameter`。低于读取游标的字节已经完成交付。`drain_readable()` 返回连续前缀，`reserve_outbound(n)` 为出站字节预留经过检查的范围。

握手驱动会等待完整的 TLS 握手标头和主体就绪后再推进 TLS 状态。`completion()` 借用已完成的客户端或服务器握手结果。连接泵根据端点角色派生应用发送与接收密钥。

## 参考资料 {#references}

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
