---
sidebar_position: 35
title: Marcadores de coerção
description: "Como um tipo adere às coerções entre tipos do compilador — e por que contêineres nunca devem aderir."
locale: "pt-br"
canonicalId: "language/coercion-markers"
canonicalSha256: "4f5395a365b236d0"
slug: "/pt-br/docs/language/coercion-markers"
---

# Marcadores de coerção {#coercion-markers}

O unificador do Verum **não** adivinha quais dos seus tipos podem substituir outro. Um tipo adere, explicitamente, implementando um protocolo marcador de `core/base/coercion.vr`. Os marcadores são protocolos vazios — sem métodos, sem custo em tempo de execução — para que a superfície de coerção seja uma **declaração que você pode ler**, não uma tabela enterrada no compilador.

```verum
mount core.base.coercion.{IntCoercible};

type Fd is (Int);

implement IntCoercible for Fd {}   // Fd agora pode atuar no lugar de Int

fn takes_int(n: Int) -> Int { n + 1 }

takes_int(Fd(7))   // 8
```

Marcadores funcionam para os seus próprios tipos, não apenas para os da biblioteca padrão.

## Início rápido {#quick-start}

Habilite explicitamente um *newtype* personalizado (`CustomFd`) para coerção de
inteiros com `implement IntCoercible for CustomFd {}`:

```verum
mount core.base.coercion.{IntCoercible};

type CustomFd is (Int);

implement IntCoercible for CustomFd {}

fn next_fd(n: Int) -> Int {
    n + 1
}

fn main() {
    let fd = CustomFd(7);
    assert_eq(next_fd(fd), 8);
    print(f"coercion-markers ok: next={next_fd(fd)}");
}
```

## Os marcadores {#the-markers}

| Marcador | O que implementar traz | Implemente-o para |
|----------|------------------------|-------------------|
| `IntCoercible` | O tipo unifica com `Int` em ambas as direções. | Um *newtype* cuja representação em tempo de execução **é** um inteiro: `FileDesc`, `Port`, `Duration` (nanossegundos), `MachPort`, `VmAddress`. |
| `SizedNumeric` | Tipos numéricos com tamanho definido sofrem coerção cruzada entre si (`USize` ↔ `UInt64`, `Int32` ↔ `Int64`, `Duration` ↔ `Int64`). | Envoltórios escalares numéricos com tamanho definido, como `Duration` e `Instant`. Raramente necessário em código de usuário. |
| `TensorLike` | `Float ↔ Tensor<Float>` em aritmética, de modo que `tensor + 1.0` não precisa de elevação. | Valores em formato de tensor: `DynTensor`, `Vector`. |
| `RangeLike` | O tipo unifica com uma tupla `(start, end)`, para que a notação de fatiamento se componha. | Tipos que apresentam formato de intervalo: `Range`, `RangeInclusive`. |
| `ArrayCoercible` | Literais de array (`[1, 2, 3]`) unificam com o tipo nos locais de uso. | Contêineres de sequência: `List`, `Deque`. |
| `BytewiseFfi` | O tipo unifica com `[Byte]` / `[UInt8]` para FFI. | Tipos cujo layout em memória **é** um espelho de bytes empacotado de uma struct em C: `Sockaddr`, `SockaddrIn`. Nunca um envoltório de nível mais alto como `SocketStream`. |

`ArrayCoercible` estabelece compatibilidade de tipos. Implementá-lo não fornece uma conversão em tempo de execução para um contêiner nem altera o armazenamento de um valor existente. A
[conversão de retorno de array para lista](./types.md#returning-an-array-as-a-list) suportada aloca e copia na fronteira de retorno de uma função ou *closure*. Outros locais de uso precisam de seu próprio suporte à conversão.

`Indexable` também vive em `core/base/coercion.vr`, mas é **apenas um marcador declarativo** — o unificador não o lê, e implementá-lo não aciona nenhum comportamento de coerção no compilador. A indexação (`xs[i]`) funciona sem ele.

## Quando não implementar um marcador {#when-not-to-implement}

| Cenário | Ação recomendada | Motivo |
|---|---|---|
| Envoltório de domínio que deve evitar misturas acidentais (`UserId` vs `OrderId`) | **Não** implemente `IntCoercible` | Preserva a distinção em nível de tipo em vez de colapsar de volta para `Int` |
| Handle de rede ou E/S de alto nível (`TcpStream`, `File`) | **Não** implemente `BytewiseFfi` | Apenas espelhos planos e empacotados de bytes de structs C podem unificar com `[Byte]` |
| Contêiner genérico que precisa de conversão em tempo de execução | Implemente `From` / `Into` em vez de `ArrayCoercible` | Marcadores guiam a unificação; eles não sintetizam lógica de conversão em tempo de execução |

## A regra que importa {#the-rule-that-matters}

> Implemente um marcador apenas para um tipo que **é** aquilo com que ele sofre coerção.

`IntCoercible` diz «um valor deste tipo pode ser usado onde um `Int` é declarado, e vice-versa». Isso é verdade para um descritor de arquivo. Não é verdade para um `Maybe`, uma `List` ou um intervalo — esses *contêm* coisas, eles não são inteiros.

A distinção não é estilística. Um marcador em um contêiner desabilita a verificação de tipos para todo valor desse tipo, e a falha é silenciosa:

```verum
// Se Maybe<T> fosse IntCoercible:
let m: Maybe<Int> = xs.first();
let z: Int = m;        // aceito — nada converte nada
print(z + 1);          // imprime um número grande que difere a cada execução
```

`z` guarda a representação bruta do `Maybe`, e `z + 1` soma um a um ponteiro. Sem pânico, sem aviso, código de saída 0. Um teste que apenas *executa* esse código passa; somente um teste que verifica a saída o detecta.

A mesma situação se aplica a `let y: Int = xs;` para uma lista, e a um argumento de construtor: `Maybe.Some(xs.first())` constrói `Maybe<Maybe<Int>>` onde `Maybe<Int>` é prometido.

Todos os três são rejeitados pelo verificador de tipos:

```
error<E400>: Type mismatch: expected 'Int', found 'List<Int>'
error<E400>: Type mismatch: expected 'Int', found 'None(Unit) | Some(Int)'
error<E400>: Type mismatch: expected 'Int', found 'Maybe<Int>'
```

## Indexação não precisa de coerção {#indexing-does-not-need-a-coercion}

Um erro comum é raciocinar: «`xs[i]` produz um inteiro de tamanho definido, então o contêiner deve sofrer coerção com `Int`». Isso não procede. Uma expressão de índice produz o **elemento**, e a ampliação de elemento para `Int` — `slice[i] + 1` onde o elemento é um `USize` — é o que `IntCoercible` e `SizedNumeric` já cobrem no tipo do elemento. O contêiner nunca entra na comparação:

```verum
let mut xs: List<Int> = List.new();
xs.push(10); xs.push(20); xs.push(30);

let e: Int = xs[1];      // elemento, nenhuma coerção de contêiner envolvida
let n: Int = xs.len();
for i in 0..3 { ... }    // intervalos da mesma forma
```

## Lista de verificação de marcadores {#marker-checklist}

Antes de adicionar `implement <Marker> for MyType {}`, responda a estas perguntas:

1. **A representação em tempo de execução é a mesma coisa?** Um *newtype* sobre `Int` qualifica-se para `IntCoercible`; um registro que guarda um `Int` entre outros campos, não.
2. **O local de uso precisa de uma conversão em tempo de execução?** Um marcador por si só não fornece uma. Verifique se o compilador ou um método concreto fornece a conversão necessária naquele local de uso; compatibilidade de tipos é insuficiente.
3. **Um método é mais claro?** `fd.as_int()` custa uma chamada e não pode ser aplicado por acidente. Prefira-o quando a coerção for conveniência em vez de identidade.

## Veja também {#see-also}

- [Tipos](./types.md) — formas de declaração, *newtypes*, aliases
- [Genéricos](./generics.md) — como parâmetros de tipo se unificam
- [FFI](./ffi.md) — `BytewiseFfi` e a fronteira de buffer de bytes
