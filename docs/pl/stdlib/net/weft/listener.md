---
sidebar_position: 5
title: "Listener — pętla accept, dwufazowe zamykanie, SO_REUSEPORT"
description: "Nasłuch TCP ze współdzieloną pętlą accept, protokołem ConnectionRunner dla wariantów zwykłego HTTP/1.1 i TLS, łagodnym opróżnianiem oraz twardym zatrzymaniem, izolacją zadań dla pojedynczego połączenia oraz egzekwowaniem budżetu współbieżności."
status: partial
status_detail: "core-tests/net/weft/listener przechodzi w interpreterze, obejmując budowniczych ListenerConfig, zwalnianie RAII przy porzuceniu ConnectionLimiter oraz limity PerIpLimiter; pełna natywna obsługa gniazd i łagodne zamykanie wymagają osobnej walidacji."
locale: "pl"
canonicalId: "stdlib/net/weft/listener"
canonicalSha256: "3fe75b77d41f3cd1"
slug: "/pl/docs/stdlib/net/weft/listener"
---

# `core.net.weft.listener` {#core-net-weft-listener}

Nasłuch (listener) jest właścicielem cyklu życia powiązania i akceptacji
(`bind` / `accept`). Zachowanie dla pojedynczego połączenia można wymieniać
poprzez protokół `ConnectionRunner`, dzięki czemu jedna i ta sama pętla accept
obsługuje warianty zwykłego TCP (`Server<H>.serve()`), terminacji TLS
(`Server<H>.serve_tls(tls)` przez `TlsHttp1Runner<H>`) oraz otwartego HTTP/2
z uprzednią wiedzą (`Server<H>.serve_h2c(limits)` przez `Http2cRunner<H>`)
bez duplikowania kodu.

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
| `ListenerConfig` | Konfiguracja pętli accept i opróżniania | `default()` ustawia maks. 10 000 połączeń, 30 s karencji opróżniania, limit 100 na IP; konstruktory `with_drain_grace_ms`, `with_reuseport`, `with_per_ip_max`, `with_io_uring_strategy`. |
| `ConnectionRunner` | Wymienny protokół dla połączenia | `run(&self, stream, peer)` obsługuje zaakceptowane połączenia; `refuse_overloaded(&self, stream)` odrzuca połączenia po wyczerpaniu budżetów. |
| `PlainHttp1Runner<H>` / `TlsHttp1Runner<H>` / `Http2cRunner<H>` | Wbudowani wykonawcy protokołów | Zwykły HTTP/1.1 (uruchamia zadanie zapisujące `503` z limitem 1 s przy przeciążeniu), HTTP/1.1 z terminacją TLS oraz szkielet otwartego h2c z uprzednią wiedzą (obecnie zwraca `501 Not Implemented`). |
| `ConnectionLimiter` / `affine ConnectionTicket` / `PerIpLimiter` | Prymitywy budżetu współbieżności | Globalne i przypisane do adresu IP liczniki aktywnych połączeń ze zwalnianiem RAII przy porzuceniu. |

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

Na obiekcie `WeftApp` metody `with_max_connections(n)`,
`with_connection_config(cfg)` oraz `with_listener_config(cfg)` konfigurują
budżety połączeń i ustawienia dla pojedynczego połączenia (`listener_config()`
zapożycza wynikową konfigurację). Na `ListenerConfig` metody
`with_drain_grace_ms`, `with_reuseport`, `with_per_ip_max` oraz
`with_io_uring_strategy` konfigurują łagodne zamykanie, współdzielenie portu,
limity na partnera i wybór strategii accept w systemie Linux.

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

Dodatkowo `Http2cRunner<H>` obsługuje połączenia otwartego HTTP/2 z uprzednią
wiedzą (odczytuje bezpośrednio 24-bajtową preambułę klienta HTTP/2; obecnie
stanowi szkielet odpowiadający `501 Not Implemented` bez przekazywania do
`app`).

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

`PlainHttp1Runner<H>` implementuje `ConnectionRunner`, `Clone` oraz (dla
`H: Send + Sync`) `Send` i `Sync`. `run` wywołuje `serve_http1` z
`core.net.weft.connection`. `refuse_overloaded` uruchamia odłączone zadanie
z limitem czasu 1000 ms, aby zapisać stałą odpowiedź `503 Service Unavailable`
bez blokowania nowych akceptacji.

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

    /// Obsługuj zwykły HTTP/1.1 do momentu wyzwolenia tokena lub opróżnienia nasłuchu.
    public async fn serve(self) -> Result<(), Text>

    /// Obsługuj HTTP/1.1 z terminacją TLS przy użyciu `TlsHttp1Runner<H>`.
    public async fn serve_tls(self, tls: TlsConfig) -> Result<(), Text>

    /// Obsługuj otwarty HTTP/2 z uprzednią wiedzą przy użyciu `Http2cRunner<H>`.
    public async fn serve_h2c(self, limits: Http2Limits) -> Result<(), Text>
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
- Już działające zadania połączeń zauważają anulowanie w swoim kolejnym punkcie
  `.await` świadomym anulowania za pośrednictwem sklonowanego tokena nasłuchu.
- Po odpytywaniu trwającym maksymalnie `drain_grace_ms` (w odstępach co 50 ms)
  `accept_loop` zwraca `Result.Ok(())`, nawet jeśli odłączone zadania połączeń
  jeszcze się nie zakończyły.

Te dwie fazy dają operatorom wybór: miękkie opróżnianie (brak nowych połączeń,
dokończenie bieżących) albo twarde zatrzymanie (anulowanie wszystkiego z
okresem karencji).

## Przekazywanie blue/green z `SO_REUSEPORT` {#soreuseport-blue-green-handoff}

Po skonfigurowaniu za pomocą `.with_reuseport(true)` (`ListenerConfig.reuseport`
jest prywatne) `ListenerConfig.bind_listener` wykonuje powiązanie przez
`TcpListener.bind_reuseport`, pozwalając wielu procesom na powiązanie tego
samego portu. Wzorzec:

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
- `ConnectionConfig.idle_deadline_ms` dla pojedynczego połączenia wymuszany
  przez `read_until` wewnątrz `serve_http1`,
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
