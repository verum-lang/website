---
sidebar_position: 3
title: "Boundary — lưu lượng liên cog định kiểu"
description: "Nguyên thủy Boundary: mọi thông điệp đi qua ranh giới của một cog đều phải tuân theo kỷ luật định kiểu gồm các loại thông điệp, bất biến, mã hóa đường truyền và tầng vật lý."
slug: "/vi/docs/architecture-types/primitives/boundary"
locale: "vi"
canonicalId: "architecture-types/primitives/boundary"
canonicalSha256: "ac4162aa954df659"
---

# Boundary — lưu lượng liên cog định kiểu {#boundary-typed-cross-cog-traffic}

Một **ranh giới** (boundary) trong ATS-V là cạnh biên của một cog: điểm
mà tại đó dữ liệu đi từ bên trong cog ra bên ngoài (hoặc ngược lại).
Bản ghi `Boundary` mô tả *cái gì* đi qua cạnh biên và *theo kỷ luật
nào*. Trong khi [nguyên thủy Capability](./capability.md) trả lời "cog
này được *làm* gì?", nguyên thủy Boundary trả lời "những gì đi qua các
*cạnh biên* của cog, và bằng cách nào?"

Các ranh giới được định kiểu và kiểm tra thông qua dải phản mẫu bản thể
học: [`AP-012 InvariantViolation`](../anti-patterns/articulation.md#ap-012)
(bất biến `preserves` đã khai báo không được tuân thủ),
[`AP-013 DanglingMessageType`](../anti-patterns/articulation.md#ap-013)
(loại thông điệp liên mô-đun chưa được khai báo), và
[`AP-014 UnauthenticatedCrossing`](../anti-patterns/articulation.md#ap-014)
(ranh giới mạng không có `AuthenticatedFirst`).

## 1. Bản ghi Boundary {#1-the-boundary-record}

```verum
public type Boundary is {
    messages_in:        List<MessageType>,
    messages_out:       List<MessageType>,
    capability_handoff: List<Capability>,
    invariants:         List<BoundaryInvariant>,
    wire_encoding:      WireEncoding,
    physical_layer:     BoundaryPhysicalLayer,
};
```

Sáu trường trong `core.architecture.types.Boundary` (phản chiếu
`verum_kernel::arch::Boundary`), mỗi trường mang một khía cạnh khác nhau
của kỷ luật xuyên cạnh biên.

## 2. `MessageType` — những loại thông điệp nào đi qua {#2-messagetype-what-kinds-of-message-cross}

```verum
public type MessageType is
    | TypedMessage(Text, Text)
    | CapabilityTransfer(Text)
    | ControlFrame(Text)
    | RawMessage;
```

Bốn biến thể (được phản chiếu phía nhân thành `Typed { name,
schema_hash }`, `CapabilityTransfer { capability_tag }`,
`Control { kind }`, và `Raw`):

- **`TypedMessage(name, schema_hash)`** — một giá trị có cấu trúc với
  tên và định danh lược đồ ổn định (ví dụ: `("UserCreated",
  "user_v3.proto")`). Trường hợp chuẩn cho các thông điệp ứng dụng.
- **`CapabilityTransfer(capability_tag)`** — một quyền năng được trao
  qua ranh giới. Các quyền năng đi qua ranh giới được theo dõi tách
  biệt với dữ liệu và được đưa ra trong các cuộc kiểm toán kiến trúc.
- **`ControlFrame(kind)`** — các khung cấp giao thức (`ack`, `ping`,
  bắt tay, nhịp tim) mang tín hiệu điều khiển trong giao thức.
- **`RawMessage`** — các byte mờ đục; được dùng cho các giao thức ngoại
  lai mà bộ kiểm chứng không biết lược đồ.

Một `Boundary` liệt kê `RawMessage` trong `messages_in` chấp nhận các
byte mờ đục và từ bỏ kiểm tra lược đồ nghiêm ngặt hơn đối với các
thông điệp đó. Việc gửi hoặc nhận một loại thông điệp chưa khai báo qua
ranh giới sẽ kích hoạt
[`AP-013 DanglingMessageType`](../anti-patterns/articulation.md#ap-013).

## 3. `BoundaryInvariant` — những gì phải được giữ vững qua cạnh biên {#3-boundaryinvariant-what-must-hold-across-the-edge}

```verum
public type BoundaryInvariant is
    | AllOrNothing
    | DeterministicSerialisation
    | AuthenticatedFirst
    | BackpressureHonoured
    | CustomInvariant(Text);
```

Năm bất biến chuẩn:

- **`AllOrNothing`** — nguyên tử: hoặc toàn bộ thông điệp đi qua cạnh
  biên hoặc không có phần nào đi qua. Các lần đọc dở dang thông điệp
  đi vào hoặc ghi dở dang thông điệp đi ra đều vi phạm bất biến này.
- **`DeterministicSerialisation`** — cùng một giá trị luôn tuần tự hóa
  thành cùng một dãy byte ở mọi lần. Các mã hóa không chính tắc (ví
  dụ: thứ tự lặp `Map` không có thứ tự trong tải trọng đã tuần tự hóa)
  vi phạm bất biến này.
- **`AuthenticatedFirst`** — quá trình xác thực hoàn tất trước khi bất
  kỳ byte tải trọng nào được xử lý. Trong bộ kiểm tra phản mẫu của nhân
  (`verum_kernel::arch_anti_pattern`), một ranh giới mạng bỏ qua
  `AuthenticatedFirst` sẽ kích hoạt
  [`AP-014 UnauthenticatedCrossing`](../anti-patterns/articulation.md#ap-014),
  và một mục bất biến không đạt sẽ kích hoạt
  [`AP-012 InvariantViolation`](../anti-patterns/articulation.md#ap-012).
  (Hiện nay, ba kiểm tra ranh giới này — `AP-012`, `AP-013`, `AP-014` —
  được thực thi qua `arch_probe` và các kiểm thử đơn vị của nhân;
  `phase_ats_v` và `verum audit --arch-corpus` chưa điền các đầu vào
  `DiagnosticContext` của chúng từ quá trình duyệt thân hàm.)
- **`BackpressureHonoured`** — các thao tác ghi đi ra tôn trọng tín
  hiệu điều khiển lưu lượng mà không tạo hàng đợi không giới hạn; vi
  phạm điều này kích hoạt `AP-012 InvariantViolation`.
- **`CustomInvariant(name)`** — bất biến có tên đặc thù theo dự án được
  phân giải tại thời điểm kiểm toán.

## 4. `WireEncoding` — cách các byte được bố trí {#4-wireencoding-how-bytes-are-laid-out}

```verum
public type WireEncoding is
    | VerumNative
    | ProtoBuf(Text)
    | JsonEncoding(Text)
    | MsgPack
    | RawBytes;
```

Năm mã hóa (được phản chiếu phía nhân thành `VerumNative`,
`ProtoBuf { schema_path }`, `Json { schema_url }`, `MsgPack`, và
`RawBytes`):

- **`VerumNative`** — mã hóa nhị phân chuẩn của Verum; mặc định cho lưu
  lượng nội bộ Verum.
- **`ProtoBuf(schema_path)`** — Protocol Buffers tham chiếu tới một
  đường dẫn lược đồ `.proto`.
- **`JsonEncoding(schema_url)`** — JSON tham chiếu tới một URL hoặc
  đặc tả JSON Schema.
- **`MsgPack`** — mã hóa MessagePack.
- **`RawBytes`** — các byte mờ đục; bị gắn cờ trừ khi được luận chứng
  tường minh.

Mã hóa đường truyền tương tác với `BoundaryInvariant`: `VerumNative` hỗ
trợ trực tiếp việc tuần tự hóa tất định, trong khi `JsonEncoding` đòi
hỏi một bước chuẩn hóa tường minh (như sắp xếp các khóa) để tuân thủ
`DeterministicSerialisation`.

## 5. `BoundaryPhysicalLayer` — nơi ranh giới tồn tại {#5-boundaryphysicallayer-where-the-boundary-lives}

```verum
public type BoundaryPhysicalLayer is
    | Intracrate
    | Intracess
    | Ipc
    | NetworkLayer;
```

Bốn tầng vật lý (phía nhân đặt tên biến thể thứ tư là
`BoundaryPhysicalLayer::Network`):

- **`Intracrate`** — bên trong một đơn vị biên dịch Verum duy nhất.
  Việc đi qua ranh giới là một lời gọi trực tiếp.
- **`Intracess`** — bên trong một tiến trình hệ điều hành duy nhất,
  giữa các cog hoặc các luồng (ví dụ qua kênh truyền).
- **`Ipc`** — giữa hai tiến trình hệ điều hành trên cùng một máy chủ
  (socket miền Unix, bộ nhớ chia sẻ, hoặc đường ống).
- **`NetworkLayer`** — giữa các máy chủ qua một giao thức mạng (TCP,
  UDP, TLS, QUIC, HTTP, gRPC, WebSocket, MQTT, AMQP). Các ranh giới
  mạng bắt buộc phải có `BoundaryInvariant.AuthenticatedFirst`
  (`AP-014`).

Tầng vật lý ràng buộc những `WireEncoding` và `BoundaryInvariant` nào
là phù hợp. Các ranh giới `Intracrate` thường dùng `VerumNative` và
`AllOrNothing`; các ranh giới `NetworkLayer` đòi hỏi kỷ luật tuần tự
hóa, xác thực và phản áp tường minh.

## 6. Trường `Shape.preserves` {#6-the-shape-preserves-field}

Trong `@arch_module(...)`, một cog khai báo các bất biến ranh giới mà
bề mặt công khai của nó bảo toàn thông qua trường `preserves`:

```verum
@arch_module(
    preserves: [
        BoundaryInvariant.AllOrNothing,
        BoundaryInvariant.AuthenticatedFirst,
        BoundaryInvariant.BackpressureHonoured,
    ],
)
module my_app.api.handler;
```

Trường `preserves` là khẳng định bất biến có thể kiểm tra được mang
trên `ModuleShape` (`Shape.preserves` phía nhân). Các bản ghi `Boundary`
đầy đủ (bao gồm `messages_in`, `messages_out`, `capability_handoff`,
`wire_encoding`, và `physical_layer`) nằm trong
`core.architecture.types.Boundary` và cung cấp dữ liệu cho các kiểm tra
ranh giới `DiagnosticContext` của nhân (`boundary_invariant_status`,
`dangling_message_types`, và `network_boundaries_without_auth`).

## 7. Kiểm tra ranh giới trong thực tế {#7-the-boundary-check-in-action}

Một ví dụ thực hành về hợp đồng `AP-012 InvariantViolation` được thực
thi bởi `verum_kernel::arch_anti_pattern` (lưu ý rằng `phase_ats_v` và
`verum audit --arch-corpus` chưa điền `boundary_invariant_status` từ quá
trình duyệt thân hàm — hiện nay vị từ này được thực thi qua
`arch_probe` và các kiểm thử đơn vị của nhân). Cog khai báo
`AuthenticatedFirst`:

```verum
@arch_module(preserves: [BoundaryInvariant.AuthenticatedFirst])
module my_app.api.handler;

public fn handle_request(req: &Request) -> Response {
    log.info(f"received: {req.body}");           // đọc thân trước khi xác thực
    let auth = req.headers.get("Authorization");
    if !validate_auth(auth) {                    // kiểm tra xác thực SAU khi đọc
        return Response.new(StatusCode.new(401));
    }
    process(req)
}
```

Khi kiểm tra trình xử lý cho thấy có truy cập tải trọng trước khi xác thực:

1. `log.info(f"received: {req.body}")` quan sát `req.body` trước khi
   xác thực hoàn tất.
2. `validate_auth(auth)` chỉ chạy sau đó.

Dạng chẩn đoán (`AP-012 InvariantViolation`, sử dụng `help:` cho biện
pháp khắc phục được gợi ý):

```text
error: [ATS-V ATS-V-AP-012] InvariantViolation (in `my_app.api.handler`): 1 boundary invariant(s) declared but not preserved: api.handler::AuthenticatedFirst
  --> src/handler.vr:8:5
   |
 8 |     log.info(f"received: {req.body}");
   |     ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^ đọc tải trọng đi vào trước validate_auth
   |
note: Khai báo `@arch_module(preserves: [...])` là một khẳng định chịu tải.
help: Hoặc xóa bất biến khỏi `preserves`, hoặc dời bước xác thực lên trước mọi truy cập vào req.body.
```

Mã đã sửa:

```verum
public fn handle_request(req: &Request) -> Response {
    let auth = req.headers.get("Authorization");
    if !validate_auth(auth) {
        return Response.new(StatusCode.new(401));
    }
    log.info(f"received: {req.body}");           // lúc này nằm sau khi xác thực
    process(req)
}
```

## 8. Chuyển giao quyền năng qua ranh giới {#8-capability-transfer-across-the-boundary}

Một quyền năng đi qua ranh giới dưới dạng một giá trị được ghi nhận vào
khe `Boundary.capability_handoff` và ghép cặp với
`MessageType.CapabilityTransfer(tag)`:

```verum
@arch_module(
    preserves: [BoundaryInvariant.AllOrNothing],
    exposes:   [Capability.Read(ResourceTag.Database("user_data"))],
)
module my_app.session_factory;

public fn create_session(user_id: UserId) -> SessionToken {
    SessionToken {
        owner:      user_id,
        capability: Capability.Read(ResourceTag.Database("user_data")),
    }
}
```

Ba phản mẫu phân biệt canh gác các ranh giới và các lượt bàn giao hợp
thành:

- [`AP-013 DanglingMessageType`](../anti-patterns/articulation.md#ap-013)
  kích hoạt khi một thông điệp đi qua ranh giới vắng mặt trong
  `messages_in` / `messages_out`.
- [`AP-018 MissingHandoff`](../anti-patterns/articulation.md#ap-018)
  kích hoạt khi một cog ngang hàng được hợp thành đòi hỏi một quyền năng
  vắng mặt trong `exposes` của bên cung cấp.
- [`AP-022 CapabilityLaundering`](../anti-patterns/articulation.md#ap-022)
  kích hoạt khi một chuỗi hợp thành nhiều bước (`chain_length >= 2`) leo
  thang đặc quyền vượt quá phạm vi đã khai báo của bên gọi.

## 9. Ranh giới liên định dạng {#9-cross-format-boundaries}

Khi hai cog giao tiếp qua các giá trị `WireEncoding` khác nhau (ví dụ
`WireEncoding.VerumNative` bên trong một dịch vụ và
`WireEncoding.ProtoBuf("api_v1.proto")` tại một cạnh biên bên ngoài),
mỗi bên mô hình hóa cạnh biên của mình bằng một bản ghi `Boundary` định
kiểu và đặt phép chuyển đổi trong một mô-đun chuyển dịch ranh giới
tường minh:

```verum
mount core.architecture.types.{
    Boundary,
    BoundaryInvariant,
    BoundaryPhysicalLayer,
    MessageType,
    WireEncoding,
};

public fn external_api_boundary() -> Boundary {
    Boundary {
        messages_in:        [MessageType.TypedMessage("Request", "api_v1.proto")],
        messages_out:       [MessageType.TypedMessage("Response", "api_v1.proto")],
        capability_handoff: [],
        invariants:         [
            BoundaryInvariant.AllOrNothing,
            BoundaryInvariant.AuthenticatedFirst,
        ],
        wire_encoding:      WireEncoding.ProtoBuf("api_v1.proto"),
        physical_layer:     BoundaryPhysicalLayer.NetworkLayer,
    }
}
```

Việc giữ mã hóa đường truyền tường minh trên `Boundary` giúp việc ghim
phiên bản lược đồ và các nghĩa vụ `AuthenticatedFirst` có thể kiểm toán
được mà không cần đưa thêm cú pháp đặc thù.

## 10. Kết xuất ranh giới ở dạng máy đọc được {#10-machine-readable-boundary-rendering}

Giống như mọi nguyên thủy khác, `Boundary` tuần tự hóa gọn gàng phục vụ
các báo cáo và biên niên sử kiểm toán:

```json
{
  "cog": "my_app.api.handler",
  "boundary": {
    "messages_in":  ["TypedMessage(\"Request\", \"http_v1.proto\")"],
    "messages_out": ["TypedMessage(\"Response\", \"http_v1.proto\")"],
    "capability_handoff": [],
    "invariants": ["AllOrNothing", "AuthenticatedFirst"],
    "wire_encoding": "ProtoBuf(\"http_v1.proto\")",
    "physical_layer": "NetworkLayer"
  }
}
```

Đây là kiểu kiến trúc của cạnh biên cog, được biểu diễn ở dạng máy đọc
được.

## 11. Tham chiếu chéo {#11-cross-references}

- [Nguyên thủy Capability](./capability.md) — những gì chảy *qua* khe
  `capability_handoff` của ranh giới.
- [Nguyên thủy Composition](./composition.md) — cách các ranh giới hợp
  thành xuyên qua các cog.
- [Shape](./shape.md) — vật mang tổng hợp (`preserves`).
- [Phản mẫu AP-012 InvariantViolation](../anti-patterns/articulation.md#ap-012).
- [Phản mẫu AP-013 DanglingMessageType](../anti-patterns/articulation.md#ap-013).
- [Phản mẫu AP-014 UnauthenticatedCrossing](../anti-patterns/articulation.md#ap-014).
- [Phản mẫu AP-018 MissingHandoff](../anti-patterns/articulation.md#ap-018).
- [Phản mẫu AP-022 CapabilityLaundering](../anti-patterns/articulation.md#ap-022).
- [Ba trục trực giao](../orthogonality.md) — quyền năng (capability) so
  với thuộc tính (property) so với ngữ cảnh (context).
