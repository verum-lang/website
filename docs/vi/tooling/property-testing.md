---
sidebar_position: 9
title: Kiểm thử dựa trên thuộc tính
description: "Tài liệu Verum: Kiểm thử dựa trên thuộc tính."
locale: "vi"
canonicalId: "tooling/property-testing"
canonicalSha256: "2f7b9043da9ce408"
slug: "/vi/docs/tooling/property-testing"
---

# Kiểm thử dựa trên thuộc tính {#property-based-testing}

Verum tích hợp sẵn khả năng kiểm thử dựa trên thuộc tính (property-based testing) như một tính năng hạng nhất. Đánh dấu một hàm với `@property`, cung cấp các tham số định kiểu, và bộ khung kiểm thử (harness) sẽ truyền cho hàm các đầu vào ngẫu nhiên — mặc định 256 lần (`[test].proptest_cases = 256`) — đồng thời thực hiện thu gọn tích hợp (integrated shrinking) khi thất bại. Không cần crate bên ngoài. Không cần mã mẫu `Arbitrary` rườm rà. Các kiểu tinh chỉnh (refinement types) đóng vai trò luôn là đặc tả bộ sinh: `Int{ it > 0 && it <= 100 }` tự động được sinh trong giới hạn mà không tốn thêm công sức.

:::tip{title="Mọi đoạn mã trên trang này đều vượt qua verum check"}
Các ví dụ trên trang này sử dụng các thuộc tính, bộ sinh và khẳng định được `verum check` và `verum test` hỗ trợ (`@property`, `@property(runs = N, seed = 0x…)`, các bộ sinh dựng sẵn, giới hạn `Int{…}` dẫn xuất từ kiểu tinh chỉnh, và các khẳng định từ `core.base.panic`). Bạn có thể sao chép bất kỳ ví dụ nào vào `tests/*.vr` để chạy trực tiếp.
:::

```verum
@property
fn addition_is_commutative(x: Int, y: Int) {
    assert_eq(x + y, y + x);
}
```

## Bắt đầu nhanh {#quick-start}

Kiểm chứng một thuộc tính đối hợp (`reverse(reverse(xs)) == xs`) trực tiếp trong
`fn main()` trước khi nâng cấp nó thành một kiểm thử `@property` ngẫu nhiên hóa
dưới `verum test`:

```verum
fn reverse_list(xs: &List<Int>) -> List<Int> {
    let mut out: List<Int> = List.new();
    let mut i = xs.len();
    while i > 0 {
        i -= 1;
        out.push(xs[i]);
    }
    out
}

fn main() {
    // Involution property: reverse(reverse(xs)) == xs
    let xs = List.from([1, 2, 3, 4, 5]);
    let twice = reverse_list(&reverse_list(&xs));
    assert_eq(twice.len(), xs.len());
    for i in 0..xs.len() {
        assert_eq(twice[i], xs[i]);
    }
    print(f"property-testing ok: len={twice.len()}");
}
```

## Một ví dụ hoạt động {#a-working-example}

```verum
// tests/arith.vr

@property
fn sign_is_preserved_on_doubling(x: Int{ it != 0 }) {
    let doubled = x * 2;
    assert((x < 0) == (doubled < 0));
}

@property(runs = 10_000)
fn bytes_round_trip(b: Int{ 0 <= it && it <= 255 }) {
    assert_eq(decode_byte(encode_byte(b)), b);
}

@property
fn title_case_idempotent(s: Text) {
    let t1 = title_case(&s);
    let t2 = title_case(&t1);
    assert_eq(t1, t2);
}
```

Khi chạy các kiểm thử này:

```text
$ verum test --interp
running 3 tests (tier=interpret, parallel=false)
test arith.sign_is_preserved_on_doubling ... ok (0.24ms)
test arith.bytes_round_trip              ... ok (1.83ms)
test arith.title_case_idempotent         ... ok (0.52ms)
test result: ok. 3 passed; 0 failed; 0 ignored
```

Thời gian `ok (N.NNms)` là tổng thời gian đồng hồ thực (wall-clock) tích lũy qua toàn bộ N lần lặp (không phải mỗi lần lặp), khớp với những gì bạn thấy từ một `@test` thông thường.

## Cách một thuộc tính được thực thi {#how-a-property-is-run}

Bộ khung kiểm thử phản chiếu (reflect) các kiểu AST của tham số hàm, chọn một bộ sinh cho từng tham số và điều khiển trình thông dịch VBC (mã byte Verum) ngay trong tiến trình:

```
@property discovered   →   read param types from AST
                       →   pick Generator per parameter
                       →   loop N times (default 256):
                             ├─  fresh SplitMix64 seed per iteration
                             ├─  sample each parameter independently
                             ├─  encode → VBC Value, call function
                             └─  catch Panic / AssertionFailed
                       →   on failure:
                             ├─  shrink (greedy, bounds-respecting)
                             ├─  print replay seed + minimal args
                             └─  record seed in target/test/pbt-regressions.json
```

Các kiểm thử thuộc tính luôn đi qua trình thông dịch Tầng 0, ngay cả khi truyền `--aot`. Việc tiêm đối số theo từng lần lặp đòi hỏi khởi tạo `Value` ngay trong tiến trình, điều mà các tệp nhị phân gốc không thể cung cấp nếu không khởi tạo lại toàn bộ tiến trình ở mỗi lần lặp — một chi phí phụ trội sẽ làm lu mờ tốc độ chuẩn mực mà PBT cần có.

## Các kiểu được hỗ trợ (bộ đăng ký bộ sinh) {#supported-types-generator-registry}

| Kiểu | Bộ sinh | Thiên lệch biên (Edge-case bias) |
|------|-----------|----------------|
| `Bool` | tung đồng xu công bằng | — |
| `Int`, `Int64`, `ISize` | thiên về độ lớn nhỏ, tăng theo cấp số nhân ra ngoài | `{0, 1, -1, MIN, MAX, 2, -2, 100, -100}` chiếm 15 % số lần |
| `Int8`, `Int16`, `Int32` (và `I8`, `I16`, `I32`) | phân bố đều trên toàn miền chính xác của độ rộng có dấu | — |
| `UInt8`/`Byte`, `UInt16`, `UInt32` (và `U8`, `U16`, `U32`) | phân bố đều trên toàn miền chính xác của độ rộng không dấu | — |
| `UInt64`, `U64`, `USize`, `Nat` | miền 64-bit có dấu không âm `[0, 2^63 - 1]` | — |
| `Int{ lo <= it && it <= hi }` (hoặc `> 0`, `< N`, v.v.) | phân bố đều trong giới hạn | — |
| `Float`, `F32`, `F64` | IEEE 754 f64 | `{±0, ±1, ±∞, NaN, MIN_POSITIVE, EPSILON, MAX, MIN}` chiếm 15 % số lần |
| `Text` | độ dài ∈ `[0..32]`, 80 % ASCII in được, 20 % ký tự đặc biệt (NUL, DEL, dấu kết hợp, CJK, emoji, Supplementary Plane) | chuỗi rỗng là đích thu gọn chi phí thấp |
| `Ordering` | phân bố đều trên `Less`, `Equal`, `Greater` | thu gọn về phía `Equal` |
| `Unit` / `()` | giá trị đơn vị `()` | — |
| `Maybe<T>` | `None` hoặc `Some(gen(T))` | thu gọn `Some(v)` về phía `None` và thu gọn bên trong |
| `Result<T, E>` | `Ok(gen(T))` hoặc `Err(gen(E))` | thu gọn tải dữ liệu bên trong |
| `List<T>` | độ dài ∈ `[0..8]` với các phần tử từ `gen(T)` | bỏ phần tử, chia đôi độ dài, thu gọn phần tử |
| `(T1, T2, …)` | bộ (tuple) từng phần tử từ bộ sinh của mỗi thành phần | thu gọn từng vị trí một cách độc lập |
| `&T`, `&mut T`, `&checked T`, `&unsafe T`, `Heap<T>`, `Shared<T>` | lớp bọc trong suốt quanh `gen(T)` | kế thừa hành vi thu gọn bên trong |

Các kiểu nằm ngoài bộ đăng ký này (chẳng hạn như các kiểu bản ghi do người dùng định nghĩa hoặc kiểu tổng tùy chỉnh) sẽ ghi lại cảnh báo và quay về giá trị đơn vị `()` thay vì tự tổng hợp các trường cấu trúc.

## Bộ sinh dẫn xuất từ kiểu tinh chỉnh {#refinement-driven-generators}

Các kiểu tinh chỉnh của Verum mô tả miền hợp lệ ở cấp độ kiểu. Bộ khung PBT đọc các vị từ đó và sinh dữ liệu hoàn toàn nằm trong giới hạn — không cần thêm chiến lược nào khác:

```verum
@property
fn tiny_positive(x: Int{ it > 0 && it <= 100 }) {
    // Mọi lời gọi đều nhận 1 ≤ x ≤ 100. Không ngoại lệ.
    assert(x * x >= 1);
}
```

Bên dưới, `extract_bounds` duyệt AST của vị từ và thu thập bất kỳ phép so sánh số nguyên đơn giản nào với biến ràng buộc ngầm định `it`. Các dạng được nhận diện:

| Dạng | Diễn giải |
|------|----------------|
| `it == N` | bằng chính xác — bộ sinh luôn phát ra `N` mọi lúc |
| `it < N`, `it <= N` | cận trên |
| `it > N`, `it >= N` | cận dưới |
| `N < it`, `N <= it`, `N > it`, `N >= it` | tương tự, đảo chiều |
| `P1 && P2 && …` | giao của các dạng trên |

Mọi thứ phức tạp hơn (biến ràng buộc khác `it`, lời gọi hàm, kiểu sigma) sẽ quay về bộ sinh không giới hạn cho kiểu cơ sở đó. Điều này là có chủ đích: bề mặt tinh chỉnh của Verum là tập cha của những gì bộ khung PBT có thể rời rạc hóa một cách hữu ích, và cơ chế dự phòng giữ cho hành vi luôn có thể dự đoán được.

## Thu gọn tích hợp (kiểu Hedgehog) {#integrated-shrinking-hedgehog-style}

Khi một thuộc tính thất bại, bộ khung thực hiện thu gọn tham lam để tìm phản ví dụ tối thiểu. Mỗi giá trị được sinh ra mang theo công thức thu gọn riêng, **bao gồm cả** các giới hạn mà nó được sinh ra dưới đó — vì vậy các bước thu gọn không bao giờ thoát ra ngoài miền tinh chỉnh:

- `Int { value, lo, hi }` thu gọn về phía 0 bằng cách chia đôi + các giá trị lân cận, nhưng bỏ qua bất kỳ ứng viên nào nằm ngoài `[lo, hi]`.
- `Text { value, max_len }` thu gọn bằng cách bỏ ký tự và chia đôi độ dài, tuân thủ `max_len`.
- `Float(x)` thu gọn về phía 0, rồi `trunc(x)`, rồi `x/2`.
- `Bool(true)` thu gọn về `false`; `false` là tối thiểu.
- `Ordering` thu gọn `Less` và `Greater` về `Equal`.
- `Maybe<T>`, `Result<T, E>`, `List<T>` và tuple thu gọn theo cấu trúc (ưu tiên `None` hoặc danh sách ngắn hơn) và thu gọn đệ quy các giá trị bên trong.

Bộ thu gọn duyệt từng vị trí đầu vào một cách độc lập, thử từng ứng viên và chấp nhận ứng viên đầu tiên vẫn gây lỗi. Khi một vị trí không thể thu gọn thêm được nữa, nó chuyển sang vị trí khác, tối đa một ngân sách cố định gồm 500 lần thử thu gọn cho mỗi thuộc tính thất bại.

Một ví dụ điển hình — một đồng nhất thức cố ý viết sai:

```verum
@property
fn bogus(x: Int) {
    assert_eq(x + 1, x);    // luôn sai với x != ∞
}
```

Lần chạy đầu tiên tạo ra:

```text
test bogus ... FAILED (4ms)

failures:

  --- bogus ---
  property failed after 1 iterations
    seed: 0x22e0bfe6f2e1b043
    original: (-6305485829015946)
    shrunk: (0) [1 shrink steps]
    error: AssertionFailed { message: "assertion failed", pc: 15 }
    replay: verum test --filter 'bogus' -Z test.property_seed=0x22e0bfe6f2e1b043
```

Bộ khung đã rút gọn một số nguyên khổng lồ bất kỳ về `0` — giá trị tối thiểu vẫn phá vỡ thuộc tính — chỉ trong một bước thu gọn duy nhất.

## Phát lại tất định & cơ sở dữ liệu hồi quy {#deterministic-replay-the-regression-db}

Mỗi hạt giống (seed) thất bại được ghi vào `target/test/pbt-regressions.json`:

```json
{
  "schema": "verum-pbt-regressions/v1",
  "entries": [
    {
      "test": "arith::bogus",
      "seed": "0x22e0bfe6f2e1b043",
      "first_seen": "2026-04-24T20:46:01.466413Z",
      "shrunk_input": "(0)"
    }
  ]
}
```

Trong mọi lần chạy `verum test` tiếp theo, các hạt giống này sẽ được **phát lại trước tiên** với `pinned_seed = true, runs = 1`. Ba hệ quả:

1. **Các lỗi xác suất một phần triệu trở thành vĩnh viễn.** Lần đầu tiên bộ chạy vấp phải một hạt giống xấu, nó được lưu cứng mãi mãi — hoặc cho đến khi bạn sửa lỗi.
2. **Các bản sửa tự động dọn dẹp.** Khi một hạt giống được phát lại nay đã vượt qua, lỗi mà nó bắt được đã biến mất. Mục tương ứng được xóa khỏi cơ sở dữ liệu ngay lập tức.
3. **Cơ sở dữ liệu an toàn để commit.** Tệp nhỏ gọn, dễ đọc với con người và ổn định qua các bản phát hành (`schema: verum-pbt-regressions/v1`).

Hãy commit cơ sở dữ liệu này. Trên một bản sao mã nguồn mới, CI của bạn sẽ chạy lại mọi hạt giống từng thất bại trong lịch sử trước khi ngẫu nhiên hóa — bộ kiểm thử *nhớ* được các lỗi trong quá khứ.

## Thuộc tính `@property` {#the-property-attribute}

Thuộc tính này nhận các đối số có tên:

```verum
@property(runs = 10_000, seed = 0x0123456789abcdef)
fn thorough(x: Int) { ... }
```

| Khóa | Kiểu | Mặc định | Ý nghĩa |
|-----|------|---------|---------|
| `runs` | `Int` | `256` | Số lần lặp dương. Ghi đè riêng cho thuộc tính đó (mặc định là `[test].proptest_cases`). |
| `seed` | `Int` | ngẫu nhiên | Ghim thực thi vào một hạt giống duy nhất. Khi đặt giá trị này, bộ khung chỉ thực hiện đúng một lần lặp, biến thuộc tính thành một `@test` với đầu vào cố định. Dùng để khóa hồi quy trên CI. |

Đặt `@ignore` lên một thuộc tính để bỏ qua giống như một `@test` thông thường:

```verum
@ignore(reason = "slow on CI")
@property(runs = 1_000_000)
fn exhaustive(x: Int) { ... }
```

## Công thức mẫu {#recipes}

### Khứ hồi mã hóa-giải mã {#encoder-decoder-round-trip}

```verum
@property
fn json_round_trip(v: Int) {
    let text = json.encode(v);
    let decoded = json.decode<Int>(&text).unwrap();
    assert_eq(decoded, v);
}
```

### Tính giao hoán, kết hợp, phần tử đơn vị {#commutativity-associativity-identities}

```verum
@property fn add_commutative(a: Int, b: Int) { assert_eq(a + b, b + a); }
@property fn add_associative(a: Int, b: Int, c: Int) { assert_eq((a + b) + c, a + (b + c)); }
@property fn add_identity(a: Int)                     { assert_eq(a + 0, a); }
```

### Đối chiếu với mô hình tham chiếu {#against-a-reference-model}

```verum
@property
fn my_sort_matches_stdlib(xs: List<Int>) {
    let mine = my_sort(&xs);
    let ref_ = xs.clone().sort();     // thư viện chuẩn — đáng tin cậy
    assert_eq(mine, ref_);
}
```

Phong cách *"kiểm thử mã của tôi đối chiếu với một mô hình"* phát hiện được những lỗi mà kiểm thử đơn vị bỏ sót — mô hình bao phủ đặc tả, bộ sinh bao phủ không gian đầu vào, và sự sai lệch chính là lỗi.

### Dữ liệu có chặn giới hạn {#bounded-data}

```verum
@property
fn buffer_fits(len: Int{ 0 <= it && it <= 8192 }) {
    let buf = alloc_buffer(len);
    assert_eq(buf.len(), len);
}
```

Bộ sinh theo giới hạn tinh chỉnh đảm bảo chúng ta chỉ kiểm tra phạm vi kích thước hợp lệ — không cần viết riêng hàm phụ trợ `gen_len_in_range(0, 8192)`.

## Cơ sở thiết kế {#design-rationale}

Triển khai PBT của Verum kế thừa từ nhiều thập kỷ kinh nghiệm đi trước:

| Framework | Những gì chúng tôi học hỏi |
|-----------|------------------|
| **QuickCheck** (Haskell, 2000) | Ý tưởng cốt lõi: thuộc tính + đầu vào ngẫu nhiên + thu gọn. |
| **Hypothesis** (Python) | Cơ sở dữ liệu hồi quy, ngữ nghĩa phát lại trước tiên, thiên lệch biên, tự động tỉa bỏ khi đã sửa. |
| **Hedgehog** (Haskell/F#) | Thu gọn tích hợp — các bước thu gọn là một phần của giá trị được sinh, không phải một typeclass `Shrink` tách rời. Loại bỏ lớp lỗi "bộ thu gọn lệch khỏi bộ sinh". |
| **PropTest** (Rust) | Quy ước cơ sở dữ liệu hồi quy lưu trên tệp, phát hiện hồi quy theo ngưỡng nhiễu. |
| **FastCheck** (JS) | Phát lại qua chuỗi ngắn — cờ phát lại `-Z test.property_seed=0x…` của chúng tôi. |

Mỗi dòng trong bảng là thứ người dùng Verum được thừa hưởng *miễn phí*: hệ thống con sinh dữ liệu, cơ sở dữ liệu hồi quy và trải nghiệm phát lại lỗi không phải là các thư viện gắn thêm — chúng được tích hợp thẳng vào `verum test`.

## Những điều cần lưu ý {#gotchas}

- **Giới hạn 100 triệu phép toán của trình thông dịch bị vô hiệu hóa bên trong trình chạy PBT.** Một benchmark hoặc thuộc tính chạy vòng lặp bên trong chặt sẽ chạm ngưỡng an toàn Tầng 0 nếu không tắt. Trình chạy CLI gỡ bỏ giới hạn này cho cả `verum bench` và thực thi `@property`.
- **`@property` luôn sử dụng trình thông dịch.** Truyền `--aot` ở CLI không thay đổi điều đó: các tệp nhị phân gốc không thể nhận tiêm đối số theo từng lần lặp nếu không khởi tạo lại tiến trình. Việc trộn `@property` và `@test` trong cùng một tệp là hoàn toàn bình thường — `@test` tuân theo `--tier` như bình thường.
- **Chỉ hỗ trợ các giới hạn thấy được trong AST.** `Int{ it > 0 && it <= N }` với hằng số có tên `N` chỉ hoạt động nếu hằng số được nội tuyến trong quá trình phân tích cú pháp; nếu không bộ khung sẽ quay về dạng không giới hạn. Hãy ưu tiên các hằng số literal nội tuyến cho các kiểu tinh chỉnh dùng bởi `@property`.
- **Thu gọn mang tính tham lam, không tối ưu toàn cục.** Với các cây đầu vào rất lớn, bước duyệt tham lam có thể dừng lại ở một cực tiểu địa phương vẫn còn cách trường hợp tối thiểu thực sự hai bước thu gọn. Ngân sách thu gọn được cố định ở mức 500 lần thử cho mỗi thuộc tính thất bại, và `verum test` không nhận cờ CLI nào để ghi đè mức này.

## Liên quan {#related}

- **[Công cụ → Kiểm thử](/vi/docs/tooling/testing)** — hướng dẫn kiểm thử tổng quan.
- **[Ngôn ngữ → Kiểu tinh chỉnh](/vi/docs/language/refinement-types)** — các kiểu mà bộ sinh đọc.
- **[Tham chiếu → Bộ đăng ký thuộc tính](/vi/docs/reference/attribute-registry)** — ngữ nghĩa đầy đủ của thuộc tính bao gồm `@property`.
- **[Tham chiếu → Lệnh CLI](/vi/docs/reference/cli-commands)** — mọi cờ của `verum test`.
