---
sidebar_position: 5
title: archive
description: "Tạo kho lưu trữ tar, kiểm tra góc nhìn mục nhập dạng mượn và xác thực toàn bộ luồng lưu trữ có giới hạn."
status: regression-only
locale: "vi"
canonicalId: "stdlib/archive"
canonicalSha256: "d864643dbbf15478"
slug: "/vi/docs/stdlib/archive"
---

# `core.archive` — Đóng gói kho lưu trữ tệp {#core-archive-file-archive-packaging}

Một kho lưu trữ nhóm các mục nhập có tên vào trong một luồng byte duy nhất.
Việc nén được tách riêng: `core.archive.tar` đọc và ghi các byte tar;
`core.compress.mod_gzip.Gzip` giải mã các byte gzip trước khi các byte đó
đi tới bộ đọc tar.

Hãy sử dụng `read_archive_strict` để xác thực toàn bộ đầu vào. Hàm này kiểm tra
cấu trúc khung và giới hạn tài nguyên trước khi trả về các mục nhập. Bên gọi
vẫn phải xác thực đường dẫn, loại mục nhập và siêu dữ liệu ứng dụng trước khi
sử dụng một kho lưu trữ không đáng tin cậy.

## Tạo và kiểm tra kho lưu trữ tar {#create-and-inspect-a-tar-archive}

Chương trình hoàn chỉnh dưới đây ghi một mục nhập tệp nhị phân và đọc lại nó
với các giới hạn tường minh. Hãy chạy bằng `verum run --tier interpret` trong một dự án.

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

Ví dụ này kiểm thử việc thực thi bằng trình thông dịch. Nó không khẳng định
hỗ trợ AOT thuần cho mọi thao tác lưu trữ.

## Góc nhìn mục nhập dạng mượn {#borrowed-entry-views}

`TarEntry` lưu trữ các trường của nó ở chế độ riêng tư. Các hàm truy cập mượn
những giá trị được lưu; việc đọc đường dẫn, loại hay tải trọng không đòi hỏi
phải sao chép toàn bộ mục nhập.

| Phương thức | Kiểu trả về | Ý nghĩa |
|---|---|---|
| `path()` | `&Text` | Đường dẫn lưu trữ, sử dụng dấu phân cách `/`. |
| `entry_type()` | `&EntryType` | Tệp thông thường, thư mục, liên kết hoặc một loại tar khác. |
| `content()` | `&List<Byte>` | Tải trọng nhị phân chính xác. |
| `mode()` | `Int` | Các bit chế độ POSIX. |
| `mtime()` | `Int` | Thời gian sửa đổi tính theo giây Unix. |

Hãy giữ góc nhìn dạng mượn trong phạm vi vòng đời của mục nhập sở hữu nó. Hãy
tạo một bản sao tường minh khi giá trị cần sống lâu hơn chủ sở hữu đó. Kiểm tra
`EntryType.Symlink(target)` và `EntryType.Hardlink(target)` để đọc đích của
liên kết; một liên kết không phải là tệp thông thường.

## Các hàm khởi tạo và ghi dữ liệu {#constructors-and-writing}

Các hàm sau nằm trong `core.archive.tar` và trả về `TarEntry`:

| Hàm khởi tạo | Tham số |
|---|---|
| `entry_for_file` | `path: Text`, `content: List<Byte>`, `mode: Int`, `mtime: Int` |
| `entry_for_directory` | `path: Text`, `mode: Int`, `mtime: Int` |
| `entry_for_symlink` | `path: Text`, `target: Text`, `mtime: Int`; chế độ mặc định là `0o777`. |
| `entry_for_symlink_with_mode` | `path: Text`, `target: Text`, `mode: Int`, `mtime: Int` |
| `entry_for_hardlink` | `path: Text`, `target: Text`, `mode: Int`, `mtime: Int` |

`write_archive(&List<TarEntry>)` trả về `Result<List<Byte>, TarError>` chứa
các byte tar chưa nén. Hàm này không ghi tệp, không nén kết quả và không cấp
quyền giải nén các mục nhập. Để bọc các byte tar trong định dạng gzip, hãy truyền
chúng cùng với mức nén và bộ đệm đầu ra tới [`Gzip.encode`](/vi/docs/stdlib/compress).

## Đọc toàn luồng nghiêm ngặt {#strict-complete-stream-reading}

`read_archive_strict(bytes: &[Byte], limits: &TarReadLimits)` trả về
`Result<List<TarEntry>, TarReadError>`. Hồ sơ được hỗ trợ của hàm bao gồm:

- Phần đầu USTAR và GNU chính xác, bao gồm số bát phân không âm có kiểm tra và số nhị phân GNU.
- Tệp thông thường, thư mục, liên kết tượng trưng và liên kết cứng.
- Phần mở rộng đường dẫn dài và liên kết dài của GNU.
- Một phần đầu PAX cục bộ cho mỗi mục nhập, với các trường `path`, `linkpath`, `size`, `uid`, `gid`,
  `uname`, `gname` và `mtime` số nguyên. PAX `size` điều khiển phần tải trọng vật lý
  và phần đệm của mục nhập kế tiếp.

Đường dẫn và siêu dữ liệu dạng văn bản phải là UTF-8. Bộ đọc từ chối ký tự NUL
nhúng trong các giá trị mở rộng, các phần mở rộng trùng lặp hoặc xung đột, phần
mở rộng mồ côi, PAX toàn cục, tệp thưa (sparse file), thiết bị, FIFO, khóa PAX
không xác định và các cờ loại không được hỗ trợ. Siêu dữ liệu số âm hoặc số thập
phân bị từ chối. Các số nhị phân GNU mơ hồ có bit dấu được bật cũng bị từ chối.

Mọi tải trọng đều cần phần đệm số không đầy đủ. Kho lưu trữ phải kết thúc bằng
hai khối số không; mọi dữ liệu đầu vào còn lại phải chỉ gồm toàn các khối số
không nguyên vẹn nằm trong giới hạn. Không có danh sách mục nhập bộ phận nào
được trả về khi một mục nhập sau hoặc một byte cuối bị lỗi.

### Giới hạn tài nguyên {#resource-limits}

Mọi trường của `TarReadLimits` đều công khai và bắt buộc. Tất cả các giới hạn
đều không âm; giá trị không cấm tài nguyên đó. Một kho lưu trữ rỗng hợp lệ vẫn
cần ít nhất 1024 byte đầu vào cho hai khối kết thúc của nó.

| Trường | Ngân sách |
|---|---|
| `max_input_bytes` | Tổng đầu vào tar chưa nén. |
| `max_entries` | Các mục nhập trả về, không tính các phần đầu mở rộng. |
| `max_entry_bytes` | Số byte tải trọng của một mục nhập trả về. |
| `max_total_content_bytes` | Tổng số byte tải trọng của các mục nhập trả về. |
| `max_extensions` | Số lượng phần đầu mở rộng. |
| `max_extension_bytes` | Tổng số byte tải trọng mở rộng. |
| `max_text_bytes` | Độ dài của một trường văn bản đã giải mã. |
| `max_trailing_padding_bytes` | Phần đệm số không sau hai khối kết thúc bắt buộc. |

Lỗi vượt giới hạn trả về `TarReadError.LimitExceeded(TarReadLimit)` nêu rõ loại
ngân sách. Các lỗi khác phân biệt giữa phần đầu sai định dạng, phần đệm, khối
kết thúc, dữ liệu dư cuối và bản ghi mở rộng. `TarReadError.Format(TarError)`
giữ nguyên lỗi phần đầu hoặc lỗi số gốc; `TarReadError.InvalidLimits` từ chối
một ngân sách âm.

### Tiếp nhận ở tầng ứng dụng {#application-admission}

Việc xác thực định dạng nghiêm ngặt không khiến các đường dẫn trong kho lưu trữ
trở nên an toàn để giải nén. Ứng dụng phải tự kiểm tra độc lập để từ chối đường
dẫn tuyệt đối, vượt cấp thư mục, tên trùng lặp và đường dẫn tệp/thư mục xung
đột, đồng thời quyết định có cho phép liên kết hay không. Đầu vào đã nén cần một
giới hạn bung nén riêng trước khi phân tích. Việc xuất bản cog cũng đòi hỏi sự
khớp nhau về tổng kiểm tra và tệp kê khai; xem
[kho lưu trữ nguồn](/vi/docs/tooling/cog-packages#source-archive).

### Bộ đọc nới lỏng {#permissive-reader}

`read_archive(bytes: &[Byte]) -> Result<List<TarEntry>, TarError>` giữ nguyên
hành vi nới lỏng cũ. Nó không phải là bộ xác thực tiếp nhận: nó không đòi hỏi
cấu trúc khung toàn đầu vào nghiêm ngặt và không cài đặt hồ sơ GNU nghiêm ngặt.
`TarFormat.unpack` sử dụng bộ đọc này; hãy gọi trực tiếp `read_archive_strict`
khi cần hợp đồng nghiêm ngặt.

## Giao thức kho lưu trữ phổ quát {#universal-archive-protocol}

`core.archive.Archive` định nghĩa `algorithm()`, `pack(&List<ArchiveEntry>)` và
`unpack(&[Byte])`. Thao tác đóng gói trả về các byte kho lưu trữ; thao tác mở
gói trả về các mục nhập; cả hai thao tác đều trả về `Result<…, ArchiveError>`.

`ArchiveEntry` lưu trữ riêng tư một đường dẫn, chế độ POSIX, thời gian sửa đổi,
loại và tải trọng nhị phân. `ArchiveEntryKind` biểu diễn tệp thông thường, thư
mục, liên kết tượng trưng và liên kết cứng. Các hàm ở mô-đun cha như
`entry_for_file`, `entry_for_directory` và `entry_for_symlink` khởi tạo các
mục nhập phổ quát. Các hàm tương ứng ở `core.archive.tar` khởi tạo các mục nhập
đặc thù định dạng; mô-đun cha cũng xuất lại các hàm khởi tạo đó với tiền tố `tar_`.

### Bộ chuyển đổi TarEntry ↔ ArchiveEntry {#tarentry-archiveentry-adapters}

| Hàm | Kết quả |
|---|---|
| `tar_entry_to_universal(&TarEntry)` | `Result<ArchiveEntry, ArchiveError>` |
| `universal_to_tar_entry(&ArchiveEntry)` | `TarEntry` |

Các phép chuyển đổi sử dụng các góc nhìn dạng mượn và hàm khởi tạo công khai.
Chúng bảo toàn đường dẫn, chế độ, thời gian sửa đổi, nội dung nhị phân và các
đích liên kết được hỗ trợ. Các loại tar không được hỗ trợ trả về
`ArchiveError.InvalidEntry`; chúng không bao giờ bị gán nhãn lại thành tệp thông
thường. `TarFormat.unpack` lan truyền lỗi đó mà không trả về danh sách mục nhập
phổ quát bộ phận.

Mô hình phổ quát không có các trường UID, GID hoặc tên chủ sở hữu. Các trường đó
bị mất khi chuyển đổi; việc chuyển đổi ngược lại sử dụng giá trị chủ sở hữu mặc
định của các hàm khởi tạo tar. Hãy sử dụng trực tiếp `TarEntry` khi siêu dữ liệu
quyền sở hữu đặc thù định dạng có ý nghĩa quan trọng.

### Điều phối thuật toán {#algorithm-dispatch}

`tar_format() -> TarFormat` khởi tạo bộ điều hợp tar cụ thể. Hàm được khai báo
`adapter_for(ArchiveAlgorithm)` trả về `Result<Heap<dyn Archive>, ArchiveError>`;
phép ép kiểu tổng quát từ heap sang giao thức của nó chưa được xác lập qua các
ví dụ bộ điều hợp cụ thể và có thể không vượt qua kiểm tra mã nguồn nghiêm ngặt.
Hãy sử dụng bộ điều hợp cụ thể khi hàm tạo đó bị từ chối.

| Thuật toán | Thẻ | Phần mở rộng | Bộ điều hợp |
|---|---|---|---|
| `Tar` | `tar` | `tar` | `TarFormat` |
| `Zip` | `zip` | `zip`, `jar` | Chưa cài đặt. |
| `Ar` | `ar` | `a`, `ar` | Chưa cài đặt. |
| `Cpio` | `cpio` | `cpio` | Chưa cài đặt. |

`archive_algorithm_tag` và `archive_algorithm_extensions` nhận
`&ArchiveAlgorithm`; chúng nhận diện định dạng được chọn mà không cần kiểm tra
byte. Các bộ điều hợp không khả dụng trả về
`ArchiveError.UnsupportedAlgorithm(ArchiveAlgorithm)`. Lỗi định dạng sử dụng
`ArchiveError.Format(Text)`; mục nhập không được hỗ trợ sử dụng
`ArchiveError.InvalidEntry(Text)`.

## Tài liệu tham chiếu cài đặt {#implementation-references}

- [Mã nguồn Tar và API công khai](https://github.com/verum-lang/verum/blob/main/core/archive/tar.vr)
- [Các bộ điều hợp kho lưu trữ phổ quát](https://github.com/verum-lang/verum/blob/main/core/archive/mod.vr)
- [Các kiểm soát kho lưu trữ thực thi được](https://github.com/verum-lang/verum/tree/main/core-tests/archive/tar)
