---
sidebar_position: 5
title: archive
description: 创建 tar 归档、检查借用的条目视图，以及校验完整的有界归档流。
status: regression-only
locale: "zh"
canonicalId: "stdlib/archive"
canonicalSha256: "d864643dbbf15478"
slug: "/zh/docs/stdlib/archive"
---

# `core.archive` — 文件归档打包 {#core-archive-file-archive-packaging}

归档（archive）将多个具名条目组合进单个字节流中。压缩与此分离：`core.archive.tar` 负责读写 tar 字节流；而 `core.compress.mod_gzip.Gzip` 会在字节流送入 tar 读取器之前解码 gzip 字节。

请使用 `read_archive_strict` 对输入进行完整校验。它会在返回条目之前检查成帧格式（framing）和资源限制。在使用不受信任的归档之前，调用方仍必须校验路径、条目类型以及应用元数据。

## 创建并检查 tar 归档 {#create-and-inspect-a-tar-archive}

下面这个完整程序写入一个二进制文件条目，并使用显式限制将其读回。可在项目中通过 `verum run --tier interpret` 运行。

```verum
mount core.archive.tar.{
    TarEntry, TarReadLimits, entry_for_file, write_archive, read_archive_strict,
};

fn main() {
    let content: List<Byte> = [0_u8, 65_u8, 255_u8];
    let entries: List<TarEntry> = [entry_for_file("payload.bin", content, 0o644, 0)];
    let bytes = write_archive(&entries).unwrap();
    let limits = TarReadLimits {
        max_input_bytes: 4096, max_entries: 1, max_entry_bytes: 3,
        max_total_content_bytes: 3, max_extensions: 0,
        max_extension_bytes: 0, max_text_bytes: 64,
        max_trailing_padding_bytes: 0,
    };
    let decoded = read_archive_strict(bytes.as_slice(), &limits).unwrap();
    assert_eq(decoded.len(), 1);
    assert_eq(*decoded[0].path(), "payload.bin");
    assert_eq(decoded[0].content()[2], 255_u8);
    print("archive verified");
}
```

该示例仅验证解释器执行情况，并不代表原生 AOT 支持所有归档操作。

## 借用的条目视图 {#borrowed-entry-views}

`TarEntry` 将其字段私有存储。访问器借用所存储的值；读取路径、类型或载荷无需复制整个条目。

| 方法 | 返回类型 | 含义 |
|---|---|---|
| `path()` | `&Text` | 归档路径，使用 `/` 分隔符。 |
| `entry_type()` | `&EntryType` | 普通文件、目录、链接或其他 tar 类型。 |
| `content()` | `&List<Byte>` | 精确的二进制载荷。 |
| `mode()` | `Int` | POSIX 权限模式位。 |
| `mtime()` | `Int` | 以 Unix 秒表示的修改时间。 |

请将借用视图保持在其所属条目的生命周期内；若值必须比所属条目存活更久，请执行显式复制。通过检查 `EntryType.Symlink(target)` 和 `EntryType.Hardlink(target)` 可读取链接目标；链接不是普通文件。

## 构造函数与写入 {#constructors-and-writing}

以下函数位于 `core.archive.tar` 中，并返回 `TarEntry`：

| 构造函数 | 参数 |
|---|---|
| `entry_for_file` | `path: Text`, `content: List<Byte>`, `mode: Int`, `mtime: Int` |
| `entry_for_directory` | `path: Text`, `mode: Int`, `mtime: Int` |
| `entry_for_symlink` | `path: Text`, `target: Text`, `mtime: Int`；模式位默认为 `0o777`。 |
| `entry_for_symlink_with_mode` | `path: Text`, `target: Text`, `mode: Int`, `mtime: Int` |
| `entry_for_hardlink` | `path: Text`, `target: Text`, `mode: Int`, `mtime: Int` |

`write_archive(&List<TarEntry>)` 返回包含未压缩 tar 字节的 `Result<List<Byte>, TarError>`。它不会写入文件、压缩结果，也不授予解包提取条目的权限。若要用 gzip 封装 tar 字节，请将其连同压缩级别与输出缓冲区一并传给 [`Gzip.encode`](/zh/docs/stdlib/compress)。

## 严格的完整流读取 {#strict-complete-stream-reading}

`read_archive_strict(bytes: &[Byte], limits: &TarReadLimits)` 返回 `Result<List<TarEntry>, TarReadError>`。其受支持的配置包括：

- 精确的 USTAR 与 GNU 文件头，包括经过检查的非负八进制数与 GNU 二进制数字。
- 普通文件、目录、符号链接与硬链接。
- GNU 长路径（long-path）与长链接（long-link）扩展。
- 每个条目至多一个本地 PAX 头，支持 `path`、`linkpath`、`size`、`uid`、`gid`、`uname`、`gname` 与整数 `mtime` 字段。PAX `size` 控制紧随其后的条目的物理载荷与填充长度。

路径和文本元数据必须为 UTF-8 编码。读取器会拒绝扩展值中嵌入的 NUL 字节、重复或相互冲突的扩展、孤立扩展、全局 PAX、稀疏文件、设备文件、FIFO、未知的 PAX 键以及不受支持的类型标志。负值或小数形式的数值元数据会被拒绝。设置了符号位从而产生歧义的 GNU 二进制数字也会被拒绝。

每个载荷都必须具有完整的零填充。归档末尾必须以两个全零块结束；任何剩余输入都必须完全由有界的整块全零块组成。当后续条目或尾部字节校验失败时，不会返回部分条目列表。

### 资源限制 {#resource-limits}

`TarReadLimits` 的每个字段都是公开且必填的。所有限制均为非负整数；零表示禁止该资源。一个合法的空归档仍需要至少 1024 字节的输入以容纳其两个终止块。

| 字段 | 预算含义 |
|---|---|
| `max_input_bytes` | 未压缩 tar 输入的总字节数。 |
| `max_entries` | 返回的条目数（不含扩展头）。 |
| `max_entry_bytes` | 单个返回条目的载荷字节数。 |
| `max_total_content_bytes` | 所有返回条目的载荷总字节数。 |
| `max_extensions` | 扩展头的数量。 |
| `max_extension_bytes` | 扩展载荷的总字节数。 |
| `max_text_bytes` | 单个已解码文本字段的长度。 |
| `max_trailing_padding_bytes` | 必需结束块之后的零填充字节数。 |

超出限制会返回 `TarReadError.LimitExceeded(TarReadLimit)` 并标明超出预算的项。其他错误类型用于区分格式错误的文件头、填充、终止符、尾部数据与扩展记录。`TarReadError.Format(TarError)` 保留底层的文件头或数值错误；`TarReadError.InvalidLimits` 用于拒绝负值预算。

### 应用准入校验 {#application-admission}

严格的格式校验并不代表归档路径可安全提取。应用程序必须独立拒绝绝对路径、路径穿越、重复名称以及相互冲突的文件/目录路径，并决定是否允许链接。对于压缩输入，在解析前需要设置单独的解压膨胀限制。Cog 发布还要求校验和与清单一致；请参阅[源码归档](/zh/docs/tooling/cog-packages#source-archive)。

### 宽松读取器 {#permissive-reader}

`read_archive(bytes: &[Byte]) -> Result<List<TarEntry>, TarError>` 保留了其历史上的宽松行为。它不是准入校验器：它不要求严格的完整输入成帧，也不实现严格的 GNU 规范。`TarFormat.unpack` 使用该读取器；当需要严格契约时，请直接调用 `read_archive_strict`。

## 通用归档协议 {#universal-archive-protocol}

`core.archive.Archive` 定义了 `algorithm()`、`pack(&List<ArchiveEntry>)` 与 `unpack(&[Byte])`。打包返回归档字节，解包返回条目列表；两个操作均返回 `Result<…, ArchiveError>`。

`ArchiveEntry` 私有存储路径、POSIX 模式位、修改时间、类型与二进制载荷。`ArchiveEntryKind` 表示普通文件、目录、符号链接与硬链接。父模块中的 `entry_for_file`、`entry_for_directory` 与 `entry_for_symlink` 用于构造通用条目；`core.archive.tar` 中的同名函数则构造特定于格式的条目，且父模块也以 `tar_` 前缀重导出了这些构造函数。

### TarEntry ↔ ArchiveEntry 适配器 {#tarentry-archiveentry-adapters}

| 函数 | 返回结果 |
|---|---|
| `tar_entry_to_universal(&TarEntry)` | `Result<ArchiveEntry, ArchiveError>` |
| `universal_to_tar_entry(&ArchiveEntry)` | `TarEntry` |

这些转换使用公开的借用视图和构造函数。它们保留路径、模式位、修改时间、二进制内容以及受支持的链接目标。不受支持的 tar 类型会返回 `ArchiveError.InvalidEntry`，绝不会被重新标记为普通文件。`TarFormat.unpack` 会传播该失败，而不会返回部分通用条目列表。

通用模型不包含 UID、GID 或所有者名称字段。这些字段在转换时会丢失；反向转换则会使用 tar 构造函数的默认所有者值。当特定于格式的所有权元数据很重要时，请直接使用 `TarEntry`。

### 算法分发 {#algorithm-dispatch}

`tar_format() -> TarFormat` 构造具体的 tar 适配器。已声明的 `adapter_for(ArchiveAlgorithm)` 返回 `Result<Heap<dyn Archive>, ArchiveError>`；其泛型的堆对象到协议转换并未在具体适配器示例中得到验证，且可能无法通过严格的源码检查。当该工厂函数被拒绝时，请直接使用具体适配器。

| 算法 | 标签 | 扩展名 | 适配器 |
|---|---|---|---|
| `Tar` | `tar` | `tar` | `TarFormat` |
| `Zip` | `zip` | `zip`, `jar` | 未实现。 |
| `Ar` | `ar` | `a`, `ar` | 未实现。 |
| `Cpio` | `cpio` | `cpio` | 未实现。 |

`archive_algorithm_tag` 和 `archive_algorithm_extensions` 接收 `&ArchiveAlgorithm`；它们无需检查字节即可识别所选格式。不可用的适配器会返回 `ArchiveError.UnsupportedAlgorithm(ArchiveAlgorithm)`。格式错误使用 `ArchiveError.Format(Text)`；不受支持的条目使用 `ArchiveError.InvalidEntry(Text)`。

## 实现参考 {#implementation-references}

- [Tar 源码与公开 API](https://github.com/verum-lang/verum/blob/main/core/archive/tar.vr)
- [通用归档适配器](https://github.com/verum-lang/verum/blob/main/core/archive/mod.vr)
- [可执行归档控制测试](https://github.com/verum-lang/verum/tree/main/core-tests/archive/tar)
