---
title: Vào/ra tệp (File I/O)
description: Đọc, ghi, truyền luồng, kiểm tra siêu dữ liệu và duyệt tệp — đồng bộ và bất đồng bộ.
locale: "vi"
canonicalId: "cookbook/file-io"
canonicalSha256: "0b93d94d240b426c"
slug: "/vi/docs/cookbook/file-io"
---

# Vào/ra tệp (File I/O) {#file-i-o}

Verum tách các thao tác tệp qua hai mô-đun song hành dưới `core.io`:

- `core.io.file` (`File`, `OpenOptions`, `AsyncFile`, và các hàm tiện ích như `read`, `read_to_string`, `write`, `write_bytes`, `read_async`, `read_to_string_async`, `write_async`, `write_bytes_async`) nhận đường dẫn kiểu `&Text`.
- `core.io.fs` (`read`, `read_to_string`, `write`, `write_str`, `copy`, `rename`, `remove_file`, `remove_dir`, `remove_dir_all`, `read_dir`, `walk_dir`, `metadata`, `symlink`, `symlink_metadata`, `read_link`, `set_permissions`) nhận đường dẫn kiểu `&Path`.

Xem [`stdlib/io`](/vi/docs/stdlib/io) để biết tài liệu tham chiếu API đầy đủ.

## Bắt đầu nhanh {#quick-start}

Ghi văn bản UTF-8 bằng `core.io.file.write`, đọc lại bằng `read_to_string`,
kiểm chứng nội dung và xóa tệp tạm qua `core.io.fs.remove_file`:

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

## Đọc tệp theo từng dòng {#read-a-file-line-by-line}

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

:::caution{title="Giới hạn đã biết — BufReader.lines() trên AOT"}
Trình thông dịch đọc được mọi dòng, trong khi tệp nhị phân AOT gặp lỗi bên trong `BufReader.read_until` ở lần lặp đầu tiên khi duyệt `reader.lines()`. Việc duyệt theo dòng bằng `BufReader.lines()` hiện chỉ hoạt động trên trình thông dịch. Dùng `fs.read_to_string` rồi gọi `Text.lines()` hoạt động ở cả hai tầng, và `reader.next_line()` tránh được nhánh duyệt lát cắt của `BufRead.read_until`.
:::

`BufReader.new(file)` mặc định bọc bộ đọc trong một bộ đệm 8 KiB; với các tác vụ đọc tuần tự dung lượng lớn, hãy cấp phát bộ đệm lớn hơn:

```verum
mount core.io.file.File;
mount core.io.buffer.BufReader;
mount core.io.IoResult;

fn open_large_reader(path: &Text) -> IoResult<BufReader<File>> {
    let file = File.open(path)?;
    Result.Ok(BufReader.with_capacity(64 * 1024, file))
}
```

## Đọc toàn bộ tệp một lần {#read-the-whole-file-at-once}

Khi tệp nằm gọn thoải mái trong bộ nhớ, hãy dùng các hàm trợ giúp một lần trong `core.io.fs` (nhận `&Path`) hoặc `core.io.file` (nhận `&Text`):

```verum
mount core.io.fs;
mount core.io.path.Path;
mount core.io.IoResult;

fn read_all_forms(path: &Path) -> IoResult<List<Text>> {
    // Dạng byte:
    let _bytes: List<Byte> = fs.read(path)?;

    // Văn bản (xác thực UTF-8 — trả về InvalidData nếu không hợp lệ):
    let text: Text = fs.read_to_string(path)?;

    // Các dòng — vật chất hóa ngay lập tức:
    let lines: List<Text> = text.lines().collect();
    Result.Ok(lines)
}
```

Đối với các tệp lớn hơn bộ nhớ khả dụng, hãy truyền luồng từng đoạn bằng `BufReader` thay vì nạp toàn bộ tệp vào bộ nhớ.

## Ghi tệp {#write-a-file}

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
    w.flush()?;                                         // đẩy bộ đệm tường minh
    Result.Ok(())
}
```

### Ghi nguyên tử {#atomic-writes}

Sự cố xảy ra giữa `File.create` và `flush` sẽ để lại một tệp dở dang. Đối với dữ liệu quan trọng, hãy ghi vào một tệp nằm cùng thư mục, đẩy bộ đệm và đồng bộ xuống đĩa, rồi đổi tên đè vào vị trí đích — POSIX đảm bảo phép đổi tên có tính nguyên tử trong cùng một hệ thống tệp:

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
        w.flush()?;                                     // bộ đệm -> File
        w.get_ref().sync_data()?;                       // File -> đĩa
    }
    fs.rename(&tmp.as_path(), path)?;                   // nguyên tử
    Result.Ok(())
}
```

`sync_data` yêu cầu hệ điều hành ghi dữ liệu tệp xuống bộ nhớ bền vững; nếu không có nó, các byte có thể vẫn chỉ nằm trong bộ nhớ đệm trang của hệ điều hành sau khi `flush` trả về.

## Ghi nối thêm vào tệp {#append-to-a-file}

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

## Lỗi thường gặp — quên gọi flush {#pitfall-forgetting-to-flush}

Triển khai `Drop` của `BufWriter` chỉ thực hiện đẩy bộ đệm ở mức cố gắng tối đa và bỏ qua mọi lỗi I/O (`let _ = self.flush_buf()`). Đối với các thao tác ghi quan trọng, luôn gọi `.flush()?` trước khi bộ ghi ra khỏi phạm vi để lỗi được lan truyền:

```verum
mount core.io.file.File;
mount core.io.buffer.BufWriter;
mount core.io.IoResult;

fn write_checked(path: &Text, data: &[Byte]) -> IoResult<()> {
    let mut w = BufWriter.new(File.create(path)?);
    w.write_all(data)?;
    w.flush()?;                                         // lan truyền lỗi
    Result.Ok(())
}
```

## Sao chép, đổi tên, xóa {#copy-rename-remove}

```verum
mount core.io.fs;
mount core.io.path.Path;
mount core.io.IoResult;

fn manage_files(src: &Path, dst: &Path, dir: &Path) -> IoResult<()> {
    let _copied_bytes = fs.copy(src, dst)?;
    fs.rename(src, dst)?;                               // nguyên tử trong cùng hệ thống tệp
    fs.remove_file(dst)?;
    fs.remove_dir(dir)?;                                // thất bại nếu thư mục không rỗng
    fs.remove_dir_all(dir)?;                            // đệ quy
    Result.Ok(())
}
```

## Liệt kê thư mục {#list-a-directory}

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

`read_dir` trả về một bộ lặp luồng `ReadDir` thay vì vật chất hóa thành `List`. Gọi `entry.path()` để lấy `Path`, `entry.file_name()` để lấy `&Text`, `entry.file_type()` để lấy `FileType`, và `entry.metadata()?` để lấy `Metadata`.

### Duyệt đệ quy {#recursive-walk}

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

`DirEntry.file_type()` trả về trực tiếp `FileType` (không phải `IoResult`).

## Siêu dữ liệu tệp {#file-metadata}

```verum
mount core.io.fs;
mount core.io.path.Path;
mount core.io.IoResult;

fn inspect_file(path: &Path) -> IoResult<()> {
    let md = fs.metadata(path)?;
    // `modified_secs` / `accessed_secs` / `created_secs` trả về giây Unix dạng `Int`.
    // `permissions()` trả về `Permissions`; gọi `.mode()` để lấy các bit chế độ dạng số.
    print(f"size={md.len()} modified={md.modified_secs()} mode={md.permissions().mode():o}");

    let t = md.file_type();
    if t.is_file()    { print("regular file"); }
    if t.is_dir()     { print("directory"); }
    if t.is_symlink() { print("symlink"); }
    Result.Ok(())
}
```

## Liên kết tượng trưng {#symbolic-links}

```verum
mount core.io.fs;
mount core.io.path.{Path, PathBuf};
mount core.io.IoResult;

fn inspect_symlink(target: &Path, link_path: &Path) -> IoResult<PathBuf> {
    fs.symlink(target, link_path)?;                     // tạo liên kết tượng trưng
    let _meta = fs.symlink_metadata(link_path)?;        // không đi theo liên kết
    fs.read_link(link_path)                             // trả về IoResult<PathBuf>
}
```

## Quyền truy cập {#permissions}

```verum
mount core.io.fs;
mount core.io.fs.Permissions;
mount core.io.path.Path;
mount core.io.IoResult;

fn make_executable(path: &Path) -> IoResult<()> {
    // Khởi tạo `Permissions` qua `Permissions.from_mode(mode)`.
    fs.set_permissions(path, Permissions.from_mode(0o644))?;

    // Đọc chế độ hiện tại, bật các bit thực thi và ghi lại:
    let mode = fs.metadata(path)?.permissions().mode();
    fs.set_permissions(path, Permissions.from_mode(mode | 0o111))
}
```

## Tệp ánh xạ bộ nhớ {#memory-mapped-files}

:::caution{title="Không khả dụng"}
`core.io` không bao gồm mô-đun ánh xạ bộ nhớ (`core.io.mmap`, `Mmap`, và `MmapMut` không tồn tại). Để quét các tệp lớn mà không nạp toàn bộ vào bộ nhớ cùng lúc, hãy đọc các khối kích thước cố định qua `BufReader`:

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
        // Truyền lát cắt con byte `&mut chunk[..]` cho `read`.
        let n = reader.read(&mut chunk[..])?;
        if n == 0 { break; }
        total += n;
    }
    Result.Ok(total)
}
```
:::

## Vào/ra bất đồng bộ (Async I/O) {#async-i-o}

`core.io.file` cung cấp `AsyncFile` như một kiểu handle chuyên biệt cùng bốn hàm tự do bất đồng bộ một lần (`read_to_string_async`, `read_async`, `write_async`, `write_bytes_async`), tất cả đều nhận `&Text`:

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
    // `BufReader<R: Read>` bọc một handle `Read` chẳng hạn như `File` và
    // cung cấp `next_line_async()`.
    let file = File.open(path)?;
    let mut reader = BufReader.new(file);
    let mut count = 0;
    while let Maybe.Some(line) = reader.next_line_async().await? {
        if line.starts_with("ERROR") { count += 1; }
    }
    Result.Ok(count)
}
```

:::note{title="Mô hình thực thi của AsyncFile và next_line_async"}
`AsyncFile` (`open`, `create`, `open_with_options`, `read`, `write`, `read_to_end`, `read_to_string`, `write_all`, `flush`, `sync_all`, `seek`) và `BufReader.next_line_async` bọc các thao tác `File` đồng bộ và thực thi trên luồng thăm dò (polling thread). `AsyncFile` không triển khai `Read`, vì vậy hãy truyền `File` (hoặc `FdReader`) cho `BufReader.new`. Để thăm dò I/O không chặn ở mức nền tảng (`io_uring` trên Linux, `kqueue` trên macOS, `IOCP` trên Windows), hãy dùng trực tiếp `core.io.engine`.
:::

Các hàm tự do bất đồng bộ một lần trong `core.io.file`:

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

## Xử lý lỗi {#error-handling}

`IoError` là một bí danh kiểu cho `StreamError { kind: IoErrorKind, message: Maybe<Text> }`.
Kiểm tra `e.kind()` dựa trên `core.io.IoErrorKind`:

| Biến thể `IoErrorKind` | Nguyên nhân vào/ra tệp điển hình |
|---|---|
| `NotFound` | Đường dẫn không tồn tại (`ENOENT`). |
| `PermissionDenied` | Thiếu quyền đọc, ghi hoặc thực thi (`EACCES`). |
| `AlreadyExists` | Dùng `create_new(true)` trên đường dẫn đã tồn tại (`EEXIST`). |
| `InvalidInput` | Đường dẫn, cờ hoặc tham số không hợp lệ (`EINVAL`). |
| `InvalidData` | Gặp dữ liệu UTF-8 không hợp lệ trong `read_to_string` hoặc `next_line`. |
| `Interrupted` | Tín hiệu đã ngắt lời gọi hệ thống (`EINTR`). |
| `UnexpectedEof` | Gặp cuối tệp trước khi hoàn tất thao tác đọc. |
| `WriteZero` | Lệnh ghi hoàn tất với không byte nào được ghi. |
| `OutOfMemory` | Cạn kiệt bộ nhớ cấp phát hoặc bộ nhớ nhân (`ENOMEM`). |
| `Unsupported` | Thao tác không được hỗ trợ trên nền tảng đích hiện tại. |
| `Other` | Lỗi hệ điều hành hoặc I/O chưa được phân loại (kiểm tra `e.message()`). |

`IoError` triển khai `Display`, nên `f"{e}"` tạo ra thông báo chẩn đoán dễ đọc. Xem [language/error-handling](/vi/docs/language/error-handling) để biết các mẫu lan truyền lỗi.

## Kiểm thử với hệ thống tệp ảo {#testing-with-a-virtual-filesystem}

`core.io.fs` và `core.io.file` gọi trực tiếp các lời gọi hệ thống tệp của hệ điều hành. Khi bạn muốn kiểm thử đơn vị cô lập quyền truy cập hệ thống tệp mà không chạm vào đĩa, hãy lập trình dựa trên ngữ cảnh chuẩn `FileSystem` trong `core.context.standard` (`read_text`, `read_bytes`, `write_text`, `write_bytes`, `exists`, `remove`, `list_dir`, `create_dir`). Thư viện chuẩn không cung cấp sẵn bộ triển khai trong bộ nhớ, vì vậy các bài kiểm thử tự cung cấp triển khai gọn nhẹ dựa trên ánh xạ (map):

```verum
mount core.context.standard.FileSystem;

type InMemoryFs is {
    files: Map<Text, Text>,
};

fn load_config() -> Result<Text, Text> using [FileSystem] {
    FileSystem.read_text("/etc/config.toml")
}
```

Gắn kết triển khai kiểm thử của bạn bằng `provide FileSystem = ... in { ... }` để các hàm gọi được định kiểu với `using [FileSystem]` đọc từ bộ nhớ thay vì hệ thống tệp của máy chủ.

## Xem thêm {#see-also}

- **[`stdlib/io`](/vi/docs/stdlib/io)** — `Read`, `Write`, `BufRead`, `BufReader`, `BufWriter`, và `AsyncFile`.
- **[`stdlib/text`](/vi/docs/stdlib/text)** — `Text.from_utf8`, duyệt dòng và các hàm trợ giúp mã hóa.
- **[`stdlib/sys`](/vi/docs/stdlib/sys)** — đường dẫn, biến môi trường và bộ mô tả tệp.
- **[Hướng dẫn công cụ CLI](/vi/docs/tutorials/cli-tool)** — một dự án kết hợp vào/ra tệp với cấu hình và báo cáo.
