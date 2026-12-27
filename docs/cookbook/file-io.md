---
title: File I/O
description: Read, write, stream, inspect metadata, and traverse files — sync and async.
---

# File I/O

Verum splits file operations across two companion modules under `core.io`:

- `core.io.file` (`File`, `OpenOptions`, `AsyncFile`, and convenience
  functions such as `read`, `read_to_string`, `write`, `write_bytes`,
  `read_async`, `read_to_string_async`, `write_async`,
  `write_bytes_async`) accepts paths as `&Text`.
- `core.io.fs` (`read`, `read_to_string`, `write`, `write_str`,
  `copy`, `rename`, `remove_file`, `remove_dir`, `remove_dir_all`,
  `read_dir`, `walk_dir`, `metadata`, `symlink`, `symlink_metadata`,
  `read_link`, `set_permissions`) accepts paths as `&Path`.

See [`stdlib/io`](/docs/stdlib/io) for the full API reference.

## Quick Start {#quick-start}

Write UTF-8 text with `core.io.file.write`, read it back with `read_to_string`,
verify the contents, and remove the temporary file via `core.io.fs.remove_file`:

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

## Read a file line by line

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

:::caution{title="Known limitation — BufReader.lines() under AOT"}
The interpreter reads every line, while an AOT binary faults inside
`BufReader.read_until` on the first iteration when iterating
`reader.lines()`. Line-oriented `BufReader.lines()` iteration is
currently interpreter-only. `fs.read_to_string` followed by
`Text.lines()` works in both tiers, and `reader.next_line()` avoids the
`BufRead.read_until` slice-iteration path.
:::

`BufReader.new(file)` wraps the reader in an 8 KiB buffer by default;
for large sequential workloads, allocate a larger buffer:

```verum
mount core.io.file.File;
mount core.io.buffer.BufReader;
mount core.io.IoResult;

fn open_large_reader(path: &Text) -> IoResult<BufReader<File>> {
    let file = File.open(path)?;
    Result.Ok(BufReader.with_capacity(64 * 1024, file))
}
```

## Read the whole file at once

When a file fits comfortably in memory, use the one-shot helpers in
`core.io.fs` (taking `&Path`) or `core.io.file` (taking `&Text`):

```verum
mount core.io.fs;
mount core.io.path.Path;
mount core.io.IoResult;

fn read_all_forms(path: &Path) -> IoResult<List<Text>> {
    // Bytes:
    let _bytes: List<Byte> = fs.read(path)?;

    // Text (validates UTF-8 — returns InvalidData if invalid):
    let text: Text = fs.read_to_string(path)?;

    // Lines — eagerly materialized:
    let lines: List<Text> = text.lines().collect();
    Result.Ok(lines)
}
```

For files larger than available memory, stream chunks with `BufReader`
rather than loading the entire file into memory.

## Write a file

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
    w.flush()?;                                         // flush explicitly
    Result.Ok(())
}
```

### Atomic writes

A crash between `File.create` and `flush` leaves a partial file. For
critical data, write to a sibling file, flush and sync it to disk, and
rename it into place — POSIX guarantees rename is atomic within the same
filesystem:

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
        w.flush()?;                                     // buffer -> File
        w.get_ref().sync_data()?;                       // File -> disk
    }
    fs.rename(&tmp.as_path(), path)?;                   // atomic
    Result.Ok(())
}
```

`sync_data` asks the OS to flush file data to stable storage; without
it, bytes may remain only in the OS page cache after `flush` returns.

## Append to a file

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

## Pitfall — forgetting to flush

`BufWriter`'s `Drop` implementation performs a best-effort flush,
discarding any I/O error (`let _ = self.flush_buf()`). For critical
writes, always call `.flush()?` before the writer goes out of scope so
errors propagate:

```verum
mount core.io.file.File;
mount core.io.buffer.BufWriter;
mount core.io.IoResult;

fn write_checked(path: &Text, data: &[Byte]) -> IoResult<()> {
    let mut w = BufWriter.new(File.create(path)?);
    w.write_all(data)?;
    w.flush()?;                                         // propagates errors
    Result.Ok(())
}
```

## Copy, rename, remove

```verum
mount core.io.fs;
mount core.io.path.Path;
mount core.io.IoResult;

fn manage_files(src: &Path, dst: &Path, dir: &Path) -> IoResult<()> {
    let _copied_bytes = fs.copy(src, dst)?;
    fs.rename(src, dst)?;                               // atomic within fs
    fs.remove_file(dst)?;
    fs.remove_dir(dir)?;                                // fails if not empty
    fs.remove_dir_all(dir)?;                            // recursive
    Result.Ok(())
}
```

## List a directory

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

`read_dir` returns a streaming `ReadDir` iterator rather than
materializing a `List`. Call `entry.path()` for its `Path`,
`entry.file_name()` for `&Text`, `entry.file_type()` for `FileType`, and
`entry.metadata()?` for `Metadata`.

### Recursive walk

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

`DirEntry.file_type()` returns `FileType` directly (not an `IoResult`).

## File metadata

```verum
mount core.io.fs;
mount core.io.path.Path;
mount core.io.IoResult;

fn inspect_file(path: &Path) -> IoResult<()> {
    let md = fs.metadata(path)?;
    // `modified_secs` / `accessed_secs` / `created_secs` return Unix seconds as `Int`.
    // `permissions()` returns `Permissions`; call `.mode()` for the numeric mode bits.
    print(f"size={md.len()} modified={md.modified_secs()} mode={md.permissions().mode():o}");

    let t = md.file_type();
    if t.is_file()    { print("regular file"); }
    if t.is_dir()     { print("directory"); }
    if t.is_symlink() { print("symlink"); }
    Result.Ok(())
}
```

## Symbolic links

```verum
mount core.io.fs;
mount core.io.path.{Path, PathBuf};
mount core.io.IoResult;

fn inspect_symlink(target: &Path, link_path: &Path) -> IoResult<PathBuf> {
    fs.symlink(target, link_path)?;                     // create symlink
    let _meta = fs.symlink_metadata(link_path)?;        // does not follow link
    fs.read_link(link_path)                             // returns IoResult<PathBuf>
}
```

## Permissions

```verum
mount core.io.fs;
mount core.io.fs.Permissions;
mount core.io.path.Path;
mount core.io.IoResult;

fn make_executable(path: &Path) -> IoResult<()> {
    // Construct `Permissions` via `Permissions.from_mode(mode)`.
    fs.set_permissions(path, Permissions.from_mode(0o644))?;

    // Read the current mode, set execute bits, and write it back:
    let mode = fs.metadata(path)?.permissions().mode();
    fs.set_permissions(path, Permissions.from_mode(mode | 0o111))
}
```

## Memory-mapped files

:::caution{title="Not available"}
`core.io` does not include a memory-mapping module (`core.io.mmap`,
`Mmap`, and `MmapMut` do not exist). To scan large files without loading
them all at once, read fixed-size chunks through `BufReader`:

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
        // Pass a byte subslice `&mut chunk[..]` to `read`.
        let n = reader.read(&mut chunk[..])?;
        if n == 0 { break; }
        total += n;
    }
    Result.Ok(total)
}
```
:::

## Async I/O

`core.io.file` exposes `AsyncFile` as a dedicated handle type alongside
four one-shot async free functions (`read_to_string_async`,
`read_async`, `write_async`, `write_bytes_async`), all taking `&Text`:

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
    // `BufReader<R: Read>` wraps a `Read` handle such as `File` and
    // provides `next_line_async()`.
    let file = File.open(path)?;
    let mut reader = BufReader.new(file);
    let mut count = 0;
    while let Maybe.Some(line) = reader.next_line_async().await? {
        if line.starts_with("ERROR") { count += 1; }
    }
    Result.Ok(count)
}
```

:::note{title="Execution model for AsyncFile and next_line_async"}
`AsyncFile` (`open`, `create`, `open_with_options`, `read`, `write`,
`read_to_end`, `read_to_string`, `write_all`, `flush`, `sync_all`,
`seek`) and `BufReader.next_line_async` wrap synchronous `File`
operations and execute on the polling thread. `AsyncFile` does not
implement `Read`, so pass `File` (or `FdReader`) to `BufReader.new`. For
platform non-blocking I/O polling (`io_uring` on Linux, `kqueue` on
macOS, `IOCP` on Windows), use `core.io.engine` directly.
:::

One-shot async free functions in `core.io.file`:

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

## Error handling

`IoError` is a type alias for `StreamError { kind: IoErrorKind, message: Maybe<Text> }`.
Inspect `e.kind()` against `core.io.IoErrorKind`:

| `IoErrorKind` variant | Typical file I/O cause |
|---|---|
| `NotFound` | Path does not exist (`ENOENT`). |
| `PermissionDenied` | Missing read, write, or execute permission (`EACCES`). |
| `AlreadyExists` | `create_new(true)` on an existing path (`EEXIST`). |
| `InvalidInput` | Invalid path, flag, or argument (`EINVAL`). |
| `InvalidData` | Invalid UTF-8 encountered in `read_to_string` or `next_line`. |
| `Interrupted` | Signal interrupted the syscall (`EINTR`). |
| `UnexpectedEof` | End of file reached before completing a read. |
| `WriteZero` | Write call completed with zero bytes written. |
| `OutOfMemory` | Allocation or kernel memory exhaustion (`ENOMEM`). |
| `Unsupported` | Operation not supported on the current target. |
| `Other` | Unclassified OS or I/O error (check `e.message()`). |

`IoError` implements `Display`, so `f"{e}"` produces a readable
diagnostic. See [language/error-handling](/docs/language/error-handling)
for error propagation patterns.

## Testing with a virtual filesystem

`core.io.fs` and `core.io.file` invoke OS filesystem calls directly.
When you want unit tests to isolate filesystem access without touching
disk, program against the standard `FileSystem` context in
`core.context.standard` (`read_text`, `read_bytes`, `write_text`,
`write_bytes`, `exists`, `remove`, `list_dir`, `create_dir`). The
standard library does not ship a built-in in-memory provider, so tests
provide their own lightweight map-backed implementation:

```verum
mount core.context.standard.FileSystem;

type InMemoryFs is {
    files: Map<Text, Text>,
};

fn load_config() -> Result<Text, Text> using [FileSystem] {
    FileSystem.read_text("/etc/config.toml")
}
```

Bind your test implementation with `provide FileSystem = ... in { ... }`
so callers typed with `using [FileSystem]` read from memory instead of
the host filesystem.

## See also

- **[`stdlib/io`](/docs/stdlib/io)** — `Read`, `Write`, `BufRead`,
  `BufReader`, `BufWriter`, and `AsyncFile`.
- **[`stdlib/text`](/docs/stdlib/text)** — `Text.from_utf8`, line
  iteration, and encoding helpers.
- **[`stdlib/sys`](/docs/stdlib/sys)** — paths, environment, and file
  descriptors.
- **[CLI tool tutorial](/docs/tutorials/cli-tool)** — a project that
  puts file I/O together with configuration and reporting.
