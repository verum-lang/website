---
sidebar_position: 43
title: "core.database.mysql — saf Verum MySQL 8 sürücüsü"
description: "MySQL 8 ikili protokolünün saf Verum gerçekleştirimi — libmysqlclient yok, FFI ara katmanı yok. Afin işlemler, COM_STMT_PREPARE/EXECUTE hazırlıklı deyimleri, caching_sha2_password kimlik doğrulaması, GTID küme cebiri ve binlog CDC akışı."
status: partial
status_detail: "Katman 5 (alan). core-tests/database/mysql içindeki yorumlayıcı kapsamı auth/caching_sha2, adapter, async_binlog, async_binlog_consumer, async_connection, async_pool, async_prepared_session, async_typed_database, binlog, binlog_rows, config, connection, decimal_codec, error, gtid, json_binary, load_data_csv, pool, prepared, stmt_cache, transaction, typed_database, typed_prepared, typed_row, wkb_decoder ve wire/{backend, frame, frontend, types} paketlerini içerir; canlı asenkron binlog akışı ve ağ yolları ayrı doğrulama gerektirir."
locale: "tr"
canonicalId: "stdlib/database-mysql"
canonicalSha256: "9431cf65d8caeddf"
slug: "/tr/docs/stdlib/database-mysql"
---

# `core.database.mysql` — saf Verum MySQL 8 sürücüsü {#core-database-mysql-pure-verum-mysql-8-driver}

**Katman 5 (`domain`) — Saf Verum MySQL 8.0 ikili protokol sürücüsü**

`core.database.mysql` — kod adı **spindle (mysql arka ucu)** —
MySQL 8.0 ikili protokolünün saf Verum gerçekleştirimidir. Kodlayıcısı ve
kod çözücüsü bir `libmysqlclient` FFI ara katmanı kullanmaz. Bu durum, alttaki
[ağ çalışma zamanının](./net.md) bağımlılıklarını ortadan kaldırmaz.

Bağdaştırıcı, işleyici kodunun SQLite / Postgres / MySQL arka uçları arasında
taşınabilir olması için `core.database.common.protocol` içinde tanımlanan
satıcılar arası protokolleri (`Adapter`, `Connection`, afin `Transaction`,
`Pool`, `Row`, `Params`) gerçekleştirir — bkz.
[satıcılar arası yetenek tablosu](./database#postgres-mysql-parity-surface).

## Bir MySQL sürücü yüzeyi seçme {#choosing-a-mysql-driver-surface}

| Gereksinim | Kullanılacak | Birincil yüzey |
| --- | --- | --- |
| Eşzamanlı sorgular, `caching_sha2_password` kimlik doğrulaması ve açık havuzlama | `core.database.mysql.{connection, pool}` | `MysqlConfig`, `connect`, `MysqlConnection`, `MysqlPool`, `MySimpleQueryResult` |
| Engelleyici olmayan eşzamansız bağlantılar, havuzlar, önbellekli hazırlıklı oturumlar ve türlü tutamaçlar | `core.database.mysql.{async_connection, async_pool, async_prepared_session, async_typed_database}` | `AsyncMysqlConnection`, `AsyncMysqlPool`, `AsyncMysqlPreparedSession`, `async_mysql_database_from_pool` |
| Açık veya geri çağırım kapsamlı işlemler, yalıtım düzeyleri ve kaydetme noktaları (savepoint) | `core.database.mysql.transaction` | `with_transaction`, `MysqlTransaction`, `MyTxOpts`, `AsyncMysqlTxScope`, `savepoint` |
| Parametreli ikili protokol hazırlıklı deyimleri (`COM_STMT_PREPARE` / `EXECUTE`) | `core.database.mysql.{prepared, stmt_cache, typed_prepared}` | `StmtParam`, `prepare`, `execute_prepared`, `typed_prepared_rows`, `MysqlStmtCache` |
| Toplu `LOAD DATA LOCAL INFILE`, binlog CDC akışı ve GTID denetim noktası takibi | `core.database.mysql.{load_data_csv, binlog, binlog_rows, gtid}` | `load_data_local_async`, `AsyncMysqlBinlogStream`, `attach_table_map_cache`, `GtidSet`, `parse_gtid_set`, `BinlogConfig` |
| MySQL ikili `DECIMAL` ve uzamsal WKB/EWKB → GeoJSON kod çözme | `core.database.mysql.{decimal_codec, wkb_decoder, typed_row}` | `encode_mysql_decimal`, `decode_mysql_decimal_to_bigdecimal`, `decode_wkb`, `decode_geometry_with_srid`, `MysqlTypedRow` |
| SQLite, PostgreSQL ve MySQL arasında taşınabilir, satıcıdan bağımsız kod | [`core.database.common`](./database) | `Adapter`, `Connection`, `Transaction`, `Pool`, `DbError` |

## Hızlı başlangıç {#quick-start}

### Saf yapılandırma oluşturucu (veritabanı sunucusu olmadan çalıştırılabilir) {#pure-mysql-config}

```verum
mount core.database.mysql.{MysqlConfig};

fn main() {
    let cfg = MysqlConfig.new("localhost", 3306, "alice", "secret", "prod")
        .with_connect_timeout_ms(5000)
        .with_character_set(255);
    let dev = MysqlConfig.local_dev();
    let label = cfg.target_label();
    assert(label.contains("localhost"));
    assert(!dev.target_label().is_empty());
    print(f"mysql config ok: {label}\n");
}
```

### Bağlanma ve sorgu çalıştırma {#connecting-and-querying}

```verum
mount core.database.common.error.DbError;
mount core.database.mysql.{MysqlConfig, connect};

fn ping_mysql() -> Result<(), DbError> {
    let cfg = MysqlConfig.new("localhost", 3306, "alice", "secret", "prod")
        .with_connect_timeout_ms(5000)
        .with_character_set(255);
    let mut conn = connect(&cfg)?;
    let _ = conn.simple_query(&"SELECT 1")?;
    Result.Ok(())
}
```

## Mimari katmanlar {#architectural-layers}

```
┌─────────────────────────────────────────────────────────────┐
│ L7  PUBLIC API           MysqlConnection, MysqlTransaction   │
├─────────────────────────────────────────────────────────────┤
│ L6  SESSION              prepared statements (binary proto)  │
├─────────────────────────────────────────────────────────────┤
│ L5  COMMANDS             COM_QUERY / COM_STMT_PREPARE /      │
│                          EXECUTE / CLOSE / RESET / PING       │
├─────────────────────────────────────────────────────────────┤
│ L4  AUTH                 caching_sha2_password (default)     │
├─────────────────────────────────────────────────────────────┤
│ L3  WIRE FRAMES          MysqlPacket (length-prefixed)        │
├─────────────────────────────────────────────────────────────┤
│ L2  TLS                  via core.net.tls                     │
├─────────────────────────────────────────────────────────────┤
│ L1  TCP                  via core.net.tcp.TcpStream           │
└─────────────────────────────────────────────────────────────┘
```

## Bağlantı açma {#opening-a-connection}

```verum
mount core.database.mysql.{MysqlConfig, MysqlConnection, connect};

// `new` beş bağlantı alanını konumsal olarak alır.
let cfg = MysqlConfig.new("localhost", 3306, "alice", "secret", "prod")
    .with_connect_timeout_ms(5000);

// `with_character_set` bir ad değil SAYISAL karşılaştırma (collation) kimliği alır —
// varsayılan değer 255 (utf8mb4_0900_ai_ci) olur.
let cfg = cfg.with_character_set(255);

// Ya da tek kullanımlık yerel bir örnek için:
let cfg = MysqlConfig.local_dev();

let mut conn = connect(&cfg)?;
let result = conn.simple_query(&"SELECT 1")?;
```

Sahiplenilmiş bir `MysqlConfig`, `Send` protokolünü gerçekleştirir ve bağlantıyı
açan iş parçacığına taşınabilir.

`core.database.mysql.async_connection.connect(&cfg, capacity).await`, kimlik
doğrulamasından sonra bir tutamaç döndürür. Klonları, sunucu selamlamasından
gelen bağlantı kimliğini paylaşır. Çalışan (worker), sunucunun etkilenen satır
sayısını korur. `cancel_running_query().await`, özgün kimlik bilgilerini
kullanarak ikinci bir bağlantı açar ve bu kimlikle `KILL QUERY` gönderir.
`close().await` ise birincil oturum üzerinden `COM_QUIT` gönderir.

`with_connect_timeout_ms`, TCP bağlantı bütçesini milisaniye cinsinden ayarlar.
Varsayılan 10.000’dir. Süresi dolan bir bağlantı girişimi `TpConnect` aşamasıyla
`DbError.TimedOut` döndürür. Reddedilen bir bağlantı `CekConnectRefused`
nedeniyle `DbError.ConnectionFailed` döndürür.

`AsyncMysqlPool.launch`, pozitif bir üst sınır ile sıfır ve bu üst sınır
arasında bir alt sınır kabul eder. Sıfır alt sınır boş bir havuz başlatır ve
ilk bağlantıyı ödünç alma (checkout) anına erteler. Geçersiz bir boyut,
bağlantı açmadan önce `ASYNC_POOL` bağdaştırıcı hatasını döndürür.

Eşzamanlı `MysqlPool` ödünç almaları açık bir sağlıklı bırakma veya atma
(discard) serbest bırakması gerektirir. `AsyncMysqlPoolGuard` kanal tabanlı
farklı bir geri dönüş yolu kullanır; afin sahiplik otomatik temizlemeyi
kurmaz. Bkz.
[bağlantı havuzları ve serbest bırakma](./database#connection-pools-and-release).

`async_mysql_database_from_pool(pool)`, bir
`Database<AsyncMysqlPool, DbReadWriteTx>` döndürür. `begin().await` veya
`begin_with_opts(&opts).await` çağrıları için `core.database.mysql` içinden
`AsyncMysqlTransactions`ı bağlayın (`mount`). Her ikisi de bir
`AsyncMysqlTxScope` döndürür. Deyimleri `tx.conn_ref()` üzerinde çalıştırın ve
kapsamı `tx.commit().await` veya `tx.rollback().await` ile sonlandırın.

`query_simple` için `AsyncMysqlReadDatabase`, `execute_simple` için
`AsyncMysqlWriteDatabase` bağlayın. Bir `DbRead` tutamacı satırları
sorgulayabilir. Bir işlem başlatmak `CanTx`, yazma işlemi gerçekleştirmek
ise `CanWrite` gerektirir.

Basit bir sorgu çalıştırmak `MySimpleQueryResult` döndürür. Satırları sunucu
sırasıyla ödünç almak için `result.rows()` çağrısı yapın. Eşleşen satırı
olmayan bir sorgu boş bir liste döndürür.

## Afin `MysqlTransaction` {#affine-mysqltransaction}

`MysqlTransaction`, `@must_consume` gereksinimi olmadan `affine` olarak
bildirilmiştir: en fazla bir tüketen kullanıma izin verir. Çağırıcılar elle
başlatılan işlemleri `commit_tx` veya `rollback_tx` aracılığıyla açıkça
sonlandırmalı ve döndürülen hatayı işlemelidir. Bu niteleyici, unutulan her
sonlandırıcı çağrıyı reddetmez veya kapsam çıkışında otomatik temizleme kurmaz.
Bkz. [işlem sahipliği ve temizleme sınırları](./database#affine-transaction).

`with_transaction`, sıradan bir `Ok` geri çağırma sonucunda işlemeyi (commit)
dener; `Err` durumunda ise geri alma (rollback) da başarısız olsa bile özgün
gövde hatasını koruyarak en iyi çabayla geri almayı dener. Bir panik veya
iptal koruyucusu kurmaz. Sonlandırıcı çağrılar hata durumunda bile belirteci
(token) tüketir; yeniden kullanmadan önce bağlantıyı kurtarın veya atın.
MySQL’e özgü seçenekler aşağıdadır:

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
    c.execute(&"INSERT INTO orders (id, total) VALUES (1, 100)")?;
    c.execute(&"UPDATE accounts SET balance = balance - 100 WHERE id = 1")?;
    Result.Ok(())
})?;
```

`MyTxOpts`, alanlarını gizli tutar ve tek bir işlem için yalıtım düzeyini ve erişim modunu `my_tx_opts_default()`, `.with_isolation(...)` ve `.with_mode(...)` aracılığıyla seçer:

| Seçenek | Değerler |
|---|---|
| `isolation: MyTxKind` | `MyTkRepeatableRead` (sürücü varsayılanı), `MyTkReadCommitted`, `MyTkReadUncommitted`, `MyTkSerializable` |
| `mode: MyAccessMode` | `MyAmReadWrite` (varsayılan), `MyAmReadOnly` |

`MyTxOpts.begin_statements()` iki komutu yürütme sırasıyla döndürür.
Örneğin, seri hale getirilebilir salt okunur seçenekler
`SET TRANSACTION ISOLATION LEVEL SERIALIZABLE` komutunun ardından
`START TRANSACTION READ ONLY` komutunu üretir. Eşzamanlı sürücü aynı bağlantı
üzerinde ikinci komutu göndermeden önce ilk yanıtı bekler. Eşzamansız sürücü
her iki adımı tek bir aktör isteğinde gerçekleştirir. Her ikisi de yalnızca
sunucu iki komutu da kabul ettikten sonra bir işlem tutamacı döndürür.
Yalıtım ayarı yalnızca bir sonraki işlem için geçerlidir.
[MySQL işlem özellikleri](https://dev.mysql.com/doc/refman/8.4/en/set-transaction.html)

## Hazırlıklı deyimler (ikili protokol) {#prepared-statements-binary-protocol}

Yinelenen sorgularda `COM_QUERY` metin protokolünden 3–5× daha hızlıdır
VE parametreli değerler için tek güvenli yüzeydir (metin protokolü birleştirme
SQL enjeksiyonuna davetiye çıkarır).

```verum
mount core.database.mysql.{
    typed_prepared_rows, StmtParam, param_null, param_int, param_text, param_blob, param_double,
};

let stmt = conn.prepare(&"SELECT id, name FROM users WHERE age > ? AND active = ?")?;

let mut params: List<StmtParam> = List.new();
params.push(param_int(18 as Int64));
params.push(StmtParam.SpTinyInt(1));       // BOOL → MY_TYPE_TINY (param_int, SpLongLong / MY_TYPE_LONGLONG üretir)

let result = conn.execute_prepared(&stmt, &params)?;
let rows = typed_prepared_rows(&result, &stmt)?;

conn.close_prepared(&stmt)?;
```

`MysqlStmtCache.lookup(&sql)` ve `invalidate(&sql)` özgün SQL metnini
karşılaştırır. Tırnak içindeki bir değerin içindeki boşluklar anlamlıdır.
`insert(statement)` hazırlıklı deyimin kaydettiği SQL’i kullanır ve yerinden
edilen sunucu tutamacını çağırıcının kapatması için döndürür.

`AsyncMysqlPreparedSession.query_cached` tek bir fiziksel bağlantı için
hazırlıklı deyimleri saklar. Bu bağlantının klonları aynı oturumu
kullanabilir. MySQL `ER_UNKNOWN_STMT_HANDLER` (1243) döndürürse oturum
SQL’i yeniden hazırlar ve özgün parametre değerleriyle bir kez yürütür.
İkinci bir 1243 veya başka herhangi bir yürütme hatası çağırıcıya iletilir.

`StmtParam`, ikili protokol tür kümesini kapsar:

```verum
public type StmtParam is
      SpNull
    | SpTinyInt(Int)         // i8
    | SpShort(Int)           // i16 LE
    | SpLong(Int)            // i32 LE
    | SpLongLong(Int64)      // i64 LE
    | SpDouble(Float64)      // ieee754 double LE
    | SpFloat(Float)         // ieee754 single LE
    | SpString(Text)         // uzunluk kodlu UTF-8
    | SpBlob(List<Byte>);    // uzunluk kodlu ham baytlar
```

`MY_TYPE_*` sabitleri (`MY_TYPE_TINY=0x01`, `MY_TYPE_LONGLONG=0x08`,
`MY_TYPE_VAR_STRING=0xFD`, `MY_TYPE_BLOB=0xFC`, …) alan türü iletim
baytlarını kapsar.

`typed_prepared_rows(&result, &stmt)` her satırı deyim hazırlandığında
kaydedilen sütun türlerini kullanarak dönüştürür. Boş bir sonuç boş bir
liste üretir. `parse_binary_row` tarafından döndürülen tek bir ham satırın
kodunu çözmek için `typed_prepared_row(&row, &column_types)` kullanın.

Paket okuyucu, her değişken genişlikli alan için uzunluk önekini tüketir.
Türlü kod çözücü NULL konumlarını korur, işaretli tam sayı ve IEEE kayan
nokta alanlarını okur ve BLOB içeriklerini bayt olarak döndürür. Bir dizgi
alanı geçerli UTF-8 için metin, diğer girdiler için bayt döndürür. Değer ve
sütun türü sayısı farklı olan bir satır `PREPARED_ROW_ARITY` döndürür.
Yanlış boyutlandırılmış bir sayısal hücre `PREPARED_CELL` döndürür.

Yanlış sayıda parametreyle yapılan bir `execute_prepared` çağrısı
`PARAM_COUNT_MISMATCH` koduyla `DbError.Adapter` döndürür.

CAP_DEPRECATE_EOF duyarlıdır: MySQL 8+ sürümü ColumnDefinitions arasındaki
ara EOF paketlerini atlar; bu nedenle sürücü yalnızca bu yetenek üzerinde
anlaşılmadığında koşullu olarak `recv_packet` ile bir EOF alır.

## Türlü binlog satırlarının kodunu çözme {#decoding-typed-binlog-rows}

`core.database.mysql.typed_row.MysqlTypedRow` binlog sütun değerlerinin
paylaşılan bir dilimini okur. Bir `DecodedRow` elde ettiğinizde
`row.as_slice()` değerini `T.from_mysql_row` işlevine aktarın. Tek bir sütunun
kodunu çözmek için `decode_field<T>(row.as_slice(), index)` çağrısı yapın.
İndisler sıfırdan başlar. Kod çözücü özgün satırın tek sütunlu bir görünümünü
alır. Sıfırın altında veya son sütunun ötesinde bir indis
`MYSQL_TYPED_ROW_DECODE` koduyla `DbError.Adapter` döndürür.

## Uzamsal geometri kod çözme (WKB / EWKB → GeoJSON) {#spatial-geometry-decoding-wkb-ewkb-geojson}

`core.database.mysql.wkb_decoder`, MySQL `GEOMETRY` sütunlarında ve binlog satır olaylarında taşınan ikili geometri değerlerinin kodunu çözerek RFC 7946 GeoJSON `JsonValue` nesnelerine (`Point`, `LineString`, `Polygon`, `MultiPoint`, `MultiLineString`, `MultiPolygon` ve `GeometryCollection`) dönüştürür:

- `decode_wkb(bytes)` ve `decode_ewkb(bytes)`, hem little-endian (`1`) hem big-endian (`0`) bayt sırası başlıklarını (karma bayt sıralı iç içe geometriler dâhil), PostGIS EWKB yüksek bit tür bayraklarını (`EWKB_FLAG_Z`, `EWKB_FLAG_M`, `EWKB_FLAG_SRID`) ve ISO WKB Z/M/ZM ofsetlerini (`+1000`, `+2000`, `+3000`) işler.
- `decode_geometry_with_srid(bytes)`, WKB gövdesinden önceki 4 baytlık little-endian MySQL SRID ön ekini ayrıştırır ve SRID sıfır olmadığında bir EPSG `crs` üyesi ekler (hâlihazırda mevcut olan herhangi bir iç EWKB SRID değerini korur).
- Kesilmiş tamponlar, geçersiz bayt sırası işaretçileri ve bilinmeyen geometri tür kodları `WKB_DECODE` koduyla `DbError.Adapter` döndürür.

## İkili ondalık alanlar {#binary-decimal-fields}

`core.database.mysql.decimal_codec`, `encode_mysql_decimal` ve
`encode_mysql_decimal_from_bigdecimal` aracılığıyla işaretli `Decimal` ve
`BigDecimal` değerlerini bir MySQL `DECIMAL(precision, scale)` alanına yazar.
Her ikisi de `Bool` döndürür. Fazla kesir basamaklarını sıfıra doğru keserler
ve tam sayı kısmı sütun genişliğini aşarsa `false` döndürürler.

`mysql_decimal_byte_length` alan boyutunu bayt cinsinden döndürür; geçersiz bir
bildirim için sıfır döndürür. Duyarlılık 1 ile 65 arasında, ölçek ise 0 ile
30 arasında ve duyarlılığı aşmayacak biçimde değişir.
`decode_mysql_decimal_to_bigdecimal` işaretli katsayıyı ve bildirilen ölçeği
korur. Kesilmiş bir alan, geçersiz bir bildirim veya genişliği için çok büyük
bir basamak grubu `DbError` döndürür. Binlog satır olayları da aynı alan kod
çözücüsünü kullanır. [MySQL DECIMAL depolama biçimi](https://dev.mysql.com/doc/refman/8.4/en/precision-math-decimal-characteristics.html)

## `caching_sha2_password` kimlik doğrulaması {#cachingsha2password-authentication}

`core.database.mysql.auth.caching_sha2` — MySQL 8 varsayılan eklentisi.
Yol:

1. Sunucu ilk El Sıkışma (Handshake) içinde karıştırılmış sınama (challenge) gönderir.
2. İstemci `SHA256(password) XOR SHA256(SHA256(SHA256(password)) ‖ scramble)` değerini hesaplar.
3. Önbelleğe alınmış parola doğrulayıcısına sahip bir sunucu,
   `AuthMoreData(0x03)` ve ardından bir OK paketi döndürebilir.
   `AuthMoreData(0x04)` tam kimlik doğrulaması ister. Sürücü, parolayı TLS
   içinde gönderir veya düz metin bir bağlantıda sunucunun RSA açık
   anahtarını ister.

İlk el sıkışma, sunucunun duyurduğu kimlik doğrulama eklentisini açığa
çıkarır. X.509 kod çözücüsü, DER kodlu bir RSA açık anahtarından işaretsiz
modül ve üssü çıkarır. Bağlantı sürücüsü, kimlik doğrulamasını tamamlamak
için MySQL akış bağdaştırıcısını da gerektirir.

## İletim protokolü yüzeyi {#wire-protocol-surface}

Çerçeve oluşturucular ve ayrıştırıcılar `core.database.mysql.wire` altında yer alır:

| Modül | Yüzey |
|---|---|
| `wire.frame` | `try_parse_packet` bir çerçeve eksik olduğunda `None` döndürür. Tam bir çerçeve için `outcome.into_parts()` paketi ve girdiden tüketilecek bayt sayısını döndürür. `MysqlPacket.sequence()` ve `payload()` sıra baytını ve yükü açığa çıkarır. |
| `wire.frontend` | `handshake_response`, `com_query`, `com_ping`, `com_quit`, `com_init_db`, `com_reset_connection`, `com_stmt_prepare`, `com_stmt_execute`, `com_stmt_close`, `com_stmt_reset`, `auth_switch_response`, `MY_TYPE_*` alan türü baytları ve ikili EXECUTE protokolü için parametre kodlayıcıları |
| `wire.backend` | `parse_initial_handshake`, `parse_ok`, `parse_err`, `parse_auth_switch`, `parse_auth_more`, `parse_column_def`, `parse_stmt_prepare_ok`, `parse_binary_row`, `classify(payload, capabilities) -> ServerPacketKind` |
| `wire.types` | Yetenek bayrakları (`CAP_*`), durum bayrakları (`STATUS_*`), `COM_*` işlem kodları, `SPINDLE_CLIENT_FLAGS` |

Bir paket kod çözücü, etiketini okumadan önce en az başlık uzunluğunu
denetler (`MyFrameError`; `Display`, `Debug`, `PartialEq` ve `Eq` uygular).
Kesilmiş bir başlık için `MyFrameError.FeShort { wanted, available }`
ile eşleyin. Etiket başka bir paket türüne ait olduğunda
`MyFrameError.FeUnexpectedHeader { expected, actual }` her iki iletim
baytını da taşır.

`SPINDLE_CLIENT_FLAGS` yetenek kümesi 11 bayrağın tamamı üzerinde anlaşır:
`CAP_PROTOCOL_41 | CAP_SECURE_CONNECTION | CAP_PLUGIN_AUTH
| CAP_PLUGIN_AUTH_LENENC | CAP_CONNECT_WITH_DB |
CAP_TRANSACTIONS | CAP_LONG_FLAG | CAP_DEPRECATE_EOF |
CAP_MULTI_RESULTS | CAP_MULTI_STATEMENTS | CAP_LOCAL_FILES`.

## Yerel bir infile akışla yükleme {#streaming-a-local-infile}

`load_data_local_async(&conn, &sql, chunk_capacity).await` sağlanan SQL’i
bağlantı aktörüne gönderir ve bir yazıcı döndürmeden önce onayını bekler.
`writer.cancel(&reason).await` çağrısı bu nedeni aktöre iletir ve ayrı bir
iptal yanıtı bekler. Açma sırasında istek posta kutusu veya yanıt kanalı
kapanırsa çağrı `ACTOR_CLOSED` koduyla `DbError.Adapter` döndürür.

## Eşzamansız binlog olaylarını tüketme {#consuming-asynchronous-binlog-events}

`attach_table_map_cache(stream)` mevcut bir akışı sarmalar.
`next_change().await` bir şema geldiğinde `BcTableMap` döndürür. Bir satır
olayı için, eşleşen tablo kimliği bir şemaya sahip olana kadar `BcRowsRaw`,
ardından satırları ve şema anlık görüntüsünü içeren `BcRowsDecoded` döndürür.
Aynı kimlik için daha sonra gelen bir tablo eşlemesi sonraki satırları
yönetir. Daha önce kodu çözülmüş bir değişiklik özgün anlık görüntüsünü
korur. Bir satır kod çözme hatası `BcTerminated` döndürür ve ilgisiz olaylar
özgün yüklerini `BcOther` içinde korur.

## Eşzamansız binlog kapatma {#asynchronous-binlog-shutdown}

Bir `AsyncMysqlBinlogStream` ve klonları tek bir olay akışını tüketir.
`close().await` çağrısı kapatma ister, bekleyen bir soket okumasını keser ve
okunmamış olayları boşaltır. Her klon aynı sonlandırıcı sonucu alır.
`next_event_message()` tarafından zaten bildirilmiş bir sunucu veya kod çözme
hatası `close()` üzerinden de erişilebilir durumdadır. Son tutamacın
bırakılması kapatma ister ve okumayı keser.

Binlog olay kuyruğu dolduğunda çalışan, bir okuyucu yer açana kadar beklemeye
geçer (yield). Olaylar iletim sırasını korur. Yorumlayıcıda boşta duran bir
sunucu soketinden okuma yapmak yine de gönderen iş parçacığını meşgul
edebilir.

## GTID küme cebiri ve göreli konumdan devam ettirilen çoğaltma {#gtid-set-algebra-and-resume-from-offset-replication}

`core.database.mysql.gtid` (`core.database.mysql` üzerinden yeniden dışa
aktarılır), `COM_BINLOG_DUMP_GTID` ve `ET_PREVIOUS_GTIDS` olayları için
kurallı MySQL GTID kümesi ayrıştırmayı, biçimlendirmeyi, küme cebirini ve
ikili tel serileştirmeyi uygular.

```verum
mount core.database.mysql.{
    GtidSet, GnoInterval, GnoIntervalSet,
    parse_gtid_set, format_gtid_set,
    encode_gtid_wire, decode_gtid_wire,
    BinlogConfig, BinlogStartFrom, BfGtidSet,
};

fn resume_binlog_from_gtid(server_id: Int, executed: &Text) -> Result<BinlogConfig, DbError> {
    // Katı ayrıştırma: bozuk UUID veya aralıklarda DbError döndürür
    let gtid_set: GtidSet = parse_gtid_set(executed)?;
    Result.Ok(BinlogConfig.from_gtid_set(server_id, gtid_set))
}
```

| Öğe | İmza / Yöntemler | Notlar |
|---|---|---|
| `GnoInterval` | `new(start, end)`, `singleton(gno)`, `contains(&self, gno)`, `count(&self)` | Bellek içi kapsayıcı `[start, end]` aralığı (`end >= start`); ikili telde yarı açık `[start, end + 1)` aralığına çevrilir |
| `GnoIntervalSet` | `new()`, `is_empty()`, `arity()`, `count()`, `contains(gno)`, `add(iv)`, `clone()` | Kaynak UUID başına sıralı, çakışmayan, azami düzeyde birleştirilmiş aralıklar |
| `GtidSet` | `new()`, `is_empty()`, `arity()`, `count()`, `contains(&uuid, gno)`, `add_gtid(uuid, gno)`, `add_interval(uuid, iv)`, `union(&other)`, `intersect(&other)`, `subtract(&other)`, `clone()` | Tam küme cebirine sahip kurallı UUID-sıralı küme |
| `parse_gtid_set` / `format_gtid_set` | `fn(&Text) -> Result<GtidSet, DbError>` / `fn(&GtidSet) -> Text` | MySQL'in `uuid:1-100:200` metinsel biçimini gidiş-dönüş işler; `GTID_PARSE_BAD_UUID`, `GTID_PARSE_BAD_INTERVAL`, `GTID_PARSE_EMPTY_INTERVAL` ve `GTID_PARSE_MISSING_COLON` hatalarını yüzeye çıkarır |
| `encode_wire` / `decode_wire` | `fn(&GtidSet) -> List<Byte>` / `fn(&[Byte]) -> Result<GtidSet, DbError>` | `COM_BINLOG_DUMP_GTID` ikili yükleri için `encode_gtid_wire` / `decode_gtid_wire` olarak yeniden dışa aktarılır (`GTID_DECODE_TRUNCATED`, `GTID_DECODE_BAD_INTERVAL`) |
| `BinlogStartFrom.BfGtidSet` | `BfGtidSet { gtid_set: GtidSet }` | `BinlogConfig.from_gtid_set`, `BinlogConfig.try_from_gtid_text` ve `BinlogConfig.from_gtid` tarafından tüketilen yapılandırılmış başlangıç konumu |

Kalıcı depolamadan denetim noktalarını yüklerken
`BinlogConfig.try_from_gtid_text(server_id, text)` veya
`BinlogConfig.from_gtid_set(server_id, set)` kullanmayı tercih edin;
`BinlogConfig.from_gtid` ayrıştırma hatasında sessizce boş bir `GtidSet`
değerine geri döner.

## Güncel sınırlamalar {#current-limitations}

* `MtmDisable` ile akış doğrudan TCP okur ve yazar. Bir TLS yükseltmesi
  bağlantıyı tüketir. Şifreli bağlantılar, el sıkışma ve kayıt işlemleri için
  bir çalışma zamanı sağlayıcısı gerektirir.
* Grup çoğaltma topolojisi algılama ve birincil/ikincil okuma yönlendirmesi
  uygulanmamıştır.

Ayrıca bkz.: satıcılar arası yüzey için
[stdlib → database](./database.md) ve kardeş gerçekleştirim için
[stdlib → database (postgres)](./database-postgres.md).
