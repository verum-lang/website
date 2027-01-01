---
sidebar_position: 3
title: "QPACK başlık sıkıştırması (RFC 9204)"
description: "Statik ve dinamik tablolar, ön ekli tamsayı kodlaması, Huffman kodeği, kodlayıcı ve kod çözücü akış yönergeleri ile alan bölümü API'leri."
status: partial
status_detail: "core.net.http3.qpack oturum bağdaştırıcıları core-tests/net/http3/qpack içinde kararlıdır; ayrıntılı core.net.h3.qpack.{decoder, dynamic_table, instructions, integer, static_table} paketleri ise kısmi yorumlayıcı kapsamına sahiptir; yerel AOT denkliği ayrı olarak izlenmektedir."
locale: "tr"
canonicalId: "stdlib/net/http3/qpack"
canonicalSha256: "070c2412975c5f2a"
slug: "/tr/docs/stdlib/net/http3/qpack"
---

# QPACK — RFC 9204 {#qpack-rfc-9204}

QPACK, HPACK'i HTTP/3'ün sırasız QUIC akışlarına uyarlar. Dinamik tabloyu istek başlık blokları içinde satır içi değiştirmek yerine QPACK, bağımsız istekler arasında hat başı blokajından (head-of-line blocking) kaçınmak için tablo güncellemelerini özel tek yönlü *kodlayıcı* (encoder) ve *kod çözücü* (decoder) akışlarına yalıtır.

## Hızlı başlangıç {#quick-start}

```verum
mount core.collections.list.{List};
mount core.net.h3.qpack.{
    QpackHeaderField, encode_field_section, decode_field_section,
};
mount core.net.h3.qpack.static_table.{find as static_find};

fn main() {
    // Kurallı bir RFC 9204 Ek A statik girdisini arayın (:method: GET = dizin 17).
    assert_eq(static_find(&":method", &"GET"), Maybe.Some(17));

    // Durumsuz bir QPACK alan bölümünü kodlayın ve çözün (RIC = 0, Delta Base = 0).
    let headers: List<QpackHeaderField> = [
        QpackHeaderField { name: ":method".clone(), value: "GET".clone() },
        QpackHeaderField { name: ":scheme".clone(), value: "https".clone() },
        QpackHeaderField { name: ":path".clone(), value: "/".clone() },
    ];
    let encoded = encode_field_section(&headers);
    let decoded = decode_field_section(encoded.as_slice()).unwrap();
    assert_eq(decoded.len(), 3);
    assert_eq(decoded[0].name, ":method");
    assert_eq(decoded[0].value, "GET");
    print(f"qpack stateless round-trip ok: {encoded.len()}B\n");
}
```

## Alt modül düzeni (`core.net.h3.qpack`) {#submodule-layout-core-net-h3-qpack}

| Modül | Rol |
| --- | --- |
| `core.net.h3.qpack.static_table` | RFC 9204 Ek A — 99 statik girdi (`STATIC_TABLE_SIZE`, `get`, `find`) |
| `core.net.h3.qpack.dynamic_table` | Referans takipli en-eski-önce tahliyeli bayt sınırlı dinamik tablo |
| `core.net.h3.qpack.integer` | Ön ekli tamsayı kodeği (RFC 9204 §4.1.1) |
| `core.net.h3.qpack.huffman` | Kurallı RFC 7541 Ek B Huffman kodlayıcı ve kod çözücü |
| `core.net.h3.qpack.encoder` | Durumsuz alan bölümü kodlayıcısı (`encode_field_section`, RIC=0 / Delta Base=0) |
| `core.net.h3.qpack.decoder` | Alan bölümü kod çözücüsü ve `QpackHeaderField` |
| `core.net.h3.qpack.instructions` | Kodlayıcı akışı ve kod çözücü akışı yönerge kodekleri |
| `core.net.h3.qpack.session` | Dinamik kodlamayı (`encode_stream`) ve her iki denetim akışını koordine eden durumlu `QpackSession` |

## Ön ekli tamsayılar (§4.1.1) {#prefixed-integers-4-1-1}

Tamsayılar bir işlem kodu baytının düşük `N` bitine paketlenir; `value >= 2^N - 1` olduğunda 7 bitlik devam baytlarına (yüksek bit ayarlı) taşar:

```text
if value < 2^N - 1:
    emit [opcode | value]
else:
    emit [opcode | (2^N - 1)]
    remaining = value - (2^N - 1)
    while remaining >= 128:
        emit [(remaining % 128) | 0x80]
        remaining /= 128
    emit [remaining]
```

5 bitlik ön ek ile örnekler:

| Değer | Tel baytları |
| ---: | --- |
| `10` | `0x0A` (işlem kodu `0x00`) |
| `31` | `0x1F 0x00` (satır içi azami + sıfır devam) |
| `32` | `0x1F 0x01` |
| `1337` | `0xDF 0x9A 0x0A` (işlem kodu `0xC0`) |

## Statik ve dinamik tablolar (§3.2) {#static-and-dynamic-tables-3-2}

### Statik tablo (`static_table`) {#static-table-statictable}

`:authority` (`0`), `:path: /` (`1`), `:method: GET` (`17`), `:method: OPTIONS` (`19`), `:scheme: https` (`23`), `:status: 200` (`25`), `:status: 500` (`71`) ve `user-agent` (`95`) dahil 99 değişmez girdi (`0..=98`).

Bir girdiyi okumak için `core.net.h3.qpack.static_table.get(index)` kullanın. `>= 99` dizinli bir statik dizinli alan `QpackDecodeError.InvalidIndex(index)` döndürür. Durumsuz `decode_field_section` işlevine dinamik dizinli bir alan geçirmek `DynamicTableNotSupported` döndürür; dinamik referanslar için `QpackSession` veya `core.net.http3.qpack.QpackDecoder` kullanın.

### Dinamik tablo (`dynamic_table`) {#dynamic-table-dynamictable}

`DynamicTable.new(max_capacity)` tavanı bayt cinsinden belirler ve `0` etkin kapasiteyle başlar. `set_capacity`, `max_capacity` üzerindeki değerleri `DynamicTableError.CapacityExceedsSettings` ile reddeder. Her girdi `name.len() + value.len() + 32` bayt tutar. Tahliye, referanssız en eski girdiyi ilk sırada kaldırır ve bekleyen akış referanslarına sahip girdileri tahliye etmeyi reddeder. `insert` ve `duplicate`, atanan mutlak dizini taşıyan `Result<UInt64, DynamicTableError>` döndürür; bunlar `get_by_absolute` aracılığıyla aranır.

## Kodlayıcı ve kod çözücü akış yönergeleri (§4.3) {#encoder-and-decoder-stream-instructions-4-3}

### Kodlayıcı akışı (§4.3.1) {#encoder-stream-4-3-1}

| Yüksek bitler | Yönerge | Ön ek genişliği |
| :---: | --- | :---: |
| `001` | Dinamik Tablo Kapasitesini Ayarla | 5 bit |
| `1T` | Ad Referansı ile Ekle (`T=1` statik, `T=0` dinamik) | 6 bit |
| `01H` | Değişmez Ad ile Ekle (`H=1` Huffman) | 5 bit |
| `000` | Mevcut dinamik girdiyi çoğalt | 5 bit |

### Kod çözücü akışı (§4.3.2) {#decoder-stream-4-3-2}

| Yüksek bitler | Yönerge | Ön ek genişliği |
| :---: | --- | :---: |
| `1` | Bölüm Onayı (`stream_id`) | 7 bit |
| `01` | Akış İptali (`stream_id`) | 6 bit |
| `00` | Ekleme Sayacı Artışı (`delta`) | 6 bit |

## Alan bölümleri (§4.5) {#field-sections-4-5}

Her `HEADERS` veya `PUSH_PROMISE` yükü 2 alanlı bir ön ekle başlar:

```text
[Encoded Required Insert Count (8-bit prefix)]
[Sign-bit + Delta Base (7-bit prefix)]
[field lines...]
```

Yalnızca statik bir blok `0x00 0x00` ile başlar. Alan satırı işlem kodları (`T` = statik, `N` = asla dizinlenmez, `H` = Huffman):

| Yüksek bitler | Alan satırı gösterimi | Ön ek |
| :---: | --- | :---: |
| `1T` | Dizinli alan satırı | 6 bit |
| `01NT` | Ad referanslı değişmez alan satırı | 4 bit |
| `001NH` | Değişmez adlı değişmez alan satırı | 3 bit |
| `0001` | Taban-sonrası dizinli alan satırı | 4 bit |
| `0000N` | Taban-sonrası ad referanslı değişmez alan satırı | 3 bit |

Örneğin `GET https://example.com/` statik sahte başlıkları `[0x00, 0x00, 0xD1, 0xD7, 0xC1]` olarak kodlanır (`:method GET` = `0xC0 | 17`, `:scheme https` = `0xC0 | 23`, `:path /` = `0xC0 | 1`).

## Huffman kodeği (RFC 7541 Ek B) {#huffman-codec-rfc-7541-appendix-b}

Dizge değişmezi değerleri önde bir `H` bayrağı ve 7 bitlik ön ekli bayt uzunluğu taşır (değişmez adlar `001NHxxx` alan satırlarında 3 bitlik uzunluk ön eki ve `01Hxxxxx` `InsertWithLiteralName` kodlayıcı yönergelerinde 5 bitlik ön ek kullanır). Kodlayıcı Huffman kodlamasını yalnızca ham baytlardan kesinlikle daha kısa olduğunda seçer. Kod çözücü 0–7 adet artçı `1` biti EOS dolgusunu kabul eder ve tam EOS kodlarını, 7 bitten uzun dolguyu veya kesilmiş kod sözcüklerini reddeder.

:::note{title="macOS yerel derleme notu"}
Yorumlayıcı tam 256 baytlık Huffman alfabesini gidiş-dönüş işler. Yerel macOS AOT derlemesi şu anda kod çözücünün sabit boyutlu çalışma dizisini indirirken durmaktadır.
:::

## Durumlu oturum API'si (`core.net.http3.qpack`) {#stateful-session-api-core-net-http3-qpack}

`QpackHeaderField` üzerinde durumsuz bölümler için `core.net.h3.qpack.{encode_field_section, decode_field_section}` kullanın. HTTP/2 `HeaderField` değerleri üzerinde durumlu dinamik sıkıştırma için, anlaşılan tablo kapasitesi ve engellenmiş akış sınırıyla `core.net.http3.qpack.{QpackEncoder, QpackDecoder}` oluşturun:

1. Değiştirilebilir bir `QpackEncoder` üzerinde `encode` çağırın; alan bölümünü ve tüm kodlayıcı akışı yönergelerini ayrı çıktı tamponlarına ekleyin.
2. Sıralı kodlayıcı akışı baytlarını `QpackDecoder.feed_encoder_stream` içine besleyin (kısmi yönergeler çağrılar arasında tamponlanır), ardından `stream_id` ve tam alan bölümü ile `decode` çağırın.
3. `DecodeOutput.Blocked` durumunda kodlanmış bölümü saklayın ve daha fazla kodlayıcı güncellemesi geldikten sonra yeniden deneyin ya da akışı terk ederken `cancel_stream` çağırın. Anlaşılan engellenmiş akış sınırını aşmak `BlockedStreamLimitExceeded` döndürür.
4. Bekleyen dinamik tablo referanslarının serbest bırakılabilmesi için `take_decoder_stream` ile kod çözücü geri bildirimini boşaltın ve eşin `feed_decoder_stream` yöntemine besleyin.

## Ayrıca bakınız {#see-also}

- [`core.net.h3` genel bakış](/tr/docs/stdlib/net/http3/) — modül haritası ve uyumluluk tablosu.
- [HTTP/3 çerçeveleri](/tr/docs/stdlib/net/http3/frames) — `HEADERS`, `PUSH_PROMISE` ve QPACK akış ön ekleri.
- [`core.net.http2`](/tr/docs/stdlib/http2) — RFC 7541 Huffman tablosunu paylaşan HPACK.
