---
sidebar_position: 3
title: "QPACK başlık sıkıştırması (RFC 9204)"
description: "Statik ve dinamik tablo, ön ekli tamsayı kodlaması, Huffman kodeği, kodlayıcı / kod çözücü akış yönergeleri ve alan bölümleri."
locale: "tr"
canonicalId: "stdlib/net/http3/qpack"
canonicalSha256: "c073ecae076223b2"
slug: "/tr/docs/stdlib/net/http3/qpack"
---

# QPACK — RFC 9204 {#qpack-rfc-9204}

QPACK, HTTP/3'ün sırasız akış teslimatına uyarlanmış HPACK varyantıdır.
HPACK'in akış içi dinamik tablo güncellemelerinin aksine QPACK, tablo
değişikliklerini ayrı *kodlayıcı* ve *kod çözücü* akışlarına yalıtarak istek
akışlarındaki alan bölümlerinin hat başı blokajı (head-of-line blocking)
oluşturmadan tabloya başvurabilmesini sağlar.

`core.net.h3.qpack` modül yapısı:

| Modül | Rol |
|--------|------|
| `qpack.static_table` | RFC 9204 Ek A — 99 statik girdi |
| `qpack.dynamic_table` | En eski girdiyi önce çıkaran bayt sınırlı tablo |
| `qpack.integer` | Ön ekli tamsayı kodeği (§4.1.1) |
| `qpack.huffman` | Huffman kodlayıcı / kod çözücü (RFC 7541 Ek B) |
| `qpack.encoder` | Alan bölümü üreticisi |
| `qpack.decoder` | Alan bölümü ayrıştırıcısı + `QpackHeaderField` |
| `qpack.instructions` | Kodlayıcı + kod çözücü akış işlem kodları |
| `qpack.session` | Kodlayıcıyı/kod çözücüyü akışlarına bağlayan sarmalayıcı |

## Ön ekli tamsayılar (§4.1.1) {#prefixed-integers-4-1-1}

Tamsayılar, ilk baytın düşük bitlerindeki değişken uzunluklu bir ön ek ve
en yüksek biti ayarlı devam baytları ile kodlanır:

```
if value < 2^N - 1:
    emit [opcode | value]           ← N-bit ön ek + işlem kodu
else:
    emit [opcode | (2^N - 1)]       ← taşmayı maskele
    remaining = value - (2^N - 1)
    while remaining >= 128:
        emit [(remaining % 128) | 0x80]   ← devam biti ayarlı
        remaining /= 128
    emit [remaining]                ← son bayt, en yüksek bit sıfır
```

Örnekler (`0x00` işlem koduyla 5 bitlik ön ek):

| Değer | Tel |
|------:|------|
| 10 | `0x0A` |
| 31 | `0x1F 0x00` (satır içi üst sınır ve ardından 0 devam baytı) |
| 32 | `0x1F 0x01` |
| 1337 | `0xDF 0x9A 0x0A` (`0xC0` işlem kodu ve 5 bitlik ön ek ile) |

Bkz. [`qpack_integer_kat`](#references).

## Statik tablo (§3.2.2) {#static-table-3-2-2}

Belirtim zamanında sabitlenmiş 99 girdi. Başlıca satırlar:

| Dizin | Ad | Değer |
|------:|------|-------|
| 0 | `:authority` | `""` |
| 1 | `:path` | `/` |
| 17 | `:method` | `GET` |
| 19 | `:method` | `OPTIONS` |
| 23 | `:scheme` | `https` |
| 25 | `:status` | `200` |
| 71 | `:status` | `500` |
| 95 | `user-agent` | `""` |

Bir girdiyi okumak için `core.net.h3.qpack.static_table.get(index)` kullanın.
Alan kod çözücü, dizinlenmiş ad ve değeri sırasıyla döndürür. 99 dizinli statik
dizinlenmiş bir alan `QpackDecodeError.InvalidIndex(99)` hatasını döndürür.
Alan bölümü kod çözücüsündeki dinamik dizinlenmiş bir alan ise
`DynamicTableNotSupported` döndürür. Dinamik girdilere başvuran bölümleri
çözmek için bir oturum kullanın.

## Dinamik tablo (§3.2.1) {#dynamic-table-3-2-1}

`DynamicTable.new(max_capacity)` bayt cinsinden üst sınırı belirler. Tablo
sıfır kapasiteyle başlar. `set_capacity`, sınırın üzerindeki değerleri
`DynamicTableError.CapacityExceedsSettings` ile reddeder. Her girdi, adının ve
değerinin UTF-8 bayt uzunlukları artı 32 bayt yer kaplar. Çıkarma işlemi en
eski girdiden başlar ve hâlâ referansı bulunan bir girdide durur.

`insert` ve `duplicate` mutlak `UInt64` dizinleri döndürür.
`get_by_absolute` bir `Maybe<DynEntry>` döndürür. Alan bölümleri, daha yeni
girdiler için temel sonrası (post-base) dizinler de dahil olmak üzere bölüm
temeline göre göreli dizinler kullanır.

Bkz. [`qpack_dynamic_table`](#references).

## Kodlayıcı akış yönergeleri (§4.3.1) {#encoder-stream-instructions-4-3-1}

İşlem kodu taksonomisi (ilk baytın yüksek bitleri):

| İşlem kodu | Yönerge | Ön ek genişliği |
|:------:|-------------|:------------:|
| `001` | Dinamik Tablo Kapasitesini Ayarla (Set Dynamic Table Capacity) | 5 bit |
| `1T`  | Ad Referansıyla Ekle (Insert with Name Reference, T = statik bayrak) | 6 bit |
| `01H` | Değişmez Adla Ekle (Insert with Literal Name, H = Huffman bayrağı) | 5 bit |
| `000` | Çoğalt (Duplicate — mevcut girdiye başvur) | 5 bit |

İşlem kodu bayt düzeni:

```
Set Capacity:            0 0 1 x x x x x
Insert w/ Name Ref:      1 T x x x x x x     (T=1 → statik, T=0 → dinamik)
Insert w/ Literal Name:  0 1 H x x x x x
Duplicate:               0 0 0 x x x x x
```

Bkz. [`qpack_instructions_kat`](#references).

## Kod çözücü akış yönergeleri (§4.3.2) {#decoder-stream-instructions-4-3-2}

| İşlem kodu | Yönerge | Ön ek genişliği |
|:------:|-------------|:------------:|
| `1`    | Bölüm Alındı Onayı (Section Acknowledgement) | 7 bit |
| `01`   | Akış İptali (Stream Cancellation) | 6 bit |
| `00`   | Ekleme Sayısı Artışı (Insert Count Increment) | 6 bit |

```
Section Ack:             1 x x x x x x x     (stream_id)
Stream Cancel:           0 1 x x x x x x     (stream_id)
Insert Count Increment:  0 0 x x x x x x     (delta)
```

## Alan bölümleri (§4.5) {#field-sections-4-5}

Bir alan bölümü, `HEADERS` veya `PUSH_PROMISE` çerçevesinin yüküdür. Ön ek:

```
[Encoded Required Insert Count (8 bitlik ön ek, varint)]
[Sign-bit + Delta Base (7 bitlik ön ek, varint)]
[alan satırları...]
```

Yalnızca statik olan bir bölüm `0x00 0x00` ile başlar. Sonraki baytın yüksek
bitleri gösterimi tanımlar. `T` ayarlı olduğunda statik tabloyu seçer, `N`
hiçbir zaman dizinlenmemesi gereken bir alanı işaretler ve `H` Huffman kodlu
bir adı belirtir.

| İşlem kodu | Alan satırı | Ön ek |
|:------:|------|:------:|
| `1T` | Dizinlenmiş | 6 bit |
| `01NT` | Ad referanslı değişmez değer | 4 bit |
| `001NH` | Değişmez adla değişmez değer | 3 bit |
| `0001` | Dizinlenmiş, temel sonrası | 4 bit |
| `0000N` | Temel sonrası ad referanslı değişmez değer | 3 bit |

Örnek — `:method: GET` (statik dizin 17):

```
[0x00 0x00]        ← RIC + Delta Base
[0xD1]             ← 0xC0 | 17 — dizinlenmiş alan satırı, statik
```

Örnek — `GET https://example.com/` için üç alanlı istek satırı:

```
[0x00 0x00]
[0xD1]             ← :method GET (statik 17)
[0xD7]             ← :scheme https (statik 23)
[0xC1]             ← :path / (statik 1)
```

Bkz. [`qpack_field_section_kat`](#references).

## Huffman kodeği (RFC 7541 Ek B) {#huffman-codec-rfc-7541-appendix-b}

QPACK, HPACK Huffman tablosunu yeniden kullanır. Alan satırlarının içindeki
dizgiler, Huffman ve değişmez kodlama arasındaki seçimi belirten bir baştaki
bit taşır:

```
[H x x x x x x x]   ← H = Huffman bayrağı, uzunluk için 7 bitlik ön ek
[kodlanmış baytlar...]
```

Kodlayıcı, yalnızca kodlanmış uzunluk ham bayt uzunluğundan kesin olarak daha
kısa olduğunda Huffman'ı seçer. Bkz. [`qpack_huffman_roundtrip`](#references) ve
[`rfc9204_qpack_huffman`](#references).

Genel kod çözücü, EOS ön ekinden gelen sıfır ila yedi adet sonda kalan bir
bitini kabul eder. Girdide eksiksiz bir EOS kodunu, daha uzun dolguyu ve eksik
kod sözcüklerini reddeder. RFC kod kitabıyla `www.example.com` 89 içerik biti
kullanır ve 12 bayt yer kaplar. Yorumlayıcı ayrıca 256 baytlık alfabenin
tamamında gidiş-dönüş (round-trip) doğrulamasını geçirir. macOS üzerindeki
yerel derleme şu anda kod çözücünün sabit boyutlu çalışma dizisi alt
seviyeye indirilirken durmaktadır.

## API yüzeyi {#api-surface}

`QpackHeaderField` ile durumsuz bölümler için `core.net.h3.qpack.encode_field_section`
ve `decode_field_section` işlevlerini kullanın. HTTP/2 `HeaderField` değerleri
için `core.net.http3.qpack`, `QpackEncoder` ve `QpackDecoder` türlerini dışa
aktarır. Her örnek, değiştirilebilir oturum durumunun sahibidir. Her ikisini de
üzerinde anlaşılan tablo kapasitesi ve engellenen akış sınırıyla oluşturun.

1. Değiştirilebilir bir kodlayıcı üzerinde `encode` çağrısı yapın. Bir alan
   bölümünü ve varsa kodlayıcı akışı güncellemelerini ayrı çıktı arabelleklerine
   ekler.
2. Sıralı güncellemeleri `feed_encoder_stream`'e besleyin. Bir çağrı, bir
   yönergenin yalnızca bir parçasını sağlayabilir. Değiştirilebilir bir kod
   çözücü üzerinde akış kimliği ve eksiksiz alan bölümüyle `decode` çağrısı
   yapın.
3. `DecodeOutput.Blocked` durumunda girdiyi saklayın ve daha fazla güncelleme
   geldikten sonra aynı akış üzerinde yeniden deneyin. Akıştan vazgeçiliyorsa
   `cancel_stream` çağrısı yapın. Müzakere edilen sınırın aşılması
   `BlockedStreamLimitExceeded` hatasını döndürür.
4. `take_decoder_stream`'den alınan baytları karşı tarafın
   `feed_decoder_stream` yöntemine gönderin. Bu geri bildirim; alındı onaylarını,
   ekleme sayısı artışlarını ve bekleyen referansları serbest bırakan iptalleri
   içerir.

## Kaynaklar {#references}

- `vcs/specs/L2-standard/net/h3/qpack_integer_kat.vr`
- `vcs/specs/L2-standard/net/h3/qpack_static_table_rfc9204.vr`
- `vcs/specs/L2-standard/net/h3/qpack_static_table_coverage.vr`
- `vcs/specs/L2-standard/net/h3/qpack_dynamic_table.vr`
- `vcs/specs/L2-standard/net/h3/qpack_dynamic_table_surface.vr`
- `vcs/specs/L2-standard/net/h3/qpack_encode_decode_roundtrip.vr`
- `vcs/specs/L2-standard/net/h3/qpack_encoder_decoder_roundtrip.vr`
- `vcs/specs/L2-standard/net/h3/qpack_huffman_roundtrip.vr`
- `vcs/specs/L2-standard/net/h3/qpack_field_section_kat.vr`
- `vcs/specs/L2-standard/net/h3/qpack_instructions_kat.vr`
- `vcs/specs/L2-standard/net/h3/qpack_session_typecheck.vr`
- `vcs/specs/L2-standard/net/h3/qpack_error_variants.vr`
- `vcs/specs/L2-standard/net/kat/rfc9204_qpack_huffman.vr`
