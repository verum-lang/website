---
sidebar_position: 12
title: labels — tags de classificação em tempo de execução
description: "Valores de rótulo, comparações explícitas de fluxo e a API do wrapper Labeled."
status: partial
status_detail: "Anel 5 (domínio). core-tests/security/labels passa sob o interpretador cobrindo variantes de Label, construção de Labeled, ordenação flows_to e join; a paridade com AOT nativo é acompanhada separadamente."
locale: "pt-br"
canonicalId: "stdlib/security/labels"
canonicalSha256: "630f57a493af1335"
slug: "/pt-br/docs/stdlib/security/labels"
---

# `core.security.labels` — tags de classificação em tempo de execução {#core-security-labels-runtime-classification-tags}

**Anel 5 (`domain`) — Tags de classificação de fluxo de informações em tempo de execução**

`core.security.labels` associa valores a tags de classificação e fornece
funções para comparar e combinar essas tags. Um rótulo é um valor em tempo de
execução: `Labeled<Text>` carregando `Secret` e `Labeled<Text>` carregando
`Public` têm o mesmo tipo. O wrapper não impede automaticamente que informações
cheguem a um log, resposta ou outra saída.

## Início rápido {#quick-start}

```verum
mount core.security.labels.{Label, labeled, flows_to, join, combine};

fn main() {
    let pub_val = labeled(Label.Public, 10);
    let sec_val = labeled(Label.Secret, 32);
    assert(flows_to(pub_val.label, sec_val.label));
    assert(!flows_to(sec_val.label, pub_val.label));

    let combined = combine(pub_val, sec_val, |a, b| a + b);
    assert_eq(combined.label, Label.Secret);
    assert_eq(combined.value, 42);
}
```

### Resumo da API {#api-summary}

| Símbolo | Assinatura | Papel |
|---|---|---|
| `labeled` | `fn<T>(label: Label, value: T) -> Labeled<T>` | Anexa uma tag de classificação em tempo de execução (`public label`, `public value`) |
| `flows_to` | `fn(lo: Label, hi: Label) -> Bool` | Verifica a ordenação canônica (`Public <= Internal <= Secret <= TopSecret`) ou `Custom { name }` idêntico |
| `join` | `fn(a: Label, b: Label) -> Label` | Menor cota superior em rótulos canônicos (rótulos personalizados incomparáveis recaem em `TopSecret`) |
| `combine` | `fn<T, U>(a: Labeled<T>, b: Labeled<U>, op: fn(T, U) -> T) -> Labeled<T>` | Aplica `op` às cargas úteis e marca o resultado com `join(a.label, b.label)` |

## Rótulos e ordenação {#labels-and-ordering}

```verum
mount core.security.labels.{
    Label, Labeled, labeled, flows_to, join, combine,
};

public type Label is
    | Public
    | Internal
    | Secret
    | TopSecret
    | Custom { public name: Text };
```

`Label` implementa `PartialEq`, `Eq`, `Clone`, `Display` e `Debug`.
`flows_to(lo, hi)` retorna um `Bool` de acordo com esta ordenação canônica:

```text
Public ⊑ Internal ⊑ Secret ⊑ TopSecret
```

A função compara tags; o chamador decide como usar sua resposta. Por exemplo,
a comparação de `Secret` para `Public` retorna `false`, enquanto a comparação
inversa retorna `true`.

Um rótulo personalizado flui apenas para um rótulo personalizado com o mesmo
nome. Ele não flui para nenhum rótulo canônico nem a partir dele, incluindo
`Public` e `TopSecret`. O módulo não possui API para declarar relações de
ordenação adicionais. Se sua aplicação precisar de uma ordenação diferente,
ela deve implementar e aplicar essa política separadamente.

## O wrapper `Labeled<T>` {#the-labeled-wrapper}

`Labeled<T>` expõe dois campos públicos: `public label: Label` e
`public value: T` (e `Label.Custom` expõe `public name: Text`).
Use a fábrica `labeled` para construir valores marcados e `combine` para
propagar rótulos em operações binárias; código externo pode inspecionar
`x.label` e `x.value` diretamente quando apropriado:

```verum
public fn labeled<T>(label: Label, value: T) -> Labeled<T>;

public fn combine<T, U>(
    a: Labeled<T>,
    b: Labeled<U>,
    op: fn(T, U) -> T,
) -> Labeled<T>;
```

`labeled` anexa a tag fornecida sem validar como o valor foi obtido. `combine`
chama `op` com os dois valores brutos e retorna seu resultado com as tags
combinadas por `join`. O callback retorna `T`, portanto `combine` não é uma
conversão geral de `Labeled<T>` para `Labeled<U>`.

O callback é uma função comum. A propagação de rótulos não restringe seus
efeitos colaterais nem o impede de expor seus argumentos. Revise o comportamento
do callback e as operações de saída sempre que a confidencialidade importar;
rótulos em tempo de execução carregam metadados explícitos de classificação em
vez de confinamento de fluxo de informações em tempo de compilação.

## Comparando e combinando tags {#comparing-and-combining-tags}

```verum
public fn flows_to(lo: Label, hi: Label) -> Bool;
public fn join(a: Label, b: Label) -> Label;
```

| Entradas | Resultado de `join` |
|---|---|
| Dois rótulos canônicos | O rótulo mais alto na ordenação canônica |
| Rótulos personalizados com o mesmo nome | Esse rótulo personalizado |
| Rótulos personalizados diferentes, ou um personalizado e um canônico | `TopSecret` |

Para rótulos canônicos, `join` calcula o menor limitante superior. O fallback
`TopSecret` para rótulos personalizados incomparáveis é apenas um valor de
retorno: `flows_to` ainda rejeita um fluxo de um rótulo personalizado para
`TopSecret`. Não trate esse fallback como prova de que ambas as entradas podem
fluir para o resultado sob uma política personalizada.

## Usando rótulos em uma aplicação {#using-labels-in-an-application}

Use `Label` e `flows_to` para decisões explícitas de classificação onde sua
aplicação possuir as tags relevantes. Verifique o resultado antes da operação
cuja política você deseja impor; o módulo não inclui
adaptadores integrados de registro em log ou serialização verificados, portanto
a imposição de políticas permanece explícita no ponto de chamada.

```verum
mount core.security.labels.{Label, Labeled, labeled, flows_to, join, combine};

fn main() {
    assert(flows_to(Label.Public, Label.Secret));
    assert(!flows_to(Label.Secret, Label.Public));

    let a: Labeled<Int> = labeled(Label.Internal, 10);
    let b: Labeled<Int> = labeled(Label.Secret, 20);
    let _sum: Labeled<Int> = combine(a, b, |x, y| x + y);

    let combined_tag = join(Label.Internal, Label.Secret);
    assert(flows_to(combined_tag, Label.TopSecret));
    print("labels: ok");
}
```

Mantenha segredos fora de logs e respostas públicas por meio do código da
aplicação que produz essas saídas. Criar um `Labeled<T>` não faz o logger
rastrear sua tag, e um `Text` comum não se torna um tipo estaticamente
restrito por ter passado por esse wrapper.

O módulo não fornece nenhuma operação `declassify(Labeled<T>)`, auditoria
automática de rebaixamento de rótulo nem comando `verum analyze --label-lattice`.
Anotações de classificação do compilador são um mecanismo separado; um campo
`Label` em tempo de execução não as configura. Consulte
[limitações de capacidades](/pt-br/docs/stdlib/security/capabilities) antes de
depender de anotações para autorizar uma operação.

## Código-fonte e orientações relacionadas {#source-and-related-guidance}

- [`core/security/labels.vr`](https://github.com/verum-lang/verum/blob/main/core/security/labels.vr)
  — declarações e implementações das funções acima.
- [Guia de segurança](/pt-br/docs/guides/security) — práticas de segurança em aplicações.
- [Regiões](/pt-br/docs/stdlib/security/regions) — APIs e limitações de regiões de memória.
