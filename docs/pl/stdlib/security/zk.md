---
sidebar_position: 9
title: "zk — dowody wiedzy zerowej Halo2 + STARK"
description: "Halo2 + KZG10 (w stylu Plonk nad BLS12-381) oraz STARK + FRI (bezpieczeństwo postkwantowe, przezroczysta konfiguracja). Dwa uzupełniające się systemy dowodów wiedzy zerowej oparte na wspólnym wzorcu DSL dla obwodów."
status: partial
status_detail: "Ring 5 (domain). Silniki Halo2 + KZG10 oraz STARK + FRI w czystym Verum; core-tests/security/zk/halo2/{circuit, prover, srs, verifier} oraz core-tests/security/zk/stark/{air, prover} przechodzą w interpreterze, natomiast core-tests/security/zk/stark/verifier pozostaje niezweryfikowany, a parytet natywnego AOT jest śledzony osobno."
locale: "pl"
canonicalId: "stdlib/security/zk"
canonicalSha256: "8234ff952a254806"
slug: "/pl/docs/stdlib/security/zk"
---

# `core.security.zk` — systemy dowodów wiedzy zerowej {#core-security-zk-zero-knowledge-proof-systems}

**Ring 5 (`domain`) — silniki dowodów Halo2 + KZG10 oraz STARK + FRI w czystym Verum**

Moduł dostarcza napisane w czystym Verum silniki **Halo2 + KZG10** oraz **STARK + FRI**
(`core/security/zk/halo2/engine.vr` i `core/security/zk/stark/engine.vr`),
bez żadnych warstw pośrednich w C/C++ i bez niezarejestrowanych operacji wbudowanych środowiska uruchomieniowego. Oba zapewniają
konstruktory obwodów/AIR, iteracyjne ewaluatory, dowodzenie oraz weryfikację. Poniższa
tabela przedstawia charakterystykę bazowych systemów dowodowych.

| System | Konfiguracja (setup) | Odporność postkwantowa | Rozmiar dowodu | Czas weryfikatora | Najlepsze zastosowania |
|---|---|:---:|---|---|---|
| **Halo2 + KZG10** | uniwersalne SRS (jedna ceremonia, dowolny obwód) | ✗ (BLS12-381 + DLog) | ~1–2 KB | ~3–5 ms | dowody rollupów, agregacja rekurencyjna, dowody krótkoterminowe |
| **STARK + FRI** | przezroczysta (wyłącznie wybór ciała i funkcji skrótu) | ✓ (wyłącznie odporność na kolizje) | ~50–200 KB | ~5–15 ms | długoterminowe poświadczenia, wdrożenia postkwantowe |

Oba systemy dzielą wspólny **wzorzec projektowy DSL obwodów**: użytkownik
buduje niezmienny opis relacji do udowodnienia
(`Circuit` dla Halo2, `Air` dla STARK), a następnie wywołuje dowodzącego (prover)
z danymi świadka (witness). Artefakty po stronie weryfikatora (`VerifyingKey` /
`AirVk`) są adresowane treścią.

---

## Kiedy wybrać który system {#choosing-a-proof-system}

### Wybierz Halo2, jeśli {#choose-halo2-if}

* Potrzebujesz **bardzo małych dowodów** przesyłanych przez sieć (1–2 KB vs 50–200 KB).
* Potrzebujesz **rekurencyjnej kompozycji dowodów** — udowadniania N dowodów w
  jednym zwięzłym dowodzie zewnętrznym, stosowanej przez agregatory rollupów.
* Twój model zaufania dopuszcza jednorazową uniwersalną ceremonię SRS.
* Potrzebujesz maksymalnej szybkości weryfikatora przy dużym wolumenie dowodów.

### Wybierz STARK, jeśli {#choose-stark-if}

* Potrzebujesz **bezpieczeństwa postkwantowego** od razu. STARK opiera się
  wyłącznie na odporności na kolizje użytej funkcji skrótu; założenia dotyczące krat i
  parowań nie mają tu zastosowania.
* Potrzebujesz **przezroczystej konfiguracji** — bez ceremonii i bez „toksycznych odpadów” (toxic waste).
* Optymalizujesz przepustowość dowodzącego na standardowych układach GPU.
* Twój weryfikator może obsłużyć 50–200 KB na dowód.

Oba systemy nie wykluczają się wzajemnie — wdrożenie hybrydowe
wykorzystuje Halo2 na gorących ścieżkach rollupów oraz STARK do długoterminowych poświadczeń
archiwalnych.

---

## Układ obwodu Halo2 {#halo2-circuit-layout}

`core.security.zk.halo2` eksportuje `CircuitColumnType`, `GateConstraint`,
`ConfigureContext`, `Circuit`, `ProvingKey`, `VerifyingKey` oraz `precompute`.
Konfiguracja przypisuje kolejne indeksy niezależnie kolumnom typu advice,
instance, fixed oraz selector. `build(k)` konsumuje konfigurację i
zwraca jej kolumny, selektory, bramki oraz tabele lookup w kolejności deklaracji. Liczba
wierszy wynosi `2^k` i musi mieścić się w typie `Int` ze znakiem.

### Szybki start {#quick-start}

```verum
mount core.security.zk.halo2.{ConfigureContext, GateConstraint, Gate};

fn main() {
    let mut cfg = ConfigureContext.new();
    let x = cfg.alloc_advice("x");
    let expected = cfg.alloc_instance("public x");
    let selector = cfg.alloc_selector("on");
    let equation = GateConstraint.column(x).sub(GateConstraint.column(expected));
    cfg.add_gate(Gate.new("public equality", selector, [equation]));
    match cfg.build(5) {
        Result.Ok(circuit) => {
            assert(circuit.dimension_exponent() == 5);
            assert(circuit.column_count() == 3 && circuit.gate_count() == 1);
        }
        Result.Err(_) => assert(false, "expected a valid layout"),
    }
}
```

Każda bramka wymaga co najmniej jednego ograniczenia. Zapytanie lookup wymaga przydzielonego selektora
oraz jednej stałej kolumny tablicowej (fixed table column) dla każdego wyrażenia wejściowego. `set_membership_constraint`
dodaje jednokolumnowe zapytanie lookup i odrzuca tablicę niewłaściwego rodzaju.
`gate_count()`, `lookup_count()`, `selector_count()` oraz `column_count()` pozwalają zbadać
zapisany układ.

`UniversalSrs.capacity_exponent()` zwraca obsługiwany wymiar. `precompute`
waliduje ten wykładnik względem obwodu przed wyprowadzeniem kluczy dowodzenia i
weryfikacji. Silnik Halo2 w czystym Verum (`core/security/zk/halo2/engine.vr`)
implementuje NTT/INTT Cooleya-Tukeya o podstawie 2 nad `F_r` dla BLS12-381 oraz kosetowe LDE,
uniwersalną ceremonię SRS KZG10 (`setup`, `setup_with_entropy`, `verify`,
`serialize`, `load`) nad BLS12-381 `G1`/`G2`, iteracyjny (bezrekurencyjny)
spłaszczacz i ewaluator `GateConstraint`, niestandardowe bramki, warunek boolowski selektorów,
argumenty permutacyjne więzów kopiowania Plonk, argumenty lookup Halo2, dzielenie wielomianu ilorazowego na fragmenty (quotient chunking),
oraz grupowe wielopunktowe otwarcia KZG10 i ich weryfikację grupową.

## STARK + FRI — `core.security.zk.stark` {#stark-fri-core-security-zk-stark}

Reed-Solomon IOP z testem niskiego stopnia FRI. Bezpieczeństwo postkwantowe
oparte na odporności funkcji skrótu na kolizje. Przezroczysta
konfiguracja. Stosowane przez StarkWare, RISC Zero, Plonky3 oraz rekurencyjne
projekty zk-VM.

### Podmoduły {#sub-modules}

```
core/security/zk/stark/
├── air.vr       — AIR DSL: Expr (wielomian nad komórkami śladu) /
│                  TransitionConstraint / BoundaryConstraint /
│                  TraceLayout / AirBuilder / FieldChoice / ProofParams
├── engine.vr    — Silnik STARK + FRI w czystym Verum (ciała, NTT, Merkle, DEEP-ALI, FRI)
├── prover.vr    — StarkProof + prove
└── verifier.vr  — AirVk + verify + verify_batch
```

### AIR — Algebraiczna Reprezentacja Pośrednia {#air-algebraic-intermediate-representation}

W systemie STARK twierdzenie dowodzącego brzmi: „istnieje *ślad* (ciąg
N wierszy po K elementów ciała każdy) taki, że:

1. każdy wiersz z wyjątkiem ostatniego spełnia *ograniczenie przejścia* (transition constraint)
   względem swojego następnika;
2. wybrane konkretne komórki spełniają *ograniczenia brzegowe* (boundary constraints)”.

AIR jest *językiem*, w którym wyrażane są oba rodzaje ograniczeń:
wielomianami wielu zmiennych niskiego stopnia nad kolumnami śladu.

### Wybór ciała {#field-choice}

```verum
public type FieldChoice is
    | Goldilocks    // 𝔽_p, p = 2^64 − 2^32 + 1 — Plonky2 / RISC Zero
    | Mersenne31    // 𝔽_p, p = 2^31 − 1 — przyjazne dla SIMD, rodzina M31
    | BabyBear      // 𝔽_p, p = 2^31 − 2^27 + 1 — przyjazne dla NTT, Plonky3
    | Custom { public modulus: List<Byte> };
```

### Powierzchnia API {#api-surface}

```verum
mount core.security.zk.stark.{
    Air, AirBuilder, AirError, BoundaryConstraint, Expr,
    FieldChoice, TraceLayout, TransitionConstraint,
};

fn relation() -> Result<Air, AirError> {
    let mut builder = AirBuilder.new(FieldChoice.Goldilocks, TraceLayout.new(4, 2));
    let step = Expr.next(1).sub(Expr.cell(0).mul(Expr.cell(1)));
    builder.add_transition(TransitionConstraint.new("step", step));
    let value: List<Byte> = [0; 8];
    builder.add_boundary(BoundaryConstraint.new("initial", 1, 0, value));
    builder.with_public_input_arity(1).build()
}
```

`build()` konsumuje konstruktor. Sprawdza, czy liczba wierszy jest potęgą dwójki,
czy liczba kolumn jest dodatnia, czy długość w bajtach jest reprezentowalna oraz arność wejść publicznych. Każde przejście
może odwoływać się do bieżącego lub następnego wiersza. Kolumny, wiersze brzegowe i wykładniki wielomianów
są sprawdzane przed zwróceniem obiektu AIR. `prove()` sprawdza liczbę wejść
i kształt śladu przed zleceniem wygenerowania dowodu. Częściowy wiersz końcowy
raportuje rzeczywistą długość śladu w bajtach oraz wymaganą liczbę bajtów na wiersz.


### Parametry dowodu {#proof-params}

`ProofParams.{fast, production}` to predefiniowane budżety kompromisu między solidnością (soundness)
a rozmiarem:

* `fast()` — 100-bitowa solidność, szybki dowodzący. Odpowiedni do sieci testowych,
  środowisk deweloperskich i dowodów o niskiej stawce.
* `production()` — 128-bitowa solidność, wolniejszy dowodzący, większe dowody.

Można też bezpośrednio skonstruować literał rekordu (`ProofParams { blowup_factor, num_queries, grinding_factor }`; wszystkie trzy pola mają widoczność `public`).

### Generowanie dowodu i weryfikacja {#proof-generation-and-verification}

Silnik STARK w czystym Verum (`core/security/zk/stark/engine.vr`) implementuje
pełny potok dowodzenia i weryfikacji bezpośrednio w Verum, bez żadnych zewnętrznych
wiązań do dowodzących:

- **Ciała skończone**: Goldilocks (`p = 2^64 - 2^32 + 1`), BabyBear (`2^31 - 2^27 + 1`), kwadratowe rozszerzenie Mersenne31 `F_{p^2}` (2-adyczność 32) oraz dowolne niestandardowe moduły pierwsze za pomocą `BigUint`.
- **Arytmetyka wielomianów i śladu**: iteracyjne NTT/INTT Cooleya-Tukeya o podstawie 2, kosetowe rozszerzenie niskiego stopnia (LDE) oraz iteracyjna ewaluacja i ograniczanie stopnia `AirTerm` w porządku prefiksowym (bez rekurencji).
- **Zobowiązania (commitments) i FRI**: drzewa Merkle’a oparte na BLAKE3 z separacją domen według RFC 6962, transkrypt gąbkowy Fiata-Shamira, wielomian kompozycyjny DEEP-ALI, składanie FRI, grinding proof-of-work oraz weryfikacja pojedyncza i grupowa.

## Powiązane moduły {#related-modules}

* [`core.security.ecc.bls12_381`](/pl/docs/stdlib/security/ecc#bls12-381-pairing-friendly-threshold-signatures)
  — zaplecze parowań dla Halo2 + KZG10.
* [`core.hash.crypto.blake3`](/pl/docs/stdlib/hash#blake3) —
  zaplecze zobowiązań Merkle’a dla STARK.

---

## Literatura {#references}

### Halo2 {#halo2}

* Bowe, Grigg, Hopwood, "[Halo: Recursive Proof Composition without a Trusted Setup](https://eprint.iacr.org/2019/1021)" (2019)
* [Halo2 Book](https://zcash.github.io/halo2/) — Zcash Foundation
* Kate, Zaverucha, Goldberg, "Constant-Size Commitments to Polynomials and Their Applications" (KZG10, 2010)
* Gabizon, Williamson, Ciobotaru, "[PLONK: Permutations over Lagrange-bases for Oecumenical Noninteractive arguments of Knowledge](https://eprint.iacr.org/2019/953)" (2019)

### STARK {#stark}

* Ben-Sasson, Bentov, Horesh, Riabzev, "[Scalable, transparent and post-quantum secure computational integrity](https://eprint.iacr.org/2018/046)" (2018)
* Ben-Sasson, Bentov, Horesh, Riabzev, "[Fast Reed-Solomon Interactive Oracle Proofs of Proximity](https://eccc.weizmann.ac.il/report/2017/134/)" (FRI, 2018)
* StarkWare, "[Cairo — a Turing-complete STARK-friendly CPU architecture](https://eprint.iacr.org/2021/1063)" (2021)
