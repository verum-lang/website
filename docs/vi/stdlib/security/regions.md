---
sidebar_position: 13
title: "regions — phép tính vùng Tofte-Talpin"
description: "Các kiểu dữ liệu đại số và hàm kiểm tra thoát để mô hình hóa vùng Tofte-Talpin, môi trường thời gian sống và tập hợp vùng."
status: partial
status_detail: "Vòng 5 (domain). core-tests/security/regions đạt dưới trình thông dịch; các arena thế hệ thời gian chạy nằm trong core.mem.arena, và mức tương đương AOT gốc được theo dõi riêng."
locale: "vi"
canonicalId: "stdlib/security/regions"
canonicalSha256: "fd5b0fb16dc1ee2c"
slug: "/vi/docs/stdlib/security/regions"
---

# `core.security.regions` — phép tính vùng {#core-security-regions-region-calculus}

**Vòng 5 (`domain`) — Mô hình phép tính vùng Tofte-Talpin đại số**

## Mô-đun này thực sự là gì? {#what-is-this-module-really}

Mô-đun này **không phải** là bộ cấp phát vùng thời gian chạy, và cũng **không phải** là một
bước biên dịch tự động. Đây là một **bộ công cụ đại số** độc lập gồm
các kiểu dữ liệu Verum thông thường và hàm thuần túy cho phép bạn *mô hình hóa*
thời gian sống Tofte-Talpin, tập hợp vùng, môi trường thời gian sống và
kiểm tra tính đúng đắn thoát (escape-soundness check) bằng chương trình.

Bộ cấp phát con trỏ tăng (bump-pointer allocator) thời gian chạy thực tế nằm trong
**[`core.mem.arena`](/vi/docs/stdlib/mem)** (`GenerationalArena`), và
vùng chứa arena theo từng yêu cầu của Weft nằm trong
[`core.net.weft.arena_pool`](/vi/docs/stdlib/net/weft/overview)
(`ArenaPool`). `core.security.regions` là mô hình đại số đồng hành
— hữu ích cho các bộ phân tích, bài kiểm thử, DSL và công cụ kiểm chứng tùy chỉnh
suy luận về tập hợp vùng như các giá trị tường minh.

### Hai thứ cùng được gọi là "vùng" {#two-things-that-both-get-called-regions}

| Khái niệm | Vị trí | Bản chất |
|---|---|---|
| **Arena thế hệ thời gian chạy** | `core.mem.arena.GenerationalArena`, `core.net.weft.arena_pool.ArenaPool` | Bộ cấp phát con trỏ tăng trực tiếp với vô hiệu hóa hàng loạt O(1) qua việc tăng thế hệ. Dùng tại thời gian chạy. |
| **Mô hình phép tính vùng** | `core.security.regions` (mô-đun này) | Đại số Tofte-Talpin dưới dạng các kiểu dữ liệu thời gian chạy thông thường: `Lifetime`, `LifetimeSet`, `LifetimeEnv`, `LifetimeType`, `EscapeVerdict` và `check_no_escape`. |

Nếu bạn đang viết mã ứng dụng thông thường và muốn có một
phạm vi cấp phát theo arena, hãy dùng bộ cấp phát thời gian chạy trong
[`core.mem.arena`](/vi/docs/stdlib/mem) hoặc
[`arena_pool` của Weft](/vi/docs/stdlib/net/weft/overview).

Nếu bạn đang xây dựng một bộ phân tích tĩnh, DSL hoặc khung kiểm thử mô hình hóa
các giá trị có kiểu vùng và kiểm tra điều kiện thoát một cách tường minh,
mô-đun này cung cấp các cấu trúc dữ liệu đó.

## Bắt đầu nhanh {#quick-start}

```verum
mount core.security.regions.{
    Lifetime, EscapeVerdict,
    region, region_set, region_set_union, region_set_is_subset_of,
    region_env, region_env_push, region_type, check_no_escape,
};

fn main() {
    // Môi trường của bên gọi bắt đầu với các vùng ρ và σ, sau đó đi vào vùng trong τ.
    let base: List<Lifetime> = [region("ρ"), region("σ")];
    let outer_env = region_env(base);
    let inner_env = region_env_push(outer_env, region("τ"));

    // Một giá trị tổ hợp phụ thuộc vào cả ρ và τ.
    let set_rho = region_set([region("ρ")]);
    let set_tau = region_set([region("τ")]);
    let combined = region_set_union(set_rho, set_tau);
    assert(region_set_is_subset_of(combined, inner_env.in_scope));

    // An toàn bên trong inner_env (τ vẫn còn sống), nhưng bị từ chối khi trả về cho outer_env.
    let val = region_type("List<Int>", combined);
    assert(check_no_escape(val, inner_env) is EscapeVerdict.Ok);

    let outer_check = region_env([region("ρ"), region("σ")]);
    let escaped = region_type("List<Int>", region_set([region("τ")]));
    match check_no_escape(escaped, outer_check) {
        EscapeVerdict.Ok => panic("expected escape rejection"),
        EscapeVerdict.Escape { region: _, returned_type } => {
            assert_eq(returned_type, "List<Int>");
            print(f"escape blocked for {returned_type}\n");
        }
    }
}
```

## Phép tính Tofte-Talpin — ôn lại trong 30 giây {#tofte-talpin-calculus-30-second-refresher}

Trong phép tính vùng, mọi phép cấp phát đều được gắn thẻ bằng một tên *vùng*
và các tham chiếu không bao giờ được sống lâu hơn vùng sở hữu đích của chúng.
Được Tofte & Talpin (1997) giới thiệu lần đầu cho ML, phép tính
cổ điển xoay quanh ba khái niệm:

```text
letregion ρ in
    let x = new ρ (Cons 1 (new ρ (Cons 2 (Nil ρ)))) in
    ...use x...
end   // vùng ρ được giải phóng tại đây
```

1. **Thời gian sống (Lifetimes)** — tên ký hiệu cho các vùng (`ρ`, `σ`, …).
2. **Tập hợp vùng (Region sets)** — các vùng mà một kiểu phụ thuộc vào.
3. **Kiểm tra thoát (Escape check)** — một giá trị trả về có kiểu phụ thuộc vào vùng `ρ`
   chỉ hợp lệ khi môi trường của bên gọi bao gồm `ρ`.

`core.security.regions` biểu diễn từng khái niệm này dưới dạng các kiểu Verum
thông thường. Bản thân Verum **không** phơi bày cú pháp `letregion` hay một
bước vùng `@lifetime` do trình biên dịch cưỡng chế; các lời gọi tới `check_no_escape`
là những lời gọi thư viện tường minh được thực hiện bởi mã phân tích của bạn.

---

## API {#api}

Cả bốn kiểu bản ghi (`Lifetime`, `LifetimeSet`, `LifetimeEnv` và
`LifetimeType`) cùng `EscapeVerdict.Escape` đều phơi bày các trường `public`,
bên cạnh các hàm khởi tạo và phép toán tập hợp dưới đây.

### Thời gian sống và tập hợp vùng {#lifetimes-and-region-sets}

```verum
mount core.security.regions.{
    Lifetime, LifetimeSet, LifetimeEnv, LifetimeType, EscapeVerdict,
    region, region_set, region_set_empty,
    region_set_contains, region_set_union, region_set_is_subset_of,
    region_env, region_env_empty, region_env_push,
    region_type, check_no_escape,
};

/// Một vùng trừu tượng — thời gian sống được đặt tên.
public type Lifetime is { public name: Text };

/// Khởi tạo một thời gian sống từ tên của nó.
public fn region(name: Text) -> Lifetime;

/// Tập hợp các vùng được nâng đỡ bởi List<Lifetime>.
/// `region_set_union` và `region_env_push` giữ nguyên thứ tự chèn và loại trùng theo tên.
public type LifetimeSet is { public regions: List<Lifetime> };

public fn region_set(regions: List<Lifetime>) -> LifetimeSet;
public fn region_set_empty() -> LifetimeSet;

public fn region_set_contains(s: LifetimeSet, r: Lifetime) -> Bool;
public fn region_set_union(a: LifetimeSet, b: LifetimeSet) -> LifetimeSet;
public fn region_set_is_subset_of(a: LifetimeSet, b: LifetimeSet) -> Bool;
```

### Môi trường thời gian sống — "những vùng nào đang nằm trong phạm vi hiện tại" {#lifetime-environments-which-regions-are-in-scope-right-now}

```verum
public type LifetimeEnv is { public in_scope: LifetimeSet };

public fn region_env(regions: List<Lifetime>) -> LifetimeEnv;
public fn region_env_empty() -> LifetimeEnv;

/// Đưa một vùng mới vào phạm vi — mô hình hóa việc đi vào một phạm vi vùng.
public fn region_env_push(env: LifetimeEnv, r: Lifetime) -> LifetimeEnv;
```

### Giá trị mang kiểu thời gian sống {#lifetime-typed-values}

```verum
/// Một kiểu được ghép cặp với tập hợp vùng mà nó phụ thuộc vào.
/// `payload` là biểu diễn có thể in ra ("List<Int>", "Tree"),
/// được giữ dạng Text để mô hình không phụ thuộc vào hệ thống kiểu đang phân tích.
public type LifetimeType is {
    public payload: Text,
    public regions: LifetimeSet,
};

public fn region_type(payload: Text, regions: LifetimeSet) -> LifetimeType;
```

### Kiểm tra thoát — cổng đảm bảo tính đúng đắn {#escape-check-the-soundness-gate}

```verum
public type EscapeVerdict is
    | Ok
    | Escape { public region: Lifetime, public returned_type: Text };

/// Trả về Ok khi và chỉ khi mọi vùng mà kiểu phụ thuộc đều nằm trong
/// môi trường của bên gọi. Escape báo cáo vùng vi phạm và
/// kiểu sẽ mang vùng đó ra ngoài phạm vi.
public fn check_no_escape(returned: LifetimeType, env: LifetimeEnv) -> EscapeVerdict;
```

---

Hãy kết hợp `region_env_push` với `region_set_union` (như trình bày trong phần [Bắt đầu nhanh](#quick-start)) để mô hình hóa việc đi vào và rời khỏi các phạm vi lồng nhau, hoặc tính tập hợp vùng của một kiểu tích như là phép hợp các tập hợp vùng thành phần của nó.

---

## Khi nào dùng trực tiếp mô-đun này? {#when-do-i-use-this-directly}

Mã ứng dụng hiếm khi gọi trực tiếp `core.security.regions`.
Các trường hợp sử dụng trực tiếp hợp lý bao gồm:

- **Viết một công cụ phân tích hoặc kiểm chứng** mô hình hóa các tình huống
  thoát vùng — tính toán các giá trị `LifetimeType` và truy vấn `check_no_escape`.
- **Hiện thực một DSL** theo dõi các phạm vi vùng trừu tượng trong không gian
  người dùng.
- **Công việc giáo dục hoặc phương pháp hình thức** — thử nghiệm các vị từ
  thoát Tofte-Talpin trong Verum.

Đối với cấp phát theo phạm vi dựa trên arena hằng ngày, hãy dùng
[`core.mem.arena`](/vi/docs/stdlib/mem) (`GenerationalArena`) hoặc
[`core.net.weft.arena_pool`](/vi/docs/stdlib/net/weft/overview)
(`ArenaPool`).

---

## Quan hệ với CBGR và các arena bộ nhớ {#relationship-to-cbgr-and-memory-arenas}

Kỷ luật an toàn bộ nhớ thực tế của Verum là ba tầng tham chiếu của CBGR (tham chiếu thế hệ dựa trên quyền năng)
cộng với các arena thế hệ thời gian chạy — tách biệt với mô-đun đại số này:

| Cơ chế | Chi phí mỗi lần giải tham chiếu | Đảm bảo |
|---|---|---|
| [CBGR](/vi/docs/language/cbgr) mặc định (`&T`) | Ngân sách thiết kế < 15 ns (thường 1–2 ns) | An toàn thế hệ+kỷ nguyên tại thời gian chạy trên các thời gian sống tùy ý |
| `&checked T` được nâng bậc | 0 ns | Chứng minh không thoát tại thời điểm biên dịch qua phân tích thoát (escape analysis) |
| `&unsafe T` thô | 0 ns | An toàn do bên gọi cam kết; lối thoát tường minh |
| `core.mem.arena.GenerationalArena` | Đặt lại hàng loạt O(1) | Arena con trỏ tăng có kiểm tra thế hệ tại thời gian chạy |
| `core.security.regions` (mô-đun này) | Gọi tường minh | Mô hình dữ liệu Tofte-Talpin ở mức thư viện; không được trình biên dịch cưỡng chế ngầm |

Các token thời gian sống như `'a` được phân tích cú pháp trong chữ ký hàm để
dễ đọc hoặc hỗ trợ chuyển đổi mã, nhưng bị trình biên dịch bỏ qua và không
kích hoạt kiểm tra vùng. Đừng dựa vào cú pháp thời gian sống hay các kiểu
`core.security.regions` để tự ngăn chặn tham chiếu treo — hãy dựa vào `&T`,
`&checked T` và các arena thế hệ.

---

## Góc độ bảo mật — vì sao regions nằm trong `core.security` {#security-angle-why-regions-live-in-core-security}

Arena theo phạm vi và lập luận thoát giải quyết một lớp lỗi tái diễn về
rò rỉ tái sử dụng bộ nhớ:

1. **Xóa sạch cục bộ theo phạm vi.** Đặt lại một `GenerationalArena` theo
   từng yêu cầu sẽ tăng thế hệ của nó để các tay cầm cũ thất bại ở
   kiểm tra thế hệ thay vì đọc nhầm bộ nhớ của yêu cầu khác.
2. **Mô hình hóa thoát tường minh.** Các công cụ xây dựng trên `core.security.regions`
   có thể kiểm tra xem một giá trị gắn thẻ với các vùng theo phạm vi yêu cầu có
   vượt sang môi trường sống lâu hơn trước khi chấp nhận luồng hay không.
3. **Tách biệt mối quan tâm rõ ràng.** Arena thời gian chạy thực hiện cấp phát
   và vô hiệu hóa; `core.security.regions` cung cấp vị từ thoát
   trừu tượng song hành cùng [`core.security.labels`](/vi/docs/stdlib/security/labels).

---

## Bố cục tệp {#file-layout}

| Tệp | Vai trò |
|---|---|
| `core/security/regions.vr` | Mô hình đại số Tofte-Talpin (`Lifetime`, `LifetimeSet`, `LifetimeEnv`, `LifetimeType`, `EscapeVerdict`, `check_no_escape`) |

## Các mô-đun liên quan {#related-modules}

- [`core.mem.arena`](/vi/docs/stdlib/mem) — bộ cấp phát con trỏ tăng
  thời gian chạy (`GenerationalArena`).
- [`core.net.weft.arena_pool`](/vi/docs/stdlib/net/weft/overview) — vùng chứa
  arena theo từng yêu cầu trên nền `GenerationalArena`.
- [`labels`](/vi/docs/stdlib/security/labels) — thẻ phân loại thời gian chạy
  và so sánh luồng tường minh, tách biệt với vùng bộ nhớ.
- [`language/cbgr`](/vi/docs/language/cbgr) — mô hình an toàn tham chiếu
  ba tầng.

## Tài liệu tham khảo {#references}

- Tofte & Talpin, "Region-based memory management" (1997) — bài báo
  gốc.
- Grossman, Morrisett, Jim, Hicks, Wang, Cheney, "Region-based
  memory management in Cyclone" (2002) — hệ thống vùng của Cyclone.
- Tofte, Birkedal, Elsman, Hallenberg, "A retrospective on
  region-based memory management" (2004).
