---
sidebar_position: 3
title: "Interoperacyjność teorii"
description: "Rejestr teorii, tłumaczenie, audyt spójności oraz protokół wymiany JSON-RPC."
status: partial
locale: "pl"
canonicalId: "stdlib/theory-interop"
canonicalSha256: "dcfb0928aae1bc68"
slug: "/pl/docs/stdlib/theory-interop"
---

# `core.theory_interop` — prymitywy wymiany teorii {#core-theoryinterop-theory-interchange-primitives}

Zorientowany badawczo moduł biblioteki standardowej, który organizuje, tłumaczy i
audytuje **formalnie reprezentowane teorie** jako obiekty w
∞-toposie. Przeznaczony dla infrastruktury dowodzenia oraz narzędzi zewnętrznych,
które muszą wymieniać lub porównywać teorie między narzędziami
(mosty do narzędzi dowodzenia twierdzeń, wtyczki IDE, translatory oparte na LLM).

:::note{title="Kanoniczna ścieżka modułu"}
Importuj interfejsy API interoperacyjności teorii z `core.theory_interop` (lub jej
podmodułów `core.theory_interop.core`, `protocol`, `coord`,
`congruence_closure` i `bridges`).
:::

:::caution{title="Odbiorcy"}
Jeśli piszesz kod aplikacyjny, ten moduł nie jest Ci potrzebny.
Jeśli natomiast budujesz narzędzie do dowodzenia twierdzeń oparte na języku Verum lub
integrujesz zewnętrzne automatyczne systemy wnioskowania, czytaj dalej.
:::

## Struktura modułu {#module-layout}

| Moduł | Operacje |
|---|---|
| `core` | Ładowanie teorii, tłumaczenie twierdzeń, sprawdzanie spójności i audyt zależności |
| `protocol` | Przekazywanie żądań i kodowanie wyników JSON |
| `coord` | Rozwiązywanie opublikowanych frameworków do współrzędnych |
| `congruence_closure` | Rozstrzyganie równości między termami z nieinterpretowanymi symbolami funkcyjnymi |
| `bridges` | Tłumaczenie między obsługiwanymi reprezentacjami teorii |

## Stos architektoniczny {#architecture-stack}

`core.theory_interop` stanowi **warstwę aplikacyjną** znacznie szerszego
stosu matematycznego w module [`math`](/pl/docs/stdlib/math). Wywołujący otrzymuje
jednowierszowe API; teoria kategorii pozostaje ukryta poza miejscem wywołania.

Ten podział jest celowy. `core/math/` jest kanonicznym miejscem dla
prymitywów matematycznych i nadaje się do ponownego użycia z dowolnego miejsca; niniejszy moduł to
wąski, przeznaczony dla użytkownika interfejs do interoperacyjności teorii. Inne elementy
zbudowane na `core/math/` — weryfikacja, metateorematy o poprawności jądra,
logika separacji — nie ponoszą kosztu importowania serwera JSON-RPC ani
rejestru mostów.

```
Warstwa aplikacyjna theory-interop (niniejszy moduł)
 ├── core.vr      — load_theory, translate, check_coherence, audit
 └── protocol.vr  — serwer JSON-RPC (theory/list, claim/translate, …)
        │
        ▼
Podstawy matematyczne (core/math/)
 ├── epistemic.vr       — EpistemicStatus, Theory i skończone pokrycie twierdzeń
 ├── infinity_topos.vr  — ∞-topos, zstępowanie (descent), naruszenia spójności
 ├── kan_extension.vr   — Lan/Ran, kategorie przecinkowe, obstrukcja
 ├── quantum_logic.vr   — kwantowe stany epistemiczne, macierze gęstości
 ├── giry.vr            — monada Giry'ego, wyrocznia LLM
 ├── cohesive.vr        — modalności kohezyjne (Π ⊣ Disc ⊣ Γ ⊣ coDisc)
 ├── day_convolution.vr — splot Day'a ⊗, rozszerzenie kognitywne
 └── hott.vr            — kubiczna HoTT, typy ścieżek, równoważności
```

## Szybki start {#quick-start}

```verum
mount core.math.epistemic.{Theory, Claim, ClaimType, EpistemicStatus};
mount core.theory_interop.core.{new_registry, load_theory};

fn main() {
    let mut registry = new_registry();
    let mut theory = Theory.new("Geometry");
    assert(theory.add_claim(Claim.new("point", ClaimType.Concept,
        "An object in the plane", EpistemicStatus.Definition)));
    let loaded = load_theory(&mut registry, theory).unwrap();
    assert_eq(loaded.claim_count(), 1);
    assert_eq(loaded.handle(), 1);
}
```

## Główne typy {#core-types}

### Rejestr {#registry}

`new_registry()` zwraca pusty rejestr. `list_theories(&registry)` zwraca
nazwy w kolejności ładowania. `find_theory(&registry, &name)` zwraca zapożyczony
wpis, gdy dana nazwa jest obecna. `load_theory` zwraca `None` dla nazwy pustej lub
już zarejestrowanej. Kolejne udane ładowanie otrzymuje następny uchwyt.

### `LoadedTheory` {#loadedtheory}

`handle()` identyfikuje wpis. `claim_count()` zlicza stwierdzenia, a
`dependency_count()` zlicza pojedyncze skierowane krawędzie. `snapshot()` zwraca
graf na własność na potrzeby operacji takich jak propagacja statusów.

### Ładowanie {#loading}

`Theory.new(name)` tworzy pusty nazwany graf twierdzeń. `add_claim(claim)`
akceptuje każdy niepusty identyfikator twierdzenia dokładnie raz. Identyfikatory zachowują
kolejność wstawiania, co wyznacza indeksy używane w odwzorowaniu twierdzeń. `add_dependency(source,
target)` rejestruje krawędź od znanego twierdzenia do przesłanki. Odrzuca
puste cele oraz zduplikowane krawędzie. Zachowuje brakujący cel na potrzeby audytora.

## Tłumaczenie {#translation}

### `TranslationResult` {#translationresult}

Każdy cel ma swoje miejsce w wyniku. `optimistic_rank(index)` zwraca
najsilniejszy status spośród twierdzeń tam odwzorowanych. `conservative_rank(index)`
zwraca najsłabszy. Obie metody zwracają `None`, jeśli cel nie ma żadnego wkładu lub
indeks wykracza poza zakres. `target_count()` uwzględnia nieodwzorowane cele.

Dla odwzorowanego celu obstrukcją jest bezwzględna odległość między
konserwatywną a oryginalną rangą statusu, podzielona przez maksimum z jedynki i
oryginalnej rangi, ograniczona od góry do jedynki. Nieodwzorowany cel wnosi jedynkę.
`quality()` równa się jedynce pomniejszonej o średnią obstrukcję. Pusty cel ma
jakość równą jeden.

### Operacje {#operations}

`translate(&source, &target, &mapping)` zwraca `Some(result)` dla poprawnej
funkcji częściowej. Każda para łączy indeks źródłowy z indeksem docelowym.
Kilka źródeł może odwzorowywać się na ten sam cel. Powtórzone źródło lub indeks poza
zakresem powodują zwrócenie `None`.

`registry.translate_claims(&source_name, &target_name, &mapping)` ponadto
zapisuje tę korespondencję na potrzeby sprawdzania spójności. Udane wywołanie zastępuje
poprzednią korespondencję dla tej uporządkowanej pary. Nieprawidłowe odwzorowanie
pozostawia poprzedni zapis dostępny.

## Spójność {#coherence}

### `CoherenceResult` {#coherenceresult}

`is_coherent(&result)` zwraca werdykt. `coherence_quality(&result)`
zwraca globalną jakość. Wynik z obstrukcją udostępnia również metody
`violation_count()` oraz `obstruction_severity()`.

### Operacje {#operations-1}

`check_coherence(&registry, &pairs)` bada zapisane tłumaczenia dla
podanych uporządkowanych par nazw teorii. Brakujące zapisy generują naruszenia.
Dla pary składalnej sprawdza, czy odwzorowane twierdzenia mogą przechodzić dalej do
kolejnej teorii. Tam, gdzie istnieje tłumaczenie bezpośrednie, porównuje faktyczne
cele twierdzeń oraz odchylenie między tłumaczeniem bezpośrednim a złożonym.

## Audyt {#auditing}

`audit_theory(&mut theory)` propaguje statusy wzdłuż grafu twierdzeń.
Twierdzenie o słabszej przesłance może zostać zdegradowane. Wynik raportuje
liczbę zmian statusu, wykryte cykle zależności i wiszące referencje,
a także liczbę twierdzeń i krawędzi. Operacja RPC audytuje posiadaną migawkę.
`audit_meta()` audytuje wbudowany graf złożony z trzech twierdzeń.

## Protokół JSON-RPC (`protocol.vr`) {#json-rpc-protocol-protocol-vr}

### Typy kopert {#envelope-types}

Żądanie tworzy się za pomocą `JsonRpcRequest.new(id, method, params)`. Identyfikator ID jest
liczbą całkowitą, a parametry stanowią tekst obiektu JSON. Odpowiedź zachowuje ten sam ID.
Pomyślne odpowiedzi przenoszą tekst JSON w `result()`. W razie niepowodzenia
`error_code(&response)` zwraca kod numeryczny.

### Typowane rekordy parametrów {#typed-parameter-records}

Dekoder wczytuje kompletny dokument JSON i odrzuca zduplikowane zdekodowane
klucze obiektów. Treść żądania ładowania zawiera opcjonalne tablice `claims` i `dependencies`.
Twierdzenie podaje swoje unikalne `id`, `claim_type`, tekst `content`
oraz `status` przy użyciu nazw wariantów z `core.math.epistemic`. Każda
zależność jest parą identyfikatorów twierdzeń. Mapa tłumaczenia zawiera pary
indeksów całkowitoliczbowych. Żądanie spójności zawiera pary nazw teorii.
Treść lub tablicę par można również przekazać jako napis zakodowany w formacie JSON.

### Serwer {#server}

`new_server()` zwraca pusty serwer. `handle_request(&mut server, request)`
(reeksportowane także w głównym module jako `serve_request`)
konsumuje żądanie i zwraca odpowiedź. Niepoprawnie sformułowane twierdzenie, odwzorowanie lub
zależność zwraca błąd `-32602` przed opublikowaniem nowego stanu przez serwer.
Ładowanie istniejącej nazwy również powoduje błąd. Nieznana teoria zwraca kod
`1001`. Żądanie spójności bez zapisanego tłumaczenia zwraca kod
`1002`. Nieznane metody zwracają `-32601`.

### Katalog metod {#method-catalogue}

| Metoda | Parametry | Wynik |
|---|---|---|
| `theory/list` | Obiekt | Zarejestrowane nazwy teorii w kolejności ładowania |
| `theory/load` | `name`, `body` | Zarejestrowana nazwa i uchwyt |
| `theory/audit` | `theory` | Liczności, zmiany statusu, liczby cykli i wiszących referencji, stan zdrowia |
| `claim/translate` | `source`, `target`, opcjonalnie `map` | Liczności rozszerzeń, średnia i maksymalna obstrukcja, jakość |
| `theory/coherence` | `pairs` | Werdykt spójności i globalna jakość lub dotkliwość |
| `meta/audit` | Obiekt | Wbudowany wynik audytu |

## Przykład {#example}

Żądanie ładowania może przenosić zwykły obiekt JSON jako swoją treść.

```json
{"name":"Geometry","body":{"claims":[{"id":"point","claim_type":"Concept","content":"An object in the plane","status":"Definition"}],"dependencies":[]}}
```

## Mosty międzyframeworkowe (`bridges/`) {#cross-framework-bridges-bridges}

Konkretne tłumaczenia między nazwanymi frameworkami zewnętrznymi. Każdy
most jest artefaktem nośnym rejestrowanym za pomocą
znaczników `@framework(...)` i audytowanym przez
`verum audit --bridge-discharge`.

### `bridges/owl2_to_htt.vr` + `bridges/htt_to_owl2.vr` — para Mority {#bridges-owl2tohtt-vr-bridges-htttoowl2-vr-morita-pair}

**Para równoważna w sensie Mority** dla OWL 2 Direct Semantics ↔ Higher Topos Theory.
Most w przód (`owl2_to_htt.vr`) odwzorowuje
każdy operator OWL 2 na jego kategoryjny obraz w HTT
(presnopy / monomorfizmy / pary sprzężone / kategorie funktorów);
most odwrotny (`htt_to_owl2.vr`) odwzorowuje każdy obraz HTT z powrotem
na jego przeciwobraz w OWL 2. **31 znaczników w każdym kierunku**, sparowanych
1-do-1.

**Pojedynczy wpis w rejestrze.** Para jest zarejestrowana w
`bridges/mod.vr` jako `MORITA_PAIR_OWL2_HTT`, wykorzystując
ujednolicony rekord `MoritaBridgePair`, który obejmuje każdą parę mostów
dostarczaną przez Verum. Nie ma oddzielnego klasyfikatora `Fidelity` dla każdego mostu
ani oddzielnego modułu podróży w obie strony dla każdego mostu: kanoniczne
wyliczenie `TranslationVerdict` z `core.theory_interop.coord`
klasyfikuje każdą parę jednolicie, a pojedynczy aksjomat
`bridge_round_trip_property` wspiera twierdzenie o poprawności każdej pary.

**Twierdzenie o poprawności.** Wierne tłumaczenie zgodnie z W3C OWL 2 Direct
Semantics §5.6 — żadne założenie zamkniętego świata nie jest po cichu
wstrzykiwane. Równoważność Mority jest strukturalnie zagwarantowana poprzez
ujednolicone parowanie znaczników oraz pojedynczy aksjomat
`bridge_round_trip_property` wspierający każdą zarejestrowaną
parę.

**Odsyłacze:**

- [Weryfikacja → integracja z OWL 2](/pl/docs/verification/owl2)
  — pełny stos OWL 2.
- [Książka kucharska → wnioskowanie OWL 2](/pl/docs/cookbook/owl2-reasoning)
  — kompletne demo w stylu Pizza.
- [Pakiet frameworka `owl2_fs`](/pl/docs/verification/framework-axioms)
  — wykaz aksjomatów frameworka.

### `bridges/oc_dc_bridge.vr` {#bridges-ocdcbridge-vr}

Most operuje na rekordach `Articulation` oraz `Enactment` z
`core.action`. `translate(articulation)` tworzy realizację (enactment) zawierającą
przekazaną artykulację. `inverse(enactment)` zwraca tę zapisaną
artykulację, zachowując jej framework, cytowanie oraz pochodzenie.

`canonicalize(articulation)` zwraca swoje wejście. `decide_gauge_on_fragment`
porównuje zkanonizowane artykulacje i zwraca konstruktywną wartość
`GaugeDecision` (`Equivalent { canonical_rep }` lub
`Distinct { left_normal, right_normal }`). Predykat cechowania (gauge)
`gauge_verdict_for(&left, &right)` przyjmuje dwie artykulacje i zwraca
`GaugeVerdict.SemiDecidable` dla każdej pary. Moduł definiuje również
rekordy świadków `RoundTripCertificate`, `Sigma1Certificate` oraz
`UndecidabilityReduction`, wraz z aksjomatami frameworka Diakrisis nad
tymi typami. `bridges/mod.vr` rejestruje zarówno `MORITA_PAIR_OC_DC`, jak i
`MORITA_PAIR_OWL2_HTT` w `registered_morita_pairs()`.

---

## Współrzędna MSFS (`coord.vr`) {#msfs-coordinate-coord-vr}

`coord_of(articulation)` zwraca `MsfsCoord` zawierający nazwę frameworka,
liczbę porządkową ν oraz wartość logiczną τ. Wartość prawdziwa τ jest przedstawiana jako intensjonalna,
a fałszywa τ jako ekstensjonalna. Nazwa frameworka wyznacza
współrzędną. Dwie artykulacje o tym samym frameworku i różnych
cytowaniach mają tę samą współrzędną.

| Framework | ν | τ |
| --- | --- | --- |
| `actic.raw` | 0 | ekstensjonalna |
| `petz_classification` | 2 | ekstensjonalna |
| `arnold_catastrophe` | 2 | intensjonalna |
| `owl2_fs` | 1 | intensjonalna |
| `lurie_htt` | ω | intensjonalna |
| `connes_reconstruction` | ω | ekstensjonalna |
| `baez_dolan` | ω + 1 | intensjonalna |
| `schreiber_dcct` | ω + 2 | intensjonalna |
| Dowolna inna nazwa frameworka | 0 | intensjonalna |

`Ordinal` przechowuje całkowitoliczbowy współczynnik przy ω oraz skończone przesunięcie.
`ord_omega_times_plus(n, k)` konstruuje ω·n + k. `ord_lt` porównuje najpierw
współczynnik, a następnie przesunięcie. `theorem_coord` zachowuje nazwy
frameworków w kolejności wejściowej i wybiera największą liczbę porządkową. Jej τ jest intensjonalna,
gdy każde wejście jest intensjonalne. Puste wejście ma liczbę porządkową zero oraz
intensjonalną τ.

`verdict_of(obstruction)` klasyfikuje tłumaczenie według wyniku obstrukcji.
`verdict_admits` akceptuje pierwsze cztery werdykty z tabeli.

| Obstrukcja | `TranslationVerdict` |
| --- | --- |
| ≤ 0 | `Morita` |
| Powyżej 0 do 0.05 włącznie | `Strong` |
| Powyżej 0.05 do 0.20 włącznie | `Moderate` |
| Powyżej 0.20 do 0.50 włącznie | `Weak` |
| Powyżej 0.50 | `Untranslatable` |

---

## Domknięcie kongruencyjne (`congruence_closure.vr`) {#congruence-closure-congruenceclosure-vr}

Mechanizm domknięcia kongruencyjnego oparty na strukturze union-find dla fragmentu równościowego
importowanych teorii. Używany przez ścieżkę odtwarzania SMT, gdy
zaufana baza musi rozpoznać równości strukturalne podniesione
z obiektu dowodu zewnętrznego narzędzia dowodzenia. Implementacja stanowi
standardowy E-graf w stylu Nelsona-Oppena wraz z reprezentantami
klas ilorazowych.

---

## Status {#status}

| Plik | Status | Uwagi |
|---|---|---|
| `core.vr` | **undocumented** | pełne load / translate / check_coherence / audit — brak zestawu testów zgodności w `core-tests/` |
| `protocol.vr` | **undocumented** | sześć metod JSON-RPC (`theory/list`, `theory/load`, `theory/audit`, `claim/translate`, `theory/coherence`, `meta/audit`) — brak zestawu testów zgodności w `core-tests/` |
| `congruence_closure.vr` | **undocumented** | union-find + reguła kongruencji + nasycenie — brak zestawu testów zgodności w `core-tests/` |
| `coord.vr` | **unverified** | pełny rejestr + mechanizm rozwiązywania współrzędnych porządkowych — [core-tests/theory_interop/coord](https://github.com/verum-lang/verum/tree/main/core-tests/theory_interop/coord) |
| `bridges/` | **complete** / mieszany | [core-tests/theory_interop/bridges](https://github.com/verum-lang/verum/tree/main/core-tests/theory_interop/bridges) pokrywa `MORITA_PAIR_OC_DC`, `MORITA_PAIR_OWL2_HTT` oraz `registered_morita_pairs()`; `htt_to_owl2` pokrywa rozstrzygalny fragment DL bez ∞-grupoidów |

## Zobacz także {#see-also}

- **[math → infinity_topos](/pl/docs/stdlib/math)** — bazowe
  konstrukcje ∞-toposu.
- **[math → kan_extension](/pl/docs/stdlib/math)** — zachowujące twierdzenia
  tłumaczenie funktorialne.
- **[proof](/pl/docs/stdlib/proof)** — certyfikaty dowodowe dla przetłumaczonych
  twierdzeń.
- **[Weryfikacja → dowody](/pl/docs/verification/proofs)** — jak
  twierdzenia przetłumaczone przez interop stają się deklaracjami `theorem` w języku Verum.
- **[Weryfikacja → współrzędna MSFS](/pl/docs/verification/msfs-coord)** —
  operacyjny mechanizm spójności współrzędnych.
- **[Weryfikacja → OWL 2](/pl/docs/verification/owl2)** — strona OWL 2
  mostu `owl2_to_htt`.
- **[Weryfikacja → actic-dual](/pl/docs/verification/actic-dual)** —
  dualność AC/OC realizowana przez `oc_dc_bridge`.
