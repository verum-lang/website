---
sidebar_position: 18
title: Thuộc tính
description: "Các chú thích thời điểm biên dịch @name trong Verum: dẫn xuất, bố cục bộ nhớ, kiểm chứng, FFI, tối ưu hóa, kiểm thử và biên dịch có điều kiện."
locale: "vi"
canonicalId: "language/attributes"
canonicalSha256: "dcc57fdaa9cb0238"
slug: "/vi/docs/language/attributes"
---

# Thuộc tính {#attributes}

Thuộc tính (được viết dưới dạng `@name` hoặc `@name(args)`) là các chú thích thời điểm biên dịch được gắn vào khai báo, khối lệnh, trường, biến thể, nhánh khớp hoặc vòng lặp đứng ngay sau chúng. Chúng điều khiển việc dẫn xuất giao thức, bố cục bộ nhớ, chiến lược kiểm chứng, liên kết FFI, gợi ý tối ưu hóa, kiểm thử và biên dịch có điều kiện.

Trang này là hướng dẫn sử dụng. Để xem bảng chi tiết cho từng thuộc tính và các mã hợp lệ, hãy xem **[Sổ đăng ký thuộc tính](/vi/docs/reference/attribute-registry)**.

## Bắt đầu nhanh {#quick-start}

Kết hợp `@derive(Clone, PartialEq, Eq)`, `@repr(C)`, và `@inline(always)` trên một
kiểu và hàm trợ giúp trong cùng một tệp có thể chạy được:

```verum
@derive(Clone, PartialEq, Eq)
@repr(C)
type PacketHeader is {
    version: UInt16,
    flags: UInt16,
};

@inline(always)
fn is_v2(h: &PacketHeader) -> Bool {
    h.version == 2_u16
}

fn main() {
    let hdr = PacketHeader { version: 2_u16, flags: 1_u16 };
    let copy = hdr.clone();
    assert(hdr == copy);
    assert(is_v2(&copy));
    print(f"attributes ok: v={copy.version}");
}
```

## Cú pháp {#syntax}

```verum
@derive(Clone, PartialEq)                  // trên một kiểu
@verify(thorough)                          // trên một hàm
@cfg(feature = "gpu")                      // trên bất kỳ mục hoặc khối nào
@test                                      // đánh dấu một kiểm thử đơn vị
public fn api_entry() { ... }
```

Các dạng cú pháp:

- `@name` — thuộc tính trần.
- `@name(arg1, arg2)` — các đối số theo vị trí.
- `@name(key = value)` hoặc `@name(key: value)` — các đối số theo tên (`=` được ưu tiên trong mã nguồn mới; cả `=` và `:` đều được văn phạm chấp nhận).

Thuộc tính luôn gắn vào mục đứng **liền sau** nó. Các thuộc tính cấp mô-đun (như `@profile(systems)`, `@no_implicit_prelude`, hoặc `@cfg(...)`) được đặt trực tiếp phía trên tiêu đề `module`. Verum sử dụng tiền tố `@` đồng nhất và không có cú pháp thuộc tính đặt trong ngoặc vuông.

## Các nhóm thuộc tính phổ biến {#common-attribute-families}

### Dẫn xuất (Derives) — `@derive(...)` {#derives-derive}

```verum
@derive(Clone, PartialEq, Eq, Hash, Ord, Default)
type Config is {
    retries: Int,
    timeout_ms: Int,
};
```

Trên đường dẫn biên dịch mã nguồn thông thường, trình biên dịch mở rộng:

- `Clone` (với `@clone(copy)` tùy chọn trên các trường `Copy`), `PartialEq`, `Eq`, và `Hash` cho các kiểu bản ghi định danh và kiểu tổng.
- `Ord` và `Default` cho các kiểu bản ghi dự án không rỗng (`PartialOrd` được cung cấp tự động bởi triển khai bao trùm của thư viện chuẩn cho `Ord`).

Việc yêu cầu một giao thức không được hỗ trợ trong `@derive(...)` sẽ phát sinh cảnh báo `W0507`; hãy triển khai giao thức đó một cách tường minh bằng `implement Proto for T { ... }`. Xem **[Triển khai giao thức dẫn xuất](/vi/docs/language/meta/derives)**.

### Bố cục bộ nhớ — `@repr`, `@align`, `@packed`, `@bitfield` {#layout-repr-align-packed-bitfield}

```verum
@repr(C)           type CStruct is { x: Int32, y: Int32 };  // Bố cục tương thích C
@repr(transparent) type Wrapper is (Int);                   // Bố cục giống hệt kiểu bên trong
@repr(align(16))   type Aligned is { data: [Byte; 16] };    // Ép căn lề 16 byte
@repr(packed)      type Packed  is { tag: Byte, val: Int }; // Loại bỏ khoảng đệm giữa các trường

@bitfield
@endian(big)
type Flags is {
    @bits(1) @offset(0) enabled: Bool,
    @bits(3) @offset(4) mode: UInt,
};
```

`@repr` **chỉ hợp lệ trên các kiểu** (không bao giờ dùng trên hàm). `@bitfield` không thể kết hợp với `@repr` hoặc `@packed`.

### Kiểm chứng — `@verify` {#verification-verify}

```verum
@verify(runtime)           // chỉ kiểm tra khẳng định lúc chạy
@verify(static)            // kiểm tra tĩnh cấp kiểu và CBGR
@verify(formal)            // kiểm chứng SMT đầy đủ (mặc định khuyến nghị cho production)
@verify(fast)              // thời gian chờ ngắn; có thể bỏ cuộc ở các mục tiêu khó
@verify(proof)             // chứng minh chiến thuật do người dùng cung cấp, nhân chứng minh kiểm tra lại
@verify(thorough)          // chạy đua nhiều cấu hình với thời gian chờ mở rộng + kiểm tra kết thúc
@verify(reliable)          // thorough + đồng thuận nhất trí từ bộ giải kép
@verify(certified)         // reliable + chứng chỉ chứng minh xuất được do nhân kiểm tra lại
@verify(synthesize)        // tổng hợp một biểu thức từ đặc tả
@verify(complexity_typed)  // kiểm chứng thời gian đa thức theo số học có chặn
@verify(coherent_static)   // kiểm tra tĩnh tính mạch lạc vận hành (operational coherence)
@verify(coherent_runtime)  // coherent_static + phát sinh bộ giám sát lúc chạy
@verify(coherent)          // kiểm chứng tính mạch lạc hai chiều đầy đủ cả tĩnh lẫn lúc chạy
```

Chiến lược kiểm soát **loại đảm bảo nào** bạn muốn; hệ thống con bộ giải chọn **backend nào** để giải phóng nghĩa vụ chứng minh thông qua bộ định tuyến năng lực.

**Ngữ nghĩa chiến lược:**

| Chiến lược | SMT? | Hệ số timeout | Kiểm tra chéo | Xuất chứng chỉ | Khi nào dùng |
|---|:---:|:---:|:---:|:---:|---|
| `runtime` | — | n/a | — | — | phát triển / gỡ lỗi, chấp nhận chi phí lúc chạy |
| `static` | — | n/a | — | — | chỉ kiểm tra cấu trúc / CBGR |
| `formal` | ✓ | 1× | — | — | mặc định cho các nghĩa vụ tinh chỉnh |
| `proof` | ✓ / tactic | 1× | phát lại nhân | — | chứng minh chiến thuật do người dùng cung cấp |
| `fast` | ✓ | 0.3× | — | — | IDE / khi đang gõ, chấp nhận độ bao phủ một phần |
| `thorough` | ✓ | 2× | portfolio | — | bản dựng phát hành, bất biến & kết thúc bắt buộc |
| `reliable` | ✓ | 2× | đồng thuận bộ giải kép | — | mã bảo đảm cao đòi hỏi sự đồng thuận của các bộ giải |
| `certified` | ✓ | 3× | portfolio + phát lại nhân | ✓ | phát hành kèm chứng chỉ chứng minh xuất được |
| `synthesize` | ✓ | 5× | — | — | suy diễn thân hàm từ đặc tả |
| `complexity_typed` | ✓ | có chặn | — | — | phân mảnh thời gian đa thức theo số học có chặn |
| `coherent_static` | ✓ | 1× | — | — | kiểm tra tính mạch lạc vận hành tại thời điểm biên dịch |
| `coherent_runtime` | ✓ | 1× | — | — | `coherent_static` kèm phát sinh bộ giám sát lúc chạy |
| `coherent` | ✓ | 2× | hai chiều | — | kiểm chứng tính mạch lạc đầy đủ cả tĩnh lẫn lúc chạy |

Các tham số điều chỉnh phía bộ giải (thời gian chờ, giới hạn bộ nhớ, chiến lược lượng từ, bộ nhớ đệm) nằm trong `verum.toml` dưới mục `[verify.solver]` — xem **[kiểm chứng → tinh chỉnh bộ giải](/vi/docs/verification/solver-tuning)** và **[kiểm chứng → định tuyến SMT](/vi/docs/verification/smt-routing)**.

**Thứ tự ưu tiên** (cao nhất → thấp nhất):

1. Cờ CLI (`verum verify --mode thorough` hoặc `-m thorough`).
2. `[verify.profiles.<name>]` nếu `--verify-profile <name>` được thiết lập.
3. Thuộc tính `@verify(<strategy>)` trên mục khai báo.
4. Mục cấp cao `[verify].default_strategy`.
5. Mặc định tích hợp sẵn (`formal`).

:::note{title="Ghi đè theo mô-đun trong manifest"}
`[verify.modules."<path>"]` được trình phân tích manifest `verum.toml` chấp nhận như một mục dự trữ hướng tới tương lai, nhưng điều phối theo từng mô-đun hiện chưa được nối vào đường ống kiểm chứng. Hãy dùng thuộc tính `@verify(...)` ở cấp từng mục hoặc các hồ sơ có tên `[verify.profiles.<name>]` cùng `--verify-profile` để ghi đè thực tế.
:::

`@verify` không thể lặp lại (`W0403` nếu xếp chồng hai lần trên cùng một mục). Hãy nối chuỗi các chiến lược dự phòng trong một thuộc tính duy nhất (`@verify([proof, static, runtime])`):

```verum
@verify(certified)
fn signature_verify(msg: &Bytes, sig: &Bytes, pk: &PublicKey) -> Bool {
    // ... thân chứng minh hình thức ...
}
```

Cấu hình kiểm chứng dự phòng toàn dự án được thiết lập trong `verum.toml` thông qua `[verify].default_strategy` (cho đường ống kiểm chứng) và `[profile.<name>].verification` (cho cấu hình biên dịch):

```toml
[verify]
default_strategy = "formal"       # bất kỳ chiến lược nào trong 13 chiến lược của văn phạm

[profile.release]
verification = "certified"        # bất kỳ chiến lược nào hoặc "none" (chữ thường, không gạch dưới)
```

| Thiết lập | Mặc định | Các giá trị được chấp nhận |
|---|---|---|
| `[verify].default_strategy` | `"formal"` | Bất kỳ chiến lược nào trong 13 chiến lược của văn phạm (`runtime`, `static`, `formal`, `proof`, `fast`, `thorough`, `reliable`, `certified`, `synthesize`, `complexity_typed`, `coherent_static`, `coherent_runtime`, `coherent`). |
| `[profile.<name>].verification` | `"runtime"` | `"none"` hoặc bất kỳ mức kiểm chứng nào được tuần tự hóa bằng chữ thường (`runtime`, `static`, `fast`, `formal`, `proof`, `thorough`, `reliable`, `certified`, `synthesize`, `complexitytyped`, `coherentstatic`, `coherentruntime`, `coherent`). |

### Tính tất định — `@deterministic_fp` {#determinism-deterministicfp}

```verum
@deterministic_fp                 // cảnh báo khi gọi hàm con không tất định (mặc định)
fn cptp_step(rho: &Matrix7x7, h_eff: &Matrix7x7, dt: Float) -> Matrix7x7 { ... }

@deterministic_fp(strict)         // báo lỗi khi gọi hàm con không tất định
fn consensus_state_root(state: &State) -> [Byte; 32] { ... }
```

`@deterministic_fp` là một **hợp đồng tính tất định dấu phẩy động chịu tải trọng yếu** giúp khóa hàm vào ngữ nghĩa dấu phẩy động tái lập chính xác đến từng bit:

1. **Chế độ làm tròn** — làm tròn tới số chẵn gần nhất (round-to-nearest-even); thân hàm không thể mở một phạm vi `with_rounding(...)`.
2. **Không gộp FMA** — bộ sinh mã phát ra các lệnh `mul` + `add` tách biệt ngay cả trên phần cứng có hỗ trợ FMA gốc.
3. **Giới hạn thư viện toán** — các lời gọi hàm siêu việt bị giới hạn trong tập con chuẩn tắc [`core.math.ieee754_deterministic`](/vi/docs/stdlib/math). Các lời gọi tới các hàm `libm` của nền tảng sẽ bị đánh dấu cảnh báo/lỗi.

Thuộc tính này mang tính lan truyền: việc gọi một hàm đích không tất định dấu phẩy động sẽ phát sinh cảnh báo dưới `@deterministic_fp` và lỗi cứng dưới `@deterministic_fp(strict)`.

#### Vì sao tính năng này tách biệt với `pure fn` {#why-this-is-separate-from-pure-fn}

`pure fn` (và bí danh `@pure` của nó) khai báo thuộc tính tính toán `Pure` tại thời điểm biên dịch (không tác dụng phụ, chi phí thực thi bằng không). Tính tất định dấu phẩy động là một trục độc lập: một hàm có thể thuần khiết (pure) nhưng vẫn phụ thuộc phần cứng (dùng FMA hoặc `libm` nền tảng), hoặc không thuần khiết nhưng vẫn tất định dấu phẩy động (ghi nhật ký trong khi giới hạn các phép toán dấu phẩy động trong tập con tất định).

| Đường dẫn | Khuyến nghị |
|---|---|
| Tính toán băm khối đồng thuận / gốc trạng thái | `@deterministic_fp(strict)` |
| Bước CPTP / Lindbladian trên ma trận mật độ holon | `@deterministic_fp(strict)` |
| Tạo đa thức vết STARK / Halo2 | `@deterministic_fp(strict)` |
| Nhân tính toán số học xây dựng tái lập được | `@deterministic_fp(strict)` |
| Kết xuất giao diện giới hạn hiệu năng, vòng lặp nóng mô phỏng | để trống (cho phép FMA + toán học gốc) |

### FFI — `@extern` {#ffi-extern}

```verum
@extern("C")
fn c_function(x: Int) -> Int;

@extern("C", calling_convention = "stdcall")
fn windows_call(handle: Int) -> Int;
```

### Tối ưu hóa — `@inline`, `@cold`, `@hot`, `@vectorize`, `@unroll` {#optimisation-inline-cold-hot-vectorize-unroll}

```verum
@hot
@inline
fn tight_inner_loop(x: Int) -> Int { x * 2 + 1 }

@cold
fn error_path() { panic("unexpected state"); }

@vectorize(width: 8)
fn sum(xs: &[Float]) -> Float {
    let mut total = 0.0;
    for x in xs {
        total = total + *x;
    }
    total
}

fn process(xs: &[Int]) -> Int {
    let mut acc = 0;
    @unroll(4)
    for x in xs {
        acc = acc + *x;
    }
    acc
}
```

- `@vectorize` chấp nhận `@vectorize`, `@vectorize(force)`, hoặc `@vectorize(width: N)` trên vòng lặp hoặc hàm.
- `@unroll(N)` và `@unroll(full)` áp dụng cho **vòng lặp** (`@no_unroll` vô hiệu hóa việc trải vòng lặp).
- Các cặp xung đột (`@cold` + `@hot`, `@cold` + `@inline`, `@likely` + `@unlikely`, `@vectorize` + `@no_vectorize`, `@unroll` + `@no_unroll`) phát sinh mã `W0402`.

### Kiểm thử — `@test`, `@property`, `@bench` {#testing-test-property-bench}

```verum
@test
fn foo_works() {
    assert_eq(1 + 1, 2);
}

@property
fn sort_is_idempotent(xs: List<Int>) {
    let once = sorted(&xs);
    let twice = sorted(&once);
    assert_eq(once, twice);
}

@property(runs = 500, seed = 0x1234)
fn reverse_involution(xs: List<Int>) {
    assert_eq(reversed(&reversed(&xs)), xs);
}

@bench
fn throughput_bench() {
    let _ = work(1024);
}
```

### Biên dịch có điều kiện — `@cfg` {#conditional-compilation-cfg}

Các điều kiện xếp chồng trên cùng một khai báo phải đồng thời thỏa mãn. Một điều kiện trên một nhánh của kiểu tổng quyết định nhánh đó có tồn tại hay không. Một điều kiện trên một trường payload có tên quyết định các trường khả dụng cho hàm tạo và mẫu khớp.

```verum
public type Packet is
    Data { always: Int, @cfg(target_os = "windows") extra: Bool }
    | @cfg(target_arch = "aarch64") @cfg(target_os = "windows") ArmWindows
    | @cfg(target_os = "macos") Darwin;
```

Trên macOS, `Data` có một trường và `Darwin` khả dụng. Trên Windows, `Data` có thêm trường `extra`, và `ArmWindows` khả dụng trên kiến trúc AArch64.

`@cfg` không bị giới hạn ở các khai báo. Nó cũng có thể kiểm soát một **khối các câu lệnh**, một **phương thức bên trong khối `implement`**, và có thể được đọc như một **giá trị `Bool`**:

```verum
fn tune() {
    // Khối câu lệnh: các khối bị loại bỏ không được biên dịch VÀ không được
    // kiểm tra kiểu, vì vậy chúng có thể tham chiếu tới các tên chỉ có trên nền tảng đó.
    @cfg(target_arch = "x86_64") {
        let _ = arch_prctl(ARCH_SET_FS, tcb);
    }

    // Vị trí giá trị: giá trị chân lý của chính vị từ điều kiện.
    let wide: Bool = @cfg(target_pointer_width = "64");
}
```

Một khối được kiểm soát điều kiện là một **câu lệnh** và không tạo ra giá trị, vì vậy một chuỗi các khối `@cfg` không thể là biểu thức đuôi của một hàm:

```verum
// SAI — thân hàm gồm hai câu lệnh, nên `pick` trả về Unit:
fn pick() -> Text {
    @cfg(target_os = "windows")      { ";" }
    @cfg(not(target_os = "windows")) { ":" }
}
```

Hãy dùng câu lệnh `return` tường minh (kèm theo biểu thức đuôi dự phòng cho các nền tảng chưa được liệt kê), hoặc đưa vị từ vào biểu thức `if` khi các nhánh trả về giá trị:

```verum
fn pick() -> Text {
    if @cfg(target_os = "windows") { ";" } else { ":" }
}

fn page_size() -> Int {
    @cfg(target_os = "linux") { return 4096; }
    @cfg(target_os = "macos") { return getpagesize(); }
    4096
}
```

Bên trong các khối `implement`, hãy lọc điều kiện trực tiếp trên từng định nghĩa phương thức theo nền tảng:

```verum
implement UnixStream {
    @cfg(target_os = "linux")
    public fn peer_cred(&self) -> Result<PeerCred, UnixError> { ... }

    @cfg(target_os = "macos")
    public fn peer_cred(&self) -> Result<PeerCred, UnixError> { ... }

    @cfg(target_os = "windows")
    public fn peer_cred(&self) -> Result<PeerCred, UnixError> { ... }
}
```

Một thân hàm bị loại bỏ sẽ được gỡ bỏ trước bước kiểm tra kiểu, nên nó có thể sử dụng các lệnh nhập và nội tại (intrinsics) đặc thù của nền tảng đích. Bất kỳ lệnh nhập nào chỉ cần thiết cho một khối có điều kiện đều phải mang `@cfg(...)` tương ứng.

### Hỗ trợ tuần tự hóa {#serialisation-helpers}

```verum
type Message is {
    @serialize(rename = "user_id")
    id: Maybe<Int>,
    @skip_serialize
    internal_token: Text,
    payload: Bytes,
};
```

### Xác thực dữ liệu {#validation}

```verum
type User is {
    @range(min = 1, max = 120)
    age: Int,
    @pattern("^[a-z0-9]+$")
    username: Text,
};
```

### Tài liệu hóa {#documentation}

Các chú thích `///` được giải đường cú pháp (desugar) thành `@doc("...")`. Hãy gắn `@doc("...")` một cách tường minh khi tạo tài liệu bằng chương trình.

### Trích xuất chương trình {#program-extraction}

```verum
// Trích xuất một chứng minh kiến thiết thành mã thực thi được (đích Verum mặc định).
@extract
public fn double(n: Int) -> Int { n + n }

// Trích xuất sang Lean 4.
@extract(lean)
public theorem add_comm(a: Int, b: Int) -> Int { a + b }

// Gắn một đặc tả đã được kiểm chứng với một nội tại lúc chạy mà không làm mất
// chữ ký bề mặt đã được kiểm tra chứng minh.
@extract(realize = "verum_runtime_x25519_scalar_mult")
public fn x25519(scalar: [Byte; 32], u: [Byte; 32]) -> [Byte; 32] { ... }
```

Xem **[Kiểm chứng → Trích xuất chương trình](/vi/docs/verification/program-extraction)** và **[Tham chiếu → Sổ đăng ký thuộc tính](/vi/docs/reference/attribute-registry#program-extraction)**.

## Đích áp dụng thuộc tính {#attribute-targets}

Mỗi thuộc tính đã đăng ký đều chỉ rõ những đích AST nào mà nó được phép chú thích (hàm, kiểu, trường, biến thể, khối `implement`, giao thức, mô-đun, vòng lặp, câu lệnh, biểu thức, tham số, hoặc biến tĩnh).

Trình biên dịch trực tiếp cưỡng chế các quy tắc đích:

- Việc áp dụng `@repr(...)` lên một hàm bị **từ chối vô điều kiện** trên cả `verum check`, `verum verify`, và `verum run`:

```verum
@repr(C)
fn invalid_target() {}
// error: `@repr` controls the memory layout of a TYPE and cannot be applied to a function
//   help: move it to the type declaration, or drop it
```

- Các lỗi sai đích khác phát sinh mã `W0401` (`@name is not valid on <target>`), tên thuộc tính không xác định phát sinh `W0400` (hoặc `W0402` ở chế độ xác thực nghiêm ngặt), xung đột phát sinh `W0402`, và trùng lặp các thuộc tính không lặp lại phát sinh `W0403`.

Xem **[Sổ đăng ký thuộc tính](/vi/docs/reference/attribute-registry)** để biết các đích được phép của từng thuộc tính.

## Thuộc tính tùy chỉnh {#custom-attributes}

Các trình xử lý thời điểm biên dịch được viết dưới dạng khai báo `meta fn` sử dụng các ngữ cảnh meta tiêu chuẩn (`AstAccess`, `TypeInfo`, `CompileDiag`, `Hygiene`), và được đăng ký với `@derive_macro("Name")`, `@tagged_literal("tag")`, hoặc `@interpolation_handler("name")`. Các thuộc tính mang tính khuyến nghị cũng có thể được kiểm tra trực tiếp qua `core.meta.attribute.Attribute`.

```verum
mount core.meta.token.TokenStream;
mount core.meta.contexts.{AstAccess, CompileDiag};

@tagged_literal("hex")
public meta fn parse_hex(content: Text) -> TokenStream
    using [AstAccess, CompileDiag]
{
    // Xác thực `content` tại thời điểm biên dịch và phát ra các token qua `quote { ... }`.
    quote { Bytes.from_hex($content) }
}
```

Xem **[Siêu lập trình (Metaprogramming)](/vi/docs/language/meta/overview)** và **[Bốn loại macro](/vi/docs/language/meta/macro-kinds)** để nắm mô hình đăng ký và mở rộng đầy đủ.

## Xếp chồng thuộc tính {#stacking}

Nhiều thuộc tính có thể xếp chồng từ trên xuống dưới trên cùng một khai báo:

```verum
@cfg(feature = "gpu")
@verify(thorough)
@inline
public fn gpu_entry(n: Int) -> Int {
    n * 2
}
```

Trình biên dịch xác thực từng thuộc tính trong ngăn xếp đối với mục đích, đồng thời kiểm tra xung đột và các bản sao không được phép lặp lại.
