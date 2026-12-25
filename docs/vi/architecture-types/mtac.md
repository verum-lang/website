---
sidebar_position: 12
title: "Phép tính Kiến trúc Hình thái–Thời gian (MTAC)"
description: "Lập luận về THỜI ĐIỂM các quyết định kiến trúc được đưa ra, AI quan sát chúng, và chúng đúng dưới HÌNH THÁI nào. Sáu toán tử MAL, năm quan sát viên chuẩn tắc, sáu phản mẫu."
slug: "/vi/docs/architecture-types/mtac"
locale: "vi"
canonicalId: "architecture-types/mtac"
canonicalSha256: "af567a88650a1e97"
---

# Phép tính Kiến trúc Hình thái–Thời gian (MTAC) {#modal-temporal-architectural-calculus-mtac}

Định kiểu kiến trúc tĩnh trả lời câu hỏi *những gì được phép ngay lúc
này*. Các hệ thống thực tế còn cần lời giải đáp cho *quyết định này
được đưa ra khi nào?*, *ai quan sát nó?*, và *nó đúng dưới hình thái
nào?*. **Phép tính Kiến trúc Hình thái–Thời gian (MTAC)** là phần mở
rộng của ATS-V sang thời gian phân nhánh, các quyết định kiến trúc,
các quan sát viên Yoneda và việc định tính theo hình thái/thời gian.

Các ký pháp tĩnh cổ điển xem kiến trúc như một điểm đơn lẻ trong không
gian hình dạng. MTAC xem kiến trúc như một hàm tử (functor):

```text
arch_type<C>: TimeCategory × DecisionCategory × ObserverCategory → ShapeCategory
```

MTAC bổ sung các phần tử gốc trong `core.architecture.mtac` (phản
chiếu `crates/verum_kernel/src/arch_mtac.rs`) nhằm cưỡng chế một lớp
phản mẫu chuyên biệt — những khiếm khuyết liên quan đến *khi nào*,
*dưới nhánh quyết định nào*, và *đối với quan sát viên nào* thay vì
chỉ *cái gì*. Sáu phản mẫu MTAC (`AP-027` .. `AP-032`) nằm ở tầng này.

Trang này trình bày các phần tử gốc, năm quan sát viên chuẩn tắc, sáu
toán tử Logic Kiến trúc Hình thái (MAL) và cách các cổng kiểm toán
tiêu thụ chúng.

## 1. Tại sao cần tầng thời gian/hình thái? {#1-why-a-temporal-modal-layer}

Ba lớp lỗi cụ thể mà định kiểu tĩnh thuần túy không thể bắt được:

### 1.1 Bất nhất theo thời gian {#1-1-temporal-inconsistency}

Các thuộc tính kiến trúc của một cog không duy trì được tính ổn định
qua các mốc thời gian được lấy mẫu. Điều đúng tại `t₀` bị trôi lệch
tại `t₁`.

Ví dụ: `temporal_samples` của một cog ghi nhận `Foundation.Hott` tại
`TimePoint.Now` và `Foundation.Cubical` tại `TimePoint.Future(...)`
mà không có cầu nối nền tảng tường minh — bất biến
`Always(FoundationStable)` thất bại dọc theo quỹ đạo.

Đây là [`AP-027 TemporalInconsistency`](./anti-patterns/mtac.md#ap-027).

### 1.2 Mong manh phản thực {#1-2-counterfactual-brittleness}

Một cặp quyết định phản thực được khai báo mà không có các bất biến ổn
định tường minh (`stability_invariants: []`), hoặc một bất biến ổn định
chỉ đúng ở một nhánh của phép hoán đổi (`HoldsBaseOnly` /
`HoldsAltOnly`).

Ví dụ: đánh giá một phép hoán đổi giữa hai lựa chọn truyền tải hoặc
nền tảng mà không khai báo những `ArchProposition` nào (chẳng hạn
`PublicApiUnchanged` hoặc `FoundationStable`) phải sống sót qua phép
hoán đổi là đang khẳng định tính ổn định dựa trên sự thiếu vắng bằng
chứng.

Đây là [`AP-028 CounterfactualBrittleness`](./anti-patterns/mtac.md#ap-028).

### 1.3 Vi phạm tính chất phổ dụng {#1-3-universal-property-violation}

Một khẳng định tính duy nhất theo tính chất phổ dụng được đưa ra mà
không có chứng cứ duy nhất (`claimed_universal_property` được đặt nhưng
`uniqueness_witness: None`). Không trưng ra được chứng cứ, cog không
thể đóng vai trò mô hình chuẩn tắc Yoneda.

Ví dụ: một cog khẳng định đảm bảo tính duy nhất theo tính chất phổ
dụng cho một phép phân tích thừa số mà không cung cấp mã định danh
`uniqueness_witness` để giải trừ tính duy nhất.

Đây là [`AP-030 UniversalPropertyViolation`](./anti-patterns/mtac.md#ap-030).

## 2. Tập phần tử gốc MTAC {#2-the-mtac-primitive-set}

Mô-đun `core.architecture.mtac` của Verum (phản chiếu
`verum_kernel::arch_mtac`) định nghĩa các kiểu MTAC chuẩn tắc:

```verum
public type TimePoint is
    | Past(Int)              // Số giây Unix-epoch (quá khứ cụ thể)
    | Now                    // Thời điểm hiện tại
    | Future(Int)            // Dấu thời gian dự kiến
    | Counterfactual(Text);  // Thẻ nhánh lịch sử thay thế

public type DecisionOption is {
    name: Text,
    description: Text,
};

public type Decision is {
    name: Text,
    options: List<DecisionOption>,
    chosen: Maybe<DecisionOption>,
    depends_on: List<Text>,
};

public type Observer is
    | EndUser(Text)          // kind
    | PeerCog(Text)          // module_path
    | Stakeholder(Text)      // role
    | Auditor(Text)          // audit_kind
    | Adversary(Text);       // threat_model

public type ArchProposition is
    | HasCapability(Text)    // capability_tag
    | FoundationStable
    | PublicApiUnchanged
    | CustomProposition(Text);

public type ModalAssertion is
    | Necessity(ArchProposition)                             // □ A
    | Possibility(ArchProposition)                           // ◇ A
    | Eventually(ArchProposition)                            // ◇F A
    | Always(ArchProposition)                                // □G A
    | Until(ArchProposition, ArchProposition)                // A U B
    | CounterfactualImpl(ArchProposition, ArchProposition);  // A ⇨ B

public type ComplexityClass is
    | Trivial
    | Linear
    | Quadratic
    | ArchitecturalRedesign
    | Rewrite;

public type Reversibility is
    | AdjointReversible
    | Irreversible
    | BoundedReversible(Int);  // window_seconds

public type ArchEvolution is {
    trigger: Text,
    expected_time: TimePoint,
    cost_class: ComplexityClass,
    reversibility: Reversibility,
};

public type CounterfactualPair is {
    name: Text,
    base: Decision,
    alternative: Decision,
    stability_invariants: List<ArchProposition>,
};

public type AdjunctionWitness is {
    forward_name: Text,
    backward_name: Text,
    preserved: List<ArchProposition>,
    gained: List<ArchProposition>,
};
```

`TimePoint` tạo thành một thứ tự bộ phận phi tuyến (không phải thứ tự
toàn phần nghiêm ngặt): `time_point_precedes` sắp thứ tự `Past(a) <=
Past(b) < Now < Future(c) <= Future(d)`, trong khi các nhãn
`Counterfactual(branch)` khác nhau là không so sánh được với nhau
(`time_counterfactual_branches_isolated()`).

Ở phía nhân (`verum_kernel::arch_mtac`), `ModalAssertion::Counterfactual`
và `ArchProposition::Custom` sử dụng các trường cấu trúc có tên khớp
với cùng các thẻ (`"counterfactual"` và `"custom"`), được ghim xuyên
cả hai phía bởi `crates/verum_kernel/tests/k_arch_v_alignment.rs`.

## 3. Tập năm quan sát viên {#3-the-five-roster-observer-set}

Năm loại quan sát viên chuẩn tắc của MTAC mang tính vét cạn và được
trả về bởi `observer_full_canonical_roster()` (kích thước được ghim
bằng 5 bởi `observer_roster_size_invariant()`). Theo bổ đề Yoneda thuật
toán áp dụng cho kiến trúc, `ModuleShape` của một cog được đặc trưng
duy nhất bởi các phép chiếu của nó lên cả năm quan sát viên (xem
`core.architecture.yoneda.ShapeObservation`):

| Quan sát viên | Thẻ | Bề mặt phép chiếu |
|---------------|-----|-------------------|
| **`EndUser(kind)`** | `end_user` | Giao diện công khai: `exposes` + `lifecycle`. |
| **`PeerCog(module_path)`** | `peer_cog` | Thành viên tổ hợp + các năng lực ranh giới (`requires`, `exposes`). |
| **`Stakeholder(role)`** | `stakeholder` | Hồ sơ cấp triển khai: `at_tier`, `foundation`, `lifecycle`, các năng lực lưu trữ bền vững. |
| **`Auditor(audit_kind)`** | `auditor` | Toàn bộ phép chiếu `ModuleShape` (quan sát viên nghiêm ngặt nhất). |
| **`Adversary(threat_model)`** | `adversary` | Bề mặt tấn công: `exposes` + các năng lực mạng chiều đi / thực thi. |

Các quan sát viên *không* phải là một hệ thống cấp quyền lúc chạy —
chúng là các phép chiếu hàm tử biểu diễn được dùng cho tương đương
Yoneda và quy kết kiểm toán. Một phép tái cấu trúc chỉ tương đương
Yoneda khi mọi quan sát viên trong đủ cả 5 danh sách đều đồng thuận
(bao đóng `AT-3` `kernel_arch_yoneda_canonical_roster_complete` bác
bỏ các tập con được chọn lọc riêng lẻ).

Sự lệch pha sổ đăng ký quan sát viên trong văn xuôi biên niên sử kiểm
toán được bắt bởi
[`AP-036 ObserverImpersonation`](./anti-patterns/articulation.md#ap-036)
thuộc dải CVE-AH, vốn kích hoạt khi một vai trò quan sát viên khẳng
định trong một sổ đăng ký xung đột (ví dụ: một quan sát `EndUser` đưa
ra khẳng định theo sổ đăng ký của kiểm toán viên hoặc quy luật kiến
trúc). Điều này khác với
[`AP-029 MissedAdjoint`](./anti-patterns/mtac.md#ap-029), vốn kích
hoạt trên các phép tái cấu trúc kiến trúc được khai báo mà thiếu hàm
liên hợp nghịch đảo của chúng.

## 4. Sáu toán tử hình thái {#4-the-six-modal-operators}

Sáu toán tử `ModalAssertion` tạo thành **Logic Kiến trúc Hình thái
(MAL)** — kết hợp hai toán tử hình thái S4/S5, ba toán tử thời gian
LTL và một điều kiện phản thực:

| Toán tử | Ký hiệu | Phân loại | Ý nghĩa vận hành |
|---------|---------|-----------|------------------|
| `Necessity(A)` | `□ A` | Hình thái (`modal_is_modal`) | `A` phải đúng trong mọi tương lai / nhánh quyết định khả dĩ. |
| `Possibility(A)` | `◇ A` | Hình thái (`modal_is_modal`) | `A` đúng trong ít nhất một tương lai / nhánh quyết định khả dĩ. |
| `Eventually(A)` | `◇F A` | Thời gian (`modal_is_temporal`) | `A` đúng tại một `TimePoint` tương lai nào đó. |
| `Always(A)` | `□G A` | Thời gian (`modal_is_temporal`) | `A` đúng tại mọi `TimePoint` tương lai. |
| `Until(A, B)` | `A U B` | Thời gian (`modal_is_temporal`) | `A` đúng cho đến khi `B` đúng. |
| `CounterfactualImpl(A, B)` | `A ⇨ B` | Phản thực (không thuộc hình thái hay thời gian) | Nếu `A` đúng dưới một quyết định thay thế thì `B` sẽ đúng; bắc cầu sang [bộ máy phản thực](./counterfactual.md). |

Điểm ghim tính đúng đắn `modal_temporal_disjoint()` cưỡng chế rằng
`modal_is_modal` và `modal_is_temporal` tách rời nhau hoàn toàn trên
cả sáu biến thể, với `CounterfactualImpl` chiếm nhánh riêng của mình.

## 5. Ngữ cảnh chẩn đoán {#5-the-diagnostic-context}

`verum_kernel::arch_anti_pattern::DiagnosticContext` của nhân mang
các khe đầu vào MTAC được tiêu thụ bởi các bộ kiểm tra pha gói:

| Trường trong `DiagnosticContext` | Kiểu (nhân) | Thứ nó theo dõi |
|----------------------------------|-------------|-----------------|
| `temporal_samples` | `Vec<(TimePoint, Shape)>` | Các shape được lấy mẫu qua các mốc thời gian để kiểm tra tính ổn định theo thời gian. |
| `counterfactual_pairs` | `Vec<CounterfactualPair>` | Các phép hoán đổi quyết định và `stability_invariants` đã khai báo của chúng. |
| `refactorings_without_adjoint` | `Vec<String>` | Các phép tái cấu trúc được khẳng định mà thiếu chứng cứ hàm liên hợp nghịch đảo. |
| `claimed_universal_property` | `Option<String>` | Khẳng định tính duy nhất theo tính chất phổ dụng gắn với cog. |
| `uniqueness_witness` | `Option<String>` | Hạng tử chứng cứ giải trừ `claimed_universal_property`. |
| `declared_evolutions` | `Vec<ArchEvolution>` | Các tiến hóa tương lai đã khai báo và chuỗi kích hoạt của chúng. |
| `yoneda_observer_diff` | `Vec<(Observer, bool)>` | Các cờ đồng thuận theo từng quan sát viên cho một phép tái cấu trúc được khẳng định tương đương Yoneda. |

Mỗi phản mẫu MTAC tiêu thụ (các) khe chuyên biệt của riêng nó, trong
khi `AP-036` thuộc dải CVE-AH tiêu thụ `observer_role_register_mismatches`:

| Phản mẫu | Các trường được tiêu thụ |
|----------|--------------------------|
| AP-027 TemporalInconsistency | `temporal_samples` |
| AP-028 CounterfactualBrittleness | `counterfactual_pairs` |
| AP-029 MissedAdjoint | `refactorings_without_adjoint` |
| AP-030 UniversalPropertyViolation | `claimed_universal_property`, `uniqueness_witness` |
| AP-031 PhantomEvolution | `declared_evolutions` |
| AP-032 YonedaInequivalentRefactor | `yoneda_observer_diff` |
| AP-036 ObserverImpersonation (CVE-AH) | `observer_role_register_mismatches` |

## 6. Các hàm liên hợp — tái cấu trúc như một phép biến đổi được định kiểu {#6-adjunctions-refactoring-as-typed-transformation}

`AdjunctionWitness` là điểm vào của
[bộ phân tích hàm liên hợp](./adjunctions.md), vốn nhận diện **bốn
hàm liên hợp kiến trúc chuẩn tắc** (cộng với `CustomAdjunction(Text)`)
và báo cáo bản kê bảo toàn/thu được của chúng:

- **Inline ⊣ Extract** (`InlineExtract`) — gộp một mô-đun/hàm trợ
  giúp nội tuyến (hàm liên hợp trái) so với tách nó thành cog riêng
  (hàm liên hợp phải).
- **Specialise ⊣ Generalise** (`SpecialiseGeneralise`) — cụ thể hóa
  một giao diện tổng quát (trái) so với nâng một giao diện cụ thể lên
  tổng quát (phải).
- **Decompose ⊣ Compose** (`DecomposeCompose`) — tách một cog thành
  các cog con (trái) so với gộp các cog con thành một (phải).
- **Strengthen ⊣ Weaken** (`StrengthenWeaken`) — siết chặt các bất
  biến ranh giới trong `preserves` (trái) so với nới lỏng chúng (phải).

Với mỗi cặp được nhận diện, bộ phân tích kiểm chứng tính đối xứng gương
(`adjunction_witness_is_adjoint_of(f, g)`) và phát ra một **bản kê bảo
toàn/thu được** (`PreservedCoverage` và `GainedCoverage`). Biên niên
sử kiểm toán lưu trữ các bản kê này để bản thân lịch sử tiến hóa kiến
trúc của dự án cũng có thể kiểm toán được.

## 7. Dải phản mẫu MTAC {#7-the-mtac-anti-pattern-band}

Cả sáu phản mẫu MTAC (`AP-027` .. `AP-032`) đều kích hoạt ở **pha
gói (bundle phase)** — chúng đòi hỏi các mẫu thời gian đa điểm, cặp
quyết định, chứng cứ tái cấu trúc hoặc phép chiếu quan sát viên được
cung cấp xuyên suốt đồ thị dự án thay vì chỉ một AST mô-đun tĩnh đơn
lẻ.

Tóm tắt:

- **AP-027 TemporalInconsistency** — nền tảng bị trôi lệch qua hai hoặc
  nhiều mốc thời gian được lấy mẫu trong `temporal_samples` (lỗi).
- **AP-028 CounterfactualBrittleness** — một `CounterfactualPair` khai
  báo danh sách `stability_invariants` rỗng (cảnh báo).
- **AP-029 MissedAdjoint** — một phép tái cấu trúc được khai báo mà
  thiếu cặp hàm liên hợp nghịch đảo của nó (cảnh báo).
- **AP-030 UniversalPropertyViolation** — một khẳng định tính duy nhất
  theo tính chất phổ dụng được đưa ra với `uniqueness_witness: None`
  (lỗi).
- **AP-031 PhantomEvolution** — một `ArchEvolution` đã khai báo có
  chuỗi kích hoạt rỗng hoặc bằng `"never"` (cảnh báo).
- **AP-032 YonedaInequivalentRefactor** — một phép tái cấu trúc được
  khẳng định tương đương Yoneda làm thay đổi ít nhất một phép chiếu
  quan sát viên trong `yoneda_observer_diff` (lỗi).

Sự lệch pha sổ đăng ký vai trò quan sát viên trong văn xuôi biên niên
sử kiểm toán được bắt bởi
[`AP-036 ObserverImpersonation`](./anti-patterns/articulation.md#ap-036)
thuộc dải CVE-AH, không phải bởi một phản mẫu MTAC.

Mỗi phản mẫu được đặc tả đầy đủ trong [Phản mẫu hình thái–thời gian](./anti-patterns/mtac.md).

## 8. Ví dụ minh họa — tiến hóa và các cam kết hình thái {#8-worked-example-evolution-and-modal-commitments}

Sử dụng trực tiếp các kiểu dữ liệu `core.architecture.mtac` trong mã
Verum để khai báo một quyết định luân chuyển khóa đã chốt, một lộ
trình tiến hóa khả nghịch và một cặp ổn định phản thực:

```verum
mount core.architecture.mtac.{
    ArchEvolution,
    ArchProposition,
    ComplexityClass,
    CounterfactualPair,
    Decision,
    DecisionOption,
    Reversibility,
    TimePoint,
};

public fn key_rotation_evolution() -> ArchEvolution {
    ArchEvolution {
        trigger:       "key_age_exceeds_90_days",
        expected_time: TimePoint.Future(90 * 86400),
        cost_class:    ComplexityClass.Linear,
        reversibility: Reversibility.BoundedReversible(3600),
    }
}

public fn rotation_counterfactual() -> CounterfactualPair {
    let opt_90d = DecisionOption {
        name:        "rotate_90d",
        description: "Rotate signing keys every 90 days",
    };
    let opt_30d = DecisionOption {
        name:        "rotate_30d",
        description: "Rotate signing keys every 30 days",
    };
    CounterfactualPair {
        name: "rotation_cadence",
        base: Decision {
            name:       "key_cadence",
            options:    [opt_90d, opt_30d],
            chosen:     Maybe.Some(opt_90d),
            depends_on: [],
        },
        alternative: Decision {
            name:       "key_cadence",
            options:    [opt_90d, opt_30d],
            chosen:     Maybe.Some(opt_30d),
            depends_on: [],
        },
        stability_invariants: [
            ArchProposition.FoundationStable,
            ArchProposition.PublicApiUnchanged,
        ],
    }
}
```

Những gì các phép kiểm tra MTAC kiểm chứng trên dữ liệu này:

- `trigger` khác rỗng và khác `"never"` (`"key_age_exceeds_90_days"`) —
  `AP-031 PhantomEvolution` không kích hoạt.
- `stability_invariants` khác rỗng (`FoundationStable`,
  `PublicApiUnchanged`) — `AP-028 CounterfactualBrittleness` không
  kích hoạt.
- Cả hai giá trị `Decision` đều phân giải tới các tùy chọn đã khai báo
  (`decision_is_resolved` trả về `true`).

Ở mức thuộc tính, `verum_kernel::arch_parse::parse_mtac_decision` cũng
phân tích cú pháp dạng phụ trợ `@mtac_decision(...)` sử dụng các tên
biến thể không tham số (`TimePoint.Now`, bất kỳ tên nào trong năm tên
`Observer`, `ArchProposition.FoundationStable` / `PublicApiUnchanged`,
và bất kỳ hình thái nào trong sáu hình thái MAL):

```verum
@mtac_decision(
    point:       TimePoint.Now,
    by_observer: Observer.Auditor,
    proposition: ArchProposition.FoundationStable,
    modality:    ModalAssertion.Always,
)
public fn rotate_signing_keys() -> Result<(), Text>;
```

## 9. Tại sao MTAC thuộc về ATS-V, không phải hệ thống thuộc tính {#9-why-mtac-is-part-of-ats-v-not-the-property-system}

Một câu hỏi tự nhiên: *tại sao MTAC mang tính kiến trúc chứ không phải
theo từng hàm?* Có hai lý do:

1. **Độ hạt.** MTAC theo dõi các quyết định và lộ trình tiến hóa xuyên
   suốt *vòng đời của dự án* — một quyết định về nền tảng hoặc tổ hợp
   được đưa ra tại v1.0 vẫn có thể là điểm tựa chịu tải tại v3.5. Các
   chú thích hình thái theo từng hàm sẽ nhân bội gánh nặng chú thích
   mà không tăng thêm độ chính xác.
2. **Các phép chiếu quan sát viên.** Tập năm quan sát viên chuẩn tắc
   (`EndUser`, `PeerCog`, `Stakeholder`, `Auditor`, `Adversary`) chiếu
   `ModuleShape` của một cog (`exposes`, `requires`, `foundation`,
   `at_tier`, `lifecycle`, `composes_with`). Các phép chiếu đó về bản
   chất thuộc cấp cog và cấp kho ngữ liệu.

Do đó MTAC nằm trong bề mặt kiến trúc, nơi các quyết định, tiến hóa
và tương đương quan sát viên được kiểm tra trên các shape và ghi lại
trong biên niên sử kiểm toán.

## 10. Tham chiếu chéo {#10-cross-references}

- [Các phản mẫu MTAC (AP-027 .. AP-032)](./anti-patterns/mtac.md)
- [Lập luận phản thực](./counterfactual.md) — bộ máy đánh giá
  `CounterfactualPair` và `InvariantStatus`.
- [Các hàm liên hợp](./adjunctions.md) — bốn hàm liên hợp kiến trúc
  chuẩn tắc.
- [Giao thức kiểm toán](./audit-protocol.md) — các cổng
  (`--counterfactual`, `--adjunctions`, `--yoneda`, `--bundle`) tiêu
  thụ các phần tử gốc MTAC.
- [Hiện thực hóa vận hành](./operationalisation.md) — các hàm trợ giúp
  MTAC dữ liệu thuần và các điểm ghim tính đúng đắn trong
  `core.architecture.mtac`.
- [Ba trục trực giao](./orthogonality.md) — lý do MTAC mang tính kiến
  trúc, không phải theo từng hàm.