---
sidebar_position: 5
title: "HTTP/3 sunucu itmesi (RFC 9114 §4.6 + §7.2.5)"
description: "PushEmitter bütçe takibi, PUSH_PROMISE yayımı, itme akışı çerçeveleme, MAX_PUSH_ID ve CANCEL_PUSH."
status: partial
status_detail: "core.net.h3.{push, frame} içindeki PushEmitter, PushReservation ve itme çerçeve kodekleri core-tests/net/h3/push ve core-tests/net/h3/frame içinde kısmi yorumlayıcı uyumluluk kapsamına sahiptir; yerel AOT denkliği ayrı olarak izlenmektedir."
locale: "tr"
canonicalId: "stdlib/net/http3/server-push"
canonicalSha256: "6dd26eb50482c0cd"
slug: "/tr/docs/stdlib/net/http3/server-push"
---

# HTTP/3 sunucu itmesi — RFC 9114 §4.6 + §7.2.5 {#http-3-server-push-rfc-9114-4-6-7-2-5}

HTTP/3 sunucu itmesi (server push) kesinlikle isteğe bağlıdır: bir istemci `MAX_PUSH_ID` aracılığıyla bir itme bütçesi ilan eder, sunucu mevcut bir istek akışında `PUSH_PROMISE` aracılığıyla bir itmeyi ayırır ve duyurur, ardından sunucu itilen yanıtı özel tek yönlü bir itme akışında (`0x01`) teslim eder.

## Hızlı başlangıç {#quick-start}

```verum
mount core.collections.List;
mount core.net.h3.frame.{encode_frame};
mount core.net.h3.push.{PushEmitter, PushError};

fn main() {
    let mut emitter = PushEmitter.new();
    let headers: List<Byte> = [0xD1_u8]; // QPACK dizinli :method GET

    // İstemciden MAX_PUSH_ID izni gelmeden rezervasyonlar BudgetExhausted ile başarısız olur.
    assert(emitter.reserve(headers.clone()) is Result.Err(PushError.BudgetExhausted { .. }));

    // 0..=1 kapsayıcı itme kimliklerine izin verin, 0 kimliğini ayırın ve PUSH_PROMISE çerçevesini kodlayın.
    emitter.grant(1_u64);
    let reservation = emitter.reserve(headers.clone()).unwrap();
    assert_eq(reservation.id(), 0_u64);

    let promise = reservation.into_frame();
    let mut wire: List<Byte> = List.new();
    encode_frame(&promise, &mut wire);
    assert(wire.len() > 0);

    // CANCEL_PUSH ve istemci GOAWAY tavanlarını izleyin.
    emitter.mark_cancelled(1_u64);
    assert(emitter.is_cancelled(1_u64));
    emitter.mark_client_goneaway(1_u64);
    assert(emitter.reserve(headers) is Result.Err(PushError.ClientGoneAway));
    print(f"h3 push ok: {wire.len()}B\n");
}
```

## Yaşam döngüsü {#lifecycle}

```text
İstemci                   Sunucu
-------                   ------
MAX_PUSH_ID(n) --------->                           // kapsayıcı bütçeyi yükseltir
                        <----- PUSH_PROMISE(id, H)  // istek akışında duyurulur
                        <----- itme tek yönlü akış (id) // tür 0x01 + push_id + HEADERS + DATA
[isteğe bağlı]
CANCEL_PUSH(id) -------->                           // bekleyen itmeyi reddet
                        <----- CANCEL_PUSH(id)      // sunucu itmeyi geri çeker
```

## `PushEmitter` (`core.net.h3.push`) {#pushemitter-core-net-h3-push}

`core.net.h3.push` (`core.net.h3` tarafından yeniden dışa aktarılır), `PushEmitter`, `PushReservation`, `PushError` ve `PUSH_STREAM_TYPE` (`0x01_u8`) öğelerini sağlar.

### API özeti {#api-summary}

| Sembol | İmza / Rol | Davranış |
|---|---|---|
| `PUSH_STREAM_TYPE` | `UInt8 = 0x01_u8` | Tek yönlü itme akışı ön ek baytı (RFC 9114 §6.2.2; `Byte`, `UInt8` için bir takma addır). |
| `PushEmitter.new()` | `() -> PushEmitter` | `grant(...)` çağrılana kadar itme bütçesi olmayan bir yayıcı oluşturur. |
| `emitter.grant(max_id)` | `(&mut self, UInt64)` | Kapsayıcı `MAX_PUSH_ID` tavanını yükseltir (mevcut bir izni asla düşürmez). |
| `emitter.reserve(headers)` | `(&mut self, List<Byte>) -> Result<PushReservation, PushError>` | Bütçe içinde bir sonraki itme kimliğini ayırır veya `BudgetExhausted` / `ClientGoneAway` döndürür. |
| `emitter.mark_cancelled(id)` / `is_cancelled(id)` | `(&mut self, UInt64)` / `(&self, UInt64) -> Bool` | İtme akışlarını açmadan önce `CANCEL_PUSH` çerçevelerini izler. |
| `emitter.mark_client_goneaway(max_id)` | `(&mut self, UInt64)` | Gelecek rezervasyonları eşin `GOAWAY` itme kimliği sınırıyla sınırlar. |
| `reservation.id()` / `into_frame()` | `(&self) -> UInt64` / `(self) -> H3Frame` | Ayrılmış itme kimliğini okur veya `H3Frame.PushPromiseFrame` çerçevesine dönüştürür. |

- `PushEmitter.new()` istemci izni olmadan başlar; izin verilmeden önce `reserve(headers)` çağırmak `PushError.BudgetExhausted { requested, limit }` döndürür.
- `grant(max_id)` kapsayıcı bir tavan belirler (`grant(0_u64)` itme kimliği `0`'a izin verir). Daha düşük veya yinelenen izinler alınan en yüksek sınırı korur.
- `reserve(encoded_headers)` `Result<PushReservation, PushError>` döndürerek `id(&self) -> UInt64` ve `into_frame(self) -> H3Frame` (`H3Frame.PushPromiseFrame` üretir; bkz. [Hızlı başlangıç](#quick-start)) sunar.
- Bir itme akışını açmadan önce istemci iptallerini `mark_cancelled(push_id)` ile kaydedin ve `is_cancelled(push_id)` ile sınayın.
- İstemci `GOAWAY` sınırlarını `mark_client_goneaway(max_push_id)` ile kaydedin; böylece `max_push_id` değerinde veya üzerindeki sonraki rezervasyonlar `PushError.ClientGoneAway` döndürür. `PushError.AlreadyCancelled(UInt64)` tümleştirme katmanında iptal zorunluluğu için kullanılabilir.
- `PushEmitter` itme bütçelerini, iptalleri ve `GOAWAY` tavanlarını yerel olarak izler; `H3Connection.on_control_frame` şu anda `MAX_PUSH_ID` ve `CANCEL_PUSH` çerçevelerini itme durumunu güncellemeden işlem yapmaksızın (no-op) kabul eder, dolayısıyla `PushEmitter` bağlanması ve tek yönlü itme akışlarının uçtan uca açılıp yazılması sunucu tümleştirme katmanı tarafından yönetilir.

## Tel çerçeveleme {#wire-framing}

### `PUSH_PROMISE` (`0x05`, §7.2.5) {#pushpromise-0x05-7-2-5}

```text
PUSH_PROMISE Frame {
    Type (i) = 0x05,
    Length (i),
    Push ID (i),
    Encoded Field Section (..),   // QPACK ile kodlanmış benzetimli istek başlıkları
}
```

### İtme tek yönlü akışı (§4.6) {#push-unidirectional-stream-4-6}

```text
[varint 0x01]                     // STREAM_TYPE_PUSH / PUSH_STREAM_TYPE
[varint push_id]                  // PUSH_PROMISE ile eşleşir
[HEADERS frame]                   // itilen yanıt durumu + başlıklar
[DATA frame * N]                  // itilen yanıt gövdesi
[optional trailing HEADERS]
```

`core.net.h3.frame`, `STREAM_TYPE_PUSH`, `UniStreamType.PushStream(UInt64)`, `encode_stream_type` ve `decode_stream_type` öğelerini sağlar.

### `MAX_PUSH_ID` (`0x0D`) ve `CANCEL_PUSH` (`0x03`) {#maxpushid-0x0d-and-cancelpush-0x03}

- **`H3Frame.MaxPushIdFrame(id)`**: istemci tarafından denetim akışında `id` dahil olmak üzere o değere kadar olan itme kimliklerine izin vermek için gönderilir. `MAX_PUSH_ID` gönderilmezse sunucu itmesi devre dışı kalır.
- **`H3Frame.CancelPushFrame(push_id)`**: bekleyen bir itmeyi iptal etmek için taraflardan herhangi biri tarafından gönderilir. Sunucu itme akışını zaten açmışsa, o akışı `H3ErrorCode.H3_REQUEST_CANCELLED` (`0x010C`) ile sıfırlar.

## Ayrıca bkz. {#see-also}

- [`core.net.h3` genel bakış](/tr/docs/stdlib/net/http3/) — modül haritası ve uyumluluk durumu.
- [HTTP/3 çerçeveleri](/tr/docs/stdlib/net/http3/frames) — denetim akışı ve tek yönlü akış türleri.
- [QPACK](/tr/docs/stdlib/net/http3/qpack) — `PUSH_PROMISE` için benzetimli istek başlıklarını kodlama.
