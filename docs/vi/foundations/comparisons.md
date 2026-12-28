---
sidebar_position: 4
title: So sánh với các ngôn ngữ khác
description: Vị thế của Verum khi đặt cạnh Rust, OCaml, Swift, Idris, Dafny và F*.
locale: "vi"
canonicalId: "foundations/comparisons"
canonicalSha256: "bbc4b8098ac2a3b4"
slug: "/vi/docs/foundations/comparisons"
---

# So sánh Verum với các ngôn ngữ khác {#how-verum-compares}

Bản định vị Verum khi đặt cạnh những ngôn ngữ mà Verum kế thừa ý tưởng
và thu hút nhiều người dùng nhất. Các đánh giá ở đây mang tính thẳng thắn:
khi một ngôn ngữ khác là lựa chọn phù hợp hơn cho một bài toán cụ thể,
trang này sẽ nói rõ điều đó.

## Bắt đầu nhanh {#quick-start}

Xem sự kết hợp đặc trưng của Verum — các kiểu ngữ nghĩa, ràng buộc tinh chỉnh, và cơ chế tiêm phụ thuộc tường minh `using [...]` — chạy trong một chương trình ngắn gọn:

```verum
/// Verum's distinct combination in one compact program: semantic types, refinement, and explicit context DI.
context Ticker {
    fn now_ms(&self) -> Int;
}

type FixedTicker is { ms: Int };

implement FixedTicker {
    fn now_ms(&self) -> Int { self.ms }
}

type PositiveBudget is Int{> 0};

fn remaining_ms(deadline: Int, budget: PositiveBudget) -> Int using [Ticker] {
    let elapsed = Ticker.now_ms();
    if deadline > elapsed { deadline - elapsed } else { budget }
}

fn main() {
    provide Ticker = FixedTicker { ms: 100 };
    let rem = remaining_ms(250, 50);
    assert_eq(rem, 150);
    print(f"remaining_ms={rem}");
}
```

## Bộ chọn nhanh: ngôn ngữ nào cho khối lượng công việc nào {#which-language-for-which-workload}

| Khối lượng công việc | Lựa chọn phù hợp nhất | Lý do |
|---|---|---|
| Dịch vụ hệ thống được kiểm chứng, API, bộ phân tích cú pháp, engine DB/mật mã không cần chú thích thời gian sống | **Verum** | LLVM AOT gốc + an toàn CBGR + kiểu tinh chỉnh hạng nhất, ngữ cảnh và kiểm chứng SMT từng phần |
| Mã thời gian thực cứng / nhân hệ điều hành đòi hỏi hệ sinh thái kiểm tra mượn trưởng thành ngay hôm nay | **Rust** | Hệ sinh thái `crates.io` trưởng thành và chuỗi công cụ borrow-checker đã được tôi luyện qua thực chiến |
| Ứng dụng và framework giao diện trên nền tảng Apple | **Swift** | Tích hợp gốc với Cocoa/SwiftUI và bộ công cụ Apple SDK |
| Toán học thuần túy kiểm chứng bằng máy & chứng minh định lý tương tác là ưu tiên hàng đầu | **Lean 4 / Idris 2 / F\*** | Hệ sinh thái trợ lý chứng minh chuyên dụng và thư viện chiến thuật phong phú |
| Giảng dạy hoặc kiểm chứng thuật toán độc lập không cần I/O hệ thống gốc | **Dafny** | Ngôn ngữ ưu tiên kiểm chứng gọn nhẹ, hướng tới các runtime được quản lý |

## Bảng tóm tắt {#tl-dr-table}

| Tính năng / Khía cạnh                | Verum              | Rust          | Swift             | OCaml            | Haskell      | Idris 2      | Dafny        | F\*         |
|--------------------------------------|--------------------|---------------|-------------------|------------------|--------------|--------------|--------------|-------------|
| Kiểu tinh chỉnh                      | hạng nhất          | không         | không             | không            | qua TH/LH    | không        | có           | có          |
| Kiểu phụ thuộc                       | Σ/Π; đường dẫn†    | const generics| không             | GADTs            | promoted kinds / type families | có | hạn chế      | có          |
| Kiểm chứng hướng SMT                 | có (định tuyến)    | qua kani      | không             | không            | LH (ngoài)   | không        | có           | có          |
| Sở hữu / mượn                        | ba tầng + CBGR     | borrow-ck     | ARC               | không            | không        | tuyến tính tùy chọn | GC    | F\*→C       |
| Thời gian sống trong chữ ký          | không              | có            | không             | không            | không        | không        | không        | không       |
| Tác dụng phụ / phụ thuộc trong chữ ký | ngữ cảnh (`using`) + `throws` + thuộc tính tính toán được suy luận (không có hiệu ứng đại số) | không* | throws | effects (OCaml 5)| IO / kiểu effect | effects | đặc tả | effects |
| Bất đồng bộ hạng nhất                | có                 | có            | có                | có (OCaml 5)     | IO           | không        | không        | không       |
| Đồng thời có cấu trúc (nursery)      | tích hợp sẵn       | crate tokio   | task groups       | lwt / eio        | stm          | không        | không        | không       |
| Giảm trừ theo quyền năng             | tích hợp sẵn       | không         | không             | không            | không        | không        | không        | không       |
| Tên thư viện chuẩn trung thực ngữ nghĩa | có              | `Vec` v.v.    | `Array` v.v.      | `list` / `array` | `[]`         | `List`       | `seq` v.v.   | `list`      |
| Từ khóa dành riêng                   | 3 cốt lõi (54 không thể ràng buộc ở vị trí ràng buộc)‡ | 52 | 70+ | 42 | ~50 | ~40 | ~50 | ~40 |
| Chuỗi hằng gắn thẻ (`sql#`, `rx#`)   | 40+ tích hợp sẵn§  | không         | không             | không            | TH           | không        | không        | không       |
| Mặc định không chi phí cho an toàn   | tự động Tầng 1     | debug_assert  | loại bỏ ARC       | —                | —            | tuyến tính tùy chọn | —     | —           |
| Mã nhị phân gốc qua LLVM             | có                 | có            | có                | có (flambda)     | GHC→LLVM     | backend LLVM | —            | trích xuất→C|
| Chứng chỉ chứng minh                 | có (chiến lược cert)| không        | không             | không            | LH (ngoài)   | có           | không        | có          |
| Cubical HoTT / đường dẫn             | phân mảnh CoreTerm†| không         | không             | không            | không        | không        | không        | không       |

\* Rust biểu thị bất đồng bộ qua `async fn` và tính thuần khiết qua `const fn`,
nhưng không có chú thích *tác dụng* (effect) hạng nhất bao quát IO, trạng thái, v.v.

† `CoreTerm` tổng quát hơn của Verum biểu diễn các phép toán cubical/đường dẫn.
Phép tính `.vproof` tối giản hỗ trợ Π/Σ và phân mảnh kiểu đồng nhất của nó; nó
không kiểm tra các dẫn xuất cubical tùy ý. Quá trình tinh chế mã nguồn, xuất
chứng minh và phạm vi thực thi phải được đánh giá riêng biệt. Xem
[tài liệu tham chiếu ranh giới nhân tin cậy](../architecture/trusted-kernel.md).

‡ Chỉ có 3 từ khóa (`let`, `fn`, `is`) là từ khóa dành riêng cốt lõi ở
mọi nơi, nhưng bộ phân tích cú pháp từ chối 54 token từ khóa ở vị trí
ràng buộc biến. Xem [Tham chiếu từ khóa](/vi/docs/reference/keywords).

§ Bảng hằng ghép hiện hành (`LiteralKind::Composite`) ánh xạ 70 cách
viết thẻ tới 43 kiểu đích phân biệt, trong đó hiện có 16 kiểu có khai báo
trong `core/`; xem cảnh báo ở mục
[Verum so với Rust](#verum-vs-rust).

---

## Verum so với Rust {#verum-vs-rust}

**Điểm chung cốt lõi**: hướng hệ thống, hệ thống kiểu mạnh, không có khoảng dừng GC,
quyền sở hữu, trừu tượng hóa không chi phí (zero-cost abstractions), sinh mã LLVM.

### Những điểm Verum khác biệt {#where-verum-differs}

**Kiểu tinh chỉnh là công dân hạng nhất.** `Int { self > 0 }` là một kiểu thực thụ,
không phải một newtype kiểm tra lúc chạy. Tương đương gần nhất trong Rust là
`typed-builder`, `assert!` lúc chạy, hoặc các công cụ bên ngoài như
[`kani`](https://model-checking.github.io/kani/) và
[`creusot`](https://github.com/creusot-rs/creusot).

**Kiểu phụ thuộc.** `type SizedVec is n: Int, data: [Int; n];` diễn đạt
«độ dài `n`, dữ liệu gồm đúng `n` giá trị `Int`» — trình biên dịch có thể chứng minh
truy cập chỉ mục là an toàn. Rust có const generics với nhiều hạn chế đáng kể
(không có kiểu trả về phụ thuộc, không tương tác với kiểu tinh chỉnh).

**Kiểm chứng dựa trên SMT là một pha của trình biên dịch.** Verum tích hợp
một backend SMT như một pha biên dịch hạng nhất; `@verify(formal)` thuộc về
ngữ pháp, không phải móc nối công cụ ngoài. (Phần cài đặt điều phối các nghĩa vụ
tới các bộ điều hợp bộ giải thông qua bộ định tuyến quyền năng.) Trong Rust,
kiểm chứng dựa trên SMT nằm ở các công cụ bên ngoài phải phân tích cú pháp lại mã nguồn.

**Tham chiếu ba tầng.** Verum có `&T` (được quản lý, kiểm tra CBGR,
ngân sách thiết kế `< 15 ns`), `&checked T` (trình biên dịch chứng minh, 0 ns), `&unsafe T`
(lập trình viên chứng minh, 0 ns). Rust có `&T` (kiểm tra mượn, 0 ns) và
`unsafe` (lập trình viên chứng minh). Mô hình một tầng của Rust chặt chẽ hơn ở mức
mã nguồn — CBGR chấp nhận nhiều mẫu mà trình kiểm tra mượn của Rust từ chối.
Mô hình một tầng của Rust cũng đơn giản hơn.

**Không có thời gian sống (lifetime) trong chữ ký hàm.** Bộ đếm thế hệ của CBGR
hấp thụ phần lớn những gì thời gian sống biểu thị. `fn head<T>(xs: &List<T>) -> &T` —
không có `'a`. Điều này giúp chữ ký gọn hơn và khiến mã tổng quát bậc cao
dễ viết hơn đáng kể. Chi phí đánh đổi: bước kiểm tra CBGR lúc chạy (Tầng 0).

**Tên thư viện chuẩn trung thực ngữ nghĩa.** `List`, `Text`, `Map` —
không phải `Vec`, `String`, `HashMap`. Xem
[Tính trung thực ngữ nghĩa](/vi/docs/foundations/semantic-honesty).

**Macro tiền tố `@`, không có hậu tố `!`.** `@derive(Clone)` thay cho
`#[derive(Clone)]`. `print("x")` là một hàm thông thường. `f"{x}"`
là một chuỗi hằng định dạng, không phải macro. Xem
[Siêu lập trình](/vi/docs/language/meta/overview).

**Ngữ cảnh tường minh.** `using [Database, Logger]` thay thế cho trạng thái
ngầm định, biến cục bộ theo luồng (thread-local) và biến toàn cục `once_cell`. Xem
[Hệ thống ngữ cảnh](/vi/docs/language/context-system).

**Kiểu quyền năng (capability types).** `Database with [Read]` là một kiểu con của
`Database` — một hàm chỉ cần quyền đọc không thể thực hiện thao tác ghi,
được chứng minh ở mức kiểu. Rust không có cơ chế tương đương.

**Chuỗi hằng gắn thẻ được tích hợp sẵn vào ngôn ngữ, không chắp vá bên ngoài.**
`sql#"..."`, `json#"..."`, `rx#"..."`, `url#"..."`, `d#"2026-04-17"`
được chính trình biên dịch tách từ vựng và định kiểu; tương đương gần nhất của Rust
là các macro bên ngoài và xác thực bằng `proc-macro` theo từng crate.

:::warning{title="Phần lớn chúng chưa tạo ra giá trị sử dụng được ở thời điểm hiện tại"}

Trên nhánh `LiteralKind::Composite` hiện hành, trình biên dịch nhận diện 70
cách viết thẻ ánh xạ tới 43 kiểu phân biệt, và **16 trong số các kiểu đó tồn
tại trong `core/` — 27 kiểu thì không**. `d#"2026-04-17"` được định kiểu là
`DateTime` và `url#"..."` được định kiểu là `Uri`, cả hai đều không được
`core/` khai báo nên không thể gọi bất kỳ thao tác nào trên chúng; `sql#"..."`
được định kiểu là `SqlQuery`, cũng vắng mặt tương tự. Trong số các thẻ có kiểu
hậu thuẫn, `sh#"..."` (`sh`/`shell`/`bash`) hạ tầng trực tiếp thành
`ShellCommand.new(...)` kèm thoát ký tự đối số, trong khi phần lớn các thẻ khác
vẫn lưu văn bản thuần lúc chạy — với các hệ quả đã được ghi nhận tại
[cookbook/regex](/vi/docs/cookbook/regex).

Ba trong số năm dạng được nêu ở đoạn trên thuộc nhóm thiếu kiểu đó. Bạn có thể
tự kiểm tra bất kỳ dạng nào theo cùng một cách — câu trả lời nằm trọn trong
phép thử này:

```bash
grep -rnE '^ *(public |pub )?type +DateTime\b'  core/ --include='*.vr'
grep -rnE '^ *(public |pub )?type +JsonValue\b' core/ --include='*.vr'
```

Lệnh đầu tiên không in ra gì và lệnh thứ hai in ra một khai báo. Số lượng
nêu trên là có thật và việc tách từ vựng là có thật; còn giá trị đã định kiểu
ở đầu ra thì phần lớn chưa có.
:::

### Khi nào Rust là lựa chọn đúng {#when-rust-is-the-right-call}

- Bạn cần hệ sinh thái crates.io ngay hôm nay.
- Bạn đang lập trình nhúng `no_std`, nơi Rust có nền tảng trưởng thành.
- Nhóm của bạn đã rất thành thạo Rust và dự án không hưởng lợi đáng kể từ
  kiểu tinh chỉnh.
- Bạn muốn một hệ thống kiểu đơn giản hơn nhưng vẫn bắt được lỗi sở hữu bộ nhớ.

---

## Verum so với Swift {#verum-vs-swift}

**Điểm chung cốt lõi**: có sẵn cơ chế đếm tham chiếu kiểu ARC (`Shared<T>`),
mệnh đề `throws` trên hàm, khớp mẫu (pattern matching), giao thức (protocol).

### Những điểm Verum khác biệt {#where-verum-differs-1}

- **Tham chiếu ba tầng so với ARC đồng nhất.** Tầng 0 của Verum là CBGR
  (không phải ARC); `Shared<T>` có tồn tại nhưng mang tính tùy chọn (opt-in).
- **Kiểu tinh chỉnh.** Swift không có.
- **Trừu tượng hóa kiểu và tính phụ thuộc.** `some P` của Swift ẩn một kiểu cụ thể
  nhưng vẫn giữ nguyên danh tính của nó; `any P` là một vùng chứa tồn tại
  (existential container) có kiểu nền bên dưới có thể thay đổi. Không nên đồng nhất
  cả hai với các cấu trúc Π/Σ chỉ mục theo giá trị của Verum. Đây là những cơ chế
  khác nhau, không phải một thang bậc về sức mạnh. Xem
  [Opaque and boxed protocol types của Swift](https://docs.swift.org/latest/documentation/the-swift-programming-language/opaquetypes/).
- **Kiểm chứng SMT.** Swift không có.
- **Thư viện chuẩn trung thực ngữ nghĩa.** `Array`, `String`, `Dictionary`
  của Swift thiên về trung thực theo cách vận hành (operational-honest).
- **3 từ khóa dành riêng cốt lõi.** Swift có hơn 70 từ khóa; Verum dành riêng
  3 từ khóa cốt lõi (`let`, `fn`, `is`), trong khi 54 token từ khóa không thể
  dùng ở vị trí ràng buộc biến (xem
  [Tham chiếu từ khóa](/vi/docs/reference/keywords)).

### Khi nào Swift là lựa chọn đúng {#when-swift-is-the-right-call}

- Phát triển ứng dụng iOS / macOS.
- Bạn muốn tính dự đoán được của ARC và hệ sinh thái Apple.

---

## Verum so với OCaml {#verum-vs-ocaml}

**Điểm chung cốt lõi**: khung cú pháp họ ML, các biến thể cùng khớp mẫu,
suy diễn kiểu, biên dịch nhanh, khả năng biểu đạt ưu tiên hàm (functional-first).

### Những điểm Verum khác biệt {#where-verum-differs-2}

- **Quyền sở hữu và tham chiếu.** OCaml dùng GC đồng nhất; Verum có
  tham chiếu ba tầng và không dùng GC.
- **Kiểu tinh chỉnh.** OCaml không có.
- **Kiểu phụ thuộc.** OCaml có GADT nhưng không có kiểu Σ/Π/đường dẫn.
- **Hiệu ứng đại số so với ngữ cảnh.** OCaml 5 có hiệu ứng đại số (algebraic effects) với
  bộ xử lý có thể tiếp tục (resumable handlers) và chuyển ngăn xếp dựa trên fiber.
  Verum có **ngữ cảnh dựa trên quyền năng** (`using [...]`) cùng `throws`
  tường minh — một giải pháp thay thế nhẹ hơn có chủ đích. Ngữ cảnh sử dụng
  điều phối vtable trên vùng lưu trữ cục bộ của tác vụ (~5–30 ns); chúng không
  hỗ trợ `resume`, nhưng cũng không phải trả chi phí phép toán hiệu ứng trên mỗi
  lời gọi. Sự đánh đổi này được giải thích chi tiết trong mục
  [Ngôn ngữ → Hệ thống ngữ cảnh → Ngữ cảnh *không* phải là gì](/vi/docs/language/context-system#what-contexts-are-not-a-deliberate-alternative-to-algebraic-effects).
- **Đồng thời.** Verum tích hợp sẵn đồng thời có cấu trúc (`nursery`)
  và `select`; OCaml dựa vào các thư viện `eio` / `lwt`.
- **DSL chứng minh.** OCaml không có; Verum tích hợp các định lý và chiến thuật (tactics).

### Khi nào OCaml là lựa chọn đúng {#when-ocaml-is-the-right-call}

- Bạn cần vòng lặp biên dịch mã gốc siêu nhanh mà OCaml nổi tiếng.
- Bạn muốn hiệu ứng đại số như các thành phần cơ bản trong thư viện.
- Bài toán của bạn phân rã gọn gàng trên GC; bạn không cần kiểm soát bộ nhớ mức tinh vi.

---

## Verum so với Haskell {#verum-vs-haskell}

**Điểm chung cốt lõi**: hệ thống kiểu mạnh, giàu sức biểu đạt; khuynh hướng
thuần khiết mặc định; lớp kiểu (*giao thức* trong Verum).

### Những điểm Verum khác biệt {#where-verum-differs-3}

- **Tác dụng và phụ thuộc.** `IO` của Haskell biểu diễn các hành động với
  thứ tự tuần tự tường minh; `using [...]` của Verum phơi bày các quyền năng
  ngữ cảnh bắt buộc. Truy cập phụ thuộc và tổ hợp hiệu ứng là những giao ước
  khác nhau. Một khẳng định về sức mạnh biểu đạt tương đương sẽ đòi hỏi một phép
  dịch xác định bảo toàn hành vi, hiệu ứng và bộ xử lý; ở đây không đưa ra khẳng
  định như vậy. Xem [Ngữ nghĩa I/O của Haskell](https://www.haskell.org/onlinereport/haskell2010/haskellch7.html)
  và [Hệ thống ngữ cảnh Verum](/vi/docs/language/context-system).
- **Tính lười (Laziness).** Haskell mặc định đánh giá lười. Verum đánh giá nghiêm ngặt;
  các cấu trúc dữ liệu lười là tùy chọn (opt-in).
- **Mô hình bộ nhớ.** Haskell có GC. Verum có tham chiếu ba tầng.
- **SMT / kiểm chứng.** Haskell dựa vào LiquidHaskell (một phần bổ trợ);
  Verum tích hợp SMT như một pha hạng nhất.
- **DSL chứng minh.** Haskell không có ngôn ngữ chứng minh tích hợp; Verum có
  định lý và chiến thuật.
- **Lập trình mức kiểu.** `DataKinds` của GHC nâng các kiểu dữ liệu phù hợp thành
  kind, và type families hỗ trợ các hàm ở mức kiểu. Verum cung cấp các cấu trúc
  hàm phụ thuộc và cặp phụ thuộc; biểu diễn cubical rộng hơn của nó có các ranh giới
  phân mảnh đã mô tả ở trên. Chỉ riêng những thực tế này không thiết lập quan hệ
  bao hàm nào giữa các ngôn ngữ đầy đủ. Xem
  [GHC datatype promotion](https://ghc.gitlab.haskell.org/ghc/doc/users_guide/exts/data_kinds.html).

### Khi nào Haskell là lựa chọn đúng {#when-haskell-is-the-right-call}

- Nhóm của bạn phát huy thế mạnh trong thế giới hàm lười (lazy-functional).
- Bạn cần hệ sinh thái Hackage hiện có.

---

## Verum so với Idris 2 / Agda / Coq / Lean {#verum-vs-idris-2-agda-coq-lean}

Các hệ thống này cùng chia sẻ kiểu phụ thuộc và sự tách biệt giữa dựng chứng minh
và kiểm tra chứng minh. Phép tính nền tảng, mô hình thời gian chạy và thư viện hỗ trợ
của chúng khác nhau; một bảng kiểm tính năng không phải là bảng xếp hạng sức mạnh toán học.

### Nền tảng thực tế của Lean {#lean-s-actual-baseline}

Lean kết hợp một ngôn ngữ lập trình với suy luận hình thức. Nhân của nó
kiểm tra các biểu thức tường minh, và đã có các trình kiểm tra độc lập được viết
bằng Rust và Lean. Do đó, nhiều trình kiểm tra là một kỹ thuật công nghệ phần mềm
được chia sẻ chung, không phải lợi thế độc quyền của Verum.
[Tài liệu tham chiếu nhân Lean](https://lean-lang.org/doc/reference/latest/Elaboration-and-Compilation/).

Lean cũng hỗ trợ các định nghĩa thực thi `partial` và `unsafe` với những hạn chế
tường minh khi dùng trong chứng minh. Đệ quy tổng quát trong mã ứng dụng không
đòi hỏi mọi chương trình đều phải được chứng minh là toàn phần (total).
[Tài liệu tham chiếu đệ quy của Lean](https://lean-lang.org/doc/reference/latest/Definitions/Recursive-Definitions/).

Đối với cả hai hệ thống, việc chấp nhận một chứng minh và việc xác lập rằng phát biểu
của nó đúng với ý định tác giả là hai bước kiểm tra tách biệt. Các tiên đề nhập vào
và mức tin cậy đối với đánh giá mã gốc cũng thuộc về hồ sơ (profile) được chọn.
[Xác thực chứng minh Lean](https://lean-lang.org/doc/reference/latest/ValidatingProofs/).

### Hướng đi cụ thể của Verum {#verum-s-concrete-direction}

Verum hướng tới việc kết nối lập trình hệ thống, kỷ luật bộ nhớ/tham chiếu,
khế ước (contracts) và các tạo tác chứng minh trong một nền tảng ngôn ngữ thống nhất.
Các điểm mở rộng hữu ích của nó được xác định cụ thể:

| Cơ chế | Bề mặt hiện tại | Ranh giới bắt buộc |
|---|---|---|
| Phát lại biểu thức chứng minh | Chứng chỉ Π/Σ/kiểu đồng nhất đóng | Nêu rõ phép tính chính xác, phát biểu được kiểm tra và cầu nối mã nguồn được hỗ trợ |
| Nhiều chiến lược kiểm tra | Kiểm tra trực tiếp và NbE, cùng chính sách manifest | Giữ lại các phụ thuộc dùng chung và các kết quả chưa hoàn tất |
| Kiểm kê nền tảng | Phân loại trích dẫn và kiểm tra xung đột đã biết | Phân loại không tự dựng một diễn giải hay chứng minh tính nhất quán |
| Liên thông lý thuyết | Xuất chứng minh và quy thuộc khuôn khổ (framework) | Tách biệt khung phát biểu với các dẫn xuất đã được dịch |
| Kiểm chứng ứng dụng | Khế ước, định tuyến bộ giải và công cụ thực thi | Chỉ rõ độ tin cậy của bộ giải và các nghĩa vụ bảo toàn lúc chạy |

[Tài liệu tham chiếu ranh giới nhân tin cậy](../architecture/trusted-kernel.md)
quy định rõ những gì các giao diện này xác lập.
[Cầu nối mã nguồn](../verification/knowledge-systems.md#source-to-goal-boundary)
từ chối tường minh các dạng AST có kiểu và phạm vi mà nó không thể dịch một cách
trung thực; điều này tách biệt với việc chấp nhận các biểu thức hình thức được
cung cấp thủ công. Sự kết hợp của chúng có giá trị đối với
[tích hợp hệ tri thức](../verification/knowledge-systems.md):
các giả định, bằng chứng và hành vi thực thi có thể được giữ hiển thị cùng nhau.
Điều này không xác lập tính đúng đắn cao hơn, nền tảng mạnh hơn, hiệu năng vượt trội
hay sự tương đương tính năng hoàn toàn với một trình chứng minh khác.

### Lựa chọn công cụ {#choosing-a-tool}

Hãy dùng trình chứng minh và các thư viện đã hình thức hóa sẵn phần toán học mà
dự án của bạn phụ thuộc vào. Đánh giá Verum khi sự tích hợp ngôn ngữ ứng dụng và
các giao diện kiểm chứng tường minh của nó giải quyết một bài toán kỹ thuật cụ thể;
kiểm tra backend và phân mảnh chứng minh liên quan trên chính khối lượng công việc
của bạn. Không lựa chọn nào đòi hỏi phải coi hệ thống còn lại là một giới hạn lý thuyết.

---

## Verum so với F\* {#verum-vs-f}

**Điểm chung cốt lõi**: kiểu tinh chỉnh, kiểm chứng hướng SMT, chú trọng kiểm chứng
mang tính thực tiễn.

### Những điểm Verum khác biệt {#where-verum-differs-4}

- **Giao diện tự động hóa.** Verum phơi bày định tuyến bộ giải và các chế độ kiểm chứng.
  F\* kết hợp tự động hóa SMT với các chiến thuật Meta-F\* lập trình được;
  chỉ riêng việc chọn bộ giải không xếp hạng được sức mạnh chứng minh của chúng. Hãy so sánh
  các mục tiêu được hỗ trợ, bằng chứng được giữ lại và ranh giới tin cậy. Xem
  [chiến thuật F\*](https://fstar-lang.org/tutorial/book/part5/part5_meta.html).
- **Tích hợp hệ thống.** Verum phát triển mô hình tham chiếu ba tầng ngay bên trong
  nền tảng ngôn ngữ. F\* có nhiều lộ trình trích xuất (extraction) và các phương tiện
  lập trình mệnh lệnh đã kiểm chứng, bao gồm Pulse cho mã đồng thời. Đảm bảo về
  bộ nhớ và đồng thời của chúng phụ thuộc vào phân mảnh mã nguồn và lộ trình trích xuất
  được chọn, không chỉ đơn thuần là ngôn ngữ đầu ra.
- **Biểu diễn cubical.** `CoreTerm` tổng quát hơn của Verum chứa các phép toán cubical.
  Đây là một bề mặt mở rộng cụ thể; nó không phải lời khẳng định rằng mọi chứng minh
  cubical HoTT tùy ý đều được trình kiểm tra tối giản của nó chấp nhận hoặc được
  dịch qua mọi backend.
- **Công cụ hỗ trợ.** Verum cung cấp một LSP và các công cụ tương tác. F\* hỗ trợ cả
  Emacs lẫn VS Code, bao gồm phát triển tương tác gia tăng. Hãy đánh giá trực tiếp
  trình soạn thảo và quy trình làm việc liên quan. Tài liệu
  [tổng quan chính thức về F\*](https://github.com/FStarLang/FStar/blob/master/README.md)
  mô tả hỗ trợ trình soạn thảo, trích xuất mã và Pulse.

### Khi nào F\* là lựa chọn đúng {#when-f-is-the-right-call}

- Bạn đang viết mã hệ thống nhắm tới Low\* (mật mã học, ngăn xếp mạng)
  và thư viện chuẩn cùng các chứng minh hiện có của F\* đóng vai trò trụ cột.
- Bạn đã gắn bó sâu với hệ sinh thái F\*.

---

## Verum so với Dafny {#verum-vs-dafny}

**Điểm chung cốt lõi**: kiểu tinh chỉnh, kiểm chứng hướng SMT, kiểm chứng hướng tới
lập trình viên.

### Những điểm Verum khác biệt {#where-verum-differs-5}

- **Tích hợp thời gian chạy.** Dafny sử dụng backend biên dịch được chọn của nó;
  Verum phát triển một thời gian chạy với tham chiếu ba tầng. Hãy so sánh cụ thể các
  khế ước cấp phát bộ nhớ và kiểm chứng cho tải công việc mục tiêu.
- **Tập hợp (Collections).** Dãy (sequences), tập hợp (sets) và ánh xạ (maps) của Dafny
  là các kiểu giá trị toán học với ngữ nghĩa do ngôn ngữ định nghĩa. Biểu diễn sau
  biên dịch của chúng không rút gọn thành lớp vỏ mỏng bọc các tập hợp của ngôn ngữ đích.
  Lựa chọn đặt tên của Verum là một ưu tiên về thiết kế API, không phải một đảm bảo
  toán học mạnh hơn.
- **Đồng quy nạp (Coinduction).** Dafny hỗ trợ kiểu dữ liệu đồng quy nạp và các bổ đề lớn nhất
  (greatest lemmas). Các cơ chế đó khác biệt với các hàm dựng cubical/đường dẫn trong
  biểu diễn tổng quát hơn của Verum; không cơ chế nào thay thế cho cơ chế kia.
- **Phát triển chứng minh.** Dafny kết hợp giải trừ bằng SMT với các bổ đề tường minh,
  quy nạp, khẳng định, khối `assert ... by` và chứng minh `calc`. Các chế độ kiểm chứng
  của Verum cấu hình chính sách kiểm tra và mức độ tự động hóa; việc đếm tên chế độ không
  đo lường được sức biểu đạt của chứng minh. Một phép so sánh hữu ích cần theo dõi cấu trúc
  chứng minh, các giả định và bằng chứng tái lập được cho cùng một nghĩa vụ chứng minh.

Các cơ chế này của Dafny được đặc tả trong
[sổ tay tham chiếu của Dafny](https://dafny.org/dafny/DafnyRef/DafnyRef).

### Khi nào Dafny là lựa chọn đúng {#when-dafny-is-the-right-call}

- Bạn cần tích hợp chặt chẽ với .NET hoặc JVM.
- Bạn muốn bộ công cụ giảng dạy đã được tôi luyện qua thực chiến của ngôn ngữ này —
  sân chơi trực tuyến (playground) của nó rất xuất sắc cho việc làm quen với kiểm chứng.

---

## Verum so với Zig {#verum-vs-zig}

**Điểm chung cốt lõi**: hướng hệ thống, kiểm soát tường minh, comptime (`meta` của Verum),
không cấp phát ngầm ẩn.

### Những điểm Verum khác biệt {#where-verum-differs-6}

- **Kiểu.** Verum có kiểu tinh chỉnh và kiểu phụ thuộc; Zig thì không.
- **Kiểm chứng.** Verum có kiểm chứng SMT như một pha biên dịch;
  Zig dựa vào kiểm thử lúc chạy và `unreachable`.
- **Quyền sở hữu.** Zig không có; lập trình viên tự quản lý bộ cấp phát một cách
  tường minh. Verum có CBGR + ba tầng tham chiếu.
- **Bất đồng bộ.** Zig đã gỡ bỏ async ở bản 0.11; bất đồng bộ của Verum đặt
  đồng thời có cấu trúc làm trọng tâm.
- **Từ khóa dành riêng.** Verum dành riêng 3 từ khóa cốt lõi (54 không thể
  ràng buộc ở vị trí ràng buộc; xem
  [Tham chiếu từ khóa](/vi/docs/reference/keywords)); Zig khoảng ~40.

### Khi nào Zig là lựa chọn đúng {#when-zig-is-the-right-call}

- Bạn muốn tự kiểm soát bộ cấp phát ở mọi ranh giới.
- Bạn muốn một ngôn ngữ nhỏ gọn hơn Verum.
- Bạn cần khả năng tương thích C của Zig.

---

## Verum so với Go / Java / Kotlin / Swift cho máy chủ / C# {#verum-vs-go-java-kotlin-swift-for-servers-c}

Verum không cạnh tranh trực tiếp. Những ngôn ngữ này nhắm tới các ưu tiên
khác — vòng lặp phát triển nhanh, thời gian chạy được quản lý, hệ sinh thái rộng lớn,
công cụ công nghiệp. Verum khó học hơn và viết chậm hơn ở giai đoạn đầu.

Câu hỏi đặt ra là liệu các bất biến bạn phát hành cùng sản phẩm có xứng đáng với
chi phí học tập hay không. Một dịch vụ CRUD chưa được kiểm chứng không tệ hơn một cách
thảm khốc so với một dịch vụ CRUD đã được kiểm chứng. Một thuật toán đồng thuận
chưa được kiểm chứng thì đôi khi *có*. Hãy lựa chọn cho phù hợp.

---

## Khi nào Verum là lựa chọn đúng {#when-verum-is-the-right-call}

- **Hệ thống tối quan trọng về an toàn**: nhân hệ điều hành, hypervisor, mật mã học,
  đồng thuận, bộ xử lý giao dịch.
- **Các cài đặt giao thức** nơi một lỗi lệch một đơn vị (off-by-one) đồng nghĩa với một CVE.
- **Hệ thống tài chính** nơi tính đúng đắn quan trọng hơn tốc độ ra mắt thị trường.
- **Dự án nghiên cứu** cần đồng thời hiệu năng biên dịch thực thụ *và* các chứng minh thực thụ.
- **Đường ống dữ liệu và ETL** nơi các bất biến về hình dạng dữ liệu đóng vai trò trụ cột
  (xem [cookbook/shape-safe](/vi/docs/cookbook/shape-safe)).
- **Bất cứ nơi nào bạn đang viết** `// SAFETY: ...` **và ước gì có một bộ giải
  kiểm tra giúp mình.**

## Khi nào Verum là lựa chọn sai {#when-verum-is-the-wrong-call}

- Bạn cần một crate / gói thư viện chưa tồn tại trong hệ sinh thái Verum và
  chi phí chuyển đổi sang Verum là quá đắt đỏ.
- Nhóm chưa sẵn sàng suy luận với kiểu tinh chỉnh (có thể bỏ qua chúng,
  nhưng làm vậy sẽ mất đi một nửa giá trị).
- Ngân sách cho tính đúng đắn của lĩnh vực không biện minh cho khoản đầu tư học tập
  (nguyên mẫu nhanh, tập lệnh ngắn, công cụ dùng một lần).
- Bạn cần các tính năng của thời gian chạy được quản lý đặc thù cho nền tảng .NET / JVM / JS.

---

## Xem thêm {#see-also}

- **[Nguyên lý kỹ thuật](/vi/docs/foundations/principles)** — mười nguyên lý
  kỹ thuật mà Verum thực thi.
- **[Tính trung thực ngữ nghĩa](/vi/docs/foundations/semantic-honesty)** — triết lý
  đặt tên định hình nên thư viện chuẩn.
- **[Kiểm chứng tiệm tiến](/vi/docs/foundations/gradual-verification)** — thang
  mười ba chiến lược giúp Verum khác biệt với cả Rust lẫn Coq.
- **[Chuyển đổi từ Rust / TypeScript / Go](/vi/docs/migrating/from-rust)** —
  hướng dẫn chuyển ngữ cụ thể.
