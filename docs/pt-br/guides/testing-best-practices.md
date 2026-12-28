---
sidebar_position: 7
title: Boas práticas de teste
description: "Documentação do Verum: Boas práticas de teste."
locale: "pt-br"
canonicalId: "guides/testing-best-practices"
canonicalSha256: "adf314482f8984ee"
slug: "/pt-br/docs/guides/testing-best-practices"
---

# Boas práticas de teste {#testing-best-practices}

Um guia abrangente para escrever suítes de testes sustentáveis, rápidas e
*confiáveis* em Verum. Cada recomendação aqui corresponde ao executor de
testes — todos os atributos, asserções e sinalizadores de CLI mostrados
nos exemplos têm suporte de `verum test` e `verum bench`.

:::tip{title="Baseado no executor de testes do verum"}
Todas as chamadas de asserção, atributos e sinalizadores de CLI mostrados
abaixo correspondem à implementação do executor em `test.rs`, `property.rs`
e `bench.rs`, juntamente com `core/base/panic.vr`. Mocks baseados em contexto
usam vinculações padrão com `provide` e implementações falsas definidas pelo
usuário.
:::

Para a interface voltada ao usuário (comandos, formatos de saída, banco de
regressões), veja **[Ferramentas → Testes](/pt-br/docs/tooling/testing)** e
**[Ferramentas → Testes de propriedade](/pt-br/docs/tooling/property-testing)**.
Esta página trata de *como usá-los bem*.

## Início rápido {#quick-start}

Mantenha as verificações unitárias determinísticas e orientadas a tabela com as
funções integradas `assert_eq` e `assert_ne` do Verum:

```verum
fn normalize_tag(raw: &Text) -> Text {
    raw.trim().to_lowercase()
}

fn main() {
    // Table-driven cases verify boundary inputs deterministically
    let cases = List.from([
        ("  Alpha ", "alpha"),
        ("BETA", "beta"),
        ("v1.0", "v1.0"),
    ]);
    for pair in &cases {
        assert_eq(normalize_tag(&pair.0), pair.1);
    }
    assert_ne(normalize_tag(&"alpha"), "beta");
    print(f"testing-bp ok: cases={cases.len()}");
}
```

## Em resumo {#tl-dr}

1. Prefira `@property` a `@test` sempre que a função receber entradas
   tipadas — geradores guiados por refinamentos oferecem cobertura gratuita.
2. Uma asserção por caminho de teste; deixe o relatório por teste do *harness*
   indicar qual caminho falhou.
3. Marque testes lentos com `@ignore("…")` em vez de comentá-los —
   `--include-ignored` os mantém executáveis.
4. Use `@test_case` para testes orientados a tabela; resista a usar um laço
   `for` dentro de um único teste — um sufixo `[N]` fornece endereços de
   falha precisos.
5. Proteja comparações de ponto flutuante com `assert_approx_eq`. Sempre.
6. Faça commit de `target/test/pbt-regressions.json` — isso torna falhas
   intermitentes permanentes e o CI evita que cada uma aconteça novamente.
7. O nível padrão é AOT por um bom motivo; `--interp` serve para iteração
   rápida no ciclo interno, `--aot` para a compilação que o usuário vai executar.
8. Prefira `--format junit` no CI; pretty/terse para humanos. JSON serve para
   quando você quiser um painel personalizado.

## Nomenclatura, organização e escopo {#naming-layout-scope}

### Onde os arquivos ficam {#where-files-live}

```
my_cog/
├── src/
│   └── lib.vr           # código de produção
├── tests/
│   ├── arith.vr         # um arquivo .vr por área coesa
│   ├── parser.vr
│   └── fixtures/        # arquivos dourados (golden files), snapshots, fixtures JSON
└── verum.toml
```

`verum test` percorre `tests/*.vr` recursivamente. Cada arquivo é analisado
e compilado de forma independente. O nome base do arquivo torna-se o rótulo
do módulo na saída dos testes: `tests/arith.vr` → `arith::test_name`.

### Nomenclatura de testes {#naming-tests}

Escolha nomes que se leiam como afirmações *sobre o sistema*, e não comandos
*para o executor de testes*:

```verum
// bom — lê-se como uma afirmação
@test fn empty_list_has_length_zero() { … }
@test fn cache_invalidates_on_write() { … }

// evite — repete o óbvio
@test fn test_list() { … }
@test fn check_thing() { … }
```

Agrupe afirmações relacionadas em um mesmo arquivo. Um único nome de teste
escondido em um mar de testes não relacionados é difícil de encontrar depois.

### Uma responsabilidade por arquivo {#one-concern-per-file}

Se `tests/parser.vr` passar de ~20 testes cobrindo responsabilidades disjuntas
(por exemplo, analisador léxico + analisador sintático + comparação de AST),
divida-o. O executor compila com granularidade por arquivo; arquivos menores
iteram mais rápido a cada edição.

## Asserções — escolha a certa {#assertions-pick-the-right-one}

| Situação | Asserção |
|----------|----------|
| Predicado booleano | `assert(cond, "msg")` |
| Igualdade em tipos `Eq` | `assert_eq(left, right)` |
| Desigualdade | `assert_ne(a, b)` |
| Comparação de ponto flutuante | `assert_approx_eq(a, b, tol)` |
| Verificação de intervalo | `assert_between(v, lo, hi)` |
| Lista em ordem crescente | `assert_is_sorted(&xs)` |
| Pertinência | `assert_contains(&xs, &needle)` |
| Esperando um pânico | `catch_unwind(\|\| risky())` (de `core.base.panic`) |
| Sucesso de Optional/Result | `assert_some(opt)`, `assert_ok(res)` |
| Falha de Optional/Result | `assert_none`, `assert_err` |

Um terceiro literal de string em `assert_eq` ou `assert_ne` fornece à falha
uma mensagem específica para o teste.

### Comparação de ponto flutuante — o erro que você nunca deve cometer {#float-comparison-the-one-bug-to-never-write}

```verum
// Errado. 0.1 + 0.2 != 0.3 em IEEE 754. Este teste falha em CPUs reais.
@test fn add() { assert_eq(0.1 + 0.2, 0.3); }

// Certo.
@test fn add() { assert_approx_eq(0.1 + 0.2, 0.3, 1e-12); }
```

A tolerância padrão é `1e-9`; aperte ou afrouxe por teste com base no erro
esperado da operação.

### Mensagens personalizadas — diga o que está errado, não o que falhou {#custom-messages-say-what-s-wrong-not-what-failed}

```verum
// ruído — a macro de asserção já informa que X != Y
assert_eq(a, b, "values not equal");

// sinal — agora sei por que isso pode ter acontecido
assert_eq(a, b, f"after compaction we expected idempotent merge: {a} vs {b}");
```

## `@test` vs. `@property` — uma árvore de decisão {#test-vs-property-a-decision-tree}

```
A função recebe parâmetros tipados que correspondem a geradores de PBT
(Bool, Int, Int refinado, Float, Text, Maybe, Result, List, Ordering, tuplas)?
├── Sim
│   ├── A propriedade é "para TODAS as entradas no domínio X, P vale"? → @property
│   ├── Apenas alguns casos específicos?                                  → @test_case (parametrizar)
│   └── Um único caso escolhido manualmente?                            → @test
└── Não (mutação de estado, limitado por I/O, assíncrono, tipo personalizado sem suporte de PBT)
    └── @test
```

**Exemplos:**

```verum
// afirmação sobre todos os inteiros — @property
@property
fn add_commutes(a: Int, b: Int) {
    assert_eq(a + b, b + a);
}

// casos extremos escolhidos manualmente — @test_case aceita literais escalares (Int, Float, Bool, Text)
@test
@test_case(0, 0, 0)
@test_case(1, 2, 3)
@test_case(9223372036854775807, 1, -9223372036854775808)   // Int.MAX + 1 dá a volta para Int.MIN
fn wrapping_add_cases(a: Int, b: Int, expected: Int) {
    assert_eq(a.wrapping_add(b), expected);
}

// mutação de estado, sem parâmetros — @test simples
@test
fn cache_grows_with_writes() {
    let mut c: LruCache<Text, Int> = LruCache.new(16);
    c.insert("a", 1);
    c.insert("b", 2);
    assert_eq(c.len(), 2);
}
```

## Testes de propriedade — projetando para redução (*shrinking*) {#property-tests-designing-for-shrinking}

O *harness* reduz cada contraexemplo ao mínimo. Para obter reduções úteis,
escreva propriedades de modo que **entradas menores que falham continuem
sendo válidas**:

```verum
// Bom — todo Int é uma entrada válida, reduz livremente.
@property fn double_is_even(x: Int) { assert((x * 2) % 2 == 0); }

// Ruim — a propriedade só dispara para listas não vazias; o redutor não consegue
// reduzir xs até [] por causa do retorno antecipado, então as falhas caem em
// qualquer tamanho que o RNG sorteou, não no menor que falha.
@property fn first_unique(xs: List<Int>) {
    if xs.is_empty() { return; }
    let head = xs[0];
    assert_eq(xs.iter().filter(|x| *x == head).count(), 1);
}

// Bom — construa uma lista não vazia a partir de um elemento inicial separado e uma cauda
// para que toda entrada gerada seja válida e `tail` reduza livremente para [].
@property fn first_unique(head: Int, tail: List<Int>) {
    let mut xs = [head];
    for x in tail.iter() { xs.push(*x); }
    assert_eq(xs[0], head);
}
```

Em caso de dúvida, execute `verum test --filter your_prop` duas vezes e
observe as sementes no banco de regressões. Se falhas repetidas reduzirem
para o mesmo valor mínimo, sua propriedade está bem formada.

### Escolhendo `runs` e `seed` {#picking-runs-and-seed}

```verum
// Padrão — executa `[test].proptest_cases` (256 por padrão).
@property fn fast(x: Int) { … }
```

Configure a contagem de casos e a semente determinística de repetição em
`verum.toml` (`[test].proptest_cases` e `[test].property_seed = "0x..."`)
ou via substituições na CLI (`-Z test.proptest_cases=10000`,
`-Z test.property_seed=0xDEADBEEFCAFEBABE`). (Argumentos nomeados por teste,
como `@property(runs = ...)` ou `@property(seed = ...)`, atualmente não são
analisados pelo manipulador de argumentos de atributo e são ignorados em
tempo de execução.)

## `@test_case` — testes orientados a tabela feitos do jeito certo {#testcase-table-driven-tests-done-right}

Cada invocação `@test_case` gera um teste `name[N]`. O executor relata
cada um de forma independente — falhas apontam para a linha exata.

```verum
@test
@test_case("",        0)
@test_case("a",       1)
@test_case("ab",      2)
@test_case("abc",     3)
@test_case("ąść",     3)        // unicode — conta caracteres, não bytes
@test_case("a\u{0301}", 2)      // composto: a + acento combinante
fn char_count(s: Text, expected: Int) {
    assert_eq(s.chars().count(), expected);
}
```

Saída:

```text
test text::char_count[0] ... ok
test text::char_count[1] ... ok
test text::char_count[2] ... ok
test text::char_count[3] ... ok
test text::char_count[4] ... ok
test text::char_count[5] ... FAILED  ← linha do caractere composto
```

**Antipadrão: um laço `for` dentro de um único teste:**

```verum
@test
fn char_counts() {
    let cases = [("", 0), ("a", 1), ("ab", 2), ("ąść", 3)];
    for (s, expected) in &cases {
        assert_eq(s.chars().count(), *expected);
    }
}
```

A primeira falha interrompe o laço; você não descobre sobre as linhas
seguintes até corrigir a primeira. Com `@test_case`, cada linha executa de
forma independente e você vê toda a superfície de falha de uma só vez.

## Ignorando testes — deixe um registro {#ignoring-tests-leave-a-paper-trail}

```verum
@test
@ignore("requires external platform fixture")
fn deletes_directory_recursively() { … }
```

Execute todos os testes, incluindo os ignorados:
```bash
verum test --include-ignored
```

Execute *apenas* os ignorados (por exemplo, ao triar a pilha de testes
instáveis):
```bash
verum test --ignored
```

O argumento `reason` é um texto opcional; forneça sempre um motivo para que
testes ignorados permaneçam autodocumentados.

## Filtragem, correspondência exata e a válvula de escape `--skip` {#filtering-exact-match-and-the-skip-escape-hatch}

```bash
# correspondência de substring — rápida e abrangente
verum test --filter parser

# correspondência exata — quando o filtro é abrangente demais
verum test --filter "parser::handles_empty_input" --exact

# filtro negativo — exclui algo que está correspondendo à substring de
# forma excessiva. Repetível.
verum test --filter parser --skip slow_parse --skip wip_parser
```

Lógica de filtragem:
1. `--filter` mantém qualquer nome que contenha a string (ou que corresponda
   exatamente com `--exact`).
2. `--skip <PAT>` remove qualquer nome restante que contenha `PAT`.
3. `--ignored` / `--include-ignored` refinam ainda mais o conjunto ativo.

## Escolha de nível — quando usar cada um {#tier-choice-when-to-use-which}

`verum test --interp` (Nível 0):

| Use para | Não use para |
|----------|--------------|
| Iteração no ciclo interno durante o desenvolvimento | Testes de integração que executam subprocessos |
| Reproduzir uma falha de `@property` com diagnósticos completos | Instrumentação de cobertura (`--coverage` tem como alvo compilações AOT) |
| Testes que exercitam intensamente primitivas FFI | Verificação final pré-merge |

`verum test --aot` (Nível 1, padrão):

| Use para | Não use para |
|----------|--------------|
| Portões de CI e validação standalone do SDK | Retorno local rápido (o aquecimento do LLVM é real) |
| Validação nativa equivalente à de release | Reproduções de um único teste durante depuração |
| Asserções de desempenho no mundo real | Edições interativas no ciclo interno |

Quando AOT e interpretador discordam, a discordância *é o bug*. Abra um
relato de problema.

## Paralelismo de testes {#test-parallelism}

Em `verum.toml`:

```toml
[test]
parallel     = true        # padrão: true (defina false para execução serial)
timeout_secs = 60          # padrão: 60; 0 = sem tempo limite por teste
```

Substituição via CLI para o número de threads quando `parallel = true` (por
padrão, `--aot` usa 2 workers para limitar o uso concorrente de memória do
LLVM, enquanto `--interp` usa a contagem de CPUs do host):

```bash
verum test --test-threads 4    # limita a 4 workers
verum test --test-threads 1    # serializa apesar de [test].parallel
```

A execução paralela é habilitada por padrão (`parallel = true`), portanto os
testes não devem compartilhar estado global mutável. Se uma suíte depender de
estado externo compartilhado, defina `parallel = false` em `verum.toml` (ou
passe `--test-threads 1`) e documente o motivo para que a concorrência possa
ser descartada imediatamente durante a triagem.

### Testes assíncronos {#async-tests}

Observe que o invólucro do *harness* gerado por `verum test` chama cada
função `@test` de forma síncrona (`public fn {runner}() -> Int { {name}(); 0 }`),
portanto execute lógica assíncrona explicitamente por meio de um invólucro
de teste síncrono ou executor de *runtime* local em vez de esperar que
`@test` faça *poll* automaticamente de uma `async fn` simples, e faça
asserção explícita dos valores `Result` (um `@test` que retorna `()` não
pode propagar erros com `?`):

```verum
type ApiClient is protocol {
    fn get_profile(&self, id: Int) -> Result<Profile, Error>;
};

@test
fn fetches_user_profile() {
    let client = FakeApiClient.with_alice();
    let profile = assert_ok(client.get_profile(42));
    assert_eq(profile.name, "Alice");
}
```

Precisa de um relógio falso ou de um contexto exclusivo para testes? Veja
**[Livro de receitas → Padrões de resiliência](/pt-br/docs/cookbook/resilience)**
para padrões de teste com relógio falso.

## Integração com CI {#ci-integration}

### GitHub Actions {#github-actions}

```yaml
- name: Run tests
  run: verum test --aot --format junit > results.xml
- name: Publish results
  if: always()
  uses: dorny/test-reporter@v1
  with:
    name: Verum tests
    path: results.xml
    reporter: java-junit
```

Para Code Scanning / SARIF:

```yaml
- run: verum test --aot --format sarif > results.sarif
- uses: github/codeql-action/upload-sarif@v3
  with:
    sarif_file: results.sarif
```

### GitLab {#gitlab}

```yaml
test:
  script:
    - verum test --aot --format junit > results.xml
  artifacts:
    reports:
      junit: results.xml
```

### CI clássico / compatível com TAP (Jenkins, BuildKite, etc.) {#classic-tap-aware-ci-jenkins-buildkite-etc}

```bash
verum test --aot --format tap | tee results.tap | prove -e cat -
```

### Painéis personalizados (NDJSON) {#custom-dashboards-ndjson}

```bash
verum test --aot --format json \
  | jq -c 'select(.event == "test")' \
  > test-events.ndjson

verum bench --aot --format json > bench.json
```

O esquema JSON é estável e segue `verum-pbt-regressions/v1` para o banco de
regressões e um esquema análogo para resultados de benchmark. Compare
execuções no CI para sinalizar regressões antes que sejam integradas.

## Cobertura {#coverage}

```bash
verum test --aot --coverage
```

`--coverage` instrumenta os binários de teste AOT com um array de
contadores de entrada por função e informa quantas funções foram
instrumentadas. A exportação desses contadores para formatos de perfil
externos (como `.profraw` / `llvm-cov`) ainda não está implementada; veja
**[Ferramentas → Testes (Cobertura)](/pt-br/docs/tooling/testing#coverage)**
para o escopo exato.

### O que acompanhar {#what-to-track}

Ao avaliar o rigor dos testes, priorize a **cobertura de
ramificações** (*branch coverage*) em vez da cobertura bruta de linhas: um
ramo de `match` com uma única instrução pode ser coberto por uma entrada e
ainda assim esconder uma ramificação não testada. Para projetos com suporte
a verificação, combine testes de ramificações com contratos de refinamento e
geradores `@property`.

## Benchmarking — quando, o quê, como {#benchmarking-when-what-how}

### Quando escrever um `@bench` {#when-to-write-a-bench}

- A função é um ponto quente — aparece em um gráfico de chamas de `--profile`
  ou representa uma porcentagem mensurável de um benchmark relevante para
  você.
- A função tem uma alternativa reconhecidamente ruim que você deseja
  demonstrar que supera (por exemplo, "concatenação de strings é 5× mais
  lenta que um Builder").
- Você está protegendo um caminho crítico específico contra regressões com
  uma verificação de linha de base no CI.

### Quando NÃO escrever um `@bench` {#when-not-to-write-a-bench}

- A função não é um ponto quente (*hotspot*). Esforço de benchmark = ruído.
- A variância é alta o suficiente para que o ±CI95 principal seja maior que
  a regressão que você deseja detectar. Reduza a variância primeiro.
- A função realiza I/O ou chamadas de sistema (*syscalls*) — elas ofuscam
  qualquer coisa medida no corpo da função. Use micro-benchmarks para
  computação pura.

### Convenções {#conventions}

```verum
mount core.encoding.json;

const ITERS: Int = 10_000;       // amortiza a sobrecarga por iteração

@bench
fn parse_tiny_json() {
    let mut n: Int = 0;
    while n < ITERS {
        let _ = json.decode(&"42").unwrap();
        n = n + 1;
    }
}
```

Escolha `ITERS` de modo que uma única invocação `@bench` execute em cerca
de 1–10 ms. Se for curto demais, o ruído do temporizador domina; se for
longo demais, você não consegue iterar rapidamente o ciclo de edição e
benchmark.

Para benchmarks em modo interpretado (`--interp`), o *harness* desabilita o
limite de 100M de instruções VBC — veja
**[Ferramentas → Testes de propriedade](/pt-br/docs/tooling/property-testing#gotchas)**.

### Linhas de base (*baselines*) {#baselines}

```bash
# Salve uma linha de base contra a qual todos possam comparar
verum bench --aot --save-baseline main

# Após sua alteração, compare com a linha de base salva (diff legível para humanos;
# observe que `--format json` suprime a saída de comparação com a linha de base e `BenchResult`
# não inclui um campo `regressed`)
verum bench --aot --baseline main --noise-threshold 5.0
```

Teste de significância: uma regressão é sinalizada apenas quando (a) a
mediana variou mais do que o limiar de ruído E (b) os intervalos de confiança
de 95 % atual e da linha de base não se sobrepõem. Ambas as condições
devem ser satisfeitas.

## Fluxo de trabalho do banco de regressões {#regression-db-workflow}

Faça commit de `target/test/pbt-regressions.json` (é um JSON pequeno e
estável). Uma execução de CI em um clone limpo reexecuta todas as sementes
históricas que falharam **primeiro**, antes de sortear novas — sua suíte de
testes *conhece* bugs passados.

Quando uma semente do banco de regressões passa (porque o bug foi
corrigido), a entrada é podada automaticamente. Correção de bug = uma linha
a menos no banco, sem manutenção manual.

Se o banco tiver crescido demais após uma refatoração:
```bash
rm target/test/pbt-regressions.json   # apague; gere novamente na próxima falha
```

## Mocks e fakes {#mocks-and-fakes}

O sistema de contextos do Verum lida diretamente com injeção de
dependências. Defina uma implementação falsa de um contexto e vincule-a
durante um teste com `provide`:

```verum
mount core.base.result.Error;
mount core.context.standard.{Database, QueryRow};

type Profile is { name: Text, age: Int };

implement Profile {
    fn from_row(row: &QueryRow) -> Result<Profile, Error> {
        let name = row.get_index(0)
            .ok_or_else(|| Error.new("missing name column"))?;
        let raw_age = row.get_index(1)
            .ok_or_else(|| Error.new("missing age column"))?;
        let age = raw_age.parse_int()
            .map_err(|e| Error.new(f"invalid age: {e}"))?;
        Result.Ok(Profile { name: name.clone(), age })
    }
}

// produção
fn fetch_profile(id: UserId) -> Result<Profile, Error> using [Database] {
    let result = Database.query(
        "select name, age from users where id = ?",
        [f"{id}"],
    ).map_err(Error.new)?;
    let row = result.rows.first()
        .ok_or_else(|| Error.new(f"user {id} not found"))?;
    Profile.from_row(&row)
}

// teste
@test
fn parses_full_profile() {
    let fake = FakeDatabase.with_rows([("alice", 30)]);
    provide Database = fake {
        let p = fetch_profile(UserId(1)).unwrap();
        assert_eq(p.name, "alice");
    }
}
```

Um bloco delimitado `provide Database = fake { ... }` vincula o contexto
falso para o seu corpo e restaura o provedor externo ao sair. Use esse
padrão para testes determinísticos que exercitam `using [Logger]`,
`using [Clock]`, `using [Random]` e contextos semelhantes.

## Antipadrões comuns {#common-anti-patterns}

### Teste = código de produção salpicado com `assert` {#test-production-code-with-assert-sprinkled-in}

```verum
// RUIM — acoplamento: esta reescrita passo a passo do código de produção
// não capturará a própria classe de bugs que a produção possui.
@test
fn bigsum() {
    let mut total: Int = 0;
    for x in &xs { total = total + x; }
    assert_eq(total, big_sum(&xs));
}
```

Um teste deve ser *independente* da produção. Teste contra um **modelo** —
uma referência lenta porém óbvia, um resultado esperado calculado
manualmente ou uma invariante matemática. Se você se pegar implementando a
lógica de produção dentro do teste, você não está testando.

### Usar `sleep` em testes {#sleeping-in-tests}

```verum
@test async fn flushes_eventually() {
    spawn_writer();
    sleep_ms(500);
    assert_eq(read_back(), expected);
}
```

Um `sleep` é uma condição de corrida oculta atrelada ao que quer que sua
máquina esteja fazendo. Leve o sistema a um estado conhecido (uma primitiva
de sincronização, um laço de sondagem com tempo limite, um relógio falso) e
verifique o estado.

### Desabilitar um teste instável excluindo-o {#disabling-a-flaky-test-by-deletion}

O teste é o canário na mina. Não o mate. `@ignore("requires external
platform fixture")` mantém a falha visível em `--list` e nas execuções com
`--include-ignored` sem quebrar o CI. Depois, *corrija o bug*.

### Esconder lógica em um auxiliar de teste {#hiding-logic-in-a-test-helper}

```verum
fn make_request(...) { /* 60 linhas de configuração */ }

@test fn handles_redirect() { let r = make_request(…); assert_eq(r.status, 301); }
@test fn handles_404()      { let r = make_request(…); assert_eq(r.status, 404); }
```

Auxiliares são ótimos; auxiliares que escondem lógica de ramificação do
corpo do teste, não. Se `make_request` tem sua própria árvore de decisão,
os testes acima testam o auxiliar, e não o seu sistema.

## Dicas de desempenho para a própria suíte de testes {#performance-tips-for-the-test-suite-itself}

- **Compile cada arquivo de testes uma vez.** O executor faz isso
  automaticamente; não use `mount` em árvores transitivas enormes apenas
  para chamar um auxiliar.
- **Asserções exclusivas de `--release`** pertencem a
  `@cfg(debug_assertions)`, e não aos testes. Mantenha os testes rápidos no
  desenvolvimento.
- **Dados grandes de *fixtures*** ficam em `tests/fixtures/`, carregados com
  `fs.read_to_string`. Não cole um literal JSON de 10 mil linhas em um
  arquivo de teste — o analisador sintático paga esse custo em toda
  recompilação.
- **Agrupe testes relacionados** para que o arquivo tenha poucas
  importações. 20 testes compartilhando um único módulo montado compilam mais
  rápido do que 20 arquivos montando cada um a sua própria cópia.
- **Dimensione corretamente `[test].proptest_cases`.** O padrão de 256 casos
  é rápido para ciclos de desenvolvimento; aumente no CI noturno via
  `-Z test.proptest_cases=10000`.

## Veja também {#see-also}

- **[Ferramentas → Testes](/pt-br/docs/tooling/testing)** — referência de sinalizadores.
- **[Ferramentas → Testes de propriedade](/pt-br/docs/tooling/property-testing)** — mergulho profundo em PBT.
- **[Referência → Comandos da CLI](/pt-br/docs/reference/cli-commands#verum-test)** — todos os sinalizadores.
- **[Referência → Registro de atributos](/pt-br/docs/reference/attribute-registry#testing)** — todos os atributos.
- **[Referência → verum.toml](/pt-br/docs/reference/verum-toml)** — esquema de `[test]`.
- **[Migrando do Rust → testes](/pt-br/docs/migrating/from-rust#testing)** — guia rápido de equivalência `cargo test` ↔ `verum test`.