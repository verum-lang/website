---
sidebar_position: 25
title: "core.action — Các thực thi Diakrisis phía DC"
description: "Nửa Hướng phụ thuộc (Dependency-Centric) của đối ngẫu AC/OC. Các phát biểu (articulation), thực thi (enactment), nguyên thủy ε, monad, ludics và chuẩn hóa gauge."
status: regression-only
slug: "/vi/docs/stdlib/action"
locale: "vi"
canonicalId: "stdlib/action"
canonicalSha256: "4d1dee639d8c8bf5"
---

# `core.action` — Các thực thi Diakrisis phía DC {#core-action-the-dc-side-diakrisis-enactments}

Mô-đun `core.action` là nửa **Hướng phụ thuộc (Dependency-Centric — DC)**
trong đối ngẫu AC/OC của Verum. Trong khi `core.math` cung cấp các *đối tượng* —
các phát biểu, định lý, cấu trúc toán học — thì `core.action` cung cấp
các *hành động*: bản ghi vận hành cho biết *nguyên thủy ε nào đã được kích hoạt*
cho mỗi phát biểu.

Hai nửa này được kết nối bởi Định lý Diakrisis 108.T (đối ngẫu Morita
AC/OC): mỗi phát biểu `α` đều có một thực thi chuẩn tắc `ε(α)`, và mỗi
thực thi đều mang một phát biểu duy nhất. Cặp liên hợp α ⊣ ε được hiện thực
hóa trong Verum thông qua cặp toán tử `epsilon` / `alpha_of`, với đồng nhất thức
đơn vị (unit identity) được cưỡng chế bởi nhân chứng minh và đồng nhất thức
đối đơn vị (counit identity) được làm chứng sai khác một phép chuẩn hóa gauge.

Để tìm hiểu câu chuyện khái niệm, xem
[Kiểm chứng → actic-dual](../verification/actic-dual.md). Trang này
mô tả bề mặt thư viện chuẩn thực tế.

## 1. Tám nguyên thủy ε {#1-the-eight-ε-primitives}

Phía DC công nhận tám nguyên thủy ε — bảy nguyên thủy Diakrisis Actic
chuẩn tắc cộng thêm `EpsilonClassify` cho việc phân loại bản thể luận:

```verum
public type Primitive is
    EpsilonMath        // phát biểu một mệnh đề toán học
  | EpsilonCompute     // thực hiện một phép tính
  | EpsilonObserve     // ghi nhận một quan sát
  | EpsilonProve       // dựng một chứng minh
  | EpsilonDecide      // đưa ra quyết định (thuật toán)
  | EpsilonTranslate   // ánh xạ giữa các biểu diễn
  | EpsilonConstruct   // xây dựng một nhân chứng
  | EpsilonClassify;   // xếp một đối tượng vào hệ thống phân loại
```

Mỗi biến thể đều mang tiền tố `Epsilon` và có tổng cộng tám biến thể —
`EpsilonClassify` phải được xử lý cùng với bảy nguyên thủy cổ điển
trong một biểu thức `match` vét cạn.

Mỗi hành động trong hệ thống đều được nâng lên thành *đúng một* nguyên thủy.
Cổng kiểm toán `verum audit --epsilon` liệt kê mọi đánh dấu
`@enact(epsilon = ...)` được nhóm theo nguyên thủy — đối ứng phía DC
của `--framework-axioms`.

## 2. Bốn kiểu cốt lõi {#2-the-four-core-types}

Cùng với `Primitive` ở trên, `core.action` định nghĩa ba kiểu dữ liệu cốt lõi —
`Enactment` (`core.action.enactments`), `Articulation`
(`core.action.articulation`), và `EffectKind` (`core.action.effects`):

```verum
// Một thực thi là một chuỗi các nguyên thủy có tên kèm theo bậc
// kích hoạt và phát biểu mà nó thực thi.
public type Enactment is {
    name:            Text,
    steps:           List<Primitive>,
    activation_rank: Int,
    articulation:    Articulation,
};

public type Articulation is {
    framework: Text,                // ví dụ: "lurie_htt"
    citation:  Text,                // ví dụ: "HTT 6.2.2.7"
    lineage:   Text,
};

// Tám hiệu ứng được đặt tên theo họ monad mà mỗi hiệu ứng biểu thị.
public type EffectKind is
    PureEffect
  | ReaderEffect
  | WriterEffect
  | ProbabilityEffect
  | ListEffect
  | StateEffect
  | ExceptionEffect
  | IoEffect;
```

`Enactment` ghép cặp một `Articulation` (điều đang được khẳng định) với
`steps: List<Primitive>` có thứ tự (cách nó được thực thi) và
`activation_rank: Int`. Phép chuẩn hóa gauge cho đồng nhất thức đối đơn vị
được cung cấp riêng bởi `core.action.gauge.canonicalise`.

## 3. Các giao thức Monad — hạ tầng phạm trù {#3-monad-protocols-the-categorical-infrastructure}

`core.action.effects` cung cấp ba giao thức monad được sử dụng bởi
danh mục hiệu ứng Kleisli:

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

Các kiểu dữ liệu monad cụ thể và các toán tử độc lập nằm trong
`core/action/monads/`:

| Tệp | Kiểu | Chức năng |
|------|------|--------------|
| `monads/pure.vr` | `Pure<A>` | monad đồng nhất `Identity(A)` (giao hoán) |
| `monads/reader.vr` | `Reader<R, A>` | luồn môi trường chỉ đọc `R` xuyên suốt các thực thi (giao hoán) |
| `monads/writer.vr` | `Writer<W, A>` | tích lũy đầu ra monoid `W` qua các chuỗi thực thi (giao hoán khi `W` giao hoán) |
| `monads/state.vr` | `State<S, A>` | truyền trạng thái kiểu `S` từ phép tính này sang phép tính tiếp theo và tạo ra giá trị kiểu `A` (không giao hoán) |
| `monads/probability.vr` | `Probability<A>` | phân phối rời rạc hữu hạn có trọng số (giao hoán dưới tích tenxơ độc lập) |
| `monads/quantum.vr` | `Quantum<A>` | monad hiệu ứng lượng tử có trọng số biên độ |
| `monads/nondeterm.vr` | `Nondeterm<A>` | liệt kê các lựa chọn hữu hạn theo thứ tự (giao hoán) |
| `monads/exception.vr` | `Exception<E, A>` | monad thất bại ngắt mạch `Throw(E) \| Done(A)` (không giao hoán) |
| `monads/io.vr` | `Io<A>` | hiệu ứng I/O thời gian chạy trì hoãn (không giao hoán) |

`state_run` trả về giá trị đã tính tiếp theo là trạng thái cuối cùng. Trong ví dụ này, `state_modify` tăng giá trị đầu vào và `state_bind` truyền trạng thái đã cập nhật tới `state_get`. Gọi `value_and_state(18)` sẽ trả về `(20, 20)`.

```verum
mount core.action.monads.state.{State, state_bind, state_get, state_modify, state_run};

fn add_two(value: Int) -> Int { value + 2 }

fn read_updated(_unit: ()) -> State<Int, Int> { state_get<Int>() }

fn value_and_state(initial: Int) -> (Int, Int) {
    let update: State<Int, ()> = state_modify(add_two);
    state_run(state_bind(update, read_updated), initial)
}
```

`state_get` nhân bản giá trị đầu vào thông qua cài đặt `Clone` của nó. Một bản sao có thể mang theo một tham chiếu dùng chung vốn đã được lưu trong giá trị đó. Việc trả về một tham chiếu tới một trường nội tuyến của trạng thái sẽ sống lâu hơn lời gọi và bị từ chối. Nếu cùng một phép tính cục bộ được truyền vào `state_run` hai lần, lần gọi thứ hai có thể báo cáo khả năng ghi đè. Đối với phép tính có thể sao chép, hãy ràng buộc bản sao thứ hai của nó trước lần gọi thứ nhất.

`nondeterm_map(m, f)` gọi `f` một lần cho mỗi ứng viên và bảo toàn thứ tự của chúng.
`nondeterm_bind(m, f)` nối các lựa chọn trả về bởi mỗi lần gọi theo đúng thứ tự đó.
Các lựa chọn rỗng không đóng góp giá trị nào. Cả hai hàm đều suy diễn
kiểu khả gọi từ một hàm có tên hoặc một closure. Một tham chiếu trả về
từ đầu vào hoặc từ biến bắt giữ phải sống lâu hơn kết quả lưu giữ nó.

`nondeterm_strength` và `prob_strength` mượn đầu vào dùng chung của chúng và gọi
cài đặt `Clone` của đầu vào cho từng lựa chọn. Các lựa chọn giữ nguyên
thứ tự và mỗi xác suất giữ nguyên trọng số của nó. Nếu bản sao chứa một
tham chiếu tới nguồn, hãy giữ nguồn còn sống trong suốt thời gian sử dụng kết quả.
`prob_bind` nhân mỗi trọng số lớp ngoài với trọng số của kết quả
lớp trong tương ứng. `writer_bind` kết hợp đầu ra trước đó với đầu ra của
hàm gọi lại theo đúng thứ tự đó.

## 4. Ludics — cấu trúc chứng minh tương tác {#4-ludics-interactive-proof-structure}

`core.action` cung cấp tầng **ludics** (lý thuyết chứng minh dựa trên tương tác
của Girard) biểu diễn các *trò chơi* như các đối tượng hạng nhất:

```verum
public type Locus is protocol {
    fn is_positive(self) -> Bool;
};

public type Design is protocol {
    fn source(self) -> Locus;
    fn target(self) -> Locus;
};

public type Dessein is protocol {};

// Hai vị trí (locus) và các điểm đồng đệ quy (corecursion) mà phép kiểm tra tính sản sinh duyệt qua.
public type LazyDesign is {
    source_locus: Text,
    target_locus: Text,
    corec_calls:  List<CorecursiveCall>,
};
```

Hai phán quyết có giới hạn độ sâu trong `core.action.ludics_lazy`:

| Phán quyết | Các biến thể và ý nghĩa |
|---------|--------------------|
| `CutElimVerdict` | `Normalised { steps_taken: Int }` / `DepthExceeded` / `NotBisimilar` — kết quả của `bounded_cut_elim` (độ sâu mặc định `CUT_ELIM_DEFAULT_DEPTH = 1000`). |
| `OrthogonalityVerdict` | `Orthogonal` / `NonOrthogonal` / `DepthBoundReached` — kết quả của `orthogonal`. |

Tầng ludics được sử dụng bởi chiến lược kiểm chứng `coherent`
([gradual-verification](../verification/gradual-verification.md))
để nhận diện các trò chơi hai chiều α/ε.

## 5. Chuẩn hóa gauge — nhân chứng đối đơn vị {#5-gauge-canonicalisation-the-counit-witness}

Phép chuẩn hóa thay thế mỗi dãy các bước `EpsilonObserve` liên tiếp
bằng một quan sát duy nhất và bảo toàn thứ tự của các nguyên thủy còn lại.
Một thực thi rỗng trở thành đơn vị bậc không cho phát biểu ban đầu
của nó. Một thực thi khác rỗng giữ nguyên bậc và phát biểu của nó.

`gauge_equivalent` so sánh bậc kích hoạt và chuỗi nguyên thủy có thứ tự
của hai dạng chuẩn tắc. Đọc bậc bằng `activation_rank()`, độ dài bằng
`step_count()` và từng nguyên thủy riêng lẻ bằng `step(index)`. Chỉ số
bắt đầu từ không. Chỉ số nằm ngoài chuỗi sẽ trả về `Maybe.None`.

```verum
public fn canonicalise(e: Enactment) -> Enactment;
public fn gauge_equivalent(a: Enactment, b: Enactment) -> Bool;
public fn is_canonical(e: Enactment) -> Bool;
public fn canonical_size(e: Enactment) -> Int;
public fn canonicalise_idempotent(e: Enactment) -> Bool;
```

Cổng kiểm toán `verum audit --round-trip` duyệt qua mọi phép khứ hồi
α ⊣ ε của từng định lý và báo cáo tư cách thành viên lớp tương đương
chuẩn tắc gauge.

## 6. AuditVerdict, ConsistencyReport và CoherenceMonitor {#6-auditverdict-consistencyreport-and-coherencemonitor}

`core.action.verify` cung cấp tầng *kiểm toán* phía DC:

```verum
public type AuditVerdict is
    Consistent
  | TooWeak
  | TooStrong
  | GaugeMismatch;

// Cả hai đều giới hạn phạm vi trong một epsilon, và đều đếm thay vì thu thập.
public type ConsistencyReport is {
    epsilon:          Text,
    declared_count:   Int,
    consistent_count: Int,
    divergent_count:  Int,
};

public type CoherenceMonitor is {
    epsilon:        Primitive,
    representative: Maybe<Enactment>,   // thực thi nhất quán đầu tiên
    consistent:     Int,
    divergent:      Int,
};

public fn verify_epsilon(declared: Primitive, observed: Enactment)
    -> AuditVerdict;
public fn gauge_consistency(epsilon: Primitive, observed: List<Enactment>)
    -> ConsistencyReport;
public fn monitor_new(epsilon: Primitive) -> CoherenceMonitor;
public fn monitor_observe(m: &mut CoherenceMonitor, e: Enactment) -> Bool;
public fn monitor_report(m: &CoherenceMonitor) -> ConsistencyReport;
public fn monitor_is_coherent(m: &CoherenceMonitor) -> Bool;
```

Không kiểu nào trong hai kiểu trên tổng hợp xuyên nguyên thủy: một báo cáo
chỉ đề cập đến một ε duy nhất được nêu tên trong trường `epsilon` của riêng nó,
và các số đếm là `Int` thay vì danh sách thống kê theo từng nguyên thủy hoặc
từng khung làm việc. Không có danh sách `gauge_violations` — một sai khác sẽ
tăng `divergent_count`, và thực thi được giữ lại là `representative`, tức
thực thi nhất quán đầu tiên dùng làm chuẩn để đánh giá phần còn lại.

## 7. Tham chiếu chéo {#7-cross-references}

- [Kiểm chứng → actic-dual](../verification/actic-dual.md) —
  định lý đối ngẫu.
- [Kiểm chứng → gradual-verification](../verification/gradual-verification.md)
  — các chiến lược `coherent_static` / `coherent_runtime` / `coherent`
  sử dụng `core.action`.
- [Công cụ → CLI](../tooling/cli.md#audit-subcommands) — các cổng
  kiểm toán `--epsilon` và `--coherent`.
- [Kiểm chứng → coherence](../verification/coherence.md) — tầng
  nhất quán vận hành.
- [Thư viện chuẩn → math](./math.md) — mô-đun đồng hành phía AC (các
  *đối tượng* mà các thực thi hướng tới).
