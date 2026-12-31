---
sidebar_position: 37
title: "core.net.http2 — RFC 7540 HTTP/2 + RFC 7541 HPACK"
description: "Giao thức truyền tải HTTP/2 thuần Verum (tầng khung, SETTINGS, máy trạng thái luồng) và nén tiêu đề HPACK (bảng tĩnh/động, Huffman, các dạng literal). Nền tảng cho mọi máy khách, máy chủ hoặc proxy HTTP/2."
status: partial
status_detail: "Các kiểm thử tuân thủ trên trình thông dịch vượt qua trên toàn bộ 8 mô-đun con trong core-tests/net/http2: error, hpack, static_table và stream ở trạng thái stable, trong khi các bộ kiểm thử tổng hợp, frame, settings và huffman mang độ bao phủ partial; tính tương đương AOT gốc được theo dõi riêng."
locale: "vi"
canonicalId: "stdlib/http2"
canonicalSha256: "d1b7a0953f3b7fb7"
slug: "/vi/docs/stdlib/http2"
---

# `core.net.http2` — HTTP/2 + HPACK {#core-net-http2-http-2-hpack}

Bản cài đặt thuần Verum của HTTP/2 (RFC 7540 / RFC 9113) và định dạng nén
tiêu đề đi kèm HPACK (RFC 7541), được đặt tại **Vòng 5 — domain** trong
`core/rings.toml`. `core.net.http2` cung cấp các phần tử nguyên thủy ở tầng
dây truyền — mã hóa/giải mã khung, bộ mã hóa/giải mã HPACK, xác thực
SETTINGS, và máy trạng thái hữu hạn theo từng luồng — để từ đó lắp ghép
thành một máy khách, máy chủ hoặc proxy trong suốt HTTP/2.

## Chọn thành phần HTTP/2 {#choosing-an-http2-component}

| Nhu cầu | Sử dụng | Mô-đun |
| --- | --- | --- |
| Phân tích cú pháp hoặc tuần tự hóa tiêu đề 9 byte và khung có định kiểu (`DATA`, `HEADERS`, `SETTINGS`, `PING`, `GOAWAY`, `WINDOW_UPDATE`, `RST_STREAM`, `CONTINUATION`) | `FrameHeader`, `Http2Frame`, `FrameType`, `FrameFlags` | `core.net.http2.frame` |
| Thương lượng các giới hạn kết nối và xác thực biên RFC §6.5.2 | `Settings`, `SettingId`, `apply` | `core.net.http2.settings` |
| Nén và giải nén các khối tiêu đề bằng bảng tĩnh/bảng động | `HpackEncoder`, `HpackDecoder`, `HeaderField`, `Http2DynamicTable` | `core.net.http2.hpack` |
| Theo dõi các bước chuyển vòng đời luồng theo RFC §5.1 và cấp phát ID luồng | `StreamFsm`, `StreamState`, `StreamEvent` | `core.net.http2.stream` |
| Bộ mã hóa/giải mã Huffman dùng chung hoặc bảng tiêu đề tĩnh 61 mục (cũng được QPACK tái sử dụng) | `huffman`, `static_table` | `core.net.http2.huffman` / `core.net.http2.static_table` |
| Mạng cấp cao hơn, tầng truyền tải QUIC/HTTP/3 hoặc mặt phẳng điều khiển lưới dịch vụ | [`core.net`](./net), [`core.net.quic` / HTTP/3](./quic-http3), hoặc [`core.mesh`](./mesh) | Các mô-đun mạng / lưới dịch vụ cùng cấp |

## Căn chỉnh đặc tả {#spec-alignment}

| Đặc tả | Tiêu đề | Phạm vi bao phủ |
| --- | --- | --- |
| [RFC 7540](https://datatracker.ietf.org/doc/html/rfc7540) | HTTP/2 | Tầng khung, SETTINGS, máy trạng thái luồng, GOAWAY, mã lỗi |
| [RFC 7541](https://datatracker.ietf.org/doc/html/rfc7541) | HPACK | Bảng tĩnh (§A), bảng động, Huffman (§B), bộ mã hóa/giải mã số nguyên (§5.1), các dạng literal (§6.1–§6.3) |
| [RFC 9113](https://datatracker.ietf.org/doc/html/rfc9113) | HTTP/2 (thay thế 7540) | Các điểm làm rõ được kế thừa; cây ưu tiên luồng đã bị loại bỏ không được cài đặt |

## Bố cục mô-đun {#module-layout}

| Mô-đun con | Mục đích |
| --- | --- |
| `core.net.http2` (`mod`) | Hằng số `PREFACE` (chuỗi ma thuật 24 byte) và tái xuất các kiểu đóng khung cốt lõi, SETTINGS, bộ mã hóa/giải mã HPACK, máy trạng thái luồng và kiểu lỗi (gắn kết trực tiếp các mô-đun con để dùng `StreamEvent`, `PriorityData`, các hằng số settings, `Http2DynamicTable`, `huffman` và `static_table`) |
| `core.net.http2.error` | Biến thể `Http2Error` gắn thẻ phạm vi, `ErrorCode` với toàn bộ 14 hằng số RFC §7, `connection_error`, `stream_error` |
| `core.net.http2.frame` | `FrameHeader`, ADT định kiểu `Http2Frame`, `FrameType`, `FrameFlags`, `PriorityData`, `encode` / `decode_payload` |
| `core.net.http2.settings` | `Settings`, `SettingId`, giá trị mặc định RFC §6.5.2, hàm `apply` kiểm tra biên |
| `core.net.http2.huffman` | Mã hóa Huffman RFC 7541 Phụ lục B và giải mã có giới hạn dùng chung bởi HPACK và QPACK |
| `core.net.http2.static_table` | Bảng tĩnh HPACK gồm 61 mục (RFC 7541 §A) |
| `core.net.http2.hpack` | `HpackEncoder`, `HpackDecoder`, `HeaderField`, `Http2DynamicTable`, `HpackError` |
| `core.net.http2.stream` | `StreamFsm`, `StreamState`, `StreamEvent`, `StreamTransitionError`, bộ cấp phát ID luồng |

## Bắt đầu nhanh {#quick-start}

Mã hóa và giải mã một khối tiêu đề HTTP/2 HPACK và chuyển máy trạng thái luồng máy khách từ `Idle` sang `Closed`:

```verum
mount core.net.http2.hpack.{HeaderField, HpackEncoder, HpackDecoder};
mount core.net.http2.stream.{StreamFsm, StreamEvent, StreamState};

fn main() {
    let mut enc = HpackEncoder.new();
    let mut headers: List<HeaderField> = List.new();
    headers.push(HeaderField.new(":method", "GET"));
    let mut block: List<Byte> = List.new();
    enc.encode(&headers, &mut block);

    let mut dec = HpackDecoder.new();
    let decoded = dec.decode(block.as_slice()).unwrap();
    assert_eq(decoded.len(), 1);
    assert_eq(*decoded[0].name(), ":method");
    assert_eq(*decoded[0].value(), "GET");

    let mut fsm = StreamFsm.new(1);
    fsm.step(&StreamEvent.SendHeaders { end_stream: true }).unwrap();
    fsm.step(&StreamEvent.RecvHeaders { end_stream: true }).unwrap();
    assert_eq(fsm.state(), StreamState.Closed);
}
```

## Mở đầu kết nối {#connection-preface}

Mọi kết nối HTTP/2 mở đầu bằng việc máy khách truyền chính xác 24 byte này
(RFC 9113 §3.4) ngay sau khi bắt tay TLS thương lượng ALPN (`h2`) hoàn tất:

```verum
mount core.net.http2.{PREFACE, Http2Error};
mount core.net.tcp.TcpStream;

// PREFACE: [Byte; 24] — "PRI * HTTP/2.0\r\n\r\nSM\r\n\r\n"
// Trên TcpStream dùng write_all_bytes(&PREFACE).await (TlsStream phơi bày async write_all).
// Hàm trợ giúp read_exact_24 đọc 24 byte từ giao vận và ánh xạ lỗi I/O sang Http2Error.IoFailure.
async fn exchange_preface(stream: &mut TcpStream) -> Result<(), Http2Error> {
    stream.write_all_bytes(&PREFACE[..]).await
        .map_err(|e| Http2Error.IoFailure(f"{e}"))?;
    let got: [Byte; 24] = read_exact_24(stream).await?;
    if got != PREFACE {
        return Result.Err(Http2Error.BadClientPreface);
    }
    Result.Ok(())
}
```

Sau phần mở đầu, mỗi bên gửi một khung `SETTINGS`; khung `SETTINGS` là bắt buộc
và xuất hiện trước bất kỳ loại khung nào khác.

## Đường ống khung {#frame-pipeline}

```mermaid
flowchart LR
    R[Đọc tiêu đề 9 byte] --> D[FrameHeader.decode]
    D --> B{"length <= MAX_FRAME_SIZE?"}
    B -->|không| G[GOAWAY + FRAME_SIZE_ERROR]
    B -->|có| P[Đọc tải trọng]
    P --> F[Http2Frame.decode_payload]
    F --> M[Điều phối theo biến thể]
```

Một vòng lặp khung tối giản (trong đó `read_exact_9`, `read_exact_owned` và `send_settings_ack` là các hàm trợ giúp giao vận ánh xạ lỗi I/O sang `Http2Error.IoFailure`):

```verum
mount core.net.tcp.{TcpStream};
mount core.net.http2.{
    FrameHeader, Http2Frame, Settings, Http2Error, ErrorCode, connection_error,
};

async fn run_frame_loop(
    mut stream: TcpStream,
    mut settings: Settings,
) -> Result<(), Http2Error> {
    loop {
        let hdr_buf: [Byte; 9] = read_exact_9(&mut stream).await?;
        let header = FrameHeader.decode(&hdr_buf[..])?;

        if (header.length as UInt32) > settings.max_frame_size {
            return Result.Err(connection_error(
                ErrorCode.FRAME_SIZE_ERROR,
                &"over-limit",
            ));
        }
        let payload = read_exact_owned(&mut stream, header.length).await?;
        let frame = Http2Frame.decode_payload(&header, payload.as_slice())?;

        match frame {
            Http2Frame.SettingsFrame { ack, params } => {
                if !ack {
                    let mut i: Int = 0;
                    while i < params.len() {
                        let (id, value) = params[i];
                        settings.apply(id, value)?;
                        i = i + 1;
                    }
                    send_settings_ack(&mut stream).await?;
                }
            },
            Http2Frame.HeadersFrame { stream_id, block_fragment, end_stream, .. } => {
                // Giải mã HPACK + bước StreamFsm + điều phối ứng dụng.
            },
            Http2Frame.DataFrame { stream_id, data, end_stream, .. } => {
                // hạch toán điều khiển luồng + lắp ráp phần thân.
            },
            Http2Frame.GoAwayFrame { .. } => {
                return Result.Ok(());
            },
            _ => {
                // PING, WINDOW_UPDATE, RST_STREAM, PRIORITY, CONTINUATION, UnknownFrame
            },
        }
    }
}
```

## Các loại khung (`Http2Frame`, RFC 9113 §6) {#frame-types-http2frame-rfc-9113-6}

| Biến thể `Http2Frame` | Byte dây truyền `FrameType` | Mục đích | ID luồng hợp lệ |
| --- | --- | --- | --- |
| `DataFrame` | `0x0` | Tải trọng ứng dụng; chịu điều khiển luồng | stream ≠ 0 |
| `HeadersFrame` | `0x1` | Mảnh khối tiêu đề yêu cầu / phản hồi | stream ≠ 0 |
| `PriorityFrame` | `0x2` | Độ ưu tiên khuyến cáo (đã lỗi thời trong RFC 9113) | stream ≠ 0 |
| `RstStreamFrame` | `0x3` | Kết thúc một luồng đơn lẻ | stream ≠ 0 |
| `SettingsFrame` | `0x4` | Tham số kết nối hoặc ACK | stream = 0 |
| `PushPromiseFrame` | `0x5` | Đặt chỗ server-push | stream ≠ 0 |
| `PingFrame` | `0x6` | Keepalive / thăm dò RTT (8 byte mờ) | stream = 0 |
| `GoAwayFrame` | `0x7` | Đóng kết nối êm dịu | stream = 0 |
| `WindowUpdateFrame` | `0x8` | Tăng tín dụng điều khiển luồng | 0 hoặc ID luồng |
| `ContinuationFrame` | `0x9` | Mảnh nối tiếp của `HEADERS` / `PUSH_PROMISE` | stream ≠ 0 |
| `UnknownFrame` | `> 0x9` | Khung mở rộng không nhận diện được giữ nguyên dạng thô | mọi ID 31-bit hợp lệ |

Một khung đến trên sai ID luồng sẽ nổi lên thành `Http2Error.ConnectionError`
với `ErrorCode.PROTOCOL_ERROR` — theo RFC 9113 §5.1, `stream 0` dành riêng cho
các khung phạm vi kết nối và không thể mang dữ liệu yêu cầu hoặc phản hồi.
`Http2Frame.encode(&self, out: &mut List<Byte>) -> Result<(), Http2Error>` xác thực ID luồng, giới hạn
tải trọng và phụ thuộc ưu tiên trước khi nối bất kỳ byte nào vào `out`.

## `SettingId` và `Settings` {#settingid-and-settings}

```verum
public type SettingId is {
    value: UInt16,
};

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

| Tham số | Mặc định RFC | Giới hạn được áp đặt bởi `Settings.apply` |
| --- | --- | --- |
| `HEADER_TABLE_SIZE` | `4096` | Số nguyên 32-bit không dấu, không có cận trên cứng |
| `ENABLE_PUSH` | `1` (`true`) | `0` hoặc `1` — bất kỳ giá trị nào khác trả về `PROTOCOL_ERROR` |
| `MAX_CONCURRENT_STREAMS` | `0xFFFFFFFF` (không giới hạn) | `0` vô hiệu hóa các luồng mới (hợp lệ) |
| `INITIAL_WINDOW_SIZE` | `65535` | `<= 2³¹ − 1` (`0x7FFFFFFF`); tràn trả về `FLOW_CONTROL_ERROR` |
| `MAX_FRAME_SIZE` | `16384` | `16384` (`2¹⁴`) đến `16777215` (`2²⁴ − 1`); ngoài khoảng trả về `PROTOCOL_ERROR` |
| `MAX_HEADER_LIST_SIZE` | `0xFFFFFFFF` (không giới hạn) | Mang tính khuyến cáo — bên ngang hàng vẫn có thể gửi danh sách lớn hơn |

`Settings.apply(id, value)` thực hiện các kiểm tra biên này và trả về
`Http2Error.ConnectionError` khi vi phạm để một bên ngang hàng cư xử sai không
thể âm thầm làm hỏng trạng thái kết nối. Các giá trị `SettingId` không xác định
được bỏ qua theo RFC 9113 §6.5.2.

## HPACK (`core.net.http2.hpack`) {#hpack-core-net-http2-hpack}

HPACK mã hóa một chuỗi trường tiêu đề thành các biểu diễn trên dây truyền:

| Dạng | Tiền tố | Mục RFC 7541 | Công dụng |
| --- | --- | --- | --- |
| Trường tiêu đề được lập chỉ mục | `0b1xxxxxxx` | §6.1 | Tham chiếu tới một mục bảng tĩnh hoặc bảng động |
| Literal với lập chỉ mục tăng dần | `0b01xxxxxx` | §6.2.1 | Phát ra và chèn vào bảng động |
| Literal không lập chỉ mục | `0b0000xxxx` | §6.2.2 | Phát ra mà không chèn |
| Literal không bao giờ lập chỉ mục | `0b0001xxxx` | §6.2.3 | Phát ra; proxy phải bảo toàn mã hóa never-indexed (dùng cho bí mật) |
| Cập nhật kích thước bảng động | `0b001xxxxx` | §6.3 | Thu nhỏ hoặc mở rộng bảng động của bộ giải mã |

### Cặp bộ mã hóa / bộ giải mã {#encoder-decoder-pair}

Giữ một `HpackEncoder` và một `HpackDecoder` cho mỗi chiều của kết nối. Trong ví
dụ dưới đây, tiêu đề đầu tiên đi vào bảng động trong khi tiêu đề thứ hai dùng
biểu diễn không bao giờ lập chỉ mục:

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

Bộ giải mã trả về các trường theo thứ tự trên dây truyền. `name()` và `value()`
của mỗi trường mượn văn bản của nó. Chỉ mục không hợp lệ sinh ra
`HpackError.InvalidIndex`.

### Định cỡ bảng động {#dynamic-table-sizing}

Bảng động khởi đầu ở `core.net.http2.settings.DEFAULT_HEADER_TABLE_SIZE = 4096` byte. Gọi
`decoder.set_max_table_size(size)` sẽ cập nhật mức trần cho phép và thu nhỏ bảng
ngay lập tức khi `size` nhỏ hơn giới hạn bảng hiện tại; việc mở rộng kích thước
bảng hoạt động diễn ra khi bên ngang hàng phát ra chỉ thị cập nhật kích thước
bảng động §6.3 trong một khối tiêu đề. Bộ mã hóa lên lịch đổi kích thước qua
`schedule_resize(new_max)`, phát ra một bản cập nhật kích thước §6.3 ngay trước
khối tiêu đề được mã hóa tiếp theo.

Mỗi mục tiêu tốn `name.len() + value.len() + 32` byte. Chèn một mục lớn hơn
kích thước tối đa hiện tại sẽ xóa sạch bảng động trong khi vẫn phát ra trường
tiêu đề đã giải mã.

### Bộ mã hóa/giải mã Huffman (`core.net.http2.huffman`) {#huffman-codec-core-net-http2-huffman}

`core.net.http2.huffman` cung cấp mã hóa chuỗi Huffman RFC 7541 §5.2 / Phụ lục B và giải mã có giới hạn (dùng chung với `core.net.h3` QPACK):

| Hàm / Kiểu | Chữ ký / Biến thể | Ngữ nghĩa |
| --- | --- | --- |
| `encode` | `fn(input: &[Byte], out: &mut List<Byte>)` | Nối một chuỗi mã hóa Huffman có đệm EOS vào `out` |
| `encoded_length` | `fn(input: &[Byte]) -> Int` | Độ dài byte đã mã hóa chính xác bao gồm phần đệm tiền tố EOS ở cuối |
| `decode` | `fn(input: &[Byte], max_output: Int, out: &mut List<Byte>) -> Result<Int, DecodeError>` | Nối tối đa `max_output` octet đã giải mã và trả về số byte đã nối; giữ nguyên `out` khi gặp lỗi |
| `DecodeError` | `Invalid` \| `OutputTooLarge { limit: Int }` | Từ chối phần đệm không phải EOS hoặc `> 7` bit, các ký hiệu EOS tường minh và đầu ra vượt quá `max_output` (`Display`, `Debug`, `PartialEq`, `Eq`) |

## Bảng tĩnh (`core.net.http2.static_table`) {#static-table-core-net-http2-statictable}

`core.net.http2.static_table.entry(index)` trả về `Maybe<HpackStaticEntry>`.
Các chỉ mục từ `1` đến `61` chọn các mục RFC 7541 Phụ lục A từ `:authority`
đến `www-authenticate`; mọi chỉ mục khác trả về `Maybe.None`. Cả `name()` và
`value()` đều mượn văn bản tĩnh. Trong phép tra cứu kết hợp với
`Http2DynamicTable.lookup`, chỉ mục `62` chọn mục động mới nhất.

## Máy trạng thái luồng (`core.net.http2.stream`) {#stream-state-machine-core-net-http2-stream}

```mermaid
stateDiagram-v2
    [*] --> Idle
    Idle --> ReservedLocal: send PUSH_PROMISE
    Idle --> ReservedRemote: recv PUSH_PROMISE
    Idle --> Open: send/recv HEADERS (no END_STREAM)
    Idle --> HalfClosedLocal: send HEADERS + END_STREAM
    Idle --> HalfClosedRemote: recv HEADERS + END_STREAM
    ReservedLocal --> HalfClosedRemote: send HEADERS
    ReservedRemote --> HalfClosedLocal: recv HEADERS
    Open --> HalfClosedLocal: send END_STREAM
    Open --> HalfClosedRemote: recv END_STREAM
    HalfClosedLocal --> Closed: recv END_STREAM or RST_STREAM
    HalfClosedRemote --> Closed: send END_STREAM or RST_STREAM
    Open --> Closed: RST_STREAM
    ReservedLocal --> Closed: RST_STREAM
    ReservedRemote --> Closed: RST_STREAM
    Closed --> [*]
```

```verum
mount core.net.http2.stream.{StreamFsm, StreamEvent, StreamState, StreamTransitionError};

fn drive_client_stream() -> Result<(), StreamTransitionError> {
    let mut fsm = StreamFsm.new(3);  // luồng của máy khách mang số lẻ
    let send_hdrs = StreamEvent.SendHeaders { end_stream: false };
    let send_data = StreamEvent.SendData { end_stream: true };
    let recv_hdrs = StreamEvent.RecvHeaders { end_stream: true };

    fsm.step(&send_hdrs)?;  // Idle -> Open
    fsm.step(&send_data)?;  // Open -> HalfClosedLocal
    fsm.step(&recv_hdrs)?;  // HalfClosedLocal -> Closed
    assert_eq(fsm.state(), StreamState.Closed);
    Result.Ok(())
}
```

Các chuyển trạng thái không hợp lệ nổi lên dưới dạng
`StreamTransitionError.InvalidTransition { state, event }`; trình điều khiển
kết nối chuyển đổi chúng thành `RST_STREAM` cấp luồng với `PROTOCOL_ERROR` hoặc
`GOAWAY` cấp kết nối tùy theo mức độ nghiêm trọng (RFC 9113 §5.4).

### Cấp phát ID luồng {#stream-id-allocation}

| Vai trò | Tính chẵn lẻ | Hàm trợ giúp |
| --- | --- | --- |
| Do máy khách khởi tạo | Lẻ | `next_client_stream_id(current) -> Maybe<UInt32>` |
| Server push | Chẵn | `next_server_stream_id(current) -> Maybe<UInt32>` |

Cả hai đều trả về `Maybe.None` một khi không gian ID 31-bit (`0x7FFFFFFF`) đã
cạn — trình điều khiển BẮT BUỘC phải gửi `GOAWAY` và đóng kết nối (RFC 9113 §5.1.1).

## Mô hình lỗi (`core.net.http2.error`) {#error-model-core-net-http2-error}

```verum
public type Http2Error is
    | ConnectionError { public code: ErrorCode, public reason: Text }
    | StreamError { public stream_id: UInt32, public code: ErrorCode, public reason: Text }
    | NeedMore
    | BadClientPreface
    | MalformedFrame(Text)
    | HpackError(Text)
    | FrameSizeExceeded { public size: Int, public limit: Int }
    | IoFailure(Text)
    | ExcessiveRstStream;
```

### Các hằng số `ErrorCode` (RFC 9113 §7) {#errorcode-constants-rfc-9113-7}

| Hex | Hằng số | Ý nghĩa |
| --- | --- | --- |
| `0x00` | `NO_ERROR` | Đóng kết nối sạch sẽ |
| `0x01` | `PROTOCOL_ERROR` | Vi phạm giao thức chung |
| `0x02` | `INTERNAL_ERROR` | Lỗi nội bộ của bên ngang hàng |
| `0x03` | `FLOW_CONTROL_ERROR` | Hạch toán cửa sổ không nhất quán |
| `0x04` | `SETTINGS_TIMEOUT` | ACK của `SETTINGS` quá lâu |
| `0x05` | `STREAM_CLOSED` | Nhận được khung trên một luồng đã đóng |
| `0x06` | `FRAME_SIZE_ERROR` | Khung vượt quá `MAX_FRAME_SIZE` |
| `0x07` | `REFUSED_STREAM` | Máy chủ từ chối xử lý luồng — an toàn để thử lại |
| `0x08` | `CANCEL` | Yêu cầu không còn cần thiết |
| `0x09` | `COMPRESSION_ERROR` | Trạng thái HPACK bị hỏng — lỗi nghiêm trọng toàn kết nối |
| `0x0A` | `CONNECT_ERROR` | Đường hầm `CONNECT` thất bại |
| `0x0B` | `ENHANCE_YOUR_CALM` | Kiểm soát tiếp nhận — hãy giảm tốc (cũng đi kèm `ExcessiveRstStream`) |
| `0x0C` | `INADEQUATE_SECURITY` | Tham số TLS quá yếu |
| `0x0D` | `HTTP_1_1_REQUIRED` | Bên ngang hàng không thể dùng HTTP/2 cho yêu cầu này |

`connection_error(code, reason)` và `stream_error(stream_id, code, reason)` khởi
tạo các giá trị `ConnectionError` và `StreamError` bằng cách bọc mã `UInt32` thô
trong `ErrorCode.new` và sao chép (`clone`) `reason`.

## Điều khiển luồng {#flow-control}

`DEFAULT_INITIAL_WINDOW_SIZE` (`65535`) giới hạn lượng `DATA` mỗi bên có thể
truyền đi trước khi nhận được `WINDOW_UPDATE`. Mỗi khung `DATA` trừ giảm cả cửa
sổ cấp luồng lẫn cửa sổ cấp kết nối; cửa sổ âm là `FLOW_CONTROL_ERROR`. Tầng
dây truyền theo dõi và xác thực các nguyên thủy khung; việc tự động tinh chỉnh
cửa sổ theo BDP và lập lịch theo từng luồng thuộc về tầng trình điều khiển kết
nối (như `core.net.weft.http2`).

## Giới hạn đã biết {#known-limitations}

- Cây phụ thuộc ưu tiên theo RFC 7540 §5.3 không được cài đặt (đã bị loại bỏ
  trong RFC 9113 để thay bằng ưu tiên mở rộng).
- Tự động điều chỉnh cửa sổ theo BDP và ghép kênh kết nối đầy đủ nằm ở tầng trên
  mô-đun tầng dây truyền này.
- Thương lượng ALPN (`h2`) được xử lý bởi `core.net.tls` và truyền vào trình
  điều khiển HTTP/2.

## Trạng thái {#status}

| Mô-đun con | Trạng thái | Bộ kiểm thử tuân thủ |
| --- | --- | --- |
| `core.net.http2` (tổng hợp) | **partial** | [core-tests/net/http2](https://github.com/verum-lang/verum/tree/main/core-tests/net/http2) |
| `core.net.http2.error` | **stable** | [core-tests/net/http2/error](https://github.com/verum-lang/verum/tree/main/core-tests/net/http2/error) |
| `core.net.http2.hpack` | **stable** | [core-tests/net/http2/hpack](https://github.com/verum-lang/verum/tree/main/core-tests/net/http2/hpack) |
| `core.net.http2.static_table` | **stable** | [core-tests/net/http2/static_table](https://github.com/verum-lang/verum/tree/main/core-tests/net/http2/static_table) |
| `core.net.http2.stream` | **stable** | [core-tests/net/http2/stream](https://github.com/verum-lang/verum/tree/main/core-tests/net/http2/stream) |
| `core.net.http2.frame` | **partial** | [core-tests/net/http2/frame](https://github.com/verum-lang/verum/tree/main/core-tests/net/http2/frame) |
| `core.net.http2.settings` | **partial** | [core-tests/net/http2/settings](https://github.com/verum-lang/verum/tree/main/core-tests/net/http2/settings) |
| `core.net.http2.huffman` | **partial** | [core-tests/net/http2/huffman](https://github.com/verum-lang/verum/tree/main/core-tests/net/http2/huffman) |

## Xem thêm {#see-also}

- [`core.net.http3` / `core.net.h3`](/vi/docs/stdlib/net/http3/) — HTTP/3 + QPACK dùng chung bảng Huffman và mô hình bảng tĩnh.
- [`core.net.tls13`](/vi/docs/stdlib/net/tls/) — bắt tay TLS 1.3 thương lượng định danh ALPN `h2`.
- [`core.net.weft`](/vi/docs/stdlib/net/weft/overview) — framework máy chủ HTTP tích hợp các kết nối HTTP/2.
- [`core.compress`](/vi/docs/stdlib/compress) — nén tải trọng nằm ở tầng trên đóng khung HTTP/2, không nằm trong HPACK.
