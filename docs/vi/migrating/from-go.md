---
sidebar_position: 3
title: "Từ Go"
description: "Dành cho lập trình viên Go — ánh xạ các mẫu ngôn ngữ sang Verum."
locale: "vi"
canonicalId: "migrating/from-go"
canonicalSha256: "db85ac330a147445"
slug: "/vi/docs/migrating/from-go"
---

# Chuyển đổi từ Go {#migrating-from-go}

Go và Verum chia sẻ cùng tư duy ưu tiên lõi ngôn ngữ gọn nhẹ và các phụ thuộc tường minh.
Verum tiến xa hơn trên trục hệ thống kiểu (generic là công dân hạng nhất,
kiểu tổng là kiểu thực thụ, lỗi là giá trị nhưng chặt chẽ hơn).

:::tip{title="5 lỗi trình biên dịch đầu tiên lập trình viên Go hay gặp"}
1. **Literal chuỗi so với `&Text` (`E400`):** `"hello"` có kiểu `Text`; hãy truyền `&"hello"` khi hàm kỳ vọng `&Text`.
2. **Không có giá trị 0 ngầm định hay `nil`:** khởi tạo tường minh mọi trường bản ghi và mô hình hóa giá trị vắng mặt bằng `Maybe<T>` (`Maybe.Some(v)` / `Maybe.None`).
3. **Từ khóa ngắn bị đặt trước (`E071`):** các tên như `view`, `checked`, `is` và `match` không thể dùng làm tên biến cục bộ.
4. **Chữ ký lỗi & phụ thuộc tường minh:** lan truyền lỗi bằng `?` trên `Result<T, E>` và khai báo phụ thuộc thời điểm chạy qua `using [Logger, Database]` thay cho biến toàn cục ẩn.
5. **Kiểm thử & kiểm chứng:** đặt các hàm `@test` trong `tests/*.vr` (`verum test`), và chạy `verum verify` để chứng minh các mệnh đề tinh chỉnh và hợp đồng.
:::

## Bắt đầu nhanh {#quick-start}

Chạy ví dụ này để so sánh kiểu tổng (sum types), `Result<T, E>` và `match` vét cạn của Verum với kiểu trả về `(T, error)` trong Go:

```verum
/// Sum types, `Result`, and pattern matching replacing Go's `(T, error)` pairs and sentinel errors.
type ParseErr is Empty | OutOfRange(Int);

fn validate_port(port: Int) -> Result<Int, ParseErr> {
    if port == 0 {
        return Result.Err(ParseErr.Empty);
    }
    if port < 1 || port > 65535 {
        return Result.Err(ParseErr.OutOfRange(port));
    }
    Result.Ok(port)
}

fn main() {
    let ok = validate_port(8080);
    let bad = validate_port(70000);
    assert(bad is Result.Err(ParseErr.OutOfRange(70000)));
    match ok {
        Result.Ok(port) => {
            assert_eq(port, 8080);
            print(f"validated port={port}");
        }
        Result.Err(_) => panic("unexpected error"),
    }
}
```

## Tra cứu nhanh {#quick-reference}

| Go | Verum |
|---|---|
| `type Foo struct { X int }` | `type Foo is { x: Int };` |
| `type Foo interface { Bar() }` | `type Foo is protocol { fn bar(&self); };` |
| `type MyInt int` (kiểu đặt tên) | `type MyInt is (Int);` (newtype) |
| `[]T`, slice | `List<T>` — động; `&[T]` lát cắt mượn (borrowed slice) |
| `[N]T`, mảng | `[T; N]` |
| `map[K]V` | `Map<K, V>` |
| `chan T` (có bộ đệm) | `let (tx, rx) = bounded<T>(N)` |
| `chan T` (không bộ đệm) | gần nhất là `bounded<T>(1)` — dung lượng phải dương |
| `go f()` | `spawn f()` |
| `select { case ... }` | `select { v = arm.await => ... }` (biểu thức từ khóa) |
| `sync.Mutex`, `sync.RWMutex` | `Mutex<T>`, `RwLock<T>` |
| `sync.WaitGroup` | `WaitGroup` |
| `sync.Once` | `Once`, `OnceLock<T>` |
| `ctx.Done()` | hủy tác vụ thông qua `nursery` |
| `defer` | `defer` (tương tự); + `errdefer` để dọn dẹp chỉ khi có lỗi |
| `panic` / `recover` | `panic` / khối `recover` bên trong `try` |
| `func f() (int, error)` | `fn f() -> Result<Int, Error>` |
| `if err != nil { return err }` | toán tử `?` |
| `errors.Is` / `errors.As` | khớp mẫu (pattern matching) trên kiểu tổng lỗi |
| `fmt.Printf("x=%d", x)` | `print(f"x={x}")` |
| `fmt.Sprintf(...)` | literal định dạng `f"..."` |
| `import "foo/bar"` | `mount foo.bar` |
| `package foo` | đường dẫn mô-đun xác định theo cấu trúc thư mục |
| `unsafe.Pointer` | `&unsafe T` hoặc `*const Byte` |

---

## Struct và interface {#structs-interfaces}

```go
// Go
type User struct {
    ID    int
    Name  string
    Email string
}

type Stringer interface {
    String() string
}

func (u User) String() string {
    return fmt.Sprintf("User(%d, %s)", u.ID, u.Name)
}
```

```verum
// Verum
type User is { id: Int, name: Text, email: Text };

type Stringer is protocol { fn to_string(&self) -> Text; };

implement Stringer for User {
    fn to_string(&self) -> Text {
        f"User({self.id}, {self.name})"
    }
}
```

**`implement` tường minh** — Verum không tự động thỏa mãn giao thức theo
tập hợp phương thức (duck typing). Điều này giúp phát hiện lỗi gõ nhầm, thể hiện rõ ý định và làm cho
công cụ phân tích nhanh hơn đáng kể.

---

## Kiểu tổng (thứ mà Go còn thiếu) {#sum-types-the-thing-go-lacks}

Trong Go, tagged union được mô phỏng bằng interface hoặc payload `interface{}`.
Trong Verum, chúng là công dân hạng nhất:

```verum
type Shape is
    | Circle { radius: Float }
    | Rectangle { w: Float, h: Float };

fn area(s: Shape) -> Float {
    match s {
        Shape.Circle { radius }     => 3.14 * radius * radius,
        Shape.Rectangle { w, h }    => w * h,
    }
}
```

Phép khớp `match` có tính **đầy đủ (exhaustive)** — trình biên dịch sẽ từ chối các `match` không bao phủ hết mọi biến thể.

---

## Goroutine → tác vụ {#goroutines-tasks}

```go
go func() { work() }()
```

```verum
spawn async { work() };
```

`spawn` trả về một `JoinHandle<T>` (tương tự kênh Go có bộ đệm 1
giá trị) mà bạn có thể `.await` — thu hồi cả giá trị trả về lẫn thông tin panic.

### Đồng thời có cấu trúc {#structured-concurrency}

Đây là nâng cấp lớn nhất. `go f()` của Go có ngữ nghĩa
«bắn và quên» (fire-and-forget); còn `nursery` của Verum giới hạn vòng đời tác vụ theo phạm vi:

```verum
async fn do_all(items: &List<T>) -> List<U> {
    nursery {
        let handles = items.iter()
            .map(|x| spawn process(x.clone()))
            .collect();
        join_all(handles).await
    }
    // ^ được đảm bảo: mọi tác vụ đã spawn đều đã hoàn tất tại điểm này.
}
```

Không cần «luồn context thủ công» — việc hủy tác vụ tự động lan truyền qua phạm vi của `nursery`.

---

## Kênh (Channel) {#channels}

```go
ch := make(chan int, 10)
go func() { ch <- 42 }()
val := <-ch
```

```verum
let (tx, mut rx) = bounded<Int>(10);
spawn { tx.send(42).unwrap(); };
let val = rx.recv().unwrap();
```

Khác với Go, dạng chặn (blocking) và dạng tạm dừng (suspending) là CÁC PHƯƠNG THỨC KHÁC NHAU —
không có gì là bất đồng bộ ngầm định. `send` / `recv` chặn luồng theo cách một
thao tác kênh Go chặn một goroutine; thay vào đó, `send_async(v).await` và
`recv_fut().await` là các dạng nhường quyền thực thi cho bộ điều phối (executor):

```verum
spawn async move { tx.send_async(42).await.unwrap(); };
let val = rx.recv_fut().await.unwrap();
```

Các hàm khởi tạo:

- MPSC — `bounded<T>(N)` có giới hạn, `channel<T>()` không giới hạn. Cả hai đều trả
  về `(Sender<T>, Receiver<T>)`; `bounded_channel` và
  `unbounded_channel` là các bí danh.
- Fan-out — `broadcast_channel<T>(N)` trả về
  `(BroadcastSender<T>, BroadcastReceiver<T>)`; `tx.subscribe()` tạo
  thêm các receiver mới.
- Dùng một lần — `oneshot<T>()` trả về
  `(OneshotSender<T>, OneshotReceiver<T>)`.

### `select` {#select}

```go
select {
case v := <-ch1: handle(v)
case v := <-ch2: handle(v)
case <-time.After(5 * time.Second): timeout()
}
```

```verum
select {
    v = rx1.recv_fut().await => handle(v),
    v = rx2.recv_fut().await => handle(v),
    _ = sleep(5.secs()).await => timeout(),
}
```

---

## Lỗi là giá trị {#errors-are-values}

Không còn `err != nil`. Sử dụng `Result<T, E>`:

```go
// Go
file, err := os.Open(path)
if err != nil {
    return err
}
defer file.Close()
```

```verum
// Verum
let file = File.open(path)?;
// file tự động bị hủy (và đóng tệp) khi ra khỏi phạm vi.
```

Toán tử `?` đảm nhận phần lan truyền lỗi. Để dọn dẹp tài nguyên mà không cần chạy riêng khi gặp lỗi: dùng `defer`. Dọn dẹp chỉ khi có lỗi: dùng `errdefer`.

---

## Kiểu lỗi {#error-types}

```go
// Go: kiểm tra theo kiểu chuỗi hoặc type switch
if errors.Is(err, ErrNotFound) { ... }
```

```verum
// Verum: khớp mẫu trên kiểu tổng lỗi
match result {
    Result.Err(Error.NotFound(path))   => handle_not_found(path),
    Result.Err(Error.PermissionDenied) => handle_denied(),
    Result.Err(e)                      => handle_other(e),
    Result.Ok(value)                   => use_value(value),
}
```

---

## Generic {#generics}

Generic trong Go (1.18+) khá gần với Verum. Các điểm khác biệt:

- Cú pháp ràng buộc: `T Comparable` → `T: Eq + Ord`.
- Ràng buộc phủ định: `T: Send + !Sync` — không có tương đương trong Go.
- Bậc cao (Higher-kinded): `<F<_>: Functor>` — không có tương đương trong Go.
- Kiểu liên kết (Associated type): công dân hạng nhất trong Verum.

---

## Gói (Package) {#packages}

| Go | Verum |
|---|---|
| `package foo` | Ngầm định — xác định theo thư mục |
| `import "foo/bar"` | `mount foo.bar` |
| các hàm `init()` | Hàm khởi tạo tường minh gọi từ `main()` (hoặc `OnceLock<T>` khởi tạo lười) |
| `go.mod` | `Verum.toml` (cũng chấp nhận `verum.toml`) |
| `go.sum` | `Verum.lock` |
| `go mod tidy` | `verum deps` / phân giải tệp khóa khi chạy `verum build` |
| `go get example.com/pkg` | `verum deps add pkg` |
| `go test` | `verum test` |
| `go build` | `verum build` |

Các cog (gói của Verum) tuân theo quy tắc mồ côi (orphan rule): một phần triển khai
nên nằm trong cog định nghĩa giao thức hoặc
kiểu được triển khai. Dùng kiểu bọc newtype để kết nối xuyên cog. Các phần triển khai chồng chéo
không có `@specialize` sẽ bị từ chối với lỗi `error<E405>`
theo chế độ nhất quán `strict` mặc định; các phần triển khai mồ côi không chồng chéo
hiện phát cảnh báo `[coherence]`.

---

## Không có `nil` {#no-nil}

`nil` không tồn tại. Dùng `Maybe<T>` cho các giá trị tùy chọn:

```verum
type User is { id: Int, name: Text, manager: Maybe<Heap<User>> };

match user.manager {
    Maybe.Some(m) => print(f"manager: {m.name}"),
    Maybe.None    => print("top-level"),
}
```

Không có lỗi giải tham chiếu con trỏ `nil` ngay từ thiết kế.

---

## Hiệu năng {#performance}

- **Tham chiếu CBGR (ngân sách thiết kế < 15 ns, thường ở mức vài nano-giây thấp mỗi lần kiểm tra)** có chi phí xấp xỉ
  một lần kiểm tra biên mảng trong Go — rẻ hơn nhiều so với việc tăng bộ đếm tham chiếu.
  Phân tích thoát (escape analysis) loại bỏ hoàn toàn bước kiểm tra cho những tham chiếu
  có thể nâng cấp lên `&checked T`.
- **Tệp nhị phân gốc qua LLVM** với tối ưu hóa mạnh mẽ — hướng tới
  ngang bằng tốc độ C bản địa.
- **Không có GC.** Quản lý bộ nhớ qua RAII + CBGR (tham chiếu thế hệ dựa trên quyền năng). Không có khoảng dừng GC.
- **`Mutex<T>` dựa trên hệ điều hành (futex)**: `core.sync.mutex.Mutex<T>` chặn
  luồng OS khi có tranh chấp, với chi phí cực thấp khi không tranh chấp và không
  lặp bận (busy-spinning). Tránh giữ khóa bảo vệ `Mutex<T>` qua các điểm `.await`;
  hãy dùng kênh bất đồng bộ (`bounded<T>` / `channel<T>`) để
  điều phối tác vụ không chặn.

---

## Công cụ {#tooling}

| Go | Verum |
|---|---|
| `go test ./...` | `verum test` |
| `go build -race` | Ngăn ngừa race dữ liệu tĩnh qua CBGR, tính độc quyền của `&mut` và `Send`/`Sync` (`verum check` / `verum build`) |
| `go fmt` | `verum fmt` |
| `go vet` | `verum lint` |
| `golangci-lint` | `verum lint` (bộ công cụ linter) |
| `godoc -http` | `verum doc --open` |
| `pprof` | `verum profile` (đo thời gian các pha biên dịch và mô hình chi phí CBGR tĩnh) |
| `go test -bench` | `verum bench` |
| `testing/quick`, `gopter` | `@property` (tích hợp sẵn) |
| `go test -coverprofile=cover.out` | `verum test --coverage` (gắn bộ đếm hàm; xuất ra tệp chưa được cài đặt) |
| `delve` (trình gỡ lỗi) | `verum dap` (máy chủ DAP) |

---

## Kiểm thử {#testing}

Các thành phần kiểm thử gốc của Verum nằm ở các thuộc tính (attribute), không phải quy ước
đặt tên:

```go
// Go
package mypkg

import "testing"

func TestAddCommutes(t *testing.T) {
    if 1+2 != 2+1 { t.Errorf("not commutative") }
}

func BenchmarkParse(b *testing.B) {
    for i := 0; i < b.N; i++ { Parse("foo") }
}
```

```verum
// Verum
@test
fn add_commutes() {
    assert_eq(1 + 2, 2 + 1);
}

@bench
fn parse_short() {
    let mut n: Int = 0;
    while n < 10_000 {
        let _ = parse(&"foo");
        n = n + 1;
    }
}
```

Kiểm thử tính chất (property test) là công dân hạng nhất — không cần mã mẫu `testing/quick`, không cần
import `gopter`:

```verum
@property
fn add_commutes(a: Int, b: Int) {
    assert_eq(a + b, b + a);
}
```

Những điểm khác biệt đáng chú ý:

- **Không có tham số `t *testing.T`** — các khẳng định sẽ panic, trình chạy kiểm thử
  sẽ bắt panic đó. Mô hình theo dạng libtest chứ không theo dạng `testing.T`.
- **`@test_case(args…)` thay cho vòng lặp hướng bảng (table-driven)** — mỗi dòng
  trở thành một mục kiểm thử riêng (`name[0]`, `name[1]`, …) để khi thất bại sẽ
  chỉ chính xác vào trường hợp đó.
- **Các bài kiểm thử đặt trong `tests/`**, không đặt cạnh mã nguồn sản phẩm với hậu tố
  `_test.go`.
- **Đầu ra cho CI**: `verum test --format junit | tap | sarif | json`
  được tích hợp sẵn. Không cần bộ chuyển đổi kiểu `gotestsum`.

Tài liệu tham chiếu đầy đủ tại **[Công cụ → Kiểm thử](/vi/docs/tooling/testing)**;
bài hướng dẫn thực hành tại **[Hướng dẫn → Thực hành kiểm thử](/vi/docs/tutorials/testing-walkthrough)**
mô phỏng đúng chu trình hướng kiểm thử mà lập trình viên Go quen thuộc.

---

## Những bỡ ngỡ thường gặp ban đầu {#common-first-pain-points}

1. **«Tại sao lại dùng giao thức thay vì duck typing?»** — các khối `implement` tường minh
   làm rõ ý định và bắt sớm lỗi gõ nhầm.
2. **«`context.Context` ở đâu?»** — hãy dùng hệ thống ngữ cảnh của Verum:
   `using [Logger, Database, Clock]` trong chữ ký hàm, `provide` tại
   nơi gọi. Không phải truyền tham số thủ công qua từng tầng.
3. **«`error` làm giá trị trả về thứ hai đâu rồi?»** — `Result<T, E>`
   là một giá trị trả về duy nhất; `?` xử lý phần truyền lỗi.
4. **«Tại sao `Sender<T>` có thể nhân bản (clone)?»** — Kênh trong Verum là MPSC
   (đa nhà sản xuất, đơn người tiêu dùng); hãy clone sender và giữ lại
   receiver. Kênh của Go mặc định là MPMC (một sự đánh đổi khác).

---

## Xem thêm {#see-also}

- **[Dạo quanh ngôn ngữ](/vi/docs/getting-started/tour)**
- **[Kiểu tinh chỉnh](/vi/docs/language/refinement-types)** — những kiểu giúp
  mô hình hóa miền nghiệp vụ thay cho bạn.
- **[Đồng thời có cấu trúc](/vi/docs/language/async-concurrency#nursery-structured-concurrency)**
  — phần mà Go đang bổ sung qua các đề xuất thử nghiệm; Verum đã có sẵn ngay bây giờ.
