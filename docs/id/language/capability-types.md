---
sidebar_position: 28
title: "Tipe Kapabilitas"
description: "Atenuasi kapabilitas yang aman terhadap tipe dengan T with [Read, Write, ...]."
locale: "id"
canonicalId: "language/capability-types"
canonicalSha256: "52d226786bd59cd2"
slug: "/id/docs/language/capability-types"
---

# Tipe Kapabilitas {#capability-types}

Verum memiliki dua mekanisme injeksi dependensi yang saling melengkapi:

- **Konteks** (`using [Database, Logger]`) — sumber daya *mana* yang dibutuhkan
  sebuah fungsi.
- **Kapabilitas** (`Database with [Read]`) — *apa* yang boleh dilakukan
  sebuah fungsi terhadap sumber daya yang sudah dimilikinya.

Tipe kapabilitas mempersempit API efektif suatu tipe pada tingkat tipe,
sebelum situs pemanggilan mana pun. `Database with [Read]` **tidak dapat** memanggil
`.write(...)` — bukan karena pemeriksaan *runtime*, melainkan karena resolusi
metode menolak menemukan simbol tersebut.

## Mulai cepat {#quick-start}

Nyatakan batas kapabilitas eksplisit saat ini menggunakan `context`, `using [...]`, dan `provide`:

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

## Perbandingan tiga lapisan kapabilitas {#three-capability-layers-compared}

| Mekanisme | Sintaks / Modul | Diterapkan kapan | Apa yang dikendalikan |
|---|---|---|---|
| **Sistem Konteks (DI)** | `using [Database, Logger]` + `provide` | Pengkabelan waktu-kompilasi + pencarian lokal-tugas | Dependensi layanan *mana* yang dapat dijangkau fungsi |
| **Tipe kapabilitas** | `Database with [Read]` | Resolusi metode waktu-kompilasi (0 ns) | *Operasi mana* yang terlihat pada handle yang sudah ada dalam cakupan (hanya atenuasi) |
| **CBGR `epoch_caps` & `PermissionRouter`** | Bit kapabilitas `ThinRef` / `core.security.permission` | Pemeriksaan batas memori/OS saat runtime | Hak baca/tulis/delegasi pointer dan kebijakan sumber daya OS host |

## Sintaks {#syntax}

```ebnf
capability_type = path_type , 'with' , capability_list ;
capability_list = '[' , capability_item , { ',' , capability_item } , ']' ;
capability_item = capability_name | capability_or_expr ;
capability_or_expr = capability_name , '|' , capability_name , { '|' , capability_name } ;
```

Contoh:

```verum
fn stats(db: Database with [Read]) -> Stats {
    // db.query(...) berfungsi (kapabilitas Read menyediakan .query)
    // db.write(...) ditolak saat pemeriksaan tipe
}
```

## Kosakata kapabilitas bawaan {#the-built-in-capability-vocabulary}

Dari tata bahasa:

```
Read | Write | ReadWrite | Admin | Transaction
Network | FileSystem | Query | Execute
Logging | Metrics | Config | Cache | Auth
```

Setiap `identifier` dapat berfungsi sebagai kapabilitas kustom, sehingga kode pengguna tidak
terbatas pada daftar bawaan — daftar bawaan hanyalah
konvensi yang dikenal kompiler dan digunakan oleh pustaka standar.

## Subtipe {#subtyping}

Tipe kapabilitas dengan **superset** kapabilitas merupakan subtipe dari
yang memiliki lebih sedikit kapabilitas:

```
T with [A, B, C]  <:  T with [A, B]  <:  T with [A]
```

Daftar kapabilitas harus berisi setidaknya satu kapabilitas — bentuk kosong `T with []` ditolak oleh pengurai dengan `error<E076>` (gunakan `T` biasa ketika tidak ada pengualifikasi kapabilitas yang diperlukan).

Ini menjadi dasar **atenuasi otomatis** di situs pemanggilan. Anda tidak pernah
menulis konversi — kompiler memeriksa bahwa kapabilitas apa pun yang diminta
oleh *callee* merupakan himpunan bagian dari yang dipasok oleh pemanggil.

```verum
fn audit(db: Database with [Read, Write, Admin])
    using [AuditLog]
{
    log_stats(db);      // memanggil fn log_stats(db: Database with [Read])
    migrate(db);        // memanggil fn migrate(db: Database with [Read, Write])
    purge_deleted(db);  // memanggil fn purge(db: Database with [Admin])
}
```

Ketiga pemanggilan di dalamnya menerima subtipe dari apa yang mereka minta.

## Komposisi melalui union {#composition-via-union}

Satu item kapabilitas dapat berupa **union** dengan `|`, yang berarti "salah satu dari
kapabilitas ini sudah mencukupi":

```verum
fn log_access(resource: Resource with [Read | Execute]) { ... }
```

`Read | Execute` adalah satu slot kapabilitas yang dipenuhi oleh salah satunya. Union
dalam daftar kapabilitas berbeda dengan mencantumkan dua kapabilitas
terpisah:

```verum
[Read | Execute]       // satu slot, salah satu dari keduanya diperlukan
[Read, Execute]        // dua slot, keduanya diperlukan
```

:::caution{title="Bentuk union belum dapat dikompilasi saat ini"}

Bentuk koma sudah diimplementasikan; bentuk union belum. `Resource with
[Read, Execute]` dapat diurai, sedangkan `Resource with [Read | Execute]` melaporkan
`unclosed delimiter ']'` — pengurai membaca satu pengidentifikasi per
slot kapabilitas dan berhenti pada `|`. Alternasi sudah ada dalam tata bahasa
(`capability_or_expr`), jadi ini adalah celah pada pengurai, bukan keputusan
penolakan fitur tersebut.
Tuliskan persyaratannya sebagai daftar koma, atau sebagai dua *overload*, hingga fitur ini
tersedia.

:::

## Mendeklarasikan tipe yang disempurnakan {#declaring-refined-types}

Gunakan `type` untuk menamai atenuasi tertentu:

```verum
type DatabaseFull     is Database with [Read, Write, Admin];
type DatabaseReadOnly is Database with [Read];
type DatabaseTxScope  is Database with [Read, Write, Transaction];
```

:::note{title="Atenuasi ditegakkan, dan namanya adalah pengidentifikasi polos"}
`with [...]` itu nyata dan DITEGAKKAN — pemanggilan ke
metode yang dihilangkan oleh atenuasi akan ditolak:

    fn f(x: FileRead) -> Unit { x.write_all("x") }
      -> error<E306>: capability violation: method `write_all` on
                     `File` requires `WriteOnly` capability

Nama deklarasi yang dikelompokkan dengan titik — `type File.Read is ...` — tidak
tersedia: `type_def` mengambil `identifier` polos, bukan jalur
(`grammar/verum.ebnf`), dan pengurai sepakat, melaporkan `error<E044>:
expected `is` keyword in type definition`. Gunakan awalan alih-alih pengelompokan —
`FileRead`, `DatabaseReadOnly`, `DbAdmin` — seperti yang sudah ditulis di `core/` dan
`core-tests/`.
:::

Awalan tersebut hanyalah konvensi penamaan; ia tidak memiliki arti *runtime*. Yang
membawa arti adalah daftar kapabilitasnya.

Batas fungsi kemudian dapat menggunakan nama yang lebih sempit tersebut:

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

## Interaksi dengan sistem konteks {#interaction-with-the-context-system}

Konteks (`using [...]`) dan tipe yang diatenuasi kapabilitas (`T with [...]`) berkomposisi secara ortogonal: minta konteks di dalam `using [...]` (secara opsional mentransformasikannya melalui metode konteks seperti `Database.readonly()`), dan teruskan nilai berkualifikasi kapabilitas melalui parameter bertipe:

```verum
fn page(
    req: Request,
    db: Database with [Read],
) -> Response
    using [Logger, Analytics if cfg.feature_flag]
{
    // Logger dan Analytics kondisional diinjeksikan melalui `using` (DI)
    // `db` dipersempit pada tingkat tipe melalui `with [Read]`
}
```

Perhatikan bahwa `with [...]` adalah pengualifikasi ekspresi-tipe dan tidak dapat diurai secara langsung di dalam klausa `using [...]`; persempit konteks yang diinjeksikan baik melalui metode konteks yang ditransformasikan (misalnya `using [Database.readonly()]`) maupun dengan meneruskan parameter tipe berkualifikasi kapabilitas.

## Protokol stdlib yang menghormati kapabilitas {#stdlib-protocols-that-respect-capabilities}

Protokol dalam pustaka standar bersifat generik terhadap permintaan
kapabilitasnya. Pola umumnya:

```verum
type Query is protocol {
    fn run<D: Database with [Read]>(&self, db: D) -> Rows;
};

type Mutation is protocol {
    fn apply<D: Database with [Write]>(&self, db: D) -> RowsAffected;
};
```

Sebuah `Mutation` tidak dapat menerima `DatabaseReadOnly` — batas protokol
melarangnya.

## Pemeriksaan kapabilitas di batas {#capability-assertion-at-call-sites}

Di dalam kode Verum biasa, pemeriksaan kapabilitas bersifat statis sepenuhnya —
tipe parameter fungsi (`db: Database with [Read, Write]`) menegakkan atenuasi
pada waktu kompilasi tanpa makro atau cast waktu jalan apa pun.

Pada batas tanpa tipe (seperti *handle* FFI atau deskriptor eksternal), bungkus
batas tersebut dalam konstruktor terperiksa yang memvalidasi izin dan
mengembalikan `Result` yang membawa tipe kapabilitas yang telah dipersempit:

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

Setelah dikonstruksi, relasi subtipe statis membawa himpunan kapabilitas
melalui setiap pemanggilan hilir secara otomatis.

## Hubungan dengan `&T`, `&mut T`, dan tingkat referensi {#relationship-with-t-mut-t-and-tiers}

Atenuasi kapabilitas independen dari tingkat referensi. Anda dapat
menggabungkannya secara bebas:

```verum
fn read_rows(db: &(Database with [Read])) -> List<Row> { ... }
fn cb_tx(db: &checked mut (Database with [Read, Write, Transaction])) { ... }
```

Ketika daftar kapabilitas berada pada target referensi, beri tanda kurung:
`&(T with [R])`. Bentuk tanpa tanda kurung `&T with [R]` diurai sebagai
"referensi ke T, lalu perluas dengan [R]" — dua posisi sintaktis yang berbeda,
efek akhir yang sama, tetapi tanda kurung eksplisit lebih disukai.

## Contoh {#examples}

### *Handle* berkas hanya-baca {#read-only-file-handle}

```verum
type FileRead is File with [Read];

fn count_lines(f: FileRead) -> Int {
    f.lines().count()
    // f.write(...) adalah galat tipe di sini.
}
```

### Migrasi khusus admin {#admin-only-migration}

```verum
type DbAdmin is Database with [Read, Write, Admin];

public fn migrate_v3(db: DbAdmin) using [Logger] {
    db.write("CREATE TABLE ...");
    db.write("ALTER ROLE ...");
}
```

Pemanggil non-admin **bahkan tidak dapat menamai tipe argumen fungsi tersebut**
tanpa memiliki `[Read, Write, Admin]` dalam cakupan; tipe kapabilitas
memunculkan kegagalan hak istimewa di batas fungsi.

### Pencatat (*logger*) minimal aman-autentikasi {#minimal-auth-safe-logger}

```verum
type LoggerNoAuth is Logger with [Logging];
// Logger diasumsikan berpotensi membawa [Logging, Metrics, Config, Auth]

fn fire_and_forget(msg: Text, log: LoggerNoAuth) {
    log.info(msg);
    // log.auth_token() adalah galat tipe
}
```

## Tata bahasa {#grammar}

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

## Lihat juga {#see-also}

- **[Sistem Konteks](/id/docs/language/context-system)** — `using [...]`, DI.
- **[Referensi](/id/docs/language/references)** — referensi tiga tingkat.
- **[Tipe](/id/docs/language/types)** — tempat tipe kapabilitas dalam tata bahasa tipe.
- **[`stdlib/security`](/id/docs/stdlib/security)** — primitif sadar-kapabilitas.
