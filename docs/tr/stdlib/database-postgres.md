---
sidebar_position: 42
title: "core.database.postgres — saf Verum PostgreSQL sürücüsü"
description: "PostgreSQL v3 iletim protokolünün saf Verum gerçekleştirimi — libpq yok, FFI ara katmanı yok. Afin işlemler, sorgu iptali, LISTEN/NOTIFY, COPY akışı, SCRAM-SHA-256 kimlik doğrulaması, hazırlıklı deyim önbellekli genişletilmiş protokol."
status: partial
status_detail: "Halka 5 (domain). core-tests/database/postgres içindeki yorumlayıcı kapsamı auth/scram, adapter, base_backup, composite_registry, config, connection, copy, error, extended, migrations, notify, pg_prepared_session, pg_stmt_cache, pgoutput, pipeline, pool, async_pool, replication, replication_tracker, row, stmt_cache, transaction, typed_database, typed_row, wire/* ve async_{base_backup, connection, copy, listener, pgoutput, pgoutput_buffered, pgoutput_typed, replication, typed_database} paketlerini içerir; canlı ağ G/Ç'si ve yerel AOT denkliği ayrı doğrulama gerektirir."
locale: "tr"
canonicalId: "stdlib/database-postgres"
canonicalSha256: "faa7ffa88eddb21f"
slug: "/tr/docs/stdlib/database-postgres"
---

# `core.database.postgres` — saf Verum PostgreSQL sürücüsü {#core-database-postgres-pure-verum-postgresql-driver}

**Halka 5 (`domain`) — Saf Verum PostgreSQL v3 iletim protokolü sürücüsü**

`core.database.postgres` — kod adı **spindle (postgres arka ucu)** —
PostgreSQL’in v3 iletim protokolünün saf Verum gerçekleştirimidir.
Protokol kodlayıcısı ve kod çözücüsü, bir `libpq` FFI ara katmanı olmadan
Verum ile yazılmıştır. Bu durum, alttaki
[ağ çalışma zamanının](./net.md) bağımlılıklarını ortadan kaldırmaz.

Bağdaştırıcı, işleyici kodunun SQLite / Postgres / MySQL arka uçları arasında
taşınabilir olması için `core.database.common.protocol` içinde tanımlanan
satıcılar arası protokolleri (`Adapter`, `Connection`, afin `Transaction`,
`Pool`, `Row`, `Params`) gerçekleştirir — bkz.
[satıcılar arası yetenek tablosu](./database#postgres-mysql-parity-surface).

## Bir PostgreSQL sürücü yüzeyi seçme {#choosing-a-postgres-driver-surface}

| Gereksinim | Kullanılacak | Birincil yüzey |
| --- | --- | --- |
| Eşzamanlı tek bağlantılı sorgular, SCRAM kimlik doğrulaması ve açık havuzlama | `core.database.postgres.{connection, pool}` | `PgConfig`, `connect`, `PgConnection`, `PgPool`, `PgRow` (`Row`), `cancel_running_query` |
| Engelleyici olmayan eşzamansız sorgular, bağlantı havuzları ve türlü veritabanı tutamaçları | `core.database.postgres.{async_connection, async_pool, async_typed_database}` | `AsyncPgConnection`, `AsyncPgPool`, `AsyncPgPoolGuard`, `async_database_from_pool`, `AsyncPgPreparedSession` |
| Açık veya geri çağırım kapsamlı ACID işlemleri ve kaydetme noktaları (savepoint) | `core.database.postgres.transaction` | `with_transaction`, `PgTransaction`, `PgTxOpts`, `AsyncPgTxScope`, `savepoint` |
| Yüksek aktarım hızlı hazırlıklı deyimler, istemci tarafı ardışık düzen (pipelining) ve toplu `COPY` | `core.database.postgres.{extended, pipeline, copy}` | `PgStmtCache`, `PgPipeline`, `PipelineHandle`, `copy_in`, `copy_out` |
| Gerçek zamanlı yayınla/abone ol bildirimleri (`LISTEN`/`NOTIFY`), temel yedeklemeler ve mantıksal CDC | `core.database.postgres.{notify, async_listener, async_base_backup, replication, pgoutput}` | `NotifyDispatcher`, `AsyncPgListener`, `AsyncBaseBackupSession`, `AsyncPgReplicationConnection`, `decode_pgoutput`, `LsnTracker` |
| SQLite, PostgreSQL ve MySQL arasında taşınabilir, satıcıdan bağımsız kod | [`core.database.common`](./database) | `Adapter`, `Connection`, `Transaction`, `Pool`, `DbError` |

## Hızlı başlangıç {#quick-start}

### Saf yapılandırma oluşturucu (veritabanı sunucusu olmadan çalıştırılabilir) {#pure-pg-config}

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

### Bağlanma ve sorgu çalıştırma {#connecting-and-querying}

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

## Mimari katmanlar {#architectural-layers}

```
┌─────────────────────────────────────────────────────────────┐
│ L7  PUBLIC API           PgConnection, PgTransaction        │
├─────────────────────────────────────────────────────────────┤
│ L6  SESSION              cancel, listen/notify, copy        │
├─────────────────────────────────────────────────────────────┤
│ L5  EXTENDED PROTOCOL    Parse / Bind / Execute / Sync;      │
│                          per-connection prepared cache       │
├─────────────────────────────────────────────────────────────┤
│ L4  AUTH                 SCRAM-SHA-256-PLUS, channel bind    │
├─────────────────────────────────────────────────────────────┤
│ L3  WIRE FRAMES          frontend / backend / message types  │
├─────────────────────────────────────────────────────────────┤
│ L2  TLS                  via core.net.tls                    │
├─────────────────────────────────────────────────────────────┤
│ L1  TCP                  via core.net.tcp.TcpStream          │
└─────────────────────────────────────────────────────────────┘
```

## Bağlantı açma {#opening-a-connection}

Düz metin yorumlayıcı bağlantıları SCRAM kimlik doğrulamasını, hazırlıklı
sorguları, ikili ve metin parametrelerini, SQL hata kurtarmayı ve açık
kapatmayı destekler. Reddedilen kimlik doğrulaması ve TLS reddi de TCP
soketlerini serbest bırakır.

Yorumlayıcı doğrulaması, kayıt defterinin PostgreSQL depolama yolunu kapsar:
yeni süreçler genelinde yazma ve okumalar, birebir depolanan baytlar, özdeş
yeniden denemeler, çakışan kayıtlar ve kısıtlı bir yayıncı rolü altında
yarışan yazıcılar. Bu, test edilen depolama davranışını ortaya koyar; tam HTTP
yayımlama, çökme kurtarma ve sürdürülebilir havuzlu oturum yeniden kullanımı
hâlâ uygulama doğrulaması gerektirir. PostgreSQL destekli kayıt defteri
yayımlama üretim için hazır değildir. Doğal derleme hâlâ denetim akışı
boyunca paketli dizi okumalarını reddetmektedir. TLS bağlantıları ayrı
uçtan uca doğrulama gerektirir.

```verum
mount core.database.postgres.{PgConfig, PgConnection, connect};

// `new` beş bağlantı alanını konumsal olarak alır.
let cfg = PgConfig.new("localhost", 5432, "alice", "secret", "prod")
    .with_application_name("reports")
    .with_connect_timeout_ms(5000);

// Ya da tek kullanımlık yerel bir örnek için:
let cfg = PgConfig.local_dev();

let mut conn = connect(&cfg)?;
let result = conn.simple_query(&"SELECT 1")?;
```

Sahiplenilmiş bir `PgConfig`, `Send` protokolünü gerçekleştirir ve bağlantıyı
açan iş parçacığına taşınabilir.

`AsyncPgPool.launch`, pozitif bir üst sınır ile sıfır ve bu üst sınır
arasında bir alt sınır kabul eder. Sıfır alt sınır boş bir havuz başlatır ve
ilk bağlantıyı ödünç alma (checkout) anına erteler. Geçersiz bir boyut,
bağlantı açmadan önce `ASYNC_POOL` bağdaştırıcı hatasını döndürür.

Eşzamanlı `PgPool` ödünç almaları açık bir sağlıklı bırakma veya atma
(discard) serbest bırakması gerektirir. Eşzamansız koruyucular kanal tabanlı
ayrı dönüş yollarına sahiptir; afin bildirimleri otomatik temizlemeyi
kurmaz. Bkz.
[bağlantı havuzları ve serbest bırakma](./database#connection-pools-and-release).

`async_database_from_pool(pool)`, bir
`Database<AsyncPgPool, DbReadWriteTx>` döndürür. `begin().await` veya
`begin_with_opts(&opts).await` çağrıları için `core.database.postgres` içinden
`AsyncPgTransactions`ı bağlayın. Her ikisi de bir `AsyncPgTxScope` döndürür.
Deyimleri `tx.conn_ref()` üzerinde çalıştırın ve kapsamı
`tx.commit().await` veya `tx.rollback().await` ile sonlandırın.

`query_simple` için `AsyncPgReadDatabase`, `execute_simple` için
`AsyncPgWriteDatabase` bağlayın. Bir `DbRead` tutamacı satırları
sorgulayabilir. Bir işlem başlatmak `CanTx`, yazma işlemi gerçekleştirmek
ise `CanWrite` gerektirir.

## Afin `PgTransaction` {#affine-pgtransaction}

`PgTransaction`, SQLite tutamacıyla aynı bildirilen afin disiplini izler:
`@must_consume` gereksinimi olmadan en fazla bir tüketen kullanım.
Çağırıcılar elle başlatılan işlemleri `commit_tx` veya `rollback_tx`
aracılığıyla sonlandırmalı ve hataları işlemelidir; kullanılmamış bir tutamaç
yalnızca afin olduğu için reddedilmez. Bkz.
[işlem sahipliği ve temizleme sınırları](./database#affine-transaction).

`with_transaction`, geri çağırma `Ok` döndürdükten sonra işlemeyi (commit),
`Err` döndürdükten sonra ise en iyi çabayla geri almayı (rollback) dener.
Bir geri alma hatası özgün gövde hatasının yerini almaz. Panik ve iptal
temizliği bu yardımcı tarafından veya afin bildirim tarafından kurulmaz.

Eşzamansız işlem API’si, bağlantı aktörü `BEGIN` komutunu onayladıktan sonra
bir `AsyncPgTransaction` döndürür. İşleme ve geri alma bu belirteci tüketir.
Posta kutusu bir isteği reddederse veya yanıt kanalı kapanırsa işlem ve
kayıt noktası (savepoint) yardımcıları `ACTOR_CLOSED` kodlu bir bağdaştırıcı
hatası döndürür. Gönderimden sonra bir yanıt kaybolursa çağırıcı bu hatadan
veritabanı sonucunu çıkaramaz.

`core.database.postgres.async_connection.connect(&cfg, capacity).await`,
sunucu `ReadyForQuery` durumuna ulaştıktan sonra tutamacı döndürür. Klonlar
istekleri aynı birincil oturuma gönderir. `execute(&sql).await` sunucunun
komut etiketini döndürür. `cancel_running_query().await` ayrı bir soket açar
ve `BackendKeyData` içindeki süreç kimliğini ve gizli anahtarı gönderir.
Sunucu anahtarı göndermediyse iptal `CANCEL_NO_KEY` döndürür.

```verum
mount core.database.postgres.{
    PgTransaction, PgTxOpts,
    PgTkSerializable, PgAmReadOnly,
    begin_tx, begin_tx_with, begin_tx_serializable, begin_tx_read_only,
    commit_tx, rollback_tx,
    with_transaction, with_transaction_serializable,
    savepoint, release_savepoint, rollback_to_savepoint,
};

// Önerilen — geri çağırma birleştiricisi.
with_transaction(&mut conn, |c| {
    c.execute(&"INSERT INTO orders (id, total) VALUES (1, 100)")?;
    c.execute(&"UPDATE accounts SET balance = balance - 100 WHERE id = 1")?;
    Result.Ok(())
})?;
```

`PgTxOpts`, alanlarını gizli tutar ve işlem seçeneklerini `pg_tx_opts_default()`, `.with_isolation(...)`, `.with_mode(...)` ve `.with_deferrable(...)` aracılığıyla oluşturur:

| Seçenek | Değerler |
|---|---|
| `isolation: PgTxKind` | `PgTkReadCommitted` (varsayılan), `PgTkRepeatableRead`, `PgTkSerializable` |
| `mode: PgAccessMode` | `PgAmReadWrite` (varsayılan), `PgAmReadOnly` |
| `deferrable: PgDeferrable` | `PgDfNone` (varsayılan), `PgDfDeferrable`, `PgDfNotDeferrable` |

Derinlemesine savunma: `commit_tx`, `conn.tx_status()` durumunu denetler
(sunucu taraflı her `ReadyForQuery` tarafından yönlendirilir) ve bağlantı
`TxFailedTransaction` (Postgres hatadan sonra ROLLBACK gerektirir) veya
`TxIdle` (devam eden işlem yok) durumundaysa komutu göndermeyi reddeder —
sessiz uyarı NOTICE’i yaymak yerine `DbMisuse(...)` yüzeye çıkarır.

`rollback_tx`, sunucunun işlemi zaten sonlandırdığı `TxIdle` durumunda hemen
`Ok` döndürür. Aksi durumda başarısız olabilecek `ROLLBACK` gönderir. Her iki
sonlandırıcı işlev de hata döndürdüklerinde bile tutamacı tüketir; belirteci
yeniden kullanmaya çalışmak yerine yeniden kullanmadan önce bağlantıyı
kurtarın veya atın. Elle yazılan kodda erken bir `?` ifadesinin geri alma
girişimini atlamaması için sorgu hatalarını dönmeden önce işleyin.

## Sorgu iptali {#query-cancellation}

Postgres protokolü §6.1.7: iptal *ayrı* bir TCP bağlantısı üzerinden
taşınmalıdır (özgün soket etkin sorgu tarafından meşgul tutulmaktadır).
Sürücü başlangıçtaki `BackendKeyData` çerçevesinden `(process_id, secret_key)`
ikilisini yakalar ve iki giriş noktası sunar:

```verum
// Kullanışlı yol — bağlantının saklanan backend_key değerini kullanır.
conn.cancel_running_query(&"localhost", 5432)?;

// Bağımsız — demeti PgConnection dışında tutan çağırıcılar için
// (havuz ayırmaları, gözetmen bekçileri, denetim günlüğü yeniden oynatma).
mount core.database.postgres.cancel_running_query_at;
cancel_running_query_at(&"localhost", 5432, pid, secret_key, Maybe.None)?;
```

İptal soketini yerel bir uç noktaya bağlamak için `Maybe.Some(local_addr)`
aktarın. `Maybe.None` ile işletim sistemi kaynak adresini seçer. Her iki biçim
de IPv6 hazır değerleri dahil ana bilgisayar adını ve bağlantı noktasını
birlikte çözümler. Başarılı bir dönüş, sürücünün eksiksiz isteği yazdığı
anlamına gelir. PostgreSQL yanıt göndermez ve sorguyu çoktan tamamlamış
olabilir.

`PgConnection.cancel_running_query`, kullanılabilir olduğunda birincil
bağlantının yerel IP’sini ve IPv6 arayüz kapsamını kullanır. Birincil
oturumun bağlı kalabilmesi için işletim sistemi iptal soketine ayrı bir yerel
bağlantı noktası ayırır.

## LISTEN / NOTIFY {#listen-notify}

```verum
// Abone ol.
conn.listen(&"orders_channel")?;

// Yayımla (SQL standardı uyarınca yükü tek tırnakla kaçışlar).
conn.notify(&"orders_channel", &"order_id=42")?;

// Bekleyen tüm iletim düzeyindeki NotificationResponse girdilerini boşalt.
let pending = conn.take_notifications();
let _pending_count = pending.len();

// Bağlantıda en az bir bildirim gelene kadar engelle.
let batch = conn.wait_for_notification()?;
```

`NotificationResponse`, içsel iletim çerçevesidir (alanları gizlidir ve erişimcileri `core.database.postgres` kapsamındadır). `Notification` üzerinde `public` `channel`, `payload` ve `sender_pid` alanlarıyla uygulama düzeyinde pub/sub için (eşzamanlı) `core.database.postgres.notify.NotifyDispatcher` / `NotificationStream` veya (eşzamansız, bkz. [Eşzamansız dinleyiciler ve temel yedeklemeler](#asynchronous-listeners-and-base-backups)) `connect_listener_async` / `AsyncPgListener` kullanın.

Gerçekleştirim: `read_message`, sunucu sorgu turları arasında bir bildirim
ittiğinde `BmNotification(...)` çerçevelerini otomatik olarak
`conn.notifications` içine ayrıştırır. Üst düzey çağırıcılar yalnızca
eşzamanlı yanıt akışlarını görür; bildirimler şeffaf biçimde birikir.

## COPY FROM / TO — toplu akış {#copy-from-to-bulk-streaming}

Sunucu satır başına Parse+Bind gidiş-dönüşlerini atladığı için toplu veri
alımı amacıyla ardışık düzene sokulmuş `INSERT`ten bile 5–10× daha hızlıdır:

```verum
mount core.database.postgres.copy.{copy_in, copy_out};

// Toplu veri alımı — List<Text> girdisi başına bir satır, sekmeyle ayrılmış.
let n_rows = copy_in(&"events")
    .with_columns(["ts", "user_id", "kind"])
    .run(&mut conn, &rows)?;

// Toplu dışa aktarım.
let chunks = copy_out(&"users")
    .with_columns(["id", "email"])
    .run(&mut conn)?;
```

PgConnection üzerindeki sürücü metotları (alt düzey):

* `copy_in_bytes(sql, rows: &List<List<Byte>>) -> Result<Int, DbError>`
* `copy_in_text_lines(sql, rows: &List<Text>) -> Result<Int, DbError>` — otomatik yeni satır sonlandırmalı
* `copy_fail_in(reason: &Text) -> Result<(), DbError>` — akış ortasında durdur
* `copy_out_bytes(sql) -> Result<List<List<Byte>>, DbError>`

## SCRAM-SHA-256-PLUS kimlik doğrulaması {#scram-sha-256-plus-authentication}

`core.database.postgres.auth.scram`, SCRAM-SHA-256’yı gerçekleştirir ve
kimlik doğrulaması başarılı olmadan önce sunucu imzasını doğrular. TLS etkin
olduğunda ve sunucu `SCRAM-SHA-256-PLUS` sunduğunda sürücü kanal bağlama
(channel binding) için sunucu sertifika özetini kullanır; eksik bir sertifika
özeti kimlik doğrulamasını başarısız kılar.

İstemci sıralı tek kullanımlık sayı (nonce), tuz ve yineleme öznitelikleri
gerektirir; desteklenmeyen zorunlu uzantıları ve yinelenen kimlik doğrulama
özniteliklerini reddeder; ayrıca sunucu tek kullanımlık sayısının istemci
tek kullanımlık sayısını genişletmesini zorunlu kılar. Hatalı biçimlendirilmiş
sınamalar istemciyi başarısız durumunda bırakır. Bağımsız kriptografik
vektörler düz ve kanala bağlı kanıtları ile sunucu doğrulamasını kapsar.

Düz metin parola ve MD5 sınamaları çalışma zamanında reddedilir. `trust`
kullanan bir sunucu parola sınaması olmadan kimlik doğrulama başarısı
gönderebilir; sunucuyu SCRAM gerektirecek biçimde yapılandırın.
`@allow_legacy_auth` katılım seçeneği yoktur.

`PgConfig.with_connect_timeout_ms(ms)`, çözümlenen adresler genelinde TCP
bağlantı son süresini ayarlar. Sıfır, engelleyici TCP bağlantı girişimlerini
seçer. TLS anlaşması ve SCRAM kimlik doğrulaması, bağlı akışın engelleyici
okuma ve yazmalarını kullanır.

`PtmDisable` düz metin kullanır. Diğer modlar önce TCP bağlantısı üzerinden
bir SSLRequest gönderir. `PtmAllow` sunucunun düz metin reddini kabul eder.
Kalan modlar sunucu TLS’yi reddettiğinde `TLS_REJECTED_BY_SERVER` bildirir.
Sunucu kabul eder ve TLS sağlayıcısı başarısız olursa sürücü
`TLS_HANDSHAKE_FAILED` bildirir. Hem `PtmVerifyCa` hem de `PtmVerifyFull`,
ana bilgisayar adı dahil tam sertifika doğrulaması ister.

## Genişletilmiş protokol {#extended-protocol}

`core.database.postgres.extended`, Parse / Bind / Describe / Execute / Sync
işlemlerini kapsar. `core.database.postgres.pg_stmt_cache` içindeki bağlantı
başına LRU, varsayılan olarak 128 hazırlıklı deyim tutar. Bir önbellek
isabeti Parse aşamasını atlar.

`PgStmtCache.lookup(&sql)` ve `invalidate(&sql)` özgün SQL metnini
karşılaştırır. Tırnak içindeki bir değerin içindeki boşluklar anlamlıdır.
`insert(statement)` hazırlıklı deyimin kaydettiği SQL’i kullanır ve yerinden
edilen sunucu tutamacını çağırıcının kapatması için döndürür.

Eşzamansız tutamacının klonları dahil tek bir fiziksel bağlantıyla bir
`AsyncPgPreparedSession` kullanın. Bir yürütme SQLSTATE `26000`
(`invalid_sql_statement_name`) bildirirse `query_cached`, SQL’i yeniden
hazırlar ve özgün türlü parametrelerle bir kez yürütür. İkinci bir `26000`
veya başka herhangi bir yürütme hatası çağırıcıya ulaşır.

### Ardışık düzen toplu işleri {#pipeline-batches}

`PgPipeline.submit` kodlanmış isteği kabul eder ve afin bir
`PipelineHandle` döndürür. Bağlantı sürücüsü, sonunda tek bir Sync ile bir
toplu iş yazar ve yanıtları gönderim sırasıyla tutamaçlarına yönlendirir.
Bağlantıyı pompaladıktan sonra sonucunu almak için `handle.wait()` çağrısını
bir kez yapın. Tutamaçlar gönderim sırasından farklı bir sırada toplanabilir.

İletim düzeyinde `flush_into`, bir Sync turu beklerken sıfır döndürür. Bir
ErrorResponse başarısız olan deyime ulaşır. ReadyForQuery aşamasında aynı
toplu iş içinde daha sonra gönderilen deyimler `PIPELINE_ABORTED` alır.
Boşaltmadan (flush) sonra kuyruğa alınan deyimler bir sonraki toplu iş için
kullanılabilir kalır. Eksik bir sonlandırıcı yanıtla erken gelen bir
ReadyForQuery, etkilenen deyimler için `PIPELINE_INCOMPLETE` üretir. Ardışık
düzeni kapatmak veya bırakmak bekleyen tutamaçları uyandırır.

## İletim protokolü yüzeyi {#wire-protocol-surface}

Çerçeve oluşturucular ve ayrıştırıcılar `core.database.postgres.wire` altında yer alır:

| Modül | Yüzey |
|---|---|
| `wire.frame` | `try_parse_tagged(bytes)` uzunluk önekli bir çerçeve okur. `into_frame()` kodu çözülmüş `PgFrame`i döndürür. `into_parts()` çerçeveyi ve etiket ile uzunluk alanı dahil tükettiği girdi baytı sayısını döndürür. |
| `wire.frontend` | `startup`, `simple_query`, `parse`, `bind`, `execute`, `sync`, `flush`, `terminate`, `cancel_request`, `copy_data`, `copy_done`, `copy_fail`, SCRAM yardımcıları |
| `wire.backend` | `parse_backend(frame, formats)` → `BackendMessage`; `BmAuth` / `BmReadyForQuery` / `BmRowDescription` / `BmDataRow` / `BmCommandComplete` / `BmError` / `BmNotice` / `BmNotification` / `BmCopyInResponse` / `BmCopyOutResponse` / `BmCopyData` / `BmCopyDone` / `BmParseComplete` / `BmBindComplete` / `BmCloseComplete` / vb. |
| `wire.types` | `BE_*` / `FE_*` bayt sabitleri, `TX_*` durum baytları, `AUTH_*` SASL alt kodları |

Bir `DataRow` içinde `-1` sütun uzunluğu SQL NULL’u, sıfır uzunluk ise mevcut
boş bir değeri belirtir. Her iki satır kod çözücüsü de kesilmiş sütunları,
diğer negatif uzunlukları ve bildirilen sütunlardan sonraki fazladan baytları
reddeder. `parse_data_row_arena(payload, formats, arena)`, NULL olmayan her
sütunu bağlantının `SpindleArena`sı içine bir `ArenaWireRow` içinde
sarmalanmış `ArenaSlice` olarak çözer ve kısmi ayırmaları geri almak için
satır başına bir `ArenaScope` içinde çalışır.

Arena destekli satırları, onları üreten aynı `SpindleArena` ile okuyun.
`SpindleArena`, `GenerationalArena`nın yığınlı sabitleme büyümesine (chunked
pinning growth) devrettiği için arenayı büyütmek yeni bir yığın ayırır ve
önceki belleği yerinden oynatmak veya serbest bırakmak yerine önceki
yığınları yerinde sabitler; kodu çözülmüş `ArenaSlice` değerleri ve
`ArenaWireRow` sonuçları hem satır içi hem de çoklu satır arena büyümesi
boyunca destekleyici adreslerinde canlı kalır. Bir sorgu kapsamını atmak
(`ArenaScope.discard` / `with_query_scope`), o kapsam içinde eklenen tüm
yığınlar genelinde anlık görüntüyü geri sarar ve içinde yapılan ayırmaları
(mevcut boş alanlar dahil) geçersiz kılar, önceki kapsam ayırmalarını ise
okunabilir bırakır. Sıfırlama (`SpindleArena.reset()`, havuzlanmış bir
bağlantı sağlıklı biçimde serbest bırakıldığında çalıştırılır) kullanımdan
kaldırılmış yığınları serbest bırakır, etkin arabelleği yeniden kullanır ve
sıfırlama öncesi her `ArenaSlice` ile `ArenaWireRow`un bayatlaması için
paylaşılan nesli ilerletir; `destroy()` tüm yığınları serbest bırakır ve tüm
dilimleri geçersiz kılar. Sütun baytlarını kapsam geri sarma veya arena
sıfırlama ötesinde tutmak için dilim canlıyken `slice.to_owned(&arena)`
çağrısı yapın.

## İkili tür kodekleri {#binary-type-codecs}

`core.database.postgres.wire.codec`, PostgreSQL yerleşik skalerleri,
dizileri, aralıkları ve bileşik türleri için iletim düzeyinde ikili
kodeği taşır. Kodek,
parametre bağlama (Verum değeri → PG baytları) ile satır kod çözmenin
(PG baytları → Verum değeri) tür başına bağımsız olarak evrilebilmesi için
kodlama ve kod çözme yollarını ayırır.

`supports_binary` dağıtım tablosu, ikili yolun taşıyabildiği her tür için
`true` döndürür; tabloda olmayan türler, bağlantının alışılmadık bir OID
üzerinde takılmaması için metinsel `FmtText` temsiline geri döner.

### Kapsam matrisi {#coverage-matrix}

| PG türü            | Kod çözme | Kodlama | Notlar |
|--------------------|-----------|---------|-------|
| `BOOL` / `BYTEA`   | ✓         | ✓       | Doğrudan aktarım. |
| `INT2` / `INT4` / `INT8` | ✓   | ✓       | Ağ bayt sırası. |
| `FLOAT4` / `FLOAT8`| ✓         | ✓       | IEEE 754. |
| `TEXT` / `VARCHAR` | ✓         | ✓       | UTF-8. |
| `UUID`             | ✓         | ✓       | 16 bayt. |
| `DATE` / `TIME` / `TIMESTAMP[TZ]` | ✓ | ✓ | µs duyarlıklı Postgres başlangıcı (epoch). |
| `INTERVAL`         | ✓         | ✓       | (aylar, günler, µs) üçlüsü. |
| `JSON` / `JSONB`   | ✓         | ✓       | JSONB sürüm baytı korunur. |
| `INET` / `CIDR`    | ✓         | ✓       | Aile baytı + önek. |
| **`NUMERIC`**      | ✓         | ✓       | Tam sayı hızlı yolu artı `Decimal` / `BigDecimal` / metin ikili kodlayıcıları. |
| **`tsvector`**     | ✓         | —       | İkili kod çözme; sunucu tarafında `to_tsvector` ile kodlama. |
| **`composite` / `record`** | ✓ | ✓       | `decode_composite` / `encode_composite` üzerinden alan başına `(type_oid, ArenaSlice)`. |
| Yukarıdaki her `T` için **`array<T>`** | ✓ | ✓ | Başlık + öğe başına dağıtım. |
| `range<T>`         | ✓         | ✓       | `(lower, upper, flags)`. |

İletim kodekleri `NUMERIC` ve `tsvector` dahil PostgreSQL yerleşik skaler,
dizi ve bileşik türlerini kapsar. Parametre bağlama, yerleşik türler için
`FmtText`e geri dönmeden bu kodekleri kullanır.

### Sayısal parametreler {#numeric-parameters}

Tam sayılar için `encode_numeric_from_int` kullanın. Ondalık ve metin
kodlayıcıları aynı çıktı arabelleğini ve değişebilir bağlantı arenasını
kabul eder. Her biri parametrenin yazılıp yazılmadığını belirten bir boole
döndürür. İkili kod çözücü ise girdi dilimini ve arenasını alır.

```verum
mount core.database.common.arena.SpindleArena;
mount core.database.common.types.ArenaWireBuf;
mount core.database.postgres.wire.codec.encode_numeric_from_int;

fn write_amount(buf: &mut ArenaWireBuf, arena: &mut SpindleArena, amount: Int) -> Bool {
    encode_numeric_from_int(buf, arena, amount)
}
```

### Metin arama vektörünü okuma {#reading-a-text-search-vector}

`decode_tsvector(&slice, &arena)` çağrısı yapın ve döndürülen vektör
üzerinde `lexemes()` metodunu kullanın. Her sözlükbirim (lexeme) metnini bir
arena dilimi olarak ve konumlarını ödünç alınmış bir dizi olarak sunar.
Sıyırılmış (stripped) bir sözlükbirimin boş bir dizisi vardır. PostgreSQL
konumları sözcükleri birden başlayarak sayar. D, C, B ve A ağırlıkları
sırasıyla 0, 1, 2 ve 3 değerlerine sahiptir.

```verum
mount core.database.postgres.wire.codec.PgTsPosition;

fn is_title_match(hit: &PgTsPosition) -> Bool {
    hit.position() == 1 && hit.weight() == 3
}
```

### Bileşik alanlar {#composite-fields}

İkili bir kaydı okumak için `decode_composite(&slice, &arena)` çağrısı
yapın. Kodu çözülen değer `field_count()` ve `into_fields()` sunar. Her
alan `type_oid()` üzerinden PostgreSQL tür OID’sini sağlar. Tüketen
`into_parts()` metodu OID’yi ve isteğe bağlı bir arena dilimini döndürür.
Mevcut olmayan bir dilim SQL NULL anlamına gelir. Mevcut bir alanı okurken
aynı arenayı kullanın.

`encode_composite(buf, arena, fields)`, değişebilir bir `SpindleArena`
üzerinden bir `ArenaWireBuf` içine bir alan dizisi yazar.

Türlü erişim için `decode_composite_at`, `TypedValue.TvComposite(TypedComposite)`
değerini sarmalayan `Result<TypedValue, DbError>` döndürür. İçteki
`TypedComposite` türünün `arity()` ve `field_at(index)` metotları alanları
PostgreSQL bildirim sırasıyla sunar. Her alan, değeri SQL NULL olduğunda
bile iletim türü OID’sini korur.

Alanları ada göre aramak için bir bağlantı ve bir `CompositeRegistry` ile
`populate_from_pg_type` kullanın. Eşzamansız bağlantı
`populate_from_pg_type_async` kullanır. Nitelenmemiş bir tür adı bağlantının
arama yolunu izler. Şemayla nitelenmiş ve tırnak içine alınmış tanımlayıcılar
PostgreSQL’in tür adı sözdizimini izler. Tek bir katalog sorgusu, sıfır
öznitelikli bir bileşiğin boş düzeni dahil görünür türü ve sıralı alanlarını
okur. Sürücü her satırın kodunu çözdükten sonra anlık görüntüyü kaydeder.

`field_by_name`, ad mevcut olduğunda, bileşen sayıları (arity) uyuştuğunda
ve o alanın OID’si şemayla eşleştiğinde seçilen alanı ödünç alır. Mevcut bir
SQL NULL’un `value()` değeri `Maybe.None` olan bir alanı vardır. Eksik bir
ad, bayat bileşen sayısı veya uyuşmayan OID, aramanın kendisinin
`Maybe.None` döndürmesine neden olur.

## Hata modeli {#error-model}

Arka uç yükü kod çözücüleri, hatalı biçimlendirilmiş yanıtlar için
`BackendDecodeError` döndürür. Sürücü sunucu `ErrorResponse` iletilerini
`dberr_from_pg` üzerinden çevirir. SQLSTATE sınıfı `08`
`DbError.ConnectionFailed` ve sınıf `28` `DbError.AuthFailed` üretir. Diğer
sınıflar SQLSTATE, sunucu iletisi ve isteğe bağlı sayısal deyim konumuyla
`DbError.QueryFailed` üretir. Eksik veya geçersiz bir SQLSTATE `XX000`
kullanır.

Geçiş (migration) çalıştırıcısı, bir adım başarısız olduğunda ve temizleme
başarılı olduğunda özgün `DbError` hatasını döndürür. Hatayı kaydetme, daha
önceki bir adımı geri alma veya kilidi serbest bırakma da başarısız olursa
çalıştırıcı `migration_cleanup_failed` kodlu bir bağdaştırıcı hatası
döndürür. İletisi her iki nedeni de korur ve temizleme aşamasını adlandırır.
Birleşik hata `is_retryable()` üzerinden `false` bildirir.

## Türlü iletim satırlarının kodunu çözme {#decoding-typed-wire-rows}

`core.database.postgres.typed_row.TypedRow`, `TypedValue` öğelerinin
paylaşılan bir dilimini ve isteğe bağlı bir satır açıklamasını okur. Tek
bir sütunun kodunu çözmek için `decode_field<T>(cells, index, desc)` çağrısı
yapın. İndisler sıfırdan başlar. Kod çözücü özgün satırın ve sağlanan
açıklamanın tek sütunlu bir görünümünü alır. Sıfırın altında veya son
sütunun ötesinde bir indis `TYPED_ROW_DECODE` koduyla `DbError.Adapter`
döndürür.

## Türlü satır önyüzü — `PgRow` (`core.database.postgres.Row` olarak yeniden dışa aktarılır) {#typed-row-façade-pgrow-re-exported-as-core-database-postgres-row}

`PgRow` (`core.database.postgres.row` içinde tanımlanır ve şemsiye
modülden `core.database.postgres.Row` olarak yeniden dışa aktarılır),
`PgConnection.simple_query` ve `execute_prepared_typed` tarafından
döndürülen iletim düzeyindeki `(RowDescription, List<WireValue>)` çifti
üzerinden sütun adıyla anahtarlanmış bir görünümdür. On bir türlü alıcı
(getter), her yolda OID başına korumalar, katı NULL disiplini ve TEXT +
BINARY iletim biçimi kapsamıyla kayıtlı PostgreSQL skaler ve metin dizisi
ailelerini kapsar.

```verum
mount core.database.postgres.{Row};
// Equivalent defining path: mount core.database.postgres.row.PgRow;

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
let verified:   Maybe<Bool>       = row.get_bool_opt("verified")?;    // nullable BOOL
let nickname:   Maybe<Text>       = row.get_text_opt("nickname")?;    // nullable TEXT
let payload:    Maybe<List<Byte>> = row.get_bytes_opt("payload")?;    // nullable BYTEA
let created_at: Rfc3339Time       = row.get_timestamp("created_at")?;
```

On bir türlü alıcının tamamı:

| Metot | Dönüş türü | OID ailesi | İletim biçimleri | NULL işleme |
|---|---|---|---|---|
| `get_text` | `Result<Text, DbError>` | `TEXT`, `VARCHAR`, `BPCHAR` | UTF-8 (TEXT + BINARY birleşir) | `DbError.DecodeFailed` |
| `get_text_opt` | `Result<Maybe<Text>, DbError>` | `TEXT`, `VARCHAR`, `BPCHAR` | UTF-8 (TEXT + BINARY birleşir) | `Result.Ok(Maybe.None)` |
| `get_bool` | `Result<Bool, DbError>` | `BOOL` | `t`/`f` (TEXT) veya `0x00`/`0x01` (BINARY) | `DbError.DecodeFailed` |
| `get_bool_opt` | `Result<Maybe<Bool>, DbError>` | `BOOL` | `t`/`f` (TEXT) veya `0x00`/`0x01` (BINARY) | `Result.Ok(Maybe.None)` |
| `get_int` | `Result<Int, DbError>` | `INT2`, `INT4`, `INT8` | Ondalık metin (TEXT) veya işaret uzatmalı big-endian (BINARY) | `DbError.DecodeFailed` |
| `get_int_opt` | `Result<Maybe<Int>, DbError>` | `INT2`, `INT4`, `INT8` | Ondalık metin (TEXT) veya işaret uzatmalı big-endian (BINARY) | `Result.Ok(Maybe.None)` |
| `get_bytes` | `Result<List<Byte>, DbError>` | `BYTEA` | `bytea_output=hex` uyarınca `\x<hex>` (TEXT) veya ham baytlar (BINARY) | `DbError.DecodeFailed` |
| `get_bytes_opt` | `Result<Maybe<List<Byte>>, DbError>` | `BYTEA` | `bytea_output=hex` uyarınca `\x<hex>` (TEXT) veya ham baytlar (BINARY) | `Result.Ok(Maybe.None)` |
| `get_timestamp` | `Result<Rfc3339Time, DbError>` | `TIMESTAMP`, `TIMESTAMPTZ` | Normalleştirilmiş PostgreSQL metni veya PG başlangıcından (epoch) bu yana int64 µs (BINARY) | `DbError.DecodeFailed` |
| `get_timestamp_opt` | `Result<Maybe<Rfc3339Time>, DbError>` | `TIMESTAMP`, `TIMESTAMPTZ` | Normalleştirilmiş PostgreSQL metni veya PG başlangıcından (epoch) bu yana int64 µs (BINARY) | `Result.Ok(Maybe.None)` |
| `get_text_array` | `Result<List<Text>, DbError>` | `_text` (1009), `_varchar` (1015), `_bpchar` (1014) | `{a,b,"c"}` hazır değeri (TEXT) veya 1B ikili dizi (boş dizi 0 boyuta sahip olabilir) | Sütun NULL olduğunda `DbError.DecodeFailed`; NULL öğeler `""` olur, tırnak içindeki `"NULL"` ise metnini korur |

Artı içebakış (introspection): `column_count()`,
`column_index(name) -> Maybe<Int>`, `is_null(name) -> Bool`, bağdaştırıcı
bağlantısı için `PgRow.new(description, values)` (`PgRow`, `Clone` ve `Debug`
türetir). Tür ailesi uyuşmazlıkları için `DbError.DecodeFailed { fault: DecodeFault {
column_index, column_name, expected_type, found_oid, detail } }` üzerinden
hatalar ve bilinmeyen sütun adları için `PG_ROW_COL_NOT_FOUND` bağdaştırıcı
koduyla `DbError.Adapter(AdapterSpecific)`.

**NULL disiplini.** Sütun SQL-NULL olduğunda `get_X` hata verir;
`get_X_opt` ise `Result.Ok(Maybe.None)` döndürür. Null atanabilir sütunları
sorgulayan çağırıcılar `_opt` biçimini KULLANMALIDIR — bir NULL sütunda
`get_text` kullanmak bir programcı hatasıdır.

## Parametreli sorgu API’si — `AsyncPgPoolGuard` {#parameterised-query-api-asyncpgpoolguard}

`AsyncPgPoolGuard` üzerindeki dört metot bir deyimi hazırlar ve yürütür,
ardından bir yürütme sonucu veya bir yürütme hatasından sonra
`close_prepared` dener. Her `PgRow`, sütunlarının ikili değerlerini ve SQL
null’larını korur. Zaman damgası alıcısı PostgreSQL başlangıcından (epoch)
önceki ve sonraki mikrosaniyeler için nanosaniye döndürür, sonsuz zaman
damgaları için ise bir kod çözme hatası bildirir. İşlem tamamlanana kadar
koruyucuyu tutun, sonucunu yakalayın, ardından sıradan bir sorgu hatasını
yaymadan önce açıkça serbest bırakmayı deneyin. `release().await` bir
teslimat onayı veya sağlık kararı döndürmez; panik ve iptal temizliği
[havuz sınırlarına](./database#connection-pools-and-release) tabi kalır.

```verum
let pool: AsyncPgPool = ...;
let conn = pool.acquire().await?;

// Sıradan bir sorgu hatasının serbest bırakmayı atlamaması için sonucu yakalayın.
let query_result = conn.query(
    &"SELECT * FROM users WHERE active = $1",
    [Maybe.Some(TvBool(true))],
).await;
conn.release().await;
let rows: List<PgRow> = query_result?;
```

| Metot | Başarılı sonuç |
|---|---|
| `query` | `List<PgRow>` olarak tüm satırlar. |
| `query_one` | İlk `PgRow`; kullanılabilir satır olmadığında SQLSTATE `02000` bildirir. |
| `query_one_opt` | `Maybe<PgRow>` olarak ilk satır, boş bir sonuç için `Maybe.None`. Açıklama olmadan sağlanan satırlar bir bağdaştırıcı hatası üretir. |
| `execute_with_params` | `UPDATE 3` gibi `Text` olarak komut etiketi. |

Artı iç `AsyncPgConnection`a yönlendiren dört parametresiz devir:
`execute(sql)`, `simple_query(sql)`, `ping()`, `prepare(sql)`.

**Parametre kodlama.** Çağırıcı bir `List<Maybe<TypedValue>>` verir —
genellikle `core.database.postgres.wire.typed` içindeki `Tv*` kurucularıyla
oluşturulur. `Maybe.None` SQL NULL olarak kodlanır; `Maybe.Some(value)`,
OID başına ikili kodlayıcıdan geçer ve Bind çerçevesinin parametre bölümüne
yerleşir.

**Sonuç yansıtma.** `execute_prepared_typed`ın `List<List<TypedValue>>`
sonucundaki her hücre `core.database.postgres.wire.typed.encode_result_cells`
aracılığıyla ikili biçimli bir `WireValue` (`WireFormat.FmtBinary`) içine
kodlanır; böylece SQL NULL değerleri korunur ve `PgRow` hem basit sorgu TEXT
sonuçlarını hem de hazırlıklı deyim ikili sonuçlarını birleşik OID denetimli
alıcıları üzerinden işler.

## Eşzamansız dinleyiciler ve temel yedeklemeler {#asynchronous-listeners-and-base-backups}

`connect_listener_async(config).await`, çalışan kimlik doğrulaması yapıp
soketi yapılandırdıktan sonra tutamacı döndürür. Yerel bir alıcı oluşturmak
için `subscribe(channel, capacity).await`, ardından kanalı PostgreSQL’e
kaydetmek için `listen(channel).await` çağrısı yapın. Her bildirimden
`channel`, `payload` ve `sender_pid` değerlerini okuyun.

`AsyncPgListener`, bir `LISTEN` veya `UNLISTEN` komutunun onayı sırasında
alınan bildirimleri bir sonraki çerçeveyi okumadan önce teslim eder.
Kuyruğunda yer olan eşleşen her abone bir kopya alır. Dolu bir kuyruk o
abonenin kopyasını düşürür. Tüm komut göndericilerinin bağlantısı
kesildiğinde dinleyici PostgreSQL’e bir `Terminate` iletisi gönderir ve
soketi kapatır.

Her tablo alanı girdisi PostgreSQL OID’sini (`oid`), kaynak yolunu
(`location`) ve 1024 baytlık bloklar cinsinden tahmini boyutunu (`size_kb`)
bildirir. Bir tablo alanı yığını `BseTsChunk { ts_idx, bytes }` içinde sıfır
tabanlı indisini ve baytlarını taşır.

Klonlanmış `AsyncBaseBackupSession` tutamaçları tek bir olay akışını
tüketir. `close().await` çağrısı okunmamış olayları boşaltır ve çalışanın
sonlandırıcı sonucunu döndürür. Bir okuyucu `BseFailed`ı tükettikten sonra
bile her tutamaç özgün veritabanı hatasını alabilir. Son tutamacın
bırakılması bekleyen bir soket okumasını keser.

Yorumlayıcıda dinleyici soket okumaları arasında beklemeye geçer (yield);
böylece çağırıcılar aynı bağlantı üzerinden abone olabilir, komut verebilir
ve bildirim alabilir. Yedekleme olay kuyruğu dolduğunda çalışan, bir okuyucu
yer açana kadar beklemeye geçer. Tablo alanı yığınları, bildirim (manifest)
yığınları ve son olay protokol sırasını korur. Yorumlayıcıda yedekleme
soketinden yapılan bekleyen bir okuma yine de gönderen iş parçacığını meşgul
edebilir.

## Akış çoğaltması {#streaming-replication}

Bir çoğaltma bağlantısı, PostgreSQL `CopyBothResponse` gönderdiğinde akış
moduna girer. İlk WAL çerçevesi okuyucu için kullanılabilir kalır.
Eşzamansız bir bağlantının klonları soketi paylaşır. Okumalar çerçeveleri
istek üzerine çeker. El sıkışma ve komutlar eşzamanlı aktarım kullanır ve
boşta akış okumaları zamanlanmış denemeler arasında oturum kilidini serbest
bırakır.

`AsyncPgReplicationConnection.attach_cancellation_token` ve
`LsnTracker.attach_cancellation_token`, `&CancellationToken` kabul eder.
Çağırıcı `source.token()` aktarabilir ve `source.cancel()` üzerinden
denetimi elinde tutabilir. Bağlantı önceden iptal edilmiş bir belirteci kabul
eder. Bağlantıyı kapatmak bekleyen kayıtlarını geri çeker.

Canlı bir çoğaltma oturumunu kapatmak bir PostgreSQL `Terminate` çerçevesi
gönderir ve soketi serbest bırakır. Çerçeveyi yazma başarısız olursa
`close().await` aktarım hatasını döndürür. Sonraki bir okuma sonlandırıcı
hatayı bir kez bildirir, ardından `Maybe.None` döndürür. Paylaşılan oturumda
ikinci bir kapatma başarılı olur.

`pgoutput` ile mantıksal çoğaltmada her satır değişikliği, değişikliğin
kodunun çözüldüğü anda geçerli olan ilişki açıklamasını taşır.
`PgoRelationCache.record`, bir tanımlayıcıyı ilişki kimliğine göre saklar
ve bir `Shared<RelationMessage>` döndürür. Bir arama aynı tanımlayıcıyı
paylaşır. Daha sonraki bir şema duyurusu önbellek girdisinin yerini alır.
Önceden teslim edilmiş olaylar, önbellek serbest bırakıldıktan sonra bile
önceki sütun adlarını ve tür OID’lerini korur.

`decode_pgoutput` bir seferde bir yük okur. Bir akış başlangıcı ilk segmenti
bir devamdan ayırt eder. Bir akış durdurma, üst düzey işlem kimliğini ve
durdurulan alt işlem kimliğini taşır. İsteğe bağlı `position` alanı hem WAL
konumunu hem de durdurma zaman damgasını içerir. PostgreSQL bu çifti
protokol sürüm 4 ve sonrasında paralel akış etkinleştirildiğinde gönderir.
Kod çözücü hatalı biçimlendirilmiş bayrakları, kısmi çiftleri ve tanınan
iletilerdeki fazladan baytları reddeder. Bilinmeyen ileti etiketlerinin yükünü
korur.
[PostgreSQL mantıksal çoğaltma ileti biçimleri](https://www.postgresql.org/docs/current/protocol-logicalrep-message-formats.html).

Bir tüketici WAL aldığında `update_received`, kalıcı depolamadan sonra
`confirm_flush` ve aşağı akış uygulamasından sonra `confirm_apply` çağrısı
yapın. İzleyici, onaylanan boşaltma (flush) konumuna kadar uygulanan öneki
bildirir. Kapatması dönemsel geri bildirimin durmasını bekler ve son durum
çerçevesi sokete yazıldığında döner. PostgreSQL bildirilen konumları
`pg_stat_replication` içinde `write_lsn`, `flush_lsn` ve `replay_lsn` olarak
sunar.

## Mevcut sınırlar {#whats-not-in-this-module-yet}

* Bağlantı havuzu dayanıklılık örüntüleri (otomatik yeniden bağlanma + yeniden deneme).
* `pgvector` türlü kodeği.

Ayrıca bkz.: satıcılar arası yüzey için
[stdlib → database](./database.md) ve kardeş gerçekleştirim için
[stdlib → database (mysql)](./database-mysql.md).
