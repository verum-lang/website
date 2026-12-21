---
sidebar_position: 5
title: "TLS 1.3 记录层（RFC 8446 §5）"
description: "外层明文分帧、内层明文填充、AEAD 封装/解封以及序列号单调递增机制。"
locale: "zh"
canonicalId: "stdlib/net/tls/record-layer"
canonicalSha256: "814922ff03a0554c"
slug: "/zh/docs/stdlib/net/tls/record-layer"
---

# TLS 1.3 记录层 — RFC 8446 §5 {#tls-1-3-record-layer-rfc-8446-5}

`core.net.tls13.record` 实现了位于握手消息生成与底层网络之间的记录封装层。它包含两种载体：

- **TLSPlaintext** — 加密前的明文记录（早期握手消息，以及用于中间件兼容性的伪 ChangeCipherSpec 记录）。
- **TLSCiphertext** — 安装密钥后经 AEAD 封装的密文记录。

## 外层记录（TLSPlaintext，§5.1） {#outer-record-tlsplaintext-5-1}

```
struct {
    ContentType type;            ← u8，取值为 {20, 21, 22, 23} 之一
    ProtocolVersion legacy_record_version = 0x0303;
    uint16 length;
    opaque fragment[TLSPlaintext.length];
} TLSPlaintext;
```

`ContentType` 码点（`core.net.tls13.record.content_type`）：

| 编码 | 名称 | 用途 |
|:---:|------|-----|
| 0 | `Invalid` | 永不写出；收到时直接拒绝 |
| 20 | `ChangeCipherSpec` | 遗留伪记录，§D.4 中间件兼容 |
| 21 | `Alert` | 警告或致命告警（RFC 8446 §6） |
| 22 | `Handshake` | ClientHello、ServerHello 等握手消息 |
| 23 | `ApplicationData` | 所有加密记录的外层类型 |
| 其他 | `Unknown(UInt8)` | 未识别的线缆码点 |

常量说明：`legacy_record_version` 在线缆上恒为 `0x0303`（TLS 1.2 哨兵值——实际协议版本通过 `supported_versions` 扩展协商）。

`core.net.tls13.record.plaintext` 中的分片长度上限：`MAX_PLAINTEXT_SIZE = 16384`（2¹⁴）与 `MAX_CIPHERTEXT_SIZE = 16640`（2¹⁴ + 256）。当分片超过 `MAX_PLAINTEXT_SIZE` 时，`TlsPlaintext.encode` 会返回 `RecordEncodeError.FragmentTooLarge(Int)` 予以拒绝。`TlsPlaintext` 的字段可见性为 `public(in core.net)`，因此明文记录由 `core.net` 内部的握手层与会话层构造：

```verum
public type TlsPlaintext is {
    public(in core.net) content_type: ContentType,
    public(in core.net) fragment:     List<Byte>,
};

public type RecordEncodeError is
      FragmentTooLarge(Int);
```

空 Handshake 记录的精确字节布局：

```
[0x16] [0x03 0x03] [0x00 0x00]
  ^^   ^^^^^^^^^^^ ^^^^^^^^^^^
  类型  遗留版本号    长度 = 0
```

参见 [`tls_plaintext_encode_kat`](#references)。

## 内层明文（TLSInnerPlaintext，§5.2） {#inner-plaintext-tlsinnerplaintext-5-2}

安装密钥之后，线缆上传输的是密文；解密得到的内层数据块具有以下结构：

```
struct {
    opaque     content[TLSPlaintext.length];
    ContentType type;                          ← 真实类型
    uint8      zeros[length_of_padding];
} TLSInnerPlaintext;
```

无论内层真实类型是什么，*外层*的 `ContentType` 始终为 `ApplicationData`（23）。解密后，`parse_inner_plaintext` 会从尾部向前跳过零填充字节，定位真实的 `ContentType` 字节：

```verum
mount core.net.tls13.record.content_type.ContentType;
mount core.net.tls13.record.plaintext.{
    build_inner_plaintext, parse_inner_plaintext,
};

fn roundtrip_inner() {
    let inner = build_inner_plaintext(
        &[0x41_u8, 0x42_u8],
        ContentType.ApplicationData,
        4,
    );
    let (content_type, payload) = parse_inner_plaintext(inner.as_slice()).unwrap();
    assert(content_type is ContentType.ApplicationData);
    assert_eq(payload.len(), 2);
}
```

拒绝条件（`core.net.tls13.record.plaintext` 中的 `RecordDecodeError`）：

- **`RecordDecodeError.NoContentType`** — 数据块为空或全为零字节（除填充外无任何内容，不存在非零的内容类型字节）。
- **`RecordDecodeError.InvalidInnerType`** — 预留错误变体，用于解码出的内层内容类型为 `ContentType.Invalid`（`0`）的情形。

参见 [`inner_plaintext_roundtrip`](#references)。

## AEAD 封装与解封（§5.2） {#aead-seal-open-5-2}

单向的 `AeadState` 保存通信密钥、静态 IV 以及单调递增的序列号计数器（字段均为私有；通过 `AeadState.new(kind, key, iv)` 构造，通过 `seq(&self)` 查询计数器）：

```verum
public type AeadState is {
    kind: AeadKind,
    key:  SecretBytes,
    iv:   [Byte; 12],
    seq:  UInt64,
};
```

单条记录的随机数（nonce，§5.3）：

```
nonce = iv XOR pad_left_64(seq, 12 bytes)
```

`seq` 以大端字节序与 `iv` 的*最后 8 个字节*进行异或运算；`iv` 的前 4 个字节保持不变。

`AeadState.seal(&mut self, content: &[Byte], content_type: ContentType, padding_len: Int) -> Result<List<Byte>, Tls13RecordError>`：

1. 若 `seq >= 0xFFFFFFFFFFFFFFFF_u64`，返回 `Tls13RecordError.SequenceOverflow`。
2. 构造内层明文（`content || content_type || zeros[padding_len]`）。若 `inner.len() > MAX_PLAINTEXT_SIZE`，返回 `Tls13RecordError.PlaintextTooLarge(inner.len())` 予以拒绝（因此单条无填充记录最多可承载 `MAX_PLAINTEXT_SIZE - 1` 字节的有效内容）。
3. 计算 AAD，即 5 字节外层头部 `[23, 0x03, 0x03, ct_len_hi, ct_len_lo]`，其中 `ct_len = inner.len() + tag_len`。
4. 按上述规则计算 nonce，并使用 `(key, nonce, aad)` 对 `inner` 进行 AEAD 封装。
5. 执行 `seq += 1`，输出外层头部与密文。

`AeadState.open(&mut self, record: &[Byte]) -> Result<(ContentType, List<Byte>), Tls13RecordError>`：

1. 若 `seq >= 0xFFFFFFFFFFFFFFFF_u64`，返回 `SequenceOverflow`；若 `record.len() < 5 + tag_len`，返回 `CiphertextTooShort`。
2. 要求外层类型为 `ApplicationData`（否则返回 `BadContentType`）。校验 16 位头部长度满足 `ct_len <= MAX_CIPHERTEXT_SIZE` 且 `record.len() == 5 + ct_len`（否则返回 `CiphertextTooShort`）。
3. 根据静态 IV 与当前序列号派生 nonce，并以 5 字节外层头部作为 AAD 校验密文。认证标签无效或密钥错误时返回 `Tls13RecordError.AeadFailure`，且保持 `seq` 不变。
4. 认证通过后，递增 `seq += 1` 并解析内层内容类型与载荷。若内层明文格式非法，则在递增序列号后返回 `Tls13RecordError.InnerPlaintextMalformed`。

序列号单调递增契约在 [`v8_aead_seq_theorem`](#references) 中进行校验。

## 错误目录 {#error-catalogue}

从 `core.net.tls13`（或 `core.net.tls13.record`）导入 `Tls13RecordError` 以匹配记录层错误：

```verum
public type Tls13RecordError is
      SequenceOverflow
    | AeadFailure
    | PlaintextTooLarge(Int)
    | CiphertextTooShort
    | BadContentType
    | InnerPlaintextMalformed;
```

- `SequenceOverflow` — 序列号计数器已达到 `UInt64` 上限（`2⁶⁴ − 1`）；调用方必须更新密钥或关闭连接。
- `AeadFailure` — 认证标签校验失败、密钥长度与 `AeadKind` 不匹配，或该密码族不支持封装/解封操作。篡改与错误密钥场景均在 [`aead_state_roundtrip`](#references) 中覆盖。
- `PlaintextTooLarge(Int)` — 内层明文长度超出了 `MAX_PLAINTEXT_SIZE`。
- `CiphertextTooShort` — 记录长度小于 `5 + tag_len`、长度字段超过 `MAX_CIPHERTEXT_SIZE`，或外层长度与缓冲区实际长度不一致。
- `BadContentType` — 安装密钥后收到的外层记录类型不等于 `ApplicationData`。
- `InnerPlaintextMalformed` — 通过认证的载荷中不包含有效的内层 `ContentType`。

## AEAD 密码族 {#aead-cipher-families}

```verum
public type AeadKind is
      Aes128Gcm                  // 密钥 16 字节，标签 16 字节 — §9.1 必选
    | Aes256Gcm                  // 密钥 32 字节，标签 16 字节 — §9.1 推荐
    | ChaCha20Poly1305           // 密钥 32 字节，标签 16 字节 — §9.1 必选
    | Aes128Ccm                  // 密钥 16 字节，标签 16 字节 — 仅解析，不参与协商
    | Aes128Ccm8                 // 密钥 16 字节，标签 8 字节  — 仅解析，不参与协商
    | Unknown;
```

`AeadKind` 提供 `key_len()`、`iv_len()`（恒为 `12`）与 `tag_len()`（`Aes128Ccm8` 为 `8`，其余均为 `16`）；参见 [`aead_kind_sizes`](#references)。`AeadState.seal` 与 `AeadState.open` 实现了 `Aes128Gcm`、`Aes256Gcm` 和 `ChaCha20Poly1305`；`Aes128Ccm`、`Aes128Ccm8` 和 `Unknown` 仅用于密码套件诊断解析，若传入 `seal` 或 `open` 将返回 `Tls13RecordError.AeadFailure`。

## 分片与重组（§5.1） {#fragmentation-5-1}

`core.net.tls13.record.fragment` 提供了两个辅助工具：

- `seal_all(aead: &mut AeadState, content_type: ContentType, data: &[Byte]) -> Result<List<Byte>, Tls13RecordError>` — 将 `data` 切分为不超过 `MAX_PLAINTEXT_SIZE` 字节的分片，并以零填充方式逐片封装（空切片输出零字节且不推进 `seq`）。注意，`AeadState.seal` 会在追加 1 字节内层 `ContentType` 后检查 `inner.len() <= MAX_PLAINTEXT_SIZE`，因此单条无填充记录最多容纳 `MAX_PLAINTEXT_SIZE - 1` 字节内容；恰好达到 `MAX_PLAINTEXT_SIZE` 字节的分片会触发 `PlaintextTooLarge`。
- `HandshakeReassembler` — 通过 `push(&mut self, bytes: &[Byte])` 缓存解封后的 `Handshake` 记录载荷，通过 `buffered(&self) -> Int` 查询当前缓存字节数，并通过 `take_next(&mut self) -> Maybe<List<Byte>>` 提取完整的 4 字节头部握手消息（1 字节类型 + 24 位大端长度 + 消息体）。

参见 [`fragment_reassembler`](#references) 与 [`seal_all_fragmenting`](#references)。

## 参考实现与测试 {#references}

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
