---
title: 文件 I/O
description: 同步与异步地读取、写入、流式处理及内存映射文件。
locale: "zh"
canonicalId: "cookbook/file-io"
canonicalSha256: "fcc023fcd1b01cbf"
slug: "/zh/docs/cookbook/file-io"
---

# 文件 I/O {#file-i-o}

下面每个示例都使用 `core.io.fs`，并假设函数位于 `using [FileSystem, IO]` 的作用域内。完整 API 请参阅 [`stdlib/io`](/zh/docs/stdlib/io)。

## 逐行读取文件 {#read-a-file-line-by-line}

```verum
mount core.io.fs;
mount core.io.{BufReader};

fn count_errors(path: &Path) -> IoResult<Int>
    using [FileSystem]
{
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

> **已知限制 — 此循环在 AOT 下会崩溃。** 解释器可以正常打印每一行；AOT 二进制文件在正确读取文件后，会在第一次迭代时于 `BufReader.read_until` 内部发生故障，原因是在期望引用的位置解引用了元素 VALUE。在该问题修复前，面向行的读取仅支持解释器模式。下方的 `read_to_string` 在两个层级均不受影响，对已读取的字符串调用 `Text.lines()` 也是如此 —— 该缺陷出在 `BufReader` 迭代中，而非行拆分本身。

`BufReader.new(file)` 默认用 8 KiB 缓冲区包装文件；对于已知文件较大的顺序读取工作负载，可预先分配更大容量：

```verum
let reader = BufReader.with_capacity(64 * 1024, file);
```

## 一次性读取整个文件 {#read-the-whole-file-at-once}

当文件可以轻松装入内存（例如小于 10 MiB）且你需要其全部内容时，优先使用一次性读取 API：

```verum
// 字节：
let bytes: List<Byte> = fs.read(path)?;

// 文本（校验 UTF-8 — 若无效则报错）：
let text: Text = fs.read_to_string(path)?;

// 行 — 立即物化为列表：
let lines: List<Text> = fs.read_to_string(path)?
    .lines()
    .collect();
```

对于大于可用内存的文件，**切勿**使用 `read_to_string` —— 请像上面那样使用基于 `BufReader` 的流式读取。

## 写入文件 {#write-a-file}

```verum
fn write_summary(path: &Path, summary: &Summary) -> IoResult<()>
    using [FileSystem]
{
    let mut w = BufWriter.new(File.create(path)?);
    for record in &summary.records {
        w.write_all(record.to_text().as_bytes())?;
        w.write_all(b"\n")?;
    }
    w.flush()?;                                         // 别忘了刷新！
    Result.Ok(())
}
```

### 原子写入 {#atomic-writes}

如果在 `File.create` 和 `flush` 之间发生崩溃，磁盘上会留下残缺文件。对于关键数据，应先写入同级临时文件，再通过 **rename** 替换到位 —— POSIX 保证同一文件系统内的重命名是原子操作：

```verum
fn write_atomic(path: &Path, contents: &[Byte]) -> IoResult<()>
    using [FileSystem]
{
    let tmp = path.with_extension("tmp");
    {
        let mut w = BufWriter.new(File.create(&tmp)?);
        w.write_all(contents)?;
        w.flush()?;                                     // 缓冲区 -> File
        w.get_ref().sync_data()?;                       // File -> 磁盘
    }
    fs.rename(&tmp, path)?;                            // 原子操作
    Result.Ok(())
}
```

`sync_data` 强制操作系统将数据推送到持久存储；若没有它，在 `flush` 返回后的一段时间内，数据可能仍仅存在于页缓存中。

## 追加写入文件 {#append-to-a-file}

```verum
let mut f = File.options()
    .append(true)
    .create(true)
    .open(path)?;
f.write_all(line.as_bytes())?;
```

## 常见陷阱 — 忘记刷新缓冲区 {#pitfall-forgetting-to-flush}

`BufWriter` 在析构（drop）时**确实**会刷新，但会**吞掉错误**。对于关键写入，请显式调用 `.flush()?` 以确保错误能够向上传播：

```verum
{
    let mut w = BufWriter.new(File.create(path)?);
    w.write_all(data)?;
    w.flush()?;                                         // 传播错误
}  // 在此处析构：静默重试刷新，任何错误都会丢失
```

## 复制、重命名与删除 {#copy-rename-remove}

```verum
fs.copy(src, dst)?;                                   // 返回复制的字节数
fs.rename(old_path, new_path)?;                       // 在同一文件系统内原子执行
fs.remove_file(path)?;
fs.remove_dir(path)?;                                 // 若目录非空则失败
fs.remove_dir_all(path)?;                             // 递归删除
```

## 列出目录内容 {#list-a-directory}

```verum
for entry in fs.read_dir(path)? {
    let entry = entry?;                                 // IoResult<DirEntry>
    print(f"{entry.path}  {entry.metadata()?.len()}B");
}
```

`read_dir` 返回流式迭代器，不会一次性物化整个列表。如需批量收集列表，请用 `.collect<List<_>>()` 包装。

### 递归遍历 {#recursive-walk}

```verum
for entry in fs.walk_dir(path)? {
    let entry = entry?;
    if entry.file_type()?.is_file() {
        process_file(&entry.path).await?;
    }
}
```

## 文件元数据 {#file-metadata}

:::note{title="`md.len()` 过去需要将 `Metadata` 引入作用域 — 现在不再需要"}

该问题已修复，保留此提示是因为它所描述的变通方案曾出现在本页中，读者可能仍在使用。

过去仅使用 `mount core.io.fs;`（本页开头所使用的导入形式）时，`md.len()` 无法解析到 `Metadata.len`。接收者类型在调用点无法解析，导致该调用被编译为内置的容器长度操作码：它返回 **1**，即 `Metadata`（`{ raw: FsMetadataRaw }`）的字段数量，并且完全不报错。

在重新构建的编译器上对同一文件验证了两种写法：

```
verum run bare.vr     # mount core.io.fs;                    -> size=10
verum run named.vr    # mount core.io.fs.{metadata, Metadata} -> size=10
```

将测试夹具改写为三字节后，两者均返回 `size=3`，因此返回值跟随实际文件大小而非记录结构体的字段数。

该回归问题由 `vcs/specs/L2-standard/stdlib/io/metadata/metadata_len_without_naming_the_type.vr` 固定下来，它针对一个十字节的文件断言两种写法的结果。选择十字节是有意为之：单字节夹具会让正确答案和旧的错误答案完全相同，测试规范在修复前后都会通过。

你仍然可以在 `mount` 中显式写出该类型名——这有助于说明文件用到了什么——但功能上已不再依赖它。

:::

```verum
let md = fs.metadata(path)?;
// `modified_secs` / `accessed_secs` / `created_secs` 返回以秒为单位的
// Int —— 没有 `modified()`。`permissions()` 返回的是 `Permissions`
// 而非数值，因此需要先向其请求 `mode()`，再格式化为八进制。
print(f"size={md.len()} modified={md.modified_secs()} mode={md.permissions().mode():o}");

let t = md.file_type();
if t.is_file()    { ... }
if t.is_dir()     { ... }
if t.is_symlink() { ... }
```

## 符号链接 {#symbolic-links}

```verum
fs.symlink(target, link_path)?;                       // 创建符号链接

let metadata = fs.symlink_metadata(path)?;           // 不跟随链接
let target   = fs.read_link(path)?;                  // → Path
```

## 权限 {#permissions}

```verum
// `Permissions` 是由 mode 构造而来的，而非就地修改成某个 mode：
// 其公开接口为 `from_mode`、`mode`、`readonly`、`set_readonly`。
// 它上面没有 `set_mode`，也没有 `fs.set_mode` 辅助函数。
fs.set_permissions(path, Permissions.from_mode(0o644))?;

// 读取当前 mode，翻转一个位，再写回：
let mode = fs.metadata(path)?.permissions().mode();
fs.set_permissions(path, Permissions.from_mode(mode | 0o111))?;   // +x
```

## 内存映射文件 {#memory-mapped-files}

:::caution{title="暂不可用"}
不存在 `core.io.mmap`。`core/io/` 下只有 `buffer`、`engine`、`file`、`fs`、`mod`、`path`、`process`、`protocols` 和 `stdio` —— 本节过去让你导入的模块从未存在过，`Mmap` 和 `MmapMut` 也同样不存在。源码树中唯一与映射相关的代码是 SQLite VFS 的 `MmapPolicy`，它只决定大小，并不执行任何映射操作。

在映射 API 落地之前，请通过 `BufReader` 配合分块循环来读取大文件。虽然这会付出映射本可省去的 `read` 系统调用开销，但今天即可正常工作：

```verum
fn scan_chunks(path: &Path) -> IoResult<()> using [FileSystem] {
    let file = File.open(path)?;
    let mut reader = BufReader.with_capacity(64 * 1024, file);
    let mut chunk: [Byte; 4096] = [0; 4096];
    loop {
        // 使用 `&mut chunk[..]`，而不是 `&mut chunk` —— `read` 接收的是切片，
        // 裸数组会强制转换为空切片。
        let n = reader.read(&mut chunk[..])?;
        if n == 0 { break; }
        process(&chunk[..n]);
    }
    Result.Ok(())
}
```
:::

## 异步 I/O {#async-i-o}

对于高吞吐量服务端，请使用异步变体：

异步接口是一个**独立的类型**——`AsyncFile`——而不是挂在 `File` 上的 `_async` 方法：

```verum
mount core.io.file.{AsyncFile};
mount core.io.buffer.{BufReader};

async fn count_errors_async(path: &Text) -> IoResult<Int>
    using [FileSystem]
{
    let file = AsyncFile.open(path).await?;
    let mut reader = BufReader.new(file);
    let mut count = 0;
    while let Maybe.Some(line) = reader.next_line_async().await? {
        if line.starts_with("ERROR") { count += 1; }
    }
    Result.Ok(count)
}
```

`AsyncFile.open` / `.create` / `.open_with_options` 会在 IO 线程池上调度系统调用；实例方法 `.read`、`.write`、`.read_to_end`、`.read_to_string`、`.write_all`、`.flush`、`.sync_all` 和 `.seek` 全都是 `async` 的，并在数据未就绪时让出执行权。如果要在单次调用中读写整个文件，还有四个完全跳过句柄的自由函数：

```verum
public async fn read_to_string_async(path: &Text) -> IoResult<Text>;
public async fn read_async(path: &Text)           -> IoResult<List<Byte>>;
public async fn write_async(path: &Text, contents: &Text)      -> IoResult<()>;
public async fn write_bytes_async(path: &Text, contents: &[Byte]) -> IoResult<()>;
```

不存在 `File.open_async` —— 同步的 `File` 只有 `open` / `create` / `create_new` / `options`，没有任何异步方法 —— 而且异步打开接收的参数是 `&Text`，而不是 `&Path`。

## 错误处理 {#error-handling}

文件 I/O 常见的 `IoError` 变体：

| 变体 | 原因 |
|---|---|
| `NotFound` | 路径不存在。 |
| `PermissionDenied` | 缺少读/写/执行权限位。 |
| `AlreadyExists` | 对已存在路径使用带 `create_new(true)` 的 `File.create`。 |
| `InvalidData` | `read_to_string` 中的 UTF-8 校验失败。 |
| `IsADirectory` | 对目录调用了 `File.open`。 |
| `NotADirectory` | 对文件调用了目录系统调用。 |
| `StorageFull` | 设备上已无剩余空间。 |
| `QuotaExceeded` | 超出用户配额。 |
| `InvalidFilename` | 路径中包含非法字节序列。 |
| `Interrupted` | 信号中断了系统调用。 |

`IoError` 实现了 `Display`，因此 `f"{e}"` 可以生成可读的错误信息。完整错误阶梯请参阅 [language/error-handling](/zh/docs/language/error-handling)。

## 使用虚拟文件系统进行测试 {#testing-with-a-virtual-filesystem}

测试中可以使用 `MemoryFs` 模拟实现来替换真实的 `FileSystem` 上下文：

```verum
let fs = MemoryFs.new()
    .with_file("/etc/config.toml", b"key = 1")
    .with_dir("/var/log");

provide FileSystem = fs in {
    let text = fs.read_to_string(path#"/etc/config.toml")?;
    assert_eq(text, "key = 1");
}
```

## 延伸阅读 {#see-also}

- **[`stdlib/io`](/zh/docs/stdlib/io)** — `Read`、`Write`、`BufRead`、异步文件句柄与内存映射。
- **[`stdlib/text`](/zh/docs/stdlib/text)** — `Text.from_utf8`、按行迭代与编码辅助函数。
- **[`stdlib/sys`](/zh/docs/stdlib/sys)** — 路径、环境变量与文件描述符。
- **[CLI 工具教程](/zh/docs/tutorials/cli-tool)** — 将文件 I/O 与配置及报告结合起来的完整项目。
