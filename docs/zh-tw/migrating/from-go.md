---
sidebar_position: 3
title: "從 Go 遷移"
description: "寫給 Go 開發者的指南 —— 將 Go 慣用語法對應至 Verum。"
locale: "zh-tw"
canonicalId: "migrating/from-go"
canonicalSha256: "db85ac330a147445"
slug: "/zh-tw/docs/migrating/from-go"
---

# 從 Go 遷移 {#migrating-from-go}

Go 與 Verum 同樣偏愛精簡的核心與明確的相依性。
Verum 在型別系統的維度上走得更遠（泛型是一等公民、和型別是貨真價實的語言特性、錯誤也是數值但更具表達力）。

:::tip{title="Go 開發者最常碰到的前 5 個編譯器錯誤"}
1. **字串字面值與 `&Text`（`E400`）：** `"hello"` 的型別是 `Text`；當函式預期 `&Text` 時，請傳入 `&"hello"`。
2. **沒有隱式零值或 `nil`：** 必須明確初始化記錄中的每個欄位，並使用 `Maybe<T>`（`Maybe.Some(v)` / `Maybe.None`）來表示可能缺席的值。
3. **保留短詞（`E071`）：** 諸如 `view`、`checked`、`is` 與 `match` 等名稱不能作為區域變數識別字使用。
4. **明確的錯誤與相依性簽章：** 在 `Result<T, E>` 上使用 `?` 傳播錯誤，並透過 `using [Logger, Database]` 宣告執行期相依性，而非依賴隱藏的全域狀態。
5. **測試與驗證：** 將 `@test` 函式置於 `tests/*.vr`（執行 `verum test`），並執行 `verum verify` 來證明精化型別與契約子句。
:::

## 快速入門 {#quick-start}

執行此範例，比較 Verum 的和型別、`Result<T, E>` 與窮盡式 `match`，以及 Go 的 `(T, error)` 回傳值寫法：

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

## 快速參考 {#quick-reference}

| Go | Verum |
|---|---|
| `type Foo struct { X int }` | `type Foo is { x: Int };` |
| `type Foo interface { Bar() }` | `type Foo is protocol { fn bar(&self); };` |
| `type MyInt int`（具名型別） | `type MyInt is (Int);`（newtype） |
| `[]T`，切片 | `List<T>` —— 動態；`&[T]` 借用切片 |
| `[N]T`，陣列 | `[T; N]` |
| `map[K]V` | `Map<K, V>` |
| `chan T`（有緩衝） | `let (tx, rx) = bounded<T>(N)` |
| `chan T`（無緩衝） | 最接近的是 `bounded<T>(1)` —— 容量必須為正數 |
| `go f()` | `spawn f()` |
| `select { case ... }` | `select { v = arm.await => ... }`（關鍵字運算式） |
| `sync.Mutex`, `sync.RWMutex` | `Mutex<T>`, `RwLock<T>` |
| `sync.WaitGroup` | `WaitGroup` |
| `sync.Once` | `Once`, `OnceLock<T>` |
| `ctx.Done()` | 透過 `nursery` 取消任務 |
| `defer` | `defer`（相同）；另提供 `errdefer` 專用於錯誤時的清理 |
| `panic` / `recover` | `try` 內的 `panic` / `recover` 區塊 |
| `func f() (int, error)` | `fn f() -> Result<Int, Error>` |
| `if err != nil { return err }` | `?` 運算子 |
| `errors.Is` / `errors.As` | 對錯誤和型別進行模式比對 |
| `fmt.Printf("x=%d", x)` | `print(f"x={x}")` |
| `fmt.Sprintf(...)` | `f"..."` 格式化字面值 |
| `import "foo/bar"` | `mount foo.bar` |
| `package foo` | 由目錄結構決定的模組路徑 |
| `unsafe.Pointer` | `&unsafe T` 或 `*const Byte` |

---

## 結構與介面 {#structs-interfaces}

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

**明確的 `implement`** —— Verum 不會依據方法集形狀自動滿足介面。這能及早捕捉拼字錯誤、明確記錄設計意圖，並讓開發工具的速度大幅提升。

---

## 和型別（Go 所缺乏的特性） {#sum-types-the-thing-go-lacks}

在 Go 中，帶標籤的聯集通常是透過介面或 `interface{}` 酬載來模擬的。在 Verum 中，和型別是一等公民：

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

比對具有**窮舉性（exhaustive）** —— 編譯器會拒絕未窮舉所有情況的 `match`。

---

## Goroutine → 任務 {#goroutines-tasks}

```go
go func() { work() }()
```

```verum
spawn async { work() };
```

`spawn` 會傳回一個 `JoinHandle<T>`（類似容量為 1 的有緩衝 Go 通道），您可以對它呼叫 `.await` —— 同時取回結果值與 panic 資訊。

### 結構化並行 {#structured-concurrency}

這是最大幅度的升級。Go 的 `go f()` 採用的是「射後不理（fire-and-forget）」語意；Verum 的 `nursery` 則會界定任務的生命週期範圍：

```verum
async fn do_all(items: &List<T>) -> List<U> {
    nursery {
        let handles = items.iter()
            .map(|x| spawn process(x.clone()))
            .collect();
        join_all(handles).await
    }
    // ^ 保證：所有衍生的任務在此處皆已完成。
}
```

無需繁瑣的「context 傳遞（context plumbing）」—— 取消訊號會自動透過 nursery 作用域向下傳播。

---

## 通道 {#channels}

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

與 Go 不同的是，阻塞形式與暫停形式是**不同的方法** —— 沒有任何操作會隱式成為非同步。`send` / `recv` 會像 Go 通道操作阻塞 goroutine 一樣阻塞執行緒；相對地，`send_async(v).await` 與 `recv_fut().await` 則是會將控制權交還給執行器（executor）的形式：

```verum
spawn async move { tx.send_async(42).await.unwrap(); };
let val = rx.recv_fut().await.unwrap();
```

建構函式如下：

- MPSC —— `bounded<T>(N)` 為有界通道，`channel<T>()` 為無界通道。兩者皆傳回 `(Sender<T>, Receiver<T>)`；`bounded_channel` 與 `unbounded_channel` 為其別名。
- 扇出（Fan-out）—— `broadcast_channel<T>(N)` 提供 `(BroadcastSender<T>, BroadcastReceiver<T>)`；`tx.subscribe()` 可分發更多接收端。
- 單次使用（Single-use）—— `oneshot<T>()` 提供 `(OneshotSender<T>, OneshotReceiver<T>)`。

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

## 錯誤即數值 {#errors-are-values}

不再有 `err != nil`。請使用 `Result<T, E>`：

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
// file 會在作用域結束時自動 drop（進而關閉檔案）。
```

`?` 會處理錯誤傳播。針對不應在發生錯誤時執行的資源清理：使用 `defer`。僅在發生錯誤時執行的清理：使用 `errdefer`。

---

## 錯誤型別 {#error-types}

```go
// Go：字串型別或型別切換（type switch）
if errors.Is(err, ErrNotFound) { ... }
```

```verum
// Verum：對錯誤和型別進行模式比對
match result {
    Result.Err(Error.NotFound(path))   => handle_not_found(path),
    Result.Err(Error.PermissionDenied) => handle_denied(),
    Result.Err(e)                      => handle_other(e),
    Result.Ok(value)                   => use_value(value),
}
```

---

## 泛型 {#generics}

Go 的泛型（1.18+）與 Verum 相當接近。差異如下：

- 約束語法：`T Comparable` → `T: Eq + Ord`。
- 負向約束：`T: Send + !Sync` —— Go 無對應功能。
- 高階型別（Higher-kinded）：`<F<_>: Functor>` —— Go 無對應功能。
- 關聯型別：在 Verum 中為一等公民。

---

## 套件 {#packages}

| Go | Verum |
|---|---|
| `package foo` | 隱式 —— 由目錄決定 |
| `import "foo/bar"` | `mount foo.bar` |
| `init()` 函式 | 從 `main()` 明確呼叫的初始化函式（或延遲初始化的 `OnceLock<T>`） |
| `go.mod` | `Verum.toml`（亦接受 `verum.toml`） |
| `go.sum` | `Verum.lock` |
| `go mod tidy` | `verum deps` / 於 `verum build` 時進行鎖定檔解析 |
| `go get example.com/pkg` | `verum deps add pkg` |
| `go test` | `verum test` |
| `go build` | `verum build` |

Cog（Verum 的套件）遵循孤兒規則（orphan rule）：實作應位於定義該協定或定義該實作型別的 cog 中。跨 cog 橋接時請使用 newtype 包裝器。在預設的 `strict` 一致性（coherence）模式下，未使用 `@specialize` 的重疊實作會被拒絕並回報 `error<E405>`；非重疊的孤兒實作目前則會發出 `[coherence]` 警告。

---

## 沒有 `nil` {#no-nil}

`nil` 並不存在。請使用 `Maybe<T>` 表示可選值：

```verum
type User is { id: Int, name: Text, manager: Maybe<Heap<User>> };

match user.manager {
    Maybe.Some(m) => print(f"manager: {m.name}"),
    Maybe.None    => print("top-level"),
}
```

從語言設計上根本杜絕 `nil` 指標解參考錯誤。

---

## 效能 {#performance}

- **CBGR（基於權能與世代的參考）（< 15 ns 設計預算，每次檢查通常僅需低個位數奈秒）**，大約相當於 Go 一次邊界檢查的成本 —— 遠低於參考計數遞增的開銷。對於可升級為 `&checked T` 的參考，逃逸分析會完全消除這項檢查。
- **透過 LLVM 產生原生二進位檔**並搭配積極的最佳化 —— 以原生 C 同等效能為目標。
- **無 GC。** 記憶體管理透過 RAII + CBGR 完成，沒有 GC 暫停（pause）。
- **`Mutex<T>` 由作業系統支援（futex）**：`core.sync.mutex.Mutex<T>` 在競爭時會阻塞 OS 執行緒，在無競爭時開銷極低且不會忙碌自旋（busy-spinning）。請避免跨越 `.await` 點持有 `Mutex<T>` 的 guard；非阻塞的任務協調請使用非同步通道（`bounded<T>` / `channel<T>`）。

---

## 工具鏈 {#tooling}

| Go | Verum |
|---|---|
| `go test ./...` | `verum test` |
| `go build -race` | 透過 CBGR、`&mut` 獨占性及 `Send`/`Sync` 進行靜態資料競爭防護（`verum check` / `verum build`） |
| `go fmt` | `verum fmt` |
| `go vet` | `verum lint` |
| `golangci-lint` | `verum lint`（linter 套件） |
| `godoc -http` | `verum doc --open` |
| `pprof` | `verum profile`（編譯器階段計時與靜態 CBGR 成本模型） |
| `go test -bench` | `verum bench` |
| `testing/quick`, `gopter` | `@property`（內建） |
| `go test -coverprofile=cover.out` | `verum test --coverage`（插入函式計數器；檔案匯出尚未實作） |
| `delve`（偵錯器） | `verum dap`（DAP 伺服器） |

---

## 測試 {#testing}

Verum 的測試原語存在於屬性（attributes）中，而非命名慣例：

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

特性測試（Property tests）是一等公民 —— 無需 `testing/quick` 樣板程式碼，也不必匯入 `gopter`：

```verum
@property
fn add_commutes(a: Int, b: Int) {
    assert_eq(a + b, b + a);
}
```

顯著差異：

- **無 `t *testing.T` 參數** —— 斷言失敗時會觸發 panic，並由測試執行器攔截該 panic。此模型採用類似 libtest 的設計，而非 `testing.T` 的風格。
- **以 `@test_case(args…)` 取代資料表驅動迴圈** —— 每一列資料都會成為獨立的測試項目（`name[0]`、`name[1]`……），因此失敗時能直接指向確切的測試案例。
- **測試位於 `tests/` 目錄下**，而非加上 `_test.go` 後綴放在產品程式碼旁。
- **CI 輸出**：內建 `verum test --format junit | tap | sarif | json`。無需 `gotestsum` 這類轉接器。

完整參考請參閱 **[工具鏈 → 測試](/zh-tw/docs/tooling/testing)**；**[教學 → 測試實戰演練](/zh-tw/docs/tutorials/testing-walkthrough)** 則以 Go 開發者熟悉的測試驅動循環帶您逐步操作。

---

## 常見的初期痛點 {#common-first-pain-points}

1. **「為什麼採用協定而非鴨子型別（duck typing）？」** —— 明確的 `implement` 區塊能讓意圖一目了然並捕捉拼字錯誤。
2. **「`context.Context` 在哪裡？」** —— 請使用 Verum 的上下文系統：在函式簽章中宣告 `using [Logger, Database, Clock]`，並在呼叫端使用 `provide`。完全免去層層傳遞的繁瑣程式碼。
3. **「作為第二個傳回值的 `error` 在哪裡？」** —— `Result<T, E>` 本身就是單一傳回值；`?` 負責錯誤傳遞管線。
4. **「為什麼 `Sender<T>` 可以複製（clone）？」** —— Verum 的通道是 MPSC（多生產者、單消費者）；複製發送端即可，接收端則保留單一實例。Go 的通道預設是 MPMC（不同的設計取捨）。

---

## 延伸閱讀 {#see-also}

- **[語言導覽](/zh-tw/docs/getting-started/tour)**
- **[精化型別](/zh-tw/docs/language/refinement-types)** —— 替您完成領域建模的型別系統。
- **[結構化並行](/zh-tw/docs/language/async-concurrency#nursery-structured-concurrency)** —— Go 正透過實驗性提案嘗試引入的特性；Verum 現在已經內建。
