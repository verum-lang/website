---
sidebar_position: 12
title: "Passo a passo de testes"
description: "Documentação do Verum: Passo a passo de testes."
locale: "pt-br"
canonicalId: "tutorials/testing-walkthrough"
canonicalSha256: "25751323b195cc18"
slug: "/pt-br/docs/tutorials/testing-walkthrough"
---

# Passo a passo de testes — do zero a uma suíte madura {#testing-walkthrough-from-zero-to-a-mature-suite}

Um tutorial prático: vamos construir um pequeno cog de utilitários de
texto e evoluir sua suíte de testes desde uma asserção trivial até
testes baseados em propriedades, casos parametrizados, travamento de
regressões, benchmarks e saída para CI. Todo trecho compila com o
binário `verum` distribuído — sem sintaxe hipotética.

Se você prefere a referência em vez da jornada, vá direto para
**[Ferramentas → Testes](/pt-br/docs/tooling/testing)**.

## Início rápido {#quick-start}

Execute uma verificação autônoma de utilitário de texto demonstrando tanto
asserções concretas quanto uma propriedade de idempotência antes de estruturar
um projeto completo com `verum test`:

```verum
fn slugify(input: &Text) -> Text {
    input.trim().to_lowercase().replace(" ", "-")
}

fn main() {
    assert_eq(slugify(&"  Hello Verum  "), "hello-verum");
    assert_eq(slugify(&"Quick Start"), "quick-start");
    // Idempotence property: slugify(slugify(s)) == slugify(s)
    let once = slugify(&"Refinement Types");
    assert_eq(slugify(&once), once);
    print(f"testing-walkthrough ok: {once}");
}
```

## Configuração inicial {#setup}

```bash
verum new tx --lib --profile application
cd tx
```

Construiremos uma pequena biblioteca de manipulação de texto: `reverse`,
`is_palindrome` e `title_case`. Substitua `src/lib.vr` por:

```verum
// src/lib.vr
public fn reverse(s: &Text) -> Text {
    let mut chars: List<Char> = [];
    for c in s.chars() {
        chars.push(c);
    }
    chars.reverse();
    let mut out = Text.with_capacity(s.len());
    for c in chars.iter() {
        out.push(*c);
    }
    out
}

public fn is_palindrome(s: &Text) -> Bool {
    let r = reverse(s);
    *s == r
}

public fn title_case(s: &Text) -> Text {
    let mut out = Text.new();
    let mut start_of_word = true;
    for c in s.chars() {
        if c.is_whitespace() {
            out.push(c);
            start_of_word = true;
        } else if start_of_word && !c.is_uppercase() {
            out.push(c.to_uppercase());
            start_of_word = false;
        } else {
            out.push(c.to_lowercase());
            start_of_word = false;
        }
    }
    out
}
```

Observe o bug sutil escondido em `title_case`: tentamos evitar colocar em
maiúscula os caracteres que já são maiúsculos, o que os envia para o
ramo `else` e os converte para minúsculas em vez disso. No Passo 4,
deixaremos o teste baseado em propriedades encontrá-lo e reduzi-lo
automaticamente.

Remova o arquivo inicial `tests/lib_test.vr` antes de adicionar nossos
arquivos de teste.

## Passo 1 — o primeiro `@test` {#step-1-the-first-test}

Crie `tests/reverse.vr`:

```verum
// tests/reverse.vr
mount tx.lib.{reverse};

@test
fn reverse_hello() {
    assert_eq(reverse(&"hello"), "olleh");
}
```

Execute-o:

```bash
$ verum test
     Testing tx v0.1.0 (aot)

running 1 test (tier=aot, threads=2)
test reverse::reverse_hello ... ok

test result: ok. 1 passed; 0 failed; 0 ignored; 1 total
```

Duas coisas a saber:

- O executor encontrou `reverse_hello` por causa do atributo `@test` e
  o nomeou `reverse::reverse_hello` (`arquivo::fn`).
- O nível padrão AOT compila um binário nativo por arquivo de teste.
  Para iteração rápida no ciclo local de desenvolvimento, use `--interp`:

```bash
$ verum test --interp
test reverse::reverse_hello ... ok
```

## Passo 2 — vários casos com `@test_case` {#step-2-many-cases-with-testcase}

Poderíamos escrever `reverse_world`, `reverse_empty`, … como funções
separadas. Melhor: empilhe `@test_case` em uma única função e deixe o
executor expandi-los.

```verum
@test
@test_case("",        "")
@test_case("a",       "a")
@test_case("ab",      "ba")
@test_case("hello",   "olleh")
@test_case("racecar", "racecar")
fn reverse_table(input: Text, expected: Text) {
    assert_eq(reverse(&input), expected);
}
```

Cada caso recebe seu próprio nome de teste:

```text
test reverse::reverse_table[0] ... ok
test reverse::reverse_table[1] ... ok
test reverse::reverse_table[2] ... ok
test reverse::reverse_table[3] ... ok
test reverse::reverse_table[4] ... ok
```

Se a linha 3 falhar, você verá `reverse::reverse_table[3] ... FAILED` —
não é preciso ler a falha para saber qual linha quebrou. Compare com o
antipadrão de um único laço `for` grande: a primeira falha interrompe o
laço e oculta todas as linhas subsequentes.

Filtrar uma única linha funciona com igualdade exata de strings:

```bash
verum test --filter "reverse::reverse_table[3]" --exact
```

## Passo 3 — o primeiro teste de propriedade {#step-3-the-first-property-test}

Percebemos que `reverse(reverse(x)) == x` *para todo `Text`*. Isso é
uma propriedade — deixe o harness gerar entradas aleatórias (256 por
padrão, configurável via `[test].proptest_cases` em `verum.toml`):

```verum
mount tx.lib.{reverse};

@property
fn reverse_is_involutive(s: Text) {
    assert_eq(reverse(&reverse(&s)), s);
}
```

```bash
$ verum test --interp --filter reverse_is_involutive
test reverse::reverse_is_involutive ... ok
```

O harness gera strings aleatórias a partir do gerador de `Text`
(caracteres ASCII imprimíveis, bem como codepoints Unicode multibyte).

Se você quiser uma exploração mais exaustiva:

```verum
@property(runs = 10_000)
fn reverse_is_involutive(s: Text) {
    assert_eq(reverse(&reverse(&s)), s);
}
```

## Passo 4 — encontrando um bug com PBT {#step-4-find-a-bug-with-pbt}

Agora teste `is_palindrome` e `title_case`. Crie `tests/props.vr`:

```verum
// tests/props.vr
mount tx.lib.{reverse, is_palindrome, title_case};

@property
fn palindrome_after_reverse(s: Text) {
    if is_palindrome(&s) {
        assert_eq(reverse(&s), s);
    }
}

@property
fn title_case_idempotent(s: Text) {
    let t1 = title_case(&s);
    let t2 = title_case(&t1);
    assert_eq(t1, t2);
}
```

Execute:

```bash
$ verum test --interp
     Testing tx v0.1.0 (interpret)

running 9 tests (tier=interpret, threads=16)
test reverse::reverse_hello                   ... ok
test reverse::reverse_table[0]                ... ok
test reverse::reverse_table[1]                ... ok
test reverse::reverse_table[2]                ... ok
test reverse::reverse_table[3]                ... ok
test reverse::reverse_table[4]                ... ok
test reverse::reverse_is_involutive           ... ok
test props::palindrome_after_reverse          ... ok
test props::title_case_idempotent             ... FAILED

failures:

  --- props::title_case_idempotent ---
  property failed after 4 iterations
  seed: 0x81940c8c2cace531
  original: ("c6 2A1.l`G(QmXVI")
  shrunk: ("c") [9 shrink steps]
  error: AssertionFailed { message: "assertion failed: left != right\n  left:  C6 2a1.l`g(qmxvi\n  right: c6 2a1.l`g(qmxvi", ... }
  replay: verum test --exact --filter 'props::title_case_idempotent' -Z test.property_seed=0x81940c8c2cace531

test result: FAILED. 8 passed; 1 failed; 0 ignored; 9 total
```

O harness:

1. Sorteou strings aleatórias até que uma violasse a propriedade (iteração 4).
2. Reduziu a entrada falha de 16 caracteres para um único caractere `("c")`.
3. Salvou a semente em `target/test/pbt-regressions.json`.
4. Imprimiu um comando de reprodução de linha única.

Inspecione a semente salva:

```bash
$ cat target/test/pbt-regressions.json
{
  "schema": "verum-pbt-regressions/v1",
  "entries": [
    {
      "test": "props::title_case_idempotent",
      "seed": "0x81940c8c2cace531",
      "first_seen": "2026-01-15T08:11:33+00:00",
      "shrunk_input": "(\"c\")"
    }
  ]
}
```

Faça commit deste arquivo. A partir de agora, toda execução na CI
**reproduz esta semente primeiro**; se o bug voltar algum dia, sua suíte
o captura imediatamente.

## Passo 5 — corrigindo o bug e observando a limpeza automática do banco {#step-5-fix-the-bug-watch-the-db-prune}

A entrada reduzida `("c")` expõe a falha imediatamente: a primeira
passagem transforma `"c"` em `"C"` e, na segunda passagem,
`start_of_word && !c.is_uppercase()` é `false`, então o ramo `else`
converte `"C"` de volta para `"c"`. Corrija `title_case` em `src/lib.vr`:

```verum
public fn title_case(s: &Text) -> Text {
    let mut out = Text.new();
    let mut start_of_word = true;
    for c in s.chars() {
        if c.is_whitespace() {
            out.push(c);
            start_of_word = true;
        } else if start_of_word {
            out.push(c.to_uppercase());
            start_of_word = false;
        } else {
            out.push(c.to_lowercase());
        }
    }
    out
}
```

Execute novamente:

```bash
$ verum test --interp --filter title_case
test props::title_case_idempotent ... ok
```

A semente do banco de regressões foi reproduzida primeiro (ainda fixada
na semente que falhava), a correção passou no teste e a entrada foi
**removida automaticamente**:

```bash
$ cat target/test/pbt-regressions.json
{ "schema": "verum-pbt-regressions/v1", "entries": [] }
```

O banco mantém apenas as sementes que *estão falhando no momento*.
Correções de bugs não exigem nenhuma manutenção manual.

## Passo 6 — geradores limitados orientados por refinamentos {#step-6-bounded-refinement-driven-generators}

Adicione um teste que verifica a preservação de comprimento:

```verum
@property
fn reverse_preserves_length(s: Text) {
    assert_eq(reverse(&s).len(), s.len());
}
```

Isso já é conciso. Mas suponha que você queira testar uma função que
*exige* entradas pequenas. Tipos de refinamento alimentam o gerador:

```verum
fn fast_path_only(n: Int{ it >= 1 && it <= 64 }) -> Int {
    // Otimizado manualmente para n pequeno; limites verificados pelo tipo.
    n * n
}

@property
fn small_squares_in_bound(n: Int{ it >= 1 && it <= 64 }) {
    let y = fast_path_only(n);
    assert_between(y, 1, 4096);
}
```

O gerador lê `Int{ it >= 1 && it <= 64 }` e emite valores dentro desse
limite; o redutor (shrinker) também permanece dentro do limite. Zero
código repetitivo.

## Passo 7 — travando uma regressão com `seed` {#step-7-locking-down-a-regression-with-seed}

Suponha que o bug de `title_case` tenha retornado em uma refatoração.
Após corrigi-lo, você quer a semente histórica *exata* incorporada à
suíte para sempre:

```verum
// Teste de regressão — caracteres iniciais maiúsculos em title_case
@property(seed = 0x81940c8c2cace531)
fn title_case_idempotent_regression(s: Text) {
    let t1 = title_case(&s);
    let t2 = title_case(&t1);
    assert_eq(t1, t2);
}
```

Com `seed` definido, o harness executa *exatamente uma iteração* com
essa semente. Na prática, equivale a um `@test` com uma entrada
histórica documentada.

## Passo 8 — escolhendo um nível intencionalmente {#step-8-pick-a-tier-on-purpose}

O nível padrão é AOT. Use `--interp` para obter feedback rápido durante
o desenvolvimento e `--aot` para o build que a CI executa:

```bash
verum test --interp                       # ciclo de desenvolvimento
verum test --interp --filter title_case   # focar em uma área
verum test --aot                          # verificação antes do merge
verum test --aot --coverage               # instrumentar contadores de entrada por função
```

`--coverage` instrumenta binários de teste AOT com contadores de entrada
por função e relata quantas funções foram instrumentadas (a exportação
para formatos externos como `.profraw` / `llvm-cov` ainda não está
implementada). Testes de propriedade **sempre** executam por meio do
interpretador, independentemente de `--tier` — consulte **[Ferramentas → Testes baseados em propriedades](/pt-br/docs/tooling/property-testing#how-a-property-is-run)**.

## Passo 9 — integrando na CI {#step-9-wire-it-into-ci}

```yaml
# .github/workflows/test.yml
name: tests
on: [push, pull_request]
jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: verum-lang/setup-verum@v1
      - run: verum test --aot --format junit > target/test/results.xml
      - uses: dorny/test-reporter@v1
        if: always()
        with:
          name: Verum tests
          path: target/test/results.xml
          reporter: java-junit
```

Para Code Scanning (as falhas aparecem inline nos diffs de PR):

```yaml
      - run: verum test --aot --format sarif > results.sarif
      - uses: github/codeql-action/upload-sarif@v3
        with: { sarif_file: results.sarif }
```

Para infraestrutura compatível com TAP:

```bash
verum test --aot --format tap | prove -e cat -
```

Não se esqueça de fazer commit de `target/test/pbt-regressions.json` —
é um pequeno arquivo JSON que trava para sempre todas as falhas
históricas de PBT na suíte.

## Passo 10 — escrevendo um benchmark {#step-10-write-a-benchmark}

Para medir o custo de `reverse`, execute-o repetidamente na mesma entrada
e compare os resultados entre alterações. `verum bench` invoca cada
função `@bench` sem argumentos repetidamente ao longo das fases de
aquecimento e medição:

```verum
// benches/reverse_bench.vr
mount tx.lib.{reverse};

const ITERS: Int = 10_000;

@bench
fn reverse_short() {
    let mut n: Int = 0;
    while n < ITERS {
        let _ = reverse(&"hello");
        n = n + 1;
    }
}

@bench
fn reverse_long() {
    let mut n: Int = 0;
    while n < ITERS {
        let _ = reverse(&"a long enough string that the inner loop dominates");
        n = n + 1;
    }
}
```

```bash
$ verum bench --aot --warm-up-time 0.5 --measurement-time 1.5
```

Salve uma linha de base antes da otimização:

```bash
verum bench --aot --save-baseline pre-opt
```

Após a alteração, compare com ela:

```bash
verum bench --aot --baseline pre-opt --noise-threshold 5.0
```

O harness só sinaliza uma regressão quando a variação excede 5 % E os
intervalos de confiança de 95 % do resultado atual e da linha de base não
se sobrepõem — ambas as condições precisam valer, de modo que execuções
isoladas com ruído não disparam falsos alarmes.

## Passo 11 — depurando uma falha específica {#step-11-debugging-a-specific-failure}

A semente impressa em cada falha torna a depuração um comando de uma
única linha:

```bash
verum test --exact --filter 'props::title_case_idempotent' \
  -Z test.property_seed=0x81940c8c2cace531
```

Dê um passo além com o interpretador interativo — imprima valores
intermediários, estreite a busca:

```verum
@property(seed = 0x81940c8c2cace531)
fn title_case_idempotent_repro(s: Text) {
    let t1 = title_case(&s);
    print(f"first pass: {t1:?}");          // iteração única -> seguro imprimir
    let t2 = title_case(&t1);
    print(f"second pass: {t2:?}");
    assert_eq(t1, t2);
}
```

```bash
verum test --interp --filter repro --nocapture
```

`--nocapture` permite que as impressões cheguem ao seu terminal.

## Passo 12 — resumo dos comandos essenciais {#step-12-summary-of-muscle-memory}

| Tarefa | Comando |
|--------|---------|
| Feedback local rápido | `verum test --interp` |
| Apenas um teste | `verum test --interp --filter foo` |
| Reproduzir apenas uma falha de propriedade | `verum test --exact --filter 'suite::test' -Z test.property_seed=0x…` |
| Antes do merge | `verum test --aot` |
| Listar testes descobertos | `verum test --list` |
| Executar apenas ignorados | `verum test --ignored` |
| Todos, incluindo ignorados | `verum test --include-ignored` |
| CI: JUnit | `verum test --aot --format junit > results.xml` |
| CI: SARIF | `verum test --aot --format sarif > results.sarif` |
| Cobertura | `verum test --aot --coverage` |
| Salvar linha de base de benchmark | `verum bench --aot --save-baseline main` |
| Comparar com linha de base | `verum bench --aot --baseline main` |

## Próximos passos {#what-next}

- **[Ferramentas → Testes](/pt-br/docs/tooling/testing)** — referência completa.
- **[Ferramentas → Testes baseados em propriedades](/pt-br/docs/tooling/property-testing)** — aprofundamento em geradores e redutores.
- **[Guias → Boas práticas de testes](/pt-br/docs/guides/testing-best-practices)** — convenções de projeto e antipadrões.
- **[Referência → Comandos da CLI](/pt-br/docs/reference/cli-commands#verum-test)** — todas as flags.
- **[Referência → Registro de atributos](/pt-br/docs/reference/attribute-registry#testing)** — todos os atributos.
