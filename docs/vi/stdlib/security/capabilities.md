---
sidebar_position: 14
title: "capabilities — kiểm soát quyền và ranh giới"
description: "Kiểm soát quyền tại runtime qua core.security.permission, các ràng buộc năng lực ở mức giá trị, giới hạn của chú thích phân loại trình biên dịch và sự tách biệt với nhãn runtime."
status: partial
status_detail: "Vòng 5 (domain). core-tests/security/permission đạt dưới trình thông dịch; các ràng buộc năng lực mức giá trị và chú thích phân loại của trình biên dịch vận hành như các cơ chế tách biệt, và mức tương đương AOT gốc được theo dõi riêng."
locale: "vi"
canonicalId: "stdlib/security/capabilities"
canonicalSha256: "e7e7ba01fe532c4d"
slug: "/vi/docs/stdlib/security/capabilities"
---

# Năng lực, kiểm soát quyền và ranh giới phân loại {#capabilities-permission-gating-and-classification-boundaries}

**Vòng 5 (`domain`) — Kiểm soát quyền tại runtime `core.security.permission` và các ranh giới năng lực mức ngôn ngữ**

Verum tách biệt bốn cơ chế thường bị gộp chung trong các đợt rà soát bảo mật. Nắm rõ cơ chế nào cưỡng chế điều gì giúp tránh tin cậy nhầm vào các chú thích không được hỗ trợ:

| Cơ chế | Mô-đun / Cú pháp | Tác dụng thực tế |
|---|---|---|
| **Bộ định tuyến quyền tại runtime** | `core.security.permission` | Định tuyến các phép kiểm tra quyền tường minh tại runtime `(PermissionScope, target_id)` qua `PermissionRouter` của máy chủ/trình thông dịch kèm bộ đệm quyết định và bộ đếm đo xa |
| **Ràng buộc năng lực mức giá trị** | `T with [Read, Write]` | Suy giảm các thao tác được phép trên một giá trị ở mức kiểu (không bao giờ cấp thêm thẩm quyền mới) |
| **Thẻ phân loại tại runtime** | `core.security.labels` | Mang các giá trị `Label` tại runtime và các phép so sánh `flows_to` / `join` tường minh |
| **Chú thích phân loại của trình biên dịch** | `@classification`, `@declassify` | Kiểm tra khai báo tĩnh và ranh giới ngữ cảnh dưới `mls_level` nâng cao; tách biệt khỏi nhãn runtime |

:::warning{title="Không có mô-đun core.security.capabilities hay hợp đồng @cap(...)"}
`core.security.capabilities` **không phải** một mô-đun thư viện chuẩn, và `@cap(...)` **không phải** một thuộc tính ủy quyền dựng sẵn. Một thuộc tính không được nhận dạng có thể biên dịch kèm cảnh báo mà không cưỡng chế bất kỳ chính sách nào. Hãy tra cứu [sổ đăng ký thuộc tính](/vi/docs/reference/attribute-registry) để biết các thuộc tính được công nhận, và dùng `core.security.permission` cho các phép kiểm tra quyền tại runtime.
:::

---

## `core.security.permission` — bộ định tuyến quyền tại runtime {#core-security-permission-runtime-permission-router}

`core.security.permission` phơi bày cầu nối của thư viện chuẩn tới `PermissionRouter` tại runtime. Các thao tác hệ thống có cổng kiểm soát — syscall thô, truy cập hệ thống tệp, bind/connect mạng, điều khiển tiến trình, thao tác bộ nhớ thô, lời gọi host-RNG/HSM mật mã và đồng hồ đặc quyền — định tuyến các cặp `(scope, target_id)` qua bộ định tuyến này trước khi thực thi. Quyết định `Deny` đoản mạch thao tác thành lỗi có cấu trúc `PermissionDenied`.

### Bắt đầu nhanh — kiểm soát thao tác hệ thống tệp và mạng {#quick-start-gating-filesystem-and-network-operations}

```verum
mount core.security.permission.{
    PermissionScope, PermissionDenied,
    check_permission, stable_path_id, permission_stats,
};

fn main() {
    let target = stable_path_id(&"/etc/verum.toml");
    match check_permission(PermissionScope.FileSystem, target) {
        Result.Ok(()) => {}
        Result.Err(_) => {}
    }
    let _stats = permission_stats();
}
```

Bọc một thao tác cụ thể sau một hàm trợ giúp trả về `Result`:

```verum
mount core.security.permission.{
    PermissionScope, PermissionDenied,
    check_permission, stable_path_id, stable_address_id,
};

fn guard_config_read(path: &Text) -> Result<(), Text> {
    let target = stable_path_id(path);
    match check_permission(PermissionScope.FileSystem, target) {
        Result.Ok(()) => Result.Ok(()),
        Result.Err(denied) => Result.Err(denied.message()),
    }
}

fn guard_outbound_tcp(host: &Text, port: UInt16) -> Result<(), PermissionDenied> {
    let target = stable_address_id(host, port);
    check_permission(PermissionScope.Network, target)
}
```

### `PermissionScope` {#permissionscope}

Các phạm vi phân vùng không gian tên định danh đích để quyết định ở một không gian tên không thể trùng lặp hay làm nhiễm độc không gian tên khác (ví dụ, `(PermissionScope.Syscall, 99)` và `(PermissionScope.FileSystem, 99)` chiếm các khóa đệm tách biệt).

```verum
mount core.security.permission.{PermissionScope};

public type PermissionScope is
    | Syscall
    | FileSystem
    | Network
    | Process
    | Memory
    | Cryptography
    | Time;
```

| Biến thể | Thẻ dây | Quy ước `target_id` tiêu biểu |
|---|---|---|
| `PermissionScope.Syscall` | `0_u32` | Số hiệu syscall của nền tảng |
| `PermissionScope.FileSystem` | `1_u32` | Giá trị băm ổn định của đường dẫn đã phân giải (`stable_path_id`) |
| `PermissionScope.Network` | `2_u32` | Giá trị băm ổn định của `"host:port"` (`stable_address_id`) |
| `PermissionScope.Process` | `3_u32` | Loại thao tác tiến trình / tín hiệu |
| `PermissionScope.Memory` | `4_u32` | Loại vùng nhớ thô hoặc lớp kích thước |
| `PermissionScope.Cryptography` | `5_u32` | Thuật toán mật mã hoặc thẻ host-RNG / HSM |
| `PermissionScope.Time` | `6_u32` | Định danh đồng hồ đặc quyền (ví dụ `clock_settime`) |

Các phương thức trên `PermissionScope`:

- `name(self) -> Text` — trả về tên biến thể ổn định (`"Syscall"`, `"FileSystem"`, …).
- `to_wire_tag(self) -> UInt32` — ánh xạ phạm vi sang thẻ dây `0..=6`.
- `from_wire_tag(tag: UInt32) -> Maybe<PermissionScope>` — ánh xạ ngược; trả về `Maybe.None` cho các thẻ không nhận diện được.

### `PermissionDecision` và `PermissionDenied` {#permissiondecision-and-permissiondenied}

```verum
mount core.security.permission.{PermissionDecision, PermissionDenied, PermissionScope};

public type PermissionDecision is
    | Allow
    | Deny;

public type PermissionDenied is {
    scope: PermissionScope,
    target_id: UInt64,
    policy: Maybe<Text>,
};
```

`PermissionDenied` giữ các trường `scope`, `target_id` và `policy` ở phạm vi riêng tư; bên gọi định dạng thông báo từ chối qua `.message(self) -> Text`.

| Kiểu | Phương thức | Chữ ký | Hành vi |
|---|---|---|---|
| `PermissionDecision` | `is_allow` | `fn(self) -> Bool` | `true` cho `Allow`, `false` cho `Deny` |
| `PermissionDecision` | `is_deny` | `fn(self) -> Bool` | `true` cho `Deny`, `false` cho `Allow` |
| `PermissionDenied` | `new` | `fn(scope: PermissionScope, target_id: UInt64) -> PermissionDenied` | Khởi tạo từ chối với `policy: Maybe.None` |
| `PermissionDenied` | `with_policy` | `fn(scope: PermissionScope, target_id: UInt64, policy: Text) -> PermissionDenied` | Khởi tạo từ chối quy thuộc một quy tắc chính sách có tên |
| `PermissionDenied` | `message` | `fn(self) -> Text` | Định dạng `"permission denied: <Scope>(<target_id>)"` cộng thêm quy tắc khi có |

### Định tuyến kiểm tra và trình trợ giúp ID đích {#routing-checks-and-target-id-helpers}

| Hàm | Chữ ký | Mục đích |
|---|---|---|
| `check_permission` | `fn(scope: PermissionScope, target_id: UInt64) -> Result<(), PermissionDenied>` | Cổng kiểm tra quyền tương thích toán tử `?` chuẩn mực |
| `permission_decision` | `fn(scope: PermissionScope, target_id: UInt64) -> PermissionDecision` | Kết quả `Allow` / `Deny` định kiểu mà không tạo `PermissionDenied` |
| `is_permitted` | `fn(scope: PermissionScope, target_id: UInt64) -> Bool` | Kiểm tra boolean nhanh khi không cần ngữ cảnh lỗi |
| `permission_check_wire` | `fn(scope_tag: UInt32, target_id: UInt64) -> UInt32` | `@intrinsic("permission_check_wire")` cấp thấp trả về `0_u32` (Allow) hoặc `1_u32` (Deny) |
| `stable_path_id` | `fn(path: &Text) -> UInt64` | Hàm băm FNV-1a 64-bit phi mật mã tất định của chuỗi đường dẫn |
| `stable_address_id` | `fn(host: &Text, port: UInt16) -> UInt64` | Hàm băm FNV-1a 64-bit không cấp phát của `"host:port"` |

### Khả năng quan sát bộ định tuyến — `PermissionStats` {#router-observability-permissionstats}

`PermissionStats` đọc năm bộ đếm runtime từ bộ định tuyến mà không cấp phát, cho phép kiểm thử và kiểm toán sản xuất xác minh hành vi bộ nhớ đệm và xác nhận liệu một chính sách máy chủ có được thực thi hay không.

```verum
mount core.security.permission.{
    PermissionStats, PermissionScope,
    permission_stats, permission_clear_stats,
    permission_decision, is_permitted, stable_path_id,
};

public type PermissionStats is {
    total: UInt64,
    last_entry_hits: UInt64,
    map_hits: UInt64,
    policy_invocations: UInt64,
    denials: UInt64,
};

fn audit_permission_checks(path: &Text) -> Bool {
    permission_clear_stats();
    let target = stable_path_id(path);
    let _decision = permission_decision(PermissionScope.FileSystem, target);
    let _allowed = is_permitted(PermissionScope.FileSystem, target);

    let stats: PermissionStats = permission_stats();
    let _hits: UInt64 = stats.cache_hits();
    let _rate_bps: UInt64 = stats.cache_hit_rate_bps(); // 0..=10000 điểm cơ sở (bps)
    stats.observed_active_policy()
}
```

`PermissionStats` giữ năm trường bộ đếm của nó ở phạm vi riêng tư; bên gọi bên ngoài kiểm tra chúng thông qua `cache_hits()`, `cache_hit_rate_bps()`, `observed_active_policy()`, hoặc trực tiếp qua `permission_stats_read_wire(0..=4)`:

| Thành phần | Chữ ký | Ghi chú |
|---|---|---|
| `permission_stats` | `fn() -> PermissionStats` | Chụp nhanh năm bộ đếm của bộ định tuyến (`total`, `last_entry_hits`, `map_hits`, `policy_invocations`, `denials`) vào một `PermissionStats` mờ đục |
| `permission_clear_stats` | `fn()` | Đặt lại cả năm bộ đếm về 0 trong khi giữ nguyên bộ đệm quyết định `(scope, target_id)` |
| `PermissionStats.cache_hits` | `fn(self) -> UInt64` | Trả về `last_entry_hits + map_hits` |
| `PermissionStats.cache_hit_rate_bps` | `fn(self) -> UInt64` | Tỉ lệ trúng bộ nhớ đệm theo điểm cơ sở (`0..=10000`; trả về `0` khi `total == 0`) |
| `PermissionStats.observed_active_policy` | `fn(self) -> Bool` | `true` khi `policy_invocations > 0` hoặc `denials > 0` |
| `permission_stats_read_wire` / `permission_stats_clear_wire` | `fn(selector: UInt32) -> UInt64` / `fn()` | Bộ chọn bộ đếm `@intrinsic` cấp thấp (`0..=4`; ngoài phạm vi trả về `0`) và đặt lại |

### Ngữ nghĩa và cạm bẫy {#semantics-and-pitfalls}

- **Bộ định tuyến mặc định cho phép tất cả.** Trừ khi trình nhúng hoặc runtime máy chủ cài đặt một chính sách tường minh, `check_permission` trả về `Result.Ok(())`. Đừng mặc định rằng `check_permission` sẽ từ chối thao tác khi chưa cấu hình chính sách máy chủ.
- **Bộ đệm đường dẫn nóng.** Các lượt kiểm tra lặp lại cho cùng `(scope, target_id)` sẽ trúng bộ đệm nhanh một mục hoặc map nền. Gọi `permission_clear_stats()` chỉ đặt lại các bộ đếm; các quyết định đã lưu đệm vẫn còn hiệu lực.
- **Giá trị băm đích phi mật mã.** `stable_path_id` và `stable_address_id` sử dụng FNV-1a 64-bit để tạo khóa đệm tất định nhanh. Hãy chuẩn hóa đường dẫn (phân giải `.`, `..` và liên kết tượng trưng) trước khi băm để các đường dẫn tương đương ánh xạ tới cùng `target_id`.

---

## Các ràng buộc năng lực trên giá trị {#capability-restrictions-on-values}

Ngôn ngữ cung cấp một dạng kiểu giới hạn năng lực riêng biệt là `T with [Read, Write]`, mô tả các ràng buộc trên một giá trị hiện có thay vì cấp thẩm quyền cho một hàm. Xem [suy giảm năng lực](/vi/docs/architecture/overview#9-a-capability-may-be-given-away-never-acquired) và [các kiểu bị giới hạn năng lực](/vi/docs/language/types#capability-restricted-types).

Các ràng buộc năng lực mức giá trị không xác thực người dùng hay suy ra quyền từ nhãn bảo mật tại runtime. Mã ứng dụng phải xác thực thông tin đăng nhập và cưỡng chế chính sách ủy quyền một cách tường minh trước khi thực thi các thao tác đặc quyền.

## Nhãn tại runtime và giải mật {#runtime-labels-and-declassification}

[`core.security.labels`](/vi/docs/stdlib/security/labels) cung cấp thẻ phân loại tại runtime. Một `Labeled<T>` giữ một trường `Label` tại runtime thay vì tham số nhãn mức kiểu, và không xuất trình trích xuất `declassify` hay hook kiểm toán tự động nào. Hàm gọi lại `combine` của nó nhận các giá trị thô và không bị ngăn ghi nhật ký hay xuất chúng ra ngoài; hãy rà soát trực tiếp các hiệu ứng phụ của hàm gọi lại.

## Chú thích phân loại của trình biên dịch {#compiler-classification-annotations}

Cách trình biên dịch xử lý `@classification` và `@declassify` tách biệt với cả `core.security.permission` lẫn thẻ `Labeled<T>` tại runtime. Trong bộ duyệt luồng đi xuống của phân loại, `@declassify` trên một hàm làm cho thân hàm đó bị bỏ qua; nó không mở bọc một `Labeled<T>`, không yêu cầu kiểm tra quyền tại runtime, và cũng không chứng minh rằng việc phát hành dữ liệu là an toàn.

Đường ống biên dịch thông thường cưỡng chế kiểm tra khai báo và ranh giới ngữ cảnh dưới mức `mls_level` nâng cao. Bộ duyệt phân loại lời gọi không được tích hợp vào đường ống đó, và tệp phụ phân loại của nó không cung cấp theo dõi theo phạm vi từ vựng hay chữ ký được nhập khẩu. Vì vậy, vượt qua bước kiểm tra khai báo không chứng minh tính không can thiệp (noninterference) hay ngăn chặn mọi rò rỉ liên thủ tục.

Bộ đọc chú thích và bộ duyệt nằm trong [`verum_types::infer`](https://github.com/verum-lang/verum/blob/main/crates/verum_types/src/infer/mod.rs) và [`infer/env.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_types/src/infer/env.rs). Hãy coi định tuyến quyền tại runtime (`core.security.permission`), kiểu năng lực mức giá trị, phép so sánh `Label` tại runtime và chú thích phân loại của trình biên dịch là bốn cơ chế tách biệt khi rà soát bảo mật.

## Xem thêm {#see-also}

- [`core.security.labels`](/vi/docs/stdlib/security/labels) — thẻ phân loại tại runtime, `flows_to` và `join`
- [`core.security.regions`](/vi/docs/stdlib/security/regions) — mô hình phép tính vùng Tofte-Talpin
- [Hướng dẫn bảo mật](/vi/docs/guides/security) — thực hành bảo mật ứng dụng
- [Kiểu bị giới hạn năng lực](/vi/docs/language/types#capability-restricted-types) — cú pháp kiểu `T with [...]` mức giá trị
- [Sổ đăng ký thuộc tính](/vi/docs/reference/attribute-registry) — các thuộc tính được trình biên dịch công nhận
