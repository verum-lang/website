---
sidebar_position: 3
title: "Roteamento SMT"
description: "Documentação do Verum: Roteamento SMT."
locale: "pt-br"
canonicalId: "verification/smt-routing"
canonicalSha256: "0bf38a8e3dedd8c4"
slug: "/pt-br/docs/verification/smt-routing"
---

# Roteamento SMT {#smt-routing}

A camada de verificação do Verum despacha cada obrigação por meio de um
**roteador de capacidades** que classifica a obrigação por teoria e
escolhe um backend apropriado. Esta página documenta a política de
roteamento.

:::note{title="Detalhe de implementação vs. contrato da linguagem"}
A linguagem em si **não assume nenhum compromisso com um backend de
verificação específico**. A versão atual inclui múltiplos backends SMT
atrás do roteador porque essa combinação cobre as teorias de que a camada
de verificação do Verum precisa. Sempre que um perfil de backend
específico for nomeado abaixo, trate-o como uma nota sobre a implementação
atual — o contrato do roteador é o que sustenta a garantia. Uma revisão
futura pode substituir inteiramente os solucionadores subjacentes por um
verificador nativo do Verum; o contrato acima desta página não muda.
:::

## Início rápido {#quick-start}

Prove um cálculo de ponto médio seguro contra overflow (`bounded_mid`) sob `@verify(formal)`
usando aritmética inteira linear roteada automaticamente para o backend SMT:

```verum
@verify(formal)
fn bounded_mid(lo: Int, hi: Int { self >= lo }) -> Int
    where ensures result >= lo,
          ensures result <= hi
{
    lo + (hi - lo) / 2
}

fn main() {
    assert_eq(bounded_mid(10, 20), 15);
    assert_eq(bounded_mid(5, 5), 5);
    print(f"smt-routing ok: mid={bounded_mid(10, 20)}");
}
```

## Por que mais de um backend {#why-more-than-one-backend}

Nenhum procedimento de decisão único é o melhor em todas as teorias.
Empiricamente, as teorias agrupam-se em perfis de capacidade, e o roteador
classifica as obrigações em um desses perfis antes de despachar:

| Teoria                                    | Perfil de capacidade |
|-------------------------------------------|----------------------|
| Aritmética inteira linear (LIA)           | `arith-core` |
| Vetores de bits                           | `bv` |
| Arrays                                    | `array` |
| Quantificadores (geral, estilo MBQI)      | `quantifier-mbqi` |
| Strings                                   | `strings` |
| Aritmética real não linear                | `nlra` |
| Busca de modelos finitos                  | `fmf` |
| Síntese (SyGuS)                           | `synthesis` |
| Raciocínio abdutivo                       | `abduction` |
| Otimização (MaxSMT)                       | `optimisation` |
| Interpolação                              | `interpolation` |

O **roteador de capacidades** do Verum classifica cada obrigação pelas
teorias que ela usa e despacha para um backend cujo perfil as cubra.

## Como você solicita roteamento {#how-you-request-routing}

Você não seleciona backends diretamente. O roteador de capacidades escolhe
o backend com base na combinação de teorias da obrigação; você escolhe a
*estratégia* (quanto esforço gastar). As estratégias que tocam a camada
SMT:

### `@verify(formal)` — backend único via roteador (padrão) {#verify-formal-single-backend-via-the-router-default}

O roteador inspeciona cada obrigação. Obrigações que misturam teorias
clássicas (LIA + vetores de bits + arrays) seguem o caminho `arith-core`;
obrigações envolvendo strings, aritmética não linear ou busca de modelos
finitos seguem os caminhos `strings`/`nlra`/`fmf`. Obrigações mistas vão
para o perfil que cobrir todas as teorias envolvidas.

### `@verify(fast)` — backend único, timeout curto {#verify-fast-single-backend-tight-timeout}

Mesma decisão do roteador, mas o backend recebe 30% do timeout base e
técnicas caras (portfólio, extração de provas) são ignoradas. Obrigações
que não se resolvem rapidamente retornam como `unknown` e recaem em uma
verificação em tempo de execução.

### `@verify(thorough)` / `@verify(reliable)` — portfólio {#verify-thorough-verify-reliable-portfolio}

Cada obrigação é despachada para **múltiplos backends** além de busca de
provas baseada em táticas, tudo em paralelo. O primeiro `unsat` vence:

- Ambos `unsat`: aceito.
- Ambos `sat` com contraexemplos correspondentes: rejeitado com o
  contraexemplo.
- `unsat` de um, `sat` de outro: **discordância de backends** — o
  objetivo é sinalizado e exige revisão manual (muito raro).
- Timeouts: tratados conforme a política `[verify]`.

Multiplicador de timeout: 2× a base. Recomendado para código crítico de
segurança.

### `@verify(certified)` — portfólio com validação cruzada ortogonal {#verify-certified-portfolio-plus-orthogonal-cross-validation}

Executa `thorough` e adicionalmente reverifica a obrigação resultante
com uma técnica ortogonal (`solve_cross_validate`). Discordância é um
erro rígido de compilação. Termos de prova nativos fechados são
verificados por meio de `verum check-proof` (`.vproof` /
`verum-native/1`). Observe que `verum export` oferece suporte a
`typed-ir` e `owl2-fs` e recusa formatos de assistentes de prova externos
(Lean, Coq, Agda, Dedukti, Metamath) com código de saída `106` antes de
gravar qualquer saída — veja [Exportação de provas](./proof-export.md).
Multiplicador de timeout: 3×.

### `@verify(synthesize)` — síntese {#verify-synthesize-synthesis}

Trata a obrigação como um *problema de síntese* — dada uma especificação,
o verificador deve gerar um termo que a satisfaça em vez de verificar um
termo fornecido. O roteador despacha para um backend cujo perfil de
capacidade cubra a superfície de síntese. A obrigação deve carregar uma
especificação explícita de alvo de síntese `SyGuSProblem`; requisições de
síntese sem uma assinatura de função alvo são rejeitadas com um erro
claro em vez de serem roteadas silenciosamente via satisfatibilidade.
Usado para geração de invariantes, preenchimento de lacunas e busca de
táticas. Multiplicador de timeout: 5×.

## Classificação {#classification}

O roteador de capacidades classifica cada obrigação percorrendo sua AST:

1. Percorre a AST da obrigação.
2. Marca cada nó com sua teoria:
   - aritmética (LIA / NIA)
   - vetor de bits
   - array
   - string
   - sequência
   - tipo de dados
   - quantificador
3. Calcula a união das teorias.
4. Consulta `(conjunto-de-teorias, preferência) → perfil de backend` na
   tabela de capacidades.

Inspecione decisões agregadas de roteamento e estatísticas por teoria com
`verum smt-stats` (ou `verum smt-stats --json`):

```text
  Strategy dispatch
    Single-engine routing:     3783  ( 98.8%)
    Parallel (thorough):         47  (  1.2%)
    Cross-validated:              0  (  0.0%)

  Per-theory breakdown
    LIA        3281 goals,  100.0% solved,    12.00 ms avg
    String      502 goals,   98.4% solved,    34.00 ms avg
```

## Alternativa de contingência {#fallback}

O Verum trata backends secundários não como uma "segunda escolha", mas
como um **portfólio complementar de procedimentos de decisão**. Backends
diferentes têm forças disjuntas: quando um retorna `unknown` em uma
obrigação, outro frequentemente a decide, e vice-versa. A contingência é
automática e transparente — os usuários nunca selecionam backends
manualmente.

### Dois níveis de roteamento {#two-levels-of-routing}

**Nível 1 — roteador de capacidades de nível superior.** Inspeciona a
combinação de teorias da obrigação e escolhe antecipadamente o perfil de
backend *preferido*. É o que `@verify(formal)` usa: um backend por
obrigação, decidido por classificação de teoria (veja a tabela acima).

**Nível 2 — contingência na descarga do caminho de prova.** Dispara
dentro do pipeline de prova de teoremas (`proof by auto`, `proof by smt`,
despacho SMT no nível de táticas). O pipeline submete o objetivo ao
backend primário primeiro. Em caso de `Unknown`, a contingência ressubmete
a *mesma obrigação* a um backend complementar com um procedimento de
decisão diferente. Resultados:

- `Unsat` de qualquer backend → objetivo é válido; o registro de prova
  anota qual perfil de backend o decidiu.
- `Sat` → contraexemplo, rejeita.
- Todos `Unknown` → `SmtTimeout`, passa para a próxima tática ou relata
  como não provado.

Telemetria e metadados de envelope retêm a tag do backend decisor para
que auditores saibam qual procedimento de decisão descarregou uma
obrigação.

### Gatilhos de contingência {#fallback-triggers}

```
primário Unknown      →  backend complementar (mesma obrigação, novo contexto)
complementar Tmo      →  primário (simétrico — menos comum na prática)
```

Configurável via `verum.toml` (`[verify.modules."..."]` é analisado no esquema do manifesto como uma chave prospectiva de substituição por módulo):

```toml
[verify]
default_strategy  = "formal"
solver_timeout_ms = 5000

[verify.modules."crypto.signing"]
strategy          = "certified"
solver_timeout_ms = 60000
```

## Cache {#caching}

Cada obrigação possui uma impressão digital SMT-LIB. Resultados de prova
(ignorando proveniência) são armazenados em cache entre compilações. O
cache:

- é por projeto (`.verum/verify-cache`, configurável via `[verify].cache_dir`);
- sobrevive a atualizações de backend se o SMT-LIB da obrigação for
  idêntico;
- é invalidado quando versões de backend mudam de maneiras que possam
  alterar a semântica (teorias corrigidas, novos procedimentos de decisão).

Inspecione as estatísticas de roteamento ou limpe os veredictos em cache:

```bash
$ verum smt-stats              # imprime estatísticas agregadas de roteamento
$ verum smt-stats --reset      # limpa a telemetria em .verum/state/smt-stats.json
$ rm -rf .verum/verify-cache   # limpa os veredictos SMT em cache para forçar a reverificação
```

## Telemetria {#telemetry}

Habilite estatísticas persistentes de roteamento com `verum build --smt-stats`
ou `[verify].enable_telemetry = true` / `[verify].persist_stats = true` em
`verum.toml`. Contagens e tempos agregados são gravados em
`.verum/state/smt-stats.json` (ou `$VERUM_STATE_DIR/smt-stats.json`) e
inspecionados via `verum smt-stats [--json] [--reset]`.

## Escrevendo obrigações amigáveis ao solucionador {#writing-solver-friendly-obligations}

- **Evite quantificadores ilimitados** sempre que possível.
  `forall i: Int. P(i)` é um último recurso; `forall i in 0..n. P(i)`
  geralmente é suficiente.
- **Mantenha a não linearidade local**. `a * b * c` é aceitável;
  `(a * b * c) / (d * e * f)` convida à lentidão.
- **Prefira predicados nomeados** (via reflexão) em vez de fórmulas
  embutidas — o verificador pode reutilizar fragmentos de prova.

## Limitações {#limitations}

- Atualizações de backend são testadas contra a suíte completa de
  conformidade da VCS, mas o comportamento do backend não é reprodutível
  bit a bit entre versões.
- O roteador é calibrado contra um conjunto de benchmarks; cargas de
  trabalho incomuns podem ver roteamento subótimo. Escale a estratégia
  (`@verify(thorough)`) em vez de forçar um backend — o roteador sempre
  escolhe corretamente se tiver tempo suficiente.

## O roteador, o núcleo e a TCB {#the-router-the-kernel-and-the-tcb}

O roteador de capacidades escolhe *para qual* backend despachar; ele não
admite um resultado de solucionador no núcleo mínimo de provas. Um
envelope `SmtCertificate` carrega bytes opacos de rastro do solucionador,
uma tag de backend, uma tag de regra e um hash de obrigação. Dentro de
`verum_kernel`, `replay_smt_cert` valida esses campos do envelope (versão
do esquema, backend conhecido, rastro não vazio, tag de regra e hash de
obrigação) e então retorna incondicionalmente
`Err(KernelError.UnsupportedSmtCertificate)` — rastros de solucionadores
SMT **não** são reconstruídos nem confiados de forma independente pelo
núcleo de provas.

Consequentemente, obrigações descarregadas via SMT retêm confiança no
backend solucionador roteado e na camada de tradução
`verum_smt::translate` (a validação cruzada sob `@verify(reliable)` /
`@verify(certified)` mitiga defeitos de solucionador único exigindo
acordo independente, em vez de reproduzir passos do solucionador no
núcleo). A admissão independente pelo núcleo aplica-se a termos de prova
nativos fechados (`.vproof` / `verum-native/1`) verificados por
`verum check-proof` e `verum_proof`. Veja
**[Arquitetura → núcleo confiável](/pt-br/docs/architecture/trusted-kernel)**
para a contabilização completa dos limites de confiança.

## A superfície de decisão `SolverChoice` {#the-solverchoice-decision-surface}

Internamente, `verum_smt::capability_router::SolverChoice` classifica
cada resultado de despacho em quatro categorias de roteamento:

| Categoria | Quando o roteador a escolhe |
|---|---|
| Backend primário único (`confidence`, `reason`) | A obrigação corresponde a um perfil que o backend primário trata com eficiência (LIA, vetores de bits, arrays, MaxSMT, interpolação). |
| Backend complementar único (`confidence`, `reason`) | Strings, sequências, busca de modelos finitos, síntese, raciocínio abdutivo ou não linear com quantificadores em que o backend complementar é preferido. |
| `Portfolio { timeout_ms, tie_breaker }` | Ambos os backends executam em paralelo e a primeira resposta definitiva vence; `tie_breaker` (`TieBreaker`) ordena retornos simultâneos. |
| `CrossValidate { strictness, timeout_ms }` | `@verify(reliable)` e `@verify(certified)` — ambos os backends devem concordar independentemente segundo `CrossValidationStrictness` (`ResultOnly`, `WithModel` ou `WithProof`). |

Os campos `confidence` (`[0.0, 1.0]`) e `reason` são registrados na
struct interna `SolverChoice` para diagnósticos de roteamento e logging.
Na CLI, contagens agregadas de roteamento (motor único, portfólio
paralelo, validação cruzada) e estatísticas por teoria são
inspecionadas com `verum smt-stats` e `verum smt-stats --json` (e limpas
com `verum smt-stats --reset`).

## Backends especializados além do conjunto de propósito geral {#specialised-backends-beyond-the-general-purpose-pool}

Três backends adicionais são registrados:

| Backend | Finalidade |
|---------|------------|
| `dependent_backend` | obrigações Π/Σ que a camada SMT geral não consegue descarregar diretamente |
| `exhaustiveness_backend` | provas de exaustividade de correspondência de padrões |
| `refinement_backend` | verificações de subsunção de tipos de refinamento |

O roteador classifica cada obrigação no backend *mais restrito* capaz de
decidi-la; os backends de propósito geral mais amplos atuam como
contingência quando os especializados rejeitam. Isso mantém os caminhos
especializados rápidos e usa o caminho geral mais lento apenas quando
necessário.

## Despachantes específicos de domínio {#domain-specific-dispatchers}

Além dos backends de propósito geral, o Verum fornece *despachantes*
focados — um para cada conceito da linguagem Verum que possui um
procedimento de decisão no nível de verificação. Cada despachante
reutiliza a infraestrutura existente do roteador de capacidades (sem nova
superfície FFI) e produz um resultado estruturado que o verificador mapeia
para um nível de diagnóstico.

| Despachante | Finalidade |
|---|---|
| `count_o_dispatch` | `count_o_unbounded` de OWL 2 → Busca de Modelos Finitos quando o tipo de refinamento envolvente carrega um limite de cardinalidade. Veja [OWL 2 §5](./owl2.md#5-the-counto-quantifier-of-quantity). |
| `count_o_recognizer` | Pré-passagem que percorre a AST invocada a partir de `RefinementVerifier::verify_refinement`. Detecta a forma conjuntiva canônica `count_o_unbounded`, constrói uma `CountOQuery` e roteia através do despachante acima — tornando o arcabouço estendido estrutural em vez de isolado. |

O exemplo de `count_o_dispatch` é ilustrativo do padrão:

1. A verificação de refinamento no lado Verum encontra
   `count_o_unbounded(None, P)` em um contexto como
   `{x : Int | x ≤ K ∧ x = count_o(_, P)}`.
2. O despachante constrói uma `CountOQuery` (corpo do predicado em
   SMT-LIB, nome do sort individual, limite de cardinalidade).
3. Um sinalizador do roteador de capacidades indica "busca de modelos
   finitos necessária", roteando a consulta para um backend cujo perfil
   cobre FMF.
4. O despachante emite uma `FmfQuery` sobre um sort não interpretado com
   cardinalidade ≤ K, chama o backend FMF e extrai a contagem a partir do
   modelo descoberto.
5. O `CountOResult` de 4 variantes (`Decided` / `BoundExceeded` /
   `Unsupported` / `Timeout`) é mapeado para promoção-a-erro /
   contingência-silenciosa / falha-suave conforme o nível de diagnóstico.

No modo stub (sem o backend FMF vinculado), o despachante retorna
`Unsupported` e a contingência V1 `Maybe.None` do chamador é executada —
mantendo o caminho de compilação aberto sem depender rigidamente de um
solucionador externo específico.

## Veja também {#see-also}

- **[Verificação gradual](/pt-br/docs/verification/gradual-verification)**
  — a superfície de 13 estratégias e a arquitetura de despacho em duas
  camadas.
- **[Reflexão de refinamento](/pt-br/docs/verification/refinement-reflection)**
  — como predicados refletidos estendem o vocabulário do verificador sem
  expandir a TCB.
- **[Axiomas de arcabouço](/pt-br/docs/verification/framework-axioms)** —
  postulados explícitos (Lurie HTT, Connes, Petz, ...) para resultados que
  nenhum backend SMT consegue descarregar.
- **[Arquitetura → integração SMT](/pt-br/docs/architecture/smt-integration)**
  — o tratamento interno de obrigações pelo compilador.
- **[Arquitetura → núcleo confiável](/pt-br/docs/architecture/trusted-kernel)**
  — limites de confiança que separam a verificação de termos de prova nativos da
  validação de envelope SMT (`Err(KernelError.UnsupportedSmtCertificate)`).
