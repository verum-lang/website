---
sidebar_position: 20
title: "Coordenada MSFS (Framework, ν, τ)"
description: "Documentación de Verum: Coordenada MSFS (Framework, ν, τ)."
locale: "es"
canonicalId: "verification/msfs-coord"
canonicalSha256: "c10ad16c124fab5f"
slug: "/es/docs/verification/msfs-coord"
---

# Coordenada MSFS — Retículo `(Framework, ν, τ)` para teoremas {#msfs-coordinate-framework-ν-τ-lattice-for-theorems}

> Todo teorema en Verum tiene una coordenada MSFS canónica
> `(Framework, ν, τ)`: de qué fundamentos Rich depende, en
> qué ν-estrato de Diakrisis vive y si su prueba es
> intensional (τ=1) o extensional (τ=0). La coordenada se
> calcula en tiempo de auditoría y proyecta el teorema dentro del
> 2-apilamiento clasificante `𝔐` de MSFS.


---

## Inicio rápido {#quick-start}

Representa una terna finita de coordenadas ordinales y compara lexicográficamente las posiciones de estrato MSFS:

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

## 1. El clasificador MSFS {#1-the-msfs-classifier}

`𝔐` es el espacio de módulos de sistemas formales — el 2-apilamiento
clasificante de MSFS ([Sereda 2026,
DOI 10.5281/zenodo.19755781](https://doi.org/10.5281/zenodo.19755781)):
sus puntos son clases de equivalencia de Morita de *fundamentos Rich*
(teorías formales que satisfacen (R1)–(R5)), y sus k-morfismos son
interpretaciones fieles y equivalencias naturales demostrables.

Un teorema T tiene una *coordenada* `(Fw, ν, τ)` en `𝔐`:

- **Fw** — la huella de marcos: el conjunto de axiomas `@framework(name,
  citation)` de los que depende T. Se calcula recorriendo el CoreTerm de T
  y extrayendo cada nodo `FrameworkAxiom`.
- **ν** — el ordinal de estratificación de profundidad de Diakrisis: cuán
  M-iterado es el razonamiento de T. Finito para pruebas inductivas
  ordinarias; ω para pruebas que invocan infraestructura ∞-categórica;
  ω·n+k para pruebas que componen múltiples dependencias de estrato ω.
- **τ** — el indicador intensional: `true` (intensional, porción MLTT)
  para pruebas que respetan la igualdad intensional; `false`
  (extensional, porción ETT) para pruebas que dependen de colapso
  algebraico de operadores o definicional (p. ej., reconstrucción de Connes,
  clasificación de Petz).

La coordenada se calcula y se expone mediante:

```bash
verum audit --coord               # salida en texto plano
verum audit --coord --format json # apta para CI
```

El comando recorre cada archivo `.vr` bajo el directorio del manifiesto del proyecto actual
(no se acepta ningún argumento posicional de ruta).

---

## 2. El tipo Ordinal {#2-the-ordinal-type}

ν es un *ordinal numerable*; `core.theory_interop.coord` incluye una
codificación que cubre todo lo que está por debajo de ε₀ — mucho más de lo que
necesita el paquete estándar de seis. La codificación es el prefijo canónico
en forma normal de Cantor por debajo de ε₀:

```verum
@derive(Clone)
public type Ordinal is {
    omega_coefficient: Int,   // 0 ⇒ finito; 1 ⇒ ω; 2 ⇒ ω·2; …
    finite_offset:     Int,   // resto aditivo
};
```

El par `(omega_coefficient, finite_offset)` codifica el ordinal
`ω·omega_coefficient + finite_offset`, por lo tanto:

| Ordinal | `omega_coefficient` | `finite_offset` |
|---|---|---|
| 0 | 0 | 0 |
| 1, 2, 3, … | 0 | 1, 2, 3, … |
| ω | 1 | 0 |
| ω + 1, ω + 2 | 1 | 1, 2 |
| ω·2 | 2 | 0 |
| ω·2 + 1 | 2 | 1 |
| ω·n + k | n | k |

Constructores:

```verum
ord_zero()                   // 0
ord_finite(n)                // n
ord_omega()                  // ω
ord_omega_plus(k)            // ω + k
ord_omega_times(n)           // ω · n
ord_omega_times_plus(n, k)   // ω·n + k
```

La comparación `ord_lt(a, b)` es lexicográfica sobre el par —
estrictamente fiel a la relación `<` de ordinales hasta ε₀:
`ω·a₁ + b₁ < ω·a₂ + b₂  ⇔  a₁ < a₂ ∨ (a₁ = a₂ ∧ b₁ < b₂)`.
`ord_max` devuelve el máximo lexicográfico; `ord_eq` es la igualdad estructural.

La misma codificación vive en `crates/verum_cli/src/commands/audit.rs`
(`CliOrdinal`) para que la stdlib `.vr` y la CLI coincidan byte a byte en la
representación de ν. La codificación compartida es la fuente única de verdad.

---

## 3. La tabla ν del paquete estándar de seis {#3-the-standard-six-pack-ν-table}

`core.theory_interop.coord.coord_for_framework` (consumida por
`core.theory_interop.coord.coord_of`) proporciona la tabla de búsqueda curada
`(framework, ν, τ)` para los paquetes fundacionales estándar
([la superficie de verificación](framework-axioms.md)) más `owl2_fs` y la
articulación neutral Actic:

| Framework | ν | Justificación |
|---|---|---|
| `actic.raw` | 0 | Sin fundamento; elemento neutro del retículo. |
| `lurie_htt` | ω | Completaciones ∞-categóricas, infraestructura de estrato ω. |
| `schreiber_dcct` | ω + 2 | ∞-topos cohesivo que extiende `lurie_htt` con `∫ ⊣ ♭ ⊣ ♯` (dos modalidades adicionales). |
| `connes_reconstruction` | ω | ∞-presentación algebraica de operadores; misma profundidad que Lurie HTT. |
| `petz_classification` | 2 | Métricas matriciales de dimensión finita; análisis acotado. |
| `arnold_catastrophe` | 2 | Clasificador de formas normales con codim ≤ 4; codimensión acotada. |
| `baez_dolan` | ω + 1 | n-categorías con hipótesis de estabilización. |
| `owl2_fs` | 1 | Fragmento decidible SROIQ DL; de primer orden con profundidad modal acotada. |

Los marcos desconocidos o definidos por el usuario se asignan a `MsfsCoordOrigin.Unregistered`
(y `"diakrisis"` se asigna a `MsfsCoordOrigin.MetaClassifier`), para los cuales
`coord_label()` devuelve `Maybe.None` en lugar de una tupla predeterminada `(0, intensional)`.
El catálogo curado en `core/theory_interop/coord.vr` cubre actualmente
28 entradas de marcos más `"diakrisis"`.

---

## 4. El indicador τ {#4-the-τ-flag}

τ separa los fundamentos *intensionales* (Per Martin-Löf — los tipos
son proposiciones, la igualdad es un camino) de los fundamentos *extensionales*
(Bishop — los tipos son conjuntos, la igualdad es decidible). El núcleo de Verum
es τ=1 (intensional, línea base cúbica CCHM); un paquete de axiomas
de marco es τ=1 si su cuerpo habla sobre estructura intensional
(equivalencia, caminos, homotopía) y τ=0 si habla sobre
estructura extensional (álgebras de operadores, proyecciones en espacios de Hilbert,
métricas matriciales acotadas).

| Framework | τ | Notas |
|---|---|---|
| `actic.raw` | extensional | Trivialmente extensional — sin fundamento. |
| `lurie_htt` | intensional | Cuasi-categorías, equivalencia ∞-categórica. |
| `schreiber_dcct` | intensional | Las primitivas de ∞-topos cohesivo son caminos. |
| `connes_reconstruction` | extensional | Colapso definicional de triple espectral. |
| `petz_classification` | extensional | Funciones monótonas de operadores decididas salvo igualdad definicional. |
| `arnold_catastrophe` | intensional | Formas normales de catástrofes topológicas. |
| `baez_dolan` | intensional | La infraestructura n-categórica es intensional. |
| `owl2_fs` | intensional | El árbol sintáctico DL lleva información de camino intensional. |

La función `coord_of(α)` devuelve un `MsfsCoord { framework: Text, origin: MsfsCoordOrigin }`
donde `origin` es `Catalogue(Ordinal, Bool) | Supplied(Ordinal, Bool) | Unregistered | MetaClassifier`;
llame a `coord_label(c)` para proyectar el `Maybe<MsfsLabel>` (`{ ordinal, tau }`).

---

## 5. La proyección `theorem_coord` {#5-the-theoremcoord-projection}

Un teorema depende típicamente de **múltiples** axiomas de marco.
`theorem_coord` pliega una lista de coordenadas MSFS en un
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

Semántica de teoría de retículos:

- **`dependencies`** (`dependency_coords`) — preserva cada `MsfsCoord`
  de entrada en orden junto con su `MsfsCoordOrigin`.
- **`dependency_max.ordinal`** — supremo (máximo lexicográfico) de los ordinales
  por axioma cuando cada dependencia tiene una etiqueta válida. Un teorema que invoca
  `lurie_htt` (ω) y `petz_classification` (2) tiene ν = ω; uno que invoca
  `schreiber_dcct` (ω+2) y `lurie_htt` (ω) tiene ν = ω+2.
- **`dependency_max.tau`** — *conjuntivo*: un teorema es intensional
  solo si cada dependencia es intensional. Una sola dependencia extensional
  cambia todo el teorema a extensional — la extensionalidad es
  el elemento *absorbente* de la conjunción τ.

Las entradas vacías —o cualquier lista de entrada que contenga una entrada `Unregistered`,
`MetaClassifier` o de ordinal no válido— devuelven
`dependency_max: Maybe.None` (`"Empty inputs have no maximum"`).

### 5.1 Ejemplo práctico {#5-1-worked-example}

```verum
mount core.action.articulation;
mount core.theory_interop.coord;

let mut deps: List<MsfsCoord> = List.new();
deps.push(coord_of(articulation_new("lurie_htt", "Lurie 2009", "yoneda")));
deps.push(coord_of(articulation_new("schreiber_dcct", "Schreiber 2013", "shape")));
deps.push(coord_of(articulation_new("petz_classification", "Petz 1996", "monotone")));

let agg: MsfsTheoremCoord = theorem_coord(deps);

// sup over { ω, ω+2, 2 } = ω+2, and petz_classification is extensional (tau = false)
match dependency_label(agg.clone()) {
    Maybe.Some(label) => {
        assert(ord_eq(label.ordinal, ord_omega_plus(2)));
        assert(!label.tau);
    },
    Maybe.None => panic("expected complete dependency label"),
}

// Three dependencies recorded.
assert(dependency_coords(agg).len() == 3);
```

---

## 6. La CLI `verum audit --coord` {#6-the-verum-audit-coord-cli}

`verum audit --coord` recorre cada marcador `@framework(name, "citation")`
del proyecto (teoremas, lemas, corolarios, axiomas) y
proyecta cada marco único a su coordenada `(Framework, ν, τ)`.
La salida en texto plano agrupa por marco con una sección de resumen
por teorema; la salida JSON (`schema_version: 3`) emite `parsed_files`,
`skipped_files`, `frameworks` (cada uno con `origin` y el par estructurado
`ordinal_omega_coefficient` / `ordinal_finite_offset`),
`per_theorem`, `malformed` e `invalid_verify`:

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

Salida JSON (truncada):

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

El par estructurado `(ordinal_omega_coefficient,
ordinal_finite_offset)` permite que los paneles ordenen
`{ω, ω+2, 2, 0}` correctamente sin analizar glifos Unicode.

---

## 7. Las tres operaciones de interoperabilidad de teorías {#7-the-three-theory-interop-operations}

`core.theory_interop.core` proporciona las tres operaciones fundamentales de
interoperabilidad de teorías:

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

### 7.1 `load_theory` — Incrustación de Yoneda {#7-1-loadtheory-yoneda-embedding}

Registra una `Theory` con nombre (afirmaciones y grafo de dependencias) en un
`TheoryRegistry` y devuelve `Maybe.Some(LoadedTheory)` con un identificador de
registro monótono (devolviendo `Maybe.None` si el nombre está vacío o ya está
registrado).

### 7.2 `translate` — Extensión de Kan {#7-2-translate-kan-extension}

Calcula cotas conservadoras/optimistas de afirmaciones y la severidad de
obstrucción `Obs(F) ∈ [0, 1]` a partir de un mapeo parcial de índices de
afirmaciones `partial_map` entre `source` y `target`, devolviendo
`Maybe.Some(TranslationResult)` (o `Maybe.None` ante índices inválidos o
fuentes duplicadas).

La umbralización de veredictos §10.2 (en
`core.theory_interop.coord.TranslationVerdict`):

| Rango | Veredicto | ¿Admite? |
|---|---|---|
| `Obs(F) == 0` | Testigo de equivalencia de Morita | sí |
| `(0, 0.05]` | Traducción fuerte | sí |
| `(0.05, 0.20]` | Traducción moderada | sí |
| `(0.20, 0.50]` | Traducción débil | sí |
| `(0.50, 1]` | Intraducible (rechazar) | no |

```verum
let verdict: TranslationVerdict = verdict_of(0.10);
match verdict {
    TranslationVerdict.Moderate => print("translation admitted with caveats"),
    _                           => panic("expected Moderate"),
}
assert(verdict_admits(TranslationVerdict.Moderate));
assert(!verdict_admits(TranslationVerdict.Untranslatable));
```

### 7.3 `check_coherence` — Descenso de Čech {#7-3-checkcoherence-čech-descent}

Inspecciona las traducciones por pares registradas indicadas en
`translation_pairs` frente a `registry` y verifica la coherencia de
triángulo/composición a través de solapamientos, devolviendo un
`CoherenceResult` con las violaciones registradas y la severidad de obstrucción.

Esta es la **operación de descenso** que permite que una *red* de traducciones
de teorías forme una imagen globalmente consistente: las traducciones
coinciden en solapamientos triples y, por lo tanto, se pegan en una única sección
global.

---

## 8. Dónde buscar en el código base {#8-where-to-look-in-the-codebase}

| Superficie | Fuente |
|------------|--------|
| §10.1 `load_theory` | `core/theory_interop/core.vr` |
| §10.2 `translate` y `TranslationVerdict` | `core/theory_interop/core.vr`, `core/theory_interop/coord.vr` |
| §10.3 `check_coherence` | `core/theory_interop/core.vr` |
| §10.4 `coord_of(α)` y `msfs_coord(...)` | `core/theory_interop/coord.vr` |
| §10.4 `theorem_coord` cota superior multimarco | `core/theory_interop/coord.vr` |
| `verum audit --coord` salida en texto plano + JSON | `crates/verum_cli/src/commands/audit.rs` |
| Tipo estructurado `Ordinal` (forma normal de Cantor) | `core/theory_interop/coord.vr` |
| Auxiliares de preservación de ε(α) autoinducido | `core/theory_interop/coord.vr` (`auto_induced_epsilon_coord`, `auto_induced_epsilon_coord_preserves`) |

---

## 9. Lecturas adicionales {#9-further-reading}

- [Axiomas de marco](framework-axioms.md) — el sistema `@framework(name,
  citation)` que produce las Articulations consumidas aquí.
- [Stdlib dual OC / DC](actic-dual.md) — el lado centrado en dependencias
  de la dualidad; la fuente de `Articulation` y `Enactment`.
- [Higiene de articulación](articulation-hygiene.md) — higiene de superficie
  para construcciones autorreferenciales que interactúan con la
  capa de axiomas de marco.
- [Núcleo confiable](trusted-kernel.md) — las reglas del núcleo
  (`K-FwAx`, `K-Refine`) que consumen axiomas de marco.
- La especificación MSFS — define el 2-apilamiento de módulos `𝔐` y la
  proyección `(Fw, ν, τ)` que sigue la API de este módulo. El
  documento original (preprint de Sereda, MSFS) es la referencia
  normativa para los cuatro estratos `L_Fnd ⊋ L_Cls ⊋ L_Cls_top ⊋ L_Abs`
  y la prueba AFN-T de que `L_Abs == ∅`.