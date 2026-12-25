---
sidebar_position: 3
title: "Định tuyến SMT"
description: "Tài liệu Verum: Định tuyến SMT."
locale: "vi"
canonicalId: "verification/smt-routing"
canonicalSha256: "287184286f30d7a5"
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

Chạy `thorough` và kiểm tra lại chứng minh thu được bằng một kỹ thuật trực giao.
Sự bất đồng là lỗi biên dịch cứng. Hạng tử chứng minh kết quả được nhúng vào
kho lưu trữ VBC dưới dạng chứng chỉ có thể xuất ra (Coq / Lean / Dedukti / Metamath).
Hệ số nhân thời gian chờ: 3×.

### `@verify(synthesize)` — tổng hợp {#verify-synthesize-synthesis}

Xử lý nghĩa vụ như một *bài toán tổng hợp* — cho trước một đặc tả, bộ kiểm
chứng phải sinh ra một hạng tử thỏa mãn nó thay vì kiểm tra một hạng tử cho
sẵn. Bộ định tuyến điều phối tới một tầng cuối có hồ sơ năng lực bao phủ bề mặt
tổng hợp. Nghĩa vụ phải mang theo ít nhất một khai báo `synth-fun` (qua
`@synth_fun` hoặc dựng `SyGuSProblem` tường minh); các yêu cầu tổng hợp không
có chữ ký hàm đích sẽ bị từ chối với lỗi rõ ràng thay vì âm thầm định tuyến
qua kiểm tra tính thỏa mãn được. Dùng cho sinh bất biến, điền lỗ trống và
viết chiến thuật. Hệ số nhân thời gian chờ: 5×.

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

Thống kê về các quyết định định tuyến cuối cùng được xuất ra khi dùng `--report smt`:

```
profile                obligations   avg-ms   p95-ms   cache-hit
arith-core                   3,281      12       48     88.2%
strings + nlra                  502     34      120     76.1%
portfolio                        47     56      210     50.0%
```

## Dự phòng (Fallback) {#fallback}

Verum không coi các tầng cuối thứ cấp là "lựa chọn hạng hai" mà là một
**danh mục thủ tục quyết định bổ trợ lẫn nhau**. Các tầng cuối khác nhau có
thế mạnh rời nhau: khi một tầng cuối trả về `unknown` trên một nghĩa vụ, một
tầng cuối khác có xác suất đáng kể giải quyết được nghĩa vụ đó (được đo trên
toàn bộ bộ kiểm chứng thư viện chuẩn), và ngược lại. Cơ chế dự phòng diễn ra
tự động và minh bạch — người dùng không bao giờ phải chọn tầng cuối thủ công.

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

- `Unsat` từ bất kỳ tầng cuối nào → mục tiêu hợp lệ; hạng tử chứng minh ghi
  lại tầng cuối nào đã quyết định nó.
- `Sat` → phản ví dụ, từ chối.
- Tất cả đều `Unknown` → `SmtTimeout`, chuyển sang chiến thuật kế tiếp hoặc
  báo cáo là chưa chứng minh được.

Các bên tiêu thụ chứng chỉ (`verum audit --framework-axioms`, phát lại LCF,
xuất Coq/Lean) đều thấy thẻ tầng cuối trên mọi hạng tử `SmtProof` để biết họ
đang dựa vào tính đúng đắn của thủ tục quyết định nào.

### Điều kiện kích hoạt dự phòng {#fallback-triggers}

```
primary Unknown    →  complementary backend (same obligation, new context)
complementary Tmo  →  primary (symmetric — less common in practice)
```

Có thể cấu hình qua `verum.toml`:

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

- nằm theo từng dự án (`target/smt-cache/`);
- vẫn giữ nguyên hiệu lực qua các lần nâng cấp tầng cuối nếu SMT-LIB của nghĩa vụ
  giống hệt nhau;
- bị vô hiệu hóa khi phiên bản tầng cuối thay đổi theo cách có thể làm thay
  đổi ngữ nghĩa (lý thuyết được vá lỗi, thủ tục quyết định mới).

Kiểm tra:

```bash
$ verum smt-stats
$ verum smt-stats --reset      # buộc kiểm chứng lại toàn bộ
```

## Đo lường từ xa (Telemetry) {#telemetry}

Khi đặt `VERUM_SMT_TELEMETRY=1`, trình biên dịch ghi lại mọi quyết định
định tuyến vào `.verum/telemetry/routing.jsonl`:

```json
{"obligation": "binary_search/invariant#3", "theories": ["lia"], "routed": "arith-core", "ms": 8}
{"obligation": "parse/postcond#1", "theories": ["lia","string"], "routed": "strings", "ms": 72}
```

Được đội ngũ Verum sử dụng để tinh chỉnh bộ định tuyến; được ẩn danh khi
gửi làm phản hồi.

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

Bộ định tuyến năng lực chọn *tầng cuối nào* để điều phối tới; nó không quyết
định *có tin* kết quả hay không. Mọi thành công từ SMT đều tạo ra một `SmtCertificate`
— một dấu vết chứng minh trung lập với tầng cuối được chuẩn hóa bởi tầng trích
xuất chứng minh. Hàm `replay_smt_cert` của nhân tin cậy tái dựng một nhân chứng
`CoreTerm` từ chứng chỉ đó, và quá trình tái dựng ấy chạy bên trong nhân tin cậy.

Đây là lý do mọi tầng cuối mà bộ định tuyến điều phối tới đều nằm **bên ngoài**
cơ sở tính toán tin cậy (TCB) của Verum. Một lỗi trong tầng cuối được định tuyến
gây ra một kết quả `unsat` giả sẽ thất bại ở bước phát lại của nhân; nó không thể
chấp nhận một định lý sai. Xem
**[Kiến trúc → nhân tin cậy](/vi/docs/architecture/trusted-kernel)**
để biết bảo đảm cấu trúc đầy đủ.

## Bề mặt quyết định `SolverChoice` {#the-solverchoice-decision-surface}

Phán quyết của bộ định tuyến là một giá trị `SolverChoice` có kiểu. Các biến thể
bao phủ mọi kết quả điều phối:

| Biến thể | Khi nào bộ định tuyến chọn nó |
|---------|--------------------------|
| `Primary { confidence, reason }` | nghĩa vụ khớp với một hồ sơ mà một tầng cuối chính đơn lẻ xử lý hiệu quả (ví dụ: LIA, vector bit, mảng, MaxSMT, nội suy) |
| `Complementary { confidence, reason }` | chuỗi, FMF, tổng hợp, suy luận giả định, phi tuyến có lượng từ — các hồ sơ ưu tiên tầng cuối bổ trợ |
| `Portfolio { timeout_ms, tie_breaker }` | khởi chạy song song cả hai tầng cuối, `unsat` đầu tiên thắng; `tie_breaker` sắp xếp thứ tự các kết quả trả về đồng thời |
| `CrossValidate { strictness, ... }` | `@verify(reliable)` và `@verify(certified)` — cả hai tầng cuối phải đồng ý độc lập, `strictness` kiểm soát mức độ nghiêm ngặt |

Trường `confidence` là một vô hướng trong `[0.0, 1.0]` được hiển thị trong
`verum smt-stats --explain` để người dùng thấy lý do bộ định tuyến đưa ra quyết
định. `reason` là lời giải thích tự do dễ đọc cho người dùng được ghi vào biên
niên sử kiểm toán.

`TieBreaker` và `CrossValidationStrictness` được liệt kê trong đầu ra của
`--explain`; cổng kiểm toán `verum smt-stats --routing-protocol` liệt kê số lần
điều phối theo từng biến thể `SolverChoice`.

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
  — cách bước phát lại `SmtCertificate` giữ mọi tầng cuối SMT nằm ngoài TCB.
