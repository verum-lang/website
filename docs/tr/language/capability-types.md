---
sidebar_position: 28
title: Yetki Türleri
description: "T with [Read, Write, ...] ile tür güvenli yetki daraltma."
locale: "tr"
canonicalId: "language/capability-types"
canonicalSha256: "52d226786bd59cd2"
slug: "/tr/docs/language/capability-types"
---

# Yetki Türleri {#capability-types}

Verum iki tamamlayıcı bağımlılık enjeksiyonu mekanizmasına sahiptir:

- **Bağlamlar** (`using [Database, Logger]`) — bir işlevin *hangi* kaynaklara
  gereksinim duyduğu.
- **Yetkiler** (`Database with [Read]`) — bir işlevin zaten sahip olduğu bir
  kaynakla *ne* yapmasına izin verildiği.

Yetki türleri, herhangi bir çağrı noktasından önce tür düzeyinde bir türün
etkin API'sini daraltır. Bir `Database with [Read]` değeri `.write(...)`
çağrısı **yapamaz** — bir çalışma zamanı denetimi nedeniyle değil, yöntem
çözümlemesinin sembolü bulmayı reddetmesi nedeniyle.

## Hızlı başlangıç {#quick-start}

`context`, `using [...]` ve `provide` kullanarak bugün açık bir yetki sınırı ifade edin:

```verum
/// Explicit context capability boundary using `context`, `using [...]`, and `provide`.
context ReadStore {
    fn get_flag(&self, key: &Text) -> Bool;
}

type StaticFlags is { enabled: Bool };

implement StaticFlags {
    fn get_flag(&self, _key: &Text) -> Bool { self.enabled }
}

fn is_feature_on(name: &Text) -> Bool using [ReadStore] {
    ReadStore.get_flag(name)
}

fn main() {
    provide ReadStore = StaticFlags { enabled: true };
    let key = "fast_path";
    assert(is_feature_on(&key));
    print("capability-types explicit context check: enabled");
}
```

## Üç yetki katmanının karşılaştırması {#three-capability-layers-compared}

| Mekanizma | Sözdizimi / Modül | Ne zaman zorlanır | Neyi denetler |
|---|---|---|---|
| **Bağlam Sistemi (DI)** | `using [Database, Logger]` + `provide` | Derleme zamanı bağlama + görev-yerel arama | Bir işlevin *hangi* servis bağımlılıklarına erişebileceğini |
| **Yetki türleri** | `Database with [Read]` | Derleme zamanı yöntem çözümlemesi (0 ns) | Kapsamda zaten bulunan bir tutamaçta *hangi işlemlerin* görünür olduğunu (yalnızca daraltma) |
| **CBGR `epoch_caps` ve `PermissionRouter`** | `ThinRef` yetki bitleri / `core.security.permission` | Çalışma zamanı bellek/işletim sistemi sınır denetimi | İşaretçi okuma/yazma/devretme hakları ve konak işletim sistemi kaynak politikası |

## Sözdizimi {#syntax}

```ebnf
capability_type = path_type , 'with' , capability_list ;
capability_list = '[' , capability_item , { ',' , capability_item } , ']' ;
capability_item = capability_name | capability_or_expr ;
capability_or_expr = capability_name , '|' , capability_name , { '|' , capability_name } ;
```

Örnek:

```verum
fn stats(db: Database with [Read]) -> Stats {
    // db.query(...) çalışır (Read yetkisi .query yöntemini sağlar)
    // db.write(...) tür denetiminde reddedilir
}
```

## Yerleşik yetki sözlüğü {#the-built-in-capability-vocabulary}

Dilbilgisinden:

```
Read | Write | ReadWrite | Admin | Transaction
Network | FileSystem | Query | Execute
Logging | Metrics | Config | Cache | Auth
```

Herhangi bir `identifier` özel bir yetki olarak kullanılabilir; bu nedenle
kullanıcı kodu yerleşik listeyle sınırlı değildir — yerleşik yetkiler yalnızca
standart kütüphanenin kullandığı derleyici tarafından bilinen uzlaşımlardır.

## Alt türleme {#subtyping}

Bir yetki **üst kümesine** sahip bir yetki türü, daha az yetkiye sahip olanın
alt türüdür:

```
T with [A, B, C]  <:  T with [A, B]  <:  T with [A]
```

Yetki listeleri en az bir yetki içermelidir — boş bir `T with []` ayrıştırıcı tarafından `error<E076>` ile reddedilir (yetki niteleyicisi gerekmediğinde düz `T` kullanın).

Bu, çağrı noktalarındaki **otomatik yetki daraltmanın** (automatic attenuation)
temelidir. Hiçbir zaman dönüşüm yazmazsınız — derleyici, çağrılanın talep
ettiği yetkilerin çağıranın sağladıklarının bir alt kümesi olduğunu denetler.

```verum
fn audit(db: Database with [Read, Write, Admin])
    using [AuditLog]
{
    log_stats(db);      // fn log_stats(db: Database with [Read]) çağırır
    migrate(db);        // fn migrate(db: Database with [Read, Write]) çağırır
    purge_deleted(db);  // fn purge(db: Database with [Admin]) çağırır
}
```

Üç iç çağrının tümü talep ettiklerinin bir alt türünü alır.

## Birleşim yoluyla bileşim {#composition-via-union}

Tek bir yetki öğesi, "bu yetkilerden herhangi biri yeterlidir" anlamına gelen
`|` ile bir **birleşim** olabilir:

```verum
fn log_access(resource: Resource with [Read | Execute]) { ... }
```

`Read | Execute`, ikisinden biri tarafından karşılanan tek bir yetki yuvasıdır.
Bir yetki listesindeki birleşim, iki ayrı yetki listelemekten farklıdır:

```verum
[Read | Execute]       // tek yuva, ikisinden biri gerekli
[Read, Execute]        // iki yuva, ikisi de gerekli
```

:::caution{title="Birleşim biçimi henüz derlenmiyor"}

Virgül biçimi uygulanmıştır; birleşim biçimi uygulanmamıştır. `Resource with
[Read, Execute]` ayrıştırılırken `Resource with [Read | Execute]` ifadesi
`unclosed delimiter ']'` bildirir — ayrıştırıcı yetki yuvası başına bir
tanımlayıcı okur ve `|` karakterinde durur. Seçimleme dilbilgisinde
(`capability_or_expr`) yer almaktadır, dolayısıyla bu özelliğe karşı alınmış bir
karar değil ayrıştırıcıdaki bir boşluktur.
Özellik gelene kadar gereksinimi virgüllü liste veya iki aşırı yükleme olarak
yazın.

:::

## İyileştirilmiş türleri bildirme {#declaring-refined-types}

Belirli bir daraltmayı adlandırmak için `type` kullanın:

```verum
type DatabaseFull     is Database with [Read, Write, Admin];
type DatabaseReadOnly is Database with [Read];
type DatabaseTxScope  is Database with [Read, Write, Transaction];
```

:::note{title="Daraltma zorunlu kılınır ve ad düz bir tanımlayıcıdır"}
`with [...]` gerçektir ve ZORUNLU KILINIR — daraltmanın düşürdüğü bir
yönteme yapılan çağrı reddedilir:

    fn f(x: FileRead) -> Unit { x.write_all("x") }
      -> error<E306>: capability violation: method `write_all` on
                     `File` requires `WriteOnly` capability

Gruplanmış, noktalı bir bildirim adı — `type File.Read is ...` — mevcut
değildir: `type_def` bir yol değil düz bir `identifier` alır
(`grammar/verum.ebnf`) ve ayrıştırıcı da bunu onaylayarak `error<E044>:
expected `is` keyword in type definition` bildirir. Gruplama yerine
`core/` ve `core-tests/` içinde halihazırda yazıldığı gibi önek kullanın —
`FileRead`, `DatabaseReadOnly`, `DbAdmin`.
:::

Önek yalnızca bir adlandırma uzlaşımıdır; çalışma zamanında hiçbir anlamı
yoktur. Anlamı taşıyan şey yetki listesidir.

Bundan sonra bir işlev sınırı bu dar adla konuşabilir:

```verum
public fn rates(db: DatabaseReadOnly) -> List<Rate> {
    db.query("SELECT ...").rows()
}

public fn migrate(db: &mut DatabaseFull)
    using [MigrationLog]
{
    with_transaction(db, |c| {
        c.execute(&"ALTER TABLE ...")?;
        Result.Ok(())
    })?;
}
```

## Bağlam sistemi ile etkileşim {#interaction-with-the-context-system}

Bağlamlar (`using [...]`) ve yetkiyle daraltılmış türler (`T with [...]`) ortogonal olarak bileşir: bağlamı `using [...]` içinde isteyin (isteğe bağlı olarak `Database.readonly()` gibi bir bağlam yöntemi üzerinden dönüştürerek) ve yetki nitelemeli değerleri tipli parametreler üzerinden geçirin:

```verum
fn page(
    req: Request,
    db: Database with [Read],
) -> Response
    using [Logger, Analytics if cfg.feature_flag]
{
    // Logger ve koşullu Analytics `using` üzerinden enjekte edilir (DI)
    // `db`, `with [Read]` ile tür düzeyinde daraltılır
}
```

`with [...]` ifadesinin bir tür ifadesi niteleyicisi olduğunu ve doğrudan bir `using [...]` tümcesi içinde ayrıştırılmadığını unutmayın; enjekte edilen bağlamları ya dönüştürülmüş bir bağlam yöntemi (örneğin `using [Database.readonly()]`) aracılığıyla ya da yetki nitelemeli bir tür parametresi geçirerek daraltın.

## Yetkilere saygı duyan standart kütüphane protokolleri {#stdlib-protocols-that-respect-capabilities}

Standart kütüphanedeki protokoller yetki talepleri üzerinde geneldir (generic).
Yaygın kalıp:

```verum
type Query is protocol {
    fn run<D: Database with [Read]>(&self, db: D) -> Rows;
};

type Mutation is protocol {
    fn apply<D: Database with [Write]>(&self, db: D) -> RowsAffected;
};
```

Bir `Mutation`, `DatabaseReadOnly` kabul edemez — protokol kısıtı bunu yasaklar.

## Sınırlarda yetki denetimleri {#capability-assertion-at-call-sites}

Normal Verum kodu içinde yetki denetimi tamamen statiktir — işlev parametre
türleri (`db: Database with [Read, Write]`) herhangi bir çalışma zamanı
makrosu veya dönüştürmesi olmadan daraltmayı derleme zamanında zorunlu kılar.

Türsüz sınırlarda (FFI tutamaçları veya dış tanımlayıcılar gibi), sınırı
izinleri doğrulayan ve daraltılmış yetki türünü taşıyan bir `Result` döndüren
denetimli bir kurucu içine sarın:

```verum
type CapabilityError is
    | MissingPermission(Text);

type RawHandle is {
    can_read:  Bool,
    can_write: Bool,
};

fn from_ffi(raw: RawHandle) -> Result<Database with [Read, Write], CapabilityError> {
    if !raw.can_read || !raw.can_write {
        return Result.Err(CapabilityError.MissingPermission("Read, Write"));
    }
    Result.Ok(Database.from_raw(raw))
}
```

Oluşturulduktan sonra statik alt tür bağıntısı yetki kümesini aşağı yönlü
her çağrı boyunca otomatik olarak taşır.

## `&T`, `&mut T` ve katmanlarla ilişkisi {#relationship-with-t-mut-t-and-tiers}

Yetki daraltma referans katmanlarından bağımsızdır. Bunları serbestçe
birleştirebilirsiniz:

```verum
fn read_rows(db: &(Database with [Read])) -> List<Row> { ... }
fn cb_tx(db: &checked mut (Database with [Read, Write, Transaction])) { ... }
```

Yetki listesi bir referans hedefi üzerinde olduğunda parantez içine alın:
`&(T with [R])`. Parantezsiz biçim `&T with [R]` "T'ye referans, ardından [R]
ile genişlet" olarak ayrıştırılır — iki farklı sözdizimsel konum, aynı net etki,
ancak açık parantezler tercih edilir.

## Örnekler {#examples}

### Salt okunur dosya tutamacı {#read-only-file-handle}

```verum
type FileRead is File with [Read];

fn count_lines(f: FileRead) -> Int {
    f.lines().count()
    // f.write(...) burada bir tür hatasıdır.
}
```

### Yalnızca yöneticiye açık göç (migration) {#admin-only-migration}

```verum
type DbAdmin is Database with [Read, Write, Admin];

public fn migrate_v3(db: DbAdmin) using [Logger] {
    db.write("CREATE TABLE ...");
    db.write("ALTER ROLE ...");
}
```

Yönetici olmayan bir çağıran, kapsamda `[Read, Write, Admin]` olmadan **işlevin
argüman türünü adlandıramaz bile**; yetki türleri ayrıcalık hatalarını işlev
sınırında yüzeye çıkarır.

### Asgari kimlik doğrulama güvenli günlükçü {#minimal-auth-safe-logger}

```verum
type LoggerNoAuth is Logger with [Logging];
// Logger'ın potansiyel olarak [Logging, Metrics, Config, Auth] taşıdığı varsayılır

fn fire_and_forget(msg: Text, log: LoggerNoAuth) {
    log.info(msg);
    // log.auth_token() bir tür hatasıdır
}
```

## Dilbilgisi {#grammar}

```ebnf
capability_type     = path_type , 'with' , capability_list ;
capability_list     = '[' , capability_item , { ',' , capability_item } , ']' ;
capability_item     = capability_name | capability_or_expr ;
capability_or_expr  = capability_name , '|' , capability_name
                    , { '|' , capability_name } ;
capability_name     = 'Read' | 'Write' | 'ReadWrite' | 'Admin' | 'Transaction'
                    | 'Network' | 'FileSystem' | 'Query' | 'Execute'
                    | 'Logging' | 'Metrics' | 'Config' | 'Cache' | 'Auth'
                    | identifier ;
```

## Ayrıca bkz. {#see-also}

- **[Bağlam Sistemi](/tr/docs/language/context-system)** — `using [...]`, DI.
- **[Referanslar](/tr/docs/language/references)** — üç katmanlı referanslar.
- **[Türler](/tr/docs/language/types)** — yetki türlerinin tür dilbilgisindeki yeri.
- **[`stdlib/security`](/tr/docs/stdlib/security)** — yetki farkındalıklı temel öğeler.
