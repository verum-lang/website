---
sidebar_position: 4
title: "HTTP önceliği (RFC 9218)"
description: "Structured-header Priority değeri, PRIORITY_UPDATE çerçeveleri ve zamanlayıcı entegrasyonu."
locale: "tr"
canonicalId: "stdlib/net/http3/priority"
canonicalSha256: "d884a01e18ba6420"
slug: "/tr/docs/stdlib/net/http3/priority"
---

# HTTP önceliği — RFC 9218 {#http-priority-rfc-9218}

RFC 9218, HTTP/2 akış bağımlılık ağacının yerini alan küçük, sürümler arası
bir öncelik şeması tanımlar. Aynı şema HTTP/2 (RFC 9113 §5.3.2) ve HTTP/3
(`core.net.h3.priority`) için de geçerlidir.

## Türlendirilmiş öncelik {#typed-priority}

`DEFAULT_URGENCY` değeri `3_u8` ve `MAX_URGENCY` değeri `7_u8`'dir.
`H3Priority.default()`, artımlı teslimatın devre dışı olduğu (`false`)
`3_u8` aciliyetini döndürür. `H3Priority.new(urgency, incremental)` `7_u8`
üzerindeki aciliyeti `7_u8`'e sıkıştırır; `0_u8` en yüksek öncelik, `7_u8`
ise arka plan trafiği içindir. Değerleri okumak için `urgency()` ve
`is_incremental()`, iki önceliği karşılaştırmak için ise `beats(&other)`
kullanın (düşük aciliyet kazanır; eşitlik durumunda artımlı olmayan trafik
tercih edilir).

## Priority başlığı (§4) {#priority-header-4}

Kablo biçimi, istek veya yanıt başlıklarında yayılan bir Structured Field
sözlüğüdür:

```
priority: u=3, i
priority: u=0               ← en yüksek aciliyet, artımlı değil
priority: u=6, i=?0         ← açıkça "artımlı değil"
```

Ayrıştırıcı ve kodlayıcı:

```verum
mount core.net.h3.priority.{H3Priority, parse_header, encode_header};

fn roundtrip_priority() {
    let p = parse_header("u=0, i".as_bytes()).unwrap();
    assert(p.urgency() == 0_u8);
    assert(p.is_incremental());

    let hdr_value = encode_header(&p);       // kodlanmış başlık baytları
    assert(parse_header(hdr_value.as_slice()).unwrap().urgency() == 0_u8);
}
```

`core.net.h3.priority.parse_header` içindeki ayrıştırma kuralları:

- Eksik `u` veya `i` anahtarları RFC 9218 varsayılanlarına geri döner
  (`urgency = 3_u8`, `incremental = false`).
- `0..=7` dışındaki tek basamaklı aciliyet değerleri (`u=8`, `u=9`)
  `PriorityParseError.UrgencyOutOfRange(Int)` döndürür.
- Ayrıştırıcı en küçük RFC 9218 alt kümesini (`u=<digit>`, `i`, `i=?1`,
  `i=?0` ve boşlukla ayrılmış virgüller) uygular; bilinmeyen sözlük
  anahtarları veya bozuk belirteçler `PriorityParseError.Malformed` döndürür.
- Weft'in `core.net.weft.h3_priority.PrioritySlot` türü (`extract(&req)` /
  `PrioritySlot.from_header_value(bytes)`), başlık bulunmadığında veya
  `parse_header` başarısız olduğunda `PrioritySlot.default()` değerine geri
  döner. Ayrıştırılmış bir başlığın kullanılıp kullanılmadığını denetlemek
  için `is_explicit()`, `H3Priority` elde etmek için `into_h3_priority()` ve
  yuvaları karşılaştırmak için `before(&other)` kullanın.

Bkz. [`priority_rfc9218`](#references).

## PRIORITY_UPDATE çerçevesi (§7) {#priorityupdate-frame-7}

İstemciler ve sunucular, bir denetim akışı çerçevesi aracılığıyla bekleyen
bir akışın veya itmenin önceliğini istedikleri zaman güncelleyebilir:

```
PRIORITY_UPDATE (istek akışları) — çerçeve türü 0xF0700
PRIORITY_UPDATE (itme kimlikleri) — çerçeve türü 0xF0701

Frame Payload {
    Prioritized Element ID (i),     ← stream_id veya push_id
    Priority Field Value (..)       ← Structured-Header baytları
}
```

Çerçeve türleri, desteklenmediğinde eşlerin yoksayabileceği bir uzantı
çerçevesini işaret eden 4 baytlık QUIC değişken uzunluklu tamsayılardır
(RFC 9114 §7.2.8).

`core.net.h3.priority` içindeki türler ve sabitler:

```verum
public type PriorityUpdateTarget is
      RequestStream(UInt64)
    | PushId(UInt64);

public type PriorityUpdate is {
    target: PriorityUpdateTarget,
    field_value: List<Byte>,        // ham Priority alan-değeri baytları
};

implement PriorityUpdate {
    public fn priority(&self) -> Result<H3Priority, PriorityParseError>;
    public fn with_priority(target: PriorityUpdateTarget, p: &H3Priority)
        -> PriorityUpdate;
}

public const PRIORITY_UPDATE_REQUEST: UInt64 = 0xF0700_u64;
public const PRIORITY_UPDATE_PUSH:    UInt64 = 0xF0701_u64;
```

## SETTINGS etkileşimi {#settings-interaction}

RFC 9218 §5.1, HTTP/2 eşlerinin RFC 9218 lehine eski RFC 7540 akış
bağımlılık ağacının devre dışı bırakıldığını bildirmesi için
`SETTINGS_NO_RFC7540_PRIORITIES` (`0x09`, değer `1`) ayarını tanımlar.
HTTP/3'te RFC 7540 akış bağımlılık ağacı yoktur; bu nedenle `core.net.h3.frame`
`0x09` için özel bir sabit tanımlamaz; eş tarafından duyurulan herhangi bir
`0x09` girdisi `H3Settings.extras` içinden geçirilir.

## Zamanlayıcı entegrasyonu {#scheduler-integration}

`core.net.h3.priority` bir kablo kodlayıcı/çözücüsü ve öncelik modelidir —
gönderim kuyruğu zamanlamasını kendisi yapmaz. Sıralama `H3Priority.beats(&other)`
tarafından ifade edilir (ve Weft işleyicileri için `PrioritySlot.before(&other)`
ile sarmalanır):

```
1. Daha düşük aciliyet önce gönderilir.
2. Aynı aciliyet içinde, artımlı olmayanlar artımlı olanlardan önce gönderilir.
3. Eşit aciliyet ve artımlı bayrağı arasındaki eşitlikler zamanlayıcıya bırakılır (ör. round-robin).
```

`core.net.h3.server` ve `core.net.h3.client` şu anda yanıtları tamamlanma
sırasıyla yayar ve giden akışları `H3Priority`'ye göre otomatik olarak
yeniden sıralamaz; zamanlayıcılar ve Weft katmanları `H3Priority` /
`PrioritySlot`'u açıkça tüketir.

## Kaynaklar {#references}

- `core/net/h3/priority.vr`
- `vcs/specs/L2-standard/net/h3/priority_rfc9218.vr`
- `vcs/specs/L2-standard/net/h3/priority_typecheck.vr`
