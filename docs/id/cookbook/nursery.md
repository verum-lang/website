---
title: Konkurensi terstruktur dengan nursery
description: Mengelompokkan tugas anak, menggabungkannya di akhir blok, dan memulihkan kegagalan bertipe.
locale: "id"
canonicalId: "cookbook/nursery"
canonicalSha256: "5abafb6a451ae2f4"
slug: "/id/docs/cookbook/nursery"
---

# Konkurensi terstruktur dengan `nursery` {#structured-concurrency-with-nursery}

Sebuah **nursery** mengelompokkan tugas-tugas anak. Interpreter
menggabungkannya pada setiap jalan keluar dari badan blok, sementara
nilai-nilai lokalnya masih hidup. Sebuah anak dapat melaporkan kegagalan bertipe
ke blok `recover` di sekelilingnya.

Tata bahasa nursery Verum:

```ebnf
nursery_expr    = 'nursery' , [ nursery_options ] , block_expr , [ nursery_handlers ] ;
nursery_options = '(' , nursery_option , { ',' , nursery_option } , ')' ;
nursery_option  = 'timeout' , ':' , expression
                | 'on_error' , ':' , ( 'cancel_all' | 'wait_all' | 'fail_fast' )
                | 'max_tasks' , ':' , expression ;
nursery_handlers = nursery_cancel , [ nursery_recover ] | nursery_recover ;
nursery_cancel  = 'on_cancel' , block_expr ;
nursery_recover = 'recover' , recover_body ;
```

## Memulihkan kegagalan anak {#recover-a-child-failure}

Pekerja dan pemanggilnya berbagi deklarasi `NurseryError`. Pemanggil memeriksa
pesan aktual dan mengembalikan `37`.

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

## Opsi penjadwalan {#scheduling-options}

Batas waktu bilangan bulat menetapkan anggaran dalam milidetik. Interpreter
memeriksa tenggat waktu monotonik ketika tugas anak melakukan yield atau
menunggu pekerjaan. Jika waktu habis, nursery menginterupsi pekerjaan yang
tertunda dan menunggunya berhenti. Tugas anak yang menangani interupsi atau
memblokir utasnya dapat memperpanjang waktu tunggu ini. Interpreter mencatat
`max_tasks` dan `on_error`. Perilaku penjadwalannya dijelaskan di referensi
bahasa. [Opsi nursery](/id/docs/language/async-concurrency#options)

## Paralelisme terbatas {#bounded-parallelism}

```verum
mount core.async.semaphore.AsyncSemaphore;
mount core.base.memory.Shared;
mount core.sync.mutex.Mutex;

async fn process_bounded<T, U, F>(
    items: List<T>,
    concurrency: Int,
    f: fn(T) -> F,
) -> Result<List<U>, Error>
where
    F: Future<Output = Result<U, Error>> + Send,
{
    let sem = Shared.new(AsyncSemaphore.new(concurrency));
    let out = Shared.new(Mutex.new(List.with_capacity(items.len())));

    nursery(on_error: cancel_all) {
        for item in items {
            let sem = sem.clone();
            let out = out.clone();
            spawn async move {
                let _permit = sem.get().acquire().await.unwrap();
                let r = f(item).await?;
                out.get().lock().unwrap().push(r);
                Result.Ok(())
            };
        }
    }

    let mut guard = out.get().lock().unwrap();
    let len = guard.len();
    Result.Ok(guard.drain(0, len).collect())
}

// Penggunaan:
let results = process_bounded(urls, 16, |u| client.get(u)).await?;
```

`AsyncSemaphore` (`core.async.semaphore`) menyediakan batas konkurensi
non-pemblokiran; `Mutex.lock()` (`core.sync.mutex`) bersifat sinkron dan
diperoleh hanya setelah `.await` selesai. Pada keluar normal, nursery
menggabungkan seluruh anak.

## Jalankan-dan-lupakan (fire-and-forget) dengan supervisi {#fire-and-forget-with-supervision}

Untuk tugas latar belakang berumur panjang yang memerlukan semantik mulai
ulang (restart) — gunakan `Supervisor` alih-alih `nursery`:

`Supervisor` adalah sebuah **protokol** tanpa implementor di dalam pohon;
`SupervisorHandle` adalah implementasi konkretnya. Fungsi mulai milik anak
adalah argumen bagi `supervise`, bukan bidang pada spesifikasinya — `ChildSpec`
hanya membawa kebijakan: `name`, `restart`, `shutdown_timeout_ms`,
`max_restarts`, `restart_window_secs`, `priority`.

```verum
mount core.async.future.Future;
mount core.async.poll.Poll;
mount core.async.waker.Context;
mount core.runtime.supervisor.{
    ChildSpec, SupervisorConfig, SupervisorError, SupervisorHandle,
};

type MetricsPublisher is {};
implement Send for MetricsPublisher {}
implement Future for MetricsPublisher {
    type Output = ();
    fn poll(&mut self, _cx: &mut Context) -> Poll<()> { Poll.Ready(()) }
}

type CacheSweeper is {};
implement Send for CacheSweeper {}
implement Future for CacheSweeper {
    type Output = ();
    fn poll(&mut self, _cx: &mut Context) -> Poll<()> { Poll.Ready(()) }
}

async fn main() -> Result<(), SupervisorError> {
    let sup = SupervisorHandle.root(SupervisorConfig.one_for_one("root"));

    sup.supervise(
        || MetricsPublisher {},
        ChildSpec.permanent("metrics-publisher")
            .with_restart_limits(5, 60),        // 5 kali mulai ulang per 60 detik
    ).await?;

    sup.supervise(
        || CacheSweeper {},
        ChildSpec.temporary("cache-sweeper"),
    ).await?;

    sup.shutdown().await
}
```

Supervisor memperluas semantik nursery dengan kebijakan mulai ulang — lihat
[`stdlib/runtime`](/id/docs/stdlib/runtime).

## Penangan (handlers) {#handlers}

Gunakan `recover |error| { ... }` untuk menangani kegagalan anak. Badan blok
dan ekspresi pemulihannya harus menghasilkan tipe yang sama. `NurseryError`
yang dilempar tetap mempertahankan varian dan muatannya. Fungsi di sekelilingnya
menerima kegagalan tersebut apabila nursery tidak memiliki penangan pemulihan.

Pengembalian dini (early return) menunggu anak-anak sebelum melepaskan nilai
lokal. Pembatalan eksternal melalui `on_cancel` memerlukan dukungan penjadwal.

## Jebakan umum {#pitfalls}

### Jangan menjangkau ke luar nursery untuk sumber daya yang dikelolanya {#don-t-reach-outside-the-nursery-for-resources-it-manages}

Sebuah nursery dapat membatalkan tugas di tengah jalan; menjangkau "ke luar"
dapat membocorkan status setengah jadi:

```verum
// Salah: `result` dapat berisi status parsial yang tidak konsisten saat dibatalkan
let mut result = List.new();
nursery {
    for x in items { spawn async { result.push(transform(x).await); }; }
}
// (ditolak secara sintaksis: `result` dibagikan secara mutabel tanpa Mutex)

// Benar: batasi cakupan result ke badan nursery dan kunci hanya setelah `.await`
let result = nursery {
    let m = Shared.new(Mutex.new(List.new()));
    for x in items {
        let m = m.clone();
        spawn async move {
            let v = transform(x).await;
            m.get().lock().unwrap().push(v);
        };
    }
    m
};
```

### Gunakan `Supervisor` untuk memulai ulang {#use-a-supervisor-for-restart}

Tugas `nursery` tidak dimulai ulang saat gagal. Untuk layanan berumur panjang
yang membutuhkan "jika pekerja crash, jalankan yang baru", gunakan
`SupervisorHandle`.

### `spawn` tanpa `nursery` tetap sah {#a-spawn-without-a-nursery-is-still-legal}

`spawn` telanjang tanpa nursery yang melingkupinya mengembalikan `JoinHandle`
yang harus di-await oleh pemanggil. Ini tepat untuk penggabungan dua tugas
ad-hoc (`let h = spawn work(); ...; h.await;`) — tetapi membuat mustahil
untuk menjamin bahwa tugas tidak dapat hidup lebih lama daripada pemanggilnya.

### Nursery bersarang {#nesting-nurseries}

Nursery bagian dalam menggabungkan anak-anaknya sendiri. Ketika seorang anak
membuat nursery-nya sendiri, cakupan luar menunggu anak tersebut sebagai satu
tugas tunggal.

## Lihat juga {#see-also}

- **[async → nursery](/id/docs/stdlib/async)** — API lengkap.
- **[runtime → supervisi](/id/docs/stdlib/runtime)** — `Supervisor`.
- **[language/async-concurrency](/id/docs/language/async-concurrency)** —
  tata bahasa dan referensi normatif.
- **[Ketahanan (Resilience)](/id/docs/cookbook/resilience)** — percobaan ulang,
  pemutus sirkuit, bulkhead yang dilapiskan di atas nursery.
- **[Kanal (Channels)](/id/docs/cookbook/channels)** — untuk komunikasi
  antartugas di dalam nursery.
- **[Tutorial pipeline async](/id/docs/tutorials/async-pipeline)** —
  contoh berbentuk produksi.
