---
sidebar_position: 4
title: "Danh mục thuộc tính"
description: "Tài liệu tham chiếu đầy đủ về các thuộc tính khai báo trong Verum, đối tượng hợp lệ, tham số và quy tắc kiểm tra tính hợp lệ."
locale: "vi"
canonicalId: "reference/attribute-registry"
canonicalSha256: "f23ee3426830ea74"
slug: "/vi/docs/reference/attribute-registry"
---

# Danh mục thuộc tính {#attribute-registry}

Tất cả các thuộc tính khai báo chuẩn, được phân loại theo mục đích sử dụng. Mỗi bảng liệt kê cách viết thuộc tính, các đối tượng hợp lệ và ngữ nghĩa của nó.

Các thuộc tính khai báo được kiểm tra bởi trình kiểm tra thuộc tính của bộ phân tích cú pháp (`crates/verum_fast_parser/src/attr_validation.rs`) và danh mục thuộc tính chuẩn (`crates/verum_types/src/attr/standard.rs`). Mọi thuộc tính trong `standard.rs` đều được `attr_validation.rs` nhận diện, cùng với các thuộc tính đặc tả do trình biên dịch tiêu thụ và tiền tố `@builtin_*`.

:::caution{title="Mã kiểm tra hợp lệ thuộc tính và các tên chưa đăng ký"}

Trình kiểm tra của bộ phân tích cú pháp phát ra bốn mã chẩn đoán đối với các thuộc tính khai báo:

| Mã | Ý nghĩa |
|------|---------|
| `W0400` | Thuộc tính không xác định (được chấp nhận như một cảnh báo không tác dụng ở chế độ mặc định). |
| `W0401` | Thuộc tính hợp lệ được đặt trên đối tượng không được hỗ trợ (ví dụ `@inline` trên một trường hoặc `@value` trên một hàm). |
| `W0402` | Cặp thuộc tính xung đột trên cùng một mục (`@cold` + `@hot`, `@cold` + `@inline`, `@likely` + `@unlikely`, `@vectorize` + `@no_vectorize`, `@unroll` + `@no_unroll`), hoặc thuộc tính không xác định bị từ chối ở chế độ nghiêm ngặt (`allow_unknown = false`). |
| `W0403` | Thuộc tính không cho phép lặp lại bị trùng lặp (`@inline`, `@cold`, `@hot`, `@repr`, `@derive`, `@verify`, `@specialize`, `@align`, `@packed`, `@optimize`, `@test`, `@bench`, `@ignore`, `@profile`, `@feature`). |

Ngoài ra, `@repr` trên một hàm bị từ chối vô điều kiện như một lỗi biên dịch trong giai đoạn kiểm tra hợp lệ đối tượng của đường ống biên dịch
(`crates/verum_compiler/src/pipeline/phases_orchestration.rs::diagnose_attribute_targets`,
được gọi từ `phase_type_check`).

**Các thuộc tính hiện chưa được đăng ký (phát ra `W0400`):** các tên sau được ghi nhận dưới dạng chú thích ở cấp độ thiết kế hoặc chưa được hỗ trợ và **không** được đăng ký trong `attr_validation.rs`:

- `@cap` — không được hỗ trợ như một chú thích ủy quyền dựng sẵn (xem [năng lực (capabilities)](/vi/docs/stdlib/security/capabilities)).
- `@fuzz` — chú thích bộ khung kiểm thử ngẫu nhiên (fuzz-harness) của VCS (không nằm trong bảng thuộc tính của trình biên dịch).
- `@requires_runtime` — dấu hiệu phụ thuộc tính năng runtime chưa đăng ký (chưa được triển khai; phát ra `W0400` trong mã nguồn).
- `@tactic` — các chiến thuật chứng minh được khai báo bằng cú pháp chiến thuật thay vì dùng thuộc tính.
- `@vbc_direct_lowering` — dấu hiệu hạ bậc nội bộ, không phải thuộc tính mã nguồn đã đăng ký.

**Quy ước đặt tên trong Verum:** Verum khai báo macro bằng `meta fn`, `meta name(...) { ... }`, `@derive_macro("Name")`, `@tagged_literal("tag")`, và `@interpolation_handler("name")` — tất cả đều đã được đăng ký. Hãy sử dụng các cách viết chuẩn `@noreturn`, `@offset(N)`, và `@ignore`.

:::

## Bắt đầu nhanh {#quick-start}

Kết hợp `@derive(Clone, PartialEq, Eq)`, `@repr(C)`, và `@inline(always)` trên một
bản ghi và hàm trợ giúp được danh mục thuộc tính kiểm tra:

```verum
@derive(Clone, PartialEq, Eq)
@repr(C)
type EndpointId is {
    zone: UInt16,
    node: UInt16,
};

@inline(always)
fn is_primary(ep: &EndpointId) -> Bool {
    ep.node == 0_u16
}

fn main() {
    let ep = EndpointId { zone: 1_u16, node: 0_u16 };
    assert(ep == ep.clone());
    assert(is_primary(&ep));
    print(f"attr-registry ok: {ep.zone}#{ep.node}");
}
```

## Dẫn xuất (Derive) {#derive}

| Thuộc tính | Đối tượng | Kết quả |
| --- | --- | --- |
| `@derive(Clone)` | Kiểu giá trị định danh | Tái tạo giá trị bằng các phép toán đã khai báo của các thành phần của nó. |
| `@clone(copy)` | Trường có tên của một kiểu dẫn xuất `Clone` | Sao chép chính xác giá trị được lưu trữ. Yêu cầu `Copy` trên kiểu mang của nó và bảo toàn kiểu tinh chỉnh đã khai báo của trường. |
| `@derive(PartialEq)` | Kiểu giá trị định danh | Sinh phép so sánh cấu trúc bằng cách sử dụng triển khai của các trường. |
| `@derive(Eq)` | Kiểu giá trị định danh | Sinh phép so sánh cấu trúc và yêu cầu `Eq` trên các thành phần của nó. |
| `@derive(Hash)` | Kiểu giá trị định danh | Băm các trường và bộ phân biệt đang hoạt động đối với các kiểu tổng. |
| `@derive(Ord)` | Bản ghi dự án không rỗng | Sinh phép so sánh theo thứ tự từ điển. Thư viện chuẩn cung cấp `PartialOrd` thông qua triển khai bao quát cho `Ord`. |
| `@derive(Default)` | Bản ghi dự án không rỗng | Khởi tạo bản ghi từ giá trị mặc định của các kiểu trường tương ứng. |

Một dẫn xuất không được hỗ trợ trong dự án sẽ tạo ra mã `W0507`. Một kiểu yêu cầu `Copy`, tuần tự hóa, hiển thị hoặc bộ khởi tạo (builder) cần có một triển khai tường minh cho hợp đồng tương ứng trừ khi được tạo thông qua trình sinh dẫn xuất đã đăng ký bởi công cụ. Xem [triển khai giao thức dẫn xuất](/vi/docs/language/meta/derives).

## Bố cục bộ nhớ (Layout) {#layout}

| Thuộc tính | Đối tượng | Ngữ nghĩa |
|-----------|---------|-----------|
| `@repr(C)` | kiểu | bố cục tương thích C, không sắp xếp lại thứ tự trường |
| `@repr(transparent)` | kiểu (một trường) | bố cục giống hệt với trường bên trong |
| `@repr(align(N))` | kiểu | ép căn chỉnh bộ nhớ về `N` byte |
| `@repr(packed)` | kiểu | không có byte đệm giữa các trường |
| `@repr(UInt8)`, `@repr(UInt16)`, `@repr(UInt32)`, `@repr(UInt64)` | kiểu tổng | chọn độ rộng của bộ phân biệt (discriminant) (các kiểu có dấu `Int8`..`Int64`, `Byte`, `USize`/`ISize`, và các bí danh chữ thường như `u8`..`u64` cũng được chấp nhận) |
| `@align(N)` | kiểu, trường | ép căn chỉnh bộ nhớ về `N` byte |
| `@packed` | kiểu | loại bỏ byte đệm giữa các trường (xung đột với `@bitfield`) |
| `@bitfield` | kiểu | khai báo một vùng chứa trường bit đóng gói (xung đột với `@repr` và `@packed`) |
| `@bits(N)` | trường | chỉ định độ rộng bit `N` cho một trường trong kiểu `@bitfield` |
| `@offset(N)` | trường | chỉ định độ lệch bit tường minh `N` trong bố cục `@bitfield` thưa |
| `@endian(big \| little \| native)` | kiểu, trường | chỉ định thứ tự byte cho các trường bit nhiều byte và tuần tự hóa |
| `@register_block` | kiểu | đánh dấu một khối thanh ghi phần cứng ánh xạ bộ nhớ |
| `@used` | static, const | ngăn loại bỏ mã chết đối với ký hiệu này |

[Truy vấn bố cục kiểu](/vi/docs/language/type-properties) có thể suy ra kích thước và căn chỉnh của một kiểu tổng có dữ liệu trong mọi biến thể cho biểu diễn không dấu 8, 16 hoặc 32 bit đơn lẻ. Trường đầu tiên bắt đầu tại ranh giới tám byte tiếp theo.

## Kiểm chứng (Verification) {#verification}

Thuộc tính `@verify` nhận một **chiến lược ngữ nghĩa** — bộ giải nền tảng (bộ chuyển đổi đơn, danh mục kết hợp, …) là một chi tiết triển khai được bộ định tuyến năng lực lựa chọn. Các chiến lược được sắp xếp trên một thang bậc thứ tự ν đơn điệu nghiêm ngặt; xem **[kiểm chứng → kiểm chứng tiệm tiến](../verification/gradual-verification.md)** để biết toàn bộ thang bậc và ngữ nghĩa vận hành của nó.

Tập hợp đầy đủ được ngữ pháp chấp nhận:

| Thuộc tính | Đối tượng | Bậc thứ tự ν | Ngữ nghĩa |
|-----------|---------|:---------:|-----------|
| `@verify(runtime)` | fn, type | 0 | chỉ kiểm tra khẳng định tại runtime; không chứng minh hình thức |
| `@verify(static)` | fn, type | 1 | chỉ kiểm chứng tĩnh ở mức kiểu |
| `@verify(fast)` | fn, type | 2 | tối ưu cho kiểm chứng nhanh (bộ định tuyến năng lực với thời gian chờ rút gọn); có thể hy sinh tính đầy đủ trên các mục tiêu khó |
| `@verify(complexity_typed)` | fn, type | < ω (n) | kiểm chứng số học bị chặn (V₀ / V₁ / S¹₂ / V_NP / V_PH / IΔ₀); thời gian đa thức; ngân sách CI ≤ 30 s. Dùng cho giao thức mật mã, thời gian thực, hệ thống nhúng |
| `@verify(formal)` | fn, type | ω | kiểm chứng SMT đầy đủ với chiến lược mặc định (mặc định khuyến nghị cho môi trường sản xuất) |
| `@verify(proof)` | fn, type | ω + 1 | khối chiến thuật do người dùng cung cấp; nhân chứng minh kiểm tra lại. Vượt trội hơn SMT và cho phép quy nạp. Dùng cho định lý / bổ đề nền tảng |
| `@verify(thorough)` | fn, type | ω · 2 | tính đầy đủ tối đa; chạy đua danh mục bộ giải với thời gian chờ mở rộng; bắt buộc có `decreases` / `invariant` / `frame` |
| `@verify(reliable)` | fn, type | ω · 2 + 1 | `thorough` + đồng thuận chéo giữa các bộ giải: hai bộ chuyển đổi bộ giải độc lập đều phải trả về UNSAT; mọi bất đồng → UNKNOWN |
| `@verify(certified)` | fn, type | ω · 2 + 2 | `reliable` + hiện thực hóa chứng chỉ, nhân chứng minh kiểm tra lại, xuất đa định dạng — bắt buộc để xuất `.verum-cert` (Coq / Lean / Dedukti / Metamath) |
| `@verify(coherent_static)` | fn, type | ω · 2 + 3 | tính mạch lạc vận hành yếu — chứng chỉ α + mệnh đề ε ký hiệu; đa thức theo `\|P\|·\|φ\|`; CI ≤ 60 s |
| `@verify(coherent_runtime)` | fn, type | ω · 2 + 4 | tính mạch lạc vận hành lai — chứng chỉ α + bộ giám sát ε tại runtime; giới hạn theo vết thực thi; CI ≤ 5 min |
| `@verify(coherent)` | fn, type | ω · 2 + 5 | tính mạch lạc vận hành nghiêm ngặt — kiểm tra hai chiều α/ε; hàm mũ đơn; CI ≤ 30 min. Dùng cho mã an toàn tối quan trọng đòi hỏi tính mạch lạc vận hành đầy đủ |
| `@verify(synthesize)` | fn, type | ≤ ω · 3 + 1 | chế độ tổng hợp — sinh ra một hạng tử thỏa mãn đặc tả thay vì kiểm tra nó; bộ định tuyến năng lực điều phối tới bộ chuyển đổi có khả năng tổng hợp (dựa trên SyGuS) |
| `@framework(name, "citation")` | axiom, theorem, lemma | — | đánh dấu một phát biểu là tiên đề tin cậy mượn từ một khuôn khổ bên ngoài. Được hiển thị bởi `verum audit --framework-axioms`. |
| `@framework_translate(src, dst, "citation")` | axiom, theorem, lemma | — | trích dẫn cầu nối dịch thuật giữa các khuôn khổ. |

Nhiều chiến lược có thể được nối chuỗi (`@verify([proof, static, runtime])`) để biểu diễn một *chuỗi dự phòng kiểm chứng* — chiến lược thành công đầu tiên sẽ thắng; các chiến lược sau đóng vai trò lưới an toàn cho những nghĩa vụ mà các chiến lược trước chưa giải quyết được. Chuỗi được viết từ trái sang phải theo thứ tự đáng tin cậy nhất; thang bậc chiến lược phía nhân chứng minh thực thi tính đơn điệu nghiêm ngặt, do đó `@verify([runtime, proof])` sẽ bị từ chối vì là chuỗi không hợp lệ.

## An toàn (Safety) {#safety}

| Thuộc tính | Đối tượng | Ngữ nghĩa |
|-----------|---------|-----------|
| `@trusted` | fn | đánh dấu hàm là đã được kiểm chứng an toàn bất chấp các thao tác unsafe (được theo dõi kiểm toán) |
| `@unsafe_fn` | fn | đánh dấu hàm yêu cầu ngữ cảnh unsafe |
| `@must_use` / `@must_use("msg")` | fn, type | cảnh báo nếu giá trị trả về không được sử dụng |
| `@must_consume` | type | bí danh cho `type linear` — giá trị phải được tiêu thụ đúng một lần |
| `@must_handle` | type | kiểu lỗi/kết quả mà bên gọi bắt buộc phải xử lý |
| `@noescape` | param | giới hạn lượt mượn của một tham số được quản lý trong phạm vi lời gọi đồng bộ |
| `@unreachable` | match arm, expr | ghi nhận rằng nhánh mã này không thể đạt tới |
| `@pure` | fn | bí danh thuộc tính khẳng định không có tác dụng phụ (nên ưu tiên từ khóa bổ nghĩa `pure fn`) |
| `@deterministic_fp` | fn | ngữ nghĩa dấu phẩy động tái lập chính xác từng bit. Khóa chế độ làm tròn về round-to-nearest-even; cấm co cụm FMA; giới hạn các lời gọi libm về `core.math.ieee754_deterministic`. Mặc định cảnh báo khi gọi hàm không xác định tính tất định. |
| `@deterministic_fp(strict)` | fn | chế độ nghiêm ngặt: mọi lời gọi tới hàm đích không đảm bảo dấu phẩy động tất định đều là lỗi biên dịch thay vì cảnh báo. |
| `@constant_time` | fn | đánh dấu nhánh mã mật mã là chạy trong thời gian hằng số |

Lưu ý: trạng thái hàm thuần túy theo chuẩn sử dụng từ khóa bổ nghĩa **`pure fn`** trong chữ ký hàm (được `verum_types::computational_properties` theo dõi tại thời điểm biên dịch với chi phí runtime bằng không), thay vì dùng `@pure`. Xem **[ngôn ngữ → thuộc tính](/vi/docs/language/attributes)**.

## Trích xuất chương trình {#program-extraction}

Các thuộc tính `@extract*` đánh dấu các chứng minh kiến thiết và định lý để thực hiện **trích xuất chương trình** bằng `verum extract`: tệp được xuất ra chứa *nội dung tính toán* của hàm bằng ngôn ngữ đích đã chọn. Điều này khác với `verum export`, vốn xuất ra các *chứng chỉ chứng minh* để được kiểm tra lại bởi một bộ chứng minh bên ngoài.

### Ngữ pháp tham số {#argument-grammar}

```text
extract_attr_call    = "(" extract_args? ")"
extract_args         = ( extract_target | realize_kwarg )
                     | extract_target "," realize_kwarg
extract_target       = "verum" | "ocaml" | "lean" | "coq"
realize_kwarg        = "realize" "=" string_literal
```

Tham số từ khóa `realize=` bỏ qua nhánh tổng hợp thân hàm — trình phát mã sinh ra một lớp bọc mỏng ủy quyền tới hàm gốc có tên tương ứng. Cách này bảo toàn chữ ký bề mặt đã được kiểm chứng trong khi gắn khung mã được trích xuất với một thành phần nguyên thủy runtime viết tay (hàm giả lập mật mã, lớp bọc nội tại, lời gọi hệ thống ngoại lai).

### Bảng thuộc tính {#attribute-table}

| Thuộc tính | Đối tượng | Ngữ nghĩa |
|-----------|---------|-----------|
| `@extract` | fn, theorem, lemma, corollary | trích xuất thành chương trình chạy được ở đích mặc định (`verum`). |
| `@extract(<target>)` | như trên | trích xuất sang `verum` \| `ocaml` \| `lean` \| `coq`. |
| `@extract(realize="fn")` | như trên | gắn bề mặt đã kiểm chứng vào hàm gốc `fn` thay vì tổng hợp. Đích mặc định = `verum`. |
| `@extract(<target>, realize="fn")` | như trên | kết hợp đích tường minh và gắn kết hàm gốc. |
| `@extract_witness` | theorem | chỉ phát ra bằng chứng tồn tại từ một chứng minh tồn tại kiến thiết; nghĩa vụ chứng minh được giải quyết trong thang bậc kiểm chứng Verum, không phát lại. |
| `@extract_witness(<target>)` | theorem | tương tự với đích tường minh. |
| `@extract_witness(realize="fn")` | theorem | gắn kết bằng chứng vào một hàm gốc. |
| `@extract_witness(<target>, realize="fn")` | theorem | kết hợp đầy đủ. |
| `@extract_contract` | hàm có kiểu tinh chỉnh | bảo toàn kiểu tinh chỉnh dưới dạng kiểm tra hợp đồng tại runtime trong mã được trích xuất. |
| `@extract_contract(<target>)` | như trên | với đích tường minh. |
| `@extract_contract(realize="fn")` | như trên | lớp bọc hợp đồng gắn vào một thành phần nguyên thủy gốc. |
| `@extract_contract(<target>, realize="fn")` | như trên | kết hợp đầy đủ. |

Một khai báo đơn lẻ có thể mang nhiều thuộc tính `@extract*` — mỗi thuộc tính phát ra một tệp riêng trong thư mục của đích tương ứng.

### Đường dẫn đầu ra {#output-paths}

`verum extract` ghi một tệp cho mỗi cặp (khai báo, đích):

| Đích | Đường dẫn | Có thể kiểm tra lại bởi |
|--------|------|-----------------|
| `verum` | `extracted/<name>.vr` | `verum check` |
| `ocaml` | `extracted/<name>.ml` | `dune build` / OCaml 5.x |
| `lean`  | `extracted/<name>.lean` | `lake build` / Lean 4 |
| `coq`   | `extracted/<name>.v` | `coqc` / Coq 8.x |

Ghi đè thư mục cha bằng `verum extract --output <dir>`.

### Ví dụ {#examples}

```verum
// Default Verum extraction — re-checkable by `verum check`.
@extract
public theorem add_comm(a: Int, b: Int) -> Int { a + b }

// OCaml extraction with full body.
@extract(ocaml)
public fn double(n: Int) -> Int { n + n }

// Witness-only extraction (Coq).
@extract_witness(coq)
public theorem isqrt(n: Int { n >= 0 }) -> Int
    ensures result * result <= n
{ ... }

// Contract-preserving extraction across an FFI boundary.
@extract_contract(ocaml)
public fn safe_divide(a: Int, b: Int { b != 0 }) -> Int { a / b }

// Bind a verified spec to a runtime intrinsic wrapper.
@extract(realize = "verum_runtime_x25519_scalar_mult")
public fn x25519(scalar: [Byte; 32], u: [Byte; 32]) -> [Byte; 32] { ... }

// Coq target + native binding combined.
@extract(coq, realize = "ext_decode")
public fn decode(input: List<Byte>) -> Result<Frame, Error> { ... }

// Multi-target deployment of one verified definition.
@extract(verum)
@extract(coq)
@extract(lean)
public theorem div_uniqueness(
    a: Int,
    b: Int { b != 0 }
) -> Int { a / b }
```

Để xem hướng dẫn đầy đủ — ma trận độ phủ, vết kiểm toán, các lỗi thường gặp và tích hợp đường ống xây dựng — hãy xem **[Kiểm chứng → Trích xuất chương trình](/vi/docs/verification/program-extraction)**.

Các giá trị mặc định toàn dự án và ghi đè theo từng mô-đun nằm trong mục `[verify]` của `verum.toml` — xem **[tham chiếu → verum.toml](/vi/docs/reference/verum-toml#verify-formal-verification)**.

## FFI và nền tảng {#ffi-and-platform}

| Thuộc tính | Đối tượng | Ngữ nghĩa |
|-----------|---------|-----------|
| `@extern("C")` | fn, extern block | liên kết C |
| `@extern("C", calling_convention = "X")` | fn | ghi đè quy ước gọi hàm |
| `@export` / `@export("C")` | fn | xuất ký hiệu cho FFI |
| `@import(from = "lib", name = "sym")` | fn | nhập ký hiệu ngoại lai |
| `@link(name = "lib", kind = static \| dylib)` | module | liên kết một thư viện bên ngoài |
| `@calling_convention(C \| stdcall \| ...)` | fn | chỉ định quy ước gọi hàm |
| `@no_mangle` | fn, static | giữ nguyên tên ký hiệu để liên kết |
| `@link_name("name")` | fn | ghi đè tên ký hiệu cho trình liên kết |
| `@link_section("name")` | fn | đặt ký hiệu vào một phân đoạn ELF / Mach-O / PE được đặt tên |
| `@ownership(transfer_to = "ptr")` / `@ownership(transfer_from = "ptr")` | ffi item | chuyển giao quyền sở hữu tại ranh giới |
| `@ownership(borrow)` / `@ownership(shared)` | ffi item | quyền sở hữu được mượn hoặc dùng chung xuyên ranh giới |
| `@console` | `fn main` | Windows PE `/SUBSYSTEM:CONSOLE` (mặc định; bị bỏ qua trên hệ điều hành không phải Windows) |
| `@gui` | `fn main` | Windows PE `/SUBSYSTEM:WINDOWS` (không có cửa sổ console; bị bỏ qua trên hệ điều hành không phải Windows) |

## Đích biên dịch, điều phối và đồng thời {#target-dispatch-and-concurrency}

| Thuộc tính | Đối tượng | Ngữ nghĩa |
|-----------|---------|-----------|
| `@device(cpu)` | fn | chạy trên CPU (mặc định) |
| `@device(gpu)` | fn | định tuyến qua hạ bậc GPU |
| `@kernel` | fn | đánh dấu là nhân GPU với ngữ nghĩa khởi chạy nhân |
| `@differentiable(wrt = "x, y", mode = ...)` | fn | bật vi phân tự động (thử nghiệm) |
| `@thread_local` | static, const | vùng lưu trữ riêng cho từng luồng |
| `@lock_level(level = N)` | type | khai báo cấp độ thứ tự khóa để ngăn bế tắc (deadlock) |
| `@deadlock_detection(enabled = ..., timeout = ...)` | fn, module | bật phát hiện bế tắc tại runtime |
| `@naked` | fn | bỏ qua phần mở đầu và kết thúc hàm (chỉ dùng cho trampoline hợp ngữ) |
| `@interrupt` | fn | đánh dấu một trình xử lý ngắt |
| `@intrinsic("name")` | fn | gắn kết khai báo với một hàm nội tại VBC (mã byte Verum) do trình biên dịch cung cấp |

## Tối ưu hóa {#optimisation}

### Nội tuyến (Inlining) {#inlining}

| Thuộc tính | Đối tượng | Ngữ nghĩa |
|-----------|---------|-----------|
| `@inline` | fn | gợi ý nội tuyến (trình biên dịch tự quyết định — tương đương `@inline(suggest)`) |
| `@inline(always)` | fn | ép buộc nội tuyến tại mọi vị trí gọi |
| `@inline(never)` | fn | cấm nội tuyến (dùng cho các nhánh lỗi hiếm gặp) |
| `@inline(release)` | fn | chỉ nội tuyến trong bản dựng phát hành (release); được xử lý như `suggest` trong bản dựng gỡ lỗi (debug) |
| `@hot` | fn | đánh dấu là nhánh nóng; ưu tiên tối ưu hóa / bố cục (xung đột với `@cold`) |
| `@cold` | fn | đánh dấu là nhánh lạnh; hạ ưu tiên (xung đột với `@hot` và `@inline`) |
| `@likely` | expr, match arm | gợi ý dự đoán rẽ nhánh — nhánh có khả năng cao được chọn (xung đột với `@unlikely`) |
| `@unlikely` | expr, match arm | gợi ý dự đoán rẽ nhánh — nhánh ít có khả năng được chọn (xung đột với `@likely`) |

### Vòng lặp và vector hóa {#loops-vectorisation}

| Thuộc tính | Đối tượng | Ngữ nghĩa |
|-----------|---------|-----------|
| `@unroll(N)` | loop | trải vòng lặp `N` lần lặp (xung đột với `@no_unroll`) |
| `@unroll(full)` | loop | trải toàn bộ vòng lặp |
| `@no_unroll` | loop | ngăn trải vòng lặp (xung đột với `@unroll`) |
| `@vectorize` | loop, fn | bật tự động vector hóa (mặc định — tương đương `@vectorize(auto)`) |
| `@vectorize(force)` | loop, fn | ép buộc vector hóa; phát chẩn đoán nếu vòng lặp không thể vector hóa |
| `@vectorize(width: N)` | loop, fn | gợi ý độ rộng SIMD tùy chọn (ví dụ 4, 8, 16); độc lập với chế độ |
| `@simd` / `@simd(prefer)` / `@simd(never)` | loop, fn | bí danh vector hóa SIMD cho `@vectorize` |
| `@no_vectorize` | loop, fn | tắt hoàn toàn việc vector hóa (xung đột với `@vectorize`) |
| `@no_alias` | loop, fn, param | khẳng định các con trỏ không trỏ trùng vùng nhớ (alias) |
| `@ivdep` | loop | khẳng định không có phụ thuộc dữ liệu giữa các lần lặp |
| `@parallel` | loop | đánh dấu để thực thi vòng lặp song song |
| `@reduce(op)` | loop | khai báo một toán tử rút gọn (`add`, `multiply`, `min`, `max`, `bitand`, `bitor`, `bitxor`, `and`, `or`, hoặc các ký hiệu toán tử tương ứng) |
| `@prefetch(access = read \| write, locality = N)` | stmt, expr | gợi ý nạp trước vào bộ nhớ đệm (cache); `locality` từ 0–3 (0 = luồng tuần tự; 3 = tính cục bộ theo thời gian cao) |
| `@assume(expr)` | stmt, expr | cung cấp một vị từ giả định để tối ưu hóa |
| `@access_pattern(sequential \| random \| streaming)` | field, expr | khai báo mẫu truy cập để tối ưu hóa bố cục / nạp trước |

### Sinh mã {#code-generation}

| Thuộc tính | Đối tượng | Ngữ nghĩa |
|-----------|---------|-----------|
| `@optimize(none \| size \| speed \| balanced)` | fn, module | ghi đè mức độ tối ưu hóa |
| `@multiversion` | fn | phát ra nhiều phiên bản để điều phối theo tính năng CPU |
| `@cpu_dispatch(features)` | fn | bảng điều phối theo từng tính năng của CPU đích |
| `@target_cpu("name")` | fn, module | nhắm tới một CPU cụ thể (ví dụ `"native"`, `"znver3"`, `"apple-m1"`) |
| `@target_feature("+f1,-f2")` | fn | bật hoặc tắt các tính năng CPU cụ thể |
| `@black_box` | expr | rào cản tối ưu hóa ngăn việc gấp hằng số xuyên qua một giá trị đo hiệu năng |
| `@optimize_barrier` | stmt | ngăn trình biên dịch sắp xếp lại lệnh qua một câu lệnh |
| `@const_eval` / `@const_fold` / `@const_prop` | fn | ép buộc ước lượng / gấp hằng số / lan truyền hằng số tại thời điểm biên dịch |
| `@deterministic_fp` / `@deterministic_fp(strict)` | fn | ngữ nghĩa dấu phẩy động tái lập chính xác từng bit — xem [An toàn](#safety) |

### LTO và liên kết {#lto-linkage}

| Thuộc tính | Đối tượng | Ngữ nghĩa |
|-----------|---------|-----------|
| `@no_lto` | fn, module | loại trừ khỏi tối ưu hóa thời điểm liên kết (LTO) |
| `@lto(always)` | fn, module | ép buộc LTO ngay cả trong bản dựng gỡ lỗi (debug) |
| `@lto(thin)` | fn, module | sử dụng Thin LTO cho đơn vị này |
| `@visibility(hidden \| default \| protected)` | fn | khả năng hiển thị của ký hiệu |
| `@linkage(external \| internal \| private \| weak \| linkonce \| linkonce_odr \| common \| available_externally)` | fn | liên kết chi tiết (`weak` / `linkonce*` / `common` hợp nhất các bản sao trùng lặp) |
| `@weak` | fn | viết tắt cho `@linkage(weak)` |
| `@noreturn` | fn | hàm không bao giờ trả về (panic, hủy tiến trình hoặc lặp vô hạn) |
| `@section("name")` | fn | đặt ký hiệu vào một phân đoạn của trình liên kết có tên |

### PGO (tối ưu hóa dựa trên hồ sơ chạy) và điều khiển mô-đun {#pgo-profile-guided-optimisation-and-module-control}

| Thuộc tính | Đối tượng | Ngữ nghĩa |
|-----------|---------|-----------|
| `@profile(application \| systems \| research)` | module | khai báo hồ sơ ngôn ngữ của mô-đun |
| `@feature(enable: ["..."])` | module | bật các tính năng ngôn ngữ chọn tham gia cho mô-đun |
| `@no_implicit_prelude` | module | tắt việc tự động nhập prelude ngầm định |
| `@frequency(N)` | fn | số lần gọi kỳ vọng mỗi giây do người dùng cung cấp khi chưa có dữ liệu PGO |
| `@branch_probability(P)` | expr, match arm | xác suất rẽ nhánh do người dùng cung cấp (`0.0`–`1.0`) |

### Kỷ luật tầng thực thi {#tier-discipline}

| Thuộc tính | Đối tượng | Ngữ nghĩa |
|-----------|---------|-----------|
| `@llvm_only` / `@llvm_only(reason = "...")` | fn | hàm không thể chạy trong trình thông dịch VBC (mã byte Verum) Tầng 0; `--tier=interpret` sẽ từ chối các lời gọi đi tới hàm này |
| `@vbc_direct_lowering` | fn (intrinsic) | dấu hiệu nội bộ chưa đăng ký (không phải thuộc tính hướng tới người dùng; phát ra `W0400` trong mã nguồn) |
| `@requires_runtime` | fn | dấu hiệu chưa đăng ký (chưa được triển khai; phát ra `W0400` trong mã nguồn) |

## Kiểm thử {#testing}

| Thuộc tính | Đối tượng | Ngữ nghĩa |
|-----------|---------|-----------|
| `@test` | fn (không đối số) | đăng ký làm kiểm thử đơn vị; đạt khi và chỉ khi hàm trả về mà không panic |
| `@property` | fn (tham số có kiểu) | kiểm thử theo thuộc tính — bộ khung kiểm thử cấp đầu vào ngẫu nhiên (mặc định 256) và thu gọn (shrink) khi thất bại. Xem **[Công cụ → Kiểm thử theo thuộc tính](/vi/docs/tooling/property-testing)**. |
| `@property(runs = N)` | fn | ghi đè số lần lặp cho mỗi thuộc tính (số nguyên dương). |
| `@property(seed = 0x…)` | fn | ghim một hạt giống (seed) tất định duy nhất cho CI hoặc để tái hiện lỗi. |
| `@test_case(args…)` | fn (tham số theo vị trí) | tham số hóa một bài kiểm thử. Lặp lại thuộc tính này sẽ mở rộng thành các ca kiểm thử riêng biệt chấp nhận các hằng `Int`, `Bool`, `Text`, và `Float`. |
| `@ignore` / `@ignore("reason")` | fn | bỏ qua trong các lần chạy thông thường; bật lại bằng `--include-ignored` hoặc `--ignored`. |
| `@should_panic` / `@should_panic(expected = "...")` | fn | bài kiểm thử chỉ đạt nếu nó gây panic (tùy chọn khớp chuỗi con của thông báo). |
| `@bench` / `@bench(group)` | fn | đăng ký làm bài đo hiệu năng (benchmark) — xem **[Công cụ → Đo hiệu năng](/vi/docs/tooling/testing#benchmarking)**. |
| `@fuzz` | fn | dấu hiệu bộ khung kiểm thử ngẫu nhiên (fuzz-harness) của VCS (chưa đăng ký trong trình kiểm tra của bộ phân tích cú pháp; phát ra `W0400`). |

## Biên dịch có điều kiện {#conditional-compilation}

| Thuộc tính | Đối tượng | Ngữ nghĩa |
|-----------|---------|-----------|
| `@cfg(feature = "X")` | bất kỳ | bao gồm nếu tính năng `X` được bật |
| `@cfg(target_os = "X")` | bất kỳ | điều kiện hệ điều hành đích (`"linux"`, `"macos"`, `"windows"`, …) |
| `@cfg(target_arch = "X")` | bất kỳ | điều kiện kiến trúc đích (`"x86_64"`, `"aarch64"`, …) |
| `@cfg(debug_assertions)` / `@cfg(debug)` / `@cfg(test)` | bất kỳ | điều kiện bản dựng gỡ lỗi hoặc kiểm thử |
| `@cfg(not(X))`, `@cfg(any(...))`, `@cfg(all(...))` | bất kỳ | các bộ tổ hợp vị từ boolean |

## Tham số, tuần tự hóa và kiểm tra hợp lệ {#parameters-serialization-and-validation}

| Thuộc tính | Đối tượng | Ngữ nghĩa |
|-----------|---------|-----------|
| `@unused` | param, field, item | tắt cảnh báo không sử dụng |
| `@must_use` | fn, type | cảnh báo nếu kết quả bị bỏ qua |
| `@validate(min_length = N, max_length = N, min = X, max = Y)` | type, field | các ràng buộc kiểm tra hợp lệ |
| `@range(min = X, max = Y)` | field | ràng buộc khoảng giá trị số |
| `@length(min = N, max = N, exact = N)` | field | ràng buộc độ dài văn bản hoặc tập hợp |
| `@pattern("regex")` | field | ràng buộc biểu thức chính quy |
| `@custom(validator_path)` | type, field | hàm kiểm tra hợp lệ tùy chỉnh |
| `@serialize(rename = "...", as = ..., with = path)` | type, field, variant | tùy chỉnh tuần tự hóa |
| `@deserialize(rename = "...", default = ..., with = path)` | type, field | tùy chỉnh giải tuần tự hóa |
| `@skip_serialize` | field | loại trừ trường khỏi quá trình tuần tự hóa |
| `@skip_deserialize` | field | loại trừ trường khỏi quá trình giải tuần tự hóa |
| `@rename(name = "...")` | field, variant | tên thay thế khi tuần tự hóa |
| `@flatten` | field | trải phẳng các trường lồng nhau khi tuần tự hóa |
| `@default` / `@default(expr)` | field, variant | giá trị mặc định khi thiếu trong quá trình giải tuần tự hóa |
| `@flag("-x")` / `@positional` | field | dấu hiệu tham số dòng lệnh của `ShellRender` |

## Đăng ký hệ thống meta {#meta-system-registration}

| Thuộc tính | Đối tượng | Ngữ nghĩa |
|-----------|---------|-----------|
| `@derive_macro("Name")` | `meta fn` | đăng ký một trình xử lý macro dẫn xuất tùy chỉnh |
| `@tagged_literal("tag")` | `meta fn` | đăng ký một trình xử lý hằng gắn thẻ tại thời điểm biên dịch (`tag#"..."`) |
| `@interpolation_handler("name")` | `meta fn` | đăng ký một trình xử lý nội suy chuỗi an toàn (`name"..."`) |
| `@const_eval` | fn | ép buộc ước lượng tại thời điểm biên dịch |
| `@llvm_only` | fn | không thể chạy trong trình thông dịch VBC (mã byte Verum) |

## Tài liệu hóa {#documentation}

| Thuộc tính | Đối tượng | Ngữ nghĩa |
|-----------|---------|-----------|
| `@doc("...")` | bất kỳ (có thể lặp lại) | chú thích tài liệu (`///` được giải cú pháp thành `@doc`) |
| `@deprecated(since = "...", use = "...", reason = "...")` | bất kỳ | đánh dấu mục là lỗi thời (deprecated) |
| `@experimental` | bất kỳ | đánh dấu API là thử nghiệm / chưa ổn định |
| `@todo` / `@todo("...")` | bất kỳ (có thể lặp lại) | đánh dấu phần triển khai chưa hoàn chỉnh |

## Giao thức và các thuộc tính khác {#protocols-and-miscellaneous}

| Thuộc tính | Đối tượng | Ngữ nghĩa |
|-----------|---------|-----------|
| `@std` / `@std(Group)` | fn | tự động cung cấp ngữ cảnh chuẩn |
| `@specialize` / `@specialize(negative = ..., rank = N)` | impl | chuyên biệt hóa triển khai giao thức |
| `@marker` | protocol | đánh dấu giao thức là giao thức đánh dấu (không có phương thức) |
| `@auto` | protocol | tự động triển khai giao thức cho các kiểu đủ điều kiện |
| `@sealed` | protocol, type | ngăn các triển khai hoặc mở rộng từ bên ngoài |
| `@prototype` | fn, module | bật suy luận kiểu nới lỏng để tạo mẫu nhanh |
| `@internal` | bất kỳ | chỉ dùng nội bộ (bị loại khỏi tài liệu được sinh tự động) |
| `@universe_poly` | fn, type | đánh dấu khai báo là đa hình theo vũ trụ kiểu |
| `@sync_cleanup` | type | ngữ nghĩa dọn dẹp đồng bộ |
| `@cap(name = "X", domain = "Y")` | fn | chưa đăng ký / không được hỗ trợ như một chú thích ủy quyền dựng sẵn; xem [giới hạn năng lực](/vi/docs/stdlib/security/capabilities). |

## Tắt hoặc nâng mức cảnh báo lint {#lint-suppression-promotion}

Ghi đè mức độ nghiêm trọng ngay trong mã nguồn cho `verum lint`. Đối số đầu tiên là tên quy tắc (khớp với các khóa trong `[lint.severity]`); `reason = "..."` là tùy chọn và được khuyến nghị.

| Thuộc tính | Đối tượng | Ngữ nghĩa |
|-----------|---------|-----------|
| `@allow("rule", reason = "...")` | bất kỳ (có thể lặp lại) | tắt các chẩn đoán của quy tắc được nêu trong phạm vi vị trí của mục |
| `@deny("rule")` | bất kỳ (có thể lặp lại) | ép quy tắc được nêu thành **lỗi (error)** trong phạm vi vị trí của mục |
| `@warn("rule")` | bất kỳ (có thể lặp lại) | ép quy tắc được nêu thành **cảnh báo (warning)** |

Ví dụ:

```verum
@allow("redundant-refinement", reason = "kept for documentation")
type Always is Int{ self >= 0 || self < 0 };

@deny("todo-in-code")
public fn release_critical() { ... }

@warn("deprecated-syntax")
fn experimental() { ... }
```

Quy tắc tắt cảnh báo cụ thể nhất (phạm vi mã nguồn nhỏ nhất) sẽ thắng khi có chồng lấn; các thuộc tính ngay trong mã nguồn luôn thắng `[lint.severity]` và các cờ CLI. Xem **[Tham chiếu → Cấu hình lint → ngăn xếp ưu tiên](/vi/docs/reference/lint-configuration#precedence-stack)**.

## Thuộc tính tư vấn Diakrisis {#diakrisis-advisory-attributes}

Các thuộc tính này chú thích cho hàm, định lý và kiểu dọc theo các trục nền tảng Diakrisis. Chúng mang tính *tư vấn* — trình biên dịch chấp nhận chúng mà không cần điều phối cứng, và việc phân tích ngữ nghĩa nằm trong `core/meta/diakrisis_attrs.vr` để các công cụ phía sau (kiểm toán, IDE, thang bậc kiểm chứng) có thể kiểm tra chúng.

Lưu ý rằng `@effect(<kind>)` ở đây là một bộ phân loại tư vấn Diakrisis — nó tách biệt với các **thuộc tính tính toán** được suy luận của Verum (`Pure`, `IO`, `Async`, `Fallible`, `Mutates`) và các **ngữ cảnh** runtime (`using [...]`).

| Thuộc tính | Đối tượng | Ngữ nghĩa |
|-----------|---------|-----------|
| `@effect(<kind>)` | fn, theorem | Bộ phân loại tư vấn Diakrisis. Các loại: `pure` \| `io` \| `state` \| `async` \| `exception` (bí danh `exn`) \| `nondet` (bí danh `non_det`) \| `quantum`. |
| `@infinity_category(<level>)` | type | Cấp độ phạm trù (∞,∞): số nguyên \| `omega` \| `omega_omega`. |
| `@autopoietic(epsilon = <str>, depth = <int>)` | fn | Tọa độ điểm bất động ε + ngân sách xấp xỉ độ sâu hữu hạn. |
| `@ludic_design` | type, value | đánh dấu một giá trị là một thiết kế ludics (cây chứng minh được ước lượng lười). |
| `@cut_elimination` / `@cut_elimination(bound = <int>)` | fn, theorem | giới hạn bước loại bỏ nhát cắt (cut-elimination) (mặc định 1000). |

Ví dụ:

```verum
@effect(io)
public fn read_config() -> Result<Config, Error> { ... }

@infinity_category(omega)
public type Topos is { ... };

@autopoietic(epsilon = "ε_construct", depth = 32)
public fn fold_autonomy(seed: Genome) -> Organism { ... }

@ludic_design
@cut_elimination
public theorem cut_admissible() -> Bool { ... }

@cut_elimination(bound = 100)
public theorem fast_cut() -> Bool { ... }
```

### Đọc các thuộc tính tư vấn {#reading-advisory-attributes}

Đọc tên và vị trí mã nguồn thông qua `Attribute.name()` và `Attribute.span()`. `first_arg()` và `get_arg(index)` mượn các đối số theo thứ tự trong mã nguồn. Đối số bị thiếu, chỉ số âm hoặc chỉ số vượt quá cuối danh sách trả về `Maybe.None`. `AttributeArg.is_named()` phân biệt đối số có tên với đối số theo vị trí. `has_name(name)`, `as_ident()`, `as_string()`, và `as_int()` kiểm tra tên đối số và loại giá trị.

`get_named_arg(name)` mượn đối số khớp đầu tiên. `named_args()` và `positional_args()` giữ nguyên thứ tự mã nguồn, bao gồm cả các phần tử trùng lặp. `as_key_values()` trả về các tên sở hữu và giá trị được mượn; `into_key_values()` tiêu thụ thuộc tính để trả về các cặp khóa-giá trị sở hữu. Cả hai đều bảo toàn các tên trùng lặp và bỏ qua các mục theo vị trí.

`as_ident_list()` sao chép các giá trị định danh từ các đối số theo vị trí và có tên theo thứ tự mã nguồn, bỏ qua các hằng chuỗi và số.

Các trình phân tích tư vấn trong `core.meta.diakrisis_attrs` (`parse_effect_attr`, `parse_infinity_category`, `parse_autopoietic`, `parse_ludic_design`, `parse_cut_elimination`) giữ lại vị trí mã nguồn được cung cấp. Ví dụ, một định danh `ExN` truyền vào `parse_effect_attr` trả về `DiakrisisEffectKind.Exception`, trong khi một hằng chuỗi có cùng cách viết trả về `Maybe.None`. Đọc các giá trị đã kiểm tra hợp lệ bằng `kind()`, `level()`, `epsilon()` và `depth()`, hoặc `bound()`.

## Thuộc tính tùy chỉnh {#custom-attributes}

Các trình xử lý thời điểm biên dịch do người dùng định nghĩa được viết bằng `meta fn` và đăng ký bằng `@derive_macro("Name")`, `@tagged_literal("tag")`, hoặc `@interpolation_handler("name")` (xem **[Ngôn ngữ → siêu lập trình](/vi/docs/language/meta/overview)**). Các bộ phân loại tư vấn cũng có thể được phân tích trực tiếp từ các giá trị `Attribute` bằng cách sử dụng `core.meta.attribute`, tương tự như cách `core.meta.diakrisis_attrs` thực hiện.

## Xem thêm {#see-also}

- **[Ngôn ngữ → thuộc tính](/vi/docs/language/attributes)** — hướng dẫn ở mức sử dụng.
- **[Ngôn ngữ → siêu lập trình](/vi/docs/language/meta/overview)** — viết các hàm meta và trình xử lý.
- **[Tham chiếu → hàm meta](/vi/docs/reference/meta-functions)** — các hàm `@name(...)` ở vị trí biểu thức.
- **[Tham chiếu → ngữ pháp](/vi/docs/reference/grammar-ebnf#2-2-visibility-and-attributes)** — các quy tắc sinh ngữ pháp cho thuộc tính.