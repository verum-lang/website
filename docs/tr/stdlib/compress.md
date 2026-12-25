---
title: "core.compress — sıkıştırma kodekleri"
description: "Gzip, ham DEFLATE, zlib, LZ4, Brotli ve Zstd sıkıştırma, sınırlı kod çözme ve kodek seçimi."
status: regression-only
locale: "tr"
canonicalId: "stdlib/compress"
canonicalSha256: "4a47c0ada1a1a414"
slug: "/tr/docs/stdlib/compress"
---

# `core.compress` — sıkıştırma kodekleri {#core-compress-compression-codecs}

Gzip, ham DEFLATE, zlib, LZ4, Brotli ve Zstd, Verum ile yazılmış kodlayıcılar
ve sınırlı kod çözücüler sunar. `Identity`, baytları sıkıştırmadan kopyalar.

## Tek bir gzip üyesinin kodunu çözme {#decode-one-gzip-member}

Bu tam program, sabit bir gzip üyesinin kodunu çözer ve çıktısını doğrular.
Bir proje içinde `verum run --tier interpret` ile çalıştırın.

```verum
mount core.compress.mod_gzip.Gzip;

fn main() {
    // "hello\n" dizgesinin UTF-8 baytlarını içeren tek bir tam gzip üyesi.
    let wire: List<Byte> = [
        31_u8, 139_u8, 8_u8, 0_u8, 0_u8, 0_u8, 0_u8, 0_u8, 2_u8, 19_u8, 203_u8, 72_u8, 205_u8, 201_u8, 201_u8, 231_u8, 2_u8, 0_u8, 32_u8, 48_u8, 58_u8, 54_u8, 6_u8, 0_u8, 0_u8, 0_u8,
    ];
    let mut output: List<Byte> = List.new();
    let count = Gzip.decode_single(wire.as_slice(), 1024, &mut output).unwrap();
    assert_eq(count, 6);
    assert_eq(Text.from_utf8(output.as_slice()).unwrap(), "hello\n");
    print("gzip verified");
}
```

Bu örnek yorumlayıcı yürütmesini doğrular. Her sıkıştırma işlemi için yerel
AOT desteğini kanıtlamaz.

## Kod çözme sözleşmesi {#decoding-contract}

Aşağıdaki kod çözme yöntemleri `input: &[Byte]`, pozitif bir
`max_output_bytes: Int` ve `out: &mut List<Byte>` alır. Başarı durumunda
eklenen bayt sayısıyla birlikte `Result<Int, CompressError>` döndürürler.

| Yöntem | Kabul edilen girdi |
|---|---|
| `Gzip.decode` | Bir veya daha fazla ardışık tam gzip üyesi. |
| `Gzip.decode_single` | Tam olarak bir tam gzip üyesi. |
| `Deflate.decode` | Kapsayıcısız tek bir tam ham DEFLATE akışı. |
| `Zlib.decode` | Geçerli pencereye, üstbilgiye ve Adler-32 sağlama toplamına sahip tek bir zlib akışı. |
| `Lz4.decode` | Atlanabilir (skippable) çerçeveler ve bağımlı bloklar dahil tam LZ4 çerçeveleri. |
| `Lz4.decode_raw` | Tek bir ham LZ4 bloku. |
| `Brotli.decode` | Tam olarak bir tam Brotli akışı. |
| `Zstd.decode` | Bitişik ve atlanabilir çerçeveler dahil tam Zstandard çerçeveleri. |
| `Zstd.decode_with_dict` | Paylaşılan geçmiş ön eki veya eğitilmiş sözlük içeren Zstandard çerçeveleri. |

Sınır, tüm üyeler veya çerçeveler boyunca eklenen baytların toplamına uygulanır.
Önceden mevcut çıktı baytları korunur. Başarısızlık durumunda, daha önceki bir
üye doğru biçimde çözüldükten sonra sonraki bir üye başarısız olsa bile `out`
değiştirilmeden bırakılır. Kod çözücü çıktıyı eklemeden önce ara bellekte
hazırlar; bu nedenle API'yi bir akış okuyucusu (streaming reader) gibi ele almak
yerine hem çözülmüş ara bellek hem de hedef için bellek bütçesi ayırın.

Gzip kod çözme; üstbilgileri, isteğe bağlı üstbilgi alanlarını, varsa üstbilgi
CRC'sini, yük CRC32'sini ve ISIZE değerini doğrular. DEFLATE; depolanmış
(stored), sabit Huffman ve dinamik Huffman bloklarını destekler. Geçersiz kod
ağaçları, ayrılmış semboller, olanaksız geri başvurular ve kesilmiş girdiler
reddedilir. Sıfır dolgu dahil sondaki fazlalık baytlar reddedilir;
`decode_single` ayrıca ikinci bir gzip üyesini de reddeder. CRC ve uzunluk
denetimleri bozulmayı tespit eder; göndericinin kimliğini doğrulamaz.

## Brotli akışları {#brotli-streams}

`br` ile kodlanmış HTTP içerikleri için `Algorithm.Brotli` kullanın. Kod çözücü,
[RFC 7932 statik sözlüğünü](https://www.rfc-editor.org/rfc/rfc7932.html#section-8)
otomatik olarak kullanır. Geri başvurular, akışın penceresi içinde meta-blok
sınırlarını aşabilir. Halihazırda `out` içinde bulunan baytlar bu geçmişe asla
girmez.

`max_output_bytes` sınırı tüm meta-blokların birleşik çıktısını sınırlar.
`Brotli.decode` herhangi bir bayt eklemeden önce son dolguyu denetler.
Kesilme, sıfır olmayan dolgu bitleri ve ikinci bir akış dahil sondaki fazlalık
veriler `CorruptInput` üretir. Hata durumunda `out` özgün içeriğini korur.

Yorumlayıcı, referans Brotli araçlarından gelen akışları okuyabilir ve onların
çözebileceği akışları yazabilir. Kod çözücüyü kaynaktan derlerken LLVM arka ucu,
[`br_compressed`](https://github.com/verum-lang/verum/blob/main/core/compress/mod_brotli.vr)
içindeki paketlenmiş bir dizi okuması için `Unproven native array storage`
tanısı bildirebilir. Bu tanıyla karşılaşırsanız projeyi
`verum run --tier interpret` ile çalıştırın.

## Zstandard çerçeveleri ve sözlükler {#zstandard-frames-and-dictionaries}

Olağan çerçeveler için `Algorithm.Zstd` kullanın. Kod çözücü ham,
yinelenen baytlı ve sıkıştırılmış blokları kabul eder. Bildirilen içerik
boyutlarını denetler ve varsa XXH64 sağlama toplamının alt 32 bitini doğrular.
Her çerçeve temiz bir geçmişle başlar. Hedefin önceki içeriği bir geri
başvuruyu karşılayamaz.

Sözlüklü sıkıştırma için `Zstd.encode_with_dict(input, dict, level, out)` ve
`Zstd.decode_with_dict(input, dict, max_output_bytes, out)` çağrılarını yapın.
Her iki tarafta da `dict` olarak aynı bayt dilimini geçirin. Eğitilmiş bir
[Zstandard sözlüğü](https://www.rfc-editor.org/rfc/rfc8878.html#section-5) bir
tanımlayıcı, entropi tabloları ve başlangıç eşleşme uzaklıkları içerir. Bir
çerçeve sıfır olmayan bir sözlük tanımlayıcısı belirttiğinde, eksik veya farklı
bir tanımlayıcı `DictionaryMismatch` üretir. Ham geçmişin tanımlayıcısı yoktur.
Kod çözücü farklı bir ham ön eki güvenilir biçimde tespit edemeyeceğinden,
doğru ön eki ayrıca takip edin.

## Sınırlar ve hatalar {#limits-and-errors}

Bir kod çözücüyü çağırmadan önce sıkıştırılmış girdiyi sınırlandırın ve
uygulama için gerçekçi bir çıktı bütçesi seçin. Pozitif bir genişleme sınırı;
gelen istek boyutuna, eşzamanlı isteklere veya çözülen baytların içindeki
biçime yönelik sınırların yerini almaz. Gzip ile sıkıştırılmış bir tar arşivi
için önce kod çözme işlemini yapın, ardından kendi kaynak politikasıyla
[katı tar okuyucusunu](/tr/docs/stdlib/archive#strict-complete-stream-reading)
çağırın.

| Hata | Anlamı |
|---|---|
| `CorruptInput(Text)` | Geçersiz çerçeveleme, kesilme, sağlama toplamı veya sıkıştırılmış veri. |
| `OutputTooLarge { limit }` | Pozitif olmayan çıktı sınırı veya bütçeyi aşan genişleme. |
| `UnsupportedAlgorithm(Algorithm)` | Kullanılamayan bir algoritma için bildirilen hata. |
| `BufferTooSmall { need, have }` | Yetersiz sabit çıktı depolama alanı için bildirilen hata. |
| `InvalidLevel { algo, level }` | Geçersiz bir kodlayıcı seviyesi için bildirilen hata. |
| `DictionaryMismatch` | Uyumsuz veya kullanılamayan bir sözlük. |
| `IoFailure(Text)` | G/Ç hatası veya boyut taşması taşıyıcısı (ör. `Zstd.encode` boyut denetimleri). |

zlib ve LZ4 arayüzleri önceden ayarlanmış sözlük kabul etmez. Sözlük bildiren
akışlar `DictionaryMismatch` ile başarısız olur.

## Sıkıştırma seviyesi seçimi {#choose-a-compression-level}

`Gzip.encode`, `Deflate.encode` ve `Zlib.encode` için seviye 0, blokları
sıkıştırmadan depolar. 1 ile 9 arasındaki seviyeler yinelenen diziler için
arama derinliğini belirler. Kodlayıcı depolanmış veya sabit Huffman blokları
yazar. Aralık dışı bir seviye 6'yı seçer.

`Lz4.encode`, blok ve içerik sağlama toplamlarıyla 64 KiB'a kadar bağımsız
bloklar yazar. 1 ile 12 arasındaki seviyeler arama çabasını denetler. Diğer
değerler seviye 1'i seçer. Çevreleyen biçim zaten çerçeveleme sağlıyorsa ve
okuyucu tek bir blok bekliyorsa `Lz4.encode_raw` kullanın.

`Brotli.encode` 0 ile 11 arasındaki seviyeleri kabul eder ve 22 bitlik bir
pencere kullanır. Daha yüksek seviyeler daha büyük bir arama tablosuna ve daha
kısa eşleşmelere olanak tanır. Aralık dışı bir seviye 4'ü seçer. Pencereyi
10 ile 24 bit arasında ayarlamak için
`Brotli.encode_with(input, level, window_bits, out)` kullanın. Diğer pencere
ayarları 22'yi seçer.

`Zstd.encode` ham bloklar, yinelenen bayt dizileri ve önceki baytlara karşı
eşleşmeler kullanır. Sıkıştırılmış blok başına en fazla bir eşleşme yazar.
1–5 ve 6–22 seviyeleri iki farklı arama tablosu boyutu seçer. −131072'ye kadar
olan negatif seviyeler, arama adımı 64 baytla sınırlandırılmış daha küçük bir
tablo seçer. Seviye 0 ve bu aralığın dışındaki değerler seviye 3'ü seçer.
Kodlayıcı isteğe bağlı içerik sağlama toplamını atlar. Seviye numaraları diğer
kodlayıcılarla aynı sıkıştırma oranını ima etmez.

## Modül düzeni {#module-layout}

| Modül | Türler ve işlemler |
|---|---|
| `core.compress` | `Algorithm`, `CompressError`, `Codec`, `encode`, `decode`. |
| `core.compress.mod_gzip` | `Gzip`, `Deflate`, `Zlib`. Gzip ve zlib çerçevelemeli paylaşılan DEFLATE kodlayıcı ve kod çözücü. |
| `core.compress.mod_brotli` | `Brotli.encode`, `Brotli.encode_with` ve `Brotli.decode`. |
| `core.compress.mod_zstd` | Zstandard çerçeveleri, ham geçmiş ve eğitilmiş sözlükler. |
| `core.compress.mod_lz4` | LZ4 çerçeveleri ve ham bloklar. |

Verum gerçeklenimleri gzip için CRC32, zlib için Adler-32, LZ4 için XXH32 ve
Zstandard çerçeveleri için XXH64 kullanır. Her yerel yürütülebilir dosyanın
bağımlılıklarını ayrı ayrı denetleyin.

## Algoritma seçimi {#algorithm-selection}

`Algorithm`; `Gzip`, `Deflate`, `Zlib`, `Brotli`, `Zstd`, `Lz4` ve `Identity`
değerlerini içerir. `content_encoding()` bir HTTP belirteci döndürür;
`Algorithm.from_content_encoding(&Text)` belirteçleri büyük/küçük harfe
duyarsız olarak ayrıştırır ve bilinmeyen bir belirteç için `Maybe.None` döndürür.

| Algoritma | Belirteç |
|---|---|
| `Gzip` | `gzip` |
| `Deflate`, `Zlib` | `deflate` |
| `Brotli` | `br` |
| `Zstd` | `zstd` |
| `Lz4` | `lz4` |
| `Identity` | `identity` |

Bu yardımcı işlev, belirsiz `deflate` belirtecini ham `Deflate` değerine eşler.
Bir protokol zlib çerçevelemesi gerektirdiğinde `Algorithm.Zlib` seçeneğini
açıkça seçin.

## Protokol ve dağıtım {#protocol-and-dispatch}

`Codec`, ilişkili bir `ALGORITHM` sabiti ile `encode` ve `decode` yöntemlerini
bildirir. Kodlama bir seviye, kod çözme ise bir çıktı sınırı alır. Her ikisi
de bir bayt dilimi ile değiştirilebilir bir çıktı listesi kabul eder ve
eklenen bayt sayısını `Result<Int, CompressError>` üzerinden döndürür. Yerleşik
kodek birim türleri (`Gzip`, `Deflate`, `Zlib`, `Brotli`, `Zstd`, `Lz4`);
`ALGORITHM`, `encode` ve `decode` öğelerini `implement Codec for ...` blokları
yerine doğrudan kendi öğeleri olarak sunar.

Çalışma zamanında bir kodek seçmek için serbest `encode` ve `decode` işlevlerine
bir `Algorithm` geçirin. `Algorithm.Identity` ile her iki işlev de girdi
baytlarını mevcut hedefe ekler. Kod çözme pozitif bir sınır gerektirir. Girdi
bu sınırı aşarsa, sağlanan sınırı okumak için
`CompressError.OutputTooLarge { limit }` ile eşleştirin. Hedef hâlâ tam olarak
önceki baytlarını içerir.

## Ayrıca bakınız {#see-also}

- [Arşiv paketleme](/tr/docs/stdlib/archive) — çözülen baytların içindeki adlandırılmış girdiler.
- [Kodlama biçimleri](/tr/docs/stdlib/encoding) — JSON ve Base64 dahil veri gösterimi.
- [Ağ iletişimi](/tr/docs/stdlib/net) — HTTP tümleştirmeleri ve aktarım.
- [Kod çözücü gerçeklenimi](https://github.com/verum-lang/verum/blob/main/core/compress/mod_gzip.vr)
