---
sidebar_position: 3
title: "Định tuyến SMT"
description: "Tài liệu Verum: Định tuyến SMT."
locale: "vi"
canonicalId: "verification/smt-routing"
canonicalSha256: "0bf38a8e3dedd8c4"
slug: "/vi/docs/verification/smt-routing"
---

# Định tuyến SMT {#smt-routing}

Tầng kiểm chứng của Verum điều phối từng nghĩa vụ thông qua một
**bộ định tuyến năng lực** (capability router) để phân loại nghĩa vụ theo
lý thuyết và chọn một tầng cuối (backend) phù hợp. Trang này mô tả chính
sách định tuyến.

:::note{title="Chi tiết triển khai so với hợp đồng ngôn ngữ"}
Bản thân ngôn ngữ **không cam kết gắn với một tầng cuối kiểm chứng cụ thể nào**.
Bản phát hành hiện tại đóng gói nhiều tầng cuối SMT phía sau bộ định tuyến vì
tổ hợp đó bao phủ được các lý thuyết mà tầng kiểm chứng của Verum cần. Bất cứ
nơi nào bên dưới nhắc tên một hồ sơ tầng cuối cụ thể, hãy coi đó là ghi chú về
bản triển khai hiện tại — hợp đồng của bộ định tuyến mới là thành phần chịu lực.
Một phiên bản tương lai có thể thay thế hoàn toàn các bộ giải nền bằng một bộ
kiểm chứng thuần Verum; hợp đồng phía trên trang này không thay đổi.
:::

## Bắt đầu nhanh {#quick-start}

Chứng minh phép tính trung điểm chống tràn số (`bounded_mid`) dưới `@verify(formal)`
bằng số học số nguyên tuyến tính được định tuyến tự động tới tầng cuối SMT:

```verum
@verify(formal)
fn bounded_mid(lo: Int, hi: Int { self >= lo }) -> Int
    where ensures result >= lo,
          ensures result <= hi
{
    lo + (hi - lo) / 2
}

fn main() {
    assert_eq(bounded_mid(10, 20), 15);
    assert_eq(bounded_mid(5, 5), 5);
    print(f"smt-routing ok: mid={bounded_mid(10, 20)}");
}
```

## Vì sao cần nhiều hơn một tầng cuối {#why-more-than-one-backend}

Không có thủ tục quyết định đơn lẻ nào tối ưu trên mọi lý thuyết.
Theo thực nghiệm, các lý thuyết gom thành những hồ sơ năng lực, và bộ
định tuyến phân loại các nghĩa vụ vào một trong các hồ sơ này trước khi
điều phối:

| Lý thuyết                                 | Hồ sơ năng lực |
|-------------------------------------------|----------------|
| Số học số nguyên tuyến tính (LIA)         | `arith-core` |
| Vector bit (Bitvectors)                   | `bv` |
| Mảng (Arrays)                             | `array` |
| Lượng từ (tổng quát, kiểu MBQI)           | `quantifier-mbqi` |
| Chuỗi (Strings)                           | `strings` |
| Số học số thực phi tuyến                  | `nlra` |
| Tìm mô hình hữu hạn                       | `fmf` |
| Tổng hợp (SyGuS)                          | `synthesis` |
| Suy luận giả định (Abductive reasoning)   | `abduction` |
| Tối ưu hóa (MaxSMT)                       | `optimisation` |
| Nội suy (Interpolation)                   | `interpolation` |

**Bộ định tuyến năng lực** của Verum phân loại từng nghĩa vụ dựa trên các
lý thuyết mà nó sử dụng và điều phối tới một tầng cuối có hồ sơ bao phủ
chúng.

## Cách yêu cầu định tuyến {#how-you-request-routing}

Bạn không chọn trực tiếp các tầng cuối. Bộ định tuyến năng lực tự chọn
tầng cuối dựa trên tổ hợp lý thuyết của nghĩa vụ; bạn chỉ chọn *chiến lược*
(mức nỗ lực cần bỏ ra). Các chiến lược chạm tới tầng SMT gồm:

### `@verify(formal)` — một tầng cuối qua bộ định tuyến (mặc định) {#verify-formal-single-backend-via-the-router-default}

Bộ định tuyến kiểm tra từng nghĩa vụ. Các nghĩa vụ pha trộn các lý thuyết
cổ điển (LIA + vector bit + mảng) đi theo đường `arith-core`; các nghĩa vụ
liên quan đến chuỗi, số học phi tuyến, hoặc tìm mô hình hữu hạn đi theo các
đường `strings`/`nlra`/`fmf`. Các nghĩa vụ hỗn hợp đi tới hồ sơ nào bao phủ
được toàn bộ các lý thuyết liên quan.

### `@verify(fast)` — một tầng cuối, thời gian chờ ngắn {#verify-fast-single-backend-tight-timeout}

Cùng quyết định định tuyến đó, nhưng tầng cuối chỉ nhận 30% thời gian chờ
cơ sở và bỏ qua các kỹ thuật tốn kém (danh mục song song, trích xuất chứng
minh). Các nghĩa vụ không giải quyết nhanh sẽ trả về `unknown` và rơi xuống
bước kiểm tra lúc chạy.

### `@verify(thorough)` / `@verify(reliable)` — danh mục song song (portfolio) {#verify-thorough-verify-reliable-portfolio}

Mỗi nghĩa vụ được điều phối tới **nhiều tầng cuối** cộng thêm tìm kiếm chứng
minh dựa trên chiến thuật, tất cả chạy song song. Kết quả `unsat` đầu tiên
thắng:

- Cả hai đều `unsat`: được chấp nhận.
- Cả hai đều `sat` với các phản ví dụ khớp nhau: bị từ chối kèm phản ví dụ.
- Một bên `unsat`, một bên `sat`: **bất đồng tầng cuối** — mục tiêu được
  gắn cờ và yêu cầu rà soát thủ công (rất hiếm gặp).
- Hết thời gian chờ: xử lý theo chính sách `[verify]`.

Hệ số nhân thời gian chờ: 2× mức cơ sở. Khuyến nghị cho mã nguồn quan trọng
về an toàn.

### `@verify(certified)` — danh mục song song kèm kiểm chứng chéo trực giao {#verify-certified-portfolio-plus-orthogonal-cross-validation}

Chạy `thorough` và kiểm tra lại nghĩa vụ thu được bằng một kỹ thuật
trực giao (`solve_cross_validate`). Sự bất đồng là lỗi biên dịch cứng.
Các hạng tử chứng minh gốc đóng được kiểm tra thông qua `verum check-proof`
(`.vproof` / `verum-native/1`). Lưu ý rằng `verum export` hỗ trợ `typed-ir`
và `owl2-fs`, và từ chối các định dạng trợ lý chứng minh bên ngoài (Lean,
Coq, Agda, Dedukti, Metamath) với mã thoát `106` trước khi ghi bất kỳ đầu
ra nào — xem [Xuất chứng minh](./proof-export.md). Hệ số nhân thời gian chờ: 3×.

### `@verify(synthesize)` — tổng hợp {#verify-synthesize-synthesis}

Xử lý nghĩa vụ như một *bài toán tổng hợp* — cho trước một đặc tả, bộ kiểm
chứng phải sinh ra một hạng tử thỏa mãn nó thay vì kiểm tra một hạng tử cho
sẵn. Bộ định tuyến điều phối tới một tầng cuối có hồ sơ năng lực bao phủ bề mặt
tổng hợp. Nghĩa vụ phải mang theo một đặc tả mục tiêu tổng hợp `SyGuSProblem`
tường minh; các yêu cầu tổng hợp không có chữ ký hàm đích sẽ bị từ chối với
lỗi rõ ràng thay vì âm thầm định tuyến qua kiểm tra tính thỏa mãn được. Dùng
cho sinh bất biến, điền lỗ trống và tìm kiếm chiến thuật. Hệ số nhân thời gian chờ: 5×.

## Phân loại {#classification}

Bộ định tuyến năng lực phân loại từng nghĩa vụ bằng cách duyệt AST của nó:

1. Duyệt AST của nghĩa vụ.
2. Gắn thẻ cho mỗi nút theo lý thuyết của nó:
   - số học (LIA / NIA)
   - vector bit
   - mảng
   - chuỗi
   - dãy (sequence)
   - kiểu dữ liệu (datatype)
   - lượng từ
3. Tính hợp của tập lý thuyết.
4. Tra cứu `(theory-set, preference) → backend profile` trong bảng năng lực.

Kiểm tra các quyết định định tuyến tổng hợp và thống kê theo từng lý thuyết
với `verum smt-stats` (hoặc `verum smt-stats --json`):

```text
  Strategy dispatch
    Single-engine routing:     3783  ( 98.8%)
    Parallel (thorough):         47  (  1.2%)
    Cross-validated:              0  (  0.0%)

  Per-theory breakdown
    LIA        3281 goals,  100.0% solved,    12.00 ms avg
    String      502 goals,   98.4% solved,    34.00 ms avg
```

## Dự phòng (Fallback) {#fallback}

Verum không coi các tầng cuối thứ cấp là "lựa chọn hạng hai" mà là một
**danh mục thủ tục quyết định bổ trợ lẫn nhau**. Các tầng cuối khác nhau có
thế mạnh rời nhau: khi một tầng cuối trả về `unknown` trên một nghĩa vụ, một
tầng cuối khác thường xuyên giải quyết được nghĩa vụ đó, và ngược lại. Cơ chế
dự phòng diễn ra tự động và minh bạch — người dùng không bao giờ phải chọn
tầng cuối thủ công.

### Hai cấp độ định tuyến {#two-levels-of-routing}

**Cấp 1 — bộ định tuyến năng lực cấp cao nhất.** Kiểm tra tổ hợp lý thuyết
của nghĩa vụ và chọn ngay từ đầu hồ sơ tầng cuối *ưu tiên*. Đây là cơ chế
mà `@verify(formal)` sử dụng: một tầng cuối cho mỗi nghĩa vụ, được quyết định
bởi bước phân loại lý thuyết (xem bảng ở trên).

**Cấp 2 — dự phòng giải quyết trên đường dẫn chứng minh.** Kích hoạt bên trong
đường ống chứng minh định lý (`proof by auto`, `proof by smt`, điều phối SMT
ở mức chiến thuật). Đường ống gửi mục tiêu tới tầng cuối chính trước. Khi nhận
`Unknown`, cơ chế dự phòng gửi lại *chính nghĩa vụ đó* tới một tầng cuối bổ
trợ có thủ tục quyết định khác. Kết quả:

- `Unsat` từ bất kỳ tầng cuối nào → mục tiêu hợp lệ; bản ghi chứng minh
  ghi chú hồ sơ tầng cuối nào đã quyết định nó.
- `Sat` → phản ví dụ, từ chối.
- Tất cả đều `Unknown` → `SmtTimeout`, chuyển sang chiến thuật kế tiếp hoặc
  báo cáo là chưa chứng minh được.

Dữ liệu đo từ xa và siêu dữ liệu phong bì lưu giữ thẻ tầng cuối đã quyết định
để kiểm toán viên biết thủ tục quyết định nào đã giải phóng một nghĩa vụ.

### Điều kiện kích hoạt dự phòng {#fallback-triggers}

```
primary Unknown    →  complementary backend (same obligation, new context)
complementary Tmo  →  primary (symmetric — less common in practice)
```

Có thể cấu hình qua `verum.toml` (`[verify.modules."..."]` được phân tích cú pháp trong lược đồ tệp kê khai như một khóa ghi đè theo mô-đun mang tính định hướng tương lai):

```toml
[verify]
default_strategy  = "formal"
solver_timeout_ms = 5000

[verify.modules."crypto.signing"]
strategy          = "certified"
solver_timeout_ms = 60000
```

## Lưu đệm (Caching) {#caching}

Mỗi nghĩa vụ đều có một dấu vân tay SMT-LIB. Kết quả chứng minh (bỏ qua
nguồn gốc phát sinh) được lưu đệm qua các lần dựng. Bộ đệm này:

- nằm theo từng dự án (`.verum/verify-cache`, có thể cấu hình qua `[verify].cache_dir`);
- vẫn giữ nguyên hiệu lực qua các lần nâng cấp tầng cuối nếu SMT-LIB của nghĩa vụ
  giống hệt nhau;
- bị vô hiệu hóa khi phiên bản tầng cuối thay đổi theo cách có thể làm thay
  đổi ngữ nghĩa (lý thuyết được vá lỗi, thủ tục quyết định mới).

Kiểm tra thống kê định tuyến hoặc xóa các phán quyết đã lưu đệm:

```bash
$ verum smt-stats              # in thống kê định tuyến tổng hợp
$ verum smt-stats --reset      # xóa dữ liệu đo lường từ xa .verum/state/smt-stats.json
$ rm -rf .verum/verify-cache   # xóa các phán quyết SMT đã lưu đệm để buộc kiểm chứng lại
```

## Đo lường từ xa (Telemetry) {#telemetry}

Bật thống kê định tuyến bền vững bằng `verum build --smt-stats` hoặc
`[verify].enable_telemetry = true` / `[verify].persist_stats = true` trong
`verum.toml`. Số liệu tổng hợp về lượt đếm và thời gian được ghi vào
`.verum/state/smt-stats.json` (hoặc `$VERUM_STATE_DIR/smt-stats.json`) và
được kiểm tra qua `verum smt-stats [--json] [--reset]`.

## Viết các nghĩa vụ thân thiện với bộ giải {#writing-solver-friendly-obligations}

- **Tránh lượng từ không bị chặn** khi có thể.
  `forall i: Int. P(i)` là lựa chọn bất đắc dĩ cuối cùng;
  `forall i in 0..n. P(i)` thường là đủ.
- **Giữ tính phi tuyến ở phạm vi cục bộ**. `a * b * c` thì ổn;
  `(a * b * c) / (d * e * f)` dễ dẫn đến chậm.
- **Ưu tiên các vị từ có tên** (qua phản chiếu) thay vì viết nội tuyến công
  thức — bộ kiểm chứng có thể tái sử dụng các mảnh chứng minh.

## Giới hạn {#limitations}

- Các bản nâng cấp tầng cuối được kiểm thử trên toàn bộ bộ tuân thủ VCS,
  nhưng hành vi tầng cuối không đảm bảo tái lập giống từng bit qua các phiên bản.
- Bộ định tuyến được tinh chỉnh dựa trên một tập chuẩn hiệu năng; các tải
  công việc bất thường có thể gặp định tuyến chưa tối ưu. Hãy nâng chiến lược
  (`@verify(thorough)`) thay vì ép chọn một tầng cuối — bộ định tuyến luôn chọn
  đúng khi được cấp đủ thời gian.

## Bộ định tuyến, nhân tin cậy và TCB {#the-router-the-kernel-and-the-tcb}

Bộ định tuyến năng lực chọn *tầng cuối nào* để điều phối tới; nó không nạp
một kết quả bộ giải vào nhân chứng minh tối tiểu. Một phong bì `SmtCertificate`
mang các byte dấu vết bộ giải mờ đục, một thẻ tầng cuối, một thẻ quy tắc và một
mã băm nghĩa vụ. Bên trong `verum_kernel`, `replay_smt_cert` xác thực các trường
phong bì đó (phiên bản lược đồ, tầng cuối đã biết, dấu vết khác rỗng, thẻ quy
tắc và mã băm nghĩa vụ) rồi vô điều kiện trả về
`Err(KernelError.UnsupportedSmtCertificate)` — các dấu vết bộ giải SMT **không**
được nhân chứng minh tái dựng độc lập hay tin cậy.

Do đó, các nghĩa vụ được giải phóng bởi SMT vẫn giữ sự tin cậy vào tầng cuối
bộ giải được định tuyến và tầng dịch `verum_smt::translate` (kiểm chứng chéo
dưới `@verify(reliable)` / `@verify(certified)` giảm thiểu lỗi của từng bộ giải
đơn lẻ bằng cách đòi hỏi sự đồng thuận độc lập, thay vì phát lại các bước bộ
giải trong nhân). Việc chấp nhận độc lập bởi nhân áp dụng cho các hạng tử chứng
minh gốc đóng (`.vproof` / `verum-native/1`) được kiểm tra bởi
`verum check-proof` và `verum_proof`. Xem
**[Kiến trúc → nhân tin cậy](/vi/docs/architecture/trusted-kernel)**
để biết bảng hạch toán ranh giới tin cậy đầy đủ.

## Bề mặt quyết định `SolverChoice` {#the-solverchoice-decision-surface}

Ở tầng nội bộ, `verum_smt::capability_router::SolverChoice` phân loại mọi
kết quả điều phối thành bốn hạng mục định tuyến:

| Hạng mục | Khi nào bộ định tuyến chọn nó |
|---|---|
| Một tầng cuối chính đơn lẻ (`confidence`, `reason`) | Nghĩa vụ khớp với một hồ sơ mà tầng cuối chính xử lý hiệu quả (LIA, vector bit, mảng, MaxSMT, nội suy). |
| Một tầng cuối bổ trợ đơn lẻ (`confidence`, `reason`) | Chuỗi, dãy, tìm mô hình hữu hạn, tổng hợp, suy luận giả định, hoặc phi tuyến có lượng từ nơi tầng cuối bổ trợ được ưu tiên. |
| `Portfolio { timeout_ms, tie_breaker }` | Cả hai tầng cuối chạy song song và câu trả lời xác định đầu tiên thắng; `tie_breaker` (`TieBreaker`) sắp xếp thứ tự các kết quả trả về đồng thời. |
| `CrossValidate { strictness, timeout_ms }` | `@verify(reliable)` và `@verify(certified)` — cả hai tầng cuối phải đồng ý độc lập theo `CrossValidationStrictness` (`ResultOnly`, `WithModel`, hoặc `WithProof`). |

Các trường `confidence` (`[0.0, 1.0]`) và `reason` được ghi lại trên struct nội
bộ `SolverChoice` cho mục đích chẩn đoán định tuyến và ghi nhật ký. Trên CLI,
số lượng định tuyến tổng hợp (một công cụ, danh mục song song, kiểm chứng chéo)
và thống kê theo từng lý thuyết được kiểm tra bằng `verum smt-stats` và
`verum smt-stats --json` (và được xóa bằng `verum smt-stats --reset`).

## Các tầng cuối chuyên biệt ngoài nhóm đa dụng {#specialised-backends-beyond-the-general-purpose-pool}

Có thêm ba tầng cuối được đăng ký:

| Tầng cuối | Mục đích |
|---------|---------|
| `dependent_backend` | các nghĩa vụ Π/Σ mà tầng SMT tổng quát không thể giải quyết trực tiếp |
| `exhaustiveness_backend` | các chứng minh tính vét cạn của đối khớp mẫu |
| `refinement_backend` | các bước kiểm tra bao hàm kiểu tinh chỉnh |

Bộ định tuyến phân loại mỗi nghĩa vụ vào tầng cuối *hẹp nhất* có thể quyết
định được nó; các tầng cuối đa dụng rộng hơn đóng vai trò dự phòng khi các
tầng cuối chuyên biệt từ chối. Điều này giữ cho các đường nhanh chuyên biệt
luôn nhanh và đường tổng quát chậm chỉ chạy khi cần thiết.

## Các bộ điều phối chuyên biệt theo miền {#domain-specific-dispatchers}

Ngoài các tầng cuối đa dụng, Verum còn cung cấp các *bộ điều phối* (dispatcher)
tập trung — mỗi bộ ứng với một khái niệm ngôn ngữ Verum có thủ tục quyết định
ở mức kiểm chứng. Mỗi bộ điều phối tái sử dụng hạ tầng bộ định tuyến năng lực
hiện có (không tạo thêm bề mặt FFI mới) và tạo ra một kết quả có cấu trúc để
bộ kiểm chứng ánh xạ sang một mức chẩn đoán.

| Bộ điều phối | Mục đích |
|---|---|
| `count_o_dispatch` | OWL 2 `count_o_unbounded` → Tìm mô hình hữu hạn khi kiểu tinh chỉnh bao quanh mang theo một cận lực lượng (cardinality bound). Xem [OWL 2 §5](./owl2.md#5-the-counto-quantifier-of-quantity). |
| `count_o_recognizer` | Lượt tiền xử lý duyệt AST được gọi từ `RefinementVerifier::verify_refinement`. Phát hiện dạng hội chuẩn tắc `count_o_unbounded`, dựng một `CountOQuery`, và định tuyến qua bộ điều phối ở trên — làm cho khung mở rộng mang tính chịu lực thay vì đứng độc lập. |

Ví dụ `count_o_dispatch` minh họa rõ mẫu này:

1. Bước kiểm tra tinh chỉnh phía Verum gặp
   `count_o_unbounded(None, P)` trong một ngữ cảnh như
   `{x : Int | x ≤ K ∧ x = count_o(_, P)}`.
2. Bộ điều phối dựng một `CountOQuery` (thân vị từ bằng SMT-LIB,
   tên loại cá thể, cận lực lượng).
3. Một cờ của bộ định tuyến năng lực báo hiệu "cần tìm mô hình hữu hạn",
   định tuyến truy vấn tới một tầng cuối có hồ sơ bao phủ FMF.
4. Bộ điều phối phát ra một `FmfQuery` trên một loại không diễn giải với
   lực lượng ≤ K, gọi tầng cuối FMF, và trích xuất số đếm từ mô hình tìm được.
5. `CountOResult` gồm 4 biến thể (`Decided` / `BoundExceeded` /
   `Unsupported` / `Timeout`) được ánh xạ sang nâng thành lỗi /
   âm thầm dự phòng / thất bại mềm tùy theo mức chẩn đoán.

Ở chế độ giả lập (stub mode, khi tầng cuối FMF chưa được liên kết), bộ
điều phối trả về `Unsupported` và nhánh dự phòng V1 `Maybe.None` của bên gọi
sẽ chạy — giữ đường dựng luôn thông suốt mà không phụ thuộc cứng vào một
bộ giải bên ngoài cụ thể.

## Xem thêm {#see-also}

- **[Kiểm chứng tiệm tiến](/vi/docs/verification/gradual-verification)**
  — bề mặt 13 chiến lược và kiến trúc điều phối hai tầng.
- **[Phản chiếu tinh chỉnh](/vi/docs/verification/refinement-reflection)**
  — cách các vị từ được phản chiếu mở rộng từ vựng của bộ kiểm chứng mà
  không phình to TCB.
- **[Tiên đề khung](/vi/docs/verification/framework-axioms)** —
  các tiên đề tường minh (Lurie HTT, Connes, Petz, ...) cho những kết quả
  mà không tầng cuối SMT nào giải quyết được.
- **[Kiến trúc → Tích hợp SMT](/vi/docs/architecture/smt-integration)**
  — cách trình biên dịch xử lý nội bộ các nghĩa vụ.
- **[Kiến trúc → nhân tin cậy](/vi/docs/architecture/trusted-kernel)**
  — các ranh giới tin cậy phân tách kiểm tra hạng tử chứng minh gốc với
  xác thực phong bì SMT (`Err(KernelError.UnsupportedSmtCertificate)`).
