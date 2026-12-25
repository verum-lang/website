---
title: Klient HTTP/3
description: "Konfiguracja ustawień klienta HTTP/3, żądań i odpowiedzi za pomocą `core.net.h3.client.H3Client` na bazie stosu QUIC w czystym Verum."
locale: "pl"
canonicalId: "cookbook/h3-client"
canonicalSha256: "18e7e772273ec313"
slug: "/pl/docs/cookbook/h3-client"
---

# Klient HTTP/3 {#http-3-client}

Interfejsy API dla komunikatów i ramek HTTP/3 operują na bajtach strumieni QUIC.
`H3Client` rozwiązuje adres drugiej strony i kolejkuje początkowe
jednokierunkowe strumienie sterujące HTTP/3 oraz QPACK w obiekcie `H3Connection`
w pamięci, natomiast jego punkty podpięcia transportu sieciowego QUIC do
wysyłania i odbierania nie są jeszcze połączone w celu wymiany bajtów z drugą
stroną. Poniższe przykłady obejmują konfigurację opcji i ustawień klienta,
konstruowanie żądań oraz odczyt odpowiedzi w pamięci.

## Konfiguracja limitu sekcji pól {#configure-a-field-section-limit}

Rozgłaszaj limit 32 KiB dla nieskompresowanych sekcji pól przesyłanych przez
drugą stronę. `H3Settings.defaults()` pomija to ustawienie
(`field_section_limit()` zwraca `Maybe.None`). Przekazanie `0_u64` rozgłasza
skończony limit równy 0 bajtów; wartości powyżej `QUIC_VARINT_MAX` (`2⁶² − 1`)
zwracają `H3Error.SettingOutOfRange`.

```verum
mount core.net.h3.settings.H3Settings;
mount core.net.h3.error.H3Error;

fn limited_settings() -> Result<H3Settings, H3Error> {
    H3Settings.defaults().with_field_section_limit(32768_u64)
}
```

Przekaż zwrócone ustawienia do `ClientOptions.default().with_settings(settings)`
przed utworzeniem klienta. `ClientOptions.default()` startuje z pustym
magazynem zaufania (`TrustStore.empty()`), ALPN `[b"h3"]`, czasem
`idle_timeout` równym 30 sekund, `connect_timeout` równym 10 sekund oraz
`verify_hostname: true`; wywołaj `ClientOptions.with_system_trust()`, aby wczytać
systemowe kotwice zaufania, jeśli są dostępne.

## Budowanie żądania {#build-a-request}

`H3Request.get(authority, path)` buduje żądanie HTTPS GET. Użyj
`H3Request.post(authority, path, body)` dla posiadanego na własność ciała
`List<Byte>` i połącz łańcuchowo wywołania `with_header(name, value)`, aby
dodać `content-type` lub inne pole nagłówka. `to_field_list()` emituje najpierw
cztery pseudonagłówki żądania (`:method`, `:scheme`, `:authority`, `:path`), a
następnie zwykłe nagłówki w kolejności dodania.

```verum
mount core.net.h3.request.H3Request;

fn build_json_post(payload: List<Byte>) -> H3Request {
    H3Request.post("api.example.com", "/v1/items", payload)
        .with_header("content-type", "application/json")
}
```

W `H3Client` wywołanie `send(&req).await` kolejkuje żądanie na następnym
dwukierunkowym strumieniu klienta i przetwarza zdarzenia do momentu otrzymania
odpowiedzi lub upłynięcia `idle_timeout`. Wygodne metody `get(path).await` i
`post(path, content_type, body).await` ponownie wykorzystują segment authority
sparsowany z adresu URL połączenia.

## Odczyt odpowiedzi {#read-a-response}

Odczytuj publiczne pola `H3Response` bezpośrednio: `status` to `UInt16`, `body`
to posiadana na własność `List<Byte>`, a `headers` i `trailers` to listy
wartości `QpackHeaderField` (pola tekstowe `name` i `value`). Iteruj w kolejności
listy, gdy powtarzające się nazwy pól mają znaczenie. Pusta lista `trailers`
oznacza odpowiedź bez końcowej sekcji pól.

```verum
mount core.net.h3.request.H3Response;

fn response_size(response: &H3Response) -> (UInt16, Int) {
    (response.status, response.body.len())
}
```

Podczas tworzenia odpowiedzi użyj `H3Response.ok(body)` dla kodu stanu `200_u16`
lub `H3Response.status(code)` dla jawnego kodu stanu. Dodawaj nagłówki przez
`with_header(name, value)`. Przed przekazaniem odpowiedzi do
`H3Connection.send_response` możesz ustawić pola `body` oraz `trailers`. Zobacz
[przegląd modułu HTTP/3](/pl/docs/stdlib/net/http3/).

## Transport i wznawianie sesji {#transport-and-resumption}

`H3Client.connect(url_text, opts).await` parsuje adres URL `https` (zwracając
`H3ClientError.UnsupportedScheme` dla każdego innego schematu), rozwiązuje adres
drugiej strony przez `core.net.dns.resolve_async` (lub bezpośrednio parsuje
literał IPv6 w nawiasach kwadratowych) i tworzy w pamięci połączenie
`H3Connection.new_client(opts.settings)`. Rozwiązany stan możesz sprawdzić
metodami `authority()`, `peer_addr()` oraz `selected_alpn()`.

`H3Client.connect_resumed(url_text, opts, session, early_data).await` najpierw
sprawdza `early_data.len()` względem `session.early_data_limit()`, zwracając
`H3ClientError.EarlyDataTooLarge` w razie przekroczenia limitu przed
przekazaniem wywołania do `H3Client.connect`. Wysyłanie żądań, odbieranie
odpowiedzi drugiej strony i potwierdzanie akceptacji wczesnych danych
(early-data) wymagają podpiętego transportu strumieni QUIC; bez niego metody
`send`, `get` i `post` czekają przez `opts.idle_timeout`, po czym zwracają
`H3ClientError.Timeout`. Limit sekcji pól steruje rozmiarem nagłówków HTTP/3
niezależnie od limitu early-data biletu sesji.

## Błędy {#errors}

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

`H3Layer(_)` opakowuje model błędów RFC 9114 §8.1 — zobacz
[katalog błędów HTTP/3](/pl/docs/stdlib/net/http3/).

## Zobacz też {#see-also}

- [Ramki HTTP/3](/pl/docs/stdlib/net/http3/frames) — warstwa przewodowa
  emitowana przez `H3Client`.
- [QPACK](/pl/docs/stdlib/net/http3/qpack) — sposób kompresji nagłówków żądań.
- [`core.net.quic.api.QuicClient`](/pl/docs/cookbook/quic-client) — warstwa
  transportowa pod spodem.
