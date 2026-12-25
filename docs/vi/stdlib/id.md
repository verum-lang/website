---
sidebar_position: 10
title: "id — định danh duy nhất"
description: "UUID, ULID, NanoID và Snowflake. Không phải các phần tử nguyên thủy của ngôn ngữ — chúng đọc đồng hồ và lấy entropy."
status: partial
locale: "vi"
canonicalId: "stdlib/id"
canonicalSha256: "6ec048fdc6e4c68d"
slug: "/vi/docs/stdlib/id"
---

# `core.id` — định danh duy nhất {#core-id-unique-identifiers}

Các bộ sinh định danh không được phép trùng lặp.

Chúng từng nằm trong `core/base/` cho đến khi quy luật vành (ring law) của thư viện chuẩn chỉ ra
hệ quả: `base` là vành 0, vốn từ vựng riêng của ngôn ngữ, còn các
mô-đun này gắn kết `core.time.system_time` (vành 2). `core.base.snowflake`
từng ngụ ý rằng một Snowflake ID là phần tử nguyên thủy của NGÔN NGỮ,
ngang hàng với `Maybe` và `Result`. Thực tế không phải vậy — nó là một dấu thời gian, một mã máy
và một số thứ tự.

| mô-đun | cấu trúc |
|---|---|
| `core.id.uuid` | UUID theo RFC 9562 |
| `core.id.ulid` | sắp xếp được theo từ điển, có tiền tố dấu thời gian (Crockford base32) |
| `core.id.nanoid` | ngắn gọn, an toàn với URL, chỉ dùng entropy — 21 ký tự, 126 bit |
| `core.id.snowflake` | 64-bit: dấu thời gian + máy + số thứ tự |

## Bảng chữ cái NanoID {#nanoid-alphabets}

`generate_with_alphabet(alphabet, n)` nhận một lát cắt byte UTF-8 với tối đa 256 ký hiệu. Mỗi ký hiệu được lấy mẫu là một giá trị vô hướng Unicode nguyên vẹn. Với bảng chữ cái `é` và độ dài yêu cầu bằng 4, kết quả là `éééé`. Một bảng chữ cái sai định dạng hoặc vượt quá kích thước sẽ gây panic trước khi bộ sinh yêu cầu entropy. Bảng chữ cái rỗng hoặc độ dài yêu cầu không dương sẽ trả về văn bản rỗng.

## Định dạng văn bản ULID {#ulid-text-format}

`Ulid.parse` và `parse` cùng đọc 26 chữ số Crockford Base32. Cả hai đều chấp nhận đầu vào chữ thường cùng các bí danh I và L cho 1 và O cho 0. Chữ số đầu tiên phải giải mã thành từ 0 đến 7. Giá trị lớn hơn trả về `UlidError.Overflow`. Bộ định dạng xuất ra các chữ số chữ hoa với dấu thời gian đi trước toàn bộ 10 byte entropy theo thứ tự mạng. [Đặc tả ULID](https://github.com/ulid/spec#overflow-errors-when-parsing-base32-strings)

```verum
mount core.id.ulid.{Ulid, UlidError};

fn main() {
    let value = Ulid.parse(&"014d2pf2db20s58xmrqbefw492").unwrap();
    assert(value.timestamp_ms() == 0x0123456789ab);
    assert(value.to_text().eq("014D2PF2DB20S58XMRQBEFW492"));
    assert(Ulid.parse(&"80000000000000000000000000") is Result.Err(UlidError.Overflow));
}
```

## Thứ tự UUID {#uuid-ordering}

`Uuid` cài đặt `Clone`, `Eq` và `Ord`. Phép so sánh kiểm tra 16 byte theo thứ tự mạng theo thứ tự từ điển. Ví dụ, `7fffffff-ffff-ffff-ffff-ffffffffffff` đứng trước `80000000-0000-0000-0000-000000000000`. Thứ tự tương tự cũng áp dụng khi UUID định danh các nguồn trong một tập MySQL GTID.

## Giải mã Snowflake {#snowflake-decoding}

`parse(id, epoch_ms)` giải mã một định danh Snowflake 64-bit thành giá trị `SnowflakeParts` có các trường ở phạm vi riêng tư. Bên gọi kiểm tra các thành phần đã giải mã thông qua các phương thức truy cập chỉ đọc công khai `parts.timestamp_ms()`, `parts.worker_id()` và `parts.sequence()`; việc đọc hoặc thay đổi trực tiếp trường sẽ thất bại khi kiểm tra khả năng hiển thị (`E202`). `SnowflakeParts` cài đặt `PartialEq`, `Eq` và `Debug`.

```verum
mount core.id.snowflake.{Snowflake, parse, DEFAULT_EPOCH_MS};

fn main() {
    let mut generator = Snowflake.using_default_epoch(7_u64).unwrap();
    let id = generator.next_id().unwrap();
    let parts = parse(id, DEFAULT_EPOCH_MS);
    let again = parse(id, DEFAULT_EPOCH_MS);

    assert(parts.timestamp_ms() >= DEFAULT_EPOCH_MS);
    assert(parts.worker_id() == 7_u64);
    assert(parts.sequence() == 0_u64);
    assert(parts == again);
}
```

## Định danh không phải là bí mật {#an-identifier-is-not-a-secret}

Cả bốn đều lấy nguồn từ [`core.random.secure`](/vi/docs/stdlib/random), nên
entropy được đảm bảo. Đó là thuộc tính của BỘ SINH, không phải của
định dạng: `ulid` và `snowflake` nhúng sẵn dấu thời gian theo thiết kế và tiết lộ
thời điểm tạo ra chúng cho bất kỳ ai nắm giữ định danh. Nếu bạn cần một giá trị mà
người quan sát không thể đối chiếu tương quan, `nanoid` không mang cấu trúc — hoặc bạn tự lấy
các byte trực tiếp.

Không có loại nào trong số này là hàm băm. Để định địa chỉ theo nội dung, hãy xem
[`core.hash.crypto`](/vi/docs/stdlib/hash); đối với thẻ có khóa, hãy xem
[`core.mac`](/vi/docs/stdlib/mac).

## Trạng thái từng mô-đun {#per-module-status}

| tệp | trạng thái | chi tiết |
|---|---|---|
| `uuid.vr`            | **partial** | [core-tests/base/uuid](https://github.com/verum-lang/verum/tree/main/core-tests/base/uuid) — `Uuid.parse` và `Uuid.from_bytes` đã ổn định.  |
| `ulid.vr` | **partial** | `Ulid.new()`, `Ulid.now()` và `generate()` đọc đồng hồ hệ thống và 10 byte entropy từ hệ điều hành. Lỗi entropy sẽ dừng việc sinh định danh. Trình thông dịch hỗ trợ sinh, định dạng, phân tích cú pháp và khởi tạo tường minh từ các thành phần. Việc biên dịch native đối với tham số mảng cố định trong `Ulid.from_parts` đòi hỏi hỗ trợ lưu trữ tham số của nó. [Các bài kiểm tra tuân thủ ULID](https://github.com/verum-lang/verum/tree/main/core-tests/base/ulid) |
| `nanoid.vr` | **partial** | [Các bài kiểm tra NanoID](https://github.com/verum-lang/verum/tree/main/core-tests/base/nanoid) bao phủ bảng chữ cái và độ dài an toàn với URL mặc định. Bộ sinh tùy chỉnh kiểm tra bảng chữ cái UTF-8 của nó và lấy mẫu một ký tự cho mỗi vị trí đầu ra. |
| `snowflake.vr`       | **partial** | [core-tests/base/snowflake](https://github.com/verum-lang/verum/tree/main/core-tests/base/snowflake) — các bộ kiểm thử đơn vị, thuộc tính, tích hợp và hồi quy đều đạt trên cả trình thông dịch và AOT native. Các hành vi được bao phủ gồm kiểm tra hợp lệ của `Snowflake.new`, các hằng số bố cục, các biến thể `SnowflakeError` và phép so sánh bằng của chúng, đồng nhất thức phân tích rồi dựng lại, cùng các phương thức truy cập chỉ đọc và phép so sánh bằng của `SnowflakeParts`. |
