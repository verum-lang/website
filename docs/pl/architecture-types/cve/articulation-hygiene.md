---
sidebar_position: 6
title: "CVE — higiena artykulacji (L6)"
description: "Dyscyplina chroniąca ramę CVE przed pułapkami antyfilozoficznymi: zakazy rejestrowe, audyt autoaplikacji oraz warstwa L6, na której rama jest sprawdzana względem samej siebie."
slug: "/pl/docs/architecture-types/cve/articulation-hygiene"
locale: "pl"
canonicalId: "architecture-types/cve/articulation-hygiene"
canonicalSha256: "98d532ff264ec4eb"
---

# CVE — higiena artykulacji (L6) {#cve-articulation-hygiene-l6}

## Autoaplikacja CVE dokumentu {#document-cve-declarations}

```verum
ShapeDeclarations {
    purpose: Maybe.Some(Purpose {
        role: "CVE-L6 articulation-hygiene discipline — register prohibitions + self-reference operator",
        k_min: CveThresholdK.FullWitness,
        v_min: CveThresholdV.NamedCertification,
        e_min: CveThresholdE.StructurallyReady,
    }),
    substrate: Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
    anchoring: Maybe.Some(FormalAnchoring.CurryHowardLawvere),
    e_sense:   Maybe.Some(ExecutabilitySense.StructuralReadiness),
    self_reference: Maybe.Some(SelfReferenceWitness {
        operator:       "the CVE-L6 hygiene check applied to this very page",
        fixed_point:    "this page surviving its own three register prohibitions",
        fixpoint_class: fixpoint_class_custom_fixpoint(
            "CVE §6.10 self-application — the framework survives its own articulation hygiene"
        ),
    }),
}
```

`Lifecycle`: `[T]` Twierdzenie o samozachowaniu L6 (rama zastosowana
do samej siebie spełnia trzy zakazy rejestrowe — zob. §4 poniżej).
Pole `self_reference` jest różne od `None`, ponieważ strona
dokumentuje właśnie to sprawdzenie, które poddaje ją audytowi.

Rama CVE jest rekurencyjnie autoaplikatywna: zadaje *sobie samej*
te same trzy pytania, które zadaje każdemu innemu artefaktowi.
Rekurencyjne zastosowanie jest tym, co nadaje ramie status
nośny — rama, która nie potrafi wyartykułować samej siebie we
własnym słowniku, jest z konstrukcji słabsza od artefaktów, które
aspiruje klasyfikować.

**Higiena artykulacji** to dyscyplina chroniąca autoaplikację przed
niewielką, lecz dobrze znaną klasą pułapek filozoficznych. Higiena
działa na warstwie CVE **L6** — warstwie, na której rama jest
sprawdzana względem samej siebie.

Niniejsza strona dokumentuje zakazy rejestrowe, audyt
autoaplikacji oraz sposób, w jaki Verum sygnalizuje naruszenia.

## 1. Dlaczego dyscyplina artykulacji? {#1-why-an-articulation-discipline}

Rama CVE jest metadyscypliną. Stosuje się ją do:

- zwykłego kodu (L0),
- termów dowodowych (L1),
- metod dowodzenia (L2),
- metateorii (L3),
- kształtów architektonicznych (L4),
- raportów z audytu (L5),
- samej ramy (L6).

Na poziomie L6 rama jest stosowana *do* ramy. Taka rekursja
dopuszcza dobrze znane antywzorce zaczerpnięte z filozofii języka:

- **Samoodniesienie bez operatora.** Twierdzenie „to zdanie jest
  konstruktywne” bez określenia, *w jakim rejestrze* to
  twierdzenie funkcjonuje.
- **Kolizja rejestrów.** Mieszanie słownictwa poziomu obiektowego i
  metapoziomu w pojedynczym twierdzeniu.
- **Nieugruntowana uniwersalność.** Twierdzenie „każde zdanie jest
  typowane jako C” bez wskazania warstwy, której ta uniwersalność
  dotyczy.

Te pułapki są subtelne. Nie ujawniają się jako oczywiste błędy
podczas programowania; ujawniają się jako *niespójność logiczna w
kronice audytu*. Higiena artykulacji wyłapuje je, zanim do tego
dojdzie.

## 2. Dyscyplina zakazów rejestrowych {#2-the-register-prohibition-discipline}

Higiena artykulacji Verum wymusza trzy zakazy rejestrowe na
poziomie L6:

### 2.1 Zakaz 1 — brak samoodniesienia bez operatora {#2-1-prohibition-1-no-self-reference-without-operator}

Każde stwierdzenie CVE w kronice audytu MUSI określać warstwę, do
której się odnosi. Stwierdzenie postaci „ten artefakt jest C-V-E”
jest dopuszczalne wyłącznie wtedy, gdy warstwa jest jawna:

- Poprawne: „Na poziomie CVE-L0 `add(2, 3) = 5` jest C-V-E.”
- Poprawne: „Na poziomie CVE-L4 kształt `Shape` cogu `payment.checkout` jest C-V-E.”
- Błędne: „X jest C-V-E.” (która warstwa? obiekt? dowód? rama?)

Mieszanie rejestrów oraz niezgodności obserwatora i rejestru są
wyłapywane na poziomie systemu typów przez
[`AP-006 RegisterMixing`](../anti-patterns/classical.md#ap-006)
oraz
[`AP-036 ObserverImpersonation`](../anti-patterns/articulation.md#ap-036),
natomiast kształty samoodnoszące się bez jawnego świadka operatora
uruchamiają
[`AP-040 SelfReferenceWithoutOperator`](../anti-patterns/articulation.md#ap-040).

### 2.2 Zakaz 2 — brak mieszania poziomu obiektowego z metapoziomem {#2-2-prohibition-2-no-mixing-object-level-and-meta-level}

W obrębie pojedynczego twierdzenia wszystkie terminy muszą
zamieszkiwać tę samą warstwę. Zdanie łączące słownictwo L0 ze
słownictwem L4 jest kolizją rejestrów:

- Poprawne: „Funkcja `f` (L0) ma typ uściślający `Int { self > 0 }`.”
- Poprawne: „Cog `payment.checkout` (L4) ma `Lifecycle` równy `Theorem`.”
- Błędne: „Funkcja `f` ma `Lifecycle` równy `Theorem`.” — `f` należy
  do L0; `Lifecycle` należy do L4. Stwierdzenie jest kolizją
  rejestrów.

### 2.3 Zakaz 3 — brak nieugruntowanej uniwersalności {#2-3-prohibition-3-no-ungrounded-universality}

Kwantyfikatory ogólne (∀, „każdy”, „zawsze”) muszą określać
warstwę, po której przebiegają:

- Poprawne: „Każdy opatrzony adnotacją cog (L4) zawiera `Lifecycle`.”
- Poprawne: „Każda reguła jądra (L1/L2) jest dopuszczalna na etapie BoundedByOneInaccessible wieży refleksyjnej MSFS (L3).”
- Błędne: „Każde twierdzenie jest typowane jako C.” (nad jaką warstwą?
  tylko L0? wszystkimi warstwami?)

Nieugruntowana uniwersalność jest najtrudniejsza do wychwycenia z
całej trójki: nieugruntowane stwierdzenie *może* być prawdziwe na
każdej warstwie, lecz audyt nie potrafi go mechanicznie
zweryfikować, ponieważ zakres kwantyfikacji jest niezdefiniowany.

## 3. Bramka audytu L6 {#3-the-l6-audit-gate}

Są to kryteria przeglądu dla roszczeń audytowych. Obecne polecenie
`verum audit --bundle` nie implementuje uniwersalnego sprawdzenia
autoaplikacji L6 dla wszystkich komunikatów diagnostycznych, cytowań
i pól raportu. Emituje ono diagnostykę wykonania z flagą
`l4_load_bearing: false`; nie wolno przedstawiać tego jako dowodu,
że sprawdzono każdą regułę artykulacji. Zob.
[protokół audytu](../audit-protocol.md).

Ustrukturyzowane predykaty na poziomie typów w paśmie higieny
artykulacji CVE (`AP-033`..`AP-040`) są zaimplementowane w
`crates/verum_kernel/src/arch_anti_pattern.rs`. Podczas fazy ATS-V
kompilatora (`phase_ats_v`) reguły `AP-033`, `AP-035` (poprzez
`strict: true`), `AP-037` i `AP-038` są podpięte bezpośrednio pod
sparsowane kształty `@arch_module`; pola `has_plan_attribute`
(`AP-034`), `in_mature_corpus` (flaga korpusu `AP-035`),
`observer_role_register_mismatches` (`AP-036`) oraz
`self_module_path` (`AP-040`) nie są jeszcze wypełniane przez
`phase_ats_v` (a `parse_foundation` akceptuje wyłącznie sześć
fundamentów CHL, więc `AP-039` jest obecnie weryfikowane przez
programowe konteksty jądra oraz testy jednostkowe i sondy).

## 4. Autoaplikacja — czy rama przetrwa? {#4-self-application-does-the-frame-survive}

Rozstrzygającym testem higieny artykulacji jest to, czy rama CVE po
zastosowaniu do samej siebie *spełnia* trzy zakazy rejestrowe.
Odpowiedź brzmi **tak** — z samej konstrukcji.

Autoaplikacja ramy:

- *„Czy rama CVE jest konstruktywna?”* — Tak, na poziomie CVE-L6.
  Rama jest zrealizowana jako typy Verum i dyspozytory audytu.
- *„Czy rama CVE jest weryfikowalna?”* — Tak, na poziomie CVE-L6.
  Manifest mapowania glifów CVE na reguły jest wyliczalny i
  poddawany audytowi.
- *„Czy rama CVE jest wykonywalna?”* — Tak, na poziomie CVE-L6.
  Każda bramka audytu jest uruchamialnym podpoleceniem.

Każda odpowiedź określa swoją warstwę (CVE-L6). Słownictwo każdej
odpowiedzi pozostaje w obrębie L6. Uniwersalność jest ugruntowana
w konkretnej warstwie.

Rama zatem *przetrwa* własną higienę artykulacji. Jest to
własność, która czyni CVE odpowiednim fundamentem, a nie jedynie
konwencją.

## 5. Dlaczego zakazy są konieczne {#5-why-the-prohibitions-are-necessary}

Naturalny sceptycyzm: *„skoro rama przetrwa przy starannym
stosowaniu, po co jawnie wydobywać te zakazy na powierzchnię?”*

Odpowiedź: zakazy nie chronią *zamierzonego* użycia ramy; chronią
przed jej *niezamierzonym* użyciem. Baza kodu przyjmująca CVE może
generować raporty z audytu, których proza narusza dyscyplinę
higieny. Bez kryteriów przeglądu L6 naruszenia rejestrowe
rozprzestrzeniają się po cichu do kroniki audytu.

Zakazy są zatem *kryteriami jakości dla kroniki audytu* —
analogicznie do tego, jak mechanizm sprawdzania typów jest bramką
jakości dla kodu źródłowego. Oba zapobiegają przedostawaniu się
po cichu błędnych artefaktów na produkcję.

## 6. Typowe wyzwalacze zakazów rejestrowych L6 {#6-common-l6-register-prohibition-triggers}

Kryteria przeglądu L6 najczęściej naruszają trzy wzorce:

**Wyzwalacz 1.** Komunikat diagnostyczny używający słownictwa
poziomu obiektowego do opisu pojęcia architektonicznego:

- Błędne: „Ta *funkcja* ma Lifecycle Theorem.”
- Poprawne: „Ten *cog* ma Lifecycle Theorem.”

**Wyzwalacz 2.** Podsumowanie audytu agregujące dane między
warstwami bez wskazania warstwy:

- Błędne: „Łączna liczba artefaktów konstruktywnych: 1024.”
- Poprawne: „Łączna liczba artefaktów konstruktywnych CVE-L0: 1024.
  Łączna liczba artefaktów konstruktywnych CVE-L4: 64.”

**Wyzwalacz 3.** Cytowanie ramy przenoszące wynik bez
udokumentowania przejścia między warstwami:

- Błędne: „Cytowane na mocy `@framework(joux_2009, "Theorem 4.2")`.”
- Poprawne: „Cytowane na mocy `@framework(joux_2009, "Theorem 4.2 — generic group lower bound")`.”
  (cytowanie określa *jakiego rodzaju* jest to twierdzenie i na
  *jakiej warstwie*)

Każdy z tych wyzwalaczy ma mechaniczne poprawki podczas przeglądu
kroniki oraz pisania komunikatów diagnostycznych.

## 7. Połączenie L6 ↔ CVE-AH {#7-the-l6-cve-ah-connection}

Higiena artykulacji na poziomie L6 łączy się z pasmem higieny
artykulacji CVE poprzez cztery nośne antywzorce:

- [`AP-036 ObserverImpersonation`](../anti-patterns/articulation.md#ap-036)
  — rola obserwatora nie pasuje do rejestru treści twierdzenia.
  Odmienne od [`AP-029 MissedAdjoint`](../anti-patterns/mtac.md#ap-029)
  z MTAC: `AP-029` uruchamia się dla decyzji architektonicznych
  (refaktoryzacja deklarowana bez swojego odwrotnego sprzężenia);
  `AP-036` uruchamia się dla prozy kroniki audytu, gdy rejestr
  obserwatora i treść twierdzenia są ze sobą sprzeczne.
- [`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038)
  — cog `[T]` w trybie ścisłym bez zadeklarowanego
  `CognitiveSubstrate`. Samoujawnienie substratu jest częścią
  higieny L6; zob.
  [przegląd §4.1 ujawnienie substratu](./overview.md#substrate-disclosure).
- [`AP-039 AnchoringOverextension`](../anti-patterns/articulation.md#ap-039)
  — cog `[T]` w ramach fundamentu niebędącego CHL (`CustomFoundation`)
  bez zadeklarowanego `FormalAnchoring`. Prawo architektoniczne
  rozciąga się na inne dziedziny tylko wtedy, gdy równoległe
  zakotwiczenie jest jawnie nazwane; zob.
  [przegląd §4.2 granica zakotwiczenia formalnego](./overview.md#anchoring-disclosure).
- [`AP-040 SelfReferenceWithoutOperator`](../anti-patterns/articulation.md#ap-040)
  — samoodnoszący się wzorzec `Shape` bez zadeklarowanego
  `SelfReferenceWitness`. Operacjonalizuje opisaną poniżej
  [dyscyplinę samoodniesienia](#self-reference-spec) („nigdy
  self-X, zawsze operator + punkt stały”). Zamyka otwarty
  niezmiennik rewizji architektonicznej **R4**.

Łącznie reguły przeglądu kroniki L6 obejmują kolizje rejestrów na
poziomie prozy, natomiast `AP-036`, `AP-038`, `AP-039` oraz
`AP-040` wyłapują kolizje rejestrów na poziomie systemu typów
oraz niepoświadczone konstrukcje samoodnoszące się.

## 8. Samoodniesienie: operator + punkt stały jako dyscyplina na poziomie typów {#self-reference-spec}

> **Deklaracje sekcji.**
> `FormalAnchoring`: `CurryHowardLawvere` — twierdzenia Banacha /
> Tarskiego / Adámka mieszczą się w obrębie zakotwiczenia CHL
> (kategoryjne twierdzenia o punkcie stałym). `Substrate`:
> `AnalyticDecompositional`. `Lifecycle`: `[T]` Twierdzenie prawa
> architektonicznego (zoperacjonalizowane przez
> [`AP-040`](../anti-patterns/articulation.md#ap-040)).

Zasada higieny artykulacji jest specjalizacją domknięcia CVE dla
**konstrukcji samoodnoszących się**, sformułowaną na poziomie
CVE-L4 (prawo architektoniczne) i zoperacjonalizowaną na poziomie
CVE-L0 poprzez
[`AP-040 SelfReferenceWithoutOperator`](../anti-patterns/articulation.md#ap-040):

> **Zasada (CVE-L4).** Dla każdej konstrukcji samoodnoszącej się
> $X$ dopuszczonej na poziomie CVE-L0 tożsamością tej konstrukcji
> nie jest gołe stwierdzenie „$X$ jest $X$”, lecz punkt stały
> $\mathrm{Fix}(\mathcal{T}_X)$ jawnie nazwanego operatora
> $\mathcal{T}_X$ na mocy twierdzenia o punkcie stałym
> cytowanego na poziomie CVE-L4.

Rozkład CVE:

| Oś | Realizacja |
|---|---|
| **C** | operator $\mathcal{T}_X$ jest zadany **konstruktywnie** — jako jawna reguła przekształcenia argumentu |
| **V** | istnienie punktu stałego jest **udowodnione** za pomocą twierdzenia o punkcie stałym: Banacha dla operatorów zwężających, Tarskiego–Knastera dla monotonicznych, Adámka dla funktorów ciągłych na kategoriach kozupełnych |
| **E** | punkt stały jest **obliczany** — iteracje $x_{n+1} = \mathcal{T}_X(x_n)$, $x = \lim x_n$ stanowią program |

Zasada stosuje się w każdej dziedzinie, w której pojawia się
samoodniesienie:

| Dziedzina | Forma self-X | Higiena artykulacji |
|---|---|---|
| Matematyka | „zbiór wszystkich zbiorów niezawierających samych siebie” | operator + punkt stały w kategorii, w której taki punkt istnieje i jest jedyny |
| Inżynieria oprogramowania | kod samomodyfikujący się | bezpieczne typowo środowisko metaprogramowania; najpierw konstrukcja operatora przekształcenia, następnie znalezienie punktu stabilnego |
| System prawny | konstytucja regulująca własną nowelizację | formalna procedura nowelizacji (operator) + punkt stały jako stabilna konstytucja przetrwała kolejne iteracje zmian |
| Architektura AI | samomodyfikujący się proces uczenia | operator metauczenia + punkt stały jako stabilna architektura przetrwała metatrening |
| Struktura organizacyjna | organizacja restrukturyzująca samą siebie | formalna procedura restrukturyzacji (operator) + punkt stały jako stabilna struktura |

Technika higieny artykulacji stanowi **konstruktywne obejście**
rodziny twierdzeń limitacyjnych (no-go theorems: Russella, Gödla,
Tarskiego, Lawvere'a i ich uogólnień). Twierdzenia te pokazują,
że w systemie zupełnym każde sformułowanie typu „self-X” prowadzi
do paradoksu. Higiena daje operacyjny sposób pracy z konstrukcjami
samoodnoszącymi się **bez** popadania w paradoks: zamiast
„self-X” — operator i jego punkt stały w odpowiedniej kategorii.
Ma to zastosowanie nie tylko w matematyce, lecz w każdej
dziedzinie, w której działają analogony tych twierdzeń
limitacyjnych (systemy programistyczne poprzez teorię
obliczalności, systemy prawne poprzez twierdzenia o niemożności
całkowitej samowalidacji itd.).

Odczyt operacyjny: **na poziomie CVE-L0 (poziomie obiektowym)
twierdzenie samoodnoszące się jest dopuszczalne wyłącznie wtedy,
gdy zostanie przeartykułowane jako punkt stały jawnie nazwanego
operatora na mocy twierdzenia klasy punktów stałych na poziomie
CVE-L4.** Każda deklaracja `Shape` samoodnosząca się na poziomie
CVE-L0 bez jawnego `SelfReferenceWitness` jest operacyjnie
nieodróżnialna od konstrukcji paradoksu Russella; gołe
stwierdzenie „X jest X” (lub jego analogony CVE-L0 — cog
cytujący sam siebie w `composes_with`, uprawnienie wskazujące
własny holon cogu, konstytucja ratyfikująca własny proces
nowelizacji) uruchamia
[`AP-040 SelfReferenceWithoutOperator`](../anti-patterns/articulation.md#ap-040)
(`Error` w trybie ścisłym, `Warning` w pozostałych przypadkach).

Verum operacjonalizuje tę dyscyplinę poprzez dwa typy pierwszej
klasy i jeden dedykowany antywzorzec.

### 8.1 Dwa typy pierwszej klasy {#8-1-the-two-new-types}

#### Klasyfikator własności uniwersalnej {#fixpoint-class-universal}

Kategoryjnie twierdzenie o punkcie stałym jest stwierdzeniem, że
dla wybranej kategorii $\mathcal{C}$ oraz wybranej klasy
endomorfizmów $\mathcal{E} \subseteq \mathrm{End}(\mathcal{C})$
każdy $\mathcal{T} \in \mathcal{E}$ ma punkt stały
$\mathrm{Fix}(\mathcal{T})$ — oraz, tam gdzie ma to
zastosowanie, punkt stały jest jedyny. Typ świadków punktu
stałego jest zatem indeksowany trójką
$(\mathcal{C}, \mathcal{E}, \mathrm{Theorem})$:

$$
\mathrm{FixpointClass} \;\cong\;
  \sum_{\mathcal{C} : \mathrm{Cat}}
    \sum_{\mathcal{E} : \mathrm{Sub}(\mathrm{End}(\mathcal{C}))}
      \mathrm{Theorem}\bigl(\forall\, \mathcal{T} \in \mathcal{E}.\;
        \exists\, \mathrm{Fix}(\mathcal{T})\bigr).
$$

Typ `FixpointClass` po stronie Verum
(`core.architecture.types.FixpointClass`, odzwierciedlony przez
`verum_kernel::arch::FixpointClass`) bezpośrednio zamieszkuje ten
uniwersalny klasyfikator: jest to typ rekordowy
$(\mathrm{category}, \mathrm{endomorphism\_class}, \mathrm{theorem})$,
w którym każda składowa jest odrębnym typem wyliczeniowym:

```verum
public type FixpointCategory is
    | CompleteMetricSpace
    | CompleteLattice
    | CocompleteCategory
    | CustomCategory(Text);

public type EndomorphismClass is
    | Contracting
    | Monotone
    | ContinuousFunctor
    | CustomEndomorphismClass(Text);

public type FixpointTheorem is
    | Banach
    | Tarski
    | Adamek
    | Custom(Text);

public type FixpointClass is {
    category: FixpointCategory,
    endomorphism_class: EndomorphismClass,
    theorem: FixpointTheorem,
};
```

Trzy nazwane twierdzenia — Banacha, Tarskiego–Knastera, Adámka —
są tworzone przez **inteligentne konstruktory**, które przypinają
kanoniczne trójki $(\mathcal{C}, \mathcal{E}, \mathrm{Theorem})$:

| Inteligentny konstruktor | $(\mathcal{C}, \mathcal{E}, \mathrm{Theorem})$ | Jednoznaczność |
|---|---|---|
| `fixpoint_class_banach()` | (`CompleteMetricSpace`, `Contracting`, `Banach`) | jedyny |
| `fixpoint_class_tarski()` | (`CompleteLattice`, `Monotone`, `Tarski`) | istnienie gwarantowane; jedyność warunkowa |
| `fixpoint_class_adamek()` | (`CocompleteCategory`, `ContinuousFunctor`, `Adamek`) | jedyny z dokładnością do kanonicznego izomorfizmu (algebra początkowa) |
| `fixpoint_class_custom_fixpoint(citation)` | (`CustomCategory(citation)`, `CustomEndomorphismClass(citation)`, `Custom(citation)`) | zgodnie z cytowaniem |

Świadka konstruuje się ergonomicznie poprzez wywołanie
`fixpoint_class_banach()` (odpowiadające
`verum_kernel::arch::FixpointClass::banach()`
po stronie jądra), przy jednoczesnym udostępnieniu kategorii i
klasy endomorfizmów jako pól pierwszej klasy możliwych do
odpytywania zamiast ukrywania ich w płaskim znaczniku.

Trójka jest **otwarta**: inne nazwane twierdzenia (wariant
kratowy Knastera–Tarskiego, punkt stały Kleenego na dcpo,
Brouwera dla ciągłych przekształceń własnych zwartych zbiorów
wypukłych, Lefschetza dla odwzorowań algebraiczno-topologicznych
itd.) są dopuszczane przez
`fixpoint_class_custom_fixpoint(citation)` opatrzone cytowaniem
`@framework(...)`, wyliczalnym przez
`verum audit --framework-axioms`. W miarę dodawania nowych
twierdzeń o punkcie stałym do rejestru ram projektu uniwersalny
klasyfikator rozszerza się bez modyfikacji żadnego typu
wyliczeniowego.

Zgodność między stronami: każdy inteligentny konstruktor oraz
każdy wariant składowych typów wyliczeniowych jest sprawdzany
testem przypinającym `pin_fixpoint_class_four_canonical` w
`crates/verum_kernel/tests/k_arch_v_alignment.rs`.

**`SelfReferenceWitness`**
(`core.architecture.types.SelfReferenceWitness`) pakuje parę
operator + punkt stały wraz z cytowaną klasą punktu stałego:

```verum
public type SelfReferenceWitness is {
    operator: Text,        // ścieżka do cogu implementującego T_X
    fixed_point: Text,     // ścieżka do cogu implementującego Fix(T_X)
    fixpoint_class: FixpointClass,
};
```

Świadek znajduje się w polu `ShapeDeclarations.self_reference:
Maybe<SelfReferenceWitness>`
(`core.architecture.types.ShapeDeclarations`) obok
`purpose`, `substrate`, `anchoring` oraz `e_sense`. Predykat
antywzorca `AP-040` `check_self_reference_without_operator` w
`crates/verum_kernel/src/arch_anti_pattern.rs` wymusza, aby każdy
cog, którego `Shape` wykazuje wzorzec self-X, miał świadka
różnego od `None`.

### 8.2 Reguła detekcji (AP-040) {#8-2-the-detection-rule-ap-040}

W funkcji `verum_kernel::arch_anti_pattern::check_self_reference_without_operator`
(testowanej w testach jednostkowych jądra i `arch_probe`;
`ctx.self_module_path` nie jest jeszcze wypełniane przez
`phase_ats_v` ani `verum audit --arch-corpus`) `Shape` cogu wykazuje
**wzorzec self-X**, gdy `self_path` jest niepuste i spełniony jest
co najmniej jeden z warunków:

1. Własna ścieżka modułu cogu (`self_path`) występuje w
   `composes_with` (wariant najczęstszy).
2. Wpis `Capability.Read` lub `Capability.Write` w `exposes` albo
   `requires` wskazuje zasób, którego łańcuch znacznika zawiera
   `self_path` (na przykład `Capability.Read(ResourceTag.Database("synarc.governance.constitution"))`
   z cogu `synarc.governance.constitution`).
3. Wpis `Capability.CustomCapability(tag)` w `exposes` albo
   `requires`, którego znacznik zawiera `self_path` (na przykład
   `synarc:holon/<self>`).

Gdy występuje self-X, `AP-040` zgłasza problem (`Error` w trybie
ścisłym, `Warning` w pozostałych przypadkach), chyba że
`Shape.declarations.self_reference` zawiera jawnego świadka.

### 8.3 Przepracowany przykład — cog nowelizacji konstytucji {#8-3-worked-example-a-constitution-amendment-cog}

**Bez świadka (wywołuje AP-040, gdy podano `self_module_path`):**

```verum
@arch_module(
    foundation:             Foundation.ZfcTwoInacc,
    stratum:                MsfsStratum.LFnd,
    lifecycle:              Lifecycle.Theorem("v1.0"),
    composes_with:          ["synarc.governance.constitution"],  // WŁASNY (SELF)
    strict:                 true,
    cve_closure_C:          "synarc.governance.constitution.ratify",
    cve_closure_V_strategy: VerifyStrategy.Certified,
    cve_closure_E:          "verum audit --arch-discharges",
    // brak deklaracji: tryb ścisły wywołuje AP-037/AP-038, a AP-040
    // odrzuca niepoświadczone samoodniesienie, gdy sprawdzane jest self_module_path
)
module synarc.governance.constitution;
```

Cog cytuje sam siebie w `composes_with` (kształt paradoksu
Russella: „konstytucja składa się z konstytucji”). W ramach
`check_self_reference_without_operator` tryb ścisły odrzuca
deklarację na poziomie `Error`.

**Ze świadkiem (dopuszczony przez AP-037, AP-038 i AP-040):**

```verum
@arch_module(
    foundation:             Foundation.ZfcTwoInacc,
    stratum:                MsfsStratum.LFnd,
    lifecycle:              Lifecycle.Theorem("v1.0"),
    composes_with:          ["synarc.governance.constitution"],  // WŁASNY (SELF), poświadczony świadkiem
    strict:                 true,
    cve_closure_C:          "synarc.governance.constitution.ratify",
    cve_closure_V_strategy: VerifyStrategy.Certified,
    cve_closure_E:          "verum audit --arch-discharges",
    declarations: ShapeDeclarations {
        purpose: Maybe.Some(Purpose {
            role:  "Constitutional amendment ratification fixed point",
            k_min: CveThresholdK.FullWitness,
            v_min: CveThresholdV.FullFormalProof,
            e_min: CveThresholdE.StructurallyReady,
        }),
        substrate: Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
        self_reference: Maybe.Some(SelfReferenceWitness {
            operator:       "synarc.governance.amendment_operator",
            fixed_point:    "synarc.governance.constitution",
            fixpoint_class: fixpoint_class_banach(),
        }),
        ..shape_declarations_empty()
    },
)
module synarc.governance.constitution;
```

Świadek przeartykułowuje gołe self-X jako: *konstytucja jest
jedynym punktem stałym operatora nowelizacji na mocy twierdzenia
Banacha*. `AP-040` dopuszcza cog, ponieważ `self_reference` jest
obecne; dowolne własne twierdzenie o punkcie stałym podane przez
`fixpoint_class_custom_fixpoint(citation)` jest parowane ze
znacznikiem `@framework(...)`, dzięki czemu
`verum audit --framework-axioms` wylicza cytowaną podstawę.

### 8.4 Dyscyplina zastosowana do istniejących funkcji łańcucha {#8-4-the-discipline-applied-to-existing-chain-features}

Szereg pojęć na poziomie łańcucha, które wyglądają jak
samoodniesienie, jest artykułowanych jako operator + punkt stały.
Poniższe ścieżki wskazują moduły w projekcie **chain**, a nie w
drzewie kompilatora/biblioteki standardowej Verum — żadna z nich
nie rozwiązuje się w `core/` ani `crates/` i są to ilustracyjne
przykłady zewnętrzne:

| Pojęcie | Operator | Punkt stały | Klasa |
|---|---|---|---|
| Rotacja zbioru walidatorów (§A2.6) | `synarc.consensus.rotation_operator` | aktywny zbiór walidatorów | `fixpoint_class_tarski()` (monotoniczny na kracie ważonej stawką) |
| Koindukcyjna strzeżoność holonu (§L6) | `synarc.cognition.holon_operator` | samopodobny holon na głębokości N | `fixpoint_class_adamek()` (funktor ciągły na koalgebrze) |
| Kanoniczna artykulacja Diakrisis (§A1.1) | `core.math.diakrisis.canonicalize` | jedyna postać kanoniczna | `fixpoint_class_banach()` (zwężający w metryce Buresa) |
| Autoaplikacja pakietu audytu (§L4) | `chain.audit.self_audit` | cog audytu o statusie `[T]` | `fixpoint_class_custom_fixpoint("CVE chronicle self-application")` |

Każde z nich jest prawowitym samoodniesieniem, ponieważ cog jawnie
deklaruje operator oraz punkt stały. `AP-040` wyłapuje cogi
wykazujące samoodniesienie bez zadeklarowanego świadka.

## 9. Zastosowanie dyscypliny — przykład przeglądu kroniki {#8-the-discipline-applied-a-real-example}

Krótki przepracowany przykład przeglądu L6 na prozie kroniki.
Załóżmy, że notatka w kronice audytu zawiera:

```text
gate: counterfactual
verdict: "every counterfactual scenario is HoldsBoth"
```

Przegląd względem Zakazu 3 oznacza *nieugruntowaną uniwersalność*
— nad jakimi scenariuszami? Wszystkimi możliwymi scenariuszami,
pięcioelementową baterią domyślną czy własnymi parami?

Przepisane z jawnym zakresem:

```text
gate: counterfactual
verdict: "the identity_holds_both entry in the five-entry default battery reports HoldsBoth"
```

Stwierdzenie z określonym zakresem nazywa dokładny wpis oraz ramię
werdyktu, dzięki czemu audytor może zweryfikować roszczenie
bezpośrednio w `target/audit-reports/counterfactual.json`.

## 10. Odsyłacze krzyżowe {#9-cross-references}

Znaczniki relacji zgodnie z konwencją wprowadzoną w
[three-axes §5](./three-axes.md#5-cross-references):

- *rama:* [Przegląd CVE](./overview.md) — uniwersalne prawo
  architektoniczne CVE (niniejsza strona operacjonalizuje L6).
- *rama:* [Trzy osie](./three-axes.md) — osie C/V/E, których
  autoaplikację L6 poddaje audytowi niniejsza strona.
- *rama:* [Siedem warstw](./seven-layers.md) — miejsce L6 w
  stratyfikacji.
- *operacjonalizacja:* [`AP-006 RegisterMixing`](../anti-patterns/classical.md#ap-006)
  oraz [`AP-036 ObserverImpersonation`](../anti-patterns/articulation.md#ap-036)
  — odpowiedniki w systemie typów dla kolizji rejestrów.
- *operacjonalizacja:* [`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038)
  — samoujawnienie substratu (zob.
  [przegląd §4.1](./overview.md#substrate-disclosure)).
- *operacjonalizacja:* [`AP-039 AnchoringOverextension`](../anti-patterns/articulation.md#ap-039)
  — granica zakotwiczenia formalnego (zob.
  [przegląd §4.2](./overview.md#anchoring-disclosure)).
- *operacjonalizacja:* [`AP-040 SelfReferenceWithoutOperator`](../anti-patterns/articulation.md#ap-040)
  — dyscyplina samoodniesienia operator+punkt stały (zob.
  [§8 powyżej](#self-reference-spec)).
- *operacjonalizacja:* [Protokół audytu](../audit-protocol.md)
  — program uruchamiający bramki oraz zakres diagnostyki `--bundle`.
