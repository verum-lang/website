---
sidebar_position: 4
title: "Độ ưu tiên HTTP (RFC 9218)"
description: "Các giá trị H3Priority định kiểu, phân tích Priority theo Structured-Header, khung PRIORITY_UPDATE và sắp thứ tự của bộ lập lịch."
status: partial
status_detail: "Phân tích cú pháp, mã hóa độ ưu tiên theo RFC 9218 và các kiểu PRIORITY_UPDATE trong core.net.h3.priority có độ bao phủ tuân thủ một phần trên trình thông dịch trong core-tests/net/h3/priority; tính tương đương AOT gốc được theo dõi riêng."
locale: "vi"
canonicalId: "stdlib/net/http3/priority"
canonicalSha256: "e77e15417c15a2ac"
slug: "/vi/docs/stdlib/net/http3/priority"
---

# Độ ưu tiên HTTP — RFC 9218 {#http-priority-rfc-9218}

RFC 9218 định nghĩa một lược đồ ưu tiên HTTP xuyên phiên bản thay thế cho cây phụ thuộc HTTP/2 đã lỗi thời. `core.net.h3.priority` cung cấp bộ phân tích dây, bộ mã hóa, mô hình `H3Priority` định kiểu và các cấu trúc dữ liệu khung `PRIORITY_UPDATE`.

## Bắt đầu nhanh {#quick-start}

```verum
mount core.net.h3.priority.{
    H3Priority, PriorityUpdate, PriorityUpdateTarget,
    parse_header, encode_header,
};

fn main() {
    // Phân tích một header Priority dạng Structured Field và so sánh với mặc định RFC (u=3, i=false).
    let urgent = parse_header("u=0, i".as_bytes()).unwrap();
    assert_eq(urgent.urgency(), 0_u8);
    assert(urgent.is_incremental());
    assert(urgent.beats(&H3Priority.default()));

    // Mã hóa đường truyền chuẩn tắc khứ hồi nguyên vẹn.
    let wire = encode_header(&urgent);
    let reparsed = parse_header(wire.as_slice()).unwrap();
    assert_eq(reparsed.urgency(), 0_u8);

    // Mức khẩn cấp ngoài phạm vi được kẹp về MAX_URGENCY (7); PRIORITY_UPDATE nhúng các byte header.
    let bg = H3Priority.new(99_u8, false);
    assert_eq(bg.urgency(), 7_u8);
    let upd = PriorityUpdate.with_priority(PriorityUpdateTarget.RequestStream(4_u64), &urgent);
    assert_eq(upd.priority().unwrap().urgency(), 0_u8);
    print(f"h3 priority ok: wire={wire.len()}B\n");
}
```

## `H3Priority` {#h3priority}

`DEFAULT_URGENCY` là `3_u8` và `MAX_URGENCY` là `7_u8`.

- `H3Priority.default()` trả về mức khẩn cấp `3_u8` với chế độ truyền gia tăng (incremental) là `false`.
- `H3Priority.new(urgency: UInt8, incremental: Bool)` kẹp mức `urgency > 7_u8` xuống `7_u8` (`0_u8` là mức khẩn cấp cao nhất; `7_u8` là lưu lượng nền).
- `p.urgency() -> UInt8` và `p.is_incremental() -> Bool` đọc các trường riêng tư.
- `p.beats(&other) -> Bool` định nghĩa thứ tự ưu tiên của bộ lập lịch: mức khẩn cấp thấp hơn thắng; khi cùng mức khẩn cấp, lưu lượng không gia tăng (`false`) thắng lưu lượng gia tăng (`true`).

### Tóm tắt API {#api-summary}

| Ký hiệu | Chữ ký / Vai trò | Hành vi |
|---|---|---|
| `H3Priority.default()` | `() -> H3Priority` | Trả về mức khẩn cấp mặc định RFC 9218 là `3_u8`, `incremental = false`. |
| `H3Priority.new(u, inc)` | `(UInt8, Bool) -> H3Priority` | Kẹp mức khẩn cấp lớn hơn `7_u8` (`MAX_URGENCY`) xuống `7_u8`. |
| `p.urgency()` / `p.is_incremental()` | `(&self) -> UInt8` / `Bool` | Các hàm truy cập chỉ đọc tới các trường độ ưu tiên riêng tư. |
| `p.beats(&other)` | `(&self, &H3Priority) -> Bool` | Thứ tự ưu tiên chặt chẽ của bộ lập lịch (`u` nhỏ hơn trước, sau đó đến không gia tăng). |
| `parse_header(bytes)` | `(&[Byte]) -> Result<H3Priority, PriorityParseError>` | Phân tích từ điển Structured Field theo RFC 9218 (`u=0..7`, `i`, `i=?0/?1`). |
| `encode_header(&p)` | `(&H3Priority) -> List<Byte>` | Mã hóa các byte giá trị header `Priority` chuẩn tắc (`u=<d>`, kèm `, i` khi ở chế độ gia tăng). |
| `PriorityUpdate.with_priority(target, &p)` | `(PriorityUpdateTarget, &H3Priority) -> PriorityUpdate` | Tạo tải trọng `PRIORITY_UPDATE` nhắm tới một luồng yêu cầu hoặc ID push. |
| `update.priority()` | `(&self) -> Result<H3Priority, PriorityParseError>` | Giải mã `field_value` được nhúng trở lại thành `H3Priority`. |

## Header `Priority` (§4) {#priority-header-4}

Header trên đường truyền là một từ điển Structured Field:

```text
priority: u=3, i
priority: u=0               // mức khẩn cấp cao nhất, không gia tăng
priority: u=6, i=?0         // tường minh không gia tăng
```

Dùng `parse_header` và `encode_header` để thực hiện khứ hồi các giá trị header (xem [Bắt đầu nhanh](#quick-start)).

### Quy tắc phân tích (`parse_header`) {#parsing-rules-parseheader}

- Các khóa `u` hoặc `i` bị lược bỏ mặc định lấy `urgency = 3_u8` và `incremental = false`.
- Các giá trị khẩn cấp một chữ số ngoài `0..=7` (`u=8`, `u=9`) trả về `PriorityParseError.UrgencyOutOfRange(Int)`.
- Hỗ trợ tập con RFC 9218 gọn nhẹ (`u=<digit>`, `i`, `i=?1`, `i=?0`, dấu phẩy/khoảng trắng phân tách); khóa lạ hoặc token sai định dạng trả về `PriorityParseError.Malformed`.
- `core.net.weft.h3_priority` của Weft cung cấp hàm tự do `extract(&req)` cùng với `PrioritySlot.from_header_value(bytes)`, lùi về `PrioritySlot.default()` bất cứ khi nào header vắng mặt hoặc phân tích thất bại, kèm theo `is_explicit()`, `into_h3_priority()` và `before(&other)`.

## Khung `PRIORITY_UPDATE` (§7) {#priorityupdate-frame-7}

Máy khách và máy chủ có thể đánh giá lại độ ưu tiên của một luồng đang hoạt động hoặc một push trên luồng điều khiển thông qua các kiểu khung mở rộng RFC 9218 `0xF0700` (luồng yêu cầu) và `0xF0701` (ID push):

```verum
public const PRIORITY_UPDATE_REQUEST: UInt64 = 0xF0700_u64;
public const PRIORITY_UPDATE_PUSH:    UInt64 = 0xF0701_u64;

public type PriorityUpdateTarget is
      RequestStream(UInt64)
    | PushId(UInt64);

public type PriorityUpdate is {
    target: PriorityUpdateTarget,
    field_value: List<Byte>,
};

implement PriorityUpdate {
    public fn priority(&self) -> Result<H3Priority, PriorityParseError>;
    public fn with_priority(target: PriorityUpdateTarget, p: &H3Priority)
        -> PriorityUpdate;
}
```

HTTP/3 không có cây phụ thuộc RFC 7540, nên `core.net.h3.frame` không dành riêng một hằng số cho `SETTINGS_NO_RFC7540_PRIORITIES` (`0x09`) của HTTP/2; bất kỳ mục `0x09` nào do đầu bên kia cung cấp đều được giữ lại bên trong `H3Settings` (có thể quan sát qua `to_entries(&self)`; trường `extras` bên dưới là riêng tư).

## Tích hợp bộ lập lịch {#scheduler-integration}

`core.net.h3.priority` mô hình hóa và phân tích các tín hiệu ưu tiên mà không tự thực hiện sắp xếp lại hàng đợi gửi. `core.net.h3.server` và `core.net.h3.client` hiện phát phản hồi theo thứ tự hoàn tất; các bộ lập lịch và middleware của Weft tiêu thụ tường minh `H3Priority.beats(&other)` hoặc `PrioritySlot.before(&other)`:

1. Mức khẩn cấp thấp hơn được truyền đi trước.
2. Trong cùng mức khẩn cấp, các luồng không gia tăng truyền đi trước các luồng gia tăng.
3. Trường hợp bằng nhau cả mức khẩn cấp lẫn cờ gia tăng được phân xử bởi chính sách của bộ lập lịch bên gọi (ví dụ: round-robin).

## Xem thêm {#see-also}

- [Tổng quan `core.net.h3`](/vi/docs/stdlib/net/http3/) — bản đồ mô-đun và trạng thái tuân thủ.
- [Khung HTTP/3](/vi/docs/stdlib/net/http3/frames) — các khung mở rộng trên luồng điều khiển.
- [`core.net.weft`](/vi/docs/stdlib/net/weft/overview) — tích hợp `core.net.weft.h3_priority.PrioritySlot`.
