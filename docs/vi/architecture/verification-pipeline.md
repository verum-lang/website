---
sidebar_position: 14
title: "Quy trình kiểm chứng"
description: "Hệ thống con kiểm chứng SMT — VCGen, định tuyến, portfolio, trích xuất chứng minh và ranh giới phát lại, bộ nhớ đệm, cùng các API kiểm tra nhân tin cậy."
locale: "vi"
canonicalId: "architecture/verification-pipeline"
canonicalSha256: "0f0cdf1f6012a593"
slug: "/vi/docs/architecture/verification-pipeline"
---

# Quy trình kiểm chứng {#verification-pipeline}

Trang này mô tả kiến trúc nội bộ của **hệ thống con kiểm chứng SMT** trong Verum
dành cho các nhà phát triển trình biên dịch. Hệ thống con này có hai điểm gọi
trong quy trình biên dịch:

:::note{title="Lựa chọn bộ giải là chi tiết cài đặt"}
Tầng ngôn ngữ giao tiếp với một backend SMT trừu tượng thông qua trait bộ chuyển đổi `SmtBackend`. Trình biên dịch điều phối các nghĩa vụ đến một hoặc nhiều bộ chuyển đổi bộ giải thông qua bộ định tuyến năng lực; việc lựa chọn bộ chuyển đổi cụ thể là chi tiết cài đặt nội bộ, không thuộc hợp đồng ngôn ngữ của Verum.
:::

- **Giai đoạn 3a — kiểm chứng hợp đồng** — giải tỏa các literal
  `contract#"..."` trước khi bộ kiểm tra kiểu xử lý hàm được chú thích.
- **Giai đoạn 4 — kiểm chứng tinh chỉnh / phụ thuộc** — chạy như một
  bước con của phân tích ngữ nghĩa (`DependentVerifier`), thu thập các
  nghĩa vụ kiểu tinh chỉnh, các mệnh đề `ensures` / `requires`, và
  các bất biến vòng lặp.

Kết quả từ cả hai giai đoạn được đưa vào sinh mã VBC ở Giai đoạn 5 dưới dạng
các gợi ý nâng tầng (tier-promotion) và loại bỏ kiểm tra biên. Để xem mô hình
hướng người dùng, hãy xem **[Kiểm chứng tiệm tiến](/vi/docs/verification/gradual-verification)**;
để xem chính sách chọn bộ giải, hãy xem **[Định tuyến SMT](/vi/docs/verification/smt-routing)**.

## Bắt đầu nhanh {#quick-start}

Chạy một mô-đun đơn lẻ thực hành thu thập nghĩa vụ, mã hóa SMT và giải tỏa định lý từ đầu đến cuối:

```verum
/// Single-file target exercising obligation collection, SMT encoding, and proof checking.
fn safe_sub_clamped(a: Int, b: Int) -> Int
    requires a >= 0 && b >= 0 && a <= 1_000_000 && b <= 1_000_000
    ensures result >= 0 && result <= a
{
    if a >= b { a - b } else { 0 }
}

theorem sub_clamped_zero_right(a: Int)
    requires a >= 0 && a <= 1_000_000
    ensures a - 0 == a
{
    proof by auto
}

fn main() {
    assert_eq(safe_sub_clamped(10, 3), 7);
    assert_eq(safe_sub_clamped(3, 10), 0);
    print(f"verification-pipeline safe_sub_clamped(10, 3) = {safe_sub_clamped(10, 3)}");
}
```

## Tổng quan các giai đoạn con {#sub-phase-overview}

Cách đánh số nội bộ (5.1–5.7) dưới đây là các giai đoạn nội bộ riêng
của hệ thống con — tức công việc của bộ giải, không phải các giai đoạn
công khai của pipeline.

| Giai đoạn con | Bước | Tóm tắt |
|---|---|---|
| **5.1** | Thu thập nghĩa vụ | kiểu tinh chỉnh, `requires` / `ensures`, bất biến vòng lặp, gợi ý CBGR |
| **5.2** | Mã hóa SMT | `verum_smt::expr_to_smtlib` + chèn định nghĩa phản chiếu (reflected-definition) |
| **5.3** | Bộ định tuyến năng lực | phân loại lý thuyết → bộ chuyển đổi / portfolio |
| **5.4** | Bộ thực thi | đồng bộ / portfolio / kiểm chứng chéo, giới hạn thời gian theo từng nghĩa vụ |
| **5.5** | Trích xuất chứng minh & ranh giới phát lại | trích xuất nhật ký chẩn đoán của bộ giải; nhân từ chối dấu vết SMT mờ đục (`UnsupportedSmtCertificate`) |
| **5.6** | Bộ nhớ đệm | dấu vân tay SMT-LIB → kết quả, `target/smt-cache/` |
| **5.7** | Loại bỏ kiểm tra biên & gợi ý CBGR | thông báo cho sinh mã VBC Giai đoạn 5 và đơn hình hóa Giai đoạn 6 về các truy cập mảng đã chứng minh an toàn và các tầng tham chiếu |

```mermaid
flowchart TD
    IN[["TypedAST<br/>(từ Giai đoạn 4)"]]
    S1["5.1 · Thu thập nghĩa vụ<br/><i>tinh chỉnh, ensures/requires,<br/>bất biến vòng lặp, gợi ý CBGR</i>"]
    S2["5.2 · Mã hóa SMT<br/><i>expr_to_smtlib + các định nghĩa phản chiếu</i>"]
    S3["5.3 · Bộ định tuyến năng lực<br/><i>phân loại lý thuyết →<br/>bộ chuyển đổi / portfolio</i>"]
    S4["5.4 · Bộ thực thi<br/><i>đồng bộ · portfolio ·<br/>kiểm chứng chéo · giới hạn thời gian</i>"]
    S5["5.5 · Trích xuất chứng minh & ranh giới phát lại<br/><i>trích xuất nhật ký bộ giải · ranh giới nhân tường minh</i>"]
    S6["5.6 · Bộ nhớ đệm<br/><i>dấu vân tay SMT-LIB → kết quả</i>"]
    S7["5.7 · Loại bỏ kiểm tra biên & gợi ý CBGR<br/><i>truy cập mảng an toàn · các tầng</i>"]
    OUT[["TypedAST có chú thích + bằng chứng kiểm chứng"]]

    IN --> S1 --> S2 --> S3 --> S4 --> S5 --> S6 --> S7 --> OUT
```

## 5.1 — Thu thập nghĩa vụ kiểm chứng {#5-1-obligation-collection}

Duyệt qua `TypedAST` (và MIR nhánh kiểm chứng khi được hạ bậc) và phát ra một `VerificationObligation` cho mỗi
khẳng định logic phải thỏa mãn:

Mỗi `VerificationObligation` mang một định danh, một loại, các ràng buộc
đang trong phạm vi tạo thành ngữ cảnh của nó, một vị từ mục tiêu,
vùng mã nguồn (source span) nơi nó được phát ra, và một chế độ kiểm chứng
(`runtime` / `static` / `smt` / `portfolio` / `certified`).

Hai kiểu liệt kê `ObligationKind` mô hình hóa các nghĩa vụ được truyền qua
`verum_verification`:

- **`verum_verification::context::ObligationKind`**: `RefinementConstraint`,
  `MemorySafety`, `DataRaceFreedom`, `Precondition`, `Postcondition`,
  `LoopInvariant`, `Termination`, và `Custom`.
- **`verum_verification::proof_validator::ObligationKind`** (các dạng truyền tải
  đo lường từ xa / chẩn đoán chuẩn hóa): `Precondition`, `Postcondition`,
  `InvariantEstablishment`, `InvariantPreservation`, `Termination`,
  `Assertion`, `Refinement`, `MemorySafety`, và `UserGoal`.

| Loại | Nguồn |
|---|---|
| `RefinementConstraint` / `Refinement` | Một kiểu tinh chỉnh chẳng hạn như `Int { self > 0 }` hoặc một ranh giới thu hẹp. |
| `Precondition` | Một mệnh đề `where requires`. |
| `Postcondition` | Một mệnh đề `where ensures`. |
| `LoopInvariant` / `InvariantEstablishment` / `InvariantPreservation` | Một mệnh đề `invariant` trên vòng lặp. |
| `Termination` | Một độ đo kết thúc `decreases`. |
| `MemorySafety` | Một phép kiểm tra CBGR / an toàn tham chiếu. |
| `DataRaceFreedom` | Một phép kiểm tra an toàn đồng thời. |
| `Assertion` / `UserGoal` / `Custom` | Các khẳng định tường minh và mục tiêu chứng minh do người dùng cung cấp. |

Nguồn: `verum_verification::context`, `verum_verification::proof_validator`,
cùng với các hook trong `verum_compiler::phases::verification_phase` và
`verum_types::infer` phát ra nghĩa vụ trong quá trình phân tích luồng (flow analysis).

## 5.2 — Mã hóa SMT {#5-2-smt-encoding}

`verum_smt::expr_to_smtlib` dịch các biểu thức Verum sang SMT-LIB 2.6.
Bộ dịch xử lý:

- Các kiểu nguyên thủy → các sort SMT (`Int`, `Real`, `Bool`, `Bitvector N`).
- Các kiểu dữ liệu đại số → `declare-datatypes` của SMT.
- Các vị từ phản chiếu (reflected predicates) → `declare-fun` cùng với
  một tiên đề định nghĩa lượng từ hóa toàn thể (không mã hóa đệ quy).
- Các thể hiện hóa tổng quát → các sort SMT đã đơn hình hóa (monomorphised).
- Các kiểu khối / đường đi (cubical / path types) → chiếu xuống nội dung tính toán của chúng.

Chèn định nghĩa phản chiếu: tập con các hàm phản chiếu có thể đạt tới từ
nghĩa vụ hiện tại được thu thập (qua bao đóng bắc cầu), và phần thân của chúng
được phát ra dưới dạng `(define-fun-rec …)` trước `(assert (not goal))` của nghĩa vụ.

## 5.3 — Bộ định tuyến năng lực {#5-3-capability-router}

`verum_smt::capability_router` phân loại từng nghĩa vụ theo mức độ sử dụng
lý thuyết. Bộ phân loại duyệt AST mục tiêu và gắn thẻ các lý thuyết mà nó
động tới; sau đó bộ định tuyến ánh xạ tập lý thuyết sang một lựa chọn bộ chuyển đổi.

| Dạng AST gặp phải | Thẻ lý thuyết được thêm |
|---|---|
| Add / Sub / Mul | LIA |
| Mul của hai biểu thức không phải hằng | NIA (phi tuyến) |
| Bit-and / Bit-or / Shift | BV |
| Index / Length | Array |
| Concat / Matches | String |
| Forall / Exists | Quantifier |

Ánh xạ từ tập thẻ kết quả sang lựa chọn bộ chuyển đổi tuân theo các quy tắc
dưới đây. Bộ định tuyến không chỉ định đích danh bộ giải nào — nó chọn bộ
chuyển đổi có thứ hạng cao nhất mà các năng lực khai báo của nó bao phủ tập thẻ.
Khi chế độ portfolio có hiệu lực, nhiều bộ chuyển đổi sẽ chạy đua song song với nhau.

| Tập thẻ | Lựa chọn bộ chuyển đổi |
|---|---|
| Tập con của `LIA ∪ BV ∪ Array ∪ Quantifier` | Bộ chuyển đổi mạnh nhất về số học tuyến tính. |
| Chứa `String` hoặc `NIA` | Bộ chuyển đổi mạnh nhất về các lý thuyết đó. |
| Chứa `FiniteModelFinding` | Bộ chuyển đổi công bố khả năng tìm mô hình hữu hạn. |
| Trường hợp khác (và chế độ portfolio bật) | Cho các bộ chuyển đổi khả dụng chạy đua song song. |
| Trường hợp khác | Bộ chuyển đổi có thứ hạng mặc định. |

## 5.4 — Bộ thực thi {#5-4-executor}

Ba chiến lược thực thi:

| Chế độ | Hành vi | Kích hoạt |
|---|---|---|
| **Đơn (Single)** | Điều phối tới bộ giải do bộ định tuyến chọn; chờ kết quả | `@verify(formal)` |
| **Portfolio** | Cả hai bộ giải cùng tìm kiếm chứng minh song song; câu trả lời đầu tiên thắng | `@verify(thorough)` / `@verify(reliable)` |
| **Kiểm chứng chéo (Cross-validate)** | Portfolio cộng với một kỹ thuật trực giao; yêu cầu thống nhất; báo lỗi nếu bất đồng | `@verify(certified)` |

Giới hạn thời gian: mặc định 10 giây (`10_000` ms) cho mỗi nghĩa vụ, có thể cấu hình qua
`verum.toml [verify] solver_timeout_ms`. Khi hết thời gian, chiến lược dự phòng
(mặc định là `other-solver`) sẽ thử lại với bộ giải không được ưu tiên.

## 5.5 — Trích xuất chứng minh và chứng nhận {#5-5-proof-extraction-certification}

Khi trích xuất chứng minh được bật, `verum_smt::proof_extraction` có thể yêu cầu
các đối tượng chứng minh và lõi không thỏa mãn tối thiểu (minimal unsat cores) từ phản hồi
`unsat` của bộ giải và chuẩn hóa chúng thành các cây chứng minh chẩn đoán có cấu trúc
để kiểm tra, lưu bộ nhớ đệm và xuất ra.

:::caution{title="Ranh giới phát lại chứng chỉ SMT"}
Nhật ký chứng minh của bộ giải là **bằng chứng chẩn đoán**, không phải chứng chỉ
chứng minh được phát lại bởi nhân. Trong `verum_kernel`, `replay_smt_cert` và
`replay_smt_cert_with_obligation` xác thực phong bì `SmtCertificate`
(phiên bản lược đồ, thẻ backend được nhận diện, dấu vết khác rỗng, thẻ quy tắc, và
mã băm nghĩa vụ do bên gọi cung cấp) rồi **từ chối một cách tường minh các dấu vết bộ giải
mờ đục bằng `KernelError::UnsupportedSmtCertificate`**.

Việc kiểm tra cấu trúc của siêu dữ liệu bộ giải hoặc các trích dẫn kiểm toán mà không
có một chứng minh được phát lại độc lập cho mệnh đề đã nêu chỉ tạo ra
`VerificationVerdict::StructuralOnly`, không phải giải tỏa định lý. Việc chấp nhận
được kiểm tra bằng máy nằm ngoài ranh giới tin cậy của bộ giải sử dụng các hạng tử
chứng minh bản địa đóng (closed native proof terms) được kiểm tra bởi `verum_proof`
(bộ kiểm tra kép bằng phép thế và chuẩn hóa theo đánh giá `verum-native/1`); hãy xem
**[Ranh giới tin cậy của nhân](/vi/docs/architecture/trusted-kernel)**.
:::

**Xóa chứng minh (Proof erasure)** (mặc định, được điều khiển bởi `[codegen] proof_erasure = true`):
các khai báo chứng minh và nội dung chứng minh ma (ghost proof content) bị xóa trước khi
sinh mã VBC ở Giai đoạn 5 để tệp thực thi biên dịch ra không phải chịu chi phí kiểm tra chứng minh lúc chạy.

## 5.6 — Bộ nhớ đệm {#5-6-caching}

**Khóa**: SHA-256 của văn bản truy vấn SMT-LIB đã chuẩn hóa cộng với bộ
phiên bản bộ giải và mã băm cấu hình.

**Lưu trữ**: `.verum/verify-cache`, lập chỉ mục theo dấu vân tay của từng nghĩa vụ,
lưu kết quả kiểm chứng (`sat` / `unsat` / `unknown` / `timeout`) và siêu dữ liệu liên quan.

**Vô hiệu hóa**:
- Văn bản nghĩa vụ thay đổi → mã băm mới, trượt bộ nhớ đệm (cache miss).
- Nâng cấp bộ giải hoặc thay đổi cấu hình → lệch bộ phiên bản / mã băm cấu hình, vô hiệu hóa.
- Thủ công: xóa `.verum/verify-cache` hoặc chạy `verum clean --all`.

Chấp nhận từ bộ nhớ đệm tái sử dụng các phán quyết kiểm chứng đã lưu cho các nghĩa vụ
không đổi; nó không nâng cấp một phán quyết của bộ giải SMT thành một chứng minh bản địa
được nhân kiểm tra.

## 5.7 — Loại bỏ kiểm tra biên và gợi ý CBGR {#5-7-bounds-elimination-cbgr-hints}

Kết quả của bộ kiểm chứng được truyền tiếp sang sinh mã VBC Giai đoạn 5 và
đơn hình hóa (monomorphization) Giai đoạn 6:

- **Loại bỏ kiểm tra biên mảng**: nếu bộ giải chứng minh được `i < xs.len()`
  tại mọi điểm gọi, phép kiểm tra biên được gỡ bỏ trước khi sinh mã.
- **Nâng tầng tham chiếu**: nếu phân tích thoát (escape analysis) + kết quả
  tinh chỉnh chứng minh một tham chiếu `&T` không bao giờ được lưu vượt quá
  phạm vi của nó, nó được nâng cấp lên `&checked T` — bộ sinh mã phát ra
  `RefChecked` thay vì `Ref`, chi phí bằng không.
- **Lược bỏ năng lực**: một `Database with [Read]` không bao giờ chạm tới
  phương thức yêu cầu `Write` sẽ bỏ qua phép kiểm tra năng lực.

Đầu ra của hệ thống con mang `VerificationPhaseResults`
(`BoundsEliminationResults`, `CBGROptimizationResults`, và
`SmtVerificationResults`) được tiêu thụ bởi bộ sinh mã VBC và các lượt xử lý
nhận biết tinh chỉnh về sau (`passes/cbgr_integration.rs`).

## Hiệu năng {#performance}

Độ trễ kiểm chứng biến thiên rất mạnh theo phân mảnh lý thuyết và kích thước nghĩa vụ:

| Phân mảnh lý thuyết | Hồ sơ định tuyến & chi phí |
|---|---|
| Chỉ `LIA` / `LIA + BV` | Các phân mảnh tuyến tính và vector bit quyết định được điều phối tới bộ chuyển đổi số học tuyến tính chính; thường nhanh dưới mức giới hạn thời gian mặc định theo truy vấn. |
| `LIA + String` | Được định tuyến tới các bộ chuyển đổi hỗ trợ chuỗi; chi phí tìm kiếm tăng theo các ràng buộc chuỗi và tương tác độ dài. |
| Phi tuyến (`NIA`) | Được định tuyến tới các bộ chuyển đổi hỗ trợ phi tuyến hoặc chạy đua portfolio; đắt hơn đáng kể và nhạy cảm với ngân sách thời gian. |
| Khối / đường đi (Cubical / path) | Được phân rã bởi chiến thuật khối (cubical tactic) trước khi chuyển các nghĩa vụ con quyết định được xuống tầng SMT. |

Đo phân bố và thời gian thực tế cho một cơ sở mã cụ thể bằng
`verum build --smt-stats`, `verum smt-stats`, hoặc `[verify].enable_telemetry` /
`[verify].persist_stats`.

## Đo lường từ xa {#telemetry}

Việc chạy `verum build --smt-stats` (hoặc bật `[verify].persist_stats = true`
trong `verum.toml`) lưu bền vững thống kê định tuyến tổng hợp và thời gian giải
tới `.verum/state/smt-stats.json`, tệp này có thể được kiểm tra hoặc đặt lại bằng
`verum smt-stats [--json] [--reset]`.

Được dùng để tinh chỉnh bộ định tuyến năng lực và phát hiện suy giảm hiệu năng
qua các lần nâng cấp bộ giải.

## Nhân tin cậy {#trusted-kernel}

Kiểm chứng có các đường dẫn kiểm tra riêng biệt. Phép tính `CoreTerm` có đặt tên
được kiểm tra bởi `verum_kernel`; các chứng chỉ đóng khả chuyển (portable closed certificates)
sử dụng crate nhỏ hơn là `verum_proof` (bộ kiểm tra kép bằng phép thế và chuẩn hóa theo đánh giá
`verum-native/1`, với ranh giới worker ngoài tiến trình), và quá trình chi tiết hóa chọn tham gia
theo mã nguồn chính xác (exact-source opt-in elaboration) sử dụng `verum_source_proof`. Việc phát lại
độc lập bằng Lean bao phủ các dạng chứng chỉ khả chuyển được chọn. Một lần kiểm tra thành công
ở một biểu diễn không xác lập phạm vi bao phủ cho các biểu diễn khác.

### Các API kiểm tra {#checking-apis}

| Điểm vào | Vai trò |
|---|---|
| `verum_proof::admission::replay` | Giải mã nghiêm ngặt một `Judgment` dạng `verum-native/1`, thực thi các ràng buộc cấu trúc, và yêu cầu cả hai bộ kiểm tra phép thế và NbE cùng chấp nhận. |
| `verum_source_proof::replay` | Chi tiết hóa một khai báo nguồn được chọn (`verum-source-pi-id/1` hoặc `verum-source-finite/1`), ủy quyền cho `verum_proof`, và gắn kết mã băm nguồn SHA-256 cùng các span. |
| `infer` | Suy diễn kiểu của một `CoreTerm` có đặt tên từ ngữ cảnh và sổ đăng ký tiên đề của nó trong `verum_kernel`. |
| `verify_full` | Kiểm tra sự hình thành mục tiêu và so sánh kiểu chứng minh với mục tiêu trong phân mảnh `CoreTerm` không có kiểu quy nạp. |
| `infer_with_inductives` | Suy diễn với một sổ đăng ký tường minh gồm các khai báo quy nạp. |
| `verify_with_inductives` | Kiểm tra sự hình thành mục tiêu và một chứng minh đối chiếu với sổ đăng ký đó. |
| `replay_smt_cert` / `replay_smt_cert_with_obligation` | Xác thực phong bì `SmtCertificate` và mã băm nghĩa vụ do bên gọi cung cấp, sau đó từ chối các dấu vết bộ giải mờ đục bằng `KernelError::UnsupportedSmtCertificate`. |

Phép khử quy nạp thông thường kiểm tra đầy đủ họ nhánh, quyền sở hữu hàm tạo,
khởi tạo tham số và các giả thiết đệ quy. Hàm tạo mang theo khai báo sở hữu của nó;
một biến cục bộ trùng tên viết không phải là một hàm tạo. Các trường đệ quy lấy
từ khai báo trước khi thực hiện phép thế tham số. Đệ quy lồng nhau đòi hỏi tính dương
nghiêm ngặt được kiểm tra từ định nghĩa của kiểu chứa, chứ không phải giả định từ tên của nó.

Chuyển đổi kiểu bảo toàn liên kết từ vựng (lexical binding) và phân biệt biến tự do
với biến bị ràng buộc. Các tham số kiểu và trường hàm tạo phải tôn trọng vũ trụ (universe)
của khai báo. Lược đồ khai báo không cung cấp một kính thiên văn tham số vũ trụ
(universe parameter telescope) riêng cho từng tham số kiểu dữ liệu.

Các khai báo được kiểm tra trước khi tiếp nhận. Các định nghĩa trong suốt phải có
phần thân đóng, đúng kiểu tại kiểu đã khai báo của chúng. Các kiểu quy nạp phụ thuộc
lẫn nhau được tiếp nhận nguyên tử sau khi kiểm tra kiểu trường, cận vũ trụ, phạm vi
tham số và tính dương nghiêm ngặt đối với mọi thành viên trong nhóm. Tên kiểu không xác định
là lỗi. Các sổ đăng ký lưu giữ danh tính phụ thuộc và từ chối một môi trường về sau
thay thế một phụ thuộc bằng khai báo khác cùng tên.

Phép khử thương (quotient elimination) hỗ trợ các ánh xạ tôn trọng quan hệ vào
một kiểu kết quả hằng. `QuotElim` mang theo một chứng minh `respect` tường minh:
các đầu vào có quan hệ phải cho ra các đầu ra bằng nhau. Sự hình thành, phép nhập,
hàm xét trường hợp và chứng minh đó đều được kiểm tra trong nhân. Một động cơ thương
thực sự phụ thuộc (genuinely dependent quotient motive) bị từ chối vì tính nhất quán của
vận chuyển phụ thuộc nằm ngoài các quy tắc nhân được hỗ trợ. Vận chuyển thông thường
kiểm tra rằng đường đi liên hệ các kiểu và giá trị cư ngụ trong kiểu nguồn của nó.

### Cơ sở tính toán tin cậy {#trusted-computing-base}

Một khẳng định chứng minh phụ thuộc vào bộ kiểm tra thực sự được gọi, cài đặt và
môi trường chạy của nó, cùng mọi giả định được cung cấp qua ngữ cảnh hoặc sổ đăng ký
tiên đề của nó. Phát lại độc lập chỉ bổ sung một lần kiểm tra riêng cho đúng phát biểu
và biểu diễn chứng chỉ mà nó chấp nhận. Trình biên dịch Rust, các thư viện phụ thuộc
được liên kết và môi trường thực thi vẫn là một phần của ranh giới kiểm tra bản địa.

Chiến thuật, quá trình chi tiết hóa và tìm kiếm của bộ giải nhằm tạo ra bằng chứng
để kiểm tra. Đầu ra của chúng, một mục kiểm toán, một chẩn đoán
`VerificationVerdict::StructuralOnly`, hoặc một cây chứng minh chẩn đoán được tái dựng
tự thân chúng không phải là sự chấp nhận chứng minh. Hãy xem
[tính trung thực của chứng minh](/vi/docs/verification/proof-honesty) để biết sự phân biệt
giữa bằng chứng và siêu dữ liệu kiểm toán.

### Các giới hạn hiện tại {#current-limitations}

Phép khử quy nạp bậc cao (higher inductive elimination) bị từ chối vì API hạng tử
có đặt tên không kiểm tra bằng chứng nhất quán đường đi (path-coherence) bắt buộc.
Dữ liệu khai báo và chữ ký của nó không được diễn giải thành một chứng minh quy nạp
bậc cao đã được chấp nhận.

Phép tính chứng chỉ khả chuyển hỗ trợ các khai báo quy nạp bậc nhất, hàm tạo có
chủ sở hữu, quy nạp phụ thuộc và định nghĩa cục bộ trong suốt. Các bộ kiểm tra bằng
phép thế và chuẩn hóa theo đánh giá của nó cùng bộ kiểm tra tham chiếu Lean độc lập
phát lại phân mảnh này. Các trường đệ quy trực tiếp nhận được các giả thiết quy nạp tường minh.
Kiểu của trường hàm tạo có thể phụ thuộc vào các trường đứng trước; phép tạo thực hiện
thế các giá trị thực tế của chúng, và phép quy nạp bảo toàn các phụ thuộc đó trong khi
chèn các giả thiết đệ quy. Tự tham chiếu và tham chiếu tiến trong kiểu trường bị từ chối.
Các họ được lập chỉ mục mang một kính thiên văn chỉ mục đã kiểm tra, các chỉ mục kết quả
hàm tạo và các trường đệ quy trực tiếp tại các chỉ mục tường minh. Động cơ quy nạp của chúng
lượng từ hóa trên cả chỉ mục lẫn giá trị. Các nhóm đệ quy lẫn nhau và đệ quy lồng nhau hoặc
mang giá trị hàm vẫn nằm ngoài phân mảnh khả chuyển này. Các khai báo có đặt tên phải được
dịch và kiểm tra; chúng không tự động trở thành chứng chỉ khả chuyển. Phép khử bản ghi
phụ thuộc tổng quát và các đối chứng bằng chứng bị chỉnh sửa được phát lại bởi
`verification/certificates/check_dependent_constructors.py`. Bảo toàn độ dài vector được
lập chỉ mục tổng quát và các đối chứng chỉ mục sai dạng được phát lại bởi
`verification/certificates/check_indexed_induction.py`.

Phép nhập cặp phụ thuộc sử dụng họ kỳ vọng (expected family): đối với một mục tiêu
`Σ(y : A). B(y)`, bộ kiểm tra xác minh giá trị thứ nhất tại `A` và giá trị thứ hai tại
`B(first)`. Kiểu kỳ vọng này lan truyền qua các hàm, đối số, trường hàm tạo, nhánh quy nạp
và phép khử đồng nhất thức. Một chứng nhân ghép cặp với bằng chứng về một giá trị khác
sẽ bị từ chối. Các thuật toán phép thế và chuẩn hóa theo đánh giá khả chuyển cùng bản
phát lại Lean độc lập kiểm tra các quy tắc này. Điều này không xác lập tính đúng đắn
toàn diện của bộ kiểm tra hay mở rộng văn phạm khai báo quy nạp được hỗ trợ.

Các họ kỳ vọng cũng vươn tới các phép nhập thông qua các định nghĩa cục bộ trong suốt,
bao gồm chuỗi bí danh và các lần dùng bên dưới các bộ ràng buộc (binders) sau đó. Mỗi định
nghĩa được kiểm tra trước khi dùng, ngay cả khi không được sử dụng. Điều này không tinh
chỉnh kiểu đã khai báo của một kết quả hàm tùy ý hay một giả định ngữ cảnh: chúng giữ nguyên
kiểu đã nêu. Chuẩn hóa một biểu thức chưa kiểm tra sẽ làm mất các nghĩa vụ liên quan.

Bộ kiểm tra tham chiếu Lean sử dụng các phép toán toàn phần (total operations) cho việc
duyệt bộ ràng buộc, phép thế và rút gọn đầu-yếu có giới hạn nhiên liệu (fuel-bounded weak-head reduction).
Các chứng minh tổng quát xác lập tính hợp thành của phép duyệt, sự triệt tiêu nâng/hạ bậc
và phép thế sau khi chèn một bộ ràng buộc mới, bao gồm cả các trường kiểu dữ liệu lồng nhau.
Các chứng minh này liên quan đến các phép toán hạng tử khả thi; việc bảo toàn kiểu, toàn bộ
thuật toán kiểm tra và sự tương ứng với bản cài đặt Rust vẫn là các nghĩa vụ riêng biệt.
Mô-đun chứng minh là `VerumExternalReplay.TermOperations`.

`VerumExternalReplay.TermScope` chứng minh việc bảo toàn phạm vi dưới sự mở rộng ngữ cảnh,
nâng bậc và phép thế, và chứng minh mọi chứng chỉ được bộ kiểm tra tham chiếu chấp nhận đều
có chứng minh đóng và mục tiêu đóng. Việc tiếp nhận bản địa và phát lại độc lập kiểm tra
phạm vi trước khi chuẩn hóa. Phạm vi xác lập rằng các biến đều bị ràng buộc; nó không xác lập
tính đúng kiểu hay tính đúng đắn logic.

`VerumExternalReplay.ReductionScope` chứng minh rằng mọi phép rút gọn đầu-yếu có giới hạn
nhiên liệu đều bảo toàn phạm vi, bao gồm cả phép quy nạp hàm tạo và các lần chạy bị cắt cụt.
`VerumExternalReplay.ReductionSemantics` kết nối mọi kết quả của bộ đánh giá với một chuỗi
hữu hạn các bước beta, let, phép chiếu, vận chuyển đồng nhất thức và quy nạp tường minh.
Các quy tắc không giả định tính đúng đắn của bộ đánh giá. Cạn kiệt nhiên liệu có thể để lại
một hạng tử còn rút gọn được, nên khả năng đạt tới không kéo theo tính chuẩn tắc. Các kết quả
này không xác lập việc bảo toàn kiểu hay sự tương ứng với bộ kiểm tra Rust.

Các chứng chỉ chính sách thực thi cũng kiểm tra hành động có điều kiện và danh tính tiếp tục,
bảo toàn hàng đợi ngoại lai, từ chối ghi nhận công sau lỗi hoặc tháo gỡ (unwind), và bảo toàn
biên nhận qua quá trình diễn giải. Phép diễn giải thất bại vẫn không thể tiếp nhận sau các phép
biến đổi về sau. Xác nhận vận chuyển và điều kiện đủ để được ghi nhận kết quả là hai sự kiện
tách biệt. Đây là các quy luật tổng quát của mô hình chính sách tường minh, được kiểm tra song hành
với các đối chứng từ chối chính sách bị chỉnh sửa; sự tương ứng với mã ứng dụng, tiêu thụ affine,
độ trung thực của bộ chuyển đổi và phân phối bền vững vẫn là các nghĩa vụ riêng biệt. Điểm vào
có thể tái lập là `verification/certificates/check_dispatch_contract.py`.

Tính cục bộ của phần hỗ trợ ứng viên (candidate-support locality) được kiểm tra như một hợp đồng
có điều kiện riêng biệt. Tại một ứng viên hợp lệ cố định, việc bảo toàn tư cách thành viên và các
chứng nhân hỗ trợ trên một miền được tiếp nhận khác rỗng sẽ bảo toàn việc tiếp nhận của chính miền đó.
Phần hỗ trợ theo thời gian và sự kiện có thể có các chứng nhân khác nhau. Việc lựa chọn từ tập đủ
điều kiện vẫn giữ tư cách thành viên trong toàn bộ vũ trụ tình huống; phép so sánh đồng nhất đòi hỏi
cùng miền và ngữ cảnh chấm điểm. Các quy luật ở mức vị từ này không chứng minh các ngưỡng số học,
độ tin cậy thống kê, tính đầy đủ của bộ tối ưu hay sự tương ứng với ứng dụng. Việc mở rộng toàn bộ
vũ trụ có thể làm thay đổi chi phí lựa chọn. Điểm vào bộ kiểm tra có thể tái lập là
`verification/certificates/check_candidate_locality.py`.

Việc thực thi hữu hạn tổng quát và bảo toàn quan sát được kiểm tra bằng phân mảnh này.
Phát biểu đòi hỏi tính giao hoán theo từng bước tại mọi hành động được phép thực thi và bảo toàn
các trạng thái đã thăm, sự kết thúc và tải trọng từ chối. Nó không xác lập việc lựa chọn chương trình,
khả năng học, các hiệu ứng ngoại vi thực tế, hay sự tương ứng của một cài đặt tùy ý với các tiền đề đó.
Hãy xem [các chứng chỉ dấu vết tổng quát](/vi/docs/architecture/differential-lean-checker#general-trace-certificates).

Việc khởi tạo hồi cứu (retrospective initialization) có một tiêu chuẩn kiến thiết: trên mọi thớ
lịch sử đạt tới được có chiếm chỗ (occupied reachable-history fibre), trạng thái được truy vấn có một
giá trị tương thích duy nhất khi và chỉ khi truy vấn là hằng trên thớ đó. Không cần giá trị nào cho
một chẩn đoán không đạt tới được. Phép tinh chỉnh vận chuyển toàn bộ họ trạng thái tương thích bằng
cách giữ lại từng chứng nhân lịch sử; nó không chọn một đại diện tùy ý hay đặt lại trạng thái về mặc định.
Các phát biểu này được chứng minh trong `VerumExternalReplay.DiagnosticFactorization` và được phát lại
bản địa qua `verification/certificates/check_diagnostic_fibres.py`. Tiêu chuẩn duy nhất tự thân nó
không cung cấp một thuật toán tái dựng khả thi.

Các phép vận chuyển một bước chính xác cũng hợp thành được: nếu mỗi phép nhúng giao hoán với phép
thực thi bộ phận của nó thông qua `Option.map`, thì hợp thành của chúng cũng vậy. Tính xác định được
bảo toàn và phản ánh; tính đơn ánh của hợp thành đòi hỏi thêm tính đơn ánh của cả hai phép nhúng.
Các quy luật có điều kiện này có chứng minh Lean trực tiếp trong `VerumExternalReplay.ExactTransports`
và phát lại khả chuyển qua `verification/certificates/check_exact_transports.py`. Chúng không xác minh
một văn phạm thu nạp, bộ học, cài đặt hay sự tổng quát hóa thực nghiệm.

Các chương trình thanh ghi hữu hạn định kiểu có một định lý bảo toàn cấu trúc riêng trong
`VerumExternalReplay.TypedPrograms`. Các tham chiếu đánh chỉ mục theo ngữ cảnh cho phép đầu vào
và các thanh ghi trước đó, bao gồm cả các kết quả trung gian dùng chung; danh sách đối số dị chủng
cưỡng chế chữ ký của từng nguyên thủy. Phép dịch mở rộng từng nguyên thủy nguồn thành một chương trình
đích hữu hạn, với phép thế tránh bắt giữ (capture-avoiding substitution) và nối tiếp phần tiếp tục
(continuation splicing). Khi có sự tương ứng chính xác về nguyên thủy và literal, định lý bảo toàn
toàn bộ kết quả thực thi `Option` trên mọi đầu vào đã dịch, bao gồm cả thất bại tại một chỉ thị
mà kết quả của nó không được sử dụng.

Các sort nguồn và đích có thể khác nhau, và nhiều sort nguồn có thể ánh xạ tới cùng một sort đích.
Việc gán nhãn lại thanh ghi bảo toàn các vị trí, và các chương trình mở rộng có thể dùng các sort
trung gian nằm ngoài ảnh của ánh xạ đó. Tính xác định được bảo toàn và phản ánh; việc phản ánh một
kết quả cụ thể đòi hỏi thêm một phép dịch giá trị đơn ánh cho sort kết quả đó. Các phát biểu này
bao phủ các phép toán bộ phận tất định thuần túy và các chương trình háo hức (eager) hữu hạn. Chúng
không xác lập hiệu ứng, thực thi đệ quy, chi phí tài nguyên hay sự tương ứng trình biên dịch/runtime.
Việc phát lại và các đối chứng chứng minh bị chỉnh sửa khả dụng qua
`verification/external/lean/check_typed_programs.py`.

`ProgramTotality` suy dẫn các điều kiện thành công chính xác từ IR định kiểu này. Một chứng chỉ
cung cấp một tiền điều kiện đầu vào và một quan hệ đầu ra; tiền điều kiện yếu nhất của nó thỏa mãn
chính xác khi bộ đánh giá hiện có trả về một giá trị thỏa mãn quan hệ đó. Các chứng minh miền nguyên thủy
hợp thành với các hợp đồng tiếp tục và phép nối chương trình đã chứng minh. Điều kiện tương tự áp dụng
qua quá trình hạ bậc mã hữu hạn, nên các lời gọi thất bại không dùng tới, toán hạng chưa giải quyết và
bên được gọi vắng mặt không thể biến mất khỏi một lập luận toàn phần (totality argument). Các điều kiện
đóng là quyết định được khi vị từ đầu ra là quyết định được. Các quy luật này bao phủ mã háo hức hữu hạn;
việc hoàn tất tài nguyên bản địa, thực thi đệ quy và tương ứng Branch/Fold cần các chứng minh riêng.

Phép tính khả chuyển bản địa kiểm tra cùng một quy luật bảo toàn macro tổng quát,
bao gồm các hệ quả về tính xác định và phản ánh kết quả đơn ánh. Các tham chiếu
đánh chỉ mục theo ngữ cảnh, môi trường dị chủng, phép thế và nối tiếp phần tiếp tục
đều là các định nghĩa được kiểm tra thông thường. Các môi trường là các tích phụ thuộc
suy dẫn; các chứng minh sử dụng quy nạp cấu trúc và vận chuyển đồng nhất thức mà không
giả định tính ngoại diên của hàm (function extensionality). Cả các thuật toán bản địa
lẫn bộ kiểm tra phát lại Lean độc lập đều xác thực các chứng chỉ được sinh ra thông qua
`verification/certificates/check_typed_programs.py`. Các đối chứng bằng chứng bị thay đổi
sẽ từ chối các tiền đề tương ứng và đơn ánh bị bỏ sót. Các đối chứng thực thi bao phủ
các sort nguồn được gộp, sort trung gian chỉ có ở đích, chỉ thị thất bại không dùng tới
và bắt giữ thanh ghi.

Chứng chỉ bản địa lượng từ hóa trên các vật mang sort và giá trị của vũ trụ cơ sở;
định lý Lean trực tiếp cho phép các cấp vũ trụ độc lập. Đây là các kết quả bảo toàn mô hình.
Sự tương ứng với quá trình chi tiết hóa ngôn ngữ nguồn và trình biên dịch/runtime thực tế
vẫn là một nghĩa vụ riêng biệt. Một trình tạo chứng chỉ có đặt tên không phải là bộ chi tiết hóa
ngôn ngữ nguồn của Verum.

Các bộ quan sát bộ phận thuần túy (pure partial observers) sử dụng một trạng thái khởi tạo,
một phép toán cập nhật và một phép toán đọc riêng biệt. Phát lại khớp với phép gấp trực tuyến
(online fold) trên mọi lịch sử sự kiện có thứ tự hữu hạn. Tính giao hoán của trạng thái khởi tạo,
cập nhật và đọc kéo theo bảo toàn quan sát chính xác và phản ánh tính xác định; các phép vận chuyển
này hợp thành được. Các tích đòi hỏi cả hai thành phần: miền cập nhật và đọc của chúng là giao của
các miền thành phần tương ứng. Một thao tác đọc không xác định không âm thầm chặn cập nhật trạng thái,
và một tích đang chờ xử lý không thể chỉ trả về đầu ra của một thành phần.

Các bộ quan sát có thể dùng chung việc thực thi cập nhật khi chúng có trạng thái khởi tạo bằng nhau
và các hàm cập nhật bộ phận tất định thuần túy bằng nhau về mặt ngoại diên trên cùng một lịch sử có thứ tự.
`VerumExternalReplay/SharedUpdates.lean` chứng minh rằng mỗi thao tác đọc riêng biệt nhận được cùng một
trạng thái kết quả. Một cập nhật thất bại giữ nguyên vị trí thất bại đầu tiên, trạng thái liền trước,
sự kiện đầu vào và lỗi của nó; việc nối thêm sự kiện không thể xóa hoặc thay thế sự từ chối đó. Tên,
mã băm hay đầu ra được lấy mẫu bằng nhau không xác lập tiền đề này, và trạng thái máy chủ khả biến ẩn
sẽ làm vô hiệu hóa nó. Các quy luật này biện minh cho việc tách nhân tử phép tính của mô hình; quyền sở hữu
bản địa, lập lịch và chi phí tài nguyên vẫn cần bằng chứng tương ứng độc lập.

`VerumExternalReplay/SealedAppend.lean` ràng buộc bằng chứng nối thêm đã kiểm tra với nguồn, danh tính
lịch sử tiền nhiệm và kế nhiệm chính xác, cùng toàn bộ độ dài tiền tố. Nội dung bằng nhau dưới các danh tính
khác nhau không cho phép tái sử dụng. Bằng chứng bị thiếu sẽ chọn phép quét hiện có; bằng chứng không khớp
sẽ từ chối ranh giới. Quy nạp trên các ranh giới liên tiếp được chấp nhận bảo toàn nguồn và các sự kiện gốc.
Việc tiếp tục bộ đánh giá cập nhật hiện có trên hậu tố chính xác bảo toàn kết quả của nó, bao gồm cả sự từ chối
đầu tiên. Các quy luật này đòi hỏi lịch sử bất biến và phép bằng nhau sự kiện hợp quy, ổn định; tự thân một `Arc`
không chứng minh được tiền đề nào trong hai tiền đề đó. Kế toán công việc bản địa và quyền sở hữu được giữ lại
vẫn là các kiểm tra riêng biệt.

`VerumExternalReplay/PersistentEvents.lean` kết nối các rừng khối bất biến (immutable chunk forests)
với danh sách sự kiện có thứ tự. Mỗi nhánh phải lưu bộ nhớ đệm số đếm sự kiện chính xác của nó, và độ dài
bên ngoài của một ảnh chụp (snapshot) phải bằng tổng qua các gốc của nó. Dưới các bất biến này, tra cứu cây
và ảnh chụp khớp với đánh chỉ mục danh sách, bao gồm cả ranh giới cuối. Các phép gộp nhớ có thứ tự bảo toàn
tiền nhiệm theo sau bởi hậu tố mới; các phép nối thêm hoàn tất bảo toàn các chỉ số cũ và phơi bày các chỉ số
hậu tố tại độ lệch chính xác. Do đó việc tiếp tục bộ đánh giá cập nhật dùng chung bảo toàn kết quả và sự từ chối
đầu tiên của nó. Kích thước khối khác nhau và các nhánh rẽ được giữ lại không làm thay đổi chuỗi sự kiện.
Việc gắn kết danh tính sự kiện với các chủ sở hữu runtime thực tế, kiểm tra các chuyển đổi bản địa và biện minh
cho cân bằng hay cận tài nguyên là các nghĩa vụ riêng biệt. Các quy luật biểu diễn này không thay thế phép kiểm tra
bằng nhau tiền tố có trả phí.

`check_persistent_history_export.py` kiểm tra các phép toán nối thêm bản địa đóng băng đối chiếu với
biểu diễn này, giữ nguyên các danh tính ảnh chụp, nút và chủ sở hữu đầu vào chính xác. Nó kiểm tra các từ chối
công việc, thứ tự công bố, đánh chỉ mục và số lượng chủ sở hữu được giữ lại; dung lượng lưu trữ được báo cáo
chỉ được kiểm tra như các cận dưới. Thiếu các trường vòng đời hoặc lược đồ không xác định sẽ từ chối phát lại.
Lược đồ cạnh phong phú hơn cũng kiểm tra các chủ sở hữu nối thêm được trả về, trạng thái nhiễm độc (poison) sau
khi tháo gỡ đồng hồ đo công việc, hành vi thử lại và các ranh giới trình lặp xuôi/ngược hỗn hợp. Nhãn không thay
thế cho danh tính chủ sở hữu; vòng đời con trỏ tuân theo các phép toán được ghi lại. Các bản xuất hữu hạn này
sử dụng các nguồn gốc trừu tượng và không xác lập quyền sở hữu runtime vật lý, hành vi hoảng loạn (panic) tùy ý
hay tính đúng đắn của toàn bộ động cơ.

`check_periodic_routing_export.py` kiểm tra một phép chiếu định tuyến tự động (Automatic routing) bản địa
riêng biệt: mỗi hành động vật lý nhận tối đa một hợp đồng thuê thu nạp đơn lẻ của nó, các ranh giới định kỳ
bảo toàn chủ sở hữu đang chờ, và sự từ chối lưu giữ đầu tiên vẫn giữ nguyên tính dính (sticky). Các biên nhận
đã tất toán phải bảo toàn các khoản cấp thực tế của chúng và khớp với tổng sổ cái. Các lượt chạy bản địa độc lập
bao phủ quyền hưởng bằng không, một bộ hiện thực hóa bị tạm dừng và từ chối dung lượng qua nhiều cửa sổ lưu giữ.
Các lượt chạy này không có các bên đương nhiệm được cài đặt; chúng không xác lập việc giữ lại bên đương nhiệm hay
các quyết định gây hại, quyền sở hữu VM ẩn, hoặc một định lý tinh chỉnh phổ quát.

`VerumExternalReplay/ObservableLasso.lean` bao phủ một quỹ đạo trạng thái hữu hạn tự trị khép kín bằng cách
quay trở lại một trạng thái trước đó. Với các trạng thái `0..n-1` khép tại `r`, phép chiếu theo trình tự thời gian
`i mod p` bảo toàn chính xác mọi chuyển đổi khi và chỉ khi chu kỳ dương `p` chia hết `n-r`. Việc khớp nhãn chính xác
của mỗi trạng thái với nhãn tại `i mod p` khi đó bảo toàn mọi quan sát hữu hạn qua mô hình thực thi dùng chung.
Một phần quá độ nội bộ vô hình được cho phép: các trạng thái `0,1,2,1,2,…` với các nhãn `0,1,0` tạo ra chu kỳ
quan sát được thuần túy `0,1,0,1,…`.

Ứng viên hợp lệ nhỏ nhất là chu kỳ dương nhỏ nhất của toàn bộ từ quan sát được vô hạn. Ngược lại, bất kỳ
chu kỳ quan sát được thuần túy dương nào đều kéo theo độ dài chu kỳ thô là một ứng viên hợp lệ, do đó việc
bác bỏ vét cạn họ ứng viên bị chặn sẽ chứng minh sự vắng mặt của tính tuần hoàn thuần túy. Chứng minh sử dụng
tính tuần hoàn theo số dư và ước chung lớn nhất; nó không suy ra chu kỳ chỉ từ một mẫu hữu hạn. Một chu kỳ quan
sát được không tối tiểu tùy ý không nhất thiết phải chia hết độ dài chu kỳ cụ thể. Sử dụng bản địa đòi hỏi một
vật mang đóng đầy đủ, các nhãn bất biến chính xác, và sự tương ứng với thực thi cập nhật và đọc thực tế.
Ràng buộc phiên bản sửa đổi và quyền sở hữu công bố hiện tại là các nghĩa vụ bổ sung; các kết quả này không xác lập
chu kỳ của một môi trường vật lý hay hiệu quả thu nạp.

Cấu trúc bộ quan sát chuyên biệt hóa định lý chương trình định kiểu cho các hàng đầu vào sự kiện và truy vấn đọc
dị chủng tùy ý. Phép thế thanh ghi biểu diễn ràng buộc đầu vào tường minh, bao gồm các tham chiếu lặp lại hoặc sắp xếp lại.
Cả các bộ kiểm tra bản địa lẫn phát lại Lean độc lập đều xác thực toàn bộ các chứng chỉ bảo toàn bộ quan sát và tính
xác định của chương trình định kiểu thông qua `verification/certificates/check_partial_observers.py`. Các định lý Lean
trực tiếp và các đối chứng chứng minh nhân quả được kiểm tra qua `verification/external/lean/check_partial_observers.py`.
Bảo toàn trạng thái đã thăm cũng tái sử dụng mô hình thực thi tinh chỉnh bảo toàn.

Mỗi định lý liên quan đến một lịch sử có thứ tự từ nguồn gốc đã khai báo của nó. Các lịch sử độc lập không thể được
kết hợp bằng cách cộng trạng thái cuối của chúng, và trạng thái đủ cho một bộ quan sát không nhất thiết hỗ trợ một
bộ quan sát khác. Các kết quả này giả định sự tương ứng nguyên thủy thuần túy và đầu vào đã nêu. Chúng không xác lập
một bộ học, một bộ chuyển đổi runtime cụ thể, nguồn gốc sự kiện vật lý, hay chi phí tài nguyên. Tính không xác định
ngữ nghĩa và việc cạn kiệt ngân sách kiểm tra hoặc thực thi là tách biệt nhau.

Định dạng xuất bộ quan sát được hỗ trợ có thể được kiểm tra đối chiếu với mô hình này bằng
`verification/external/lean/check_observer_export.py`. Quá trình trích xuất bảo toàn các cây mã sở hữu hữu hạn,
các lời gọi từ vựng, số ngôi toán hạng đã khai báo, mọi chỉ thị háo hức, đầu ra tường minh hoặc thanh ghi cuối cùng,
và các ràng buộc đầu vào có thứ tự. Hạ bậc sử dụng phép thế thanh ghi và nối tiếp đã kiểm tra. Mô hình ngữ nghĩa cụ thể
biểu diễn số học 64-bit có kiểm tra, đóng gói byte cắt cụt và các từ chối nguyên thủy chính xác. Các phân loại từ chối
nguyên thủy được cung cấp được kiểm tra tường minh; một từ chối tài nguyên không thể thay thế cho tính không xác định ngữ nghĩa.

Mô hình vận hành lưu giữ các vị trí dừng, thanh ghi tiền tố, số đếm điều phối và kế toán công việc cấu trúc. Tiếp nhận
bộ quan sát kiểm tra độ rộng giao diện và đầu vào, chia sẻ hạn mức điều phối giữa đọc và cập nhật, và tính phí chọn gốc
riêng với thực thi phần thân. Định lý `execute_projection` trong
`verification/external/lean/VerumExternalReplay/FiniteExecutionProjection.lean` chứng minh rằng mọi lần thực thi hữu hạn
hoàn tất hoặc bị từ chối về mặt ngữ nghĩa đều có cùng kết quả bộ phận như phép hạ bậc định kiểu. Một điểm dừng do ngân sách
không đưa ra kết luận nào về tính xác định của phép tính thuần túy.

Mỗi đẳng thức được xuất đều được nhân Lean kiểm tra đối chiếu với một ảnh chụp mô hình riêng tư. Các báo cáo lưu giữ
nguồn chứng minh, định danh byte của mô hình, bản xuất và bộ kiểm tra, và kiểm toán các tiên đề của định lý. Một lần
chạy lại thất bại sẽ thay thế phán quyết trước đó; chỉ một báo cáo hoàn chỉnh với `status: verified` mới xác lập sự chấp nhận.
Do đó các quan sát thực tế có thể được kiểm tra về các từ chối chính xác và công việc tích lũy, bao gồm cả các thất bại
sau khi một phần thân đã hoàn tất. Cách kế toán này mô hình hóa đồng hồ đo bị chặn được xuất và các bộ đếm 64-bit, với
các ràng buộc hợp lệ và các trạng thái ngân sách đạt tới được. Nó không xác lập hành vi đồng hồ đo tùy ý, cận thời gian
hay bộ nhớ vật lý, quyền sở hữu ngoại lai, hành vi hoảng loạn, hay nguồn gốc sự kiện. Sự tuân thủ hữu hạn tách biệt với
một chứng minh phổ quát cho runtime ngoại lai và với việc phát lại chứng chỉ Verum bản địa.

Mô hình vòng đời trong `VerumExternalReplay/ObserverOwnership.lean` kiểm tra danh tính thực thể trước danh tính trạng thái.
Một commit bị từ chối giữ lại phần chuẩn bị ban đầu của nó và để đích nguyên vẹn. Một lần cấp phát trạng thái mới làm
vô hiệu hóa các phần chuẩn bị trước đó ngay cả khi giá trị của nó không đổi. Các thao tác đọc giữ lại lát cắt (cut) bất biến
của chúng; một nhánh rẽ (fork) có một chủ sở hữu thực thể độc lập. Việc liên hệ các danh tính này với các cấp phát đang sống
và các hàm tạo riêng tư là một nghĩa vụ cài đặt ngoại lai tường minh; mô hình không xác lập an toàn bộ nhớ affine hay hành vi hoảng loạn.

`VerumExternalReplay/ObserverInstallation.lean` kiểm tra đường dẫn cài đặt ngữ nghĩa: một tiền tố bên nhận tương thích không
chứa khoảng trống và được phát lại từ trạng thái khởi tạo của định nghĩa. Lịch sử giữ lại xung đột dưới cùng một nguồn gốc
bị từ chối. Các phép kiểm tra từ chối cấu trúc bảo toàn thứ tự bản địa: một lát cắt không hợp lệ đứng trước so sánh lịch sử,
so sánh huấn luyện đứng trước so sánh mới, và xung đột đầu tiên đứng trước khoảng trống đầu tiên. Các lát cắt là tương đối
so với thời điểm sinh của ngôn ngữ đầu vào trong nhật ký; một vị trí sự kiện toàn cục không thể thay thế cho độ dài tương đối đó.
Việc tiếp nhận, độ trung thực nguồn gốc và từ chối tài nguyên lúc chạy vẫn là các nghĩa vụ riêng biệt.

`VerumExternalReplay/ExactNames.lean` chứng minh rằng một bảng chỉ-nối-thêm các khóa chính xác gán các tên ổn định, đơn ánh
trong một không gian tên dùng chung. Một khóa có thể chứa cả đầu vào đầy đủ lẫn một đầu ra có cấu trúc tùy ý. Các tên hiện có
vẫn khả dụng khi đầy dung lượng; việc từ chối một khóa mới bảo toàn bảng. Các nhánh rẽ phải dùng chung không gian tên để các
đảm bảo này áp dụng xuyên suốt các nhánh. Các bảng độc lập có thể gán cùng một số cho các khóa khác nhau, do đó riêng các nhãn
kỷ nguyên (epoch) bằng số giống nhau không xác lập quyền sở hữu chung. Đây là các quy luật mô hình tổng quát; các quan sát cài đặt
đóng băng được kiểm tra riêng.

`verification/external/lean/check_lifecycle_export.py` kiểm tra bản xuất vòng đời riêng biệt. Nó bảo toàn các giá trị có
cấu trúc đầy đủ, danh tính nguồn định kiểu, lịch sử có thứ tự và các lớp danh tính cấp phát được giữ lại. Các chủ sở hữu lặp lại
phải giữ nguyên định nghĩa và tải trọng bất biến của chúng; các nhánh rẽ và phần chuẩn bị mới phải có danh tính mới. Quá trình
cài đặt được phát lại độc lập từ tiền tố bên nhận. Các kiểm tra đặt tên giữ nguyên bảng dùng chung qua các quan sát và kiểm tra
chi phí so sánh cùng hành vi từ chối.

Một lời gọi có thể tạm dừng có thể báo cáo `Suspended` cùng với pha bộ quan sát, lý do từ chối công việc hoặc điều phối, số đếm
điều phối tích lũy và sự hiện diện lỗi đồng hồ đo tường minh. Bộ kiểm tra vòng đời bảo toàn thông tin này như một từ chối tài nguyên
mà không dựng báo cáo thực thi. Nó kiểm tra tính đơn điệu ngân sách quan sát được và chặn độ lệch điều phối của khoản cấp hiện tại
bởi số đếm lời gọi tích lũy. Siêu dữ liệu này không mang các khung, toán hạng hoặc quyền sở hữu được giữ lại cần thiết để tiếp tục.
Tính đúng đắn của phần tiếp tục đòi hỏi bằng chứng chuyển đổi trạng thái riêng biệt; việc phát lại thực thi đã hoàn tất kiểu cũ
không xác lập điều đó.

`verification/external/lean/check_transfer_export.py` kiểm tra mã được chuyển giao đối chiếu với thẻ khả chuyển gốc và bộ ba
khởi tạo/cập nhật/đọc tương quan đã khai báo của nó. Bộ chấm điểm chính xác bảo toàn toàn bộ bảng chữ cái đóng băng cho mọi ngữ cảnh,
bao gồm cả các kết quả chưa quan sát, và nhóm các con theo giá trị đọc đầy đủ trong từng ngữ cảnh. Nó kiểm tra KT con đối chiếu với
cả KT cha và ước lượng hợp lý cực đại (maximum likelihood) thực nghiệm của cha, sử dụng số học chính xác và các ngưỡng lựa chọn
cùng rủi ro nghiêm ngặt. Việc xác nhận so sánh điểm số gộp với huấn luyện và áp dụng các ngưỡng của họ gốc; nó không yêu cầu
điểm số chỉ-mới (fresh-only) phải vượt qua độc lập. Một bên nhận được cài đặt phải đã mua huấn luyện và xác nhận thẩm định gộp;
việc tính lại đúng một quyết định âm tính không xác lập sự tiếp nhận.

Cài đặt và trạng thái hiện tại là các ranh giới phát lại tách biệt. Bộ kiểm tra gấp tiền tố cài đặt gốc và toàn bộ lịch sử hiện tại
đối chiếu với các lát cắt giữ lại tương ứng của chúng, kiểm tra các tiền tố bất biến cùng bằng chứng về sau, và bác bỏ một ảnh chụp
ghép cặp với sai lịch sử. Việc công bố sẽ rẽ nhánh bộ quan sát đã cài đặt, nên chủ sở hữu được công bố khác với chủ sở hữu cài đặt
được giữ lại. Khi không có các quan sát chuyển đổi, các kiểm tra này chỉ xác lập giá trị đầu cuối và sự tách biệt danh tính. Khi dấu vết
bản địa gốc được cung cấp, bộ kiểm tra đi theo các commit bắt kịp, nhánh công bố và các thao tác đọc theo đúng thứ tự thực tế của chúng.
Mỗi commit thành công phải tiêu thụ sự kiện lịch sử được giữ lại kế tiếp. Các lát cắt trước/sau, giá trị đầy đủ và báo cáo thực thi
phần thân được phơi bày của nó phải khớp với mô hình độc lập; các chuyển đổi bị thiếu, danh tính bị tái sử dụng và báo cáo bị thay đổi
đều bị bác bỏ.

Các báo cáo phần thân được phát lại với công việc mô hình đủ. Chúng không tái dựng ngân sách công việc bản địa hay chứng nhận chi phí
cấp phát. Bộ chuyển đổi cũng không xác lập nguồn gốc sự kiện vật lý, các chuyển đổi bị từ chối hoặc không quan sát được, tính hợp lệ
thời điểm dừng tùy ý hay các giới hạn tiếp nhận toàn bộ chữ cái.

`VerumExternalReplay/RetainedExecution.lean` cung cấp cho VM được giữ lại các khung tường minh, phạm vi từ vựng, thanh ghi, tiền tố
đối số đã giải quyết và các pha chỉ thị. Một góc nhìn nguồn bất biến duy nhất cung cấp lệnh điều phối, toán hạng và đầu ra được chọn
của mỗi phạm vi. Bộ chuyển đổi mã hữu hạn thuộc sở hữu bảo toàn các quan sát này; việc giải quyết một chỉ thị không sao chép danh sách
chỉ thị xung quanh nó. Thực thi nguyên tử, theo pha và không đo dùng chung cùng một các chuyển đổi và giao diện nguồn.
`RetainedExecutionTrace.lean` chứng minh rằng các dịch vụ hoàn tất từ cùng một trạng thái và ngữ nghĩa cố định có trạng thái cuối cùng
và các kết quả callback có thứ tự giống hệt nhau, bất kể cách phân lát. Nó cũng chứng minh các hạn mức gốc bất biến, mức sử dụng đơn điệu
và kế toán chính xác qua các khoản cấp. Các nỗ lực bị từ chối vẫn nằm trong lịch sử dịch vụ; các khoản cấp nguyên tử quá nhỏ bị hủy bỏ
không cộng dồn thành một chỉ thị được tiếp nhận. Đây là các quy luật mô hình; việc áp dụng chúng cho một cài đặt đòi hỏi các quan sát chuyển đổi
gốc và một bộ chuyển đổi ngữ nghĩa tường minh.

`VerumExternalReplay/WorkDrain.lean` cung cấp một hợp đồng kết thúc và hợp thành cho một dịch vụ rút cạn một khoản cấp công việc hiện có.
Mỗi callback tiếp tục phải giảm công việc còn lại hoặc hạ thấp một hạng pha được giữ lại ở mức công việc không đổi. Các bước có trả phí
có thể đặt lại hạng; các lượt chuyển giao không trả phí không thể tạo thành chu trình. Thay vào đó, một callback có thể nhường quyền (yield)
tường minh, bảo toàn trạng thái của nó và trả quyền điều khiển mà không tuyên bố hoàn tất. Các khoản cấp bằng không không bao giờ gọi callback,
và các lượt nhường quyền, kết quả hoàn tất và từ chối đều giữ nguyên trạng thái, công việc còn lại và các hiệu ứng có thứ tự chính xác của chúng.

`GuardedDrain.lean` xây dựng hợp đồng tiến triển này từ một bộ bảo vệ lúc chạy (runtime guard). Một callback đang chờ mà làm tăng công việc
sẽ bị từ chối; một callback không tiêu tốn công việc và không hạ hạng của mình sẽ nhường quyền. Bộ bảo vệ giữ lại toàn bộ trạng thái, công việc
và hiệu ứng của callback, và bảo toàn các kết quả sẵn sàng/bị từ chối đã trả về. Nó không che giấu một đồng hồ đo không hợp lệ bằng cách cắt xén
giá trị của nó. Do đó kế toán công việc bị chặn vẫn đòi hỏi một đồng hồ đo đơn điệu. Một mã hóa hạng hữu hạn đã được chứng minh bảo toàn phép so sánh
từ điển của một số thứ tự bị chặn đảo ngược, cấp vòng đời và pha cục bộ, mà không thêm phép tính số học vào cài đặt bản địa. Việc đảo ngược một
số thứ tự không bị chặn sẽ không cung cấp cùng một lập luận kết thúc.

Trình điều khiển (driver) sử dụng trực tiếp callback được cung cấp, không có giới hạn vòng lặp tùy ý hay chi phí phụ cho vòng lặp ngoài.
Các chứng minh hợp thành các bất biến callback, kế toán và tương ứng chuyển đổi, và bác bỏ một lần thực thi bị cắt cụt mà vẫn còn công việc
và tiến triển đang chờ. Việc áp dụng hợp đồng này cho một dịch vụ bản địa đòi hỏi bằng chứng cho hạng tiến triển của nó và mọi callback thực tế,
bao gồm cả các từ chối tài nguyên. Riêng các bộ đếm cuối bằng nhau hay việc phát lại một vòng lặp chấm điểm bên trong không xác lập sự tương ứng đó.
Hợp đồng cũng không chứng minh cận thời gian đồng hồ treo tường hay sự kết thúc bên trong các callback ngoại lai.

`check_guarded_driver_export.py` kiểm tra các quan sát trình điều khiển bản địa đóng băng đối chiếu với `GuardedDrainTrace.lean`: mỗi khoản cấp
công việc, cặp công việc/hạng của callback, và sự nhường quyền tường minh hoặc cạn kiệt phải tuân theo bộ bảo vệ và bảo toàn tính liên tục trong
phạm vi khoản cấp của nó. Một khoản cấp bằng không không thể chứa một callback. Các kiểm tra này sử dụng các miền số thứ tự, cấp và pha hữu hạn
của biểu diễn bản địa được xuất. Nguồn gốc mã nguồn và tệp nhị phân phải được xác lập riêng. Các giá trị trả về bên ngoài ở trạng thái sẵn sàng và
bị từ chối tuân theo nhánh mã nguồn đã kiểm tra; gói tin không quan sát riêng các giá trị trả về bên ngoài đó. Các phép chiếu hạng cũng bỏ qua tải trọng
giao dịch được giữ lại, nên việc phát lại này không xác lập quyền sở hữu hoàn chỉnh của bên nhận hay VM.

`check_service_export.py` kiểm tra các phép toán thực tế bên trong một dịch vụ được giữ lại: hoàn tất thẩm định, cổng công bố có trả phí, chuẩn bị
bên nhận và cài đặt. Mỗi phép toán được xuất phải khớp với phép chiếu ảnh chụp hoàn chỉnh của tiền nhiệm của nó. Bộ kiểm tra trình điều khiển hiện có
xác minh tiêu thụ công việc, tiến triển pha và điểm dừng; các kết quả bên ngoài được quan sát riêng phải khớp với phép toán cuối cùng. Các khoản cấp
bằng không không chứa phép toán nào, và cả lỗi công bố lẫn bên nhận bị chặn đều giữ nguyên các sự kiện công việc và quyền sở hữu thực tế của chúng.

Bộ chuyển đổi kiểm tra các danh tính nỗ lực, định nghĩa, công bố, tiếp nhận chữ ký và tầng đã cài đặt trong từng dấu vết. Dòng dõi vật lý và số thứ tự
giữ cố định trong suốt dịch vụ; cài đặt làm tăng kỷ nguyên đầu ra trong khi giữ nguyên ràng buộc nguồn gốc ban đầu. Các danh tính `Arc` là các nhãn
cục bộ tiến trình mờ đục, nên các lần thực thi độc lập được so sánh bằng một song ánh đổi tên trong mỗi dấu vết. Kết quả công bố được hỗ trợ giữ lại
một chữ ký đang chờ nguồn của nó. Các ảnh chụp bỏ qua tải trọng VM, trạng thái cấp phát và các mục hàng đợi khác; các kiểm tra này xác lập sự tương ứng
kiểm soát và quyền sở hữu được xuất, không phải tinh chỉnh VM hoàn chỉnh, tính đúng đắn FIFO hay sự kết thúc bên trong một callback.

`check_preaction_export.py` kiểm tra ranh giới đăng ký được phơi bày. Một bộ dự báo được giữ lại phải khớp với các cấp phát truy vấn/sự kiện của nó,
và bộ bảo vệ ảnh chụp hiện tại bản địa phải khớp với các danh tính phiên bản sửa đổi và điểm số đã học của bộ dự báo. Các chủ sở hữu phân nhánh vẫn
tách biệt ngay cả khi giá trị của chúng khớp nhau. `RetainedOwnership.lean` kiểm tra từng đăng ký đối chiếu với ràng buộc trước đó của nó: các cấp phát
mẫu, truy vấn, sự kiện và bộ dự báo được giữ lại không thể thay đổi dưới cùng một khóa chủ sở hữu/lời gọi. Một lần gỡ bỏ hoặc thay thế được quan sát
sẽ cho nghỉ hưu ràng buộc đó, khiến nó không thể xuất hiện lại về sau. Các thuộc tính này hợp thành xuyên suốt toàn bộ chuỗi điểm kiểm tra được chấp nhận,
bao gồm cả các quan sát về các chủ sở hữu không liên quan. Các đánh giá đã đăng ký và đánh giá muộn được so sánh với các đăng ký được quan sát trước đó
và các danh tính lời gọi đã hoàn tất. Các điểm kiểm tra lời gọi được cung cấp phải tuân theo mô hình pha: hủy bỏ và bàn giao không xác định không thể trở
thành hoàn tất. Mô hình cung cấp một đường dẫn chuyển đổi khả dĩ giữa các điểm kiểm tra; các pha trung gian bị bỏ qua không được coi là các quan sát.

Bộ chuyển đổi cũng kiểm tra rằng các từ chối lời gọi và đích được phơi bày bảo toàn runtime, đăng ký và biên bên nhận. Vị từ khớp bắt giữ (capture-match)
bản địa vẫn là một quan sát: gói tin này không phơi bày riêng các đầu vào bằng nhau khe cắm và sự hiện diện của nó. Hàm tạo riêng tư của đăng ký liên kết
bộ dự báo với ảnh chụp của nó; việc kiểm tra các trường được phơi bày không chứng minh hàm tạo đó hay bộ cấp phát. Tải trọng giao dịch đang chờ, lập lịch
danh sách, thực thi VM và số học điểm số đòi hỏi bằng chứng riêng của chúng. Riêng một nhãn pha không thể xác lập quyền sở hữu xuyên suốt dự báo, quan sát và học tập.

`verification/external/lean/check_retained_execution_export.py` phát lại các quan sát máy bản địa đóng băng đối chiếu với `RetainedNative.lean`. Nó kiểm tra
các khung gắn với nguồn, toán hạng đã giải quyết, thứ tự callback, các bộ bảo vệ đang hoạt động, thứ tự tiếp nhận, các khoản tính phí công việc bộ phận và các báo cáo
tiêu thụ. Các lời gọi nguyên thủy bị gián đoạn giữ lại trạng thái nhiễm độc và công việc đã tính phí của chúng; không có giá trị trả về nào được bịa ra cho một
lần tháo gỡ. Các lần thực thi toàn phần và phân lát phải dùng chung nguồn, ngữ nghĩa và thẩm quyền đầu vào thực tế của chúng trước khi trạng thái cuối cùng và các luồng
callback của chúng được so sánh.

`verification/external/lean/check_retained_invocation_export.py` mở rộng ranh giới này tới lời gọi bao quanh. Nó kiểm tra quyền sở hữu lát cắt và đầu vào được giữ lại,
các tiền tố ràng buộc có trả phí, hạn mức gốc bất biến, chi phí điều phối theo từng dịch vụ, việc bảo toàn một phần thân đã hoàn tất qua công việc đầu ra bị từ chối,
và phép đọc hoặc cập nhật đã chuẩn bị được chọn. Các giá trị ràng buộc và đầu ra được phát lại độc lập trong Lean; các lớp danh tính cấp phát và ảnh chụp lớp bọc
trung gian được kiểm tra bởi giao thức trích xuất. Không bộ kiểm tra nào xác thực trình xuất hay chứng minh tính thuần túy callback tùy ý, cấp phát thành công, hành vi
cài đặt và commit không quan sát được, hoặc tính đúng đắn bản địa phổ quát.

`VerumExternalReplay/AffineService.lean` tách biệt quyền sở hữu được giữ lại, một kết quả đã tiêu thụ và trạng thái nhiễm độc. Các quy luật tổng quát của nó chứng minh
rằng các lần thử lại đã tiêu thụ bảo toàn kết quả trước đó và không thể thay đổi tải trọng hay phát ra hiệu ứng; nhiễm độc được ưu tiên hơn tiêu thụ. Phân loại lỗi độc lập
với quyền sở hữu: một thất bại tài nguyên kết thúc sẽ tiêu thụ lời gọi, trong khi tạm dừng tại một giới hạn gốc bất biến giữ lại trạng thái mà không hứa hẹn tiến triển thêm.

Bộ chuyển đổi lời gọi bảo toàn khiếm khuyết trạng thái kết thúc của lược đồ gốc và hỗ trợ tường minh lược đồ đã sửa. Các lần thử lại kết thúc đã sửa giữ lại
`AlreadyReturned`, `Undefined` hoặc `Resource` tương ứng, mà không lặp lại công việc, callback hay công bố. Việc phát lại ràng buộc các trả về bình thường và bộ bảo vệ đầu vào
với mô hình vòng đời affine. Các quan sát được bảo toàn thực nghiệm các lần thử lại thông qua lời gọi bao quanh; chúng không thực nghiệm bộ bảo vệ đã tiêu thụ của lời gọi trực tiếp
hay mọi phép chiếu phân loại và khả năng tiếp tục. Các nhánh đó cần các quan sát bản địa riêng. Việc vượt qua các lần phát lại hữu hạn này cũng không ghi đè các thất bại trong lần
chạy tích hợp rộng hơn của trình tạo.

`VerumExternalReplay/RetainedNames.lean` mô hình hóa một phép so sánh hoặc chèn được tiếp nhận trong một lần quét tên chính xác có thể tạm dừng. Bất biến tiền tố đã kiểm tra
của nó tồn tại qua các lần nối thêm bảng dùng chung. Công việc bị từ chối bảo toàn con trỏ; việc đặt tên thành công chiếu tới bộ nội trú chính xác (exact interner) và bảo toàn
tính đơn ánh qua các nhánh. Điều này đòi hỏi cùng khóa đầy đủ và chủ sở hữu không gian tên, các cập nhật chỉ-nối-thêm được tuần tự hóa, so sánh chính xác và cấp phát thành công.
Nó không xác lập sự tương ứng với các phần tiếp tục bản địa khi không có các quan sát trạng thái của chúng.

`verification/external/lean/check_retained_names_export.py` kiểm tra một bản xuất riêng của các con trỏ đặt tên bản địa sau khi đánh giá phần thân. Các khoản cấp bằng không và
một đơn vị được kiểm tra đối chiếu với chuyển đổi quét giữ lại. Bản xuất mang danh tính con trỏ và chủ sở hữu đầu vào thực tế, truy vấn đầy đủ và giá trị được chọn, lát cắt bản địa,
và không gian tên thuộc sở hữu của con trỏ. Các lần nối thêm anh em theo trình tự thời gian và các khoản cấp dung lượng được kiểm tra đối chiếu với cùng một bảng. Ảnh chụp bị thiếu,
khóa bị thay thế và tiến triển không quan sát được bị bác bỏ. Ranh giới này bao phủ việc đặt tên; nó không xác minh đánh giá VM liền trước hay xác thực danh tính con trỏ được xuất.
CI phát lại các quan sát con trỏ bản địa đóng băng gốc và bác bỏ quyền sở hữu đầu vào, vị trí quét, kết quả anh em, bảng dùng chung và ranh giới dung lượng bị chỉnh sửa. Truy vấn được
giữ lại cũng phải dùng chung chủ sở hữu đầu vào bản địa thực tế và nội dung đầy đủ của nó với lời gọi đã tạo ra giá trị được chọn.

Bộ chuyển đổi ngữ nghĩa bộ quan sát đã thu nạp mô hình hóa các phép toán 64-bit có kiểm tra, dấu vết sự kiện cũ-nhất-trước, các truy vấn và kết quả có cấu trúc. Dung lượng dấu vết
nguyên thủy là một từ chối tài nguyên; dữ liệu bị thiếu là tính không xác định ngữ nghĩa. Các đối chứng dương tính tổng hợp và bản xuất bị hỏng xác thực chính bộ kiểm tra. Sự chấp nhận
của một cài đặt đòi hỏi bản xuất đóng băng thực tế và các danh tính trình tạo được ghi lại của nó phải vượt qua phát lại; tự thân các đối chứng đó không phải bằng chứng lúc chạy. Ranh giới
loại trừ thất bại bộ cấp phát, đồng hồ đo tùy ý, các đích 32-bit, tính đúng đắn của việc học và ghi danh mặc định.

Các phiên bản bộ chuyển đổi là tường minh. `AcquiredV1` giữ lại định dạng sự kiện kiểu cũ; `AcquiredV2` yêu cầu một trường `pose` tùy chọn trên mọi sự kiện và hỗ trợ `Unit`, `Zero`,
`EmptyTrace`, `Identity`, `EventPose` và `QueryPose`. Một `pose` lịch sử vắng mặt tạo ra từ chối thiếu dữ liệu, trong khi số không hiện diện là một giá trị. Các phiên bản, nguyên thủy,
trường không xác định và các tổ hợp phiên bản không được hỗ trợ đều bị bác bỏ; các trường mới không bao giờ được suy ra từ trạng thái sống hiện tại.

`VerumExternalReplay/SensoryPort.lean` đặc tả các ảnh chụp cảm giác bất biến như các byte lược đồ và phần thân chính xác được bắt giữ cùng với quan sát. Sự hiện diện của cổng là một phần
của danh tính giao diện; nội dung tải trọng vẫn là dữ liệu thông thường. Một tải trọng rỗng hiện diện khác với một cổng vắng mặt. Các thao tác đọc sự kiện và truy vấn phơi bày cùng các byte
đã bắt giữ, và một cờ giao diện giả mạo không thể chế tạo ra dữ liệu bị thiếu. Mô hình hỗ trợ độ dài byte và truy cập theo chỉ số mà không diễn giải lược đồ hay khôi phục nội dung từ một khóa nén.

Các chứng minh bảo toàn các giá trị đã bắt giữ dưới các lần nối thêm lịch sử tương lai và xác lập sự thống nhất giữa các cập nhật trực tuyến và phát lại trên toàn bộ các sự kiện. Việc cài đặt
bác bỏ tải trọng hoặc sự hiện diện bị thay đổi ngay cả khi các trường vô hướng cũ hơn khớp nhau. `verification/external/lean/check_sensory_export.py` phát lại các bản xuất vòng đời cảm giác
bản địa đóng băng với một định nghĩa `AcquiredV3` tường minh. Định dạng sử dụng `sensory: true` cho một cổng nguồn hiện diện và một đối tượng lược đồ/phần thân cho một tải trọng đã bắt giữ; các cổng
và tải trọng vắng mặt bỏ qua trường này. Giá trị `false` tường minh, `null`, giá trị không phải byte và các trường không xác định bị bác bỏ. Bộ chuyển đổi bảo toàn siêu dữ liệu giao diện giả mạo để
mô hình phải tái tạo được từ chối thiếu dữ liệu đã báo cáo. Các bộ chuyển đổi kiểu cũ giữ nguyên từ vựng đóng của chúng.

Các bản xuất gộp chọn cùng một bộ chuyển đổi tường minh cho khởi tạo, văn phạm cấu trúc, các chương trình đã hiện thực hóa, trạng thái giữ lại và phát lại lịch sử. `AcquiredV3` cũng hỗ trợ các cổng
thông thường không có dữ liệu cảm giác và nguyên thủy `Succ` có kiểm tra; việc khai báo `AcquiredV2` không cấp phép cho nguyên thủy đó. Việc đặt tên cấu trúc và đánh chỉ mục có thể mang
`declared_triples: null`, nhưng một khai báo họ tương quan khác `null` đòi hỏi bộ chuyển đổi riêng của nó. Các trường không xác định vẫn là lỗi.

Phần phát lại vật lý mang một định nghĩa và liên kết tới lần cài đặt thành công đầu tiên. Kiểm chứng kiểm tra toàn bộ tiền tố lịch sử đã cài đặt, phép gấp hậu tố từ trạng thái đã cài đặt, phép gấp
đầy đủ từ bộ khởi tạo, và sự bằng nhau giữa các trạng thái ngữ nghĩa sống được báo cáo và được phát lại. Các từ chối lịch sử bị thay đổi giữ lại toàn bộ yêu cầu cài đặt. Khi bản xuất bỏ qua các lát cắt
thực thể trước/sau, nó không cung cấp bằng chứng bảo toàn khung sống nào. Các giá trị phát lại vật lý không có định danh chủ sở hữu riêng; các tải trọng bằng nhau không xác lập danh tính danh nghĩa.
Quyền sở hữu được kiểm tra thông qua các phép toán vòng đời thực sự cung cấp các định danh đó. Các kiểm tra hữu hạn này và các quy luật mô hình phổ quát không xác lập thời điểm bắt giữ thiết bị bản địa,
quyền sở hữu bộ cấp phát hay sự tương ứng cho các lần thực thi bản địa tùy ý.

`VerumExternalReplay/SignatureCatalogues.lean` tách biệt công bố chữ ký bất biến khỏi việc lựa chọn đặc thù theo bên tiêu thụ đối với các lời gọi khởi tạo, cập nhật và đọc. Danh tính nguồn và ngữ nghĩa
thực thi phải thống nhất trước khi bất kỳ pha nào được đưa vào. Sự không khớp cổng có thể loại trừ cập nhật hoặc đọc trong khi giữ lại bộ khởi tạo. Các quy luật chiếu phổ quát bảo toàn thứ tự và các danh tính
chữ ký và phần thân chính xác; số phiên bản bằng nhau hay chương trình được in bằng nhau không thể thay thế cho các chủ sở hữu danh nghĩa.

`verification/external/lean/check_signature_catalogue_export.py` phát lại độc lập các chuyển đổi danh mục được xuất. Nó kiểm tra duyệt cha, các chỉ số pha, danh tính phần thân, số ngôi, công việc có trả phí,
từ chối dung lượng và bàn giao hàm tạo. Một phần tiếp tục phải bắt đầu tại một trạng thái giữ lại được quan sát dưới cùng nguồn, ngữ nghĩa và các cổng; dung lượng có thể tăng khi thử lại. Bàn giao thành công
đòi hỏi một danh mục đầy đủ, chưa bị lấy và chỉ thay đổi trạng thái đã lấy của nó. Thất bại cấp phát không được mô hình hóa như từ chối dung lượng.

Báo cáo phát lại tách biệt các sự kiện danh mục đã kiểm tra khỏi các sự kiện công bố, liên kết, xếp hàng, đóng băng và thực thi chưa kiểm tra. Bằng chứng hữu hạn của nó không xác lập thực thi VM tùy ý hay
tiếp nhận thực nghiệm. Bản xuất lưu giữ chủ sở hữu chữ ký và phần thân nhưng không định danh từng thực thể thư viện khả biến sau khi duyệt hoàn tất. Hệ quả là các giá trị trạng thái giữ lại khớp nhau không thể
xác thực quyền sở hữu giữa các thực thể phân biệt có nội dung giống hệt nhau.

`VerumExternalReplay/SourceCalibration.lean` mô hình hóa hiệu chuẩn thuộc sở hữu nguồn, các kiểm tra tiền kiểm bị chặn và quyền sở hữu thẻ đã chuẩn bị. Quan hệ biểu diễn của nó so sánh tư cách thành viên hỗ trợ
trong khi bảo toàn siêu dữ liệu nguồn, phiên bản sửa đổi và chủ sở hữu chính xác; các ánh xạ bản địa đã sắp xếp không nhất thiết phải bằng danh sách theo thứ tự chèn.

`verification/external/lean/check_source_calibration_export.py` kiểm tra các chuyển đổi hồ sơ đóng băng, các từ chối tiền kiểm định kiểu, các ảnh chụp khai báo bất biến và sự lắp bắp (stuttering) dịch vụ.
Bản xuất hiệu chuẩn có phiên bản của nó bổ sung các số thứ tự đặt chỗ triển vọng và danh tính hàng mở đầu. Mô hình đặt chỗ hiện có kiểm tra rằng khai báo tiêu tốn số thứ tự kế tiếp trước khi tiếp nhận, các nỗ lực
được giữ lại bảo toàn nó, và các quan sát vật lý không cấp phát hoặc hoàn trả một lượt nhìn (look). Các hàng mở đầu phải tuân theo ranh giới hiệu chuẩn đóng băng theo thứ tự nguồn. Lược đồ kiểu cũ vẫn nghiêm ngặt
và không cung cấp bằng chứng như vậy. Đây là các phép chiếu của các chủ sở hữu hữu hình của khám phá; chúng không xác lập danh mục rủi ro toàn cục, danh tính cấp phát thực tế hay độ trung thực tải trọng hàng.
Các trạng thái ban đầu là các ranh giới được cung cấp. Báo cáo định danh riêng các phép chiếu tầng cắt bị thiếu, các thẻ đã chuẩn bị và các xương sống bộ hiện thực hóa: riêng sự thống nhất hồ sơ không thể xác lập
quyền sở hữu hay quan hệ nhân quả của các phép toán đó. Kế toán công việc logic không chứng minh phép duyệt ảnh chụp chính xác. Các kiểm tra này xác lập sự tương ứng hữu hạn cho phép chiếu đã nêu, mà không chứng minh
toàn bộ chương trình nghị sự của bộ quan sát hay tính hợp lệ thống kê.

`VerumExternalReplay/ActionCapture.lean` tách biệt quan sát kết quả của một hành động
với một quan sát sinh ra được tiếp tục về sau. Mỗi quan sát có sự hiện diện tùy chọn
độc lập; dữ liệu kết thúc bị thiếu không thể được tái dựng từ trạng thái hiện tại
hoặc trạng thái đã tiếp tục. Một hành động thất bại chỉ có thể cung cấp một kết quả khi
điểm kết thúc của nó thuộc về cùng phép toán hành động và có phạm vi hành động. Thất bại
ban đầu, bao gồm cả chi tiết chẩn đoán của nó, vẫn là một thất bại. Dữ liệu đã tiếp tục
đòi hỏi một kết quả kết thúc thành công có sự tiếp tục; chúng không biến một lần khởi động
lại thất bại thành thành công.

Đích ngữ nghĩa hoàn chỉnh lưu giữ loại kết quả đã quan sát và các byte lược đồ/phần thân
chính xác. Trạng thái tiếp tục là tách biệt. Kế nhiệm tiếp tục là kết quả đối với một bước
thông thường hoặc từ chối, là lần sinh ra tách biệt đối với một lần khởi động lại thành công,
và vắng mặt sau khi thất bại hoặc một điểm kết thúc đã dừng. Một bộ bảo vệ kế nhiệm so sánh
chính xác hai quan sát hiện diện. Việc vượt qua khi thiếu dữ liệu không xác lập sự bằng nhau
nào và không cung cấp các byte bị thiếu.

Mô hình lưu giữ lát cắt điều phối và quan sát tiền-hành động tách biệt với phần hoàn tất.
Nó bác bỏ phần đính kèm cho một hành động khác và chỉ suy dẫn truy vấn từ yêu cầu được giữ lại.
Việc bắt đầu một lời gọi sẽ xóa khe bắt giữ trước đó của nó, kể cả khi giá trị hành động lặp lại.
Yêu cầu lưu giữ toàn bộ giá trị hành động; một truy vấn cảm giác sử dụng một bộ mã hóa byte
được cung cấp tường minh. Điều này không xác lập phép tuần tự hóa đơn ánh cho các kiểu hành động tùy ý.

`VerumExternalReplay/ActionTargetWire.lean` mã hóa loại kết quả và cả hai trường cảm giác
có phân định độ dài. Bộ giải mã của nó là nghịch đảo trái cho các trường có độ dài vừa trong
số nguyên không dấu 64-bit, chứng minh rằng các mã hóa bằng nhau kéo theo các đích ngữ nghĩa bằng nhau.
Mọi lần hiện thực hóa thành công đều giải mã về đích ban đầu và vừa trong dung lượng tổng số byte
tường minh. Toàn bộ bảng chữ cái byte được hỗ trợ; các trường rỗng vẫn tách biệt với các quan sát
vắng mặt. Cấp phát bản địa thành công là một nghĩa vụ riêng biệt.

`verification/external/lean/check_action_capture_export.py` phát lại các quan sát hàm tạo
và thực thi có cấu trúc đã đóng băng. Nó kiểm tra việc chấp nhận hàm tạo hoặc đúng sự từ chối,
mọi trường bắt giữ được trả về, các byte đích hoặc từ chối thiếu dữ liệu, hành động mang giá trị
byte được điều phối, truy vấn cảm giác tiền-hành động được giữ lại và các byte tiếp nhận thực tế.
Giai đoạn thất bại, ngữ cảnh và nguyên nhân được bảo toàn dưới dạng dữ liệu. Trình nạp JSON dùng chung
bác bỏ các khóa trùng lặp và các hằng số không phải JSON như `NaN` và `Infinity`, kể cả trong siêu dữ liệu
ngoài phép chiếu mô hình. Bộ giải mã bác bỏ các trường không xác định, kết quả mơ hồ và các quan sát
dung lượng bộ cấp phát mà bản xuất này không cung cấp bằng chứng.

Các quan sát hữu hạn này không xác lập thời điểm bắt giữ bản địa, tính bằng nhau hợp quy cho
các kiểu hành động tùy ý, việc xóa khe thực tế, các lời gọi bộ bảo vệ kế nhiệm hay độ trung thực
của bộ chuyển đổi vật lý. Các quy luật mô hình tổng quát tương ứng vẫn phụ thuộc vào các nghĩa vụ
cài đặt đó. Cả định dạng dây (wire) lẫn phát lại đều không xác lập một quy tắc quyết định trên các
dự báo hay chuẩn hóa trên một tập con được ghi nhớ các kết quả khả dĩ.

`verification/external/lean/check_joint_export.py` chấp nhận một bản xuất trình tạo gộp riêng biệt.
Nó tính lại bộ khởi tạo gốc và báo cáo thực thi, trạng thái tiền tố bên nhận, chuyển đổi nhánh rẽ
và phát lại đầy đủ. Nó kiểm tra biên nhận định nghĩa danh nghĩa được giữ lại, tính nhất quán họ/chỉ số/lượt nhìn
gốc và số học tính phí Uniform hoặc Kraft chính xác, bảo toàn thẩm quyền đã khai báo của ứng viên.
Các số nguyên bản địa lớn giữ nguyên biểu diễn thập phân chuẩn tắc của chúng; chúng không bao giờ bị
làm tròn thành hạng dấu phẩy động hay kích thước máy. Các từ mã cấu trúc và siêu dữ liệu hồ sơ tiếp nhận
được lưu giữ tường minh. Lược đồ gộp gốc bảo toàn các từ này mà không khẳng định sự tương ứng chương trình.
Lược đồ chứng nhân cấu trúc bao gồm các danh mục bất biến thực tế, các địa chỉ thuộc sở hữu, các địa chỉ
giải mã bản địa và cả hai chương trình đã hiện thực hóa. `VerumExternalReplay/StructuralNames.lean` tính lại
độc lập phép giải mã, mã hóa và hiện thực hóa theo độ dài gamma và độ rộng cố định. Phát lại kiểm tra
đầy đủ các danh mục, phạm vi toán hạng, các gốc được chọn và các thư viện đã bắt giữ, sau đó gắn kết kết quả
với các chương trình khởi tạo, cập nhật và đọc đã thu nạp. Các tên vượt qua giải mã trong cùng một danh mục
bất biến có địa chỉ cấu trúc duy nhất. Các kiểm tra này không chứng minh tương ứng chỉ số liệt kê, lực lượng
văn phạm, tính cộng được của Kraft, chi phí đồng hồ kiểm toán chính xác, tiếp nhận thống kê hay đánh giá phí
dấu phẩy động. Một khai báo tin cậy mới là một tiền đề trình tạo mới, không phải bằng chứng về tính độc lập
với bằng chứng trước đó. CI cũng phát lại một bản xuất bản địa đóng băng từ quá trình thu nạp tự động thông thường,
kiểm tra bộ khởi tạo gốc, biên nhận thẩm quyền được giữ lại, lịch sử bên nhận, và sự thống nhất giữa nhánh rẽ/sống/phát lại đầy đủ.
Các lịch sử dài hợp thành các đẳng thức chuyển đổi được nhân kiểm tra mà không nới rộng giới hạn chứng minh.
Bằng chứng này bao phủ trình tạo đã định danh và các quan sát được xuất; tự thân các đối chứng tổng hợp không
xác lập tương ứng bản địa, và hành vi đọc gộp không được xuất tại đây.

`CompositionalFamily` chứng minh một số đếm chính xác cho một không gian hữu hạn không trùng lặp gồm các
lựa chọn chỉ thị, lựa chọn toán hạng, tên chương trình con và thanh ghi đầu ra. Một nhánh (branch) bao gồm
cả hai họ con; một phép gấp (fold) bao gồm toàn bộ họ phần thân của nó. Số đếm sử dụng tích và tổng mà không
liệt kê mọi tên. Các phụ thuộc phải đứng trước khai báo cha của chúng, và các chủ sở hữu lặp lại, con bị thiếu
cũng như độ rộng phần thân không tương thích đều bị từ chối. Điều kiện nhánh được thêm phải vừa trong độ rộng
chỉ số đầu vào bản địa, ngay cả khi một họ con rỗng. Trước khi chiếu các số ngôi, một hàm tạo có kiểm tra
tổng quát xác minh các danh tính nguyên thủy duy nhất, giá trị literal duy nhất và một tập khác rỗng các lựa chọn
chỉ thị. Đặc tả của nó chứng minh cả điều kiện chấp nhận và từ chối. Các nguyên thủy phân biệt có thể dùng chung
một số ngôi; các lời gọi đã bắt giữ vẫn là các lựa chọn phân biệt ngay cả khi phần thân của chúng bằng nhau,
khớp với hợp đồng khai báo bản địa. `check_compositional_census.py` kiểm tra cuộc điều tra khai báo này và
mẫu số lượt nhìn có trả phí Uniform đối chiếu với một bản xuất thu nạp bản địa đóng băng. Bộ giải mã nguồn của nó
bảo toàn các danh tính nguyên thủy của trình tạo cùng toàn bộ giá trị Bit/Sequence và xác thực cấu trúc của các
chương trình đã bắt giữ. Các từ vựng nguyên thủy và giá trị khác đòi hỏi bộ giải mã gắn nguồn riêng của chúng.
Các kiểm tra này không xác lập rằng các chương trình đã bắt giữ thực thi thành công, cũng như ánh xạ từ các
chỉ số liệt kê bản địa sang từ mã, tính đúng đắn của bộ giải mã từ, thực thi VM Branch/Fold, cận tài nguyên hay
chất lượng thu nạp. Những điều đó đòi hỏi bằng chứng tương ứng riêng biệt.

`DeclarationCoverage` chứng minh độ bao phủ của các cây chương trình từ vựng hữu hạn trên một bảng chữ cái
nguyên thủy và literal cố định đã xác thực. Nó tính các cận riêng cho số chỉ thị mỗi phần thân, độ sâu lồng nhau
và độ rộng đầu vào con. Mọi cây đúng dạng đều thuộc họ khai báo phân lớp dưới bất kỳ cận nào đáp ứng các yêu cầu đó.
Cả hai phần thân nhánh được chọn độc lập từ danh mục con dùng chung của chúng; các phép gấp đòi hỏi cổng tích lũy
và cổng phần tử. Phép kiểm tra tư cách thành viên bảo toàn phạm vi toán hạng, phần thân khác rỗng, đầu ra được chọn
và độ rộng con chính xác, và định lý đúng đắn của nó loại trừ các cây sai dạng. Định lý này liên quan đến lược đồ
khai báo toán học. Kiểm tra tràn số hàm tạo bản địa, giới hạn lưu giữ và cấp phát, đổi tên và hiện thực hóa
chỉ số thư viện, chuyển đổi con trỏ và tiến triển bộ lập lịch đòi hỏi các chứng minh tương ứng riêng biệt.
Việc tăng các cận toán học không chứng minh rằng một máy hữu hạn có thể xây dựng hoặc tìm kiếm khai báo kết quả.

Các fixture vòng đời bản địa được giữ lại thực nghiệm các từ chối commit ngoại lai và cũ kỹ, commit thành công,
các thao tác đọc giữ lại và hiện tại, cài đặt và phát lại bên nhận, thất bại cài đặt cấu trúc, và đặt tên chính xác
xuyên suốt các nhánh rẽ. Nó cũng kiểm tra cạn kiệt ngân sách chuẩn tắc và dung lượng dấu vết đã thu nạp qua ranh giới
từ chối runtime thực tế. CI phát lại các quan sát này đối chiếu với mô hình và bác bỏ các đột biến khôi phục lại
phân loại từ chối sai. Sự chấp nhận này thuộc về trình tạo đóng băng đã định danh; các thay đổi mã nguồn về sau đòi hỏi
bằng chứng mới, và các thất bại hồi quy bản địa không liên quan vẫn tách biệt.

`verification/external/lean/check_physical_read_export.py` phát lại các thao tác đọc và commit bản địa được giữ lại
tại các ranh giới vật lý đã đo. Nó kiểm tra chủ sở hữu và lát cắt theo trình tự thời gian, kết quả truy vấn/cập nhật
đầy đủ và báo cáo thực thi, các cổng sự kiện trước đó, chuyển đổi không gian tên và hành vi bảng kết thúc. Các truy vấn
giả định được kiểm tra như truy vấn; sự tương ứng vật lý đòi hỏi thêm một thao tác đọc có các cổng đầy đủ và tên khớp
với trạng thái liền trước hoặc kế nhiệm đã đo. Khóa `Next` thô của kho ngữ liệu và tên bảng chuyển đổi đã thu nạp được
kiểm tra riêng. Một kết quả `End` không được có kế nhiệm bảng nào, ngay cả khi runtime đã tiếp tục một tập (episode) khác.

CI lưu giữ các quan sát kế nhiệm và kết thúc đóng băng hoàn chỉnh trong các fixture nén không mất mát. Nguồn gốc của chúng
ghi lại bản xuất gốc, JSON rút gọn, tệp nhị phân trình tạo và các mã băm nguồn. Các sự kiện dấu vết dài được chứng minh từ
danh sách sự kiện hoàn chỉnh, được biên dịch một lần trong một ảnh chụp mô hình riêng tư, và được nhập bởi các lô khẳng định
bị chặn; mọi định lý được sinh đều nhận cùng một kiểm toán tiên đề.

Lược đồ `synarc-physical-observer-read-v2` đòi hỏi siêu dữ liệu tiền tố dưới tường minh. Bộ kiểm tra hiện tại chấp nhận
một tầng đầu tiên được quan sát không có các tầng dưới hay từ điển tầng, kiểm tra rằng tầng đó tồn tại và sử dụng kỷ nguyên
đầu vào cơ sở, và chứng minh rằng mỗi đầu vào truy vấn và cập nhật bằng quan sát thô của nó. Các tiền tố khác rỗng đòi hỏi
bằng chứng phép chiếu bổ sung và bị bác bỏ. Lược đồ kiểu cũ không chấp nhận các trường mới này hoặc suy ra giá trị của chúng.
Bất kỳ hiệu chỉnh lược đồ nào áp dụng cho một bản xuất đóng băng đều ghi lại cả mã băm gốc lẫn mã băm suy dẫn và bảo toàn
mọi quan sát.

Tra cứu kết quả của trình tạo đóng băng đã định danh khớp với danh tính mẫu, kỷ nguyên, thời gian và sự kiện đầy đủ, và bác bỏ
nhiều bản ghi khớp nhau. Đây là một cuộc kiểm toán mã nguồn trình tạo được ghim, tách biệt với việc phát lại nhân các quan sát
được xuất của nó. Việc phát lại hữu hạn không xác lập tiếp nhận ngân sách công việc ban đầu, độ trung thực phép chiếu tiền tố dưới
tổng quát, độ trung thực thế giới tùy ý, hay việc cho nghỉ hưu. Các thay đổi trình tạo về sau đòi hỏi một lần phát lại đóng băng mới;
việc vượt qua các quan sát này không ngụ ý rằng các bài kiểm tra hồi quy bản địa không liên quan đều vượt qua.

`VerumExternalReplay/ObserverRetirement.lean` đặc tả việc cho nghỉ hưu có điều kiện một bộ quan sát đã thu nạp bộ phận.
Chỉ một biên nhận không xác định ngữ nghĩa thuộc sở hữu của thực thể và lát cắt hiện tại mới có thể gỡ bỏ bộ quan sát thất bại
và hậu tố phụ thuộc của nó. Từ vựng và kỷ nguyên trước đó được khôi phục trong khi tiền tố sống sót giữ lại trạng thái bộ quan sát
hiện tại của nó. Lưu trữ biên nhận là hữu hạn, và các lần thử lại tiêu thụ một hạn mức công việc dùng chung, giảm nghiêm ngặt.

Việc cho nghỉ hưu bảo toàn toàn bộ bản ghi vật lý được cung cấp cho nó. Trước một hành động, điều này hỗ trợ thử lại lựa chọn
và chuẩn bị khi ngôn ngữ trước đó vẫn tiếp nhận chúng trong phần ngân sách còn lại. Sau một hành động, bản ghi được cung cấp
phải đã chứa hành động và kết quả được commit. Phần tiếp tục chỉ tạo ra một cạnh khi lát cắt gốc chiếu chính xác tại kỷ nguyên
đã khôi phục và giá trị kế tiếp được xác định bởi các bộ quan sát đã commit còn sống sót. Cạn kiệt tài nguyên và từ chối nguồn
ngoại lai không cấu thành phản ví dụ ngữ nghĩa. Đây là các quy luật mô hình có điều kiện: biên nhận trung thực, chuyển đổi bản địa
nguyên tử, bản ghi vật lý và kế toán công việc thực tế đòi hỏi bằng chứng cài đặt đóng băng. Tự thân các đối chứng mô hình không
xác lập sự tương ứng đó.

`check_retirement_export.py` kiểm tra hợp đồng ranh giới `synarc-observer-retirement-v1`. Trình tạo của nó phải chụp ảnh độc lập
điểm vào nỗ lực sống, điểm ngay trước đột biến biểu diễn đầu tiên, và điểm thoát. Do đó ảnh chụp trước khi commit bao gồm bất kỳ
cập nhật liền trước nào cho các bộ quan sát dưới còn sống sót. Cả biên nhận thành công lẫn từ chối tài nguyên đều được so sánh với
các quan sát này; một biên nhận không thể tự cung cấp bằng chứng trước/sau của chính nó. Bộ kiểm tra phát lại kết quả `Undefined`
định kiểu, so sánh các danh tính thực thể/trạng thái thực tế và các cổng vật lý, bảo toàn tiền tố hiện tại và kết quả đã commit,
và kiểm tra toàn bộ nhật ký chỉ-nối-thêm với các khoản tính phí khe có trọng số. Công việc đã tiêu thụ trước một lần từ chối về sau
vẫn là đã tiêu thụ. Mô hình sử dụng độ dài nhật ký làm phiên bản sửa đổi logic của nó; các so sánh riêng biệt kiểm tra danh tính lát cắt
bản địa. Độ bao phủ bản địa được báo cáo riêng cho `BeforeAct`, `AfterAct` và các tiền tố sống sót khác rỗng. CI lưu giữ một bản xuất
bản địa đóng băng bao phủ cả hai ranh giới hành động, các từ chối tài nguyên và một bộ quan sát dưới sống sót đã tiến triển. Các byte gốc
của nó phát lại đối chiếu với mô hình, bao gồm các lát cắt trước khi commit độc lập. Các đột biến tổng hợp kiểm tra hành vi từ chối.
Bằng chứng hữu hạn này không xác lập tính đúng đắn cho các lần thực thi tùy ý hay thay thế việc rà soát các hook chụp ảnh của trình tạo.

`VerumExternalReplay/CommonDescriptionCost.lean` chứng minh quy luật xếp hạng chính xác cho một kho ngữ liệu và diễn giải mã hóa cố định:
tối thiểu hóa chi phí mô tả toàn phần tương đương với tối đa hóa lợi ích mã hóa chung trừ đi phí tên riêng của ứng viên. Các chi phí ngữ cảnh
không được chọn chỉ triệt tiêu khi không đổi; phí miền và phí tên vẫn phải trả. Chứng minh sử dụng một nhóm cộng có thứ tự chính xác,
không phải tái kết hợp dấu phẩy động. Việc đánh giá logarit đúng, danh tính kho ngữ liệu và bảng chữ cái dùng chung, bằng chứng tiếp nhận
và tương ứng chấm điểm bản địa vẫn là các nghĩa vụ riêng biệt.

`VerumExternalReplay/EnumerableMass.lean` đặc tả phân bổ chính xác cho một họ đếm được mà không đòi hỏi tổng lực lượng của nó. Một sổ cái
khối lượng còn lại chặn mọi tổng bộ phận hữu hạn; các trọng số lượt nhìn trả phí độc lập là `1 / ((j + 1) * (j + 2))`. Việc kết hợp khối lượng
chương trình và lượt nhìn bảo toàn cận đó. Với một tên tiền tố có độ dài `L`, khối lượng được phân bổ chính xác là `1 / (2^L * (j + 1) * (j + 2))`.
Các từ không hợp lệ hoặc không dùng tới không phân phối lại khối lượng của chúng, và các phép đo lặp lại đòi hỏi các tên lượt nhìn trả phí phân biệt.

Mô hình số học trong `VerumExternalReplay/ExactMass.lean` sử dụng mẫu số nguyên dương và phép nhân chéo chính xác. Hợp thành bộ giải mã bảo toàn
cả giá trị đã giải mã lẫn các hậu tố chưa đọc. Một chứng nhân liệt kê riêng biệt cung cấp một chỉ số ổn định cho mỗi mã, giải mã chính xác,
và công việc tích lũy hữu hạn để đạt tới nó khi ngân sách tăng. Riêng khối lượng dương không chứng minh lập lịch công bằng. Quy luật bộ giải mã
ở mức giao diện là một tiền đề. Các chứng chỉ chứng minh bản địa cụ thể trong
[`check_prefix_codes.py`](https://github.com/verum-lang/verum/blob/main/verification/certificates/check_prefix_codes.py)
suy dẫn phép giải mã bảo toàn hậu tố và tính không-tiền-tố cho các cây phân tích cú pháp nhị phân với sự từ chối tường minh, bao gồm các trường
độ rộng cố định, lỗ số thứ tự bị từ chối, điểm cắt gamma và cây tiếp tục phụ thuộc giá trị. Chúng suy dẫn xác suất con Kraft, khối lượng gamma
chưa chi tiêu chính xác, giá từ ghép nối và tổng hữu hạn cùng phần đuôi của lượt nhìn trả phí. Cùng các hạng tử chứng minh đó được kiểm tra
độc lập trong Lean, với danh sách tiên đề rỗng. Đây là các chứng chỉ khả chuyển, không phải các chiến thuật chứng minh mã nguồn Verum bổ sung
hay một bản dịch Rust tổng quát.

Đối với một phần đầu gamma/opcode được phát ra và phần dư tùy ý, các chứng chỉ chứng minh độ dài chính xác là `1 + opcodeWidth + 2*high + restLength`.
Giá trị tối thiểu bắt buộc của nó cho một cận giá nhị phân lạc quan. Toàn bộ từ được phát ra vẫn quyết định khoản tính phí của ứng viên; cận phần đầu
không thể thay thế khoản tính phí đó.

[`check_prefix_export.py`](https://github.com/verum-lang/verum/blob/main/verification/external/lean/check_prefix_export.py)
phát lại toàn bộ danh mục bản địa đóng băng, từ mã và phần thân đã hiện thực hóa đối chiếu với một bộ phân tích cú pháp cấu trúc độc lập. Nó kiểm tra
thứ tự con Branch/Fold từ vựng, các trường tổ tiên/thành viên/số ngôi đệ quy, hậu tố chưa đọc tùy ý và giá chính xác. Các báo cáo phân biệt các đối chứng
được chọn thực tế với các mục danh mục không dùng tới, và biên nhận ứng viên gộp với các thành phần liệt kê đứng riêng. Việc thay đổi một chủ sở hữu,
thứ tự con, phần thân, từ, cạnh đệ quy hoặc giá sẽ bị bác bỏ. Các quan sát công việc bản địa được kiểm tra về tính nhất quán số học và hạn mức; đây
không phải là định lý chi phí tổng quát hay chứng minh quyền sở hữu con trỏ vật lý.

Các quy luật mã phổ quát và các quan sát bản địa hữu hạn có phạm vi khác nhau. Sự tương ứng tổng quát giữa bộ giải mã Rust và mô hình của nó,
duyệt vét cạn, thực thi VM đệ quy, tích hợp cận mở đầu bản địa và hiệu chuẩn thống kê vẫn là các nghĩa vụ riêng biệt. Giao thức tiền tố không
diễn giải lại các tên đồng nhất hữu hạn được giữ lại.

[Khối lượng sự kiện được phân loại](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/ClassifiedMass.lean)
chặn xác suất mục tiêu từ các tập rời nhau các kết quả hoàn tất được phân loại đúng: điểm mút dưới là khối lượng được biết thỏa mãn mục tiêu;
điểm mút trên là một trừ đi khối lượng được biết không thỏa mãn nó. Công việc không xác định, sai dạng, chưa thăm hoặc không kết thúc không biện minh
cho việc tái chuẩn hóa các khối lượng này. Mô hình hữu tỷ chính xác tiếp nhận bất kỳ hoàn tất mục tiêu ngoài vật mang nào vừa trong ngân sách khối lượng
còn lại. Việc bổ sung bằng chứng phân loại hoặc các tên duy nhất mới với trọng số cũ không đổi sẽ thu hẹp khoảng. Một điểm mút dưới lớn hơn hẳn điểm
mút trên của một hành động khác sẽ xác lập một xếp hạng một bước nghiêm ngặt.

[Các tiến trình STOP/BIT bộ phận](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/PartialStop.lean)
cung cấp trọng số sự kiện hoàn tất cho các nhân nhị phân nhân quả có khối lượng đi ra tối đa bằng một. Một ngân hàng KT đóng băng với một bộ chọn bộ phận
là một nhân như vậy: các lựa chọn không xác định đóng góp giá trị không mà không đặt điều kiện lên các đường đi còn lại. Mọi lát cắt hữu hạn đều liệt kê
các khối hoàn chỉnh theo sau bởi một STOP cuối cùng, có tên duy nhất và tổng khối lượng tối đa bằng một, và tăng khối lượng đơn điệu khi lát cắt lớn lên.
Độ rộng khối dương cố định làm cho các tên dây được làm phẳng trở thành đơn ánh. Các trọng số này có thể đưa trực tiếp vào các quy luật sự kiện được phân loại.
Việc ánh xạ từ chối bản địa hoặc không kết thúc sang một lựa chọn không xác định, phân tích cú pháp trung thực và tính thuần túy của bộ chọn vẫn đòi hỏi
sự tương ứng cài đặt; định lý không xác lập sự kết thúc hầu chắc chắn hay một thủ tục quyết định khả thi cho tính phân kỳ.

Đây là các quy luật mô hình Lean có thể tái sử dụng. Trọng số sự kiện hoàn tất, các callback phân loại trung thực và thuần túy, cùng sự tương ứng giữa
dự báo đã học và động lực học vật lý vẫn là các tiền đề. Cận tìm kiếm tiền tố không thể cung cấp khối lượng sự kiện hoàn tất. Ngữ nghĩa độ đo vô hạn
và sự tương ứng cài đặt bản địa đòi hỏi các chứng minh riêng biệt.

`VerumExternalReplay/CanonicalProduct.lean` chứng minh khi nào một tích hữu tỷ chính xác có thể bỏ qua lượt chuẩn hóa thứ hai sau khi rút gọn chéo.
Cả hai đầu vào phải đã có tử số và mẫu số nguyên tố cùng nhau; cặp kết quả khi đó bằng chính xác tích thông thường đã chuẩn hóa đầy đủ. Tử số bằng không
được hỗ trợ, trong khi phép chia đòi hỏi số chia dương. Một chứng nhân chuẩn tắc được mang bởi một bộ tích lũy bảo toàn bất biến này qua các tích. Các
phân số thô không thể có được chứng nhân đó nếu không chuẩn hóa hoặc chứng minh. Các phép so sánh nghiêm ngặt giữ nguyên kết quả chính xác của chúng.
Mô hình cũng chứng minh sự kết thúc và tính đúng đắn của phép rút gọn số dư Euclid chính xác, bao gồm sắp xếp toán hạng ban đầu và đường đi nhanh đơn vị.
Việc áp dụng các quy luật này cho một hàm hỗ trợ số học bản địa vẫn đòi hỏi kiểm tra các hàm tạo, ranh giới đột biến và hành vi thất bại của nó; tự thân
định lý số học không cung cấp cận thời gian thực thi.

`VerumExternalReplay/AdditiveTraversal.lean` chứng minh tìm kiếm tích vét cạn theo tổng chi phí thành phần. Mỗi lớp chi phí phải hữu hạn, không chứa phần
tử trùng lặp và mô tả chính xác tư cách thành viên của nó. Mọi bộ hợp lệ khi đó thuộc về một xô (bucket) và được đạt tới trong một tiền tố hữu hạn, ngay
cả đối với các phần hỗ trợ vô hạn. Các phần hỗ trợ hữu hạn có thể có kích thước khác nhau hoặc rỗng. Một thể hiện nhị tiến giữ số thứ tự không một mình
và nhóm các số thứ tự dương vào `[2^(e-1), 2^e)`; việc cắt xén bảo toàn các giá trị thành phần gốc. Vị trí duyệt không thay thế cho một tên hiện có hay
phân bổ xác suất. Đây là các đảm bảo liệt kê, không phải cận về thời gian thực thi hay công việc bản địa; một cài đặt có thể tạm dừng phải bảo toàn riêng
con trỏ và nguồn gốc của nó.

`VerumExternalReplay/RectangularNames.lean` bảo toàn tên gốc khi một tích hình chữ nhật hữu hạn thay đổi thứ tự phục vụ của nó. Tọa độ thành phần cực đại
chọn một lớp vỏ (shell); kích thước hộp đã cắt và một thứ tự phân xử hòa tường minh định nghĩa hạng gốc. Giải mã tìm kiếm nhị phân và xếp hạng là nghịch đảo
của nhau trên các miền hợp lệ của chúng, và các bộ hợp lệ phân biệt có tên phân biệt. Tên ngoài miền và tích rỗng bị từ chối. Các chứng minh sử dụng số tự nhiên
không chặn; các cài đặt từ máy (machine-word) đòi hỏi thêm số học trung gian biểu diễn được. Một bộ đếm dịch vụ không thể thay thế một tên gốc, và tên kế tiếp
của một con trỏ không định danh một bộ hiện thực hóa đã được giữ lại. Quyền sở hữu lúc chạy và tương ứng tạm dừng đòi hỏi bằng chứng riêng biệt.

`VerumExternalReplay/ExactCardinality.lean` chứng minh việc bảo toàn số đếm cấu trúc hữu hạn khi các kết quả hoàn tất được ghi nhớ (memoized) theo danh tính
chủ sở hữu bất biến. Một hạng phụ thuộc giảm dần xây dựng số đếm duy nhất cho một đồ thị khai báo không chu trình. Các tham chiếu lặp lại vẫn đóng góp các thừa
số lựa chọn độc lập: một nhánh dùng cùng một con hai lần đóng góp bình phương số đếm của nó. Số đếm bằng nhau không làm cho các chủ sở hữu phân biệt có thể hoán đổi cho nhau.

Các bể toán hạng (operand pools) bao gồm đầu vào, literal và các thanh ghi trước đó. Việc tỉa bớt một lựa chọn có số ngôi dương đòi hỏi một bể toán hạng bằng không
tại mọi vị trí được biểu diễn; các lựa chọn không ngôi giữ lại bộ toán hạng rỗng duy nhất của chúng. Các ngôn ngữ con rỗng trả về không mà không cần mục ghi nhớ.
Việc công bố chỉ phơi bày một số đếm đã hoàn tất, và quy nạp trên các lần công bố bảo toàn tính chính xác. Hệ thức truy hồi bao gồm lựa chọn thanh ghi đầu ra cho mọi
phần thân khác rỗng. Đây là các quy luật mô hình ở mức số học và hoàn tất. Các bài kiểm tra bản địa đóng băng kiểm tra hành vi điều tra, tái sử dụng và từ chối cụ thể;
chúng không xác lập một song ánh liệt kê bản địa phổ quát, độ trễ bigint bị chặn hay tiến triển cấp phát.

`check_dyadic_ownership_export.py` kiểm tra phép chiếu quyền sở hữu nhị tiến hữu hạn được xuất đối chiếu với các mô hình tên gốc và duyệt cộng tính. Mọi lựa chọn
được phát hành đều có một chủ sở hữu được giữ lại; một tên liệt kê đang chờ tách biệt với công việc đã phát hành. Các kiểm tra bảo toàn danh tính bộ khởi tạo trong khi
hiện thực hóa bị tạm dừng, đòi hỏi công việc đã được đánh giá trước khi nâng hạng, và giữ lại sự từ chối đã báo cáo khi chuyển công việc sang tập không xác định. Các bước
không công việc và mở rộng dung lượng bảo toàn trạng thái được xuất. Định dạng được đánh phiên bản tường minh và không quay lui về diễn giải họ tương quan.

Định dạng quyền sở hữu phong phú hơn còn kiểm tra thêm danh tính bộ khởi tạo qua quá trình nâng hạng, danh tính tìm kiếm và nguồn chính xác trong khi hiện thực hóa, cùng thẩm
quyền lượt nhìn trả phí, chỉ số và mẫu số đi kèm nhau. Các lý do dừng định kiểu phân biệt thiếu hụt công việc với giới hạn điều phối bất biến; khả năng tiếp tục cũng phụ thuộc vào
trạng thái thực thi được giữ lại. Các thao tác thử lại bị từ chối tường minh bảo toàn trạng thái được giữ lại. Các lần mở rộng dung lượng lấy giá trị lớn nhất giữa giới hạn hiện có
và khoản cấp được yêu cầu, nên một khoản cấp nhỏ hơn là một phép toán rỗng (no-op). Một chủ sở hữu bị đỗ (parked) và từ chối phải giữ nguyên vẹn hoặc chuyển cùng nhau vào tập
không xác định; một ứng viên đã hoàn tất không thể quay lui về một bộ hiện thực hóa trước đó. Thiếu các trường bắt buộc sẽ từ chối kiểm tra thay vì chọn một diễn giải cũ hơn.
Văn bản chẩn đoán mờ đục không được dùng làm ngữ nghĩa VM.

Định dạng có thẩm quyền nguồn gốc cũng bảo toàn chính xác chủ sở hữu văn phạm và thẩm quyền nguồn của nó qua quá trình hiện thực hóa, nâng hạng ứng viên và ghi danh thành viên.
Một văn phạm được giữ lại ánh xạ tới một thẩm quyền bất biến duy nhất; các văn phạm khác nhau có thể dùng chung một thẩm quyền. Thẩm quyền nguồn và nguồn gốc sử dụng một không gian tên
danh tính, trong khi các danh tính văn phạm, tìm kiếm, bộ khởi tạo và lượt nhìn trả phí vẫn tách biệt. Nguồn gốc phải tồn tại trước khi khởi tạo và không thể biến mất một khi đã được giữ lại.
Các trường bị thiếu không chọn định dạng cũ hơn.

Các ràng buộc này liên quan đến danh tính thẩm quyền. Danh tính đối tượng nguồn gốc chính xác và liên kết của nó tới định nghĩa khả thi, các sự kiện cấp phát/thanh toán lượt nhìn,
và các biên nhận lời gọi riêng tư vẫn là các nghĩa vụ riêng biệt. Việc thực thi một bài kiểm tra bản địa đóng băng và kiểm tra phép chiếu được xuất của nó không xác lập tính đúng đắn
cho mọi lần thực thi lúc chạy.

`VerumExternalReplay/AcquisitionScheduling.lean` tách biệt địa chỉ khai báo, các lần mở có trả phí và lượt phục vụ. Phép liệt kê đường chéo của nó đạt tới mọi độ sâu dương hữu hạn
và vòng bằng chứng. Trong phép chiếu hàng đợi tới các danh tính nỗ lực sở hữu ổn định, một mục có `k` tiền nhiệm được chọn trong vòng `k + 1` lượt phục vụ khi các mục mới đến và các nỗ lực
chưa hoàn tất đi vào ở cuối hàng. Chỉ việc mở mới tiêu thụ một lượt nhìn trả phí; một nguồn chưa mở bị hoãn do tài nguyên sẽ nhận lượt nhìn hiện tại khi nó thực sự mở. Từ chối tài nguyên
không cung cấp đánh giá ngữ nghĩa âm tính nào.

Một vòng nguồn cố định giữ nguyên các danh tính chủ sở hữu danh nghĩa ngay cả khi vị trí lưu trữ của chúng thay đổi. Khi mọi chủ sở hữu đã lên lịch vẫn khả dụng, phép chọn trả về chính xác
tiền tố danh sách đóng băng; những người mới đến chờ vòng kế tiếp. Mất một chủ sở hữu sẽ từ chối phép chọn thay vì thay thế hoặc bỏ qua nó.

Tìm kiếm bền bỉ luân phiên một biên không gián đoạn với một con trỏ xem lại (revisit cursor). Các bản sửa đổi hồ sơ thay thế con trỏ xem lại mà không đặt lại lượt đó hay biên. Đối với một
con trỏ có kế nhiệm thành công làm tăng hạng của nó thêm một, `n` khai báo hoàn tất đẩy hạng biên tiến lên ít nhất `floor(n / 2)`, ngay cả khi các bản sửa đổi và tạm dừng xen kẽ nhau.
Một khai báo được tính khi địa chỉ và kế nhiệm của nó được giữ lại: việc mở về sau có thể hết công việc. Thử lại một địa chỉ hiện có, một kế nhiệm bị từ chối và một lượt thăm dò dịch vụ thông thường
không được tính là khai báo mới.

Khi một con trỏ xem lại khả dụng, số đếm là chính xác: bắt đầu bằng một lượt biên cho `ceil(n / 2)` bước tiến biên, trong khi bắt đầu bằng một lượt xem lại cho `floor(n / 2)`. Các bản sửa đổi giữ lại pha;
các lần tạm dừng bảo toàn toàn bộ trạng thái. Tiền đề về tính khả dụng rất quan trọng: khi không có con trỏ xem lại, phương án dự phòng có thể đẩy biên tiến lên ở cả hai lượt. Đây là số đếm các khai báo
đã hoàn tất, không phải cận về số lời gọi hay thời gian thực thi.

Việc áp dụng các cận này đòi hỏi quyền sở hữu được giữ lại, hồ sơ tiếp nhận tương thích, các callback trả về, công việc khả dụng sau khi bắt giữ và định tuyến, cùng công việc nguyên tử đủ hoặc các phần tiếp tục
VM thực tế. Phép chiếu lập lịch không chứng minh rằng các tài nguyên đó sẽ trở nên khả dụng hay các tải trọng tiếp tục được lưu trữ vẫn nguyên vẹn. Việc hoàn tất tiếp nhận của một khai báo cũng đòi hỏi các quan sát
đến thực tế; riêng sự công bằng của CPU không thể hoàn tất việc thu thập. Cận này không xác lập tốc độ thu nạp, lưu giữ vô hạn trong bộ nhớ cố định, hay sự tuân thủ của bộ lập lịch bản địa.
`check_acquisition_scheduling.py` kiểm tra các chứng minh và bác bỏ các khẳng định bị chỉnh sửa về thay thế chủ sở hữu, đặt lại biên, từ chối tài nguyên, giá cả và lưu trữ.

`VerumExternalReplay/FiniteDecoder.lean` chứng minh một giới hạn thực nghiệm cho một biểu diễn cố định trên một nhóm (cohort) có nhãn hữu hạn. Nếu `n[z,y]` đếm các quan sát có giá trị biểu diễn `z` và nhãn `y`,
không bộ giải mã tất định nào của biểu diễn đó có thể gán nhãn đúng nhiều hơn `sum_z max_y n[z,y]` quan sát. Một nhãn đa số được chọn một cách kiến thiết trong mỗi thớ đạt được cận đó. Mọi trạng thái bộ giải mã
hoặc lịch sử dùng để phân biệt các quan sát phải được đưa vào biểu diễn. Các quan sát lặp lại giữ nguyên bội số của chúng; các nhãn xung đột trong một thớ ngăn cản việc giải mã hoàn hảo ngay cả khi bản thân
đầu vào thô đã được giữ lại.

Nếu biểu diễn thô phân tách qua một biểu diễn mịn hơn, mọi bộ giải mã thô có thể được nâng lên biểu diễn mịn hơn, do đó số đếm tốt nhất có thể đạt được của nó không thể giảm. Điều này mô tả các phân biệt khả dụng,
không phải việc một bộ học có thu nạp hay khai thác chúng hay không. Chứng minh đòi hỏi một mã hóa trung thực các lớp bằng nhau thực tế của nhóm và miền nhãn hữu hạn. Nó không chứng nhận một bộ trích xuất bản địa
cũng như không ngoại suy độ chính xác huấn luyện sang các quan sát mới. `test_finite_decoder.py` kiểm tra đồ thị chứng minh kiến thiết và bác bỏ các cận loại bỏ lặp lại, đảo ngược tinh chỉnh, hoặc chuyển giao một kết quả
đặc thù theo nhóm sang dữ liệu chưa thấy.

`VerumExternalReplay/CategoricalPrediction.lean` chứng minh phép dự đoán nửa-số-đếm Dirichlet trên bảng chữ cái hữu hạn chính xác: một nhãn có số đếm `c` có xác suất `(2*c + 1) / (2*total + K)`, trong đó `K` là kích thước
bảng chữ cái cố định. Mỗi quan sát được chấm điểm trước khi số đếm của nó được tăng lên. Các nhãn không xác định bị từ chối. Các chứng minh xác lập xác suất đường đi dương, sự chuẩn hóa trên mọi cây tương lai hữu hạn,
các số đếm độc lập cho từng ngữ cảnh, và sự chuẩn hóa khi ngữ cảnh kế tiếp được chọn từ các quan sát trước đó. Một hậu tố kiểm định (held-out suffix) bắt đầu từ các số đếm huấn luyện được cung cấp; việc hợp thành các mẫu
bảo toàn mọi thừa số và số đếm mà không đặt lại bộ dự báo.

`VerumExternalReplay/CommonWindow.lean` tách biệt việc tái đánh giá mô tả khỏi sự tiếp nhận.
Trong mỗi ngữ cảnh chung, cả hai phân hoạch đều sử dụng cùng một bảng chữ cái đã khai báo,
bao gồm cả các kết quả vắng mặt trong cửa sổ quan sát. Tập ô, số đếm giữ lại và bộ chọn
của chúng có thể khác nhau. Việc chọn ngữ cảnh sử dụng tiền tố đứng trước kết quả kế tiếp.
Mô hình chứng minh rằng cả hai phân hoạch đều chấp nhận chính xác cùng các từ hữu hạn và
mỗi phân bố đều có tổng bằng một trên toàn bộ không gian từ đó. Các nhãn không xác định bị
từ chối; phần hỗ trợ không được mở rộng từ các kết quả đang được chấm điểm. Việc cố định
khai báo trước khi tiếp nhận vẫn là một nghĩa vụ nguồn.

Đối với xác suất con `q_old`, `q_new` và một tham chiếu dương dùng chung `p`, tỉ số
`(q_new / p) / (q_old / p)` bằng `q_new / q_old`. Đứa con cũ cũng phải có xác suất dương.
Phép so sánh giữ nguyên khối lượng tên gốc và lượt nhìn trả phí: tỉ số có trọng số của nó là
`(q_new * mass_new) / (q_old * mass_old)`. Các phân số tương đương chưa rút gọn đều được
chấp nhận. Bộ kiểm tra nghĩa vụ của mô hình đòi hỏi cùng danh tính cửa sổ được giữ lại,
phần hỗ trợ có thứ tự và giá trị tham chiếu; các hàng bằng nhau trong các cửa sổ thuộc sở hữu
riêng biệt không thỏa mãn yêu cầu danh tính đó. Phép bằng nhau con trỏ bản địa phụ thuộc vào
quá trình tạo bất biến để xác lập các thuộc tính khác. Các quy luật này không phát lại một
cài đặt ngoại lai cũng không xác lập một đảm bảo tiếp nhận thống kê. Một điểm số thay thế
mang tính mô tả không thể tạo ra bằng chứng mới hay thẩm quyền cài đặt.

`check_common_window_export.py` phát lại các xác suất KT cha và cả hai KT con từ các giá trị
đọc bản địa được xuất và phần hỗ trợ chung đã khai báo. Nó kiểm tra các tỉ số nén được xuất
và sự triệt tiêu tham chiếu dùng chung. Mỗi ngữ cảnh giữ nguyên bảng chữ cái riêng của nó,
bao gồm cả các nhãn chưa quan sát. Các trường giá gốc phải khớp với các thừa số tên và lượt nhìn
đã khai báo của chúng; một cấp phát dùng một lần không tạo ra một lượt nhìn trả phí.

Lần phát lại này lấy các giá trị đọc và quan sát chủ sở hữu dùng chung làm đầu vào. Các mô tả
gỡ lỗi chương trình và siêu dữ liệu truy vấn không chứng minh được thực thi VM hay truy cập nhân quả.
Bản xuất không phơi bày giai đoạn so sánh có trọng số giá bản địa, nên sự tương ứng của nó vẫn
là một nghĩa vụ riêng biệt. Điểm số khớp nhau không xác lập rằng phần hỗ trợ đã được khai báo trước
các kết quả, cũng không cấp phép tiếp nhận thống kê.

`VerumExternalReplay/CausalCoding.lean` cung cấp một nhân dự đoán nhị phân mà xác suất của nó
phụ thuộc vào trạng thái được giữ lại trước khi mỗi bit được quan sát. Toàn bộ không gian từ hữu hạn
được chuẩn hóa từ mọi trạng thái ban đầu. Việc chấm điểm tiếp tục bảo toàn trạng thái đã huấn luyện
và mọi thừa số xác suất. Một mặt nạ XOR phần dư được cố định trước phần thân sẽ bảo toàn độ dài của nó
và hoán vị không gian này, kể cả khi mặt nạ ngắn hơn hoặc dài hơn phần thân. Việc chọn mặt nạ hoặc
trạng thái ban đầu từ chính phần thân đang được chấm điểm không thỏa mãn hợp đồng này.

`VerumExternalReplay/BinaryPrediction.lean` thể hiện hóa nhân đó bằng bộ dự đoán nửa-số-đếm
phân loại hiện có. Định lý tương ứng của nó đồng nhất cả hợp lý đường đi chính xác lẫn các số đếm
cuối cùng được giữ lại với phép chấm điểm phân loại. Mọi phần thân bit hữu hạn đều có khối lượng dương.
Thư viện phân số chính xác cũng chứng minh sự triệt tiêu một thừa số dương chung trong một tỉ số hợp lý,
do đó các thừa số độ dài giống nhau có thể được triệt tiêu khỏi cả hai điểm số mà không làm thay đổi tỉ số.

`VerumExternalReplay/KTMerge.lean` so sánh hai từ nhị phân được khởi tạo riêng biệt với phép ghép nối
của chúng dưới cùng một bộ dự đoán KT chính xác. Với hai từ gồm mười sáu số không, tỉ số gộp là
`315208830571481 / 62142696120150 > 3`; với mười sáu số không theo sau bởi mười sáu số một, tỉ số là
`1 / 601080390 < 1`. Do đó một trọng số đặt tên cố định bằng `1/3` cho phép mua cặp đầu tiên và từ chối
cặp thứ hai. Sự bằng nhau tại mức giá không mang lại lợi ích nào. Cả hai cặp từ đều có xác suất dương
dưới cùng một nguồn IID công bằng, nên một quy luật nguồn dùng chung không ép buộc số đếm mẫu khớp nhau
hay một phép gộp sinh lời.

Đây là các xác suất từ có thứ tự, không phải xác suất sự kiện đếm với các thừa số đa thức. Các chứng minh
đồng nhất các phân số với phép chấm điểm tuần tự; chúng không suy ra một thời điểm mua phổ quát, sự bất khả
thi của việc học nhị phân, đảm bảo lựa chọn thích nghi, hay hối tiếc hữu hạn độc lập nguồn từ một xấp xỉ
tiệm cận. Kiểm toán tiên đề Lean chỉ cho phép các phụ thuộc ngoại diên mệnh đề và tính đúng đắn thương được
kế thừa. Việc kiểm tra các bất đẳng thức số nguyên tương ứng bằng các chiến thuật định lý của Verum là một
kiểm tra riêng biệt: siêu dữ liệu giải tỏa chiến thuật không phải là một chứng chỉ nhân có thể phát lại bản địa.

`VerumExternalReplay/PositionPrediction.lean` mô hình hóa các ô bộ đếm độc lập được chọn theo các khóa chính xác.
Nó chứng minh rằng việc chấm điểm một phần thân đối chiếu với các bộ đếm đóng băng khớp với phép chấm điểm gia tăng
khi lịch trình vị trí là đơn ánh. Điều kiện này rất quan trọng: việc tái sử dụng một ô bên trong phần thân làm
thay đổi các xác suất về sau. Bộ dự đoán phần dư sử dụng toàn bộ các byte ngữ cảnh và vị trí bit làm khóa của nó;
tham chiếu thô chỉ sử dụng vị trí bit.

`VerumExternalReplay/ResidualPrediction.lean` phát lại các hàng byte đã hoàn tất theo thứ tự bit-có-ý-nghĩa-thấp-nhất,
bảo toàn cả hai ngân hàng bộ đếm và tỉ số chính xác xuyên suốt huấn luyện, đánh giá mới và tiếp tục trực tiếp.
Bộ chuyển đổi xuất bản địa nghiêm ngặt của nó kiểm tra mọi biên được cung cấp, bao gồm tất cả các khóa và số đếm
được cấp phát, và tiêu thụ toàn bộ luồng. Các chứng nhân chuyển đổi trung gian là các gợi ý tính toán không tin cậy:
Lean chứng minh từng chuyển đổi trước khi tái sử dụng nó trong định lý toàn luồng. Bộ kiểm tra kiểm toán các tiên đề
định lý và ràng buộc danh tính bản xuất, mô hình và trình tạo với một ảnh chụp phát lại bất biến.

Điều này xác lập sự tương ứng cho bằng chứng hàng-đã-hoàn-tất được cung cấp. Nó không chứng minh thực thi VM bản địa,
tính nhân quả vật lý tiền-quan-sát, hành vi giao dịch bộ phận, từ chối tràn số hay đảm bảo dừng thống kê. Những điều đó
đòi hỏi bằng chứng cài đặt riêng và các giả định tường minh.

`VerumExternalReplay/FiniteWire.lean` kết hợp nhân đó với một quy luật độ dài chuẩn tắc (proper length law). Quy luật
bảo toàn khối lượng tại mọi lát cắt hữu hạn và chứng minh rằng khối lượng còn lại trở nên nhỏ hơn mọi dung sai hữu tỷ dương.
Riêng sự bảo toàn là không đủ: một phân bố có thể để lại khối lượng dương trên các phần thân vô hạn. Quy luật hình học
cụ thể gán cho độ dài `n` khối lượng `2^-(n+1)` và chứng minh phần đuôi của nó triệt tiêu. Một độ rộng đơn vị cố định hỗ trợ
độ dài bit hoặc byte; việc chấm điểm suy dẫn độ dài từ toàn bộ phần thân và từ chối các đơn vị không đầy đủ.

`VerumExternalReplay/AdaptiveLength.lean` mở rộng quy luật chuẩn tắc này với một biểu đồ tần suất dùng chung của các
độ dài byte đã hoàn tất. Với số đếm `C(n)` và tổng `N = sum C(n)`, độ dài kế tiếp có xác suất `(C(n) + 2^-(n+1)) / (N+1)`.
Một tiền tố gồm `m` byte sử dụng phần đuôi bao gồm `(sum(n >= m) C(n) + 2^-m) / (N+1)`. Các chứng minh xác lập bảo toàn
chính xác, phần đuôi triệt tiêu, phần hỗ trợ dương cho các độ dài chưa thấy, và tăng một số đếm cho mỗi hàng đã hoàn tất,
kể cả các hàng rỗng. Việc dùng chung thừa số dương này giữa ứng viên và tham chiếu bảo toàn chính xác tỉ số hợp lý của chúng;
nó vẫn làm thay đổi các xác suất tuyệt đối của chúng.

`VerumExternalReplay/AdaptiveResidual.lean` hợp thành ngân hàng độ dài đã học với các bộ dự đoán theo vị trí được giữ lại.
Phân hoạch tiền tố của nó bao gồm việc dừng tại độ dài byte hiện tại và tất cả 256 byte kế tiếp khả dĩ. Điều này đòi hỏi
một nhân nhân quả chung, trạng thái giữ lại và mặt nạ cố định xuyên suốt các độ dài cuối cùng; việc chuẩn hóa riêng tại từng
độ dài không kéo theo tính nhất quán đó. Bộ chuyển đổi hàng-đã-hoàn-tất kiểm tra biểu đồ tần suất đã học đối chiếu với mọi
biên được cung cấp. Các bộ chuyển đổi truy vấn và ranh giới bản địa riêng biệt kiểm tra các xác suất ứng viên và tham chiếu
chính xác, các dự báo được giữ lại, các ngân hàng hàng-bộ-phận riêng tư, và các kết quả từ chối cùng công bố được quan sát
đối chiếu với các bản ghi đóng băng. Các lịch sử lặp lại tái sử dụng các chứng minh chuyển đổi được nhân kiểm tra; mỗi dự báo
và truy vấn được cung cấp vẫn có khẳng định được kiểm tra riêng của nó. Các lần phát lại hữu hạn này không chứng minh mọi
lần thực thi bản địa, thất bại bộ cấp phát, nhánh tràn số hay sự kiện lấy mẫu vật lý.

`VerumExternalReplay/AtomicPublication.lean` mô hình hóa một công bố sở hữu cả một phiên bản sửa đổi bộ quan sát lẫn một
ngân hàng đã học bất biến. Việc tiếp nhận đòi hỏi chính xác lát cắt đọc và các danh tính ngân hàng trước đó. Một cập nhật
đã kiểm tra cũng chứng minh rằng chuyển đổi đã chuẩn bị của nó thuộc về lần đọc đó; bất biến hàm tạo riêng tư này biện minh
cho commit bộ quan sát bên dưới. Các từ chối ngoại lai và cũ kỹ giữ nguyên cả hai thành phần đã công bố và trả về cùng một
cập nhật. Do đó việc chuyển giao bị từ chối sang một anh em sẽ bảo toàn thẩm quyền của cập nhật tại chủ sở hữu gốc của nó.

`VerumExternalReplay/PredictiveReplay.lean` hợp thành các thao tác đọc tiền-sự-kiện, cập nhật VM và học đích-hoàn-chỉnh.
Việc phát lại một phần đuôi được giữ lại theo từng mảnh cho cùng kết quả như phát lại toàn bộ cùng lúc. Mọi hàng đã hoàn tất
đều thêm một mẫu và một quan sát độ dài, bao gồm cả một đích rỗng. Do đó chỉ tiến triển VM không thể tạo ra biên đã học nhất
quán cho một phần đuôi khác rỗng. `VerumExternalReplay/ResidualContinuation.lean` kết nối việc chấm điểm bit gia tăng với
phép toán toàn-hàng này. Một bước kết thúc hàng riêng biệt sẽ công bố mẫu, tổng bit và quan sát độ dài; chỉ xử lý bit cuối
cùng là chưa đủ. Các bước chấm điểm nguyên tử bị từ chối giữ nguyên toàn bộ con trỏ riêng tư, và các lần tạm dừng tùy ý
bảo toàn kết quả đã hoàn tất mà không đếm hàng đó hai lần.

`verification/external/lean/check_predictive_transactions.py` kết nối các quy luật này với một luồng sự kiện bản địa đóng băng
hoàn chỉnh. Nó kiểm tra các danh tính lát cắt, đầu vào, điểm số và mô hình được giữ lại; đánh giá các chương trình đọc và cập nhật
được xuất; và so sánh mọi trạng thái bộ chấm điểm bộ phận được quan sát với một tiền tố đã kiểm tra của mô hình gia tăng. Việc tiếp nhận
commit được suy dẫn từ các danh tính lát cắt và điểm số thực tế. Các từ chối phải giữ nguyên cả hai thành phần đã công bố và trả về
cùng một cập nhật. Các danh tính phiên bản sửa đổi, điểm số và mô hình mới không thể tái sử dụng các cấp phát được giữ lại trước đó,
ngay cả khi tải trọng của chúng khớp nhau. Các dự báo đóng băng giữ nguyên số đếm mô hình gốc của chúng qua các commit về sau. Các chứng minh
tiền tố dùng chung được kiểm tra trước khi tái sử dụng, và mỗi quan sát được cung cấp giữ lại nghĩa vụ riêng của nó.

Các biên điểm số ban đầu và các mã hóa callback được khai báo tường minh là các tiền đề đầu vào cho lần phát lại giao dịch này.
Một lời gọi chuẩn bị VM có thể đạt được tiến triển trước một lần từ chối tài nguyên về sau; quy luật con trỏ không đổi áp dụng cho một bước
chấm điểm nguyên tử bị từ chối. Các khung VM nội bộ và phân loại lỗi bản địa cần bằng chứng tiếp tục riêng biệt. Các quan sát hữu hạn này
không xác lập hành vi tràn số bản địa phổ quát, bộ cấp phát, nhiễm độc hay tính nhân quả vật lý.

Khả năng biểu đạt (expressiveness) là một nghĩa vụ tách biệt với quyền sở hữu, chuẩn hóa và phát lại thành công. `AcquiredBytes` mô hình hóa
một ngôn ngữ nguyên thủy bộ quan sát đã thu nạp mà các phép toán của nó bảo toàn các lá chuỗi byte hiện có. Một đầu ra thành công chỉ có thể
chứa các chuỗi byte từ đầu vào của nó, lịch sử được giữ lại hoặc các literal chương trình hữu hạn. Việc đánh chỉ mục byte tạo ra một số;
ghép cặp, lựa chọn và trích xuất cảm giác không xây dựng một chuỗi byte mới. Chứng minh nâng bất biến này qua ngữ nghĩa chương trình định kiểu
hiện có và mã hữu hạn có lời gọi lồng nhau. Một bộ giải mã `(Bytes context, Bytes mask)` chính xác giữ nguyên cùng ràng buộc đó.

Mô hình chứng minh một phép biến đổi phụ thuộc đầu vào mang tính phân tách: việc nối thêm một byte vào đầu vào không thể được cài đặt cho
mọi đầu vào hữu hạn bởi bất kỳ chương trình cũ cố định nào. Lập luận tổng quát tính đến các literal hữu hạn của nó; trường hợp không có literal
đã có sẵn một phản ví dụ một byte. Kết quả đầu vào không chặn không giả định rằng một máy bản địa có tài nguyên vô hạn. Mã nguồn Rust được ghim
có một sự tương ứng đã được rà soát với mô hình nguyên thủy; cuộc rà soát này không phải là một bản dịch được kiểm tra bằng máy của ngữ nghĩa Rust.

`ProgramProperties` cung cấp một hợp đồng mở rộng tổng quát: các chương trình cũ được nhúng phải bảo toàn ngữ nghĩa bộ phận chính xác của chúng,
trong khi khả năng biểu đạt bổ sung nghiêm ngặt đòi hỏi một hành vi mà không chương trình cũ nào có thể thực hiện. Các hàm tạo chuỗi tổng quát
thể hiện hóa hợp đồng này như một ví dụ mô hình. Đây không phải là tuyên bố rằng tự thân các hàm tạo đó cung cấp tính phổ quát. Lặp cấu trúc,
các phần tiếp tục được giữ lại, mô phỏng ngữ nghĩa của các kiến trúc khác, thu nạp và chi phí tính toán đòi hỏi các chứng minh xa hơn. Các callback
giải mã ngoại vi tùy ý và toàn bộ VM nằm ngoài mô hình nguyên thủy bảo toàn byte.

`ConditionalExpressiveness` tách biệt một mô hình xác suất đã chuẩn hóa khỏi lớp các phụ thuộc mà nó có thể biểu đạt. Khi mô hình, ngữ cảnh,
mặt nạ và độ dài cố định, các thừa số theo vị trí độc lập tuân theo `P(00) × P(11) = P(01) × P(10)`. Các thừa số độ dài chung và bit còn lại
bảo toàn đẳng thức này. Quy luật dương nghiêm ngặt với xác suất đường chéo `3/8` và ngoài đường chéo `1/8` vi phạm đẳng thức đó, mặc dù đã được
chuẩn hóa. Điều này cô lập một giới hạn về tính độc lập thay vì một vấn đề làm mịn khối lượng bằng không.

Mô hình nhân-nhân-quả (causal-kernel) hiện có có thể giữ lại tiền tố đích và thực hiện hóa quy luật tương quan đó. Các mô hình theo vị trí nhúng
chính xác, và một định lý vận chuyển tổng quát đòi hỏi cả sự thống nhất xác suất lẫn bảo toàn các chuyển đổi trạng thái tương lai. Đây là các kết quả
về khả năng biểu đạt ngữ nghĩa. Chúng không chứng minh sự thu nạp, hiệu quả tính toán hay tương ứng cài đặt bản địa, và không áp đặt giới hạn nào như
vậy lên các mô hình hỗn hợp hay các họ mô hình khác. Các chứng minh chuẩn hóa và quyền sở hữu của mô hình theo vị trí bản địa vẫn giữ nguyên hiệu lực.

`check_expressiveness_export.py` kiểm tra các chứng nhân phân tách bản địa đóng băng. Nó phát lại các hàng huấn luyện hoàn chỉnh, dự báo, khối lượng
điểm chính xác và sự kiện điều kiện hóa đã khai báo. Nó cũng đánh giá một chương trình cập nhật tiền-sự-kiện kiểu cũ trên các thứ tự kết quả đối lập,
so sánh các giá trị VM kết quả, toàn bộ các ngân hàng đã học, các byte đích được trả về và các danh tính danh nghĩa được quan sát. Lần phát lại sử dụng
phép nhúng chính xác vào hợp đồng phụ thuộc kết quả. Các danh tính mã nguồn, tệp nhị phân và nhật ký được ghi lại gắn kết dữ liệu được cung cấp; các đối
chứng nghiêm ngặt bác bỏ chương trình, quyền sở hữu và xác suất bị chỉnh sửa. Đây là các quan sát hữu hạn với một tiền đề ngân hàng hạt giống và callback
tường minh, không phải một lần phát lại vòng đời nhân quả mới hơn hay một chứng minh thực thi bản địa tùy ý.

`FrozenTraining` tách biệt các tham số được giữ lại bởi một dự báo khỏi đường đi nhân quả đang tiến triển và độ lệch huấn luyện đang chờ xử lý của nó.
Đường đi có thể phụ thuộc vào các bit đích trước đó; việc chấm điểm luôn đọc ngân hàng tham số gốc. Các lần ghé thăm lặp lại tới cùng một ô thống kê
tích lũy đầy đủ bội số của chúng. Hàng hoàn chỉnh công bố độ lệch đó một lần. Việc chia khối và các bước chấm điểm bị từ chối bảo toàn kết quả cuối cùng,
và một hàng bộ phận không thể trả về một ngân hàng đã hoàn tất.

Sự phân biệt này quan trọng khi các khóa bị trùng tên (alias). Bắt đầu với một ô KT nhị phân rỗng, hai bit không có hợp lý đóng băng là `1/4`. Thay vào đó,
việc cập nhật ô đó giữa các bit sẽ tạo ra `3/8`: một hợp đồng dự báo khác. Mô hình tổng quát chứng minh sự bằng nhau với dự báo đóng băng đã khai báo mà
không đòi hỏi các khóa phân biệt, và giữ lại định lý chuẩn hóa phần thân hữu hạn.

`StoppedProcess` mở rộng dự đoán nhân quả sang các khối hoàn chỉnh với một lựa chọn STOP tại mỗi ranh giới. Một xác suất điểm bao gồm STOP cuối cùng của nó;
một hình trụ tiền tố (prefix cylinder) bỏ qua nó. Mọi lát cắt hữu hạn các phần tiếp tục khả dĩ, cùng với phần đuôi còn lại của nó, đều bằng chính hình trụ đó.
Giao diện chấm điểm từ chối các khối bộ phận hoặc quá cỡ. Một cận tiếp tục đồng đều cung cấp một phần đuôi hình học và một điểm cắt hữu hạn tường minh cho mọi
dung sai lỗi dương, chứng minh rằng không còn khối lượng nào trên các đầu ra vô hạn. Riêng các xác suất dừng dương tại các tiền tố đơn lẻ không cung cấp đảm bảo này.

`ContextualStop` thể hiện hóa mô hình này với các ô KT cho STOP và BIT tách biệt. Một bộ chọn toàn phần nhận loại quyết định và các bit thô đã lộ theo thứ tự
mới-nhất-trước. Nó chọn một ngữ cảnh và phép đảo kết quả tùy chọn; việc chấm điểm đọc một ngân hàng đóng băng xuyên suốt cả hàng. Các kết quả huấn luyện chuẩn tắc
bảo toàn phép đảo và mọi lần ghé thăm ô lặp lại, bao gồm cả STOP cuối cùng. Nếu mỗi số đếm STOP đóng băng tối đa là `C`, mỗi kết quả có xác suất ít nhất
`1 / (4*C + 2)`, đồng đều trên các tiền tố. Điều này xác lập sự kết thúc chuẩn tắc mà không đòi hỏi các khóa ngữ cảnh phân biệt. Các số đếm có độ rộng cố định bản địa
đòi hỏi số học rộng hơn trước khi tổng của chúng được nhân đôi.

Đây là các quy luật mô hình chính xác. Sự tương ứng vẫn đòi hỏi bộ chọn thực tế, thứ tự bit trên dây, số học bộ đếm, các lần tạm dừng được giữ lại và công bố
toàn-hàng phải khớp với chúng. Một bộ chọn không xác định là một sự từ chối, và sự cạn kiệt tài nguyên giữ lại công việc đang chờ; không cái nào có thể được diễn giải
lại thành một kết quả có xác suất bằng không. Mô hình theo vị trí bản địa vẫn là một hợp đồng được hỗ trợ riêng biệt.

Bộ chuyển đổi xuất theo ngữ cảnh đóng băng kiểm tra mọi nỗ lực bản địa được cung cấp cho fixture bộ chọn đã khai báo của nó: thứ tự tiền tố thô, ngữ cảnh và phép đảo
được chọn, từ chối công việc, ngân hàng đóng băng và dàn dựng (staged), xác suất điểm và tham chiếu chính xác, và bước công bố hàng-đã-hoàn-tất riêng biệt. So sánh
ngân hàng thưa bao phủ cả các khóa được cung cấp lẫn kỳ vọng; một phép so sánh hỗ trợ có kiểm tra chứng minh sự thống nhất số đếm tại mọi khóa. Các lần ghé thăm lặp lại
giữ nguyên đầy đủ bội số của chúng. `verification/external/lean/check_contextual_rows_export.py` gắn kết việc phát lại với danh tính mã nguồn và tạo phẩm đóng băng.
Kiểm tra phép chiếu hữu hạn này không xác lập tính toàn phần của bộ chọn đã thu nạp tùy ý, tinh chỉnh Branch/Fold bản địa, hành vi bộ cấp phát hay quyền sở hữu con trỏ.

`PartialPrediction` cung cấp một hợp đồng riêng cho các bộ chọn bộ phận. Mỗi quyết định được giải quyết có một cặp trọng số đã chuẩn hóa; các lựa chọn bị từ chối và
đang chờ giữ lại kết quả tường minh và khối lượng đi vào của chúng. Một dấu vết hoàn chỉnh thành công có giá trị bằng chính xác tích các thừa số đã giải quyết của nó.
Mọi lát cắt hữu hạn đều bảo toàn tổng khối lượng qua các lá hoàn tất, bị từ chối và đang chờ, trong khi phần hoàn tất tối đa bằng một. Mọi dấu vết hữu hạn thành công đều
xuất hiện trong tất cả các lát cắt đủ sâu, nên cận này không bỏ sót các thành công khó khăn.

Do đó một tích tiền tố xác định sẽ chặn khối lượng của các phần tiếp tục hữu hạn thành công. Sự bằng nhau đòi hỏi các chứng minh tính toàn phần và phần đuôi triệt tiêu
bổ sung. Lựa chọn không xác định vẫn là một từ chối định kiểu, tạm dừng tài nguyên vẫn ở trạng thái đang chờ, và việc làm cạn kiệt chân trời chứng minh bảo toàn khối lượng
chưa được giải quyết. Giao diện STOP/BIT bộ phận sử dụng cùng một giao thức khối và tiếp nhận mô hình dừng toàn phần như một trường hợp đặc biệt. Sự tương ứng bản địa và
tính toàn phần của bộ chọn vẫn đòi hỏi bằng chứng riêng của chúng.

`OutcomeTransitions` cung cấp cho thực thi trực tiếp và phát lại lịch sử một hợp đồng hàng-đã-hoàn-tất duy nhất. Dự đoán đi trước kết quả; chính kết quả đã bắt giữ đó
dẫn động cả chuyển đổi trạng thái lẫn việc học. Một bắt giữ từ một lần điều phối giữ lại khác sẽ bị từ chối. Các cập nhật cũ nhúng vào bằng cách bỏ qua kết quả, điều này chứng minh
giới hạn của chúng: các lịch sử tiền-sự-kiện bằng nhau cho các kết quả VM bằng nhau bất kể thứ tự kết quả. Mô hình hợp thành với huấn luyện hàng-đóng-băng và bộ bảo vệ công bố danh nghĩa
hiện có. Giải mã trạng thái và ngân hàng vẫn là các tiền đề tường minh.

Một cài đặt phải lưu giữ các kết quả hoàn tất thực tế một cách độc lập với việc chọn mẫu huấn luyện, bảo toàn thứ tự và quyền sở hữu điều phối của chúng, và sử dụng cùng một
ngữ nghĩa cập nhật trong quá trình thu nạp, cài đặt và thực thi trực tiếp. Riêng việc so sánh điểm neo (anchor) không xác lập một bắt giữ vật lý đến từ đâu. Các mô hình này đặc tả
các nghĩa vụ tương ứng; chúng không chứng nhận mọi đường đi bản địa hay thay thế việc phát lại gắn nguồn.

`CausalJournal` tách biệt một sự kiện vật lý đã hoàn tất khỏi tính khả dụng của các byte đích của nó. Việc ràng buộc kiểm tra một nhật ký hoàn chỉnh và chính xác điểm neo phiên bản
sửa đổi được giữ lại. Điều phối đóng nhật ký đó cho tới khi hoàn tất; một hành động ngoại lai hoặc bàn giao không quan sát được sẽ trả về lời gọi được giữ lại. Công bố thành công bảo toàn
lịch sử trước đó, điền vào khe đã đặt chỗ và lưu giữ kết quả thực tế. Một hành động đã biết không có byte cảm biến có thể được ghi lại, trong khi đích của nó vẫn không khả dụng. Xác nhận
kiểu cũ không mang kết quả nào và không thể được coi là phát lại nhân quả hoàn chỉnh. Phép chiếu bắt giữ khớp với ngữ nghĩa đích hiện có và bỏ qua các byte khởi động lại. Danh tính điểm neo
và khe bản địa, độ trung thực callback và hành vi con trỏ nội bộ đòi hỏi bằng chứng tương ứng riêng biệt.

`check_physical_causal_export.py` kiểm tra các đặt chỗ vật lý đóng băng, thất bại hành động có cấu trúc, các byte đích chính xác và các quan sát công bố nhật ký hoàn chỉnh. Việc phát lại
kiểm tra mọi liên kết (conjunct) của bộ bảo vệ quyền sở hữu được xuất, tính mới của khe đặt chỗ, các từ chối được giữ lại, thứ tự hoàn tất độc lập và bảo toàn đầu vào kiểu cũ. Các báo cáo
phân biệt `captured_publications`, vốn lưu giữ các kết quả hoàn tất, với `legacy_publications`, vốn ghi lại sự kiện không có kết quả. Quá trình chuẩn bị được kiểm tra về tính liên tục tầng ngoài,
quyền sở hữu đã công bố không đổi và cận ngân sách công việc. Các so sánh con trỏ và gốc bản địa vẫn là các quan sát thực thi được cung cấp; con trỏ cây nội bộ, hành vi bộ cấp phát và chân lý
bộ chuyển đổi vật lý nằm ngoài chứng minh này.

`CausalObservation` kết nối hợp đồng hàng-đã-hoàn-tất với một callback vô hướng bản địa đã khai báo: giải mã chính xác kết quả tám byte little-endian, nối nó vào cuối các đầu vào tiền-sự-kiện
được giữ lại, và bảo toàn định danh giao diện của chúng. Độ rộng sai và các byte ngoài miền bị từ chối. Thao tác đọc vẫn sử dụng truy vấn tiền-kết-quả; thao tác cập nhật chạy chương trình đã thu nạp
được xuất trên các đầu vào đã hoàn tất.

`AcquiredCausalObservation` mở rộng hợp đồng đó sang các sự kiện có cấu trúc, truy vấn, dấu vết và các byte kết quả chính xác. Cả hai bộ chuyển đổi đều sử dụng cùng một quy luật hoàn tất đầu vào:
nối thêm một giá trị đã giải mã trong khi bảo toàn giao diện và toàn bộ tiền tố đầu vào. Bộ giải mã byte có một phép khứ hồi (round trip) đã chứng minh và không thể trùng tên các dây được chấp nhận
phân biệt. Việc tiếp nhận hàng bên nhận so sánh đầy đủ nguồn, truy vấn và ngữ cảnh tiền-sự-kiện, bao gồm dữ liệu cảm giác, tư thế (pose) và hành động. Một kiểm tra nhật ký riêng biệt đòi hỏi cùng
đầu vào tiền-sự-kiện và dây kết quả hoàn chỉnh. Đây là các quy luật mô hình; bộ chuyển đổi bản địa vẫn phải cung cấp các hàng được so sánh và các quan sát công bố để xác lập tương ứng cài đặt.

`check_causal_snapshot.py` phát lại toàn bộ lịch sử được xuất, bao gồm các quan sát trước mỗi thao tác đọc được đánh giá, và kiểm tra việc cài đặt đối chiếu với lịch sử được giữ lại. Các ngân hàng
huấn luyện và đánh giá mới, các nhánh thứ tự kết quả, đầu vào cập nhật đã hoàn tất, các thao tác đọc cuối cùng, dự báo và công bố danh nghĩa được kiểm tra cùng nhau. Các đối chứng nghiêm ngặt bác bỏ
lịch sử, trạng thái, đầu vào kết quả, giá trị ngân hàng giả mạo và các phiên bản sửa đổi bị tái sử dụng. Danh tính mã nguồn và biên nhận bản địa được lưu giữ cùng với bản xuất đóng băng. Điều này xác lập
sự tương ứng cho các ảnh chụp được xuất. Độ trung thực bắt giữ bản địa, thẩm quyền nhật ký vật lý, danh tính con trỏ giao diện, tiếp nhận thu nạp và các phần tiếp tục VM nội bộ vẫn nằm ngoài bằng chứng đó;
ngữ nghĩa callback vô hướng và liên kết từ bản xuất sang chương trình là các tiền đề tường minh.

Tuần tự hóa định kiểu không mất mát là một nghĩa vụ riêng biệt. Phép khứ hồi của bộ giải mã chứng minh tính đơn ánh, và việc mã hóa lại xác định ảnh chuẩn tắc, loại trừ các bí danh được chấp nhận.
Việc giới hạn xác suất dây vào ảnh đó cho tổng khối lượng tối đa bằng một. Nó được chuẩn hóa tại một độ dài được chọn chính xác khi và chỉ khi khối lượng bị bỏ qua bằng không; XOR không gỡ bỏ điều kiện này.
Các mô hình khả thi này xác lập kế toán khối lượng, mà không xác lập một biểu diễn đã học, tương ứng bộ chấm điểm bản địa, sự thống trị của mô hình rỗng (null-model dominance) hay một cận thống kê chân trời vô hạn.

### Cực đại KT với số đếm cố định {#fixed-count-kt-maximum}

Các chứng chỉ chứng minh bản địa xác lập cực đại KT chính xác khi toàn bộ biểu đồ tần suất theo từng kết quả được cố định. Đối với kích thước bảng chữ cái đã khai báo `K > 0`, định nghĩa
`R(a,n) = product(i < n, a + 2*i)`. Một ô có các số đếm `n_y` có hợp lý `product_y R(1,n_y) / R(K,sum_y n_y)`. Trong mọi phân hoạch hữu hạn bảo toàn từng số đếm kết quả, giá trị cực đại là
`product_y (R(1,n_y) / R(K,n_y))`.

Chứng minh xây dựng một phân hoạch đạt được giá trị này: một ô thuần túy cho mỗi kết quả, bao gồm cả các tọa độ có số đếm bằng không. Nó suy dẫn tính dương, tách, gộp, bảo toàn toàn bộ biểu đồ tần suất,
xóa ô bằng không và phép chia cho hợp lý cha thực nghiệm cố định. Một quy luật dải thừa số riêng biệt liên hệ phép duyệt bộ đếm theo nhóm bắt đầu tại không với cùng tích tăng dần đó. Tổng số đếm bằng nhau
hoặc số lượng các kết quả quan sát được không thể thay thế cho toàn bộ biểu đồ tần suất hay bảng chữ cái đã khai báo.

Các [chứng chỉ số học kiến thiết](https://github.com/verum-lang/verum/blob/main/verification/certificates/generate_fixed_kt.py)
sử dụng quy nạp và phép khử đồng nhất thức. Cả hai thuật toán kiểm tra bản địa đều xác minh các hạng tử chứng minh của chúng; phát lại Lean độc lập kiểm tra chính xác các hạng tử đó với danh sách tiên đề rỗng.
Trình tạo chia sẻ các bổ đề đã kiểm tra qua các phép áp dụng thông thường và các tích cân bằng, tránh mở rộng lặp lại mà không làm phình to nhân tin cậy. Đây là các chứng chỉ khả chuyển, không phải các chiến thuật
ngôn ngữ nguồn bổ sung.

Bản [phát lại bộ chấm điểm đóng băng](https://github.com/verum-lang/verum/blob/main/verification/external/lean/check_fixed_kt_export.py)
tái dựng các số đếm từ các tọa độ ngữ cảnh, ô và kết quả có thứ tự, sau đó kiểm tra các phân số KT và hợp lý cha chính xác cùng đường bao trong Lean. Các phép so sánh phân số đòi hỏi tử số và mẫu số dương.
Lần phát lại gắn kết danh tính bản xuất, mô hình đã bắt giữ, trình tạo và bộ kiểm tra, và đòi hỏi một danh sách ứng viên được cố định độc lập. Đây là sự tương ứng bản xuất hữu hạn; bản dịch Rust, các quy luật
`Clone`/`Ord` tổng quát, tính đúng đắn cài đặt BigUint và quyền sở hữu vật lý vẫn là các nghĩa vụ riêng biệt. Cận này mang tính chẩn đoán: nó không cấp phép cho một bộ dự báo, tiếp nhận, tỉa bớt hay định giá lại.

### Dung lượng mù kết quả {#outcome-blind-capacity}

`VerumExternalReplay/RefinementCapacity.lean` chứng minh một cận trên sắc nét hữu hạn cho hợp lý KT con chia cho hợp lý cực đại thực nghiệm của cha. Đối với một kích thước bảng chữ cái dương cố định `K` và `n` quan sát,
đặt `q = n / K` và `r = n % K`, sử dụng phép chia nguyên. Với giai thừa tăng `(a)_m` và `w(K,m) = (1/2)_m / ((K/2)_m * m^m)`, cận là `G(K,n) = n^n * w(K,q)^(K-r) * w(K,q+1)^r`, với `0^0 = 1`.
Chứng minh bao phủ mọi phân hoạch tinh chỉnh hữu hạn có độ rộng `K` và xây dựng một phân hoạch đạt dấu bằng: các tổng nhãn cân bằng được tách thành các con thuần nhãn. Các ngữ cảnh rỗng đóng góp một; các cận nhân với nhau qua các ngữ cảnh.

`VerumExternalReplay/CapacityRecurrence.lean` chứng minh phép cập nhật một quan sát chính xác, bao gồm cả tràn thương số. Cận này không đơn điệu theo số đếm mẫu: chẳng hạn, `G(8,1) = 1/8` nhưng `G(8,2) = 1/16`.
Nó có thể loại trừ một ngưỡng tại một tiền tố cụ thể; nó không thể biện minh cho việc loại bỏ vĩnh viễn một ứng viên hay chấp nhận một ứng viên mà không có điểm số chính xác của nó. Một ngữ cảnh đơn phần tử (singleton)
có dung lượng `1/K`, nên việc tinh chỉnh các ngữ cảnh trạng thái chính xác duy nhất tự thân nó không thể cung cấp khả năng tổng quát hóa dự đoán dùng chung trên các trạng thái chưa thấy.

Các chứng minh số học hữu tỷ này sử dụng các tiên đề chuẩn `propext`, `Classical.choice` và `Quot.sound` của Lean. Chúng xác lập một cực đại đại số hữu hạn, không phải cận lỗi thống kê, thực thi bản địa hay tính đúng đắn
kế toán tài nguyên. Bộ kiểm tra phát lại bản địa hữu hạn giữ nguyên chính sách tiên đề hẹp hơn, tách biệt của nó.

Đối với hợp lý cha dương và `alpha*q` dương, phép so sánh chính xác `Q / Pmax > 1 / (alpha*q)` tương đương với `alpha*q*Q > Pmax`. Ở đây `q` là khối lượng chương trình và lượt nhìn được phân bổ. Phép so sánh ưu tiên mã
tách biệt `q*Qchild > QparentPredictive` không xác lập một cận dương tính giả cho mọi giả thuyết không (all-null).

`VerumExternalReplay/FiniteAdmission.lean` chứng minh một cận lỗi hữu hạn có điều kiện trên một không gian kết quả chung mà các nguyên tử của nó là các đường đi thí nghiệm hoàn chỉnh. Nếu khối lượng dự đoán có tổng tối đa bằng một
và hợp lý cực đại của cha trội hơn theo từng điểm so với xác suất giả thuyết không thực sự, thì xác suất bác bỏ của một phép kiểm định tối đa là `alpha*q`. Hội trên một họ có trả phí hữu hạn tối đa là `alpha*sum(q)`, do đó tối đa
là `alpha` khi các phân bổ có tổng tối đa bằng một. Các sự kiện bác bỏ chồng lấn không cần giả định độc lập. Một lựa chọn phụ thuộc dữ liệu chỉ được bao phủ khi sự bác bỏ của nó kéo theo một trong chính các phép kiểm định có trả phí đó
bác bỏ. Mọi mục nhập lặp lại đều bị tính phí; một tên mới hay lượt nhìn mới không miễn phí. Dùng `0 < alpha < 1` cho một mức lỗi không tầm thường.

`VerumExternalReplay/FiniteRisk.lean` mở rộng nền tảng này tới các lần vượt ngưỡng đầu tiên tại các chân trời hữu hạn tùy ý. Một khối lượng dự đoán không âm chảy từ mỗi lịch sử tới tập đầy đủ các kết quả kế tiếp khả dĩ của nó
mà không tăng lên. Các lịch sử vượt ngưỡng đầu tiên tạo thành một lát cắt: các hậu duệ của một lần vượt ngưỡng trước đó không được đếm lại. Mô hình chứng minh rằng khối lượng của chúng bằng toàn bộ sự kiện đường đi dưới một dòng chảy
giả thuyết không bảo toàn. Nếu khối lượng giả thuyết không bị chặn bởi một đường bao `D`, thì việc vượt qua `D <= alpha*q*Q` có khối lượng sự kiện tối đa là `alpha*q`. Phép so sánh này không sử dụng phép chia và vẫn xác định trên các
lịch sử có khối lượng bằng không; tự thân tỉ số không nhất thiết là một siêu martingale (supermartingale). Một họ được khai báo trước hữu hạn với tổng phân bổ tối đa bằng một có rủi ro hội tối đa là `alpha`, bao gồm cả các sự kiện chồng lấn.

Việc công bố trễ được bao phủ khi mọi đường đi được công bố giữ lại một lần vượt ngưỡng trước đó thực sự từ chính thí nghiệm đó. Sự kiện đường đi được chọn khi đó là tập con của sự kiện vượt ngưỡng, nên xác suất của nó tuân theo cùng cận đó.
Việc lựa chọn có thể phụ thuộc vào lịch sử hữu hạn hoàn chỉnh; nó không nhất thiết phải công bố lần vượt ngưỡng sớm nhất. Điều này không cấp phép cho một bộ dự báo mới, ranh giới thí nghiệm hồi cứu, phân bổ bị thay đổi, hay một biên nhận vượt ngưỡng
được bịa đặt. Một cài đặt phải bảo toàn quyền sở hữu và tiền tố nhân quả kết nối công bố với lần vượt ngưỡng gốc của nó.

Định lý đòi hỏi các nhánh kết quả đầy đủ, khối lượng dự đoán nhân quả và sự trội hơn của giả thuyết không theo từng điểm. Nó không suy ra các thuộc tính này từ một dấu vết bản địa thành công. Ngữ nghĩa xác suất chân trời vô hạn, các khai báo thích nghi,
quyền sở hữu hàng được giữ lại và phép tính hợp lý chính xác của cài đặt đòi hỏi các chứng minh tương ứng riêng của chúng.

Đây là các đảm bảo có điều kiện tường minh. Chứng minh không suy dẫn sự thống trị hợp lý của giả thuyết không, việc chọn ngữ cảnh nhân quả hay một giao thức huấn luyện và đánh giá đóng băng hợp lệ từ các số đếm. Bộ dự báo của mỗi phép kiểm định phải có
tổng khối lượng tối đa bằng một trên cùng một không gian mẫu hoàn chỉnh; riêng điểm số biên hay tiền tố không cung cấp tiền đề đó. Điểm dừng chân trời vô hạn, cập nhật số đếm bản địa, danh tính bảng chữ cái, tính toán hợp lý và các quyết định tiếp nhận thực tế
vẫn đòi hỏi bằng chứng riêng biệt.

Sự hình thành đường đi phụ thuộc có đặt tên kiểm tra bằng chứng đường đi cơ sở, vật mang họ và cả hai thớ đầu mút. Phép rút gọn đồng nhất đòi hỏi bằng chứng phản xạ thực tế; riêng các đầu mút vòng bằng nhau là chưa đủ. Hãy xem
[các phép rút gọn khối (cubical reductions)](/vi/docs/verification/cubical-hott#computational-univalence) để biết ranh giới của bộ kiểm tra xung quanh và bộ chứng minh ngoại vi.

Phép vận chuyển đường đi thông thường kiểm tra giá trị nguồn đối chiếu với kiểu bên trái của đường đi và trả về kiểu bên phải của nó. Chỉ bằng chứng phản xạ mới tính về giá trị nguồn. Phép vận chuyển khối tổng quát hóa với một mặt chính quy (regularity face)
không được hạng tử có đặt tên này hỗ trợ.

`CoreTerm::HComp` và `CoreTerm::Glue` có đặt tên thô bị từ chối (`UnsupportedCubical`) vì ràng buộc chiều tổng quát, các phần tử bộ phận tùy ý và các tương đương dán phụ thuộc tùy ý nằm ngoài bộ kiểm tra lõi có đặt tên. Cú pháp thô của chúng không thể cấp phép
cho các phép rút gọn mặt. Tách biệt với điều đó, `crates/verum_kernel/src/total_glue.rs` cung cấp các quy tắc Glue-chặt suy dẫn (`GlueIndex`, `TotalGlue`, `GlueEquivalence`, `GlueCover`, `PartialGlue`) cho các đẳng cấu chặt trên phân mảnh `Pi`/`Sigma`/`Path` bị chặn
trên một mặt được kéo theo hoặc phủ bộ phận hữu hạn, phát lại các phép chiếu và phép thế khoảng hoặc hạng tử thông qua các phán quyết nhân thông thường; các quy tắc suy dẫn này không gán quy tắc định kiểu hay rút gọn cho `CoreTerm::Glue` tùy ý hoặc các tương đương
phụ thuộc tổng quát. Đại số mặt chuẩn tắc dùng chung (`cofibration.rs`) và quá trình hạ bậc bộ phân tích cú pháp theo phạm vi của nó, cùng với đại số khoảng De Morgan (`interval.rs`) và phạm vi chiều tường minh trong `Context`, không thay thế hợp thành Kan tổng quát.
Phép khử quy nạp bậc cao bị từ chối vì bằng chứng nhất quán đường đi không được kiểm tra.

Tính đúng đắn toàn diện của phép tính có đặt tên và độ bao phủ đầu-cuối hoàn chỉnh của các chứng minh bề mặt vẫn chưa được xác lập. Việc xuất chứng minh ngoại vi vẫn chịu các hạn chế được mô tả trong
[xuất chứng minh](/vi/docs/verification/proof-export).

## Xem thêm {#see-also}

- **[Tích hợp SMT](/vi/docs/architecture/smt-integration)** — hệ thống con
  SMT xung quanh (các bộ chuyển đổi bộ giải, chiến thuật tìm kiếm chứng minh).
- **[Kiểm chứng → Kiểm chứng tiệm tiến](/vi/docs/verification/gradual-verification)** — mô hình
  hướng người dùng, thuộc tính `@framework(...)`, kiểm toán ranh giới tin cậy.
- **[Kiểm chứng → Định tuyến SMT](/vi/docs/verification/smt-routing)** —
  chính sách chọn bộ giải.
- **[Thư viện chuẩn chứng minh → PCC](/vi/docs/stdlib/proof#proof-carrying-code-pcc-vr)** —
  định dạng chứng chỉ.
