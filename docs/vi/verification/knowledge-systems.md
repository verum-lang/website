---
sidebar_position: 5
title: "Hồ sơ kiểm chứng cho hệ thống tri thức"
description: "Hồ sơ hạng tử chứng minh có thể tái lập và hợp đồng tích hợp tường minh cho Noesis cùng các hệ thống khác quản lý lý thuyết, giả định và bằng chứng kiểm chứng."
locale: "vi"
canonicalId: "verification/knowledge-systems"
canonicalSha256: "15687d25f755d284"
slug: "/vi/docs/verification/knowledge-systems"
---

# Hồ sơ kiểm chứng cho hệ thống tri thức {#knowledge-system-verification-profile}

Một hệ thống tri thức cần nhiều hơn một trường Boolean “đã xác minh”. Nó phải
lưu giữ những gì đã được kiểm tra, dưới những giả định nào, bằng cơ chế nào,
và việc kiểm tra đó đã hoàn tất hay chưa. Trang này định nghĩa một hồ sơ Verum
thu hẹp, có thể tái lập cùng các yêu cầu giao diện để sử dụng nó trong Noesis.
Trình kiểm tra bản địa khả chuyển và bộ chi tiết hóa mã nguồn theo phạm vi đều khả dụng.
Noesis tích hợp chúng thông qua các tiến trình thợ giới hạn; các cờ thành công được lưu trữ
không bao giờ thay thế việc phát lại chứng minh của đúng tạo tác đó.

## Bắt đầu nhanh {#quick-start}

Mô hình hóa báo cáo `Accepted` / `Rejected` có cấu trúc được trả về khi xác thực một phát biểu hạng tử chứng minh đóng:

```verum
/// Structured verdict envelope mirroring accepted vs rejected proof-term reports.
type KernelVerdict is Accepted | Rejected(Text);

fn check_nonempty(label: &Text) -> KernelVerdict {
    if label.is_empty() {
        KernelVerdict.Rejected("empty statement")
    } else {
        KernelVerdict.Accepted
    }
}

fn main() {
    let stmt = "Pi(Type_0, Pi(x: Var 0, Var 1))";
    let v = check_nonempty(&stmt);
    assert(v is KernelVerdict.Accepted);
    print("knowledge-systems verdict: Accepted");
}
```

## Hồ sơ hạng tử chứng minh tối thiểu {#the-minimal-proof-term-profile}

Đầu vào là một chứng chỉ JSON `.vproof` đóng chứa `term` và
`claimed_type`. Thẩm quyền là
`verum_proof::proof_checker::Certificate::verify` (được tái xuất bởi
`verum_kernel`), được cung cấp qua
`verum check-proof`. Phép tính của nó bao gồm hàm phụ thuộc, cặp phụ thuộc
và kiểu đồng nhất với quy nạp đồng nhất theo điểm gốc đầy đủ. Nó không có
tiên đề tùy ý hay hàm tạo nhân chứng bộ giải nào.

Ở mức hạng tử chứng minh, các giả định được hỗ trợ có thể là các ràng buộc Π tường minh
trong một định lý có điều kiện. Một nền tảng hoặc phép dựng không được hỗ trợ
đòi hỏi một hồ sơ trình kiểm tra được khai báo khác; một thẻ nền tảng không thể mở rộng
các quy tắc suy luận của hồ sơ này.

### Hồ sơ mã nguồn Verum chính xác {#exact-verum-source-profile}

`verum_source_proof` sử dụng FastParser sản xuất và một diễn giải logic tường minh,
`verum-source-pi-id/1`. Nó lưu giữ một ngữ cảnh ràng buộc định kiểu có thứ tự với
các định danh ổn định trước khi hạ xuống các hạng tử de Bruijn bản địa.
Kiểu, giá trị, tiền đề tường minh và tên vũ trụ vẫn tách biệt. Phát biểu đóng
bao gồm **tất cả** tham số: việc chấp nhận `Π(h : P). P`
không thiết lập `P` nếu thiếu `h`.

Phương tiện truyền tải là một phong bì JSON nghiêm ngặt chứa `profile`, `source` (văn bản
UTF-8 Verum thực tế), và `declaration` (khai báo cấp cao nhất được chọn).
Đây là một vật mang mã nguồn, không phải một ngôn ngữ định lý thứ hai. Một ví dụ nhỏ:

```verum
public theorem composition(a: Type, b: Type, c: Type,
    f: fn(a) -> b, g: fn(b) -> c, x: a): c proof = g(f(x));
```

Trong **hồ sơ logic** này, các kiểu hàm biểu thị các hàm phụ thuộc toàn phần.
Điều này không chứng nhận tính dừng hay hợp đồng của các hàm thực thi tùy ý.
Phân mảnh được hỗ trợ bao gồm kiểu/vũ trụ tường minh, họ hàm phụ thuộc,
giả thiết quy luật phụ thuộc bậc 2 chỉ ở cấp siêu (`fn<i: meta X>() -> E(...)`,
được cụ thể hóa trực tiếp qua áp dụng hạng tử tường minh `law(j)` không cần đối số
thời gian chạy giả và chi tiết hóa thành cùng tích phụ thuộc như
`forall i: X. ...`), phép áp dụng, kiểu bằng nhau/đồng nhất và các hàm tạo
chứng minh được hỗ trợ. Ví dụ:

```verum
theorem apply_even(
    X: Type,
    Y: Type,
    r: fn(X) -> X,
    w: fn(X) -> Y,
    E: fn(Y, Y) -> Type,
    even: fn<i: meta X>() -> E(w(r(i)), w(i)),
    j: X
): E(w(r(j)), w(j))
proof = even(j);
```

Các tên không xác định bị từ chối; các mục nhập khẩu và tiên đề cấp cao nhất không liên quan
không được tự động tiếp nhận vào ngữ cảnh của định lý được chọn. Nhập khẩu thư viện,
hiệu ứng, định nghĩa đệ quy và cú pháp không được hỗ trợ cần các phần mở rộng được kiểm tra riêng.

### Truyền tải bằng nhau và chiến thuật theo phạm vi {#equality-transport-and-scoped-tactics}

Hồ sơ hỗ trợ `intro`, `rewrite`, `cases` và `induction` trên đồng nhất,
`exact`, `assumption`, `reflexivity`, và hợp thành tuần tự bằng `;`. Mỗi chứng minh
thành công tạo ra một chứng chỉ bản địa thông thường, được kiểm tra bởi cả phép thế
lẫn chuẩn hóa bằng ước lượng. Ví dụ, sự bằng nhau của hai chỉ số truyền tải một giá trị
giữa các kiểu tương ứng trong một họ phụ thuộc:

```verum
public theorem transport(a: Type, p: fn(a) -> Type,
    x: a, y: a, equality: Path<a>(x, y), value: p(x)): p(y)
proof by rewrite < equality; exact(value);
```

`rewrite(h)` thay thế các lần xuất hiện của đầu mút trái của `h` trong mục tiêu bằng
đầu mút phải của nó; `rewrite < h` đảo ngược chiều này. Việc khớp sử dụng
cấu trúc hạng tử có phạm vi, bao gồm cả định danh ràng buộc, thay vì văn bản định danh.
`intro(name)` đưa vào một ràng buộc hàm phụ thuộc; `intro(x, y)` đưa vào hai.
Một `intro` không tên tạo một ràng buộc ẩn danh có thể dùng qua `assumption`.
Các chuỗi lồng nhau bảo toàn phạm vi này. Một chứng minh phải đóng được mục tiêu còn lại;
các chuỗi chưa hoàn thành và chiến thuật nằm sau một chứng minh đã hoàn tất bị từ chối.

Chú thích lượng từ dùng chung trình phân tích kiểu thông thường, bao gồm họ phụ thuộc
và kiểu đồng nhất. Điều này cho phép một chứng minh đưa vào một giả thiết bằng nhau
trực tiếp từ phát biểu đã lượng từ hóa của nó:

```verum
public theorem symmetry(a: Type, x: a):
    forall y: a. forall equality: Path<a>(x, y). y == x
proof by intro(y, equality); rewrite(equality); reflexivity;
```

Hãy đặt ngoặc đơn quanh ràng buộc khi kiểu của nó chứa tên đủ điều kiện: bên ngoài
cặp ngoặc đơn đó, dấu chấm đầu tiên kết thúc chú thích và bắt đầu thân lượng từ.
Các dấu chấm bên trong đối số kiểu có giới hạn vẫn là một phần của tên đủ điều kiện.

Viết lại dựng nên một họ kiểu và truyền tải bằng chứng qua phép khử đồng nhất bản địa.
Các đường dẫn ngược được suy ra bằng chính quy tắc đó, không cần tiên đề đối xứng.
Bản thân họ được dựng phải hợp kiểu: thay đổi một chỉ số không thể âm thầm định kiểu lại
một giá trị cục bộ phụ thuộc vào chỉ số ban đầu. Viết lại giả thiết bằng `at` và
khớp ngầm bằng phép quy đổi nằm ngoài hồ sơ này. Các kiểm tra nhân cuối cùng vẫn sử dụng
tính bằng nhau theo định nghĩa.

### Quy nạp đồng nhất phụ thuộc chứng minh {#proof-dependent-identity-induction}

Một chứng minh bằng nhau có thể xuất hiện trong thuộc tính đang được chứng minh. Với một
đường dẫn `path: Path<a>(x, y)`, quy nạp đồng nhất theo điểm gốc kiểm tra một họ phụ thuộc vào
cả đầu mút `y` lẫn bản thân đường dẫn. Bằng chứng tại điểm gốc, cùng với tính phản xạ,
mở rộng ra mọi đầu mút và đường dẫn:

```verum
public theorem identity_induction(a: Type, x: a,
    family: fn<y: meta a>(Path<a>(x, y)) -> Type,
    base: family(x, @builtin_refl(x)),
    y: a, path: Path<a>(x, y)): family(y, path)
proof by induction path; exact(base);
```

`@builtin_refl(x)` dựng chứng minh phản xạ của `Path<a>(x, x)` trong hồ sơ logic này.
Nó không đưa vào giả định nào. `induction path` trừu tượng hóa đường dẫn và đầu mút phải
của nó khỏi mục tiêu và quy nghĩa vụ còn lại về trường hợp phản xạ. Ở đây `exact(base)`
cung cấp bằng chứng đó. `cases path` tương đương cho các chứng minh đồng nhất; cả hai
hợp thành với `intro` và các chiến thuật được hỗ trợ khác. Chính quy tắc đó hỗ trợ
các họ trong các vũ trụ tường minh khác nhau.

Chứng chỉ bản địa chứa `IdElim(motive, base, path)`. Động cơ (motive) của nó có kiểu
`Π(y : A). Π(p : Id(A, x, y)). Type(v)`, phần gốc của nó có kiểu
`motive(x, Refl(x))`, và kết quả của nó có kiểu `motive(y, path)`.
Nó tính về phần gốc chỉ khi đường dẫn rút gọn về phản xạ. Chỉ riêng việc có các đầu mút
bằng nhau không làm cho một chứng minh trung tính trở thành phản xạ, và quy tắc không
khẳng định rằng mọi chứng minh của một đẳng thức đều trùng nhau. Hàm tạo chứng chỉ `J`
hiện có vẫn giữ ngữ nghĩa truyền tải phụ thuộc đầu mút của nó.

### Giả thiết cục bộ phụ thuộc {#dependent-local-hypotheses}

Quy nạp đồng nhất tự động tổng quát hóa các giả thiết cục bộ có kiểu phụ thuộc vào
đầu mút hoặc chứng minh bằng nhau, bao gồm cả các biến cục bộ xa hơn phụ thuộc vào các
giả thiết đó. Điều này hoạt động cho cả tham số khai báo và biến cục bộ được đưa vào
bởi `intro`, ngay cả khi một giá trị phụ thuộc xuất hiện trước đường dẫn trong danh sách tham số:

```verum
public theorem transport_local(a: Type, p: fn(a) -> Type,
    x: a, y: a, value: p(y), path: Path<a>(x, y)): p(x)
proof by induction path; exact(value);
```

Động cơ quy nạp lượng từ hóa `value` tại mỗi đầu mút. Trong nhánh phản xạ,
`value` có kiểu `p(x)`, vì vậy `exact(value)` hoàn tất nhánh đó. Chứng chỉ được sinh
trừu tượng hóa giá trị nhánh bằng một lambda, thực hiện quy nạp đồng nhất,
và áp dụng hàm kết quả vào `value: p(y)` ban đầu. Định lý giữ lại toàn bộ các tham số
và giả định ban đầu của nó; không có giá trị hiện có nào bị ép sang một kiểu khác.

Việc tổng quát hóa bảo toàn thứ tự phụ thuộc, che khuất từ vựng và các tham số vũ trụ
tường minh. Nó cũng xử lý các giả thiết có kiểu nhắc tới chính chứng minh bằng nhau đó,
và hợp thành với các phép quy nạp đồng nhất tiếp theo. Các tên cục bộ tham chiếu tới
các giá trị nhánh được đưa vào lại của chúng. Bản thân các tham số đầu mút và đường dẫn
vẫn khả dụng với kiểu gốc của chúng; dùng `x` và `@builtin_refl(x)` khi biểu diễn
đầu mút và chứng minh phản xạ trong một hạng tử nhánh.

Vật mang của đường dẫn, gốc cố định và các tham số mà chúng yêu cầu vẫn cố định.
Trừu tượng hóa mục tiêu sử dụng khớp cấu trúc theo phạm vi và phải tạo ra một họ
hợp kiểu cho một đầu mút và đường dẫn tùy ý. Một họ sai kiểu bị từ chối;
tổng quát hóa không biện minh cho phép khử vòng cố định (fixed-loop elimination) hay đồng nhất
các chứng minh tùy ý. Viết lại một giả thiết có tên bằng `rewrite ... at ...` vẫn là
một phép toán riêng biệt, không được hỗ trợ trong hồ sơ này. Cả các trình kiểm tra bản địa
lẫn phát lại chứng chỉ Lean độc lập đều xác thực các hàm phụ thuộc và phép khử đồng nhất
được sinh bằng các quy tắc hiện có của chúng.

Dựng tiến trình thợ máy chủ độc lập không cần LLVM:

```sh
VERUM_NO_AUTO_PRECOMPILE=1 cargo build -p verum_source_proof --bin verum-source-replay
```

Chuỗi công cụ Rust đã cấu hình của kho mã nguồn là bắt buộc. Một máy chủ tin cậy chạy
`verum-source-replay --worker` với một phong bì mã nguồn trên stdin, thông qua
bộ giám sát `verum_proof::process::run_worker` dùng chung. Thực thi tiến trình thợ có
các giới hạn về đầu vào/đầu ra, thời gian thực, CPU, ngăn xếp và bộ nhớ. Sử dụng trực tiếp
tiến trình thợ là một giao diện mức thấp; bộ giám sát máy chủ cung cấp giới hạn thời gian thực.

Một báo cáo thành công chứa SHA-256 của toàn bộ mã nguồn, khoảng byte và mã băm của khai báo,
định danh bộ chi tiết hóa, telescope có thứ tự, kết luận theo phạm vi,
tương ứng vũ trụ và phán đoán bản địa. Định danh bộ chi tiết hóa bao phủ trình phân tích cú pháp
và bản triển khai dịch; trình kiểm tra bản địa có một định danh riêng. Cả hai phép phát lại
bằng phép thế và chuẩn hóa bằng ước lượng phải đồng thuận
(dưới `verum-native/1` hoặc `verum-native-funext/1` được chọn tường minh).
Các thành phần tiêu thụ giải mã đầu ra của tiến trình thợ thông qua `SourceReport::decode_bounded`
hoặc `SourceReport::decode_for`, vốn áp dụng kiểm tra phong bì bộ chứa JSON lặp dùng
ngăn xếp `O(1)` (`REPORT_JSON_NESTING_LIMIT`) cùng với các cận cấu trúc `AdmissionLimits`
để các báo cáo chứng minh hợp lệ sâu hơn 128 bộ chứa JSON giải mã sạch sẽ trên các
ngăn xếp luồng thông thường.
Băm mã nguồn nhận diện đầu vào; nó không chứng minh phép dịch là đúng.
Các oracle phát biểu/hạng tử độc lập và các kiểm thử phạm vi đối nghịch kiểm chứng
ranh giới bổ sung đó.

Noesis tiếp nhận vật mang này dưới dạng `application/vnd.verum.source+json`. Chỉ cấu hình
khởi động tin cậy mới chọn `--verum-source-checker /absolute/path`; nội dung kho ngữ liệu
và các yêu cầu từ xa không thể chọn chương trình. Bộ máy kiểm tra định danh mã nguồn và khoảng,
dựng lại toàn bộ phát biểu từ telescope, kiểm tra sự bằng nhau của nó với kiểu được yêu cầu
của chứng chỉ, và lặp lại phát lại chứng minh bản địa bằng trình kiểm tra đã cài đặt của riêng nó.
Sự bất đồng giữa bộ chi tiết hóa và bản địa là chưa kết luận được.

Phụ thuộc Exact Source bảo toàn trích dẫn bài báo và các phiên bản sửa đổi. Chúng **không**
chứng nhận sự tương đương ngữ nghĩa giữa văn xuôi và hình thức hóa. Phục hồi kho lưu trữ
bảo toàn các byte và liên kết đó, và việc kiểm chứng được chạy lại.
Một báo cáo cho một phiên bản sửa đổi không thể chứng nhận một chứng minh đã thay đổi hoặc một
phiên bản tương lai thông qua ảnh chụp lịch sử.

### Định vị lỗi mã nguồn {#locating-source-errors}

Một báo cáo mã nguồn không thành công có thể bao gồm `diagnostic_span`: một khoảng byte
UTF-8 nửa mở và SHA-256 của chính phân mảnh đó. Mã băm toàn bộ mã nguồn và khai báo được chọn
ràng buộc ngữ cảnh của nó. Khoảng này độc lập với khoảng khai báo được chọn; một lỗi phân tích
cú pháp mô-đun có thể xảy ra bên ngoài khai báo đó. Một khoảng rỗng đánh dấu một điểm chèn,
bao gồm cả cuối đầu vào.

Thành phần tiêu thụ kiểm tra biên, ranh giới UTF-8 và cả hai mã băm trước khi tô sáng.
Ô nhập văn bản dùng tọa độ UTF-16 và có thể chuẩn hóa CRLF thành LF: điều hướng phải
tính đến phép chiếu đó mà không làm thay đổi mã nguồn lưu trữ. Nếu văn bản, khai báo hoặc
phép chiếu không còn khớp, trình khách yêu cầu một lần kiểm tra mới thay vì tìm một từ
tương tự ở chỗ khác. Trình kiểm tra đồ thị đọc đúng phiên bản đã kiểm tra, không bao giờ
âm thầm thay thế bằng phiên bản mới nhất.

Báo cáo giữ lại chẩn đoán chính của trình phân tích cú pháp hoặc khoảng chi tiết hóa
trong cùng đã biết. Nó không phải là danh sách lỗi đầy đủ. Các báo cáo lịch sử không có
trường tùy chọn này vẫn đọc được; báo cáo thành công bỏ qua nó. Tọa độ không cung cấp
thẩm quyền chứng minh. Dấu ngoặc đơn nhóm các biểu thức mà không thêm quy tắc logic nào:
hạng tử được bao bọc phải vượt qua cùng các kiểm tra bản địa.

### Ranh giới mã nguồn đến mục tiêu {#source-to-goal-boundary}

Một khai báo mã nguồn và một hạng tử nhân được định kiểu đúng là những đầu vào khác nhau.
Cầu nối trình biên dịch/chiến thuật cũ hơn là một API khác với hồ sơ mã nguồn theo phạm vi
ở trên. Các giới hạn tiếp nhận của nó vẫn giữ nguyên:

| Điểm vào | Đầu vào được chấp nhận hoặc từ chối tường minh |
|---|---|
| `from_theorem_decl` | Các mệnh đề định lý/bổ đề không tham số, không tiền đề trong từ vựng mệnh đề được hỗ trợ; tham số tổng quát, tham số giá trị và mệnh đề `requires` trả về `UnsupportedExpression` |
| `elaborate_theorem` | Sử dụng cùng phép chuyển đổi mục tiêu và đòi hỏi thân chứng minh được hỗ trợ; chuyển đổi mục tiêu không được hỗ trợ sẽ không tạo chứng chỉ |
| `from_fn_decl` | Chuyển đổi hợp đồng hàm mã nguồn trả về `UnsupportedExpression`; chữ ký, kết quả, quan hệ thân và ngữ nghĩa liên kết không được cung cấp bởi cầu nối này |
| `from_refined_type` | Chuyển đổi tinh chỉnh mã nguồn trả về `UnsupportedExpression`; kiểu cơ sở thực tế và ràng buộc của nó không bị thay thế bằng `Universe(0)` |
| `VerificationGoal` / `from_refinement` | Việc dựng mục tiêu hình thức tường minh vẫn khả dụng; `from_refinement` đòi hỏi một `Term` nhân do bên gọi cung cấp cho kiểu cơ sở và một vị từ/ngữ cảnh được hỗ trợ |

Các API mức thấp đòi hỏi đầu vào hình thức có phạm vi đúng. Chúng không thiết lập
phép dịch của một khai báo mã nguồn tùy ý, và việc dựng một mục tiêu không chứng minh nó.
Kiểm tra hợp đồng thời gian chạy và SMT hướng trình biên dịch là các tuyến đường riêng với
bằng chứng và ranh giới tin cậy riêng của chúng.

Các mệnh đề hằng Boolean nằm ngoài bảng mã hóa được hỗ trợ của bộ dịch mã nguồn.
CLI báo cáo việc chi tiết hóa không được hỗ trợ là `Skipped`; một lần chạy mà mọi định lý
đều bị bỏ qua sẽ thất bại trừ khi yêu cầu `--allow-empty`.
Một hồ sơ tiếp nhận không được dùng tùy chọn ghi đè đó để tuyên bố độ phủ chứng minh.

Các nguyên tử mệnh đề tự do có thể được tổng quát hóa thành các tham số hình thức mờ đục;
điều này tách biệt với việc dịch kiểu của một tham số mã nguồn được khai báo.
Noesis phải gắn chính xác `claimed_type` hình thức với phát biểu dự kiến của nó.
Nhãn “đã xác minh” của bên sản xuất không thiết lập sự tương ứng đó.
[Trình xuất chứng minh ngoài](./proof-export.md) từ chối các đích chứng minh cho đến khi
nó có thể bảo toàn chính xác phát biểu mã nguồn đã định kiểu.

Ranh giới mã nguồn được triển khai trong
[`verification_goal.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_kernel/src/verification_goal.rs)
và [`tactic_elaborator.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_kernel/src/tactic_elaborator.rs).

`Certificate.metadata` không được kiểm tra cho việc chấp nhận logic. Một tên định lý,
đường dẫn mã nguồn, nhãn nền tảng hay số lượng tài nguyên được tuyên bố đặt tại đó
không được trao thẩm quyền cho thành phần tiêu thụ.

## Tái lập việc chấp nhận và từ chối {#reproduce-acceptance-and-rejection}

Từ một bản checkout ngôn ngữ Verum, hãy chọn tệp nhị phân một cách tường minh:

```bash
VERUM_BIN="$(command -v verum)"
"$VERUM_BIN" --version
shasum -a 256 "$VERUM_BIN"
"$VERUM_BIN" check-proof \
  core/verify/proof_term_examples/identity_at_universe_0.vproof
"$VERUM_BIN" check-proof \
  core/verify/proof_term_examples/adversarial/reject_free_variable.vproof
```

Chứng chỉ đồng nhất phải được chấp nhận. Chứng chỉ biến tự do phải bị từ chối với
chẩn đoán biến chưa ràng buộc. Lỗi cài đặt, phân tích cú pháp hay tiến trình không phải là
kết quả âm mong đợi. Khi một trình kiểm tra mới dựng đang được đánh giá, hãy đặt `VERUM_BIN`
vào chính tệp nhị phân đó; một tệp thực thi được cài đặt toàn cục chưa chắc chứa các thay đổi mã nguồn.

Đối với bộ sưu tập chứng chỉ lưu sẵn và các cơ chế so sánh:

```bash
"$VERUM_BIN" audit --proof-term-library --format json
"$VERUM_BIN" audit --differential-kernel --format json
"$VERUM_BIN" audit --differential-lean-checker --format json
```

Đây là các kiểm tra tách biệt. Phép kiểm toán thư viện kiểm thử các chứng chỉ được lưu giữ.
Phép so sánh trong tiến trình bao gồm thuật toán trực tiếp, thuật toán NbE và một lớp bọc
dựa trên bảng kê quanh thuật toán trực tiếp. Phép so sánh Lean thực thi trình kiểm tra tham chiếu
của Verum được viết bằng Lean; nó không chứng minh mọi định lý Verum trong logic đối tượng của chính Lean.
Các công cụ ngoại lai bị thiếu, đầu vào bị bỏ qua và bất đồng giữa các trình kiểm tra phải luôn
hiển thị trong báo cáo. Noesis nên yêu cầu các kiểm tra đã chọn của mình hoàn tất
trước khi công bố biên nhận chấp nhận.

Để xem quyền sở hữu mã nguồn và kiểm thử, hãy xem
[`check_proof.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/commands/check_proof.rs),
[`proof_checker.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_kernel/src/proof_checker.rs)
và [các ví dụ chuẩn tắc](https://github.com/verum-lang/verum/tree/main/core/verify/proof_term_examples).

## Giới hạn của việc tái dựng từ chẩn đoán {#limits-of-reconstruction-from-diagnostics}

Nếu hai lịch sử tạo ra các chẩn đoán được lưu giữ giống hệt nhau nhưng đòi hỏi các câu trả lời
khác nhau cho một truy vấn lịch sử, không bộ giải mã toàn phần nào của các chẩn đoán đó có thể
trả lời đúng cho cả hai. Điều này đòi hỏi sự bằng nhau của biểu diễn được lưu giữ **đầy đủ**;
sự bằng nhau của một tập con các trường được chọn là không đủ.
Kết quả tổng quát được chứng minh trong `VerumExternalReplay.DiagnosticFactorization`
và được kiểm tra dưới dạng các chứng chỉ khả chuyển bởi
`verification/certificates/check_diagnostic_fibres.py`. Việc áp dụng nó vào một bản triển khai
lưu trữ hoặc hợp nhất đòi hỏi bằng chứng riêng cho sự xung đột phép chiếu và các câu trả lời
khác nhau. Nó không chứng nhận bản triển khai đó.

## Bằng chứng mà Noesis phải lưu giữ {#evidence-that-noesis-must-retain}

Sau đây là một hợp đồng tiêu thụ, tách biệt với định dạng truyền dẫn `.vproof` hiện tại.
Nó có thể được triển khai mà không phụ thuộc vào SYNARC.

| Bản ghi | Ý nghĩa bắt buộc |
|---|---|
| Phát biểu (Statement) | Phát biểu hình thức chính xác, bản mã hóa của nó, và liên kết ổn định tới khẳng định dễ đọc cho người |
| Môi trường (Environment) | Các giả định, định nghĩa, mục nhập khẩu và định danh nội dung của chúng; nền tảng logic được chọn |
| Tạo tác (Artifact) | Chính xác các byte chứng chỉ và một mã băm nội dung; nguồn gốc của bên sản xuất |
| Hồ sơ trình kiểm tra (Checker profile) | Định danh tệp thực thi, phiên bản trình kiểm tra/phép tính, chính sách giải mã và lời gọi |
| Chính sách tài nguyên (Resource policy) | Các giới hạn được khai báo, mức sử dụng quan sát được nếu có, kết quả quá giờ hoặc cạn kiệt |
| Kết quả (Result) | Được hồ sơ này chấp nhận, chứng chỉ bị từ chối, hoặc kiểm tra chưa hoàn tất/không khả dụng, kèm chẩn đoán |
| Phép dịch (Translation) | Phát biểu nguồn/đích và bằng chứng rằng ý nghĩa dự kiến của chúng tương ứng |

Một chứng chỉ bị từ chối không chứng minh phủ định của định lý được tuyên bố.
Một kiểm tra chưa hoàn tất không chứng minh định lý lẫn phủ định của nó. Một kiểm tra thành công
chứng minh phán đoán hình thức dưới các giả định của hồ sơ; nó không xác minh một diễn giải
bằng ngôn ngữ tự nhiên hay một khẳng định thực nghiệm về thế giới.

Mọi thay đổi phụ thuộc đều tạo ra một ngữ cảnh kiểm chứng mới. Kết quả chỉ có thể được tái sử dụng
khi toàn bộ định danh phát biểu, môi trường và chính sách vẫn khớp, hoặc một phép truyền tải đã kiểm tra
thiết lập sự bảo toàn bắt buộc. Một tiêu đề định lý hay chuỗi trích dẫn giống hệt nhau là không đủ.
Hãy bảo toàn biên nhận cũ cho ngữ cảnh cũ của nó thay vì âm thầm viết lại ý nghĩa của nó.

## Nền tảng và phép dịch {#foundations-and-translations}

`foundation_profile::FoundationDistribution` phân loại các trích dẫn khung được khai báo,
báo cáo các tên chưa phân giải và kiểm tra một tập hữu hạn các xung đột đã biết.
Cụ thể, xung đột UIP/đơn trị (univalence) phải được diễn giải trên cùng phạm vi kiểu/vũ trụ:
UIP cho một họ tập hợp bị hạn chế khác với việc khẳng định UIP cho mọi kiểu trong một
vũ trụ đơn trị. Chỉ riêng một nhãn phân loại không thể giải quyết sự phân biệt đó.

Noesis nên giữ các môi trường lý thuyết tách biệt và làm cho các diễn giải trở nên tường minh.
Đối với một phép dịch `T` từ lý thuyết `A` sang lý thuyết `B`, bảo toàn chứng minh đòi hỏi
một ánh xạ có cơ sở từ mỗi dẫn xuất nguồn được tiếp nhận `A ⊢ p : P` sang một dẫn xuất đích
`B ⊢ T(p) : T(P)`, với các giả định đã dịch được ghi lại. Tính trung thực, tính bảo toàn
và tương đương là những thuộc tính mạnh hơn và cần lập luận riêng. Một tệp đích đưa `T(P)` vào
như một tiên đề đã ghi nhận một giả định, chứ không truyền tải chứng minh nguồn của nó.

[Xuất chứng minh](./proof-export.md) và
[phát lại trình chứng minh ngoài](../architecture/external-prover-verification.md)
do đó phải được phân loại theo tạo tác mà chúng thực sự kiểm tra:
khung phát biểu, dẫn xuất hình thức và xuất siêu lý thuyết có điều kiện
có hiệu lực bằng chứng khác nhau.

## Kỷ luật tài nguyên {#resource-discipline}

Tiếp nhận chứng chỉ bản địa kiểm tra phạm vi ràng buộc trong quá trình duyệt cấu trúc.
Một biến ngoài phạm vi tạo ra `unbound_variable` ở giai đoạn `admission`,
bao gồm các lần xuất hiện trong đối số bị loại bỏ, trường kiểu dữ liệu và nhánh quy nạp.
Xác thực phạm vi thành công không hàm ý kiểm tra kiểu thành công.

Một dịch vụ chứng minh tiếp nhận các tạo tác không đáng tin cậy. Các giới hạn nên bao phủ
giải mã, kích thước và độ sâu hạng tử, phép quy đổi, cấp phát và tiến trình bên ngoài.
Một bộ đếm nhiên liệu trên một thủ tục rút gọn không giới hạn toàn bộ giao dịch kiểm chứng
hay RAM đỉnh của nó. Hãy dùng cô lập tiến trình và giới hạn tài nguyên bên ngoài ở nơi
trình kiểm tra được chọn không cung cấp các bảo đảm đó.

Hợp đồng dự kiến có tính đơn điệu theo bằng chứng: cạn kiệt ngân sách không trao thêm
thẩm quyền logic mới nào. Một dịch vụ có thể thử lại với ngân sách lớn hơn trong khi
giữ nguyên phát biểu và môi trường. Biên nhận của nó phải phân biệt một nỗ lực bị giới hạn
với một từ chối đã hoàn tất và không được biến một dạng chuẩn bị cắt cụt thành một dạng chuẩn
được khẳng định.

## Kiến trúc này cho phép điều gì {#what-this-architecture-makes-possible}

Hướng đi hữu ích của Verum là một giao diện chung, có thể kiểm tra giữa
mã thực thi, hạng tử chứng minh và các phụ thuộc lý thuyết. Với Noesis, điều đó
hỗ trợ một số năng lực cụ thể:

- **Tái sử dụng tri thức nhận biết giả định:** bảo toàn những kết quả nào vẫn
  khả dụng khi một nền tảng, định nghĩa hoặc định lý được nhập khẩu thay đổi.
- **Công việc liên lý thuyết được kiểm tra:** tách biệt các phép dịch từ vựng khỏi
  các diễn giải bảo toàn chứng minh và lưu giữ nghĩa vụ của từng cầu nối.
- **Nhiều bên sản xuất chứng minh:** con người, chiến thuật, bộ giải và tác tử nhận thức
  có thể đề xuất tạo tác qua cùng một giao diện tiếp nhận. Danh tính của họ không làm thay đổi
  yêu cầu chứng minh.
- **Kiểm chứng có giới hạn, có thể duyệt lại:** giữ cho công việc chưa hoàn tất có thể hành động tiếp,
  tái lập được và tách biệt với các khẳng định đã được thiết lập.

Đây là các yêu cầu kiến trúc với các giao diện có thể kiểm thử. Hoàn thành
có nghĩa là một bộ điều hợp thực tế bảo toàn các phân biệt này xuyên suốt việc nhập, kiểm tra,
lưu trữ và truy xuất. Hồ sơ không giả định một trình quyết định tính nhất quán tổng quát,
một nền tảng phổ quát hay phép dịch chứng minh tự động.
