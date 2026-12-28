---
sidebar_position: 8
title: "Tích hợp SMT"
description: "Cách verum_smt dịch các nghĩa vụ sang SMT-LIB, định tuyến lý thuyết qua các bộ thích ứng bộ giải, chạy danh mục song song, lưu đệm kết quả và thực thi ranh giới tin cậy từ bộ giải đến nhân."
locale: "vi"
canonicalId: "architecture/smt-integration"
canonicalSha256: "357fe33febb3c9a9"
slug: "/vi/docs/architecture/smt-integration"
---

# Tích hợp SMT {#smt-integration}

`verum_smt` là cầu nối giữa bộ kiểm tra kiểu và hệ thống con SMT.
Nó chạy trong **Pha 3a** (kiểm chứng hợp đồng) và bước con kiểm chứng
tinh chỉnh / phụ thuộc của **Pha 4** (phân tích ngữ nghĩa) — xem
**[đường ống kiểm chứng](/vi/docs/architecture/verification-pipeline)**
để biết các giai đoạn nội bộ của hệ thống con (các mục 5.1–5.7 dưới đây là
cách đánh số riêng của hệ thống con SMT, không phải các pha biên dịch công khai).

:::note{title="Về việc lựa chọn bộ giải"}
Lớp kiểm chứng của Verum là **độc lập với backend** ở mức ngôn ngữ.
Trình biên dịch điều phối các nghĩa vụ tới các bộ thích ứng bộ giải phía sau
một bộ định tuyến theo năng lực thông qua trait bộ thích ứng `SmtBackend`.
Hợp đồng bộ thích ứng với phần còn lại của trình biên dịch mới là thành phần
chịu tải chính, chứ không phải bất kỳ một bộ giải bên ngoài đơn lẻ nào.
:::

## Bắt đầu nhanh {#quick-start}

Chạy một định lý số học được định tuyến qua bộ dịch SMT của Verum và chứng minh tự động song song với mã thực thi:

```verum
/// Arithmetic obligation routed through Verum's SMT translator and verified automatically.
theorem max_ge_both(a: Int, b: Int)
    ensures (if a >= b { a } else { b }) >= a && (if a >= b { a } else { b }) >= b
{
    proof by auto
}

fn max_int(a: Int, b: Int) -> Int {
    if a >= b { a } else { b }
}

fn main() {
    let m = max_int(17, 42);
    assert_eq(m, 42);
    print(f"smt-integration max_int(17, 42) = {m}");
}
```

## Kiến trúc {#architecture}

```mermaid
flowchart TD
    IN[["Nghĩa vụ (IR đã định kiểu)"]]
    ES["expr_to_smtlib<br/><i>IR đã định kiểu → SMT-LIB</i>"]
    RR["refinement_reflection<br/><i>chèn các định nghĩa phản chiếu</i>"]
    CR["capability_router<br/><i>phân loại lý thuyết → chọn bộ thích ứng</i>"]
    A1[["Bộ thích ứng A"]]
    A2[["Bộ thích ứng B"]]
    PF["portfolio_executor"]
    CACHE[["bộ đệm + đo đạc từ xa"]]

    IN --> ES --> RR --> CR
    CR --> A1
    CR --> A2
    CR --> PF
    A1 --> CACHE
    A2 --> CACHE
    PF --> CACHE
```

Mọi khối phía trước `CACHE` đều nằm trong `verum_smt`. Ranh giới với phần còn lại
của trình biên dịch là trait bộ thích ứng `SmtBackend` (`backend_trait.rs` +
`solver.rs`), với `PortfolioSolver` trong `solver_adapters.rs` và siêu dữ liệu
năng lực trong `solver_capability.rs`; các bộ thích ứng cụ thể nằm sau các cờ
tính năng (feature flags) để cùng một đường ống biên dịch có thể liên kết với
một tập bộ giải khác mà không cần chạm vào bộ kiểm chứng.

## Dịch nghĩa vụ {#translation}

`expr_to_smtlib.rs` duyệt một biểu thức tinh chỉnh / hợp đồng và phát ra SMT-LIB:

```text
Verum: x > 0 && x < 100
SMT:   (and (> x 0) (< x 100))

Verum: forall i in 0..xs.len(). xs[i] < key
SMT:   (forall ((i Int))
         (=> (and (>= i 0) (< i (List.len xs)))
             (< (List.get xs i) key)))
```

Kiểu dữ liệu, kiểu tổng quát (generics) và kiểu tinh chỉnh được mã hóa vào
hệ thống kiểu dữ liệu / sort gốc của bộ giải thông qua API bộ thích ứng trừu tượng —
bộ kiểm chứng không bao giờ nhúng cú pháp đặc thù của bộ thích ứng vào mã của mình.

## Phản chiếu tinh chỉnh {#refinement-reflection}

Một hàm được phản chiếu trở thành một khai báo kèm theo một tiên đề định nghĩa:

```text
(define-fun-rec is_sorted ((xs (List Int))) Bool
  (match xs
    ((nil) true)
    ((cons x rest)
      (match rest
        ((nil) true)
        ((cons y _) (and (<= x y) (is_sorted rest)))))))
```

Điều này có nghĩa các định nghĩa phản chiếu là phần tử hạng nhất trong ngôn ngữ
nghĩa vụ — các vị từ tinh chỉnh có thể gọi chúng, và bộ thích ứng SMT thấy cùng
cấu trúc đệ quy mà bộ kiểm chứng thấy.

## Định tuyến theo năng lực {#capability-routing}

`capability_router.rs` phân loại từng nghĩa vụ theo các lý thuyết mà nó chạm tới
(số học tuyến tính / phi tuyến, vectơ bit, mảng, chuỗi, mô hình hữu hạn,
kiểu dữ liệu đệ quy, xen kẽ lượng từ, …). Việc phân loại diễn ra cơ học:
bộ định tuyến duyệt cây SMT-LIB, gắn thẻ đóng góp lý thuyết cho từng nút,
hợp các thẻ lên thành chữ ký của nghĩa vụ, và tra cứu chữ ký đó trong một
bảng năng lực biết rõ bộ thích ứng nào có thể chứng minh loại nào.

Đầu ra của bộ định tuyến là một danh sách xếp hạng các bộ thích ứng cho từng nghĩa vụ,
chứ không phải một lựa chọn đơn lẻ — bộ thực thi (bên dưới) quyết định xem nên chạy
riêng bộ thích ứng đứng đầu, đua hai bộ thích ứng, hay chạy cả danh mục song song.

## Bộ chuyển đổi backend {#backend-switcher}

`backend_switcher.rs` triển khai bốn chiến lược thực thi dựa trên bảng xếp hạng
của bộ định tuyến:

- **Manual** — một bộ thích ứng cố định, bỏ qua bảng xếp hạng.
- **Auto** — bộ thích ứng đứng đầu bảng xếp hạng; mặc định cho các nghĩa vụ nhẹ.
- **Fallback** — thử bộ thích ứng đứng đầu; khi hết thời gian / `unknown`, chuyển dần
  xuống các bộ tiếp theo trong bảng xếp hạng.
- **Portfolio** — cho nhiều bộ thích ứng chạy đua song song.

## Danh mục song song (Portfolio) {#portfolio}

`portfolio_executor.rs`:

1. Khởi chạy mọi bộ thích ứng sẵn có trên cùng một nghĩa vụ.
2. Chờ kết quả kết luận đầu tiên, hoặc chờ hết thời gian.
3. Kiểm chứng chéo:
   - tất cả bộ thích ứng trả về `unsat` → được chấp nhận.
   - tất cả trả về `sat` (phản ví dụ) → bị từ chối, người dùng được hiển thị một phản ví dụ.
   - các bộ thích ứng bất đồng (một bộ `unsat`, bộ khác `sat`) →
     **bất đồng** được gắn cờ là lỗi cứng (hard error), không bao giờ âm thầm bỏ qua.
   - trường hợp hết thời gian được xử lý theo chính sách (xem mục *Các nút cấu hình* bên dưới).

Được sử dụng cho `@verify(thorough)` và `@verify(certified)`. Một bất đồng được
xem là lỗi của lớp SMT chứ không phải phán quyết kiểm chứng — nghĩa vụ sẽ không
được phép đi tiếp.

## Lưu đệm {#caching}

Mỗi nghĩa vụ có một dấu vân tay chuẩn hóa theo SMT-LIB (SHA-256). Kết quả chứng minh
được lưu đệm theo từng dự án dưới `.verum/verify-cache`. Quy tắc làm mất hiệu lực (invalidation):

- **Trúng bộ đệm (Cache hit)**: xác thực lại kết quả đã lưu đối chiếu với dấu vân tay
  nghĩa vụ hiện tại; nếu khớp, nghĩa vụ được rẽ tắt (short-circuit) và tái sử dụng kết quả.
- **Nâng cấp bộ thích ứng**: dấu vân tay bao gồm phiên bản bộ thích ứng, do đó việc
  nâng cấp một bộ thích ứng làm mất hiệu lực cục bộ các mục liên quan trong khi vẫn giữ
  lại mọi nghĩa vụ có bộ thích ứng không đổi phiên bản.
- **Nâng cấp trình biên dịch**: `config_hash` tham gia vào dấu vân tay, nên việc tăng
  phiên bản trình biên dịch sẽ tự động dọn sạch bộ đệm như một hệ quả tất yếu.

## Đo đạc từ xa và thống kê định tuyến {#telemetry-routing-statistics}

Mỗi lệnh gọi `check()` của bộ thích ứng đều ghi nhận lựa chọn định tuyến, kết quả
(SAT / UNSAT / unknown), thời gian trôi qua và lớp lý thuyết vào một `Arc<RoutingStats>`
dùng chung trên `Session`. CLI phơi bày dữ liệu này qua:

```bash
verum build --smt-stats      # lưu thống kê vào .verum/state/smt-stats.json
verum smt-stats              # in báo cáo dễ đọc cho người dùng
verum smt-stats --json       # đầu ra JSON cho máy đọc
verum smt-stats --reset      # xóa sau khi in
```

`Context` của phiên (`verum_smt/context.rs`) tự động ghi nhận trên mỗi lần gọi
`check()` khi một bộ thu thập thống kê định tuyến được cài đặt qua
`context.with_routing_stats(arc)`. Cả pha kiểm chứng hợp đồng lẫn bộ kiểm chứng
tinh chỉnh đều tự động kết nối bộ thu thập của phiên.

## Tìm kiếm chứng minh {#proof-search}

`proof_search.rs` triển khai các chiến thuật cơ bản:

- `auto` — gọi bộ thích ứng với cấu hình mặc định.
- `omega` — phân mảnh số học số nguyên tuyến tính (Presburger).
- `ring` — viết lại theo tiên đề vành (ring-axiom rewriting).
- `simp [rules]` — viết lại rút gọn (simplification rewriting).
- `induction` — quy nạp cấu trúc.
- `cases` — tách trường hợp (case split).

Các chiến thuật kết hợp thông qua ngôn ngữ tổ hợp `tactics.rs`; người dùng viết
kịch bản cho chúng thông qua thuộc tính `@verify` và bề mặt DSL chứng minh được
mô tả tại **[Kiểm chứng → chứng minh](/vi/docs/verification/proofs)**.

## Ranh giới trích xuất và phát lại chứng minh {#proof-extraction-and-replay-boundary}

`verum_smt::proof_extraction` yêu cầu các đối tượng chứng minh của bộ giải và các lõi
không thỏa mãn (unsat cores) từ phản hồi `unsat`, phân tích chúng thành nhật ký
chứng minh chẩn đoán có cấu trúc, và hỗ trợ xuất các cấu trúc đó để kiểm tra và lưu đệm.

:::caution{title="Ranh giới phát lại chứng chỉ SMT"}
Việc tái dựng đầy đủ theo từng quy tắc từ thuật ngữ chứng minh SMT vào nhân tin cậy
**chưa** được triển khai. Trong `verum_kernel`, `replay_smt_cert` và
`replay_smt_cert_with_obligation` xác thực phong bì `SmtCertificate`
(phiên bản lược đồ, thẻ backend được công nhận, dấu vết khác rỗng, thẻ quy tắc và
hàm băm nghĩa vụ do bên gọi cung cấp) và sau đó **từ chối tường minh các dấu vết
bộ giải mờ đục bằng `KernelError::UnsupportedSmtCertificate`**.

Việc kiểm tra chẩn đoán hoặc kiểm tra cấu trúc mà không có một dẫn xuất nhân được phát lại
độc lập chỉ cho ra `VerificationVerdict::StructuralOnly` — không bao giờ mang nghĩa
giải phóng định lý. Hệ quả là, **các bộ giải SMT vẫn nằm trong ranh giới tin cậy đối với
các nghĩa vụ được giải phóng qua SMT**. Việc loại bỏ bộ giải khỏi cơ sở tính toán tin cậy (TCB)
chỉ áp dụng cho các chứng minh được kiểm tra trực tiếp dưới dạng thuật ngữ chứng minh gốc
đóng thuộc `verum_proof` (`verum-native/1`); xem
**[Ranh giới tin cậy của nhân](/vi/docs/architecture/trusted-kernel)**.
:::

## Chiến thuật hình khối (Cubical tactic) {#cubical-tactic}

`cubical_tactic.rs` xử lý các nghĩa vụ hình khối / HoTT mà SMT thông thường không
thể giải phóng:

- Rút gọn đường đi (Path reduction).
- Tính nhất quán HIT (HIT coherence).
- Chuẩn hóa vận chuyển (Transport normalisation).
- Rút gọn Glue / unglue.
- Viết lại theo lý thuyết phạm trù (tính kết hợp, luật đơn vị, …).

Nó phân rã các nghĩa vụ thành các mảnh nhỏ hơn, điều phối các mảnh có thể quyết định
tới lớp SMT, và áp dụng hệ thống viết lại hình khối cho phần còn lại.

## Đặc tính hiệu năng {#performance-characteristics}

Độ trễ giải chủ yếu phụ thuộc vào các lý thuyết mà từng nghĩa vụ chạm tới cùng
các ngân sách thời gian chờ (timeout) và danh mục song song (portfolio) đã cấu hình:

| Phân mảnh lý thuyết | Hồ sơ bộ giải điển hình |
|---|---|
| Số học số nguyên tuyến tính (`LIA`) và vectơ bit độ rộng cố định (`BV`) | Các phân mảnh quyết định được, xử lý nhanh trên đường dẫn một bộ thích ứng mặc định. |
| Mảng + lượng từ | Nhạy cảm với khởi tạo kích hoạt (trigger instantiation) và độ sâu định nghĩa phản chiếu; bị chặn bởi thời gian chờ từng truy vấn. |
| Chuỗi và số học phi tuyến (`NIA`) | Chi phí tìm kiếm cao hơn đáng kể; được định tuyến tới các bộ thích ứng chuyên biệt hoặc cuộc đua danh mục. |
| Viết lại hình khối / đường đi | Được phân rã bởi `cubical_tactic.rs` trước khi chuyển các nghĩa vụ con quyết định được sang SMT. |

Hãy đo đạc tổ hợp nghĩa vụ và thời gian giải thực tế trên dự án của bạn bằng
`verum build --smt-stats`, `verum smt-stats`, hoặc `[verify].enable_telemetry` /
`[verify].persist_stats` trong `verum.toml`, đồng thời tái sử dụng phán quyết của
các nghĩa vụ không đổi giữa các lần build qua `.verum/verify-cache`.

## Các nút cấu hình {#configuration-knobs}

Bộ kiểm chứng phơi bày các tham số tinh chỉnh qua các struct cấu hình định kiểu, mỗi struct
đều có một `Default` khớp với giá trị mặc định trong đặc tả. Các trường mô tả dưới đây là
các nút ở **mức ngôn ngữ** — chúng mô tả hành vi mà tác giả một dự án Verum có thể cấu hình
một cách hợp lý, chứ không phải các tham số bộ giải nội bộ của bộ thích ứng. Việc tinh chỉnh
đặc thù cho từng bộ thích ứng thuộc về bề mặt cấu hình riêng của bộ thích ứng đó.

### `RefinementConfig` — kiểm chứng kiểu tinh chỉnh {#refinementconfig-refinement-type-verification}

Được dùng bởi `RefinementChecker::check_with_smt` và `verify_refinement_with_assumptions`
cho các truy vấn kiểu con tinh chỉnh (`T{φ1} <: T{φ2} iff φ1 ⇒ φ2`).

| Trường | Mặc định | Tác dụng |
|--------|---------:|----------|
| `enable_smt` | `true` | Bật/tắt đường dẫn SMT; khi là `false`, lùi về bao hàm chỉ theo cú pháp. |
| `timeout_ms` | `100` | Ngân sách thời gian cho mỗi truy vấn. |
| `enable_cache` | `true` | Lưu đệm các điều kiện kiểm chứng (VC) theo dấu vân tay SHA-256. |
| `max_cache_size` | `10 000` | Giới hạn kích thước bảng bộ đệm; các mục cũ nhất bị đẩy ra khi tràn. |

Thời gian chờ đi tới lớp SMT thông qua hàm đặt thời gian chờ định kiểu của trait bộ thích ứng,
chứ không phải bằng cách ghi các khóa tham số đặc thù của bộ giải từ phía bộ kiểm chứng.

### `QEConfig` — khử lượng từ {#qeconfig-quantifier-elimination}

Được dùng bởi `QuantifierEliminator` cho tổng hợp bất biến, tính toán tiền điều kiện
yếu nhất và phép chiếu tinh chỉnh.

| Trường | Mặc định | Tác dụng |
|--------|---------:|----------|
| `timeout_ms` | `5 000` | Ngân sách thời gian cho mỗi truy vấn. |
| `use_qe_lite` | `true` | Đường nhanh QE cho số học tuyến tính. |
| `use_qe_sat` | `true` | QE có tiền xử lý SAT cho các công thức nặng tính Boolean. |
| `use_model_projection` | `true` | Phép chiếu dựa trên mô hình cho các trường hợp phi tuyến. |
| `use_skolemization` | `true` | Phương án dự phòng Skolem hóa. |
| `simplify_level` | `2` | Chuỗi rút gọn tăng dần (`0` bỏ qua, `1` rút gọn, `2` rút gọn + lan truyền, `3+` thêm rút gọn theo ngữ cảnh). |

### `InterpolationConfig` — nội suy Craig {#interpolationconfig-craig-interpolation}

Được dùng bởi `InterpolationEngine` cho kiểm chứng hợp thành và tổng hợp
bất biến quy nạp.

| Trường | Mặc định | Tác dụng |
|--------|----------|----------|
| `algorithm` | `MBI` | `McMillan` / `Pudlak` / `Dual` / `Symmetric` / `MBI` / `PingPong` / `Pogo`. |
| `strength` | `Balanced` | `Weakest` (Pudlák) / `Strongest` (McMillan) / `Balanced` / `ModelBased`. |
| `simplify` | `true` | Chạy bộ rút gọn biểu thức nội suy trên kết quả. |
| `timeout_ms` | `5 000` | Ngân sách thời gian cho mỗi truy vấn. |
| `quantifier_elimination` | `true` | Khi là `false`, phép chiếu bỏ qua QE — nửa `A ⇒ I` của McMillan vẫn đúng đắn (sound); nửa `I ∧ B ⇒ ⊥` bị giảm độ chính xác. |
| `max_projection_vars` | `100` | Từ chối phép chiếu MBI khi tập loại bỏ vượt quá ngưỡng này — bùng nổ hàm mũ theo số biến ở một số lý thuyết. |

### `StaticVerificationConfig` — kiểm chứng biên / an toàn {#staticverificationconfig-bounds-safety-verification}

Được dùng bởi `StaticVerifier` để loại bỏ các phép kiểm tra lúc chạy tại thời điểm biên dịch.

| Trường | Mặc định | Tác dụng |
|--------|---------:|----------|
| `timeout_ms` | `30 000` | Thời gian thực tế (wall-clock) toàn cục cho bộ kiểm chứng. |
| `constraint_timeout_ms` | `100` | Ngân sách thời gian cho từng ràng buộc. |
| `enable_proofs` | `true` | Yêu cầu sinh chứng minh. |
| `enable_unsat_cores` | `true` | Trích xuất các lõi không thỏa mãn tối thiểu. |
| `minimize_cores` | `true` | Lặp để tìm lõi tối thiểu. |
| `enable_caching` | `true` | Tra cứu bộ đệm chứng minh. |
| `max_cache_size` | `10 000` | Giới hạn số mục trong bộ đệm chứng minh. |
| `auto_tactics` | `true` | Dùng cơ chế tự động chọn chiến thuật của bộ thích ứng. |
| `memory_limit_mb` | `4096` | Trần bộ nhớ toàn tiến trình. |

### `SubsumptionConfig` — bao hàm kiểu con tinh chỉnh {#subsumptionconfig-refinement-subtyping}

Được dùng nội bộ bởi `SubsumptionChecker`.

| Trường | Mặc định | Tác dụng |
|--------|---------:|----------|
| `cache_size` | `10 000` | Giới hạn LRU trên bộ đệm kết quả bao hàm. |
| Thời gian chờ truy vấn bao hàm | `100` ms | Ngân sách mỗi truy vấn trên `SubsumptionConfig`; tự động cập nhật bất cứ khi nào `[verify].solver_timeout_ms` hoặc `RefinementConfig.timeout_ms` thay đổi. |

### `BisimulationConfig` — song mô phỏng đồng quy nạp {#bisimulationconfig-coinductive-bisimulation}

Được dùng bởi `BisimulationChecker` cho các phép kiểm tra quan sát hữu hạn. Giới hạn
khai triển hoặc một bao đóng đệ quy chưa phân giải sẽ trả về `Unknown`. Các lược đồ kiểu
không thiết lập được chứng minh điểm bất động lớn nhất hay tính sinh sản. Với các mô hình
có kiểu tường minh, xem [đồng quy nạp trên mô hình định kiểu](../verification/solver-tuning.md#coinduction-over-a-typed-model).

| Trường | Mặc định | Tác dụng |
|--------|----------|----------|
| `max_depth` | `100` | Giới hạn cứng đối với độ sâu khai triển hàm hủy đệ quy. |
| `timeout_ms` | `30 000` | Ngân sách thời gian cho mỗi truy vấn. |
| `generate_counterexamples` | `true` | Khi là `false`, để trống ô phản ví dụ nhằm tiết kiệm công sức định dạng. |
| `infinite_strategy` | `BoundedUnfolding` | Một trong các giá trị `BoundedUnfolding` / `CoinductiveHypothesis` / `GreatestFixpoint` / `Hybrid`. |

### `SepLogicConfig` — logic tách {#seplogicconfig-separation-logic}

Được dùng bởi `SepLogicEncoder` để kiểm chứng hình dạng heap.

| Trường | Mặc định | Tác dụng |
|--------|---------:|----------|
| `entailment_timeout_ms` | `5 000` | Ngân sách cho mỗi phép kéo theo (entailment). |
| `max_unfolding_depth` | `10` | Giới hạn độ sâu khai triển vị từ đệ quy. |
| `enable_frame_inference` | `true` | Bật/tắt `infer_frame`; khi là `false`, trả về lỗi có kiểu để bên gọi chỉ cần tính hợp lệ của phép kéo theo bỏ qua bước tính phần dư. |

### `UnsatCoreConfig` — trích xuất lõi không thỏa mãn tối thiểu {#unsatcoreconfig-minimal-unsat-core-extraction}

Được dùng bởi `UnsatCoreExtractor`.

| Trường | Mặc định | Tác dụng |
|--------|---------:|----------|
| `minimize` | `true` | Lặp để tìm một lõi tối thiểu. |
| `quick_extraction` | `false` | Đánh đổi tính tối thiểu để lấy tốc độ. |
| `max_iterations` | `100` | Giới hạn số lần lặp tối thiểu hóa. |
| `timeout_ms` | `10 000` | Ngân sách cho mỗi lần trích xuất. |
| `proof_based` | `false` | Dùng API chứng minh của bộ thích ứng thay vì theo dõi giả thiết. |

### `ParallelConfig` — danh mục song song + chia để trị lập phương {#parallelconfig-portfolio-cube-and-conquer}

Được dùng bởi `ParallelSolver` cho việc giải đa chiến lược / đa luồng.

| Trường | Mặc định | Tác dụng |
|--------|----------|----------|
| `num_workers` | `cpus()` | Số lượng luồng. |
| `strategies` | `default_strategies()` | Danh sách chiến lược theo từng worker. |
| `timeout_ms` | `30 000` | Thời gian chờ toàn cục. |
| `enable_sharing` | `true` | Cổng chính cho mọi trao đổi xuyên worker. |
| `enable_lemma_exchange` | `true` | Cổng theo tính năng; chỉ có hiệu lực khi `enable_sharing` cũng là `true`. |
| `race_mode` | `true` | Worker có kết luận đầu tiên sẽ kết thúc các worker còn lại. |
| `lemma_exchange_interval_ms` | `500` | Tần suất các worker trao đổi mệnh đề đã học. |
| `max_lemmas_per_exchange` | `10` | Giới hạn kích thước dữ liệu mỗi vòng trao đổi. |
| `enable_cube_and_conquer` | `false` | Phân hoạch không gian tìm kiếm. |
| `cubes_per_worker` | `4` | Mục tiêu phân hoạch. |

### `OptimizerConfig` — tối ưu hóa MaxSAT / Pareto {#optimizerconfig-maxsat-pareto-optimisation}

Được dùng bởi `SmtOptimizer` để tối ưu hóa ràng buộc mềm.

| Trường | Mặc định | Tác dụng |
|--------|----------|----------|
| `incremental` | `true` | Bật/tắt thao tác phạm vi `push` / `pop`. Khi là `false`, `push` / `pop` là các lệnh rỗng (đi theo cặp để ngăn xếp luôn cân bằng). |
| `max_solutions` | `Some(100)` | Trần cho việc liệt kê biên Pareto — là một giới hạn, không phải vô hạn. |
| `timeout_ms` | `30 000` | Ngân sách thời gian cho mỗi truy vấn. |
| `enable_cores` | `true` | Trích xuất lõi không thỏa mãn phục vụ gỡ lỗi ràng buộc mềm. |
| `method` | `Lexicographic` | Một trong các giá trị `Lexicographic` / `Pareto` / `Independent` / `Box`. |

### `CacheConfig` — bộ đệm kết quả kiểm chứng {#cacheconfig-verification-result-cache}

Được dùng bởi `VerificationCache` để tái sử dụng kết quả SMT giữa các lần build.

| Trường | Mặc định | Tác dụng |
|--------|----------|----------|
| `max_size` | `2 000` | Trần số mục theo LRU. |
| `max_size_bytes` | `500 MB` | Trần dung lượng bộ nhớ. |
| `ttl` | `30 days` | Thời hạn hết hiệu lực của kết quả. |
| `statistics_driven` | `true` | Khi là `false`, lưu đệm mọi thứ; khi là `true`, kiểm soát việc chèn dựa trên thống kê công việc từng truy vấn (quyết định / xung đột / thời gian chạy) để các truy vấn tầm thường không làm ô nhiễm bộ đệm. |
| `min_decisions_to_cache` | `1 000` | Ngưỡng cho cổng dựa trên thống kê. |
| `min_conflicts_to_cache` | `100` | Ngưỡng cho cổng dựa trên thống kê. |
| `min_solve_time_ms` | `100` | Ngưỡng cho cổng dựa trên thống kê. |

## Kết nối xuyên tầng {#wiring-layers}

Cùng một thiết lập khái niệm có thể cần được kết nối qua nhiều tầng vì các bên gọi
có thể tự ý tắt/bật độc lập. Bộ kiểm chứng tuân theo hệ phân cấp sau khi luồn một
tham số tinh chỉnh đi qua:

```text
ý định của bên gọi (cờ CLI / verum.toml / thuộc tính @verify)
    ↓
Tùy chọn mức phiên (CompilerOptions)
    ↓
Cấu hình pha (ví dụ: VerificationPhaseConfig)
    ↓
Cấu hình hệ thống con (ví dụ: RefinementConfig)
    ↓
Hàm đặt trên trait bộ thích ứng (định kiểu; không bao giờ dùng khóa tham số bộ giải thô)
```

Khi một nút cấu hình đã được ghi tài liệu nhưng bị thiếu một tầng trong chuỗi này,
trường đó sẽ trở nên **vô tác dụng (inert)** — nó có vẻ cấu hình được nhưng các tầng
bên dưới bỏ qua thay đổi. CI của bộ kiểm chứng ghim chặt mọi trường cấu hình bằng các
nhánh kiểm thử có-kích-hoạt / không-kích-hoạt đi theo cặp để việc đấu nối thiếu sót
luôn gây lỗi kiểm thử cứng, chứ không bị bỏ qua trong im lặng.

## Xem thêm {#see-also}

- **[Kiểm chứng → Định tuyến SMT](/vi/docs/verification/smt-routing)** —
  chính sách định tuyến hướng người dùng.
- **[Kiểm chứng → Phản chiếu tinh chỉnh](/vi/docs/verification/refinement-reflection)**
  — những hàm nào được phản chiếu và chúng biến thành gì.
- **[Kiểm chứng → Chứng minh](/vi/docs/verification/proofs)** —
  DSL chiến thuật.
- **[Tham chiếu → verum.toml](/vi/docs/reference/verum-toml)** —
  cách các trường trong manifest ánh xạ vào các cấu hình này.
