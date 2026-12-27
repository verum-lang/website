---
title: 文件 I/O
description: 同步与异步地读取、写入、流式处理、查看元数据以及遍历文件。
locale: "zh"
canonicalId: "cookbook/file-io"
canonicalSha256: "0b93d94d240b426c"
slug: "/zh/docs/cookbook/file-io"
---

# 文件 I/O {#file-i-o}

Verum 将文件操作划分为 `core.io` 下的两个配套模块：

- `core.io.file`（`File`、`OpenOptions`、`AsyncFile`，以及 `read`、`read_to_string`、`write`、`write_bytes`、`read_async`、`read_to_string_async`、`write_async`、`write_bytes_async` 等便捷函数）以 `&Text` 形式接收路径。
- `core.io.fs`（`read`、`read_to_string`、`write`、`write_str`、`copy`、`rename`、`remove_file`、`remove_dir`、`remove_dir_all`、`read_dir`、`walk_dir`、`metadata`、`symlink`、`symlink_metadata`、`read_link`、`set_permissions`）以 `&Path` 形式接收路径。

完整 API 参考请参阅 [`stdlib/io`](/zh/docs/stdlib/io)。

## 快速开始 {#quick-start}

使用 `core.io.file.write` 写入 UTF-8 文本，通过 `read_to_string` 读回并校验内容，然后通过 `core.io.fs.remove_file` 删除临时文件：

```verum
mount core.io.file.{read_to_string, write};
mount core.io.fs.{remove_file};
mount core.io.path.{Path};

fn main() {
    let path = "/tmp/verum_cookbook_file_io_demo.txt";
    let payload = "alpha\nbeta\ngamma\n";
    write(&path, &payload).unwrap();

    let loaded = read_to_string(&path).unwrap();
    assert_eq(loaded, payload);
    assert(loaded.contains(&"beta"));

    let _ = remove_file(&Path.from_str(&path));
    print("file-io ok");
}
```

## 逐行读取文件 {#read-a-file-line-by-line}

```verum
mount core.io.file.File;
mount core.io.buffer.BufReader;
mount core.io.IoResult;

fn count_errors(path: &Text) -> IoResult<Int> {
    let file = File.open(path)?;
    let mut reader = BufReader.new(file);
    let mut count = 0;
    for line in reader.lines() {
        let line = line?;                                 // IoResult<Text>
        if line.starts_with("ERROR") { count += 1; }
    }
    Result.Ok(count)
}
```

:::caution{title="已知限制 — AOT 下的 BufReader.lines()"}
解释器可以正常读取每一行，而 AOT 二进制文件在迭代 `reader.lines()` 时会在首次迭代于 `BufReader.read_until` 内部发生故障。面向行的 `BufReader.lines()` 迭代目前仅支持解释器模式。先调用 `fs.read_to_string` 再调用 `Text.lines()` 在两个层级下均可正常工作，而 `reader.next_line()` 也可以避开 `BufRead.read_until` 的切片迭代路径。
:::

`BufReader.new(file)` 默认用 8 KiB 缓冲区包装读取器；对于大型顺序读取工作负载，可预先分配更大的缓冲区：

```verum
mount core.io.file.File;
mount core.io.buffer.BufReader;
mount core.io.IoResult;

fn open_large_reader(path: &Text) -> IoResult<BufReader<File>> {
    let file = File.open(path)?;
    Result.Ok(BufReader.with_capacity(64 * 1024, file))
}
```

## 一次性读取整个文件 {#read-the-whole-file-at-once}

当文件可以轻松装入内存时，可使用 `core.io.fs`（接收 `&Path`）或 `core.io.file`（接收 `&Text`）中的一次性辅助函数：

```verum
mount core.io.fs;
mount core.io.path.Path;
mount core.io.IoResult;

fn read_all_forms(path: &Path) -> IoResult<List<Text>> {
    // 字节：
    let _bytes: List<Byte> = fs.read(path)?;

    // 文本（校验 UTF-8 — 若无效则返回 InvalidData）：
    let text: Text = fs.read_to_string(path)?;

    // 行 — 立即物化为列表：
    let lines: List<Text> = text.lines().collect();
    Result.Ok(lines)
}
```

对于大于可用内存的文件，应使用 `BufReader` 按块流式读取，而非将整个文件加载到内存中。

## 写入文件 {#write-a-file}

```verum
mount core.io.file.File;
mount core.io.buffer.BufWriter;
mount core.io.IoResult;

fn write_lines(path: &Text, records: &List<Text>) -> IoResult<()> {
    let mut w = BufWriter.new(File.create(path)?);
    for record in records {
        w.write_all(record.as_bytes())?;
        w.write_all(b"\n")?;
    }
    w.flush()?;                                         // 显式刷新
    Result.Ok(())
}
```

### 原子写入 {#atomic-writes}

如果在 `File.create` 与 `flush` 之间发生崩溃，磁盘上会留下残缺文件。对于关键数据，应先写入同级临时文件，刷新并同步到磁盘，再重命名替换到位——POSIX 保证同一文件系统内的重命名是原子操作：

```verum
mount core.io.fs;
mount core.io.file.File;
mount core.io.buffer.BufWriter;
mount core.io.path.Path;
mount core.io.IoResult;

fn write_atomic(path: &Path, contents: &[Byte]) -> IoResult<()> {
    let tmp = path.with_extension(&"tmp");
    let tmp_text = tmp.to_text();
    {
        let mut w = BufWriter.new(File.create(&tmp_text)?);
        w.write_all(contents)?;
        w.flush()?;                                     // 缓冲区 -> File
        w.get_ref().sync_data()?;                       // File -> 磁盘
    }
    fs.rename(&tmp.as_path(), path)?;                   // 原子操作
    Result.Ok(())
}
```

`sync_data` 会请求操作系统将文件数据刷新到持久存储；若没有它，在 `flush` 返回后，字节数据可能仍仅停留在操作系统页缓存中。

## 追加写入文件 {#append-to-a-file}

```verum
mount core.io.file.File;
mount core.io.IoResult;

fn append_line(path: &Text, line: &Text) -> IoResult<()> {
    let mut f = File.options()
        .append(true)
        .create(true)
        .open(path)?;
    f.write_all(line.as_bytes())
}
```

## 常见陷阱 — 忘记刷新缓冲区 {#pitfall-forgetting-to-flush}

`BufWriter` 的 `Drop` 实现会尽最大努力执行刷新，但会丢弃任何 I/O 错误（`let _ = self.flush_buf()`）。对于关键写入，务必在写入器离开作用域前显式调用 `.flush()?` 以使错误向上传播：

```verum
mount core.io.file.File;
mount core.io.buffer.BufWriter;
mount core.io.IoResult;

fn write_checked(path: &Text, data: &[Byte]) -> IoResult<()> {
    let mut w = BufWriter.new(File.create(path)?);
    w.write_all(data)?;
    w.flush()?;                                         // 传播错误
    Result.Ok(())
}
```

## 复制、重命名与删除 {#copy-rename-remove}

```verum
mount core.io.fs;
mount core.io.path.Path;
mount core.io.IoResult;

fn manage_files(src: &Path, dst: &Path, dir: &Path) -> IoResult<()> {
    let _copied_bytes = fs.copy(src, dst)?;
    fs.rename(src, dst)?;                               // 在同一文件系统内原子执行
    fs.remove_file(dst)?;
    fs.remove_dir(dir)?;                                // 若目录非空则失败
    fs.remove_dir_all(dir)?;                            // 递归删除
    Result.Ok(())
}
```

## 列出目录内容 {#list-a-directory}

```verum
mount core.io.fs;
mount core.io.path.Path;
mount core.io.IoResult;

fn list_dir(path: &Path) -> IoResult<()> {
    for entry in fs.read_dir(path)? {
        let entry = entry?;                             // IoResult<DirEntry>
        print(f"{entry.path()}  {entry.metadata()?.len()}B");
    }
    Result.Ok(())
}
```

`read_dir` 返回流式 `ReadDir` 迭代器，而不是一次性物化为 `List`。调用 `entry.path()` 获取其 `Path`，`entry.file_name()` 获取 `&Text`，`entry.file_type()` 获取 `FileType`，`entry.metadata()?` 获取 `Metadata`。

### 递归遍历 {#recursive-walk}

```verum
mount core.io.fs;
mount core.io.path.Path;
mount core.io.IoResult;

fn count_regular_files(path: &Path) -> IoResult<Int> {
    let mut count = 0;
    for entry in fs.walk_dir(path)? {
        let entry = entry?;
        if entry.file_type().is_file() {
            count += 1;
        }
    }
    Result.Ok(count)
}
```

`DirEntry.file_type()` 直接返回 `FileType`（而非 `IoResult`）。

## 文件元数据 {#file-metadata}

```verum
mount core.io.fs;
mount core.io.path.Path;
mount core.io.IoResult;

fn inspect_file(path: &Path) -> IoResult<()> {
    let md = fs.metadata(path)?;
    // `modified_secs` / `accessed_secs` / `created_secs` 返回以 Unix 秒数表示的 `Int`。
    // `permissions()` 返回 `Permissions`；调用 `.mode()` 获取数值模式位。
    print(f"size={md.len()} modified={md.modified_secs()} mode={md.permissions().mode():o}");

    let t = md.file_type();
    if t.is_file()    { print("regular file"); }
    if t.is_dir()     { print("directory"); }
    if t.is_symlink() { print("symlink"); }
    Result.Ok(())
}
```

## 符号链接 {#symbolic-links}

```verum
mount core.io.fs;
mount core.io.path.{Path, PathBuf};
mount core.io.IoResult;

fn inspect_symlink(target: &Path, link_path: &Path) -> IoResult<PathBuf> {
    fs.symlink(target, link_path)?;                     // 创建符号链接
    let _meta = fs.symlink_metadata(link_path)?;        // 不跟随链接
    fs.read_link(link_path)                             // 返回 IoResult<PathBuf>
}
```

## 权限 {#permissions}

```verum
mount core.io.fs;
mount core.io.fs.Permissions;
mount core.io.path.Path;
mount core.io.IoResult;

fn make_executable(path: &Path) -> IoResult<()> {
    // 通过 `Permissions.from_mode(mode)` 构造 `Permissions`。
    fs.set_permissions(path, Permissions.from_mode(0o644))?;

    // 读取当前 mode，设置可执行位，再写回：
    let mode = fs.metadata(path)?.permissions().mode();
    fs.set_permissions(path, Permissions.from_mode(mode | 0o111))
}
```

## 内存映射文件 {#memory-mapped-files}

:::caution{title="暂不可用"}
`core.io` 不包含内存映射模块（不存在 `core.io.mmap`、`Mmap` 与 `MmapMut`）。若要在不一次性加载全部内容的前提下扫描大文件，请通过 `BufReader` 读取固定大小的块：

```verum
mount core.io.file.File;
mount core.io.buffer.BufReader;
mount core.io.IoResult;

fn scan_chunks(path: &Text) -> IoResult<Int> {
    let file = File.open(path)?;
    let mut reader = BufReader.with_capacity(64 * 1024, file);
    let mut chunk: [Byte; 4096] = [0; 4096];
    let mut total = 0;
    loop {
        // 向 `read` 传入字节子切片 `&mut chunk[..]`。
        let n = reader.read(&mut chunk[..])?;
        if n == 0 { break; }
        total += n;
    }
    Result.Ok(total)
}
```
:::

## 异步 I/O {#async-i-o}

`core.io.file` 提供了专用句柄类型 `AsyncFile` 以及四个一次性异步自由函数（`read_to_string_async`、`read_async`、`write_async`、`write_bytes_async`），它们全部接收 `&Text` 路径：

```verum
mount core.io.file.{AsyncFile, File};
mount core.io.buffer.BufReader;
mount core.io.IoResult;

async fn read_whole_async(path: &Text) -> IoResult<Text> {
    let mut file = AsyncFile.open(path).await?;
    let mut content = Text.new();
    file.read_to_string(&mut content).await?;
    Result.Ok(content)
}

async fn count_errors_async(path: &Text) -> IoResult<Int> {
    // `BufReader<R: Read>` 包装实现了 `Read` 的句柄（例如 `File`），
    // 并提供 `next_line_async()`。
    let file = File.open(path)?;
    let mut reader = BufReader.new(file);
    let mut count = 0;
    while let Maybe.Some(line) = reader.next_line_async().await? {
        if line.starts_with("ERROR") { count += 1; }
    }
    Result.Ok(count)
}
```

:::note{title="AsyncFile 与 next_line_async 的执行模型"}
`AsyncFile`（`open`、`create`、`open_with_options`、`read`、`write`、`read_to_end`、`read_to_string`、`write_all`、`flush`、`sync_all`、`seek`）以及 `BufReader.next_line_async` 包装了同步的 `File` 操作并在轮询线程上执行。`AsyncFile` 未实现 `Read`，因此请向 `BufReader.new` 传入 `File`（或 `FdReader`）。如需使用平台原生非阻塞 I/O 轮询（Linux 上的 `io_uring`、macOS 上的 `kqueue`、Windows 上的 `IOCP`），请直接使用 `core.io.engine`。
:::

`core.io.file` 中的一次性异步自由函数：

```verum
mount core.io.file.{
    read_to_string_async,
    read_async,
    write_async,
    write_bytes_async,
};
```

- `read_to_string_async(path: &Text) -> IoResult<Text>`
- `read_async(path: &Text) -> IoResult<List<Byte>>`
- `write_async(path: &Text, contents: &Text) -> IoResult<()>`
- `write_bytes_async(path: &Text, contents: &[Byte]) -> IoResult<()>`

## 错误处理 {#error-handling}

`IoError` 是 `StreamError { kind: IoErrorKind, message: Maybe<Text> }` 的类型别名。可通过 `e.kind()` 对照 `core.io.IoErrorKind` 进行检查：

| `IoErrorKind` 变体 | 典型文件 I/O 原因 |
|---|---|
| `NotFound` | 路径不存在（`ENOENT`）。 |
| `PermissionDenied` | 缺少读、写或执行权限（`EACCES`）。 |
| `AlreadyExists` | 对已存在路径使用了 `create_new(true)`（`EEXIST`）。 |
| `InvalidInput` | 非法的路径、标志或参数（`EINVAL`）。 |
| `InvalidData` | 在 `read_to_string` 或 `next_line` 中遇到无效 UTF-8。 |
| `Interrupted` | 信号中断了系统调用（`EINTR`）。 |
| `UnexpectedEof` | 读取完成前即到达文件末尾。 |
| `WriteZero` | 写入调用完成但写入字节数为零。 |
| `OutOfMemory` | 内存分配或内核内存耗尽（`ENOMEM`）。 |
| `Unsupported` | 当前目标平台不支持该操作。 |
| `Other` | 未分类的操作系统或 I/O 错误（可检查 `e.message()`）。 |

`IoError` 实现了 `Display`，因此 `f"{e}"` 会生成可读的诊断信息。有关错误传播模式，请参阅 [language/error-handling](/zh/docs/language/error-handling)。

## 使用虚拟文件系统进行测试 {#testing-with-a-virtual-filesystem}

`core.io.fs` 与 `core.io.file` 直接调用操作系统文件系统接口。若希望单元测试在不触碰磁盘的情况下隔离文件系统访问，请面向 `core.context.standard` 中的标准 `FileSystem` 上下文编程（提供 `read_text`、`read_bytes`、`write_text`、`write_bytes`、`exists`、`remove`、`list_dir`、`create_dir`）。标准库不内置内存实现提供方，因此测试需自行提供轻量的基于映射（map）的实现：

```verum
mount core.context.standard.FileSystem;

type InMemoryFs is {
    files: Map<Text, Text>,
};

fn load_config() -> Result<Text, Text> using [FileSystem] {
    FileSystem.read_text("/etc/config.toml")
}
```

使用 `provide FileSystem = ... in { ... }` 绑定你的测试实现，这样签名包含 `using [FileSystem]` 的调用方便会从内存而非宿主文件系统读取数据。

## 延伸阅读 {#see-also}

- **[`stdlib/io`](/zh/docs/stdlib/io)** — `Read`、`Write`、`BufRead`、`BufReader`、`BufWriter` 与 `AsyncFile`。
- **[`stdlib/text`](/zh/docs/stdlib/text)** — `Text.from_utf8`、按行迭代与编码辅助函数。
- **[`stdlib/sys`](/zh/docs/stdlib/sys)** — 路径、环境变量与文件描述符。
- **[CLI 工具教程](/zh/docs/tutorials/cli-tool)** — 将文件 I/O 与配置及报告结合起来的完整项目。
