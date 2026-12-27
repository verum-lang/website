---
sidebar_position: 9
title: "Ranh giới Tin cậy của Nhân"
description: "Bộ kiểm tra kép độc lập verum_proof (verum-native/1), ranh giới ngoài tiến trình verum_source_proof, hạ tầng CoreTerm rộng hơn của verum_kernel, cùng các bảo đảm chính xác của phát lại chứng chỉ, chứng thực bộ giải và sổ đăng ký kiểm toán."
locale: "vi"
canonicalId: "architecture/trusted-kernel"
canonicalSha256: "80e9415ff37a8e94"
slug: "/vi/docs/architecture/trusted-kernel"
---

# Ranh giới Tin cậy của Nhân {#kernel-trust-boundaries}

Verum tách biệt việc xây dựng chứng minh khỏi việc kiểm tra chứng minh. Ranh
giới này là một hợp đồng thực thi: một bộ kiểm tra cụ thể chấp nhận một hạng
thức cụ thể ở một kiểu cụ thể. Ba crate riêng biệt tạo thành ngăn xếp kiểm
tra — `verum_proof`, `verum_source_proof` và `verum_kernel` — và chỉ nêu tên
một crate không xác định được hợp đồng tin cậy nào đã được thực thi.

Mục tiêu kiến trúc là một ngôn ngữ hệ thống trong đó các chứng minh, chương
trình thực thi và các giả định tường minh luôn gắn kết với nhau. Một sự gắn
kết đáng tin cậy đòi hỏi phải phân biệt các bề mặt sau đây.

| Bề mặt | Crate | Đầu vào và thẩm quyền | Điều mà việc chấp nhận thiết lập |
|---|---|---|---|
| `admission::replay` (`verum-native/1`) | `verum_proof` | JSON `Judgment` nghiêm ngặt (`profile`, `statement`, `certificate`), được kiểm tra bởi **cả hai** `proof_checker` (phép thế + WHNF) và `proof_checker_nbe` (NbE) | Cả hai thuật toán đều chấp nhận `Term` đóng tại `statement == claimed_type` dưới nền tảng đã chọn (`Intensional` hoặc `FunctionExtensionality` tùy chọn) |
| `process::worker_with_limits` (`verum-proof`) | `verum_proof` | Cùng phán đoán `verum-native/1` trong một tiến trình con cô lập với trần `setrlimit` của HĐH và giám sát thời gian thực (wall-clock) | Cùng phán quyết kiểm tra kép, cộng thêm một `WorkerReceipt` đã xác minh cô lập các đầu vào không tin cậy khỏi tiến trình chủ |
| `replay` / `SourceReport::decode_for` | `verum_source_proof` | `SourceRequest` nghiêm ngặt (`verum-source-pi-id/1` hoặc `verum-source-finite/1`), phân tích cú pháp qua `verum_fast_parser` và tinh chế thành phán đoán `verum-native/1` trong một worker cô lập | Đúng từng byte mã nguồn UTF-8 và vùng vị trí khớp với ràng buộc SHA-256, giải mã có giới hạn thực thi vỏ bọc JSON và ngân sách `AdmissionLimits`, và phán đoán sau tinh chế vượt qua `verum_proof`; **không** chứng nhận việc hạ bậc trình biên dịch hay thực thi mã bản địa |
| `proof_checker::Certificate::verify` & `proof_checker_nbe::verify_certificate` | `verum_proof` (được tái xuất bởi `verum_kernel`) | `Term` đóng và `claimed_type` | Kiểm tra trực tiếp bằng một thuật toán trên các hàm phụ thuộc, cặp, kiểu đồng nhất, kiểu dữ liệu bậc nhất/có chỉ mục và các định nghĩa cục bộ |
| `infer` / `verify_full` / `verify_with_inductives` | `verum_kernel` | `CoreTerm` đặt tên rộng hơn, ngữ cảnh và các sổ đăng ký tiên đề/kiểu quy nạp | Chấp nhận theo các quy tắc của API đó và các giả định đã đăng ký |
| `replay_smt_cert` / `replay_smt_cert_with_obligation` | `verum_kernel` | Vỏ bọc `SmtCertificate` và mã băm nghĩa vụ kỳ vọng | Kiểm tra vỏ bọc và liên kết mục tiêu, theo sau là từ chối tường minh (`KernelError::UnsupportedSmtCertificate`) cho đến khi có tái cấu trúc được kiểm tra từng quy tắc |
| Sổ đăng ký kiểm toán & `VerificationVerdict::StructuralOnly` | `verum_kernel` | Các bản kê khai quy tắc, trích dẫn và các yêu cầu đã khai báo | Kiểm tra cấu trúc và bản ghi nguồn gốc (`StructuralOnly`), tách biệt với phát lại định lý `Discharged` |

Nguồn:
[`verum_proof/src/admission.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_proof/src/admission.rs),
[`verum_proof/src/process.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_proof/src/process.rs),
[`verum_proof/src/proof_checker.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_proof/src/proof_checker.rs),
[`verum_proof/src/proof_checker_nbe.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_proof/src/proof_checker_nbe.rs),
[`verum_source_proof/src/lib.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_source_proof/src/lib.rs),
[`verum_kernel/src/infer.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_kernel/src/infer.rs),
[`verum_kernel/src/support.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_kernel/src/support.rs).

## Bắt đầu nhanh {#quick-start}

Chạy một định lý số học đóng được kiểm chứng không cần tiên đề ngoài song song với hàm `main` thực thi của nó:

```verum
/// Closed kernel-checked arithmetic claim verified without external axioms.
theorem zero_left_identity(n: Int)
    ensures 0 + n == n
{
    proof by auto
}

fn main() {
    let v = 0 + 99;
    assert_eq(v, 99);
    print(f"trusted-kernel zero_left_identity ok: {v}");
}
```

## Vị trí của nhân {#where-the-kernel-sits}

```mermaid
flowchart LR
    SRC["Khai báo mã nguồn Verum"] --> SP["verum_source_proof<br/>(tiến trình worker cô lập: pi-id/1 hoặc finite/1)"]
    SP --> C["Phán đoán verum-native/1 đóng"]
    P["Bộ tạo chứng chỉ trực tiếp"] --> C
    C --> ADM["verum_proof::admission<br/>(giải mã chặt chẽ + giới hạn cấu trúc)"]
    ADM --> A["proof_checker (phép thế + WHNF)"]
    ADM --> B["proof_checker_nbe (NbE)"]
    A --> V["ReplayOutcome::Accepted<br/>(cả hai phải đồng thuận)"]
    B --> V
    S["Kết quả bộ giải SMT + SmtCertificate"] --> R["verum_kernel kiểm tra vỏ bọc + băm"]
    R --> W["Từ chối: UnsupportedSmtCertificate"]
    F["Khai báo khung lý thuyết & bản kê khai"] --> T["VerificationVerdict::StructuralOnly"]
```

Đối với tuyến chứng chỉ tối thiểu, tìm kiếm chiến thuật và tinh chế không
cần phải được tin cậy để sinh ra các hạng thức đúng kiểu: kết quả sẽ được
kiểm tra lại. Tuy nhiên, việc kiểm tra một hạng thức không thiết lập được
rằng kiểu tuyên bố của nó chính là phát biểu mà người dùng mong muốn. Ràng
buộc các phát biểu nguồn, các định nghĩa được nhập và các chứng chỉ là một
nghĩa vụ riêng biệt của bên tạo và bên tiêu thụ.

Cầu nối từ AST sang mục tiêu tối thiểu từ chối tường minh các tham số định lý
và mệnh đề `requires`, các hợp đồng hàm nguồn và các kiểu tinh chỉnh nguồn.
Các tuyến này trả về `UnsupportedExpression` trước khi xây dựng mục tiêu
nhân. Các đầu vào `VerificationGoal` hình thức tường minh vẫn là một API riêng
biệt. Xem [ranh giới từ mã nguồn sang mục tiêu](../verification/knowledge-systems.md#source-to-goal-boundary)
để biết phân mảnh được chấp nhận và các kết quả từ chối.

## `verum_proof` và bộ kiểm tra kép `verum-native/1` {#verumproof-and-the-verum-native-1-dual-checker}

`crates/verum_proof` (`#![forbid(unsafe_code)]`) là crate kiểm tra hạng thức
chứng minh khả chuyển độc lập; `verum_kernel::proof_checker` và
`verum_kernel::proof_checker_nbe` là các lớp tái xuất mỏng của các mô-đun
thuộc crate này.

Điểm vào tiếp nhận `verum_proof::admission::replay` thực thi một đường ống
đa giai đoạn nghiêm ngặt cho hồ sơ **`verum-native/1`** (nội hàm; trình kiểm
chứng cũng có thể chủ động bật tùy chọn `verum-native-funext/1` cho tính ngoại
diên của hàm, và các sản phẩm gửi vào không thể âm thầm tăng cường hồ sơ đã
chọn):

1. **Giải mã nghiêm ngặt và giới hạn cấu trúc (`AdmissionLimits`)**: thực thi
   số byte đầu vào tối đa, độ sâu lồng nhau của bộ chứa JSON theo vòng lặp, số
   lượng nút và độ sâu hạng thức mà không gây tràn ngăn xếp khi giải tuần tự
   hóa đệ quy; từ chối các trường JSON không xác định hoặc bị trùng lặp.
2. **Ràng buộc phạm vi và phát biểu**: kiểm tra mọi biến de Bruijn đều đóng
   bên trong các bộ ràng buộc của chúng và `judgment.statement ==
   judgment.certificate.claimed_type`.
3. **Kiểm tra hạng thức độc lập kép**: chạy **cả hai** bộ kiểm tra phép
   thế/WHNF (`Certificate::verify_with_foundation`) và bộ kiểm tra chuẩn hóa
   theo lượng giá (`proof_checker_nbe::verify_certificate_with_foundation`). Cả
   hai đều phải thành công mới trả về `ReplayOutcome::Accepted`.
4. **Kết quả vận hành định kiểu và danh tính bộ kiểm tra**: mọi thất bại đều
   ánh xạ tới một `ReplayOutcome` tường minh (`Accepted`, `Rejected`,
   `Unsupported`, `ResourceExhausted`, `Inconclusive`) để nhiên liệu chuẩn
   hóa hay giới hạn cấu trúc không bao giờ ngụy trang thành sự từ chối ngữ
   nghĩa. Mỗi `Report` mang một mã băm BLAKE3 `checker_identity()` phủ lên
   chính sách tiếp nhận, hồ sơ và mã nguồn bộ kiểm tra.

Đối với các đầu vào không tin cậy, `verum_proof::process` (và tệp thực thi
`verum-proof`) thực thi việc phát lại trong một tiến trình con cô lập với các
trần `setrlimit` của HĐH (`RLIMIT_CPU`, `RLIMIT_STACK`, `RLIMIT_FSIZE`,
`RLIMIT_CORE = 0`, và `RLIMIT_AS` trên Unix không phải macOS) cộng thêm giám
sát thời gian thực (wall-clock) từ tiến trình cha, xác minh `WorkerReceipt`
trả về trước khi chấp nhận phán quyết.

## Ranh giới ngoài tiến trình `verum_source_proof` {#verumsourceproof-out-of-process-source-boundary}

`crates/verum_source_proof` cung cấp khả năng tinh chế mã nguồn chính xác
dạng tùy chọn trên nền trình phân tích cú pháp sản phẩm (`verum_fast_parser`)
và `verum_proof`:

- **Hai hồ sơ tường minh**: `verum-source-pi-id/1` tinh chế một khai báo
  `theorem`, `lemma` hoặc `corollary` cấp cao nhất được chọn (bao gồm các tích
  phụ thuộc viết bằng `forall` hoặc các giả thuyết luật phụ thuộc bậc 2 chỉ
  dùng ở tầng meta `fn<i: meta X>() -> E(...)` được khởi tạo qua phép áp dụng
  hạng thức tường minh `law(j)`, đồng thời từ chối các khai báo có thuộc tính
  đòi hỏi ngữ nghĩa tường minh); `verum-source-finite/1` kiểm tra các hợp đồng
  của một phân mảnh mã nguồn hữu hạn toàn phần.
- **Ràng buộc mã nguồn chính xác**: mỗi `SourceReport` ràng buộc mã băm
  SHA-256 của toàn bộ byte mã nguồn, vùng vị trí khai báo UTF-8 chính xác,
  danh tính bộ tinh chế, cùng `Report` và `Judgment` `verum-native/1` được
  nhúng (`SourceOutcome`: `Verified`, `Rejected`, `Unsupported`,
  `Inconclusive`, `Unavailable`).
- **Cô lập ngoài tiến trình và giải mã báo cáo có giới hạn**: các yêu cầu mã
  nguồn không tin cậy chạy trong một tiến trình worker có giới hạn
  (`WORKER_LIMITS`, tệp thực thi `verum-source-replay`) thay vì chạy nội tiến
  trình bên trong máy chủ hoặc IDE. Bên gọi giải mã và xác thực đầu ra của
  worker qua `SourceReport::decode_for(&bytes, &request)` (hoặc
  `SourceReport::decode_bounded` + `validate_for`), vốn thực hiện kiểm tra vỏ
  bọc JSON ngăn xếp `O(1)` theo vòng lặp (`REPORT_JSON_NESTING_LIMIT`) và
  thực thi các giới hạn cấu trúc `AdmissionLimits` — xử lý các báo cáo chứng
  minh hợp lệ sâu hơn 128 bộ chứa JSON trên ngăn xếp thông thường — trước khi
  xác minh hồ sơ, khai báo, mã băm nguồn/vùng vị trí, danh tính bộ tinh chế và
  tính nhất quán của bộ kiểm tra bản địa.
- **Giới hạn phạm vi**: không hồ sơ mã nguồn nào chứng nhận việc hạ bậc trình
  biên dịch, thực thi mã byte hay sinh mã máy bản địa.

Với đồ thị chứng minh Pi/Id, `verum-source-replay --modules-review` đề xuất một mục tiêu để xem xét. Hãy lưu mục tiêu đã duyệt riêng với dữ liệu đầu vào. `verum-source-replay --modules-replay approved.json` đối chiếu toàn bộ đồ thị nhập mô-đun với mục tiêu đó rồi chuyển từng phán đoán đóng đến `verum-proof` trong cùng thư mục. Chỉ đề xuất mục tiêu thì chưa đủ để xác nhận định lý.

## Phép tính CoreTerm {#the-coreterm-calculus}

Hai ngôn ngữ hạng thức có các vai trò tách biệt:

- **`proof_checker::Term`** sử dụng chỉ số de Bruijn, các biểu thức tầng vũ
  trụ, hàm và cặp phụ thuộc, kiểu đồng nhất, tính phản xạ và một bộ loại trừ
  truyền tải có chỉ mục điểm cuối. Nó cũng mang các khai báo kiểu dữ liệu bậc
  nhất hoàn chỉnh với các trường và chỉ mục phụ thuộc, hàm tạo thuộc quyền sở
  hữu, quy nạp có chỉ mục và các định nghĩa cục bộ đã kiểm tra. Nó không có
  bất kỳ hàm tạo `Axiom`, SMT, tinh chỉnh hay cubical tùy ý nào.
- **`term::CoreTerm`** là biểu diễn ràng buộc có tên rộng hơn được dùng bởi
  hạ tầng tinh chế và kiểm chứng. Nó cũng biểu diễn các phép tinh chỉnh, phép
  toán cubical, thương (quotient), kiểu quy nạp, tính thái (modality) và các
  tiên đề đã đăng ký. Sự hiện diện của một hàm tạo không phải là bằng chứng
  cho thấy mọi cách dùng ở ngôn ngữ bề mặt đều hạ bậc được về ngôn ngữ chứng
  chỉ tối thiểu.

Xem [tài liệu tham khảo quy tắc hạng thức chứng minh](../verification/trusted-kernel.md)
để biết phân mảnh được chấp nhận. Bên tiêu thụ phải nêu rõ một sản phẩm lưu
trữ sử dụng phép tính nào; hai phép tính này không thể hoán đổi cho nhau chỉ
bằng cách thay đổi nhãn định dạng.

## Các quy tắc định kiểu {#typing-rules}

Bộ kiểm tra chứng chỉ tối thiểu bắt đầu từ một ngữ cảnh rỗng. Nó xác thực
kiểu tuyên bố, suy diễn kiểu của hạng thức chứng minh, rồi kiểm tra phép
chuyển đổi. Các tầng vũ trụ và các phép thế phụ thuộc là một phần của kiểm
tra này. Một phán đoán ngữ cảnh mở được chấp nhận chỉ có điều kiện trên ngữ
cảnh đó; nó không phải là một định lý đóng cho đến khi các giả định của nó
được giải tỏa hoặc trừu tượng hóa.

Hàm đặt tên `verify_full` nhận một sổ đăng ký tiên đề;
`verify_with_inductives` cũng nhận một sổ đăng ký kiểu quy nạp. Ranh giới tin
cậy của chúng bao gồm các khai báo đã kiểm tra và các giả định tường minh
được các tuyến đó sử dụng. Một cuộc kiểm toán sổ đăng ký thành công không thay
thế cho việc kiểm tra một chứng minh cụ thể đối chiếu với phát biểu đầy đủ của
nó.

Đối với `CoreTerm::Refine` có tên, việc hình thành đòi hỏi một kiểu nền trong
một vũ trụ và một vị từ mở có kiểu `Prop` trong ngữ cảnh được mở rộng bởi bộ
ràng buộc tinh chỉnh. Bộ kiểm tra chuẩn hóa kiểu vị từ đã suy diễn và thực thi
độc lập giới hạn độ sâu. Một giá trị Boolean thông thường, giá trị dữ liệu,
kiểu hoặc chứng minh của một mệnh đề khác không thể thay thế cho chính mệnh
đề đó. Một vị từ mã nguồn kiểu Boolean cần được phản chiếu có kiểm tra thành
một mệnh đề trước ranh giới này. Việc hình thành xác lập rằng kiểu tinh chỉnh là
một kiểu; nó không cung cấp phần tử cư trú nào và không chứng minh bất kỳ thực
thể nào của vị từ của nó. Quy tắc này không mở rộng phép tính chứng chỉ khả
chuyển riêng biệt bằng một hàm tạo tinh chỉnh.

## Hàm substitute {#the-substitute-function}

Bộ kiểm tra tối thiểu cài đặt tránh bắt giữ biến thông qua dịch chuyển và
phép thế de Bruijn. Bản cài đặt `CoreTerm` rộng hơn sử dụng bộ ràng buộc có
tên và sinh tên mới. Các thuật toán vận hành trên các vật mang khác nhau và
được kiểm thử tách biệt.

Một bài kiểm thử phép thế có thể phát hiện một khiếm khuyết cài đặt cụ thể.
Một định lý bảo toàn siêu lý thuyết hoàn chỉnh sẽ còn liên kết tất cả các
đầu vào, ngữ cảnh và phép rút gọn hợp lệ. Đây là những dạng bằng chứng khác
nhau.

## Đẳng thức định nghĩa {#definitional-equality}

Phép chuyển đổi phụ thuộc vào bộ kiểm tra được chọn và môi trường sẵn có cho
nó. Bộ chuẩn hóa rộng hơn có thể mở rộng các định nghĩa sổ đăng ký trong suốt
khi được cung cấp sổ đăng ký của chúng; một tiên đề mờ đục vẫn giữ nguyên
tính mờ đục. Do đó, thêm một sổ đăng ký có thể kích hoạt các đẳng thức mà một
lời gọi không có sổ đăng ký không thể thiết lập. Mã chuẩn hóa dùng chung
không làm cho các điểm vào trở nên thay thế được cho nhau.

Một bộ kiểm tra có giới hạn có thể không hoàn tất được phép chuyển đổi. Bên
tiêu thụ phải lưu giữ kết quả tài nguyên đó thay vì suy diễn rằng mệnh đề sai.
[Hồ sơ hệ thống tri thức](../verification/knowledge-systems.md) quy định cách
lưu giữ sự phân biệt này trong bằng chứng kiểm chứng được lưu trữ.

## `AxiomRegistry` {#axiomregistry}

Sổ đăng ký ghi nhận các khai báo có tên, các kiểu đã khai báo và quy thuộc
khung lý thuyết. Các định nghĩa trong suốt và các giả định mờ đục có vai trò
khác nhau: một định nghĩa có phần thân để kiểm tra; một định đề mở rộng những
gì có thể được giả định. Một tài liệu tham khảo thư mục mô tả nguồn gốc của
một giả định, không phải một hạng thức chứng minh thiết lập giả định đó.

Phân loại hồ sơ nền tảng có thể phơi bày các bất tương thích đã khai báo và
các trích dẫn chưa được giải quyết. Nó không chứng minh tính nhất quán tương
đối hay xây dựng một phép diễn giải trung thực giữa các nền tảng tùy ý.

## Chứng chỉ SMT {#the-smt-certificate}

`SmtCertificate` mang phiên bản vỏ bọc, danh tính backend, các byte vết, mã
băm nghĩa vụ và siêu dữ liệu chẩn đoán. Nhân thực thi xác thực vỏ bọc trước
khi báo `UnsupportedSmtCertificate`: đầu ra bộ giải mờ đục không có tái cấu
trúc được kiểm tra và không thể tạo ra chứng nhân tiên đề hay một chứng minh.
Các vỏ bọc sai định dạng vẫn giữ nguyên các lỗi xác thực cụ thể của chúng.

`replay_smt_cert_with_obligation` còn so sánh thêm mã băm kỳ vọng được cung
cấp trước khi từ chối bằng chứng không được hỗ trợ. Điều này phát hiện vỏ bọc
dành cho một nghĩa vụ khác; một mã băm khớp không phải là chứng minh cũng
không phải sự cho phép thừa nhận kết quả của bộ giải. Mã băm kỳ vọng phải đến
từ mục tiêu tiêu thụ, không phải từ chính chứng chỉ.

Việc tiếp nhận đòi hỏi tái cấu trúc được kiểm tra từng quy tắc hoặc một thủ
tục quyết định đã được kiểm chứng áp dụng lên đúng nghĩa vụ đó. Chẩn đoán và
vết của bộ giải vẫn là bằng chứng hữu ích cho việc điều tra, nhưng không phải
là các phép dẫn xuất `.vproof` tối thiểu. Bản kiểm kê quy tắc trừu tượng ghi
nhận `K_Smt` là `Unsupported` và loại trừ nó khỏi các quy tắc suy diễn được
xuất và các tổng hợp định lý. Trong `verum_kernel::verdict`, các kiểm tra cấu
trúc, kiểm toán bản kê khai và kiểm tra trích dẫn báo cáo
`VerificationVerdict::StructuralOnly` — tách biệt tường minh khỏi
`VerificationVerdict::Discharged` — để các quan sát chẩn đoán không bao giờ
trao thẩm quyền giải tỏa định lý.

## Liệt kê TCB {#tcb-enumeration}

Đối với một chứng chỉ tối thiểu đóng, ranh giới thực thi bao gồm bộ kiểm tra
đã chọn, bộ giải mã chứng chỉ, bộ công cụ/runtime máy chủ và phần cứng máy.
Ranh giới ý nghĩa còn bao gồm thêm sự tương ứng giữa `claimed_type` và phát
biểu mà người dùng dự định.

Các tuyến rộng hơn bổ sung thêm các giả định riêng của chúng: các sổ đăng ký,
các chứng thực bộ giải, các giả định chứng minh ngoại lai hoặc ngữ nghĩa biên
dịch. Hãy giữ các phụ thuộc này gắn liền với kết quả. Việc tự lưu trữ
(self-hosting) thay đổi ngôn ngữ cài đặt; tự nó không loại bỏ sự tin cậy vào
trình biên dịch hay thiết lập tính nhất quán.

`KernelV0Kernel` gọi bộ kiểm tra chứng chỉ trực tiếp trước khi kiểm tra bản
kê khai khởi động và các yêu cầu siêu lý thuyết đã khai báo của nó. Do đó nó
bổ sung các kiểm tra chính sách, chứ không phải một thuật toán kiểm tra hạng
thức thứ ba độc lập. Xem [kiểm chứng đối chiếu](../verification/two-kernel-architecture.md).

## Độ phủ kiểm thử {#test-coverage}

Chạy từ thư mục mã nguồn Verum:

```bash
cargo test -p verum_proof
cargo test -p verum_source_proof
cargo test -p verum_kernel --lib
verum audit --proof-term-library --format json
verum audit --differential-kernel --format json
```

Các lệnh kiểm toán sử dụng tệp thực thi `verum` trên đường dẫn đã chọn. Ghi
lại danh tính của nó và lưu giữ các đối chứng dương tính lẫn từ chối cùng với
báo cáo. Một bộ kiểm thử đạt yêu cầu cung cấp bằng chứng cho các trường hợp
đã thực thi; một bản kê khai sạch hay sự đồng thuận giữa các bộ kiểm tra
không phải là một chứng minh cho tính vững chắc của toàn bộ bản cài đặt.

## Xem thêm {#see-also}

- [Hồ sơ kiểm chứng hệ thống tri thức](../verification/knowledge-systems.md)
  — các kiểm tra tái lập được và hợp đồng tích hợp Noesis.
- [Bộ kiểm tra hạng thức chứng minh tin cậy](../verification/trusted-kernel.md)
  — các quy tắc, ngôn ngữ chứng chỉ và các giới hạn.
- [Kiểm chứng bằng bộ chứng minh bên ngoài](./external-prover-verification.md)
  — điều mà sự chấp nhận của công cụ ngoại lai thiết lập.
- [Đường ống kiểm chứng](./verification-pipeline.md)
  — tích hợp hướng về trình biên dịch.
