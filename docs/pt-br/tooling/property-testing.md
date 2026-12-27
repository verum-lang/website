---
sidebar_position: 9
title: Testes baseados em propriedades
description: "Documentação do Verum: Testes baseados em propriedades."
locale: "pt-br"
canonicalId: "tooling/property-testing"
canonicalSha256: "2f7b9043da9ce408"
slug: "/pt-br/docs/tooling/property-testing"
---

# Testes baseados em propriedades {#property-based-testing}

Verum oferece testes baseados em propriedades (*property-based testing*)
de primeira classe. Marque uma função com `@property`, forneça
parâmetros tipados e o executor alimenta a função com entradas aleatórias
— 256 por padrão (`[test].proptest_cases = 256`) — realizando encolhimento integrado (*shrinking*) em
caso de falha. Sem crate externo. Sem código repetitivo de `Arbitrary`.
Tipos de refinamento atuam como especificações de geradores:
`Int{ it > 0 && it <= 100 }` é produzido dentro dos limites
automaticamente.

:::tip{title="Todos os trechos desta página passam em verum check"}
Os exemplos desta página utilizam atributos, geradores e asserções
suportados por `verum check` e `verum test` (`@property`,
`@property(runs = N, seed = 0x…)`, geradores nativos, limites de
`Int{…}` guiados por refinamento e asserções de `core.base.panic`).
Copie qualquer um deles para `tests/*.vr` para executá-los diretamente.
:::

```verum
@property
fn addition_is_commutative(x: Int, y: Int) {
    assert_eq(x + y, y + x);
}
```

## Início rápido {#quick-start}

Verifique uma propriedade de involução (`reverse(reverse(xs)) == xs`) diretamente em
`fn main()` antes de promovê-la para um teste aleatorizado `@property` sob
`verum test`:

```verum
fn reverse_list(xs: &List<Int>) -> List<Int> {
    let mut out: List<Int> = List.new();
    let mut i = xs.len();
    while i > 0 {
        i -= 1;
        out.push(xs[i]);
    }
    out
}

fn main() {
    // Involution property: reverse(reverse(xs)) == xs
    let xs = List.from([1, 2, 3, 4, 5]);
    let twice = reverse_list(&reverse_list(&xs));
    assert_eq(twice.len(), xs.len());
    for i in 0..xs.len() {
        assert_eq(twice[i], xs[i]);
    }
    print(f"property-testing ok: len={twice.len()}");
}
```

## Um exemplo funcional {#a-working-example}

```verum
// tests/arith.vr

@property
fn sign_is_preserved_on_doubling(x: Int{ it != 0 }) {
    let doubled = x * 2;
    assert((x < 0) == (doubled < 0));
}

@property(runs = 10_000)
fn bytes_round_trip(b: Int{ 0 <= it && it <= 255 }) {
    assert_eq(decode_byte(encode_byte(b)), b);
}

@property
fn title_case_idempotent(s: Text) {
    let t1 = title_case(&s);
    let t2 = title_case(&t1);
    assert_eq(t1, t2);
}
```

Executando estes testes:

```text
$ verum test --interp
running 3 tests (tier=interpret, parallel=false)
test arith.sign_is_preserved_on_doubling ... ok (0.24ms)
test arith.bytes_round_trip              ... ok (1.83ms)
test arith.title_case_idempotent         ... ok (0.52ms)
test result: ok. 3 passed; 0 failed; 0 ignored
```

O tempo `ok (N.NNms)` é o tempo real acumulado ao longo de todas as N
iterações (não por iteração), correspondendo ao que você veria em um
`@test` normal.

## Como uma propriedade é executada {#how-a-property-is-run}

O executor analisa os tipos da AST dos parâmetros da função, escolhe um
gerador por parâmetro e aciona o interpretador VBC (Verum Bytecode) no
próprio processo:

```
@property descoberto   →   ler tipos dos parâmetros na AST
                       →   escolher Generator por parâmetro
                       →   repetir N vezes (padrão 256):
                             ├─  nova semente SplitMix64 por iteração
                             ├─  amostrar cada parâmetro independentemente
                             ├─  codificar → Value VBC, chamar função
                             └─  capturar Panic / AssertionFailed
                       →   em caso de falha:
                             ├─  encolher (guloso, respeitando limites)
                             ├─  imprimir semente de reprodução + args mínimos
                             └─  registrar semente em target/test/pbt-regressions.json
```

Testes de propriedade sempre passam pelo interpretador de Nível 0, mesmo
com `--aot`. A injeção de argumentos por iteração exige construção de
`Value` no mesmo processo, algo que binários nativos não conseguem
oferecer sem reiniciar o processo inteiro a cada iteração — uma
sobrecarga que anularia os números de desempenho de benchmark de que o
PBT precisa.

## Tipos suportados (registro de geradores) {#supported-types-generator-registry}

| Tipo | Gerador | Viés de casos de borda |
|------|---------|------------------------|
| `Bool` | moeda justa | — |
| `Int`, `Int64`, `ISize` | enviesado para magnitudes pequenas, exponencial para fora | `{0, 1, -1, MIN, MAX, 2, -2, 100, -100}` 15 % das vezes |
| `Int8`, `Int16`, `Int32` (e `I8`, `I16`, `I32`) | uniforme em todo o intervalo exato da largura com sinal | — |
| `UInt8`/`Byte`, `UInt16`, `UInt32` (e `U8`, `U16`, `U32`) | uniforme em todo o intervalo exato da largura sem sinal | — |
| `UInt64`, `U64`, `USize`, `Nat` | intervalo de 64 bits com sinal não negativo `[0, 2^63 - 1]` | — |
| `Int{ lo <= it && it <= hi }` (ou `> 0`, `< N`, etc.) | uniforme dentro dos limites | — |
| `Float`, `F32`, `F64` | IEEE 754 f64 | `{±0, ±1, ±∞, NaN, MIN_POSITIVE, EPSILON, MAX, MIN}` 15 % das vezes |
| `Text` | comprimento ∈ `[0..32]`, 80 % ASCII imprimível, 20 % exótico (NUL, DEL, marcas combinantes, CJK, emoji, Plano Suplementar) | string vazia é um alvo barato de encolhimento |
| `Ordering` | uniforme sobre `Less`, `Equal`, `Greater` | encolhe em direção a `Equal` |
| `Unit` / `()` | valor unitário `()` | — |
| `Maybe<T>` | `None` ou `Some(gen(T))` | encolhe `Some(v)` para `None` e encolhe o valor interno |
| `Result<T, E>` | `Ok(gen(T))` ou `Err(gen(E))` | encolhe a carga interna |
| `List<T>` | comprimento ∈ `[0..8]` com elementos de `gen(T)` | remove elementos, reduz comprimento à metade, encolhe elementos |
| `(T1, T2, …)` | tupla elemento a elemento a partir do gerador de cada componente | encolhe cada posição independentemente |
| `&T`, `&mut T`, `&checked T`, `&unsafe T`, `Heap<T>`, `Shared<T>` | invólucro transparente sobre `gen(T)` | herda o comportamento de encolhimento interno |

Tipos fora deste registro (como tipos registro definidos pelo usuário ou
tipos soma personalizados) emitem um aviso e recorrem ao valor unitário
`()` em vez de sintetizar campos estruturais.

## Geradores guiados por refinamento {#refinement-driven-generators}

Os tipos de refinamento do Verum descrevem domínios válidos no nível de
tipos. O executor PBT lê esses predicados e gera exclusivamente dentro
dos limites — nenhuma estratégia adicional é necessária:

```verum
@property
fn tiny_positive(x: Int{ it > 0 && it <= 100 }) {
    // Toda chamada recebe 1 ≤ x ≤ 100. Sem exceções.
    assert(x * x >= 1);
}
```

Internamente, `extract_bounds` percorre a AST do predicado e coleta
qualquer comparação inteira simples contra o vinculador implícito `it`.
As formas reconhecidas:

| Forma | Interpretação |
|-------|---------------|
| `it == N` | igualdade exata — o gerador emite `N` todas as vezes |
| `it < N`, `it <= N` | limite superior |
| `it > N`, `it >= N` | limite inferior |
| `N < it`, `N <= it`, `N > it`, `N >= it` | o mesmo, invertido |
| `P1 && P2 && …` | interseção dos anteriores |

Qualquer coisa mais exótica (vinculações que não usam `it`, chamadas,
tipos sigma) recorre ao gerador ilimitado daquele tipo base. Isso é
intencional: a superfície de refinamento do Verum é um superconjunto do
que o executor PBT consegue discretizar de forma útil, e o fallback
mantém o comportamento previsível.

## Encolhimento integrado (estilo Hedgehog) {#integrated-shrinking-hedgehog-style}

Quando uma propriedade falha, o executor realiza um encolhimento guloso
para encontrar um contraexemplo mínimo. Cada valor gerado carrega sua
própria receita de encolhimento, **incluindo** os limites sob os quais
foi gerado — portanto os encolhimentos nunca escapam do domínio de
refinamento:

- `Int { value, lo, hi }` encolhe em direção a 0 por divisão ao meio +
  valores próximos, mas ignora qualquer candidato fora de `[lo, hi]`.
- `Text { value, max_len }` encolhe removendo caracteres e reduzindo o
  comprimento à metade, respeitando `max_len`.
- `Float(x)` encolhe em direção a 0, depois `trunc(x)`, depois `x/2`.
- `Bool(true)` encolhe para `false`; `false` é mínimo.
- `Ordering` encolhe `Less` e `Greater` para `Equal`.
- `Maybe<T>`, `Result<T, E>`, `List<T>` e tuplas encolhem
  estruturalmente (preferindo `None` ou listas mais curtas) e encolhem
  recursivamente os valores internos.

O encolhedor percorre cada posição de entrada de forma independente,
testa cada candidato e aceita o primeiro que ainda falha. Quando uma
posição não pode mais ser encolhida, ele avança, até um orçamento fixo
de 500 tentativas de encolhimento por propriedade com falha.

Um exemplo patológico — uma identidade intencionalmente errada:

```verum
@property
fn bogus(x: Int) {
    assert_eq(x + 1, x);    // sempre falso para x != ∞
}
```

A primeira execução produz:

```text
test bogus ... FAILED (4ms)

failures:

  --- bogus ---
  property failed after 1 iterations
    seed: 0x22e0bfe6f2e1b043
    original: (-6305485829015946)
    shrunk: (0) [1 shrink steps]
    error: AssertionFailed { message: "assertion failed", pc: 15 }
    replay: verum test --filter 'bogus' -Z test.property_seed=0x22e0bfe6f2e1b043
```

O executor reduziu um inteiro arbitrário enorme para `0` — o valor
mínimo que ainda quebra a propriedade — em um único passo de
encolhimento.

## Reprodução determinística e o banco de regressões {#deterministic-replay-the-regression-db}

Toda semente com falha vai para `target/test/pbt-regressions.json`:

```json
{
  "schema": "verum-pbt-regressions/v1",
  "entries": [
    {
      "test": "arith::bogus",
      "seed": "0x22e0bfe6f2e1b043",
      "first_seen": "2026-04-24T20:46:01.466413Z",
      "shrunk_input": "(0)"
    }
  ]
}
```

Em toda execução subsequente de `verum test`, essas sementes **são
reproduzidas primeiro** com `pinned_seed = true, runs = 1`. Três
consequências:

1. **Falhas de uma em um milhão tornam-se permanentes.** Na primeira vez
   que o executor tropeça em uma semente ruim, ela fica gravada para
   sempre — ou até você corrigir o bug.
2. **Correções são podadas automaticamente.** Quando uma semente
   reproduzida passa a ter sucesso, o bug que ela capturou se foi. A
   entrada é removida do banco na hora.
3. **É seguro fazer commit do banco.** O arquivo é pequeno, legível por
   humanos e estável entre versões (`schema: verum-pbt-regressions/v1`).

Faça commit do banco. Em um clone limpo, sua CI executa novamente cada
semente histórica com falha antes de randomizar — a suíte de testes
*conhece* os bugs passados.

## O atributo `@property` {#the-property-attribute}

O atributo aceita argumentos nomeados:

```verum
@property(runs = 10_000, seed = 0x0123456789abcdef)
fn thorough(x: Int) { ... }
```

| Chave | Tipo | Padrão | Significado |
|-------|------|--------|-------------|
| `runs` | `Int` | `256` | Contagem positiva de iterações. Substituição por propriedade aplicada a essa única propriedade (padrão em `[test].proptest_cases`). |
| `seed` | `Int` | aleatória | Fixa a execução a uma única semente. Com isso definido, o executor realiza exatamente uma iteração, tornando a propriedade efetivamente um `@test` com uma entrada fixa. Usado para travar regressões na CI. |

Coloque `@ignore` em uma propriedade para ignorá-la exatamente como um
`@test` normal:

```verum
@ignore(reason = "slow on CI")
@property(runs = 1_000_000)
fn exhaustive(x: Int) { ... }
```

## Receitas {#recipes}

### Ida e volta de codificador-decodificador {#encoder-decoder-round-trip}

```verum
@property
fn json_round_trip(v: Int) {
    let text = json.encode(v);
    let decoded = json.decode<Int>(&text).unwrap();
    assert_eq(decoded, v);
}
```

### Comutatividade, associatividade e identidades {#commutativity-associativity-identities}

```verum
@property fn add_commutative(a: Int, b: Int) { assert_eq(a + b, b + a); }
@property fn add_associative(a: Int, b: Int, c: Int) { assert_eq((a + b) + c, a + (b + c)); }
@property fn add_identity(a: Int)                     { assert_eq(a + 0, a); }
```

### Contra um modelo de referência {#against-a-reference-model}

```verum
@property
fn my_sort_matches_stdlib(xs: List<Int>) {
    let mine = my_sort(&xs);
    let ref_ = xs.clone().sort();     // stdlib — confiável
    assert_eq(mine, ref_);
}
```

O estilo *"testar meu código contra um modelo"* captura bugs que testes
unitários deixam passar — o modelo cobre a especificação, o gerador
cobre o espaço de entradas e a divergência é o bug.

### Dados limitados {#bounded-data}

```verum
@property
fn buffer_fits(len: Int{ 0 <= it && it <= 8192 }) {
    let buf = alloc_buffer(len);
    assert_eq(buf.len(), len);
}
```

O gerador guiado por limite de refinamento garante que exercitamos
apenas o intervalo de tamanhos válido — sem necessidade de criar um
auxiliar `gen_len_in_range(0, 8192)`.

## Justificativa de design {#design-rationale}

A implementação de PBT do Verum se inspira em décadas de trabalhos
anteriores:

| Framework | O que aproveitamos |
|-----------|--------------------|
| **QuickCheck** (Haskell, 2000) | A ideia central: propriedades + entradas aleatórias + encolhimento. |
| **Hypothesis** (Python) | Banco de regressões, semântica de reprodução primeiro, viés para casos de borda, poda automática após correção. |
| **Hedgehog** (Haskell/F#) | Encolhimento integrado — os encolhimentos fazem parte do valor gerado, não de uma typeclass `Shrink` separada. Elimina a classe de bugs de "encolhedor dessincronizado do gerador". |
| **PropTest** (Rust) | Convenções de banco de regressões baseado em arquivo, detecção de regressão com limiar de ruído. |
| **FastCheck** (JS) | Reprodução via string curta — nossa flag de reprodução `-Z test.property_seed=0x…`. |

Cada linha é algo que o usuário de Verum herda *gratuitamente*: o
subsistema de geradores, o banco de regressões e a ergonomia de
reprodução de falhas não são bibliotecas acopladas por fora — eles são
integrados ao `verum test`.

## Pontos de atenção {#gotchas}

- **O limite de 100M de operações do interpretador é desabilitado dentro
  do executor PBT.** Um benchmark ou propriedade que executa um laço
  interno apertado atingiria, caso contrário, o limite de segurança de
  Nível 0. O executor da CLI remove esse limite tanto para `verum bench`
  quanto para a execução de `@property`.
- **`@property` sempre usa o interpretador.** `--aot` na CLI não altera
  isso: binários nativos não conseguem aceitar injeção de argumentos por
  iteração sem reiniciar o processo. Misturar `@property` e `@test` no
  mesmo arquivo funciona perfeitamente — `@test` obedece a `--tier`
  normalmente.
- **Apenas limites visíveis na AST.** `Int{ it > 0 && it <= N }` com uma
  constante nomeada `N` funciona se a constante for expandida inline
  durante a análise sintática; caso contrário, o executor recorre à
  geração ilimitada. Prefira literais inline em refinamentos usados por
  `@property`.
- **Os encolhimentos são gulosos, não ótimos.** Para árvores de entrada
  muito grandes, a busca gulosa pode terminar em um mínimo local que
  ainda está a dois encolhimentos de distância do caso verdadeiramente
  mínimo. O orçamento de encolhimento é fixo em 500 tentativas por
  propriedade com falha, e `verum test` não aceita uma flag de CLI para
  sobrescrevê-lo.

## Relacionados {#related}

- **[Ferramentas → Testes](/pt-br/docs/tooling/testing)** — guia geral de testes.
- **[Linguagem → Tipos de refinamento](/pt-br/docs/language/refinement-types)** — os tipos que o gerador lê.
- **[Referência → Registro de atributos](/pt-br/docs/reference/attribute-registry)** — semântica completa de atributos incluindo `@property`.
- **[Referência → Comandos da CLI](/pt-br/docs/reference/cli-commands)** — todas as flags de `verum test`.
