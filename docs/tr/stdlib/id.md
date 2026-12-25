---
sidebar_position: 10
title: id — benzersiz tanımlayıcılar
description: "UUID, ULID, NanoID ve Snowflake. Dilin temel ilkelleri değillerdir — bir saati okurlar ve entropi çekerler."
status: partial
locale: "tr"
canonicalId: "stdlib/id"
canonicalSha256: "6ec048fdc6e4c68d"
slug: "/tr/docs/stdlib/id"
---

# `core.id` — benzersiz tanımlayıcılar {#core-id-unique-identifiers}

Çakışmaması gereken tanımlayıcılar için üreteçler.

Standart kütüphanenin halka yasası bunun sonucunu ölçene dek `core/base/`
içinde yer alıyorlardı: `base` halka 0'dır, yani dilin kendi söz dağarcığıdır
ve bu modüller `core.time.system_time`'ı (halka 2) bağlar (`mount`).
`core.base.snowflake`, bir Snowflake kimliğinin `Maybe` ve `Result` ile yan
yana DİLİN bir ilkeli olduğunu iddia ediyordu. Değildir — o bir zaman
damgası, bir makine kimliği ve bir sıra numarasıdır.

| modül | yapı |
|---|---|
| `core.id.uuid` | RFC 9562 UUID'leri |
| `core.id.ulid` | sözlüksel olarak sıralanabilir, zaman damgası ön ekli (Crockford base32) |
| `core.id.nanoid` | kısa, URL güvenli, yalnızca entropi — 21 karakter, 126 bit |
| `core.id.snowflake` | 64 bit: zaman damgası + makine + sıra |

## NanoID alfabeleri {#nanoid-alphabets}

`generate_with_alphabet(alphabet, n)` en fazla 256 sembol içeren bir UTF-8 bayt dilimi kabul eder. Örneklenen her sembol tek bir tam Unicode skaleridir. `é` alfabesi ve dört istenen uzunlukla sonuç `éééé` olur. Hatalı biçimlendirilmiş veya aşırı büyük bir alfabe, üreteç entropi istemeden önce paniğe yol açar. Boş bir alfabe veya pozitif olmayan bir istenen uzunluk boş metin döndürür.

## ULID metin biçimi {#ulid-text-format}

`Ulid.parse` ve `parse` aynı 26 Crockford Base32 basamağını okur. Her ikisi de küçük harfli girdiyi ve 1 için I ile L, 0 için O takma adlarını kabul eder. İlk basamak 0 ile 7 arasında bir değere çözümlenmelidir. Daha büyük bir değer `UlidError.Overflow` döndürür. Biçimlendirici, zaman damgasını ve ardından ağ sırasındaki on entropi baytının tamamını büyük harf basamaklarla yayar. [ULID belirtimi](https://github.com/ulid/spec#overflow-errors-when-parsing-base32-strings)

```verum
mount core.id.ulid.{Ulid, UlidError};

fn main() {
    let value = Ulid.parse(&"014d2pf2db20s58xmrqbefw492").unwrap();
    assert(value.timestamp_ms() == 0x0123456789ab);
    assert(value.to_text().eq("014D2PF2DB20S58XMRQBEFW492"));
    assert(Ulid.parse(&"80000000000000000000000000") is Result.Err(UlidError.Overflow));
}
```

## UUID sıralaması {#uuid-ordering}

`Uuid`, `Clone`, `Eq` ve `Ord` protokollerini gerçekleştirir. Karşılaştırma, 16 ağ sırası baytını sözlüksel olarak inceler. Örneğin, `7fffffff-ffff-ffff-ffff-ffffffffffff` değeri `80000000-0000-0000-0000-000000000000` değerinden önce sıralanır. Aynı sıra, UUID'ler bir MySQL GTID kümesindeki kaynakları tanımladığında da geçerlidir.

## Snowflake kod çözme {#snowflake-decoding}

`parse(id, epoch_ms)` 64 bitlik bir Snowflake tanımlayıcısını alanları özel (private) olan bir `SnowflakeParts` değerine çözer. Çağıranlar kodu çözülmüş bileşenleri `parts.timestamp_ms()`, `parts.worker_id()` ve `parts.sequence()` salt okunur genel erişimcileri aracılığıyla inceler; doğrudan alan okumaları veya değiştirmeleri görünürlük denetiminde (`E202`) başarısız olur. `SnowflakeParts`, `PartialEq`, `Eq` ve `Debug` protokollerini gerçekleştirir.

```verum
mount core.id.snowflake.{Snowflake, parse, DEFAULT_EPOCH_MS};

fn main() {
    let mut generator = Snowflake.using_default_epoch(7_u64).unwrap();
    let id = generator.next_id().unwrap();
    let parts = parse(id, DEFAULT_EPOCH_MS);
    let again = parse(id, DEFAULT_EPOCH_MS);

    assert(parts.timestamp_ms() >= DEFAULT_EPOCH_MS);
    assert(parts.worker_id() == 7_u64);
    assert(parts.sequence() == 0_u64);
    assert(parts == again);
}
```

## Bir tanımlayıcı bir sır değildir {#an-identifier-is-not-a-secret}

Dördü de [`core.random.secure`](/tr/docs/stdlib/random) üzerinden beslenir,
dolayısıyla entropi sağlamdır. Bu, biçimin değil ÜRETECİN bir özelliğidir:
`ulid` ve `snowflake` tasarım gereği bir zaman damgası gömer ve elinde tutan
herkese oluşturulma zamanını açık eder. Bir gözlemcinin ilişkilendiremeyeceği
bir değere ihtiyacınız varsa `nanoid` hiçbir yapı taşımaz — ya da baytları
kendiniz çekin.

Bunların hiçbiri bir özet (hash) değildir. İçerik adresleme için
[`core.hash.crypto`](/tr/docs/stdlib/hash) modülüne; anahtarlı bir etiket için
[`core.mac`](/tr/docs/stdlib/mac) modülüne bakın.

## Modül başına durum {#per-module-status}

| dosya | durum | ayrıntı |
|---|---|---|
| `uuid.vr` | **kısmi** | [core-tests/base/uuid](https://github.com/verum-lang/verum/tree/main/core-tests/base/uuid) — `Uuid.parse` ve `Uuid.from_bytes` kararlıdır. |
| `ulid.vr` | **kısmi** | `Ulid.new()`, `Ulid.now()` ve `generate()` sistem saatini ve işletim sistemi entropisinin on baytını okur. Entropi hatası üretimi durdurur. Yorumlayıcı üretimi, biçimlendirmeyi, ayrıştırmayı ve parçalardan açık oluşturmayı destekler. `Ulid.from_parts` içindeki sabit dizili argümanın yerel derlemesi, argüman depolaması için destek gerektirir. [ULID uyumluluk testleri](https://github.com/verum-lang/verum/tree/main/core-tests/base/ulid) |
| `nanoid.vr` | **kısmi** | [NanoID testleri](https://github.com/verum-lang/verum/tree/main/core-tests/base/nanoid) varsayılan URL güvenli alfabeyi ve uzunluğu kapsar. Özel üreteç UTF-8 alfabesini denetler ve çıktı konumu başına bir karakter örnekler. |
| `snowflake.vr` | **kısmi** | [core-tests/base/snowflake](https://github.com/verum-lang/verum/tree/main/core-tests/base/snowflake) — birim, özellik, tümleştirme ve gerileme paketleri hem yorumlayıcı hem de yerel AOT altında geçer. Kapsanan davranışlar arasında `Snowflake.new` doğrulaması, yerleşim sabitleri, `SnowflakeError` varyantları ve eşitlikleri, ayrıştır-sonra-oluştur özdeşliği ile `SnowflakeParts` salt okunur erişimcileri ve eşitliği yer alır. |
