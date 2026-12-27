---
sidebar_position: 7
title: Danh sách cầu nối Diakrisis
description: "Bề mặt ranh giới tin cậy — các thừa nhận tường minh có tên đưa các kết quả lý thuyết kiểu bị chặn bởi bản tiền ấn vào nhân Verum."
locale: "vi"
canonicalId: "verification/diakrisis-bridge-roster"
canonicalSha256: "480f10170612960f"
slug: "/vi/docs/verification/diakrisis-bridge-roster"
---

# Danh sách cầu nối Diakrisis {#diakrisis-bridge-roster}

Cơ chế **cầu nối Diakrisis** làm cho các phụ thuộc vào bản tiền ấn trong
nhân Verum trở nên **tường minh tại bề mặt nhân** thay vì âm thầm nằm
trong các thân chứng minh. Mỗi thừa nhận cầu nối gọi tên một kết quả
Diakrisis cụ thể (số mục + số định lý) và được hiển thị qua dấu vết
kiểm toán [`BridgeAudit`](#bridgeaudit-api).

## Bắt đầu nhanh {#quick-start}

Mô hình hóa một bản ghi danh sách cầu nối ghép cặp từng định danh cầu nối với phán quyết giải tỏa của nó:

```verum
/// Bridge witness record pairing a named bridge entry with its verification verdict.
type BridgeVerdict is Proved | Pending;

type BridgeEntry is {
    id: Text,
    verdict: BridgeVerdict,
};

fn count_proved(entries: &List<BridgeEntry>) -> Int {
    let mut n = 0;
    let mut i = 0;
    while i < entries.len() {
        if entries[i].verdict is BridgeVerdict.Proved {
            n = n + 1;
        }
        i = i + 1;
    }
    n
}

fn main() {
    let roster: List<BridgeEntry> = [
        BridgeEntry { id: "B01", verdict: BridgeVerdict.Proved },
        BridgeEntry { id: "B02", verdict: BridgeVerdict.Proved },
    ];
    let proved = count_proved(&roster);
    assert_eq(proved, 2);
    print(f"diakrisis-bridge roster proved = {proved}/{roster.len()}");
}
```

## Tại sao cần cầu nối? {#why-bridges}

Khi một nhân chứng minh gặp phải một nghĩa vụ lý thuyết kiểu nằm ngoài
phân mảnh khả quyết của nó, lựa chọn nhị phân giữa **từ chối** (chứng
minh thất bại) và **âm thầm thừa nhận** (một giả định ngầm giải quyết
mục tiêu) đều không đạt yêu cầu đối với một trình hỗ trợ chứng minh có
thể kiểm toán.

Các thừa nhận cầu nối có tên cung cấp lựa chọn thứ ba: nhân ghi nhận
CỤ THỂ kết quả Diakrisis nào đang được thừa nhận, phân loại chế độ khả
quyết thuật toán của nó, tạo ra dấu vết kiểm toán có cấu trúc và đưa
phụ thuộc này ra cho kiểm toán viên tuyến dưới qua
`verum audit --bridge-admits`.

## Danh sách {#roster}

Bản kiểm kê đầy đủ các thừa nhận cầu nối trong
`verum_kernel::diakrisis_bridge::BridgeId` tuân theo phép chia ba khả
quyết Diakrisis §16 (`DecidableOnDConv`, `UndecidableRequiresWitness`,
và `ConditionalAxiom`):

| `BridgeId` | Chuỗi kiểm toán | Chế độ khả quyết | Kết quả Diakrisis | Bên tiêu thụ trong nhân |
|---|---|---|---|---|
| `ConfluenceOfModalRewrite` | `diakrisis-16.10` | `DecidableOnDConv` | Định lý 16.5 & 16.10 (tính hội tụ viết lại mô-đun trên `D_conv`) | `verum_kernel::round_trip::canonical_form` |
| `QuotientCanonicalRepresentative` | `diakrisis-16.10-dconv` | `DecidableOnDConv` | Định lý 16.5 & 16.10 (đại diện chuẩn tắc thương được cổng hóa vào `D_conv`) | `admit_quotient_canonical_representative` / `select_quotient_representative` |
| `GeneralGaugeEquivalenceWitness` | `diakrisis-16.7-witness` | `UndecidableRequiresWitness` | Định lý 16.7 (tính bất khả quyết của `~_gauge` tổng quát) + Định lý 16.6 (kiểm tra chứng kiến `Σ₁`) | `admit_general_gauge_equivalence_with_witness` / `select_quotient_representative` |
| `CohesiveAdjunctionUnitCounit` | `diakrisis-14.3` | `ConditionalAxiom` | Định lý 14.3 (bộ ba liên hợp kết dính `(∫ ⊣ ♭ ⊣ ♯)`) | `admit_cohesive_adjunction_unit_counit` |
| `EpsMuTauWitness` | `diakrisis-A-3` | `ConditionalAxiom` | Mệnh đề 5.1 [C] / MSFS `(O-AC2)` / Tiên đề A-3 (chứng kiến `τ` của `σ_α / π_α`) | `verum_kernel::eps_mu::check_eps_mu_coherence_v3_final` |
| `DrakeReflectionExtended` | `diakrisis-131.L4` | `ConditionalAxiom` | Bổ đề 131.L4 (phản chiếu Drake mở rộng vượt quá `κ_2`) | `verum_kernel::universe_ascent::check_universe_ascent_v2` |

### Diakrisis 16.10 — Tính hội tụ của viết lại mô-đun {#diakrisis-16-10-confluence-of-modal-rewrite}

**Phát biểu** (bản tiền ấn, diễn giải lại): hệ thống viết lại trên các
toán tử mô-đun `Box`, `Diamond`, `Shape`, `Flat`, `Sharp` (các mô-đun
kết dính) là hội tụ và chuẩn tắc hóa được trên phân mảnh hội tụ
`D_conv` (Định nghĩa 16.3a, Định lý 16.5 & 16.10). Hai phép rút gọn
khác nhau của một biểu thức mang mô-đun trong `D_conv` gặp nhau tại
một dạng rút gọn chung tiếp theo.

**Lý do bị chặn bởi bản tiền ấn**: phép chứng minh dựa trên sự tương tác
của bộ ba liên hợp kết dính `(∫ ⊣ ♭ ⊣ ♯)` với phép tất yếu hóa
`Box`/`Diamond`, vốn thiếu một thuật toán tìm dạng rút gọn chung mang
tính cấu trúc bên trong nhân. Bản tiền ấn Diakrisis chứa phép chứng minh
này; nhân ghi nhận một thừa nhận cầu nối tường minh trong khi thuật toán
cấu trúc vẫn ở bên ngoài.

**Nơi được gọi**: `verum_kernel::round_trip::canonical_form` — khi ngân
sách lặp (`CANONICALIZE_ITERATION_BUDGET = 64`) cạn kiệt,
`admit_confluence_of_modal_rewrite` ghi nhận
`BridgeId::ConfluenceOfModalRewrite` (`diakrisis-16.10`).

**Lộ trình nâng cấp**: thay thế thân của
`admit_confluence_of_modal_rewrite` bằng phép tính tìm dạng rút gọn chung
mang tính cấu trúc sẽ chuyển các điểm gọi từng được thừa nhận từ
`audit = {diakrisis-16.10}` sang `audit = {}`, thu hẹp đơn điệu ranh giới
tin cậy.

### Diakrisis 16.10 (`D_conv`) — Đại diện chuẩn tắc thương {#diakrisis-16-10-dconv-quotient-canonical-representative}

**Phát biểu**: lựa chọn đại diện chuẩn tắc khả quyết cho
`Quotient(base, equiv)` **được cổng hóa nghiêm ngặt vào phân mảnh hội
tụ `D_conv`** (Định nghĩa 16.3a, Định lý 16.5 & 16.10).

**Ranh giới quan trọng**: cầu nối này TUYỆT ĐỐI KHÔNG được trích dẫn
Định lý 16.7. Định lý 16.7 chứng minh điều ngược lại — rằng tương đương
`~_gauge` tổng quát là bất khả quyết về mặt thuật toán ngay cả đối với
các lý thuyết tiên đề hóa hữu hạn (qua Novikov–Boone / Adian–Rabin).
Các trình bày tiên đề hóa hữu hạn tổng quát và đếm được đệ quy bị từ
chối bằng `QuotientSelectionError::UndecidableOutsideDConv` mà không
làm thay đổi `BridgeAudit`.

**Tiền điều kiện (`ConvergentFragmentCert`)**: `check_d_conv_membership`
và `admit_quotient_canonical_representative` xác minh cả ba yêu cầu của
Định nghĩa 16.3a trước khi ghi nhận `diakrisis-16.10-dconv`:

1. `presentation` là `EquationalPresentation::GroundCongruenceClosure`
   hoặc một `EquationalPresentation::ConvergentTrs` đã chứng nhận (các
   luật có hướng, chứng chỉ hội tụ khác rỗng và độ đo dừng có cơ sở tốt)
   — không bao giờ là `GeneralFinitelyAxiomatized` hay
   `RecursivelyEnumerable`.
2. `finite_skeleton_objects` là một bộ khung đối tượng hữu hạn khác rỗng
   cho `Syn_fin(α)`.
3. `gauge_orbit_bound` là một cận trên hữu hạn dương cho
   `|Orb_D(α)|`.

**Nơi được gọi**: `admit_quotient_canonical_representative` và điểm vào
thống nhất `select_quotient_representative` dưới
`QuotientSelectionGate::ConvergentDConv`.

### Diakrisis 16.7 / 16.6 — Chứng kiến tương đương chuẩn tắc tổng quát {#diakrisis-16-7-16-6-general-gauge-equivalence-witness}

**Phát biểu**: ngoài `D_conv`, tương đương `~_gauge` tổng quát là bất khả
quyết về mặt thuật toán (Định lý 16.7) và nhiều nhất là nửa khả quyết
`Σ₁` thông qua việc xác minh một chứng chỉ tương đương hữu hạn tường
minh (Định lý 16.6).

**Xác thực (`GaugeEquivalenceWitness`)**: các bên gọi ngoài `D_conv`
cung cấp một `GaugeEquivalenceWitness` mang hai đầu mút `(lhs, rhs)`,
`forward_morphism` / `inverse_morphism` khác rỗng, và các chứng kiến
2-ô khả nghịch `left_round_trip_cell` / `right_round_trip_cell` (từ chối
các kiến tạo `CoreTerm::PathTy` chưa được chứng minh và các đầu mút
`Refl(_)` không khớp thông qua
`QuotientSelectionError::InvalidGaugeWitness` mà không làm thay đổi
`BridgeAudit`).

**Nơi được gọi**: `admit_general_gauge_equivalence_with_witness` và
`select_quotient_representative` dưới
`QuotientSelectionGate::ExplicitGaugeWitness`, ghi nhận
`BridgeId::GeneralGaugeEquivalenceWitness` (`diakrisis-16.7-witness`).

### Diakrisis 14.3 — Đơn vị/đối đơn vị liên hợp kết dính {#diakrisis-14-3-cohesive-adjunction-unit-counit}

**Phát biểu**: tính tự nhiên của đơn vị/đối đơn vị cho bộ ba liên hợp
kết dính `(∫ ⊣ ♭ ⊣ ♯)`.

**Lý do bị chặn bởi bản tiền ấn**: cần thiết cho việc thu gọn
`Flat(Sharp(x))` và `Sharp(Flat(x))` ở phía liên hợp tương ứng.
Diakrisis 14.3 chứa phép chứng minh này.

**Nơi được gọi**: `admit_cohesive_adjunction_unit_counit` (chưa được
nối dây trong `canonical_form`; dành riêng cho các phép viết lại liên
hợp kết dính).

### Diakrisis A-3 — Chứng kiến τ K-Eps-Mu {#diakrisis-a-3-k-eps-mu-τ-witness}

**Phát biểu**: phép dựng chứng kiến `τ` cho `σ_α / π_α` đối với quy tắc
tự nhiên `K-Eps-Mu` (Mệnh đề 5.1 [C] / MSFS `(O-AC2)` / Tiên đề A-3).
Cụ thể: cho một 2-hàm tử `M` và một khớp nối `α`, dựng tương đương tự
nhiên `τ : ε ∘ M ≃ A ∘ ε`.

**Lý do bị chặn bởi bản tiền ấn**: chứng kiến là cấu xạ `Code_S` kết hợp
với tính tự nhiên `Perform_{ε_math}` thông qua Tiên đề A-3. Bản tiền ấn
chứa phép dựng đầy đủ; việc cơ giới hóa bên trong nhân đang chờ thực
hiện.

**Nơi được gọi**: `verum_kernel::eps_mu::check_eps_mu_coherence_v3_final`
ghi nhận `EpsMuTauWitness` (`diakrisis-A-3`) cho các hình vuông tự nhiên
chuẩn tắc phi đồng nhất sau khi các cổng cấu trúc khả quyết chấp nhận.

**Phạm vi bao phủ của cổng khả quyết**: các cổng bảo toàn độ sâu, bảo
toàn biến tự do và bất biến chuẩn tắc hóa β là khả quyết và không gọi
cầu nối — chúng bao phủ phân mảnh khả quyết lõi cộng với các trường hợp
con đồng nhất `K-Adj-Unit/Counit`.

### Diakrisis 131.L4 — Phản chiếu Drake mở rộng {#diakrisis-131-l4-extended-drake-reflection}

**Phát biểu**: phản chiếu Drake `κ_n → κ_n` tại các tầng bất khả đạt
tùy ý `n ≥ 3`, vượt ra ngoài cận chặt `κ_2` của Định lý 134.T.

**Lý do bị chặn bởi bản tiền ấn**: Định lý 134.T thiết lập rằng vũ trụ
`κ_2` là đủ cho mô hình ngăn xếp `(∞,2)`; Bổ đề 131.L4 mở rộng tính
đóng phản chiếu Drake lên các tầng tháp `κ` cao hơn thông qua một lập
luận nâng bậc nhiều bước vốn chưa được cơ giới hóa trong nhân.

**Nơi được gọi**: `verum_kernel::universe_ascent::check_universe_ascent_v2`
thừa nhận điều này cho mọi phép nâng bậc liên quan đến `KappaN(n)` với
`n ≥ 3` hoặc các bước nhảy nhiều tầng `κ_s → κ_t` với `t > s + 1`.

## API BridgeAudit {#bridgeaudit-api}

Dấu vết kiểm toán là `verum_kernel::diakrisis_bridge::BridgeAudit`.
Bề mặt của nó:

`BridgeAudit` là một bộ thu thập kiểm toán mờ (opaque) với các thao tác
sau:

| Thao tác | Tác dụng |
|---|---|
| `new()` | Khởi tạo một bản kiểm toán rỗng. |
| `record(bridge, context)` | Ghi nhật ký rằng `bridge` đã được thừa nhận tại `context`. Lũy đẳng trên các cặp `(bridge, context)`. |
| `admits()` | Trả về các mục `BridgeAdmit` đã ghi nhận theo thứ tự chèn. |
| `is_decidable()` | Trả về `true` khi và chỉ khi dấu vết kiểm toán rỗng (không có thừa nhận cầu nối nào được ghi nhận). |
| `bridges()` | Trả về các định danh `as_audit_str()` đã sắp xếp và loại bỏ trùng lặp được ghi nhận trong dấu vết kiểm toán này. |

**Bất biến lũy đẳng**: `record(bridge, ctx)` có tính lũy đẳng trên các
cặp `(bridge, context)`. Cùng một cầu nối được gọi từ cùng một điểm gọi
chỉ ghi nhật ký một lần.

**Bất biến khả quyết**: `audit.is_decidable() == audit.admits().is_empty()`.
Một lượt chạy hoàn tất bên trong phân mảnh khả quyết sẽ để lại bản kiểm
toán rỗng.

## Bất biến mạnh hơn nghiêm ngặt {#strict-stronger-invariant}

Mọi trình kiểm tra mở rộng cầu nối đều **mạnh hơn nghiêm ngặt** so với
phân mảnh khả quyết lõi:

> ∀ cặp `p` được chấp nhận bởi trình kiểm tra khả quyết lõi, `p` cũng
> được chấp nhận bởi trình kiểm tra mở rộng cầu nối với một bản kiểm toán
> rỗng (`audit.is_decidable() == true`).

Các cặp đòi hỏi thừa nhận cầu nối tạo ra **dấu vết kiểm toán khác rỗng**.
Ranh giới tin cậy thu hẹp đơn điệu khi các cầu nối được thay thế bằng
các thuật toán cấu trúc bên trong nhân.

## Quy trình kiểm toán viên {#auditor-workflow}

Kiểm toán viên bên ngoài sử dụng `verum audit --bridge-admits` (JSON
phiên bản lược đồ 1) để liệt kê mọi định lý trong kho ngữ liệu dựa vào
một thừa nhận cầu nối. Một lượt chạy sạch báo cáo:

```
scanned files: N
theorems with bridge-admits: 0
  (decidable corpus — every theorem proves within the decidable fragment)
```

Một dấu chân khác rỗng:

```
scanned files: N
theorems with bridge-admits: 12

by bridge:
  diakrisis-16.10       3
  diakrisis-A-3         9

per-theorem footprint:
  msfs_lemma_3_4_outputs_in_s_s_global   diakrisis-A-3 :: core/math/s_definable/lemma_3_4.vr
  ...
```

## Ranh giới xuất chứng minh ngoài {#foreign-proof-export-boundary}

`verum export` hiện **từ chối** các đích chứng minh ngoài (`lean`, `coq`,
`agda`, `dedukti` và `metamath`) trước khi tạo hoặc chỉnh sửa tệp đầu ra
(mã thoát `106`), vì phép dịch dự án bảo toàn chính xác phát biểu hiện chưa
được bật. Xem [Xuất chứng minh](proof-export.md) để biết các yêu cầu tiếp
nhận và những đích hiện đang bật (`typed-ir` và `owl2-fs`).

Bên trong các thành phần kết xuất nội bộ `verum_codegen::proof_export`,
các thừa nhận cầu nối được biểu diễn dưới dạng giả định tường minh ở cấp đích
thay vì dẫn xuất ẩn:

| Trình kết xuất đích | Biểu diễn của một thừa nhận cầu nối |
|---|---|
| Lean 4 | `axiom diakrisis_16_10 : ...` |
| Coq | `Axiom diakrisis_16_10 : ...` |
| Agda | `postulate diakrisis-16-10 : ...` |
| Dedukti | `diakrisis_16_10 : ...` (ký hiệu không thân) |
| Metamath | Phát biểu tiên đề `$a` tại nhãn tương ứng |

Cho đến khi việc xuất chứng minh ngoài đáp ứng đầy đủ tính bảo toàn phát
biểu và phát lại bằng trình kiểm tra đích, `verum audit --bridge-admits` là
dấu vết kiểm toán có thẩm quyền cho các giả định cầu nối.

## Nâng cấp cầu nối thành thuật toán cấu trúc {#v3-promotion-roadmap}

Khi một cầu nối Diakrisis trở nên có thể cơ giới hóa, việc nâng cấp nó
thành một thuật toán bên trong nhân là một thay đổi cục bộ:

1. Thay thế thân của `admit_<bridge>` bằng thuật toán cấu trúc.
2. Cơ chế `BridgeAudit` không đổi — mọi điểm gọi từng ghi nhận thừa nhận
   đều hoàn tất mà không cần gọi `audit.record`.
3. Trình duyệt `verum audit --bridge-admits` báo cáo `0` cho cầu nối đã
   được giải quyết.
4. Các dấu vết kiểm toán tuyến dưới và bất kỳ trình xuất chứng minh ngoài
   nào trong tương lai không còn mang giả định cầu nối cho quy tắc đó.

Ranh giới tin cậy thu hẹp đơn điệu.

## Báo cáo kiểm toán {#audit-reports}

Phép kiểm toán `bridge-admits` phát ra JSON có thể phân tích tự động
(`schema_version: 1`) ra đầu ra chuẩn khi được gọi với `--format json`
(có thể chuyển hướng tới một tệp như `audit-reports/bridge-admits.json`). Mẫu:

```json
{
  "schema_version": 1,
  "scanned_files": 245,
  "total_with_admits": 12,
  "by_bridge": {
    "diakrisis-16.10": 3,
    "diakrisis-A-3": 9
  },
  "rows": [
    {
      "theorem": "msfs_lemma_3_4_outputs_in_s_s_global",
      "file": "core/math/s_definable/lemma_3_4.vr",
      "bridges": ["diakrisis-A-3"]
    }
  ]
}
```

Tiêu thụ trong CI:

```yaml
- name: Bridge-admit footprint must not grow
  run: |
    verum audit --bridge-admits --format json > audit-reports/bridge-admits.json
    # Compare against baseline; fail if any bridge count increased.
    python3 scripts/audit-bridge-diff.py \
      --baseline baseline/bridge-admits.json \
      --current  audit-reports/bridge-admits.json
```

## Xem thêm {#see-also}

- [Nhân tin cậy](trusted-kernel.md) — tài liệu tham chiếu quy tắc K lõi
- [Trung thực chứng minh](proof-honesty.md) — kiểm toán thân định lý trên toàn kho ngữ liệu
- [Xuất chứng minh](proof-export.md) — các đích xuất đang bật, từ chối đích chứng minh ngoài và ranh giới chứng chỉ
- [Tiên đề khuôn khổ](framework-axioms.md) — quy kết `@framework(name, "citation")`
