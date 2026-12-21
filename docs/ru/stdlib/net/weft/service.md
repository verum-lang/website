---
sidebar_position: 2
title: "Service / Layer / ServiceBuilder"
description: "Опрос сервиса Weft на готовность, отправка запроса с разрешением и композиция слоёв с заимствованием."
locale: "ru"
canonicalId: "stdlib/net/weft/service"
canonicalSha256: "b74fd39e15df6c38"
slug: "/ru/docs/stdlib/net/weft/service"
---

# `core.net.weft.service` {#core-net-weft-service}

`Service<Req, Resp>` обрабатывает запросы типа `Req` и возвращает `Result<Resp, Self.Error>`. Реализаторы предоставляют методы `poll_ready` и `call`. Прикладной код может использовать `ready` и `Permit.dispatch` для ожидания пропускной способности перед каждым вызовом.

## Ожидание готовности и отправка {#wait-for-readiness-and-dispatch}

| Результат `poll_ready` | Что делает `ready` |
| --- | --- |
| `Poll.Pending` | Ожидает пробуждения через waker и повторно опрашивает сервис. |
| `Poll.Ready(Result.Ok(()))` | Возвращает разрешение (permit) на один запрос. |
| `Poll.Ready(Result.Err(error))` | Возвращает эту ошибку и завершает футуру. |

Сервис, возвращающий `Poll.Pending`, организует пробуждение, когда следующий опрос сможет продвинуться вперёд. Этот пример планирует немедленную повторную попытку при первом опросе. Сервис на базе очереди может сохранять waker до освобождения места.

```verum
mount core.net.weft.service.{Service, Permit, ready};
mount core.async.poll.Poll;
mount core.async.waker.Context;

type Counter is { polls: Int, total: Int };

implement Service<Int, Int> for Counter {
    type Error = Int;

    fn poll_ready(&mut self, cx: &mut Context) -> Poll<Result<(), Int>> {
        self.polls = self.polls + 1;
        if self.polls == 1 {
            cx.waker().wake_by_ref();
            return Poll.Pending;
        }
        Poll.Ready(Result.Ok(()))
    }

    async fn call(&mut self, amount: Int) -> Result<Int, Int> {
        self.total = self.total + amount;
        Result.Ok(self.total)
    }
}

async fn add(counter: &mut Counter, amount: Int) -> Result<Int, Int> {
    let permit: Permit<Counter, Int, Int> = ready<Counter, Int, Int>(counter).await?;
    permit.dispatch(amount).await
}
```

`Permit` и `PollReadyFuture` — аффинные (`affine`) типы, и `dispatch` потребляет своё разрешение. Завершите использование этого разрешения, прежде чем запрашивать новое у того же сервиса. Компилятор отклоняет повторную отправку через перемещённое разрешение. Вызывающий код также должен сохранять исключительный доступ между отдельными выражениями `await`. Повторный опрос уже завершённой футуры готовности вызывает панику.

## Оборачивание сервиса слоем {#wrap-a-service-with-a-layer}

`ServiceBuilder.new(inner)` принимает во владение внутреннее значение. Его метод `layer` принимает `self` и аргумент слоя типа `&L`, где `L: Layer<S>`. Он вызывает `layer.wrap(inner)` и возвращает `ServiceBuilder<L.Wrapped>`. Каждый последующий вызов оборачивает предыдущий результат. `build()` возвращает итоговое значение.

Слой может возвращать ссылку на собственное состояние. Вызывающий код должен сохранять этот слой живым на всё время использования результата.

```verum
mount core.net.weft.service.{Layer, ServiceBuilder};

type Setting is { value: Int };

implement Layer<Int> for Setting {
    type Wrapped = &Int;
    fn wrap(&self, inner: Int) -> &Int { &self.value }
}

fn setting_value(layer: &Setting) -> &Int {
    let builder: ServiceBuilder<Int> = ServiceBuilder.new(7);
    builder.layer(layer).build()
}
```

`Identity.new()` предоставляет слой, чей метод `wrap` возвращает внутреннее значение без изменений.

## Установка дедлайна запроса {#set-a-request-deadline}

Используйте `TimeoutLayer.ms(limit)`, `TimeoutLayer.secs(seconds)` или `TimeoutLayer.new(duration)` из `core.net.weft.timeout` с `Handler`. Передайте слой по ссылке в `ServiceBuilder.layer` и вызовите `build()`, чтобы получить `TimeoutHandler` (он оборачивает внутренний обработчик в `Shared<H>`). Каждый запрос получает свежий дедлайн. Неположительный бюджет возвращает `WeftError.Timeout` ещё до диспетчеризации. Положительная длительность при необходимости округляется вверх до следующей целой миллисекунды.

Успешный ответ обработчика сохраняет свой статус и тело. Обработчик, возвращающий `WeftError.BadRequest`, сохраняет своё сообщение, поскольку реализация `IntoResponse.into_route_result` для `WeftError` сохраняет ошибки фреймворка в виде `Result.Err`. Пользовательская ошибка использует свою реализацию `IntoResponse`, поэтому ответ со статусом 422 сохраняет этот статус. Истёкший запрос возвращает `WeftError.Timeout`, который отображается в HTTP 504.

Интерпретатор ожидает завершения задачи запроса и её дочерних задач. Точки приостановки могут прервать ожидающий обработчик. Блокирующий код или обработчик, перехватывающий прерывание, может продлить ожидание. Нативное понижение (lowering) обобщённой задачи запроса недоступно.

## Связанная документация {#related-documentation}

- Обработка запросов и экстракторы Weft. [Handler](./handler)
- Сопоставление маршрутов и диспетчеризация. [Router](./router)
