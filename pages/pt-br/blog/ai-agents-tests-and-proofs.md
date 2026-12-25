---
id: "page:/pt-br/blog/ai-agents-tests-and-proofs"
slug: "/pt-br/blog/ai-agents-tests-and-proofs"
title: "Revisando um patch de IA que passa em todos os casos de entrada"
description: "Todas as oito asserções passam após uma edição de desvio. Quebre uma asserção em vez disso e a prova ainda passa. Reproduza ambos os resultados em Verum."
publishedAt: "2026-10-28"
authors: ["Equipe Verum"]
cover: { src: "/img/blog/ai-agents-tests-and-proofs.svg", width: 960, height: 540 }
tags: ["ai-agents", "testing", "contracts", "verification"]
locale: "pt-br"
canonicalId: "page:/blog/ai-agents-tests-and-proofs"
canonicalSha256: "07b16a8cf9907e44"
---

# Revisando um patch de IA que passa em todos os casos de entrada {#when-ai-agents-write-the-tests-a-green-build-is-not-enough}

[Blog de Engenharia Verum](/pt-br/blog) · 3 / 3 · *Publicado em 2026-10-28 · Equipe Verum*

Experimente este exercício de revisão com um agente de codificação. Pergunte se é seguro simplificar `if ready && requested` para `if requested`. O argumento óbvio a favor é que uma função auxiliar já verifica `ready` ao calcular o resultado, e os testes cobrem todas as combinações das três entradas booleanas.

No exemplo abaixo, o programa editado realmente passa em todas as oito asserções. O verificador identifica uma chamada que viola o contrato da função auxiliar para duas dessas entradas. Podemos reproduzir ambos os resultados e, em seguida, inverter o experimento quebrando apenas uma asserção.

## Uma tabela completa de valores de retorno {#the-feedback-loop-can-validate-its-own-misunderstanding}

Salve este [exemplo em Verum](https://github.com/verum-lang/verum/blob/main/crates/verum_source_proof/tests/fixtures/contracted_transition.vr) como `contracted_transition.vr`. O ponto de entrada exercita cada entrada de `publish` uma vez. A publicação aqui é apenas uma decisão booleana. Nenhuma mensagem sai do processo.

```verum
fn finish(ready: Bool, accepted: Bool) -> Bool
    requires ready
    ensures result == accepted
{
    ready && accepted
}

fn checked_finish(ready: Bool, accepted: Bool) -> Bool
    requires ready
    ensures result == accepted
{
    let permission = ready;
    finish(permission, accepted)
}

fn publish(ready: Bool, requested: Bool, accepted: Bool) -> Bool
    ensures result == (ready && requested && accepted)
{
    if ready && requested {
        checked_finish(ready, accepted)
    } else {
        false
    }
}

fn main() {
    assert(!publish(false, false, false));
    assert(!publish(false, false, true));
    assert(!publish(false, true, false));
    assert(!publish(false, true, true));
    assert(!publish(true, false, false));
    assert(!publish(true, false, true));
    assert(!publish(true, true, false));
    assert(publish(true, true, true));
    print("contracted-transition: all input cases passed");
}
```

Execute os três comandos separadamente para que uma falha em um deles não oculte o próximo resultado.

```sh
verum check contracted_transition.vr
verum run --interp contracted_transition.vr
verum verify contracted_transition.vr
```

O programa imprime `contracted-transition: all input cases passed`. O [relatório de verificação](/pt-br/docs/architecture/verification-pipeline) mostra três funções provadas e `main: no obligations`. Tenha essa última linha em mente.

## Remova uma guarda {#more-execution-is-not-necessarily-more-discrimination}

Faça apenas esta alteração em `publish` e repita todos os três comandos.

```diff
-    if ready && requested {
+    if requested {
```

`check` é bem-sucedido. O interpretador imprime exatamente a mesma mensagem. No relatório de verificação, `finish` e `checked_finish` ainda passam. A falha está em `publish`.

```text
Counterexample:
  ready = false
  requested = true

Violates: call to 'checked_finish' requires ready (precondition)
```

Por que `accepted` está ausente de um contraexemplo para uma função com três argumentos? Substitua os dois valores que o verificador nos fornece.

| `accepted` | Caminho original | Caminho editado | Ambos retornam |
|---|---|---|---|
| `false` | Pula a chamada | `checked_finish(false, false)` | `false` |
| `true` | Pula a chamada | `checked_finish(false, true)` | `false` |

Ambas as chamadas violam `requires ready` antes que o valor de `accepted` importe. Na execução pelo interpretador, avaliar `ready && accepted` em `finish` ainda produz `false`. É exatamente isso que a terceira e a quarta asserções esperam. Adicionar mais linhas a esta tabela não consegue distinguir os caminhos.

E se o agente remover `requires ready` de ambas as funções auxiliares? Isso altera o que cada chamador pode fazer. Também cria uma nova obrigação. Para `finish(false, true)`, o corpo resulta em `false`, enquanto `ensures result == accepted` exige `true`. Uma alteração no contrato precisa de sua própria revisão.

## Quebre o teste em vez disso {#the-evaluator-itself-can-be-wrong}

Restaure o desvio original. Altere apenas a última asserção em `main`.

```diff
-    assert(publish(true, true, true));
+    assert(!publish(true, true, true));
```

Desta vez, o interpretador para na asserção. O verificador ainda relata três funções provadas e `main: no obligations`. A asserção pede a resposta errada. Nenhum dos contratos nas três funções foi alterado.

Aqui estão os resultados lado a lado. Cada edição parte do arquivo original.

| Código-fonte | `check` | `run --interp` | `verify` |
|---|---|---|---|
| Original | Passa | Todas as oito passam | Três provadas |
| Remover `ready &&` | Passa | Todas as oito passam | Falha na pré-condição de chamada em `publish` |
| Inverter a asserção final | Passa | A asserção falha em `main` | Três provadas |

Essas duas pequenas edições testam o próprio procedimento de revisão. Se a sua automação aceitar qualquer uma delas, você consegue identificar qual observação ficou faltando.

## Inspecione as evidências de uma única declaração {#the-verum-workflow-we-want-to-make-ordinary}

Há uma segunda maneira de examinar a chamada. Ela precisa do `jq` e do [worker de reprodução nativa de código-fonte](/pt-br/docs/tooling/native-proof-replay) separado. Execute o bloco a seguir em um diretório separado para cada versão de `contracted_transition.vr` a fim de manter todos os três relatórios.

```sh
jq -Rs '{profile: "verum-source-finite/1", declaration: "publish", source: .}' \
  < contracted_transition.vr > request.json
verum-source-replay --worker < request.json > report.json
jq '{status, accepted: .native.accepted, cases: .implementation.input_cases,
     obligations: [.implementation.obligations[]? |
       [.owner.declaration, .kind, .callee.declaration]], diagnostic}' report.json
```

Para o arquivo original, o resultado é `verified` com `accepted` definido como `true`. A função selecionada possui oito casos de entrada. O relatório lista cinco obrigações. Três são entradas `function_contract`. As duas entradas `body_call` descrevem as chamadas de `publish` para `checked_finish` e de `checked_finish` para `finish`. Esses são dois pontos de chamada no código-fonte. As duas linhas em nossa tabela são entradas diferentes chegando ao mesmo ponto.

O desvio alterado produz `rejected`, `accepted` definido como `false` e o código de diagnóstico `type_mismatch`. A mensagem nomeia a obrigação `BodyCall` em `publish`. O código-fonte já havia passado em `verum check`. A incompatibilidade aqui surgiu enquanto o verificador nativo conferia uma prova.

O arquivo com a asserção invertida ainda produz `verified`. Observe `source.sha256` e `source.span.sha256` nos relatórios completos. O hash do arquivo mudou, enquanto o hash da declaração selecionada permaneceu o mesmo. `main` chama `publish`. Verificar `publish` e as funções auxiliares que ela alcança não verifica as expectativas do seu chamador.

## O que solicitar de um agente {#what-exists-and-what-remains-to-build}

Todos os três processos worker encerraram com código 0, incluindo o que rejeitou a prova. Mantenha a requisição e a resposta completa junto com o código-fonte exato, a identidade da ferramenta e o status de saída. Verifique a declaração selecionada e o veredito. Se um teste negativo tinha como objetivo expor uma chamada inválida, exija o diagnóstico correspondente a essa chamada. Sintaxe não suportada ou um limite de recursos deixa o experimento em aberto.

Para este patch, peça ao agente que mostre como a guarda estabelece `ready` no ponto de chamada. A guarda original faz isso. A substituição proposta não consegue. Qualquer uma das linhas acima é suficiente para explicar por que o patch deve ser recusado, mesmo que todos os valores de retorno coincidam.

[O exemplo da porta](/pt-br/blog/verum-examined) testa se um contrato captura todo o requisito. [O exemplo da recuperação](/pt-br/blog/architecture-as-types) mostra como duas novas tentativas podem produzir o mesmo número de versão realizando trabalhos diferentes.
