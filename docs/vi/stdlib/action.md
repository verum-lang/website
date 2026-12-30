---
sidebar_position: 25
title: "core.action — Các thực thi Diakrisis phía DC"
description: "Nửa Hướng phụ thuộc (Dependency-Centric) của đối ngẫu AC/OC: các nguyên thủy ε, phát biểu (articulation), thực thi (enactment), chuẩn hóa gauge, monad Kleisli, ludics có giới hạn và giám sát tính nhất quán."
status: partial
status_detail: "Các kiểm thử tuân thủ trên trình thông dịch vượt qua trên toàn bộ các mô-đun con của core.action (primitives, articulation, enactments, gauge, verify, effects, ludics, ludics_lazy và các bộ kiểm thử monad: candidates, exception, nondeterm, probability, pure, quantum, reader, state, writer); gauge và verify cũng có bằng chứng LLVM gốc. Các bộ kết hợp bind trên con trỏ hàm vẫn chịu các hạn chế về ràng buộc hiệu ứng."
slug: "/vi/docs/stdlib/action"
locale: "vi"
canonicalId: "stdlib/action"
canonicalSha256: "0ebb53968438168a"
---

# `core.action` — Các thực thi Diakrisis phía DC {#core-action-the-dc-side-diakrisis-enactments}

`core.action` là nửa **Hướng phụ thuộc (Dependency-Centric — DC)** trong
đối ngẫu AC/OC của Verum. Trong khi [`core.math`](./math.md) định nghĩa các *đối tượng* —
các phát biểu, định lý và cấu trúc toán học — thì `core.action` định nghĩa
các *hành động*: bản ghi vận hành cho biết những nguyên thủy ε nào đã được thực thi,
cách các thực thi hợp thành và chuẩn hóa sai khác gauge, cách các họ monad Kleisli
phân loại tính nhất quán đồng thời, và cách các tương tác ludics có giới hạn quyết định
tính trực giao.

- **Tầng Ring:** Ring 3 (`runtime`) trong `core/rings.toml`.
- **Đường dẫn mount:** `core.action` (các mô-đun con `primitives`, `articulation`,
  `enactments`, `gauge`, `verify`, `effects`, `ludics`, `ludics_lazy`
  và `monads`).
- **Khi nào chọn `core.action` thay vì các giải pháp khác:** hãy dùng `core.action`
  cho các bản ghi thực thi vận hành, tương đương gauge, kiểm toán nguyên thủy ε,
  mô hình định luật monad Kleisli và triệt tiêu lát cắt ludics. Để chèn phụ thuộc
  ứng dụng, hãy dùng [`core.context`](./context.md); đối với các tập chứa và xử lý lỗi
  hàng ngày, hãy dùng `List`, `Maybe` và `Result` trong [`core.base`](./base.md).

Hai nửa của đối ngẫu AC/OC được kết nối bởi Định lý Diakrisis 108.T
(đối ngẫu Morita AC/OC): mọi `Articulation` α đều có một tự-thực thi cú pháp
chuẩn tắc `epsilon(α)`, và mọi `Enactment` đều mang một `Articulation` duy nhất
được khôi phục bởi `alpha_of(e)`. Đồng nhất thức đơn vị `α ⊣ ε` giữ nguyên trực tiếp,
và đồng nhất thức đối đơn vị được làm chứng sai khác phép chuẩn hóa gauge
thông qua `core.action.gauge`.

Để biết nền tảng khái niệm, xem
[Kiểm chứng → actic-dual](../verification/actic-dual.md).

## Chọn một mô-đun con `core.action` {#choosing-an-action-submodule}

| Mục tiêu | Bắt đầu với | Các kiểu & điểm vào chính |
|---|---|---|
| Ghi nhận các nguyên thủy ε, hợp thành thực thi và kiểm chứng tính nhất quán gauge | `primitives`, `articulation`, `enactments`, `gauge`, `verify` | `Primitive`, `Articulation`, `Enactment`, `canonicalise`, `gauge_equivalent`, `CoherenceMonitor`, `ConsistencyReport` |
| Phân loại tính giao hoán hiệu ứng và các định luật monad Kleisli | `effects`, `monads` | `EffectMonad`, `StrongMonad`, `Commutative`, `EffectKind`, các mô hình cụ thể `Pure`/`Reader`/`Writer`/`State`/`Io` |
| Kiểm tra tính trực giao ludics kiểu Girard có giới hạn & triệt tiêu lát cắt | `ludics`, `ludics_lazy` | `Locus`, `Design`, `LazyDesign`, `bounded_cut_elim`, `OrthogonalityVerdict` |
| Chèn phụ thuộc (DI) hoặc xử lý lỗi ứng dụng hằng ngày (không phải bản ghi Diakrisis) | [`core.context`](./context.md) / [`core.base`](./base.md) | `using [...]` / `provide`, `Maybe<T>`, `Result<T, E>` |

## Tổng quan mô-đun {#module-overview}

| Mô-đun con | Vai trò |
| --- | --- |
| `core.action.primitives` | Tám nguyên thủy ε (`Primitive`), các thẻ văn bản chuẩn tắc và sáu vị từ phân loại |
| `core.action.articulation` | Các bản ghi `Articulation`, hàm tạo Actic thô, đẳng thức cấu trúc và định dạng |
| `core.action.enactments` | Phép hợp thành `Enactment` (`compose`, `enact_then`, `enact_par`), tình thái kích hoạt, tự sinh (autopoiesis) và các toán tử liên hợp `α ⊣ ε` |
| `core.action.gauge` | Chuẩn hóa gauge (`canonicalise`), kiểm tra tương đương (`gauge_equivalent`) và các vị từ lũy đẳng |
| `core.action.verify` | Phán quyết kiểm toán (`AuditVerdict`), `gauge_consistency` theo lô và `CoherenceMonitor` dạng luồng |
| `core.action.effects` | Các giao thức monad Kleisli (`EffectMonad`, `StrongMonad`, `Commutative`), `EffectKind`, `EffectEpsilon` và các định lý giao hoán |
| `core.action.ludics` | Các giao thức ludics kiểu Girard (`Locus`, `Design`, `Dessein`), các cổng triệt tiêu lát cắt có giới hạn và các định lý trực giao |
| `core.action.ludics_lazy` | `LazyDesign` đồng quy nạp, `CUT_ELIM_DEFAULT_DEPTH`, `bounded_cut_elim` và `OrthogonalityVerdict` ba giá trị |
| `core.action.monads` | Các monad mạnh cụ thể (`Pure`, `Reader`, `Writer`, `State`, `Probability`, `Quantum`, `Exception`, `Nondeterm`, `Io`) với các mô hình định luật bậc nhất |

## Bắt đầu nhanh {#quick-start}

```verum
mount core.action.primitives.{Primitive};
mount core.action.articulation.{articulation_new};
mount core.action.enactments.{
    alpha_epsilon_alpha_roundtrip,
    compose,
    epsilon,
    is_adjoint,
    primitive_enact,
};
mount core.action.gauge.{canonicalise, gauge_equivalent};
mount core.action.verify.{monitor_is_coherent, monitor_new, monitor_observe, monitor_report};

fn main() {
    // 1. Làm chứng phép khứ hồi liên hợp α ⊣ ε
    let alpha = articulation_new("lurie_htt", "HTT 6.2.2.7", "descent");
    let self_enacted = epsilon(alpha.clone());
    assert(is_adjoint(alpha.clone(), self_enacted));
    assert(alpha_epsilon_alpha_roundtrip(alpha));

    // 2. Hợp thành các thực thi nguyên thủy và chuẩn hóa các lần quan sát liên tiếp
    let obs_twice = compose(
        primitive_enact(Primitive.EpsilonObserve),
        primitive_enact(Primitive.EpsilonObserve),
    );
    let obs_once = primitive_enact(Primitive.EpsilonObserve);
    assert(gauge_equivalent(obs_twice.clone(), obs_once.clone()));
    assert_eq(canonicalise(obs_twice.clone()).step_count(), 1);

    // 3. Theo dõi tính nhất quán gauge trên một luồng các thực thi
    let mut mon = monitor_new(Primitive.EpsilonObserve);
    assert(monitor_observe(&mut mon, obs_twice));
    assert(monitor_observe(&mut mon, obs_once));
    assert(monitor_is_coherent(&mon));
    assert_eq(monitor_report(&mon).consistent_count, 2);
}
```

## 1. Các nguyên thủy và phát biểu {#1-primitives-and-articulations}

### `core.action.primitives` {#core-action-primitives}

Phía DC nhận diện tám nguyên thủy ε — bảy nguyên thủy Diakrisis Actic chuẩn tắc
cộng thêm `EpsilonClassify` cho các tác vụ phân loại bản thể học
(bao hàm, kiểm tra thể hiện và duyệt phân loại học). Mọi biến thể đều mang tiền tố
`Epsilon` và phải được xử lý trong một biểu thức `match` vét cạn:

```verum
@derive(Clone)
public type Primitive is
    EpsilonMath
  | EpsilonCompute
  | EpsilonObserve
  | EpsilonProve
  | EpsilonDecide
  | EpsilonTranslate
  | EpsilonConstruct
  | EpsilonClassify;
```

`Primitive` triển khai `Clone`, `Copy`, `PartialEq`, `Eq`, `Display`
(hiển thị thẻ ε chuẩn tắc từ `primitive_as_text`) và `Debug`
(hiển thị tên biến thể).

| Biến thể | `primitive_as_text` | Các vị từ phân loại trả về `true` | Vai trò |
| --- | --- | --- | --- |
| `Primitive.EpsilonMath` | `"ε_math"` | `is_constructive` | Phát biểu một mệnh đề toán học |
| `Primitive.EpsilonCompute` | `"ε_compute"` | `is_constructive` | Thực hiện một phép tính |
| `Primitive.EpsilonObserve` | `"ε_observe"` | `is_observational` | Ghi nhận một quan sát |
| `Primitive.EpsilonProve` | `"ε_prove"` | `is_proof_producing` | Kiến thiết một chứng minh |
| `Primitive.EpsilonDecide` | `"ε_decide"` | `is_decision_point` | Thực hiện một quyết định thuật toán |
| `Primitive.EpsilonTranslate` | `"ε_translate"` | `is_translation` | Ánh xạ giữa các biểu diễn |
| `Primitive.EpsilonConstruct` | `"ε_construct"` | `is_constructive` | Xây dựng một chứng cứ tường minh |
| `Primitive.EpsilonClassify` | `"ε_classify"` | `is_classification` | Phân loại trong một bản thể học hoặc hệ phân loại |

| Hàm | Chữ ký | Hành vi |
| --- | --- | --- |
| `primitive_as_text` | `fn(e: Primitive) -> Text` | Thẻ ε Unicode chuẩn tắc (`"ε_math"`, `"ε_compute"`, …) |
| `is_observational` | `fn(e: Primitive) -> Bool` | `true` chỉ với `EpsilonObserve` |
| `is_constructive` | `fn(e: Primitive) -> Bool` | `true` với `EpsilonConstruct`, `EpsilonMath` và `EpsilonCompute` |
| `is_proof_producing` | `fn(e: Primitive) -> Bool` | `true` chỉ với `EpsilonProve` |
| `is_decision_point` | `fn(e: Primitive) -> Bool` | `true` chỉ với `EpsilonDecide` |
| `is_translation` | `fn(e: Primitive) -> Bool` | `true` chỉ với `EpsilonTranslate` |
| `is_classification` | `fn(e: Primitive) -> Bool` | `true` chỉ với `EpsilonClassify` |
| `primitive_eq` | `fn(a: Primitive, b: Primitive) -> Bool` | Đẳng thức thông qua so sánh thẻ ε chuẩn tắc |

Cổng kiểm toán CLI `verum audit --epsilon` liệt kê mọi dấu
`@enact(epsilon = ...)` được nhóm theo nguyên thủy — đối trọng phía DC
của `--framework-axioms`.

### `core.action.articulation` {#core-action-articulation}

`Articulation` là phép chiếu cú pháp lúc chạy của một tiên đề framework
hoặc nguyên thủy Actic, ghép cặp tên framework, trích dẫn và dòng dõi (lineage).
Nó triển khai `Clone`, `PartialEq`, `Eq`, `Hash`, `Display`
(hiển thị `"<framework>:<lineage>"`) và `Debug`.

```verum
@derive(Clone)
public type Articulation is {
    public framework: Text,
    public citation:  Text,
    public lineage:   Text,
};
```

| Hàm | Chữ ký | Hành vi |
| --- | --- | --- |
| `articulation_new` | `fn(framework: Text, citation: Text, lineage: Text) -> Articulation` | Khởi tạo trực tiếp một phát biểu |
| `raw_actic_articulation` | `fn() -> Articulation` | Phát biểu Actic trung tính (`framework: "actic.raw"`, `lineage: "actic.raw"`) dùng cho các thực thi trần |
| `primitive_articulation` | `fn(p: Primitive) -> Articulation` | Phát biểu Actic thô có `lineage` là `primitive_as_text(p)` |
| `articulation_eq` | `fn(a: Articulation, b: Articulation) -> Bool` | Đẳng thức cấu trúc từng trường trên `framework`, `citation` và `lineage` |
| `articulation_as_text` | `fn(a: Articulation) -> Text` | Hiển thị `"<framework>:<lineage>"` |
| `is_raw_actic` | `fn(a: Articulation) -> Bool` | `true` khi và chỉ khi `a.framework == "actic.raw"` |

## 2. Các thực thi và liên hợp α ⊣ ε {#2-enactments-and-the-α-ε-adjunction}

`core.action.enactments` định nghĩa `Enactment`, các toán tử hợp thành và
kích hoạt, bao đóng tự sinh (autopoietic closure) và các chứng cứ liên hợp `α ⊣ ε`.
`Enactment` triển khai `Clone`, `PartialEq`, `Eq`, `Display` và `Debug`.

```verum
@derive(Clone)
public type Enactment is {
    name:            Text,
    steps:           List<Primitive>,
    activation_rank: Int,
    articulation:    Articulation,
};
```

### Các phương thức trên `Enactment` {#methods-on-enactment}

| Phương thức | Chữ ký | Hành vi |
| --- | --- | --- |
| `step_count` | `fn(&self) -> Int` | Số lượng nguyên thủy đã ghi nhận trong `steps` |
| `step` | `fn(&self, index: Int) -> Maybe<Primitive>` | Bộ truy cập nguyên thủy đánh số từ 0; trả về `Maybe.None` khi vượt phạm vi |
| `activation_rank` | `fn(&self) -> Int` | Bậc kích hoạt hiện tại |

### Hàm tạo, hợp thành, kích hoạt và liên hợp {#constructors-composition-activation-and-adjunction}

| Thành phần | Chữ ký | Ngữ nghĩa |
| --- | --- | --- |
| `primitive_enact` | `fn(e: Primitive) -> Enactment` | Thực thi một bước ở bậc `0` mang `primitive_articulation(e)` |
| `identity_enact` | `fn() -> Enactment` | Thực thi rỗng (`name: "id_ε"`, bậc `0`, `raw_actic_articulation()`) |
| `compose` | `fn(a: Enactment, b: Enactment) -> Enactment` | Hợp thành tuần tự (`"a ∘ b"`): nối `steps`, lấy `max` của `activation_rank` và phân giải `articulation` theo quy tắc hấp thụ bên dưới |
| `enact_then` | `fn(a: Enactment, b: Enactment) -> Enactment` | Bí danh theo cách viết Diakrisis cho `compose` |
| `enact_par` | `fn(a: Enactment, b: Enactment) -> Enactment` | Hợp thành song song (`"a ∥ b"`): hiện ủy quyền các bước, bậc và phát biểu cho `compose` trong khi bảo toàn ý định ngữ nghĩa song song trong `name` |
| `activation` | `fn(e: Enactment) -> Enactment` | Tăng `activation_rank` thêm `1` |
| `activate` | `fn(e: Enactment) -> Enactment` | Bí danh cho `activation` |
| `activation_iterate` | `fn(e: Enactment, k: Int) -> Enactment` | Cộng `k` vào `activation_rank`; trả về `e.clone()` không đổi khi `k <= 0` |
| `activate_n` | `fn(e: Enactment, n: Int) -> Enactment` | Bí danh cho `activation_iterate` |
| `AUTOPOIETIC_THRESHOLD` | `public let AUTOPOIETIC_THRESHOLD: Int = 64` | `activation_rank` tối thiểu cần thiết cho bao đóng tự sinh |
| `is_autopoietic` | `fn(e: Enactment) -> Bool` | `true` khi và chỉ khi `e.activation_rank >= AUTOPOIETIC_THRESHOLD` |
| `autopoiesis` | `fn(e: Enactment) -> Enactment` | Trả về dạng chuẩn tắc gauge của `e` khi `is_autopoietic(e)` đúng; ngược lại trả về `e` không đổi |
| `epsilon` | `fn(alpha: Articulation) -> Enactment` | Tự-thực thi cú pháp `ε(α)` với `steps` rỗng, bậc `0` và `articulation: alpha` |
| `alpha_of` | `fn(e: Enactment) -> Articulation` | Liên hợp trái trả về `e.articulation` |
| `is_adjoint` | `fn(alpha: Articulation, e: Enactment) -> Bool` | Chứng cứ đơn vị/đối đơn vị: `true` khi và chỉ khi `articulation_eq(alpha, alpha_of(e))` |
| `alpha_epsilon_alpha_roundtrip` | `fn(alpha: Articulation) -> Bool` | Kiểm tra `articulation_eq(alpha, alpha_of(epsilon(alpha)))` |
| `epsilon_alpha_epsilon_roundtrip_for_auto_induced` | `fn(e: Enactment) -> Bool` | Kiểm tra xem `e` có khớp `epsilon(alpha_of(e))` về `activation_rank` và `articulation` hay không |

**Sự hấp thụ phát biểu trong `compose` và `enact_par`:** nếu một trong hai
toán hạng mang phát biểu Actic thô (`is_raw_actic`), toán hạng có phát biểu rõ ràng
sẽ thắng. Nếu cả hai toán hạng mang cùng một phát biểu không thô, phát biểu đó được
bảo toàn. Nếu cả hai mang các phát biểu không thô khác nhau, thực thi hợp thành đặt lại về
`raw_actic_articulation()` để gắn cờ sai lệch chéo phát biểu.

## 3. Danh mục monad Kleisli (`core.action.effects`) {#3-kleisli-monad-catalogue-core-action-effects}

:::note{title="Monad Kleisli so với thuộc tính tính toán"}
Verum **không** có hiệu ứng đại số (algebraic effects); trình biên dịch theo dõi
các tác dụng phụ tại thời điểm biên dịch thông qua **thuộc tính tính toán**
(`Pure`, `IO`, `Async`, `Fallible`, `Mutates`). `core.action.effects`
là danh mục monad Kleisli phạm trù học từ Định lý Diakrisis 17.T1 và Hệ quả
17.C2, phân loại các họ monad theo tính giao hoán tenxơ và tọa độ ε phục vụ
lập luận `@verify(coherent)`.
:::

### Các giao thức monad {#monad-protocols}

```verum
public type EffectMonad is protocol {
    fn pure<A>(self, a: A) -> Self;
    fn bind<A, B>(self, f: fn(A) -> Self) -> Self;
};

public type StrongMonad is protocol {
    fn strength<A, B>(self, a: A) -> Self;
};

public type Commutative is protocol {};
```

### Các kiểu và hàm phân loại lúc chạy {#runtime-classifier-types-and-functions}

`EffectKind` liệt kê tám họ monad chuẩn và triển khai
`Clone`, `Copy`, `PartialEq`, `Eq`, `Display` và `Debug`.
`EffectEpsilon` phân loại nhóm tọa độ ε Diakrisis cấu trúc của chúng
(`EpsZero`, `EpsOmega`, hoặc `EpsOmegaPlusOne`).

| Biến thể `EffectKind` | `effect_kind_name` | `Display` | `is_commutative_effect` | `effect_epsilon` | `effect_epsilon_coord` |
| --- | --- | --- | --- | --- | --- |
| `EffectKind.PureEffect` | `"Pure"` | `"pure"` | `true` | `EffectEpsilon.EpsZero` | `"0"` |
| `EffectKind.ReaderEffect` | `"Reader"` | `"reader"` | `true` | `EffectEpsilon.EpsOmega` | `"ω"` |
| `EffectKind.WriterEffect` | `"Writer"` | `"writer"` | `true` | `EffectEpsilon.EpsOmega` | `"ω"` |
| `EffectKind.ProbabilityEffect` | `"Probability"` | `"probability"` | `true` | `EffectEpsilon.EpsOmega` | `"ω"` |
| `EffectKind.ListEffect` | `"List"` | `"list"` | `true` | `EffectEpsilon.EpsOmega` | `"ω"` |
| `EffectKind.StateEffect` | `"State"` | `"state"` | `false` | `EffectEpsilon.EpsOmegaPlusOne` | `"ω + 1"` |
| `EffectKind.ExceptionEffect` | `"Exception"` | `"exception"` | `false` | `EffectEpsilon.EpsOmegaPlusOne` | `"ω + 1"` |
| `EffectKind.IoEffect` | `"Io"` | `"io"` | `false` | `EffectEpsilon.EpsOmegaPlusOne` | `"ω + 1"` |

| Hàm | Chữ ký | Hành vi |
| --- | --- | --- |
| `is_commutative_effect` | `fn(kind: EffectKind) -> Bool` | `true` cho năm họ giao hoán; `false` cho `StateEffect`, `ExceptionEffect` và `IoEffect` |
| `effect_epsilon` | `fn(kind: EffectKind) -> EffectEpsilon` | Nhóm tọa độ ε cấu trúc |
| `effect_epsilon_coord` | `fn(kind: EffectKind) -> Text` | Chuỗi Unicode biểu diễn (`"0"`, `"ω"`, `"ω + 1"`) |
| `effect_kind_name` | `fn(kind: EffectKind) -> Text` | Tên chuẩn viết hoa chữ cái đầu cho kiểm toán và đầu ra JSON-RPC |
| `parallel_pair_coherent` | `fn(k1: EffectKind, k2: EffectKind) -> Bool` | `true` khi và chỉ khi cả `k1` và `k2` đều giao hoán |
| `parallel_coherent` | `fn(kinds: List<EffectKind>) -> Bool` | `true` khi và chỉ khi mọi phần tử đều thỏa mãn `is_commutative_effect` (danh sách rỗng trả về `true`) |

### Các định lý phân loại đã chứng minh {#proved-classification-theorems}

Mọi khẳng định phân loại theo từng họ và hệ quả nhất quán đồng thời theo cặp
đều được chứng minh về mặt cấu trúc (`proof by auto`) đối chiếu với
`is_commutative_effect` và `effect_epsilon`, được gắn thẻ bằng
`@framework(diakrisis, ...)`:

- `effect_pure_is_commutative` (`PureEffect`: giao hoán, `EpsZero`)
- `effect_reader_is_commutative` (`ReaderEffect`: giao hoán, `EpsOmega`)
- `effect_writer_commutative_iff_monoid_commutative` (`WriterEffect`: giao hoán, `EpsOmega`)
- `effect_probability_is_commutative` (`ProbabilityEffect`: giao hoán, `EpsOmega`)
- `effect_list_is_commutative` (`ListEffect`: giao hoán, `EpsOmega`)
- `effect_state_is_not_commutative` (`StateEffect`: không giao hoán, `EpsOmegaPlusOne`)
- `effect_exception_is_not_commutative` (`ExceptionEffect`: không giao hoán, `EpsOmegaPlusOne`)
- `effect_io_is_not_commutative` (`IoEffect`: không giao hoán, `EpsOmegaPlusOne`)
- `concurrent_coherence_under_commutativity` (`parallel_pair_coherent` đối xứng cho mọi cặp giao hoán)

## 4. Các monad mạnh cụ thể (`core.action.monads`) {#4-concrete-strong-monads-core-action-monads}

`core.action.monads` cung cấp các kiểu dữ liệu cụ thể, các bộ tổ hợp Kleisli
độc lập và các mô hình định luật bậc nhất quyết định được kèm các định lý
định luật monad đã chứng minh (`proof by auto`) cho mọi họ monad trong
danh mục, cộng thêm `Quantum<A>`.

### Tham chiếu monad cụ thể {#concrete-monad-reference}

| Mô-đun con | Kiểu & biểu diễn | Giao hoán / ν | Bộ tổ hợp độc lập | Mô hình định luật bậc nhất & các định lý đã chứng minh |
| --- | --- | --- | --- | --- |
| `monads.pure` | `Pure<A> is Identity(A)` | Có / `0` | `pure_unit`, `pure_bind`, `pure_strength`, `pure_extract`, `pure_eq` | `PureInt` (`pure_int_unit`, `pure_int_extract`, `pure_int_bind_add`); `pure_left_identity`, `pure_right_identity`, `pure_associativity`, `pure_commutativity` |
| `monads.reader` | `Reader<R, A> is { run: async fn(R) -> A }` | Có / `ω` | `reader_unit`, `reader_ask`, `reader_bind`, `reader_strength`, `reader_run`, `reader_local` | `ReaderAffine` (`reader_affine_unit`, `reader_affine_run`, `reader_affine_bind`); `reader_left_identity`, `reader_right_identity`, `reader_associativity`, `reader_commutativity` |
| `monads.writer` | `Writer<W, A> is { public value: A, public output: W }` | Khi `W` giao hoán / `ω` | `writer_unit`, `writer_tell`, `writer_bind`, `writer_strength`, `writer_run`, `writer_censor` | `WriterInt` (`writer_int_unit`, `writer_int_bind`); `writer_left_identity`, `writer_right_identity`, `writer_associativity`, `writer_commutativity_iff_monoid_commutative` |
| `monads.state` | `State<S, A> is { run: async fn(S) -> (A, S) }` | Không / `ω + 1` | `state_unit`, `state_get`, `state_put`, `state_modify`, `state_bind`, `state_strength`, `state_run`, `state_eval`, `state_exec` | `StateRes` (`state_unit_m`, `state_get_m`, `state_put_m`, `state_bind_shift`); `state_left_identity`, `state_right_identity`, `state_associativity`, `state_is_not_commutative`, `state_requires_sync_under_parallel` |
| `monads.probability` | `Probability<A> is { support: List<(A, Float)> }` | Có / `ω` | `prob_unit`, `prob_bernoulli`, `prob_bind`, `prob_strength`, `prob_total_weight`, `prob_float_eq` | Đại số điểm cơ sở nguyên (`prob_unit_weight_bps`, `prob_product_weight_bps`, `prob_mass_mul`); `prob_left_identity`, `prob_right_identity`, `prob_associativity`, `prob_commutativity`, `prob_normalisation_invariant` |
| `monads.quantum` | `Quantum<A> is { state_tag: Text, value: A }` | Chỉ trước khi đo / `ω` hoặc `ω + 1` | `quantum_unit`, `quantum_bind`, `quantum_strength` | `QuantumState` (`q_unit_m`, `q_bind_shift`, `q_project_zero`, `q_dagger_m`); `quantum_left_identity`, `quantum_right_identity`, `quantum_associativity`, `quantum_tensor_commutativity`, `quantum_sequential_non_commutativity`, `quantum_dagger_compact_structure`, `quantum_cptp_factorisation` |
| `monads.exception` | `Exception<E, A> is Throw(E) \| Done(A)` | Không / `ω + 1` | `exception_unit`, `exception_throw`, `exception_bind`, `exception_strength`, `exception_catch`, `exception_map_err`, `exception_is_done`, `exception_is_throw`, `exception_eq` | `ExcModel` (`exc_unit_m`, `exc_throw_m`, `exc_bind_m`, `exc_catch_m`); `exception_left_identity`, `exception_right_identity`, `exception_associativity`, `exception_is_not_commutative`, `exception_catch_throw`, `exception_catch_done` |
| `monads.nondeterm` | `Nondeterm<A> is { candidates: List<A> }` | Có (tập đa bội) / `ω` | `nondeterm_unit`, `nondeterm_zero`, `nondeterm_bind`, `nondeterm_strength`, `nondeterm_combine`, `nondeterm_from_list`, `nondeterm_to_list`, `nondeterm_count`, `nondeterm_is_empty`, `nondeterm_guard`, `nondeterm_map`, `nondeterm_count_eq` | Mô hình lực lượng (`nd_unit_count`, `nd_zero_count`, `nd_bind_count`, `nd_combine_count`); `nondeterm_left_identity`, `nondeterm_right_identity`, `nondeterm_associativity`, `nondeterm_left_zero`, `nondeterm_combine_zero_left`, `nondeterm_combine_zero_right`, `nondeterm_is_commutative` |
| `monads.io` | `Io<A> is { thunk: async fn() -> A }` | Không / `ω + 1` | `io_unit`, `io_bind`, `io_strength`, `io_map`, `io_then`, `io_defer`, `io_run`, `io_from_thunk` | `IoTraceModel` (`io_unit_m`, `io_emit_m`, `io_seq_m`); `io_left_identity`, `io_right_identity`, `io_associativity`, `io_is_not_commutative`, `io_then_is_bind_discard` |

### Ví dụ: luồng trạng thái với `State<S, A>` {#example-threading-state-with-state}

`state_run` trả về giá trị đã tính theo sau bởi trạng thái cuối cùng. Trong
ví dụ này, `state_modify` tăng đầu vào lên và `state_bind` truyền trạng thái
đã cập nhật tới `state_get`. Gọi `value_and_state(18)` trả về `(20, 20)`.

```verum
mount core.action.monads.state.{State, state_bind, state_get, state_modify, state_run};

fn add_two(value: Int) -> Int { value + 2 }

fn read_updated(_unit: ()) -> State<Int, Int> { state_get<Int>() }

fn value_and_state(initial: Int) -> (Int, Int) {
    let update: State<Int, ()> = state_modify(add_two);
    state_run(state_bind(update, read_updated), initial)
}
```

### Ngữ nghĩa mượn, nhân bản và thứ tự {#borrowing-cloning-and-ordering-semantics}

- `state_get` nhân bản giá trị đi vào thông qua triển khai `Clone` của nó.
  Một bản sao có thể mang theo một tham chiếu dùng chung đã lưu trong giá trị đó.
  Việc trả về một tham chiếu tới một trường nội tuyến của trạng thái sẽ sống lâu hơn
  lời gọi và bị từ chối. Nếu cùng một phép tính cục bộ được truyền cho `state_run`
  hai lần, lần gọi thứ hai có thể báo một phép ghi tiềm tàng; đối với phép tính
  có thể sao chép được, hãy ràng buộc bản sao thứ hai của nó trước lần gọi đầu tiên.
- `nondeterm_map(m, f)` gọi `f` một lần cho mỗi ứng viên và bảo toàn thứ tự của chúng.
  `nondeterm_bind(m, f)` nối các nhánh lựa chọn do mỗi lời gọi trả về theo cùng
  thứ tự, và các nhánh rỗng không đóng góp giá trị nào. Cả hai đều suy diễn kiểu
  hàm khả gọi từ một hàm có tên hoặc một closure. Tham chiếu trả về từ một đầu vào
  hoặc biến bắt giữ phải sống lâu hơn kết quả lưu giữ nó.
- `nondeterm_strength` và `prob_strength` mượn đầu vào dùng chung của chúng (`&A`)
  và gọi triển khai `Clone` của nó cho từng nhánh lựa chọn, giữ nguyên thứ tự ứng viên
  và trọng số xác suất. Nếu một bản sao mượn từ nguồn của nó, hãy giữ nguồn sống
  trong khi sử dụng kết quả.
- `prob_bind` nhân từng trọng số bên ngoài với trọng số của kết quả bên trong
  tương ứng mà không gộp các giá trị trùng lặp. `prob_bernoulli(p)` kẹp `p` về `[0.0, 1.0]`.
- `writer_bind(m, f, combine)` truyền đầu ra trước đó làm đối số thứ nhất cho
  `combine` và đầu ra của callback làm đối số thứ hai.

## 5. Ludics và triệt tiêu lát cắt lười có giới hạn {#5-ludics-and-bounded-lazy-cut-elimination}

`core.action` cung cấp một tầng **ludics** hai phần (ngữ nghĩa chứng minh
dựa trên tương tác của Girard) được tiêu thụ bởi chiến lược kiểm chứng `coherent`
([gradual-verification](../verification/gradual-verification.md)).

### Bề mặt giao thức (`core.action.ludics`) {#protocol-surface-core-action-ludics}

```verum
public type Locus is protocol {
    fn is_positive(self) -> Bool;
};

public type Design is protocol {
    fn source(self) -> Locus;
    fn target(self) -> Locus;
};

public type Dessein is protocol {};
```

| Thành phần | Chữ ký / Loại | Ngữ nghĩa |
| --- | --- | --- |
| `cut_elim_admits_normal_form_at` | `fn<D: Design>(d: &D, depth_budget: Int{>= 0}) -> Bool` | Kiểm tra ngân sách dương và cực tính locus trên một design |
| `ludics_budget_admits` | `fn(depth_budget: Int{>= 0}) -> Bool` | `depth_budget > 0` |
| `ludics_pair_orthogonal` | `fn(left_ok: Bool, right_ok: Bool) -> Bool` | Hội của các cổng triệt tiêu lát cắt thuộc cả hai design |
| `designs_orthogonal_at` | `fn<D: Design>(d1: &D, d2: &D, depth_budget: Int{>= 0}) -> Bool` | Áp dụng `cut_elim_admits_normal_form_at` cho cả hai design |
| `cut_elim_normal_form_exists` | `theorem` đã chứng minh | Ngân sách dương với `steps_used <= depth_budget` cho phép rút gọn |
| `cut_elim_commutes_with_composition` | `theorem` đã chứng minh | Ngân sách dương hợp thành theo phép cộng trong khi vẫn hợp lệ |
| `orthogonal_iff_cut_succeeds` | `theorem` đã chứng minh | Ngân sách trái và phải dương kéo theo `ludics_pair_orthogonal` |
| `ludics_perf_equivalence` | `theorem` đã chứng minh | Đối ngẫu cực tính có tính đối hợp (involutive) |
| `ludics_lazy_evaluation_required` | `theorem` đã chứng minh | Chế độ cofix lười loại trừ đánh giá eager |

### Triệt tiêu lát cắt lười có giới hạn (`core.action.ludics_lazy`) {#bounded-lazy-cut-elimination-core-action-ludicslazy}

Vì các design ludics có thể phân nhánh vô hạn, `core.action.ludics_lazy`
biểu diễn các chiến lược một cách lười biếng thông qua vết quan sát và chứng cứ
tính hữu ích (productivity witness) từ `core.base.coinductive`.

```verum
@derive(Clone)
public type LazyDesign is {
    public source_locus: Text,
    public target_locus: Text,
    public corec_calls:  List<CorecursiveCall>,
};

public let CUT_ELIM_DEFAULT_DEPTH: Int = 1000;

@derive(Clone)
public type CutElimVerdict is
    | Normalised { public steps_taken: Int }
    | DepthExceeded
    | NotBisimilar;

@derive(Clone)
public type OrthogonalityVerdict is
    | Orthogonal
    | NonOrthogonal
    | DepthBoundReached;
```

`CutElimVerdict` triển khai `Clone`, `PartialEq`, `Eq`, `Display`
(`"normalised after <N> steps"`, `"depth-exceeded"`, `"not-bisimilar"`)
và `Debug`. `OrthogonalityVerdict` triển khai `Clone`, `Copy`,
`PartialEq`, `Eq`, `Display` (`"orthogonal"`, `"non-orthogonal"`,
`"depth-bound-reached"`) và `Debug`.

| Thành phần | Chữ ký | Ngữ nghĩa |
| --- | --- | --- |
| `lazy_design` | `fn(source_locus: Text, target_locus: Text, corec_calls: List<CorecursiveCall>) -> LazyDesign` | Khởi tạo một design ludics lười |
| `lazy_design_is_productive` | `fn(d: LazyDesign) -> Bool` | Kiểm tra tính được bảo vệ (guardedness) của `corec_calls` qua `core.base.coinductive.check_productivity` |
| `CUT_ELIM_DEFAULT_DEPTH` | `public let CUT_ELIM_DEFAULT_DEPTH: Int = 1000` | Độ sâu rút gọn có giới hạn mặc định |
| `bounded_cut_elim` | `fn(d1: LazyDesign, d2: LazyDesign, trace1: ObservationTrace, trace2: ObservationTrace, depth_bound: Int) -> CutElimVerdict` | Triệt tiêu lát cắt có cổng tính hữu ích: trả về `DepthExceeded` ngay lập tức nếu một trong hai design không hữu ích; ngược lại chạy `bisimilar_up_to(trace1, trace2, depth_bound)` |
| `orthogonal` | `fn(d1: LazyDesign, d2: LazyDesign, trace1: ObservationTrace, trace2: ObservationTrace, depth_bound: Int) -> OrthogonalityVerdict` | Ánh xạ `Normalised` thành `Orthogonal`, `NotBisimilar` thành `NonOrthogonal` và `DepthExceeded` thành `DepthBoundReached` |
| `verdict_is_decided` | `fn(v: OrthogonalityVerdict) -> Bool` | `true` cho `Orthogonal` và `NonOrthogonal`; `false` cho `DepthBoundReached` |
| `verdict_is_depth_bound` | `fn(v: OrthogonalityVerdict) -> Bool` | `true` chỉ với `DepthBoundReached` |

Các định lý đã chứng minh (`proof by auto`) trong `core.action.ludics_lazy`:
`bounded_cut_elim_sound`, `depth_bound_reached_distinct_from_non_orthogonal`
và `productivity_gate_necessary`.

## 6. Chuẩn hóa gauge (`core.action.gauge`) {#6-gauge-canonicalisation-core-action-gauge}

Quá trình chuẩn hóa thay thế mỗi dãy các bước `EpsilonObserve` liên tiếp
bằng một quan sát duy nhất và bảo toàn thứ tự của mọi nguyên thủy khác.
Một thực thi rỗng trở thành đồng nhất thức bậc không
(`name: "id_ε"`) cho phát biểu gốc của nó; một thực thi khác rỗng
giữ nguyên bậc kích hoạt và phát biểu của nó với `name: "ε_canonical"`.

`gauge_equivalent` so sánh bậc kích hoạt và chuỗi nguyên thủy có thứ tự
của hai dạng chuẩn tắc. Đọc bậc bằng `activation_rank()`, độ dài bằng
`step_count()` và từng nguyên thủy riêng lẻ bằng `step(index)` (đánh số từ 0;
vượt phạm vi trả về `Maybe.None`).

| Hàm | Chữ ký | Ngữ nghĩa |
| --- | --- | --- |
| `canonicalise` | `fn(e: Enactment) -> Enactment` | Rút gọn `e` về dạng chuẩn gauge của nó |
| `gauge_equivalent` | `fn(a: Enactment, b: Enactment) -> Bool` | `true` khi và chỉ khi `canonicalise(a)` và `canonicalise(b)` có cùng bậc và chuỗi nguyên thủy |
| `canonical_size` | `fn(e: Enactment) -> Int` | Số bước của `canonicalise(e)` |
| `is_canonical` | `fn(e: Enactment) -> Bool` | `true` khi và chỉ khi `e` đã bằng dạng chuẩn của chính nó về bậc và chuỗi bước |
| `canonicalise_idempotent` | `fn(e: Enactment) -> Bool` | Kiểm tra lúc chạy rằng `canonicalise(canonicalise(e))` khớp với `canonicalise(e)` |

Cổng kiểm toán `verum audit --round-trip` duyệt qua phép khứ hồi `α ⊣ ε`
của mọi định lý và báo cáo tư cách thành viên lớp tương đương chuẩn tắc gauge.

## 7. Phán quyết kiểm toán và giám sát tính nhất quán (`core.action.verify`) {#7-audit-verdicts-and-coherence-monitoring-core-action-verify}

`core.action.verify` cung cấp kiểm tra ε cho từng thực thi đơn lẻ, báo cáo
tính nhất quán gauge theo lô và một `CoherenceMonitor` dạng luồng.

```verum
public type AuditVerdict is
    Consistent
  | TooWeak
  | TooStrong
  | GaugeMismatch;

public type ConsistencyReport is {
    public epsilon:          Text,
    public declared_count:   Int,
    public consistent_count: Int,
    public divergent_count:  Int,
};

public type CoherenceMonitor is {
    epsilon:        Primitive,
    representative: Maybe<Enactment>,
    consistent:     Int,
    divergent:      Int,
};
```

| Hàm | Chữ ký | Ngữ nghĩa |
| --- | --- | --- |
| `verdict_as_text` | `fn(v: AuditVerdict) -> Text` | Hiển thị `"consistent"`, `"too-weak"`, `"too-strong"` hoặc `"gauge-mismatch"` |
| `verify_epsilon` | `fn(declared: Primitive, observed: Enactment) -> AuditVerdict` | Chuẩn hóa `observed` và xác thực đối chiếu với `declared` (xem các quy tắc bên dưới) |
| `gauge_consistency` | `fn(epsilon: Primitive, observed: List<Enactment>) -> ConsistencyReport` | So sánh mọi mục trong `observed` với mục đầu tiên đã chuẩn hóa qua `gauge_equivalent` |
| `autopoietic_flag` | `fn(e: Enactment) -> Bool` | Ủy quyền cho `is_autopoietic(e)` |
| `monitor_new` | `fn(epsilon: Primitive) -> CoherenceMonitor` | Tạo một bộ giám sát rỗng với `representative: Maybe.None` và các bộ đếm bằng 0 |
| `monitor_observe` | `fn(m: &mut CoherenceMonitor, e: Enactment) -> Bool` | Quan sát đầu tiên gieo giá trị cho `representative` và trả về `true`; các quan sát tiếp theo tăng `consistent` (`true`) hoặc `divergent` (`false`) |
| `monitor_report` | `fn(m: &CoherenceMonitor) -> ConsistencyReport` | Chụp nhanh bộ giám sát thành một `ConsistencyReport` |
| `monitor_is_coherent` | `fn(m: &CoherenceMonitor) -> Bool` | `true` khi và chỉ khi `m.divergent == 0` (đúng một cách rỗng khi chưa có quan sát) |

**Các quy tắc được cưỡng chế bởi `verify_epsilon`:**

- `Primitive.EpsilonObserve`: trả về `AuditVerdict.TooWeak` nếu bất kỳ bước nào
  trong thực thi đã chuẩn hóa không mang tính quan sát; ngược lại `Consistent`.
- `Primitive.EpsilonProve`: trả về `AuditVerdict.TooStrong` nếu không có bước nào
  thỏa mãn `is_proof_producing`; ngược lại `Consistent`.
- `Primitive.EpsilonConstruct`: trả về `AuditVerdict.TooStrong` nếu thực thi đã
  chuẩn hóa khác rỗng và không chứa bước nào thỏa mãn `is_constructive`; ngược lại `Consistent`.
- `EpsilonMath`, `EpsilonCompute`, `EpsilonDecide`, `EpsilonTranslate`
  và `EpsilonClassify`: trả về `AuditVerdict.Consistent`.

Cả `ConsistencyReport` lẫn `CoherenceMonitor` đều không tổng hợp qua nhiều
nguyên thủy: mỗi đối tượng giới hạn phạm vi trong một `epsilon` duy nhất, đếm các thực thi
nhất quán và phân kỳ dưới dạng trường `Int`, và chỉ giữ lại thực thi đã chuẩn hóa
đầu tiên làm `representative`.

:::tip{title="Tránh xung đột trùng tên với verdict_as_text"}
`core.theory_interop.coord` cũng định nghĩa một hàm công khai tên là
`verdict_as_text` cho `TranslationVerdict`. Khi nhập khẩu cả hai mô-đun
trong cùng một tệp, hãy định danh đầy đủ lời gọi (`core.action.verify.verdict_as_text`)
hoặc chỉ nhập khẩu biến thể bạn cần.
:::

## Các giới hạn hiện tại {#current-limitations}

- **Hợp thành song song có cấu trúc:** `enact_par` hiện gộp các bước và
  bậc kích hoạt giống hệt `compose`; chuẩn hóa gauge kiểu xen kẽ phân biệt hoặc
  phép tính tiến trình chưa được hiện thực.
- **Các vật mang monad cụ thể:** `Quantum<A>` hiện bọc một `state_tag: Text`
  mờ và vật mang giá trị `A` thay vì các vector biên độ không gian Hilbert phức,
  cổng lượng tử hay các nguyên thủy đo lường vật lý. `Probability<A>` chỉ mô hình hóa
  tập hỗ trợ rời rạc hữu hạn (không có phân phối liên tục; xem `core.math.giry`
  để biết mật độ theo độ đo tham chiếu).
- **Mô hình định luật monad bậc nhất:** các định lý định luật monad đã chứng minh
  trong `core.action.monads.*` giải trừ trên các mô hình vật mang bậc nhất quyết định được
  (`PureInt`, `ReaderAffine`, `WriterInt`, `StateRes`, khối lượng điểm cơ sở,
  `QuantumState`, `ExcModel`, số lượng ứng viên, `IoTraceModel`) thay vì
  đẳng thức hàm ngoại diên bậc cao.
- **Ludics có giới hạn:** triệt tiêu lát cắt và tính trực giao trong
  `core.action.ludics_lazy` vận hành trên các vết quan sát có độ sâu hữu hạn
  bị chặn bởi `depth_bound`. `DepthExceeded` / `DepthBoundReached` được
  trả về khi một trong hai design không vượt qua cổng tính hữu ích
  (`!lazy_design_is_productive(...)`); các vết hữu ích khớp nhau
  trong suốt `depth_bound` trả về `Normalised { steps_taken: depth_bound }`
  (`Orthogonal`).

## Trạng thái {#status}

| Mô-đun con | Trạng thái | Bộ kiểm thử tuân thủ |
| --- | --- | --- |
| `primitives.vr` | **partial** | [core-tests/action/primitives](https://github.com/verum-lang/verum/tree/main/core-tests/action/primitives) |
| `articulation.vr` | **partial** | [core-tests/action/articulation](https://github.com/verum-lang/verum/tree/main/core-tests/action/articulation) |
| `enactments.vr` | **partial** | [core-tests/action/enactments](https://github.com/verum-lang/verum/tree/main/core-tests/action/enactments) |
| `gauge.vr` | **partial** | [core-tests/action/gauge](https://github.com/verum-lang/verum/tree/main/core-tests/action/gauge) |
| `verify.vr` | **partial** | [core-tests/action/verify](https://github.com/verum-lang/verum/tree/main/core-tests/action/verify) |
| `effects.vr` | **partial** | [core-tests/action/effects](https://github.com/verum-lang/verum/tree/main/core-tests/action/effects) |
| `ludics.vr` | **partial** | [core-tests/action/ludics](https://github.com/verum-lang/verum/tree/main/core-tests/action/ludics) |
| `ludics_lazy.vr` | **partial** | [core-tests/action/ludics_lazy](https://github.com/verum-lang/verum/tree/main/core-tests/action/ludics_lazy) |
| `monads/` | **partial** | [core-tests/action/monads](https://github.com/verum-lang/verum/tree/main/core-tests/action/monads) (`candidates`, `exception`, `nondeterm`, `probability`, `pure`, `quantum` và `writer` vượt qua dưới trình thông dịch; `io` và `reader_state` vẫn chưa được xác minh) |

## Xem thêm {#see-also}

- [Kiểm chứng → actic-dual](../verification/actic-dual.md) — định lý đối ngẫu AC/OC.
- [Kiểm chứng → gradual-verification](../verification/gradual-verification.md) — các chiến lược kiểm chứng `coherent_static`, `coherent_runtime` và `coherent`.
- [Kiểm chứng → coherence](../verification/coherence.md) — các đảm bảo tính nhất quán vận hành.
- [Công cụ → CLI](../tooling/cli.md#audit-subcommands) — các cổng kiểm toán `--epsilon`, `--round-trip` và `--coherent`.
- [Stdlib → math](./math.md) — mô-đun đồng hành phía OC mà các thực thi hướng tới.
- [Stdlib → theory interop](./theory-interop.md) — cầu nối khứ hồi `oc_dc_bridge` và các tọa độ MSFS.
