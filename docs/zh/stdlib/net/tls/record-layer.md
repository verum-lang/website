---
sidebar_position: 5
title: "TLS 1.3 记录层（RFC 8446 §5）"
description: "外层明文分帧、内层明文填充、AEAD 封装/解封、序列号单调递增以及握手分片重组。"
status: partial
status_detail: "core-tests/net/tls13/record/{aead, content_type, fragment, plaintext} 全部测试套件与伞形 core-tests/net/tls13 测试套件在解释器下通过，覆盖 TlsPlaintext/TLSInnerPlaintext 分帧、AES-128-GCM 与 ChaCha20-Poly1305 的 AeadState 封装/解封及篡改拒绝、seal_all 以及 HandshakeReassembler；原生 AOT 对等性另行跟踪。"
locale: "zh"
canonicalId: "stdlib/net/tls/record-layer"
canonicalSha256: "65742cf8bb819f56"
slug: "/zh/docs/stdlib/net/tls/record-layer"
---

# TLS 1.3 记录层 — RFC 8446 §5 {#tls-1-3-record-layer-rfc-8446-5}

`core.net.tls13.record` 实现了位于 TLS 1.3 握手/应用载荷与传输流之间的记录分帧层。它对两种 RFC 8446 载体建模：

- **`TlsPlaintext`** — 加密前的记录（初始握手轮次与传统的 `ChangeCipherSpec` 兼容性记录）。
- **`TLSCiphertext`** — 安装流量密钥后由 `AeadState` 封装与解封的受 AEAD 保护记录。

## 快速开始 {#quick-start}

```verum
mount core.net.tls13.cipher_suite.{AeadKind};
mount core.net.tls13.keyschedule.schedule.{SecretBytes};
mount core.net.tls13.record.content_type.{ContentType};
mount core.net.tls13.record.aead.{AeadState, Tls13RecordError};

fn main() {
    let key: List<Byte> = [
        0x01_u8, 0x02_u8, 0x03_u8, 0x04_u8, 0x05_u8, 0x06_u8, 0x07_u8, 0x08_u8,
        0x09_u8, 0x0A_u8, 0x0B_u8, 0x0C_u8, 0x0D_u8, 0x0E_u8, 0x0F_u8, 0x10_u8,
    ];
    let iv: [Byte; 12] = [0xAA_u8; 12];

    let mut tx = AeadState.new(AeadKind.Aes128Gcm, SecretBytes.from(key.clone()), iv);
    let mut rx = AeadState.new(AeadKind.Aes128Gcm, SecretBytes.from(key), iv);

    // 使用 3 字节内层填充进行封装；外层内容类型始终为 23（ApplicationData）。
    let mut rec = tx.seal(b"hello tls13", ContentType.ApplicationData, 3).unwrap();
    assert_eq(rec[0], 23_u8);
    assert_eq(tx.seq(), 1_u64);

    // 被篡改的标签会返回 AeadFailure，且不推进 rx.seq()。
    let last = rec.len() - 1;
    rec[last] = rec[last] ^ 0x01_u8;
    assert(rx.open(rec.as_slice()) is Result.Err(Tls13RecordError.AeadFailure));
    assert_eq(rx.seq(), 0_u64);

    // 恢复标签后即可认证内层明文并推进 rx.seq()。
    rec[last] = rec[last] ^ 0x01_u8;
    let (inner_ct, plain) = rx.open(rec.as_slice()).unwrap();
    assert(inner_ct is ContentType.ApplicationData);
    assert_eq(plain.len(), 11);
    assert_eq(rx.seq(), 1_u64);
    print(f"tls13 aead round-trip ok: {plain.len()}B\n");
}
```

## 外层记录（`TlsPlaintext`，§5.1） {#outer-record-tlsplaintext-5-1}

```text
TLSPlaintext {
    ContentType     type;                      // u8，取值为 {20, 21, 22, 23}
    ProtocolVersion legacy_record_version;     // 线缆上始终为 0x0303
    uint16          length;
    opaque          fragment[length];
}
```

`ContentType` 码点（`core.net.tls13.record.content_type`）：

| 码点 | 变体 | 用途 |
| :---: | --- | --- |
| `0` | `Invalid` | 绝不写入；收到时直接拒绝 |
| `20` | `ChangeCipherSpec` | 传统中间盒兼容性（§D.4） |
| `21` | `Alert` | 警告与致命警报（RFC 8446 §6） |
| `22` | `Handshake` | `ClientHello`、`ServerHello` 及其他握手消息 |
| `23` | `ApplicationData` | 所有已加密 TLS 1.3 记录的外层记录类型 |
| 其他 | `Unknown(UInt8)` | 未识别的线协议码点 |

`core.net.tls13.record.plaintext` 中的长度上限：`MAX_PLAINTEXT_SIZE = 16384`（2¹⁴）与 `MAX_CIPHERTEXT_SIZE = 16640`（2¹⁴ + 256）。`TlsPlaintext.encode` 会拒绝超过 `MAX_PLAINTEXT_SIZE` 的分片，并返回 `RecordEncodeError.FragmentTooLarge(Int)`。`TlsPlaintext` 上的字段具有 `public(in core.net)` 可见性：

```verum
public type TlsPlaintext is {
    public(in core.net) content_type: ContentType,
    public(in core.net) fragment:     List<Byte>,
};

public type RecordEncodeError is
      FragmentTooLarge(Int);
```

空 `Handshake` 记录编码为 5 字节头部 `[0x16, 0x03, 0x03, 0x00, 0x00]`。

## 内层明文（`TLSInnerPlaintext`，§5.2） {#inner-plaintext-tlsinnerplaintext-5-2}

加密记录始终携带外层内容类型 `ApplicationData`（`23`）。在 AEAD 密文内部，解密后的内层载荷具有如下布局：

```text
TLSInnerPlaintext {
    opaque      content[len];
    ContentType type;                  // 真实的内层 ContentType
    uint8       zeros[padding_len];
}
```

`parse_inner_plaintext` 从尾部向后扫描，跳过尾随的零填充字节，以定位真实的 `ContentType`：

```verum
mount core.net.tls13.record.content_type.{ContentType};
mount core.net.tls13.record.plaintext.{
    build_inner_plaintext, parse_inner_plaintext, RecordDecodeError,
};

fn roundtrip_inner() -> Result<Int, RecordDecodeError> {
    let inner = build_inner_plaintext(
        &[0x41_u8, 0x42_u8],
        ContentType.ApplicationData,
        4,
    );
    let (content_type, payload) = parse_inner_plaintext(inner.as_slice())?;
    assert(content_type is ContentType.ApplicationData);
    assert_eq(payload.len(), 2);
    Result.Ok(payload.len())
}

fn main() {
    let n = roundtrip_inner().unwrap();
    print(f"tls13 record inner ok: {n}B\n");
}
```

`RecordDecodeError` 中的错误变体：

- `RecordDecodeError.NoContentType` — 解密缓冲区为空或全零，不含非零内容类型字节。
- `RecordDecodeError.InvalidInnerType` — 解码出的内层内容类型为 `ContentType.Invalid`（`0`）。

## AEAD 封装与解封（`AeadState`，§5.2–§5.3） {#aead-seal-and-open-aeadstate-5-2-5-3}

每个流量方向拥有一个通过 `AeadState.new(kind, key, iv)` 初始化的 `AeadState`（通过 `seq(&self) -> UInt64` 检查序列号计数器）：

```verum
public type AeadState is {
    kind: AeadKind,
    key:  SecretBytes,
    iv:   [Byte; 12],
    seq:  UInt64,
};
```

每条记录的 12 字节随机数（§5.3）：

```text
nonce = iv XOR pad_left_64(seq, 12 bytes)
```

`seq` 以大端字节序与 `iv` 的最后 8 个字节执行异或；`iv` 的前 4 个字节保持不变。

`AeadState.seal(&mut self, content: &[Byte], content_type: ContentType, padding_len: Int) -> Result<List<Byte>, Tls13RecordError>`：

1. 若 `seq >= 0xFFFFFFFFFFFFFFFF_u64`，则返回 `Tls13RecordError.SequenceOverflow`。
2. 构造内层明文（`content || content_type || zeros[padding_len]`）。若 `inner.len() > MAX_PLAINTEXT_SIZE`，则返回 `Tls13RecordError.PlaintextTooLarge(inner.len())`（无填充记录至多可容纳 `MAX_PLAINTEXT_SIZE - 1` 字节内容）。
3. 构造 5 字节外层头部 `[23, 0x03, 0x03, ct_len_hi, ct_len_lo]`（`ct_len = inner.len() + tag_len`）作为附加认证数据（AAD）。
4. 使用 `(key, nonce, aad)` 封装 `inner`，将 `seq += 1` 递增，并返回 `header || ciphertext`。

`AeadState.open(&mut self, record: &[Byte]) -> Result<(ContentType, List<Byte>), Tls13RecordError>`：

1. 当处于 `UInt64` 最大值时返回 `SequenceOverflow`，或当 `record.len() < 5 + tag_len` 时返回 `CiphertextTooShort`。
2. 要求外层类型为 `ApplicationData`（否则返回 `BadContentType`）、`ct_len <= MAX_CIPHERTEXT_SIZE`，且 `record.len() == 5 + ct_len`（否则返回 `CiphertextTooShort`）。
3. 使用 5 字节外层头部作为 AAD 校验 AEAD 标签；标签校验失败返回 `Tls13RecordError.AeadFailure`，且不推进 `seq`。
4. 递增 `seq += 1` 并剥离内层填充与类型字节；畸形内层明文返回 `Tls13RecordError.InnerPlaintextMalformed`。

## 错误目录（`Tls13RecordError`） {#error-catalogue-tls13recorderror}

```verum
public type Tls13RecordError is
      SequenceOverflow
    | AeadFailure
    | PlaintextTooLarge(Int)
    | CiphertextTooShort
    | BadContentType
    | InnerPlaintextMalformed;
```

| 变体 | 原因 |
| --- | --- |
| `SequenceOverflow` | 序列号计数器已达到 `2⁶⁴ − 1`；调用方必须执行密钥更新（`KeyUpdate`）或关闭连接 |
| `AeadFailure` | AEAD 标签校验失败、密钥长度与 `AeadKind` 不匹配，或不受支持的密码套件族 |
| `PlaintextTooLarge(Int)` | 内层明文超过了 `MAX_PLAINTEXT_SIZE`（`16384`） |
| `CiphertextTooShort` | 记录长度短于 `5 + tag_len`、长度超出 `MAX_CIPHERTEXT_SIZE`，或外层长度不匹配 |
| `BadContentType` | 启用加密后，外层记录类型不是 `ApplicationData`（`23`） |
| `InnerPlaintextMalformed` | 经过认证的明文缺少有效的内层 `ContentType` |

## AEAD 密码族（`AeadKind`） {#aead-cipher-families-aeadkind}

```verum
public type AeadKind is
      Aes128Gcm                  // key 16, tag 16 — §9.1 强制要求
    | Aes256Gcm                  // key 32, tag 16 — §9.1 推荐
    | ChaCha20Poly1305           // key 32, tag 16 — §9.1 强制要求
    | Aes128Ccm                  // key 16, tag 16 — 可解析，不参与协商
    | Aes128Ccm8                 // key 16, tag 8  — 可解析，不参与协商
    | Unknown;
```

`AeadKind` 公开 `key_len()`、`iv_len()`（`12`）与 `tag_len()`（`Aes128Ccm8` 为 `8`，其余为 `16`）。`AeadState.seal` 与 `AeadState.open` 执行 `Aes128Gcm`、`Aes256Gcm` 和 `ChaCha20Poly1305`；`Aes128Ccm`、`Aes128Ccm8` 和 `Unknown` 返回 `Tls13RecordError.AeadFailure`。

## 分片与握手重组（`record.fragment`） {#fragmentation-and-handshake-reassembly-record-fragment}

- `seal_all(aead: &mut AeadState, content_type: ContentType, data: &[Byte]) -> Result<List<Byte>, Tls13RecordError>` — 将 `data` 分块并以零填充方式逐块封装（空切片输出零字节且保持 `seq` 不变）。由于 `AeadState.seal` 在追加 1 字节内层 `ContentType` 后强制检查 `inner.len() <= MAX_PLAINTEXT_SIZE`，因此整整 `MAX_PLAINTEXT_SIZE` 字节的分块会触发 `PlaintextTooLarge`。
- `HandshakeReassembler` — 通过 `push(&mut self, bytes: &[Byte])` 缓冲已解密的 `Handshake` 记录分片，通过 `buffered(&self) -> Int` 报告已缓冲长度，并通过 `take_next(&mut self) -> Maybe<List<Byte>>` 提取完整的 4 字节成帧握手消息。

## 另请参阅 {#see-also}

- [`core.net.tls13` 概览](/zh/docs/stdlib/net/tls/) — 模块地图与一致性状态。
- [密钥调度](/zh/docs/stdlib/net/tls/keyschedule) — 为 `AeadState` 派生密钥与 IV。
- [`core.net.tls`](/zh/docs/stdlib/net#tls-transport) — `TlsStream` 与 Linux kTLS 卸载（`enable_ktls`）。
