---
sidebar_position: 3
title: "Go'dan"
description: "Go geliştiricileri için — deyimlerin Verum'daki karşılıkları."
locale: "tr"
canonicalId: "migrating/from-go"
canonicalSha256: "db85ac330a147445"
slug: "/tr/docs/migrating/from-go"
---

# Go'dan Geçiş {#migrating-from-go}

Go ve Verum, küçük çekirdekler ve açık bağımlılıklar konusundaki yaklaşımı
paylaşır. Verum tür sistemi ekseninde daha ileri gider (jenerikler
birinci sınıftır, toplam türleri gerçektir, hatalar değerdir ancak daha
iyidir).

:::tip{title="Go geliştiricilerinin karşılaştığı ilk 5 derleyici hatası"}
1. **Dizgi değişmezleri vs `&Text` (`E400`):** `"hello"` ifadesi `Text` türündedir; bir işlev `&Text` beklediğinde `&"hello"` geçin.
2. **Örtük sıfır değerleri veya `nil` yoktur:** her kayıt alanını açıkça başlatın ve bulunmayan değerleri `Maybe<T>` (`Maybe.Some(v)` / `Maybe.None`) ile modelleyin.
3. **Ayrılmış kısa sözcükler (`E071`):** `view`, `checked`, `is` ve `match` gibi adlar yerel değişken tanımlayıcısı olarak kullanılamaz.
4. **Açık hata ve bağımlılık imzaları:** hataları `Result<T, E>` üzerinde `?` ile yayın ve çalışma zamanı bağımlılıklarını gizli küresel değişkenler yerine `using [Logger, Database]` ile bildirin.
5. **Test etme ve doğrulama:** `@test` işlevlerini `tests/*.vr` içine koyun (`verum test`) ve iyileştirme ile sözleşme tümcelerini kanıtlamak için `verum verify` çalıştırın.
:::

## Hızlı başlangıç {#quick-start}

Verum'un toplam türlerini, `Result<T, E>` yapısını ve kapsamlı `match` ifadesini Go'nun `(T, error)` dönüşleriyle karşılaştırmak için bu örneği çalıştırın:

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

## Hızlı başvuru {#quick-reference}

| Go | Verum |
|---|---|
| `type Foo struct { X int }` | `type Foo is { x: Int };` |
| `type Foo interface { Bar() }` | `type Foo is protocol { fn bar(&self); };` |
| `type MyInt int` (adlandırılmış tür) | `type MyInt is (Int);` (newtype) |
| `[]T`, dilim | `List<T>` — dinamik; `&[T]` ödünç alınmış dilim |
| `[N]T`, dizi | `[T; N]` |
| `map[K]V` | `Map<K, V>` |
| `chan T` (tamponlu) | `let (tx, rx) = bounded<T>(N)` |
| `chan T` (tamponsuz) | en yakını `bounded<T>(1)` — kapasite pozitif olmalıdır |
| `go f()` | `spawn f()` |
| `select { case ... }` | `select { v = arm.await => ... }` (anahtar sözcük ifadesi) |
| `sync.Mutex`, `sync.RWMutex` | `Mutex<T>`, `RwLock<T>` |
| `sync.WaitGroup` | `WaitGroup` |
| `sync.Once` | `Once`, `OnceLock<T>` |
| `ctx.Done()` | `nursery` üzerinden görev iptali |
| `defer` | `defer` (aynı); + yalnızca hata durumunda temizlik için `errdefer` |
| `panic` / `recover` | `try` içinde `panic` / `recover` bloğu |
| `func f() (int, error)` | `fn f() -> Result<Int, Error>` |
| `if err != nil { return err }` | `?` operatörü |
| `errors.Is` / `errors.As` | hata toplam türleri üzerinde örüntü eşleme |
| `fmt.Printf("x=%d", x)` | `print(f"x={x}")` |
| `fmt.Sprintf(...)` | `f"..."` biçim değişmezi |
| `import "foo/bar"` | `mount foo.bar` |
| `package foo` | dizin yapısı tarafından belirlenen modül yolu |
| `unsafe.Pointer` | `&unsafe T` veya `*const Byte` |

---

## Yapılar ve arayüzler {#structs-interfaces}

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

**Açık `implement`** — Verum, metot kümesi biçimine göre arayüzleri
otomatik olarak karşılamaz. Bu yaklaşım yazım hatalarını yakalar, niyeti
belgeler ve araç desteğini önemli ölçüde hızlandırır.

---

## Toplam türleri (Go'da eksik olan şey) {#sum-types-the-thing-go-lacks}

Go'da etiketli birleşimler (tagged unions) arayüzlerle veya `interface{}`
yükleriyle taklit edilir. Verum'da ise birinci sınıf yapıdadır:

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

Eşleme **tüketici (exhaustive)** niteliktedir — derleyici eksik durum
bırakan `match` ifadelerini reddeder.

---

## Goroutine'ler → görevler {#goroutines-tasks}

```go
go func() { work() }()
```

```verum
spawn async { work() };
```

`spawn`, hem değeri hem de panik bilgisini kurtarmak üzere `.await`
yapabileceğiniz bir `JoinHandle<T>` döndürür (1 değerli tamponlu bir Go
kanalına benzer).

### Yapılandırılmış eşzamanlılık {#structured-concurrency}

En büyük yükseltme budur. Go'nun `go f()` çağrısı ateşle-ve-unut
semantiğine sahiptir; Verum'un `nursery` yapısı ise görev ömürlerini
kapsam içine alır:

```verum
async fn do_all(items: &List<T>) -> List<U> {
    nursery {
        let handles = items.iter()
            .map(|x| spawn process(x.clone()))
            .collect();
        join_all(handles).await
    }
    // ^ garantilidir: başlatılan her görev bu noktada tamamlanmıştır.
}
```

"Bağlam taşıma (context plumbing)" yok — iptal, `nursery` kapsamı
boyunca otomatik olarak yayılır.

---

## Kanallar {#channels}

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

Go'dan farklı olarak, engelleyen (blocking) ve askıya alan (suspending)
biçimler FARKLI METOTLARDIR — hiçbir şey örtük olarak asenkron değildir.
`send` / `recv`, bir Go kanal işleminin bir goroutine'i engellemesi gibi
iş parçacığını engeller; bunun yerine yürütücüye denetim devreden biçimler
`send_async(v).await` ve `recv_fut().await` metotlarıdır:

```verum
spawn async move { tx.send_async(42).await.unwrap(); };
let val = rx.recv_fut().await.unwrap();
```

Oluşturucular:

- MPSC — `bounded<T>(N)` sınırlı, `channel<T>()` sınırsızdır. İkisi de
  `(Sender<T>, Receiver<T>)` döndürür; `bounded_channel` ve
  `unbounded_channel` eşanlamlılardır.
- Fan-out — `broadcast_channel<T>(N)` bir
  `(BroadcastSender<T>, BroadcastReceiver<T>)` çifti verir;
  `tx.subscribe()` ek alıcılar üretir.
- Tek kullanımlık — `oneshot<T>()` bir
  `(OneshotSender<T>, OneshotReceiver<T>)` çifti verir.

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

## Hatalar değerdir {#errors-are-values}

`err != nil` yok. `Result<T, E>` kullanın:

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
// file kapsam sonunda otomatik olarak düşürülür (bu da dosyayı kapatır).
```

İşi `?` operatörü halleder. Hata durumunda tetiklenmemesi gereken kaynak
temizliği için: `defer`. Yalnızca hata durumundaki temizlik için:
`errdefer`.

---

## Hata türleri {#error-types}

```go
// Go: string tabanlı veya type switch
if errors.Is(err, ErrNotFound) { ... }
```

```verum
// Verum: hata toplam türü üzerinde match
match result {
    Result.Err(Error.NotFound(path))   => handle_not_found(path),
    Result.Err(Error.PermissionDenied) => handle_denied(),
    Result.Err(e)                      => handle_other(e),
    Result.Ok(value)                   => use_value(value),
}
```

---

## Jenerikler {#generics}

Go jenerikleri (1.18+) Verum'unkilere yakındır. Farklar:

- Kısıt sözdizimi: `T Comparable` → `T: Eq + Ord`.
- Negatif kısıtlar: `T: Send + !Sync` — Go'da karşılığı yoktur.
- Yüksek dereceli (higher-kinded): `<F<_>: Functor>` — Go'da karşılığı yoktur.
- İlişkili türler (associated types): Verum'da birinci sınıftır.

---

## Paketler {#packages}

| Go | Verum |
|---|---|
| `package foo` | Örtük — dizin tarafından belirlenir |
| `import "foo/bar"` | `mount foo.bar` |
| `init()` işlevleri | `main()` içinden çağrılan açık init işlevi (veya tembel `OnceLock<T>`) |
| `go.mod` | `Verum.toml` (`verum.toml` da kabul edilir) |
| `go.sum` | `Verum.lock` |
| `go mod tidy` | `verum deps` / `verum build` sırasında kilit dosyası çözümlemesi |
| `go get example.com/pkg` | `verum deps add pkg` |
| `go test` | `verum test` |
| `go build` | `verum build` |

Cog'lar (Verum paketleri) yetim kuralını (orphan rule) izler: bir
gerçekleştirim, ya protokolü ya da gerçekleştiren türü tanımlayan cog içinde
bulunmalıdır. Cog'lar arası bağlantılar için newtype sarmalayıcıları
kullanın. Varsayılan `strict` tutarlılık (coherence) altında `@specialize`
olmadan çakışan gerçekleştirimler `error<E405>` ile reddedilir;
çakışmayan yetim gerçekleştirimler ise şu anda bir `[coherence]` uyarısı
üretir.

---

## `nil` yok {#no-nil}

`nil` diye bir şey yoktur. İsteğe bağlı değerler için `Maybe<T>` kullanın:

```verum
type User is { id: Int, name: Text, manager: Maybe<Heap<User>> };

match user.manager {
    Maybe.Some(m) => print(f"manager: {m.name}"),
    Maybe.None    => print("top-level"),
}
```

Tasarım gereği `nil`-işaretçi başvurusu (dereference) oluşmaz.

---

## Performans {#performance}

- **CBGR referansları (`< 15 ns` tasarım bütçesi, tipik olarak denetim başına
  düşük tek haneli nanosaniyeler)** kabaca bir Go sınır denetimi
  maliyetindedir — bir referans sayacı artırımından çok daha ucuzdur.
  Kaçış analizi (escape analysis), `&checked T` düzeyine yükseltilebilen
  referanslar için denetimi tamamen ortadan kaldırır.
- **LLVM üzerinden yerel ikililer**, agresif eniyileme ile — yerel C
  hızıyla eşitliği (parity) hedefler.
- **GC yoktur.** Bellek yönetimi RAII + CBGR ile yapılır. GC duraklamaları
  yoktur.
- **`Mutex<T>` işletim sistemi desteklidir (futex)**:
  `core.sync.mutex.Mutex<T>` çekişme durumunda işletim sistemi iş
  parçacığını engeller; çekişmesiz durumda ek yükü düşüktür ve meşgul
  bekleme (busy-spinning) yapmaz. `.await` noktaları boyunca bir `Mutex<T>`
  koruyucusunu tutmaktan kaçının; engellemesiz görev eşgüdümü için
  asenkron kanalları (`bounded<T>` / `channel<T>`) kullanın.

---

## Araçlar {#tooling}

| Go | Verum |
|---|---|
| `go test ./...` | `verum test` |
| `go build -race` | CBGR, `&mut` dışlayıcılığı ve `Send`/`Sync` aracılığıyla statik veri yarışı önleme (`verum check` / `verum build`) |
| `go fmt` | `verum fmt` |
| `go vet` | `verum lint` |
| `golangci-lint` | `verum lint` (lint paketi) |
| `godoc -http` | `verum doc --open` |
| `pprof` | `verum profile` (derleyici aşama zamanlaması ve statik CBGR maliyet modeli) |
| `go test -bench` | `verum bench` |
| `testing/quick`, `gopter` | `@property` (yerleşik) |
| `go test -coverprofile=cover.out` | `verum test --coverage` (işlev sayaçlarını enstrümante eder; dosya dışa aktarımı henüz uygulanmamıştır) |
| `delve` (hata ayıklayıcı) | `verum dap` (DAP sunucusu) |

---

## Test {#testing}

Verum'un test yapı taşları adlandırma kurallarında değil, özniteliklerde
(attributes) yer alır:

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

Özellik (property) testleri birinci sınıftır — `testing/quick` basmakalıp
kodu veya `gopter` içe aktarması gerekmez:

```verum
@property
fn add_commutes(a: Int, b: Int) {
    assert_eq(a + b, b + a);
}
```

Öne çıkan farklar:

- **`t *testing.T` parametresi yok** — doğrulamalar (assertions) panik
  atar, test çalıştırıcı paniği yakalar. Model `testing.T` biçiminde değil,
  libtest biçimindedir.
- **Tablo güdümlü döngüler yerine `@test_case(args…)`** — her satır
  kendi test girdisi (`name[0]`, `name[1]`, …) hâline gelir; böylece bir
  hata doğrudan ilgili durumu gösterir.
- **Testler `tests/` altında bulunur**, üretim kodunun yanında
  `_test.go` son ekiyle değil.
- **CI çıktısı**: `verum test --format junit | tap | sarif | json`
  yerleşik olarak gelir. `gotestsum` benzeri bir bağdaştırıcıya gerek
  yoktur.

Tam başvuru kaynağı **[Araçlar → Test](/tr/docs/tooling/testing)**
adresindedir; **[Eğitimler → Test rehberi](/tr/docs/tutorials/testing-walkthrough)**
sayfası ise bir Go geliştiricisinin bekleyeceği test güdümlü döngüyü
birebir yansıtır.

---

## İlk karşılaşılan yaygın zorluklar {#common-first-pain-points}

1. **"Neden ördek tiplemesi (duck typing) yerine protokoller var?"** —
   açık `implement` blokları niyeti netleştirir ve yazım hatalarını
   yakalar.
2. **"`context.Context` nerede?"** — Verum'un bağlam sistemini kullanın:
   imzada `using [Logger, Database, Clock]`, çağıran tarafta `provide`.
   Ekstra parametre taşıma yok.
3. **"İkinci dönüş değeri olarak `error` nerede?"** — `Result<T, E>` tek
   bir dönüş değeridir; hata aktarımı için `?` kullanılır.
4. **"`Sender<T>` neden klonlanabiliyor?"** — Verum kanalları MPSC
   (çok üreticili, tek tüketicili) yapıdadır; göndericiyi klonlayın,
   alıcıyı tek tutun. Go kanalları varsayılan olarak MPMC'dir (farklı bir
   tasarım ödünleşimi).

---

## Ayrıca bkz. {#see-also}

- **[Dil turu](/tr/docs/getting-started/tour)**
- **[İyileştirme türleri](/tr/docs/language/refinement-types)** — alan
  modellemesini sizin yerinize yapan türler.
- **[Yapılandırılmış eşzamanlılık](/tr/docs/language/async-concurrency#nursery-structured-concurrency)**
  — Go'nun deneysel önerilerle eklemeye çalıştığı özellik; Verum'da
  şimdiden hazır.
