---
sidebar_position: 20
title: "Coordenada MSFS (Framework, ν, τ)"
description: "Documentación de Verum: Coordenada MSFS (Framework, ν, τ)."
locale: "es"
canonicalId: "verification/msfs-coord"
canonicalSha256: "4b79b71dc914b354"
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
verum audit --coord src/   # salida en texto plano
verum audit --coord --format json src/   # apta para CI
```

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

La misma codificación vive en `<implementation>
commands/audit.rs::CliOrdinal` para que la stdlib `.vr` y la CLI
coincidan byte a byte en la representación de ν. La codificación compartida es
la fuente única de verdad.

---

## 3. La tabla ν del paquete estándar de seis {#3-the-standard-six-pack-ν-table}

`core.theory_interop.coord::known_ordinal` incluye la tabla de búsqueda curada
`(framework, ν)` para el paquete estándar de seis de VVA
([la superficie de verificación](framework-axioms.md)) más la articulación
neutral Actic:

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

Los marcos definidos por el usuario recaen en `(0, intensional)`. La
tabla es *curada* — los marcos de la comunidad solicitan entradas mediante
la tubería estándar de registro `@framework`.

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

La función `coord_of(α)` devuelve `(α.framework, ν, τ)` —
directamente desde la tabla de búsqueda.

---

## 5. La proyección `theorem_coord` {#5-the-theoremcoord-projection}

Un teorema depende típicamente de **múltiples** axiomas de marco.
`theorem_coord` proyecta una lista de coordenadas MSFS a la
cota superior en el retículo `(Set<Framework>, Ordinal, TauFlag)`:

```verum
public type MsfsTheoremCoord is {
    frameworks: List<Text>,    // ordenada, sin duplicados
    ordinal:    Ordinal,       // supremo de las dependencias
    tau:        Bool,          // ∧ (intensional sii todas las dependencias son intensionales)
};

public fn theorem_coord(coords: List<MsfsCoord>) -> MsfsTheoremCoord;
```

Semántica de teoría de retículos:

- **`frameworks`** — unión de conjuntos de los nombres de marcos por axioma.
  La lista es la *huella*: qué fundamentos Rich habita
  la prueba.
- **`ordinal`** — supremo (máximo lexicográfico) de los ordinales por axioma.
  Un teorema que invoca `lurie_htt` (ω) y `petz_classification` (2)
  tiene ν = ω; uno que invoca `schreiber_dcct` (ω+2) y `lurie_htt`
  (ω) tiene ν = ω+2.
- **`tau`** — *conjuntivo*: un teorema es intensional solo si
  cada dependencia es intensional. Una sola dependencia extensional
  cambia todo el teorema a extensional — la extensionalidad es el
  elemento *absorbente* de la conjunción τ, reflejando el
  hecho metateórico de que un axioma extensional en cualquier contexto
  fuerza a su consumidor hacia la porción extensional.

Los teoremas sin dependencias caen en `(∅, 0, intensional)` — el
elemento inferior del retículo, coincidiendo con la línea base exclusiva del núcleo.

### 5.1 Ejemplo práctico {#5-1-worked-example}

```verum
mount core.action.articulation;
mount core.theory_interop.coord;

let mut deps: List<MsfsCoord> = List.new();
deps.push(coord_of(articulation_new("lurie_htt", "Lurie 2009", "yoneda")));
deps.push(coord_of(articulation_new("schreiber_dcct", "Schreiber 2013", "shape")));
deps.push(coord_of(articulation_new("petz_classification", "Petz 1996", "monotone")));

let agg: MsfsTheoremCoord = theorem_coord(deps);

// sup sobre { ω, ω+2, 2 } = ω+2
assert(ord_eq(agg.ordinal.clone(), ord_omega_plus(2)));

// petz_classification es extensional ⇒ todo el teorema es extensional
assert(!agg.tau);

// Tres marcos registrados.
assert(agg.frameworks.len() == 3);
```

---

## 6. La CLI `verum audit --coord` {#6-the-verum-audit-coord-cli}

`verum audit --coord` recorre cada marcador `@framework(name, "citation")`
del proyecto (teoremas, lemas, corolarios, axiomas) y
proyecta cada marco único a su coordenada `(Framework, ν, τ)`.
La salida en texto plano agrupa por marco con un encabezado ν / τ;
la salida JSON emite el par estructurado `(omega_coefficient,
finite_offset)` para que los consumidores puedan ordenar lexicográficamente sin volver a analizar
la representación Unicode.

```bash
$ verum audit --coord
         --> Computing MSFS coordinate (Framework, ν, τ) per theorem

MSFS coordinate (Framework, ν, τ) per theorem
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
  "schema_version": 1,
  "frameworks": [
    {
      "framework": "lurie_htt",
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
  ]
}
```

El par estructurado `(ordinal_omega_coefficient,
ordinal_finite_offset)` permite que los paneles ordenen
`{ω, ω+2, 2, 0}` correctamente sin analizar glifos Unicode.

---

## 7. Las tres operaciones de interoperabilidad de teorías {#7-the-three-theory-interop-operations}

`core.theory_interop.core` incluye tres operaciones de la superficie de verificación:

```verum
public fn load_theory(T: TheoryDescriptor) -> Articulation;        // §10.1
public fn translate(source, target, partial)                       // §10.2
    -> Result<ArticulationFunctor, ObstructionReport>;
public fn check_coherence(translations: List<ArticulationFunctor>) // §10.3
    -> Result<DescentWitness, CoherenceFailure>;
```

### 7.1 `load_theory` — Incrustación de Yoneda {#7-1-loadtheory-yoneda-embedding}

Carga una teoría externa `T` (axiomas + firma + categoría de modelos
opcional) y la registra como una Articulation mediante la incrustación
de Yoneda `y: T → PSh(T)`. La incrustación es plenamente fiel, por lo que
la Articulation registrada es categóricamente equivalente a la
teoría de entrada.

### 7.2 `translate` — Extensión de Kan {#7-2-translate-kan-extension}

Calcula un funtor parcial `F₀: source.generators → target` y luego
la extensión de Kan izquierda puntual `Lan F₀`. Devuelve o bien un
`ArticulationFunctor` (el testigo) o un `ObstructionReport`
con métrica `Obs(F) ∈ [0, 1]`.

La umbralización de veredictos §10.2 (incluida en
`core.theory_interop.coord::TranslationVerdict`):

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
    Moderate => print("translation admitted with caveats"),
    _        => panic("expected Moderate"),
}
assert(verdict_admits(Moderate));
assert(!verdict_admits(Untranslatable));
```

### 7.3 `check_coherence` — Descenso de Čech {#7-3-checkcoherence-čech-descent}

Construye el diagrama cosimplicial de intersecciones por pares a partir de una
lista de traducciones y verifica la condición de cociclo en solapamientos
triples. Devuelve o bien un `DescentWitness` (éxito) o un
`CoherenceFailure` (con el cociclo específico que falló).

Esta es la **operación de descenso** que permite que una *red* de traducciones
de teorías forme una imagen globalmente consistente: las traducciones
coinciden en solapamientos triples y, por lo tanto, se pegan en una única sección
global.

---

## 8. Dónde buscar en el código base {#8-where-to-look-in-the-codebase}

| Superficie | Fuente |
|------------|--------|
| §10.1 `load_theory` (Yoneda) | `core/theory_interop/core.vr` |
| §10.2 `translate` (extensión de Kan) y `TranslationVerdict` | `core/theory_interop/core.vr`, `core/theory_interop/coord.vr` |
| §10.3 `check_coherence` (descenso de Čech) | `core/theory_interop/core.vr` |
| §10.4 `coord_of(α)` proyección por articulación | `core/theory_interop/coord.vr` |
| §10.4 `theorem_coord` cota superior multimarco | `core/theory_interop/coord.vr` |
| `verum audit --coord` salida en texto plano + JSON | módulo `audit` |
| Tipo estructurado `Ordinal` (forma normal de Cantor) | `core/theory_interop/coord.vr` |
| API `register_framework_coord` para marcos definidos por el usuario | `core/theory_interop/coord.vr` |

`verum self-verify --corpus-coord` está cubierto funcionalmente por
`verum audit --coord`; ambos nombres emiten el mismo artefacto.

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
- 
- La especificación MSFS — define el 2-apilamiento de módulos `𝔐` y la
  proyección `(Fw, ν, τ)` que sigue la API de este módulo. El
  documento original (preprint de Sereda, MSFS) es la referencia
  normativa para los cuatro estratos `L_Fnd ⊋ L_Cls ⊋ L_Cls_top ⊋ L_Abs`
  y la prueba AFN-T de que `L_Abs == ∅`.