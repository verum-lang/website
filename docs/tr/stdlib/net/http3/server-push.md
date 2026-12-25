---
sidebar_position: 5
title: "HTTP/3 sunucu itmesi (RFC 9114 §4.6 + §7.2.5)"
description: "PUSH_PROMISE üretimi, push_id yaşam döngüsü, MAX_PUSH_ID bütçesi ve CANCEL_PUSH."
locale: "tr"
canonicalId: "stdlib/net/http3/server-push"
canonicalSha256: "c1b695626a431e12"
slug: "/tr/docs/stdlib/net/http3/server-push"
---

# HTTP/3 sunucu itmesi — RFC 9114 §4.6 + §7.2.5 {#http-3-server-push-rfc-9114-4-6-7-2-5}

Sunucu itmesi (server push), bir kaynak sunucunun istemcinin gereksinim
duyacağı yanıtları istemci bunları talep etmeden önce önceden göndermesine
olanak tanır. HTTP/3, sunucu itmesini açıkça sınırlandırır: istemciler bir
`MAX_PUSH_ID` üst sınırı ilan ederek bu özelliği etkinleştirir, sunucu mevcut
bir istek akışında `PUSH_PROMISE` ile bir itmeyi duyurur ve sunucu itilen
yanıtı özel bir tek yönlü itme akışı üzerinden teslim eder.

## Yaşam döngüsü {#lifecycle}

```
İstemci                   Sunucu
───────                   ──────
MAX_PUSH_ID(n) ────────►                          ← bütçeyi artırır
                        ◄──── PUSH_PROMISE(id,H)  ← istek akışında duyur
                        ◄──── itme akışı (id)     ← tek yönlü akış aç (tür 0x01)
                              [push_id][HEADERS][DATA...]
[isteğe bağlı]
CANCEL_PUSH(id) ───────►                          ← bekleyen itmeyi reddet
                        ◄──── CANCEL_PUSH(id)     ← sunucu reddeder
```

## PushEmitter (RFC 9114 §4.6) {#pushemitter-rfc-9114-4-6}

`core.net.h3.push` (`core.net.h3.*` tarafından yeniden dışa aktarılır),
`PushEmitter`, `PushReservation`, `PushError` ve `PUSH_STREAM_TYPE` öğelerini
sağlar.

`PushEmitter.new()`, istemci izni olmadan başlar. Herhangi bir izin
verilmeden önce `reserve(headers)` çağrısı yapmak
`PushError.BudgetExhausted { requested, limit }` hatasını döndürür. `grant(0)`,
`0` itme kimliği için tek bir rezervasyona izin verir; daha yüksek sınırlar,
ilan edilen kimliği kapsar. Bir izni yinelemek veya daha düşük bir değer
iletmek, önceden alınmış en yüksek sınırı korur.

Başarılı bir `reserve(encoded_headers)` çağrısı bir `PushReservation`
döndürür:

- `id(&self) -> UInt64`, ayrılan itme kimliğini döndürür.
- `into_frame(self) -> H3Frame`, itme kimliğini ve `reserve` işlevine verilen
  QPACK ile kodlanmış istek başlıklarını tutan bir `H3Frame.PushPromiseFrame`
  döndürür.

`PUSH_PROMISE` çerçevesini kaynak istek akışında serileştirmek için elde
edilen çerçeveyi `core.net.h3.frame.encode_frame(&frame, &mut out)` işlevine
iletin:

```verum
mount core.collections.List;
mount core.net.h3.frame.{encode_frame};
mount core.net.h3.push.{PushEmitter, PushError};

let mut emitter = PushEmitter.new();
emitter.grant(3_u64);

let headers: List<Byte> = [0xD1_u8]; // QPACK dizinlenmiş :method GET
let reservation = emitter.reserve(headers)?;
let push_id = reservation.id();

let promise = reservation.into_frame();
let mut wire: List<Byte> = List.new();
encode_frame(&promise, &mut wire);
```

Bir istemci bir itme kimliğini iptal ettiğinde, bunu `mark_cancelled(push_id)`
ile kaydedin ve itme akışını açmadan veya akışa yazmadan önce
`is_cancelled(push_id)` ile denetleyin. `mark_client_goneaway(max_push_id)`,
bir istemci `GOAWAY` eşiğini kaydeder; böylece `max_push_id` değerinde veya
üzerindeki sonraki rezervasyonlar `PushError.ClientGoneAway` ile başarısız
olur. `PushError`, tümleştirme katmanında iptal denetimleri uygulayan
çağıranlar için `AlreadyCancelled(UInt64)` varyantını da tanımlar.

`PushEmitter` sunucu tarafındaki itme kimliği bütçesini, iptal kümesini ve
`GOAWAY` üst sınırını yerel olarak yönetir; `H3Connection` denetim akışında
`CANCEL_PUSH` ve `MAX_PUSH_ID` çerçevelerini kabul ederken, tek yönlü itme
akışlarını uçtan uca açmak ve yazmak çağıran veya sunucu tümleştirme katmanı
tarafından yönlendirilir.

## PUSH_PROMISE çerçevesi (§7.2.5) {#pushpromise-frame-7-2-5}

```
PUSH_PROMISE Frame {
    Type (i) = 0x05,
    Length (i),
    Push ID (i),
    Encoded Field Section (..)   ← QPACK alan bölümü
}
```

(İtme akışında değil) *istek akışı* üzerinde yayınlanır. `Push ID`, yanıtı
hangi tek yönlü itme akışının taşıdığını tanımlar. `Encoded Field Section`,
sunucunun benzetimini yaptığı *istek* başlıkları için QPACK alan bölümüdür.

## Tek yönlü itme akışı gövdesi (§4.6) {#push-uni-stream-body-4-6}

```
[varint 0x01]                   ← akış türü = Push Stream
[varint push_id]                ← PUSH_PROMISE ile eşleşir
[HEADERS frame]                 ← yanıt durumu + yanıt başlıkları
[DATA frame × N]                ← yanıt gövdesi
[isteğe bağlı TRAILERS]
```

`core.net.h3.push.PUSH_STREAM_TYPE`, `0x01_u8` akış türü baytını tanımlar.
`core.net.h3.frame` ayrıca tek yönlü akış ön ekini çerçevelemek ve
ayrıştırmak için `STREAM_TYPE_PUSH`, `UniStreamType.PushStream(UInt64)`,
`encode_stream_type` ve `decode_stream_type` öğelerini sağlar.

## MAX_PUSH_ID çerçevesi (§7.2.7) {#maxpushid-frame-7-2-7}

```
MAX_PUSH_ID Frame {
    Type (i) = 0x0D,
    Length (i),
    Max Push ID (i),
}
```

Bir istemci, denetim akışı üzerinde `H3Frame.MaxPushIdFrame(id)` göndererek
üst sınırı yükseltir. Sunucu, ilan edilen azami değer de dahil olmak üzere o
değere kadar olan itme kimliklerini kullanabilir.

## CANCEL_PUSH çerçevesi (§7.2.3) {#cancelpush-frame-7-2-3}

```
CANCEL_PUSH Frame {
    Type (i) = 0x03,
    Length (i),
    Push ID (i),
}
```

Taraflardan herhangi biri `H3Frame.CancelPushFrame(push_id)` gönderebilir:
istemci bekleyen bir vaadi reddetmek için veya sunucu itme akışını açmadan
önce vaadi geri çekmek için. Sunucu akışı zaten açmışsa, akışı
`H3ErrorCode.H3_REQUEST_CANCELLED` (`0x010C`) ile sıfırlar.

## Yapılandırma {#configuration}

Bir istemci `MAX_PUSH_ID` göndermeyerek sunucu itmesini devre dışı bırakır.
Bir sunucu `PushError.BudgetExhausted` veya `PushError.ClientGoneAway`
rezervasyon hatasını yok sayabilir ve itme yapmadan özgün isteğe hizmet
vermeye devam edebilir.

## Kaynaklar {#references}

- `core/net/h3/push.vr`
- `vcs/specs/L2-standard/net/h3/push_emitter_typecheck.vr`
- `core/net/h3/frame.vr` — `PUSH_PROMISE` / `CANCEL_PUSH` / `MAX_PUSH_ID`
  ve `UniStreamType` kodlayıcıları
- `vcs/specs/L2-standard/net/h3/frame_encode_kat.vr` — `PUSH_PROMISE` +
  `CANCEL_PUSH` + `MAX_PUSH_ID` bayt düzeyinde birebir KAT
