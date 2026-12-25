---
sidebar_position: 1
title: core.net.tls13 — TLS 1.3
description: Cài đặt thuần Verum của RFC 8446 + RFC 8449 + RFC 8879 với các pha bắt tay định kiểu, bản ghi tiến trình được chứng minh bằng kiểu tinh chỉnh và bất biến phiên được kiểm tra bởi SMT.
locale: "vi"
canonicalId: "stdlib/net/tls/index"
canonicalSha256: "95a4e41f6e6248be"
slug: "/vi/docs/stdlib/net/tls"
---

# `core.net.tls13` — TLS 1.3 {#core-net-tls13-tls-1-3}

Một bản cài đặt thuần Verum của TLS 1.3 làm nền tảng cho lớp bọc luồng cấp cao
[`core.net.tls`](/vi/docs/stdlib/net#tls-transport) (`TlsStream`, `TlsConfig`
và `SystemCerts` với khả năng nạp `SSL_CERT_FILE` và gói CA của nền tảng) thông
qua một đường ống được định kiểu đầy đủ và xác minh bằng kiểu tinh chỉnh. Mô-đun
bám sát các đặc tả sau:

| Đặc tả | Tiêu đề | Phạm vi |
|------|-------|-------|
| [RFC 8446](https://datatracker.ietf.org/doc/html/rfc8446) | The Transport Layer Security (TLS) Protocol Version 1.3 | Tầng bản ghi, bắt tay, lịch trình khóa, 0-RTT |
| [RFC 8448](https://datatracker.ietf.org/doc/html/rfc8448) | Example Handshake Traces | Độ bao phủ KAT ở mức byte |
| [RFC 8449](https://datatracker.ietf.org/doc/html/rfc8449) | Record Size Limit | Phần mở rộng `max_fragment_length` |
| [RFC 8879](https://datatracker.ietf.org/doc/html/rfc8879) | Certificate Compression | Tương tác với nén brotli / zstd |
| [RFC 5869](https://datatracker.ietf.org/doc/html/rfc5869) | HKDF | Phần tử nguyên thủy của lịch trình khóa |
| [RFC 9147 §4.2](https://datatracker.ietf.org/doc/html/rfc9147) | DTLS 1.3 early-data semantics | Tham chiếu chéo bởi QUIC 0-RTT |

Thiết kế TLS 1.3 trong Verum có hai điểm khác biệt có chủ đích so với các bản
cài đặt sao chép trực tiếp theo cấu trúc trên dây:

1. **Các pha bắt tay định kiểu** — giá trị phiên mang trạng thái bắt tay dưới
   dạng tham số kiểu. Chuyển từ `Handshaking` sang `Established` là một phép
   chuyển đổi kiểu, không phải một kiểm tra lúc chạy.
2. **Băm bản ghi tiến trình như một tham số phụ thuộc** — mỗi thông điệp bắt tay
   được đánh chỉ số bởi giá trị băm tiền tố mà nó phải nối vào, nhờ đó các lỗi
   lệch bản ghi tiến trình (ví dụ kiểu Lucky-13) trở thành lỗi tại thời điểm
   biên dịch thay vì lỗi hủy giao thức lúc chạy.

## Bản đồ mô-đun {#module-map}

| Mối quan tâm | Mô-đun | Các kiểu chính |
|---------|--------|-----------|
| Tầng bản ghi | `core.net.tls13.record` | `RecordAead`, `ContentType`, `ProtectedRecord` |
| Lịch trình khóa | `core.net.tls13.keyschedule.{derive_secret, schedule}` | `EarlySecret`, `HandshakeSecret`, `MasterSecret` |
| Trình điều khiển bắt tay | `core.net.tls13.handshake` | `ClientSm`, `ServerSm`, `HandshakeDriver` |
| Phiên định kiểu | `core.net.tls13.session` | `TlsClient<Phase>`, `TlsServer<Phase>`, `Progress` |
| Bộ mật mã | `core.net.tls13.cipher_suite` | `CipherSuite`, `AeadKind`, `HashKind` |
| Nhóm đặt tên | `core.net.tls13.named_group` | `NamedGroup`, `Curve25519`, `P256`, `P384`, `P521` |
| Lược đồ chữ ký | `core.net.tls13.sig_scheme` | `SignatureScheme`, `default_offer_list` |
| Phần mở rộng | `core.net.tls13.handshake.extension` | `Extension`, SNI, ALPN, KeyShare, EarlyData, … |
| Cảnh báo | `core.net.tls13.alert` | `Alert`, `AlertLevel`, `AlertDescription` |
| 0-RTT / nối lại phiên | `core.net.tls13.handshake.{early_data, psk, ticket_issuer}` | `EarlyKeys`, `PskIdentity`, `ClientSession` |
| Xác thực hậu bắt tay | `core.net.tls13.handshake.post_handshake_auth` | `PostHandshakeAuthExt`, bộ kích hoạt CertificateRequest |
| Chống phát lại | `core.net.tls13.handshake.zero_rtt_antireplay` | `AntiReplayCache`, bộ lọc Bloom + thanh ghi đánh dấu |
| Chuyển giao kTLS | `core.net.tls13.record.ktls` | Tầng bản ghi giảm tải nhân Linux 5.x |

## Luồng phiên định kiểu {#typed-session-flow}

Xây dựng cấu hình máy khách với kho tin cậy của ứng dụng, một giá trị CSPRNG
32 byte mới cho `ClientHello.random`, cùng các nhóm, bộ mật mã, lược đồ chữ ký
và giao thức ALPN sẽ chào mời.

```verum
mount core.net.tls13.handshake.client_sm.Tls13ClientConfig;
mount core.net.tls13.cipher_suite.CipherSuite;
mount core.net.tls13.named_group.NamedGroup;
mount core.net.tls13.sig_scheme.SignatureScheme;
mount core.net.tls13.error.TlsError;
mount core.security.x509.TrustStore;

fn client_config(name: Text, trust: TrustStore, random: [Byte; 32])
    -> Result<Tls13ClientConfig, TlsError> {
    Tls13ClientConfig.new(name, trust, random, [NamedGroup.X25519],
        [CipherSuite.TlsAes128GcmSha256], [SignatureScheme.Ed25519Scheme], [])
}
```

`TlsClient.new(config)` khởi động quá trình bắt tay và trả về phiên đang bắt
tay cùng các byte ClientHello đi ra. Truyền từng thông điệp bắt tay đã giải mã
vào `progress`. Gọi `take_pending()` trên phiên được trả về bởi
`Progress.Continue` hoặc `Progress.Done`. Thao tác này chuyển giao hàng đợi
thông điệp bắt tay một lần duy nhất. Lượt gửi cuối cùng của máy khách bao gồm
Finished. Tầng bản ghi phải bảo vệ thông điệp đó bằng khóa lưu lượng bắt tay
của máy khách trước khi gửi dữ liệu ứng dụng. [RFC 8446 §4.4](https://www.rfc-editor.org/rfc/rfc8446#section-4.4)

Một máy khách hoặc máy chủ đã thiết lập kết nối cung cấp `write` và `recv`.
`TlsServer<Closed>.connected_summary()` cho mượn bản tóm tắt đàm phán trong
vòng đời của máy chủ đã đóng. Cả phép dẫn xuất chia sẻ khóa X25519
(`verum.x25519.scalar_mult`) lẫn việc ký/xác minh Ed25519
(`core.security.ecc.ed25519`) đều thực thi mà không cần các thư viện mật mã C
bên ngoài.

## Lịch trình khóa (RFC 8446 §7.1) {#key-schedule-rfc-8446-7-1}

Lịch trình khóa là một chuỗi HKDF tuyến tính. Mỗi phép dẫn xuất là một hàm riêng
biệt sao cho việc gắn nhầm nhãn bí mật (ví dụ: dẫn xuất bí mật `c hs traffic`
từ `server_handshake_secret`) sẽ bị hệ thống kiểu bắt giữ:

```text
zero_salt                        PSK (or zero)
   │                               │
   └─── HKDF-Extract ──────────────┘
                 │
              early_secret
                 │
          ┌──────┼──────────┐
          │      │          │
        c e      c hs        e exp
     traffic   master       master
                 │
          Derive-Secret
                 │
              ECDHE(e, s)
                 │
       HKDF-Extract(., .)
                 │
          handshake_secret
                 │
          ┌──────┼──────────┐
          │      │          │
        c hs    s hs         ...
       traffic traffic
                 │
              zero_salt
                 │
        HKDF-Extract
                 │
          master_secret
                 │
          ┌──────┼──────────┐
          │      │          │
     c ap     s ap        exp
    traffic  traffic     master
```

Ba điểm vào (`early_secret`, `handshake_secret`, `master_secret`) là các kiểu
phân biệt; `derive_secret` được tham số hóa theo mô-đun trên hàm băm
(`Sha256`, `Sha384`).

## Hợp đồng tinh chỉnh (V1–V9) {#refinement-contracts-v1-v9}

Các bất biến được mã hóa ở mức kiểu và được giải phóng bởi `verum verify`:

| # | Bất biến | Mô-đun |
|---|-----------|--------|
| V1 | Số thứ tự bản ghi tăng đơn điệu (theo từng hướng) | `record` |
| V2 | AEAD nonce = IV tĩnh xor bộ đếm tuần tự (§5.3) | `record` |
| V3 | `SignatureScheme.default_offer_list()` phân biệt + không rỗng | `sig_scheme` |
| V4 | `CipherSuite.aead_kind()` khớp với loại hàm băm (bất biến bộ TLS 1.3) | `cipher_suite` |
| V5 | Băm bản ghi tiến trình mở rộng đơn điệu | `handshake.transcript` |
| V6 | `CertificateRequest` xác thực hậu bắt tay được phép tại 0 hoặc nhiều vị trí | `handshake.post_handshake_auth` |
| V7 | Cửa sổ chống phát lại `(psk_id, ClientHello hash)` không bao giờ thu hẹp | `handshake.zero_rtt_antireplay` |
| V8 | Các mức cảnh báo (`Warning`/`Fatal`) vét cạn kiểu liệt kê mô tả | `alert` |
| V9 | Các ranh giới cập nhật khóa ≥ giới hạn bảo mật | dùng chung với `key_update` của QUIC |

Mỗi bất biến đều có một tệp định lý dưới `vcs/specs/L2-standard/net/tls13/`.
Các chứng minh phụ thuộc vào việc HKDF được tiên đề hóa theo đặc tả RFC 5869
(hiển thị qua `verum audit --framework-axioms`).

## 0-RTT / nối lại phiên {#0-rtt-resumption}

Một máy chủ có thể gửi `NewSessionTicket` sau khi nhận được `Finished` của máy
khách. Trên máy khách đã thiết lập kết nối, `recv` cung cấp sự kiện hậu bắt tay
mới nhất thông qua `last_post_handshake()`. Khi sự kiện đó là
`NewSession(ticket)`, phía gọi sở hữu vé đó. Hãy lấy nó ra trước khi xử lý
thông điệp hậu bắt tay tiếp theo hoặc đóng phiên. `close` sẽ xóa sự kiện này.
[RFC 8446 §4.6.1](https://www.rfc-editor.org/rfc/rfc8446#section-4.6.1)

`TlsClient.new(config)` bắt đầu một cuộc bắt tay mới hoàn toàn. Việc xuất trình
một vé đã lưu và gửi dữ liệu ứng dụng sớm đòi hỏi một hàm dựng máy khách nối lại
phiên, vốn không được phơi bày trên API công khai.

Máy chủ phải thực thi chống phát lại. `zero_rtt_antireplay` cung cấp hai chiến
lược — vé dùng một lần (hủy ngay ở lần dùng đầu tiên) và khử trùng bằng bộ lọc
Bloom trên `(psk_id, ClientHello-hash)` — theo RFC 8446 §8.

## Xác thực hậu bắt tay (RFC 8446 §4.6.2) {#post-handshake-authentication-rfc-8446-4-6-2}

`post_handshake_auth.PostHandshakeAuthExt` cho phép máy chủ tạo một
`CertificateRequest` tại bất kỳ thời điểm nào sau khi bắt tay hoàn tất. Phiên
định kiểu mang một tham số ảo `HasClientAuth` chuyển trạng thái ngay khi máy
khách gửi thông điệp `Certificate` hậu bắt tay của nó, nhờ đó tầng ứng dụng có
thể khẳng định `client.is_authenticated()` trong một ngữ cảnh có kiểu tinh chỉnh.

## Giảm tải kTLS {#ktls-offload}

`core.net.tls13.record.ktls` phơi bày một tầng bản ghi giảm tải nhân Linux 5.x:
sau khi bắt tay hoàn tất, `TlsClient<Established>` có thể chuyển giao các khóa
lưu lượng của mình cho nhân thông qua `setsockopt(TLS_TX)` /
`setsockopt(TLS_RX)`. Các thao tác `write`/`read` sau đó đi trực tiếp qua I/O
`TcpStream` thuần túy — nhân hệ điều hành thực hiện AEAD. Điều này tiết kiệm một
lần sao chép trên mặt phẳng dữ liệu mà không làm suy yếu các đảm bảo của máy
trạng thái TLS 1.3 (quá trình bắt tay, cập nhật khóa, cảnh báo và xác thực hậu
bắt tay đều vẫn nằm trong Verum).

## Kiểm thử {#testing}

- Các vết kiểm thử RFC 8448 ở mức byte:
  `vcs/specs/L2-standard/net/tls13/rfc8448_*.vr` (§3, §4, §5, §6, §7).
- Các bài kiểm thử cảnh báo kiểm tra mọi mô tả cảnh báo ở cả hai mức độ.
- Các bài kiểm thử đơn vị bộ nhớ đệm chống phát lại mô phỏng các bộ lọc Bloom
  10⁶ mục và xác minh tỷ lệ dương tính giả.

## Các trang chuyên sâu {#deep-dive-pages}

- [Máy trạng thái bắt tay (RFC 8446 §4)](/vi/docs/stdlib/net/tls/handshake) — tiến
  trình máy khách / máy chủ có kiểu trạng thái, toàn bộ 10 thông điệp bắt tay,
  gộp băm bản ghi tiến trình + khởi tạo lại hạt giống HRR, Finished MAC, ngữ
  cảnh CertificateVerify.
- [Phần mở rộng (RFC 8446 §4.2)](/vi/docs/stdlib/net/tls/extensions) — danh mục
  đầy đủ kèm bố cục trên dây: SNI, ALPN, key_share, supported_versions, PSK,
  early_data, signature_algorithms(_cert), cookie, status_request,
  record_size_limit, quic_transport_parameters.
- [Lịch trình khóa (RFC 8446 §7)](/vi/docs/stdlib/net/tls/keyschedule) —
  HKDF-Expand-Label, Derive-Secret, chuỗi early → handshake → master, các định
  lý V1/V2.
- [Tầng bản ghi (RFC 8446 §5)](/vi/docs/stdlib/net/tls/record-layer) — phần đầu
  ngoài TLSPlaintext, TLSInnerPlaintext, đóng/mở AEAD, cấu trúc nonce, tính đơn
  điệu V8.

## Xem thêm {#see-also}

- [`core.net.quic`](/vi/docs/stdlib/net/quic/) — QUIC tiêu thụ `tls13.handshake`
  thông qua các khung CRYPTO; bề mặt `session` được tái sử dụng.
- [`core.net.h3`](/vi/docs/stdlib/net/http3/) — HTTP/3 được đàm phán qua ALPN
  nằm phía trên.
- [`core.security`](/vi/docs/stdlib/security/overview) — xác thực chuỗi chứng
  chỉ (`TrustStore.verify(...)`) và các phần tử nguyên thủy mật mã / AEAD / KDF
  mà lịch trình khóa sử dụng.

## Trạng thái {#status}

`core.net.tls13` cài đặt máy trạng thái bắt tay 1-RTT và 0-RTT theo RFC 8446,
lịch trình khóa HKDF, HelloRetryRequest, xác thực hậu bắt tay phía máy chủ,
bộ nhớ đệm chống phát lại (chiến lược bộ lọc Bloom và thanh ghi đánh dấu), bảo
vệ bản ghi và giảm tải kTLS trên Linux, được hỗ trợ bởi các phần tử nguyên thủy
X25519 và Ed25519 thuần Verum.

Độ bao phủ tuân thủ trên các mô-đun con của `core.net.tls13` mới đạt một phần
trong trình thông dịch, và hàm dựng máy khách nối lại phiên để xuất trình vé đã
lưu kèm dữ liệu ứng dụng sớm chưa được phơi bày trên API công khai của
`TlsClient`. Kiểm tra `core-tests/INVENTORY.md` để biết trạng thái tuân thủ
theo từng mô-đun con, và `vcs/specs/L2-standard/net/tls13/` để xem các vết đáp
án biết trước RFC 8448 cùng các định lý tinh chỉnh được giải phóng bằng SMT
(`V1`, `V2`, `V8`).

Vệ sinh bảo mật xuyên suốt mô-đun thực thi việc so sánh bí mật trong thời gian
hằng số, xóa về không khi hủy đối với các bộ đệm byte bí mật, ngăn chặn hạ cấp
giao thức, entropy CSPRNG của nền tảng, bảo vệ chống phát lại 0-RTT và từ chối
đầu vào sai định dạng.
