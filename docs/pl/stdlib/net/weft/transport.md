---
sidebar_position: 9
title: "Transport — protokół dupleksu bajtowego"
description: "WeftTransport — abstrakcyjny protokół dupleksu bajtowego nad List<Byte> z odczytami świadomymi anulowania, terminami fazowymi oraz konkretną implementacją TcpStream."
status: partial
status_detail: "core-tests/net/weft/transport przechodzi w interpreterze, obejmując read_deadline, semantykę brzegową read_deadline_elapsed oraz formatowanie WeftReadError; operacje we/wy WeftTransport na rzeczywistych gniazdach oraz parytet natywnego AOT wymagają osobnej walidacji."
locale: "pl"
canonicalId: "stdlib/net/weft/transport"
canonicalSha256: "ef30631607e4ed63"
slug: "/pl/docs/stdlib/net/weft/transport"
---

# `core.net.weft.transport` {#core-net-weft-transport}

Warstwa pośrednicząca pozwalająca potokowi połączeń HTTP/1.1 działać jednolicie
nad zwykłym TCP, TCP opakowanym w TLS oraz innymi nośnikami dupleksu bajtowego.

Źródło: `core/net/weft/transport.vr`.

## Szybki start {#quick-start}

Oblicz opcjonalny termin fazy za pomocą `read_deadline` i sprawdź względem `Instant.now()`, czy już upłynął:

```verum
mount core.net.weft.transport.{read_deadline, read_deadline_elapsed};
mount core.time.instant.{Instant};

fn main() {
    let no_deadline = read_deadline(0);
    assert(no_deadline.is_none());
    let deadline = read_deadline(5_000);
    assert(deadline.is_some());
    assert(!read_deadline_elapsed(deadline, Instant.now()));
    print("weft transport deadline ok\n");
}
```

## `WeftTransport` — protokół dupleksu bajtowego {#wefttransport-the-byte-duplex-protocol}

```verum
public type WeftTransport is protocol {
    /// Adres drugiej strony do logowania, śledzenia i list dostępu.
    fn peer_addr(&self) -> Result<SocketAddr, IoError>;

    /// Wykonuje jedną nieblokującą próbę odczytu. Pending pozostawia `buf`
    /// bez zmian i żąda kolejnego odpytania, aby anulowanie i terminy
    /// pozostawały obserwowalne pomiędzy próbami.
    fn poll_transport_read(&mut self, cx: &mut Context, buf: &mut List<Byte>) -> Poll<Result<Int, IoError>>;

    /// Odczyt świadomy anulowania. Zewnętrzny Result to kanał anulowania;
    /// wewnętrzny Result to normalny wynik odczytu. Potok połączenia
    /// napędza tę metodę, aby token zatrzymania (shutdown) nasłuchiwacza
    /// mógł dotrzeć do dostępnych odczytów w ograniczonym czasie.
    async fn read_cancellable(
        &mut self,
        buf: &mut List<Byte>,
        token: &CancellationToken,
    ) -> Result<Result<Int, IoError>, CancellationError>;

    /// Wykonuje jedną próbę zapisu i zgłasza liczbę zaakceptowanych bajtów.
    async fn write_async(&mut self, buf: &List<Byte>) -> Result<Int, IoError>;

    /// Przejmuje własność ramki i zwraca sukces po zapisaniu wszystkich bajtów.
    async fn write_frame(&mut self, bytes: List<Byte>) -> Result<(), IoError>;

    /// Półzamknięcie kierunku zapisu. Dozwolona operacja pusta (no-op) dla transportów
    /// bez sensownego zamknięcia (pętla zwrotna vsock, mocki w pamięci).
    async fn shutdown_write(&mut self) -> Result<(), IoError>;
};
```

Implementacje **muszą** być świadome anulowania w `read_cancellable` —
dzięki temu token zatrzymania nasłuchiwacza dociera do dostępnych odczytów
w ograniczonym czasie.

`write_async` i `write_frame` **mogą** ignorować anulowanie — odpowiedzi powinny
dokończyć zapis po jego rozpoczęciu. Faza twardego zatrzymania łagodnego
zamykania stanowi zawór bezpieczeństwa dla zablokowanych zapisów.

## Terminy fazowe i `WeftReadFuture` {#phase-deadlines-and-weftreadfuture}

Obok `WeftTransport`, `core.net.weft.transport` dostarcza jawne prymitywy
odpytywania świadome terminów i anulowania:

```verum
// Implementuje `Display` oraz `Debug`.
public type WeftReadError is
    | Io(IoError)
    | Cancelled(CancellationError)
    | TimedOut;

public fn read_deadline(ms: Int) -> Maybe<Instant>;
public fn read_deadline_elapsed(deadline: Maybe<Instant>, now: Instant) -> Bool;

// Wszystkie cztery pola są prywatne; konstruuj przez `read_until(...)`.
// Implementuje `Future<Output = Result<Int, WeftReadError>>`.
public type WeftReadFuture<T: WeftTransport> is {
    stream: &mut T,
    buf: &mut List<Byte>,
    token: &CancellationToken,
    deadline: Maybe<Instant>,
};

public fn read_until<T: WeftTransport>(
    stream: &mut T,
    buf: &mut List<Byte>,
    token: &CancellationToken,
    deadline: Maybe<Instant>,
) -> WeftReadFuture<T>;

public async fn transport_read_cancellable<T: WeftTransport>(
    stream: &mut T,
    buf: &mut List<Byte>,
    token: &CancellationToken,
) -> Result<Result<Int, IoError>, CancellationError>;
```

`read_deadline(ms)` konwertuje dodatni budżet milisekund na bezwzględny
monotoniczny `Instant` (`0` lub wartości ujemne zwracają `Maybe.None`,
wyłączając budżet). Konstrukcja `WeftReadFuture` przez `read_until` nie
wykonuje żadnego we/wy. Przy każdym `poll` sprawdza najpierw
`token.throw_if_cancelled()`, następnie
`read_deadline_elapsed(deadline, Instant.now())`, a dopiero potem wywołuje
`poll_transport_read` — dzięki czemu anulowanie ma pierwszeństwo, jeśli
zbiega się z gotowością lub upływem terminu. `transport_read_cancellable`
adaptuje `read_until` z `Maybe.None` do zagnieżdżonego kształtu
`Result<Result<Int, IoError>, CancellationError>`.

## Implementacja dla `TcpStream` {#blanket-impl-for-tcpstream}

```verum
mount core.net.tcp.{TcpStream, Shutdown};

implement WeftTransport for TcpStream {
    fn peer_addr(&self) -> Result<SocketAddr, IoError> {
        self.peer_addr()
    }

    fn poll_transport_read(&mut self, cx: &mut Context, buf: &mut List<Byte>) -> Poll<Result<Int, IoError>> {
        self.poll_read(cx, buf)
    }

    async fn read_cancellable(
        &mut self,
        buf: &mut List<Byte>,
        token: &CancellationToken,
    ) -> Result<Result<Int, IoError>, CancellationError> {
        transport_read_cancellable(self, buf, token).await
    }

    async fn write_async(&mut self, buf: &List<Byte>) -> Result<Int, IoError> {
        self.write_async(buf).await
    }

    async fn write_frame(&mut self, bytes: List<Byte>) -> Result<(), IoError> {
        self.write_all_bytes(bytes.as_slice()).await
    }

    async fn shutdown_write(&mut self) -> Result<(), IoError> {
        self.shutdown(Shutdown.Write)
    }
}
```

Zdefiniowanie protokołu oddzielnie od `core.net.tcp` pozwala `TcpStream` przyjąć
`WeftTransport` poprzez konkretną implementację, dając jednocześnie adapterom TLS
i własnym transportom pojedynczy punkt wiązania.

## Inne implementacje {#other-implementors}

| Typ | Moduł | Uwagi |
|---|---|---|
| `TcpStream` | `core.net.tcp` | Konkretna implementacja w `core.net.weft.transport`. |
| `TlsTransport` | `core.net.weft.tls` | Udostępnia nawiązany `TlsStream` modułom uruchamiającym HTTP i WebSocket. |
| Własne transporty / mocki | Kod użytkownika lub testowy | Dowolny typ implementujący `WeftTransport` (taki jak potok w pamięci do testów) działa z `serve_http1` i `WsSession`. |

Implementacje `WeftTransport` dla gniazd domeny Unixa (`UnixStream`), vsock
oraz dwukierunkowych strumieni QUIC nie są uwzględnione w `core.net.weft`.

## Bufory typowane bajtowo {#byte-typed-buffers}

`WeftTransport` przekazuje `List<Byte>` od końca do końca poprzez
`poll_transport_read`, `read_cancellable`, `write_async` oraz `write_frame`,
bezpośrednio dopasowując się do `AsyncRead` i `AsyncWrite` bez jakiejkolwiek
konwersji elementów przy każdym `.await`.

## Kontrakt anulowania {#cancellation-contract}

W `read_cancellable` zewnętrzny `Result<_, CancellationError>` przenosi
anulowanie: gdy token zostanie wyzwolony, `WeftReadFuture.poll` zwraca
`Poll.Ready(Result.Err(WeftReadError.Cancelled(reason)))`, a
`transport_read_cancellable` mapuje to na `Result.Err(reason)`. Wewnętrzny `Result<Int, IoError>` przenosi normalny
wynik odczytu: odczytane bajty lub błąd we/wy, gdzie `0` oznacza EOF / czyste
zamknięcie.

Pomiędzy oczekującymi odpytywaniami `WeftReadFuture` budzi `Waker` wywołującego,
aby anulowanie i terminy fazowe pozostawały obserwowalne w odpytywaniu
kooperatywnym nawet wtedy, gdy zdarzenie gotowości transportu nie nadejdzie;
to kooperatywne ponowne odpytywanie nie jest wybudzeniem zaparkowanego
reaktora i nie gwarantuje konkretnego opóźnienia wybudzenia.

`write_async` i `write_frame` nie wystawiają zewnętrznego kanału anulowania —
gdy środowisko uruchomieniowe przekaże bufor do jądra systemu, wycofanie go
prowadzi do wyścigu. Gdy zapis musi zostać przerwany podczas twardego
zatrzymania, nasłuchiwacz wywołuje `shutdown_write`, aby półzamknąć gniazdo,
dzięki czemu kolejne zapisy kończą się błędem, a zadanie połączenia może się
zakończyć.

## Znane ograniczenia {#known-limitations}

- Wbudowane adaptery `WeftTransport` dla gniazd domeny Unixa, vsock oraz dwukierunkowych strumieni QUIC nie są uwzględnione w `core.net.weft`.
- `WeftReadFuture` polega na kooperatywnym ponownym odpytywaniu zamiast wybudzeń zaparkowanego reaktora podczas sprawdzania terminów i anulowania pomiędzy oczekującymi odczytami.

## Powiązana dokumentacja {#related-documentation}

- [Połączenie — potok HTTP/1.1](./connection)
- [TLS](../tls/)
- [Nasłuchiwacz](./listener)
