---
sidebar_position: 9
title: "random — an toàn so với tất định"
description: "Entropy hệ điều hành an toàn mật mã (core.random.secure) được tách biệt theo đường dẫn mount khỏi các bộ sinh số giả ngẫu nhiên có thể tái lập và các phân phối xác suất (core.random.deterministic)."
status: partial
status_detail: "Các hàm trợ giúp CSPRNG hệ điều hành (core.random.secure) cùng các PRNG tất định, phân phối, hoán vị và xáo trộn (core.random.deterministic) được bao phủ dưới trình thông dịch trên core-tests/random/{secure,deterministic} và core-tests/math/random; tính tương đương AOT gốc đa nền tảng vẫn đang được theo dõi."
locale: "vi"
canonicalId: "stdlib/random"
canonicalSha256: "d6d69da4984687ba"
slug: "/vi/docs/stdlib/random"
---

# `core.random` — Tính ngẫu nhiên mật mã và tất định {#core-random-cryptographic-and-deterministic-randomness}

`core.random` nằm ở **Ring 1.5 (byte-primitive)** và chủ ý chia tính ngẫu nhiên thành hai mô-đun con mà **không xuất lại tại gốc**, buộc mọi bên gọi phải khai báo rõ bảo đảm bảo mật ngay tại dòng `mount`:

## Lựa chọn mô-đun ngẫu nhiên {#choosing-a-randomness-module}

| Mô-đun | Bảo đảm | Gieo hạt / tái lập | Chế độ lỗi | Dùng cho |
| --- | --- | --- | --- | --- |
| `core.random.secure` | Không thể đoán trước đối với kẻ địch quan sát bất kỳ lượng đầu ra trước đó nào (CSPRNG của hệ điều hành). | Không | Đóng khi lỗi (fail-closed): tiến trình chấm dứt nếu entropy hệ điều hành thất bại (không bao giờ lùi về PRNG). | Khóa, nonce, IV, salt, token phiên, làm mù chia sẻ khóa, token đặt lại mật khẩu. |
| `core.random.deterministic` | Tái lập chính xác luồng từ một hạt giống `UInt64` tường minh; các khóa chia tách hàm cho tác vụ song song. | Có | Tính toán thuần túy (khẳng định khi tham số phân phối không hợp lệ). | Mô phỏng Monte Carlo, kiểm thử thuộc tính, trò chơi, xáo trộn, lấy mẫu số học tái lập. |

:::warning{title="Quy tắc lựa chọn"}
Nếu kẻ địch không được phép dự đoán đầu ra, hãy dùng `core.random.secure`. Nếu một lượt chạy phải tái lập được từ một hạt giống, hãy dùng `core.random.deterministic`. Chỉ cần quan sát một vài đầu ra từ `XorShift128` hoặc `PCG` là có thể lộ trạng thái nội bộ của chúng — tuyệt đối không dùng `core.random.deterministic` cho khóa, nonce, salt hay token.
:::

## Bắt đầu nhanh {#quick-start}

Lấy các số nguyên không thể đoán trước từ CSPRNG của hệ điều hành thông qua `core.random.secure`, và xây dựng các luồng gieo hạt có thể tái lập hoặc các luồng con PCG độc lập thông qua `core.random.deterministic`:

```verum
mount core.random.secure.secure_range;
mount core.random.deterministic.{RandomKey, Rng, PCG};

fn main() {
    // Unpredictable draw from the OS CSPRNG (for tokens, nonces, salts)
    let token_slot = secure_range(1000_u64);
    assert(token_slot < 1000_u64);

    // Reproducible seeded stream via Rng (splits an internal RandomKey)
    let mut r1 = Rng.new(42_u64);
    let mut r2 = Rng.new(42_u64);
    assert_eq(r1.uniform_int(1000_u64), r2.uniform_int(1000_u64));

    // Splittable functional keys + independent PCG streams from one seed
    let (k1, k2) = RandomKey.new(7_u64).split();
    let mut s1 = PCG.new(7_u64, 1_u64);
    let mut s2 = PCG.new(7_u64, 2_u64);
    assert(s1.next_u64() != s2.next_u64());
    let _ = (k1, k2);
}
```

## `core.random.secure` — CSPRNG của hệ điều hành {#core-random-secure-operating-system-csprng}

`core.random.secure` điền các bộ đệm byte trực tiếp từ CSPRNG nền tảng thông qua `@intrinsic("random_u64")` (và các thao tác VBC thời gian chạy `RandomU64` / `RandomFloat`):

- **Linux:** gọi hệ thống `getrandom(2)` trực tiếp và thử lại khi gặp `EINTR` (không dùng libc).
- **macOS:** `getentropy(3)` thông qua `libSystem`.
- **Windows:** `BCryptGenRandom` (trình thông dịch) / `ProcessPrng` (native AOT).
- **Các đích không hỗ trợ:** hủy tiến trình ngay lập tức (không có phương án dự phòng gieo hạt theo đồng hồ hoặc trong không gian người dùng).

Mã thời gian chạy cấp thấp cần một lượt lấy lát cắt byte có thể lỗi sẽ dùng `core.sys.common.random_bytes(buf: &mut [Byte]) -> Result<(), OSError>`.

### Tham chiếu API an toàn {#secure-api-reference}

| Hàm | Chữ ký | Hành vi |
| --- | --- | --- |
| `fill_secure` | `fn fill_secure(buf: &mut List<Byte>)` | Ghi đè tại chỗ toàn bộ `buf.len()` byte bằng các byte CSPRNG mới từ hệ điều hành. Danh sách có độ dài bằng không là một lệnh rỗng (hãy dùng `List.from_elem(0_u8, n)`, không chỉ dùng `List.with_capacity(n)`). |
| `fill_secure_array` | `fn fill_secure_array<const N: Int>(buf: &mut [Byte; N])` | Ghi đè một mảng byte kích thước cố định cấp phát trên ngăn xếp bằng `buf.len()` byte CSPRNG. |
| `fill_secure_slice` | `fn fill_secure_slice(buf: &mut [Byte])` | Ghi đè tại chỗ bất kỳ lát cắt byte khả biến (hoặc lát cắt con) nào bằng các byte CSPRNG mới từ hệ điều hành. |
| `secure_random_bytes` | `fn secure_random_bytes(n: Int) -> List<Byte>` | Cấp phát và trả về một `List<Byte>` mới gồm `n` byte CSPRNG (trả về `List` rỗng khi `n <= 0`). |
| `secure_u64` / `secure_u32` | `fn secure_u64() -> UInt64` / `fn secure_u32() -> UInt32` | Lấy một số nguyên không dấu an toàn mật mã từ CSPRNG của hệ điều hành. |
| `secure_range` | `fn secure_range(bound: UInt64) -> UInt64` | Lấy một số nguyên an toàn mật mã, không thiên lệch phân bố đều trong `[0, bound)` qua lấy mẫu loại bỏ (trả về `0_u64` nếu `bound <= 1_u64`). |

Các API mật mã bậc cao (`X25519.generate_secret_key()`, `ml_kem_keygen`, `ml_dsa_sign`) tự lấy từ CSPRNG ở bên trong; hãy gọi trực tiếp `core.random.secure` khi tự tạo nonce, salt hoặc token tùy chỉnh:

```verum
mount core.collections.List;
mount core.random.secure.{fill_secure, fill_secure_array, secure_random_bytes};

fn mint_aead_nonce() -> [Byte; 12] {
    let mut nonce: [Byte; 12] = [0_u8; 12];
    fill_secure_array<12>(&mut nonce);
    nonce
}

fn mint_session_material() -> (List<Byte>, List<Byte>) {
    let mut key_buf: List<Byte> = List.from_elem(0_u8, 32);
    fill_secure(&mut key_buf);
    let salt: List<Byte> = secure_random_bytes(16);
    (key_buf, salt)
}
```

### Đảm bảo về runtime, entropy phần cứng và mã hóa đường truyền {#runtime-hardware-entropy-and-wire-encoding-guarantees}

- **CSPRNG hệ điều hành hậu thuẫn bởi phần cứng:** Các CSPRNG nền tảng gieo lại hạt giống từ các nguồn entropy phần cứng (RDRAND trên x86, lệnh entropy trên ARM và các nhóm ngắt hệ điều hành) và thỏa mãn các yêu cầu NIST SP 800-90B.
- **Lấy mẫu số thực đều chuẩn IEEE 754:** Các lượt lấy `RandomFloat` lúc chạy tính `(bits >> 11) * 2^-53` từ 53 bit mật mã để mọi giá trị nhị phân biểu diễn được trong `[0.0, 1.0)` đều phân bố đều và phép làm tròn không bao giờ tạo ra `1.0`. Các lượt lấy chia tỷ lệ theo khoảng xác thực cận số trên cả trình thông dịch lẫn hạ tầng native AOT.
- **Hợp đồng đóng khi lỗi:** Nếu không thể lấy entropy từ hệ điều hành, thời gian chạy sẽ chấm dứt tiến trình thay vì trả về các byte khuyết thiếu hoặc yếu.
- **Phong bì đường truyền VBC thoát bằng `0xFF`:** `RandomU64` và `RandomFloat` mã hóa bên trong phong bì mã lệnh mở rộng thoát bằng `0xFF` có tiền tố độ dài, từ chối các byte toán hạng dư thừa và các mã lệnh cũ không thoát trước khi thực thi.

## `core.random.deterministic` — Các PRNG tái lập và phân phối {#core-random-deterministic-reproducible-prngs-and-distributions}

`core.random.deterministic` được viết bằng Verum thuần túy và hỗ trợ hai phong cách:

1. **Khóa chia tách hàm (`RandomKey`)** — các khóa 128-bit kiểu JAX chia tách thành các khóa con độc lập để lấy mẫu song song tất định mà không cần trạng thái khả biến dùng chung.
2. **Bộ sinh có trạng thái mệnh lệnh (`XorShift128`, `PCG`, `Rng`)** — các bộ sinh khả biến cho các vòng lặp tuần tự.

*(Ở bên trong, `RandomKey` và `XorShift128` sử dụng một hàm trộn SplitMix64 riêng tư để mở rộng hạt giống và chia tách khóa; SplitMix64 là một hàm trợ giúp nội bộ và không phải kiểu công khai.)*

### Bộ sinh và khóa {#generators-and-keys}

#### `RandomKey` (khóa 128-bit hàm thuần túy) {#randomkey-functional-128-bit-key}

| Phương thức | Chữ ký | Mô tả |
| --- | --- | --- |
| `RandomKey.new` | `fn new(seed: UInt64) -> Self` | Mở rộng hạt giống 64-bit thành một `RandomKey` 128-bit. |
| `split` | `fn split(self) -> (RandomKey, RandomKey)` | Chia tách thành hai khóa con độc lập. Luôn chia tách trước khi lấy mẫu; không bao giờ truyền cùng một khóa cho hai lượt lấy. |
| `split_n` | `fn split_n(self, n: USize) -> List<RandomKey>` | Tạo `n` khóa con độc lập (cho các worker song song hoặc mẫu vector hóa). |
| `fold_in` | `fn fold_in(self, data: UInt64) -> RandomKey` | Trộn tất định một chỉ số bước hoặc ID worker thành một khóa con mới. |

#### `XorShift128` (XorShift128+ có trạng thái, chu kỳ $2^{128} - 1$) {#xorshift128-stateful-xorshift128-period-2-128-1}

| Phương thức | Chữ ký | Mô tả |
| --- | --- | --- |
| `XorShift128.new` | `fn new(seed: UInt64) -> Self` | Khởi tạo trạng thái từ một hạt giống 64-bit. |
| `next_u64` | `fn next_u64(&mut self) -> UInt64` | Từ không dấu 64-bit tiếp theo. |
| `next_f64` | `fn next_f64(&mut self) -> Float` | `Float` đều trong `[0.0, 1.0)` (53 bit). |
| `next_f32` | `fn next_f32(&mut self) -> Float32` | `Float32` đều trong `[0.0, 1.0)` (24 bit). |
| `next_bounded` | `fn next_bounded(&mut self, bound: UInt64) -> UInt64` | Số nguyên lấy mẫu loại bỏ không thiên lệch trong `[0, bound)` (trả về `0` nếu `bound == 0`). |
| `next_bool` | `fn next_bool(&mut self) -> Bool` | `Bool` đều từ bit cao nhất. |

#### `PCG` (PCG-XSH-RR 32/64 với các luồng độc lập) {#pcg-pcg-xsh-rr-32-64-with-independent-streams}

| Phương thức | Chữ ký | Mô tả |
| --- | --- | --- |
| `PCG.new` | `fn new(seed: UInt64, stream: UInt64) -> Self` | Khởi tạo một luồng PCG (`inc = (stream << 1) \| 1`). Các `stream` ID phân biệt tạo ra các chuỗi độc lập về mặt thống kê ngay cả với cùng một `seed`. |
| `next_u32` | `fn next_u32(&mut self) -> UInt32` | Đầu ra hoán vị 32-bit tiếp theo. |
| `next_u64` | `fn next_u64(&mut self) -> UInt64` | Từ 64-bit ghép từ hai lượt gọi `next_u32()`. |
| `next_f64` | `fn next_f64(&mut self) -> Float` | `Float` đều trong `[0.0, 1.0)`. |

#### `Rng` (lớp bọc mệnh lệnh trên `RandomKey`) {#rng-imperative-wrapper-over-randomkey}

`Rng` bọc một `RandomKey` và tự động chia tách nó ở mỗi lượt lấy mẫu:

- Hàm tạo: `Rng.new(seed: UInt64) -> Self`, `Rng.from_key(key: RandomKey) -> Self`, `next_key(&mut self) -> RandomKey`.
- Phương thức lấy mẫu: `uniform_01(&mut self) -> Float`, `uniform(&mut self, low: Float, high: Float) -> Float`, `normal_01(&mut self) -> Float`, `normal(&mut self, mean: Float, std: Float) -> Float`, `exponential(&mut self, rate: Float) -> Float`, `bernoulli(&mut self, p: Float) -> Bool`, `uniform_int(&mut self, bound: UInt64) -> UInt64`, `permutation(&mut self, n: USize) -> List<USize>`, `shuffle<T: Copy>(&mut self, v: &mut List<T>)`.

### Phân phối xác suất {#probability-distributions}

Cả 17 hàm lấy mẫu phân phối hàm đều tiêu thụ một `RandomKey`:

| Hàm | Chữ ký | Phân phối & ghi chú |
| --- | --- | --- |
| `uniform_01` | `fn uniform_01(key: RandomKey) -> Float` | Đều liên tục trên `[0.0, 1.0)`. |
| `uniform` | `fn uniform(key: RandomKey, low: Float, high: Float) -> Float` | Đều liên tục trên `[low, high)`. |
| `uniform_int` | `fn uniform_int(key: RandomKey, bound: UInt64) -> UInt64` | Đều rời rạc trên `[0, bound)` qua lấy mẫu loại bỏ. |
| `uniform_int_range` | `fn uniform_int_range(key: RandomKey, low: Int, high: Int) -> Int` | Đều rời rạc trên `[low, high)`. |
| `normal_01` | `fn normal_01(key: RandomKey) -> Float` | Chuẩn tắc $\mathcal{N}(0, 1)$ qua biến đổi Box-Muller. |
| `normal` | `fn normal(key: RandomKey, mean: Float, std: Float) -> Float` | Chuẩn $\mathcal{N}(\text{mean}, \text{std}^2)$. |
| `truncated_normal` | `fn truncated_normal(key: RandomKey, mean: Float, std: Float, low: Float, high: Float, max_attempts: USize) -> Float` | Chuẩn lấy mẫu loại bỏ trên `[low, high]`; kẹp lượt lấy cuối sau `max_attempts`. |
| `exponential` | `fn exponential(key: RandomKey, rate: Float) -> Float` | Lũy thừa với tốc độ $\lambda$ (kỳ vọng $1/\lambda$). |
| `bernoulli` | `fn bernoulli(key: RandomKey, p: Float) -> Bool` | Một phép thử trả về `true` với xác suất `p`. |
| `bernoulli_vec` | `fn bernoulli_vec(key: RandomKey, n: USize, p: Float) -> List<Bool>` | `n` phép thử Bernoulli độc lập. |
| `geometric` | `fn geometric(key: RandomKey, p: Float) -> UInt64` | Số lần thất bại trước thành công đầu tiên; khẳng định `0.0 < p && p <= 1.0` (trả về `0` khi `p == 1.0`). |
| `poisson` | `fn poisson(key: RandomKey, lambda: Float) -> UInt64` | Poisson($\lambda$); thuật toán Knuth cho $\lambda < 30$, loại bỏ chuẩn cho $\lambda \ge 30$; khẳng định `lambda >= 0.0`. |
| `gamma_sample` | `fn gamma_sample(key: RandomKey, shape: Float, rate: Float) -> Float` | Gamma($\alpha, \beta$) qua Ahrens-Dieter ($\alpha < 1$) và Marsaglia-Tsang ($\alpha \ge 1$); khẳng định `shape > 0.0 && rate > 0.0`. Đặt tên `gamma_sample` để tránh xung đột với `core.math.special.gamma`. |
| `beta_sample` | `fn beta_sample(key: RandomKey, alpha: Float, beta_param: Float) -> Float` | Beta($\alpha, \beta$) trên `[0, 1]` từ hai mẫu gamma độc lập. |
| `chi_squared` | `fn chi_squared(key: RandomKey, k: Float) -> Float` | $\chi^2(k)$ qua `gamma_sample(key, k / 2.0, 0.5)`. |
| `student_t` | `fn student_t(key: RandomKey, nu: Float) -> Float` | $t$-Student với $\nu$ bậc tự do. |
| `cauchy` | `fn cauchy(key: RandomKey, location: Float, scale: Float) -> Float` | Cauchy($x_0, \gamma$) qua hàm phân phối tích lũy nghịch đảo. |

### Xáo trộn, hoán vị và lấy mẫu {#shuffling-permutations-and-sampling}

| Hàm | Chữ ký | Hành vi |
| --- | --- | --- |
| `permutation` | `fn permutation(key: RandomKey, n: USize) -> List<USize>` | Hoán vị Fisher-Yates đều của `0..n`. |
| `shuffle_vec` | `fn shuffle_vec<T: Copy>(key: RandomKey, v: &mut List<T>)` | Xáo trộn Fisher-Yates tại chỗ. |
| `choice` | `fn choice<T: Copy>(key: RandomKey, v: &List<T>) -> T` | Một phần tử đều từ `v`. |
| `choice_with_replacement` | `fn choice_with_replacement<T: Copy>(key: RandomKey, v: &List<T>, n: USize) -> List<T>` | `n` mẫu độc lập có hoàn lại. |
| `choice_without_replacement` | `fn choice_without_replacement<T: Copy>(key: RandomKey, v: &List<T>, n: USize) -> List<T>` | `n` mẫu phân biệt qua `permutation`; khẳng định `n <= v.len()`. |

### Ví dụ Monte Carlo có thể tái lập {#reproducible-monte-carlo-example}

Sử dụng `RandomKey.fold_in` cấp cho mỗi phép thử một khóa con độc lập bất kể thứ tự thực thi hay tính song song:

```verum
mount core.random.deterministic.{RandomKey, normal, uniform_01};

fn estimate_pi(seed: UInt64, trials: Int) -> Float {
    let base = RandomKey.new(seed);
    let mut inside = 0;
    let mut i = 0;
    while i < trials {
        let trial_key = base.fold_in(i as UInt64);
        let (kx, ky) = trial_key.split();
        let x = uniform_01(kx);
        let y = uniform_01(ky);
        if x * x + y * y <= 1.0 {
            inside = inside + 1;
        }
        i = i + 1;
    }
    4.0 * (inside as Float) / (trials as Float)
}

fn main() {
    let a = estimate_pi(42_u64, 10_000);
    let b = estimate_pi(42_u64, 10_000);
    assert_eq(a, b);  // giống hệt từng bit qua các lần chạy

    let (k1, k2) = RandomKey.new(7_u64).split();
    let sample_1 = normal(k1, 100.0, 15.0);
    let sample_2 = normal(k2, 100.0, 15.0);
    assert(sample_1 != sample_2);
}
```

:::caution{title="Không bao giờ tái sử dụng một RandomKey"}
Các giá trị `RandomKey` là các hạt giống tất định, không phải con trỏ khả biến. Truyền cùng một khóa cho hai lượt lấy (`uniform_01(key)` và `uniform_01(key)`) sẽ tạo ra các số giống hệt nhau; luôn dẫn xuất khóa con mới bằng `split()`, `split_n(n)` hoặc `fold_in(tag)`.
:::

### Xáo trộn với `PCG` đa luồng mệnh lệnh và `Rng` {#imperative-multi-stream-pcg-and-rng-shuffling}

Khi viết các vòng lặp tuần tự hoặc các luồng worker độc lập, hãy dùng `PCG` với các `stream` ID phân biệt hoặc `Rng` để tự động quản lý việc chia tách khóa:

```verum
mount core.random.deterministic.{PCG, Rng, choice_without_replacement, RandomKey};

fn imperative_sampling() {
    // Hai luồng PCG độc lập từ cùng một hạt giống.
    let mut stream_a = PCG.new(12345_u64, 1_u64);
    let mut stream_b = PCG.new(12345_u64, 2_u64);
    assert(stream_a.next_u64() != stream_b.next_u64());

    // Rng có trạng thái tự động chia tách RandomKey nội bộ ở mỗi lượt lấy.
    let mut rng = Rng.new(99_u64);
    let mut deck: List<Int> = [1, 2, 3, 4, 5, 6];
    rng.shuffle(&mut deck);

    let hand = choice_without_replacement(RandomKey.new(99_u64), &deck, 3);
    assert_eq(hand.len(), 3);
}
```

## Trạng thái {#status}

| Tệp | Trạng thái | Ghi chú |
| --- | --- | --- |
| `secure.vr` | **partial** | [core-tests/random/secure](https://github.com/verum-lang/verum/tree/main/core-tests/random/secure) — bao phủ `fill_secure`, `fill_secure_array`, `fill_secure_slice`, `secure_random_bytes`, `secure_u64`, `secure_u32` và `secure_range` không thiên lệch dưới trình thông dịch. |
| `deterministic.vr` | **partial** | [core-tests/random/deterministic](https://github.com/verum-lang/verum/tree/main/core-tests/random/deterministic) và [core-tests/math/random](https://github.com/verum-lang/verum/tree/main/core-tests/math/random) — bao phủ `RandomKey`, `XorShift128`, `PCG` đa luồng, `Rng`, tất cả các bộ lấy mẫu phân phối, hoán vị, xáo trộn và lấy mẫu dưới trình thông dịch. |

## Xem thêm {#see-also}

- [`core.id`](/vi/docs/stdlib/id) — các bộ sinh định danh UUID, ULID, NanoID và Snowflake.
- [`core.subtle`](/vi/docs/stdlib/subtle) — so sánh thời gian hằng và xóa sạch bí mật về 0.
- [`core.hash`](/vi/docs/stdlib/hash) — hàm băm mật mã và phi mật mã.
- [`core.math`](/vi/docs/stdlib/math) — các hàm sơ cấp, hằng số và lấy mẫu tensor.
