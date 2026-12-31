---
sidebar_position: 1
title: Tổng quan về Thư viện chuẩn
description: "Một thư viện chuẩn Verum thống nhất — 53 mô-đun cốt lõi được tổ chức theo hệ thống phân cấp phụ thuộc 9 vòng, chỉ mục tác vụ nhanh, các kiểu ngữ nghĩa và mức độ sẵn sàng theo thời gian chạy."
locale: "vi"
canonicalId: "stdlib/overview"
canonicalSha256: "314c0b33537e9c15"
slug: "/vi/docs/stdlib/overview"
---

# Tổng quan về Thư viện chuẩn {#standard-library-overview}

Verum cung cấp **một** thư viện chuẩn duy nhất — **`core`** — được viết bằng Verum và biên dịch thành kho lưu trữ VBC tiền biên dịch nhúng (`runtime.vbca`). Không có sự **tách biệt giữa `core` và `std`**: từ vựng nền tảng (`Maybe`, `Result`, `List`, `Text`), giao diện hệ thống trực tiếp của hệ điều hành, đồng thời hóa có cấu trúc, mạng, cơ sở dữ liệu, mật mã học, toán học thuần Verum (thay thế cho `libm` của libc) và các nguyên thủy kiểm chứng đều nằm trong `core/`.

Thay vì tách thư viện theo ranh giới bộ cấp phát, Verum tổ chức các năng lực theo cấu hình `@cfg(runtime = "...")` (`full`, `single_thread`, `no_async`, `no_heap`, `embedded`, và `no_runtime` (`"none"`)) và nạp các mô-đun một cách lười biếng từ `runtime.vbca` dựa trên khả năng tiếp cận từ đồ thị `mount` của bạn.

## Bắt đầu nhanh {#quick-start}

```verum
mount core.time.Duration;

fn main() {
    // Từ vựng ngôn ngữ (Maybe, Result, List, Map, Set, Text, Heap, assert)
    // được cung cấp tự động thông qua core.prelude; `print` là hàm dựng sẵn của trình biên dịch.
    let mut tags: List<Text> = List.new();
    tags.push("systems".clone());
    tags.push("verified".clone());

    let budget = Duration.from_millis(25);
    print(f"Loaded {tags.len()} tags (budget: {budget.as_millis()} ms)");
}
```

## Tôi muốn… — Chỉ mục tác vụ nhanh {#i-want-to-quick-task-index}

| Tác vụ | Bắt đầu tại đây |
| --- | --- |
| Sử dụng `Maybe`, `Result`, `Iterator`, `Heap`, `Shared`, `Cow`, `Cell`, thử lại, semver hoặc glob | [`core.base`](/vi/docs/stdlib/base) |
| Làm việc với `List`, `Map`, `Set`, `Deque`, `BTreeMap`, `BinaryHeap`, bộ nhớ đệm LRU hoặc đồ thị | [`core.collections`](/vi/docs/stdlib/collections) |
| Xử lý `Text` UTF-8, định dạng chuỗi, regex, hoặc số chính xác `Decimal` / `BigInt` | [`core.text`](/vi/docs/stdlib/text), [`core.text.numeric.decimal`](/vi/docs/stdlib/decimal) |
| Đọc/ghi tệp, thao tác đường dẫn, sử dụng stdio hoặc khởi tạo tiến trình con | [`core.io`](/vi/docs/stdlib/io) |
| Đo lường `Duration`, `Instant` đơn điệu hoặc `SystemTime` theo đồng hồ hệ thống | [`core.time`](/vi/docs/stdlib/time) |
| Viết đồng thời hóa có cấu trúc (`Future`, tác vụ, nursery, kênh, `select`, bộ định thời, bộ sinh) | [`core.async`](/vi/docs/stdlib/async) |
| Đồng bộ hóa luồng (`Atomic*`, `Mutex`, `RwLock`, `Once`, `Barrier`, `WaitGroup`) | [`core.sync`](/vi/docs/stdlib/sync) |
| Cấu hình bộ thực thi, nhóm luồng, bộ cấp phát ngăn xếp/arena hoặc cây giám sát OTP | [`core.runtime`](/vi/docs/stdlib/runtime) |
| Tiêm dịch vụ thời gian chạy (`context`, `provide`, `using [...]`, phạm vi, nhà cung cấp) | [`core.context`](/vi/docs/stdlib/context) |
| Xây dựng máy chủ HTTP/1.1, HTTP/2, HTTP/3, TLS, WebSocket hoặc REST (Weft) | [`core.net`](/vi/docs/stdlib/net), [`core.net.weft`](/vi/docs/stdlib/net/weft/overview), [`core.net.http2`](/vi/docs/stdlib/http2), [`QUIC & HTTP/3`](/vi/docs/stdlib/quic-http3) |
| Phân tích cấu hình JSON, CBOR, MessagePack, Base64, Hex, DER, PEM, Protobuf hoặc TOML/YAML/INI | [`core.encoding`](/vi/docs/stdlib/encoding), [`core.configuration`](/vi/docs/stdlib/configuration), [`core.protobuf`](/vi/docs/stdlib/protobuf) |
| Truy vấn SQLite (động cơ thuần Verum), PostgreSQL hoặc MySQL với giao dịch affine | [`core.database`](/vi/docs/stdlib/database), [`postgres`](/vi/docs/stdlib/database-postgres), [`mysql`](/vi/docs/stdlib/database-mysql) |
| Kết nối với Redis, lưu trữ đối tượng tương thích S3, bộ nhớ đệm hoặc MeiliSearch | [`core.redis`](/vi/docs/stdlib/redis), [`core.storage`](/vi/docs/stdlib/storage), [`core.cache`](/vi/docs/stdlib/cache), [`core.search`](/vi/docs/stdlib/search) |
| Nén dữ liệu (`gzip`, `zstd`, `brotli`, `lz4`) hoặc đọc/ghi kho lưu trữ `tar` / `zip` | [`core.compress`](/vi/docs/stdlib/compress), [`core.archive`](/vi/docs/stdlib/archive) |
| Tính toán hàm băm, MAC, giá trị ngẫu nhiên an toàn/tất định hoặc so sánh hằng thời gian | [`core.hash`](/vi/docs/stdlib/hash), [`core.mac`](/vi/docs/stdlib/mac), [`core.random`](/vi/docs/stdlib/random), [`core.subtle`](/vi/docs/stdlib/subtle) |
| Mã hóa, ký số (Ed25519/RSA), xác minh X.509/JWT/OIDC/TUF/Sigstore hoặc lấy bí mật | [`core.security`](/vi/docs/stdlib/security), [`tổng quan bảo mật`](/vi/docs/stdlib/security/overview) |
| Xây dựng công cụ CLI, đường ống shell (`sh#"..."`) hoặc giao diện dòng lệnh tương tác (TUI) | [`core.cli`](/vi/docs/stdlib/cli), [`core.shell`](/vi/docs/stdlib/shell), [`core.term`](/vi/docs/stdlib/term) |
| Phát dấu vết OpenTelemetry, chỉ số Prometheus, xử lý tín hiệu Unix hoặc kiểm tra bản kết xuất hoảng loạn | [`core.tracing`](/vi/docs/stdlib/tracing), [`core.metrics`](/vi/docs/stdlib/metrics), [`core.signal`](/vi/docs/stdlib/signal), [`core.diagnostics`](/vi/docs/stdlib/diagnostics) |
| Tính toán đại số tuyến tính, vi phân tự động, tensor, SIMD khả chuyển hoặc tiền tệ ISO 4217 chính xác | [`core.math`](/vi/docs/stdlib/math), [`core.simd`](/vi/docs/stdlib/simd), [`core.money`](/vi/docs/stdlib/money) |
| Sinh định danh UUID/ULID/NanoID/Snowflake, nhúng mã kịch bản Verum hoặc kiểm tra cog `.vbca` | [`core.id`](/vi/docs/stdlib/id), [`core.script`](/vi/docs/stdlib/script), [`core.cog`](/vi/docs/stdlib/cog) |
| Viết siêu chương trình biên dịch, chứng minh hình thức, API kiểm chứng hoặc kiểm tra ATS-V | [`core.meta`](/vi/docs/stdlib/meta), [`core.proof`](/vi/docs/stdlib/proof), [`core.verify`](/vi/docs/stdlib/verify), [`core.architecture`](/vi/docs/stdlib/architecture) |

## Các mô-đun cấp cao nhất {#top-level-modules}

`core/` công bố **53 mô-đun cấp cao nhất** (51 thư mục mô-đun cùng `core/diagnostics.vr` và `core/signal.vr`), được phân nhóm dưới đây thành 12 lĩnh vực.

### 1. Từ vựng cốt lõi & bộ nhớ {#1-core-vocabulary-memory}

| Mô-đun | Mục đích |
| --- | --- |
| [`core.base`](/vi/docs/stdlib/base) | `Maybe`, `Result`, `Ordering`, `Iterator`, các giao thức toán tử và năng lực, `Heap`, `Shared`, `Cow`, `Cell`/`RefCell`, `panic`/`assert`, `env`, `serde`, `semver`, `glob`, `retry` |
| [`core.collections`](/vi/docs/stdlib/collections) | `List`, `Map`, `Set`, `Deque`, `BTreeMap`, `BTreeSet`, `BinaryHeap`, `LruCache`, `BloomFilter`, `Graph` |
| [`core.text`](/vi/docs/stdlib/text) | `Text` UTF-8, `Char`, `TextBuilder`, định dạng, `Regex` thuần Verum, hằng gắn thẻ, gập chữ hoa/thường, số học chính xác ([`Decimal`](/vi/docs/stdlib/decimal), `BigInt`, `BigDecimal`, `Rational`, `modular`) |
| [`core.mem`](/vi/docs/stdlib/mem) | Bộ cấp phát CBGR, `AllocationHeader` 32 byte, `ThinRef`/`FatRef`, quyền năng, kỷ nguyên, con trỏ nguy hại (hazard pointer), arena |
| [`core.intrinsics`](/vi/docs/stdlib/intrinsics) | Nội hàm trình biên dịch: số học, thao tác bit, dấu phẩy động, bộ nhớ, nguyên tử, SIMD, thời gian chạy và các phép toán cấp thấp đặc thù kiến trúc `@llvm_only` |

### 2. Hệ thống, I/O & thời gian {#2-system-i-o-time}

| Mô-đun | Mục đích |
| --- | --- |
| [`core.sys`](/vi/docs/stdlib/sys) | Khởi động nhân V-LLSI: lời gọi hệ thống trực tiếp của HĐH (Linux), `libSystem` (macOS), `kernel32`/`ntdll` (Windows), `IOEngine`, MMIO, ngắt, `embedded`/`no_runtime` |
| [`core.io`](/vi/docs/stdlib/io) | Các giao thức `Read`/`Write`/`BufRead`, `File`, `Path`, thao tác hệ thống tệp, stdio, tiến trình con |
| [`core.time`](/vi/docs/stdlib/time) | `Duration`, `Instant` đơn điệu, `SystemTime` theo đồng hồ hệ thống |
| [`core.signal`](/vi/docs/stdlib/signal) | Đăng ký tín hiệu Unix (`linux` / `macos`) bất đồng bộ (`ctrl_c`, `terminate`, `signal_stream`, `SignalStream`) |

### 3. Đồng thời hóa, thời gian chạy & ngữ cảnh {#3-concurrency-runtime-contexts}

| Mô-đun | Mục đích |
| --- | --- |
| [`core.sync`](/vi/docs/stdlib/sync) | `Atomic*`, `Mutex`, `RwLock`, `Once`, `OnceLock`, `Condvar`, `Semaphore`, `Barrier`, `WaitGroup` |
| [`core.async`](/vi/docs/stdlib/async) | `Future`, `Task`, nursery có cấu trúc, kênh, `select`, `join`, khoảng/bộ định thời bất đồng bộ, bộ sinh, hủy bỏ |
| [`core.runtime`](/vi/docs/stdlib/runtime) | Các cấu hình thời gian chạy mô-đun hóa, bộ thực thi đánh cắp công việc, luồng HĐH và nhóm luồng, `ExecutionEnv`, chiến lược khôi phục, cây giám sát OTP, bộ cấp phát ngăn xếp/arena |
| [`core.context`](/vi/docs/stdlib/context) | Tiêm phụ thuộc thời gian chạy hỗ trợ `context`, `provide`, và `using [...]`: phạm vi, nhà cung cấp, lỗi ngữ cảnh, các hợp đồng dịch vụ chuẩn |

### 4. Mạng & lưới dịch vụ {#4-networking-service-mesh}

| Mô-đun | Mục đích |
| --- | --- |
| [`core.net`](/vi/docs/stdlib/net) | Địa chỉ IP/CIDR, DNS, socket TCP/UDP/Unix, TLS 1.3, HTTP/1.1, [HTTP/2](/vi/docs/stdlib/http2), [QUIC & HTTP/3](/vi/docs/stdlib/quic-http3), WebSocket, [proxy](/vi/docs/stdlib/proxy), khung máy chủ [Weft](/vi/docs/stdlib/net/weft/overview) |
| [`core.mesh`](/vi/docs/stdlib/mesh) | Tích hợp lưới dịch vụ không proxy: máy khách Envoy xDS v3 (ADS) và máy khách/CRD Kubernetes Gateway API v1 |

### 5. Định dạng dữ liệu, nén & cấu hình {#5-data-formats-compression-configuration}

| Mô-đun | Mục đích |
| --- | --- |
| [`core.encoding`](/vi/docs/stdlib/encoding) | JSON (RFC 8259), JSON Pointer, JCS, CBOR, MessagePack, Base64, Base32, Hex, PEM, DER, varint |
| [`core.protobuf`](/vi/docs/stdlib/protobuf) | Bộ mã hóa/giải mã định dạng dây Protocol Buffers và trình đọc dạng luồng |
| [`core.compress`](/vi/docs/stdlib/compress) | `Codec` thống nhất cho gzip, deflate, zlib, brotli, zstd và lz4 |
| [`core.archive`](/vi/docs/stdlib/archive) | Định dạng vùng chứa (`tar`/USTAR/PAX, `zip`, `ar`, `cpio`) có thể kết hợp qua `core.compress` |
| [`core.configuration`](/vi/docs/stdlib/configuration) | Cây `ConfigValue` phổ quát qua TOML, YAML, JSON, INI và nguồn biến môi trường với chuyển đổi chéo định dạng và `LossPolicy` |

### 6. Cơ sở dữ liệu, bộ nhớ đệm & lưu trữ {#6-databases-caching-storage}

| Mô-đun | Mục đích |
| --- | --- |
| [`core.database`](/vi/docs/stdlib/database) | Khung máy khách Spindle DB: động cơ SQLite thuần Verum, bộ điều hợp [PostgreSQL](/vi/docs/stdlib/database-postgres) và [MySQL](/vi/docs/stdlib/database-mysql) với `Transaction` affine, sao lưu trực tuyến, hook, BLOB I/O, `LISTEN/NOTIFY` và `COPY` |
| [`core.redis`](/vi/docs/stdlib/redis) | Máy khách RESP3, lệnh định kiểu, pub/sub, luồng, giao dịch và kịch bản Lua |
| [`core.cache`](/vi/docs/stdlib/cache) | Giao thức trừu tượng `CacheBackend` với bộ điều hợp bộ nhớ, Redis và đa tầng |
| [`core.storage`](/vi/docs/stdlib/storage) | Giao thức trừu tượng `ObjectStore` với bộ điều hợp `MemoryObjectStore` an toàn luồng và các bộ điều hợp tương thích S3 (SigV4) |
| [`core.search`](/vi/docs/stdlib/search) | Giao thức trừu tượng `SearchIndex` với đại số truy vấn theo khía cạnh, `MemorySearchIndex` an toàn luồng và bộ điều hợp Meilisearch |
| [`core.money`](/vi/docs/stdlib/money) | Bộ mô tả `Currency` chuẩn ISO 4217, số học `Money` chính xác theo đơn vị phụ và chia đều công bằng |

### 7. Mật mã học, bảo mật & danh tính {#7-cryptography-security-identity}

| Mô-đun | Mục đích |
| --- | --- |
| [`core.hash`](/vi/docs/stdlib/hash) | Hàm băm nhóm theo bảo đảm: `checksum` (CRC-32/32C), `fast` (XXH64/MurmurHash3/FNV), `crypto` (SHA-2, SHA-3/SHAKE, BLAKE3), `legacy` (SHA-1) |
| [`core.mac`](/vi/docs/stdlib/mac) | Xác thực thông điệp dùng khóa: HMAC-SHA-1/256/384/512 và Poly1305 với xác minh hằng thời gian |
| [`core.random`](/vi/docs/stdlib/random) | `secure` (CSPRNG nền tảng) so với `deterministic` (PRNG tái lập được và các phân phối) |
| [`core.subtle`](/vi/docs/stdlib/subtle) | So sánh hằng thời gian và xóa về 0 chống tối ưu hóa |
| [`core.id`](/vi/docs/stdlib/id) | Định danh duy nhất: UUID, ULID, NanoID, Snowflake |
| [`core.security`](/vi/docs/stdlib/security) | Bộ giải pháp bảo mật hợp nhất ([tổng quan](/vi/docs/stdlib/security/overview)): KDF (HKDF, PBKDF2), mật mã đối xứng (AES, ChaCha20), AEAD (AES-GCM, ChaCha20-Poly1305), ECC (Ed25519, X25519, P-256, ECVRF, BLS12-381), RSA, HPKE, hậu lượng tử (ML-KEM, ML-DSA, SLH-DSA/SPHINCS+), ZK (Halo2, STARK), X.509/PKI, JWT/COSE/OTP/WebAuthn/OIDC, TUF/Sigstore/SLSA/nhật ký minh bạch, danh tính khối lượng công việc SPIFFE, trình quản lý bí mật (Vault, AWS, GCP), nhãn luồng thông tin, vùng nhớ và năng lực thời gian chạy |

### 8. Khả năng quan sát & chẩn đoán {#8-observability-diagnostics}

| Mô-đun | Mục đích |
| --- | --- |
| [`core.tracing`](/vi/docs/stdlib/tracing) | `TraceId`/`SpanId` tương thích OpenTelemetry, `Span`, bộ lấy mẫu, bộ xử lý, bộ xuất và truyền lan W3C Trace Context |
| [`core.metrics`](/vi/docs/stdlib/metrics) | `Counter`, `UpDownCounter`, `Gauge`, `Histogram` không khóa, `Registry` giới hạn lực lượng, đồng hồ đo EWMA và định dạng văn bản Prometheus |
| [`core.diagnostics`](/vi/docs/stdlib/diagnostics) | Nhóm mô-đun nội quan thời gian chạy chỉ đọc: `PanicReport`, `MemHeaderView`, `CallFrame`, vòng kiểm tra quyền năng CBGR (`CapEvent`) và `TaskInfo` bất đồng bộ |

### 9. CLI, shell & giao diện đầu cuối {#9-cli-shell-terminal-ui}

| Mô-đun | Mục đích |
| --- | --- |
| [`core.cli`](/vi/docs/stdlib/cli) | Phân tích argv khai báo, tham số định kiểu tinh chỉnh, `AppBuilder`, trợ giúp thích ứng, hoàn thiện shell/trang hướng dẫn, mã `sysexits` |
| [`core.shell`](/vi/docs/stdlib/shell) | Hằng gắn thẻ `sh#"..."`, thoát ký tự an toàn, đường ống luồng định kiểu, DSL lệnh Git và Docker, xử lý tín hiệu được bảo vệ |
| [`core.term`](/vi/docs/stdlib/term) | Khung TUI 7 lớp: I/O thô (`termios`/`wincon`), sự kiện, định kiểu, kết xuất ô, động cơ bố cục, widget, ứng dụng kiến trúc Elm |

### 10. Toán học & tính toán vector {#10-math-vector-compute}

| Mô-đun | Mục đích |
| --- | --- |
| [`core.math`](/vi/docs/stdlib/math) | Toán học thuần Verum (thay thế `libm`), hàm sơ cấp/đặc biệt, đại số tuyến tính, vi phân tự động, ODE, tối ưu hóa, tensor, mạng nơ-ron, lý thuyết kiểu HoTT/lập phương và các khung hình thức |
| [`core.simd`](/vi/docs/stdlib/simd) | Các kiểu và phép toán SIMD khả chuyển: `Vec<T, N>`, `Mask<N>`, gather/scatter, phép rút gọn, hoán vị |

### 11. Siêu lập trình, công cụ & kiểm chứng {#11-metaprogramming-tooling-verification}

| Mô-đun | Mục đích |
| --- | --- |
| [`core.meta`](/vi/docs/stdlib/meta) | Lập trình tại thời điểm biên dịch: `TokenStream`, phản chiếu AST, `TypeInfo`, `BuildAssets`, `quote { ... }`, `@derive` |
| [`core.cog`](/vi/docs/stdlib/cog) | Công cụ gói: `CogManifest` định kiểu, trình đọc kho lưu trữ `.vbca`, phong bì chữ ký Ed25519, bộ giải quyết phụ thuộc |
| [`core.script`](/vi/docs/stdlib/script) | Kịch bản nhúng: biên dịch và thực thi mã kịch bản Verum nội tiến trình trên trình thông dịch VBC |
| [`core.proof`](/vi/docs/stdlib/proof) | Mã mang chứng minh, cầu nối nhân, giao thức phản chiếu và các khối xây dựng chiến thuật |
| [`core.verify`](/vi/docs/stdlib/verify) | API kiểm chứng hạng nhất: các mức kiểm chứng, lượt thử chứng minh, chứng chỉ, kiểm tra tính nhất quán |
| [`core.architecture`](/vi/docs/stdlib/architecture) | Hệ thống Kiểu Kiến trúc (ATS-V): từ vựng `@arch_module` (`Foundation`, `MsfsStratum`, `Lifecycle`), các kiểu chuẩn tắc, danh mục phản mẫu, MTAC |

### 12. Ngữ nghĩa hình thức & nền tảng lý thuyết kiểu {#12-formal-semantics-type-theory-foundations}

| Mô-đun | Mục đích |
| --- | --- |
| [`core.types`](/vi/docs/stdlib/types) | Loại đa hình (polymorphic kinds), lý thuyết kiểu định lượng (QTT) và lý thuyết kiểu hai tầng (2LTT) |
| [`core.logic`](/vi/docs/stdlib/logic) | Các nhân logic tình thái (Kripke), logic tuyến tính và logic phân tách (separation logic) |
| [`core.concurrency`](/vi/docs/stdlib/concurrency) | Các mô hình đồng thời hóa định kiểu: tiến trình π-calculus và kiểu phiên |
| [`core.control`](/vi/docs/stdlib/control) | Phần tiếp tục có giới hạn (`shift` / `reset`) |
| [`core.eval`](/vi/docs/stdlib/eval) | Đại số hạng gọi-theo-đẩy-giá-trị (CBPV) |
| [`core.action`](/vi/docs/stdlib/action) | Đối ngẫu Actic/Ontic: khớp nối, thực hiện, nguyên thủy ε, monad tính toán, thiết kế ludics, nhất quán chuẩn |
| [`core.theory_interop`](/vi/docs/stdlib/theory-interop) | Sổ đăng ký lý thuyết, dịch mở rộng Kan, kiểm toán nhất quán hạ tầng (descent coherence) và giao thức trao đổi JSON-RPC |

:::info{title="Về core.prelude và core/target"}
- **`core.prelude`** được định nghĩa nội tuyến bên trong `core/mod.vr` và được nhập tự động vào mọi mô-đun Verum (trừ khi bị tắt bằng `@no_implicit_prelude`). Nó tuân theo một **quy luật bao hàm ngôn ngữ** nghiêm ngặt: nó chỉ tái xuất những gì văn phạm, trình kiểm tra kiểu và `@derive(...)` yêu cầu (`Maybe`, `Result`, `Ordering`, các giao thức/toán tử/lỗi cốt lõi, mô hình `Iterator` và các hàm tạo khoảng, các trình trợ giúp `panic`/`assert`, `Heap`/`Shared`/`Cow`/`Cell`/`RefCell`, phương thức nguyên thủy, ép kiểu, `Text`, `format_debug`/`format_debug_text`, và `List`/`Map`/`Set` trực tiếp từ các mô-đun định nghĩa ở Vòng 0 của chúng). `print` là hàm dựng sẵn của trình biên dịch thay vì mục tái xuất của prelude, và các thư viện như `io`, `sync`, `time`, `math` cùng các dịch vụ `context` chuẩn luôn được gắn kết (mount) tường minh.
- **`target`** được gán vào Vòng 1 trong `core/rings.toml` cho các bộ mô tả đích nền tảng, trong khi thư mục `core/target/` trên đĩa lưu trữ các tạo phẩm xây dựng và kiểm toán cục bộ chứ không phải một mô-đun thư viện chuẩn cấp cao nhất được công bố.
:::

## Kiến trúc phân tầng {#layered-architecture}

Hệ thống phân cấp phụ thuộc của thư viện chuẩn là **dữ liệu khai báo, được cưỡng chế trên mọi pull request**. `core/rings.toml` gán mọi mô-đun (và mô-đun con được tinh chỉnh) vào một trong **9 vòng** (`0`, `0.5`, `1`, `1.5`, `2`, `3`, `4`, `5`, `5.5`), và `scripts/ci/check_core_rings.py` kiểm tra đồ thị `mount` thực tế đối chiếu với nó:

```sh
python3 scripts/ci/check_core_rings.py
```

Một lệnh gắn kết gốc (`mount core.*;`) được tính là phụ thuộc vào toàn bộ bề mặt tái xuất trong `core/mod.vr`. Các vòng thấp hơn sử dụng lệnh gắn kết có chọn lọc tới các mô-đun định nghĩa để không bao giờ tạo ra cạnh hướng lên.

| Vòng | Tên tầng | Thành viên (`core/rings.toml`) |
| --- | --- | --- |
| **0** | `primitive` *(gắn kết nội tại)* | `base`, `types`, `intrinsics`, `collections.{list, map, set, slice}`, `text.{text, char, binary64}` |
| **0.5** | `contract` | `context.random`, `base.serde` |
| **1** | `platform` *(gắn kết nội tại)* | `sys`, `mem`, `target`, `sync.atomic`, `intrinsics.lowlevel`, `simd`, `net.addr`, `base.env` |
| **1.5** | `byte-primitive` | `hash`, `mac`, `random`, `subtle`, `security.ecc`, `security.kdf.{hkdf, pbkdf2}`, `security.cipher`, `security.aead` |
| **2** | `data` | `collections`, `text`, `encoding`, `math`, `simd.bytes`, `logic`, `io`, `time`, `sync`, `net.url`, `sys.interrupt`, `configuration`, `math.frameworks.msfs.key_symbols`, `id`, `base.{semver, semver_constraint, glob, string_distance, data, log, retry, coinductive}` |
| **3** | `runtime` | `async`, `concurrency`, `runtime` (bao gồm `runtime.thread`, `runtime.pool`), `context`, `control`, `tracing`, `metrics`, `signal`, `sys.signal`, `cache`, `action`, `eval`, `math.{distributed, random_vec, stack_model}`, `theory_interop.coord` |
| **4** | `language-services` | `meta`, `cog`, `proof`, `verify`, `archive`, `script`, `diagnostics` |
| **5** | `domain` | `database`, `net`, `security`, `term`, `shell`, `cli`, `mesh`, `storage`, `math.{frameworks, foundations}`, `cache.adapters`, `redis`, `protobuf`, `search`, `compress`, `money`, `architecture`, `theory_interop` |
| **5.5** | `integration-client` | `security.spiffe.workload_api`, `security.x509.{crl_client, ocsp_client, verifier}`, `security.{sigstore, tuf, oidc, transparency_log, secrets}`, `mesh.xds.client`, `mesh.k8s` |

**Quy luật vòng:** một mô-đun ở vòng *N* chỉ có thể phụ thuộc vào các vòng nhỏ hơn hẳn *N*. Hai vòng được đánh dấu *gắn kết nội tại* (*cohesive*) vì các phụ thuộc qua lại bên trong chúng là bản chất chứ không phải ngẫu nhiên: ở Vòng 0, `Maybe` ↔ `Result` và `base` ↔ `intrinsics` / `collections.list` tạo thành một từ vựng ngôn ngữ không thể tách rời; ở Vòng 1, `sync.atomic` được hậu thuẫn bởi futex gọi `sys` trong khi quá trình khởi tạo `sys` sử dụng các phép toán nguyên tử, và `intrinsics.lowlevel` đọc bảng tính năng CPU của `sys` trong khi `sys` được xây dựng trên các nội hàm.

**Vị trí đặt tuân theo các cạnh phụ thuộc thực tế, không theo chủ đề:**

- **Từ vựng ngôn ngữ ở Vòng 0:** `collections.{list, map, set, slice}` và `text.{text, char, binary64}` nằm ở Vòng 0 vì `base` và prelude phụ thuộc trực tiếp vào chúng, trong khi phần còn lại của `collections` (cây B, hàng đợi hai đầu, bộ nhớ đệm LRU, bộ lọc Bloom) và `text` (regex, bộ định dạng) nằm ở Vòng 2.
- **Các hợp đồng không phụ thuộc ở Vòng 0.5:** `context.random` và `base.serde` chỉ khai báo các giao thức và chữ ký `context` trên các kiểu Vòng 0, cho phép các mô-đun toán học và mã hóa ở Vòng 2 tham chiếu chúng mà không phụ thuộc ngược lên các dịch vụ ở Vòng 3.
- **Ranh giới nền tảng ở Vòng 1:** `sys`, `mem`, `target`, `sync.atomic`, `intrinsics.lowlevel`, `simd` khả chuyển, `net.addr` ở mức giá trị và `base.env` tạo thành ranh giới hệ điều hành và phần cứng; `simd.bytes` quét byte ở tầng cao hơn, `net.url` và `sys.interrupt` nằm ở Vòng 2, còn `sys.signal` nằm ở Vòng 3.
- **Nguyên thủy byte ở Vòng 1.5:** hàm băm, MAC, entropy, phép toán hằng thời gian, đường cong, KDF (`hkdf`, `pbkdf2`), mật mã và AEAD nằm dưới Vòng 2 và Vòng 5 để `collections`, `encoding`, `cog` và TLS/QUIC không bao giờ phụ thuộc ngược lên toàn bộ ngăn xếp `security`.
- **Dịch vụ thời gian chạy ở Vòng 3:** `runtime.thread`, `runtime.pool`, `signal` và `sys.signal` nằm ở Vòng 3 cùng với `async` và `runtime`, trong khi các nửa máy khách nối mạng (`sigstore`, `tuf`, `oidc`, `secrets`, máy khách thu hồi `x509`, `spiffe.workload_api`, `mesh.xds.client`, `mesh.k8s`) nằm ở Vòng 5.5 phía trên `net`.

Để biết quy luật vòng đầy đủ, các ngoại lệ đã khai báo và các quy tắc cưỡng chế CI, xem [kiến trúc vòng thư viện chuẩn](/vi/docs/architecture/stdlib-ring-architecture).

## Các kiểu trung thực ngữ nghĩa — bảng tra cứu nhanh {#semantic-honest-types-the-cheat-sheet}

| Hãy dùng kiểu này | Không dùng kiểu này (ở ngôn ngữ khác) |
| --- | --- |
| `List<T>` | `Vec<T>`, `vector<T>`, `ArrayList<T>` |
| `Text` | `String`, `str` |
| `Map<K, V>` | `HashMap<K, V>`, `dict`, `std::map` |
| `Set<T>` | `HashSet<T>`, `set<T>` |
| `BTreeMap<K, V>` | `TreeMap<K, V>`, `std::map` |
| `Heap<T>` | `Box<T>`, `unique_ptr<T>` |
| `Shared<T>` | `Arc<T>`, `Rc<T>`, `shared_ptr<T>` (đếm tham chiếu nguyên tử; được theo dõi bởi CBGR) |
| `Cow<T>` | `Cow<T>` (mượn sao-chép-khi-ghi, sở hữu-khi-biến-đổi) |
| `Maybe<T>` | `Option<T>` |
| `Result<T, E>` | `Result<T, E>`, `expected<T, E>` |
| `Deque<T>` | `VecDeque<T>`, `deque<T>` |
| `BinaryHeap<T>` | `BinaryHeap<T>`, `priority_queue<T>` |

## Quy ước đặt tên {#naming-conventions}

- **Kiểu:** `UpperCamelCase` (`List`, `MutexGuard`, `PanicReport`).
- **Giao thức:** `UpperCamelCase`, dạng động từ hoặc năng lực (`Clone`, `Display`, `Iterator`, `Read`).
- **Hàm & phương thức:** `snake_case`.
- **Hằng số:** `UPPER_SNAKE_CASE`.
- **Mô-đun:** `lower_snake_case`.

## Thời gian chạy và phụ thuộc ngoại lai {#zero-ffi}

Thư viện chuẩn được viết bằng Verum, và các nội hàm VBC của nó hạ tầng xuống trình xử lý của trình thông dịch (Tầng 0) hoặc mã đích gốc (Tầng 1). Các chương trình AOT được sinh ra nhắm tới giao diện hệ điều hành trực tiếp mà không phụ thuộc libc ngoài ABI `libSystem` đã được tài liệu hóa của macOS: lời gọi hệ thống trực tiếp trên Linux và FreeBSD, `libSystem.B.dylib` trên macOS, và `kernel32.dll` + `ntdll.dll` trên Windows. Một số đường dẫn thời gian chạy được phát sinh vẫn còn ghi nhận các vi phạm đối với ranh giới đó. CLI máy chủ và trình thông dịch có thể liên kết các thư viện nền tảng của hệ điều hành trong khi vẫn tự chứa trên một hệ điều hành được hỗ trợ sạch mà không cần cài đặt thêm phần mềm bên thứ ba.

Xem [kiến trúc AOT không phụ thuộc libc](/vi/docs/architecture/no-libc-architecture) và [yêu cầu biên dịch chéo](/vi/docs/tooling/build-system#cross-compilation) để biết đầy đủ hợp đồng ranh giới.

## Mức độ sẵn sàng thời gian chạy và lưu ý nền tảng {#tier-specific-availability}

Tất cả **53 mô-đun cấp cao nhất** đều biên dịch sạch vào kho lưu trữ `runtime.vbca` nhúng. Mức độ sẵn sàng của từng mô-đun con tại thời gian chạy phụ thuộc vào cổng hệ điều hành/kiến trúc đích, cấu hình thời gian chạy và phạm vi liên kết thời gian chạy hiện tại.

### Cấu hình thời gian chạy (`@cfg(runtime = "...")`) {#runtime-profiles-cfg-runtime}

Thư viện chuẩn được tổ chức xoay quanh sáu cấu hình thời gian chạy:

| Cấu hình | Bộ thực thi bất đồng bộ | Heap | Luồng | Đích điển hình |
| --- | --- | --- | --- | --- |
| `full` | Đánh cắp công việc | Bộ cấp phát hệ thống | Luồng HĐH | Máy chủ, CLI, ứng dụng máy tính để bàn |
| `single_thread` | Hợp tác | Bộ cấp phát hệ thống | Đơn luồng | WASM, máy chủ đơn nhân |
| `no_async` | Không có (I/O chặn) | Bộ cấp phát hệ thống | Luồng HĐH | Công cụ xử lý theo lô đồng bộ |
| `no_heap` | Hợp tác | Ngăn xếp / arena cố định | Đơn luồng | Thời gian thực, an toàn tối quan trọng |
| `embedded` | Không có | Ngăn xếp / arena cố định | Đơn luồng | Vi điều khiển, kim loại trần |
| `no_runtime` (`"none"`) | Giả lập (Stubs) | Không có | Đơn luồng | Độc lập / không có thời gian chạy HĐH |

:::note{title="Hành vi chọn cấu hình hiện tại"}
Quá trình đóng gói kho lưu trữ `runtime.vbca` mặc định loại trừ các mô-đun `embedded` và `none` (`no_runtime`) (`core/sys/embedded.vr` và `core/sys/no_runtime.vr`) trong khi biên dịch các cấu hình còn lại cùng nhau. Việc chọn các cấu hình `@cfg(runtime = "...")` tùy chỉnh từ `verum.toml` hoặc cờ CLI hiện chưa được nối vào `verum build`; xem [các cấu hình thời gian chạy](/vi/docs/architecture/runtime-tiers#axis-3-runtime-profiles) để biết chi tiết.
:::

### Các cây con có cổng nền tảng (`@cfg`) {#platform-gated-cfg-subtrees}

| Cây con | Cổng | Ghi chú |
| --- | --- | --- |
| `core.signal` | `@cfg(any(target_os = "linux", target_os = "macos"))` | Chỉ hỗ trợ luồng tín hiệu Unix. |
| `core.sys.{linux, darwin, windows}` | `@cfg(target_os = "...")` | Liên kết lời gọi hệ thống / ABI đặc thù HĐH. |
| `core.sys.{embedded, no_runtime}` | `@cfg(runtime = "embedded")` / `@cfg(runtime = "none")` | Bộ cấp phát ngăn xếp độc lập và các stub không thời gian chạy. |
| `core.intrinsics.lowlevel.{x86_64, aarch64}` | `@cfg(target_arch = "...")` | Các nội hàm đặc thù kiến trúc; các mục `@llvm_only` yêu cầu AOT Tầng 1. |
| `core.term.raw.{termios, wincon}` | `@cfg(any(target_os = "linux", target_os = "macos"))` / `@cfg(target_os = "windows")` | Các hậu phương thiết bị đầu cuối thô theo nền tảng. |

### Triển khai lĩnh vực thuần Verum và các hạ tầng một phần còn lại {#pure-verum-domain-implementations-and-remaining-partial-lowerings}

Các triển khai lĩnh vực thuần Verum được biên dịch trực tiếp vào `runtime.vbca` bao gồm:

- **`core.security`**: Phép ghép cặp BLS12-381 & chữ ký ngưỡng thuần Verum, ML-KEM (FIPS 203), ML-DSA (FIPS 204), SLH-DSA / SPHINCS+ (FIPS 205), Halo2 + KZG10, STARK + FRI, SPIFFE Workload API (gRPC/HTTP/2 qua Unix domain socket) và các máy khách bí mật.
- **`core.net`**: Các ngăn xếp truyền tải QUIC (`core.net.quic`) và HTTP/3 (`core.net.h3`, `core.net.http3`) thuần Verum, đóng khung, QPACK và các lớp bản ghi/bắt tay TLS 1.3.
- **`core.mesh`**: Máy khách Envoy xDS v3 ADS thuần Verum (`core.mesh.xds.client` qua `core.net.http2` + `core.protobuf.wire`) và máy khách Kubernetes REST / Gateway API v1 (`core.mesh.k8s` qua `core.net.http1_client` + `core.net.tls` + `core.encoding.json`).

Các phần hạ tầng thời gian chạy một phần còn lại:

| Mô-đun | Cây con một phần | Trạng thái hiện tại |
| --- | --- | --- |
| [`core.math`](/vi/docs/stdlib/math) | [`core.math.cubical`](/vi/docs/reference/meta-functions#empty-face-glue) | Trên mặt rỗng, `@builtin_glue_empty` lưu trữ cơ sở toàn cục và `@builtin_unglue` trả về nó. Việc xây dựng trên một mặt khác rỗng hiện không được hỗ trợ. |
| [`core.net`](/vi/docs/stdlib/net) | `core.net.quic.transport.batch_io` | Các nội hàm đường dẫn nhanh UDP theo lô tùy chọn của HĐH (`sendmmsg`/`recvmmsg`) vẫn chỉ ở mức một phần; I/O QUIC đơn gói tin tiêu chuẩn chạy bằng thuần Verum. |

Hãy tham khảo [quy ước trạng thái](/vi/docs/stdlib/status-convention) và bảng trạng thái của từng mô-đun trước khi phụ thuộc vào một đường dẫn hậu phương cụ thể.

## Duyệt thư viện chuẩn {#browsing-the-stdlib}

```bash
verum doc --open                   # sinh và mở tài liệu HTML cho dự án hiện tại
verum doc --format json            # đầu ra máy có thể đọc được
```

:::warning{title="Các cờ verum doc được hỗ trợ"}
`verum doc` tạo tài liệu cho dự án hiện tại (`verum.toml` + `src/`) từ các chú thích tài liệu, không nhận đối số vị trí là mô-đun, và hỗ trợ `--open`, `--format`, `--no-deps`, và `--document-private-items`. Không có lệnh con `verum api` và không có cờ `--search` trên `verum doc`. Mã nguồn thư viện chuẩn nằm trong `core/`.
:::

## Hệ thống huy hiệu trạng thái thư viện chuẩn {#stdlib-status-badge-system}

Bảng trạng thái của một mô-đun tóm tắt mức độ bao phủ tuân thủ của mô-đun đó. Hãy đọc trạng thái cùng với chi tiết API, hậu phương và các giới hạn đã biết. Kết quả trên trình thông dịch không chứng minh tính tương đương ở mã gốc, và một hàm tạo thành công không chứng minh tính đúng đắn của việc dọn dẹp hay vòng đời.

### Từ khóa trạng thái {#status-keywords}

[Quy ước trạng thái](/vi/docs/stdlib/status-convention#status-keywords) định nghĩa từng nhãn. `unaudited` có nghĩa là chưa có đánh giá tuân thủ nào được công bố cho bề mặt này; bản kiểm kê tuân thủ gọi trạng thái này là `undocumented`. `unverified` có nghĩa là không có kết quả đạt hay trượt nào được khẳng định.

### Chi tiết độ bao phủ {#coverage-details}

Một bảng có thể mô tả các API được bao phủ và liệt kê các giới hạn cụ thể theo từng khu vực. Phần thân mô-đun và bản kiểm toán tuân thủ được liên kết cung cấp phạm vi tái lập và thực thi. Các bảng mô-đun phân biệt giữa khai báo vòng đời, mức độ bao phủ hậu phương và sự hiện diện của bộ kiểm thử; đó là những sự kiện tách biệt.

### Cập nhật trạng thái {#updating-status}

Mọi thay đổi về độ bao phủ đều cần bằng chứng trong bản kiểm toán tuân thủ của mô-đun, sau đó là bản kiểm kê và tài liệu tham chiếu này. Chỉ riêng một nhãn không thiết lập hành vi mới. Xem [quy trình cập nhật](/vi/docs/stdlib/status-convention#update-procedure).
