---
sidebar_position: 9
title: Sistem Konteks (DI)
description: Merefaktor fungsi yang bergantung pada state global yang berantakan menjadi kode berbasis konteks yang bersih dan mudah diuji.
locale: "id"
canonicalId: "tutorials/context-system"
canonicalSha256: "14a76e5bba3724dd"
slug: "/id/docs/tutorials/context-system"
---

# Tutorial: Sistem Konteks {#tutorial-context-system}

Sistem konteks Verum menggantikan *state* global ambien, variabel lokal *thread*,
dan kerangka injeksi dependensi dengan mekanisme yang **bertipe, eksplisit,
dan diperiksa pada waktu kompilasi**.

Tutorial ini mengambil sebuah fungsi yang ditulis dengan gaya "global implisit"
dan merefaktornya langkah demi langkah. Pada akhirnya Anda akan memiliki
fungsi yang bersih dengan seluruh dependensinya tercantum dalam tanda tangan
fungsi — serta pengujian yang tidak memerlukan kerangka *mocking* apa pun.

**Waktu: 30 menit.**

**Prasyarat:** [Hello, World](/id/docs/getting-started/hello-world).

## Titik awal — kekacauan yang sudah tidak asing {#the-starting-point-a-familiar-mess}

```verum
// KODE BURUK — hanya sebagai ilustrasi

static mut GLOBAL_LOGGER: Maybe<Shared<Logger>> = Maybe.None;
static mut GLOBAL_DB:     Maybe<Shared<Database>> = Maybe.None;

fn order_total(order_id: Int) -> Float {
    // global implisit:
    let logger = unsafe { GLOBAL_LOGGER.clone().unwrap() };
    let db     = unsafe { GLOBAL_DB.clone().unwrap() };

    logger.info(f"computing total for order {order_id}");
    let order = db.find_order(order_id).unwrap();
    let mut total = 0.0;
    for item in &order.items {
        total = total + item.price * item.quantity.to_float();
    }
    logger.info(f"order {order_id} total = {total}");
    total
}
```

Permasalahannya:

- **`static mut`** — *state* implisit, tersembunyi dari tanda tangan fungsi,
  sulit diuji.
- **`unsafe`** untuk mengaksesnya — kompilator tidak tahu apa yang terjadi.
- **`.unwrap()`** — jika variabel global belum diinisialisasi, fungsi akan
  mengalami *panic* saat *runtime*.
- **Pengujian memerlukan reset global** — setiap pengujian berisiko merusak
  *state* pengujian lain.

Mari kita perbaiki.

## Langkah 1 — Mendefinisikan tipe domain dan dependensi {#step-1-define-the-domain-types-and-dependencies}

Mulailah dengan rekaman domain dan galat yang digunakan bersama di seluruh aplikasi:

```verum
// src/lib.vr
@derive(Clone, Debug)
public type Item is {
    price:    Float,
    quantity: Int,
};

@derive(Clone, Debug)
public type Order is {
    id:    Int,
    items: List<Item>,
};

@derive(Debug)
public type DbError is ConnectionLost | WriteFailed(Text);

@derive(Debug)
public type Error is OrderNotFound(Int) | Database(DbError);
```

Sekarang deklarasikan `Logger` dan `Database` sebagai protokol konteks agar aplikasi
dapat memasok implementasi konkret untuk masing-masing (bentuk yang setara
`context type Logger is protocol { ... };` memiliki semantik yang identik).
Perhatikan bahwa `core.context.standard` menyertakan konteks `Logger` dan
`Database` serbaguna; di sini kita mendefinisikan protokol konteks khusus
domain yang disesuaikan untuk rekaman `Order`.

```verum
public context protocol Logger {
    fn info(&self, msg: Text);
    fn warn(&self, msg: Text);
    fn error(&self, msg: Text);
}

public context protocol Database {
    fn find_order(&self, id: Int) -> Maybe<Order>;
    fn save(&self, order: &Order) -> Result<(), DbError>;
}
```

Setiap deklarasi memberikan kontrak metode bagi implementasi dan memberi
pemanggil nama untuk diminta menggunakan `using`. Pada `provide`, kompilator
memeriksa apakah nilai yang dipasok mengimplementasikan protokol yang dipilih.

## Langkah 2 — Mendeklarasikan dependensi dalam tanda tangan fungsi {#step-2-declare-the-dependencies-in-the-signature}

```verum
public fn order_total(order_id: Int) -> Result<Float, Error>
    using [Database, Logger]
{
    Logger.info(f"computing total for order {order_id}");
    let order = Database.find_order(order_id)
        .ok_or(Error.OrderNotFound(order_id))?;
    let mut total = 0.0;
    for item in &order.items {
        total = total + item.price * item.quantity.to_float();
    }
    Logger.info(f"order {order_id} total = {total}");
    Result.Ok(total)
}
```

Tanpa variabel global. Tanpa `unsafe`. Tanpa `.unwrap()`. Tanda tangan
fungsi kini menyatakan kebenaran utuh tentang apa yang dibutuhkan oleh fungsi
tersebut.

## Langkah 3 — Mengimplementasikan konteks {#step-3-implement-the-contexts}

`core.sync.mutex.Mutex.lock()` bersifat sinkron dan mengembalikan
`Result<MutexGuard<T>, PoisonError<MutexGuard<T>>>`. Akses `Mutex` bagian
dalam melalui `Shared.get()`.

```verum
mount core.base.memory.Shared;
mount core.sync.mutex.Mutex;

public type ConsoleLogger is { prefix: Text };

implement Logger for ConsoleLogger {
    fn info(&self, msg: Text) {
        print(f"[{self.prefix} INFO] {msg}");
    }
    fn warn(&self, msg: Text) {
        print(f"[{self.prefix} WARN] {msg}");
    }
    fn error(&self, msg: Text) {
        print(f"[{self.prefix} ERR] {msg}");
    }
}

public type MemoryDatabase is {
    orders: Shared<Mutex<Map<Int, Order>>>,
};

implement MemoryDatabase {
    public fn seeded_with(orders: List<Order>) -> MemoryDatabase {
        let mut map: Map<Int, Order> = Map.new();
        for order in orders {
            map.insert(order.id, order);
        }
        MemoryDatabase { orders: Shared.new(Mutex.new(map)) }
    }
}

implement Database for MemoryDatabase {
    fn find_order(&self, id: Int) -> Maybe<Order> {
        let guard = self.orders.get().lock().unwrap();
        match (*guard).get(&id) {
            Maybe.Some(order) => Maybe.Some(order.clone()),
            Maybe.None => Maybe.None,
        }
    }
    fn save(&self, order: &Order) -> Result<(), DbError> {
        let mut guard = self.orders.get().lock().unwrap();
        (*guard).insert(order.id, order.clone());
        Result.Ok(())
    }
}
```

Dua implementasi konkret — satu mencatat ke konsol, satu lagi menyimpan
pesanan di memori. Anda dapat dengan mudah mengimplementasikan `Logger`
untuk pencatat berkas, penangan syslog, atau *sink* yang membuang keluaran.

## Langkah 4 — Menyediakan konteks pada titik masuk {#step-4-provide-at-the-entry-point}

```verum
fn main() {
    let logger = ConsoleLogger { prefix: "app" };
    let db     = MemoryDatabase.seeded_with(List.from([
        Order { id: 42, items: List.from([
            Item { price: 10.0, quantity: 2 },
            Item { price: 5.0,  quantity: 3 },
        ])},
    ]));

    provide Logger = logger,
            Database = db {
        match order_total(42) {
            Result.Ok(total) => print(f"total: {total}"),
            Result.Err(e)    => print(f"error: {e:?}"),
        }
    }
}
```

`provide A = x, B = y { ... }` untuk multi-konteks menerima pengikatan yang
dipisahkan koma dan satu blok wajib. Untuk satu konteks Anda dapat menulis
`provide Logger = logger;` (aktif hingga akhir blok yang melingkupinya),
`provide Logger = logger { ... }`, atau `provide Logger = logger in { ... }`.
Di dalam cakupan tersebut, fungsi apa pun yang mendeklarasikan `using [Context]`
akan mengambil nilai yang disediakan.

## Langkah 5 — Pengujian tanpa kerangka mocking {#step-5-tests-no-mocking-framework}

```verum
// tests/order_test.vr
mount my_project.*;
mount core.base.memory.Shared;
mount core.sync.mutex.Mutex;

type TestLog is {
    messages: Shared<Mutex<List<Text>>>,
};

implement Clone for TestLog {
    fn clone(&self) -> TestLog {
        TestLog { messages: self.messages.clone() }
    }
}

implement Logger for TestLog {
    fn info(&self, msg: Text) {
        let mut guard = self.messages.get().lock().unwrap();
        (*guard).push(f"INFO: {msg}");
    }
    fn warn(&self, msg: Text) { }
    fn error(&self, msg: Text) { }
}

@test
fn test_order_total() {
    let log = TestLog { messages: Shared.new(Mutex.new(List.new())) };
    let db  = MemoryDatabase.seeded_with(List.from([
        Order { id: 42, items: List.from([
            Item { price: 10.0, quantity: 2 },
            Item { price: 5.0,  quantity: 3 },
        ])},
    ]));

    provide Logger = log.clone(),
            Database = db {
        let total = order_total(42).unwrap();
        assert_eq(total, 35.0);
    }

    let messages = (*log.messages.get().lock().unwrap()).clone();
    assert_eq(messages.len(), 2);
    assert(messages[0].contains("computing total"));
}
```

Tanpa `when(x).thenReturn(y)`. Tanpa `@MockBean`. Tanpa hierarki pewarisan
*fixture* pengujian. Cukup nilai biasa dan `provide`.

## Langkah 6 — Lanjutan: konteks negatif untuk pembuktian kemurnian {#step-6-advanced-negative-contexts-for-purity-proofs}

Fungsi dapat **mendeklarasikan konteks mana yang ditolak penggunaannya**
dengan `!`:

```verum
context IO {
    fn write(msg: Text);
}

fn sum(xs: &List<Int>) -> Int using [!IO] {
    let mut total = 0;
    let mut i = 0;
    while i < xs.len() {
        total = total + xs[i];
        i = i + 1;
    }
    total
}
```

Jika `sum` memanggil fungsi apa pun yang klausa `using`-nya menyertakan `IO`,
kompilator akan menolaknya. Setiap nama yang dikecualikan harus merujuk pada
konteks yang dideklarasikan dalam cakupan (nama yang tidak dideklarasikan
ditolak dengan `error<E605>: undefined context`), sehingga kesalahan ketik
tidak dapat diam-diam tampak seperti jaminan. Perhatikan bahwa `IO` di atas
adalah konteks yang dideklarasikan aplikasi — properti komputasional yang
disimpulkan kompilator (`Pure`, `IO`, `Async`, `Fallible`, `Mutates`) dilacak
secara terpisah dan tidak pernah muncul dalam `using`.

## Langkah 7 — Lanjutan: konteks bersyarat {#step-7-advanced-conditional-contexts}

Fitur opsional (*opt-in*) melalui flag waktu kompilasi:

```verum
type Data  is { key: Text };
type Value is { body: Text };

context protocol QueryStore {
    fn query(&self, x: &Data) -> Value;
}

context protocol Cache {
    fn get(&self, key: &Text) -> Maybe<Value>;
}

context protocol Metrics {
    fn increment(&self, name: &Text);
}

fn fast_path(x: &Data) -> Value
    using [QueryStore,
           Cache if cfg.cache,
           Metrics if cfg.metrics]
{
    if cfg.cache {
        if let Maybe.Some(v) = Cache.get(&x.key) { return v; }
    }
    let result = QueryStore.query(x);
    if cfg.metrics {
        Metrics.increment(&"db_hits");
    }
    result
}
```

Bangun tanpa `--features cache` maka persyaratan `Cache` akan hilang; bangun
dengan `--features cache`, dan pemanggil wajib menyediakan `Cache`.

## Langkah 8 — Memilih identitas konteks {#step-8-choose-context-identities}

Misalkan sebuah pesanan harus ditulis ke basis data utama dan replika dalam
satu operasi. Beri setiap peran deklarasi konteksnya sendiri dan wajibkan
keduanya dalam tanda tangan operasi tersebut. Penyedia dapat menghubungkan
setiap peran ke basis data yang berbeda.

Gunakan alias seperti `Database as db` (atau `db: Database`) untuk memilih
nama lokal bagi suatu dependensi. Dua alias dari deklarasi yang sama berbagi
satu slot *runtime*.

## Apa yang telah Anda pelajari {#what-you-learned}

- Cara **mengekstrak *state* implisit** menjadi konteks bertipe.
- Cara `using [...]` menjadikan dependensi bagian dari tanda tangan fungsi.
- Cara `provide` menyuntikkan implementasi konkret.
- Cara sistem konteks membuat **pengujian menjadi lugas** — cukup sediakan
  nilai yang berbeda.
- Cara konteks negatif (`!IO`) mengecualikan konteks tertentu pada waktu
  kompilasi.
- Cara konteks bersyarat (`X if cfg.flag`) menyediakan DI berbasis *feature-flag*.
- Kapan dependensi independen memerlukan deklarasi konteks yang terpisah.

## Langkah selanjutnya {#where-to-go-next}

- **[language/context-system](/id/docs/language/context-system)** — referensi
  normatifnya.
- **[language/capability-types](/id/docs/language/capability-types)** —
  pelemahan kapabilitas tingkat tipe `Database with [Read]`.
- **[`stdlib/context`](/id/docs/stdlib/context)** — tipe `Provider`,
  `Scope`, dan `ContextError`.
- **[tutorials/async-pipeline](/id/docs/tutorials/async-pipeline)** —
  propagasi konteks melintasi batas asinkron.
- **[tutorials/http-service](/id/docs/tutorials/http-service)** — layanan
  nyata yang dibangun dengan pendekatan *context-first*.
