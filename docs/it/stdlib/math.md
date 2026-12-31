---
sidebar_position: 1
title: math
description: Stack matematico a livelli — libm, algebra lineare, analisi numerica, tensori, autodiff, reti neurali, SSM, agenti, matematica pura.
status: partial
status_detail: "I test di conformità dell'interprete passano per core-tests/math/{integers, random, agent, big_uint, bitvec, linalg, observational, strata} (complete), mentre i sottoalberi di calcolo scientifico (inclusi advanced, autodiff, checked, complex, internal, tensor), reti neurali/SSM/agenti, matematica pura e ∞-topos (absolute_layer, algebra, analysis, category, cohesive, cubical, day_convolution, diakrisis_primitive, dual_absolute_layer, fibration, giry, graph, hott, infinity_category, infinity_topos, kan_extension, logic, model_category, operad, quantum_logic, sdg, simplicial, topology) e framework fondazionali (arnold_catastrophe, baez_dolan, connes_reconstruction, diakrisis, lurie_htt, msfs, owl2_fs, petz_classification, registry, schreiber_dcct) dispongono di copertura parziale nell'interprete; la parità AOT nativa è tracciata separatamente."
locale: "it"
canonicalId: "stdlib/math"
canonicalSha256: "7f543f8082c00c46"
slug: "/it/docs/stdlib/math"
---

# `core.math` — Matematica {#core-math-mathematics}

`core.math` è la libreria matematica a livelli di Verum: uno stack di calcolo
scientifico a 10 livelli affiancato da un ramo di matematica pura, ∞-topos e
framework fondazionali. È priva di libm — ogni routine scalare, trascendente e
di algebra lineare è implementata in Verum direttamente sopra gli intrinseci della
CPU.

- **Livelli ad anello (ring)** (`core/rings.toml`):
  - **Ring 2 (`data`)**: stack matematico di base (`core.math` e
    `core.math.frameworks.msfs.key_symbols`).
  - **Ring 3 (`runtime`)**: sottomoduli ponte verso il runtime e i vettori
    (`core.math.distributed`, `core.math.random_vec`,
    `core.math.stack_model`).
  - **Ring 5 (`domain`)**: cataloghi esterni di assiomi di framework e
    autoriconoscimento (`core.math.frameworks`, `core.math.foundations`).
- **Percorsi di mount:** `core.math` riesporta gli elementi di uso comune dai
  Livelli 0–7, oppure puoi importare direttamente singoli sottomoduli (come
  `core.math.linalg`, `core.math.calculus`, `core.math.big_uint`,
  `core.math.coding`, `core.math.hott` o `core.math.frameworks`).
- **Quando scegliere `core.math` rispetto alle alternative:** usa `core.math.simple`
  per helper di comodità per tensori e addestramento, `core.math.advanced` per
  tiling esplicito, buffer e kernel CPU personalizzati, `core.simd` per corsie
  SIMD portabili grezze e `core.random` per la generazione pseudocasuale scalare
  o crittograficamente sicura.

## Scegliere un dominio di `core.math` {#choosing-a-math-domain}

| Carico di lavoro | Inizia con | Ring | Punti di ingresso tipici |
|---|---|---|---|
| Matematica scalare, aritmetica intera, interi grandi, vettori di bit | `constants`, `elementary`, `integers`, `ieee754`, `big_uint`, `bitvec` | Ring 2 | `f64_decompose`, `BigUint`, divisione euclidea/floor/ceil |
| Vettori, matrici, decomposizioni, calcolo numerico | `linalg`, `calculus`, `complex` | Ring 2 | Operazioni su matrici, trasposta, integrazione/derivazione numerica |
| Tensori, differenziazione automatica, reti neurali, SSM | `tensor`, `autodiff`, `differentiable`, `nn`, `ssm`, `gpu` | Ring 2 | `DynTensor`, autodiff forward/reverse, layer |
| Operazioni collettive distribuite e PRNG vettoriale | `distributed`, `random_vec` | Ring 3 | Metadati collettivi, RNG vettoriale divisibile |
| Matematica pura, HoTT/cubical, ∞-topos e assiomi di framework | `algebra`, `category`, `hott`, `cubical`, `infinity_topos`, `frameworks/*` | Ring 2 / Ring 5 | Cammini, fibrazioni, teorie epistemiche, OWL 2 FS |

## Avvio rapido {#quick-start}

Monta direttamente un sottomodulo mirato — qui `core.math.integers` per la divisione euclidea/floor e le operazioni di teoria dei numeri:

```verum
mount core.math.integers.{div_floor, div_euclidean, mod_euclidean, gcd};

fn main() {
    assert_eq(div_floor(-7, 3), -3);
    assert_eq(div_euclidean(-7, 3), -3);
    assert_eq(mod_euclidean(-7, 3), 2);
    assert_eq(gcd(48, 18), 6);
}
```

## Stato dei moduli {#module-status}

Ciascun modulo `core.math.*` verificato traccia la propria conformità in
`core-tests/math/` secondo la
[convenzione sullo stato condivisa](./status-convention.md#status-keywords):

| Modulo | Stato | Suite di conformità |
|---|---|---|
| `integers.vr` | **complete** | [core-tests/math/integers](https://github.com/verum-lang/verum/tree/main/core-tests/math/integers) — varianti `DivMode`, divisione euclidea/floor/ceil, MCD/mcm e aritmetica modulare |
| `random.vr` | **complete** | [core-tests/math/random](https://github.com/verum-lang/verum/tree/main/core-tests/math/random) — costruzione di `RandomKey` e operazioni su chiavi PRNG divisibili |
| `agent.vr` | **complete** | [core-tests/math/agent](https://github.com/verum-lang/verum/tree/main/core-tests/math/agent) — `AgentRole` e primitive di stato degli agenti |
| `big_uint.vr` | **complete** | [core-tests/math/big_uint](https://github.com/verum-lang/verum/tree/main/core-tests/math/big_uint) — aritmetica senza segno a precisione arbitraria `BigUint` |
| `bitvec.vr` | **complete** | [core-tests/math/bitvec](https://github.com/verum-lang/verum/tree/main/core-tests/math/bitvec) — costruttori e operazioni su vettori di bit a larghezza fissa |
| `linalg.vr` | **complete** | [core-tests/math/linalg](https://github.com/verum-lang/verum/tree/main/core-tests/math/linalg) — trasposizione di matrici e superficie dati dell'algebra lineare |
| `observational.vr` | **complete** | [core-tests/math/observational](https://github.com/verum-lang/verum/tree/main/core-tests/math/observational) — superficie `OttType` della teoria dei tipi osservazionale |
| `strata.vr` | **complete** | [core-tests/math/strata](https://github.com/verum-lang/verum/tree/main/core-tests/math/strata) — varianti e tag `Stratum` di stratificazione MSFS |
| `tensor.vr` | **partial** | [core-tests/math/tensor](https://github.com/verum-lang/verum/tree/main/core-tests/math/tensor) — span di byte, vettori interi, ownership dell'archiviazione, cast, viste con stride e limiti su interprete e AOT |
| `ieee754_deterministic.vr` | **partial** | [core-tests/math/ieee754_deterministic](https://github.com/verum-lang/verum/tree/main/core-tests/math/ieee754_deterministic) — confronti esatti bit a bit per `exp`, `exp2`, `expm1`, `ln` e `log2` |
| `autodiff.vr` | **partial** | [core-tests/math/autodiff](https://github.com/verum-lang/verum/tree/main/core-tests/math/autodiff) — sottoinsieme di differenziazione automatica forward/reverse |
| `distributed.vr` | **partial** | [core-tests/math/distributed](https://github.com/verum-lang/verum/tree/main/core-tests/math/distributed) — tipi e metadati per la comunicazione collettiva |
| `simple.vr` | **partial** | [core-tests/math/simple](https://github.com/verum-lang/verum/tree/main/core-tests/math/simple) — estremi con segno, pareggi e grandezze sotto interprete e AOT |
| `checked.vr` | **partial** | [core-tests/math/checked](https://github.com/verum-lang/verum/tree/main/core-tests/math/checked) — `CheckedResult` e operazioni `Int64` checked/saturating |
| `category_finite.vr` | **partial** | [core-tests/math/category_finite](https://github.com/verum-lang/verum/tree/main/core-tests/math/category_finite) — categorie finite, oggetti, morfismi e ricerca di composizione |
| `advanced.vr`, `bits.vr`, `bytecode.vr`, `coding.vr`, `complex.vr`, `concrete_accessible.vr`, `constants.vr`, `examples.vr`, `ffi.vr`, `internal.vr`, `mlir.vr`, `tactics.vr` | **partial** | [core-tests/math/advanced](https://github.com/verum-lang/verum/tree/main/core-tests/math/advanced), [core-tests/math/bits](https://github.com/verum-lang/verum/tree/main/core-tests/math/bits), [core-tests/math/bytecode](https://github.com/verum-lang/verum/tree/main/core-tests/math/bytecode), [core-tests/math/coding](https://github.com/verum-lang/verum/tree/main/core-tests/math/coding), [core-tests/math/complex](https://github.com/verum-lang/verum/tree/main/core-tests/math/complex), [core-tests/math/concrete_accessible](https://github.com/verum-lang/verum/tree/main/core-tests/math/concrete_accessible), [core-tests/math/constants](https://github.com/verum-lang/verum/tree/main/core-tests/math/constants), [core-tests/math/examples](https://github.com/verum-lang/verum/tree/main/core-tests/math/examples), [core-tests/math/ffi](https://github.com/verum-lang/verum/tree/main/core-tests/math/ffi), [core-tests/math/internal](https://github.com/verum-lang/verum/tree/main/core-tests/math/internal), [core-tests/math/mlir](https://github.com/verum-lang/verum/tree/main/core-tests/math/mlir), [core-tests/math/tactics](https://github.com/verum-lang/verum/tree/main/core-tests/math/tactics) |
| `differentiable.vr`, `gpu.vr`, `guardrails.vr`, `nn.vr`, `rag.vr`, `random_vec.vr`, `ssm.vr` | **partial** | [core-tests/math/differentiable](https://github.com/verum-lang/verum/tree/main/core-tests/math/differentiable), [core-tests/math/gpu](https://github.com/verum-lang/verum/tree/main/core-tests/math/gpu), [core-tests/math/guardrails](https://github.com/verum-lang/verum/tree/main/core-tests/math/guardrails), [core-tests/math/nn](https://github.com/verum-lang/verum/tree/main/core-tests/math/nn), [core-tests/math/rag](https://github.com/verum-lang/verum/tree/main/core-tests/math/rag), [core-tests/math/random_vec](https://github.com/verum-lang/verum/tree/main/core-tests/math/random_vec), [core-tests/math/ssm](https://github.com/verum-lang/verum/tree/main/core-tests/math/ssm) — portatori differenziabili, descrittori GPU, protocollo neurale `Module`, primitive RAG/guardrail/SSM e PRNG vettoriale |
| `absolute_layer.vr`, `accessible.vr`, `algebra.vr`, `analysis.vr`, `category.vr`, `cohesive.vr`, `cubical.vr`, `day_convolution.vr`, `diakrisis_primitive.vr`, `dual_absolute_layer.vr`, `epistemic.vr`, `fibration.vr`, `giry.vr`, `graph.vr`, `hott.vr`, `infinity_category.vr`, `infinity_topos.vr`, `kan_extension.vr`, `logic.vr`, `meta_cls.vr`, `model_category.vr`, `open_question.vr`, `operad.vr`, `quantum_logic.vr`, `sdg.vr`, `simplicial.vr`, `stack_model.vr`, `syn_mod_axioms.vr`, `topology.vr`, `rich_s/conditions`, `s_definable/class_s_s` | **partial** | Suite di matematica pura, ∞-topos e categoriali in [core-tests/math](https://github.com/verum-lang/verum/tree/main/core-tests/math) che coprono strutture algebriche/topologiche/analitiche, cammini HoTT/cubici, modalità coesive, estensioni di Kan, convoluzione di Day, matrici di densità della logica quantistica, protocolli simpliciali/di modello/∞-categoria/∞-topos, sigma-algebre di Giry, geometria differenziale sintetica e testimoni portatori epistemici/Diakrisis/MSFS |
| `frameworks/*` (`arnold_catastrophe`, `baez_dolan`, `connes_reconstruction`, `diakrisis`, `lurie_htt`, `msfs/{baseline, key_symbols, self_containment, strcat}`, `owl2_fs/{mod, count, types}`, `petz_classification`, `registry`, `schreiber_dcct`) | **partial** | Suite portatrici di assiomi di framework in [core-tests/math/frameworks](https://github.com/verum-lang/verum/tree/main/core-tests/math/frameworks) che coprono classificazione delle catastrofi, tag epistemici, generi/conteggi OWL 2 FS, unicità del registro canonico dei framework e protocolli di testimoni categoriali/geometrici |

## Panoramica dei livelli {#layer-overview}

I sottomoduli piatti in `core/math/` sono singoli file `.vr` (senza `/` finale);
solo `frameworks/`, `foundations/`, `rich_s/` e `s_definable/` sono
sottodirectory.

```text
Livello 9  Agenti, guardrail e RAG              agent  guardrails  rag
Livello 8  Modelli a spazio di stato e distr.   ssm  distributed (Ring 3)
Livello 7  Reti neurali                         nn
Livello 6  Differenziazione automatica          differentiable  autodiff
Livello 5  GPU / acceleratori                   gpu
Livello 4  Sistema tensoriale                   tensor
Livello 3  Analisi numerica e casuali vettor.   calculus  random_vec (Ring 3)  (PRNG scalare: core.random.deterministic)
Livello 2  Algebra lineare (stile BLAS)         linalg
Livello 1  Matematica scalare                   constants  elementary  hyperbolic  special
Livello 0  Fondamenta                           ieee754  ieee754_deterministic  integers  bits  checked  libm  big_uint
```

**Matematica pura:** `algebra`, `category`, `category_finite`,
`accessible`, `concrete_accessible`, `topology`, `analysis`,
`analysis_axioms`, `logic`, `hott`, `hott_theorems`, `cubical`,
`simplicial`, `infinity_category`, `infinity_topos`, `kan_extension`,
`fibration`, `model_category`, `operad`, `number_theory`,
`number_theory_axioms`, `coding`, `graph`.

**Fondamenti di ∞-topos:** `quantum_logic`, `giry`, `epistemic`,
`cohesive`, `day_convolution`, `sdg`.

**Pacchetti fondazionali e di framework:** le sottodirectory `frameworks/`,
`foundations/`, `rich_s/`, `s_definable/`, più i moduli di primo livello
Diakrisis e MSFS (`strata`, `stack_model`, `meta_cls`, `meta_cls_theorems`,
`syn_mod`, `syn_mod_axioms`, `absolute_layer`, `dual_absolute_layer`,
`dual_absolute_layer_theorems`, `diakrisis_primitive`, `open_question`).

**Altri:** `complex`, `bitvec`, `observational`, `examples`,
`internal`, `bytecode`, `mlir`, `simple`, `advanced`, `tactics`.

---

## Livello 0 — Fondamenta {#layer-0-foundation}

### `math.ieee754` {#math-ieee754}

Le funzioni di scomposizione restituiscono record con tre campi pubblici. `sign`
è vero per un bit di segno negativo. `exponent` è il campo dell'esponente
polarizzato senza segno. `mantissa` contiene i bit frazionari memorizzati. La
corrispondente funzione di composizione accetta il tipo record mostrato di seguito.

| Formato | Scomposizione | Record | Composizione |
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

`classify` e `classify_f32` distinguono valori zero, subnormali, normali,
infiniti e NaN. Il modulo fornisce anche i predicati corrispondenti, oltre a
`signbit` e `copysign`. Per binary64, `next_up` e `next_down` restituiscono il
valore rappresentabile adiacente nella direzione scelta. `ulp_distance` conta i
passi rappresentabili, tratta entrambi gli zeri con segno come uguali e
restituisce `UInt64.MAX` se uno dei due ingressi è NaN.

L'intrinsic `core.intrinsics.conversion.f64_from_bits` reinterpreta un
`UInt64` come binary64. I bitcast nativi e le costanti float serializzate
preservano tutti i 64 bit, inclusi i payload NaN.

I registri dell'interprete preservano ogni valore finito, infinito e NaN di
segnalazione. Per un NaN silenzioso (quiet NaN), il segno e i 48 bit frazionari
inferiori sopravvivono sempre. I tre bit di payload superiori (bit frazionari
da 50 a 48) determinano quali NaN silenziosi rientrano esattamente. Un NaN
silenzioso positivo rientra quando questi bit sono zero. Un NaN silenzioso
negativo rientra per i valori da zero a sei. Per entrambi i casi rimanenti, un
bitcast esplicito o un caricamento di costante float segnala il limite del
registro. I risultati aritmetici, i float importati da uno script o da una
chiamata esterna e i float letti da memoria impaccata possono già avere questi
tre bit azzerati quando `f64_to_bits` osserva il valore.

### `math.ieee754_deterministic` {#math-ieee754deterministic}

Il modulo esporta `sqrt(x: Float) -> Float` e
`sqrtf(x: Float32) -> Float32`. Entrambe preservano il segno dello zero.
Restituiscono infinito positivo per infinito positivo e NaN per ingressi
negativi non nulli. L'interprete e il codice nativo usano una radice quadrata
alla precisione dichiarata.

`hypot(x, y)` e `hypotf(x, y)` calcolano la lunghezza di un vettore
bidimensionale. Se una delle componenti è infinita, il risultato è infinito
positivo anche quando l'altra componente è NaN. Due componenti nulle danno zero
positivo.

`cbrt(x)` e `cbrtf(x)` calcolano la radice cubica reale. Preservano il segno
dello zero e dell'infinito e accettano ingressi finiti negativi.

Queste quattro funzioni operano sulle mantisse intere e arrotondano una sola
volta al risultato rappresentabile più vicino, scegliendo la mantissa pari in
caso di parità. I nomi che terminano con `f` accettano e restituiscono `Float32`.
Gli altri due usano `Float` (binary64).

L'esponenziale naturale `exp(x)` calcola *e* elevato a *x*. L'esponenziale in
base due `exp2(x)` calcola due elevato a *x*. Entrambe usano binary64. Le
corrispondenti funzioni binary32 sono `expf(x)` e `exp2f(x)`. Tutte e quattro
restituiscono uno per entrambi i segni dello zero, zero per infinito negativo e
infinito positivo per infinito positivo. Gli ingressi NaN producono NaN.

Usa `expm1(x)` per *e* elevato a *x* meno uno, o `expm1f(x)` per binary32.
Queste funzioni sottraggono uno prima di arrotondare. Ciò preserva risultati
piccoli vicino allo zero, dove arrotondare prima l'esponenziale può dare
esattamente uno. Entrambe preservano il segno dello zero. Infinito negativo
viene mappato a −1, infinito positivo a infinito positivo e NaN a NaN.

L'implementazione delimita il risultato mediante aritmetica intera. Per
l'esponenziale naturale, racchiude prima il resto dopo aver sottratto un
multiplo di ln(2). Aumenta la precisione finché entrambi gli estremi non si
arrotondano allo stesso valore, inclusi i risultati subnormali. Se il budget di
precisione si esaurisce prima che gli estremi coincidano, l'operazione va in
panico.

Le restanti funzioni trigonometriche (`sin`, `cos`, `tan`, `asin`, `acos`, `atan`,
`atan2`), iperboliche (`sinh`, `cosh`, `tanh`), logaritmiche (`ln`, `log2`,
`log10`, `ln1p`) e di potenza (`pow`) — insieme alle rispettive controparti
binary32 `*f` — sono analogamente implementate in Verum puro in
`core/math/ieee754_deterministic.vr`, utilizzando intervalli adattivi a virgola
fissa costruiti esclusivamente sugli intrinsic registrati `sqrt_f64`/`sqrt_f32`
e `f{32,64}_{to,from}_bits`. Per funzioni trascendenti di uso generale più
veloci senza arrotondamento bit-esatto rigoroso, vedi `core.math.libm` o
`core.math.elementary`.

### `math.integers` {#math-integers}

```verum
public type DivMode is Truncate | Floor | Ceiling | Euclidean;

div_floor(a, b)         div_ceiling(a, b)
div_euclidean(a, b)     mod_euclidean(a, b)   mod_floor(a, b)
div(a, b, mode: DivMode)                      divmod(a, b) -> (q, r)

gcd(a, b) -> Int        gcd_binary(a, b) -> Int      lcm(a, b) -> Int
gcd_extended(a, b) -> (gcd, x, y)                  // ax + by = gcd
mod_inverse(a, m) -> Maybe<Int>
pow_mod(base, exp, m) -> Int                       // core.math.number_theory fornisce mod_pow
```

`gcd`, `gcd_binary` e `lcm` restituiscono interi con segno non negativi. Vanno
in panico se il risultato supera `Int.MAX`. Le forme controllate `try_gcd` e
`try_lcm` restituiscono `Maybe<Int>`. Ad esempio, `try_gcd(Int.MIN, -12)`
restituisce `Some(4)` e `lcm(0, Int.MIN)` restituisce zero.

`gcd_magnitude(a, b)` restituisce il divisore esatto come `UInt64`. È anche
disponibile come `core.math.number_theory.gcd`. Per `(Int.MIN, 0)` il divisore
è 9223372036854775808. Per calcolare un minimo comune multiplo con risultato
`UInt64`, usa `try_lcm_magnitude(a, b)`. Restituisce `None` quando il prodotto
supera `UInt64.MAX`.

`core.math.number_theory.prime_factors` fattorizza il valore assoluto e ripete
ogni numero primo in base alla sua molteplicità. Per `Int.MIN` restituisce 63
volte il numero due. `IntFraction.try_new(p, q)` riduce entrambe le componenti
prima di verificarne gli intervalli con segno. Restituisce `None` per un
denominatore nullo o per una frazione ridotta che non può avere un denominatore
positivo con entrambe le componenti in `Int`.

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

Wrapper aritmetici sicuri contro l'overflow (strato sottile sopra gli
intrinsic, ma con tipi di raffinamento per documentare gli invarianti).

### `math.big_uint` {#math-biguint}

Interi senza segno a precisione arbitraria (`BigUint`) memorizzati come liste
normalizzate `List<UInt32>` di limb in ordine little-endian senza limb finali
nulli (`BigUint.zero()` ha zero limb). Progettato per la verifica di chiavi
pubbliche RSA/DH e per l'aritmetica modulare laddove gli interi fissi a 64 bit
non sono sufficienti.

| Elemento | Firma | Semantica |
| --- | --- | --- |
| `BigUint.zero` / `BigUint.one` | `fn() -> BigUint` | Elementi neutri additivo e moltiplicativo |
| `BigUint.from_u64` | `fn(n: UInt64) -> BigUint` | Costruisce da un intero senza segno a 64 bit |
| `BigUint.from_bytes_be` | `fn(bytes: &[Byte]) -> BigUint` | Decodifica byte big-endian dal formato wire (rimuove i byte zero iniziali) |
| `BigUint.to_bytes_be` | `fn(&self, target_len: Int) -> Maybe<List<Byte>>` | Codifica big-endian con padding a sinistra di zeri fino a `target_len`; restituisce `Maybe.None` se negativo o troppo piccolo per contenere `bit_len()` |
| `BigUint.is_zero` | `fn(&self) -> Bool` | `true` se e solo se `self` non ha limb |
| `BigUint.bit_len` | `fn(&self) -> Int` | Posizione del bit impostato più significativo (`0` per zero) |
| `BigUint.cmp` / `BigUint.equals` | `fn(&self, other: &BigUint) -> Int` / `-> Bool` | Confronto a tre vie (`-1`, `0`, `+1`) e uguaglianza di valore |
| `add` | `fn(a: &BigUint, b: &BigUint) -> BigUint` | Addizione esatta senza segno |
| `sub_checked` | `fn(a: &BigUint, b: &BigUint) -> Maybe<BigUint>` | Restituisce `Maybe.None` su underflow (`a < b`) |
| `mul` | `fn(a: &BigUint, b: &BigUint) -> BigUint` | Moltiplicazione schoolbook `O(n · m)` sui limb |
| `rem` | `fn(a: &BigUint, m: &BigUint) -> BigUint` | Divisione lunga normalizzata in base `2^32` (Algoritmo D); restituisce `BigUint.zero()` se `m.is_zero()` |
| `shl` | `fn(a: &BigUint, n: Int) -> BigUint` | Scorrimento logico a sinistra di `n` bit |
| `modexp` | `fn(base: &BigUint, exp: &BigUint, modulus: &BigUint) -> BigUint` | Elevamento a potenza binario da destra a sinistra con quadrati ripetuti e riduzione modulo `modulus` a ogni passo |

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

:::caution{title="Non a tempo costante"}
`core.math.big_uint` esegue una moltiplicazione schoolbook a tempo variabile
e un elevamento a potenza modulare dipendente dai rami. È adatto alla verifica
di chiavi pubbliche e a esponenti pubblici, non alla firma con chiave segreta o
alla decifratura su esponenti sensibili.
:::

### `math.libm` {#math-libm}

Libreria matematica scalare in Verum puro (`sin`, `cos`, `exp`, `log`, `pow`,
ecc.) implementata sopra le primitive a livello di bit descritte sopra con zero
dipendenze dalla libreria C. `core.math.libm.atan` e `atan2` usano una serie
polinomiale corta vicino a `|x| = 1`; preferisci `core.math.elementary` per
`atan`/`atan2` con riduzione dell'intervallo o `core.math.ieee754_deterministic`
per risultati correttamente arrotondati.

---

## Livello 1 — Matematica scalare {#layer-1-scalar-math}

### Moltiplicazione complessa {#complex-multiplication}

`core.math.complex.Complex<T>` supporta `left * right` quando le componenti
implementano `Copy` e addizione, sottrazione e moltiplicazione restituiscono
ciascuna `T`. Ad esempio, `Complex<Int>.new(2, 3) * Complex<Int>.new(4, 5)`
equivale a `Complex<Int>.new(-7, 22)`.

Per le componenti che implementano `Clone`, `left.product(&right)` prende in
prestito entrambi gli operandi e moltiplica le rispettive componenti clonate.
Mantieni attivi gli operandi se il tipo della componente può prendere in
prestito dal ricevitore di un clone. `left.scale(&factor)` moltiplica entrambe
le componenti per uno scalare preso in prestito di tipo `T`.

:::note{title="Comportamento e precisione della matematica scalare"}

I controlli registrati per `core.math.elementary` utilizzano ingressi non nulli
per distinguere la funzione selezionata da un risultato con valore predefinito:

```
sin(1)      0.8414709848078965      cos(1)     0.5403023058681397
exp(1)      2.71828182442294        log(e)     0.9999999998112601
sqrt(2)     1.4142135623730951      exp2(3)    8
log2(8)     2.9999999999999996      log10(1e3) 3
pow(2,0.5)  1.4142135623730951      hypot(3,4) 5
log1p(1)    0.6931471805599453      expm1(1)   1.7182818244229399
```

Ognuno è il numero corretto. Gli scostamenti residui rappresentano la normale
precisione, non un chiamato errato: `exp`, `expm1` e `log` si attestano intorno
a nove cifre significative, che corrisponde all'implementazione in Verum puro
di questo stack anziché alla libm della piattaforma.

`atan` utilizza la riduzione dell'intervallo per preservare il proprio codominio
`(−π/2, π/2)` ed evitare la lenta convergenza di una serie di Taylor corta
vicino a `|x| = 1`. I confronti registrati danno:

```text
input   elementary atan       riferimento
-2.0    -1.1071487177940904    -1.1071487177940906
 0.999   0.7848979134744296     0.784897913314115
 1.0     0.785398163562613      0.7853981633974483
 1.001   0.785897913320462      0.7858979134807815
```

L'errore massimo registrato su `[−40, 40]` è `1.65e-10`; si tratta di un
controllo numerico delimitato, non di una garanzia su tutti gli ingressi in
virgola mobile. `atan2` usa la stessa implementazione.

**Tre implementazioni di `atan`.** `core.math.elementary.atan` / `atan2` usa la
riduzione dell'intervallo e raggiunge un'accuratezza di circa `1.65e-10`
(`atan(1.0) ≈ 0.7853981636`); `core.math.libm.atan` / `atan2` valuta una serie
di Taylor corta vicino a `|x| = 1` (`atan(1.0) ≈ 0.7543`); e
`core.math.ieee754_deterministic.atan` / `atan2` usa intervalli adattivi a
virgola fissa per risultati binary64 correttamente arrotondati
(`atan(1.0) = 0.7853981633974483`). Un semplice `mount core.math.*` risolve a
`core.math.elementary`; specifica il modulo esplicitamente quando l'arrotondamento
rigoroso è fondamentale.

`core.math.elementary.asin` e `acos` accettano valori in `[−1, 1]` e
restituiscono radianti. A `0.5` i risultati sono π/6 e π/3 fino alla precisione
in virgola mobile. Vicino a `1`, `acos` calcola direttamente l'angolo piccolo.
Per un ingresso il cui intervallo è sconosciuto, `asin_safe` e `acos_safe`
restituiscono `None` per NaN o per un valore esterno all'intervallo.
:::

### `math.constants` {#math-constants}

Costanti fondamentali binary64/binary32 e alias di tipi di raffinamento per
domini matematici:

| Simbolo | Definizione / Valore | Dominio o ruolo |
| --- | --- | --- |
| `PI`, `TAU`, `E`, `PHI` | Costanti `Float` | Costanti circolari, esponenziale e sezione aurea (oltre a `SQRT2`, `SQRT3`, `SQRT5`, `FRAC_1_SQRT2`, `FRAC_1_SQRT_PI`, `FRAC_2_SQRT_PI`, `LN2`, `LN10`, `LOG2_E`, `LOG10_E`, `LOG2_10`, `LOG10_2`, `FRAC_PI_2`..`FRAC_PI_8`, `FRAC_1_PI`, `FRAC_2_PI`) |
| `EPSILON`, `INFINITY`, `NEG_INFINITY`, `NAN`, `MAX_FLOAT`, `MIN_POSITIVE`, `MIN_SUBNORMAL` | Costanti IEEE 754 `Float` | Valori speciali e limiti binary64 (oltre a `EPSILON_F32`, `MAX_F32`, `MIN_POSITIVE_F32` per `Float32`) |
| `NonNegative` | `type NonNegative is Float{>= 0.0};` | `[0, ∞)` |
| `Positive` | `type Positive is Float{> 0.0};` | `(0, ∞)` |
| `UnitInterval` | `type UnitInterval is Float{it >= 0.0 && it <= 1.0};` | `[0, 1]` |
| `MathProbability` / `Probability` | `type MathProbability is Float{it > 0.0 && it < 1.0};` | Intervallo aperto `(0, 1)` (`Probability` è un alias di `MathProbability`) |
| `ClosedProbability` | `type ClosedProbability is Float{it >= 0.0 && it <= 1.0};` | Intervallo chiuso `[0, 1]` |
| `Angle` | `type Angle is Float{it >= -PI && it < PI};` | Angolo principale `[-π, π)` in radianti |
| `PositiveAngle` | `type PositiveAngle is Float{it >= 0.0 && it < TAU};` | Angolo non negativo `[0, 2π)` in radianti |
| `Correlation` | `type Correlation is Float{it >= -1.0 && it <= 1.0};` | Coefficiente di correlazione `[-1, 1]` |
| `NatInt`, `PosInt`, `Dim` | `Int{>= 0}`, `Int{> 0}`, `USize{> 0}` | Intero non negativo, intero positivo e dimensione positiva di matrice |

### `math.elementary` {#math-elementary}

```verum
// Trigonometria
sin(x) / cos(x) / tan(x)               asin(x) / acos(x) / atan(x) / atan2(y, x)
sincos(x) -> (Float, Float)

// Esponenziali e logaritmi
exp(x) / exp2(x) / expm1(x)            log(x) / log2(x) / log10(x) / log1p(x)

// Potenze e radici
pow(x, y) / powi(x, n: Int)            sqrt(x) / cbrt(x) / hypot(x, y)

// Arrotondamento
floor / ceil / round / rint / trunc / fract

// Min/max/clamp
min(a, b) / max(a, b) / clamp(x, lo, hi)
abs(x) / signum(x)

// Operazioni fuse
fma(a, b, c)                            // (a*b + c) con arrotondamento singolo
lerp(a, b, t)                            // interpolazione lineare
inverse_lerp(a, b, x) -> Float           // posizione di x in [a, b]
remap(x, lo1, hi1, lo2, hi2) -> Float    // rimappa x da [lo1, hi1] a [lo2, hi2]
smoothstep(edge0, edge1, x) / smootherstep(edge0, edge1, x)

// Varianti sicure — restituiscono Maybe<T>
sqrt_safe(x) / log_safe(x) / asin_safe(x) / acos_safe(x)
```

### `math.hyperbolic` {#math-hyperbolic}

```verum
sinh / cosh / tanh                     asinh / acosh / atanh
```

Funzioni iperboliche e iperboliche inverse in Verum puro costruite su
`core.math.elementary` (`exp`, `log`, `sqrt`).

### `math.special` {#math-special}

```verum
gamma(x) / lgamma(x) / digamma(x)
beta(x, y) / lbeta(x, y)
erf(x) / erfc(x) / erfinv(x)
```

Funzioni speciali in Verum puro (approssimazioni di Lanczos / Stirling ed
espansioni in serie) costruite su `core.math.elementary`.

---

## Livello 2 — Algebra lineare {#layer-2-linear-algebra}

### `math.linalg` {#math-linalg}

`Matrix.from_data(data, rows, cols)` accetta una lista in ordine per righe
(row-major). Entrambe le dimensioni devono essere non negative, il loro prodotto
deve rientrare in `Int` e la lista deve contenere esattamente tanti elementi.
Una lista vuota può rappresentare una matrice con zero righe o zero colonne.
`get(row, col)` e `set(row, col, value)` richiedono che entrambe le coordinate
siano entro i rispettivi assi. Una coordinata fuori limite va in panico.

`transpose()` scambia i conteggi di righe e colonne, anche quando uno dei due
è zero. `matmul()` su una matrice `m` per `k` e una matrice `k` per `n`
restituisce una matrice `m` per `n` in ordine per righe. Quando `k` è zero,
ogni voce in uscita è l'elemento neutro additivo. `matvec()` segue la stessa
regola per ciascuna riga in uscita.

`Vector.get(i)` e `Matrix.get(row, col)` restituiscono l'elemento per valore.
Entrambi vanno in panico su un indice fuori limite. Il loro ricevitore
`@noescape &self` limita il prestito condiviso del contenitore alla chiamata.
Eventuali riferimenti memorizzati nell'elemento restituito mantengono i loro
tempi di vita originali.

`Vector.get_ref(i)` e `Matrix.get_ref(row, col)` restituiscono un riferimento
condiviso all'elemento memorizzato. Entrambi controllano ciascun indice, incluso
il limite inferiore. Usa questi accessor per ispezionare un elemento affine
attraverso il suo proprietario. Per un elemento copiabile, `Vector.get_or(i,
default)` restituisce l'elemento quando l'indice è entro i limiti e il valore
fornito altrimenti.

`clone()` su entrambi i contenitori richiede `T: Clone` e invoca
l'implementazione `clone` dell'elemento. `Vector.swap(&mut other)` scambia le
liste sottostanti di vettori di uguale lunghezza. `Matrix.swap_rows(i, j)`
scambia le due righe sul posto. Entrambi gli scambi supportano anche elementi
privi di un'implementazione `clone`.

`gemv` accetta `Transpose.NoTrans`, `Transpose.Trans` e `Transpose.ConjTrans`.
Per una matrice con `m` righe e `n` colonne, una moltiplicazione trasposta
legge `m` elementi in ingresso e aggiorna `n` elementi in uscita. Una
mancata corrispondenza di forma va in panico.

`gemm` calcola `C = α op(A) op(B) + β C`. I due flag di trasposizione
selezionano indipendentemente la matrice originale, la sua trasposta o la sua
trasposta coniugata complessa. Le dimensioni interne devono concordare e `C`
deve avere i conteggi risultanti di righe e colonne. Con una dimensione interna
vuota, l'operazione scala `C` per `β`.

`trsm` sovrascrive `B` con la soluzione di `op(A) X = α B` a sinistra
o `X op(A) = α B` a destra. Il flag triangolare descrive la matrice quadrata
`A` memorizzata prima della trasposizione. `DiagonalType.Unit` tratta la sua
diagonale come composta da uni.

`syrk` aggiorna il triangolo selezionato di un'uscita quadrata con
`α A Aᵀ + β C` oppure `α Aᵀ A + β C`. Il triangolo opposto mantiene le sue
voci originali. Questo prodotto simmetrico usa la trasposizione ordinaria anche
quando il chiamante fornisce `Transpose.ConjTrans`.

```verum
let a = Matrix.from_data([1.0, 2.0, 3.0, 4.0], 2, 2);
let mut c = Matrix.from_data([1.0, 2.0, 77.0, 4.0], 2, 2);
syrk(TriangularType.Upper, Transpose.NoTrans, 1.0, &a, 2.0, &mut c);
assert(c.get(0, 0) == 7.0 && c.get(0, 1) == 15.0);
assert(c.get(1, 0) == 77.0 && c.get(1, 1) == 33.0);
```

`Vector<T>` e `Matrix<T>` hanno dimensioni a runtime. `StaticVector<T, N>`
e `StaticMatrix<T, M, N>` portano le proprie dimensioni positive come parametri
`meta USize`. `StaticMatrix.from_rows` accetta esattamente `M` righe di `N`
elementi. La chiamata a `into_rows()` consuma la matrice e restituisce le righe
nel loro ordine originale.
L'interprete VBC (bytecode Verum) supporta l'estrazione di queste righe fisse.
La compilazione nativa di un programma che le estrae e le indicizza può
arrestarsi durante la dimostrazione della memoria dell'array restituito
attraverso il flusso di controllo.

```verum
let wide: StaticMatrix<Int, 2, 3> = StaticMatrix.from_rows([[1, 2, 3], [4, 5, 6]]);
let rows = wide.into_rows();
assert(rows[1][0] == 4);
```

```verum
// Livello 1 (operazioni su vettori)
dot(a, b) -> T                          nrm2(a) -> R           asum(a) -> R
iamax(a) -> Int                          // indice del massimo |elemento|
scal(alpha, a)                            axpy(alpha, x, y)      // y := αx + y
copy(src, dst)                            swap(a, b)
rotg(a, b) -> (r, z, c, s)               rot(x, y, c, s)

// Livello 2 (matrice-vettore)
gemv(trans, alpha, A, x, beta, y)        // y := α op(A) x + β y
trsv(uplo, trans, diag, A, x)            // risoluzione triangolare
ger(alpha, x, y, A)                       // A := α x yᵀ + A
syr(alpha, x, A)                           // rango-1 simmetrico

// Livello 3 (matrice-matrice)
gemm(trans_a, trans_b, alpha, A, B, beta, C)
trsm(side, uplo, trans_a, diag, alpha, A, B)
syrk(uplo, trans, alpha, A, beta, C)

// Decomposizioni
lu(A) -> LUDecomposition<T>
qr(A) -> QRDecomposition<T>
cholesky(A) -> Maybe<CholeskyDecomposition<T>>
svd(A) -> SVDDecomposition<T>

// Risolutori
determinant(A) -> T
inverse(A) -> Maybe<Matrix<T>>
solve(A, b) -> Maybe<Vector<T>>           // Ax = b
```

`lu<T, R>(&a)` seleziona un pivot per valore assoluto in ciascuna colonna. `T` è
il tipo dell'elemento della matrice e `R` è il tipo reale restituito dalla sua
norma. Usa `lu_solve` con lo stesso fattore quadrato per termini noti successivi.
Uno zero esatto sulla diagonale del fattore superiore fa andare in panico
`lu_solve`. `solve<T, R>` restituisce `Maybe.None` per una matrice quadrata
singolare. `inverse<T, R>` risolve per ogni colonna dell'inversa con una sola
fattorizzazione LU e restituisce anch'essa `Maybe.None` per una matrice singolare.

```verum
let a = Matrix.from_data([0.0, 3.0, 2.0, 4.0], 2, 2);
let b = Vector.from_list([-3.0, 4.0]);
let factors = lu<Float, Float>(&a);
let x = lu_solve<Float>(&factors, &b);
assert(x.get(0) == 4.0 && x.get(1) == -1.0);
```

`cholesky(&a)` fattorizza una matrice quadrata simmetrica definita positiva
usando il suo triangolo inferiore. Un pivot non positivo restituisce
`Maybe.None`. Passa il fattore a `cholesky_solve` per risolvere un altro sistema
con la stessa matrice.

Per una matrice reale con almeno tante righe quante colonne, `qr_solve` usa la
sua fattorizzazione QR di Householder per risolvere i minimi quadrati. A rango di
colonna pieno, il residuo è ortogonale alle colonne dell'ingresso. Se una voce
diagonale del fattore triangolare ha valore assoluto al più pari all'epsilon di
macchina, `qr_solve` imposta a zero quella componente della soluzione.

Per una matrice reale finita con `m` righe e `n` colonne, `svd(&a).into_factors()`
restituisce `(u, values, vt)`. Con `k = min(m, n)`, `u` ha `k` colonne
ortonormali, `values` contiene `k` valori singolari non negativi in ordine
decrescente e `vt` è il fattore destro trasposto completo `n` per `n`.
Moltiplicando `u`, la diagonale di `values` e le prime `k` righe di `vt` si
ricostruisce `a`.

```verum
let a = Matrix.from_data([1.0, 2.0, 2.0, 1.0], 2, 2);
let (_, values, _) = svd<Float>(&a).into_factors();
assert((values.get(0) - 3.0).abs() < 1e-12);
assert((values.get(1) - 1.0).abs() < 1e-12);
assert((cond<Float>(&a) - 3.0).abs() < 1e-12);
```

`try_cond(&a)` restituisce `Maybe.Some` del rapporto tra il valore singolare
massimo e quello minimo. Uno spettro vuoto o un valore singolare minimo nullo
produce `Maybe.None`. `cond(&a)` va in panico su uno spettro vuoto. Per una
matrice singolare, divide uno per zero nel tipo scalare. `Float` e `Float32`
restituiscono infinito positivo. `rank(&a, tol)` conta i valori singolari
strettamente superiori alla tolleranza assoluta non negativa. Le colonne di
`null_space(&a, tol)` formano una base ortonormale per il corrispondente spazio
nullo destro.

Per una matrice quadrata simmetrica finita, `eigh(&a).into_eigenpairs()`
restituisce gli autovalori in ordine decrescente e una matrice le cui colonne
sono i rispettivi autovettori. Un ingresso asimmetrico attiva un'asserzione.
`into_eigenvalues()` consuma la stessa decomposizione e restituisce solo i suoi
autovalori come `List<T>`.

Per una matrice quadrata reale finita, `schur(&a).into_factors()` restituisce
`(t, z)`. Le colonne ortogonali di `z` soddisfano `a z = z t`. La diagonale di
`t` contiene blocchi reali uno-per-uno e blocchi due-per-due per coppie
coniugate. `eig(&a).into_parts()` restituisce vettori paralleli di parti reali
e immaginarie in ordine di blocco. Ciascuna coppia coniugata elenca per prima la
sua parte immaginaria positiva. L'iterazione di Schur va in panico se raggiunge
il suo limite di iterazioni.

```verum
let a = Matrix.from_data([0.0, -2.0, 2.0, 0.0], 2, 2);
let (real, imaginary) = eig<Float>(&a).into_parts();
assert(real.get(0) == 0.0 && real.get(1) == 0.0);
assert(imaginary.get(0) == 2.0 && imaginary.get(1) == -2.0);
```

`power_iteration(&a, max_iter, tol)` parte dal vettore normalizzato composto da
tutti uni. Si ferma quando la norma euclidea di `a v − λ v` è al più `tol` o
quando si esaurisce il budget di iterazioni. `inverse_iteration(&a, sigma,
max_iter, tol)` riutilizza la fattorizzazione di `a − sigma I`. Vettori unitari
successivi che differiscono solo per il segno rappresentano la stessa direzione.
Una risoluzione traslata singolare va in panico.

---

## Livello 3 — Analisi numerica e numeri casuali {#layer-3-numerical-analysis-random}

### `math.calculus` {#math-calculus}

```verum
// Differenziazione
diff_forward(f, x, h) -> Float               // O(h)
diff_backward(f, x, h) -> Float              // O(h)
diff_central(f, x, h) -> Float               // O(h²)
diff2_central(f, x, h) -> Float              // derivata seconda, O(h²)
diff_central_5pt(f, x, h) -> Float           // stencil a 5 punti, O(h⁴)
optimal_h(x) -> Float                        // cbrt(EPSILON) * max(|x|, 1.0)
derivative(f, x) -> Float                    // differenza centrale con optimal_h
richardson(f, x, h, order: USize) -> Float   // ordine in 1..=10
gradient(f, &x, h) -> Vector<Float>
jacobian(f, &x, h) -> Matrix<Float>
hessian(f, &x, h) -> Matrix<Float>

// Integrazione
trapezoid(f, a, b, n: USize) -> Float
simpson(f, a, b, n: USize) -> Float          // richiede n pari positivo
simpson38(f, a, b, n: USize) -> Float        // richiede n positivo divisibile per 3
romberg(f, a, b, max_iter: USize, tol: Float) -> Float
gauss_legendre(f, a, b, n: USize) -> Float   // a 2, 3 o 5 punti (predefinito 5)
adaptive_simpson(f, a, b, tol: Float, max_depth: USize) -> Float

// Risolutori di ODE — sistema dy/dt = f(t, y)
type ODESystem is fn(Float, &Vector<Float>) -> Vector<Float>;
type ODESolution is List<(Float, Vector<Float>)>;

euler(f: ODESystem, y0: &Vector<Float>, t0: Float, tf: Float, h: Float) -> ODESolution
heun(f: ODESystem, y0: &Vector<Float>, t0: Float, tf: Float, h: Float) -> ODESolution
midpoint(f: ODESystem, y0: &Vector<Float>, t0: Float, tf: Float, h: Float) -> ODESolution
rk4(f: ODESystem, y0: &Vector<Float>, t0: Float, tf: Float, h: Float) -> ODESolution
rk45(f: ODESystem, y0: &Vector<Float>, t0: Float, tf: Float, tol: Float) -> ODESolution

// Ricerca di radici
type RootResult is
    | Found(Float)
    | NoConvergence(Float);                  // trasporta l'ultima approssimazione

bisection(f, a, b, tol, max_iter: USize) -> RootResult
newton_raphson(f, df, x0, tol, max_iter: USize) -> RootResult   // derivata esplicita df
newton(f, x0, tol, max_iter: USize) -> RootResult               // senza derivata (diff. centrale)
secant(f, x0, x1, tol, max_iter: USize) -> RootResult
brent(f, a, b, tol, max_iter: USize) -> RootResult

// Ottimizzazione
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

Nota la distinzione tra `newton` e `newton_raphson`: `newton` è privo di
derivata e approssima `f'(x)` tramite differenze centrali utilizzando
`optimal_h(x)`, mentre `newton_raphson` accetta una derivata analitica `df`.
Ogni risolutore di radici restituisce `RootResult` (`Found(x)` o
`NoConvergence(last)`), e ogni ottimizzatore restituisce `OptimResult` (che
trasporta il punto finale `x`, il valore obiettivo `f_val`, il flag di
convergenza `converged` e `iterations`).

### Campionamento casuale (`core.random.deterministic`) {#mathrandom}

I generatori pseudocasuali deterministici e le distribuzioni scalari o su
liste risiedono in `core.random.deterministic` (Ring 1.5). I campionatori a
valori vettoriali che restituiscono o prendono in prestito
`core.math.linalg.Vector<Float>` risiedono separatamente in
`core.math.random_vec` (Ring 3, documentato sotto).

```verum
type RandomKey is { high: UInt64, low: UInt64 };

// GENERATORI GREZZI — solo un flusso di bit, nient'altro.
type XorShift128 is { ... };          type PCG is { ... };
XorShift128.new(seed: UInt64) -> XorShift128
PCG.new(seed: UInt64, stream: UInt64) -> PCG   // due parole: seme e flusso

gen.next_u64() -> UInt64      gen.next_bounded(bound) -> UInt64
gen.next_f64() -> Float       gen.next_f32() -> Float32
gen.next_bool() -> Bool

// CAMPIONAMENTO — `Rng` è un RECORD che contiene una chiave e possiede i metodi
// di distribuzione con stato. I generatori grezzi sopra NON li hanno.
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

:::note{title="Campionatori scalari e di liste basati su chiave in core.random.deterministic"}
`Rng` è un wrapper con stato attorno a `RandomKey` (`{ high: UInt64, low: UInt64 }`),
mentre i generatori grezzi come `XorShift128` e `PCG` sono tipi distinti.
Le funzioni libere senza stato che accettano una chiave in `core.random.deterministic`
includono `uniform_01`, `uniform`, `uniform_int`, `uniform_int_range`,
`normal_01`, `normal`, `truncated_normal`, `exponential`, `bernoulli`,
`bernoulli_vec` (restituisce `List<Bool>`), `geometric`, `poisson`,
`gamma_sample`, `beta_sample`, `chi_squared`, `student_t`, `cauchy`,
`permutation`, `shuffle_vec`, `choice`, `choice_with_replacement` e
`choice_without_replacement`.

I campionatori di `Vector<Float>` — inclusi `categorical`, `categorical_logits`,
`multinomial` e i generatori vettoriali `*_vec` — risiedono in
`core.math.random_vec`, non in `core.random.deterministic`.
:::

### Campionatori vettoriali (`core.math.random_vec`, Ring 3) {#vector-samplers-core-math-randomvec-ring-3}

`core.math.random_vec` fa da ponte tra `core.random.deterministic.RandomKey`
(Ring 1.5) e `core.math.linalg.Vector<Float>` (Ring 2), ed è quindi collocato
nel **Ring 3 (`runtime`)** per preservare dipendenze ad anello strettamente
verso il basso. Ogni funzione suddivide la `RandomKey` fornita in sottochiavi
indipendenti per elemento tramite `key.split_n(...)`.

| Funzione | Firma | Semantica |
| --- | --- | --- |
| `uniform_vec` | `fn(key: RandomKey, n: USize) -> Vector<Float>` | Campiona `n` valori indipendenti in `[0.0, 1.0)` |
| `uniform_range_vec` | `fn(key: RandomKey, n: USize, low: Float, high: Float) -> Vector<Float>` | Campiona `n` valori indipendenti in `[low, high)` |
| `normal_vec` | `fn(key: RandomKey, n: USize) -> Vector<Float>` | Campiona `n` valori normali standard `N(0, 1)` |
| `normal_vec_params` | `fn(key: RandomKey, n: USize, mean: Float, std: Float) -> Vector<Float>` | Campiona `n` valori normali `N(mean, std²)` |
| `exponential_vec` | `fn(key: RandomKey, n: USize, rate: Float) -> Vector<Float>` | Campiona `n` estrazioni esponenziali con tasso `rate` |
| `categorical` | `fn(key: RandomKey, probs: &Vector<Float>) -> USize` | Campiona un indice di categoria in `0..probs.len()` da probabilità normalizzate |
| `categorical_logits` | `fn(key: RandomKey, logits: &Vector<Float>) -> USize` | Campionamento Gumbel-max numericamente stabile da log-probabilità non normalizzate |
| `multinomial` | `fn(key: RandomKey, probs: &Vector<Float>, n: USize) -> Vector<Float>` | Estrae `n` campioni categorici indipendenti e restituisce i conteggi per categoria |

---

## Livello 4 — Sistema tensoriale {#layer-4-tensor-system}

Un `DynTensor<T>` ha un tipo di elemento e una forma determinati a runtime.
`Tensor<T>` e `RuntimeShapedTensor<T>` sono alias per lo stesso tipo.
Un `DynTensor<USize>` può contenere indici e un `DynTensor<Bool>` può contenere
i predicati prodotti da un confronto elemento per elemento. Passa tale maschera
a `where_tensor(&mask, &x, &y)` per selezionare un elemento da `x` in ogni
posizione vera e da `y` in ogni posizione falsa. Tutti e tre i tensori devono
avere la stessa forma e lo stesso dispositivo. Il risultato conserva la forma e
il tipo di elemento di `x`. Su CPU, `ge(&scores, &zero)` include i punteggi
uguali a zero. Per punteggi `[-1, 3, 0, -2]`, la maschera seleziona il secondo
e il terzo valore da `x` e il primo e il quarto da `y`. Ciascun operando usa i
propri stride.

Le interrogazioni sulla forma usano la stessa interfaccia per ogni tipo di
elemento. `rank()` e `ndim()` danno il numero di assi. `dim(axis)` legge la
lunghezza di un asse e richiede `axis < rank()`. Le funzioni aritmetiche
dichiarano i propri requisiti. Ad esempio, `tensor_sqrt` richiede un elemento
`RealField`.

```verum
mount core.math.tensor.{DynTensor, Tensor, RuntimeShapedTensor, tensor_sqrt};
mount core.math.algebra.RealField;

fn index_rank(indices: &DynTensor<USize>) -> USize { indices.rank() }
fn mask_rank(mask: &Tensor<Bool>) -> USize { mask.ndim() }
fn first_dimension<T>(values: &RuntimeShapedTensor<T>) -> USize { values.dim(0) }
fn numeric_root<T: RealField>(values: &DynTensor<T>) -> DynTensor<T> { tensor_sqrt(values) }
```

Il compilatore accetta un'interrogazione di rango su un tensore di indici.
Applicare `tensor_sqrt` a quel tensore produce un errore di vincolo alla
chiamata. La stessa distinzione vale per le funzioni generiche sul tipo di
elemento.

`core.math.tensor.Device.from_device_id(id)` converte un identificatore di
registro in `Maybe<Device>`. L'identificatore CPU produce
`Maybe.Some(Device.CPU)`. Una GPU indicizzata conserva il proprio indice. Un
identificatore TPU produce `Maybe.None`. `Device.current()` legge questo
posizionamento dal `ComputeDevice` fornito. Due posizionamenti CPU risultano
uguali al confronto. Due posizionamenti GPU risultano uguali quando i loro
indici di dispositivo coincidono. Un posizionamento CPU e uno GPU risultano
diversi. `core.math.simple.device()` legge il posizionamento predefinito del
registro. Entrambi segnalano un posizionamento non supportato se
l'identificatore selezionato non può essere rappresentato.

I costruttori di `core.math.simple` — `zeros`, `ones`, `full`, `arange`,
`linspace`, `eye` e `tensor` — richiedono il `ComputeDevice` del chiamante.
`layer_norm(shape)` usa lo stesso contesto per creare i tensori di scala e bias.
`rms_norm(width)` lo usa per creare il tensore di scala. Le funzioni di
campionamento `rand` e `randn`, e i costruttori di strati `linear` e
`linear_no_bias`, richiedono sia `Random` sia `ComputeDevice`. Un chiamante può
dichiarare questi contesti nella propria firma o fornirli prima della chiamata.
Ad esempio, le seguenti dichiarazioni superano il controllo dei tipi.

```verum
mount core.context.random.Random;
mount core.math.gpu.ComputeDevice;
mount core.math.simple.{SimpleTensor, full, randn};

fn constant(shape: &[USize]) -> SimpleTensor using [ComputeDevice] { full(shape, 4.5) }
fn normal(shape: &[USize]) -> SimpleTensor using [Random, ComputeDevice] { randn(shape) }
```

`core.math.simple.reshape` accetta lunghezze d'asse con segno. Un singolo `-1`
richiede l'unica lunghezza che preserva il conteggio degli elementi in ingresso.
Per 24 elementi, `[2, -1, 3]` si risolve in `[2, 4, 3]`. Una forma vuota
descrive uno scalare. Per un tensore vuoto, `[3, -1]` si risolve in `[3, 0]`,
mentre `[0, -1]` lascia ambiguo l'asse inferito. Il calcolo della forma rifiuta
assi inferiti multipli, altre lunghezze negative, un prodotto che superi
`USize` e una variazione nel numero di elementi.

I tensori riempiti usano la memoria CPU selezionata dal `ComputeDevice` del
chiamante. `full<Float>` memorizza valori a 64 bit e `full<Float32>` memorizza
valori a 32 bit. `zeros_like`, `ones_like` e `full_like` allocano sul
dispositivo del tensore di ingresso con la sua forma. Una forma vuota contiene
uno scalare. Un asse di lunghezza zero rende il tensore vuoto e preserva le
lunghezze degli altri assi. La memoria CPU supporta fino a otto assi. Una
richiesta di riempimento su una GPU fallisce prima dell'allocazione.

```verum
mount core.math.gpu.ComputeDevice;
mount core.math.tensor.{DynTensor, full};

fn make_sheet() -> DynTensor<Float> using [ComputeDevice] {
    let mut t = full<Float>(&[2, 3], 7.25);
    t.set(&[1, 2], -3.5);
    t
}
```

Con un provider CPU, `make_sheet().get(&[1, 2])` legge `-3.5` e le altre cinque
coordinate mantengono `7.25`. Le factory CPU `eye`, `arange` e `linspace`
espongono la forma e il tipo di elemento della propria memoria calcolata.
Ad esempio, `eye(2)` ha forma `[2, 2]`, con uni sulla diagonale.

`core.math.tensor.mm` moltiplica due tensori di rango due. Ad esempio,
`[[1, -2, 3], [4, 0, -1]]` per `[[2, 1], [-1, 3], [0, 2]]`
produce `[[4, 1], [8, 2]]`. `bmm` accoppia matrici in due tensori di rango tre
con dimensioni di batch uguali. `matmul` effettua il broadcast delle dimensioni
di batch iniziali e contrae l'ultimo asse dell'operando sinistro con l'asse delle
righe della matrice dell'operando destro. Gli assi di batch unitari possono
espandersi indipendentemente. Due vettori producono un prodotto scalare. Un
vettore accoppiato a una matrice produce un vettore. Una contrazione vuota
produce zeri. Dimensioni di contrazione o di batch incompatibili sollevano un
errore.

`TensorView<T>.as_strided(tensor_handle(&source), shape, strides, offset)` conta
gli elementi nell'ordine logico di `source`. L'offset seleziona il primo
elemento. La forma `[2, 2]`, gli stride `[3, -1]` e l'offset `2` selezionano
gli indici `[[2, 1], [5, 4]]`. La vista trattiene il tensore di base. Chiama
`to_tensor()` per materializzare i valori selezionati.

`core.math.advanced.tensor_with_buffer` prende in prestito una slice scrivibile
senza copiarne gli elementi. Con forma `[2, 2]` e stride `[3, 1]`, le due righe
occupano le posizioni `0, 1` e `3, 4`. L'elemento alla posizione `2` rimane
intatto. Conserva la vista restituita da `write` per l'accesso successivo. Per
un ordine delle righe invertito, usa `HostTensorView<Float>.at_offset` con
stride `[-3, 1]` e origine `3`. Gli assi scrivibili devono avere intervalli
disgiunti.

`core.math.internal.tensor_debug_info` acquisisce un'istantanea di un
`DynTensor`. Il suo `id` identifica il risultato all'interno del runtime.
`storage_size` conta i byte di payload allocati, che possono differire dal
conteggio logico degli elementi moltiplicato per la dimensione del tipo di
elemento.

Per due matrici CPU, imposta `PrecisionMode` a `MatrixFloat32` per elementi
`Float32` o `MatrixFloat64` per `Float`. Entrambe le modalità arrotondano al
più vicino, con parità al pari, e preservano i valori subnormali.
`core.math.advanced.matmul_precise` usa tile di dimensione 32 lungo ciascun
asse. `matmul_tiled` accetta tre dimensioni positive di tile e richiede una
`ComputeDevice` CPU. Entrambe rifiutano tipi di elemento non corrispondenti e
le modalità `Float16`, `BFloat16` e `TensorFloat32`.

In `core.math.advanced`, `CpuStream.new(DeviceId.cpu(), initial, tasks)` assume
la proprietà di un batch di valori `CpuTask`. `record_event(&work, 2)` segna
il punto dopo due task senza eseguirli. Conserva lo stream restituito da
`wait_event(work, &event)`. La chiamata esegue i task fino a quel punto senza
ripetere i task già completati. `stream_synchronize` esegue i rimanenti e
restituisce lo stream. `with_stream` esegue i task rimanenti e passa lo stato
finale a una callback. Lo stream rifiuta eventi provenienti da un altro batch
e non può inviare lavoro a una GPU.

Per registrare un kernel CPU in `core.math.advanced`, conserva il nuovo
`KernelRegistry<T>` che `register_kernel` restituisce in caso di successo. Il
registro originale rimane invariato.
`core.math.internal.invoke_kernel_direct(&registry, &name, inputs)` cerca il
nome esatto e prende in prestito i tensori di ingresso. Accetta tensori CPU di
tipo `Float` o `Float32` e controlla il supporto SIMD del target e il numero di
ingressi prima di eseguire una delle due callback. La callback della forma viene
eseguita per prima. Se il kernel restituisce un rango o una lunghezza d'asse
differente, la chiamata restituisce `KernelError.ShapeMismatch`.

Per un tensore di indici `indices: DynTensor<USize>`, `indices.cast<Float32>()`
preserva la forma e arrotonda direttamente ciascun intero a binary32. Ad
esempio, `16777217` diventa `16777216`. Conserva il tensore di indici originale
per ricerche esatte.

### Riduzioni e classificazione {#reductions-and-classification}

In VBC, `core.math.simple.sum`, `mean`, `min` e `max` riducono l'intero tensore
a uno scalare. `sum_dim` e `mean_dim` rimuovono l'asse selezionato e
mantengono in ordine gli assi rimanenti. Un asse negativo conta dalla fine.
Per un tensore contenente gli interi da 0 a 23 nella forma `[2, 3, 4]`, la
somma lungo l'asse 1 ha forma `[2, 4]` e il suo elemento in `[1, 2]` è 54.
`core.math.tensor.sum_keepdim` preserva quell'asse con lunghezza uno. Un asse
esterno al rango del tensore solleva un errore. Sul backend nativo macOS, una
riduzione lungo un asse sulla forma `[2, 3]` può produrre un tensore a un solo
elemento laddove sono richieste tre somme per colonna.

In VBC, `core.math.tensor.softmax` e `log_softmax` normalizzano ciascuna corsia
lungo l'asse selezionato. Le righe sono indipendenti quando l'asse è `-1`.
Per logit `[[1000, 1001], [1000, 999]]`, la prima riga ha probabilità
`[0.26894142, 0.73105858]`. Lungo l'asse `0`, la prima colonna ha probabilità
`[0.5, 0.5]`. Entrambe le funzioni preservano la forma e il tipo di elemento
del tensore. Il softmax nativo normalizza tutti gli elementi insieme anziché
per asse.

`core.math.tensor.one_hot<Float32>(labels, 3)` trasforma un `DynTensor<USize>`
contenente `[2, 0, 1]` nelle tre righe `[0, 0, 1]`, `[1, 0, 0]` e `[0, 1, 0]`
in VBC. `one_hot<Float>` produce voci in doppia precisione. Le etichette devono
formare un tensore di rango uno, il numero di classi deve essere positivo e
ciascuna etichetta deve essere inferiore a tale numero. Un vettore di etichette
vuoto produce forma `[0, classes]`. L'operazione one-hot nativa solleva un
errore.

`core.math.tensor.accuracy` conta gli elementi uguali in tensori della stessa
forma. `top_k_accuracy` accetta punteggi di forma `[rows, classes]` e un
indice di classe per riga, che può provenire da `argmax_axis`. In caso di
parità nei punteggi, l'indice di classe inferiore si classifica per primo. Gli
indici di classe devono essere nell'intervallo valido e `k` deve essere compreso
tra uno e il numero di classi. Per punteggi ed etichette con segno,
`true_positives`, `false_positives` e `false_negatives` usano i valori maggiori
di zero come classe positiva.

In VBC con un provider di calcolo CPU, `bernoulli<Float>(shape, p)` effettua
un'estrazione uniforme dal provider `Random` attivo per ciascun elemento.
Un'estrazione inferiore a `p` produce 1.0, mentre un'estrazione maggiore o
uguale a `p` produce 0.0. L'intervallo accettato per `p` va da 0 a 1 inclusi.
Per logit di forma `[rows, classes]`, `categorical_sample<Float>(&logits)`
estrae una volta per logit e restituisce un indice di classe intero per
ciascuna riga.

---

## Livello 5 — GPU {#layer-5-gpu}

`get_registry()` scopre i dispositivi alla sua prima chiamata e restituisce
un'istantanea condivisa. La CPU occupa l'indice zero.
`get_registry().get_device(DeviceId.cpu())` restituisce le relative informazioni sul
processore e `select_device(DeviceSelector.ByIndex(i))` restituisce `None` per
un indice oltre il registro. Nell'interprete predefinito, le allocazioni e le
copie su `DeviceId.cpu()` usano la memoria host. L'enumerazione fisica delle GPU
tramite questo registro non è disponibile per Metal, CUDA, ROCm e Vulkan.

| Operazione | Risultato |
|---|---|
| `get_registry().device_count()` | Numero di dispositivi registrati, inclusa la CPU |
| `GPUBuffer.allocate(count, device)` | Memoria posseduta per `count` elementi del tipo di buffer dichiarato |
| `to_device(&values[..], device)` | Buffer posseduto contenente gli elementi della slice host |
| `to_host(&buffer)` | Una nuova `List<T>` nell'ordine originale degli elementi |
| `buffer.free()` | Consuma il buffer e ne rilascia l'allocazione |
| `parallel_devices(&ids[..], &data[..], f)` | Applica `f(device, &element)` in ordine di dispositivo e restituisce i risultati in una lista |

I trasferimenti accettano interi di dimensione macchina, interi a 8, 16, 32 e
64 bit, `Float32` e `Float`. Controllano il tipo di elemento e il conteggio dei
byte prima di copiare. Una slice numerica vuota produce un buffer vuoto e alla
rilettura restituisce una lista vuota. La mappatura sui dispositivi richiede
almeno un elemento di ingresso per ciascun dispositivo richiesto.

```verum
let words: [UInt16; 3] = [17767, 256, 65531];
let buffer: GPUBuffer<UInt16> = to_device(&words[..], DeviceId.cpu());
let result = to_host(&buffer);
assert_eq(result[1], words[1]);
```

`unsafe { ptr.add(n) }` fa avanzare un `DevicePtr<T>` di `n` elementi.
L'handle originale mantiene il proprio indirizzo. Avanzare di tre elementi
sposta di tre byte per `UInt8` e di sei byte per `UInt16`. Lo scostamento in
byte deve rientrare in `ISize`. Il risultato deve restare nella stessa
allocazione o puntare subito oltre la sua fine. Solo un puntatore entro i limiti
può essere dereferenziato.

`MemorySpace` descrive il posizionamento e `PinnedBuffer<T>` identifica un
intervallo host pinned. L'API dei kernel dichiara `launch(config, kernel,
args)` e `device_synchronize()`. I relativi tipi di stream, evento e grafo sono
`GpuStream`, `GpuEvent` e `CudaGraph`.

Vedi [`simd.gpu`](/it/docs/stdlib/simd#gpu-simd-gpu) e
[`intrinsics → gpu`](/it/docs/stdlib/intrinsics#gpu) per gli intrinsic lato
dispositivo.

---

## Livello 6 — Differenziazione automatica {#layer-6-automatic-differentiation}

```verum
type DiffMode is ReverseMode | ForwardMode | MixedMode { threshold: Float };

DiffMode.auto(input_dim, output_dim) -> DiffMode
// Sceglie ForwardMode quando output_dim > input_dim, altrimenti ReverseMode.

type Differentiable is protocol {
    type Tangent;     type Cotangent;
    fn zero_tangent(&self) -> Self.Tangent;
    fn add_tangent(a: Self.Tangent, b: Self.Tangent) -> Self.Tangent;
    fn scale_tangent(t: Self.Tangent, s: Float) -> Self.Tangent;
}

// Gradienti
grad(f) -> fn(input) -> Cotangent
value_and_grad(f) -> fn(input) -> (output, gradient)
grad_argnums(f, positions) -> fn(input) -> List<Cotangent>

// Prodotti vettore-Jacobiano
vjp(f, x) -> VJPResult<In, Out>
jvp(f, x, direction) -> JVPResult<Out>

// Ordine superiore
jacobian(f, &x) -> Matrix<Float>
hessian(f) -> fn(&Vector<Float>) -> Matrix<Float>
hvp(f, &x, &v) -> Vector<Float>             // Prodotto Hessiano-vettore
gnvp(f, &x, &v) -> Vector<Float>            // Prodotto Gauss–Newton

// Controllo
stop_gradient(x) -> T
custom_vjp(primal, vjp_fn)
GradientScope.no_grad()
GradientScope.enable_grad()
GradientScope.inference_mode()

// Memoria
core.math.autodiff.checkpoint(f, x)         // marca il nastro dei gradienti attivo
recompute(values)
```

`ComputeGraph.new()` crea un grafo vuoto. Il metodo `record_op` registra le
dipendenze nell'ordine degli operandi. Gli ingressi esterni non contribuiscono
ad alcun arco. L'uso di un valore calcolato due volte aggiunge due archi.
Riutilizzare un ID di uscita o usare un ingresso come uscita restituisce un
errore senza modificare il grafo. La sola registrazione non calcola i gradienti.

`core.math.autodiff.TensorTape` registra esplicitamente le operazioni CPU.
Chiama `watch(&w)` su ciascuna foglia. Usa `apply` per `Add`, `Sub`, `Mul`,
`Div`, `Neg` e un `Sum` completo. Per un'operazione personalizzata, chiama
`register_vjp` e `apply_custom` sullo stesso nastro. `backward(&loss)` richiede
una loss registrata con un solo elemento. `get_grad(&w)` restituisce un
gradiente solo per le foglie che hanno contribuito alla loss.

Per mediare i gradienti su due passi, usa `accumulated_backward(&first, 2,
false)`, chiama nuovamente `watch` sugli stessi pesi, registra il secondo grafo
e chiama `accumulated_backward(&second, 2, true)`. Solo il passo finale rende
disponibile la media locale. Per `w = 3` e le loss `w²` e `4w`, il gradiente è
`(6 + 4) / 2 = 5`. Avvia un nuovo nastro per il batch successivo.

### Ambiti di registrazione {#recording-scopes}

`GradientScope.no_grad()` sospende la registrazione sul nastro corrente.
`GradientScope.enable_grad()` può riprendere la registrazione all'interno di
un ambito `no_grad`. `GradientScope.inference_mode()` mantiene sospesa la
registrazione attraverso chiamate annidate a `enable_grad`. Il rilascio della
guardia ripristina la modalità che la racchiude. Un'eccezione controllata
ripristina la modalità attiva all'ingresso dell'espressione `try` del blocco di
ripristino.

La registrazione segue il calcolo attivo e non richiede un provider
`AutodiffContext`. `with_no_grad(f)` e `with_inference(f)` mantengono la
guardia corrispondente mentre `f` è in esecuzione. Avviare una derivata mentre
la registrazione è sospesa segnala un errore. Un calcolo scalare eseguito
mentre la registrazione è sospesa contribuisce comunque con il suo valore al
risultato e contribuisce con zero alla sua derivata.

### Posizioni di checkpoint {#checkpoint-positions}

`core.math.autodiff.compute_checkpoint_schedule(layer_count, budget)` restituisce
le posizioni degli strati in ordine crescente. Una sequenza vuota non ha
posizioni. Per una sequenza non vuota, la posizione zero rappresenta l'ingresso
iniziale. Il budget limita quante posizioni aggiuntive conserva la
pianificazione. Nove strati con uno slot extra danno `[0, 5]`. Con otto slot,
la spaziatura a radice quadrata dà `[0, 3, 6]`.

### Checkpoint tensoriali {#tensor-checkpoints}

Nell'interprete a bytecode, `core.math.advanced.checkpoint(segment, inputs)`
esegue una volta un segmento tensoriale. Il suo `GradientCheckpoint` possiede il
segmento e i relativi tensori di ingresso. Chiama `value()` per il risultato
forward e `pullback(seed)` per una lista dei gradienti di ingresso nell'ordine
degli ingressi. Ciascun pullback ricalcola il segmento. Implementa
`CheckpointSegment.forward` in modo che il replay produca lo stesso risultato
a partire dagli ingressi salvati. Il suo `pullback` riceve quegli ingressi,
l'uscita ricalcolata e il gradiente entrante. Fornisci il prodotto
vettore-Jacobiano per la tua operazione. Il seed deve corrispondere alla forma
e al dispositivo dell'uscita e ciascun gradiente restituito deve corrispondere
al rispettivo ingresso.

Per il quadrato di 3, un seed pari a −2 dà il gradiente −12.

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

Per una sequenza di segmenti unari, `optimal_checkpoint(layers, input)`
conserva l'ingresso a ogni confine di blocco. Ciascun blocco contiene fino a
`ceil(sqrt(layers.len()))` strati. Un passaggio backward visita i blocchi in
ordine inverso, ricalcola le uscite di ciascun blocco e applica i pullback dei
segmenti dall'ultimo al primo. Una sequenza vuota restituisce l'ingresso e
propaga il seed inalterato. La funzione qualificata separatamente
`core.math.autodiff.checkpoint` marca il nastro dei gradienti attivo
nell'interprete. Usa l'API tensoriale sopra quando un passaggio backward deve
rieseguire in replay un segmento fornito.

### Ridimensionamento della loss a precisione mista {#mixed-precision-loss-scaling}

`core.math.advanced.MixedPrecisionContext.with_scale(s)` accetta un `Float`
positivo e finito. `scale_loss` applica tale scala prima di arrotondare il
risultato alla precisione di memorizzazione del tensore. Ad esempio, con scala
4 un gradiente Float32 memorizzato pari a −10 viene de-scalato a −2.5.
`unscale_and_check(&mut grads)` aggiorna ogni tensore nella lista, incluse le
viste con stride. Restituisce `false` quando qualsiasi risultato è infinito o
NaN. Quel passo dimezza la scala e azzera il contatore di crescita. Dopo 2.000
passi finiti consecutivi la scala raddoppia. Un aggiornamento mantiene la
scala precedente se il nuovo valore dovesse andare in underflow a zero o in
overflow a infinito.

### Hessiani di funzioni scalari {#hessians-of-scalar-functions}

`hessian(f)(&point)` valuta la callback una sola volta e restituisce una
`Matrix<Float>` quadrata in ordine per righe. Ciascuna coordinata di ingresso ha
la propria derivata, incluse coordinate con valori uguali. Un punto vuoto dà
una matrice zero-per-zero. La callback accetta un `Vector<Float>` condiviso e
restituisce un `Float` finito. Usa `point.get_or(i, 0.0)` per leggere una
coordinata.

`hvp(f, &point, &direction)` calcola l'Hessiano per una direzione in un solo
passaggio direzionale. Accetta una componente di direzione finita per ciascuna
coordinata di ingresso. Per `f(x, y) = x³ + 2xy + xy²` in `(-2, 3)`, le righe
dell'Hessiano sono `[-12, 8]` e `[8, -4]`. La direzione `(2, -3)` dà
`(-48, 28)`.

Entrambe le operazioni differenziano le istruzioni scalari raggiunte dalla
callback. Rifiutano una coordinata di ingresso non finita e segnalano un errore
se la callback memorizza una coordinata differenziata in un campo di un record.

### Derivate scalari in modalità forward {#scalar-forward-mode-derivatives}

`jvp(f, x, direction)` restituisce un `JVPResult`. Chiama `primal()` per
prendere in prestito il valore di `f(x)` e `tangent()` per prendere in prestito
la derivata direzionale. La callback viene eseguita una sola volta. Per il
quadrato di 3, una direzione pari a −2 dà un valore primale di 9 e una
tangente di −12. Una direzione nulla dà una tangente nulla. Per una funzione
che restituisce sempre 3, la tangente è zero anche quando anche il suo ingresso
è uguale a 3.

L'interprete e il backend nativo macOS supportano questi polinomi `Float`,
inclusa una callback che cattura un coefficiente indipendente. Una
registrazione di gradiente annidata solleva un errore di differenziazione di
ordine superiore. Passare un record con una propria implementazione di
`Differentiable` solleva un errore di portatore non supportato durante la
differenziazione scalare forward.

### Gradienti scalari nell'interprete {#scalar-gradients-in-the-interpreter}

`grad(f)` restituisce una funzione derivata. `value_and_grad(f)` restituisce
una funzione che valuta il primale una sola volta e restituisce sia il suo
valore sia la sua derivata. Il tipo di ingresso per queste funzioni sincrone
implementa `Differentiable` e `Copy`. Un testimone `Copy` garantisce che il
ritiro dell'ingresso non possa eseguire un distruttore dell'utente. Le
interfacce generali `vjp` e `jvp` accettano un ingresso `Differentiable`. Il
loro nastro scalare esegue aritmetica `Float` nell'interprete.

Per `f(x) = (x − 2)⁴ + x`, `value_and_grad(f)(4.0)` dà `(20.0, 33.0)` e
`value_and_grad(f)(-1.0)` dà `(80.0, -107.0)`.

`grad_argnums(f, positions)` accetta una callback con un argomento
posizionale. Selezionare `[0]` restituisce una lista contenente il cotangente
di quell'argomento. Selezionare `[]` valuta la callback una volta e restituisce
una lista vuota. Una posizione ripetuta o un indice esterno alla lista dei
parametri della callback solleva un errore quando la trasformazione viene
costruita.

`jacobian` e `gnvp` accettano una callback di tipo `fn(&Vector<Float>) ->
Vector<Float>`. I loro ingressi e le loro derivate sono vettori. L'esecuzione di
questi prodotti su vettori non vuoti richiede la registrazione di aggregati, che
il nastro scalare dell'interprete non supporta.

`vjp(f, x)` valuta `f` una sola volta. Il risultato conserva il proprio valore
primale e le operazioni registrate. Chiama `primal()` per prendere in prestito
quel valore e `pullback(seed)` per moltiplicare la derivata per un seed
cotangente. Ogni pullback parte dal seed fornito, così puoi riutilizzare un
risultato dopo aver differenziato un altro ingresso.

Per `f(x) = x³ − 4x + 1`, il primale in 2 è 1 e la derivata è 8. Un seed di
−0.5 dà −4. In −1 il primale è 4 e la derivata è −1. Un seed di 3 dà quindi
−3. L'interprete conserva il nastro scalare registrato dopo che il risultato
esce dall'ambito, quindi registrazioni ripetute possono aumentare l'uso di
memoria.

Nell'interprete, ciascuna registrazione scalare può contenere fino a 65.536
nodi tensoriali. L'ingresso, i risultati intermedi e qualsiasi operando
registrato separatamente contano ai fini di questo limite. Se il nastro non può
memorizzare un'altra operazione, l'interprete rifiuta quella derivata. Una
nuova registrazione inizia con la propria capacità.

Durante la registrazione di gradienti scalari `Float`, un metodo sorgente
numerico selezionato contribuisce con l'aritmetica eseguita dal suo corpo. Il
ricevitore e gli argomenti espliciti mantengono i propri collegamenti ai
gradienti attraverso la chiamata, così come lo scalare restituito. Ciò copre
valori diretti e riferimenti locali passati a un `self` per valore. I ricevitori
a riferimento la cui origine nel nastro dei gradienti non può essere recuperata
producono un errore di gradiente non supportato. Una regola di derivata
incorporata per un nome come `sin` si applica quando viene eseguita tale
operazione incorporata. Un metodo sorgente con quel nome segue il proprio corpo.

Questo comportamento dell'interprete non stabilisce la differenziazione
tensoriale o nativa, né convalida la trasformazione separata del compilatore
per le funzioni `@differentiable`. Vedi
[compilazione autodiff](/it/docs/architecture/compilation-pipeline#phase-4a-autodiff-compilation).

### Attenzione a prodotto scalare scalato {#scaled-dot-product-attention}

`core.math.autodiff.memory_efficient_attention(q, k, v)` accetta query di
forma `[B,H,Q,D]`, chiavi di forma `[B,H,K,D]` e valori di forma `[B,H,K,V]`.
La sua uscita ha forma `[B,H,Q,V]`. Tutti e tre i tensori condividono un
dispositivo. Ciascun batch e ciascuna testa calcola il proprio softmax sulle
chiavi con una scala pari a `1 / sqrt(D)`. La larghezza delle caratteristiche
deve essere positiva e una sequenza di query non vuota richiede almeno una
chiave.

`memory_efficient_attention_pullback(q, k, v, dy)` accetta un cotangente con
la forma dell'uscita e restituisce i tre gradienti di ingresso nell'ordine
query, chiavi e valori. Il pullback ricalcola una riga di pesi di attenzione
alla volta. Entrambe le funzioni supportano tensori CPU `Float` e `Float32`
nell'interprete. Chiama direttamente il pullback tensoriale per questa
operazione.

Per un batch e una testa, query `[0, ln(3)]` e chiavi `[0, 1]` danno
probabilità di riga `[1/2, 1/2]` e `[1/4, 3/4]`. Con valori
`[[2, -1], [6, 3]]`, l'uscita è `[[4, 1], [5, 2]]`. Un cotangente di uscita
pari a `[[2, -1], [-3, 2]]` dà gradienti di query `[1, -0.75]`.

### Valori tangenti e coefficienti scalari {#tangent-values-and-scalar-coefficients}

`core.math.differentiable` definisce `Differentiable` e `AutodiffScalar`.
Entrambi sono disponibili tramite `core.math` e `core.math.autodiff`. Chiama
`primal.zero_tangent()` per un elemento neutro additivo. Un vettore mantiene la
propria lunghezza, una matrice mantiene i propri conteggi di righe e colonne e
un tensore dinamico usa la forma e il dispositivo del tensore primale.

`Float`, `Vector<Float>` e `Matrix<Float>` implementano `Differentiable`. Le
loro tangenti hanno lo stesso tipo del primale. `scale_tangent` moltiplica
ciascun elemento per il coefficiente fornito e restituisce la tangente scalata.
I tensori dinamici implementano il protocollo per elementi che soddisfano
`AutodiffScalar`, che estende `RealField` con `from_float(value: Float) -> Self`.

La conversione `Float` preserva il coefficiente. La conversione `Float32`
arrotonda a binary32. Ad esempio, 16777217 si converte in 16777216 come
`Float32` e rimane 16777217 come `Float`. Queste conversioni consentono alle
regole tensoriali di esprimere una costante nel tipo dell'elemento.
L'implementazione scalare autonoma di `Differentiable` è per `Float`. I record
definiti dall'utente possono implementare direttamente il protocollo.
`@derive(Differentiable)` segnala l'avviso `W0507` perché il compilatore non
dispone di alcun generatore per tale protocollo.

---

## Livello 7 — Reti neurali {#layer-7-neural-networks}

Scegli un contratto forward in base alle dipendenze di cui lo strato ha
bisogno. `Module<In, Out>` ha un `forward(&self, input: In) -> Out` privo di
contesti. `StochasticModule<In, Out>` dichiara `using [Random, ComputeDevice]`
sulla stessa operazione. Importa `Random` da `core.context.random` e
`ComputeDevice` da `core.math.gpu`. Entrambi i protocolli espongono
`parameters()` e `parameters_mut()` per prendere in prestito i pesi tensoriali.

```verum
fn predict<M: Module<Int, Int>>(layer: &M, input: Int) -> Int {
    layer.forward(input)
}

fn sample<M: StochasticModule<Int, Int>>(layer: &M, input: Int) -> Int using [Random, ComputeDevice] {
    layer.forward(input)
}
```

`Linear`, `Embedding`, `Conv1d`, `Conv2d` e gli strati di normalizzazione
implementano `Module`. I loro costruttori possono richiedere un dispositivo o
un'inizializzazione casuale anche quando il loro passaggio forward è privo di
contesti. `Dropout`, `MultiHeadAttention`, `FeedForward` e `TransformerBlock`
implementano `StochasticModule`. I blocchi di attenzione e transformer
accettano `AttentionInput(input, mask)`. Per un modello a spazio di stato
contenente attenzione, usa il vincolo stocastico quando chiami `Jamba`,
`JambaLayer` o `MoETransformerBlock`.

`Dropout.new(p)` accetta `0 ≤ p < 1` e parte in modalità addestramento. `eval()`
lo commuta in inferenza. L'inferenza e l'addestramento con `p == 0`
restituiscono l'ingresso invariato ed effettuano zero estrazioni casuali. Con
`p` positivo, l'operazione forward campiona una maschera e scala gli elementi
mantenuti per `1 / (1 - p)`. Una chiamata a un provider `Random` iniettato
implementato con normali metodi di record può anche fallire a runtime durante la
selezione del metodo del provider.

Usa `Parameterized.params()` e `params_mut()` per i record di parametri con
stato del gradiente. `Parameter.from_tensor(data)` accetta un tensore float
esistente. `Parameter.new(shape)` crea zeri e richiede `ComputeDevice`. Un
ottimizzatore riceve i riferimenti mutabili ai parametri in `step` e
`zero_grad`. Sia `SGD.simple(lr)` sia `AdamW.new(lr, weight_decay)`
supportano la lettura e la modifica del tasso di apprendimento tramite
`Optimizer`.

`core.math.simple.train` accetta un modello che implementa sia
`Trainable<SimpleTensor, SimpleTensor>` sia `Parameterized`. Implementa
`zero_grad` per azzerare i gradienti del modello e `backward` per accumulare
la derivata fornita nei suoi parametri. Ciascun batch non vuoto fornisce un
indice di classe intero per riga di logit. Il ciclo di addestramento azzera i
gradienti, esegue i passaggi forward e backward del modello, quindi passa
`params_mut()` ad `AdamW.step`. L'ottimizzatore mantiene i propri momenti tra
le epoche nella stessa chiamata a `train`. Un'epoca vuota lascia i pesi
invariati.

Ad esempio, considera un modello a due classi che aggiunge un bias per classe a
ingressi nulli. Inizia entrambi i bias a `1.0` e addestra sulla classe `1`, una
volta per epoca. Sull'interprete VBC CPU, due epoche al tasso di apprendimento
predefinito `0.001` e decadimento dei pesi `0.01` danno bias di circa
`0.9979800363` e `1.0019799639`. La loss riportata scende da `0.6931` a
`0.6921`.

In modalità addestramento, `BatchNorm.new(channels).forward(input)` mantiene
l'asse 1 per i canali e calcola la media e la varianza della popolazione di
ciascun canale attraverso il batch e tutti gli assi spaziali. L'uscita ha la
stessa forma dell'ingresso. Con la scala iniziale pari a uno e l'offset pari a
zero, un canale con ingresso costante produce zeri.

| Operazione | Ingressi |
| --- | --- |
| `Linear.new` | Ampiezza in ingresso, ampiezza in uscita, flag di bias |
| `Embedding.new` | Dimensione del vocabolario, ampiezza dell'embedding |
| `Conv2d.new` | Canali in ingresso, canali in uscita, `(height, width)` |
| `LayerNorm.new` / `RMSNorm.new` / `BatchNorm.new` | Slice della forma / ampiezza / numero di caratteristiche |
| `MultiHeadAttention.new` | Ampiezza dell'embedding, numero di teste, probabilità di dropout |
| `FeedForward.new` | Ampiezza, ampiezza nascosta, probabilità di dropout, attivazione |
| `TransformerBlock.new` | Ampiezza, numero di teste, ampiezza nascosta, probabilità di dropout |
| `RoPE.new` | Ampiezza pari positiva e base di frequenza positiva |
| `SGD.new` | Tasso di apprendimento, momento, decadimento dei pesi |
| `CosineScheduler.new` | Tasso iniziale, tasso minimo, passi di warmup, passi totali |
| `LinearWarmup` | `target_lr` e `warmup_steps` |
| `cross_entropy_loss` | Logit float `[batch, classes]` e indici di classe interi `[batch]` |
| `mse_loss` / `binary_cross_entropy` | Tensori di predizione e obiettivo |
| `clip_grad_norm` | Lista mutabile di parametri e norma massima non negativa |

Le funzioni di attivazione includono `relu`, `gelu`, `silu`, `sigmoid`,
`softmax_axis` e `softplus`.

---

## Livello 8 — SSM e calcolo distribuito {#layer-8-ssm-distributed}

### `math.ssm` — modelli a spazio di stato {#math-ssm-state-space-models}

```verum
S4Layer<D, N>.dplr_init()
Mamba<D, N>.new(vocab_size, n_layers, expand_factor, conv_kernel)
BiMambaBlock<D, N>.new(expand_factor, conv_kernel)
MoELayer<D, H, E>.new(strategy, activation, balance_loss, capacity_factor)

public type RoutingStrategy is TopK { k: USize } | ExpertChoice { k: USize } | SoftMoE;
public type BalanceLoss is Auxiliary { coefficient: Float } | ZLoss { coefficient: Float } | Combined { aux: Float, z: Float };
```

### `math.distributed` {#math-distributed}

Nell'interprete a bytecode, `DataParallel<M, I, O>.new(model, devices)`
configura un `Module<DynTensor<I>, DynTensor<O>>` clonabile per elaborare un
batch di righe. `I` e `O` hanno come valore predefinito `Float`. Passa una
slice non vuota di voci `Device.CPU`. Su una singola voce CPU, `forward` chiama
una volta il modello originale. Con più voci visita in ordine gli shard non
vuoti, assegnando a ciascuno un clone del modello. Le dimensioni degli shard
differiscono al più di una riga, con le righe extra assegnate ai primi shard.
Ad esempio, cinque righe e due voci producono batch di tre e due. Le uscite
vengono concatenate lungo l'asse zero nell'ordine degli ingressi. Un batch
vuoto passa una volta attraverso il modello originale.

`parameters()` e `parameters_mut()` espongono i pesi del modello originale. Le
modifiche apportate lì sono visibili ai cloni creati dal successivo `forward`.
Le voci GPU vengono rifiutate al momento della costruzione del wrapper. Su
macOS, la compilazione nativa di un forward multi-replica può arrestarsi prima
dell'esecuzione quando il compilatore non riesce a determinare la memoria di un
array impaccato attraverso i rami.

`ProcessGroup.world()` legge `WORLD_SIZE` e `RANK` del worker avviato, oppure
`OMPI_COMM_WORLD_SIZE` e `OMPI_COMM_WORLD_RANK` di Open MPI. Ciascuna coppia
deve essere fornita insieme. Se esistono entrambe le coppie, le loro dimensioni
e i loro ranghi devono concordare. Senza alcuna coppia, un processo ha rango
zero in un mondo di dimensione uno. `ProcessGroup.from_ranks(ranks)` accetta una
lista ordinata non vuota di ranghi world distinti. Il suo `rank()` è la
posizione del chiamante in tale lista. Un chiamante esterno al gruppo non può
partecipare. [Ambiente del worker](https://docs.pytorch.org/docs/stable/elastic/run.html) · [Ambiente Open MPI](https://docs.open-mpi.org/en/main/tuning-apps/environment-var.html)

In un gruppo singleton, le riduzioni preservano i valori forniti. `all_gather`
e `gather` aggiungono un asse iniziale di lunghezza uno. `broadcast` e
`gather` identificano la propria sorgente o destinazione tramite il rango
world. Una collettiva che richiede un secondo processo segnala che il trasporto
inter-processo non è disponibile.

`ColumnParallelLinear.new(in_features, out_features, group, gather_output)`
suddivide le caratteristiche in uscita tra il gruppo. Con la raccolta
disabilitata ciascun rango restituisce le proprie colonne di uscita.
`RowParallelLinear.new(in_features, out_features, group, input_is_parallel)`
suddivide le caratteristiche in ingresso. Entrambi i costruttori richiedono
`Random` e `ComputeDevice` e il numero di caratteristiche partizionate deve
dividersi esattamente per la dimensione del gruppo. `with_bias()` aggiunge un
bias addestrabile inizializzato a zero. `parameters_mut()` espone la matrice
dei pesi locale seguita dal bias opzionale.

`RowParallelLinear.local_contribution(input)` calcola il prodotto locale prima
della somma o del bias. Per l'ingresso completo `[1, 2, 3, 4]` e le righe di
pesi locali `[1, 2]` e `[3, 4]`, i due contributi sono `5` e `25`. Con
`input_is_parallel` abilitato, passa solo le caratteristiche di ingresso di
questo rango. Un `forward` completo row-parallel somma i contributi e aggiunge
il bias una sola volta. Richiede la collettiva di gruppo, così come un
`forward` column-parallel con raccolta.

`DistributedDataParallel` accetta un modello e un gruppo di processi.

`PipelineParallel.new(stages, stage_devices, num_microbatches)` accetta una
lista ordinata di stadi `CheckpointSegment<T>` unari e i relativi ranghi world.
Per `OneFOneBSchedule` locale, `forward_backward_1f1b(inputs, &objective)`
esegue ogni microbatch attraverso ogni stadio, applica l'obiettivo scalare,
quindi chiama il `pullback` di ciascuno stadio in ordine inverso. Un
posizionamento remoto fallisce prima che il primo stadio venga eseguito. Le
altre varianti di pianificazione non dispongono di esecutore.

L'obiettivo è un `CheckpointSegment<T>` unario la cui uscita ha un solo
elemento. Il suo pullback riceve un seed pari a `1 / num_microbatches`. Il
`PipelineStep<T>` restituito espone la loss media tramite `mean_loss()` e un
gradiente di ingresso per microbatch, nell'ordine degli ingressi, tramite
`input_gradients()`. Per gli ingressi `2` e `−1`, stadi `x²` e `3x + 1` e un
obiettivo quadratico, la loss media è `92.5` e i gradienti di ingresso sono
`156` e `−24`.

`FSDP<M, In, Out>` avvolge un `Module<In, Out>`. I tipi di ingresso e di uscita
hanno come valore predefinito `DynTensor<Float>`. In un gruppo singleton,
ciascun parametro e il relativo gradiente mantengono le proprie forme e i propri
valori originali. Le chiamate a `parameters_mut()` modificano il modello
utilizzato dal successivo `forward`. `NoShard` e `ShardGradOp` possono eseguire
localmente un forward replicato. Con più partecipanti, `FullShard` richiede
uno scambio di parametri e `reduce_scatter_grads()` richiede uno scambio di
gradienti. Richiedere uno dei due scambi o configurare la precisione mista
produce un errore prima di una chiamata al modello o di un aggiornamento dei
parametri.

`ActorMesh.spawn(dims, init, capacity)` crea attori locali e mailbox FIFO
delimitate. Il launcher supporta un solo host. Chiama `init(rank)` una volta
per GPU logica e slot di pipeline in ordine di rango. Ad esempio,
`MeshDims.new(1, 2, 2)` crea quattro attori con ranghi da 0 a 3. Usa
`mesh.state_at(rank)` per leggere lo stato corrente di un attore.

Chiama `mesh.broadcast(message)` con un messaggio clonabile del tipo
dell'attore. La sua `List<Bool>` registra se ciascuna mailbox ha accettato il
messaggio in ordine di rango. Una mailbox piena o chiusa restituisce `false`.
Chiamare `mesh.process_one(rank)` consegna il messaggio più vecchio a
quell'attore e restituisce la sua risposta opzionale. Una mailbox vuota segnala
`TryRecvError.Empty` finché è aperta e `TryRecvError.Disconnected` dopo la
chiusura.

`mesh.slice_mesh(selector)` seleziona ranghi lungo gli assi host, GPU e
pipeline. Due selezioni sovrapposte indirizzano gli stessi attori. Passa la
mesh originale al metodo `broadcast`, `process_one` o `close` di una selezione.
Per una mesh con due GPU e due slot di pipeline, selezionare la GPU 1 e tutti
gli slot di pipeline seleziona i ranghi 2 e 3.

`RdmaRef<T>.from_local(value, actor)` trasferisce la proprietà al trasporto.
Fornisci un `RdmaContext` fidato con un ID di dominio univoco e implementa
`RdmaPayload` per il tipo del valore. Ciascun token di regione identifica una
singola generazione di una registrazione. `fetch` e `write` controllano il
dominio e la vitalità prima del trasferimento. Una registrazione può scadere
dopo `is_valid()`, quindi il provider deve ricontrollare il proprietario e la
generazione quando legge o scrive. La libreria standard non fornisce alcun
driver RDMA hardware.

---

## Livello 9 — Agenti, RAG, guardrail {#layer-9-agents-rag-guardrails}

### `math.agent` {#math-agent}

`StructuredOutputPrompt<T>` accetta un messaggio di sistema e fornisce lo
Schema JSON restituito da `T.json_schema()`. Implementa `JsonSchemaType` e
`TryFrom<JsonValue, Error = AgentParseError>` sul tipo risultato. Gli esempi
passati ad `add_example` usano `core.encoding.json.JsonValue`.
`parse_response` accetta un documento JSON completo o una risposta JSON in un
blocco delimitato, rifiuta chiavi di oggetto duplicate e propaga l'errore di
conversione del tipo risultato. Un errore di sintassi porta il proprio offset in
byte nella risposta.

`FunctionCall.parse_arguments<T>()` legge un documento JSON completo dalla
chiamata. Implementa `TryFrom<JsonValue, Error = AgentParseError>` su `T` per
convalidare gli argomenti decodificati. Testo finale residuo, blocchi Markdown
delimitati e valori rifiutati dalla conversione restituiscono un errore.

`PromptTemplate<Params>` usa i valori testuali forniti da `Params.to_map()`.
Per un modello come `é {name}, {name}`, il rendering con il nome `Ada` produce
`é Ada, Ada`. Il rendering preserva segnaposto sconosciuti e parentesi graffe
all'interno dei valori sostitutivi. Usa `validate(&params)` per verificare che
ogni segnaposto abbia un valore fornito.

`Agent.think(&mut self, observation: Text)` restituisce una risposta `Text`.
`Agent.act(&mut self, action: Text)` restituisce `Result<JsonValue, Error>`.
Il suo valore di successo usa `core.encoding.json.JsonValue`. Entrambi i
metodi ricevono una richiesta posseduta, che un agente con stato può salvare
dopo il ritorno della chiamata.

Registra un `Tool` con `LLMAgent.with_tool(tool)` o
`ReActAgent.with_tool(tool)` e usa l'agente restituito. `Tool.execute` riceve
una `Map<Text, JsonValue>` condivisa e restituisce `Result<JsonValue, Error>`.
Uno strumento che somma il conteggio dei caratteri di un'etichetta a un numero
riceve il testo `é,к` e l'intero `7` da `score(label="é,к", count=7)` e può
restituire `JsonValue.JsonInt(10)`. La forma JSON
`{"name":"score","arguments":{"label":"x","count":3}}` passa gli stessi tipi di
argomento. Uno strumento sconosciuto o un argomento con nome malformato
restituisce un errore.

Una chiamata a uno strumento riuscita aggiunge il proprio risultato JSON alla
conversazione. Un'esecuzione ReAct presenta tale risultato al modello come
successiva osservazione, oppure presenta l'errore quando uno strumento
fallisce. Una risposta finale termina il ciclo. L'esaurimento di
`with_max_iterations(n)` restituisce un errore. Sostituire uno strumento sotto
lo stesso nome preserva lo strumento in qualsiasi altro agente che ancora lo
possieda. Chiamate `act` dirette consecutive sullo stesso `LLMAgent` registrato
possono segnalare una diagnostica di riferimento memorizzato durante il
controllo dei tipi.

Un `LLMAgent` include il prompt di sistema e i turni precedenti quando genera
una risposta. `generate(&prompt)` legge la cronologia della conversazione.
`think(observation)` salva inoltre il messaggio utente e la risposta
dell'assistente come un unico turno. Chiamare `reset()` cancella i turni e
preserva il prompt di sistema.

`with_max_tokens(n)` limita ciascuna risposta a `n` token generati. Un budget
zero salta la chiamata al modello. Con un budget positivo, il tokenizer deve
fornire un prefisso non vuoto. Il modello riceve il prefisso completo a ogni
passo e fornisce logit di forma `[1, prefix length, vocabulary]`. La
generazione si arresta prima di aggiungere EOS (ID token 2) alla risposta.

`GuardedAgent.new(agent, input_guardrail, output_guardrail)` accetta
implementazioni distinte di `Guardrail`. Ad esempio, un
`LengthGuardrail.max_only(3).with_truncation()` in ingresso passa `"écl"`
all'agente per l'osservazione `"éclair"`. La regola in uscita controlla la
risposta di `think`. Un'azione bloccata restituisce un errore prima che `act`
raggiunga l'agente sottostante.

`GuardedAgent<A>` imposta per default entrambi i tipi di politica a
`GuardrailChain`. Una catena che possiede regole eterogenee solleva un errore a
runtime quando rilascia una regola cancellata. Chiamate mutabili ripetute su
un agente con queste catene possono anche produrre una diagnostica di
riferimento memorizzato durante il controllo dei tipi. I tipi concreti di
regole preservano le proprie informazioni di proprietà.

`LlmTokenizer.encode(&text)` restituisce una `List<U32>` e `decode(tokens)`
accetta uno `&[U32]`. Per fornire ID token a un modello, costruisci un tensore
CPU con `DynTensor.from_indices(values, shape)`. I valori in ingresso sono un
`&[USize]` in ordine per righe e il loro conteggio deve essere uguale al
prodotto delle dimensioni. `to_indices()` restituisce i valori interi esatti
in ordine per righe.

`SpeculativeDecoder.new(draft, target, k)` accetta due modelli causali che
implementano `Module<DynTensor<USize>, DynTensor<Float>>`. Passa un tensore di
token CPU non vuoto di forma `[1, length]` a `generate_step(&ids)`. Ciascun
modello riceve un prefisso completo e restituisce logit di forma
`[1, prefix length, vocabulary]`. Il modello draft propone `k` token greedy.
Una singola chiamata al modello target verifica le proposte rispetto alle
predizioni dalle posizioni di ingresso precedenti.

Il risultato è una coppia contenente la `List<U32>` emessa e la sua
lunghezza. Al primo disaccordo, la lista termina con la correzione del target.
Se tutte le proposte coincidono, la lista include un token aggiuntivo del
target. Un budget pari a zero chiama il target una sola volta e restituisce un
token.

`ContinuousBatcher.new(model, max_batch_size)` accetta una dimensione di batch
positiva. Invia gli ID token e un budget di generazione con `add_request` e
conserva l'ID richiesta restituito. Ciascun `step()` ammette le richieste in
coda nell'ordine di arrivo, effettua una chiamata al modello per le richieste
attive che necessitano di token e restituisce le coppie `(id, tokens)`
completate. Una richiesta si completa al raggiungimento del budget di token o
su EOS (ID token 2). Una richiesta con budget zero restituisce una lista vuota.
Un budget positivo richiede un prefisso non vuoto.

Il modello riceve un tensore CPU con padding a destra di forma `[batch, time]`
e restituisce logit di forma `[batch, time, vocabulary]`. Lo scheduler preleva
ciascuna predizione in corrispondenza del token finale di quella richiesta. Un
passo contenente solo richieste con budget zero salta la chiamata al modello.

Nell'interprete, `sample_top_p(logits, p)` tratta gli elementi di un
`DynTensor<Float>` non vuoto come un'unica distribuzione. Ordina le probabilità
dei token dalla più alta alla più bassa, conserva il prefisso più corto la cui
somma di probabilità sia almeno `p` e campiona all'interno di quel prefisso.
Lo `U32` restituito è l'indice in ordine logico per righe. A massa di
probabilità nulla, il campionatore seleziona il token più probabile. Un
tensore vuoto o un `p` esterno a `[0, 1]` solleva un errore. Il backend nativo
abbassa questa operazione ad argmax per ogni `p`.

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

`QuantizedLinear.from_float(&layer, bits)` costruisce uno strato di inferenza
da un `Linear` e ne preserva il bias opzionale. Ciascuna riga di uscita della
matrice dei pesi ottiene la propria scala e il proprio zero-point. Entrambe le
ampiezze di codice supportate, 4 e 8 bit, usano una memorizzazione a byte con
segno. Sull'interprete, `forward` accetta un vettore di ingresso o un batch di
vettori la cui ultima dimensione è l'ampiezza di ingresso.

`CallableTool<Params, Output>` analizza un documento JSON e invoca la funzione
fornita quando `Params.try_from` accetta il suo valore. Implementa
`JsonSchemaType` e `TryFrom<JsonValue, Error = AgentParseError>` sul tipo dei
parametri e `Into<JsonValue>` sul tipo di uscita. Ad esempio, uno strumento che
raddoppia un intero non negativo restituisce `JsonValue.JsonInt(14)` per il
testo dell'argomento `7`. JSON malformato e valori rifiutati dal tipo dei
parametri producono un errore.

`FunctionCallingAgent.with_tool(tool)` registra un `ExecutableTool`. Il suo
schema fornisce il nome, la descrizione e lo schema dei parametri inviati al
modello. `generate_with_tools(messages)` accetta una risposta del modello con
un array `tool_calls`. Ciascuna voce fornisce un ID, un nome e un valore
argomento JSON. Ad esempio, questa risposta invoca due strumenti aritmetici in
ordine.

```json
{"tool_calls":[{"id":"first","name":"offset","arguments":2},{"id":"second","name":"scale","arguments":4}]}
```

Quando `offset` somma tre e `scale` moltiplica per tre, l'ingresso successivo
del modello contiene `5` sotto `first` e `12` sotto `second`. Anche gli
errori degli strumenti portano il proprio ID di chiamata. Il modello può quindi
restituire il proprio testo finale. Un batch che supera il budget rimanente
esegue zero chiamate. Un argomento mancante o un batch vuoto restituisce un
errore. `ToolChoice.Required` richiede una chiamata iniziale, `Specific(name)`
controlla l'intero batch rispetto a quel nome e `None` salta l'invio agli
strumenti.

`FunctionCallResult.success(id, value).to_message_content()` restituisce
`MessageContent.FunctionResultContent`. Il suo campo pubblico `name` contiene
l'ID della chiamata e il suo campo pubblico `content` contiene il testo JSON
del risultato.

`MemoryStore.new(model, dimension)` accetta un modello di embedding che
restituisce un vettore finito e non nullo della dimensione specificata per
ciascun testo. `add(content, metadata)` memorizza una voce.
`add_batch(contents, metadata_list)` associa ciascun testo alla mappa di
metadati alla stessa posizione e richiede liste di uguale lunghezza.

`retrieve(&query, k)` restituisce fino a `k` coppie di testo e similarità del
coseno, ordinate per punteggio con le voci precedenti per prime in caso di
parità. Un archivio vuoto o un limite pari a zero restituisce una lista vuota
senza invocare il modello. `remove(predicate)` rimuove ogni voce i cui
metadati soddisfano il predicato.

### `math.guardrails` {#math-guardrails}

Usa `ClassificationResult.new()` per creare un risultato vuoto. Chiama
`set_score(label, score)` per registrare o sostituire una confidenza compresa
tra 0 e 1 inclusi. `get(&label)` restituisce `Maybe<Float>`. Un'etichetta
mancante restituisce `Maybe.None`. Un punteggio pari a zero restituisce
`Maybe.Some(0.0)`. `exceeds_threshold(&label, threshold)` accetta l'uguaglianza
e restituisce `false` per un'etichetta mancante.

| API | Scopo |
|---|---|
| `ContentClassifier.new(model)` | Avvolge un modello con le soglie di categoria predefinite. |
| `Guardrail` | Protocollo per verificare il testo in ingresso e in uscita. |
| `PIIFilter.with_patterns(patterns, replacement)` | Usa pattern di oscuramento e testo sostitutivo forniti dal chiamante. |
| `TopicGuardrail.new(classifier, allowed_topics, blocked_topics)` | Controlla i punteggi degli argomenti rispetto alle liste configurate. |
| `GuardrailChain.new(mode)` | Assembla controlli in ingresso e in uscita sotto una `GuardrailMode`. |
| `GuardedAgent.new(agent, input_guardrails, output_guardrails)` | Collega controlli separati all'ingresso e all'uscita dell'agente. |

### `math.rag` {#math-rag}

```verum
public type Document is { public id: Text, public content: Text, public metadata: Map<Text, Value>, public embedding: Maybe<DynTensor<Float>> };
VectorStore is protocol { ... };
HNSWIndex.new(dim, m, ef_construction)
TextChunker.new(chunk_size, overlap)
BM25Index.new()
HybridRetriever.new(dense_store, sparse_index)   // dense_weight predefinito a 0.5
RAGPipeline.new(embedder, generator, vector_store)
```

`VectorStore.add` accetta una slice presa in prestito di documenti. Un chiamante
può costruire una `List<Document>` locale e passare la sua slice a uno store
generico. Uno store che conserva documenti oltre la chiamata deve possedere i
dati che trattiene. L'implementazione HNSW clona i documenti che possiedono
embedding.

`TextChunker.chunk` misura dimensione e sovrapposizione in valori scalari
Unicode. Il separatore conta ai fini della dimensione obiettivo. Con un
obiettivo di quattro, una sovrapposizione di uno e `|` come separatore,
`A𝄞|λ|界` produce `A𝄞|λ` e `λ|界`. I paragrafi rimangono intatti, quindi un
frammento può superare l'obiettivo.

`TextChunker.chunk_with_metadata(&text, &metadata)` restituisce una lista di
documenti. Ciascun documento possiede una mappa di metadati con le voci
fornite, l'indice in base zero `chunk_index` e il conteggio `total_chunks`.
Un `source` testuale fornisce il prefisso dell'ID documento. Ad esempio, un
source pari a `manual` dà `manual_0` e `manual_1`. Un source mancante o un
source di un altro tipo dà il prefisso `doc`. La mappa in ingresso conserva il
proprio contenuto originale.

`Document.clone()` assegna alla copia una propria mappa di metadati. Puoi
sostituire o aggiungere una voce di metadati sulla copia mentre il documento
originale mantiene le proprie voci.

`HNSWIndex.search(&query, k)` ordina i vicini per distanza euclidea e
restituisce fino a `k` coppie di ID documento e punteggio di similarità. Il
punteggio è `1 / (1 + distance)`, quindi i vicini più prossimi appaiono per
primi. Una ricerca con `k = 0` restituisce una lista vuota.

---

## Matematica pura {#pure-mathematics}

Interfacce, modelli eseguibili e assunzioni matematiche esplicite usate dal
sistema di verifica e da `theory_interop`. Il supporto varia per ramo: un
protocollo dichiarato, un controllo booleano delle leggi e una dimostrazione
verificata dal kernel forniscono garanzie differenti.

- **`algebra`** — gruppi, anelli, campi, reticoli, moduli.
- **`graph`** — strutture di grafo categoriali, simpliciali e spettrali.
  `graph.dijkstra` calcola i pesi minimi da un vertice in un grafo orientato
  con pesi degli archi non negativi. La `Map` restituita assegna zero al
  vertice di partenza, anche se è assente dal grafo, e omette gli altri vertici
  non raggiungibili. Archi paralleli e archi di peso zero partecipano allo stesso
  calcolo dei cammini. L'interprete esegue l'algoritmo su `AdjacencyList`. Su
  macOS, la compilazione nativa si arresta durante la risoluzione dell'iteratore
  di intervallo intero nella scansione della distanza minima.
- **`category`** — categorie, funtori, trasformazioni naturali, aggiunzioni,
  monadi, limiti, colimiti.
- **`topology`** — topologia generale, varietà, omologia.
- **`analysis`** (e `analysis_axioms`) — analisi reale, analisi funzionale, teoria della misura.
- **`logic`** — proposizioni-come-tipi, termini di prova, decidibilità.
- **`hott`** — HoTT cubica: `I`, `HottPath`, `refl`, `transport`, `hcomp`,
  `Equiv`, `IsContr`, `IsProp`, `ua`, `funext`, `S1`, `Susp`, `Trunc`,
  `Quotient`, oltre a portatori concreti `PathInt` (`refl_int`, `path_trans`,
  `path_inv`, `path_is_refl`). Un provider di quoziente `Q` usa una relazione `R`
  che implementa `QuotientRelation<A>`. Per una coppia ordinata `(a, b)`,
  `R.at(a, b)` restituisce il tipo della sua evidenza. Dato un testimone di quel tipo,
  `Q.relate(a, b, witness)` restituisce un cammino da `Q.class(a)` a
  `Q.class(b)`.
- **`hott_theorems`** — teoremi dimostrati di HoTT per trasporto, gruppoide dei
  cammini, `ap` e `PathInt` concreti (vedi sotto).
- **`cubical`** — operazioni su intervalli, `Face`, `comp`, `Glue`.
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
- **`operad`** — operad, operad `E_n`, ∞-operad.
- **`number_theory`** (e `number_theory_axioms`) — naturali di Peano,
  numeri primi, divisibilità, aritmetica modulare.
- **`coding`** — codice binario di Hamming `[7, 4, 3]` e piano di Fano `PG(2, 2)`
  (vedi sotto).

### Teoremi della teoria dei tipi omotopica (`core.math.hott_theorems`) {#homotopy-type-theory-theorems-core-math-hotttheorems}

`core.math.hott_theorems` dimostra le proprietà di trasporto, gruppoide dei
cammini, funtorialità e cammini interi sopra le primitive di `core.math.hott`
con zero dichiarazioni `axiom`:

| Gruppo | Tattica di scarico | Teoremi dimostrati |
| --- | --- | --- |
| Lemmi di trasporto (`@verify(formal)`) | `proof by cubical` | `transport_concat`, `transport_refl`, `transport_const` |
| Struttura di gruppoide dei tipi (`@verify(formal)`) | `proof by cubical` | `path_left_identity`, `path_right_identity`, `path_left_inverse`, `path_right_inverse`, `path_assoc`, `path_sym_sym` |
| Funtorialità di `ap` (`@verify(formal)`) | `proof by cubical` | `ap_concat`, `ap_sym`, `ap_id`, `ap_compose` |
| Leggi concrete su `PathInt` e uguaglianza | `proof by auto` | `path_refl_endpoints_equal`, `path_refl_source_is_base`, `path_refl_target_is_base`, `refl_paths_are_refl`, `path_inv_source_is_target`, `path_inv_target_is_source`, `path_inv_inv_source`, `path_inv_inv_target`, `path_trans_source_is_left_source`, `path_trans_target_is_right_target`, `path_trans_refl_right_target`, `path_trans_refl_left_source`, `path_eq_symmetric`, `path_eq_transitive`, `path_eq_congruence_succ`, `succ_injective`, `zero_neq_succ` |

### Codifica algebrica (`core.math.coding`) {#algebraic-coding-core-math-coding}

`core.math.coding` implementa il codice binario perfetto di Hamming `[7, 4, 3]`
su `F_2` con pura aritmetica sui bit, insieme al suo strato di peso 3 — il
piano di Fano a sette rette `PG(2, 2)`. Le parole sono maschere di bit `Int`
in cui la coordinata `j ∈ 1..=7` corrisponde al bit `j - 1` e la colonna `j`
della matrice di controllo di parità `H` è `binary(j)`, così la sindrome di un
errore su singolo bit alla coordinata `j` è uguale a `j`.

| Elemento | Firma / Valore | Semantica |
| --- | --- | --- |
| `HAMMING7_H1`, `HAMMING7_H2`, `HAMMING7_H3` | `0b1010101`, `0b1100110`, `0b1111000` | Maschere di riga per il controllo di parità del codice di Hamming `[7, 4]` |
| `hamming_weight` | `fn(w: Int{>= 0}) -> Int` | Conteggio della popolazione SWAR senza cicli (`result >= 0`) |
| `word_parity` | `fn(w: Int{>= 0}) -> Int` | Peso modulo 2 (`0` o `1`) |
| `hamming_syndrome` | `fn(w: Int{>= 0, < 128}) -> Int` | `0` sulle parole di codice, oppure coordinata `1..=7` dell'unico errore a singolo bit più vicino |
| `hamming_is_codeword` | `fn(w: Int{>= 0, < 128}) -> Bool` | `true` se e solo se `hamming_syndrome(w) == 0` |
| `hamming_correct` | `fn(w: Int{>= 0, < 128}) -> Int` | Corregge qualsiasi errore a singolo bit (identità sulle parole di codice) |
| `hamming_encode` | `fn(data: Int{>= 0, < 16}) -> Int` | Codificatore sistematico che posiziona `d0..d3` alle coordinate `3, 5, 6, 7` e i bit di parità a `1, 2, 4` |
| `hamming_decode_data` | `fn(w: Int{>= 0, < 128}) -> Int` | Estrae il nibble di dati a 4 bit (`0..15`) da una parola di codice |
| `hamming_codewords` | `fn() -> List<Int>` | Tutte le 16 parole di codice in ordine crescente |
| `fano_lines` | `fn() -> List<Int>` | Sette rette di Fano di `PG(2, 2)` come maschere di parole di codice a 7 bit di peso 3 |
| `fano_lines_points` | `fn() -> List<List<Int>>` | Sette rette di Fano come sottoinsiemi a 3 punti `{p, (p + 1) % 7, (p + 3) % 7}` di `{0..6}` |

Teoremi dimostrati (`proof by auto`) in `core.math.coding`:
`hamming7_perfect_tiling` (le sfere di raggio 1 attorno alle 16 parole di codice
tassellano univocamente tutte le 128 parole a 7 bit) e
`hamming7_weight_census` (distribuzione esatta dei pesi `1, 0, 0, 7, 7, 0, 0, 1`).

```verum
mount core.math.coding.{
    hamming_correct,
    hamming_decode_data,
    hamming_encode,
    hamming_syndrome,
};

fn hamming_roundtrip() {
    let cw = hamming_encode(0b1011);
    let flipped = cw ^ (1 << 4);            // corrompe la coordinata 5
    assert_eq(hamming_syndrome(flipped), 5);
    let repaired = hamming_correct(flipped);
    assert_eq(repaired, cw);
    assert_eq(hamming_decode_data(repaired), 0b1011);
}
```

### Modelli categoriali ed evidenza delle leggi {#categorical-models-and-law-evidence}

Una `InfinityCategory` dichiara il proprio tipo oggetto `Object`, il proprio
tipo freccia `Arrow` e le operazioni pure sugli estremi `source` e `target`.
Per `p: &F` con `F: InfPresheaf<C>`, `p.sections(c)` è il tipo delle sezioni
di quel prefascio sull'oggetto `c`. La restrizione lungo `f: C.Arrow` accetta
una sezione di tipo `p.sections(C.target(f))` e ne restituisce una di tipo
`p.sections(C.source(f))`. Una sezione proveniente da un altro prefascio o da
un altro estremo richiede evidenza che i due tipi coincidano.

Un sito accoppia una categoria con una topologia su tale categoria. Dati
`category: C` e `topology: J`, dove `J: GrothendieckTopology<C>`,
`Site.new(category, topology)` costruisce un `Site<C, J>`. I suoi metodi
`category()` e `topology()` prendono in prestito i valori forniti. Ad esempio,
su una categoria con un oggetto e la sua freccia identità, la topologia più
grossolana richiede che il crivello contenga l'identità. La topologia in cui
ogni crivello ricopre accetta anche il crivello vuoto.

Il modello terminale `point_simplicial_set()` implementa `InfinityTopos` con
un oggetto e una freccia, entrambi di tipo `()`. La sua presentazione come
prefascio usa la categoria vuota. In ogni grado, l'unica famiglia vuota di
componenti corrisponde al simplesso costante al vertice zero. Prendere una
faccia o una degenerazione rifiuta un simplesso su un vertice differente. Su
questo modello, `is_presentable()` restituisce `true` e
`is_cocartesian_closed()` controlla i due composti di valutazione e
trasposizione sull'unica freccia. Entrambi i metodi restituiscono `Bool`.
[Modello puntuale terminale](https://github.com/verum-lang/verum/blob/main/core/math/examples.vr)

Un modello `SheafInfinityTopos<C>` dichiara la propria `Topology`, un tipo di
fascificazione per ciascun prefascio e un tipo di fascio rappresentabile per la
propria immersione di Yoneda. Per un `site: Site<C, X.Topology>`,
`construct_sheaf_topos<C, X>(site)` chiama `X.from_site(site)` e restituisce
il modello `X` scelto dal chiamante.
[Dichiarazioni di fasci e siti](https://github.com/verum-lang/verum/blob/main/core/math/infinity_topos.vr)

Per morfismi geometrici `f: X → Y` e `g: Y → Z`,
`compose_geometric(f, g)` restituisce un morfismo da `X` a `Z`.
Chiamare `apply_direct_image(&simplex)` applica le azioni dirette di `f` e poi
di `g`. Chiamare `apply_inverse_image(&simplex)` applica le azioni inverse di
`g` e poi di `f`. Le due categorie intermedie devono coincidere.
`id_geometric<X>()` fornisce azioni identità che preservano il simplesso in
ingresso. La libreria memorizza le dichiarazioni di aggiunzione ed esattezza a
sinistra come booleani. La valutazione di una mappa simpliciale ne verifica
l'azione su quell'ingresso.
[Dichiarazioni dei morfismi geometrici](https://github.com/verum-lang/verum/blob/main/core/math/infinity_topos.vr)

[`core.math.category`](https://github.com/verum-lang/verum/blob/main/core/math/category.vr)
espone `Category<Obj, Mor>` con portatori espliciti di oggetti e morfismi.
`Mor` è un tipo piatto: `source` e `target` sono operazioni, non indici che
limitino quali oggetti un morfismo connetta. `compose(f, g)` significa **g dopo
f**. La sua firma non impone `target(f) == source(g)`; un modello generale deve
gestire esplicitamente tale condizione di dominio.

I metodi `left_identity`, `right_identity` e `associativity` restituiscono
`Bool`. Sono interrogazioni diagnostiche. La conformità al protocollo e un
`true` restituito non stabiliscono le leggi categoriali universali né forniscono
valori di prova del kernel.

[`core.math.concrete_accessible`](https://github.com/verum-lang/verum/blob/main/core/math/concrete_accessible.vr)
fornisce `TerminalCategory`, che implementa `Category<(), ()>`. Ha un oggetto e
una freccia, quindi ogni coppia di frecce è componibile. Le sue operazioni di
identità, composizione, sorgente e destinazione sono eseguibili; le
interrogazioni sulle leggi confrontano espressioni costruite da tali
operazioni. Il controllo dei sorgenti, un consumatore generico di categorie e
la serializzazione/esecuzione VBC esercitano questo modello concreto. Non è
un'implementazione di Set, Cat o Top e il modulo non fornisce alcun testimone
universale di accessibilità o costruzione di Grothendieck.

[`core.math.accessible`](https://github.com/verum-lang/verum/blob/main/core/math/accessible.vr)
conserva i portatori in `AccessibleCategory<Obj, Mor, kappa>` e
`LambdaPresentable<Obj, Mor, C, lambda>`, dove `C` deve implementare
`Category<Obj, Mor>`. Il metodo `underlying_object` di un oggetto presentabile
restituisce `Obj`. Queste interfacce esprimono requisiti del modello; le loro
interrogazioni booleane non sono dimostrazioni di regolarità, presentabilità o
accessibilità. Le dichiarazioni scritte come `axiom` restano assunzioni
esplicite.

[`core.math.category_finite`](https://github.com/verum-lang/verum/blob/main/core/math/category_finite.vr)
memorizza presentazioni finite. Costruire `FiniteCategory` o aggiungere una voce
di tabella non ne certifica le leggi. Le sue API di consultazione dell'identità
e della composizione restituiscono `Text` vuoto per le voci mancanti, quindi i
chiamanti non devono interpretare una voce mancante come un'identità o un
composto stabilito.

Il separato
[verificatore nativo di categorie finite](https://github.com/verum-lang/verum/blob/main/crates/verum_types/src/category_algebra.rs)
convalida un'istantanea di presentazione finita. Richiede un'identità per ogni
oggetto e un composto per ogni coppia componibile, controlla gli estremi e
verifica le equazioni di identità e associatività. Ricontrolla inoltre le voci
memorizzate in tabella, incluse quelle interessate dalla sostituzione di un
morfismo. Questo verificatore non viene invocato automaticamente dall'API di
presentazione Verum e il successo per un modello finito enumerato non dimostra
un'affermazione su una categoria infinita.

### Fondamenti di ∞-topos {#topos-foundations}

Il modulo di primo livello `core.math` riesporta `OrthomodularLattice` da
`core.math.algebra`, `MeasurableSpace` da `core.math.analysis` e
`SymmetricMonoidalCategory` da `core.math.category`.

- **`quantum_logic`** — `EpistemicHilbertSpace`, misura, commutatore.
- **`giry`** — `ProbabilityMeasure`, monade di Giry, `LlmOracle`.
  Usa `FunctorProposal.new(name, log_prob)` per fornire punteggi nell'ordine
  del vocabolario. Il metodo `softmax_probs(&proposals)` dell'oracolo
  restituisce una probabilità per proposta nello stesso ordine. A temperatura
  2, punteggi pari a `2 * ln(3)`, zero e infinito negativo danno probabilità
  di 0.75, 0.25 e zero. Infinito negativo maschera una proposta. Una lista
  vuota produce una lista vuota. Una lista non vuota deve contenere almeno un
  punteggio finito. Il metodo rifiuta NaN e infinito positivo e l'oracolo
  richiede una temperatura finita positiva.
- **`epistemic`** — grafi finiti di asserzioni e copertura dello stato.
  `Theory.is_covered_by(&witnesses)` accetta una lista di mappe da ID di
  asserzione a `EpistemicStatus`. Ciascuna asserzione obiettivo deve comparire
  in almeno una mappa al proprio stato o a uno superiore. Mappe diverse possono
  testimoniare asserzioni diverse. Un obiettivo vuoto è coperto dalla famiglia
  vuota. Un'asserzione obiettivo ritirata necessita comunque di un testimone
  sotto il proprio ID.
  [Dichiarazioni di teoria e stato](https://github.com/verum-lang/verum/blob/main/core/math/epistemic.vr)

- **`cohesive`** — struttura coesiva: Π ⊣ Disc ⊣ Γ ⊣ coDisc.
- **`day_convolution`** — convoluzione di Day finita, unità di Yoneda e
  `CognitiveExtension`.
- **`sdg`** — geometria differenziale sintetica: `D`, `TangentBundle`,
  `JetBundle`, `DifferentialForm`, `DeRhamComplex`, `SdgConnection`
  (`flat_connection`, `curvature`, `parallel_transport`) e i wrapper modali
  `ImModality` / `RhModality`.

#### Valori attesi ed entropia relativa {#expectations-and-relative-entropy}

Uno spazio `MeasuredSpace` fornisce `integrate_reference`, che integra
un'osservabile scalare rispetto alla propria misura di riferimento. Usa
`Shared.new(space)` una sola volta e passa cloni di quell'handle alle densità
sulla stessa misura di riferimento.
`ProbabilityMeasure.new(density, reference)` richiede una densità di tipo
`fn(Float) -> NonNegative`, dove `NonNegative` proviene da
`core.math.constants`. Il costruttore verifica che la massa integrata differisca
da uno al più di `1e-12`. `measure.expect(&observable)` pesa l'osservabile per
la densità. I punti a densità nulla contribuiscono con zero, anche quando
l'osservabile è infinito in tali punti.

Ad esempio, assegna ai punti 0 e 1 i pesi di riferimento 2 e 1. Le densità
`p = (1/8, 3/4)` e `q = (1/4, 1/2)` danno quindi probabilità `(1/4, 3/4)` e
`(1/2, 1/2)`. La media di `p` è 0.75. Con i logaritmi naturali,
`kl_divergence(&p, &q)` è circa 0.130812 e l'inversa è circa 0.143841. Un
insieme di massa `p` positiva dove `q` si annulla dà infinito positivo.
`RadonNikodym.new(q, p)` dà la densità di `p` rispetto a `q`, qui 0.5 al punto
0 e 1.5 al punto 1. Il costruttore rifiuta massa `p` positiva su un insieme
`q`-nullo. La sua derivata assume valore zero nei punti nulli comuni.

Una misura di Dirac valuta l'osservabile nel suo punto. Costruiscine una con
`giry_unit(reference, point)`, oppure usa `measure.into_giry()` per una
densità. `giry_map(mu, f, target)` calcola i valori attesi componendo
l'osservabile con `f`. `giry_bind(mu, kernel)` integra il valore atteso
condizionato del kernel rispetto a `mu`. Costruisci il kernel con
`MarkovKernel.new(source, target, conditional)`, usando la stessa sorgente
condivisa di `mu`. Per comporre due kernel, condividi la prima destinazione con
la seconda sorgente.

`core.math.quantum_logic.axiom_antitone(a, b)` e `axiom_orthomodular_law(a, b)`
accettano un `OrthomodularLattice` con `PartialEq`. Entrambe derivano l'ordine
da `a.meet(b).eq(a)`. Quando `a ≤ b`, la prima controlla `b⊥ ≤ a⊥` e la
seconda controlla `a ∨ (a⊥ ∧ b) = b`. Entrambe le implicazioni valgono quando
`a ≤ b` è falso. `Bool2` e `Pow2` in `core.math.examples` forniscono questa
uguaglianza.

In `core.math.day_convolution`, `Presheaf<C>` trasporta l'handle dell'insieme
delle sezioni, la restrizione e le funzioni di funtorialità per una categoria di
base `C: Category<Int, Int>`. Chiama `day_conv(base, f, g)` per accoppiare due
prefasci su quella categoria. I cinque argomenti di `convolve` sono la
convoluzione presa in prestito, un testimone preso in prestito che implementa
`SmcFull<C>`, l'oggetto destinazione e due funzioni che enumerano le sezioni
di `f` e `g` su un oggetto. Per ciascuna freccia da `a ⊗ b` alla destinazione,
il risultato contiene una `FactorizationTriple` per coppia di sezioni. I suoi
campi pubblici sono `obj_a`, `obj_b`, `mor`, `fa` e `gb`. Questa lista è la
presentazione libera della cofine (coend). Calcolare la cofine stessa richiede
di quozientare per reindicizzazione lungo i morfismi.
[Dichiarazioni della convoluzione di Day](https://github.com/verum-lang/verum/blob/main/core/math/day_convolution.vr)

`cohesive_topos_data<H, M>` accetta un modello che implementa
`CohesiveStructure<H>` e raccoglie il relativo topos di base, quattro funtori,
tre modalità composte e tre testimoni di aggiunzione in un record
`CohesiveToposData<H>`. `differentially_cohesive_data<H, M>` accetta un modello
`DifferentiallyCohesive<H>` e include le sue tre modalità infinitesime e due
ulteriori aggiunzioni in `DifferentiallyCohesiveData<H>`. Entrambe richiedono
`H: InfinityTopos`. Il modello fornisce funzioni sincrone su handle di oggetti
interi.

`composed_apply<H>(&modality, &handle)` applica una volta la funzione interna e
passa il risultato alla funzione esterna. La modalità conserva il topos ambiente
dichiarato `H`. Quando la funzione interna somma quattro e la funzione esterna
triplica il risultato, la modalità di forma composta mappa l'handle `5` a `27`.
[Dichiarazioni coesive](https://github.com/verum-lang/verum/blob/main/core/math/cohesive.vr)

Costruire oggetti trasformati e dimostrare le leggi di coesione per un payload
richiede un modello ambiente concreto e mappe di confronto verificate. I
wrapper modali in `sdg` espongono i propri valori sottostanti.
[Dichiarazioni SDG](https://github.com/verum-lang/verum/blob/main/core/math/sdg.vr)

#### Ricoprimenti finiti di Čech {#finite-čech-covers}

`core.math.infinity_topos.compute_cech_nerve(&cover, target, max_level)`
restituisce `Result<CechNerve, CechNerveError>`. Al livello `k` una componente
consiste di `k + 1` posizioni ordinate nel ricoprimento. L'indice rappresenta
i livelli da 0 a 5 e accetta al più `MAX_CECH_COMPONENTS` (1.000.000)
componenti attraverso i livelli richiesti. Controlla il conteggio prima di
allocare la propria copia del ricoprimento. Calcola le singole tuple su
richiesta.

`component_count(level)` fornisce il numero di tuple. `component(level,
ordinal)` restituisce i rispettivi handle dei membri in ordine lessicografico
delle posizioni. `face(level, ordinal, position)` rimuove una posizione e
`degeneracy(level, ordinal, position)` la ripete. Queste operazioni
restituiscono `Maybe`. Handle uguali in posizioni diverse mantengono ordinali
separati. Per un ricoprimento `[1001, -12]`, l'ordinale 2 al livello 1 denota
`[-12, 1001]`. Le sue facce hanno ordinali 0 e 1.

`check_descent(&restrictions, &local_sections, &nerve, candidate)` verifica una
sezione globale intera proposta di un prefascio finito a valori in insiemi.
Fornisci un'implementazione di `CechRestrictions` il cui metodo `to_member`
restringe il candidato a un membro del ricoprimento. I suoi metodi
`from_first` e `from_second` restringono le due sezioni locali alla stessa
sovrapposizione ordinata. Un ricoprimento non vuoto richiede il livello 1. Il
controllo confronta esattamente tutte le sezioni locali e ogni sovrapposizione
ordinata. Un fallimento identifica i dati mancanti o il primo disaccordo. Il
successo verifica questo candidato. L'esistenza di una sezione per ogni famiglia
compatibile, l'unicità e la discesa superiore richiedono ulteriore evidenza
matematica.

I chiamanti forniscono prima le mappe di restrizione e gestiscono il `Result`
restituito da `compute_cech_nerve` prima di verificare il candidato.
[Dichiarazioni finite di Čech](https://github.com/verum-lang/verum/blob/main/core/math/infinity_topos.vr)

### Varie {#miscellaneous}

- **`complex`** — numeri complessi (`Complex<T>`).
- **`category_finite`** — presentazioni di categorie finite: oggetti,
  morfismi, tabelle di identità e composizione.
- **`bitvec`** — vettori di bit a larghezza fissa per hardware verificato e crittografia.
- **`observational`** — teoria dei tipi osservazionale (`OttType`, `OttValue`, `OttEqResult`).
- **`examples`** — implementazioni di riferimento svolte che coprono gli strati
  di algebra, categoria, insiemi simpliciali e topologia.
- **`internal`** — `core.math.bytecode.FunctionBody` esporta VBC lineare per
  aritmetica scalare, conteggi di bit e metadati tensoriali.
  `core.math.mlir.MLIRBuilder` esporta MLIR scalare. `emit` inferisce il tipo
  risultato ed `emit_typed` verifica il tipo richiesto. Entrambi i builder
  controllano i tipi degli operandi e la proprietà prima di accodare
  un'istruzione. Usa `finish` per esportare i byte o il testo del modulo senza
  eseguire il codice generato.

  In `core.math.internal`, `ffi_symbol` cerca una coppia esatta di libreria e
  simbolo nelle voci `FFIExport` fornite. Corrispondenze mancanti o duplicate
  restituiscono un errore. `ffi_call_raw` controlla l'arità prima di chiamare
  l'adattatore registrato. L'adattatore accetta da zero a tre argomenti `USize`
  e restituisce un `USize`. La ricerca non carica mai una libreria né tratta un
  intero come un indirizzo di funzione.

  `copy_bytes` e `fill_bytes` convalidano l'intero intervallo prima di
  scrivere. Per intervalli sovrapposti all'interno di una singola slice di byte
  mutabile usa `copy_bytes_within`. La funzione `compare_bytes` confronta byte
  senza segno, inclusi gli zeri. Intervalli non validi restituiscono
  `Result.Err(ByteSpanError)`.

  `Value.from_int(n)` restituisce un `IntegerValue`. Gli interi con segno a 48
  bit rientrano in una parola VBC. Al di fuori di questo intervallo il valore
  possiede un payload `I64`. Chiama `to_int()` per recuperare il numero
  originale. Un indice di tabella VM non è valido come parola inline.

- **`simple` / `advanced`** — API di convenienza / API a grana fine.
  `core.math.advanced.Workspace.from_buffer(&mut bytes, first, length)`
  prende in prestito un intervallo di una `List<Byte>` esistente. Restituisce
  `Maybe.Some(workspace)` quando l'intervallo rientra nella lista inizializzata
  e i suoi byte occupano indirizzi consecutivi. Un intervallo vuoto è valido.
  Posizioni fuori intervallo e intervalli non vuoti di slot di byte grandi
  quanto una parola restituiscono `Maybe.None`. Il workspace usa la memoria
  indirizzabile dall'host fornita.

  `workspace.alloc(size, alignment)` restituisce una slice mutabile di
  esattamente `size` byte. L'allineamento è una potenza di due positiva
  misurata all'indirizzo di memoria effettivo, inclusa la posizione iniziale
  di una sottoslice. Spazio insufficiente e allineamento non valido
  restituiscono `Maybe.None` e preservano il cursore. Una richiesta di zero
  byte può consumare padding di allineamento. Una memoria vuota senza un
  indirizzo di byte supporta allineamento uno. `capacity()` segnala la
  lunghezza originale, `used()` include il padding e `remaining()` segnala lo
  spazio ancora disponibile. Dopo l'ultimo utilizzo di una slice restituita,
  `reset()` rende nuovamente disponibile l'intero buffer preservandone il
  contenuto.

  Per effettuare prenotazioni successive, passa il workspace a una funzione
  che accetta `&mut Workspace`. Una seconda `alloc` diretta su un workspace
  locale estratto da `Maybe.Some` può segnalare `E312` anche dopo l'ultimo
  utilizzo della prima slice.
- **`tactics`** — libreria di tattiche per l'automazione delle prove.

---

## Pacchetti fondazionali e di framework {#foundational-and-framework-packages}

Accanto agli strati di calcolo scientifico e matematica pura, `core.math` ospita
quattro sottodirectory e un insieme di moduli di primo livello MSFS e Diakrisis
a supporto della meta-classificazione formale, dell'audit dei confini di prova e
dell'interoperabilità tra framework.

:::info{title="Distinguere i teoremi dimostrati dagli assiomi @framework"}
I moduli in questo ramo combinano due tipi distinti di dichiarazioni:

- Le **dichiarazioni `theorem` dimostrate** sono scaricate dallo stack di
  verifica di Verum (`proof by auto`, `proof by cubical`, ecc.) e non
  introducono nuove assunzioni esterne oltre agli eventuali simboli citati.
- Le **dichiarazioni `axiom` `@framework(<corpus>, "<citation>")`** sono
  postulati espliciti al confine di fiducia che citano risultati della
  letteratura matematica esterna. Ogni dipendenza transitiva da un assioma
  `@framework` viene registrata nei certificati di prova ed enumerata da
  `verum audit --framework-axioms`.
:::

### Sottodirectory sotto `core/math/` {#subdirectories-under-core-math}

| Sottodirectory | Anello | Contenuto | Teoremi dimostrati vs assiomi `@framework` |
| --- | --- | --- | --- |
| `frameworks/` | Ring 5 (`frameworks.msfs.key_symbols` nel Ring 2) | Pacchetti di citazioni esterne: `lurie_htt`, `schreiber_dcct`, `connes_reconstruction`, `petz_classification`, `arnold_catastrophe`, `baez_dolan`, `diakrisis` (meta-classificatore), `diakrisis_biadjunction`, `diakrisis_stack_model`, `diakrisis_extensions`, `diakrisis_acts`; sottodirectory annidate `owl2_fs/` (Semantica Diretta W3C OWL 2 tra `types`, `count`, `object_property`, `data_range`, `class_expr`, `class_axiom`, `object_property_axiom`, `data_property_axiom`, `datatype_definition`, `key`, `assertion`), `msfs/` (`baseline`, `key_symbols`, `self_containment`, `strcat`, `axis_surface`), `bounded_arithmetic/` (`v_0`, `v_1`, `s_2_1`, `v_np`, `v_ph`, `i_delta_0`); e catalogo a runtime `registry` (`FrameworkClass`, `FrameworkRecord`, `FrameworkRegistry`, `populate_canonical_standard`, `populate_diakrisis_extensions`, `populate_msfs_catalogue`, `populate_bounded_arithmetic_family`, `populate_full_canonical`, `registry_meta_classifier_unique`). | Quasi interamente assiomi `@framework` abbinati a pure helper di registro a runtime (`registry.vr`). |
| `foundations/` | Ring 5 | `self_recognition` — specchio parametrizzato da testimoni delle regole del kernel di Verum (`k_refine_depth_strict_comprehension`, `k_univ_predicative_hierarchy`, `k_pos_strict_positivity_blocks_berardi`, `k_norm_strong_normalisation_under_prop_axioms`, `k_fwax_prop_only_admission`, `k_adj_unit_identity`, `k_adj_counit_identity`, `ladder_nu_strict_monotonicity`, `articulation_hygiene_no_overlap`). | Solo assiomi `@framework(diakrisis, ...)` (nessuna dichiarazione `theorem` dimostrata). |
| `rich_s/` | Ring 2 | Portatori della Metateoria Ricca Ragionevole `(R1)`–`(R5)` (`conditions`: `RichS`, `RobinsonQInterpretation`, `ModelInU2`, `GodelCoding`, `AccessibilityWitness`, `LambekScottAdjunction`), membri canonici (`examples`: ZFC, NBG, MLTT, CIC, HoTT, Cubical HoTT, linear+!, Eff, Lurie ∞-topos, coesivo, NCG, motivico) e contro-testimoni di indipendenza (`non_examples`). | Solo assiomi `@framework(msfs, ...)`. |
| `s_definable/` | Ring 2 | Classe `S_S` delle strutture S-definibili (`class_s_s`: `SSMembership`, `RefinedSSMembership`), assiomi e portatore del Lemma 3.4 (`axioms`, `lemma_3_4`: `FormallySDefinable`) e `theorems`. | Misto: `class_s_s` e `axioms` dichiarano assiomi `@framework(msfs, ...)`; `lemma_3_4.vr` riesporta tali assiomi e dimostra `msfs_lemma_3_4_outputs_in_s_s_global`; `theorems.vr` dimostra `msfs_ss_local_implies_global`, `msfs_ss_either_flag_implies_global` e `msfs_refined_ss_depth_nonneg`. |

### Moduli Diakrisis e MSFS di primo livello {#top-level-diakrisis-and-msfs-modules}

| Modulo | Anello | Tipi chiave e portatori eseguibili | Confine `theorem` dimostrati vs `axiom` `@framework` |
| --- | --- | --- | --- |
| `core.math.strata` | Ring 2 | `MathObject`, `Stratum` (`L_Fnd`, `L_Cls`, `L_Cls_top`, `L_Abs`), `math_stratum_tag`, testimoni costruttivi (`StratumDefinabilityWitness`, `StratumMembershipWitness`, `StratumExclusionWitness`, `EmptyStratumRefutation`, `NonCollapseWitness`, `StrictInclusionWitness`, `ConcreteStrictInclusionWitness`, `infty_cosmoi_no_max1_witness`, `strata_non_vacuity_witness`) | Solo assiomi `@framework(msfs, ...)` (Proposizione 2.2 / 2.3 e confutazione `L_Abs = ∅`) |
| `core.math.stack_model` | Ring 3 | `Universe`, `universe_as_text`, `universe_eq`, `universe_lt`, `StackArticulation` | Solo assiomi `@framework(diakrisis, ...)` (ascesa di universi `κ_1 → κ_2`, riflessione di Drake, non-rappresentabilità, limite stretto a 2-inaccessibili) |
| `core.math.meta_cls` e `core.math.meta_cls_theorems` | Ring 2 | `MetaClsWitness`, `MetaClsTopWitness`, `CanonicalMaxClassifierWitness`, `CanonicalPhiFWitness`, `EssentialSurjectivityPhiFWitness`, `FullFaithfulPhiFWitness`, `WhiteheadLiftWitness`, `MetaCategoricityWitness`, `StructuralMultiplicityWitness` | Separato: `meta_cls.vr` dichiara assiomi di passo `@framework(msfs, ...)`; `meta_cls_theorems.vr` dimostra `msfs_theorem_9_3_meta_categoricity_full`, `msfs_theorem_9_4_structural_multiplicity_full` e `msfs_theorem_9_6_meta_classification_stabilization_full` come `theorem` su tali testimoni |
| `core.math.syn_mod_axioms` e `core.math.syn_mod` | Ring 2 | Portatori categoriali `Syn(F)` / `Mod(F)` e ponte di accessibilità | Separato: `syn_mod_axioms.vr` dichiara assiomi `@framework(msfs, ...)`; `syn_mod.vr` dimostra `msfs_definition_3_3_o2_via_accessibility` e `syn_mod_lemma_3_4_steps_2_3` come `theorem` |
| `core.math.absolute_layer` | Ring 2 | `FSWitness`, `Pi4Witness`, `Pi3MaxWitness`, `RefinedLAbsWitness`, `sample_fs_non_vacuity_witness` | Solo assiomi `@framework(msfs, ...)` (Definizione 4.4 e ponti di passo AFN-T) |
| `core.math.dual_absolute_layer` e `core.math.dual_absolute_layer_theorems` | Ring 2 | `DualConditionFS`, `DualConditionPi4`, `DualConditionPi3Max`, `DualLAbsCandidate`, `AcOcMoritaDualityWitness` e protocolli di passo sui testimoni | Separato: `dual_absolute_layer.vr` dichiara assiomi `@framework(msfs, ...)`; `dual_absolute_layer_theorems.vr` dimostra `msfs_theorem_10_4_ac_oc_morita_duality_full` come `theorem` |
| `core.math.diakrisis_primitive` | Ring 2 | `DiakrisisPrimitive`, `RefinedDiakrisisPrimitive`, `CanonicalDiakrisisPrimitive`, `canonical_diakrisis_primitive`, `canonical_refined_diakrisis_primitive` | `theorem` dimostrato (`diakrisis_refined_t_alpha_rank_nonneg`); zero dichiarazioni `axiom` |
| `core.math.open_question` | Ring 2 | `OpenQuestionStatus` (`OqClosed`, `OqOpen`, `OqClosedByLP`), `OpenQuestion`, `ConcreteOpenQuestion`, `open_question_is_closed_status`, `open_question_is_open_status`, `msfs_open_question_q1`..`q5`, `msfs_open_questions_registry` | `theorem` dimostrato (`open_question_status_dichotomy`); zero dichiarazioni `axiom` |

---

## Vedi anche {#see-also}

- **[simd](/it/docs/stdlib/simd)** — vettori SIMD usati internamente da `math.tensor`.
- **[intrinsics](/it/docs/stdlib/intrinsics)** — primitive grezze CPU/GPU.
- **[theory_interop](/it/docs/stdlib/theory-interop)** — registro delle teorie, traduzione, audit di coerenza e coordinate MSFS che consumano `math.infinity_topos`, `math.kan_extension` e `math.giry`.
- **[action](/it/docs/stdlib/action)** — attuazioni lato DC e catalogo delle monadi di Kleisli abbinati a `core.math`.
- **[architecture](/it/docs/stdlib/architecture)** — fondamenta `@arch_module` e annotazioni degli strati MSFS.
- **[proof](/it/docs/stdlib/proof)** — certificati di prova che verificano gli obblighi del modulo math.
- **[Verifica → cubical e HoTT](/it/docs/verification/cubical-hott)** — i tipi di cammino cubici modellati da `math.hott` e `math.hott_theorems`.
- **[Verifica → assiomi di framework](/it/docs/verification/framework-axioms)** — audit dei postulati `@framework` in `core.math.frameworks`.
