---
title: Dasar-dasar async / await
description: "Pemanggilan async eager, future eksplisit, tugas yang di-spawn, dan penanganan penyelesaian dengan benar."
locale: "id"
canonicalId: "cookbook/async-basics"
canonicalSha256: "bf631415de345f69"
slug: "/id/docs/cookbook/async-basics"
---

# Dasar-dasar async / await {#async-await-basics}

Implementasi saat ini memiliki jalur penyelesaian yang berbeda untuk pemanggilan `async fn`,
nilai eksplisit yang mengimplementasikan `Future`, dan tugas yang dibuat dengan
`spawn`. Batasan di bawah ini penting saat menyusun keduanya. Untuk sintaksnya, lihat
[Async dan Konkurensi](/id/docs/language/async-concurrency).

## Sebuah `async fn` {#an-async-fn}

**Batasan implementasi saat ini:** memanggil `async fn` menjalankan badannya
secara eager dan mengembalikan hasilnya. Penurunan (lowering) tidak membuat
future tertunda yang menunggu `.await` untuk memulai. Pengubah `async`
mengizinkan titik await di dalam fungsi; ia tidak menunda efek samping
pemanggilan tersebut.

Blok `spawn` menempatkan operasi ke dalam tugas anak. Melakukan await pada
handle tugas kata kunci tersebut mengambil hasil tugas tersebut:

```verum
async fn double(value: Int) -> Int {
    print("double ran");
    value * 2
}

fn main() {
    print("before call");
    let value: Int = double(21);
    print("after call");
    assert(value == 42);

    let handle = spawn { double(3).await };
    let completed = handle.await;
    assert(completed == 6);
    print("async-basics: ok");
}
```

Keluaran yang diharapkan:

```text
before call
double ran
after call
double ran
async-basics: ok
```

Pemanggilan `double` pertama berjalan sebelum `after call` dicetak. Yang kedua
berjalan di dalam blok yang di-spawn. `.await` pada pemanggilan async langsung adalah titik
serah (yield point) di sekitar nilai yang dihitung secara eager; `.await` pada handle kata kunci
menunggu tugas anak. Lihat
[semantik pemanggilan async](/id/docs/language/async-concurrency#async-functions)
dan [penangan await kata kunci](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/interpreter/dispatch_table/handlers/async_nursery.rs).

## Menjalankan future eksplisit {#driving-an-explicit-future}

Future eksplisit mengimplementasikan `core.async.future.Future`. Metode `poll`-nya
mengembalikan `Poll.Pending` selama pekerjaan masih berlangsung dan `Poll.Ready(output)`
ketika selesai. `.await` menghasilkan tipe `Output` terkait; keluaran
tersebut dapat berupa `Result`.

Hal ini berbeda dengan menetapkan hasil pemanggilan async eager ke sebuah
variabel. Menambahkan anotasi protokol `Future` tidak menunda pemanggilan
`async fn` yang bersifat eager.

`block_on` (`core.async.executor.block_on`) adalah API eksekutor untuk
future eksplisit. Jangan meneruskan hasil async yang sudah dihitung dengan harapan
eksekutor akan menjalankan efek samping sebelumnya. Periksa
[batasan eksekutor](/id/docs/stdlib/async#localexecutor) sebelum memilih
jalur tersebut; `block_on` dan API eksekutor eksplisit tidak memiliki cakupan
tervalidasi yang sama seperti contoh kata kunci di atas.

## Hasil tugas dan galat join {#task-results-and-join-errors}

Implementasi saat ini mengekspos dua jalur penyelesaian yang berbeda:

| Nilai yang di-await | Nilai penyelesaian |
|---|---|
| Handle yang disimpulkan dari kata kunci `spawn` | Hasil badan tugas `T` pada jalur kata kunci saat ini. Jika badan mengembalikan `Result<T, E>`, itulah hasil yang Anda terima. |
| Pustaka `core.async.task.JoinHandle<T>` melalui implementasi `Future` yang dideklarasikan | `Result<T, JoinError>`. Jika `T` sudah berupa `Result<Value, WorkError>`, penyelesaian memiliki dua lapisan `Result`. |

Pustaka `core.async.task.spawn(future)` menjadwalkan nilai `Future + Send`
yang diberikan ke `AsyncRuntime` aktif (`current_runtime()`)
dan mengembalikan `JoinHandle<F.Output>`. Memanggil `core.async.task.spawn`
di luar `AsyncRuntime` aktif akan memicu panic secara eksplisit. Sebaliknya,
contoh yang dapat dijalankan di atas menggunakan kata kunci `spawn { ... }`, yang berjalan pada
jalur tugas kata kunci kompilator dan menghasilkan `T` secara langsung.

Untuk kontrak pustaka `JoinHandle<T>`, `Result.Ok(Result.Ok(value))`
adalah keberhasilan aplikasi, `Result.Ok(Result.Err(error))` adalah penolakan
aplikasi, dan `Result.Err(JoinError.Cancelled)` atau
`Result.Err(JoinError.Panicked)` adalah kegagalan join. Kedua varian `JoinError`
tersebut tidak memiliki payload. Metode pembatalannya adalah `cancel()`.

**Batasan yang diketahui:** representasi tugas kata kunci dan rekaman
pustaka `JoinHandle<T>` tidak dapat dipertukarkan. Anotasi eksplisit,
bidang rekaman, dan pembungkus generik yang diimpor dapat memilih jalur
pemeriksaan atau await yang berbeda. Jangan tambahkan anotasi handle pustaka ke
tugas kata kunci untuk memperoleh pembatalan atau lapisan galat tambahan. Secara
khusus, kegagalan tugas kata kunci tidak dijamin tiba sebagai
`JoinError` hanya karena varian tersebut dideklarasikan di pustaka. Perbedaan
ini terlihat pada
[aturan await pemeriksa](https://github.com/verum-lang/verum/blob/main/crates/verum_types/src/infer/expr.rs),
[penurunan await](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/codegen/expressions.rs),
dan [implementasi tugas pustaka](https://github.com/verum-lang/verum/blob/main/core/async/task.vr).

Handle kata kunci dapat dikumpulkan dalam daftar yang disimpulkan, seperti yang diinisialisasi
dengan `let mut pending = List.new()`. Pertahankan tipe handle yang disimpulkan alih-alih
menganotasi koleksi dengan rekaman pustaka yang tidak terkait.

Saat mengumpulkan hasil tugas, konsumsi setiap handle satu kali. Jika operasi Anda
harus menyelesaikan setiap tugas anak sebelum meng-commit data, simpan kegagalan sambil
meng-join tugas anak yang tersisa, lalu putuskan apakah akan meng-commit. Mengembalikan
pada galat aplikasi pertama tidak memastikan bahwa tugas saudara telah
selesai. Contoh yang hanya berhasil tidak membuktikan pembersihan panic atau pembatalan;
validasi jalur-jalur tersebut dalam mode eksekusi yang Anda terapkan.

## Batas waktu dan pembatalan {#timeouts-and-cancellation}

Argumen dievaluasi sebelum fungsi menerimanya. Meneruskan pemanggilan async
eager ke `timeout`, `join`, atau kombinator future lainnya tidak
membuat pemanggilan tersebut menjadi lazy. Gunakan future eksplisit atau bentuk operasi-tertunda
terdokumentasi dari API ketika batas tersebut harus melingkupi operasi.
Bahkan pemanggilan pemblokiran yang tertunda memerlukan mekanisme interupsi atau
polling kooperatif agar batas waktu dapat menghentikan pekerjaannya.

Sebuah `.await` bukanlah pemeriksaan pembatalan universal. Pembatalan dan
pembersihan bergantung pada operasi, eksekutor, dan backend. Jauhkan pekerjaan
pemblokiran dari bagian kritis, dan hindari menahan kunci saat menunggu
I/O yang tidak terkait. Lihat
[API pembatalan](/id/docs/stdlib/async#cancellation) dan
[batasan masa hidup guard](/id/docs/language/async-concurrency#mutex-rwlock).

## Hasil yang dibuang {#discarded-results}

Membuang hasil pemanggilan async eager tetap menjalankan badannya. Membuang
future eksplisit tidak menjalankan implementasi `poll`-nya, dan membuang
handle tugas tidak memastikan bahwa tugas anaknya selesai. Tangani hasil
aplikasi dan pertahankan future atau handle tugas yang relevan hingga
persyaratan penyelesaian operasi Anda terpenuhi.

## Lihat juga {#see-also}

- [Async dan Konkurensi](/id/docs/language/async-concurrency) — sintaks dan batas eksekusi.
- [`core.async`](/id/docs/stdlib/async) — tanda tangan API dan batasan backend.
- [Nursery](/id/docs/cookbook/nursery) — cakupan tugas.
- [Kanal](/id/docs/cookbook/channels) — komunikasi antar tugas.
- [Generator](/id/docs/cookbook/generators) — `fn*` dan `async fn*`.
