---
sidebar_position: 5
title: "Listener — pętla accept, dwufazowe zamykanie, SO_REUSEPORT"
description: "Nasłuch TCP ze współdzieloną pętlą accept, protokołem ConnectionRunner dla wariantów zwykłego HTTP/1.1 i TLS, łagodnym opróżnianiem oraz twardym zatrzymaniem, izolacją zadań dla pojedynczego połączenia oraz egzekwowaniem budżetu współbieżności."
status: unverified
status_detail: "Pętla accept, ConnectionRunner, PlainHttp1Runner, dwufazowe opróżnianie/zamykanie oraz wiązanie SO_REUSEPORT są zaimplementowane w core.net.weft.listener; pełny cykl natywnego serwowania i zamykania wymaga osobnej walidacji."
locale: "pl"
canonicalId: "stdlib/net/weft/listener"
canonicalSha256: "0edbf394c64c64dd"
slug: "/pl/docs/stdlib/net/weft/listener"
---

# `core.net.weft.listener` {#core-net-weft-listener}

Nasłuch (listener) jest właścicielem cyklu życia powiązania i akceptacji
(`bind` / `accept`). Zachowanie dla pojedynczego połączenia można wymieniać
poprzez protokół `ConnectionRunner`, dzięki czemu jedna i ta sama pętla accept
obsługuje warianty zwykłego TCP (`Server<H>`), terminacji TLS (`TlsServer<H>`)
oraz uaktualnienia otwartego HTTP/2 (`Http2cRunner`) bez duplikowania kodu.

Źródło: `core/net/weft/listener.vr`.

## Szybki start {#quick-start}

Skonfiguruj obiekt `ListenerConfig` z czasem łagodnego opróżniania, opcją `SO_REUSEPORT` oraz limitami współbieżności na adres IP:

```verum
mount core.net.weft.listener.{ListenerConfig};

fn main() {
    let cfg = ListenerConfig.default()
        .with_drain_grace_ms(15_000)
        .with_reuseport(true)
        .with_per_ip_max(50);
    assert_eq(cfg.max_connections(), 10_000);
    print(f"weft listener ok: max_conn={cfg.max_connections()}\n");
}
```

## Podsumowanie API {#api-summary}

| Symbol | Rola | Kluczowe zachowanie |
|---|---|---|
| `ListenerConfig` | Konfiguracja pętli accept i opróżniania | `default()` ustawia maks. 10 000 połączeń, 30 s karencji opróżniania, limit 100 na IP; konstruktory `with_drain_grace_ms`, `with_reuseport`, `with_per_ip_max`. |
| `ConnectionRunner` | Wymienny protokół dla połączenia | `run(&self, stream, peer)` obsługuje zaakceptowane połączenia; `refuse_overloaded(&self, stream)` odrzuca połączenia synchronicznie po wyczerpaniu budżetów. |
| `PlainHttp1Runner<H>` / `TlsHttp1Runner<H>` / `Http2cRunner` | Wbudowane wykonawcy protokołów | Zwykły HTTP/1.1 (wysyła `503` przy przeciążeniu), HTTP/1.1 z terminacją TLS oraz otwarte uaktualnienie HTTP/2 nad wspólną pętlą accept. |

:::caution{title="Pokrycie nasłuchu i zamykania"}

Ukierunkowane testy kontrolne interpretera i kodu natywnego zachowują
przechowywane wartości przez `Shared<AtomicBool>` oraz `Shared<AtomicInt>`.
Te sprawdzenia atomowe nie dowodzą kompletnego cyklu życia nasłuchu, anulowania
ani zamykania.

Testy HTTP interpretera obejmują odpowiedzi binarne, terminy nagłówków oraz
anulowanie przed odczytem. Czas życia strażnika muteksu pozostaje niekompletny,
a natywna propagacja anulowania i kompleksowe serwowanie wymagają osobnej
walidacji. Traktuj poniższe interfejsy API jako kontrakty podlegające tym
ograniczeniom; zobacz
[pokrycie backendów asynchronicznych](/pl/docs/stdlib/async#backend-coverage) oraz
[czas życia strażnika](/pl/docs/language/async-concurrency#mutex-rwlock).
:::

## `ListenerConfig` {#listenerconfig}

`ListenerConfig.default()` używa limitu 10 000 połączeń, domyślnych ustawień
połączenia HTTP/1, 30-sekundowego okresu karencji opróżniania oraz limitu
100 na adres IP. `max_connections()` odczytuje skonfigurowany limit połączeń.

Na obiekcie `WeftApp` metoda `with_max_connections(n)` ustawia ten limit, a
`with_connection_config(cfg)` wybiera ustawienia dla pojedynczego połączenia.
Każdy konstruktor zachowuje drugie ustawienie. `listener_config()` zapożycza
wynikową konfigurację nasłuchu. Na `ListenerConfig` metody `with_drain_grace_ms`,
`with_reuseport` oraz `with_per_ip_max` konfigurują łagodne zamykanie,
współdzielenie portu i limity na partnera.

## `ConnectionRunner` — wymienna strategia dla pojedynczego połączenia {#connectionrunner-pluggable-per-connection-strategy}

```verum
public type ConnectionRunner is protocol {
    /// Doprowadź jedno zaakceptowane połączenie do końca. Jest właścicielem strumienia.
    async fn run(&self, stream: TcpStream, peer: SocketAddr);

    /// Odrzuć połączenie z powodu wyczerpania budżetu na poziomie nasłuchu.
    /// Wywoływane synchronicznie wewnątrz pętli accept; działa w zadaniu accept,
    /// a nie w zadaniu nowo uruchomionym.
    async fn refuse_overloaded(&self, stream: TcpStream);
};
```

Implementujący decydują o tym:

- czy opakować gniazdo w TLS albo inny transport,
- w jakim protokole rozmawiać (HTTP/1.1, HTTP/2 przez ALPN, WebSocket),
- co odpowiedzieć klientowi odrzuconemu z powodu przeciążenia.

Biblioteka standardowa dostarcza dwie implementacje HTTP/1.1:

- `PlainHttp1Runner<H>` — otwarty HTTP/1.1, odrzuca przeciążenie za pomocą
  minimalnego `503 Service Unavailable`.
- `TlsHttp1Runner<H>` — opakowuje strumień w TLS przed HTTP/1.1, po cichu
  porzuca gniazda przy przeciążeniu (nie może mówić otwartym tekstem).

Dodatkowo `Http2cRunner` służy do uaktualnienia do otwartego HTTP/2.

### `PlainHttp1Runner<H>` {#plainhttp1runner}

```verum
public type PlainHttp1Runner<H> is {
    app: Shared<H>,
    token: CancellationToken,
    draining: Shared<AtomicBool>,
    connection_cfg: ConnectionConfig,
};

implement<H: Handler + Send + Sync + 'static> PlainHttp1Runner<H> {
    public fn new(
        app: Shared<H>,
        token: CancellationToken,
        draining: Shared<AtomicBool>,
        connection_cfg: ConnectionConfig,
    ) -> PlainHttp1Runner<H>;
}
```

`run` wywołuje `serve_http1` z `core.net.weft.connection`.
`refuse_overloaded` zapisuje stałą odpowiedź 503, po czym porzuca gniazdo.

## `accept_loop` — współdzielony rdzeń dla każdego wariantu serwera Weft {#acceptloop-shared-core-for-every-weft-server-variant}

```verum
public async fn accept_loop<R: ConnectionRunner + Clone + Send + Sync + 'static>(
    listener: TcpListener,
    config: ListenerConfig,
    token: CancellationToken,
    draining: Shared<AtomicBool>,
    runner: R,
) -> Result<(), Text>;
```

Generyczna względem wykonawcy — polimorfizm o zerowym koszcie przez
monomorfizację, bez opakowanych obiektów protokołu na gorącej ścieżce. Pętla:

1. Sprawdza token anulowania; przerywa, jeśli anulowano.
2. Sprawdza flagę `draining`; przerywa, jeśli zażądano opróżniania.
3. Wywołuje `listener.accept_cancellable(&token)`. Przy błędzie innym niż
   anulowanie (`EMFILE` itp.) zasypia na 10 ms przed ponowieniem.
4. Po sukcesie pętla accept wyszukuje partnera na własnej mapie i pozyskuje
   slot dla danego partnera, a następnie globalny slot połączenia. Odrzucone
   połączenie trafia do `runner.refuse_overloaded`.
5. Zadanie połączenia otrzymuje swój bilet oraz wykonawcę współdzielącego
   procedurę obsługi. Porzucenie biletu zwalnia liczniki. Mapa partnerów
   pozostaje w pętli accept.

Po wyjściu z pętli następuje opróżnianie: oczekiwanie na zakończenie
aktywnych połączeń maksymalnie przez `drain_grace_ms` (oparte na odpytywaniu
co 50 ms).

## `Server<H>` — serwer HTTP/1.1 na zwykłym TCP {#server-plain-tcp-http-1-1-server}

```verum
public type Server<H> is {
    listener: TcpListener,
    app: Shared<H>,
    config: ListenerConfig,
    token: CancellationToken,
    draining: Shared<AtomicBool>,
};

implement<H: Handler + Send + Sync + 'static> Server<H> {
    /// Powiąż nasłuch TCP i opakuj go podaną procedurą obsługi.
    /// Uwzględnia config.reuseport.
    public fn bind(addr: Text, app: H, config: ListenerConfig)
        -> Result<Server<H>, Text>

    public fn local_addr(&self) -> Result<SocketAddr, Text>
    public fn shutdown_token(&self) -> CancellationToken
    public fn drain_handle(&self) -> Shared<AtomicBool>

    /// Łagodne opróżnianie: przestań akceptować nowe połączenia i zasygnalizuj
    /// połączeniom keep-alive, aby przy następnej odpowiedzi dodały `Connection: close`.
    public fn begin_drain(&self)

    /// Pełne zamknięcie: opróżnianie oraz anulowanie tokena. Działające procedury
    /// obsługi zauważą anulowanie w kolejnym punkcie await.
    public fn shutdown(&self)

    /// Działaj do momentu wyzwolenia tokena lub opróżnienia nasłuchu.
    public async fn serve(self) -> Result<(), Text>
}
```

## Połączenia WebSocket {#websocket-connections}

`WsServer.bind(addr, handler, listener_cfg, ws_cfg)` przejmuje na własność
jedną procedurę obsługi. Każde zaakceptowane połączenie przekazuje własną
sesję `WsSession` do metody `on_connect` tej procedury obsługi. Licznik
przechowywany w procedurze obsługi obserwuje zatem każdą sesję obsłużoną
przez ten serwer. Typ procedury obsługi musi implementować `WsHandler`,
`Send` i `Sync` oraz spełniać `'static`. Może przechowywać stan, który nie
ma implementacji `Clone`.

## Dwufazowe zamykanie {#two-phase-shutdown}

Etap 1 — `begin_drain()`:

- Flaga `draining` przełącza się na `true`.
- Pętla accept sprawdza flagę na początku każdej iteracji i przerywa działanie.
- Istniejące połączenia keep-alive wykrywają flagę przy następnym komunikacie
  HTTP/1.1 i stawiają nagłówek `Connection: close` na odpowiedzi, dzięki czemu
  klient rozłącza się czysto po jeszcze jednej wymianie żądanie–odpowiedź.

Etap 2 — `shutdown()`:

- Wywołuje `begin_drain()`.
- Anuluje token anulowania.
- Już uruchomione procedury obsługi zauważają anulowanie w kolejnym punkcie
  `.await`, propagowane przez drzewo anulowań żłobka połączenia.
- Po upływie `drain_grace_ms` oczekiwania wszelkie wciąż działające zadania
  są porzucane (ich żłobek rejestruje i loguje metrykę `nursery.leaked_tasks`).

Te dwie fazy dają operatorom wybór: miękkie opróżnianie (brak nowych połączeń,
dokończenie bieżących) albo twarde zatrzymanie (anulowanie wszystkiego z
okresem karencji).

## Przekazywanie blue/green z `SO_REUSEPORT` {#soreuseport-blue-green-handoff}

Gdy `reuseport: true`, powiązanie przechodzi przez `bind_reuseport`, pozwalając
wielu procesom na powiązanie tego samego portu. Wzorzec:

1. Nowy proces startuje z `reuseport: true`. Zarówno stary, jak i nowy proces
   akceptują jednocześnie.
2. Nowy proces ogłasza gotowość, stary proces rozpoczyna opróżnianie.
3. Po opróżnieniu wszystkich aktywnych połączeń stary proces kończy działanie.
4. Nowy proces jest teraz jedynym właścicielem portu.

Zero utraconych połączeń, brak luki w nasłuchu.

Dla QUIC / UDP analogiczny wzorzec używa routera eBPF po identyfikatorze
połączenia, aby istniejące połączenia QUIC nadal trafiały do starego procesu,
podczas gdy nowe kierowane są do nowego procesu. Ta obsługa routingu eBPF po
identyfikatorze połączenia dla QUIC nie jest jeszcze zaimplementowana.

## Propagacja anulowania {#cancellation-propagation}

Czas życia połączenia jest ograniczony przez:

- token anulowania na poziomie nasłuchu (`shutdown()`),
- `idle_timeout` dla pojedynczego połączenia wymuszany przez własny żłobek
  połączenia,
- `TimeoutLayer.ms(N)` dla pojedynczego żądania,
- błędy na poziomie protokołu (RST, GOAWAY).

Token nasłuchu jest klonowany do każdego uruchomionego zadania połączenia.
Gdy token na poziomie nasłuchu zostanie anulowany, każde dostępne połączenie
zauważa to przy swoim kolejnym `.await` — `read_cancellable`, `write_cancellable`,
odbiory z kanałów, oczekiwania na timery — wszystkie sprawdzają ten token.
Są to docelowe granice propagacji; pełna poprawność natywnego zamykania i
sprzątania pozostaje objęta powyższymi ograniczeniami pokrycia.

## Znane ograniczenia {#known-limitations}

- Ukierunkowane testy kontrolne atomowe oraz HTTP w interpreterze nie dowodzą pełnej poprawności natywnego serwowania ani zamykania (zob. ostrzeżenie powyżej).
- Akceptacja wielokrotna `io_uring`, zarejestrowane bufory stałe oraz wysyłanie zero-copy wymagają dodatkowych instrukcji wbudowanych jądra na Linuksie.
- Routing eBPF po identyfikatorze połączenia na potrzeby bezprzerwowych restartów blue/green UDP/QUIC nie jest zaimplementowany.

## Powiązana dokumentacja {#related-documentation}

- [Service / Layer / ServiceBuilder](./service)
- [Connection — potok HTTP/1.1](./connection)
- [WeftApp](./overview)
