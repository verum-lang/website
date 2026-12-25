---
sidebar_position: 4
title: "Độ ưu tiên HTTP (RFC 9218)"
description: "Giá trị trường Priority có cấu trúc, khung PRIORITY_UPDATE và tích hợp bộ lập lịch."
locale: "vi"
canonicalId: "stdlib/net/http3/priority"
canonicalSha256: "d884a01e18ba6420"
slug: "/vi/docs/stdlib/net/http3/priority"
---

# Độ ưu tiên HTTP — RFC 9218 {#http-priority-rfc-9218}

RFC 9218 định nghĩa một lược đồ độ ưu tiên gọn nhẹ, xuyên phiên bản nhằm
thay thế cây phụ thuộc luồng của HTTP/2. Lược đồ này áp dụng giống nhau
cho HTTP/2 (RFC 9113 §5.3.2) và HTTP/3 (`core.net.h3.priority`).

## Độ ưu tiên định kiểu {#typed-priority}

`DEFAULT_URGENCY` là `3_u8` và `MAX_URGENCY` là `7_u8`.
`H3Priority.default()` trả về mức khẩn cấp `3_u8` với chế độ truyền gia tăng (incremental)
được tắt (`false`). `H3Priority.new(urgency, incremental)` kẹp mức khẩn cấp
vượt quá `7_u8` xuống `7_u8`, với `0_u8` là độ ưu tiên cao nhất và `7_u8` dành cho
lưu lượng nền. Sử dụng `urgency()` và `is_incremental()` để đọc các giá trị,
và `beats(&other)` để so sánh hai độ ưu tiên (mức khẩn cấp thấp hơn thắng; khi bằng nhau sẽ ưu tiên
lưu lượng không gia tăng).

## Header Priority (§4) {#priority-header-4}

Dạng biểu diễn trên đường truyền là một từ điển Structured Field được phát ra trong các header
yêu cầu hoặc phản hồi:

```
priority: u=3, i
priority: u=0               ← khẩn cấp cao nhất, không gia tăng
priority: u=6, i=?0         ← tường minh "không gia tăng"
```

Bộ phân tích và bộ mã hóa:

```verum
mount core.net.h3.priority.{H3Priority, parse_header, encode_header};

fn roundtrip_priority() {
    let p = parse_header("u=0, i".as_bytes()).unwrap();
    assert(p.urgency() == 0_u8);
    assert(p.is_incremental());

    let hdr_value = encode_header(&p);       // các byte header đã mã hóa
    assert(parse_header(hdr_value.as_slice()).unwrap().urgency() == 0_u8);
}
```

Các quy tắc phân tích trong `core.net.h3.priority.parse_header`:

- Thiếu khóa `u` hoặc `i` sẽ lùi về mặc định của RFC 9218 (`urgency = 3_u8`,
  `incremental = false`).
- Giá trị mức khẩn cấp một chữ số ngoài `0..=7` (`u=8`, `u=9`) trả về
  `PriorityParseError.UrgencyOutOfRange(Int)`.
- Bộ phân tích triển khai tập con tối thiểu của RFC 9218 (`u=<chữ số>`, `i`, `i=?1`,
  `i=?0`, và các dấu phẩy phân tách bởi khoảng trắng); khóa từ điển lạ hoặc
  token sai định dạng trả về `PriorityParseError.Malformed`.
- `core.net.weft.h3_priority.PrioritySlot` của Weft (`extract(&req)` /
  `PrioritySlot.from_header_value(bytes)`) lùi về `PrioritySlot.default()`
  bất cứ khi nào header vắng mặt hoặc `parse_header` thất bại. Dùng `is_explicit()` để
  kiểm tra xem một header đã phân tích có được sử dụng hay không, `into_h3_priority()` để lấy
  `H3Priority`, và `before(&other)` để so sánh các khe (slot).

Xem [`priority_rfc9218`](#references).

## Khung PRIORITY_UPDATE (§7) {#priorityupdate-frame-7}

Client và server có thể cập nhật độ ưu tiên của một luồng đang hoạt động hoặc
một lần đẩy bất kỳ lúc nào thông qua khung trên luồng điều khiển:

```
PRIORITY_UPDATE (luồng yêu cầu) — loại khung 0xF0700
PRIORITY_UPDATE (mã đẩy)        — loại khung 0xF0701

Frame Payload {
    Prioritized Element ID (i),     ← stream_id hoặc push_id
    Priority Field Value (..)       ← các byte Structured-Header
}
```

Các loại khung này là số nguyên độ dài biến đổi QUIC 4-byte báo hiệu một
khung mở rộng mà các bên đối tác có thể bỏ qua nếu không hỗ trợ (RFC 9114 §7.2.8).

Các kiểu và hằng số trong `core.net.h3.priority`:

```verum
public type PriorityUpdateTarget is
      RequestStream(UInt64)
    | PushId(UInt64);

public type PriorityUpdate is {
    target: PriorityUpdateTarget,
    field_value: List<Byte>,        // các byte giá trị trường Priority thô
};

implement PriorityUpdate {
    public fn priority(&self) -> Result<H3Priority, PriorityParseError>;
    public fn with_priority(target: PriorityUpdateTarget, p: &H3Priority)
        -> PriorityUpdate;
}

public const PRIORITY_UPDATE_REQUEST: UInt64 = 0xF0700_u64;
public const PRIORITY_UPDATE_PUSH:    UInt64 = 0xF0701_u64;
```

## Tương tác với SETTINGS {#settings-interaction}

RFC 9218 §5.1 định nghĩa `SETTINGS_NO_RFC7540_PRIORITIES` (`0x09`, giá trị `1`) cho
các bên đối tác HTTP/2 để báo hiệu rằng cây phụ thuộc luồng RFC 7540 cũ đã bị
vô hiệu hóa để nhường chỗ cho RFC 9218. HTTP/3 không có cây phụ thuộc luồng RFC 7540,
do đó `core.net.h3.frame` không định nghĩa hằng số riêng cho `0x09`; mọi
mục `0x09` do đối tác công bố đều đi qua trong `H3Settings.extras`.

## Tích hợp bộ lập lịch {#scheduler-integration}

`core.net.h3.priority` là một bộ mã hóa/giải mã đường truyền và mô hình độ ưu tiên — bản thân nó không
tự thực hiện lập lịch hàng đợi gửi. Thứ tự được biểu diễn bởi
`H3Priority.beats(&other)` (và được bao bọc cho bộ xử lý Weft bởi
`PrioritySlot.before(&other)`):

```
1. Mức khẩn cấp thấp hơn được gửi trước.
2. Trong cùng mức khẩn cấp, không gia tăng được gửi trước gia tăng.
3. Các trường hợp bằng nhau cả về mức khẩn cấp lẫn cờ gia tăng sẽ do bộ lập lịch quyết định (ví dụ: round-robin).
```

`core.net.h3.server` và `core.net.h3.client` hiện tại phát phản hồi theo
thứ tự hoàn thành và chưa tự động sắp xếp lại các luồng đầu ra theo `H3Priority`;
các bộ lập lịch và tầng Weft sử dụng `H3Priority` / `PrioritySlot`
một cách tường minh.

## Tài liệu tham khảo {#references}

- `core/net/h3/priority.vr`
- `vcs/specs/L2-standard/net/h3/priority_rfc9218.vr`
- `vcs/specs/L2-standard/net/h3/priority_typecheck.vr`
