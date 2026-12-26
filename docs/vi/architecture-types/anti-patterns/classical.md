---
sidebar_position: 2
title: "Cốt lõi quyền năng / kết hợp (AP-001 .. AP-010)"
description: "Mười phản mẫu ATS-V đầu tiên: kỷ luật quyền năng, đại số kết hợp, thứ tự vòng đời, trôi nền tảng, pha trộn thanh ghi, vắt ngang giao dịch / tài nguyên, tính đầy đủ của bao đóng CVE."
slug: "/vi/docs/architecture-types/anti-patterns/classical"
locale: "vi"
canonicalId: "architecture-types/anti-patterns/classical"
canonicalSha256: "3b834e9daff1f655"
---

# Cốt lõi quyền năng / kết hợp (AP-001 .. AP-010) {#capability-composition-core-ap-001-ap-010}

Nhóm 1 bao phủ mười khiếm khuyết kiến trúc cốt lõi bắt nguồn trực tiếp từ
tám [nguyên thủy ATS-V](../primitives/overview.md) và kỷ luật
[bao đóng CVE](../cve/overview.md). Các phản mẫu trong nhóm này được kích
hoạt trong pha **arch-check** (từng cog một) hoặc **post-arch** (phân
giải đối tác liên cog), và mỗi phản mẫu đều có phương án khắc phục cụ thể.

Trang này là tài liệu tham chiếu vận hành: mỗi mục nêu rõ vị từ được kiểm
tra bởi `crates/verum_kernel/src/arch_anti_pattern.rs`, lý do tầm quan
trọng, đầu ra chẩn đoán tiêu biểu và cách khắc phục chuẩn.

Để xem cấu trúc tổng thể của danh mục, hãy xem
[Tổng quan phản mẫu](./overview.md). Để xem hình thức hóa ở mức vị từ,
hãy xem [kiểm chứng → cổng tính đúng đắn](../../verification/soundness-gates.md).

---

## AP-001 — CapabilityEscalation {#ap-001}

**Mức độ:** lỗi ở chế độ nghiêm ngặt, cảnh báo ở chế độ mềm · **Pha:** arch-check · **Nhóm:** core

**Vị từ.** Khi `@arch_module(requires: [...])` được khai báo,
`forall c ∈ inferred_used_capabilities(cog). c ∈ Shape.requires`. Trường
`requires` bị bỏ qua không được coi là một ràng buộc rỗng; một khi
`requires` đã được khai báo tường minh, phần thân cog không được gọi bất
kỳ quyền năng nào nằm ngoài danh sách đó.

**Tại sao điều này quan trọng.** Khai báo quyền năng là dấu vết kiểm toán
của kiến trúc: một cog *sử dụng* thứ gì đó mà nó không *khai báo* sẽ tạo
ra một bề mặt không được kiểm toán. Kiểm toán viên đọc thuộc tính
`@arch_module` sẽ kết luận cog đó vô hại; nhưng môi trường chạy lại phản
ánh điều ngược lại.

**Chẩn đoán.**
```text
ATS-V-AP-001 [error] in cog `my_app.checkout`:
  Capability/ies not declared in @arch_module(requires): network, persist
  Cog uses 2 capability/ies that are not declared in its
  @arch_module(requires). Add them to the requires list, or remove the usage.
```

**Khắc phục.** Thêm các quyền năng đã suy diễn vào danh sách `requires`,
hoặc loại bỏ việc sử dụng chúng trong phần thân.

```verum
// Trước — phần thân dùng quyền đọc cơ sở dữ liệu, thuộc tính chỉ khai báo đọc logger.
@arch_module(requires: [Capability.Read(ResourceTag.Logger)])
module my_app.checkout;

// Sau — khai báo khớp với bề mặt quyền năng đã suy diễn.
@arch_module(requires: [
    Capability.Read(ResourceTag.Database("main")),
    Capability.Read(ResourceTag.Logger),
])
module my_app.checkout;
```

---

## AP-002 — CapabilityLeak {#ap-002}

**Mức độ:** lỗi · **Pha:** arch-check · **Nhóm:** core

**Vị từ.** `forall c : Linear ∈ uses(cog). c.scope ⊆ cog.scope`. Các quyền
năng tuyến tính / affine (dưới `@quantity(1)`) phải được tiêu thụ trong
phạm vi cấp phát mà không bị thoát ra ngoài.

**Tại sao điều này quan trọng.** Các quyền năng tuyến tính mã hóa những
tài nguyên không được phép nhân bản (một token dùng một lần, một file
handle phải đóng, một quyền ủy nhiệm phải được thực thi). Việc để một
quyền năng thoát khỏi phạm vi cấp phát sẽ phá vỡ hợp đồng bội số — bên
gọi có thể vô tình chi tiêu hai lần.

**Chẩn đoán.**
```text
ATS-V-AP-002 [error] in cog `my_app.payment`:
  3 linear/affine capability/ies escape their scope
  A capability marked linear or affine via @quantity(1) was passed beyond
  its declared scope. Linear capabilities must be consumed exactly once
  within their issuing scope.
```

**Khắc phục.** Tiêu thụ quyền năng ngay trong phạm vi, hoặc đổi
`@quantity(1)` thành `@quantity(omega)` nếu việc nhân bản là chấp nhận được.

---

## AP-003 — DependencyCycle {#ap-003}

**Mức độ:** lỗi · **Pha:** post-arch · **Nhóm:** core

**Vị từ.** `acyclic(composes_with_graph)`. Cog không được tham gia vào bất
kỳ chu trình nào của các khai báo `@arch_module(composes_with: [...])`.

**Tại sao điều này quan trọng.** Phép kết hợp kiến trúc là một rừng cây,
không phải một đồ thị tùy ý. Một chu trình đồng nghĩa với việc kiến trúc
không có thứ tự xây dựng có cơ sở tốt — các cog phụ thuộc lẫn nhau mà
không có trường hợp cơ sở. Điều này thường cho thấy đang thiếu một ranh
giới giao thức để phá vỡ chu trình.

**Phát hiện.** Bất kỳ chu trình nào liên quan đến cog (tự khuyên, hoặc
hai hay nhiều cog tạo thành một thành phần liên thông mạnh) đều sẽ kích
hoạt phản mẫu. Việc chỉ thuần túy chạm tới *một* thành phần có chu trình
ở hạ lưu sẽ **không** kích hoạt — bước kiểm tra hỏi liệu cog này có tham
gia vào chu trình hay không, chứ không hỏi liệu nó có đi tới một chu
trình ở hạ lưu hay không.

**Chẩn đoán.**
```text
ATS-V-AP-003 [error] in cog `my_app.alpha`:
  Cog my_app.alpha participates in a dependency cycle
  Cog my_app.alpha appears in a cycle of @arch_module(composes_with)
  declarations. Architectural composition graphs must be acyclic.
```

**Khắc phục.** Phá vỡ chu trình bằng cách đưa vào một ranh giới giao thức
(một `type ... is protocol { ... }` mà cả hai cog cùng sử dụng) hoặc bằng
cách trích xuất mối quan tâm dùng chung sang một cog thứ ba.

---

## AP-004 — TierMixing {#ap-004}

**Mức độ:** lỗi · **Pha:** arch-check · **Nhóm:** core

**Vị từ.** `forall callee_tier. caller.at_tier.compatible_with(callee_tier)`.
Tính tương thích tầng (theo `tier_compatible_with` và `verum_kernel::arch::Tier::compatible_with` trong nhân):

- Các kết hợp cùng tầng luôn tương thích.
- `MultiTier(allowed)` tương thích với mọi tầng có trong `allowed`.
- Tầng `Check` không tương thích với bất kỳ tầng thực thi nào (`Interp`,
  `Aot`, `Gpu`), vì nó chỉ dùng để kiểm tra kiểu.
- Các tầng thực thi khác nhau không có cầu nối tầng tường minh thì không
  tương thích.

**Tại sao điều này quan trọng.** Tầng 0 (`Interp`), Tầng 1 (`Aot`), và
Tầng 2 (`Gpu`) có ngữ nghĩa thực thi, quy ước gọi và bất biến thời chạy
khác nhau. Vượt tầng mà không có cầu nối tường minh sẽ phá vỡ sự cô lập
giữa các tầng.

**Khắc phục.** Hoặc đổi `at_tier` thành `MultiTier` bao gồm các tầng được
gọi, hoặc đưa vào chú thích `@bridge_tier(from: Tier.X, to: Tier.Y)`
tường minh (được phân tích cú pháp bởi `verum_kernel::arch_parse::parse_bridge_tier`)
mô tả ranh giới vượt tầng.

---

## AP-005 — FoundationDrift {#ap-005}

**Mức độ:** lỗi · **Pha:** post-arch · **Nhóm:** core

**Vị từ.**
`forall (A, B) ∈ composes. A.foundation = B.foundation ∨ A.foundation ⊑ B.foundation ∨ B.foundation ⊑ A.foundation`.
Hai cog chỉ có thể kết hợp khi nền tảng của chúng giống nhau, hoặc một
nền tảng *được bao hàm trực tiếp* bởi nền tảng kia (chỉ áp dụng cho các
phép nhúng chuẩn: `Mltt → Cic` và `Hott → Cubical`). Việc kết hợp liên
hệ hình yêu cầu một cầu nối hàm tử tường minh được trích dẫn qua
`@framework(bridge_corpus, ...)` hoặc `@arch_corpus(foundation_bridges: [...])`.

**Tại sao điều này quan trọng.** Các nền tảng mang theo những giả định về
độ mạnh siêu lý thuyết. Kết hợp một cog HoTT với một cog chỉ dùng ZFC sẽ
pha trộn các kỷ luật nâng cấp vũ trụ / tính tích lũy vốn khác biệt rõ
rệt; nếu không có cầu nối, các định lý được chứng minh ở nền tảng này
không thể được trích dẫn ở nền tảng kia.

**Khắc phục.** Hoặc đồng bộ các nền tảng (chuyển cog kết hợp về cùng một
nền tảng), hoặc thêm khai báo cầu nối hàm tử dịch trung thực các vị từ.

---

## AP-006 — RegisterMixing {#ap-006}

**Mức độ:** lỗi · **Pha:** arch-check · **Nhóm:** core

**Vị từ.** `forall citation ∈ proof_body(cog). citation.register ∉ Forbidden`.
Theo CVE §6.7 (bất biến phản triết học L6), các định lý hình thức không
được trích dẫn các nguồn viện dẫn uy quyền, hiện tượng luận, truyền
thống, diễn giải hoặc tuyên bố bản thể luận làm căn cứ chịu tải. Phân loại
thanh ghi bị cấm là [`ForbiddenRegisterKind`](../../reference/glossary)
(`AuthoritativeAppeal`, `Phenomenological`, `Traditional`,
`Interpretive`, `OntologicalDeclaration`).

**Tại sao điều này quan trọng.** Căn cứ chịu tải của một chứng minh hình
thức phải mang tính cấu trúc / được nhân giải phóng / được trích dẫn hình
thức. Việc viện dẫn uy quyền ("X đã nói như vậy") là một khiếm khuyết
kiến trúc ở cấp độ chứng minh: nó không kết hợp được dưới kỷ luật trích
dẫn bắc cầu.

**Khắc phục.** Thay thế trích dẫn thuộc thanh ghi bị cấm bằng một tham
chiếu mang tính cấu trúc / được nhân giải phóng / được trích dẫn hình thức.

---

## AP-007 — TxStraddling {#ap-007}

**Mức độ:** lỗi · **Pha:** arch-check · **Nhóm:** core

**Vị từ.** `forall tx : Affine. !crosses_async(tx)`. Một giao dịch affine
(được giữ dưới `@quantity(1)`) không được sống vượt quá phạm vi bất đồng
bộ của nó.

**Tại sao điều này quan trọng.** Một giao dịch bị giữ xuyên qua một điểm
`await` trở nên mơ hồ — tác vụ đang bị tạm dừng có còn giữ khóa của giao
dịch hay không? Các runtime bất đồng bộ khác nhau sẽ trả lời khác nhau;
quy tắc kiến trúc loại bỏ sự mơ hồ này bằng cách cấm về mặt cấu trúc.

**Khắc phục.** Hoặc commit / rollback trước điểm `await`, hoặc tái cấu
trúc khối mang giao dịch vào trong một `nursery { ... }` để đồng thời có
cấu trúc cưỡng chế phạm vi.

---

## AP-008 — ResourceStraddling {#ap-008}

**Mức độ:** lỗi · **Pha:** arch-check · **Nhóm:** core

**Vị từ.** `forall h : LinearResource. !escapes_scope(h)`. File handle, kết
nối cơ sở dữ liệu, mutex — mọi tài nguyên tuyến tính phải được giải phóng
bên trong phạm vi cấp phát của nó (được đóng tường minh hoặc được hủy khi
thoát phạm vi).

**Tại sao điều này quan trọng.** Tài nguyên tuyến tính có các bất biến mà
hệ thống kiểu theo dõi: một file handle đã đóng không được đọc tiếp, một
mutex đã giải phóng không được giữ hai lần. Việc để tài nguyên thoát ra
khỏi phạm vi khiến các bất biến đó rò rỉ vào một ngữ cảnh không thể cưỡng
chế chúng.

**Khắc phục.** Dùng `defer resource.close()` để mọi đường thoát đều giải
phóng handle trong phạm vi, hoặc trả quyền sở hữu tường minh cho bên gọi
qua `@quantity(1)`.

---

## AP-009 — LifecycleRegression {#ap-009}

**Mức độ:** lỗi · **Pha:** post-arch · **Nhóm:** core

**Vị từ.** `forall (citing, cited) ∈ citations. citing.lifecycle.rank() ≤ cited.lifecycle.rank()`.
Một tạo tác có bậc cao hơn không được trích dẫn một tạo tác có bậc thấp
hơn hẳn (vi phạm xảy ra bất cứ khi nào
`citing.lifecycle.rank() > cited.lifecycle.rank()`). Thứ bậc được cố
định (theo `lifecycle_rank` và `verum_kernel::arch::Lifecycle::rank` trong nhân):

`Theorem(6) > {Definition, Conditional}(5) > Postulate(4) > Plan(3) > Hypothesis(2) > Interpretation(1) > {Retracted, Obsolete}(0)`.

**Tại sao điều này quan trọng.** Phép trích dẫn truyền tải độ mạnh chịu
tải: một Định lý `[T]` trích dẫn một Giả thuyết `[H]` khiến định lý chỉ
mạnh ngang với giả thuyết đó. Các tài liệu tự nhận là kho ngữ liệu
trưởng thành không được tự làm yếu mình một cách âm thầm thông qua trích
dẫn ngược.

**Chẩn đoán.**
```text
ATS-V-AP-009 [error] in cog `my_app.checkout`:
  Lifecycle theorem cog cites lower-rank: my_app.experimental.zk_proof (hypothesis)
  A cog at lifecycle stage [theorem] cites cogs at lower stages.
  Higher-confidence artifacts must not depend on lower-confidence ones.
```

**Khắc phục.** Hoặc làm trưởng thành tạo tác được trích dẫn lên tối
thiểu bằng bậc của tạo tác trích dẫn, hoặc hạ bậc tạo tác trích dẫn một
cách tường minh.

---

## AP-010 — CveIncomplete {#ap-010}

**Mức độ:** lỗi ở chế độ nghiêm ngặt và đối với `Lifecycle.Theorem` (nghĩa vụ chưa hoàn thành) · **Pha:** arch-check · **Nhóm:** core

**Vị từ.** `Shape.strict ⇒ Shape.cve_closure.is_fully_closed()`, và vô điều
kiện `Shape.lifecycle = Theorem(…) ⇒ Shape.cve_closure.is_fully_closed()`.
Một cog thuộc một trong hai tiền đề trên phải khai báo đầy đủ cả ba trục
bao đóng CVE:

- **C** — Chứng nhân kiến thiết (hàm hoặc đường dẫn hàm tạo).
- **V** — Chiến lược kiểm chứng (một trong chín nấc thang `@verify(...)`).
- **E** — Tạo tác thực thi được (điểm vào hoặc lệnh kiểm toán).

Trong `arch_anti_pattern.rs`, `check_cve_incomplete` phát ra `Error` khi
`strict: true` (trả về `None` cho các cog không nghiêm ngặt), và bước
kiểm tra bao đóng AT-2 đi kèm `check_theorem_cve_required_v` phát ra
`CveIncomplete` ở mức `Error` cho `Lifecycle.Theorem(…)` bất kể `strict`
(xem [Vòng đời §4.1](../primitives/lifecycle.md) và
[Đóng gói red-team](../red-team.md)). Vì `AntiPatternCode.CveIncomplete`
được phân loại là một nghĩa vụ chưa hoàn thành (`is_unmet_obligation()`),
quá trình biên dịch thông thường hiển thị nó dưới dạng cảnh báo với cùng
mã ổn định, trong khi `verum arch check --strict` và `verum audit` coi nó
là một lỗi gây thất bại. Lưu ý thêm rằng `@arch_module(strict: true)` yêu
cầu đầy đủ cả ba trục CVE ngay tại thời điểm phân tích cú pháp
(`ArchParseError.MissingRequired`).

**Tại sao điều này quan trọng.** Bao đóng CVE là hợp đồng kỹ thuật vận
hành: mọi khẳng định đều phải có chứng nhân kiến thiết, cơ chế kiểm chứng
và tạo tác thực thi được. Thiếu một trục đồng nghĩa với việc khẳng định
không thể kết hợp dưới kỷ luật CVE.

**Khắc phục.** Bổ sung các trục còn thiếu — bằng cách viết dạng bản ghi

```verum
@arch_module(
    cve_closure: CveClosure {
        constructive:        Maybe.Some("explicit_constructor_path"),
        verifiable_strategy: Maybe.Some(VerifyStrategy.Certified),
        executable:          Maybe.Some("verum extract --target=rust"),
    },
)
module my_app.checkout;
```

hoặc các trường phẳng `cve_closure_C: "…", cve_closure_V_strategy:
Certified, cve_closure_E: "…"` (cả hai cách viết đều nạp vào cùng một bộ
ba) — **hoặc** hạ vòng đời xuống trạng thái trung thực (`Definition` /
`Conditional` / `Postulate` / `Plan` / `Hypothesis`).

---

## Xem thêm {#see-also}

- [Tổng quan danh mục phản mẫu](./overview.md) — trang chỉ mục với bảng
  đầy đủ 46 mục và nhóm tính trung thực chứng minh (AP-041..AP-046).
- [Bản thể luận ranh giới / vòng đời / quyền năng + vệ sinh diễn đạt CVE (AP-011..AP-026 + AP-033..AP-040)](./articulation.md)
- [Phản mẫu hình thái-thời gian (AP-027..AP-032)](./mtac.md)
- [Bao đóng ba trục CVE](../cve/overview.md)
- [Nguyên thủy ATS-V — quyền năng, nền tảng, tầng, vòng đời](../primitives/overview.md)
