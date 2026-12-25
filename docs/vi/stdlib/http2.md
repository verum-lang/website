---
title: "core.net.http2 — RFC 7540 HTTP/2 + RFC 7541 HPACK"
description: "Giao thức truyền tải HTTP/2 thuần Verum (tầng khung, SETTINGS, máy trạng thái luồng) và nén tiêu đề HPACK (bảng tĩnh/động, Huffman, các dạng literal). Nền tảng cho mọi client, server hoặc proxy HTTP/2."
status: partial
locale: "vi"
canonicalId: "stdlib/http2"
canonicalSha256: "b6fd890d41203a47"
slug: "/vi/docs/stdlib/http2"
---

# `core.net.http2` — HTTP/2 + HPACK {#core-net-http2-http-2-hpack}

Bản cài đặt thuần Verum của HTTP/2 (RFC 7540) và định dạng nén tiêu đề
đi kèm HPACK (RFC 7541). `core.net.http2` cung cấp các phần tử nguyên thủy
ở tầng truyền tải — mã hóa / giải mã khung, bộ mã hóa / giải mã HPACK,
máy trạng thái luồng — làm nền tảng để xây dựng client, server hoặc
proxy trong suốt.

## Tuân thủ đặc tả {#spec-alignment}

| Đặc tả | Tiêu đề | Phạm vi bao phủ |
|--------|---------|-----------------|
| [RFC 7540](https://datatracker.ietf.org/doc/html/rfc7540) | HTTP/2 | Tầng khung, SETTINGS, máy trạng thái luồng, GOAWAY, mã lỗi |
| [RFC 7541](https://datatracker.ietf.org/doc/html/rfc7541) | HPACK | Bảng tĩnh (§A), bảng động, Huffman (§B), bộ mã hóa số nguyên (§5.1), các dạng literal (§6.1–§6.3) |
| [RFC 9113](https://datatracker.ietf.org/doc/html/rfc9113) | HTTP/2 (thay thế 7540) | Toàn bộ các điểm làm rõ đều được kế thừa; cây ưu tiên luồng đã bị loại bỏ và không được cài đặt |

## Bố cục mô-đun {#module-layout}

| Mô-đun con | Mục đích |
|------------|----------|
| `core.net.http2` (mod) | `PREFACE` (chuỗi định danh 24 byte), tái xuất phẳng toàn bộ bề mặt công khai bên dưới |
| `core.net.http2.error` | Biến thể gắn phạm vi `Http2Error`, `ErrorCode` với đầy đủ 14 hằng số RFC §7 |
| `core.net.http2.frame` | `FrameHeader`, ADT định kiểu `Frame`, `FrameType`, `FrameFlags`, mã hóa / `decode_payload` |
| `core.net.http2.settings` | `Settings`, `SettingId`, giá trị mặc định RFC §6.5.2, hàm `apply` kiểm tra biên |
| `core.net.http2.huffman` | Mã hóa Huffman theo Phụ lục B RFC 7541 và giải mã có giới hạn dùng chung bảng giữa HPACK và QPACK |
| `core.net.http2.static_table` | Bảng tĩnh HPACK gồm 61 mục (RFC 7541 §A) |
| `core.net.http2.hpack` | `HpackEncoder`, `HpackDecoder`, `HeaderField`, `Http2DynamicTable`, `HpackError` |
| `core.net.http2.stream` | `StreamFsm`, `StreamState`, `StreamEvent`, `StreamTransitionError` |

## Lời mở đầu kết nối {#connection-preface}

Mỗi kết nối HTTP/2 mở đầu bằng việc client truyền chính xác
24 byte này (RFC 7540 §3.5) ngay sau khi TLS thỏa thuận ALPN
hoàn tất:

```verum
mount core.net.http2.{PREFACE};

// PREFACE: [Byte; 24] — "PRI * HTTP/2.0\r\n\r\nSM\r\n\r\n"
stream.write_all(&PREFACE).await?;

let mut got: [Byte; 24] = [0; 24];
read_exact(&mut stream, &mut got).await?;
if got != PREFACE {
    return Err(Http2Error.BadClientPreface);
}
```

Sau lời mở đầu, mỗi bên gửi một khung `SETTINGS`; SETTINGS không phải
tùy chọn và xuất hiện trước bất kỳ loại khung nào khác.

## Đường ống xử lý khung {#frame-pipeline}

```mermaid
flowchart LR
    R["Đọc phần đầu 9 byte"] --> D["FrameHeader.decode"]
    D --> B{"length ≤ MAX_FRAME_SIZE?"}
    B -->|"không"| G["GOAWAY + FRAME_SIZE_ERROR"]
    B -->|"có"| P["Đọc phần tải"]
    P --> F["Frame.decode_payload"]
    F --> M["điều phối theo biến thể"]
```

Một vòng lặp tối thiểu:

```verum
mount core.net.http2.{FrameHeader, Http2Frame, Settings, SettingId,
                      Http2Error, ErrorCode, connection_error};

async fn run_frame_loop(
    mut stream: TcpStream,
    mut settings: Settings,
) -> Result<(), Http2Error> {
    loop {
        let mut hdr_buf: [Byte; 9] = [0; 9];
        read_exact(&mut stream, &mut hdr_buf).await?;
        let header = FrameHeader.decode(&hdr_buf)?;

        if (header.length as UInt32) > settings.max_frame_size {
            return Err(connection_error(
                ErrorCode.FRAME_SIZE_ERROR, &"over-limit".into(),
            ));
        }
        let payload = read_exact_owned(&mut stream, header.length).await?;
        let frame = Frame.decode_payload(&header, &payload)?;

        match frame {
            Frame.SettingsFrame { ack, params } => {
                if !ack {
                    for (id, value) in params.iter() {
                        settings.apply(*id, *value)?;
                    }
                    send_settings_ack(&mut stream).await?;
                }
            }
            Frame.HeadersFrame { stream_id, block_fragment, end_stream, .. } => {
                // Giải mã HPACK + chuyển bước FSM luồng + điều phối ứng dụng.
            }
            Frame.DataFrame { stream_id, data, end_stream, .. } => {
                // Hạch toán điều khiển luồng + ghép phần thân.
            }
            Frame.GoAwayFrame { .. } => { return Ok(()); }
            _ => { /* PING, WINDOW_UPDATE, RST_STREAM do trình điều khiển kết nối xử lý */ }
        }
    }
}
```

## Các loại khung (RFC 7540 §6) {#frame-types-rfc-7540-6}

| Loại | Hex | Mục đích | Định danh luồng hợp lệ |
|------|-----|----------|------------------------|
| `DataFrame` | 0x0 | Dữ liệu ứng dụng; chịu điều khiển luồng | stream ≠ 0 |
| `HeadersFrame` | 0x1 | Khối tiêu đề yêu cầu / phản hồi | stream ≠ 0 |
| `PriorityFrame` | 0x2 | Mức ưu tiên tham khảo (bị loại bỏ trong 9113) | stream ≠ 0 |
| `RstStreamFrame` | 0x3 | Chấm dứt một luồng đơn lẻ | stream ≠ 0 |
| `SettingsFrame` | 0x4 | Tham số kết nối / ACK | stream = 0 |
| `PushPromiseFrame` | 0x5 | Đặt chỗ đẩy từ server | stream ≠ 0 |
| `PingFrame` | 0x6 | Giữ kết nối / thăm dò RTT | stream = 0 |
| `GoAwayFrame` | 0x7 | Đóng kết nối có kiểm soát | stream = 0 |
| `WindowUpdateFrame` | 0x8 | Cấp hạn mức điều khiển luồng | 0 hoặc định danh luồng |
| `ContinuationFrame` | 0x9 | Phần nối tiếp của HEADERS / PUSH_PROMISE | stream ≠ 0 |

Một khung đi trên sai định danh luồng sẽ biểu hiện thành `Http2Error.ConnectionError`
với `ErrorCode.PROTOCOL_ERROR` — .1, `stream 0` được dành riêng
cho các khung ở phạm vi kết nối và không thể mang dữ liệu yêu cầu/phản hồi.

## `SettingId` và `Settings` {#settingid-and-settings}

```verum
public type SettingId is { value: UInt16 };

implement SettingId {
    public const HEADER_TABLE_SIZE: UInt16      = 0x1;
    public const ENABLE_PUSH: UInt16            = 0x2;
    public const MAX_CONCURRENT_STREAMS: UInt16 = 0x3;
    public const INITIAL_WINDOW_SIZE: UInt16    = 0x4;
    public const MAX_FRAME_SIZE: UInt16         = 0x5;
    public const MAX_HEADER_LIST_SIZE: UInt16   = 0x6;
}
```

### Giá trị mặc định và giới hạn {#default-values-and-bounds}

| Tham số | Mặc định RFC | Giới hạn |
|---------|--------------|----------|
| HEADER_TABLE_SIZE | 4096 | số nguyên không dấu 32-bit, không có cận trên cứng |
| ENABLE_PUSH | 1 (true) | 0 hoặc 1 — mọi giá trị khác đều là `PROTOCOL_ERROR` |
| MAX_CONCURRENT_STREAMS | không giới hạn | 0 vô hiệu hóa các luồng mới (hợp lệ) |
| INITIAL_WINDOW_SIZE | 65535 | ≤ 2³¹ − 1; tràn giới hạn là `FLOW_CONTROL_ERROR` |
| MAX_FRAME_SIZE | 16384 | 2¹⁴ … 2²⁴ − 1; ngoài khoảng là `PROTOCOL_ERROR` |
| MAX_HEADER_LIST_SIZE | không giới hạn | mang tính khuyến nghị — bên ngang hàng vẫn có thể vượt quá |

`Settings.apply(id, value)` thực hiện các kiểm tra biên này và trả về
`Http2Error.ConnectionError` khi vi phạm, nhờ đó một bên ngang hàng hành xử sai
không thể âm thầm làm hỏng trạng thái kết nối. Các `SettingId` không xác định
bị bỏ qua (§6.5.2, MUST).

## HPACK {#hpack}

HPACK mã hóa một chuỗi các trường tiêu đề dưới dạng các *biểu diễn*:

| Dạng | Tiền tố | § | Công dụng |
|------|---------|---|-----------|
| Trường tiêu đề theo chỉ mục | `0b1xxxxxxx` | 6.1 | Tham chiếu tới một mục trong bảng tĩnh/động |
| Literal có lập chỉ mục tăng dần | `0b01xxxxxx` | 6.2.1 | Phát ra + chèn vào bảng động |
| Literal không lập chỉ mục | `0b0000xxxx` | 6.2.2 | Phát ra mà không chèn |
| Literal không bao giờ lập chỉ mục | `0b0001xxxx` | 6.2.3 | Phát ra; proxy bắt buộc chuyển tiếp nguyên trạng không lập chỉ mục |
| Cập nhật kích thước bảng động | `0b001xxxxx` | 6.3 | Thu hẹp / mở rộng bảng động của bộ giải mã |

### Cặp bộ mã hóa / bộ giải mã {#encoder-decoder-pair}

Giữ một bộ mã hóa và một bộ giải mã cho mỗi chiều của kết nối. Ở đây literal thứ nhất đi vào bảng động. Literal thứ hai dùng biểu diễn không bao giờ lập chỉ mục.

```verum
mount core.net.http2.hpack.{HeaderField, HpackEncoder, HpackDecoder, HpackError};

fn encode_and_read() -> Result<List<HeaderField>, HpackError> {
    let mut enc = HpackEncoder.new();
    let mut headers: List<HeaderField> = List.new();
    headers.push(HeaderField.new("x-key", "second"));
    let mut block: List<Byte> = List.new();
    enc.encode(&headers, &mut block);
    enc.encode_never_indexed(&HeaderField.new("x-another", "third"), &mut block);
    let mut dec = HpackDecoder.new();
    dec.decode(block.as_slice())
}
```

Bộ giải mã trả về các trường theo đúng thứ tự trên dây truyền. Các phương thức `name()` và `value()` của mỗi trường mượn văn bản của trường đó. Chỉ mục không hợp lệ sinh ra `HpackError.InvalidIndex`.

### Định cỡ bảng động {#dynamic-table-sizing}

Bảng động bắt đầu tại `DEFAULT_HEADER_TABLE_SIZE = 4096` byte.
Khi SETTINGS của bên ngang hàng công bố một `HEADER_TABLE_SIZE` khác,
bộ giải mã thay đổi kích thước ngay lập tức (§6.3). Bộ mã hóa có thể lên lịch đổi kích thước
thông qua `schedule_resize(new_max)` — lần gọi `encode` tiếp theo sẽ phát ra một biểu diễn cập nhật §6.3
ngay trước khối tiêu đề.

Mỗi mục tiêu tốn độ dài theo byte của tên và giá trị cộng thêm 32 byte.
Một thao tác chèn lớn hơn mức tối đa sẽ xóa sạch bảng động. Trường quá cỡ
vẫn xuất hiện trong danh sách tiêu đề đã giải mã.

## Bảng tĩnh (RFC 7541 §A) {#static-table-rfc-7541-a}

`core.net.http2.static_table.entry(index)` trả về `Maybe<HpackStaticEntry>`.
Các chỉ mục từ 1 đến 61 chọn các mục từ `:authority` đến
`www-authenticate`. Mọi chỉ mục khác trả về `Maybe.None`. Cả `name()` và
`value()` đều mượn văn bản tĩnh. Khi tra cứu kết hợp với `Http2DynamicTable.lookup`,
chỉ mục 62 chọn mục động mới nhất.

## Máy trạng thái luồng (RFC 7540 §5.1) {#stream-state-machine-rfc-7540-5-1}

```mermaid
stateDiagram-v2
    [*] --> Idle
    Idle --> ReservedLocal: gửi PUSH_PROMISE
    Idle --> ReservedRemote: nhận PUSH_PROMISE
    Idle --> Open: gửi/nhận HEADERS (không có END_STREAM)
    Idle --> HalfClosedLocal: gửi HEADERS + END_STREAM
    Idle --> HalfClosedRemote: nhận HEADERS + END_STREAM
    ReservedLocal --> HalfClosedRemote: gửi HEADERS
    ReservedRemote --> HalfClosedLocal: nhận HEADERS
    Open --> HalfClosedLocal: gửi END_STREAM
    Open --> HalfClosedRemote: nhận END_STREAM
    HalfClosedLocal --> Closed: nhận END_STREAM hoặc RST_STREAM
    HalfClosedRemote --> Closed: gửi END_STREAM hoặc RST_STREAM
    Open --> Closed: RST_STREAM
    ReservedLocal --> Closed: RST_STREAM
    ReservedRemote --> Closed: RST_STREAM
    Closed --> [*]
```

```verum
mount core.net.http2.stream.{StreamFsm, StreamEvent, StreamState};

let mut fsm = StreamFsm.new(3);  // luồng của client là số lẻ
fsm.step(&StreamEvent.SendHeaders { end_stream: false })?;  // Idle → Open
fsm.step(&StreamEvent.SendData { end_stream: true })?;       // Open → HalfClosedLocal
fsm.step(&StreamEvent.RecvHeaders { end_stream: true })?;    // HalfClosedLocal → Closed
assert_eq(fsm.state(), StreamState.Closed);
```

Các chuyển trạng thái không hợp lệ biểu hiện thành `StreamTransitionError.InvalidTransition
{ state, event }`; trình điều khiển kết nối dịch các lỗi này thành
`RST_STREAM` ở mức luồng với `PROTOCOL_ERROR` hoặc `GOAWAY` ở mức kết nối
tùy theo mức độ nghiêm trọng (§5.4.1 so với §5.4.2).

### Cấp phát định danh luồng {#stream-id-allocation}

| Vai trò | Tính chẵn lẻ | Hàm hỗ trợ |
|---------|--------------|------------|
| Do client khởi tạo | Lẻ | `next_client_stream_id(current) -> Maybe<UInt32>` |
| Server đẩy | Chẵn | `next_server_stream_id(current) -> Maybe<UInt32>` |

Cả hai đều trả về `None` khi không gian định danh 31-bit (`0x7FFFFFFF`) bị
cạn kiệt — khi đó trình điều khiển BẮT BUỘC phải gửi `GOAWAY` và đóng
kết nối (RFC 7540 §5.1.1).

## Mô hình lỗi {#error-model}

```verum
public type Http2Error is
    | ConnectionError { code: ErrorCode, reason: Text }
    | StreamError { stream_id: UInt32, code: ErrorCode, reason: Text }
    | NeedMore
    | BadClientPreface
    | MalformedFrame(Text)
    | HpackError(Text)
    | FrameSizeExceeded { size: Int, limit: Int };
```

### Các hằng số `ErrorCode` (RFC 7540 §7) {#errorcode-constants-rfc-7540-7}

| Hex | Tên | Ý nghĩa |
|-----|-----|---------|
| 0x00 | `NO_ERROR` | Đóng kết nối sạch |
| 0x01 | `PROTOCOL_ERROR` | Vi phạm đặc tả chung |
| 0x02 | `INTERNAL_ERROR` | Lỗi nội bộ của bên ngang hàng |
| 0x03 | `FLOW_CONTROL_ERROR` | Hạch toán cửa sổ không nhất quán |
| 0x04 | `SETTINGS_TIMEOUT` | Chờ SETTINGS ACK quá lâu |
| 0x05 | `STREAM_CLOSED` | Nhận được khung trên một luồng đã đóng |
| 0x06 | `FRAME_SIZE_ERROR` | Khung vượt quá MAX_FRAME_SIZE |
| 0x07 | `REFUSED_STREAM` | Server từ chối xử lý luồng — an toàn để thử lại |
| 0x08 | `CANCEL` | Yêu cầu không còn cần thiết |
| 0x09 | `COMPRESSION_ERROR` | Trạng thái HPACK bị hỏng — lỗi nghiêm trọng mức kết nối |
| 0x0A | `CONNECT_ERROR` | Đường hầm phương thức CONNECT thất bại |
| 0x0B | `ENHANCE_YOUR_CALM` | Kiểm soát tiếp nhận — hãy giảm tốc |
| 0x0C | `INADEQUATE_SECURITY` | Tham số TLS quá yếu |
| 0x0D | `HTTP_1_1_REQUIRED` | Bên ngang hàng không thể giao tiếp HTTP/2 cho yêu cầu này |

`connection_error(code, reason)` và `stream_error(stream_id, code, reason)`
là các hàm tạo chuẩn; chúng bọc mã u32 thô vào
`ErrorCode.new` và nhân bản văn bản lý do.

## Điều khiển luồng {#flow-control}

`INITIAL_WINDOW_SIZE` (mặc định 65535) giới hạn lượng dữ liệu DATA mỗi bên
có thể truyền trước khi nhận được `WINDOW_UPDATE`. Mỗi khung DATA
giảm đồng thời cả cửa sổ mức luồng và cửa sổ mức kết nối; một
cửa sổ có nguy cơ âm là lỗi `FLOW_CONTROL_ERROR`. Tầng khung
theo dõi các số nguyên hạn mức thô; phần điều phối ở tầng cao hơn
(tự điều chỉnh theo BDP, phân mức ưu tiên từng luồng) nằm phía trên mô-đun
này và thường được cài đặt tại tầng middleware của weft.

## Phần trì hoãn {#deferred}

- Toàn bộ cây ưu tiên RFC 7540 §5.3 (đã bị loại bỏ trong RFC 9113 để nhường chỗ
  cho cơ chế ưu tiên mở rộng được dùng bởi HTTP/3).
- Tự động điều chỉnh cửa sổ dựa trên BDP (nằm trong trình điều khiển kết nối,
  không nằm ở tầng truyền tải).
- Lớp gắn kết thỏa thuận ALPN — `core.net.tls` cung cấp ALPN đã chọn.

## Xem thêm {#see-also}

- [`stdlib/net/http3`](/vi/docs/stdlib/net/http3/) — HTTP/3 + QPACK; dùng chung
  triết lý bố cục bảng tĩnh.
- [`stdlib/net/tls`](/vi/docs/stdlib/net/tls/) — Bắt tay TLS 1.3
  mang định danh ALPN `h2`.
- [`stdlib/compress`](/vi/docs/stdlib/compress) — các phần thân tùy chọn
  kiểu `permessage-deflate` nằm phía trên HPACK, không nằm bên trong nó.
