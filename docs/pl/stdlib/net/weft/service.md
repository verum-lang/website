---
sidebar_position: 2
title: Service / Layer / ServiceBuilder
description: Odpytywanie usługi Weft o gotowość, rozsyłanie żądania z pozwoleniem oraz komponowanie warstw zapożyczających.
locale: "pl"
canonicalId: "stdlib/net/weft/service"
canonicalSha256: "b74fd39e15df6c38"
slug: "/pl/docs/stdlib/net/weft/service"
---

# `core.net.weft.service` {#core-net-weft-service}

`Service<Req, Resp>` obsługuje żądania typu `Req` i zwraca `Result<Resp, Self.Error>`. Implementujący dostarczają `poll_ready` oraz `call`. Kod aplikacji może używać `ready` i `Permit.dispatch`, aby poczekać na wolną przepustowość przed każdym wywołaniem.

## Oczekiwanie na gotowość i rozsyłanie {#wait-for-readiness-and-dispatch}

| Wynik `poll_ready` | Działanie `ready` |
| --- | --- |
| `Poll.Pending` | Czeka na wybudzenie (waker) i ponownie odpytuje usługę. |
| `Poll.Ready(Result.Ok(()))` | Zwraca pozwolenie (permit) na jedno żądanie. |
| `Poll.Ready(Result.Err(error))` | Zwraca ten błąd i kończy future. |

Usługa zwracająca `Poll.Pending` planuje wybudzenie, gdy kolejne odpytanie będzie mogło poczynić postęp. Ten przykład planuje natychmiastowe ponowienie przy pierwszym odpytaniu. Usługa oparta na kolejce może przechować wybudzacz (waker), dopóki nie zwolni się miejsce.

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

`Permit` oraz `PollReadyFuture` są typami afinicznymi (`affine`), a `dispatch` konsumuje swoje pozwolenie. Należy zakończyć korzystanie z tego pozwolenia przed zażądaniem kolejnego z tej samej usługi. Kompilator odrzuca ponowne rozesłanie przez przeniesione pozwolenie. Wywołujący muszą również zachować wyłączny dostęp pomiędzy oddzielnymi wyrażeniami `await`. Ponowne odpytanie zakończonego future gotowości powoduje panikę.

## Opakowanie usługi warstwą {#wrap-a-service-with-a-layer}

`ServiceBuilder.new(inner)` przejmuje własność wewnętrznej wartości. Jego metoda `layer` przyjmuje `self` oraz argument warstwy typu `&L`, gdzie `L: Layer<S>`. Wywołuje `layer.wrap(inner)` i zwraca `ServiceBuilder<L.Wrapped>`. Każde kolejne wywołanie opakowuje poprzedni wynik. `build()` zwraca wartość końcową.

Warstwa może zwrócić referencję do własnego stanu. Wywołujący musi utrzymywać tę warstwę przy życiu tak długo, jak używany jest wynik.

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

`Identity.new()` dostarcza warstwę, której `wrap` zwraca wartość wewnętrzną bez zmian.

## Ustawianie terminu (deadline) żądania {#set-a-request-deadline}

Użyj `TimeoutLayer.ms(limit)`, `TimeoutLayer.secs(seconds)` lub `TimeoutLayer.new(duration)` z `core.net.weft.timeout` wraz z `Handler`. Przekaż warstwę przez referencję do `ServiceBuilder.layer` i wywołaj `build()`, aby uzyskać `TimeoutHandler` (który opakowuje wewnętrzny handler w `Shared<H>`). Każde żądanie otrzymuje świeży termin. Niedodatni budżet zwraca `WeftError.Timeout` przed rozesłaniem. Dodatni czas trwania jest w razie potrzeby zaokrąglany w górę do pełnej milisekundy.

Pomyślna odpowiedź handlera zachowuje swój status i treść. Handler zwracający `WeftError.BadRequest` zachowuje swój komunikat, ponieważ implementacja `IntoResponse.into_route_result` typu `WeftError` zachowuje błędy frameworka jako `Result.Err`. Własny błąd używa swojej implementacji `IntoResponse`, więc odpowiedź ze statusem 422 zachowuje ten status. Wygasłe żądanie zwraca `WeftError.Timeout`, co mapuje się na HTTP 504.

Interpreter czeka na zakończenie zadania żądania oraz jego zadań potomnych. Punkty zawieszenia mogą przerwać oczekujący handler. Kod blokujący lub handler przechwytujący przerwanie może wydłużyć czas oczekiwania. Natywne obniżanie (lowering) generycznego zadania żądania nie jest dostępne.

## Powiązana dokumentacja {#related-documentation}

- Obsługa żądań i ekstraktory w Weft. [Handler](./handler)
- Dopasowywanie tras i rozsyłanie. [Router](./router)
