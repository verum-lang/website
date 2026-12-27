---
sidebar_position: 15
title: "Asinkron & Konkurensi"
description: "Dokumentasi Verum: Asinkron & Konkurensi."
locale: "id"
canonicalId: "language/async-concurrency"
canonicalSha256: "b899641aafa9e83f"
slug: "/id/docs/language/async-concurrency"
---

# Asinkron dan Konkurensi {#async-and-concurrency}

Verum menyediakan sintaks `async` / `.await`, *future* eksplisit, tugas yang diluncurkan (*spawned tasks*),
dan konkurensi terstruktur. Untuk menyusunnya dengan benar, bedakan antara
operasi yang sudah berjalan dengan nilai yang masih perlu di-*poll*.

## Fungsi `async` {#async-functions}

```verum
async fn answer() -> Int { 7 }
```

Pemanggilan `async fn` mengeksekusi badannya secara *eager* (langsung) dan mengembalikan hasil
yang dideklarasikannya. Ini adalah model pemanggilan bahasa dalam interpreter dan *lowering*
nativ. Penanda `async` tidak membungkus hasil tersebut dalam sebuah *future*, dan menambahkan
`.await` pada pemanggilan langsung tidak menunda pekerjaan yang telah dilakukan.

Blok `async { … }` mengikuti aturan *eager* yang sama: ia dieksekusi segera
dan memiliki tipe hasil badannya. Blok ini mengizinkan `.await` di dalamnya
tanpa menjadikan fungsi pembungkusnya sebagai konteks asinkron. Referensi yang dikembalikan
oleh blok mempertahankan pembatasan peminjaman (*borrowing*) dan masa hidup (*lifetime*) biasa;
`async` tidak memperpanjang masa hidup nilai lokal. Gunakan `spawn { … }` ketika
pekerjaan harus berada di dalam tugas terpisah.

*Future* eksplisit dan tugas yang diluncurkan memiliki mekanisme penyelesaian yang terpisah.
Penjadwalan, pembatalan, dan batasan lintas-tingkatnya dijelaskan di bawah ini;
hukum pemanggilan *eager* tidak menjamin bahwa mekanisme tersebut sudah lengkap.

```verum
async fn answer() -> Int { 7 }
fn takes_int(value: Int) -> Int { value }

fn main() {
    // Pemanggilan eager langsung memberikan Int.
    print(takes_int(answer()));
}
```

Hal ini penting ketika meneruskan pekerjaan ke batas waktu (*timeout*), batas pembatalan, atau
penangan panik: argumen dievaluasi sebelum fungsi penerima
berjalan. Pembungkus yang diberi `Result` yang sudah dihitung tidak dapat menginterupsi atau
menangkap pekerjaan yang menghasilkannya. Gunakan bentuk operasi-tertunda dari API
(sebuah *closure* atau *future* eksplisit) ketika batas tersebut harus melingkupi
operasi itu sendiri. Menunda pemanggilan hanyalah syarat pertama untuk
batas waktu: *closure* yang memblokir tetap dapat menguasai utasnya (*thread*) hingga ia
kembali. API operasi dan batas waktu harus mendukung *polling* kooperatif
atau mekanisme interupsi eksplisit lainnya.

## `.await` {#await}

Ada tiga kasus yang berbeda:

| Ekspresi yang di-`await` | Apa yang mendorong penyelesaian |
|---|---|
| Nilai eksplisit yang mengimplementasikan `Future` | Metode `poll`-nya mengembalikan `Poll.Pending` atau `Poll.Ready(value)`; `.await` menghasilkan `Output` yang dideklarasikan. |
| *Handle* yang disimpulkan dari kata kunci `spawn` | Penyelesaian tugas yang diluncurkan, menghasilkan hasil badannya. |
| Pemanggilan `async fn` langsung | Hasilnya yang dihitung secara *eager*; pemanggilan itu sendiri tidak membuat *future*. |

Protokol eksplisitnya dideklarasikan di `core.async.future`. `Output`-nya
adalah tipe terkait (*associated type*), sehingga *future* dapat menghasilkan skalar, rekaman, atau
`Result<T, E>`. `Poll.Ready(Result.Err(error))` berarti *future* telah
selesai dengan galat; ini berbeda dengan `Poll.Pending`.

*Future* berarsip yang dimiliki (*owned archived futures*) dengan `Output` yang meluas melalui alias tipe
generik atau yang dinamai ulang — seperti `WriteFuture<TcpStream>` yang menghasilkan `IoResult<Int>` — menyelesaikan
tata letak keluaran miliknya secara langsung saat `.await`, sedangkan *future* yang membawa referensi pinjaman
melintasi batas suspensi atau pengembalian ditolak oleh pemeriksaan pinjaman
(`E312`).

**Keterbatasan yang diketahui:** keluaran *future* generik bersarang sembarang dan kombinasi
tipe terkait kustom di luar pembungkus milik (*owned wrappers*) yang terverifikasi memerlukan
verifikasi pada mode eksekusi yang digunakan aplikasi Anda.

## `spawn` {#spawn}

```verum
let handle = spawn { 7 };
let result = handle.await;
```

`spawn` menghasilkan sebuah *task handle*. Gunakan blok ketika operasi itu sendiri
harus dieksekusi di dalam tugas anak:

```verum
let handle = spawn { fetch(url).await };
```

Penyelesaian *handle* dan `Future.poll` eksplisit merupakan mekanisme yang terpisah
dari *lowering* *eager* pada pemanggilan `async fn` langsung.

Pustaka `core.async.task.JoinHandle<T>` mendeklarasikan `Future.Output` berupa
`Result<T, JoinError>`. Representasi tugas kata kunci dan rekaman pustaka ini
tidak berbagi satu jalur penyelesaian yang diperiksa: *handle* kata kunci yang disimpulkan
dapat menghasilkan `T` secara langsung. Anotasi tipe pustaka tidak menetapkan
dukungan pembatalan maupun menyisipkan lapisan *join-error*. Lihat
[batas hasil tugas](/id/docs/cookbook/async-basics#task-results-and-join-errors)
untuk perbedaannya, terutama ketika `T` itu sendiri adalah `Result`.

**Keterbatasan yang diketahui:** melakukan `.await` pada *handle* yang sama dua kali
saat ini diterima. Jangan mengandalkan pemeriksa untuk menegakkan disiplin *handle*
konsumen tunggal. Konsumsi *handle* berdasarkan nilai saat mengumpulkan hasil tugas.

### Penerusan konteks {#context-forwarding}

Secara bawaan, tugas yang diluncurkan **mewarisi tumpukan konteks induknya** —
tugas tersebut melihat `Database`, `Logger`, `Http`, dan konteks lainnya yang sama
dengan yang dimiliki induk saat memanggil `spawn`.

Penerusan eksplisit menyebutkan konteks mana yang masuk ke anak; sisanya
dibuang:

```verum
spawn using [Database, Logger] async { ... }
// ─ anak hanya melihat Database dan Logger, tanpa Http / tanpa Clock / ...
```

Ini sekaligus menjadi fitur keamanan (mencegah kebocoran kapabilitas melintasi
batas tugas) dan alat audit (setiap `spawn` mencantumkan secara tepat apa
yang boleh digunakan anak).

## `select` {#select}

`select` melakukan *poll* pada nilai `Future` eksplisit atau *handle* yang dihasilkan oleh kata kunci
`spawn`. Cabang yang siap memberikan hasilnya ke badan cabang. Cabang yang tertunda (*pending*)
tidak menghalangi cabang lain untuk di-*poll*.

```verum
mount core.async.future.Future;
mount core.async.poll.Poll;
mount core.async.waker.Context;

type Countdown is { remaining: Int, value: Int };
implement Future for Countdown {
    type Output = Int;
    fn poll(&mut self, _context: &mut Context) -> Poll<Int> {
        if self.remaining > 0 {
            self.remaining = self.remaining - 1;
            Poll.Pending
        } else {
            Poll.Ready(self.value)
        }
    }
}

async fn main() {
    let result = select biased {
        first = Countdown { remaining: 2, value: 1 }.await => first,
        second = Countdown { remaining: 0, value: 7 }.await => second,
    };
    assert(result == 7);
    print(result);
}
```

Contoh ini mencetak `7`: cabang pertama masih tertunda ketika cabang kedua menjadi
siap. Setiap operan harus menggunakan `.await`. Hasil `async fn` *eager* langsung
tidak dapat berpartisipasi kecuali nilai kembaliannya sendiri mengimplementasikan `Future`.

Penjaga (*guards*) berjalan sekali, sesuai urutan sumber, saat memasuki pemilihan. Penjaga yang bernilai salah
mencegah konstruksi *future* cabang tersebut. Hasil selesai yang
tidak cocok dengan polanya menonaktifkan cabang tersebut secara permanen untuk pemilihan ini;
ia tidak di-*poll* lagi. Cabang `else` berjalan setelah satu sapuan (*sweep*) jika tidak ada cabang aktif
yang menghasilkan hasil siap yang cocok. Tanpa `else`, habisnya semua
cabang yang memenuhi syarat menimbulkan galat.

Dengan `biased`, setiap sapuan dimulai dari cabang pertama. Jika tidak, pemilihan
memilih cabang awal secara acak dan mengunjungi cabang secara siklis. Urutan acak
tidak memberikan jaminan keadilan deterministik ataupun batas latensi.

*Future* bernama dan *future* yang dijangkau melalui bidang atau referensi dipinjam (*borrowed*):
mutasi yang dilakukan oleh `poll`, termasuk penggantian penerima (*receiver*), tetap
terlihat oleh pemiliknya. *Future* sementara (*temporary futures*) dimiliki oleh pemilihan.
Pembersihannya berjalan sebelum badan yang terpilih, dan hasil siap yang dibuang
dibersihkan menggunakan tipe keluaran yang dideklarasikannya. Metadata kepemilikan yang tidak didukung
akan ditolak; graf deklarasi milik yang rekursif tidak didukung oleh
jalur pembersihan ini.

**Batas eksekusi:** penggerak (*driver*) menyerahkan kendali secara kooperatif di antara sapuan yang tertunda.
Ia tidak berhenti menunggu notifikasi kesiapan. Metode `poll` yang memblokir
akan memblokir penggerak, dan pemilihan yang terus-menerus tertunda akan terus melakukan *poll*.
*Lowering* mesin-keadaan asinkron penuh dan integrasi reaktor diperlukan
untuk eksekusi asinkron yang dapat diskalakan secara umum.

## `nursery` — konkurensi terstruktur {#nursery-structured-concurrency}

Sebuah *nursery* membatasi lingkup tugas yang diluncurkan di dalam badannya. Di dalam interpreter, setiap
pintu keluar menunggu anak-anak selesai sebelum melepaskan nilai lokal badannya. Ini
mencakup `return` awal, keluar dari perulangan, dan pengecualian (*exception*). `spawn` biasa
di dalam anak juga termasuk dalam lingkup tersebut. *Nursery* bersarang melacak anaknya sendiri
dan mewarisi tenggat waktu yang lebih awal.

Parameter `recover` bertipe `core.async.nursery.NurseryError`. Contoh
ini mengembalikan `37`. Anak memasok pesan yang diperiksa oleh
induk.

```verum
mount core.async.nursery.NurseryError;

async fn checked_step() -> Int {
    throw NurseryError.Panic("child 37")
}

public async fn recover_step() -> Int {
    nursery(on_error: wait_all) {
        spawn checked_step();
        0
    } recover |fault| {
        match fault {
            NurseryError.Panic(message) => if message == "child 37" { 37 } else { -1 },
            _ => -2,
        }
    }
}
```

### Opsi {#options}

| Opsi | Tipe sumber atau nilai yang diterima | Perilaku interpreter |
|---|---|---|
| `timeout` | `Duration` atau bilangan bulat milidetik | Bilangan bulat menetapkan tenggat waktu monoton dalam milidetik. Kedaluwarsa menginterupsi anak yang tertunda di titik suspensi kooperatif dan melaporkan `NurseryError.Timeout` setelah mereka berhenti. |
| `max_tasks` | `Int` | Mencatat batas yang dikonfigurasi. Penjadwal interpreter dapat memulai lebih banyak tugas. |
| `on_error` | `cancel_all`, `wait_all`, `fail_fast` | Mencatat kebijakan. Di akhir badan, interpreter menunggu anak-anak, termasuk saudara yang tersisa setelah kegagalan. Bawaannya adalah `cancel_all`. |

### Penyelesaian dan pemulihan {#completion-and-recovery}

*Nursery* yang berhasil mengembalikan nilai badannya. Saat anak mengalami kegagalan,
induk menerima `NurseryError`. Blok `recover` dapat mengembalikan
nilai pengganti dengan tipe yang sama dengan badan. *Nursery* tanpa
blok `recover` menyebarkan kegagalan. `throw 37` dari sumber yang lolos dari
anak muncul sebagai `NurseryError.Panic` dengan pesan
`unhandled exception: 37`.

Batas waktu mencatat berapa banyak anak langsung yang tertunda dan berapa banyak
yang telah selesai dengan sukses saat penjadwal mengamati kedaluwarsa. Tugas
yang memblokir utasnya, atau menangkap interupsi, dapat memperpanjang waktu tunggu.
Pengecualian asli dari badan bertahan melewati pembersihan. Sintaks `on_cancel`
memerlukan dukungan pembatalan penjadwal eksternal yang tidak tersedia
di dalam interpreter.

## Generator: `fn*` dan `async fn*` {#generators-fn-and-async-fn}

Verum memiliki generator sebagai fitur bahasa kelas satu, yang ortogonal terhadap
asinkron. **Generator sinkron** `fn*` menghasilkan iterator; **generator
asinkron** `async fn*` menghasilkan iterator asinkron.

```verum
context Http {
    async fn get_page(base: &Url, cursor: &Maybe<Text>) -> Result<Page, HttpError>;
}

fn* range(n: Int) -> Int {
    for i in 0..n { yield i; }
}

async fn* fetch_pages(base: &Url) -> Page
    using [Http]
{
    let mut cursor: Maybe<Text> = Maybe.None;
    loop {
        let page = Http.get_page(base, &cursor).await?;
        yield page.clone();
        cursor = page.next_cursor;
        if cursor.is_none() { break; }
    }
}
```

### Konsumsi {#consumption}

```verum
// Generator sinkron → perulangan for biasa:
for i in range(10) { print(i); }

// Generator asinkron → `for await`:
for await page in fetch_pages(&base) {
    process(&page);
}
```

### Tata bahasa {#grammar}

```ebnf
fn_keyword  = 'fn' , [ '*' ] ;
yield_expr  = 'yield' , expression ;
for_await_loop = 'for' , 'await' , pattern , 'in' , expression
              , { loop_annotation } , block_expr ;
```

- `yield` hanya sah di dalam badan `fn*` atau `async fn*`.
- Generator tidak dapat menggunakan `return expr` (hanya `return` polos untuk berhenti).
- Semua ekspresi `yield` harus menghasilkan tipe yang kompatibel.

### Generator vs. `cofix` {#generators-vs-cofix}

Generator adalah bentuk produsen *imperatif*; `cofix` adalah
bentuk produsen *observasional*. Lihat
[kopola](/id/docs/language/copatterns) untuk mengetahui kapan masing-masing menjadi
pilihan yang lebih baik.

## Pembatalan {#cancellation}

Pembatalan bersifat kooperatif. Tugas ditandai sebagai dibatalkan; `.await`
berikutnya (atau titik pemeriksaan pembatalan) mengamati penanda tersebut dan menyebarkannya.
Kontrak konkurensi terstruktur mencakup pembersihan dan penangan `on_cancel`.
Pembersihan sumber daya nativ memiliki keterbatasan yang dijelaskan pada bagian
[Mutex / RwLock](#mutex-rwlock); sintaks pembatalan saja tidak
membuktikan bahwa suatu penjaga (*guard*) telah dilepaskan.

## `join` / `try_join` {#join-tryjoin}

```verum
let (a, b)    = join(fetch(u1), fetch(u2)).await;
let (a, b, c) = join3(fetch(u1), fetch(u2), fetch(u3)).await;
let (a, b)    = try_join(fetch(u1), fetch(u2)).await?;
```

`join`, `join3`, `join4`, `join5`, dan `join_all` menunggu semua *future*;
`try_join`, `try_join3`, dan `try_join_all` gagal cepat (*fail fast*) pada `Err` pertama.

## Kanal (*Channels*) {#channels}

```verum
let (tx, rx) = bounded<Event>(64);

spawn produce(tx);
consume(rx).await
```

Jenis kanal, menurut konstruktor yang membangunnya:
- `bounded<T>(n)` / `channel<T>()` — MPSC: banyak produsen, SATU konsumen.
  Pasangannya adalah `(Sender<T>, Receiver<T>)`; `Sender` dapat dikloning,
  sedangkan `Receiver` sengaja tidak dapat dikloning.
- `broadcast_channel<T>(n)` — banyak produsen, banyak konsumen (setiap
  penerima melihat setiap pesan). Pasangannya adalah
  `(BroadcastSender<T>, BroadcastReceiver<T>)`, dan `tx.subscribe()`
  memberikan penerima tambahan.
- `oneshot<T>()` — kirim tunggal, terima tunggal:
  `(OneshotSender<T>, OneshotReceiver<T>)`. Publikasi, pelepasan pengirim,
  *poll* penerima, dan pelepasan penerima tersinkronisasi di bawah satu kunci keadaan sehingga
  nilai yang dikirim dikonsumsi paling banyak sekali tanpa `RecvError` palsu,
  pelepasan salah satu ujung segera membersihkan *waker* yang tertunda dan nilai yang belum
  dikonsumsi, dan seluruh *callback* *waker* serta pelepasan berjalan di luar
  penjaga *mutex*.

`Channel<T>` sendiri adalah *ring buffer* terbatas polos di bawahnya — buatlah
dengan `Channel.new(capacity)` bila Anda menginginkan satu objek alih-alih pasangan
pengirim/penerima.

Kanal aman terhadap `Send` apabila `T: Send`.

## Send / Sync {#send-sync}

- `Send` — nilai bertipe ini dapat dipindahkan antar-utas.
- `Sync` — `&T` dapat dibagikan antar-utas (setara dengan `&T: Send`).

Keduanya diturunkan secara otomatis. Gunakan `!Send` / `!Sync` untuk memilih keluar secara eksplisit.

## Atomik {#atomics}

```verum
mount core.sync.atomic.{AtomicInt, MemoryOrdering};

let counter = AtomicInt.new(0);
counter.fetch_add(1, MemoryOrdering.SeqCst);
```

`core.sync.atomic` mengekspos tipe atomik standar dengan pengurutan memori
eksplisit (`Relaxed`, `Acquire`, `Release`, `AcqRel`, `SeqCst`).

## Mutex / RwLock {#mutex-rwlock}

`core.sync.mutex.Mutex.lock()` adalah operasi **sinkron yang memblokir**.
Ia mengembalikan `Result<MutexGuard<T>, PoisonError<MutexGuard<T>>>`; ia tidak
menjadi asinkron dengan menuliskan `.await` setelah pemanggilan. Hindari
memblokir utas eksekutor kooperatif saat menunggu kunci yang diperebutkan.

Penjaga (*guard*) memberikan akses ke nilai yang dilindunginya melalui `Deref`. Akses dan
masa hidup sumber daya adalah kontrak yang terpisah: pembacaan yang berhasil melalui
penjaga tidak menunjukkan bahwa melepasnya akan membuka kunci *mutex*.

**Keterbatasan yang diketahui:** masa hidup penjaga belum lengkap
pada kedua *backend*. Interpreter dapat melaporkan *mutex* terbuka sementara
penjaganya masih berada dalam lingkup. Pembersihan nativ dapat membiarkan kunci tetap terkunci setelah
keluar dari lingkup. Verifikasi kepemilikan selama penggunaan penjaga serta pelepasannya;
RAII nativ umum dan pembersihan pembatalan belum ditetapkan sepenuhnya. Lihat
[referensi dan masa hidup sumber daya](/id/docs/language/references#resource-lifetime).

## Eksekutor work-stealing {#work-stealing-executor}

*Runtime* berisi penjadwal *work-stealing* dan penggerak I/O platform.
Komponen-komponen tersebut tidak membuat badan fungsi *eager* menjadi dapat disuspensi. Agar suatu
operasi dapat berpartisipasi dalam *polling* kooperatif, API-nya harus benar-benar
mengembalikan *future* dan melaporkan kesiapan melalui *future* tersebut.

Interpreter dan *backend* nativ memerlukan validasi terpisah untuk
API yang dipilih. Lihat [mode eksekusi](/id/docs/architecture/runtime-tiers#axis-1-execution-mode).

## Konfigurasi runtime {#runtime-configurations}

Konfigurasi penjadwal menggunakan bagian `[runtime]`:

```toml
[runtime]
async_scheduler = "work_stealing"
async_worker_threads = 0          # jumlah pekerja otomatis
```

Mode eksekusi dipilih secara terpisah melalui `[codegen].tier` atau tanda
CLI. Profil *runtime* yang diusulkan dijelaskan pada
[profil runtime](/id/docs/architecture/runtime-tiers#axis-3-runtime-profiles);
`[runtime] kind = "full"` bukanlah pemilih profil yang didukung.

## Pola terapan {#worked-patterns}

### Fan-out / fan-in dengan konkurensi terbatas {#fan-out-fan-in-with-bounded-concurrency}

```verum
mount core.async.semaphore.AsyncSemaphore;

async fn process_bounded<T, U, F: Future<Output = U>>(
    items: List<T>,
    workers: Int,
    f: fn(T) -> F,
) -> List<U>
{
    let sem = Shared.new(AsyncSemaphore.new(workers));
    nursery(on_error: cancel_all) {
        let handles: List<_> = items.into_iter().map(|item| {
            let sem = sem.clone();
            spawn async {
                let _permit = sem.acquire().await.unwrap();
                f(item).await
            }
        }).collect();
        join_all(handles).await
    }
}
```

Lihat **[Buku Panduan → nursery](/id/docs/cookbook/nursery)** untuk selengkapnya.

### Produsen / konsumen dengan tekanan balik (*backpressure*) {#producer-consumer-with-backpressure}

```verum
let (tx, mut rx) = bounded<Event>(128);

nursery {
    spawn async {
        while let Maybe.Some(ev) = fetch_next().await {
            tx.send_async(ev).await.unwrap();    // tertunda jika penuh
        }
    };
    spawn async {
        while let Maybe.Some(ev) = rx.recv_fut().await {
            process(ev).await;
        }
    };
}
```

Alur penuhnya ada di **[tutorial alur asinkron](/id/docs/tutorials/async-pipeline)**.

### Perlombaan dengan batas waktu (*timeout*) {#racing-with-timeout}

Mulailah batas waktu melingkupi operasi yang ditunda. Jika `fetch(url)` adalah
`async fn` *eager*, meneruskan `fetch(url)` ke pembantu batas waktu akan mengevaluasi
pengambilan sebelum pembantu tersebut dimulai. Meneruskan *closure* atau *future* eksplisit
hanya berguna apabila API pembantu tersebut menerima dan menggerakkannya. Sebuah
*closure* yang memblokir tanpa menyerahkan kendali tidak menjadi dapat diinterupsi hanya
karena diteruskan sebagai *callback*.

Untuk operasi multi-langkah, tentukan apakah tenggat waktu mencakup
keseluruhan operasi atau setiap percobaan individual. Mengatur ulang batas waktu setelah
setiap bita yang diterima, misalnya, memungkinkan rekan yang lambat memperpanjang
total waktu permintaan tanpa batas.

Lihat [Buku Panduan → ketahanan](/id/docs/cookbook/resilience) untuk
kosakata komposisinya, dan periksa kontrak evaluasi setiap API.

## Lihat juga {#see-also}

- **[Stdlib → async](/id/docs/stdlib/async)** — *future*, eksekutor, pewaktu.
- **[Stdlib → sync](/id/docs/stdlib/sync)** — atomik, kunci, pembatas (*barriers*).
- **[Sistem konteks](/id/docs/language/context-system)** — propagasi.
- **[Tingkat runtime](/id/docs/architecture/runtime-tiers)** — cara kerjanya.
- **[Arsitektur → lingkungan eksekusi (θ+)](/id/docs/architecture/execution-environment)**
  — struktur konteks per tugas.
- **[Buku Panduan → dasar-dasar asinkron](/id/docs/cookbook/async-basics)**
- **[Buku Panduan → kanal](/id/docs/cookbook/channels)**
- **[Buku Panduan → generator](/id/docs/cookbook/generators)**
- **[Buku Panduan → nursery](/id/docs/cookbook/nursery)**
- **[Buku Panduan → penjadwal](/id/docs/cookbook/scheduler)**
- **[Tutorial alur asinkron](/id/docs/tutorials/async-pipeline)**
