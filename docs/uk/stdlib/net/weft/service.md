---
sidebar_position: 2
title: "Service / Layer / ServiceBuilder"
description: "Опитуйте сервіс Weft на готовність, передавайте запит за допомогою дозволу (permit) та компонуйте шари з запозиченням."
locale: "uk"
canonicalId: "stdlib/net/weft/service"
canonicalSha256: "b74fd39e15df6c38"
slug: "/uk/docs/stdlib/net/weft/service"
---

# `core.net.weft.service` {#core-net-weft-service}

`Service<Req, Resp>` обробляє запити типу `Req` і повертає `Result<Resp, Self.Error>`. Реалізатори надають `poll_ready` та `call`. Прикладний код може використовувати `ready` і `Permit.dispatch`, щоб очікувати доступної ємності перед кожним викликом.

## Очікування готовності та диспетчеризація {#wait-for-readiness-and-dispatch}

| Результат `poll_ready` | Дія `ready` |
| --- | --- |
| `Poll.Pending` | Очікує пробудження через waker і знову опитує сервіс. |
| `Poll.Ready(Result.Ok(()))` | Повертає дозвіл (permit) на один запит. |
| `Poll.Ready(Result.Err(error))` | Повертає цю помилку та завершує футуру. |

Сервіс, що повертає `Poll.Pending`, планує пробудження на момент, коли наступне опитування зможе просунутися. Наведений приклад планує негайний повтор під час першого опитування. Сервіс на основі черги може утримувати waker, доки не звільниться місце.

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

`Permit` і `PollReadyFuture` є афінними (`affine`) типами, і `dispatch` споживає свій дозвіл. Завершіть використання цього дозволу, перш ніж запитувати інший у того самого сервісу. Компілятор відхиляє повторну диспетчеризацію через переміщений дозвіл. Викликачі також мають зберігати ексклюзивний доступ між окремими виразами `await`. Повторне опитування вже завершеної футури готовності викликає паніку.

## Обгортання сервісу шаром {#wrap-a-service-with-a-layer}

`ServiceBuilder.new(inner)` бере володіння внутрішнім значенням. Його метод `layer` приймає `self` та аргумент шару типу `&L`, де `L: Layer<S>`. Він викликає `layer.wrap(inner)` і повертає `ServiceBuilder<L.Wrapped>`. Кожен наступний виклик обгортає попередній результат. `build()` повертає підсумкове значення.

Шар може повертати посилання на власний стан. Викликач має утримувати цей шар живим доти, доки результат перебуває у використанні.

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

`Identity.new()` надає шар, чий метод `wrap` повертає внутрішнє значення без змін.

## Встановлення дедлайну запиту {#set-a-request-deadline}

Використовуйте `TimeoutLayer.ms(limit)`, `TimeoutLayer.secs(seconds)` або `TimeoutLayer.new(duration)` з `core.net.weft.timeout` разом із `Handler`. Передайте шар за посиланням до `ServiceBuilder.layer` і викличте `build()`, щоб отримати `TimeoutHandler` (який обгортає внутрішній обробник у `Shared<H>`). Кожен запит отримує свіжий дедлайн. Недодатний бюджет повертає `WeftError.Timeout` ще до диспетчеризації. Додатна тривалість за потреби округлюється вгору до найближчої цілої мілісекунди.

Успішна відповідь обробника зберігає свій статус і тіло. Обробник, що повертає `WeftError.BadRequest`, зберігає своє повідомлення, оскільки реалізація `IntoResponse.into_route_result` для `WeftError` зберігає помилки фреймворку як `Result.Err`. Користувацька помилка використовує свою реалізацію `IntoResponse`, тому відповідь зі статусом 422 зберігає цей статус. Прострочений запит повертає `WeftError.Timeout`, що відображається в HTTP 504.

Інтерпретатор очікує завершення завдання запиту та його дочірніх завдань. Точки призупинення можуть перервати очікувальний обробник. Блокувальний код або обробник, що перехоплює переривання, може подовжити очікування. Нативне зниження (lowering) узагальненого завдання запиту наразі недоступне.

## Пов'язана документація {#related-documentation}

- Обробка запитів та екстрактори Weft. [Обробник](./handler)
- Зіставлення маршрутів і диспетчеризація. [Маршрутизатор](./router)
