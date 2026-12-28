---
sidebar_position: 8
title: "Kiểu dữ liệu đại số"
description: "Tài liệu Verum: Kiểu dữ liệu đại số."
locale: "vi"
canonicalId: "verification/adt-encoding"
canonicalSha256: "24bfc98ec70b2be0"
slug: "/vi/docs/verification/adt-encoding"
---

# Kiểu dữ liệu đại số {#algebraic-data-types}

Lớp kiểm chứng của Verum mã hóa các kiểu biến thể (variant type) đã
khai báo (`type T is A | B | C;`) bằng hai họ tiên đề SMT bổ sung cho
nhau: **tính rời nhau từng cặp** (pairwise disjointness) và **tính đầy
đủ** (exhaustiveness). Kết hợp lại, chúng cung cấp cho lớp SMT thông
tin hoàn chỉnh về các phần tử thuộc sort biến thể mà không cần đưa một
kiểu dữ liệu ADT chuyên biệt vào ngữ cảnh bộ giải — phép mã hóa chạy
hoàn toàn trên các hằng số nguyên không giải thích (uninterpreted
integer constants), giữ mọi truy vấn SMT nằm trong một tổ hợp lý thuyết
mà các backend xử lý tốt.

Trang này mô tả phép mã hóa, các mệnh đề mà nó hỗ trợ, và các tiên đề mà
trình kiểm chứng phát ra thay cho bạn.

## Bắt đầu nhanh {#quick-start}

Định nghĩa một kiểu tổng (`Shape`) và một hàm khớp mẫu đầy đủ thuần túy (`shape_weight`)
có các hàm tạo và phép chiếu dịch gọn sang kiểu dữ liệu đại số SMT:

```verum
type Shape is Circle(Int) | Rect(Int, Int);

pure fn shape_weight(s: &Shape) -> Int {
    match s {
        Shape.Circle(r) => r * r,
        Shape.Rect(w, h) => w * h,
    }
}

fn main() {
    let c = Shape.Circle(5);
    let r = Shape.Rect(4, 6);
    assert_eq(shape_weight(&c), 25);
    assert_eq(shape_weight(&r), 24);
    print(f"adt-encoding ok: c={shape_weight(&c)}, r={shape_weight(&r)}");
}
```

## Hợp đồng mã hóa {#the-encoding-contract}

Với mỗi khai báo biến thể ở phạm vi mô-đun

```verum
public type Color is Red | Green | Blue;
```

trình kiểm chứng phát ra — trước khi kiểm tra bất kỳ định lý nào trong
mô-đun — hai họ sự kiện:

### 1. Tính rời nhau từng cặp {#1-pairwise-disjointness}

Một tiên đề cho mỗi cặp hàm tạo phân biệt:

```
Color.Red   != Color.Green
Color.Red   != Color.Blue
Color.Green != Color.Blue
```

*N* hàm tạo sinh ra *N·(N−1)/2* tiên đề. Các tiên đề này được khẳng định
trên bộ giải trong `ProofSearchEngine::try_smt_discharge` cùng với các
điều kiện `requires` ở mức người dùng và các bất biến của thư viện
chuẩn.

### 2. Tính đầy đủ {#2-exhaustiveness}

Với mỗi tham số định lý `p: Color`, giả thuyết

```
p == Color.Red || p == Color.Green || p == Color.Blue
```

được thêm vào tập giả thuyết của nghĩa vụ trước khi mục tiêu được gửi tới
bộ giải. Kết hợp với tính rời nhau từng cặp, điều này có nghĩa là bộ giải
biết:

* `p` nhận đúng một trong các giá trị hàm tạo đã khai báo, và
* các giá trị đó phân biệt nhau từng đôi một.

Tính đầy đủ được phát ra trên cơ sở từng tham số — các tham số có kiểu
không phải kiểu biến thể sẽ không nhận thêm giả thuyết nào.

## Những gì bạn có thể chứng minh {#what-you-can-prove}

Phép mã hóa hỗ trợ mọi mệnh đề có thể biểu diễn trên các biến thể không
mang tải (nullary variants / enums):

### Tính phản xạ và đồng nhất {#reflexivity-and-identity}

```verum
theorem ctor_reflex(): Color.Red == Color.Red { proof by auto }
```

### Tính phân biệt {#distinctness}

```verum
theorem red_ne_green(): Color.Red != Color.Green { proof by auto }
```

Sử dụng tiên đề về tính rời nhau.

### Tính đầy đủ {#exhaustiveness}

```verum
theorem color_enum(c: Color):
    c == Color.Red || c == Color.Green || c == Color.Blue
{ proof by auto }
```

Sử dụng giả thuyết về tính đầy đủ cho `c`.

### Loại trừ trường hợp dựa trên phủ định {#negation-based-case-elimination}

```verum
theorem non_red_implies(c: Color) requires c != Color.Red:
    c == Color.Green || c == Color.Blue
{ proof by auto }
```

Suy ra từ tính đầy đủ cộng với `requires`.

### Khớp mẫu trên các biến thể {#pattern-matching-over-variants}

```verum
fn color_to_int(c: Color) -> Int
    ensures result == 1 || result == 2 || result == 3
{
    match c {
        Color.Red => 1,
        Color.Green => 2,
        Color.Blue => 3,
    }
}
```

Bộ dịch `match` hạ bậc biểu thức xuống một chuỗi `ite` sử dụng các tiên
đề rời nhau để lan truyền danh tính hàm tạo qua từng nhánh.

## Phạm vi và giới hạn {#scope-and-limits}

**Trong phạm vi** (tự động hóa hoàn toàn):

* Biến thể không mang tải — `type T is A | B | C;` không có tải trọng (payload).
* Các mệnh đề về bằng nhau / phân biệt từng cặp.
* Các mệnh đề về tính đầy đủ trên các hàm tạo đã khai báo.
* Biểu thức `match` với các bộ phân biệt là hằng trực tiếp hoặc tham
  chiếu hàm tạo.
* Tổ hợp của các dạng trên — các chuỗi `requires`/`ensures`, phép hội,
  phép tuyển, phép kéo theo.

**Giới hạn hiện tại** (chưa được xử lý bởi phép mã hóa hàm tạo không mang tải):

* Biến thể có đối số tải trọng — `Maybe.Some(T)`, `Cons(T, List<T>)`.
  Phép mã hóa hiện tại có thể khẳng định `Maybe.None != Maybe.Some` vì các tham chiếu
  hàm tạo là những ký hiệu SMT phân biệt, nhưng không thể phân tách một
  hạng tử `Maybe.Some(v)` và suy luận trên `v`.
* Tính bằng cấu trúc theo mô-đun đối số hàm tạo — hai hạng tử
  `Cons(1, [2,3])` bằng nhau vì các thành phần của chúng bằng nhau.
* Nguyên lý đệ quy quy nạp — `∀c: T. P(c)` được quy về lập luận theo
  từng trường hợp.

Đối với các mệnh đề đó, hãy dùng chiến lược `@verify(certified)` hoặc
thân chứng minh `proof by induction` với các thân trường hợp tường minh;
lớp bộ giải bên dưới có hỗ trợ kiểu dữ liệu ADT bản địa (được kích hoạt
qua đường dẫn SyGuS tại `@verify(synthesize)`). Verum cũng phát ra các
kiểu dữ liệu SMT thực sự cho `Type::Variant` thông qua bộ dịch kiểu —
mỗi biến thể trở thành một hàm tạo với các trường được định kiểu theo tải
trọng, và các kiểu biến thể đồng nhất về cấu trúc dùng chung cùng một
sort đã lưu đệm.

## Cách nạp sổ đăng ký {#how-the-registry-is-populated}

Khi bắt đầu mỗi lượt kiểm chứng chứng minh,
`proof_verification::variants::ProofVariants::collect` duyệt qua các khai báo
`ItemKind::Type` cục bộ và được gắn công khai có thân
`TypeDeclBody::Variant`, sau đó `ProofVariants::register_theorems`
nạp dữ liệu vào `ProofSearchEngine`:

1. **Các biến thể không mang tải hữu hạn cục bộ** (`FiniteVariant::from_declaration`
   với `constructors.len() > 1`) được đăng ký qua
   `engine.register_local_variant(finite)`, cung cấp tính rời nhau từng cặp
   giữa các hàm tạo và tính đầy đủ đóng trên mọi ngữ cảnh bộ giải
   `try_smt_discharge`.
2. **Các kiểu biến thể khác** được đăng ký qua
   `engine.register_variant_type(name, constructors)` và được lượt chi tiết hóa
   giả thuyết tra cứu khi một tham số định lý có kiểu là một biến thể.

Không mã hóa cứng cho thư viện chuẩn — cùng một bộ máy được áp dụng
không phân biệt cho các kiểu do người dùng định nghĩa, các kiểu thư viện
chuẩn (`Maybe`, `Result`) và các kiểu từ kho ngữ liệu bên ngoài.

## Tính đúng đắn {#soundness}

Phép mã hóa bảo toàn tính đúng đắn theo cấu trúc:

* Các tiên đề rời nhau phát biểu `T.A != T.B` — điều này đúng đắn đối
  với mọi phép giải thích dùng các giá trị phân biệt cho các hàm tạo cú
  pháp phân biệt, vốn là ngữ nghĩa đã khai báo của ngôn ngữ.
* Các tiên đề đầy đủ phát biểu một phép tuyển trên các hàm tạo đã khai
  báo — đúng đắn đối với mọi kiểu biến thể đóng. Verum không có các biến
  thể mở / có thể mở rộng tại lớp này.
* Các mệnh đề sai đều thất bại:
  `theorem missing_blue(c: Color): c == Color.Red || c == Color.Green { proof by auto }`
  (bỏ sót `Color.Blue`) báo cáo chính xác một phản ví dụ `c = Color.Blue`.

Các kiểm thử hồi quy tính đúng đắn bằng định lý sai xác minh rằng việc bỏ sót
bất kỳ hàm tạo nào đã khai báo sẽ khiến nghĩa vụ bị từ chối kèm theo biến thể
bị thiếu làm phản ví dụ.

## Chỉ dẫn hiện thực hóa {#implementation-pointers}

* Mô-đun `proof_verification::variants` (`crates/verum_compiler/src/phases/proof_verification/variants.rs`):
  * `ProofVariants::collect(module, mounted)` — thu thập các khai báo biến thể cục bộ và được gắn (mounted).
  * `ProofVariants::register_theorems(engine)` — đăng ký các biến thể cục bộ hữu hạn và các kiểu biến thể lên bộ máy tìm kiếm chứng minh.
  * `ProofVariants::register_reflection(registry)` — đăng ký tên các kiểu biến thể cho phản chiếu tinh chỉnh.
* Mô-đun `proof_search`:
  * `ProofSearchEngine::register_local_variant` — đăng ký tính rời nhau và tính đầy đủ cho biến thể hữu hạn.
  * `ProofSearchEngine::register_variant_type` — sổ đăng ký biến thể.
  * `try_smt_discharge` — điểm khẳng định.
* Mô-đun `translate`:
  * Nhánh truy cập trường phân biệt `Type.Variant` (bên nhận viết hoa)
    với truy cập trường bản ghi, để cả hai vế của `c == Color.Red` cùng
    chỉ định một ký hiệu SMT.

## Đọc thêm {#further-reading}

* [Định tuyến SMT](smt-routing.md) — cách các bộ điều hợp bộ giải được điều phối.
* [Phản chiếu tinh chỉnh](refinement-reflection.md) — khai triển hàm người dùng ở mức bộ giải.
* [Chứng minh](proofs.md) — bề mặt chiến thuật và các dạng thân chứng minh.
