---
sidebar_position: 13
title: "Fuzz thuộc tính"
description: "Kiểm thử fuzz thuộc tính kết hợp đột biến và sinh mẫu trên tập hạt giống bộ chuẩn chính tắc. Mỗi lần lặp chọn một hạt giống, lấy mẫu chuỗi đột biến gồm 1–3 phần tử, áp dụng và chạy biến thể qua sổ đăng ký nhân mặc định (Khe A / B / C). Các bất đồng được tự động thu gọn về ca lỗi tối thiểu; độ lệch lấy mẫu được quan sát qua đo đạc độ phủ theo đột biến, theo hạt giống và phân bố độ dài chuỗi."
locale: "vi"
canonicalId: "architecture/property-fuzz"
canonicalSha256: "2cc10259523cf037"
slug: "/vi/docs/architecture/property-fuzz"
---

# Fuzz thuộc tính {#property-fuzz}

> Trạng thái: cổng CI chịu tải chính (load-bearing). 500 lần lặp fuzz cho mỗi
> bản phát hành. Các bất đồng tự động thu gọn về ca lỗi tối thiểu để phân loại;
> đo đạc độ phủ làm lộ độ lệch lấy mẫu khi cổng kiểm tra đạt.

## Bắt đầu nhanh {#quick-start}

Chạy một thuộc tính đối hợp đại số tất định (`reverse(reverse(xs)) == xs`) tiêu biểu cho các bất biến kiểm thử thuộc tính và fuzz của Verum:

```verum
/// Deterministic property invariant: reversing a list twice restores the original sequence.
fn reverse_ints(xs: &List<Int>) -> List<Int> {
    let mut out: List<Int> = List.new();
    let mut i = xs.len();
    while i > 0 {
        i = i - 1;
        out.push(xs[i]);
    }
    out
}

fn main() {
    let orig: List<Int> = [3, 1, 4, 1, 5];
    let rev = reverse_ints(&orig);
    let twice = reverse_ints(&rev);
    assert_eq(twice, orig);
    print(f"property-fuzz involution ok: len={twice.len()}");
}
```

## 1. Tại sao cổng kiểm tra này tồn tại {#1-why-this-gate-exists}

Bộ chuẩn chính tắc 24 chứng chỉ (canonical 24-cert battery) kiểm tra bề mặt được
tuyển chọn — những hình thái mà tác giả nhân đã nghĩ tới để thử nghiệm. Nhưng một
nhân có thể khớp trên mọi chứng chỉ được tuyển chọn mà vẫn phân kỳ trên một trường hợp
góc cạnh mà người tuyển chọn chưa từng cân nhắc. Hai nhân khác nhau về thuật toán nhưng
dùng chung một đường từ chối nhanh (fast-rejection path) là điểm mù kinh điển: cả hai
cùng từ chối sớm trên cùng một họ biểu thức sai dạng và trông giống hệt nhau, trong khi
lại khác biệt tinh vi trên các hình thái gần-định-kiểu-đúng (near-well-typed).

**Fuzz thuộc tính** là phần bổ trợ cho phần đuôi dài (long-tail): nó lấy các chứng chỉ
thuộc nhánh chấp nhận của bộ chuẩn chính tắc làm **hạt giống** (seed), áp dụng các
đột biến cấu trúc (1–3 đột biến mỗi lần lặp), và chạy từng biến thể qua mọi nhân đã
đăng ký. Bất biến thuộc tính là:

> *Với mọi biến thể, mọi nhân đã đăng ký đều đi đến cùng một
> phán quyết (chấp nhận hoặc từ chối).*

Bất đồng chính là tín hiệu thất bại kiểm toán — một lỗi triển khai nhân chính là
trường hợp đó. Toàn bộ 500 lần lặp thực thi hoàn toàn trong tiến trình (in-process)
không cần phụ thuộc ngoài, giữ cho cổng này nhẹ nhàng trong CI.

Cổng này bổ trợ cho
[`--differential-kernel`](./three-kernel-differential.md) (chạy bộ chuẩn chính tắc
*được tuyển chọn* qua cùng sổ đăng ký)
và [`--differential-lean-checker`](./differential-lean-checker.md)
(chạy bộ chuẩn được tuyển chọn xuyên ngôn ngữ Rust↔Lean).

## 2. Kiến trúc {#2-architecture}

```
        seed_certificates() (15 chứng chỉ chính tắc nhánh chấp nhận +
                             1 hạt giống tổ hợp K dựng tay sâu hơn = 16 hạt giống)
                       ↓
     [iteration N — seed[N % seeds.len()]]
                       ↓
     sample_mutation_chain(rng, MAX_MUTATION_CHAIN_LEN=3)
                       ↓
        chain = [m₁, m₂, m₃]    ← 1–3 đột biến từ văn phạm gồm 11 phép
                       ↓
     apply_mutation_chain(seed, chain)
                       ↓
     mutant : Certificate
                       ↓
     KernelRegistry::default().verify_all(&mutant)
                       ↓
        MultiVerdict { agreement: Incomplete|Unanimous|UnanimousReject|Disagreement }
                       ↓
     ┌── Unanimous → coverage++  ─────────────────────────┐
     ├── UnanimousReject → coverage++  ───────────────────┤
     └── Disagreement → SHRINK ──────────────────────────►│
                       ↓                                   │
            shrink_disagreement(registry, seed, chain)     │
                       ↓                                   │
            ShrinkReport { minimal_chain, steps_taken }    │
                       ↓                                   │
                       └───────────────────────────────────┘
                       ↓
     FuzzCampaignReport (các phán quyết + báo cáo thu gọn + độ phủ)
```

## 3. Danh sách hạt giống {#3-seed-roster}

Tập hạt giống được lấy từ **các chứng chỉ nhánh chấp nhận của bộ chuẩn chính tắc** —
15 chứng chỉ mà mọi nhân đã đăng ký đều chấp nhận. Nhờ vậy tập hạt giống được dùng
chung với `--differential-kernel`: một hồi quy ở bất kỳ cổng nào đều thử thách
cùng một bề mặt biểu thức.

Được bổ sung thêm một hạt giống dựng tay — **tổ hợp K** (K combinator,
`λA. λB. λa. λ_. a` có kiểu `ΠA. ΠB. Πa. Π_. A`) — với độ lồng 4 binder, sâu hơn
bất kỳ mẫu nào trong bộ chuẩn chính tắc. Điều này giúp các chuỗi đột biến có đủ không
gian để chạm tới những hình thái mới mà các hạt giống chính tắc nông không thể tự tạo ra.

Tổng cộng: 16 hạt giống. Thêm một chứng chỉ nhánh chấp nhận mới vào bộ chuẩn chính tắc
sẽ tự động thêm nó vào danh sách hạt giống fuzz.

## 4. Văn phạm đột biến {#4-mutation-grammar}

11 phép đột biến bao phủ các cạnh chịu tải chính của nhân:

| Đột biến | Tác động | Hệ quả điển hình |
|----------|----------|------------------|
| `LiftAllUniverses { delta }` | Cộng `delta` vào mọi `Universe(level)` ở CẢ biểu thức (term) và kiểu (type), đi qua các hạng tử `Concrete` của `Level::Succ`/`Max` | Thường bảo toàn tính định kiểu được (kiểm tra tính tích lũy - cumulativity) |
| `LiftTermUniversesOnly { delta }` | Chỉ nâng các vũ trụ (universe) phía biểu thức | Thường làm hỏng — cả hai nhân PHẢI từ chối giống hệt nhau |
| `LiftClaimedTypeUniversesOnly { delta }` | Chỉ nâng các vũ trụ phía kiểu | Thường làm hỏng — tương tự |
| `ReplaceTermWithUniverseZero` | Thay biểu thức bằng `Universe(Concrete(0))` | Thường làm hỏng |
| `ReplaceClaimedTypeWithUniverseZero` | Thay kiểu bằng `Universe(Concrete(0))` | Thường làm hỏng |
| `ReplaceTermWithFreeVariable { idx }` | Thay biểu thức bằng `Var(idx)` (biến tự do trong ngữ cảnh rỗng) | PHẢI từ chối với lỗi `UnboundVariable` |
| `AppToNonFunction` | Bọc biểu thức trong `App(term, Universe(0))` | PHẢI từ chối (áp dụng `App` lên phần tử không phải hàm) |
| `WrapTermInExtraLam { domain }` | Bọc biểu thức thêm một lớp lambda phụ | Thường làm hỏng (kiểu của biểu thức thay đổi) |
| `SwapTermAndType` | Hoán đổi hai trường `term` và `claimed_type` | Thường làm hỏng |
| `PiDomainToUniverseZero` | Thay miền của Pi-binder trên cùng bằng `Universe(0)` | Thường làm hỏng tính tương thích của phần thân |
| `LamDomainToUniverseZero` | Thay miền của Lam-binder trên cùng bằng `Universe(0)` | Thường làm hỏng |

Một **chuỗi đột biến** (mutation chain) gồm 1–3 đột biến được áp dụng tuần tự.
Các chuỗi > 3 bị bão hòa (đột biến ngừng tạo ra hình thái mới) và gây lãng phí
ngân sách CI. `MAX_MUTATION_CHAIN_LEN = 3` là hằng số quy định giới hạn này.

## 5. Tính tất định và khả năng tái lập {#5-determinism-reproducibility}

Bộ sinh số giả ngẫu nhiên (PRNG) là xorshift64* được khởi tạo bởi hằng số `base_seed`
của chiến dịch (`0xA174_F022_5EE7_DEAD`). Không phụ thuộc vào crate `rand` — nhân
giữ bề mặt phụ thuộc ở mức tối thiểu.

**Cùng seed → cùng dãy biến thể.** Một bất đồng phát hiện trên CI có thể được khoanh
vùng (bisect) bằng cách chạy lại cục bộ với seed đã ghi nhận; bộ ba chính xác
`(iteration, seed_index, chain_tags)` trong báo cáo kiểm toán xác định duy nhất
biến thể gây lỗi.

## 6. Thu gọn (Shrinking) {#6-shrinking}

Khi phát hiện một bất đồng, khung kiểm thử (harness) **tự động thu gọn** chuỗi đột
biến về một ca lỗi tối thiểu.

Thuật toán: loại bỏ tham lam từng phần tử một, lặp lại tới điểm bất động (fixpoint).
Ở mỗi bước thử loại bỏ một đột biến khỏi chuỗi (tại mọi vị trí) và chạy lại qua sổ
đăng ký. Phép loại bỏ đầu tiên *bảo toàn* được bất đồng sẽ trở thành chuỗi mới; tiếp tục
lặp. Thuật toán dừng khi không còn phép loại bỏ đơn lẻ nào bảo toàn được bất đồng.

Với `MAX_MUTATION_CHAIN_LEN = 3`, quá trình này tốn tối đa 6 lần gọi sổ đăng ký cho
mỗi lần thu gọn — chi phí không đáng kể so với ngân sách thời gian chạy CI.

Một chuỗi bị thu gọn về rỗng là lớp lỗi ưu tiên cao nhất: riêng hạt giống đã gây
bất đồng, nghĩa là sự sai lệch triển khai nhân tồn tại ngay trên bề mặt được tuyển chọn
*chưa qua đột biến*. Trường hợp này được báo cáo riêng biệt trong đầu ra kiểm toán.

## 7. Đo đạc độ phủ {#7-coverage-instrumentation}

Ba trục độ phủ được ghi nhận cho mọi chiến dịch:

* **`per_mutation_hits`** — số lần trúng theo từng thẻ đột biến. Một đột biến
  có số lần trúng bằng 0 qua 500 lần lặp là dấu hiệu đáng ngờ (nhiều khả năng do
  lỗi ở `sample_mutation` hoặc đổi tên thẻ).
* **`per_seed_hits`** — số lần trúng theo từng chỉ số hạt giống. Trong một chiến
  dịch 500 lần lặp trên 16 hạt giống, mỗi hạt giống cần có ≈ 31 lần trúng (lập lịch
  xoay vòng round-robin).
* **`chain_length_distribution`** — biểu đồ tần suất độ dài chuỗi quan sát được.
  Chỉ số `i` lưu số lần lặp có chuỗi độ dài `i+1`. Phân bố phải xấp xỉ đồng đều
  trên `1..=MAX_MUTATION_CHAIN_LEN`.

Các số liệu này được hiển thị ở đầu ra định dạng văn bản thuần khi cổng **đạt** —
giúp phát hiện độ lệch lấy mẫu trước khi nó che giấu một lỗi nhân.

## 8. Các lỗi mà cổng này được thiết kế để phát hiện {#8-defects-this-gate-is-designed-to-catch}

Các lớp lỗi mà cổng này bắt được mà `--differential-kernel` (bộ chuẩn tuyển chọn)
không thể phát hiện:

* **Dịch de Bruijn sai trong một nhân** — một phép dịch tự nhất quán với chính nó
  nhưng bất đồng với một nhân dựa trên closure. Các chuỗi đột biến nâng các vũ trụ
  lên sâu sẽ kích hoạt chuỗi dịch liên hoàn.
* **Lỗi lệch một đơn vị (off-by-one) trong số học vũ trụ** — mọi chuỗi mở đầu
  bằng `LiftAllUniverses` đều thăm dò bậc thang vũ trụ.
* **Sai lệch tương đương η (η-equivalence drift)** — `WrapTermInExtraLam` tạo ra
  các hình thái η-redex; một nhân thiếu tương đương η sẽ phân kỳ.
* **Bắt giữ biến khi thay thế (substitution-capture) trên các binder bị che khuất** —
  việc viết lại miền liên tiếp (`PiDomainToUniverseZero` rồi `WrapTermInExtraLam`)
  tạo ra đúng mẫu che khuất đó.

## 9. Chạy cục bộ {#9-running-locally}

```bash
verum audit --differential-kernel-fuzz

# Đầu ra JSON (chi tiết đầy đủ về bất đồng + ma trận độ phủ).
verum audit --differential-kernel-fuzz --format json
```

Đầu ra (trích đoạn — khi cổng đạt):

```
Differential-kernel fuzz — mutation-based property testing
──────────────────────────────────────────────────────────
Iterations:            500
Base seed:             0xa174f0225ee7dead
Registered kernels:    proof_checker, proof_checker_nbe, kernel_v0
Unanimous accept:      X
Unanimous reject:      Y
✓ Disagreements:       0

Mutation coverage:
  app_to_non_function                       ~45
  lam_domain_to_universe_zero               ~45
  lift_all_universes                        ~45
  lift_claimed_type_universes_only          ~45
  ... (11 mutations, all > 0)

Chain-length distribution: len=1 → 167  len=2 → 167  len=3 → 166
```

## 10. Tích hợp vào CI {#10-wiring-in-ci}

Là một phần của `verum audit --bundle`. Không phụ thuộc ngoài — chạy hoàn toàn
bằng Rust trong tiến trình.

```yaml
- name: Property fuzz over kernel registry
  run: verum audit --differential-kernel-fuzz
```

## 11. Bảo trì {#11-maintenance}

**Thêm hạt giống**: nối thêm một chứng chỉ nhánh chấp nhận vào bộ chuẩn chính tắc.
Danh sách hạt giống fuzz sẽ tự động nhận nó.

**Thêm đột biến**:

1. Thêm một biến thể vào enum `Mutation` trong mô-đun differential-fuzz.
2. Triển khai nhánh `apply_mutation` của nó.
3. Mở rộng thẻ chẩn đoán ổn định của biến thể.
4. Mở rộng `sample_mutation` để bốc trúng nó.
5. Chạy `verum audit --differential-kernel-fuzz`; thẻ mới phải xuất hiện trong
   ma trận độ phủ với số lần trúng khác không.

**Phân loại xử lý một bất đồng**:

1. Đọc chi tiết bất đồng + chuỗi tối thiểu đã thu gọn từ báo cáo kiểm toán.
2. Tái dựng biến thể bằng cách áp dụng chuỗi tối thiểu lên `seed_certificates()[seed_index]`.
3. Chạy từng bước các nhân bị bất đồng một cách độc lập — nhân nào đưa ra phán quyết
   sai theo các quy tắc định kiểu trong `crates/verum_kernel/src/proof_tree.rs` và
   `crates/verum_proof/src/proof_checker.rs` chính là nơi chứa lỗi.
4. Thêm một chứng chỉ hồi quy phản chiếu biến thể tối thiểu vào bộ chuẩn chính tắc
   để lỗi không bao giờ âm thầm tái diễn.

## 12. Tham chiếu chéo {#12-cross-references}

- [Nhân tin cậy](./trusted-kernel.md) — Khe A.
- [Đối chiếu vi phân ba nhân](./three-kernel-differential.md) —
  cổng chị em dùng bộ chuẩn tuyển chọn (cùng sổ đăng ký, khác phân bố đầu vào).
- [Trình kiểm tra vi phân Lean](./differential-lean-checker.md) —
  phần bổ trợ xuyên ngôn ngữ.
- [Bề mặt CLI `verum audit`](../tooling/cli.md#kernel-soundness-band-13-gates)
  — bảng đầy đủ các cờ kiểm toán.
