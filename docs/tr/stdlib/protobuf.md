---
sidebar_position: 36
title: "core.protobuf — Protocol Buffers tel biçimi kodeği"
description: "Varint, ZigZag, sabit genişlikli ve sınırlı uzunluk-ayırmalı ilkellerle düşük düzeyli Protocol Buffers tel biçimi kodlayıcısı ve akışlı ProtobufCursor çözücüsü."
status: partial
status_detail: "Yorumlayıcı altında core-tests/protobuf/wire stable durumundadır ve core-tests/protobuf/error partial kapsama sahiptir; tam yerel AOT denkliği izlenmektedir."
locale: "tr"
canonicalId: "stdlib/protobuf"
canonicalSha256: "c976ed9b284d7204"
slug: "/tr/docs/stdlib/protobuf"
---

# `core.protobuf` — Protocol Buffers tel biçimi kodeği {#core-protobuf-protocol-buffers-wire-format-codec}

`core.protobuf`, **Halka 5 (domain)** düzeyinde [Protocol Buffers tel biçimi](https://protobuf.dev/programming-guides/encoding/)
için düşük düzeyli bir kodlayıcı ve akışlı çözücü sağlar. Kod üretimini içeri
çekmeden gRPC/Connect zarfları oluşturmak, harici protobuf servisleriyle
birlikte çalışmak veya özel ikili protokolleri çerçevelemek için gereken tel
ilkellerini verir.

`.proto` dosyalarından şema güdümlü kod üretimi bilinçli olarak bu modülün
dışındadır — `core.protobuf` modülünü doğrudan sıradan Verum türleriyle
birleştirin.

## Hızlı başlangıç: bir iletiyi kodlama ve çözme {#quick-start}

Bu örnek varint, ZigZag işaretli tamsayı, dizge ve fixed64 alanlarına sahip bir
iletiyi kodlar, ardından bilinmeyen alanları atlarken `Cursor` (`ProtobufCursor`
için yeniden dışa aktarılan takma ad) ile çözer:

```verum
mount core.protobuf.{
    Cursor, DecodeResult, WireType,
    write_fixed64, write_sint32, write_string, write_tag, write_varint,
};

type Event is {
    id: UInt64,
    delta: Int32,
    label: Text,
    trace_bits: UInt64,
};

fn encode_event(ev: &Event) -> List<Byte> {
    let mut out: List<Byte> = List.new();
    write_tag(&mut out, 1_u32, WireType.Varint);       write_varint(&mut out, ev.id);
    write_tag(&mut out, 2_u32, WireType.Varint);       write_sint32(&mut out, ev.delta);
    write_tag(&mut out, 3_u32, WireType.LengthDelim);  write_string(&mut out, &ev.label);
    write_tag(&mut out, 4_u32, WireType.Fixed64);      write_fixed64(&mut out, ev.trace_bits);
    out
}

fn decode_event(wire: &[Byte]) -> DecodeResult<Event> {
    let mut cursor = Cursor.new(wire);
    let mut ev = Event { id: 0_u64, delta: 0_i32, label: "", trace_bits: 0_u64 };
    while !cursor.at_end() {
        let (field, wt) = cursor.read_tag()?;
        match (field, wt) {
            (1_u32, WireType.Varint)      => { ev.id = cursor.read_varint()?; }
            (2_u32, WireType.Varint)      => { ev.delta = cursor.read_sint32()?; }
            (3_u32, WireType.LengthDelim) => { ev.label = cursor.read_string()?; }
            (4_u32, WireType.Fixed64)     => { ev.trace_bits = cursor.read_fixed64()?; }
            (_, other_wt)                 => { cursor.skip(other_wt)?; }
        }
    }
    Result.Ok(ev)
}

fn main() {
    let orig = Event { id: 42_u64, delta: -7_i32, label: "boot", trace_bits: 0xCAFE_u64 };
    let wire = encode_event(&orig);
    let back = decode_event(wire.as_slice()).unwrap();
    assert_eq(back.id, 42_u64);
    assert_eq(back.delta, -7_i32);
    assert_eq(back.label, "boot");
    assert_eq(back.trace_bits, 0xCAFE_u64);
}
```

## Protobuf tel ilkeli seçimi {#choosing-a-protobuf-primitive}

| Gereksinim | Tel ilkeli | Notlar |
| --- | --- | --- |
| Negatif olmayan tamsayılar, boole değerleri ve enum'lar (`uint32`/`uint64`/`bool`/`enum`) | `write_varint` / `read_varint` (`WireType.Varint`) | Sıkışık 128 tabanlı varint (1–10 bayt); sık negatif tamsayılar için kaçının |
| Negatif değerlerin yaygın olduğu işaretli tamsayılar (`sint32`/`sint64`) | `write_sint32` / `write_sint64` (`read_sint32` / `read_sint64`) | `-1`, `-2`, ... değerlerinin 10 yerine 1 baytta kodlanması için ZigZag kodlaması uygular |
| Sabit genişlikli 32/64 bit özetler, bit kümeleri veya IEEE kayan noktalı sayılar | `write_fixed32` / `write_fixed64` / `write_float32` / `write_float64` | Sabit 4 veya 8 baytlık küçük sonlu (little-endian) yerleşim (`WireType.Fixed32` / `WireType.Fixed64`) |
| UTF-8 dizgeleri, bayt blokları, gömülü iletiler veya paketlenmiş yinelenen alanlar | `write_string` / `write_bytes` (`WireType.LengthDelim`) | Çözümleme sırasında `MAX_LENGTH_DELIM` ile sınırlandırılmış uzunluk önekli yük |
| Bilinmeyen alanlarla ileriye dönük uyumlu çözümleme | `cursor.skip(wire_type)` | Tanınmayan alan numaralarını atlar; kullanımdan kaldırılmış proto2 gruplarını `UnsupportedGroup` ile reddeder |
| İnsan tarafından okunabilir yapılandırma dosyaları veya JSON/Base64/hex yükleri | [`core.configuration`](/tr/docs/stdlib/configuration) / [`core.encoding`](/tr/docs/stdlib/encoding) | Şemasız okunabilirlik ikili tel sıkışıklığından önemliyse metin/yapılandırma kodeklerini tercih edin |

## Modül düzeni {#module-layout}

| Modül | Dışa aktarımlar |
| --- | --- |
| `core.protobuf` | Kök yeniden dışa aktarımları: `WireType`, `Cursor` (`ProtobufCursor` takma adı), `tag_value`, `write_tag`, `write_varint`, `write_sint32`, `write_sint64`, `write_fixed32`, `write_fixed64`, `write_float32`, `write_float64`, `write_bool`, `write_string`, `write_bytes`, `read_varint`, `read_sint32`, `read_sint64`, `read_fixed32`, `read_fixed64`, `encode_zigzag_32`, `encode_zigzag_64`, `decode_zigzag_32`, `decode_zigzag_64`, `ProtobufError`, `DecodeResult`. |
| `core.protobuf.wire` | `ProtobufCursor`, `WireType`, **`MAX_LENGTH_DELIM`** ve tüm kodlayıcı/çözücü işlevlerinin tanımlandığı modül. |
| `core.protobuf.error` | `ProtobufError` ve `DecodeResult<T> is Result<T, ProtobufError>`. |

## Tel türleri ve etiketler {#wire-types-and-tags}

`WireType` dört etkin protobuf tel türünü modeller ve kullanımdan kaldırılmış
proto2 grup etiketlerini (`3` ve `4`) açıkça reddeder:

| Tel değeri | `WireType` varyantı | Protobuf alan türleri |
| --- | --- | --- |
| `0` | `WireType.Varint` | `int32`, `int64`, `uint32`, `uint64`, `bool`, `enum`, `sint32`, `sint64` |
| `1` | `WireType.Fixed64` | `fixed64`, `sfixed64`, `double` |
| `2` | `WireType.LengthDelim` | `string`, `bytes`, gömülü ileti, paketlenmiş yinelenen alan |
| `3`, `4` | *(reddedilir)* | Kullanımdan kaldırılmış proto2 grup başlangıcı/sonu — `WireType.from_u8`, `ProtobufError.UnsupportedGroup` döndürür |
| `5` | `WireType.Fixed32` | `fixed32`, `sfixed32`, `float` |
| `6+` | *(reddedilir)* | `WireType.from_u8`, `ProtobufError.InvalidWireType(b)` döndürür |

Yöntemler ve etiket yardımcıları:

- `WireType.to_u8(&self) -> UInt8`
- `WireType.from_u8(b: UInt8) -> Result<WireType, ProtobufError>`
- `tag_value(field_number: UInt32, wire_type: WireType) -> UInt32` — `(field_number << 3) | wire_type.to_u8()` hesaplar
- `write_tag(out: &mut List<Byte>, field_number: UInt32, wire_type: WireType)` — `tag_value` değerini varint olarak yayar

`0` alan numarası protobuf belirtimi tarafından ayrılmıştır; `read_tag` bunu
`ProtobufError.InvalidFieldNumber(0)` ile reddeder.

## Kodlayıcı API'si {#encoder-api}

Tüm kodlayıcılar `out: &mut List<Byte>` sonuna küçük sonlu (little-endian) baytlar ekler:

| İşlev | İmza | Tel kodlaması |
| --- | --- | --- |
| `write_varint` | `fn write_varint(out: &mut List<Byte>, value: UInt64)` | 128 tabanlı işaretsiz varint (1–10 bayt). |
| `write_sint32` | `fn write_sint32(out: &mut List<Byte>, value: Int32)` | 32 bit ZigZag + varint. |
| `write_sint64` | `fn write_sint64(out: &mut List<Byte>, value: Int64)` | 64 bit ZigZag + varint. |
| `write_fixed32` | `fn write_fixed32(out: &mut List<Byte>, value: UInt32)` | 4 baytlık küçük sonlu tamsayı. |
| `write_fixed64` | `fn write_fixed64(out: &mut List<Byte>, value: UInt64)` | 8 baytlık küçük sonlu tamsayı. |
| `write_float32` | `fn write_float32(out: &mut List<Byte>, value: Float)` | `@intrinsic("f32_to_bits", value as Float32)` + `write_fixed32` aracılığıyla IEEE 754 `f32` bit örüntüsü. |
| `write_float64` | `fn write_float64(out: &mut List<Byte>, value: Float)` | `@intrinsic("f64_to_bits", value)` + `write_fixed64` aracılığıyla IEEE 754 `f64` bit örüntüsü. |
| `write_bool` | `fn write_bool(out: &mut List<Byte>, value: Bool)` | Varint `1_u64` veya `0_u64`. |
| `write_string` | `fn write_string(out: &mut List<Byte>, value: &Text)` | Varint bayt uzunluğu + ham UTF-8 baytları. |
| `write_bytes` | `fn write_bytes(out: &mut List<Byte>, value: &[Byte])` | Varint bayt uzunluğu + ham baytlar. |

Saf ZigZag dönüştürme yardımcıları da dışa aktarılır:

- `encode_zigzag_32(n: Int32) -> UInt32` ve `decode_zigzag_32(n: UInt32) -> Int32`
- `encode_zigzag_64(n: Int64) -> UInt64` ve `decode_zigzag_64(n: UInt64) -> Int64`

## Durumsuz çözücü işlevleri {#stateless-decoder-functions}

Her düşük düzeyli çözücü `buf: &[Byte]` ve bir bayt ötelemesi `pos: Int`
alır; çözülen değer ve güncellenen imleç konumuyla `Result<(T, Int), ProtobufError>`
döndürür:

| İşlev | İmza | Doğrulama |
| --- | --- | --- |
| `read_varint` | `fn read_varint(buf: &[Byte], pos: Int) -> Result<(UInt64, Int), ProtobufError>` | 10 baytla sınırlıdır; kanonik olmayan kodlamaların `UInt64` değerleriyle takma ad oluşturamaması için 10. bayt taşma bitlerini (`(b & 0x7F) > 1`) `ProtobufError.VarintOverflow` ile reddeder. |
| `read_sint32` | `fn read_sint32(buf: &[Byte], pos: Int) -> Result<(Int32, Int), ProtobufError>` | Varint + 32 bit ZigZag çözme. |
| `read_sint64` | `fn read_sint64(buf: &[Byte], pos: Int) -> Result<(Int64, Int), ProtobufError>` | Varint + 64 bit ZigZag çözme. |
| `read_fixed32` | `fn read_fixed32(buf: &[Byte], pos: Int) -> Result<(UInt32, Int), ProtobufError>` | 4 baytlık küçük sonlu okuma; 4 bayttan az kaldıysa `UnexpectedEof`. |
| `read_fixed64` | `fn read_fixed64(buf: &[Byte], pos: Int) -> Result<(UInt64, Int), ProtobufError>` | 8 baytlık küçük sonlu okuma; 8 bayttan az kaldıysa `UnexpectedEof`. |

:::note{title="Henüz read_float32 / read_float64 yardımcıları yok"}
`core.protobuf.wire` modülü `write_float32` ve `write_float64` sağlar,
ancak eşleşen `read_float32` ve `read_float64` okuyucuları şu anda
sağlanmamaktadır. IEEE 754 float/double alanlarını `read_fixed32` veya
`read_fixed64` (ya da `Cursor.read_fixed32` / `Cursor.read_fixed64`) ile ham
bit örüntüsünü okuyarak ve bitleri çağıran kodda dönüştürerek çözün.
:::

## Akışlı okuyucu — `ProtobufCursor` (`Cursor`) {#streaming-reader-protobufcursor-cursor}

`ProtobufCursor` (`core.protobuf` üzerinde `Cursor` olarak yeniden dışa
aktarılır) kopyalanmış bir `buf: List<Byte>` sahibidir ve `pos: Int` izler.
**Hem `buf` hem de `pos` gizlidir** — imleç ilerlemesini `position()` ve
`at_end()` üzerinden inceleyin, gömülü dilimleri ise `read_length_delim_view()`
aracılığıyla okuyun.

```verum
// core.protobuf.wire içinde tanımlanmıştır (alanlar gizlidir):
public type ProtobufCursor is {
    buf: List<Byte>,
    pos: Int,
};
```

| Yöntem | İmza | Davranış |
| --- | --- | --- |
| `ProtobufCursor.new` | `fn new(buf: &[Byte]) -> ProtobufCursor` | `buf` dilimini `pos = 0` konumundan başlayarak dahili bir `List<Byte>` içine (`List.from_slice(buf)`) kopyalar. |
| `at_end` | `fn at_end(&self) -> Bool` | `position() >= buf.len()` olduğunda `true`. |
| `position` | `fn position(&self) -> Int` | Arabellek başlangıcından geçerli bayt ötelemesi. |
| `read_tag` | `fn read_tag(&mut self) -> Result<(UInt32, WireType), ProtobufError>` | Etiket varint değerini çözer, tel türünü doğrular, `0` alan numarasını reddeder. |
| `read_varint` | `fn read_varint(&mut self) -> Result<UInt64, ProtobufError>` | İşaretsiz 64 bit varint okur. |
| `read_sint32` / `read_sint64` | `fn read_sint32(&mut self) -> Result<Int32, ProtobufError>` / `-> Result<Int64, ProtobufError>` | ZigZag işaretli varint okur. |
| `read_fixed32` / `read_fixed64` | `fn read_fixed32(&mut self) -> Result<UInt32, ProtobufError>` / `-> Result<UInt64, ProtobufError>` | 4 baytlık veya 8 baytlık küçük sonlu tamsayı okur. |
| `read_bool` | `fn read_bool(&mut self) -> Result<Bool, ProtobufError>` | Varint okur (`0` -> `false`, sıfır dışı -> `true`). |
| `read_length_delim_view` | `fn read_length_delim_view(&mut self) -> Result<(Int, Int), ProtobufError>` | Uzunluğu `MAX_LENGTH_DELIM` ve arabellek sınırlarına karşı doğrular, `pos` değerini ilerletir ve bir kopya ayırmadan `(start, len)` ötelemelerini döndürür. |
| `read_string` | `fn read_string(&mut self) -> Result<Text, ProtobufError>` | Uzunluk-ayırmalı dilimi okur ve UTF-8 doğrular (geçersiz baytlarda `InvalidUtf8`). |
| `read_bytes` | `fn read_bytes(&mut self) -> Result<List<Byte>, ProtobufError>` | Uzunluk-ayırmalı dilimi sahiplenilmiş bir `List<Byte>` içine okur. |
| `skip` | `fn skip(&mut self, wire_type: WireType) -> Result<(), ProtobufError>` | Verilen tel türündeki bir alanın ötesine ilerler. |

### Düşmanca girdi güvenlik üst sınırı (`MAX_LENGTH_DELIM`) {#hostile-input-safety-cap-maxlengthdelim}

`core.protobuf.wire.MAX_LENGTH_DELIM` değeri **`32 * 1024 * 1024`** (32 MiB)
olup `core.protobuf.wire` üzerinden bağlanmalıdır (`core.protobuf` kökünde
yeniden dışa aktarılmaz). `read_length_delim_view`, OOM ve tamsayı taşması
saldırılarına karşı üç katmanda savunma yapar:

1. `Int.MAX` değerini aşan tel uzunluklarını reddeder (`declared: -1` ve `limit: MAX_LENGTH_DELIM` ile `LengthTooLarge` döndürür).
2. Herhangi bir tahsisten önce `MAX_LENGTH_DELIM` sınırını aşan tel uzunluklarını reddeder (`LengthTooLarge` döndürür).
3. Sarma ve arabellek sınırları için `pos + len` denetler (`InvalidLength` döndürür).

## Gömülü iletiler ve bilinmeyen alan iletimi {#embedded-messages-and-unknown-field-forwarding}

`ProtobufCursor`'un arabellek ve öteleme alanları gizli olduğundan, iç içe
iletileri çözerken veya bilinmeyen alanları baytı baytına korurken özgün
`wire: &[Byte]` dilimini `cursor` yanında tutun:

```verum
mount core.protobuf.{Cursor, DecodeResult, WireType, write_tag};

/// Önce dilimini kopyalamadan iç içe geçmiş uzunluk-ayırmalı bir iletiyi çöz.
fn decode_embedded(wire: &[Byte], cursor: &mut Cursor) -> DecodeResult<Cursor> {
    let (start, len) = cursor.read_length_delim_view()?;
    Result.Ok(Cursor.new(&wire[start..start + len]))
}

/// Bilinmeyen bir alanı giden bir protobuf arabelleğine aynen ilet.
fn forward_unknown(
    wire: &[Byte],
    cursor: &mut Cursor,
    out: &mut List<Byte>,
    field: UInt32,
    wt: WireType,
) -> DecodeResult<()> {
    let start = cursor.position();
    cursor.skip(wt)?;
    let end = cursor.position();
    write_tag(out, field, wt);
    out.extend_from_slice(&wire[start..end]);
    Result.Ok(())
}
```

## Hata modeli {#error-model}

`ProtobufError`, `Display`, `Debug`, `PartialEq` ve `Eq` uygular ve
`DecodeResult<T>` ise `Result<T, ProtobufError>` türüdür:

```verum
public type ProtobufError is
    | UnexpectedEof
    | VarintOverflow
    | InvalidWireType(UInt8)
    | InvalidLength { public declared: Int, public available: Int }
    | LengthTooLarge { public declared: Int, public limit: Int }
    | InvalidUtf8
    | InvalidFieldNumber(UInt64)
    | UnsupportedGroup;
```

| Varyant | Yük | Ne zaman döndürülür |
| --- | --- | --- |
| `UnexpectedEof` | *(yok)* | Girdi etiket, varint veya sabit alan ortasında sona erdi. |
| `VarintOverflow` | *(yok)* | Varint 10 baytı aştı veya 10. baytta geçersiz yüksek bitler taşıdı. |
| `InvalidWireType` | `(UInt8)` | Etiketin alt 3 biti `{0, 1, 2, 3, 4, 5}` dışındaydı (özellikle `6` veya `7`). |
| `InvalidLength` | `{ public declared: Int, public available: Int }` | Uzunluk-ayırmalı yük kalan arabellek baytlarını aşıyor. |
| `LengthTooLarge` | `{ public declared: Int, public limit: Int }` | Bildirilen uzunluk `MAX_LENGTH_DELIM` (32 MiB) veya `Int.MAX` sınırını aşıyor. |
| `InvalidUtf8` | *(yok)* | `read_string` geçersiz UTF-8 baytlarıyla karşılaştı. |
| `InvalidFieldNumber` | `(UInt64)` | Etiket ayrılmış `0` alan numarasına çözüldü. |
| `UnsupportedGroup` | *(yok)* | Kullanımdan kaldırılmış proto2 grup tel türü `3` veya `4`. |

## Durum {#status}

| Dosya | Durum | Notlar |
| --- | --- | --- |
| `mod.vr` | **undocumented** | Yalnızca kök yeniden dışa aktarımları. |
| `error.vr` | **partial** | [core-tests/protobuf/error](https://github.com/verum-lang/verum/tree/main/core-tests/protobuf/error) — `ProtobufError` varyantları, eşitlik matrisi, `Display` ve `Debug`. |
| `wire.vr` | **stable** | [core-tests/protobuf/wire](https://github.com/verum-lang/verum/tree/main/core-tests/protobuf/wire) — yorumlayıcı altında `WireType`, kanonik 10 baytlık varint'ler, ZigZag, sabit genişlik, `ProtobufCursor`, `MAX_LENGTH_DELIM` ve `skip`. |

## Ayrıca bkz. {#see-also}

- [`core.encoding`](/tr/docs/stdlib/encoding) — JSON, Base64, hex ve bağımsız varint kodekleri.
- [`core.net` / HTTP/2](/tr/docs/stdlib/http2) — gRPC ve Connect altında kullanılan HTTP/2 çerçeveleme.
- [`core.compress`](/tr/docs/stdlib/compress) — gzip ve Zstd ileti sıkıştırması.
