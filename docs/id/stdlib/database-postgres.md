---
sidebar_position: 42
title: "core.database.postgres — driver PostgreSQL Verum murni"
description: "Implementasi Verum murni dari protokol wire PostgreSQL v3 — tanpa libpq, tanpa shim FFI. Transaksi afin, pembatalan kueri, LISTEN/NOTIFY, streaming COPY, autentikasi SCRAM-SHA-256, protokol yang diperluas dengan singgahan prepared-statement."
status: partial
status_detail: "Cincin 5 (domain). Cakupan interpreter di core-tests/database/postgres mencakup auth/scram, adapter, base_backup, composite_registry, config, connection, copy, error, extended, migrations, notify, pg_prepared_session, pg_stmt_cache, pgoutput, pipeline, pool, async_pool, replication, replication_tracker, row, stmt_cache, transaction, typed_database, typed_row, wire/*, dan async_{base_backup, connection, copy, listener, pgoutput, pgoutput_buffered, pgoutput_typed, replication, typed_database}; I/O jaringan langsung dan paritas AOT native memerlukan validasi terpisah."
locale: "id"
canonicalId: "stdlib/database-postgres"
canonicalSha256: "faa7ffa88eddb21f"
slug: "/id/docs/stdlib/database-postgres"
---

# `core.database.postgres` — driver PostgreSQL Verum murni {#core-database-postgres-pure-verum-postgresql-driver}

**Cincin 5 (`domain`) — Driver protokol wire PostgreSQL v3 Verum murni**

`core.database.postgres` — dengan nama kode **spindle (backend postgres)** —
adalah implementasi Verum murni dari protokol wire v3 PostgreSQL.
Encoder dan decoder protokol ditulis dalam Verum, tanpa shim FFI
`libpq`. Hal ini tidak menghapus ketergantungan pada
[runtime jaringan](./net.md) yang mendasarinya.

Adapter ini mengimplementasikan protokol lintas-vendor yang didefinisikan dalam
`core.database.common.protocol` (`Adapter`, `Connection`, `Transaction` afin,
`Pool`, `Row`, `Params`) sehingga kode handler bersifat portabel
di seluruh backend SQLite / Postgres / MySQL — lihat
[tabel kapabilitas lintas-vendor](./database#postgres-mysql-parity-surface).

## Memilih permukaan driver PostgreSQL {#choosing-a-postgres-driver-surface}

| Kebutuhan | Gunakan | Permukaan utama |
| --- | --- | --- |
| Kueri koneksi-tunggal sinkron, autentikasi SCRAM, dan pooling eksplisit | `core.database.postgres.{connection, pool}` | `PgConfig`, `connect`, `PgConnection`, `PgPool`, `PgRow` (`Row`), `cancel_running_query` |
| Kueri asinkron non-pemblokiran, pool koneksi, dan handle basis data bertipe | `core.database.postgres.{async_connection, async_pool, async_typed_database}` | `AsyncPgConnection`, `AsyncPgPool`, `AsyncPgPoolGuard`, `async_database_from_pool`, `AsyncPgPreparedSession` |
| Transaksi ACID eksplisit atau bercakupan callback serta savepoint | `core.database.postgres.transaction` | `with_transaction`, `PgTransaction`, `PgTxOpts`, `AsyncPgTxScope`, `savepoint` |
| Prepared statement berthroughput tinggi, pipelining sisi klien, dan `COPY` massal | `core.database.postgres.{extended, pipeline, copy}` | `PgStmtCache`, `PgPipeline`, `PipelineHandle`, `copy_in`, `copy_out` |
| Notifikasi pub/sub waktu nyata (`LISTEN`/`NOTIFY`), cadangan dasar, dan CDC logis | `core.database.postgres.{notify, async_listener, async_base_backup, replication, pgoutput}` | `NotifyDispatcher`, `AsyncPgListener`, `AsyncBaseBackupSession`, `AsyncPgReplicationConnection`, `decode_pgoutput`, `LsnTracker` |
| Kode netral-vendor yang portabel di seluruh SQLite, PostgreSQL, dan MySQL | [`core.database.common`](./database) | `Adapter`, `Connection`, `Transaction`, `Pool`, `DbError` |

## Mulai cepat {#quick-start}

### Pembuat konfigurasi murni (dapat dijalankan tanpa server basis data) {#pure-pg-config}

```verum
mount core.database.postgres.{PgConfig};

fn main() {
    let cfg = PgConfig.new("localhost", 5432, "alice", "secret", "prod")
        .with_application_name("verum-app")
        .with_connect_timeout_ms(5000);
    let dev = PgConfig.local_dev();
    let label = cfg.target_label();
    assert(label.contains("localhost"));
    assert(!dev.target_label().is_empty());
    print(f"pg config ok: {label}\n");
}
```

### Menghubungkan dan menjalankan kueri {#connecting-and-querying}

```verum
mount core.database.common.error.DbError;
mount core.database.postgres.{PgConfig, connect};

fn ping_postgres() -> Result<(), DbError> {
    let cfg = PgConfig.new("localhost", 5432, "alice", "secret", "prod")
        .with_application_name("verum-app")
        .with_connect_timeout_ms(5000);
    let mut conn = connect(&cfg)?;
    let _ = conn.simple_query(&"SELECT 1")?;
    Result.Ok(())
}
```

## Lapisan arsitektur {#architectural-layers}

```
┌─────────────────────────────────────────────────────────────┐
│ L7  API PUBLIK           PgConnection, PgTransaction        │
├─────────────────────────────────────────────────────────────┤
│ L6  SESI                 cancel, listen/notify, copy        │
├─────────────────────────────────────────────────────────────┤
│ L5  PROTOKOL DIPERLUAS   Parse / Bind / Execute / Sync;      │
│                          singgahan prepared per koneksi     │
├─────────────────────────────────────────────────────────────┤
│ L4  AUTENTIKASI          SCRAM-SHA-256-PLUS, channel bind   │
├─────────────────────────────────────────────────────────────┤
│ L3  FRAME WIRE           frontend / backend / tipe pesan    │
├─────────────────────────────────────────────────────────────┤
│ L2  TLS                  melalui core.net.tls               │
├─────────────────────────────────────────────────────────────┤
│ L1  TCP                  melalui core.net.tcp.TcpStream     │
└─────────────────────────────────────────────────────────────┘
```

## Membuka koneksi {#opening-a-connection}

Koneksi interpreter teks biasa mendukung autentikasi SCRAM, kueri
terpreparasi (prepared query), parameter biner dan teks, pemulihan galat SQL, serta penutupan eksplisit.
Autentikasi yang ditolak dan penolakan TLS juga melepaskan soket TCP-nya.

Validasi interpreter mencakup jalur penyimpanan PostgreSQL registri: penulisan
dan pembacaan lintas proses baru, byte tersimpan yang persis sama, percobaan ulang identik,
rekaman yang berkonflik, dan penulis yang bersaing di bawah peran penerbit terbatas.
Hal ini menetapkan perilaku penyimpanan yang teruji; penerbitan HTTP penuh, pemulihan
dari crash, dan penggunaan ulang sesi ter-pool yang berkelanjutan masih memerlukan validasi aplikasi.
Penerbitan registri berbasis PostgreSQL belum siap untuk produksi.
Kompilasi native masih menolak pembacaan larik terkemas (packed-array) lintas alur kendali.
Koneksi TLS memerlukan validasi ujung-ke-ujung terpisah.

```verum
mount core.database.postgres.{PgConfig, PgConnection, connect};

// `new` menerima lima bidang koneksi secara posisional.
let cfg = PgConfig.new("localhost", 5432, "alice", "secret", "prod")
    .with_application_name("reports")
    .with_connect_timeout_ms(5000);

// Atau, untuk instans lokal sementara:
let cfg = PgConfig.local_dev();

let mut conn = connect(&cfg)?;
let result = conn.simple_query(&"SELECT 1")?;
```

`PgConfig` yang dimiliki mengimplementasikan `Send` dan dapat dipindahkan ke thread yang membuka koneksi.

`AsyncPgPool.launch` menerima nilai maksimum positif dan nilai minimum antara
nol dan maksimum tersebut. Minimum nol memulai pool kosong dan menunda koneksi
pertama hingga checkout. Ukuran yang tidak valid mengembalikan galat adapter
`ASYNC_POOL` sebelum membuka koneksi.

Checkout `PgPool` sinkron memerlukan pelepasan (release) sehat atau pembuangan (discard)
secara eksplisit. Guard asinkron memiliki jalur pengembalian berbasis kanal yang terpisah; pembersihan
otomatis tidak ditetapkan oleh deklarasi afinnya. Lihat
[pool koneksi dan pelepasan](./database#connection-pools-and-release).

`async_database_from_pool(pool)` mengembalikan `Database<AsyncPgPool, DbReadWriteTx>`.
Mount `AsyncPgTransactions` dari `core.database.postgres` untuk memanggil `begin().await`
atau `begin_with_opts(&opts).await`. Keduanya mengembalikan `AsyncPgTxScope`. Jalankan pernyataan
pada `tx.conn_ref()` dan akhiri cakupan dengan `tx.commit().await` atau `tx.rollback().await`.

Mount `AsyncPgReadDatabase` untuk `query_simple` dan `AsyncPgWriteDatabase` untuk
`execute_simple`. Handle `DbRead` dapat melakukan kueri baris. Memulai transaksi memerlukan
`CanTx`, dan mengeksekusi penulisan memerlukan `CanWrite`.

## `PgTransaction` afin {#affine-pgtransaction}

`PgTransaction` mengikuti disiplin afin terdeklarasi yang sama dengan handle
SQLite: paling banyak satu penggunaan yang mengonsumsi, tanpa persyaratan `@must_consume`.
Pemanggil harus menyelesaikan transaksi manual melalui `commit_tx` atau `rollback_tx`
dan menangani galat; handle yang tidak digunakan tidak ditolak semata-mata karena bersifat
afin. Lihat [kepemilikan transaksi dan batas pembersihan](./database#affine-transaction).

`with_transaction` berupaya melakukan commit setelah callback mengembalikan `Ok`, atau
rollback upaya-terbaik setelah `Err`. Kegagalan rollback tidak menggantikan
galat badan asli. Pembersihan panic dan pembatalan tidak ditetapkan oleh
pembantu ini atau oleh deklarasi afinnya.

API transaksi asinkron mengembalikan `AsyncPgTransaction` setelah aktor koneksi
mengakui `BEGIN`. Commit dan rollback mengonsumsi token tersebut. Pembantu
transaksi dan savepoint mengembalikan galat adapter dengan kode
`ACTOR_CLOSED` jika kotak pesan menolak permintaan atau kanal balasan menutup.
Jika balasan hilang setelah pengiriman, pemanggil tidak dapat menyimpulkan hasil
basis data dari galat tersebut.

`core.database.postgres.async_connection.connect(&cfg, capacity).await` mengembalikan handle setelah server mencapai `ReadyForQuery`. Kloningnya mengirimkan permintaan ke sesi utama yang sama. `execute(&sql).await` mengembalikan tag perintah server. `cancel_running_query().await` membuka soket terpisah dan mengirimkan ID proses serta kunci rahasia dari `BackendKeyData`. Jika server mengabaikan kunci tersebut, pembatalan mengembalikan `CANCEL_NO_KEY`.

```verum
mount core.database.postgres.{
    PgTransaction, PgTxOpts,
    PgTkSerializable, PgAmReadOnly,
    begin_tx, begin_tx_with, begin_tx_serializable, begin_tx_read_only,
    commit_tx, rollback_tx,
    with_transaction, with_transaction_serializable,
    savepoint, release_savepoint, rollback_to_savepoint,
};

// Direkomendasikan — kombinator callback.
with_transaction(&mut conn, |c| {
    c.execute(&"INSERT INTO orders (id, total) VALUES (1, 100)")?;
    c.execute(&"UPDATE accounts SET balance = balance - 100 WHERE id = 1")?;
    Result.Ok(())
})?;
```

`PgTxOpts` menjaga bidang-bidangnya tetap privat dan membangun opsi transaksi melalui `pg_tx_opts_default()`, `.with_isolation(...)`, `.with_mode(...)`, dan `.with_deferrable(...)`:

| Opsi | Nilai |
|---|---|
| `isolation: PgTxKind` | `PgTkReadCommitted` (bawaan), `PgTkRepeatableRead`, `PgTkSerializable` |
| `mode: PgAccessMode` | `PgAmReadWrite` (bawaan), `PgAmReadOnly` |
| `deferrable: PgDeferrable` | `PgDfNone` (bawaan), `PgDfDeferrable`, `PgDfNotDeferrable` |

Pertahanan berlapis (defence-in-depth): `commit_tx` memeriksa `conn.tx_status()` (digerakkan oleh
setiap `ReadyForQuery` sisi server) dan menolak untuk dijalankan jika
koneksi berada dalam `TxFailedTransaction` (Postgres mewajibkan ROLLBACK
setelah galat) atau `TxIdle` (tidak ada transaksi yang berlangsung) — memunculkan
`DbMisuse(...)` alih-alih mengeluarkan NOTICE peringatan diam-diam.

`rollback_tx` mengembalikan `Ok` segera untuk `TxIdle`, di mana server telah
mengakhiri transaksi. Jika tidak, fungsi ini mengirim `ROLLBACK`, yang dapat
gagal. Kedua fungsi terminal mengonsumsi handle bahkan ketika mengembalikan
galat; pulihkan atau buang koneksi sebelum digunakan kembali alih-alih berupaya
menggunakan kembali token tersebut. Dalam kode manual, tangani galat kueri sebelum kembali
agar `?` dini tidak melewati upaya rollback.

## Pembatalan kueri {#query-cancellation}

Protokol Postgres §6.1.7: pembatalan harus berjalan melalui koneksi TCP *terpisah*
(soket asli ditahan sibuk oleh kueri yang sedang aktif). Driver menangkap
`(process_id, secret_key)` dari frame `BackendKeyData` saat startup dan menawarkan
dua titik masuk:

```verum
// Praktis — menggunakan backend_key yang tersimpan di koneksi.
conn.cancel_running_query(&"localhost", 5432)?;

// Mandiri — untuk pemanggil yang menyimpan tupel di luar PgConnection
// (reservasi pool, watchdog supervisor, pemutaran ulang log audit).
mount core.database.postgres.cancel_running_query_at;
cancel_running_query_at(&"localhost", 5432, pid, secret_key, Maybe.None)?;
```

Teruskan `Maybe.Some(local_addr)` untuk mengikat soket pembatalan ke titik akhir lokal.
Dengan `Maybe.None`, sistem operasi memilih alamat sumber. Kedua bentuk
menyelesaikan nama host dan port bersama-sama, termasuk literal IPv6. Pengembalian yang berhasil
berarti driver menulis permintaan lengkap. PostgreSQL tidak mengirim balasan
dan mungkin sudah menyelesaikan kueri tersebut.

`PgConnection.cancel_running_query` menggunakan IP lokal koneksi utama
dan cakupan antarmuka IPv6 bila tersedia. Sistem operasi mengalokasikan
port lokal terpisah untuk soket pembatalan sehingga sesi utama dapat
tetap terhubung.

## LISTEN / NOTIFY {#listen-notify}

```verum
// Berlangganan.
conn.listen(&"orders_channel")?;

// Terbitkan (meloloskan tanda kutip tunggal pada payload sesuai standar SQL).
conn.notify(&"orders_channel", &"order_id=42")?;

// Kuras semua entri NotificationResponse tingkat wire yang tertunda.
let pending = conn.take_notifications();
let _pending_count = pending.len();

// Blokir hingga setidaknya satu notifikasi tiba pada koneksi.
let batch = conn.wait_for_notification()?;
```

`NotificationResponse` adalah frame wire internal (bidang-bidangnya bersifat privat dan pengaksesnya bercakupan ke `core.database.postgres`). Untuk pub/sub tingkat aplikasi dengan bidang publik `channel`, `payload`, dan `sender_pid` pada `Notification`, gunakan `core.database.postgres.notify.NotifyDispatcher` / `NotificationStream` (sinkron) atau `connect_listener_async` / `AsyncPgListener` (asinkron, lihat [Listener asinkron dan cadangan dasar](#asynchronous-listeners-and-base-backups)).

Implementasi: `read_message` melakukan demultipleksing otomatis terhadap frame
`BmNotification(...)` ke dalam `conn.notifications` setiap kali server mendorongnya
di antara putaran kueri. Pemanggil tingkat lebih tinggi hanya melihat aliran respons
sinkron; notifikasi terakumulasi secara transparan.

## COPY FROM / TO — streaming massal {#copy-from-to-bulk-streaming}

5–10× lebih cepat daripada `INSERT` yang di-pipeline sekalipun untuk pemasukan massal karena
server melewati perjalanan bolak-balik Parse+Bind per baris:

```verum
mount core.database.postgres.copy.{copy_in, copy_out};

// Pemasukan massal — satu baris per entri List<Text>, dipisahkan tab.
let n_rows = copy_in(&"events")
    .with_columns(["ts", "user_id", "kind"])
    .run(&mut conn, &rows)?;

// Ekspor massal.
let chunks = copy_out(&"users")
    .with_columns(["id", "email"])
    .run(&mut conn)?;
```

Metode driver pada PgConnection (tingkat lebih rendah):

* `copy_in_bytes(sql, rows: &List<List<Byte>>) -> Result<Int, DbError>`
* `copy_in_text_lines(sql, rows: &List<Text>) -> Result<Int, DbError>` — diakhiri baris baru otomatis
* `copy_fail_in(reason: &Text) -> Result<(), DbError>` — batalkan di tengah aliran
* `copy_out_bytes(sql) -> Result<List<List<Byte>>, DbError>`

## Autentikasi SCRAM-SHA-256-PLUS {#scram-sha-256-plus-authentication}

`core.database.postgres.auth.scram` mengimplementasikan SCRAM-SHA-256 dan memverifikasi
tanda tangan server sebelum autentikasi berhasil. Ketika TLS aktif dan
server menawarkan `SCRAM-SHA-256-PLUS`, driver menggunakan hash sertifikat server
untuk pengikatan kanal (channel binding); hash sertifikat yang hilang menggagalkan autentikasi.

Klien mensyaratkan atribut nonce, salt, dan iterasi yang terurut, menolak
ekstensi wajib yang tidak didukung serta atribut autentikasi duplikat,
dan mensyaratkan nonce server memperluas nonce klien. Tantangan yang salah format
meninggalkan klien dalam keadaan gagal. Vektor kriptografis independen mencakup
bukti biasa dan terikat-kanal serta verifikasi server.

Tantangan kata sandi teks biasa dan MD5 ditolak saat runtime. Server yang
menggunakan `trust` dapat mengirim keberhasilan autentikasi tanpa tantangan kata sandi;
konfigurasikan server untuk mewajibkan SCRAM. Tidak ada opsi `@allow_legacy_auth`.

`PgConfig.with_connect_timeout_ms(ms)` menetapkan batas waktu koneksi TCP
di seluruh alamat yang diselesaikan. Nol memilih upaya koneksi TCP yang memblokir.
Negosiasi TLS dan autentikasi SCRAM menggunakan pembacaan dan penulisan pemblokiran
dari aliran yang terhubung.

`PtmDisable` menggunakan teks biasa. Mode lainnya terlebih dahulu mengirim SSLRequest pada koneksi
TCP. `PtmAllow` menerima penolakan teks biasa dari server. Mode yang tersisa
melaporkan `TLS_REJECTED_BY_SERVER` ketika server menolak TLS. Jika
server menerima dan penyedia TLS gagal, driver melaporkan
`TLS_HANDSHAKE_FAILED`. Baik `PtmVerifyCa` maupun `PtmVerifyFull` meminta verifikasi
sertifikat penuh, termasuk nama host.

## Protokol yang diperluas {#extended-protocol}

`core.database.postgres.extended` mencakup Parse / Bind / Describe /
Execute / Sync. LRU per koneksi dalam `core.database.postgres.pg_stmt_cache`
menampung 128 prepared statement secara bawaan. Kecocokan singgahan (cache hit) melewati Parse.

`PgStmtCache.lookup(&sql)` dan `invalidate(&sql)` membandingkan teks SQL
asli. Spasi di dalam nilai bertanda kutip bersifat signifikan. `insert(statement)`
menggunakan SQL yang dicatat oleh prepared statement dan mengembalikan handle
server yang tergeser agar ditutup oleh pemanggil.

Gunakan `AsyncPgPreparedSession` dengan satu koneksi fisik, termasuk kloning
dari handle asinkronnya. Jika eksekusi melaporkan SQLSTATE `26000`
(`invalid_sql_statement_name`), `query_cached` menyiapkan kembali SQL tersebut dan
mengeksekusinya sekali dengan parameter bertipe asli. `26000` kedua atau
galat eksekusi lainnya diteruskan ke pemanggil.

### Batch pipeline {#pipeline-batches}

`PgPipeline.submit` menerima permintaan terenkode dan mengembalikan `PipelineHandle` afin. Driver koneksi menulis satu batch dengan satu Sync di akhir dan merutekan balasan ke handle-nya sesuai urutan pengiriman. Setelah memompa koneksi, panggil `handle.wait()` sekali untuk mengambil hasilnya. Handle dapat dikumpulkan dalam urutan yang berbeda dari pengirimannya.

Pada tingkat wire, `flush_into` mengembalikan nol saat satu putaran Sync masih tertunda. `ErrorResponse` diteruskan ke pernyataan yang gagal. Pada `ReadyForQuery`, pernyataan berikutnya yang dikirim dalam batch yang sama menerima `PIPELINE_ABORTED`. Pernyataan yang diantrekan setelah flush tetap tersedia untuk batch berikutnya. `ReadyForQuery` dini dengan balasan terminal yang hilang menghasilkan `PIPELINE_INCOMPLETE` untuk pernyataan yang terdampak. Menutup atau menjatuhkan pipeline membangunkan handle yang masih tertunda.

## Permukaan protokol wire {#wire-protocol-surface}

Pembuat frame + parser berada di bawah `core.database.postgres.wire`:

| Modul | Permukaan |
|---|---|
| `wire.frame` | `try_parse_tagged(bytes)` membaca frame yang diawali panjang. `into_frame()` mengembalikan `PgFrame` terdekode. `into_parts()` mengembalikan frame dan jumlah byte masukan yang dikonsumsi, termasuk tag dan bidang panjang. |
| `wire.frontend` | `startup`, `simple_query`, `parse`, `bind`, `execute`, `sync`, `flush`, `terminate`, `cancel_request`, `copy_data`, `copy_done`, `copy_fail`, pembantu SCRAM |
| `wire.backend` | `parse_backend(frame, formats)` → `BackendMessage`; `BmAuth` / `BmReadyForQuery` / `BmRowDescription` / `BmDataRow` / `BmCommandComplete` / `BmError` / `BmNotice` / `BmNotification` / `BmCopyInResponse` / `BmCopyOutResponse` / `BmCopyData` / `BmCopyDone` / `BmParseComplete` / `BmBindComplete` / `BmCloseComplete` / dll. |
| `wire.types` | Konstanta byte `BE_*` / `FE_*`, byte status `TX_*`, sub-kode SASL `AUTH_*` |

Dalam `DataRow`, panjang kolom `-1` menandakan SQL NULL dan panjang nol menandakan nilai kosong yang hadir. Kedua decoder baris menolak kolom terpotong, panjang negatif lainnya, serta byte ekstra setelah kolom yang dideklarasikan. `parse_data_row_arena(payload, formats, arena)` mendekode setiap kolom non-NULL ke dalam `SpindleArena` milik koneksi sebagai `ArenaSlice` yang dibungkus dalam `ArenaWireRow`, berjalan di dalam `ArenaScope` per baris sehingga baris yang gagal memutar balik alokasi parsialnya.

Baca baris berbasis arena dengan `SpindleArena` yang sama yang memproduksinya. Karena `SpindleArena` mendelegasikan ke pertumbuhan penyemat ber-chunk (chunked pinning growth) milik `GenerationalArena`, menumbuhkan arena akan mengalokasikan chunk baru dan menyematkan chunk sebelumnya di tempatnya alih-alih merelokasi atau membebaskan memori sebelumnya; nilai `ArenaSlice` terdekode dan hasil `ArenaWireRow` tetap hidup pada alamat pendukungnya di seluruh pertumbuhan arena intra-baris maupun multi-baris. Membuang cakupan kueri (`ArenaScope.discard` / `with_query_scope`) memutar mundur snapshot melintasi setiap chunk yang ditambahkan di dalam cakupan tersebut dan menonaktifkan alokasi yang dibuat di dalamnya (termasuk bidang kosong yang hadir), sambil tetap membiarkan alokasi cakupan sebelumnya dapat dibaca. Penyetelan ulang (`SpindleArena.reset()`, dijalankan saat koneksi ter-pool dilepaskan dalam keadaan sehat) membebaskan chunk yang sudah tidak digunakan, menggunakan kembali buffer aktif, dan memajukan generasi bersama sehingga setiap `ArenaSlice` dan `ArenaWireRow` pra-reset menjadi usang; `destroy()` membebaskan semua chunk dan membatalkan validitas semua slice. Untuk mempertahankan byte kolom melampaui pemutaran mundur cakupan atau reset arena, panggil `slice.to_owned(&arena)` saat slice masih hidup.

## Codec tipe biner {#binary-type-codecs}

`core.database.postgres.wire.codec` memuat codec biner tingkat wire
untuk skalar, larik, rentang, dan komposit bawaan PostgreSQL. Codec ini memisahkan jalur encode dan decode sehingga
pengikatan parameter (nilai Verum → byte PG) dan pendekodean baris
(byte PG → nilai Verum) dapat berevolusi secara independen per tipe.

Tabel pengiriman `supports_binary` mengembalikan `true` untuk setiap
tipe yang dapat dibawa oleh jalur biner; tipe yang tidak ada di tabel beralih
kembali ke representasi tekstual `FmtText` sehingga koneksi
tidak pernah tersangkut pada OID yang eksotis.

### Matriks cakupan {#coverage-matrix}

| Tipe PG            | Decode | Encode | Catatan |
|--------------------|--------|--------|---------|
| `BOOL` / `BYTEA`   | ✓      | ✓      | Lewat langsung (pass-through). |
| `INT2` / `INT4` / `INT8` | ✓ | ✓ | Urutan-byte jaringan (network-byte-order). |
| `FLOAT4` / `FLOAT8`| ✓      | ✓      | IEEE 754. |
| `TEXT` / `VARCHAR` | ✓      | ✓      | UTF-8. |
| `UUID`             | ✓      | ✓      | 16 byte. |
| `DATE` / `TIME` / `TIMESTAMP[TZ]` | ✓ | ✓ | Epok Postgres berpresisi µs. |
| `INTERVAL`         | ✓      | ✓      | Tupel tiga (bulan, hari, µs). |
| `JSON` / `JSONB`   | ✓      | ✓      | Byte versi JSONB dipertahankan. |
| `INET` / `CIDR`    | ✓      | ✓      | Byte keluarga + prefiks. |
| **`NUMERIC`**      | ✓      | ✓      | Jalur cepat bilangan bulat ditambah encoder biner `Decimal` / `BigDecimal` / teks. |
| **`tsvector`**     | ✓      | —      | Decode biner; encode di sisi server melalui `to_tsvector`. |
| **`composite` / `record`** | ✓ | ✓  | `(type_oid, ArenaSlice)` per bidang melalui `decode_composite` / `encode_composite`. |
| **`array<T>`** untuk setiap `T` di atas | ✓ | ✓ | Header + pengiriman per elemen. |
| `range<T>`         | ✓      | ✓      | `(lower, upper, flags)`. |

Codec wire mencakup tipe skalar, larik, dan komposit bawaan PostgreSQL,
termasuk `NUMERIC` dan `tsvector`. Pengikatan parameter menggunakan codec ini
tanpa beralih kembali ke `FmtText` untuk tipe bawaan.

### Parameter numerik {#numeric-parameters}

Gunakan `encode_numeric_from_int` untuk bilangan bulat. Encoder desimal dan teks menerima buffer keluaran dan arena koneksi mutabel yang sama. Masing-masing mengembalikan boolean yang menunjukkan apakah parameter telah ditulis. Decoder biner menerima slice masukan dan arena-nya.

```verum
mount core.database.common.arena.SpindleArena;
mount core.database.common.types.ArenaWireBuf;
mount core.database.postgres.wire.codec.encode_numeric_from_int;

fn write_amount(buf: &mut ArenaWireBuf, arena: &mut SpindleArena, amount: Int) -> Bool {
    encode_numeric_from_int(buf, arena, amount)
}
```

### Membaca vektor pencarian teks {#reading-a-text-search-vector}

Panggil `decode_tsvector(&slice, &arena)` dan gunakan `lexemes()` pada vektor yang dikembalikan. Setiap leksem mengekspos teksnya sebagai slice arena dan posisinya sebagai urutan pinjaman. Leksem yang dilucuti (stripped) memiliki urutan kosong. Posisi PostgreSQL menghitung kata mulai dari satu. Bobot D, C, B, dan A berturut-turut memiliki nilai 0, 1, 2, dan 3.

```verum
mount core.database.postgres.wire.codec.PgTsPosition;

fn is_title_match(hit: &PgTsPosition) -> Bool {
    hit.position() == 1 && hit.weight() == 3
}
```

### Bidang komposit {#composite-fields}

Panggil `decode_composite(&slice, &arena)` untuk membaca rekaman biner. Nilai terdekode mengekspos `field_count()` dan `into_fields()`. Setiap bidang menyediakan OID tipe PostgreSQL-nya melalui `type_oid()`. Metode `into_parts()` yang mengonsumsi mengembalikan OID dan slice arena opsional. Slice yang absen berarti SQL NULL. Gunakan arena yang sama saat membaca bidang yang hadir.

`encode_composite(buf, arena, fields)` menulis urutan bidang ke `ArenaWireBuf` melalui `SpindleArena` mutabel.

Untuk akses bertipe, `decode_composite_at` mengembalikan `Result<TypedValue, DbError>` yang membungkus `TypedValue.TvComposite(TypedComposite)`. Metode `arity()` dan `field_at(index)` milik `TypedComposite` di dalamnya mengekspos bidang dalam urutan deklarasi PostgreSQL. Setiap bidang mempertahankan OID tipe wire-nya bahkan ketika nilainya adalah SQL NULL.

Gunakan `populate_from_pg_type` bersama koneksi dan `CompositeRegistry` untuk mencari bidang berdasarkan nama. Koneksi asinkron menggunakan `populate_from_pg_type_async`. Nama tipe tanpa kualifikasi mengikuti jalur pencarian koneksi. Pengidentifikasi berkualifikasi skema dan bertanda kutip mengikuti sintaks nama tipe PostgreSQL. Satu kueri katalog membaca tipe yang terlihat dan bidang-bidangnya yang terurut, termasuk tata letak kosong dari komposit dengan nol atribut. Driver mendaftarkan snapshot setelah mendekode setiap baris.

`field_by_name` meminjam bidang yang dipilih ketika nama ada, aritasnya cocok, dan OID bidang tersebut cocok dengan skema. SQL NULL yang hadir memiliki bidang yang `value()`-nya adalah `Maybe.None`. Nama yang hilang, aritas yang usang, atau OID yang tidak cocok membuat pencarian itu sendiri mengembalikan `Maybe.None`.

## Model galat {#error-model}

Decoder payload backend mengembalikan `BackendDecodeError` untuk balasan yang salah format. Driver menerjemahkan pesan `ErrorResponse` server melalui `dberr_from_pg`. Kelas SQLSTATE `08` menghasilkan `DbError.ConnectionFailed`, dan kelas `28` menghasilkan `DbError.AuthFailed`. Kelas lainnya menghasilkan `DbError.QueryFailed` dengan SQLSTATE, pesan server, dan posisi pernyataan numerik opsional. SQLSTATE yang hilang atau tidak valid menggunakan `XX000`.

Pelaksana migrasi (migration runner) mengembalikan `DbError` asli ketika suatu langkah gagal dan pembersihan berhasil. Jika pencatatan kegagalan, pemutaran balik langkah sebelumnya, atau pelepasan kunci juga gagal, pelaksana migrasi mengembalikan galat adapter dengan kode `migration_cleanup_failed`. Pesannya mempertahankan kedua penyebab dan menyebutkan fase pembersihan. Galat gabungan mengembalikan `false` dari `is_retryable()`.

## Mendekode baris wire bertipe {#decoding-typed-wire-rows}

`core.database.postgres.typed_row.TypedRow` membaca slice bersama dari
`TypedValue` dan deskripsi baris opsional. Untuk mendekode satu kolom, panggil
`decode_field<T>(cells, index, desc)`. Indeks dimulai dari nol. Decoder
menerima tampilan satu kolom dari baris asli dan deskripsi yang diberikan.
Indeks di bawah nol atau melampaui kolom terakhir mengembalikan `DbError.Adapter`
dengan kode `TYPED_ROW_DECODE`.

## Fasad baris bertipe — `PgRow` (diekspor ulang sebagai `core.database.postgres.Row`) {#typed-row-façade-pgrow-re-exported-as-core-database-postgres-row}

`PgRow` (didefinisikan di `core.database.postgres.row` dan diekspor ulang dari
modul payung sebagai `core.database.postgres.Row`) adalah tampilan berkey-nama-kolom
atas pasangan tingkat wire `(RowDescription, List<WireValue>)` yang dikembalikan oleh
`PgConnection.simple_query` dan `execute_prepared_typed`. Sebelas getter bertipe
mencakup keluarga skalar dan larik-teks PostgreSQL terdaftar dengan pelindung
per-OID, disiplin NULL yang ketat, dan cakupan format wire TEXT + BINARY
di setiap jalur.

```verum
mount core.database.postgres.{Row};
// Jalur pendefinisi yang setara: mount core.database.postgres.row.PgRow;

let guard = pool.acquire().await?;
let row_result = guard.query_one(
    &"SELECT id, name, active, verified, payload, created_at FROM users WHERE id = $1",
    [Maybe.Some(TvInt4(42))],
).await;
guard.release().await;
let row: Row = row_result?;

let id:         Int               = row.get_int("id")?;
let name:       Text              = row.get_text("name")?;
let active:     Bool              = row.get_bool("active")?;
let verified:   Maybe<Bool>       = row.get_bool_opt("verified")?;    // BOOL nullable
let nickname:   Maybe<Text>       = row.get_text_opt("nickname")?;    // TEXT nullable
let payload:    Maybe<List<Byte>> = row.get_bytes_opt("payload")?;    // BYTEA nullable
let created_at: Rfc3339Time       = row.get_timestamp("created_at")?;
```

Kesebelas getter bertipe:

| Metode | Tipe kembalian | Keluarga OID | Format wire | Penanganan NULL |
|---|---|---|---|---|
| `get_text` | `Result<Text, DbError>` | `TEXT`, `VARCHAR`, `BPCHAR` | UTF-8 (TEXT + BINARY menyatu) | `DbError.DecodeFailed` |
| `get_text_opt` | `Result<Maybe<Text>, DbError>` | `TEXT`, `VARCHAR`, `BPCHAR` | UTF-8 (TEXT + BINARY menyatu) | `Result.Ok(Maybe.None)` |
| `get_bool` | `Result<Bool, DbError>` | `BOOL` | `t`/`f` (TEXT) atau `0x00`/`0x01` (BINARY) | `DbError.DecodeFailed` |
| `get_bool_opt` | `Result<Maybe<Bool>, DbError>` | `BOOL` | `t`/`f` (TEXT) atau `0x00`/`0x01` (BINARY) | `Result.Ok(Maybe.None)` |
| `get_int` | `Result<Int, DbError>` | `INT2`, `INT4`, `INT8` | Teks desimal (TEXT) atau big-endian perluas-tanda (BINARY) | `DbError.DecodeFailed` |
| `get_int_opt` | `Result<Maybe<Int>, DbError>` | `INT2`, `INT4`, `INT8` | Teks desimal (TEXT) atau big-endian perluas-tanda (BINARY) | `Result.Ok(Maybe.None)` |
| `get_bytes` | `Result<List<Byte>, DbError>` | `BYTEA` | `\x<hex>` sesuai `bytea_output=hex` (TEXT) atau byte mentah (BINARY) | `DbError.DecodeFailed` |
| `get_bytes_opt` | `Result<Maybe<List<Byte>>, DbError>` | `BYTEA` | `\x<hex>` sesuai `bytea_output=hex` (TEXT) atau byte mentah (BINARY) | `Result.Ok(Maybe.None)` |
| `get_timestamp` | `Result<Rfc3339Time, DbError>` | `TIMESTAMP`, `TIMESTAMPTZ` | Teks PostgreSQL ternormalisasi atau int64 µs sejak epok PG (BINARY) | `DbError.DecodeFailed` |
| `get_timestamp_opt` | `Result<Maybe<Rfc3339Time>, DbError>` | `TIMESTAMP`, `TIMESTAMPTZ` | Teks PostgreSQL ternormalisasi atau int64 µs sejak epok PG (BINARY) | `Result.Ok(Maybe.None)` |
| `get_text_array` | `Result<List<Text>, DbError>` | `_text` (1009), `_varchar` (1015), `_bpchar` (1014) | literal `{a,b,"c"}` (TEXT) atau larik biner 1-D (larik kosong dapat memiliki 0 dimensi) | `DbError.DecodeFailed` pada NULL kolom; elemen NULL menjadi `""`, sedangkan `"NULL"` bertanda kutip mempertahankan teksnya |

Ditambah introspeksi: `column_count()`, `column_index(name) -> Maybe<Int>`,
`is_null(name) -> Bool`, `PgRow.new(description, values)` untuk penyambungan
adapter (`PgRow` menurunkan `Clone` dan `Debug`). Galat melalui `DbError.DecodeFailed { fault: DecodeFault {
column_index, column_name, expected_type, found_oid, detail } }` untuk
ketidakcocokan keluarga-tipe, dan `DbError.Adapter(AdapterSpecific)` dengan kode adapter
`PG_ROW_COL_NOT_FOUND` untuk nama kolom yang tidak dikenal.

**Disiplin NULL.** `get_X` menghasilkan galat ketika kolom bernilai SQL-NULL;
`get_X_opt` mengembalikan `Result.Ok(Maybe.None)`. Pemanggil yang melakukan kueri kolom nullable
HARUS menggunakan bentuk `_opt` — menggunakan `get_text` pada kolom NULL adalah
kesalahan pemrogram.

## API kueri berparameter — `AsyncPgPoolGuard` {#parameterised-query-api-asyncpgpoolguard}

Empat metode pada `AsyncPgPoolGuard` menyiapkan dan mengeksekusi pernyataan, lalu
berupaya menjalankan `close_prepared` setelah hasil eksekusi maupun galat
eksekusi. Setiap `PgRow` mempertahankan nilai biner dan SQL null kolom-kolomnya. Getter
stempel waktu mengembalikan nanodetik untuk mikrodetik sebelum dan sesudah
epok PostgreSQL, serta melaporkan galat pendekodean untuk stempel waktu tak terhingga.
Pertahankan guard hingga operasi selesai, tangkap hasilnya, lalu upayakan pelepasan
secara eksplisit sebelum merambatkan galat kueri biasa. `release().await` tidak mengembalikan
pengakuan pengiriman atau putusan kesehatan; pembersihan panic dan pembatalan tetap
tunduk pada [keterbatasan pool](./database#connection-pools-and-release).

```verum
let pool: AsyncPgPool = ...;
let conn = pool.acquire().await?;

// Tangkap hasilnya agar galat kueri biasa tidak melewati pelepasan.
let query_result = conn.query(
    &"SELECT * FROM users WHERE active = $1",
    [Maybe.Some(TvBool(true))],
).await;
conn.release().await;
let rows: List<PgRow> = query_result?;
```

| Metode | Hasil berhasil |
|---|---|
| `query` | Semua baris sebagai `List<PgRow>`. |
| `query_one` | `PgRow` pertama; melaporkan SQLSTATE `02000` ketika tidak ada baris yang tersedia. |
| `query_one_opt` | Baris pertama sebagai `Maybe<PgRow>`, dengan `Maybe.None` untuk hasil kosong. Baris yang diberikan tanpa deskripsi menghasilkan galat adapter. |
| `execute_with_params` | Tag perintah sebagai `Text`, seperti `UPDATE 3`. |

Ditambah empat delegasi tanpa parameter yang diteruskan ke `AsyncPgConnection`
di dalamnya: `execute(sql)`, `simple_query(sql)`, `ping()`,
`prepare(sql)`.

**Pengodean parameter.** Pemanggil menyerahkan `List<Maybe<TypedValue>>` —
biasanya dibangun melalui konstruktor `Tv*` dari
`core.database.postgres.wire.typed`. `Maybe.None` dikodekan sebagai SQL NULL;
`Maybe.Some(value)` berjalan melalui encoder biner per-OID dan berakhir di
bagian parameter frame Bind.

**Proyeksi hasil.** Setiap sel dari `List<List<TypedValue>>` milik
`execute_prepared_typed` disandikan menjadi `WireValue` berformat biner
(`WireFormat.FmtBinary`) melalui `core.database.postgres.wire.typed.encode_result_cells`,
dengan mempertahankan SQL NULL sehingga `PgRow` menangani baik hasil TEXT simple-query maupun
hasil biner prepared-statement melalui getter berpemeriksaan-OID terpadunya.

## Listener asinkron dan cadangan dasar {#asynchronous-listeners-and-base-backups}

`connect_listener_async(config).await` mengembalikan handle setelah worker melakukan autentikasi dan mengonfigurasi soket. Panggil `subscribe(channel, capacity).await` untuk membuat penerima lokal, lalu `listen(channel).await` untuk mendaftarkan kanal ke PostgreSQL. Baca `channel`, `payload`, dan `sender_pid` dari setiap notifikasi.

`AsyncPgListener` mengirimkan notifikasi yang diterima selama pengakuan perintah `LISTEN` atau `UNLISTEN` sebelum membaca frame berikutnya. Setiap pelanggan yang cocok dengan ruang di antreannya menerima satu salinan. Antrean yang penuh menjatuhkan salinan pelanggan tersebut. Ketika semua pengirim perintah terputus, listener mengirimkan pesan `Terminate` ke PostgreSQL dan menutup soket.

Setiap entri ruang tabel (tablespace) melaporkan OID PostgreSQL-nya (`oid`), jalur sumbernya (`location`), dan perkiraan ukurannya dalam blok 1024-byte (`size_kb`). Chunk ruang tabel membawa indeks berbasis nol dan byte-nya dalam `BseTsChunk { ts_idx, bytes }`.

Handle `AsyncBaseBackupSession` hasil kloning mengonsumsi satu aliran event. Pemanggilan `close().await` menguras event yang belum terbaca dan mengembalikan hasil terminal worker. Setiap handle dapat mengambil galat basis data asli bahkan setelah satu pembaca mengonsumsi `BseFailed`. Menjatuhkan handle terakhir menginterupsi pembacaan soket yang tertunda.

Di interpreter, listener menangguhkan diri (yield) di antara pembacaan soket, sehingga pemanggil dapat berlangganan, mengeluarkan perintah, dan menerima notifikasi pada koneksi yang sama. Ketika antrean event cadangan penuh, worker menangguhkan diri hingga pembaca menyediakan ruang. Chunk ruang tabel, chunk manifes, dan event akhir mempertahankan urutan protokolnya. Di interpreter, pembacaan yang tertunda dari soket cadangan masih dapat menduduki thread pengirim.

## Replikasi streaming {#streaming-replication}

Koneksi replikasi memasuki mode streaming ketika PostgreSQL mengirim
`CopyBothResponse`. Frame WAL pertama tetap tersedia bagi pembaca.
Kloning dari koneksi asinkron berbagi soket. Pembacaan menarik frame sesuai permintaan.
Handshake dan perintah menggunakan transpor sinkron, dan pembacaan streaming
yang menganggur melepaskan kunci sesi di antara percobaan berjangka waktu.

`AsyncPgReplicationConnection.attach_cancellation_token` dan
`LsnTracker.attach_cancellation_token` menerima `&CancellationToken`. Pemanggil
dapat meneruskan `source.token()` dan tetap memegang kendali melalui `source.cancel()`.
Koneksi menerima token yang sudah dibatalkan. Menutup koneksi
menarik pendaftaran yang masih tertunda.

Menutup sesi replikasi yang aktif mengirimkan satu frame `Terminate` PostgreSQL
dan melepaskan soket. Jika penulisan frame gagal, `close().await` mengembalikan
galat transpor. Pembacaan berikutnya melaporkan galat terminal satu kali,
lalu mengembalikan `Maybe.None`. Penutupan kedua pada sesi bersama berhasil.

Untuk replikasi logis dengan `pgoutput`, setiap perubahan baris membawa deskripsi
relasi yang berlaku saat perubahan tersebut didekodekan. `PgoRelationCache.record`
menyimpan deskriptor berdasarkan ID relasi dan mengembalikan `Shared<RelationMessage>`.
Pencarian berbagi deskriptor yang sama tersebut. Pengumuman skema berikutnya menggantikan
entri singgahan. Event yang sudah dikirimkan tetap mempertahankan nama kolom dan
OID tipe sebelumnya, bahkan setelah singgahan dilepaskan.

`decode_pgoutput` membaca satu payload sekaligus. Awal aliran (stream start) membedakan
segmen pertama dari kelanjutan. Penghentian aliran (stream abort) membawa ID transaksi
tingkat atas dan ID subtransaksi yang dibatalkan. `position` opsionalnya
berisi posisi WAL dan stempel waktu penghentian. PostgreSQL mengirimkan pasangan ini
ketika streaming paralel diaktifkan mulai versi protokol 4 ke atas.
Decoder menolak flag yang salah format, pasangan parsial, dan byte ekstra pada
pesan yang dikenali. Decoder mempertahankan payload tag pesan yang tidak dikenal.
[Format pesan replikasi logis PostgreSQL](https://www.postgresql.org/docs/current/protocol-logicalrep-message-formats.html).

Panggil `update_received` saat konsumen menerima WAL, `confirm_flush` setelah
penyimpanan tahan lama, dan `confirm_apply` setelah penerapan hilir (downstream). Pelacak
melaporkan prefiks yang diterapkan hingga posisi flush yang terkonfirmasi. Penutupannya
menunggu umpan balik berkala berhenti dan kembali ketika frame status terakhir
telah ditulis ke soket. PostgreSQL mengekspos posisi yang dilaporkan sebagai
`write_lsn`, `flush_lsn`, dan `replay_lsn` di `pg_stat_replication`.

## Keterbatasan saat ini {#whats-not-in-this-module-yet}

* Pola ketahanan pool koneksi (sambung ulang otomatis + coba lagi).
* Codec bertipe `pgvector`.

Lihat juga: [stdlib → database](./database.md) untuk
permukaan lintas-vendor, dan
[stdlib → database (mysql)](./database-mysql.md) untuk
implementasi saudaranya.
