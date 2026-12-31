---
sidebar_position: 10
title: "id — benzersiz tanımlayıcılar"
description: "UUID (v4 ve v7), ULID, NanoID ve 64 bitlik Snowflake tanımlayıcı üreteçleri, ayrıştırıcıları ve seçim kılavuzu."
status: partial
status_detail: "UUID, ULID, NanoID ve Snowflake ayrıştırma, yerleşim, protokol uygulamaları (Eq/Ord/Clone/Display/Debug) ve üreteç paketleri core-tests/base/{uuid,ulid,nanoid,snowflake} ile tüm core-tests/id/{protocols,nanoid,snowflake,ulid,uuid} paketleri genelinde kısmi yorumlayıcı kapsamına sahiptir; yerel AOT denkliği izlenmeye devam etmektedir."
locale: "tr"
canonicalId: "stdlib/id"
canonicalSha256: "318608bda4b7e641"
slug: "/tr/docs/stdlib/id"
---

# `core.id` — Benzersiz tanımlayıcılar {#core-id-unique-identifiers}

`core.id`, **Halka 2 (data)** katmanında dört tanımlayıcı üreteci sunar:
RFC 9562 UUID'leri (`uuid`), Crockford Base32 ULID'leri (`ulid`), URL güvenli
NanoID'ler (`nanoid`) ve 64 bitlik Snowflake kimlikleri (`snowflake`).

`core.id` **hiçbir kök yeniden dışa aktarımına sahip değildir** — her zaman
belirli alt modülden bağlayın (`core.id.uuid`, `core.id.ulid`,
`core.id.nanoid` veya `core.id.snowflake`).

## Bir tanımlayıcı biçimi seçme {#choosing-an-identifier-format}

| Modül | Boyut | Kurallı metin | Zaman sıralı | Entropi kaynağı | Eşgüdüm | En iyi kullanım |
| --- | --- | --- | --- | --- | --- | --- |
| `core.id.uuid` (v4) | 128 bit | 36 karakter (`8-4-4-4-12` onaltılık) | Hayır | İşletim sistemi CSPRNG (122 bit) | Yok | Oluşturma zamanının gizli kalması gereken sistemler arası birlikte çalışabilirlik. |
| `core.id.uuid` (v7) | 128 bit | 36 karakter (`8-4-4-4-12` onaltılık) | Evet (ms + 12 bit atomik sayaç) | İşletim sistemi CSPRNG (62 bit) | Yok | İlişkisel veritabanı birincil anahtarları (B-ağacı yerelliği) ve RFC 9562 birlikte çalışabilirliği. |
| `core.id.ulid` | 128 bit | 26 karakter (Crockford Base32) | Evet (48 bit ms) | İşletim sistemi CSPRNG (80 bit) | Yok | Kompakt, URL güvenli, kopyala-yapıştır dostu zaman sıralı anahtarlar. |
| `core.id.nanoid` | Yapılandırılabilir (varsayılan ~126 bit) | 21 karakter (varsayılan `A-Za-z0-9_-`) | Hayır | İşletim sistemi CSPRNG (ret örneklemeli) | Yok | Kısa URL takma adları (slug), genel kaynak belirteçleri, özel alfabeler. |
| `core.id.snowflake` | 64 bit | İşaretsiz 64 bit tamsayı | Evet (41 bit ms + 12 bit sıra) | **Yok** (saat + işçi + sıra) | Düğüm başına benzersiz `worker_id` (`0..=1023`) | Parçalanmış (sharded) filolarda kompakt 8 baytlık tamsayı birincil anahtarları ve bölüm anahtarları. |

## Hızlı başlangıç {#quick-start}

Monotonik RFC 9562 UUIDv7 tanımlayıcıları üretin ve deterministik Crockford Base32 ULID'leriyle birlikte kurallı metin gösterimlerini gidiş-dönüş dönüştürün:

```verum
mount core.id.uuid.{v7, parse};
mount core.id.ulid.{Ulid, from_parts};

fn main() {
    // Time-ordered, intra-millisecond monotonic RFC 9562 UUIDv7
    let a = v7();
    let b = v7();
    assert_eq(a.version(), 7);
    assert(a < b);

    let wire = a.to_text();
    assert_eq(parse(&wire).unwrap(), a);

    // Deterministic 26-char Crockford Base32 ULID fixture & parse round-trip
    let u = from_parts(1_700_000_000_000, 42);
    let decoded = Ulid.parse(&u.to_text()).unwrap();
    assert_eq(decoded.timestamp_ms(), 1_700_000_000_000_u64);
    assert_eq(decoded, u);
}
```

## `core.id.uuid` — RFC 9562 UUID'leri {#core-id-uuid-rfc-9562-uuids}

`core.id.uuid`, 128 bitlik UUID'ler üretir, biçimlendirir, ayrıştırır ve
sıralar. `Uuid` iki 64 bitlik yarıyı gizli olarak saklar ve `Clone`,
`PartialEq`, `Eq`, `Ord` (16 big-endian ağ sırası baytı boyunca sözlüksel),
`Display` (kurallı küçük harf `8-4-4-4-12` onaltılık) ile `Debug` uygular.

- **Sürüm 4 (`Uuid.new_v4` / `v4`):** 122 bit işletim sistemi CSPRNG entropisi artı RFC 9562 sürüm (`0b0100`) ve varyant (`0b10`) bitleri.
- **Sürüm 7 (`Uuid.new_v7` / `v7`):** 48 bitlik Unix milisaniye zaman damgası (`SystemTime.now()` kaynağından), 4 bitlik sürüm (`0b0111`), **12 bitlik süreç geneli atomik monotonik sayaç** (`rand_a`, RFC 9562 §6.2 Yöntem 1 uyarınca), 2 bitlik varyant (`0b10`) ve 62 CSPRNG rastgele biti (`rand_b`). Aynı milisaniye içinde basılan kimlikler basım sırasını korur; duvar saati geriye giderse saklanan milisaniye sabit kalır ve saat yetişene kadar sayacı ilerletir. Bir milisaniye içinde >4.096 v7 kimliğinde üreteç `rand_b` bitlerini tüketmek yerine saati yeniden okur ve bir sonraki milisaniyeyi bekler.

### UUID API başvurusu {#uuid-api-reference}

| Öğe | İmza | Açıklama |
| --- | --- | --- |
| `Uuid.new_v4` / `v4` | `fn new_v4() -> Uuid` | `core.sys.common.random_bytes` kullanarak rastgele bir v4 UUID üretir. |
| `Uuid.new_v7` / `v7` | `fn new_v7() -> Uuid` | Zaman sıralı, milisaniye içi monotonik bir v7 UUID üretir. |
| `Uuid.nil` / `nil` | `fn nil() -> Uuid` | Tamamı sıfır nil UUID (`00000000-0000-0000-0000-000000000000`, RFC 9562 §5.9) döndürür. |
| `Uuid.max` / `max` | `fn max() -> Uuid` | Tamamı bir max UUID (`ffffffff-ffff-ffff-ffff-ffffffffffff`, RFC 9562 §5.10) döndürür. |
| `Uuid.is_nil` / `Uuid.is_max` | `fn ...(&self) -> Bool` | Tüm 128 bitin sıfır (`nil`) veya bir (`max`) olup olmadığını denetler. |
| `Uuid.from_bytes` | `fn from_bytes(buf: &[Byte; 16]) -> Uuid` | 16 big-endian bayttan oluşturur. |
| `Uuid.parse` / `parse` | `fn parse(s: &Text) -> Result<Uuid, UuidError>` | Kurallı 36 karakterlik tireli onaltılık metni (büyük veya küçük harf) ayrıştırır. 8, 13, 18 ve 23 bayt kaydırmalarında `-` gerektirir. |
| `Uuid.version` | `fn version(&self) -> Int` | 4 bitlik sürüm yarı baytını (`0..=15`; v4 için `4`, v7 için `7`) çıkarır. |
| `Uuid.to_bytes` | `fn to_bytes(&self) -> [Byte; 16]` | 16 big-endian bayta serileştirir. |
| `Uuid.to_text` | `fn to_text(&self) -> Text` | Tirelerle kurallı küçük harf `8-4-4-4-12` onaltılık olarak biçimlendirir. |
| `UuidError` | `{ position: Int, message: Text }` (gizli alanlar) | `Display`, `Debug`, `PartialEq` ve `Eq` uygulayan ayrıştırma hatası. |

### UUID örneği {#uuid-example}

```verum
mount core.id.uuid.{Uuid, v4, v7, parse};

fn main() {
    let a = v7();
    let b = v7();
    assert_eq(a.version(), 7);
    assert(a < b);

    let token = v4();
    let wire = token.to_text();
    let decoded = parse(&wire).unwrap();
    assert_eq(token, decoded);

    // Lexicographic byte ordering: 0x7f... sorts before 0x80...
    let lo = Uuid.parse(&"7fffffff-ffff-ffff-ffff-ffffffffffff").unwrap();
    let hi = Uuid.parse(&"80000000-0000-0000-0000-000000000000").unwrap();
    assert(lo < hi);
}
```

## `core.id.ulid` — Crockford Base32 ULID'leri {#core-id-ulid-crockford-base32-ulids}

Bir ULID, 48 bitlik bir Unix milisaniye zaman damgası ve ardından 80 bitlik
işletim sistemi CSPRNG rastgeleliğini 128 bite paketler ve 26 büyük harfli
Crockford Base32 karakteri (`I`, `L`, `O`, `U` hariç `0-9`, `A-Z`) olarak
işler.

`Ulid.parse` ve `parse`, büyük/küçük harfe duyarsız Crockford Base32
girdisini kabul eder ve `I`/`L` takma adlarını `1`'e, `O` harfini `0`'a
eşler. Baştaki basamak `0..=7` aralığına çözümlenmelidir; `8..=31`
değerleri 128 biti aşar ve [ULID belirtimi](https://github.com/ulid/spec#overflow-errors-when-parsing-base32-strings)
uyarınca `UlidError.Overflow` döndürür.

### ULID API başvurusu {#ulid-api-reference}

| Öğe | İmza | Açıklama |
| --- | --- | --- |
| `ULID_ALPHABET` | `const ULID_ALPHABET: [Byte; 32]` | Kurallı 32 baytlık Crockford Base32 alfabesi. |
| `Ulid.new` / `Ulid.now` / `generate` | `fn new() -> Ulid` | `SystemTime.now()` ve 10 işletim sistemi CSPRNG baytından taze bir ULID üretir. |
| `Ulid.parse` / `parse` | `fn parse(s: &Text) -> Result<Ulid, UlidError>` | 26 karakterlik bir Crockford Base32 dizgesinin kodunu çözer. |
| `Ulid.from_parts` | `fn from_parts(timestamp_ms: UInt64, rand: &[Byte; 10]) -> Ulid` | Açık bir 48 bitlik zaman damgası ve 10 baytlık rastgele yükten oluşturur. `timestamp_ms > 0xFFFFFFFFFFFF_u64` ise panikler. |
| `Ulid.from_parts_seeded` | `fn from_parts_seeded(timestamp_ms: UInt64, rand_seed: UInt64) -> Ulid` | `rand_seed` değerinin 8 little-endian baytını ilk 8 rastgele bayta yerleştiren belirlenimci test kurucusu (son 2 bayt sıfır). |
| `from_parts` *(serbest işlev)* | `fn from_parts(timestamp_ms: Int, rand_seed: Int) -> Ulid` | `Ulid.from_parts_seeded` için serbest işlev takma adı (negatif girdileri `0_u64` değerine sabitler). |
| `Ulid.nil` | `fn nil() -> Ulid` | Tamamı sıfır nil ULID (`00000000000000000000000000`) döndürür. |
| `Ulid.is_nil` | `fn is_nil(&self) -> Bool` | Tüm 128 bit sıfır ise ve yalnızca bu durumda `true` döndürür. |
| `Ulid.from_bytes` | `fn from_bytes(buf: &[Byte; 16]) -> Ulid` | 16 big-endian bayttan (6 baytlık zaman damgası + 10 baytlık rastgelelik) oluşturur. |
| `Ulid.to_bytes` | `fn to_bytes(&self) -> [Byte; 16]` | 16 big-endian bayta serileştirir. |
| `Ulid.timestamp_ms` | `fn timestamp_ms(&self) -> UInt64` | 48 bitlik Unix milisaniye zaman damgasını çıkarır. |
| `Ulid.to_text` | `fn to_text(&self) -> Text` | 26 büyük harfli Crockford Base32 karakteri olarak biçimlendirir (`Display` tarafından da kullanılır). |
| `UlidError` | `InvalidLength(Int)` veya `InvalidCharacter(Byte)` veya `Overflow` | `Display`, `Debug`, `PartialEq` ve `Eq` uygulayan ayrıştırma hatası. |

`Ulid`; `Clone`, `PartialEq`, `Eq`, `Ord` (Crockford Base32 ile eşleşen sözlüksel 128 bitlik big-endian sıralama), `Display` ve `Debug` uygular.

:::caution{title="Ulid.from_parts ve serbest işlev from_parts"}
Statik yöntem `Ulid.from_parts(timestamp_ms: UInt64, rand: &[Byte; 10])` açık
bir 10 baytlık rastgele dizi alırken, serbest işlev `core.id.ulid.from_parts(timestamp_ms: Int, rand_seed: Int)`
`Ulid.from_parts_seeded` işlevine iletir.
:::

### ULID örneği {#ulid-example}

```verum
mount core.id.ulid.{Ulid, UlidError, from_parts};

fn main() {
    let parsed = Ulid.parse(&"014d2pf2db20s58xmrqbefw492").unwrap();
    assert_eq(parsed.timestamp_ms(), 0x0123456789ab_u64);
    assert_eq(parsed.to_text(), "014D2PF2DB20S58XMRQBEFW492");
    assert(Ulid.parse(&"80000000000000000000000000") is Result.Err(UlidError.Overflow));

    // Deterministic test fixture via the seeded free function:
    let zero = from_parts(0, 0);
    assert_eq(zero.to_text(), "00000000000000000000000000");
}
```

## `core.id.nanoid` — Kompakt URL güvenli kimlikler {#core-id-nanoid-compact-url-safe-ids}

`core.id.nanoid`, işletim sistemi CSPRNG baytları (`core.sys.common.random_bytes`)
üzerinde tarafsız ikinin kuvveti bit maskesi ret örneklemesi kullanarak kısa
rastgele dizgeler üretir. Varsayılan 21 karakterlik URL güvenli alfabe
(`A-Z`, `a-z`, `0-9`, `_`, `-`) 126 bit entropi sağlar.

### NanoID API başvurusu {#nanoid-api-reference}

| Öğe | İmza | Açıklama |
| --- | --- | --- |
| `NANOID_DEFAULT_LENGTH` / `DEFAULT_LEN` | `const ...: Int = 21` | Varsayılan uzunluk (64 sembol üzerinden 21 karakter = 126 bit). |
| `NANOID_ALPHABET` | `const NANOID_ALPHABET: [Byte; 64]` | Varsayılan URL güvenli alfabe (`A-Za-z0-9_-`). |
| `NANOID_DEFAULT_ALPHABET` | `const NANOID_DEFAULT_ALPHABET: &[Byte; 64]` | `NANOID_ALPHABET` için referans takma adı. |
| `generate` | `fn generate() -> Text` | 21 karakterlik URL güvenli kimlik üretir. |
| `generate_len` / `generate_with_length` | `fn generate_len(n: Int) -> Text` | `n` karakterlik URL güvenli kimlik üretir. |
| `generate_with_alphabet` | `fn generate_with_alphabet(alphabet: &[Byte], n: Int) -> Text` | En fazla 256 skalerlik (en fazla 1024 ham bayt) bir UTF-8 `alphabet` içinden tekdüze olarak `n` Unicode skaleri örnekler. |

**Alfabe doğrulama kuralları:**

- Boş bir `alphabet` veya `n <= 0` entropi istemeden boş `Text` döndürür.
- Geçersiz UTF-8, `1024` üzerindeki ham bayt uzunlukları veya `256` adetten fazla
  Unicode skaleri entropi istenmeden önce paniğe yol açar.
- Örneklenen her konum bir tam Unicode skaleri üretir; örneğin
  `generate_with_alphabet("é".as_bytes(), 4)` çağrısı `"éééé"` döndürür.

### NanoID örneği {#nanoid-example}

```verum
mount core.id.nanoid.{generate, generate_len, generate_with_alphabet};

fn main() {
    let slug = generate();
    assert_eq(slug.len(), 21);

    let short = generate_len(10);
    assert_eq(short.len(), 10);

    let hex_id = generate_with_alphabet(b"0123456789abcdef", 16);
    assert_eq(hex_id.len(), 16);
}
```

## `core.id.snowflake` — 64 bitlik zaman sıralı kimlikler {#core-id-snowflake-64-bit-time-ordered-ids}

Bir Snowflake kimliği, **hiç rastgele entropi kullanmadan** üç işaretsiz
alanı pozitif bir 64 bitlik tamsayıya paketler:

```text
bit 63      : 0 (always non-negative when read as signed Int64)
bits 62..22 : 41-bit millisecond offset since configured epoch_ms (~69.7 years)
bits 21..12 : 10-bit worker_id (0..=1023)
bits 11..0  : 12-bit per-millisecond sequence (0..=4095)
```

Sistem saati geriye giderse (`now_ms < last_ts_ms`), `next_id` monoton
olmayan bir kimlik yaymak yerine `SnowflakeError.ClockRegressed(delta_ms)`
döndürür. Sistem saati yapılandırılmış başlangıç zamanından önceyse
(`now_ms < epoch_ms`), `next_id` `SnowflakeError.ClockBeforeEpoch(delta_ms)`
döndürür. Bir milisaniye içindeki 4.096 sıra yuvasının tamamı tüketildiğinde
`next_id`, bir sonraki milisaniye tikine kadar meşgul bekler.

### Snowflake API başvurusu {#snowflake-api-reference}

| Öğe | İmza / Değer | Açıklama |
| --- | --- | --- |
| `WORKER_BITS` / `SEQUENCE_BITS` | `10` / `12` (`Int`) | İşçi kimliği ve sıra alanları için bit genişlikleri. |
| `MAX_WORKER` / `MAX_SEQUENCE` | `1023_u64` / `4095_u64` (`UInt64`) | İşçi kimliği ve ms başına sıra için kapsayıcı üst sınırlar. |
| `WORKER_SHIFT` / `TIMESTAMP_SHIFT` | `12_u64` / `22_u64` (`UInt64`) | 64 bitlik kimlik içindeki bit kaydırma ofsetleri. |
| `DEFAULT_EPOCH_MS` | `1_288_834_974_657_u64` | Varsayılan Twitter başlangıcı (`2010-11-04T01:42:54.657Z`). |
| `Snowflake.new` / `with_epoch` | `fn new(epoch_ms: UInt64, worker_id: UInt64) -> Result<Snowflake, SnowflakeError>` | Özel bir başlangıçla üreteç oluşturur; `worker_id > 1023` durumunu reddeder. |
| `Snowflake.using_default_epoch` / `using_default_epoch` | `fn using_default_epoch(worker_id: UInt64) -> Result<Snowflake, SnowflakeError>` | `DEFAULT_EPOCH_MS` kullanarak oluşturur. |
| `Snowflake.next_id` | `fn next_id(&mut self) -> Result<UInt64, SnowflakeError>` | Bir sonraki kesinlikle artan 64 bitlik kimliği yayar. |
| `Snowflake.worker_id` / `epoch_ms` | `fn ...(&self) -> UInt64` | Üretecin bağlı işçi kimliğini veya başlangıcını okur. |
| `parse` | `fn parse(id: UInt64, epoch_ms: UInt64) -> SnowflakeParts` | 64 bitlik bir kimliği zaman damgası, işçi kimliği ve sıraya ayrıştırır. |
| `SnowflakeParts` | `timestamp_ms()`, `worker_id()`, `sequence()` (`-> UInt64`) | Salt okunur kodu çözülmüş görünüm (gizli alanlar; `PartialEq`, `Eq`, `Debug` uygular). |
| `SnowflakeError` | `WorkerIdOutOfRange(UInt64)` veya `ClockRegressed(UInt64)` veya `ClockBeforeEpoch(UInt64)` | `Display`, `Debug`, `PartialEq` ve `Eq` uygulayan hata türü. |

### Snowflake örneği {#snowflake-example}

```verum
mount core.id.snowflake.{Snowflake, parse, DEFAULT_EPOCH_MS};

fn main() {
    let mut gen = Snowflake.using_default_epoch(7_u64).unwrap();
    let id = gen.next_id().unwrap();
    let parts = parse(id, DEFAULT_EPOCH_MS);

    assert(parts.timestamp_ms() >= DEFAULT_EPOCH_MS);
    assert_eq(parts.worker_id(), 7_u64);
    assert_eq(parts.sequence(), 0_u64);
}
```

## Güvenlik sınırı: bir tanımlayıcı bir gizli bilgi değildir {#security-boundary-an-identifier-is-not-a-secret}

:::warning{title="Entropi kaynakları ve bilgi sızıntısı"}
- `uuid`, `ulid` ve `nanoid` rastgele baytlarını doğrudan `core.sys.common.random_bytes` üzerinden işletim sistemi CSPRNG'sinden çeker ve sıfır entropili tanımlayıcılar yaymak yerine çekirdek entropisi kullanılamıyorsa **panikler**.
- `snowflake` **sıfır rastgele entropi** çeker — çıktısı tamamen duvar saati zamanı, işçi kimliği ve sıra numarası tarafından belirlenir.
- `uuid` v7, `ulid` ve `snowflake` tasarım gereği oluşturma zaman damgalarını gömer; birini elinde tutan herkes ne zaman düzenlendiğini okuyabilir (ve `snowflake` için işçi topolojisi ile basım hızını çıkarabilir).
- Hiçbir `core.id` biçimini kriptografik anahtar, MAC veya parola sıfırlama gizli bilgisi olarak kullanmayın. Gizli malzeme için [`core.random.secure`](/tr/docs/stdlib/random), içerik adresleme için [`core.hash`](/tr/docs/stdlib/hash) ve kimliği doğrulanmış etiketler için [`core.mac`](/tr/docs/stdlib/mac) kullanın.
:::

## Modül başına durum {#per-module-status}

| Dosya | Durum | Notlar |
| --- | --- | --- |
| `uuid.vr` | **partial** | [core-tests/base/uuid](https://github.com/verum-lang/verum/tree/main/core-tests/base/uuid) ve [core-tests/id/protocols](https://github.com/verum-lang/verum/tree/main/core-tests/id/protocols) — `Uuid.parse`, `from_bytes`/`to_bytes`, `nil`/`max`, `Display`/`Debug`, sıralama ve v4/v7 üretimi yorumlayıcı altında kapsanır. |
| `ulid.vr` | **partial** | [core-tests/base/ulid](https://github.com/verum-lang/verum/tree/main/core-tests/base/ulid) ve [core-tests/id/protocols](https://github.com/verum-lang/verum/tree/main/core-tests/id/protocols) — yorumlayıcı üretimi, biçimlendirmeyi, ayrıştırmayı, `nil`/`from_bytes`/`to_bytes` ile `Clone`/`Eq`/`Ord`/`Display`/`Debug` uygulamalarını kapsar; sabit dizi argümanları için yerel AOT denkliği izlenmeye devam etmektedir. |
| `nanoid.vr` | **partial** | [core-tests/base/nanoid](https://github.com/verum-lang/verum/tree/main/core-tests/base/nanoid) — varsayılan URL güvenli alfabeyi, özel uzunluğu ve UTF-8 alfabe doğrulamasını kapsar. |
| `snowflake.vr` | **partial** | [core-tests/base/snowflake](https://github.com/verum-lang/verum/tree/main/core-tests/base/snowflake) — birim, özellik, tümleştirme ve gerileme paketleri `Snowflake.new` doğrulamasını, yerleşim sabitlerini, `SnowflakeError`, parse/build kimliğini ve `SnowflakeParts` erişimcilerini kapsar. |

## Ayrıca bkz. {#see-also}

- [`core.random`](/tr/docs/stdlib/random) — işletim sistemi CSPRNG baytları (`secure`) ve yeniden üretilebilir PRNG'ler (`deterministic`).
- [`core.hash`](/tr/docs/stdlib/hash) — içerik adresleme için kriptografik ve hızlı özetleme.
- [`core.mac`](/tr/docs/stdlib/mac) — anahtarlı ileti kimlik doğrulama kodları.
- [`core.time`](/tr/docs/stdlib/time) — duvar saati `SystemTime` ve monotonik `Instant`.
