---
sidebar_position: 5
title: archive
description: "Tạo và xác thực kho lưu trữ tar USTAR/GNU/PAX (core.archive.tar), kiểm tra góc nhìn ArchiveEntry và TarEntry, cưỡng chế đọc nghiêm ngặt có giới hạn và kết hợp với core.compress."
status: partial
status_detail: "Ghi tar USTAR/GNU/PAX, đọc nghiêm ngặt có giới hạn, các lượt khứ hồi phổ quát Archive/TarFormat và kết hợp đường ống gzip được bao phủ dưới trình thông dịch trên core-tests/archive/{tar,mod}; tính tương đương AOT gốc và các định dạng zip/ar/cpio vẫn đang được theo dõi."
locale: "vi"
canonicalId: "stdlib/archive"
canonicalSha256: "8e784b7f56b96964"
slug: "/vi/docs/stdlib/archive"
---

# `core.archive` — Đóng gói kho lưu trữ tệp {#core-archive-file-archive-packaging}

`core.archive` cung cấp chức năng đóng gói kho lưu trữ nhiều tệp tại **Ring 4 (language-services)**. Mô-đun tách biệt việc đóng gói (`List<Entry> -> List<Byte>`) khỏi việc nén luồng byte ([`core.compress`](/vi/docs/stdlib/compress)): `core.archive.tar` đọc và ghi các luồng tar không nén, còn bên gọi tự bọc hoặc mở bọc các tầng gzip hoặc zstd một cách tường minh.

Hãy sử dụng `core.archive.tar.read_archive_strict` kèm theo `TarReadLimits` tường minh bất cứ khi nào đọc các kho lưu trữ không đáng tin cậy. Hàm này xác thực toàn bộ cấu trúc khung, cận số học, phần mở rộng và phần đệm số không trước khi trả về bất kỳ mục nhập nào.

## Bố cục mô-đun {#module-layout}

| Mô-đun | Các thành phần xuất |
| --- | --- |
| `core.archive` | `public module tar`, giao thức `Archive`, `ArchiveEntry` (và các getter), `ArchiveEntryKind`, `ArchiveAlgorithm`, `ArchiveError`, `TarFormat`, `tar_format`, `adapter_for`, `tar_entry_to_universal`, `universal_to_tar_entry`, `archive_algorithm_tag`, `archive_algorithm_extensions`, các hàm tạo phổ quát (`entry_for_file`, `entry_for_directory`, `entry_for_symlink`), các mục xuất lại không có tiền tố `TarEntry`/`EntryType`/`TarError`/`TarReadLimits`/`TarReadLimit`/`TarReadError`, và các hàm xuất lại có tiền tố `tar_` (`tar_read_archive`, `tar_read_archive_strict`, `tar_write_archive`, và các hàm dựng mục nhập) từ `core.archive.tar`. |
| `core.archive.tar` | `TarEntry` (và các getter), `EntryType`, `entry_type_byte`, `TarError`, `TarReadLimits`, `TarReadLimit`, `TarReadError`, `read_archive_strict`, `read_archive`, `write_archive`, `entry_for_file`, `entry_for_directory`, `entry_for_symlink`, `entry_for_symlink_with_mode`, `entry_for_hardlink`. |

## Chọn API kho lưu trữ {#choosing-an-archive-api}

| Nhu cầu | API | Ghi chú an toàn / giới hạn |
| --- | --- | --- |
| Đọc các kho lưu trữ tar không đáng tin cậy hoặc từ nguồn bên ngoài | `read_archive_strict(bytes, &limits)` | Cưỡng chế `TarReadLimits` tường minh (byte đầu vào, mục nhập, nội dung, phần mở rộng PAX, phần đệm cuối) trước khi trả về bất kỳ mục nhập nào |
| Đọc các bộ đệm tar nội bộ đáng tin cậy | `read_archive(bytes)` | Bộ giải mã tiện lợi không cần tinh chỉnh hạn mức tài nguyên tùy biến |
| Ghi các kho lưu trữ tar khả chuyển (kể cả đường dẫn dài) | `write_archive(&entries)` | Phát ra các phần đầu USTAR kèm hai khối toàn số không kết thúc; tự động thêm phần đầu PAX đứng trước khi đường dẫn vượt quá 155 + 100 byte |
| Tạo hoặc giải nén các gói `.tar.gz` / `.tar.zst` | `core.archive.tar` + [`core.compress`](/vi/docs/stdlib/compress) (`Gzip` / `Zstd`) | Luôn giới hạn đầu ra giải nén trước (`Gzip.decode_single` / `Zstd.decode`), sau đó truyền các byte đã giải nén cho `read_archive_strict` |
| Viết các đường ống lưu trữ độc lập định dạng | Giao thức `Archive` + `TarFormat` / `adapter_for` | Sử dụng các lớp trừu tượng phổ quát `ArchiveEntry`, `ArchiveEntryKind` và `ArchiveAlgorithm` |

## Bắt đầu nhanh: tạo và xác thực nghiêm ngặt một kho lưu trữ tar {#quick-start}

Chương trình hoàn chỉnh dưới đây tạo một kho lưu trữ tar chứa một mục nhập nhị phân và xác thực nó bằng `TarReadLimits` tường minh (chạy với `verum run --tier interpret`):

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

## Kết hợp `core.archive` với `core.compress` (`.tar.gz` / `.tar.zst`) {#composing-core-archive-with-core-compress-tar-gz-tar-zst}

`core.archive` chủ ý giữ việc nén trực giao với đóng gói. Để tạo và giải nén an toàn một gói `.tar.gz`, hãy mã hóa các byte tar bằng `core.compress.mod_gzip.Gzip.encode` khi ghi, và giải mã bằng `Gzip.decode_single` có giới hạn trước khi truyền các byte đã giải nén cho `read_archive_strict` khi đọc:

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

Hoán đổi `Gzip.encode` / `Gzip.decode_single` lấy `core.compress.mod_zstd.Zstd.encode` / `Zstd.decode` để tạo và xác thực các gói `.tar.zst` theo cùng kỷ luật giới hạn hai giai đoạn.

## `core.archive.tar` — Các mục nhập tar, kiểu và ghi dữ liệu {#core-archive-tar-tar-entries-types-and-writing}

### Các trường và góc nhìn mượn của `TarEntry` {#tarentry-borrowed-views}

Tất cả mười trường của `TarEntry` (`public path: Text`, `public mode: Int`, `public uid: Maybe<Int>`, `public gid: Maybe<Int>`, `public uname: Text`, `public gname: Text`, `public mtime: Int`, `public entry_type: EntryType`, `public content: List<Byte>`, `public size: Int`) đều là `public`, và `TarEntry` cũng cung cấp các phương thức góc nhìn mượn để bên gọi có thể kiểm tra đường dẫn, loại mục nhập và tải trọng nhị phân theo tham chiếu mà không cần sao chép:

| Phương thức | Kiểu trả về | Ý nghĩa |
| --- | --- | --- |
| `path()` | `&Text` | Đường dẫn trong kho lưu trữ dùng dấu phân cách `/` (chưa xác thực; bên gọi phải chuẩn hóa/sàng lọc trước khi giải nén ra đĩa). |
| `entry_type()` | `&EntryType` | Tệp thông thường, thư mục, liên kết tượng trưng/liên kết cứng (mang đích `&Text`) hoặc kiểu tar đặc biệt. |
| `content()` | `&List<Byte>` | Tải trọng nhị phân chính xác (chỉ khác rỗng đối với tệp thông thường). |
| `mode()` | `Int` | Các bit quyền POSIX (ví dụ `0o644` hoặc `0o755`). |
| `mtime()` | `Int` | Thời gian chỉnh sửa tính bằng giây Unix. |

### `EntryType` và các hàm tạo {#entrytype-and-constructors}

`EntryType` có chín biến thể (`RegularFile`, `Directory`, `Symlink(Text)`, `Hardlink(Text)`, `CharDevice`, `BlockDevice`, `Fifo`, `PaxExtendedHeader`, `PaxGlobalHeader`), được ánh xạ tới các byte ASCII typeflag USTAR chuẩn tắc (`'0'`, `'5'`, `'2'`, `'1'`, `'3'`, `'4'`, `'6'`, `'x'`, `'g'`) thông qua `entry_type_byte(&EntryType) -> Byte`.

| Hàm tạo (`core.archive.tar`) | Chữ ký | Ghi chú |
| --- | --- | --- |
| `entry_for_file` | `(path: Text, content: List<Byte>, mode: Int, mtime: Int) -> TarEntry` | Tệp thông thường; đặt `size = content.len()`, `uid/gid = Some(0)`. |
| `entry_for_directory` | `(path: Text, mode: Int, mtime: Int) -> TarEntry` | Mục nhập thư mục với nội dung rỗng. |
| `entry_for_symlink` | `(path: Text, target: Text, mtime: Int) -> TarEntry` | Liên kết tượng trưng dùng quyền quy ước `0o777`. |
| `entry_for_symlink_with_mode` | `(path: Text, target: Text, mode: Int, mtime: Int) -> TarEntry` | Liên kết tượng trưng bảo toàn quyền POSIX tường minh. |
| `entry_for_hardlink` | `(path: Text, target: Text, mode: Int, mtime: Int) -> TarEntry` | Liên kết cứng lưu trữ `target` mà không truy cập hệ thống tệp. |

`write_archive(entries: &List<TarEntry>) -> Result<List<Byte>, TarError>` phát ra các phần đầu USTAR kèm hai khối toàn số không 512 byte kết thúc. Các đường dẫn không thể tách trên ranh giới `/` thành tiền tố 155 byte và tên 100 byte sẽ tự động nhận thêm một phần đầu mở rộng PAX cục bộ đứng trước mang `path`.

`TarError` (9 biến thể, triển khai `Display`, `Debug`, `Clone`, `PartialEq`, và `Eq`): `TruncatedArchive`, `BadMagic`, `InvalidNumeric(Text)`, `InvalidChecksum`, `UnsupportedTypeflag(Byte)`, `NameTooLong`, `PaxParseError(Text)`, `InvalidUtf8`, `UnexpectedEof`.

## Đọc nghiêm ngặt toàn bộ luồng {#strict-complete-stream-reading}

`read_archive_strict(bytes: &[Byte], limits: &TarReadLimits) -> Result<List<TarEntry>, TarReadError>` xác thực toàn bộ bộ đệm tar không nén dựa trên một hồ sơ tường minh và ngân sách tài nguyên trước khi trả về bất kỳ mục nhập nào.

**Hồ sơ được chấp nhận:**

- Phần đầu 512 byte đúng chuẩn USTAR (`"ustar\000"`) và GNU (`"ustar  \0"`) với tổng kiểm tra đã xác minh và các trường số bát phân hoặc nhị phân GNU không âm.
- Tệp thông thường (`'0'` / NUL), thư mục (`'5'`), liên kết cứng (`'1'`) và liên kết tượng trưng (`'2'`).
- Phần mở rộng đường dẫn dài (`'L'`) và liên kết dài (`'K'`) của GNU (phải kết thúc bằng một byte NUL duy nhất và không chứa byte NUL lồng bên trong).
- Tối đa một phần đầu PAX cục bộ (`'x'`) cho mỗi mục nhập, giới hạn ở `path`, `linkpath`, `size`, `uid`, `gid`, `uname`, `gname` và `mtime` số nguyên. `size` của PAX chi phối tải trọng và phần đệm của mục nhập, không bao giờ chi phối phần thân của chính phần đầu mở rộng.

**Đầu vào bị từ chối:**

- PAX toàn cục (`'g'`), tệp thưa (sparse file), thiết bị ký tự/khối, FIFO, typeflag không xác định và các khóa PAX không xác định.
- Văn bản không phải UTF-8, byte NUL lồng bên trong phần mở rộng, các ghi đè GNU/PAX trùng lặp hoặc xung đột, phần mở rộng mồ côi, mục nhập không phải tệp có tải trọng khác không, số âm hoặc phân số, và các trường nhị phân GNU có bit dấu được bật.
- Phần đệm tải trọng khác không, thiếu khối kết thúc số không hoặc khối kết thúc đứng đơn lẻ, và dữ liệu dư thừa khác không hoặc không căn chỉnh theo khối.

### `TarReadLimits`, `TarReadLimit` và `TarReadError` {#tarreadlimits-tarreadlimit-and-tarreaderror}

Mọi trường của `TarReadLimits` đều công khai và phải không âm (`0` cấm tài nguyên đó; ngay cả một kho lưu trữ rỗng hợp lệ cũng yêu cầu `max_input_bytes >= 1024` cho hai khối kết thúc số không). `TarReadLimits` triển khai `Default` (64 MiB đầu vào/tổng nội dung, 10.000 mục nhập/phần mở rộng, 16 MiB mỗi mục nhập, 1 MiB byte phần mở rộng, 4 KiB văn bản, 10 KiB phần đệm dư cuối), `Clone`, `PartialEq`, `Eq`, và `Debug`:

| Trường `TarReadLimits` | Biến thể `TarReadLimit` tương ứng | Ngân sách được kiểm soát |
| --- | --- | --- |
| `max_input_bytes` | `InputBytes` | Tổng độ dài bộ đệm đầu vào không nén. |
| `max_entries` | `EntryCount` | Số mục nhập trả về (không tính phần đầu mở rộng). |
| `max_entry_bytes` | `EntryBytes` | Kích thước tải trọng của bất kỳ mục nhập đơn lẻ nào được trả về. |
| `max_total_content_bytes` | `TotalContentBytes` | Tổng số byte tải trọng trên tất cả các mục nhập được trả về. |
| `max_extensions` | `ExtensionCount` | Số lượng phần đầu mở rộng PAX / GNU. |
| `max_extension_bytes` | `ExtensionBytes` | Tổng số byte tải trọng trên tất cả các phần đầu mở rộng. |
| `max_text_bytes` | `TextBytes` | Độ dài byte của bất kỳ đường dẫn, đích liên kết hoặc chuỗi chủ sở hữu đã giải mã nào. |
| `max_trailing_padding_bytes` | `TrailingPaddingBytes` | Số khối số không nguyên vẹn được phép xuất hiện sau hai khối kết thúc bắt buộc. |

`TarReadLimit` triển khai `Clone`, `PartialEq`, và `Eq`. `TarReadError` (11 biến thể, triển khai `Display`, `Debug`, `Clone`, `PartialEq`, và `Eq`): `Format(TarError)`, `InvalidLimits`, `LimitExceeded(TarReadLimit)`, `InvalidPadding`, `MissingTerminator`, `InvalidTerminator`, `TrailingData`, `InvalidExtension(Text)`, `ConflictingExtension(Text)`, `OrphanExtension`, `UnsupportedPaxKey(Text)`.

### Tiếp nhận ứng dụng và bộ đọc dễ dãi {#application-admission-and-the-permissive-reader}

:::caution{title="Xác thực định dạng nghiêm ngặt không đồng nghĩa với an toàn khi giải nén"}
`read_archive_strict` chỉ xác thực cấu trúc khung trên đường truyền và giới hạn tài nguyên. Trước khi giải nén một kho lưu trữ không đáng tin cậy ra đĩa, ứng dụng phải độc lập từ chối đường dẫn tuyệt đối, thành phần duyệt ngược `..`, đường dẫn tệp/thư mục trùng lặp hoặc xung đột và các liên kết tượng trưng/liên kết cứng ngoài ý muốn, đồng thời giới hạn độ phình nén trước khi phân tích tar. Xem [kho lưu trữ mã nguồn](/vi/docs/tooling/cog-packages#source-archive) để biết các bước kiểm tra khi phát hành Cog.
:::

`read_archive(bytes: &[Byte]) -> Result<List<TarEntry>, TarError>` giữ hành vi phân khung dễ dãi kiểu cũ (chấp nhận thiếu khối kết thúc và phần đầu PAX toàn cục mà không có giới hạn tài nguyên). `TarFormat.unpack` ủy quyền cho `read_archive`; hãy gọi trực tiếp `read_archive_strict` bất cứ khi nào cần xác thực tiếp nhận nghiêm ngặt.

## Giao thức `Archive` phổ quát và `ArchiveEntry` {#universal-archive-protocol-and-archiveentry}

`core.archive` định nghĩa một tầng trung lập định dạng trên `ArchiveEntry` và giao thức `Archive`:

```verum
public type Archive is protocol {
    fn algorithm(&self) -> ArchiveAlgorithm;
    fn pack(&self, entries: &List<ArchiveEntry>) -> Result<List<Byte>, ArchiveError>;
    fn unpack(&self, bytes: &[Byte]) -> Result<List<ArchiveEntry>, ArchiveError>;
};
```

### Bộ truy cập và hàm tạo `ArchiveEntry` {#archiveentry-accessors-and-constructors}

`ArchiveEntry` lưu các trường ở chế độ riêng tư và công khai năm bộ truy cập chỉ đọc:

| Phương thức | Kiểu trả về | Ý nghĩa |
| --- | --- | --- |
| `path()` | `&Text` | Đường dẫn mục nhập bên trong kho lưu trữ. |
| `mode()` | `Int` | Các bit quyền POSIX (ví dụ `0o644`). |
| `mtime()` | `Int` | Thời gian chỉnh sửa tính bằng giây Unix (`0` nếu chưa đặt). |
| `kind()` | `&ArchiveEntryKind` | `ArchiveRegularFile`, `ArchiveDirectory`, `ArchiveSymlink(Text)` hoặc `ArchiveHardlink(Text)`. |
| `content()` | `&List<Byte>` | Các byte tải trọng tệp (khác rỗng đối với tệp thông thường). |

Khởi tạo các mục nhập phổ quát bằng `core.archive.{entry_for_file, entry_for_directory, entry_for_symlink}` (gốc mô-đun cũng xuất lại các hàm tạo riêng cho tar dưới tên `tar_entry_for_file`, `tar_entry_for_directory`, `tar_entry_for_symlink`, `tar_entry_for_symlink_with_mode`, `tar_entry_for_hardlink`, `tar_read_archive` và `tar_write_archive`).

### Ví dụ minh họa `Archive` phổ quát {#universal-archive-worked-example}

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

### Chuyển đổi `TarEntry` ↔ `ArchiveEntry` {#tarentry-archiveentry-conversion}

| Hàm | Chữ ký | Ghi chú |
| --- | --- | --- |
| `tar_entry_to_universal` | `fn tar_entry_to_universal(t: &TarEntry) -> Result<ArchiveEntry, ArchiveError>` | Bảo toàn đường dẫn, quyền, mtime, nội dung và các đích liên kết được hỗ trợ. Từ chối thiết bị, FIFO và các loại PAX với `ArchiveError.InvalidEntry`. Bỏ qua `uid`, `gid`, `uname` và `gname`. |
| `universal_to_tar_entry` | `fn universal_to_tar_entry(e: &ArchiveEntry) -> TarEntry` | Tái tạo một `TarEntry` với siêu dữ liệu chủ sở hữu mặc định (`uid/gid = Some(0)`, `uname`/`gname` rỗng). |

### Điều phối thuật toán {#algorithm-dispatch}

`tar_format() -> TarFormat` khởi tạo bộ điều hợp tar cụ thể triển khai `Archive`. `adapter_for(a: ArchiveAlgorithm) -> Result<Heap<dyn Archive>, ArchiveError>` trả về `ArchiveError.UnsupportedAlgorithm` đối với các định dạng chưa được hiện thực; lưu ý rằng ép kiểu động `Heap<dyn Archive>` có thể thất bại ở bước kiểm tra mã nguồn nghiêm ngặt, vì vậy hãy ưu tiên dùng trực tiếp `tar_format()`.

| `ArchiveAlgorithm` | `archive_algorithm_tag` | `archive_algorithm_extensions` | Bộ điều hợp cụ thể |
| --- | --- | --- | --- |
| `Tar` | `"tar"` | `["tar"]` | `TarFormat` |
| `Zip` | `"zip"` | `["zip", "jar"]` | Chưa hiện thực (`UnsupportedAlgorithm`) |
| `Ar` | `"ar"` | `["a", "ar"]` | Chưa hiện thực (`UnsupportedAlgorithm`) |
| `Cpio` | `"cpio"` | `["cpio"]` | Chưa hiện thực (`UnsupportedAlgorithm`) |

`ArchiveEntry`, `ArchiveEntryKind`, `ArchiveAlgorithm`, và `ArchiveError` đều triển khai `Clone`, `PartialEq`, và `Eq`; `TarFormat` triển khai `Default`, `Clone`, và `Debug`. `ArchiveError` cũng triển khai `Display` và `Debug`: `Format(Text)`, `UnsupportedAlgorithm(ArchiveAlgorithm)`, `InvalidEntry(Text)`.

## Trạng thái {#status}

| Tệp | Trạng thái | Ghi chú |
| --- | --- | --- |
| `mod.vr` | **partial** | [core-tests/archive/mod](https://github.com/verum-lang/verum/tree/main/core-tests/archive/mod) — giao thức `Archive` phổ quát, `TarFormat`, `ArchiveEntry`, các chuyển đổi, `TarReadLimits.default()`, và kết hợp `.tar.gz` được bao phủ dưới trình thông dịch. |
| `tar.vr` | **partial** | [core-tests/archive/tar](https://github.com/verum-lang/verum/tree/main/core-tests/archive/tar) — bộ ghi USTAR/GNU/PAX, bộ đọc nghiêm ngặt có giới hạn, các góc nhìn mục nhập và phân loại lỗi được bao phủ dưới trình thông dịch. |

## Xem thêm {#see-also}

- [`core.compress`](/vi/docs/stdlib/compress) — các bộ giải mã/mã hóa gzip, Brotli, Zstd và LZ4 kết hợp quanh các luồng lưu trữ.
- [`core.encoding`](/vi/docs/stdlib/encoding) — các định dạng tuần tự hóa dữ liệu có cấu trúc.
- [`core.io`](/vi/docs/stdlib/io) — các nguyên thủy I/O luồng byte.
- [Kho lưu trữ mã nguồn Cog](/vi/docs/tooling/cog-packages#source-archive) — bố cục kho lưu trữ gói và kiểm tra bản kê khai.
