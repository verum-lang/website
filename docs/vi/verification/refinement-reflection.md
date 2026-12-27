---
sidebar_position: 2
title: "Phản chiếu tinh chỉnh"
description: "Các hàm thuần túy trở thành định nghĩa SMT, giúp kiểu tinh chỉnh và định lý có thể diễn đạt bằng chính từ vựng mà chương trình của bạn đang dùng."
locale: "vi"
canonicalId: "verification/refinement-reflection"
canonicalSha256: "a1d0957597ec9ee6"
slug: "/vi/docs/verification/refinement-reflection"
---

# Phản chiếu tinh chỉnh {#refinement-reflection}

Các vị từ trong kiểu tinh chỉnh và mục tiêu định lý có thể gọi chính các
hàm của bạn — nhưng bộ máy kiểm chứng chỉ biết một lời gọi *có nghĩa là gì*
khi hàm đó đã được **phản chiếu** (reflected) vào logic SMT. Phản chiếu là
cách Verum mở rộng từ vựng tinh chỉnh bằng những vị từ mà chương trình đã
định nghĩa sẵn.

Trang này giải thích những gì được phản chiếu, một hàm được phản chiếu biến
thành gì, và ranh giới phản chiếu nằm ở đâu.

## Bắt đầu nhanh {#quick-start}

Định nghĩa một vị từ thuần túy, không dùng ngữ cảnh (`is_even`) và sử dụng nó trực tiếp
bên trong hậu điều kiện `@verify(formal)` (`where ensures is_even(result)`):

```verum
public pure fn is_even(n: Int) -> Bool {
    n % 2 == 0
}

@verify(formal)
fn make_even(n: Int) -> Int
    where ensures is_even(result)
{
    if is_even(n) { n } else { n + 1 }
}

fn main() {
    assert(is_even(make_even(7)));
    assert_eq(make_even(7), 8);
    assert_eq(make_even(10), 10);
    print(f"reflection ok: {make_even(7)}");
}
```

## Vấn đề {#the-problem}

Ngôn ngữ tinh chỉnh được thiết kế để quyết định được một cách có chủ đích:
số học, giá trị logic, phép so sánh. Đó là lý do `self.len() > 0` không
cần chú thích bổ sung nào.

Các bất biến thực tế cần vị từ theo miền bài toán. Một nhân chứng đã đầy đủ
chưa? Một cây có cân bằng không? Một cấu hình có thỏa mãn các điều kiện tầng
của nó không? Đó là các vị từ của bạn; bộ máy kiểm chứng không biết chúng
trừ khi được thông báo.

Thông báo *bằng cách nào* rất quan trọng. Một lời gọi `p(w)` chưa phản chiếu
khi đi tới bộ máy kiểm chứng chỉ là một phép áp dụng mờ (opaque application)
không có tiên đề định nghĩa: các mục tiêu nhắc đến nó không đúng cũng không
sai, chúng không bị ràng buộc — điều này biểu hiện thành một mục tiêu chưa
được chứng minh ngay cả khi sự kiện đó có sẵn nguyên văn như một giả thiết.

## Những gì được phản chiếu {#what-gets-reflected}

Phản chiếu diễn ra tự động — không có thuộc tính nào cần viết thêm. Mọi hàm
trong mô-đun đều được đưa qua bộ phản chiếu, và một hàm sẽ nhận được tiên đề
định nghĩa khi nó:

- **Không dùng ngữ cảnh** — không khai báo ngữ cảnh nào (`using [...]` làm
  hàm không đủ điều kiện; kết quả của nó có thể phụ thuộc vào trạng thái được
  tiêm vào).
- **Có tham số và có thân hàm** — các hàm không tham số là hằng số chứ không
  phải định nghĩa có thể mở rộng, và các khai báo không có thân không có gì
  để mở rộng.
- **Gộp được thành một biểu thức duy nhất** — thân hàm là một biểu thức, hoặc
  là một khối kết thúc bằng biểu thức đuôi mà các câu lệnh bên trong gồm các
  ràng buộc `let`, phép gán lại `=` thuần túy vào biến cục bộ được khai báo
  trong hàm, các lính canh trả về sớm (`if c { return e; }`), và vòng lặp
  `while` có số vòng lặp hằng số (được trải phẳng trong ngân sách 256 câu
  lệnh của bước gộp và ngân sách số nút `VERUM_FOLD_TERM_BUDGET`, mặc định
  là 200.000 nút).
- **Biểu diễn được** — thân hàm sau khi gộp dịch được sang phân mảnh SMT-LIB
  bên dưới.

Khi một hàm được khai báo `pure` (và không phải `async`, generator, `extern`,
hay `throws`) có phần thân không thể gộp hoặc không thể dịch — ví dụ một vòng
lặp có cận động hoặc một toán tử chưa được hỗ trợ — bước phản chiếu sẽ phát ra
một **khai báo mờ** `(declare-fun f (S…) R)` không kèm tiên đề định nghĩa.
Điều đó bảo toàn tính tương đẳng (`f(x) == f(x)`) và giữ cho các mục tiêu
gọi tên `f` hợp lệ về mặt cấu trúc mà không mạo hiểm sinh ra tiên đề sai. Các
hàm không phải `pure`, hàm không tham số, không có thân, hoặc có ngữ cảnh bị
từ chối hoàn toàn. Không bao giờ có tiên đề sai được phát ra — bộ dịch từ
chối hoặc giữ ở trạng thái mờ thay vì xấp xỉ.

```verum
// Được phản chiếu: thuần túy, một biểu thức, có tham số.
public pure fn is_positive(n: Int) -> Bool {
    n > 0
}

// Được phản chiếu: các ràng buộc `let` gộp vào biểu thức đuôi.
public pure fn doubled_differs(n: Int) -> Bool {
    let d = n + n;
    d != n + 1
}

// Được phản chiếu: các lính canh trả về sớm trở thành `if … else` lồng nhau,
// đúng với cách viết phép so sánh từ điển.
public pure fn older(a: &Version, b: &Version) -> Bool {
    if a.major != b.major {
        return a.major < b.major;
    }
    if a.minor != b.minor {
        return a.minor < b.minor;
    }
    a.patch < b.patch
}

// Được phản chiếu: truy cập trường trên một nhân chứng kiểu bản ghi.
public pure fn pnt_predicate(w: &Witness) -> Bool {
    w.pnt_asymptotic
}

// Được phản chiếu: phép gộp trên các hàm được phản chiếu khác.
public pure fn chain_predicate(w: &Witness) -> Bool {
    pnt_predicate(w) && w.zeta_bridge
}
```

## Những gì bộ dịch biểu diễn được {#what-the-translator-expresses}

`verum_smt::expr_to_smtlib` bao phủ:

| Verum | SMT-LIB |
|---|---|
| hằng nguyên / logic / số thực | `42`, `true`, `3.5` |
| tham số và biến | ký hiệu trần |
| `+ - * / %` | `+ - * div mod` |
| `& \| ^` trên số nguyên | chuyển đổi khứ hồi `int2bv` / `bv2nat` 64-bit có dấu |
| `== != < <= > >=` | `= (not (= …)) < <= > >=` |
| `&& \|\| ! =>` | `and or not =>` |
| `if c { t } else { e }` | `(ite c t e)` |
| `f(a, b)` | `(f a b)` |
| `match k { K.A => …, K.B => … }` trên các biến thể không tham số | chuỗi `ite` từ phải sang trái được bảo vệ bởi `(= k path_K.A)` |
| `match r { K.A(x) => … }` có ràng buộc dữ liệu kèm theo | được bảo vệ bởi `(Verum!is!K!A r)`, với `x` gắn vào `(Verum!payload!K!A!0 r)` |
| `let x = e; …` và phép gán lại cục bộ thuần túy `x = e;` | được thế vào phần theo sau |
| `if c { return t; } rest` | `(ite c t rest)` |
| vòng lặp `while` có số vòng lặp hằng số | được trải phẳng bằng cách gộp hằng điều kiện theo các ràng buộc hiện tại |
| `w.field` | `(Verum!proj!W!field w)` |
| `a.0` (truy cập theo vị trí của tuple hoặc newtype) | `(Verum!tuple!Verum!<T>!0 a)` |
| `xs[i]` (lập chỉ mục) | `(Verum!index!<Sort> xs i)` |
| `p.method(args)`, bao gồm chuỗi lời gọi | `(Verum!method!P!method p args…)` |
| `e as T` (ép kiểu mở rộng) | dịch trực tiếp `e` |

Một hàm tạo mang dữ liệu kèm theo (payload) không phải là hằng số, nên nhánh
của nó không thể kiểm tra bằng phép bằng với hằng số. Nó nhận một **vị từ phân biệt**
(discriminant) — một vị từ trên biểu thức cần đối khớp — và mỗi vị trí dữ liệu
nhận một **phép chiếu** (projection), cùng với ba sự kiện: có một hàm tạo nào đó
đúng, không có hai hàm tạo nào cùng đúng đồng thời, và vị từ phân biệt của một
hàm tạo không tham số chính xác là phép bằng với hằng số của nó. Sự kiện cuối
cùng giúp một khối `match` pha trộn cả hai loại nhánh tự nhất quán với chính nó.

Các hàng bản ghi, truy cập vị trí, lập chỉ mục và phương thức là cơ sở cho
phép một vị từ trên **nhân chứng bản ghi**, **newtype**, hoặc **đối tượng nhận
giao thức** có thể phản chiếu được. Chúng hạ thấp thành các ký hiệu phép chiếu
không diễn giải trên loại (sort) của đối tượng nhận: bộ máy kiểm chứng không
biết gì về *giá trị* của trường, chỉ biết một đối tượng nhận luôn chiếu ra cùng
một giá trị — đúng điều mà thân hàm hội tụ các trường và một giả thiết về
cùng đối tượng nhận đó cần để khớp nhau.

Mọi thứ nằm ngoài phân mảnh này — vòng lặp `while` có số lần lặp không hằng số,
gán phức hợp (`+=`), ghi vào trường hoặc chỉ mục, mẫu phân rã `let`, nhánh `match`
có lính canh, câu lệnh `if` có khối làm nhiều hơn việc trả về một giá trị, hoặc
thân hàm vượt quá ngân sách gộp — sẽ rơi về khai báo mờ (với hàm `pure`) hoặc
bị từ chối phản chiếu thay vì dịch sai. Hãy chạy với `VERUM_LOG=debug` để xem
một hàm đã chạm cổng kiểm soát nào:

```text
reflection declared `dynamic_sum` OPAQUE: body has a statement that is neither a `let`, an assignment to a local, nor an early-return guard — signature only, no body axiom
```

Các hàng `let`, gán lại cục bộ và lính canh là những phép thế vào phần thân mà
bộ máy kiểm chứng sau đó tin cậy, nên THỨ TỰ của chúng là một phần của hợp
đồng: một lính canh được gộp với các ràng buộc viết trước nó và không gộp với
bất kỳ ràng buộc nào viết sau nó, bởi vì một ràng buộc đi sau lính canh chỉ
được thực thi khi lính canh không kích hoạt — đúng bằng nhánh `else` mà lính
canh đó biến thành.

## Các loại (Sorts) {#sorts}

Một chữ ký được phản chiếu phải gọi tên đúng cùng các loại (sorts) mà phía
mục tiêu gọi tên, nếu không hai bên sẽ phát ra các ký hiệu xung đột và bộ
máy kiểm chứng coi chúng không liên quan gì tới nhau. Vì vậy cả hai bộ dịch
cùng lấy câu trả lời từ một nguồn thẩm quyền duy nhất:

| Kiểu Verum | Loại (Sort) |
|---|---|
| `Int` và họ kiểu số nguyên | `Int` |
| Họ kiểu `Float` | `Real` |
| `Bool` | `Bool` |
| `Text` | `String` |
| `&T`, `&checked T`, `&unsafe T` | loại của `T` — cả ba tầng tham chiếu đều mang theo các sự kiện của đối tượng được tham chiếu |
| kiểu tinh chỉnh `T{ ... }` | loại của `T` |
| bản ghi, biến thể, newtype, hoặc thể hiện tổng quát (`Witness`, `Hash<32>`, `List<T>`) | `Verum!<Name>`, không diễn giải |
| hằng biến thể `K.A` | `Verum!K` — cùng loại với loại mà các tham số của nó mang |
| tham số kiểu trần của chính hàm `T` trong `fn f<T>(x: T)` | `Int` |
| mọi kiểu cấu trúc không tên khác | `Verum!<Tag>` — thẻ hình dạng dùng chung với bộ dịch mục tiêu |

Một kiểu do chương trình khai báo là mờ **dưới chính tên của nó**, không bao giờ
là một vô hướng. Sự phân biệt này mang tính chịu lực: thay thế `Int` cho một bản
ghi sẽ biến phép chiếu thành số học vô nghĩa, và bộ máy giải quyết khi đó có thể
"chứng minh" những điều không liên quan về nó. Các thể hiện tổng quát như `Hash<32>`
hoặc `List<Authority>` dùng chung loại mờ của hàm tạo gốc (`Verum!Hash`, `Verum!List`)
để các phép chiếu trường và phương thức phân giải được xuyên qua các thể hiện.

Tham số kiểu trần của chính hàm (`T` trong `fn ident<T>(x: T) -> T`) là nửa còn
lại: nó đại diện cho kiểu của bên gọi chứ không phải một kiểu định danh được khai
báo trong mô-đun, nên cả chữ ký được phản chiếu lẫn phía mục tiêu đều ánh xạ nó
về `Int` để hai bên khớp nhau tại mọi điểm gọi.

Các kiểu mà một mô-đun NẠP (`mount`) cũng được tính là đã khai báo: hình dạng
đến từ mọi mô-đun mà bước kiểm tra đã tải, không chỉ từ tệp đang được kiểm chứng.

## Hàm được phản chiếu biến thành gì {#what-a-reflected-function-becomes}

Hai dòng cho mỗi hàm, cộng thêm mọi khai báo mà phần thân của nó cần:

```smt2
; các khai báo mà phần thân phụ thuộc vào
(declare-sort Verum!Witness 0)
(declare-fun Verum!proj!Witness!pnt_asymptotic (Verum!Witness) Bool)

; bản thân hàm
(declare-fun pnt_predicate (Verum!Witness) Bool)
(assert (forall ((w Verum!Witness))
  (= (pnt_predicate w) (Verum!proj!Witness!pnt_asymptotic w))))
```

Các khai báo loại (sort) được phát ra trước các hàm sử dụng chúng, và các
khai báo giống hệt nhau đến từ nhiều hàm chỉ được phát ra một lần. Một hàm
`pure` mờ chỉ phát ra dòng `(declare-fun …)` của nó và các dòng `(declare-sort …)`
cần thiết, không kèm tiên đề `(assert (forall …))`.

## Cổng đóng (closure gate) {#the-closure-gate}

Một phần thân gọi tên một ký hiệu mà khối lệnh chưa từng khai báo sẽ khiến
bộ máy kiểm chứng từ chối **toàn bộ** khối — mọi phản chiếu trong mô-đun,
chứ không chỉ hàm gây lỗi. Do đó sổ đăng ký tự đóng mình dưới đồ thị lời gọi
của nó: một mục có thân tham chiếu đến thứ không được khai báo cũng không
được phản chiếu sẽ bị loại bỏ, lặp cho đến điểm bất động vì việc loại bỏ
một mục có thể làm hở các hàm gọi nó.

Mỗi lần loại bỏ đều được báo cáo, không bao giờ âm thầm:

```text
warning: refinement reflection: skipping `chain_predicate` — its body
references `helper`, which is neither a parameter nor another reflected
function; reflecting it would invalidate the module's entire SMT block.
Other reflections are unaffected.
```

Hiểu cảnh báo này là "hàm tổng hợp không phản chiếu được" là kết luận sai —
nó chỉ ra *hàm lá* đã thất bại. Hãy làm cho hàm lá phản chiếu được (hoặc đánh
dấu nó là `pure` để nhận khai báo mờ) và hàm tổng hợp sẽ tự động theo sau.

## Quan sát điều gì đã xảy ra {#seeing-what-happened}

Khi một mục tiêu không đóng được, bộ chứng minh tự giải thích quá trình của nó:

```bash
$ VERUM_TRACE_PROOFS=1 verum verify src/witness.vr
[proof-trace] apply_with lemma=`grounding` args=["w"] goal=`pnt_predicate(w)`
[proof-trace] instantiate_lemma `grounding` args=["w"] targets=["w"]: premises=0 conclusion=`pnt_predicate(w)`
[proof-trace] apply_with unified; emitting 0 premise subgoal(s)
[proof-trace] tactic Apply { … } on `pnt_predicate(w)` -> OK, 0 subgoal(s)
```

Dấu vết chỉ rõ tên chiến thuật, mục tiêu mà nó đối mặt, cách một bổ đề
được khởi tạo, và — khi hợp nhất thất bại — cả hai phía của lỗi hợp nhất.
Xem **[Tính trung thực của chứng minh](/vi/docs/verification/proof-honesty)**
để biết kỷ luật rộng hơn mà cơ chế này thuộc về.

## Ranh giới phản chiếu {#current-boundary}

Phản chiếu là **phi đệ quy**: một hàm có thân tự gọi chính nó sẽ không
được mở rộng, và không có mã hóa đệ quy kiểm tra `decreases`. Các vị từ
cấu trúc trên dữ liệu đệ quy (tính cân bằng của cây, tính đã sắp xếp của
danh sách cons) do đó được phát biểu như các phương thức giao thức hoặc
trường bản ghi và được suy luận thông qua phép chiếu của chúng, thay vì
mở rộng thân hàm.

Các vòng lặp có số lần lặp không hằng số, nhánh `match` có lính canh, phép
gán phức hợp, ghi vào trường hoặc chỉ mục, và ép kiểu thu hẹp số nguyên
cũng nằm ngoài phân mảnh được mở rộng. Ở nơi một vị từ cần những cấu trúc
đó, hãy giữ hàm không phản chiếu (hoặc để mờ dưới `pure`) và phát biểu các
sự kiện nó đảm bảo thành các hợp đồng `requires` / `ensures` tường minh
trên hàm hoặc định lý sử dụng nó.

## Liên quan {#related}

- **[Kiểm chứng tiệm tiến](/vi/docs/verification/gradual-verification)** —
  mười ba chiến lược và vị trí của tầng SMT trong thang kiểm chứng.
- **[Định tuyến SMT](/vi/docs/verification/smt-routing)** — cách bộ định tuyến
  kiểm chứng điều phối một nghĩa vụ, và vì sao.
- **[Tính trung thực của chứng minh](/vi/docs/verification/proof-honesty)** —
  những gì một phán quyết được phép khẳng định, và cách nó phải nêu rõ
  nguồn gốc của mình.
