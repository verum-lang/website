---
sidebar_position: 31
title: Desestruturação
description: "Desestruturação de tuplas, arrays, registros e padrões aninhados em let, atribuição e parâmetros."
locale: "pt-br"
canonicalId: "language/destructuring"
canonicalSha256: "d91ddff7a08cd72e"
slug: "/pt-br/docs/language/destructuring"
---

# Desestruturação {#destructuring}

Verum permite padrões no lado esquerdo de vínculos `let`,
atribuições, atribuições compostas e parâmetros de função. Esta página
é a referência completa de gramática e semântica; para as formas dos padrões
em si, consulte [Padrões](/pt-br/docs/language/patterns).

A propriedade compartilhada: qualquer lugar onde um nome de vínculo é válido, um padrão
estrutural é válido.

## Início rápido {#quick-start}

Desestruture tuplas, arrays de tamanho fixo com `..`, variantes `let ... else` e
registros nomeados em um único programa autocontido:

```verum
type Coord2D is { x: Int, y: Int };

fn manhattan(pt: Coord2D) -> Int {
    let Coord2D { x, y } = pt;
    let ax = if x < 0 { -x } else { x };
    let ay = if y < 0 { -y } else { y };
    ax + ay
}

fn main() {
    let (a, b) = (10, 32);
    assert_eq(a + b, 42);

    let [first, second, ..] = [100, 200, 300, 400];
    assert_eq(first + second, 300);

    let Maybe.Some(port) = Maybe.Some(8080) else { panic("missing") };
    assert_eq(port, 8080);

    assert_eq(manhattan(Coord2D { x: -3, y: 4 }), 7);
    print(f"destructuring ok: manhattan={manhattan(Coord2D { x: -3, y: 4 })}");
}
```

## Desestruturando `let` {#destructuring-let}

### Tuplas {#tuples}

```verum
let (a, b) = (1, 2);
let (x, y, z) = get_xyz();

// Ignora componentes:
let (first, _, _, fourth) = four_tuple();

// Tupla de um único elemento exige vírgula final:
let (a,) = (5,);
```

Desestruturar uma tupla afim ou linear nomeada e com posse (incluindo parâmetros
de função, padrões parciais como `let (key, _) = entry;` e aliases de tipo
transparentes) transfere a posse de cada constituinte vinculado diretamente sem
clonagem, enquanto aposenta os constituintes ignorados na saída de escopo tanto no
Nível 0 quanto no Nível 1 AOT:

```verum
fn take_first(entry: (Handle, Handle)) -> Handle {
    let (first, _) = entry;    // move `first`; aposenta o segundo elemento ignorado
    first
}
```

Tuplas irrestritas continuam sendo copiadas normalmente; tentar mover um elemento afim ou
linear para fora através de um empréstimo desreferenciado é rejeitado.

### Arrays e fatias {#arrays-and-slices}

```verum
let [head, ..tail] = list;                  // head : T, tail : &[T]
let [first, second, ..] = list;             // descarta o restante
let [.., last] = list;                      // toma apenas o último
let [a, b, .., y, z] = list;                // prefixo e sufixo

// Tamanho exato — a anotação declara o comprimento:
let [x, y, z]: [Int; 3] = fixed_three();
```

:::note{title="Verificação de comprimento e inicialização"}
**O comprimento é verificado.** Um padrão cujo comprimento diverge de
`[T; N]` produz `error<E400>: this pattern binds 2 element(s), but the
type is [_; 3]`.

Uma anotação de array de tamanho fixo preserva o inicializador, incluindo valores
retornados por chamadas de função.

Um padrão de fatia é um limite **inferior**, portanto apenas comprimento excedente é um erro:
`[first, ..]`, `[.., last]` e `[a, .., z]` contra `[Int; 3]` são todos
válidos, enquanto `[a, b, c, d, ..]` resulta em `error<E400>: this pattern binds at
least 4 element(s), but the type is [_; 3]`.
:::

`..` pode aparecer **uma única vez** por padrão. `..tail` vincula a fatia
restante; um `..` isolado descarta.

### Registros {#records}

```verum
type Point is { x: Float, y: Float, z: Float };

let Point { x, y, z } = origin();            // vincula campos de mesmo nome
let Point { x, y, .. } = origin();           // pega dois, descarta z
let Point { x: px, y: py, .. } = origin();   // renomeia ao vincular
```

A desestruturação de registros exige o caminho para o tipo:

```verum
let Circle { center: Point { x, y, .. }, radius } = disc();
```

### Variantes {#variants}

A desestruturação de variantes combina formas de registro e de tupla. Como um
tipo soma com múltiplas variantes é **refutável**, `let` simples é rejeitado —
use `let ... else`, `if let` ou `match`:

```verum
type Event is
    | Click(pos: Point)
    | Keypress { code: Int, modifiers: Modifiers }
    | Tick;

let Event.Click(pos) = ev else { return; };  // variante de tupla refutável

match ev {
    Event.Click(pos)                   => handle_click(pos),
    Event.Keypress { code, modifiers } => handle_key(code, modifiers),
    Event.Tick                         => handle_tick(),
}
```

Um `let` simples só é válido para um tipo irrefutável de variante única.

## Atribuição com desestruturação {#destructuring-assignment}

Vínculos existentes à esquerda podem ser **reatribuídos** com os mesmos
padrões:

```verum
let mut a = 1;
let mut b = 2;

(a, b) = (b, a);                             // troca paralela

let mut xs = [0, 0, 0, 0];
[xs[0], xs[1]] = [42, 43];                   // atribuição por posição no array
```

Atribuição com desestruturação de registro reatribui variáveis mutáveis
existentes nomeadas pelo padrão:

```verum
let mut cfg = Config.default();
let mut timeout = cfg.timeout;
Config { timeout, .. } = load_override();    // reatribui a variável local `timeout`
cfg.timeout = timeout;
```

### Atribuição composta com desestruturação {#compound-assignment-with-destructuring}

Operadores compostos aplicam-se componente a componente:

```verum
let mut position = (0, 0);
(position.0, position.1) += (1, 2);          // → (1, 2)

let mut scores = [10, 20, 30];
[scores[0], scores[1], scores[2]] *= 2;      // → [20, 40, 60]
```

## `let else` {#let-else}

Quando uma desestruturação pode falhar — um padrão refutável — use `let else`
para forçar um desvio divergente:

```verum
let Maybe.Some(user) = registry.find(id) else {
    return Response.not_found();
};

let [first, ..rest] = items else {
    panic("items must be non-empty");
};

// O bloco `else` deve divergir (return, continue, break, panic, etc.)
```

Após `let else`, o vínculo está em escopo e possui o tipo **estreitado**:
`user: User` (e não `Maybe<User>`).

Escrutínios temporários em `let ... else` mantêm posse ao longo do casamento e
são descartados de forma limpa se a execução entrar no bloco `else` divergente
(inclusive durante unwind). Quando um padrão `let ... else` extrai campos aninhados
com posse, afins, portadores de drop ou genéricos de um temporário em retirada
ou de um escrutínio afim/linear (como uma carga útil de variante armazenada
dentro de um registro afim), a posse é transferida uma única vez para os locais
vinculados sem duplo descarte dos campos extraídos nem disparo de uma
clonagem ilegal, enquanto quaisquer campos irmãos não casados ou ignorados são descartados uma vez
na saída do escopo tanto no Nível 0 quanto no Nível 1 AOT.

## Cadeias `if let` {#if-let-chains}

Vários padrões refutáveis podem ser encadeados com `&&` em `if`/`while`:

```verum
if let Maybe.Some(a) = ra
   && let Maybe.Some(b) = rb
   && a + b > threshold
{
    process(a, b);
}
```

Os vínculos acumulam-se: `a` está em escopo ao avaliar o padrão de
`b`, e ambos estão em escopo no corpo. Um ramo `else` não enxerga
**nenhum** deles.

`while let` funciona da mesma maneira:

```verum
while let Maybe.Some(line) = reader.next_line()
      && !line.starts_with("# ")
{
    process(line);
}
```

## Desestruturação em `for` {#destructuring-in-for}

Variáveis de laço usam a gramática completa de padrões:

```verum
for (key, value) in map {
    print(f"{key}: {value}");
}

for User { id, email, .. } in users {
    notify(id, email);
}

for (i, item) in items.enumerate() {
    print(f"{i}: {item}");
}
```

## Desestruturação em parâmetros de função {#destructuring-in-function-parameters}

O padrão de um parâmetro pode ser qualquer padrão **irrefutável** (tuplas,
registros, arrays de tamanho fixo):

```verum
fn manhattan((x, y): (Int, Int)) -> Int {
    x.abs() + y.abs()
}

fn area(Rect { width, height }: &Rect) -> Float {
    width * height
}

// Rejeitado — uma variante de um tipo soma multivariante é refutável:
// fn handle(Event.Keypress { code, .. }: &Event) { ... }
```

Padrões em parâmetros devem ser **irrefutáveis** — eles precisam sempre
casar. Um padrão refutável (como uma variante de um tipo soma multivariante) na
posição de parâmetro é um erro de compilação. Use `match` dentro do corpo
quando precisar de uma forma refutável.

## Restante e descarte {#rest-and-ignore}

| Construção | Em tuplas/arrays    | Em registros        |
|------------|---------------------|---------------------|
| `_`        | ignora uma posição  | ignora um campo     |
| `..`       | ignora o meio       | ignora os restantes |
| `..name`   | vincula o restante como fatia | — (inválido em registros) |

```verum
let [_, _, x, ..] = items;             // ignora os dois primeiros, vincula o terceiro
let [a, _, b, _, c] = five_slot();     // pula posições pares
let Point { x, .. } = pt;              // registros usam .. para pular
```

## Padrões aninhados {#nested-patterns}

Padrões aninham-se até profundidade arbitrária:

```verum
let Shape {
    kind: Kind.Rectangle {
        width,
        height: Height { millimetres, .. },
    },
    position: (x, y),
} = shape;
```

Desestruturação, atribuição e `let else` suportam todas as formas aninhadas.

## Atributos em padrões {#attributes-on-patterns}

Padrões de parâmetros de função podem carregar atributos válidos para
parâmetros, como `@unused`, `@noescape` ou `@no_alias`:

```verum
@must_use
fn process(@unused x: Int, @noescape input: &Buffer) -> Out { ... }

@cold
fn disaster_path() -> (Fallback, Recovery) { ... }
```

Atributos direcionados a funções ou tipos, como `@must_use` e `@cold`,
anexam-se à declaração de função ou tipo em vez de parâmetros individuais
(`W0401`) ou vinculações `let` (instruções `let` não aceitam atributos entre
`let` e o padrão).

## Gramática {#grammar}

```ebnf
destructuring_target = '(' , expression_list , ')'           (* tuple *)
                     | '[' , expression_list , ']'           (* array *)
                     | path , '{' , field_expr_list , '}'    (* record *)
                     | '(' , destructuring_target , ')' ;

destructuring_assign = destructuring_target , assign_op , assignment_expr ;
let_stmt        = 'let' , pattern , [ ':' , type_expr ] , [ '=' , expression ] , ';' ;
let_else_stmt   = 'let' , pattern , [ ':' , type_expr ] , '=' , expression , 'else' , block_expr ;
```

## Veja também {#see-also}

- **[Padrões](/pt-br/docs/language/patterns)** — gramática de padrões e ramos de `match`.
- **[Padrões Ativos](/pt-br/docs/language/active-patterns)** — casadores de padrões definidos
  pelo usuário.
- **[Sintaxe](/pt-br/docs/language/syntax)** — expressões e instruções.
