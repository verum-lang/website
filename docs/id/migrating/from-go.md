---
sidebar_position: 3
title: Dari Go
description: "Untuk pengembang Go — memetakan idiom ke Verum."
locale: "id"
canonicalId: "migrating/from-go"
canonicalSha256: "db85ac330a147445"
slug: "/id/docs/migrating/from-go"
---

# Bermigrasi dari Go {#migrating-from-go}

Go dan Verum memiliki selera yang sama terhadap inti bahasa yang ringkas dan dependensi yang eksplisit.
Verum melangkah lebih jauh pada sumbu sistem tipe (generik merupakan warga kelas satu,
tipe jumlah bersifat nyata, dan galat adalah nilai namun dengan desain yang lebih baik).

:::tip{title="5 galat kompilator pertama yang sering ditemui pengembang Go"}
1. **Literal string vs `&Text` (`E400`):** `"hello"` bertipe `Text`; kirimkan `&"hello"` saat fungsi mengharapkan `&Text`.
2. **Tidak ada nilai nol implisit atau `nil`:** inisialisasi setiap field rekaman secara eksplisit, dan modelkan nilai yang absen dengan `Maybe<T>` (`Maybe.Some(v)` / `Maybe.None`).
3. **Kata singkat tercadang (`E071`):** nama seperti `view`, `checked`, `is`, dan `match` tidak dapat digunakan sebagai pengidentifikasi variabel lokal.
4. **Tanda tangan galat & dependensi eksplisit:** teruskan galat dengan `?` pada `Result<T, E>` dan deklarasikan dependensi waktu jalan melalui `using [Logger, Database]` alih-alih global tersembunyi.
5. **Pengujian & verifikasi:** letakkan fungsi `@test` di `tests/*.vr` (`verum test`), dan jalankan `verum verify` untuk membuktikan klausa penyempurnaan serta kontrak.
:::

## Mulai cepat {#quick-start}

Jalankan contoh ini untuk membandingkan tipe jumlah Verum, `Result<T, E>`, dan `match` menyeluruh dengan nilai kembalian `(T, error)` di Go:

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

## Referensi cepat {#quick-reference}

| Go | Verum |
|---|---|
| `type Foo struct { X int }` | `type Foo is { x: Int };` |
| `type Foo interface { Bar() }` | `type Foo is protocol { fn bar(&self); };` |
| `type MyInt int` (tipe bernama) | `type MyInt is (Int);` (newtype) |
| `[]T`, slice | `List<T>` — dinamis; `&[T]` slice pinjaman |
| `[N]T`, larik | `[T; N]` |
| `map[K]V` | `Map<K, V>` |
| `chan T` (berpenyangga) | `let (tx, rx) = bounded<T>(N)` |
| `chan T` (tanpa penyangga) | yang terdekat adalah `bounded<T>(1)` — kapasitas harus positif |
| `go f()` | `spawn f()` |
| `select { case ... }` | `select { v = arm.await => ... }` (ekspresi kata kunci) |
| `sync.Mutex`, `sync.RWMutex` | `Mutex<T>`, `RwLock<T>` |
| `sync.WaitGroup` | `WaitGroup` |
| `sync.Once` | `Once`, `OnceLock<T>` |
| `ctx.Done()` | pembatalan tugas melalui `nursery` |
| `defer` | `defer` (sama); + `errdefer` untuk pembersihan khusus saat galat |
| `panic` / `recover` | blok `panic` / `recover` di dalam `try` |
| `func f() (int, error)` | `fn f() -> Result<Int, Error>` |
| `if err != nil { return err }` | operator `?` |
| `errors.Is` / `errors.As` | pencocokan pola pada tipe jumlah galat |
| `fmt.Printf("x=%d", x)` | `print(f"x={x}")` |
| `fmt.Sprintf(...)` | literal format `f"..."` |
| `import "foo/bar"` | `mount foo.bar` |
| `package foo` | jalur modul ditentukan oleh struktur direktori |
| `unsafe.Pointer` | `&unsafe T` atau `*const Byte` |

---

## Struct & antarmuka {#structs-interfaces}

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

**`implement` eksplisit** — Verum tidak memenuhi antarmuka secara otomatis berdasarkan
bentuk himpunan metode. Hal ini menangkap salah ketik, mendokumentasikan maksud, dan membuat
perkakas bekerja jauh lebih cepat.

---

## Tipe jumlah (hal yang tidak dimiliki Go) {#sum-types-the-thing-go-lacks}

Di Go, union bertag disimulasikan dengan antarmuka atau muatan `interface{}`.
Di Verum, tipe jumlah merupakan warga kelas satu:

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

`match` bersifat **menyeluruh (exhaustive)** — kompilator menolak `match` yang tidak menyeluruh.

---

## Goroutine → tugas {#goroutines-tasks}

```go
go func() { work() }()
```

```verum
spawn async { work() };
```

`spawn` mengembalikan `JoinHandle<T>` (seperti kanal Go berkapasitas 1
nilai) yang dapat Anda `.await` — memulihkan nilai sekaligus informasi panic.

### Konkurensi terstruktur {#structured-concurrency}

Ini adalah peningkatan terbesar. `go f()` milik Go memiliki semantik
jalankan-dan-lupakan (fire-and-forget); `nursery` milik Verum membatasi masa hidup tugas dalam lingkup tertentu:

```verum
async fn do_all(items: &List<T>) -> List<U> {
    nursery {
        let handles = items.iter()
            .map(|x| spawn process(x.clone()))
            .collect();
        join_all(handles).await
    }
    // ^ dijamin: setiap tugas yang diluncurkan telah selesai pada titik ini.
}
```

Tidak perlu "penyaluran konteks" manual — pembatalan merambat melalui lingkup nursery
secara otomatis.

---

## Kanal {#channels}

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

Berbeda dengan Go, bentuk pemblokiran dan bentuk penangguhan adalah METODE YANG BERBEDA —
tidak ada yang bersifat asinkron secara implisit. `send` / `recv` memblokir thread sebagaimana
operasi kanal Go memblokir goroutine; `send_async(v).await` dan
`recv_fut().await` adalah bentuk yang menyerahkan kendali ke eksekutor:

```verum
spawn async move { tx.send_async(42).await.unwrap(); };
let val = rx.recv_fut().await.unwrap();
```

Konstruktornya:

- MPSC — `bounded<T>(N)` berbatas, `channel<T>()` tak berbatas. Keduanya mengembalikan
  `(Sender<T>, Receiver<T>)`; `bounded_channel` dan
  `unbounded_channel` merupakan alias.
- Fan-out — `broadcast_channel<T>(N)` memberikan
  `(BroadcastSender<T>, BroadcastReceiver<T>)`; `tx.subscribe()` menghasilkan
  penerima tambahan.
- Sekali pakai — `oneshot<T>()` memberikan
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

## Galat adalah nilai {#errors-are-values}

Tidak ada `err != nil`. Gunakan `Result<T, E>`:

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
// file otomatis di-drop (yang menutupnya) di akhir lingkup.
```

Operator `?` menangani penyebarannya. Untuk pembersihan sumber daya yang tidak boleh berjalan saat
galat: `defer`. Pembersihan khusus saat galat: `errdefer`.

---

## Tipe galat {#error-types}

```go
// Go: bertipe string atau type switch
if errors.Is(err, ErrNotFound) { ... }
```

```verum
// Verum: pencocokan pola pada tipe jumlah galat
match result {
    Result.Err(Error.NotFound(path))   => handle_not_found(path),
    Result.Err(Error.PermissionDenied) => handle_denied(),
    Result.Err(e)                      => handle_other(e),
    Result.Ok(value)                   => use_value(value),
}
```

---

## Generik {#generics}

Generik Go (1.18+) dekat dengan generik Verum. Perbedaannya:

- Sintaks batasan (bound): `T Comparable` → `T: Eq + Ord`.
- Batasan negatif: `T: Send + !Sync` — tidak ada padanan di Go.
- Higher-kinded: `<F<_>: Functor>` — tidak ada padanan di Go.
- Tipe terkait (associated types): warga kelas satu di Verum.

---

## Paket {#packages}

| Go | Verum |
|---|---|
| `package foo` | Implisit — ditentukan oleh direktori |
| `import "foo/bar"` | `mount foo.bar` |
| Fungsi `init()` | Fungsi inisialisasi eksplisit yang dipanggil dari `main()` (atau `OnceLock<T>` malas) |
| `go.mod` | `Verum.toml` (juga menerima `verum.toml`) |
| `go.sum` | `Verum.lock` |
| `go mod tidy` | `verum deps` / resolusi lockfile saat `verum build` |
| `go get example.com/pkg` | `verum deps add pkg` |
| `go test` | `verum test` |
| `go build` | `verum build` |

Cog (paket dalam Verum) mengikuti aturan yatim (orphan rule): suatu implementasi
harus berada di dalam cog yang mendefinisikan protokol atau
tipe yang diimplementasikan. Gunakan pembungkus newtype untuk perekat lintas-cog. Implementasi yang tumpang tindih
tanpa `@specialize` ditolak dengan `error<E405>`
di bawah koherensi `strict` bawaan; implementasi yatim yang tidak tumpang tindih
saat ini mengeluarkan peringatan `[coherence]`.

---

## Tanpa `nil` {#no-nil}

`nil` tidak ada. Gunakan `Maybe<T>` untuk nilai opsional:

```verum
type User is { id: Int, name: Text, manager: Maybe<Heap<User>> };

match user.manager {
    Maybe.Some(m) => print(f"manager: {m.name}"),
    Maybe.None    => print("top-level"),
}
```

Tidak ada dereferensi pointer `nil` secara konstruksi.

---

## Performa {#performance}

- **Referensi CBGR (anggaran desain `< 15 ns`, lazimnya beberapa nanodetik
  tunggal per pemeriksaan)** kira-kira setara dengan biaya pemeriksaan batas
  (bounds-check) di Go — jauh lebih murah daripada peningkatan refcount.
  Analisis pelolosan (escape analysis) menghilangkan pemeriksaan sepenuhnya untuk referensi
  yang dapat dipromosikan menjadi `&checked T`.
- **Biner asli melalui LLVM** dengan optimasi agresif — menargetkan paritas
  kecepatan C asli.
- **Tanpa GC.** Manajemen memori melalui RAII + CBGR (referensi generasional berbasis kapabilitas). Tidak ada jeda GC.
- **`Mutex<T>` didukung oleh OS (futex)**: `core.sync.mutex.Mutex<T>` memblokir
  thread OS saat terjadi kontensi, dengan overhead rendah tanpa kontensi dan tanpa
  busy-spinning. Hindari menahan guard `Mutex<T>` melintasi titik `.await`;
  gunakan kanal asinkron (`bounded<T>` / `channel<T>`) untuk
  koordinasi tugas non-pemblokiran.

---

## Perkakas {#tooling}

| Go | Verum |
|---|---|
| `go test ./...` | `verum test` |
| `go build -race` | Pencegahan data-race statis melalui CBGR, eksklusivitas `&mut`, dan `Send`/`Sync` (`verum check` / `verum build`) |
| `go fmt` | `verum fmt` |
| `go vet` | `verum lint` |
| `golangci-lint` | `verum lint` (rangkaian linter) |
| `godoc -http` | `verum doc --open` |
| `pprof` | `verum profile` (pengaturan waktu fase kompilator dan model biaya CBGR statis) |
| `go test -bench` | `verum bench` |
| `testing/quick`, `gopter` | `@property` (bawaan) |
| `go test -coverprofile=cover.out` | `verum test --coverage` (menginstrumentasikan penghitung fungsi; ekspor berkas belum diimplementasikan) |
| `delve` (debugger) | `verum dap` (server DAP) |

---

## Pengujian {#testing}

Primitif pengujian Verum berada di dalam atribut, bukan konvensi
penamaan:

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

Pengujian properti (property tests) merupakan warga kelas satu — tanpa boilerplate `testing/quick`, tanpa
impor `gopter`:

```verum
@property
fn add_commutes(a: Int, b: Int) {
    assert_eq(a + b, b + a);
}
```

Perbedaan penting:

- **Tidak ada parameter `t *testing.T`** — asersi melakukan panic, dan runner
  menangkap panic tersebut. Modelnya berbentuk seperti libtest, bukan `testing.T`.
- **`@test_case(args…)` alih-alih perulangan berbasis tabel** — setiap baris
  menjadi entri pengujian tersendiri (`name[0]`, `name[1]`, …) sehingga kegagalan
  langsung menunjuk ke kasus yang tepat.
- **Pengujian berada di bawah `tests/`**, bukan di samping kode produksi dengan
  akhiran `_test.go`.
- **Keluaran CI**: `verum test --format junit | tap | sarif | json`
  tersedia secara bawaan. Tidak perlu adaptor bergaya `gotestsum`.

Referensi lengkap tersedia di **[Perkakas → Pengujian](/id/docs/tooling/testing)**;
panduan langkah demi langkah di **[Tutorial → Panduan langkah demi langkah pengujian](/id/docs/tutorials/testing-walkthrough)**
mencerminkan alur pengembangan berbasis pengujian yang diharapkan oleh pengembang Go.

---

## Hambatan awal yang umum {#common-first-pain-points}

1. **"Mengapa protokol bukan duck typing?"** — blok `implement` eksplisit
   membuat maksud menjadi jelas dan menangkap salah ketik.
2. **"Di mana `context.Context`?"** — gunakan sistem konteks Verum:
   `using [Logger, Database, Clock]` di dalam tanda tangan, `provide` di sisi
   pemanggil. Tidak perlu penyaluran manual.
3. **"Di mana `error` sebagai nilai kembali kedua?"** — `Result<T, E>`
   adalah nilai kembali tunggal; `?` adalah mekanisme penyaluran galatnya.
4. **"Mengapa `Sender<T>` dapat dikloning?"** — Kanal Verum bersifat MPSC
   (multi-produsen, konsumen tunggal); kloning pengirimnya, simpan
   penerimanya. Kanal Go bersifat MPMC secara bawaan (kompromi desain yang berbeda).

---

## Lihat juga {#see-also}

- **[Tur bahasa](/id/docs/getting-started/tour)**
- **[Tipe penyempurnaan](/id/docs/language/refinement-types)** — tipe yang
  melakukan pemodelan domain untuk Anda.
- **[Konkurensi terstruktur](/id/docs/language/async-concurrency#nursery-structured-concurrency)**
  — bagian yang sedang ditambahkan Go melalui proposal eksperimental; Verum sudah memilikinya sekarang.
