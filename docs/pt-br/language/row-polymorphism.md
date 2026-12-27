---
sidebar_position: 10
title: Polimorfismo de linhas
description: Sintaxe de tipos registro abertos, atualizações funcionais de registros e limitações atuais da verificação de tipos.
locale: "pt-br"
canonicalId: "language/row-polymorphism"
canonicalSha256: "09150d52da09b373"
slug: "/pt-br/docs/language/row-polymorphism"
---

# Polimorfismo de linhas {#row-polymorphism}

> **Resumo.** O **tipo** registro aberto `{ x: Int | r }` — "um registro com
> pelo menos `x: Int`, onde `r` representa o restante" — faz parte da
> gramática e é analisado sintaticamente em posições de tipo. O verificador de tipos **ainda não**
> impõe restrições de linha: um registro sem `x` é aceito onde um é
> exigido. A metade em nível de expressão (literais de registro anônimos,
> atualizações com pipe-splat e predicados lacks) não está implementada.

:::warning{title="Limitações atuais da verificação de tipos"}
Cada limitação na tabela abaixo pode ser reproduzida diretamente executando
`verum check` no trecho correspondente desta página. Leia a tabela de
status antes de depender de tipos registro abertos para segurança estrutural.
:::

## Início rápido {#quick-start}

Use hoje uma projeção restrita por protocolo para aceitar qualquer registro que exponha um campo compartilhado enquanto os registros abertos com polimorfismo de linhas amadurecem:

```verum
/// Protocol-based structural projection today alongside Verum's row-polymorphism roadmap.
type HasId is protocol {
    fn id(&self) -> Int;
};

type UserRow is { id: Int, name: Text };
type SessionRow is { id: Int, token: Text };

implement HasId for UserRow {
    fn id(&self) -> Int { self.id }
}

implement HasId for SessionRow {
    fn id(&self) -> Int { self.id }
}

fn read_id<R: HasId>(row: &R) -> Int {
    row.id()
}

fn main() {
    let u = UserRow { id: 101, name: "ada" };
    let s = SessionRow { id: 202, token: "tok" };
    assert_eq(read_id(&u), 101);
    assert_eq(read_id(&s), 202);
    print(f"row-polymorphism projection ok: user={read_id(&u)}, session={read_id(&s)}");
}
```

## A ideia {#the-idea}

Um tipo registro fechado `{ x: Int, y: Int }` nomeia exatamente dois campos. Um
tipo **aberto**, `{ x: Int | r }`, tem o propósito de dizer "pelo menos `x: Int`; `r`
captura o que quer que haja a mais", de modo que uma única função sirva a todo registro
que carregue os campos que ela realmente lê:

```verum
fn get_x<r>(p: { x: Int | r }) -> Int { p.x }
```

Esse é o design. A seguir está o estado atual da implementação.

## O que é analisado sintaticamente e funciona {#what-parses-and-works}

**Tipos registro abertos em uma assinatura.** `grammar/verum.ebnf` (produção `record_type`) define

```ebnf
record_type = '{' , [ field_list ] , [ '|' , identifier ] , '}' ;
```

portanto `{ x: Float, y: Float | r }` é gramatical em qualquer posição de tipo, e
o parser o constrói (`TypeKind::Record { fields, row_var }`). Uma função
declarada dessa forma compila, e um `Point` passado para ela é aceito.

Observe que a gramática admite **uma** variável de linha, não uma lista: `{ x: Int | r, s }`
não faz parte da linguagem.

**Atualização de registro, com a grafia por vírgula.** Existe uma atualização funcional —
`field_inits` termina com um `'..' , expression` opcional:

```verum
type P is { a: Int, b: Int };

let base = P { a: 1, b: 2 };
let plus = P { a: 5, ..base };     // ok: b vem de base
```

Ela exige o **tipo nomeado** à frente e uma **vírgula** antes de `..`.

## Limitações atuais {#current-limitations}

**O tipo registro aberto não restringe nada.** Ambos os exemplos abaixo são aceitos:

```verum
type Point is { x: Float, y: Float };
type Only  is { z: Float };

fn dist<r>(p: { x: Float, y: Float | r }) -> Float { p.x }

dist(Point { x: 3.0, y: 4.0 });   // aceito — correto
dist(Only { z: 1.0 });            // TAMBÉM aceito — ainda não rejeitado
```

A segunda chamada passa um registro que não tem nem `x` nem `y`. O tipo de linha
é atualmente sintaxe sem verificação, portanto documenta intenção em vez de
impô-la.

**Literais de registro anônimos não existem.** `record_expr = path , '{' ,
field_inits , '}'` exige um tipo nomeado, então

```verum
let base = { a: 1, b: 2 };        // error<E100>: unbound variable: a
```

as chaves são analisadas como um **bloco**, e `a` como uma expressão.

**A sintaxe pipe-splat não é uma atualização de registro.** Escrever `{ a: 5 | ..base }`
com um tipo nomeado à frente é analisado como um *OU bit a bit* de `5` com o
*intervalo* `..base`:

```verum
let plus = P { a: 5 | ..base };
// error<E400>: Type mismatch in field 'a' of 'P':
//              expected 'Range<P>', found 'Int'
```

Use a grafia por vírgula (`P { a: 5, ..base }`) mostrada acima.

**Predicados lacks são um erro de sintaxe.** `where r # y` não está na
gramática nem no parser:

```verum
fn rename<r>(p: { x: Int | r }) -> Int where r # y { p.x }
// error<E032>: Parse error: expected `{` to start function body
```

## Status {#status}

| Recurso | Status | Comportamento |
|---|---|---|
| Tipo registro aberto é analisado (`{ x: T \| r }`) | **Funciona** | aceito em assinaturas de tipo |
| Tipo registro aberto *é verificado* | **Não implementado** | um registro sem os campos nomeados é aceito |
| Atualização de registro `P { a: 5, ..base }` | **Funciona** | compila com 0 erros |
| Literal de registro anônimo `{ a: 1 }` | **Não implementado** | `E100` — analisado como um bloco |
| Pipe-splat `{ a: 5 \| ..base }` | **Não implementado** | analisado como OU bit a bit com um intervalo |
| Predicado lacks `where r # y` | **Não implementado** | erro de sintaxe `E032` |
| Duas variáveis de linha `{ x: T \| r, s }` | **Fora da gramática** | apenas uma variável de linha |
| Despacho de protocolo baseado em linhas | **Não implementado** | — |

## Veja também {#see-also}

- [Tipos](./types.md) — registros e sua forma fechada.
- [Genéricos](./generics.md) — parâmetros de tipo.
- [Referência da gramática — Tipos](../reference/grammar-ebnf.md#2-7-types) — a
  produção formal `record_type`, que é a autoridade aqui.
