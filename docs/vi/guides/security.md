---
sidebar_position: 6
title: Bảo mật
description: Xây dựng chương trình Verum an toàn — và những điều cần lưu ý.
locale: "vi"
canonicalId: "guides/security"
canonicalSha256: "d41fbed87df95440"
slug: "/vi/docs/guides/security"
---

# Bảo mật {#security}

Hệ thống kiểu và quy trình kiểm chứng của Verum loại bỏ trọn vẹn nhiều lớp
lỗ hổng bảo mật. Hướng dẫn này khảo sát các công cụ hiện có và các rủi ro
còn tồn đọng.

:::caution{title="Những gì hướng dẫn này khuyến nghị, và những gì bản build này chạy"}

Bảng dưới đây liệt kê các tầng thực thi khả dụng cho từng nguyên thủy mật mã.

| Khuyến nghị ở đây | Trạng thái trong bản build này |
|---|---|
| Chữ ký ML-DSA, trao đổi khóa ML-KEM-768 | Triển khai FIPS 203 / 204 / 205 bằng Verum thuần túy trong `core.security.pq` (kiểm tra tầng thực thi mục tiêu theo từng thuật toán). |
| Trao đổi khóa X25519 | Dẫn xuất khóa công khai và tính toán bí mật chung chạy trong trình thông dịch. Biên dịch gốc đối với các lời gọi công khai này có thể dừng lại trong quá trình hạ tầng mảng cố định. |
| HKDF, HMAC, SHA-2 | Verum thuần túy; đã kiểm chứng dưới trình thông dịch; thực thi AOT gốc còn hạn chế ở bước hạ tầng mảng cố định. |
| Mã hóa khối AES-128 / AES-256 | Đã kiểm chứng đối chiếu các vector FIPS-197 trên cả AOT Tầng 0 và Tầng 1. |
| ChaCha20, Poly1305, các AEAD | Verum thuần túy; đã kiểm chứng dưới trình thông dịch; thực thi AOT gốc còn hạn chế ở bước hạ tầng mảng cố định. |

Vì vậy lời khuyên về AEAD đứng vững về mặt thiết kế và hiện tại chỉ chạy dưới
`verum run`. Hãy kiểm tra [`security/overview`](/vi/docs/stdlib/security/overview)
trước khi lập kế hoạch dựa trên bất kỳ dòng nào ở đây — trang đó ghi nhận phép đo theo từng
nguyên thủy và được cập nhật khi các khiếm khuyết được đóng lại.

:::

## Những gì Verum ngăn chặn ngay từ cấu trúc ngôn ngữ {#what-verum-prevents-by-construction}

| Lớp lỗ hổng | Cơ chế |
|---|---|
| Use-after-free | Kiểm tra thế hệ [CBGR](/vi/docs/language/cbgr) |
| Double-free | CBGR theo dõi thế hệ hiện tại |
| Giải tham chiếu null | Không có `null`; `Maybe<T>` buộc phải xử lý |
| Tràn bộ đệm | Đánh chỉ số có kiểm tra biên; kiểu tinh chỉnh chứng minh nằm trong dải |
| Tràn số nguyên | Các API tường minh `checked_*` / `saturating_*` / `wrapping_*` |
| Đọc bộ nhớ chưa khởi tạo | `MaybeUninit<T>` + kiểm tra thoát |
| Nhầm lẫn kiểu | Kiểu định danh (nominal types); chuyển đổi tường minh |
| Tranh chấp dữ liệu (data race) | `Send` / `Sync` cưỡng chế an toàn luồng tại thời điểm biên dịch |
| Tiêm lệnh shell | `sh#"..."` tự động thoát các đối số nội suy; `Command.new(...).arg(...)` tránh phân tích cú pháp qua shell |
| Tiêm SQL / HTML | Các API truy vấn tham số hóa (`core.database`) và bộ mã hóa HTML tường minh (chỉ `json#` và `sh#` thực hiện kiểm tra tại thời điểm phân tích cú pháp trên quy trình CLI mặc định) |
| Sai lệch giải tuần tự hóa | Triển khai `Deserialize` tường minh kết hợp với kiểu tinh chỉnh |
| Dữ liệu người dùng chưa xác thực | Kiểu tinh chỉnh buộc xác thực ngay tại ranh giới |

## Những gì vẫn đòi hỏi kỷ luật lập trình {#what-still-requires-discipline}

- **Tính đúng đắn mật mã học** — dùng các nguyên thủy mật mã đã được thẩm định trong thư viện chuẩn
  tại [`core.security`](/vi/docs/stdlib/security/overview):
  [`aead`](/vi/docs/stdlib/security/aead) cho mã hóa xác thực,
  [`ecc`](/vi/docs/stdlib/security/ecc) cho X25519, [`pq`](/vi/docs/stdlib/security/pq)
  cho ML-KEM / ML-DSA, [`kdf`](/vi/docs/stdlib/security/kdf) cho HKDF.
  Đừng tự chế nguyên thủy của riêng mình — chọn sai chế độ hoặc
  cắt ngắn thẻ xác thực sẽ làm suy yếu bảo mật một cách thảm khốc.
- **Mã thời gian hằng (constant-time)** — trình biên dịch không bảo đảm khả năng chống tấn công kênh kề
  theo mặc định. Các nguyên thủy mật mã của thư viện chuẩn có tính
  thời gian hằng ngay từ cấu trúc, và
  [`core.subtle.constant_time.constant_time_eq`](/vi/docs/stdlib/subtle)
  là bắt buộc cho mọi phép so sánh byte bí mật. Đừng rẽ nhánh dựa trên
  các byte bí mật trong mã của chính bạn.
- **Tin cậy chuỗi cung ứng** — xem [mô hình tin cậy](/vi/docs/tooling/cog-packages#trust-model)
  về chữ ký cog và các khuyến cáo bảo mật.
- **Cạn kiệt tài nguyên** — DoS qua bộ nhớ, bộ mô tả tệp (FD) mở, hàng đợi tác vụ.
  Hãy dùng channel có giới hạn, semaphore, và giới hạn của `nursery`.
- **Lỗi logic nghiệp vụ** — kiểm chứng chứng minh *những gì bạn đã viết*; nếu
  đặc tả bị sai, phép chứng minh cũng không cứu được. Hãy kết hợp mã đã kiểm chứng với
  các bài kiểm thử tốt.

## Danh sách kiểm tra thực hành {#practical-checklist}

### Đầu vào {#inputs}

- Mọi đầu vào từ bên ngoài được phân tích qua các triển khai `Deserialize` định
  kiểu kèm kiểu tinh chỉnh hoặc, với cấu trúc JSON tùy ý, qua `Data` + xác
  thực tường minh.
- Xác thực biểu thức chính quy một cách tường minh qua `core.text.regex`
  (quy trình CLI mặc định không tự động chạy kiểm tra hợp lệ `rx#`).
- Dùng truy vấn tham số hóa thông qua `core.database` thay vì nội suy văn bản
  chưa đáng tin cậy vào chuỗi SQL.
- Chạy lệnh shell thông qua `Command.new(...).arg(...)` hoặc literal gắn thẻ
  `sh#"..."` (tự động thoát các giá trị nội suy) — không bao giờ nối chuỗi
  thủ công.
- Thoát ký tự đặc biệt một cách tường minh cho văn bản chưa đáng tin cậy trước
  khi kết xuất HTML.

### Ví dụ kiểm tra thời gian hằng và xóa sạch bí mật {#constant-time-and-zeroize-example}

```verum
mount core.subtle.constant_time.constant_time_eq;
mount core.subtle.zeroize.secure_zero;

fn verify_mac(expected: &[Byte], candidate: &[Byte]) -> Bool {
    constant_time_eq(expected, candidate)
}

fn main() {
    let mut key_material: [Byte; 4] = [0xAA_u8, 0xBB_u8, 0xCC_u8, 0xDD_u8];
    let probe: [Byte; 4] = [0xAA_u8, 0xBB_u8, 0xCC_u8, 0xDD_u8];
    assert(verify_mac(&key_material[..], &probe[..]));
    secure_zero(&mut key_material[..]);
    assert_eq(key_material[0], 0_u8);
}
```

### Xác thực / phân quyền {#authentication-authorisation}

- Các thao tác nhạy cảm yêu cầu `using [Auth]` — không có xác thực toàn cục.
- Dùng các kiểu bị giới hạn năng lực: `Database with [Read]` cho các khung nhìn
  không được phép ghi.
- [`security.labels`](/vi/docs/stdlib/security/labels) cung cấp thẻ phân loại
  lúc chạy và các phép so sánh tường minh. Hãy áp dụng kết quả của phép
  so sánh nhãn trong chính sách ứng dụng của bạn; việc bọc một giá trị trong
  `Labeled<T>` không tự động giới hạn nơi giá trị đó có thể chảy tới.

- Định danh khối lượng công việc (K8s / đa cụm / đa đám mây) —
  [`security.spiffe`](/vi/docs/stdlib/security/spiffe) cung cấp cho bạn
  mTLS dựa trên SPIFFE-ID với cơ chế xoay vòng khóa tự động.

### Bí mật {#secrets}

- Giữ bí mật ra khỏi nhật ký (log) và phản hồi công khai. Các thẻ `Labeled<T>` lúc chạy
  không làm trình ghi nhật ký tự động từ chối dữ liệu nhạy cảm.
- Với các kiểu nắm giữ dữ liệu khóa, hãy triển khai `Drop` để xóa sạch về 0
  bộ đệm trước khi giải phóng bằng [`core.subtle.zeroize`](/vi/docs/stdlib/subtle)
  (`secure_zero` cho lát cắt byte, `secure_zero_text` cho `Text`).
- Kéo bí mật từ một kho chuyên dụng, không dùng biến môi trường: HashiCorp
  Vault, AWS Secrets Manager, hoặc GCP Secret Manager thông qua
  [`security.secrets`](/vi/docs/stdlib/security/secrets).
- Biến môi trường vẫn tốt hơn bản rõ trên đĩa; secret của container
  tốt hơn biến môi trường ở những nơi không có kho lưu trữ bí mật.

### Mật mã học {#crypto}

- **Mã hóa xác thực** — dùng tầng AEAD:
  [AES-128/256-GCM hoặc ChaCha20-Poly1305](/vi/docs/stdlib/security/aead).
  Không bao giờ dùng AES thô / ChaCha20 thô — chúng thiếu bước xác thực.
- **Chữ ký số** — [ML-DSA (hậu lượng tử)](/vi/docs/stdlib/security/pq)
  cho ký hậu lượng tử; [Ed25519 và ECDSA-P256](/vi/docs/stdlib/security/ecc) bằng Verum thuần túy
  cho tương tác cổ điển và hệ thống cũ.
- **Trao đổi khóa** — [X25519](/vi/docs/stdlib/security/ecc) ghép cặp
  với [ML-KEM-768](/vi/docs/stdlib/security/pq) theo mô hình lai PQ là mặc định của
  TLS 1.3 / QUIC.
- **KDF** — [HKDF-SHA-256 / -SHA-384 / -SHA-512](/vi/docs/stdlib/security/kdf)
  để dẫn xuất khóa từ IKM có entropy cao. Giao diện
  [Argon2id](/vi/docs/stdlib/security/auth-primitives#argon2id-support)
  xác thực các cấu hình tham số, nhưng hàm dẫn xuất hiện trả về
  `PasswordHashError.UnsupportedBackend`.
- **MAC** — [HMAC-SHA-256](/vi/docs/stdlib/mac) là lựa chọn mặc định đúng đắn
  cho ký cookie / MAC token. Luôn kiểm chứng thẻ bằng
  `constant_time_eq`, không bao giờ dùng `==`.
- **Không bao giờ** ép kiểu `unsafe` giữa `[Byte; N]` và các kiểu khác
  mà không xóa trắng về 0 trước.

### Mạng {#network}

- **Chỉ TLS 1.3.** Ngăn xếp TLS bằng Verum thuần túy tại
  [`core.net.tls13`](/vi/docs/stdlib/net/tls/) được thiết kế chỉ hỗ trợ 1.3;
  không có cờ `tls12_fallback`. Phía client phát hiện các dấu canh gác hạ cấp
  theo RFC 8446 §4.1.3 (`"DOWNGRD\x01"` / `"DOWNGRD\x00"`) trong
  `ServerHello.random` và hủy kết nối với lỗi `ProtocolVersion`.
- Nạp kho tin cậy của hệ thống một cách tường minh:
  `ClientOptions.with_system_trust()` (H3) hoặc
  `QuicClientOptions.with_system_trust()` — cả hai đều bọc
  `TrustStore.system()` với phương án dự phòng tất định trả về một kho rỗng
  trên các backend macOS / Windows khi gặp lỗi.
- Ghim chứng chỉ (certificate pinning): khởi tạo một `TrustStore` từ các chuỗi DER
  được ghim của bạn qua `TrustStore.from_der(&[...])` và cấu hình nó trên
  `ClientConfig` cho bắt tay TLS 1.3 của bạn (lưu ý rằng `ClientOptions` và
  `QuicClientOptions` hiện giữ các trường `trust` và `verify_hostname`
  ở trạng thái riêng tư và chỉ cung cấp `with_system_trust()` làm hàm khởi tạo
  kho tin cậy công khai).
- Xác minh tên máy chủ (hostname) — được bật mặc định bên trong `ClientOptions` /
  `QuicClientOptions` (`verify_hostname: true`) qua đối khớp SAN theo RFC 6125 §6.4.
  Cơ chế lùi về CN **không được hỗ trợ** (đã lỗi thời).
- [QUIC](/vi/docs/stdlib/net/quic/) được giới hạn chống khuếch đại ở mức
  3× số byte đã nhận (§21.1) trước khi hoàn tất xác thực đường dẫn; không cần
  cấu hình — giới hạn được cưỡng chế trực tiếp trong `path.vr`.
- Giới hạn lưu lượng đầu vào: `Semaphore` cho kết nối đồng thời, leaky
  bucket cho thông lượng theo từng IP.

### Đồng thời {#concurrency}

- Dùng `nursery` với `on_error: cancel_all` để giới hạn cây tác vụ.
- Channel có giới hạn (`bounded(N)`) để giới hạn độ sâu hàng đợi.
- Tránh trạng thái chia sẻ có thể thay đổi; ưu tiên truyền thông điệp.
- `@verify(static)` bắt các vi phạm `Send` / `Sync` ngay tại thời điểm biên dịch.

### FFI {#ffi}

- Mọi khối `extern "C"` đều đi kèm một hợp đồng ranh giới
  (`requires`, `ensures`, `memory_effects`, `thread_safe`,
  `errors_via`, `@ownership`).
- Con trỏ đầu vào: kiểm tra khác null, kiểm tra giới hạn độ dài.
- Con trỏ đầu ra: xóa về 0 trước khi trả về nếu trả về khi có lỗi.
- Chuỗi đi qua ranh giới: `Text.from_utf8` — trả về
  `Result<Text, Utf8Error>`, nên đầu vào không hợp lệ là một giá trị để bạn xử lý.

### Kiểm chứng {#verification}

- Mã trọng yếu về an toàn: `@verify(thorough)`.
- Bổ đề trọng yếu về bảo mật: `@verify(certified)` kèm một biểu thức chứng minh.
- `@verify(certified)` trong CI cho bất kỳ mô-đun nào chạm tới mật mã học,
  xác thực hoặc bộ nhớ thô.

## Kiểm toán {#auditing}

```bash
verum audit                      # quét các phụ thuộc đối chiếu với CSDL khuyến cáo bảo mật
verum analyze --context          # bề mặt ngữ cảnh năng lực theo từng hàm
verum analyze --escape           # phân bố tầng tham chiếu
verum analyze --refinement       # độ bao phủ tinh chỉnh / kiểm chứng
verum analyze --all              # mọi thứ trong một lượt chạy
verum smt-stats                  # thống kê định tuyến bộ giải từ lần build gần nhất
```

## Báo cáo lỗ hổng {#reporting-vulnerabilities}

Các vấn đề bảo mật trong chính Verum: gửi email tới `security@verum-lang.org`
kèm một PoC. Đội ngũ tuân thủ chính sách công bố phối hợp 90 ngày.

## Xem thêm {#see-also}

- **[thư viện chuẩn security](/vi/docs/stdlib/security)** — nhãn bảo mật, vùng dữ liệu.
- **[Công cụ → gói cog → tin cậy](/vi/docs/tooling/cog-packages#trust-model)** — tin cậy chuỗi cung ứng.
- **[Kiểm chứng → chiến lược kỹ lưỡng](/vi/docs/verification/smt-routing#verify-thorough-verify-reliable-portfolio)** — kiểm chứng chéo giữa các bộ giải.
- **[FFI](/vi/docs/language/ffi)** — hợp đồng ranh giới.
