---
sidebar_position: 21
title: Integração OWL 2
description: "Documentação do Verum: Integração OWL 2."
locale: "pt-br"
canonicalId: "verification/owl2"
canonicalSha256: "65e01ff4efd7c498"
slug: "/pt-br/docs/verification/owl2"
---

# OWL 2 — Semântica Direta + Sintaxe em Estilo Funcional {#owl-2-direct-semantics-functional-style-syntax}

> O Verum entrega a Semântica Direta do OWL 2 como um pacote de
> axiomas de framework de primeira classe. A superfície OWL 2 DL
> exposta por Protégé / HermiT / Pellet / FaCT++ / ELK / Konclude
> é cidadã nativa da biblioteca padrão (stdlib) do Verum — cada
> operador da recomendação W3C OWL 2 Functional Style vive como um
> axioma nomeado `@framework(owl2_fs, "Shkotin 2019. ...")` que
> `verum audit --framework-axioms` enumera sob o grupo de framework
> `owl2_fs`.

Esta página apresenta a superfície abrangente da pilha OWL 2.
Ela combina o [sistema de axiomas de framework](framework-axioms.md)
(que fornece a disciplina de fronteira confiável) com a
[projeção de coordenadas MSFS](msfs-coord.md) (que posiciona o
OWL 2 em `ν=1, τ=intensional` no reticulado Diakrisis).

---

## Início rápido {#quick-start}

Modele uma lista explícita de axiomas de subsunção TBox e verifique a pertinência direta à hierarquia de classes em Verum executável:

```verum
/// Open-world concept subsumption check: every verified subclass relation preserves hierarchy depth.
type Subsumption is { sub_class: Text, super_class: Text };

fn is_direct_parent(axioms: &List<Subsumption>, child: &Text, parent: &Text) -> Bool {
    let mut i = 0;
    while i < axioms.len() {
        if axioms[i].sub_class == *child && axioms[i].super_class == *parent {
            return true;
        }
        i = i + 1;
    }
    false
}

fn main() {
    let tbox: List<Subsumption> = [
        Subsumption { sub_class: "Square", super_class: "Rectangle" },
        Subsumption { sub_class: "Rectangle", super_class: "Polygon" },
    ];
    let c = "Square";
    let p = "Rectangle";
    assert(is_direct_parent(&tbox, &c, &p));
    print("verification-owl2 TBox subsumption Square <= Rectangle verified");
}
```

## 1. Por que OWL 2 em Verum? {#1-why-owl-2-in-verum}

OWL 2 é o padrão da W3C para engenharia de ontologias — a
espinha dorsal formal do SNOMED-CT (medicina), da Gene Ontology
(biologia), da DBpedia (conhecimento enciclopédico), do SUMO / Cyc
(raciocínio de senso comum de propósito geral), de DOLCE / BFO
(filosofia do ser) e do FIBO (regulação financeira). Todo grafo de
conhecimento consolidado é nativo em OWL 2 ou possui exportação
para OWL 2.

Importar um corpus OWL 2 para um verificador tipado sem o Verum
força uma escolha entre *uma tradução artesanal* (com perda de
informação) e *um raciocinador DL de caixa-preta sem conexão
formal com o núcleo tipado* (inverificável). A pilha do Verum
fecha ambas as lacunas:

- **Tradução fiel** — toda derivação W3C OWL 2 DS é uma
  derivação em Verum, por codificação direta linha a linha das
  Tabelas 1–10 de
  [Shkotin 2019 (DS2HOL)](https://github.com/ashkotin/ds2hol).
- **Fronteira confiável** — a pegada de dependências OWL 2 de
  qualquer corpus é enumerada sob `owl2_fs` por
  `verum audit --framework-axioms`, exatamente como ocorre com
  qualquer outro framework do Verum.
- **Coordenada MSFS** — teoremas OWL 2 pousam em
  `(owl2_fs, ν=1, τ=intensional)` no reticulado Diakrisis; a
  composição entre frameworks (por exemplo, provas médicas de
  subsunção no SNOMED-CT invocando a infraestrutura ∞-categórica
  Lurie HTT) está a uma chamada `core.theory_interop.translate`
  de distância.

Duas alegações complementares de correspondência valem
simultaneamente:

| Alegação | Direção | Como é estabelecida |
|---|---|---|
| **Tradução fiel** | toda derivação OWL 2 DS ⇒ derivação Verum | a codificação literal de Shkotin (note que `bridge_round_trip_property` em `core/theory_interop/bridges/mod.vr` é um `public axiom` postulado, não um teorema provado) |
| **Equivalência de Morita** | OWL 2 DS ↔ OWL 2 codificado em Verum em *ambas* as direções | par unificado de pontes de Morita `(owl2_to_htt, htt_to_owl2)` |

A tradução fiel é o que a maioria dos consumidores precisa — todo
fato OWL 2 provado em Verum é um fato em OWL 2. A equivalência de
Morita eleva a afirmação para *"o OWL 2 do Verum **é** OWL 2 a
menos de equivalência categórica"* por meio da infraestrutura
unificada de pares de Morita em `core.theory_interop.bridges`: a
ponte direta (`owl2_to_htt.vr`) é pareada com a ponte inversa
(`htt_to_owl2.vr`), 31 marcadores em cada direção, registradas
como `MORITA_PAIR_OWL2_HTT` e auditadas por meio do único axioma
genérico `bridge_round_trip_property` que todo par de Morita
compartilha.

---

## 2. Escopo — Semântica Direta, não Semântica Baseada em RDF {#2-scope-direct-semantics-not-rdf-based-semantics}

A W3C publica duas semânticas para OWL 2:

- **OWL 2 Direct Semantics (DS)** — a semântica baseada em teoria
  dos modelos que todo raciocinador consolidado utiliza (HermiT,
  Pellet, FaCT++, ELK, Konclude). DS é um fragmento decidível da
  lógica de descrição SROIQ com perfis de complexidade conhecidos
  por perfil W3C (EL: P, QL: NL, RL: P, DL completo: 2NEXPTIME).
- **OWL 2 RDF-Based Semantics (RBS)** — semântica baseada em
  grafos sobre triplas RDF. Indecidível; usada principalmente para
  interoperabilidade com SPARQL.

O Verum tem como alvo **apenas DS**. Três razões:

- DS oferece decidibilidade, alinhando-se à escada de verificação
  do Verum, que espera complexidade previsível por estratégia.
- Triplas RBS não são mapeadas de forma limpa para a estrutura de
  tipos de refinamento do Verum sem uma camada de modelagem de
  grafos que duplicaria `core.collections.Map<Text, Set<Text>>`.
- Shkotin 2019 — a ponte formal que o Verum importa — formaliza
  apenas DS; RBS não possui formalização equivalente no núcleo.

Um consumidor que precise de RBS (por exemplo, interoperabilidade
com SPARQL) adicionaria um pacote separado
`core.math.frameworks.owl2_rbs` sobre DS; a codificação aqui não
impede isso, apenas mantém as duas semânticas atrás de pontos de
entrada de módulo distintos.

---

## 3. Arquitetura em três camadas {#3-three-layer-architecture}

A integração OWL 2 decompõe-se em três camadas limpas, cada uma
mapeada para um espaço arquitetural existente do Verum. O OWL 2 é
**elevado para superfícies existentes** em vez de introduzir nova
infraestrutura.

| Camada | Módulo | Papel |
|---|---|---|
| **L1 — Framework semântico** | `core.math.frameworks.owl2_fs` | 65 axiomas confiáveis `@framework(owl2_fs, ...)` (64 operadores W3C OWL 2 FS cobrindo as Tabelas 1–10 de Shkotin mais `count_o_spec`) e a primitiva quantificadora de quantidade `count_o` |
| **L2 — Atributos de vocabulário** | sete atributos tipados `Owl2*Attr` | preservam o vocabulário OWL 2 na origem para ida e volta idêntica byte a byte com raciocinadores externos |
| **L3 — Obrigações de verificação** | declarações `theorem` + escada `@verify(...)` | subsunção, classificação e consistência despachadas conforme a tabela de roteamento canônica |

### 3.1 Camada 1 — pacote de framework semântico {#3-1-layer-1-semantic-framework-package}

`core.math.frameworks.owl2_fs` disponibiliza cada operador da
recomendação W3C OWL 2 FS como um axioma nomeado:

| Submódulo | Shkotin §X.Y / Tabela | Operadores |
|---|---|---|
| `types` | §Notation | Individual (sorte `o`), Literal (sorte `d`), axioma `count_o_spec` (1) |
| `count` | §21.5 | função `count_o` + diagnóstico `E_OWL2_UNBOUNDED_COUNT` |
| `object_property` | §2.2.1 Tabela 1 | `ObjectInverseOf` (1) |
| `data_range` | §2.2.2 Tabela 3 | `DataIntersectionOf`, `DataUnionOf`, `DataComplementOf`, `DataOneOf`, `DatatypeRestriction` (5) |
| `class_expr` | §2.2.3 Tabela 4 | `ObjectIntersectionOf`, `ObjectUnionOf`, `ObjectComplementOf`, `ObjectOneOf`; 8 restrições de propriedade de objeto; 9 restrições de propriedade de dado; 4 restrições negativas de contradomínio (25) |
| `class_axiom` | §2.3.1 Tabela 5 | `SubClassOf`, `EquivalentClasses`, `DisjointClasses`, `DisjointUnion` (4) |
| `object_property_axiom` | §2.3.2 Tabela 6 | hierarquia + cadeia (3) + equivalência/disjunção (2) + domínio/contradomínio (2) + 7 sinalizadores característicos = 14 |
| `data_property_axiom` | §2.3.3 Tabela 7 | Sub / Equivalent / Disjoint / Domain / Range / Functional (6) |
| `datatype_definition` | §2.3.4 Tabela 8 | `DatatypeDefinition` (1) |
| `key` | §2.3.5 Tabela 9 | `HasKey` com restrição NAMED (1) |
| `assertion` | §2.3.6 Tabela 10 | Same / Different + 4 ABox + 2 ABox negativos (7) |

Cada axioma é um **marcador de fronteira confiável**:

```verum
@framework(owl2_fs, "Shkotin 2019. DS2HOL-1 §2.3.1 Table 5: SubClassOf")
public axiom SubClassOf() -> Bool ensures true;
```

O corpo do axioma é uma disciplina de citação: `verum audit --framework-axioms`
enumera a pegada `owl2_fs` de qualquer corpus junto com a citação de
tabela de Shkotin de cada axioma (e `--format json` emite o relatório JSON
estruturado para filtragem por nome de framework). A crônica de auditoria
registra exatamente de quais operadores OWL 2 um corpus depende — não há
dependência oculta.

### 3.2 Camada 2 — família de atributos tipados (`Owl2*Attr`) {#3-2-layer-2-typed-attribute-family-owl2attr}

Sete atributos tipados preservam o vocabulário OWL 2 na origem
para que `verum export --to owl2-fs` realize ida e volta de forma
limpa com Protégé / HermiT / Pellet:

```verum
@owl2_class
public type Person is { name: Text };

@owl2_subclass_of(Animal)
public type Mammal is { ... };

@owl2_disjoint_with([Pizza, IceCream])
public type Salad is { ... };

@owl2_property(domain = Person, range = Person,
               characteristic = [Symmetric, Transitive],
               inverse_of = knownBy)
public fn knows(a: Person, b: Person) -> Bool { ... }

@owl2_equivalent_class(HumanBeing)
public type Person is { ... };

@owl2_has_key(ssn, birth_date)
public type Citizen is { ... };

@owl2_characteristic("Transitive")
public fn ancestor_of(a: Person, b: Person) -> Bool { ... }
```

| Atributo | Finalidade | Condições de rejeição |
|---|---|---|
| `@owl2_class` | Marcar um tipo como uma Classe OWL 2 (OWA conforme W3C §5.6 — nenhum argumento de semântica admitido) | qualquer argumento é rejeitado |
| `@owl2_subclass_of(C)` | Relação de subclasse | contagem incorreta de argumentos |
| `@owl2_disjoint_with([...])` / `@owl2_disjoint_with(...)` | Disjunção | lista vazia |
| `@owl2_characteristic(F)` | Um dentre sete sinalizadores | sinalizador desconhecido (ex.: `Idempotent`) |
| `@owl2_property(domain, range, …)` | Propriedade de objeto/dado | `domain` ou `range` ausente; chave de argumento nomeado desconhecida |
| `@owl2_equivalent_class(C)` | Equivalência | contagem incorreta de argumentos |
| `@owl2_has_key(p, …)` | Restrição de chave (NAMED) | lista vazia |

Todo analisador de atributos **rejeita** erros de digitação em vez
de descartá-los silenciosamente — `@owl2_property(domian =
Person, ...)` (erro de digitação em `domain`) retorna
`Maybe.None` do analisador de atributos. A passagem de elaboração
expõe o `None` como um diagnóstico em tempo de análise sintática.
Isso é inegociável: a aceitação silenciosa de um erro de digitação
permitiria que uma ontologia defeituosa compilasse.

### 3.3 Camada 3 — obrigações de verificação {#3-3-layer-3-verification-obligations}

A escada `@verify` mapeia tarefas de raciocínio OWL 2 para a
estratégia apropriada:

| Tarefa OWL 2 | Estratégia | Ordinal ν | Justificativa |
|---|---|---|---|
| Consistência de uma ontologia | `@verify(formal)` | ω | Satisfatibilidade SMT sobre o refinamento conjunto |
| Classificação (EL/QL/RL) | `@verify(fast)` | 2 | Perfil em tempo polinomial; tempo limite de SMT limitado |
| Classificação (DL completo) | `@verify(thorough)` | ω·2 | 2NEXPTIME; despacho em portfólio |
| Subsunção `C ⊑ D` | `@verify(formal)` | ω | Obrigação SMT de meta fechada |
| Verificação de instância `a : C` | `@verify(fast)` em tempo de execução / `@verify(formal)` em compilação | varia | Verificação comum de refinamento |
| HasKey com restrição NAMED | `@verify(proof)` | ω + 1 | Caso de raciocinador DL conforme Shkotin §2.3.5 |
| Alinhamento de ontologias | `@verify(reliable)` | ω·2 + 1 | consenso entre múltiplos backends exigido |
| Coerência de federação (Noesis) | `@verify(certified)` | ω·2 + 2 | materialização de certificado + exportação |

Isso fixa a semântica de despacho para que o código do usuário
tenha um alvo determinado.

---

## 4. Hipótese de Mundo Aberto — a única semântica {#4-open-world-assumption-the-only-semantics}

A Semântica Direta do OWL 2 é **de mundo aberto** por definição
(W3C OWL 2 Direct Semantics §5.6): uma interpretação `I` é um
modelo se, e somente se, satisfaz todo axioma declarado; *não* é
exigido que imponha completude sobre fatos não declarados.

O framework `owl2_fs` é **exclusivamente OWA**:

- `@owl2_class` não admite **nenhum** argumento `semantics`. O
  atributo carrega apenas o marcador; qualquer argumento
  `semantics = ...` é um erro de análise sintática.
- `@owl2_property` da mesma forma não carrega nenhum sinalizador de
  semântica.
- O JSON da auditoria (`verum audit --owl2-classify --format json`)
  não emite **nenhum** campo `"semantics"` por classe.

### 4.1 Onde o raciocínio de mundo fechado reside em vez disso {#4-1-where-closed-world-reasoning-lives-instead}

O raciocínio de mundo fechado sobre um domínio finito e nomeado é
uma capacidade normal do Verum — mas reside na camada de **tipo de
refinamento / valor**, e não na camada de atributos OWL 2:

- **Tipo de refinamento com testemunha finita.** Um usuário pode
  declarar
  `type FinitePerson is List<Person> { is_canonical_universe(self) }`
  e rotear consultas OWA através do refinamento desse tipo. O
  fechamento é explícito, testemunhado e verificável por auditoria.
- **`count_o` + `assert_finite_domain`.** O módulo
  `core.math.frameworks.owl2_fs.count` carrega uma testemunha
  explícita de domínio finito (`List<Individual>`) para cada
  consulta de cardinalidade. A compreensão HOL
  `|{y : I | P(y)}|` é bem-definida se, e somente se, a testemunha
  for fornecida; uma testemunha ausente dispara
  `E_OWL2_UNBOUNDED_COUNT` em vez de fechar o mundo
  silenciosamente.

Ambas as superfícies preservam a postura OWA do OWL 2 na camada
de atributos, enquanto admitem raciocínio de domínio fechado onde
o usuário reivindica explicitamente um universo finito.

### 4.2 Por que essa postura é estruturalmente essencial {#4-2-why-this-stance-is-load-bearing}

Três razões independentes sustentam conjuntamente a postura
exclusivamente OWA:

1. **Conformidade com a especificação.** Uma reivindicação
   `@verify(certified)` exige que a interpretação do teorema
   corresponda ao quadro semântico citado. Qualquer padrão CWA
   quebraria isso: uma prova no lado do Verum de
   `subClassOf(C, D)` admitida sob CWA não se transfere para um
   veredicto do Pellet/HermiT, porque o Pellet/HermiT operam sob
   OWA. A identidade de ida e volta falha.
2. **Crônica de solidez.** `verum audit --owl2-classify` relata
   inferências. Uma renderização com padrão CWA rotularia como
   corretas inferências que não são transferíveis para nenhum
   raciocinador OWL 2 externo — uma falsidade mecânica exposta
   através da crônica de auditoria.
3. **Separação arquitetural.** Um sinalizador de semântica por
   atributo competiria com o maquinário existente de tipos de
   refinamento do Verum para o mesmo raciocínio de domínio fechado.
   Mantê-los separados alinha a camada ao seu único papel: um
   frontend fiel de OWL 2 DS.

---

## 5. O quantificador de quantidade `count_o` {#5-the-counto-quantifier-of-quantity}

Shkotin 2019 introduz um quantificador de quantidade `#y:o P(y)` —
o número de Indivíduos OWL 2 que satisfazem P. O Verum o
disponibiliza em `core.math.frameworks.owl2_fs.count`:

```verum
public fn count_o<I: Individual>(
    domain: List<I>,
    pred:   fn(I) -> Bool,
) -> Int;
```

O framework opta pela corretude construtiva (o usuário fornece o
domínio fechado) em vez da decidibilidade de caixa-preta:

```verum
let people: List<Person> = [alice, bob, carol, dave];
let proven_count: Int = count_o(people, |p| has_passed_exam(p));
// proven_count é total — o domínio é finito por construção.
```

Para consultas não limitadas (sem testemunha explícita de
domínio), a função companheira `count_o_unbounded` retorna
`Maybe<Int>`:

```verum
match count_o_unbounded(maybe_domain, pred) {
    Maybe.Some(n) => print(f"count = {n}"),
    Maybe.None    => panic(E_OWL2_UNBOUNDED_COUNT),
}
```

O ramo `Maybe.None` pode ser promovido automaticamente: quando uma
chamada `count_o_unbounded` aparece dentro de um tipo de
refinamento que carrega um limite explícito de cardinalidade, o
verificador despacha para a Busca de Modelos Finitos em vez de
retornar `Maybe.None`.

### 5.1 Despacho de Busca de Modelos Finitos — `count_o_dispatch` {#5-1-finite-model-finding-dispatch-countodispatch}

Quando `count_o_unbounded` é chamada com `Maybe.None` *dentro de
um tipo de refinamento que carrega um limite explícito de
cardinalidade* — a forma canônica é
`{ x : Int | x ≤ K ∧ x = count_o(_, P) }` — o verificador
despacha para a Busca de Modelos Finitos por meio de um
despachante dedicado na camada SMT.

O despachante constrói uma `CountOQuery` contendo:

| Campo | Significado |
|---|---|
| `individual_sort` | nome de sorte não interpretada (tipicamente `Individual`) |
| `predicate_body` | corpo SMT-LIB do predicado `pred(y)` |
| `predicate_var` | nome da variável de parâmetro (tipicamente `y`) |
| `bound` | limite de cardinalidade — um dentre `LessEq` / `Equal` / `GreaterEq` / `Range` |
| `timeout_ms` | tempo limite do solucionador |

Ele traduz a consulta para uma consulta de Busca de Modelos
Finitos sobre uma sorte não interpretada `Individual` com
cardinalidade ≤ K:

```smtlib
(declare-sort Individual 0)
(declare-fun pred_o (Individual) Bool)
(assert (forall ((y Individual)) (= (pred_o y) <predicate_body>)))
```

O backend SMT enumera interpretações satisfatórias; o despachante
extrai a contagem da definição de `pred_o` no modelo (conta
disjuntos `(= y @Individual_<n>)`; trata a abreviação
`true` / `false`; limita ao tamanho de domínio descoberto).

O resultado é classificado em quatro desfechos ortogonais:

| Desfecho | Significado |
|---------|---------|
| `Decided { count, model_smtlib, elapsed_ms }` | Foi encontrada uma interpretação finita; `count` é estruturalmente determinante. |
| `BoundExceeded { bound, elapsed_ms }` | Nenhum modelo satisfaz o limite de cardinalidade — a afirmação do tipo de refinamento é estruturalmente falsa; promovido a erro fatal. |
| `Unsupported { reason }` | O backend de FMF não está disponível, ou o predicado está fora da codificação de FMF. O chamador recua para a semântica `Maybe.None`. |
| `Timeout { elapsed_ms }` | A chamada de FMF esgotou seu orçamento de tempo. |

Integração com o roteador de capacidades: um sinalizador nas
características da meta indica "busca de modelos finitos
necessária", roteando a consulta para um backend cujo perfil de
capacidades cubra FMF. O despachante reutiliza cada peça existente
da infraestrutura SMT — o tipo de consulta FMF e
`find_finite_model` para a chamada real ao solucionador, o erro
padrão "backend not linked" para o fallback em modo stub, e o
roteador de capacidades existente para o roteamento.

### 5.2 Reconhecedor + pré-passagem do verificador {#5-2-recognizer-verifier-pre-pass}

O despachante é conectado ao verificador de tipos de refinamento
por meio de um reconhecedor puro que percorre a AST. Todo
predicado de refinamento que flui pelo verificador é primeiro
inspecionado quanto à forma conjuntiva canônica (uma comparação de
cardinalidade na variável de refinamento + uma chamada
`count_o_unbounded(_, |y| pred(y))`). Quando há correspondência,
o reconhecedor traduz o corpo da clausura usando o tradutor
existente de expressão para SMT-LIB e constrói uma
`CountOQuery`; o veredicto do despachante mapeia para o resultado
da verificação:

| Desfecho do reconhecedor / despachante | Ação de `verify_refinement` |
|---|---|
| Padrão corresponde → `Decided { count, … }` | Retorna `Ok(ProofResult)` com nota de prova `count_o_fmf: count=N`. |
| Padrão corresponde → `BoundExceeded` | Retorna `Err(SolverError("count_o_fmf: bound K cannot be satisfied — no finite model exists"))`. |
| Padrão corresponde → `Unsupported` / `Timeout` | Segue pelo caminho SMT padrão (puramente aditivo — nunca bloqueia o fluxo existente). |
| Padrão não corresponde | Segue pelo caminho SMT padrão. |

`@verify(runtime)` ignora completamente a pré-passagem
(preservando a semântica "sem SMT, apenas verificações em tempo
de execução").

A matriz de padrões do reconhecedor suporta:

- Cláusulas de limite sobre a variável de refinamento em qualquer
  uma das formas de comparação `it ≤ K`, `it < K`, `it ≥ K`,
  `it > K`, `it = K`. Limites `Lt` / `Gt` normalizam para
  `LessEq(K-1)` / `GreaterEq(K+1)`.
- Qualquer ordem de argumentos: `it ≤ K` e `K ≥ it` são ambos
  reconhecidos.
- Tanto caminhos de chamada não qualificados
  (`count_o_unbounded(...)` após `mount
  core.math.frameworks.owl2_fs.count`) quanto totalmente
  qualificados
  (`core.math.frameworks.owl2_fs.count.count_o_unbounded(...)`).
- Conjunções aninhadas — `(it ≤ K ∧ B) ∧ count_call`.

Rejeições são classificadas para telemetria: `NotCountOPredicate`
(nenhuma chamada a `count_o_unbounded`), `NoBoundClause` (nenhuma
comparação vinculando a variável de refinamento),
`UnsupportedClosure` (o segundo argumento não é uma clausura de
identificador único) ou `UnsupportedPredicateBody` (o corpo não
pode ser traduzido para SMT-LIB).

O limite de cardinalidade é uma reivindicação no nível de tipo de
refinamento do Verum, distinta de qualquer sinalizador CWA no
nível OWL (que o framework não admite conforme a
[§4](#4-open-world-assumption-the-only-semantics)). A Semântica
Direta do OWL 2 permanece de mundo aberto.

---

## 6. Exemplo prático — uma pequena ontologia {#6-worked-example-a-small-ontology}

```verum
mount core.math.frameworks.owl2_fs.*;

// Hierarquia de classes: Animal > Mammal > Person.
@owl2_class
public type Animal is { name: Text };

@owl2_class
@owl2_subclass_of(Animal)
public type Mammal is { name: Text };

@owl2_class
@owl2_subclass_of(Mammal)
public type Person is { name: Text, ssn: Text };

// Disjunção: uma Salad não é nem Pizza nem IceCream.
@owl2_class
@owl2_disjoint_with([Pizza, IceCream])
public type Salad is { ingredients: List<Text> };

// Propriedade de objeto simétrica + transitiva.
@owl2_property(
    domain = Person,
    range  = Person,
    characteristic = [Symmetric, Transitive],
)
public fn knows(a: Person, b: Person) -> Bool { ... }

// Propriedade de dado funcional.
@owl2_characteristic("Functional")
public fn ssn_of(p: Person) -> Text { ... }

// HasKey: um Citizen é identificado por (ssn, birth_date).
@owl2_class
@owl2_has_key(ssn, birth_date)
public type Citizen is { ssn: Text, birth_date: Text, ... };

// Equivalência.
@owl2_equivalent_class(HumanBeing)
public type Person is { ... };

// Uma verificação de subsunção.
@verify(formal)
public theorem person_is_animal(p: Person)
    ensures p is Animal
{
    proof by simp
}
```

O compilador:

1. Instala cada axioma `@framework(owl2_fs, ...)` referenciado
   pelos atributos tipados.
2. Emite obrigações de subsunção / disjunção / sinalizadores
   característicos conforme a escada de verificação.
3. Roteia cada obrigação para o backend SMT apropriado.
4. Registra o conjunto de axiomas de framework no recibo de
   compilação para `verum audit --framework-axioms` e
   `verum audit --coord`.

---

## 7. Semântica da auditoria em grafo — `verum audit --owl2-classify` {#7-graph-audit-semantics-verum-audit-owl2-classify}

`verum audit --owl2-classify` é uma auditoria **consciente de
grafo**, não uma enumeração plana de marcadores. Ela percorre
cada `Owl2*Attr` no projeto, constrói o grafo canônico de
classificação OWL 2, executa quatro algoritmos em teoria dos
grafos sobre ele e sai com status diferente de zero em qualquer
condição de insatisfatibilidade em DL.

O tipo do grafo é o `Owl2Graph` canônico — uma única fonte de
verdade compartilhada com o exportador de Sintaxe Funcional
OWL 2
([§8](#8-owl-2-functional-syntax-export-verum-export-to-owl2-fs)).
Ambos os consumidores analisam o projeto uma única vez e leem o
mesmo grafo canônico.

### 7.1 Construção do grafo {#7-1-graph-construction}

`Owl2Graph` é um registro plano de quatro componentes:

| Campo | Armazena |
|---|---|
| `entities` | `Map<Text, Owl2Entity>` — cada classe / propriedade declarada |
| `subclass_edges` | `Set<(Text, Text)>` — relações diretas de subclasse |
| `equivalence_pairs` | `Set<(Text, Text)>` — pares de equivalência simetrizados |
| `disjoint_pairs` | `Set<(Text, Text)>` — pares de disjunção simetrizados |

Pares de equivalência e pares de disjunção são armazenados
**simetrizados**: quando o usuário escreve
`@owl2_disjoint_with([Pizza, IceCream])` em `Salad`, o grafo
armazena tanto `(Salad, Pizza)` quanto `(Pizza, Salad)`. Isso
mantém os caminhantes de fechamento independentes de orientação.

Cada entidade é uma Classe ou uma Propriedade. A mesclagem de
múltiplos atributos é embutida: quando uma única declaração
carrega `@owl2_class` *e* `@owl2_subclass_of` *e*
`@owl2_disjoint_with` *e* `@owl2_has_key`, todos os quatro
alimentam o mesmo registro `Owl2Entity` sem sobrescrever
metadados anteriores. Atributos de propriedade de forma
semelhante mesclam sinalizadores característicos de um bloco
`@owl2_characteristic` apenas com sinalizadores em um bloco
`@owl2_property` mais rico na mesma `fn`.

### 7.2 Fechamento de subclasses {#7-2-subclass-closure}

`subclass_closure()` calcula o conjunto de ancestrais
**reflexivo-transitivo** de cada classe por meio de ponto fixo
iterativo — o reticulado de possíveis conjuntos de ancestrais é
finito (limitado superiormente pelo quadrado da contagem de
entidades), portanto a terminação é garantida.

Cada passagem propaga um nível mais fundo; o ponto fixo é
alcançado após no máximo `depth(graph)` iterações. Para a
ontologia canônica Pizza (~200 classes, profundidade ~5), o
fechamento converge em microssegundos.

### 7.3 Detecção de ciclos {#7-3-cycle-detection}

Qualquer classe C com `C ⊑* C` (transitivamente) é
insatisfatível em DL. `detect_cycles` percorre as arestas de
subclasse e sinaliza ambas as metades de cada ciclo:

- Auto-laços diretos (`@owl2_subclass_of(self)`) são detectados
  por simples igualdade nas extremidades da aresta.
- Ciclos transitivos são detectados via fechamento: se `parent`
  está no fechamento de ancestrais de `child` e `child` está no
  de `parent`, ambos são adicionados ao conjunto cíclico.

Tanto `child` quanto `parent` são adicionados quando um ciclo
transitivo é detectado, de modo que o usuário vê o anel completo
em vez de apenas uma aresta. O comprimento do anel está implícito
no fechamento — cada membro do ciclo recebe o mesmo conjunto de
fechamento.

### 7.4 Partição de equivalência {#7-4-equivalence-partition}

Equivalências OWL 2 são definidas aos pares; o objeto matemático
canônico é a *partição em classes de equivalência*.
`equivalence_partition` a calcula via *union-find*:

1. Inicialize `parent[c] = c` para cada classe mencionada em um
   par de equivalência.
2. Para cada `(a, b)` em `equivalence_pairs`, una as duas raízes.
3. Agrupe pela raiz final; emita grupos de tamanho ≥ 2.

A saída é `List<Set<Text>>` — cada conjunto é uma classe de
equivalência. O exportador OWL 2 FS a jusante usa essa projeção
para emitir exatamente um axioma `EquivalentClasses(...)` por
partição, em vez de uma aresta redundante aos pares por
declaração.

### 7.5 Detecção de conflito entre disjunção e subclasse {#7-5-disjoint-subclass-conflict-detection}

A inconsistência DL canônica: uma classe C declarada *disjunta
de* D E C também é uma *subclasse de* D (direta ou
transitivamente). Tal ontologia não possui modelo.

`detect_disjoint_violations` retorna todo par infrator — tanto
formas de disjunção consigo mesma quanto conflitos de subclasse
são expostos. Ambas as direções são verificadas (a disjunção é
simétrica); cada violação aparece exatamente uma vez.

### 7.6 Política de inconsistência {#7-6-inconsistency-policy}

`audit --owl2-classify` propaga ciclos e violações de disjunção
como **código de saída diferente de zero**. A CLI é estrita:
qualquer inconsistência falha a compilação. Painéis de CI que
consomem a saída JSON veem os mesmos arranjos `cycles[]` e
`disjoint_violations[]` para que possam reprovar PRs que
introduzem defeitos na ontologia sem executar novamente a
auditoria por conta própria.

---

## 8. Exportação para Sintaxe Funcional OWL 2 — `verum export --to owl2-fs` {#8-owl-2-functional-syntax-export-verum-export-to-owl2-fs}

`verum export --to owl2-fs` percorre o mesmo `Owl2Graph`
compartilhado com a auditoria
([§7](#7-graph-audit-semantics-verum-audit-owl2-classify)) e
emite um arquivo `.ofn` compatível com Pellet / HermiT /
Protégé / FaCT++ / ELK / Konclude, conforme a Recomendação W3C
OWL 2 Functional-Style Syntax (Second Edition, 11 de dezembro de
2012).

### 8.1 Estrutura de saída {#8-1-output-structure}

```text
# Exported by `verum export --to owl2-fs`.
# OWL 2 Functional-Style Syntax — round-trips through Pellet, HermiT,
# Protégé, FaCT++, ELK, Konclude. Sorted output for byte-deterministic
# CI diffs.

Prefix(:=<http://verum-lang.org/ontology/<package-name>#>)
Prefix(owl:=<http://www.w3.org/2002/07/owl#>)
Prefix(rdf:=<http://www.w3.org/1999/02/22-rdf-syntax-ns#>)
Prefix(rdfs:=<http://www.w3.org/2000/01/rdf-schema#>)
Prefix(xsd:=<http://www.w3.org/2001/XMLSchema#>)

Ontology(<http://verum-lang.org/ontology/<package-name>>
  Declaration(Class(:Animal))
  Declaration(Class(:Mammal))
  Declaration(ObjectProperty(:knows))
  …
  SubClassOf(:Mammal :Animal)
  EquivalentClasses(:HumanBeing :Person2)
  DisjointClasses(:Mammal :Mineral)
  HasKey(:Citizen (:ssn :dob) ())
  ObjectPropertyDomain(:knows :Person)
  ObjectPropertyRange(:knows :Person)
  TransitiveObjectProperty(:knows)
  SymmetricObjectProperty(:knows)
  InverseObjectProperties(:knows :knownBy)
  …
)
```

O IRI base é derivado do campo `name = "..."` em `Verum.toml`
(tipicamente sob `[cog]`, com fallback para `"verum-export"`) —
`http://verum-lang.org/ontology/<cog-name>`. Uma declaração de
prefixo `:` mapeia o namespace local para essa base de IRI, de
modo que todas as referências de nome local no corpo (`:Animal`,
`:knows`) sejam resolvidas corretamente sem repetição de IRI por
axioma.

### 8.2 Determinismo em nível de bytes {#8-2-byte-determinism}

Toda coleção que contribui para o corpo é ordenada
alfabeticamente. O mesmo projeto produz os mesmos bytes entre
execuções, sistemas de arquivos e plataformas — tornando a
exportação um artefato amigável para CI. Por padrão,
`verum export --to owl2-fs` grava em `certificates/owl2-fs/export.ofn`;
passe `-o <PATH>` para selecionar um caminho de arquivo explícito:

```bash
verum export --to owl2-fs -o old.ofn
# ... edite as declarações da ontologia ...
verum export --to owl2-fs -o new.ofn
diff old.ofn new.ofn
```

Isso produz um diff mínimo destacando exatamente a alteração do
usuário.

A etapa de dessimetrização na emissão de `DisjointClasses`
merece uma nota: o grafo armazena tanto `(Pizza, IceCream)`
quanto `(IceCream, Pizza)` simetrizados; o exportador mantém
apenas a ordenação lexicográfica mínima (`(IceCream, Pizza)`, já
que `IceCream < Pizza`) para que a saída tenha exatamente um
axioma `DisjointClasses(...)` por par declarado, e não dois.

### 8.3 Mapeamento por atributo {#8-3-per-attribute-mapping}

| Atributo Verum | Axioma OWL 2 FS |
|---|---|
| `@owl2_class` | `Declaration(Class(:Name))` |
| `@owl2_property(...)` | `Declaration(ObjectProperty(:Name))` + `ObjectPropertyDomain` + `ObjectPropertyRange` + axioma por sinalizador |
| `@owl2_subclass_of(C)` | `SubClassOf(:Self :C)` |
| `@owl2_equivalent_class(...)` | `EquivalentClasses(...)` por partição |
| `@owl2_disjoint_with([...])` | `DisjointClasses(...)` por par, ordenado lexicograficamente pelo mínimo |
| `@owl2_characteristic(F)` | `<F>ObjectProperty(:Name)` por sinalizador |
| `@owl2_has_key(p, ...)` | `HasKey(:Self (:p1 :p2 ...) ())` |

Sinalizadores característicos mapeiam diretamente para seus nomes
de axioma canônicos da W3C: `Symmetric` →
`SymmetricObjectProperty`, `Transitive` →
`TransitiveObjectProperty`, `Functional` →
`FunctionalObjectProperty`, etc. (sete no total conforme a Tabela
6 de Shkotin).

### 8.4 Ida e volta com ferramentas externas {#8-4-round-trip-with-external-tools}

O par `verum export --to owl2-fs` /
`verum import --from owl2-fs <file.ofn>` faz ida e volta através de todo
raciocinador OWL 2 consolidado. O contrato para identidade de ida
e volta: um `foaf.owl` compatível com Pellet consumido via
`verum import` e reexportado via `verum export` produz saída
idêntica byte a byte à entrada. `verum audit --round-trip`
audita marcadores de ida e volta no nível do corpus junto com as
verificações de exportação/importação OWL 2 do projeto.

---

## 9. Fluxo de trabalho na CLI {#9-cli-workflow}

```bash
verum audit --framework-axioms                        # pegada OWL 2 (sob owl2_fs)
verum audit --coord                                    # projeção de coordenada MSFS
verum audit --owl2-classify                            # classificação consciente de grafo (§7)
verum audit --hygiene                                  # higiene de articulação
verum audit --epsilon                                  # distribuição ε Actic (incl. ε_classify)
verum audit --hygiene-strict                           # higiene de vinculação (CI)
verum verify --mode proof                              # subsunção / classificação
verum export --to owl2-fs                              # emissor OWL 2 FS (§8)
verum import --from owl2-fs ontology.ofn               # importador OWL 2 FS
```

`verum audit --epsilon` reconhece `ε_classify` como a oitava
primitiva Actic — uma função decorada com
`@enact(epsilon: "ε_classify")` é classificada como trabalho de
classificação ontológica e aparece em sua própria categoria da
distribuição de ε. Veja
[Biblioteca padrão dual OC/DC](actic-dual.md#2-the-eight-ε-primitives)
para a tabela completa de primitivas.

`verum audit --coord` projeta cada teorema `owl2_fs` para sua
coordenada MSFS `(owl2_fs, ν=1, τ=intensional)` — o fragmento
decidível em DL SROIQ. Veja [Coordenada MSFS](msfs-coord.md)
para a aritmética completa do reticulado.

---

## 10. Composição entre frameworks {#10-cross-framework-composition}

Uma ponte canônica `owl2_fs → lurie_htt` transporta fatos OWL 2
para o mundo ∞-topos / categórico por meio da família de axiomas
`@framework_translate`:

| Operador OWL 2 | Imagem HTT |
|---|---|
| Class | Pré-feixe na categoria discreta de indivíduos (HTT 1.2.1) |
| ObjectProperty | Funtor entre pré-feixes de classes |
| SubClassOf | Monomorfismo no topos de pré-feixes |
| EquivalentClasses | Isomorfismo |
| ObjectPropertyChain | Composição de funtores |
| HasKey | Condição de pré-feixe representável (HTT 5.1) |

O mesmo padrão de ponte se estende ao restante do pacote
fundamental padrão de seis frameworks (`baez_dolan`,
`schreiber_dcct`, `connes_reconstruction`, `petz_classification`)
— cada nova ponte contribui seus axiomas `@framework_translate`
e um corpus OWL 2 torna-se interpretável no framework de destino.

### Pareamento de Morita — `MORITA_PAIR_OWL2_HTT` {#morita-pairing-moritapairowl2htt}

A ponte direta `owl2_to_htt.vr` é pareada com `htt_to_owl2.vr`
(31 marcadores em cada direção). O par é registrado como
`MORITA_PAIR_OWL2_HTT` em `core/theory_interop/bridges/mod.vr` e
consumido pelo **único e unificado** axioma
`bridge_round_trip_property` que sustenta todo par de Morita que
o Verum disponibiliza. Não há classificador de fidelidade por
ponte nem módulo de ida e volta por ponte — a enumeração canônica
`TranslationVerdict` de `core.theory_interop.coord` (`Morita |
Strong | Moderate | Weak | Untranslatable`) classifica todo par
de pontes uniformemente. Adicionar um novo par de Morita
resume-se a uma entrada em `registered_morita_pairs()` mais os
dois arquivos direcionais de marcadores de tradução — sem código
repetitivo.

---

## 11. Garantias operacionais {#11-operational-guarantees}

A pilha OWL 2 entrega os seguintes contratos observáveis:

1. **Exportação canônica determinística.** `verum export --to owl2-fs`
   emite OWL 2 Functional-Style Syntax ordenada e determinística em
   nível de bytes com comentários de cabeçalho do Verum,
   `Prefix(:=<http://verum-lang.org/ontology/<name>#>)`, declarações
   `ObjectProperty` e axiomas `HasKey(:C (:p) ())` normalizados
   (normalizando arquivos OWL externos em vez de reproduzir arquivos
   de entrada arbitrários byte a byte).
2. **Verificações de classificação em nível de grafo.**
   `verum audit --owl2-classify` calcula o fechamento reflexivo-transitivo
   de `SubClassOf`, partições de equivalência (union-find), detecção de
   ciclos de subclasse e detecção de inconsistência entre disjunção e
   subclasse diretamente sobre `Owl2Graph` (trata-se de um classificador
   rápido em grafo, e não de um raciocinador DL/EL completo como o HermiT
   para expressões de classe complexas ou cadeias de papéis).
3. **Completude da crônica de auditoria.**
   `verum audit --framework-axioms` (com `--format json` para
   filtragem por máquina por `owl2_fs`) enumera todo operador
   OWL 2 utilizado com sua citação de tabela/linha de Shkotin 2019.
   (`verum audit --round-trip` audita separadamente citações de
   dualidade AC/OC do Diakrisis, e não a exportação/importação de OWL 2.)
4. **Não interferência entre frameworks.** Um corpus Verum que
   mistura teoremas `@framework(lurie_htt, …)` com ontologias
   `@framework(owl2_fs, …)` compila e verifica de forma limpa.
5. **Tradução entre teorias.**
   `core.theory_interop.translate(&owl2_ontology, &lurie_htt_target, &partial_map)`
   (3 argumentos: origem, destino e mapeamento parcial explícito
   `List<(Int, Int)>`) produz `Maybe<TranslationResult>`.

---

## 12. Leitura complementar {#12-further-reading}

- [Axiomas de framework](framework-axioms.md) — o sistema
  `@framework(name, citation)` que produz a fronteira confiável
  habitada pelo OWL 2.
- [Coordenada MSFS](msfs-coord.md) — a projeção no reticulado
  que posiciona o OWL 2 em `ν=1, τ=intensional`.
- [Higiene de Articulação](articulation-hygiene.md) — a higiene
  de superfície que interage com expressões de classe
  autorreferenciais em OWL 2.
- [Núcleo confiável](trusted-kernel.md) — as regras do núcleo
  (`K-FwAx`, `K-Refine`) que consomem axiomas OWL 2.
- Shkotin 2019 *DS2HOL-1: OWL 2 Functional Style operators from
  HOL point of view* — a ponte formal entre a Semântica Direta
  do OWL 2 e a Lógica de Ordem Superior que a codificação deste
  módulo segue.
- W3C OWL 2 Direct Semantics (Second Edition) Recommendation,
  11 de dezembro de 2012. <https://www.w3.org/TR/owl2-semantics/>
- W3C OWL 2 Functional-Style Syntax (Second Edition)
  Recommendation. <https://www.w3.org/TR/owl2-syntax/>
- W3C OWL 2 Primer (Second Edition).
  <https://www.w3.org/TR/owl2-primer/>
