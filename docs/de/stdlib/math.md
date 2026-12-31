---
sidebar_position: 1
title: math
description: "Geschichteter Mathematik-Stack — libm, linalg, Analysis, Tensoren, Autodiff, NN, SSM, Agenten, reine Mathematik."
status: partial
status_detail: "Interpreter-Konformitätstests bestehen für core-tests/math/{integers, random, agent, big_uint, bitvec, linalg, observational, strata} (complete), während Teilbäume für wissenschaftliches Rechnen (einschließlich advanced, autodiff, checked, complex, internal, tensor), neuronale Netze/SSM/Agenten, reine Mathematik und ∞-Topos (absolute_layer, algebra, analysis, category, cohesive, cubical, day_convolution, diakrisis_primitive, dual_absolute_layer, fibration, giry, graph, hott, infinity_category, infinity_topos, kan_extension, logic, model_category, operad, quantum_logic, sdg, simplicial, topology) sowie Grundlagen-Frameworks (arnold_catastrophe, baez_dolan, connes_reconstruction, diakrisis, lurie_htt, msfs, owl2_fs, petz_classification, registry, schreiber_dcct) über partielle Interpreter-Abdeckung verfügen; native AOT-Parität wird separat verfolgt."
locale: "de"
canonicalId: "stdlib/math"
canonicalSha256: "7f543f8082c00c46"
slug: "/de/docs/stdlib/math"
---

# `core.math` — Mathematik {#core-math-mathematics}

`core.math` ist Verums geschichtete Mathematikbibliothek: ein 10-schichtiger
Stack für wissenschaftliches Rechnen neben einem Zweig für reine Mathematik,
∞-Topos-Theorie und Grundlagen-Frameworks. Sie ist frei von libm — jede
skalare, transzendente und lineare Algebra-Routine ist in Verum auf Basis
von CPU-Intrinsiken implementiert.

- **Ring-Schichten** (`core/rings.toml`):
  - **Ring 2 (`data`)**: mathematischer Kern-Stack (`core.math` und
    `core.math.frameworks.msfs.key_symbols`).
  - **Ring 3 (`runtime`)**: Laufzeit- und Vektor-überbrückende Untermodule
    (`core.math.distributed`, `core.math.random_vec`,
    `core.math.stack_model`).
  - **Ring 5 (`domain`)**: externe Framework-Axiomenkataloge und
    Selbsterkennung (`core.math.frameworks`, `core.math.foundations`).
- **Mount-Pfade:** `core.math` re-exportiert häufig genutzte Elemente der
  Ebenen 0–7, oder Sie importieren einzelne Untermodule direkt (wie etwa
  `core.math.linalg`, `core.math.calculus`, `core.math.big_uint`,
  `core.math.coding`, `core.math.hott` oder `core.math.frameworks`).
- **Wann `core.math` vs. Alternativen wählen:** Verwenden Sie `core.math.simple`
  für komfortable Tensor- und Trainings-Hilfsfunktionen, `core.math.advanced`
  für explizites Tiling, Puffer und benutzerdefinierte CPU-Kernel, `core.simd`
  für rohe portable SIMD-Lanes und `core.random` für skalare Pseudozufalls-
  oder kryptografisch sichere Zufallszahlengenerierung.

## Eine `core.math`-Domäne wählen {#choosing-a-math-domain}

| Anwendungsbereich | Einstieg über | Ring | Typische Einstiegspunkte |
|---|---|---|---|
| Skalare Mathematik, Ganzzahlarithmetik, große Ganzzahlen, Bitvektoren | `constants`, `elementary`, `integers`, `ieee754`, `big_uint`, `bitvec` | Ring 2 | `f64_decompose`, `BigUint`, euklidische/Floor-/Ceil-Division |
| Vektoren, Matrizen, Zerlegungen, numerische Analysis | `linalg`, `calculus`, `complex` | Ring 2 | Matrixoperationen, Transposition, numerische Integration/Differentiation |
| Tensoren, automatische Differentiation, neuronale Netze, SSMs | `tensor`, `autodiff`, `differentiable`, `nn`, `ssm`, `gpu` | Ring 2 | `DynTensor`, Vorwärts-/Rückwärts-Autodiff, Layer |
| Verteilte Kollektive & Vektor-PRNG | `distributed`, `random_vec` | Ring 3 | Kollektive Metadaten, teilbarer Vektor-RNG |
| Reine Mathematik, HoTT/kubisch, ∞-Topos & Framework-Axiome | `algebra`, `category`, `hott`, `cubical`, `infinity_topos`, `frameworks/*` | Ring 2 / Ring 5 | Pfade, Fibrationen, epistemische Theorien, OWL 2 FS |

## Schnellstart {#quick-start}

Binden Sie ein fokussiertes Untermodul direkt ein — hier `core.math.integers` für euklidische/Floor-Division und zahlentheoretische Operationen:

```verum
mount core.math.integers.{div_floor, div_euclidean, mod_euclidean, gcd};

fn main() {
    assert_eq(div_floor(-7, 3), -3);
    assert_eq(div_euclidean(-7, 3), -3);
    assert_eq(mod_euclidean(-7, 3), 2);
    assert_eq(gcd(48, 18), 6);
}
```

## Modulstatus {#module-status}

Jedes auditierte `core.math.*`-Modul verfolgt seine Konformität in `core-tests/math/`
gemäß der [gemeinsamen Statuskonvention](./status-convention.md#status-keywords):

| Modul | Status | Konformitätssuite |
|---|---|---|
| `integers.vr` | **complete** | [core-tests/math/integers](https://github.com/verum-lang/verum/tree/main/core-tests/math/integers) — `DivMode`-Varianten, euklidische/Floor-/Ceil-Division, ggT/kgV und modulare Arithmetik |
| `random.vr` | **complete** | [core-tests/math/random](https://github.com/verum-lang/verum/tree/main/core-tests/math/random) — `RandomKey`-Konstruktion und teilbare PRNG-Schlüsseloperationen |
| `agent.vr` | **complete** | [core-tests/math/agent](https://github.com/verum-lang/verum/tree/main/core-tests/math/agent) — `AgentRole` und Primitive für Agentenzustände |
| `big_uint.vr` | **complete** | [core-tests/math/big_uint](https://github.com/verum-lang/verum/tree/main/core-tests/math/big_uint) — `BigUint`-Arithmetik ohne Vorzeichen in beliebiger Genauigkeit |
| `bitvec.vr` | **complete** | [core-tests/math/bitvec](https://github.com/verum-lang/verum/tree/main/core-tests/math/bitvec) — Bitvektor-Konstruktoren und -Operationen fester Breite |
| `linalg.vr` | **complete** | [core-tests/math/linalg](https://github.com/verum-lang/verum/tree/main/core-tests/math/linalg) — Matrixtransposition und Datenoberfläche der linearen Algebra |
| `observational.vr` | **complete** | [core-tests/math/observational](https://github.com/verum-lang/verum/tree/main/core-tests/math/observational) — `OttType`-Oberfläche der beobachtungsbasierten Typentheorie |
| `strata.vr` | **complete** | [core-tests/math/strata](https://github.com/verum-lang/verum/tree/main/core-tests/math/strata) — `Stratum`-Varianten und Tags der MSFS-Stratifizierung |
| `tensor.vr` | **partial** | [core-tests/math/tensor](https://github.com/verum-lang/verum/tree/main/core-tests/math/tensor) — Byte-Spans, Ganzzahlträger, Speichereigentümerschaft, Casts, Strided Views und Grenzen in Interpreter und AOT |
| `ieee754_deterministic.vr` | **partial** | [core-tests/math/ieee754_deterministic](https://github.com/verum-lang/verum/tree/main/core-tests/math/ieee754_deterministic) — bitexakte Vergleiche für `exp`, `exp2`, `expm1`, `ln` und `log2` |
| `autodiff.vr` | **partial** | [core-tests/math/autodiff](https://github.com/verum-lang/verum/tree/main/core-tests/math/autodiff) — Teilmenge der Vorwärts-/Rückwärts-Autodifferentiation |
| `distributed.vr` | **partial** | [core-tests/math/distributed](https://github.com/verum-lang/verum/tree/main/core-tests/math/distributed) — kollektive Kommunikationstypen und Metadaten |
| `simple.vr` | **partial** | [core-tests/math/simple](https://github.com/verum-lang/verum/tree/main/core-tests/math/simple) — vorzeichenbehaftete Extrema, Gleichstände und Beträge unter Interpreter und AOT |
| `checked.vr` | **partial** | [core-tests/math/checked](https://github.com/verum-lang/verum/tree/main/core-tests/math/checked) — `CheckedResult` sowie geprüfte/sättigende `Int64`-Operationen |
| `category_finite.vr` | **partial** | [core-tests/math/category_finite](https://github.com/verum-lang/verum/tree/main/core-tests/math/category_finite) — endliche Kategorien, Objekte, Morphismen und Kompositions-Lookup |
| `advanced.vr`, `bits.vr`, `bytecode.vr`, `coding.vr`, `complex.vr`, `concrete_accessible.vr`, `constants.vr`, `examples.vr`, `ffi.vr`, `internal.vr`, `mlir.vr`, `tactics.vr` | **partial** | [core-tests/math/advanced](https://github.com/verum-lang/verum/tree/main/core-tests/math/advanced), [core-tests/math/bits](https://github.com/verum-lang/verum/tree/main/core-tests/math/bits), [core-tests/math/bytecode](https://github.com/verum-lang/verum/tree/main/core-tests/math/bytecode), [core-tests/math/coding](https://github.com/verum-lang/verum/tree/main/core-tests/math/coding), [core-tests/math/complex](https://github.com/verum-lang/verum/tree/main/core-tests/math/complex), [core-tests/math/concrete_accessible](https://github.com/verum-lang/verum/tree/main/core-tests/math/concrete_accessible), [core-tests/math/constants](https://github.com/verum-lang/verum/tree/main/core-tests/math/constants), [core-tests/math/examples](https://github.com/verum-lang/verum/tree/main/core-tests/math/examples), [core-tests/math/ffi](https://github.com/verum-lang/verum/tree/main/core-tests/math/ffi), [core-tests/math/internal](https://github.com/verum-lang/verum/tree/main/core-tests/math/internal), [core-tests/math/mlir](https://github.com/verum-lang/verum/tree/main/core-tests/math/mlir), [core-tests/math/tactics](https://github.com/verum-lang/verum/tree/main/core-tests/math/tactics) |
| `differentiable.vr`, `gpu.vr`, `guardrails.vr`, `nn.vr`, `rag.vr`, `random_vec.vr`, `ssm.vr` | **partial** | [core-tests/math/differentiable](https://github.com/verum-lang/verum/tree/main/core-tests/math/differentiable), [core-tests/math/gpu](https://github.com/verum-lang/verum/tree/main/core-tests/math/gpu), [core-tests/math/guardrails](https://github.com/verum-lang/verum/tree/main/core-tests/math/guardrails), [core-tests/math/nn](https://github.com/verum-lang/verum/tree/main/core-tests/math/nn), [core-tests/math/rag](https://github.com/verum-lang/verum/tree/main/core-tests/math/rag), [core-tests/math/random_vec](https://github.com/verum-lang/verum/tree/main/core-tests/math/random_vec), [core-tests/math/ssm](https://github.com/verum-lang/verum/tree/main/core-tests/math/ssm) — differenzierbare Träger, GPU-Deskriptoren, neuronales `Module`-Protokoll, RAG-/Guardrail-/SSM-Primitive und Vektor-PRNG |
| `absolute_layer.vr`, `accessible.vr`, `algebra.vr`, `analysis.vr`, `category.vr`, `cohesive.vr`, `cubical.vr`, `day_convolution.vr`, `diakrisis_primitive.vr`, `dual_absolute_layer.vr`, `epistemic.vr`, `fibration.vr`, `giry.vr`, `graph.vr`, `hott.vr`, `infinity_category.vr`, `infinity_topos.vr`, `kan_extension.vr`, `logic.vr`, `meta_cls.vr`, `model_category.vr`, `open_question.vr`, `operad.vr`, `quantum_logic.vr`, `sdg.vr`, `simplicial.vr`, `stack_model.vr`, `syn_mod_axioms.vr`, `topology.vr`, `rich_s/conditions`, `s_definable/class_s_s` | **partial** | Suiten für reine Mathematik, ∞-Topos und Kategorientheorie in [core-tests/math](https://github.com/verum-lang/verum/tree/main/core-tests/math) für algebraische/topologische/analytische Strukturen, HoTT-/kubische Pfade, kohäsive Modalitäten, Kan-Erweiterungen, Day-Faltung, Dichtematrizen der Quantenlogik, simpliziale/Modell-/∞-Kategorie-/∞-Topos-Protokolle, Giry-Sigma-Algebren, synthetische Differentialgeometrie sowie epistemische/Diakrisis-/MSFS-Trägerzeugen |
| `frameworks/*` (`arnold_catastrophe`, `baez_dolan`, `connes_reconstruction`, `diakrisis`, `lurie_htt`, `msfs/{baseline, key_symbols, self_containment, strcat}`, `owl2_fs/{mod, count, types}`, `petz_classification`, `registry`, `schreiber_dcct`) | **partial** | Framework-Axiom-Trägersuiten in [core-tests/math/frameworks](https://github.com/verum-lang/verum/tree/main/core-tests/math/frameworks) für Katastrophenklassifikation, epistemische Tags, OWL-2-FS-Sorten/-Zählungen, Eindeutigkeit der kanonischen Framework-Registry sowie kategorientheoretische/geometrische Zeugenprotokolle |

## Ebenenübersicht {#layer-overview}

Flache Untermodule in `core/math/` sind einzelne `.vr`-Dateien (ohne
abschließenden `/`); nur `frameworks/`, `foundations/`, `rich_s/` und
`s_definable/` sind Unterverzeichnisse.

```text
Ebene 9  Agenten, Guardrails & RAG               agent  guardrails  rag
Ebene 8  Zustandsraummodelle & verteilt          ssm  distributed (Ring 3)
Ebene 7  Neuronale Netze                         nn
Ebene 6  Automatische Differentiation            differentiable  autodiff
Ebene 5  GPU / Beschleuniger                     gpu
Ebene 4  Tensorsystem                            tensor
Ebene 3  Numerische Analysis & Vektor-Zufall     calculus  random_vec (Ring 3)  (skalarer PRNG: core.random.deterministic)
Ebene 2  Lineare Algebra (BLAS-Stil)             linalg
Ebene 1  Skalare Mathematik                      constants  elementary  hyperbolic  special
Ebene 0  Grundlagen                              ieee754  ieee754_deterministic  integers  bits  checked  libm  big_uint
```

**Reine Mathematik:** `algebra`, `category`, `category_finite`,
`accessible`, `concrete_accessible`, `topology`, `analysis`,
`analysis_axioms`, `logic`, `hott`, `hott_theorems`, `cubical`,
`simplicial`, `infinity_category`, `infinity_topos`, `kan_extension`,
`fibration`, `model_category`, `operad`, `number_theory`,
`number_theory_axioms`, `coding`, `graph`.

**∞-Topos-Grundlagen:** `quantum_logic`, `giry`, `epistemic`,
`cohesive`, `day_convolution`, `sdg`.

**Grundlagen- & Framework-Pakete:** Unterverzeichnisse `frameworks/`,
`foundations/`, `rich_s/`, `s_definable/` sowie Top-Level-Diakrisis- und
MSFS-Module (`strata`, `stack_model`, `meta_cls`, `meta_cls_theorems`,
`syn_mod`, `syn_mod_axioms`, `absolute_layer`, `dual_absolute_layer`,
`dual_absolute_layer_theorems`, `diakrisis_primitive`, `open_question`).

**Andere:** `complex`, `bitvec`, `observational`, `examples`,
`internal`, `bytecode`, `mlir`, `simple`, `advanced`, `tactics`.

---

## Ebene 0 — Grundlagen {#layer-0-foundation}

### `math.ieee754` {#math-ieee754}

Die Zerlegungsfunktionen geben Records mit drei öffentlichen Feldern zurück. `sign`
ist wahr für ein negatives Vorzeichenbit. `exponent` ist das vorzeichenlose
verzerrte Exponentenfeld (Biased Exponent). `mantissa` enthält die gespeicherten
Nachkommabits. Die zugehörige Zusammensetzungsfunktion akzeptiert den unten
gezeigten Record-Typ.

| Format | Zerlegen | Record | Zusammensetzen |
| --- | --- | --- | --- |
| Binary64 | `f64_decompose(x: Float)` | `F64Bits { sign: Bool, exponent: UInt16, mantissa: UInt64 }` | `f64_compose(bits: F64Bits) -> Float` |
| Binary32 | `f32_decompose(x: Float32)` | `F32Bits { sign: Bool, exponent: UInt8, mantissa: UInt32 }` | `f32_compose(bits: F32Bits) -> Float32` |

```verum
mount core.math.ieee754.{F64Bits, f64_compose, f64_decompose};

fn main() {
    let bits = f64_decompose(-1.5);
    assert(bits.sign);
    assert_eq(bits.exponent, 1023);
    assert_eq(bits.mantissa, 0x8000000000000_u64);

    let one = F64Bits { sign: false, exponent: 1023, mantissa: 0 };
    assert_eq(f64_compose(one), 1.0);
}
```

`classify` und `classify_f32` unterscheiden zwischen Null, subnormalen, normalen,
unendlichen und NaN-Werten. Das Modul stellt außerdem die entsprechenden
Prädikate sowie `signbit` und `copysign` bereit. Für Binary64 geben `next_up`
und `next_down` den benachbarten darstellbaren Wert in der gewählten Richtung
zurück. `ulp_distance` zählt darstellbare Schritte, behandelt beide
vorzeichenbehafteten Nullen als gleich und gibt `UInt64.MAX` zurück, wenn eine
der Eingaben NaN ist.

Das Intrinsik `core.intrinsics.conversion.f64_from_bits` interpretiert ein
`UInt64` als Binary64 um. Native Bitcasts und serialisierte Gleitkommakonstanten
bewahren alle 64 Bits, einschließlich NaN-Payloads.

Interpreter-Register bewahren jeden endlichen Wert, Unendlichkeit und
signalisierende NaNs. Bei einem stillen NaN (Quiet NaN) bleiben das Vorzeichen und
die unteren 48 Nachkommabits stets erhalten. Die oberen drei Payload-Bits
(Nachkommabits 50 bis 48) bestimmen, welche stillen NaNs exakt passen. Ein
positives stilles NaN passt, wenn diese Bits null sind. Ein negatives stilles
NaN passt für die Werte null bis sechs. Für jeden verbleibenden Fall meldet ein
expliziter Bitcast oder das Laden einer Gleitkommakonstante das Registerlimit.
Arithmetische Ergebnisse, aus einem Skript oder einem Fremdaufruf importierte
Gleitkommazahlen und aus gepacktem Speicher gelesene Gleitkommazahlen können
diese drei Bits bereits gelöscht haben, wenn `f64_to_bits` den Wert beobachtet.

### `math.ieee754_deterministic` {#math-ieee754deterministic}

Das Modul exportiert `sqrt(x: Float) -> Float` und
`sqrtf(x: Float32) -> Float32`. Beide bewahren das Vorzeichen von Null.
Sie geben positive Unendlichkeit für positive Unendlichkeit und NaN für negative
Eingaben ungleich Null zurück. Der Interpreter und nativer Code verwenden eine
Quadratwurzel in der deklarierten Präzision.

`hypot(x, y)` und `hypotf(x, y)` berechnen die Länge eines zweidimensionalen
Vektors. Wenn eine der Komponenten unendlich ist, ist das Ergebnis positive
Unendlichkeit, selbst wenn die andere Komponente NaN ist. Zwei Nullkomponenten
ergeben positive Null.

`cbrt(x)` und `cbrtf(x)` berechnen die reelle Kubikwurzel. Sie bewahren das
Vorzeichen von Null und Unendlichkeit und akzeptieren negative endliche Eingaben.

Diese vier Funktionen arbeiten auf den ganzzahligen Signifikanden und runden
einmal auf das nächstgelegene darstellbare Ergebnis, wobei bei Gleichstand der
gerade Signifikand gewählt wird. Die Namen mit `f` am Ende nehmen und liefern
`Float32`. Die anderen beiden verwenden `Float` (Binary64).

Die natürliche Exponentialfunktion `exp(x)` berechnet *e* hoch *x*. Die
Exponentialfunktion zur Basis zwei `exp2(x)` berechnet zwei hoch *x*. Beide
verwenden Binary64. Die entsprechenden Binary32-Funktionen sind `expf(x)` und
`exp2f(x)`. Alle vier geben eins für beide Vorzeichen von Null zurück, null für
negative Unendlichkeit und positive Unendlichkeit für positive Unendlichkeit.
NaN-Eingaben erzeugen NaN.

Verwenden Sie `expm1(x)` für *e* hoch *x* minus eins oder `expm1f(x)` für
Binary32. Diese Funktionen subtrahieren eins vor dem Runden. Das bewahrt kleine
Ergebnisse nahe Null, bei denen ein vorheriges Runden der Exponentialfunktion
exakt eins ergeben könnte. Beide bewahren das Vorzeichen von Null. Negative
Unendlichkeit bildet auf −1 ab, positive Unendlichkeit auf positive Unendlichkeit
und NaN auf NaN.

Die Implementierung grenzt das Ergebnis mittels Ganzzahlarithmetik ein. Für die
natürliche Exponentialfunktion schließt sie zunächst den Rest nach Subtraktion
eines Vielfachen von ln(2) ein. Sie erhöht die Präzision, bis beide Endpunkte auf
denselben Wert runden, einschließlich subnormaler Ergebnisse. Wenn das
Präzisionsbudget aufgebraucht ist, bevor die Endpunkte übereinstimmen, löst die
Operation eine Panic aus.

Die übrigen trigonometrischen (`sin`, `cos`, `tan`, `asin`, `acos`, `atan`,
`atan2`), hyperbolischen (`sinh`, `cosh`, `tanh`), logarithmischen (`ln`,
`log2`, `log10`, `ln1p`) und Potenzfunktionen (`pow`) — samt ihren
binary32-Gegenstücken `*f` — sind ebenfalls in reinem Verum in
`core/math/ieee754_deterministic.vr` implementiert. Sie nutzen adaptive
Festkomma-Einschließungen ausschließlich auf Grundlage der registrierten
Intrinsics `sqrt_f64`/`sqrt_f32` und `f{32,64}_{to,from}_bits`. Für schnellere
allgemeine transzendente Funktionen ohne strikt bitgenaue Rundung siehe
`core.math.libm` oder `core.math.elementary`.

### `math.integers` {#math-integers}

```verum
public type DivMode is Truncate | Floor | Ceiling | Euclidean;

div_floor(a, b)         div_ceiling(a, b)
div_euclidean(a, b)     mod_euclidean(a, b)   mod_floor(a, b)
div(a, b, mode: DivMode)                      divmod(a, b) -> (q, r)

gcd(a, b) -> Int        gcd_binary(a, b) -> Int      lcm(a, b) -> Int
gcd_extended(a, b) -> (gcd, x, y)                  // ax + by = gcd
mod_inverse(a, m) -> Maybe<Int>
pow_mod(base, exp, m) -> Int                       // core.math.number_theory stellt mod_pow bereit
```

`gcd`, `gcd_binary` und `lcm` geben nichtnegative vorzeichenbehaftete Ganzzahlen
zurück. Sie lösen eine Panic aus, wenn das Ergebnis `Int.MAX` überschreitet. Die
geprüften Formen `try_gcd` und `try_lcm` geben `Maybe<Int>` zurück. Zum Beispiel
gibt `try_gcd(Int.MIN, -12)` `Some(4)` zurück, und `lcm(0, Int.MIN)` gibt null
zurück.

`gcd_magnitude(a, b)` gibt den exakten Teiler als `UInt64` zurück. Er ist auch
als `core.math.number_theory.gcd` verfügbar. Für `(Int.MIN, 0)` ist der Teiler
9223372036854775808. Um ein kleinstes gemeinsames Vielfaches mit einem
`UInt64`-Ergebnis zu berechnen, verwenden Sie `try_lcm_magnitude(a, b)`. Es gibt
`None` zurück, sobald das Produkt `UInt64.MAX` überschreitet.

`core.math.number_theory.prime_factors` faktorisiert den Betrag und wiederholt
jede Primzahl gemäß ihrer Vielfachheit. Für `Int.MIN` gibt es 63 Zweien zurück.
`IntFraction.try_new(p, q)` kürzt beide Komponenten, bevor ihre
vorzeichenbehafteten Bereiche geprüft werden. Es gibt `None` zurück bei einem
Nenner von Null oder einem gekürzten Bruch, der keinen positiven Nenner mit
beiden Komponenten in `Int` haben kann.

### `math.bits` {#math-bits}

```verum
clz(x) / clz32(x)              ctz(x) / ctz32(x)
popcnt(x) / popcnt32(x)
ffs(x) / ffs32(x)              fls(x) / fls32(x)
highest_bit(x) / lowest_bit(x)
rotl(x, n) / rotr(x, n)        rotl32 / rotr32
bswap(x) / bswap32 / bswap16
bitreverse(x)
```

### `math.checked` {#math-checked}

Überlaufsichere Arithmetik-Wrapper (dünne Schicht über Intrinsiken, jedoch unter
Verwendung von Verfeinerungstypen zur Dokumentation von Invarianten).

### `math.big_uint` {#math-biguint}

Vorzeichenlose Ganzzahlen beliebiger Genauigkeit (`BigUint`), gespeichert als
normierte Little-Endian-Limbs vom Typ `List<UInt32>` ohne abschließende
Null-Limbs (`BigUint.zero()` besitzt null Limbs). Entwickelt für
Public-Key-RSA/DH-Verifikation und modulare Arithmetik, bei der feste
64-Bit-Ganzzahlen nicht ausreichen.

| Element | Signatur | Semantik |
| --- | --- | --- |
| `BigUint.zero` / `BigUint.one` | `fn() -> BigUint` | Additives und multiplikatives Identitätselement |
| `BigUint.from_u64` | `fn(n: UInt64) -> BigUint` | Aus einer vorzeichenlosen 64-Bit-Ganzzahl konstruieren |
| `BigUint.from_bytes_be` | `fn(bytes: &[Byte]) -> BigUint` | Big-Endian-Wire-Bytes dekodieren (entfernt führende Null-Bytes) |
| `BigUint.to_bytes_be` | `fn(&self, target_len: Int) -> Maybe<List<Byte>>` | Big-Endian mit Links-Null-Padding auf `target_len` kodieren; gibt `Maybe.None` zurück, wenn negativ oder zu klein für `bit_len()` |
| `BigUint.is_zero` | `fn(&self) -> Bool` | `true` genau dann, wenn `self` keine Limbs hat |
| `BigUint.bit_len` | `fn(&self) -> Int` | Position des höchsten gesetzten Bits (`0` für Null) |
| `BigUint.cmp` / `BigUint.equals` | `fn(&self, other: &BigUint) -> Int` / `-> Bool` | Dreiwege-Vergleich (`-1`, `0`, `+1`) und Wertgleichheit |
| `add` | `fn(a: &BigUint, b: &BigUint) -> BigUint` | Exakte vorzeichenlose Addition |
| `sub_checked` | `fn(a: &BigUint, b: &BigUint) -> Maybe<BigUint>` | Gibt `Maybe.None` bei Unterlauf (`a < b`) zurück |
| `mul` | `fn(a: &BigUint, b: &BigUint) -> BigUint` | Schulbuch-Limb-Multiplikation in `O(n · m)` |
| `rem` | `fn(a: &BigUint, m: &BigUint) -> BigUint` | Normierte schriftliche Division zur Basis `2^32` (Algorithmus D); gibt `BigUint.zero()` zurück, wenn `m.is_zero()` |
| `shl` | `fn(a: &BigUint, n: Int) -> BigUint` | Logische Linksverschiebung um `n` Bits |
| `modexp` | `fn(base: &BigUint, exp: &BigUint, modulus: &BigUint) -> BigUint` | Binäre Square-and-Multiply-Exponentiation von rechts nach links mit Reduktion modulo `modulus` in jedem Schritt |

```verum
mount core.math.big_uint.{BigUint, modexp};

fn rsa_public_step() {
    let base = BigUint.from_u64(42_u64);
    let exp = BigUint.from_u64(17_u64);
    let modulus = BigUint.from_u64(3233_u64);
    let cipher = modexp(&base, &exp, &modulus);
    assert(cipher.equals(&BigUint.from_u64(2557_u64)));
}
```

:::caution{title="Nicht zeitkonstant"}
`core.math.big_uint` führt Schulbuch-Multiplikation mit variabler Laufzeit
und verzweigungsabhängige modulare Exponentiation durch. Das Modul eignet sich
für die Public-Key-Verifikation und öffentliche Exponenten, nicht jedoch für
das Signieren mit geheimen Schlüsseln oder das Entschlüsseln über sensible
Exponenten.
:::

### `math.libm` {#math-libm}

Skalare Mathematikbibliothek in reinem Verum (`sin`, `cos`, `exp`, `log`, `pow` usw.),
implementiert auf Basis der obigen Bit-Level-Primitive ohne Abhängigkeit von einer
C-Bibliothek. `core.math.libm.atan` und `atan2` verwenden nahe `|x| = 1`
eine kurze Polynomreihe; bevorzugen Sie `core.math.elementary` für
bereichsreduziertes `atan`/`atan2` oder `core.math.ieee754_deterministic` für
korrekt gerundete Ergebnisse.

---

## Ebene 1 — Skalare Mathematik {#layer-1-scalar-math}

### Komplexe Multiplikation {#complex-multiplication}

`core.math.complex.Complex<T>` unterstützt `left * right`, wenn die Komponenten
`Copy` implementieren und Addition, Subtraktion und Multiplikation jeweils `T`
zurückgeben. Zum Beispiel ergibt `Complex<Int>.new(2, 3) * Complex<Int>.new(4, 5)`
gleich `Complex<Int>.new(-7, 22)`.

Für Komponenten, die `Clone` implementieren, leiht `left.product(&right)` beide
Operanden aus und multipliziert ihre geklonten Komponenten. Halten Sie die
Operanden am Leben, wenn der Komponententyp vom Empfänger eines Clones
ausleihen kann. `left.scale(&factor)` multipliziert beide Komponenten mit einem
ausgeliehenen Skalar vom Typ `T`.

:::note{title="Verhalten und Präzision der skalaren Mathematik"}

Die aufgezeichneten Kontrollen für `core.math.elementary` verwenden Eingaben
ungleich Null, um die ausgewählte Funktion von einem Standardwert-Ergebnis zu
unterscheiden:

```
sin(1)      0.8414709848078965      cos(1)     0.5403023058681397
exp(1)      2.71828182442294        log(e)     0.9999999998112601
sqrt(2)     1.4142135623730951      exp2(3)    8
log2(8)     2.9999999999999996      log10(1e3) 3
pow(2,0.5)  1.4142135623730951      hypot(3,4) 5
log1p(1)    0.6931471805599453      expm1(1)   1.7182818244229399
```

Jeder einzelne Wert ist die richtige Zahl. Die verbleibenden Abweichungen sind
gewöhnliche Präzision, kein falscher Aufrufempfänger: `exp`, `expm1` und `log`
landen bei etwa neun signifikanten Stellen, was der reinen Verum-Implementierung
dieses Stacks entspricht und nicht der libm der Plattform.

`atan` verwendet Bereichsreduktion, um seinen Wertebereich `(−π/2, π/2)` zu
wahren und die langsame Konvergenz einer kurzen Taylor-Reihe nahe `|x| = 1` zu
vermeiden. Aufgezeichnete Vergleiche ergeben:

```text
input   elementary atan       reference
-2.0    -1.1071487177940904    -1.1071487177940906
 0.999   0.7848979134744296     0.784897913314115
 1.0     0.785398163562613      0.7853981633974483
 1.001   0.785897913320462      0.7858979134807815
```

Der aufgezeichnete Maximalfehler über `[−40, 40]` beträgt `1.65e-10`; dies ist
eine begrenzte numerische Kontrolle, keine Garantie über alle
Gleitkommaeingaben. `atan2` verwendet dieselbe Implementierung.

**Drei `atan`-Implementierungen.** `core.math.elementary.atan` / `atan2` nutzt
Bereichsreduktion und erreicht eine Genauigkeit von etwa `1.65e-10`
(`atan(1.0) ≈ 0.7853981636`); `core.math.libm.atan` / `atan2` wertet nahe
`|x| = 1` eine kurze Taylor-Reihe aus (`atan(1.0) ≈ 0.7543`); und
`core.math.ieee754_deterministic.atan` / `atan2` nutzt adaptive
Festkomma-Einschließungen für korrekt gerundete Binary64-Ergebnisse
(`atan(1.0) = 0.7853981633974483`). Ein unqualifiziertes `mount core.math.*` löst
zu `core.math.elementary` auf; benennen Sie das Modul explizit, wenn strenge
Rundung entscheidend ist.

`core.math.elementary.asin` und `acos` nehmen Werte in `[−1, 1]` entgegen und
geben Radiant zurück. Bei `0.5` sind die Ergebnisse auf Gleitkommapräzision
genau π/6 und π/3. Nahe `1` berechnet `acos` den kleinen Winkel direkt. Für eine
Eingabe, deren Bereich unbekannt ist, geben `asin_safe` und `acos_safe` bei NaN
oder einem Wert außerhalb des Intervalls `None` zurück.
:::

### `math.constants` {#math-constants}

Grundlegende Binary64-/Binary32-Konstanten und Verfeinerungstyp-Aliase für
mathematische Domänen:

| Symbol | Definition / Wert | Domäne oder Rolle |
| --- | --- | --- |
| `PI`, `TAU`, `E`, `PHI` | `Float`-Konstanten | Kreiszahl-, Exponential- und Goldener-Schnitt-Konstanten (plus `SQRT2`, `SQRT3`, `SQRT5`, `FRAC_1_SQRT2`, `FRAC_1_SQRT_PI`, `FRAC_2_SQRT_PI`, `LN2`, `LN10`, `LOG2_E`, `LOG10_E`, `LOG2_10`, `LOG10_2`, `FRAC_PI_2`..`FRAC_PI_8`, `FRAC_1_PI`, `FRAC_2_PI`) |
| `EPSILON`, `INFINITY`, `NEG_INFINITY`, `NAN`, `MAX_FLOAT`, `MIN_POSITIVE`, `MIN_SUBNORMAL` | IEEE-754-`Float`-Konstanten | Binary64-Sonderwerte und -Grenzen (plus `EPSILON_F32`, `MAX_F32`, `MIN_POSITIVE_F32` für `Float32`) |
| `NonNegative` | `type NonNegative is Float{>= 0.0};` | `[0, ∞)` |
| `Positive` | `type Positive is Float{> 0.0};` | `(0, ∞)` |
| `UnitInterval` | `type UnitInterval is Float{it >= 0.0 && it <= 1.0};` | `[0, 1]` |
| `MathProbability` / `Probability` | `type MathProbability is Float{it > 0.0 && it < 1.0};` | Offenes Intervall `(0, 1)` (`Probability` ist ein Alias für `MathProbability`) |
| `ClosedProbability` | `type ClosedProbability is Float{it >= 0.0 && it <= 1.0};` | Abgeschlossenes Intervall `[0, 1]` |
| `Angle` | `type Angle is Float{it >= -PI && it < PI};` | Hauptwinkel `[-π, π)` im Bogenmaß |
| `PositiveAngle` | `type PositiveAngle is Float{it >= 0.0 && it < TAU};` | Nichtnegativer Winkel `[0, 2π)` im Bogenmaß |
| `Correlation` | `type Correlation is Float{it >= -1.0 && it <= 1.0};` | Korrelationskoeffizient `[-1, 1]` |
| `NatInt`, `PosInt`, `Dim` | `Int{>= 0}`, `Int{> 0}`, `USize{> 0}` | Nichtnegative Ganzzahl, positive Ganzzahl und positive Matrixdimension |

### `math.elementary` {#math-elementary}

```verum
// Trigonometrie
sin(x) / cos(x) / tan(x)               asin(x) / acos(x) / atan(x) / atan2(y, x)
sincos(x) -> (Float, Float)

// Exponentialfunktionen & Logarithmen
exp(x) / exp2(x) / expm1(x)            log(x) / log2(x) / log10(x) / log1p(x)

// Potenzen & Wurzeln
pow(x, y) / powi(x, n: Int)            sqrt(x) / cbrt(x) / hypot(x, y)

// Rundung
floor / ceil / round / rint / trunc / fract

// Min/Max/Clamp
min(a, b) / max(a, b) / clamp(x, lo, hi)
abs(x) / signum(x)

// Kombinierte Operationen (Fused Operations)
fma(a, b, c)                            // (a*b + c) mit einmaliger Rundung
lerp(a, b, t)                            // lineare Interpolation
inverse_lerp(a, b, x) -> Float           // wo x in [a, b] liegt
remap(x, lo1, hi1, lo2, hi2) -> Float    // x von [lo1, hi1] auf [lo2, hi2] abbilden
smoothstep(edge0, edge1, x) / smootherstep(edge0, edge1, x)

// Sichere Varianten — geben Maybe<T> zurück
sqrt_safe(x) / log_safe(x) / asin_safe(x) / acos_safe(x)
```

### `math.hyperbolic` {#math-hyperbolic}

```verum
sinh / cosh / tanh                     asinh / acosh / atanh
```

Hyperbolische und inverse hyperbolische Funktionen in reinem Verum auf Basis von
`core.math.elementary` (`exp`, `log`, `sqrt`).

### `math.special` {#math-special}

```verum
gamma(x) / lgamma(x) / digamma(x)
beta(x, y) / lbeta(x, y)
erf(x) / erfc(x) / erfinv(x)
```

Spezielle Funktionen in reinem Verum (Lanczos-/Stirling-Approximationen und
Reihenentwicklungen) auf Basis von `core.math.elementary`.

---

## Ebene 2 — Lineare Algebra {#layer-2-linear-algebra}

### `math.linalg` {#math-linalg}

`Matrix.from_data(data, rows, cols)` nimmt eine zeilenweise (row-major) Liste
entgegen. Beide Dimensionen müssen nichtnegativ sein, ihr Produkt muss in `Int`
passen und die Liste muss genau so viele Elemente enthalten. Eine leere Liste
kann eine Matrix mit null Zeilen oder null Spalten darstellen. `get(row, col)`
und `set(row, col, value)` verlangen, dass beide Koordinaten innerhalb ihrer
jeweiligen Achse liegen. Eine Koordinate außerhalb der Grenzen löst eine Panic
aus.

`transpose()` vertauscht die Zeilen- und Spaltenanzahl, auch wenn eine davon
null ist. `matmul()` auf einer `m`-mal-`k`-Matrix und einer `k`-mal-`n`-Matrix
gibt eine `m`-mal-`n`-Matrix in zeilenweiser Reihenfolge zurück. Wenn `k` null
ist, ist jeder Ausgabeeintrag das additive Identitätselement. `matvec()` folgt
derselben Regel für jede Ausgabezeile.

`Vector.get(i)` und `Matrix.get(row, col)` geben das Element per Wert zurück.
Beide lösen bei einem Index außerhalb der Grenzen eine Panic aus. Ihr
`@noescape &self`-Empfänger beschränkt die geteilte Ausleihe des Containers auf
den Aufruf. Alle im zurückgegebenen Element gespeicherten Referenzen behalten
ihre ursprünglichen Lebensdauern.

`Vector.get_ref(i)` und `Matrix.get_ref(row, col)` geben eine geteilte Referenz
auf das gespeicherte Element zurück. Beide prüfen jeden Index, einschließlich
seiner unteren Grenze. Verwenden Sie diese Zugriffsmethoden, um ein affines
Element über seinen Eigentümer zu inspizieren. Für ein kopierbares Element gibt
`Vector.get_or(i, default)` das Element zurück, wenn der Index innerhalb der
Grenzen liegt, und andernfalls den übergebenen Wert.

`clone()` auf beiden Containern erfordert `T: Clone` und ruft die
Clone-Implementierung des Elements auf. `Vector.swap(&mut other)` tauscht die
zugrunde liegenden Listen gleich langer Vektoren aus. `Matrix.swap_rows(i, j)`
tauscht die beiden Zeilen direkt an Ort und Stelle (in place). Beide
Tauschoperationen unterstützen auch Elemente ohne Clone-Implementierung.

`gemv` akzeptiert `Transpose.NoTrans`, `Transpose.Trans` und `Transpose.ConjTrans`.
Bei einer Matrix mit `m` Zeilen und `n` Spalten liest eine transponierte
Multiplikation `m` Eingabeelemente und aktualisiert `n` Ausgabeelemente. Eine
Formabweichung (Shape Mismatch) löst eine Panic aus.

`gemm` berechnet `C = α op(A) op(B) + β C`. Die beiden Transpositionsflags
wählen unabhängig die ursprüngliche Matrix, ihre Transponierte oder ihre
komplex konjugierte Transponierte aus. Die inneren Dimensionen müssen
übereinstimmen, und `C` muss die resultierende Zeilen- und Spaltenanzahl haben.
Bei einer leeren inneren Dimension skaliert die Operation `C` mit `β`.

`trsm` überschreibt `B` mit der Lösung von `op(A) X = α B` auf der linken Seite
oder `X op(A) = α B` auf der rechten Seite. Das Dreiecksflag beschreibt die
gespeicherte quadratische Matrix `A` vor der Transposition. `DiagonalType.Unit`
behandelt ihre Diagonale als Einsen.

`syrk` aktualisiert das ausgewählte Dreieck einer quadratischen Ausgabe mit
`α A Aᵀ + β C` oder `α Aᵀ A + β C`. Das gegenüberliegende Dreieck behält seine
ursprünglichen Einträge. Dieses symmetrische Produkt verwendet selbst dann die
gewöhnliche Transposition, wenn der Aufrufer `Transpose.ConjTrans` übergibt.

```verum
let a = Matrix.from_data([1.0, 2.0, 3.0, 4.0], 2, 2);
let mut c = Matrix.from_data([1.0, 2.0, 77.0, 4.0], 2, 2);
syrk(TriangularType.Upper, Transpose.NoTrans, 1.0, &a, 2.0, &mut c);
assert(c.get(0, 0) == 7.0 && c.get(0, 1) == 15.0);
assert(c.get(1, 0) == 77.0 && c.get(1, 1) == 33.0);
```

`Vector<T>` und `Matrix<T>` haben Laufzeitdimensionen. `StaticVector<T, N>`
und `StaticMatrix<T, M, N>` tragen ihre positiven Dimensionen als `meta USize`-Parameter.
`StaticMatrix.from_rows` nimmt genau `M` Zeilen mit je `N` Elementen entgegen.
Der Aufruf von `into_rows()` verbraucht die Matrix und gibt die Zeilen in ihrer
ursprünglichen Reihenfolge zurück.
Der VBC-Interpreter unterstützt das Extrahieren dieser festen Zeilen. Die native
Kompilierung eines Programms, das sie extrahiert und indiziert, kann beim Beweis
des Speichers des zurückgegebenen Arrays über Kontrollflussgrenzen hinweg
anhalten.

```verum
let wide: StaticMatrix<Int, 2, 3> = StaticMatrix.from_rows([[1, 2, 3], [4, 5, 6]]);
let rows = wide.into_rows();
assert(rows[1][0] == 4);
```

```verum
// Stufe 1 (Vektoroperationen)
dot(a, b) -> T                          nrm2(a) -> R           asum(a) -> R
iamax(a) -> Int                          // Index des max |Element|
scal(alpha, a)                            axpy(alpha, x, y)      // y := αx + y
copy(src, dst)                            swap(a, b)
rotg(a, b) -> (r, z, c, s)               rot(x, y, c, s)

// Stufe 2 (Matrix-Vektor)
gemv(trans, alpha, A, x, beta, y)        // y := α op(A) x + β y
trsv(uplo, trans, diag, A, x)            // Dreieckslösung
ger(alpha, x, y, A)                       // A := α x yᵀ + A
syr(alpha, x, A)                           // symmetrischer Rang-1

// Stufe 3 (Matrix-Matrix)
gemm(trans_a, trans_b, alpha, A, B, beta, C)
trsm(side, uplo, trans_a, diag, alpha, A, B)
syrk(uplo, trans, alpha, A, beta, C)

// Zerlegungen
lu(A) -> LUDecomposition<T>
qr(A) -> QRDecomposition<T>
cholesky(A) -> Maybe<CholeskyDecomposition<T>>
svd(A) -> SVDDecomposition<T>

// Gleichungslöser
determinant(A) -> T
inverse(A) -> Maybe<Matrix<T>>
solve(A, b) -> Maybe<Vector<T>>           // Ax = b
```

`lu<T, R>(&a)` wählt in jeder Spalte ein Pivot-Element nach dem Betrag. `T` ist
der Elementtyp der Matrix und `R` ist der reelle Typ, den seine Norm zurückgibt.
Verwenden Sie `lu_solve` mit demselben quadratischen Faktor für aufeinanderfolgende
rechte Seiten. Eine exakte Null auf der Diagonale des oberen Faktors veranlasst
`lu_solve` zu einer Panic. `solve<T, R>` gibt `Maybe.None` für eine singuläre
quadratische Matrix zurück. `inverse<T, R>` löst für jede Spalte der Inversen mit
einer einzigen LU-Faktorisierung und gibt für eine singuläre Matrix ebenfalls
`Maybe.None` zurück.

```verum
let a = Matrix.from_data([0.0, 3.0, 2.0, 4.0], 2, 2);
let b = Vector.from_list([-3.0, 4.0]);
let factors = lu<Float, Float>(&a);
let x = lu_solve<Float>(&factors, &b);
assert(x.get(0) == 4.0 && x.get(1) == -1.0);
```

`cholesky(&a)` faktorisiert eine symmetrische positiv definite quadratische
Matrix anhand ihres unteren Dreiecks. Ein nichtpositives Pivot-Element gibt
`Maybe.None` zurück. Übergeben Sie den Faktor an `cholesky_solve`, um ein
weiteres System mit derselben Matrix zu lösen.

Für eine reelle Matrix mit mindestens so vielen Zeilen wie Spalten verwendet
`qr_solve` deren Householder-QR-Faktorisierung zur Lösung nach kleinsten
Quadraten. Bei vollem Spaltenrang steht das Residuum orthogonal zu den Spalten der
Eingabe. Wenn ein Diagonaleintrag des Dreiecksfaktors einen Betrag kleiner oder
gleich dem Maschinen-Epsilon hat, setzt `qr_solve` diese Lösungskomponente auf
null.

Für eine endliche reelle Matrix mit `m` Zeilen und `n` Spalten gibt
`svd(&a).into_factors()` `(u, values, vt)` zurück. Mit `k = min(m, n)` hat `u`
`k` orthonormale Spalten, `values` enthält `k` nichtnegative Singulärwerte in
absteigender Reihenfolge und `vt` ist der vollständige `n`-mal-`n` transponierte
rechte Faktor. Die Multiplikation von `u`, der Diagonalen von `values` und den
ersten `k` Zeilen von `vt` rekonstruiert `a`.

```verum
let a = Matrix.from_data([1.0, 2.0, 2.0, 1.0], 2, 2);
let (_, values, _) = svd<Float>(&a).into_factors();
assert((values.get(0) - 3.0).abs() < 1e-12);
assert((values.get(1) - 1.0).abs() < 1e-12);
assert((cond<Float>(&a) - 3.0).abs() < 1e-12);
```

`try_cond(&a)` gibt `Maybe.Some` des Verhältnisses vom größten zum kleinsten
Singulärwert zurück. Ein leeres Spektrum oder ein kleinster Singulärwert von Null
ergibt `Maybe.None`. `cond(&a)` löst bei einem leeren Spektrum eine Panic aus.
Bei einer singulären Matrix teilt es eins durch null im Skalartyp. `Float` und
`Float32` geben positive Unendlichkeit zurück. `rank(&a, tol)` zählt
Singulärwerte strikt oberhalb der nichtnegativen absoluten Toleranz. Die Spalten
von `null_space(&a, tol)` bilden eine Orthonormalbasis für den entsprechenden
rechten Kern (Nullraum).

Für eine endliche symmetrische quadratische Matrix gibt `eigh(&a).into_eigenpairs()`
die Eigenwerte in absteigender Reihenfolge und eine Matrix zurück, deren Spalten
die zugehörigen Eigenvektoren sind. Eine asymmetrische Eingabe löst eine
Assertion aus. `into_eigenvalues()` verbraucht dieselbe Zerlegung und gibt nur
deren Eigenwerte als `List<T>` zurück.

Für eine endliche reelle quadratische Matrix gibt `schur(&a).into_factors()`
`(t, z)` zurück. Die orthogonalen Spalten von `z` erfüllen `a z = z t`. Die
Diagonale von `t` enthält reelle 1×1-Blöcke und 2×2-Blöcke für konjugierte Paare.
`eig(&a).into_parts()` gibt parallele Vektoren aus Real- und Imaginärteilen in
Blockreihenfolge zurück. Jedes konjugierte Paar führt seinen positiven
Imaginärteil zuerst auf. Die Schur-Iteration löst eine Panic aus, wenn sie ihr
Iterationslimit erreicht.

```verum
let a = Matrix.from_data([0.0, -2.0, 2.0, 0.0], 2, 2);
let (real, imaginary) = eig<Float>(&a).into_parts();
assert(real.get(0) == 0.0 && real.get(1) == 0.0);
assert(imaginary.get(0) == 2.0 && imaginary.get(1) == -2.0);
```

`power_iteration(&a, max_iter, tol)` beginnt mit dem normierten Einsenvektor. Es
stoppt, wenn die euklidische Norm von `a v − λ v` höchstens `tol` beträgt oder
das Iterationsbudget erschöpft ist. `inverse_iteration(&a, sigma, max_iter, tol)`
verwendet die Faktorisierung von `a − sigma I` wieder. Aufeinanderfolgende
Einheitsvektoren, die sich nur im Vorzeichen unterscheiden, repräsentieren
dieselbe Richtung. Eine singuläre verschobene Lösung löst eine Panic aus.

---

## Ebene 3 — Numerische Analysis & Zufallszahlen {#layer-3-numerical-analysis-random}

### `math.calculus` {#math-calculus}

```verum
// Differentiation
diff_forward(f, x, h) -> Float               // O(h)
diff_backward(f, x, h) -> Float              // O(h)
diff_central(f, x, h) -> Float               // O(h²)
diff2_central(f, x, h) -> Float              // zweite Ableitung, O(h²)
diff_central_5pt(f, x, h) -> Float           // 5-Punkt-Stencil, O(h⁴)
optimal_h(x) -> Float                        // cbrt(EPSILON) * max(|x|, 1.0)
derivative(f, x) -> Float                    // zentrale Differenz mit optimal_h
richardson(f, x, h, order: USize) -> Float   // Ordnung in 1..=10
gradient(f, &x, h) -> Vector<Float>
jacobian(f, &x, h) -> Matrix<Float>
hessian(f, &x, h) -> Matrix<Float>

// Integration
trapezoid(f, a, b, n: USize) -> Float
simpson(f, a, b, n: USize) -> Float          // erfordert positives gerades n
simpson38(f, a, b, n: USize) -> Float        // erfordert positives n teilbar durch 3
romberg(f, a, b, max_iter: USize, tol: Float) -> Float
gauss_legendre(f, a, b, n: USize) -> Float   // 2-, 3- oder 5-Punkt (Standard 5)
adaptive_simpson(f, a, b, tol: Float, max_depth: USize) -> Float

// DGL-Löser — System dy/dt = f(t, y)
type ODESystem is fn(Float, &Vector<Float>) -> Vector<Float>;
type ODESolution is List<(Float, Vector<Float>)>;

euler(f: ODESystem, y0: &Vector<Float>, t0: Float, tf: Float, h: Float) -> ODESolution
heun(f: ODESystem, y0: &Vector<Float>, t0: Float, tf: Float, h: Float) -> ODESolution
midpoint(f: ODESystem, y0: &Vector<Float>, t0: Float, tf: Float, h: Float) -> ODESolution
rk4(f: ODESystem, y0: &Vector<Float>, t0: Float, tf: Float, h: Float) -> ODESolution
rk45(f: ODESystem, y0: &Vector<Float>, t0: Float, tf: Float, tol: Float) -> ODESolution

// Nullstellensuche
type RootResult is
    | Found(Float)
    | NoConvergence(Float);                  // trägt die letzte Näherung

bisection(f, a, b, tol, max_iter: USize) -> RootResult
newton_raphson(f, df, x0, tol, max_iter: USize) -> RootResult   // explizite Ableitung df
newton(f, x0, tol, max_iter: USize) -> RootResult               // ableitungsfrei (zentrale Differenz)
secant(f, x0, x1, tol, max_iter: USize) -> RootResult
brent(f, a, b, tol, max_iter: USize) -> RootResult

// Optimierung
type OptimResult is {
    x:          Vector<Float>,
    f_val:      Float,
    converged:  Bool,
    iterations: USize,
};

gradient_descent(f, grad_f, x0, alpha, tol, max_iter: USize) -> OptimResult
gradient_descent_bt(f, grad_f, x0, tol, max_iter: USize) -> OptimResult
newton_optimize(f, grad_f, hess_f, x0, tol, max_iter: USize) -> OptimResult
bfgs(f, grad_f, x0, tol, max_iter: USize) -> OptimResult
```

Beachten Sie den Unterschied zwischen `newton` und `newton_raphson`: `newton` ist
ableitungsfrei und approximiert `f'(x)` über zentrale Differenzen mit
`optimal_h(x)`, während `newton_raphson` eine analytische Ableitung `df`
entgegennimmt. Jeder Nullstellensucher gibt `RootResult` (`Found(x)` oder
`NoConvergence(last)`) zurück, und jeder Optimierer gibt `OptimResult` zurück
(mit dem Endpunkt `x`, dem Zielfunktionswert `f_val`, dem Konvergenz-Flag
`converged` und `iterations`).

### Zufallsstichproben (`core.random.deterministic`) {#mathrandom}

Deterministische Pseudozufallsgeneratoren sowie Skalar- und Listenverteilungen
liegen in `core.random.deterministic` (Ring 1.5). Vektorwertige Sampler, die
`core.math.linalg.Vector<Float>` zurückgeben oder ausleihen, liegen separat in
`core.math.random_vec` (Ring 3, unten dokumentiert).

```verum
type RandomKey is { high: UInt64, low: UInt64 };

// ROHE GENERATOREN — ein Bitstrom, sonst nichts.
type XorShift128 is { ... };          type PCG is { ... };
XorShift128.new(seed: UInt64) -> XorShift128
PCG.new(seed: UInt64, stream: UInt64) -> PCG   // zwei Wörter: Seed und Stream

gen.next_u64() -> UInt64      gen.next_bounded(bound) -> UInt64
gen.next_f64() -> Float       gen.next_f32() -> Float32
gen.next_bool() -> Bool

// SAMPLING — `Rng` ist ein RECORD, der einen Key hält und die
// zustandsbehafteten Verteilungsmethoden besitzt. Die rohen Generatoren oben haben diese NICHT.
type Rng is { key: RandomKey };
Rng.new(seed: UInt64) -> Rng            Rng.from_key(key) -> Rng

rng.uniform_01() -> Float                // [0.0, 1.0)
rng.uniform(low, high) -> Float
rng.normal_01() -> Float
rng.normal(mean, std) -> Float
rng.exponential(rate) -> Float
rng.bernoulli(p) -> Bool
rng.uniform_int(bound) -> UInt64
rng.next_key() -> RandomKey
rng.permutation(n) -> List<USize>
rng.shuffle(&mut xs)
```

```verum
mount core.random.deterministic.{Rng};
mount core.collections.{List};

fn main() {
    let mut r = Rng.new(7);
    let a = r.uniform_01();
    let b = r.uniform_01();
    print(f"advances={a != b} in_range={a >= 0.0 && a < 1.0}");

    let mut xs: List<Int> = List.from([1, 2, 3, 4, 5, 6, 7, 8]);
    r.shuffle(&mut xs);
    let mut sum = 0;
    for i in 0..8 { sum = sum + xs[i]; }
    print(f"shuffle len={xs.len()} sum={sum}");
}
```

```text
advances=true in_range=true
shuffle len=8 sum=36
```

:::note{title="Schlüsselbasierte Skalar- und Listen-Sampler in core.random.deterministic"}
`Rng` ist ein zustandsbehafteter Wrapper um `RandomKey` (`{ high: UInt64, low: UInt64 }`),
während rohe Generatoren wie `XorShift128` und `PCG` separate Typen sind.
Zustandslose, einen Schlüssel entgegennehmende freie Funktionen in
`core.random.deterministic` umfassen `uniform_01`, `uniform`, `uniform_int`,
`uniform_int_range`, `normal_01`, `normal`, `truncated_normal`, `exponential`,
`bernoulli`, `bernoulli_vec` (gibt `List<Bool>` zurück), `geometric`, `poisson`,
`gamma_sample`, `beta_sample`, `chi_squared`, `student_t`, `cauchy`,
`permutation`, `shuffle_vec`, `choice`, `choice_with_replacement` und
`choice_without_replacement`.

`Vector<Float>`-Sampler — einschließlich `categorical`, `categorical_logits`,
`multinomial` und `*_vec`-Vektorgeneratoren — liegen in
`core.math.random_vec`, nicht in `core.random.deterministic`.
:::

### Vektor-Sampler (`core.math.random_vec`, Ring 3) {#vector-samplers-core-math-randomvec-ring-3}

`core.math.random_vec` verbindet `core.random.deterministic.RandomKey`
(Ring 1.5) mit `core.math.linalg.Vector<Float>` (Ring 2) und liegt daher in
**Ring 3 (`runtime`)**, um strikte abwärts gerichtete Ring-Abhängigkeiten zu
wahren. Jede Funktion teilt den übergebenen `RandomKey` über `key.split_n(...)`
in unabhängige Element-Unterschlüssel auf.

| Funktion | Signatur | Semantik |
| --- | --- | --- |
| `uniform_vec` | `fn(key: RandomKey, n: USize) -> Vector<Float>` | Zieht `n` unabhängige Werte in `[0.0, 1.0)` |
| `uniform_range_vec` | `fn(key: RandomKey, n: USize, low: Float, high: Float) -> Vector<Float>` | Zieht `n` unabhängige Werte in `[low, high)` |
| `normal_vec` | `fn(key: RandomKey, n: USize) -> Vector<Float>` | Zieht `n` standardnormalverteilte Werte `N(0, 1)` |
| `normal_vec_params` | `fn(key: RandomKey, n: USize, mean: Float, std: Float) -> Vector<Float>` | Zieht `n` normalverteilte Werte `N(mean, std²)` |
| `exponential_vec` | `fn(key: RandomKey, n: USize, rate: Float) -> Vector<Float>` | Zieht `n` exponentialverteilte Werte mit Rate `rate` |
| `categorical` | `fn(key: RandomKey, probs: &Vector<Float>) -> USize` | Zieht einen Kategorieindex in `0..probs.len()` aus normierten Wahrscheinlichkeiten |
| `categorical_logits` | `fn(key: RandomKey, logits: &Vector<Float>) -> USize` | Numerisch stabiles Gumbel-Max-Sampling aus unnormierten Log-Wahrscheinlichkeiten |
| `multinomial` | `fn(key: RandomKey, probs: &Vector<Float>, n: USize) -> Vector<Float>` | Zieht `n` unabhängige kategoriale Stichproben und gibt Häufigkeiten je Kategorie zurück |

---

## Ebene 4 — Tensorsystem {#layer-4-tensor-system}

Ein `DynTensor<T>` besitzt einen Elementtyp und eine Form (Shape), die zur
Laufzeit bestimmt werden. `Tensor<T>` und `RuntimeShapedTensor<T>` sind Aliase
für denselben Typ. Ein `DynTensor<USize>` kann Indizes aufnehmen, und ein
`DynTensor<Bool>` kann die von einem elementweisen Vergleich erzeugten Prädikate
aufnehmen. Übergeben Sie diese Maske an `where_tensor(&mask, &x, &y)`, um an
jeder wahren Position ein Element aus `x` und an jeder falschen Position eines
aus `y` auszuwählen. Alle drei Tensoren müssen dieselbe Form und dasselbe Gerät
haben. Das Ergebnis behält die Form und den Elementtyp von `x`. Auf der CPU
schließt `ge(&scores, &zero)` Punktzahlen gleich null ein. Für die Punktzahlen
`[-1, 3, 0, -2]` wählt die Maske den zweiten und dritten Wert aus `x` sowie den
ersten und vierten aus `y`. Jeder Operand verwendet seine eigenen Strides.

Formabfragen nutzen für jeden Elementtyp dieselbe Schnittstelle. `rank()` und
`ndim()` liefern die Anzahl der Achsen. `dim(axis)` liest die Länge einer Achse
und erfordert `axis < rank()`. Arithmetische Funktionen deklarieren ihre eigenen
Anforderungen. Beispielsweise erfordert `tensor_sqrt` ein `RealField`-Element.

```verum
mount core.math.tensor.{DynTensor, Tensor, RuntimeShapedTensor, tensor_sqrt};
mount core.math.algebra.RealField;

fn index_rank(indices: &DynTensor<USize>) -> USize { indices.rank() }
fn mask_rank(mask: &Tensor<Bool>) -> USize { mask.ndim() }
fn first_dimension<T>(values: &RuntimeShapedTensor<T>) -> USize { values.dim(0) }
fn numeric_root<T: RealField>(values: &DynTensor<T>) -> DynTensor<T> { tensor_sqrt(values) }
```

Der Compiler akzeptiert eine Rangabfrage auf einem Indextensor. Die Anwendung
von `tensor_sqrt` auf diesen Tensor erzeugt einen Schrankenfehler (Bound Error)
am Aufruf. Dieselbe Unterscheidung gilt für Funktionen, die über den Elementtyp
generisch sind.

`core.math.tensor.Device.from_device_id(id)` konvertiert eine
Registry-Kennung in `Maybe<Device>`. Die CPU-Kennung liefert
`Maybe.Some(Device.CPU)`. Eine indizierte GPU behält ihren Index. Eine
TPU-Kennung liefert `Maybe.None`. `Device.current()` liest diese Platzierung aus
dem bereitgestellten `ComputeDevice`. Zwei CPU-Platzierungen sind im Vergleich
gleich. Zwei GPU-Platzierungen sind gleich, wenn ihre Geräteindizes
übereinstimmen. Eine CPU-Platzierung und eine GPU-Platzierung sind ungleich.
`core.math.simple.device()` liest die Standardplatzierung der Registry. Beide
melden eine nicht unterstützte Platzierung, wenn die gewählte Kennung nicht
dargestellt werden kann.

Die `core.math.simple`-Konstruktoren `zeros`, `ones`, `full`, `arange`,
`linspace`, `eye` und `tensor` erfordern das `ComputeDevice` des Aufrufers.
`layer_norm(shape)` nutzt denselben Kontext, um Skalierungs- und Bias-Tensoren
zu erzeugen. `rms_norm(width)` nutzt ihn zum Erzeugen des Skalierungstensors.
Die Sampling-Funktionen `rand` und `randn` sowie die Schicht-Konstruktoren
`linear` und `linear_no_bias` erfordern sowohl `Random` als auch `ComputeDevice`.
Ein Aufrufer kann diese Kontexte in seiner Signatur deklarieren oder sie vor
dem Aufruf bereitstellen. Beispielsweise bestehen die folgenden Deklarationen
die Typprüfung.

```verum
mount core.context.random.Random;
mount core.math.gpu.ComputeDevice;
mount core.math.simple.{SimpleTensor, full, randn};

fn constant(shape: &[USize]) -> SimpleTensor using [ComputeDevice] { full(shape, 4.5) }
fn normal(shape: &[USize]) -> SimpleTensor using [Random, ComputeDevice] { randn(shape) }
```

`core.math.simple.reshape` akzeptiert vorzeichenbehaftete Achsenlängen. Ein
einzelnes `-1` fordert die eindeutige Länge an, welche die Elementanzahl der
Eingabe bewahrt. Bei 24 Elementen wird `[2, -1, 3]` zu `[2, 4, 3]` aufgelöst.
Eine leere Form beschreibt einen einzelnen Skalar. Bei einem leeren Tensor wird
`[3, -1]` zu `[3, 0]` aufgelöst, während `[0, -1]` die abgeleitete Achse
mehrdeutig lässt. Die Formberechnung weist mehrere abgeleitete Achsen, weitere
negative Längen, ein `USize` überschreitendes Produkt sowie eine Änderung der
Elementanzahl zurück.

Befüllte Tensoren verwenden den vom `ComputeDevice` des Aufrufers ausgewählten
CPU-Speicher. `full<Float>` speichert 64-Bit-Werte und `full<Float32>` speichert
32-Bit-Werte. `zeros_like`, `ones_like` und `full_like` allokieren auf dem
Gerät des Eingabetensors mit dessen Form. Eine leere Form enthält einen Skalar.
Eine Achse mit Länge Null macht den Tensor leer und bewahrt die anderen
Achsenlängen. Der CPU-Speicher unterstützt bis zu acht Achsen. Eine Anfrage zum
Befüllen auf einer GPU schlägt vor der Allokation fehl.

```verum
mount core.math.gpu.ComputeDevice;
mount core.math.tensor.{DynTensor, full};

fn make_sheet() -> DynTensor<Float> using [ComputeDevice] {
    let mut t = full<Float>(&[2, 3], 7.25);
    t.set(&[1, 2], -3.5);
    t
}
```

Mit einem CPU-Provider liest `make_sheet().get(&[1, 2])` den Wert `-3.5`, und
die übrigen fünf Koordinaten behalten `7.25`. Die CPU-Fabriken `eye`, `arange`
und `linspace` legen die Form und den Elementtyp ihres berechneten Speichers
offen. Beispielsweise hat `eye(2)` die Form `[2, 2]` mit Einsen auf der Diagonale.

`core.math.tensor.mm` multipliziert zwei Tensoren vom Rang zwei. Beispielsweise
ergibt `[[1, -2, 3], [4, 0, -1]]` mal `[[2, 1], [-1, 3], [0, 2]]` das Ergebnis
`[[4, 1], [8, 2]]`. `bmm` paart Matrizen in zwei Tensoren vom Rang drei mit
gleichen Batch-Größen. `matmul` führt ein Broadcasting führender
Batch-Dimensionen durch und kontrahiert die letzte Achse des linken Operanden
mit der Matrix-Zeilenachse des rechten Operanden. Singleton-Batch-Achsen können
unabhängig expandieren. Zwei Vektoren erzeugen ein skalares Skalarprodukt. Ein
Vektor gepaart mit einer Matrix erzeugt einen Vektor. Eine leere Kontraktion
erzeugt Nullen. Inkompatible Kontraktions- oder Batch-Dimensionen lösen einen
Fehler aus.

`TensorView<T>.as_strided(tensor_handle(&source), shape, strides, offset)` zählt die Elemente in der logischen Reihenfolge von `source`. Der Versatz `offset` bestimmt das erste Element der Ansicht. Bei der Form `[2, 2]`, den Schrittweiten `[3, -1]` und dem Versatz `2` wählt die Ansicht die Indizes `[[2, 1], [5, 4]]` aus. Sie hält den Speicher des Basistensors am Leben. `to_tensor()` materialisiert die ausgewählten Werte.

`core.math.advanced.tensor_with_buffer` leiht einen veränderbaren Slice aus, ohne Elemente zu kopieren. Bei der Form `[2, 2]` und den Schrittweiten `[3, 1]` belegen die Zeilen die Positionen `0, 1` und `3, 4`. Position `2` bleibt unverändert. Verwenden Sie für den nächsten Zugriff die von `write` zurückgegebene Sicht. Für die umgekehrte Zeilenfolge verwenden Sie `HostTensorView<Float>.at_offset` mit den Schrittweiten `[-3, 1]` und der Startposition `3`. Zum Schreiben müssen die Bereiche der Achsen disjunkt sein.

`core.math.internal.tensor_debug_info` liefert eine Momentaufnahme eines `DynTensor`. Die `id` bezeichnet das Ergebnis innerhalb der Laufzeitumgebung. `storage_size` gibt die für Nutzdaten reservierten Bytes an. Dieser Wert kann vom Produkt aus logischer Elementzahl und Größe des Elementtyps abweichen.

Für zwei Matrizen auf der CPU wählen Sie die Implementierung von `PrecisionMode` passend zum Elementtyp. Verwenden Sie `MatrixFloat32` für `Float32` und `MatrixFloat64` für `Float`. Beide Modi erhalten subnormale Werte und runden auf den nächsten Wert, bei gleichem Abstand auf den geraden. `core.math.advanced.matmul_precise` verwendet entlang jeder Achse eine Blockgröße von 32. `matmul_tiled` erwartet drei positive Blockgrößen und die CPU als `ComputeDevice`. Beide Funktionen lehnen die Modi `Float16`, `BFloat16` und `TensorFloat32` sowie jede vom Elementtyp abweichende Genauigkeit ab.

In `core.math.advanced` übernimmt `CpuStream.new(DeviceId.cpu(), initial, tasks)` einen Stapel von Aufgaben des Typs `CpuTask`. `record_event(&work, 2)` setzt eine Marke nach der zweiten Aufgabe, ohne eine Aufgabe auszuführen. Verwenden Sie den von `wait_event(work, &event)` zurückgegebenen Stream weiter. Der Aufruf führt die Aufgaben bis zur Marke aus und überspringt bereits erledigte Aufgaben. `stream_synchronize` führt die restlichen Aufgaben aus und gibt den Stream zurück. `with_stream` führt sie aus und übergibt den Endzustand an eine Rückruffunktion. Der Stream lehnt Ereignisse anderer Stapel ab und übermittelt keine Aufgaben an die GPU.

Verwenden Sie in `core.math.advanced` die neue `KernelRegistry<T>`, die `register_kernel` bei Erfolg zurückgibt. Das ursprüngliche Register bleibt unverändert. `core.math.internal.invoke_kernel_direct(&registry, &name, inputs)` sucht nach dem exakten Namen und leiht die Eingabetensoren aus. Zulässig sind CPU-Tensoren vom Typ `Float` oder `Float32`. Vor dem Aufruf der beiden registrierten Funktionen prüft das Register die SIMD-Unterstützung der Zielplattform und die Anzahl der Eingaben. Zuerst wird die erwartete Form berechnet. Weicht der Rang oder eine Achsenlänge des Ergebnisses ab, liefert der Aufruf `KernelError.ShapeMismatch`.

Bei einem Indextensor `indices: DynTensor<USize>` behält `indices.cast<Float32>()` die Form bei und rundet jede ganze Zahl direkt auf das Format binary32. Aus `16777217` wird zum Beispiel `16777216`. Für die exakte Indizierung benötigen Sie den ursprünglichen Tensor.

### Reduktionen und Klassifikation {#reductions-and-classification}

Im VBC reduzieren `core.math.simple.sum`, `mean`, `min` und `max` den gesamten
Tensor auf einen Skalar. `sum_dim` und `mean_dim` entfernen die ausgewählte
Achse und behalten die übrigen Achsen in ihrer Reihenfolge. Eine negative Achse
zählt vom Ende her. Für einen Tensor mit den Ganzzahlen von 0 bis 23 in der
Form `[2, 3, 4]` hat die Summe entlang Achse 1 die Form `[2, 4]`, und ihr
Element an `[1, 2]` ist 54. `core.math.tensor.sum_keepdim` behält diese Achse
mit Länge eins bei. Eine Achse außerhalb des Rangs des Tensors löst einen Fehler
aus. Auf dem nativen macOS-Backend kann eine Achsenreduktion auf der Form `[2, 3]`
einen Einelement-Tensor erzeugen, obwohl drei Spaltensummen erforderlich sind.

Im VBC normieren `core.math.tensor.softmax` und `log_softmax` jede Spur entlang
der ausgewählten Achse. Zeilen sind unabhängig, wenn die Achse `-1` ist. Für die
Logits `[[1000, 1001], [1000, 999]]` hat die erste Zeile die
Wahrscheinlichkeiten `[0.26894142, 0.73105858]`. Entlang Achse `0` hat die erste
Spalte die Wahrscheinlichkeiten `[0.5, 0.5]`. Beide Funktionen bewahren Form und
Elementtyp des Tensors. Natives Softmax normiert alle Elemente gemeinsam statt
pro Achse.

`core.math.tensor.one_hot<Float32>(labels, 3)` wandelt einen `DynTensor<USize>`
mit `[2, 0, 1]` im VBC in die drei Zeilen `[0, 0, 1]`, `[1, 0, 0]` und
`[0, 1, 0]` um. `one_hot<Float>` erzeugt Einträge in doppelter Präzision. Labels
müssen einen Tensor vom Rang eins bilden, die Klassenanzahl muss positiv sein,
und jedes Label muss kleiner als diese Anzahl sein. Ein leerer Label-Vektor
ergibt die Form `[0, classes]`. Die native One-Hot-Operation löst einen Fehler
aus.

`core.math.tensor.accuracy` zählt gleiche Elemente in Tensoren derselben Form.
`top_k_accuracy` akzeptiert Punktzahlen der Form `[rows, classes]` und einen
Klassenindex pro Zeile, der von `argmax_axis` stammen kann. Bei Gleichstand
rangiert der niedrigere Klassenindex zuerst. Klassenindizes müssen im gültigen
Bereich liegen, und `k` muss zwischen eins und der Anzahl der Klassen liegen.
Für vorzeichenbehaftete Punktzahlen und Labels verwenden `true_positives`,
`false_positives` und `false_negatives` Werte größer als null als positive
Klasse.

Im VBC mit einem CPU-Compute-Provider entnimmt `bernoulli<Float>(shape, p)` pro
Element eine gleichverteilte Ziehung vom aktiven `Random`-Provider. Eine
Ziehung unterhalb von `p` ergibt 1.0, eine Ziehung gleich oder oberhalb von `p`
ergibt 0.0. Der zulässige Bereich für `p` ist 0 bis einschließlich 1. Für Logits
der Form `[rows, classes]` zieht `categorical_sample<Float>(&logits)` einmal pro
Logit und gibt einen ganzzahligen Klassenindex für jede Zeile zurück.



---

## Ebene 5 — GPU {#layer-5-gpu}

`get_registry()` erkennt Geräte beim ersten Aufruf und gibt eine geteilte
Momentaufnahme (Snapshot) zurück. Die CPU belegt Index null.
`get_registry().get_device(DeviceId.cpu())` gibt deren Prozessorinformationen zurück, und
`select_device(DeviceSelector.ByIndex(i))` gibt `None` für einen Index
außerhalb der Registry zurück. Im Standard-Interpreter nutzen Allokationen und
Kopien auf `DeviceId.cpu()` Host-Speicher. Physische GPU-Aufzählung über diese
Registry ist für Metal, CUDA, ROCm und Vulkan nicht verfügbar.

| Operation | Ergebnis |
|---|---|
| `get_registry().device_count()` | Anzahl der registrierten Geräte einschließlich der CPU |
| `GPUBuffer.allocate(count, device)` | Eigener (owned) Speicher für `count` Elemente des deklarierten Puffertyps |
| `to_device(&values[..], device)` | Eigener Puffer mit den Elementen des Host-Slices |
| `to_host(&buffer)` | Eine neue `List<T>` in der ursprünglichen Elementreihenfolge |
| `buffer.free()` | Verbraucht den Puffer und gibt seine Allokation frei |
| `parallel_devices(&ids[..], &data[..], f)` | Wendet `f(device, &element)` in Gerätereihenfolge an und gibt die Ergebnisse in einer Liste zurück |

Übertragungen akzeptieren maschinengroße Ganzzahlen, 8-, 16-, 32- und
64-Bit-Ganzzahlen, `Float32` und `Float`. Sie prüfen Elementtyp und Byteanzahl
vor dem Kopieren. Ein leerer numerischer Slice ergibt einen leeren Puffer und
wird als leere Liste zurückgelesen. Die Geräteabbildung erfordert mindestens ein
Eingabeelement pro angefordertem Gerät.

```verum
let words: [UInt16; 3] = [17767, 256, 65531];
let buffer: GPUBuffer<UInt16> = to_device(&words[..], DeviceId.cpu());
let result = to_host(&buffer);
assert_eq(result[1], words[1]);
```

`unsafe { ptr.add(n) }` verschiebt einen `DevicePtr<T>` um `n` Elemente weiter.
Das ursprüngliche Handle behält seine Adresse. Ein Fortschreiten um drei Elemente
bewegt drei Bytes bei `UInt8` und sechs Bytes bei `UInt16`. Der Byte-Offset muss
in `ISize` passen. Das Ergebnis muss in derselben Allokation bleiben oder auf ein
Element hinter deren Ende zeigen. Nur ein Zeiger innerhalb der Grenzen darf
dereferenziert werden.

`MemorySpace` beschreibt die Platzierung, und `PinnedBuffer<T>` bezeichnet
einen gepinnten Host-Bereich. Die Kernel-API deklariert `launch(config, kernel, args)`
und `device_synchronize()`. Ihre Stream-, Event- und Graph-Typen sind
`GpuStream`, `GpuEvent` und `CudaGraph`.

Siehe [`simd.gpu`](/de/docs/stdlib/simd#gpu-simd-gpu) und
[`intrinsics → gpu`](/de/docs/stdlib/intrinsics#gpu) für geräteseitige
Intrinsiken.

---

## Ebene 6 — Automatische Differentiation {#layer-6-automatic-differentiation}

```verum
type DiffMode is ReverseMode | ForwardMode | MixedMode { threshold: Float };

DiffMode.auto(input_dim, output_dim) -> DiffMode
// Wählt ForwardMode, wenn output_dim > input_dim, sonst ReverseMode.

type Differentiable is protocol {
    type Tangent;     type Cotangent;
    fn zero_tangent(&self) -> Self.Tangent;
    fn add_tangent(a: Self.Tangent, b: Self.Tangent) -> Self.Tangent;
    fn scale_tangent(t: Self.Tangent, s: Float) -> Self.Tangent;
}

// Gradienten
grad(f) -> fn(input) -> Cotangent
value_and_grad(f) -> fn(input) -> (output, gradient)
grad_argnums(f, positions) -> fn(input) -> List<Cotangent>

// Vektor-Jacobi-Produkte
vjp(f, x) -> VJPResult<In, Out>
jvp(f, x, direction) -> JVPResult<Out>

// Höhere Ordnung
jacobian(f, &x) -> Matrix<Float>
hessian(f) -> fn(&Vector<Float>) -> Matrix<Float>
hvp(f, &x, &v) -> Vector<Float>             // Hesse-Vektor-Produkt
gnvp(f, &x, &v) -> Vector<Float>            // Gauss-Newton-Produkt

// Steuerung
stop_gradient(x) -> T
custom_vjp(primal, vjp_fn)
GradientScope.no_grad()
GradientScope.enable_grad()
GradientScope.inference_mode()

// Speicher
core.math.autodiff.checkpoint(f, x)         // aktives Gradienten-Tape markieren
recompute(values)
```

`ComputeGraph.new()` erzeugt einen leeren Graphen. `record_op` erfasst die Abhängigkeiten in der Reihenfolge der Operanden. Externe Eingaben erzeugen keine Kanten. Wenn Sie denselben berechneten Wert zweimal verwenden, entstehen zwei Kanten. Wenn Sie eine Ausgabe-ID erneut verwenden oder eine Eingabe als Ausgabe angeben, gibt `record_op` einen Fehler zurück. Der Graph bleibt dabei unverändert. Das Aufzeichnen allein berechnet noch keine Gradienten.

`core.math.autodiff.TensorTape` zeichnet CPU-Operationen explizit auf. Rufen Sie für jedes Blatt des Graphen `watch(&w)` auf. Verwenden Sie `apply` für `Add`, `Sub`, `Mul`, `Div`, `Neg` und die Summe aller Elemente mit `Sum`. Für eigene Operationen rufen Sie `register_vjp` und `apply_custom` auf demselben Tape auf. `backward(&loss)` erwartet einen aufgezeichneten Verlusttensor mit genau einem Element. `get_grad(&w)` liefert nur für Blätter, die zum Verlust beigetragen haben, einen Gradienten.

Für den Mittelwert über zwei Schritte rufen Sie `accumulated_backward(&first, 2, false)` auf, erfassen dieselben Gewichte erneut mit `watch`, zeichnen den zweiten Graphen auf und rufen `accumulated_backward(&second, 2, true)` auf. Der lokale Mittelwert ist erst nach dem letzten Schritt verfügbar. Für `w = 3` und die Verlustfunktionen `w²` und `4w` beträgt der Gradient `(6 + 4) / 2 = 5`. Erstellen Sie für den nächsten Batch ein neues Tape.

### Aufzeichnungsbereiche {#recording-scopes}

`GradientScope.no_grad()` setzt die Aufzeichnung auf dem aktuellen Tape aus.
`GradientScope.enable_grad()` kann die Aufzeichnung innerhalb eines
`no_grad`-Bereichs wieder aufnehmen. `GradientScope.inference_mode()` hält die
Aufzeichnung auch über verschachtelte Aufrufe von `enable_grad` hinweg
ausgesetzt. Das Verwerfen des Guards stellt den umschließenden Modus wieder her.
Eine geprüfte Ausnahme stellt den Modus wieder her, der beim Eintritt in den
`try`-Ausdruck des Wiederherstellungsblocks aktiv war.

Die Aufzeichnung folgt der laufenden Berechnung und benötigt keinen Anbieter für `AutodiffContext`. `with_no_grad(f)` und
`with_inference(f)` halten den entsprechenden Guard, während `f` läuft. Das
Starten einer Ableitung bei ausgesetzter Aufzeichnung meldet einen Fehler. Eine
skalare Berechnung, die bei ausgesetzter Aufzeichnung durchgeführt wird, trägt
weiterhin ihren Wert zum Ergebnis und null zu ihrer Ableitung bei.

### Checkpoint-Positionen {#checkpoint-positions}

`core.math.autodiff.compute_checkpoint_schedule(layer_count, budget)` gibt
Schichtpositionen in aufsteigender Reihenfolge zurück. Eine leere Sequenz hat
keine Positionen. Bei einer nichtleeren Sequenz steht Position null für die
anfängliche Eingabe. Das Budget begrenzt, wie viele zusätzliche Positionen der
Plan behält. Neun Schichten mit einem zusätzlichen Slot ergeben `[0, 5]`. Mit
acht Slots ergibt die Quadratwurzel-Aufteilung `[0, 3, 6]`.

### Tensor-Checkpoints {#tensor-checkpoints}

Im Bytecode-Interpreter führt `core.math.advanced.checkpoint(segment, inputs)`
ein Tensor-Segment einmal aus. Sein `GradientCheckpoint` besitzt das Segment
und seine Eingabetensoren. Rufen Sie `value()` für das Vorwärtsergebnis und
`pullback(seed)` für eine Liste von Eingabegradienten in Eingabereihenfolge auf.
Jeder Pullback berechnet das Segment neu. Implementieren Sie `CheckpointSegment.forward`
so, dass das Replay aus den gespeicherten Eingaben dasselbe Ergebnis liefert.
Sein `pullback` erhält diese Eingaben, die neu berechnete Ausgabe und den
eingehenden Gradienten. Liefern Sie das Vektor-Jacobi-Produkt für Ihre
Operation. Der Seed muss zur Form und zum Gerät der Ausgabe passen, und jeder
zurückgegebene Gradient muss zu seiner Eingabe passen.

Für das Quadrat von 3 ergibt ein Seed von −2 den Gradienten −12.

```verum
module checkpoint_doc_example;
mount core.math.advanced.{CheckpointSegment, checkpoint};
mount core.math.gpu.{ComputeDevice, CPUDevice};
mount core.math.tensor.{DynTensor, full, mul, mul_scalar};

type Square is ();

implement CheckpointSegment<Float> for Square {
    fn forward(&self, inputs: &[DynTensor<Float>]) -> DynTensor<Float> {
        mul(&inputs[0], &inputs[0])
    }

    fn pullback(&self, inputs: &[DynTensor<Float>], output: &DynTensor<Float>,
                seed: &DynTensor<Float>) -> List<DynTensor<Float>> {
        List.of(mul(&mul_scalar(&inputs[0], 2.0), seed))
    }
}

fn square_and_pullback(x: Float, seed: Float) -> (Float, Float) {
    provide ComputeDevice = CPUDevice;
    let square: Square = Square;
    let inputs: List<DynTensor<Float>> = List.of(full<Float>(&[1], x));
    let tape = checkpoint(square, inputs);
    let grads = tape.pullback(full<Float>(&[1], seed));
    (tape.value().item(), grads[0].item())
}
```

Für eine Sequenz unärer Segmente behält `optimal_checkpoint(layers, input)` die
Eingabe an jeder Blockgrenze. Jeder Block enthält bis zu
`ceil(sqrt(layers.len()))` Schichten. Ein Rückwärtsdurchlauf besucht die Blöcke
in umgekehrter Reihenfolge, berechnet die Ausgaben jedes Blocks neu und wendet
die Segment-Pullbacks vom letzten zum ersten an. Eine leere Sequenz gibt die
Eingabe zurück und reicht den Seed durch. Das separat qualifizierte
`core.math.autodiff.checkpoint` markiert das aktive Gradienten-Tape im
Interpreter. Verwenden Sie die obige Tensor-API, wenn ein Rückwärtsdurchlauf
ein übergebenes Segment erneut abspielen muss.

### Mixed-Precision-Loss-Skalierung {#mixed-precision-loss-scaling}

`core.math.advanced.MixedPrecisionContext.with_scale(s)` nimmt ein positives,
endliches `Float`. `scale_loss` wendet diese Skalierung an, bevor das Ergebnis
auf die Speicherpräzision des Tensors gerundet wird. Bei Skalierung 4 wird
beispielsweise ein gespeicherter Float32-Gradient von −10 auf −2,5 entskaliert.
`unscale_and_check(&mut grads)` aktualisiert jeden Tensor in der Liste,
einschließlich gestrideter Views. Es gibt `false` zurück, wenn irgendein Ergebnis
unendlich oder NaN ist. Dieser Schritt halbiert die Skalierung und setzt den
Wachstumszähler zurück. Nach 2.000 aufeinanderfolgenden endlichen Schritten
verdoppelt sich die Skalierung. Eine Aktualisierung behält die vorherige
Skalierung bei, wenn der neue Wert auf null unterlaufen oder nach unendlich
überlaufen würde.

### Hesse-Matrizen skalarer Funktionen {#hessians-of-scalar-functions}

`hessian(f)(&point)` wertet den Callback einmal aus und gibt eine quadratische
`Matrix<Float>` in zeilenweiser Reihenfolge zurück. Jede Eingabekoordinate hat
ihre eigene Ableitung, einschließlich Koordinaten mit gleichen Werten. Ein
leerer Punkt ergibt eine Null-mal-Null-Matrix. Der Callback nimmt einen
geteilten `Vector<Float>` und gibt ein endliches `Float` zurück. Verwenden Sie
`point.get_or(i, 0.0)`, um eine Koordinate zu lesen.

`hvp(f, &point, &direction)` berechnet das Produkt aus Hesse-Matrix und einer
Richtung in einem Richtungsdurchlauf. Es nimmt eine endliche Richtungskomponente
pro Eingabekoordinate entgegen. Für `f(x, y) = x³ + 2xy + xy²` bei `(-2, 3)`
lauten die Zeilen der Hesse-Matrix `[-12, 8]` und `[8, -4]`. Die Richtung
`(2, -3)` ergibt `(-48, 28)`.

Beide Operationen differenzieren die vom Callback erreichten skalaren
Instruktionen. Sie weisen eine nichtendliche Eingabekoordinate zurück und melden
einen Fehler, wenn der Callback eine differenzierte Koordinate in einem
Record-Feld speichert.

### Skalare Vorwärtsmodus-Ableitungen {#scalar-forward-mode-derivatives}

`jvp(f, x, direction)` gibt ein `JVPResult` zurück. Rufen Sie `primal()` auf, um
den Wert von `f(x)` auszuleihen, und `tangent()`, um die Richtungsableitung
auszuleihen. Der Callback läuft einmal. Für das Quadrat von 3 ergibt eine
Richtung von −2 einen Primalwert von 9 und eine Tangente von −12. Eine
Nullrichtung ergibt eine Nulltangente. Bei einer Funktion, die immer 3 zurückgibt,
ist die Tangente null, selbst wenn ihre Eingabe ebenfalls gleich 3 ist.

Der Interpreter und das native macOS-Backend unterstützen diese
`Float`-Polynome, einschließlich eines Callbacks, der einen unabhängigen
Koeffizienten erfasst (Capture). Eine verschachtelte Gradientenaufzeichnung löst
einen Differentiationsfehler höherer Ordnung aus. Die Übergabe eines Records mit
eigener `Differentiable`-Implementierung löst während der skalaren
Vorwärtsdifferentiation einen Fehler wegen nicht unterstütztem Träger aus.

### Skalare Gradienten im Interpreter {#scalar-gradients-in-the-interpreter}

`grad(f)` gibt eine Ableitungsfunktion zurück. `value_and_grad(f)` gibt eine
Funktion zurück, die das Primal einmal auswertet und sowohl dessen Wert als auch
dessen Ableitung zurückgibt. Der Eingabetyp für diese synchronen Funktionen
implementiert `Differentiable` und `Copy`. Ein `Copy`-Zeuge stellt sicher, dass
das Ausscheiden der Eingabe keinen Benutzer-Destruktor ausführen kann. Die
allgemeinen Schnittstellen `vjp` und `jvp` nehmen eine `Differentiable`-Eingabe.
Ihr skalares Tape führt `Float`-Arithmetik im Interpreter aus.

Für `f(x) = (x − 2)⁴ + x` ergibt `value_and_grad(f)(4.0)` das Paar `(20.0, 33.0)`,
und `value_and_grad(f)(-1.0)` ergibt `(80.0, -107.0)`.

`grad_argnums(f, positions)` nimmt einen Callback mit einem Positionsargument.
Die Auswahl `[0]` gibt eine Liste mit dem Kotangenten dieses Arguments zurück.
Die Auswahl `[]` wertet den Callback einmal aus und gibt eine leere Liste zurück.
Eine wiederholte Position oder ein Index außerhalb der Parameterliste des
Callbacks löst einen Fehler aus, wenn die Transformation konstruiert wird.

`jacobian` und `gnvp` nehmen einen Callback vom Typ `fn(&Vector<Float>) ->
Vector<Float>`. Ihre Eingaben und Ableitungen sind Vektoren. Die Ausführung
dieser Produkte auf nichtleeren Vektoren erfordert Aggregataufzeichnung, welche
das skalare Interpreter-Tape nicht unterstützt.

`vjp(f, x)` wertet `f` einmal aus. Das Ergebnis behält seinen Primalwert und die
aufgezeichneten Operationen. Rufen Sie `primal()` auf, um diesen Wert
auszuleihen, und `pullback(seed)`, um die Ableitung mit einem Kotangenten-Seed
zu multiplizieren. Jeder Pullback beginnt mit dem übergebenen Seed, sodass Sie
ein Ergebnis wiederverwenden können, nachdem Sie eine andere Eingabe
differenziert haben.

Für `f(x) = x³ − 4x + 1` beträgt das Primal bei 2 gleich 1 und die Ableitung 8.
Ein Seed von −0,5 ergibt −4. Bei −1 beträgt das Primal 4 und die Ableitung −1.
Ein Seed von 3 ergibt dann −3. Der Interpreter behält das aufgezeichnete skalare
Tape bei, nachdem das Ergebnis den Gültigkeitsbereich verlässt, sodass
wiederholte Aufzeichnungen den Speicher vergrößern können.

Im Interpreter kann jede skalare Aufzeichnung bis zu 65.536 Tensorknoten
fassen. Die Eingabe, Zwischenergebnisse und alle separat aufgezeichneten Operanden
zählen zu diesem Limit. Kann das Tape keine weitere Operation speichern, weist
der Interpreter diese Ableitung zurück. Eine neue Aufzeichnung startet mit ihrer
eigenen Kapazität.

Während einer skalaren `Float`-Gradientenaufzeichnung trägt eine ausgewählte
numerische Quellmethode die von ihrem Rumpf ausgeführte Arithmetik bei. Der
Empfänger und explizite Argumente behalten ihre Gradientenverbindungen über den
Aufruf hinweg, ebenso der zurückgegebene Skalar. Dies umfasst direkte Werte und
lokale Referenzen, die an ein per Wert übergebenes `self` weitergereicht werden.
Referenzempfänger, deren Gradienten-Tape-Ursprung nicht wiederhergestellt werden
kann, erzeugen einen Fehler wegen nicht unterstütztem Gradienten. Eine eingebaute
Ableitungsregel für einen Namen wie `sin` greift, wenn diese eingebaute Operation
ausgeführt wird. Eine Quellmethode mit diesem Namen folgt ihrem eigenen Rumpf.

Dieses Interpreter-Verhalten begründet keine Tensor- oder native
Differentiation und validiert auch nicht die separate Compiler-Transformation für
`@differentiable`-Funktionen. Siehe [Autodiff-Kompilierung](/de/docs/architecture/compilation-pipeline#phase-4a-autodiff-compilation).

### Skalierte Skalarprodukt-Aufmerksamkeit {#scaled-dot-product-attention}

`core.math.autodiff.memory_efficient_attention(q, k, v)` nimmt Queries der Form
`[B,H,Q,D]`, Keys der Form `[B,H,K,D]` und Values der Form `[B,H,K,V]`
entgegen. Seine Ausgabe hat die Form `[B,H,Q,V]`. Alle drei Tensoren teilen sich
ein Gerät. Jeder Batch und jeder Head berechnet sein eigenes Softmax über die
Keys mit einem Skalierungsfaktor von `1 / sqrt(D)`. Die Merkmalsbreite muss
positiv sein, und eine nichtleere Query-Sequenz benötigt mindestens einen Key.

`memory_efficient_attention_pullback(q, k, v, dy)` akzeptiert einen Kotangenten
mit der Ausgabeform und gibt die drei Eingabegradienten in der Reihenfolge
Query, Key und Value zurück. Der Pullback berechnet jeweils eine Zeile von
Aufmerksamkeitsgewichten neu. Beide Funktionen unterstützen CPU-`Float`- und
`Float32`-Tensoren im Interpreter. Rufen Sie den Tensor-Pullback für diese
Operation direkt auf.

Für einen Batch und einen Head ergeben die Queries `[0, ln(3)]` und Keys
`[0, 1]` die Zeilenwahrscheinlichkeiten `[1/2, 1/2]` und `[1/4, 3/4]`. Mit den
Values `[[2, -1], [6, 3]]` ist die Ausgabe `[[4, 1], [5, 2]]`. Ein
Ausgabekotangent von `[[2, -1], [-3, 2]]` ergibt die Query-Gradienten `[1, -0.75]`.

### Tangentenwerte und skalare Koeffizienten {#tangent-values-and-scalar-coefficients}

`core.math.differentiable` definiert `Differentiable` und `AutodiffScalar`.
Beide sind über `core.math` und `core.math.autodiff` verfügbar. Rufen Sie
`primal.zero_tangent()` für ein additives Identitätselement auf. Ein Vektor
behält seine Länge, eine Matrix behält ihre Zeilen- und Spaltenanzahl, und ein
dynamischer Tensor verwendet Form und Gerät des Primal-Tensors.

`Float`, `Vector<Float>` und `Matrix<Float>` implementieren `Differentiable`.
Ihre Tangenten haben denselben Typ wie das Primal. `scale_tangent` multipliziert
jedes Element mit dem übergebenen Koeffizienten und gibt die skalierte Tangente
zurück. Dynamische Tensoren implementieren das Protokoll für Elemente, die
`AutodiffScalar` erfüllen, welches `RealField` um `from_float(value: Float) -> Self`
erweitert.

Die `Float`-Konvertierung bewahrt den Koeffizienten. Die `Float32`-Konvertierung
rundet auf Binary32. Beispielsweise konvertiert 16777217 als `Float32` zu
16777216 und bleibt als `Float` bei 16777217. Diese Konvertierungen erlauben es
Tensor-Regeln, eine Konstante im Elementtyp auszudrücken. Die eigenständige
skalare Implementierung von `Differentiable` gilt für `Float`. Benutzerdefinierte
Records können das Protokoll direkt implementieren. `@derive(Differentiable)`
meldet die Warnung `W0507`, weil der Compiler keinen Generator für dieses
Protokoll besitzt.

---

## Ebene 7 — Neuronale Netze {#layer-7-neural-networks}

Wählen Sie einen Vorwärtsvertrag anhand der Abhängigkeiten, die die Schicht
benötigt. `Module<In, Out>` besitzt ein kontextfreies `forward(&self, input: In) -> Out`.
`StochasticModule<In, Out>` deklariert `using [Random, ComputeDevice]` für
dieselbe Operation. Importieren Sie `Random` aus `core.context.random` und
`ComputeDevice` aus `core.math.gpu`. Beide Protokolle stellen `parameters()` und
`parameters_mut()` bereit, um die Tensor-Gewichte auszuleihen.

```verum
fn predict<M: Module<Int, Int>>(layer: &M, input: Int) -> Int {
    layer.forward(input)
}

fn sample<M: StochasticModule<Int, Int>>(layer: &M, input: Int) -> Int using [Random, ComputeDevice] {
    layer.forward(input)
}
```

`Linear`, `Embedding`, `Conv1d`, `Conv2d` und die Normalisierungsschichten
implementieren `Module`. Ihre Konstruktoren können ein Gerät oder eine zufällige
Initialisierung erfordern, selbst wenn ihr Vorwärtsdurchlauf kontextfrei ist.
`Dropout`, `MultiHeadAttention`, `FeedForward` und `TransformerBlock`
implementieren `StochasticModule`. Die Aufmerksamkeits- und Transformer-Blöcke
nehmen `AttentionInput(input, mask)`. Für ein Zustandsraummodell, das
Aufmerksamkeit enthält, verwenden Sie die stochastische Schranke beim Aufruf von
`Jamba`, `JambaLayer` oder `MoETransformerBlock`.

`Dropout.new(p)` akzeptiert `0 ≤ p < 1` und startet im Trainingsmodus. `eval()`
schaltet es auf Inferenz um. Inferenz und Training mit `p == 0` geben die
Eingabe unverändert zurück und führen null Zufallsziehungen aus. Bei positivem
`p` sampelt die Vorwärtsoperation eine Maske und skaliert beibehaltene Elemente
mit `1 / (1 - p)`. Ein Aufruf an einen injizierten `Random`-Provider, der mit
gewöhnlichen Record-Methoden implementiert ist, kann ebenfalls zur Laufzeit bei
der Auswahl der Provider-Methode fehlschlagen.

Verwenden Sie `Parameterized.params()` und `params_mut()` für Parameter-Records
mit Gradientenzustand. `Parameter.from_tensor(data)` übernimmt einen
vorhandenen Gleitkomma-Tensor. `Parameter.new(shape)` erzeugt Nullen und
erfordert `ComputeDevice`. Ein Optimierer erhält die veränderlichen
Parameterreferenzen in `step` und `zero_grad`. Sowohl `SGD.simple(lr)` als auch
`AdamW.new(lr, weight_decay)` unterstützen das Lesen und Ändern der Lernrate
über `Optimizer`.

`core.math.simple.train` akzeptiert ein Modell, das sowohl
`Trainable<SimpleTensor, SimpleTensor>` als auch `Parameterized` implementiert.
Implementieren Sie `zero_grad`, um die Gradienten des Modells zu löschen, und
`backward`, um die übergebene Ableitung in seinen Parametern zu akkumulieren.
Jeder nichtleere Batch liefert einen ganzzahligen Klassenindex pro Zeile von
Logits. Die Trainingsschleife löscht Gradienten, führt den Vorwärts- und
Rückwärtsdurchlauf des Modells aus und übergibt dann `params_mut()` an
`AdamW.step`. Der Optimierer behält seine Momente über Epochen hinweg innerhalb
desselben Aufrufs von `train`. Eine leere Epoche lässt die Gewichte unverändert.

Betrachten Sie beispielsweise ein Zweiklassenmodell, das pro Klasse einen Bias zu
Nulleingaben addiert. Starten Sie beide Biases bei `1.0` und trainieren Sie
einmal pro Epoche auf Klasse `1`. Im CPU-VBC-Interpreter ergeben zwei Epochen bei
der eingebauten Lernrate `0.001` und Weight Decay `0.01` Biases von ungefähr
`0.9979800363` und `1.0019799639`. Der gemeldete Verlust fällt von `0.6931` auf
`0.6921`.

Im Trainingsmodus behält `BatchNorm.new(channels).forward(input)` Achse 1 für
Kanäle und berechnet den Mittelwert sowie die Populationsvarianz jedes Kanals
über den Batch und alle räumlichen Achsen. Die Ausgabe hat dieselbe Form wie
die Eingabe. Bei anfänglicher Skalierung eins und Offset null erzeugt ein Kanal
mit konstanter Eingabe Nullen.

| Operation | Eingaben |
| --- | --- |
| `Linear.new` | Eingabebreite, Ausgabebreite, Bias-Flag |
| `Embedding.new` | Vokabulargröße, Embedding-Breite |
| `Conv2d.new` | Eingabekanäle, Ausgabekanäle, `(height, width)` |
| `LayerNorm.new` / `RMSNorm.new` / `BatchNorm.new` | Form-Slice / Breite / Merkmalsanzahl |
| `MultiHeadAttention.new` | Embedding-Breite, Anzahl der Heads, Dropout-Wahrscheinlichkeit |
| `FeedForward.new` | Breite, verborgene Breite, Dropout-Wahrscheinlichkeit, Aktivierung |
| `TransformerBlock.new` | Breite, Anzahl der Heads, verborgene Breite, Dropout-Wahrscheinlichkeit |
| `RoPE.new` | Positive gerade Breite und positive Frequenzbasis |
| `SGD.new` | Lernrate, Momentum, Weight Decay |
| `CosineScheduler.new` | Anfangsrate, Minimalrate, Warmup-Schritte, Gesamtschritte |
| `LinearWarmup` | `target_lr` und `warmup_steps` |
| `cross_entropy_loss` | Gleitkomma-Logits `[batch, classes]` und ganzzahlige Klassenindizes `[batch]` |
| `mse_loss` / `binary_cross_entropy` | Vorhersage- und Ziel-Tensoren |
| `clip_grad_norm` | Veränderliche Parameterliste und nichtnegative Maximalnorm |

Die Aktivierungsfunktionen umfassen `relu`, `gelu`, `silu`, `sigmoid`,
`softmax_axis` und `softplus`.

---

## Ebene 8 — SSM & verteiltes Rechnen {#layer-8-ssm-distributed}

### `math.ssm` — Zustandsraummodelle {#math-ssm-state-space-models}

```verum
S4Layer<D, N>.dplr_init()
Mamba<D, N>.new(vocab_size, n_layers, expand_factor, conv_kernel)
BiMambaBlock<D, N>.new(expand_factor, conv_kernel)
MoELayer<D, H, E>.new(strategy, activation, balance_loss, capacity_factor)

public type RoutingStrategy is TopK { k: USize } | ExpertChoice { k: USize } | SoftMoE;
public type BalanceLoss is Auxiliary { coefficient: Float } | ZLoss { coefficient: Float } | Combined { aux: Float, z: Float };
```

### `math.distributed` {#math-distributed}

Im Bytecode-Interpreter konfiguriert `DataParallel<M, I, O>.new(model, devices)`
ein klonbares `Module<DynTensor<I>, DynTensor<O>>`, um einen Zeilen-Batch zu
verarbeiten. `I` und `O` haben standardmäßig den Typ `Float`. Übergeben Sie
einen nichtleeren Slice von `Device.CPU`-Einträgen. Bei einem einzigen
CPU-Eintrag ruft `forward` das ursprüngliche Modell einmal auf. Bei mehreren
Einträgen durchläuft es die nichtleeren Shards der Reihe nach und gibt jedem
einen Modell-Klon. Die Shard-Größen unterscheiden sich um höchstens eine Zeile,
wobei die zusätzlichen Zeilen den ersten Shards zugewiesen werden. Beispielsweise
ergeben fünf Zeilen und zwei Einträge Batches von drei und zwei. Die Ausgaben
werden entlang Achse null in Eingabereihenfolge konkateniert. Ein leerer Batch
durchläuft das ursprüngliche Modell einmal.

`parameters()` und `parameters_mut()` legen die Gewichte des ursprünglichen
Modells offen. Dort vorgenommene Änderungen sind für Klone sichtbar, die beim
nächsten `forward` erstellt werden. GPU-Einträge werden beim Konstruieren des
Wrappers zurückgewiesen. Auf macOS kann die native Kompilierung eines
Multi-Replica-Vorwärtsdurchlaufs vor der Ausführung anhalten, wenn der Compiler
den Speicher eines gepackten Arrays über Verzweigungen hinweg nicht bestimmen
kann.

`ProcessGroup.world()` liest `WORLD_SIZE` und `RANK` des gestarteten Workers
oder `OMPI_COMM_WORLD_SIZE` und `OMPI_COMM_WORLD_RANK` von Open MPI. Jedes Paar
muss gemeinsam bereitgestellt werden. Existieren beide Paare, müssen ihre
Größen und Ränge übereinstimmen. Ohne eines der Paare hat ein Prozess Rang null
in einer Welt der Größe eins. `ProcessGroup.from_ranks(ranks)` nimmt eine
nichtleere geordnete Liste verschiedener Weltränge. Sein `rank()` ist die
Position des Aufrufers in dieser Liste. Ein Aufrufer außerhalb der Gruppe kann
nicht teilnehmen. [Worker-Umgebung](https://docs.pytorch.org/docs/stable/elastic/run.html) · [Open-MPI-Umgebung](https://docs.open-mpi.org/en/main/tuning-apps/environment-var.html)

In einer einelementigen Gruppe bewahren Reduktionen die übergebenen Werte.
`all_gather` und `gather` fügen eine führende Achse der Länge eins hinzu.
`broadcast` und `gather` identifizieren ihre Quelle oder ihr Ziel anhand des
Weltrangs. Eine kollektive Operation, die einen zweiten Prozess erfordert,
meldet, dass der Inter-Prozess-Transport nicht verfügbar ist.

`ColumnParallelLinear.new(in_features, out_features, group, gather_output)`
teilt Ausgabemerkmale über die Gruppe auf. Bei deaktiviertem Einsammeln
(Gathering) gibt jeder Rang seine eigenen Ausgabespalten zurück.
`RowParallelLinear.new(in_features, out_features, group, input_is_parallel)`
teilt Eingabemerkmale auf. Beide Konstruktoren erfordern `Random` und
`ComputeDevice`, und die partitionierte Merkmalsanzahl muss ohne Rest durch die
Gruppengröße teilbar sein. `with_bias()` fügt einen mit Nullen initialisierten
trainierbaren Bias hinzu. `parameters_mut()` legt die lokale Gewichtsmatrix
gefolgt von ihrem optionalen Bias offen.

`RowParallelLinear.local_contribution(input)` berechnet das lokale Produkt vor
Summation oder Bias. Für die vollständige Eingabe `[1, 2, 3, 4]` und lokale
Gewichtszeilen `[1, 2]` und `[3, 4]` sind die beiden Beiträge `5` und `25`.
Bei aktiviertem `input_is_parallel` übergeben Sie nur die Eingabemerkmale dieses
Rangs. Ein vollständiger zeilenparalleler `forward`-Durchlauf summiert die
Beiträge und addiert den Bias einmal. Er erfordert das Gruppenkollektiv, ebenso
wie ein eingesammelter spaltenparalleler `forward`-Durchlauf.

`DistributedDataParallel` nimmt ein Modell und eine Prozessgruppe entgegen.

`PipelineParallel.new(stages, stage_devices, num_microbatches)` nimmt eine
geordnete Liste unärer `CheckpointSegment<T>`-Stufen und deren Weltränge
entgegen. Für den lokalen `OneFOneBSchedule` führt
`forward_backward_1f1b(inputs, &objective)` jeden Microbatch durch jede Stufe,
wendet das skalare Ziel (Objective) an und ruft dann den `pullback` jeder Stufe
in umgekehrter Reihenfolge auf. Eine entfernte Platzierung schlägt fehl, bevor
die erste Stufe läuft. Die anderen Schedule-Varianten haben keinen Executor.

Das Ziel (Objective) ist ein unäres `CheckpointSegment<T>`, dessen Ausgabe ein
Element hat. Sein Pullback erhält einen Seed von `1 / num_microbatches`. Das
zurückgegebene `PipelineStep<T>` stellt den mittleren Verlust über
`mean_loss()` und einen Eingabegradienten pro Microbatch in Eingabereihenfolge
über `input_gradients()` bereit. Für die Eingaben `2` und `−1`, die Stufen `x²`
und `3x + 1` sowie ein quadriertes Ziel beträgt der mittlere Verlust `92.5` und
die Eingabegradienten lauten `156` und `−24`.

`FSDP<M, In, Out>` umschließt ein `Module<In, Out>`. Eingabe- und Ausgabetyp
sind standardmäßig `DynTensor<Float>`. In einer einelementigen Gruppe behalten
jeder Parameter und sein Gradient ihre ursprünglichen Formen und Werte. Aufrufe
von `parameters_mut()` ändern das Modell, das vom nächsten `forward` verwendet
wird. `NoShard` und `ShardGradOp` können einen replizierten Vorwärtsdurchlauf
lokal ausführen. Bei mehreren Teilnehmern erfordert `FullShard` einen
Parameteraustausch und `reduce_scatter_grads()` erfordert einen
Gradientenaustausch. Das Anfordern eines dieser Austausche oder das
Konfigurieren gemischter Präzision (Mixed Precision) erzeugt einen Fehler vor
einem Modellaufruf oder einer Parameteraktualisierung.

`ActorMesh.spawn(dims, init, capacity)` erstellt lokale Aktoren und begrenzte
FIFO-Mailboxen. Der Launcher unterstützt einen Host. Er ruft `init(rank)`
einmal pro logischem GPU- und Pipeline-Slot in Rangreihenfolge auf.
Beispielsweise erstellt `MeshDims.new(1, 2, 2)` vier Aktoren mit den Rängen 0
bis 3. Verwenden Sie `mesh.state_at(rank)`, um den aktuellen Zustand eines
Aktors zu lesen.

Rufen Sie `mesh.broadcast(message)` mit einer klonbaren Nachricht des
Aktortyps auf. Seine `List<Bool>` hält in Rangreihenfolge fest, ob jede Mailbox
die Nachricht angenommen hat. Eine volle oder geschlossene Mailbox gibt `false`
zurück. Der Aufruf `mesh.process_one(rank)` liefert die älteste Nachricht an
diesen Aktor und gibt seine optionale Antwort zurück. Eine leere Mailbox meldet
`TryRecvError.Empty`, solange sie offen ist, und `TryRecvError.Disconnected` nach
dem Schließen.

`mesh.slice_mesh(selector)` wählt Ränge entlang der Host-, GPU- und
Pipeline-Achsen aus. Zwei überlappende Auswahlen adressieren dieselben Aktoren.
Übergeben Sie das ursprüngliche Mesh an die Methode `broadcast`, `process_one`
oder `close` einer Auswahl. Für ein Mesh mit zwei GPUs und zwei Pipeline-Slots
zielt die Auswahl von GPU 1 und allen Pipeline-Slots auf die Ränge 2 und 3.

`RdmaRef<T>.from_local(value, actor)` überträgt das Eigentum am Wert an die Transportschicht. Stellen Sie einen vertrauenswürdigen `RdmaContext` mit eindeutiger Domänenkennung bereit und implementieren Sie `RdmaPayload` für den Werttyp. Das Regionstoken kennzeichnet eine Generation der Registrierung. `fetch` und `write` prüfen vor der Übertragung die Domäne und die Gültigkeit der Registrierung. Da die Registrierung nach `is_valid()` widerrufen werden kann, muss der Anbieter Eigentümer und Generation beim Lesen oder Schreiben erneut prüfen. Die Standardbibliothek enthält keinen RDMA-Hardwaretreiber.

---

## Ebene 9 — Agenten, RAG, Guardrails {#layer-9-agents-rag-guardrails}

### `math.agent` {#math-agent}

`StructuredOutputPrompt<T>` nimmt eine Systemnachricht entgegen und liefert das
von `T.json_schema()` zurückgegebene JSON-Schema. Implementieren Sie
`JsonSchemaType` und `TryFrom<JsonValue, Error = AgentParseError>` auf dem
Ergebnistyp. Beispiele, die an `add_example` übergeben werden, verwenden
`core.encoding.json.JsonValue`. `parse_response` akzeptiert ein vollständiges
JSON-Dokument oder eine in Codeblöcke eingefasste JSON-Antwort, weist doppelte
Objektschlüssel zurück und propagiert den Konvertierungsfehler des
Ergebnistyps. Ein Syntaxfehler trägt seinen Byte-Offset in der Antwort.

`FunctionCall.parse_arguments<T>()` liest ein vollständiges JSON-Dokument aus
dem Aufruf. Implementieren Sie `TryFrom<JsonValue, Error = AgentParseError>` auf
`T`, um die dekodierten Argumente zu validieren. Nachfolgender Text,
Markdown-Codezäune (Fences) und von der Konvertierung zurückgewiesene Werte
geben einen Fehler zurück.

`PromptTemplate<Params>` verwendet die von `Params.to_map()` bereitgestellten
Textwerte. Für ein Template wie `é {name}, {name}` ergibt das Rendern mit dem
Namen `Ada` das Ergebnis `é Ada, Ada`. Das Rendern bewahrt unbekannte
Platzhalter und geschweifte Klammern innerhalb von Ersatzwerten. Verwenden Sie
`validate(&params)`, um zu prüfen, ob jeder Platzhalter einen übergebenen Wert
besitzt.

`Agent.think(&mut self, observation: Text)` gibt eine `Text`-Antwort zurück.
`Agent.act(&mut self, action: Text)` gibt `Result<JsonValue, Error>` zurück.
Sein Erfolgswert verwendet `core.encoding.json.JsonValue`. Beide Methoden
erhalten eine eigene (owned) Anfrage, die ein zustandsbehafteter Agent nach
Rückkehr des Aufrufs speichern kann.

Registrieren Sie ein `Tool` mit `LLMAgent.with_tool(tool)` oder
`ReActAgent.with_tool(tool)` und verwenden Sie den zurückgegebenen Agenten.
`Tool.execute` erhält eine geteilte `Map<Text, JsonValue>` und gibt
`Result<JsonValue, Error>` zurück. Ein Tool, das die Zeichenanzahl eines
Labels zu einer Zahl addiert, erhält den Text `é,к` und die Ganzzahl `7` aus
`score(label="é,к", count=7)` und kann `JsonValue.JsonInt(10)` zurückgeben. Die
JSON-Form `{"name":"score","arguments":{"label":"x","count":3}}` übergibt
dieselben Argumenttypen. Ein unbekanntes Tool oder ein fehlerhaft formatiertes
benanntes Argument gibt einen Fehler zurück.

Ein erfolgreicher Tool-Aufruf fügt sein JSON-Ergebnis zur Konversation hinzu.
Ein ReAct-Lauf präsentiert dem Modell dieses Ergebnis als nächste Beobachtung,
oder präsentiert den Fehler, wenn ein Tool fehlschlägt. Eine finale Antwort
beendet die Schleife. Das Ausschöpfen von `with_max_iterations(n)` gibt einen
Fehler zurück. Das Ersetzen eines Tools unter demselben Namen bewahrt das Tool
in jedem anderen Agenten, der es noch besitzt. Aufeinanderfolgende direkte
`act`-Aufrufe auf demselben registrierten `LLMAgent` können während der
Typprüfung eine Diagnose wegen gespeicherter Referenz melden.

Ein `LLMAgent` bezieht den System-Prompt und frühere Runden (Turns) ein, wenn
er eine Antwort generiert. `generate(&prompt)` liest den Konversationsverlauf.
`think(observation)` speichert zudem die Benutzernachricht und die Antwort des
Assistenten als eine Runde. Der Aufruf `reset()` löscht die Runden und bewahrt
den System-Prompt.

`with_max_tokens(n)` begrenzt jede Antwort auf `n` generierte Tokens. Ein
Budget von null überspringt den Modellaufruf. Bei einem positiven Budget muss
der Tokenizer ein nichtleeres Präfix liefern. Das Modell erhält bei jedem
Schritt das vollständige Präfix und liefert Logits der Form
`[1, prefix length, vocabulary]`. Die Generierung stoppt, bevor EOS (Token-ID
2) zur Antwort hinzugefügt wird.

`GuardedAgent.new(agent, input_guardrail, output_guardrail)` akzeptiert
separate Implementierungen von `Guardrail`. Zum Beispiel übergibt ein
Eingabe-`LengthGuardrail.max_only(3).with_truncation()` für die Beobachtung
`"éclair"` den Wert `"écl"` an den Agenten. Die Ausgaberegel prüft die Antwort
von `think`. Eine blockierte Aktion gibt einen Fehler zurück, bevor `act` den
zugrunde liegenden Agenten erreicht.

`GuardedAgent<A>` verwendet standardmäßig `GuardrailChain` für beide
Richtlinientypen. Eine Kette, die heterogene Regeln besitzt, löst beim
Freigeben einer gelöschten (erased) Regel einen Laufzeitfehler aus. Wiederholte
veränderliche Aufrufe auf einem Agenten mit diesen Ketten können während der
Typprüfung ebenfalls eine Diagnose wegen gespeicherter Referenz erzeugen.
Konkrete Regeltypen bewahren ihre Eigentümerinformation.

`LlmTokenizer.encode(&text)` gibt eine `List<U32>` zurück, und `decode(tokens)`
nimmt ein `&[U32]`. Um Token-IDs an ein Modell zu übergeben, bauen Sie einen
CPU-Tensor mit `DynTensor.from_indices(values, shape)`. Die Eingabewerte sind
ein zeilenweises `&[USize]`, und ihre Anzahl muss dem Produkt der Dimensionen
entsprechen. `to_indices()` gibt die exakten Ganzzahlwerte in zeilenweiser
Reihenfolge zurück.

`SpeculativeDecoder.new(draft, target, k)` nimmt zwei kausale Modelle entgegen,
die `Module<DynTensor<USize>, DynTensor<Float>>` implementieren. Übergeben Sie
einen nichtleeren CPU-Token-Tensor der Form `[1, length]` an
`generate_step(&ids)`. Jedes Modell erhält ein vollständiges Präfix und gibt
Logits der Form `[1, prefix length, vocabulary]` zurück. Der Entwurf (Draft)
schlägt `k` gierige (greedy) Tokens vor. Ein einzelner Zielaufruf prüft die
Vorschläge gegen die Vorhersagen aus den vorhergehenden Eingabepositionen.

Das Ergebnis ist ein Paar aus der ausgegebenen `List<U32>` und ihrer Länge. Bei
der ersten Abweichung endet die Liste mit der Korrektur des Zielmodells. Stimmen
alle Vorschläge überein, enthält die Liste ein zusätzliches Ziel-Token. Ein
Budget von null ruft das Zielmodell einmal auf und gibt ein Token zurück.

`ContinuousBatcher.new(model, max_batch_size)` akzeptiert eine positive
Batch-Größe. Übermitteln Sie Token-IDs und ein Generierungsbudget mit
`add_request` und behalten Sie die zurückgegebene Request-ID. Jedes `step()`
nimmt wartende Anfragen in Ankunftsreihenfolge auf, führt einen Modellaufruf für
die aktiven Anfragen aus, die Tokens benötigen, und gibt abgeschlossene
`(id, tokens)`-Paare zurück. Eine Anfrage endet bei ihrem Token-Budget oder bei
EOS (Token-ID 2). Eine Anfrage mit Budget null gibt eine leere Liste zurück.
Ein positives Budget erfordert ein nichtleeres Präfix.

Das Modell erhält einen rechtsseitig aufgefüllten (right-padded) CPU-Tensor der
Form `[batch, time]` und gibt Logits der Form `[batch, time, vocabulary]`
zurück. Der Scheduler entnimmt jede Vorhersage am letzten Token dieser Anfrage.
Ein Schritt, der nur Anfragen mit Budget null enthält, überspringt den
Modellaufruf.

Im Interpreter behandelt `sample_top_p(logits, p)` die Elemente eines
nichtleeren `DynTensor<Float>` als eine Verteilung. Es sortiert
Token-Wahrscheinlichkeiten von der höchsten zur niedrigsten, behält das kürzeste
Präfix, dessen Wahrscheinlichkeiten sich auf mindestens `p` summieren, und
sampelt innerhalb dieses Präfixes. Das zurückgegebene `U32` ist der Index in
logischer zeilenweiser Reihenfolge. Bei Wahrscheinlichkeitsmasse null wählt der
Sampler das wahrscheinlichste Token. Ein leerer Tensor oder ein `p` außerhalb
von `[0, 1]` löst einen Fehler aus. Das native Backend senkt diese Operation
für jedes `p` auf argmax ab.

```verum
type KVCache is { ... };                       PagedKVCache.new(num_blocks, block_size, num_heads, head_dim)

LLMAgent.new(model, tokenizer, system_prompt)
ReActAgent.new(model, tokenizer)
MemoryStore.new(embedding_model, embedding_dimension)

flash_attention(q, k, v, causal) / paged_attention(...)
sample_top_p(logits, p) / sample_temperature(logits, t) / sample_greedy(logits)

type ChatMessage is { role: AgentRole, content: MessageContent, name: Maybe<Text> };
type FunctionSchema is { name: Text, description: Text, parameters: JsonSchema };
type ExecutableTool is protocol {
    fn schema(&self) -> FunctionSchema;
    fn execute(&self, arguments: Text) -> Result<JsonValue, Error>;
}

QuantizedLinear.from_float(&layer, bits)
```

`QuantizedLinear.from_float(&layer, bits)` erstellt eine Inferenzschicht aus
einem `Linear` und behält dessen optionalen Bias bei. Jede Ausgabezeile der
Gewichtsmatrix erhält ihre eigene Skalierung und ihren eigenen Nullpunkt. Beide
unterstützten Codebreiten, 4 und 8 Bit, verwenden vorzeichenbehaftete
Byte-Speicherung. Auf dem Interpreter akzeptiert `forward` einen Eingabevektor
oder einen Batch von Vektoren, deren letzte Dimension die Eingabebreite ist.

`CallableTool<Params, Output>` parst ein JSON-Dokument und ruft die übergebene
Funktion auf, wenn `Params.try_from` dessen Wert akzeptiert. Implementieren Sie
`JsonSchemaType` und `TryFrom<JsonValue, Error = AgentParseError>` auf dem
Parametertyp sowie `Into<JsonValue>` auf dem Ausgabetyp. Beispielsweise gibt ein
Tool, das eine nichtnegative Ganzzahl verdoppelt, für den Argumenttext `7` den
Wert `JsonValue.JsonInt(14)` zurück. Fehlerhaftes JSON und vom Parametertyp
abgelehnte Werte erzeugen einen Fehler.

`FunctionCallingAgent.with_tool(tool)` registriert ein `ExecutableTool`. Sein
Schema liefert den Namen, die Beschreibung und das Parameterschema, die an das
Modell gesendet werden. `generate_with_tools(messages)` akzeptiert eine
Modellantwort mit einem `tool_calls`-Array. Jeder Eintrag liefert eine ID, einen
Namen und einen JSON-Argumentwert. Beispielsweise ruft diese Antwort zwei
arithmetische Tools der Reihe nach auf.

```json
{"tool_calls":[{"id":"first","name":"offset","arguments":2},{"id":"second","name":"scale","arguments":4}]}
```

Wenn `offset` drei addiert und `scale` mit drei multipliziert, enthält die
nächste Modelleingabe `5` unter `first` und `12` unter `second`. Tool-Fehler
tragen ebenfalls ihre Aufruf-ID. Das Modell kann dann seinen finalen Text
zurückgeben. Ein Batch, der das verbleibende Budget überschreitet, führt null
Aufrufe aus. Ein fehlendes Argument oder ein leerer Batch gibt einen Fehler
zurück. `ToolChoice.Required` erfordert einen ersten Aufruf, `Specific(name)`
prüft den gesamten Batch gegen diesen Namen, und `None` überspringt das
Tool-Dispatch.

`FunctionCallResult.success(id, value).to_message_content()` gibt
`MessageContent.FunctionResultContent` zurück. Sein öffentliches Feld `name`
enthält die Aufruf-ID und sein öffentliches Feld `content` enthält den JSON-Text
des Ergebnisses.

`MemoryStore.new(model, dimension)` nimmt ein Embedding-Modell entgegen, das für
jeden Text einen endlichen Vektor ungleich Null mit der angegebenen Dimension
zurückgibt. `add(content, metadata)` speichert einen Eintrag.
`add_batch(contents, metadata_list)` paart jeden Text mit der Metadaten-Map an
derselben Position und erfordert gleich lange Listen.

`retrieve(&query, k)` gibt bis zu `k` Paare aus Text und Kosinus-Ähnlichkeit
zurück, sortiert nach Punktzahl, wobei bei Gleichstand frühere Einträge zuerst
kommen. Ein leerer Speicher oder ein Limit von null gibt eine leere Liste
zurück, ohne das Modell aufzurufen. `remove(predicate)` entfernt jeden Eintrag,
dessen Metadaten das Prädikat erfüllen.

### `math.guardrails` {#math-guardrails}

Verwenden Sie `ClassificationResult.new()`, um ein leeres Ergebnis zu erstellen.
Rufen Sie `set_score(label, score)` auf, um eine Konfidenz zwischen 0 und
einschließlich 1 aufzuzeichnen oder zu ersetzen. `get(&label)` gibt `Maybe<Float>`
zurück. Ein fehlendes Label gibt `Maybe.None` zurück. Ein Score von null gibt
`Maybe.Some(0.0)` zurück. `exceeds_threshold(&label, threshold)` akzeptiert
Gleichheit und gibt `false` für ein fehlendes Label zurück.

| API | Zweck |
|---|---|
| `ContentClassifier.new(model)` | Ein Modell mit den Standard-Kategorieschwellenwerten umschließen. |
| `Guardrail` | Protokoll zur Prüfung von Eingabe- und Ausgabetext. |
| `PIIFilter.with_patterns(patterns, replacement)` | Vom Aufrufer bereitgestellte Schwärzungsmuster und Ersatztext verwenden. |
| `TopicGuardrail.new(classifier, allowed_topics, blocked_topics)` | Themen-Scores gegen die konfigurierten Listen prüfen. |
| `GuardrailChain.new(mode)` | Eingabe- und Ausgabeprüfungen unter einem `GuardrailMode` zusammenstellen. |
| `GuardedAgent.new(agent, input_guardrails, output_guardrails)` | Separate Prüfungen an Eingabe und Ausgabe des Agenten anhängen. |

### `math.rag` {#math-rag}

```verum
public type Document is { public id: Text, public content: Text, public metadata: Map<Text, Value>, public embedding: Maybe<DynTensor<Float>> };
VectorStore is protocol { ... };
HNSWIndex.new(dim, m, ef_construction)
TextChunker.new(chunk_size, overlap)
BM25Index.new()
HybridRetriever.new(dense_store, sparse_index)   // dense_weight ist standardmäßig 0.5
RAGPipeline.new(embedder, generator, vector_store)
```

`VectorStore.add` akzeptiert einen ausgeliehenen Slice von Dokumenten. Ein
Aufrufer kann eine lokale `List<Document>` erstellen und deren Slice an einen
generischen Store übergeben. Ein Store, der Dokumente über den Aufruf hinaus
behält, muss die von ihm behaltenen Daten besitzen (own). Die
HNSW-Implementierung klont Dokumente, die Embeddings besitzen.

`TextChunker.chunk` misst Größe und Überlappung in Unicode-Skalarwerten. Das
Trennzeichen zählt zur Zielgröße. Bei einem Ziel von vier, einer Überlappung
von eins und `|` als Trennzeichen erzeugt `A𝄞|λ|界` die Teile `A𝄞|λ` und
`λ|界`. Absätze bleiben intakt, sodass ein Chunk das Ziel überschreiten kann.

`TextChunker.chunk_with_metadata(&text, &metadata)` gibt eine Liste von
Dokumenten zurück. Jedes Dokument besitzt eine Metadaten-Map mit den übergebenen
Einträgen, dem nullbasierten `chunk_index` und der Anzahl `total_chunks`. Ein
Text `source` liefert das Präfix der Dokument-ID. Beispielsweise ergibt eine
Quelle `manual` die IDs `manual_0` und `manual_1`. Eine fehlende Quelle oder
eine Quelle anderen Typs ergibt das Präfix `doc`. Die Eingabe-Map behält ihren
ursprünglichen Inhalt.

`Document.clone()` gibt der Kopie ihre eigene Metadaten-Map. Sie können einen
Metadateneintrag auf der Kopie ersetzen oder hinzufügen, während das
Originaldokument seine Einträge behält.

`HNSWIndex.search(&query, k)` ordnet Nachbarn nach euklidischer Distanz und gibt
bis zu `k` Paare aus Dokument-ID und Ähnlichkeits-Score zurück. Der Score ist
`1 / (1 + distance)`, sodass nähere Nachbarn zuerst erscheinen. Eine Suche mit
`k = 0` gibt eine leere Liste zurück.

---

## Reine Mathematik {#pure-mathematics}

Schnittstellen, ausführbare Modelle und explizite mathematische Annahmen, die
vom Verifikationssystem und `theory_interop` genutzt werden. Die Unterstützung
variiert nach Zweig: Ein deklariertes Protokoll, eine boolesche Gesetzesprüfung
und ein vom Kernel geprüfter Beweis bieten unterschiedliche Garantien.

- **`algebra`** — Gruppen, Ringe, Körper, Verbände, Moduln.
- **`graph`** — kategorielle/simpliziale/spektrale Graphstrukturen.
  `graph.dijkstra` berechnet minimale Gewichte ausgehend von einem Knoten in
  einem gerichteten Graphen mit nichtnegativen Kantengewichten. Die
  zurückgegebene `Map` weist dem Startknoten null zu, selbst wenn dieser im
  Graphen fehlt, und lässt andere unerreichbare Knoten weg. Parallele Kanten
  und Kanten mit Gewicht null nehmen an derselben Pfadberechnung teil. Der
  Interpreter führt den Algorithmus auf `AdjacencyList` aus. Auf macOS hält die
  native Kompilierung beim Auflösen des Ganzzahlbereichs-Iterators im
  Minimum-Distanz-Scan an.
- **`category`** — Kategorien, Funktoren, natürliche Transformationen,
  Adjunktionen, Monaden, Limites, Kolimites.
- **`topology`** — mengentheoretische Topologie, Mannigfaltigkeiten, Homologie.
- **`analysis`** (und `analysis_axioms`) — reelle Analysis, Funktionalanalysis, Maßtheorie.
- **`logic`** — Aussagen als Typen (Propositions-as-Types), Beweisterme, Entscheidbarkeit.
- **`hott`** — kubische HoTT: `I`, `HottPath`, `refl`, `transport`, `hcomp`,
  `Equiv`, `IsContr`, `IsProp`, `ua`, `funext`, `S1`, `Susp`, `Trunc`,
  `Quotient`, plus konkrete `PathInt`-Träger (`refl_int`, `path_trans`,
  `path_inv`, `path_is_refl`). Ein Quotienten-Provider `Q` nutzt eine Relation `R`, die
  `QuotientRelation<A>` implementiert. Für ein geordnetes Paar `(a, b)` liefert
  `R.at(a, b)` den Typ seines Nachweises. Bei Vorliegen eines Zeugen dieses Typs
  gibt `Q.relate(a, b, witness)` einen Pfad von `Q.class(a)` nach `Q.class(b)`
  zurück.
- **`hott_theorems`** — bewiesene HoTT-Transport-, Pfadgruppoid-, `ap`- und
  konkrete `PathInt`-Theoreme (siehe unten).
- **`cubical`** — Intervalloperationen, `Face`, `comp`, `Glue`.
- **`simplicial`** — `SimplicialSet`, `KanComplex`, `InfinityGroupoid`.
- **`infinity_category`** — `QuasiCategory`, `InfinityFunctor`, `MappingSpace`.
- **`infinity_topos`** — `Sieve`, `GrothendieckTopology`, `InfPresheaf`,
  `InfSheaf`, `InfinityTopos`, `GeometricMorphism`, `DescentObstruction`.
- **`kan_extension`** — `InfLeftKanExtension`, `InfRightKanExtension`,
  `PointwiseKanExtension`.
- **`fibration`** — `GrothendieckFibration`, `CartesianMorphism`.
- **`model_category`** — `QuillenModelStructure`, `WeakEquivalenceClass`,
  `CofibrationClass`, `FibrationClass`, `TrivialCofibration`,
  `TrivialFibration`, `CofibrantObject`, `FibrantObject`,
  `ModelHomotopyCategory`, `QuillenAdjunction`, `QuillenEquivalence`.
- **`operad`** — Operaden, `E_n`-Operaden, ∞-Operaden.
- **`number_theory`** (und `number_theory_axioms`) — Peano-Zahlen,
  Primzahlen, Teilbarkeit, modulare Arithmetik.
- **`coding`** — binärer `[7, 4, 3]`-Hamming-Code und Fano-Ebene `PG(2, 2)`
  (siehe unten).

### Theoreme der Homotopietypentheorie (`core.math.hott_theorems`) {#homotopy-type-theory-theorems-core-math-hotttheorems}

`core.math.hott_theorems` beweist Transport-, Pfadgruppoid-, Funktorialitäts-
und Ganzzahlpfad-Eigenschaften über den Primitiven in `core.math.hott` mit
null `axiom`-Deklarationen:

| Gruppe | Entladungstaktik | Bewiesene Theoreme |
| --- | --- | --- |
| Transport-Lemmata (`@verify(formal)`) | `proof by cubical` | `transport_concat`, `transport_refl`, `transport_const` |
| Gruppoidstruktur von Typen (`@verify(formal)`) | `proof by cubical` | `path_left_identity`, `path_right_identity`, `path_left_inverse`, `path_right_inverse`, `path_assoc`, `path_sym_sym` |
| Funktorialität von `ap` (`@verify(formal)`) | `proof by cubical` | `ap_concat`, `ap_sym`, `ap_id`, `ap_compose` |
| Konkrete `PathInt`- & Gleichheitsgesetze | `proof by auto` | `path_refl_endpoints_equal`, `path_refl_source_is_base`, `path_refl_target_is_base`, `refl_paths_are_refl`, `path_inv_source_is_target`, `path_inv_target_is_source`, `path_inv_inv_source`, `path_inv_inv_target`, `path_trans_source_is_left_source`, `path_trans_target_is_right_target`, `path_trans_refl_right_target`, `path_trans_refl_left_source`, `path_eq_symmetric`, `path_eq_transitive`, `path_eq_congruence_succ`, `succ_injective`, `zero_neq_succ` |

### Algebraische Codierung (`core.math.coding`) {#algebraic-coding-core-math-coding}

`core.math.coding` implementiert den perfekten binären `[7, 4, 3]`-Hamming-Code
über `F_2` mit reiner Bitarithmetik zusammen mit seinem Gewichts-3-Stratum — der
Sieben-Geraden-Fano-Ebene `PG(2, 2)`. Wörter sind `Int`-Bitmasken, bei denen
Koordinate `j ∈ 1..=7` dem Bit `j - 1` entspricht und Spalte `j` der
Prüfmatrix `H` gleich `binary(j)` ist, sodass das Syndrom eines
Einzelbitfehlers an Koordinate `j` genau `j` beträgt.

| Element | Signatur / Wert | Semantik |
| --- | --- | --- |
| `HAMMING7_H1`, `HAMMING7_H2`, `HAMMING7_H3` | `0b1010101`, `0b1100110`, `0b1111000` | Zeilenmasken der Prüfmatrix des `[7, 4]`-Hamming-Codes |
| `hamming_weight` | `fn(w: Int{>= 0}) -> Int` | Schleifenfreier SWAR-Population-Count (`result >= 0`) |
| `word_parity` | `fn(w: Int{>= 0}) -> Int` | Gewicht modulo 2 (`0` oder `1`) |
| `hamming_syndrome` | `fn(w: Int{>= 0, < 128}) -> Int` | `0` auf Codewörtern oder Koordinate `1..=7` des eindeutigen nächsten Einzelbitfehlers |
| `hamming_is_codeword` | `fn(w: Int{>= 0, < 128}) -> Bool` | `true` genau dann, wenn `hamming_syndrome(w) == 0` |
| `hamming_correct` | `fn(w: Int{>= 0, < 128}) -> Int` | Korrigiert jeden Einzelbitfehler (Identität auf Codewörtern) |
| `hamming_encode` | `fn(data: Int{>= 0, < 16}) -> Int` | Systematischer Encoder, der `d0..d3` auf Koordinaten `3, 5, 6, 7` und Paritätsbits auf `1, 2, 4` platziert |
| `hamming_decode_data` | `fn(w: Int{>= 0, < 128}) -> Int` | Extrahiert das 4-Bit-Datennibble (`0..15`) aus einem Codewort |
| `hamming_codewords` | `fn() -> List<Int>` | Alle 16 Codewörter in aufsteigender Reihenfolge |
| `fano_lines` | `fn() -> List<Int>` | Sieben Fano-Geraden von `PG(2, 2)` als 7-Bit-Codewortmasken mit Gewicht 3 |
| `fano_lines_points` | `fn() -> List<List<Int>>` | Sieben Fano-Geraden als 3-Punkt-Teilmengen `{p, (p + 1) % 7, (p + 3) % 7}` von `{0..6}` |

Bewiesene Theoreme (`proof by auto`) in `core.math.coding`:
`hamming7_perfect_tiling` (Radius-1-Kugeln um die 16 Codewörter überdecken
alle 128 7-Bit-Wörter eindeutig) und `hamming7_weight_census` (exakte
Gewichtsverteilung `1, 0, 0, 7, 7, 0, 0, 1`).

```verum
mount core.math.coding.{
    hamming_correct,
    hamming_decode_data,
    hamming_encode,
    hamming_syndrome,
};

fn hamming_roundtrip() {
    let cw = hamming_encode(0b1011);
    let flipped = cw ^ (1 << 4);            // Koordinate 5 kippen
    assert_eq(hamming_syndrome(flipped), 5);
    let repaired = hamming_correct(flipped);
    assert_eq(repaired, cw);
    assert_eq(hamming_decode_data(repaired), 0b1011);
}
```

### Kategorielle Modelle und Gesetzesnachweise {#categorical-models-and-law-evidence}

Eine `InfinityCategory` deklariert ihren Objekttyp `Object`, ihren Pfeiltyp
`Arrow` und die reinen Endpunktoperationen `source` und `target`. Für
`p: &F` mit `F: InfPresheaf<C>` ist `p.sections(c)` der Typ der Schnitte dieser
Prägarbe am Objekt `c`. Die Einschränkung entlang `f: C.Arrow` nimmt einen
Schnitt vom Typ `p.sections(C.target(f))` und gibt einen vom Typ
`p.sections(C.source(f))` zurück. Ein Schnitt aus einer anderen Prägarbe oder
von einem anderen Endpunkt benötigt den Nachweis, dass die beiden Typen
übereinstimmen.

Ein Situs paart eine Kategorie mit einer Topologie auf dieser Kategorie. Gegeben
`category: C` und `topology: J` mit `J: GrothendieckTopology<C>`, konstruiert
`Site.new(category, topology)` ein `Site<C, J>`. Seine Methoden `category()` und
`topology()` leihen die übergebenen Werte aus. Auf einer Kategorie mit einem
Objekt und seinem Identitätspfeil verlangt beispielsweise die gröbste Topologie,
dass das Sieb die Identität enthält. Die Topologie, in der jedes Sieb überdeckt,
akzeptiert auch das leere Sieb.

Das terminale Modell `point_simplicial_set()` implementiert `InfinityTopos` mit
einem Objekt und einem Pfeil, beide vom Typ `()`. Seine Prägarben-Präsentation
verwendet die leere Kategorie. In jedem Grad entspricht die einzige leere Familie
von Komponenten dem konstanten Simplex am Knoten null. Das Bilden einer Seite
(Face) oder Entartung (Degeneracy) weist einen Simplex an einem anderen Knoten
zurück. Auf diesem Modell gibt `is_presentable()` `true` zurück, und
`is_cocartesian_closed()` prüft die beiden Kompositionen aus Auswertung und
Transposition auf dem eindeutigen Pfeil. Beide Methoden geben `Bool` zurück.
[Terminales Punktmodell](https://github.com/verum-lang/verum/blob/main/core/math/examples.vr)

Ein `SheafInfinityTopos<C>`-Modell deklariert seine `Topology`, einen
Garbifizierungstyp für jede Prägarbe und einen darstellbaren Garbentyp für
seine Yoneda-Einbettung. Für ein `site: Site<C, X.Topology>` ruft
`construct_sheaf_topos<C, X>(site)` `X.from_site(site)` auf und gibt das vom
Aufrufer gewählte Modell `X` zurück.
[Garben- und Situs-Deklarationen](https://github.com/verum-lang/verum/blob/main/core/math/infinity_topos.vr)

Für geometrische Morphismen `f: X → Y` und `g: Y → Z` gibt
`compose_geometric(f, g)` einen Morphismus von `X` nach `Z` zurück. Der Aufruf
`apply_direct_image(&simplex)` wendet die direkten Wirkungen von `f` und dann
`g` an. Der Aufruf `apply_inverse_image(&simplex)` wendet die inversen
Wirkungen von `g` und dann `f` an. Die beiden mittleren Kategorien müssen
übereinstimmen. `id_geometric<X>()` liefert Identitätswirkungen, die das
Eingabe-Simplex bewahren. Die Bibliothek speichert die Adjunktions- und
Linksexaktheitsdeklarationen als Wahrheitswerte. Die Auswertung einer
Simplex-Abbildung prüft deren Wirkung an dieser Eingabe.
[Deklarationen geometrischer Morphismen](https://github.com/verum-lang/verum/blob/main/core/math/infinity_topos.vr)

[`core.math.category`](https://github.com/verum-lang/verum/blob/main/core/math/category.vr)
stellt `Category<Obj, Mor>` mit expliziten Objekt- und Morphismusträgern bereit.
`Mor` ist ein flacher Typ: `source` und `target` sind Operationen, keine
Indizes, die einschränken, welche Objekte ein Morphismus verbindet.
`compose(f, g)` bedeutet **g nach f**. Seine Signatur erzwingt nicht
`target(f) == source(g)`; ein allgemeines Modell muss diese Domänenbedingung
explizit behandeln.

Die Methoden `left_identity`, `right_identity` und `associativity` geben `Bool`
zurück. Sie sind diagnostische Abfragen. Protokollkonformität und ein
zurückgegebenes `true` begründen weder die universellen Kategoriegesetze noch
liefern sie Beweiswerte für den Kernel.

[`core.math.concrete_accessible`](https://github.com/verum-lang/verum/blob/main/core/math/concrete_accessible.vr)
stellt `TerminalCategory` bereit, welches `Category<(), ()>` implementiert. Es
hat ein Objekt und einen Pfeil, sodass jedes Paar von Pfeilen komponierbar ist.
Seine Identitäts-, Kompositions-, Quell- und Zieloperationen sind ausführbar;
die Gesetzesabfragen vergleichen aus diesen Operationen gebildete Ausdrücke.
Quellcode-Prüfung, ein generischer Kategorie-Konsument und
VBC-Serialisierung/-Ausführung erproben dieses konkrete Modell. Es ist keine
Implementierung von Set, Cat oder Top, und das Modul liefert keinen Zeugen für
universelle Zugänglichkeit oder die Grothendieck-Konstruktion.

[`core.math.accessible`](https://github.com/verum-lang/verum/blob/main/core/math/accessible.vr)
bewahrt die Träger in `AccessibleCategory<Obj, Mor, kappa>` und
`LambdaPresentable<Obj, Mor, C, lambda>`, wobei `C` `Category<Obj, Mor>`
implementieren muss. Das `underlying_object` eines präsentierbaren Objekts gibt
`Obj` zurück. Diese Schnittstellen formulieren Modellanforderungen; ihre
booleschen Abfragen sind keine Beweise für Regularität, Präsentierbarkeit oder
Zugänglichkeit. Als `axiom` geschriebene Deklarationen bleiben explizite
Annahmen.

[`core.math.category_finite`](https://github.com/verum-lang/verum/blob/main/core/math/category_finite.vr)
speichert endliche Präsentationen. Das Konstruieren von `FiniteCategory` oder
das Hinzufügen eines Tabelleneintrags zertifiziert nicht deren Gesetze. Seine
Nachschlage-APIs für Identität und Komposition geben für fehlende Einträge
leeren `Text` zurück, sodass Aufrufer einen fehlenden Eintrag nicht als
etablierte Identität oder Komposition interpretieren dürfen.

Der separate
[native Endlich-Kategorie-Prüfer](https://github.com/verum-lang/verum/blob/main/crates/verum_types/src/category_algebra.rs)
validiert einen Schnappschuss einer endlichen Präsentation. Er verlangt eine
Identität für jedes Objekt und eine Komposition für jedes komponierbare Paar,
prüft Endpunkte und prüft Identitäts- und Assoziativitätsgleichungen. Er prüft
auch gespeicherte Tabelleneinträge erneut, einschließlich derer, die durch das
Ersetzen eines Morphismus betroffen sind. Dieser Prüfer wird von der
Verum-Präsentations-API nicht automatisch aufgerufen, und der Erfolg bei einem
aufgezählten endlichen Modell beweist keine Aussage über eine unendliche
Kategorie.

### ∞-Topos-Grundlagen {#topos-foundations}

Das oberste Modul `core.math` re-exportiert `OrthomodularLattice` aus
`core.math.algebra`, `MeasurableSpace` aus `core.math.analysis` und
`SymmetricMonoidalCategory` aus `core.math.category`.

- **`quantum_logic`** — `EpistemicHilbertSpace`, Maß, Kommutator.
- **`giry`** — `ProbabilityMeasure`, Giry-Monade, `LlmOracle`.
  Verwenden Sie `FunctorProposal.new(name, log_prob)`, um Scores in
  Vokabularreihenfolge anzugeben. `softmax_probs(&proposals)` des Orakels gibt
  eine Wahrscheinlichkeit pro Vorschlag in derselben Reihenfolge zurück. Bei
  Temperatur 2 ergeben Scores von `2 * ln(3)`, null und negativer Unendlichkeit
  Wahrscheinlichkeiten von 0,75, 0,25 und null. Negative Unendlichkeit maskiert
  einen Vorschlag. Eine leere Liste erzeugt eine leere Liste. Eine nichtleere
  Liste muss mindestens einen endlichen Score enthalten. Die Methode weist NaN
  und positive Unendlichkeit zurück, und das Orakel erfordert eine positive
  endliche Temperatur.
- **`epistemic`** — endliche Behauptungsgraphen und Statusabdeckung.
  `Theory.is_covered_by(&witnesses)` akzeptiert eine Liste von Abbildungen von
  Claim-IDs auf `EpistemicStatus`. Jede Zielbehauptung muss in mindestens einer
  Abbildung auf oder über ihrem Status vorkommen. Verschiedene Abbildungen
  können verschiedene Behauptungen bezeugen. Ein leeres Ziel wird durch die
  leere Familie abgedeckt. Eine zurückgezogene Zielbehauptung benötigt weiterhin
  einen Zeugen unter ihrer eigenen ID.
  [Theorie- und Statusdeklarationen](https://github.com/verum-lang/verum/blob/main/core/math/epistemic.vr)

- **`cohesive`** — kohäsive Struktur: Π ⊣ Disc ⊣ Γ ⊣ coDisc.
- **`day_convolution`** — endliche Day-Faltung, die Yoneda-Einheit und
  `CognitiveExtension`.
- **`sdg`** — synthetische Differentialgeometrie: `D`, `TangentBundle`,
  `JetBundle`, `DifferentialForm`, `DeRhamComplex`, `SdgConnection`
  (`flat_connection`, `curvature`, `parallel_transport`) sowie die modalen
  Wrapper `ImModality` / `RhModality`.

#### Erwartungswerte und relative Entropie {#expectations-and-relative-entropy}

Ein `MeasuredSpace` stellt `integrate_reference` bereit, das eine skalare
Observable über sein Referenzmaß integriert. Verwenden Sie `Shared.new(space)`
einmal und übergeben Sie Klone dieses Handles an Dichten auf demselben
Referenzmaß. `ProbabilityMeasure.new(density, reference)` erfordert eine Dichte
vom Typ `fn(Float) -> NonNegative`, wobei `NonNegative` aus
`core.math.constants` stammt. Der Konstruktor prüft, dass die integrierte Masse
um höchstens `1e-12` von eins abweicht. `measure.expect(&observable)` gewichtet
die Observable mit der Dichte. Punkte mit Dichte null tragen null bei, selbst
wenn die Observable dort unendlich ist.

Geben Sie beispielsweise den Punkten 0 und 1 die Referenzgewichte 2 und 1. Die
Dichten `p = (1/8, 3/4)` und `q = (1/4, 1/2)` ergeben dann die
Wahrscheinlichkeiten `(1/4, 3/4)` und `(1/2, 1/2)`. Der Mittelwert von `p`
beträgt 0,75. Mit natürlichen Logarithmen liegt `kl_divergence(&p, &q)` bei etwa
0,130812 und die Umkehrung bei etwa 0,143841. Eine Menge mit positiver
`p`-Masse, auf der `q` verschwindet, ergibt positive Unendlichkeit.
`RadonNikodym.new(q, p)` liefert die Dichte von `p` relativ zu `q`, hier 0,5 an
Punkt 0 und 1,5 an Punkt 1. Der Konstruktor weist positive `p`-Masse auf einer
`q`-Nullmenge zurück. Seine Ableitung nimmt auf gemeinsamen Nullpunkten den
Wert null an.

Ein Dirac-Maß wertet die Observable an seinem Punkt aus. Konstruieren Sie
eines mit `giry_unit(reference, point)`, oder verwenden Sie
`measure.into_giry()` für eine Dichte. `giry_map(mu, f, target)` berechnet
Erwartungswerte durch Komposition der Observable mit `f`.
`giry_bind(mu, kernel)` integriert den bedingten Erwartungswert des Kernels
gegen `mu`. Konstruieren Sie den Kernel mit
`MarkovKernel.new(source, target, conditional)` unter Verwendung derselben
geteilten Quelle wie `mu`. Um zwei Kernel zu komponieren, teilen Sie das erste
Ziel mit der zweiten Quelle.

`core.math.quantum_logic.axiom_antitone(a, b)` und `axiom_orthomodular_law(a, b)`
akzeptieren ein `OrthomodularLattice` mit `PartialEq`. Beide leiten die Ordnung
aus `a.meet(b).eq(a)` ab. Wenn `a ≤ b`, prüft die erste `b⊥ ≤ a⊥` und die
zweite prüft `a ∨ (a⊥ ∧ b) = b`. Beide Implikationen gelten, wenn `a ≤ b`
falsch ist. `Bool2` und `Pow2` in `core.math.examples` stellen diese Gleichheit
bereit.

In `core.math.day_convolution` trägt `Presheaf<C>` das Schnittmengen-Handle
sowie Einschränkungs- und Funktorialitätsfunktionen für eine Basiskategorie
`C: Category<Int, Int>`. Rufen Sie `day_conv(base, f, g)` auf, um zwei
Prägarben auf dieser Kategorie zu paaren. Die fünf Argumente von `convolve` sind
die ausgeliehene Faltung, ein ausgeliehener Zeuge, der `SmcFull<C>`
implementiert, das Zielobjekt sowie zwei Funktionen, welche die Schnitte von `f`
und `g` an einem Objekt aufzählen. Für jeden Pfeil von `a ⊗ b` zum Ziel enthält
das Ergebnis ein `FactorizationTriple` pro Paar von Schnitten. Seine
öffentlichen Felder sind `obj_a`, `obj_b`, `mor`, `fa` und `gb`. Diese Liste ist
die freie Präsentation des Koendes. Die Berechnung des Koendes selbst erfordert
Quotientenbildung durch Umindizierung entlang von Morphismen.
[Deklarationen zur Day-Faltung](https://github.com/verum-lang/verum/blob/main/core/math/day_convolution.vr)

`cohesive_topos_data<H, M>` nimmt ein Modell entgegen, das
`CohesiveStructure<H>` implementiert, und sammelt dessen Basistopos, vier
Funktoren, drei komponierte Modalitäten und drei Adjunktionszeugen in einem
Record `CohesiveToposData<H>`. `differentially_cohesive_data<H, M>` nimmt ein
`DifferentiallyCohesive<H>`-Modell und schließt dessen drei infinitesimale
Modalitäten sowie zwei weitere Adjunktionen in `DifferentiallyCohesiveData<H>`
ein. Beide erfordern `H: InfinityTopos`. Das Modell liefert synchrone
Funktionen auf ganzzahligen Objekt-Handles.

`composed_apply<H>(&modality, &handle)` wendet die innere Funktion einmal an
und übergibt ihr Ergebnis an die äußere Funktion. Die Modalität behält ihren
deklarierten Umgebungstopos `H`. Wenn die innere Funktion vier addiert und die
äußere Funktion das Ergebnis verdreifacht, bildet die komponierte
Form-Modalität das Handle `5` auf `27` ab.
[Kohäsive Deklarationen](https://github.com/verum-lang/verum/blob/main/core/math/cohesive.vr)

Das Konstruieren transformierter Objekte und das Beweisen der Kohäsionsgesetze
für eine Nutzlast erfordert ein konkretes Umgebungsmodell und verifizierte
Vergleichsabbildungen. Die modalen Wrapper in `sdg` legen ihre zugrunde
liegenden Werte offen.
[SDG-Deklarationen](https://github.com/verum-lang/verum/blob/main/core/math/sdg.vr)

#### Endliche Čech-Überdeckungen {#finite-čech-covers}

`core.math.infinity_topos.compute_cech_nerve(&cover, target, max_level)` gibt
`Result<CechNerve, CechNerveError>` zurück. Auf Ebene `k` besteht eine
Komponente aus `k + 1` geordneten Positionen in der Überdeckung. Der Index
stellt die Ebenen 0 bis 5 dar und akzeptiert höchstens `MAX_CECH_COMPONENTS`
(1.000.000) Komponenten über die angeforderten Ebenen hinweg. Er prüft die
Anzahl, bevor er seine Kopie der Überdeckung allokiert. Einzelne Tupel
berechnet er auf Anfrage.

`component_count(level)` liefert die Anzahl der Tupel. `component(level,
ordinal)` gibt deren Mitglieder-Handles in lexikografischer Positionsreihenfolge
zurück. `face(level, ordinal, position)` entfernt eine Position, und
`degeneracy(level, ordinal, position)` wiederholt sie. Diese Operationen geben
`Maybe` zurück. Gleiche Handles an verschiedenen Positionen behalten separate
Ordinalzahlen. Für eine Überdeckung `[1001, -12]` bezeichnet Ordinalzahl 2 auf
Ebene 1 das Paar `[-12, 1001]`. Seine Seiten haben die Ordinalzahlen 0 und 1.

`check_descent(&restrictions, &local_sections, &nerve, candidate)` prüft einen
vorgeschlagenen globalen Ganzzahlschnitt einer endlichen mengenwertigen
Prägarbe. Stellen Sie eine `CechRestrictions`-Implementierung bereit, deren
`to_member` den Kandidaten auf ein Überdeckungsmitglied einschränkt. Ihre
Methoden `from_first` und `from_second` schränken die beiden lokalen Schnitte
auf dieselbe geordnete Überlappung ein. Eine nichtleere Überdeckung erfordert
Ebene 1. Die Prüfung vergleicht alle lokalen Schnitte und jede geordnete
Überlappung exakt. Ein Fehlschlag benennt die fehlenden Daten oder die erste
Abweichung. Erfolg verifiziert diesen Kandidaten. Die Existenz eines Schnitts
für jede passende Familie, Eindeutigkeit und höherer Abstieg (Descent) erfordern
zusätzliche mathematische Nachweise.

Aufrufer übergeben zuerst die Einschränkungsabbildungen und behandeln das von
`compute_cech_nerve` zurückgegebene `Result`, bevor der Kandidat geprüft wird.
[Deklarationen zu endlichen Čech-Überdeckungen](https://github.com/verum-lang/verum/blob/main/core/math/infinity_topos.vr)

### Verschiedenes {#miscellaneous}

- **`complex`** — komplexe Zahlen (`Complex<T>`).
- **`category_finite`** — Präsentationen endlicher Kategorien: Objekte,
  Morphismen, Identitäts- und Kompositionstabellen.
- **`bitvec`** — Bitvektoren fester Breite für verifizierte Hardware und Kryptografie.
- **`observational`** — observationale Typentheorie (`OttType`, `OttValue`, `OttEqResult`).
- **`examples`** — ausgearbeitete Referenzimplementierungen zu den Algebra-,
  Kategorie-, Simplizial- und Topologie-Ebenen.
- **`internal`** — `core.math.bytecode.FunctionBody` erzeugt verzweigungsfreien VBC für skalare Arithmetik, das Zählen von Bits und das Lesen von Tensormetadaten. `core.math.mlir.MLIRBuilder` erzeugt MLIR für skalare Operationen. `emit` leitet den Ergebnistyp ab und `emit_typed` prüft den angeforderten Typ. Vor dem Anfügen einer Anweisung prüft jeder Builder die Typen der Operanden und ihre Zugehörigkeit zum Builder. `finish` gibt die Bytes oder den Modultext zurück, ohne den erzeugten Code auszuführen.

  In `core.math.internal` sucht `ffi_symbol` in den übergebenen `FFIExport`-Einträgen nach der exakten Kombination aus Bibliotheks- und Symbolnamen. Bei keinem oder mehreren Treffern gibt die Funktion einen Fehler zurück. `ffi_call_raw` prüft die Anzahl der Argumente vor dem Aufruf des registrierten Adapters. Der Adapter nimmt null bis drei `USize`-Argumente entgegen und gibt einen `USize`-Wert zurück. Die Suche lädt keine Bibliothek und interpretiert keine Ganzzahl als Funktionsadresse.

  `copy_bytes` und `fill_bytes` prüfen vor dem ersten Schreibzugriff den gesamten Bereich. Verwenden Sie `copy_bytes_within`, wenn sich die Bereiche innerhalb desselben veränderbaren Byte-Slices überlappen. `compare_bytes` vergleicht die Bytes als vorzeichenlose Zahlen und berücksichtigt auch Nullbytes. Bei ungültigen Bereichen geben die Funktionen `Result.Err(ByteSpanError)` zurück.

  `Value.from_int(n)` gibt einen `IntegerValue` zurück. Ganze Zahlen, die sich mit Vorzeichen in 48 Bit darstellen lassen, passen direkt in ein VBC-Wort. Für Werte außerhalb dieses Bereichs besitzt `IntegerValue` einen eigenen `I64`. `to_int()` liefert die ursprüngliche Zahl zurück. Ein Index in eine Tabelle der virtuellen Maschine ist als direkt kodiertes VBC-Wort ungültig.

- **`simple` / `advanced`** — Komfort-API / feingranulare API.
  `core.math.advanced.Workspace.from_buffer(&mut bytes, first, length)` leiht
  einen Bereich einer bestehenden `List<Byte>` aus. Es gibt
  `Maybe.Some(workspace)` zurück, wenn der Bereich in die initialisierte Liste
  passt und seine Bytes aufeinanderfolgende Adressen belegen. Ein leerer
  Bereich ist gültig. Positionen außerhalb der Grenzen und nichtleere Spannen
  aus wortgroßen Byte-Slots geben `Maybe.None` zurück. Der Workspace nutzt den
  übergebenen host-adressierbaren Speicher.

  `workspace.alloc(size, alignment)` gibt einen veränderlichen Slice von genau
  `size` Bytes zurück. Die Ausrichtung (Alignment) ist eine positive Zweierpotenz,
  gemessen an der tatsächlichen Speicheradresse einschließlich der Startposition
  eines Sub-Slices. Unzureichender Platz und ungültige Ausrichtung geben
  `Maybe.None` zurück und bewahren den Cursor. Eine Null-Byte-Anfrage kann
  Ausrichtungs-Padding verbrauchen. Leerer Speicher ohne Byte-Adresse
  unterstützt Ausrichtung eins. `capacity()` meldet die ursprüngliche Länge,
  `used()` schließt Padding ein und `remaining()` meldet den noch verfügbaren
  Platz. Nach der letzten Verwendung eines zurückgegebenen Slices macht `reset()`
  den gesamten Puffer wieder verfügbar und bewahrt seinen Inhalt.

  Um aufeinanderfolgende Reservierungen vorzunehmen, übergeben Sie den
  Workspace an eine Funktion, die `&mut Workspace` nimmt. Ein zweites direktes
  `alloc` auf einem lokalen Workspace, der aus `Maybe.Some` extrahiert wurde,
  kann selbst nach der letzten Verwendung des ersten Slices `E312` melden.
- **`tactics`** — Taktiken-Bibliothek für Beweisautomatisierung.

---

## Grundlagen- und Framework-Pakete {#foundational-and-framework-packages}

Neben den Ebenen für wissenschaftliches Rechnen und reine Mathematik beherbergt
`core.math` vier Unterverzeichnisse sowie eine Reihe von Top-Level-MSFS- und
Diakrisis-Modulen zur formalen Metaklassifikation, Beweisgrenzenprüfung und
framework-übergreifenden Interoperation.

:::info{title="Unterscheidung zwischen bewiesenen Theoremen und @framework-Axiomen"}
Module in diesem Zweig kombinieren zwei verschiedene Arten von Deklarationen:

- **Bewiesene `theorem`-Deklarationen** werden durch Verums
  Verifikations-Stack entladen (`proof by auto`, `proof by cubical` usw.) und
  führen über die von ihnen zitierten Symbole hinaus keine neuen externen
  Annahmen ein.
- **`@framework(<corpus>, "<citation>")`-`axiom`-Deklarationen** sind
  explizite Postulate der Vertrauensgrenze, die Ergebnisse aus der externen
  mathematischen Literatur zitieren. Jede transitive Abhängigkeit von einem
  `@framework`-Axiom wird in Beweiszertifikaten festgehalten und über
  `verum audit --framework-axioms` aufgelistet.
:::

### Unterverzeichnisse unter `core/math/` {#subdirectories-under-core-math}

| Unterverzeichnis | Ring | Inhalt | Bewiesene Theoreme vs. `@framework`-Axiome |
| --- | --- | --- | --- |
| `frameworks/` | Ring 5 (`frameworks.msfs.key_symbols` in Ring 2) | Externe Zitierpakete: `lurie_htt`, `schreiber_dcct`, `connes_reconstruction`, `petz_classification`, `arnold_catastrophe`, `baez_dolan`, `diakrisis` (Metaklassifikator), `diakrisis_biadjunction`, `diakrisis_stack_model`, `diakrisis_extensions`, `diakrisis_acts`; geschachtelte Unterverzeichnisse `owl2_fs/` (W3C OWL 2 Direct Semantics über `types`, `count`, `object_property`, `data_range`, `class_expr`, `class_axiom`, `object_property_axiom`, `data_property_axiom`, `datatype_definition`, `key`, `assertion`), `msfs/` (`baseline`, `key_symbols`, `self_containment`, `strcat`, `axis_surface`), `bounded_arithmetic/` (`v_0`, `v_1`, `s_2_1`, `v_np`, `v_ph`, `i_delta_0`); sowie der Laufzeitkatalog `registry` (`FrameworkClass`, `FrameworkRecord`, `FrameworkRegistry`, `populate_canonical_standard`, `populate_diakrisis_extensions`, `populate_msfs_catalogue`, `populate_bounded_arithmetic_family`, `populate_full_canonical`, `registry_meta_classifier_unique`). | Fast ausschließlich `@framework`-Axiome gepaart mit reinen Laufzeit-Registry-Hilfsfunktionen (`registry.vr`). |
| `foundations/` | Ring 5 | `self_recognition` — zeugenparametrisiertes Spiegelbild der Kernel-Regeln von Verum (`k_refine_depth_strict_comprehension`, `k_univ_predicative_hierarchy`, `k_pos_strict_positivity_blocks_berardi`, `k_norm_strong_normalisation_under_prop_axioms`, `k_fwax_prop_only_admission`, `k_adj_unit_identity`, `k_adj_counit_identity`, `ladder_nu_strict_monotonicity`, `articulation_hygiene_no_overlap`). | Ausschließlich `@framework(diakrisis, ...)`-Axiome (keine bewiesenen `theorem`-Deklarationen). |
| `rich_s/` | Ring 2 | Träger vernünftiger reicher Metatheorien `(R1)`–`(R5)` (`conditions`: `RichS`, `RobinsonQInterpretation`, `ModelInU2`, `GodelCoding`, `AccessibilityWitness`, `LambekScottAdjunction`), kanonische Vertreter (`examples`: ZFC, NBG, MLTT, CIC, HoTT, Cubical HoTT, linear+!, Eff, Lurie-∞-Topos, kohäsiv, NCG, motivisch) sowie Unabhängigkeits-Gegenzeugen (`non_examples`). | Ausschließlich `@framework(msfs, ...)`-Axiome. |
| `s_definable/` | Ring 2 | Klasse `S_S` der S-definierbaren Strukturen (`class_s_s`: `SSMembership`, `RefinedSSMembership`), Axiome und Träger zu Lemma 3.4 (`axioms`, `lemma_3_4`: `FormallySDefinable`) sowie `theorems`. | Gemischt: `class_s_s` und `axioms` deklarieren `@framework(msfs, ...)`-Axiome; `lemma_3_4.vr` re-exportiert diese Axiome und beweist `msfs_lemma_3_4_outputs_in_s_s_global`; `theorems.vr` beweist `msfs_ss_local_implies_global`, `msfs_ss_either_flag_implies_global` sowie `msfs_refined_ss_depth_nonneg`. |

### Top-Level-Diakrisis- und MSFS-Module {#top-level-diakrisis-and-msfs-modules}

| Modul | Ring | Zentrale Typen & ausführbare Träger | Grenze zwischen bewiesenem `theorem` und `@framework`-`axiom` |
| --- | --- | --- | --- |
| `core.math.strata` | Ring 2 | `MathObject`, `Stratum` (`L_Fnd`, `L_Cls`, `L_Cls_top`, `L_Abs`), `math_stratum_tag`, konstruktive Zeugen (`StratumDefinabilityWitness`, `StratumMembershipWitness`, `StratumExclusionWitness`, `EmptyStratumRefutation`, `NonCollapseWitness`, `StrictInclusionWitness`, `ConcreteStrictInclusionWitness`, `infty_cosmoi_no_max1_witness`, `strata_non_vacuity_witness`) | Ausschließlich `@framework(msfs, ...)`-Axiome (Proposition 2.2 / 2.3 und Widerlegung `L_Abs = ∅`) |
| `core.math.stack_model` | Ring 3 | `Universe`, `universe_as_text`, `universe_eq`, `universe_lt`, `StackArticulation` | Ausschließlich `@framework(diakrisis, ...)`-Axiome (Universumsaufstieg `κ_1 → κ_2`, Drake-Reflektion, Nicht-Darstellbarkeit, scharfe Schranke zweier Unerreichbarer) |
| `core.math.meta_cls` und `core.math.meta_cls_theorems` | Ring 2 | `MetaClsWitness`, `MetaClsTopWitness`, `CanonicalMaxClassifierWitness`, `CanonicalPhiFWitness`, `EssentialSurjectivityPhiFWitness`, `FullFaithfulPhiFWitness`, `WhiteheadLiftWitness`, `MetaCategoricityWitness`, `StructuralMultiplicityWitness` | Geteilt: `meta_cls.vr` deklariert `@framework(msfs, ...)`-Schrittaxiome; `meta_cls_theorems.vr` beweist `msfs_theorem_9_3_meta_categoricity_full`, `msfs_theorem_9_4_structural_multiplicity_full` und `msfs_theorem_9_6_meta_classification_stabilization_full` als `theorem`e über diesen Zeugen |
| `core.math.syn_mod_axioms` und `core.math.syn_mod` | Ring 2 | Kategorielle Träger `Syn(F)` / `Mod(F)` und Zugänglichkeitsbrücke | Geteilt: `syn_mod_axioms.vr` deklariert `@framework(msfs, ...)`-Axiome; `syn_mod.vr` beweist `msfs_definition_3_3_o2_via_accessibility` und `syn_mod_lemma_3_4_steps_2_3` als `theorem`e |
| `core.math.absolute_layer` | Ring 2 | `FSWitness`, `Pi4Witness`, `Pi3MaxWitness`, `RefinedLAbsWitness`, `sample_fs_non_vacuity_witness` | Ausschließlich `@framework(msfs, ...)`-Axiome (Definition 4.4 und AFN-T-Schrittbrücken) |
| `core.math.dual_absolute_layer` und `core.math.dual_absolute_layer_theorems` | Ring 2 | `DualConditionFS`, `DualConditionPi4`, `DualConditionPi3Max`, `DualLAbsCandidate`, `AcOcMoritaDualityWitness` und Zeugen-Schrittprotokolle | Geteilt: `dual_absolute_layer.vr` deklariert `@framework(msfs, ...)`-Axiome; `dual_absolute_layer_theorems.vr` beweist `msfs_theorem_10_4_ac_oc_morita_duality_full` als `theorem` |
| `core.math.diakrisis_primitive` | Ring 2 | `DiakrisisPrimitive`, `RefinedDiakrisisPrimitive`, `CanonicalDiakrisisPrimitive`, `canonical_diakrisis_primitive`, `canonical_refined_diakrisis_primitive` | Bewiesenes `theorem` (`diakrisis_refined_t_alpha_rank_nonneg`); null `axiom`-Deklarationen |
| `core.math.open_question` | Ring 2 | `OpenQuestionStatus` (`OqClosed`, `OqOpen`, `OqClosedByLP`), `OpenQuestion`, `ConcreteOpenQuestion`, `open_question_is_closed_status`, `open_question_is_open_status`, `msfs_open_question_q1`..`q5`, `msfs_open_questions_registry` | Bewiesenes `theorem` (`open_question_status_dichotomy`); null `axiom`-Deklarationen |

---

## Siehe auch {#see-also}

- **[simd](/de/docs/stdlib/simd)** — SIMD-Vektoren, die `math.tensor` unter der Haube verwendet.
- **[intrinsics](/de/docs/stdlib/intrinsics)** — rohe CPU/GPU-Primitive.
- **[theory_interop](/de/docs/stdlib/theory-interop)** — Theorie-Registry, Übersetzung, Kohärenzprüfung und MSFS-Koordinaten, die `math.infinity_topos`, `math.kan_extension` und `math.giry` konsumieren.
- **[action](/de/docs/stdlib/action)** — DC-seitige Enactments und Kleisli-Monaden-Katalog gepaart mit `core.math`.
- **[architecture](/de/docs/stdlib/architecture)** — `@arch_module`-Fundament und MSFS-Strata-Annotationen.
- **[proof](/de/docs/stdlib/proof)** — Beweiszertifikate, die Verpflichtungen des Mathematik-Moduls verifizieren.
- **[Verifikation → Kubisch & HoTT](/de/docs/verification/cubical-hott)** — kubische Pfadtypen, die durch `math.hott` und `math.hott_theorems` modelliert werden.
- **[Verifikation → Framework-Axiome](/de/docs/verification/framework-axioms)** — Prüfung von `@framework`-Postulaten in `core.math.frameworks`.
