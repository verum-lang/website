---
sidebar_position: 3
title: Verificação Gradual
description: "A escada de treze estratégias, desde asserções em tempo de execução até certificados de prova com validação cruzada e verificações de coerência."
locale: "pt-br"
canonicalId: "foundations/gradual-verification"
canonicalSha256: "71d51791d7047b02"
slug: "/pt-br/docs/foundations/gradual-verification"
---

# Verificação Gradual {#gradual-verification}

A verificação no Verum é um **espectro**, não um modo. Um único programa
tipicamente percorre as treze estratégias — `runtime` em protótipos,
`formal` na lógica de negócios, `certified` naquela página de código que
precisa estar certa ou o foguete cai do céu.

Esta página explica a escada, sua semântica, seus custos e quando subir
um degrau.

## Início rápido {#quick-start}

Combine um tipo de refinamento, uma pós-condição de função verificada e um teorema descarregado por SMT em um único módulo executável:

```verum
/// Gradual verification: combine ordinary runtime checks with an SMT-discharged contract in one file.
type BoundedIndex is Int{>= 0 && < 1024};

fn next_slot(idx: BoundedIndex) -> Int
    ensures result >= 1 && result <= 1024
{
    idx + 1
}

theorem slot_stays_positive(idx: Int)
    requires idx >= 0 && idx < 1024
    ensures idx + 1 >= 1 && idx + 1 <= 1024
{
    proof by auto
}

fn main() {
    let n = next_slot(9);
    assert_eq(n, 10);
    print(f"gradual verification ok: next_slot(9) = {n}");
}
```

## Princípio: intenção, não backend {#principle-intent-not-backend}

`@verify(...)` recebe uma **estratégia**, não o nome de um resolvedor. O
compilador despacha para um único adaptador, para o portfólio, para síntese
ou para busca pura de táticas por meio de seu roteador de capacidades com
base no formato do objetivo. Quando uma versão futura adicionar um backend
melhor, suas anotações não mudam.

```verum
@verify(formal)
fn transfer(from: &mut Account, to: &mut Account, amount: Money)
    requires amount > 0 && from.balance >= amount
    where ensures  from.balance == old(from.balance) - amount
    where ensures  to.balance   == old(to.balance)   + amount
{ ... }
```

O atributo `@verify(formal)` diz "use o que funcionar". O roteador examina
a teoria da obrigação — aritmética linear inteira, arranjos sem
quantificadores, vetores de bits — e escolhe um adaptador de acordo.

Veja [verification/smt-routing](/pt-br/docs/verification/smt-routing) para
as regras de despacho.

## As treze estratégias {#the-thirteen-strategies}

A enumeração própria da gramática (`grammar/verum.ebnf`):

```ebnf
verify_attribute = 'verify' , '(' , verify_strategy_list , ')' ;
verify_strategy =
      'runtime' | 'static' | 'formal' | 'proof'
    | 'fast' | 'thorough' | 'reliable'
    | 'certified' | 'synthesize'
    | 'coherent' | 'coherent_static' | 'coherent_runtime'
    | 'complexity_typed' ;
```

### `runtime` {#runtime}

**Intenção**: "verifique em tempo de execução".

- `assert`, `requires`, `ensures` e predicados de refinamento tornam-se
  **pânicos em tempo de execução**.
- Sem SMT. Sem prova estática.
- Custo: nanossegundos a microssegundos por chamada; a verificação é elidida
  quando `debug_assert` é usado e a compilação é de lançamento (release).
- Uso: protótipos, código exploratório, código quente onde o invariante
  ainda não é totalmente conhecido.

```verum
@verify(runtime)
fn experimental(x: Int) -> Int
    requires x > 0
    where ensures  result > 0
{
    x * 2                // requires + ensures verificados em tempo de execução
}
```

### `static` {#static}

**Intenção**: "verifique o que o sistema de tipos conseguir".

- Fluxo de dados: estado mutável não utilizado, leituras não inicializadas,
  casamentos de padrões ausentes.
- CBGR: níveis de referência (veja
  [language/cbgr](/pt-br/docs/language/cbgr)).
- Tipagem de refinamento quando o predicado é nativo de SMT e decidível.
- Nenhum resolvedor é executado para obrigações não triviais — essas se
  tornam verificações em tempo de execução.
- Custo: apenas em tempo de compilação; opte por ela via `@verify(static)`,
  `[verify].default_strategy = "static"` ou `verification = "static"`
  em um perfil de compilação.
- Uso: em todo lugar onde as verificações estáticas do compilador bastarem.

```verum
@verify(static)
fn safe_div(a: Int, b: Int { self != 0 }) -> Int {
    a / b                // nenhuma verificação de divisão por zero necessária
}
```

### `formal` {#formal}

**Intenção**: "prove cada obrigação com o motor SMT".

- Todos os objetivos descarregáveis por SMT são enviados ao resolvedor.
- O resolvedor executa com o tempo limite configurado (`[verify].solver_timeout_ms`
  tem padrão de 10 000 ms em `verum.toml`; `verum verify --timeout`
  tem padrão de 120 s na CLI).
- Objetivos insatisfazíveis tornam-se erros de compilação com um
  contraexemplo.
- Custo: 10 ms – 10 s por obrigação.
- Uso: lógica de negócios, invariantes de domínio, funções críticas em
  serviços normais.
- Este é **o degrau inicial recomendado**. Ele captura a grande maioria
  dos ganhos de verificação sem arrastar os tempos de compilação.

```verum
@verify(formal)
fn balance_after_debit(balance: Money, debit: Money) -> Money
    requires debit >= 0 && balance >= debit
    where ensures  result == balance - debit
    where ensures  result >= 0
{
    balance - debit
}
```

### `proof` {#proof}

**Intenção**: "aqui está minha prova por táticas — reverifique-a".

Historicamente um apelido de `formal`; hoje uma estratégia **distinta**:

- O usuário fornece um bloco de táticas `proof { … }`; o núcleo confiável
  o reverifica.
- Tempo ilimitado de usuário, resultado verificado mecanicamente; admite
  indução e tudo o mais que o SMT sozinho não alcança (ν = ω + 1 — o
  primeiro degrau que domina o SMT puro).
- Uso: teoremas (em oposição a contratos de código), qualquer coisa com uma
  indução ou uma decomposição em lemas.

### `fast` {#fast}

**Intenção**: "prove o máximo que pudermos rapidamente; degrade o restante
para tempo de execução".

- SMT com um tempo limite apertado (`0.3×` o `[verify].solver_timeout_ms` base).
- Obrigações que excedem o tempo limite são rebaixadas silenciosamente para
  verificações em tempo de execução.
- O compilador registra os tempos de verificação e o detalhamento de custos
  (veja `verum verify --profile --show-cost`).
- Custo: 3× mais rápido que `formal` na compilação; custo extra zero em
  tempo de execução para obrigações provadas, custo pequeno para as
  rebaixadas.
- Uso: ciclos iterativos de desenvolvimento, CI em branches, código de baixa
  criticidade onde o tempo de compilação domina o incômodo.

Compromisso: você pode fazer merge de código que a estratégia mais rigorosa
teria rejeitado. Execute `@verify(formal)` na branch main antes do lançamento.

### `complexity_typed` {#complexitytyped}

**Intenção**: "descarregue as obrigações em tempo polinomial dentro de uma
teoria de aritmética limitada".

- Verificação em aritmética limitada: a obrigação é roteada pelo estrato
  `V_0` / `V_1` / `S^1_2` / `V_NP` / `V_PH` / `IΔ_0` escolhido no nível de
  pragma.
- Situa-se estritamente entre `fast` e `formal` na escada (ν = 3).
- Orçamento de CI ≤ 30 s; UNKNOWN degrada para uma aceitação conservadora,
  como `fast`.
- Uso: código sensível à complexidade onde o *próprio limite de recursos*
  faz parte do contrato (garantias em tempo polinomial, provas de
  viabilidade).

### `thorough` {#thorough}

**Intenção**: "lance tudo contra isso em paralelo".

- Coloca adaptadores de resolvedor disponíveis e uma estratégia de busca de
  táticas em corrida paralela.
- O primeiro fechamento bem-sucedido vence.
- Estratégias que falham são tentadas novamente com diferentes táticas,
  conjuntos de lemas e heurísticas.
- Exige a disciplina completa de especificação: cláusulas obrigatórias
  `decreases`, `invariant`, `frame` (ν = ω · 2).
- Custo: 2× mais lento que `formal` no tempo de compilação; custo extra zero
  em tempo de execução.
- Uso: objetivos difíceis que `formal` não conseguiu fechar; módulos
  intensivos em verificação; a passagem de aperto pré-lançamento.

### `reliable` {#reliable}

**Intenção**: "dois resolvedores independentes precisam concordar".

Historicamente um apelido de `thorough`; hoje uma estratégia **distinta**:

- Executa `thorough` e então exige que **motores de verificação
  independentes** retornem UNSAT em concordância; qualquer discordância
  degrada para UNKNOWN (ν = ω · 2 + 1).
- Custo: ≈ 2× `thorough`.
- Uso: resultados cuja confiabilidade será citada — portões de revisão,
  paranoia com bugs de resolvedor, verificação cruzada antes de `certified`.

### `certified` {#certified}

**Intenção**: exigir evidência verificável de forma independente para um
enunciado exato.

Um nome de estratégia por si só não fornece essa evidência. Inspecione o
tipo real de evidência e o resultado do verificador no relatório.
Concordância entre resolvedores, um envelope estrutural de certificado ou
um registro de proveniência do código-fonte não é um termo de prova nativo.
Não há arquivo geral de certificados estrangeiros emitido por
`verum check --export-proofs`.

Os [perfis nativos de reprodução](/pt-br/docs/tooling/native-proof-replay)
fornecem um caminho concreto de verificação para seus julgamentos admitidos.
Seus perfis exatos de código-fonte distinguem teoremas lógicos dependentes
de contratos finitos de corpo de função. A reprodução bem-sucedida exige
que o enunciado real e o certificado passem por ambos os algoritmos nativos
sob o fundamento e os limites selecionados. Enunciados não suportados e
esgotamento de recursos são não sucessos explícitos.

A [exportação de provas para projetos estrangeiros](/pt-br/docs/verification/proof-export)
permanece indisponível até que o enunciado completo tipado do código-fonte
e a prova possam ser transportados pela tradução. Um rótulo de verificação
não estabelece certificação regulatória nem correspondência entre código-fonte
provado e comportamento executável.

### `coherent_static`, `coherent_runtime`, `coherent` {#coherentstatic-coherentruntime-coherent}

**Intenção**: "verifique não apenas a afirmação (α), mas sua coerência com
a história em tempo de execução (ε)".

A família de coerência verifica dois artefatos um contra o outro — o
certificado estático α e o lado ε (a afirmação de comportamento em tempo de
execução anexada em `@enact(epsilon = ...)`):

- **`coherent_static`** — o lado α é verificado ao estilo `certified`, o
  lado ε é descarregado por meio da afirmação ε *simbólica*; sem monitor em
  tempo de execução. Polinomial; orçamento de CI ≤ 60 s (ν = ω·2 + 3).
- **`coherent_runtime`** — lado α `certified`, lado ε verificado em tempo
  de execução por meio da camada de monitor ε em tempo de execução (observe que
  `verum audit --coherent` atualmente relata um status pendente enquanto
  a verificação completa das regras coerentes no núcleo é concluída).
  Limitado a rastros; orçamento de CI ≤ 5 min (ν = ω·2 + 4).
- **`coherent`** — a forma estrita: **tanto** a articulação α quanto a
  coordenada ε são descarregadas em tempo de compilação e o núcleo
  reverifica ambos os certificados. Exponencial simples; orçamento de CI
  ≤ 30 min (ν = ω·2 + 5).

Apoiado pelo maquinário de coerência `verum_kernel::eps_mu` (veja
[Dual áctico](../verification/actic-dual.md) e
[verificação gradual na seção de verificação](../verification/gradual-verification.md)).
Uso: corpora de provas e núcleos onde uma afirmação provada estaticamente
deve corresponder demonstravelmente à semântica executável, e não apenas
coexistir com ela.

### `synthesize` {#synthesize}

**Intenção**: "não verifique minha implementação; gere uma a partir da
especificação".

- Trata a especificação como um problema de síntese.
- Produz um corpo de função que comprovadamente satisfaz o `requires` /
  `ensures` / assinatura de tipo fornecidos.
- Útil para código algébrico simples, tabelas de consulta, máquinas de estado
  que são tediosas demais para escrever à mão.
- Custo: limitado pela profundidade de busca — 5× `formal` para casos
  práticos.
- Uso: geração de código repetitivo, problemas do tipo "eu sei o que quero,
  não como chegar lá".

```verum
@verify(synthesize)
fn maximum(xs: &List<Int>) -> Int
    requires xs.len() > 0
    where ensures  result == max_of(xs)
    where ensures  xs.contains(&result)
{
    // corpo sintetizado pelo compilador
}
```

O motor de síntese é limitado; objetivos complexos de síntese (com
existenciais ou recursão) atualmente falham. Prefira escrever o código e
usar `formal`, a menos que a função seja genuinamente mecânica.

## Padrão sem anotação `@verify` {#default-without-a-verify-annotation}

Funções sem anotação seguem o perfil ativo do projeto e os padrões do
manifesto: os perfis `application` e `systems` usam **`runtime`** como padrão
tanto em `dev` quanto em `release`, enquanto o perfil `research` usa
**`formal`** (`dev` / `test`) e **`certified`** (`release`). Separadamente,
`[verify].default_strategy` em `verum.toml` tem padrão **`"formal"`**
(com `solver_timeout_ms = 10000`).

Para configurar explicitamente os padrões de verificação em todo o projeto:

```toml
# verum.toml
[verify]
default_strategy = "formal"
solver_timeout_ms = 10000
```

## Uma mistura realista {#a-realistic-mixture}

```verum
// Caminho crítico, provado agressivamente
@verify(certified)
public fn verify_signature(msg: &[Byte], sig: &Signature, pk: &PublicKey) -> Bool
    where ensures result => pk.verifies(msg, sig)
{ ... }

// Lógica de domínio; SMT em potência máxima
@verify(formal)
public fn transfer(from: &mut Account, to: &mut Account, amount: Money)
    requires amount > 0
    where ensures  from.balance + to.balance == old(from.balance + to.balance)
{ ... }

// Código comum — segue o padrão do perfil ativo
public fn format_duration(d: Duration) -> Text { ... }

// Código de protótipo; refinar depois
@verify(runtime)
fn experimental_retry_policy(attempt: Int) -> Duration { ... }
```

Cada anotação é explícita. Na hora da revisão, você pode procurar rótulos de
estratégia e perguntar "por que isto ainda está em `runtime`?" ou "isto
merece `certified`?".

## Subindo a escada {#moving-up-the-ladder}

A promoção é **mecânica**:

1. Comece em `runtime`. Escreva asserções. Teste.
2. Inspecione `verum verify --profile --show-cost` (ou
   `verum verify --ladder`) — ele relata os tempos por função, o detalhamento
   de custos e os veredictos de estratégia.
3. Anote invariantes críticos com tipos de refinamento ou cláusulas `ensures`.
4. Promova para `@verify(formal)`; o compilador emite obrigações SMT.
5. Para a fatia crítica, escale para `@verify(thorough)` ou
   `@verify(certified)`.

A cada passo **o código não muda** — apenas a garantia muda.

## Resumo de custos {#costs-summary}

| Estratégia         | Tempo de compilação vs. base | Custo em tempo de execução |
|--------------------|------------------------------|----------------------------|
| `runtime`          | igual                        | verificação de pânico por chamada |
| `static`           | igual (linha de base)        | zero                       |
| `fast`             | +5-15% por função            | algumas verificações de pânico |
| `complexity_typed` | limitado (≤ 30 s orç. de CI) | zero (UNKNOWN rebaixa como `fast`) |
| `formal`           | +20-50% por função           | zero                       |
| `proof`            | tempo de tática do usuário; reverificação no núcleo é rápida | zero |
| `thorough`         | +50-150% por função          | zero                       |
| `reliable`         | ≈2× `thorough` (dois resolvedores) | zero                 |
| `certified`        | +200-500% por função         | zero                       |
| `coherent_static`  | polinomial (≤ 60 s orç. de CI) | zero                     |
| `coherent_runtime` | ≤ 5 min orçamento de CI      | monitor ε em caminhos rastreados |
| `coherent`         | exponencial simples no pior caso | zero                   |
| `synthesize`       | +500%+ por função            | zero                       |

Em relação à linha de base totalmente não verificada. Números reais
dependem da complexidade do objetivo; espere algo mais próximo de 10× para
projetos bem ajustados e 100× nos raros casos patológicos.

## O que gradual *não* significa {#what-gradual-does-not-mean}

Verificação gradual não é "pague mais para obter mais". A descarga por SMT
é **gratuita em tempo de execução** — obrigações provadas são apagadas por
completo.

O que você paga é o tempo de compilação e o custo cognitivo de escrever o
invariante. O *produto* — o binário — é frequentemente **menor** quando
mais é provado, porque verificações redundantes em tempo de execução
desaparecem.

Gradual também não é uma **continuidade** de confiança: uma função `runtime`
não é parcialmente confiável para um chamador `formal`. A própria anotação
`formal` do chamador significa "prove suas obrigações"; se algumas vierem de
um chamado `runtime`, o resolvedor as verá como axiomas — o que é
claramente marcado na saída da prova e em qualquer certificado
`.vproof` elaborado (reverificado via `verum check-proof`).

## Interação com estratégias `@verify` através de fronteiras de chamada {#interaction-with-verify-strategies-across-call-boundaries}

Quando uma função `@verify(formal)` chama uma função `@verify(runtime)`:

- O `ensures` do chamado torna-se uma **premissa em tempo de compilação**
  no contexto do chamador.
- O `requires` do chamado ainda precisa ser descarregado no ponto de
  chamada (pela estratégia do chamador).

Este é o único ponto em que as estratégias não são estritamente aditivas —
mas é o padrão certo. Ele permite que a arquitetura "núcleo formal, casca em
tempo de execução" funcione: funções da casca usam `runtime`, não provam
nada, mas suas assinaturas alimentam as provas do núcleo.

## Ferramental {#tooling}

- **`verum check`** — verifica tipos e executa verificações estáticas sob a
  configuração ativa.
- **`verum check -Z verify.default_strategy=formal`** (ou
  **`verum build --verify formal`**) — sobrescreve temporariamente a estratégia
  de verificação padrão pela CLI.
- **`verum verify --profile` / `--show-cost` / `--ladder`** — relata
  tempos de verificação por função, detalhamentos de custo e veredictos da
  escada de 13 estratégias (passe `--export <PATH>` para salvar em JSON).
- **[Reprodução nativa de provas](/pt-br/docs/tooling/native-proof-replay)** —
  verifica um julgamento nativo exato ou uma declaração de código-fonte
  suportada sob um perfil explícito.

Veja [tooling/cli](/pt-br/docs/tooling/cli) para a superfície completa de
comandos.

## Veja também {#see-also}

- **[Princípios de Engenharia](/pt-br/docs/foundations/principles)** — princípio 4.
- **[verification/gradual-verification](/pt-br/docs/verification/gradual-verification)** —
  a mecânica de como as estratégias se compõem.
- **[verification/smt-routing](/pt-br/docs/verification/smt-routing)** —
  como o roteador escolhe backends.
- **[verification/proofs](/pt-br/docs/verification/proofs)** — um exemplo
  completo promovendo uma função na escada.
- **[language/proof-dsl](/pt-br/docs/language/proof-dsl)** — provas em
  nível de teorema que sustentam as estratégias `formal` / `certified`.
