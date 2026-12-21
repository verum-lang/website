---
title: core.compress — 压缩编解码器
description: Gzip、原始 DEFLATE、zlib、LZ4、Brotli 与 Zstd 压缩、有界解码及编解码器选择。
status: regression-only
locale: "zh"
canonicalId: "stdlib/compress"
canonicalSha256: "4a47c0ada1a1a414"
slug: "/zh/docs/stdlib/compress"
---

# `core.compress` — 压缩编解码器 {#core-compress-compression-codecs}

Gzip、原始 DEFLATE、zlib、LZ4、Brotli 与 Zstd 提供了以 Verum 编写的编码器和有界解码器。`Identity` 直接复制字节而不进行压缩。

## 解码单个 gzip 成员 {#decode-one-gzip-member}

下面这个完整程序解码一个固定的 gzip 成员并校验其输出。可在项目中通过 `verum run --tier interpret` 运行。

```verum
mount core.compress.mod_gzip.Gzip;

fn main() {
    // 一个完整的 gzip 成员，包含 "hello\n" 的 UTF-8 字节。
    let wire: List<Byte> = [
        31_u8, 139_u8, 8_u8, 0_u8, 0_u8, 0_u8, 0_u8, 0_u8, 2_u8, 19_u8, 203_u8, 72_u8, 205_u8, 201_u8, 201_u8, 231_u8, 2_u8, 0_u8, 32_u8, 48_u8, 58_u8, 54_u8, 6_u8, 0_u8, 0_u8, 0_u8,
    ];
    let mut output: List<Byte> = List.new();
    let count = Gzip.decode_single(wire.as_slice(), 1024, &mut output).unwrap();
    assert_eq(count, 6);
    assert_eq(Text.from_utf8(output.as_slice()).unwrap(), "hello\n");
    print("gzip verified");
}
```

该示例仅验证解释器执行情况，并不代表原生 AOT 支持所有压缩操作。

## 解码契约 {#decoding-contract}

下表中的解码方法接收 `input: &[Byte]`、正整数 `max_output_bytes: Int` 以及 `out: &mut List<Byte>`。成功时通过 `Result<Int, CompressError>` 返回追加的字节数。

| 方法 | 接受的输入 |
|---|---|
| `Gzip.decode` | 一个或多个连续的完整 gzip 成员。 |
| `Gzip.decode_single` | 恰好一个完整的 gzip 成员。 |
| `Deflate.decode` | 单个完整的原始 DEFLATE 流，不带容器封装。 |
| `Zlib.decode` | 单个具备有效窗口、头与 Adler-32 校验和的 zlib 流。 |
| `Lz4.decode` | 完整的 LZ4 帧，包括可跳过帧（skippable frame）与依赖块。 |
| `Lz4.decode_raw` | 单个原始 LZ4 块。 |
| `Brotli.decode` | 恰好一个完整的 Brotli 流。 |
| `Zstd.decode` | 完整的 Zstandard 帧，包括串联帧与可跳过帧。 |
| `Zstd.decode_with_dict` | 带有共享历史前缀或已训练字典的 Zstandard 帧。 |

限制应用于所有成员或帧追加字节数的总和。目标中此前已有的输出字节会被保留。失败时 `out` 保持不变，即使在较早成员已成功解码而后续成员失败的情况下也是如此。解码器会在追加前先在内部暂存输出，因此请同时为解码缓冲区和目标列表预留内存预算，而不要将该 API 视为流式读取器。

Gzip 解码会校验文件头、可选头字段、头 CRC（若存在）、载荷 CRC32 以及 ISIZE。DEFLATE 支持未压缩存储块、固定霍夫曼块与动态霍夫曼块。无效的码树、保留符号、越界的反向引用以及截断的输入都会被拒绝。尾部多余字节（包括零填充）也会被拒绝；`decode_single` 还会拒绝第二个 gzip 成员。CRC 和长度检查用于检测数据损坏，并不能认证发送方身份。

## Brotli 流 {#brotli-streams}

对于以 `br` 编码的 HTTP 内容，请使用 `Algorithm.Brotli`。解码器会自动使用 [RFC 7932 静态字典](https://www.rfc-editor.org/rfc/rfc7932.html#section-8)。在流的窗口范围内，反向引用可以跨越元块（meta-block）边界；`out` 中已有的字节绝不会进入该历史窗口。

`max_output_bytes` 限制了所有元块合并后的输出上限。`Brotli.decode` 在追加任何字节之前会检查末尾填充。截断、非零填充位以及尾部多余数据（包括第二个流）均会产生 `CorruptInput`。发生错误时，`out` 保留其原始内容。

解释器能够读取参考 Brotli 工具生成的流，并写出可供这些工具解码的流。从源码编译解码器时，LLVM 后端可能会针对 [`br_compressed`](https://github.com/verum-lang/verum/blob/main/core/compress/mod_brotli.vr) 中的打包数组读取报告 `Unproven native array storage`。如果遇到该诊断信息，请使用 `verum run --tier interpret` 运行项目。

## Zstandard 帧与字典 {#zstandard-frames-and-dictionaries}

普通帧请使用 `Algorithm.Zstd`。解码器接受原始块、重复字节块（RLE）与压缩块。它会检查声明的内容大小，并在存在 XXH64 校验和时校验其低 32 位。每个帧都以全新的历史窗口开始，目标中此前的内容不能满足反向引用。

对于字典压缩，请调用 `Zstd.encode_with_dict(input, dict, level, out)` 和 `Zstd.decode_with_dict(input, dict, max_output_bytes, out)`。两端需传入相同的字节切片作为 `dict`。经过训练的 [Zstandard 字典](https://www.rfc-editor.org/rfc/rfc8878.html#section-5) 包含标识符、熵表与初始匹配距离。当帧指定了非零字典标识符时，缺失或不匹配的标识符会产生 `DictionaryMismatch`。原始历史前缀没有标识符；由于解码器无法可靠检测不同的原始前缀，请单独跟踪记录正确的前缀。

## 限制与错误 {#limits-and-errors}

在调用解码器之前，请先限制压缩输入的大小，并为应用选择切合实际的输出预算。正的膨胀上限并不能替代对传入请求大小、并发请求数或解码后字节内部格式的限制。对于 gzip 压缩的 tar 归档，请先解码，再调用带有自身资源策略的[严格 tar 读取器](/zh/docs/stdlib/archive#strict-complete-stream-reading)。

| 错误 | 含义 |
|---|---|
| `CorruptInput(Text)` | 无效的成帧、截断、校验和或压缩数据。 |
| `OutputTooLarge { limit }` | 非正的输出限制，或膨胀后超出预算。 |
| `UnsupportedAlgorithm(Algorithm)` | 为不可用算法声明的错误。 |
| `BufferTooSmall { need, have }` | 固定输出存储空间不足时声明的错误。 |
| `InvalidLevel { algo, level }` | 无效编码器压缩级别时声明的错误。 |
| `DictionaryMismatch` | 不兼容或不可用的字典。 |
| `IoFailure(Text)` | I/O 错误或大小溢出载体（例如 `Zstd.encode` 中的大小检查）。 |

zlib 和 LZ4 接口不接受预设字典。声明了预设字典的流会以 `DictionaryMismatch` 失败。

## 选择压缩级别 {#choose-a-compression-level}

对于 `Gzip.encode`、`Deflate.encode` 和 `Zlib.encode`，级别 0 会以未压缩方式存储块。级别 1 到 9 设置重复序列的搜索深度。编码器会写入未压缩存储块或固定霍夫曼块。超出范围的级别会回退到级别 6。

`Lz4.encode` 写入最大 64 KiB 的独立块，并附带块校验和与内容校验和。级别 1 到 12 控制搜索工作量，其他值会选择级别 1。当外层格式已经提供成帧并且读取器期望单个块时，请使用 `Lz4.encode_raw`。

`Brotli.encode` 接受级别 0 到 11，并使用 22 位窗口。更高的级别允许更大的搜索表和更短的匹配。超出范围的级别会选择 4。使用 `Brotli.encode_with(input, level, window_bits, out)` 可将窗口设为 10 到 24 位，其他窗口设置会选择 22。

`Zstd.encode` 使用原始块、重复字节游程以及与先前字节的匹配，每个压缩块至多写入一个匹配。级别 1–5 与 6–22 分别选择两种搜索表大小。最低至 −131072 的负级别选择更小的表，搜索步长上限为 64 字节。级别 0 以及超出该范围的值会选择级别 3。编码器会省略可选的内容校验和。级别数字并不意味着与其他编码器具有相同的压缩率。

## 模块布局 {#module-layout}

| 模块 | 类型与操作 |
|---|---|
| `core.compress` | `Algorithm`、`CompressError`、`Codec`、`encode`、`decode`。 |
| `core.compress.mod_gzip` | `Gzip`、`Deflate`、`Zlib`。共享的 DEFLATE 编码器与解码器，附带 gzip 与 zlib 成帧。 |
| `core.compress.mod_brotli` | `Brotli.encode`、`Brotli.encode_with` 与 `Brotli.decode`。 |
| `core.compress.mod_zstd` | Zstandard 帧、原始历史与已训练字典。 |
| `core.compress.mod_lz4` | LZ4 帧与原始块。 |

Verum 实现对 gzip 使用 CRC32，对 zlib 使用 Adler-32，对 LZ4 使用 XXH32，对 Zstandard 帧使用 XXH64。请分别检查每个原生可执行文件的依赖项。

## 算法选择 {#algorithm-selection}

`Algorithm` 包含 `Gzip`、`Deflate`、`Zlib`、`Brotli`、`Zstd`、`Lz4` 与 `Identity`。`content_encoding()` 返回 HTTP 词元；`Algorithm.from_content_encoding(&Text)` 按大小写不敏感方式解析词元，遇到未知词元时返回 `Maybe.None`。

| 算法 | 词元 |
|---|---|
| `Gzip` | `gzip` |
| `Deflate`, `Zlib` | `deflate` |
| `Brotli` | `br` |
| `Zstd` | `zstd` |
| `Lz4` | `lz4` |
| `Identity` | `identity` |

该辅助函数将存在歧义的 `deflate` 词元映射到原始的 `Deflate`。当协议要求 zlib 成帧时，请显式选择 `Algorithm.Zlib`。

## 协议与分发 {#protocol-and-dispatch}

`Codec` 声明了一个 `ALGORITHM` 关联常量以及 `encode` 和 `decode` 方法。编码接收一个压缩级别；解码接收一个输出上限。两者均接受字节切片与可变输出列表，并通过 `Result<Int, CompressError>` 返回追加的字节数。内置编解码器单元类型（`Gzip`、`Deflate`、`Zlib`、`Brotli`、`Zstd`、`Lz4`）以固有项形式公开 `ALGORITHM`、`encode` 和 `decode`，而不是通过 `implement Codec for ...` 块。

向自由函数 `encode` 和 `decode` 传入一个 `Algorithm`，即可在运行时选择编解码器。使用 `Algorithm.Identity` 时，两个函数都会将输入字节追加到现有目标列表。解码要求正数上限；如果输入超出该上限，可匹配 `CompressError.OutputTooLarge { limit }` 读取所提供的上限值，此时目标列表仍精确保留其原有字节。

## 另请参阅 {#see-also}

- [归档打包](/zh/docs/stdlib/archive) —— 解码字节中的具名条目。
- [编码格式](/zh/docs/stdlib/encoding) —— 数据表示，包括 JSON 与 Base64。
- [网络通信](/zh/docs/stdlib/net) —— HTTP 集成与传输。
- [解码器实现](https://github.com/verum-lang/verum/blob/main/core/compress/mod_gzip.vr)
