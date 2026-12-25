---
title: HTTP/3 istemcisi
description: 'Saf Verum QUIC yığını üzerinde `core.net.h3.client.H3Client` ile HTTP/3 istemci ayarlarını, istekleri ve yanıtları yapılandırma.'
locale: "tr"
canonicalId: "cookbook/h3-client"
canonicalSha256: "18e7e772273ec313"
slug: "/tr/docs/cookbook/h3-client"
---

# HTTP/3 istemcisi {#http-3-client}

HTTP/3 ileti ve çerçeve (frame) API'leri QUIC akış baytları üzerinde çalışır.
`H3Client`, eş adresini çözümler ve ilk HTTP/3 denetim ve QPACK tek yönlü
akışlarını bellek içi bir `H3Connection` içinde sıraya alır; ancak QUIC ağ
taşıma gönder/al kancaları henüz eş baytlarını değiş tokuş edecek şekilde
bağlanmamıştır. Aşağıdaki örnekler istemci seçeneklerini ve ayarlarını
yapılandırmayı, istek oluşturmayı ve yanıtları bellekte incelemeyi kapsar.

## Alan bölümü sınırı yapılandırma {#configure-a-field-section-limit}

Eşin gönderdiği sıkıştırılmamış alan bölümleri üzerinde 32 KiB'lik bir sınır
duyurun. `H3Settings.defaults()` bu ayarı atlar (`field_section_limit()`
`Maybe.None` döndürür). `0_u64` geçirmek sonlu bir sıfır bayt sınırı duyurur;
`QUIC_VARINT_MAX` (`2⁶² − 1`) üzerindeki değerler `H3Error.SettingOutOfRange`
döndürür.

```verum
mount core.net.h3.settings.H3Settings;
mount core.net.h3.error.H3Error;

fn limited_settings() -> Result<H3Settings, H3Error> {
    H3Settings.defaults().with_field_section_limit(32768_u64)
}
```

İstemciyi oluşturmadan önce döndürülen ayarları
`ClientOptions.default().with_settings(settings)` çağrısına geçirin.
`ClientOptions.default()` boş bir güven deposu (`TrustStore.empty()`),
`[b"h3"]` ALPN'i, 30 saniyelik `idle_timeout`, 10 saniyelik `connect_timeout`
ve `verify_hostname: true` ile başlar; kullanılabilir olduğunda sistem güven
çapalarını yüklemek için `ClientOptions.with_system_trust()` çağrısı yapın.

## İstek oluşturma {#build-a-request}

`H3Request.get(authority, path)` bir HTTPS GET isteği oluşturur. Sahipli bir
`List<Byte>` gövde için `H3Request.post(authority, path, body)` kullanın ve
bir `content-type` ya da başka bir üstbilgi alanı eklemek için
`with_header(name, value)` zincirleyin. `to_field_list()`, önce dört istek
sözde üstbilgisini (`:method`, `:scheme`, `:authority`, `:path`), ardından
eklenme sırasıyla normal üstbilgileri üretir.

```verum
mount core.net.h3.request.H3Request;

fn build_json_post(payload: List<Byte>) -> H3Request {
    H3Request.post("api.example.com", "/v1/items", payload)
        .with_header("content-type", "application/json")
}
```

Bir `H3Client` üzerinde `send(&req).await`, isteği bir sonraki istemci çift
yönlü akışında sıraya alır ve bir yanıt gelene veya `idle_timeout` dolana
kadar pompalar. Kolaylık yöntemleri olan `get(path).await` ve
`post(path, content_type, body).await`, bağlantı URL'sinden ayrıştırılan
yetkiyi (authority) yeniden kullanır.

## Yanıt okuma {#read-a-response}

`H3Response` türünün açık alanlarını doğrudan okuyun: `status` bir `UInt16`,
`body` sahipli bir `List<Byte>` ve `headers` ile `trailers` ise
`QpackHeaderField` değerlerinden (`name` ve `value` metni) oluşan listelerdir.
Tekrarlanan alan adları önemli olduğunda liste sırasıyla yineleyin. Boş bir
`trailers` listesi, artçı alan bölümü olmayan bir yanıtı temsil eder.

```verum
mount core.net.h3.request.H3Response;

fn response_size(response: &H3Response) -> (UInt16, Int) {
    (response.status, response.body.len())
}
```

Bir yanıt oluştururken, `200_u16` durumu için `H3Response.ok(body)` veya açık
bir durum kodu için `H3Response.status(code)` kullanın. Üstbilgileri
`with_header(name, value)` ile ekleyin. Yanıtı `H3Connection.send_response`
işlevine geçirmeden önce `body` ve `trailers` alanlarını ayarlayabilirsiniz.
Bkz. [HTTP/3 modülüne genel bakış](/tr/docs/stdlib/net/http3/).

## Taşıma ve sürdürme {#transport-and-resumption}

`H3Client.connect(url_text, opts).await` bir `https` URL'sini ayrıştırır
(başka herhangi bir şema için `H3ClientError.UnsupportedScheme` döndürür),
eş adresini `core.net.dns.resolve_async` üzerinden çözümler (veya köşeli
parantezli bir IPv6 değişmezini doğrudan ayrıştırır) ve bellek içi bir
`H3Connection.new_client(opts.settings)` oluşturur. Çözümlenmiş durumu
`authority()`, `peer_addr()` ve `selected_alpn()` ile inceleyin.

`H3Client.connect_resumed(url_text, opts, session, early_data).await`,
`H3Client.connect` çağrısına devretmeden önce `early_data.len()` değerini
`session.early_data_limit()` ile denetler ve taşma durumunda
`H3ClientError.EarlyDataTooLarge` döndürür. İstek göndermek, eş yanıtlarını
almak ve erken veri (early-data) kabulünü onaylamak bağlı bir QUIC akış
taşıması gerektirir; biri olmadan `send`, `get` ve `post` işlevleri
`opts.idle_timeout` süresince bekler ve `H3ClientError.Timeout` döndürür.
Bir alan bölümü sınırı, HTTP/3 üstbilgi boyutlandırmasını biletin (ticket)
erken veri sınırından bağımsız olarak denetler.

## Hatalar {#errors}

```verum
public type H3ClientError is
      UrlParse(UrlError)
    | UnsupportedScheme(Text)
    | Resolve(Text)
    | Trust(TrustError)
    | Transport(Text)
    | Handshake(Text)
    | H3Layer(H3Error)
    | Timeout
    | EarlyDataTooLarge(Int)
    | Closed;
```

`H3Layer(_)`, RFC 9114 §8.1 hata modelini sarar — bkz.
[HTTP/3 hata kataloğu](/tr/docs/stdlib/net/http3/).

## Ayrıca bakınız {#see-also}

- [HTTP/3 çerçeveleri](/tr/docs/stdlib/net/http3/frames) — `H3Client`'ın
  yaydığı tel (wire) katmanı.
- [QPACK](/tr/docs/stdlib/net/http3/qpack) — istek üstbilgilerinin nasıl
  sıkıştırıldığı.
- [`core.net.quic.api.QuicClient`](/tr/docs/cookbook/quic-client) — alttaki
  taşıma katmanı.
