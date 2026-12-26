---
sidebar_position: 2
title: "CVE — trzy osie (C / V / E)"
description: "Konstruktywność / Weryfikowalność / Wykonalność: trzy niezależne wymiary, których kombinacje tworzą siedmiosymbolową taksonomię CVE."
slug: "/pl/docs/architecture-types/cve/three-axes"
locale: "pl"
canonicalId: "architecture-types/cve/three-axes"
canonicalSha256: "511a058c73c26184"
---

# CVE — trzy osie (C / V / E) {#cve-three-axes-c-v-e}

## Samozastosowanie CVE w dokumencie {#document-cve-declarations}

```verum
ShapeDeclarations {
    purpose: Maybe.Some(Purpose {
        role: "axis-by-axis specification of C, V, E with independence demonstration",
        k_min: CveThresholdK.FullWitness,
        v_min: CveThresholdV.NamedCertification,
        e_min: CveThresholdE.StructurallyReady,
    }),
    substrate: Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
    anchoring: Maybe.Some(FormalAnchoring.CurryHowardLawvere),
    e_sense:   Maybe.Some(ExecutabilitySense.StructuralReadiness),
    self_reference: Maybe.None,
}
```

`Lifecycle`: `[D]` Definicja (definiuje trzy osie; nie jest
twierdzeniem do udowodnienia). Wykazanie niezależności w §4 to `[T]`
Twierdzenie (istnieje świadek dla każdej komórki tablicy prawdy).

Rama Konstruktywność / Weryfikowalność / Wykonalność utrzymuje się
lub upada w zależności od **niezależności** swoich trzech osi. Gdyby
którąkolwiek z osi dało się wyprowadzić z innej, cała rama
zwinęłaby się do dwuwymiarowej siatki; siedem kanonicznych statusów
odpowiednio zwinęłoby się do czterech. Niezależność nie jest więc
kwestią estetyki — jest własnością strukturalną, która czyni ramę
konstrukcyjnie nośną.

Niniejsza strona precyzyjnie dokumentuje każdą oś, podaje przykłady
w całym zakresie obecna/częściowa/nieobecna oraz wykazuje
niezależność przez wskazanie artefaktów w każdej sensownej
kombinacji.

## 1. Oś 1 — Konstruktywność (C) {#1-axis-1-constructive-c}

Twierdzenie jest **konstruktywne**, gdy istnieje procedura
wytwarzająca świadka — wartość, term dowodowy, obiekt obliczeniowy —
którym język potrafi manipulować jako bytem pierwszoklasowym.

### 1.1 Zakres konstruktywności {#1-1-range-of-constructiveness}

| Tryb | Znaczenie | Powierzchnia Verum |
|------|-----------|--------------------|
| **Obecna** | Konstruktor zrealizowany; świadek obliczalny. | `fn id<T>(x: T) -> T { x }` — polimorficzna identyczność jest konstruktorem. |
| **Częściowa** | Konstruktor sformułowany; typ świadka istnieje, lecz nie wskazano żadnego elementu zamieszkującego. | `type Halts is (Program);` (brak konstruktora) |
| **Nieobecna** | Brak konstruktora, nawet częściowego; twierdzenie jest czysto opisowe. | „Ten problem jest trudny.” |

### 1.2 Dlaczego konstruktywność ma znaczenie {#1-2-why-constructiveness-matters}

Twierdzenie udowodnione klasycznie nie wprost bez wskazania
świadka jest *prawdziwe*, ale *niekonstruktywne*. W kontekście
weryfikacji to rozróżnienie ma realne konsekwencje:

- Konstruktywny dowód `∃ x. P(x)` pozwala programowi *użyć*
  świadka — wyekstrahować go, dostarczyć, uruchomić.
- Niekonstruktywny dowód informuje program, że świadek istnieje,
  lecz nie daje żadnego sposobu na jego uzyskanie.

Projekt potoku `verum extract` + ekstrakcji programów w Verum opiera się na
konstruktywności (`verum extract` emituje obecnie szkielety źródłowe dla
poszczególnych celów — `.vr`, `.ml`, `.lean`, `.v` — na podstawie atrybutów
`@extract` / `@extract_witness` / `@extract_contract`, zamiast wykonywać pełną
ekstrakcję elaboryzowanych termów dowodowych). `[T]` Twierdzenie o treści
dowodowej wyłącznie klasycznej pozostaje metateoretyczne zamiast redukować się
do uruchamialnego kodu.

### 1.3 Konstruktywność a istotność dowodu {#1-3-constructiveness-vs-proof-relevance}

Konstruktywność *nie* jest tym samym, co dyscyplina istotności
dowodu (proof relevance) z zasady zdania-jako-typy. Dowód istotny
zdaniowo może nadal być klasyczny (używając LEM wewnętrznie);
dowód konstruktywny może być nieistotny zdaniowo (zbudowany w `Prop`
zamiast `Set`/`Type`).

Verum utrzymuje oba rozróżnienia niezależnie:

- Konstruktywność żyje na osi C.
- Istotność dowodu żyje w dyscyplinie poziomów uniwersów (`Type`
  kontra `Prop`).

Obie osie oddziałują na siebie w czasie ekstrakcji: dowody
konstruktywne + istotne ekstrahują się czysto; dowody
niekonstruktywne + nieistotne nie ekstrahują się wcale. Pełną
macierz ekstrakcji zob. w
[weryfikacja → ekstrakcja programów](../../verification/program-extraction.md).

## 2. Oś 2 — Weryfikowalność (V) {#2-axis-2-verifiable-v}

Twierdzenie jest **weryfikowalne**, gdy istnieje efektywna
procedura — kontroler typów, jądro, odtwarzanie certyfikatu dowodu,
procedura decyzyjna — która dla danego kandydata na świadka
rozstrzyga, czy spełnia on to twierdzenie.

### 2.1 Zakres weryfikowalności {#2-1-range-of-verifiability}

| Tryb | Znaczenie | Powierzchnia Verum |
|------|-----------|--------------------|
| **Obecna** | Sprawdzenie algorytmiczne, czas ograniczony. | `Int { self > 0 }` — silnik automatycznej weryfikacji rozstrzyga instancje. |
| **Warunkowa** | Efektywna jedynie przy wyszczególnionych założeniach. | „Zatrzymywanie dla danych wejściowych powodujących zatrzymanie” — sprawdzenie warunkowe. |
| **Zewnętrzna** | Sprawdzenie delegowane do zaufanej bazy zewnętrznej. | `[P]` Postulat cytujący opublikowane twierdzenie. |
| **Nieobecna** | Brak sprawdzenia, nawet częściowego. | Twierdzenie głoszone bez procedury. |

### 2.2 Weryfikowalność jest substratem audytu {#2-2-verifiability-is-the-audit-substrate}

Weryfikowalność ma znaczenie, ponieważ *audyt* twierdzenia zależy
od ponownego uruchomienia weryfikatora. Twierdzenie konstruktywne,
ale nieweryfikowalne, jest *użyteczne* (świadek istnieje), lecz
*nieaudytowalne* — żadna strona trzecia nie może go potwierdzić bez
ponownego wyprowadzenia świadka.

Dlatego status `[T]` Twierdzenie w Verum wymaga zarówno C, jak i V:
twierdzenie musi być konstruktywnie dowodliwe *oraz* dowód musi
nadawać się do ponownego sprawdzenia przez procedurę — zazwyczaj
przez zaufane jądro odtwarzające certyfikat dowodu.

### 2.3 Hierarchia weryfikatorów {#2-3-the-verifier-hierarchy}

Drabina `VerifyStrategy` w `core.architecture.types` w Verum
(dziewięć ściśle uporządkowanych strategii; pełną drabinę gramatyki
`@verify(...)` zob. w
[weryfikacja → stopniowa weryfikacja](../../verification/gradual-verification.md))
stanowi dokładnie hierarchię V:

- `runtime` — weryfikowalnością jest „asercja wykonuje się w
  czasie wykonania”; najsłabsze V.
- `static` — sprawdzenia na poziomie przepływu danych; wyłącznie
  na poziomie typów.
- `fast` — ograniczone uwolnienie automatyczne.
- `formal` — pełne uwolnienie automatyczne; typowe V dla
  dostarczanego kodu.
- `proof` — dowód taktyczny sprawdzany przez jądro.
- `thorough` / `reliable` / `certified` / `synthesize` — coraz
  silniejsze V (gdzie `certified` dodaje materializację certyfikatu
  i ponowne sprawdzenie przez jądro).

*Najsilniejszym V* twierdzenia jest najsilniejsza strategia, która je
dopuszcza. Verum raportuje najsilniejszą strategię zarejestrowaną
dla każdego artefaktu — twierdzenie dopuszczające `formal` jest tak
właśnie rejestrowane, a nie po cichu degradowane do `runtime`.

## 3. Oś 3 — Wykonalność (E) {#3-axis-3-executable-e}

Twierdzenie jest **wykonalne**, gdy konstruktor redukuje się do
uruchamialnego kodu maszynowego — kodu bajtowego, natywnego,
jądra GPU — bez utraty własności, którą głosi twierdzenie.

### 3.0 Trzy znaczenia wykonalności {#three-senses}

Termin „wykonalne” w codziennym użyciu niesie kilka operacyjnie
odmiennych znaczeń. Ich mieszanie jest typowym źródłem niejasnych
osądów maskujących rzeczywisty stan artefaktu. Oś CVE-E opiera się
na **jednym** z tych znaczeń i musi odróżniać je od sąsiednich.
Wyliczenie `ExecutabilitySense` w Verum
(`core.architecture.types.ExecutabilitySense`) udostępnia
wszystkie trzy; przypięcie poprawności
`executability_sense_canonical_unique`
(`core/architecture/types.vr`) wymusza, aby dokładnie jedno z nich
(`StructuralReadiness`) kotwiczyło CVE-E.

| Znaczenie | Sens operacyjny | Kanoniczne dla CVE-E? |
|-----------|-----------------|-----------------------|
| **`StructuralReadiness`** | Artefakt dopuszcza roboczą reprezentację dającą się wdrożyć w dowolnym środowisku zadeklarowanej klasy. Gotowość jako **własność artefaktu**, a nie fakt bieżącego wykonania. | Tak — TO JEST treść osi E. |
| **`CurrentExecution`** | Artefakt w tym momencie działa na produkcji: program wykonuje się na produkcji, ustawa jest stosowana w sądzie, model obsługuje żądania. | Silniejsze; charakteryzuje pełną dojrzałość L0 (`[T]` Twierdzenie w sensie [siedmiu symboli](./seven-symbols.md)), ale NIE jest osią E. |
| **`PostFactumChronicle`** | Zgromadzona historia przeszłych wykonań: dzienniki wykonania, ślad historyczny artefaktu. | Materiał do kroniki antykruchości (zob. [przegląd §1.2 erozje](./overview.md#three-erosions) i [kronika rewizji architektonicznych](./architectural-revisions.md)), NIE oś E. |

**Typowe pomieszania.** *„Artefakt jest wykonalny, bo kiedyś się
wykonał”* (trzecie znaczenie uzurpuje pierwsze); *„artefakt jest
wykonalny, bo właśnie teraz działa”* (drugie uzurpuje pierwsze, mimo
że bieżące działanie nie musi oznaczać gotowości strukturalnej do
świeżego wdrożenia); *„artefakt jest wykonalny, bo w zasadzie mógłby
się wykonać”* — bez potwierdzenia gotowości strukturalnej — jest
retoryką bez treści.

Audyt CVE osi E zawsze sprawdza **pierwsze** znaczenie: na podstawie
opisu artefaktu da się skonstruować lub wdrożyć roboczą reprezentację
w odpowiednim środowisku bez odwoływania się do zewnętrznych
nieweryfikowalnych zasobów. Tego dotyczy „robocza reprezentacja” w
kanonicznym sformułowaniu.

Ta kanoniczność jest konstrukcyjnie nośna: `[T]` Twierdzenie wymaga
**gotowości strukturalnej**, a nie tego, że „obecnie działa” czy
„działało w przeszłości”. Powoływanie się na przeszłe wykonanie jako
dowód E jest typowym punktem wejścia kolizji rejestrów
[`AP-037 BoundlessAudit`](../anti-patterns/articulation.md#ap-037) —
audytu, który odczytuje „wykonalne”, gdy artefakt nie nadaje się do
ponownego wdrożenia.

Funkcja pomocnicza Verum `executability_sense_is_canonical_e`
(odzwierciedlająca metodę jądra
`verum_kernel::arch::ExecutabilitySense::is_canonical_e`) potwierdza, że spośród
trzech konstruktorów jedynie `StructuralReadiness` jest kanoniczne
dla E:

| Konstruktor              | `is_canonical_e()` |
|--------------------------|:-----------------:|
| `StructuralReadiness`    | `true`            |
| `CurrentExecution`       | `false`           |
| `PostFactumChronicle`    | `false`           |

```verum
// Po stronie Verum — zadeklaruj sens jawnie, gdy ma to znaczenie
@arch_module(
    lifecycle: Lifecycle.Theorem("v1.0"),
    cve_closure_C: "my_app.cog.build",
    cve_closure_V_strategy: VerifyStrategy.Formal,
    cve_closure_E: "verum build",
    declarations: ShapeDeclarations {
        e_sense: Maybe.Some(ExecutabilitySense.StructuralReadiness),
    },
)
module my_app.cog;
```

### 3.1 Zakres wykonalności {#3-1-range-of-executability}

| Tryb | Znaczenie | Powierzchnia Verum |
|------|-----------|--------------------|
| **Obecna** | Konstruktor ekstrahuje się do uruchamialnego artefaktu działającego z natywną prędkością (poprzeczka parytetu). | Funkcja `@verify(formal)` z `@extract(verum)`. |
| **Trywialna** | Wykonalność nie jest przedmiotem rozstrzygnięcia; twierdzenie jest definicją lub granicą. | Deklaracja `type X is …;`. |
| **Nieobecna** | Konstruktor istnieje w metateorii, ale nie redukuje się do uruchamialnego kodu. | Wiele twierdzeń matematyki klasycznej, których dowody używają AC. |

### 3.2 Wykonalność osadza weryfikację w produkcji {#3-2-executability-lands-verification}

Wykonalność jest tym, co sprawia, że weryfikacja *trafia na
produkcję*. Certyfikat dowodu, który nie redukuje się do
wykonalnego kodu, pozostaje na zawsze w korpusie dowodów, lecz nigdy
nie wpływa na działający program. Verum zdecydowanie preferuje
dowody dodatnie w C, V i E, ponieważ to właśnie one trafiają do
wdrożeń.

Dlatego też [potok ekstrakcji
programów](../../verification/program-extraction.md) w Verum jest
podsystemem pierwszoklasowym, a nie funkcją poboczną: ekstrakcja
ma za zadanie uczynić oś E operacyjną (przy czym `verum extract`
emituje obecnie szkielety źródłowe `.vr`, `.ml`, `.lean` oraz `.v`
dla poszczególnych celów na podstawie atrybutów `@extract`, podczas
gdy pełne obniżanie elaboryzowanych termów dowodowych pozostaje osobne).

### 3.3 Wykonalność a wydajność {#3-3-executability-vs-efficiency}

Wykonalność jest binarna (czy program się wykonuje? tak/nie).
Wydajność jest ortogonalna — wolny program nadal jest E-dodatni.
Verum śledzi wydajność jako osobne zagadnienie poprzez bramki
[weryfikacja → wydajność](../../verification/performance.md).

## 4. Wykazanie niezależności {#4-demonstrating-the-independence}

Niezależność trzech osi można wykazać, prezentując artefakty w
każdej interesującej kombinacji.

| C | V | E | Glif | Przykład ze świata rzeczywistego |
|---|---|---|---|---|
| obecna | obecna | obecna | `[T]` Twierdzenie | Funkcja `@verify(certified)` z ekstrakcją. |
| obecna | trywialna | obecna | `[D]` Definicja | `type DatabaseUrl is Text { … };`. |
| war. | war. | war. | `[C]` Warunkowe | Wynik jądra zachodzący wyłącznie na hostach POSIX. |
| obecna | zewnętrzna | obecna | `[P]` Postulat | Dolne ograniczenie Joux 2009, cytowane, lecz nieuwewnętrznione. |
| częściowa | nieobecna | nieobecna | `[H]` Hipoteza | Nieudowodniony pomysł projektowy z atrybutem `@plan(...)`. |
| nieobecna | nieobecna | nieobecna | `[I]` Interpretacja | Czysto prozatorski szkic czekający na realizację. |
| obecna | obecna | nieobecna | (rzadka) | Dowód „na kartce” udostępniony w korpusie bez ekstrakcji. |
| nieobecna | obecna | obecna | (rzadka) | Obliczalne sprawdzenie bez świadka — np. asercja w czasie wykonania. |
| obecna | nieobecna | obecna | (rzadka) | Kod, który działa, ale nie ma specyfikacji — typowe „TODO: prove later”. |

Wiersze oznaczone jako „(rzadka)” są rzeczywiste, ale nietypowe.
Siedem kanonicznych glifów pokrywa *typowe* kombinacje produktywne;
kombinacje rzadkie istnieją w praktyce, lecz w czasie życia projektu
zwykle migrują do jednego z kanonicznych siedmiu.

Prosty test niezależności: *wskaż dwa artefakty, które zgadzają się
na dwóch osiach, a różnią się na trzeciej.* Wszystkie trzy osie to
dopuszczają, więc wszystkie trzy są niezależne.

## 5. Odsyłacze krzyżowe {#5-cross-references}

Każdy odsyłacz krzyżowy niesie zapisany kursywą **znacznik relacji**:
*rama* (kanoniczne sformułowanie, które niniejsza strona
specjalizuje),
*specjalizacja* (bardziej szczegółowy przypadek treści tej strony),
*uściślenie* (dodaje szczegóły bez zmiany zakresu),
*instancjonowanie* (konkretne zastosowanie treści tej strony),
*operacjonalizacja* (mechanizuje treść tej strony) lub
*przypięcie* (międzystronny test niezmiennika).

- *rama:* [Przegląd CVE](./overview.md) — uniwersalne prawo
  architektoniczne CVE, w tym
  [ujawnienie substratu poznawczego](./overview.md#substrate-disclosure)
  oraz [granica zakotwiczenia formalnego](./overview.md#anchoring-disclosure).
- *specjalizacja:* [Siedem konfiguracji](./seven-configurations.md)
  — tablica prawdy nad C/V/E dająca siedem komórek produktywnych.
- *specjalizacja:* [Siedem kanonicznych symboli](./seven-symbols.md)
  — taksonomia glifów z osi C/V/E.
- *uściślenie:* [Siedem warstw](./seven-layers.md) — warstwowe
  zastosowanie tych samych trzech osi.
- *uściślenie:* [Higiena artykulacji](./articulation-hygiene.md)
  — samozastosowanie CVE-L6 + antywzorce pasma CVE-AH.
- *rama:* [Kronika rewizji architektonicznych](./architectural-revisions.md)
  — kronika L4 regulująca ewolucję samych osi.
- *operacjonalizacja:* [Prymityw Lifecycle](../primitives/lifecycle.md)
  — prymityw ATS-V niosący siedem glifów.
- *operacjonalizacja:* [Protokół audytu](../audit-protocol.md)
  — zakończenie poprzez zadeklarowany `Purpose`
  (zob. [przegląd §4.3](./overview.md#purpose-disclosure)).
