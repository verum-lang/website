---
title: Berbagi status lintas tugas
description: "Mutex, RwLock, aktor, kanal — pilih yang tepat."
locale: "id"
canonicalId: "cookbook/shared-state"
canonicalSha256: "c8491e457eaa496e"
slug: "/id/docs/cookbook/shared-state"
---

# Berbagi status lintas tugas {#sharing-state-across-tasks}

Anda memiliki satu bagian status logis; beberapa tugas perlu membaca atau
menulisnya. Primitif mana yang cocok?

:::caution{title="Masa hidup penjaga mutex masih belum lengkap"}

Penerima atomik yang dibungkus `Shared` mempertahankan nilai atomik yang
tersimpan dalam eksekusi interpreter maupun native. Pemeriksaan tersebut
mencakup identitas penerima primitif, bukan setiap komposisi konkuren di
bawah ini.

Kepemilikan dan pembersihan penjaga mutex masih berbeda antara interpreter dan
AOT native: sebuah kunci dapat dilepaskan terlalu cepat atau tetap tertahan
setelah keluar dari cakupan. Perlakukan contoh berbasis mutex sebagai panduan
API hingga perilaku masa hidupnya yang lengkap terverifikasi. Lihat
[keterbatasan sinkronisasi](/id/docs/stdlib/sync).
:::

## Mulai cepat {#quick-start}

Bagikan konfigurasi baca-saja dengan `Shared<T>` dan pencacah mutabel bebas-kunci
lintas klon dengan `Shared<AtomicInt>`:

```verum
mount core.sync.atomic.{AtomicInt, MemoryOrdering};

fn main() {
    let frozen: Shared<Int> = Shared.new(8080);
    let frozen_copy = frozen.clone();
    assert_eq(*frozen_copy, 8080);

    let hits = Shared.new(AtomicInt.new(0));
    let worker = hits.clone();
    hits.fetch_add(1, MemoryOrdering.SeqCst);
    worker.fetch_add(4, MemoryOrdering.SeqCst);
    assert_eq(hits.load(MemoryOrdering.SeqCst), 5);
    assert_eq(worker.load(MemoryOrdering.SeqCst), 5);
    print(f"shared-state ok: port={*frozen}, hits={hits.load(MemoryOrdering.SeqCst)}");
}
```

## Matriks keputusan {#the-decision-matrix}

| Status | Kontensi | Gunakan |
|---|---|---|
| Baca-saja, dibekukan sejak awal | — | `Shared<T>` (tanpa kunci) |
| Mayoritas baca, jarang tulis | Rendah | `Shared<RwLock<T>>` |
| Baca-tulis, CAS sederhana | — | `AtomicU64` / `AtomicBool` / `AtomicPtr<T>` |
| Baca-tulis, bagian kritis singkat | Rendah–sedang | `Shared<Mutex<T>>` |
| Baca-tulis, bagian kritis panjang | Berapa pun | Aktor melalui `channel` |
| Log tambah-saja (append-only) | Tinggi | `channel` / `broadcast_channel` (jika banyak pembaca) |
| Akumulator multipenulis | Tinggi | Atomik + fan-in |

---

## `Shared<T>` — dibekukan sejak awal {#shared-frozen-at-start}

```verum
let cfg = Shared.new(load_config()?);
for _ in 0..num_workers {
    let c = cfg.clone();
    spawn async {
        use_config(&c);          // tak dapat diubah; tanpa kunci
    };
}
```

Opsi paling murah. Gunakan kapan pun data tidak pernah berubah setelah dibuat.

---

## `Shared<Mutex<T>>` — bagian kritis singkat {#shared-short-critical-sections}

```verum
mount core.sync.{Mutex};

let state = Shared.new(Mutex.new(Counter { value: 0 }));

let c = state.clone();
spawn async {
    for _ in 0..1000 {
        let mut g = c.get().lock().unwrap();
        g.value += 1;
    }
};
```

`Mutex.lock()` bersifat sinkron dan mengembalikan
`Result<MutexGuard<T>, PoisonError<MutexGuard<T>>>`. **Aturan**: bagian kritis
tidak boleh melintasi titik `.await`. Jika perlu menunggu I/O atau future lain
sambil memiliki status, gunakan aktor sebagai gantinya.

---

## `Shared<RwLock<T>>` — mayoritas baca {#shared-read-mostly}

```verum
mount core.sync.{RwLock};

let cache = Shared.new(RwLock.new(Map<Text, Value>.new()));

async fn get_or_compute(cache: &Shared<RwLock<Map<Text, Value>>>, key: &Text) -> Value {
    // Jalur cepat: kunci pembaca (sinkron)
    {
        let r = cache.get().read().unwrap();
        if let Maybe.Some(v) = r.get(key.clone()) { return v; }
    }
    // Jalur lambat: hitung tanpa memegang kunci, lalu peroleh kunci penulis
    let v = compute_slow(key).await;
    let mut w = cache.get().write().unwrap();
    w.insert(key.clone(), v.clone());
    v
}
```

Banyak pembaca bersamaan; tepat satu penulis. `core.sync.RwLock` menggunakan
keadilan preferensi-penulis — pembaca yang masuk mengalah saat penulis sedang
mengantre.

---

## Atomik — penghitung / penanda bebas-kunci {#atomics-lock-free-counters-flags}

```verum
mount core.sync.{AtomicU64, AtomicBool, MemoryOrdering};
mount core.async.timer.{sleep};

let counter = Shared.new(AtomicU64.new(0));
let stopped = Shared.new(AtomicBool.new(false));

spawn async {
    while !stopped.get().load(MemoryOrdering.Acquire) {
        counter.get().fetch_add(1, MemoryOrdering.Relaxed);
        sleep(10.millis()).await;
    }
};
```

`MemoryOrdering.Relaxed` untuk penghitung tanpa batasan pengurutan lintas utas;
`Acquire`/`Release` untuk jabat tangan (handshake). Jika ragu, gunakan `SeqCst`
— itu aman; perlemah hanya setelah melakukan profiling.

---

## Aktor — bagian kritis panjang {#actor-long-critical-sections}

Alih-alih mengunci, serahkan status kepada tugas khusus dan berkomunikasi
melalui kanal:

```verum
mount core.async.channel.{bounded, oneshot, Sender, Receiver, OneshotSender};

type Req is
    | Get { key: Text, reply: OneshotSender<Maybe<Value>> }
    | Put { key: Text, value: Value }
    | Shutdown;

async fn actor_loop(mut rx: Receiver<Req>) {
    let mut store: Map<Text, Value> = Map.new();
    while let Maybe.Some(req) = rx.recv_fut().await {
        match req {
            Req.Get { key, reply } => {
                let _ = reply.send(store.get(key));
            }
            Req.Put { key, value } => {
                store.insert(key, value);
            }
            Req.Shutdown => break,
        }
    }
}

// Klien
fn start_actor() -> ActorHandle {
    let (tx, rx) = bounded<Req>(128);
    let _task = spawn actor_loop(rx);
    ActorHandle { tx }
}

type ActorHandle is { tx: Sender<Req> };

implement ActorHandle {
    async fn get(&self, key: &Text) -> Maybe<Value> {
        let (reply, wait) = oneshot<Maybe<Value>>();
        self.tx.send_async(Req.Get { key: key.clone(), reply }).await.unwrap();
        wait.await.unwrap()
    }
    async fn put(&self, key: Text, value: Value) {
        self.tx.send_async(Req.Put { key, value }).await.unwrap();
    }
}
```

Keuntungan:

- Tidak ada kontensi kunci — permintaan mengantre.
- Operasi asinkron sembarang di dalam aktor (panggilan DB, dll.).
- Mutasi status terurut secara linear pada aktor.
- Mudah menukar implementasi untuk pengujian.

Pertukaran: satu latensi bolak-balik (round-trip) per operasi.

---

## Jebakan — `await` di dalam mutex {#pitfall-await-inside-a-mutex}

Karena `core.sync.Mutex` adalah kunci sinkron berbasis futex, menahan
penjaganya melintasi `.await` akan menyerikan pemanggil dan dapat memacetkan
atau men-deadlock eksekutor:

```verum
// JANGAN LAKUKAN INI
let mut guard = mu.lock().unwrap();
let response = fetch_remote(&url).await?;     // memblokir pemanggil melintasi await!
guard.commit(response);
```

Ambil yang Anda butuhkan, drop penjaganya, lalu `await`:

```verum
type ClientState is { url: Text, last: Maybe<Response> };

implement ClientState {
    fn build_request(&self) -> Request { Request { url: self.url.clone() } }
    fn commit(&mut self, resp: Response) { self.last = Maybe.Some(resp); }
}

let req = {
    let g = mu.lock().unwrap();
    g.build_request()
};
let response = fetch_remote(&req.url).await?;
{
    let mut g = mu.lock().unwrap();
    g.commit(response);
}
```

---

## Jebakan — deadlock akibat urutan penguncian {#pitfall-deadlock-from-lock-ordering}

Dua kunci + dua tugas + urutan perolehan berlawanan = deadlock. Mitigasi:

- Tetapkan **urutan penguncian kanonik** (dokumentasikan!). Semua tugas
  memperoleh kunci dalam urutan yang sama.
- Utamakan **satu kunci** (atau aktor) daripada banyak kunci.
- Gunakan `try_lock` dengan percobaan ulang jika harus memperoleh beberapa kunci.

---

## Lihat juga {#see-also}

- **[sync](/id/docs/stdlib/sync)** — atomik, mutex, rwlock, condvar.
- **[async → channels](/id/docs/stdlib/async#channels)** — primitif komunikasi
  aktor.
- **[Performance](/id/docs/guides/performance)** — ketika penguncian menjadi
  hambatan.
