---
sidebar_position: 4
title: "CVE — Bảy ký hiệu chuẩn tắc"
description: "Hệ phân loại bảy ký tự phân loại mọi tạo tác Verum: [T] [D] [C] [P] [H] [I] [✗]."
slug: "/vi/docs/architecture-types/cve/seven-symbols"
locale: "vi"
canonicalId: "architecture-types/cve/seven-symbols"
canonicalSha256: "3ae3b2ad64344617"
---

# CVE — Bảy ký hiệu chuẩn tắc {#cve-seven-canonical-symbols}

## Tự áp dụng CVE cho tài liệu {#document-cve-declarations}

```verum
ShapeDeclarations {
    purpose: Maybe.Some(Purpose {
        role: "canonical glyph-by-glyph specification of the seven-symbol status taxonomy",
        k_min: CveThresholdK.FullWitness,
        v_min: CveThresholdV.NamedCertification,
        e_min: CveThresholdE.StructurallyReady,
    }),
    substrate:      Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
    anchoring:      Maybe.Some(FormalAnchoring.CurryHowardLawvere),
    e_sense:        Maybe.Some(ExecutabilitySense.StructuralReadiness),
    self_reference: Maybe.None,
}
```

`Lifecycle`: `[D]` Định nghĩa (bảy ký hiệu được định nghĩa tại đây; các
điểm sử dụng ở tầng sau dùng lại các định nghĩa này). Chốt kiểm định liên
phía: `pin_lifecycle_variants_aligned` trong
`crates/verum_kernel/tests/k_arch_v_alignment.rs`.

Mọi tạo tác Verum mang đúng một trong bảy trạng thái CVE chuẩn tắc, được
hiển thị dưới dạng một ký hiệu nhỏ gọn. Các ký hiệu này được sử dụng xuyên
suốt các báo cáo kiểm toán, trong kiểu nguyên thủy ATS-V
[`Lifecycle`](../primitives/lifecycle.md), và trong các chẩn đoán do
trình biên dịch, trình kiểm tra quy tắc (linter) và LSP phát ra.

Bảy ký hiệu bao phủ *mọi* ô hữu hiệu của
[bảng chân trị CVE](./seven-configurations.md). Các cấu hình không xuất
hiện trong bảng không phải bị bỏ sót — chúng mang tính chuyển tiếp hoặc
không đạt tới được trong thực tế (một khẳng định "kiểm chứng được nhưng
không mang tính kiến tạo" là không ổn định).

## 1. Tổng quan về hệ phân loại {#1-the-taxonomy-at-a-glance}

| Ký hiệu | Tên biến thể | C | V | E | Tóm tắt một dòng |
|---|---|---|---|---|---|
| `[T]` | Định lý (Theorem) | có mặt | có mặt | có mặt | Khép kín toàn phần — đã chứng minh, thực thi được, khẳng định mạnh nhất. |
| `[D]` | Định nghĩa (Definition) | có mặt | tầm thường | có mặt | Ranh giới đặt theo quy ước; không có gì để chứng minh. |
| `[C]` | Có điều kiện (Conditional) | có đ.k. | có đ.k. | có đ.k. | Được chứng minh dưới các giả thiết đã liệt kê. |
| `[P]` | Định đề (Postulate) | có mặt | bên ngoài | có mặt | Được chấp nhận thông qua trích dẫn bên ngoài. |
| `[H]` | Giả thuyết (Hypothesis) | bán phần | vắng mặt | vắng mặt | Mang tính suy đoán, kèm kế hoạch trưởng thành. |
| `[I]` | Diễn giải (Interpretation) | vắng mặt | vắng mặt | vắng mặt | Chỉ mang tính mô tả; trạng thái chuyển tiếp. |
| `[✗]` | Rút lại (Retracted) | k/á | k/á | k/á | Đã thu hồi; bản ghi được giữ lại làm ví dụ phản diện. |

Một trạng thái kế thừa riêng biệt — `Obsolete` (được `lifecycle_cve_glyph`
hiển thị thành `"O"`) — được giữ lại cho ý nghĩa "đã lỗi thời, dự kiến
loại bỏ". Nó *ít* nghiêm ngặt hơn `[✗]` Rút lại: tạo tác vẫn hoạt động
nhưng dự kiến sẽ được thay thế. Mã mới nên ưu tiên dùng `[✗]` cho các
lần thu hồi có chủ đích.

### 1.1. Ba nghĩa của E (tính thực thi được) {#three-senses-of-e}

Trục CVE-E phân tách ba nghĩa khác nhau về mặt vận hành của "thực thi
được" — xem [ba trục §3.0](./three-axes.md#three-senses) để biết phép
phân giải nghĩa chuẩn tắc:

| Nghĩa | Ý nghĩa | Có là chuẩn tắc cho E không? |
|---|---|---|
| **Sẵn sàng cấu trúc (Structural readiness)** | Tạo tác thừa nhận một biểu diễn hoạt động có thể triển khai trong môi trường phù hợp | Có — ĐÂY CHÍNH LÀ trục E |
| **Thực thi hiện tại (Current execution)** | Tạo tác hiện đang chạy trong môi trường vận hành thực tế | Mạnh hơn — đặc trưng cho độ chín L0, KHÔNG phải trục E |
| **Biên niên sử hậu kiểm (Post-factum chronicle)** | Lịch sử tích lũy của các lần thực thi trong quá khứ | Tư liệu cho biên niên sử phản mong manh §15, KHÔNG phải trục E |

Kiểu liệt kê `ExecutabilitySense` phía Verum
(`core.architecture.types.ExecutabilitySense`) phơi bày cả ba; chốt
kiểm định tính đúng đắn `executability_sense_canonical_unique`
(`core/architecture/types.vr`) cưỡng chế rằng chỉ có đúng một giá trị
(`StructuralReadiness`) làm neo cho CVE-E. Đánh đồng các nghĩa với nhau
là một va chạm ngữ vực và gây ra các khiếm khuyết âm thầm trong biên
niên sử kiểm toán (kiểm toán đọc thấy "thực thi được" nhưng tạo tác không
triển khai được, hoặc ngược lại).

Hệ phân loại bảy ký hiệu xem xét E theo **nghĩa sẵn sàng cấu trúc**:
một `[T]` Định lý đòi hỏi tạo tác có thể triển khai được, chứ không chỉ
đơn thuần "đang chạy hôm nay" hay "đã chạy hôm qua".

## 2. Tập thứ tự bộ phận Lifecycle {#2-the-lifecycle-poset}

Bảy ký hiệu (cộng thêm các biến thể kế thừa `Plan` và `Obsolete`) tạo
thành một thứ tự bộ phận theo `rank`. Phản mẫu
[`AP-009 LifecycleRegression`](../anti-patterns/classical.md#ap-009)
sử dụng thứ tự này để bác bỏ các trích dẫn đi từ một tạo tác có hạng cao
tới một tạo tác được trích dẫn có hạng thấp hơn hẳn.

```text
  rank 6  [T] Theorem ─────────────────────────────────────┐
                                                            │
  rank 5  [D] Definition ── [C] Conditional ── (peers)     │
                                                            │
  rank 4  [P] Postulate                                    │
                                                            │
  rank 3  Plan (ATS-V legacy — committed but not built)    │
                                                            │
  rank 2  [H] Hypothesis                                   │
                                                            │
  rank 1  [I] Interpretation                               │
                                                            │
  rank 0  [✗] Retracted ── [O] Obsolete ── (peers)         │
                                                            │
   ↑ một tạo tác hạng cao ĐƯỢC PHÉP trích dẫn tạo tác hạng cao ──┘
   ↓ một tạo tác hạng cao KHÔNG ĐƯỢC trích dẫn tạo tác hạng thấp
```

Tập thứ tự bộ phận này không phải thứ tự toàn phần — `[D]` và `[C]` ngang
hàng nhau (hạng 5), và `[✗]` và `[O]` ngang hàng nhau (hạng 0). Tập thứ
tự bộ phận được bảo toàn xuyên suốt các lệnh nhập, `mount`, và các cạnh
`composes_with`. Một cog `[T]` trích dẫn một cog `[H]` sẽ tạo ra một chẩn
đoán `LifecycleRegression` tại thời điểm biên dịch kèm tên của cog trích
dẫn, tên của cog được trích dẫn và độ chênh lệch hạng.

## 3. Đặc tả từng ký hiệu {#3-glyph-by-glyph-specification}

### 3.1 `[T]` Định lý — khép kín CVE toàn phần {#3-1-t-theorem-full-cve-closure}

**Biến thể:** `Lifecycle.Theorem(since)`

**CVE:** C ∧ V ∧ E — cả ba trục đều dương.

**Bộ kiến tạo:** tường minh, tính toán được, hạng nhất.
**Phép kiểm tra:** mang tính thuật toán, có chặn, kiểm tra được bởi nhân.
**Thực thi được:** trích xuất ra mã chạy được mà không cần cơ chế dự
phòng kiểm chứng lúc chạy.

**Khi nào dùng:** tạo tác đã được chứng minh hoàn chỉnh, chứng minh đã
được nhân tin cậy kiểm tra lại, và hành vi lúc chạy khớp với đặc tả. Đây
là khẳng định mạnh nhất mà Verum có thể đưa ra. Một cog `Theorem` *có thể*
được trích dẫn từ bất kỳ vòng đời nào khác, có thể được trích xuất sang
bất kỳ đích nào, và là vòng đời duy nhất phù hợp để gắn nhãn "an toàn
trọng yếu".

**Ví dụ minh họa:**

```verum
@arch_module(
    lifecycle: Lifecycle.Theorem("v1.0"),
    cve_closure_C: "my_app.crypto.aead.encrypt",
    cve_closure_V_strategy: VerifyStrategy.Certified,
    cve_closure_E: "verum test",
)
@verify(certified)
module my_app.crypto.aead;

public fn encrypt(key: Key32, nonce: Nonce, plaintext: &Bytes)
    -> Bytes
    where ensures (decrypt(key, nonce, result) == Maybe.Some(plaintext))
{ … }
```

Chú thích `@verify(certified)` giải quyết hậu điều kiện bằng các bộ máy
kiểm chứng kiểm chứng chéo lẫn nhau, xuất ra chứng chỉ chứng minh, và
kiểm tra lại chứng chỉ đó thông qua nhân. Chú thích
`Lifecycle.Theorem("v1.0")` (cùng với các trường khép kín CVE bắt buộc
theo AT-2 / `AP-010`) ghim sự kiện này ở tầng kiến trúc.

### 3.2 `[D]` Định nghĩa — ranh giới theo quy ước {#3-2-d-definition-boundary-by-fiat}

**Biến thể:** `Lifecycle.Definition`

**CVE:** C ∧ tầm thường ∧ E — có bộ kiến tạo, phép kiểm tra tầm thường
(định nghĩa không có nội dung cần kiểm chứng), thực thi được theo nghĩa
tầm thường (định nghĩa quy giản về chính nó).

**Khi nào dùng:** tạo tác thiết lập một *ranh giới* — một khai báo kiểu,
một mục trong bản thể luận năng lực, một hằng số nền tảng. Không có định
lý nào cần chứng minh; chính định nghĩa *là* nội dung.

**Ví dụ minh họa:**

```verum
@arch_module(lifecycle: Lifecycle.Definition)
module my_app.config.types;

public type DatabaseUrl is Text { self.starts_with("postgres://") };
```

`DatabaseUrl` định nghĩa thế nào là một URL cơ sở dữ liệu trong mã nguồn
này. Không có định lý nào cần chứng minh về bản thân định nghĩa; mã ở tầng
sau tạo ra một `DatabaseUrl` phải thỏa mãn kiểu tinh chỉnh, nhưng trạng
thái CVE của định nghĩa là `[D]`.

### 3.3 `[C]` Có điều kiện — được chứng minh dưới các giả thiết {#3-3-c-conditional-proven-under-hypotheses}

**Biến thể:** `Lifecycle.Conditional(conditions: List<Text>)`

**CVE:** C ∧ V ∧ E — *tương đối với các điều kiện đã liệt kê*. Ngoài phạm
vi các điều kiện, tạo tác là không xác định; bên trong, nó được đọc như
một `[T]` Định lý.

**Khi nào dùng:** chứng minh dựa vào các giả thiết mà bản thân tạo tác
không tự giải quyết — điển hình là các giới hạn quyền năng, bất biến môi
trường, hoặc khẳng định tính đúng đắn từ bên ngoài. Các điều kiện được
liệt kê nguyên văn để các kiểm toán viên ở tầng sau có thể xác minh chúng
tại điểm gọi.

**Ví dụ minh họa:**

```verum
@arch_module(
    lifecycle: Lifecycle.Conditional([
        "host platform is POSIX-compliant",
        "fs.realpath returns a canonical path",
    ]),
)
@verify(formal)
module my_app.fs.canonical;

public fn canonicalise(path: &Text) -> Result<Text, Error>
    where ensures (result is Result.Ok(c) => is_absolute(c) && no_dotdot(c))
{ … }
```

Tính đúng đắn của hàm phụ thuộc vào điều kiện `fs.realpath` trả về một
đường dẫn chuẩn tắc — một tính chất mà hệ điều hành bao quanh nợ chương
trình. Kiểm toán viên xác minh các điều kiện từ bên ngoài; bản thân tạo
tác là `[C]`.

### 3.4 `[P]` Định đề — được chấp nhận qua trích dẫn {#3-4-p-postulate-accepted-via-citation}

**Biến thể:** `Lifecycle.Postulate(citation: Text)`

**CVE:** C ∧ bên ngoài ∧ E — có bộ kiến tạo, phép kiểm tra được ủy thác
cho một cơ sở tin cậy bên ngoài, thực thi được.

**Khi nào dùng:** tạo tác được chấp nhận *mà không có* chứng minh nội bộ,
dựa trên sức nặng của một trích dẫn bên ngoài: một bài báo bình duyệt,
một kho chứng minh đã xuất bản, một tiên đề giải quyết của nhân. Trích
dẫn là bắt buộc và phải đọc được bằng máy.

**Ví dụ minh họa:**

```verum
@arch_module(
    lifecycle: Lifecycle.Postulate(
        "verum_internal · core/proof/kernel_bridge · K-Universe-Ascent"
    ),
)
module my_app.universe.bridge;

@framework(verum_internal_meta, "K-Universe-Ascent (kernel rule)")
public axiom k_universe_ascent_admitted() -> Bool;
```

Cog khai báo rằng nội dung của nó dựa trên quy tắc `K-Universe-Ascent`
của nhân, vốn được cơ sở tin cậy chấp nhận. Lưu ý rằng `@framework(...)`
gắn vào các khai báo `axiom` / `theorem` / `lemma` / `corollary` bên
trong mô-đun (không phải vào chính phần đầu `module`) để
`verum audit --framework-axioms` liệt kê từng mục được trích dẫn.

### 3.5 `[H]` Giả thuyết — suy đoán kèm kế hoạch {#3-5-h-hypothesis-speculative-with-a-plan}

**Biến thể:** `Lifecycle.Hypothesis(confidence: ConfidenceLevel)`

**CVE:** C bán phần ∧ vắng V ∧ vắng E — có thể có phát biểu, nhưng không
có phép kiểm tra và không có dạng thực thi được.

**Khi nào dùng:** tạo tác là một *phép cược* mà đội ngũ đang thực hiện —
đã được phát biểu, có xếp mức độ tin cậy (`Low` / `Medium` / `High`),
nhưng chưa được chứng minh lẫn hiện thực hóa. Một tạo tác `[H]` được đi
kèm với một kế hoạch trưởng thành; trong danh mục của nhân, một giả
thuyết không có kế hoạch sẽ kích hoạt
[`AP-034 HypothesisWithoutMaturationPlan`](../anti-patterns/articulation.md#ap-034).
(Trong lượt phân tích cú pháp/trình biên dịch hiện tại, `@plan(...)`
chưa được nối dây vào `DiagnosticContext.has_plan_attribute`, nên
`AP-034` hiện kích hoạt trên mọi cog `Lifecycle.Hypothesis`;
`parse_lifecycle` cũng chuẩn hóa `Hypothesis(...)` thành
`ConfidenceLevel.Medium`, `Conditional(...)` thành danh sách điều kiện
rỗng, và `Retracted(...)` thành `replacement: Maybe.None`.)

**Ví dụ minh họa:**

```verum
@arch_module(lifecycle: Lifecycle.Hypothesis(ConfidenceLevel.Medium))
@plan(target: "v0.5", milestones: ["spec drafted", "POC built", "verified"])
module my_app.experimental.zk_proof;
```

Cog này đang trong giai đoạn thiết kế tích cực. Mã sản phẩm KHÔNG ĐƯỢC
trích dẫn nó: việc trích dẫn `[H]` (hạng 2) từ một `[T]` Định lý (hạng 6)
hoặc bất kỳ cog hạng cao hơn nào sẽ kích hoạt `AP-009 LifecycleRegression`
(và các chuỗi nhiều bước kích hoạt `AP-024 TransitiveLifecycleRegression`).

### 3.6 `[I]` Diễn giải — chỉ mang tính mô tả {#3-6-i-interpretation-descriptive-only}

**Biến thể:** `Lifecycle.Interpretation(reason: Text)`

**CVE:** vắng C ∧ vắng V ∧ vắng E — không có trục nào trong ba trục có
mặt. Tạo tác chỉ tồn tại *duy nhất* dưới dạng văn xuôi mô tả.

**Khi nào dùng:** *chuyển tiếp* — tạo tác đã được viết ra nhưng chưa được
diễn đạt lại theo bất kỳ trạng thái cao hơn nào. Các kho tri thức trưởng
thành BẮT BUỘC chứa không mục `[I]` nào.
[`AP-035 InterpretationInMatureCorpus`](../anti-patterns/articulation.md#ap-035)
gắn cờ mọi chú thích `[I]` trên cog được khai báo ở chế độ `strict: true`
hoặc bên trong một kho tri thức trưởng thành; chẩn đoán buộc tác giả
hoặc nâng cấp (`[H]` kèm kế hoạch, `[C]` kèm điều kiện, hoặc cao hơn)
hoặc gỡ bỏ chú thích.

**Tại sao trạng thái này lại tồn tại:** trong giai đoạn thăm dò kiến trúc
ban đầu, một số tạo tác được viết ra trước khi bất kỳ bộ máy C/V/E nào
được hiện thực hóa. Đặt tên trạng thái là `[I]` thay vì "todo" buộc đội
ngũ hoặc làm cho nó trưởng thành một cách tường minh hoặc rút lại nó một
cách tường minh — không có con đường im lặng nào đi từ `[I]` tới "trong
sản phẩm".

### 3.7 `[✗]` Rút lại — đã thu hồi {#37-retracted--withdrawn}

**Biến thể:** `Lifecycle.Retracted(reason: Text, replacement: Maybe<Text>)`

**CVE:** không áp dụng — tạo tác đã bị thu hồi.

**Khi nào dùng:** một tạo tác đã khai báo trước đó bị bác bỏ, lỗi thời
hoặc bị thay thế. Bản ghi được lưu giữ như một *ví dụ phản diện* trong
biên niên sử kiểm toán, nhưng không một cog đang hoạt động nào được phép
trích dẫn `[✗]`.

Một chú thích `[✗]` BẮT BUỘC phải mang theo:

1. Một `reason` — tại sao nó bị rút lại? (bị bác bỏ, bị thay thế, bị loại
   khỏi phạm vi, v.v.)
2. Một `replacement` tùy chọn — tên chuẩn tắc của tạo tác thay thế nó,
   nếu có.

Trích dẫn một cog `[✗]` từ một vòng đời đang hoạt động sẽ tạo ra lỗi tại
thời điểm biên dịch
([`AP-033 RetractedCitationUse`](../anti-patterns/articulation.md#ap-033)).

## 4. Các biến thể kế thừa `Plan` và `Obsolete` {#4-the-legacy-plan-and-obsolete-variants}

Hai biến thể `Lifecycle` khác tồn tại để tương thích ngược:

- **`Plan(target_completion: Text)`** — biến thể kế thừa của ATS-V cho
  "đã cam kết nhưng chưa hiện thực hóa". Khác với `[P]` Định đề;
  `lifecycle_cve_glyph` trả về chuỗi ký tự nguyên văn `"Plan"` (nằm ngoài
  bảng chữ cái bảy ký hiệu). Mã mới NÊN ưu tiên dùng `[H]` Giả thuyết (đi
  kèm kế hoạch trưởng thành; lưu ý `@plan(...)` chưa được nối dây vào
  `has_plan_attribute`), hoặc `[D]` Định nghĩa kèm các hiện thực hóa sơ
  khai (stub).
- **`Obsolete(reason: Text, replacement: Maybe<Text>)`** —
  biến thể kế thừa cho "đã lỗi thời, dự kiến loại bỏ"
  (được `lifecycle_cve_glyph` hiển thị thành `"O"`; trường của nhân là
  `deprecation_reason`). Khác với `[✗]` Rút lại: tạo tác vẫn hoạt động
  nhưng dự kiến sẽ được thay thế. Các tạo tác lịch sử vẫn giữ biến thể
  này; các lần đánh dấu lỗi thời mới nên ưu tiên dùng `[✗]`.

Bảy ký hiệu chuẩn tắc là hệ phân loại *chính*; các biến thể kế thừa chỉ
tồn tại phục vụ việc chuyển đổi.

## 5. Cách hiển thị ký hiệu trên các bề mặt {#5-glyph-rendering-across-surfaces}

| Bề mặt | Cách hiển thị của `[T]` Định lý |
|---|---|
| Mã nguồn (Verum) | `Lifecycle.Theorem("v1.0")` |
| Thông báo chẩn đoán | `[T]` |
| `verum_kernel::arch::Lifecycle::meta()` của nhân | `tag = "theorem"`, `cve_glyph = "T"`, `rank = 6` |
| JSON kho kiểm toán (`--arch-corpus`) | `"lifecycle_tag": "theorem"` |
| Di chuột LSP (`verum_lsp/src/hover.rs`) | Chưa được hiển thị (di chuột LSP hiện hiển thị kiểu/tài liệu của mục, không hiển thị ký hiệu `@arch_module` / `Lifecycle`) |

`verum export` chỉ hỗ trợ `typed-ir` và `owl2-fs` và từ chối việc xuất
định lý sang các trình trợ giúp chứng minh bên ngoài (`coq`, `lean`, `agda`,
`dedukti`, `metamath`) theo cơ chế thất bại đóng (fail-closed) với mã
thoát `106` (chỉ danh mục lược đồ quy tắc nhân trừu tượng được phát ra
riêng qua `verum audit --kernel-soundness`).

Cách hiển thị ổn định qua các phiên bản. Các token ký hiệu chuẩn tắc là
`"T"`, `"D"`, `"C"`, `"P"`, `"H"`, `"I"`, `"✗"` (dấu X đánh dấu Unicode,
U+2717), cộng thêm `"O"` cho `Obsolete` kế thừa và `"Plan"` cho `Plan`
kế thừa.

## 6. Truy cập bằng chương trình vào ký hiệu CVE của một cog {#6-programmatic-access-to-a-cog-s-cve-glyph}

Ở **phía nhân Rust**, `verum_kernel::arch::Lifecycle`
cung cấp `.cve_glyph() -> &'static str`, `.tag() -> &'static str`,
và `.rank() -> u8` (tất cả đều là các phép chiếu mỏng trên
`verum_kernel::arch::Lifecycle::meta()`).

Ở **phía thư viện chuẩn Verum**, `core.architecture.types` cung cấp
các hàm thuần dữ liệu tương ứng là `lifecycle_cve_glyph`,
`lifecycle_tag`, và `lifecycle_rank` trên `ModuleShape.lifecycle`:

```verum
mount core.architecture.types.{lifecycle_cve_glyph, lifecycle_tag};

let lifecycle = shape.lifecycle;
print(f"status: {lifecycle_cve_glyph(lifecycle)} ({lifecycle_tag(lifecycle)})");
// status: T (theorem)
```

Các công cụ và thành phần tiêu thụ phía Verum nên gọi các hàm truy cập
chuẩn tắc này thay vì tự suy diễn lại ký hiệu từ tên biến thể. Để xem
đầy đủ khai báo kiểu `Lifecycle` và danh sách hàm trợ giúp, xem
[`core.architecture.types.Lifecycle`](../primitives/lifecycle.md).

## 7. Tham chiếu chéo {#7-cross-references}

Các nhãn quan hệ theo quy ước được giới thiệu trong
[ba trục §5](./three-axes.md#5-cross-references):

- *khung chuẩn:* [Ba trục](./three-axes.md) — các trục trực giao C/V/E mà
  cấu hình của chúng tạo ra bảy ký hiệu này.
- *khung chuẩn:* [Bảy cấu hình](./seven-configurations.md) — ngữ nghĩa bảng
  chân trị làm nền tảng cho từng ký hiệu.
- *tinh chỉnh:* [Bảy tầng](./seven-layers.md) — sự áp dụng phân tầng của
  khung CVE xuyên suốt đối tượng / chứng minh / phương pháp / nền tảng /
  hình thái / truyền đạt / khung chuẩn.
- *tinh chỉnh:* [Vệ sinh diễn đạt](./articulation-hygiene.md)
  — các lệnh cấm ngữ vực CVE-L6 đối với tự áp dụng.
- *vận hành hóa:* [primitives/lifecycle](../primitives/lifecycle.md)
  — kiểu nguyên thủy ATS-V `Lifecycle` mang các ký hiệu này.
- *vận hành hóa:* [`AP-009 LifecycleRegression`](../anti-patterns/classical.md#ap-009)
  và [`AP-033 RetractedCitationUse`](../anti-patterns/articulation.md#ap-033)
  — các phản mẫu sử dụng thứ tự vòng đời.
