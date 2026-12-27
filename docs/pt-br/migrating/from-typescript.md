---
sidebar_position: 2
title: De TypeScript
description: Para desenvolvedores web — um mapeamento de alto nível de conceitos do TS para Verum.
locale: "pt-br"
canonicalId: "migrating/from-typescript"
canonicalSha256: "d6c2d05b10002493"
slug: "/pt-br/docs/migrating/from-typescript"
---

# Migrando de TypeScript {#migrating-from-typescript}

Verum compartilha o instinto de TypeScript de buscar tipos estáticos, mas
vai além: os tipos são verificados por um solucionador SMT, não apenas por
um sistema de tipos estrutural, e não persistem como nada em tempo de
execução — são totalmente apagados após a verificação.

:::tip{title="Os 5 primeiros erros de compilação que desenvolvedores TypeScript encontram"}
1. **Parâmetros emprestados `&Text` (`E400`):** `"hello"` é `Text` possuído; passe `&"hello"` quando uma assinatura de função esperar `&Text`.
2. **Sem `null` ou `undefined`:** valores opcionais usam `Maybe.Some(v)` / `Maybe.None`, e chamadas falíveis retornam `Result.Ok(v)` / `Result.Err(e)` com `?`.
3. **Identificadores curtos reservados (`E071`):** palavras como `view`, `checked`, `is` e `match` não podem ser vinculadas em posição de variável.
4. **Importações explícitas para auxiliares de SO / ambiente:** `List`, `Map`, `Set`, `Text`, `Maybe` e `Result` estão no prelúdio, enquanto argumentos de CLI ficam em `mount core.base.env;`.
5. **Executando a verificação SMT:** `verum check` verifica apenas tipos; execute `verum verify` para provar tipos de refinamento e contratos.
:::

## Início rápido {#quick-start}

Execute este exemplo para ver os tipos soma nominais do Verum e `Maybe<T>` substituindo uniões discriminadas do TypeScript e `T | null | undefined`:

```verum
/// Nominal discriminated unions (`type ... is A | B`) and `Maybe<T>` replacing `T | null | undefined`.
type AuthState is Anonymous | SignedIn { user: Text, role: Text };

fn describe_session(state: &AuthState) -> Text {
    match state {
        AuthState.Anonymous => "guest",
        AuthState.SignedIn { user, role } => f"{user} ({role})",
    }
}

fn lookup_header(headers: &Map<Text, Text>, key: &Text) -> Maybe<Text> {
    match headers.get(key) {
        Maybe.Some(v) => Maybe.Some(v.clone()),
        Maybe.None => Maybe.None,
    }
}

fn main() {
    let s = AuthState.SignedIn { user: "ada", role: "admin" };
    let mut headers: Map<Text, Text> = Map.new();
    headers.insert("x-env", "prod");
    let key = "x-env";
    assert_eq(describe_session(&s), "ada (admin)");
    assert_eq(lookup_header(&headers, &key), Maybe.Some("prod"));
    print(f"session={describe_session(&s)}");
}
```

## Referência rápida {#quick-reference}

| TypeScript | Verum |
|---|---|
| `interface Foo { x: number }` | `type Foo is { x: Int };` |
| `type Foo = { x: number }` | `type Foo is { x: Int };` (mesma forma sintática) |
| `type Status = "ok" \| "error"` | `type Status is Ok \| Error;` — tipos soma reais |
| `class Foo { constructor(x) {} greet() {} }` | `type Foo is { x: Int }; implement Foo { fn new(x: Int) -> Foo; fn greet(&self); }` |
| `interface Greeter { greet(): void }` | `type Greeter is protocol { fn greet(&self); };` |
| `class Impl implements Greeter` | `implement Greeter for Impl` |
| `array.map(f)`, `array.filter(p)` | `xs.iter().map(f).collect()`, `xs.iter().filter(p).collect()` |
| `async function / await` | `async fn` / `.await` (igual) |
| `Promise<T>` | `Future<Output=T>` |
| `Promise.all(p)` | `join_all(futures).await` |
| `Promise.race(p)` | `race(f1, f2).await` |
| `Map<K, V>` | `Map<K, V>` (igual) |
| `Set<T>` | `Set<T>` (igual) |
| `Array<T>`, `T[]` | `List<T>`, `[T; N]` para arrays fixos |
| `string`, `number`, `boolean` | `Text`, `Int` / `Float`, `Bool` |
| `null`, `undefined` | não existe `null`; use `Maybe<T>` |
| `T \| null`, `T \| undefined` | `Maybe<T>` |
| `any` | `unknown` — tipo topo, precisa ser estreitado |
| `unknown` | `unknown` (mesma intenção) |
| `never` | `!` — o tipo never |
| `keyof T`, `T[K]` | reflexão em tempo de compilação via `core.meta.contexts.TypeInfo` em uma `meta fn` |
| `as const` | `const NAME: T = ...;` no local da vinculação |
| `readonly` | `&T` — referências são imutáveis por padrão; use `&mut T` |
| `throw new Error("msg")` | `throw Error.new("msg")` (em uma fn declarada com `throws`) |
| `try / catch / finally` | `try { } recover { } finally { }` |
| `import { foo } from "bar"` | `mount bar.foo` (ou `mount bar.{foo, baz}`) |
| `export default` | `public fn / type / const` |
| `JSON.parse(s)` | `json.parse(&s) -> Result<JsonValue, JsonError>` (ou `parse_json(s) -> Result<Data, DataError>` com `Text` possuído) |
| `JSON.stringify(v)` | `json.stringify(&v)` (ou `json.stringify_pretty(&v)` / `data.to_json()`) |
| template literal `` `hi ${x}` `` | `f"hi {x}"` (literal de formato) |

---

## Tipos não são apenas documentação {#types-aren-t-just-documentation}

Em TypeScript, `x: number` é uma dica que o compilador verifica contra o
uso. Em Verum, `x: Int { self > 0 }` é uma **proposição** que o
solucionador SMT prova valer em cada ponto de chamada. O custo em tempo
de execução é o mesmo (zero — tudo é apagado), mas as garantias são
muito mais fortes.

Exemplo:

```verum
fn divide(a: Int, b: Int { self != 0 }) -> Int { a / b }

fn caller(x: Int) {
    divide(10, x);                            // erro: não é possível provar x != 0
    if x != 0 {
        divide(10, x);                        // OK; o fluxo estreita x
    }
}
```

---

## Sem `null` / `undefined` {#no-null-undefined}

Use `Maybe<T>`:

```verum
type User is { id: UserId, name: Text, email: Maybe<Text> };

match user.email {
    Maybe.Some(e) => send_to(&e),
    Maybe.None    => skip(),
}
```

O encadeamento opcional `?.` funciona da mesma forma:

```verum
let city = user.address?.city?.name;           // Maybe<Text>
let city_or_default = city.unwrap_or_default();
```

---

## Uniões discriminadas ↔ tipos soma {#discriminated-unions-sum-types}

TypeScript:

```ts
type Shape =
  | { kind: "circle"; radius: number }
  | { kind: "square"; side: number };
```

Verum:

```verum
type Shape is
    | Circle { radius: Float }
    | Square { side:   Float };

match shape {
    Shape.Circle { radius } => 3.14 * radius * radius,
    Shape.Square { side }   => side * side,
}
```

As variantes de Verum são sempre passíveis de casamento de padrões
exaustivo (sem necessidade de inspecionar strings `.kind`) e o compilador
rejeita casamentos não exaustivos.

---

## Classes ↔ type + implement {#classes-type-implement}

Não existem classes. Use um registro + bloco `implement`:

```verum
type Counter is { value: Int };

implement Counter {
    fn new() -> Counter { Counter { value: 0 } }
    fn inc(&mut self) { self.value += 1; }
    fn get(&self) -> Int { self.value }
}
```

`self` é explícito (`&self`, `&mut self`, `self`) — sem `this` oculto.

---

## Interfaces ↔ protocolos {#interfaces-protocols}

```verum
type Serializable is protocol {
    fn serialize(&self) -> Text;
};

implement Serializable for User {
    fn serialize(&self) -> Text {
        f"""{{"id": {self.id}, "name": "{self.name}"}}"""
    }
}
```

Interfaces podem estender outras interfaces — `extends Base1 + Base2`.

---

## Genéricos e tipos utilitários {#generics-utility-types}

- `<T>` — funciona da mesma forma.
- Restrições: `<T extends Serializable>` → `<T: Serializable>`.
- `<T extends Serializable & Clone>` → `<T: Serializable + Clone>`.
- **Restrições negativas**: `<T: Send + !Sync>` — sem equivalente em TS.
- **De ordem superior (higher-kinded)**: `<F<_>: Functor>` — o TS
  consegue simular algo parecido com tipos condicionais; Verum suporta
  diretamente.
- `keyof`, `typeof`, tipos mapeados → use reflexão em tempo de compilação via
  `core.meta.contexts.TypeInfo` (`TypeInfo.fields_of<T>()`,
  `TypeInfo.name_of<T>()`, etc.) dentro de uma `meta fn`. (As abreviações
  `@type_fields` e `@type_name` em posição de expressão não estão atualmente
  implementadas e são rejeitadas em tempo de compilação.)

---

## Async {#async}

Quase idêntico:

- `async function` → `async fn`.
- `await` → `.await` (pós-fixado).
- `Promise<T>` → `Future<Output = T>`.
- `Promise.all([p1, p2])` → `join_all([p1, p2]).await` ou
  `join(p1, p2).await` (retorna uma tupla).
- `Promise.race([p1, p2])` → `race(p1, p2).await`.

**Novo**: concorrência estruturada via `nursery { ... }` — sem avisos de
"unhandled rejection" porque o escopo de `nursery` garante que todo
filho seja aguardado ou cancelado.

---

## Módulos {#modules}

TypeScript ESM:

```ts example
import { foo, bar } from "./util";
export default class Foo { }
export const bar = 42;
```

Verum:

```verum
mount self.util.{foo, bar};

public type Foo is { ... };
public const BAR: Int = 42;
```

Sem exportações padrão — apenas exportações nomeadas. `self` para o módulo
atual; `super` para o módulo pai; `cog` para a raiz do cog atual.

---

## Tratamento de erros {#error-handling}

Sem exceções como mecanismo primário de erro:

```ts
// TypeScript
try {
    const x = JSON.parse(input);
    return process(x);
} catch (e) {
    return handleError(e);
}
```

```verum
// Verum: Result + `?`
fn load(input: &Text) -> Result<Output, JsonError> {
    let x = json.parse(input)?;
    process(x)
}

// Ou com try/recover ao misturar com `throws`:
fn load_or_default(input: &Text) -> Output {
    try { load(input)? }
    recover { _ => Output.default() }
}
```

---

## Ferramental {#tooling}

| TypeScript | Verum |
|---|---|
| `npm init` / `npm create` | `verum new` |
| `npm install` | `verum deps add <dep>` |
| `tsc --watch` | `verum watch` |
| `tsc` / `tsc --noEmit` | `verum build` / `verum check` |
| `jest` / `vitest` | `verum test` (conjunto de flags no estilo libtest) |
| `fast-check` | `@property` (integrado — tipos de refinamento alimentam o gerador) |
| `jest --coverage` | `verum test --coverage` (instrumenta contadores de função; exportação em disco ainda não implementada) |
| `jest-junit` | `verum test --format junit` (integrado) |
| `eslint` | `verum lint` |
| `prettier` | `verum fmt` |
| `tsconfig.json` | `Verum.toml` (também aceita `verum.toml`) |
| `package.json` | `Verum.toml` (mesmo arquivo) |

---

## Testes {#testing}

Testes vivem sob `tests/`, nunca ao lado do código-fonte. O executor
percorre o diretório, despacha por atributo (`@test`, `@property`,
`@test_case`) e relata cada um como uma entrada discreta:

```typescript
// jest
import { add } from './math';
import fc from 'fast-check';

test('add is commutative', () => {
    fc.assert(fc.property(fc.integer(), fc.integer(), (a, b) =>
        add(a, b) === add(b, a)
    ));
});

test.each([
    [0, 0, 0],
    [1, 2, 3],
])('%i + %i = %i', (a, b, expected) => {
    expect(add(a, b)).toBe(expected);
});
```

```verum
// Verum
@property
fn add_is_commutative(a: Int, b: Int) {
    assert_eq(add(a, b), add(b, a));
}

@test
@test_case(0, 0, 0)
@test_case(1, 2, 3)
fn add_table(a: Int, b: Int, expected: Int) {
    assert_eq(add(a, b), expected);
}
```

Mapeamentos notáveis:

- **Blocos `describe`** → divida em arquivos `tests/*.vr` separados.
- **`expect(...).toBe(...)`** → `assert_eq(left, right)`.
- **`expect(...).toBeCloseTo(x, digits)`** → `assert_approx_eq(a, b, tol)`.
- **`expect(fn).toThrow()`** → `catch_unwind(|| f())` e verifique se o `Result` é `Result.Err`. (`assert_panics` parece o correspondente mais próximo, mas não funciona atualmente — veja o guia de testes.)
- **`test.each(...)`** → `@test_case(...)` (um atributo por linha).
- **`fc.assert(fc.property(...))`** → `@property` em uma fn tipada.
- **`it.skip` / `xit`** → `@ignore(reason = "…")`.
- **`it.only`** → `verum test --filter <name> --exact`.

Saída de CI: `verum test --format junit > results.xml` substitui
diretamente o `jest-junit`. SARIF já vem integrado para GitHub Code
Scanning.

Referência completa: **[Ferramental → Testes](/pt-br/docs/tooling/testing)**.
Passo a passo: **[Tutoriais → Passo a passo de testes](/pt-br/docs/tutorials/testing-walkthrough)**.

---

## Primeiros obstáculos comuns {#common-first-pain-points}

1. **"Por que compilar?"** — Verum compila para binários nativos para
   obter desempenho previsível e habilitar garantias estáticas fortes.
2. **"Onde está o `any`?"** — `unknown` é o tipo topo; valores precisam
   ser estreitados via `match` ou `is` antes do uso. Não existe `any`
   propositalmente — ele anularia o sistema de tipos.
3. **"Onde está a tipagem estrutural?"** — Verum usa tipagem nominal
   por segurança. Dois registros estruturalmente idênticos são tipos
   diferentes. Escreva um bloco explícito
   `implement From<A> for B { fn from(value: A) -> B { ... } }` para converter
   explicitamente (o que também fornece `Into<B>` por meio da implementação
   geral padrão).
4. **"Onde está o encadeamento de métodos em strings?"** — `s.trim().to_uppercase().replace(&"A", &"B")`.
   Mesmo formato; alguns métodos recebem `&Text` onde TS recebe uma
   string simples.
5. **"Por que `List<T>` e não `T[]`?"** — `[T; N]` é um array de
   tamanho fixo; `List<T>` é o dinâmico. A distinção dual ("arrays vs.
   tuplas") é mais nítida do que em TS.

---

## Veja também {#see-also}

- **[Tour pela linguagem](/pt-br/docs/getting-started/tour)** — 10 minutos.
- **[Filosofia → honestidade semântica](/pt-br/docs/foundations/semantic-honesty)**
  — por que `List` e `Text`, e não `Vec` e `String`.
- **[Tipos de refinamento](/pt-br/docs/language/refinement-types)** — o
  recurso que o TS vem desejando silenciosamente.
