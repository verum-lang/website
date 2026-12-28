---
sidebar_position: 10
title: "Corpus — primitivas entre cogs"
description: "O lado do corpus em ATS-V: variantes de CorpusInvariant, declarações @arch_corpus, percorredor transitivo de pares (AP-019 / AP-024) e pontes entre fundações. A primitiva arquitetural que vive um nível acima do Shape por cog."
slug: "/pt-br/docs/architecture-types/primitives/corpus"
locale: "pt-br"
canonicalId: "architecture-types/primitives/corpus"
canonicalSha256: "9cfd290d8d8a4f87"
---

# Corpus — primitivas entre cogs {#corpus-cross-cog-primitives}

As oito primitivas por cog ([Capability](./capability.md),
[Boundary](./boundary.md), [Composition](./composition.md),
[Lifecycle](./lifecycle.md), [Foundation](./foundation.md),
[Tier](./tier.md), [Stratum](./stratum.md), [Shape](./shape.md))
descrevem a intenção arquitetural de um *único cog*. Alguns defeitos
arquiteturais não são por cog: eles só se manifestam quando dois ou mais
cogs se compõem. As **primitivas de corpus** são o maquinário para essas
verificações entre cogs.

Esta página completa o catálogo de primitivas. Onde as primitivas por cog
respondem "como *este* cog se parece?", as primitivas de corpus
respondem "como o *grafo inteiro de cogs* se parece em conjunto?"

## 1. Por que uma primitiva separada {#1-why-a-separate-primitive}

As verificações `@arch_module(...)` por cog disparam durante a compilação
do próprio cog — disciplina de capacidades, integridade de ciclo de vida e
o catálogo de 46 padrões (`AP-001`..`AP-046`) de defeitos arquiteturais.
Mas um cog não pode, por si só, saber coisas como:

- Se sua cadeia `composes_with` forma um ciclo de múltiplos saltos.
- Se a fundação que ele reivindica é *consistente* com todo cog que ele
  alcança transitivamente.
- Se as capacidades que ele exige em `requires` são *expostas* por algum
  cog em outro lugar do corpus (ou registradas como externas).
- Se algum cog a dois ou mais saltos de distância regride o ciclo de vida
  abaixo do posto que este cog reivindica.

Cada um desses é uma propriedade emergente de todo o grafo de composição.
O ATS-V os modela com o esquema de atributo `@arch_corpus(...)` e
`verum_kernel::arch_corpus::verify_corpus` (exercitado por testes do
núcleo e por `verum audit --arch-discharges` via `arch_probe`), ao lado
do percorredor CLI de corpus inteiro `verum audit --arch-corpus`. (Hoje
`parse_arch_corpus` ainda não possui chamadores no compilador/CLI, e
`verum audit --arch-corpus` executa o motor de antipadrões por cog
sobre módulos anotados em vez de invocar `verify_corpus` diretamente.)
A superfície do lado Verum reside em
[`core.architecture.corpus`](https://github.com/verum-lang/verum/blob/main/core/architecture/corpus.vr);
a implementação do lado do núcleo reside em
[`crates/verum_kernel/src/arch_corpus.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_kernel/src/arch_corpus.rs).

## 2. Os quatro invariantes canônicos de corpus {#2-the-four-canonical-corpus-invariants}

```verum
public type CorpusInvariant is
    | NoCircularDependencies
    | FoundationConsistency
    | NoLAbsClaim
    | CapabilityClosure;
```

O tamanho do elenco é fixado em exatamente **4** (imposto por
`corpus_invariant_roster_size_invariant()` do lado Verum e por
`architectural_pin_4_invariants_in_canonical_list` no núcleo; consulte
[cross-side-pin](../cross-side-pin.md)).

### 2.1 `NoCircularDependencies` {#2-1-nocirculardependencies}

O fechamento transitivo das arestas `composes_with` é um DAG. Isso é por
corpus, em vez de por cog, porque a detecção de ciclos exige o grafo
completo: a declaração local do cog `A` de que compõe com `B` não
carrega informação sobre se `B` (ou o fechamento transitivo de `B`)
alcança `A`.

O núcleo executa detecção de ciclos em profundidade
(`check_no_circular_dependencies`) sobre o grafo `composes_with` a partir
de cada cog e relata um `CorpusViolation` listando todo cog participante
de um ciclo em `affected_cogs` (cobrindo tanto auto-laços diretos quanto
anéis de múltiplos saltos).

**Nota**: o defeito por cog [`AP-003 DependencyCycle`](../anti-patterns/classical.md#ap-003)
verifica a participação em ciclos para um cog individual em relação ao
`composes_graph` fornecido; `NoCircularDependencies` agrega todos os cogs
cíclicos no corpus em um único relatório em nível de corpus.

### 2.2 `FoundationConsistency` {#2-2-foundationconsistency}

Todo par de cogs `(A, B)` no corpus deve habitar fundações compatíveis:

- Se `A.foundation == B.foundation`, o par é trivialmente consistente.
- Se `A.foundation` for diretamente subsumida por `B.foundation` (ou
  vice-versa) sob as inclusões canônicas `Mltt → Cic` e `Hott → Cubical`,
  o par é consistente sem uma ponte.
- Caso contrário, `check_foundation_consistency` relata uma
  `CorpusViolation` (ela verifica igualdade e subsunção direta entre os
  shapes do corpus sem consultar `foundation_bridges` nem marcadores
  `@framework(...)`; pontes explícitas documentam a fronteira para
  auditorias humanas e de axiomas de arcabouço).

Sem uma ponte, refinamentos válidos na fundação de `A` podem ser
avaliados de forma incompatível na de `B`. Incompatibilidades diretas entre
pares disparam [`AP-005 FoundationDrift`](../anti-patterns/classical.md#ap-005);
cadeias de múltiplos saltos disparam
[`AP-019 FoundationDowngrade`](../anti-patterns/articulation.md#ap-019)
por meio do percorredor transitivo de pares (§5).

### 2.3 `NoLAbsClaim` {#2-3-nolabsclaim}

Nenhum cog no corpus pode declarar `stratum: MsfsStratum.LAbs`. `LAbs` é
a fronteira absoluta vazia descartada por AFN-T α (Teorema 5.1 do MSFS) —
nunca reivindicável por um cog produtivo. O defeito por cog
[`AP-011 AbsoluteBoundaryAttempt`](../anti-patterns/articulation.md#ap-011)
captura a declaração local; `NoLAbsClaim` é seu espelho de rede de
segurança do portão de corpus em todo cog do registro.

### 2.4 `CapabilityClosure` {#2-4-capabilityclosure}

Para todo cog `A` no corpus, toda entrada de `A.requires` deve satisfazer
ao menos uma das condições:

- Algum cog `B` no corpus expõe a capacidade correspondente (`B.exposes` a
  contém).
- A capacidade é uma capacidade personalizada cujo marcador aparece na
  ontologia canônica de capacidades da linha de base
  [`core.architecture.capability_ontology`](https://github.com/verum-lang/verum/blob/main/core/architecture/capability_ontology.vr)
  (`ATS_V_CANONICAL_CAPABILITIES`, 7 entradas de linha de base: `logger`,
  `metrics`, `tracing`, `config_read`, `config_admin`,
  `supervisor_spawn`, `kernel_intrinsic`, das quais `config_admin` e
  `kernel_intrinsic` definem `transfers_privilege: true`).

Sem fechamento, o corpus possui *requisitos não atendidos* — um cog pede
uma capacidade que nenhum cog par expõe nem a ontologia de linha de base
registra como externa.

## 3. Os tipos estruturados de diagnóstico {#3-the-structured-diagnostic-types}

```verum
public type CorpusViolation is {
    kind:           CorpusInvariant,
    summary:        Text,
    human_message:  Text,
    affected_cogs:  List<Text>,
};

public type CorpusReport is {
    total_cogs: Int,
    violations: List<CorpusViolation>,
};
```

Do lado do núcleo em Rust (`verum_kernel::arch_corpus::CorpusViolation`),
o primeiro campo chama-se `invariant: CorpusInvariant`. `CorpusReport` é o
resultado agregado. Uma lista `violations` vazia significa que o corpus
passou em todos os quatro invariantes:

```verum
public fn corpus_report_is_load_bearing(r: CorpusReport) -> Bool {
    r.violations.len() == 0
}
```

Auxiliares complementares de dados puros em `core.architecture.corpus`
incluem `corpus_invariant_tag`, `corpus_invariant_name`,
`corpus_invariant_full_list`, `corpus_invariant_roster_size_invariant` e
`corpus_report_empty`. Na CLI, `verum audit --arch-corpus` executa a
análise de corpus inteiro entre cogs e sai com código diferente de zero
quando violações são encontradas.

## 4. A anotação — `@arch_corpus(...)` {#4-the-annotation-archcorpus}

Onde `@arch_module(...)` anota um único cog, `@arch_corpus(...)` é o
esquema de atributo em nível de raiz para um binário ou biblioteca
multi-cog. O parser do núcleo (`verum_kernel::arch_parse::parse_arch_corpus`
— atualmente exercitado por testes unitários do núcleo e ainda não
conectado ao compilador nem ao driver da CLI) analisa dois campos
nomeados opcionais em `verum_kernel::arch::ArchCorpusAttr`:

- **`invariants`** — `List<CorpusInvariant>` selecionando quais
  invariantes verificar (omiti-lo ou passar `[]` usa por padrão todos os
  quatro invariantes de linha de base).
- **`foundation_bridges`** — lista de tuplas de dois elementos
  `(peer_cog, framework_corpus_label)` autorizando composição entre
  fundações para o par nomeado.

```verum
@arch_corpus(
    invariants: [
        CorpusInvariant.NoCircularDependencies,
        CorpusInvariant.FoundationConsistency,
        CorpusInvariant.NoLAbsClaim,
        CorpusInvariant.CapabilityClosure,
    ],
    foundation_bridges: [
        ("my_app.external_oidc", "zfc_to_cic_bridge"),
    ],
)
module my_app.root;
```

Passar nomes de campos não reconhecidos para `@arch_corpus(...)` produz
`ArchParseError.UnknownField`. Quando `invariants` é omitido, o elenco
canônico completo de 4 invariantes aplica-se por padrão.

## 5. Percorredor transitivo de pares (AP-019 / AP-024) {#5-transitive-peer-walker-ap-019-ap-024}

Dois antipadrões no catálogo de 46 padrões realizam análise de corpus em
**múltiplos saltos** — eles disparam quando uma cadeia `composes_with` de
comprimento `≥ 2` alcança um cog que viola o predicado, complementando as
verificações de salto único `AP-005` e `AP-009`:

| Antipadrão | Predicado (profundidade ≥ 2) | Resolvedor |
|---|---|---|
| AP-019 `FoundationDowngrade` | `start.foundation ≠ peer.foundation` e nenhuma subsume diretamente a outra | `resolve_transitive_foundation_downgrades` |
| AP-024 `TransitiveLifecycleRegression` | `peer.lifecycle.rank() < start.lifecycle.rank()` ao longo da cadeia | `resolve_transitive_lifecycle_regressions` |

A primitiva compartilhada de teoria dos grafos reside em
[`crates/verum_kernel/src/arch_transitive.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_kernel/src/arch_transitive.rs)
como um percorredor em profundidade que expõe `for_each_transitive_peer`:

| Parâmetro | Papel |
|-----------|-------|
| `start`    | O nome do cog inicial (`&str`). |
| `registry` | O registro de shapes de cogs (`&BTreeMap<String, Shape>`), indexado por nome. |
| `visit`    | Um callback invocado uma vez por par alcançável, retornando `ControlFlow<()>`. |

O percorredor emite `PeerVisit { path, shape }` para cada cog alcançável
na profundidade `≥ 1` (`start` em si não é emitido), com `path` registrando
a cadeia de `start` até o cog visitado inclusive. Resolvedores por AP
filtram por `visit.depth() >= 2` (equivalente a `path.len() >= 3`, já que
a profundidade 1 já é coberta por `AP-005` e `AP-009`).

### 5.1 Por que um percorredor compartilhado {#5-1-why-a-shared-walker}

Consolidar a travessia DFS, a deduplicação de ciclos e a limitação de
profundidade em um único módulo do núcleo evita deriva entre verificações
de múltiplos saltos:

- **Semântica de ciclos consistente** — todo verificador transitivo
  compartilha a mesma deduplicação por conjunto de visitados.
- **Limite de profundidade compartilhado** — uma única constante
  `MAX_TRANSITIVE_DEPTH` limita todas as travessias transitivas.
- **Ponto único de reutilização** — verificações adicionais de múltiplos
  saltos (como análise de `AP-022 CapabilityLaundering` em múltiplos
  saltos) baseiam-se em `for_each_transitive_peer` em vez de duplicar
  lógica DFS.

### 5.2 Prevenção de ciclos {#5-2-cycle-prevention}

Grafos `composes_with` devem ser acíclicos (`AP-003` e
`NoCircularDependencies` impõem a aciclicidade). O percorredor ainda se
defende contra ciclos quando `AP-003` ainda não disparou ou o registro
está parcialmente populado: cada nome de cog visitado é registrado em um
`BTreeSet<String>`, e revisitar qualquer cog já visto faz curto-circuito.

### 5.3 Limite de profundidade {#5-3-depth-bound}

`MAX_TRANSITIVE_DEPTH = 32` limita a profundidade de recursão em grafos
adversariais ou degenerados. Quando `path.len() >= MAX_TRANSITIVE_DEPTH`,
o percorredor para de descer mais naquele ramo e continua o restante da
travessia sem emitir visitas mais profundas.

## 6. Pontes entre fundações — `@framework(...)` {#6-cross-foundation-bridges-framework}

Quando um corpus mistura fundações que não se encontram em uma relação
canônica de subsunção (por exemplo `Foundation.ZfcTwoInacc` e
`Foundation.Cic`), a citação da ponte é registrada na declaração de ponte
com `@framework(bridge_corpus, "...")`, enquanto transições entre níveis
usam o atributo dedicado `@bridge_tier(from: ..., to: ...)`:

```verum
@framework(bridge_corpus, "ZfcTwoInacc → Cic via interpretação de Curry-Howard")
public axiom bridge_zfc_to_cic() -> Bool;

@framework(ats_v, "citação de descarga do núcleo ATS-V para verificação de corpus")
@kernel_discharge("kernel_arch_corpus_verify")
public axiom kernel_arch_corpus_verify() -> Bool;

@bridge_tier(from: Tier.Aot, to: Tier.Interp)
public fn inspect_in_interpreter() -> ();
```

| Atributo / variante | Descarrega / marca | Notas |
|---|---|---|
| `@framework(bridge_corpus, "...")` | Citação de ponte entre fundações | Enumerado por `verum audit --framework-axioms`; nomeia o funtor de interpretação citado sem reprová-lo no núcleo (não suprime `AP-005` / `FoundationConsistency`) |
| `@arch_corpus(foundation_bridges: [...])` | Lista de pontes `(peer_cog, corpus_label)` em nível de corpus | Analisado por `verum_kernel::arch_parse::parse_arch_corpus` (testado unitariamente no núcleo; ainda não conectado às verificações do compilador/CLI) |
| `@bridge_tier(from: Tier.X, to: Tier.Y)` | Anotação de chamada entre níveis | Analisado por `verum_kernel::arch_parse::parse_bridge_tier` (ainda não consultado por `check_tier_mixing`) |
| `@framework(ats_v, "...")` | Citação de descarga do núcleo ATS-V | Documenta o contrato de descarga do lado do núcleo |

Marcadores `@framework(...)` registram a fronteira confiável de forma
transparente para que auditores (ou artefatos de prova externos sob
[`verification/external/`](https://github.com/verum-lang/verum/blob/main/verification/external/))
possam revisar cada compromisso entre fundações por meio de
`verum audit --framework-axioms` e `verum audit --foundation-profiles`.

## 7. Disciplina por cog que fecha o corpus {#7-per-cog-discipline-that-closes-the-corpus}

Várias anotações ATS-V por cog são estruturalmente essenciais para as
verificações de corpus, mesmo declarando fatos por cog:

| Declaração por cog | Fechamento de corpus que a consome |
|---|---|
| `composes_with: [...]` | Aresta do grafo `NoCircularDependencies` + percorredor transitivo de pares |
| `foundation: F` | Verificação pareada `FoundationConsistency` + `AP-019` |
| `stratum: S` | Filtro `NoLAbsClaim` (rejeita `LAbs`) |
| `requires: [...]` / `exposes: [...]` | Pareamento produtor/consumidor de `CapabilityClosure` |
| `lifecycle: L` | Análise de cadeia de regressão transitiva de ciclo de vida `AP-024` |

Esta é a alavancagem do ATS-V: toda reivindicação por cog alimenta
diretamente invariantes em nível de corpus. Cogs individuais declaram
apenas seu `ModuleShape` local; o verificador de corpus deriva
propriedades entre cogs a partir do registro.

## 8. Composição com @arch_module {#8-composition-with-archmodule}

Cada cog em um corpus multi-cog declara sua intenção por cog via
`@arch_module(...)`; a raiz do corpus declara a disciplina entre cogs via
`@arch_corpus(...)`. Os dois compõem-se *por agregação*:

```verum
// por cog (todo cog no corpus tem um)
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LCls,
    lifecycle:  Lifecycle.Definition,
    exposes:    [Capability.Read(ResourceTag.Database("postgres"))],
    requires:   [],
)
module my_app.persistence.users;

// raiz do corpus (um por binário/biblioteca)
@arch_corpus(
    invariants: [
        CorpusInvariant.NoCircularDependencies,
        CorpusInvariant.FoundationConsistency,
        CorpusInvariant.NoLAbsClaim,
        CorpusInvariant.CapabilityClosure,
    ],
)
module my_app.root;
```

Durante a compilação, a fase ATS-V executa
`verum_kernel::arch_phase::run_arch_phase_one_with(...)` por módulo,
produzindo diagnósticos `AntiPatternViolation` que carregam códigos
estáveis `ATS-V-AP-NNN`. No nível do núcleo de corpus,
`verum_kernel::arch_corpus::verify_corpus(...)` (exercitado por
`arch_probe` sob `verum audit --arch-discharges` e testes unitários do
núcleo) avalia todas as quatro verificações `CorpusInvariant` sobre um
registro de shapes e emite registros estruturados `CorpusViolation`
carregando o marcador do invariante (`"no_circular_dependencies"`,
`"foundation_consistency"`, `"no_l_abs_claim"` ou
`"capability_closure"`).

## 9. Integração com o pacote de auditoria {#9-audit-bundle-integration}

Tanto verificações por cog quanto verificações entre cogs aparecem por
meio de `verum audit`:

- **`verum audit --arch-corpus`** percorre todo arquivo `.vr` anotado,
  agrega arestas `mount` resolvidas em `composes_graph`, executa o
  verificador de antipadrões com pares montados, níveis/fundações/ciclos
  de vida dos pares e resolução transitiva de pares (ele não invoca
  `verify_corpus` nem popula campos não conectados de percurso de corpo)
  e grava `target/audit-reports/arch-corpus.json`.
- **`verum audit --arch-discharges`** despacha os 20 intrínsecos de
  descarga do núcleo ATS-V (incluindo `kernel_arch_corpus_verify`, que
  executa `verify_corpus` via `arch_probe`) e grava
  `target/audit-reports/arch-discharges.json`.
- **`verum audit --bundle`** executa a suíte de portões de auditoria e
  registra diagnósticos vinculados à execução em
  `target/audit-reports/bundle.json`.

Um `CorpusReport` limpo (`corpus_report_is_load_bearing(r) == true`) e
zero violações em `verum audit --arch-corpus` estabelecem as
propriedades arquiteturais entre cogs verificadas.

## 10. Autoaplicação — o corpus tipa a si mesmo {#10-self-application-the-corpus-types-itself}

O próprio cog `core.architecture.corpus` declara
`@arch_module(foundation: Foundation.ZfcTwoInacc, stratum:
MsfsStratum.LFnd, lifecycle: Lifecycle.Definition)`. O corpus que inclui
o verificador de corpus é verificado pelo verificador de corpus. Essa é a
disciplina de [autoaplicação](../self-application.md): o ATS-V tipa sua
própria implementação com o mesmo maquinário que oferece ao código de
usuário. Os quatro invariantes canônicos aplicam-se a
`core.architecture.corpus` tanto quanto a qualquer cog de usuário:

- **`NoCircularDependencies`** — `core.architecture.corpus` não compõe com
  nada que o reimporte transitivamente.
- **`FoundationConsistency`** — todo par transitivo de
  `core.architecture.corpus` usa `ZfcTwoInacc`.
- **`NoLAbsClaim`** — `core.architecture.corpus` declara `LFnd`, não
  `LAbs`.
- **`CapabilityClosure`** — `core.architecture.corpus` não requer nenhuma
  capacidade não produzida.

## 11. Referências cruzadas {#11-cross-reference}

- [Visão geral do catálogo de antipadrões](../anti-patterns/overview.md)
- [Primitiva Capability — ontologia AT-1](./capability.md)
- [Testes de fixação cruzada](../cross-side-pin.md)
- [Superfície de operacionalização](../operationalisation.md)
- [Autoaplicação](../self-application.md)
- [Modelagem de ameaças adversarial](../red-team.md)
