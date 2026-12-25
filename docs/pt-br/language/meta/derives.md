---
sidebar_position: 7
title: "Implementações derivadas de protocolos"
description: "Gere implementações verificadas de Clone, igualdade, hashing, ordenação, padrão e linhas tipadas de banco de dados a partir dos campos de um tipo Verum."
locale: "pt-br"
canonicalId: "language/meta/derives"
canonicalSha256: "cd7b2aed8aaacfbd"
slug: "/pt-br/docs/language/meta/derives"
---

# Implementações derivadas de protocolos {#derived-protocol-implementations}

Use `@derive` quando o comportamento de um tipo decorre diretamente de seus campos
armazenados. O compilador gera blocos `implement` comuns que passam pelo
verificador de tipos regular, permitindo que chamadores genéricos exijam essas
restrições de protocolo em suas assinaturas.

| Atributo | Alvo | Comportamento |
| --- | --- | --- |
| `@derive(Clone)` | Tipo registro nominal ou tipo soma | Reconstrói o registro ou a variante ativa a partir de seus campos. |
| `@clone(copy)` | Campo nomeado de um tipo que deriva `Clone` | Copia diretamente o valor armazenado. Exige `Copy` em seu portador e preserva o refinamento declarado do campo. |
| `@derive(PartialEq)` | Tipo registro nominal ou tipo soma | Compara os campos correspondentes por meio de sua operação de igualdade declarada. Variantes diferentes são consideradas desiguais. |
| `@derive(Eq)` | Tipo registro nominal ou tipo soma | Gera comparação estrutural e exige igualdade reflexiva (`Eq`) para seus componentes. |
| `@derive(Hash)` | Tipo registro nominal ou tipo soma | Calcula o hash dos campos na ordem de declaração. Um tipo soma também aplica hash ao discriminador de sua variante ativa. |
| `@derive(Ord)` | Registro de projeto não vazio | Gera comparação lexicográfica na ordem de declaração. A biblioteca padrão fornece `PartialOrd` por meio de sua implementação genérica (`blanket`) para `Ord`. |
| `@derive(Default)` | Registro de projeto não vazio | Constrói o registro chamando `Default.default()` para o tipo de cada campo. |
| `@derive(TypedRow)` / `@derive(MysqlTypedRow)` | Registro de linha de banco de dados | Gera implementações tipadas de decodificação de linhas SQL para linhas de resultado PostgreSQL/SQLite ou MySQL. |

## Clone {#clone}

O método gerado toma emprestada a origem. Para cada campo comum, ele chama a
implementação de `Clone` do tipo exato armazenado. Uma implementação
personalizada pode alocar, compartilhar armazenamento ou computar um novo valor;
o contêiner herda essas escolhas. Um tipo soma preserva seu discriminador e
visita apenas a carga útil da variante selecionada.

Um campo nomeado pode solicitar explicitamente uma cópia exata de valor com
`@clone(copy)`. O portador do campo deve implementar `Copy`. Para um campo
refinado, o compilador lê o valor original em seu tipo completo declarado,
preservando seu predicado. Chamar `clone` de um portador arbitrário não daria
tal garantia.

```verum
@derive(Clone)
type Sample<T> is { @clone(copy) sequence: Int { >= 1 }, value: T };

fn copy_sample<T: Clone>(sample: &Sample<T>) -> Sample<T> {
    sample.clone()
}
```

Aqui `sequence` é copiado sem alterações e `value` usa sua própria implementação
de `Clone`. Um chamador com `Sample<T>` deve fornecer evidência para `T: Clone`.
Dar a um tipo um método inerente chamado `clone` fornece apenas esse método;
restrições de protocolo exigem uma implementação de protocolo.

Use um `implement Clone for T` manual quando a cópia depender de um invariante
entre campos ou quando um campo exigir uma operação específica de domínio para
preservar seu invariante. A implementação deve construir um valor completo.
Consulte o [contrato de cópia de valor](/pt-br/docs/language/memory-model#copy-depth)
para a semântica de atribuição e armazenamento próprio.

## Igualdade e hashing {#equality-and-hashing}

Use `PartialEq` para uma relação que admita valores não reflexivos (como `NaN`
de ponto flutuante). Escolha `Eq` apenas quando todo componente armazenado
oferecer suporte à igualdade reflexiva.

Ao definir igualdade ou hashing manualmente para uma chave, garanta que chaves
iguais forneçam dados idênticos ao hasher. Para um tipo soma derivado, o
discriminante da variante ativa contribui tanto para a igualdade quanto para
o hashing.

## Ordenação e padrões {#ordering-and-defaults}

Em compilações de projeto, o compilador gera `Ord` e `Default` para registros
não vazios:

- `Ord` derivado encadeia `self.<field>.cmp(&other.<field>)` com `Ordering.then`
  na ordem de declaração. A biblioteca padrão fornece `PartialOrd` por meio de
  sua implementação genérica `implement<T: Ord> PartialOrd for T`.
- `Default` derivado constrói o registro chamando `<FieldType>.default()` para
  cada campo.

## Derivações não suportadas {#unsupported-derives}

Uma solicitação `@derive(...)` não aplicada no código-fonte de um projeto produz
o aviso `W0507`. Isso inclui nomes de derivação definidos pelo usuário e
protocolos sem um gerador de código-fonte comum (como `Copy`, `Debug`,
`Display`, `Serialize`, `Deserialize` ou `Builder`). Forneça um bloco explícito
`implement Proto for T` para esses protocolos. Consulte o
[registro de atributos](/pt-br/docs/reference/attribute-registry#derive) para a
tabela completa de derivações.
