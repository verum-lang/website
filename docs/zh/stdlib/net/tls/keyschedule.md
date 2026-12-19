---
sidebar_position: 4
title: "TLS 1.3 密钥调度（RFC 8446 §7）"
description: "HKDF-Expand-Label、Derive-Secret 以及 early → handshake → master → 流量密钥链。"
locale: "zh"
canonicalId: "stdlib/net/tls/keyschedule"
canonicalSha256: "61f112ef4db2be3b"
slug: "/zh/docs/stdlib/net/tls/keyschedule"
---

# TLS 1.3 密钥调度 —— RFC 8446 §7 {#tls-1-3-key-schedule-rfc-8446-7}

`core.net.tls13.keyschedule` 以类型化阶段实现了完整的 early → handshake → application 密钥链。该调度流经四种密钥类型：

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

每一次迁移都是当前阶段类型上的一个方法；你无法在未先经过 `EarlySecret.to_handshake_input()` 的情况下直接调用 `HandshakeSecret.client_traffic()`。

## HKDF-Expand-Label（§7.1） {#hkdf-expand-label-7-1}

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
mount core.net.tls13.keyschedule.hkdf_label.{hkdf_expand_label};

let derived = hkdf_expand_label(
    HashKind.Sha256,
    secret_bytes,
    &LABEL_CLIENT_HS_TRAFFIC,      // "c hs traffic"
    transcript_hash.as_slice(),
    32,
)?;
```

`"c hs traffic"` 的精确到字节的 RFC 8446 §7.1 `HkdfLabel` 线缆格式：

```
[0x00 0x20]                                    ← 长度 = 32
[0x12]                                         ← "tls13 " ++ 标签长度 (0x12 = 18)
["tls13 c hs traffic"]                         ← 18 字节
[0x20]                                         ← 上下文长度 = 32
[Hash(ClientHello || ServerHello)]             ← 上下文字节
```

参见 [`hkdf_expand_label_kat`](#references) 和 [`derive_secret_label_bytes`](#references)。

## Derive-Secret（§7.1） {#derive-secret-7-1}

```
Derive-Secret(Secret, Label, Messages) =
    HKDF-Expand-Label(Secret, Label, Transcript-Hash(Messages), Hash.length)
```

标签目录（`core.net.tls13.keyschedule.derive_secret`）：

| 标签 | 用途 |
|-------|---------|
| `"ext binder"` | 外部 PSK 绑定器密钥 |
| `"res binder"` | 会话恢复 PSK 绑定器密钥 |
| `"c e traffic"` | 客户端早期流量（0-RTT） |
| `"e exp master"` | 早期导出器主密钥 |
| `"c hs traffic"` | 客户端握手流量 |
| `"s hs traffic"` | 服务端握手流量 |
| `"c ap traffic"` | 客户端应用流量 |
| `"s ap traffic"` | 服务端应用流量 |
| `"exp master"` | 导出器主密钥 |
| `"res master"` | 会话恢复主密钥 |
| `"derived"` | 各阶段之间的转发标签 |
| `"finished"` | Finished-MAC 密钥派生 |
| `"key"` / `"iv"` | 每条记录的 AEAD 密钥 / IV |
| `"traffic upd"` | KeyUpdate 轮换 |
| `"resumption"` | NST → PSK 派生 |

参见 [`derive_secret_label_distinct`](#references)（V1 支持）。

## 早期密钥（§7.1） {#early-secret-7-1}

```
EarlySecret = HKDF-Extract(0x00.., PSK?)         (若无 PSK，则为 32/48 字节全零)
binder_key    = Derive-Secret(EarlySecret, "{res|ext} binder", "")
c_e_traffic   = Derive-Secret(EarlySecret, "c e traffic", ClientHello)
e_exp_master  = Derive-Secret(EarlySecret, "e exp master", ClientHello)
derived_es    = Derive-Secret(EarlySecret, "derived", "")
```

`early.early_exporter_master(&client_hello_hash)` 接收截至完整 ClientHello（含 PSK 绑定器）的交互记录摘要，并返回 `Result<SecretBytes, HkdfError>`。其输出对于 SHA-256 为 32 字节，对于 SHA-384 为 48 字节。早期数据握手调用该方法，并单独派生客户端流量密钥。

使用来自 `core.net.tls13.handshake.psk` 的 `derive_binder_key(&early, flavor)` 选择 PSK 绑定器密钥。对于会话票据使用 `BinderFlavor.ResumptionBinder`，对于外部配置的 PSK 使用 `BinderFlavor.ExternalBinder`。该选择决定了密钥调度所使用的 HKDF 标签，从而将同一 PSK 和交互记录下的两种绑定器 MAC 隔离开来。

`EarlySecret.derive_no_psk(hash)` 生成无 PSK 变体，其中 PSK 输入为全零向量。参见 [`early_secret_paths`](#references) 和 [`early_data_budget`](#references)。

## 握手密钥（§7.1） {#handshake-secret-7-1}

```
HandshakeSecret = HKDF-Extract(derived_es, (EC)DHE shared)
c_hs_traffic    = Derive-Secret(HandshakeSecret, "c hs traffic", CH..SH)
s_hs_traffic    = Derive-Secret(HandshakeSecret, "s hs traffic", CH..SH)
derived_hs      = Derive-Secret(HandshakeSecret, "derived", "")
```

## 主密钥（§7.1） {#master-secret-7-1}

```
MasterSecret       = HKDF-Extract(derived_hs, 0x00..)        (32/48 字节全零)
c_ap_traffic       = Derive-Secret(MasterSecret, "c ap traffic", CH..SF)
s_ap_traffic       = Derive-Secret(MasterSecret, "s ap traffic", CH..SF)
exporter_master    = Derive-Secret(MasterSecret, "exp master", CH..SF)
resumption_master  = Derive-Secret(MasterSecret, "res master", CH..CF)
```

## 流量密钥 → AEAD 密钥 {#traffic-secret-aead-keys}

通过对当前阶段的流量密钥执行 HKDF-Expand-Label 来派生每条记录的密钥 / IV：

```
key = HKDF-Expand-Label(traffic_secret, "key", "", key_len)
iv  = HKDF-Expand-Label(traffic_secret, "iv",  "", 12)
```

`key_len` 对于 AES-128-GCM / AES-128-CCM 为 16，对于 AES-256-GCM / ChaCha20-Poly1305 为 32。

## KeyUpdate 轮换（§4.6.3 + §7.1） {#keyupdate-rotation-4-6-3-7-1}

```
next_traffic_secret = HKDF-Expand-Label(current_traffic_secret,
                                        "traffic upd", "", Hash.len)
```

V2 定理（[`v2_key_update_theorem`](#references)）证明了：

- 计数器单调性：每个方向上 `generation_{N+1} = generation_N + 1`。
- 对端代差上限：任意时刻 `|generation_tx - generation_rx| ≤ 1`。
- 每代记录序列号重置：每次进入新代时 `record_seq = 0`。

## Finished MAC 密钥 {#finished-mac-key}

```
finished_key = HKDF-Expand-Label(handshake_traffic_secret,
                                 "finished", "", Hash.len)
verify_data  = HMAC-Hash(finished_key, Transcript-Hash(everything))
```

## 导出器（RFC 5705 + §7.5） {#exporter-rfc-5705-7-5}

```
exporter(label, context, length) =
    HKDF-Expand-Label(
        Derive-Secret(exporter_master, label, ""),
        "exporter", Hash(context), length
    )
```

供 QUIC 在握手后派生 QUIC 流量密钥（标签为 `"quic key"`、`"quic iv"`、`"quic hp"`）。

## V1 定理 {#v1-theorem}

`derive_secret` 具有标签单射性：在标准 HMAC 假设下，不同的标签以压倒性概率产生不同的输出字节。V1（[`v1_derive_secret_theorem`](#references)）通过 SMT 层解除标签目录互异性与输出长度契约的证明义务。

## 参考 {#references}

- `vcs/specs/L2-standard/net/tls13/hkdf_expand_label_kat.vr`
- `vcs/specs/L2-standard/net/tls13/derive_secret_label_bytes.vr`
- `vcs/specs/L2-standard/net/tls13/derive_secret_label_distinct.vr`
- `vcs/specs/L2-standard/net/tls13/early_secret_paths.vr`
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
