---
sidebar_position: 9
title: "Транспорт — двунаправленный байтовый протокол"
description: "WeftTransport — абстрактный двунаправленный байтовый транспорт с чтением, поддерживающим отмену, сплошной реализацией для TcpStream и основой для обычного TCP, TLS, UDS, vsock и будущих двунаправленных потоков QUIC."
locale: "ru"
canonicalId: "stdlib/net/weft/transport"
canonicalSha256: "42134df461ee5f7d"
slug: "/ru/docs/stdlib/net/weft/transport"
---

# `core.net.weft.transport` {#core-net-weft-transport}

Связующий уровень, позволяющий конвейеру соединений HTTP/1.1 единообразно работать
поверх обычного TCP, TCP с обёрткой TLS, сокетов домена Unix и (в перспективе)
двунаправленных потоков QUIC.

Исходный код: `core/net/weft/transport.vr`.

## `WeftTransport` — двунаправленный байтовый протокол {#wefttransport-the-byte-duplex-protocol}

```verum
public type WeftTransport is protocol {
    /// Адрес пира для логирования, трассировки и списков доступа.
    fn peer_addr(&self) -> Result<SocketAddr, IoError>;

    /// Выполнить одну неблокирующую попытку чтения. Возврат `Pending` должен
    /// оставить `buf` неизменным и запросить повторный опрос, чтобы отмена и
    /// дедлайны оставались наблюдаемыми между попытками.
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

    /// Запись — может быть частичной; конвейер соединений повторяет попытки,
    /// пока `buf` не будет полностью записан.
    async fn write_async(&mut self, buf: &List<Byte>) -> Result<Int, IoError>;

    /// Принять владение фреймом и вернуть успех после записи всех байтов.
    async fn write_frame(&mut self, bytes: List<Byte>) -> Result<(), IoError>;

    /// Полузакрытие направления записи. Для транспортов без осмысленного
    /// закрытия (loopback vsock, заглушки в памяти) допускается пустая операция.
    async fn shutdown_write(&mut self) -> Result<(), IoError>;
};
```

Реализаторы **должны** учитывать отмену в `read_cancellable` —
именно это позволяет токену завершения слушателя достигать активных
операций чтения за ограниченное время.

`write_async` **может** игнорировать отмену — начатую запись ответа всегда
следует доводить до конца. Фаза жёсткой остановки плавного
завершения работы служит предохранителем для зависших записей.

## Сплошная реализация для `TcpStream` {#blanket-impl-for-tcpstream}

```verum
mount core.net.tcp.{TcpStream, Shutdown};

implement WeftTransport for TcpStream {
    fn peer_addr(&self) -> Result<SocketAddr, IoError> {
        TcpStream.peer_addr(self)
    }

    async fn read_cancellable(
        &mut self,
        buf: &mut List<Byte>,
        token: &CancellationToken,
    ) -> Result<Result<Int, IoError>, CancellationError> {
        TcpStream.read_cancellable(self, buf, token).await
    }

    async fn write_async(&mut self, buf: &List<Byte>) -> Result<Int, IoError> {
        TcpStream.write_async(self, buf).await
    }

    async fn shutdown_write(&mut self) -> Result<(), IoError> {
        TcpStream.shutdown(self, Shutdown.Write)
    }
}
```

`TcpStream` уже предоставляет ожидаемые здесь методы — раздельное
определение протокола позволяет добавить сплошную реализацию, не затрагивая
нижележащий модуль TCP, и даёт единую точку привязки для
адаптеров TLS, UDS, vsock и двунаправленных потоков QUIC.

## Другие реализаторы {#other-implementors}

| Тип | Модуль | Примечания |
|---|---|---|
| `TcpStream` | `core.net.tcp` | Сплошная реализация, этот файл. |
| `TlsTransport` | `core.net.weft.tls` | Предоставляет установленный `TlsStream` исполнителю HTTP. |
| `UnixStream` | `core.net.unix` | UDS — сплошная реализация в модуле unix. |
| `VsockStream` | (планируется) | vsock для граничных сценариев ВМ–хост. |
| `QuicBidiStream` | (планируется) | Один двунаправленный поток QUIC в качестве транспорта. |
| `MemPipe` | тестирование | Транспорт в памяти для модульных тестов. |

## Почему буферы `List<Int>`? {#why-list-buffers}

Существующий уровень сокетов стандартной библиотеки передаёт байты через `List<Int>`
(см. `core.net.tcp`). Транспортный протокол сохраняет эту форму,
чтобы избежать масштабной переработки всей стандартной библиотеки. Будущий переход на
`List<Byte>` (оптимизация 5-го этапа) изменит только этот файл, не
затрагивая конвейер соединений.

## Контракт отмены {#cancellation-contract}

Внешний `Result<_, CancellationError>` является каналом отмены:
когда токен отменяется, `read_cancellable` возвращает
`Err(CancellationError.Cancelled)` вместо бесконечной
блокировки. Среда выполнения регистрирует обработчик отмены, который
прерывает активный системный вызов ядра `recv`.

Внутренний `Result<Int, IoError>` — обычный результат чтения: число прочитанных
байтов или ошибка ввода-вывода. `0` означает EOF / корректное закрытие.

`write_async` не имеет внешнего канала отмены — после того как
среда выполнения передала буфер ядру, его отзыв порождает гонки и
не оправдывает усложнения. Если запись необходимо прервать,
слушатель вызывает `shutdown_write`, чтобы полузакрыть сокет; следующая
запись завершится ошибкой, и задача соединения сможет завершиться.

## Статус {#status}

- **Реализация**: завершена (протокол и сплошная реализация для `TcpStream`).
- **Соответствие**: неявно проверяется каждым набором тестов, использующим транспорт.
- **Этап**: 1-й закрыт; реализации для UDS и vsock запланированы на 4-й этап.

## Связанная документация {#related-documentation}

- [Соединение — конвейер HTTP/1.1](./connection)
- [TLS](../tls/)
- [Слушатель (Listener)](./listener)
