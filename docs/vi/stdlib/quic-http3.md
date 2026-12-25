---
title: QUIC và HTTP/3 — chuyển hướng
description: "Con trỏ tới các phần tài liệu chuyên biệt về QUIC v1 (RFC 9000/9001/9002), TLS 1.3 và HTTP/3 (RFC 9114) + QPACK (RFC 9204) thuần Verum."
status: partial
locale: "vi"
canonicalId: "stdlib/quic-http3"
canonicalSha256: "5d6701f2c1c46126"
slug: "/vi/docs/stdlib/quic-http3"
---

# QUIC và HTTP/3 {#quic-and-http-3}

Tài liệu cho ngăn xếp QUIC v1 (RFC 9000, RFC 9001, RFC 9002), TLS 1.3 và
HTTP/3 (RFC 9114) + QPACK (RFC 9204) thuần Verum nằm trong các phần tham
chiếu chuyên biệt phản ánh bố cục mô-đun `core.net.*`:

- **[`core.net.quic`](/vi/docs/stdlib/net/quic)** — Giao vận QUIC v1 (RFC
  9000 / 9001 / 9002), với các trang chuyên biệt cho
  [khung](/vi/docs/stdlib/net/quic/frames),
  [gói tin](/vi/docs/stdlib/net/quic/packets),
  [mật mã học](/vi/docs/stdlib/net/quic/crypto),
  [tham số giao vận](/vi/docs/stdlib/net/quic/transport-params), và
  [khôi phục](/vi/docs/stdlib/net/quic/recovery).
- **[`core.net.h3`](/vi/docs/stdlib/net/http3)** — HTTP/3 (RFC 9114) và
  QPACK (RFC 9204) xếp lớp trên QUIC, với các trang chuyên biệt cho
  [khung](/vi/docs/stdlib/net/http3/frames),
  [QPACK](/vi/docs/stdlib/net/http3/qpack),
  [độ ưu tiên](/vi/docs/stdlib/net/http3/priority), và
  [đẩy từ máy chủ](/vi/docs/stdlib/net/http3/server-push).
- **[`core.net.tls13`](/vi/docs/stdlib/net/tls)** — Quá trình bắt tay TLS 1.3
  được mang bên trong các khung QUIC `CRYPTO`, với các trang chuyên biệt cho
  [máy trạng thái bắt tay](/vi/docs/stdlib/net/tls/handshake),
  [danh mục phần mở rộng](/vi/docs/stdlib/net/tls/extensions),
  [lịch trình khóa](/vi/docs/stdlib/net/tls/keyschedule), và
  [lớp bản ghi](/vi/docs/stdlib/net/tls/record-layer).

## Tổng quan kiến trúc {#architecture-overview}

Tầng giao vận, bảo vệ gói tin, phát hiện mất gói và kiểm soát tắc nghẽn
(NewReno, CUBIC, BBR), bắt tay TLS 1.3 và bộ mã hóa/giải mã HTTP/3 + QPACK
đều được triển khai bằng thuần Verum mà không có lớp đệm thư viện QUIC C
bên ngoài. Các điểm vào thời gian chạy thuần Verum đang hoạt động được xuất
từ `core.net.quic` (`QuicConnection`, `QuicListener`, `QuicStream`, `QuicConfig`)
và `core.net.http3` (`Http3Client`, `Http3Server`, `Http3Request`,
`Http3Response`, `QpackEncoder`, `QpackDecoder`), cùng với các mặt tiền giao
thức định kiểu trong `core.net.quic.api` (`QuicClient`, `QuicServer`) và
`core.net.h3.{client, server}` (`H3Client`, `H3Server`).

## Ví dụ hướng dẫn {#cookbook-examples}

Để xem các ví dụ máy khách và máy chủ chạy được, hãy xem:

- [`quic-client`](/vi/docs/cookbook/quic-client)
- [`quic-server`](/vi/docs/cookbook/quic-server)
- [`h3-client`](/vi/docs/cookbook/h3-client)
- [`h3-server`](/vi/docs/cookbook/h3-server)

## Trạng thái tuân thủ {#conformance-status}

Trạng thái tuân thủ theo từng mô-đun và các giới hạn đã biết được theo dõi
trên từng trang riêng lẻ của [`core.net.quic`](/vi/docs/stdlib/net/quic),
[`core.net.h3`](/vi/docs/stdlib/net/http3), và
[`core.net.tls13`](/vi/docs/stdlib/net/tls) cũng như trong
`core-tests/INVENTORY.md`.
