---
title: "core.protobuf — Protocol Buffers tel biçimi kodeği"
description: "Kanonik Protocol Buffers tel biçimi (Google'ın google.protobuf'u) için düşük düzey kodlayıcı / çözücü. Akışlı Cursor okuyucusu ve sıfır kopyalı görünüm yardımcılarıyla etiket / varint / sabit / uzunluk sınırlı kodlama."
status: regression-only
locale: "tr"
canonicalId: "stdlib/protobuf"
canonicalSha256: "c78847b78dd5578a"
slug: "/tr/docs/stdlib/protobuf"
---

# `core.protobuf` — Protocol Buffers tel biçimi kodeği {#core-protobuf-protocol-buffers-wire-format-codec}

Kanonik Protocol Buffers tel biçimi (wire format) için düşük düzey kodlayıcı
/ çözücü. gRPC veya Connect istemcileri ve sunucuları için ileti düzenlerini
elle oluşturmak, protobuf konuşan harici servislerle entegre olmak ya da
varint / uzunluk sınırlı çerçeveleme sözlük dağarcığını yeniden kullanan
özel ikili protokoller uygulamak için yeterlidir.

`.proto` dosyalarından şema odaklı kod üretimi bu modül tarafından
sağlanmaz; `core.protobuf` bilinçli olarak tel katmanında kalır, böylece
çağıranlar onu seçtikleri herhangi bir ADT ile birleştirebilir.

## Belirtim uyumu {#spec-alignment}

| Konu | Otorite |
|---------|-----------|
| Tel biçimi | [Google Protocol Buffers Tel Biçimi Belirtimi](https://protobuf.dev/programming-guides/encoding/) |
| Varint kodlaması | Küçük sonlu (little-endian) 128 tabanlı; MSB = devam biti |
| ZigZag işaretli tam sayı kodlaması | `(n << 1) ^ (n >> 31)` (32 bit), `(n << 1) ^ (n >> 63)` (64 bit) |
| Fixed32 / Fixed64 | `float` / `double` için IEEE 754 `bitcast`; küçük sonlu (little-endian) |
| Uzunluk sınırlı (Length-delimited) | Varint uzunluk ön eki, ardından `len` ham bayt |
| Grup tel türleri (3, 4) | Reddedilir — yalnızca proto2'ye özgüdür, belirtim tarafından kullanımdan kaldırılmıştır |

## Modül düzeni {#module-layout}

| Alt modül | Amaç |
|-----------|---------|
| `core.protobuf.wire` | `WireType`, varint / ZigZag / sabit / uzunluk sınırlı kodekler, `Cursor` |
| `core.protobuf.error` | `ProtobufError`, `DecodeResult<T> = Result<T, ProtobufError>` |

## Tel türleri {#wire-types}

| Tel değeri | Varyant | Kullanım alanı |
|------------|---------|----------|
| 0 | `WireType.Varint` | `int32`, `int64`, `uint32`, `uint64`, `bool`, `enum`, `sint32`, `sint64` |
| 1 | `WireType.Fixed64` | `fixed64`, `sfixed64`, `double` |
| 2 | `WireType.LengthDelim` | `string`, `bytes`, gömülü ileti, paketlenmiş tekrar |
| 3 | *(varyant yok — reddedilir)* | proto2 grup başlangıcı; `WireType` bunu modellemez ve `WireType.from_u8` `ProtobufError.UnsupportedGroup` yanıtını verir |
| 4 | *(varyant yok — reddedilir)* | proto2 grup sonu; yukarıdaki gibi |
| 5 | `WireType.Fixed32` | `fixed32`, `sfixed32`, `float` |

```verum
public type WireType is
    | Varint
    | Fixed64
    | LengthDelim
    | Fixed32;
```

## Etiket kodlaması {#tag-encoding}

Bir etiket `(field_number << 3) | wire_type` değerine eşit bir varint'tir:

```verum
public fn tag_value(field_number: UInt32, wire_type: WireType) -> UInt32;
public fn write_tag(out: &mut List<Byte>, field_number: UInt32, wire_type: WireType);
```

Alan numarası `0` ayrılmıştır (kod çözme bunu `ProtobufError.InvalidFieldNumber(0)` ile reddeder).

## Kodlayıcı API'si {#encoder-api}

```verum
public fn write_varint(out: &mut List<Byte>, value: UInt64);

public fn write_sint32(out: &mut List<Byte>, value: Int32);   // ZigZag + varint
public fn write_sint64(out: &mut List<Byte>, value: Int64);

public fn write_fixed32(out: &mut List<Byte>, value: UInt32);
public fn write_fixed64(out: &mut List<Byte>, value: UInt64);

public fn write_float32(out: &mut List<Byte>, value: Float);
public fn write_float64(out: &mut List<Byte>, value: Float);

public fn write_bool(out: &mut List<Byte>, value: Bool);

public fn write_string(out: &mut List<Byte>, value: &Text);
public fn write_bytes(out: &mut List<Byte>, value: &[Byte]);
```

Kurallar:

- `write_string` / `write_bytes` başına bir uzunluk varint'i ekler,
  ardından ham baytları ekler (yazarken yeniden UTF-8 doğrulaması yapılmaz
  — `Text` yüzeyi yapısal olarak UTF-8'i garanti eder).
- `write_float32` / `write_float64`, `to_bits` + `write_fixed32 / _64`
  aracılığıyla IEEE 754 bit örüntüsünü üretir — sıfır örtüşme (zero-aliasing),
  `Text` üzerinden gidiş-dönüş yok.
- Tam bir ileti oluşturmak kesinlikle önce-etiket-sonra-yük biçimindedir:

```verum
// message M { int32 f1 = 1; string f2 = 2; fixed64 f3 = 3; }
let mut out: List<Byte> = [];
write_tag(&mut out, 1, WireType.Varint);       write_varint(&mut out, 150_u64);
write_tag(&mut out, 2, WireType.LengthDelim);  write_string(&mut out, &"hello");
write_tag(&mut out, 3, WireType.Fixed64);      write_fixed64(&mut out, 0xDEAD_BEEF_u64);
```

## ZigZag işaretli-varint kodlaması {#zigzag-signed-varint-encoding}

```text
encoded = (n << 1) ^ (n >> 31)     // sint32
encoded = (n << 1) ^ (n >> 63)     // sint64
```

Dört saf yardımcı tarafından uygulanır:

```verum
public fn encode_zigzag_32(n: Int32) -> UInt32;
public fn encode_zigzag_64(n: Int64) -> UInt64;
public fn decode_zigzag_32(n: UInt32) -> Int32;
public fn decode_zigzag_64(n: UInt64) -> Int64;
```

`write_sint32` / `write_sint64`, `encode_zigzag_*` ile `write_varint`'i
birleştirir; `read_sint32` / `read_sint64` tersini birleştirir.

## Çözücü API'si (düşük düzey) {#decoder-api-low-level}

```verum
public fn read_varint(buf: &[Byte], pos: Int) -> Result<(UInt64, Int), ProtobufError>;
public fn read_sint32(buf: &[Byte], pos: Int) -> Result<(Int32, Int), ProtobufError>;
public fn read_sint64(buf: &[Byte], pos: Int) -> Result<(Int64, Int), ProtobufError>;
public fn read_fixed32(buf: &[Byte], pos: Int) -> Result<(UInt32, Int), ProtobufError>;
public fn read_fixed64(buf: &[Byte], pos: Int) -> Result<(UInt64, Int), ProtobufError>;
```

Her biri `(decoded_value, new_pos)` döndürür; böylece çağıranlar açık bir
konum değişkeni yönetmeden aynı arabellek üzerinden okumaları
zincirleyebilir. `new_pos - pos` tüketilen bayt sayısıdır.

## Akış okuyucusu — `Cursor` {#streaming-reader-cursor}

```verum
public type Cursor is {
    buf: &[Byte],
    pos: Int,
};

let mut cursor = Cursor.new(&buf);
while !cursor.at_end() {
    let (field, wire_type) = cursor.read_tag()?;
    match (field, wire_type) {
        (1, WireType.Varint)      => handle_f1(cursor.read_varint()?),
        (2, WireType.LengthDelim) => handle_f2(cursor.read_string()?),
        (3, WireType.Fixed64)     => handle_f3(cursor.read_fixed64()?),
        (_, wt)                   => cursor.skip(wt)?,   // forward unknown fields
    }
}
```

Cursor yöntem başvurusu:

| Yöntem | Döndürdüğü değer |
|--------|---------|
| `read_tag()` | `(field_number: UInt32, wire_type: WireType)` |
| `read_varint()` / `read_sint32` / `read_sint64` | kodu çözülmüş tam sayı |
| `read_fixed32` / `read_fixed64` | küçük sonlu (little-endian) kodu çözülmüş değer |
| `read_bool()` | varint'ten `Bool` (`0` ↔ `false`, sıfır olmayan ↔ `true`) |
| `read_string()` | UTF-8 doğrulamalı `Text` (hatalı girdide `InvalidUtf8` üretir) |
| `read_bytes()` | sahiplenilmiş `List<Byte>` |
| `read_length_delim_view()` | `(offset: Int, len: Int)` — `buf` içine sıfır kopyalı görünüm |
| `skip(wire_type)` | bilinmeyen biçimli bir alanın üzerinden atlar |
| `at_end()` | `Bool` — `pos == buf.len()` olduğunda true |

`read_length_delim_view` biçimi, sıfır kopyalı gRPC / Connect çözücüleri
için performans açısından kritik yoldur — çağıranlar yeni bir `List<Byte>`
ayırmak yerine doğrudan kaynak arabelleğin içine dilimler.

## Hata modeli {#error-model}

```verum
public type ProtobufError is
    | UnexpectedEof
    | VarintOverflow
    | InvalidWireType(UInt8)
    | InvalidLength { declared: Int, available: Int }
    | InvalidUtf8
    | InvalidFieldNumber(UInt64)
    | LengthTooLarge { declared: Int, limit: Int }
    | UnsupportedGroup;

public type DecodeResult<T> is Result<T, ProtobufError>;
```

| Varyant | Ne zaman |
|---------|------|
| `UnexpectedEof` | Okuyucu alanın ortasında arabelleğin sonuna ulaştı |
| `VarintOverflow` | Varint devam zinciri 10 baytı aştı (belirtim sınırı) |
| `InvalidWireType { bits }` | `{0,1,2,3,4,5}` olmayan alt 3 bit |
| `InvalidLength { declared, available }` | Uzunluk sınırlı ön ek > kalan arabellek |
| `InvalidUtf8` | `read_string` Unicode skaler değer doğrulamasında başarısız oldu |
| `InvalidFieldNumber(0)` | Alan numarası 0 (belirtim tarafından ayrılmış) |
| `UnsupportedGroup` | Tel türü 3 veya 4 (kullanımdan kaldırılmış proto2 grupları) |

## Başarım notları {#performance-notes}

- Varint okuma / yazma, 10 bayt ile sınırlandırılmış sıkı bir döngüdür
  (`UInt64` taşmasını önleyen belirtim sınırı). Kötü niyetli bir girdi
  devam bitini 10 baytın ötesinde ayarlı tutarsa `VarintOverflow` tetiklenir.
- Sabit genişlikli okumalar / yazmalar tek bir küçük sonlu (little-endian)
  yükleme / saklama işlemidir; x86-64 üzerinde bir `MOV` (AOT yolu) veya
  4/8 baytlık bir memcpy (yorumlayıcı) olarak derlenir.
- `read_length_delim_view`, çağıranın girdi arabelleğine kopyasız
  dilimleyebilmesi için `(offset, len)` çiftleri döndürür — sıfır kopyalı
  gRPC için sıcak yol.
- `read_string` içindeki UTF-8 doğrulaması `core.text.text.from_utf8` ile
  aynı DFA'yı kullanır; geçerli ASCII hızlı yoldan geçer.

## Bilinmeyen alan iletimi {#unknown-field-forwarding}

Sürüm N şemasını uygulayan bir gRPC sunucusu, gelen isteklerdeki
bilinmeyen alanları değiştirmeden yukarı akış servislerine iletmelidir.
`Cursor.skip(wire_type)` çağrısı, yükünü incelemeden keyfi bir alanın
üzerinden ilerler — çalışan bir arabellek aralığı yakalamasıyla
eşleştirildiğinde, bu durum çağıranın ham bilinmeyen baytları yanıtta
yeniden üretmesini sağlar.

```verum
fn forward_unknown(cursor: &mut Cursor, out: &mut List<Byte>, field: UInt32, wt: WireType) -> DecodeResult<()> {
    let start = cursor.pos;
    cursor.skip(wt)?;
    let raw = &cursor.buf[start..cursor.pos];
    write_tag(out, field, wt);
    for b in raw { out.push(*b); }
    Ok(())
}
```

## Ayrıca bkz. {#see-also}

- [`stdlib/encoding`](/tr/docs/stdlib/encoding) — tel biçimi protobuf
  olmadığında JSON / CBOR / MessagePack / Base64 / varint kodekleri.
- [`stdlib/http2`](/tr/docs/stdlib/http2) — gRPC / Connect'in üzerinde
  çalıştığı aktarım katmanı.
- `.proto`-şema kuralları için Google'ın
  [protobuf dil kılavuzu](https://protobuf.dev/programming-guides/proto3/).
