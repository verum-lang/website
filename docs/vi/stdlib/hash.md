---
sidebar_position: 6
title: "hash — giá trị băm, phân nhóm theo bảo đảm"
description: "checksum / fast / crypto / legacy. Bốn nhóm này không thể thay thế cho nhau, và dòng mount cho biết bạn đang dựa vào bảo đảm nào."
status: partial
status_detail: "Các triển khai thuần Verum trên các mô-đun con checksum, fast, crypto và legacy được bao phủ dưới trình thông dịch trong core-tests/hash/{checksum,fast,legacy,crypto} với các vector đáp án đã biết cho IEEE CRC-32, RFC 3720 CRC-32C, FNV, MurmurHash3, XXH64, FIPS 180-4 SHA-1/SHA-2, FIPS 202 SHA-3/SHAKE và BLAKE3; tính tương đương AOT gốc trên các bên tiêu thụ mảng cố định vẫn đang được theo dõi."
locale: "vi"
canonicalId: "stdlib/hash"
canonicalSha256: "82a226db0549d769"
slug: "/vi/docs/stdlib/hash"
---

# `core.hash` — các hàm băm, phân nhóm theo bảo đảm chúng mang lại {#core-hash-hash-functions-grouped-by-the-guarantee-they-give}

**Vòng 1.5 (`byte-primitive`) — Giá trị băm byte thuần Verum không phụ thuộc nền tảng hay lời gọi hệ thống**

Một hàm băm được chọn dựa trên tính chất bạn cần, và bốn tính chất dưới
đây **không** thể thay thế cho nhau. `core.hash` được chia theo bảo đảm
— không theo họ thuật toán hay thời đại — để dòng `mount` tại điểm gọi
tự nói lên bên gọi đang dựa vào điều gì, và một sự thay thế không an toàn
có thể nhìn thấy ngay khi duyệt mã mà không cần mở phần cài đặt.

## Chọn họ hàm băm {#choosing-a-hash-family}

| Mô-đun con | Bảo đảm | Dùng cho | Không bao giờ dùng cho |
|---|---|---|---|
| `core.hash.checksum` | Phát hiện hỏng hóc ngẫu nhiên | Tính toàn vẹn trên dây truyền và lưu trữ trước nhiễu | Bất cứ thứ gì kẻ tấn công có thể chạm tới |
| `core.hash.fast` | Nhanh, phân bố đều, phi mật mã | Bảng băm, phác thảo (sketches), phân mảnh (sharding), khóa bộ đệm | Định địa chỉ theo nội dung, khử trùng lặp, chữ ký |
| `core.hash.crypto` | Kháng va chạm và kháng tiền ảnh | Cam kết, chữ ký, lịch trình khóa, định địa chỉ theo nội dung | — |
| `core.hash.legacy` | Thiết kế mật mã, nhưng đã bị phá vỡ trên thực tế | Chỉ ở nơi giao thức dây truyền bắt buộc chính xác giá trị băm đó | Bất kỳ tính chất bảo mật nào |
| [`core.mac`](/vi/docs/stdlib/mac) | Xác thực thông điệp có khóa | Xác minh tính xác thực và toàn vẹn bằng khóa bí mật (HMAC, Poly1305, SipHash) | Định địa chỉ theo nội dung không khóa hoặc tổng kiểm |

## Khởi động nhanh {#quick-start}

```verum
mount core.hash.crypto.sha256.{Sha256};
mount core.hash.crypto.blake3.{blake3};
mount core.hash.checksum.crc32c.{crc32c};
mount core.hash.fast.xxhash.{xxh64};

fn main() {
    let payload: &[Byte] = b"verum-stdlib-hash";
    let sha_digest: [Byte; 32] = Sha256.digest(payload);
    let b3_digest: [Byte; 32] = blake3(payload);
    let frame_crc: UInt32 = crc32c(payload);
    let shard_key: UInt64 = xxh64(payload, 0_u64);

    assert_eq(sha_digest.len(), 32);
    assert_eq(b3_digest.len(), 32);
    assert(frame_crc != 0_u32);
    assert(shard_key != 0_u64);
    print(f"crc32c={frame_crc}, xxh64={shard_key}\n");
}
```

## `core.hash.checksum` — `crc32`, `crc32c` {#core-hash-checksum-crc32-crc32c}

Tổng kiểm (checksum) phát hiện đảo bit, ghi bị cắt cụt và hỏng hóc phương tiện lưu trữ.
Chúng không mang lại tính chất bảo mật nào: tính một đầu vào thứ hai có cùng CRC
chỉ là đại số tuyến tính đơn giản. Chỉ sử dụng khi mô hình đe dọa là nhiễu ngẫu nhiên.

### `crc32` — IEEE 802.3 / RFC 1952 {#crc32-ieee-802-3-rfc-1952}

Đa thức phản chiếu chuẩn `0xEDB88320` (`POLY`) với tiền-XOR `0xFFFFFFFF`
và hậu-XOR `0xFFFFFFFF`, khớp với zlib, gzip và PNG.

```verum
mount core.hash.checksum.crc32.{Crc32, POLY, crc32, crc32_continue};

// Một lần (one-shot)
let digest: UInt32 = crc32(b"hello world");

// Dạng luồng với xem trước không phá hủy (peek) và tiếp tục
let mut h = Crc32.new();
h.update(b"hello ");
let partial: UInt32 = h.peek();
h.update(b"world");
let final_crc: UInt32 = h.finalize();

// Tiếp tục từ một giá trị băm đã hoàn tất trước đó
let continued: UInt32 = crc32_continue(partial, b"world");
assert_eq(continued, final_crc);
```

| Thành phần | Chữ ký | Ghi chú |
|---|---|---|
| `POLY` | `const UInt32 = 0xEDB88320` | Đa thức phản chiếu IEEE 802.3 |
| `Crc32.new` | `fn() -> Crc32` | Khởi tạo trạng thái tiền-XOR `0xFFFFFFFF` |
| `Crc32.from_state` | `fn(s: UInt32) -> Crc32` | Gieo trạng thái nội bộ thô (trước hậu-XOR) |
| `Crc32.update` | `fn(&mut self, chunk: &[Byte])` | Hấp thụ các byte vào CRC đang chạy |
| `Crc32.peek` | `fn(&self) -> UInt32` | Trả về giá trị đã XOR hoàn chỉnh mà không tiêu thụ bộ tích lũy |
| `Crc32.finalize` | `fn(&self) -> UInt32` | Trả về tổng kiểm 32-bit cuối cùng (`state ^ 0xFFFFFFFF`) |
| `crc32` | `fn(data: &[Byte]) -> UInt32` | CRC-32 một lần |
| `crc32_continue` | `fn(prev: UInt32, data: &[Byte]) -> UInt32` | Tiếp tục từ một giá trị CRC-32 đã hoàn tất trước đó |

### `crc32c` — Đa thức Castagnoli {#crc32c-castagnoli-polynomial}

Đa thức phản chiếu `0x82F63B78_u32` (`CRC32C_POLYNOMIAL`). Cho khả năng phát
hiện lỗi khoảng cách Hamming mạnh hơn IEEE CRC-32 trên các khung ngắn; được
dùng bởi SCTP (RFC 4960 §6.8), iSCSI (RFC 7143), ext4/btrfs/XFS và tổng kiểm
đối tượng đám mây.

```verum
mount core.hash.checksum.crc32c.{Crc32c, CRC32C_POLYNOMIAL, crc32c};

let digest: UInt32 = crc32c(b"123456789"); // 0xE3069283 (RFC 3720)

let mut h = Crc32c.new();
h.update(b"12345");
h.update(b"6789");
let out: UInt32 = h.finalize_into();
assert_eq(out, digest);
```

| Thành phần | Chữ ký | Ghi chú |
|---|---|---|
| `CRC32C_POLYNOMIAL` | `const UInt32 = 0x82F63B78_u32` | Đa thức phản chiếu Castagnoli |
| `Crc32c.new` | `fn() -> Crc32c` | Khởi tạo trạng thái tiền-XOR (`Default`, `Clone`, `PartialEq`, `Eq`, `Debug`) |
| `Crc32c.from_state` | `fn(s: UInt32) -> Crc32c` | Gieo trạng thái nội bộ thô (trước hậu-XOR) |
| `Crc32c.update` | `fn(&mut self, data: &[Byte])` | Hấp thụ các byte |
| `Crc32c.peek` | `fn(&self) -> UInt32` | Xem trước không phá hủy tổng kiểm đã hoàn tất đang chạy |
| `Crc32c.finalize` | `fn(&self) -> UInt32` | Hoàn tất không tiêu thụ |
| `Crc32c.finalize_into` | `fn(self) -> UInt32` | Hoàn tất có tiêu thụ |
| `crc32c` | `fn(data: &[Byte]) -> UInt32` | CRC-32C một lần |
| `crc32c_continue` | `fn(previous: UInt32, data: &[Byte]) -> UInt32` | Tiếp tục từ một giá trị CRC-32C đã hoàn tất trước đó |

## `core.hash.fast` — `fnv`, `murmur3`, `xxhash` {#core-hash-fast-fnv-murmur3-xxhash}

Các hàm băm nhanh, không khóa, phi mật mã cho bảng băm, phác thảo lực lượng,
phân mảnh và khóa bộ nhớ đệm.

:::warning{title="Rủi ro tấn công tràn xung đột băm (Hash-flooding)"}
Vì các hàm băm này không có khóa và công khai, kẻ tấn công kiểm soát được
các khóa có thể cố tình gây ra xung đột và làm suy giảm hiệu năng tra cứu bảng băm
xuống thời gian tuyến tính. Qua các ranh giới không đáng tin cậy, hãy dùng hàm băm
có khóa với [`core.mac.hmac`](/vi/docs/stdlib/mac) hoặc gieo mầm từ
[`core.random.secure`](/vi/docs/stdlib/random).
:::

### `xxhash` — XXH64 {#xxhash-xxh64}

Hàm băm 64-bit của Yann Collet dùng bộ tích lũy 4 làn cho đầu vào từ 32 byte trở
lên và bộ hoàn tất thác lũ 3 vòng. Đường dẫn dạng luồng và một lần cho kết quả
giống hệt nhau.

```verum
mount core.hash.fast.xxhash.{XxHash64, xxh64};

let h: UInt64 = xxh64(data, seed);

let mut hasher = XxHash64.new(seed);
hasher.update(chunk1);
hasher.update(chunk2);
let streamed: UInt64 = hasher.finalize();
```

### `murmur3` — MurmurHash3 (32-bit và 128-bit x64) {#murmur3-murmurhash3-32-bit-and-128-bit-x64}

Tương thích mức dây truyền với `Murmur3Partitioner` của Cassandra, Guava và
phân vùng của Apache Spark.

```verum
mount core.hash.fast.murmur3.{murmur3_32, murmur3_128, Murmur3Hash128};

public type Murmur3Hash128 is {
    public high: UInt64,
    public low: UInt64,
};

let h32: UInt32 = murmur3_32(key_bytes, seed_u32);
let h128: Murmur3Hash128 = murmur3_128(key_bytes, seed_u64);
let hi: UInt64 = h128.high();
let lo: UInt64 = h128.low();
```

`Murmur3Hash128` lưu `high: UInt64` và `low: UInt64`, truy cập được thông qua
`high(&self) -> UInt64` và `low(&self) -> UInt64`, đồng thời triển khai
`Clone`, `PartialEq`, `Eq` và `Debug`. `Crc32`, `Crc32c`, `Fnv1a32` và
`Fnv1a64` triển khai `Default`, `Clone`, `PartialEq`, `Eq` và `Debug`;
`XxHash64` triển khai `Default` (hạt giống `0`), `Clone` và `Debug`.

### `fnv` — FNV-1 và FNV-1a (32-bit và 64-bit) {#fnv-fnv-1-and-fnv-1a-32-bit-and-64-bit}

Các hàm băm Fowler–Noll–Vo không dùng bảng tra với trạng thái tối thiểu, phù hợp
với khóa ngắn. Ưu tiên FNV-1a (XOR rồi nhân) hơn FNV-1 trừ khi định dạng dây
truyền quy định cụ thể FNV-1.

```verum
mount core.hash.fast.fnv.{
    FNV_OFFSET_32, FNV_PRIME_32, FNV_OFFSET_64, FNV_PRIME_64,
    fnv1_32, fnv1a_32, fnv1_64, fnv1a_64,
    Fnv1a32, Fnv1a64,
};

let one_shot: UInt64 = fnv1a_64(b"short-key");

let mut h = Fnv1a64.new();
h.update(b"short-");
h.update(b"key");
assert_eq(h.finalize(), one_shot);
```

| Thành phần | Chữ ký | Ghi chú |
|---|---|---|
| `FNV_OFFSET_32`, `FNV_PRIME_32` | Hằng số `UInt32` (`0x811C9DC5`, `0x01000193`) | Giá trị cơ sở và số nguyên tố FNV 32-bit chuẩn |
| `FNV_OFFSET_64`, `FNV_PRIME_64` | Hằng số `UInt64` (`0xCBF29CE484222325`, `0x100000001B3`) | Giá trị cơ sở và số nguyên tố FNV 64-bit chuẩn |
| `fnv1_32`, `fnv1a_32` | `fn(data: &[Byte]) -> UInt32` | FNV-1 / FNV-1a 32-bit một lần |
| `fnv1_64`, `fnv1a_64` | `fn(data: &[Byte]) -> UInt64` | FNV-1 / FNV-1a 64-bit một lần |
| `Fnv1a32`, `Fnv1a64` | `new()`, `update(&mut self, &[Byte])`, `finalize(&self)` | Bộ băm FNV-1a dạng luồng |

## `core.hash.legacy` — `sha1` {#core-hash-legacy-sha1}

:::caution{title="Đã bị phá vỡ về mặt mật mã đối với tính kháng va chạm"}
Tính kháng va chạm của SHA-1 đã bị phá vỡ trên thực tế (bao gồm cả va chạm
tiền tố chọn trước). Không bao giờ dùng `core.hash.legacy.sha1` cho chữ ký số,
chứng chỉ, cam kết hay khử trùng lặp định địa chỉ theo nội dung. Chỉ dùng nó tại
nơi một giao thức dây truyền bên ngoài bắt buộc các byte SHA-1 (như bắt tay
`Sec-WebSocket-Accept` của WebSocket theo RFC 6455 hoặc tương tác đối tượng Git cũ).
:::

```verum
mount core.hash.legacy.sha1.{Sha1, SHA1_DIGEST_SIZE, SHA1_BLOCK_SIZE};

let one_shot: [Byte; 20] = Sha1.digest(b"abc");

let mut h = Sha1.new();
h.update(b"ab");
h.update(b"c");
let streamed: [Byte; 20] = h.finalize();
```

| Thành phần | Chữ ký | Ghi chú |
|---|---|---|
| `SHA1_DIGEST_SIZE` | `const Int = 20` | Kích thước giá trị băm 160-bit |
| `SHA1_BLOCK_SIZE` | `const Int = 64` | Kích thước khối 512-bit |
| `Sha1.new` | `fn() -> Sha1` | Tạo một trạng thái luồng mới (`Default`) |
| `Sha1.fork` | `fn(&self) -> Sha1` | Sao chép trạng thái giữa luồng để chia sẻ tiền tố |
| `Sha1.update` | `fn(&mut self, data: &[Byte])` | Hấp thụ các byte đầu vào |
| `Sha1.finalize` | `fn(mut self) -> [Byte; 20]` | Tiêu thụ trạng thái và trả về giá trị băm 20 byte |
| `Sha1.digest` | `fn(data: &[Byte]) -> [Byte; 20]` | SHA-1 một lần |

## `core.hash.crypto` — các hàm băm kháng va chạm {#core-hash-crypto-the-collision-resistant-digests}

:::caution{title="Phạm vi xác minh theo backend"}
Dưới trình thông dịch VBC, `core-tests/hash/{checksum,fast,legacy,crypto}`
xác minh CRC-32, CRC-32C, FNV, MurmurHash3, XXH64, SHA-1, SHA-256, SHA-384,
SHA-512, SHA3-256, SHA3-512, SHAKE128, SHAKE256 và BLAKE3 (không khóa, cây
nhiều khối, MAC có khóa, KDF và XOF) đối chiếu với các vector tham chiếu.

Điều này không thiết lập chứng nhận CAVP đầy đủ hay tính tương đương AOT gốc
trên mọi bên tiêu thụ; các bên tiêu thụ mảng cố định ở tầng gốc vẫn giữ
[các giới hạn lưu trữ và luồng điều khiển](/vi/docs/architecture/codegen#storage-of-array-call-results).
Hãy xác thực riêng từng thuật toán và backend đích.
:::

Ba họ hàm băm kháng va chạm được cung cấp bằng Verum thuần túy sử dụng số học số
nguyên không rẽ nhánh và không có phụ thuộc C bên ngoài:

- **SHA-2** (`sha256`, `sha384`, `sha512`) — FIPS PUB 180-4. Mặc định cho
  TLS 1.3, chữ ký và các giá trị băm dây truyền tiêu chuẩn.
- **SHA-3 và SHAKE** (`sha3`) — Bọt biển Keccak-f[1600] theo FIPS PUB 202
  (`Sha3_256`, `Sha3_512`, `Shake128`, `Shake256`). Dùng bởi các lược đồ hậu lượng tử
  (ML-KEM, ML-DSA, SLH-DSA) và các tác vụ XOF.
- **BLAKE3** (`blake3`) — Hàm băm cấu trúc cây tốc độ cao với các chế độ không
  khóa, MAC có khóa, KDF gắn ngữ cảnh và XOF.

| Thuật toán | Khối / tốc độ (rate) | Đầu ra | Ứng dụng điển hình |
|---|---|---|---|
| SHA-256 | 64 B | 32 B | Mặc định HKDF của TLS 1.3, chữ ký, ID mục Rekor |
| SHA-384 | 128 B | 48 B | `TLS_AES_256_GCM_SHA384`, ML-DSA-65 |
| SHA-512 | 128 B | 64 B | Băm nội bộ Ed25519, HKDF-SHA512 |
| SHA3-256 | 136 B (rate) | 32 B | Giá trị băm bọt biển FIPS 202, lịch trình khóa hậu lượng tử |
| SHA3-512 | 72 B (rate) | 64 B | Giá trị băm bọt biển rộng FIPS 202 |
| SHAKE128 / SHAKE256 | 168 B / 136 B (rate) | Tùy ý (XOF) | Mở rộng ma trận và hạt giống của ML-KEM / ML-DSA |
| BLAKE3 | 64 B | 32 B / tùy ý (XOF) | Định địa chỉ nội dung, cam kết Merkle, luồng tốc độ cao |

### Bề mặt API SHA-2 {#sha-2-api-surface}

```verum
mount core.hash.crypto.sha256.{Sha256, BLOCK_SIZE, OUTPUT_SIZE, H_INIT, K, digest};
mount core.hash.crypto.sha384.{Sha384};
mount core.hash.crypto.sha512.{Sha512, compress_block};

// Trạng thái dạng luồng
let mut s: Sha256 = Sha256.new();
s.update(b"prefix");

// Fork sao chép các từ móc nối, số đếm byte và khối bộ phận để chia sẻ tiền tố
let mut branch = s.fork();
branch.update(b"-a");
let digest_a: [Byte; 32] = branch.finalize();

s.update(b"-b");
let digest_b: [Byte; 32] = s.finalize();

// Một lần
let one_shot: [Byte; 32] = Sha256.digest(b"abc");
```

| Mô-đun | Hằng số | Phương thức dạng luồng | Một lần / hàm trợ giúp |
|---|---|---|---|
| `core.hash.crypto.sha256` | `BLOCK_SIZE = 64`, `OUTPUT_SIZE = 32`, `H_INIT`, `K` | `Sha256.new()` (`Default`), `fork(&self)`, `update(&mut self, &[Byte])`, `finalize(self) -> [Byte; 32]` | `Sha256.digest(&[Byte])`, hàm tự do `digest(&[Byte])` |
| `core.hash.crypto.sha384` | `BLOCK_SIZE = 128`, `OUTPUT_SIZE = 48` | `Sha384.new()` (`Default`), `fork(&self)`, `update(&mut self, &[Byte])`, `finalize(self) -> [Byte; 48]` | `Sha384.digest(&[Byte])`, hàm tự do `digest(&[Byte])` |
| `core.hash.crypto.sha512` | `BLOCK_SIZE = 128`, `OUTPUT_SIZE = 64` | `Sha512.new()` (`Default`), `fork(&self)`, `update(&mut self, &[Byte])`, `finalize(self) -> [Byte; 64]` | `Sha512.digest(&[Byte])`, hàm tự do `digest(&[Byte])`, `compress_block(&mut [UInt64; 8], &[Byte; 128])` |

`Sha384` tái sử dụng các hàm trợ giúp nội bộ `compress_words_buf` và
`compress_words_slice` của `core.hash.crypto.sha512` với các giá trị khởi tạo
theo FIPS 180-4 §5.3.4 và cắt cụt đầu ra xuống còn 48 byte.

```verum
mount core.hash.crypto.sha256.{Sha256};
mount core.io.{Read, IoError};

fn hash_stream<R: Read>(reader: &mut R) -> Result<[Byte; 32], IoError> {
    let mut s = Sha256.new();
    let mut buf: [Byte; 8192] = [0; 8192];
    loop {
        let n = reader.read(&mut buf)?;
        if n == 0 { break; }
        s.update(&buf[..n]);
    }
    Result.Ok(s.finalize())
}
```

### Vector kiểm thử SHA-2 tiêu chuẩn {#standard-sha-2-test-vectors}

Các đầu ra kỳ vọng tham chiếu theo FIPS 180-4 để tự kiểm tra (không phải khẳng
định chứng nhận CAVP đầy đủ trên mọi backend):

| Đầu vào | Đầu ra SHA-256 (hex) |
|---|---|
| `""` | `e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855` |
| `"abc"` | `ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad` |
| `"abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq"` | `248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1` |

| Đầu vào | Đầu ra SHA-384 (hex) |
|---|---|
| `""` | `38b060a751ac96384cd9327eb1b1e36a21fdb71114be07434c0cc7bf63f6e1da274edebfe76f65fbd51ad2f14898b95b` |
| `"abc"` | `cb00753f45a35e8bb5a03d699ac65007272c32ab0eded1631a8b605a43ff5bed8086072ba1e7cc2358baeca134c825a7` |

| Đầu vào | Đầu ra SHA-512 (hex) |
|---|---|
| `""` | `cf83e1357eefb8bdf1542850d66d8007d620e4050b5715dc83f4a921d36ce9ce47d0d13c5d85f2b0ff8318d2877eec2f63b931bd47417a81a538327af927da3e` |
| `"abc"` | `ddaf35a193617abacc417349ae20413112e6fa4e89a97ea20a9eeee64b55d39a2192992a274fc1a836ba3c23a3feebbd454d4423643ce80e2a9ac94fa54ca49f` |

---

## SHA-3 và SHAKE (FIPS PUB 202) {#sha-3-and-shake-fips-pub-202}

`core.hash.crypto.sha3` triển khai bọt biển Keccak-f[1600] bằng Verum thuần
túy cho các hàm băm độ dài cố định (`Sha3_256`, `Sha3_512`) và các hàm đầu ra
mở rộng được (`Shake128`, `Shake256`).

```verum
mount core.hash.crypto.sha3.{
    Sha3_256, Sha3_512, Shake128, Shake256,
    sha3_256, sha3_512, shake128, shake256,
    SHA3_256_RATE, SHA3_256_OUTPUT_SIZE,
    SHA3_512_RATE, SHA3_512_OUTPUT_SIZE,
    SHAKE128_RATE, SHAKE256_RATE,
};

// Giá trị băm độ dài cố định một lần (mảng hoặc List<Byte>)
let d256: [Byte; 32] = sha3_256(b"abc");
let d256_list: List<Byte> = Sha3_256.digest_list(b"abc");
let d512: [Byte; 64] = sha3_512(b"abc");

// SHA3-256 dạng luồng
let mut s = Sha3_256.new();
s.update(b"hello ");
s.update_byte(0x77_u8);
let out_list: List<Byte> = s.finalize_list();

// Đầu ra mở rộng (XOF) qua SHAKE256
let mut xof = Shake256.new();
xof.update(b"domain-seed");
let first_32: List<Byte> = xof.squeeze(32);
let next_byte: Byte = xof.squeeze_byte();
let mut buf: List<Byte> = List.new();
xof.squeeze_into(&mut buf, 64);

// XOF một lần
let derived: List<Byte> = Shake256.xof(b"domain-seed", 64);
```

| Kiểu / Hàm | API | Ghi chú |
|---|---|---|
| `Sha3_256` | `new()`, `fork(&self)`, `update(&mut self, &[Byte])`, `update_byte(&mut self, Byte)`, `finalize(mut self) -> [Byte; 32]`, `finalize_list(&mut self) -> List<Byte>`, `digest(&[Byte]) -> [Byte; 32]`, `digest_list(&[Byte]) -> List<Byte>` | Tốc độ `SHA3_256_RATE` (136 B), đầu ra `SHA3_256_OUTPUT_SIZE` (32 B) |
| `Sha3_512` | Cùng bề mặt với đầu ra `[Byte; 64]` | Tốc độ `SHA3_512_RATE` (72 B), đầu ra `SHA3_512_OUTPUT_SIZE` (64 B) |
| `Shake128`, `Shake256` | `new()`, `fork(&self)`, `update(&mut self, &[Byte])`, `update_byte(&mut self, Byte)`, `squeeze(&mut self, out_len: Int) -> List<Byte>`, `squeeze_into(&mut self, dst: &mut List<Byte>, out_len: Int)`, `squeeze_byte(&mut self) -> Byte`, `xof(data: &[Byte], out_len: Int) -> List<Byte>` | Tốc độ `SHAKE128_RATE` (168 B) và `SHAKE256_RATE` (136 B) |
| Hàm viết tắt tự do | `sha3_256`, `sha3_512`, `shake128`, `shake256` | Lớp bọc cấp mô-đun trên `.digest` và `.xof` |

Việc gọi `update` hoặc `update_byte` trên một thực thể `Shake128` hoặc `Shake256`
sau khi đã bắt đầu vắt đầu ra (`squeeze`) sẽ gây panic.

---

## BLAKE3 {#blake3}

BLAKE3 cung cấp một nguyên thủy nén cấu trúc cây 7 vòng duy nhất hỗ trợ ba chế
độ tách miền (băm không khóa, MAC có khóa và KDF gắn ngữ cảnh) cùng đầu ra XOF
có độ dài tùy ý.

### Chọn BLAKE3 so với SHA-2 {#choosing-blake3-vs-sha-2}

| Tính chất | BLAKE3 | SHA-2 |
|---|---|---|
| Nén cấu trúc cây | Có | Không |
| Chế độ MAC băm có khóa gốc | Có (`blake3_keyed`) | Yêu cầu lớp bọc HMAC |
| KDF gắn ngữ cảnh gốc | Có (`blake3_derive_key`) | Yêu cầu lớp bọc HKDF |
| Đầu ra mở rộng (XOF) | Có (`finalize_xof`) | Không |
| Bộ mật mã FIPS 180-4 / TLS 1.3 | Không | Có |

### Bề mặt API {#api-surface}

```verum
mount core.hash.crypto.blake3.{
    Blake3, blake3, blake3_keyed, blake3_derive_key,
    BLOCK_SIZE, CHUNK_SIZE, OUTPUT_SIZE, KEY_LEN,
};

// Băm không khóa một lần
let h: [Byte; 32] = blake3(b"hello world");

// Băm có khóa (chế độ MAC)
let mac: [Byte; 32] = blake3_keyed(&key32, b"message");

// KDF gắn ngữ cảnh
let ctx = Text.from("my-app v1 token-signing");
let subkey: [Byte; 32] = blake3_derive_key(&ctx, &master_key);

// Dạng luồng
let mut s = Blake3.new();
s.update(chunk_a);
s.update(chunk_b);
let digest: [Byte; 32] = s.finalize();

// XOF — đầu ra độ dài tùy ý vào một lát cắt hoặc List<Byte> mới được cấp phát
let mut xof = Blake3.new();
xof.update(seed);
let mut output: [Byte; 1024] = [0; 1024];
xof.finalize_xof(&mut output);

let mut xof2 = Blake3.default();
xof2.update(seed);
let derived_bytes: List<Byte> = xof2.finalize_xof_list(64);
```

| Chế độ | Hàm tạo | Tách miền | Trường hợp sử dụng |
|---|---|---|---|
| Giá trị băm không khóa | `Blake3.new()` | IV mặc định | Định địa chỉ nội dung, cây Merkle, giá trị băm tổng quát |
| MAC có khóa | `Blake3.new_keyed(key: &[Byte; 32])` | Cờ `KEYED_HASH` | Thẻ xác thực |
| Dẫn xuất khóa | `Blake3.new_derive_key(context: &Text)` | Các cờ `DERIVE_KEY_*` | Khóa con độc lập theo từng chuỗi ngữ cảnh |

Hằng số: `BLOCK_SIZE = 64`, `CHUNK_SIZE = 1024`, `OUTPUT_SIZE = 32`,
`KEY_LEN = 32`. Hàm nén cấp thấp cũng được phơi bày dưới tên `compress_reference`.

### Cài đặt {#backend-dispatch}

`core.hash.crypto.blake3` chạy một phần cài đặt Verum thuần túy tuần tự duy nhất
trên các khối 1024 byte và các phép gộp nút cha cân bằng bằng số học `UInt32` thời
gian hằng. Cùng một mã Verum thuần túy đó thực thi dưới cả trình thông dịch VBC
lẫn backend AOT gốc mà không phụ thuộc thư viện C hay SIMD bên ngoài.

### Lưu ý về kênh kề {#side-channel-notes}

- **Xác minh thẻ MAC:** Khi dùng `blake3_keyed` làm MAC, luôn so sánh các thẻ
  bằng [`core.subtle.constant_time.constant_time_eq`](/vi/docs/stdlib/subtle),
  không bao giờ dùng `==`.
- **Tấn công kéo dài độ dài (Length extension):** SHA-256 và SHA-512 là các hàm
  băm Merkle–Damgård và dễ bị tấn công kéo dài độ dài nếu dùng sai theo kiểu
  `hash(key || msg)`. Luôn dùng [`core.mac.hmac`](/vi/docs/stdlib/mac) cho
  xác thực SHA-2 có khóa. (SHA-3, SHAKE và BLAKE3 miễn nhiễm với tấn công kéo
  dài độ dài ngay từ cấu trúc.)

## Trạng thái và bố cục tệp {#status-file-layout}

| Tệp | Trạng thái | Vai trò |
|---|---|---|
| `core/hash/checksum/crc32.vr` | **partial** | [core-tests/hash/checksum](https://github.com/verum-lang/verum/tree/main/core-tests/hash/checksum) — tổng kiểm CRC-32 / IEEE 802.3 |
| `core/hash/checksum/crc32c.vr` | **partial** | [core-tests/hash/checksum](https://github.com/verum-lang/verum/tree/main/core-tests/hash/checksum) — tổng kiểm CRC-32C / Castagnoli (RFC 3720) |
| `core/hash/fast/fnv.vr` | **partial** | [core-tests/hash/fast](https://github.com/verum-lang/verum/tree/main/core-tests/hash/fast) — FNV-1 và FNV-1a (32-bit và 64-bit, một lần và dạng luồng) |
| `core/hash/fast/murmur3.vr` | **partial** | [core-tests/hash/fast](https://github.com/verum-lang/verum/tree/main/core-tests/hash/fast) — MurmurHash3 (32-bit và 128-bit x64) |
| `core/hash/fast/xxhash.vr` | **partial** | [core-tests/hash/fast](https://github.com/verum-lang/verum/tree/main/core-tests/hash/fast) — hàm băm phi mật mã tốc độ cao XXH64 |
| `core/hash/crypto/sha256.vr` | **partial** | [core-tests/hash/crypto](https://github.com/verum-lang/verum/tree/main/core-tests/hash/crypto) — SHA-256 (FIPS 180-4) |
| `core/hash/crypto/sha384.vr` | **partial** | [core-tests/hash/crypto](https://github.com/verum-lang/verum/tree/main/core-tests/hash/crypto) — SHA-384 (FIPS 180-4, dùng chung `sha512.compress_block`) |
| `core/hash/crypto/sha512.vr` | **partial** | [core-tests/hash/crypto](https://github.com/verum-lang/verum/tree/main/core-tests/hash/crypto) — SHA-512 (FIPS 180-4, phơi bày `compress_block`) |
| `core/hash/crypto/sha3.vr` | **partial** | [core-tests/hash/crypto](https://github.com/verum-lang/verum/tree/main/core-tests/hash/crypto) — SHA3-256, SHA3-512, SHAKE128, SHAKE256 (FIPS 202 Keccak-f[1600]) |
| `core/hash/crypto/blake3.vr` | **partial** | [core-tests/hash/crypto](https://github.com/verum-lang/verum/tree/main/core-tests/hash/crypto) — BLAKE3 (không khóa, có khóa, KDF, XOF) |
| `core/hash/legacy/sha1.vr` | **partial** | [core-tests/hash/legacy](https://github.com/verum-lang/verum/tree/main/core-tests/hash/legacy) — SHA-1 (chỉ tương thích dây truyền cũ) |

## Xem thêm {#see-also}

- [`core.mac`](/vi/docs/stdlib/mac) — HMAC-SHA-{1, 256, 384, 512} có khóa và Poly1305
- [`core.subtle`](/vi/docs/stdlib/subtle) — `core.subtle.constant_time.constant_time_eq` và xóa trắng bộ nhớ khả biến
- [`core.security.kdf`](/vi/docs/stdlib/security/kdf) — dẫn xuất khóa HKDF, PBKDF2 và Argon2id
- [`core.random`](/vi/docs/stdlib/random) — bộ sinh CSPRNG và PRNG có hạt giống
- [FIPS PUB 180-4](https://doi.org/10.6028/NIST.FIPS.180-4), [FIPS PUB 202](https://doi.org/10.6028/NIST.FIPS.202), và [đặc tả BLAKE3](https://github.com/BLAKE3-team/BLAKE3-specs/blob/master/blake3.pdf)
