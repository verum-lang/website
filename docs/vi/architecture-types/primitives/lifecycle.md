---
sidebar_position: 5
title: "Lifecycle — hệ phân loại 7 ký hiệu CVE"
description: "Cách Verum mã hóa độ trưởng thành của mọi tạo tác kiến trúc: chín biến thể ánh xạ lên bảy ký tự CVE chuẩn tắc."
slug: "/vi/docs/architecture-types/primitives/lifecycle"
locale: "vi"
canonicalId: "architecture-types/primitives/lifecycle"
canonicalSha256: "0c6d6c7dab331a46"
---

# Lifecycle — hệ phân loại 7 ký hiệu CVE {#lifecycle-cve-7-symbol-taxonomy}

Mọi cog của Verum đều khai báo `ModuleShape.lifecycle` của mình
(`Shape.lifecycle` ở phía nhân) — vị trí của tạo tác trong
[hệ phân loại bảy ký hiệu CVE](../cve/seven-symbols.md). Khai báo này
được đọc bởi cơ chế kiểm toán, bộ kiểm lỗi (linter), danh mục phản mẫu
của trình biên dịch, và bề mặt hai đối tượng giúp kết xuất cả góc nhìn
dành cho lập trình viên lẫn góc nhìn dành cho kiểm toán viên.

Trang này là tài liệu tham khảo vận hành. Để đọc câu chuyện khái niệm
đằng sau bảy ký hiệu, hãy xem
[CVE — Kiến thiết / Kiểm chứng được / Thực thi được](../cve/overview.md);
để xem bảng ký tự chuẩn tắc, hãy đọc
[CVE — bảy ký hiệu chuẩn tắc](../cve/seven-symbols.md). Trang này giả
định bạn đã nắm cả hai tài liệu đó.

## 1. Biến thể Lifecycle {#1-the-lifecycle-variant}

```verum
public type ConfidenceLevel is
    | Low | Medium | High;

public type Lifecycle is
    | Hypothesis(ConfidenceLevel)
    | Plan(Text)
    | Postulate(Text)
    | Definition
    | Conditional(List<Text>)
    | Theorem(Text)
    | Interpretation(Text)
    | Retracted(Text, Maybe<Text>)
    | Obsolete(Text, Maybe<Text>);
```

Chín biến thể — bảy trong số đó tương ứng với các ký tự CVE chuẩn tắc;
hai biến thể (`Plan` và `Obsolete`) là biến thể kế thừa của ATS-V được
giữ lại để tương thích ngược.

| Biến thể | Ký tự CVE (`lifecycle_cve_glyph`) | Thẻ (`lifecycle_tag`) | Thứ hạng (`lifecycle_rank`) | Hợp lệ trong kho trưởng thành? |
|----------|-----------------------------------|-----------------------|-----------------------------|-------------------------------|
| `Theorem(since)` | `[T]` (`"T"`) | `"theorem"` | 6 | có (đòi hỏi bao đóng CVE đầy đủ) |
| `Definition` | `[D]` (`"D"`) | `"definition"` | 5 | có |
| `Conditional(conditions)` | `[C]` (`"C"`) | `"conditional"` | 5 | có |
| `Postulate(citation)` | `[P]` (`"P"`) | `"postulate"` | 4 | có |
| `Plan(target_completion)` | `"Plan"` (kế thừa) | `"plan"` | 3 | mặc định kế thừa khi không chú thích |
| `Hypothesis(confidence)` | `[H]` (`"H"`) | `"hypothesis"` | 2 | nhân đòi hỏi `@plan(...)` (`AP-034`, hiện kích hoạt vô điều kiện trong trình biên dịch/CLI) |
| `Interpretation(reason)` | `[I]` (`"I"`) | `"interpretation"` | 1 | không — bị cấm ở chế độ `strict: true` (`AP-035`; cờ kho chưa được kết nối) |
| `Retracted(reason, repl)` | `[✗]` (`"✗"`) | `"retracted"` | 0 | không — trích dẫn sẽ sinh ra `AP-033` |
| `Obsolete(reason, repl)` | `[O]` (`"O"`, kế thừa) | `"obsolete"` | 0 | không — cần thay thế trước khi gỡ bỏ |

## 2. Vị trí khai báo {#2-declaration-sites}

Một cog khai báo Lifecycle đúng một lần, trong thuộc tính
`@arch_module(...)` trên câu lệnh `module …;` của nó:

```verum
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LFnd,
    lifecycle:  Lifecycle.Definition,
)
module my_app.checkout;
```

Hai hệ quả:

1. **Một Lifecycle cho mỗi cog.** Lifecycle là một khẳng định ở cấp
   mô-đun, không phải thuộc tính theo từng hàm. Độ chi tiết kiểm chứng
   ở cấp hàm được biểu diễn qua `@verify(strategy)` (thang kiểm chứng).
   (Trong `verum_kernel::arch_parse::parse_lifecycle`, `Hypothesis(...)`
   hiện chuẩn hóa về `ConfidenceLevel.Medium`, `Conditional(...)` chuẩn
   hóa danh sách điều kiện thành rỗng, và `Retracted(...)` chuẩn hóa
   `replacement` thành `Maybe.None`; `@plan(...)` hiện chưa được phân tích
   cú pháp vào `DiagnosticContext.has_plan_attribute`.)
2. **Mặc định và tính nghiêm ngặt.** Khi `lifecycle` bị bỏ qua trong
   `@arch_module(...)`, `shape_default_for_unannotated()` mặc định nó
   thành `Lifecycle.Plan("unspecified")`. Khi `strict: true` được bật,
   trình phân tích cú pháp đòi hỏi bao đóng CVE đầy đủ (`cve_closure`
   hoặc ba trường phẳng `cve_closure_*`), `AP-035` từ chối
   `Lifecycle.Interpretation`, `AP-037` đòi hỏi `declarations.purpose`,
   và đối với `Lifecycle.Theorem(...)`, `AP-038` đòi hỏi
   `declarations.substrate`.

## 3. Thứ tự Lifecycle và kỷ luật trích dẫn {#3-lifecycle-ordering-and-citation-discipline}

Tập sắp thứ tự bộ phận (poset) trên `Lifecycle` đóng vai trò *chịu tải*
trong bộ kiểm tra kiến trúc.
[`AP-009 LifecycleRegression`](../anti-patterns/classical.md#ap-009)
thực thi một bất đẳng thức thứ hạng nghiêm ngặt duy nhất trên mọi trích
dẫn trực tiếp:

> Một cog có Lifecycle ở thứ hạng `R` chỉ có thể trích dẫn các cog có
> Lifecycle ở thứ hạng `≥ R` (vi phạm xảy ra bất cứ khi nào
> `citing.lifecycle.rank() > cited.lifecycle.rank()`).

Thứ tự thứ hạng là:

```text
Theorem(6) > {Definition, Conditional}(5) > Postulate(4) > Plan(3)
  > Hypothesis(2) > Interpretation(1) > {Retracted, Obsolete}(0)
```

Hệ quả của tập thứ tự thứ hạng:

- Một cog `[T]` `Theorem` (hạng 6) chỉ có thể trích dẫn các cog `[T]`
  (hạng 6); việc trích dẫn bất kỳ cog nào có hạng thấp hơn hẳn (chẳng
  hạn `[D]`/`[C]` ở hạng 5, `[P]` ở hạng 4, hoặc `[H]` ở hạng 2) sẽ
  kích hoạt `AP-009`.
- Một cog `[D]` `Definition` hoặc `[C]` `Conditional` (hạng 5) có thể
  trích dẫn `[T]` (6), `[D]` (5), hoặc `[C]` (5), nhưng không được
  trích dẫn `[P]` (4), `Plan` (3), `[H]` (2), `[I]` (1), hoặc
  `[✗]`/`[O]` (0).
- Một cog `[P]` `Postulate` (hạng 4) có thể trích dẫn hạng `≥ 4`, và cứ
  thế đi xuống theo tập thứ tự.

Một cái bẫy phổ biến là thoái lui vòng đời *bắc cầu*: cog `A` (hạng 6)
trích dẫn cog `B` (hạng 6), mà `B` lại trích dẫn cog `C` (hạng 2 `[H]`).
Cạnh trực tiếp `A → B` thỏa mãn `AP-009`, nhưng chuỗi 2 bước `A → B → C`
sẽ kích hoạt
[`AP-024 TransitiveLifecycleRegression`](../anti-patterns/articulation.md#ap-024)
thông qua `verum_kernel::arch_transitive::resolve_transitive_lifecycle_regressions`.

## 4. Hướng dẫn vận hành theo từng biến thể {#4-variant-by-variant-operational-guide}

Mỗi biến thể đều có kỷ luật khuyến nghị về *khi nào nên dùng*, *cần thêm
những thuộc tính bổ sung nào*, và *cách giúp nó trưởng thành*.

### 4.1 `Theorem(since: Text)` — `[T]` {#4-1-theorem-since-text-t}

**Khi nào dùng:** cog đã được chứng minh hoàn chỉnh, các khẳng định kiểm
chứng của nó hoàn tất ở `VerifyStrategy` đã khai báo, và cả ba trục CVE
(Kiến thiết, Kiểm chứng được, Thực thi được) đều đã khép kín.

**Thuộc tính đi kèm:** `@verify(certified)` (hoặc một chiến lược mạnh
khác) trên các hàm công khai, `cve_closure` đầy đủ (dạng bản ghi
`cve_closure: CveClosure { ... }` hoặc dạng phẳng `cve_closure_C` /
`cve_closure_V_strategy` / `cve_closure_E`), và tùy chọn các dấu
`@framework(...)` cho các kết quả bên ngoài được trích dẫn. Trong **chế
độ nghiêm ngặt**, cog cũng phải khai báo:

- `declarations.purpose: Maybe.Some(Purpose { ... })` — các ngưỡng đã
  khai báo để giới hạn việc kiểm toán
  ([`AP-037 BoundlessAudit`](../anti-patterns/articulation.md#ap-037)).
- `declarations.substrate: Maybe.Some(CognitiveSubstrate.AnalyticDecompositional)` —
  công bố nền tảng nhận thức
  ([`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038)).
- `declarations.anchoring: Maybe.Some(...)` — bắt buộc bất cứ khi nào
  `Foundation` nằm **ngoài** sáu hồ sơ thuộc miền CHL
  `{ZfcTwoInacc, Cic, Mltt, Hott, Cubical, Eff}`
  ([`AP-039 AnchoringOverextension`](../anti-patterns/articulation.md#ap-039)).

**Ngữ nghĩa của trục E.** Một Theorem `[T]` đòi hỏi E theo nghĩa
**`StructuralReadiness`**, theo
[ba trục CVE §3.0](../cve/three-axes.md#three-senses). "Hiện đang chạy
trong môi trường sản xuất" (`CurrentExecution`) và "đã từng chạy trong
quá khứ" (`PostFactumChronicle`) là các khái niệm khác biệt; việc đánh
đồng chúng với tính sẵn sàng về mặt cấu trúc là một xung đột thanh ghi.

**Thực thi quy tắc.** Khai báo `Lifecycle.Theorem(...)` mà không có bộ
ba CVE khép kín hoàn toàn sẽ kích hoạt
[`AP-010 CveIncomplete`](../anti-patterns/classical.md#ap-010) ở mức độ
nghiêm trọng `Error` trong `verum_kernel::arch_anti_pattern` **bất kể cờ
`strict`** (bao đóng AT-2 `check_theorem_cve_required_v`). Vì
`CveIncomplete` được phân loại là một nghĩa vụ chưa được đáp ứng
(`verum_kernel::arch_anti_pattern::AntiPatternCode::is_unmet_obligation()`), quá trình biên dịch thông
thường hiển thị nó dưới dạng cảnh báo mang mã `ATS-V-AP-010` để nợ
chứng minh không lan truyền dây chuyền sang các thành phần phụ thuộc,
trong khi `verum arch check --strict` và `verum audit` coi nó là lỗi gây
thất bại (và `strict: true` đòi hỏi cả ba trường CVE ngay tại thời điểm
phân tích cú pháp). Đây là lý do các phần đầu của thư viện chuẩn mặc
định dùng `Lifecycle.Definition`: một mô-đun định nghĩa bề mặt của mình
mà không tuyên bố một định lý sẽ thể hiện điều đó một cách trung thực và
chỉ nâng cấp lên `Theorem` cùng với bao đóng CVE của nó.

**Lộ trình trưởng thành:** không có — `[T]` là trạng thái cuối. Để *rút
lại* một `[T]`, hãy chuyển sang `Lifecycle.Retracted(reason, Maybe.Some(replacement))`.

**Ví dụ:**

```verum
@arch_module(
    lifecycle: Lifecycle.Theorem("v2.1"),
    cve_closure: CveClosure {
        constructive:        Maybe.Some("my_app.crypto.poly1305.mac"),
        verifiable_strategy: Maybe.Some(VerifyStrategy.Certified),
        executable:          Maybe.Some("verum build"),
    },
    declarations: ShapeDeclarations {
        purpose: Maybe.Some(Purpose {
            role: "AEAD primitive: integrity + confidentiality for the payment cog graph",
            k_min: CveThresholdK.FullWitness,
            v_min: CveThresholdV.FullFormalProof,
            e_min: CveThresholdE.StructurallyReady,
        }),
        substrate:      Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
        anchoring:      Maybe.Some(FormalAnchoring.CurryHowardLawvere),
        e_sense:        Maybe.Some(ExecutabilitySense.StructuralReadiness),
        self_reference: Maybe.None,
    },
    strict: true,
)
module my_app.crypto.poly1305;

@verify(certified)
public fn mac(key: Key32, msg: &Bytes) -> Tag16
    where ensures (verify_mac(key, msg, result) == true);
```

### 4.2 `Definition` — `[D]` {#4-2-definition-d}

**Khi nào dùng:** cog thiết lập một *ranh giới* — các kiểu dữ liệu, mục
từ bản thể học năng lực (capability ontology), hằng số cấu hình. Không
có định lý nào cần chứng minh; bản thân các định nghĩa chính là nội dung.

**Thuộc tính đi kèm:** `@derive(...)` cho các dẫn xuất giao thức,
`@repr(C)` cho các bản ghi liên quan đến FFI.

**Lộ trình trưởng thành:** không có — `Definition` là trạng thái cuối.
Nếu ranh giới có thêm các định lý cần hoàn tất chứng minh hình thức,
hãy nâng cấp lên `Conditional` hoặc `Theorem` cùng với bao đóng CVE
đầy đủ.

**Ví dụ:**

```verum
@arch_module(lifecycle: Lifecycle.Definition)
module my_app.config.types;

public type DatabaseUrl is Text { self.starts_with("postgres://") };
public type Port        is Int { 1 <= self && self <= 65535 };
public type MaxRetries  is Int { 0 <= self && self <= 100 };
```

### 4.3 `Conditional(conditions: List<Text>)` — `[C]` {#4-3-conditional-conditions-list-c}

**Khi nào dùng:** cog được chứng minh *dưới các giả định được liệt kê*.
Bên ngoài các giả định đó, các khẳng định của cog không áp dụng. Hữu ích
khi các chứng minh dựa vào bất biến bên ngoài (đảm bảo của hệ điều hành,
hành vi phần cứng, hoặc các tiền điều kiện giao thức tường minh).

**Thuộc tính đi kèm:** `@verify(formal)` (hoặc mạnh hơn) trên các hàm
hoàn tất chứng minh cho các thuộc tính có điều kiện.

**Lộ trình trưởng thành:** hoàn tất các điều kiện (chuyển sang `[T]`)
hoặc hạ cấp xuống `[H]` nếu không thể thỏa mãn các điều kiện.

**Ví dụ:**

```verum
@arch_module(
    lifecycle: Lifecycle.Conditional([
        "host platform is POSIX-compliant",
        "fs.realpath returns a canonical path",
        "process has CWD permissions on the target tree",
    ]),
)
module my_app.fs.canonical;
```

*(Lưu ý: `parse_lifecycle` hiện chấp nhận `Lifecycle.Conditional(...)`
và lưu trữ một danh sách điều kiện rỗng trong `Shape` đã phân tích cú
pháp.)*

### 4.4 `Postulate(citation: Text)` — `[P]` {#4-4-postulate-citation-text-p}

**Khi nào dùng:** cog được chấp nhận *mà không có* chứng minh nội bộ,
dựa trên sức nặng của một trích dẫn bên ngoài: một bài báo được bình
duyệt, một kho chứng minh đã xuất bản, hoặc một tiên đề hoàn tất nghĩa
vụ của nhân (kernel discharge axiom).

**Thuộc tính đi kèm:** `@framework(name, "citation")` hoặc
`@kernel_discharge("...")` trên các tiên đề giả định để `verum audit
--framework-axioms` và `verum audit --arch-discharges` liệt kê được
chúng.

**Lộ trình trưởng thành:** thường là trạng thái cuối. Để nội hóa một
giả định (thay thế sự tin cậy bên ngoài bằng chứng minh nội bộ), hãy
tốt nghiệp lên `[C]` hoặc `[T]` và gỡ bỏ trích dẫn tiên đề khung lý
thuyết.

**Ví dụ:**

```verum
@arch_module(
    lifecycle: Lifecycle.Postulate(
        "Joux 2009 · 'Algorithmic Cryptanalysis' · Theorem 4.2"
    ),
)
module my_app.crypto.security_arguments;

@framework(joux_2009, "Theorem 4.2 — generic group lower bound")
public axiom generic_group_lower_bound() -> Bool;
```

### 4.5 `Plan(target_completion: Text)` — *(kế thừa)* {#4-5-plan-targetcompletion-text-legacy}

**Khi nào dùng:** công việc đã cam kết nhưng chưa được cài đặt. Khác với
`[P]` Postulate (vốn mang trích dẫn bên ngoài làm chỗ dựa). Cũng được
dùng làm `lifecycle` mặc định trong `shape_default_for_unannotated()`
(`Lifecycle.Plan("unspecified")`).

**Tại sao vẫn giữ lại.** Các khai báo `@arch_module(lifecycle: Lifecycle.Plan(...))`
hiện có vẫn tiếp tục được hỗ trợ để tương thích ngược.

**Hướng dẫn thay thế.** Mã mới nên ưu tiên
`Lifecycle.Hypothesis(ConfidenceLevel.Medium)` ghép đôi với một kế hoạch
trưởng thành tường minh (lưu ý rằng `@plan(...)` hiện chưa được kết nối
vào `DiagnosticContext.has_plan_attribute`), `Postulate` cho các giả
định có trích dẫn, và `Conditional` cho các chứng minh có điều kiện.

**Xử lý khi kiểm toán.** `Plan` mang thứ hạng `3` (trên `Hypothesis` ở
hạng 2 và dưới `Postulate` ở hạng 4) và thẻ `"plan"` / ký tự `"Plan"`.
Tự thân nó không kích hoạt lỗi, mặc dù các cog có hạng cao hơn
(`Theorem`, `Definition`, `Conditional`, `Postulate`) không thể trích
dẫn một cog `Plan` mà không kích hoạt `AP-009 LifecycleRegression`.

### 4.6 `Hypothesis(confidence: ConfidenceLevel)` — `[H]` {#4-6-hypothesis-confidence-confidencelevel-h}

**Khi nào dùng:** suy đoán hoặc đang thiết kế chủ động khi chưa có
chứng minh hay kiểm thử. Trong vị từ phía nhân
`check_hypothesis_without_maturation_plan`, một cog `[H]` không có
`ctx.has_plan_attribute` sẽ kích hoạt
[`AP-034 HypothesisWithoutMaturationPlan`](../anti-patterns/articulation.md#ap-034)
(`Error` ở chế độ nghiêm ngặt, `Warning` ở chế độ mềm). Trong lượt
chạy hiện tại của trình biên dịch và CLI, `@plan(...)` chưa được phân
tích cú pháp vào `has_plan_attribute`, nên `AP-034` kích hoạt trên mọi
cog `Lifecycle.Hypothesis` (và `parse_lifecycle` chuẩn hóa mức độ tin
cậy đã phân tích cú pháp về `ConfidenceLevel.Medium`).

**Thuộc tính đi kèm:** `@plan(target: "...", milestones: [...])`
(quy ước tài liệu cho đến khi được kết nối vào `has_plan_attribute`).

**Lộ trình trưởng thành:** khi cog trưởng thành, chuyển sang:

- `Conditional(...)` ngay khi có chứng minh dưới các giả thiết tường minh,
- `Theorem(...)` ngay khi có chứng minh vô điều kiện với bao đóng CVE đầy đủ, hoặc
- `Retracted(...)` nếu giả thuyết bị từ bỏ hoặc bị bác bỏ.

**Ví dụ:**

```verum
@arch_module(lifecycle: Lifecycle.Hypothesis(ConfidenceLevel.Medium))
@plan(
    target:     "v0.5",
    milestones: ["spec drafted", "POC built", "verified", "shipped"],
)
module my_app.experimental.zk_proof;
```

### 4.7 `Interpretation(reason: Text)` — `[I]` {#4-7-interpretation-reason-text-i}

**Khi nào dùng:** cog đã được viết ra với cả ba trục CVE đều vắng mặt
và không có kế hoạch trưởng thành. *Chỉ mang tính chuyển tiếp*. Một kho
trưởng thành chứa đúng 0 mục `[I]` — mọi Interpretation đều phải trưởng
thành lên trạng thái cao hơn hoặc bị xóa trước khi phát hành.

Ở chế độ `strict: true` (hoặc khi `ctx.in_mature_corpus` được đặt trong
các kiểm tra phía nhân — `phase_ats_v` và `verum audit --arch-corpus`
hiện giữ `in_mature_corpus` ở giá trị `false`, nên chỉ `strict: true`
mới kích hoạt nó trên đường dẫn trình biên dịch/CLI), việc khai báo
`Lifecycle.Interpretation(...)` kích hoạt
[`AP-035 InterpretationInMatureCorpus`](../anti-patterns/articulation.md#ap-035)
(`Error`), và `lifecycle_is_mature_corpus_forbidden` trả về `true` duy
nhất cho `Interpretation`.

**Lộ trình trưởng thành:** chứng minh (`→ [T]` / `[C]`), hạ cấp kèm kế
hoạch (`→ [H]` + `@plan(...)`), hoặc xóa bỏ.

### 4.8 `Retracted(reason: Text, replacement: Maybe<Text>)` — `[✗]` {#4-8-retracted-reason-text-replacement-maybe}

**Khi nào dùng:** tạo tác đã bị rút lại có chủ đích — bị bác bỏ, bị
ngừng dùng (deprecated), hoặc bị loại khỏi phạm vi. Bản ghi được lưu giữ
như một *ví dụ phản diện* trong biên niên sử kiểm toán.

Việc trích dẫn một cog `[✗]` từ bất kỳ vòng đời nào không phải là rút
lại sẽ kích hoạt
[`AP-033 RetractedCitationUse`](../anti-patterns/articulation.md#ap-033)
ở mức độ nghiêm trọng `Error` bất kể thứ hạng của cog trích dẫn. (Một
cog `[✗]` trích dẫn một cog `[✗]` khác được phép để liên kết biên niên
sử.)

**Ví dụ:**

```verum
@arch_module(
    lifecycle: Lifecycle.Retracted(
        "weak primitive — deprecated by NIST SP 800-131A",
        Maybe.Some("my_app.crypto.aes256_gcm"),
    ),
)
module my_app.crypto.des_legacy;
```

*(Lưu ý: `parse_lifecycle` hiện thu nhận đối số chuỗi đầu tiên làm
`reason` và đặt `replacement` thành `Maybe.None`.)*

### 4.9 `Obsolete(reason: Text, replacement: Maybe<Text>)` — *(kế thừa)* {#4-9-obsolete-reason-text-replacement-maybe-legacy}

**Khi nào dùng:** đã ngừng dùng (deprecated) và lên lịch gỡ bỏ. Ít
nghiêm ngặt hơn `[✗]` Retracted: tạo tác vẫn hoạt động trong khi các
bên gọi di chuyển sang phương án mới, và việc trích dẫn nó không kích
hoạt `AP-033` (tuy nhiên các cog có hạng cao hơn khi trích dẫn một cog
`Obsolete` hạng 0 vẫn kích hoạt `AP-009 LifecycleRegression`).

**Hướng dẫn thay thế.** Mã mới nên ưu tiên
`Lifecycle.Retracted(reason, Maybe.Some(replacement))` cho các trường
hợp rút lại tường minh và `Lifecycle.Definition` cho các mô-đun ranh
giới `[D]`.

## 5. Tóm tắt các kiểm tra tại thời điểm biên dịch {#5-compile-time-checks-summary}

Bộ kiểm tra kiểu kiến trúc thực thi các kiểm tra liên quan đến
Lifecycle sau đây trong `verum_kernel::arch_anti_pattern` và
`verum_kernel::arch_parse`:

| Kiểm tra | Mã / Lỗi | Khi nào kích hoạt |
|----------|----------|-------------------|
| Cog trích dẫn có thứ hạng cao hơn hẳn cog được trích dẫn | [`AP-009 LifecycleRegression`](../anti-patterns/classical.md#ap-009) (`ATS-V-AP-009`) | trích dẫn trực tiếp |
| Chuỗi bắc cầu (`depth ≥ 2`) chạm tới một cog có thứ hạng thấp hơn | [`AP-024 TransitiveLifecycleRegression`](../anti-patterns/articulation.md#ap-024) (`ATS-V-AP-024`) | duyệt ngang bắc cầu |
| `Lifecycle.Theorem(...)` thiếu bao đóng CVE đầy đủ (hoặc `strict: true` thiếu các trục CVE) | [`AP-010 CveIncomplete`](../anti-patterns/classical.md#ap-010) (`ATS-V-AP-010`) / `ArchParseError.MissingRequired` | khai báo / kiểm tra kiến trúc |
| Cog đang hoạt động trích dẫn một cog `[✗]` `Retracted` | [`AP-033 RetractedCitationUse`](../anti-patterns/articulation.md#ap-033) (`ATS-V-AP-033`) | trích dẫn trực tiếp |
| `[H]` `Hypothesis` không có `has_plan_attribute` | [`AP-034 HypothesisWithoutMaturationPlan`](../anti-patterns/articulation.md#ap-034) (`ATS-V-AP-034`) | vị trí khai báo (`@plan` chưa được kết nối, nên hiện kích hoạt trên mọi cog `Hypothesis`) |
| `[I]` `Interpretation` trong `strict: true` (hoặc `in_mature_corpus` phía nhân) | [`AP-035 InterpretationInMatureCorpus`](../anti-patterns/articulation.md#ap-035) (`ATS-V-AP-035`) | vị trí khai báo (`strict: true` trong trình biên dịch/CLI) |
| `[T]` `Theorem` nghiêm ngặt không có `declarations.substrate` | [`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038) (`ATS-V-AP-038`) | vị trí khai báo |
| `[T]` `Theorem` dưới nền tảng ngoài miền CHL không có `declarations.anchoring` | [`AP-039 AnchoringOverextension`](../anti-patterns/articulation.md#ap-039) (`ATS-V-AP-039`) | vị trí khai báo |

Tất cả các kiểm tra này chạy tĩnh tại thời điểm biên dịch hoặc kiểm
toán với chi phí thời gian chạy bằng 0.

## 6. Liệt kê tại thời điểm kiểm toán {#6-audit-time-enumeration}

`verum audit --arch-corpus` duyệt qua mọi cog được chú thích, chạy toàn
bộ 46 kiểm tra phản mẫu trên khắp kho, in ra một bảng theo từng cog, và
ghi tệp `target/audit-reports/arch-corpus.json` (ghi lại `lifecycle_tag`,
`foundation`, `stratum`, `mount_count` và `violations` của mỗi cog):

```text
$ verum audit --arch-corpus

ATS-V whole-corpus cross-cog architectural analysis
─────────────────────────────────────────────────────
  N annotated cogs walked; 0 cross-cog violations.

  Cog                                       Foundation      Stratum   Mounts   Violations
  ────────────────────────────────────────  ──────────────  ────────  ───────  ──────────
  my_app.crypto.poly1305                    zfc_two_inacc   l_fnd     2        0
  my_app.config.types                       zfc_two_inacc   l_fnd     1        0
  ...

✓ ATS-V whole-corpus analysis: 0 anti-pattern violations across N cogs.

Report: target/audit-reports/arch-corpus.json
```

Truyền `--format json` để xuất trực tiếp dữ liệu JSON có cấu trúc ra
stdout nhằm phục vụ lưu trữ về sau hoặc truy vấn phân bố vòng đời.

## 7. Truy cập ở mức lập trình {#7-programmatic-access}

Cả hai phía đều cung cấp các hàm truy cập thuần dữ liệu đồng bộ với
nhau được ghim bởi [`cross-side-pin`](../cross-side-pin.md):

**Phía Verum (`core.architecture.types`):**

- `lifecycle_tag(lc: Lifecycle) -> Text` — thẻ một từ
  (`"theorem"`, `"definition"`, `"conditional"`, `"postulate"`,
  `"plan"`, `"hypothesis"`, `"interpretation"`, `"retracted"`,
  `"obsolete"`).
- `lifecycle_cve_glyph(lc: Lifecycle) -> Text` — ký tự chuẩn tắc
  (`"T"`, `"D"`, `"C"`, `"P"`, `"Plan"`, `"H"`, `"I"`, `"✗"`, `"O"`).
- `lifecycle_rank(lc: Lifecycle) -> Int` — thứ hạng số nguyên `0..=6`
  được dùng bởi `AP-009` và `AP-024`.
- `lifecycle_is_mature_corpus_forbidden(lc: Lifecycle) -> Bool` —
  `true` nếu và chỉ nếu là `Interpretation(_)`.

**Phía nhân (`verum_kernel::arch::Lifecycle`):**

- `lifecycle.meta() -> LifecycleMeta` — nguồn chân lý duy nhất trả về
  `{ tag, cve_glyph, rank }`.
- `lifecycle.tag()`, `lifecycle.cve_glyph()`, `lifecycle.rank()` và
  `lifecycle.is_mature_corpus_forbidden()` — các phép chiếu trên `meta()`.

## 8. Tham chiếu chéo {#8-cross-references}

- [Tổng quan về CVE](../cve/overview.md) — khung tính đúng đắn phổ quát.
- [CVE — bảy ký hiệu chuẩn tắc](../cve/seven-symbols.md) — tài liệu
  tham khảo về ký tự.
- [CVE — bảy lớp](../cve/seven-layers.md) — vị trí của Lifecycle trong
  việc áp dụng CVE theo từng lớp.
- [Shape](./shape.md) — vật mang tổng hợp mà Lifecycle là một trường
  trong đó.
- [Phản mẫu AP-009 LifecycleRegression](../anti-patterns/classical.md#ap-009)
- [Phản mẫu AP-010 CveIncomplete](../anti-patterns/classical.md#ap-010)
- [Phản mẫu AP-024 TransitiveLifecycleRegression](../anti-patterns/articulation.md#ap-024)
- [Phản mẫu AP-033 RetractedCitationUse](../anti-patterns/articulation.md#ap-033)
- [Phản mẫu AP-034 HypothesisWithoutMaturationPlan](../anti-patterns/articulation.md#ap-034)
- [Phản mẫu AP-035 InterpretationInMatureCorpus](../anti-patterns/articulation.md#ap-035)
