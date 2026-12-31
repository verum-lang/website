---
sidebar_position: 41
title: "core.database — Spindle veritabanı çatısı ve yerel SQLite (\"loom\")"
description: "Spindle — satıcıdan bağımsız protokoller, afin işlemler, bağlantı havuzlama ve saf Verum gömülü SQLite motoru (\"loom\") ile Verum'un birleşik çoklu arka uç veritabanı çatısı (SQLite, PostgreSQL, MySQL)."
status: partial
status_detail: "Halka 5 (alan). Ortak arena, capability, check_codegen, copy_metrics, db_handle, error, into_response, migrations, pool, pool_impl, pool_supervisor, protocol, query, retry, retry_run, schema, schema_diff ve types paketleri ile sqlite/{error, pool, typed_database}, yerel SQLite L0–L7 katman paketleri (l0_vfs, l1_pager, l2_record, l3_btree, l4_vdbe, l5_sql, l6_session, l7_api) ile alt sistemler (alter, auth, autovacuum_pages_api, backup, backup_api, bind, bind_pointer, builtins, busy_timeout, changegroup, changes, changeset_iter, checkpoint_api, close_api, column, complete, concurrency, config, constraints, context_api, create_collation, create_function, cte_api, datetime, dbstat, deserialize, differential, distribution, dst, encryption, errors, exec, explain, export, ext, file_control, filename_api, finalize, free_api, freelist_api, fts5, fts5_api, fts5_ranking_api, full_outer_join_api, fuzz, generated_col_api, get_table_api, having_clause_api, hooks_api, hot_journal_detector, identifier_quote_api, incrblob, index_key_sort_api, index_variants, initialize, integer_overflow_api, integrity, integrity_walker_api, interrupt, interrupt_deadline, io_methods, iter, journal_header_api, journal_mode, json1_fn_taxonomy, json_each_api, json_path_api, json_subtype, jsonb_binary_format, keyword_api, keyword_conflict_table, limits, limits_api, load_extension, lockfile, log, lookaside_allocator_api, malloc_fault_injection, master_btree_meta, math_fn_package, mem_methods, memdb_vfs_api, memory_stats, mmap_region_api, mutex, mutex_assertions, next_stmt, observability, omit_join_ordering, opcode_catalog, open_v2, os_init_api, overflow_page_api, page_struct, pager_state_machine, partial_index_api, pcache_api, pcache_dirty_list, pcache_methods, planner_cost, pragma_op_list, pragmas, prefix_like_opt, prepare, preupdate_api, printf_api, prng, progress, pushdown_filter_api, query_flattening_rule, query_invariant_hoist, randomness_api, rebaser, recursive_cte_queue, release_memory_global, result_api, returning_clause_api, row_value_api, rowid_api, rtree_geom, rtree_index_info, savepoint_ops_api, scanstatus_v2, schema_migration_state, schema_version_api, session_api, session_attach_api, shadow_vtab_meta_api, shutdown, sleep_api, snapshot_api, snapshot_isolation_api, soft_heap, sorter_api, sqlar_api, stmt_aggregate_api, stmt_introspect, stmt_param_mapping, strcmp_api, subjournal_api, subprograms, table_metadata, temp_path, test_control, testing, threadsafe, token_kind_api, tokenizer_interface_api, trace, trace_v1_legacy, trace_v2_api, trigger_action_api, two_phase_commit_api, txn_rollback_ops, unique_constraint_api, unix_vfs_lock_style, unlock_notify, update_from_api, upsert_api, utf16_codec, vacuum_into_api, value_api, value_dup_api, vdbe_register_model, verify, version_api, vfs_api, vfs_xshm_methods, view_variants_api, virtual_column_api, vtab_collation, vtab_in, vtab_module, wal2_mode_api, wal_frame_layout, walblock, where_clause_term_api, where_loop_cost_model, win32_vfs_paths, window_partition_api, xfilter_argv_api, affinity_matrix_api, alter_table_api, attach_detach_api, authorizer_api, bind_blob_v2, bind_parameter_api, bind_text_v2, bind_zeroblob, bitvec_api, bitvec_test_api, btree_cell_parse_api, changeset_apply_policy, changeset_op_codes, checkpoint_frame_range, cksm_file, client_data, collation_policy_api, column_origin, column_text16, commit_phasetwo, compile_option_detail, create_table_default_cols, cross_db_ref_api, csv_vtab_api, cursor_hint_codes, database_file_object, db_handle, db_release_memory_api, dbpage_vtab_api, declare_vtab_api, default_value_api, deferred_fk_api, destructor_api, double_quoted_string_api, drop_modules, eqp_node_emitter, exec_row_callback, explain_opcode_dump, expr_const_folding, expr_decorrelation, expr_index_api, expr_precedence_api, extended_codes, access_flags, iocap_flags, lock_modes, shm_flags, sync_flags, aggregate_context_api, aggregate_window_fn_api, application_id_pragma, auto_vacuum_pragma, autoincrement_register_api, automatic_index_pragma, backup_attach_api, between_op_api, bind_clear_api, bind_parameter_count_api, bind_parameter_index_api, bind_parameter_name_api, bind_pointer_destructor_api, bloom_filter_api, btree_balance_invariant, btree_balance_strategy, btree_seek_op_codes, busy_retry_policy, cache_size_pragma, carray_vtab_api, case_sensitive_like_pragma, case_when_api, cell_size_check_pragma, char_fn_api, check_tri_valued_api, clear_bindings_api, column_count_api, column_decltype_api, column_origin_name_api, column_type_api, compile_options_pragma, compound_select_api, concat_ws_fn, conflict_clause_api, data_count_api, data_version_pragma, date_modifier_grammar, db_cacheflush_api, db_filename_api, db_readonly_api, db_release_memory_per_conn_api, dbpage_writeguard_api, dbstatus_op_codes, declared_type_parser_api, defer_foreign_keys_pragma, drop_modules_keepset_api, drop_view_api, error_offset_api, error_str_api, expanded_sql_api, expr_affinity_resolver, expr_collation_carry, expr_in_subquery_api, fk_trigger_interaction, fkey_check_api, float_literal_guard, foreign_keys_pragma, format_fn, freelist_count_pragma, fts5_auxiliary_api, fts5_offsets_fn_api, generate_series_vtab, glob_pattern_api, hash_api, iif_three_arg_fn, incremental_vacuum_api, index_hint_api, index_scan_hint_api, insert_on_conflict_api, journal_mode_pragma_api, journal_mode_transition, journal_size_limit_api, json_group_array_fn, json_group_object_fn, json_patch_merge_api, json_tree_vtab_api, keyword_check_api, legacy_alter_table_pragma, legacy_file_format_pragma, like_escape_clause_api, limit_clause_validator, locking_mode_pragma, lookaside_two_size_api, mmap_size_pragma, mutex_class_api, nocase_ascii_fold, nocase_icu_compat_api, null_op_api, null_safe_compare_op_api, nullif_coalesce_api, numeric_affinity_coerce_api, numeric_literal_parser_api, octet_length_fn, online_backup_rate, open_v2_flags_api, order_by_term_api, page_cache_sizing_api, page_count_pragma, page_write_back_budget_api, pragma_analysis_limit_api, pragma_foreign_keys_toggle, pragma_mmap_size_api, pragma_optimize_api, pragma_query_only_api, pragma_synchronous_mode, prepare_tail_api, prepare_v3_flags_api, progress_handler_api, query_only_pragma, random_bytes_stream_api, random_vtab_api, read_uncommitted_pragma, readonly_db_detect, readonly_shm_mode_api, recursive_trigger_pragma, regexp_fn_api, result_subtype_api, returning_clause_shape, scan_direction_api, scanstatus_v2_op_codes, schema_cookie_api, secure_delete_api, secure_delete_pragma, serial_type_api, set_authorizer_codes, shared_cache_api, snapshot_get_open_api, soft_int_api, sorter_config_api, sqlite3_str_builder_api, sqlite_db_config_op, sqlite_version_fmt, stat1_schema_api, stat4_sample_api, stat4_sample_blob, stmt_busy_api, stmt_expired, stmt_isexplain_api, stmt_readonly_api, stmt_status_op_codes, string_agg_fn, subquery_coroutine_api, subquery_materialization_api, synchronous_pragma, system_errno_api, temp_store_policy, temp_store_pragma, text_to_int_strict_api, total_changes64_api, trace_v2_payload_api, trigger_recursion_limit, truncate_optimization, txn_state_api, union_all_flatten_api, unixepoch_fn, update_hook_payload, uri_param_decode_api, user_version_pragma, utf8_validator, vacuum_truncate_api, value_frombind_api, value_pointer_type_api, vdbe_subprogram_api, vfs_xcurrenttime_api, vfs_xrandomness_api, vfs_xsleep_api, vtab_constraint_ops, vtab_distinct_api, vtab_in_first_next_api, vtab_nochange_api, vtab_overload_function_api, vtab_rename_api, vtab_savepoint_methods, vtab_update_api, wal_autocheckpoint_pragma, xfilecontrol_opcodes, xshm_barrier_doc, zeroblob_fill_api, profiler, rbu, recover, replication, result_codes, rtree, session, shadow_tables, sql_render, statistics, status, stmt_cache, test_vectors, text_encoding, triggers, txn, uri, vacuum, views, vtab_helpers, vtabs, wal_index, window_frame_api) ve MySQL/PostgreSQL iletim, kimlik doğrulama, kodek, pool, typed_database, row, notify, oturum, asenkron bağlantı/kopyalama/tiplenmiş veritabanı ve mantıksal çoğaltma paketleri core-tests/database içinde yorumlayıcı kapsamına sahiptir; canlı çoklu arka uç ağ yolları ve yerel AOT denkliği kısmi kalır."
locale: "tr"
canonicalId: "stdlib/database"
canonicalSha256: "5923bdbecd98218f"
slug: "/tr/docs/stdlib/database"
---

# `core.database` — Spindle veritabanı çatısı {#core-database-spindle-database-framework}

**Halka 5 (`domain`) — Birleşik çoklu arka uç veritabanı çatısı ve gömülü SQLite motoru**

`core.database`, Verum'un birleşik çoklu arka uç veritabanı çatısı olan
**Spindle**'dır. Satıcıdan bağımsız protokolleri ve üç saf Verum
veritabanı arka ucunu tek bir ad alanı altında düzenler:

| Modül | Rol | Özel kılavuz |
|---|---|---|
| `core.database.common` | Satıcıdan bağımsız protokoller (`Adapter`, `Connection`, afin `Transaction`, ilişkili `type Mode` içeren `Pool`, `Row`, `Params`, `PreparedQuery<R, P>`, `DbError`, `RetryPolicy`, `Capability` — `protocol`, `pool`, `query`, `error`, `retry`, `capability` alt modüllerinden bağlayın) | Aşağıda ele alınmıştır |
| `core.database.sqlite` | Saf Verum gömülü SQLite 3.x motoru (kod adı **loom**, `core.database.sqlite.native` altında) | [Loom — SQLite motoru derinlemesine incelemesi](./database-sqlite-architecture) |
| `core.database.postgres` | Saf Verum PostgreSQL v3 hat protokolü sürücüsü (`libpq` yok) | [`core.database.postgres`](./database-postgres) |
| `core.database.mysql` | Saf Verum MySQL 8 ikili protokol sürücüsü (`libmysqlclient` yok) | [`core.database.mysql`](./database-mysql) |

Bu sayfa hem arka uçlar arası **Spindle** soyutlamalarını (bağlantı
havuzları, yetki tutamaçları, yeniden denemeler, göçler ve satıcılar arası
eşdeğerlik) hem de gömülü **loom** (`core.database.sqlite.native`) motoru
API'sini belgeler.

## Arka uç seçimi {#choosing-a-backend}

| Arka uç | Bağlama (mount) yolu | Dağıtım modeli | Hata türü |
|---|---|---|---|
| **SQLite ("loom")** | `core.database.sqlite` | Süreç içi saf Verum gömülü motor (sıfır C / `libsqlite3`) | `SqliteApiDbError` (Spindle sınırında `DbError` türüne eşlenir) |
| **PostgreSQL** | `core.database.postgres` | Ağ üzerinden PostgreSQL v3 hat protokolü (`PgAdapter` / `PgPool`, sıfır `libpq`) | `DbError` |
| **MySQL** | `core.database.mysql` | Ağ üzerinden MySQL 8 ikili protokolü (sıfır `libmysqlclient`) | `DbError` |
| **Arka uçtan bağımsız kod** | `core.database.common.*` | `Adapter` / `Connection` / `Pool` protokolleri üzerinde genel | `DbError` |

## Hızlı başlangıç {#quick-start}

DDL izinleriyle bellek içi gömülü bir SQLite ("loom") veritabanı açın, bir tablo oluşturun, bir satır ekleyin ve geri sorgulayın:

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

## Gömülü SQLite motoru ("loom") {#embedded-sqlite-engine-loom}

`core.database.sqlite.native` — kod adı **loom** — SQLite 3.x'in Spindle
içindeki saf Verum yeniden uygulamasıdır. Sıfır C kodu içerir; sanal dosya
sisteminden VDBE yorumlayıcısına kadar her katman Verum'dur ve düzenleme
için standart kütüphanenin arena ayırıcısını, eşzamansız çalışma zamanını
ve denetim ağacını kullanır.

loom'un var olma nedeni, SQLite'ın C uygulamasının POSIX benzeri tek
süreçli bir dünya varsaymasıdır — bunu Verum çalışma zamanının içine
gömmek bize şunları sağlar:

- **Yapılandırılmış eşzamanlılık.** Sayfalayıcı (pager), standart
  kütüphanenin denetleyici ağacı tarafından denetlenen bir aktördür;
  denetim noktası yazıcısı (checkpointer), WAL yazıcısı ve imleç görevleri
  diğer herhangi bir Verum alt sistemiyle aynı yaşam süresi mekanizması
  altında çalışır.
- **Arena destekli sayfa önbelleği.** Sayfalar, nesil dönem etiketlerine
  sahip bir CBGR (yetki tabanlı nesil referansları) arenasında yaşar; bu
  sayede bir sayfalayıcı yeniden başlatmasının ötesine geçen başıboş bir
  imleç, bayat baytlar döndürmek yerine güvenli bir şekilde başarısız
  olur.
- **Makine tarafından denetlenen değişmezler.** B-tree dengesi, WAL
  başlığı sağlama toplamları ve sayfa yuvası tutarlılığı, SMT katmanının
  derleme zamanında doğruladığı `@verify` sözleşmeleri taşır.
- **Test edilebilirlik.** Hata enjeksiyonuna sahip bir `MockVfs`, üretim
  `PosixVfs` ile aynı `VfsProtocol` üzerinde yer alır; bu nedenle gerçek
  SQLite'a karşı deterministik simülasyon testi (DST) birinci sınıf bir
  test modudur.

## Mimari {#architecture}

Kod tabanı yukarıdan aşağıya sekiz katmana (L0 — VFS'den L7 — genel
API'ye) tek bir kuralla katmanlandırılmıştır: her katman yalnızca kendi
altındaki katmanlara bağımlıdır.
[`Loom — SQLite motoru derinlemesine incelemesi`](./database-sqlite-architecture)
bağlantısındaki derinlemesine inceleme katmanları tek tek ele alır;
aşağıdaki diyagram kuş bakışı görünümü sunar.

```mermaid
flowchart TD
    L7["L7 API: Database, PreparedStatement, DbError"]
    L6["L6 Oturum: SqliteNativeConnection, SchemaCache, TxMode"]
    L5["L5 SQL: sözcük tarayıcı, ayrıştırıcı, çözümleyici, planlayıcı, kod üretimi"]
    L4["L4 VDBE: yazmaç-SSA bayt kodu VM"]
    L3["L3 B-tree: imleçler, sayfa düzeni, denge"]
    L2["L2 Kayıt: varint, tür yakınlığı, harmanlama"]
    L1["L1 Sayfalayıcı: aktör, sayfa önbelleği, WAL + geri alma günlüğü"]
    L0["L0 VFS: VfsProtocol, MemDbVfs, PosixVfs, Win32Vfs, MockVfs"]
    L7 --> L6 --> L5 --> L4 --> L3 --> L2 --> L1 --> L0
```

Ortogonal eksenler:

| Eksen | İlgi alanı |
|-------|------------|
| **S** — Denetim (Supervision) | Sayfalayıcı + denetim noktası yazıcısı üzerinde denetleyici ağacı; `core.runtime.supervisor` üzerinden hata yayılımı |
| **O** — Gözlemlenebilirlik (Observability) | Her katman etrafında `core.tracing` aralıkları; `core.metrics` sayaçları / histogramları |
| **V** — Doğrulama (Verification) | `@verify` iyileştirmeleri + SMT ile doğrulanan B-tree / WAL değişmezleri |
| **T** — Test etme (Testing) | Deterministik simülasyon testi (DST), fuzzing ve C-SQLite'a karşı diferansiyel denetimler |

## Standart kütüphane yeniden kullanımı {#stdlib-reuse}

loom açıkça kendi içine kapalı bir silo *değildir*. Şunları kullanır:

| Standart kütüphane ilkeli | Kullanıldığı yer |
|---------------------------|------------------|
| `core.encoding.varint` | SQLite varint kodlaması (kayıt başlıkları, rowid'ler) |
| `core.collections.list`, `core.collections.map` | Sayfalayıcı önbelleğinde sahip olunan sayfa tamponları, satır depolama ve sayfa numarası araması |
| `core.sys.common` + platform `core.sys.{linux, darwin, windows}` | `l0_vfs` içinde platform dosya G/Ç'si, öneri kilitleri ve `fsync` / `fdatasync` |
| `core.database.sqlite.native.observability` | Yerleşik `MetricRegistry` ve JSON-lines dışa aktarıcısı |

## Veritabanı açma {#opening-a-database}

`Database.from_connection(connection)`, açık bir `SqliteNativeConnection`
bağlantısının sahipliğini alır ve erişim modunu ve etkin olan herhangi bir
işlemi korur.

```verum
mount core.database.sqlite.native.l4_vdbe.{Register};
mount core.database.sqlite.native.l7_api.{Database, SqliteApiDbError,
    open_memory_db, open_admin};
mount core.database.sqlite.native.l6_session.{ConnectionMode};

fn example() -> Result<(), SqliteApiDbError> {
    // Üç yetki düzeyi — salt okunur / okuma-yazma / yönetici (DDL).
    // DDL (`CREATE TABLE`) için `open_admin()` (`ConnectionMode.CmAdmin`) gerekir.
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

### Yetki düzeyleri {#capability-levels}

| Mod | SELECT yapabilir mi | INSERT / UPDATE / DELETE yapabilir mi | CREATE / DROP / ALTER yapabilir mi |
|-----|---------------------|---------------------------------------|------------------------------------|
| `ConnectionMode.CmRead` | Evet | — | — |
| `ConnectionMode.CmWrite` | Evet | Evet | — |
| `ConnectionMode.CmAdmin` | Evet | Evet | Evet |

`CmAdmin` yetkisi olmadan bir DDL işlemi (`CREATE TABLE`, `DROP TABLE`,
`CREATE INDEX`) denemek VDBE yürütmesinden önce
`SqliteApiDbError.DbAuthDenied` hatasıyla başarısız olur; `CmRead`
bağlantılarındaki yazma girişimleri ise herhangi bir satır mutasyonu
işlenmeden önce geri yazma (`publish_rows`) aşamasında
`SqliteApiDbError.DbReadonly` ile reddedilir.

## L7 — genel API {#l7-public-api}

```verum
public type Database is { conn: SqliteNativeConnection };

implement Database {
    public fn prepare(&self, sql: &Text) -> Result<PreparedStatement, SqliteApiDbError>;
    public fn execute(&mut self, sql: &Text) -> Result<(), SqliteApiDbError>;
    public fn query_first_row(&mut self, sql: &Text) -> Result<List<Register>, SqliteApiDbError>;
    public fn query_all(&mut self, sql: &Text) -> Result<List<List<Register>>, SqliteApiDbError>;

    // Afin işlem tutamacı — aşağıdaki Transaction bölümüne bakın.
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

    public fn close(self);                                        // afin tüketim
}
```

### Afin `Transaction` {#affine-transaction}

`SqliteTransaction`, `affine` olarak bildirilmiştir: **en fazla bir
tüketen kullanıma** izin verir. Bildirim, kapsamdan çıkmadan önce tüketimi
zorunlu kılmaz. Daha güçlü olan yerel tüketim yükümlülüğünü `linear` veya
`@must_consume` ifade eder; bu işlem tutamaçlarında ikisi de yoktur. Bkz.
[doğrusallık](/tr/docs/language/linearity).

Çağrı yapanlar, elle açılmış bir işlemi `commit_tx` veya `rollback_tx` ile
açıkça sonlandırmalı ve döndürülen hatayı işlemelidir. Bu bir API kullanım
gereksinimidir; `affine` bildiriminden çıkarılan bir garanti değildir.
Erken dönüş, panik veya iptal, sonlandırıcı çağrıyı atlayabilir. Bu
yollarda otomatik geri alma ve kaynak temizliği, her iki yürütme arka ucu
için de kanıtlanmış değildir. Bir belirtecin tüketilmesi de veritabanı
işleminin başarılı olduğunu kanıtlamaz: sonlandırıcı bir çağrı sahipliği
aldıktan sonra hata döndürebilir.

```verum
public type affine SqliteTransaction is {
    started_at_depth: Int,    // doğruluk kontrolü için işlem derinliği anlık görüntüsü
    kind: TxKind,             // Deferred / Immediate / Exclusive
};

public type TxKind is TkDeferred | TkImmediate | TkExclusive;
```

Derinlemesine savunma: `commit_tx` bağlantının işlem derinliğini (her
sunucu tarafı `ReadyForQuery` eşdeğeri tarafından yönetilen) denetler ve
bir kaydetme noktası askıda bırakılmışsa yürütülmeyi reddeder — işlem
durumunu bozmak yerine `DbMisuse(...)` hatasını yüzeye çıkarır.

### Kapsamlı işlemler {#scoped-transactions}

`Database.with_transaction(work)` açık bir bağlantının sahipliğini alır ve
onu sonuçla birlikte geri döndürür. Ertelenmiş (deferred) bir işlem
başlatır. `with_transaction_immediate(work)` ise anlık (immediate) bir
işlem başlatır. Zaten açık bir işlem varsa, çağrı yapan aynı bağlantıyı ve
bir `DbMisuse` hatasını alır. Önceden açık olan işlem etkin kalır.

`SqliteTransactionWork` protokolünü uygulayın, ilişkili `Output` türünü
bildirin ve
`run(self, session: SqliteTransactionSession) -> Result<Self.Output, SqliteApiDbError>`
yöntemini gerçekleştirin. Sonuç, sahip olunan veriyi veya çağrı yapan
tarafından sağlanan ve işlemden daha uzun yaşayan bir referansı
taşıyabilir.

`run` sırasında `session.execute(&sql)` özgün bağlantı üzerinde SQL
yürütür. `session.query_all(&sql)` sahip olunan satırları okur ve
`session.inspect(observer)` veritabanını `Result<(), SqliteApiDbError>`
döndüren eşzamanlı bir gözlemciye ödünç verir. Çevreleyen işlem, işlem
denetiminin sahibidir. `session.execute` üzerinden `BEGIN`, `COMMIT`,
`ROLLBACK`, `SAVEPOINT` veya `RELEASE` çalıştırmak `DbMisuse` döndürür.

Bir işlem oturumu, bağlantı geri döndürülmeden önce kapanır. Alıkonulan
bir oturum sonraki kullanımda `DbMisuse` döndürür. Bir `Ok` sonucu değişen
satırları işler (commit). Bir işleme hatası çağrı yapana döndürülür. Bir
`Err` sonucu satır değişikliklerini geri alır ve işlemden gelen hatayı
korur. `CREATE TABLE` gibi şema değişiklikleri, yerel bağlantının bellek
içi kataloğunda geri almadan sağ çıkar.

Bu geri çağırım bir tablo oluşturur ve bir ödeme yazar. Çağrı yapan,
işlenmiş `41` tutarını okumak için döndürülen bağlantıyı kullanır.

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

### Çevrimiçi yedekleme {#online-backup}

`backup_to_path_in_one_go` işlenmiş SQLite sayfalarını kopyalar, hedefi
kapatır ve tamamlanan dosyayı yeniden açar. Açık bir `Database` veya
kopyalama, sonlandırma, kapatma ya da yeniden açma aşamasından bir hata
döndürür.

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

Sınırlı bir kopya için `backup_init_to_path(&source, path)` hedefi açar.
`backup_init_into(&source, destination)` var olan yazılabilir bir
veritabanını kabul eder. Döndürülen afin `BackupSession` bu hedefin
sahibidir. Her `backup_step` çağrısına aynı kaynak bağlantıyı geçirin. Bir
yığın istemek için `from_n_pages(n)` kullanın. Sıfır hiçbir iş istemez ve
negatif bir değer kalan tüm sayfaları ister. `session.page_count()` ve
`session.remaining()` ilerlemeyi sayfa cinsinden bildirir.

Başarılı bir son adım hazırlanan sayfaları yazar, hedefi kaynak boyutuna
göre yeniden boyutlandırır, fiziksel boyutunu denetler ve hedefin
yapılandırılmış eşitleme ilkesini uygular. Bu işlemlerden sonra `BoDone`
döndürür. Bir G/Ç hatası `BoFailed` döndürür. `backup_finish` ve
`backup_abandon` her ikisi de sahip olunan hedefi çağrı yapana devreder.
Kesintiye uğramış bir oturum kısmi sayfalar içerebilir. Döndürülen hedef
kapanana kadar dosyası özel olarak kilitli kalır. `Database.close()`
bekleyen sayfaları diske yazar ve alttaki tutamacı serbest bırakır. Birim
değeri döndürür. Sonlandırma sırasındaki bir G/Ç hatası hedefi kısmen
yazılmış bırakabilir.

Dosya açma yardımcıları 4096 baytlık sayfalar kullanır. Kaynak, geri alma
günlüğü (rollback journaling) kullanmalıdır ve başlık sayfa boyutu
sayfalayıcıyla eşleşmelidir. Her veritabanı ve günlükleri için SQLite'ın
kullandığı aynı yol adını kullanın. Bir yığın, kaynak üzerinde paylaşılan
bir SQLite kilidi tutar. Yığınlar arasında değişen bir sayfa sayısı veya
SQLite başlığı değişiklik sayacı, dosyayı aynı boyutta tutan bir işleme
(commit) dahil olmak üzere kopyayı yeniden başlatır. Hedef, başlatmadan
son eşitlemeye kadar özel bir SQLite kilidi tutar. Çakışan bir kilit,
etkin bir kaynak işlemi veya kirli sayfalayıcı başlatmada `DbBusy`
döndürür.

İşlem, çökmeden sonra kalan günlükler de dahil olmak üzere bitişik
`-journal` veya `-wal` dosyasına sahip bir kaynağı veya hedefi reddeder.
Kopyalamadan önce SQLite ile kurtarmayı tamamlayın. Bir WAL kaynağı ve
bağlantının bellek içi kataloğunda veya satır deposunda tutulan SQL
değişiklikleri de `DbUnsupported` döndürür. Kaynağı ve hedefi aynı dosya
olan bir kopya `DbMisuse` döndürür.

### Bağlantı düzeyi kancaları {#connection-level-hooks}

Sekiz gözlem yüzeyi (`commit` / `rollback` / `update` / `pre_update` /
`authorizer` / `busy` / `progress` / `trace`),
`core.database.sqlite.native.l7_api` içindeki serbest işlevler
aracılığıyla (`set_commit_hook`, `set_rollback_hook`, `set_update_hook`,
`set_pre_update_hook`, `set_authorizer`, `set_busy_handler`,
`set_progress_handler`, `set_trace_hook`) bağlanır. Son abone kazanır.

```verum
mount core.database.sqlite.native.ext.hooks.{CommitHook, CommitDecision, CdAllow};
mount core.database.sqlite.native.l7_api.set_commit_hook;

implement CommitHook for MyAuditLog {
    fn on_commit(&mut self) -> CommitDecision { /* ... */ CdAllow }
}

set_commit_hook(&mut db, Heap.new(MyAuditLog.default()));
```

`commit_hook`, bağlantı COMMIT işlemini sonlandırmadan *önce* tetiklenir;
`CdAbort(msg)` bunu zorunlu bir ROLLBACK'e dönüştürür. Update-hook, L4
VDBE Insert / Update / Delete işlem kodlarından tetiklenir — mutasyon
günlüğü her program çalıştırması için yakalanır ve L6 geri yazma köprüsü
tarafından yeniden oynatılır; böylece aboneler işlenen her satır mutasyonu
için `(op, schema, table, rowid)` demetlerini görür.

### Tür güvenli PRAGMA yüzeyi {#typed-pragma-surface}

Ham `db.execute("PRAGMA cache_size = 1000")` çalışır ancak tür güvenliğini
kaybeder — yanlış yazılmış adlar (`cach_size`) SQLite C'de sessizce hiçbir
işlem yapmaz. Tür güvenli yüzey `PragmaKind` numaralandırmasını kullanır;
bu sayede yazım hataları *derleme hatası* olur:

```verum
mount core.database.sqlite.native.l7_api.{pragma_get_int, pragma_set_int};
mount core.database.sqlite.native.pragmas.registry.{PCacheSize, PJournalMode};

let n = pragma_get_int(&mut db, PCacheSize)?;        // -> Int64
pragma_set_int(&mut db, PCacheSize, 4000)?;
```

Genel yüzey (`pragma_get` / `pragma_set`), değeri soyut olarak tutması
gereken çağrı yapanlar (CLI sürücüsü, REPL, denetim günlüğü yeniden
oynatma) için
`PragmaValue { PvNull | PvInt(Int64) | PvText(Text) | PvBool(Bool) }`
döndürür / kabul eder.

`pragmas.dispatch.execute` ayrıca bellek içi bir `PragmaConfig` de kabul
eder. Adları büyük/küçük harf duyarsız olarak çözümler ve atanmış bir
yazmaç ya da parantez içi bir argüman kabul eder. `pragma_list`'i okumak,
arama için kullanılan aynı katalogdaki adları döndürür. Geçersiz değerler
`PrError` döndürür ve önceki ayarı korur. Örneğin `page_size`, 512'den
65536'ya kadar olan ikinin kuvvetlerini kabul eder. `integrity_check`
dahil olmak üzere sayfa veya şema verisi gerektiren işlemler bu giriş
noktasında `PrError` döndürür.

### Artımlı BLOB G/Ç {#incremental-blob-i-o}

Bir rowid tablosundaki BLOB veya TEXT hücresi üzerinde bir tutamaç açın.
Okumalar istenen bayt aralığını kopyalar. Yazmalar depolama türünü ve
özgün bayt uzunluğunu korur. Geçersiz UTF-8 üretecek bir TEXT yazması
`DbDataTypeMismatch` döndürür ve hücreyi bozulmadan bırakır.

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

`blob_bytes`, açılışta kaydedilen boyutu döndürür. Boş bir işlem tutamacı,
konumu ve yazma iznini denetler. Başarısız bir `blob_reopen` tutamacı
geçersiz kılar. Yerel satır deposu satırları konuma göre tanımlar; bu
nedenle tablodaki satırları silmeden veya yeniden sıralamadan önce
tutamaçları kapatın.

### Derlenmiş deyim kimliklerini önbellekleme {#caching-compiled-statement-ids}

`core.database.sqlite.native.stmt_cache.cache` modülü, derlenmiş deyimlere
tamsayı kimlikler atayan çağrı yapanlar için `StatementCache<P>` sağlar.
Kardeş `policy` modülünden `cache_new(capacity, lru())`, `lfu()` veya
`fifo()` ile bir tane oluşturun. Önbellek sağlanan ilkenin sahibidir.
Çalışma zamanında bir ilke seçmek için canlı bir `&dyn EvictionPolicy` ile
`borrow_policy(policy)` geçirin.

`insert` ve `lookup`, SQL metni ve nanosaniye cinsinden tekdüze
(monotonic) bir zaman damgası alır. Bir isabet girdinin zaman damgasını ve
yeniden kullanım sayısını günceller. Eşdeğer bir anahtar eklemek program
kimliğini değiştirir ve bir yeniden kullanım kaydeder. LRU en eski zaman
damgasına sahip girdiyi çıkarır. LFU en az kullanılan girdiyi çıkarır ve
eşitlikleri zaman damgasıyla bozar. FIFO ekleme sırasına göre seçim yapar.
Özel bir ilke her aday üzerinde `evictable()`, `use_count()` ve
`last_used_ns()` değerlerini inceleyebilir. Dolu bir önbellek, ilke
çıkarma işlemini reddederse veya sabitlenmiş ya da aralık dışı bir girdi
seçerse `CeNoSpace` döndürür.

`pin` bir girdiyi çıkarmalara ve `clear_unpinned()` çağrılarına karşı
korur. `stats_snapshot()` isabetleri, ıskalamaları, çıkarmaları,
sabitlenmiş sayıyı ve kapasiteyi bildirir.
`CacheKey.positional_parameter_count()` ve `named_parameter_count()`,
anonim yer tutucu oluşumlarını ve farklı adlandırılmış parametreleri
bildirir.

### FTS5 kayıtlarını okuma {#reading-fts5-postings}

`core.database.sqlite.native.fts5.index` modülü, oluşumları
`InvertedIndex.add_posting(term, posting(rowid, column, position))`
aracılığıyla kabul eder. `flush()` geçerli terim sözlüğünü bir L0
segmentine taşır. Ardından gelen `lookup(&term)` çağrısı her segmentteki
ve canlı tampondaki eşleşen oluşumları artan satır kimliği, sütun ve
belirteç konumu sırasıyla birleştirir. `PostingList.get(index)` bu üç
koordinata sahip isteğe bağlı bir oluşum döndürür. `term_frequency()`
oluşumları sayar ve `unique_rowids()` farklı işaretli satır kimliklerini
sayar.

Kardeş modüller bellek içi FTS5 boru hattını tamamlar: `fts5.tokenizer`
modülü `simple`, `unicode61`, `porter` ve `trigram` belirteçleştiricilerini
sağlar; `fts5.query.{ast, parser, executor, ranker}` boole (`AND`/`OR`/`NOT`),
tırnaklı ifade ve `NEAR` sorgularını ayrıştırır, bunları bir `InvertedIndex`
üzerinde yürütür ve eşleşen satırları BM25 ile sıralar (`bm25_default()`,
`k1 = 1.2`, `b = 0.75` kullanır); `fts5.merger`, `L0`–`L3` düzeyleri
boyunca LSM sıkıştırma kararlarını hesaplar; `fts5.helpers` ise `highlight`
ve `snippet` metin biçimlendirmesini sağlar.

### Spindle bağdaştırıcı cephesi {#spindle-adapter-façade}

`core.database.sqlite.SqliteConnection`, açık işlem tutamaçlarını,
çevrimiçi yedeklemeyi (`backup_init` / `backup_step` / `backup_finish` /
`backup_to_path`), kancaları ve PRAGMA'ları
`core.database.common.error.DbError` türüne uyarlar. Bağdaştırıcı üzerinde
`begin_tx`, `commit_tx` ve `rollback_tx` kullanın; kapsamlı işlem çalışması
ve artımlı BLOB (`blob_*`) işlemleri için doğrudan
`core.database.sqlite.native.l7_api.Database` kullanın.

### Bağlantı havuzları ve serbest bırakma {#connection-pools-and-release}

`SqlitePool`, `PgPool` ve `MysqlPool` kendi bağdaştırıcı
yapılandırmalarının sahibidir. `launch` sınırları doğrular ve
yapılandırılan en az sayıda bağlantıyı açar. Sıfır asgari değeri ilk
bağlantı girişimini `acquire` çağrısına kadar erteler. Bir bağdaştırıcı
açılış hatası döndürdüğünde havuz bunu çağrı yapana iletir. Özel bir
`ConnectionPool<C>` eşzamanlı bir fabrika alır.

Başarılı bir `acquire` çağrısı, yeni bir çıkış kimliğine sahip afin bir
`PooledConnection<C>` döndürür. Bağlantısı ve arenası birlikte taşınır.
Sağlıklı bir çıkışı geri vermek, `conn_mut()` üzerinden yapılan
değişiklikler de dahil olmak üzere aynı bağlantıyı yeniden kullanım için
kullanılabilir hale getirir.

Her iki serbest bırakma yöntemi de çıkışı tüketir. Hatalar dahil her dönüş
yolunda kararını seçin.

| Çağrı | Havuz kilidi alındıktan sonraki davranış | Sınırlar |
|---|---|---|
| `release_healthy()` | Bağlantı arenasını sıfırlar, bağlantıyı ve arenayı yeniden sıraya koyar, çıkış sayacını azaltır, ardından bir bekleyeni bilgilendirir. | Sağlıklı kararını çağrı yapan verir; bu çağrı bir sağlık denetimi gerçekleştirmez. |
| `release_discard(reason)` | Arenayı yok eder, bağlantı değerinden vazgeçer, çıkış sayacını azaltır, ardından bir bekleyeni bilgilendirir. | Açık bir satıcı kapatma çağrısı yoktur; değeri atmak alttaki kaynaklarının kapatıldığını kanıtlamaz. |

Her iki yöntem de `()` döndürür. Zehirlenmiş bir kilit kuyruğun ve
sayaçların güncellenmesini engeller. Kapsam çıkışı, panik ve iptal bir
çıkışı askıda bırakabilir. `drain` çağrısından önce yeni edinimleri
durdurun. Son tarihe kadar bekleyen çıkışları bekler ve boşta olan
bağlantıların arenalarını yok eder. Satıcı bağlantı temizliği bağlantı
türüne bağlıdır.

`pool.stats()` bir `PoolStatsSnapshot` döndürür. `idle` alanı park edilmiş
bağlantıları sayar. `in_use` teslim edilmiş bağlantıları ve fabrikası hala
bağlantı açmakta olan rezervasyonları sayar. `total` bunların toplamıdır.
`total_acquired` başarılı çıkışları, `total_timeouts` edinim zaman
aşımlarını ve `total_errors` başarısız fabrika çağrılarını sayar. Her
sağlıklı serbest bırakma `total_arena_resets` sayacını artırır.
Zehirlenmiş bir havuz kilidi, yedi alanın tümü sıfıra ayarlanmış bir anlık
görüntü üretir.
[Bağlantı havuzu](https://github.com/verum-lang/verum/blob/main/core/database/common/pool_impl.vr)

`core.database.common.pool.PoolHandle<C>`, ayrı bir afin protokol
temsilidir. Bir kurucu ve erişimciler sağlar ancak `release`,
`with_connection` veya `Drop` uygulaması yoktur. Bu eşzamanlı havuzlar
tarafından döndürülen somut tutamaç değildir.

Eşzamansız PostgreSQL ve MySQL havuzları farklı afin korumalar kullanır:
`AsyncPgPoolGuard` ve `AsyncMysqlPoolGuard`. Açık `release().await`
yöntemleri bir kanal göndermeyi dener; bildirilen `Drop` gövdeleri ise
engellemeyen bir `try_send` dener. Her ikisi de gönderme sonucunu atar ve
hiçbiri bir sağlık veya atma kararı kabul etmez. Bu uygulamalar, özellikle
panik veya iptal durumunda yorumlayıcı ve yerel yürütme arasında başarılı
dönüşü veya doğru yıkıcı zamanlamasını garanti etmez. Kaynak düzeyi
davranış için `core/database/common/pool_impl.vr`,
`core/database/postgres/async_pool.vr` ve
`core/database/mysql/async_pool.vr` dosyalarındaki serbest bırakma
yollarına bakın.

### COPY aktarımlarını gözlemleme {#observing-copy-transfers}

PostgreSQL COPY ve MySQL toplu aktarım yazıcıları bir
`CopyMetricsSnapshot` sunar. `chunks_sent()` ve `bytes_sent()` yöntemleri
başarılı yazmaları sayar. `cancellations()` iptal olaylarını bildirir.
`last_write_us()`, başlangıçta sıfır olmak üzere Unix döneminden bu yana
mikrosaniye cinsinden son yazma zamanını döndürür.

`CopyMetrics.clone()` canlı sayaçları paylaşır. Bir anlık görüntü
kopyalanmış sayıları tutar ve aktarım devam ederken değerlerini korur.
Eşzamanlı yazmalar sırasında her sayaç bağımsız olarak örneklenir.
`microseconds_since_last_write()` ilk yazmadan önce `-1` döndürür ve duvar
saati geri gittiyse geçen süreyi sıfıra sabitler.

### Bir veritabanı işlemini yeniden deneme {#retrying-a-database-operation}

Güvenle yeniden çalıştırılabilen bir işlem için
`run_with_retry_sync(policy, body)` kullanın. Gövde `Result<R, DbError>`
döndürür. Çalıştırıcı ilk başarıyı veya `DbError.is_retryable()` false
olduğunda ya da deneme bütçesi tükendiğinde özgün hatayı döndürür.
`RetryPolicy.default()` ilki dahil beş denemeye, `aggressive()` on
denemeye izin verir ve `disabled()` gövdeyi bir kez çalıştırır.
[Yeniden deneme ilkesi](https://github.com/verum-lang/verum/blob/main/core/database/common/retry.vr)

Her yeniden deneme, sıfır ile geçerli üstel tavan arasında bir gecikme
çeker. `policy.with_seed(seed)` her çalıştırmada aynı gecikmeleri yeniden
üretir. Sıfır tohumu varsayılan diziyi seçer. Eşzamanlı çalıştırıcı
sonraki denemeden önce bekler. Eşzamansız `run_with_retry` aynı gövdeyi
kabul eder ve zamanlayıcıyı `await` eder. `run_with_retry_inspect_sync` ve
`run_with_retry_inspect` varyantları, her yeniden denemeden önce başarısız
deneme numarası (birden başlayarak), hata mesajı ve milisaniye cinsinden
seçilen gecikme ile bir gözlemciyi çağırır.
[Yeniden deneme çalıştırıcıları](https://github.com/verum-lang/verum/blob/main/core/database/common/retry_run.vr)

### Uyarlanabilir havuz boyutlandırma {#adaptive-pool-sizing}

`VegasSizerState.new(AdaptiveSizerConfig.default(cpu_count))`, en az bir
olmak üzere CPU başına bir bağlantı ile başlar. Varsayılan tavan,
`Int.MAX` ile sınırlandırılmış olarak başlangıç boyutunun iki katıdır.
Edinim gecikmelerini milisaniye cinsinden `record_acquire_latency`
işlevine besleyin. Pozitif bir gecikme gözlemledikten sonra `tick()`
yumuşatılmış gecikmeyi kaydedilen en düşük gecikmeyle karşılaştırır. 3
ms'nin altındaki bir fark öneriyi bir artırır ve 6 ms'nin üzerindeki bir
fark bir azaltır. 3 ila 6 ms arasındaki değerler geçerli boyutu korur.
`resize_count()` önerilen boyuttaki değişiklikleri sayar.
[Boyutlandırma yapılandırması](https://github.com/verum-lang/verum/blob/main/core/database/common/pool.vr)
·
[Havuz denetleyicisi](https://github.com/verum-lang/verum/blob/main/core/database/common/pool_supervisor.vr)

### İyileştirme yüklemlerini SQL CHECK ifadelerine derleme {#compiling-refinement-predicates-to-sql-check}

`core.database.common.check_codegen`, PostgreSQL, MySQL ve SQLite genelinde derinlemesine savunma amaçlı DDL için yapılandırılmış Verum iyileştirme yüklemlerini (`RefinementPredicate`) lehçeye özgü SQL `CHECK` yan tümce gövdelerine çevirir.

Yüklemleri özlü kurucularla (`int_range`, `int_min`, `int_max`, `positive`, `non_negative`, `len_min`, `len_max`, `len_range`, `not_empty`, `regex`, `one_of_int`, `one_of_text`, `or_null`, `all`, `any`, `not_`) oluşturun ve `to_check_sql(&pred, &col, adapter)` veya `to_check_sql_for_column(&pred, &col, nullable, adapter)` ile SQL'e dönüştürün:

- **Normalleştirme**: aşikar yüklemler (`RpTrue`, boş `all([])` veya `or_null(RpTrue)`), çağıranların boş `CHECK ()` yan tümcelerini atlaması için `Maybe.None` döndürür; ters çevrilmiş aralıklar (`lo > hi`) ve boş `one_of_*` kümeleri `FALSE` değerine indirgenir; dejenere `int_range(v, v)` ifadesi `= v` biçimine daraltılır.
- **Null olabilirlik**: `to_check_sql_for_column`, `nullable` değeri `false` olduğunda dıştaki `or_null(...)` sarmalayıcısını kaldırır; böylece null olamayan sütunlar gereksiz `IS NULL OR (...)` dalları üretmez.
- **Lehçe kuralları**: PostgreSQL ve SQLite sütun tanımlayıcılarını çift tırnakla (`"col"`), MySQL ise ters tırnakla (`` `col` ``) alıntılar; uzunluk işlevleri PostgreSQL'de `char_length`, MySQL'de `CHAR_LENGTH` ve SQLite'ta `length` olarak dönüştürülür; düzenli ifade yüklemleri PostgreSQL'de `~`, MySQL'de (dize değişmezleri için ters eğik çizgileri çiftleyerek) ve SQLite'ta `REGEXP` üretir.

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

[CHECK kod üretimi](https://github.com/verum-lang/verum/blob/main/core/database/common/check_codegen.vr)

### Yetki türlendirilmiş havuz tutamaçları {#capability-typed-pool-handles}

`Database<P, C>`, `P` türünde paylaşılan bir havuz tutar. `C` işaretçisi,
bir işleyicinin çağırabileceği bağdaştırıcı yöntemlerini seçer.
Bağdaştırıcı, çıkış için alttaki havuzu ödünç alır. Uygulamalar işaretçiyi
`capability_name()` üzerinden, çalışma zamanı bayraklarını ise
`capabilities().has(flag)` üzerinden inceleyebilir.

Sonuç sırasına göre her satırı okumak için
`SqliteConnection.query_all(&sql)` kullanın. `query_first(&sql)` ilk
satırdan sonra durur ve sorgu hiç satır üretmediğinde boş bir liste
döndürür. Her iki yöntem de paylaşılan bir bağlantı referansı kabul eder.
SELECT sonuçlarını ve katalog PRAGMA'larını okurlar. Herhangi bir sorgu
yöntemi üzerinden gönderilen bir yazma SQLSTATE `25006` döndürür.
Değişiklikler için `SqliteConnection.execute` kullanın.

Bir `Database<SqlitePool, C>` kullanırken işlem protokollerini
`core.database.sqlite` içinden bağlayın (`mount`). `C` işaretçisi
tutamacın hangi işlemleri çağırabileceğini belirler.

| Protokol | Gereken yetki | İşlemler |
| --- | --- | --- |
| `SqliteReadDatabase` | `CanRead` | `query_rows`, `query_first` |
| `SqliteWriteDatabase` | `CanWrite` | `execute_simple` |
| `SqliteSchemaDatabase` | `CanDdl` | `execute_ddl` |
| `SqliteTransactions` | `CanTx` | `begin`, `begin_immediate`, `begin_exclusive` |
| `SqliteRawDatabase` | `CanUnsafe` | `execute_raw_unsafe` |
| `SqlitePoolMetrics` | `Capability` | `pool_stats` |

Sıfır satırlı başarılı bir sorgu `query_rows` çağrısından boş bir liste ve
`query_first` çağrısından `Maybe.None` döndürür. Her işlem, `commit()`
veya `rollback()` `SqliteTxScope<SqlitePool>` değerini tüketene kadar bir
havuz çıkışı tutar. Anonim bir bellek içi SQLite veritabanı tek bir
bağlantıya aittir. En fazla bir bağlantıya sahip bir havuz, sağlıklı
serbest bırakmalar arasında tablolarını korur. Bu bağlantıyı atmak, bir
sonraki çıkışın yeni bir veritabanı açmasına neden olur.
[SQLite bağlantısı](https://github.com/verum-lang/verum/blob/main/core/database/sqlite/connection.vr)
·
[Havuzlu SQLite işlemleri](https://github.com/verum-lang/verum/blob/main/core/database/sqlite/typed_database.vr)

Bir yönetici tutamacı okuma/yazma/işlem veya salt okunur erişime
daraltılabilir. Ayrıca COPY yetkisini açıkça devredebilir. Ortaya çıkan
`DbCopy` tutamacı READ, WRITE ve COPY taşır. `DbRead` düzeyine
daraltılabilir. Bir PostgreSQL bildirim tutamacı READ ve NOTIFY taşır.
`notify_database_from_pool` kullanarak bir havuzdan bir tane oluşturun.
Veritabanı sunucusu, bir yöntem tarafından gönderilen SQL metni için
kimliği doğrulanmış rolün ayrıcalıklarını uygular.
[Veritabanı tutamacı](https://github.com/verum-lang/verum/blob/main/core/database/common/db_handle.vr)
·
[Yetki işaretçileri](https://github.com/verum-lang/verum/blob/main/core/database/common/capability.vr)

### Katalog anlık görüntüleri {#catalog-snapshots}

PostgreSQL ve MySQL, her bağdaştırıcının `introspect` modülünde
`introspect_schema(conn, schema)` işlevini sunar. Sonuç bir
`core.database.common.schema.SchemaSnapshot` değeridir. Yakalanan
varsayılan şemada bir tabloyu aramak için `snapshot.table("", name)`
kullanın veya bir şema adını açıkça geçirin.
`schema_diff.diff(before, after)` sıralı bir değişiklik listesi döndürür
ve her iki girdi anlık görüntüsünü de çağrı yapan için kullanılabilir
tutar.

Bileşik yabancı anahtarlar, her yerel sütunu karşılık gelen başvurulan
sütunla eşleştirilmiş olarak tutar. PostgreSQL bağdaştırıcısı, yabancı
anahtarın başvurulan sütunları benzersiz dizinden farklı bir sırada
adlandırdığı durumlar da dahil olmak üzere bu çiftleri kısıtlama sırasına
göre okur.

SQLite, `core.database.sqlite.introspect` içinde `introspect(&conn)`
(`&SqliteConnection` ödünç alarak) işlevini sunar. Motor sürümünü `sqlite_version()` üzerinden okur ve
katalog alanlarının depolama sınıfını ve konumunu denetler. Eksik bir
sürüm, bozuk bir satır veya sütun üst verisi olmayan bilinen bir tablo
veritabanı hatası döndürür. Yerel SQL motoru katalog PRAGMA'ları için
satır üretiminden yoksundur; bu nedenle eksiksiz bir canlı SQLite şema
anlık görüntüsü kullanılamaz.

### Göç günlüğü girdileri {#migration-journal-entries}

`core.database.common.migrations.store` içindeki satıcıdan bağımsız
`MigrationStore` protokolü, `upsert_entry(entry)` ve
`execute_step(sql, entry)` çağrılarına geçirilen `JournalEntry` değerinin
sahipliğini alır. Bir bağdaştırıcı, çağrı tamamlandıktan sonra satırı
günlüğünde tutabilir. `execute_step` işlevine geçirilen deyim paylaşılan
bir `&Text` değeridir. Çalıştırıcı bunu hem ileri hem de geri alma
adımları için göç planından ödünç alır.

Şema değişiklikleri geri almadan sağ çıktığı için yerel SQLite
bağdaştırıcısı, işlemsel (transactional) bir adımı çalıştırmadan önce
`migration_atomicity_unavailable` hatasını bildirir. `transactional`
değeri `false` olarak ayarlandığında, SQL'i yürütür ve ardından günlük
girdisini yazar. Bir SQL hatası `migration_sql` kodunu ve alttaki SQLite
tanı bilgisini taşır.

### Postgres + MySQL eşdeğerlik yüzeyi {#postgres-mysql-parity-surface}

Aynı mimari kalıplar diğer arka uçlara da uzanır:

| Yetenek | SQLite | Postgres | MySQL |
|---|---|---|---|
| Afin İşlem | `SqliteTransaction` | `PgTransaction` | `MysqlTransaction` |
| Sorgu iptali | `(sqlite3_interrupt)` | `cancel_running_query` | `cancel_running_query` / `cancel_session` (`AsyncMysqlConnection`) |
| LISTEN/NOTIFY / çoğaltma akışı | `(eşdeğeri yok)` | `listen` / `notify` / `take_notifications` | Binlog akışı (`BinlogConfig`, `connect_binlog_async`) |
| Toplu veri alma | `(işlem yığını)` | `copy_in_text_lines` / `copy_out_bytes` | `load_data_local_async` / `LoadDataCsvConfig` |
| Hazırlanmış deyimler | `prepare` | genişletilmiş protokol | `prepare` / `execute_prepared` |
| Çevrimiçi yedekleme | `backup_*` | `(pg_basebackup — sunucu tarafı)` | `(mysqldump — sunucu tarafı)` |
| Kancalar | commit / rollback / update | `(mantıksal çoğaltma — sunucu)` | `(binlog — sunucu)` |
| Tür güvenli Pragma | `pragma_*` | `(eşdeğeri yok)` | `(eşdeğeri yok)` |
| BLOB G/Ç | `blob_*` | bytea değerleri (büyük nesneler kullanılamaz) | sunucu BLOB'u |

### `SqliteApiDbError` — SQLSTATE tarzı etiketli toplam türü {#sqliteapidberror-sqlstate-style-tagged-sum}

Bu modülün altında iki farklı hata türü yaşar ve aradaki fark bir `match`
ifadesinde önem taşır. Bu hata türü loom'undur,
`core.database.sqlite.native.l7_api` içindedir ve adı
**`SqliteApiDbError`** şeklindedir. ÇAPRAZ BAĞDAŞTIRICI `DbError`
(`core/database/common/error.vr`) tamamen farklı bir toplam türüdür —
`ConnectionFailed`, `QueryFailed`, `DecodeFailed`, `EncodeFailed`,
`TimedOut`, `Cancelled`, `RefinementViolated`, `PoolFailure`,
`AuthFailed`, `Adapter` — ve bir Postgres ya da MySQL bağdaştırıcısının
yükselttiği tür budur.

Bağdaştırıcılar, beş büyük ASCII harfi veya rakamı kabul eden
`SqlState.parse` işlevinden alınan bir `SqlState` ile
`DbError.QueryFailed` oluşturabilir. `state.code()` doğrulanmış metni
ödünç alır. Satıcıya özgü bir hata için
`AdapterSpecific.new(adapter, code, message, retryable)` bağdaştırıcının
kendi kodunu ve tanı mesajını kaydeder. `code()` ve `message()`
erişimcileri bu değerleri ödünç alır. Satıcı mesajları sunucu ayrıntıları
içerebilir.

SQLite bağdaştırıcısı `IOERR` ve `CANTOPEN` için yerel mesajı korur. Her
ikisi de yeniden denenemez bir `DbError.Adapter` üretir. Kilit çekişmesi
(`BUSY` veya `LOCKED`) yeniden denemeye izin verir. Kesintiye uğratılmış
bir deyim `DbError.Cancelled` üretir ve bir kısıtlama hatası SQLSTATE
`23000` taşır.

Hizmetler yeniden deneme kararları için `DbError.is_retryable()` ve
yapılandırılmış kısıtlama hataları için `as_constraint_violation()`
yöntemlerini kullanabilir. Döndürülen ihlal `kind()` ve `detected_at()`
ile isteğe bağlı `column()` ve `predicate()` sunar. İstemci tarafı bir
iyileştirme (refinement) kendi sütununu ve yüklemini sağlar. Sunucu tarafı
bir ihlal türünü SQLSTATE'ten türetir ve `predicate()` içinde tırnak içine
alınmış bir kısıtlama adı sağlayabilir.

```verum
public type SqliteApiDbError is
      DbOk
    | DbGeneric(Text)
    | DbBusy                       // kilit çekişmesi; yeniden dene
    | DbLocked                     // kilit başka bir işlem tarafından tutuluyor
    | DbOutOfMemory
    | DbReadonly                   // salt okunur bağlantıda yazma girişimi
    | DbInterrupted                // kullanıcı iptali
    | DbIoError(Text)              // alttaki VFS hatası
    | DbCorrupt(Text)              // sayfa sağlama toplamı / biçim ihlali
    | DbFull                       // disk dolu
    | DbCannotOpen(Text)
    | DbConstraint(Text)           // PK, UNIQUE, CHECK, FK
    | DbDataTypeMismatch
    | DbMisuse(Text)               // API sözleşme ihlali (çağrılabilir hata)
    | DbAuthDenied
    | DbBindRange(Int)             // parametre dizini aralık dışında
    | DbNotADatabase
    | DbCompileError(CompileError) // ayrıştırıcı / çözümleyici / planlayıcı
    | DbConnectionError(ConnectionError)
    | DbStmtError(StmtError)
    | DbUnsupported(Text);         // desteklenmeyen SQL özelliği
```

L6 hatalarından `SqliteApiDbError` türüne eşleme `db_error_from_conn`
içinde yapılır — L6'nın `ConnectionError.NotWritable` hatası `DbReadonly`,
`NotAdmin` hatası `DbAuthDenied` olur ve bu şekilde devam eder. Daha alt
düzey VDBE yürütme hataları `DbStmtError` altında sarmalanır.

### `DbError` türünü HTTP yanıtlarına eşleme (Weft) {#dberror-into-response}

`core.database.common.into_response`, HTTP işleyicilerinin ham SQL metnini, satıcı kodlarını veya sunucu içi ayrıntıları açığa çıkarmadan tutarlı ve dışa açık güvenli yanıtlar döndürebilmesi için `DbError` üzerinde `core.net.weft.error.IntoResponse` protokolünü uygular. Hem istemci tarafı iyileştirmelerinden (`RefinementViolated`) hem de sunucu SQLSTATE `22xxx`/`23xxx` kodlarından gelen kısıtlama ihlalleri genel kategori tablosuna göre önceliklidir:

| `DbError` sınıflandırması | HTTP durumu | Yanıt gövdesi |
|---|---|---|
| `CkUnique` / `CkForeignKey` / `CkRestrictViolation` | `409 Conflict` | `"conflict"` / `"foreign key violation"` / `"restrict violation"` |
| `CkCheck` / `CkNotNull` / `CkDataException` | `422 Unprocessable Entity` | `"validation failed"` / `"missing required field"` / `"value out of range"` |
| `EcTransient` (`TimedOut`, `ConnectionFailed`, `PoolFailure`, yeniden denenebilir `QueryFailed` / `Adapter`) | `503 Service Unavailable` | `"service temporarily unavailable"` |
| `EcSecurity` (`AuthFailed`) | `403 Forbidden` | `"access denied"` |
| `EcUpstream` (`DecodeFailed`, yeniden denenemez `QueryFailed` / `Adapter`) | `502 Bad Gateway` | `"upstream error"` |
| `EcPermanent` | `500 Internal Server Error` | `"internal error"` |
| `EcClient` (`Cancelled`, `EncodeFailed`, `CkOther`) | `400 Bad Request` | Dışa açık güvenli `DbError.message()` özeti |

`DbError` değerlerini genel `IntoResponse` sınırları üzerinden dönüştürürken `core.net.weft.error.IntoResponse` ile birlikte `core.database.common.into_response.*` modülünü bağlayın (`mount`). [HTTP yanıt köprüsü](https://github.com/verum-lang/verum/blob/main/core/database/common/into_response.vr)

## L0 — sanal dosya sistemi {#l0-virtual-filesystem}

`VfsProtocol` protokolü depolamayı soyutlar; üretim ve test kodları bu
yüzeyle tekdüze bir şekilde konuşur.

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

Her sağlayıcı kendi ilişkili `File` türünü bildirir. Paylaşılan
`OpenFlags`, `SyncFlags`, `DeviceFlags`, `Timestamp` ve `ShmLockFlags`
kayıtları, sağlayıcıların istekleri okuyabilmesi ve yetenekleri
bildirebilmesi için alanlarını dışa açar. `VfsError`, çağrı yapanların
depolama hatalarını işleyebilmesi için `kind` ve `message` sunar.
`flags_default`, `flags_rwc`, `flags_ro`, `sync_default`, `sync_full` ve
`device_flags_default` karşılık gelen başlangıç değerlerini sağlar.

| Arka uç | Amaç |
|---------|------|
| `MemDbVfs` | `:memory:` veritabanları ve DST çalıştırmaları için saf bellek içi |
| `MockVfs` | Determinizm testleri için hata enjeksiyonu — `inject_crash_after_fsync(n)`, `inject_partial_write(offset, bytes)`, `set_disk_full_after(cap_bytes)`, `power_cycle()`, `num_blobs()` |
| `PosixVfs` | Linux / macOS arka ucu (`@cfg(any(target_os = "linux", target_os = "macos"))`); `open` + `pread` + `pwrite` + `fsync` + POSIX danışma kilitlemesi |
| `Win32Vfs` | Windows arka ucu (`l0_vfs/win32_vfs.vr` içinde `@cfg(target_os = "windows")`); `file_vfs.{FileVfs, DatabaseFile}` öğelerini yeniden dışa aktaran eşzamanlı Windows dosya tutamacı VFS'i |

### Beş durumlu SQLite kilitlemesi {#five-state-sqlite-locking}

SQLite'ın dosya düzeyi kilitleme durum makinesi
`core.database.sqlite.native.l0_vfs.locking` adresinde modellenmiştir:

```mermaid
stateDiagram-v2
    [*] --> Unlocked
    Unlocked --> Shared: acquire_shared (okuma)
    Shared --> Reserved: acquire_reserved (yazma niyeti)
    Reserved --> Pending: acquire_pending (özel kilit bekleme)
    Pending --> Exclusive: acquire_exclusive
    Shared --> [*]: release_all
    Reserved --> [*]: release_all
    Pending --> [*]: release_all
    Exclusive --> [*]: release_all
```

`PENDING_BYTE`, `RESERVED_BYTE`, `SHARED_FIRST`, `SHARED_SIZE` değerleri
SQLite dosya biçimi belirtimindeki bayt konumu sabitleriyle eşleşir;
böylece disk üzerindeki düzen C-SQLite ile gidiş-dönüş uyumlu olur.

## L1 — sayfalayıcı (aktör) {#l1-pager-actor}

Sayfalayıcı, sayfa önbelleğinin ve WAL / geri alma günlüğünün sahibidir.
Denetlenen bir aktör olarak çalışır — her okuma / yazma / `begin_tx` /
`commit` işlemi türlendirilmiş bir posta kutusundan geçer, bu da şu anlama
gelir:

- Eşzamanlı okuyucular engelleme olmadan WAL aracılığıyla bir anlık
  görüntüyü paylaşır.
- Bozuk bir istek aktörü asla paniğe sokmaz — mutasyon işlenmeden önce
  değişmez denetimleri çalışır.
- Denetim noktası alma (checkpointing) kendi kardeş aktöründe çalışır;
  geri basınç genel bir muteks üzerinden değil, aktörün posta kutusu
  boyutu üzerinden iletilir.

## L2 — kayıt katmanı {#l2-record-layer}

SQLite'ın "tür yakınlığı" (type affinity) zorlama kurallarına (`TEXT`,
`NUMERIC`, `INTEGER`, `REAL`, `BLOB`) sahip varint kodlu kayıtlar.
Harmanlama (collation), `Collation` kayıt yapısı (`CollationKind`,
`UserCollationFn` ve `CollationRegistry`) aracılığıyla takılabilir
yapıdadır; `BINARY`, `NOCASE` ve `RTRIM` ağaç içinde yer alır.

## L4 — VDBE {#l4-vdbe}

VDBE bir yazmaç-SSA bayt kodu sanal makinesidir — SQLite'ın C
uygulamasının kullandığı soyut makinenin aynısı. L5 tarafından derlenen
programlar L4 üzerinde `PreparedStatement.step()` aracılığıyla çalışır ve
aşağıdakilerden birini döndürür:

```verum
public type StepResult is
    | Done                              // deyim tamamlandı
    | Row(reg_start: Int, n_cols: Int)  // satır başlangıcı + sütun sayısı; okumak için column(i) çağırın
    | Yield                             // eşyordam verimi (özyinelemeli CTE, tetikleyiciler)
    | ExecError(code: Int, msg: Text);  // genişletilmiş SQLite hata kodu + mesaj
```

İsteğe bağlı SSA ardışık düzeni bir yazmaç programını
`lift_vdbe_to_ssa(&program)` ile yükseltir. `Result<SsaProgram, Text>`
döndürür. Başarılı bir program optimize edilebilir veya
`lower_ssa_to_vdbe` işlevine geçirilebilir. Bir dalda veya döngüde, bir
yazmaç okuması bloğa gerçekten giren kenardan gelen değeri kullanır. İlk
yazmasından önce yapılan bir yazmaç okuması `VdbeState` içindeki başlangıç
değerini kullanır. Yeni durumlar yazmaçları SQL `NULL` değerine
ilklendirir ve `set_reg` yürütmeden önce açık bir girdi sağlayabilir.
Yükseltme işlemi, konumsal bir parametre bağlama gibi desteklenmeyen bir
işlemle karşılaştığında yönerge adresiyle birlikte bir hata döndürür.

### Yerleşik SQL işlevleri ve dağıtım üstverisi {#sqlite-builtins-and-distribution}

`core.database.sqlite.native.builtins`, SQLite'ın yerleşik SQL işlev kataloğunu tek bir hat-kodu (wire-code) yetkilisi (`builtins.registry`) ve dağıtıcısı (`builtins.dispatch.eval_scalar`) arkasında düzenler:

| Modül | Kapsam |
| --- | --- |
| `builtins.registry` | `ScalarKind` hat-kodu birebir eşlemesi (`kind_code` / `kind_from_code`), büyük/küçük harfe duyarsız `kind_from_name` takma adları (`substring`, `power`, `ceiling`), `Arity` doğrulaması ve `AggregateKind` sınıflandırması |
| `builtins.dispatch` | `eval_scalar(&ScalarKind, &List<Register>) -> Result<Register, Text>` ile VDBE `ScalarFn` işlem kodlarını dizgi, sayısal, matematik, üstveri ve tarih/saat ailelerine yönlendirme (`KNotLike` terslemesi ve `KAbs` `Int64.MIN` taşma hataları dahil) |
| `builtins.string_fns` | `length`, `lower`/`upper`, 1-tabanlı `substr`, 1 ve 2 argümanlı `trim`/`ltrim`/`rtrim`, `replace`, `instr`, `hex`/`unhex`, `unicode`/`char_from_codepoints`, `concat`/`concat_ws`, `sql_quote`, `like` (`ESCAPE` ile), `glob` ve `soundex` |
| `builtins.numeric_fns` | `abs`, `round`, `sign`, `coalesce`, `ifnull`, `nullif`, skaler `min_var`/`max_var`, `iif`, `RngState` (`random`/`random_blob`), `zero_blob` ve `likely`/`unlikely`/`likelihood` |
| `builtins.math_fns` | Tanım kümesi hatasında `RNull` anlambilimiyle IEEE matematik yerleşikleri (`pi`, `sqrt`, `ceil`, `floor`, `trunc`, `exp`, `ln`, `log`/`log2`/`log10`, `pow`, `modulo`, trigonometrik, ters trigonometrik, hiperbolik, `degrees`/`radians`) |
| `builtins.aggregate_fns` ve `builtins.window_fns` | `COUNT`, `SUM`, `AVG`, `MIN`, `MAX`, `TOTAL`, `GROUP_CONCAT`, `STRING_AGG` için durumlu biriktiriciler ve çerçeve pencere işlevleri (`ROW_NUMBER`, `RANK`, `DENSE_RANK`, `PERCENT_RANK`, `CUME_DIST`, `NTILE`, `LAG`, `LEAD`, `FIRST_VALUE`, `LAST_VALUE`, `NTH_VALUE`) |
| `builtins.datetime_fns` ve `builtins.meta_fns` | Proleptik Gregoryen `Calendar`/Jülyen dönüşümleri, ISO-8601 ayrıştırma, `date_fn`/`time_fn`/`datetime_fn`/`julianday`/`unixepoch`/`strftime`/`timediff`, tarih değiştiricileri, `typeof_value`, sürüm dizgileri ve `MetaCtx` DML sayaçları |
| `builtins.json_fns` ve `builtins.json_path` | JSON1 ayrıştırma/doğrulama/çıkarma (`json_valid`, `json_canonical`, `json_type`, `json_array_length`, `json_extract`, `json_array`, `json_object`, `json_quote`), yol dilbilgisi (`parse_path`), saf değiştiriciler (`SmSet`/`SmInsert`/`SmReplace`, `apply_remove`) ve RFC 7396 `apply_patch` |

Kardeş derleme üstverisi `core.database.sqlite.native.distribution` altında yer alır: `version` (`DistributionVersion`, `loom_version`, `version_string`, `sqlite_version_compat`, `precedes`/`at_least`), `features` (`FeatureFlag`, `loom_features`, `enabled_features`, büyük/küçük harfe duyarsız `feature_enabled`/`feature_lookup`, `ENABLE_LOAD_EXTENSION` varsayılan olarak kapalı) ve `manifest` (`BuildManifest`, `manifest_default`, `has_feature`, `one_line_summary`).

## L5 — SQL ön ucu {#l5-sql-frontend}

Klasik ardışık düzen: sözcüksel çözümleyici → ayrıştırıcı → AST →
çözümleyici (ad bağlama + tür yakınlığı) → planlayıcı (arama uzayı maliyet
modeli) → kod üretimi (VDBE bayt kodu). Desteklenen SQL yüzeyi:

| Kategori | Yüzey |
|----------|-------|
| DDL | `CREATE TABLE`, `DROP TABLE`, `CREATE INDEX`, `DROP INDEX` |
| DML | `INSERT`, `UPDATE`, `DELETE`, `SELECT` (birleştirmeler, alt sorgular, CTE) |
| TX | `BEGIN [DEFERRED \| IMMEDIATE]`, `COMMIT`, `ROLLBACK` |
| İfadeler | aritmetik, karşılaştırma, `IS NULL`, `IN (…)`, `CASE … WHEN`, yerleşik skaler işlevler |

Yerel SQL ayrıştırıcısı bir `INSERT` içinde `ON CONFLICT … DO NOTHING` ve
`ON CONFLICT … DO UPDATE SET …` yapılarını kabul eder. Çakışma yan
tümcelerinin sırasını, `WHERE` yüklemlerini ve `excluded.name` gibi
ifadeleri korur. Her iki biçimi de yerel veritabanı üzerinden yürütmek,
herhangi bir satır değişmeden önce bir planlama hatası döndürür.

Genişletilmiş SQL özellikleri (özyinelemeli CTE, `WITHIN GROUP`,
`OVER (…)`, FTS, RTree) `core.database.sqlite.native` kataloğu üzerinden
sunulur — motor anahtar sözcük şekillerini tanır ve çağrı yapanların sorgu
ortasında çökmek yerine bunu algılayıp geri dönebilmesi için
yapılandırılmış bir *desteklenmeyen özellik* tanısı döndürür.

## L6 — oturum {#l6-session}

`SqliteNativeConnection` şunları tutar:

- açık `SqliteFile` (L0 aracılığıyla)
- sayfalayıcı tutamacı (aktör referansı)
- bir `SchemaCache` — DDL tarafından güncellenen bellek içi tablolar /
  dizinler / tetikleyiciler kataloğu
- işlem durumu (`TxMode.TmAutocommit` / `TmDeferred` / `TmImmediate` /
  `TmExclusive` değerlerini izleyen `TxState`)

`PreparedStatement.sql_text()` derlenmiş programdan özgün SQL'i ödünç
alır. Deyim sıfırlamaları arasında boşlukları ve yorumları korur. SQLite,
bir deyim hazırladığında her tablo adını bağlantının kataloğuna göre
çözümler. Okumalar, eklemeler, güncellemeler ve silmeler o tablonun
satırlarını hedefler. Bileşik bir sorgu aynı bağlantı üzerinde birden
fazla tabloyu okuyabilir. Hazırlanmış her deyim, tablo kökleri için bellek
içi satırların bir anlık görüntüsünü okur. Bir imleci kapatmak veya
yeniden açmak deyimin değişikliklerini korur. El ile yapılan bir yazıcı
`StepResult.Done` durumuna ulaştıktan sonra deyimi
`Database.flush_statement` işlevine geçirin. Başarı durumunda deyimi
döndürür. Başarısız bir deyim bağlantının satırlarını bozulmadan bırakır.
Başka bir deyim aynı kökü değiştirdiyse yazıcıyı en güncel satırlardan
yeniden hazırlayın.

Bağlantının işlem API'si geri alma (rollback) sırasında bellek içi
satırlarını geri yükler ve işleme (commit) sırasında bunları korur. Bellek
içi imleç bir tablo satırını konumuna göre tanımlar. Önceki bir satırın
silinmesi satırın bildirilen ROWID değerini değiştirebilir.

### Sanal tablo sağlayıcıları {#virtual-table-providers}

Bir sağlayıcı `core.database.sqlite.native.vtabs.protocol` içinden
`VirtualTable` protokolünü gerçekleştirir. `create` ve `connect`
yöntemleri sütunları, yakınlıklarını ve hangi sütunların gizli olduğunu
açıklayan bir `VtabSchema` döndürür. `best_index` içinde sağlayıcı
`IndexInfo` yapısından kısıtlamaları ve istenen sıralamayı okur
(`vtabs.index_info` içindeki `add_constraint`, `add_order_by`,
`use_constraint`, `op_name` ve `count_usable` yardımcılarını kullanarak).
Kabul ettiği her kısıtlama için karşılık gelen `constraint_usage`
girdisini ayarlar. Pozitif bir `arg_slot`, imlecin `filter` yöntemine
bir tabanlı bir argüman atar. Sıfır değeri kısıtlamayı kullanılmamış
bırakır. Yalnızca imleç kısıtlamayı kendisi zorunlu kıldığında `omit`
değerini ayarlayın.

`vtabs.registry` bağlantı başına modül bağlamalarını tutar
(`registry_with_builtins`, `dbstat`, `generate_series`, `pragma_table_info`,
`pragma_index_list`, `pragma_index_info`, `pragma_foreign_key_list`,
`json_each` ve `json_tree` modüllerini önceden kaydeder; büyük/küçük harfe
duyarsız `find` ile kullanıcı `register` çağrılarını destekler). Yerleşik
sanal tablo uygulamaları `core.database.sqlite.native.vtabs` altında
sunulur: `generate_series` (gizli `start`/`stop`/`step` sütunlarıyla
artan/azalan tamsayı dizileri), `csv` (RFC-4180 `parse_row_at`/`parse_all`,
`options_tsv`, başlık duyarlı `infer_schema` ve `CsvCursor`), `dbstat`
(sayfa başına istatistik şeması ve imleci), `json_each` (`json_each`
doğrudan alt öğe ve `json_tree` özyinelemeli imleçleri), `pragma_table`
(içgözlem PRAGMA'ları için şema/imleç sarmalayıcıları), `rtree` (bellek
içi N-boyutlu uzamsal dizin) ve `fts5` (`simple`, `porter`, `unicode61` ve
`trigram` belirteçleştiricileriyle çok segmentli ters dizinli tam metin
araması, `merger` üzerinden düzey sıkıştırması, BM25 sıralamalı `MATCH`
sorgu değerlendirmesi, silme işareti (tombstone) DML geri kazanımı ile
`highlight`/`snippet`/`bm25_for_row` yardımcıları).

### Loom çalışma zamanı, bakım ve doğrulama alt sistemleri {#loom-subsystems}

`core.database.sqlite.native` altındaki ek bağımsız saf Verum alt sistemleri sorgu planlama, görünümler, istatistikler, tetikleyiciler, çevrimiçi yedekleme, bütünlük denetimleri, vakumlama, kanca dağıtımı, deterministik simülasyon ve diferansiyel testleri kapsar:

| Alt sistem | Modüller | Yüzey |
| --- | --- | --- |
| **`planner_cost`** | `cost`, `stats`, `selectivity`, `join_order`, `explain` | `AccessMethod` maliyet modelleri (`estimate_full_scan`, `estimate_rowid_lookup`, `estimate_index_seek`, `estimate_index_range`, `estimate_covering_index`), `TableStats`/`IndexStats`/`StatsRegistry`, `PredicateKind` seçicilik birleştiricileri, `greedy`/`dp_choose` birleştirme sıralaması ve `ExplainBuilder` |
| **`views`** | `spec`, `store` | `ViewDef` üstverisi (geçici/şema kapsamı ve açık sütun takma adı aritesi) ve bağlantı başına `ViewStore` kaydı (`IF NOT EXISTS` işlemeli `add`, `lookup`, `names` ve `drop_named`) |
| **`statistics`** | `stat1`, `histogram`, `analyze`, `selectivity` | `sqlite_stat1` önek-yinelenme tabloları (`Stat1Row`, `Stat1Table`), `sqlite_stat4` kümülatif örnek histogramları (`Stat4Histogram`), çok tablolu `AnalyzeEngine` durum makinesi ve `PredicateShape` seçicilik tahmini (`estimate_with_stat1`, `estimate_with_stat4`, `combine_and`, `combine_or`) |
| **`triggers`** | `spec`, `store`, `fire` | `TriggerTiming`/`TriggerEvent` (`UPDATE OF` sütun filtreleri dahil), `TriggerStore` araması ve kaldırma, `RowBinding` `OLD`/`NEW` doğrulaması, `RAISE(...)` çakışma eylemleri ve özyineleme derinliği korumaları |
| **`backup`** | `state`, `policy`, `progress` | Yeniden okuma geri alması destekli `BackupEngineHandle` aşama durum makinesi (`Initialised` → `Streaming` → `Done`/`Failed`), `ThrottlePolicy` uygulamaları (`UnlimitedThrottle`, `BoundedPagesThrottle`, `AdaptiveThrottle`) ve `ProgressTracker` tahmini kalan süre (ETA) anlık görüntüleri ile tek satırlık `render` |
| **`integrity`** | `error`, `mode`, `report`, `engine` | Beş `ErrorClass` kovası boyunca on beş varyantlı `IntegrityError` sınıflandırması, `CheckMode` filtreleme (`integrity_check`, `quick_check`, `foreign_key_check`, `cell_size_check`), `IntegrityReport` sayımı ve aşamalı `IntegrityEngine` yürütmesi |
| **`vacuum`** | `mode`, `incremental`, `relocator`, `engine` | `AutoVacuumMode` / `VacuumOp` izin matrisi (`NONE`, `FULL`, `INCREMENTAL`), LIFO `IncrementalSession` boş liste kırpması, `Relocator` sayfa işaretçisi yeniden eşlemesi ve tam VACUUM `Engine` aşama makinesi |
| **`hooks_api`** | `op`, `registration`, `engine`, `callback_registry`, `dispatcher` | `UpdateOp` (`SQLITE_INSERT`/`UPDATE`/`DELETE`), altı kanca türü boyunca yuva takaslı `HooksEngine` tutamaç kaydı ve sekiz kanca yuvasının tamamında türlendirilmiş `HookCallbacks` dağıtımı |
| **`dst`** | `seed`, `op`, `fault`, `generator`, `oracle`, `harness`, `bridge` | Yeniden üretilebilir xoshiro256** `DstSeed`, `DbOp`/`DstOpStream`, `Fault`/`FaultSchedule` (`FaultPowerLoss` önceliği), `DstGenerator`, kalıcılık/atomiklik `Oracle` bileşeni, `DstHarness` ve depolamadan bağımsız `bridge.drive` (sayfalayıcı düzeyinde VFS hata enjeksiyonu geliştirme aşamasındayken yürütme-yeniden oynatma kipinde çalışır) |
| **`differential`** | `case`, `result`, `compare`, `oracle` | `DifferentialCase` kurulum/kip tanımları, `RunResult` satır ve yan etki anlık görüntüleri, dört kipli `compare` (`CmExactRows`, `CmRowsetEquivalent`, `CmErrorClass`, `CmSideEffect`) ve `DifferentialOracle` ayrışma özetleri |
| **`auth`** | `action`, `decision`, `dispatch` | `AuthAction` biçimlendirmesi ve DML/DDL/meta/okuma yüklemleri, `AuthDecision` önceliği (`Deny > Ignore > Allow`) ve yerleşik `AllowAll`/`AuthReadOnly` kancalarına sahip `Authorizer` |
| **`bind`** | `error`, `param`, `index`, `bindset` | `BindError` SQLite kodları, altı varyantlı `TypedParam` (`TpZeroBlob` dahil), beş biçimli `ParamIndex` yuva tekilleştirmesi ve `BindSet` bağlama/sıfırlama/temizleme zorlaması |
| **`export`** | `value`, `schema_dump`, `data_dump`, `restore` | `ExportValue` SQL değişmez (literal) oluşturma ve `from_sql_value` L6 köprüsü, bağımlılık sıralı `dump_schema`, `DfInsert`/`DfCsv`/`DfJsonl` satır yayıcıları ve tırnak/yorum duyarlı `RestoreEngine` |
| **`uri`** | `decode`, `params`, `parser` | RFC 3986 `percent_decode`, `UriOpenMode`/`CacheMode`/`UriParams` sorgu torbası birleştirme ve `file:` URI ayrıştırma |
| **`text_encoding`** | `kind`, `bom`, `detect_encoding` | `TextEncoding` SQLite sabitleri, UTF-8/UTF-16LE/UTF-16BE BOM algılama ve BOM'suz boş bayt (null-byte) kodlama buluşsalları |
| **`datetime`** | `instant`, `julian`, `iso`, `modifier`, `format` | Milisaniye hassasiyetli `DatetimeInstant`, Fliegel–Van Flandern Jülyen dönüşümleri, ISO-8601 ayrıştırma/biçimlendirme, 14 SQLite tarih değiştiricisi ve `strftime` biçimlendirmesi |
| **`explain`** | `query_plan`, `vdbe_row`, `formatter` | `QueryPlanTree` ormanları, `VdbeExplainTable` işlem kodu tabloları ve CLI uyumlu `format_query_plan`/`format_vdbe` oluşturucuları |
| **`limits`** | `dimension`, `policy`, `breach`, `tracker` | Yedi `LimitDimension` üst sınırı, `Permissive`/`SoftWarn`/`Strict` politikaları, `BreachJournal` ve `LimitTracker` kota denetimleri |
| **`sql_render`** | `literal`, `expand`, `normalize` | SQL değişmez (literal) kaçışlama, konumsal/numaralı `?` yer tutucu genişletme (`sqlite3_expanded_sql`) ve plan önbelleği sorgu normalleştirmesi (`sqlite3_normalized_sql`) |
| **`txn`** | `state`, `autocommit`, `engine` | `TxnState` (`NONE`/`READ`/`WRITE`), `AutocommitFlag` ve bağlı veritabanları genelinde şema başına `TxnEngine` takibi |
| **`column`** | `spec`, `value`, `coerce`, `row` | `ColumnSpec`/`ColumnSpecList` üstverisi, beş sınıflı `ColumnValue`, SQLite `to_int64`/`to_double`/`to_text`/`to_blob` tür zorlamaları ve `ResultRow` erişimcileri |
| **`journal_mode`** | `mode`, `semantics`, `transition` | Altı `JournalMode` varyantı (`delete`/`truncate`/`persist`/`memory`/`wal`/`off`), çökme güvenliği ve eşzamanlılık yüklemleri ile `TransitionPlan` adım sıralaması |
| **`lockfile`** | `region`, `state`, `transition` | SQLite 1 GiB bayt aralığı kilit sabitleri (`PENDING_BYTE`, `RESERVED_BYTE`, `SHARED_FIRST`), beş durumlu `LockState` hiyerarşisi ve `LockTransitionPlan` geçerlilik/işlem türetimi |
| **`log`** | `level`, `record`, `sink`, `engine` | `SqliteLogLevel` eşlemesi (`notice`/`warning`/`error`), `LogSink` eşik filtreleri ve `LogEngine` sınırlı halka tampon dağıtımı (`sqlite3_log`) |
| **`complete`** | `state`, `scanner`, `engine` | Tırnak, yorum ve `CREATE TRIGGER ... BEGIN ... END;` derinliğine duyarlı `sqlite3_complete_bytes` SQL deyimi bütünlük tarayıcısı |
| **`concurrency`** | `busy`, `deadlock`, `pool`, `snapshot`, `thread_safety` | `BusyPolicy` (`NoRetry`, `ConstantRetry`, `ExponentialRetry`), DST `WaitForGraph` döngü algılayıcı, ABA damgalı LIFO `DbConnectionPool`, WAL `SnapshotTable` ve `ThreadSafetyMode` işaretleyicileri |
| **`profiler`** | `nodestat`, `opstat`, `session`, `report` | Plan düğümü başına `NodeStatTable`, işlem kodu başına `OpStatTable`, `ProfileSession` yürütme yığını ve `EXPLAIN ANALYZE` metin oluşturucusu |
| **`shadow_tables`** | `autoindex`, `master`, `sequence`, `temp` | `sqlite_autoindex_<table>_<n>` üreticisi, `MasterTable` (`sqlite_master`), `SequenceTable` (`sqlite_sequence` `AUTOINCREMENT`) ve `TempMasterTable` (`sqlite_temp_master`) |
| **`status`** | `kind`, `counter`, `database`, `process`, `stmt` | Yüksek eşik (high-water) `StatusCounter`/`CounterPair` ve yalıtılmış `read_and_reset` özellikli SQLite C-API telemetrisi (`DbStatus`, `ProcessStatus`, `StmtStatus`) |
| **`dbstat`** | `page_stat`, `table_info`, `index_info`, `foreign_key_info`, `series` | B-ağacı sayfa kullanım satırları (`DbStatTable`), `pragma_table_info`/`pragma_index_list`/`pragma_foreign_key_list` şema kümeleri ve akışlı `generate_series` (`SeriesCursor`) |
| **`rtree`** | `bbox`, `node`, `split`, `tree`, `query` | N-boyutlu `BoundingBox` geometrisi, yaprak/iç `RNode` kapsayan MBB'leri, Guttman `quadratic_split`, `RTree` ekleme/arama/silme ve `RangeQuery` kipleri |
| **`vtab_helpers`** | `distinct`, `in_iter`, `nochange`, `on_conflict`, `overload` | Sanal tablo `DistinctHint` kodları, `sqlite3_vtab_in_first`/`_in_next` yineleyicileri, `NoChangeSignal`, `OnConflictAction` ve `OverloadRegistry` |
| **`config`** | `global_op`, `db_op`, `value`, `engine` | `SQLITE_CONFIG_*` ve `SQLITE_DBCONFIG_*` işlem kodu sınıflandırmaları, türlendirilmiş `ConfigValue` zorlamaları ve ön-ilklendirme/çalışma/kapanma `ConfigEngine` aşama kapıları |
| **`incrblob`** | `flags`, `error`, `handle`, `engine` | `BlobOpenMode` (`ro`/`rw`), `BlobError` kodları, `BlobHandle` sınır/yeniden açma takibi ve `BlobEngine` okuma/yazma doğrulaması |
| **`load_extension`** | `entry_point`, `policy`, `request`, `engine` | Varsayılan `sqlite3_<stem>_init` sembol türetimi, bağımsız C düzeyi/SQL düzeyi `LoadExtPolicy` anahtarları, `AutoExtensionRegistry` ve `LoadEngine.gate` |
| **`rbu`** | `stage`, `progress`, `outcome`, `handle` | Sürdürülebilir Toplu Güncelleme (Resumable Bulk Update) `RbuStage` (`OAL` → `MOVE` → `CHECKPOINT` → `DONE`/`ERROR`), monotonik `BpProgress` sayaçları, sonuçlar ve `Rbu` tutamaçları |
| **`recover`** | `config`, `stats`, `outcome`, `handle` | `SQLITE_RECOVER_*` seçenekleri (`LOST_AND_FOUND`, `FREELIST_CORRUPT`, `ROWIDS`, `SLOWINDEXES`), `RecoveryStats` sayaçları, sonuçlar ve URI/geri çağırım `Recover` tutamaçları |
| **`wal_index`** | `header`, `hash`, `reader`, `state` | 48 baytlık çift kopyalı `WalIndexHeader` serileştirmesi, 8192 yuvalı `HashGroup` sayfadan-çerçeveye tabloları, 5 yuvalı `ReaderMarks` alt eşik takibi ve `WalIndexState` |
| **`fuzz`** | `mutation`, `corpus`, `crash`, `grammar`, `format`, `wal` | SQL dilbilgisi, dosya biçimi baytı ve WAL çerçevesi değiştiricileri (`Mutator`), yaşlanan `Corpus` ve imza tekilleştiren `CrashBucket` |
| **`opcode_catalog`** | `metadata`, `operand_shape`, `effects`, `error_codes` | Dondurulmuş VDBE `OpcodeKind` tel/ad tablosu, `OperandShape` yuva yerleşimleri, saflık/DML/yukarı taşıma `Effects` ve `OpcodeErrorCode` → `OpcodeDbError` eşlemesi |
| **`result_codes`** | `changeset`, `checkpoint`, `function`, `vtab` | SQLite C-API `SQLITE_CHANGESET_*`, `SQLITE_CHECKPOINT_*`, `FunctionFlagBits` (`SQLITE_DETERMINISTIC`/`INNOCUOUS`/`DIRECTONLY`) ve `SQLITE_INDEX_CONSTRAINT_*` kodları |
| **`test_vectors`** | `varint`, `record_encoding`, `wal_checksum`, `btree_cell` | 1–9 baytlık varint'ler, kayıt seri türleri, WAL akan sağlama toplamları ve B-ağacı yaprak/iç hücreleri için kurallı tel biçimi başvuru vektörleri |
| **`window_frame_api`** | `frame_unit`, `frame_bound`, `exclude_clause`, `frame_spec` | SQL pencere çerçeve birimleri (`ROWS`/`RANGE`/`GROUPS`), sınırlar, `EXCLUDE` politikaları, `is_well_formed` doğrulaması ve tam bölüm hızlı yol yüklemleri |
| **`errors`** | `code`, `message`, `engine` | Birincil ve 32-bit `ExtendedCode` paketleme (`ExtIoErrRead`/`Write`), `SqlErrorMessage` ayrıştırma ofsetleri/sistem errno ve `sqlite3_err*` erişimcileri |
| **`changes`** | `counter`, `engine`, `snapshot` | Bağlantı başına `ChangeCounter` (doğrudan + yardımcı satırlar, `last_insert_rowid`), 32/64-bit `sqlite3_changes*` sarmalayıcıları ve `ChangeSnapshot` farkları |
| **`busy_timeout`** | `handler`, `timeout`, `engine` | `BusyHandlerKind`/`BusyDecision`, SQLite artan geri çekilme takvimi (`sleep_ns_for_attempt`) ve tek yuvalı `BusyEngine` işleyici değişimi |
| **`close_api`** | `mode`, `state`, `engine` | `CloseMode` (`CmStrict`/`CmDeferred`), `ConnectionState` (`CsLive`/`CsZombie`/`CsClosed`) ve `CloseEngine` `SQLITE_BUSY` ile `close_v2` boşaltma anlambilimi |
| **`deserialize`** | `flags`, `image`, `engine` | `SQLITE_DESERIALIZE_*` `FlagSet`, 1 tabanlı sayfa `DbImage`, sıfır dolgulu `SerializeEngine` ve `DeserializeEngine` doğrulama/RO önceliği |
| **`memory_stats`** | `counter`, `engine`, `release` | `MemoryCounter` yumuşak/sert heap sınırları, `sqlite3_memory_used`/`highwater` sıfırlama sarmalayıcıları ve `RelaxationAttempt` serbest bırakma kota takibi |
| **`autovacuum_pages_api`** | `request`, `decision`, `engine` | `AutoVacuumRequest` boş sayfa oranı hesaplaması, `DecisionOutcome` (`default_policy`/`threshold_policy`) ve `AutoVacuumEngine` geri çağırım çağrısı |
| **`backup_api`** | `handle`, `outcome`, `request` | `BackupHandle` sayfa sayısı ilerleme takibi, `BackupOutcome` (`BoOk`/`BoDone`/`BoBusy`/`BoLocked`/`BoFailed`) ve `BackupStepRequest` (`from_n_pages`) |
| **`bind_pointer`** | `tag`, `handle`, `engine` | İyi bilinen SQLite işaretçi etiketleri (`carray`/`json`/`regexp`/`series`), `TagRegistry`, `TypedPointer` ve 1 tabanlı etiket kapılı `BindPointerEngine` |
| **`changegroup`** | `group`, `ingest`, `outcome` | Şema duyarlı `Changegroup` tablo/boyut takibi, `IngestKind` (`IkBuffered`/`IkIterator`) ve `AddOutcome`/`OutputOutcome` |
| **`changeset_iter`** | `op`, `iter_state`, `apply` | `ChangeOp` (`INSERT`/`UPDATE`/`DELETE`) sütun-tablo yüklemleri, `IteratorState`, `FilterVerdict`, `ApplyFlags` ve `ApplyOutcome` |
| **`checkpoint_api`** | `autoconfig`, `progress`, `request` | `AutoCheckpoint` sayfa eşiği tetikleyicileri (1000 sayfalık varsayılan), `CheckpointProgress` kalan çerçeve hesaplaması ve `CheckpointRequest` |
| **`context_api`** | `auxdata`, `result`, `context` | `AuxRegistry` argüman başına tutamaç yuvaları, `FnResult` varyantları ve `FunctionContext` (`sqlite3_aggregate_context`, auxdata, `sqlite3_result_subtype`) |
| **`create_collation`** | `spec`, `needed`, `outcome` | `CollationSpec` UTF-8/UTF-16/tembel tanımlayıcıları, `NeededHook`/`NeededOutcome` ve `validate` kodlama denetimleri |
| **`create_function`** | `kind`, `spec`, `outcome` | `FunctionKind` (`FkScalar`/`FkAggregate`/`FkWindow`), `FunctionSpec`/`pure_spec` ve `validate_n_arg` (`-1..=127`) denetimleri |
| **`cte_api`** | `materialization`, `definition`, `clause` | `MaterializeHint` (`MATERIALIZED`/`NOT MATERIALIZED`), `CteDefinition` sütun/özyineleme üstverisi ve `WithClause` arama/yineleme denetimleri |
| **`exec`** | `callback`, `row`, `engine` | `CallbackDecision` (`CdContinue`/`CdAbort`), türlendirilmiş `ExecRow`/`ExecColumn` kayıtları ve `ExecOutcome` (`EoOk`/`EoAborted`/`EoError`) |
| **`file_control`** | `opcode`, `request`, `result` | `FileCtrlOp` (`SQLITE_FCNTL_*`) kodları/yazılabilirlik, `FileCtrlRequest` ve `FileCtrlResult` VFS zinciri basamaklaması (`should_cascade`) |
| **`filename_api`** | `filename`, `uri`, `engine` | `FilenameHandle` yan (sidecar) dosya türetimi (`-journal`, `-wal`, `-mj`), sıralı `UriParameters` ve `sqlite3_uri_{parameter,boolean,int64,key}` erişimcileri |
| **`finalize`** | `action`, `outcome` | `FinalizeAction` (`FaFinalize`/`FaReset`/`FaClearBindings`) bağlama koruma kuralları ve `FinalizeOutcome` kalıcı son adım hata daraltması |
| **`free_api`** | `ptr`, `engine` | `OpaqueHandle` NULL bekçi (sentinel) değerleri ve sert sınırlı OOM koruma özellikli `FreeEngine` (`sqlite3_malloc`/`malloc64`/`realloc`/`free`/`msize`) |
| **`freelist_api`** | `kind`, `trunk` | `FreePageKind` (`FkTrunk`/`FkLeaf`), 8 baytlık başlık / 4 baytlık yuva gövde kapasitesi (`max_leaves_in_trunk`) ve `TrunkHeader` geometrisi |
| **`fts5_api`** | `api`, `registration` | `Fts5Api` vtable sürüm kapısı (v2 belirteçleştiriciler için `iVersion >= 3`) ve yineleme denetimli `Fts5Registry` belirteçleştirici/yardımcı işlev tabloları |
| **`fts5_ranking_api`** | `params`, `score` | `Bm25Params` (`k1=1.2`, `b=0.75`) doğrulaması ile `idf_rank`, `term_score`, `accumulate` ve ters çevrilmiş `sqlite_polarity` BM25 puanlaması |
| **`full_outer_join_api`** | `join_kind`, `pair`, `plan` | `JoinKind` koruma/yeniden sıralama kapıları, `JoinAliasPair` ON/NATURAL oluşturucuları ve `JoinStrategy` (FULL OUTER JOIN için `JsLeftThenRightFillup`) |
| **`generated_col_api`** | `storage`, `spec` | `GenStorage` (varsayılan `VIRTUAL` ile disk tüketen `STORED` ayrımı) ve `GeneratedColSpec` kısıt uygunluğu (`allowed_in_constraint`) |
| **`get_table_api`** | `matrix`, `engine` | `ResultMatrix` başlık/satır depolaması (`(nRow + 1) * nColumn` düzleştirilmiş hücreler) ve `sqlite3_get_table` / `sqlite3_free_table` arite doğrulaması |
| **`having_clause_api`** | `reference`, `rule` | `ExprRefKind` sınıflandırması ve çıplak sütunlar ile GROUP BY'sız toplama dışı HAVING yan tümcelerini reddeden `HavingClauseVerdict` (`classify`) |
| **`hot_journal_detector`** | `signal`, `verdict` | `HotJournalSignal` sondaları ve beş durumlu `HotJournalVerdict` (`VdNoJournal`/`VdStaleEmpty`/`VdOwnedByWriter`/`VdMalformed`/`VdHot`) yeniden oynatma kararları |
| **`identifier_quote_api`** | `style`, `classify` | `QuoteStyle` (SQL-92 `"..."`, MSSQL `[...]`, MySQL `` `...` ``) kaçış kuralları, ayırıcı `classify` işlevi ve `bare_is_valid` tanımlayıcı dilbilgisi |
| **`index_key_sort_api`** | `nulls_policy`, `key_column` | `NullsPolicy` (`NULLS FIRST`/`LAST`/`DEFAULT`) ASC/DESC çözümlemesi, `compare_null_vs_val` ve `KeyColumn` sıralama/harmanlama oluşturucuları |
| **`index_variants`** | `kind`, `descriptor`, `estimator` | `IndexKind` (`PLAIN`/`UNIQUE`/`PARTIAL`/`EXPRESSION`/`COVERING`), `IndexDescriptor` kapsam/biçimlendirme ve `CostAdjustment` planlayıcı sıralaması |
| **`initialize`** | `phase`, `engine` | `InitPhase` (`IpFresh`/`IpBringing`/`IpRunning`/`IpFailed`) ve eşgüçlü (idempotent) `InitEngine` / `drive_full` alt sistem ayağa kaldırması |
| **`integer_overflow_api`** | `policy`, `arithmetic` | `OverflowPolicy` (`OpPromoteReal`/`OpWrap`/`OpError`) varsayılanları ve (`INT64_MIN` dahil) tam `Int64` `add`/`sub`/`mul`/`div`/`neg` taşma sondaları |
| **`integrity_walker_api`** | `finding`, `walker` | Sekiz varyantlı `FindingKind` yapısal/mantıksal önem derecesi sıralamaları ve `WalkerIntegrityReport` `PRAGMA integrity_check` satır biriktirmesi |
| **`interrupt`** | `token`, `engine` | `InterruptReason`/`InterruptToken` durum makinesi (`ItArmed` → `ItFiring` → `ItServed`), `sqlite3_interrupt`/`is_interrupted` ve `check_vdbe_tick` |
| **`interrupt_deadline`** | `deadline`, `engine` | Monotonik nanosaniye `Deadline` (`armed_at`/`disarm`/`has_elapsed`/`remaining_ns`) ve tek atımlık `DeadlineEngine` tik sürücüsü |
| **`io_methods`** | `method_set`, `version` | `sqlite3_io_methods` v1/v2/v3 yetenek kümeleri (`supports_wal`, `supports_mmap`) ve `IoMethodsVersion` tutarlılık doğrulaması |
| **`iter`** | `outcome`, `cursor`, `collect` | `RawStepOutcome` (`SQLITE_ROW`/`DONE`/`BUSY`/`ERROR`/`MISUSE`), `StmtCursor` sonlandırma koruması ve `step_once`/`collect_all` sürücüleri |
| **`journal_header_api`** | `constants`, `header` | 28 baytlık geri alma günlüğü başlığı sihirli değeri (`0xD9D505F920A163D7`), ikinin kuvveti kesim/sayfa doğrulaması ve `0xFFFFFFFF` bilinmeyen uzunluk bekçisi (sentinel) |
| **`json1_fn_taxonomy`** | `kind`, `entry` | Beş `JsonFnKind` saflık/çıktı sınıfı ve sabit/değişken arite denetimleriyle 16 işlevli SQLite JSON1 `FnEntry` kayıt defteri |
| **`json_each_api`** | `mode`, `row_shape` | `WalkMode` (`json_each` ile özyinelemeli `json_tree` ayrımı), `JsonTypeName` kapsayıcı/skaler yüklemleri ve 8 sütunlu `WalkRow` üstverisi |
| **`json_path_api`** | `segment`, `path` | `PathSegment` (`$`, `.key`, `[n]`, `[#-n]`, `.**`) ve `JsonPath` iyi biçimlendirme, joker karakter algılama ve somut yol kapıları |
| **`json_subtype`** | `tag`, `dispatch` | `'J'` (`0x4A`) alt tür etiketi, `JsonbKind` 4 bitlik yarım baytları (`0x0..0xF`) ve `FunctionFlags` alt tür yayılımı/soyma kuralları |
| **`jsonb_binary_format`** | `element`, `header` | 13 varyantlı `JsonbElementType` yarım bayt taksonomisi ve boş yük denetimleriyle 1 baytlık satır içi / 1-2-4-8 baytlık genişletilmiş JSONB `Header` kodeği |
| **`keyword_api`** | `table`, `engine` | Kararlı büyük harfli SQLite anahtar sözcük tablosu (`keywords`, `keyword_count`) ve büyük/küçük harfe duyarsız uzunluk sınırlı `sqlite3_keyword_check` |
| **`keyword_conflict_table`** | `class_`, `entry` | `KeywordClass` (`KcFullReserved`/`KcContextReserved`/`KcFallback`), dilbilgisi konumuna göre kullanılabilirlik ve büyük/küçük harfe duyarsız `find` |
| **`limits_api`** | `category`, `budget` | Tüm 12 `SQLITE_LIMIT_*` kategorisi, `default_hard_max` üst sınırları ve bağlantı başına `LimitBudget.sqlite3_limit` sorgulama/düşürme/kırpma semantiği |
| **`lookaside_allocator_api`** | `config`, `stats` | `LookasideConfig` (120 KB varsayılan, iki boyutlu kip, yuva sığma denetimleri) ve `LookasideStats` isabet oranı, tükenme ve tepe takibi |
| **`malloc_fault_injection`** | `schedule`, `engine` | Belirlenimci ENOMEM test çizelgeleri (`FsDisabled`/`FsAfterNth`/`FsEveryNth`/`FsAlways`) ve `FaultEngine.tick` hata sayacı |
| **`master_btree_meta`** | `meta`, `row` | Veritabanı başlığı `MetaSlot` dizinleri (`0..7`, `15`), `WITHOUT ROWID` şema biçimi denetimleri ve `sqlite_schema` `SchemaRow` / otomatik dizin yüklemleri |
| **`math_fn_package`** | `kind`, `registry` | Yedi SQLite matematik işlevi grubu (`MathKind`) ve değişken ariteli `log` araması içeren 30 girdili `MathEntry` kayıt defteri |
| **`mem_methods`** | `vtable`, `stats`, `engine` | `sqlite3_mem_methods` uygulanabilirlik denetimleri (`is_viable`/`missing_methods`), `MemMethodStats` muhasebesi ve 8 baytlık `default_roundup` |
| **`memdb_vfs_api`** | `policy`, `uri` | `MemdbPolicy` azami boyut/değişmezlik üst sınırları (`fits`, `set_max_bytes`) ve `MemdbOpenSpec` `:memory:` / `file:/memdb` URI önbellek kipi ayrıştırması |
| **`mmap_region_api`** | `policy`, `region` | `MmapPolicy` `SQLITE_MAX_MMAP_SIZE` tavan kırpması ve `MmapRegion` ofset/aralık kapsama ve örtüşme geometrisi |
| **`mutex`** | `kind`, `state`, `methods` | On bir `MutexClass` SQLite kodu, `MutexState` hızlı ile özyinelemeli sahiplik kuralları ve `MutexMethods` (`NoopMethods`/`TrackingMethods`) |
| **`mutex_assertions`** | `mode`, `engine` | `BuildMode` (`BmDebug`/`BmRelease`) ve `MutexAssertEngine` `sqlite3_mutex_held` / `sqlite3_mutex_notheld` hata ayıklama denetimleri ile sürüm boş işlemleri |
| **`next_stmt`** | `stmt_list`, `engine` | Ekleme sıralı `StmtList` canlı deyim kayıt defteri ve `sqlite3_next_stmt` / `walk_all` bağlantı deyimi dolaşımı |
| **`omit_join_ordering`** | `reason`, `lattice` | Yedi yeniden sıralama engeli `Reason` varyantı (`CROSS JOIN`, dış birleştirmeler, somutlaştırılmış CTE'ler) ve bit eşlemi kafesi `join`/`meet`/`has_any_hard_barrier` |
| **`open_v2`** | `flags`, `target`, `result` | `SQLITE_OPEN_*` `OpenV2Flags` doğrulaması, `OpenTarget` (`OtFile`/`OtMemory`/`OtTemporary`/`OtUri`) çözümlemesi ve `OpenResult` sonuçları |
| **`os_init_api`** | `phase`, `engine` | `OsPhase` (`OsFresh`/`OsInitialised`/`OsTornDown`) ve eşgüçlü `OsInitEngine` `sqlite3_os_init` / `sqlite3_os_end` çağrı izlemesi |
| **`overflow_page_api`** | `layout`, `chain` | 4 baytlık taşma sayfası başlık geometrisi (`usable_payload`, `max_local`/`min_local`, `inline_bytes_for_overflow`) ve `OverflowCursor` sayfa sayımları |
| **`page_struct`** | `extra`, `page` | `SQLITE_CONFIG_PCACHE_HDRSZ` 8 baytlık `round_up` hizalaması (`ExtraSlot`) ve `PcachePage` ayırma/ek yuva yüklemleri |
| **`pager_state_machine`** | `state`, `transition` | Yedi `PagerState` kilit/okuma/yazma değişmezi ve `PagerEvent` `step` geçişleri (`OPEN` → `READER` → `WRITER_*` / `ERROR` → `CLOSE`) |
| **`partial_index_api`** | `spec`, `applicability` | `PartialIndexSpec` yüklem/arite üstverisi ve üç değerli `Applicability` (`AppUsable`/`AppUnusable`/`AppInconclusive`) sınıflandırması |
| **`pcache_api`** | `page_slot`, `cache`, `engine` | `PageSlot` sabitleme/kirli/tahliye edilebilir bayrakları, LRU `PCache` tahliye/kesme işlemleri ve `sqlite3_pcache_{fetch,unpin,mark_dirty,truncate}` cephesi |
| **`pcache_dirty_list`** | `state`, `list` | Dört durumlu `DirtyState` (`clean`/`dirty`/`writing`/`pinned`) ve MRU/LRU `DirtyList` `touch`, `first_evictable` ve boşaltma sayımı |
| **`pcache_methods`** | `flags`, `vtable`, `engine` | `CreateFlags`/`FetchDemand` (`0`/`1`/`2`), `sqlite3_pcache_methods2` `PcacheMethodSet` uygulanabilirliği ve `PCacheEngine.will_allocate` |
| **`pragma_op_list`** | `category`, `names` | Beş `PragmaCategory` değiştirilebilirlik sınıfı ve kurallı SQLite PRAGMA tablosu (`all_pragmas`, büyük/küçük harfe duyarsız `find`) |
| **`prefix_like_opt`** | `pattern`, `range` | `LIKE`/`GLOB` sabit ön ek çıkarımı (`extract_prefix`, `is_pure_literal`) ve yarı açık `[lo, hi)` `PrefixRange` planlayıcı sınırları |
| **`prepare`** | `flags`, `request`, `result` | `SQLITE_PREPARE_*` v3 bayrakları (`PERSISTENT`/`NORMALIZE`/`NO_VTAB`), `PrepareApiVersion` istekleri ve `PrepareResult` durum yardımcıları |
| **`preupdate_api`** | `context`, `value_view` | `PreupdateOp` (`INSERT`/`DELETE`/`UPDATE`), `PreupdateContext` rowid/sütun takibi ve `ValueView` (`old`/`new`) erişim korumaları |
| **`printf_api`** | `conv`, `builder`, `engine` | SQLite `printf` dönüştürme belirteçleri (`%q`/`%Q`/`%w`/`%z`), sınırlı `PrintfBuilder` biçimlendirmesi ve `PrintfEngine` sayaçları |
| **`prng`** | `seed`, `arc4`, `engine` | `PrngSeed` başlatması, deterministik `Arc4State` anahtar akışı üreteci ve `reset_prng` ile `PrngEngine` bayt/int64 çekimleri |
| **`progress`** | `handler`, `tick`, `engine` | `ProgressHandler` N-işlem aralıkları, `ProgressTick` kesme kararları ve `ProgressEngine` VM-işlem kodu geri çağırım muhasebesi |
| **`pushdown_filter_api`** | `target`, `eligibility` | `PushdownTarget` alt sorgu/görünüm türleri ve `LIMIT`, pencere işlevleri veya `DISTINCT` engellerini kapılayan `PushdownEligibility` planlayıcı kuralları |
| **`query_flattening_rule`** | `rule`, `context` | 21 kurallı `FlatteningRule` kataloğu ve alt sorgunun dış sorguya düzleştirilmesini kapılayan `FlattenContext` ön koşulları |
| **`query_invariant_hoist`** | `dependency`, `plan` | `ExprDependency` (`EdConstant`/`EdOuterOnly`/`EdCurrentLoop`/`EdVolatile`) ve `HoistPlan` döngü değişmezi yukarı taşıma kararları |
| **`randomness_api`** | `request`, `engine` | `RandomRequest` (`zero`/`negative`/`positive` boş işlem denetimleri) ve `RandomnessEngine` `drive` yeniden tohumlama/doldurma muhasebesi |
| **`rebaser`** | `config`, `handle`, `outcome` | `PriorRebase` changegroup yük yapılandırması, `Rebaser` configure/note/release yaşam döngüsü ve `RebaseOutcome` durum kodları |
| **`recursive_cte_queue`** | `mode`, `queue` | BFS/DFS `TraversalMode` özellikleri ve özyinelemeli CTE'ler için `WorkQueue` kuyruğa ekleme/çıkarma/göz atma/en yüksek doluluk muhasebesi |
| **`release_memory_global`** | `request`, `engine` | `ReleaseRequest` bayt bütçesi denetimleri ve `ReleaseMemoryEngine` `sqlite3_release_memory` geri kazanılabilir havuz muhasebesi |
| **`result_api`** | `error`, `payload`, `engine` | `ResultError` (`SQLITE_NOMEM`/`SQLITE_TOOBIG`), `ResultPayload` skaler/blob/zeroblob türleri ve `ResultEngine` alt tür/üzerine yazma yuvaları |
| **`returning_clause_api`** | `spec`, `row`, `engine` | `ReturningSpec` `*`/sütun/rowid/ifade projeksiyonları, `ReturningRow` hücreleri ve `ReturningEngine` arite denetimli satır yayımı |
| **`row_value_api`** | `shape`, `compare` | `RowShape` skaler/demet arite eşleştirme, `CmpOp` null güvenli/sıralama işlemleri ve üç değerli `Tri` (`TRUE`/`FALSE`/`UNKNOWN`) mantığı |
| **`rowid_api`** | `kind`, `policy` | `RowidKind` (`classic`/`int_pk_alias`/`autoincrement`/`without_rowid`) yetenekleri ve monotonik/yeniden taramalı `scheme_for` ayırma politikaları |
| **`rtree_geom`** | `verdict`, `registration` | `RtreeVerdict` (`outside`/`partial`/`inside`) budama yüklemleri ve `(name, kind)` ile tekilleştirilmiş `GeomRegistry` geri çağırımları |
| **`rtree_index_info`** | `bbox`, `node` | N-boyutlu `RtreeBBox` iyi biçimlilik/kesişim/kapsam geometrisi ve R-tree düğüm dallanma/az dolu/aşırı dolu sayfa eşikleri |
| **`savepoint_ops_api`** | `op`, `stack` | `SavepointOp` (`BEGIN`/`RELEASE`/`ROLLBACK_TO`) yüklemleri ve `SavepointStack` iç içe geri sarma semantiği |
| **`scanstatus_v2`** | `flags`, `fetch`, `reset` | `SQLITE_SCANSTAT_*` alan sınıflandırması, `FetchRequest`/`ScanValue` biçim eşleştirmesi ve `ResetEngine` sayaç sıfırlamaları |
| **`schema_migration_state`** | `phase`, `session` | Yedi aşamalı `Phase` (`init`..`done`/`failed`) kilit/geçiş kuralları ve `MigrationSession` satır/dizin ilerleme takibi |
| **`schema_version_api`** | `counters`, `engine` | `HeaderCounters` (`schema_version`/`user_version`/`application_id`), bilinen uygulama kimlikleri ve salt okunur/yazılabilir `VersionEngine` |
| **`session_api`** | `handle`, `op`, `outcome` | `SessionHandle` tablo ekleme, 12 `SessionOp` üreticisi/değiştiricisi ve normalleştirilmiş `SessionOutcome` durum yardımcıları |
| **`session_attach_api`** | `mode`, `session` | `AttachMode` (`all`/`specific`/`filter`), rowid/sanal tablo uygunluğu ve `SessionAttach` kayıt kuralları |
| **`shadow_vtab_meta_api`** | `fts5_family`, `rtree_family` | FTS5 (`_data`/`_idx`/`_docsize`/`_config`/`_content`/`_v`) ve R-tree (`_node`/`_rowid`/`_parent`) gölge tablo adlandırması |
| **`shutdown`** | `subsystem`, `phase`, `engine` | Beş alt sistemli `init_order`/`shutdown_order` kapatma sırası, `ShutdownPhase` takibi ve `ShutdownEngine` mikro adımları |
| **`sleep_api`** | `request`, `engine` | `SleepRequest` boş işlem/nanosaniye dönüşümü ve `SleepEngine` `sqlite3_sleep` alt sınır kırpma muhasebesi |
| **`snapshot_api`** | `handle`, `op`, `result` | WAL eşik işaretli `SnapshotHandle` sıralama/serbest bırakma, 6 `SnapshotOp` yüklemi ve `SnapshotOrder`/`SnapshotResult` kodları |
| **`snapshot_isolation_api`** | `handle`, `level` | WAL nesli/çerez `SnapshotIsolationHandle` karşılaştırması ve `READ COMMITTED`/`REPEATABLE READ`/`SERIALIZABLE` kuralları |
| **`soft_heap`** | `limit`, `pressure`, `engine` | `SoftHeapLimit` yüksek eşik takibi, `PressureCallback` olayları ve `SoftHeapEngine` geri kazanım/sert sınır kabulü |
| **`sorter_api`** | `state`, `pma`, `engine` | Dört durumlu `SorterState`, `PmaRun` taşma tanımlayıcıları ve `SorterEngine` otomatik taşma/birleştirme/boşaltma sürücüsü |
| **`sqlar_api`** | `compress`, `entry` | `CompressionDecision` (`too-small`/`store`/`compress`) eşik mantığı ve `SqlarEntry` dosya/dizin/oran yardımcıları |
| **`stmt_aggregate_api`** | `callback`, `lifecycle` | Düz ve pencere `CallbackSlot` (`xStep`/`xFinal`/`xValue`/`xInverse`) kuralları ile `AggState` canlı pencere muhasebesi |
| **`stmt_introspect`** | `counter`, `flags`, `sql_view` | `SQLITE_STMTSTATUS_*` `StmtCounters`, `busy`/`readonly`/`explain` bayrakları ve `SqlView` özgün/genişletilmiş/normalleştirilmiş SQL |
| **`stmt_param_mapping`** | `form`, `mapping` | `?`/`?NNN`/`:name`/`@name`/`$name` `StmtParamForm` sınıflandırması ve 1 tabanlı `Mapping` yuva ayırma/çözümleme |
| **`strcmp_api`** | `compare`, `glob`, `like` | Yinelemeli `sqlite3_stricmp`, sınırlı `sqlite3_strnicmp`, büyük/küçük harfe duyarlı `sqlite3_strglob` ve kaçış karakterli `sqlite3_strlike` |
| **`subjournal_api`** | `mark`, `record` | `SubjMark` savepoint geri alma/kesme noktaları ile `SubjRecord` disk üzerindeki uzunluk (`4 + page_size`) ve bayt ofsetleri |
| **`subprograms`** | `program`, `recursion`, `registry` | Tetikleyici/CTE `SubProgram` üstverisi, `RecursionGuard` derinlik/döngü sınırları ve `SubProgramRegistry` tablo geçersiz kılma |
| **`table_metadata`** | `column_info`, `query` | `ColumnInfo` tutarlılığı ile SQLite `affinity_hint` kuralları ve `TableColumnQuery`/`QueryOutcome` arama sarmalayıcıları |
| **`temp_path`** | `slot`, `engine` | `PathSlot` başlatma öncesi dondurma koruması ve çift yuvalı `TempPathEngine` (`sqlite3_temp_directory` / `sqlite3_data_directory`) |
| **`test_control`** | `opcode`, `engine` | 29 varyantlı `TestCtrlOp` (`SQLITE_TESTCTRL_*`) üretim güvenliği yüklemleri ve `TestControlEngine` çağrı takibi |
| **`testing`** | `coverage`, `differential`, `dst`, `fuzz`, `test_vectors` | Katmanlı `CoverageReport`, `DiffResult` karşılaştırma kipleri, `StepClock`/`DstLedger`, `PropertyMutator` fuzzing araçları ve bayt vektörleri |
| **`threadsafe`** | `mode`, `engine` | `TsMode` (`single-thread`/`multi-thread`/`serialized`) kodekleri ve yalnızca alt kipe düşen `ThreadsafeEngine` ilkesi |
| **`token_kind_api`** | `kind`, `properties` | 13 sınıflı SQL `TokenClass` sınıflandırması (`meaningful`/`literal`/`comment`) ve `TokenSpan` bayt aralığı yardımcıları |
| **`tokenizer_interface_api`** | `method`, `token` | FTS5 `TokenizerMethod` (`xCreate`/`xDelete`/`xTokenize`), `xTokenize` kip bayrakları ve `EmittedToken`/`EmittedStream` |
| **`trace`** | `event`, `payload`, `handler` | `SqliteTraceEvent`/`TraceMask` oluşturucuları, tipli `TracePayload` kayıtları ve `TraceHandler` (`counting`/`silent`) |
| **`trace_v1_legacy`** | `kind`, `engine` | Kullanımdan kaldırılmış `sqlite3_trace`/`sqlite3_profile` `LegacyHookKind` ve `LegacyTraceEngine` yuva dağıtımı |
| **`trace_v2_api`** | `mask`, `callback`, `engine` | `SQLITE_TRACE_*` `TraceEventMask`, `CallbackSpec` null denetimleri ve `TraceEngine` teslim edilen/düşürülen olay muhasebesi |
| **`trigger_action_api`** | `timing`, `event`, `spec` | `BEFORE`/`AFTER`/`INSTEAD OF` `TriggerTiming`, `TriggerEvent` `OLD`/`NEW` görünürlüğü ve `TriggerSpec` oluşturucuları |
| **`two_phase_commit_api`** | `phase`, `coordinator` | Yedi aşamalı `TpcPhase` kurtarma kuralları ve çoklu veritabanı `TpcCoordinator` onay/alt-günlük/ana-günlük bağlantı kaldırma |
| **`txn_rollback_ops`** | `mode`, `op`, `outcome` | `DEFERRED`/`IMMEDIATE`/`EXCLUSIVE` `BeginMode`, `TxnOp` (`BEGIN`/`COMMIT`/`ROLLBACK`) ve `TxnOutcome` kodları |
| **`unique_constraint_api`** | `kind`, `fk_action`, `constraint` | `PRIMARY KEY`/`UNIQUE` kuralları, beş `UniqueFkAction` başvuru eylemi ve `UniqueConstraintSpec`/`ForeignKey` |
| **`unix_vfs_lock_style`** | `style`, `decision` | `POSIX`/`FLOCK`/`DOTFILE`/`NONE`/`PROXY` `LockStyle` özellikleri ve `FsCapabilities` kilit biçemi çözümleyicisi |
| **`unlock_notify`** | `request`, `engine` | `RegistrationRequest` kaydı/iptali ve `UnlockNotifyEngine` döngü algılayıcı kilitlenme reddi (`SQLITE_LOCKED`) |
| **`update_from_api`** | `source`, `spec` | `UPDATE ... FROM` `SourceKind` (`table`/`subquery`/`cte`/`vtab`) ve `UpdateFromSpec` kendi kendine birleştirme (self-join) iyi biçimliliği |
| **`upsert_api`** | `action`, `target`, `clause` | `UpsertAction` (`DO NOTHING`/`DO UPDATE`), `ConflictTarget` kısmi yüklemleri ve `UpsertClause` oluşturucuları |
| **`utf16_codec`** | `byte_order`, `codec` | `ByteOrder` (`LE`/`BE`) çift takası, `encode_u16`/`decode_u16` ve UTF-16 kod birimi uzunluk yardımcıları |
| **`vacuum_into_api`** | `mode`, `spec` | `VacuumMode` (`in_place`/`into`) kilit/eşzamanlılık kuralları ve `VacuumSpec` ekli-veritabanı/hedef doğrulaması |
| **`value_api`** | `datatype`, `value`, `engine` | `Datatype` (`INTEGER`..`NULL`), `SqliteApiValue` bayrakları (`frombind`/`nochange`/`subtype`) ve `sqlite3_value_*` erişimcileri |
| **`value_dup_api`** | `handle`, `registry` | `DupHandle` yaşam süresi takibi ve `DupRegistry` `sqlite3_value_dup`/`sqlite3_value_free` çift serbest bırakma denetimleri |
| **`vdbe_register_model`** | `kind`, `flags`, `cell` | `MemKind` SQL tür kodları, karşılıklı dışlayıcı `MEM_*` sahiplik bit haritaları ve `MemCell` sıfırlama/tutarlılık korumaları |
| **`verify`** | `btree_invariants`, `file_format_invariants`, `sql_semantics`, `vdbe_register_consistency`, `wal_invariants` | B-tree sıralama/doluluk, SQLite başlık düzeni, birleştirme/toplama anlambilimi, VDBE etiket kafesleri ve WAL kurtarma için saf yapısal değişmezler |
| **`version_api`** | `identity`, `compile_option`, `engine` | `LibVersion` sayısal/metin biçimlendirme, büyük/küçük harfe duyarsız `OptionRegistry` ve `sqlite3_libversion`/`compileoption_*` cepheleri |
| **`vfs_api`** | `entry`, `registry` | `VfsEntry` arama eşleştirmesi ve `VfsApiRegistry` `register`/`find`/`unregister` varsayılan VFS terfisi |
| **`vfs_xshm_methods`** | `method`, `lock_op` | `ShmMethod` (`xShmMap`/`xShmLock`/`xShmBarrier`/`xShmUnmap`), 32 KiB bölgeler ve 8 yuvalı `SQLITE_SHM_*` kilit doğrulaması |
| **`view_variants_api`** | `scope`, `spec` | `ViewScope` (`main`/`temp`/`attached`) kalıcılık kuralları ve `ViewSpec` sütun takma adı/IF NOT EXISTS belirtimleri |
| **`virtual_column_api`** | `kind`, `spec` | `VtabColumnKind` (`normal`/`hidden`/`generated_virtual`/`generated_stored`) ve `VtabColumnSpec` `SELECT *`/PK uygunluğu |
| **`vtab_collation`** | `lookup`, `engine` | `CollationTable` kısıt bazında arama ve `sqlite3_vtab_collation` / `BINARY` geri dönüş erişimcileri |
| **`vtab_in`** | `mode`, `registry` | `RequestMode` (`bHandle` üzerinden `query`/`commit`/`revert`) ve `VtabInRegistry` `sqlite3_vtab_in` dağıtım durumu |
| **`vtab_module`** | `method_set`, `version` | `VtabModuleMethodSet` zorunlu yuva geçerliliği, eponymous algılaması ve `iVersion` 1–4 tutarlılık denetimleri |
| **`wal2_mode_api`** | `slot`, `engine` | Çift yuvalı `WalSlot` (`wal-0`/`wal-1`) rolleri ve `Wal2Engine` tek yazıcılı döndürme ve denetim noktası işleme |
| **`wal_frame_layout`** | `constants`, `file_header`, `frame_header` | WAL 32B/24B başlık boyutları, LE/BE sihirli değerleri, ikinin kuvveti sayfa boyutları, onay çerçevesi denetimleri ve tuz eşleştirmesi |
| **`walblock`** | `mode`, `result`, `engine` | `SQLITE_CHECKPOINT_*` (`passive`/`full`/`restart`/`truncate`), `CheckpointResult` ve adım adım `CheckpointPlan` |
| **`where_clause_term_api`** | `operator`, `term`, `clause` | `TermOp` sarglanabilirliği, imleç bit kümesi `WhereTerm` kapsam/birleştirme-eşitliği kuralları ve `WhereClause` terim istatistikleri |
| **`where_loop_cost_model`** | `logest`, `loop_` | Sabit noktalı `logest` aritmetiği (`from_int`/`mul`/`div`/`add`) ve `WhereLoop` maliyet/kardinalite/baskınlık seçimi |
| **`win32_vfs_paths`** | `kind`, `prefix` | Win32 `PathKind` (`drive_absolute`/`unc`/`device`/...) ve `MAX_PATH` (`>260`) `\\?\` / `\\?\UNC\` ön ek kararları |
| **`window_partition_api`** | `boundary`, `runner` | `BoundaryVerdict` (`first`/`continue`/`boundary`) bölüm anahtarı karşılaştırması ve `WindowRunner` satır/bölüm takibi |
| **`xfilter_argv_api`** | `slot`, `frame` | `SlotSource` (`constraint`/`rowid`/`limit`/`offset`) ve `FilterFrame` kısıt/aşağı itme (pushdown) iyi biçimlilik denetimleri |
| **`affinity_matrix_api`** | `affinity`, `classify` | SQLite §3.1 `MatrixAffinity` (`INTEGER`/`TEXT`/`BLOB`/`REAL`/`NUMERIC`), STRICT kuralları, zorlama önceliği ve büyük/küçük harfe duyarsız `classify` |
| **`alter_table_api`** | `restriction` | PK/UNIQUE/NOT NULL/FK/görünüm kısıtları için `ALTER TABLE` `Rejection` sınıflandırması (`classify_add_column`/`classify_drop_column`) |
| **`attach_detach_api`** | `directive`, `engine` | `AttachDirective`/`DetachDirective`, ayrılmış `main`/`temp` denetimleri ile `AttachEngine` şema sınırları ve büyük/küçük harfe duyarsız arama |
| **`authorizer_api`** | `decision`, `engine` | `Decision` (`SQLITE_OK`/`DENY`/`IGNORE`) kod gidiş-dönüşü ile `AuthorizerEngine` yuva yaşam döngüsü ve hazırlama (prepare) reddi |
| **`bind_blob_v2`** | `spec`, `engine` | `BindBlobSpec` 32-bit v1 / 64-bit v2 sınırları ile `BindBlobEngine` `sqlite3_bind_blob` durum kodları (`0`/`25`/`21`/`18`) ve `bound_size` |
| **`bind_parameter_api`** | `descriptor`, `table` | `ParamKind` (`?`/`?NNN`/`:name`/`@name`/`$name`), `spec_name` ve 1 tabanlı `ParamTable` sayı/ad/dizin aramaları |
| **`bind_text_v2`** | `spec`, `engine` | `BindTextSpec` UTF-8/UTF-16 çift bayt doğrulaması ile `BindTextEngine` `sqlite3_bind_text` yuva bağlaması ve redleri |
| **`bind_zeroblob`** | `spec`, `engine` | `ZeroBlobSpec` v1/v2 aralık doğrulaması, negatif v1 boş-blob kırpması ve `LimitBudget` sınırlı `ZeroBlobBindEngine` |
| **`bitvec_api`** | `node`, `bitvec` | 512 baytlık/4096 bitlik `NodeKind` (`leaf`/`hash`/`internal`) eşikleri ile `Bitvec` yoğunluğu ve 126 elemanlı terfi |
| **`bitvec_test_api`** | `bitvec`, `harness` | Bayt-yuvarlamalı `PagerBitmap` (`get`/`set`/`clear`/`reset`) ve `TestOp` yineleme/ıskalama/doluluk test düzeneği |
| **`btree_cell_parse_api`** | `cell_kind`, `parsed` | `CellKind` (`0x0D`/`0x05`/`0x0A`/`0x02`) yüklemleri ile `ParsedCell` taşma ve yapısal değişmez denetimleri |
| **`changeset_apply_policy`** | `flags`, `policy` | `SQLITE_CHANGESETAPPLY_*` bayrakları (`nosavepoint`/`invert`/`ignorenoop`/`fknoaction`), `ChangesetDisposition` ve `ApplyPolicyOutcome` |
| **`changeset_op_codes`** | `conflict`, `row_op` | `ConflictReason` (1–5), `Disposition` (`OMIT`/`REPLACE`/`ABORT`) ve `RowOp` (`INSERT`/`UPDATE`/`DELETE`) tel kodları |
| **`checkpoint_frame_range`** | `range`, `session` | Kapsayıcı 1 tabanlı `FrameRange` tüketimi ve `CkptSession` durum geçişleri, birikmiş iş (backlog) ve ilerleme oranı |
| **`cksm_file`** | `status`, `engine` | `CksmStatus` (`not-checked`/`verified`/`corrupted`) ve `CksmEngine` ayrılmış bayt ile `SQLITE_FCNTL_CKSM_FILE` doğrulama geçişleri |
| **`client_data`** | `registry` | `ClientDataRegistry` bağlantı başına adlandırılmış tutamaç yuvaları (`sqlite3_get_clientdata`/`sqlite3_set_clientdata`), `clear` ve `close` |
| **`collation_policy_api`** | `policy`, `compare` | `CollationPolicy` (`BINARY`/`NOCASE`/`RTRIM`) kuralları ve ASCII büyük/küçük harf katlama ile sondaki boşluk kırpmalı bayt düzeyinde `compare` |
| **`column_origin`** | `info`, `engine` | `ColumnOriginInfo` türetilmiş ifade denetimleri ve `ColumnOriginTable` `sqlite3_column_{database,table,origin,decltype}` erişimcileri |
| **`column_text16`** | `view`, `engine` | `U16ColumnView` LE/BE bayt ve kod birimi sayımları ile `Text16Row` `sqlite3_column_text16`/`sqlite3_column_bytes16` erişimcileri |
| **`commit_phasetwo`** | `phase`, `engine` | `CommitPhase` durum makinesi ve `CommitEngine` iki aşamalı onay (`SQLITE_FCNTL_COMMIT_PHASETWO = 22`), geri alma ve sıfırlama |
| **`compile_option_detail`** | `category`, `flags` | `OptionCategory` (`enable`/`disable`/`omit`/`tuning`/`threadsafe`/`default`) ve büyük/küçük harfe duyarsız `SQLITE_*` bayrak araması |
| **`create_table_default_cols`** | `implicit`, `infer` | Örtük `rowid`/`_rowid_`/`oid` takma ad kuralları ile `CREATE TABLE ... AS SELECT` sütun çıkarımı ve `_N` belirsizlik giderimi |
| **`cross_db_ref_api`** | `reference`, `resolver` | `CrossDbTableRef` niteleme/ayrılmış şema denetimleri ile `SchemaRegistry` `main → temp → attached` çözümlemesi |
| **`csv_vtab_api`** | `options`, `schema` | `CsvVtabOptions` (`DsFilename`/`DsInline`, başlık/ayırıcı/tırnaklama) ve `infer_schema` `CREATE TABLE x(c0 TEXT, ...)` |
| **`cursor_hint_codes`** | `flag`, `hint` | `BTREE_*` bit maskesi bayrakları (`f_seek_eq`/`f_bulk_load`/`f_omit_journal`/`f_no_mutex`) ve `CursorHint` (`RANGE`/`FLAGS`) kodları |
| **`database_file_object`** | `handle`, `registry` | `FileObjectHandle` null/işaretçi denetimleri ve şema başına `FileObjectRegistry` `sqlite3_database_file_object` araması |
| **`db_handle`** | `handle`, `engine` | `DbHandle` `main`/`temp`/ekli şema üstverisi ve `sqlite3_db_{filename,name,readonly,mutex,cacheflush}` erişimcileri |
| **`db_release_memory_api`** | `lookaside`, `engine` | `Lookaside` sabit dilimli (slab) ayırma/boşaltma ve `DbReleaseEngine` `sqlite3_db_release_memory` lookaside+sayfa önbelleği geri kazanımı |
| **`dbpage_vtab_api`** | `row`, `write_guard` | `DbPageRow` sayfa-1/NULL denetimleri ile `WriteGuard` salt okunur, sayfa-1 writable-schema ve etkin işlem yazma hükümleri |
| **`declare_vtab_api`** | `declaration`, `engine` | `DeclarationText` `CREATE` biçim denetimleri ve `DeclareVtabEngine` `sqlite3_declare_vtab` kabul/ret önbelleği |
| **`default_value_api`** | `current_marker`, `form` | `CurrentMarker` (`CURRENT_DATE`/`TIME`/`TIMESTAMP`) uzunlukları ve `DefaultForm` sabit değer ile `ADD COLUMN` ifade kuralları |
| **`deferred_fk_api`** | `constraint_mode`, `violation_set` | `FkMode` (`IMMEDIATE`/ertelenebilir) deyim ile onay zamanlaması ve `ViolationSet` bekleyen/çözülen onay güvenliği |
| **`destructor_api`** | `kind`, `engine` | `SQLITE_STATIC`/`SQLITE_TRANSIENT`/`DCustom` `BindDestructorKind` gidiş-dönüşü ve `DestructorEngine` çağrı sayımları |
| **`double_quoted_string_api`** | `context`, `resolver` | `DqsConfig` (`defensive`/`legacy`/`permissive`) ve (`PRAGMA` reddedilerek) tanımlayıcı ile eski dizgi geri dönüş `resolve` çözümlemesi |
| **`drop_modules`** | `keep_list`, `plan` | `KeepList` tekilleştirmesi, `recommended_safe_keep` ve `DropPlan` `build_plan` tut/bırak bölümlemesi |
| **`eqp_node_emitter`** | `node`, `render` | `EqpNode`/`EqpTree` döngü-güvenli derinlik ve alt düğüm sorguları ile `\|--` girintili `render_line`/`render_all` |
| **`exec_row_callback`** | `row`, `verdict` | `ExecCallbackRow` arite/iyi biçimlilik denetimleri ve sıfır dışı dönüşleri `SQLITE_ABORT` (`4`) koduna eşleyen `CallbackVerdict` |
| **`explain_opcode_dump`** | `row`, `formatter` | Sekiz sütunlu `ExplainOpcodeRow` oluşturucuları (`p1`–`p5`, isteğe bağlı açıklama) ve dikey çizgiyle ayrılmış kabuk `format_row` |
| **`expr_const_folding`** | `level`, `classify` | Dört katmanlı `ConstLevel` alt sınır kafesi (`variable`..`compile_const`), deterministik işlev tavanı ve satır döngüsü yukarı taşıması |
| **`expr_decorrelation`** | `position`, `eligibility` | `SubqueryPosition` yarı birleştirme/karşıt yarı birleştirme/skaler biçimleri ve `ExprDecorrelationVerdict` `classify` uygunluğu |
| **`expr_index_api`** | `expr_key`, `spec` | `ExprKey` (`column`/`expression`) etiketlemesi ve `ExprIndexSpec` düz, karma ve saf ifade dizini sınıflandırması |
| **`expr_precedence_api`** | `op`, `level` | 32 işleçli `ExprOp` taksonomisi, 11 SQLite öncelik düzeyi (`1..11`) ve `left`/`right`/`non` birleşme özelliği |
| **`extended_codes`** | `state`, `engine` | `ExtendedCodeState` anahtarı ve `sqlite3_extended_result_codes`/`project_code` birincil 8-bit maskeleme ile tam kod geçişi |

#### VFS bayrak ve `a..c` tek dosyalı katalogları {#vfs-flags-and-a-c-catalogues}

| Grup | Kapsanan kataloglar | Yüzey |
| --- | --- | --- |
| **L0 VFS bayrakları** | `access_flags`, `iocap_flags`, `lock_modes`, `shm_flags`, `sync_flags` | `SQLITE_ACCESS_*`, `SQLITE_IOCAP_*` atomik yazma boyut sınıfları, `SQLITE_LOCK_*` §7.4 geçişleri, 8 yuvalı `SQLITE_SHM_*` / 32 KiB yuvarlaması ve `SQLITE_SYNC_*` bit maskeleri |
| **Toplamalar, bağlama ve Bloom filtreleri** | `aggregate_context_api`, `aggregate_window_fn_api`, `autoincrement_register_api`, `backup_attach_api`, `bind_clear_api`, `bind_parameter_count_api`, `bind_parameter_index_api`, `bind_parameter_name_api`, `bind_pointer_destructor_api`, `bloom_filter_api`, `clear_bindings_api` | `sqlite3_aggregate_context` yuvaları, `xStep`/`xFinal`/`xValue`/`xInverse` kancaları, monotonik `AUTOINCREMENT`, yedekleme tutamacı doğrulaması, parametre sayısı/dizini/adı/işaretçi yıkıcı/temizleme API'leri ve Bloom FPR buluşsalları |
| **B-tree dengeleme, konumlandırma işlemleri ve meşgul geri çekilmesi** | `btree_balance_invariant`, `btree_balance_strategy`, `btree_seek_op_codes`, `busy_retry_policy`, `carray_vtab_api` | 7 B-tree değişmezi, `balance_quick`/`deeper`/`nonroot` strateji seçimi, `EQ`/`GE`/`LE`/`GT`/`LT` konumlandırma ters çevirmeleri, 12 adımlı meşgul yeniden deneme çizelgesi ve `carray()` sanal tablo filtreleri |
| **PRAGMA kapıları ve boyutlandırma** | `application_id_pragma`, `auto_vacuum_pragma`, `automatic_index_pragma`, `cache_size_pragma`, `case_sensitive_like_pragma`, `cell_size_check_pragma`, `compile_options_pragma` | Ofset-68 BE `application_id`, `auto_vacuum` boş veritabanı kuralı, `automatic_index` planlayıcı kapısı, `-2000` KiB / sayfa `cache_size`, ASCII `LIKE` harf katlaması, `cell_size_check` `SQLITE_CORRUPT` ve `compile_options` kullanılabilirliği |
| **SQL ifadeleri, sütunlar ve çakışmalar** | `between_op_api`, `case_when_api`, `char_fn_api`, `check_tri_valued_api`, `column_count_api`, `column_decltype_api`, `column_origin_name_api`, `column_type_api`, `compound_select_api`, `concat_ws_fn`, `conflict_clause_api` | Üç değerli `BETWEEN`/`CHECK` (`275`), `CASE` biçimleri, `char`/`unicode`/`hex`/`unhex`, sütun sayısı/decltype/köken/tür zorlamaları, `UNION`/`INTERSECT`/`EXCEPT`, `concat_ws` NULL atlama ve `ON CONFLICT` eylemleri |

#### `d..j` tek dosyalı katalogları {#d-j-single-file-catalogues}

| Grup | Kapsanan kataloglar | Yüzey |
| --- | --- | --- |
| **Bağlantı içgözlemi, hatalar ve bellek serbest bırakma** | `data_count_api`, `db_cacheflush_api`, `db_filename_api`, `db_readonly_api`, `db_release_memory_per_conn_api`, `dbpage_writeguard_api`, `dbstatus_op_codes`, `error_offset_api`, `error_str_api`, `expanded_sql_api` | `sqlite3_data_count` aşamaları, kirli sayfa `cacheflush`, şema dosya adları ve salt okunur nedenleri, bağlantı başına bellek serbest bırakma, `dbpage` yazma korumaları, 13 `SQLITE_DBSTATUS_*` kodu, hata bayt ofsetleri ve `errstr` tabloları ile `sql`/`expanded_sql`/`normalized_sql` yaşam süreleri |
| **PRAGMA kapıları, günlük modları ve artımlı vacuum** | `data_version_pragma`, `defer_foreign_keys_pragma`, `foreign_keys_pragma`, `freelist_count_pragma`, `incremental_vacuum_api`, `journal_mode_pragma_api`, `journal_mode_transition`, `journal_size_limit_api` | `data_version` değişiklik algılaması, `foreign_keys` / `defer_foreign_keys` onay kapıları, `freelist_count` parçalanma ve vacuum önerisi, `incremental_vacuum(N)` adım korumaları, altı `journal_mode` profili, münhasır kilit geçiş planlaması ve `journal_size_limit` kesmesi |
| **DDL/DML, yabancı anahtarlar, görünümler ve çakışma fiilleri** | `declared_type_parser_api`, `drop_modules_keepset_api`, `drop_view_api`, `fk_trigger_interaction`, `fkey_check_api`, `insert_on_conflict_api` | >19 basamak doygunluklu `(N, M)` bildirilen tür ayrıştırıcısı, `sqlite3_drop_modules` tutma kümeleri, `DROP VIEW [IF EXISTS]` denetimleri, 7 aşamalı tetikleyici/FK yazma sıralaması, `PRAGMA foreign_key_check` satırları ve `INSERT OR` çakışma fiilleri (`1..5`) |
| **İfadeler, planlayıcı ipuçları, değişmezler ve tanımlayıcı karmalama** | `date_modifier_grammar`, `expr_affinity_resolver`, `expr_collation_carry`, `expr_in_subquery_api`, `float_literal_guard`, `hash_api`, `index_hint_api`, `index_scan_hint_api` | Tarih-saat birimleri/değiştiricileri, §4.2 ifade yakınlığı ve `COLLATE` önceliği, `IN` alt sorgusu somutlaştırma stratejileri, REAL ile INTEGER değişmez sınıflandırması, büyük/küçük harfe duyarsız `HashTable`, `INDEXED BY`/`NOT INDEXED` ipuçları ve tarama ipucu bit maskeleri |
| **SQL işlevleri, JSON toplamaları, FTS5 ve sanal tablolar** | `format_fn`, `fts5_auxiliary_api`, `fts5_offsets_fn_api`, `generate_series_vtab`, `glob_pattern_api`, `iif_three_arg_fn`, `json_group_array_fn`, `json_group_object_fn` | `printf`/`format` `%q`/`%Q` belirteçleri, 13 FTS5 yardımcı geri çağırımı ve `offsets()` eşleşme işlemesi, `generate_series` varsayılanları/yönleri, `LIKE`/`GLOB` ön ek aralığı indirgemeleri, üç değerli `iif()` ve `'J'` alt türü `json_group_array`/`json_group_object` biriktiricileri |

#### `j..r` tek dosyalı katalogları {#j-r-single-file-catalogues}

| Grup | Kapsanan kataloglar | Yüzey |
| --- | --- | --- |
| **JSON1, anahtar sözcükler, SQL işleçleri ve NULL/sayısal yardımcılar** | `json_patch_merge_api`, `json_tree_vtab_api`, `keyword_check_api`, `like_escape_clause_api`, `limit_clause_validator`, `null_op_api`, `null_safe_compare_op_api`, `nullif_coalesce_api`, `numeric_affinity_coerce_api`, `numeric_literal_parser_api` | RFC 7396 JSON birleştirme-yama kuralları, `json_each`/`json_tree` 8 sütunlu gezgini, 147 SQLite anahtar sözcüğü, `LIKE ESCAPE` doğrulaması, `LIMIT`/`OFFSET` taşma korumaları, `IS`/`IS DISTINCT FROM`, `NULLIF`/`COALESCE`/`IFNULL`, NUMERIC yakınlık zorlamaları ve ondalık/`0x`/`0b`/bilimsel değişmez ayrıştırması |
| **Harmanlamalar, sıralama, bayt uzunlukları ve PRNG yerleşikleri** | `nocase_ascii_fold`, `nocase_icu_compat_api`, `octet_length_fn`, `order_by_term_api`, `random_bytes_stream_api`, `random_vtab_api` | ASCII `NOCASE` harf katlaması ve ICU ilke ayrımı, `octet_length()` seri genişlikleri (`Int64.MIN` dahil), `ORDER BY` `NULLS FIRST`/`LAST` ve sütun dizini sınırları, `sqlite3_randomness` otomatik tohumlama/yeniden tohumlama akışı ile `random()`/`randomblob(n)` kırpması |
| **PRAGMA kapıları, anahtarları ve dayanıklılık ilkeleri** | `legacy_alter_table_pragma`, `legacy_file_format_pragma`, `locking_mode_pragma`, `pragma_analysis_limit_api`, `pragma_foreign_keys_toggle`, `pragma_optimize_api`, `pragma_query_only_api`, `pragma_synchronous_mode`, `query_only_pragma`, `read_uncommitted_pragma` | `legacy_alter_table` yeniden adlandırma dönüşümleri, şema biçimi `1..4`, `locking_mode` SHM'siz WAL ve tembel geçişler, `analysis_limit`, ertelenmiş `foreign_keys` değişimleri, `optimize` bit maskeleri, `query_only` `SQLITE_READONLY` (`8`) kapıları, `synchronous` `OFF`..`EXTRA` ve `read_uncommitted` WAL kuralları |
| **Bellek, sayfa önbelleği, mmap, yedekleme hız ayarı ve geri yazma** | `lookaside_two_size_api`, `mmap_size_pragma`, `online_backup_rate`, `page_cache_sizing_api`, `page_count_pragma`, `page_write_back_budget_api`, `pragma_mmap_size_api` | Bölünmüş küçük/büyük lookaside havuzları, `mmap_size` sayfa yuvarlaması ve tavanları, `sqlite3_backup_step` hız ayarı/tahmini tamamlanma süresi (ETA), `-2000` KiB `cache_size` boyutlandırması, `page_count` ikinin kuvveti denetimleri (`512..65536`) ve belirteç kovası asenkron geri yazma bütçeleri |
| **Açma/hazırlama bayrakları, mutex'ler, ilerleme tikleri ve salt okunur modlar** | `mutex_class_api`, `open_v2_flags_api`, `prepare_tail_api`, `prepare_v3_flags_api`, `progress_handler_api`, `readonly_db_detect`, `readonly_shm_mode_api` | 14 `SQLITE_MUTEX_*` sınıfı, 11 `SQLITE_OPEN_*` bayrağı ve çakışma denetimleri, çok deyimli SQL yorum/boşluk kuyruk gezgini, `SQLITE_PREPARE_*` sabitleme bayrakları, `sqlite3_progress_handler` tikleri (`SQLITE_INTERRUPT = 9`), 7 genişletilmiş `SQLITE_READONLY_*` kodu ve salt okunur `-shm` yedek çözümlemesi |

#### `r..z` tek dosyalı katalogları {#r-z-single-file-catalogues}

| Grup | Kapsanan kataloglar | Yüzey |
| --- | --- | --- |
| **Tetikleyiciler, PRAGMA'lar, dayanıklılık ve geçici/WAL ayarları** | `recursive_trigger_pragma`, `schema_cookie_api`, `secure_delete_api`, `secure_delete_pragma`, `synchronous_pragma`, `temp_store_policy`, `temp_store_pragma`, `trigger_recursion_limit`, `user_version_pragma`, `vacuum_truncate_api`, `wal_autocheckpoint_pragma` | Özyinelemeli tetikleyici derinlik kapıları ve `SQLITE_TOOBIG` (`18`), `u32` şema çerezi geçersiz kılması, `secure_delete` `OFF`/`ON`/`FAST` (`3.31.0`), `synchronous` WAL/geri alma riskleri, `temp_store` çözümlemesi, ofset-60 `user_version` göçleri, `VACUUM` kesme planları ve 1000 çerçevelik `wal_autocheckpoint` |
| **Deyim yaşam döngüsü, scanstatus, telemetri ve işlem durumu** | `scanstatus_v2_op_codes`, `stmt_busy_api`, `stmt_expired`, `stmt_isexplain_api`, `stmt_readonly_api`, `stmt_status_op_codes`, `system_errno_api`, `total_changes64_api`, `trace_v2_payload_api`, `txn_state_api`, `update_hook_payload` | 8 `SQLITE_SCANSTAT_*` ve 9 `SQLITE_STMTSTATUS_*` işlem kodu, `stmt_busy`/`expired`/`isexplain`/`readonly` sondaları, POSIX/Windows errno sınıfları, 32-bit doygunluklu 64-bit değişiklik sayaçları, `SQLITE_TRACE_*` maskeleri, çok şemalı `txn_state` yükseltmeleri ve `update_hook` kapsamları |
| **Planlayıcı, istatistikler, alt sorgular, sıralayıcılar ve VDBE alt programları** | `returning_clause_shape`, `scan_direction_api`, `sorter_config_api`, `stat1_schema_api`, `stat4_sample_api`, `stat4_sample_blob`, `subquery_coroutine_api`, `subquery_materialization_api`, `truncate_optimization`, `union_all_flatten_api`, `vdbe_subprogram_api` | `RETURNING` öncesi/sonrası görüntüleri, `ASC`/`DESC` ters taramaları, K-yollu sıralayıcı taşma ve birleştirme geçişleri, `sqlite_stat1`/`sqlite_stat4` satırları ve blob'ları, eşyordam verim/sürdürme dengesi, düzleştirme/somutlaştırma/eşyordam stratejileri, `DELETE` kesme engelleyicileri, `UNION ALL` düzleştirmesi ve VDBE alt program yığınları |
| **Değerler, kodlama, oluşturucular, SQL işlevleri ve URI parametreleri** | `regexp_fn_api`, `result_subtype_api`, `serial_type_api`, `sqlite3_str_builder_api`, `string_agg_fn`, `text_to_int_strict_api`, `unixepoch_fn`, `uri_param_decode_api`, `utf8_validator`, `value_frombind_api`, `value_pointer_type_api` | `regexp(pat, subj)` kancası, `'J'`/`'B'` alt türleri ve `SUBTYPE_NOCHANGE`, kayıt seri türleri `0..13+`, `sqlite3_str` UTF-8/`TOOBIG` oluşturucusu, `string_agg`, katı `Int64` ve URI parametresi ayrıştırması, `unixepoch()`, RFC 3629 UTF-8 doğrulaması, `frombind` denetim etiketleri ve türlendirilmiş `value_pointer` eşleştirmesi |
| **C-API yapılandırması, yetkilendirme, anlık görüntüler, VFS saati/PRNG ve zeroblob'lar** | `set_authorizer_codes`, `shared_cache_api`, `snapshot_get_open_api`, `soft_int_api`, `sqlite_db_config_op`, `sqlite_version_fmt`, `vfs_xcurrenttime_api`, `vfs_xrandomness_api`, `vfs_xsleep_api`, `zeroblob_fill_api` | 33 yetkilendirici eylem kodu, kullanımdan kaldırılmış paylaşımlı önbellek ve yumuşak heap sarmalayıcıları, WAL anlık görüntü tuz karşılaştırmaları, 20 `SQLITE_DBCONFIG_*` anahtarı (`1000..1019`), `3045002` sürüm biçimlendirmesi, VFS `xCurrentTimeInt64`/`xRandomness`/`xSleep` ve `zeroblob` somutlaştırma bölgeleri |
| **Sanal tablo protokolleri, dosya denetimi işlem kodları ve SHM bariyerleri** | `vtab_constraint_ops`, `vtab_distinct_api`, `vtab_in_first_next_api`, `vtab_nochange_api`, `vtab_overload_function_api`, `vtab_rename_api`, `vtab_savepoint_methods`, `vtab_update_api`, `xfilecontrol_opcodes`, `xshm_barrier_doc` | 16 `SQLITE_INDEX_CONSTRAINT_*` işlemi, `DISTINCT` kipleri `0..3`, akışlı `vtab_in_first`/`_next`, `vtab_nochange` atlama kararları, `xFindFunction` aşırı yüklemeleri, `xRename`, `xSavepoint`/`xRelease`/`xRollbackTo`, `xUpdate` sınıflandırması, 40 `SQLITE_FCNTL_*` işlem kodu ve `MoSeqCst` `xShmBarrier` çitlemesi |

## Gözlemlenebilirlik {#observability}

`core.database.sqlite.native.observability` dört modül genelinde bağımsız telemetri ilkeleri sunar: `metric` (`MetricObsCounter`, `MetricObsGauge` ve kümülatif sayımlar ile kantil tahminlerine sahip gecikme kovalı `MetricObsHistogram`), `registry` (`MetricRegistry` ve `register_defaults`), `exporter` (`PrometheusExporter`, `JsonLineExporter` ve `otlp_export` üzerinden `SqliteOtlpExporter`) ve `span` (`TraceCtx`, `TracingSpan` ve `BufferingSink`). L0–L7 katmanları genelinde otomatik `core.tracing` aralık yayımı ve `core.metrics` sayaçları henüz motor yürütme yollarına bağlanmamıştır.

## Katalog envanteri {#catalogue-inventory}

Sekiz yürütme katmanına ek olarak loom, geniş bir *katalog* modülü kümesi
içerir — bunlar SQLite'ın yüzey alanının saf veri ve yüklem tanımlarıdır.
Her katalog iyi bilinen bir özelliği (bir pragma, bir C-API giriş noktası,
yerleşik bir SQL işlevi veya bir işlem kodu ailesi) türlendirilmiş toplam
türleri, sınıflandırıcılar ve saf yardımcılar olarak kodlar; böylece
planlayıcı, VDBE ve API katmanları bunlara doğrudan atıfta bulunabilir ve
uyumluluk paketleri somut kodları ve varsayılanları sabitleyebilir.

Kataloglar konuya göre düzenlenmiştir:

| Konu | Temsili modüller |
|------|------------------|
| **C-API yüzeyi** | `prepare_v3_flags_api`, `bind_pointer_destructor_api`, `value_pointer_type_api`, `db_filename_api`, `db_readonly_api`, `expanded_sql_api`, `stmt_busy_api`, `stmt_isexplain_api`, `txn_state_api`, `error_offset_api`, `error_str_api`, `system_errno_api`, `total_changes64_api`, `keyword_check_api`, `progress_handler_api`, `db_cacheflush_api`, `value_frombind_api`, `result_subtype_api`, `bind_*_api`, `column_*_api`, `vfs_*_api` |
| **PRAGMA'lar** | `temp_store_pragma`, `synchronous_pragma`, `secure_delete_pragma`, `cache_size_pragma`, `mmap_size_pragma`, `automatic_index_pragma`, `foreign_keys_pragma`, `defer_foreign_keys_pragma`, `query_only_pragma`, `cell_size_check_pragma`, `legacy_alter_table_pragma`, `legacy_file_format_pragma`, `application_id_pragma`, `user_version_pragma`, `freelist_count_pragma`, `page_count_pragma`, `data_version_pragma`, `auto_vacuum_pragma`, `journal_mode_pragma_api`, `locking_mode_pragma`, `read_uncommitted_pragma`, `compile_options_pragma`, `wal_autocheckpoint_pragma`, `recursive_trigger_pragma`, `case_sensitive_like_pragma` |
| **SQL işleçleri ve yerleşik işlevler** | `glob_pattern_api`, `regexp_fn_api`, `between_op_api`, `null_op_api`, `null_safe_compare_op_api`, `unixepoch_fn`, `iif_three_arg_fn`, `format_fn`, `octet_length_fn`, `concat_ws_fn`, `string_agg_fn`, `json_group_array_fn`, `json_group_object_fn`, `json_tree_vtab_api` |
| **Sanal tablo arayüzleri** | `carray_vtab_api`, `generate_series_vtab`, `vtab_savepoint_methods`, `vtab_in_first_next_api`, `vtab_nochange_api`, `vtab_distinct_api`, `vtab_collation`, `vtab_overload_function_api`, `vtab_rename_api`, `vtab_update_api`, `dbpage_writeguard_api` |
| **Planlayıcı ve VDBE ilkelleri** | `subquery_materialization_api`, `union_all_flatten_api`, `aggregate_window_fn_api`, `expr_in_subquery_api`, `expr_collation_carry`, `expr_decorrelation`, `expr_const_folding`, `expr_affinity_resolver`, `where_clause_term_api`, `where_loop_cost_model`, `index_scan_hint_api`, `index_key_sort_api`, `bitvec_api`, `sorter_config_api`, `vdbe_register_model`, `vdbe_subprogram_api`, `prefix_like_opt`, `query_invariant_hoist`, `pushdown_filter_api`, `keyword_conflict_table` |
| **Sayfalayıcı, WAL ve B-tree iç yapıları** | `pager_state_machine`, `mmap_region_api`, `checkpoint_frame_range`, `wal_index`, `wal_frame_layout`, `wal2_mode_api`, `walblock`, `journal_header_api`, `journal_size_limit_api`, `subjournal_api`, `hot_journal_detector`, `lookaside_allocator_api`, `lookaside_two_size_api`, `freelist_api`, `overflow_page_api`, `master_btree_meta`, `btree_balance_invariant`, `btree_cell_parse_api`, `btree_seek_op_codes`, `btree_balance_strategy`, `vfs_xshm_methods`, `xshm_barrier_doc`, `xfilecontrol_opcodes`, `xfilter_argv_api`, `lock_modes`, `iocap_flags` |
| **Oturum, değişiklik kümesi ve RBU** | `session_api`, `changeset_iter`, `changegroup`, `rebaser`, `rbu`, `recover`, `changeset_op_codes`, `changeset_apply_policy`, `snapshot_api`, `snapshot_get_open_api`, `snapshot_isolation_api`, `dbpage_vtab_api` |
| **JSON1, FTS5 ve R-tree uzantıları** | `json_path_api`, `json_each_api`, `json1_fn_taxonomy`, `jsonb_binary_format`, `json_patch_merge_api`, `json_subtype`, `fts5_api`, `fts5_auxiliary_api`, `fts5_ranking_api`, `fts5_offsets_fn_api`, `tokenizer_interface_api`, `rtree_index_info`, `rtree_geom`, `bloom_filter_api` |
| **Kodlama, değerler ve harmanlamalar** | `serial_type_api`, `text_encoding`, `utf8_validator`, `affinity_matrix_api`, `numeric_affinity_coerce_api`, `text_to_int_strict_api`, `numeric_literal_parser_api`, `nocase_icu_compat_api`, `nocase_ascii_fold`, `collation_policy_api`, `utf16_codec` |
| **DDL ve DML yüzeyi** | `alter_table_api`, `compound_select_api`, `insert_on_conflict_api`, `update_from_api`, `vacuum_into_api`, `vacuum_truncate_api`, `incremental_vacuum_api`, `truncate_optimization`, `default_value_api`, `unique_constraint_api`, `partial_index_api`, `expr_index_api`, `generated_col_api`, `virtual_column_api`, `cte_api`, `recursive_cte_queue`, `upsert_api`, `returning_clause_api`, `returning_clause_shape`, `case_when_api`, `view_variants_api`, `drop_view_api`, `drop_modules_keepset_api`, `trigger_action_api`, `deferred_fk_api`, `fk_trigger_interaction`, `fkey_check_api`, `check_tri_valued_api`, `having_clause_api`, `nullif_coalesce_api`, `row_value_api`, `limit_clause_validator`, `order_by_term_api`, `window_frame_api`, `window_partition_api`, `full_outer_join_api` |
| **Tanılama ve içgözlem** | `dbstatus_op_codes`, `db_release_memory_per_conn_api`, `stmt_status_op_codes`, `set_authorizer_codes`, `mutex_class_api`, `scanstatus_v2_op_codes`, `scanstatus_v2`, `integrity_walker_api`, `eqp_node_emitter`, `random_vtab_api`, `random_bytes_stream_api`, `printf_api`, `sqlite3_str_builder_api`, `column_origin_name_api` |
| **Ek API ve çalışma zamanı katalogları** | `sqlar_api`, `csv_vtab_api`, `client_data`, `keyword_api`, `extended_codes`, `shm_flags`, `access_flags`, `sync_flags`, `pragma_op_list`, `autovacuum_pages_api`, `cksm_file`, `interrupt_deadline`, `result_codes`, `limits_api`, `pcache_methods`, `mem_methods`, `bind_pointer`, `value_api`, `context_api`, `hooks_api` |

SQLite dizgi oluşturucusu baytları sayar. Bir ekleme sınırını aşarsa
oluşturucu önceki içeriği korur ve `SQLITE_TOOBIG` bildirir. Sonraki
eklemeler `reset` çağrılana kadar bu hatayı korur. Bu hem metin eklemeleri
hem de yinelenen tekil baytlar için geçerlidir.

Gömülü NUL'lar veya geçersiz UTF-8 dahil olmak üzere bayt listesinin
sahipliğini almak için `finish_bytes` kullanın. Bir metin sonucu okumak
için `finish` kullanın. Biriken baytları doğrular ve geçersiz UTF-8 için
`FErr(SQLITE_MISMATCH)` döndürür.

## Katman katman dosya envanteri {#layer-by-layer-file-inventory}

| Katman | Öne çıkanlar |
|--------|--------------|
| **L0 VFS** | `posix_vfs.vr`, `win32_vfs.vr`, `file_vfs.vr`, `memdb_vfs.vr`, `mock_vfs.vr`, `locking.vr`, `shm.vr`, `clock.vr`, `registry.vr`, `vfs_protocol.vr` |
| **L1 Sayfalayıcı** | `pager.vr`, `actor.vr`, `page_cache.vr`, `db_header.vr`, `recovery.vr`, `checkpointer.vr`, `savepoint.vr`, `snapshot.vr`, `wal_*.vr`, `journal/` |
| **L2 Kayıt** | `record.vr`, `varint.vr`, `affinity.vr`, `collation.vr`, `type_coercion.vr`, `strict.vr` |
| **L3 B-tree** | `btree.vr`, `btree_ops.vr`, `cursor.vr`, `cursor_seek.vr`, `balance.vr`, `overflow.vr`, `page_layout.vr`, `record_compare.vr`, `integrity.vr` |
| **L4 VDBE** | `interpreter.vr`, `opcode.vr`, `program.vr`, `register.vr`, `optimizer.vr`, `cursor_table.vr`, `ssa/` |
| **L5 SQL** | `lexer.vr`, `parser/`, `ast.vr`, `resolver.vr`, `planner.vr`, `access_planning.vr`, `plan_passes.vr`, `cost_annotated.vr`, `codegen.vr`, `compile.vr` |
| **L6 Oturum** | `connection.vr`, `statement.vr`, `statement_lifecycle.vr`, `sql_value.vr`, `sqlite_schema_parser.vr`, `statement_cache.vr`, `schema_cache.vr`, `row_store.vr`, `bridge.vr` |
| **L7 API** | `database.vr`, `transaction.vr`, `backup.vr`, `blob.vr`, `capability.vr`, `hooks.vr`, `hook_registry.vr`, `pragma_api.vr`, `typed_connection.vr` |

## Adlandırma kuralları {#naming-conventions}

Katalog yazarları, içe aktarma grafiğini temiz tutan ve standart kütüphane
türlerinin yanlışlıkla gölgelenmesini önleyen küçük ama sıkı bir
adlandırma disiplini izler:

1. **Ayrılmış adlar — bir katalog türü olarak asla yeniden kullanmayın.**
   `Result`, `Maybe`, `List`, `Map`, `Set`, `Bytes`, `Iterator` ve ayrıca
   varyant kurucuları `Ok`, `Err`, `Some`, `None`. Bir katalog içindeki
   `public type Result is | RNull | RText` bildirimi, her ikisini de içe
   aktaran herhangi bir kardeş modül için `core.Result<T, E>` türünü
   sessizce gölgeler ve alt akıştaki hata mesajı *"Unknown variant
   constructor 'Ok'. Available variants: [RNull, RText]"* olur — gözden
   kaçması kolaydır. `JournalSizeResult`, `OctetLengthResult`,
   `CacheflushResult` gibi proje ön ekli bir ad kullanın.
2. **Modül adları — tekil, snake_case, ≤ 24 karakter.** Modül bir C-API
   yüzeyini yansıtıyorsa `<alan>_<yön>_api` (`prepare_v3_flags_api`,
   `db_release_memory_per_conn_api`), bir özelliği yansıtıyorsa
   `<özellik>_<parça>` (`json_group_array_fn`, `wal_frame_layout`)
   biçimini yeğleyin.
3. **Varyantlar — alan ön ekli.** Kardeş bir modüldeki başka bir `Mode`
   ile bir arada bulunabilecek bir `Mode` numaralandırması ön ekli
   varyantlar alır: `locking_mode_pragma.Mode` için `LmNormal` /
   `LmExclusive`, `journal_mode_pragma_api.JournalMode` için `JmDelete` /
   `JmWal`.
4. **Alt modül adı `mod_`** — doğal ad (`mod`, `module`, `iter`, `next`)
   bir Verum anahtar sözcüğü veya standart kütüphane protokolüyle
   çakıştığında kullanılır — bkz. `concat_ws_fn.fn_`, `format_fn.spec_`.

Bir koruyucu denetim (guardrail) her CI çalıştırmasında katalog ağacını
gezer ve ayrılmış herhangi bir ad yeniden tanımlandığında başarısız olur.

## Derleme ve kapsam {#build-coverage}

| Yüzey | Kapsam |
|-------|--------|
| Kataloglar / türlendirilmiş yüzey | Tüm 8 motor katmanındaki türlendirilmiş katalog modülleri `@test: typecheck-pass` denetimleriyle kapsanır |
| Çalışma zamanı uyumluluk testleri | `l0_vfs/memdb_open_write_read.vr`, `l1_pager/page_roundtrip.vr`, `l2_record/varint_roundtrip.vr`, `l2_record/crc32_vectors.vr` ve `_codegen_regressions/result_match_stdlib_l6_open_memory.vr` dosyalarını kapsayan çalışma zamanı duman testleri |
| C-SQLite'a karşı diferansiyel derlem | Referans C-SQLite ile karşılaştırılan çapraz uygulama SQL fikstürleri (`create+insert+select`, `transaction`, `join+aggregate`, `window+cte`) |
| Başarım kıyaslamaları | Makro veritabanı sorgusu kıyaslama paketi |
| Doğrulama | `@verify` B-tree dengesi ve WAL başlığı değişmezlerini doğrular |

## Derleme hijyeni {#build-hygiene}

İki CI koruyucu denetimi (guardrail) en kritik değişmezleri zorunlu kılar:

1. **Adlandırma hijyeni.** Bir CI koruyucu denetimi
   `core/database/sqlite/native/` dizinini gezer ve herhangi bir katalog
   `{Result, Maybe, List, Map, Set, Bytes, Iterator, Slot, Ok, Err, Some, None}`
   kümesindeki bir ad için `public type X is …` tanımladığında başarısız
   olur — bunların tümü standart kütüphanede yaşar ve yeniden
   tanımlandığında sessizce gölgeler.

2. **VBC (Verum bayt kodu) kod üretimi determinizmi.** Bir CI koruyucu
   denetimi sabit bir fikstür üzerinde iki alt `vtest` süreci başlatır ve
   bayt düzeyinde özdeş (çıkış kodu, stderr) imzalarını doğrular. İki
   süreçli tasarım kasıtlıdır — her alt süreç yeni bir karma tablo tohumu
   alır; dolayısıyla kod üretimi ardışık düzenine yeni eklenen
   sıralanmamış herhangi bir yineleme testi tetikler.

## Bilinen sınırlamalar {#known-limitations}

* **Çok sayfalı sayfalayıcı gidiş-dönüşü** — `memdb_pager_roundtrip.vr`,
  `run-*` yerine `@test: typecheck-pass` olarak bildirilmiştir: çok
  sayfalı gidiş-dönüş kaydedilen kontrolde tamamlanmaz. Tür denetimi bir
  saniyenin altında sürdü, ancak yürütme `main` içindeki ilk `print` dahil
  olmak üzere üç dakika içinde hiçbir çıktı üretmedi. Nedeni henüz
  belirlenmemiştir; bu durum bir sayfalayıcı veya koleksiyon büyümesi
  darboğazını kanıtlamaz.

  Ayrı bir 512.000 öğeli `List<Byte>.push` kontrolü tek haneli saniyeler
  içinde tamamlandı. Karşılaştırmayı şununla yeniden üretin:

  ```bash
  verum run push_512k.vr
  verum run empty_loop_512k.vr
  ```

  Bunlar kaydedilmiş kontrollerdir, başarım garantisi değildir. Tek
  sayfalı `page_roundtrip.vr` kontrolü tamamlanmıştır; çok sayfalı kapsamı
  kanıtlamaz.

* **`PosixVfs`** — `core.sys.common` ve platform sistem çağrısı/`libSystem`
  bağlamaları (`random_bytes`, `current_time`, `file_size`, `truncate`,
  `access`) tarafından desteklenen `file_vfs.{FileVfs as PosixVfs, DatabaseFile as PosixFile}`
  öğelerini yeniden dışa aktarır. `MappedFileShm`, yol etiketli bölgeleri
  süreç yerel belleğinde tutar; WAL dizininin bağımsız süreçler arasında
  işletim sistemi dosya destekli `mmap` paylaşımı kullanılamaz.

* **C-SQLite ile dosya biçimi eşdeğerliği** — bir tanılama donanımı SQLite
  3.x dosyalarını VFS yolu üzerinden açar; öte yandan rastgele harici
  SQLite dosyaları arasında uçtan uca
  `parse_header → schema_walker → SELECT` uyumluluğu kısmidir.

* **VBC yorumlayıcısı `&[T]` parametre zorlaması** — Katman 0 altında
  düşük düzeyli sistem çağrısı köprüleri yazarken, özyineleme sınırları
  ortaya çıkarsa derinlemesine iç içe `&[Byte]` dilim zorlamaları yerine
  `&Byte` + açık uzunluk işaretçilerini yeğleyin.

* **Standart kütüphane modüller arası impl bloğu yöntemleri.** VBC kod
  üretiminin `compile_module_items_lenient` işlevi, gövdeleri çağrı
  noktasında kapsamda olmayan modüller arası işlevlere başvuran impl bloğu
  yöntemlerini sessizce düşürebilir. Düşürülen yöntemler modül yükleme
  zamanında şu biçimde uyarılar olarak yüzeye çıkar:

  ```text
  WARN [lenient] SKIP Database.execute: undefined function:
       parse_one (in function Database.execute) — runtime calls to
       this method will panic 'method 'Database.execute' not found
       on value'.  Add the missing dependency to the caller's mount
       list or fix the cross-module reference in Database stdlib.
  ```

  Geçici çözüm: eksik modülü tüketicinin `mount` listesine ekleyin
  (örneğin, `mount core.database.sqlite.native.l7_api.*` yanında
  `mount core.database.sqlite.native.l5_sql.{parse_one}`).

## Ayrıca bkz. {#see-also}

- [`Loom — SQLite motoru derinlemesine incelemesi`](./database-sqlite-architecture)
  — L0'dan (VFS) L7'ye (genel API) sekiz katmanlı yığının katman katman
  incelenmesi, her yukarı sınırın taşıdığı gerçek sözleşmeler ve motorun
  yanında duran katalog yüzeyi.
- [`core.database.postgres`](./database-postgres) — saf Verum PostgreSQL
  v3 sürücüsü: SCRAM-SHA-256, genişletilmiş protokol, afin
  `PgTransaction`, sorgu iptali, LISTEN/NOTIFY, COPY akışı.
- [`core.database.mysql`](./database-mysql) — saf Verum MySQL 8.0 ikili
  protokol sürücüsü: `caching_sha2_password`, `COM_STMT_PREPARE`
  hazırlanmış deyimleri, afin `MysqlTransaction`.
- [`stdlib/encoding`](/tr/docs/stdlib/encoding) — varint kodeğinin
  yaşadığı yer.
- [`stdlib/runtime`](/tr/docs/stdlib/runtime) — sayfalayıcı aktörü
  tarafından kullanılan denetleyici ağacı ilkelleri.
- [`stdlib/mem`](/tr/docs/stdlib/mem) — sayfa önbelleğini destekleyen CBGR
  arenası.
