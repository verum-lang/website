---
sidebar_position: 6
title: "hash — giá trị băm, phân nhóm theo bảo đảm"
description: "checksum / fast / crypto / legacy. Bốn nhóm này không thể thay thế cho nhau, và dòng mount cho biết bạn đang dựa vào bảo đảm nào."
status: unverified
locale: "vi"
canonicalId: "stdlib/hash"
canonicalSha256: "f84b4b37991587a6"
slug: "/vi/docs/stdlib/hash"
---

# `core.hash` — các hàm băm, phân nhóm theo bảo đảm chúng mang lại {#core-hash-hash-functions-grouped-by-the-guarantee-they-give}

Một hàm băm được chọn dựa trên tính chất bạn cần, và bốn tính chất dưới đây **không** thể thay thế cho nhau. Mô-đun này được chia theo bảo đảm — không theo họ thuật toán, không theo thời đại — để dòng `mount` tại điểm gọi đã tự nói lên người gọi đang dựa vào điều gì, và một lựa chọn sai có thể nhìn thấy ngay khi duyệt mã mà không cần mở tệp.

| mô-đun | bảo đảm | dùng cho | không bao giờ dùng cho |
|---|---|---|---|
| `core.hash.checksum` | phát hiện hỏng hóc NGẪU NHIÊN | tính toàn vẹn trên dây truyền/lưu trữ trước nhiễu | bất cứ thứ gì kẻ tấn công có thể chạm tới |
| `core.hash.fast` | nhanh, phân bố đều, PHI mật mã | bảng băm, sketch, phân mảnh (sharding), khóa bộ đệm | định địa chỉ theo nội dung, khử trùng lặp, chữ ký |
| `core.hash.crypto` | kháng va chạm và kháng tiền ảnh | cam kết, chữ ký, lịch trình khóa, định địa chỉ theo nội dung | — |
| `core.hash.legacy` | thiết kế mật mã, nhưng đã BỊ PHÁ VỠ trên thực tế | chỉ ở nơi một giao thức dây truyền bắt buộc đúng các byte đó | bất kỳ tính chất bảo mật nào |

Xác thực có khóa không phải là một hàm băm — xem [`core.mac`](/vi/docs/stdlib/mac).

## `core.hash.checksum` — crc32, crc32c {#core-hash-checksum-crc32-crc32c}

Tổng kiểm (checksum) phát hiện đảo bit, ghi bị cắt cụt và sector lỗi. Chúng không mang lại bất kỳ tính chất bảo mật nào: tạo ra một đầu vào thứ hai có cùng CRC chỉ là một bài tập đại số tuyến tính, chứ không phải một cuộc tấn công. Hãy dùng khi đối thủ là nhiễu.

## `core.hash.fast` — fnv, murmur3, xxhash {#core-hash-fast-fnv-murmur3-xxhash}

Nhanh, không khóa, phi mật mã. Đây là lựa chọn mặc định đúng đắn cho bảng băm, bộ ước lượng lực lượng (cardinality sketches), phân mảnh và khóa bộ đệm.

**Một mối nguy duy nhất:** các hàm này không có khóa và cấu trúc bên trong của chúng là công khai, vì vậy kẻ tấn công chọn đầu vào có thể tính toán ra các va chạm và làm suy thoái một bảng băm thành một danh sách — một cuộc tấn công từ chối dịch vụ theo độ phức tạp thuật toán. Khi đầu vào đi qua ranh giới tin cậy, hãy khóa hàm băm bằng [`core.mac.hmac`](/vi/docs/stdlib/mac), hoặc gieo hạt (seed) cho sketch từ [`core.random.secure`](/vi/docs/stdlib/random).

## `core.hash.legacy` — sha1 {#core-hash-legacy-sha1}

Ở đây không có lựa chọn tự do nào. Tính kháng va chạm của SHA-1 đã chết (SHAttered, 2017; va chạm tiền tố tự chọn từ năm 2020). Tính kháng tiền ảnh vẫn còn đứng vững, đó là lý do RFC 6455 vẫn có thể tiếp tục dùng nó: khóa chấp nhận WebSocket là một tiếng vọng bắt tay không rút ra bất kỳ tính chất bảo mật nào từ giá trị băm. Không bao giờ dùng SHA-1 cho chữ ký, chứng chỉ, cam kết hay khử trùng lặp.

## `core.hash.crypto` — các hàm băm kháng va chạm {#core-hash-crypto-the-collision-resistant-digests}

:::caution{title="Xác thực SHA-256 phụ thuộc vào backend"}

Trên macOS arm64, một lời gọi `Sha256.digest` thông thường trên trình thông dịch hoàn thành và khớp từng byte giá trị băm kỳ vọng cho một đầu vào kiểm thử biết trước trải dài qua một khối. Điều này thực thi các phép cập nhật, nén, đệm và kết thúc trong [cài đặt `Sha256`](https://github.com/verum-lang/verum/blob/main/core/hash/crypto/sha256.vr), bao gồm cả phép chuyển đổi độ dài `UInt64.to_be_bytes()` được suy diễn của nó.

Kết quả này không khẳng định sự tuân thủ đầy đủ toàn bộ thuật toán, các cài đặt băm khác hoặc việc thực thi giá trị băm gốc. Các bên tiêu thụ mảng gốc vẫn giữ [giới hạn lưu trữ và luồng điều khiển](/vi/docs/architecture/codegen#storage-of-array-call-results). Các phép kiểm tra chuyển đổi LLVM/JIT tập trung không xác thực cho một chương trình băm AOT hoàn chỉnh. Mỗi thuật toán và mỗi backend cần có xác thực riêng.

:::

Ba họ hàm băm được cung cấp như các hàm nguyên thủy hạng nhất:

* **SHA-2** (`sha256`, `sha384`, `sha512`) — FIPS PUB 180-4. Mặc định của TLS 1.3, hệ sinh thái chữ ký và các giá trị băm chuẩn trên dây truyền.
* **SHA-3 & SHAKE** (`sha3`) — bọt biển Keccak-f[1600] theo FIPS PUB 202 (`Sha3_256`, `Sha3_512`, `Shake128`, `Shake256`). Được dùng bởi các lược đồ hậu lượng tử (ML-KEM, ML-DSA, SLH-DSA) và các tác vụ XOF.
* **BLAKE3** (`blake3`) — hàm băm nhanh hiện đại với ba chế độ (không khóa / có khóa / KDF ràng buộc ngữ cảnh) và một chế độ XOF đầu ra mở rộng được. Mặc định cho định địa chỉ theo nội dung, cam kết Merkle hiện đại và truyền phát nhanh.

| Biến thể | Kích thước khối / tốc độ | Kích thước đầu ra | Công dụng tiêu biểu |
|---|---|---|---|
| SHA-256 | 64 B | 32 B | Mặc định HKDF của TLS 1.3, hầu hết chữ ký, tổng kiểm, ID mục Rekor v1 |
| SHA-384 | 128 B | 48 B | Bộ mã `TLS_AES_256_GCM_SHA384`, ML-DSA-65 |
| SHA-512 | 128 B | 64 B | Hàm băm nội bộ của Ed25519, HKDF-SHA512, các biến thể đầu ra rộng |
| SHA3-256 | 136 B (tốc độ) | 32 B | Giá trị băm bọt biển FIPS 202, lịch trình khóa hậu lượng tử |
| SHA3-512 | 72 B (tốc độ) | 64 B | Giá trị băm bọt biển rộng FIPS 202 |
| SHAKE128 / SHAKE256 | 168 B / 136 B (tốc độ) | tùy ý (XOF) | Mở rộng ma trận và hạt giống ML-KEM / ML-DSA |
| BLAKE3 | 64 B | 32 B (mặc định) / tùy ý (XOF) | định địa chỉ theo nội dung, IPFS CIDv1, cam kết Merkle, truyền phát nhanh |

Cả ba họ — SHA-2 (`sha256`, `sha384`, `sha512`), SHA-3 / SHAKE (`sha3`) và BLAKE3 (`blake3`) — đều được cài đặt bằng Verum thuần túy sử dụng số học nguyên không rẽ nhánh, thời gian hằng số, không có phụ thuộc C bên ngoài và không điều phối nội tại mật mã riêng biệt của máy chủ.

## Bề mặt API {#api-surface}

### Kiểu + hàm tạo {#type-constructors}

```verum
mount core.hash.crypto.sha256.{Sha256, BLOCK_SIZE, OUTPUT_SIZE};
mount core.hash.crypto.sha384.{Sha384};
mount core.hash.crypto.sha512.{Sha512};

// Trạng thái truyền phát
let mut s: Sha256 = Sha256.new();

// Một lần
let digest: [Byte; 32] = Sha256.digest(data);
```

### Thao tác truyền phát {#streaming-operations}

Dùng `update` để nạp byte và `finalize` để tiêu thụ một trạng thái truyền phát. Đối với SHA-256, `fork()` sao chép các từ xâu chuỗi, bộ đếm byte và khối bộ phận. Khi nhiều thông điệp dùng chung một tiền tố, hãy hấp thụ nó một lần và gọi `fork` trước khi nối thêm từng hậu tố. Việc hoàn tất một nhánh vẫn giữ nguyên khả năng sử dụng của các nhánh khác. Chương trình kiểm thử đáp án biết trước kiểm tra cả hai giá trị băm sau một phép `fork` bên trong một khối. [Bài kiểm thử fork SHA-256](https://github.com/verum-lang/verum/blob/main/vcs/specs/L1-core/security/run_pbkdf2_sha256_kat.vr).

### Hằng số kích thước {#size-constants}

```verum
core.hash.crypto.sha256.BLOCK_SIZE   // 64
core.hash.crypto.sha256.OUTPUT_SIZE  // 32

core.hash.crypto.sha384.BLOCK_SIZE   // 128 (kế thừa từ SHA-512)
core.hash.crypto.sha384.OUTPUT_SIZE  // 48

core.hash.crypto.sha512.BLOCK_SIZE   // 128
core.hash.crypto.sha512.OUTPUT_SIZE  // 64
```

### Hàm nguyên thủy nén mức thấp (SHA-512) {#low-level-compression-primitive-sha-512}

Được phơi bày cho SHA-384, SHA-512/256 và bất kỳ lược đồ dựa trên SHA-512 nào khác dùng chung hàm nén:

```verum
public fn compress_block(
    h: &mut [UInt64; 8],
    block: &[Byte; 128],
);
```

## Cách dùng cơ bản {#basic-usage}

### Băm một lần {#one-shot-hash}

```verum
mount core.hash.crypto.sha256.{Sha256};

fn example_one_shot() {
    let data = b"The quick brown fox jumps over the lazy dog";
    let digest: [Byte; 32] = Sha256.digest(data);
    // digest == d7a8fbb307d7809469ca9abcb0082e4f8d5651e46d3cdb762d02d0bf37c9e592
}
```

### Truyền phát (cho đầu vào lớn) {#streaming-for-large-inputs}

```verum
fn hash_file<R: Read>(reader: &mut R) -> Result<[Byte; 32], IoError> {
    let mut s = Sha256.new();
    let mut buf: [Byte; 8192] = [0; 8192];
    loop {
        let n = reader.read(&mut buf)?;
        if n == 0 { break; }
        s.update(&buf[..n]);
    }
    Ok(s.finalize())
}
```

### SHA-512 cho đầu ra rộng hơn {#sha-512-for-wider-outputs}

```verum
mount core.hash.crypto.sha512.{Sha512};

fn pbkdf2_wide_key(password: &[Byte], salt: &[Byte]) -> [Byte; 64] {
    // Giả sử bạn muốn một khóa 512-bit để dẫn xuất hai khóa con 256-bit.
    Sha512.digest(&concat(password, salt))
}
```

## Chi tiết thuật toán {#algorithm-details}

### SHA-256 (FIPS 180-4 §6.2) {#sha-256-fips-180-4-6-2}

- Xử lý các khối 512-bit (64 byte).
- 64 vòng mỗi khối.
- Tám thanh ghi làm việc 32-bit (H[0..8]).
- Tuần tự hóa big-endian cho giá trị băm cuối cùng.
- Các giá trị H ban đầu — 32 bit đầu của phần thập phân căn bậc hai của 8 số nguyên tố đầu tiên (2..19).
- Các hằng số vòng K[0..64] — 32 bit đầu của phần thập phân căn bậc ba của 64 số nguyên tố đầu tiên.

### SHA-512 (FIPS 180-4 §6.4) {#sha-512-fips-180-4-6-4}

- Xử lý các khối 1024-bit (128 byte).
- 80 vòng mỗi khối.
- Tám thanh ghi làm việc 64-bit.
- Trường độ dài 128-bit trong phần đệm (lan truyền nhớ qua `length_hi` + `length_lo` trong trạng thái luồng).

### SHA-384 (FIPS 180-4 §5.3.4) {#sha-384-fips-180-4-5-3-4}

Hàm nén giống hệt SHA-512, chỉ khác ở:

- Các giá trị H ban đầu (FIPS §5.3.4, lấy từ phần thập phân căn bậc hai của các số nguyên tố 23..53).
- Đầu ra cuối cùng được cắt cụt còn H[0..6] (384 bit = 48 byte).

Do đó mô-đun `sha384.vr` là một lớp bọc truyền phát mỏng tái sử dụng trực tiếp `sha512.compress_block`.

## Vectơ kiểm thử {#test-vectors}

Các bảng dưới đây cung cấp đầu ra chuẩn kỳ vọng để kiểm tra một cài đặt. Chúng không khẳng định rằng mọi biến thể và mọi backend đều đã vượt qua một đợt chạy tuân thủ FIPS hoặc NIST CAVP hoàn chỉnh.

| Đầu vào | Đầu ra SHA-256 (hex) |
|---|---|
| `""` (rỗng) | `e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855` |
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

Kiểm chứng VCS: `vcs/specs/L1-core/security/sha2_kat.vr` (hình dạng) và các lượt chạy theo CAVP dưới `L1-core/security/run/` (chính xác từng byte).

---

## SHA-3 và SHAKE (FIPS PUB 202) {#sha-3-and-shake-fips-pub-202}

`core.hash.crypto.sha3` cài đặt bọt biển Keccak-f[1600] bằng Verum thuần túy cho các hàm băm độ dài cố định (`Sha3_256`, `Sha3_512`) và các hàm đầu ra mở rộng được (`Shake128`, `Shake256`). Mỗi bộ băm hỗ trợ `update` / `update_byte` dạng truyền phát và chia sẻ tiền tố thông qua `fork()`.

```verum
mount core.hash.crypto.sha3.{
    Sha3_256, Sha3_512, Shake128, Shake256,
    sha3_256, sha3_512, shake128, shake256,
};

// Giá trị băm độ dài cố định một lần
let d256: [Byte; 32] = sha3_256(b"abc");
let d512: [Byte; 64] = sha3_512(b"abc");

// SHA3-256 truyền phát
let mut s = Sha3_256.new();
s.update(b"hello ");
s.update(b"world");
let digest: [Byte; 32] = s.finalize();

// Đầu ra mở rộng được (XOF) qua SHAKE256
let mut xof = Shake256.new();
xof.update(b"domain-seed");
let first_32: List<Byte> = xof.squeeze(32);
let next_64: List<Byte> = xof.squeeze(64);
```

Các hằng số tốc độ và đầu ra: `SHA3_256_RATE` (136), `SHA3_256_OUTPUT_SIZE` (32), `SHA3_512_RATE` (72), `SHA3_512_OUTPUT_SIZE` (64), `SHAKE128_RATE` (168) và `SHAKE256_RATE` (136). Gọi `update` hoặc `update_byte` trên một thể hiện `Shake128` hoặc `Shake256` sau khi đã vắt (squeeze) sẽ gây panic.

---

## BLAKE3 {#blake3}

BLAKE3 (O'Connor / Aumasson / Neves / Wilcox-O'Hearn 2020) là hàm băm nhanh hiện đại. Ba chế độ từ một hàm nguyên thủy duy nhất, nén cấu trúc cây có thể song song hóa, tùy chọn XOF cho độ dài đầu ra bất kỳ.

### Khi nào chọn BLAKE3 thay vì SHA-2 {#when-to-choose-blake3-over-sha-2}

| Tính chất | BLAKE3 | SHA-2 |
|---|---|---|
| Thông lượng (x86 hiện đại + AVX-512) | 2–4 GiB/s/lõi | 0.5–1.5 GiB/s/lõi (với SHA-NI) |
| Thông lượng (ARM NEON) | 1–2 GiB/s/lõi | ~1 GiB/s/lõi |
| Cấu trúc cây (song song) | ✓ | ✗ |
| Chế độ băm có khóa (thay thế HMAC) | ✓ | cần lớp bọc HMAC |
| KDF ràng buộc ngữ cảnh | ✓ (`derive_key`) | cần lớp bọc HKDF |
| Đầu ra mở rộng được (XOF) | ✓ | ✗ |
| FIPS 180-4 / NIST | ✗ | ✓ |
| ID bộ mã hóa TLS 1.3 | ✗ | ✓ |

Dùng BLAKE3 cho định địa chỉ theo nội dung, cam kết Merkle hiện đại và truyền phát nhanh. Dùng SHA-2 ở nơi FIPS / NIST / TLS 1.3 bắt buộc.

### Bề mặt API {#api-surface-1}

```verum
mount core.hash.crypto.blake3.{
    Blake3, blake3, blake3_keyed, blake3_derive_key,
    BLOCK_SIZE, CHUNK_SIZE, OUTPUT_SIZE, KEY_LEN,
};

// Băm không khóa một lần.
let h: [Byte; 32] = blake3(b"hello world");

// Băm có khóa (chế độ MAC) — thay thế HMAC-BLAKE2.
let mac: [Byte; 32] = blake3_keyed(&key32, b"message");

// KDF ràng buộc ngữ cảnh — các khóa con độc lập cho mỗi thẻ sử dụng.
let subkey: [Byte; 32] = blake3_derive_key(
    &"my-app v1 token-signing".into(),
    &master_key,
);

// Truyền phát.
let mut s = Blake3.new();
s.update(chunk_a);
s.update(chunk_b);
let h: [Byte; 32] = s.finalize();

// XOF — đầu ra độ dài tùy ý.
let mut s = Blake3.new();
s.update(seed);
let mut output: [Byte; 1024] = [0; 1024];
s.finalize_xof(&mut output);
```

### Ba chế độ — tách biệt miền {#three-modes-domain-separation}

Ba chế độ dùng chung một hàm nén duy nhất và chỉ khác nhau ở **byte cờ** được trộn vào IV:

| Chế độ | Hàm tạo | Cờ miền | Trường hợp sử dụng |
|---|---|---|---|
| băm không khóa | `Blake3.new()` | (không có) | định địa chỉ theo nội dung, giá trị băm tổng quát |
| băm có khóa | `Blake3.new_keyed(&key32)` | `KEYED_HASH` | MAC; thay thế HMAC-BLAKE2 |
| derive_key | `Blake3.new_derive_key(&context_text)` | `DERIVE_KEY_*` | KDF; thay thế HKDF cho các lược đồ gắn chặt BLAKE3 |

Sự tách biệt bằng byte cờ bảo đảm rằng `blake3(x) ≠ blake3_keyed(k, x) ≠ blake3_derive_key(ctx, x)` với mọi đầu vào — việc dùng sai chế độ cho một khóa cho trước có thể bị phát hiện về mặt cấu trúc.

### Cấu trúc cây {#tree-structure}

Đầu vào được chia thành các **đoạn (chunk)** 1024-byte. Mỗi đoạn xử lý 16 khối × 64 byte qua hàm nén và tạo ra một chunk-CV (giá trị xâu chuỗi) 32 byte. Các chunk-CV liền kề được gộp theo cặp thông qua lời gọi **nén cha** thành một parent-CV; cây được cân bằng theo bố cục chuẩn tắc kiểu Bao. `finalize` đi dọc cạnh phải để tạo ra giá trị băm gốc 32 byte (hoặc, ở chế độ XOF, một luồng dài vô hạn).

Các cây này *có thể song song hóa*: các đoạn độc lập nén song song với nhau, và lượt gộp là một phép gập lôgarit.

### Cài đặt {#backend-dispatch}

`core.hash.crypto.blake3` sử dụng một cài đặt Verum thuần túy duy nhất (`compress`) cho nén khối, xâu chuỗi đoạn, gộp nút cha và trích xuất đầu ra XOF. Nó không điều phối tới các nội tại `verum.crypto.blake3_*` hay các thư viện C/SIMD bên ngoài.

Toàn bộ cây BLAKE3 và hàm nén bảy vòng thực thi tuần tự bằng số học `UInt32` thời gian hằng số, vì vậy cùng một mã Verum thuần túy chạy dưới cả trình thông dịch VBC lẫn backend AOT gốc.

### Hằng số {#constants}

```verum
core.hash.crypto.blake3.BLOCK_SIZE   // 64
core.hash.crypto.blake3.CHUNK_SIZE   // 1024
core.hash.crypto.blake3.OUTPUT_SIZE  // 32
core.hash.crypto.blake3.KEY_LEN      // 32
```

### Thời gian hằng số / kênh phụ {#constant-time-side-channels}

Hàm nén của BLAKE3 theo thiết kế không chứa các nhánh rẽ hay truy cập bộ nhớ phụ thuộc dữ liệu bí mật (toàn bộ là phép trộn số học trên UInt32). Cài đặt tôn trọng tính chất này; hãy ghép cặp điểm *so sánh đầu ra* với `core.subtle.constant_time_eq` khi dùng BLAKE3 làm MAC (`keyed_hash`).

### Tham khảo {#reference}

* Đặc tả BLAKE3, "BLAKE3: one function, fast everywhere", O'Connor / Aumasson / Neves / Wilcox-O'Hearn, 2020-01-09. [github.com/BLAKE3-team/BLAKE3-specs](https://github.com/BLAKE3-team/BLAKE3-specs/blob/master/blake3.pdf)
* Bản thảo IETF draft-aumasson-blake3-01 (thông tin tham khảo).

## Hiệu năng {#performance}

SHA-2, SHA-3/SHAKE và BLAKE3 thực thi thông qua các cài đặt Verum thuần túy của chúng mà không cần thư viện C hay thư viện mật mã phần cứng bên ngoài. Thông lượng tham chiếu Verum thuần túy tiêu biểu:

| Nền tảng | SHA-256 | SHA-384/512 |
|---|---|---|
| x86_64 (Zen 4, 4.5 GHz) | ~300 MB/s | ~200 MB/s |
| ARM Neoverse N1 | ~200 MB/s | ~150 MB/s |

Dùng `update` truyền phát cho các đầu vào không nằm gọn thoải mái trong bộ nhớ; hàm tiện ích `digest` một lần không cấp phát thêm bộ đệm nào ngoài lát cắt đầu vào.

## Ghi chú về kênh phụ {#side-channel-notes}

- **An toàn định thời.** Cài đặt tham chiếu không rẽ nhánh trên các byte đầu vào: vòng lặp có số vòng cố định, và không có phép tra bảng nào được đánh chỉ mục bởi dữ liệu bí mật (tất cả đều là thao tác bit và truy cập H[] / K[] theo chỉ mục cố định).

- **Mở rộng độ dài (Length-extension).** SHA-256 và SHA-512 là các hàm băm Merkle-Damgård và do đó dễ bị tấn công mở rộng độ dài nếu dùng trực tiếp làm MAC có khóa (`hash(key || message)`). Đây KHÔNG phải khiếm khuyết của hàm băm — đó là lỗi thiết kế giao thức. Để xác thực, hãy luôn dùng [`core.mac.hmac`](/vi/docs/stdlib/mac) vốn được thiết kế để kháng tấn công mở rộng độ dài.

- **Kháng va chạm.** SHA-256 vẫn kháng va chạm về mặt mật mã học; các cuộc tấn công tiền ảnh và tiền ảnh thứ hai công khai vẫn nằm ngoài tầm với. SHA-1 đã bị ngừng khuyến nghị cho chữ ký nhưng vẫn có sẵn trong `core.hash.legacy.sha1` cho các giao thức bắt buộc phải dùng nó (Git SHA-1, HMAC-SHA1 cũ trong TOTP, v.v.).

## Liên hệ với các mô-đun khác {#relation-to-other-modules}

- [`core.mac.hmac`](/vi/docs/stdlib/mac) dùng SHA-2 làm hàm nén của nó.
- [`core.security.kdf.hkdf`](/vi/docs/stdlib/security/kdf) xây dựng trên HMAC-SHA-{256, 384, 512}.
- [`core.net.tls`](/vi/docs/stdlib/net/tls/) dùng SHA-256/SHA-384 trong lịch trình khóa TLS 1.3 và hàm băm bản ghi phiên (transcript hash).

## Bố cục tệp {#file-layout}

| Tệp | Vai trò |
|---|---|
| `core/hash/checksum/crc32.vr` | CRC-32 / IEEE 802.3 — tổng kiểm phi mật mã |
| `core/hash/checksum/crc32c.vr` | CRC-32C / Castagnoli — tổng kiểm phi mật mã |
| `core/hash/fast/fnv.vr` | FNV-1 và FNV-1a (32-bit và 64-bit) — hàm băm phi mật mã nhanh |
| `core/hash/fast/murmur3.vr` | MurmurHash3 (32-bit và 128-bit) — hàm băm phi mật mã nhanh |
| `core/hash/fast/xxhash.vr` | XXH64 — hàm băm phi mật mã nhanh |
| `core/hash/crypto/sha256.vr` | SHA-256 (FIPS 180-4) |
| `core/hash/crypto/sha384.vr` | SHA-384 (FIPS 180-4, dùng chung `sha512.compress_block`) |
| `core/hash/crypto/sha512.vr` | SHA-512 (FIPS 180-4, phơi bày `compress_block`) |
| `core/hash/crypto/sha3.vr` | SHA3-256, SHA3-512, SHAKE128, SHAKE256 (FIPS 202 Keccak-f[1600]) |
| `core/hash/crypto/blake3.vr` | BLAKE3 (giá trị băm không khóa, MAC có khóa, KDF, XOF) |
| `core/hash/legacy/sha1.vr` | SHA-1 (chỉ tương thích dây truyền cũ) |

Các bao gói mô-đun nằm tại `core/hash/mod.vr` và `core/hash/{checksum,fast,crypto,legacy}/mod.vr`.

## `crc32` — tổng kiểm phi mật mã {#crc32-non-cryptographic-checksum}

Được đóng gói cùng họ SHA-2 vì đây là một giá trị băm hướng byte, nhưng **đây không phải là một hàm băm mật mã** — kẻ đối địch có thể dễ dàng tái tạo bất kỳ tổng kiểm mục tiêu nào. Hãy dùng SHA-256 hoặc HMAC khi phép kiểm tra toàn vẹn phải chống giả mạo.

```verum
mount core.hash.checksum.crc32.{Crc32, crc32, crc32_continue};

// một lần
let digest: UInt32 = crc32(b"hello world");

// truyền phát
let mut h = Crc32.new();
h.update(chunk1);
h.update(chunk2);
let digest: UInt32 = h.finalize();
```

Đa thức IEEE 802.3 / RFC 1952 (gzip) chuẩn 0xEDB88320 với đầu vào phản chiếu, đầu ra phản chiếu, tiền XOR `0xFFFFFFFF` và hậu XOR `0xFFFFFFFF`. Khớp với `crc32` của zlib, CLI `crc32`, `binascii.crc32` của Python và `crc32fast.hash` của Rust.

## `crc32c` — đa thức Castagnoli {#crc32c-castagnoli-polynomial}

```verum
mount core.hash.checksum.crc32c.{Crc32c, crc32c};
let digest: UInt32 = crc32c(b"123456789");   // 0xE3069283 (RFC 3720)
```

Đa thức phản chiếu `0x82F63B78` (Castagnoli). Đặc tính phát hiện lỗi tốt hơn CRC-32/IEEE trên các tải trọng 27..127 bit (Koopman & Chakravarty 2004). Được dùng bởi SCTP (RFC 4960 §6.8), giá trị kiểm tra dữ liệu iSCSI (RFC 7143 §10.4.3), các hệ thống tệp ext4/btrfs/f2fs/XFS, tổng kiểm đối tượng Google Cloud Storage. Các lệnh phần cứng SSE4.2 / ARMv8 CRC32C có thể tăng tốc ~10× đằng sau một nội tại tiếp nối.

## `xxhash` — hàm băm nhanh phi mật mã XXH64 {#xxhash-xxh64-fast-non-crypto-hash}

```verum
mount core.hash.fast.xxhash.{XxHash64, xxh64};

let h: UInt64 = xxh64(data, seed);

let mut hasher = XxHash64.new(seed);
hasher.update(chunk1);
hasher.update(chunk2);
let h: UInt64 = hasher.finalize();
```

XXH64 của Yann Collet. Nhà vô địch tốc độ phi mật mã: ~3 GB/s bằng Verum thuần túy (bộ tích lũy song song 4 làn cho đầu vào ≥ 32 byte; seed + PRIME64_5 cho đầu vào nhỏ hơn; 3 vòng avalanche cuối). Đầu ra truyền phát luôn bằng đầu ra một lần — đường dẫn `update` / `finalize` đệm phần đuôi theo cách giống hệt.

Được dùng bởi kiểm tra toàn vẹn tệp blob của Facebook RocksDB, tổng kiểm nội dung định dạng khung LZ4, băm cột phân tích ClickHouse, Redis rax, Ceph. **Không** phải mật mã — các đầu vào đối kháng dễ dàng gây va chạm.

## `murmur3` — MurmurHash3 (32-bit + 128-bit) {#murmur3-murmurhash3-32-bit-128-bit}

```verum
mount core.hash.fast.murmur3.{murmur3_32, murmur3_128, Murmur3Hash128};

let h32: UInt32 = murmur3_32(key_bytes, seed);

let h128: Murmur3Hash128 = murmur3_128(key_bytes, seed);
// { high: UInt64, low: UInt64 }
```

Austin Appleby 2011. Tương thích dây truyền với Cassandra Murmur3Partitioner, `Hashing.murmur3_*` của Guava, phân vùng Apache Spark, Apache Commons Codec, `fastmurmur3` của Rust. Hai biến thể — 32-bit cho bảng băm, 128-bit (biến thể x64) khi va chạm ngày sinh ở quy mô lớn trở nên đáng kể.

Cùng lưu ý "không phải mật mã" như XXH64 — chỉ dùng cho khóa phân vùng, dấu vân tay BloomFilter và dấu vân tay khử trùng lặp. Hãy dùng SHA-256 hoặc HMAC trước các ngang hàng không đáng tin cậy.

## `fnv` — FNV-1 và FNV-1a (32-bit + 64-bit) {#fnv-fnv-1-and-fnv-1a-32-bit-64-bit}

```verum
mount core.hash.fast.fnv.{fnv1_32, fnv1a_32, fnv1_64, fnv1a_64};

let h32: UInt32 = fnv1a_32(b"short-key");
let h64: UInt64 = fnv1a_64(b"short-key");
```

Các hàm băm phi mật mã Fowler–Noll–Vo không có bảng tra cứu và chi phí khởi động tối thiểu, phù hợp cho khóa ngắn và đích gọn nhẹ. Hãy ưu tiên `fnv1a_*` (XOR-rồi-nhân) thay vì `fnv1_*` trừ khi một định dạng dây truyền yêu cầu cụ thể FNV-1.

## Tài liệu tham khảo {#references}

- [FIPS PUB 180-4](https://doi.org/10.6028/NIST.FIPS.180-4) — Chuẩn Băm An toàn (Secure Hash Standard)
- [RFC 6234](https://datatracker.ietf.org/doc/html/rfc6234) — SHA-2 tham khảo thông tin
- [Các vectơ kiểm thử NIST CAVP](https://csrc.nist.gov/projects/cryptographic-algorithm-validation-program)
