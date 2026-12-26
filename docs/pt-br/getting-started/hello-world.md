---
sidebar_position: 4
title: Olá, Mundo
description: Seu primeiro programa em Verum — o print canônico, um tipo de refinamento e SMT em ação.
locale: "pt-br"
canonicalId: "getting-started/hello-world"
canonicalSha256: "4f2acd12efc3ca86"
slug: "/pt-br/docs/getting-started/hello-world"
---

# Olá, Mundo {#hello-world}

Este é um exercício de cinco minutos. Ao final, você terá:

- Criado um projeto.
- Executado um programa em Verum.
- Visto tipos de refinamento e o solucionador SMT em ação.
- Compreendido o formato de um arquivo típico em Verum.

**Pré-requisito:** [Instalação](/pt-br/docs/getting-started/installation) —
você precisa que `verum --version` funcione.

## Crie um projeto {#create-a-project}

`verum new` pergunta qual perfil de linguagem usar — o Verum possui três
(`application`, `systems`, `research`) que escolhem diferentes configurações
padrão de verificação e segurança. Passe `--profile` para responder de imediato:

```bash
$ verum new hello --profile application
         --> Creating binary project: hello (Application)
         --> Initializing git repository

    Finished Created hello project

Project configuration:
  Language profile: Application
  Profile details:  No unsafe, refinements + runtime checks (80% users)
  Template:         binary

Next steps:
  cd hello
  verum build
  verum run

$ cd hello
$ ls
benches  examples  README.md  src  tests  verum.toml
```

A estrutura gerada oferece:

- **`verum.toml`** — o manifesto do pacote (também aceito como
  `Verum.toml`). Nome do cog, versão, dependências, padrões de
  verificação, perfis de compilação e configurações de tempo de execução.
- **`src/main.vr`** — o ponto de entrada (para binários) ou
  `src/lib.vr` (para bibliotecas).
- **`tests/`**, **`benches/`**, **`examples/`** — subárvores padrão
  reconhecidas automaticamente pelo sistema de compilação.

Escolha o perfil adequado ao projeto:

| Perfil         | Padrões                                               |
|----------------|-------------------------------------------------------|
| `application`  | sem blocos `unsafe`, refinamentos + verificações em tempo de execução, seguro por padrão (recomendado) |
| `systems`      | blocos `unsafe` e `&unsafe T` permitidos, controle manual de memória, FFI habilitado |
| `research`     | tipos dependentes + provas formais + verificação SMT  |

Consulte [Estrutura do Projeto](/pt-br/docs/getting-started/project-structure) para
o esquema completo do manifesto.

## O programa padrão {#the-default-program}

`src/main.vr` (conforme gerado pelo perfil `application`):

```verum
// hello — aplicação Verum
// Perfil: application (seguro por padrão, sem @unsafe)

mount core.base.{List, Text, Maybe};

fn main() {
    let greeting: Text = "Hello from hello!";
    print(greeting);

    // Tipos semânticos: List (não Vec), Text (não String), Maybe (não Option)
    let items: List<Int> = [1, 2, 3, 4, 5];
    let sum = items.fold(0, |acc, x| acc + x);
    print(f"Sum: {sum}");
}
```

Vale observar duas coisas:

1. **`print` é uma função**, não uma macro. Sem `!`, sem `println!`.
   A saída padrão faz parte de um pequeno conjunto de operações embutidas que
   não precisam de um contexto explícito — consulte
   [reference/builtins](/pt-br/docs/reference/builtins) para a lista completa.
2. **Dependências de contexto são explícitas.** Quando a sua função precisa
   de um banco de dados, de um logger, de um relógio ou de qualquer outro
   recurso além dos embutidos, você declara isso: `fn handle(...) using [Database, Logger, Clock]`.
   Sem globais, sem `@Autowired`. O capítulo sobre o
   [sistema de contextos](/pt-br/docs/language/context-system) cobre todas as
   regras de propagação.

## Compile e execute {#build-and-run}

```bash
$ verum run --interp
Interpreting /path/to/hello/src/main.vr
Hello from hello!
Sum: 15
```

`--interp` (abreviação de `--tier interpret`) compila para bytecode VBC e o
executa imediatamente sem vincular um executável nativo. Embora `verum new`
liste `verum build` e `verum run` como próximos passos, começar com `--interp`
pula a compilação LLVM AOT inicial quando você só quer retorno rápido. A CLI
também relata o tempo decorrido, que depende da sua máquina e do programa.

Sem um modo explícito, a execução do projeto segue `[codegen].tier`
no manifesto; o padrão é `"aot"`. Use `verum run --aot` para compilar e
executar um binário nativo, ou compile um para execução posterior:

```bash
$ verum build --release
$ ./target/release/hello
Hello from hello!
Sum: 15
```

O perfil release habilita otimizações e desabilita asserções de depuração
por padrão. Para remover símbolos do executável, solicite o stripping
explicitamente:

```bash
verum build --release --strip
```

O tamanho do binário e o tempo de execução dependem do programa, do alvo e
da configuração de compilação. Meça as cargas de trabalho que você pretende
implantar.

## Brinque com uma string de formatação {#play-with-a-format-string}

Strings de formatação usam `f"..."`:

```verum
fn main() {
    let name = "Verum";
    let version = 1;
    print(f"Hello, {name} v{version}!");
}
```

Saída:

```
Hello, Verum v1!
```

A interpolação dentro de `f"..."` realiza verificação de tipos em cada expressão;
`{name}` e `{version}` são ambos inferidos e convertidos com suas implementações
de `Display`. Consulte
[language/tagged-literals](/pt-br/docs/language/tagged-literals) para a
gramática completa de literais formatados, incluindo especificadores no estilo
`{value:04}`.

## Adicionando um tipo de refinamento {#adding-a-refinement-type}

Tipos de refinamento anexam um predicado a um tipo. Todo valor deve
satisfazê-lo — verificado em tempo de compilação.

Atualize `src/main.vr`:

```verum
type Greeting is Text { !self.is_empty() && self.len() < 100 };

fn greet(name: Text { self.len() <= 50 }) -> Greeting {
    let msg = f"Hello, {name}!";
    print(msg);
    msg
}

fn main() {
    greet("World");
    greet("Verum");
}
```

`Greeting` é um `Text` restringido por um predicado de refinamento, e `name`
é limitado a `self.len() <= 50`. Limitar o parâmetro de entrada é o que torna
o contrato de retorno provável: com um `Text` arbitrário e ilimitado,
`"Hello, " + name + "!"` poderia exceder 100 bytes e nenhum solucionador
conseguiria provar `Greeting`. Com `name.len() <= 50`, todo valor de retorno
tem comprimento entre 8 e 58, de modo que `!self.is_empty() && self.len() < 100`
sempre se sustenta.

Quando um refinamento recai no fragmento decidível do solucionador, o backend
SMT descarrega a obrigação estaticamente e **nenhuma verificação em tempo de
execução é emitida**. Sob o perfil `application`, qualquer verificação que o
solucionador não consiga descarregar estaticamente recorre a uma asserção em
tempo de execução.

## Vendo o compilador rejeitar um refinamento impossível {#seeing-the-compiler-reject-an-impossible-refinement}

Use `verum verify` para descarregar obrigações de refinamento por meio do
backend SMT. Experimente um refinamento que o compilador pode refutar
claramente:

```verum
type Positive is Int { self > 0 };

fn return_zero() -> Positive {
    0            // ERRO DE COMPILAÇÃO: 0 não satisfaz {self > 0}
}

fn main() {
    let x: Positive = return_zero();
    print(f"x = {x}");
}
```

```bash
$ verum verify src/main.vr
         --> Verifying src/main.vr
error<E500>: refinement constraint failed: {… > 0}
  --> src/main.vr:4:5
  │
2 │ 
3 │ fn return_zero() -> Positive {
4 │     0
  │     ^
5 │ }
6 │ 
  │
error: compilation failed with 1 error
```

`verum build` no perfil `application` recorre a verificações em tempo de
execução para refinamentos que a verificação estática não consegue despachar.
O ponto de entrada separado `verum verify` executa o pipeline SMT dedicado —
roteado através de `verum_smt::SmtBackendSwitcher`, que escolhe um adaptador ou
um portfólio com base na combinação de teorias do predicado. Refinamentos que
o solucionador prova são apagados em tempo de execução; refinamentos que ele
não consegue descarregar viram asserções em tempo de execução sob `application`.

Para refinamentos sobre entradas ilimitadas (por exemplo, limitar superiormente
o comprimento de uma f-string formada a partir de um parâmetro `Text` arbitrário),
a capacidade SMT depende de o predicado se encaixar no fragmento decidível do
solucionador escolhido. Consulte
[verification/gradual-verification](/pt-br/docs/verification/gradual-verification)
para a matriz de decisão completa.

## Adicionando um teste {#adding-a-test}

`verum new` já criou `tests/main_test.vr` com dois testes iniciais
(`test_example`, `test_semantic_types`) — eles são executados junto com os que
você adicionar agora, então não se surpreenda ao ver quatro testes em vez de
dois. Crie `tests/greet_test.vr`. Um arquivo de teste não precisa de `mount`
para o cog ao qual pertence; `greet` está no escopo porque o teste faz parte
do mesmo cog:

```verum
@test
fn greet_returns_non_empty() {
    let result = greet("Verum");
    assert(!result.is_empty());
    assert(result.len() < 100);
}

@test
fn greet_includes_name() {
    let result: Text = greet("Alice");
    assert(result.contains("Alice"));
}
```

Execute os testes:

```bash
$ verum test
     Testing hello v0.1.0 (aot)

running 4 tests (tier=aot, threads=2)
test greet_test::greet_returns_non_empty ... ok (…)
test greet_test::greet_includes_name ... ok (…)
test main_test::test_example ... ok (…)
test main_test::test_semantic_types ... ok (…)

test result: ok. 4 passed; 0 failed; 0 ignored; 4 total; finished in …
```

`verum test` compila e executa cada teste como um binário nativo — o `tier=aot`
no cabeçalho — de modo que a primeira execução paga uma compilação AOT por
teste. As durações são omitidas aqui porque são dominadas por essa compilação e
pela sua máquina.

:::note{title="Por que `let result: Text` no segundo teste"}

`greet` retorna `Greeting`, um refinamento de `Text`. Chamar `.contains`
nesse valor passa pelo despacho de métodos AOT, que atualmente perde o
tipo base e aborta — `verum test` executa em `tier=aot` por padrão, portanto
o teste falharia ali enquanto passaria no interpretador. Vincular por meio do
tipo base evita isso. `.len()` e `.is_empty()` no mesmo valor não são
afetados, razão pela qual o primeiro teste não precisa de anotação.

:::

`@test` marca uma função como um teste. Os testes executam em paralelo por
padrão; consulte [tooling/cli](/pt-br/docs/tooling/cli) para filtragem de
testes e opções.

## O que você acabou de fazer {#what-you-just-did}

Você:

- Criou um projeto com `verum new`.
- Chamou o embutido do compilador `print` (que não exige cláusula `using [...]`)
  e viu como dependências de tempo de execução como `FileSystem`, `Logger` ou um
  contexto `IO` personalizado são declaradas explicitamente com `using [...]`
  quando uma função precisa delas.
- Escreveu uma função verificada por tipo de refinamento com uma entrada limitada
  para que seu invariante de retorno seja provável.
- Viu `verum verify` rejeitar um refinamento insatisfatível com um erro em
  tempo de compilação.
- Escreveu e executou testes.

Esse é o formato completo do dia a dia em Verum. Todo programa:

1. Mantém embutidos como `print` concisos enquanto declara dependências externas
   de tempo de execução explicitamente com contextos `using [...]` (separados de
   propriedades computacionais inferidas em tempo de compilação, como `IO` ou `Pure`).
2. Anexa invariantes a tipos (refinamentos) e a funções (`requires` / `ensures`).
3. Deixa o compilador verificar o que o verificador estático consegue provar; o
   SMT descarrega o restante.
4. Recorre a asserções em tempo de execução apenas onde as provas ainda não
   foram escritas.

## Próximos passos {#next}

- **[Modelo Mental e Pedra de Roseta](/pt-br/docs/getting-started/mental-model)** —
  mapa de sintaxe lado a lado a partir de Rust, TypeScript, Go e C++ mais as
  cinco principais mudanças de paradigma.
- **[Tour pela Linguagem](/pt-br/docs/getting-started/tour)** — o restante da
  linguagem em dez minutos.
- **[Estrutura do Projeto](/pt-br/docs/getting-started/project-structure)** —
  `verum.toml`, módulos, pacotes cog e organização de workspaces.
- **[Tutorial de ferramenta CLI tipada](/pt-br/docs/tutorials/cli-tool)** — construa
  um programa pequeno e real do zero (30 min).
- **[Princípios de Engenharia](/pt-br/docs/foundations/principles)** — os dez
  princípios de engenharia que moldam cada decisão do Verum.
