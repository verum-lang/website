---
sidebar_position: 9
title: "Transport — дуплексний байтовий протокол"
description: "WeftTransport — абстрактний дуплексний байтовий протокол поверх List<Byte> із читанням із підтримкою скасування, дедлайнами фаз та конкретною реалізацією для TcpStream."
status: partial
status_detail: "core-tests/net/weft/transport проходить в інтерпретаторі, охоплюючи read_deadline, граничну семантику read_deadline_elapsed і форматування WeftReadError; ввід-вивід WeftTransport через реальні сокети та паритет нативного AOT потребують окремої валідації."
locale: "uk"
canonicalId: "stdlib/net/weft/transport"
canonicalSha256: "ef30631607e4ed63"
slug: "/uk/docs/stdlib/net/weft/transport"
---

# `core.net.weft.transport` {#core-net-weft-transport}

Зв’язувальний шар, що дає конвеєру з’єднання HTTP/1.1 змогу однаково працювати
поверх звичайного TCP, TCP з обгорткою TLS та інших дуплексних байтових носіїв.

Джерело: `core/net/weft/transport.vr`.

## Швидкий старт {#quick-start}

Обчисліть необов’язковий дедлайн фази за допомогою `read_deadline` і перевірте, чи сплив він відносно `Instant.now()`:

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

## `WeftTransport` — дуплексний байтовий протокол {#wefttransport-the-byte-duplex-protocol}

```verum
public type WeftTransport is protocol {
    /// Адреса віддаленої сторони для журналювання, трасування та списків доступу.
    fn peer_addr(&self) -> Result<SocketAddr, IoError>;

    /// Виконати одну неблокувальну спробу читання. Повернення Pending залишає
    /// `buf` незмінним і запитує повторне опитування, щоб скасування та дедлайни
    /// залишалися спостережуваними між спробами.
    fn poll_transport_read(&mut self, cx: &mut Context, buf: &mut List<Byte>) -> Poll<Result<Int, IoError>>;

    /// Читання з підтримкою скасування. Зовнішній Result є каналом скасування;
    /// внутрішній Result — звичайним результатом читання. Конвеєр з’єднання
    /// керує цим, щоб токен завершення роботи слухача міг досягти доступних
    /// читань за обмежений час.
    async fn read_cancellable(
        &mut self,
        buf: &mut List<Byte>,
        token: &CancellationToken,
    ) -> Result<Result<Int, IoError>, CancellationError>;

    /// Виконати одну спробу запису та повідомити кількість прийнятих байтів.
    async fn write_async(&mut self, buf: &List<Byte>) -> Result<Int, IoError>;

    /// Перебрати володіння кадром і повернути успіх, щойно кожен байт записано.
    async fn write_frame(&mut self, bytes: List<Byte>) -> Result<(), IoError>;

    /// Напівзакрити напрямок запису. Для транспортів без змістовного
    /// завершення роботи (петля vsock, імітації в пам’яті) дозволено порожню операцію.
    async fn shutdown_write(&mut self) -> Result<(), IoError>;
};
```

Реалізатори **повинні** враховувати скасування в `read_cancellable` —
саме це дає змогу токенові завершення роботи слухача досягти доступних
читань за обмежений час.

`write_async` і `write_frame` **можуть** ігнорувати скасування — відповіді
повинні дозаписатися після того, як запис уже почався. Фаза жорсткої
зупинки плавного завершення роботи є запобіжним клапаном для завислих
записів.

## Дедлайни фаз і `WeftReadFuture` {#phase-deadlines-and-weftreadfuture}

Поряд із `WeftTransport`, `core.net.weft.transport` надає явні примітиви
опитування з урахуванням дедлайнів і скасування:

```verum
// Реалізує `Display` і `Debug`.
public type WeftReadError is
    | Io(IoError)
    | Cancelled(CancellationError)
    | TimedOut;

public fn read_deadline(ms: Int) -> Maybe<Instant>;
public fn read_deadline_elapsed(deadline: Maybe<Instant>, now: Instant) -> Bool;

// Усі чотири поля приватні; створюйте через `read_until(...)`.
// Реалізує `Future<Output = Result<Int, WeftReadError>>`.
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

`read_deadline(ms)` перетворює додатний бюджет у мілісекундах на
абсолютний монотонний `Instant` (`0` або від’ємні значення повертають
`Maybe.None`, вимикаючи бюджет). Конструювання `WeftReadFuture` через
`read_until` не виконує вводу-виводу. На кожному `poll` воно спершу
перевіряє `token.throw_if_cancelled()`, потім
`read_deadline_elapsed(deadline, Instant.now())` і лише тоді викликає
`poll_transport_read` — тож скасування має пріоритет, якщо збігається з
готовністю або спливом дедлайну. `transport_read_cancellable` адаптує
`read_until` із `Maybe.None` до вкладеної форми
`Result<Result<Int, IoError>, CancellationError>`.

## Реалізація для `TcpStream` {#blanket-impl-for-tcpstream}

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

Відокремлене від `core.net.tcp` визначення протоколу дає `TcpStream` змогу
прийняти `WeftTransport` через конкретну реалізацію, надаючи адаптерам TLS
і користувацьким транспортам єдину точку прив’язки.

## Інші реалізатори {#other-implementors}

| Тип | Модуль | Примітки |
|---|---|---|
| `TcpStream` | `core.net.tcp` | Конкретна реалізація в `core.net.weft.transport`. |
| `TlsTransport` | `core.net.weft.tls` | Відкриває встановлений `TlsStream` для обробників HTTP та WebSocket. |
| Користувацькі / імітаційні транспорти | Код користувача або тестів | Будь-який тип, що реалізує `WeftTransport` (наприклад, канал у пам’яті для тестів), працює із `serve_http1` та `WsSession`. |

Реалізації `WeftTransport` для сокетів домену Unix (`UnixStream`), vsock і
двоспрямованих потоків QUIC не включені до `core.net.weft`.

## Буфери з типом байтів {#byte-typed-buffers}

`WeftTransport` передає `List<Byte>` наскрізно через `poll_transport_read`,
`read_cancellable`, `write_async` і `write_frame`, що безпосередньо
відповідає `AsyncRead` і `AsyncWrite` без перетворення елементів на
кожному `await`.

## Контракт скасування {#cancellation-contract}

У `read_cancellable` зовнішній `Result<_, CancellationError>` переносить
скасування: коли спрацьовує токен, `WeftReadFuture.poll` повертає
`Poll.Ready(Result.Err(WeftReadError.Cancelled(reason)))`, а
`transport_read_cancellable` відображає це на `Result.Err(reason)`. Внутрішній `Result<Int, IoError>`
переносить звичайний результат читання: кількість прочитаних байтів або
помилку вводу-виводу, де `0` означає EOF / чисте закриття.

Між очікувальними опитуваннями `WeftReadFuture` пробуджує `Waker`
викликача, щоб скасування та дедлайни фаз залишалися спостережуваними за
кооперативного опитування, навіть якщо подія готовності транспорту не
надійшла; таке кооперативне повторне опитування не є пробудженням
припаркованого реактора й не гарантує конкретної затримки пробудження.

`write_async` і `write_frame` не відкривають зовнішнього каналу
скасування — щойно середовище виконання передає буфер ядру, його
відкликання стає гонкою станів. Коли запис потрібно перервати під час
жорсткого завершення роботи, слухач викликає `shutdown_write` для
напівзакриття сокета, щоб подальші записи завершувалися помилкою і
завдання з’єднання могло вийти.

## Відомі обмеження {#known-limitations}

- Вбудовані адаптери `WeftTransport` для сокетів домену Unix, vsock і двоспрямованих потоків QUIC не включені до `core.net.weft`.
- `WeftReadFuture` покладається на кооперативне повторне опитування замість пробуджень припаркованого реактора під час перевірки дедлайнів і скасування між очікувальними читаннями.

## Пов’язана документація {#related-documentation}

- [З’єднання — конвеєр HTTP/1.1](./connection)
- [TLS](../tls/)
- [Слухач](./listener)
