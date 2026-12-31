---
sidebar_position: 41
title: 'core.database — Kerangka kerja basis data Spindle & SQLite bawaan ("loom")'
description: 'Spindle — kerangka kerja basis data multi-backend terpadu Verum (SQLite, PostgreSQL, MySQL) dengan protokol netral-vendor, transaksi affine, pooling, dan mesin SQLite tertanam murni-Verum ("loom").'
status: partial
status_detail: "Cincin 5 (domain). Rangkaian umum arena, capability, check_codegen, copy_metrics, db_handle, error, into_response, migrations, pool, pool_impl, pool_supervisor, protocol, query, retry, retry_run, schema, schema_diff, dan types beserta sqlite/{error, pool, typed_database}, rangkaian lapisan L0–L7 SQLite natif (l0_vfs, l1_pager, l2_record, l3_btree, l4_vdbe, l5_sql, l6_session, l7_api) dan subsistem (alter, auth, autovacuum_pages_api, backup, backup_api, bind, bind_pointer, builtins, busy_timeout, changegroup, changes, changeset_iter, checkpoint_api, close_api, column, complete, concurrency, config, constraints, context_api, create_collation, create_function, cte_api, datetime, dbstat, deserialize, differential, distribution, dst, encryption, errors, exec, explain, export, ext, file_control, filename_api, finalize, free_api, freelist_api, fts5, fts5_api, fts5_ranking_api, full_outer_join_api, fuzz, generated_col_api, get_table_api, having_clause_api, hooks_api, hot_journal_detector, identifier_quote_api, incrblob, index_key_sort_api, index_variants, initialize, integer_overflow_api, integrity, integrity_walker_api, interrupt, interrupt_deadline, io_methods, iter, journal_header_api, journal_mode, json1_fn_taxonomy, json_each_api, json_path_api, json_subtype, jsonb_binary_format, keyword_api, keyword_conflict_table, limits, limits_api, load_extension, lockfile, log, lookaside_allocator_api, malloc_fault_injection, master_btree_meta, math_fn_package, mem_methods, memdb_vfs_api, memory_stats, mmap_region_api, mutex, mutex_assertions, next_stmt, observability, omit_join_ordering, opcode_catalog, open_v2, os_init_api, overflow_page_api, page_struct, pager_state_machine, partial_index_api, pcache_api, pcache_dirty_list, pcache_methods, planner_cost, pragma_op_list, pragmas, prefix_like_opt, prepare, preupdate_api, printf_api, prng, progress, pushdown_filter_api, query_flattening_rule, query_invariant_hoist, randomness_api, rebaser, recursive_cte_queue, release_memory_global, result_api, returning_clause_api, row_value_api, rowid_api, rtree_geom, rtree_index_info, savepoint_ops_api, scanstatus_v2, schema_migration_state, schema_version_api, session_api, session_attach_api, shadow_vtab_meta_api, shutdown, sleep_api, snapshot_api, snapshot_isolation_api, soft_heap, sorter_api, sqlar_api, stmt_aggregate_api, stmt_introspect, stmt_param_mapping, strcmp_api, subjournal_api, subprograms, table_metadata, temp_path, test_control, testing, threadsafe, token_kind_api, tokenizer_interface_api, trace, trace_v1_legacy, trace_v2_api, trigger_action_api, two_phase_commit_api, txn_rollback_ops, unique_constraint_api, unix_vfs_lock_style, unlock_notify, update_from_api, upsert_api, utf16_codec, vacuum_into_api, value_api, value_dup_api, vdbe_register_model, verify, version_api, vfs_api, vfs_xshm_methods, view_variants_api, virtual_column_api, vtab_collation, vtab_in, vtab_module, wal2_mode_api, wal_frame_layout, walblock, where_clause_term_api, where_loop_cost_model, win32_vfs_paths, window_partition_api, xfilter_argv_api, affinity_matrix_api, alter_table_api, attach_detach_api, authorizer_api, bind_blob_v2, bind_parameter_api, bind_text_v2, bind_zeroblob, bitvec_api, bitvec_test_api, btree_cell_parse_api, changeset_apply_policy, changeset_op_codes, checkpoint_frame_range, cksm_file, client_data, collation_policy_api, column_origin, column_text16, commit_phasetwo, compile_option_detail, create_table_default_cols, cross_db_ref_api, csv_vtab_api, cursor_hint_codes, database_file_object, db_handle, db_release_memory_api, dbpage_vtab_api, declare_vtab_api, default_value_api, deferred_fk_api, destructor_api, double_quoted_string_api, drop_modules, eqp_node_emitter, exec_row_callback, explain_opcode_dump, expr_const_folding, expr_decorrelation, expr_index_api, expr_precedence_api, extended_codes, access_flags, iocap_flags, lock_modes, shm_flags, sync_flags, aggregate_context_api, aggregate_window_fn_api, application_id_pragma, auto_vacuum_pragma, autoincrement_register_api, automatic_index_pragma, backup_attach_api, between_op_api, bind_clear_api, bind_parameter_count_api, bind_parameter_index_api, bind_parameter_name_api, bind_pointer_destructor_api, bloom_filter_api, btree_balance_invariant, btree_balance_strategy, btree_seek_op_codes, busy_retry_policy, cache_size_pragma, carray_vtab_api, case_sensitive_like_pragma, case_when_api, cell_size_check_pragma, char_fn_api, check_tri_valued_api, clear_bindings_api, column_count_api, column_decltype_api, column_origin_name_api, column_type_api, compile_options_pragma, compound_select_api, concat_ws_fn, conflict_clause_api, data_count_api, data_version_pragma, date_modifier_grammar, db_cacheflush_api, db_filename_api, db_readonly_api, db_release_memory_per_conn_api, dbpage_writeguard_api, dbstatus_op_codes, declared_type_parser_api, defer_foreign_keys_pragma, drop_modules_keepset_api, drop_view_api, error_offset_api, error_str_api, expanded_sql_api, expr_affinity_resolver, expr_collation_carry, expr_in_subquery_api, fk_trigger_interaction, fkey_check_api, float_literal_guard, foreign_keys_pragma, format_fn, freelist_count_pragma, fts5_auxiliary_api, fts5_offsets_fn_api, generate_series_vtab, glob_pattern_api, hash_api, iif_three_arg_fn, incremental_vacuum_api, index_hint_api, index_scan_hint_api, insert_on_conflict_api, journal_mode_pragma_api, journal_mode_transition, journal_size_limit_api, json_group_array_fn, json_group_object_fn, json_patch_merge_api, json_tree_vtab_api, keyword_check_api, legacy_alter_table_pragma, legacy_file_format_pragma, like_escape_clause_api, limit_clause_validator, locking_mode_pragma, lookaside_two_size_api, mmap_size_pragma, mutex_class_api, nocase_ascii_fold, nocase_icu_compat_api, null_op_api, null_safe_compare_op_api, nullif_coalesce_api, numeric_affinity_coerce_api, numeric_literal_parser_api, octet_length_fn, online_backup_rate, open_v2_flags_api, order_by_term_api, page_cache_sizing_api, page_count_pragma, page_write_back_budget_api, pragma_analysis_limit_api, pragma_foreign_keys_toggle, pragma_mmap_size_api, pragma_optimize_api, pragma_query_only_api, pragma_synchronous_mode, prepare_tail_api, prepare_v3_flags_api, progress_handler_api, query_only_pragma, random_bytes_stream_api, random_vtab_api, read_uncommitted_pragma, readonly_db_detect, readonly_shm_mode_api, recursive_trigger_pragma, regexp_fn_api, result_subtype_api, returning_clause_shape, scan_direction_api, scanstatus_v2_op_codes, schema_cookie_api, secure_delete_api, secure_delete_pragma, serial_type_api, set_authorizer_codes, shared_cache_api, snapshot_get_open_api, soft_int_api, sorter_config_api, sqlite3_str_builder_api, sqlite_db_config_op, sqlite_version_fmt, stat1_schema_api, stat4_sample_api, stat4_sample_blob, stmt_busy_api, stmt_expired, stmt_isexplain_api, stmt_readonly_api, stmt_status_op_codes, string_agg_fn, subquery_coroutine_api, subquery_materialization_api, synchronous_pragma, system_errno_api, temp_store_policy, temp_store_pragma, text_to_int_strict_api, total_changes64_api, trace_v2_payload_api, trigger_recursion_limit, truncate_optimization, txn_state_api, union_all_flatten_api, unixepoch_fn, update_hook_payload, uri_param_decode_api, user_version_pragma, utf8_validator, vacuum_truncate_api, value_frombind_api, value_pointer_type_api, vdbe_subprogram_api, vfs_xcurrenttime_api, vfs_xrandomness_api, vfs_xsleep_api, vtab_constraint_ops, vtab_distinct_api, vtab_in_first_next_api, vtab_nochange_api, vtab_overload_function_api, vtab_rename_api, vtab_savepoint_methods, vtab_update_api, wal_autocheckpoint_pragma, xfilecontrol_opcodes, xshm_barrier_doc, zeroblob_fill_api, profiler, rbu, recover, replication, result_codes, rtree, session, shadow_tables, sql_render, statistics, status, stmt_cache, test_vectors, text_encoding, triggers, txn, uri, vacuum, views, vtab_helpers, vtabs, wal_index, window_frame_api), serta rangkaian wire, autentikasi, kodek, pool, typed_database, row, notify, sesi, koneksi/copy/basis data bertipe asinkron, dan replikasi logis MySQL/PostgreSQL memiliki cakupan interpreter di core-tests/database; jalur jaringan multi-backend langsung dan paritas AOT native masih bersifat parsial."
locale: "id"
canonicalId: "stdlib/database"
canonicalSha256: "5923bdbecd98218f"
slug: "/id/docs/stdlib/database"
---

# `core.database` — Kerangka kerja basis data Spindle {#core-database-spindle-database-framework}

**Cincin 5 (`domain`) — Kerangka kerja basis data multi-backend terpadu dan mesin SQLite tertanam**

`core.database` adalah **Spindle**, kerangka kerja basis data multi-backend
terpadu milik Verum. Modul ini mengatur protokol netral-vendor dan tiga backend
basis data murni-Verum di bawah satu namespace:

| Modul | Peran | Panduan khusus |
|---|---|---|
| `core.database.common` | Protokol netral-vendor (`Adapter`, `Connection`, `Transaction` affine, `Pool` dengan `type Mode` terkait, `Row`, `Params`, `PreparedQuery<R, P>`, `DbError`, `RetryPolicy`, `Capability` — mount dari submodul `protocol`, `pool`, `query`, `error`, `retry`, `capability`) | Dibahas di bawah |
| `core.database.sqlite` | Mesin SQLite 3.x tertanam murni-Verum (nama sandi **loom**, di bawah `core.database.sqlite.native`) | [Loom — pendalaman mesin SQLite](./database-sqlite-architecture) |
| `core.database.postgres` | Driver protokol wire PostgreSQL v3 murni-Verum (tanpa `libpq`) | [`core.database.postgres`](./database-postgres) |
| `core.database.mysql` | Driver protokol biner MySQL 8 murni-Verum (tanpa `libmysqlclient`) | [`core.database.mysql`](./database-mysql) |

Halaman ini mendokumentasikan baik abstraksi lintas-backend **Spindle**
(pool koneksi, handle kapabilitas, percobaan ulang, migrasi, dan paritas
lintas-vendor) maupun API mesin tertanam **loom** (`core.database.sqlite.native`).

## Memilih backend {#choosing-a-backend}

| Backend | Jalur mount | Model deployment | Tipe galat |
|---|---|---|---|
| **SQLite ("loom")** | `core.database.sqlite` | Mesin tertanam murni-Verum dalam-proses (tanpa C / `libsqlite3`) | `SqliteApiDbError` (dipetakan ke `DbError` di batas Spindle) |
| **PostgreSQL** | `core.database.postgres` | Protokol wire PostgreSQL v3 jaringan (`PgAdapter` / `PgPool`, tanpa `libpq`) | `DbError` |
| **MySQL** | `core.database.mysql` | Protokol biner MySQL 8 jaringan (tanpa `libmysqlclient`) | `DbError` |
| **Kode netral-backend** | `core.database.common.*` | Generik atas protokol `Adapter` / `Connection` / `Pool` | `DbError` |

## Mulai cepat {#quick-start}

Buka basis data SQLite tertanam ("loom") dalam-memori dengan izin DDL, buat tabel, sisipkan satu baris, lalu kueri kembali:

```verum
mount core.database.common.error.DbError;
mount core.database.sqlite.connection.{SqliteConnection, SqliteValue};

const DDL: Text = "CREATE TABLE items (id INTEGER PRIMARY KEY, title TEXT NOT NULL)";
const INS: Text = "INSERT INTO items (id, title) VALUES (1, 'spindle')";
const SEL: Text = "SELECT id, title FROM items ORDER BY id";

fn run_queries(db: &mut SqliteConnection) -> Result<Int, DbError> {
    db.execute(&DDL)?;
    db.execute(&INS)?;
    let rows: List<List<SqliteValue>> = db.query_all(&SEL)?;
    Result.Ok(rows.len())
}

fn main() {
    let mut db = SqliteConnection.open_in_memory_admin().unwrap();
    let count = run_queries(&mut db).unwrap();
    assert_eq(count, 1);
    print(f"sqlite rows = {count}\n");
}
```

## Mesin SQLite tertanam ("loom") {#embedded-sqlite-engine-loom}

`core.database.sqlite.native` — nama sandi **loom** — adalah implementasi
ulang SQLite 3.x murni-Verum di dalam Spindle. Mesin ini dikirim tanpa kode C
sama sekali; setiap lapisan mulai dari sistem berkas virtual hingga interpreter
VDBE adalah Verum, menggunakan alokator arena stdlib, runtime asinkron, dan
pohon pengawasan (supervision tree) untuk orkestrasi.

loom hadir karena implementasi C SQLite mengasumsikan dunia proses-tunggal
ala POSIX — menanamkannya di dalam runtime Verum memberi kita:

- **Konkurensi terstruktur.** Pager adalah aktor yang diawasi oleh pohon
  pengawas stdlib; tugas checkpointer, penulis WAL, dan kursor berjalan di bawah
  mekanisme masa hidup yang sama seperti subsistem Verum lainnya.
- **Cache halaman berbasis arena.** Halaman berada di dalam arena CBGR
  (referensi generasional berbasis kapabilitas) dengan tag epoch generasional,
  sehingga kursor liar yang melewati restart pager gagal dengan aman alih-alih
  mengembalikan byte usang.
- **Invarian yang diperiksa mesin.** Keseimbangan B-tree, checksum header WAL,
  dan konsistensi slot halaman membawa kontrak `@verify` yang diselesaikan
  oleh lapisan SMT pada waktu build.
- **Kemampuan uji.** `MockVfs` dengan injeksi kesalahan berada pada
  `VfsProtocol` yang sama dengan `PosixVfs` produksi, sehingga pengujian
  simulasi deterministik (DST) terhadap SQLite nyata menjadi mode pengujian
  kelas satu.

## Arsitektur {#architecture}

Basis kode ini dilapiskan dari atas ke bawah menjadi delapan strata (L0 — VFS
hingga L7 — API publik) dengan satu aturan: setiap lapisan hanya bergantung
pada lapisan di bawahnya. Pendalaman di
[`Loom — pendalaman mesin SQLite`](./database-sqlite-architecture)
membahas setiap lapisan secara terpisah; diagram di bawah ini adalah gambaran
umumnya.

```mermaid
flowchart TD
    L7[L7 API: Database, PreparedStatement, DbError]
    L6[L6 Sesi: SqliteNativeConnection, SchemaCache, TxMode]
    L5[L5 SQL: lexer, parser, resolver, planner, codegen]
    L4[L4 VDBE: VM bytecode SSA-register]
    L3[L3 B-tree: kursor, tata letak halaman, keseimbangan]
    L2[L2 Rekaman: varint, afinitas tipe, kolasi]
    L1[L1 Pager: aktor, cache halaman, WAL + jurnal rollback]
    L0[L0 VFS: VfsProtocol, MemDbVfs, PosixVfs, Win32Vfs, MockVfs]
    L7 --> L6 --> L5 --> L4 --> L3 --> L2 --> L1 --> L0
```

Sumbu ortogonal:

| Sumbu | Fokus |
|------|---------|
| **S** — Pengawasan | Pohon pengawas atas pager + checkpointer; propagasi kegagalan melalui `core.runtime.supervisor` |
| **O** — Observabilitas | Span `core.tracing` di sekitar setiap lapisan; penghitung / histogram `core.metrics` |
| **V** — Verifikasi | Penyempurnaan `@verify` + invarian B-tree / WAL yang diselesaikan oleh SMT |
| **T** — Pengujian | Pengujian simulasi deterministik (DST), fuzzing, dan pemeriksaan diferensial terhadap C-SQLite |

## Penggunaan ulang stdlib {#stdlib-reuse}

loom secara eksplisit *bukan* silo yang berdiri sendiri. Mesin ini menggunakan:

| Primitif stdlib | Lokasi penggunaan |
|------------------|-------|
| `core.encoding.varint` | Pengodean varint SQLite (header rekaman, rowid) |
| `core.collections.list`, `core.collections.map` | Buffer halaman yang dimiliki, penyimpanan baris, dan pencarian nomor halaman di cache pager |
| `core.sys.common` + platform `core.sys.{linux, darwin, windows}` | I/O berkas platform, kunci penasihat, dan `fsync` / `fdatasync` di dalam `l0_vfs` |
| `core.database.sqlite.native.observability` | `MetricRegistry` bawaan dan pengekspor baris-JSON |

## Membuka basis data {#opening-a-database}

`Database.from_connection(connection)` mengambil kepemilikan atas `SqliteNativeConnection`
yang terbuka, dengan tetap mempertahankan mode aksesnya dan transaksi apa pun
yang sedang aktif.

```verum
mount core.database.sqlite.native.l4_vdbe.{Register};
mount core.database.sqlite.native.l7_api.{Database, SqliteApiDbError,
    open_memory_db, open_admin};
mount core.database.sqlite.native.l6_session.{ConnectionMode};

fn example() -> Result<(), SqliteApiDbError> {
    // Tiga tingkat kapabilitas — baca-saja / baca-tulis / admin (DDL).
    // DDL (`CREATE TABLE`) memerlukan `open_admin()` (`ConnectionMode.CmAdmin`).
    let mut db: Database = open_admin()?;

    db.execute(&"CREATE TABLE users (id INTEGER PRIMARY KEY, name TEXT NOT NULL)")?;
    db.execute(&"INSERT INTO users (id, name) VALUES (1, 'alice'), (2, 'bob')")?;

    let rows = db.query_all(&"SELECT id, name FROM users ORDER BY id")?;
    for row in rows.iter() {
        let _id = match &row[0] { Register.RInt(n) => *n, _ => 0 };
        let _name = match &row[1] { Register.RText(s) => s.clone(), _ => Text.new() };
    }
    Result.Ok(())
}
```

### Tingkat kapabilitas {#capability-levels}

| Mode | Dapat SELECT | Dapat INSERT / UPDATE / DELETE | Dapat CREATE / DROP / ALTER |
|------|------------|------------------------------|---------------------------|
| `ConnectionMode.CmRead` | Ya | — | — |
| `ConnectionMode.CmWrite` | Ya | Ya | — |
| `ConnectionMode.CmAdmin` | Ya | Ya | Ya |

Mencoba operasi DDL (`CREATE TABLE`, `DROP TABLE`, `CREATE INDEX`)
tanpa `CmAdmin` gagal sebelum eksekusi VDBE dengan
`SqliteApiDbError.DbAuthDenied`; percobaan penulisan pada koneksi `CmRead`
ditolak saat writeback (`publish_rows`) dengan `SqliteApiDbError.DbReadonly`
sebelum mutasi baris apa pun di-commit.

## L7 — API publik {#l7-public-api}

```verum
public type Database is { conn: SqliteNativeConnection };

implement Database {
    public fn prepare(&self, sql: &Text) -> Result<PreparedStatement, SqliteApiDbError>;
    public fn execute(&mut self, sql: &Text) -> Result<(), SqliteApiDbError>;
    public fn query_first_row(&mut self, sql: &Text) -> Result<List<Register>, SqliteApiDbError>;
    public fn query_all(&mut self, sql: &Text) -> Result<List<List<Register>>, SqliteApiDbError>;

    // Handle transaksi affine — lihat bagian Transaksi di bawah.
    public fn begin_tx(&mut self)           -> Result<SqliteTransaction, SqliteApiDbError>;
    public fn begin_tx_immediate(&mut self) -> Result<SqliteTransaction, SqliteApiDbError>;
    public fn begin_tx_exclusive(&mut self) -> Result<SqliteTransaction, SqliteApiDbError>;
    public fn commit_tx(&mut self, tx: SqliteTransaction)   -> Result<(), SqliteApiDbError>;
    public fn rollback_tx(&mut self, tx: SqliteTransaction) -> Result<(), SqliteApiDbError>;
    public fn with_transaction<W: SqliteTransactionWork>(
        self, work: W,
    ) -> (Database, Result<W.Output, SqliteApiDbError>);
    public fn with_transaction_immediate<W: SqliteTransactionWork>(
        self, work: W,
    ) -> (Database, Result<W.Output, SqliteApiDbError>);

    public fn close(self);                                        // konsumsi affine
}
```

### `Transaction` affine {#affine-transaction}

`SqliteTransaction` dideklarasikan `affine`: ia mengizinkan **paling banyak satu
penggunaan yang mengonsumsi**. Deklarasi ini tidak mewajibkan konsumsi sebelum
keluar dari cakupan. `linear` atau `@must_consume` menyatakan kewajiban konsumsi
lokal yang lebih kuat; handle transaksi ini tidak memiliki keduanya. Lihat
[linearitas](/id/docs/language/linearity).

Pemanggil harus menyelesaikan transaksi yang dibuka secara manual secara eksplisit
dengan `commit_tx` atau `rollback_tx` dan menangani galat yang dikembalikan. Ini
adalah persyaratan penggunaan API, bukan jaminan yang disimpulkan dari `affine`.
Pengembalian dini, panik, atau pembatalan dapat melewati pemanggilan terminal.
Rollback otomatis dan pembersihan sumber daya pada jalur tersebut belum
dibuktikan untuk kedua backend eksekusi. Mengonsumsi token juga tidak
membuktikan bahwa operasi basis data berhasil: pemanggilan terminal dapat
mengembalikan galat setelah mengambil kepemilikan.

```verum
public type affine SqliteTransaction is {
    started_at_depth: Int,    // snapshot kedalaman-tx untuk pemeriksaan kewajaran
    kind: TxKind,             // Deferred / Immediate / Exclusive
};

public type TxKind is TkDeferred | TkImmediate | TkExclusive;
```

Pertahanan berlapis: `commit_tx` memeriksa kedalaman-tx koneksi
(yang digerakkan oleh setiap padanan `ReadyForQuery` di sisi server) dan
menolak berjalan jika ada savepoint yang dibiarkan menggantung — memunculkan
`DbMisuse(...)` alih-alih merusak status transaksi.

### Transaksi bercakupan (scoped) {#scoped-transactions}

`Database.with_transaction(work)` mengambil kepemilikan atas koneksi yang
terbuka dan mengembalikannya bersama hasilnya. Metode ini memulai transaksi
tertangguh (deferred). `with_transaction_immediate(work)` memulai transaksi
segera (immediate). Jika sebuah transaksi sudah terbuka, pemanggil menerima
koneksi yang sama dan galat `DbMisuse`. Transaksi yang sebelumnya terbuka tetap
aktif.

Implementasikan `SqliteTransactionWork`, deklarasikan tipe asosiasi `Output`-nya,
dan implementasikan `run(self, session: SqliteTransactionSession) -> Result<Self.Output, SqliteApiDbError>`.
Hasilnya dapat membawa data yang dimiliki atau referensi yang diberikan oleh
pemanggil yang hidup lebih lama dari transaksi.

Selama `run`, `session.execute(&sql)` mengeksekusi SQL pada koneksi asli.
`session.query_all(&sql)` membaca baris yang dimiliki, dan `session.inspect(observer)`
meminjamkan basis data ke pengamat sinkron yang mengembalikan
`Result<(), SqliteApiDbError>`. Operasi yang melingkupinya memiliki kendali
transaksi. Mengeluarkan `BEGIN`, `COMMIT`, `ROLLBACK`, `SAVEPOINT`, atau `RELEASE`
melalui `session.execute` akan mengembalikan `DbMisuse`.

Sesi transaksi ditutup sebelum koneksi dikembalikan. Sesi yang dipertahankan
akan mengembalikan `DbMisuse` pada penggunaan berikutnya. Hasil `Ok` melakukan
commit terhadap baris yang diubah. Galat commit dikembalikan ke pemanggil. Hasil
`Err` melakukan rollback terhadap perubahan baris dan mempertahankan galat dari
operasi. Perubahan skema seperti `CREATE TABLE` tetap bertahan melewati rollback
di katalog dalam memori milik koneksi native.

Callback berikut membuat sebuah tabel dan menulis sebuah pembayaran. Pemanggil
menggunakan koneksi yang dikembalikan untuk membaca jumlah sebesar `41` yang
telah di-commit.

```verum
mount core.base.result.Result;
mount core.database.sqlite.native.l4_vdbe.register.Register;
mount core.database.sqlite.native.l7_api.{
    SqliteApiDbError, SqliteTransactionSession, SqliteTransactionWork, open_admin,
};

const CREATE_PAYMENT: Text = "CREATE TABLE payment (amount INTEGER)";
const READ_PAYMENT: Text = "SELECT amount FROM payment";

type AddPayment is {};
implement SqliteTransactionWork for AddPayment {
    type Output = ();
    fn run(self, session: SqliteTransactionSession) -> Result<(), SqliteApiDbError> {
        session.execute(&CREATE_PAYMENT)?;
        session.execute(&"INSERT INTO payment VALUES (41)")
    }
}

fn payment_total() -> Result<Int, SqliteApiDbError> {
    let db = open_admin()?;
    let (mut committed, result) = db.with_transaction(AddPayment {});
    result?;
    let rows = committed.query_all(&READ_PAYMENT)?;
    if rows.len() == 1 && rows[0].len() == 1 {
        match rows[0][0] { Register.RInt(n) => Result.Ok(n), _ => Result.Ok(0) }
    } else { Result.Ok(0) }
}
```

### Pencadangan daring (online backup) {#online-backup}

`backup_to_path_in_one_go` menyalin halaman SQLite yang sudah di-commit, menutup
tujuan, dan membuka ulang berkas yang telah selesai. Fungsi ini mengembalikan
`Database` yang terbuka atau galat dari penyalinan, finalisasi, penutupan, atau
pembukaan ulang.

```verum
mount core.base.result.Result;
mount core.database.sqlite.native.l7_api.backup.backup_to_path_in_one_go;
mount core.database.sqlite.native.l7_api.database.{Database, SqliteApiDbError};

fn snapshot_to(source: &Database, path: &Text) -> Result<(), SqliteApiDbError> {
    let snapshot = backup_to_path_in_one_go(source, path)?;
    snapshot.close();
    Result.Ok(())
}
```

Untuk penyalinan terbatas, `backup_init_to_path(&source, path)` membuka tujuan.
`backup_init_into(&source, destination)` menerima basis data yang sudah ada dan
dapat ditulisi. `BackupSession` affine yang dikembalikan memiliki tujuan tersebut.
Teruskan koneksi sumber yang sama ke setiap `backup_step`. Gunakan `from_n_pages(n)`
untuk meminta satu batch. Nilai nol meminta tidak ada pekerjaan dan nilai negatif
meminta semua halaman yang tersisa. `session.page_count()` dan
`session.remaining()` melaporkan kemajuan dalam satuan halaman.

Langkah akhir yang berhasil akan menulis halaman yang dipersiapkan, mengubah
ukuran tujuan agar sesuai dengan batas sumber, memeriksa ukuran fisiknya, dan
menerapkan kebijakan sinkronisasi yang dikonfigurasi pada tujuan. Langkah tersebut
mengembalikan `BoDone` setelah operasi-operasi itu. Kegagalan I/O mengembalikan
`BoFailed`. `backup_finish` dan `backup_abandon` keduanya memindahkan tujuan
yang dimiliki ke pemanggil. Sesi yang terinterupsi dapat berisi halaman parsial.
Berkasnya tetap terkunci secara eksklusif sampai tujuan yang dikembalikan
ditutup. `Database.close()` membilas halaman yang tertunda dan melepaskan handle
yang mendasarinya. Fungsi ini mengembalikan unit. Kegagalan I/O selama finalisasi
dapat meninggalkan tujuan dalam keadaan tertulis sebagian.

Pembantu pembukaan berkas menggunakan halaman 4096-byte. Sumber harus
menggunakan penjurnalan rollback dan ukuran halaman header-nya harus sesuai
dengan pager. Gunakan nama jalur yang sama dengan yang digunakan SQLite untuk
setiap basis data dan jurnalnya. Satu batch memegang kunci SQLite bersama pada
sumber. Di antara batch, jumlah halaman yang berubah atau penghitung perubahan
header SQLite memulai ulang penyalinan, termasuk commit yang mempertahankan
ukuran berkas tetap sama. Tujuan memegang kunci SQLite eksklusif sejak inisialisasi
hingga sinkronisasi akhir. Kunci yang bertentangan, transaksi sumber yang aktif,
atau pager kotor mengembalikan `DbBusy` saat inisialisasi.

Operasi ini menolak sumber atau tujuan yang memiliki berkas `-journal` atau
`-wal` berdampingan, termasuk jurnal yang tertinggal setelah crash. Selesaikan
pemulihan dengan SQLite sebelum menyalin. Sumber WAL dan perubahan SQL yang
disimpan dalam katalog dalam memori atau penyimpanan baris milik koneksi juga
mengembalikan `DbUnsupported`. Penyalinan dengan sumber dan tujuan berupa berkas
yang sama mengembalikan `DbMisuse`.

### Hook tingkat koneksi {#connection-level-hooks}

Delapan permukaan observasi (`commit` / `rollback` / `update` /
`pre_update` / `authorizer` / `busy` / `progress` / `trace`) dihubungkan
melalui fungsi bebas di `core.database.sqlite.native.l7_api` (`set_commit_hook`,
`set_rollback_hook`, `set_update_hook`, `set_pre_update_hook`, `set_authorizer`,
`set_busy_handler`, `set_progress_handler`, `set_trace_hook`). Pelanggan terakhir menang.

```verum
mount core.database.sqlite.native.ext.hooks.{CommitHook, CommitDecision, CdAllow};
mount core.database.sqlite.native.l7_api.set_commit_hook;

implement CommitHook for MyAuditLog {
    fn on_commit(&mut self) -> CommitDecision { /* ... */ CdAllow }
}

set_commit_hook(&mut db, Heap.new(MyAuditLog.default()));
```

`commit_hook` dipicu *sebelum* koneksi memfinalisasi COMMIT;
`CdAbort(msg)` mengubahnya menjadi ROLLBACK paksa. Update-hook
dipicu dari opcode L4 VDBE Insert / Update / Delete — log mutasi
ditangkap per eksekusi program dan diputar ulang oleh jembatan writeback L6
sehingga pelanggan melihat tuple `(op, schema, table, rowid)` untuk setiap mutasi
baris yang di-commit.

### Permukaan PRAGMA bertipe {#typed-pragma-surface}

`db.execute("PRAGMA cache_size = 1000")` mentah berfungsi tetapi kehilangan
keamanan tipe — nama yang salah ketik (`cach_size`) secara diam-diam tidak
melakukan apa-apa di SQLite C. Permukaan bertipe menggunakan enum `PragmaKind`
sehingga salah eja menjadi *galat kompilasi*:

```verum
mount core.database.sqlite.native.l7_api.{pragma_get_int, pragma_set_int};
mount core.database.sqlite.native.pragmas.registry.{PCacheSize, PJournalMode};

let n = pragma_get_int(&mut db, PCacheSize)?;        // -> Int64
pragma_set_int(&mut db, PCacheSize, 4000)?;
```

Permukaan generik (`pragma_get` / `pragma_set`) mengembalikan / menerima
`PragmaValue { PvNull | PvInt(Int64) | PvText(Text) | PvBool(Bool) }`
bagi pemanggil yang perlu menyimpan nilai secara abstrak (driver CLI,
REPL, pemutaran ulang log audit).

`pragmas.dispatch.execute` juga menerima `PragmaConfig` dalam memori.
Fungsi ini menyelesaikan nama tanpa membedakan huruf besar/kecil dan menerima
baik register yang ditetapkan maupun argumen dalam tanda kurung. Membaca
`pragma_list` mengembalikan nama-nama dalam katalog yang sama yang digunakan
untuk pencarian. Nilai yang tidak valid mengembalikan `PrError` dan mempertahankan
pengaturan sebelumnya. Sebagai contoh, `page_size` menerima pangkat dua dari
512 hingga 65536. Operasi yang memerlukan data halaman atau skema, termasuk
`integrity_check`, mengembalikan `PrError` pada titik masuk ini.

### I/O BLOB inkremental {#incremental-blob-i-o}

Membuka handle pada sel BLOB atau TEXT di dalam tabel rowid. Pembacaan menyalin
rentang byte yang diminta. Penulisan mempertahankan tipe penyimpanan dan panjang
byte aslinya. Penulisan TEXT yang akan menghasilkan UTF-8 tidak valid
mengembalikan `DbDataTypeMismatch` dan membiarkan sel tetap utuh.

```verum
mount core.database.sqlite.native.l7_api.database.{Database, SqliteApiDbError};
mount core.database.sqlite.native.l7_api.blob.{blob_open, blob_write, blob_close};

fn replace_first_byte(db: &mut Database, rowid: Int64, value: Byte) -> Result<(), SqliteApiDbError> {
    let handle = blob_open(db, &"main", &"docs", &"body", rowid, true)?;
    let written = blob_write(db, handle, 0, &[value]);
    blob_close(db, handle)?;
    written
}
```

`blob_bytes` mengembalikan ukuran yang tercatat saat pembukaan. Operasi kosong
memeriksa handle, offset, dan izin tulis. `blob_reopen` yang gagal akan
membatalkan validitas handle. Penyimpanan baris native mengidentifikasi baris
berdasarkan posisi, jadi tutup handle sebelum menghapus atau mengurutkan ulang
baris di dalam tabel.

### Penembolokan ID pernyataan terkompilasi {#caching-compiled-statement-ids}

Modul `core.database.sqlite.native.stmt_cache.cache` menyediakan
`StatementCache<P>` bagi pemanggil yang menetapkan ID bilangan bulat ke
pernyataan terkompilasi. Buat dengan `cache_new(capacity, lru())`, `lfu()`, atau
`fifo()` dari modul sejawat `policy`. Cache memiliki kebijakan yang diberikan.
Untuk memilih kebijakan pada waktu jalan, teruskan `borrow_policy(policy)` dengan
`&dyn EvictionPolicy` yang aktif.

`insert` dan `lookup` menerima teks SQL dan cap waktu monotonik dalam nanodetik.
Hit memperbarui cap waktu entri dan jumlah penggunaan ulangnya. Menyisipkan kunci
yang setara akan menggantikan ID programnya dan mencatat penggunaan ulang. LRU
menggusur cap waktu tertua. LFU menggusur entri yang paling jarang digunakan dan
memecah seri berdasarkan cap waktu. FIFO memilih berdasarkan urutan penyisipan.
Kebijakan kustom dapat memeriksa `evictable()`, `use_count()`, dan
`last_used_ns()` pada setiap kandidat. Cache yang penuh mengembalikan `CeNoSpace`
jika kebijakan menolak menggusur atau memilih entri yang disematkan atau di luar
rentang.

`pin` melindungi entri dari penggusuran dan `clear_unpinned()`.
`stats_snapshot()` melaporkan hit, miss, penggusuran, jumlah yang disematkan,
dan kapasitas. `CacheKey.positional_parameter_count()` dan
`named_parameter_count()` melaporkan kemunculan placeholder anonim dan parameter
bernama yang berbeda.

### Membaca posting FTS5 {#reading-fts5-postings}

Modul `core.database.sqlite.native.fts5.index` menerima kemunculan melalui
`InvertedIndex.add_posting(term, posting(rowid, column, position))`. `flush()`
memindahkan kamus istilah saat ini ke dalam segmen L0. `lookup(&term)` berikutnya
menggabungkan kemunculan yang cocok dari setiap segmen dan buffer langsung dalam
urutan menaik ID baris, kolom, dan posisi token. `PostingList.get(index)`
mengembalikan kemunculan opsional dengan ketiga koordinat tersebut.
`term_frequency()` menghitung kemunculan dan `unique_rowids()` menghitung ID
baris bertanda yang berbeda.

Modul saudara melengkapi pipeline FTS5 dalam memori: `fts5.tokenizer`
menyediakan tokenizer `simple`, `unicode61`, `porter`, dan `trigram`;
`fts5.query.{ast, parser, executor, ranker}` mengurai kueri boolean
(`AND`/`OR`/`NOT`), frasa berpetik, dan `NEAR`, mengeksekusinya terhadap
`InvertedIndex`, serta memeringkat baris yang cocok dengan BM25
(`bm25_default()` menggunakan `k1 = 1.2`, `b = 0.75`); `fts5.merger`
menghitung keputusan pemadatan LSM di seluruh tingkat `L0`–`L3`; dan
`fts5.helpers` menyediakan pemformatan teks `highlight` dan `snippet`.

### Fasad adaptor Spindle {#spindle-adapter-façade}

`core.database.sqlite.SqliteConnection` mengadaptasi handle transaksi eksplisit,
pencadangan daring (`backup_init` / `backup_step` / `backup_finish` / `backup_to_path`),
hook, dan PRAGMA ke `core.database.common.error.DbError`. Gunakan `begin_tx`,
`commit_tx`, dan `rollback_tx` pada adaptor, serta gunakan
`core.database.sqlite.native.l7_api.Database` secara langsung untuk pekerjaan
transaksi bercakupan dan operasi BLOB inkremental (`blob_*`).

### Pool koneksi dan pelepasan {#connection-pools-and-release}

`SqlitePool`, `PgPool`, dan `MysqlPool` memiliki konfigurasi adaptornya masing-masing.
`launch` memvalidasi batas dan membuka jumlah minimum koneksi yang dikonfigurasi.
Nilai minimum nol menunda percobaan koneksi pertama hingga `acquire`. Ketika
adaptor mengembalikan galat pembukaan, pool meneruskannya ke pemanggil.
`ConnectionPool<C>` kustom menerima pabrik sinkron.

`acquire` yang berhasil mengembalikan `PooledConnection<C>` affine dengan ID
checkout baru. Koneksi dan arenanya bergerak bersama. Mengembalikan checkout
yang sehat membuat koneksi yang sama tersedia untuk digunakan ulang, termasuk
perubahan yang dibuat melalui `conn_mut()`.

Kedua metode pelepasan mengonsumsi checkout. Pilih disposisinya pada setiap
jalur pengembalian, termasuk galat.

| Pemanggilan | Perilaku setelah memperoleh kunci pool | Batasan |
|---|---|---|
| `release_healthy()` | Mereset arena koneksi, mengantrekan ulang koneksi dan arena, mengurangi hitungan checkout, lalu memberi tahu penunggu. | Pemanggil memberikan putusan sehat; pemanggilan ini tidak melakukan pemeriksaan kesehatan. |
| `release_discard(reason)` | Menghancurkan arena, melepaskan nilai koneksi, mengurangi hitungan checkout, lalu memberi tahu penunggu. | Tidak ada pemanggilan penutupan vendor eksplisit; membuang nilai tidak membuktikan bahwa sumber daya yang mendasarinya telah ditutup. |

Kedua metode mengembalikan `()`. Kunci yang teracuni mencegah antrean dan
penghitung diperbarui. Keluar dari cakupan, panik, dan pembatalan dapat
meninggalkan checkout dalam keadaan tertunda. Hentikan akuisisi baru sebelum
memanggil `drain`. Metode ini menunggu checkout yang tertunda hingga tenggat
waktu dan menghancurkan arena koneksi yang menganggur. Pembersihan koneksi
vendor bergantung pada tipe koneksi.

`pool.stats()` mengembalikan `PoolStatsSnapshot`. Bidang `idle`-nya menghitung
koneksi yang diparkir. `in_use` menghitung koneksi yang sedang di-checkout dan
reservasi yang pabriknya masih membuka koneksi. `total` adalah jumlah keduanya.
`total_acquired` menghitung checkout yang berhasil, `total_timeouts` menghitung
habis waktu akuisisi, dan `total_errors` menghitung pemanggilan pabrik yang
gagal. Setiap pelepasan sehat menaikkan `total_arena_resets`. Kunci pool yang
teracuni menghasilkan snapshot dengan ketujuh bidang bernilai nol. [Pool koneksi](https://github.com/verum-lang/verum/blob/main/core/database/common/pool_impl.vr)

`core.database.common.pool.PoolHandle<C>` adalah representasi protokol affine
yang terpisah. Tipe ini menyediakan konstruktor dan pengakses, tetapi tidak
memiliki implementasi `release`, `with_connection`, atau `Drop`. Tipe ini bukan
handle konkret yang dikembalikan oleh pool sinkron tersebut.

Pool PostgreSQL dan MySQL asinkron menggunakan penjaga affine yang berbeda:
`AsyncPgPoolGuard` dan `AsyncMysqlPoolGuard`. `release().await` eksplisit mereka
mencoba pengiriman saluran; tubuh `Drop` yang dideklarasikan mencoba `try_send`
non-pemblokiran. Keduanya membuang hasil pengiriman, dan tidak satu pun menerima
putusan sehat atau buang. Implementasi ini tidak membuktikan pengembalian yang
berhasil atau ketepatan waktu destruktor di seluruh eksekusi interpreter dan
native, khususnya saat panik atau pembatalan. Lihat jalur pelepasan di
`core/database/common/pool_impl.vr`,
`core/database/postgres/async_pool.vr`, dan
`core/database/mysql/async_pool.vr` untuk perilaku tingkat sumber.

### Mengamati transfer COPY {#observing-copy-transfers}

Penulis COPY PostgreSQL dan transfer massal MySQL mengekspos
`CopyMetricsSnapshot`. Metode `chunks_sent()` dan `bytes_sent()`-nya menghitung
penulisan yang berhasil. `cancellations()` melaporkan peristiwa pembatalan.
`last_write_us()` mengembalikan waktu penulisan terakhir dalam mikrodetik sejak
epoch Unix, dengan nilai nol saat inisialisasi.

`CopyMetrics.clone()` berbagi penghitung langsung. Snapshot menyimpan angka
yang disalin dan mempertahankan nilainya saat transfer berlanjut. Setiap
penghitung disampel secara independen selama penulisan konkuren.
`microseconds_since_last_write()` mengembalikan `-1` sebelum penulisan pertama
dan menjepit waktu berlalu menjadi nol jika jam dinding mundur.

### Mencoba ulang operasi basis data {#retrying-a-database-operation}

Gunakan `run_with_retry_sync(policy, body)` untuk operasi yang dapat dijalankan
ulang dengan aman. Tubuh fungsi mengembalikan `Result<R, DbError>`. Runner
mengembalikan keberhasilan pertama, atau galat asli ketika `DbError.is_retryable()`
bernilai salah atau anggaran percobaan habis. `RetryPolicy.default()` mengizinkan
lima percobaan termasuk yang pertama, `aggressive()` mengizinkan sepuluh, dan
`disabled()` menjalankan tubuh sekali. [Kebijakan coba ulang](https://github.com/verum-lang/verum/blob/main/core/database/common/retry.vr)

Setiap percobaan ulang mengambil jeda antara nol dan batas atas eksponensial
saat ini. `policy.with_seed(seed)` menghasilkan jeda yang sama pada setiap
eksekusi. Seed nol memilih urutan bawaan. Runner sinkron menunggu sebelum
percobaan berikutnya. `run_with_retry` asinkron menerima tubuh yang sama dan
menunggu pewaktu dengan `await`. Varian `run_with_retry_inspect_sync` dan
`run_with_retry_inspect` memanggil pengamat sebelum setiap percobaan ulang
dengan nomor percobaan yang gagal (dimulai dari satu), pesan galat, dan jeda
yang dipilih dalam milidetik. [Runner coba ulang](https://github.com/verum-lang/verum/blob/main/core/database/common/retry_run.vr)

### Penentuan ukuran pool adaptif {#adaptive-pool-sizing}

`VegasSizerState.new(AdaptiveSizerConfig.default(cpu_count))` dimulai pada satu
koneksi per CPU, dengan minimum satu. Batas atas bawaan adalah dua kali ukuran
awal, dibatasi hingga `Int.MAX`. Masukkan latensi akuisisi dalam milidetik ke
`record_acquire_latency`. Setelah mengamati latensi positif, `tick()`
membandingkan latensi yang dihaluskan dengan latensi minimum yang tercatat.
Selisih di bawah 3 ms menaikkan rekomendasi sebesar satu dan selisih di atas 6 ms
menurunkannya sebesar satu. Nilai dari 3 hingga 6 ms mempertahankan ukuran saat
ini. `resize_count()` menghitung perubahan pada ukuran yang direkomendasikan. [Konfigurasi ukuran](https://github.com/verum-lang/verum/blob/main/core/database/common/pool.vr) · [Pengawas pool](https://github.com/verum-lang/verum/blob/main/core/database/common/pool_supervisor.vr)

### Mengompilasi predikat penyempurnaan ke SQL CHECK {#compiling-refinement-predicates-to-sql-check}

`core.database.common.check_codegen` menerjemahkan predikat penyempurnaan Verum terstruktur (`RefinementPredicate`) menjadi badan klausa SQL `CHECK` khusus dialek untuk DDL pertahanan berlapis di seluruh PostgreSQL, MySQL, dan SQLite.

Bangun predikat dengan konstruktor ringkas (`int_range`, `int_min`, `int_max`, `positive`, `non_negative`, `len_min`, `len_max`, `len_range`, `not_empty`, `regex`, `one_of_int`, `one_of_text`, `or_null`, `all`, `any`, `not_`) dan turunkan dengan `to_check_sql(&pred, &col, adapter)` atau `to_check_sql_for_column(&pred, &col, nullable, adapter)`:

- **Normalisasi**: predikat trivial (`RpTrue`, `all([])` kosong, atau `or_null(RpTrue)`) mengembalikan `Maybe.None` sehingga pemanggil dapat melewatkan klausa `CHECK ()` kosong; rentang terbalik (`lo > hi`) dan himpunan `one_of_*` kosong tereduksi menjadi `FALSE`; `int_range(v, v)` degenerat menyusut menjadi `= v`.
- **Nullabilitas**: `to_check_sql_for_column` melepas pembungkus `or_null(...)` terluar ketika `nullable` bernilai `false` agar kolom non-null tidak memancarkan cabang `IS NULL OR (...)` yang redundan.
- **Aturan dialek**: PostgreSQL dan SQLite mengutip pengidentifikasi kolom dengan tanda kutip ganda (`"col"`) sementara MySQL menggunakan backtick (`` `col` ``); fungsi panjang diturunkan ke `char_length` (PostgreSQL), `CHAR_LENGTH` (MySQL), dan `length` (SQLite); predikat regex memancarkan `~` pada PostgreSQL serta `REGEXP` pada MySQL (menggandakan garis miring terbalik untuk literal string) dan SQLite.

```verum
mount core.database.common.check_codegen.{
    all, int_range, len_max, not_empty, or_null, to_check_sql_for_column,
};
mount core.database.common.error.{AdPostgres, AdMysql, AdSqlite};

fn emit_constraints() {
    let age_pred = int_range(18, 120);
    let pg = to_check_sql_for_column(&age_pred, &"age", false, AdPostgres).unwrap();
    assert_eq(pg, "\"age\" >= 18 AND \"age\" <= 120");

    let tag_pred = or_null(all([not_empty(), len_max(32)]));
    let my = to_check_sql_for_column(&tag_pred, &"tag", true, AdMysql).unwrap();
    assert_eq(my, "`tag` IS NULL OR (CHAR_LENGTH(`tag`) >= 1 AND CHAR_LENGTH(`tag`) <= 32)");

    let sq = to_check_sql_for_column(&tag_pred, &"tag", false, AdSqlite).unwrap();
    assert_eq(sq, "length(\"tag\") >= 1 AND length(\"tag\") <= 32");
}
```

[Pembangkitan kode CHECK](https://github.com/verum-lang/verum/blob/main/core/database/common/check_codegen.vr)

### Handle pool bertipe kapabilitas {#capability-typed-pool-handles}

`Database<P, C>` menyimpan pool bersama bertipe `P`. Penandanya `C` memilih
metode adaptor yang dapat dipanggil oleh handler. Adaptor meminjam pool yang
mendasarinya untuk checkout. Aplikasi dapat memeriksa penanda melalui
`capability_name()` dan flag waktu jalan melalui `capabilities().has(flag)`.

Gunakan `SqliteConnection.query_all(&sql)` untuk membaca setiap baris dalam
urutan hasil. `query_first(&sql)` berhenti setelah baris pertama dan
mengembalikan daftar kosong bila kueri tidak menghasilkan satu pun. Kedua
metode menerima referensi koneksi bersama. Keduanya membaca hasil SELECT dan
PRAGMA katalog. Penulisan yang dikirim melalui salah satu metode kueri
mengembalikan SQLSTATE `25006`. Gunakan `SqliteConnection.execute` untuk
perubahan.

Mount protokol operasi dari `core.database.sqlite` saat menggunakan
`Database<SqlitePool, C>`. Penanda `C` menentukan operasi mana yang dapat
dipanggil oleh handle.

| Protokol | Kapabilitas yang diperlukan | Operasi |
| --- | --- | --- |
| `SqliteReadDatabase` | `CanRead` | `query_rows`, `query_first` |
| `SqliteWriteDatabase` | `CanWrite` | `execute_simple` |
| `SqliteSchemaDatabase` | `CanDdl` | `execute_ddl` |
| `SqliteTransactions` | `CanTx` | `begin`, `begin_immediate`, `begin_exclusive` |
| `SqliteRawDatabase` | `CanUnsafe` | `execute_raw_unsafe` |
| `SqlitePoolMetrics` | `Capability` | `pool_stats` |

Kueri yang berhasil dengan nol baris mengembalikan daftar kosong dari
`query_rows` dan `Maybe.None` dari `query_first`. Setiap transaksi menahan satu
checkout pool hingga `commit()` atau `rollback()` mengonsumsi
`SqliteTxScope<SqlitePool>`-nya. Basis data SQLite dalam memori anonim milik
satu koneksi. Pool dengan maksimum satu mempertahankan tabelnya di seluruh
pelepasan sehat. Membuang koneksi tersebut membuat checkout berikutnya membuka
basis data baru.
[Koneksi SQLite](https://github.com/verum-lang/verum/blob/main/core/database/sqlite/connection.vr) · [Operasi SQLite ter-pool](https://github.com/verum-lang/verum/blob/main/core/database/sqlite/typed_database.vr)

Handle admin dapat menyempit ke akses baca/tulis/transaksi atau baca-saja.
Handle tersebut juga dapat mendelegasikan COPY secara eksplisit. Handle `DbCopy`
yang dihasilkan membawa READ, WRITE, dan COPY. Handle tersebut dapat menyempit
ke `DbRead`. Handle notifikasi PostgreSQL membawa READ dan NOTIFY. Buat satu
dari pool menggunakan `notify_database_from_pool`. Server basis data menegakkan
hak istimewa peran terautentikasi untuk teks SQL yang dikirim oleh sebuah
metode. [Handle basis data](https://github.com/verum-lang/verum/blob/main/core/database/common/db_handle.vr) · [Penanda kapabilitas](https://github.com/verum-lang/verum/blob/main/core/database/common/capability.vr)

### Snapshot katalog {#catalog-snapshots}

PostgreSQL dan MySQL mengekspos `introspect_schema(conn, schema)` pada modul
`introspect` masing-masing adaptor. Hasilnya adalah `core.database.common.schema.SchemaSnapshot`.
Gunakan `snapshot.table("", name)` untuk mencari tabel di skema bawaan yang
ditangkap, atau teruskan nama skema secara eksplisit. `schema_diff.diff(before, after)`
mengembalikan daftar perubahan terurut dan menjaga kedua snapshot masukan tetap
tersedia bagi pemanggil.

Kunci asing komposit menjaga setiap kolom lokal berpasangan dengan kolom
rujukannya yang bersesuaian. Adaptor PostgreSQL membaca pasangan tersebut dalam
urutan batasan, termasuk ketika kunci asing menamai kolom rujukan dalam urutan
yang berbeda dari indeks uniknya.

SQLite mengekspos `introspect(&conn)` (meminjam `&SqliteConnection`) di `core.database.sqlite.introspect`.
Fungsi ini membaca versi mesin dari `sqlite_version()` dan memeriksa kelas
penyimpanan serta posisi bidang katalog. Versi yang hilang, baris yang rusak,
atau tabel yang dikenal tanpa metadata kolom mengembalikan galat basis data.
Mesin SQL native belum memiliki pembuatan baris untuk PRAGMA katalog, sehingga
snapshot skema SQLite langsung yang lengkap belum tersedia.

### Entri jurnal migrasi {#migration-journal-entries}

Protokol netral-vendor `MigrationStore` di
`core.database.common.migrations.store` mengambil kepemilikan atas
`JournalEntry` yang diteruskan ke `upsert_entry(entry)` dan
`execute_step(sql, entry)`. Adaptor dapat mempertahankan baris di jurnalnya
setelah pemanggilan selesai. Pernyataan yang diteruskan ke `execute_step` adalah
`&Text` bersama. Runner meminjamnya dari rencana migrasi untuk langkah maju
maupun rollback.

Adaptor SQLite native melaporkan `migration_atomicity_unavailable` sebelum
menjalankan langkah transaksional karena perubahan skema bertahan melewati
rollback. Dengan `transactional` disetel ke `false`, adaptor mengeksekusi SQL
lalu menulis entri jurnal. Kegagalan SQL membawa kode `migration_sql` dan
diagnostik SQLite yang mendasarinya.

### Permukaan paritas Postgres + MySQL {#postgres-mysql-parity-surface}

Pola arsitektur yang sama meluas ke backend lainnya:

| Kapabilitas | SQLite | Postgres | MySQL |
|---|---|---|---|
| Transaksi affine | `SqliteTransaction` | `PgTransaction` | `MysqlTransaction` |
| Pembatalan kueri | `(sqlite3_interrupt)` | `cancel_running_query` | `cancel_running_query` / `cancel_session` (`AsyncMysqlConnection`) |
| LISTEN/NOTIFY / aliran replikasi | `(tidak ada padanan)` | `listen` / `notify` / `take_notifications` | Streaming binlog (`BinlogConfig`, `connect_binlog_async`) |
| Pemasukan massal (bulk ingest) | `(batch transaksi)` | `copy_in_text_lines` / `copy_out_bytes` | `load_data_local_async` / `LoadDataCsvConfig` |
| Pernyataan terpersiapkan | `prepare` | protokol diperluas (extended) | `prepare` / `execute_prepared` |
| Pencadangan daring | `backup_*` | `(pg_basebackup — sisi server)` | `(mysqldump — sisi server)` |
| Hook | commit / rollback / update | `(replikasi logis — server)` | `(binlog — server)` |
| Pragma bertipe | `pragma_*` | `(tidak ada padanan)` | `(tidak ada padanan)` |
| I/O BLOB | `blob_*` | nilai bytea (objek besar tidak tersedia) | BLOB server |

### `SqliteApiDbError` — Tipe jumlah bertag bergaya SQLSTATE {#sqliteapidberror-sqlstate-style-tagged-sum}

Dua tipe galat yang berbeda berada di bawah modul ini dan perbedaannya penting
saat melakukan `match`. Yang satu ini milik loom, di
`core.database.sqlite.native.l7_api`, dan bernama
**`SqliteApiDbError`**. Tipe `DbError` LINTAS-ADAPTOR
(`core/database/common/error.vr`) adalah tipe jumlah yang sama sekali berbeda —
`ConnectionFailed`, `QueryFailed`, `DecodeFailed`, `EncodeFailed`,
`TimedOut`, `Cancelled`, `RefinementViolated`, `PoolFailure`,
`AuthFailed`, `Adapter` — dan itulah yang dimunculkan oleh adaptor Postgres atau
MySQL.

Adaptor dapat membangun `DbError.QueryFailed` dengan `SqlState` dari
`SqlState.parse`, yang menerima lima huruf atau digit ASCII huruf besar.
`state.code()` meminjam teks yang telah divalidasi. Untuk galat khusus-vendor,
`AdapterSpecific.new(adapter, code, message, retryable)` mencatat kode milik
adaptor sendiri beserta pesan diagnostiknya. Pengakses `code()` dan `message()`
meminjam nilai-nilai tersebut. Pesan vendor dapat memuat rincian server.

Adaptor SQLite mempertahankan pesan native untuk `IOERR` dan `CANTOPEN`.
Keduanya menghasilkan `DbError.Adapter` yang tidak dapat dicoba ulang. Pertikaian
kunci (`BUSY` atau `LOCKED`) mengizinkan percobaan ulang. Pernyataan yang
terinterupsi menghasilkan `DbError.Cancelled`, dan kegagalan batasan membawa
SQLSTATE `23000`.

Layanan dapat menggunakan `DbError.is_retryable()` untuk keputusan percobaan
ulang dan `as_constraint_violation()` untuk kegagalan batasan terstruktur.
Pelanggaran yang dikembalikan mengekspos `kind()` dan `detected_at()`, ditambah
`column()` dan `predicate()` opsional. Penyempurnaan di sisi klien memasok
kolom dan predikatnya. Pelanggaran di sisi server menurunkan jenisnya dari
SQLSTATE dan dapat memasok nama batasan yang dikutip di dalam `predicate()`.

```verum
public type SqliteApiDbError is
      DbOk
    | DbGeneric(Text)
    | DbBusy                       // pertikaian kunci; coba ulang
    | DbLocked                     // kunci dipegang transaksi lain
    | DbOutOfMemory
    | DbReadonly                   // percobaan tulis pada koneksi baca-saja
    | DbInterrupted                // pembatalan pengguna
    | DbIoError(Text)              // kegagalan VFS di bawahnya
    | DbCorrupt(Text)              // pelanggaran checksum halaman / format
    | DbFull                       // disk penuh
    | DbCannotOpen(Text)
    | DbConstraint(Text)           // PK, UNIQUE, CHECK, FK
    | DbDataTypeMismatch
    | DbMisuse(Text)               // pelanggaran kontrak API (bug pemanggil)
    | DbAuthDenied
    | DbBindRange(Int)             // indeks parameter di luar rentang
    | DbNotADatabase
    | DbCompileError(CompileError) // parser / resolver / planner
    | DbConnectionError(ConnectionError)
    | DbStmtError(StmtError)
    | DbUnsupported(Text);         // fitur SQL tidak didukung
```

Pemetaan dari galat L6 ke `SqliteApiDbError` dilakukan di
`db_error_from_conn` —
`ConnectionError.NotWritable` milik L6 menjadi `DbReadonly`, `NotAdmin`
menjadi `DbAuthDenied`, dan seterusnya. Galat eksekusi VDBE tingkat rendah
dibungkus di bawah `DbStmtError`.

### Memetakan `DbError` ke respons HTTP (Weft) {#dberror-into-response}

`core.database.common.into_response` mengimplementasikan `core.net.weft.error.IntoResponse` untuk `DbError` sehingga handler HTTP mengembalikan respons yang konsisten dan aman untuk publik tanpa mengekspos teks SQL mentah, kode vendor, atau rincian internal server. Pelanggaran batasan baik dari penyempurnaan di sisi klien (`RefinementViolated`) maupun kode SQLSTATE server `22xxx`/`23xxx` diutamakan atas tabel kategori generik:

| Klasifikasi `DbError` | Status HTTP | Badan respons |
|---|---|---|
| `CkUnique` / `CkForeignKey` / `CkRestrictViolation` | `409 Conflict` | `"conflict"` / `"foreign key violation"` / `"restrict violation"` |
| `CkCheck` / `CkNotNull` / `CkDataException` | `422 Unprocessable Entity` | `"validation failed"` / `"missing required field"` / `"value out of range"` |
| `EcTransient` (`TimedOut`, `ConnectionFailed`, `PoolFailure`, `QueryFailed` / `Adapter` yang dapat dicoba ulang) | `503 Service Unavailable` | `"service temporarily unavailable"` |
| `EcSecurity` (`AuthFailed`) | `403 Forbidden` | `"access denied"` |
| `EcUpstream` (`DecodeFailed`, `QueryFailed` / `Adapter` yang tidak dapat dicoba ulang) | `502 Bad Gateway` | `"upstream error"` |
| `EcPermanent` | `500 Internal Server Error` | `"internal error"` |
| `EcClient` (`Cancelled`, `EncodeFailed`, `CkOther`) | `400 Bad Request` | Ringkasan `DbError.message()` yang aman untuk publik |

Mount `core.database.common.into_response.*` bersama `core.net.weft.error.IntoResponse` saat mengonversi nilai `DbError` melalui batas `IntoResponse` generik. [Jembatan respons HTTP](https://github.com/verum-lang/verum/blob/main/core/database/common/into_response.vr)

## L0 — sistem berkas virtual {#l0-virtual-filesystem}

Protokol `VfsProtocol` mengabstraksikan penyimpanan; kode produksi dan kode uji
berbicara dengan permukaan ini secara seragam.

```verum
public type VfsProtocol is protocol {
    type File;
    fn open(&self, path: &Text, flags: OpenFlags) -> Result<Self.File, VfsError>;
    fn delete(&self, path: &Text, sync_dir: Bool) -> Result<(), VfsError>;
    fn access(&self, path: &Text, kind: AccessKind) -> Result<Bool, VfsError>;
    fn full_pathname(&self, path: &Text) -> Result<Text, VfsError>;
    fn random_bytes(&self, len: Int) -> Result<List<Byte>, VfsError>;
    fn current_time(&self) -> Timestamp;
    fn get_last_error(&self) -> Maybe<VfsError>;
    fn sleep_us(&self, micros: Int);
};
```

Setiap penyedia mendeklarasikan tipe asosiasi `File`-nya. Rekaman bersama
`OpenFlags`, `SyncFlags`, `DeviceFlags`, `Timestamp`, dan `ShmLockFlags`
mengekspos bidang-bidangnya sehingga penyedia dapat membaca permintaan dan
melaporkan kapabilitas. `VfsError` mengekspos `kind` dan `message` agar
pemanggil dapat menangani kegagalan penyimpanan. `flags_default`, `flags_rwc`,
`flags_ro`, `sync_default`, `sync_full`, dan `device_flags_default` memasok
nilai awal yang sesuai.

| Backend | Tujuan |
|---------|---------|
| `MemDbVfs` | Murni dalam memori untuk basis data `:memory:` dan eksekusi DST |
| `MockVfs` | Injeksi kesalahan — `inject_crash_after_fsync(n)`, `inject_partial_write(offset, bytes)`, `set_disk_full_after(cap_bytes)`, `power_cycle()`, `num_blobs()` — untuk pengujian determinisme |
| `PosixVfs` | Backend Linux / macOS (`@cfg(any(target_os = "linux", target_os = "macos"))`); `open` + `pread` + `pwrite` + `fsync` + penguncian penasihat POSIX |
| `Win32Vfs` | Backend Windows (`@cfg(target_os = "windows")` di `l0_vfs/win32_vfs.vr`); VFS handle-berkas Windows sinkron yang mengekspor ulang `file_vfs.{FileVfs, DatabaseFile}` |

### Penguncian SQLite lima-status {#five-state-sqlite-locking}

Mesin status penguncian tingkat-berkas SQLite dimodelkan di `core.database.sqlite.native.l0_vfs.locking`:

```mermaid
stateDiagram-v2
    [*] --> Unlocked
    Unlocked --> Shared: acquire_shared (baca)
    Shared --> Reserved: acquire_reserved (niat tulis)
    Reserved --> Pending: acquire_pending (tunggu eksklusif)
    Pending --> Exclusive: acquire_exclusive
    Shared --> [*]: release_all
    Reserved --> [*]: release_all
    Pending --> [*]: release_all
    Exclusive --> [*]: release_all
```

`PENDING_BYTE`, `RESERVED_BYTE`, `SHARED_FIRST`, `SHARED_SIZE` cocok dengan
konstanta offset-byte pada spesifikasi format berkas SQLite sehingga tata letak
pada disk dapat bertukar secara bolak-balik dengan C-SQLite.

## L1 — pager (aktor) {#l1-pager-actor}

Pager memiliki cache halaman dan jurnal WAL / rollback. Ia berjalan
sebagai aktor yang diawasi — setiap `read` / `write` / `begin_tx` / `commit`
melewati kotak surat bertipe, yang berarti:

- Pembaca konkuren berbagi snapshot melalui WAL tanpa saling memblokir.
- Permintaan yang rusak tidak pernah memicu panik pada aktor — pemeriksaan
  invarian berjalan sebelum mutasi di-commit.
- Checkpointing berjalan pada aktor sejawatnya sendiri; tekanan balik
  (backpressure) merambat melalui ukuran kotak surat aktor, bukan mutex global.

## L2 — lapisan rekaman {#l2-record-layer}

Rekaman berkode varint dengan aturan koersi "type affinity" milik SQLite
(`TEXT`, `NUMERIC`, `INTEGER`, `REAL`, `BLOB`). Kolasi dapat dipasang secara
pluggable melalui struct rekaman `Collation` (`CollationKind`,
`UserCollationFn`, dan `CollationRegistry`); `BINARY`, `NOCASE`, dan `RTRIM`
disertakan langsung di dalam pohon kode.

## L4 — VDBE {#l4-vdbe}

VDBE adalah mesin virtual bytecode SSA-register — mesin abstrak yang sama
dengan yang digunakan oleh implementasi C SQLite. Program yang dikompilasi oleh
L5 berjalan di L4 melalui `PreparedStatement.step()`, yang mengembalikan salah
satu dari:

```verum
public type StepResult is
    | Done                              // pernyataan selesai
    | Row(reg_start: Int, n_cols: Int)  // awal baris + jumlah kolom; panggil column(i) untuk membaca
    | Yield                             // yield korutin (CTE rekursif, trigger)
    | ExecError(code: Int, msg: Text);  // kode galat SQLite diperluas + pesan
```

Pipeline SSA opsional mengangkat program register dengan
`lift_vdbe_to_ssa(&program)`. Fungsi ini mengembalikan `Result<SsaProgram, Text>`.
Program yang berhasil dapat dioptimalkan atau diteruskan ke `lower_ssa_to_vdbe`.
Pada percabangan atau perulangan, pembacaan register menggunakan nilai dari sisi
(edge) yang benar-benar memasuki blok. Pembacaan register sebelum penulisan
pertamanya menggunakan nilai awalnya dari `VdbeState`. Status baru
menginisialisasi register ke SQL `NULL`, dan `set_reg` dapat memasok masukan
eksplisit sebelum eksekusi. Pengangkatan mengembalikan galat dengan alamat
instruksi ketika menemui operasi yang tidak didukung, seperti pengikatan
parameter posisional.

### Fungsi SQL bawaan dan metadata distribusi {#sqlite-builtins-and-distribution}

`core.database.sqlite.native.builtins` menyusun katalog fungsi SQL bawaan SQLite di balik satu otoritas kode-kabel tunggal (`builtins.registry`) dan penyalur (`builtins.dispatch.eval_scalar`):

| Modul | Cakupan |
| --- | --- |
| `builtins.registry` | Bijeksi kode-kabel `ScalarKind` (`kind_code` / `kind_from_code`), alias `kind_from_name` tidak peka huruf besar/kecil (`substring`, `power`, `ceiling`), validasi `Arity`, dan taksonomi `AggregateKind` |
| `builtins.dispatch` | `eval_scalar(&ScalarKind, &List<Register>) -> Result<Register, Text>` yang merutekan opcode `ScalarFn` VDBE lintas keluarga string, numerik, matematika, metadata, dan tanggal/waktu (termasuk pembalikan `KNotLike` dan galat luapan `Int64.MIN` pada `KAbs`) |
| `builtins.string_fns` | `length`, `lower`/`upper`, `substr` berindeks-1, `trim`/`ltrim`/`rtrim` 1 dan 2 argumen, `replace`, `instr`, `hex`/`unhex`, `unicode`/`char_from_codepoints`, `concat`/`concat_ws`, `sql_quote`, `like` (dengan `ESCAPE`), `glob`, dan `soundex` |
| `builtins.numeric_fns` | `abs`, `round`, `sign`, `coalesce`, `ifnull`, `nullif`, skalar `min_var`/`max_var`, `iif`, `RngState` (`random`/`random_blob`), `zero_blob`, dan `likely`/`unlikely`/`likelihood` |
| `builtins.math_fns` | Bawaan matematika IEEE (`pi`, `sqrt`, `ceil`, `floor`, `trunc`, `exp`, `ln`, `log`/`log2`/`log10`, `pow`, `modulo`, trigonometri, trigonometri invers, hiperbolik, `degrees`/`radians`) dengan semantik `RNull` untuk galat domain |
| `builtins.aggregate_fns` & `builtins.window_fns` | Akumulator berstatus untuk `COUNT`, `SUM`, `AVG`, `MIN`, `MAX`, `TOTAL`, `GROUP_CONCAT`, `STRING_AGG`, serta fungsi jendela bingkai (`ROW_NUMBER`, `RANK`, `DENSE_RANK`, `PERCENT_RANK`, `CUME_DIST`, `NTILE`, `LAG`, `LEAD`, `FIRST_VALUE`, `LAST_VALUE`, `NTH_VALUE`) |
| `builtins.datetime_fns` & `builtins.meta_fns` | Konversi kalender Gregorian proleptik (`Calendar`)/Julian, penguraian ISO-8601, `date_fn`/`time_fn`/`datetime_fn`/`julianday`/`unixepoch`/`strftime`/`timediff`, pengubah tanggal, `typeof_value`, string versi, dan penghitung DML `MetaCtx` |
| `builtins.json_fns` & `builtins.json_path` | Penguraian/validasi/ekstraksi JSON1 (`json_valid`, `json_canonical`, `json_type`, `json_array_length`, `json_extract`, `json_array`, `json_object`, `json_quote`), tata bahasa jalur (`parse_path`), mutator murni (`SmSet`/`SmInsert`/`SmReplace`, `apply_remove`), dan `apply_patch` RFC 7396 |

Metadata build sejawat berada di bawah `core.database.sqlite.native.distribution`: `version` (`DistributionVersion`, `loom_version`, `version_string`, `sqlite_version_compat`, `precedes`/`at_least`), `features` (`FeatureFlag`, `loom_features`, `enabled_features`, `feature_enabled`/`feature_lookup` tidak peka huruf besar/kecil, dengan `ENABLE_LOAD_EXTENSION` nonaktif secara bawaan), serta `manifest` (`BuildManifest`, `manifest_default`, `has_feature`, `one_line_summary`).

## L5 — frontend SQL {#l5-sql-frontend}

Pipeline klasik: lexer → parser → AST → resolver (pengikatan nama +
afinitas tipe) → planner (model biaya ruang-pencarian) → codegen
(bytecode VDBE). Permukaan SQL yang didukung:

| Kategori | Permukaan |
|----------|---------|
| DDL | `CREATE TABLE`, `DROP TABLE`, `CREATE INDEX`, `DROP INDEX` |
| DML | `INSERT`, `UPDATE`, `DELETE`, `SELECT` (join, subkueri, CTE) |
| TX | `BEGIN [DEFERRED \| IMMEDIATE]`, `COMMIT`, `ROLLBACK` |
| Ekspresi | aritmetika, perbandingan, `IS NULL`, `IN (…)`, `CASE … WHEN`, fungsi skalar bawaan |

Parser SQL native menerima `ON CONFLICT … DO NOTHING` dan
`ON CONFLICT … DO UPDATE SET …` di dalam `INSERT`. Parser mempertahankan urutan
klausa konflik, predikat `WHERE`-nya, dan ekspresi seperti `excluded.name`.
Mengeksekusi salah satu bentuk melalui basis data native mengembalikan galat
perencanaan sebelum ada baris yang berubah.

Fitur SQL lanjutan (CTE rekursif, `WITHIN GROUP`, `OVER (…)`, FTS, RTree)
ditampilkan melalui katalog `core.database.sqlite.native` — mesin mengenali
bentuk kata kuncinya dan mengembalikan diagnostik *fitur tidak didukung* yang
terstruktur sehingga pemanggil dapat mendeteksi dan melakukan fallback alih-alih
crash di tengah kueri.

## L6 — sesi {#l6-session}

`SqliteNativeConnection` menyimpan:

- `SqliteFile` yang terbuka (melalui L0)
- handle pager (referensi aktor)
- `SchemaCache` — katalog dalam memori untuk tabel / indeks / trigger, yang
  diperbarui oleh DDL
- status transaksi (`TxState` yang melacak `TxMode.TmAutocommit` / `TmDeferred` /
  `TmImmediate` / `TmExclusive`)

`PreparedStatement.sql_text()` meminjam SQL asli dari program yang terkompilasi.
Metode ini mempertahankan spasi putih dan komentar di seluruh reset pernyataan.
SQLite menyelesaikan setiap nama tabel terhadap katalog koneksi saat
mempersiapkan pernyataan. Pembacaan, penyisipan, pembaruan, dan penghapusan
mengalamatkan baris tabel tersebut. Kueri majemuk dapat membaca beberapa tabel
pada koneksi yang sama. Setiap pernyataan terpersiapkan membaca snapshot baris
dalam memori untuk akar tabelnya. Menutup atau membuka ulang kursor
mempertahankan perubahan pernyataan tersebut. Setelah penulis manual mencapai
`StepResult.Done`, teruskan pernyataan ke `Database.flush_statement`. Metode ini
mengembalikan pernyataan jika berhasil. Pernyataan yang gagal membiarkan baris
koneksi tetap utuh. Jika pernyataan lain telah mengubah akar yang sama,
persiapkan penulis lagi dari baris terbaru.

API transaksi koneksi memulihkan baris dalam memorinya saat rollback dan
mempertahankannya saat commit. Kursor dalam memori mengidentifikasi baris tabel
berdasarkan posisinya. Menghapus baris sebelumnya dapat mengubah ROWID yang
dilaporkan untuk baris tersebut.

### Penyedia tabel virtual {#virtual-table-providers}

Penyedia mengimplementasikan `VirtualTable` dari `core.database.sqlite.native.vtabs.protocol`.
Metode `create` dan `connect`-nya mengembalikan `VtabSchema` yang menjelaskan
kolom, afinitasnya, dan kolom mana yang tersembunyi. Di dalam `best_index`,
penyedia membaca batasan dan pengurutan yang diminta dari `IndexInfo`
(menggunakan pembantu dari `vtabs.index_info`: `add_constraint`, `add_order_by`,
`use_constraint`, `op_name`, dan `count_usable`). Untuk setiap batasan yang
diterimanya, penyedia menyetel entri `constraint_usage` yang sesuai. `arg_slot`
positif menetapkan argumen berbasis-satu ke metode `filter` milik kursor. Nol
membiarkan batasan tidak terpakai. Setel `omit` hanya ketika kursor menegakkan
batasan itu sendiri.

`vtabs.registry` memelihara pengikatan modul per koneksi
(`registry_with_builtins` mendaftarkan sebelumnya `dbstat`, `generate_series`,
`pragma_table_info`, `pragma_index_list`, `pragma_index_info`,
`pragma_foreign_key_list`, `json_each`, dan `json_tree`, serta mendukung `find`
yang tidak peka huruf besar/kecil dan `register` pengguna). Implementasi tabel
virtual bawaan disediakan di bawah `core.database.sqlite.native.vtabs`:
`generate_series` (deret bilangan bulat naik/turun dengan kolom tersembunyi
`start`/`stop`/`step`), `csv` (`parse_row_at`/`parse_all` RFC-4180,
`options_tsv`, `infer_schema` sadar-header, dan `CsvCursor`), `dbstat` (skema
dan kursor statistik per halaman), `json_each` (kursor anak langsung `json_each`
dan kursor rekursif `json_tree`), `pragma_table` (pembungkus skema/kursor untuk
PRAGMA introspeksi), `rtree` (indeks spasial N-dimensi dalam memori), serta
`fts5` (pencarian teks penuh indeks terbalik multi-segmen dengan tokenizer
`simple`, `porter`, `unicode61`, dan `trigram`, pemadatan tingkat melalui
`merger`, evaluasi kueri `MATCH` dengan pemeringkatan BM25, reklamasi DML
tombstone, serta pembantu `highlight`/`snippet`/`bm25_for_row`).

### Subsistem waktu jalan, pemeliharaan, dan verifikasi Loom {#loom-subsystems}

Subsistem murni-Verum mandiri tambahan di bawah `core.database.sqlite.native` mencakup perencanaan kueri, view, statistik, trigger, pencadangan daring, pemeriksaan integritas, vacuum, penyaluran hook, simulasi deterministik, dan pengujian diferensial:

| Subsistem | Modul | Permukaan |
| --- | --- | --- |
| **`planner_cost`** | `cost`, `stats`, `selectivity`, `join_order`, `explain` | Model biaya `AccessMethod` (`estimate_full_scan`, `estimate_rowid_lookup`, `estimate_index_seek`, `estimate_index_range`, `estimate_covering_index`), `TableStats`/`IndexStats`/`StatsRegistry`, kombinator selektivitas `PredicateKind`, pengurutan gabungan `greedy`/`dp_choose`, dan `ExplainBuilder` |
| **`views`** | `spec`, `store` | Metadata `ViewDef` (cakupan sementara/skema dan aritas alias kolom eksplisit) serta pendaftaran `ViewStore` per koneksi (`add` dengan penanganan `IF NOT EXISTS`, `lookup`, `names`, dan `drop_named`) |
| **`statistics`** | `stat1`, `histogram`, `analyze`, `selectivity` | Tabel duplikat-awalan `sqlite_stat1` (`Stat1Row`, `Stat1Table`), histogram sampel kumulatif `sqlite_stat4` (`Stat4Histogram`), mesin status `AnalyzeEngine` multi-tabel, serta estimasi selektivitas `PredicateShape` (`estimate_with_stat1`, `estimate_with_stat4`, `combine_and`, `combine_or`) |
| **`triggers`** | `spec`, `store`, `fire` | `TriggerTiming`/`TriggerEvent` (termasuk filter kolom `UPDATE OF`), pencarian dan penghapusan `TriggerStore`, validasi `OLD`/`NEW` pada `RowBinding`, tindakan konflik `RAISE(...)`, serta penjaga kedalaman rekursi |
| **`backup`** | `state`, `policy`, `progress` | Mesin status fase `BackupEngineHandle` (`Initialised` → `Streaming` → `Done`/`Failed`) dengan rollback baca-ulang (reread), implementasi `ThrottlePolicy` (`UnlimitedThrottle`, `BoundedPagesThrottle`, `AdaptiveThrottle`), serta snapshot ETA dan `render` satu-baris pada `ProgressTracker` |
| **`integrity`** | `error`, `mode`, `report`, `engine` | Taksonomi `IntegrityError` lima belas varian di lima wadah `ErrorClass`, penyaringan `CheckMode` (`integrity_check`, `quick_check`, `foreign_key_check`, `cell_size_check`), penghitungan `IntegrityReport`, serta eksekusi bertahap `IntegrityEngine` |
| **`vacuum`** | `mode`, `incremental`, `relocator`, `engine` | Matriks izin `AutoVacuumMode` / `VacuumOp` (`NONE`, `FULL`, `INCREMENTAL`), pemangkasan daftar-bebas LIFO `IncrementalSession`, pemetaan ulang penunjuk halaman `Relocator`, serta mesin fase `Engine` untuk VACUUM penuh |
| **`hooks_api`** | `op`, `registration`, `engine`, `callback_registry`, `dispatcher` | `UpdateOp` (`SQLITE_INSERT`/`UPDATE`/`DELETE`), pendaftaran handle tukar-slot `HooksEngine` di enam jenis hook, serta penyaluran bertipe `HookCallbacks` di seluruh delapan slot hook |
| **`dst`** | `seed`, `op`, `fault`, `generator`, `oracle`, `harness`, `bridge` | `DstSeed` xoshiro256** yang dapat direproduksi, `DbOp`/`DstOpStream`, `Fault`/`FaultSchedule` (presedensi `FaultPowerLoss`), `DstGenerator`, `Oracle` durabilitas/atomisitas, `DstHarness`, serta `bridge.drive` yang agnostik terhadap penyimpanan (mode pemutaran-ulang eksekusi selama injeksi kesalahan VFS tingkat pager masih dalam pengembangan) |
| **`differential`** | `case`, `result`, `compare`, `oracle` | Definisi penyiapan/mode `DifferentialCase`, snapshot baris dan efek samping `RunResult`, `compare` empat mode (`CmExactRows`, `CmRowsetEquivalent`, `CmErrorClass`, `CmSideEffect`), serta ringkasan divergensi `DifferentialOracle` |
| **`auth`** | `action`, `decision`, `dispatch` | Pemformatan `AuthAction` dan predikat DML/DDL/meta/baca, presedensi `AuthDecision` (`Deny > Ignore > Allow`), serta `Authorizer` dengan hook bawaan `AllowAll`/`AuthReadOnly` |
| **`bind`** | `error`, `param`, `index`, `bindset` | Kode SQLite `BindError`, `TypedParam` enam varian (termasuk `TpZeroBlob`), deduplikasi slot `ParamIndex` lima bentuk, serta penegakan bind/reset/clear `BindSet` |
| **`export`** | `value`, `schema_dump`, `data_dump`, `restore` | Perenderan literal SQL `ExportValue` dan jembatan L6 `from_sql_value`, `dump_schema` berurutan ketergantungan, pemancar baris `DfInsert`/`DfCsv`/`DfJsonl`, serta `RestoreEngine` yang sadar kutipan/komentar |
| **`uri`** | `decode`, `params`, `parser` | `percent_decode` RFC 3986, penggabungan kumpulan kueri `UriOpenMode`/`CacheMode`/`UriParams`, serta penguraian URI `file:` |
| **`text_encoding`** | `kind`, `bom`, `detect_encoding` | Konstanta SQLite `TextEncoding`, deteksi BOM UTF-8/UTF-16LE/UTF-16BE, serta heuristik pengodean byte-nol tanpa BOM |
| **`datetime`** | `instant`, `julian`, `iso`, `modifier`, `format` | `DatetimeInstant` milidetik, konversi Julian Fliegel–Van Flandern, penguraian/perenderan ISO-8601, 14 pengubah tanggal SQLite, serta pemformatan `strftime` |
| **`explain`** | `query_plan`, `vdbe_row`, `formatter` | Hutan `QueryPlanTree`, tabel opcode `VdbeExplainTable`, serta perender `format_query_plan`/`format_vdbe` yang kompatibel dengan CLI |
| **`limits`** | `dimension`, `policy`, `breach`, `tracker` | Tujuh batas `LimitDimension`, kebijakan `Permissive`/`SoftWarn`/`Strict`, `BreachJournal`, serta pemeriksaan kuota `LimitTracker` |
| **`sql_render`** | `literal`, `expand`, `normalize` | Pengelakan (escaping) literal SQL, ekspansi placeholder posisional/bernomor `?` (`sqlite3_expanded_sql`), serta normalisasi kueri tembolok rencana (`sqlite3_normalized_sql`) |
| **`txn`** | `state`, `autocommit`, `engine` | `TxnState` (`NONE`/`READ`/`WRITE`), `AutocommitFlag`, serta pelacakan `TxnEngine` per skema di seluruh basis data yang dilampirkan |
| **`column`** | `spec`, `value`, `coerce`, `row` | Metadata `ColumnSpec`/`ColumnSpecList`, `ColumnValue` lima kelas, koersi `to_int64`/`to_double`/`to_text`/`to_blob` SQLite, serta pengakses `ResultRow` |
| **`journal_mode`** | `mode`, `semantics`, `transition` | Enam varian `JournalMode` (`delete`/`truncate`/`persist`/`memory`/`wal`/`off`), predikat keamanan-crash dan konkurensi, serta pengurutan langkah `TransitionPlan` |
| **`lockfile`** | `region`, `state`, `transition` | Konstanta kunci rentang-byte 1 GiB SQLite (`PENDING_BYTE`, `RESERVED_BYTE`, `SHARED_FIRST`), hierarki `LockState` lima status, serta derivasi legalitas/operasi `LockTransitionPlan` |
| **`log`** | `level`, `record`, `sink`, `engine` | Pemetaan `SqliteLogLevel` (`notice`/`warning`/`error`), filter ambang batas `LogSink`, serta penyaluran buffer cincin terbatas `LogEngine` (`sqlite3_log`) |
| **`complete`** | `state`, `scanner`, `engine` | Pemindai kelengkapan pernyataan SQL `sqlite3_complete_bytes` yang sadar kutipan, komentar, dan kedalaman `CREATE TRIGGER ... BEGIN ... END;` |
| **`concurrency`** | `busy`, `deadlock`, `pool`, `snapshot`, `thread_safety` | `BusyPolicy` (`NoRetry`, `ConstantRetry`, `ExponentialRetry`), pendeteksi siklus DST `WaitForGraph`, `DbConnectionPool` LIFO berstempel ABA, `SnapshotTable` WAL, serta penanda `ThreadSafetyMode` |
| **`profiler`** | `nodestat`, `opstat`, `session`, `report` | `NodeStatTable` per simpul rencana, `OpStatTable` per opcode, tumpukan eksekusi `ProfileSession`, serta perender teks `EXPLAIN ANALYZE` |
| **`shadow_tables`** | `autoindex`, `master`, `sequence`, `temp` | Generator `sqlite_autoindex_<table>_<n>`, `MasterTable` (`sqlite_master`), `SequenceTable` (`sqlite_sequence` `AUTOINCREMENT`), serta `TempMasterTable` (`sqlite_temp_master`) |
| **`status`** | `kind`, `counter`, `database`, `process`, `stmt` | `StatusCounter`/`CounterPair` batas-tinggi (high-water) dan telemetri C-API SQLite (`DbStatus`, `ProcessStatus`, `StmtStatus`) dengan `read_and_reset` terisolasi |
| **`dbstat`** | `page_stat`, `table_info`, `index_info`, `foreign_key_info`, `series` | Baris pemanfaatan halaman B-tree (`DbStatTable`), himpunan skema `pragma_table_info`/`pragma_index_list`/`pragma_foreign_key_list`, serta `generate_series` mengalir (`SeriesCursor`) |
| **`rtree`** | `bbox`, `node`, `split`, `tree`, `query` | Geometri `BoundingBox` N-dimensi, MBB penutup `RNode` daun/interior, `quadratic_split` Guttman, penyisipan/pencarian/penghapusan `RTree`, serta mode `RangeQuery` |
| **`vtab_helpers`** | `distinct`, `in_iter`, `nochange`, `on_conflict`, `overload` | Kode `DistinctHint` tabel virtual, iterator `sqlite3_vtab_in_first`/`_in_next`, `NoChangeSignal`, `OnConflictAction`, serta `OverloadRegistry` |
| **`config`** | `global_op`, `db_op`, `value`, `engine` | Taksonomi opcode `SQLITE_CONFIG_*` dan `SQLITE_DBCONFIG_*`, koersi `ConfigValue` bertipe, serta gerbang fase pra-inisialisasi/berjalan/penghentian pada `ConfigEngine` |
| **`incrblob`** | `flags`, `error`, `handle`, `engine` | `BlobOpenMode` (`ro`/`rw`), kode `BlobError`, pelacakan batas/pembukaan ulang `BlobHandle`, serta validasi baca/tulis `BlobEngine` |
| **`load_extension`** | `entry_point`, `policy`, `request`, `engine` | Derivasi simbol bawaan `sqlite3_<stem>_init`, sakelar `LoadExtPolicy` tingkat-C/tingkat-SQL yang independen, `AutoExtensionRegistry`, serta `LoadEngine.gate` |
| **`rbu`** | `stage`, `progress`, `outcome`, `handle` | Tahap `RbuStage` Pembaruan Massal Dapat Dilanjutkan (`OAL` → `MOVE` → `CHECKPOINT` → `DONE`/`ERROR`), penghitung `BpProgress` monotonik, hasil, serta handle `Rbu` |
| **`recover`** | `config`, `stats`, `outcome`, `handle` | Opsi `SQLITE_RECOVER_*` (`LOST_AND_FOUND`, `FREELIST_CORRUPT`, `ROWIDS`, `SLOWINDEXES`), penghitung `RecoveryStats`, hasil, serta handle `Recover` URI/callback |
| **`wal_index`** | `header`, `hash`, `reader`, `state` | Serialisasi `WalIndexHeader` salinan-ganda 48-byte, tabel halaman-ke-bingkai `HashGroup` 8192-slot, pelacakan batas-rendah (low-water) `ReaderMarks` 5-slot, serta `WalIndexState` |
| **`fuzz`** | `mutation`, `corpus`, `crash`, `grammar`, `format`, `wal` | Mutator tata bahasa SQL, byte format berkas, dan bingkai WAL (`Mutator`), `Corpus` yang menua, serta `CrashBucket` pendeduplikasi tanda tangan |
| **`opcode_catalog`** | `metadata`, `operand_shape`, `effects`, `error_codes` | Tabel wire/nama `OpcodeKind` VDBE yang dibekukan, tata letak slot `OperandShape`, `Effects` kemurnian/DML/hoist, serta pemetaan `OpcodeErrorCode` → `OpcodeDbError` |
| **`result_codes`** | `changeset`, `checkpoint`, `function`, `vtab` | Kode C-API SQLite `SQLITE_CHANGESET_*`, `SQLITE_CHECKPOINT_*`, `FunctionFlagBits` (`SQLITE_DETERMINISTIC`/`INNOCUOUS`/`DIRECTONLY`), serta `SQLITE_INDEX_CONSTRAINT_*` |
| **`test_vectors`** | `varint`, `record_encoding`, `wal_checksum`, `btree_cell` | Vektor referensi format-wire kanonis untuk varint 1–9 byte, tipe serial rekaman, checksum berjalan WAL, serta sel daun/interior B-tree |
| **`window_frame_api`** | `frame_unit`, `frame_bound`, `exclude_clause`, `frame_spec` | Unit bingkai jendela SQL (`ROWS`/`RANGE`/`GROUPS`), batas, kebijakan `EXCLUDE`, validasi `is_well_formed`, serta predikat jalur-cepat seluruh-partisi |
| **`errors`** | `code`, `message`, `engine` | Pengepakan `ExtendedCode` primer dan 32-bit (`ExtIoErrRead`/`Write`), offset penguraian/errno sistem `SqlErrorMessage`, serta aksesor `sqlite3_err*` |
| **`changes`** | `counter`, `engine`, `snapshot` | `ChangeCounter` per koneksi (baris langsung + tambahan, `last_insert_rowid`), pembungkus `sqlite3_changes*` 32/64-bit, serta delta `ChangeSnapshot` |
| **`busy_timeout`** | `handler`, `timeout`, `engine` | `BusyHandlerKind`/`BusyDecision`, jadwal mundur progresif SQLite (`sleep_ns_for_attempt`), serta penggantian penangan satu-slot `BusyEngine` |
| **`close_api`** | `mode`, `state`, `engine` | `CloseMode` (`CmStrict`/`CmDeferred`), `ConnectionState` (`CsLive`/`CsZombie`/`CsClosed`), serta semantik pengurasan `SQLITE_BUSY` vs `close_v2` pada `CloseEngine` |
| **`deserialize`** | `flags`, `image`, `engine` | `FlagSet` `SQLITE_DESERIALIZE_*`, `DbImage` halaman berbasis-1, `SerializeEngine` pengisi-nol, serta presedensi validasi/RO `DeserializeEngine` |
| **`memory_stats`** | `counter`, `engine`, `release` | Batas heap lunak/keras `MemoryCounter`, pembungkus atur-ulang `sqlite3_memory_used`/`highwater`, serta pelacakan kuota pelepasan `RelaxationAttempt` |
| **`autovacuum_pages_api`** | `request`, `decision`, `engine` | Komputasi rasio halaman kosong `AutoVacuumRequest`, `DecisionOutcome` (`default_policy`/`threshold_policy`), serta pemanggilan callback `AutoVacuumEngine` |
| **`backup_api`** | `handle`, `outcome`, `request` | Pelacakan kemajuan jumlah halaman `BackupHandle`, `BackupOutcome` (`BoOk`/`BoDone`/`BoBusy`/`BoLocked`/`BoFailed`), serta `BackupStepRequest` (`from_n_pages`) |
| **`bind_pointer`** | `tag`, `handle`, `engine` | Tag penunjuk SQLite terkenal (`carray`/`json`/`regexp`/`series`), `TagRegistry`, `TypedPointer`, serta `BindPointerEngine` bergerbang-tag berbasis-1 |
| **`changegroup`** | `group`, `ingest`, `outcome` | Pelacakan tabel/ukuran sadar-skema `Changegroup`, `IngestKind` (`IkBuffered`/`IkIterator`), serta `AddOutcome`/`OutputOutcome` |
| **`changeset_iter`** | `op`, `iter_state`, `apply` | Predikat tabel-kolom `ChangeOp` (`INSERT`/`UPDATE`/`DELETE`), `IteratorState`, `FilterVerdict`, `ApplyFlags`, serta `ApplyOutcome` |
| **`checkpoint_api`** | `autoconfig`, `progress`, `request` | Pemicu ambang halaman `AutoCheckpoint` (bawaan 1000 halaman), perhitungan sisa bingkai `CheckpointProgress`, serta `CheckpointRequest` |
| **`context_api`** | `auxdata`, `result`, `context` | Slot handle per-argumen `AuxRegistry`, varian `FnResult`, serta `FunctionContext` (`sqlite3_aggregate_context`, auxdata, `sqlite3_result_subtype`) |
| **`create_collation`** | `spec`, `needed`, `outcome` | Deskriptor UTF-8/UTF-16/malas `CollationSpec`, `NeededHook`/`NeededOutcome`, serta pemeriksaan pengodean `validate` |
| **`create_function`** | `kind`, `spec`, `outcome` | `FunctionKind` (`FkScalar`/`FkAggregate`/`FkWindow`), `FunctionSpec`/`pure_spec`, serta pemeriksaan `validate_n_arg` (`-1..=127`) |
| **`cte_api`** | `materialization`, `definition`, `clause` | `MaterializeHint` (`MATERIALIZED`/`NOT MATERIALIZED`), metadata kolom/rekursif `CteDefinition`, serta pencarian/pemeriksaan duplikat `WithClause` |
| **`exec`** | `callback`, `row`, `engine` | `CallbackDecision` (`CdContinue`/`CdAbort`), rekaman bertipe `ExecRow`/`ExecColumn`, serta `ExecOutcome` (`EoOk`/`EoAborted`/`EoError`) |
| **`file_control`** | `opcode`, `request`, `result` | Kode/kemampuan-tulis `FileCtrlOp` (`SQLITE_FCNTL_*`), `FileCtrlRequest`, serta rambatan rantai-VFS `FileCtrlResult` (`should_cascade`) |
| **`filename_api`** | `filename`, `uri`, `engine` | Derivasi sidecar `FilenameHandle` (`-journal`, `-wal`, `-mj`), `UriParameters` terurut, serta aksesor `sqlite3_uri_{parameter,boolean,int64,key}` |
| **`finalize`** | `action`, `outcome` | Aturan pemertahanan ikatan `FinalizeAction` (`FaFinalize`/`FaReset`/`FaClearBindings`) serta pelipatan galat langkah-terakhir melekat (sticky-last-step) `FinalizeOutcome` |
| **`free_api`** | `ptr`, `engine` | Sentinel NULL `OpaqueHandle` dan `FreeEngine` (`sqlite3_malloc`/`malloc64`/`realloc`/`free`/`msize`) dengan pemertahanan handle saat OOM batas-keras |
| **`freelist_api`** | `kind`, `trunk` | `FreePageKind` (`FkTrunk`/`FkLeaf`), kapasitas trunk header 8-byte / slot 4-byte (`max_leaves_in_trunk`), serta geometri `TrunkHeader` |
| **`fts5_api`** | `api`, `registration` | Gerbang versi vtable `Fts5Api` (`iVersion >= 3` untuk tokenizer v2) serta tabel registri tokenizer/fungsi-bantu `Fts5Registry` yang diperiksa duplikatnya |
| **`fts5_ranking_api`** | `params`, `score` | Validasi `Bm25Params` (`k1=1.2`, `b=0.75`) serta penilaian BM25 melalui `idf_rank`, `term_score`, `accumulate`, dan polaritas terbalik `sqlite_polarity` |
| **`full_outer_join_api`** | `join_kind`, `pair`, `plan` | Gerbang pemertahanan/pengurutan-ulang `JoinKind`, pembangun ON/NATURAL `JoinAliasPair`, serta `JoinStrategy` (`JsLeftThenRightFillup` untuk FULL OUTER JOIN) |
| **`generated_col_api`** | `storage`, `spec` | `GenStorage` (`VIRTUAL` bawaan vs `STORED` yang mengonsumsi disk) serta kelayakan kendala `GeneratedColSpec` (`allowed_in_constraint`) |
| **`get_table_api`** | `matrix`, `engine` | Penyimpanan header/baris `ResultMatrix` (sel diratakan `(nRow + 1) * nColumn`) serta validasi aritas `sqlite3_get_table` / `sqlite3_free_table` |
| **`having_clause_api`** | `reference`, `rule` | Klasifikasi `ExprRefKind` dan `HavingClauseVerdict` (`classify`) yang menolak kolom polos serta klausa HAVING non-agregat tanpa GROUP BY |
| **`hot_journal_detector`** | `signal`, `verdict` | Kuar (probe) `HotJournalSignal` dan keputusan pemutaran-ulang `HotJournalVerdict` lima status (`VdNoJournal`/`VdStaleEmpty`/`VdOwnedByWriter`/`VdMalformed`/`VdHot`) |
| **`identifier_quote_api`** | `style`, `classify` | Aturan pengelakan `QuoteStyle` (SQL-92 `"..."`, MSSQL `[...]`, MySQL `` `...` ``), `classify` pembatas, serta tata bahasa pengenal `bare_is_valid` |
| **`index_key_sort_api`** | `nulls_policy`, `key_column` | Resolusi ASC/DESC `NullsPolicy` (`NULLS FIRST`/`LAST`/`DEFAULT`), `compare_null_vs_val`, serta pembangun urutan/kolasi `KeyColumn` |
| **`index_variants`** | `kind`, `descriptor`, `estimator` | `IndexKind` (`PLAIN`/`UNIQUE`/`PARTIAL`/`EXPRESSION`/`COVERING`), cakupan/pemformatan `IndexDescriptor`, serta pemeringkatan planner `CostAdjustment` |
| **`initialize`** | `phase`, `engine` | `InitPhase` (`IpFresh`/`IpBringing`/`IpRunning`/`IpFailed`) serta penyalaan subsistem idempoten `InitEngine` / `drive_full` |
| **`integer_overflow_api`** | `policy`, `arithmetic` | Nilai bawaan `OverflowPolicy` (`OpPromoteReal`/`OpWrap`/`OpError`) serta pemeriksaan luapan `Int64` persis untuk `add`/`sub`/`mul`/`div`/`neg` (termasuk `INT64_MIN`) |
| **`integrity_walker_api`** | `finding`, `walker` | Peringkat tingkat keparahan struktural/logis `FindingKind` delapan varian serta akumulasi baris `PRAGMA integrity_check` pada `WalkerIntegrityReport` |
| **`interrupt`** | `token`, `engine` | Mesin status `InterruptReason`/`InterruptToken` (`ItArmed` → `ItFiring` → `ItServed`), `sqlite3_interrupt`/`is_interrupted`, serta `check_vdbe_tick` |
| **`interrupt_deadline`** | `deadline`, `engine` | `Deadline` nanodetik monotonik (`armed_at`/`disarm`/`has_elapsed`/`remaining_ns`) serta penggerak tik sekali-tembak `DeadlineEngine` |
| **`io_methods`** | `method_set`, `version` | Kumpulan kapabilitas `sqlite3_io_methods` v1/v2/v3 (`supports_wal`, `supports_mmap`) serta validasi konsistensi `IoMethodsVersion` |
| **`iter`** | `outcome`, `cursor`, `collect` | `RawStepOutcome` (`SQLITE_ROW`/`DONE`/`BUSY`/`ERROR`/`MISUSE`), penjaga terminal `StmtCursor`, serta penggerak `step_once`/`collect_all` |
| **`journal_header_api`** | `constants`, `header` | Magic header jurnal rollback 28-byte (`0xD9D505F920A163D7`), validasi sektor/halaman pangkat-dua, serta sentinel panjang tak-dikenal `0xFFFFFFFF` |
| **`json1_fn_taxonomy`** | `kind`, `entry` | Lima kelas kemurnian/keluaran `JsonFnKind` serta registri `FnEntry` 16-fungsi JSON1 SQLite dengan pemeriksaan aritas tetap/variadik |
| **`json_each_api`** | `mode`, `row_shape` | `WalkMode` (`json_each` vs `json_tree` rekursif), predikat wadah/skalar `JsonTypeName`, serta metadata `WalkRow` 8-kolom |
| **`json_path_api`** | `segment`, `path` | `PathSegment` (`$`, `.key`, `[n]`, `[#-n]`, `.**`) serta keterbentukan-baik, deteksi wildcard, dan gerbang jalur-konkret `JsonPath` |
| **`json_subtype`** | `tag`, `dispatch` | Tag subtipe `'J'` (`0x4A`), nibble 4-bit `JsonbKind` (`0x0..0xF`), serta aturan propagasi/pelucutan subtipe `FunctionFlags` |
| **`jsonb_binary_format`** | `element`, `header` | Taksonomi nibble `JsonbElementType` 13-varian serta kodek `Header` JSONB 1-byte sebaris / 1-2-4-8-byte diperluas dengan pemeriksaan muatan kosong |
| **`keyword_api`** | `table`, `engine` | Tabel kata kunci SQLite huruf-besar yang stabil (`keywords`, `keyword_count`) serta `sqlite3_keyword_check` berbatas-panjang tak peka kapitalisasi |
| **`keyword_conflict_table`** | `class_`, `entry` | `KeywordClass` (`KcFullReserved`/`KcContextReserved`/`KcFallback`), kegunaan posisi tata bahasa, serta `find` tak peka kapitalisasi |
| **`limits_api`** | `category`, `budget` | Seluruh 12 kategori `SQLITE_LIMIT_*`, batas atas keras `default_hard_max`, serta semantik kueri/penurunan/penjepitan `LimitBudget.sqlite3_limit` per koneksi |
| **`lookaside_allocator_api`** | `config`, `stats` | `LookasideConfig` (bawaan 120 KB, mode dua-ukuran, pemeriksaan kecocokan slot) serta pelacakan rasio hit, kehabisan, dan puncak pada `LookasideStats` |
| **`malloc_fault_injection`** | `schedule`, `engine` | Jadwal uji ENOMEM deterministik (`FsDisabled`/`FsAfterNth`/`FsEveryNth`/`FsAlways`) serta penghitung kesalahan `FaultEngine.tick` |
| **`master_btree_meta`** | `meta`, `row` | Indeks `MetaSlot` header basis data (`0..7`, `15`), pemeriksaan format skema `WITHOUT ROWID`, serta predikat `SchemaRow` / autoindex pada `sqlite_schema` |
| **`math_fn_package`** | `kind`, `registry` | Tujuh kelompok fungsi matematika SQLite (`MathKind`) serta registri `MathEntry` 30-entri dengan pencarian aritas `log` variadik |
| **`mem_methods`** | `vtable`, `stats`, `engine` | Pemeriksaan kelayakan `sqlite3_mem_methods` (`is_viable`/`missing_methods`), pencatatan `MemMethodStats`, serta `default_roundup` 8-byte |
| **`memdb_vfs_api`** | `policy`, `uri` | Batas ukuran maksimum/tak-terubah `MemdbPolicy` (`fits`, `set_max_bytes`) serta penguraian mode tembolok URI `:memory:` / `file:/memdb` pada `MemdbOpenSpec` |
| **`mmap_region_api`** | `policy`, `region` | Penjepitan batas atas `SQLITE_MAX_MMAP_SIZE` pada `MmapPolicy` serta geometri cakupan dan tumpang-tindih offset/rentang pada `MmapRegion` |
| **`mutex`** | `kind`, `state`, `methods` | Sebelas kode SQLite `MutexClass`, aturan kepemilikan cepat vs rekursif pada `MutexState`, serta `MutexMethods` (`NoopMethods`/`TrackingMethods`) |
| **`mutex_assertions`** | `mode`, `engine` | `BuildMode` (`BmDebug`/`BmRelease`) serta pemeriksaan debug `sqlite3_mutex_held` / `sqlite3_mutex_notheld` pada `MutexAssertEngine` vs no-op rilis |
| **`next_stmt`** | `stmt_list`, `engine` | Registri pernyataan aktif berurutan-penyisipan `StmtList` serta penelusuran pernyataan koneksi `sqlite3_next_stmt` / `walk_all` |
| **`omit_join_ordering`** | `reason`, `lattice` | Tujuh varian `Reason` penghalang pengurutan ulang (`CROSS JOIN`, outer join, CTE termaterialisasi) serta kisi bitmap `join`/`meet`/`has_any_hard_barrier` |
| **`open_v2`** | `flags`, `target`, `result` | Validasi `OpenV2Flags` `SQLITE_OPEN_*`, resolusi `OpenTarget` (`OtFile`/`OtMemory`/`OtTemporary`/`OtUri`), serta hasil `OpenResult` |
| **`os_init_api`** | `phase`, `engine` | `OsPhase` (`OsFresh`/`OsInitialised`/`OsTornDown`) serta pelacakan pemanggilan idempoten `sqlite3_os_init` / `sqlite3_os_end` pada `OsInitEngine` |
| **`overflow_page_api`** | `layout`, `chain` | Geometri header halaman luapan 4-byte (`usable_payload`, `max_local`/`min_local`, `inline_bytes_for_overflow`) serta hitungan halaman `OverflowCursor` |
| **`page_struct`** | `extra`, `page` | Penyelarasan `round_up` 8-byte `SQLITE_CONFIG_PCACHE_HDRSZ` (`ExtraSlot`) serta predikat alokasi/slot-ekstra `PcachePage` |
| **`pager_state_machine`** | `state`, `transition` | Tujuh invarian kunci/baca/tulis `PagerState` serta transisi `step` `PagerEvent` (`OPEN` → `READER` → `WRITER_*` / `ERROR` → `CLOSE`) |
| **`partial_index_api`** | `spec`, `applicability` | Metadata predikat/aritas `PartialIndexSpec` serta klasifikasi tiga-nilai `Applicability` (`AppUsable`/`AppUnusable`/`AppInconclusive`) |
| **`pcache_api`** | `page_slot`, `cache`, `engine` | Bendera pin/kotor/dapat-diusir `PageSlot`, pengusiran/pemotongan `PCache` LRU, serta fasad `sqlite3_pcache_{fetch,unpin,mark_dirty,truncate}` |
| **`pcache_dirty_list`** | `state`, `list` | `DirtyState` empat-status (`clean`/`dirty`/`writing`/`pinned`) serta `touch`, `first_evictable`, dan penghitungan flush pada `DirtyList` MRU/LRU |
| **`pcache_methods`** | `flags`, `vtable`, `engine` | `CreateFlags`/`FetchDemand` (`0`/`1`/`2`), kelayakan `PcacheMethodSet` pada `sqlite3_pcache_methods2`, serta `PCacheEngine.will_allocate` |
| **`pragma_op_list`** | `category`, `names` | Lima kelas mutabilitas `PragmaCategory` serta tabel PRAGMA SQLite kanonis (`all_pragmas`, `find` tak peka kapitalisasi) |
| **`prefix_like_opt`** | `pattern`, `range` | Ekstraksi prefiks literal `LIKE`/`GLOB` (`extract_prefix`, `is_pure_literal`) serta batas planner `PrefixRange` setengah-terbuka `[lo, hi)` |
| **`prepare`** | `flags`, `request`, `result` | Bendera v3 `SQLITE_PREPARE_*` (`PERSISTENT`/`NORMALIZE`/`NO_VTAB`), permintaan `PrepareApiVersion`, serta pembantu status `PrepareResult` |
| **`preupdate_api`** | `context`, `value_view` | `PreupdateOp` (`INSERT`/`DELETE`/`UPDATE`), pelacakan rowid/kolom `PreupdateContext`, serta penjaga akses `ValueView` (`old`/`new`) |
| **`printf_api`** | `conv`, `builder`, `engine` | Spesifikasi konversi `printf` SQLite (`%q`/`%Q`/`%w`/`%z`), pemformatan `PrintfBuilder` terbatas, serta penghitung `PrintfEngine` |
| **`prng`** | `seed`, `arc4`, `engine` | Inisialisasi `PrngSeed`, pembangkit aliran kunci `Arc4State` deterministik, serta penarikan byte/int64 `PrngEngine` dengan `reset_prng` |
| **`progress`** | `handler`, `tick`, `engine` | Interval N-operasi `ProgressHandler`, keputusan interupsi `ProgressTick`, serta pencatatan callback opcode VM `ProgressEngine` |
| **`pushdown_filter_api`** | `target`, `eligibility` | Jenis subkueri/view `PushdownTarget` serta aturan planner `PushdownEligibility` yang memblokir `LIMIT`, fungsi jendela, atau `DISTINCT` |
| **`query_flattening_rule`** | `rule`, `context` | Katalog 21 aturan `FlatteningRule` serta prakondisi `FlattenContext` yang mengendalikan perataan subkueri ke dalam kueri luar |
| **`query_invariant_hoist`** | `dependency`, `plan` | `ExprDependency` (`EdConstant`/`EdOuterOnly`/`EdCurrentLoop`/`EdVolatile`) serta keputusan pengangkatan invarian loop `HoistPlan` |
| **`randomness_api`** | `request`, `engine` | `RandomRequest` (pemeriksaan no-op `zero`/`negative`/`positive`) serta pencatatan reseed/pengisian `drive` pada `RandomnessEngine` |
| **`rebaser`** | `config`, `handle`, `outcome` | Konfigurasi muatan changegroup `PriorRebase`, siklus hidup configure/note/release `Rebaser`, serta kode status `RebaseOutcome` |
| **`recursive_cte_queue`** | `mode`, `queue` | Properti `TraversalMode` BFS/DFS serta pencatatan enqueue/dequeue/peek/batas-puncak `WorkQueue` untuk CTE rekursif |
| **`release_memory_global`** | `request`, `engine` | Pemeriksaan anggaran byte `ReleaseRequest` serta pencatatan pool dapat-direklamasi `sqlite3_release_memory` pada `ReleaseMemoryEngine` |
| **`result_api`** | `error`, `payload`, `engine` | `ResultError` (`SQLITE_NOMEM`/`SQLITE_TOOBIG`), jenis muatan skalar/blob/zeroblob `ResultPayload`, serta slot subtipe/timpa `ResultEngine` |
| **`returning_clause_api`** | `spec`, `row`, `engine` | Proyeksi `*`/kolom/rowid/ekspresi `ReturningSpec`, sel `ReturningRow`, serta pemancaran baris terperiksa-aritas `ReturningEngine` |
| **`row_value_api`** | `shape`, `compare` | Pencocokan aritas skalar/tupel `RowShape`, operasi aman-null/pengurutan `CmpOp`, serta logika tiga-nilai `Tri` (`TRUE`/`FALSE`/`UNKNOWN`) |
| **`rowid_api`** | `kind`, `policy` | Kemampuan `RowidKind` (`classic`/`int_pk_alias`/`autoincrement`/`without_rowid`) serta kebijakan alokasi monotonik/pindai-ulang `scheme_for` |
| **`rtree_geom`** | `verdict`, `registration` | Predikat pemangkasan `RtreeVerdict` (`outside`/`partial`/`inside`) serta callback `GeomRegistry` terdeduplikasi berdasarkan `(name, kind)` |
| **`rtree_index_info`** | `bbox`, `node` | Geometri keterbentukan/irisan/jangkauan `RtreeBBox` N-dimensi serta ambang halaman fanout/kurang-penuh/terlalu-penuh simpul R-tree |
| **`savepoint_ops_api`** | `op`, `stack` | Predikat `SavepointOp` (`BEGIN`/`RELEASE`/`ROLLBACK_TO`) serta semantik penguraian balik bersarang `SavepointStack` |
| **`scanstatus_v2`** | `flags`, `fetch`, `reset` | Taksonomi bidang `SQLITE_SCANSTAT_*`, pencocokan bentuk `FetchRequest`/`ScanValue`, serta pengaturan ulang penghitung `ResetEngine` |
| **`schema_migration_state`** | `phase`, `session` | Aturan penguncian/transisi `Phase` tujuh fase (`init`..`done`/`failed`) serta pelacakan kemajuan baris/indeks `MigrationSession` |
| **`schema_version_api`** | `counters`, `engine` | `HeaderCounters` (`schema_version`/`user_version`/`application_id`), ID aplikasi yang dikenal, serta `VersionEngine` baca-saja/dapat-ditulis |
| **`session_api`** | `handle`, `op`, `outcome` | Penempelan tabel `SessionHandle`, 12 produsen/mutator `SessionOp`, serta pembantu status `SessionOutcome` yang dinormalisasi |
| **`session_attach_api`** | `mode`, `session` | `AttachMode` (`all`/`specific`/`filter`), kelayakan rowid/virtual, serta aturan perekaman `SessionAttach` |
| **`shadow_vtab_meta_api`** | `fts5_family`, `rtree_family` | Penamaan tabel bayangan FTS5 (`_data`/`_idx`/`_docsize`/`_config`/`_content`/`_v`) dan R-tree (`_node`/`_rowid`/`_parent`) |
| **`shutdown`** | `subsystem`, `phase`, `engine` | Pembongkaran lima subsistem `init_order`/`shutdown_order`, pelacakan `ShutdownPhase`, serta langkah mikro `ShutdownEngine` |
| **`sleep_api`** | `request`, `engine` | Konversi no-op/nanodetik `SleepRequest` serta pencatatan penjepitan batas bawah `sqlite3_sleep` pada `SleepEngine` |
| **`snapshot_api`** | `handle`, `op`, `result` | Pengurutan/pembebasan `SnapshotHandle` penanda batas WAL, 6 predikat `SnapshotOp`, serta kode `SnapshotOrder`/`SnapshotResult` |
| **`snapshot_isolation_api`** | `handle`, `level` | Perbandingan `SnapshotIsolationHandle` generasi/cookie WAL serta aturan `READ COMMITTED`/`REPEATABLE READ`/`SERIALIZABLE` |
| **`soft_heap`** | `limit`, `pressure`, `engine` | Pelacakan batas-tinggi `SoftHeapLimit`, kejadian `PressureCallback`, serta reklamasi/penerimaan batas keras `SoftHeapEngine` |
| **`sorter_api`** | `state`, `pma`, `engine` | `SorterState` empat status, deskriptor tumpahan `PmaRun`, serta penggerak tumpah-otomatis/gabung/kuras `SorterEngine` |
| **`sqlar_api`** | `compress`, `entry` | Logika ambang `CompressionDecision` (`too-small`/`store`/`compress`) serta pembantu berkas/direktori/rasio `SqlarEntry` |
| **`stmt_aggregate_api`** | `callback`, `lifecycle` | Aturan `CallbackSlot` biasa vs jendela (`xStep`/`xFinal`/`xValue`/`xInverse`) serta pencatatan jendela aktif `AggState` |
| **`stmt_introspect`** | `counter`, `flags`, `sql_view` | `StmtCounters` untuk `SQLITE_STMTSTATUS_*`, bendera `busy`/`readonly`/`explain`, serta `SqlView` untuk SQL asli/diperluas/dinormalisasi |
| **`stmt_param_mapping`** | `form`, `mapping` | Taksonomi `StmtParamForm` (`?`/`?NNN`/`:name`/`@name`/`$name`) serta alokasi/resolusi slot `Mapping` berbasis-1 |
| **`strcmp_api`** | `compare`, `glob`, `like` | `sqlite3_stricmp` iteratif, `sqlite3_strnicmp` terbatas, `sqlite3_strglob` peka kapitalisasi, serta `sqlite3_strlike` berkarakter escape |
| **`subjournal_api`** | `mark`, `record` | Titik rollback/pemotongan savepoint `SubjMark` serta panjang di disk (`4 + page_size`) dan offset byte `SubjRecord` |
| **`subprograms`** | `program`, `recursion`, `registry` | Metadata `SubProgram` pemicu/CTE, batas kedalaman/siklus `RecursionGuard`, serta invalidasi tabel `SubProgramRegistry` |
| **`table_metadata`** | `column_info`, `query` | Konsistensi `ColumnInfo` beserta aturan `affinity_hint` SQLite serta pembungkus pencarian `TableColumnQuery`/`QueryOutcome` |
| **`temp_path`** | `slot`, `engine` | Penjaga pembekuan pra-inisialisasi `PathSlot` serta `TempPathEngine` dua-slot (`sqlite3_temp_directory` / `sqlite3_data_directory`) |
| **`test_control`** | `opcode`, `engine` | Predikat keamanan produksi `TestCtrlOp` 29-varian (`SQLITE_TESTCTRL_*`) serta pelacakan pemanggilan `TestControlEngine` |
| **`testing`** | `coverage`, `differential`, `dst`, `fuzz`, `test_vectors` | `CoverageReport` berstrata, mode perbandingan `DiffResult`, `StepClock`/`DstLedger`, fuzzer `PropertyMutator`, serta vektor byte |
| **`threadsafe`** | `mode`, `engine` | Kodek `TsMode` (`single-thread`/`multi-thread`/`serialized`) serta kebijakan `ThreadsafeEngine` khusus-penurunan tingkat |
| **`token_kind_api`** | `kind`, `properties` | Taksonomi `TokenClass` SQL 13-kelas (`meaningful`/`literal`/`comment`) serta pembantu rentang-byte `TokenSpan` |
| **`tokenizer_interface_api`** | `method`, `token` | `TokenizerMethod` FTS5 (`xCreate`/`xDelete`/`xTokenize`), bendera mode `xTokenize`, serta `EmittedToken`/`EmittedStream` |
| **`trace`** | `event`, `payload`, `handler` | Pembangun `SqliteTraceEvent`/`TraceMask`, rekaman `TracePayload` bertipe, serta `TraceHandler` (`counting`/`silent`) |
| **`trace_v1_legacy`** | `kind`, `engine` | `LegacyHookKind` usang milik `sqlite3_trace`/`sqlite3_profile` serta pengiriman slot `LegacyTraceEngine` |
| **`trace_v2_api`** | `mask`, `callback`, `engine` | `TraceEventMask` untuk `SQLITE_TRACE_*`, pemeriksaan null `CallbackSpec`, serta pencatatan terkirim/dibuang `TraceEngine` |
| **`trigger_action_api`** | `timing`, `event`, `spec` | `TriggerTiming` (`BEFORE`/`AFTER`/`INSTEAD OF`), visibilitas `OLD`/`NEW` pada `TriggerEvent`, serta pembangun `TriggerSpec` |
| **`two_phase_commit_api`** | `phase`, `coordinator` | Aturan pemulihan `TpcPhase` tujuh-fase serta `TpcCoordinator` multi-DB untuk commit dan pelepasan tautan sub-jurnal/master-jurnal |
| **`txn_rollback_ops`** | `mode`, `op`, `outcome` | `BeginMode` (`DEFERRED`/`IMMEDIATE`/`EXCLUSIVE`), `TxnOp` (`BEGIN`/`COMMIT`/`ROLLBACK`), serta kode `TxnOutcome` |
| **`unique_constraint_api`** | `kind`, `fk_action`, `constraint` | Aturan `PRIMARY KEY`/`UNIQUE`, lima tindakan referensial `UniqueFkAction`, serta `UniqueConstraintSpec`/`ForeignKey` |
| **`unix_vfs_lock_style`** | `style`, `decision` | Properti `LockStyle` (`POSIX`/`FLOCK`/`DOTFILE`/`NONE`/`PROXY`) serta penyelesai gaya kunci `FsCapabilities` |
| **`unlock_notify`** | `request`, `engine` | Pendaftaran/pembatalan `RegistrationRequest` serta penolakan deadlock pendeteksi siklus `UnlockNotifyEngine` (`SQLITE_LOCKED`) |
| **`update_from_api`** | `source`, `spec` | `SourceKind` milik `UPDATE ... FROM` (`table`/`subquery`/`cte`/`vtab`) serta keterbentukan baik self-join `UpdateFromSpec` |
| **`upsert_api`** | `action`, `target`, `clause` | `UpsertAction` (`DO NOTHING`/`DO UPDATE`), predikat parsial `ConflictTarget`, serta pembangun `UpsertClause` |
| **`utf16_codec`** | `byte_order`, `codec` | Pertukaran pasangan `ByteOrder` (`LE`/`BE`), `encode_u16`/`decode_u16`, serta pembantu panjang unit kode UTF-16 |
| **`vacuum_into_api`** | `mode`, `spec` | Aturan kunci/konkurensi `VacuumMode` (`in_place`/`into`) serta validasi DB-terlampir/target `VacuumSpec` |
| **`value_api`** | `datatype`, `value`, `engine` | `Datatype` (`INTEGER`..`NULL`), bendera `SqliteApiValue` (`frombind`/`nochange`/`subtype`), serta aksesor `sqlite3_value_*` |
| **`value_dup_api`** | `handle`, `registry` | Pelacakan masa pakai `DupHandle` serta pemeriksaan pembebasan ganda `sqlite3_value_dup`/`sqlite3_value_free` pada `DupRegistry` |
| **`vdbe_register_model`** | `kind`, `flags`, `cell` | Kode tipe SQL `MemKind`, peta bit kepemilikan `MEM_*` yang saling eksklusif, serta penjaga reset/konsistensi `MemCell` |
| **`verify`** | `btree_invariants`, `file_format_invariants`, `sql_semantics`, `vdbe_register_consistency`, `wal_invariants` | Invarian struktural murni untuk pengurutan/pengisian B-tree, tata letak header SQLite, semantik join/agregat, kisi tag VDBE, dan pemulihan WAL |
| **`version_api`** | `identity`, `compile_option`, `engine` | Pemformatan numerik/teks `LibVersion`, `OptionRegistry` tidak peka huruf besar-kecil, serta fasad `sqlite3_libversion`/`compileoption_*` |
| **`vfs_api`** | `entry`, `registry` | Pencocokan pencarian `VfsEntry` serta promosi VFS bawaan `register`/`find`/`unregister` pada `VfsApiRegistry` |
| **`vfs_xshm_methods`** | `method`, `lock_op` | `ShmMethod` (`xShmMap`/`xShmLock`/`xShmBarrier`/`xShmUnmap`), wilayah 32 KiB, serta validasi kunci `SQLITE_SHM_*` 8-slot |
| **`view_variants_api`** | `scope`, `spec` | Aturan persistensi `ViewScope` (`main`/`temp`/`attached`) serta spesifikasi alias kolom/IF NOT EXISTS `ViewSpec` |
| **`virtual_column_api`** | `kind`, `spec` | `VtabColumnKind` (`normal`/`hidden`/`generated_virtual`/`generated_stored`) serta kelayakan `SELECT *`/PK `VtabColumnSpec` |
| **`vtab_collation`** | `lookup`, `engine` | Pencarian per-batasan `CollationTable` serta aksesor `sqlite3_vtab_collation` / fallback `BINARY` |
| **`vtab_in`** | `mode`, `registry` | `RequestMode` (`query`/`commit`/`revert` dari `bHandle`) serta status pengiriman `sqlite3_vtab_in` pada `VtabInRegistry` |
| **`vtab_module`** | `method_set`, `version` | Kelayakan slot wajib `VtabModuleMethodSet`, deteksi eponymous, serta pemeriksaan konsistensi `iVersion` 1–4 |
| **`wal2_mode_api`** | `slot`, `engine` | Peran `WalSlot` dua-slot (`wal-0`/`wal-1`) serta rotasi penulis-tunggal dan checkpointing `Wal2Engine` |
| **`wal_frame_layout`** | `constants`, `file_header`, `frame_header` | Ukuran header WAL 32B/24B, magic LE/BE, ukuran halaman pangkat dua, pemeriksaan bingkai commit, serta pencocokan salt |
| **`walblock`** | `mode`, `result`, `engine` | `SQLITE_CHECKPOINT_*` (`passive`/`full`/`restart`/`truncate`), `CheckpointResult`, serta `CheckpointPlan` langkah demi langkah |
| **`where_clause_term_api`** | `operator`, `term`, `clause` | Sargabilitas `TermOp`, aturan cakupan/kesetaraan-join `WhereTerm` berbasis bitset kursor, serta statistik suku `WhereClause` |
| **`where_loop_cost_model`** | `logest`, `loop_` | Aritmetika `logest` titik tetap (`from_int`/`mul`/`div`/`add`) serta pemilihan biaya/kardinalitas/dominasi `WhereLoop` |
| **`win32_vfs_paths`** | `kind`, `prefix` | `PathKind` Win32 (`drive_absolute`/`unc`/`device`/...) serta keputusan prefiks `\\?\` / `\\?\UNC\` untuk `MAX_PATH` (`>260`) |
| **`window_partition_api`** | `boundary`, `runner` | Perbandingan kunci partisi `BoundaryVerdict` (`first`/`continue`/`boundary`) serta pelacakan baris/partisi `WindowRunner` |
| **`xfilter_argv_api`** | `slot`, `frame` | `SlotSource` (`constraint`/`rowid`/`limit`/`offset`) serta pemeriksaan keterbentukan baik batasan/pushdown `FilterFrame` |
| **`affinity_matrix_api`** | `affinity`, `classify` | `MatrixAffinity` SQLite §3.1 (`INTEGER`/`TEXT`/`BLOB`/`REAL`/`NUMERIC`), aturan STRICT, prioritas koersi, serta `classify` yang tidak peka huruf besar-kecil |
| **`alter_table_api`** | `restriction` | Taksonomi `Rejection` untuk `ALTER TABLE` (`classify_add_column`/`classify_drop_column`) bagi pembatasan PK/UNIQUE/NOT NULL/FK/view |
| **`attach_detach_api`** | `directive`, `engine` | `AttachDirective`/`DetachDirective`, pemeriksaan `main`/`temp` yang dicadangkan, serta batas skema dan pencarian tidak peka huruf besar-kecil `AttachEngine` |
| **`authorizer_api`** | `decision`, `engine` | Round-trip kode `Decision` (`SQLITE_OK`/`DENY`/`IGNORE`) serta siklus hidup slot dan penolakan prepare pada `AuthorizerEngine` |
| **`bind_blob_v2`** | `spec`, `engine` | Batas 32-bit v1 / 64-bit v2 `BindBlobSpec` serta kode status `sqlite3_bind_blob` (`0`/`25`/`21`/`18`) dan `bound_size` pada `BindBlobEngine` |
| **`bind_parameter_api`** | `descriptor`, `table` | `ParamKind` (`?`/`?NNN`/`:name`/`@name`/`$name`), `spec_name`, serta pencarian jumlah/nama/indeks berbasis-1 pada `ParamTable` |
| **`bind_text_v2`** | `spec`, `engine` | Validasi jumlah byte genap UTF-8/UTF-16 `BindTextSpec` serta pengikatan slot dan penolakan `sqlite3_bind_text` pada `BindTextEngine` |
| **`bind_zeroblob`** | `spec`, `engine` | Validasi rentang v1/v2 `ZeroBlobSpec`, penjepitan v1 negatif ke blob kosong, serta `ZeroBlobBindEngine` terbatas `LimitBudget` |
| **`bitvec_api`** | `node`, `bitvec` | Ambang `NodeKind` 512-byte/4096-bit (`leaf`/`hash`/`internal`) serta kerapatan dan promosi 126-elemen pada `Bitvec` |
| **`bitvec_test_api`** | `bitvec`, `harness` | `PagerBitmap` dibulatkan ke byte (`get`/`set`/`clear`/`reset`) serta harness pengujian duplikat/meleset/populasi `TestOp` |
| **`btree_cell_parse_api`** | `cell_kind`, `parsed` | Predikat `CellKind` (`0x0D`/`0x05`/`0x0A`/`0x02`) serta pemeriksaan overflow dan invarian struktural `ParsedCell` |
| **`changeset_apply_policy`** | `flags`, `policy` | Bendera `SQLITE_CHANGESETAPPLY_*` (`nosavepoint`/`invert`/`ignorenoop`/`fknoaction`), `ChangesetDisposition`, serta `ApplyPolicyOutcome` |
| **`changeset_op_codes`** | `conflict`, `row_op` | Kode kawat untuk `ConflictReason` (1–5), `Disposition` (`OMIT`/`REPLACE`/`ABORT`), serta `RowOp` (`INSERT`/`UPDATE`/`DELETE`) |
| **`checkpoint_frame_range`** | `range`, `session` | Konsumsi `FrameRange` inklusif berbasis-1 serta transisi status, backlog, dan rasio progres `CkptSession` |
| **`cksm_file`** | `status`, `engine` | `CksmStatus` (`not-checked`/`verified`/`corrupted`) serta lintasan verifikasi byte cadangan dan `SQLITE_FCNTL_CKSM_FILE` pada `CksmEngine` |
| **`client_data`** | `registry` | Slot handle bernama per-koneksi `ClientDataRegistry` (`sqlite3_get_clientdata`/`sqlite3_set_clientdata`), `clear`, dan `close` |
| **`collation_policy_api`** | `policy`, `compare` | Aturan `CollationPolicy` (`BINARY`/`NOCASE`/`RTRIM`) serta `compare` tingkat-byte dengan pelipatan huruf besar-kecil ASCII dan pemangkasan spasi akhir |
| **`column_origin`** | `info`, `engine` | Pemeriksaan ekspresi turunan `ColumnOriginInfo` serta aksesor `sqlite3_column_{database,table,origin,decltype}` pada `ColumnOriginTable` |
| **`column_text16`** | `view`, `engine` | Jumlah byte dan unit kode LE/BE `U16ColumnView` serta aksesor `sqlite3_column_text16`/`sqlite3_column_bytes16` pada `Text16Row` |
| **`commit_phasetwo`** | `phase`, `engine` | Mesin status `CommitPhase` serta two-phase commit (`SQLITE_FCNTL_COMMIT_PHASETWO = 22`), rollback, dan reset pada `CommitEngine` |
| **`compile_option_detail`** | `category`, `flags` | `OptionCategory` (`enable`/`disable`/`omit`/`tuning`/`threadsafe`/`default`) serta pencarian bendera `SQLITE_*` yang tidak peka huruf besar-kecil |
| **`create_table_default_cols`** | `implicit`, `infer` | Aturan alias implisit `rowid`/`_rowid_`/`oid` serta inferensi kolom dan disambiguasi `_N` pada `CREATE TABLE ... AS SELECT` |
| **`cross_db_ref_api`** | `reference`, `resolver` | Pemeriksaan kualifikasi/skema-tercadang `CrossDbTableRef` serta resolusi `main → temp → attached` pada `SchemaRegistry` |
| **`csv_vtab_api`** | `options`, `schema` | `CsvVtabOptions` (`DsFilename`/`DsInline`, header/pemisah/pengutipan) serta `infer_schema` `CREATE TABLE x(c0 TEXT, ...)` |
| **`cursor_hint_codes`** | `flag`, `hint` | Bendera bitmask `BTREE_*` (`f_seek_eq`/`f_bulk_load`/`f_omit_journal`/`f_no_mutex`) serta kode `CursorHint` (`RANGE`/`FLAGS`) |
| **`database_file_object`** | `handle`, `registry` | Pemeriksaan null/pointer `FileObjectHandle` serta pencarian per-skema `sqlite3_database_file_object` pada `FileObjectRegistry` |
| **`db_handle`** | `handle`, `engine` | Metadata skema `main`/`temp`/terlampir pada `DbHandle` serta aksesor `sqlite3_db_{filename,name,readonly,mutex,cacheflush}` |
| **`db_release_memory_api`** | `lookaside`, `engine` | Alokasi/pengurasan slab tetap `Lookaside` serta reklamasi lookaside+tembolok-halaman `sqlite3_db_release_memory` pada `DbReleaseEngine` |
| **`dbpage_vtab_api`** | `row`, `write_guard` | Pemeriksaan halaman-1/NULL `DbPageRow` serta putusan tulis hanya-baca, halaman-1 writable-schema, dan transaksi aktif pada `WriteGuard` |
| **`declare_vtab_api`** | `declaration`, `engine` | Pemeriksaan bentuk `CREATE` pada `DeclarationText` serta tembolok terima/tolak `sqlite3_declare_vtab` pada `DeclareVtabEngine` |
| **`default_value_api`** | `current_marker`, `form` | Panjang `CurrentMarker` (`CURRENT_DATE`/`TIME`/`TIMESTAMP`) serta aturan literal terhadap ekspresi `ADD COLUMN` pada `DefaultForm` |
| **`deferred_fk_api`** | `constraint_mode`, `violation_set` | Waktu penegakan per-pernyataan vs saat commit pada `FkMode` (`IMMEDIATE`/dapat ditunda) serta keamanan commit tertunda/terselesaikan pada `ViolationSet` |
| **`destructor_api`** | `kind`, `engine` | Round-trip `BindDestructorKind` `SQLITE_STATIC`/`SQLITE_TRANSIENT`/`DCustom` serta hitungan pemanggilan `DestructorEngine` |
| **`double_quoted_string_api`** | `context`, `resolver` | `DqsConfig` (`defensive`/`legacy`/`permissive`) serta `resolve` pengenal vs fallback string lawas (menolak `PRAGMA`) |
| **`drop_modules`** | `keep_list`, `plan` | Deduplikasi `KeepList`, `recommended_safe_keep`, serta pemartisian simpan/buang `build_plan` pada `DropPlan` |
| **`eqp_node_emitter`** | `node`, `render` | Kueri kedalaman dan anak aman-siklus `EqpNode`/`EqpTree` beserta `render_line`/`render_all` berindentasi `\|--` |
| **`exec_row_callback`** | `row`, `verdict` | Pemeriksaan aritas/keterbentukan baik `ExecCallbackRow` serta `CallbackVerdict` yang memetakan nilai balik tak-nol ke `SQLITE_ABORT` (`4`) |
| **`explain_opcode_dump`** | `row`, `formatter` | Pembuat delapan-kolom `ExplainOpcodeRow` (`p1`–`p5`, komentar opsional) serta `format_row` shell berpemisah pipa |
| **`expr_const_folding`** | `level`, `classify` | Kisi pertemuan `ConstLevel` empat tingkat (`variable`..`compile_const`), pembatasan fungsi deterministik, serta pengangkatan keluar loop baris |
| **`expr_decorrelation`** | `position`, `eligibility` | Bentuk semi-join/anti-semi-join/skalar `SubqueryPosition` serta kelayakan `classify` pada `ExprDecorrelationVerdict` |
| **`expr_index_api`** | `expr_key`, `spec` | Penandaan `ExprKey` (`column`/`expression`) serta klasifikasi indeks biasa, campuran, dan ekspresi murni pada `ExprIndexSpec` |
| **`expr_precedence_api`** | `op`, `level` | Taksonomi 32-operator `ExprOp`, 11 tingkat presedensi SQLite (`1..11`), serta sifat asosiatif `left`/`right`/`non` |
| **`extended_codes`** | `state`, `engine` | Sakelar `ExtendedCodeState` serta penyaringan 8-bit utama vs penerusan kode penuh pada `sqlite3_extended_result_codes`/`project_code` |

#### Katalog bendera VFS dan katalog berkas-tunggal `a..c` {#vfs-flags-and-a-c-catalogues}

| Kelompok | Katalog yang tercakup | Permukaan |
| --- | --- | --- |
| **Bendera VFS L0** | `access_flags`, `iocap_flags`, `lock_modes`, `shm_flags`, `sync_flags` | `SQLITE_ACCESS_*`, kelas ukuran tulis-atomik `SQLITE_IOCAP_*`, transisi `SQLITE_LOCK_*` §7.4, `SQLITE_SHM_*` 8-slot / pembulatan 32 KiB, serta bitmask `SQLITE_SYNC_*` |
| **Agregat, pengikatan, dan filter Bloom** | `aggregate_context_api`, `aggregate_window_fn_api`, `autoincrement_register_api`, `backup_attach_api`, `bind_clear_api`, `bind_parameter_count_api`, `bind_parameter_index_api`, `bind_parameter_name_api`, `bind_pointer_destructor_api`, `bloom_filter_api`, `clear_bindings_api` | Slot `sqlite3_aggregate_context`, hook `xStep`/`xFinal`/`xValue`/`xInverse`, `AUTOINCREMENT` monotonik, validasi handle pencadangan, API jumlah/indeks/nama/destruktor-pointer/hapus pengikatan parameter, serta heuristik FPR Bloom |
| **Penyeimbangan B-tree, operasi seek, dan backoff sibuk** | `btree_balance_invariant`, `btree_balance_strategy`, `btree_seek_op_codes`, `busy_retry_policy`, `carray_vtab_api` | 7 invarian B-tree, pemilihan strategi `balance_quick`/`deeper`/`nonroot`, inversi seek `EQ`/`GE`/`LE`/`GT`/`LT`, jadwal coba ulang sibuk 12-langkah, serta filter vtab `carray()` |
| **Gerbang dan penentuan ukuran PRAGMA** | `application_id_pragma`, `auto_vacuum_pragma`, `automatic_index_pragma`, `cache_size_pragma`, `case_sensitive_like_pragma`, `cell_size_check_pragma`, `compile_options_pragma` | `application_id` BE offset-68, aturan DB-kosong `auto_vacuum`, gerbang planner `automatic_index`, `cache_size` `-2000` KiB / halaman, pelipatan huruf ASCII `LIKE`, `SQLITE_CORRUPT` `cell_size_check`, serta ketersediaan `compile_options` |
| **Ekspresi SQL, kolom, dan konflik** | `between_op_api`, `case_when_api`, `char_fn_api`, `check_tri_valued_api`, `column_count_api`, `column_decltype_api`, `column_origin_name_api`, `column_type_api`, `compound_select_api`, `concat_ws_fn`, `conflict_clause_api` | `BETWEEN`/`CHECK` tiga-nilai (`275`), bentuk `CASE`, `char`/`unicode`/`hex`/`unhex`, koersi jumlah/decltype/asal/tipe kolom, `UNION`/`INTERSECT`/`EXCEPT`, pelewatan NULL `concat_ws`, serta tindakan `ON CONFLICT` |

#### Katalog berkas-tunggal `d..j` {#d-j-single-file-catalogues}

| Kelompok | Katalog yang tercakup | Permukaan |
| --- | --- | --- |
| **Introspeksi koneksi, galat, dan pelepasan memori** | `data_count_api`, `db_cacheflush_api`, `db_filename_api`, `db_readonly_api`, `db_release_memory_per_conn_api`, `dbpage_writeguard_api`, `dbstatus_op_codes`, `error_offset_api`, `error_str_api`, `expanded_sql_api` | Fase `sqlite3_data_count`, `cacheflush` halaman kotor, nama berkas skema & alasan hanya-baca, pelepasan memori per-koneksi, penjaga tulis `dbpage`, 13 kode `SQLITE_DBSTATUS_*`, offset byte galat & tabel `errstr`, serta masa pakai `sql`/`expanded_sql`/`normalized_sql` |
| **Gerbang PRAGMA, mode jurnal, dan vacuum inkremental** | `data_version_pragma`, `defer_foreign_keys_pragma`, `foreign_keys_pragma`, `freelist_count_pragma`, `incremental_vacuum_api`, `journal_mode_pragma_api`, `journal_mode_transition`, `journal_size_limit_api` | Deteksi perubahan `data_version`, gerbang commit `foreign_keys` / `defer_foreign_keys`, fragmentasi & saran vacuum `freelist_count`, penjaga langkah `incremental_vacuum(N)`, enam profil `journal_mode`, perencanaan transisi kunci eksklusif, serta pemotongan `journal_size_limit` |
| **DDL/DML, kunci asing, view, dan kata kerja konflik** | `declared_type_parser_api`, `drop_modules_keepset_api`, `drop_view_api`, `fk_trigger_interaction`, `fkey_check_api`, `insert_on_conflict_api` | Pengurai tipe terdeklarasi `(N, M)` dengan saturasi >19-digit, himpunan simpan `sqlite3_drop_modules`, pemeriksaan `DROP VIEW [IF EXISTS]`, pengurutan penulisan pemicu/FK 7-fase, baris `PRAGMA foreign_key_check`, serta kata kerja konflik `INSERT OR` (`1..5`) |
| **Ekspresi, petunjuk planner, literal, dan hashing pengenal** | `date_modifier_grammar`, `expr_affinity_resolver`, `expr_collation_carry`, `expr_in_subquery_api`, `float_literal_guard`, `hash_api`, `index_hint_api`, `index_scan_hint_api` | Satuan/pengubah tanggal-waktu, afinitas ekspresi §4.2 & presedensi `COLLATE`, strategi materialisasi subkueri `IN`, klasifikasi literal REAL-vs-INTEGER, `HashTable` tidak peka huruf besar-kecil, petunjuk `INDEXED BY`/`NOT INDEXED`, serta bitmask petunjuk pemindaian |
| **Fungsi SQL, agregat JSON, FTS5, dan tabel virtual** | `format_fn`, `fts5_auxiliary_api`, `fts5_offsets_fn_api`, `generate_series_vtab`, `glob_pattern_api`, `iif_three_arg_fn`, `json_group_array_fn`, `json_group_object_fn` | Spesifikasi `%q`/`%Q` `printf`/`format`, 13 callback bantu FTS5 & perenderan kecocokan `offsets()`, bawaan/arah `generate_series`, reduksi rentang prefiks `LIKE`/`GLOB`, `iif()` tiga-nilai, serta akumulator `json_group_array`/`json_group_object` subtipe `'J'` |

#### Katalog berkas-tunggal `j..r` {#j-r-single-file-catalogues}

| Kelompok | Katalog yang tercakup | Permukaan |
| --- | --- | --- |
| **JSON1, kata kunci, operator SQL, dan pembantu NULL/numerik** | `json_patch_merge_api`, `json_tree_vtab_api`, `keyword_check_api`, `like_escape_clause_api`, `limit_clause_validator`, `null_op_api`, `null_safe_compare_op_api`, `nullif_coalesce_api`, `numeric_affinity_coerce_api`, `numeric_literal_parser_api` | Aturan merge-patch JSON RFC 7396, penjelajah 8-kolom `json_each`/`json_tree`, 147 kata kunci SQLite, validasi `LIKE ESCAPE`, penjaga luapan `LIMIT`/`OFFSET`, `IS`/`IS DISTINCT FROM`, `NULLIF`/`COALESCE`/`IFNULL`, koersi afinitas NUMERIC, serta penguraian literal desimal/`0x`/`0b`/ilmiah |
| **Kolasi, pengurutan, panjang byte, dan fungsi bawaan PRNG** | `nocase_ascii_fold`, `nocase_icu_compat_api`, `octet_length_fn`, `order_by_term_api`, `random_bytes_stream_api`, `random_vtab_api` | Pelipatan ASCII `NOCASE` & pemisahan kebijakan ICU, lebar serial `octet_length()` (termasuk `Int64.MIN`), `ORDER BY` `NULLS FIRST`/`LAST` & batas indeks kolom, aliran auto-seed/reseed `sqlite3_randomness`, serta penjepitan `random()`/`randomblob(n)` |
| **Gerbang PRAGMA, sakelar, dan kebijakan durabilitas** | `legacy_alter_table_pragma`, `legacy_file_format_pragma`, `locking_mode_pragma`, `pragma_analysis_limit_api`, `pragma_foreign_keys_toggle`, `pragma_optimize_api`, `pragma_query_only_api`, `pragma_synchronous_mode`, `query_only_pragma`, `read_uncommitted_pragma` | Penulisan ulang ganti nama `legacy_alter_table`, format skema `1..4`, `locking_mode` WAL-tanpa-SHM & peralihan malas, `analysis_limit`, peralihan `foreign_keys` tertunda, bitmask `optimize`, gerbang `SQLITE_READONLY` (`8`) `query_only`, `synchronous` `OFF`..`EXTRA`, serta aturan WAL `read_uncommitted` |
| **Memori, tembolok halaman, mmap, pengaturan laju pencadangan, dan tulis-balik** | `lookaside_two_size_api`, `mmap_size_pragma`, `online_backup_rate`, `page_cache_sizing_api`, `page_count_pragma`, `page_write_back_budget_api`, `pragma_mmap_size_api` | Kumpulan lookaside kecil/besar terpisah, pembulatan halaman & batas atas `mmap_size`, pengaturan laju/ETA `sqlite3_backup_step`, penentuan ukuran `cache_size` `-2000` KiB, pemeriksaan pangkat-dua `page_count` (`512..65536`), serta anggaran tulis-balik asinkron token-bucket |
| **Bendera open/prepare, mutex, detak progres, dan mode hanya-baca** | `mutex_class_api`, `open_v2_flags_api`, `prepare_tail_api`, `prepare_v3_flags_api`, `progress_handler_api`, `readonly_db_detect`, `readonly_shm_mode_api` | 14 kelas `SQLITE_MUTEX_*`, 11 bendera `SQLITE_OPEN_*` & pemeriksaan konflik, penjelajah ekor komentar/spasi SQL multi-pernyataan, bendera penyematan `SQLITE_PREPARE_*`, detak `sqlite3_progress_handler` (`SQLITE_INTERRUPT = 9`), 7 kode diperluas `SQLITE_READONLY_*`, serta resolusi cadangan `-shm` hanya-baca |

#### Katalog berkas-tunggal `r..z` {#r-z-single-file-catalogues}

| Kelompok | Katalog yang tercakup | Permukaan |
| --- | --- | --- |
| **Pemicu, PRAGMA, durabilitas, dan pengaturan temp/WAL** | `recursive_trigger_pragma`, `schema_cookie_api`, `secure_delete_api`, `secure_delete_pragma`, `synchronous_pragma`, `temp_store_policy`, `temp_store_pragma`, `trigger_recursion_limit`, `user_version_pragma`, `vacuum_truncate_api`, `wal_autocheckpoint_pragma` | Gerbang kedalaman pemicu rekursif & `SQLITE_TOOBIG` (`18`), invalidasi cookie skema `u32`, `secure_delete` `OFF`/`ON`/`FAST` (`3.31.0`), risiko WAL/rollback `synchronous`, resolusi `temp_store`, migrasi `user_version` offset-60, rencana pemotongan `VACUUM`, serta `wal_autocheckpoint` 1000-bingkai |
| **Siklus hidup pernyataan, scanstatus, telemetri, dan status transaksi** | `scanstatus_v2_op_codes`, `stmt_busy_api`, `stmt_expired`, `stmt_isexplain_api`, `stmt_readonly_api`, `stmt_status_op_codes`, `system_errno_api`, `total_changes64_api`, `trace_v2_payload_api`, `txn_state_api`, `update_hook_payload` | 8 opcode `SQLITE_SCANSTAT_*` & 9 opcode `SQLITE_STMTSTATUS_*`, kuar `stmt_busy`/`expired`/`isexplain`/`readonly`, kelas errno POSIX/Windows, penghitung perubahan 64-bit dengan saturasi 32-bit, mask `SQLITE_TRACE_*`, peningkatan `txn_state` multi-skema, serta cakupan `update_hook` |
| **Planner, statistik, subkueri, sorter, dan subprogram VDBE** | `returning_clause_shape`, `scan_direction_api`, `sorter_config_api`, `stat1_schema_api`, `stat4_sample_api`, `stat4_sample_blob`, `subquery_coroutine_api`, `subquery_materialization_api`, `truncate_optimization`, `union_all_flatten_api`, `vdbe_subprogram_api` | Citra pra/pasca `RETURNING`, pemindaian terbalik `ASC`/`DESC`, lintasan tumpahan & penggabungan sorter K-arah, baris & blob `sqlite_stat1`/`sqlite_stat4`, keseimbangan yield/resume korutin, strategi perataan/materialisasi/korutin, penghalang pemotongan `DELETE`, perataan `UNION ALL`, serta tumpukan subprogram VDBE |
| **Nilai, pengodean, pembangun, fungsi SQL, dan parameter URI** | `regexp_fn_api`, `result_subtype_api`, `serial_type_api`, `sqlite3_str_builder_api`, `string_agg_fn`, `text_to_int_strict_api`, `unixepoch_fn`, `uri_param_decode_api`, `utf8_validator`, `value_frombind_api`, `value_pointer_type_api` | Hook `regexp(pat, subj)`, subtipe `'J'`/`'B'` & `SUBTYPE_NOCHANGE`, tipe serial rekaman `0..13+`, pembangun UTF-8/`TOOBIG` `sqlite3_str`, `string_agg`, penguraian `Int64` ketat & parameter URI, `unixepoch()`, validasi UTF-8 RFC 3629, tag audit `frombind`, serta pencocokan `value_pointer` bertipe |
| **Konfigurasi C-API, otorisasi, snapshot, jam/PRNG VFS, dan zeroblob** | `set_authorizer_codes`, `shared_cache_api`, `snapshot_get_open_api`, `soft_int_api`, `sqlite_db_config_op`, `sqlite_version_fmt`, `vfs_xcurrenttime_api`, `vfs_xrandomness_api`, `vfs_xsleep_api`, `zeroblob_fill_api` | 33 kode tindakan authorizer, pembungkus tembolok-bersama & soft-heap yang usang, perbandingan salt snapshot WAL, 20 sakelar `SQLITE_DBCONFIG_*` (`1000..1019`), pemformatan versi `3045002`, VFS `xCurrentTimeInt64`/`xRandomness`/`xSleep`, serta wilayah materialisasi `zeroblob` |
| **Protokol tabel virtual, opcode kontrol berkas, dan penghalang SHM** | `vtab_constraint_ops`, `vtab_distinct_api`, `vtab_in_first_next_api`, `vtab_nochange_api`, `vtab_overload_function_api`, `vtab_rename_api`, `vtab_savepoint_methods`, `vtab_update_api`, `xfilecontrol_opcodes`, `xshm_barrier_doc` | 16 operasi `SQLITE_INDEX_CONSTRAINT_*`, mode `DISTINCT` `0..3`, `vtab_in_first`/`_next` mengalir, keputusan pelompatan `vtab_nochange`, overload `xFindFunction`, `xRename`, `xSavepoint`/`xRelease`/`xRollbackTo`, klasifikasi `xUpdate`, 40 opcode `SQLITE_FCNTL_*`, serta pagar memori `xShmBarrier` `MoSeqCst` |

## Observabilitas {#observability}

`core.database.sqlite.native.observability` menyediakan primitif telemetri mandiri di empat modul: `metric` (`MetricObsCounter`, `MetricObsGauge`, dan `MetricObsHistogram` dengan bucket latensi beserta hitungan kumulatif dan estimasi kuantil), `registry` (`MetricRegistry` dan `register_defaults`), `exporter` (`PrometheusExporter`, `JsonLineExporter`, dan `SqliteOtlpExporter` melalui `otlp_export`), serta `span` (`TraceCtx`, `TracingSpan`, dan `BufferingSink`). Pemancaran span `core.tracing` dan penghitung `core.metrics` otomatis di seluruh L0–L7 belum disambungkan ke jalur eksekusi mesin.

## Inventaris katalog {#catalogue-inventory}

Selain delapan lapisan eksekusi, loom menyertakan serangkaian modul
*katalog* yang luas — definisi data murni dan predikat dari permukaan
SQLite. Setiap katalog mengodekan satu fitur terkenal (pragma, titik masuk
C-API, fungsi SQL bawaan, atau keluarga opcode) sebagai tipe jumlah bertipe,
pengklasifikasi, dan pembantu murni, sehingga lapisan planner, VDBE, dan API
dapat merujuknya secara langsung dan rangkaian kesesuaian dapat mengunci kode
serta nilai bawaan yang konkret.

Katalog dikelompokkan berdasarkan topik:

| Topik | Modul representatif |
|-------|---------------------|
| **Permukaan C-API** | `prepare_v3_flags_api`, `bind_pointer_destructor_api`, `value_pointer_type_api`, `db_filename_api`, `db_readonly_api`, `expanded_sql_api`, `stmt_busy_api`, `stmt_isexplain_api`, `txn_state_api`, `error_offset_api`, `error_str_api`, `system_errno_api`, `total_changes64_api`, `keyword_check_api`, `progress_handler_api`, `db_cacheflush_api`, `value_frombind_api`, `result_subtype_api`, `bind_*_api`, `column_*_api`, `vfs_*_api` |
| **PRAGMA** | `temp_store_pragma`, `synchronous_pragma`, `secure_delete_pragma`, `cache_size_pragma`, `mmap_size_pragma`, `automatic_index_pragma`, `foreign_keys_pragma`, `defer_foreign_keys_pragma`, `query_only_pragma`, `cell_size_check_pragma`, `legacy_alter_table_pragma`, `legacy_file_format_pragma`, `application_id_pragma`, `user_version_pragma`, `freelist_count_pragma`, `page_count_pragma`, `data_version_pragma`, `auto_vacuum_pragma`, `journal_mode_pragma_api`, `locking_mode_pragma`, `read_uncommitted_pragma`, `compile_options_pragma`, `wal_autocheckpoint_pragma`, `recursive_trigger_pragma`, `case_sensitive_like_pragma` |
| **Operator SQL dan fungsi bawaan** | `glob_pattern_api`, `regexp_fn_api`, `between_op_api`, `null_op_api`, `null_safe_compare_op_api`, `unixepoch_fn`, `iif_three_arg_fn`, `format_fn`, `octet_length_fn`, `concat_ws_fn`, `string_agg_fn`, `json_group_array_fn`, `json_group_object_fn`, `json_tree_vtab_api` |
| **Antarmuka tabel virtual** | `carray_vtab_api`, `generate_series_vtab`, `vtab_savepoint_methods`, `vtab_in_first_next_api`, `vtab_nochange_api`, `vtab_distinct_api`, `vtab_collation`, `vtab_overload_function_api`, `vtab_rename_api`, `vtab_update_api`, `dbpage_writeguard_api` |
| **Primitif Planner dan VDBE** | `subquery_materialization_api`, `union_all_flatten_api`, `aggregate_window_fn_api`, `expr_in_subquery_api`, `expr_collation_carry`, `expr_decorrelation`, `expr_const_folding`, `expr_affinity_resolver`, `where_clause_term_api`, `where_loop_cost_model`, `index_scan_hint_api`, `index_key_sort_api`, `bitvec_api`, `sorter_config_api`, `vdbe_register_model`, `vdbe_subprogram_api`, `prefix_like_opt`, `query_invariant_hoist`, `pushdown_filter_api`, `keyword_conflict_table` |
| **Internal Pager, WAL, dan B-tree** | `pager_state_machine`, `mmap_region_api`, `checkpoint_frame_range`, `wal_index`, `wal_frame_layout`, `wal2_mode_api`, `walblock`, `journal_header_api`, `journal_size_limit_api`, `subjournal_api`, `hot_journal_detector`, `lookaside_allocator_api`, `lookaside_two_size_api`, `freelist_api`, `overflow_page_api`, `master_btree_meta`, `btree_balance_invariant`, `btree_cell_parse_api`, `btree_seek_op_codes`, `btree_balance_strategy`, `vfs_xshm_methods`, `xshm_barrier_doc`, `xfilecontrol_opcodes`, `xfilter_argv_api`, `lock_modes`, `iocap_flags` |
| **Sesi, changeset, dan RBU** | `session_api`, `changeset_iter`, `changegroup`, `rebaser`, `rbu`, `recover`, `changeset_op_codes`, `changeset_apply_policy`, `snapshot_api`, `snapshot_get_open_api`, `snapshot_isolation_api`, `dbpage_vtab_api` |
| **Ekstensi JSON1, FTS5, dan R-tree** | `json_path_api`, `json_each_api`, `json1_fn_taxonomy`, `jsonb_binary_format`, `json_patch_merge_api`, `json_subtype`, `fts5_api`, `fts5_auxiliary_api`, `fts5_ranking_api`, `fts5_offsets_fn_api`, `tokenizer_interface_api`, `rtree_index_info`, `rtree_geom`, `bloom_filter_api` |
| **Pengodean, nilai, dan kolasi** | `serial_type_api`, `text_encoding`, `utf8_validator`, `affinity_matrix_api`, `numeric_affinity_coerce_api`, `text_to_int_strict_api`, `numeric_literal_parser_api`, `nocase_icu_compat_api`, `nocase_ascii_fold`, `collation_policy_api`, `utf16_codec` |
| **Permukaan DDL dan DML** | `alter_table_api`, `compound_select_api`, `insert_on_conflict_api`, `update_from_api`, `vacuum_into_api`, `vacuum_truncate_api`, `incremental_vacuum_api`, `truncate_optimization`, `default_value_api`, `unique_constraint_api`, `partial_index_api`, `expr_index_api`, `generated_col_api`, `virtual_column_api`, `cte_api`, `recursive_cte_queue`, `upsert_api`, `returning_clause_api`, `returning_clause_shape`, `case_when_api`, `view_variants_api`, `drop_view_api`, `drop_modules_keepset_api`, `trigger_action_api`, `deferred_fk_api`, `fk_trigger_interaction`, `fkey_check_api`, `check_tri_valued_api`, `having_clause_api`, `nullif_coalesce_api`, `row_value_api`, `limit_clause_validator`, `order_by_term_api`, `window_frame_api`, `window_partition_api`, `full_outer_join_api` |
| **Diagnostik dan introspeksi** | `dbstatus_op_codes`, `db_release_memory_per_conn_api`, `stmt_status_op_codes`, `set_authorizer_codes`, `mutex_class_api`, `scanstatus_v2_op_codes`, `scanstatus_v2`, `integrity_walker_api`, `eqp_node_emitter`, `random_vtab_api`, `random_bytes_stream_api`, `printf_api`, `sqlite3_str_builder_api`, `column_origin_name_api` |
| **Katalog API dan runtime tambahan** | `sqlar_api`, `csv_vtab_api`, `client_data`, `keyword_api`, `extended_codes`, `shm_flags`, `access_flags`, `sync_flags`, `pragma_op_list`, `autovacuum_pages_api`, `cksm_file`, `interrupt_deadline`, `result_codes`, `limits_api`, `pcache_methods`, `mem_methods`, `bind_pointer`, `value_api`, `context_api`, `hooks_api` |

Pembangun string SQLite menghitung byte. Jika penambahan akan melampaui batasnya,
pembangun mempertahankan isi sebelumnya dan melaporkan `SQLITE_TOOBIG`. Penambahan
berikutnya mempertahankan galat tersebut hingga `reset`. Ini berlaku baik untuk
penambahan teks maupun pengulangan byte tunggal.

Gunakan `finish_bytes` untuk mengambil kepemilikan daftar byte, termasuk NUL
tertanam atau UTF-8 tidak valid. Gunakan `finish` untuk membaca hasil teks.
Fungsi ini memvalidasi byte yang terkumpul dan mengembalikan `FErr(SQLITE_MISMATCH)`
untuk UTF-8 tidak valid.

## Inventaris berkas lapis demi lapis {#layer-by-layer-file-inventory}

| Lapisan | Sorotan |
|-------|-----------|
| **L0 VFS**       | `posix_vfs.vr`, `win32_vfs.vr`, `file_vfs.vr`, `memdb_vfs.vr`, `mock_vfs.vr`, `locking.vr`, `shm.vr`, `clock.vr`, `registry.vr`, `vfs_protocol.vr` |
| **L1 Pager**     | `pager.vr`, `actor.vr`, `page_cache.vr`, `db_header.vr`, `recovery.vr`, `checkpointer.vr`, `savepoint.vr`, `snapshot.vr`, `wal_*.vr`, `journal/` |
| **L2 Rekaman**   | `record.vr`, `varint.vr`, `affinity.vr`, `collation.vr`, `type_coercion.vr`, `strict.vr` |
| **L3 B-tree**    | `btree.vr`, `btree_ops.vr`, `cursor.vr`, `cursor_seek.vr`, `balance.vr`, `overflow.vr`, `page_layout.vr`, `record_compare.vr`, `integrity.vr` |
| **L4 VDBE**      | `interpreter.vr`, `opcode.vr`, `program.vr`, `register.vr`, `optimizer.vr`, `cursor_table.vr`, `ssa/` |
| **L5 SQL**       | `lexer.vr`, `parser/`, `ast.vr`, `resolver.vr`, `planner.vr`, `access_planning.vr`, `plan_passes.vr`, `cost_annotated.vr`, `codegen.vr`, `compile.vr` |
| **L6 Sesi**      | `connection.vr`, `statement.vr`, `statement_lifecycle.vr`, `sql_value.vr`, `sqlite_schema_parser.vr`, `statement_cache.vr`, `schema_cache.vr`, `row_store.vr`, `bridge.vr` |
| **L7 API**       | `database.vr`, `transaction.vr`, `backup.vr`, `blob.vr`, `capability.vr`, `hooks.vr`, `hook_registry.vr`, `pragma_api.vr`, `typed_connection.vr` |

## Konvensi penamaan {#naming-conventions}

Penulis katalog mengikuti disiplin penamaan yang ringkas namun ketat yang
menjaga graf impor tetap bersih dan mencegah penutupan (shadowing) tipe stdlib
secara tidak sengaja:

1. **Nama tercadang — jangan pernah gunakan ulang sebagai tipe katalog.** `Result`,
   `Maybe`, `List`, `Map`, `Set`, `Bytes`, `Iterator`, ditambah konstruktor
   varian `Ok`, `Err`, `Some`, `None`. Sebuah `public type Result is
   | RNull | RText` di dalam katalog secara diam-diam menutupi `core.Result<T, E>`
   bagi modul sejawat mana pun yang mengimpor keduanya, dan pesan galat di hilir
   adalah "Unknown variant constructor 'Ok'. Available variants: [RNull, RText]" —
   mudah terlewatkan. Gunakan nama berawalan proyek seperti `JournalSizeResult`,
   `OctetLengthResult`, `CacheflushResult`.
2. **Nama modul — tunggal, snake_case, ≤ 24 karakter.** Utamakan
   `<domain>_<aspect>_api` (`prepare_v3_flags_api`,
   `db_release_memory_per_conn_api`) ketika modul mencerminkan permukaan C-API,
   atau `<feature>_<piece>` (`json_group_array_fn`,
   `wal_frame_layout`) ketika mencerminkan suatu fitur.
3. **Varian — berawalan domain.** Enum `Mode` yang mungkin hidup berdampingan
   dengan `Mode` lain dari modul sejawat mendapat varian berawalan:
   `LmNormal` / `LmExclusive` untuk `locking_mode_pragma.Mode`,
   `JmDelete` / `JmWal` untuk `journal_mode_pragma_api.JournalMode`.
4. **Nama sub-modul `mod_`** ketika nama alaminya (`mod`,
   `module`, `iter`, `next`) bertabrakan dengan kata kunci Verum atau protokol
   stdlib — lihat `concat_ws_fn.fn_`, `format_fn.spec_`.

Sebuah pagar pengaman (guardrail) menelusuri pohon katalog pada setiap eksekusi
CI dan gagal apabila ada nama tercadang yang didefinisikan ulang.

## Build & cakupan {#build-coverage}

| Permukaan | Cakupan |
|---------|----------|
| Katalog / permukaan bertipe | Modul katalog bertipe di seluruh 8 lapisan mesin yang dicakup oleh pemeriksaan `@test: typecheck-pass` |
| Uji kesesuaian runtime | Pemeriksaan asap runtime yang mencakup `l0_vfs/memdb_open_write_read.vr`, `l1_pager/page_roundtrip.vr`, `l2_record/varint_roundtrip.vr`, `l2_record/crc32_vectors.vr`, dan `_codegen_regressions/result_match_stdlib_l6_open_memory.vr` |
| Korpus diferensial vs C-SQLite | Fikstur SQL lintas-implementasi (`create+insert+select`, `transaction`, `join+aggregate`, `window+cte`) dibandingkan terhadap C-SQLite rujukan |
| Tolok ukur kinerja | Rangkaian tolok ukur kueri basis data makro |
| Verifikasi | `@verify` menyelesaikan invarian keseimbangan B-tree dan header WAL |

## Kebersihan build {#build-hygiene}

Dua pagar pengaman CI menegakkan invarian yang paling menopang beban:

1. **Kebersihan penamaan.** Sebuah pagar pengaman CI menelusuri
   `core/database/sqlite/native/` dan gagal apabila ada katalog yang
   mendefinisikan `public type X is …` untuk nama apa pun di dalam
   `{Result, Maybe, List, Map, Set, Bytes, Iterator, Slot, Ok, Err,
   Some, None}` — semua ini berada di stdlib dan secara diam-diam menutupi
   bila didefinisikan ulang.

2. **Determinisme codegen VBC.** Sebuah pagar pengaman CI memicu dua proses anak
   `vtest` pada sebuah fikstur tetap dan menegaskan tanda tangan
   (kode keluar, stderr) yang identik secara byte. Desain dua-proses ini
   disengaja — masing-masing proses anak mendapat seed tabel hash baru, sehingga
   iterasi tak terurut apa pun yang baru diperkenalkan dalam pipeline codegen
   akan memicu kegagalan pengujian.

## Keterbatasan yang diketahui {#known-limitations}

* **Round-trip pager multi-halaman** — `memdb_pager_roundtrip.vr` dideklarasikan
  `@test: typecheck-pass` alih-alih `run-*`: round-trip multi-halaman tidak
  selesai dalam kontrol yang tercatat. Pemeriksaan tipe memakan waktu di bawah
  satu detik, tetapi eksekusi tidak menghasilkan keluaran dalam tiga menit,
  termasuk `print` pertama di `main`. Penyebabnya masih belum teridentifikasi;
  hal ini tidak membuktikan adanya hambatan (bottleneck) pada pager maupun
  pertumbuhan koleksi.

  Kontrol `List<Byte>.push` 512.000-elemen yang terpisah selesai dalam hitungan
  detik satu digit. Reproduksi perbandingannya dengan:

  ```bash
  verum run push_512k.vr
  verum run empty_loop_512k.vr
  ```

  Ini adalah kontrol yang tercatat, bukan jaminan kinerja. Kontrol satu-halaman
  `page_roundtrip.vr` selesai; hal ini tidak membuktikan cakupan multi-halaman.

* **`PosixVfs`** — mengekspor ulang `file_vfs.{FileVfs as PosixVfs, DatabaseFile as PosixFile}` yang ditopang oleh `core.sys.common` dan binding syscall/`libSystem` platform (`random_bytes`, `current_time`, `file_size`, `truncate`, `access`). `MappedFileShm` menyimpan wilayah bertag-jalur di memori lokal-proses; berbagi `mmap` berbasis berkas OS untuk indeks-WAL lintas proses independen belum tersedia.

* **Paritas format berkas dengan C-SQLite** — harness diagnostik membuka
  berkas SQLite 3.x melalui jalur VFS, sementara kompatibilitas ujung-ke-ujung
  penuh `parse_header → schema_walker → SELECT` di seluruh berkas SQLite
  eksternal yang arbitrer masih bersifat parsial.

* **Koersi parameter `&[T]` interpreter VBC** — saat menulis jembatan syscall
  tingkat rendah di bawah Tingkat 0, utamakan `&Byte` + penunjuk panjang
  eksplisit dibandingkan koersi irisan `&[Byte]` yang bersarang dalam apabila
  batas rekursi muncul.

* **Metode blok-impl lintas-modul stdlib.** `compile_module_items_lenient` milik
  codegen VBC dapat secara diam-diam menjatuhkan metode blok-impl yang tubuhnya
  merujuk fungsi lintas-modul yang tidak berada dalam cakupan pada titik
  pemanggilan. Metode yang dijatuhkan muncul saat pemuatan modul sebagai
  peringatan dalam bentuk

  ```text
  WARN [lenient] SKIP Database.execute: undefined function:
       parse_one (in function Database.execute) — runtime calls to
       this method will panic 'method 'Database.execute' not found
       on value'.  Add the missing dependency to the caller's mount
       list or fix the cross-module reference in Database stdlib.
  ```

  Solusi sementara: tambahkan modul yang hilang ke daftar `mount` pemanggil
  (misalnya, `mount core.database.sqlite.native.l5_sql.{parse_one}` bersama
  `mount core.database.sqlite.native.l7_api.*`).

## Lihat juga {#see-also}

- [`Loom — pendalaman mesin SQLite`](./database-sqlite-architecture) —
  pembedahan lapis demi lapis tumpukan delapan-strata dari L0 (VFS) hingga L7
  (API publik), kontrak aktual yang dibawa setiap batas ke atas, dan permukaan
  katalog yang berada di samping mesin.
- [`core.database.postgres`](./database-postgres) — driver PostgreSQL v3
  murni-Verum: SCRAM-SHA-256, protokol diperluas, `PgTransaction` affine,
  pembatalan kueri, LISTEN/NOTIFY, streaming COPY.
- [`core.database.mysql`](./database-mysql) — driver protokol biner MySQL 8.0
  murni-Verum: `caching_sha2_password`, pernyataan terpersiapkan
  `COM_STMT_PREPARE`, `MysqlTransaction` affine.
- [`stdlib/encoding`](/id/docs/stdlib/encoding) — tempat codec varint berada.
- [`stdlib/runtime`](/id/docs/stdlib/runtime) — primitif pohon pengawas yang
  digunakan oleh aktor pager.
- [`stdlib/mem`](/id/docs/stdlib/mem) — arena CBGR yang menopang cache halaman.
