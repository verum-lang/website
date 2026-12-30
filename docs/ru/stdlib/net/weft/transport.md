---
sidebar_position: 9
title: "Транспорт — двунаправленный байтовый протокол"
description: "WeftTransport — абстрактный двунаправленный байтовый протокол поверх List<Byte> с чтением, поддерживающим отмену, фазовыми дедлайнами и конкретной реализацией для TcpStream."
status: partial
status_detail: "core-tests/net/weft/transport проходит в интерпретаторе, покрывая read_deadline, граничную семантику read_deadline_elapsed и форматирование WeftReadError; ввод-вывод WeftTransport по реальным сокетам и паритет нативного AOT требуют отдельной валидации."
locale: "ru"
canonicalId: "stdlib/net/weft/transport"
canonicalSha256: "ef30631607e4ed63"
slug: "/ru/docs/stdlib/net/weft/transport"
---

# `core.net.weft.transport` {#core-net-weft-transport}

Связующий уровень, позволяющий конвейеру соединений HTTP/1.1 единообразно работать
поверх обычного TCP, TCP с обёрткой TLS и других двунаправленных байтовых транспортов.

Исходный код: `core/net/weft/transport.vr`.

## Быстрый старт {#quick-start}

Вычислите опциональный фазовый дедлайн с помощью `read_deadline` и проверьте, истёк ли он относительно `Instant.now()`:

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

## `WeftTransport` — двунаправленный байтовый протокол {#wefttransport-the-byte-duplex-protocol}

```verum
public type WeftTransport is protocol {
    /// Адрес пира для логирования, трассировки и списков доступа.
    fn peer_addr(&self) -> Result<SocketAddr, IoError>;

    /// Выполнить одну неблокирующую попытку чтения. Возврат Pending оставляет
    /// `buf` неизменным и запрашивает повторный опрос, чтобы отмена и дедлайны
    /// оставались наблюдаемыми между попытками.
    fn poll_transport_read(&mut self, cx: &mut Context, buf: &mut List<Byte>) -> Poll<Result<Int, IoError>>;

    /// Отменяемое чтение. Внешний Result — канал отмены;
    /// внутренний Result — обычный результат чтения. Конвейер соединений
    /// использует его, чтобы токен завершения слушателя мог
    /// достичь активных операций чтения за ограниченное время.
    async fn read_cancellable(
        &mut self,
        buf: &mut List<Byte>,
        token: &CancellationToken,
    ) -> Result<Result<Int, IoError>, CancellationError>;

    /// Выполнить одну попытку записи и вернуть число принятых байтов.
    async fn write_async(&mut self, buf: &List<Byte>) -> Result<Int, IoError>;

    /// Принять владение кадром и вернуть успех после записи всех байтов.
    async fn write_frame(&mut self, bytes: List<Byte>) -> Result<(), IoError>;

    /// Полузакрыть направление записи. Допускается пустая операция (no-op) для
    /// транспортов без осмысленного shutdown (vsock loopback, in-memory моки).
    async fn shutdown_write(&mut self) -> Result<(), IoError>;
};
```

Реализации **обязаны** учитывать отмену в `read_cancellable` — именно это
позволяет токену завершения слушателя добираться до активных операций чтения
за ограниченное время.

`write_async` и `write_frame` **могут** игнорировать отмену — начатую запись
ответа следует завершить. Фаза жёсткой остановки корректного завершения работы
служит предохранительным клапаном для зависших операций записи.

## Фазовые дедлайны и `WeftReadFuture` {#phase-deadlines-and-weftreadfuture}

Наряду с `WeftTransport`, модуль `core.net.weft.transport` предоставляет явные
примитивы опроса с поддержкой дедлайнов и отмены:

```verum
// Реализует `Display` и `Debug`.
public type WeftReadError is
    | Io(IoError)
    | Cancelled(CancellationError)
    | TimedOut;

public fn read_deadline(ms: Int) -> Maybe<Instant>;
public fn read_deadline_elapsed(deadline: Maybe<Instant>, now: Instant) -> Bool;

// Все четыре поля приватны; конструируйте через `read_until(...)`.
// Реализует `Future<Output = Result<Int, WeftReadError>>`.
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

`read_deadline(ms)` преобразует положительный бюджет в миллисекундах в
абсолютный монотонный `Instant` (`0` и отрицательные значения возвращают
`Maybe.None`, отключая бюджет). Конструирование `WeftReadFuture` через
`read_until` не выполняет ввода-вывода. При каждом `poll` оно сначала проверяет
`token.throw_if_cancelled()`, затем `read_deadline_elapsed(deadline, Instant.now())`,
и только после этого вызывает `poll_transport_read` — таким образом, отмена
имеет приоритет, если совпадает по времени с готовностью или истечением дедлайна.
`transport_read_cancellable` адаптирует `read_until` с `Maybe.None` к вложенной
форме `Result<Result<Int, IoError>, CancellationError>`.

## Реализация для `TcpStream` {#blanket-impl-for-tcpstream}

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

Выделение протокола отдельно от `core.net.tcp` позволяет `TcpStream`
принимать `WeftTransport` через конкретную реализацию, одновременно давая
адаптерам TLS и пользовательским транспортам единую точку привязки.

## Прочие реализации {#other-implementors}

| Тип | Модуль | Примечания |
|---|---|---|
| `TcpStream` | `core.net.tcp` | Конкретная реализация в `core.net.weft.transport`. |
| `TlsTransport` | `core.net.weft.tls` | Предоставляет установленный `TlsStream` обработчикам HTTP и WebSocket. |
| Пользовательские / тестовые транспорты | Код пользователя или тестов | Любой тип, реализующий `WeftTransport` (например, канал в памяти для тестов), работает с `serve_http1` и `WsSession`. |

Реализации `WeftTransport` для сокетов домена Unix (`UnixStream`), vsock и
двунаправленных потоков QUIC в `core.net.weft` не включены.

## Типизированные байтовые буферы {#byte-typed-buffers}

`WeftTransport` передаёт `List<Byte>` сквозным образом через
`poll_transport_read`, `read_cancellable`, `write_async` и `write_frame`,
напрямую совпадая с `AsyncRead` и `AsyncWrite` без побайтовых преобразований
на каждом `.await`.

## Контракт отмены {#cancellation-contract}

В `read_cancellable` внешний `Result<_, CancellationError>` переносит факт
отмены: при срабатывании токена `WeftReadFuture.poll` возвращает
`Poll.Ready(Result.Err(WeftReadError.Cancelled(reason)))`, а
`transport_read_cancellable` отображает это в `Result.Err(reason)`. Внутренний `Result<Int, IoError>` переносит
обычный результат чтения: число прочитанных байтов или ошибку ввода-вывода,
где `0` означает EOF / чистое закрытие.

Между ожидающими опросами `WeftReadFuture` пробуждает `Waker` вызывающей
стороны, чтобы отмена и фазовые дедлайны оставались наблюдаемыми при
кооперативном опросе даже при отсутствии события готовности транспорта;
такой кооперативный повторный опрос не является пробуждением припаркованного
реактора и не гарантирует определённую задержку пробуждения.

`write_async` и `write_frame` не предоставляют внешний канал отмены — после
того как среда выполнения передала буфер ядру, отзывать его небезопасно
из-за гонки. Когда запись необходимо прервать при жёстком завершении работы,
слушатель вызывает `shutdown_write` для полузакрытия сокета, чтобы
последующие записи завершились ошибкой и задача соединения могла выйти.

## Известные ограничения {#known-limitations}

- Встроенные адаптеры `WeftTransport` для сокетов домена Unix, vsock и двунаправленных потоков QUIC в `core.net.weft` не включены.
- При проверке дедлайнов и отмены между ожидающими чтениями `WeftReadFuture` опирается на кооперативный повторный опрос, а не на пробуждение припаркованного реактора.

## Связанная документация {#related-documentation}

- [Соединение — конвейер HTTP/1.1](./connection)
- [TLS](../tls/)
- [Слушатель](./listener)
