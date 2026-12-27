---
sidebar_position: 24
title: Iteradores
description: "O protocolo Iterator, adaptadores preguiçosos, terminadores e as regras de referência que determinam quantos asteriscos um parâmetro de closure exige."
locale: "pt-br"
canonicalId: "language/iterators"
canonicalSha256: "4ec3b22fbf7a55b6"
slug: "/pt-br/docs/language/iterators"
---

# Iteradores {#iterators}

Um iterador é qualquer tipo que responda a `next`:

```verum
type Iterator is protocol {
    type Item;
    fn next(&mut self) -> Maybe<Self.Item>;
};
```

Todo o restante desta página — adaptadores, terminadores, laços `for`, compreensões — é construído sobre esse único método. Um tipo que o implementa obtém toda a superfície gratuitamente por meio dos métodos padrão do protocolo.

## Início rápido {#quick-start}

Conduza um iterador de passos com estado que produz `Maybe` usando `while let` ao lado de um
laço `for` por empréstimo sobre `&List<Int>`:

```verum
type Countdown is { current: Int };

implement Countdown {
    fn next_step(&mut self) -> Maybe<Int> {
        if self.current <= 0 {
            Maybe.None
        } else {
            let v = self.current;
            self.current -= 1;
            Maybe.Some(v)
        }
    }
}

fn main() {
    let mut cd = Countdown { current: 4 };
    let mut sum = 0;
    while let Maybe.Some(v) = cd.next_step() {
        sum += v;
    }
    assert_eq(sum, 10);

    let nums = List.from([1, 2, 3, 4, 5, 6]);
    let mut doubled_evens = 0;
    for n in &nums {
        if *n % 2 == 0 {
            doubled_evens += *n * 2;
        }
    }
    assert_eq(doubled_evens, 24);
    print(f"iterators ok: sum={sum}, doubled_evens={doubled_evens}");
}
```

## Obtendo um iterador {#getting-one}

`iter()` em uma coleção produz um iterador que realiza **empréstimo** (*borrow*):

```verum
let xs: List<Int> = [10, 15, 17];
let it = xs.iter();       // produz &Int — xs permanece intacto
```

Isso importa mais do que parece à primeira vista, e a seção sobre
[referências](#references-and-how-many-stars) abaixo é a que você deve ler caso uma
closure se recuse a passar na verificação de tipos.

## Adaptadores preguiçosos vs. métodos ávidos {#lazy-adapters-vs-eager-methods}

Verum oferece ambos, e a diferença é visível no tipo:

```verum
let a = xs.iter().map(|x| x + 1);   // MappedIter — nada computado ainda
let b = xs.map(|x| x + 1);          // List<Int>   — computado, alocado
```

`xs.iter().map(f)` constrói um pequeno registro contendo o iterador de origem e
a closure. Nenhum elemento foi tocado. `xs.map(f)` percorre a lista imediatamente
e devolve uma nova lista.

Opte pela forma preguiçosa (*lazy*) quando for encadear operações — ela funde toda
a cadeia em uma única passagem e não aloca nada no meio do caminho:

```verum
let n = xs.iter()
          .map(|x| x + 1)
          .filter(|x| *x > 12)
          .count();          // uma passagem, sem List intermediária
```

Opte pela forma ávida (*eager*) quando quiser o contêiner em si e não houver
nenhuma cadeia para fundir. `xs.map(f)` expressa isso diretamente e dispensa o adaptador.

Uma cadeia não faz nada até que um **terminador** solicite um valor. `count`,
`sum`, `fold`, `collect`, `any`, `for` — são eles que a impulsionam. Sem um deles,
a cadeia é apenas um valor guardado em uma variável.

## Referências e quantos asteriscos usar {#references-and-how-many-stars}

`iter()` produz `&T`, portanto `Self.Item` é `&Int` para uma `List<Int>`. Duas
regras decorrem disso e, juntas, explicam cada `*` que você escreverá:

**A aritmética enxerga através de uma referência.** Uma closure que recebe `Self.Item`
obtém `&Int`, e a aritmética lê o valor:

```verum
xs.iter().map(|x| x + 1)      // x é &Int; x + 1 resulta em 11, 16, 18
xs.iter().map(|x| x * x)      // 100, 225, 289
```

**Predicados recebem uma referência ao item**, um nível mais profundo. `filter`,
`any`, `all`, `find` e `position` são declarados como
`fn(&Self.Item) -> Bool`. Quando chamados diretamente sobre `xs.iter()`, `Self.Item`
é `&Int`, logo o parâmetro deles é `&&Int` e uma comparação exige ambos os asteriscos
(ao passo que após `.map(|x| x + 1)`, `Self.Item` é `Int` próprio, então `.filter(|x| *x > 12)`
precisa de apenas um asterisco):

| | |
|---|---|
| `xs.iter().filter(\|n\| **n > 12)` | não `*n`, nem `n` |
| `xs.iter().any(\|n\| **n > 16)` |  |
| `xs.iter().position(\|n\| **n == 15)` |  |

A regra para ter em mente: **closures de transformação recebem o item; closures de predicado
recebem uma referência a ele.** Se uma comparação reclamar, adicione um asterisco; se ela
continuar reclamando, você está no lado da transformação e deve remover um.

Um `*` explícito é sempre permitido onde o valor é desejado, e vale a pena
escrevê-lo quando a expressão for densa:

```verum
xs.iter().map(|x| *x * *x)    // o mesmo que |x| x * x, mais fácil de ler
```

**A impressão também enxerga através de uma referência.** Extrair o item de um
`match` vincula um `&Int`, e tanto a f-string quanto um `*` explícito leem
o valor em vez do endereço subjacente:

```verum
match xs.iter().next() {
    Maybe.Some(v) => print(f"{v}"),   // 10
    Maybe.None => print("empty"),
}
```

O mesmo vale para um item do tipo registro: `p.x` em um `&Point` vinculado lê o
campo, sem necessidade de asterisco.

## Adaptadores {#adapters}

Cada um retorna um novo iterador preguiçoso. Todos eles se compõem entre si
e com qualquer terminador.

| Adaptador | Produz |
|---|---|
| `map(f)` | `f` aplicado a cada item |
| `filter(p)` | itens onde `p` é verdadeiro — `p` recebe `&Item` |
| `filter_map(f)` | itens onde `f` retornou `Maybe.Some` |
| `flat_map(f)` / `flatten()` | cada item mapeado para um iterador e achatado |
| `take(n)` | os primeiros `n` |
| `skip(n)` | tudo após os primeiros `n` |
| `take_while(p)` | itens até a primeira falha de `p` |
| `skip_while(p)` | itens a partir da primeira falha de `p` em diante |
| `step_by(n)` | a cada `n`-ésimo item |
| `enumerate()` | pares `(index, item)` |
| `zip(other)` | pares, parando no lado mais curto |
| `chain(other)` | este iterador, seguido pelo outro |
| `rev()` | de trás para frente — requer `DoubleEndedIterator` |
| `peekable()` | adiciona `peek()` / `peek_mut()`, espiando sem consumir |
| `inspect(f)` | itens inalterados, chamando `f` em cada um |
| `dedup()` | itens com duplicatas consecutivas colapsadas |
| `copied()` / `cloned()` | valores próprios a partir de um iterador de `&T` |

```verum
xs.iter().take_while(|x| **x < 16).count()    // 2
xs.iter().step_by(2).count()                  // 2
xs.iter().zip(ys.iter()).count()              // mínimo dos dois comprimentos
xs.iter().enumerate()                         // (0, 10), (1, 15), (2, 17)
```

## Terminadores {#terminators}

Cada um consome o iterador e produz um valor.

| Terminador | Retorna |
|---|---|
| `count()` | quantos itens existem (`Int`) |
| `sum()` / `product()` | o total (`Self.Item`, sem argumento de tipo; também `sum_by(f)` / `product_by(f)`) |
| `fold(init, f)` | `f` dobrado à esquerda sobre os itens |
| `reduce(f)` | como `fold`, inicializado com o primeiro item — `Maybe<Self.Item>` |
| `collect()` | um contêiner que implementa `FromIterator<Self.Item>` |
| `any(p)` / `all(p)` | `Bool`, com curto-circuito |
| `find(p)` / `position(p)` | a primeira correspondência / seu índice — `Maybe` |
| `min()` / `max()` / `last()` / `nth(n)` | `Maybe` |
| `partition(p)` | dois contêineres — itens onde `p` é verdadeiro, depois o restante |
| `for_each(f)` | nada; chama `f` em cada item |

`collect` precisa saber o que construir. Anote a vinculação (`let doubled: List<Int> = ...collect();`) — ou especifique o tipo do contêiner na chamada em um contexto de expressão como `print(...)`:

```verum
let doubled: List<Int> = xs.iter().map(|n| n * 2).collect();
print(xs.iter().map(|n| n * 2).collect<List<Int>>());
```

`partition` segue a mesma regra — seus dois contêineres de resultado são nomeados
pela anotação da vinculação:

```verum
let (evens, odds): (List<Int>, List<Int>) =
    range(0, 10).partition(|x| *x % 2 == 0);
```

## Laços `for` {#for-loops}

Um laço `for` vincula cada elemento com seu tipo `Item` declarado. Para uma
coleção, `IntoIterator.IntoIter` nomeia o iterador que produz esses
elementos. Em código genérico, o chamador deve estabelecer as restrições na
implementação selecionada. Por exemplo, iterar um `BTreeMapIter<K, V>`
exige `K: Ord` e produz `(&K, &V)`.

Um laço sobre uma fatia compartilhada `&[T]` produz `&T` apontando para o armazenamento original. Um laço sobre `&mut [T]` dá acesso de escrita a cada posição por meio de `&mut T`. Sair do laço antecipadamente preserva cada elemento em seu proprietário. Se uma posição já contiver uma referência, um laço compartilhado empresta essa posição como `&&T`.

Para uma lista de inteiros, o iterador suporta aritmética sobre os elementos.

```verum
for v in xs.iter() {
    print(v * 2);
}

for pair in xs.iter().enumerate() {
    print(pair);            // (0, 10), (1, 15), (2, 17)
}
```

## Escrevendo o seu próprio {#writing-your-own}

Implemente `next` e o restante da superfície decorre disso:

```verum
type Countdown is { n: Int };

implement Iterator for Countdown {
    type Item = Int;

    fn next(&mut self) -> Maybe<Int> {
        if self.n == 0 { return Maybe.None; }
        self.n = self.n - 1;
        Maybe.Some(self.n)
    }
}
```

Um tipo que também pode ser percorrido de trás para frente implementa
`DoubleEndedIterator`, que estende `Iterator` (`extends Iterator`) e adiciona `next_back`.
É isso o que `rev()` exige.

## Limitação atual {#current-limitation}

`rev()` aplicado **após** um adaptador atualmente não preserva a
transformação do adaptador:

```verum
let dropped: List<Int> = xs.iter().map(|x| x + 1).rev().collect();  // [17, 15, 10] — map é perdido
```

`rev()` em um iterador sem adaptadores (ou aplicado **antes** de `map`) funciona como esperado:

```verum
let reversed: List<Int> = xs.iter().rev().collect();                // [17, 15, 10]
let mapped: List<Int> = xs.iter().rev().map(|x| x + 1).collect();   // [18, 16, 11]
```

O mesmo comportamento afeta qualquer `DoubleEndedIterator` escrito pelo usuário cujo
`next_back` encadeia um método no `next_back()` do iterador interno.
Vincular o resultado intermediário a uma variável local anotada é uma solução
alternativa confiável:

```verum
fn next_back(&mut self) -> Maybe<B> {
    let m: Maybe<A> = self.iter.next_back();
    m.map(self.f)
}
```

## Veja também {#see-also}

- **[Compreensões](/pt-br/docs/language/comprehensions)** — `[expr for x in xs if cond]`, `map{...}`, `set{...}` e `gen{...}`.
- **[Funções geradoras](/pt-br/docs/language/functions#generator-functions)** — `fn*` e `async fn*` com `yield`.
- **[`core.collections`](/pt-br/docs/stdlib/collections)** — `List`, `Deque`, `Map`, `Set` e métodos de iteradores em coleções.
