---
sidebar_position: 4
title: "HTTP önceliği (RFC 9218)"
description: "Türlendirilmiş H3Priority değerleri, Structured-Header Priority ayrıştırma, PRIORITY_UPDATE çerçeveleri ve zamanlayıcı sıralaması."
status: partial
status_detail: "core.net.h3.priority içindeki RFC 9218 öncelik ayrıştırma, kodlama ve PRIORITY_UPDATE türleri core-tests/net/h3/priority içinde kısmi yorumlayıcı uyumluluk kapsamına sahiptir; yerel AOT denkliği ayrı olarak izlenmektedir."
locale: "tr"
canonicalId: "stdlib/net/http3/priority"
canonicalSha256: "e77e15417c15a2ac"
slug: "/tr/docs/stdlib/net/http3/priority"
---

# HTTP önceliği — RFC 9218 {#http-priority-rfc-9218}

RFC 9218, kullanımdan kaldırılmış HTTP/2 bağımlılık ağacının yerini alan
sürümler arası bir HTTP önceliklendirme şeması tanımlar. `core.net.h3.priority`;
aktarım ayrıştırıcısını, kodlayıcıyı, türlendirilmiş `H3Priority` modelini ve
`PRIORITY_UPDATE` çerçeve veri yapılarını sağlar.

## Hızlı başlangıç {#quick-start}

```verum
mount core.net.h3.priority.{
    H3Priority, PriorityUpdate, PriorityUpdateTarget,
    parse_header, encode_header,
};

fn main() {
    // Bir Structured Field Priority başlığını ayrıştırın ve RFC varsayılanıyla (u=3, i=false) karşılaştırın.
    let urgent = parse_header("u=0, i".as_bytes()).unwrap();
    assert_eq(urgent.urgency(), 0_u8);
    assert(urgent.is_incremental());
    assert(urgent.beats(&H3Priority.default()));

    // Kanonik aktarım kodlaması sorunsuz gidiş-dönüş yapar.
    let wire = encode_header(&urgent);
    let reparsed = parse_header(wire.as_slice()).unwrap();
    assert_eq(reparsed.urgency(), 0_u8);

    // Aralık dışı aciliyet MAX_URGENCY (7) değerine sıkıştırılır; PRIORITY_UPDATE başlık baytlarını gömer.
    let bg = H3Priority.new(99_u8, false);
    assert_eq(bg.urgency(), 7_u8);
    let upd = PriorityUpdate.with_priority(PriorityUpdateTarget.RequestStream(4_u64), &urgent);
    assert_eq(upd.priority().unwrap().urgency(), 0_u8);
    print(f"h3 priority ok: wire={wire.len()}B\n");
}
```

## `H3Priority` {#h3priority}

`DEFAULT_URGENCY` değeri `3_u8` ve `MAX_URGENCY` değeri `7_u8` şeklindedir.

- `H3Priority.default()`, artımlı teslimatın `false` olduğu `3_u8` aciliyetini döndürür.
- `H3Priority.new(urgency: UInt8, incremental: Bool)`, `urgency > 7_u8` değerini `7_u8` düzeyine sıkıştırır (`0_u8` en yüksek aciliyet; `7_u8` arka plandır).
- `p.urgency() -> UInt8` ve `p.is_incremental() -> Bool` özel alanları okur.
- `p.beats(&other) -> Bool` zamanlayıcı tercih sırasını tanımlar: daha düşük aciliyet kazanır; eşit aciliyette artımlı olmayan (`false`) artımlı olanı (`true`) yener.

### API özeti {#api-summary}

| Sembol | İmza / Rol | Davranış |
|---|---|---|
| `H3Priority.default()` | `() -> H3Priority` | RFC 9218 varsayılan aciliyeti `3_u8`, `incremental = false` döndürür. |
| `H3Priority.new(u, inc)` | `(UInt8, Bool) -> H3Priority` | `7_u8` (`MAX_URGENCY`) üzerindeki aciliyeti `7_u8` düzeyine sıkıştırır. |
| `p.urgency()` / `p.is_incremental()` | `(&self) -> UInt8` / `Bool` | Özel öncelik alanları üzerinde salt okunur erişimciler. |
| `p.beats(&other)` | `(&self, &H3Priority) -> Bool` | Katı zamanlayıcı tercihi (önce daha düşük `u`, sonra artımlı olmayan). |
| `parse_header(bytes)` | `(&[Byte]) -> Result<H3Priority, PriorityParseError>` | RFC 9218 Structured Field sözlüğünü (`u=0..7`, `i`, `i=?0/?1`) ayrıştırır. |
| `encode_header(&p)` | `(&H3Priority) -> List<Byte>` | Kanonik `Priority` başlık değeri baytlarını kodlar (`u=<d>`, ayrıca artımlı olduğunda `, i`). |
| `PriorityUpdate.with_priority(target, &p)` | `(PriorityUpdateTarget, &H3Priority) -> PriorityUpdate` | Bir istek akışını veya itme kimliğini hedefleyen bir `PRIORITY_UPDATE` yükü oluşturur. |
| `update.priority()` | `(&self) -> Result<H3Priority, PriorityParseError>` | Gömülü `field_value` alanını yeniden `H3Priority` değerine çözer. |

## `Priority` başlığı (§4) {#priority-header-4}

Aktarım başlığı bir Structured Field sözlüğüdür:

```text
priority: u=3, i
priority: u=0               // en yüksek aciliyet, artımlı olmayan
priority: u=6, i=?0         // açık artımlı olmayan
```

Başlık değerlerini gidiş-dönüş işlemek için `parse_header` ve `encode_header` işlevlerini kullanın (bkz. [Hızlı başlangıç](#quick-start)).

### Ayrıştırma kuralları (`parse_header`) {#parsing-rules-parseheader}

- Atlanan `u` veya `i` anahtarları varsayılan olarak `urgency = 3_u8` ve `incremental = false` olur.
- `0..=7` dışındaki tek basamaklı aciliyet değerleri (`u=8`, `u=9`) `PriorityParseError.UrgencyOutOfRange(Int)` döndürür.
- Sıkıştırılmış RFC 9218 alt kümesini (`u=<rakam>`, `i`, `i=?1`, `i=?0`, virgül/boşluk ayırıcıları) destekler; bilinmeyen anahtarlar veya bozuk belirteçler `PriorityParseError.Malformed` döndürür.
- Weft'in `core.net.weft.h3_priority` modülü `PrioritySlot.from_header_value(bytes)` yanında serbest `extract(&req)` işlevini dışa sunar ve başlık yokken veya ayrıştırma başarısız olduğunda `PrioritySlot.default()` değerine geri döner; `is_explicit()`, `into_h3_priority()` ve `before(&other)` içerir.

## `PRIORITY_UPDATE` çerçevesi (§7) {#priorityupdate-frame-7}

İstemciler ve sunucular, RFC 9218 uzantı çerçeve türleri `0xF0700`
(istek akışları) ve `0xF0701` (itme kimlikleri) aracılığıyla denetim akışı
üzerinde etkin bir akışı veya itmeyi yeniden önceliklendirebilir:

```verum
public const PRIORITY_UPDATE_REQUEST: UInt64 = 0xF0700_u64;
public const PRIORITY_UPDATE_PUSH:    UInt64 = 0xF0701_u64;

public type PriorityUpdateTarget is
      RequestStream(UInt64)
    | PushId(UInt64);

public type PriorityUpdate is {
    target: PriorityUpdateTarget,
    field_value: List<Byte>,
};

implement PriorityUpdate {
    public fn priority(&self) -> Result<H3Priority, PriorityParseError>;
    public fn with_priority(target: PriorityUpdateTarget, p: &H3Priority)
        -> PriorityUpdate;
}
```

HTTP/3'te RFC 7540 bağımlılık ağacı bulunmadığından `core.net.h3.frame`,
HTTP/2'nin `SETTINGS_NO_RFC7540_PRIORITIES` (`0x09`) ayarı için ayrı bir
sabit ayırmaz; eş tarafından sağlanan herhangi bir `0x09` girdisi
`H3Settings` içinde korunur (`to_entries(&self)` ile gözlemlenebilir;
altta yatan `extras` alanı özeldir).

## Zamanlayıcı entegrasyonu {#scheduler-integration}

`core.net.h3.priority`, kendisi gönderme kuyruğunu yeniden sıralamadan
öncelik sinyallerini modeller ve ayrıştırır. `core.net.h3.server` ve
`core.net.h3.client` şu anda yanıtları tamamlanma sırasıyla yayar;
zamanlayıcılar ve Weft ara yazılımı `H3Priority.beats(&other)` veya
`PrioritySlot.before(&other)` işlevini açıkça tüketir:

1. Daha düşük aciliyet önce iletilir.
2. Aynı aciliyet içinde artımlı olmayan akışlar artımlı akışlardan önce iletilir.
3. Eşit aciliyet ve artımlılık bayrağı arasındaki eşitlikler çağıranın zamanlayıcı ilkesi tarafından bozulur (örneğin round-robin).

## Ayrıca bkz. {#see-also}

- [`core.net.h3` genel bakış](/tr/docs/stdlib/net/http3/) — modül haritası ve uyumluluk durumu.
- [HTTP/3 çerçeveleri](/tr/docs/stdlib/net/http3/frames) — denetim akışı uzantı çerçeveleri.
- [`core.net.weft`](/tr/docs/stdlib/net/weft/overview) — `core.net.weft.h3_priority.PrioritySlot` entegrasyonu.
