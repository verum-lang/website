---
sidebar_position: 5
title: "TLS 1.3 记录层（RFC 8446 §5）"
description: "外层明文成帧、内层明文填充、AEAD 密封/解封以及 V8 序列号单调性定理。"
locale: "zh"
canonicalId: "stdlib/net/tls/record-layer"
canonicalSha256: "bbc5e125eed1c6ac"
slug: "/zh/docs/stdlib/net/tls/record-layer"
---

# TLS 1.3 记录层 —— RFC 8446 §5 {#tls-1-3-record-layer-rfc-8446-5}

`core.net.tls13.record` 实现了位于握手消息发出与网络传输之间的记录封装。它包含两种载体：

- **TLSPlaintext** —— 加密前记录（早期握手消息、用于中间盒兼容的虚拟 ChangeCipherSpec）。
- **TLSCiphertext** —— 密钥安装之后经 AEAD 密封的记录。

## 外层记录（TLSPlaintext，§5.1） {#outer-record-tlsplaintext-5-1}

```
struct {
    ContentType type;            ← u8，取值属于 {20, 21, 22, 23}
    ProtocolVersion legacy_record_version = 0x0303;
    uint16 length;
    opaque fragment[TLSPlaintext.length];
} TLSPlaintext;
```

ContentType 码点：

| 码值 | 名称 | 用途 |
|:---:|------|-----|
| 20 | `ChangeCipherSpec` | 旧式虚拟记录，§D.4 中间盒兼容 |
| 21 | `Alert` | 警告/致命告警（RFC 8446 §6） |
| 22 | `Handshake` | ClientHello、ServerHello、... |
| 23 | `ApplicationData` | 所有加密记录的外层类型 |

常量：在线缆上 `legacy_record_version` 始终为 `0x0303`（TLS 1.2 哨兵值 —— 真实版本通过 `supported_versions` 协商）。

分片长度上限：`MAX_PLAINTEXT_SIZE = 16384` (2¹⁴)。编码器会以 `RecordEncodeError.FragmentTooLarge` 拒绝更大的分片。

```verum
mount core.net.tls13.record.plaintext.{
    TlsPlaintext, MAX_PLAINTEXT_SIZE, MAX_CIPHERTEXT_SIZE,
};

let rec = TlsPlaintext {
    content_type: ContentType.Handshake,
    fragment:     hs_message_bytes,
};
let mut out: List<Byte> = [];
rec.encode(&mut out)?;
```

空 Handshake 记录的精确到字节的布局：

```
[0x16] [0x03 0x03] [0x00 0x00]
  ^^   ^^^^^^^^^^^ ^^^^^^^^^^^
  类型  旧版本       长度 = 0
```

参见 [`tls_plaintext_encode_kat`](#references)。

## 内层明文（TLSInnerPlaintext，§5.2） {#inner-plaintext-tlsinnerplaintext-5-2}

密钥安装之后，线缆上传输的是密文；解密后的内层数据块具有如下结构：

```
struct {
    opaque     content[TLSPlaintext.length];
    ContentType type;                          ← 真实类型
    uint8      zeros[length_of_padding];
} TLSInnerPlaintext;
```

无论内层类型为何，*外层* ContentType 始终为 `ApplicationData` (23)。解密后，解析器从后向前扫描尾随的零字节，以定位真实的 ContentType 字节：

```verum
public fn build_inner_plaintext(content: &[Byte],
                                 content_type: ContentType,
                                 padding_len: Int) -> List<Byte>;

public fn parse_inner_plaintext(inner: &[Byte])
    -> Result<(ContentType, List<Byte>), RecordDecodeError>;
```

拒绝条件（§5.1 最后一段）：

- **全零数据块** → `NoContentType`（只有填充，没有内容类型）。
- **尾随 ContentType = 0 (Invalid)** → `InvalidInnerType`。

参见 [`inner_plaintext_roundtrip`](#references)。

## AEAD 密封 / 解封（§5.2） {#aead-seal-open-5-2}

每个方向上的 `AeadState` 保存流量密钥 + IV + 单调递增的序列号计数器：

```verum
public type AeadState is {
    kind: AeadKind,              // Aes128Gcm | Aes256Gcm | ChaCha20Poly1305 | ...
    key:  SecretBytes,
    iv:   [Byte; 12],
    seq:  UInt64,
};
```

每条记录的 nonce（§5.3）：

```
nonce = iv XOR pad_left_64(seq, 12 bytes)
```

`seq` 与 `iv` 的*最后 8 个字节*进行异或；`iv` 的前 4 个字节保持不变直接透传。

`AeadState.seal(content, content_type, padding_len)`：

1. 构造内层明文。
2. 计算 AAD = 5 字节外层头部 `[23, 0x03, 0x03, len_hi, len_lo]`，其中 `len = inner.len() + tag_len`。
3. 按上述公式计算 nonce。
4. `ciphertext = AEAD_seal(key, nonce, aad, inner_plaintext)`。
5. 输出外层头部 + 密文。
6. `seq += 1`。

`AeadState.open(record)`：

1. 检查外层类型和编码长度，然后将 5 字节头部与密文及认证标签分离。
2. 根据静态 IV 与当前序列号派生 nonce。
3. 使用收到的头部作为关联数据对密文进行认证。无效的标签会返回 `Tls13RecordError.AeadFailure` 并保留序列号不变。
4. 认证成功后，递增序列号并解析内层内容类型与载荷。畸形的内层明文会在递增之后返回 `Tls13RecordError.InnerPlaintextMalformed`。

序列号算术在 [`v8_aead_seq_theorem`](#references) 中规定。

## 错误目录 {#error-catalogue}

从 `core.net.tls13` 引入 `Tls13RecordError` 以匹配记录层失败情况。

```verum
public type Tls13RecordError is
      SequenceOverflow
    | AeadFailure
    | PlaintextTooLarge(Int)
    | CiphertextTooShort
    | BadContentType
    | InnerPlaintextMalformed;
```

- `AeadFailure` —— 标签校验失败；数据被篡改或密钥错误。[`aead_state_roundtrip`](#references) 中的两个测试均覆盖此场景。
- `BadContentType` —— 在密钥安装之后收到的外层记录类型 ≠ `ApplicationData`。

## AEAD 密码族 {#aead-cipher-families}

```verum
public type AeadKind is
    | Aes128Gcm                  // key 16, tag 16 — §9.1 强制要求
    | Aes256Gcm                  // key 32, tag 16 — §9.1 推荐
    | ChaCha20Poly1305           // key 32, tag 16 — §9.1 强制要求
    | Aes128Ccm                  // key 16, tag 16 — 可选
    | Aes128Ccm8                 // key 16, tag 8  — 可选（IoT）
    | Unknown;
```

`AeadKind.{key_len,iv_len,tag_len}` 暴露尺寸参数；对于 TLS 1.3，`iv_len` 始终为 12。参见 [`aead_kind_sizes`](#references)。

## 分片（§5.1） {#fragmentation-5-1}

大于 `MAX_PLAINTEXT_SIZE` 的握手消息会被拆分为多条记录；接收方通过缓冲 `Handshake` 记录进行重组，直到内部长度字段匹配为止。参见 [`fragment_reassembler`](#references) 和 [`seal_all_fragmenting`](#references)。

## 参考 {#references}

- `vcs/specs/L2-standard/net/tls13/tls_plaintext_encode_kat.vr`
- `vcs/specs/L2-standard/net/tls13/inner_plaintext_roundtrip.vr`
- `vcs/specs/L2-standard/net/tls13/aead_state_roundtrip.vr`
- `vcs/specs/L2-standard/net/tls13/aead_kind_sizes.vr`
- `vcs/specs/L2-standard/net/tls13/content_type_roundtrip.vr`
- `vcs/specs/L2-standard/net/tls13/fragment_reassembler.vr`
- `vcs/specs/L2-standard/net/tls13/seal_all_fragmenting.vr`
- `vcs/specs/L2-standard/net/tls13/v8_aead_seq_theorem.vr`
- `vcs/specs/L2-standard/net/tls13/alert_roundtrip.vr`
- `vcs/specs/L2-standard/net/tls13/alert_close_notify.vr`
