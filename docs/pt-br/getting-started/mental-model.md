---
sidebar_position: 3
title: Modelo Mental e Pedra de Roseta
description: "Vindo de Rust, TypeScript, Go ou C++ — mapa de sintaxe lado a lado e as cinco principais mudanças de paradigma em Verum."
locale: "pt-br"
canonicalId: "getting-started/mental-model"
canonicalSha256: "832cc84ad849ebd6"
slug: "/pt-br/docs/getting-started/mental-model"
---

# Modelo Mental e Pedra de Roseta {#mental-model-rosetta-stone}

Se você já escreve Rust, TypeScript, Go ou C++, conhece quase todo o
fluxo de controle e a modelagem de dados de Verum. A maneira mais rápida
de se tornar produtivo é mapear a sintaxe superficial uma única vez e
entender cinco pontos em que o Verum faz deliberadamente uma escolha de
design diferente.

## Início rápido {#quick-start}

Veja a sintaxe unificada `type ... is` do Verum (newtype, registro, tipo soma),
coleções semânticas (`List`, `Text`), o teste de padrão `is` e a interpolação
`f"..."` em um único programa executável:

```verum
type UserId is (Int);

type Account is {
    id: UserId,
    name: Text,
    roles: List<Text>,
};

type Access is Granted | Denied(Text);

fn check_admin(a: &Account) -> Access {
    if a.roles.contains(&"admin") {
        Access.Granted
    } else {
        Access.Denied(f"{a.name} lacks admin role")
    }
}

fn main() {
    let acct = Account {
        id: UserId(101),
        name: "Ada",
        roles: List.from(["admin", "reviewer"]),
    };
    assert(check_admin(&acct) is Access.Granted);
    print(f"mental-model ok: id={acct.id.0}, name={acct.name}");
}
```

## Pedra de Roseta da sintaxe lado a lado {#side-by-side-syntax-rosetta-stone}

O Verum usa **uma única forma unificada `type ... is`** para registros,
tipos soma, newtypes, refinamentos e protocolos, **nomes semânticos**
para coleções fundamentais (`List`, `Map`, `Text`), **nenhuma macro com
sufixo `!`** e **construções em tempo de compilação prefixadas por `@`**.

| Conceito | Rust | TypeScript | Go | Verum |
|----------|------|------------|----|-------|
| Registro / struct | `struct Point { x: f64, y: f64 }` | `type Point = { x: number; y: number }` | `type Point struct { X, Y float64 }` | `type Point is { x: Float, y: Float };` |
| Tipo soma / união marcada | `enum Opt<T> { None, Some(T) }` | `type Opt<T> = { tag: "none" } \| { tag: "some"; v: T }` | struct / interface marcada | `type Opt<T> is None \| Some(T);` |
| Protocolo / trait / interface | `trait Show { fn show(&self) -> String; }` | `interface Show { show(): string }` | `type Show interface { Show() string }` | `type Show is protocol { fn show(&self) -> Text; };` |
| Bloco de implementação | `impl Show for Point { ... }` | `class Point implements Show { ... }` | receptor implícito `func (p Point) Show() string` | `implement Show for Point { ... }` |
| Genéricos e restrições | `fn dup<T: Clone>(x: &T) -> T` | `function dup<T extends Cloneable>(x: T): T` | `func Dup[T any](x T) T` | `fn dup<T: Clone>(x: &T) -> T` |
| Listas, mapas e texto | `Vec<T>`, `HashMap<K, V>`, `String` | `T[]`, `Map<K, V>`, `string` | `[]T`, `map[K]V`, `string` | `List<T>`, `Map<K, V>`, `Text` |
| Alocação no heap | `Box::new(x)` | GC automático | GC automático / `&T{}` | `Heap.new(x)` |
| Interpolação de strings | `format!("x={x}")` | `` `x=${x}` `` | `fmt.Sprintf("x=%v", x)` | `f"x={x}"` |
| Valores opcionais e falíveis | `Option<T>`, `Result<T, E>` | `T \| null`, exceções | `(*T, bool)`, `(T, error)` | `Maybe<T>`, `Result<T, E>` |
| Importações e raiz do pacote | `use foo::bar::Baz;`, `crate::...` | `import { Baz } from "./foo/bar"` | `import "foo/bar"` | `mount foo.bar.Baz;`, `cog....` |
| Visibilidade | `pub fn`, `pub(crate)` | `export function` | inicial maiúscula `Exported` | `public fn`, `public(cog)` |
| Atributos de compilação | `#[derive(Clone, Eq)]`, `#[cfg(...)]` | decoradores / plugins de build | struct tags / `//go:build` | `@derive(Clone, Eq)`, `@cfg(...)` |
| Impressão e asserções | `println!("{x}")`, `assert_eq!(a, b)` | `console.log(x)`, `assert.strictEqual(a, b)` | `fmt.Println(x)`, `t.Fatalf(...)` | `print(f"{x}")`, `assert_eq(a, b)` |

:::tip{title="Vindo de C++"}
Mapeie `struct` e `std::variant` para `type ... is`, `std::vector` / `std::unordered_map` / `std::string` para `List<T>` / `Map<K, V>` / `Text`, `std::unique_ptr<T>` para `Heap<T>` e os `concept`s de C++20 para `protocol`s. A limpeza ao sair do escopo usa instruções explícitas `defer` e `errdefer`; referências seguras usam por padrão `&T` verificado por geração, enquanto ponteiros brutos (`*const T`, `*mut T`) permanecem disponíveis dentro de blocos `unsafe` sob o perfil `systems`.
:::

## As cinco mudanças de paradigma {#the-five-paradigm-shifts}

### 1. Cópia por padrão, `affine` e `linear` opcionais {#1-copy-by-default-opt-in-affine-and-linear}

Valores comuns em Verum são **irrestritos** — passar um registro ou um
número de um lado para o outro não desencadeia brigas com o verificador de
empréstimos no primeiro dia. Quando um tipo modela um recurso real de uso
único, como um descritor de arquivo, guarda de trava, socket ou transação de
banco de dados, adote regras subestruturais na própria declaração `type`:

```verum
type Point is { x: Float, y: Float };          // irrestrito: copie/use livremente
type affine FileHandle is { fd: Int };         // no máximo uma vez: somente movimentação, pode ser descartado
type linear Transaction is { tx_id: Int };     // exatamente uma vez: deve ser consumido
```

- **`affine`** evita duplicação acidental (como os tipos somente de
  movimentação do Rust), ao mesmo tempo em que ainda permite que um valor seja
  descartado.
- **`linear`** vai um passo além: o compilador rejeita qualquer caminho de
  controle que descarte o valor sem passá-lo a uma função consumidora como
  `commit(tx)` ou `rollback(tx)`.
- A linearidade propaga-se automaticamente através de registros e tipos soma
  que contenham o valor, e o empréstimo (`&handle`) nunca consome o proprietário.

Consulte [Tipos lineares e afins](/pt-br/docs/language/linearity) e
[Modelo de memória](/pt-br/docs/language/memory-model).

### 2. Referências em três níveis (`&T` → `&checked T` → `&unsafe T`) {#2-three-tier-references-t-checked-t-unsafe-t}

A segurança de memória em Verum baseia-se em **CBGR (Referências Geracionais
Baseadas em Capacidades)** em vez de anotações de tempo de vida obrigatórias
em toda assinatura. Você escolhe quanta verificação cada referência carrega:

| Nível | Sintaxe | Sobrecarga-alvo | Como a segurança é estabelecida |
|-------|---------|-----------------|---------------------------------|
| Nível 0 (padrão) | `&T`, `&mut T` | `< 15 ns` | Verificação de geração na desreferência; sem necessidade de anotações de tempo de vida. |
| Nível 1 | `&checked T` | `0 ns` | A análise de escape prova estaticamente que o referente vive mais do que a referência. |
| Nível 2 | `&unsafe T` | `0 ns` | Prova manual de segurança exigida dentro de código `unsafe` (perfil `systems`). |

Escreva `&T` comum primeiro. Quando o profiling identificar um laço interno
crítico, promova as referências provadas para `&checked T` sem reescrever suas
estruturas de dados em torno de parâmetros de tempo de vida, e reserve
`&unsafe T` para fronteiras de FFI de baixo nível ou alocadores.

Consulte [Referências e CBGR](/pt-br/docs/language/references) e
[Internos do CBGR](/pt-br/docs/architecture/cbgr-internals).

### 3. Contextos (`using [...]`) vs propriedades computacionais {#3-contexts-using-vs-computational-properties}

O Verum separa a **injeção de dependências em tempo de execução** do
**rastreamento de efeitos colaterais em tempo de compilação** em dois
mecanismos distintos:

| Mecanismo | Sintaxe | O que rastreia | Fase |
|-----------|---------|----------------|------|
| **Sistema de contextos** | `context`, `provide`, `using [...]` | Dependências intercambiáveis em tempo de execução (`Database`, `Logger`, `Clock`, `FileSystem`, serviços personalizados) | Tempo de execução (DI explícita) |
| **Propriedades computacionais** | Inferidas automaticamente (`Pure`, `IO`, `Async`, `Fallible`, `Mutates`) | Efeitos colaterais observados no corpo de uma função e nos seus chamados | Tempo de compilação (`0 ns` de custo em execução) |

```verum
context Logger {
    fn info(msg: Text);
}

fn process_order(id: Int) using [Logger] {
    Logger.info(f"processing order {id}");
}
```

Quem chama fornece a implementação concreta via `provide` (por exemplo, um
logger estruturado real em produção ou um espião em memória em um teste de
unidade). Embutidos do compilador como `print`, `assert` e `panic` não exigem
uma cláusula `using [...]`.

:::info{title="Por que Verum não possui efeitos algébricos"}
O Verum intencionalmente **não** possui efeitos algébricos nem continuações
delimitadas retomáveis, e nunca se refere a propriedades computacionais como
"efeitos". Separar a DI explícita em tempo de execução (`using [...]`) das
propriedades computacionais inferidas mantém as pilhas de chamadas previsíveis
para a geração de código nativo AOT, elimina transferências de controle não locais
ocultas e oferece às equipes um modelo mental direto: `using [...]` lista *quais
serviços devem ser fornecidos*, enquanto as propriedades computacionais descrevem
*o que a função faz*.
:::

Consulte [Sistema de contextos](/pt-br/docs/language/context-system).

### 4. Verificação gradual (`check` → `verify` → `run --tier`) {#4-gradual-verification-check-verify-run-tier}

A verificação em Verum é opcional por tipo e por função. Você não precisa de
provas formais para começar a entregar código:

1. **Verifique tipos rapidamente (`verum check`)** — itere com registros,
   tipos soma e protocolos comuns.
2. **Adicione refinamentos e contratos (`verum verify`)** — restrinja
   invariantes de domínio com refinamentos `{ self > 0 }` ou cláusulas
   `requires` / `ensures` e descarregue-os pelo pipeline SMT do Verum onde a
   corretude for essencial.
3. **Escolha seu nível de execução (`verum run --tier`)** — execute
   imediatamente no interpretador de bytecode VBC (Nível 0) ou compile para
   código de máquina nativo via LLVM AOT (Nível 1):

```bash
verum check app.vr                     # verificação rápida de tipos
verum verify app.vr                    # descarrega refinamentos e contratos via SMT
verum run --tier interpret app.vr      # Nível 0: interpretador VBC (atalho: --interp)
verum run --tier aot app.vr            # Nível 1: binário nativo LLVM (atalho: --aot)
```

Comece com verificações em tempo de execução no perfil `application`, promova
módulos críticos para `@verify(static)` ou `@verify(formal)` e escale para
`@verify(certified)` apenas nas fronteiras que justificam certificados de prova.

Consulte [Verificação gradual](/pt-br/docs/verification/gradual-verification) e
[Níveis de tempo de execução](/pt-br/docs/architecture/runtime-tiers).

### 5. A pegadinha das 54 palavras-chave não vinculáveis {#5-the-54-unbindable-keywords-gotcha}

A especificação da linguagem Verum reserva apenas **3 palavras-chave centrais**
(`let`, `fn`, `is`), mantendo a maior parte do vocabulário gramatical contextual.
Na prática, porém, o parser atualmente rejeita **54** tokens de palavras-chave
em posições de vinculação de variáveis.

Vincular palavras cotidianas em inglês como `view`, `checked`, `match`, `in`,
`as`, `async`, `move`, `with`, `type`, `try`, `defer`, `static`, `const`,
`unsafe`, `public`, `private`, `mount`, `extern`, `unknown`, `typeof`,
`affine`, `linear`, `tensor`, `throws`, `finally`, ou palavras de fluxo de
controle (`if`, `else`, `for`, `while`, `loop`, `break`, `continue`, `return`)
produz `error<E071>`:

```verum
let view = get_slice();       // error<E071>: 'view' is a reserved keyword
let checked = validate(x);    // error<E071>: 'checked' is a reserved keyword

let slice_view = get_slice(); // OK
let is_checked = validate(x); // OK
```

Além disso, `mut`, `ref`, `self`, `Self`, `true` e `false` não podem ser
usados como nomes de variáveis. Sempre que encontrar `E071`, renomeie a
vinculação para um substantivo mais específico ou acrescente um sublinhado ao
final (`view_`).

Consulte a [Referência de palavras-chave](/pt-br/docs/reference/keywords) para
a classificação gramatical completa e [Diagnósticos](/pt-br/docs/reference/diagnostics)
para explicações dos erros.

## Para onde ir agora {#where-to-go-next}

- **[Sua Primeira Hora](/pt-br/docs/getting-started/first-hour)** — abra o
  Studio, execute um programa e um script e verifique um contrato limitado de
  ponta a ponta.
- **[Olá, Mundo](/pt-br/docs/getting-started/hello-world)** — crie a estrutura de
  um projeto com `verum new`, prove um tipo de refinamento e execute testes.
- **[Tour pela Linguagem](/pt-br/docs/getting-started/tour)** — percorra tipos,
  protocolos, contextos, concorrência, verificação e metaprogramação.
- **Guias de migração de linguagens:**
  - [Migrando do Rust](/pt-br/docs/migrating/from-rust)
  - [Migrando do TypeScript](/pt-br/docs/migrating/from-typescript)
  - [Migrando do Go](/pt-br/docs/migrating/from-go)
- **[Visão Geral da Biblioteca Padrão](/pt-br/docs/stdlib/overview)** — explore
  coleções, E/S, redes, concorrência e módulos de verificação.
