---
sidebar_position: 4
title: "QUIC 密码学（RFC 9001）"
description: "初始密钥派生、逐包 AEAD 封装与解封、标头保护、Retry 完整性标签、密钥更新与 CRYPTO 重组。"
status: partial
status_detail: "QUIC 密码标签、Initial 密钥派生、标头保护、Retry 完整性标签、密钥更新与 CRYPTO 流重组在 core-tests/net/quic/{crypto/{labels, initial, header_protection, retry}, key_update, connection_sm/{keys, handshake_driver}} 中具备部分解释器一致性覆盖；core-tests/net/quic/connection_sm/aead 仍未验证。"
locale: "zh"
canonicalId: "stdlib/net/quic/crypto"
canonicalSha256: "4bb4c98c5f3b6c2e"
slug: "/zh/docs/stdlib/net/quic/crypto"
---

# QUIC 密码学 —— RFC 9001 {#quic-cryptography-rfc-9001}

`core.net.quic.crypto` 与 `core.net.quic.connection_sm.keys` 为每个加密级别和流量方向派生独立的包保护密钥与标头保护密钥，并通过不透明的 `QuicSpaceKeys` 句柄暴露。

## 快速开始 {#quick-start}

```verum
mount core.net.quic.crypto.initial.{derive_initial_secrets};
mount core.net.quic.crypto.retry.{
    compute_retry_integrity_tag, verify_retry_integrity_tag,
};

fn main() {
    // 1. 从 RFC 9001 §A.1 DCID 派生 QUIC v1 Initial 客户端与服务端密钥。
    let dcid: [Byte; 8] = [
        0x83_u8, 0x94_u8, 0xc8_u8, 0xf0_u8,
        0x3e_u8, 0x51_u8, 0x57_u8, 0x08_u8,
    ];
    let secrets = derive_initial_secrets(&dcid[..]).unwrap();
    assert(secrets.client_packet_keys().is_ok());
    assert(secrets.server_packet_keys().is_ok());

    // 2. 计算并校验 Retry 完整性标签，随后拒绝 1 比特篡改。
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

## 初始密钥派生 (§5.2) {#initial-secret-derivation-5-2}

客户端的原始目标连接 ID（DCID）作为 QUIC v1 Initial 密钥调度的种子：

```text
initial_salt = 0x38762cf7f55934b34d179ae6a4c80cadccbb7f0a

initial_secret          = HKDF-Extract(initial_salt, client_dst_cid)
client_initial_secret   = HKDF-Expand-Label(initial_secret, "client in", "", 32)
server_initial_secret   = HKDF-Expand-Label(initial_secret, "server in", "", 32)

client_key / server_key = HKDF-Expand-Label(role_secret, "quic key", "", 16)
client_iv  / server_iv  = HKDF-Expand-Label(role_secret, "quic iv",  "", 12)
client_hp  / server_hp  = HKDF-Expand-Label(role_secret, "quic hp",  "", 16)
```

客户端 DCID `0x8394c8f03e515708` 对应的 RFC 9001 §A.1 测试向量：

| 输出 | 预期十六进制值 |
| --- | --- |
| `client_initial_secret` | `c00cf151ca5be075ed0ebfb5c80323c42d6b7db67881289af4008f1f6c357aea` |
| `client_initial_key` | `1f369613dd76d5467730efcbe3b1a22d` |
| `client_initial_iv` | `fa044b2f42a3fd3b46fb255c` |
| `client_initial_hp` | `9f50449e04a0e810283a1e9933adedd2` |

`derive_initial_secrets(dcid)` 接收原始 DCID 并返回 `Result<InitialSecrets, HkdfError>`；在解包后的 `InitialSecrets` 上调用 `client_packet_keys()` 或 `server_packet_keys()`，即可获得定向的 `Result<QuicSpaceKeys, QuicKeyError>`。

## 逐包 AEAD (§5.3) {#per-packet-aead-5-3}

Initial 数据包始终使用 `AES-128-GCM`。对于 Handshake 和 1-RTT 流量，`derive_space_keys(&secret, &suite)` 借用 TLS 1.3 `&TrafficSecret` 与协商的 `&AeadKind`，支持 `Aes128Gcm`、`Aes256Gcm` 和 `ChaCha20Poly1305`（其他算法返回 `QuicKeyError.UnsupportedAlgorithm`）。

```text
nonce      = iv XOR pad_left_64(packet_number, 12 bytes)
aad        = plaintext header bytes (up through the packet number field)
ciphertext = AEAD_seal(key, nonce, aad, payload)
tag        = trailing 16 bytes of ciphertext
```

处理每个入站数据包后，连接泵会先安装新近就绪的 Handshake 密钥，再继续处理同一数据报中合并（coalesced）的后续数据包。包编号空间（`Initial`、`Handshake`、`Application`）维持严格独立且单调递增的序列号。

## 标头保护 (§5.4) {#header-protection-5-4}

在 AEAD 封装之后，QUIC 使用由 16 字节密文样本派生出的 5 字节掩码对首字节和包编号字节进行掩码处理：

```text
sample = wire[pn_offset + 4 .. pn_offset + 20]         // 16 字节
mask   = 以下结果的前 5 字节：
           AES-128-ECB / AES-256-ECB(hp_key, sample)   // AES 套件
           ChaCha20(hp_key, counter = u32_le(sample[0..4]),
                    nonce = sample[4..16], zeros)       // ChaCha20 套件
```

- **首字节**：低 4 位（`0x0F`，长标头）或低 5 位（`0x1F`，短标头）与 `mask[0]` 异或。
- **包编号字节**：位于 `pn_offset + i` 的每个字节与 `mask[1 + i]` 异或。

`HpKey` 携带 `AesEcb128([Byte; 16])`、`AesEcb256([Byte; 32])` 或 `ChaCha20Block([Byte; 32])`：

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

## Retry 完整性标签 (§5.8) {#retry-integrity-tag-5-8}

Retry 数据包末尾的 16 字节使用 RFC 9001 §5.8 固定的 AES-128-GCM 常量对原始 DCID 与 Retry 标头进行认证：

```text
RETRY_INTEGRITY_KEY_V1   = 0xbe0c690b9f66575a1d766b54e368c84e
RETRY_INTEGRITY_NONCE_V1 = 0x461599d35d632bf2239825bb

pseudo_packet = len(odcid) || odcid || retry_packet_without_tag
integrity_tag = AEAD_AES_128_GCM_tag(key, nonce, aad = pseudo_packet, plain = [])
```

`compute_retry_integrity_tag(pseudo)` 返回 `[Byte; 16]`，`verify_retry_integrity_tag(pseudo, &wire_tag)` 返回 `Bool`。在连接层，`core.net.quic.connection_sm.retry.accept_retry(wire, original_dcid, client_scid)` 校验目标 CID 与完整性标签并返回 `Result<RetryAcceptOutcome, RetryError>`，其 `into_parts()` 产出 `(server_scid, retry_token, client_keys, server_keys)`。

## 密钥更新 (§6) {#key-update-6}

1-RTT 流量密钥通过 TLS 1.3 应用密钥链进行轮换：

```text
secret_{N+1} = HKDF-Expand-Label(secret_N, "quic ku", "", Hash.len)
key_{N+1}    = HKDF-Expand-Label(secret_{N+1}, "quic key", "", key_len)
iv_{N+1}     = HKDF-Expand-Label(secret_{N+1}, "quic iv",  "", 12)
```

`core.net.quic.connection_sm.keys.rotate_space_keys(&secret, &current_keys)` 借用 `&TrafficSecret` 与 `&QuicSpaceKeys`，返回 `Result<(TrafficSecret, QuicSpaceKeys), QuicKeyError>`，同时保留标头保护密钥。`core.net.quic.key_update.KeyUpdateSm` 根据 RFC 9001 §6.6 追踪 `KeyPhaseUsage`、机密性上限与完整性上限。

## `CRYPTO` 流重组 {#crypto-stream-reassembly}

每个加密级别都在 `core.net.quic.connection_sm.handshake_driver` 中维护一个独立的 `CryptoStream`。`insert(offset, bytes)` 缓冲乱序区间、合并相邻片段、容忍相同的重传数据，并在缓冲字节发生冲突或偏移量超出 62 位限制时以 `TlsError.IllegalParameter` 拒绝。`drain_readable()` 为 TLS 握手解析器产出连续字节，`reserve_outbound(n)` 分配经检查的出站偏移量。

## 另请参阅 {#see-also}

- [`core.net.quic` 概览](/zh/docs/stdlib/net/quic/) — 模块总览与状态。
- [TLS 1.3 密钥调度](/zh/docs/stdlib/net/tls/keyschedule) — 作为 QUIC 密钥派生输入的 `TrafficSecret`。
- [QUIC 数据包](/zh/docs/stdlib/net/quic/packets) — AEAD 与标头保护如何封装长标头与短标头。
