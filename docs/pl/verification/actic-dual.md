---
sidebar_position: 19
title: "Dualna biblioteka standardowa OC / DC (Actic)"
description: "Dokumentacja Verum: dualna biblioteka standardowa OC / DC (Actic)."
locale: "pl"
canonicalId: "verification/actic-dual"
canonicalSha256: "07849019cb695f89"
slug: "/pl/docs/verification/actic-dual"
---

# Obiektocentryczność a orientacja na zależności — dualna biblioteka standardowa {#object-centric-vs-dependency-centric-the-dual-stdlib}

> Zgodnie z twierdzeniem Diakrisis 108.T (dualność Mority AC/OC),
> każda artykulacja α ma kanoniczną realizację ε(α). Verum dostarcza
> tę dualność jako pierwszorzędną warstwę biblioteki standardowej:
> `core.math.*` (OC, artykulacje) oraz `core.action.*` (DC,
> realizacje). Sprzężenie α ⊣ ε jest realizowane przez parę
> `epsilon` / `alpha_of`, przy czym tożsamość jednostki jest
> egzekwowana przez jądro, a tożsamość kojednostki poświadczana z
> dokładnością do kanonikalizacji cechowania (gauge).

---

## 1. Dualność w skrócie {#1-the-duality-briefly}

**Teorię matematyczną** można przedstawić na dwa uzupełniające się
sposoby:

- **Obiektocentryczny (OC)** — to, co *istnieje*: obiekty, morfizmy,
  aksjomaty, uniwersum dyskursu.
- **Zorientowany na zależności (DC)** — to, co *jest wykonywane*:
  praktyki, kroki podejmowane przez agenta, operacyjny zapis
  wyprowadzenia.

Klasyczni asystenci dowodzenia (Coq, Lean, Agda, F\*, …) dostarczają
stronę OC: twierdzenia, typy, taktyki. Strona DC — ślad tego, który
prymityw ε (`math`, `compute`, `observe`, `prove`, `decide`,
`translate`, `construct`) został aktywowany dla której artykulacji —
pozostaje po stronie użytkownika, IDE lub narzędzi pomocniczych.
Twierdzenie Diakrisis 108.T (twierdzenie o dualności Mority AC/OC)
pokazuje, że obie strony są kategorycznie równoważne: każda
artykulacja automatycznie indukuje kanoniczną realizację, a każda
realizacja niesie unikatową artykulację.

Verum jest pierwszym asystentem dowodzenia dostarczającym **obie**
połowy dualności w bibliotece standardowej. Strona DC umożliwia:

- Audyt współrzędnych ε dla poszczególnych funkcji (`verum audit --epsilon`).
- Projekcję współrzędnych MSFS `(Framework, ν, τ)` dla poszczególnych
  twierdzeń.
- Kompozycyjne wnioskowanie o tym, *który* prymityw ε został
  aktywowany w którym kroku łańcucha — ziarnistość niedostępna w
  systemach czysto obiektocentrycznych (OC).

---

## 2. Osiem prymitywów ε {#2-the-eight-ε-primitives}

Moduł `core.action.primitives` dostarcza siedem kanonicznych aktów
prymitywnych Diakrisis oraz rozszerzenie katalogu `ε_classify` do
klasyfikacji ontologii i sprawdzania subsumpcji. Wszystkie osiem
stanowi liście dualu Actic:

| Prymityw | Nazwa powierzchniowa | Intencja w Diakrisis |
|---|---|---|
| `EpsilonMath` | `ε_math` | Czyste rozumowanie matematyczne (intuicjonistyczne, zdania jako typy). |
| `EpsilonCompute` | `ε_compute` | Ewaluacja funkcji totalnej obliczalnej. |
| `EpsilonObserve` | `ε_observe` | Obserwacja zewnętrznego stanu tylko do odczytu. |
| `EpsilonProve` | `ε_prove` | Wytworzenie świadka dowodu przez taktykę / ponowne sprawdzenie przez jądro. |
| `EpsilonDecide` | `ε_decide` | Rozgałęzienie na predykacie rozstrzygalnym. |
| `EpsilonTranslate` | `ε_translate` | Tłumaczenie artykulacji między frameworkami (rozszerzenie Kana). |
| `EpsilonConstruct` | `ε_construct` | Konstruktywny dowód istnienia wytwarzający świadka. |
| `EpsilonClassify` | `ε_classify` | Klasyfikacja ontologiczna / subsumpcja / sprawdzenie instancji (rozszerzenie warstwy weryfikacji). |

Predykaty klasyfikujące (`is_observational`, `is_constructive`,
`is_proof_producing`, `is_decision_point`, `is_translation`,
`is_classification`) podnoszą każdy prymityw do wartości `Bool`,
dzięki czemu kod użytkownika może dopasowywać wzorce do *rodzaju* ε
bez wyliczania wszystkich ośmiu przypadków.

```verum
mount core.action.primitives.{
    EpsilonProve,
    EpsilonObserve,
    EpsilonMath,
    primitive_as_text,
    is_proof_producing,
    is_observational,
    is_constructive,
};

fn check_primitives() {
    assert(primitive_as_text(EpsilonProve) == "ε_prove");
    assert(is_proof_producing(EpsilonProve));
    assert(is_observational(EpsilonObserve));
    assert(is_constructive(EpsilonMath));
}
```

---

## 3. Typ `Articulation` {#3-the-articulation-type}

Moduł `core.action.articulation` dostarcza syntaktyczną projekcję
artykulacji (`Articulation`) — płaski rekord przechowujący nazwę
frameworka, cytowanie oraz linię pochodzenia:

```verum
@derive(Clone)
public type Articulation is {
    framework: Text,
    citation:  Text,
    lineage:   Text,
};
```

Element neutralny `raw_actic_articulation()` jest używany przez
realizacje podnoszone bezpośrednio z gołego prymitywu ε — wyraża on:
„to jest Diakrisis Actic §1 (prymityw kanoniczny), bez wybranego
konkretnego fundamentu". Funkcja `primitive_articulation(p)` tworzy
artykulację Actic dla danego prymitywu; `articulation_eq(a, b)` to
równość strukturalna.

Jest to *syntaktyczna* projekcja 2-kategoryjnego pojęcia z Diakrisis:
prawdziwa artykulacja jest obiektem `⟨⟨·⟩⟩` (klasyfikującego 2-stosu
`𝔐` bogatych fundamentów, MSFS). Płaski rekord wystarcza do
arytmetyki na poziomie biblioteki standardowej; pełna struktura
2-kategoryjna znajduje się w [`core.theory_interop`](msfs-coord.md).

---

## 4. Realizacje (`Enactment`) {#4-enactments}

Moduł `core.action.enactments` dostarcza typ `Enactment` — sekwencję
prymitywów ε wraz z rangą aktywacji A-modalności, dołączoną do
artykulacji, którą realizuje:

```verum
@derive(Clone)
public type Enactment is {
    name:            Text,
    steps:           List<Primitive>,
    activation_rank: Int,
    articulation:    Articulation,
};
```

### 4.1 Konstruktory i operacje elementarne {#4-1-constructors-and-elementary-operations}

| Operacja | Kanoniczny alias Diakrisis | Semantyka |
|---|---|---|
| `primitive_enact(p)` | — | Podnosi jeden prymityw ε do `Enactment` z `articulation = primitive_articulation(p)`. |
| `identity_enact()` | — | Pusta realizacja; ranga aktywacji 0; `articulation = raw_actic_articulation()`. |
| `compose(a, b)` | `enact_then(a, b)` | Składanie sekwencyjne `a then b`. Listy kroków ulegają konkatenacji; ranga aktywacji = maksimum; artykulacja absorbuje (surowa absorbuje się w niesurową; niezgodność niesurowych spada z powrotem do surowej, sygnalizując konflikt cechowania). |
| `enact_par(a, b)` | — | Składanie równoległe `a ‖ b`. Na poziomie biblioteki standardowej obserwacyjnie identyczne z `compose`; utrzymywane jako osobna powierzchnia publiczna, aby przyszły paralelizm w stylu CCS mógł się wyspecjalizować bez psucia miejsc wywołania. |
| `activation(e)` | `activate(e)` | Jednokrotne zastosowanie A-modalności; zwiększa `activation_rank` o 1. |
| `activation_iterate(e, n)` | `activate_n(e, n)` | Ograniczona iteracja A-modalności o skończoną wartość n. |
| `is_autopoietic(e)` | — | Predykat: `activation_rank ≥ AUTOPOIETIC_THRESHOLD = 64`. |
| `autopoiesis(e)` | — | Operacja domknięcia: `canonicalise(e)`, jeśli autopoetyczna, w przeciwnym razie niezmienione `e`. |

Zarówno kanoniczne nazwy Diakrisis (`enact_then`, `enact_par`,
`activate`, `activate_n`, `autopoiesis`), jak i historyczne nazwy
Verum (`compose`, `activation`, `activation_iterate`,
`is_autopoietic`) są publiczne i stabilne; kod użytkownika może wybrać
dowolną z nich.

### 4.2 Sprzężenie α ⊣ ε {#4-2-the-α-ε-adjunction}

```verum
public fn epsilon(alpha: Articulation) -> Enactment {
    Enactment {
        name:            "ε(".concat(articulation_as_text(alpha.clone())).concat(")"),
        steps:           List.new(),
        activation_rank: 0,
        articulation:    alpha,
    }
}

public fn alpha_of(e: Enactment) -> Articulation {
    e.articulation
}

public fn is_adjoint(alpha: Articulation, e: Enactment) -> Bool {
    articulation_eq(alpha, alpha_of(e))
}
```

Sprzężenie `α ⊣ ε` jest realizowane na poziomie *danych rdzeniowych*:

- **Tożsamość jednostki** `η_α : α ≡ alpha_of(epsilon(α))` jest
  **definicyjna** — jądro emituje równość po kanonikalizacji. Reguła
  typowania `K-Adj-Unit` nadaje jej ten status:

  ```
    Γ ⊢ α : Articulation
    ─────────────────────────────────────── (K-Adj-Unit)
    Γ ⊢ alpha_of(epsilon(α)) ≡ α
  ```

- **Tożsamość kojednostki** `ε_e : epsilon(alpha_of(e)) ↦ canonicalise(e)`
  jest **właściwą luźną 2-komórką** dla ogólnego `e` —
  `epsilon(alpha_of(e))` stanowi syntaktyczną samorealizację
  artykulacji `e`, która nie zawiera kroków, podczas gdy ogólne `e` ma
  własne kroki. Obie są *równoważne z dokładnością do cechowania*
  wtedy i tylko wtedy, gdy `e` jest gauge-równoważne ze swoją
  syntaktyczną samorealizacją (rozstrzyga o tym `gauge_equivalent`).
  Gdy są zgodne:

  ```
    Γ ⊢ e : Enactment    gauge_equivalent(epsilon(alpha_of(e)), e)
    ─────────────────────────────────────────────────────────────── (K-Adj-Counit)
    Γ ⊢ canonicalise(epsilon(alpha_of(e))) ≡ canonicalise(e)
  ```

Diakrisis 108.T formułuje dualność jako ścisłą równoważność
(∞, ∞)-kategoryjną; realizacja w bibliotece standardowej Verum jest
wierna w kierunku jednostki (ścisła równość) oraz luźna w kierunku
kojednostki (równoważność cechowania). Luźna kojednostka jest dokładnie
tym, co warstwa danych biblioteki standardowej może poświadczyć bez
opuszczania typów pierwszego rzędu — wzmocnienie jej do postaci
ścisłej wymagałoby maszynerii 2-funktorów na poziomie jądra, od której
ta warstwa celowo się powstrzymuje.

### 4.3 Kanonikalizacja cechowania (gauge) {#4-3-gauge-canonicalisation}

Moduł `core.action.gauge` dostarcza kanonikalizację rozstrzygającą,
które realizacje są „takie same z dokładnością do cechowania":

```verum
public fn canonicalise(e: Enactment) -> Enactment;
public fn gauge_equivalent(a: Enactment, b: Enactment) -> Bool;
```

`canonicalise` zwija sąsiednie ciągi obserwacji (idempotentność
`ε_observe ∘ ε_observe = ε_observe`), zachowuje `activation_rank`, gdy
`steps` jest niepuste (zerując `activation_rank = 0`, gdy `steps` jest
puste), oraz zachowuje artykulację. `gauge_equivalent` rozstrzyga
równoważność poprzez redukcję obu stron do postaci kanonicznej.

### 4.4 Audyt ε {#4-4-ε-audit}

Moduł `core.action.verify` dostarcza operacyjny audyt ε:

```verum
public type AuditVerdict is
    Consistent | TooWeak | TooStrong | GaugeMismatch;

public fn verify_epsilon(declared: Primitive, observed: Enactment) -> AuditVerdict;

public type ConsistencyReport is {
    epsilon: Text,
    declared_count: Int,
    consistent_count: Int,
    divergent_count: Int,
};

public fn gauge_consistency(epsilon: Primitive, observed: List<Enactment>) -> ConsistencyReport;
```

`verify_epsilon` sprawdza, czy *zadeklarowana* współrzędna ε
(oznaczona przez użytkownika za pomocą `@enact(epsilon = "ε_prove")`)
jest spójna z *obserwowaną* realizacją (rzeczywistym łańcuchem
wykonanych prymitywów). Przykładowo, zadeklarowanie `ε_prove` bez
wytworzenia świadka dowodu daje wynik `TooStrong`; zadeklarowanie
`ε_observe` przy jednoczesnym uruchomieniu prymitywu konstruktywnego
daje `TooWeak`. Audyt jest podpięty do CLI przez
`verum audit --epsilon`.

---

## 5. Adnotacja `@enact` {#5-the-enact-annotation}

```verum
@enact(epsilon: "ε_prove")
public fn prove_yoneda() -> Proven<Yoneda> using [Theorem];

@enact(epsilon: "ε_observe")
public fn read_state() -> State using [Database];

@enact("ε_construct")
public fn build_witness() -> Witness;
```

Trzy równoważne formy powierzchniowe:

| Forma | Obniżanie (Lowering) |
|---|---|
| `@enact(epsilon: "...")` | nazwany argument z dwukropkiem ⇒ `Binary { op: Assign, left: Path("epsilon"), right: Literal }` |
| `@enact(epsilon: "...")` | nazwany argument ze znakiem równości ⇒ ta sama postać `Binary Assign` |
| `@enact("...")` | pozycyjny ⇒ goły literał napisowy |

Parser `EnactAttr::from_attribute` akceptuje wszystkie trzy formy.
Kanonikalizacja przyjmuje zarówno osiem nazw prymitywów (mapując
zapisy ASCII takie jak `epsilon_prove` i `epsilon_decide` na
`ε_prove`, `ε_decide`, …), jak i współrzędne porządkowe w postaci
normalnej Cantora (`"0"`, `"ω"`, `"ω+k"`, `"ω·n+k"`, `"ω²"`, `"Ω"`,
a także zapisy ASCII takie jak `"omega"` i `"omega^2"`).

`verum audit --epsilon` (opcjonalnie z `--format json`) przechodzi po
projekcie zakorzenionym w `verum.toml` i wypisuje rozkład ε: ile
deklaracji należy do każdego koszyka ε. Błędne znaczniki (nieznany
prymityw lub liczba porządkowa, brakujący argument) są sygnalizowane
wraz z listą kanonicznych prymitywów jako sugestią poprawki.

---

## 6. Weryfikacja krzyżowa ze specyfikacją Diakrisis {#6-cross-checking-against-the-diakrisis-specification}

Specyfikacja Diakrisis warstwy DC składa się z sześciu rozdziałów:
podstawowy prymityw dualny (rozdz. 02), siedem operacji kanonicznych
(rozdz. 03–05), twierdzenia po stronie Actic (rozdz. 06), argument
poprawności (rozdz. 07–08) oraz odwzorowanie na bibliotekę standardową
Verum (rozdz. 09). Implementacja Verum odpowiada odwzorowaniu z rozdz.
09 słowo w słowo dla siedmiu prymitywów i kanonicznych nazw operacji;
odbiega od niego w trzech miejscach:

| Aspekt | Szkic Diakrisis | Implementacja Verum |
|---|---|---|
| `activate_n(e, n: Ordinal)` | n jest pozaskończoną liczbą porządkową `Ordinal` | n jest skończoną wartością `Int` |
| Semantyka `enact_par` | „prawdziwe składanie równoległe" (w stylu CCS) | obserwacyjnie identyczne z `compose` (sekwencyjnym) — ten sam obserwowalny ślad, brak warstwy szeregowania CCS |
| Tożsamość kojednostki α ⊣ ε | ścisła równoważność (∞, ∞)-kategoryjna według 108.T | luźna 2-komórka z dokładnością do kanonikalizacji cechowania |

Te rozbieżności wynikają z celowej stratyfikacji: warstwa biblioteki
standardowej dostarcza tyle dualności, ile można poświadczyć w typach
pierwszego rzędu i arytmetyce skończonej, natomiast warstwa jądra
utrzymuje maszynerię dla postaci ścisłych i pozaskończonych.

---

## 7. Przykład praktyczny — realizacja `prove_yoneda` {#7-worked-example-the-proveyoneda-enactment}

```verum
mount core.action.primitives.{EpsilonObserve, EpsilonMath, EpsilonProve};
mount core.action.articulation.{Articulation, articulation_new};
mount core.action.enactments.{Enactment, compose, primitive_enact, epsilon, is_adjoint};
mount core.action.verify.{verify_epsilon, verdict_as_text, Consistent};

fn main() {
    let alpha: Articulation = articulation_new(
        "lurie_htt",
        "Lurie 2009 — HTT 6.2.2.7",
        "yoneda_embedding_fully_faithful",
    );

    // Build a proof-producing enactment over the Lurie HTT articulation.
    let e: Enactment = compose(
        primitive_enact(EpsilonObserve),    // observe the diagram
        compose(
            primitive_enact(EpsilonMath),   // mathematical reasoning step
            primitive_enact(EpsilonProve),  // produce the witness
        ),
    );

    // alpha_of returns "actic.raw" because the chain was built from raw
    // primitives — to attach the Lurie HTT articulation, compose with
    // epsilon(alpha):
    let attached: Enactment = compose(epsilon(alpha.clone()), e);

    // Adjunction unit: alpha_of round-trips the articulation.
    assert(is_adjoint(alpha.clone(), attached.clone()));

    // ε-audit: declared ε_prove must match the observed chain.
    match verify_epsilon(EpsilonProve, attached) {
        Consistent => print("ok"),
        other      => panic(verdict_as_text(other)),
    }
}
```

Przykład ilustruje trzy warstwy operacyjne:

1. **Składanie prymitywów** — sekwencyjne łączenie prymitywów ε typu
   `then`.
2. **Dołączanie artykulacji** — `compose(epsilon(α), e)` podnosi surowy
   łańcuch do łańcucha przypiętego do konkretnego bogatego fundamentu.
3. **Audyt** — `verify_epsilon` rozstrzyga, czy zadeklarowana intencja
   (`ε_prove`) jest spójna z obserwowanym łańcuchem.

---

## 8. Gdzie szukać w bibliotece standardowej {#8-where-to-look-in-the-standard-library}

| Powierzchnia | Źródło |
|---|---|
| Szkielet `core.action.*` — typy, konstruktory, przechodzenie | `core/action/` |
| Artykulacja + para α ⊣ ε (`epsilon`, `alpha_of`) | `core/action/articulation.vr`, `core/action/enactments.vr` |
| Atrybut `@enact` oraz `verum audit --epsilon` | moduł `audit` |
| `core.theory_interop` Yoneda / Kan / zstępowanie — zob. także [Współrzędna MSFS](msfs-coord.md) | `core/theory_interop/` |
| Kanoniczne aliasy Diakrisis (`enact_then`, `enact_par`, `activate`, `activate_n`, `autopoiesis`) | `core/action/enactments.vr` |

---

## 9. Dalsza lektura {#9-further-reading}

- [Spójność operacyjna](coherence.md) — `core/verify/coherence.vr`:
  protokół nośnika `CoherenceCert` operacjonalizujący dualność AC/OC w
  warstwie strategii `@verify(coherent)`. Dostarcza dwukierunkowego
  świadka α-cert ⟺ ε-cert wykorzystywanego przez
  `verum audit --coherent`.
- [Audyty spójności współrzędnych i poprawności frameworków](coord-consistency-audit.md)
  — procedury audytu krzyżowo weryfikujące cytowania `Articulation`
  w czasie audytu korpusu.
- [Współrzędna MSFS](msfs-coord.md) — `core.theory_interop` i
  projekcja kratowa `(Framework, ν, τ)` konsumująca obiekty
  `Articulation`.
- [Higiena artykulacji](articulation-hygiene.md) — powierzchniowe
  sprawdzenie higieny współpracujące z dualną biblioteką standardową
  OC/DC na poziomie typów.
- [Aksjomaty frameworków](framework-axioms.md) — w jaki sposób
  aksjomaty `@framework(name, citation)` instalują obiekty
  `Articulation` w jądrze.

## Powierzchnia implementacyjna — moduły jądra {#implementation-surface-kernel-modules}

Dwukierunkowy system α/ε rezyduje w trzech modułach jądra (pełny układ
zaufania zob. [mapa modułów jądra](./kernel-module-map.md)):

| Moduł | Rola |
|---|---|
| `verum_kernel::eps_mu` | Maszyneria spójności w stylu ε-μ; dostarcza predykaty `check_eps_mu_coherence` (ściśle fail-closed), `check_eps_mu_coherence_with_witness` oraz `check_eps_mu_coherence_v3_final` (z zapisem audytu) wywoływane przez strategie `@verify(coherent_*)`. |
| `verum_kernel::diakrisis_bridge` | Zaufana granica dla uniwersalnego `canonicalize` reguły `K-Round-Trip`. Każde przyjęcie `BridgeId` wskazuje konkretny wynik preprintu Diakrisis (akapit + numer twierdzenia) — np. `BridgeId::ConfluenceOfModalRewrite` cytuje twierdzenie Diakrisis 16.10. Gdy preprint zostanie sfinalizowany, a wynik trafi jako algorytm strukturalny, odpowiednie przyjęcie jest usuwane, a miejsca wywołania są ponownie sprawdzane względem wyprowadzalnego już lematu. |
| `verum_kernel::adjoint_functor` | Pary sprzężone L ⊣ R — infrastruktura kategoryjna konkretyzowana przez parę α ⊣ ε. |

Bramka `verum audit --bridge-admits` wylicza każde aktywne przyjęcie
`BridgeId` (`verum_kernel::round_trip::enumerate_bridge_admits`),
udostępniając manifest zobowiązań IOU dla każdego wydania, aby
użytkownicy mogli śledzić, które wyniki preprintów Diakrisis są nadal
przyjęte, a które zostały rozstrzygnięte. Niezależnie od tego,
`verum audit --bridge-discharge` przechodzi po miejscach wywołania
`apply kernel_*_strict(args)` i odtwarza wywołania z argumentami
literałowymi poprzez `verum_kernel::dispatch_intrinsic`. Zob.
[Protokół audytu](../architecture-types/audit-protocol.md).

- Diakrisis rozdz. 12-actic — nadrzędna specyfikacja implementowana
  przez tę warstwę. Kluczowe rozdziały: rozdz. 02 (prymityw AC oraz
  lista prymitywów ε), rozdz. 04 (twierdzenie o dualności 108.T),
  rozdz. 09 (zalecenie mapowania na bibliotekę standardową Verum, za
  którym ten moduł podąża słowo w słowo).
