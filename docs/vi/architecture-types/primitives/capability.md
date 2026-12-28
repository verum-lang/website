---
sidebar_position: 2
title: "Quyền năng — khả năng bậc nhất"
description: "Nguyên thủy Capability (Quyền năng): mọi quyền kiến trúc đều là một giá trị, được bảo toàn qua phép tổ hợp, và trực giao với hệ thống ngữ cảnh."
slug: "/vi/docs/architecture-types/primitives/capability"
locale: "vi"
canonicalId: "architecture-types/primitives/capability"
canonicalSha256: "1291fcbbf6bd40f0"
---

# Quyền năng — khả năng bậc nhất {#capability-first-class-possibility}

Một **quyền năng** (capability) là một quyền kiến trúc bậc nhất: một giá trị
thuộc kiểu `Capability`, được khai báo tường minh, được bảo toàn qua phép
tổ hợp cog, và được kiểm tra tại thời điểm biên dịch. Quyền năng trả lời cho
câu hỏi *«cog này được phép làm gì?»* — chứ không phải *«những trình cung cấp
(provider) nào phải được nối dây tại thời điểm chạy»* (đó là vai trò của
[hệ thống ngữ cảnh](../../language/context-system.md)) và cũng không phải
*«thân hàm mang những thuộc tính tính toán nào»* (đó là vai trò của
[thuộc tính tính toán](../../language/functions.md#purity-and-computational-properties)).

Tính trực giao của ba trục này được trình bày chi tiết trong
[Ba trục trực giao](../orthogonality.md). Trang này tập trung vào bản thân
nguyên thủy Quyền năng (`Capability`).

## 1. Kiểu Capability {#1-the-capability-type}

```verum
public type Capability is
    | Read(ResourceTag)
    | Write(ResourceTag)
    | Exec(ExecTarget)
    | Escalate(PrivilegeRealm)
    | Spawn(TaskLifetime)
    | TimeBound(ExpirationPolicy)
    | Persist(PersistenceMedium)
    | Network(NetProtocol, NetDirection)
    | CustomCapability(Text);
```

Chín biến thể bao phủ toàn bộ bề mặt quyền kiến trúc. Mỗi biến thể mang đủ
dữ liệu kèm theo để kiểm toán viên có thể phân biệt hai quyền năng cùng
loại — `Read(File("./config"))` khác biệt rạch ròi với
`Read(File("./users"))`.

Các kiểu biến thể hỗ trợ mô tả *đích tác động* của từng quyền năng:

```verum
public type ResourceTag is
    | Database(Text)
    | File(Text)
    | Memory(Text)
    | Config(Text)
    | Logger
    | Random
    | CustomResource(Text);

public type ExecTarget is
    | Ffi(Text, Text)        // (tên_thư_viện, ký hiệu)
    | Syscall(Int)
    | Program(Text)
    | CustomTarget(Text);

public type PrivilegeRealm is
    | Admin
    | Root
    | Audit
    | CustomRealm(Text);

public type TaskLifetime is
    | ScopedToParent
    | Detached
    | Deadlined(Int);        // thời hạn tính bằng mili-giây

public type ExpirationPolicy is
    | AtUnixTime(Int)        // số giây theo kỷ nguyên Unix
    | AfterDuration(Int)     // thời lượng tính bằng mili-giây
    | OnEvent(Text);

public type PersistenceMedium is
    | Disk(Text)
    | DatabaseMedium(Text)
    | DistributedLog(Text);

public type NetProtocol is
    | Tcp
    | Udp
    | Unix
    | Tls
    | Quic
    | Http
    | Http2
    | Http3
    | Grpc
    | WebSocket
    | Mqtt
    | Amqp;

public type NetDirection is
    | Inbound | Outbound | Bidirectional;
```

12 biến thể của `NetProtocol` bao phủ tập giao thức truyền dẫn chuẩn mà
ATS-V theo dõi ở tầng kiến trúc. Họ HTTP phân biệt `Http` (HTTP/1.x) với
`Http2` và `Http3` vì các phép kiểm tra đối chiếu với cấu hình triển khai
khác nhau — `Http2` mang bề mặt Rapid-Reset CVE-2023-44487, `Http3` đưa
vào các cân nhắc về tầng vận chuyển QUIC, còn `Http` (1.x) có hồ sơ vận
hành riêng. Các biến thể `WebSocket`, `Mqtt`, và `Amqp` bao phủ các giao
thức dạng hàng đợi thông điệp hai chiều, nơi ngữ nghĩa hướng truyền thường
là `Bidirectional`.

## 2. Hai khe khai báo — `exposes` và `requires` {#2-the-two-slots-exposes-vs-requires}

`Shape` của một cog mang hai ràng buộc được tác giả viết độc lập nhau:

- **`requires`** giới hạn các quyền năng mà thành phần đòi hỏi. Trình biên
  dịch đối chiếu mức sử dụng được suy luận từ thân hàm với ràng buộc này.
  Một thao tác sử dụng được nhận diện nằm ngoài yêu cầu đã khai báo tường
  minh là một lỗi `AP-001 CapabilityEscalation`.
- **`exposes`** mô tả các quyền năng được cung cấp ra cho các thành phần
  khác để tổ hợp. Nó không cấp thêm quyền cho thân hàm, và riêng phép suy
  luận mức sử dụng trong thân hàm cũng không kiểm chứng bề mặt được cung
  cấp này.

Một trường bị bỏ trống không áp đặt ràng buộc nào lên bề mặt tương ứng. Một
danh sách rỗng tường minh ràng buộc bề mặt đó phải rỗng. Các siêu dữ liệu
như `foundation` hay `lifecycle` không hàm ý `requires: []`. Các khai báo
quyền năng không cài đặt trình cung cấp ngữ cảnh tại thời điểm chạy; đó là
vai trò của `provide` và `using` trong
[hệ thống ngữ cảnh](../../language/context-system.md).

## 3. Bảo toàn quyền năng qua phép tổ hợp {#3-capability-conservation-across-composition}

Phép kiểm tra tổ hợp cấu trúc so sánh các yêu cầu của bên tiêu thụ với
các quyền năng được phơi bày của bên cung cấp. Thao tác này kiểm tra các
giá trị kiến trúc được cung cấp; tự bản thân nó không chứng minh rằng phần
cài đặt thực sự cung ứng các quyền năng đó, rằng trình cung cấp thời điểm
chạy đã được cài đặt, hay việc thay thế một thành phần sẽ bảo toàn hành vi
và quyền sở hữu tài nguyên.

Phép suy luận quyền năng của trình biên dịch lan truyền tách biệt các sự
kiện qua các lời gọi đã phân giải. Việc biến một hàm trợ giúp thành riêng
tư (`private`) không loại bỏ các quyền năng mà nó đòi hỏi. Các lời gọi
chưa phân giải và các hàng mở vẫn hiển thị trong truy vấn, và không thể
suy ra sự vắng mặt của chúng từ một đồ thị chưa hoàn chỉnh. Một khẳng định
chặt chẽ về sự tương ứng với phần cài đặt cũng cần có bằng chứng cho mã
nguồn được chọn, cấu hình và hợp đồng ranh giới.

## 4. Các hàm dựng tiện dụng {#4-ergonomic-constructors}

Trong mã Verum khởi tạo các giá trị `Capability`, `Boundary`, hoặc
`ModuleShape` bằng chương trình (ví dụ: các hàm trợ giúp kiểm toán phía
Verum, bộ dữ liệu kiểm thử, hoặc bộ dựng hình dạng), việc lặp đi lặp lại
`Capability.Network(NetProtocol.Http2, NetDirection.Inbound)` khá dài
dòng. Thư viện chuẩn cung cấp sẵn mười ba **hàm dựng quyền năng tiện
dụng** và hai **hàm dựng `ExpirationPolicy`** trong
[`core.architecture.types`](https://github.com/verum-lang/verum/blob/main/core/architecture/types.vr)
trả về trực tiếp các biến thể `Capability` chuẩn.

:::note{title="Cú pháp thuộc tính và hàm dựng thư viện"}
Trong các thuộc tính `@arch_module(requires: [...], exposes: [...])`, bộ
phân tích cú pháp của nhân (`verum_kernel::arch_parse::parse_capability`)
phân tích trực tiếp **các dạng hàm dựng chuẩn `Capability.<Variant>(...)`**
từ AST. Hãy dùng các hàm dựng chuẩn bên trong chú thích `@arch_module(...)`,
và dùng các hàm `capability_*` trong mã Verum khi khởi tạo giá trị
`Capability` ở cấp thư viện.
:::

### 4.1 Các hàm dựng quyền năng mạng {#4-1-network-capability-builders}

| Hàm dựng | Dạng chuẩn tương đương | Công dụng |
|---|---|---|
| `capability_http_inbound()`       | `Capability.Network(NetProtocol.Http, NetDirection.Inbound)`        | HTTP/1.1 chiều vào (client cũ) |
| `capability_http2_inbound()`      | `Capability.Network(NetProtocol.Http2, NetDirection.Inbound)`       | HTTP/2 chiều vào (trình duyệt + CLI hiện đại) |
| `capability_http3_inbound()`      | `Capability.Network(NetProtocol.Http3, NetDirection.Inbound)`       | HTTP/3 chiều vào (QUIC) |
| `capability_http_outbound()`      | `Capability.Network(NetProtocol.Http, NetDirection.Outbound)`       | HTTP chiều ra (mọi phiên bản, trừu tượng) |
| `capability_grpc_inbound()`       | `Capability.Network(NetProtocol.Grpc, NetDirection.Inbound)`        | Máy chủ gRPC |
| `capability_websocket_inbound()`  | `Capability.Network(NetProtocol.WebSocket, NetDirection.Inbound)`   | Máy chủ WebSocket |

### 4.2 Các hàm dựng quyền năng bền vững hóa {#4-2-persistence-capability-builders}

| Hàm dựng | Dạng chuẩn tương đương | Công dụng |
|---|---|---|
| `capability_persist_database(connection_tag: Text)` | `Capability.Persist(PersistenceMedium.DatabaseMedium(connection_tag))` | Kết nối SQL (ví dụ `"postgres"`, `"mysql/main"`) |
| `capability_persist_disk(path: Text)`               | `Capability.Persist(PersistenceMedium.Disk(path))`                     | URI hệ thống tệp / kho đối tượng (ví dụ `"s3://bucket/prefix/"`) |
| `capability_persist_log(topic: Text)`               | `Capability.Persist(PersistenceMedium.DistributedLog(topic))`          | Chủ đề Kafka / NATS / Redis-Streams |

### 4.3 Các hàm dựng quyền năng sinh tác vụ {#4-3-spawn-capability-builders}

| Hàm dựng | Dạng chuẩn tương đương | Công dụng |
|---|---|---|
| `capability_spawn_structured()`                                  | `Capability.Spawn(TaskLifetime.ScopedToParent)`                  | Sinh tác vụ đồng thời có cấu trúc (mặc định chuẩn) |
| `capability_spawn_detached()`                                    | `Capability.Spawn(TaskLifetime.Detached)`                        | Daemon chạy dài với cơ chế tắt do người vận hành kiểm soát |
| `capability_spawn_deadlined(d: &Duration)`                       | `Capability.Spawn(TaskLifetime.Deadlined(d.as_millis()))`         | Tác vụ nền có thời hạn tường minh |

### 4.4 Các hàm dựng quyền năng giới hạn thời gian {#4-4-time-bound-capability-builders}

| Hàm dựng | Dạng chuẩn tương đương | Công dụng |
|---|---|---|
| `capability_time_bounded(d: &Duration)` | `Capability.TimeBound(expiration_after_duration(d))` | Quyền năng hết hạn sau một khoảng thời lượng có kiểu (phiên làm việc, quyền thuê URL đã ký) |
| `expiration_after_duration(d: &Duration)` | `ExpirationPolicy.AfterDuration(d.as_millis())` | Dạng `ExpirationPolicy` nền để dùng trực tiếp với `Capability.TimeBound(...)` |
| `expiration_at_seconds(unix_seconds: Int)` | `ExpirationPolicy.AtUnixTime(unix_seconds)` | Dạng `ExpirationPolicy` nền cho các thời hạn tuyệt đối |

### 4.5 Khai báo thuộc tính và khởi tạo thư viện {#4-5-attribute-declaration-vs-library-construction}

Một khai báo mô-đun dùng các hàm dựng biến thể **chuẩn** trong
`@arch_module(...)` (được phân tích trực tiếp bởi `arch_parse`):

```verum
@arch_module(
    exposes: [
        Capability.Network(NetProtocol.Http2, NetDirection.Inbound),
        Capability.Network(NetProtocol.Http,  NetDirection.Outbound),
        Capability.Persist(PersistenceMedium.DatabaseMedium("postgres")),
        Capability.Persist(PersistenceMedium.Disk("s3://verum-registry-prod/")),
        Capability.Spawn(TaskLifetime.ScopedToParent),
        Capability.TimeBound(ExpirationPolicy.AfterDuration(3_600_000)),
    ],
)
module verum_registry.root;
```

Khởi tạo chính xác cùng danh sách quyền năng đó trong **mã thư viện Verum**
bằng các hàm dựng tiện dụng từ `core.architecture.types`:

```verum
mount core.architecture.types.{
    Capability,
    capability_http2_inbound,
    capability_http_outbound,
    capability_persist_database,
    capability_persist_disk,
    capability_spawn_structured,
    capability_time_bounded,
};
mount core.time.duration.Duration;

public fn registry_capabilities() -> List<Capability> {
    [
        capability_http2_inbound(),
        capability_http_outbound(),
        capability_persist_database("postgres"),
        capability_persist_disk("s3://verum-registry-prod/"),
        capability_spawn_structured(),
        capability_time_bounded(&Duration.from_hours(1)),
    ]
}
```

Cả hai đều tạo ra chính xác cùng các giá trị biến thể `Capability` chuẩn.
Bộ kiểm thử ghim liên phía ([căn chỉnh liên phía](../cross-side-pin.md),
thông qua `pin_capability_variants_aligned`) ghim chín biến thể
`Capability`, `capability_tag`, và `CapabilitySchema` giữa
`core/architecture/types.vr` và `verum_kernel`; mười ba hàm dựng trợ
giúp `capability_*` và hai hàm dựng trợ giúp `expiration_*` là các hàm
dựng tiện dụng thuần Verum được xây dựng trực tiếp trên các biến thể đó.

### 4.6 Khi nào nên dùng trực tiếp biến thể chuẩn {#4-6-when-to-use-canonical-variants-directly}

Ba tình huống đòi hỏi hoặc ưu tiên dùng trực tiếp các hàm dựng chuẩn:

1. **Thuộc tính `@arch_module(...)`**: bộ phân tích cú pháp thuộc tính của
   nhân khớp trực tiếp các dạng hàm dựng chuẩn `Capability.<Variant>(...)`.
2. **Khớp mẫu (pattern matching)**: thành phần kiểm toán duyệt qua
   `exposes` hoặc `requires` sẽ khớp trên `Capability.Read(...)`,
   `Capability.Network(...)`, v.v.
3. **Các hình dạng ít gặp**: `Capability.Network(NetProtocol.Mqtt,
   NetDirection.Bidirectional)` không có hàm dựng riêng — các hàm dựng
   chuẩn bao phủ toàn bộ không gian `NetProtocol × NetDirection`.

## 5. Suy luận quyền năng dựa trên hàng {#5-row-based-capability-inference}

Trình biên dịch suy luận các quyền năng bắt buộc từ thân hàm thông qua
phân tích bắc cầu dựa trên hàng (`verum_kernel::arch_capability_inference`
và `phase_ats_v`):

- Các lời gọi trực tiếp đến những đường dẫn được đăng ký trong
  `canonical_ontology()` (ví dụ `core.io.fs.read_file`,
  `core.net.tcp.connect`, `core.shell.exec`, `core.security.random.bytes`,
  `core.io.fs.fsync`) tạo ra các nguyên tử quyền năng `computed`.
- Các cạnh lời gọi lan truyền bản tóm tắt theo tính bắc cầu qua các hàm
  trợ giúp cục bộ (bao gồm cả các SCC đệ quy tương hỗ) và các mô-đun đã
  biên dịch trước đó trong phiên làm việc.
- Các lời gọi thông qua tham số giao thức đóng góp cận `@max_shape(...)`
  của giao thức dưới dạng một sự kiện `cited`; các hàm được gọi chưa phân
  giải và các hàng callback mở được hiển thị tường minh thay vì đoán mò.

Khi một mô-đun viết `@arch_module(requires: [...])`, bất kỳ quyền năng suy
luận nào nằm ngoài ghim đó đều kích hoạt `ATS-V-AP-001 CapabilityEscalation`.
Hãy kiểm tra trực tiếp bề mặt suy luận, các ghim đã khai báo, các trường
hợp leo thang quyền, các quyền thừa (dead rights), và các lời gọi chưa
phân giải qua:

```bash
verum arch query --at src/avatar_store.vr --json
```

Xem [kiến trúc ưu tiên suy luận ATS-V-2](../ats-v2-direction.md#what-ships-today)
để biết hợp đồng truy vấn đầy đủ.

## 6. Trường `consumes` {#6-the-consumes-field}

Nằm cạnh `exposes` và `requires` trên `ModuleShape` là trường
`consumes: List<Text>`, khai báo các tài nguyên hữu hạn mà cog tiêu hao
(chẳng hạn như entropy hoặc ngân sách tính toán):

```verum
@arch_module(
    consumes: ["randomness/16384 bytes", "compute/1000000 ops"],
)
module my_app.keygen;
```

Trong khi `requires` liệt kê các quyền năng được phép đối với thân của
cog, `consumes` theo dõi các mục tiêu hao tường minh. Để ngăn chặn việc
chèn chuỗi tự do vào bước hạch toán phía sau (đóng lỗ hổng `AT-5` qua
`kernel_arch_consumes_format_check`), mọi mục PHẢI khớp với văn phạm
chuẩn:

```text
<resource_kind>/<positive_int> <unit>
```

trong đó `<unit>` là một trong `{bytes, ops, ms, ns}`. Các mục sai định
dạng sẽ kích hoạt [`AP-025 DeclarationDrift`](../anti-patterns/articulation.md#ap-025)
ở mức nghiêm trọng `Error`.

| Ví dụ mục khai báo | Ý nghĩa |
|--------------------|---------|
| `"randomness/16384 bytes"` | 16 384 byte tính ngẫu nhiên mật mã |
| `"compute/1000000 ops"` | 1 000 000 phép toán tính toán có giới hạn |
| `"deadline/50 ms"` | 50 mili-giây ngân sách thời hạn |
| `"timer/500 ns"` | 500 nano-giây ngân sách bộ định thời |

## 7. Quyền năng — thuộc tính — ngữ cảnh: tính trực giao {#7-capability-property-context-the-orthogonality}

Một ngộ nhận phổ biến: «quyền năng cũng giống như tác dụng phụ, chỉ là
được viết ra ở tầng kiến trúc». Thực tế không phải vậy. Ba khái niệm này
*trực giao* với nhau và đảm nhận những vai trò khác nhau.

| Trục | Nơi khai báo | Thời điểm kiểm tra | Chi phí |
|------|--------------|--------------------|---------|
| **Quyền năng** | `@arch_module(requires: [...], exposes: [...])` | kiến trúc tại thời điểm biên dịch | 0 ns |
| **Thuộc tính** | `fn f(...) -> T {...}` mang `PropertySet` (`Pure` / `IO` / `Async` / `Fallible` / `Mutates` / …) | kiểu hàm tại thời điểm biên dịch | 0 ns |
| **Ngữ cảnh** | mệnh đề `using [Database, Logger]` trên `fn` | chữ ký DI tại thời điểm biên dịch, tra cứu lúc chạy | ~5–30 ns tra cứu |

Một hàm có thể đồng thời:

- Thuộc về một cog có `requires` cho phép
  `Capability.Network(NetProtocol.Grpc, NetDirection.Outbound)`.
- Mang các thuộc tính tính toán `{Async, Fallible, IO}` (thân hàm thực sự
  thực hiện I/O bất đồng bộ có thể thất bại).
- Đòi hỏi ngữ cảnh `using [Logger, MetricsSink]` (môi trường chạy phải
  cung cấp các trình cung cấp này).

Mỗi trục trong ba trục bao phủ một khía cạnh khác nhau:

- Một hàm có thân thực hiện I/O mạng bên ngoài ghim `requires` đã khai
  báo của cog là một lỗi `ATS-V-AP-001 CapabilityEscalation`.
- Một `pure fn` có thân thực hiện I/O là một lỗi thuộc tính tính toán
  (`E503`, bị bắt bởi kiểm tra kiểu, không phải ATS-V).
- Một hàm `using [Logger]` có vị trí gọi không `provide` một `Logger` là
  một lỗi phân giải ngữ cảnh (`E600`, bị bắt bởi hệ thống ngữ cảnh, không
  phải ATS-V).

Để xem phân tích đầy đủ, hãy tham khảo [Ba trục trực giao](../orthogonality.md).

## 8. Số lượng cấu trúc con {#8-substructural-quantity}

Số lượng sử dụng của một quyền năng — việc một gắn kết (binding) bị xóa
bỏ, dùng đúng một lần, hay dùng tự do — *không* được biểu diễn bên trong
biến thể `Capability`. Verum mang kỷ luật Lý thuyết Kiểu Định lượng (QTT)
trên các gắn kết thông qua `@quantity(0 | 1 | omega)`:

| Số lượng | Ý nghĩa |
|----------|---------|
| `0` | bị xóa (erased) — gắn kết chỉ tồn tại lúc biên dịch / chứng minh, không dùng lúc chạy |
| `1` | tuyến tính — gắn kết phải được sử dụng đúng một lần |
| `omega` | không giới hạn — gắn kết có thể được dùng tự do (mặc định) |

Một *gắn kết* quyền năng kế thừa kỷ luật số lượng từ vị trí gắn kết của
nó. Một quyền năng tuyến tính — thứ chỉ được phép thực thi đúng một lần —
được gắn kết dưới `@quantity(1)` (các vi phạm tương ứng với
`AP-002 CapabilityLeak` và `AP-016 CapabilityDuplication` trong
`verum_kernel::arch_anti_pattern`, được thực thi qua các kiểm thử/bộ
thăm dò của nhân và chưa được nối dây vào `PhaseInputs` hoặc
`verum audit --arch-corpus`). Bản thân *kiểu* `Capability` vẫn gọn nhẹ
(chín biến thể) và ủy thác tính bội cho bề mặt cấu trúc con sẵn có.

## 9. Quyền năng và hệ thống ngữ cảnh — bắc cầu giữa hai cơ chế {#9-capability-and-the-context-system-bridging-the-two}

Hệ thống ngữ cảnh (`using [Database, Logger]`) là cơ chế DI tại thời điểm
chạy của Verum; nguyên thủy quyền năng là cơ chế kiến trúc tại thời điểm
biên dịch của Verum. Chúng phối hợp với nhau một cách bất đối xứng:

```text
context    →  capability  : using [Database, Logger] thúc đẩy việc ghim các tài nguyên đó vào requires
capability ↛  context     : khai báo một quyền năng KHÔNG cài đặt hay hàm ý một trình cung cấp lúc chạy
```

Một cog có các hàm dựa vào `Database` và `Logger` sẽ ghi lại các ghim
kiến trúc tương ứng trong `@arch_module(requires: [...])` — chẳng hạn
`Capability.Read(ResourceTag.Database("main"))` và
`Capability.Read(ResourceTag.Logger)` — trong khi các vị trí gọi cung cấp
phần cài đặt lúc chạy bằng `provide`. Các khai báo quyền năng không bao
giờ tự tổng hợp trình cung cấp lúc chạy, và các khối `provide` lúc chạy
không bao giờ nới rộng ghim `@arch_module(requires: [...])` đã viết của
một cog.

## 10. Các quyền năng tùy chỉnh {#10-custom-capabilities}

Các mã nguồn cần thẻ quyền năng nằm ngoài tám biến thể dựng sẵn sử dụng
`Capability.CustomCapability(Text)` ở phía Verum (và
`Capability.Custom("tag")` bên trong `@arch_module(...)`).

Để đóng véc-tơ tấn công `AT-1` (`kernel_arch_capability_ontology_check`
trong `core.architecture.anti_patterns`), các thẻ quyền năng tùy chỉnh
**không** phải là chuỗi tùy ý không qua kiểm chứng: mọi thẻ tùy chỉnh được
dùng trong khai báo `@arch_module(...)` phải được đăng ký trong bản thể
học quyền năng chuẩn (`core.architecture.capability_ontology.ATS_V_CANONICAL_CAPABILITIES`)
hoặc trong sổ đăng ký mở rộng của kho ngữ liệu. Bảy thẻ tùy chỉnh nền
tảng đã đăng ký gồm:

- `"logger"`, `"metrics"`, `"tracing"` (khả năng quan sát)
- `"config_read"`, `"config_admin"` (cấu hình; `config_admin` đặt
  `transfers_privilege: true`)
- `"supervisor_spawn"` (giám sát đồng thời có cấu trúc)
- `"kernel_intrinsic"` (gọi giải tỏa ở nhân; `transfers_privilege: true`)

Các thẻ tùy chỉnh chưa đăng ký sẽ bị từ chối ở pha ATS-V thay vì lọt qua
âm thầm như những đặc quyền không được kiểm tra.

## 11. Ví dụ minh họa — luồng quyền năng {#11-worked-example-capability-flow}

Xét một ngăn xếp ba cog:

```text
   app.web_handler  ─────► app.avatar_store  ─────►  storage.s3_client
   (Ranh giới HTTP)        (Logic Avatar)            (Lời gọi S3 qua mạng)
```

Các hình dạng kiến trúc tương ứng:

```verum
@arch_module(
    requires: [Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)],
    exposes:  [Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)],
)
module storage.s3_client;

@arch_module(
    requires:      [Capability.Network(NetProtocol.Tcp, NetDirection.Outbound),
                    Capability.Read(ResourceTag.Database("user_avatars")),
                    Capability.Write(ResourceTag.Database("user_avatars"))],
    exposes:       [Capability.Read(ResourceTag.Database("user_avatars")),
                    Capability.Write(ResourceTag.Database("user_avatars"))],
    composes_with: ["storage.s3_client"],
    // LƯU Ý: KHÔNG phơi bày Network — đóng gói s3_client bên trong
)
module app.avatar_store;

@arch_module(
    requires:      [Capability.Read(ResourceTag.Database("user_avatars")),
                    Capability.Write(ResourceTag.Database("user_avatars"))],
    exposes:       [Capability.Network(NetProtocol.Http, NetDirection.Inbound)],
    composes_with: ["app.avatar_store"],
)
module app.web_handler;
```

Những gì các phép kiểm tra kiến trúc xác nhận:

1. `storage.s3_client` ghim TCP chiều ra trong `requires` và cung cấp nó
   trong `exposes`.
2. `app.avatar_store` tổ hợp với `storage.s3_client` (có `exposes` thỏa
   mãn yêu cầu TCP chiều ra) và chỉ phơi bày thao tác đọc/ghi cơ sở dữ
   liệu cho bên gọi phía trên mà không phơi bày lại `Network`.
3. `app.web_handler` tổ hợp với `app.avatar_store` (có `exposes` thỏa
   mãn các yêu cầu cơ sở dữ liệu của `web_handler`) và phơi bày HTTP chiều
   vào.

Kiểm toán viên đọc ba Hình dạng là thấy ngay ý đồ đóng gói quyền năng
xuyên suốt ngăn xếp; `verum arch query` kiểm chứng thân của từng cog đối
chiếu với ghim `requires` đã khai báo của nó.

## 12. Quyền năng và các ranh giới bảo mật {#12-capability-and-security-boundaries}

Các quyền năng ATS-V là một kỷ luật *kiến trúc*, không phải một hộp cát
(sandbox). Chúng cho kiểm toán viên biết *chương trình được phép làm gì*;
tự bản thân chúng không ngăn một cog độc hại chạm tới tầng lời gọi hệ
thống (syscall). Để cô lập hộp cát tại thời điểm chạy, hãy xem
[security/regions](../../stdlib/security/regions.md) và
[security/labels](../../stdlib/security/labels.md), nơi cài đặt cơ chế
kiểm soát luồng nhãn tại thời điểm chạy dưới cùng từ vựng quyền năng.

Các quyền năng kiến trúc và các vùng thời điểm chạy phối hợp với nhau: một
cog khai báo `Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)`
và chạy bên trong một vùng tước bỏ quyền truy cập mạng lúc chạy là hợp
kiểu về mặt kiến trúc, nhưng *sẽ* vấp phải phép kiểm tra lúc chạy. Hai
tầng này là hai cổng chất lượng độc lập.

## 13. Tham chiếu chéo {#13-cross-references}

- [Ba trục trực giao](../orthogonality.md) — Quyền năng / Thuộc tính /
  Ngữ cảnh.
- [Ranh giới](./boundary.md) — thứ đi qua cạnh của cog.
- [Hình dạng](./shape.md) — vật mang tổng hợp.
- [Kiến trúc ưu tiên suy luận ATS-V-2](../ats-v2-direction.md) — suy luận
  quyền năng dựa trên hàng và `verum arch query`.
- [Phản mẫu AP-001 CapabilityEscalation](../anti-patterns/classical.md#ap-001)
- [Phản mẫu AP-022 CapabilityLaundering](../anti-patterns/articulation.md#ap-022)
- [Hệ thống ngữ cảnh](../../language/context-system.md) — cơ chế DI lúc
  chạy phơi bày các phụ thuộc dưới dạng trình cung cấp.
- [Hàm — tính thuần túy và thuộc tính tính toán](../../language/functions.md#purity-and-computational-properties) —
  hệ thống thuộc tính tính toán ở cấp hàm.
- [Quyền năng bảo mật](../../stdlib/security/capabilities.md) — cơ chế
  cưỡng chế luồng nhãn lúc chạy.
