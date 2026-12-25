---
title: "core.database.mysql — driver MySQL 8 Verum murni"
description: "Implementasi Verum murni dari protokol biner MySQL 8 — tanpa libmysqlclient, tanpa shim FFI. Transaksi afin, prepared statement COM_STMT_PREPARE/EXECUTE, autentikasi caching_sha2_password, isolasi bawaan REPEATABLE READ."
status: partial
locale: "id"
canonicalId: "stdlib/database-mysql"
canonicalSha256: "1cc686e75a3f5729"
slug: "/id/docs/stdlib/database-mysql"
---

# `core.database.mysql` — driver MySQL 8 Verum murni {#core-database-mysql-pure-verum-mysql-8-driver}

`core.database.mysql` — dengan nama kode **spindle (backend mysql)** — adalah
implementasi Verum murni dari protokol biner MySQL 8.0. Encoder
dan decoder-nya tidak menggunakan shim FFI `libmysqlclient`. Hal ini tidak menghapus
ketergantungan pada [runtime jaringan](./net.md) yang mendasarinya.

Adapter ini mengimplementasikan protokol lintas-vendor yang didefinisikan dalam
`core.database.common.protocol` (`Adapter`, `Connection`, `Transaction` afin,
`Pool`, `Row`, `Params`) sehingga kode handler bersifat portabel
di seluruh backend SQLite / Postgres / MySQL — lihat
[tabel kapabilitas lintas-vendor](./database#postgres-mysql-parity-surface).

## Lapisan arsitektur {#architectural-layers}

```
┌─────────────────────────────────────────────────────────────┐
│ L7  API PUBLIK           MysqlConnection, MysqlTransaction   │
├─────────────────────────────────────────────────────────────┤
│ L6  SESI                 prepared statement (protokol biner) │
├─────────────────────────────────────────────────────────────┤
│ L5  PERINTAH             COM_QUERY / COM_STMT_PREPARE /      │
│                          EXECUTE / CLOSE / RESET / PING       │
├─────────────────────────────────────────────────────────────┤
│ L4  AUTENTIKASI          caching_sha2_password (bawaan)       │
├─────────────────────────────────────────────────────────────┤
│ L3  FRAME WIRE           MysqlPacket (diawali panjang)        │
├─────────────────────────────────────────────────────────────┤
│ L2  TLS                  melalui core.net.tls                │
├─────────────────────────────────────────────────────────────┤
│ L1  TCP                  melalui core.net.tcp.TcpStream      │
└─────────────────────────────────────────────────────────────┘
```

## Membuka koneksi {#opening-a-connection}

```verum
mount core.database.mysql.{MysqlConfig, MysqlConnection, connect};

// `new` menerima lima bidang koneksi secara posisional.
let cfg = MysqlConfig.new("localhost", 3306, "alice", "secret", "prod")
    .with_connect_timeout_ms(5000);

// `with_character_set` menerima id kolasi NUMERIK, bukan nama —
// bawaannya adalah 255 (utf8mb4_0900_ai_ci).
let cfg = cfg.with_character_set(255);

// Atau, untuk instans lokal sementara:
let cfg = MysqlConfig.local_dev();

let mut conn = connect(&cfg)?;
let result = conn.simple_query(&"SELECT 1".into())?;
```

`MysqlConfig` yang dimiliki mengimplementasikan `Send` dan dapat dipindahkan ke thread yang membuka koneksi.

`core.database.mysql.async_connection.connect(&cfg, capacity).await` mengembalikan handle setelah autentikasi. Kloningnya berbagi ID koneksi dari sapaan server. Worker mempertahankan jumlah baris terdampak dari server. `cancel_running_query().await` membuka koneksi kedua menggunakan kredensial asli dan mengirimkan `KILL QUERY` dengan ID tersebut. `close().await` mengirimkan `COM_QUIT` pada sesi utama.

`with_connect_timeout_ms` menetapkan anggaran waktu koneksi TCP dalam milidetik.
Bawaannya adalah 10.000. Upaya koneksi yang kedaluwarsa mengembalikan `DbError.TimedOut`
dengan fase `TpConnect`. Koneksi yang ditolak mengembalikan `DbError.ConnectionFailed`
dengan penyebab `CekConnectRefused`.

`AsyncMysqlPool.launch` menerima nilai maksimum positif dan nilai minimum antara
nol dan maksimum tersebut. Minimum nol memulai pool kosong dan menunda koneksi
pertama hingga checkout. Ukuran yang tidak valid mengembalikan galat adapter
`ASYNC_POOL` sebelum membuka koneksi.

Checkout `MysqlPool` sinkron memerlukan pelepasan (release) sehat atau pembuangan (discard)
secara eksplisit. `AsyncMysqlPoolGuard` menggunakan jalur pengembalian berbasis kanal yang berbeda;
kepemilikan afin tidak menetapkan pembersihan otomatis. Lihat
[pool koneksi dan pelepasan](./database#connection-pools-and-release).

`async_mysql_database_from_pool(pool)` mengembalikan `Database<AsyncMysqlPool, DbReadWriteTx>`.
Mount `AsyncMysqlTransactions` dari `core.database.mysql` untuk memanggil `begin().await`
atau `begin_with_opts(&opts).await`. Keduanya mengembalikan `AsyncMysqlTxScope`. Jalankan pernyataan
pada `tx.conn_ref()` dan akhiri cakupan dengan `tx.commit().await` atau `tx.rollback().await`.

Mount `AsyncMysqlReadDatabase` untuk `query_simple` dan `AsyncMysqlWriteDatabase` untuk
`execute_simple`. Handle `DbRead` dapat melakukan kueri baris. Memulai transaksi memerlukan
`CanTx`, dan mengeksekusi penulisan memerlukan `CanWrite`.

Mengeksekusi kueri sederhana mengembalikan `MySimpleQueryResult`. Panggil `result.rows()` untuk meminjam
baris dalam urutan server. Kueri tanpa baris yang cocok mengembalikan daftar kosong.

## `MysqlTransaction` afin {#affine-mysqltransaction}

`MysqlTransaction` dideklarasikan sebagai `affine`, tanpa persyaratan
`@must_consume`: tipe ini mengizinkan paling banyak satu penggunaan yang mengonsumsi. Pemanggil harus
secara eksplisit menyelesaikan transaksi manual melalui `commit_tx` atau `rollback_tx` dan menangani
galat yang dikembalikan. Pengubah (modifier) tersebut tidak menolak setiap panggilan terminal yang terlupakan
atau menetapkan pembersihan saat keluar dari cakupan. Lihat
[kepemilikan transaksi dan batas pembersihan](./database#affine-transaction).

`with_transaction` berupaya melakukan commit pada hasil callback `Ok` biasa dan
rollback upaya-terbaik pada `Err`, dengan tetap mempertahankan galat badan asli jika rollback
juga gagal. Fungsi ini tidak memasang pelindung panic atau pembatalan. Panggilan terminal
mengonsumsi token bahkan saat terjadi galat; pulihkan atau buang koneksi
sebelum digunakan kembali. Opsi khusus MySQL adalah sebagai berikut:

```verum
mount core.database.mysql.{
    MysqlTransaction, MyTxOpts,
    MyTkSerializable, MyAmReadOnly,
    begin_tx, begin_tx_with, begin_tx_serializable, begin_tx_read_only,
    commit_tx, rollback_tx,
    with_transaction, with_transaction_serializable,
    savepoint, release_savepoint, rollback_to_savepoint,
};

with_transaction(&mut conn, |c| {
    c.execute(&"INSERT INTO orders (id, total) VALUES (1, 100)".into())?;
    c.execute(&"UPDATE accounts SET balance = balance - 100 WHERE id = 1".into())?;
    Ok(())
})?;
```

`MyTxOpts` memilih tingkat isolasi dan mode akses untuk satu transaksi.

| Bidang | Nilai |
|---|---|
| `isolation: MyTxKind` | `MyTkRepeatableRead` (bawaan driver), `MyTkReadCommitted`, `MyTkReadUncommitted`, `MyTkSerializable` |
| `mode: MyAccessMode` | `MyAmReadWrite` (bawaan), `MyAmReadOnly` |

`MyTxOpts.begin_statements()` mengembalikan dua perintah dalam urutan eksekusi.
Sebagai contoh, opsi read-only serializable menghasilkan
`SET TRANSACTION ISOLATION LEVEL SERIALIZABLE` diikuti oleh
`START TRANSACTION READ ONLY`. Driver sinkron menunggu balasan
pertama sebelum mengirim perintah kedua pada koneksi yang sama. Driver
asinkron melakukan kedua langkah dalam satu permintaan aktor. Keduanya mengembalikan
handle transaksi hanya setelah server menerima kedua perintah. Pengaturan isolasi
hanya berlaku untuk transaksi berikutnya. [Karakteristik transaksi MySQL](https://dev.mysql.com/doc/refman/8.4/en/set-transaction.html)

## Prepared statement (protokol biner) {#prepared-statements-binary-protocol}

3–5× lebih cepat daripada protokol teks `COM_QUERY` pada kueri berulang
DAN satu-satunya permukaan yang aman untuk nilai berparameter (penggabungan
protokol teks mengundang injeksi SQL).

```verum
mount core.database.mysql.{
    typed_prepared_rows, StmtParam, param_null, param_int, param_text, param_blob, param_double,
};

let stmt = conn.prepare(&"SELECT id, name FROM users WHERE age > ? AND active = ?")?;

let mut params: List<StmtParam> = List.new();
params.push(param_int(18 as Int64));
params.push(param_int(1 as Int64));        // BOOL → MY_TYPE_TINY

let result = conn.execute_prepared(&stmt, &params)?;
let rows = typed_prepared_rows(&result, &stmt)?;

conn.close_prepared(&stmt)?;
```

`MysqlStmtCache.lookup(&sql)` dan `invalidate(&sql)` membandingkan teks SQL
asli. Spasi di dalam nilai bertanda kutip bersifat signifikan. `insert(statement)`
menggunakan SQL yang dicatat oleh prepared statement dan mengembalikan handle
server yang tergeser agar ditutup oleh pemanggil.

`AsyncMysqlPreparedSession.query_cached` menyimpan prepared statement untuk satu
koneksi fisik. Kloning dari koneksi tersebut dapat menggunakan sesi yang sama.
Jika MySQL mengembalikan `ER_UNKNOWN_STMT_HANDLER` (1243), sesi menyiapkan
kembali SQL tersebut dan mengeksekusinya sekali dengan nilai parameter asli. Galat
1243 kedua atau galat eksekusi lainnya akan diteruskan ke pemanggil.

`StmtParam` mencakup himpunan tipe protokol biner:

```verum
public type StmtParam is
      SpNull
    | SpTinyInt(Int)         // i8
    | SpShort(Int)           // i16 LE
    | SpLong(Int)            // i32 LE
    | SpLongLong(Int64)      // i64 LE
    | SpDouble(Float64)      // ieee754 double LE
    | SpFloat(Float)         // ieee754 single LE
    | SpString(Text)         // UTF-8 diawali panjang
    | SpBlob(List<Byte>);    // byte mentah diawali panjang
```

Konstanta `MY_TYPE_*` (`MY_TYPE_TINY=0x01`, `MY_TYPE_LONGLONG=0x08`,
`MY_TYPE_VAR_STRING=0xFD`, `MY_TYPE_BLOB=0xFC`, …) mencakup byte tipe
bidang pada protokol wire.

`typed_prepared_rows(&result, &stmt)` mengonversi setiap baris menggunakan tipe
kolom yang dicatat saat pernyataan disiapkan. Hasil kosong menghasilkan
daftar kosong. Untuk mendekode satu baris mentah yang dikembalikan oleh `parse_binary_row`, gunakan
`typed_prepared_row(&row, &column_types)`.

Pembaca paket mengonsumsi prefiks panjang untuk setiap bidang berlebar variabel.
Decoder bertipe mempertahankan posisi NULL, membaca bidang bilangan bulat bertanda dan
titik mengambang IEEE, serta mengembalikan isi BLOB sebagai byte. Bidang string
mengembalikan teks untuk UTF-8 yang valid dan byte untuk masukan lainnya. Baris dengan jumlah
nilai dan tipe kolom yang berbeda mengembalikan `PREPARED_ROW_ARITY`. Sel numerik
dengan ukuran yang salah mengembalikan `PREPARED_CELL`.

Pemanggilan `execute_prepared` dengan jumlah parameter yang salah mengembalikan
`DbError.Adapter` dengan kode `PARAM_COUNT_MISMATCH`.

Sadar CAP_DEPRECATE_EOF: MySQL 8+ melewati paket EOF perantara
di antara ColumnDefinitions, sehingga driver secara kondisional melakukan `recv_packet`
terhadap EOF hanya ketika kapabilitas tersebut TIDAK dinegosiasikan.

## Mendekode baris binlog bertipe {#decoding-typed-binlog-rows}

`core.database.mysql.typed_row.MysqlTypedRow` membaca irisan (slice) bersama dari
nilai kolom binlog. Teruskan `row.as_slice()` ke `T.from_mysql_row` ketika Anda memiliki
`DecodedRow`. Untuk mendekode satu kolom, panggil `decode_field<T>(row.as_slice(), index)`.
Indeks dimulai dari nol. Decoder menerima tampilan satu kolom dari baris
asli. Indeks di bawah nol atau melampaui kolom terakhir mengembalikan `DbError.Adapter`
dengan kode `MYSQL_TYPED_ROW_DECODE`.

## Bidang desimal biner {#binary-decimal-fields}

`core.database.mysql.decimal_codec` menulis nilai `Decimal` dan `BigDecimal` bertanda ke bidang MySQL `DECIMAL(precision, scale)` melalui `encode_mysql_decimal` dan `encode_mysql_decimal_from_bigdecimal`. Keduanya mengembalikan `Bool`. Keduanya memotong digit pecahan berlebih menuju nol dan mengembalikan `false` jika bagian bilangan bulat melebihi lebar kolom.

`mysql_decimal_byte_length` mengembalikan ukuran bidang dalam byte, atau nol untuk deklarasi yang tidak valid. Presisi berkisar dari 1 hingga 65 dan skala berkisar dari 0 hingga 30, hingga batas presisi. `decode_mysql_decimal_to_bigdecimal` mempertahankan koefisien bertanda dan skala yang dideklarasikan. Bidang yang terpotong, deklarasi yang tidak valid, atau kelompok digit yang terlalu besar untuk lebarnya mengembalikan `DbError`. Event baris binlog menggunakan decoder bidang yang sama. [Format penyimpanan DECIMAL MySQL](https://dev.mysql.com/doc/refman/8.4/en/precision-math-decimal-characteristics.html)

## Autentikasi `caching_sha2_password` {#cachingsha2password-authentication}

`core.database.mysql.auth.caching_sha2` — plugin bawaan MySQL 8.
Alurnya:

1. Server mengirimkan tantangan teracak (scrambled challenge) dalam Handshake awal.
2. Klien menghitung `SHA256(password) XOR SHA256(SHA256(SHA256(password)) ‖ scramble)`.
3. Server dengan pemverifikasi kata sandi tersinggah (cached) dapat mengembalikan `AuthMoreData(0x03)`
   diikuti oleh paket OK. `AuthMoreData(0x04)` meminta autentikasi penuh.
   Driver mengirimkan kata sandi di dalam TLS atau meminta kunci publik RSA
   server pada koneksi teks biasa (plaintext).

Handshake awal mengekspos plugin autentikasi yang diiklankan oleh
server. Decoder X.509 mengekstrak modulus tak bertanda dan eksponen dari kunci
publik RSA berenkode DER. Driver koneksi juga memerlukan adapter aliran
MySQL untuk menyelesaikan autentikasi.

## Permukaan protokol wire {#wire-protocol-surface}

Pembuat frame + parser berada di bawah `core.database.mysql.wire`:

| Modul | Permukaan |
|---|---|
| `wire.frame` | `try_parse_packet` mengembalikan `None` saat frame belum lengkap. Untuk frame yang lengkap, `outcome.into_parts()` mengembalikan paket dan jumlah byte yang harus dikonsumsi dari masukan. `MysqlPacket.sequence()` dan `payload()` mengekspos byte urutan dan payload. |
| `wire.frontend` | `handshake_response`, `com_query`, `com_ping`, `com_quit`, `com_init_db`, `com_reset_connection`, `com_stmt_prepare`, `com_stmt_execute`, `com_stmt_close`, `com_stmt_reset`, `auth_switch_response`, encoder param untuk protokol EXECUTE biner |
| `wire.backend` | `parse_initial_handshake`, `parse_ok`, `parse_err`, `parse_auth_switch`, `parse_auth_more`, `parse_column_def`, `parse_stmt_prepare_ok`, `parse_binary_row`, `classify(payload, capabilities) -> ServerPacketKind` |
| `wire.types` | Flag kapabilitas (`CLIENT_*`), flag status (`STATUS_*`), opcode `COM_*`, byte tipe bidang `MY_TYPE_*` |

Decoder paket memeriksa panjang header minimum sebelum membaca tag-nya. Cocokkan `MyFrameError.FeShort { wanted, available }` untuk header yang terpotong. Ketika tag tersebut milik tipe paket lain, `MyFrameError.FeUnexpectedHeader { expected, actual }` membawa kedua byte wire.

Himpunan kapabilitas `SPINDLE_CLIENT_FLAGS` menegosiasikan:
`CLIENT_PROTOCOL_41 | CLIENT_SECURE_CONNECTION | CLIENT_PLUGIN_AUTH
| CLIENT_PLUGIN_AUTH_LENENC | CLIENT_CONNECT_WITH_DB |
CLIENT_TRANSACTIONS | CLIENT_LONG_FLAG | CLIENT_DEPRECATE_EOF |
CLIENT_MULTI_RESULTS`.

## Streaming local infile {#streaming-a-local-infile}

`load_data_local_async(&conn, &sql, chunk_capacity).await` mengirimkan SQL yang diberikan ke aktor koneksi dan menunggu pengakuannya sebelum mengembalikan writer. Pemanggilan `writer.cancel(&reason).await` menyampaikan alasan tersebut ke aktor dan menunggu balasan pembatalan terpisah. Jika kotak pesan permintaan atau kanal balasannya menutup selama pembukaan, pemanggilan mengembalikan `DbError.Adapter` dengan kode `ACTOR_CLOSED`.

## Mengonsumsi event binlog asinkron {#consuming-asynchronous-binlog-events}

`attach_table_map_cache(stream)` membungkus aliran yang ada. `next_change().await`-nya mengembalikan `BcTableMap` ketika skema tiba. Untuk event baris, fungsi ini mengembalikan `BcRowsRaw` hingga ID tabel yang cocok memiliki skema, lalu `BcRowsDecoded` bersama baris dan snapshot skemanya. Peta tabel berikutnya untuk ID yang sama mengatur baris-baris selanjutnya. Perubahan terdekode sebelumnya mempertahankan snapshot aslinya. Galat pendekodean baris mengembalikan `BcTerminated`, dan event yang tidak terkait mempertahankan payload aslinya dalam `BcOther`.

## Penutupan binlog asinkron {#asynchronous-binlog-shutdown}

`AsyncMysqlBinlogStream` dan kloningnya mengonsumsi satu aliran event. Pemanggilan `close().await` meminta penutupan, menginterupsi pembacaan soket yang tertunda, dan menguras event yang belum terbaca. Setiap kloning menerima hasil terminal yang sama. Galat server atau pendekodean yang sudah dilaporkan oleh `next_event_message()` juga tersedia dari `close()`. Menjatuhkan (dropping) handle terakhir meminta penutupan dan menginterupsi pembacaan.

Ketika antrean event binlog penuh, worker menangguhkan diri (yield) hingga pembaca menyediakan ruang. Event mempertahankan urutan wire-nya. Di interpreter, pembacaan dari soket server yang menganggur masih dapat menduduki thread pengirim.

## Yang BELUM ada di modul ini {#what-s-not-in-this-module-yet}

* Dengan `MtmDisable`, aliran membaca dan menulis TCP secara langsung. Peningkatan
  TLS mengonsumsi koneksi. Koneksi terenkripsi memerlukan penyedia
  runtime untuk operasi handshake dan record.
* Deteksi topologi replikasi grup — perutean primer/sekunder
  untuk beban kerja preferensi-baca. Spesifikasi §6.3.5.
* Pelacakan GTID untuk replikasi lanjutkan-dari-offset (resume-from-offset).

Lihat juga: [stdlib → database](./database.md) untuk
permukaan lintas-vendor, dan
[stdlib → database (postgres)](./database-postgres.md) untuk
implementasi saudaranya.
