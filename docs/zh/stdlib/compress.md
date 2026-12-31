---
sidebar_position: 35
title: "core.compress — 压缩编解码器"
description: "纯 Verum 实现的 Gzip、原始 DEFLATE、zlib、Brotli、Zstd（含字典）与 LZ4 编解码器，支持有界解码、解压炸弹防护以及运行时算法分发。"
status: partial
status_detail: "解释器一致性测试已通过 mod_gzip、mod_lz4、mod_brotli 与 mod_zstd（stable），并在 core-tests/compress/mod 中覆盖顶层 Algorithm 与 CompressError 分发接口（partial）；完整的原生 AOT 对等性仍在跟进中。"
locale: "zh"
canonicalId: "stdlib/compress"
canonicalSha256: "e61f74dd6daf6bd2"
slug: "/zh/docs/stdlib/compress"
---

# `core.compress` — 压缩编解码器 {#core-compress-compression-codecs}

`core.compress` 在 **Ring 5（domain）** 提供纯 Verum 编写的一次性编码器与有界解码器，涵盖 **Gzip**（RFC 1952）、**原始 DEFLATE**（RFC 1951）、**zlib**（RFC 1950）、**Brotli**（RFC 7932）、**Zstandard**（RFC 8878，含原始字典与训练字典）、**LZ4**（带帧流与原始块）以及 **Identity**（空操作直通）。

每个解码器都强制执行显式的正数 `max_output_bytes` 上限以阻止解压炸弹，并以事务方式暂存解码字节，因此任何错误都会使调用方的目标缓冲区保持原封不动。

## 选择压缩编解码器 {#choosing-a-compression-codec}

| 编解码器 / API | 模块 | 最适用于 | 说明 |
| --- | --- | --- | --- |
| **Zstandard (`Zstd`)** | `core.compress.mod_zstd` | 通用存储、RPC 以及小型重复载荷 | 高压缩率与高速度；支持原始字典与经训练字典（`encode_with_dict`） |
| **LZ4 (`Lz4`)** | `core.compress.mod_lz4` | 超高速缓存、WAL 帧以及实时流水线 | 带帧流（使用 XXH32 的 `encode`/`decode`）或原始块（`encode_raw`/`decode_raw`） |
| **Brotli (`Brotli`)** | `core.compress.mod_brotli` | 静态 HTTP/Web 资源（`Content-Encoding: br`） | 最高的文本/HTML/JS 压缩率 |
| **Gzip / zlib / DEFLATE** | `core.compress.mod_gzip` | 传统 HTTP（`gzip`）、`.tar.gz` 归档与通用互操作 | RFC 1952 Gzip（`Gzip`）、RFC 1950 zlib 与 RFC 1951 原始 DEFLATE |
| **动态分发** | `core.compress.Algorithm` | 在运行时协商 `Content-Encoding` 头部 | `Algorithm.from_content_encoding` + 顶层 `encode`/`decode`（含 `Identity`） |

## 快速开始 {#quick-start}

### 解码单个 gzip 成员 {#decode-a-gzip-member}

下面这个完整程序解码一个固定的 gzip 成员并校验其输出（使用 `verum run --tier interpret` 运行）：

```verum
mount core.compress.mod_gzip.Gzip;

fn main() {
    // 一个完整的 gzip 成员，包含 "hello\n" 的 UTF-8 字节。
    let wire: List<Byte> = [
        31_u8, 139_u8, 8_u8, 0_u8, 0_u8, 0_u8, 0_u8, 0_u8, 2_u8, 19_u8,
        203_u8, 72_u8, 205_u8, 201_u8, 201_u8, 231_u8, 2_u8, 0_u8,
        32_u8, 48_u8, 58_u8, 54_u8, 6_u8, 0_u8, 0_u8, 0_u8,
    ];
    let mut output: List<Byte> = List.new();
    let count = Gzip.decode_single(wire.as_slice(), 1024, &mut output).unwrap();
    assert_eq(count, 6);
    assert_eq(Text.from_utf8(output.as_slice()).unwrap(), "hello\n");
    print("gzip verified");
}
```

### 运行时 `Content-Encoding` 分发与 Zstd 字典 {#runtime-content-encoding-dispatch-and-zstd-dictionaries}

```verum
mount core.compress.{Algorithm, CompressError, decode, encode};
mount core.compress.mod_zstd.Zstd;

fn roundtrip_http_body(header: &Text, payload: &[Byte]) -> Result<List<Byte>, CompressError> {
    let algo = Algorithm.from_content_encoding(header).unwrap_or(Algorithm.Identity);
    let mut compressed: List<Byte> = List.new();
    let _ = encode(algo, payload, 6, &mut compressed)?;

    let mut restored: List<Byte> = List.new();
    let _ = decode(algo, compressed.as_slice(), 1024 * 1024, &mut restored)?;
    Result.Ok(restored)
}

fn roundtrip_zstd_dict(payload: &[Byte], dict: &[Byte]) -> Result<List<Byte>, CompressError> {
    let mut wire: List<Byte> = List.new();
    let _ = Zstd.encode_with_dict(payload, dict, 3, &mut wire)?;

    let mut plain: List<Byte> = List.new();
    let _ = Zstd.decode_with_dict(wire.as_slice(), dict, 1024 * 1024, &mut plain)?;
    Result.Ok(plain)
}
```

### LZ4 帧流与原始块 {#lz4-frames-vs-raw-blocks}

对于带有块级和内容级 XXH32 校验和的自描述带帧流，请使用 `Lz4.encode` / `Lz4.decode`；当外层容器已提供分帧与完整性校验时，请使用 `Lz4.encode_raw` / `Lz4.decode_raw`：

```verum
mount core.compress.CompressError;
mount core.compress.mod_lz4.Lz4;

fn roundtrip_lz4(payload: &[Byte]) -> Result<(List<Byte>, List<Byte>), CompressError> {
    let mut framed: List<Byte> = List.new();
    let _ = Lz4.encode(payload, 1, &mut framed)?;
    let mut from_frame: List<Byte> = List.new();
    let _ = Lz4.decode(framed.as_slice(), 1024 * 1024, &mut from_frame)?;

    let mut raw: List<Byte> = List.new();
    let _ = Lz4.encode_raw(payload, &mut raw)?;
    let mut from_raw: List<Byte> = List.new();
    let _ = Lz4.decode_raw(raw.as_slice(), 1024 * 1024, &mut from_raw)?;

    Result.Ok((from_frame, from_raw))
}
```

## 选择编解码器 {#choosing-a-codec}

| 编解码器 | 完整性校验 | 字典支持 | 典型用例 |
| --- | --- | --- | --- |
| `Gzip` | CRC-32 + ISIZE（外加可选头部 CRC-16） | 无 | HTTP `Content-Encoding: gzip`、`.tar.gz` 归档、可移植工具互操作。 |
| `Deflate` | 无 | 无 | 位于高层容器内部的原始 RFC 1951 流（WebSocket permessage-deflate、zip）。 |
| `Zlib` | Adler-32 | 拒绝（`DictionaryMismatch`） | PNG `IDAT` 流以及 RFC 1950 带帧载荷。 |
| `Brotli` | 比特流校验 | 嵌入式 RFC 7932 静态字典 | 针对 HTML、CSS、JavaScript 与 JSON 资源的 HTTP `Content-Encoding: br`。 |
| `Zstd` | 可选 XXH64（解码时校验） | 原始历史前缀或经训练的 RFC 8878 字典 | `.tar.zst` 包、RPC 载荷、数据库页面、小消息字典。 |
| `Lz4` | XXH32（带帧模式）/ 无（原始模式） | 拒绝（`DictionaryMismatch`） | 延迟敏感流水线、IPC/RDMA 缓冲区、日志块。 |
| `Identity` | 无 | 无 | 具备相同 `max_output_bytes` 保护的直通协商回退。 |

## 模块布局 {#module-layout}

| 模块 | 导出内容 | 校验和 / 分帧 |
| --- | --- | --- |
| `core.compress` | `Algorithm`、`CompressError`、`Codec` 协议、自由函数 `encode` 与 `decode`。 | 面向所有编解码器 + `Identity` 的运行时分发器。 |
| `core.compress.mod_gzip` | `Gzip`、`Deflate`、`Zlib`。 | 共享 DEFLATE 编解码器；gzip 使用 CRC-32 + ISIZE，zlib 使用 Adler-32。 |
| `core.compress.mod_brotli` | `Brotli`（`encode`、`encode_with`、`decode`）。 | RFC 7932 比特流 + 嵌入式静态字典。 |
| `core.compress.mod_zstd` | `Zstd`（`encode`、`decode`、`encode_with_dict`、`decode_with_dict`）。 | RFC 8878 帧、XXH64 内容校验和验证、原始与训练字典。 |
| `core.compress.mod_lz4` | `Lz4`（`encode`、`decode`、`encode_raw`、`decode_raw`）。 | LZ4 标准/可跳过帧（XXH32 块级与内容校验和）+ 原始块。 |

## `Algorithm` 与 HTTP 协商 {#algorithm-and-http-negotiation}

`Algorithm` 具有七个变体，并实现了 `Display`、`Debug`、`PartialEq` 与 `Eq`：

| 变体 | `content_encoding(self)` | `Algorithm.from_content_encoding(token)` | 说明 |
| --- | --- | --- | --- |
| `Algorithm.Gzip` | `"gzip"` | 匹配 `"gzip"`（ASCII 不区分大小写） | 围绕 DEFLATE 的 RFC 1952 容器。 |
| `Algorithm.Deflate` | `"deflate"` | 匹配 `"deflate"` | 原始 RFC 1951 DEFLATE（无包装）。 |
| `Algorithm.Zlib` | `"deflate"` | *（需显式选择 `Algorithm.Zlib`）* | RFC 1950 zlib 容器；与 `Deflate` 共用同一 HTTP 标记。 |
| `Algorithm.Brotli` | `"br"` | 匹配 `"br"` | RFC 7932 高密度文本优化编解码器。 |
| `Algorithm.Zstd` | `"zstd"` | 匹配 `"zstd"` | RFC 8878 可调速度/压缩率编解码器。 |
| `Algorithm.Lz4` | `"lz4"` | 匹配 `"lz4"` | 高速帧/块编解码器。 |
| `Algorithm.Identity` | `"identity"` | 匹配 `"identity"` | 空操作直通。 |

未知标记返回 `Maybe.None`。由于 HTTP 的 `"deflate"` 标记存在歧义，`from_content_encoding` 会将其映射为原始 `Algorithm.Deflate`；当对端使用 zlib 分帧时，请显式选择 `Algorithm.Zlib`。

## `Codec` 协议与单元编解码器结构体 {#codec-protocol-vs-unit-codec-structs}

`core.compress` 在自由运行时分发函数之外还定义了一个一次性 `Codec` 协议：

```verum
public type Codec is protocol {
    const ALGORITHM: Algorithm;
    fn encode(input: &[Byte], level: Int, out: &mut List<Byte>) -> Result<Int, CompressError>;
    fn decode(input: &[Byte], max_output_bytes: Int, out: &mut List<Byte>) -> Result<Int, CompressError>;
};

public fn encode(algo: Algorithm, input: &[Byte], level: Int, out: &mut List<Byte>) -> Result<Int, CompressError>;
public fn decode(algo: Algorithm, input: &[Byte], max_output_bytes: Int, out: &mut List<Byte>) -> Result<Int, CompressError>;
```

:::note{title="内置单元编解码器结构体上的固有方法"}
内置编解码器单元类型（`Gzip`、`Deflate`、`Zlib`、`Brotli`、`Zstd`、`Lz4`）将 `ALGORITHM`、`encode`、`decode` 以及特定于编解码器的扩展作为固有项公开，而非 `implement Codec for ...` 块。在编译期已知算法时可直接调用它们（例如 `Gzip.encode(...)`），需要运行时分发时则使用 `core.compress.encode(algo, ...)` 与 `core.compress.decode(algo, ...)`。
:::

## 编解码器方法与压缩级别 {#codec-methods-and-compression-levels}

所有编码器均返回包含追加到 `out` 的字节数的 `Result<Int, CompressError>`。所有解码器均接收 `input: &[Byte]`、正数 `max_output_bytes: Int` 与 `out: &mut List<Byte>`，并返回追加的已解码字节计数。

| 编解码器 | 方法 | 级别（默认值 / 越界回退） | 解码行为 |
| --- | --- | --- | --- |
| `Gzip` | `encode`、`decode`、`decode_single` | `0` 存储不压缩，`1..=9` 搜索深度（默认及回退为 `6`）。 | `decode` 读取 1 个及以上连续完整的 gzip 成员；`decode_single` 仅接受单个成员。校验头部 CRC16（若存在）、载荷 CRC-32 与 ISIZE。拒绝包括零填充在内的尾部多余字节。 |
| `Deflate` | `encode`、`decode` | `0` 存储不压缩，`1..=9` 搜索深度（默认及回退为 `6`）。 | 解码单个完整的原始 DEFLATE 流（存储块、固定哈夫曼块与动态哈夫曼块）；拒绝尾部多余字节。 |
| `Zlib` | `encode`、`decode` | `0` 存储不压缩，`1..=9` 搜索深度（默认及回退为 `6`）。 | 解码单个 zlib 流，校验 CMF/FLG 检查位与 Adler-32 尾部。预设字典流以 `DictionaryMismatch` 失败。 |
| `Brotli` | `encode`、`encode_with(input, level, window_bits, out)`、`decode` | `0..=11`（默认及回退为 `4`）；`window_bits` `10..=24`（默认及回退为 `22`）。 | 使用嵌入式静态字典解码单个完整的 RFC 7932 流；拒绝非零末尾填充比特及尾部多余字节。 |
| `Zstd` | `encode`、`decode`、`encode_with_dict`、`decode_with_dict` | `1..=22` 与快速负级别 `-131072..=-1`（默认值、`0` 及回退为 `3`）。 | 解码串联的标准帧与可跳过帧，校验声明的内容大小及 XXH64 校验和（若存在）。编码器每个压缩块至多写入一个匹配，且省略可选校验和。 |
| `Lz4` | `encode`、`decode`、`encode_raw`、`decode_raw` | `1..=12`（默认及回退为 `1`）。 | `encode` 写入带有块级与内容级 XXH32 校验和的独立 64 KiB 块。`decode` 读取标准帧与可跳过帧（含依赖块）；预设字典 ID 以 `DictionaryMismatch` 失败。`encode_raw`/`decode_raw` 在单个无帧块上操作。 |

### Zstandard 字典 {#zstandard-dictionaries}

`Zstd.encode_with_dict(input, dict, level, out)` 与 `Zstd.decode_with_dict(input, dict, max_output_bytes, out)` 接收经训练的 [RFC 8878 字典](https://www.rfc-editor.org/rfc/rfc8878.html#section-5)（携带魔数 `0xec30a437`、非零字典 ID、熵表与重复偏移量）或原始历史前缀：

- 训练字典将其 ID 嵌入帧头；缺失或不匹配的 ID 会产生 `CompressError.DictionaryMismatch`。
- 原始前缀不携带 ID；调用方必须在编码和解码时提供完全匹配的字节切片。

## 解压炸弹防护与事务性语义 {#decompression-bomb-protection-and-transactional-semantics}

每个解码器都强制执行三项安全不变式：

1. **强制正数上限：**`max_output_bytes <= 0` 会立即失败并返回 `CompressError.OutputTooLarge { limit: max_output_bytes }`。该上限约束跨所有串联成员或帧追加的总字节数。
2. **事务性输出：**解码器先在内部缓冲区暂存已解码字节，仅在所有分帧、校验和与尾部字节检查全部通过后才追加到 `out`。任何失败——即便发生在前一个成员成功之后的第二个成员上——都会使 `out` 中原有字节保持原样。
3. **历史隔离：**调用前 `out` 中已有的字节绝不会对 LZ77 反向引用可见。

:::caution{title="内存预算与分层限制"}
由于解码器在追加到 `out` 之前会暂存已解码输出，解码期间的峰值内存占用最高可达已解码载荷大小的两倍。请始终在解码前限制压缩输入大小、选择合理的 `max_output_bytes`，并且对于 `.tar.gz` 等压缩归档，在解压之后使用[严格 tar 读取器](/zh/docs/stdlib/archive#strict-complete-stream-reading)及其自身的 `TarReadLimits`。校验和（CRC-32、Adler-32、XXH32、XXH64）仅检测数据损坏；它们无法对不受信任的发送方进行身份认证。
:::

## 错误分类 {#error-taxonomy}

`CompressError` 实现了 `Display`、`Debug`、`PartialEq` 与 `Eq`：

| 变体 | 公开字段 / 载荷 | 返回时机 |
| --- | --- | --- |
| `CorruptInput` | `(Text)` | 错误魔数、无效头部/哈夫曼树/反向引用、数据截断、校验和不匹配、非零填充或尾部多余字节。 |
| `OutputTooLarge` | `{ public limit: Int }` | `max_output_bytes <= 0`、膨胀超出 `max_output_bytes` 或输出列表大小溢出。 |
| `DictionaryMismatch` | *（无）* | 缺失/不匹配的 Zstd 字典 ID，或 zlib / LZ4 流中设置了预设字典标志。 |
| `UnsupportedAlgorithm` | `(Algorithm)` | 为不可用算法声明的错误。 |
| `BufferTooSmall` | `{ public need: Int, public have: Int }` | 为固定输出存储空间不足声明的错误。 |
| `InvalidLevel` | `{ public algo: Algorithm, public level: Int }` | 为无效编码器压缩级别声明的错误。 |
| `IoFailure` | `(Text)` | I/O 错误或大小边界溢出（例如 `Zstd.encode` 大小检查）。 |

## 当前限制 {#current-limitations}

- **Brotli 原生 AOT 源码构建诊断：**在解释器下，`Brotli` 能干净地编解码参考流。通过 LLVM 后端编译 `core/compress/mod_brotli.vr` 中的 `br_compressed` 时可能会报告 `Unproven native array storage`；受影响的项目请使用 `verum run --tier interpret` 运行。
- **一次性缓冲 API：**尚未提供流式 `Read`/`Write` 包装适配器；编解码器在完整的内存切片与 `List<Byte>` 缓冲区上操作。

## 状态 {#status}

| 文件 | 状态 | 说明 |
| --- | --- | --- |
| `mod.vr` | **partial** | [core-tests/compress/mod](https://github.com/verum-lang/verum/tree/main/core-tests/compress/mod) — 覆盖 `Algorithm` 标记、不区分大小写解析与 `CompressError`。 |
| `mod_gzip.vr` | **stable** | [core-tests/compress/mod_gzip](https://github.com/verum-lang/verum/tree/main/core-tests/compress/mod_gzip) — 解释器下覆盖原始 DEFLATE、多成员 gzip、CRC/ISIZE 失败以及 zlib。 |
| `mod_lz4.vr` | **stable** | [core-tests/compress/mod_lz4](https://github.com/verum-lang/verum/tree/main/core-tests/compress/mod_lz4) — 解释器下覆盖原始块、带帧流、上限限制、损坏偏移与 XXH32 校验和。 |
| `mod_brotli.vr` | **stable** | [core-tests/compress/mod_brotli](https://github.com/verum-lang/verum/tree/main/core-tests/compress/mod_brotli) — 解释器下覆盖静态字典变换、块上下文、解码上限与畸形流。 |
| `mod_zstd.vr` | **stable** | [core-tests/compress/mod_zstd](https://github.com/verum-lang/verum/tree/main/core-tests/compress/mod_zstd) — 解释器下覆盖校验和、原始/训练字典、串联帧、Huffman/FSE 解码与上限限制。 |

## 另请参阅 {#see-also}

- [`core.archive`](/zh/docs/stdlib/archive) — 组合在 `core.compress` 之上的 tar 打包工具。
- [`core.encoding`](/zh/docs/stdlib/encoding) — JSON、Base64、hex 与变长整数编解码器。
- [`core.net`](/zh/docs/stdlib/net) — HTTP `Content-Encoding` 传输集成。
