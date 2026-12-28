---
sidebar_position: 20
title: "Coordenada MSFS (Framework, ν, τ)"
description: "Documentação do Verum: Coordenada MSFS (Framework, ν, τ)."
locale: "pt-br"
canonicalId: "verification/msfs-coord"
canonicalSha256: "c10ad16c124fab5f"
slug: "/pt-br/docs/verification/msfs-coord"
---

# Coordenada MSFS — Reticulado `(Framework, ν, τ)` para Teoremas {#msfs-coordinate-framework-ν-τ-lattice-for-theorems}

> Todo teorema em Verum possui uma coordenada MSFS canônica
> `(Framework, ν, τ)`: de quais fundamentações Ricas ele depende,
> em qual estrato ν de Diakrisis ele vive e se sua prova é
> intensional (τ=1) ou extensional (τ=0). A coordenada é
> computada em tempo de auditoria e projeta o teorema na
> 2-pilha classificadora `𝔐` do MSFS.


---

## Início rápido {#quick-start}

Represente uma tripla de coordenadas ordinais finitas e compare posições de estrato MSFS lexicograficamente:

```verum
/// Finite ordinal coordinate triple modeling an MSFS stratum position.
type Coord is { foundation: Int, stratum: Int, level: Int };

fn coord_le(a: &Coord, b: &Coord) -> Bool {
    if a.foundation != b.foundation { return a.foundation < b.foundation; }
    if a.stratum != b.stratum { return a.stratum < b.stratum; }
    a.level <= b.level
}

fn main() {
    let c0 = Coord { foundation: 0, stratum: 1, level: 0 };
    let c1 = Coord { foundation: 0, stratum: 2, level: 1 };
    assert(coord_le(&c0, &c1));
    print(f"msfs-coord ordered: ({c0.foundation},{c0.stratum},{c0.level}) <= ({c1.foundation},{c1.stratum},{c1.level})");
}
```

## 1. O classificador MSFS {#1-the-msfs-classifier}

`𝔐` é o espaço de moduli dos sistemas formais — a 2-pilha
classificadora do MSFS ([Sereda 2026,
DOI 10.5281/zenodo.19755781](https://doi.org/10.5281/zenodo.19755781)):
seus pontos são classes de equivalência de Morita de *fundamentações Ricas*
(teorias formais que satisfazem (R1)–(R5)), e seus k-morfismos são
interpretações fiéis e equivalências naturais prováveis.

Um teorema T possui uma *coordenada* `(Fw, ν, τ)` em `𝔐`:

- **Fw** — a pegada de arcabouço: o conjunto de axiomas
  `@framework(name, citation)` dos quais T depende. Computada
  percorrendo o CoreTerm de T e extraindo cada nó `FrameworkAxiom`.
- **ν** — o ordinal de estratificação de profundidade de Diakrisis: quão
  M-iterado é o raciocínio de T. Finito para provas indutivas
  comuns; ω para provas que invocam infraestrutura ∞-categórica;
  ω·n+k para provas que compõem múltiplas dependências de estrato ω.
- **τ** — o sinalizador intensional: `true` (intensional, fatia MLTT)
  para provas que respeitam a igualdade intensional; `false`
  (extensional, fatia ETT) para provas que dependem de colapso
  algébrico de operadores ou definicional (por ex., reconstrução de
  Connes, classificação de Petz).

A coordenada é computada e exposta por meio de:

```bash
verum audit --coord               # saída simples
verum audit --coord --format json # compatível com CI
```

O comando percorre cada arquivo `.vr` sob o diretório do manifesto do projeto
atual (nenhum argumento posicional de caminho é aceito).

---

## 2. O tipo Ordinal {#2-the-ordinal-type}

ν é um *ordinal contável*; `core.theory_interop.coord` fornece uma
codificação que cobre tudo abaixo de ε₀ — muito mais do que o
pacote padrão de seis necessita. A codificação é o prefixo canônico na
forma normal de Cantor abaixo de ε₀:

```verum
@derive(Clone)
public type Ordinal is {
    omega_coefficient: Int,   // 0 ⇒ finito; 1 ⇒ ω; 2 ⇒ ω·2; …
    finite_offset:     Int,   // resto aditivo
};
```

O par `(omega_coefficient, finite_offset)` codifica o ordinal
`ω·omega_coefficient + finite_offset`, portanto:

| Ordinal | `omega_coefficient` | `finite_offset` |
|---|---|---|
| 0 | 0 | 0 |
| 1, 2, 3, … | 0 | 1, 2, 3, … |
| ω | 1 | 0 |
| ω + 1, ω + 2 | 1 | 1, 2 |
| ω·2 | 2 | 0 |
| ω·2 + 1 | 2 | 1 |
| ω·n + k | n | k |

Construtores:

```verum
ord_zero()                   // 0
ord_finite(n)                // n
ord_omega()                  // ω
ord_omega_plus(k)            // ω + k
ord_omega_times(n)           // ω · n
ord_omega_times_plus(n, k)   // ω·n + k
```

A comparação `ord_lt(a, b)` é lexicográfica sobre o par —
estritamente fiel à relação `<` ordinal até ε₀:
`ω·a₁ + b₁ < ω·a₂ + b₂  ⇔  a₁ < a₂ ∨ (a₁ = a₂ ∧ b₁ < b₂)`.
`ord_max` retorna o máximo lexicográfico; `ord_eq` é igualdade estrutural.

A mesma codificação reside em `crates/verum_cli/src/commands/audit.rs`
(`CliOrdinal`) para que a biblioteca padrão `.vr` e a CLI
concordem byte a byte na renderização de ν. A codificação compartilhada é
a fonte única da verdade.

---

## 3. A tabela ν do pacote padrão de seis {#3-the-standard-six-pack-ν-table}

`core.theory_interop.coord.coord_for_framework` (consumida por
`core.theory_interop.coord.coord_of`) fornece a consulta curada
`(framework, ν, τ)` para os pacotes fundacionais padrão
([a superfície de verificação](framework-axioms.md)) mais `owl2_fs` e a
articulação neutra Actic:

| Arcabouço | ν | Justificativa |
|---|---|---|
| `actic.raw` | 0 | Nenhuma fundamentação; elemento neutro do reticulado. |
| `lurie_htt` | ω | Completações ∞-categóricas, infraestrutura de estrato ω. |
| `schreiber_dcct` | ω + 2 | ∞-topos coesivo estende `lurie_htt` com `∫ ⊣ ♭ ⊣ ♯` (duas modalidades extras). |
| `connes_reconstruction` | ω | ∞-apresentação algébrica de operadores; mesma profundidade que Lurie HTT. |
| `petz_classification` | 2 | Métricas matriciais de dimensão finita; análise limitada. |
| `arnold_catastrophe` | 2 | Classificador de formas normais com codim ≤ 4; codimensão limitada. |
| `baez_dolan` | ω + 1 | n-categorias com hipótese de estabilização. |
| `owl2_fs` | 1 | Fragmento decidível de DL SROIQ; primeira ordem com profundidade modal limitada. |

Arcabouços desconhecidos / definidos pelo usuário são mapeados para
`MsfsCoordOrigin.Unregistered` (e `"diakrisis"` é mapeado para
`MsfsCoordOrigin.MetaClassifier`), para os quais `coord_label()` retorna
`Maybe.None` em vez de uma tupla padrão `(0, intensional)`. O catálogo curado
em `core/theory_interop/coord.vr` atualmente cobre 28 entradas de arcabouços
mais `"diakrisis"`.

---

## 4. O sinalizador τ {#4-the-τ-flag}

τ separa fundamentações *intensionais* (Per Martin-Löf — tipos
são proposições, igualdade é caminho) de fundamentações *extensionais*
(Bishop — tipos são conjuntos, igualdade é decidível). O núcleo do Verum
é τ=1 (intensional, linha de base cúbica CCHM); um pacote de axiomas de
arcabouço tem τ=1 se seu corpo trata de estrutura intensional
(equivalência, caminhos, homotopia) e τ=0 se trata de estrutura
extensional (álgebras de operadores, projeções em espaços de Hilbert,
métricas matriciais limitadas).

| Arcabouço | τ | Notas |
|---|---|---|
| `actic.raw` | extensional | Trivialmente extensional — nenhuma fundamentação. |
| `lurie_htt` | intensional | Quase-categorias, equivalência ∞-categórica. |
| `schreiber_dcct` | intensional | Primitivas de ∞-topos coesivo são caminhos. |
| `connes_reconstruction` | extensional | Colapso definicional de tripla espectral. |
| `petz_classification` | extensional | Funções monótonas de operadores decididas até a igualdade definicional. |
| `arnold_catastrophe` | intensional | Formas normais de catástrofe topológica. |
| `baez_dolan` | intensional | Infraestrutura n-categórica é intensional. |
| `owl2_fs` | intensional | Árvore sintática de DL carrega informação intensional de caminho. |

A função `coord_of(α)` retorna um `MsfsCoord { framework: Text, origin: MsfsCoordOrigin }`
em que `origin` é `Catalogue(Ordinal, Bool) | Supplied(Ordinal, Bool) | Unregistered | MetaClassifier`;
chame `coord_label(c)` para projetar o `Maybe<MsfsLabel>` (`{ ordinal, tau }`).

---

## 5. A projeção `theorem_coord` {#5-the-theoremcoord-projection}

Um teorema tipicamente depende de **múltiplos** axiomas de arcabouço.
`theorem_coord` agrega uma lista de coordenadas MSFS em um
`MsfsTheoremCoord`:

```verum
public type MsfsLabel is {
    public ordinal: Ordinal,
    public tau:     Bool,      // true = intensional, false = extensional
};

public type MsfsTheoremCoord is {
    dependencies:   List<MsfsCoord>,
    dependency_max: Maybe<MsfsLabel>,
};

public fn theorem_coord(coords: List<MsfsCoord>) -> MsfsTheoremCoord;
public fn dependency_coords(t: MsfsTheoremCoord) -> List<MsfsCoord>;
public fn dependency_label(t: MsfsTheoremCoord) -> Maybe<MsfsLabel>;
```

Semântica em teoria dos reticulados:

- **`dependencies`** (`dependency_coords`) — preserva cada `MsfsCoord` de
  entrada em ordem juntamente com seu `MsfsCoordOrigin`.
- **`dependency_max.ordinal`** — supremo (máximo lexicográfico) dos ordinais
  por axioma quando cada dependência possui um rótulo válido. Um teorema que
  invoca `lurie_htt` (ω) e `petz_classification` (2) tem ν = ω; um que invoca
  `schreiber_dcct` (ω+2) e `lurie_htt` (ω) tem ν = ω+2.
- **`dependency_max.tau`** — *conjuntivo*: um teorema é intensional somente se
  cada dependência for intensional. Uma única dependência extensional
  converte todo o teorema para extensional — a extensionalidade é o
  elemento *absorvente* da conjunção τ.

Entradas vazias — ou qualquer lista de entrada que contenha uma entrada
`Unregistered`, `MetaClassifier` ou com ordinal inválido — retornam
`dependency_max: Maybe.None` (`"Empty inputs have no maximum"`).

### 5.1 Exemplo prático {#5-1-worked-example}

```verum
mount core.action.articulation;
mount core.theory_interop.coord;

let mut deps: List<MsfsCoord> = List.new();
deps.push(coord_of(articulation_new("lurie_htt", "Lurie 2009", "yoneda")));
deps.push(coord_of(articulation_new("schreiber_dcct", "Schreiber 2013", "shape")));
deps.push(coord_of(articulation_new("petz_classification", "Petz 1996", "monotone")));

let agg: MsfsTheoremCoord = theorem_coord(deps);

// sup sobre { ω, ω+2, 2 } = ω+2, e petz_classification é extensional (tau = false)
match dependency_label(agg.clone()) {
    Maybe.Some(label) => {
        assert(ord_eq(label.ordinal, ord_omega_plus(2)));
        assert(!label.tau);
    },
    Maybe.None => panic("expected complete dependency label"),
}

// Três dependências registradas.
assert(dependency_coords(agg).len() == 3);
```

---

## 6. A CLI `verum audit --coord` {#6-the-verum-audit-coord-cli}

`verum audit --coord` percorre cada marcador `@framework(name, "citation")`
no projeto (teoremas, lemas, corolários, axiomas) e projeta cada
arcabouço único em sua coordenada `(Framework, ν, τ)`. A saída simples
agrupa por arcabouço com uma seção de resumo por teorema; a saída JSON
(`schema_version: 3`) emite `parsed_files`, `skipped_files`, `frameworks`
(cada um com `origin` e o par estruturado `ordinal_omega_coefficient` /
`ordinal_finite_offset`), `per_theorem`, `malformed` e `invalid_verify`:

```bash
$ verum audit --coord
         --> Computing MSFS coordinate (Framework, ν, τ) per theorem

Declared MSFS framework labels (Framework, ν, τ)
──────────────────────────────────────────────────
  Parsed 1 .vr file(s), skipped 0 unparseable file(s).

  Found 4 theorem-level marker(s) across 4 framework(s):

  ▸ connes_reconstruction  ν=ω  τ=extensional  (1 marker)
    · axiom spectral_reconstruction  —  Connes-Chamseddine 2008  (src/lib.vr)

  ▸ lurie_htt  ν=ω  τ=intensional  (1 marker)
    · axiom yoneda_full  —  Lurie 2009 — HTT 6.2.2.7  (src/lib.vr)

  ▸ petz_classification  ν=2  τ=extensional  (1 marker)
    · axiom monotone_metrics  —  Petz 1996  (src/lib.vr)

  ▸ schreiber_dcct  ν=ω+2  τ=intensional  (1 marker)
    · axiom cohesive_modalities  —  Schreiber arXiv:1310.7930  (src/lib.vr)
```

Saída JSON (truncada):

```json
{
  "schema_version": 3,
  "parsed_files": 1,
  "skipped_files": 0,
  "frameworks": [
    {
      "framework": "lurie_htt",
      "origin": "catalogue",
      "ordinal": "ω",
      "ordinal_omega_coefficient": 1,
      "ordinal_finite_offset": 0,
      "tau": true,
      "usages": [
        {
          "item_kind": "axiom",
          "item_name": "yoneda_full",
          "citation": "Lurie 2009 — HTT 6.2.2.7",
          "file": "src/lib.vr"
        }
      ]
    }
  ],
  "per_theorem": [],
  "malformed": [],
  "invalid_verify": []
}
```

O par estruturado `(ordinal_omega_coefficient,
ordinal_finite_offset)` permite que painéis ordenem
`{ω, ω+2, 2, 0}` corretamente sem analisar glifos Unicode.

---

## 7. As três operações de interoperabilidade de teorias {#7-the-three-theory-interop-operations}

`core.theory_interop.core` fornece as três operações centrais de
interoperabilidade de teorias:

```verum
public fn load_theory(
    registry: &mut TheoryRegistry,
    theory: Theory,
) -> Maybe<LoadedTheory>;                                    // §10.1

public fn translate(
    source: &LoadedTheory,
    target: &LoadedTheory,
    partial_map: &List<(Int, Int)>,
) -> Maybe<TranslationResult>;                               // §10.2

public fn check_coherence(
    registry: &TheoryRegistry,
    translation_pairs: &List<(Text, Text)>,
) -> CoherenceResult;                                        // §10.3
```

### 7.1 `load_theory` — Mergulho de Yoneda {#7-1-loadtheory-yoneda-embedding}

Registra uma `Theory` nomeada (afirmações e grafo de dependências) em um
`TheoryRegistry` e retorna `Maybe.Some(LoadedTheory)` com um manipulador
monotônico do registro (retornando `Maybe.None` se o nome estiver vazio ou já
estiver registrado).

### 7.2 `translate` — Extensão de Kan {#7-2-translate-kan-extension}

Computa limites conservadores/otimistas de afirmações e severidade de obstrução
`Obs(F) ∈ [0, 1]` a partir de um mapeamento parcial de índices de afirmações
`partial_map` entre `source` e `target`, retornando `Maybe.Some(TranslationResult)`
(ou `Maybe.None` em índices inválidos ou origens duplicadas).

A definição de limiares de veredicto da §10.2 (em
`core.theory_interop.coord.TranslationVerdict`):

| Faixa | Veredicto | Admite? |
|---|---|---|
| `Obs(F) == 0` | Testemunha de equivalência de Morita | sim |
| `(0, 0.05]` | Tradução forte | sim |
| `(0.05, 0.20]` | Tradução moderada | sim |
| `(0.20, 0.50]` | Tradução fraca | sim |
| `(0.50, 1]` | Intraduzível (rejeitar) | não |

```verum
let verdict: TranslationVerdict = verdict_of(0.10);
match verdict {
    TranslationVerdict.Moderate => print("translation admitted with caveats"),
    _                           => panic("expected Moderate"),
}
assert(verdict_admits(TranslationVerdict.Moderate));
assert(!verdict_admits(TranslationVerdict.Untranslatable));
```

### 7.3 `check_coherence` — Descida de Čech {#7-3-checkcoherence-čech-descent}

Constrói a verificação sobre as traduções aos pares registradas listadas em
`translation_pairs` em relação a `registry` e verifica a coerência de
triângulo/composição nas sobreposições, retornando um `CoherenceResult` com
as violações registradas e a severidade de obstrução.

Esta é a **operação de descida** que permite que uma *rede* de traduções
de teorias forme um panorama globalmente consistente: as traduções
concordam nas sobreposições triplas, logo se colam em uma única seção
global.

---

## 8. Onde procurar na base de código {#8-where-to-look-in-the-codebase}

| Superfície | Origem |
|---------|--------|
| §10.1 `load_theory` | `core/theory_interop/core.vr` |
| §10.2 `translate` e `TranslationVerdict` | `core/theory_interop/core.vr`, `core/theory_interop/coord.vr` |
| §10.3 `check_coherence` | `core/theory_interop/core.vr` |
| §10.4 `coord_of(α)` e `msfs_coord(...)` | `core/theory_interop/coord.vr` |
| §10.4 `theorem_coord` limite superior multiarcabouço | `core/theory_interop/coord.vr` |
| `verum audit --coord` saída simples + JSON | `crates/verum_cli/src/commands/audit.rs` |
| Tipo `Ordinal` estruturado (forma normal de Cantor) | `core/theory_interop/coord.vr` |
| Auxiliares de preservação `ε(α)` autoinduzidos | `core/theory_interop/coord.vr` (`auto_induced_epsilon_coord`, `auto_induced_epsilon_coord_preserves`) |

---

## 9. Leitura adicional {#9-further-reading}

- [Axiomas de arcabouço](framework-axioms.md) — o sistema `@framework(name,
  citation)` que produz as Articulações consumidas aqui.
- [Biblioteca padrão dual OC / DC](actic-dual.md) — o lado centrado em
  dependências da dualidade; a origem de `Articulation` e `Enactment`.
- [Higiene de Articulação](articulation-hygiene.md) — higiene de superfície
  para construções autorreferenciais que interagem com a camada de
  axiomas de arcabouço.
- [Núcleo confiável](trusted-kernel.md) — as regras do núcleo
  (`K-FwAx`, `K-Refine`) que consomem axiomas de arcabouço.
- A especificação MSFS — define a 2-pilha de moduli `𝔐` e a projeção
  `(Fw, ν, τ)` que a API deste módulo segue. O documento original
  (preprint de Sereda, MSFS) é a referência normativa para os quatro
  estratos `L_Fnd ⊋ L_Cls ⊋ L_Cls_top ⊋ L_Abs` e a prova AFN-T de que
  `L_Abs == ∅`.
