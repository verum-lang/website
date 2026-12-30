---
sidebar_position: 8
title: "Connection — potok HTTP/1.1"
description: "Pętla keep-alive HTTP/1.1 dla pojedynczego połączenia z dekodowaniem wejścia chunked, terminami faz, limitem rozmiaru ładunku, negocjacją zamykania połączenia świadomą opróżniania oraz anulowaniem przy każdym odczycie."
status: partial
status_detail: "core-tests/net/weft/connection przechodzi w interpreterze, obejmując wartości domyślne i klonowanie ConnectionConfig oraz warianty ConnError; pełna obsługa HTTP/1.1 end-to-end oraz parytet natywnego AOT wymagają osobnej walidacji."
locale: "pl"
canonicalId: "stdlib/net/weft/connection"
canonicalSha256: "c5329aaaa3d7f25d"
slug: "/pl/docs/stdlib/net/weft/connection"
---

# `core.net.weft.connection` {#core-net-weft-connection}

Potok HTTP/1.1 dla pojedynczego połączenia. Jedno uruchomione zadanie napędza
pojedynczy strumień `WeftTransport` (zwykły TCP, TCP opakowany w TLS lub
niestandardowy transport) w pętli keep-alive podczas napływania żądań i kończy
pracę, gdy klient zamknie połączenie, nasłuch zacznie opróżnianie, upłynie
termin lub zadziała token anulowania.

Źródło: `core/net/weft/connection.vr`.

## Szybki start {#quick-start}

Utwórz konfigurację HTTP/1.1 dla pojedynczego połączenia ze standardowymi limitami oraz terminami faz:

```verum
mount core.net.weft.connection.{ConnectionConfig};

fn main() {
    let mut cfg = ConnectionConfig.default();
    assert_eq(cfg.max_request_size, 1_048_576);
    assert_eq(cfg.header_deadline_ms, 5_000);
    cfg.header_deadline_ms = 2_500;
    assert_eq(cfg.header_deadline_ms, 2_500);
    print(f"weft connection config ok: header_deadline_ms={cfg.header_deadline_ms}\n");
}
```

## Podsumowanie API {#api-summary}

| Symbol | Rola | Kluczowe zachowanie |
|---|---|---|
| `ConnectionConfig` | Limity i terminy dla połączenia | `default()` ustawia maks. 1 MiB żądania, 16 KiB bufora odczytu, włączone keep-alive, terminy 5 s na nagłówek / 30 s na ciało / 60 s bezczynności; `with_pool` i `with_arena_pool` włączają pulowane slaby/areny. |
| `serve_http1<T, S>(...)` | Pętla potoku keep-alive HTTP/1.1 | W każdym obrocie sprawdza `CancellationToken` oraz flagę `draining` nasłuchu, egzekwuje terminy faz, zapisuje `x-weft-submitted-at` i wywołuje `Handler`. |
| `ConnError` | Typowany ADT błędu połączenia | Rozróżnia `Cancelled`, `ReadTimeout` (`408`), `TooLarge` (`413`), zniekształconą składnię przewodową (`Parse`) oraz błędy transportu I/O; implementuje `Display`, `Debug`, `PartialEq`, `Eq`. |

## `ConnectionConfig` {#connectionconfig}

```verum
public type ConnectionConfig is {
    public max_request_size: Int,           // domyślnie 1 MiB
    public read_buffer_capacity: Int,       // domyślnie 16 KiB
    public keep_alive: Bool,                // domyślnie true
    public header_deadline_ms: Int,         // domyślnie 5_000 (0 wyłącza)
    public body_deadline_ms: Int,           // domyślnie 30_000 (0 wyłącza)
    public idle_deadline_ms: Int,           // domyślnie 60_000 (0 wyłącza)
    pool: Maybe<Shared<BufferPool>>,        // prywatne; domyślnie Maybe.None
    arena_pool: Maybe<Shared<ArenaPool>>,   // prywatne; domyślnie Maybe.None
};

implement ConnectionConfig {
    public fn default() -> ConnectionConfig {
        ConnectionConfig {
            max_request_size: 1 * 1024 * 1024,
            read_buffer_capacity: 16 * 1024,
            keep_alive: true,
            header_deadline_ms: 5_000,
            body_deadline_ms: 30_000,
            idle_deadline_ms: 60_000,
            pool: Maybe.None,
            arena_pool: Maybe.None,
        }
    }

    public fn with_pool(self, pool: Shared<BufferPool>) -> ConnectionConfig;
    public fn with_arena_pool(self, arena_pool: Shared<ArenaPool>) -> ConnectionConfig;
}
```

`ConnectionConfig` implementuje `Clone`. Nadpisania na poziomie aplikacji
przepływają przez `WeftApp.with_connection_config(cfg)`
(`ListenerConfig.connection` jest prywatne, a
`ListenerConfig.with_connection_config` ma widoczność
`public(in core.net.weft)`). Włączenie `with_pool` dzierżawi jedno gniazdo
`BufferHandle` na komunikat i odzwierciedla przychodzące odczyty w tej płycie
pamięci; włączenie `with_arena_pool` dzierżawi dla każdego żądania obiekt
`ArenaLease`, którego arena resetuje się przy porzuceniu (drop).

## `serve_http1` — punkt wejścia potoku {#servehttp1-the-pipeline-entry-point}

```verum
public async fn serve_http1<T: WeftTransport, S: Handler>(
    mut stream: T,
    peer_addr: SocketAddr,
    app: &S,
    token: CancellationToken,
    draining: Shared<AtomicBool>,
    mut config: ConnectionConfig,
) -> Result<(), ConnError>;
```

Wykonawca (runner) jest właścicielem procedury obsługi przez czas trwania
połączenia. Pętla HTTP/1.1 zapożycza tę procedurę obsługi dla każdego żądania.

Zachowanie:

1. **Sprawdzenie tokena** na początku każdej iteracji pętli. Jeśli anulowano,
   zwraca `Result.Err(ConnError.Cancelled)`.
2. **Sprawdzenie opróżniania** — jeśli ustawiona jest flaga `draining` na
   poziomie nasłuchu, keep-alive zostaje wyłączone dla następnego komunikatu,
   więc odpowiedź otrzymuje nagłówek `Connection: close`, a pętla kończy
   działanie po jej zapisaniu.
3. **Odczyt żądania** — gromadzi bajty przez `read_until` z aktywnym terminem
   fazy (`header_deadline_ms` przy pierwszym żądaniu; `idle_deadline_ms` przed
   pierwszym bajtem kolejnych żądań keep-alive, z przełączeniem na
   `header_deadline_ms` przy pierwszym bajcie) i zasila `HttpParser`, aby uzyskać
   `ParseProgress.Done { consumed, body_len, body_start }` lub `ParseProgress.Error`
   (błędy parsowania nagłówka zwracają `ConnError.Parse(e)` bezpośrednio, bez
   zapisywania odpowiedzi `400`). Przekroczenie `max_request_size` zwraca `413`
   (`ConnError.TooLarge`); upływ terminu zwraca `408` (`ConnError.ReadTimeout`).
4. **Znacznik czasu przebywania** — zapisuje `x-weft-submitted-at` (ms), aby
   warstwa dopuszczania CoDel mogła wyznaczyć czas kolejkowania w dalszej części.
   Ewentualna wartość dostarczona przez klienta jest zachowywana jako
   `x-weft-submitted-at-client`, aby wykrywać próby wstrzyknięcia.
5. **Odczyt ciała** — `Content-Length` lub kodowanie chunked w ramach
   `body_deadline_ms`. Twardy limit wynosi `max_request_size`. Zbyt duże ciała
   zwracają `413` (`ConnError.TooLarge`), uszkodzone porcje chunk zwracają `400`
   (`ConnError.Parse`), a przekroczenia czasu odczytu ciała zwracają `408`
   (`ConnError.ReadTimeout`).
6. **Przekazanie** do `app.handle(request)` wewnątrz bariery paniki `try ... recover`.
   Błędy procedury obsługi renderują się przez `IntoResponse`; panika procedury
   obsługi wytwarza ogólny komunikat `500 Internal Server Error` z nagłówkiem
   `Connection: close` bez powielania ładunku paniki.
7. **Oznaczenie** odpowiedzi nagłówkiem `Connection: keep-alive` lub
   `Connection: close` na podstawie wersji HTTP, nagłówka `Connection` żądania,
   konfiguracji serwera, odzyskiwania po panice oraz stanu opróżniania.
8. **Zapis odpowiedzi** — serializuje ramkę odpowiedzi do `List<Byte>` i wysyła
   ją przez `stream.write_frame(out).await`. Błędy wejścia/wyjścia zwracają
   `Result.Err(ConnError.IoFailed(e))`.
9. **Powtórzenie lub powrót** — wewnętrzna decyzja o keep-alive albo
   przechodzi do kolejnego żądania, albo kończy czysto wartością `Result.Ok(())`.

## `ConnError` — typowane błędy pętli połączenia {#connerror-typed-connection-loop-errors}

```verum
public type ConnError is
    | ClientClosed
    | Cancelled
    | IoFailed(IoError)                    // typowany błąd, nie Text
    | Parse(core.net.http_parser.HttpParseError)
    | TooLarge
    | UnsupportedTransferEncoding(Text)
    | ReadTimeout                          // ochrona przed slowloris
    | HandlerError(WeftError);
```

`ConnError` implementuje `Display`, `Debug`, `PartialEq` oraz `Eq`. Te warianty
nigdy nie trafiają do klienta jako bajty w sieci — są wewnętrznymi
klasyfikacjami na potrzeby logowania i metryk. Odpowiedź sieciowa została już
zapisana (albo nie mogła zostać zapisana) zanim błąd wypłynie na powierzchnię.

## Znakowanie czasem przebywania {#sojourn-time-stamping}

Znacznik to milisekundowy stempel czasowy uchwycony w momencie, gdy połączenie
rozpoczyna odczyt żądania. Warstwa `CoDelLayer` (`core.net.weft.backpressure`)
odczytuje `x-weft-submitted-at` i oblicza `now - stamp` jako czas przebywania
żądania w kolejce. Gdy minimalny czas przebywania zaobserwowany w ruchomym
oknie `interval_ms` (domyślnie `100` ms) przekroczy `target_ms` (domyślnie
`5` ms), CoDel przechodzi w tryb odrzucania i odrzuca nadmiarowe żądania
błędem `WeftError.Overloaded`.

Znacznik jest przydatny również do śledzenia (tracingu): czas od akceptacji do
startu procedury obsługi daje głębokość kolejki bez oprzyrządowywania warstw
pośrednich.

## Kodowanie transferu chunked {#chunked-transfer-encoding}

Dekodowanie wejścia chunked przechodzi przez `ChunkedDecoder` z
`core.net.http_parser`. Dekoder jest zasilany zgromadzonymi wycinkami bufora i
emituje warianty `ChunkProgress`:

- `ChunkOutput { consumed, data_start, data_len }` dla ładunku każdej porcji
  (połączenie dopisuje `data_len` bajtów do bufora wyjściowego ciała);
- `ChunkEnd { consumed }` po porcji o zerowej długości oraz terminatorze
  zwiastuna (trailer). Liczba obejmuje końcowy pusty wiersz.
- `ChunkNeedMore`, gdy potrzeba więcej bajtów (połączenie odczytuje więcej ze
  strumienia i ponownie zasila dekoder);
- `ChunkErr(error)` w razie naruszenia protokołu — połączenie zapisuje
  odpowiedź 400 i zwraca `ConnError.Parse(error)`.

Twardym limitem całkowitego rozmiaru zdekodowanego ciała jest `max_request_size`.
Złośliwy lub wadliwy klient nie może wyczerpać pamięci przez nieskończone
strumieniowanie porcji.

Odpowiedzi po stronie serwera używają ramkowania o stałej długości `Content-Length`;
strumieniowanie odpowiedzi chunked nie jest dostępne.

## Decyzja keep-alive {#keep-alive-decision}

```verum
fn decide_keep_alive(
    version: &Version,
    headers: &Headers,
    server_allows: Bool,
) -> Bool;
```

Reguły:

- Jeśli konfiguracja serwera wyłącza keep-alive lub nasłuch jest w trakcie
  opróżniania, zwróć `false`.
- Dla HTTP/1.1: keep-alive, **chyba że** klient wysłał `Connection: close`.
- Dla HTTP/1.0: keep-alive **tylko wtedy, gdy** klient wysłał
  `Connection: keep-alive`.
- Dla pozostałych wersji: brak keep-alive (HTTP/2 / HTTP/3 używają własnego
  multipleksowania; ta ścieżka nie powinna zostać osiągnięta).

Porównanie jest szybkim porównaniem ASCII `eq_ignore_case` na zapożyczonej
wartości — bez świeżej alokacji `Text` na żądanie.

## Propagacja anulowania {#cancellation-propagation}

Każdy odczyt nagłówka i ciała wykorzystuje `read_until` z tokenem
`CancellationToken` połączenia oraz aktywnym terminem fazy. Przepływ:

1. `accept_loop` klonuje token z poziomu nasłuchu do uruchomionego zadania.
2. `serve_http1` sprawdza `token.is_cancelled()` na początku każdej iteracji pętli.
3. Wewnątrz `read_until` każde odpytanie sprawdza `token.throw_if_cancelled()`
   oraz termin fazy przed wywołaniem `poll_transport_read`.
4. Punkty `await` procedury obsługi również mogą obserwować ten sam token,
   gdy jest przekazywany przez `provide CancellationToken = ...`.

Gdy zażądano zamknięcia, każde bezczynne lub czytające połączenie zauważa
anulowanie przy kolejnym odpytaniu albo w czasie `idle_deadline_ms` /
`header_deadline_ms`, podczas gdy aktywne `write_frame` kończy wysyłanie
swojej odpowiedzi, chyba że transport zawiedzie lub jest w połowie zamknięty.

## Znane ograniczenia {#known-limitations}

- Odpowiedzi po stronie serwera używają ramkowania ze stałym nagłówkiem `Content-Length`; strumieniowanie odpowiedzi chunked nie jest zaimplementowane w `serve_http1`.
- Potokowanie żądań HTTP/1.1 (wiele żądań w locie jednocześnie w jednym strumieniu TCP) nie jest obsługiwane.
- Uaktualnienia protokołu HTTP (takie jak WebSocket) są obsługiwane osobno przez `WsServer`, zamiast uaktualniania w miejscu z poziomu `serve_http1`.

## Powiązana dokumentacja {#related-documentation}

- [Nasłuch (Listener)](./listener)
- [Transport](./transport)
- [TLS](../tls/)
