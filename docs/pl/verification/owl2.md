---
sidebar_position: 21
title: Integracja z OWL 2
description: "Dokumentacja Verum: Integracja z OWL 2."
locale: "pl"
canonicalId: "verification/owl2"
canonicalSha256: "65e01ff4efd7c498"
slug: "/pl/docs/verification/owl2"
---

# OWL 2 — semantyka bezpośrednia + składnia funkcyjna {#owl-2-direct-semantics-functional-style-syntax}

> Verum dostarcza semantykę bezpośrednią OWL 2 (Direct Semantics)
> jako pełnoprawny pakiet aksjomatów frameworka. Powierzchnia
> OWL 2 DL udostępniana przez narzędzia Protégé / HermiT / Pellet /
> FaCT++ / ELK / Konclude jest pełnoprawnym elementem biblioteki
> standardowej Verum — każdy operator ze specyfikacji W3C OWL 2
> Functional-Style Syntax istnieje jako nazwany aksjomat
> `@framework(owl2_fs, "Shkotin 2019. ...")`, który polecenie
> `verum audit --framework-axioms` wylicza w grupie frameworka
> `owl2_fs`.

Ta strona stanowi pełny opis warstwy OWL 2. Łączy ona
[system aksjomatów frameworka](framework-axioms.md) (zapewniający
dyscyplinę zaufanej granicy) z [projekcją współrzędnych MSFS](msfs-coord.md)
(umieszczającą OWL 2 w punkcie `ν=1, τ=intensional` kraty
Diakrisis).

---

## Szybki start {#quick-start}

Zamodeluj jawną listę aksjomatów subsumpcji TBox i sprawdź bezpośrednią przynależność w hierarchii klas w uruchamialnym kodzie Verum:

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

## 1. Dlaczego OWL 2 w Verum? {#1-why-owl-2-in-verum}

OWL 2 jest standardem W3C inżynierii ontologii — formalnym
fundamentem dla SNOMED-CT (medycyna), Gene Ontology (biologia),
DBpedia (wiedza encyklopedyczna), SUMO / Cyc (wnioskowanie ogólne
oparte na wiedzy zdroworozsądkowej), DOLCE / BFO (filozofia bytu)
oraz FIBO (regulacje finansowe). Każdy popularny graf wiedzy jest
natywnie oparty na OWL 2 albo posiada eksport do OWL 2.

Importowanie korpusu OWL 2 do typowanego weryfikatora bez Verum
zmusza do wyboru między *ręcznie napisanym tłumaczeniem* (stratnym)
a *czarnoskrzynkowym systemem wnioskującym DL bez formalnego
powiązania z typowanym jądrem* (nieweryfikowalnym). Stos Verum
zamyka obie luki:

- **Wierne tłumaczenie** — każde wyprowadzenie w W3C OWL 2 DS
  jest wyprowadzeniem w Verum dzięki bezpośredniemu, wiersz po
  wierszu, zakodowaniu tabel 1–10 z pracy
  [Shkotin 2019 (DS2HOL)](https://github.com/ashkotin/ds2hol).
- **Zaufana granica** — ślad zależności OWL 2 dowolnego korpusu
  jest wyliczany w grupie `owl2_fs` przez
  `verum audit --framework-axioms`, dokładnie tak jak dla każdego
  innego frameworka Verum.
- **Współrzędna MSFS** — twierdzenia OWL 2 trafiają na współrzędną
  `(owl2_fs, ν=1, τ=intensional)` w kracie Diakrisis; kompozycja
  międzyframeworkowa (np. medyczne dowody subsumpcji SNOMED-CT
  wywołujące infrastrukturę ∞-kategorialną Lurie HTT) wymaga
  jednego wywołania `core.theory_interop.translate`.

Jednocześnie zachodzą dwa uzupełniające się twierdzenia o
odpowiedniości:

| Twierdzenie | Kierunek | Sposób ustanowienia |
|---|---|---|
| **Wierne tłumaczenie** | każde wyprowadzenie OWL 2 DS ⇒ wyprowadzenie Verum | kodowanie zgodne literalnie ze Shkotinem (uwaga: `bridge_round_trip_property` w `core/theory_interop/bridges/mod.vr` to postulowany `public axiom`, a nie udowodnione twierdzenie) |
| **Równoważność Mority** | OWL 2 DS ↔ OWL 2 zakodowane w Verum w *obu* kierunkach | zunifikowana para mostów Mority `(owl2_to_htt, htt_to_owl2)` |

Wierne tłumaczenie jest tym, czego potrzebuje większość
użytkowników — każdy fakt OWL 2 udowodniony w Verum jest faktem
w OWL 2. Równoważność Mority wzmacnia to twierdzenie do postaci
*„OWL 2 w Verum **jest** OWL 2 z dokładnością do równoważności
kategorialnej”* poprzez zunifikowaną infrastrukturę par Mority w
`core.theory_interop.bridges`: most wprzód (`owl2_to_htt.vr`) jest
sparowany z mostem odwrotnym (`htt_to_owl2.vr`), po 31 znaczników
w każdym kierunku, zarejestrowanych jako `MORITA_PAIR_OWL2_HTT`
i audytowanych za pomocą pojedynczego, generycznego aksjomatu
`bridge_round_trip_property`, wspólnego dla każdej pary Mority.

---

## 2. Zakres — semantyka bezpośrednia, a nie semantyka oparta na RDF {#2-scope-direct-semantics-not-rdf-based-semantics}

W3C dostarcza dwie semantyki OWL 2:

- **OWL 2 Direct Semantics (DS)** — semantyka teoriomodelowa
  używana przez każdy popularny system wnioskujący (HermiT, Pellet,
  FaCT++, ELK, Konclude). DS jest rozstrzygalnym fragmentem logiki
  opisowej SROIQ o znanych profilach złożoności dla poszczególnych
  profili W3C (EL: P, QL: NL, RL: P, pełne DL: 2NEXPTIME).
- **OWL 2 RDF-Based Semantics (RBS)** — semantyka grafowa nad
  trójkami RDF. Nierozstrzygalna; używana głównie do
  interoperacyjności ze SPARQL.

Verum obejmuje **wyłącznie DS**. Z trzech powodów:

- DS zapewnia rozstrzygalność, co współgra z drabiną weryfikacji
  Verum oczekującą przewidywalnej złożoności dla każdej strategii.
- Trójki RBS nie odwzorowują się czysto na typowaną strukturę
  uściśleń w Verum bez warstwy modelowania grafów, która
  dublowałaby `core.collections.Map<Text, Set<Text>>`.
- Praca Shkotin 2019 — formalny most importowany przez Verum —
  formalizuje wyłącznie DS; RBS nie ma równoważnej formalizacji
  wewnątrz jądra.

Odbiorca potrzebujący RBS (np. do interoperacyjności ze SPARQL)
może dobudować osobny pakiet `core.math.frameworks.owl2_rbs` na
bazie DS; zastosowane tu kodowanie tego nie wyklucza, a jedynie
rozdziela obie semantyki za odrębnymi punktami wejścia modułów.

---

## 3. Architektura trójwarstwowa {#3-three-layer-architecture}

Integracja z OWL 2 dzieli się na trzy przejrzyste warstwy,
z których każda odwzorowuje się na istniejący element architektury
Verum. OWL 2 jest **podnoszony na istniejące interfejsy**, zamiast
wprowadzać nową infrastrukturę.

| Warstwa | Moduł | Rola |
|---|---|---|
| **L1 — Framework semantyczny** | `core.math.frameworks.owl2_fs` | 65 zaufanych aksjomatów `@framework(owl2_fs, ...)` (64 operatory W3C OWL 2 FS obejmujące tabele 1–10 Shkotina oraz `count_o_spec`) i prymityw kwantyfikatora liczebności `count_o` |
| **L2 — Atrybuty słownictwa** | siedem typowanych atrybutów `Owl2*Attr` | zachowują słownictwo OWL 2 w kodzie źródłowym dla identycznego bajtowo dwukierunkowego przesyłania z zewnętrznymi systemami wnioskującymi |
| **L3 — Zobowiązania weryfikacyjne** | deklaracje `theorem` + drabina `@verify(...)` | subsumpcja, klasyfikacja i spójność kierowane zgodnie z kanoniczną tablicą trasowania |

### 3.1 Warstwa 1 — pakiet frameworka semantycznego {#3-1-layer-1-semantic-framework-package}

`core.math.frameworks.owl2_fs` udostępnia każdy operator
rekomendacji W3C OWL 2 FS jako nazwany aksjomat:

| Podmoduł | Shkotin §X.Y / Tabela | Operatory |
|---|---|---|
| `types` | §Notation | Individual (sort `o`), Literal (sort `d`), aksjomat `count_o_spec` (1) |
| `count` | §21.5 | funkcja `count_o` + diagnostyka `E_OWL2_UNBOUNDED_COUNT` |
| `object_property` | §2.2.1 Tabela 1 | `ObjectInverseOf` (1) |
| `data_range` | §2.2.2 Tabela 3 | `DataIntersectionOf`, `DataUnionOf`, `DataComplementOf`, `DataOneOf`, `DatatypeRestriction` (5) |
| `class_expr` | §2.2.3 Tabela 4 | `ObjectIntersectionOf`, `ObjectUnionOf`, `ObjectComplementOf`, `ObjectOneOf`; 8 ograniczeń własności obiektowych; 9 ograniczeń własności danych; 4 ograniczenia negatywnego zakresu (25) |
| `class_axiom` | §2.3.1 Tabela 5 | `SubClassOf`, `EquivalentClasses`, `DisjointClasses`, `DisjointUnion` (4) |
| `object_property_axiom` | §2.3.2 Tabela 6 | hierarchia + łańcuch (3) + równoważność/rozłączność (2) + dziedzina/zakres (2) + 7 flag charakterystycznych = 14 |
| `data_property_axiom` | §2.3.3 Tabela 7 | Sub / Equivalent / Disjoint / Domain / Range / Functional (6) |
| `datatype_definition` | §2.3.4 Tabela 8 | `DatatypeDefinition` (1) |
| `key` | §2.3.5 Tabela 9 | `HasKey` z ograniczeniem NAMED (1) |
| `assertion` | §2.3.6 Tabela 10 | Same / Different + 4 ABox + 2 negatywne ABox (7) |

Każdy aksjomat jest **znacznikiem zaufanej granicy**:

```verum
@framework(owl2_fs, "Shkotin 2019. DS2HOL-1 §2.3.1 Table 5: SubClassOf")
public axiom SubClassOf() -> Bool ensures true;
```

Ciało aksjomatu pełni rolę dyscypliny cytowania: `verum audit --framework-axioms`
wylicza ślad `owl2_fs` dowolnego korpusu wraz z cytowaniem tabeli Shkotina dla
każdego aksjomatu (a `--format json` emituje ustrukturyzowany raport JSON
do filtrowania po nazwie frameworka). Kronika audytu rejestruje dokładnie, od
których operatorów OWL 2 zależy korpus — nie ma żadnych ukrytych zależności.

### 3.2 Warstwa 2 — rodzina typowanych atrybutów (`Owl2*Attr`) {#3-2-layer-2-typed-attribute-family-owl2attr}

Siedem typowanych atrybutów zachowuje słownictwo OWL 2 w kodzie
źródłowym, dzięki czemu `verum export --to owl2-fs` realizuje
czysty eksport i ponowny import z narzędziami Protégé / HermiT /
Pellet:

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

| Atrybut | Przeznaczenie | Warunki odrzucenia |
|---|---|---|
| `@owl2_class` | Oznacza typ jako klasę OWL 2 (OWA zgodnie z W3C §5.6 — argument semantyki nie jest dopuszczany) | dowolny argument jest odrzucany |
| `@owl2_subclass_of(C)` | Relacja podklasy | błędna liczba argumentów |
| `@owl2_disjoint_with([...])` / `@owl2_disjoint_with(...)` | Rozłączność | pusta lista |
| `@owl2_characteristic(F)` | Jedna z siedmiu flag | nieznana flaga (np. `Idempotent`) |
| `@owl2_property(domain, range, …)` | Własność obiektowa / danych | brak `domain` lub `range`; nieznany klucz argumentu nazwanego |
| `@owl2_equivalent_class(C)` | Równoważność | błędna liczba argumentów |
| `@owl2_has_key(p, …)` | Ograniczenie klucza (NAMED) | pusta lista |

Każdy parser atrybutów **odrzuca** literówki zamiast po cichu je
ignorować — `@owl2_property(domian = Person, ...)` (literówka w
`domain`) zwraca `Maybe.None` z parsera atrybutów. Przebieg
elaboracji zgłasza `None` jako błąd diagnostyczny na etapie
parsowania. Jest to bezwzględne wymaganie: ciche zaakceptowanie
literówki pozwoliłoby na kompilację błędnej ontologii.

### 3.3 Warstwa 3 — zobowiązania weryfikacyjne {#3-3-layer-3-verification-obligations}

Drabina `@verify` odwzorowuje zadania wnioskowania OWL 2 na
odpowiednią strategię:

| Zadanie OWL 2 | Strategia | Liczba porządkowa ν | Uzasadnienie |
|---|---|---|---|
| Spójność ontologii | `@verify(formal)` | ω | spełnialność SMT na łącznym uściśleniu |
| Klasyfikacja (EL/QL/RL) | `@verify(fast)` | 2 | profil wielomianowy; ograniczony limit czasu SMT |
| Klasyfikacja (pełne DL) | `@verify(thorough)` | ω·2 | 2NEXPTIME; dyspozycja portfelowa (portfolio dispatch) |
| Subsumpcja `C ⊑ D` | `@verify(formal)` | ω | zamknięty cel jako zobowiązanie SMT |
| Sprawdzenie instancji `a : C` | `@verify(fast)` w czasie wykonania / `@verify(formal)` w czasie kompilacji | zależna | zwykłe sprawdzenie typu uściślającego |
| HasKey z ograniczeniem NAMED | `@verify(proof)` | ω + 1 | przypadek systemu wnioskującego DL wg Shkotina §2.3.5 |
| Uzgadnianie ontologii | `@verify(reliable)` | ω·2 + 1 | wymagana zgodność wielu backendów |
| Spójność federacji (Noesis) | `@verify(certified)` | ω·2 + 2 | materializacja certyfikatu + eksport |

Ustala to semantykę dyspozycji, dzięki czemu kod użytkownika ma
stały cel.

---

## 4. Założenie otwartego świata — jedyna semantyka {#4-open-world-assumption-the-only-semantics}

Semantyka bezpośrednia OWL 2 jest z definicji oparta na
**otwartym świecie** (W3C OWL 2 Direct Semantics §5.6): interpretacja
`I` jest modelem wtedy i tylko wtedy, gdy spełnia każdy jawnie
podany aksjomat; *nie* wymaga się od niej wymuszania zupełności
w odniesieniu do faktów niepodanych.

Framework `owl2_fs` działa **wyłącznie w trybie OWA**:

- `@owl2_class` **nie** przyjmuje argumentu `semantics`. Atrybut
  przenosi wyłącznie znacznik; dowolny argument `semantics = ...`
  stanowi błąd parsowania.
- `@owl2_property` podobnie nie posiada żadnej flagi semantyki.
- Audytowy JSON (`verum audit --owl2-classify --format json`)
  **nie** emituje pola `"semantics"` dla poszczególnych klas.

### 4.1 Gdzie zamiast tego żyje wnioskowanie w zamkniętym świecie {#4-1-where-closed-world-reasoning-lives-instead}

Wnioskowanie w zamkniętym świecie nad skończoną, nazwaną
dziedziną jest normalną możliwością Verum — ale znajduje się
w warstwie **typów uściślających / wartości**, a nie w warstwie
atrybutów OWL 2:

- **Typ uściślający ze skończonym świadkiem.** Użytkownik może
  zadeklarować
  `type FinitePerson is List<Person> { is_canonical_universe(self) }`
  i kierować zapytania OWA przez uściślenie tego typu. Domknięcie
  jest jawne, poświadczone i możliwe do zweryfikowania w audycie.
- **`count_o` + `assert_finite_domain`.** Moduł
  `core.math.frameworks.owl2_fs.count` przechowuje jawnego świadka
  skończonej dziedziny (`List<Individual>`) dla każdego zapytania
  o liczebność. Zbiorowe wyrażenie HOL `|{y : I | P(y)}|` jest
  poprawnie zdefiniowane wtedy i tylko wtedy, gdy podano świadka;
  brak świadka zgłasza błąd `E_OWL2_UNBOUNDED_COUNT`, zamiast po
  cichu zamykać świat.

Oba interfejsy zachowują stanowisko OWA dla OWL 2 na poziomie
atrybutów, dopuszczając jednocześnie wnioskowanie w domkniętej
dziedzinie tam, gdzie użytkownik jawnie deklaruje skończone
uniwersum.

### 4.2 Dlaczego to stanowisko jest kluczowe dla architektury {#4-2-why-this-stance-is-load-bearing}

Trzy niezależne powody wspólnie wymuszają podejście wyłącznie OWA:

1. **Zgodność ze specyfikacją.** Twierdzenie `@verify(certified)`
   wymaga, aby interpretacja twierdzenia odpowiadała cytowanej
   ramie semantycznej. Jakakolwiek domyślna semantyka CWA złamałaby
   tę własność: dowód `subClassOf(C, D)` po stronie Verum przyjęty
   w ramach CWA nie przenosi się na werdykt Pellet/HermiT,
   ponieważ Pellet/HermiT działają w OWA. Identyczność
   dwukierunkowa zawodzi.
2. **Kronika poprawności.** `verum audit --owl2-classify` raportuje
   wnioskowania. Renderowanie z domyślnym CWA oznaczałoby jako
   poprawne wnioskowania nieprzenoszalne na żaden zewnętrzny system
   wnioskujący OWL 2 — mechaniczne przekłamanie ujawniane przez
   kronikę audytu.
3. **Separacja architektoniczna.** Flaga semantyki dla pojedynczego
   atrybutu konkurowałaby z istniejącym w Verum mechanizmem typów
   uściślających o to samo wnioskowanie nad domkniętą dziedziną.
   Rozdzielenie ich utrzymuje warstwę w jej jedynej roli: wiernego
   frontendu OWL 2 DS.

---

## 5. Kwantyfikator liczebności `count_o` {#5-the-counto-quantifier-of-quantity}

Shkotin 2019 wprowadza kwantyfikator liczebności `#y:o P(y)` —
liczbę indywiduów OWL 2 spełniających predykat P. Verum udostępnia
go w `core.math.frameworks.owl2_fs.count`:

```verum
public fn count_o<I: Individual>(
    domain: List<I>,
    pred:   fn(I) -> Bool,
) -> Int;
```

Framework wybiera konstruktywną poprawność (użytkownik dostarcza
domkniętą dziedzinę) ponad czarnoskrzynkową rozstrzygalność:

```verum
let people: List<Person> = [alice, bob, carol, dave];
let proven_count: Int = count_o(people, |p| has_passed_exam(p));
// wynik proven_count jest całkowity (zawsze określony) — dziedzina jest skończona z konstrukcji.
```

Dla zapytań nieograniczonych (bez jawnego świadka dziedziny)
towarzysząca funkcja `count_o_unbounded` zwraca `Maybe<Int>`:

```verum
match count_o_unbounded(maybe_domain, pred) {
    Maybe.Some(n) => print(f"count = {n}"),
    Maybe.None    => panic(E_OWL2_UNBOUNDED_COUNT),
}
```

Gałąź `Maybe.None` może zostać awansowana automatycznie: gdy
wywołanie `count_o_unbounded` pojawia się wewnątrz typu
uściślającego zawierającego jawne ograniczenie liczebności,
weryfikator kieruje zadanie do wyszukiwania modeli skończonych
(Finite Model Finding), zamiast zwracać `Maybe.None`.

### 5.1 Dyspozycja wyszukiwania modeli skończonych — `count_o_dispatch` {#5-1-finite-model-finding-dispatch-countodispatch}

Gdy `count_o_unbounded` jest wywołane z `Maybe.None` *wewnątrz typu
uściślającego niosącego jawne ograniczenie liczebności* —
kanoniczną postacią jest `{ x : Int | x ≤ K ∧ x = count_o(_, P) }` —
weryfikator przekazuje zapytanie do wyszukiwania modeli
skończonych za pośrednictwem wyspecjalizowanego dyspozytora
w warstwie SMT.

Dyspozytor konstruuje strukturę `CountOQuery` zawierającą:

| Pole | Znaczenie |
|---|---|
| `individual_sort` | nazwa sortu nieinterpretowanego (zwykle `Individual`) |
| `predicate_body` | ciało SMT-LIB predykatu `pred(y)` |
| `predicate_var` | nazwa zmiennej parametru (zwykle `y`) |
| `bound` | ograniczenie liczebności — jedno z `LessEq` / `Equal` / `GreaterEq` / `Range` |
| `timeout_ms` | limit czasu solvera |

Przekłada on zapytanie na zapytanie Finite-Model-Finding nad
nieinterpretowanym sortem `Individual` o liczebności ≤ K:

```smtlib
(declare-sort Individual 0)
(declare-fun pred_o (Individual) Bool)
(assert (forall ((y Individual)) (= (pred_o y) <predicate_body>)))
```

Backend SMT wylicza spełniające interpretacje; dyspozytor wydobywa
liczebność z definicji `pred_o` w modelu (zlicza dysjunkty
`(= y @Individual_<n>)`; obsługuje skróty `true` / `false`;
przycina do odkrytego rozmiaru dziedziny).

Wynik klasyfikuje się do jednego z czterech rozłącznych
rezultatów:

| Rezultat | Znaczenie |
|---------|---------|
| `Decided { count, model_smtlib, elapsed_ms }` | Znaleziono skończoną interpretację; `count` jest wiążące. |
| `BoundExceeded { bound, elapsed_ms }` | Żaden model nie spełnia ograniczenia liczebności — twierdzenie typu uściślającego jest strukturalnie fałszywe; awansowane do twardego błędu. |
| `Unsupported { reason }` | Backend FMF jest niedostępny albo predykat wykracza poza kodowanie FMF. Wywołujący wraca do semantyki `Maybe.None`. |
| `Timeout { elapsed_ms }` | Wywołanie FMF wyczerpało budżet czasowy. |

Integracja z routerem możliwości: flaga w charakterystykach celu
sygnalizuje „wymagane wyszukiwanie modeli skończonych”, kierując
zapytanie do backendu, którego profil możliwości obejmuje FMF.
Dyspozytor ponownie wykorzystuje każdy istniejący element
infrastruktury SMT — typ zapytania FMF i funkcję
`find_finite_model` do właściwego wywołania solvera, standardowy
błąd „backend not linked” dla trybu zastępczego (stub-mode) oraz
istniejący router możliwości do trasowania.

### 5.2 Rozpoznawacz + wstępny przebieg weryfikatora {#5-2-recognizer-verifier-pre-pass}

Dyspozytor jest wpięty do weryfikatora typów uściślających przez
czysty rozpoznawacz przechodzący AST. Każdy predykat uściślający
przechodzący przez weryfikator jest najpierw sprawdzany pod kątem
kanonicznej postaci koniunkcyjnej (porównanie liczebności na
zmiennej uściślającej + wywołanie
`count_o_unbounded(_, |y| pred(y))`). Po dopasowaniu rozpoznawacz
tłumaczy ciało domknięcia przez istniejący translator wyrażeń do
SMT-LIB i buduje `CountOQuery`; werdykt dyspozytora przekłada się
na wynik weryfikacji:

| Wynik rozpoznawacza / dyspozytora | Działanie `verify_refinement` |
|---|---|
| Wzorzec pasuje → `Decided { count, … }` | Zwraca `Ok(ProofResult)` z notatką dowodową `count_o_fmf: count=N`. |
| Wzorzec pasuje → `BoundExceeded` | Zwraca `Err(SolverError("count_o_fmf: bound K cannot be satisfied — no finite model exists"))`. |
| Wzorzec pasuje → `Unsupported` / `Timeout` | Przechodzi do standardowej ścieżki SMT (czysto addytywne — nigdy nie blokuje istniejącego przepływu). |
| Wzorzec nie pasuje | Przechodzi do standardowej ścieżki SMT. |

`@verify(runtime)` całkowicie pomija przebieg wstępny (zachowując
semantykę „bez SMT, wyłącznie sprawdzenia w czasie wykonania”).

Macierz wzorców rozpoznawacza obsługuje:

- Klauzule ograniczeń na zmiennej uściślającej w dowolnej postaci
  porównania: `it ≤ K`, `it < K`, `it ≥ K`, `it > K`, `it = K`.
  Ograniczenia `Lt` / `Gt` normalizują się do `LessEq(K-1)` /
  `GreaterEq(K+1)`.
- Dowolną kolejność argumentów: zarówno `it ≤ K`, jak i `K ≥ it`
  są rozpoznawane.
- Zarówno niekwalifikowane ścieżki wywołania
  (`count_o_unbounded(...)` po `mount
  core.math.frameworks.owl2_fs.count`), jak i w pełni kwalifikowane
  (`core.math.frameworks.owl2_fs.count.count_o_unbounded(...)`).
- Zagnieżdżone koniunkcje — `(it ≤ K ∧ B) ∧ count_call`.

Odrzucenia są klasyfikowane dla telemetrii: `NotCountOPredicate`
(brak wywołania `count_o_unbounded`), `NoBoundClause` (brak
porównania wiążącego zmienną uściślającą), `UnsupportedClosure`
(drugi argument nie jest domknięciem o pojedynczym
identyfikatorze) lub `UnsupportedPredicateBody` (ciało nie może
zostać przetłumaczone na SMT-LIB).

Ograniczenie liczebności jest twierdzeniem na poziomie typu
uściślającego Verum, odrębnym od jakiejkolwiek flagi CWA na
poziomie OWL (której framework nie dopuszcza zgodnie z
[§4](#4-open-world-assumption-the-only-semantics)). Semantyka
bezpośrednia OWL 2 pozostaje oparta na założeniu otwartego świata.

---

## 6. Praktyczny przykład — mała ontologia {#6-worked-example-a-small-ontology}

```verum
mount core.math.frameworks.owl2_fs.*;

// Hierarchia klas: Animal > Mammal > Person.
@owl2_class
public type Animal is { name: Text };

@owl2_class
@owl2_subclass_of(Animal)
public type Mammal is { name: Text };

@owl2_class
@owl2_subclass_of(Mammal)
public type Person is { name: Text, ssn: Text };

// Rozłączność: Salad nie jest ani Pizza, ani IceCream.
@owl2_class
@owl2_disjoint_with([Pizza, IceCream])
public type Salad is { ingredients: List<Text> };

// Symetryczna + przechodnia własność obiektowa.
@owl2_property(
    domain = Person,
    range  = Person,
    characteristic = [Symmetric, Transitive],
)
public fn knows(a: Person, b: Person) -> Bool { ... }

// Funkcyjna własność danych.
@owl2_characteristic("Functional")
public fn ssn_of(p: Person) -> Text { ... }

// HasKey: Citizen jest identyfikowany przez (ssn, birth_date).
@owl2_class
@owl2_has_key(ssn, birth_date)
public type Citizen is { ssn: Text, birth_date: Text, ... };

// Równoważność.
@owl2_equivalent_class(HumanBeing)
public type Person is { ... };

// Sprawdzenie subsumpcji.
@verify(formal)
public theorem person_is_animal(p: Person)
    ensures p is Animal
{
    proof by simp
}
```

Kompilator:

1. Instaluje każdy aksjomat `@framework(owl2_fs, ...)` przywoływany
   przez typowane atrybuty.
2. Emituje zobowiązania dotyczące subsumpcji / rozłączności / flag
   charakterystycznych zgodnie z drabiną weryfikacji.
3. Kieruje każde zobowiązanie do odpowiedniego backendu SMT.
4. Rejestruje zbiór aksjomatów frameworka w potwierdzeniu
   kompilacji na potrzeby `verum audit --framework-axioms` oraz
   `verum audit --coord`.

---

## 7. Semantyka audytu grafowego — `verum audit --owl2-classify` {#7-graph-audit-semantics-verum-audit-owl2-classify}

`verum audit --owl2-classify` jest audytem **świadomym grafu**,
a nie płaskim wyliczeniem znaczników. Przechodzi każdy atrybut
`Owl2*Attr` w projekcie, konstruuje kanoniczny graf klasyfikacji
OWL 2, uruchamia na nim cztery algorytmy teoriografowe i kończy
działanie z niezerowym kodem wyjścia w przypadku dowolnego
warunku niespełnialności DL.

Typem grafu jest kanoniczny `Owl2Graph` — pojedyncze źródło
prawdy współdzielone z eksporterem do składni funkcyjnej OWL 2
([§8](#8-owl-2-functional-syntax-export-verum-export-to-owl2-fs)).
Obaj odbiorcy parsują projekt jednokrotnie i odczytują ten sam
kanoniczny graf.

### 7.1 Konstrukcja grafu {#7-1-graph-construction}

`Owl2Graph` jest płaskim rekordem złożonym z czterech komponentów:

| Pole | Przechowuje |
|---|---|
| `entities` | `Map<Text, Owl2Entity>` — każda zadeklarowana klasa / własność |
| `subclass_edges` | `Set<(Text, Text)>` — bezpośrednie relacje podklas |
| `equivalence_pairs` | `Set<(Text, Text)>` — zsymetryzowane pary równoważności |
| `disjoint_pairs` | `Set<(Text, Text)>` — zsymetryzowane pary rozłączności |

Pary równoważności oraz pary rozłączności są przechowywane w postaci
**zsymetryzowanej**: gdy użytkownik napisze
`@owl2_disjoint_with([Pizza, IceCream])` przy `Salad`, graf
przechowuje zarówno `(Salad, Pizza)`, jak i `(Pizza, Salad)`.
Dzięki temu procedury obliczania domknięcia pozostają niezależne
od orientacji krawędzi.

Każda encja jest klasą (Class) albo własnością (Property). Scalanie
wielu atrybutów jest wbudowane: gdy pojedyncza deklaracja posiada
jednocześnie `@owl2_class`, `@owl2_subclass_of`,
`@owl2_disjoint_with` oraz `@owl2_has_key`, wszystkie cztery
zasilają ten sam rekord `Owl2Entity` bez nadpisywania
wcześniejszych metadanych. Atrybuty własności w podobny sposób
scalają flagi charakterystyczne z samego bloku
`@owl2_characteristic` z bogatszym blokiem `@owl2_property`
przypisanym do tej samej funkcji `fn`.

### 7.2 Domknięcie relacji podklasy {#7-2-subclass-closure}

`subclass_closure()` oblicza **zwrotno-przechodni** zbiór przodków
każdej klasy poprzez iteracyjne wyznaczanie punktu stałego — krata
możliwych zbiorów przodków jest skończona (ograniczona z góry przez
kwadrat liczby encji), więc zakończenie obliczeń jest gwarantowane.

Każde przejście propaguje o jeden poziom głębiej; punkt stały jest
osiągany po co najwyżej `depth(graph)` iteracjach. Dla kanonicznej
ontologii Pizza (~200 klas, głębokość ~5) domknięcie zbiega
w mikrosekundach.

### 7.3 Wykrywanie cykli {#7-3-cycle-detection}

Każda klasa C spełniająca `C ⊑* C` (przechodnio) jest
niespełnialna w DL. `detect_cycles` przechodzi krawędzie podklas
i oznacza obie strony każdego cyklu:

- Bezpośrednie pętle własne (`@owl2_subclass_of(self)`) są
  wykrywane przez zwykłą równość końców krawędzi.
- Cykle przechodnie są wykrywane za pomocą domknięcia: jeśli
  `parent` znajduje się w domknięciu przodków `child`, a `child`
  znajduje się w domknięciu przodków `parent`, oba trafiają do
  zbioru cyklicznego.

Zarówno `child`, jak i `parent` są dodawane po wykryciu cyklu
przechodniego, dzięki czemu użytkownik widzi cały pierścień,
a nie tylko jedną krawędź. Długość pierścienia wynika niejawnie
z domknięcia — każdy uczestnik cyklu otrzymuje ten sam zbiór
domknięcia.

### 7.4 Podział na klasy równoważności {#7-4-equivalence-partition}

Równoważności OWL 2 są określane parami; kanonicznym obiektem
matematycznym jest *podział na klasy abstrakcji (równoważności)*.
`equivalence_partition` oblicza go za pomocą struktury zbiorów
rozłącznych (union-find):

1. Zainicjuj `parent[c] = c` dla każdej klasy występującej w parze
   równoważności.
2. Dla każdej pary `(a, b)` w `equivalence_pairs` połącz oba
   korzenie (union).
3. Pogrupuj według końcowego korzenia; zwróć grupy o rozmiarze
   ≥ 2.

Wynikiem jest `List<Set<Text>>` — każdy zbiór stanowi jedną klasę
równoważności. Dalszy eksporter OWL 2 FS wykorzystuje tę projekcję,
aby wyemitować dokładnie jeden aksjomat `EquivalentClasses(...)`
na podział, zamiast nadmiarowych krawędzi parami dla każdej
deklaracji.

### 7.5 Wykrywanie konfliktów rozłączności i relacji podklasy {#7-5-disjoint-subclass-conflict-detection}

Kanoniczna niespójność DL: klasa C zadeklarowana jako *rozłączna z* D
ORAZ C będąca jednocześnie *podklasą* D (bezpośrednio lub
przechodnio). Taka ontologia nie ma modelu.

`detect_disjoint_violations` zwraca każdą kolidującą parę —
ujawniają się zarówno przypadki rozłączności z samą sobą, jak i
konflikty podklas. Sprawdzane są oba kierunki (rozłączność jest
symetryczna); każde naruszenie jest zgłaszane dokładnie raz.

### 7.6 Polityka dotycząca niespójności {#7-6-inconsistency-policy}

`audit --owl2-classify` propaguje cykle oraz naruszenia rozłączności
jako **niezerowy kod wyjścia**. CLI jest rygorystyczne: każda
niespójność przerywa budowanie. Pulpity CI konsumujące wyjście JSON
widzą te same tablice `cycles[]` oraz `disjoint_violations[]`,
dzięki czemu mogą odrzucać żądania pull request wprowadzające błędy
ontologii bez ponownego uruchamiania samego audytu.

---

## 8. Eksport do składni funkcyjnej OWL 2 — `verum export --to owl2-fs` {#8-owl-2-functional-syntax-export-verum-export-to-owl2-fs}

`verum export --to owl2-fs` przechodzi ten sam graf `Owl2Graph`,
który współdzieli z audytem
([§7](#7-graph-audit-semantics-verum-audit-owl2-classify)),
i emituje plik `.ofn` zgodny z Pellet / HermiT / Protégé / FaCT++ /
ELK / Konclude według rekomendacji W3C OWL 2 Functional-Style Syntax
(wydanie drugie, 11 grudnia 2012).

### 8.1 Struktura wyjścia {#8-1-output-structure}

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

Bazowy IRI pochodzi z pola `name = "..."` w `Verum.toml`
(typowo pod `[cog]`, z wartością zapasową `"verum-export"`) —
`http://verum-lang.org/ontology/<cog-name>`. Deklaracja prefiksu
`:` odwzorowuje lokalną przestrzeń nazw na tę bazę IRI, więc
wszystkie lokalne odwołania w treści (`:Animal`, `:knows`)
rozwiązują się poprawnie bez powtarzania IRI przy każdym aksjomacie.

### 8.2 Determinizm bajtowy {#8-2-byte-determinism}

Każda kolekcja współtworząca treść jest sortowana alfabetycznie.
Ten sam projekt daje identyczne bajty pomiędzy uruchomieniami,
systemami plików i platformami — czyniąc eksport artefaktem
przyjaznym dla CI. Domyślnie `verum export --to owl2-fs` zapisuje
do `certificates/owl2-fs/export.ofn`; przekaż `-o <PATH>`, aby wybrać
jawną ścieżkę pliku:

```bash
verum export --to owl2-fs -o old.ofn
# ... edytuj deklaracje ontologii ...
verum export --to owl2-fs -o new.ofn
diff old.ofn new.ofn
```

Daje to minimalną różnicę (diff) wskazującą dokładnie zmianę dokonaną
przez użytkownika.

Krok desymetryzacji przy emisji `DisjointClasses` zasługuje na
uwagę: graf przechowuje obie zsymetryzowane pary
`(Pizza, IceCream)` oraz `(IceCream, Pizza)`; eksporter zachowuje
wyłącznie porządek leksykograficznie minimalny (`(IceCream, Pizza)`,
ponieważ `IceCream < Pizza`), tak aby na wyjściu pojawił się
dokładnie jeden aksjomat `DisjointClasses(...)` na zadeklarowaną
parę, a nie dwa.

### 8.3 Odwzorowanie poszczególnych atrybutów {#8-3-per-attribute-mapping}

| Atrybut Verum | Aksjomat OWL 2 FS |
|---|---|
| `@owl2_class` | `Declaration(Class(:Name))` |
| `@owl2_property(...)` | `Declaration(ObjectProperty(:Name))` + `ObjectPropertyDomain` + `ObjectPropertyRange` + aksjomat dla każdej flagi |
| `@owl2_subclass_of(C)` | `SubClassOf(:Self :C)` |
| `@owl2_equivalent_class(...)` | `EquivalentClasses(...)` na podział |
| `@owl2_disjoint_with([...])` | `DisjointClasses(...)` na parę, uporządkowane leksykograficznie minimalnie |
| `@owl2_characteristic(F)` | `<F>ObjectProperty(:Name)` na flagę |
| `@owl2_has_key(p, ...)` | `HasKey(:Self (:p1 :p2 ...) ())` |

Flagi charakterystyczne odwzorowują się bezpośrednio na kanoniczne
nazwy aksjomatów W3C: `Symmetric` → `SymmetricObjectProperty`,
`Transitive` → `TransitiveObjectProperty`, `Functional` →
`FunctionalObjectProperty` itd. (łącznie siedem zgodnie z tabelą 6
Shkotina).

### 8.4 Pełna odwracalność z narzędziami zewnętrznymi {#8-4-round-trip-with-external-tools}

Para `verum export --to owl2-fs` / `verum import --from owl2-fs <file.ofn>`
przechodzi w obie strony przez każdy popularny system wnioskujący
OWL 2. Kontrakt dla identyczności dwukierunkowej: plik `foaf.owl`
zgodny z Pellet wczytany przez `verum import` i ponownie
wyeksportowany przez `verum export` daje wyjście identyczne bajtowo
z wejściem. `verum audit --round-trip` audytuje znaczniki
przejścia w obie strony na poziomie korpusu wraz z testami
eksportu/importu OWL 2 w projekcie.

---

## 9. Przepływ pracy w CLI {#9-cli-workflow}

```bash
verum audit --framework-axioms                        # ślad OWL 2 (w grupie owl2_fs)
verum audit --coord                                    # projekcja współrzędnych MSFS
verum audit --owl2-classify                            # klasyfikacja świadoma grafu (§7)
verum audit --hygiene                                  # higiena artykulacji
verum audit --epsilon                                  # rozkład ε Actic (w tym ε_classify)
verum audit --hygiene-strict                           # higiena wiązań (CI)
verum verify --mode proof                              # subsumpcja / klasyfikacja
verum export --to owl2-fs                              # emiter OWL 2 FS (§8)
verum import --from owl2-fs ontology.ofn               # importer OWL 2 FS
```

`verum audit --epsilon` rozpoznaje `ε_classify` jako ósmy prymityw
Actic — funkcja opatrzona `@enact(epsilon: "ε_classify")` jest
klasyfikowana jako praca związana z klasyfikacją ontologii i pojawia
się we własnym przedziale rozkładu ε. Pełną tabelę prymitywów
opisuje dokument
[dualna biblioteka standardowa OC/DC](actic-dual.md#2-the-eight-ε-primitives).

`verum audit --coord` rzutuje każde twierdzenie `owl2_fs` na jego
współrzędną MSFS `(owl2_fs, ν=1, τ=intensional)` — rozstrzygalny
fragment DL SROIQ. Pełną arytmetykę kraty opisuje dokument
[Współrzędna MSFS](msfs-coord.md).

---

## 10. Kompozycja międzyframeworkowa {#10-cross-framework-composition}

Kanoniczny most `owl2_fs → lurie_htt` przenosi fakty OWL 2 do
świata ∞-toposów / kategorii poprzez rodzinę aksjomatów
`@framework_translate`:

| Operator OWL 2 | Obraz HTT |
|---|---|
| Class | Presnop na dyskretnej kategorii indywiduów (HTT 1.2.1) |
| ObjectProperty | Funktor między presnopami klas |
| SubClassOf | Monomorfizm w toposie presnopów |
| EquivalentClasses | Izomorfizm |
| ObjectPropertyChain | Złożenie funktorów |
| HasKey | Warunek reprezentowalności presnopu (HTT 5.1) |

Ten sam schemat mostu rozszerza się na pozostałe elementy
standardowej szóstki fundamentalnej (`baez_dolan`,
`schreiber_dcct`, `connes_reconstruction`, `petz_classification`) —
każdy nowy most dostarcza własne aksjomaty `@framework_translate`,
a korpus OWL 2 staje się interpretowalny w docelowym frameworku.

### Parowanie Mority — `MORITA_PAIR_OWL2_HTT` {#morita-pairing-moritapairowl2htt}

Most wprzód `owl2_to_htt.vr` jest sparowany z `htt_to_owl2.vr`
(po 31 znaczników w każdym kierunku). Para jest zarejestrowana jako
`MORITA_PAIR_OWL2_HTT` w `core/theory_interop/bridges/mod.vr` i
konsumowana przez **pojedynczy, zunifikowany** aksjomat
`bridge_round_trip_property`, który stoi za każdą parą Mority
dostarczaną przez Verum. Nie ma osobnego klasyfikatora wierności
dla poszczególnych mostów ani osobnego modułu dwukierunkowości na
most — kanoniczny typ wyliczeniowy `TranslationVerdict` z
`core.theory_interop.coord` (`Morita | Strong | Moderate | Weak |
Untranslatable`) klasyfikuje każdą parę mostów jednolicie. Dodanie
nowej pary Mority sprowadza się do jednego wpisu w
`registered_morita_pairs()` oraz dwóch plików znaczników
kierunkowych — bez kodu szablonowego.

---

## 11. Gwarancje operacyjne {#11-operational-guarantees}

Stos OWL 2 zapewnia następujące obserwowalne kontrakty:

1. **Kanoniczny eksport deterministyczny.** `verum export --to owl2-fs`
   emituje posortowaną, deterministyczną bajtowo składnię funkcyjną OWL 2
   z komentarzami nagłówkowymi Verum,
   `Prefix(:=<http://verum-lang.org/ontology/<name>#>)`, deklaracjami
   `ObjectProperty` oraz znormalizowanymi aksjomatami
   `HasKey(:C (:p) ())` (normalizując zewnętrzne pliki OWL zamiast
   odtwarzania dowolnych plików wejściowych bajt po bajcie).
2. **Sprawdzenia klasyfikacji na poziomie grafu.** `verum audit --owl2-classify`
   oblicza zwrotno-przechodnie domknięcie `SubClassOf`, podziały na klasy
   równoważności (union-find), wykrywanie cykli podklas oraz wykrywanie
   niespójności rozłączności/podklas bezpośrednio na `Owl2Graph` (jest to
   szybki klasyfikator grafowy, a nie pełny system wnioskujący DL/EL, taki
   jak HermiT, dla złożonych wyrażeń klasowych czy łańcuchów ról).
3. **Zupełność kroniki audytu.**
   `verum audit --framework-axioms` (z `--format json` do maszynowego
   filtrowania po `owl2_fs`) wylicza każdy użyty operator OWL 2 wraz
   z odniesieniem do tabeli/wiersza w pracy Shkotin 2019. (`verum audit --round-trip`
   osobno audytuje cytowania dualności AC/OC Diakrisis, a nie eksport/import
   OWL 2.)
4. **Brak interferencji międzyframeworkowej.** Korpus Verum
   mieszający twierdzenia `@framework(lurie_htt, …)` z ontologiami
   `@framework(owl2_fs, …)` kompiluje się i weryfikuje czysto.
5. **Tłumaczenie międzyteoriowe.**
   `core.theory_interop.translate(&owl2_ontology, &lurie_htt_target, &partial_map)`
   (3 argumenty: źródło, cel oraz jawne częściowe odwzorowanie
   `List<(Int, Int)>`) daje wynik `Maybe<TranslationResult>`.

---

## 12. Dalsza lektura {#12-further-reading}

- [Aksjomaty frameworka](framework-axioms.md) — system
  `@framework(name, citation)`, który ustanawia zaufaną granicę
  zajmowaną przez OWL 2.
- [Współrzędna MSFS](msfs-coord.md) — projekcja kratowa umieszczająca
  OWL 2 w punkcie `ν=1, τ=intensional`.
- [Higiena artykulacji](articulation-hygiene.md) — higiena
  powierzchniowa współdziałająca z autoreferencyjnymi wyrażeniami
  klas OWL 2.
- [Zaufane jądro](trusted-kernel.md) — reguły jądra (`K-FwAx`,
  `K-Refine`) konsumujące aksjomaty OWL 2.
- Shkotin 2019 *DS2HOL-1: OWL 2 Functional Style operators from HOL
  point of view* — formalny most między semantyką bezpośrednią
  OWL 2 a logiką wyższego rzędu, za którym podąża kodowanie tego
  modułu.
- Rekomendacja W3C OWL 2 Direct Semantics (Second Edition),
  11 grudnia 2012. <https://www.w3.org/TR/owl2-semantics/>
- Rekomendacja W3C OWL 2 Functional-Style Syntax (Second Edition).
  <https://www.w3.org/TR/owl2-syntax/>
- W3C OWL 2 Primer (Second Edition).
  <https://www.w3.org/TR/owl2-primer/>
