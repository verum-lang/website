---
sidebar_position: 4
title: "TLS 1.3 密钥调度（RFC 8446 §7）"
description: "HKDF-Expand-Label、Derive-Secret 以及 early → handshake → master → 流量密钥链。"
locale: "zh"
canonicalId: "stdlib/net/tls/keyschedule"
canonicalSha256: "987d812ed35cfcee"
slug: "/zh/docs/stdlib/net/tls/keyschedule"
---

# TLS 1.3 密钥调度 — RFC 8446 §7 {#tls-1-3-key-schedule-rfc-8446-7}

`core.net.tls13.keyschedule` 以类型化阶段实现了完整的 early → handshake → application 密钥链。调度过程依次经过四种密钥类型（`EarlySecret`、`HandshakeSecret`、`MasterSecret`、`TrafficSecret`），并将原始字节保存在 `SecretBytes` 中：

```
PSK?                           DHE?
  │                             │
  ▼                             ▼
EarlySecret ──────► HandshakeSecret ──────► MasterSecret
  │                             │                │
  │ binder_key                  │ c_hs_traffic   │ c_ap_traffic
  │ res/ext binder              │ s_hs_traffic   │ s_ap_traffic
  │ c_e_traffic                 │                │ exporter_master
  │ e_exp_master                │                │ resumption_master
```

每一次阶段转换都是当前阶段类型上的方法：通过 `EarlySecret.to_handshake_input()` 派生传给 `HandshakeSecret.derive(...)` 的盐值，通过 `HandshakeSecret.to_master_input()` 派生传给 `MasterSecret.derive(...)` 的盐值。`SecretBytes` 将 `List<Byte>` 封装为类型化的密钥载体；释放时的自动清零目前尚未生成，因此在需要时调用方应显式丢弃或覆写敏感缓冲区。

## HKDF-Expand-Label (§7.1) {#hkdf-expand-label-7-1}

```
HkdfLabel {
    uint16 length = Length;
    opaque label<7..255> = "tls13 " ++ Label;
    opaque context<0..255> = Context;
}
HKDF-Expand-Label(Secret, Label, Context, Length) =
    HKDF-Expand(Secret, HkdfLabel, Length)
```

API：

```verum
mount core.net.tls13.cipher_suite.{HashKind};
mount core.net.tls13.keyschedule.derive_secret.{LABEL_CLIENT_HS_TRAFFIC};
mount core.net.tls13.keyschedule.hkdf_label.{hkdf_expand_label};

let derived = hkdf_expand_label(
    HashKind.Sha256,
    secret_bytes,
    &LABEL_CLIENT_HS_TRAFFIC,      // "c hs traffic"
    transcript_hash.as_slice(),
    32,
)?;
```

`"c hs traffic"` 对应的 RFC 8446 §7.1 逐字节精确 `HkdfLabel` 线缆编码：

```
[0x00 0x20]                                    ← length = 32
[0x12]                                         ← "tls13 " ++ label 长度（0x12 = 18）
["tls13 c hs traffic"]                         ← 18 字节
[0x20]                                         ← 上下文长度 = 32
[Hash(ClientHello || ServerHello)]             ← 上下文字节
```

参见 [`hkdf_expand_label_kat`](#references) 与 [`derive_secret_label_bytes`](#references)。

## Derive-Secret (§7.1) {#derive-secret-7-1}

```
Derive-Secret(Secret, Label, Messages) =
    HKDF-Expand-Label(Secret, Label, Transcript-Hash(Messages), Hash.length)
```

标签目录（`core.net.tls13.keyschedule.derive_secret`）：

| 标签 | 用途 |
|------|------|
| `"ext binder"` | 外部 PSK 绑定器密钥 |
| `"res binder"` | 恢复 PSK 绑定器密钥 |
| `"c e traffic"` | 客户端早期流量（0-RTT） |
| `"e exp master"` | 早期导出主密钥 |
| `"c hs traffic"` | 客户端握手流量 |
| `"s hs traffic"` | 服务器握手流量 |
| `"c ap traffic"` | 客户端应用流量 |
| `"s ap traffic"` | 服务器应用流量 |
| `"exp master"` | 导出主密钥 |
| `"res master"` | 恢复主密钥 |
| `"derived"` | 阶段间推进标签 |
| `"finished"` | Finished-MAC 密钥派生 |
| `"key"` / `"iv"` | 每条记录的 AEAD 密钥 / IV |
| `"traffic upd"` | KeyUpdate 轮换 |
| `"resumption"` | NST → PSK 派生 |

参见 [`derive_secret_label_distinct`](#references)（V1 支撑）。

## 早期密钥 (§7.1) {#early-secret-7-1}

```
EarlySecret = HKDF-Extract(0x00.., PSK?)         (无 PSK 时为 32/48 个零字节)
binder_key    = Derive-Secret(EarlySecret, "{res|ext} binder", "")
c_e_traffic   = Derive-Secret(EarlySecret, "c e traffic", ClientHello)
e_exp_master  = Derive-Secret(EarlySecret, "e exp master", ClientHello)
derived_es    = Derive-Secret(EarlySecret, "derived", "")
```

`early.early_exporter_master(&client_hello_hash)` 接受覆盖完整 `ClientHello`（含 PSK 绑定器）的握手抄本摘要，并返回 `Result<SecretBytes, HkdfError>`。其输出对 SHA-256 为 32 字节，对 SHA-384 为 48 字节。早期数据辅助函数（`core.net.tls13.handshake.early_data.derive`）会调用该方法，并同时派生 `client_early_traffic`。

使用 `core.net.tls13.handshake.psk` 中的 `derive_binder_key(&early, flavor)` 选择 PSK 绑定器密钥。会话票据使用 `BinderFlavor.ResumptionBinder`，外部配置的 PSK 使用 `BinderFlavor.ExternalBinder`。该选择决定密钥调度所用的 HKDF 标签，从而为同一 PSK 和抄本区分两种绑定器 MAC。

`EarlySecret.derive_no_psk(hash)` 生成以全零向量为 PSK 输入的无 PSK 版本；`EarlySecret.derive_with_psk(hash, psk)` 从给定的 PSK 中提取。参见 [`early_secret_paths`](#references) 与 [`early_data_budget`](#references)。

## 握手密钥 (§7.1) {#handshake-secret-7-1}

```
HandshakeSecret = HKDF-Extract(derived_es, (EC)DHE shared)
c_hs_traffic    = Derive-Secret(HandshakeSecret, "c hs traffic", CH..SH)
s_hs_traffic    = Derive-Secret(HandshakeSecret, "s hs traffic", CH..SH)
derived_hs      = Derive-Secret(HandshakeSecret, "derived", "")
```

## 主密钥 (§7.1) {#master-secret-7-1}

```
MasterSecret       = HKDF-Extract(derived_hs, 0x00..)        (32/48 个零字节)
c_ap_traffic       = Derive-Secret(MasterSecret, "c ap traffic", CH..SF)
s_ap_traffic       = Derive-Secret(MasterSecret, "s ap traffic", CH..SF)
exporter_master    = Derive-Secret(MasterSecret, "exp master", CH..SF)
resumption_master  = Derive-Secret(MasterSecret, "res master", CH..CF)
```

## 流量密钥 → AEAD 密钥 {#traffic-secret-aead-keys}

每条记录的密钥和 IV 由 `TrafficSecret.derive_keys(key_len, 12)` 通过 `HKDF-Expand-Label` 派生：

```
key = HKDF-Expand-Label(traffic_secret, "key", "", key_len)
iv  = HKDF-Expand-Label(traffic_secret, "iv",  "", 12)
```

`AeadKind.key_len()` 对 AES-128-GCM / AES-128-CCM 返回 16 字节，对 AES-256-GCM / ChaCha20-Poly1305 返回 32 字节。`CipherSuite.is_supported()` 实际参与协商的密码套件为 `TlsAes128GcmSha256`、`TlsAes256GcmSha384` 和 `TlsChaCha20Poly1305Sha256`。

## KeyUpdate 轮换 (§4.6.3 + §7.1) {#keyupdate-rotation-4-6-3-7-1}

`TrafficSecret.next_generation()` 推进应用流量密钥至下一代：

```
next_traffic_secret = HKDF-Expand-Label(current_traffic_secret,
                                        "traffic upd", "", Hash.len)
```

V2 定理（[`v2_key_update_theorem`](#references)）验证以下性质：

- 计数器单调性：每个方向满足 `generation_{N+1} = generation_N + 1`。
- 对等方代差上限：任意时刻满足 `|generation_tx - generation_rx| ≤ 1`。
- 记录序号重置：每次进入新一代时 `record_seq = 0`。

## Finished MAC 密钥 {#finished-mac-key}

`TrafficSecret.finished_key()` 派生用于 `Finished` 消息的 MAC 密钥：

```
finished_key = HKDF-Expand-Label(handshake_traffic_secret,
                                 "finished", "", Hash.len)
verify_data  = HMAC-Hash(finished_key, Transcript-Hash(everything))
```

## 导出器 (RFC 5705 + §7.5) {#exporter-rfc-5705-7-5}

```
exporter(label, context, length) =
    HKDF-Expand-Label(
        Derive-Secret(exporter_master, label, ""),
        "exporter", Hash(context), length
    )
```

`MasterSecret.exporter_master(&transcript_after_server_fin)` 与 `EarlySecret.early_exporter_master(&transcript_after_ch)` 公开了 RFC 8446 §7.5 的导出主密钥。实现自定义 RFC 5705 导出器的调用方可将它们与 `derive_secret_with_empty_transcript` 和 `hkdf_expand_label` 组合使用。

QUIC **不**使用 RFC 5705 导出器进行数据包保护：按照 RFC 9001 §5.1，`core.net.quic.connection_sm.keys.derive_space_keys` 直接通过 `HKDF-Expand-Label` 并使用标签 `"quic key"`、`"quic iv"`、`"quic hp"` 和 `"quic ku"`（用于密钥更新）扩展 TLS 1.3 的 `TrafficSecret`。

## V1 定理 {#v1-theorem}

`derive_secret` 在标签上是单射的：在标准 HMAC 假设下，不同标签产生不同输出字节。V1（[`v1_derive_secret_theorem`](#references)）通过 `verum verify` 静态验证标签目录的互异性与输出长度契约。

## 参考 {#references}

- `vcs/specs/L2-standard/net/tls13/hkdf_expand_label_kat.vr`
- `vcs/specs/L2-standard/net/tls13/derive_secret_label_bytes.vr`
- `vcs/specs/L2-standard/net/tls13/derive_secret_label_distinct.vr`
- `vcs/specs/L2-standard/net/tls13/early_secret_paths.vr`
- `vcs/specs/L2-standard/net/tls13/early_exporter_master_kat.vr`
- `vcs/specs/L2-standard/net/tls13/keyschedule_typecheck.vr`
- `vcs/specs/L2-standard/net/tls13/early_data_budget.vr`
- `vcs/specs/L2-standard/net/tls13/traffic_directional_separation.vr`
- `vcs/specs/L2-standard/net/tls13/traffic_phase_direction.vr`
- `vcs/specs/L2-standard/net/tls13/key_update_rotation_distinct.vr`
- `vcs/specs/L2-standard/net/tls13/v1_derive_secret_theorem.vr`
- `vcs/specs/L2-standard/net/tls13/v2_key_update_theorem.vr`
- `vcs/specs/L2-standard/net/tls13/v8_aead_seq_theorem.vr`
- `vcs/specs/L2-standard/net/tls13/hash_kind_output_len.vr`
- `vcs/specs/L2-standard/net/tls13/binder_flavor_label.vr`
- `vcs/specs/L2-standard/net/kat/rfc8448_simple_1rtt.vr`
