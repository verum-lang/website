---
sidebar_position: 8
title: Một dịch vụ, mọi tính năng
description: Một registry gói được xây dựng bằng những tính năng mà Verum có còn hầu hết ngôn ngữ khác thì không — mỗi tính năng đều chứng tỏ giá trị trên một quy tắc thực tế.
locale: "vi"
canonicalId: "guides/one-service-every-feature"
canonicalSha256: "2a47cf1b54d0705f"
slug: "/vi/docs/guides/one-service-every-feature"
---

# Một dịch vụ, mọi tính năng {#one-service-every-feature}

Một registry gói là nơi lý tưởng để thấy Verum sinh ra để làm gì. Nó có những quy tắc
quan trọng và dễ phát biểu: một phiên bản đã xuất bản không bao giờ đi
lùi, một token tải lên chỉ được tiêu thụ một lần, một chữ ký phải được ghi nhận,
thời gian là một đầu vào thay vì một sự thật ngầm định xung quanh. Mọi quy tắc dưới đây đều được
biểu diễn trong hệ thống kiểu hoặc được chứng minh bởi trình biên dịch, và mỗi phần
đều chỉ ra phương án thay thế sẽ phải trả giá những gì.

Không có gì ở đây là lý thuyết suông — các đoạn mã dưới đây là những trích đoạn
trọng tâm từ một dịch vụ registry gói có thể biên dịch và chạy được, lược bỏ
phần mã nền về lưu trữ và hàm trợ giúp khi không liên quan đến tính năng đang
trình bày.

## Bất biến nằm ngay trong kiểu dữ liệu {#the-invariant-lives-in-the-type}

```verum
type Component is n: Int where n >= 0;

type Version is {
    major: Component,
    minor: Component,
    patch: Component,
};
```

Một *kiểu tinh chỉnh* mang theo vị từ của chính nó. `Component` không phải là "một `Int`
mà chúng ta kiểm tra hợp lệ trong hàm khởi tạo" — nó chính là tập hợp các số nguyên không
âm, và trình biên dịch biết điều đó ở mọi nơi kiểu này xuất hiện.

Phương án thay thế là một hàm khởi tạo thông minh kèm theo một chú thích, và bất biến đó
lại phải được thiết lập lại ở từng nơi sử dụng vì kiểu dữ liệu đã quên mất
nó rồi.

## Quy tắc cốt lõi được chứng minh, không chỉ kiểm thử {#the-central-rule-is-proved-not-tested}

```verum
pure fn rank(v: Version) -> Int
    ensures result >= 0
{
    v.major * 1000000 + v.minor * 1000 + v.patch
}

pure fn bump_patch(v: Version) -> Version
    ensures result.patch > v.patch
{
    Version { major: v.major, minor: v.minor, patch: v.patch + 1 }
}
```

`ensures` được bộ máy kiểm chứng hình thức giải phóng cho **mọi**
đầu vào. Một bộ kiểm thử chỉ lấy mẫu; cách này thì không.

Cả hai hàm đều mang theo các sự kiện ở cấp độ bản ghi vượt qua ranh giới chứng minh:

- `rank` nhận một bản ghi có các *trường* mang tinh chỉnh (`v.major >= 0`,
  `v.minor >= 0`, `v.patch >= 0`). Trình kiểm chứng lan truyền từng tinh chỉnh
  của trường vào ngữ cảnh chứng minh để tổ hợp tuyến tính được chứng minh là
  không âm mà không cần lặp lại các ràng buộc trong `requires`.
- `bump_patch` trả về một literal bản ghi và phát biểu hậu điều kiện trên
  một trường của `result`. Các bộ khởi tạo `field: value` tường minh trong một
  literal bản ghi được trả về sẽ ràng buộc trực tiếp từng trường của `result`, nên
  `result.patch > v.patch` cũng được giải phóng tĩnh hoàn toàn.

Khi một hậu điều kiện không thỏa mãn, trình biên dịch không chỉ đơn thuần từ chối —
nó trả lại chính những giá trị làm gãy điều kiện đó:

```
✗ bump: Failed
   Counterexample:
     major = 0
     result = 1
   Violates: postcondition violation
```

Đó là sự khác biệt giữa "chứng minh của bạn thất bại" và "đây là
phản ví dụ của bạn."

## Tiêu thụ token là một thuộc tính thời điểm biên dịch {#spending-a-token-is-a-compile-time-property}

```verum
type affine UploadToken is { nonce: Int };

fn publish(store: &mut MemStore, name: Text, next: Version, token: UploadToken) -> Bool {
    let spent = token.nonce;
    // …
}
```

Phát lại một token xuất bản là một cuộc tấn công chuỗi cung ứng. `affine` biến
lần sử dụng thứ hai thành một **lỗi biên dịch**, bị bắt ngay tại nơi sai sót được viết ra —
thay vì một ràng buộc duy nhất được phát hiện ở phía bên kia của một
lời gọi mạng, sau khi yêu cầu thứ hai đã được chấp nhận.

## Làm mất bản ghi kiểm toán cũng là một lỗi biên dịch {#losing-an-audit-record-is-also-a-compile-error}

```verum
type linear Receipt is { entry: Int };
```

Verum tách bạch hai nghĩa vụ mà hầu hết các ngôn ngữ gộp làm một:

| Bổ ngữ | Nghĩa vụ | Bỏ rơi giá trị |
|---|---|---|
| `affine` | tối đa một lần | được phép — client đã từ bỏ |
| `linear` | đúng một lần | **bị từ chối** — bản ghi sẽ bị thất lạc |

```
error<E303>: linear value `r` must be consumed exactly once
```

Ngữ nghĩa di chuyển (move semantics) của Rust cho bạn dòng đầu tiên. Dòng thứ hai — một giá trị
không thể bị âm thầm vứt bỏ — là thứ mà một nhật ký minh bạch cần, và đó là
một bảo đảm hoàn toàn khác.

## Trình biên dịch quyết định thế nào là thuần túy {#the-compiler-decides-what-is-pure}

```verum
pure fn name_is_valid(n: PackageName) -> Bool {
    let len = n.text.len();
    len > 0 && len <= 64
}
```

Các thuộc tính tính toán — bao gồm `Pure`, `IO`, `Async`, `Fallible`,
`Mutates`, `Spawns`, `Divergent` và `FFI` — được **suy diễn từ phần
thân hàm**. `pure` không phải là lời hứa mà trình biên dịch tin theo cảm tính; nó là một
khẳng định được kiểm tra chặt chẽ:

```
pure fn a() -> Int { print("x"); 1 }         E503 … side effects: IO
pure fn b() -> Int { impure_helper() }       E503 … side effects: IO
pure fn c() -> Int { spawn { 1 }; 2 }        E503 … side effects: Spawns
pure fn d(x: &mut Int) -> Int { *x = 1; 1 }  E503 … side effects: Mutates
```

Lưu ý điều gì *không* bị từ chối: một `pure fn` có thể gán cho các biến cục bộ của chính nó. Một
vòng lặp tích lũy vào `let mut acc` cũng thuần túy hệt như phép fold mà nó được viết
bung ra, vì không bên gọi nào quan sát được nó. Các thuộc tính tính toán theo dõi
các tác dụng phụ có thể quan sát được, chứ không phải tính khả biến về mặt cú pháp.

Trong Haskell, sự phân tầng này được làm thủ công bằng monad transformer. Ở đây nó
được suy diễn tự động, và chú thích được đối chiếu với kết quả suy diễn.

## Thời gian là một đầu vào, không phải một sự thật ngầm định {#time-is-an-input-not-an-ambient-fact}

```verum
context Clock {
    fn now(&self) -> Int;
}

fn stamp(version: Int) -> Stamped using [Clock] {
    Stamped { version: version, at: Clock.now() }
}

fn main() {
    provide Clock = FixedClock { at: 1700000000 };
    let s = stamp(3);
}
```

Mệnh đề `using [Clock]` là một phần của chữ ký hàm: người đọc thấy ngay những
năng lực môi trường nào một hàm cần, và một bài kiểm thử có thể cung cấp một đồng hồ cố định
mà không cần chạm vào mã đang được kiểm thử.

Đây là tiêm phụ thuộc (dependency injection) dưới dạng một cấu trúc ngôn ngữ thay vì một
framework. Không container, không biến toàn cục, không reflection — và yêu cầu
hiện rõ ngay trong kiểu.

## Kích thước là một phần của kiểu dữ liệu {#a-size-is-part-of-the-type}

Một registry lưu trữ các mã băm (digest). Một mã băm đầy đủ dài 32 byte còn bản xem trước hiển thị
dài 8 byte, và việc trộn lẫn chúng là dạng lỗi dẫn đến cảnh hai
gói dùng chung một địa chỉ.

```verum
type Digest<const N: Int> is { bytes: List<Int> };

pure fn address_of(d: Digest<32>) -> Int { 32 }
pure fn preview_width(d: Digest<8>) -> Int { 8 }
```

Truyền bản ngắn vào nơi đòi hỏi bản dài là một lỗi biên dịch,
và trình biên dịch chỉ rõ độ dài nào bị lệch:

```
error<E400>: Type mismatch: expected '32', found '8'
```

Không phải assert lúc chạy, không phải chú thích phía trên hằng số, không phải quy ước duyệt mã.
C++ đạt được điều này bằng template và trả giá bằng thông báo lỗi;
hầu hết các ngôn ngữ khác hoàn toàn không đạt được.

## Một khẳng định về thiết kế là một khai báo {#a-claim-about-the-design-is-a-declaration}

`requires` và `ensures` mô tả những gì một hàm đơn lẻ cam kết. Chúng
không thể mô tả những gì toàn bộ thiết kế bảo đảm — "một lần xuất bản lại
không bao giờ có thể đẩy một gói đi lùi" là một khẳng định về *mối quan hệ*
giữa hai thao tác, và không có hàm đơn lẻ nào để gắn nó vào.

Trong hầu hết các ngôn ngữ, khẳng định như vậy nằm trong tài liệu thiết kế rồi dần sai lệch.
Ở đây nó là một khai báo mà trình biên dịch trực tiếp giải phóng:

```verum
pure fn rank(major: Int, minor: Int, patch: Int) -> Int
    requires major >= 0, minor >= 0, patch >= 0
    ensures result >= 0
{
    major * 1000000 + minor * 1000 + patch
}

theorem minor_outranks_any_patch(major: Int, minor: Int, patch: Int)
    requires major >= 0, minor >= 0, patch >= 0, patch < 1000
    ensures rank(major, minor + 1, 0) > rank(major, minor, patch)
{
    proof by smt
}
```

Định lý thứ hai chính là quy tắc mà một registry hay làm sai khi đóng gói một
phiên bản vào một số nguyên với quá ít chỗ: `1.2.1000` không được phép
vượt mặt `1.3.0`. Khi viết thành định lý, bề rộng trường trở thành một thuộc tính *đã được chứng minh*
của phép mã hóa thay vì một chú thích bên cạnh hằng số —
hãy thử đổi số `1000` trong `rank` và bản build sẽ dừng ngay lập tức.

Một phép chứng minh không thể thất bại thì chẳng chứng minh được gì, nên đây là phép đối chứng.
Nới rộng giới hạn lên `patch < 2000` sẽ chấp nhận `patch = 1500`, khẳng định
không còn đúng nữa, và định lý bị từ chối:

```
✓ theorem patch_bump_moves_forward: Proved
✗ theorem minor_outranks_any_patch: Failed
```

Các định lý được giải phóng tại thời điểm biên dịch. Không có gì chạy chúng lúc thực thi; thứ chạy là
mã thông thường dựa trên những gì chúng đã thiết lập.

## Ba tầng tham chiếu, lựa chọn theo từng vị trí sử dụng {#three-tiers-of-reference-chosen-per-use}

Một mirror của registry cấp phát các byte gói. Sao chép chúng cho mỗi yêu cầu thì
lãng phí; phát ra con trỏ thô là cách các mirror lãnh CVE. Hầu hết
các ngôn ngữ trả lời bài toán đó một lần cho toàn bộ chương trình:

- bộ thu gom rác — an toàn, và bạn phải trả phí trên mọi lần cấp phát mãi mãi;
- C — miễn phí, và lập luận an toàn nằm trong một quy ước duyệt mã;
- Rust — miễn phí và an toàn, nhưng vòng đời phải chứng minh được ở từng bước,
  nên những cấu trúc nó không chứng minh được thì không thể biểu diễn.

Verum biến nó thành quyết định trên từng tham chiếu, với mặc định an toàn:

```verum
type Blob is { name: Text, size: Int };

// tầng 0 — không cần viết gì thêm, và tham chiếu được kiểm tra thế hệ
pure fn describe(b: &Blob) -> Text { b.name }

// tầng 1 — cùng phép truy cập nhưng bước kiểm tra đã bị loại bỏ NHỜ CHỨNG MINH
pure fn size_of(b: &checked Blob) -> Int { b.size }
```

| Tầng | Cú pháp | Chi phí | Ai gánh vác lập luận |
|---|---|---|---|
| 0 | `&T` | ngân sách `< 15 ns` | runtime — một phép so sánh thế hệ khi giải tham chiếu |
| 1 | `&checked T` | 0 | trình biên dịch — phân tích thoát (escape analysis) đã chứng minh |
| 2 | `&unsafe T` | 0 | chính bạn, và điều đó được ghi rõ ràng |

`&checked` là một khẳng định mạnh hơn `&T`, chứ không phải yếu hơn: một tham chiếu
mà trình biên dịch không thể chứng minh thì **không thể viết theo cách đó**.

```verum
fn leak() -> &checked Blob {
    let local = Blob { name: "pkg", size: 1 };
    &checked local        // error<E312>: `local` does not live long enough
}
```

Tập hợp tầng cũng đóng kín — `&totallyfake T` là một lỗi phân tích cú pháp, không phải một
bổ ngữ lạ bị âm thầm bỏ qua.

Điều quan trọng nằm ở chiều của gánh nặng chứng minh. Tầng 0 là thứ bạn nhận được khi
không viết gì thêm, vì thế trường hợp chưa cân nhắc vẫn là trường hợp an toàn, còn việc hạ xuống
một tầng rẻ hơn luôn có chủ đích, mang tính cục bộ, và hiện rõ với người đọc.

## Tất cả cộng lại tạo nên điều gì {#what-this-adds-up-to}

Mỗi tính năng ở trên đều thay thế cho một thứ gì đó: một chú thích kiểm tra hợp lệ, một bài kiểm thử
lấy mẫu, một ràng buộc cơ sở dữ liệu, một quy ước duyệt mã, một framework mock, một biến toàn cục.
Đó chính là mấu chốt — không phải ngôn ngữ có nhiều tính năng, mà là mỗi tính năng đều đảm nhận trọn vẹn
một công việc mà phương án thay thế đang làm một cách dở dang.
