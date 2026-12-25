---
sidebar_position: 2
title: Service / Layer / ServiceBuilder
description: Consulte a prontidão de um serviço Weft, despache uma requisição com uma permissão (permit) e componha camadas com empréstimo.
locale: "pt-br"
canonicalId: "stdlib/net/weft/service"
canonicalSha256: "b74fd39e15df6c38"
slug: "/pt-br/docs/stdlib/net/weft/service"
---

# `core.net.weft.service` {#core-net-weft-service}

Um `Service<Req, Resp>` trata requisições do tipo `Req` e retorna `Result<Resp, Self.Error>`. Implementadores fornecem `poll_ready` e `call`. O código da aplicação pode usar `ready` e `Permit.dispatch` para aguardar capacidade antes de cada chamada.

## Aguardar prontidão e despachar {#wait-for-readiness-and-dispatch}

| Resultado de `poll_ready` | O que `ready` faz |
| --- | --- |
| `Poll.Pending` | Aguarda o `waker` e consulta o serviço novamente. |
| `Poll.Ready(Result.Ok(()))` | Retorna uma permissão (`permit`) para uma requisição. |
| `Poll.Ready(Result.Err(error))` | Retorna esse erro e conclui o futuro. |

Um serviço que retorna `Poll.Pending` agenda um despertar (*wake*) quando outra sondagem puder avançar. Este exemplo agenda uma nova tentativa imediata em sua primeira sondagem. Um serviço apoiado por fila pode reter o `waker` até que haja espaço disponível.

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

`Permit` e `PollReadyFuture` são tipos `affine`, e `dispatch` consome sua permissão. Conclua o uso dessa permissão antes de solicitar outra ao mesmo serviço. O compilador rejeita um segundo despacho por meio de uma permissão já movida. Chamadores também devem preservar o acesso exclusivo entre expressões `await` separadas. Sondar novamente um futuro de prontidão já concluído gera pânico.

## Envolver um serviço com uma camada {#wrap-a-service-with-a-layer}

`ServiceBuilder.new(inner)` assume a posse do valor interno. Seu método `layer` recebe `self` e um argumento de camada do tipo `&L`, onde `L: Layer<S>`. Ele chama `layer.wrap(inner)` e retorna um `ServiceBuilder<L.Wrapped>`. Cada chamada sucessiva envolve o resultado anterior. `build()` retorna o valor final.

Uma camada pode retornar uma referência para seu próprio estado. O chamador deve manter essa camada viva enquanto o resultado estiver em uso.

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

`Identity.new()` fornece uma camada cujo `wrap` retorna o valor interno inalterado.

## Definir um prazo limite de requisição {#set-a-request-deadline}

Use `TimeoutLayer.ms(limit)`, `TimeoutLayer.secs(seconds)` ou `TimeoutLayer.new(duration)` de `core.net.weft.timeout` com um `Handler`. Passe a camada por referência para `ServiceBuilder.layer` e chame `build()` para obter o `TimeoutHandler` (que envolve o handler interno em `Shared<H>`). Cada requisição recebe um novo prazo limite. Um orçamento não positivo retorna `WeftError.Timeout` antes do despacho. Uma duração positiva é arredondada para cima até o próximo milissegundo inteiro quando necessário.

Uma resposta bem-sucedida do handler preserva seu status e corpo. Um handler que retorna `WeftError.BadRequest` preserva sua mensagem porque `IntoResponse.into_route_result` de `WeftError` mantém erros do framework como `Result.Err`. Um erro personalizado usa sua implementação de `IntoResponse`, portanto uma resposta com status 422 preserva esse status. Uma requisição expirada retorna `WeftError.Timeout`, que mapeia para HTTP 504.

O interpretador aguarda a tarefa da requisição e suas filhas terminarem. Pontos de suspensão podem interromper um handler pendente. Código bloqueante, ou um handler que captura a interrupção, pode estender a espera. O rebaixamento (*lowering*) nativo da tarefa genérica de requisição não está disponível.

## Documentação relacionada {#related-documentation}

- Tratamento de requisições e extratores do Weft. [Handler](./handler)
- Correspondência de rotas e despacho. [Roteador](./router)
