---
sidebar_position: 3
title: "CVE — siedem konfiguracji"
description: "Tablica prawdy nad osiami C/V/E, która generuje dokładnie siedem kanonicznych symboli CVE. Dlaczego żadne inne komórki nie odwzorowują się na stabilne statusy."
slug: "/pl/docs/architecture-types/cve/seven-configurations"
locale: "pl"
canonicalId: "architecture-types/cve/seven-configurations"
canonicalSha256: "d031fc76c6d717e2"
---

# CVE — siedem konfiguracji {#cve-seven-configurations}

## Samozastosowanie CVE w dokumencie {#document-cve-declarations}

```verum
ShapeDeclarations {
    purpose: Maybe.Some(Purpose {
        role: "C/V/E truth-table specification + deciding rule + universal-removal predicate",
        k_min: CveThresholdK.FullWitness,
        v_min: CveThresholdV.NamedCertification,
        e_min: CveThresholdE.StructurallyReady,
    }),
    substrate:      Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
    anchoring:      Maybe.Some(FormalAnchoring.CurryHowardLawvere),
    e_sense:        Maybe.Some(ExecutabilitySense.StructuralReadiness),
    self_reference: Maybe.None,
}
```

`Lifecycle`: `[T]` Twierdzenie o domknięciu siedmiokomórkowym —
27-komórkowa przestrzeń konfiguracji $\mathcal{M}^3$, gdzie
$\mathcal{M} = \{\checkmark, \blacklozenge, \times\}$, zwija się
pod odwzorowaniem migracji do konfiguracji produktywnych z §1
(sześć produktywnych glifów oraz metastan `[✗]` Wycofane poza
$\mathcal{M}^3$). Świadek konstruktywny: §9 poniżej wylicza wszystkie
27 komórek wraz z ich jawnymi celami migracji. Weryfikator:
test zgodności międzystronnej (cross-side pin)
`pin_seven_configurations_closure_exhaustive` w
`crates/verum_kernel/tests/k_arch_v_alignment.rs` ponownie wykonuje
analizę przypadków w czasie testów. Wykonalność: funkcja świadka
`seven_configurations_closure_witness(c, v, e)` w
`core/architecture/types.vr` (odzwierciedlona w
`crates/verum_kernel/src/arch.rs`) zwraca kanoniczny glif
produktywny dla dowolnej komórki wejściowej.

Każda z trzech osi C / V / E przyjmuje trzy wartości (obecna /
częściowa-lub-warunkowa / nieobecna), tworząc przestrzeń 27 komórek.
Spośród tych 27 komórek w praktyce jedynie **siedem jest produktywnych** —
pozostałe są albo niespójne (weryfikowalne twierdzenie bez
konstruktora jest zdegenerowane), albo niestabilne (wykonalne
twierdzenie niemające konstruktora jest operacyjnie zaślepką).

Siedem komórek produktywnych to siedem kanonicznych konfiguracji
CVE. Niniejsza strona przedstawia semantykę tablicy prawdy,
wyjaśnia, dlaczego komórki nieproduktywne są odfiltrowywane, oraz
podaje opracowany przykład dla każdej komórki produktywnej.

## 1. Siedem konfiguracji produktywnych {#1-the-seven-productive-configurations}

| # | C | V | E | Glif | Status |
|---|---|---|---|---|---|
| 1 | obecna | obecna | obecna | `[T]` | Twierdzenie |
| 2 | obecna | trywialna | obecna | `[D]` | Definicja |
| 3 | warunkowa | warunkowa | warunkowa | `[C]` | Warunkowe |
| 4 | obecna | zewnętrzna | obecna | `[P]` | Postulat |
| 5 | częściowa | nieobecna | nieobecna | `[H]` | Hipoteza |
| 6 | nieobecna | nieobecna | nieobecna | `[I]` | Interpretacja |
| 7 | nd. | nd. | nd. | `[✗]` | Wycofane |

Każda komórka produktywna odpowiada na odrębne *pytanie inżynierskie*.

## 2. Komórka 1 — C∧V∧E = `[T]` Twierdzenie {#2-cell-1-c-v-e-t-theorem}

**Pytanie:** *czy ten artefakt jest konstrukcyjnie nośny?*

`[T]` Twierdzenie to najsilniejszy możliwy status. Wszystkie trzy
osie są dodatnie: istnieje konstruktor, istnieje sprawdzenie, a
artefakt redukuje się do wykonywalnego kodu. Artefakty klasy
Twierdzenie mogą być cytowane z dowolnego kontekstu i mogą być
ekstrahowane do dowolnego celu.

**Opracowany przykład:** opatrzona atrybutem `@verify(certified)`
implementacja odwracania listy `List<T>` w miejscu lub funkcyjnie
(taka jak `List.reverse` w parze z kontraktami `ensures` dowodzącymi
zachowania długości i odwrócenia kolejności elementów), która
kompiluje się do uruchamialnego pliku binarnego AOT spełniającego
obie własności.

## 3. Komórka 2 — C∧trivial(V)∧E = `[D]` Definicja {#3-cell-2-c-trivial-v-e-d-definition}

**Pytanie:** *czy jest to granica, czy twierdzenie?*

`[D]` Definicja ustanawia granicę przez dekret. Nie ma tu
twierdzenia do udowodnienia (oś V jest *trywialna* — artefakt jest
własnym sprawdzeniem). Konstruktor jest obecny (sama definicja).
Oś E jest obecna w sensie trywialnym (definicje redukują się
do samych siebie).

**Opracowany przykład:** `type Probability is Float { 0.0 <= self &&
self <= 1.0 };`. Typ uściślający ustanawia granicę; na tej warstwie
nie jest stawiane żadne twierdzenie.

Komórka „trywialna” na osi V jest tym, co odróżnia definicje od
twierdzeń. Weryfikatorem definicji jest „definicja odpowiada swojemu
zadeklarowanemu kształtowi” — tautologia. Weryfikatorem twierdzenia
jest nietrywialna procedura decyzyjna.

## 4. Komórka 3 — cond(C)∧cond(V)∧cond(E) = `[C]` Warunkowe {#4-cell-3-cond-c-cond-v-cond-e-c-conditional}

**Pytanie:** *przy jakich założeniach artefakt zachodzi?*

`[C]` Warunkowe ma klasę `[T]` *względem wyszczególnionych założeń*.
Poza tymi założeniami artefakt jest nieokreślony. Wewnątrz nich
czyta się go jak `[T]` Twierdzenie.

**Opracowany przykład:** `fn realpath(path: &Text) -> Result<Text,
Error>` jest artefaktem klasy Twierdzenie *pod warunkiem*, że
system gospodarza spełnia semantykę POSIX `realpath(3)`. Poza
POSIX-em artefakt jest nieokreślony.

Kronika audytu rejestruje warunki dosłownie, dzięki czemu audytor
weryfikujący je zewnętrznie może podnieść werdykt modułu `cog` z
`[C]` do `[T]` dla konkretnego zakresu tego audytu.

## 5. Komórka 4 — C∧external(V)∧E = `[P]` Postulat {#5-cell-4-c-external-v-e-p-postulate}

**Pytanie:** *czy jest to udowodnione wewnętrznie, czy cytowane zewnętrznie?*

`[P]` Postulat ma dodatnie osie C i E (konstruktor istnieje, artefakt
działa), ale oś V jest *zewnętrzna* — weryfikacja jest delegowana
do zaufanej bazy zewnętrznej poprzez cytowanie.

**Opracowany przykład:** reguła zaufanego jądra `K-Universe-Ascent`
jest `[P]` Postulatem cytowanym pod `@framework(verum_internal_meta,
"K-Universe-Ascent")`. Weryfikacja jest *zewnętrzna* w tym sensie, że
poprawność reguły jest przyjmowana z metateorii zamiast być
ponownie wyprowadzana wewnętrznie.

Rozróżnienie zewnętrznej i wewnętrznej osi V jest realne. Twierdzenie
zweryfikowane *wewnętrznie* przez odtwarzanie certyfikatu dowodu
to `[T]`; twierdzenie zweryfikowane *zewnętrznie* przez cytowanie
to `[P]`. Oba są traktowane odmiennie w kronice audytu.

## 6. Komórka 5 — partial(C)∧absent(V)∧absent(E) = `[H]` Hipoteza {#6-cell-5-partial-c-absent-v-absent-e-h-hypothesis}

**Pytanie:** *czy jest to spekulacja, szkic czy produkcja?*

`[H]` Hipoteza ma jedynie *częściową* oś C — artefakt jest
*sformułowany*, ale nie zrealizowany. Osie V i E są nieobecne.
Hipoteza jest zaprojektowana tak, aby niosła plan dojrzewania
([`@plan(...)`](../primitives/lifecycle.md#4-6-hypothesis-confidence-confidencelevel-h)),
sprawdzany przez
[`AP-034 HypothesisWithoutMaturationPlan`](../anti-patterns/articulation.md#ap-034).
(W obecnym przebiegu kompilatora `@plan(...)` nie jest jeszcze
parsowane do `DiagnosticContext.has_plan_attribute`, więc `AP-034`
obecnie uruchamia się dla każdego cogu `Lifecycle.Hypothesis`,
niezależnie od dołączonego atrybutu `@plan(...)`.)

**Opracowany przykład:** badawczy `cog` `my_app.experimental.zk_proof`
formułuje przyszłą funkcję dowodów o wiedzy zerowej, lecz nie ma
implementacji, testów ani dowodu. Taki `cog` ma status `[H]`
`Lifecycle.Hypothesis(ConfidenceLevel.High)`, któremu towarzyszy
jego plan dojrzewania (`@plan(target: "v0.5", ...)`).

## 7. Komórka 6 — absent(C)∧absent(V)∧absent(E) = `[I]` Interpretacja {#7-cell-6-absent-c-absent-v-absent-e-i-interpretation}

**Pytanie:** *czy jest to coś więcej niż proza?*

`[I]` Interpretacja ma *wszystkie trzy osie nieobecne*. Jest to
wyłącznie proza opisowa — spisana, ale niezrealizowana,
niezweryfikowana ani niewyekstrahowana.

`[I]` Interpretacje są **wyłącznie przejściowe**. Dojrzałe korpusy
zawierają zero wpisów `[I]`; w trybie `strict: true` lub wewnątrz
dojrzałego korpusu zadeklarowanie modułu `cog` jako `[I]` wyzwala
[`AP-035 InterpretationInMatureCorpus`](../anti-patterns/articulation.md#ap-035).

**Dlaczego ten status w ogóle istnieje:** podczas eksploracji
niektóre artefakty są spisywane, zanim którekolwiek z C/V/E zostanie
zrealizowane. Nazwanie statusu `[I]` zamiast „todo” czy „draft”
wymusza jawne przejście zamiast cichego rozkładu.

## 8. Komórka 7 — n/a = `[✗]` Wycofane {#8-cell-7-n-a-retracted}

**Pytanie:** *co zostało wypróbowane i odrzucone?*

`[✗]` Wycofane nie jest konfiguracją CVE; jest *negacją* przestrzeni
konfiguracji. Artefakt został celowo wycofany — obalony, oznaczony
jako przestarzały lub usunięty z zakresu. Zapis jest zachowywany
w kronice audytu jako *przykład negatywny*.

Cytowanie modułu `cog` o statusie `[✗]` to
[`AP-033 RetractedCitationUse`](../anti-patterns/articulation.md#ap-033).

**Opracowany przykład:** `cog` implementujący przestarzałe szyfrowanie
DES zostaje wycofany z uzasadnieniem „weak primitive — deprecated by
NIST SP 800-131A” oraz zamiennikiem `my_app.crypto.aes256_gcm`.

## 9. Twierdzenie o domknięciu — wyczerpująca analiza przypadków {#closure-theorem}

> **Twierdzenie (domknięcie siedmiokomórkowe CVE).** Niech
> $\mathcal{M} = \{\checkmark, \blacklozenge, \times\}$ oznacza
> tryby na poszczególnych osiach (`CveAxisMode.Positive`, `Partial`,
> `Absent`). Przestrzeń konfiguracji $\mathcal{M}^3$ liczy 27 komórek.
> Każda komórka migruje jednoznacznie pod `seven_configurations_closure_witness`
> do jednego z sześciu produktywnych glifów z §1 (`[T]`, `[D]`, `[C]`,
> `[P]`, `[H]`, `[I]`), podczas gdy siódmy glif `[✗]` Wycofane
> leży poza $\mathcal{M}^3$ jako metastan (celowe wycofanie).

Dowód przebiega przez wyczerpującą analizę przypadków nad $\mathcal{M}^3$.
Tryby przypadków:
- $\checkmark$ (`Positive`) — oś dodatnia (konstruktor obecny,
  weryfikator obecny, wykonalne);
- $\blacklozenge$ (`Partial`) — oś częściowa (świadek sformułowany,
  weryfikacja warunkowa, delegacja zewnętrzna lub trywialność z
  definicji);
- $\times$ (`Absent`) — oś nieobecna.

Odwzorowanie migracji jest operacyjne: każda komórka albo *pokrywa się*
z komórką produktywną, albo *migruje* do niej, gdy artefakt dojrzewa
(zgodnie z [regułą rozstrzygającą §10](#deciding-rule)).

| # | C | V | E | Glif świadka | Uzasadnienie |
|---|---|---|---|---|---|
| 1 | $\checkmark$ | $\checkmark$ | $\checkmark$ | `[T]` Twierdzenie | pełne domknięcie — pokrywa się z komórką 1 z §1 |
| 2 | $\checkmark$ | $\checkmark$ | $\blacklozenge$ | `[C]` Warunkowe | częściowe E podnosi się do E-warunkowości w podanym środowisku |
| 3 | $\checkmark$ | $\checkmark$ | $\times$ | `[C]` Warunkowe | dowód „na kartce”; warunek rejestruje brakujący ekstraktor |
| 4 | $\checkmark$ | $\blacklozenge$ | $\checkmark$ | `[C]` (domyślnie; specjalizuje się do `[D]` lub `[P]` według rodzaju częściowości V) | częściowe V jest klasyfikowane według rodzaju częściowości — zob. podklasyfikację częściowego V poniżej |
| 5 | $\checkmark$ | $\blacklozenge$ | $\blacklozenge$ | `[C]` Warunkowe | zarówno V, jak i E częściowe; koniunkcja czytana jest jako domknięcie warunkowe |
| 6 | $\checkmark$ | $\blacklozenge$ | $\times$ | `[C]` Warunkowe | domknięcie warunkowe rejestrujące stan V-częściowy i E-nieobecny |
| 7 | $\checkmark$ | $\times$ | $\checkmark$ | `[H]` Hipoteza | działający kod bez weryfikacji — zdegradowany do `[H]` z planem dojrzewania do czasu udowodnienia |
| 8 | $\checkmark$ | $\times$ | $\blacklozenge$ | `[H]` Hipoteza | konstruktor obecny, brak V, częściowe E — implementacja spekulatywna bez specyfikacji |
| 9 | $\checkmark$ | $\times$ | $\times$ | `[H]` Hipoteza | konstruktor bez V ani E — samo sformułowanie, które się kompiluje |
| 10 | $\blacklozenge$ | $\checkmark$ | $\checkmark$ | `[C]` Warunkowe | częściowe C czytane jest jako konstrukcja warunkowa (typowany schemat lub ograniczona implementacja referencyjna) |
| 11 | $\blacklozenge$ | $\checkmark$ | $\blacklozenge$ | `[C]` Warunkowe | częściowe C i E przy obecnym V — domknięcie warunkowe |
| 12 | $\blacklozenge$ | $\checkmark$ | $\times$ | `[C]` Warunkowe | częściowe C, obecne V, nieobecne E — dowód bez wykonania |
| 13 | $\blacklozenge$ | $\blacklozenge$ | $\checkmark$ | `[C]` Warunkowe | częściowe C i V, obecne E — działający prototyp przy założeniach |
| 14 | $\blacklozenge$ | $\blacklozenge$ | $\blacklozenge$ | `[C]` Warunkowe | wszystko częściowe — pokrywa się z komórką 3 z §1 |
| 15 | $\blacklozenge$ | $\blacklozenge$ | $\times$ | `[H]` Hipoteza | częściowe C+V, brak E — zakład wymagający planu dojrzewania |
| 16 | $\blacklozenge$ | $\times$ | $\checkmark$ | `[H]` Hipoteza | częściowe C, brak V, obecne E — działający prototyp bez specyfikacji, zakład z planem |
| 17 | $\blacklozenge$ | $\times$ | $\blacklozenge$ | `[H]` Hipoteza | częściowe C, brak V, częściowe E — stan hipotezy |
| 18 | $\blacklozenge$ | $\times$ | $\times$ | `[H]` Hipoteza | samo częściowe C — pokrywa się z komórką 5 z §1 |
| 19 | $\times$ | $\checkmark$ | $\checkmark$ | `[I]` Interpretacja *(przejściowa)* | V i E bez C to sprawdzenie w czasie wykonania bez świadka konstruktywnego; należy dodać świadka C lub usunąć |
| 20 | $\times$ | $\checkmark$ | $\blacklozenge$ | `[I]` *(przejściowa)* | jak komórka 19 przy słabszym E — musi dojrzeć lub zostać usunięta |
| 21 | $\times$ | $\checkmark$ | $\times$ | `[I]` *(przejściowa)* | samo V jest operacyjnie puste; przejściowa |
| 22 | $\times$ | $\blacklozenge$ | $\checkmark$ | `[I]` *(przejściowa)* | E bez C to artefakt czarnej skrzynki; musi dojrzeć do `[H]` (z planem C) lub zostać usunięty |
| 23 | $\times$ | $\blacklozenge$ | $\blacklozenge$ | `[I]` *(przejściowa)* | częściowe V i E bez C — wyłącznie opisowa |
| 24 | $\times$ | $\blacklozenge$ | $\times$ | `[I]` *(przejściowa)* | samo częściowe V — opisowa |
| 25 | $\times$ | $\times$ | $\checkmark$ | `[I]` *(przejściowa)* | działający kod bez specyfikacji ani świadka — musi dojrzeć do `[H]` z planem dojrzewania (`@plan(...)`) |
| 26 | $\times$ | $\times$ | $\blacklozenge$ | `[I]` *(przejściowa)* | samo częściowe E — opisowa |
| 27 | $\times$ | $\times$ | $\times$ | `[I]` Interpretacja | pusta komórka — pokrywa się z komórką 6 z §1 |
| $\bot$ | nd. | nd. | nd. | `[✗]` Wycofane | metastan poza $\mathcal{M}^3$: celowe wycofanie; zapis zachowany jako przykład negatywny |

**Podklasyfikacja częściowego V (używana w komórce 4):**

| Tryb częściowego V | Migruje do |
|---|---|
| `trivial` (definicja przez dekret) | `[D]` Definicja (komórka 2 z §1) |
| `external` (delegacja do zaufanego cytowania) | `[P]` Postulat (komórka 4 z §1) |
| `conditional` (przy podanych założeniach) | `[C]` Warunkowe (komórka 3 z §1) |

**Domknięcie (koniec dowodu).** Każdej komórce $\mathcal{M}^3$
przypisano unikalny produktywny cel migracji. Bezpośrednimi
reprezentantami w $\mathcal{M}^3$ są komórki 1 (`[T]`), 4 (`[D]` /
`[P]` / `[C]` zależnie od rodzaju częściowości V), 14 (`[C]`),
18 (`[H]`) oraz 27 (`[I]`); wszystkie pozostałe komórki są
*przejściowe*, a reguła rozstrzygająca (§10) kieruje je albo do
komórki produktywnej (przez Działanie A — uzupełnienie, lub
Działanie B — obniżenie statusu), albo do wycofania/usunięcia
(Działanie C). Razem z metastanem `[✗]` Wycofane, siedem
konfiguracji z §1 stanowi **stabilne atraktory** całej przestrzeni
konfiguracji. ∎

Świadek domknięcia po stronie Verum to
`seven_configurations_closure_witness(c, v, e)` w
`core/architecture/types.vr` (zwracający najogólniejszy glif
produktywny — `[C]` dla częściowego V — dla dowolnej komórki
wejściowej), odzwierciedlony w
`crates/verum_kernel/src/arch.rs::seven_configurations_closure_witness`
i przetestowany testem przypięcia `pin_seven_configurations_closure_exhaustive` w
`crates/verum_kernel/tests/k_arch_v_alignment.rs`.

## 10. Reguła rozstrzygająca — trzy działania {#deciding-rule}

Gdy domknięcie CVE zostaje **naruszone względem zadeklarowanego
celu artefaktu** (zob.
[zakończenie audytu](./overview.md#purpose-disclosure)), audyt
stosuje jedno z trzech działań rozstrzygających. Jeśli
zadeklarowany cel jest spełniony i nie ma względem niego żadnego
defektu, nie stosuje się żadnego działania — artefakt jest
zachowywany bez zmian, a audyt się zamyka
([czwarte rozstrzygnięcie](./overview.md#purpose-disclosure):
zachowanie bez zmian).

### Działanie A — Uzupełnienie brakującego komponentu {#action-a-replenishment-of-the-missing-component}

Jeśli brakujący komponent da się zbudować w rozsądnym czasie,
zostaje on zbudowany.

- **Przykład z matematyki.** *„Istnieje punkt stały operatora
  $\mathcal{T}$”* dla zwężającego $\mathcal{T}$ spełnia oś V
  (twierdzenie Banacha), ale nie oś C (brak jawnego świadka).
  Uzupełnienie: podać procedurę iteracyjną
  $x_{n+1} = \mathcal{T}(x_n)$ i udowodnić zbieżność; punkt
  graniczny jest świadkiem konstruktywnym, a oś E wynika
  automatycznie. Konfiguracja V → CVE⁺.
- **Przykład z inżynierii oprogramowania.** Specyfikacja deklaruje
  API bez implementacji referencyjnej: oś C jest naruszona.
  Uzupełnienie: napisać implementację referencyjną, zweryfikować
  ją zestawem testów. Konfiguracja V → CVE⁺.
- **Przykład z systemu prawnego.** Ustawa deklaruje prawo bez
  procedury realizacji: oś E jest naruszona. Uzupełnienie:
  opracować procedurę stosowania, zatwierdzić aktem wykonawczym.
  Konfiguracja CV → CVE⁺.

### Działanie B — Obniżenie statusu {#action-b-status-downgrade}

Jeśli uzupełnienie nie jest możliwe w rozsądnym czasie, status
artefaktu zostaje obniżony do takiego, który oddaje rzeczywistą
konfigurację. Hipoteza bez dowodu ani kontrprzykładu przechodzi do
statusu `[H]` (lub jego odpowiednika dziedzinowego: pozycji
w backlogu, otwartego pytania naukowego, projektu ustawy w toku).

### Działanie C — Usunięcie {#action-c-deletion}

Jeśli ani uzupełnienie, ani obniżenie statusu nie daje sensownego
rezultatu, artefakt zostaje usunięty. Przypadek kanoniczny:
metafizyczne twierdzenie *„X jest Y”* bez wskazania kategorii, w
której zachodzi utożsamienie, oraz bez formalnego funktora między
pojęciami nie ma żadnej konfiguracji CVE. Usunąć.

### Uniwersalne usuwanie twierdzeń o niejasnym statusie {#universal-removal-of-unclear-status-assertions}

Każdy korpus CVE-L5 deklarujący dojrzały status zagregowany `[T]`
eliminuje twierdzenia **bez określonej konfiguracji CVE-L0**.
Mechanizm specjalizuje się według dziedziny: w teorii
matematycznej twierdzenia CVE-L0 o statusie `[I]` są usuwane przed
wydaniem kanonicznym; w inżynierii oprogramowania komentarze
*„TODO: figure out”* są czyszczone przed wydaniem; w systemach
prawnych normy pozbawione określonej procedury stosowania są
usuwane przy kodyfikacji; w standardach niejasne sformułowania są
usuwane przy finalizacji. Predykatem dojrzałości CVE-L5 jest:
**każdy artefakt CVE-L0 w korpusie ma ściśle określoną konfigurację
CVE, ustaloną jawnym statusem z
[taksonomii siedmiosymbolowej](./seven-symbols.md)**.

### Reguła rozstrzygająca w postaci tabelarycznej {#solving-rule-in-tabular-form}

Zgodnie z [protokołem audytu](../audit-protocol.md#purpose-termination)
(gdzie `C` odpowiada `CveThresholdK` w typach progów po stronie
Verum/jądra):

| Konfiguracja odpowiedzi C / V / E | Działanie |
|---|---|
| Wszystkie trzy „tak” | CVE-domknięte, status dojrzały, zachować |
| Dwa „tak” + jedno „nie” lub „częściowe” | Działanie A (uzupełnić) lub Działanie B (obniżyć status) |
| Jedno „tak” + dwa „nie” lub „częściowe” | Działanie B (obniżyć do hipotezy) lub Działanie C (usunąć) |
| Wszystkie trzy „nie” | Działanie C (usunąć) |

Reguła rozstrzygająca jest jednolita między dziedzinami; zmieniają
się wyłącznie kryteria „tak” / „częściowe” / „nie” dla każdej osi
w danej dziedzinie.

## 11. Tablica prawdy jest *zamknięta* {#11-the-truth-table-is-closed}

Dodanie nowej konfiguracji produktywnej wymagałoby albo nowej
kombinacji trybów C/V/E, albo nowego trybu na jednej z osi (poza
obecna / częściowa / warunkowa / zewnętrzna / nieobecna).
Ograniczeniem projektowym Verum jest to, że siedem konfiguracji
jest *zamkniętych*: żaden nowy wariant nie jest dopuszczany bez
odpowiadającego rozszerzenia trybów C/V/E.

To domknięcie jest *C-dodatniością ramy na warstwie L6* — rama
CVE, zapytana o samą siebie, odpowiada: „siedem kanonicznych
konfiguracji to dokładnie produktywne komórki tablicy prawdy”.
Nowa konfiguracja sfalsyfikowałaby tę odpowiedź.

## 12. Odsyłacze krzyżowe {#12-cross-references}

Znaczniki relacji zgodnie z konwencją wprowadzoną w
[three-axes §5](./three-axes.md#5-cross-references):

- *rama:* [Przegląd CVE](./overview.md) — uniwersalna rama.
- *rama:* [Trzy osie](./three-axes.md) — wymiary C / V / E, których
  tablicę prawdy wylicza niniejsza strona.
- *specjalizacja:* [Siedem kanonicznych symboli](./seven-symbols.md)
  — odniesienie glifowe dla siedmiu komórek.
- *uściślenie:* [Siedem warstw](./seven-layers.md) — warstwowe
  zastosowanie CVE poprzez te same konfiguracje.
- *uściślenie:* [Higiena artykulacji](./articulation-hygiene.md)
  — dyscyplina zakazów rejestrowych CVE-L6.
- *operacjonalizacja:* [Prymityw Lifecycle](../primitives/lifecycle.md)
  — prymityw ATS-V niosący siedem glifów.
