---
sidebar_position: 10
title: "id — định danh duy nhất"
description: "Các trình sinh và trình phân tích định danh UUID (v4 và v7), ULID, NanoID và Snowflake 64-bit kèm hướng dẫn lựa chọn."
status: partial
status_detail: "Các bộ kiểm thử phân tích cú pháp, bố cục, triển khai giao thức (Eq/Ord/Clone/Display/Debug) và trình sinh UUID, ULID, NanoID và Snowflake có độ bao phủ trình thông dịch một phần trên core-tests/base/{uuid,ulid,nanoid,snowflake} và toàn bộ các bộ kiểm thử core-tests/id/{protocols,nanoid,snowflake,ulid,uuid}; tính tương đương AOT gốc vẫn đang được theo dõi."
locale: "vi"
canonicalId: "stdlib/id"
canonicalSha256: "318608bda4b7e641"
slug: "/vi/docs/stdlib/id"
---

# `core.id` — Định danh duy nhất {#core-id-unique-identifiers}

`core.id` cung cấp bốn trình sinh định danh ở **Vành 2 (`data`)**: UUID theo RFC 9562 (`uuid`), ULID Crockford Base32 (`ulid`), NanoID an toàn URL (`nanoid`) và Snowflake ID 64-bit (`snowflake`).

`core.id` **không có tái xuất ở gốc** — luôn `mount` từ mô-đun con cụ thể (`core.id.uuid`, `core.id.ulid`, `core.id.nanoid`, hoặc `core.id.snowflake`).

## Lựa chọn định dạng định danh {#choosing-an-identifier-format}

| Mô-đun | Kích thước | Văn bản chuẩn | Sắp xếp theo thời gian | Nguồn entropy | Điều phối | Phù hợp nhất cho |
| --- | --- | --- | --- | --- | --- | --- |
| `core.id.uuid` (v4) | 128 bit | 36 ký tự (`8-4-4-4-12` hex) | Không | CSPRNG của HĐH (122 bit) | Không | Tương tác liên hệ thống khi cần giữ kín thời điểm tạo. |
| `core.id.uuid` (v7) | 128 bit | 36 ký tự (`8-4-4-4-12` hex) | Có (ms + bộ đếm nguyên tử 12-bit) | CSPRNG của HĐH (62 bit) | Không | Khóa chính CSDL quan hệ (tính cục bộ B-tree) và tương thích RFC 9562. |
| `core.id.ulid` | 128 bit | 26 ký tự (Crockford Base32) | Có (48-bit ms) | CSPRNG của HĐH (80 bit) | Không | Khóa sắp xếp theo thời gian gọn nhẹ, an toàn URL, dễ sao chép/dán. |
| `core.id.nanoid` | Cấu hình được (~126 bit mặc định) | 21 ký tự (`A-Za-z0-9_-` mặc định) | Không | CSPRNG của HĐH (lấy mẫu loại bỏ) | Không | Slug URL ngắn, token tài nguyên công khai, bảng chữ cái tùy chỉnh. |
| `core.id.snowflake` | 64 bit | Số nguyên không dấu 64-bit | Có (41-bit ms + 12-bit sequence) | **Không có** (đồng hồ + worker + sequence) | `worker_id` duy nhất (`0..=1023`) trên mỗi nút | Khóa chính số nguyên 8-byte gọn nhẹ và khóa phân vùng trong cụm phân mảnh. |

## Bắt đầu nhanh {#quick-start}

Sinh các định danh RFC 9562 UUIDv7 đơn điệu và chuyển đổi khứ hồi các biểu diễn văn bản chuẩn cùng với các ULID Crockford Base32 tất định:

```verum
mount core.id.uuid.{v7, parse};
mount core.id.ulid.{Ulid, from_parts};

fn main() {
    // Time-ordered, intra-millisecond monotonic RFC 9562 UUIDv7
    let a = v7();
    let b = v7();
    assert_eq(a.version(), 7);
    assert(a < b);

    let wire = a.to_text();
    assert_eq(parse(&wire).unwrap(), a);

    // Deterministic 26-char Crockford Base32 ULID fixture & parse round-trip
    let u = from_parts(1_700_000_000_000, 42);
    let decoded = Ulid.parse(&u.to_text()).unwrap();
    assert_eq(decoded.timestamp_ms(), 1_700_000_000_000_u64);
    assert_eq(decoded, u);
}
```

## `core.id.uuid` — UUID theo RFC 9562 {#core-id-uuid-rfc-9562-uuids}

`core.id.uuid` sinh, định dạng, phân tích cú pháp và sắp xếp thứ tự các UUID 128-bit. `Uuid` lưu trữ hai nửa 64-bit ở phạm vi riêng tư và triển khai `Clone`, `PartialEq`, `Eq`, `Ord` (thứ tự từ điển trên 16 byte theo thứ tự mạng big-endian), `Display` (chuỗi hex chữ thường chuẩn `8-4-4-4-12`) và `Debug`.

- **Phiên bản 4 (`Uuid.new_v4` / `v4`):** 122 bit entropy từ CSPRNG của HĐH cộng với các bit phiên bản (`0b0100`) và biến thể (`0b10`) theo RFC 9562.
- **Phiên bản 7 (`Uuid.new_v7` / `v7`):** dấu thời gian mili-giây Unix 48-bit (từ `SystemTime.now()`), phiên bản 4-bit (`0b0111`), một **bộ đếm đơn điệu nguyên tử 12-bit toàn tiến trình** (`rand_a`, theo RFC 9562 §6.2 Phương pháp 1), biến thể 2-bit (`0b10`) và 62 bit ngẫu nhiên CSPRNG (`rand_b`). Các ID được đúc trong cùng một mili-giây bảo toàn thứ tự đúc; nếu đồng hồ thực chạy lùi, giá trị mili-giây đã lưu được giữ nguyên và bộ đếm tăng lên cho đến khi đồng hồ bắt kịp. Khi vượt quá 4.096 ID v7 trong một mili-giây, trình sinh đọc lại đồng hồ và chờ sang mili-giây kế tiếp thay vì tiêu thụ các bit `rand_b`.

### Tham chiếu API UUID {#uuid-api-reference}

| Mục | Chữ ký | Mô tả |
| --- | --- | --- |
| `Uuid.new_v4` / `v4` | `fn new_v4() -> Uuid` | Sinh UUID v4 ngẫu nhiên bằng `core.sys.common.random_bytes`. |
| `Uuid.new_v7` / `v7` | `fn new_v7() -> Uuid` | Sinh UUID v7 sắp xếp theo thời gian, đơn điệu trong từng mili-giây. |
| `Uuid.nil` / `nil` | `fn nil() -> Uuid` | Trả về UUID rỗng toàn số không (`00000000-0000-0000-0000-000000000000`, RFC 9562 §5.9). |
| `Uuid.max` / `max` | `fn max() -> Uuid` | Trả về UUID tối đa toàn số một (`ffffffff-ffff-ffff-ffff-ffffffffffff`, RFC 9562 §5.10). |
| `Uuid.is_nil` / `Uuid.is_max` | `fn ...(&self) -> Bool` | Kiểm tra xem tất cả 128 bit có bằng không (`nil`) hay bằng một (`max`) hay không. |
| `Uuid.from_bytes` | `fn from_bytes(buf: &[Byte; 16]) -> Uuid` | Khởi tạo từ 16 byte big-endian. |
| `Uuid.parse` / `parse` | `fn parse(s: &Text) -> Result<Uuid, UuidError>` | Phân tích chuỗi hex chuẩn 36 ký tự có gạch nối (chữ hoa hoặc thường). Yêu cầu dấu `-` tại các vị trí byte 8, 13, 18 và 23. |
| `Uuid.version` | `fn version(&self) -> Int` | Trích xuất nibble phiên bản 4-bit (`0..=15`; `4` cho v4, `7` cho v7). |
| `Uuid.to_bytes` | `fn to_bytes(&self) -> [Byte; 16]` | Tuần tự hóa thành 16 byte big-endian. |
| `Uuid.to_text` | `fn to_text(&self) -> Text` | Định dạng thành chuỗi hex chữ thường chuẩn `8-4-4-4-12` có gạch nối. |
| `UuidError` | `{ position: Int, message: Text }` (trường riêng tư) | Lỗi phân tích cú pháp triển khai `Display`, `Debug`, `PartialEq` và `Eq`. |

### Ví dụ UUID {#uuid-example}

```verum
mount core.id.uuid.{Uuid, v4, v7, parse};

fn main() {
    let a = v7();
    let b = v7();
    assert_eq(a.version(), 7);
    assert(a < b);

    let token = v4();
    let wire = token.to_text();
    let decoded = parse(&wire).unwrap();
    assert_eq(token, decoded);

    // Thứ tự byte từ điển: 0x7f... đứng trước 0x80...
    let lo = Uuid.parse(&"7fffffff-ffff-ffff-ffff-ffffffffffff").unwrap();
    let hi = Uuid.parse(&"80000000-0000-0000-0000-000000000000").unwrap();
    assert(lo < hi);
}
```

## `core.id.ulid` — ULID Crockford Base32 {#core-id-ulid-crockford-base32-ulids}

Một ULID đóng gói dấu thời gian mili-giây Unix 48-bit theo sau bởi 80 bit ngẫu nhiên CSPRNG của HĐH vào 128 bit, được kết xuất thành 26 ký tự Crockford Base32 viết hoa (`0-9`, `A-Z` ngoại trừ `I`, `L`, `O`, `U`).

`Ulid.parse` và `parse` chấp nhận đầu vào Crockford Base32 không phân biệt hoa thường và ánh xạ bí danh `I`/`L` thành `1` và `O` thành `0`. Chữ số đầu tiên phải giải mã thành `0..=7`; các giá trị `8..=31` vượt quá 128 bit và trả về `UlidError.Overflow` theo [đặc tả ULID](https://github.com/ulid/spec#overflow-errors-when-parsing-base32-strings).

### Tham chiếu API ULID {#ulid-api-reference}

| Mục | Chữ ký | Mô tả |
| --- | --- | --- |
| `ULID_ALPHABET` | `const ULID_ALPHABET: [Byte; 32]` | Bảng chữ cái Crockford Base32 chuẩn 32 byte. |
| `Ulid.new` / `Ulid.now` / `generate` | `fn new() -> Ulid` | Sinh một ULID mới từ `SystemTime.now()` và 10 byte CSPRNG của HĐH. |
| `Ulid.parse` / `parse` | `fn parse(s: &Text) -> Result<Ulid, UlidError>` | Giải mã chuỗi Crockford Base32 26 ký tự. |
| `Ulid.from_parts` | `fn from_parts(timestamp_ms: UInt64, rand: &[Byte; 10]) -> Ulid` | Khởi tạo từ dấu thời gian 48-bit tường minh và phần tải ngẫu nhiên 10 byte. Panic nếu `timestamp_ms > 0xFFFFFFFFFFFF_u64`. |
| `Ulid.from_parts_seeded` | `fn from_parts_seeded(timestamp_ms: UInt64, rand_seed: UInt64) -> Ulid` | Hàm tạo kiểm thử tất định đặt 8 byte little-endian của `rand_seed` vào 8 byte ngẫu nhiên đầu tiên (2 byte cuối bằng không). |
| `from_parts` *(hàm tự do)* | `fn from_parts(timestamp_ms: Int, rand_seed: Int) -> Ulid` | Bí danh hàm tự do cho `Ulid.from_parts_seeded` (kẹp đầu vào âm về `0_u64`). |
| `Ulid.nil` | `fn nil() -> Ulid` | Trả về ULID rỗng toàn số không (`00000000000000000000000000`). |
| `Ulid.is_nil` | `fn is_nil(&self) -> Bool` | Trả về `true` khi và chỉ khi tất cả 128 bit đều bằng không. |
| `Ulid.from_bytes` | `fn from_bytes(buf: &[Byte; 16]) -> Ulid` | Khởi tạo từ 16 byte big-endian (dấu thời gian 6 byte + phần ngẫu nhiên 10 byte). |
| `Ulid.to_bytes` | `fn to_bytes(&self) -> [Byte; 16]` | Tuần tự hóa thành 16 byte big-endian. |
| `Ulid.timestamp_ms` | `fn timestamp_ms(&self) -> UInt64` | Trích xuất dấu thời gian mili-giây Unix 48-bit. |
| `Ulid.to_text` | `fn to_text(&self) -> Text` | Định dạng thành 26 ký tự Crockford Base32 viết hoa (cũng được dùng bởi `Display`). |
| `UlidError` | `InvalidLength(Int)` hoặc `InvalidCharacter(Byte)` hoặc `Overflow` | Lỗi phân tích cú pháp triển khai `Display`, `Debug`, `PartialEq` và `Eq`. |

`Ulid` triển khai `Clone`, `PartialEq`, `Eq`, `Ord` (thứ tự từ điển big-endian 128-bit khớp với Crockford Base32), `Display` và `Debug`.

:::caution{title="Ulid.from_parts so với hàm tự do from_parts"}
Phương thức tĩnh `Ulid.from_parts(timestamp_ms: UInt64, rand: &[Byte; 10])` nhận một mảng ngẫu nhiên 10 byte tường minh, trong khi hàm tự do `core.id.ulid.from_parts(timestamp_ms: Int, rand_seed: Int)` chuyển tiếp tới `Ulid.from_parts_seeded`.
:::

### Ví dụ ULID {#ulid-example}

```verum
mount core.id.ulid.{Ulid, UlidError, from_parts};

fn main() {
    let parsed = Ulid.parse(&"014d2pf2db20s58xmrqbefw492").unwrap();
    assert_eq(parsed.timestamp_ms(), 0x0123456789ab_u64);
    assert_eq(parsed.to_text(), "014D2PF2DB20S58XMRQBEFW492");
    assert(Ulid.parse(&"80000000000000000000000000") is Result.Err(UlidError.Overflow));

    // Mẫu kiểm thử tất định qua hàm tự do có hạt giống:
    let zero = from_parts(0, 0);
    assert_eq(zero.to_text(), "00000000000000000000000000");
}
```

## `core.id.nanoid` — ID ngắn gọn an toàn URL {#core-id-nanoid-compact-url-safe-ids}

`core.id.nanoid` sinh các chuỗi ngẫu nhiên ngắn sử dụng phép lấy mẫu loại bỏ theo mặt nạ bit lũy thừa của hai không thiên lệch trên các byte CSPRNG của HĐH (`core.sys.common.random_bytes`). Bảng chữ cái an toàn URL mặc định 21 ký tự (`A-Z`, `a-z`, `0-9`, `_`, `-`) cung cấp 126 bit entropy.

### Tham chiếu API NanoID {#nanoid-api-reference}

| Mục | Chữ ký | Mô tả |
| --- | --- | --- |
| `NANOID_DEFAULT_LENGTH` / `DEFAULT_LEN` | `const ...: Int = 21` | Độ dài mặc định (21 ký tự = 126 bit trên 64 ký hiệu). |
| `NANOID_ALPHABET` | `const NANOID_ALPHABET: [Byte; 64]` | Bảng chữ cái an toàn URL mặc định (`A-Za-z0-9_-`). |
| `NANOID_DEFAULT_ALPHABET` | `const NANOID_DEFAULT_ALPHABET: &[Byte; 64]` | Bí danh tham chiếu tới `NANOID_ALPHABET`. |
| `generate` | `fn generate() -> Text` | Sinh một ID an toàn URL dài 21 ký tự. |
| `generate_len` / `generate_with_length` | `fn generate_len(n: Int) -> Text` | Sinh một ID an toàn URL dài `n` ký tự. |
| `generate_with_alphabet` | `fn generate_with_alphabet(alphabet: &[Byte], n: Int) -> Text` | Lấy mẫu đều `n` giá trị vô hướng Unicode từ một `alphabet` UTF-8 có tối đa 256 giá trị vô hướng (tối đa 1024 byte thô). |

**Quy tắc thẩm định bảng chữ cái:**

- `alphabet` rỗng hoặc `n <= 0` trả về `Text` rỗng mà không yêu cầu entropy.
- UTF-8 không hợp lệ, độ dài byte thô vượt quá `1024`, hoặc nhiều hơn `256` giá trị vô hướng Unicode sẽ gây panic trước khi yêu cầu entropy.
- Mỗi vị trí được lấy mẫu xuất ra một giá trị vô hướng Unicode trọn vẹn; ví dụ `generate_with_alphabet("é".as_bytes(), 4)` trả về `"éééé"`.

### Ví dụ NanoID {#nanoid-example}

```verum
mount core.id.nanoid.{generate, generate_len, generate_with_alphabet};

fn main() {
    let slug = generate();
    assert_eq(slug.len(), 21);

    let short = generate_len(10);
    assert_eq(short.len(), 10);

    let hex_id = generate_with_alphabet(b"0123456789abcdef", 16);
    assert_eq(hex_id.len(), 16);
}
```

## `core.id.snowflake` — ID 64-bit sắp xếp theo thời gian {#core-id-snowflake-64-bit-time-ordered-ids}

Một Snowflake ID đóng gói ba trường không dấu vào một số nguyên 64-bit dương mà **không dùng entropy ngẫu nhiên**:

```text
bit 63      : 0 (luôn không âm khi đọc dưới dạng Int64 có dấu)
bits 62..22 : độ lệch mili-giây 41-bit kể từ epoch_ms đã cấu hình (~69,7 năm)
bits 21..12 : worker_id 10-bit (0..=1023)
bits 11..0  : chuỗi thứ tự 12-bit trong mỗi mili-giây (0..=4095)
```

Nếu đồng hồ hệ thống chạy lùi (`now_ms < last_ts_ms`), `next_id` trả về `SnowflakeError.ClockRegressed(delta_ms)` thay vì phát ra một ID không đơn điệu. Nếu đồng hồ hệ thống sớm hơn kỷ nguyên đã cấu hình (`now_ms < epoch_ms`), `next_id` trả về `SnowflakeError.ClockBeforeEpoch(delta_ms)`. Khi toàn bộ 4.096 khe tuần tự trong một mili-giây đã được tiêu thụ hết, `next_id` tự quay chờ (busy-spin) cho tới nhịp mili-giây tiếp theo.

### Tham chiếu API Snowflake {#snowflake-api-reference}

| Mục | Chữ ký / Giá trị | Mô tả |
| --- | --- | --- |
| `WORKER_BITS` / `SEQUENCE_BITS` | `10` / `12` (`Int`) | Độ rộng bit cho trường worker ID và chuỗi thứ tự. |
| `MAX_WORKER` / `MAX_SEQUENCE` | `1023_u64` / `4095_u64` (`UInt64`) | Cận trên bao gồm cả đầu mút cho worker ID và chuỗi mỗi ms. |
| `WORKER_SHIFT` / `TIMESTAMP_SHIFT` | `12_u64` / `22_u64` (`UInt64`) | Độ dịch bit bên trong ID 64-bit. |
| `DEFAULT_EPOCH_MS` | `1_288_834_974_657_u64` | Kỷ nguyên Twitter mặc định (`2010-11-04T01:42:54.657Z`). |
| `Snowflake.new` / `with_epoch` | `fn new(epoch_ms: UInt64, worker_id: UInt64) -> Result<Snowflake, SnowflakeError>` | Khởi tạo trình sinh với kỷ nguyên tùy chỉnh; từ chối `worker_id > 1023`. |
| `Snowflake.using_default_epoch` / `using_default_epoch` | `fn using_default_epoch(worker_id: UInt64) -> Result<Snowflake, SnowflakeError>` | Khởi tạo dùng `DEFAULT_EPOCH_MS`. |
| `Snowflake.next_id` | `fn next_id(&mut self) -> Result<UInt64, SnowflakeError>` | Phát ra ID 64-bit tăng nghiêm ngặt tiếp theo. |
| `Snowflake.worker_id` / `epoch_ms` | `fn ...(&self) -> UInt64` | Đọc worker ID hoặc kỷ nguyên gắn với trình sinh. |
| `parse` | `fn parse(id: UInt64, epoch_ms: UInt64) -> SnowflakeParts` | Phân tách một ID 64-bit thành dấu thời gian, worker ID và số thứ tự. |
| `SnowflakeParts` | `timestamp_ms()`, `worker_id()`, `sequence()` (`-> UInt64`) | Khung nhìn giải mã chỉ đọc (trường riêng tư; triển khai `PartialEq`, `Eq`, `Debug`). |
| `SnowflakeError` | `WorkerIdOutOfRange(UInt64)` hoặc `ClockRegressed(UInt64)` hoặc `ClockBeforeEpoch(UInt64)` | Kiểu lỗi triển khai `Display`, `Debug`, `PartialEq` và `Eq`. |

### Ví dụ Snowflake {#snowflake-example}

```verum
mount core.id.snowflake.{Snowflake, parse, DEFAULT_EPOCH_MS};

fn main() {
    let mut gen = Snowflake.using_default_epoch(7_u64).unwrap();
    let id = gen.next_id().unwrap();
    let parts = parse(id, DEFAULT_EPOCH_MS);

    assert(parts.timestamp_ms() >= DEFAULT_EPOCH_MS);
    assert_eq(parts.worker_id(), 7_u64);
    assert_eq(parts.sequence(), 0_u64);
}
```

## Ranh giới bảo mật: định danh không phải là bí mật {#security-boundary-an-identifier-is-not-a-secret}

:::warning{title="Nguồn entropy và rò rỉ thông tin"}
- `uuid`, `ulid` và `nanoid` lấy trực tiếp các byte ngẫu nhiên từ CSPRNG của HĐH qua `core.sys.common.random_bytes` và **panic** nếu entropy từ nhân không khả dụng thay vì phát ra định danh không có entropy.
- `snowflake` dùng **không bit entropy ngẫu nhiên** — đầu ra của nó được xác định hoàn toàn bởi thời gian đồng hồ thực, worker ID và số thứ tự.
- `uuid` v7, `ulid` và `snowflake` nhúng dấu thời gian tạo theo thiết kế; bất kỳ ai nắm giữ định danh đều có thể đọc được thời điểm cấp phát (và với `snowflake`, suy luận được cấu trúc liên kết worker và tốc độ cấp phát).
- Không sử dụng bất kỳ định dạng `core.id` nào làm khóa mật mã, MAC hoặc bí mật đặt lại mật khẩu. Hãy dùng [`core.random.secure`](/vi/docs/stdlib/random) cho vật liệu bí mật, [`core.hash`](/vi/docs/stdlib/hash) cho định địa chỉ theo nội dung và [`core.mac`](/vi/docs/stdlib/mac) cho thẻ có xác thực.
:::

## Trạng thái từng mô-đun {#per-module-status}

| Tệp | Trạng thái | Ghi chú |
| --- | --- | --- |
| `uuid.vr` | **partial** | [core-tests/base/uuid](https://github.com/verum-lang/verum/tree/main/core-tests/base/uuid) và [core-tests/id/protocols](https://github.com/verum-lang/verum/tree/main/core-tests/id/protocols) — `Uuid.parse`, `from_bytes`/`to_bytes`, `nil`/`max`, `Display`/`Debug`, phép sắp xếp và sinh v4/v7 được bao phủ dưới trình thông dịch. |
| `ulid.vr` | **partial** | [core-tests/base/ulid](https://github.com/verum-lang/verum/tree/main/core-tests/base/ulid) và [core-tests/id/protocols](https://github.com/verum-lang/verum/tree/main/core-tests/id/protocols) — trình thông dịch bao phủ sinh, định dạng, phân tích cú pháp, `nil`/`from_bytes`/`to_bytes`, cùng `Clone`/`Eq`/`Ord`/`Display`/`Debug`; tính tương đương AOT gốc cho tham số mảng cố định vẫn đang được theo dõi. |
| `nanoid.vr` | **partial** | [core-tests/base/nanoid](https://github.com/verum-lang/verum/tree/main/core-tests/base/nanoid) — bao phủ bảng chữ cái an toàn URL mặc định, độ dài tùy chỉnh và thẩm định bảng chữ cái UTF-8. |
| `snowflake.vr` | **partial** | [core-tests/base/snowflake](https://github.com/verum-lang/verum/tree/main/core-tests/base/snowflake) — các bộ kiểm thử đơn vị, thuộc tính, tích hợp và hồi quy bao phủ thẩm định `Snowflake.new`, hằng số bố cục, `SnowflakeError`, đồng nhất thức phân tích/khởi tạo và các hàm truy cập `SnowflakeParts`. |

## Xem thêm {#see-also}

- [`core.random`](/vi/docs/stdlib/random) — byte CSPRNG của HĐH (`secure`) so với PRNG tái lập được (`deterministic`).
- [`core.hash`](/vi/docs/stdlib/hash) — băm mật mã và băm nhanh để định địa chỉ theo nội dung.
- [`core.mac`](/vi/docs/stdlib/mac) — mã xác thực thông điệp có khóa.
- [`core.time`](/vi/docs/stdlib/time) — thời gian đồng hồ thực `SystemTime` và đơn điệu `Instant`.
