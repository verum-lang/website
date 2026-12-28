---
title: Generator (sinkron dan asinkron)
description: 'fn* dan async fn* — urutan malas (lazy) dengan yield, kombinator, perambatan kesalahan, tekanan balik (backpressure).'
locale: "id"
canonicalId: "cookbook/generators"
canonicalSha256: "34add1fc59528001"
slug: "/id/docs/cookbook/generators"
---

# Generator {#generators}

Generator adalah fungsi yang menghasilkan urutan **secara malas (*lazy*)**, menangguhkan eksekusi di antara nilai alih-alih menghitung semuanya di awal. Verum memiliki dua ragam:

- `fn*` — generator sinkron, menghasilkan iterator (`Iterator<Item = T>`).
- `async fn*` — generator asinkron, menghasilkan iterator asinkron (`AsyncIterator<Item = T>`, konsumsi dengan `for await`). Padanan tingkat lebih rendah berbasis poll di pustaka standar adalah `Stream<Item = T>` (`core.async.stream`), yang protokol `StreamExt`-nya menyediakan kombinator aliran (*stream*).

Interpreter VBC (bytecode Verum) dapat menolak resume pertama generator `fn*` ketika memiliki parameter nilai, sebelum `yield` pertamanya. Pustaka standar juga menyediakan iterator dan aliran berbasis callback yang dapat melakukan yield, melaporkan pekerjaan yang tertunda, dan melepaskan statusnya saat selesai. [Konstruktor generator pustaka standar](/id/docs/stdlib/async#generators).

Untuk padanan koinduktif (berorientasi observasi), lihat [language/copatterns](/id/docs/language/copatterns). Generator bersifat imperatif — Anda menggerakkannya dengan `yield`; fungsi `cofix` bersifat observasional — konsumen menggerakkannya dengan meminta `.head` / `.tail`.

## Generator sinkron — `fn*` {#sync-generator-fn}

```verum
fn* fibonacci() -> Int {
    let (mut a, mut b) = (0, 1);
    loop {
        yield a;
        let next = a + b;
        a = b;
        b = next;
    }
}

for n in fibonacci().take(10) {
    print(f"{n} ");
}
// 0 1 1 2 3 5 8 13 21 34
```

`fn* name() -> T` mendeklarasikan sebuah generator. `yield value` menghasilkan item berikutnya dan menangguhkan eksekusi; eksekusi dilanjutkan pada pemanggilan `.next()` iterator berikutnya.

### Dengan state {#with-state}

```verum
fn* parser_tokens(src: &Text) -> Token {
    let mut i = 0;
    while i < src.len() {
        let tok = lex_one_token(src, &mut i);
        yield tok;
    }
}
```

Secara internal, kompiler mengkompilasi generator menjadi sebuah **mesin status (*state machine*)** — setiap `yield` adalah titik penangguhan. Variabel lokal generator menjadi field dari status tersebut.

### Terparameterisasi {#parameterised}

```verum
fn* take_from<I: Iterator<Item = Int>>(n: Int, iter: I) -> Int {
    let mut i = 0;
    for x in iter {
        if i >= n { return; }
        yield x;
        i += 1;
    }
}
```

Generator dapat menerima argumen dan berinteraksi dengan iterator lain.

## Mengonsumsi generator sinkron {#consuming-sync-generators}

Jalankan dengan `for`, atau tarik nilai dengan `next()` hingga habis:

```verum
fn* three() -> Int { yield 1; yield 2; yield 3; }

for n in three() {
    print(f"{n} ");            // 1 2 3
}

let mut g = three();
while let Maybe.Some(n) = g.next() {
    print(f"{n} ");            // 1 2 3
}
```

Generator adalah iterator, sehingga rantai adaptor juga berlaku — di sini pada ekspresi generator, dimaterialisasi dengan `collect`:

```verum
let ten: List<Int> = gen{ x * 2 for x in 0..1_000_000 }
    .take(10)
    .collect();
// [0, 2, 4, 6, 8, 10, 12, 14, 16, 18]
```

Batasi urutan tak terbatas di sumbernya — `while` dengan kondisi keluar di badan generator, atau rentang terbatas di dalam `gen{…}` — alih-alih mengandalkan adaptor hilir untuk menghentikannya.

Seluruh protokol `Iterator` berlaku — `.map`, `.filter`, `.flat_map`, `.zip`, `.chain`, `.cycle`, `.step_by`, …. Lihat [`stdlib/base`](/id/docs/stdlib/base).

## Generator asinkron — `async fn*` {#async-generator-async-fn}

Untuk urutan yang melibatkan penangguhan (jaringan, berkas, aliran):

```verum
async fn* lines_from(path: &Path) -> Result<Text, IoError>
    using [FileSystem]
{
    // `AsyncFile.open` menerima jalur sebagai `&Text`, bukan `&Path`.
    // `BufReader<R: Read>` membungkus `File` yang mendasarinya melalui `into_inner()`.
    let file = match AsyncFile.open(&path.to_text()).await {
        Result.Ok(f)  => f,
        Result.Err(e) => {
            yield Result.Err(e);
            return;
        }
    };
    let mut reader = BufReader.new(file.into_inner());

    loop {
        // `next_line_async` mengembalikan `IoResult<Maybe<Text>>` — EOF adalah
        // `Maybe.None`, bukan jumlah byte nol. Tidak ada `read_line_async`.
        match reader.next_line_async().await {
            Result.Ok(Maybe.None)       => return,                  // EOF
            Result.Ok(Maybe.Some(line)) => yield Result.Ok(line.trim_end()),
            Result.Err(e)               => yield Result.Err(e),
        }
    }
}
```

### Konsumsi dengan `for await` {#consume-with-for-await}

```verum
async fn print_file(path: &Path) using [FileSystem] {
    for await result in lines_from(path) {
        match result {
            Result.Ok(line) => print(line),
            Result.Err(e)   => { eprint(&f"{e:?}"); break; }
        }
    }
}
```

`for await` adalah padanan asinkron dari `for`. Setiap iterasi menunggu (*await*) item berikutnya, sehingga konsumen dan produsen bergantian secara kooperatif.

### Aliran (stream) ramah kombinator {#streams-are-combinator-friendly}

`core.async.stream.StreamExt` memperluas `Stream` dengan kombinator dan sink:

| adaptor | adaptor | adaptor |
|---|---|---|
| `.map(\|x\| f(x))` | `.then(\|x\| future)` | `.filter(\|x\| pred(x))` |
| `.filter_map(\|x\| maybe)` | `.take(n)` | `.skip(n)` |
| `.chunks(size)` | `.window(duration)` | `.throttle(count, per)` |
| `.debounce(duration)` | `.sample(interval)` | `.buffered(capacity)` |
| `.flatten()` | `.flat_map(\|x\| stream_expr)` | `.chain(other)` |
| `.merge(other)` | `.zip(other)` | `.scan(init, \|state, x\| update)` |
| `.fold(init, \|acc, x\| next)` | `.for_each_concurrent(limit, \|x\| future)` | `.collect()` |

Contoh: mengambil daftar URL melalui pipeline `Stream` dengan `Http1Client`:

```verum
mount core.async.stream.{iter, StreamExt};
mount core.net.http1_client.Http1Client;

async fn fetch_all(client: &Http1Client, urls: List<Text>) -> List<List<Byte>> {
    iter(urls.into_iter())
        .then(|url| client.get(url))
        .filter_map(|res| res.ok())
        .map(|resp| resp.into_body())
        .collect<List<List<Byte>>>()
        .await
}
```

Gunakan `.for_each_concurrent(Maybe.Some(16), |url| ...)` ketika Anda membutuhkan paralelisme terbatas di seluruh future yang sedang berjalan alih-alih `.then(...)` secara berurutan.

## Menutup generator {#closing-a-generator}

Generator bahasa (`fn*`) melepaskan sumber daya yang ditangkap saat di-drop dan tidak mendefinisikan metode `.close()`. Tipe generator pustaka standar di `core.async.generator` (`Generator`, `AsyncGenerator`, `FnGenerator`, `UnfoldGenerator`, `RangeGenerator`, `RepeatGenerator`, `SuccessorGenerator`) menyediakan metode eksplisit `close()` dan `has_next()` untuk pembersihan dini yang deterministik:

```verum
mount core.async.generator.generator_range;

let mut g = generator_range(0, 100);
print(f"{g.next().unwrap()}");         // 0
print(f"{g.next().unwrap()}");         // 1
g.close();                             // lepaskan status dan tandai habis
assert(!g.has_next());
```

Setelah `close()`, pemanggilan `.next()` berikutnya mengembalikan `Maybe.None`.

## Perambatan kesalahan dari generator {#error-propagation-from-generators}

`async fn*` yang menghasilkan `Result<T, E>` adalah hal yang umum. Sebuah helper:

```verum
async fn* try_lines(path: &Path) throws(IoError) -> Text
    using [FileSystem]
{
    let file = match AsyncFile.open(&path.to_text()).await {
        Result.Ok(f)  => f,
        Result.Err(e) => {
            yield Result.Err(e);
            return;
        }
    };
    let mut reader = BufReader.new(file.into_inner());
    loop {
        match reader.next_line_async().await? {
            Maybe.None       => return,                 // EOF
            Maybe.Some(line) => yield line.trim_end(),
        }
    }
}
```

Dengan `throws(E)` pada `async fn*`, generator menghasilkan nilai `T`; saat terjadi kesalahan, perambatan melakukan hubung-singkat (*short-circuit*) pada perulangan `for await`:

```verum
for await line in try_lines(path) {
    process(line);
}
// Jika generator melempar kesalahan, `for await` mengembalikan kesalahan tersebut.
```

Setara dengan generator yang menghasilkan `Result<T, E>`, namun lebih ergonomis.

## Tekanan balik (backpressure) {#backpressure}

Generator asinkron menangguhkan eksekusi pada titik `.await`. Konsumen yang menarik nilai secara lambat membatasi laju produsen yang memproduksi secara cepat — **tekanan balik bawaan**. Tidak diperlukan kanal (*channel*).

```verum
async fn* source() -> Int { loop { yield fetch().await; } }

async fn consumer() {
    for await n in source() {
        slow_process(n).await;                  // produsen menunggu kita
    }
}
```

## Ekspresi generator — `gen { ... for ... in ... }` {#generator-expression-gen-for-in}

Untuk urutan malas sekali pakai, gunakan bentuk ekspresi generator — tidak perlu mendefinisikan fungsi:

```verum
let nums = gen{ x * 2 for x in 0..1_000_000 };
let first_ten: List<Int> = nums.take(10).collect();
// [0, 2, 4, 6, 8, 10, 12, 14, 16, 18]
```

Lihat [language/comprehensions](/id/docs/language/comprehensions) — `gen` adalah salah satu dari lima bentuk komprehensi.

## Hal yang perlu diperhatikan {#gotchas}

### `yield` di luar badan `fn*` {#yield-outside-a-fn-body}

```verum
fn main() {
    yield 42;     // KESALAHAN KOMPILASI: yield hanya valid di dalam fn* / async fn*
}
```

### `return value;` di dalam generator {#return-value-in-a-generator}

Generator tidak dapat melakukan `return` sebuah nilai — hanya `return` kosong untuk mengakhiri urutan. Jika Anda membutuhkan nilai akhir, hasilkan nilai tersebut dengan `yield` lalu `return`.

```verum
fn* until_zero(xs: &List<Int>) -> Int {
    for x in xs.iter() {
        if *x == 0 { yield 0; return; }
        yield *x;
    }
}
```

### Generator tak terbatas pada `.collect()` {#infinite-generators-on-a-collect}

`fibonacci().collect<List<Int>>()` berjalan selamanya. Tambahkan `.take(n)` sebelum `.collect()` jika Anda menginginkan awalan yang terbatas.

### Pembatalan hanya pada titik `.await` {#cancellation-only-at-await-points}

Generator asinkron hanya menghormati pembatalan di antara `.await`. Blok sinkron yang panjang di dalam `async fn*` menunda pembatalan. Sisipkan `yield_now().await` untuk menambahkan titik pemeriksaan pembatalan.

## Waktu kompilasi vs waktu jalan — generator adalah VBC {#compile-time-vs-runtime-generators-are-vbc}

Generator dikompilasi menjadi mesin status (*state machine*) di VBC (bytecode Verum). Variabel lokal yang ditangkap oleh generator menjadi field; `yield` menjadi pengembalian-plus-pelanjutan (*return-plus-resume*). Kode yang dihasilkan sangat cepat — overhead-nya kira-kira sama dengan rekaman iterator yang ditulis tangan.

## Lihat juga {#see-also}

- **[language/async-concurrency](/id/docs/language/async-concurrency#generators-fn-and-async-fn)** — tata bahasanya.
- **[language/comprehensions](/id/docs/language/comprehensions)** — ekspresi `gen{ ... }`.
- **[language/copatterns](/id/docs/language/copatterns)** — `cofix` sebagai dual observasional.
- **[`stdlib/base`](/id/docs/stdlib/base)** — `Iterator`.
- **[`stdlib/async`](/id/docs/stdlib/async)** — `Stream`.
