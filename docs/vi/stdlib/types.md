---
sidebar_position: 46
title: "core.types — các nguyên thủy hệ thống kiểu nâng cao"
description: "Kind đa hình, lý thuyết kiểu định lượng (QTT) và lý thuyết kiểu hai tầng (2LTT) — hệ từ vựng cấp nghiên cứu làm nền tảng cho tầng kiểm chứng và các thư viện higher-kinded."
status: partial
status_detail: "core-tests/types/poly_kinds đã hoàn thiện dưới trình thông dịch; core-tests/types/qtt và core-tests/types/two_level có độ bao phủ trình thông dịch một phần trên các bề mặt dữ liệu QTT và 2LTT; tính tương đương AOT gốc được theo dõi riêng."
locale: "vi"
canonicalId: "stdlib/types"
canonicalSha256: "b463d3c505de41b8"
slug: "/vi/docs/stdlib/types"
---

# `core.types` — các nguyên thủy hệ thống kiểu nâng cao {#core-types-advanced-type-system-primitives}

Mô-đun này là bề mặt hướng tới người dùng của bộ máy hệ thống kiểu
nâng cao trong trình biên dịch. Nó phơi bày ba hệ từ vựng trực giao:

| Mô-đun con | Lý thuyết | Trích dẫn chính |
|------------|-----------|-----------------|
| `core.types.poly_kinds` | Kind đa hình + hợp nhất kind | Weirich, Hsu, Eisenberg. *System FC with Explicit Kind Equality*. ICFP 2013. |
| `core.types.qtt` | Lý thuyết kiểu định lượng (nhận biết tài nguyên) | Atkey. *Syntax and Semantics of Quantitative Type Theory*. LICS 2018. |
| `core.types.two_level` | Lý thuyết kiểu hai tầng (tách pha) | Annenkov, Capriotti, Kraus, Sattler. *Two-Level Type Theory and Applications*. MSCS 2023. |

`core.types` cũng tái xuất các kiểu và hàm chủ đạo được tuyển chọn
từ cả ba mô-đun con ở cấp cao nhất (vì vậy `mount core.types.{Kind,
Quantity, Layer};` hoạt động trực tiếp), cùng với các bí danh nguyên
thủy dạng ngắn được trình biên dịch tiêm sẵn (`U8`, `I32`, `F64`, …).

Hầu hết mã ứng dụng không bao giờ chạm tới các mô-đun này — chúng là
hệ từ vựng mà các phần mở rộng kiểm chứng hình thức, thư viện nhận biết
tài nguyên và tác giả macro đánh giá phân tầng sử dụng. Mọi người dùng
khác làm việc ở tầng cao hơn một bậc trong `core.base.*`, nơi `Maybe`,
`Result`, `List`, `Iterator`, `Heap` và `Shared` đã cung cấp bề mặt
tiện dụng.

## Chọn mô-đun con lý thuyết kiểu {#choosing-a-type-theory-submodule}

| Nhu cầu | Sử dụng | Bề mặt chính |
| --- | --- | --- |
| Suy diễn giao thức higher-kinded và hợp nhất kind (`*`, `* → *`, `Constraint`) | `core.types.poly_kinds` | `Kind`, `KindSubst`, `kind_unify`, `apply_args`, `free_vars` |
| Kiểm tra bội số tài nguyên tại thời điểm biên dịch, rò rỉ tuyến tính và vi phạm bí danh | `core.types.qtt` | `Quantity`, `UsageMap`, `merge_sequential`, `check_binding`, `check_usage` |
| Tách pha giữa các kiểu fibrant lập phương/HoTT và các pha UIP chặt / `@meta` | `core.types.two_level` | `Layer`, `StratifiedUniverse`, `layer_mix`, `universe_coerces_to`, `check_layer_flow` |
| Cấu trúc dữ liệu ứng dụng hằng ngày và quyền sở hữu | [`core.base`](/vi/docs/stdlib/base) | `Maybe`, `Result`, `Heap`, `Shared`, `Iterator` |
| Chứng chỉ chứng minh được nhân kiểm chứng và các cấu trúc HoTT lập phương | [`core.proof`](/vi/docs/stdlib/proof), [`core.math`](/vi/docs/stdlib/math) | `ProofCertificate`, `core.math.hott`, `core.math.cubical` |

## Bắt đầu nhanh {#quick-start}

Kiểm tra trực tiếp các quy tắc bội số tài nguyên bằng `core.types.qtt`:

```verum
mount core.types.qtt.{
    Quantity, allows, add_quantity, usage_empty, record_use, usage_of, check_binding,
};

fn main() {
    assert(allows(Quantity.One, 1));
    assert(!allows(Quantity.One, 2));
    assert(allows(add_quantity(Quantity.One, Quantity.One), 2));

    let mut usage = usage_empty();
    record_use(&mut usage, "token");
    assert_eq(usage_of(&usage, "token"), 1);
    assert(check_binding("token", Quantity.One, 1) is Maybe.None);
    assert(check_binding("token", Quantity.One, 2) is Maybe.Some(_));
}
```

## Quan hệ với trình biên dịch {#relationship-to-the-compiler}

Mỗi mô-đun con trong `core.types.*` là **bản phản chiếu ở cấp mã nguồn**
của mô-đun trình biên dịch tương ứng trong `verum_types`, được giữ song
song về API để các công cụ ở không gian người dùng (thư viện macro, DSL
định kiểu, khung chứng minh) có thể suy luận bằng đúng các đại số mà
trình biên dịch thực thi:

```text
┌──────────────────────────┐      ┌──────────────────────────┐
│  core.types.poly_kinds   │      │  verum_types             │
│  (Kind ADT, bộ hợp nhất) │─────▶│  ::poly_kinds            │
│                          │      │  (suy diễn kind          │
│                          │      │   khi kiểm tra kiểu)     │
└──────────────────────────┘      └──────────────────────────┘
┌──────────────────────────┐      ┌──────────────────────────┐
│  core.types.qtt          │      │  verum_types             │
│  (Quantity, UsageMap,    │─────▶│  ::qtt_usage             │
│   check_usage, violation)│      │  ::qtt_walker            │
└──────────────────────────┘      └──────────────────────────┘
┌──────────────────────────┐      ┌──────────────────────────┐
│  core.types.two_level    │      │  verum_types             │
│  (Layer, Stratified      │─────▶│  ::two_level             │
│   Universe, quy tắc luồng)│      │  (tách phân tầng)        │
└──────────────────────────┘      └──────────────────────────┘
```

## `core.types.poly_kinds` — kind đa hình {#core-types-polykinds-polymorphic-kinds}

Hindley-Milner ở cấp độ kind: biến kind, ba hàm tạo kind
(`Type`, `Constraint`, `→`), và phép hợp nhất kind bậc nhất Robinson
kèm kiểm tra xuất hiện (occurs-check). Phản chiếu `verum_types::poly_kinds`,
mô-đun suy diễn kind cho các kiểu tổng quát, giao thức và tham số
higher-kinded do người dùng khai báo.

### Bề mặt {#surface}

```verum
public type affine Kind is
    | KType                                                                   // *
    | KConstraint                                                             // kind ràng buộc giao thức
    | KArrow { public domain: Shared<Kind>, public codomain: Shared<Kind> }   // K₁ → K₂
    | KVar { public name: Text };                                             // κ, có thể lượng từ hóa

public type KindError is
    | Mismatch        { public lhs: Kind, public rhs: Kind }
    | OccursCheck     { public var: Text, public in_kind: Kind }
    | OverApplication { public kind: Kind, public arg: Kind };

public type KindSubst is { public entries: Map<Text, Kind> };

public type KindApplication is {
    public result: Kind,
    public bindings: KindSubst,
};

public fn k_type() -> Kind;
public fn k_constraint() -> Kind;
public fn k_arrow(a: Kind, b: Kind) -> Kind;
public fn k_var(name: Text) -> Kind;

public fn subst_empty() -> KindSubst;
public fn subst_single(name: Text, kind: Kind) -> KindSubst;
public fn subst_lookup(s: &KindSubst, var_name: Text) -> Maybe<Kind>;
public fn subst_size(s: &KindSubst) -> Int;
```

`Kind` cài đặt `Clone`, `PartialEq`, `Eq`, `Display` và `Debug`.
`KindError` cài đặt `PartialEq`, `Eq`, `Display` và `Debug`.

### Hợp nhất {#unification}

Bộ hợp nhất bậc nhất đầy đủ kiểu Robinson được tích hợp trong mô-đun
này, trả về `Result<KindSubst, KindError>` — `Result.Ok(subst)` mang
phép thế tổng quát nhất khiến `a ≡ b`, hoặc một `KindError` có cấu trúc
(`Mismatch` hoặc `OccursCheck`):

```verum
public fn kind_unify(a: Kind, b: Kind) -> Result<KindSubst, KindError>;
public fn kind_apply(s: &KindSubst, k: Kind) -> Kind;
public fn kind_compose(s1: &KindSubst, s2: &KindSubst) -> KindSubst;
public fn kind_occurs(k: Kind, var_name: Text) -> Bool;
```

Kiểm tra xuất hiện loại bỏ các chu trình như `α ~ * → α` vốn sẽ nở ra
thành một kind vô hạn. `kind_apply` duyệt qua một kind và thay thế mọi
`KVar` có mặt trong `s` (lũy đẳng một khi phép thế đã ở dạng chuẩn),
còn `kind_compose(s1, s2)` tính `s2 ∘ s1` (áp dụng `s1`, rồi đến `s2`).

```verum
mount core.types.poly_kinds.{
    k_type, k_arrow, k_var, kind_unify, subst_lookup,
};

// (α → *) ~ (* → β) ⇒ α ↦ *, β ↦ *
let lhs = k_arrow(k_var("α"), k_type());
let rhs = k_arrow(k_type(), k_var("β"));
match kind_unify(lhs, rhs) {
    Result.Ok(subst) => {
        let alpha = subst_lookup(&subst, "α");
        let beta = subst_lookup(&subst, "β");
        assert(alpha.is_some() && beta.is_some());
    },
    Result.Err(err) => panic(f"{err}"),
}
```

### Hàm trợ giúp tiện ích {#convenience-helpers}

```verum
public fn is_concrete(k: Kind) -> Bool;
public fn kind_arity(k: Kind) -> Int;
public fn apply_args(k: Kind, args: List<Kind>) -> Result<KindApplication, KindError>;
public fn free_vars(k: Kind) -> Set<Text>;
```

- `is_concrete` — mọi lá đều là `KType` / `KConstraint`; không còn
  `KVar` nào. Dạng sản phẩm sau khi suy diễn hoàn tất.
- `kind_arity` — số tầng `KArrow` dọc theo trục phải. `Type` có số
  ngôi 0; `Type → Type → Type` có số ngôi 2.
- `apply_args` — hợp nhất chuỗi danh sách kind đối số dọc theo trục
  mũi tên, trả về `Result.Ok(KindApplication { result, bindings })` hoặc
  `Result.Err(KindError.OverApplication { .. })` / một lỗi hợp nhất.
- `free_vars` — thu thập `Set<Text>` không trùng lặp của mọi tên
  `KVar` tự do trong `k`.

### Đối tượng sử dụng điển hình {#typical-consumers}

- **Giao thức higher-kinded**: `type Functor is protocol { type F<_>; … };`
  — tham số kiểu `F<_>` được suy diễn ở kind `* → *`.
- **Hệ thống phân cấp giao thức** trên các hàm tạo kiểu: ví dụ,
  `Monad<M<_>>` mở rộng `Applicative<M<_>>` đòi hỏi cả hai `M` đều ở
  kind `* → *`.
- **Container dị chất**: `HList` / `HMap` mã hóa danh sách kind phần tử
  của chúng ở cấp kind và hợp nhất kind từng phần tử với `* → *` khi
  container ánh xạ trên các phần tử của nó.

## `core.types.qtt` — lý thuyết kiểu định lượng {#core-types-qtt-quantitative-type-theory}

Mỗi ràng buộc mang một *số lượng* (quantity) — một phần tử của nửa vành
tài nguyên `{0, 1, ω}` được mở rộng với các số đếm affine có chặn
`AtMost { n }` (bị xóa / tuyến tính / không giới hạn / tối đa `n`).
Hệ thống kiểu thực thi các số đếm này tại thời điểm biên dịch, ngăn
chặn *rò rỉ tài nguyên* (ràng buộc tuyến tính được dùng 0 lần) và
*vi phạm bí danh* (ràng buộc tuyến tính được dùng 2 lần).

### Bề mặt {#surface-1}

```verum
public type Quantity is
    | Zero                            // bị xóa (chỉ có ở thời điểm biên dịch)
    | One                             // đúng một lần ở thời gian chạy
    | Many                            // tái sử dụng không giới hạn
    | AtMost { public n: Int{>= 0} }; // affine (tối đa n lần dùng)

public const QTT_SATURATION: Int = 1 << 30;

public fn normalize_quantity(q: Quantity) -> Quantity;
public fn allows(q: Quantity, uses: Int{>= 0}) -> Bool;

// Kết hợp tuần tự (tổng số lần dùng qua chuỗi `let`).
public fn add_quantity(a: Quantity, b: Quantity) -> Quantity;

// Kết hợp nhân (tỉ lệ hóa dưới các ràng buộc λ).
public fn mul_quantity(a: Quantity, b: Quantity) -> Quantity;

// Thứ tự số lượng con: Zero ≤ One ≤ AtMost(n) ≤ Many (với n >= 1).
public fn is_sub(a: Quantity, b: Quantity) -> Bool;
public fn quantity_eq(a: Quantity, b: Quantity) -> Bool;
public fn top_quantity() -> Quantity;        // Many
public fn bottom_quantity() -> Quantity;     // Zero
```

Đại số:

| Phép toán | Phần tử đơn vị | Phần tử hấp thụ | Ghi chú |
|-----------|----------------|-----------------|---------|
| `add_quantity` | `Zero` | `Many` | luồng `let` tuần tự (bão hòa tại `QTT_SATURATION`) |
| `mul_quantity` | `One` | `Zero` / `Many` | tỉ lệ hóa dưới λ (`Many × Zero == Zero`) |
| `is_sub` | phản xạ, phản đối xứng, bắc cầu | — | điều khiển ép kiểu số lượng |

`normalize_quantity` thu gọn `AtMost { n: 0 }` về `Zero` và
`AtMost { n: m }` với `m > QTT_SATURATION` về `Many`, đồng thời giữ
`AtMost { n: 1 }` tách biệt với `One` (vì `AtMost { n: 1 }` cho phép
0 lần dùng còn `One` đòi hỏi đúng một lần).

`add_quantity` là phép kết hợp tuần tự: khi một ràng buộc đi qua hai
bước tuần tự, mức sử dụng quan sát được sẽ được cộng dồn. `mul_quantity`
tỉ lệ hóa dưới một ràng buộc: nếu một tham số được dùng `outer` lần trong
thân hàm và giá trị được ràng buộc mang số lượng `inner`, mức sử dụng hiệu
dụng trên mỗi điểm gọi là `outer × inner`. Cả hai phép toán đều bão hòa
về `Many` tại `QTT_SATURATION` (`1 << 30`) để tinh chỉnh `Int{>= 0}`
trên `AtMost.n` không bao giờ tràn số.

### Theo dõi sử dụng {#usage-tracking}

```verum
public type UsageCount is { public runtime: Int{>= 0} };
public type TrackedBinding is { public name: Text, public declared: Quantity };
public type UsageMap is { public counts: Map<Text, Int> };

public fn usage_empty() -> UsageMap;
public fn record_use(usage: &mut UsageMap, name: Text);
public fn usage_of(usage: &UsageMap, name: Text) -> Int;
public fn merge_sequential(a: &UsageMap, b: &UsageMap) -> UsageMap;
public fn merge_branches_max(a: &UsageMap, b: &UsageMap) -> UsageMap;

public type QttViolation is
    | OverUse  { public binding: Text, public observed: Int, public declared: Quantity }
    | UnderUse { public binding: Text, public declared: Quantity }
    | ErasedUsedAtRuntime { public binding: Text };

public fn check_binding(
    name: Text,
    declared: Quantity,
    observed: Int{>= 0},
) -> Maybe<QttViolation>;

public fn check_usage(
    bindings: List<TrackedBinding>,
    usage: &UsageMap,
) -> List<QttViolation>;
```

`Quantity`, `UsageCount`, `TrackedBinding` và `QttViolation` cài đặt
`PartialEq`, `Eq`, `Clone`, `Display` và `Debug` (`UsageCount` cũng
cài đặt `Copy`). `UsageMap` cố ý bỏ qua `Eq` và `Display` vì việc duyệt
các mục trong map không có thứ tự chuẩn tắc — hãy kiểm tra số đếm thông
qua `usage_of`.

- `merge_sequential` cộng số lần dùng theo từng điểm qua các câu lệnh
  tuần tự (`stmt1; stmt2`).
- `merge_branches_max` lấy giá trị lớn nhất theo từng điểm qua các nhánh
  luồng điều khiển thay thế (`if`/`else`, các nhánh `match`).
- `check_binding` kiểm tra một ràng buộc với số lần dùng quan sát được;
  `check_usage` kiểm tra toàn bộ `List<TrackedBinding>` của một phạm vi
  đối chiếu với một `UsageMap`, trả về mọi vi phạm theo thứ tự khai báo.

`check_binding` chuẩn hóa số lượng khai báo trước, rồi áp dụng:

| khai báo | quan sát | phán quyết |
|---|---|---|
| `Zero` | `> 0` | `ErasedUsedAtRuntime` — một ràng buộc bị xóa đã lọt tới thời gian chạy |
| `One` | `0` | `UnderUse` |
| `One` | `> 1` | `OverUse` |
| `AtMost { n }` | `> n` | `OverUse` |
| `Many` | bất kỳ | `None` |

`One` với `observed != 1` tạo ra hai vi phạm phân biệt: 0 lần dùng cho
`UnderUse`, còn từ hai lần trở lên cho `OverUse` (mang theo số lần dùng
quan sát được).

### Đối tượng sử dụng điển hình {#typical-consumers-1}

- **Handle tệp, socket, kênh** — các ràng buộc tuyến tính ngăn chặn
  lỗi dùng-sau-khi-đóng, đóng-hai-lần và rò-rỉ-không-đóng.
- **Kênh một lần** (`oneshot.Sender`) — thao tác `send` tiêu thụ bên
  gửi với số lượng `One`.
- **Token quyền năng** — bí mật, ủy quyền theo phiên, nonce mật mã;
  số lượng `Zero` giúp các token chỉ dành cho chứng minh có thể bị xóa
  sau khi kiểm chứng.

Xem [`language/linearity`](/vi/docs/language/linearity) để biết cú pháp
bề mặt xây dựng trên QTT (các bổ từ kiểu `affine` và `linear`).

## `core.types.two_level` — tách pha 2LTT {#core-types-twolevel-2ltt-phase-separation}

Voevodsky và nhóm Annenkov–Capriotti–Kraus–Sattler phân tầng các vũ trụ
(universe) thành hai lớp:

- **Fibrant** — hỗ trợ lý thuyết kiểu đồng luân (HoTT) / lập phương
  (cubical); UIP *không* thỏa mãn; đường đi (path) là các đối tượng hạng
  nhất.
- **Strict** — thỏa mãn nguyên lý duy nhất của chứng minh đồng nhất
  (UIP); phép bằng là quyết định được; không có tính toán trên đường đi.

Bề mặt thư viện chuẩn phản chiếu `verum_types::two_level` để các công cụ
có thể mô hình hóa các lớp vũ trụ và thực thi quy tắc ép kiểu một chiều.

### Bề mặt {#surface-2}

```verum
public type Layer is
    | Fibrant                         // HoTT / lập phương — UIP không đúng
    | Strict;                         // UIP đúng — phép bằng quyết định được

public fn layer_flows_to(lo: Layer, hi: Layer) -> Bool;    // Fib ≼ Strict
public fn layer_mix(a: Layer, b: Layer) -> Layer;          // lan truyền tính chặt (strictness)
public fn layer_mix_all(layers: List<Layer>) -> Layer;     // gập với phần tử đơn vị Fibrant

public type StratifiedUniverse is {
    public layer: Layer,
    public level: Int{>= 0},
};

public fn stratified_fibrant(level: Int{>= 0}) -> StratifiedUniverse;
public fn stratified_strict(level: Int{>= 0}) -> StratifiedUniverse;

public fn universe_coerces_to(from: StratifiedUniverse,
                              to:   StratifiedUniverse) -> Bool;

public type LayerVerdict is
    | LayerOk
    | StrictInFibrant { public universe: StratifiedUniverse }
    | LevelMismatch { public from_level: Int, public to_level: Int };

public fn check_layer_flow(actual: StratifiedUniverse,
                           expected: StratifiedUniverse) -> LayerVerdict;
```

`Layer`, `StratifiedUniverse` và `LayerVerdict` cài đặt `PartialEq`,
`Eq`, `Clone`, `Display` và `Debug`. `Layer` cũng cài đặt `Copy` và
`Ord` (`Layer.Fibrant < Layer.Strict`, khớp với `layer_flows_to`).

### Hai bất biến {#the-two-invariants}

1. **Luồng lớp** — `Fibrant ≼ Strict`. Một vũ trụ fibrant có thể ép
   kiểu *vào* một vũ trụ strict ở cùng cấp bậc, nhưng không có chiều
   ngược lại. `universe_coerces_to` thực thi điều này với yêu cầu đồng
   cấp (không có sự thay đổi cấp bậc vượt qua ranh giới lớp).
2. **Lan truyền tính chặt** — nếu bất kỳ thành phần nào của một
   tổng/tích/Σ mang lớp `Strict`, thì toàn bộ biểu thức mang lớp `Strict`.
   `layer_mix` có tính giao hoán và tính cận trên nhỏ nhất (join) trong
   dàn `Strict > Fibrant`; `layer_mix_all` gập một danh sách lớp với
   phần tử đơn vị `Layer.Fibrant`.

### Cổng kiểm tra tính đúng đắn {#soundness-gate}

`check_layer_flow(actual, expected)` trả về `LayerVerdict.LayerOk`
chỉ khi vũ trụ thực tế có thể xuất hiện hợp pháp ở nơi đòi hỏi
`expected`. Hai dạng thất bại được bộc lộ tách biệt để thông báo chẩn
đoán phân biệt được "sai cấp bậc vũ trụ" (`LevelMismatch`) với "cố
dùng kiểu strict tại nơi đòi hỏi kiểu fibrant" (`StrictInFibrant`).

### Đối tượng sử dụng điển hình {#typical-consumers-2}

- **Kiểu tinh chỉnh (Refinement types)** — các vị từ tinh chỉnh được
  đánh giá trong lớp `Strict` (số học chỉ mục luôn dừng và tôn trọng
  UIP). Các giá trị fibrant có thể ép kiểu sang ngữ cảnh `Strict` ở
  cùng cấp bậc qua `universe_coerces_to`, trong khi `check_layer_flow`
  ngăn các đẳng thức chỉ thuộc `Strict` rò rỉ ngược vào các phép tính
  đường đi fibrant.
- **Thư viện chuẩn HoTT lập phương** (`core.math.hott`,
  `core.math.cubical`) — các kiểu đường đi, `transport`, `hcomp` và
  `Glue` sống trong `Fibrant`; việc trộn một kiểu `Strict` vào một định
  nghĩa fibrant sẽ bị bắt lại thành lỗi `StrictInFibrant`.
- **Các pha siêu lập trình** — các phép rút gọn `@meta` phân tầng vận
  hành trong `Strict` (phép bằng quyết định được tại thời điểm biên
  dịch), tách biệt rạch ròi với mã thời gian chạy fibrant hoặc mã đa
  hình đường đi.

## Cách ba hệ thống này tương tác {#how-these-three-interact}

Ba hệ từ vựng được thiết kế trực giao một cách có chủ đích:

| | Kind | Quantity (Số lượng) | Layer (Lớp) |
|-|------|---------------------|-------------|
| Tham số hóa cái gì | Hàm tạo kiểu | Ràng buộc (Binding) | Vũ trụ (Universe) |
| Ví dụ | `*`, `* → *`, `Constraint` | `0`, `1`, `ω`, `AtMost n` | `Fibrant`, `Strict` |
| Kiểm tra tại | Suy diễn kiểu | Duyệt mức sử dụng | Kiểm tra luồng vũ trụ |

Một ràng buộc có thể mang đồng thời cả ba chú thích. Ví dụ, một handle
tệp tuyến tính được dùng trong một hàm có kiểu tinh chỉnh bên trong một
vũ trụ fibrant sẽ mang:

- Kind `*` (kiểu là một kiểu cấp giá trị thông thường).
- Quantity `One` (handle được dùng đúng một lần — ghi rồi đóng).
- Layer `Fibrant` (vũ trụ của hàm bao quanh tham gia vào cấu trúc đồng
  luân của mô-đun).

Ba phép kiểm tra độc lập và giao hoán với nhau — trình biên dịch chạy
suy diễn kind trước (xác định xem các kiểu có hợp lệ cấu trúc hay không),
rồi phân tích sử dụng QTT, rồi kiểm tra luồng lớp. Lỗi ở bất kỳ pha nào
đều được báo cáo thành một chẩn đoán riêng biệt.

## Khi nào nên dùng tới đây {#when-to-reach-here}

Hầu như không bao giờ từ mã ứng dụng. Những thư viện cần:

- **Điều phối giao thức higher-kinded trên các kind khác `Type`** —
  ví dụ, một `Traversable` tổng quát trừu tượng hóa theo kind của
  container.
- **Theo dõi tài nguyên tuyến tính vượt ra ngoài kiểu `affine`** — ví dụ,
  một giao thức định kiểu theo phiên (session-typed) trong đó mỗi trạng
  thái bắt buộc phải gửi đúng một thông điệp.
- **Tính toán phân tầng** trong đó các giá trị tại thời điểm biên dịch
  có lớp vũ trụ tách biệt với các kiểu fibrant — ví dụ, một biểu thức
  chính quy đã biên dịch có biểu diễn thời điểm biên dịch nằm trong
  `Strict` và giao diện thời gian chạy được tách biệt bằng luồng lớp.

…sẽ kéo các mô-đun này vào. Mọi người dùng khác đều ở tầng trên trong
`core.base.*`.

## Xem thêm {#see-also}

- [`language/dependent-types`](/vi/docs/language/dependent-types) — cách
  các kiểu Σ, Π và đường đi kết hợp với các nguyên thủy này.
- [`language/linearity`](/vi/docs/language/linearity) — cú pháp bề mặt
  tiêu thụ `core.types.qtt`.
- [`verification/cubical-hott`](/vi/docs/verification/cubical-hott) — DSL
  chứng minh thuộc lớp fibrant.
- [`language/meta/overview`](/vi/docs/language/meta/overview) — siêu lập
  trình phân tầng / hai tầng.
