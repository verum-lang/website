---
sidebar_position: 5
title: "Слушатель (Listener) — цикл accept, двухфазное завершение, SO_REUSEPORT"
description: "TCP-слушатель с общим циклом accept, протоколом ConnectionRunner для обычного HTTP/1.1 и вариантов с TLS, плавным дренированием и жёсткой остановкой, изоляцией задач на каждое соединение и контролем бюджета конкурентности."
status: partial
status_detail: "core-tests/net/weft/listener проходит в интерпретаторе, покрывая строители ListenerConfig, RAII-освобождение при удалении в ConnectionLimiter и лимиты PerIpLimiter; полноценное нативное обслуживание сокетов и плавное завершение работы требуют отдельной валидации."
locale: "ru"
canonicalId: "stdlib/net/weft/listener"
canonicalSha256: "3fe75b77d41f3cd1"
slug: "/ru/docs/stdlib/net/weft/listener"
---

# `core.net.weft.listener` {#core-net-weft-listener}

Слушатель отвечает за жизненный цикл bind / accept. Поведение для каждого соединения
подключается через протокол `ConnectionRunner`, поэтому
один и тот же цикл accept обслуживает варианты с обычным TCP (`Server<H>.serve()`),
терминацией TLS (`Server<H>.serve_tls(tls)` через `TlsHttp1Runner<H>`) и
HTTP/2 в открытом виде с предварительным знанием (`Server<H>.serve_h2c(limits)` через
`Http2cRunner<H>`) без дублирования кода.

Исходный код: `core/net/weft/listener.vr`.

## Быстрый старт {#quick-start}

Настройте `ListenerConfig` со временем плавного дренирования, `SO_REUSEPORT` и лимитом конкурентности на один IP:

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

## Сводка API {#api-summary}

| Символ | Роль | Ключевое поведение |
|---|---|---|
| `ListenerConfig` | Конфигурация цикла accept и дренирования | `default()` задаёт максимум 10 000 соединений, льготный период дренирования 30 с и лимит 100 на один IP; строители `with_drain_grace_ms`, `with_reuseport`, `with_per_ip_max`, `with_io_uring_strategy`. |
| `ConnectionRunner` | Подключаемый протокол обработки соединения | `run(&self, stream, peer)` ведёт принятые соединения; `refuse_overloaded(&self, stream)` отклоняет соединения при исчерпании бюджета. |
| `PlainHttp1Runner<H>` / `TlsHttp1Runner<H>` / `Http2cRunner<H>` | Встроенные исполнители протоколов | Обычный HTTP/1.1 (при перегрузке запускает задачу записи `503` с ограничением 1 с), HTTP/1.1 с терминацией TLS и заготовка h2c с предварительным знанием (в настоящее время возвращает `501 Not Implemented`). |
| `ConnectionLimiter` / `affine ConnectionTicket` / `PerIpLimiter` | Примитивы бюджета конкурентности | Глобальные и по-IP счётчики активных соединений с освобождением по RAII при удалении. |

:::caution{title="Покрытие слушателя и завершения работы"}

Сфокусированные проверки в интерпретаторе и нативном бэкенде сохраняют записанные значения через
`Shared<AtomicBool>` и `Shared<AtomicInt>`. Эти атомарные проверки не
подтверждают полный жизненный цикл слушателя, отмены или завершения работы.

HTTP-проверки интерпретатора охватывают бинарные ответы, дедлайны заголовков и
отмену до чтения. Время жизни гарда мьютекса остаётся неполным, а
нативное распространение отмены и сквозное обслуживание соединений требуют отдельной
валидации. Рассматривайте приведённые ниже API как контракты с учётом этих ограничений; см.
[покрытие асинхронных бэкендов](/ru/docs/stdlib/async#backend-coverage) и
[время жизни гарда](/ru/docs/language/async-concurrency#mutex-rwlock).
:::

## `ListenerConfig` {#listenerconfig}

`ListenerConfig.default()` использует лимит в 10 000 соединений, настройки HTTP/1-соединения
по умолчанию, льготный период дренирования 30 секунд и лимит на один IP, равный
100. `max_connections()` читает настроенный лимит соединений.

На `WeftApp` методы `with_max_connections(n)`, `with_connection_config(cfg)` и
`with_listener_config(cfg)` настраивают бюджеты соединений и параметры для
каждого соединения (`listener_config()` заимствует итоговую конфигурацию). На
`ListenerConfig` методы `with_drain_grace_ms`, `with_reuseport`, `with_per_ip_max`
и `with_io_uring_strategy` настраивают плавное завершение работы, разделение порта,
ограничения на одного пира и выбор стратегии accept в Linux.

## `ConnectionRunner` — подключаемая стратегия обработки соединения {#connectionrunner-pluggable-per-connection-strategy}

```verum
public type ConnectionRunner is protocol {
    /// Довести одно принятое соединение до завершения. Владеет потоком.
    async fn run(&self, stream: TcpStream, peer: SocketAddr);

    /// Отклонить соединение из-за исчерпания бюджета уровня слушателя.
    /// Вызывается синхронно внутри цикла accept; выполняется на задаче accept,
    /// а не на порождённой задаче.
    async fn refuse_overloaded(&self, stream: TcpStream);
};
```

Реализаторы решают:

- оборачивать ли сокет в TLS или иной транспорт,
- по какому протоколу работать (HTTP/1.1, HTTP/2 через ALPN, WebSocket),
- что отвечать клиенту, отклонённому из-за перегрузки.

В стандартной библиотеке поставляются два реализатора HTTP/1.1:

- `PlainHttp1Runner<H>` — незашифрованный HTTP/1.1, отклоняет при перегрузке
  минимальным ответом `503 Service Unavailable`.
- `TlsHttp1Runner<H>` — оборачивает поток в TLS перед HTTP/1.1,
  молча закрывает сокеты при перегрузке (не может отвечать открытым текстом).

А также `Http2cRunner<H>` для соединений HTTP/2 в открытом виде с предварительным знанием (напрямую
читает 24-байтную клиентскую преамбулу HTTP/2; в настоящее время является заготовкой, отвечающей `501
Not Implemented` без диспетчеризации в `app`).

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

`PlainHttp1Runner<H>` реализует `ConnectionRunner`, `Clone` и (для
`H: Send + Sync`) `Send` и `Sync`. `run` вызывает `serve_http1` из
`core.net.weft.connection`. `refuse_overloaded` порождает отсоединённую задачу с
тайм-аутом 1 000 мс для записи фиксированного ответа `503 Service Unavailable` без
задержки приёма новых соединений.

## `accept_loop` — общее ядро для всех вариантов сервера Weft {#acceptloop-shared-core-for-every-weft-server-variant}

```verum
public async fn accept_loop<R: ConnectionRunner + Clone + Send + Sync + 'static>(
    listener: TcpListener,
    config: ListenerConfig,
    token: CancellationToken,
    draining: Shared<AtomicBool>,
    runner: R,
) -> Result<(), Text>;
```

Обобщён по исполнителю — полиморфизм с нулевыми накладными расходами за счёт
мономорфизации, без упакованных объектов протокола на горячем пути. Цикл:

1. Проверяет токен отмены; прерывается при отмене.
2. Проверяет флаг `draining`; прерывается, если запрошено дренирование.
3. Вызывает `listener.accept_cancellable(&token)`. При ошибке, отличной от
   отмены (`EMFILE` и т.п.), ждёт 10 мс перед повторной попыткой.
4. При успехе цикл accept ищет пира в собственной таблице и
   получает слот на пира, а затем глобальный слот соединения. Отклонённое
   соединение передаётся в `runner.refuse_overloaded`.
5. Задача соединения получает свой билет и исполнитель, разделяющий
   обработчик. Уничтожение билета освобождает счётчики. Таблица пиров
   остаётся в цикле accept.

После выхода из цикла выполняется дренирование: ожидание завершения активных соединений
в течение до `drain_grace_ms` (на основе опроса с тиком 50 мс).

## `Server<H>` — сервер HTTP/1.1 поверх обычного TCP {#server-plain-tcp-http-1-1-server}

```verum
public type Server<H> is {
    listener: TcpListener,
    app: Shared<H>,
    config: ListenerConfig,
    token: CancellationToken,
    draining: Shared<AtomicBool>,
};

implement<H: Handler + Send + Sync + 'static> Server<H> {
    /// Привязать TCP-слушатель и обернуть его заданным обработчиком.
    /// Учитывает config.reuseport.
    public fn bind(addr: Text, app: H, config: ListenerConfig)
        -> Result<Server<H>, Text>

    public fn local_addr(&self) -> Result<SocketAddr, Text>
    public fn shutdown_token(&self) -> CancellationToken
    public fn drain_handle(&self) -> Shared<AtomicBool>

    /// Плавное дренирование: прекратить приём новых соединений и дать сигнал
    /// соединениям keep-alive проставить `Connection: close` на следующем ответе.
    public fn begin_drain(&self)

    /// Полное завершение работы: дренирование плюс отмена токена. Работающие обработчики
    /// увидят отмену в следующей точке await.
    public fn shutdown(&self)

    /// Работать по обычному HTTP/1.1 до срабатывания токена или завершения дренирования слушателя.
    public async fn serve(self) -> Result<(), Text>

    /// Работать по HTTP/1.1 с терминацией TLS, используя `TlsHttp1Runner<H>`.
    public async fn serve_tls(self, tls: TlsConfig) -> Result<(), Text>

    /// Работать по HTTP/2 в открытом виде с предварительным знанием, используя `Http2cRunner<H>`.
    public async fn serve_h2c(self, limits: Http2Limits) -> Result<(), Text>
}
```

## Соединения WebSocket {#websocket-connections}

`WsServer.bind(addr, handler, listener_cfg, ws_cfg)` принимает во владение один
обработчик. Каждое принятое соединение передаёт собственную `WsSession` в метод
`on_connect` этого обработчика. Следовательно, счётчик, хранящийся в обработчике,
наблюдает за каждой сессией, обслуженной этим сервером. Тип обработчика должен реализовывать
`WsHandler`, `Send` и `Sync`, а также удовлетворять `'static`. Он может хранить состояние,
для которого не реализован `Clone`.

## Двухфазное завершение работы {#two-phase-shutdown}

Этап 1 — `begin_drain()`:

- Флаг `draining` переключается в `true`.
- Цикл accept проверяет этот флаг в начале каждой итерации и выходит из цикла.
- Существующие соединения keep-alive обнаруживают флаг при следующем
  HTTP/1.1-сообщении и добавляют `Connection: close` в ответ,
  чтобы клиент корректно отключился после ещё одного цикла запрос-ответ.

Этап 2 — `shutdown()`:

- Вызывает `begin_drain()`.
- Отменяет токен отмены.
- Уже выполняющиеся задачи соединений обнаруживают отмену в следующей
  поддерживающей отмену точке `.await` через клонированный токен слушателя.
- После опроса в течение до `drain_grace_ms` (с интервалами по 50 мс) `accept_loop`
  возвращает `Result.Ok(())`, даже если отсоединённые задачи соединений ещё не завершились.

Две фазы дают операторам выбор: мягкое дренирование (не принимать новые
соединения, завершить текущие) или жёсткая остановка (отменить всё
с льготным периодом).

## Бесшовное переключение `SO_REUSEPORT` (blue/green) {#soreuseport-blue-green-handoff}

При настройке с `.with_reuseport(true)` (поле `ListenerConfig.reuseport` является
приватным) `ListenerConfig.bind_listener` выполняет привязку через `TcpListener.bind_reuseport`,
что позволяет нескольким процессам привязываться к одному и тому же порту. Шаблон работы:

1. Новый процесс запускается с `reuseport: true`. И старый, и новый
   процессы принимают соединения одновременно.
2. Новый процесс сообщает о готовности, старый процесс начинает дренирование.
3. После того как старый процесс дренирует все текущие соединения, он завершается.
4. Новый процесс полностью владеет портом.

Ноль потерянных соединений, без разрыва в работе слушателя.

Для QUIC / UDP аналогичный шаблон использует маршрутизатор по идентификатору соединения eBPF,
чтобы существующие QUIC-соединения продолжали попадать на старый
процесс, а новые направлялись на новый. Эта поддержка маршрутизации
по идентификатору соединения eBPF для QUIC пока не реализована.

## Распространение отмены {#cancellation-propagation}

Время жизни соединения ограничено:

- токеном отмены уровня слушателя (`shutdown()`),
- тайм-аутом бездействия на соединение `ConnectionConfig.idle_deadline_ms`, контролируемым вызовом `read_until` внутри `serve_http1`,
- по-запросным `TimeoutLayer.ms(N)`,
- ошибками уровня протокола (RST, GOAWAY).

Токен слушателя клонируется в каждую порождённую задачу соединения.
Когда токен уровня слушателя отменяется, каждое активное
соединение видит это на следующем `.await` — `read_cancellable`,
`write_cancellable`, чтение из каналов, ожидания таймеров — все проверяют
токен. Таковы проектные границы распространения отмены; полная нативная
корректность завершения работы и очистки по-прежнему подчиняется приведённым выше ограничениям покрытия.

## Известные ограничения {#known-limitations}

- Сфокусированные атомарные и HTTP-проверки в интерпретаторе не подтверждают полную нативную корректность обслуживания или завершения работы (см. предупреждение выше).
- `io_uring` multi-shot accept, зарегистрированные фиксированные буферы и отправка с нулевым копированием требуют дополнительных интринсиков ядра на Linux.
- Маршрутизация по идентификатору соединения eBPF для бесшовных перезапусков blue/green поверх UDP/QUIC без потерь не реализована.

## Связанная документация {#related-documentation}

- [Service / Layer / ServiceBuilder](./service)
- [Соединение — конвейер HTTP/1.1](./connection)
- [WeftApp](./overview)
