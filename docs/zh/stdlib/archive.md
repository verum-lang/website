---
sidebar_position: 5
title: "archive（文件归档打包）"
description: "创建与校验 USTAR/GNU/PAX tar 归档（core.archive.tar），检查 ArchiveEntry 与 TarEntry 视图，强制执行有界严格读取，并与 core.compress 组合使用。"
status: partial
status_detail: "USTAR/GNU/PAX tar 写入、严格有界读取、通用 Archive/TarFormat 往返以及 gzip 流水线组合已在 core-tests/archive/{tar,mod} 下获得解释器覆盖；原生 AOT 一致性与 zip/ar/cpio 格式仍在跟踪中。"
locale: "zh"
canonicalId: "stdlib/archive"
canonicalSha256: "8e784b7f56b96964"
slug: "/zh/docs/stdlib/archive"
---

# `core.archive` — 文件归档打包 {#core-archive-file-archive-packaging}

`core.archive` 在 **Ring 4（language-services）**提供多文件归档打包功能。它将打包（`List<Entry> -> List<Byte>`）与字节流压缩（[`core.compress`](/zh/docs/stdlib/compress)）分离：`core.archive.tar` 读写未压缩的 tar 流，调用方显式地包装或解包 gzip 或 zstd 层。

读取不受信任的归档时，请始终结合显式的 `TarReadLimits` 使用 `core.archive.tar.read_archive_strict`。它会在返回任何条目之前校验完整的成帧格式、数值边界、扩展字段以及零填充。

## 模块布局 {#module-layout}

| 模块 | 导出内容 |
| --- | --- |
| `core.archive` | `public module tar`、`Archive` 协议、`ArchiveEntry`（及其 getter）、`ArchiveEntryKind`、`ArchiveAlgorithm`、`ArchiveError`、`TarFormat`、`tar_format`、`adapter_for`、`tar_entry_to_universal`、`universal_to_tar_entry`、`archive_algorithm_tag`、`archive_algorithm_extensions`、通用构造函数（`entry_for_file`、`entry_for_directory`、`entry_for_symlink`）、无前缀的 `TarEntry`/`EntryType`/`TarError`/`TarReadLimits`/`TarReadLimit`/`TarReadError` 重导出，以及来自 `core.archive.tar` 的 `tar_` 前缀函数重导出（`tar_read_archive`、`tar_read_archive_strict`、`tar_write_archive` 及条目构建器）。 |
| `core.archive.tar` | `TarEntry`（及其 getter）、`EntryType`、`entry_type_byte`、`TarError`、`TarReadLimits`、`TarReadLimit`、`TarReadError`、`read_archive_strict`、`read_archive`、`write_archive`、`entry_for_file`、`entry_for_directory`、`entry_for_symlink`、`entry_for_symlink_with_mode`、`entry_for_hardlink`。 |

## 选择归档 API {#choosing-an-archive-api}

| 需求 | API | 安全 / 边界说明 |
| --- | --- | --- |
| 读取不受信任或外部提供的 tar 归档 | `read_archive_strict(bytes, &limits)` | 在返回任何条目之前强制执行显式 `TarReadLimits`（输入字节、条目数、内容、PAX 扩展、尾部填充） |
| 读取受信任的内部 tar 缓冲区 | `read_archive(bytes)` | 便捷解码器，不包含自定义资源预算调优 |
| 写入可移植的 tar 归档（含长路径） | `write_archive(&entries)` | 输出带有两个终止零块的 USTAR 头部；当路径超过 155 + 100 字节时自动前置 PAX 头部 |
| 生成或解包 `.tar.gz` / `.tar.zst` 包 | `core.archive.tar` + [`core.compress`](/zh/docs/stdlib/compress)（`Gzip` / `Zstd`） | 务必先限制解压输出大小（`Gzip.decode_single` / `Zstd.decode`），再将解压后的字节传入 `read_archive_strict` |
| 编写格式无关的归档流水线 | `Archive` 协议 + `TarFormat` / `adapter_for` | 使用通用的 `ArchiveEntry`、`ArchiveEntryKind` 与 `ArchiveAlgorithm` 抽象 |

## 快速开始：创建并严格校验 tar 归档 {#quick-start}

下面这个完整程序构建包含一个二进制条目的 tar 归档，并使用显式 `TarReadLimits` 对其进行校验（通过 `verum run --tier interpret` 运行）：

```verum
mount core.archive.tar.{
    TarEntry, TarReadLimits, entry_for_file, read_archive_strict, write_archive,
};

fn main() {
    let content: List<Byte> = [0_u8, 65_u8, 255_u8];
    let entries: List<TarEntry> = [entry_for_file("payload.bin", content, 0o644, 0)];
    let bytes = write_archive(&entries).unwrap();

    let limits = TarReadLimits {
        max_input_bytes: 4096,
        max_entries: 1,
        max_entry_bytes: 3,
        max_total_content_bytes: 3,
        max_extensions: 0,
        max_extension_bytes: 0,
        max_text_bytes: 64,
        max_trailing_padding_bytes: 0,
    };
    let decoded = read_archive_strict(bytes.as_slice(), &limits).unwrap();
    assert_eq(decoded.len(), 1);
    assert_eq(*decoded[0].path(), "payload.bin");
    assert_eq(decoded[0].content()[2], 255_u8);
    print("archive verified");
}
```

## 将 `core.archive` 与 `core.compress` 组合（`.tar.gz` / `.tar.zst`） {#composing-core-archive-with-core-compress-tar-gz-tar-zst}

`core.archive` 刻意使压缩保持正交。若要生成并安全地解包 `.tar.gz` 包，请在写入时使用 `core.compress.mod_gzip.Gzip.encode` 对 tar 字节进行编码，并在读取时先使用有界的 `Gzip.decode_single` 解码，再将解压后的字节传给 `read_archive_strict`：

```verum
mount core.archive.tar.{
    TarEntry, TarReadError, TarReadLimits, entry_for_file,
    read_archive_strict, write_archive,
};
mount core.compress.mod_gzip.Gzip;

fn pack_tar_gz(entries: &List<TarEntry>) -> List<Byte> {
    let tar_bytes = write_archive(entries).unwrap();
    let mut gz_out: List<Byte> = List.new();
    let _ = Gzip.encode(tar_bytes.as_slice(), 6, &mut gz_out).unwrap();
    gz_out
}

fn unpack_tar_gz(
    gz_bytes: &[Byte],
    max_uncompressed: Int,
    limits: &TarReadLimits,
) -> Result<List<TarEntry>, TarReadError> {
    let mut tar_bytes: List<Byte> = List.new();
    let _ = Gzip.decode_single(gz_bytes, max_uncompressed, &mut tar_bytes).unwrap();
    read_archive_strict(tar_bytes.as_slice(), limits)
}
```

将 `Gzip.encode` / `Gzip.decode_single` 替换为 `core.compress.mod_zstd.Zstd.encode` / `Zstd.decode`，即可按照相同的两阶段有界纪律生成并校验 `.tar.zst` 包。

## `core.archive.tar` — Tar 条目、类型与写入 {#core-archive-tar-tar-entries-types-and-writing}

### `TarEntry` 字段与借用视图 {#tarentry-borrowed-views}

`TarEntry` 的全部十个字段（`public path: Text`、`public mode: Int`、`public uid: Maybe<Int>`、`public gid: Maybe<Int>`、`public uname: Text`、`public gname: Text`、`public mtime: Int`、`public entry_type: EntryType`、`public content: List<Byte>`、`public size: Int`）均为 `public`，同时 `TarEntry` 还提供借用视图方法，使调用方能够通过引用检查路径、类型与二进制载荷而无需复制：

| 方法 | 返回类型 | 含义 |
| --- | --- | --- |
| `path()` | `&Text` | 使用 `/` 分隔符的归档路径（未经校验；调用方在解压到磁盘前必须进行规范化/筛选）。 |
| `entry_type()` | `&EntryType` | 普通文件、目录、符号链接/硬链接（携带目标 `&Text`）或特殊 tar 类型。 |
| `content()` | `&List<Byte>` | 精确的二进制载荷（仅普通文件非空）。 |
| `mode()` | `Int` | POSIX 权限位（例如 `0o644` 或 `0o755`）。 |
| `mtime()` | `Int` | 以 Unix 秒表示的修改时间。 |

### `EntryType` 与构造函数 {#entrytype-and-constructors}

`EntryType` 包含九个变体（`RegularFile`、`Directory`、`Symlink(Text)`、`Hardlink(Text)`、`CharDevice`、`BlockDevice`、`Fifo`、`PaxExtendedHeader`、`PaxGlobalHeader`），通过 `entry_type_byte(&EntryType) -> Byte` 映射到规范的 USTAR typeflag ASCII 字节（`'0'`、`'5'`、`'2'`、`'1'`、`'3'`、`'4'`、`'6'`、`'x'`、`'g'`）。

| 构造函数（`core.archive.tar`） | 签名 | 说明 |
| --- | --- | --- |
| `entry_for_file` | `(path: Text, content: List<Byte>, mode: Int, mtime: Int) -> TarEntry` | 普通文件；设置 `size = content.len()`、`uid/gid = Some(0)`。 |
| `entry_for_directory` | `(path: Text, mode: Int, mtime: Int) -> TarEntry` | 内容为空的目录条目。 |
| `entry_for_symlink` | `(path: Text, target: Text, mtime: Int) -> TarEntry` | 使用常规 `0o777` 权限位的符号链接。 |
| `entry_for_symlink_with_mode` | `(path: Text, target: Text, mode: Int, mtime: Int) -> TarEntry` | 保留显式 POSIX 权限位的符号链接。 |
| `entry_for_hardlink` | `(path: Text, target: Text, mode: Int, mtime: Int) -> TarEntry` | 在不访问文件系统的情况下存储 `target` 的硬链接。 |

`write_archive(entries: &List<TarEntry>) -> Result<List<Byte>, TarError>` 输出带有两个终止用 512 字节零块的 USTAR 头部。对于无法按 `/` 边界拆分为 155 字节前缀和 100 字节名称的路径，会自动在其前方插入携带 `path` 的局部 PAX 扩展头。

`TarError`（9 个变体，实现 `Display`、`Debug`、`Clone`、`PartialEq` 与 `Eq`）：`TruncatedArchive`、`BadMagic`、`InvalidNumeric(Text)`、`InvalidChecksum`、`UnsupportedTypeflag(Byte)`、`NameTooLong`、`PaxParseError(Text)`、`InvalidUtf8`、`UnexpectedEof`。

## 严格完整流读取 {#strict-complete-stream-reading}

`read_archive_strict(bytes: &[Byte], limits: &TarReadLimits) -> Result<List<TarEntry>, TarReadError>` 在返回任何条目之前，依据显式配置文件和资源预算对整个未压缩的 tar 缓冲区进行校验。

**接受的配置范围：**

- 精确的 USTAR（`"ustar\000"`）与 GNU（`"ustar  \0"`）512 字节头部，带有经过校验的校验和以及非负八进制或 GNU 二进制数值字段。
- 普通文件（`'0'` / NUL）、目录（`'5'`）、硬链接（`'1'`）以及符号链接（`'2'`）。
- GNU 长路径（`'L'`）与长链接（`'K'`）扩展（必须以单个 NUL 结尾且不包含内嵌 NUL）。
- 每个条目最多一个局部 PAX 头（`'x'`），仅限 `path`、`linkpath`、`size`、`uid`、`gid`、`uname`、`gname` 以及整数 `mtime`。PAX 的 `size` 控制条目的载荷与填充，绝不控制扩展头自身的主体。

**拒绝的输入：**

- 全局 PAX（`'g'`）、稀疏文件、字符/块设备、FIFO、未知 typeflag 以及未知 PAX 键。
- 非 UTF-8 文本、扩展中的内嵌 NUL、重复或冲突的 GNU/PAX 覆盖、孤立扩展、带有非零载荷的非文件条目、负数或小数数值，以及设置了符号位的 GNU 二进制字段。
- 非零载荷填充、缺失或孤立的零终止块，以及非零或未按块对齐的尾部数据。

### `TarReadLimits`、`TarReadLimit` 与 `TarReadError` {#tarreadlimits-tarreadlimit-and-tarreaderror}

`TarReadLimits` 的每个字段都是公开的且必须非负（`0` 表示禁止该资源；即便是有效的空归档，也需要为两个零终止块设置 `max_input_bytes >= 1024`）。`TarReadLimits` 实现了 `Default`（64 MiB 输入/总内容、10,000 条目/扩展、单条目 16 MiB、扩展字节 1 MiB、文本 4 KiB、尾部填充 10 KiB）、`Clone`、`PartialEq`、`Eq` 与 `Debug`：

| `TarReadLimits` 字段 | 对应的 `TarReadLimit` 变体 | 控制的预算 |
| --- | --- | --- |
| `max_input_bytes` | `InputBytes` | 未压缩输入缓冲区的总字节长度。 |
| `max_entries` | `EntryCount` | 返回的条目数（不含扩展头）。 |
| `max_entry_bytes` | `EntryBytes` | 单个返回条目的载荷大小。 |
| `max_total_content_bytes` | `TotalContentBytes` | 所有返回条目的总载荷字节数。 |
| `max_extensions` | `ExtensionCount` | PAX / GNU 扩展头的数量。 |
| `max_extension_bytes` | `ExtensionBytes` | 所有扩展头的总载荷字节数。 |
| `max_text_bytes` | `TextBytes` | 任何已解码路径、链接目标或所有者字符串的字节长度。 |
| `max_trailing_padding_bytes` | `TrailingPaddingBytes` | 两个必需结束块之后允许的完整零块字节数。 |

`TarReadLimit` 实现了 `Clone`、`PartialEq` 与 `Eq`。`TarReadError`（11 个变体，实现 `Display`、`Debug`、`Clone`、`PartialEq` 与 `Eq`）：`Format(TarError)`、`InvalidLimits`、`LimitExceeded(TarReadLimit)`、`InvalidPadding`、`MissingTerminator`、`InvalidTerminator`、`TrailingData`、`InvalidExtension(Text)`、`ConflictingExtension(Text)`、`OrphanExtension`、`UnsupportedPaxKey(Text)`。

### 应用准入与宽松读取器 {#application-admission-and-the-permissive-reader}

:::caution{title="严格的格式校验不等同于解压安全"}
`read_archive_strict` 仅校验线协议成帧格式与资源上限。在将不受信任的归档解压到磁盘之前，应用程序必须独立拒绝绝对路径、`..` 遍历组件、重复或冲突的文件/目录路径以及不期望的符号链接或硬链接，并在 tar 解析之前限制压缩膨胀。关于 Cog 发布检查，请参见[源码归档](/zh/docs/tooling/cog-packages#source-archive)。
:::

`read_archive(bytes: &[Byte]) -> Result<List<TarEntry>, TarError>` 保留了传统的宽松成帧行为（容忍缺失的结束块和无资源上限的全局 PAX 头）。`TarFormat.unpack` 委托给 `read_archive`；凡是需要严格准入校验的场景，请直接调用 `read_archive_strict`。

## 通用 `Archive` 协议与 `ArchiveEntry` {#universal-archive-protocol-and-archiveentry}

`core.archive` 基于 `ArchiveEntry` 和 `Archive` 协议定义了一个格式无关层：

```verum
public type Archive is protocol {
    fn algorithm(&self) -> ArchiveAlgorithm;
    fn pack(&self, entries: &List<ArchiveEntry>) -> Result<List<Byte>, ArchiveError>;
    fn unpack(&self, bytes: &[Byte]) -> Result<List<ArchiveEntry>, ArchiveError>;
};
```

### `ArchiveEntry` 访问器与构造函数 {#archiveentry-accessors-and-constructors}

`ArchiveEntry` 将字段设为私有，并暴露五个只读访问器：

| 方法 | 返回类型 | 含义 |
| --- | --- | --- |
| `path()` | `&Text` | 归档内的条目路径。 |
| `mode()` | `Int` | POSIX 权限位（例如 `0o644`）。 |
| `mtime()` | `Int` | 以 Unix 秒表示的修改时间（未设置时为 `0`）。 |
| `kind()` | `&ArchiveEntryKind` | `ArchiveRegularFile`、`ArchiveDirectory`、`ArchiveSymlink(Text)` 或 `ArchiveHardlink(Text)`。 |
| `content()` | `&List<Byte>` | 文件载荷字节（普通文件非空）。 |

使用 `core.archive.{entry_for_file, entry_for_directory, entry_for_symlink}` 构造通用条目（根模块还将 tar 专用构造函数重新导出为 `tar_entry_for_file`、`tar_entry_for_directory`、`tar_entry_for_symlink`、`tar_entry_for_symlink_with_mode`、`tar_entry_for_hardlink`、`tar_read_archive` 与 `tar_write_archive`）。

### 通用 `Archive` 实战示例 {#universal-archive-worked-example}

```verum
mount core.archive.{
    Archive, ArchiveEntry, ArchiveEntryKind, ArchiveError,
    entry_for_directory, entry_for_file, tar_format,
};

fn roundtrip_universal() -> Result<(), ArchiveError> {
    let entries: List<ArchiveEntry> = [
        entry_for_directory("src", 0o755, 0),
        entry_for_file("src/main.vr", "fn main() {}".as_bytes().to_list(), 0o644, 0),
    ];

    let fmt = tar_format();
    let archive_bytes = fmt.pack(&entries)?;
    let decoded = fmt.unpack(archive_bytes.as_slice())?;

    assert_eq(decoded.len(), 2);
    assert_eq(*decoded[0].path(), "src");
    assert_eq(decoded[0].mode(), 0o755);
    assert(decoded[0].kind() is ArchiveEntryKind.ArchiveDirectory);
    assert_eq(*decoded[1].path(), "src/main.vr");
    assert_eq(decoded[1].mtime(), 0);
    assert(!decoded[1].content().is_empty());
    Result.Ok(())
}
```

### `TarEntry` ↔ `ArchiveEntry` 转换 {#tarentry-archiveentry-conversion}

| 函数 | 签名 | 说明 |
| --- | --- | --- |
| `tar_entry_to_universal` | `fn tar_entry_to_universal(t: &TarEntry) -> Result<ArchiveEntry, ArchiveError>` | 保留路径、权限位、修改时间、内容与受支持的链接目标。以 `ArchiveError.InvalidEntry` 拒绝设备、FIFO 和 PAX 类型。丢弃 `uid`、`gid`、`uname` 与 `gname`。 |
| `universal_to_tar_entry` | `fn universal_to_tar_entry(e: &ArchiveEntry) -> TarEntry` | 使用默认所有者元数据（`uid/gid = Some(0)`，空的 `uname`/`gname`）重建 `TarEntry`。 |

### 算法分派 {#algorithm-dispatch}

`tar_format() -> TarFormat` 构造实现 `Archive` 的具体 tar 适配器。`adapter_for(a: ArchiveAlgorithm) -> Result<Heap<dyn Archive>, ArchiveError>` 对尚未实现的格式返回 `ArchiveError.UnsupportedAlgorithm`；注意动态 `Heap<dyn Archive>` 强制转换可能无法通过严格源码检查，因此建议直接使用 `tar_format()`。

| `ArchiveAlgorithm` | `archive_algorithm_tag` | `archive_algorithm_extensions` | 具体适配器 |
| --- | --- | --- | --- |
| `Tar` | `"tar"` | `["tar"]` | `TarFormat` |
| `Zip` | `"zip"` | `["zip", "jar"]` | 未实现（`UnsupportedAlgorithm`） |
| `Ar` | `"ar"` | `["a", "ar"]` | 未实现（`UnsupportedAlgorithm`） |
| `Cpio` | `"cpio"` | `["cpio"]` | 未实现（`UnsupportedAlgorithm`） |

`ArchiveEntry`、`ArchiveEntryKind`、`ArchiveAlgorithm` 与 `ArchiveError` 均实现了 `Clone`、`PartialEq` 与 `Eq`；`TarFormat` 实现了 `Default`、`Clone` 与 `Debug`。`ArchiveError` 还实现了 `Display` 与 `Debug`：`Format(Text)`、`UnsupportedAlgorithm(ArchiveAlgorithm)`、`InvalidEntry(Text)`。

## 状态 {#status}

| 文件 | 状态 | 说明 |
| --- | --- | --- |
| `mod.vr` | **partial** | [core-tests/archive/mod](https://github.com/verum-lang/verum/tree/main/core-tests/archive/mod) — 通用 `Archive` 协议、`TarFormat`、`ArchiveEntry`、格式转换、`TarReadLimits.default()` 与 `.tar.gz` 组合已在解释器下获得覆盖。 |
| `tar.vr` | **partial** | [core-tests/archive/tar](https://github.com/verum-lang/verum/tree/main/core-tests/archive/tar) — USTAR/GNU/PAX 写入器、严格有界读取器、条目视图与错误分类已在解释器下获得覆盖。 |

## 另见 {#see-also}

- [`core.compress`](/zh/docs/stdlib/compress) — 围绕归档流组合使用的 gzip、Brotli、Zstd 与 LZ4 编解码器。
- [`core.encoding`](/zh/docs/stdlib/encoding) — 结构化数据序列化格式。
- [`core.io`](/zh/docs/stdlib/io) — 字节流 I/O 原语。
- [Cog 源码归档](/zh/docs/tooling/cog-packages#source-archive) — 包归档布局与清单检查。
