---
title: Kanal (MPSC, broadcast, one-shot)
description: "Pengiriman pesan antar tugas — terbatas, tak terbatas, broadcast, one-shot, dan pola yang menyertainya."
locale: "id"
canonicalId: "cookbook/channels"
canonicalSha256: "bea84069617bdc03"
slug: "/id/docs/cookbook/channels"
---

# Kanal {#channels}

Kanal adalah antrean pesan bertipe antar tugas. `core.async` menyediakan empat
varian:

| Konstruktor                 | Pengirim | Penerima | Jaminan                                |
|-----------------------------|----------|----------|----------------------------------------|
| `bounded<T>(n)`             | banyak   | satu     | FIFO, terbatas pada `n`, tekanan balik (backpressure). |
| `channel<T>()`              | banyak   | satu     | FIFO, tak terbatas — tanpa tekanan balik. |
| `broadcast_channel<T>(n)`   | banyak   | banyak   | Setiap penerima mendapat setiap pesan; ketertinggalan menjatuhkan yang tertua. |
| `oneshot<T>()`              | satu     | satu     | Nilai tunggal; terkirim atau dijatuhkan. |

`bounded_channel<T>(n)` dan `unbounded_channel<T>()` adalah alias dari
dua baris pertama — pasangan fungsi yang sama dengan nama yang diharapkan pembaca
dari bahasa lain. Setiap konstruktor menerima kapasitasnya secara posisional: argumen
pemanggilan di Verum adalah sebuah ekspresi, bukan `name: value`.

## Mulai cepat {#quick-start}

Buat kanal MPSC terbatas dengan `bounded<Int>(2)`, kirim item hingga tekanan balik
(backpressure) aktif melalui `try_send`, lalu kuras dalam urutan FIFO dengan `try_recv`:

```verum
mount core.async.channel.{bounded};

fn main() {
    let (tx, mut rx) = bounded<Int>(2);
    assert(tx.try_send(10).is_ok());
    assert(tx.try_send(20).is_ok());
    assert(tx.try_send(30).is_err());

    assert_eq(rx.try_recv().unwrap(), 10);
    assert_eq(rx.try_recv().unwrap(), 20);
    assert(rx.try_recv().is_err());
    print("channels ok");
}
```

## MPSC — tulang punggung utama {#mpsc-the-workhorse}

```verum
mount core.async.channel.{bounded, Receiver, Sender};

let (tx, mut rx) = bounded<Event>(100);

// Produsen — bentuk pemblokiran, dari fungsi biasa:
for i in 0..10 {
    tx.send(Event.Tick(i)).unwrap();     // memblokir saat penuh
}

// Konsumen — bentuk async, dari fungsi async:
async fn consume(mut rx: Receiver<Event>) {
    while let Maybe.Some(e) = rx.recv_fut().await {
        handle(e);
    }
}
```

Setiap arah memiliki bentuk pemblokiran dan bentuk penangguhan (suspending), dan keduanya
merupakan metode yang berbeda — tidak ada yang bersifat async secara implisit:

| Kebutuhan                   | Pengirim                | Penerima           |
|-----------------------------|-------------------------|--------------------|
| memblokir thread            | `send(v)`               | `recv()`           |
| menangguhkan tugas          | `send_async(v).await`   | `recv_fut().await` |
| tidak pernah menunggu       | `try_send(v)`           | `try_recv()`       |
| memblokir dengan tenggat    | `send_timeout(v, d)`    | —                  |

- **`send`** mengembalikan `Result<(), SendError<T>>`; pada kanal terbatas
  yang penuh, ia parkir pada futex hingga penerima mengambil elemen.
- **`send_async`** mengembalikan `SendFut<T>` yang keluarannya adalah `Result`
  yang sama — saat penuh ia menghasilkan `Pending` dan mendaftarkan waker.
- **`try_send`** mengembalikan `Result.Err(TrySendError.Full(value))` alih-alih
  menunggu, mengembalikan nilainya agar tidak ada yang hilang.
- **`send_timeout`** menunggu hingga `duration` untuk ruang pada kanal
  terbatas dan mengembalikan `Result.Err(SendError(value))` saat habis waktu atau
  penutupan.
- **`recv`** mengembalikan `Maybe<T>`; **`try_recv`** mengembalikan
  `Result<T, TryRecvError>` dan langsung menjawab `TryRecvError.Empty`.
  `Receiver<T>` juga mengimplementasikan `Future`, `Stream`, dan
  `AsyncIterator`, sehingga `for await e in rx { ... }` bekerja secara langsung.
- **`send_cancellable`** dan **`recv_cancellable`** menerima
  `&CancellationToken` untuk pembatalan kooperatif.
- **Menutup kanal** membuat pemanggilan `recv` yang tertunda mengembalikan
  `Maybe.None` dan `send` mengembalikan `Result.Err(SendError(value))` — galat
  tersebut membawa kembali nilainya.

### Terbatas vs tak terbatas {#bounded-vs-unbounded}

Gunakan kanal terbatas di mana pun produsen dapat melampaui kecepatan konsumen:

```verum
let (tx, rx) = bounded<Event>(100);                 // terbatas
let (tx, rx) = channel<Event>();                    // tak terbatas
```

Tak terbatas hanya cocok ketika kedalaman antrean kecil secara
konstruksi (misalnya satu sinyal per detak jantung). Kanal tak terbatas
yang diisi oleh produsen cepat adalah **bug kehabisan memori** yang menunggu
beban yang tepat.

### Banyak produsen {#multiple-producers}

`tx.clone()` menghasilkan pengirim lain; seluruh pengirim mengisi antrean
yang sama.

```verum
let (tx, mut rx) = bounded<Event>(100);

for worker_id in 0..N {
    let tx = tx.clone();
    spawn async move {
        let events = produce(worker_id).await;
        for ev in events {
            tx.send_async(ev).await.unwrap();
        }
    };
}
drop(tx);      // jatuhkan yang asli sehingga N klon == semua pengirim habis saat selesai
```

`Sender<T>` mengimplementasikan `Drop` dan `clone` menaikkan penghitung yang sama, sehingga
menjatuhkan pengirim terakhir adalah hal yang menandakan "tidak ada data lagi": `recv` milik
konsumen menjawab `Maybe.None` setelah antrean terkuras.

## One-shot — kanal balasan sekali pakai {#one-shot-single-use-reply-channel}

```verum
mount core.async.channel.{oneshot, OneshotSender, Sender};

type Job<T> is {
    req:   Request,
    reply: OneshotSender<Result<T, Error>>,
};

async fn with_reply<T>(jobs: &Sender<Job<T>>, req: Request) -> Result<T, Error> {
    let (tx, rx) = oneshot<Result<T, Error>>();
    jobs.send_async(Job { req, reply: tx }).await
        .map_err(|_| Error.new("worker queue closed"))?;
    rx.await.map_err(|_| Error.new("worker dropped"))?
}
```

Gunakan saat penerima mengharapkan **tepat satu** respons untuk suatu permintaan.
Kanal `oneshot` lebih hemat daripada kanal MPSC berkapasitas 1.

## Broadcast — penyebaran (fan-out) {#broadcast-fan-out}

```verum
mount core.async.{broadcast_channel};

let (tx, rx_first) = broadcast_channel<ConfigChange>(64);

// `subscribe()` berada pada pengirim, dan mengeluarkan satu penerima lagi.
// Penerima milik pasangan ini sudah berlangganan.
let rx_audit = tx.subscribe();

spawn async move {
    let rx = rx_first;
    while let Result.Ok(change) = rx.recv().await {
        apply_config(change);
    }
};

spawn async move {
    let rx = rx_audit;
    while let Result.Ok(change) = rx.recv().await {
        audit(change);
    }
};

// Terbitkan ke semua pelanggan. `send` di sini bersifat sinkron: ia mengembalikan
// `Result<Int, BroadcastSendError<T>>`, dan `Int` adalah berapa banyak
// penerima yang dijangkau pesan tersebut.
let reached = tx.send(ConfigChange.Reload).unwrap();
```

Pelanggan yang tertinggal lebih dari `capacity` pesan akan menerima
`Result.Err(BroadcastRecvError.Lagged(n))` — tipe galat yang berbeda
dari sisi MPSC, dengan dua varian, `Closed` dan `Lagged(Int)` —
lalu melanjutkan dari pesan tertua yang masih disimpan (gunakan
`broadcast_channel_with(capacity, policy)` dengan `LagPolicy` jika Anda menginginkan
`DropOldest` atau `DropSlowReceiver` sebagai gantinya). Strategi menangani ketertinggalan:

- **Toleransi**: baca, lewati, lanjutkan.
- **Hentikan**: keluar dari perulangan — hulu mengharapkan Anda mengimbangi kecepatan.
- **Perlambat produsen**: gunakan pembatas laju terpisah yang mengamati
  kemajuan pelanggan.

## `select` atas beberapa kanal {#select-over-multiple-channels}

```verum
mount core.async.{Receiver, sleep};

async fn merge(mut a: Receiver<Msg>, mut b: Receiver<Msg>) {
    loop {
        select {
            m = a.recv_fut().await => match m {
                Maybe.Some(msg) => handle_a(msg),
                Maybe.None      => break,
            },
            m = b.recv_fut().await => match m {
                Maybe.Some(msg) => handle_b(msg),
                Maybe.None      => break,
            },
            _ = sleep(5.secs()).await => {
                print("idle");
            }
        }
    }
}
```

`select` melakukan polling setiap cabang secara konkuren; yang pertama siap akan menang.
Lihat [language/async-concurrency](/id/docs/language/async-concurrency#select).

## Pola tekanan balik — antrean kerja terbatas {#backpressure-pattern-bounded-work-queue}

Kanal MPSC memiliki **satu** penerima — `Receiver<T>` tidak dapat dikloning,
dan deklarasinya menyatakannya langsung di tempat. Oleh karena itu, kolam pekerja mendapat satu
kanal masing-masing, dan pengumpan membaginya secara round-robin; tekanan baliknya sama,
karena antrean pekerja yang penuh menangguhkan pengumpan sama seperti antrean
bersama.

```verum
mount core.async.{Future};
mount core.async.channel.{bounded, Sender};

async fn process<T, Fut: Future<Output = ()>>(
    items: List<T>,
    workers: Int { self > 0 },
    f: fn(T) -> Fut,
) {
    let mut senders: List<Sender<T>> = List.new();

    nursery {
        // Satu antrean terbatas per pekerja.
        for _ in 0..workers {
            let (tx, rx) = bounded<T>(2);
            senders.push(tx);
            spawn async move {
                while let Maybe.Some(item) = rx.recv_fut().await {
                    f(item).await;
                }
            };
        }

        // Pengumpan — menangguhkan pada pekerja mana pun yang tertinggal.
        let mut i = 0;
        for item in items {
            senders[i % workers].send_async(item).await.unwrap();
            i = i + 1;
        }

        // Pengirim terakhir habis → setiap perulangan pekerja berakhir.
        senders.clear();
    }
}
```

Kapasitas setiap antrean membatasi pekerjaan yang belum selesai pada pekerja tersebut, dan
`send_async` menangguhkan ketika pekerja yang dipilih lambat — tekanan balik yang
alami. Menggunakan satu antrean bersama akan membutuhkan penerima yang dapat dibaca
oleh beberapa tugas, yang sengaja tidak disediakan oleh kanal ini; lihat resep `select`
di atas untuk bentuk yang menggabungkan beberapa kanal menjadi satu konsumen.

## Pub/sub — broadcast dengan filter topik {#pub-sub-broadcast-with-topic-filters}

```verum
type TopicMsg is {
    topic: Text,
    body:  List<Byte>,
};

let (tx, _rx) = broadcast_channel<TopicMsg>(1024);

// Pelanggan dengan filter — satu penerima per pelanggan, dari pengirim:
let rx = tx.subscribe();
spawn async move {
    while let Result.Ok(msg) = rx.recv().await {
        if msg.topic.starts_with("alerts.") {
            handle_alert(msg);
        }
    }
};
```

Untuk penyaringan kompleks pada volume tinggi, pertimbangkan sistem pub-sub sejati;
broadcast Verum ditujukan untuk penyebaran ringan di dalam satu proses.

## Kanal dari kanal — permintaan/balasan {#channel-of-channels-request-reply}

```verum
type Request is {
    body:  List<Byte>,
    reply: OneshotSender<Response>,
};

let (tx, rx) = bounded<Request>(100);

// Pekerja:
spawn async move {
    while let Maybe.Some(req) = rx.recv_fut().await {
        let resp = process(req.body).await;
        // `OneshotSender.send` mengonsumsi pengirim dan mengembalikan nilai
        // dalam `Result.Err` jika tidak ada lagi yang mendengarkan.
        let _ = req.reply.send(resp);
    }
};

// Pemanggil:
async fn call(tx: &Sender<Request>, body: List<Byte>) -> Response {
    let (reply_tx, reply_rx) = oneshot<Response>();
    tx.send_async(Request { body, reply: reply_tx }).await.unwrap();
    reply_rx.await.unwrap()
}
```

Setiap permintaan membawa kanal balasan one-shot miliknya sendiri. Ergonomis;
berskala hingga paralelisme besar yang tersedia.

## Jebakan {#pitfalls}

### Menjatuhkan setiap pengirim tanpa menguras penerima {#dropping-every-sender-without-draining-the-receiver}

```verum
let (tx, mut rx) = bounded<T>(10);
drop(tx);
// rx.recv() menjawab Maybe.None setelah terkuras — bukan galat, hanya EOF
```

Ini adalah perilaku yang benar — begitulah konsumen mendeteksi "selesai". Perhatikan
urutannya: antrean yang sudah masuk tidak dibuang, sehingga konsumen tetap membaca
semua yang sudah berada di antrean sebelum melihat `Maybe.None`. `rx.close()` adalah
sisi lain dari sakelar yang sama, ketika konsumen yang telah selesai.

### Menahan penerima sambil melakukan pekerjaan lambat per pesan {#holding-the-receiver-while-doing-slow-work-per-message}

`recv()` memblokir seluruh thread dan `recv_fut().await` memarkir tugas;
bagaimanapun konsumen tidak sedang membaca saat ia bekerja. Jika pekerjaan tersebut
lambat *per pesan*, produsen akan menumpuk membentur kapasitas. Pindahkan pekerjaan itu
ke dalam tugas terpisah yang diawasi nursery agar perulangan penerima tetap
responsif.

### Kanal bukan untuk status bermutasi bersama {#channels-are-not-for-shared-mutable-state}

Jangan menaruh `Shared<T>` ke dalam kanal sebagai handle menuju memori bersama.
Untuk status bersama, gunakan `Shared<Mutex<T>>` secara langsung. Kanal adalah untuk
**menyerahkan sebuah nilai** dari satu tugas ke tugas lain — pemindahan kepemilikan,
bukan pengaliasan.

### Broadcast dengan konsumen yang lambat {#broadcast-with-a-slow-consumer}

Pelanggan yang paling lambat pada kanal broadcast membatasi penggunaan memori seluruh kanal
(hingga `capacity`). Konsumen yang lambat mendapatkan
`BroadcastRecvError.Lagged(n)` — `n` adalah jumlah pesan yang terlewat —
dan melanjutkan dari pesan tertua yang masih disimpan. Jika Anda tidak dapat menoleransi
kehilangan pesan, berikan setiap konsumen kanal MPSC miliknya sendiri.

### Lupa `drop(tx)` pada pekerja {#forgotten-drop-tx-in-workers}

```verum
for _ in 0..4 {
    let tx = tx.clone();
    spawn async move {
        produce(tx).await;
        // terlewat: drop(tx);  — tetapi ini tetap dijatuhkan saat tugas keluar
    };
}
drop(tx);    // jatuhkan handle utama
```

Saat tugas keluar, nilai yang ditangkap akan dijatuhkan; `drop(tx)` secara eksplisit di ujung
pengumpan adalah cara kanonis untuk menandakan akhir masukan kepada konsumen.

## Lihat juga {#see-also}

- **[`stdlib/async`](/id/docs/stdlib/async)** — API kanal lengkap.
- **[Nursery](/id/docs/cookbook/nursery)** — penyebaran terawasi dengan
  pola paralelisme terbatas.
- **[Scheduler](/id/docs/cookbook/scheduler)** — pengiriman tugas yang
  sadar prioritas.
- **[Resilience](/id/docs/cookbook/resilience)** — percobaan ulang / pemutus
  sirkuit yang dilapiskan pada pola kanal.
- **[Tutorial pipeline async](/id/docs/tutorials/async-pipeline)** —
  contoh berpola produksi menggunakan keempat jenis kanal.
