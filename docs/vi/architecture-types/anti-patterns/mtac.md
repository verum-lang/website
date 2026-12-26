---
sidebar_position: 5
title: "Phản mẫu hình thái-thời gian (AP-027 .. AP-032)"
description: "Nhóm MTAC: bất nhất theo thời gian, tính giòn phản thực tế, bỏ lỡ liên hợp, vi phạm tính chất phổ dụng, tiến hóa ma, tái cấu trúc không tương đương Yoneda."
slug: "/vi/docs/architecture-types/anti-patterns/mtac"
locale: "vi"
canonicalId: "architecture-types/anti-patterns/mtac"
canonicalSha256: "fd3e684d0a69595b"
---

# Phản mẫu hình thái-thời gian (AP-027 .. AP-032) {#modal-temporal-anti-patterns-ap-027-ap-032}

Nhóm 3 bao phủ các khiếm khuyết kiến trúc trong **phép tính kiến trúc
hình thái-thời gian** (modal-temporal architectural calculus, theo đặc tả
§20–§23). Các phản mẫu trong nhóm này đòi hỏi những đầu vào bổ sung vượt
ra ngoài `Shape` của cog — cụ thể là các trường của
[`DiagnosticContext`](../../reference/glossary) gồm `temporal_samples`,
`counterfactual_pairs`, `refactorings_without_adjoint`,
`claimed_universal_property` / `uniqueness_witness`,
`declared_evolutions`, và `yoneda_observer_diff`.

Do đó, các phản mẫu này được kích hoạt ở pha **bundle**, khi cổng kiểm
toán có quyền truy cập vào toàn bộ dự án cùng các mẫu hình thái-thời gian
do khung kiểm toán cung cấp.

Trang này diễn giải lại vị từ của từng mục từ
`crates/verum_kernel/src/arch_anti_pattern.rs`. Để xem cấu trúc tổng thể
của danh mục, hãy xem [Tổng quan phản mẫu](./overview.md). Để xem bản
thân các nguyên thủy MTAC, hãy xem [trang kiến trúc MTAC](../mtac.md).

---

## AP-027 — TemporalInconsistency {#ap-027}

**Mức độ:** lỗi · **Pha:** bundle · **Nhóm:** mtac

**Vị từ.** `forall (t1, shape1), (t2, shape2) ∈
DiagnosticContext.temporal_samples.
shape1.foundation == shape2.foundation`. Trên mọi cặp điểm thời gian được
lấy mẫu (khi có ít nhất hai mẫu được cung cấp), nền tảng của cog phải giữ
nguyên tính ổn định.

**Tại sao điều này quan trọng.** Một bất biến MTAC `Always(Φ)` yêu cầu `Φ`
phải đúng tại mọi thời điểm trong tương lai. Sự ổn định nền tảng là ví dụ
kinh điển của điều này đối với kiến trúc: một cog ở thời điểm `t₀` là
HoTT và ở thời điểm `t₁` là Cubical sẽ có hai nền tảng siêu lý thuyết khác
nhau, và mọi định lý được trích dẫn qua ranh giới thời gian đều mất đi độ
mạnh siêu lý thuyết của nó.

**Chẩn đoán.**
```text
ATS-V-AP-027 [error] in cog `my_app.alpha`:
  Foundation drifts across time samples (detected at "future")
  An MTAC `Always(Φ)` invariant requires the foundation to be stable across
  all time points. This cog's temporal samples show foundation drift
  between time points.
```

**Khắc phục.** Hoặc căn chỉnh nền tảng xuyên suốt quỹ đạo (giữ một nền
tảng thống nhất qua các mẫu thời gian), hoặc khai báo một cầu nối nền tảng
tường minh thông qua `@arch_corpus(foundation_bridges: [...])` hoặc
`@framework(bridge_corpus, ...)`.

---

## AP-028 — CounterfactualBrittleness {#ap-028}

**Mức độ:** cảnh báo · **Pha:** bundle · **Nhóm:** mtac

**Vị từ.** `forall pair ∈
DiagnosticContext.counterfactual_pairs.
!pair.stability_invariants.is_empty()`. Mọi cặp quyết định phản thực tế
được khai báo đều phải chỉ định ít nhất một bất biến ổn định để đánh giá
trên cả quyết định gốc lẫn quyết định thay thế.

**Tại sao điều này quan trọng.** Tính giòn phản thực tế (counterfactual
brittleness) là phiên bản kiến trúc của việc khẳng định tính ổn định từ sự
thiếu hụt bằng chứng: một phép hoán đổi quyết định với danh sách
`stability_invariants` rỗng không khẳng định được điều gì còn tồn tại khi
một quyết định thay thế được lựa chọn.

**Khắc phục.** Điền đầy đủ `stability_invariants` trên mỗi
`CounterfactualPair` (ví dụ `[ArchProposition.PublicApiUnchanged,
ArchProposition.FoundationStable]`) và kiểm chứng rằng mọi bất biến được
liệt kê đều đúng dưới cả hai quyết định thông qua bộ đánh giá phản thực tế.

---

## AP-029 — MissedAdjoint {#ap-029}

**Mức độ:** cảnh báo · **Pha:** bundle · **Nhóm:** mtac

**Vị từ.** `DiagnosticContext.refactorings_without_adjoint.is_empty()`.
Mọi phép tái cấu trúc được khai báo phải có cặp liên hợp nghịch đảo tương
ứng được khai báo (qua `AdjunctionWitness` trong
[`core.architecture.mtac`](../mtac.md)).

**Tại sao điều này quan trọng.** Các phép tái cấu trúc là các hàm tử
`F: Old → New`. Một phép tái cấu trúc không có liên hợp phải `G: New → Old`
sẽ không thể hoàn tác — kiến trúc đánh mất tính tùy chọn. Mọi phép tái cấu
trúc chuẩn (`Inline ⊣ Extract`, `Specialise ⊣ Generalise`,
`Decompose ⊣ Compose`, `Strengthen ⊣ Weaken`) đều là một cặp liên hợp;
chỉ khai báo một nửa là vi phạm kỷ luật khả nghịch.

**Khắc phục.** Ghép cặp mỗi phép tái cấu trúc với đối tác liên hợp của nó
trong [`AdjunctionWitness`](../adjunctions) (`forward_name`,
`backward_name`, `preserved`, và `gained`), hoặc đánh dấu tường minh phép
tiến hóa là bất khả nghịch (`Reversibility.Irreversible`).

---

## AP-030 — UniversalPropertyViolation {#ap-030}

**Mức độ:** lỗi · **Pha:** bundle · **Nhóm:** mtac

**Vị từ.** `DiagnosticContext.claimed_universal_property.is_some() ⇒
DiagnosticContext.uniqueness_witness.is_some()`. Mọi khẳng định về tính
duy nhất theo tính chất phổ dụng đều phải mang theo một chứng nhân.

**Tại sao điều này quan trọng.** Các khẳng định tính chất phổ dụng ("đây
là cog duy nhất thỏa mãn X") mạnh hơn các khẳng định tồn tại; nếu không
có chứng nhân duy nhất, cog không thể đóng vai trò là một mô hình chuẩn
Yoneda.

**Khắc phục.** Hoặc cung cấp `uniqueness_witness` đi kèm với khẳng định
tính chất phổ dụng, hoặc làm yếu khẳng định xuống dạng tồn tại.

---

## AP-031 — PhantomEvolution {#ap-031}

**Mức độ:** cảnh báo · **Pha:** bundle · **Nhóm:** mtac

**Vị từ.** `forall e : ArchEvolution ∈
DiagnosticContext.declared_evolutions.
!e.trigger.is_empty() ∧ e.trigger != "never"`. Mọi lộ trình tiến hóa
được khai báo phải mang theo một điều kiện kích hoạt cụ thể và thỏa mãn
được, thay vì một chuỗi rỗng hoặc `"never"`.

**Tại sao điều này quan trọng.** Tiến hóa ma (phantom evolution) là một lộ
trình tiến hóa mà kiến trúc *khai báo* với một bộ kích hoạt không bao giờ
có thể nổ. Nó đánh lừa người rà soát và các công cụ tự động rằng một lộ
trình nâng cấp đang tồn tại trong khi hệ thống không bao giờ chạm tới
được bộ kích hoạt đó.

**Khắc phục.** Hoặc cung cấp một điều kiện kích hoạt cụ thể trên mục
`ArchEvolution`, hoặc xóa khai báo tiến hóa đó.

---

## AP-032 — YonedaInequivalentRefactor {#ap-032}

**Mức độ:** lỗi · **Pha:** bundle · **Nhóm:** mtac

**Vị từ.** `forall (observer, equivalent) ∈
DiagnosticContext.yoneda_observer_diff. equivalent == true`, và (dưới bước
kiểm tra bao đóng AT-3 `check_yoneda_canonical_roster_complete_v`) mọi
phán quyết `equivalent: true` được khẳng định trong
`yoneda_verdicts_claimed` phải bao phủ cả năm quan sát viên chuẩn
(`EndUser`, `PeerCog`, `Stakeholder`, `Auditor`, `Adversary`).

**Tại sao điều này quan trọng.** Theo nguyên lý Yoneda kiến trúc, hai
kiến trúc tương đương Yoneda khi và chỉ khi phép chiếu của mọi quan sát
viên chuẩn đều khớp nhau (xem [`core.architecture.yoneda`](../operationalisation.md#2-10-core-architecture-yoneda)).
Một phép tái cấu trúc được khẳng định là tương đương Yoneda trong khi làm
thay đổi phép chiếu đối với bất kỳ quan sát viên nào — hoặc bỏ sót các
quan sát viên chuẩn khỏi bước kiểm tra — là một khẳng định tương đương
không đúng đắn.

**Khắc phục.** Hoặc cập nhật phép tái cấu trúc để cả năm quan sát viên
chuẩn (`observer_full_canonical_roster()`) đều thống nhất, hoặc hạ khẳng
định xuống một quan hệ cấu trúc yếu hơn và thông báo cho các quan sát
viên bị ảnh hưởng.

---

## Xem thêm {#see-also}

- [Tổng quan danh mục phản mẫu](./overview.md) — trang chỉ mục với bảng
  đầy đủ 46 mục và nhóm tính trung thực chứng minh (AP-041..AP-046).
- [Cốt lõi quyền năng / kết hợp (AP-001..AP-010)](./classical.md)
- [Bản thể luận ranh giới / vòng đời / quyền năng + vệ sinh diễn đạt CVE (AP-011..AP-026 + AP-033..AP-040)](./articulation.md)
- [Trang kiến trúc MTAC](../mtac.md) — các nguyên thủy hình thái-thời
  gian được mở rộng bởi nhóm này.
- [Phép liên hợp](../adjunctions.md) — cơ sở hình thức cho AP-029
  `MissedAdjoint`.
- [Suy luận phản thực tế](../counterfactual.md) — cơ sở hình thức cho
  AP-028 `CounterfactualBrittleness`.
