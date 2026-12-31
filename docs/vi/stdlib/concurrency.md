---
sidebar_position: 5
title: "Tính đồng thời (concurrency)"
description: "Tiến trình π-calculus và kiểu phiên — các nền tảng hình thức cho tính đồng thời."
status: partial
status_detail: "Các bài kiểm thử tuân thủ trên trình thông dịch đã đạt trên toàn bộ core-tests/concurrency/{process,session}, bao phủ các hạng tử pi-calculus, tên tự do, phép thế tránh bắt giữ biến, tương đương alpha, Clone/Eq, tính đối ngẫu Protocol phiên, tính tương thích và tính bằng nhau cấu trúc. Độ tương đương AOT gốc được theo dõi riêng."
locale: "vi"
canonicalId: "stdlib/concurrency"
canonicalSha256: "f4ba07ebacb86dc8"
slug: "/vi/docs/stdlib/concurrency"
---

# `core.concurrency` — Đại số tiến trình & kiểu phiên {#core-concurrency-process-algebra-session-types}

Các mô hình hình thức cho tính toán đồng thời: **π-calculus** (cho
ngữ nghĩa tiến trình) và **kiểu phiên (session types)** (cho các mô tả
giao thức có cấu trúc). Cả hai mô-đun đều là bản phản chiếu hướng người dùng của
các nhân `verum_types::pi_calculus` và `verum_types::session_types` trong
trình biên dịch, cung cấp cho bạn các kiểu dữ liệu đại số để mô hình hóa và suy luận về
các giao thức đồng thời trực tiếp trong Verum.

| Tệp | Nội dung bên trong |
|---|---|
| `process.vr` | `Process` (π-calculus), các hàm tạo thông minh, `free_names`, `substitute`, `alpha_eq` |
| `session.vr` | `Protocol` (kiểu phiên), các hàm tạo thông minh, `dual`, `compatible`, `protocols_equal` |

Để biết tính đồng thời tại thời điểm chạy (luồng, tác vụ, kênh), xem
[`async`](/vi/docs/stdlib/async) và [`sync`](/vi/docs/stdlib/sync).

## Chọn mô-đun đồng thời {#choosing-a-concurrency-module}

| Mục tiêu | Mô-đun | Thành phần cung cấp |
|---|---|---|
| Khởi chạy tác vụ bất đồng bộ, hủy có cấu trúc, kênh, select | [`core.async`](./async.md) | `Nursery`, `Future`, `Stream`, kênh có giới hạn/không giới hạn, `select` |
| Khóa luồng hệ điều hành, phép toán nguyên tử, rào chắn, nguyên thủy không chờ | [`core.sync`](./sync.md) | `Mutex`, `RwLock`, `AtomicInt`, `Once`, `Barrier`, `Condvar` |
| Mô hình hóa và so sánh các tiến trình đồng thời π-calculus | `core.concurrency.process` | AST `Process`, `free_names`, `substitute` tránh bắt giữ biến, `alpha_eq` |
| Đặc tả và kiểm chứng các giao thức giao tiếp hai bên | `core.concurrency.session` | AST `Protocol` phiên, `dual`, `compatible`, `protocols_equal` cấu trúc |

## Bắt đầu nhanh {#quick-start}

```verum
mount core.concurrency.process.{proc_restrict, proc_send, proc_zero, alpha_eq};
mount core.concurrency.session.{Protocol, send, recv, end, dual, compatible};

fn client_proto() -> Protocol {
    send("Request", recv("Reply", end()))
}

fn main() {
    // 1. Tương đương α trong π-calculus bỏ qua cách đặt tên kênh bị ràng buộc
    let p = proc_restrict("x", proc_send("x", "ping", proc_zero()));
    let q = proc_restrict("y", proc_send("y", "ping", proc_zero()));
    assert(alpha_eq(&p, &q));

    // 2. Tính đối ngẫu kiểu phiên xác minh các giao thức khách/chủ bù trừ nhau
    let server = dual(client_proto());
    assert(compatible(client_proto(), server));
}
```

---

## π-calculus — `process.vr` {#π-calculus-process-vr}

### Đại số hạng tử `Process` {#process-term-algebra}

```verum
public type Process is
    | Zero                                                               // 0 — tiến trình bất động
    | Par       { left: Heap<Process>, right: Heap<Process> }            // P | Q   — song song
    | Restrict  { name: Text, body: Heap<Process> }                      // (νx) P  — giới hạn tên
    | Send      { channel: Text, message: Text, cont: Heap<Process> }    // x⟨y⟩. P — gửi y trên x
    | Recv      { channel: Text, binder: Text, cont: Heap<Process> }     // x(z). P — nhận trên x, gán vào z
    | Replicate { inner: Heap<Process> };                                // !P      — nhân bản vô hạn
```

`Process` triển khai `PartialEq`, `Eq`, `Clone`, `Display` và `Debug`. Lưu ý
rằng `PartialEq` / `Eq` kiểm tra tính bằng nhau **cấu trúc (cú pháp)**:
`(νx) P` và `(νy) P[x:=y]` so sánh là khác nhau dưới toán tử `==`. Hãy dùng `alpha_eq`
cho tương đương α.

### Hàm tạo thông minh {#smart-constructors}

```verum
public fn proc_zero() -> Process;
public fn proc_par(p: Process, q: Process) -> Process;
public fn proc_restrict(name: Text, body: Process) -> Process;
public fn proc_send(channel: Text, message: Text, cont: Process) -> Process;
public fn proc_recv(channel: Text, binder: Text, cont: Process) -> Process;
public fn proc_replicate(inner: Process) -> Process;
```

### Tên tự do, phép thế và tương đương α {#free-names-substitution-and-α-equivalence}

```verum
public fn free_names(p: &Process, out: &mut Set<Text>);
public fn substitute(p: Process, from: Text, to: Text) -> Process; // tránh bắt giữ biến
public fn alpha_eq(p: &Process, q: &Process) -> Bool;              // tương đương α ở mức de Bruijn
```

- `free_names` thu thập mọi tên kênh, thông điệp hoặc đối tượng
  xuất hiện bên ngoài phạm vi của một biến ràng buộc `Restrict` hoặc `Recv` bao quanh.
- `substitute` thay thế các lần xuất hiện tự do của `from` bằng `to`,
  đổi tên α cho bất kỳ biến ràng buộc nào (`Restrict` hoặc `Recv`) mà nếu không làm vậy sẽ
  bắt giữ `to`.
- `alpha_eq` so sánh hai tiến trình sai khác đến phép đổi tên nhất quán các tên bị ràng buộc
  bằng cách duyệt song song cả hai cây với các mức de Bruijn.

```verum
mount core.concurrency.process.{proc_restrict, proc_send, proc_zero, alpha_eq};

let p = proc_restrict("x", proc_send("x", "msg", proc_zero()));
let q = proc_restrict("y", proc_send("y", "msg", proc_zero()));
assert(alpha_eq(&p, &q));
assert(p != q); // Eq cấu trúc so sánh chính xác từng ký tự tên biến ràng buộc
```

### Quy tắc COMM {#comm-rule}

Phép rút gọn đặc trưng của π-calculus:

```
x⟨y⟩. P  |  x(z). Q   →   P  |  Q[y/z]
```

Dịch trực tiếp: `proc_par(proc_send("x", "y", p), proc_recv("x", "z", q))`
rút gọn thành `proc_par(p, substitute(q, "z", "y"))` đối với các tên kênh khớp nhau.

---

## Kiểu phiên — `session.vr` {#session-types-session-vr}

Mô tả các giao thức giao tiếp ở mức kiểu. Kiểu phiên là một
hợp đồng mà một đầu cuối kênh (channel endpoint) hứa hẹn tuân thủ.

### `Protocol` {#protocol}

```verum
public type Protocol is
    | Send   { payload: Text, rest: Heap<Protocol> }          // !T. Rest — gửi T, sau đó Rest
    | Recv   { payload: Text, rest: Heap<Protocol> }          // ?T. Rest — nhận T, sau đó Rest
    | Offer  { left: Heap<Protocol>, right: Heap<Protocol> }  // S₁ ⊕ S₂ — đề xuất lựa chọn
    | Select { left: Heap<Protocol>, right: Heap<Protocol> }  // S₁ & S₂ — đưa ra lựa chọn
    | End;                                                    // kết thúc giao thức
```

`Protocol` triển khai `PartialEq`, `Eq`, `Clone`, `Display` và `Debug`.

### Hàm tạo thông minh {#smart-constructors-1}

```verum
public fn send(payload: Text, rest: Protocol) -> Protocol;
public fn recv(payload: Text, rest: Protocol) -> Protocol;
public fn offer(left: Protocol, right: Protocol) -> Protocol;
public fn select(left: Protocol, right: Protocol) -> Protocol;
public fn end() -> Protocol;
```

### Tính đối ngẫu và tính tương thích {#duality-and-compatibility}

```verum
public fn dual(p: Protocol) -> Protocol;
    // send ↔ recv, offer ↔ select, end ↔ end
public fn compatible(a: Protocol, b: Protocol) -> Bool;
    // tương thích khi và chỉ khi protocols_equal(dual(a), b)
public fn protocols_equal(a: Protocol, b: Protocol) -> Bool;
```

### Ví dụ — giao thức đăng nhập rồi truy vấn {#example-login-then-query-protocol}

```verum
mount core.concurrency.session.{send, recv, offer, select, end, compatible};

// Góc nhìn của máy khách
let client = send("Credentials",
               offer(
                 recv("UserData", end()),         // nhánh thành công
                 recv("ErrorCode", end())));       // nhánh thất bại

// Góc nhìn của máy chủ là dual(client):
let server = recv("Credentials",
               select(
                 send("UserData", end()),
                 send("ErrorCode", end())));

assert(compatible(client, server));
```

Mô-đun `verum_types::session_types` của trình biên dịch sử dụng đại số kiểu phiên này
để phân tích các giao thức kênh — phát hiện tĩnh các tình huống bế tắc (deadlock), quên
bắt tay và không khớp giao thức.

---

## Tại sao các mô hình hình thức lại nằm ở đây {#why-formal-models-live-here}

π-calculus và kiểu phiên là **các nền tảng ngữ nghĩa**, không phải
các thành phần gốc runtime. Chúng được phơi bày dưới dạng các kiểu dữ liệu Verum để bạn có thể:

- **Mô hình hóa** các hệ thống đồng thời một cách ký hiệu trước khi triển khai chúng.
- **Kiểm chứng** rằng một triển khai cụ thể tinh chỉnh đặc tả của nó.
- **Chuyển dịch** giữa các hệ thống sử dụng các phép tính đồng thời khác nhau
  (CSP ↔ π-calculus ↔ actors).
- **Chứng minh các thuộc tính** (không bế tắc, không sử dụng kênh sau khi đóng,
  tính tiến triển) bằng đại số hạng tử và các kỹ thuật song mô phỏng (bisimulation) chuẩn.

## Các mẫu phổ biến {#common-patterns}

### Giao thức máy khách–máy chủ với triển khai hữu hạn {#a-client-server-protocol-with-finite-unfolding}

```verum
mount core.concurrency.session.{Protocol, send, recv, end};

// Tiền tố hữu hạn được triển khai của máy chủ phản hồi (echo): nhận Int, gửi lại Int, lặp lại.
fn echo_protocol() -> Protocol {
    recv("Int", send("Int", recv("Int", send("Int", end()))))
}
```

### Rẽ nhánh: "hoặc thành công hoặc thất bại" {#branching-either-succeed-or-fail}

```verum
mount core.concurrency.session.{Protocol, send, recv, offer, end, dual, compatible};

fn login_client() -> Protocol {
    send("Credentials",
        offer(
            recv("UserData", end()),
            recv("ErrorCode", end()),
        ))
}

let server = dual(login_client());
assert(compatible(login_client(), server));
```

`offer` so với `select`:

- **`offer(a, b)`** (`S₁ ⊕ S₂`) — "đề xuất cho bên kia một lựa chọn; tôi
  xử lý bất kỳ nhánh nào họ chọn" (lựa chọn ngoài).
- **`select(a, b)`** (`S₁ & S₂`) — "tôi chọn nhánh; bên kia
  xử lý bất kỳ nhánh nào tôi chọn" (lựa chọn trong).

`dual` hoán đổi `offer` ↔ `select` và `send` ↔ `recv` để khớp với
sự đảo chiều hướng, và `dual(dual(p)) == p`.

### Kiểm tra tính tuyến tính {#linearity-checking}

Kiểu phiên mã hóa **tính tuyến tính** — mỗi tay cầm (handle) kênh được sử dụng
chính xác một lần cho mỗi bước trước khi chuyển sang giao thức tiếp theo:

- Không sử dụng kênh sau `End`.
- Không bỏ sót kênh chưa sử dụng khi vẫn còn các bước.
- Không gửi đúp hoặc nhận đúp trên một tay cầm ở một bước đơn lẻ.

## Tương tác với runtime {#interaction-with-the-runtime}

Tại thời điểm chạy, mã có kiểu phiên biên dịch thành các thao tác kênh thông thường —
`send`, `recv`, và khớp mẫu trên các thẻ `Select`/`Offer`. Kiểu phiên
bị **xóa bỏ (erased)**; thứ còn lại là một giao thức kênh có định kiểu không tốn
chi phí phụ trội nào ngoài một cặp (`Sender<T>`, `Receiver<T>`) thông thường.

Xem [`stdlib/async`](/vi/docs/stdlib/async) cho tầng runtime, và
[cookbook/channels](/vi/docs/cookbook/channels) cho cách dùng hằng ngày.

## Các dạng mở rộng {#extended-forms}

### Các đồng dư của π-calculus {#π-calculus-congruences}

Quy tắc COMM là phép rút gọn cấu trúc cốt lõi; các đồng dư cấu trúc
chuẩn mở rộng nó:

```
P | 0 ≡ P                                (đồng nhất)
P | Q ≡ Q | P                            (giao hoán)
(P | Q) | R ≡ P | (Q | R)                (kết hợp)
(νx)(P | Q) ≡ (νx)P | Q       nếu x ∉ fv(Q) (mở rộng phạm vi)
(νx)(νy)P ≡ (νy)(νx)P                    (giới hạn giao hoán)
!P ≡ P | !P                              (nhân bản triển khai)
```

Các đồng dư này mang tính định nghĩa. `core.concurrency.process` cung cấp
đại số hạng tử, `free_names`, `substitute` tránh bắt giữ biến và
`alpha_eq`; bạn có thể xây dựng các bộ rút gọn hoặc kiểm tra đồng dư trên nền
các thành phần gốc đó bằng cách khớp mẫu trên `Process`.

### Kiểu phiên nhị phân so với đa bên {#binary-vs-multi-party-session-types}

`core.concurrency.session` mô hình hóa các kiểu phiên **nhị phân** (hai bên),
nơi tính đối ngẫu một bên (`dual`) quyết định tính tương thích. Các giao thức
đa bên (N bên) được xử lý bằng cách chiếu một đặc tả giao thức toàn cục
thành các kiểu phiên cục bộ cho từng vai trò.

## Trạng thái {#status}

| Tệp | Trạng thái | Bộ kiểm thử tuân thủ |
|---|---|---|
| `mod.vr` | **partial** | — (tái xuất tổng hợp) |
| `process.vr` | **partial** | [core-tests/concurrency/process](https://github.com/verum-lang/verum/tree/main/core-tests/concurrency/process) |
| `session.vr` | **partial** | [core-tests/concurrency/session](https://github.com/verum-lang/verum/tree/main/core-tests/concurrency/session) |

## Tham chiếu chéo {#cross-references}

- **[async](/vi/docs/stdlib/async)** — triển khai runtime của
  các kênh (`Sender`/`Receiver`).
- **[sync](/vi/docs/stdlib/sync)** — các thành phần gốc đồng bộ hóa
  mức thấp hơn.
- **[logic](/vi/docs/stdlib/logic)** — logic tuyến tính, siêu lý thuyết
  làm nền tảng cho kiểu phiên (kiểu phiên tương ứng với các mệnh đề
  logic tuyến tính theo tương ứng Curry–Howard).
- **[control](/vi/docs/stdlib/control)** — phần tiếp tục có giới hạn; có thể
  dùng để mã hóa các giao thức phiên.
- **[cookbook/channels](/vi/docs/cookbook/channels)** — cách sử dụng kênh
  hằng ngày.
- **[language/async-concurrency](/vi/docs/language/async-concurrency)** —
  giao diện runtime.
