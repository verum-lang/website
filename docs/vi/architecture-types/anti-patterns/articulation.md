---
sidebar_position: 3
title: "Bản thể luận ranh giới / vòng đời / quyền năng + vệ sinh diễn đạt CVE (AP-011..AP-026 + AP-033..AP-040)"
description: "Các phản mẫu bản thể luận ranh giới, vòng đời và quyền năng (AP-011..AP-026) cùng nhóm vệ sinh diễn đạt CVE (AP-033..AP-040): tính hợp lệ tầng bậc, bất biến ranh giới, khai báo thông điệp, xác thực, tính tất định, sắc thái quyền năng, tính bắc cầu vòng đời, trôi khai báo, căn chỉnh nền tảng và kỷ luật diễn đạt CVE."
slug: "/vi/docs/architecture-types/anti-patterns/articulation"
locale: "vi"
canonicalId: "architecture-types/anti-patterns/articulation"
canonicalSha256: "1ddb5d6f5c568d50"
---

# Bản thể luận ranh giới / vòng đời / quyền năng + vệ sinh diễn đạt CVE (AP-011..AP-026 + AP-033..AP-040) {#boundary-lifecycle-capability-ontology-cve-articulation-hygiene-ap-011-ap-026-ap-033-ap-040}

Trang này trình bày **24 phản mẫu** thuộc hai nhóm:

- **AP-011..AP-026 (16 mẫu)** — bản thể luận ranh giới, vòng đời và quyền
  năng. Các mẫu này bao phủ **bản thể luận quyền năng** (các sắc thái
  tuyến tính / affine / relevant / không giới hạn), **kỷ luật ranh giới**
  (khai báo thông điệp, xác thực, bất biến), và **tính bắc cầu vòng đời /
  nền tảng** (chuỗi trích dẫn bắc cầu, độ trôi giữa khai báo và phần
  thân, sự tương thích giữa nền tảng và nội dung).
- **AP-033..AP-040 (8 mẫu)** — vệ sinh diễn đạt CVE. Các mẫu này bao phủ
  cách các cog *diễn đạt* việc giải phóng các trục Kiến thiết / Kiểm chứng
  / Thực thi (CVE): sử dụng trích dẫn đã thu hồi, giả thuyết không có kế
  hoạch trưởng thành, diễn giải trong kho ngữ liệu trưởng thành, mạo danh
  quan sát viên, kiểm toán không giới hạn, chất nền ngầm định, mở rộng quá
  mức điểm neo, và tự quy chiếu không có chứng nhân toán tử tường minh.

Các phản mẫu trên trang này được kích hoạt tại pha **arch-check** (các vị
từ theo từng cog trên `Shape` và [`DiagnosticContext`](../../reference/glossary))
hoặc pha **post-arch** (các vị từ bắc cầu duyệt đồ thị cog).

Mỗi mục diễn giải lại vị từ được cưỡng chế trong
`crates/verum_kernel/src/arch_anti_pattern.rs`. Để xem chỉ mục đầy đủ
của danh mục 46 mẫu, hãy xem [Tổng quan phản mẫu](./overview.md) và
[Chỉ mục danh mục](./coherence.md).

---

## AP-011 — AbsoluteBoundaryAttempt {#ap-011}

**Mức độ:** lỗi · **Pha:** arch-check · **Nhóm:** ontology

**Vị từ.** `Shape.stratum ≠ MsfsStratum.LAbs`. Một cog khai báo
`stratum: MsfsStratum.LAbs` vi phạm AFN-T α (Định lý MSFS 5.1): tầng nền
tuyệt đối là rỗng đồng nhất theo cách xây dựng.

**Tại sao điều này quan trọng.** `LAbs` là dấu hiệu "nằm ngoài hệ phân
cấp" của hệ phân cấp MSFS; một cog *tuyên bố* thuộc về `LAbs` đang khẳng
định điều mà AFN-T α bác bỏ. Bước kiểm tra này bảo vệ
[tháp phản xạ](../../verification/reflection-tower) khỏi sự sai hỏng tầng
âm thầm.

**Khắc phục.** Đổi `stratum` sang một trong các giá trị
`{LFnd, LCls, LClsTop}` tùy theo vị trí thực tế của cog trong không gian
moduli.

---

## AP-012 — InvariantViolation {#ap-012}

**Mức độ:** lỗi · **Pha:** post-arch · **Nhóm:** ontology

**Vị từ.** `forall (boundary, invariant, holds) ∈ DiagnosticContext.boundary_invariant_status. holds == true`. Mọi `BoundaryInvariant` được khai báo (`AllOrNothing`, `DeterministicSerialisation`, `AuthenticatedFirst`, `BackpressureHonoured`, `CustomInvariant(Text)`) trong `preserves` đều phải được bảo toàn bởi phần cài đặt của cog.

**Tại sao điều này quan trọng.** Bất biến ranh giới là hợp đồng mà hai
phía chốt với nhau. Một ranh giới *khai báo* `AllOrNothing` nhưng lại cho
phép lưu lượng trạng thái bộ phận đi qua sẽ có ngữ nghĩa giao dịch không
đúng đắn — các bên tiêu thụ ở hạ lưu dựa vào việc hợp đồng này được tuân
thủ.

**Khắc phục.** Hoặc loại bỏ bất biến khỏi `preserves` (thừa nhận hợp
đồng đã nới lỏng), hoặc tái cấu trúc phần thân để tuân thủ nó (ví dụ
bằng cách bọc các cập nhật trạng thái trong một bộ điều phối hoặc cam kết
hai pha).

---

## AP-013 — DanglingMessageType {#ap-013}

**Mức độ:** lỗi · **Pha:** arch-check · **Nhóm:** ontology

**Vị từ.** `DiagnosticContext.dangling_message_types.is_empty()`. Mọi
kiểu thông điệp liên mô-đun được gửi hoặc nhận bởi phần thân cog phải được
khai báo trong danh sách `messages_in` hoặc `messages_out` của ranh giới.

**Tại sao điều này quan trọng.** Lưu lượng liên mô-đun không khai báo gây
ra trôi lược đồ âm thầm: bên tiêu thụ không thể hợp thức hóa những gì đi
qua ranh giới, và trình kiểm toán không thể kiểm chứng tính tương thích
giữa bên gửi và bên nhận.

**Khắc phục.** Thêm mọi kiểu đi qua ranh giới vào danh sách `messages_in`
/ `messages_out` của ranh giới dưới dạng một `MessageType` đã khai báo
(ví dụ `MessageType.TypedMessage(name, schema_hash)` trong
`core.architecture.types`) đi kèm với một `WireEncoding` định kiểu
(`VerumNative`, `ProtoBuf(Text)`, `JsonEncoding(Text)`, hoặc `MsgPack`;
tránh dùng `RawBytes` khi không có lý do chính đáng).

---

## AP-014 — UnauthenticatedCrossing {#ap-014}

**Mức độ:** lỗi · **Pha:** arch-check · **Nhóm:** ontology

**Vị từ.** `boundary.physical_layer == BoundaryPhysicalLayer.NetworkLayer ⇒
BoundaryInvariant.AuthenticatedFirst ∈ boundary.invariants` (được kiểm
tra qua `DiagnosticContext.network_boundaries_without_auth`). Mọi ranh
giới mạng đều phải khai báo `BoundaryInvariant.AuthenticatedFirst`.

**Tại sao điều này quan trọng.** Lưu lượng mạng không có xác thực trước
cho phép các lệnh chưa xác thực đi qua ranh giới tin cậy. Bước kiểm tra
này biến việc xác thực đối tác trước khi xử lý tải trọng thành một yêu
cầu kiến trúc tường minh.

**Khắc phục.** Thêm `BoundaryInvariant.AuthenticatedFirst` vào danh sách
`invariants` của ranh giới và đấu nối cơ chế xác thực tương ứng (mTLS,
chứng chỉ máy khách TLS, OAuth2 bearer token, hoặc định danh SPIFFE).

---

## AP-015 — DeterministicViolation {#ap-015}

**Mức độ:** lỗi · **Pha:** arch-check · **Nhóm:** ontology

**Vị từ.** `DiagnosticContext.deterministic_violations.is_empty()`. Mọi
hàm được chú thích với `@deterministic` đều không được gọi các nguyên thủy
phi tất định (thời gian hệ thống, bộ sinh số ngẫu nhiên, mtime của hệ
thống tệp, hoặc thứ tự mạng).

**Tại sao điều này quan trọng.** Các hàm `@deterministic` làm nền tảng cho
kiểm chứng phát lại và kiểm thử mô phỏng tất định (DST): đầu ra của
chúng phải là một hàm thuần túy của đầu vào và hạt giống qua mọi lần
chạy, máy chủ và miền đồng hồ.

**Khắc phục.** Hoặc xóa `@deterministic`, hoặc tiêm phần phụ thuộc phi
tất định một cách tường minh dưới dạng một
[ngữ cảnh](../../language/context-system) (`using [Clock, Rng]`) hoặc
tham số và cung cấp một bản cài đặt tất định trong các bài kiểm thử.

---

## AP-016 — CapabilityDuplication {#ap-016}

**Mức độ:** lỗi · **Pha:** arch-check · **Nhóm:** ontology

**Vị từ.** `forall c : Linear ∈ Shape.requires.
multiplicity(c, Shape.exposes ∪ uses(cog)) ≤ 1` (được kiểm tra qua
`DiagnosticContext.linear_capability_duplications`). Một quyền năng tuyến
tính (`@quantity(1)`) chỉ được tiêu thụ tối đa một lần cho mỗi ràng buộc.

**Tại sao điều này quan trọng.** Tính tuyến tính là bội số 1; dùng một
quyền năng tuyến tính hai lần tương đương với việc ngụy tạo một quyền
năng mới và vi phạm kỷ luật logic cấu trúc con làm nền cho hạch toán tài
nguyên ATS-V.

**Khắc phục.** Chỉ tiêu thụ quyền năng một lần, nâng cấp ràng buộc từ
`@quantity(1)` lên `@quantity(omega)` khi việc nhân bản là chấp nhận
được, hoặc dùng một bộ tổ hợp tách (split combinator) tường minh nếu tài
nguyên hỗ trợ phân hoạch.

---

## AP-017 — OrphanCapability {#ap-017}

**Mức độ:** cảnh báo · **Pha:** arch-check · **Nhóm:** ontology

**Vị từ.** `forall c : Relevant ∈ Shape.requires.
exercised(c, body(cog))` (được kiểm tra qua
`DiagnosticContext.relevant_capability_orphans`). Một quyền năng
`Relevant` được khai báo trong `requires` phải được sử dụng ít nhất một
lần trong phần thân cog.

**Tại sao điều này quan trọng.** Các quyền năng `Relevant` mang hợp đồng
ít nhất một lần. Một quyền năng `Relevant` không được dùng báo hiệu mã
chết hoặc một khai báo `requires` lỗi thời phóng đại nhu cầu thực tế của
cog.

**Khắc phục.** Hoặc xóa quyền năng mồ côi khỏi `requires`, hoặc bổ sung
vị trí tiêu thụ còn thiếu trong phần thân.

---

## AP-018 — MissingHandoff {#ap-018}

**Mức độ:** lỗi · **Pha:** post-arch · **Nhóm:** ontology

**Vị từ.** Đối với mọi phép kết hợp `A ⊗ B`, `B.requires ⊆ A.exposes`
(được kiểm tra qua `DiagnosticContext.composition_handoff_gaps`). Mọi
quyền năng được yêu cầu bởi một cog đối tác trong `composes_with` đều
phải được công khai trong bàn giao.

**Tại sao điều này quan trọng.** Phép kết hợp `A ⊗ B` không thể kiểm tra
kiểu khi một đối tác yêu cầu những quyền năng mà cog gửi không công khai;
việc bàn giao không được ghi nhận sẽ che giấu luồng quyền năng khỏi trình
kiểm toán.

**Khắc phục.** Thêm quyền năng còn thiếu vào `exposes`, hoặc xóa đối tác
khỏi `composes_with` và định tuyến qua một cog trung gian cung cấp việc
bàn giao đó.

---

## AP-019 — FoundationDowngrade {#ap-019}

**Mức độ:** lỗi · **Pha:** post-arch · **Nhóm:** ontology

**Vị từ.** `forall (A → ... → B) ∈ proof_chain. A.foundation.strength ≥ B.foundation.strength ∨ exists bridge(A, B)` (được kiểm tra qua `DiagnosticContext.foundation_downgrades`). Một chuỗi chứng minh — trực tiếp hoặc bắc cầu — không được âm thầm hạ cấp nền tảng giữa các bước mà không có cầu nối hàm tử tường minh.

**Tại sao điều này quan trọng.** Việc kết hợp với một đối tác có nền tảng
yếu hơn hẳn sẽ âm thầm hạ bậc các chứng minh chịu tải. Trong trường hợp
bắc cầu, một chuỗi nhiều bước như `Cubical → HoTT → ZFC` có thể trông hợp
lý cục bộ nhưng vẫn làm tụt nền tảng từ đầu đến cuối.

**Cài đặt.** Bước kiểm tra chạy trên cả bề mặt cạnh trực tiếp một bước
lẫn lớp bắc cầu được hậu thuẫn bởi
`verum_kernel::arch_transitive::for_each_transitive_peer`. Các vi phạm
gián tiếp xuất hiện trong `PhaseInputs.foundation_downgrades` với
`depth ≥ 2`; bộ kiểm tra AP-019 tiêu thụ cả hai nguồn. Xem
[Giao thức kiểm toán → Lớp phân giải đối tác bắc cầu](../audit-protocol#10-the-transitive-peer-resolution-layer).

**Khắc phục.** Thêm một cầu nối hàm tử được trích dẫn qua
`@framework(bridge_corpus, ...)` hoặc `@arch_corpus(foundation_bridges: [...])`,
hoặc căn chỉnh chuỗi chứng minh về một nền tảng tương thích xuyên suốt.

---

## AP-020 — TimeBoundLeakage {#ap-020}

**Mức độ:** lỗi · **Pha:** arch-check · **Nhóm:** ontology

**Vị từ.** `forall c : TimeBound ∈ Shape.requires.
exercised_within(c.until, c)` (được kiểm tra qua
`DiagnosticContext.time_bound_leaks`). Một `Capability.TimeBound` không
được phép sử dụng quá thời hạn TTL đã khai báo của nó.

**Tại sao điều này quan trọng.** Việc dùng một quyền năng giới hạn thời
gian sau thời điểm hết hạn đã khai báo là phiên bản vòng đời quyền năng
của lỗi use-after-free: bên cấp phát giả định quyền này đã hết hạn trước
khi vị trí gọi thực thi.

**Khắc phục.** Hoặc siết chặt phạm vi cấp phát hoặc điều chỉnh TTL để
bao phủ cửa sổ sử dụng, hoặc tách thao tác muộn sang một cog riêng để xin
một quyền năng giới hạn thời gian mới.

---

## AP-021 — PersistenceMismatch {#ap-021}

**Mức độ:** cảnh báo · **Pha:** arch-check · **Nhóm:** ontology

**Vị từ.** `forall c : Persist ∈ Shape.requires.
durable(operations_under(c))` (được kiểm tra qua
`DiagnosticContext.persistence_mismatches`). Một khai báo
`Capability.Persist` phải tương ứng với các thao tác có ngữ nghĩa bền
vững.

**Tại sao điều này quan trọng.** Việc khai báo
`Capability.Persist(PersistenceMedium.Disk(path))` (hoặc
`capability_persist_disk(path)`) cho một thao tác ghi vào bộ đệm trong bộ
nhớ sẽ phóng đại đảm bảo độ bền: biên niên sử kiểm toán ghi nhận lưu trữ
bền vững dù trạng thái bay hơi ngay khi tiến trình thoát.

**Khắc phục.** Hoặc bổ sung rào chắn độ bền (fsync, commit cơ sở dữ liệu,
hoặc ghi tiếp vào nhật ký bền vững) cho thao tác, hoặc thay `Persist`
bằng một quyền năng không bền vững như `Write`.

---

## AP-022 — CapabilityLaundering {#ap-022}

**Mức độ:** lỗi · **Pha:** post-arch · **Nhóm:** ontology

**Vị từ.** `DiagnosticContext.capability_laundering_chain_length < 2`.
Các chuỗi leo thang đặc quyền nhiều bước (chẳng hạn `Escalate → Persist → Network`)
thông qua các cog trung gian mà không có luận giải tường minh cho từng
bước đều bị từ chối.

**Tại sao điều này quan trọng.** Rửa quyền năng (capability laundering)
là phiên bản kiến trúc của leo thang đặc quyền nhiều bước: đặc quyền hữu
hiệu được thực thi ở cuối chuỗi vượt quá những gì bất kỳ khai báo đơn lẻ
nào luận giải tường minh.

**Khắc phục.** Làm tường minh từng bước nâng cao đặc quyền trong danh
sách `composes_with` / `exposes` của cog gửi và danh sách `requires` của
cog nhận, hoặc gộp chuỗi lại thành một vị trí leo thang duy nhất có thể
rà soát được.

---

## AP-023 — FoundationForgery {#ap-023}

**Mức độ:** lỗi · **Pha:** post-arch · **Nhóm:** ontology

**Vị từ.** `DiagnosticContext.foundation_forgeries.is_empty()` —
`Shape.foundation` phải khớp với kho tiên đề được trích dẫn bởi các khai
báo `@framework(...)` bên trong cog.

**Tại sao điều này quan trọng.** Một cog khai báo
`foundation: Foundation.Hott` trong khi lại trích dẫn các tiên đề đòi hỏi
ZFC đang nhập khẩu các giả định từ sai vũ trụ siêu lý thuyết, khiến kho
chứng minh cục bộ mất tính nhất quán.

**Khắc phục.** Hoặc căn chỉnh kho ngữ liệu được trích dẫn với nền tảng
đã khai báo, đổi `Shape.foundation` cho khớp với kho ngữ liệu được trích
dẫn, hoặc chèn một cầu nối nền tảng tường minh.

---

## AP-024 — TransitiveLifecycleRegression {#ap-024}

**Mức độ:** lỗi · **Pha:** post-arch · **Nhóm:** ontology

**Vị từ.** `forall path = (A_1 → ... → A_n) ∈ citation_chain.
A_1.lifecycle.rank() ≤ A_n.lifecycle.rank()`. Một cog không được trích
dẫn bắc cầu một tạo tác có bậc vòng đời thấp hơn hẳn (vi phạm xảy ra bất
cứ khi nào có một cog đầu cuối có thể chạm tới thỏa mãn
`lc.rank() < self_rank`). Điều này nâng cấp
[AP-009 LifecycleRegression](./classical.md#ap-009) lên các chuỗi nhiều
bước.

**Tại sao điều này quan trọng.** Một định lý `[T]` trích dẫn một điều
kiện `[C]` mà điều kiện đó lại trích dẫn một giả thuyết `[H]` hoặc một
diễn giải `[I]` thì vẫn dựa trên các nền tảng chưa được chứng minh, ngay
cả khi trích dẫn trực tiếp trông có vẻ vô hại.

**Cài đặt.** Được kiểm tra thông qua `verum_kernel::arch_transitive::resolve_transitive_lifecycle_regressions`, một bộ duyệt tìm kiếm theo chiều sâu trên `Session.arch_shape_registry` có cơ chế chống chu trình và `MAX_TRANSITIVE_DEPTH = 32`. Các thoái lui độ sâu 1 bị bắt bởi AP-009; các chuỗi nhiều bước (`depth ≥ 2`) xuất hiện trong `PhaseInputs.transitive_lifecycle_regressions` với đường dẫn cog trung gian được bảo toàn.

**Khắc phục.** Làm trưởng thành mọi mắt xích trong chuỗi lên tối thiểu
bằng bậc của tạo tác trích dẫn, hoặc thu hồi / hạ bậc phụ thuộc trích
dẫn.

---

## AP-025 — DeclarationDrift {#ap-025}

**Mức độ:** cảnh báo (lỗi đối với mục `consumes` sai định dạng ở AT-5) · **Pha:** arch-check · **Nhóm:** ontology

**Vị từ.** `Shape == infer_shape(body(cog))` (được kiểm tra qua
`DiagnosticContext.declaration_drift`), và mọi mục trong `Shape.consumes`
phải khớp mẫu `<resource>/<positive_int> <unit>` với
`unit ∈ {bytes, ops, ms, ns}` (được kiểm tra bởi `check_consumes_format_v`,
hàm phát ra `AP-025` ở mức nghiêm trọng `Error`).

**Tại sao điều này quan trọng.** Trôi khai báo đồng nghĩa với việc dấu
vân tay `@arch_module(...)` bất đồng với những gì phần thân thực sự làm —
hoặc bỏ sót quyền năng đã dùng (bề mặt ẩn) hoặc khai báo quyền năng
không dùng (dấu chân lỗi thời). Các chuỗi `consumes` viết tự do cũng làm
hỏng hệ thống hạch toán tài nguyên ở hạ lưu.

**Khắc phục.** Cập nhật `@arch_module(...)` cho khớp với hình dạng được suy diễn (hoặc điều chỉnh phần thân cho khớp với khai báo), và viết lại mọi mục `consumes` về dạng chuẩn (ví dụ `"randomness/16384 bytes"` hoặc `"compute/1000000 ops"`).

---

## AP-026 — FoundationContentMismatch {#ap-026}

**Mức độ:** lỗi · **Pha:** arch-check · **Nhóm:** ontology

**Vị từ.** `forall (construct, f) ∈ DiagnosticContext.foreign_foundation_constructs. f.directly_subsumed_by(&Shape.foundation)`. Mọi cấu trúc đặc thù theo nền tảng được dùng trong phần thân đều phải thuộc về nền tảng đã khai báo của cog hoặc một nền tảng được nó bao hàm trực tiếp (đồng nhất, `Mltt → Cic`, `Hott → Cubical`).

**Tại sao điều này quan trọng.** Trong khi AP-023 kiểm tra giả mạo nền
tảng ở cấp độ từ khai báo đến kho ngữ liệu, AP-026 bắt các cấu trúc
thuộc nền tảng ngoại lai ngay bên trong phần thân (như các bộ loại bỏ chỉ
có ở CIC bên trong một cog khai báo HoTT mà không có cầu nối).

**Khắc phục.** Hoặc chèn một cầu nối nền tảng cho cấu trúc đó, đổi
`Shape.foundation` sang một nền tảng bao hàm được nó, hoặc viết lại phần
thân bằng các cấu trúc bản địa của nền tảng đã khai báo.

---

## Nhóm vệ sinh diễn đạt CVE (AP-033 .. AP-040) {#cve-articulation-hygiene-band-ap-033--ap-040}

Nhóm vệ sinh diễn đạt CVE hiện thực hóa các khái niệm chịu tải của
[Kiến trúc CVE](../cve/overview.md):
[ba nghĩa của trục E](../cve/three-axes.md#three-senses),
[kỷ luật diễn đạt bảy ký hiệu](../cve/seven-symbols.md),
[công bố chất nền nhận thức](../cve/overview.md#substrate-disclosure),
[ranh giới neo hình thức](../cve/overview.md#anchoring-disclosure),
[dừng kiểm toán thông qua mục đích được khai báo](../cve/overview.md#purpose-disclosure),
kỷ luật thanh ghi L6, và quy tắc toán tử cộng điểm bất động cho tự quy
chiếu. AP-040 cưỡng chế
[bất biến chỉnh sửa kiến trúc **R4**](../cve/architectural-revisions.md).

Các phản mẫu trong nhóm này được kích hoạt tại pha **arch-check** (các
vị từ theo từng cog kiểm tra `Shape.lifecycle` và `Shape.declarations`)
hoặc **post-arch** (các bước kiểm tra đồ thị và biên niên sử).

---

## AP-033 — RetractedCitationUse {#ap-033}

**Mức độ:** lỗi · **Pha:** post-arch · **Nhóm:** cve-ah

**Vị từ.** `¬ matches(Shape.lifecycle, Lifecycle.Retracted(..)) ⇒ forall (_, lc) ∈ DiagnosticContext.cited_lifecycles. ¬ matches(lc, Lifecycle.Retracted(..))`. Không một cog đang hoạt động (chưa bị thu hồi) nào được phép trích dẫn một cog `[✗]` `Lifecycle.Retracted`.

**Tại sao điều này quan trọng.** Khác với
[AP-009 LifecycleRegression](./classical.md#ap-009): AP-009 kích hoạt
khi có thoái lui bậc nói chung; AP-033 kích hoạt đặc hiệu khi trích dẫn
`[✗]` bất kể bậc của bên trích dẫn. Trường lý do của việc thu hồi mang
tính chịu tải — việc trích dẫn âm thầm sẽ vô hiệu hóa vai trò ví dụ phản
chứng của biên niên sử kiểm toán theo
[đặc tả kiến trúc CVE §3.5](../cve/seven-symbols.md#37-retracted--withdrawn).

**Khắc phục.** Xóa trích dẫn đó, hoặc di chuyển sang tạo tác thay thế
được khai báo trong bản ghi thu hồi.

---

## AP-034 — HypothesisWithoutMaturationPlan {#ap-034}

**Mức độ:** lỗi ở chế độ nghiêm ngặt, cảnh báo ở chế độ khác · **Pha:** arch-check · **Nhóm:** cve-ah

**Vị từ.** `matches(Shape.lifecycle, Lifecycle.Hypothesis(..)) ⇒ DiagnosticContext.has_plan_attribute`.

**Tại sao điều này quan trọng.** Theo
[đặc tả kiến trúc CVE §3.5](../cve/seven-symbols.md#3-5-h-hypothesis-speculative-with-a-plan),
một Giả thuyết `[H]` mang cam kết cấu trúc đối với một lộ trình trưởng
thành được diễn đạt rõ. Nếu không có `@plan(...)`, cog sẽ suy biến về mặt
vận hành xuống Diễn giải `[I]` — một đối tượng vi phạm CVE không được
thừa nhận.

**Khắc phục.** Thêm `@plan(target: "...", milestones: [...])` vào cog,
hoặc hạ bậc tường minh xuống `Lifecycle.Interpretation("...")`.

---

## AP-035 — InterpretationInMatureCorpus {#ap-035}

**Mức độ:** lỗi · **Pha:** arch-check · **Nhóm:** cve-ah

**Vị từ.** `matches(Shape.lifecycle, Lifecycle.Interpretation(..)) ⇒ ¬ Shape.strict ∧ ¬ DiagnosticContext.in_mature_corpus`.

**Tại sao điều này quan trọng.** Theo
[đặc tả kiến trúc CVE §3.4 + §6.7 L6](../cve/seven-layers.md#9-l6--the-frame-itself),
các kho ngữ liệu trưởng thành hoặc nghiêm ngặt không được chứa bất kỳ
mục `[I]` nào. Trạng thái `[I]` đánh dấu cả ba trục CVE đều vắng mặt và không
có kế hoạch hình thức hóa. Hãy đóng mọi `[I]` bằng cách chứng minh nó
(`[T]`/`[C]`), hạ xuống `[H]` kèm `@plan(...)`, hoặc loại bỏ cog đó.

**Khắc phục.** Áp dụng một trong ba phép biến đổi trên thay vì để lại các
mục `[I]` bên trong các kho ngữ liệu nghiêm ngặt hoặc trưởng thành.

---

## AP-036 — ObserverImpersonation {#ap-036}

**Mức độ:** lỗi · **Pha:** post-arch · **Nhóm:** cve-ah

**Vị từ.** `DiagnosticContext.observer_role_register_mismatches.is_empty()`.
Mọi phát ngôn gắn thẻ quan sát viên trong biên niên sử kiểm toán đều phải
có thanh ghi khẳng định khớp với vai trò quan sát viên được khai báo.

**Tại sao điều này quan trọng.** Theo
[đặc tả kiến trúc CVE §6.7 L6 + §16](../cve/articulation-hygiene.md),
xung đột thanh ghi giữa các vai trò quan sát viên (ví dụ một khẳng định của `EndUser` được gắn vào một tuyên bố về hình dạng kiến trúc ở thanh ghi `Auditor` hoặc `Architect`) tạo ra một khiếm khuyết âm thầm trong biên niên sử kiểm toán. Khác với [AP-029 MissedAdjoint](./mtac.md#ap-029): AP-029 kích hoạt trên các phép tái cấu trúc không có cặp; AP-036 kích hoạt trên sự lệch pha giữa quan sát viên và thanh ghi trong văn xuôi biên niên sử.

**Khắc phục.** Hoặc thu hẹp vai trò quan sát viên về đúng vai trò khớp
với nội dung khẳng định, hoặc định rõ khẳng định để chỉ định tầng mà nó
bao phủ. Đây là một tiêu chí rà soát diễn đạt; `verum audit --bundle`
không thiết lập một chứng minh L6 phổ quát cho tính chất này.

---

## AP-037 — BoundlessAudit {#ap-037}

**Mức độ:** lỗi · **Pha:** arch-check · **Nhóm:** cve-ah

**Vị từ.** `Shape.strict ⇒ Shape.declarations.is_some() ∧ Shape.declarations.purpose.is_some()`.

**Tại sao điều này quan trọng.** Theo
[đặc tả kiến trúc CVE §14.6](../audit-protocol.md#purpose-termination),
một cuộc kiểm toán dừng tương đối theo một `Purpose` được khai báo. Nếu
không có nó, giao thức không có tiêu chí dừng và thoái hóa thành việc
đánh bóng vô tận.

**Khắc phục.** Thêm một `Purpose` vào bên trong `@arch_module(declarations: ...)`:

```verum
@arch_module(
    strict: true,
    cve_closure_C: "my_app.service.new",
    cve_closure_V_strategy: VerifyStrategy.Formal,
    cve_closure_E: "verum test",
    declarations: ShapeDeclarations {
        purpose: Maybe.Some(Purpose {
            role: "order_validation",
            k_min: CveThresholdK.FullWitness,        // hoặc TypedSchema, ReferenceImplBounded
            v_min: CveThresholdV.TypecheckPlusTests, // hoặc FullFormalProof, NamedCertification
            e_min: CveThresholdE.StructurallyReady,  // hoặc DeployedInOneEnv, FunctorialOnly
        }),
        ..shape_declarations_empty()
    },
)
module my_app.service;
```

---

## AP-038 — ImplicitSubstrate {#ap-038}

**Mức độ:** lỗi · **Pha:** arch-check · **Nhóm:** cve-ah

**Vị từ.** `(matches(Shape.lifecycle, Lifecycle.Theorem(..)) ∧ Shape.strict) ⇒ Shape.declarations.substrate.is_some()`.

**Tại sao điều này quan trọng.** Theo
[đặc tả kiến trúc CVE §1.5](../cve/overview.md#substrate-disclosure),
việc khai báo chất nền nhận thức là một phần của vệ sinh vận hành — CVE
công bố phương thức phân tích của mình thay vì tự trình bày như một bộ
máy phổ quát trung lập.

**Khắc phục.** Thêm `substrate` vào `@arch_module(declarations: ...)`:

```verum
@arch_module(
    lifecycle: Lifecycle.Theorem("v1.0"),
    strict: true,
    cve_closure_C: "my_app.proof.witness",
    cve_closure_V_strategy: VerifyStrategy.Certified,
    cve_closure_E: "verum audit --arch-discharges",
    declarations: ShapeDeclarations {
        substrate: Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
        // ... hoặc HolisticRelational, ActionCentric, TraditionTransmitting
        ..shape_declarations_empty()
    },
)
module my_app.proof;
```

---

## AP-039 — AnchoringOverextension {#ap-039}

**Mức độ:** lỗi ở chế độ nghiêm ngặt, cảnh báo ở chế độ khác · **Pha:** arch-check · **Nhóm:** cve-ah

**Vị từ.** `(matches(Shape.lifecycle, Lifecycle.Theorem(..)) ∧ ¬ in_chl_domain(Shape.foundation)) ⇒ Shape.declarations.anchoring.is_some()`.

Miền CHL là `{ZfcTwoInacc, Cic, Mltt, Hott, Cubical, Eff}`;
`CustomFoundation(name, corpus)` nằm **ngoài** miền CHL.

**Tại sao điều này quan trọng.** Theo
[đặc tả kiến trúc CVE §4.5](../cve/overview.md#anchoring-disclosure),
việc mở rộng quy luật CVE ra ngoài điểm neo Curry-Howard-Lawvere (lý
thuyết ô-tô-mát, lý thuyết điều khiển, giao thức phân tán, hệ thống hàm,
thiết kế thể chế) đòi hỏi phải khai báo tường minh để tạo tác không âm
thầm kế thừa ngữ nghĩa CHL mà nó không thỏa mãn.

**Khắc phục.** Cung cấp `anchoring` bên trong `ShapeDeclarations` bất cứ khi nào một cog `Lifecycle.Theorem(...)` vận hành dưới một nền tảng tùy chỉnh không thuộc CHL. Vì `verum_kernel::arch_parse::parse_foundation` hiện chỉ chấp nhận sáu biến thể trần chuẩn tắc thuộc CHL (`ZfcTwoInacc`, `Hott`, `Cubical`, `Cic`, `Mltt`, `Eff`) trong `@arch_module(foundation: ...)` và từ chối `CustomFoundation(...)` với lỗi `ArchParseError.UnknownVariant`, một nền tảng tùy chỉnh được khởi tạo bằng mã trên `ModuleShape` (hoặc được trích dẫn qua `@framework(<corpus>, "<citation>")` cùng với khai báo thuộc tính):

```verum
mount core.architecture.types.{
    FormalAnchoring, Foundation, Lifecycle, ModuleShape,
    ShapeDeclarations, shape_declarations_empty,
    shape_default_for_unannotated,
};

public fn automaton_shape() -> ModuleShape {
    ModuleShape {
        lifecycle:  Lifecycle.Theorem("v1.0"),
        foundation: Foundation.CustomFoundation("automata", "dfa_corpus"),
        declarations: Maybe.Some(ShapeDeclarations {
            anchoring: Maybe.Some(FormalAnchoring.AutomataTheory),
            // ... hoặc ControlTheory, DistributedProtocols, FunctionalSystems,
            //     InstitutionalDesign, CustomAnchoring("...")
            ..shape_declarations_empty()
        }),
        ..shape_default_for_unannotated()
    }
}
```

Khi dùng `@arch_module(...)` trên một mô-đun có kho ngữ liệu bên ngoài nằm ngoài CHL, hãy gắn `@framework(dfa_corpus, "...")` và khai báo `declarations: ShapeDeclarations { anchoring: Maybe.Some(FormalAnchoring.AutomataTheory), ..shape_declarations_empty() }` trực tiếp trên thuộc tính.

---

## AP-040 — SelfReferenceWithoutOperator {#ap-040}

**Mức độ:** lỗi ở chế độ nghiêm ngặt, cảnh báo ở chế độ khác · **Pha:** arch-check · **Nhóm:** cve-ah

**Vị từ.** `(self_path ∈ shape.composes_with ∨ ∃ c ∈ shape.exposes ∪ shape.requires. capability_target_text(c) ⊇ self_path) ⟹ shape.declarations.self_reference.is_some()`, trong đó `self_path` là đường dẫn mô-đun đầy đủ của cog (`DiagnosticContext.self_module_path`; việc phát hiện được bỏ qua khi giá trị này rỗng).

**Tại sao điều này quan trọng.** Theo vệ sinh diễn đạt của
[đặc tả kiến trúc CVE §16](../cve/articulation-hygiene.md#self-reference-spec),
mọi khẳng định tự-X đều phải được diễn đạt lại thành
`(operator T_X, fixed point Fix(T_X))` kèm một định lý lớp điểm bất động
được trích dẫn. Một khẳng định tự-X trần trụi (một cog tự trích dẫn
chính nó trong `composes_with` hoặc nhắm tới đường dẫn của chính nó
trong một quyền năng) không thể phân biệt được với một phép xây dựng
vòng tròn không đúng đắn nếu thiếu chứng nhân. AP-040 cưỡng chế
[bất biến chỉnh sửa kiến trúc **R4**](../cve/architectural-revisions.md#7-open-invariants).

**Phạm vi phát hiện.** Bước kiểm tra rà soát ba bề mặt văn bản:

1. `shape.composes_with` — tự trích dẫn trực tiếp.
2. `shape.exposes` và `shape.requires` — các thẻ tài nguyên `Read`/`Write`
   và thẻ `CustomCapability` có văn bản đích chứa `self_path`:
   - `Capability.Read(ResourceTag.Database("synarc.governance.constitution"))` được khai báo bởi `synarc.governance.constitution`.
   - `Capability.CustomCapability("synarc:holon/<self>")` được khai báo bởi cog có đường dẫn khớp `<self>`.
3. Bước kiểm tra này ở **cấp độ chuỗi**, không phải ngữ nghĩa; các chu trình nhiều cog được bắt bởi [AP-003 `DependencyCycle`](./classical.md#ap-003).

**Khắc phục.** Thêm `declarations.self_reference: Maybe.Some(...)` vào `@arch_module(...)` sử dụng một trong các hàm tạo thông minh `FixpointClass` từ `core.architecture.types` (được phân tích cú pháp bởi `verum_kernel::arch_parse::parse_fixpoint_class`):

```verum
@arch_module(
    composes_with: ["synarc.governance.constitution"],
    declarations: ShapeDeclarations {
        self_reference: Maybe.Some(SelfReferenceWitness {
            operator:       "path.to.operator_cog",     // T_X
            fixed_point:    "path.to.fixed_point_cog",  // Fix(T_X)
            fixpoint_class: fixpoint_class_banach(),
            // hoặc fixpoint_class_tarski() / fixpoint_class_adamek()
            // hoặc fixpoint_class_custom_fixpoint("citation")
        }),
        ..shape_declarations_empty()
    },
)
module synarc.governance.constitution;
```

`FixpointClass` là một bản ghi `{ category: FixpointCategory,
endomorphism_class: EndomorphismClass, theorem: FixpointTheorem }` mà các
hàm tạo thông minh của nó chọn định lý giải phóng sự tồn tại (và tính duy
nhất nếu áp dụng) của `Fix(T_X)`:

| Hàm tạo thông minh | `FixpointTheorem` | Phạm trù & lớp tự đồng cấu |
|---|---|---|
| `fixpoint_class_banach()` | `Banach` | `CompleteMetricSpace` · `Contracting` |
| `fixpoint_class_tarski()` | `Tarski` | `CompleteLattice` · `Monotone` |
| `fixpoint_class_adamek()` | `Adamek` | `CocompleteCategory` · `ContinuousFunctor` |
| `fixpoint_class_custom_fixpoint(citation)` | `Custom(citation)` | Định lý do người dùng trích dẫn (yêu cầu `@framework(...)`) |

Cog toán tử phải có vòng đời ≥ `Conditional` và giải phóng nghĩa vụ lớp
điểm bất động được trích dẫn.

**Ví dụ minh họa.** Một cog sửa đổi hiến chương khi thiếu chứng nhân so
với khi có chứng nhân:

```verum
// Kích hoạt AP-040 ở chế độ nghiêm ngặt:
@arch_module(
    composes_with: ["synarc.governance.constitution"],  // TỰ THÂN
    strict:        true,
    cve_closure_C: "synarc.governance.constitution.ratify",
    cve_closure_V_strategy: VerifyStrategy.Certified,
    cve_closure_E: "verum audit --arch-discharges",
    // bỏ sót declarations
)
module synarc.governance.constitution;
```

```verum
// Được chấp nhận (hiến chương là điểm bất động của toán tử sửa đổi):
@arch_module(
    composes_with: ["synarc.governance.constitution"],
    strict:        true,
    cve_closure_C: "synarc.governance.constitution.ratify",
    cve_closure_V_strategy: VerifyStrategy.Certified,
    cve_closure_E: "verum audit --arch-discharges",
    declarations: ShapeDeclarations {
        self_reference: Maybe.Some(SelfReferenceWitness {
            operator:       "synarc.governance.amendment_operator",
            fixed_point:    "synarc.governance.constitution",
            fixpoint_class: fixpoint_class_banach(),
        }),
        ..shape_declarations_empty()
    },
)
module synarc.governance.constitution;
```

Dạng thứ hai diễn đạt lại tự-X trần trụi thành điểm bất động duy nhất của
`synarc.governance.amendment_operator` theo định lý điểm bất động Banach.
Cog toán tử sửa đổi giải phóng cận hệ số co; AP-040 chấp nhận cog vì đã
có chứng nhân hiện diện.

---

## Xem thêm {#see-also}

- [Tổng quan danh mục phản mẫu](./overview.md) — trang chỉ mục với bảng
  đầy đủ 46 mục và nhóm tính trung thực chứng minh (AP-041..AP-046).
- [Cốt lõi quyền năng / kết hợp (AP-001..AP-010)](./classical.md)
- [Phản mẫu hình thái-thời gian (AP-027..AP-032)](./mtac.md)
- [Tháp phản xạ](../../verification/reflection-tower) — Định lý MSFS 5.1
  làm cơ sở cho AP-011 (`LAbs`).
- [Mô hình tham chiếu ba tầng](../../language/memory-model) — kỷ luật cấu
  trúc con liên quan đến AP-016 `CapabilityDuplication`.
- [Tổng quan CVE](../cve/overview.md) — các nguyên thủy được hiện thực
  hóa bởi nhóm CVE-AH (AP-033..AP-040).
- [Giao thức kiểm toán — dừng thông qua Purpose](../audit-protocol.md#purpose-termination)
  — kỷ luật dừng cho AP-037.
- [Vệ sinh diễn đạt — tự quy chiếu](../cve/articulation-hygiene.md#self-reference-spec)
  — kỷ luật toán tử+điểm bất động đứng sau AP-040.
- [Biên niên sử chỉnh sửa kiến trúc — đóng R4](../cve/architectural-revisions.md)
  — bất biến được cưỡng chế bởi AP-040.
