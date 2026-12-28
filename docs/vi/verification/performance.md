---
sidebar_position: 12
title: "Tinh chỉnh hiệu năng"
description: "Tài liệu Verum: Tinh chỉnh hiệu năng."
locale: "vi"
canonicalId: "verification/performance"
canonicalSha256: "09508d6e998ca0de"
slug: "/vi/docs/verification/performance"
---

# Hiệu năng kiểm chứng {#verification-performance}

> Thời gian kiểm chứng là một tài nguyên khác biệt về bản chất so với
> thời gian biên dịch hay thời gian chạy. Trang này là hướng dẫn gỡ rối
> cho tình huống "chứng minh của tôi chạy chậm" — bao gồm chi phí phân loại
> lý thuyết, chi phí khai triển phản xạ, bộ kích hoạt khởi tạo lượng từ,
> chính sách bộ nhớ đệm và các mẫu khắc phục cụ thể.

Nếu lượt chạy `verum verify` của bạn hoàn tất trong vài giây, bạn chưa cần đến
trang này. Nếu nó mất hàng phút, hàng giờ hoặc không thể hoàn thành — hãy bắt
đầu tại đây.

:::note{title="Các cờ CLI trên trang này"}
Mọi cờ được tham chiếu trên trang này — `--profile`,
`--profile-obligation`, `--show-cost`, `--dump-smt`,
`--solver-protocol`, `--check-smt-formula`, `verum smt-stats` — đều thuộc
bề mặt CLI chính thức đi kèm.
:::

---

## Bắt đầu nhanh {#quick-start}

Tách các phép kiểm tra quan trọng cho việc kiểm chứng thành các hàm trợ giúp tuyến tính nhỏ gọn để bộ giải chứng minh bất biến nhanh chóng mà không bị bùng nổ phi tuyến:

```verum
/// Splitting a complex check into a small linear helper keeps SMT verification fast and predictable.
fn remaining_capacity(used: Int, limit: Int) -> Int
    requires used >= 0 && limit >= used && limit <= 1_000_000
    ensures result >= 0 && result + used == limit
{
    limit - used
}

fn main() {
    let rem = remaining_capacity(320, 1024);
    assert_eq(rem, 704);
    print(f"verification-perf remaining capacity = {rem}");
}
```

## 1. Thời gian kiểm chứng tiêu tốn ở đâu {#1-where-verification-time-goes}

Mỗi nghĩa vụ đi qua năm giai đoạn:

1. **Phát sinh (Emission)** — khởi tạo nghĩa vụ ở mức IR trong `verum_types`.
   Chi phí thấp. O(kích thước thân hàm).
2. **Dịch (Translation)** — IR → SMT-LIB thông qua `verum_smt::translate`.
   Tuyến tính theo kích thước mệnh đề, cộng thêm một tiên đề định nghĩa cho
   mỗi hàm được phản xạ mà mệnh đề chạm tới.
3. **Định tuyến (Routing)** — phân loại năng lực. Chi phí thấp, O(1) trên tổ
   hợp lý thuyết của công thức đã dịch.
4. **Giải (Solving)** — chi phí chiếm ưu thế đối với hầu hết các nghĩa vụ.
   Phi tuyến theo kích thước công thức; theo hàm mũ trong trường hợp xấu nhất.
5. **Kiểm tra chéo và kiểm tra ở nhân (Cross-validation and kernel checks)** — dưới chế độ `Certified`, việc chạy các kỹ thuật kiểm chứng trực giao làm tăng thời gian thực (wall-clock) của bộ giải; việc kiểm tra các hạng tử chứng minh bản địa đóng (`.vproof` / `verum-native/1`) trong `verum_kernel` có độ phức tạp tuyến tính theo kích thước hạng tử (lưu ý rằng `replay_smt_cert` chỉ xác thực các trường phong bì và trả về `Err(KernelError.UnsupportedSmtCertificate)` thay vì phát lại các dấu vết bộ giải mờ đục).

Dùng `verum verify FILE --profile-obligation` để hiển thị tối đa mười nghĩa vụ chậm nhất, và `verum smt-stats` / `verum smt-stats --json` để xem thống kê định tuyến tổng hợp và thống kê theo từng lý thuyết.

```bash
verum verify src/main.vr --profile-obligation
verum smt-stats --json
```

---

## 2. Hồ sơ chi phí phân loại lý thuyết {#2-theory-taxonomy-cost-profile}

Dưới cờ `--solver auto`, bộ định tuyến chọn phần phụ trợ (backend) rẻ nhất cho
từng lớp lý thuyết. Ngân sách bộ giải điển hình cho từng nghĩa vụ trên các lớp lý thuyết:

| Lý thuyết                  | Thời gian điển hình mỗi nghĩa vụ | Phần phụ trợ         | Chi phí leo thang                    |
|----------------------------|----------------------------------|----------------------|--------------------------------------|
| Bool / LIA                 | 1–10 ms                          | bộ điều hợp chính    | Hiếm; nếu xảy ra, hãy phản xạ.       |
| LRA (số thực tuyến tính)   | 5–30 ms                          | bộ điều hợp chính    | Nhảy vọt khi gặp phi tuyến.          |
| Vector bit (< 64 bit)      | 5–20 ms                          | bộ điều hợp chính    | Phình kích thước ở 256+ bit.         |
| Mảng + LIA                 | 10–50 ms                         | bộ điều hợp chính    | Tính mở rộng (extensionality) ~ 200 ms. |
| Chuỗi (cơ bản)             | 20–200 ms                        | bộ điều hợp hỗ trợ chuỗi | Chuỗi có lượng từ có thể mất vài giây. |
| Số học phi tuyến           | 50–5,000 ms                      | bộ điều hợp hỗ trợ NLA | Phụ thuộc mạnh vào bậc.              |
| Lượng từ FMF               | 100–10,000 ms                    | bộ điều hợp hỗ trợ FMF | Giới hạn miền giá trị hoặc dùng hàm trợ giúp thuần túy; thường giảm 10×. |
| Hỗn hợp + lượng từ         | 500+ ms                          | Portfolio            | Lợi ích lớn nhất từ gợi ý phản xạ.   |

Nếu nghĩa vụ của bạn nằm ở hai hàng đầu, nó vốn đã nhanh. Nếu nó nằm ở hai hàng
cuối, các mẫu khắc phục ở §5 sẽ được áp dụng.

---

## 3. Chi phí của phản xạ {#3-what-reflection-costs}

Phản xạ diễn ra tự động: một hàm thuần khiết, có tham số, gồm một biểu thức
duy nhất có thân nằm trong phân mảnh được dịch sẽ trở thành một `declare-fun`
cộng với một tiên đề định nghĩa có lượng từ phổ quát. Không có núm vặn khai
triển (unfolding) nào để chỉnh, bởi vì không có mã hóa đệ quy — một hàm tự gọi
lại chính nó đơn giản là không được phản xạ.

Chi phí cho mỗi hàm được phản xạ:

- **Một định nghĩa.** Một đẳng thức có lượng từ mà bộ giải khởi tạo theo nhu
  cầu. Tự thân nó không đáng kể.
- **Các khai báo của nó.** Các loại (sort) tham số mờ đục và bất kỳ phép chiếu
  trường hoặc phương thức nào mà thân hàm dùng sẽ thêm các dòng `declare-sort` /
  `declare-fun`, được khử trùng lặp trên toàn mô-đun.
- **Các bên gọi nó.** Một vị từ tổ hợp là một lời gọi, không phải một bản sao:
  chi phí của `a() && b()` là hai định nghĩa cộng thêm một định nghĩa nữa, chứ
  không phải thân hàm được nội tuyến.

Thứ thực sự trở nên đắt đỏ là phía mục tiêu (goal) — các lượng từ trong thân
vị từ, và số học phi tuyến nằm bên dưới chúng.

**Các mẫu khắc phục**:

1. Giữ các nút lá nhỏ và không chứa lượng từ. Một phép chiếu trường hoặc một
   phép so sánh là miễn phí; một `forall` trong thân thì không.
2. Khi một vị từ bắt buộc phải đệ quy, hãy để nó không phản xạ và phát biểu
   những gì nó đảm bảo bằng `requires` / `ensures` tường minh. Nghĩa vụ trở nên
   hiện hữu rõ ràng thay vì âm thầm không bị ràng buộc.
3. Nếu một mục tiêu không khép lại được, hãy chạy với `VERUM_TRACE_PROOFS=1`
   trước khi tinh chỉnh bất cứ thứ gì — một mục tiêu chưa chứng minh được do vị
   từ không bao giờ phản xạ trông y hệt một mục tiêu do nghĩa vụ khó gây ra,
   nhưng cách xử lý lại trái ngược nhau.

Xem [Phản xạ tinh chỉnh](./refinement-reflection.md) để biết về phân mảnh, các
loại (sort) và mã SMT-LIB được phát sinh.

---

## 4. Chi phí bộ kích hoạt lượng từ {#4-quantifier-trigger-costs}

Lượng từ phổ quát (`forall x. P(x)`) là nguồn đơn lẻ lớn nhất gây bùng nổ bộ
giải. Các bộ giải SMT xử lý chúng thông qua *khởi tạo (instantiation)*: mỗi lần
bộ giải tìm thấy một hạng tử khớp với một mẫu kích hoạt (trigger pattern), nó khởi
tạo lượng từ tại hạng tử đó.

Bộ dịch của Verum (`PatternExtractor` nội bộ trong `verum_smt::translate`,
xuất ra các bản ghi `TriggerDiagnostic` công khai) tự động trích xuất
các bộ kích hoạt từ thân lượng từ — không có thuộc tính bộ kích hoạt thủ công trong
cú pháp bề mặt. Khi thân lượng từ chỉ chứa các toán tử được diễn giải hoặc các bộ
ràng buộc không giới hạn lồng nhau, việc trích xuất bộ kích hoạt tự động có thể
không tìm được mẫu tốt hoặc khởi tạo quá mức dẫn đến bùng nổ tìm kiếm chứng minh.

**Chẩn đoán**: chạy `verum smt-stats` (hoặc kiểm tra `per_theory` trong
`verum smt-stats --json`) để xem số lượng mục tiêu và thời gian giải trung bình
theo từng lý thuyết.

**Các mẫu khắc phục**:

```verum
// Ưu tiên miền giới hạn thay cho lượng từ không giới hạn bất cứ khi nào có thể:
ensures forall i in 0..xs.len(). xs[i] >= 0

// Bọc các biểu thức số học được diễn giải trong một hàm trợ giúp thuần túy được
// phản xạ để quá trình trích xuất mẫu tự động có một đầu nút hàm không diễn giải
// để khởi tạo:
public pure fn sum(x: Int, y: Int) -> Int { x + y }

ensures forall x: Int, y: Int. sum(x, y) == sum(y, x)

// Tránh các lượng từ không giới hạn lồng nhau (`forall x: Int. forall y: Int. ...`);
// thay vào đó hãy phân tách thành các bổ đề hoặc phép quy nạp tường minh.
```

### 4.1 Chẩn đoán bộ kích hoạt (W502 / W503 / W504) {#4-1-trigger-diagnostics-w502-w503-w504}

Verum áp dụng kiểm tra cấu trúc cho mọi bộ kích hoạt lượng từ được trích xuất
(`verum_smt::translate::TriggerDiagnostic`). Các bộ kích hoạt được kiểm tra
theo ba khiếm khuyết mức hình dạng — cùng danh mục mà tài liệu SMT-LIB / Simplify
cảnh báo là "bộ kích hoạt sẽ âm thầm không bao giờ kích hoạt":

| Mã    | Khiếm khuyết                                  | Cách sửa                                                 |
|-------|-----------------------------------------------|----------------------------------------------------------|
| W502  | Không tham chiếu biến bị ràng buộc            | Bộ kích hoạt không nhắc đến biến lượng từ nào — nó không bao giờ nổ. Hãy tái cấu trúc thân lượng từ sao cho các hạng tử con tham chiếu tới các biến bị ràng buộc. |
| W503  | Thiếu biến bị ràng buộc                       | Bao phủ không đầy đủ — một số biến bị ràng buộc không được bao phủ bởi mẫu đã trích xuất. Hãy đưa vào một vị từ trợ giúp bao phủ mọi biến bị ràng buộc hoặc tách nhỏ lượng từ. |
| W504  | Đầu nút được diễn giải (Interpreted head)     | Đầu nút ngoài cùng của bộ kích hoạt là `+` / `<=` / `=` / tổ hợp Boolean. Các bộ giải SMT không bao giờ khởi tạo trên các đầu nút được diễn giải — hãy bọc toán hạng trong một hàm trợ giúp thuần túy được phản xạ hoặc giới hạn miền giá trị. |

Việc kiểm tra này chạy vô điều kiện trên mọi bộ kích hoạt được trích xuất — một
dự án phát sinh hàng nghìn bộ kích hoạt sẽ thấy bất kỳ khiếm khuyết cấu trúc nào
ngay lập tức. Các chẩn đoán mã W mang `tag()` + `summary()` để trình kết xuất
CLI / LSP sử dụng.

Ví dụ về phản mẫu `W504`:

```verum
// Đầu nút được diễn giải `+`: trích xuất mẫu tự động trên `x + y`
// kích hoạt W504 vì `+` là một toán tử được diễn giải.
ensures forall x: Int, y: Int. x + y == y + x
```

Viết lại:

```verum
// Dùng một hàm thuần túy được phản xạ phụ trợ để mẫu trích xuất có một
// đầu nút hàm không diễn giải (`sum(x, y)`).
public pure fn sum(x: Int, y: Int) -> Int { x + y }

ensures forall x, y: Int. sum(x, y) == sum(y, x)
```

---

## 5. Công thức khắc phục cụ thể {#5-concrete-remediation-recipes}

### 5.1 "Bộ giải trả về `unknown`" {#5-1-solver-returned-unknown}

Bắt đầu từ đây:

```bash
verum verify --solver portfolio --timeout 300 <target>
```

Nếu vẫn là unknown, áp dụng một trong các cách:

1. Giới hạn miền lượng từ (`forall i in 0..n`) hoặc bọc các đầu nút được diễn giải
   trong các hàm trợ giúp thuần túy được phản xạ để quá trình trích xuất bộ kích
   hoạt tự động tạo ra các mẫu sạch.
2. Đặt một diễn đạt không đệ quy cho vị từ đệ quy, hoặc để nó không phản xạ và
   phát biểu bảo đảm của nó như một cặp `requires` / `ensures` tường minh.
3. Tách nghĩa vụ thành các mục tiêu con thông qua các bước `have` trong một khối
   chứng minh có cấu trúc.
4. Nâng cấp lên `--mode thorough` (hoặc `@verify(thorough)`) để chạy đua danh mục
   bộ giải (portfolio) với thời gian chờ dài hơn nếu chứng minh là có thật nhưng
   một bộ giải đơn lẻ thất bại do heuristic.

### 5.2 "Chứng minh của tôi chạy chậm trong CI" {#5-2-my-proof-is-slow-in-ci}

Kiểm tra `verum version --verbose` và `verum smt-info` ở cả hai phía. Sai lệch
phiên bản chuỗi công cụ hoặc ngân sách kiểm chứng khác nhau là nguyên nhân phổ
biến nhất khiến "nhanh ở máy cục bộ, chậm trong CI". Hãy ghim đúng bản phát hành
chuỗi công cụ `verum` trong CI và khai báo ngân sách `[verify.profiles.ci]`
tường minh trong `Verum.toml`:

```toml
[verify.profiles.ci]
default_strategy  = "formal"
solver_timeout_ms = 10_000
total_budget      = "120s"
```

### 5.3 "Vị từ dường như chẳng có ý nghĩa gì" {#5-3-the-predicate-seems-to-mean-nothing}

Một mục tiêu trên vị từ không bao giờ được phản xạ không phải là khó — nó bị thả
nổi không ràng buộc, và nó thất bại y hệt như một nghĩa vụ thực sự đang mở. Hãy
chạy `VERUM_TRACE_PROOFS=1` và kiểm tra các cảnh báo phản xạ trước: một mục bị
bỏ qua sẽ nêu đích danh nút lá đã làm nó gãy. Tinh chỉnh bộ giải cho một mục
tiêu không có ràng buộc là tốn công ở sai tầng.

### 5.4 "Portfolio bất đồng quan điểm" {#5-4-portfolio-disagreement}

Chiến lược `Certified` yêu cầu cả hai phần phụ trợ phải đồng thuận. Nếu chúng
bất đồng:

```bash
verum verify --mode proof <target> --compare-modes
```

Lệnh này ghi nhật ký sự bất đồng mà không làm hỏng bản dựng, nhờ đó bạn có thể
kiểm tra xem một bộ giải có lỗi hay bản mã hóa đang mơ hồ. Nguyên nhân thường
gặp: số học phi tuyến được mỗi bộ điều hợp xử lý khác nhau, hoặc một hàm do
người dùng định nghĩa chưa được phản xạ khiến mỗi bộ giải tự coi ký hiệu của nó
là không diễn giải theo cách riêng.

### 5.5 "Quá thời gian cho mỗi nghĩa vụ" {#5-5-timeout-per-obligation}

Tăng lên thông qua `--timeout`. Nhưng trước hết hãy kiểm chứng xem nghĩa vụ có
thực sự chứng minh được hay không:

```bash
verum verify --solver portfolio --timeout 600
```

Nếu 600 giây trên cả hai phần phụ trợ vẫn không khép được nó, nghĩa vụ có thể
nằm ngoài phạm vi SMT quyết định được — bạn cần cấu trúc (một khối
`proof by induction(…)`) hoặc một tiên đề khung làm việc.

### 5.6 "Tôi sửa một dòng và giờ 100 nghĩa vụ bị lỗi" {#5-6-i-changed-one-line-and-now-100-obligations-fail}

Một yếu tố nào đó trong thay đổi của bạn đã làm mất hiệu lực một bổ đề hoặc bất
biến dùng chung. Dùng:

```bash
verum verify --diff HEAD~1
```

để hiển thị những nghĩa vụ nào bị thoái lui so với commit trước đó. Quy tắc đơn
trách nhiệm chỉ ra rằng bạn đã thay đổi đúng một bất biến; đầu ra cho bạn biết
99 nghĩa vụ nào phụ thuộc vào cái bạn vừa sửa.

### 5.7 "Chứng minh chạy được ở máy cục bộ nhưng lỗi sau khi nâng cấp stdlib" {#5-7-proof-works-locally-but-fails-after-a-stdlib-upgrade}

Các tiên đề tinh chỉnh được stdlib tự động đăng ký có thể thay đổi giữa các
bản phát hành. Hãy ghim phiên bản stdlib và sử dụng hướng dẫn di chuyển cho mỗi
bản phát hành.

---

## 6. Bộ nhớ đệm {#6-caching}

Verum lưu đệm kết quả kiểm chứng ở nhiều cấp độ:

1. **Trong phiên (Intra-session)**: mỗi lượt chạy `verum verify` ghi nhớ lời giải
   cho các nghĩa vụ có mã băm SMT-LIB khớp với một truy vấn trước đó.
2. **Xuyên phiên (Cross-session)**: truyền `--cache` cho `verum verify` (hoặc
   `--closure-cache` / `--closure-cache-root PATH` để lưu đệm theo mã băm bao
   đóng cho từng định lý ở chế độ dự án) và cấu hình lưu trữ cùng chính sách
   giải phóng bộ nhớ đệm trong `verum.toml` qua `[verify]` (`cache_dir`,
   `cache_max_size`, `cache_ttl`, `distributed_cache`) và
   `[verify.solver.cache]` (`max_size`, `max_size_bytes`, `ttl`,
   `statistics_driven`). Xem [Tinh chỉnh bộ giải](./solver-tuning.md) để biết
   mọi tham số bộ nhớ đệm.

Nếu mức tái sử dụng bộ nhớ đệm thấp hơn kỳ vọng:

- Kiểm tra xem các `obligation_hash` có ổn định không — chúng phụ thuộc vào
  chuẩn hóa SMT-LIB. Các định danh không ổn định (ví dụ hằng `Skolem_<n>` mới
  sinh trong mã người dùng) sẽ phá hỏng bộ nhớ đệm.
- Xác nhận rằng `--cache` hoặc `--closure-cache` đã được bật cho lần gọi lệnh
  và `[verify.solver.static] enable_caching` không bị đặt thành `false`.

### 6.1 Làm mất hiệu lực bộ nhớ đệm {#6-1-cache-invalidation}

Các mục bộ nhớ đệm bị vô hiệu hóa khi:

- Phiên bản phần phụ trợ SMT thay đổi.
- Mã băm nghĩa vụ của công thức không khớp.
- Phiên bản nhân tăng lên (thay đổi lược đồ).
- Thủ công bằng cách xóa `.verum/verify-cache` hoặc chạy `verum clean --all`
  (lưu ý rằng `verum smt-stats --reset` chỉ xóa dữ liệu đo lường định tuyến
  `smt-stats.json`, không xóa các phán quyết SMT đã lưu trong bộ nhớ đệm).

---

## 7. Đo hồ sơ một nghĩa vụ đơn lẻ {#7-profiling-a-single-obligation}

### 7.1 `--profile-obligation` {#7-1-profile-obligation}

```bash
verum verify src/main.vr --profile-obligation --export report.json
```

Nếu từng kiểm tra riêng lẻ đều nhanh nhưng lệnh tổng thể lại chậm, hãy so sánh `timings.analysis_secs` (nạp và kiểm tra kiểu), `timings.preparation_secs` (thiết lập chứng minh) và `timings.verification_secs` (kiểm tra). Cộng lại chúng tạo thành `total_time_secs`.

Giai đoạn kiểm chứng bao gồm các lời gọi bộ giải trực tiếp cho hợp đồng (`contract_solver_secs`) và thân hàm (`body_solver_secs`). Cả hai trường đều nằm dưới `timings`. Cộng chúng vào tổng thời gian sẽ bị tính trùng hai lần.

Terminal hiển thị tối đa mười dòng. `timings.obligations` chứa toàn bộ các lượt thử đã ghi nhận, bao gồm cả các lượt thất bại. Mỗi `name` xác định một phép kiểm tra như `sort.ensures[0]` hoặc `sort.body obligations`, và `secs` cho biết thời lượng của nó. Nếu không có phép kiểm tra đơn lẻ nào được ghi nhận, terminal sẽ lùi về hiển thị tổng thời gian theo hàm.

### 7.2 Các kênh phụ gỡ lỗi SMT {#7-2-smt-debugging-side-channels}

Ba biến môi trường bật/tắt điều khiển đầu ra chẩn đoán (được xuất bởi các cờ
CLI hoặc do người dùng thiết lập):

| Biến môi trường         | Cờ CLI                  | Tác dụng                                                  |
|-------------------------|-------------------------|-----------------------------------------------------------|
| `VERUM_DUMP_SMT_DIR`    | `--dump-smt DIR`        | Mọi truy vấn bộ giải được ghi thành `DIR/<prefix>-<NNNNN>.smt2`. |
| `VERUM_SOLVER_PROTOCOL` | `--solver-protocol`     | Các dòng gửi `[→]` + nhận `[←]` được truyền ra stderr.    |
| `VERUM_LSP_MODE`        | `--lsp-mode`            | Các chẩn đoán kiểm chứng được phát ra dạng JSON phân cách dòng mới trên stdout. |

Cả ba đều theo nguyên tắc **chỉ trả chi phí cho thứ bạn dùng**: các bộ máy kiểm
chứng ngắt mạch các lời gọi chẩn đoán ngay tại bước kiểm tra biến môi trường,
nên cấu hình mặc định trên CI (không đặt biến môi trường) không chịu chi phí
phụ trội nào quan sát được. Mọi bộ máy nội bộ đều đi qua cùng các hàm trợ giúp
`solver_diagnostics` — một bộ điều hợp IDE duy nhất có thể tiêu thụ đầu ra
chẩn đoán một cách đồng nhất mà không cần xử lý ngoại lệ riêng lẻ.

### 7.3 Kết xuất có thể chạy lại khứ hồi {#7-3-round-trippable-dumps}

Đầu ra của `--dump-smt` có thể phát lại trực tiếp:

```bash
verum verify --dump-smt /tmp/queries src/main.vr
# … các truy vấn được xuất thành /tmp/queries/<prefix>-<NNNNN>.smt2
#   (tiền tố: z3-query, cvc5-query, ast-goal, smtlib-check, source-words) …

verum verify --check-smt-formula /tmp/queries/z3-query-00042.smt2
# sat
```

Hãy dùng vòng lặp này khi một nghĩa vụ cụ thể chạy chậm và bạn muốn thử nghiệm
lặp đi lặp lại các cờ bộ giải mà không phải chạy toàn bộ đường ống Verum mỗi
lần.

---

## 8. Khi chạy chậm là câu trả lời đúng {#8-when-slow-is-the-right-answer}

Một số nghĩa vụ thực sự đắt đỏ về bản chất. Ví dụ:

- **Chứng minh xuyên tầng (Cross-stratum proofs)** (một định lý cấp vật lý gọi
  tới một tiên đề lý thuyết phạm trù từ tầng khác) có thể chạy 10s–60s trong
  chiến lược Certified. Đây là cái giá của kiểm chứng chéo.
- **Bất biến trạng thái lớn** trong các cấu trúc dữ liệu đồng thời — tổ hợp lý
  thuyết không tầm thường.
- **Chuỗi tinh chỉnh** sâu 5+ tầng — vị từ được khai triển bắc cầu trở nên lớn.

Van xả áp là **hạ cấp chiến lược (strategy demotion)**: chạy nghĩa vụ này ở
chiến lược `Formal` trong CI (dựng nhanh) và chỉ chạy ở chiến lược `Certified`
trên các nhánh phát hành. Cấu hình các hồ sơ có tên dưới
`[verify.profiles.<name>]` trong `verum.toml` (được chọn qua
`verum verify --verify-profile <name>`; lưu ý rằng các bảng
`[verify.modules."..."]` theo từng mô-đun được phân tích cú pháp như các mục
manifest hướng tới tương lai và hiện chưa được nối vào bộ điều phối kiểm chứng):

```toml
[verify.profiles.ci]
default_strategy  = "formal"
solver_timeout_ms = 10_000

[verify.profiles.release]
default_strategy  = "certified"
solver_timeout_ms = 600_000
```

---

## 9. Ví dụ thực hành: tối ưu hóa một chứng minh chậm {#9-worked-example-optimising-a-slow-proof}

Giả sử `verum verify src/sort.vr --profile-obligation` báo cáo:

```text
Slowest obligation: sort_preserves_length (8,421 ms)
```

**Bước 1** — xuất nghĩa vụ ra tệp:

```bash
verum verify src/sort.vr --dump-smt target/dump --function sort_preserves_length
```

**Bước 2** — kiểm tra tệp `.smt2` đã kết xuất dưới `target/dump/`.
Tìm kiếm:

- Độ sâu lượng từ không bị chặn.
- Các định nghĩa được phản xạ — một `(declare-fun …)` cộng với `(assert (forall …))`
  của nó cho mỗi vị từ mà mục tiêu chạm tới.
- Thiếu phân tách cấu trúc hoặc các đầu nút lượng từ được diễn giải (`W504`).

**Bước 3** — thay thế lượng từ không giới hạn bên ngoài bằng phép quy nạp
tham số hóa tường minh trên `xs`:

```verum
theorem sort_preserves_length(xs: List<Int>):
    length(sort(xs)) == length(xs)
{
    proof by induction xs
}
```

**Bước 4** — kiểm chứng lại một hàm duy nhất đó:

```bash
verum verify src/sort.vr --function sort_preserves_length --profile-obligation
```

Kiểm tra hàng thời gian đã cập nhật để xác nhận nghĩa vụ giờ đây được giải tỏa
trong phạm vi ngân sách.

---

## 10. Xem thêm {#10-see-also}

- [Định tuyến SMT](./smt-routing.md) — phần phụ trợ nào được chọn và tại sao.
- [Phản xạ tinh chỉnh](./refinement-reflection.md) — những hàm nào được phản xạ,
  thành cái gì, và ranh giới của phân mảnh nằm ở đâu.
- [Quy trình CLI](./cli-workflow.md) §6–7 — các lệnh `smt-stats` / `smt-info`.
- [Phản ví dụ](./counterexamples.md) — khi một chứng minh *thất bại* thay vì
  chạy chậm.
