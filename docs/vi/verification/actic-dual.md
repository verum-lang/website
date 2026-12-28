---
sidebar_position: 19
title: "Thư viện chuẩn đối ngẫu OC / DC (Actic)"
description: "Tài liệu Verum: Thư viện chuẩn đối ngẫu OC / DC (Actic)."
locale: "vi"
canonicalId: "verification/actic-dual"
canonicalSha256: "07849019cb695f89"
slug: "/vi/docs/verification/actic-dual"
---

# Hướng đối tượng so với Hướng phụ thuộc — Thư viện chuẩn đối ngẫu {#object-centric-vs-dependency-centric-the-dual-stdlib}

> Theo Diakrisis 108.T (tính đối ngẫu Morita AC/OC), mọi biểu đạt
> (articulation) α đều có một thực thi (enactment) chính tắc ε(α).
> Verum cung cấp cặp đối ngẫu này như một lớp thư viện chuẩn (stdlib)
> hạng nhất: `core.math.*` (OC, các biểu đạt) và `core.action.*`
> (DC, các thực thi). Cặp liên hợp α ⊣ ε được hiện thực hóa bởi cặp
> `epsilon` / `alpha_of`, với đồng nhất thức đơn vị được nhân
> chứng minh (kernel) cưỡng chế và đồng nhất thức đối đơn vị được
> chứng kiến sai khác tới chuẩn hóa chuẩn (gauge canonicalisation).

---

## 1. Tóm tắt về tính đối ngẫu {#1-the-duality-briefly}

Một **lý thuyết toán học** có thể được trình bày theo hai cách bổ sung
cho nhau:

- **Hướng đối tượng (OC — Object-centric)** — cái gì *tồn tại*: các đối
  tượng, cấu xạ, tiên đề, vũ trụ diễn ngôn.
- **Hướng phụ thuộc (DC — Dependency-centric)** — cái gì *được làm*: các
  thực hành, các bước một tác nhân thực hiện, bản ghi vận hành của một
  suy dẫn.

Các trình hỗ trợ chứng minh cổ điển (Coq, Lean, Agda, F\*, …) chỉ cung
cấp phía OC: các định lý, kiểu và chiến thuật (tactic). Phía DC — vết ghi
lại xem nguyên thủy ε nào (math, compute, observe, prove, decide,
translate, construct) đã được kích hoạt cho biểu đạt nào — bị để mặc cho
người dùng / IDE / công cụ bên ngoài. Diakrisis 108.T (định lý đối ngẫu
Morita AC/OC) chỉ ra rằng hai phía tương đương nhau về mặt phạm trù: mọi
biểu đạt tự động cảm sinh một thực thi chính tắc, và mọi thực thi mang
theo một biểu đạt duy nhất.

Verum là trình hỗ trợ chứng minh đầu tiên cung cấp **cả hai** nửa của
tính đối ngẫu này dưới dạng thư viện chuẩn. Phía DC cho phép:

- Kiểm toán tọa độ ε theo từng hàm (`verum audit --epsilon`).
- Phép chiếu tọa độ MSFS `(Framework, ν, τ)` theo từng định lý.
- Lập luận có tính hợp thành về việc nguyên thủy ε *nào* đã được kích
  hoạt ở bước nào của một chuỗi — một mức độ chi tiết không có trong
  các hệ thống thuần OC.

---

## 2. Tám nguyên thủy ε {#2-the-eight-ε-primitives}

`core.action.primitives` cung cấp bảy hành vi nguyên thủy chính tắc của
Diakrisis cùng phần mở rộng danh mục `ε_classify` phục vụ phân loại bản
thể học (ontology) và kiểm tra bao hàm (subsumption). Cả tám đều là các
nút lá của cặp đối ngẫu Actic:

| Nguyên thủy | Tên bề mặt | Mục đích theo Diakrisis |
|---|---|---|
| `EpsilonMath` | `ε_math` | Suy luận toán học thuần túy (trực giác luận, mệnh đề-như-kiểu). |
| `EpsilonCompute` | `ε_compute` | Đánh giá hàm khả tính toàn phần. |
| `EpsilonObserve` | `ε_observe` | Quan sát chỉ đọc một trạng thái bên ngoài. |
| `EpsilonProve` | `ε_prove` | Tạo ra chứng kiến chứng minh (proof witness) qua chiến thuật / kiểm tra lại bởi nhân. |
| `EpsilonDecide` | `ε_decide` | Rẽ nhánh dựa trên một vị từ khả quyết. |
| `EpsilonTranslate` | `ε_translate` | Dịch biểu đạt xuyên khung lý thuyết (mở rộng Kan). |
| `EpsilonConstruct` | `ε_construct` | Chứng minh tồn tại kiến thiết sinh ra một chứng kiến. |
| `EpsilonClassify` | `ε_classify` | Phân loại bản thể học / kiểm tra bao hàm / kiểm tra thể hiện (phần mở rộng của bề mặt kiểm chứng). |

Các vị từ phân loại (`is_observational`, `is_constructive`,
`is_proof_producing`, `is_decision_point`, `is_translation`,
`is_classification`) nâng mỗi nguyên thủy lên kiểu `Bool` để mã người
dùng có thể khớp mẫu (pattern-match) theo *loại* ε mà không cần liệt kê
cả tám trường hợp.

```verum
mount core.action.primitives.{
    EpsilonProve,
    EpsilonObserve,
    EpsilonMath,
    primitive_as_text,
    is_proof_producing,
    is_observational,
    is_constructive,
};

fn check_primitives() {
    assert(primitive_as_text(EpsilonProve) == "ε_prove");
    assert(is_proof_producing(EpsilonProve));
    assert(is_observational(EpsilonObserve));
    assert(is_constructive(EpsilonMath));
}
```

---

## 3. Kiểu Articulation {#3-the-articulation-type}

`core.action.articulation` cung cấp phép chiếu cú pháp của một
`Articulation` — một bản ghi phẳng mang tên khung lý thuyết, trích dẫn
và dòng dõi (lineage):

```verum
@derive(Clone)
public type Articulation is {
    framework: Text,
    citation:  Text,
    lineage:   Text,
};
```

Phần tử trung hòa `raw_actic_articulation()` được dùng bởi các thực thi
được nâng trực tiếp từ một nguyên thủy ε trần — nó biểu thị rằng "đây
là Diakrisis Actic §1 (nguyên thủy chính tắc), chưa chọn nền tảng cụ thể
nào". `primitive_articulation(p)` tạo ra biểu đạt Actic theo từng nguyên
thủy; `articulation_eq(a, b)` là phép bằng cấu trúc.

Đây là một phép chiếu *cú pháp* của khái niệm 2-phạm trù trong
Diakrisis: một Articulation đích thực là một đối tượng của `⟨⟨·⟩⟩`
(2-chồng phân loại `𝔐` của các nền tảng Rich, MSFS). Bản ghi phẳng đủ
cho các phép tính ở mức thư viện chuẩn; cấu trúc 2-phạm trù đầy đủ nằm
trong [`core.theory_interop`](msfs-coord.md).

---

## 4. Thực thi (Enactment) {#4-enactments}

`core.action.enactments` cung cấp kiểu `Enactment` — một chuỗi các
nguyên thủy ε kèm theo hạng kích hoạt của mô-đun A (A-modality
activation rank), gắn liền với `Articulation` mà nó thực thi:

```verum
@derive(Clone)
public type Enactment is {
    name:            Text,
    steps:           List<Primitive>,
    activation_rank: Int,
    articulation:    Articulation,
};
```

### 4.1 Hàm tạo và các phép toán sơ cấp {#4-1-constructors-and-elementary-operations}

| Phép toán | Bí danh chuẩn Diakrisis | Ngữ nghĩa |
|---|---|---|
| `primitive_enact(p)` | — | Nâng một nguyên thủy ε thành một `Enactment` với `articulation = primitive_articulation(p)`. |
| `identity_enact()` | — | Thực thi rỗng; hạng kích hoạt bằng 0; `articulation = raw_actic_articulation()`. |
| `compose(a, b)` | `enact_then(a, b)` | Hợp thành tuần tự `a then b`. Danh sách bước nối tiếp nhau; hạng kích hoạt = max; biểu đạt hấp thụ (raw hấp thụ vào non-raw; sự không khớp giữa hai non-raw quay về raw để báo hiệu xung đột chuẩn). |
| `enact_par(a, b)` | — | Hợp thành song song `a ‖ b`. Ở lớp thư viện chuẩn, giống hệt `compose` về mặt quan sát; được giữ làm bề mặt công khai riêng để các cơ chế song song kiểu CCS trong tương lai có thể chuyên biệt hóa mà không làm hỏng điểm gọi. |
| `activation(e)` | `activate(e)` | Áp dụng mô-đun A một lần; tăng `activation_rank` thêm 1. |
| `activation_iterate(e, n)` | `activate_n(e, n)` | Lặp có chặn mô-đun A theo số hữu hạn n. |
| `is_autopoietic(e)` | — | Vị từ: `activation_rank ≥ AUTOPOIETIC_THRESHOLD = 64`. |
| `autopoiesis(e)` | — | Phép toán đóng: `canonicalise(e)` nếu tự sinh (autopoietic), ngược lại giữ nguyên `e`. |

Cả các tên chuẩn Diakrisis (`enact_then`, `enact_par`, `activate`,
`activate_n`, `autopoiesis`) lẫn các tên lịch sử của Verum (`compose`,
`activation`, `activation_iterate`, `is_autopoietic`) đều công khai và
ổn định; mã người dùng có thể chọn dùng một trong hai.

### 4.2 Cặp liên hợp α ⊣ ε {#4-2-the-α-ε-adjunction}

```verum
public fn epsilon(alpha: Articulation) -> Enactment {
    Enactment {
        name:            "ε(".concat(articulation_as_text(alpha.clone())).concat(")"),
        steps:           List.new(),
        activation_rank: 0,
        articulation:    alpha,
    }
}

public fn alpha_of(e: Enactment) -> Articulation {
    e.articulation
}

public fn is_adjoint(alpha: Articulation, e: Enactment) -> Bool {
    articulation_eq(alpha, alpha_of(e))
}
```

Cặp liên hợp `α ⊣ ε` được hiện thực hóa ở mức *dữ liệu lõi*:

- **Đồng nhất thức đơn vị** `η_α : α ≡ alpha_of(epsilon(α))` mang tính
  **định nghĩa** — nhân phát ra một phép bằng sau khi chuẩn hóa. Quy tắc
  định kiểu `K-Adj-Unit` xác lập trạng thái này:

  ```
    Γ ⊢ α : Articulation
    ─────────────────────────────────────── (K-Adj-Unit)
    Γ ⊢ alpha_of(epsilon(α)) ≡ α
  ```

- **Đồng nhất thức đối đơn vị** `ε_e : epsilon(alpha_of(e)) ↦ canonicalise(e)`
  là một **2-ô lỏng thực sự (proper lax 2-cell)** đối với `e` tổng quát —
  `epsilon(alpha_of(e))` là tự-thực thi cú pháp của biểu đạt thuộc `e`,
  vốn không có bước nào; một `e` tổng quát có các bước riêng của nó. Hai
  bên *tương đương chuẩn* khi và chỉ khi `e` tương đương chuẩn với dạng
  tự-thực thi cú pháp của chính nó (được quyết định bởi `gauge_equivalent`).
  Khi chúng khớp nhau:

  ```
    Γ ⊢ e : Enactment    gauge_equivalent(epsilon(alpha_of(e)), e)
    ─────────────────────────────────────────────────────────────── (K-Adj-Counit)
    Γ ⊢ canonicalise(epsilon(alpha_of(e))) ≡ canonicalise(e)
  ```

Diakrisis 108.T phát biểu tính đối ngẫu như một tương đương (∞, ∞)-phạm
trù nghiêm ngặt; hiện thực hóa trong thư viện chuẩn của Verum trung
thành theo chiều đơn vị (bằng nghiêm ngặt) và lỏng theo chiều đối đơn vị
(tương đương chuẩn). Đối đơn vị lỏng chính xác là những gì một lớp dữ
liệu thư viện chuẩn có thể chứng kiến mà không rời khỏi các kiểu bậc
nhất — việc tăng cường nó lên dạng nghiêm ngặt đòi hỏi bộ máy 2-hàm tử
ở mức nhân, thứ mà lớp này chủ ý đứng ngoài.

### 4.3 Chuẩn hóa chuẩn (Gauge canonicalisation) {#4-3-gauge-canonicalisation}

`core.action.gauge` cung cấp phép chuẩn hóa để quyết định những thực thi
nào là "giống nhau sai khác tới chuẩn":

```verum
public fn canonicalise(e: Enactment) -> Enactment;
public fn gauge_equivalent(a: Enactment, b: Enactment) -> Bool;
```

`canonicalise` gộp các đoạn quan sát liền kề (tính lũy đẳng của
`ε_observe ∘ ε_observe = ε_observe`), bảo toàn `activation_rank` khi
`steps` khác rỗng (đặt lại `activation_rank = 0` khi `steps` rỗng),
và bảo toàn biểu đạt. `gauge_equivalent` quyết định tính tương đương bằng cách
rút gọn cả hai vế về dạng chính tắc.

### 4.4 Kiểm toán ε {#4-4-ε-audit}

`core.action.verify` cung cấp phép kiểm toán ε vận hành:

```verum
public type AuditVerdict is
    Consistent | TooWeak | TooStrong | GaugeMismatch;

public fn verify_epsilon(declared: Primitive, observed: Enactment) -> AuditVerdict;

public type ConsistencyReport is {
    epsilon: Text,
    declared_count: Int,
    consistent_count: Int,
    divergent_count: Int,
};

public fn gauge_consistency(epsilon: Primitive, observed: List<Enactment>) -> ConsistencyReport;
```

`verify_epsilon` kiểm tra xem tọa độ ε *được khai báo* (phần người dùng
đánh dấu bằng `@enact(epsilon = "ε_prove")`) có nhất quán với thực thi
*được quan sát* (chuỗi nguyên thủy thực tế đã chạy) hay không. Ví dụ,
khai báo `ε_prove` nhưng không bao giờ sinh ra chứng kiến chứng minh sẽ
cho ra `TooStrong`; khai báo `ε_observe` trong khi chạy một nguyên thủy
kiến thiết sẽ cho ra `TooWeak`. Phép kiểm toán được gắn vào CLI thông
qua `verum audit --epsilon`.

---

## 5. Chú thích `@enact` {#5-the-enact-annotation}

```verum
@enact(epsilon: "ε_prove")
public fn prove_yoneda() -> Proven<Yoneda> using [Theorem];

@enact(epsilon: "ε_observe")
public fn read_state() -> State using [Database];

@enact("ε_construct")
public fn build_witness() -> Witness;
```

Ba dạng bề mặt tương đương:

| Dạng | Hạ bậc (Lowering) |
|---|---|
| `@enact(epsilon: "...")` | đối số đặt tên với dấu hai chấm ⇒ `Binary { op: Assign, left: Path("epsilon"), right: Literal }` |
| `@enact(epsilon: "...")` | đối số đặt tên với dấu bằng ⇒ cùng dạng Binary Assign |
| `@enact("...")` | đối số theo vị trí ⇒ hằng chuỗi trần |

Bộ phân tích cú pháp `EnactAttr::from_attribute` chấp nhận cả ba dạng.
Quá trình chuẩn hóa chấp nhận cả tám tên nguyên thủy (ánh xạ các dạng
ASCII dự phòng như `epsilon_prove` và `epsilon_decide` sang `ε_prove`,
`ε_decide`, …) lẫn các tọa độ số thứ tự dạng chuẩn Cantor (`"0"`, `"ω"`,
`"ω+k"`, `"ω·n+k"`, `"ω²"`, `"Ω"`, cùng các cách viết ASCII như `"omega"`
và `"omega^2"`).

`verum audit --epsilon` (tùy chọn kèm `--format json`) duyệt qua dự án
có gốc tại `verum.toml` và in ra phân bố ε: có bao nhiêu khai báo nằm
trong mỗi ngăn ε. Các đánh dấu sai định dạng (nguyên thủy hoặc số thứ tự
không xác định, thiếu đối số) bị gắn cờ cùng danh sách nguyên thủy chính
tắc để gợi ý sửa lỗi.

---

## 6. Đối chiếu chéo với đặc tả Diakrisis {#6-cross-checking-against-the-diakrisis-specification}

Đặc tả Diakrisis của lớp DC được cấu trúc thành sáu chương: nguyên thủy
đối ngẫu cơ bản (Ch 02), bảy phép toán chính tắc (Ch 03–05), các định lý
phía Actic (Ch 06), lập luận về tính đúng đắn (Ch 07–08) và ánh xạ sang
thư viện chuẩn Verum (Ch 09). Hiện thực hóa của Verum khớp nguyên văn
với ánh xạ ở Ch 09 cho bảy nguyên thủy và các tên phép toán chính tắc;
nó khác biệt ở ba điểm:

| Khía cạnh | Phác thảo Diakrisis | Hiện thực hóa Verum |
|---|---|---|
| `activate_n(e, n: Ordinal)` | n là một số thứ tự siêu hạn (`Ordinal`) | n là một số nguyên hữu hạn (`Int`) |
| Ngữ nghĩa `enact_par` | "hợp thành song song thực sự" (kiểu CCS) | đồng nhất về mặt quan sát với `compose` (tuần tự) — cùng vết quan sát được, không có lớp lập lịch CCS |
| Đồng nhất thức đối đơn vị α ⊣ ε | tương đương (∞, ∞)-phạm trù nghiêm ngặt theo 108.T | 2-ô lỏng sai khác tới chuẩn hóa chuẩn |

Những khác biệt này là sự phân tầng có chủ đích: lớp thư viện chuẩn
cung cấp tối đa phần tính đối ngẫu có thể chứng kiến được trong các
kiểu bậc nhất và số học hữu hạn, còn lớp nhân mang bộ máy cho các dạng
nghiêm ngặt / siêu hạn.

---

## 7. Ví dụ minh họa — thực thi `prove_yoneda` {#7-worked-example-the-proveyoneda-enactment}

```verum
mount core.action.primitives.{EpsilonObserve, EpsilonMath, EpsilonProve};
mount core.action.articulation.{Articulation, articulation_new};
mount core.action.enactments.{Enactment, compose, primitive_enact, epsilon, is_adjoint};
mount core.action.verify.{verify_epsilon, verdict_as_text, Consistent};

fn main() {
    let alpha: Articulation = articulation_new(
        "lurie_htt",
        "Lurie 2009 — HTT 6.2.2.7",
        "yoneda_embedding_fully_faithful",
    );

    // Xây dựng một thực thi sinh chứng minh trên biểu đạt Lurie HTT.
    let e: Enactment = compose(
        primitive_enact(EpsilonObserve),    // quan sát biểu đồ
        compose(
            primitive_enact(EpsilonMath),   // bước suy luận toán học
            primitive_enact(EpsilonProve),  // tạo ra chứng kiến
        ),
    );

    // alpha_of trả về "actic.raw" vì chuỗi được dựng từ các nguyên thủy
    // trần — để gắn biểu đạt Lurie HTT, hợp thành với epsilon(alpha):
    let attached: Enactment = compose(epsilon(alpha.clone()), e);

    // Đơn vị liên hợp: alpha_of khôi phục lại biểu đạt qua vòng khép kín.
    assert(is_adjoint(alpha.clone(), attached.clone()));

    // Kiểm toán ε: ε_prove được khai báo phải khớp với chuỗi quan sát được.
    match verify_epsilon(EpsilonProve, attached) {
        Consistent => print("ok"),
        other      => panic(verdict_as_text(other)),
    }
}
```

Ví dụ minh họa ba lớp vận hành:

1. **Hợp thành nguyên thủy** — xâu chuỗi `then` tuần tự các nguyên thủy ε.
2. **Gắn biểu đạt** — `compose(epsilon(α), e)` nâng một chuỗi trần thành
   một chuỗi gắn với một nền tảng Rich cụ thể.
3. **Kiểm toán** — `verify_epsilon` quyết định xem ý định được khai báo
   (`ε_prove`) có nhất quán với chuỗi quan sát được hay không.

---

## 8. Vị trí trong thư viện chuẩn {#8-where-to-look-in-the-standard-library}

| Bề mặt | Nguồn |
|---------|--------|
| Khung `core.action.*` — kiểu, hàm tạo, duyệt | `core/action/` |
| Articulation + cặp α ⊣ ε (`epsilon`, `alpha_of`) | `core/action/articulation.vr`, `core/action/enactments.vr` |
| Thuộc tính `@enact` và `verum audit --epsilon` | mô-đun `audit` |
| `core.theory_interop` Yoneda / Kan / descent — xem thêm [Tọa độ MSFS](msfs-coord.md) | `core/theory_interop/` |
| Bí danh chuẩn Diakrisis (`enact_then`, `enact_par`, `activate`, `activate_n`, `autopoiesis`) | `core/action/enactments.vr` |

---

## 9. Đọc thêm {#9-further-reading}

- [Tính nhất quán vận hành](coherence.md) — `core/verify/coherence.vr`:
  giao thức mang `CoherenceCert` nhằm vận hành hóa tính đối ngẫu AC/OC
  ở lớp chiến lược `@verify(coherent)`. Cung cấp chứng kiến hai chiều
  α-cert ⟺ ε-cert được tiêu thụ bởi `verum audit --coherent`.
- [Kiểm toán nhất quán tọa độ + tính đúng đắn khung](coord-consistency-audit.md)
  — các bộ duyệt kiểm toán đối chiếu chéo các trích dẫn Articulation tại
  thời điểm kiểm toán kho ngữ liệu.
- [Tọa độ MSFS](msfs-coord.md) — `core.theory_interop` và phép chiếu
  dàn `(Framework, ν, τ)` tiêu thụ các Articulation.
- [Vệ sinh biểu đạt](articulation-hygiene.md) — kiểm tra vệ sinh bề mặt
  đi đôi với thư viện chuẩn OC/DC ở mức kiểu.
- [Tiên đề khung](framework-axioms.md) — cách các tiên đề `@framework(name,
  citation)` cài đặt các Articulation vào trong nhân.

## Bề mặt hiện thực hóa — các mô-đun nhân {#implementation-surface-kernel-modules}

Hệ thống hai chiều α/ε nằm trong ba mô-đun nhân
(xem [bản đồ mô-đun nhân](./kernel-module-map.md) để biết bố cục tin cậy
đầy đủ):

| Mô-đun | Vai trò |
|--------|------|
| `verum_kernel::eps_mu` | Bộ máy nhất quán kiểu ε-μ; cung cấp các vị từ `check_eps_mu_coherence` (đóng khi lỗi nghiêm ngặt — strictly fail-closed), `check_eps_mu_coherence_with_witness`, và `check_eps_mu_coherence_v3_final` (ghi nhận kiểm toán) được các chiến lược `@verify(coherent_*)` gọi. |
| `verum_kernel::diakrisis_bridge` | Biên tin cậy cho phép chuẩn hóa phổ dụng của K-Round-Trip. Mỗi mục chấp nhận `BridgeId` nêu tên một kết quả cụ thể trong bản tiền ấn Diakrisis (đoạn + số hiệu định lý) — ví dụ `BridgeId::ConfluenceOfModalRewrite` trích dẫn Định lý 16.10 của Diakrisis. Khi bản tiền ấn hoàn tất và kết quả trở thành thuật toán cấu trúc, mục chấp nhận tương ứng được gỡ bỏ và các điểm gọi được kiểm tra lại theo bổ đề nay đã có thể suy dẫn. |
| `verum_kernel::adjoint_functor` | Các cặp hàm tử liên hợp L ⊣ R — hạ tầng phạm trù mà cặp α ⊣ ε thể hiện. |

Cổng `verum audit --bridge-admits` liệt kê mọi mục chấp nhận
`BridgeId` đang hoạt động (`verum_kernel::round_trip::enumerate_bridge_admits`),
xuất ra bản kê khai IOU cho mỗi bản phát hành để người dùng có thể theo dõi
kết quả tiền ấn Diakrisis nào vẫn đang được chấp nhận so với đã được giải tỏa.
Riêng biệt, `verum audit --bridge-discharge` duyệt qua các điểm gọi
`apply kernel_*_strict(args)` và phát lại các lời gọi có đối số hằng qua
`verum_kernel::dispatch_intrinsic`. Xem
[Giao thức kiểm toán](../architecture-types/audit-protocol.md).

- Diakrisis Ch 12-actic — đặc tả thượng nguồn mà lớp này hiện thực hóa.
  Các chương chính: Ch 02 (nguyên thủy AC và danh sách nguyên thủy ε),
  Ch 04 (định lý đối ngẫu 108.T), Ch 09 (chỉ dẫn ánh xạ thư viện chuẩn
  Verum mà mô-đun này tuân theo nguyên văn).
