---
sidebar_position: 35
title: "core.compress — sıkıştırma kodekleri"
description: "Sınırlı kod çözme, açma-bombası koruması ve çalışma zamanı algoritma dağıtımı ile saf Verum Gzip, ham DEFLATE, zlib, Brotli, Zstd (sözlüklerle) ve LZ4 kodekleri."
status: partial
status_detail: "Yorumlayıcı uyumluluk testleri mod_gzip, mod_lz4, mod_brotli ve mod_zstd (stable) için geçer ve core-tests/compress/mod içindeki üst düzey Algorithm ve CompressError dağıtım yüzeyini (partial) kapsar; tam yerel AOT denkliği izlenmektedir."
locale: "tr"
canonicalId: "stdlib/compress"
canonicalSha256: "e61f74dd6daf6bd2"
slug: "/tr/docs/stdlib/compress"
---

# `core.compress` — Sıkıştırma kodekleri {#core-compress-compression-codecs}

`core.compress`, **Halka 5 (domain)** düzeyinde **Gzip** (RFC 1952),
**ham DEFLATE** (RFC 1951), **zlib** (RFC 1950), **Brotli** (RFC 7932),
**Zstandard** (RFC 8878, ham ve eğitilmiş sözlükler dahil), **LZ4** (çerçeveli
ve ham bloklar) ile **Identity** (etkisiz geçiş) biçimlerini kapsayan saf
Verum tek seferlik kodlayıcılar ve sınırlı kod çözücüler sunar.

Her çözücü, açma bombalarını (decompression bombs) durdurmak için açık bir
pozitif `max_output_bytes` tavanı zorlar ve herhangi bir hatanın çağıranın
hedef arabelleğine dokunmaması için çözülmüş baytları işlemsel (transactional)
olarak aşamalandırır.

## Sıkıştırma kodeği seçimi {#choosing-a-compression-codec}

| Kodek / API | Modül | En uygun kullanım | Notlar |
| --- | --- | --- | --- |
| **Zstandard (`Zstd`)** | `core.compress.mod_zstd` | Genel amaçlı depolama, RPC ve küçük yinelenen yükler | Yüksek oran ve hız; ham ve eğitilmiş sözlükleri destekler (`encode_with_dict`) |
| **LZ4 (`Lz4`)** | `core.compress.mod_lz4` | Ultra hızlı önbellekler, WAL çerçeveleri ve gerçek zamanlı ardışık düzenler | Çerçeveli (XXH32 ile `encode`/`decode`) veya ham bloklar (`encode_raw`/`decode_raw`) |
| **Brotli (`Brotli`)** | `core.compress.mod_brotli` | Statik HTTP/web varlıkları (`Content-Encoding: br`) | En yüksek metin/HTML/JS sıkıştırma oranı |
| **Gzip / zlib / DEFLATE** | `core.compress.mod_gzip` | Eski HTTP (`gzip`), `.tar.gz` arşivleri ve evrensel birlikte çalışabilirlik | RFC 1952 Gzip (`Gzip`), RFC 1950 zlib ve RFC 1951 ham DEFLATE |
| **Dinamik dağıtım** | `core.compress.Algorithm` | Çalışma zamanında `Content-Encoding` başlıklarının uzlaşması | `Algorithm.from_content_encoding` + üst düzey `encode`/`decode` (`Identity` dahil) |

## Hızlı başlangıç {#quick-start}

### Bir gzip üyesinin kodunu çözme {#decode-a-gzip-member}

Bu tam program sabit bir gzip üyesinin kodunu çözer ve çıktıyı doğrular
(`verum run --tier interpret` ile çalıştırın):

```verum
mount core.compress.mod_gzip.Gzip;

fn main() {
    // "hello\n" dizgesinin UTF-8 baytlarını içeren tek bir tam gzip üyesi.
    let wire: List<Byte> = [
        31_u8, 139_u8, 8_u8, 0_u8, 0_u8, 0_u8, 0_u8, 0_u8, 2_u8, 19_u8,
        203_u8, 72_u8, 205_u8, 201_u8, 201_u8, 231_u8, 2_u8, 0_u8,
        32_u8, 48_u8, 58_u8, 54_u8, 6_u8, 0_u8, 0_u8, 0_u8,
    ];
    let mut output: List<Byte> = List.new();
    let count = Gzip.decode_single(wire.as_slice(), 1024, &mut output).unwrap();
    assert_eq(count, 6);
    assert_eq(Text.from_utf8(output.as_slice()).unwrap(), "hello\n");
    print("gzip verified");
}
```

### Çalışma zamanı `Content-Encoding` dağıtımı ve Zstd sözlükleri {#runtime-content-encoding-dispatch-and-zstd-dictionaries}

```verum
mount core.compress.{Algorithm, CompressError, decode, encode};
mount core.compress.mod_zstd.Zstd;

fn roundtrip_http_body(header: &Text, payload: &[Byte]) -> Result<List<Byte>, CompressError> {
    let algo = Algorithm.from_content_encoding(header).unwrap_or(Algorithm.Identity);
    let mut compressed: List<Byte> = List.new();
    let _ = encode(algo, payload, 6, &mut compressed)?;

    let mut restored: List<Byte> = List.new();
    let _ = decode(algo, compressed.as_slice(), 1024 * 1024, &mut restored)?;
    Result.Ok(restored)
}

fn roundtrip_zstd_dict(payload: &[Byte], dict: &[Byte]) -> Result<List<Byte>, CompressError> {
    let mut wire: List<Byte> = List.new();
    let _ = Zstd.encode_with_dict(payload, dict, 3, &mut wire)?;

    let mut plain: List<Byte> = List.new();
    let _ = Zstd.decode_with_dict(wire.as_slice(), dict, 1024 * 1024, &mut plain)?;
    Result.Ok(plain)
}
```

### LZ4 çerçeveleri ve ham bloklar {#lz4-frames-vs-raw-blocks}

Blok ve içerik XXH32 sağlama toplamlarına sahip kendi kendini tanımlayan
çerçeveli akışlar için `Lz4.encode` / `Lz4.decode`, kapsayan bir kap zaten
çerçeveleme ve bütünlük denetimleri sağladığında ise `Lz4.encode_raw` /
`Lz4.decode_raw` kullanın:

```verum
mount core.compress.CompressError;
mount core.compress.mod_lz4.Lz4;

fn roundtrip_lz4(payload: &[Byte]) -> Result<(List<Byte>, List<Byte>), CompressError> {
    let mut framed: List<Byte> = List.new();
    let _ = Lz4.encode(payload, 1, &mut framed)?;
    let mut from_frame: List<Byte> = List.new();
    let _ = Lz4.decode(framed.as_slice(), 1024 * 1024, &mut from_frame)?;

    let mut raw: List<Byte> = List.new();
    let _ = Lz4.encode_raw(payload, &mut raw)?;
    let mut from_raw: List<Byte> = List.new();
    let _ = Lz4.decode_raw(raw.as_slice(), 1024 * 1024, &mut from_raw)?;

    Result.Ok((from_frame, from_raw))
}
```

## Kodek seçimi {#choosing-a-codec}

| Kodek | Bütünlük denetimi | Sözlükler | Tipik kullanım alanları |
| --- | --- | --- | --- |
| `Gzip` | CRC-32 + ISIZE (artı isteğe bağlı başlık CRC-16) | Hayır | HTTP `Content-Encoding: gzip`, `.tar.gz` arşivleri, taşınabilir araç birlikte çalışabilirliği. |
| `Deflate` | Yok | Hayır | Daha üst düzey kapların içindeki ham RFC 1951 akışları (WebSocket permessage-deflate, zip). |
| `Zlib` | Adler-32 | Reddedilir (`DictionaryMismatch`) | PNG `IDAT` akışları ve RFC 1950 çerçeveli yükler. |
| `Brotli` | Bit akışı doğrulaması | Gömülü RFC 7932 statik sözlüğü | HTML, CSS, JavaScript ve JSON varlıkları için HTTP `Content-Encoding: br`. |
| `Zstd` | İsteğe bağlı XXH64 (çözmede doğrulanır) | Ham geçmiş ön eki veya eğitilmiş RFC 8878 sözlüğü | `.tar.zst` demetleri, RPC yükleri, veritabanı sayfaları, küçük ileti sözlükleri. |
| `Lz4` | XXH32 (çerçeveli kip) / Yok (ham kip) | Reddedilir (`DictionaryMismatch`) | Gecikmeye duyarlı boru hatları, IPC/RDMA arabellekleri, günlük blokları. |
| `Identity` | Yok | Hayır | Aynı `max_output_bytes` korumasıyla doğrudan geçiş uzlaşma yedeği. |

## Modül düzeni {#module-layout}

| Modül | Dışa aktarımlar | Sağlama toplamı / çerçeveleme |
| --- | --- | --- |
| `core.compress` | `Algorithm`, `CompressError`, `Codec` protokolü, serbest işlevler `encode` ve `decode`. | Tüm kodekler + `Identity` genelinde çalışma zamanı dağıtıcısı. |
| `core.compress.mod_gzip` | `Gzip`, `Deflate`, `Zlib`. | Paylaşılan DEFLATE kodeği; gzip için CRC-32 + ISIZE, zlib için Adler-32. |
| `core.compress.mod_brotli` | `Brotli` (`encode`, `encode_with`, `decode`). | RFC 7932 bit akışı + gömülü statik sözlük. |
| `core.compress.mod_zstd` | `Zstd` (`encode`, `decode`, `encode_with_dict`, `decode_with_dict`). | RFC 8878 çerçeveleri, XXH64 içerik sağlama toplamı doğrulaması, ham ve eğitilmiş sözlükler. |
| `core.compress.mod_lz4` | `Lz4` (`encode`, `decode`, `encode_raw`, `decode_raw`). | LZ4 standart/atlanabilir çerçeveler (XXH32 blok ve içerik sağlama toplamları) + ham bloklar. |

## `Algorithm` ve HTTP uzlaşması {#algorithm-and-http-negotiation}

`Algorithm` yedi varyanta sahiptir ve `Display`, `Debug`, `PartialEq` ile `Eq`
uygular:

| Varyant | `content_encoding(self)` | `Algorithm.from_content_encoding(token)` | Notlar |
| --- | --- | --- | --- |
| `Algorithm.Gzip` | `"gzip"` | `"gzip"` ile eşleşir (ASCII büyük/küçük harf duyarsız) | DEFLATE etrafında RFC 1952 kabı. |
| `Algorithm.Deflate` | `"deflate"` | `"deflate"` ile eşleşir | Ham RFC 1951 DEFLATE (sarmalayıcı yok). |
| `Algorithm.Zlib` | `"deflate"` | *(açıkça `Algorithm.Zlib` seçin)* | RFC 1950 zlib kabı; `Deflate` ile HTTP belirtecini paylaşır. |
| `Algorithm.Brotli` | `"br"` | `"br"` ile eşleşir | RFC 7932 yoğun metin eniyilenmiş kodek. |
| `Algorithm.Zstd` | `"zstd"` | `"zstd"` ile eşleşir | RFC 8878 ayarlanabilir hız/oran kodeği. |
| `Algorithm.Lz4` | `"lz4"` | `"lz4"` ile eşleşir | Yüksek hızlı çerçeve/blok kodeği. |
| `Algorithm.Identity` | `"identity"` | `"identity"` ile eşleşir | Etkisiz doğrudan geçiş. |

Bilinmeyen belirteçler `Maybe.None` döndürür. HTTP'nin `"deflate"` belirteci
belirsiz olduğundan `from_content_encoding` bunu ham `Algorithm.Deflate`
türüne eşler; eş zlib çerçevelemesi kullandığında açıkça `Algorithm.Zlib`
seçin.

## `Codec` protokolü ve birim kodek yapıları {#codec-protocol-vs-unit-codec-structs}

`core.compress`, serbest çalışma zamanı dağıtım işlevlerinin yanında tek
seferlik bir `Codec` protokolü tanımlar:

```verum
public type Codec is protocol {
    const ALGORITHM: Algorithm;
    fn encode(input: &[Byte], level: Int, out: &mut List<Byte>) -> Result<Int, CompressError>;
    fn decode(input: &[Byte], max_output_bytes: Int, out: &mut List<Byte>) -> Result<Int, CompressError>;
};

public fn encode(algo: Algorithm, input: &[Byte], level: Int, out: &mut List<Byte>) -> Result<Int, CompressError>;
public fn decode(algo: Algorithm, input: &[Byte], max_output_bytes: Int, out: &mut List<Byte>) -> Result<Int, CompressError>;
```

:::note{title="Yerleşik birim kodek yapılarındaki içkin yöntemler"}
Yerleşik kodek birim türleri (`Gzip`, `Deflate`, `Zlib`, `Brotli`, `Zstd`,
`Lz4`); `implement Codec for ...` blokları yerine `ALGORITHM`, `encode`,
`decode` ve kodeğe özgü uzantıları içkin öğeler olarak sunar. Algoritma
statik olarak bilindiğinde bunları doğrudan çağırın (`Gzip.encode(...)` gibi)
veya çalışma zamanı dağıtımı için `core.compress.encode(algo, ...)` ile
`core.compress.decode(algo, ...)` kullanın.
:::

## Kodek yöntemleri ve sıkıştırma düzeyleri {#codec-methods-and-compression-levels}

Tüm kodlayıcılar `out` sonuna eklenen bayt sayısıyla birlikte
`Result<Int, CompressError>` döndürür. Tüm kod çözücüler `input: &[Byte]`,
pozitif bir `max_output_bytes: Int` ve `out: &mut List<Byte>` alarak eklenen
çözülmüş bayt sayısını döndürür.

| Kodek | Yöntemler | Düzeyler (varsayılan / aralık dışı yedek) | Kod çözme davranışı |
| --- | --- | --- | --- |
| `Gzip` | `encode`, `decode`, `decode_single` | `0` depolanmış, `1..=9` arama derinliği (varsayılan ve yedek `6`). | `decode` 1+ ardışık tam gzip üyesini okur; `decode_single` tam olarak bir üye kabul eder. Başlık CRC16 (varsa), yük CRC-32 ve ISIZE değerlerini doğrular. Sıfır dolgusu dahil sondaki baytları reddeder. |
| `Deflate` | `encode`, `decode` | `0` depolanmış, `1..=9` arama derinliği (varsayılan ve yedek `6`). | Tek bir tam ham DEFLATE akışını (depolanmış, sabit Huffman ve dinamik Huffman blokları) çözer; sondaki baytları reddeder. |
| `Zlib` | `encode`, `decode` | `0` depolanmış, `1..=9` arama derinliği (varsayılan ve yedek `6`). | CMF/FLG denetim bitlerini ve Adler-32 kuyruğunu doğrulayarak tek bir zlib akışını çözer. Ön ayarlı sözlük akışları `DictionaryMismatch` ile başarısız olur. |
| `Brotli` | `encode`, `encode_with(input, level, window_bits, out)`, `decode` | `0..=11` (varsayılan ve yedek `4`); `window_bits` `10..=24` (varsayılan ve yedek `22`). | Gömülü statik sözlüğü kullanarak tek bir tam RFC 7932 akışını çözer; sıfır olmayan son dolgu bitlerini ve sondaki baytları reddeder. |
| `Zstd` | `encode`, `decode`, `encode_with_dict`, `decode_with_dict` | `1..=22` ve negatif hızlı düzeyler `-131072..=-1` (varsayılan, `0` ve yedek `3`). | Bitişik standart ve atlanabilir çerçeveleri çözer; bildirilen içerik boyutunu ve varsa XXH64 sağlama toplamını doğrular. Kodlayıcı sıkıştırılmış blok başına en fazla bir eşleşme yazar ve isteğe bağlı sağlama toplamını atlar. |
| `Lz4` | `encode`, `decode`, `encode_raw`, `decode_raw` | `1..=12` (varsayılan ve yedek `1`). | `encode`, blok ve içerik XXH32 sağlama toplamlarıyla bağımsız 64 KiB bloklar yazar. `decode` standart ve atlanabilir çerçeveleri (bağımlı bloklar dahil) okur; ön ayarlı sözlük kimlikleri `DictionaryMismatch` ile başarısız olur. `encode_raw`/`decode_raw` tek bir çerçevesiz blok üzerinde çalışır. |

### Zstandard sözlükleri {#zstandard-dictionaries}

`Zstd.encode_with_dict(input, dict, level, out)` ve
`Zstd.decode_with_dict(input, dict, max_output_bytes, out)`, eğitilmiş bir
[RFC 8878 sözlüğünü](https://www.rfc-editor.org/rfc/rfc8878.html#section-5)
(`0xec30a437` sihirli sayısını, sıfır olmayan bir sözlük kimliğini, entropi
tablolarını ve yineleme ofsetlerini taşıyan) veya ham bir geçmiş ön ekini
kabul eder:

- Eğitilmiş sözlükler kimliklerini çerçeve başlığına gömer; eksik veya
  uyuşmayan bir kimlik `CompressError.DictionaryMismatch` üretir.
- Ham ön ekler kimlik taşımaz; çağıranlar hem kodlamada hem çözmede tam
  olarak eşleşen bayt dilimini sağlamalıdır.

## Açma-bombası koruması ve işlemsel anlambilim {#decompression-bomb-protection-and-transactional-semantics}

Her çözücü üç güvenlik değişmezini zorlar:

1. **Zorunlu pozitif sınır:** `max_output_bytes <= 0` hemen
   `CompressError.OutputTooLarge { limit: max_output_bytes }` ile başarısız
   olur. Sınır, bitişik tüm üyeler veya çerçeveler boyunca eklenen toplam
   baytları kısıtlar.
2. **İşlemsel çıktı:** Çözücüler çözülen baytları dahili bir arabellekte
   aşamalandırır ve yalnızca tüm çerçeveleme, sağlama toplamları ve sondaki
   bayt denetimleri başarılı olduktan sonra `out` sonuna ekler. Önceki bir
   üye başarılı olduktan sonra ikinci bir üyede bile oluşan herhangi bir hata,
   `out` içindeki mevcut baytlara dokunmadan bırakır.
3. **Yalıtılmış geçmiş:** Çağrıdan önce `out` içinde zaten bulunan baytlar
   LZ77 geri başvurularına asla görünmez.

:::caution{title="Bellek bütçeleme ve katmanlı sınırlar"}
Çözücüler çözülmüş çıktıyı `out` sonuna eklemeden önce aşamalandırdığı için
çözme sırasındaki tepe bellek kullanımı çözülmüş yük boyutunun iki katına
kadar çıkabilir. Çözmeden önce her zaman sıkıştırılmış girdi boyutunu
sınırlandırın, gerçekçi bir `max_output_bytes` seçin ve `.tar.gz` gibi
sıkıştırılmış arşivler için açma işleminden sonra kendi `TarReadLimits`
sınırlarına sahip [katı tar okuyucusunu](/tr/docs/stdlib/archive#strict-complete-stream-reading)
izleyin. Sağlama toplamları (CRC-32, Adler-32, XXH32, XXH64) yalnızca
bozulmayı algılar; güvenilmeyen bir göndericinin kimliğini doğrulamaz.
:::

## Hata taksonomisi {#error-taxonomy}

`CompressError`; `Display`, `Debug`, `PartialEq` ve `Eq` uygular:

| Varyant | Genel alanlar / yük | Ne zaman döndürülür |
| --- | --- | --- |
| `CorruptInput` | `(Text)` | Hatalı sihirli sayı, geçersiz başlık/ağaç/geri başvuru, kesilme, sağlama toplamı uyuşmazlığı, sıfır olmayan dolgu veya sondaki baytlar. |
| `OutputTooLarge` | `{ public limit: Int }` | `max_output_bytes <= 0`, `max_output_bytes` sınırını aşan genişleme veya çıktı listesi boyutu taşması. |
| `DictionaryMismatch` | *(yok)* | Eksik/uyuşmayan Zstd sözlük kimliği veya bir zlib ya da LZ4 akışında ayarlı ön ayarlı sözlük bayrağı. |
| `UnsupportedAlgorithm` | `(Algorithm)` | Kullanılamayan bir algoritma için bildirilen hata. |
| `BufferTooSmall` | `{ public need: Int, public have: Int }` | Yetersiz sabit çıktı depolaması için bildirilen hata. |
| `InvalidLevel` | `{ public algo: Algorithm, public level: Int }` | Geçersiz kodlayıcı düzeyi için bildirilen hata. |
| `IoFailure` | `(Text)` | G/Ç hatası veya boyut sınırı taşması (örneğin `Zstd.encode` boyut denetimleri). |

## Güncel sınırlamalar {#current-limitations}

- **Brotli yerel AOT kaynak derleme tanılaması:** Yorumlayıcı altında
  `Brotli` referans akışlarını temiz biçimde kodlar ve çözer.
  `core/compress/mod_brotli.vr` içindeki `br_compressed` yapısını LLVM arka
  ucu üzerinden derlemek `Unproven native array storage` bildirebilir;
  etkilenen projeleri `verum run --tier interpret` ile çalıştırın.
- **Tek seferlik arabellekli API:** Akışlı `Read`/`Write` sarmalayıcı
  bağdaştırıcıları henüz sağlanmamıştır; kodekler tam bellek içi dilimler ve
  `List<Byte>` arabellekleri üzerinde çalışır.

## Durum {#status}

| Dosya | Durum | Notlar |
| --- | --- | --- |
| `mod.vr` | **partial** | [core-tests/compress/mod](https://github.com/verum-lang/verum/tree/main/core-tests/compress/mod) — `Algorithm` belirteçleri, büyük/küçük harf duyarsız ayrıştırma ve `CompressError` kapsamı. |
| `mod_gzip.vr` | **stable** | [core-tests/compress/mod_gzip](https://github.com/verum-lang/verum/tree/main/core-tests/compress/mod_gzip) — yorumlayıcı altında ham DEFLATE, çok üyeli gzip, CRC/ISIZE hataları ve zlib. |
| `mod_lz4.vr` | **stable** | [core-tests/compress/mod_lz4](https://github.com/verum-lang/verum/tree/main/core-tests/compress/mod_lz4) — yorumlayıcı altında ham bloklar, çerçeveli akışlar, sınırlar, bozuk ofsetler ve XXH32 sağlama toplamları. |
| `mod_brotli.vr` | **stable** | [core-tests/compress/mod_brotli](https://github.com/verum-lang/verum/tree/main/core-tests/compress/mod_brotli) — yorumlayıcı altında statik sözlük dönüşümleri, blok bağlamları, kod çözme sınırları ve bozuk akışlar. |
| `mod_zstd.vr` | **stable** | [core-tests/compress/mod_zstd](https://github.com/verum-lang/verum/tree/main/core-tests/compress/mod_zstd) — yorumlayıcı altında sağlama toplamları, ham/eğitilmiş sözlükler, bitişik çerçeveler, Huffman/FSE çözme ve sınırlar. |

## Ayrıca bkz. {#see-also}

- [`core.archive`](/tr/docs/stdlib/archive) — `core.compress` üzerine kurulu tar paketleme.
- [`core.encoding`](/tr/docs/stdlib/encoding) — JSON, Base64, hex ve varint kodekleri.
- [`core.net`](/tr/docs/stdlib/net) — HTTP `Content-Encoding` aktarım entegrasyonu.
