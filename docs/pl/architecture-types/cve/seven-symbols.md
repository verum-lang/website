---
sidebar_position: 4
title: "CVE — siedem kanonicznych symboli"
description: "Siedmioglifowa taksonomia klasyfikująca każdy artefakt Verum: [T] [D] [C] [P] [H] [I] [✗]."
slug: "/pl/docs/architecture-types/cve/seven-symbols"
locale: "pl"
canonicalId: "architecture-types/cve/seven-symbols"
canonicalSha256: "3ae3b2ad64344617"
---

# CVE — siedem kanonicznych symboli {#cve-seven-canonical-symbols}

## Samozastosowanie CVE w dokumencie {#document-cve-declarations}

```verum
ShapeDeclarations {
    purpose: Maybe.Some(Purpose {
        role: "canonical glyph-by-glyph specification of the seven-symbol status taxonomy",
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

`Lifecycle`: `[D]` Definicja (siedem glifów jest zdefiniowanych
tutaj; miejsca podrzędne używają tych definicji). Test przypięcia
międzystronnego: `pin_lifecycle_variants_aligned` w
`crates/verum_kernel/tests/k_arch_v_alignment.rs`.

Każdy artefakt Verum niesie dokładnie jeden z siedmiu kanonicznych
statusów CVE, uwidaczniany jako zwięzły glif. Glify są używane w
raportach audytu, w prymitywie ATS-V
[`Lifecycle`](../primitives/lifecycle.md) oraz w diagnostyce
emitowanej przez kompilator, linter i LSP.

Tych siedem glifów pokrywa *każdą* komórkę produktywną
[tablicy prawdy CVE](./seven-configurations.md). Konfiguracje
niepokazane w tabeli nie zostały pominięte — są przejściowe albo
nieosiągalne w praktyce (twierdzenie „weryfikowalne, ale
niekonstruktywne” nie jest stabilne).

## 1. Taksonomia w skrócie {#1-the-taxonomy-at-a-glance}

| Glif | Nazwa wariantu | C | V | E | Podsumowanie w jednym wierszu |
|---|---|---|---|---|---|
| `[T]` | Theorem (Twierdzenie) | obecna | obecna | obecna | Pełne domknięcie — udowodnione, wykonalne, najsilniejsze twierdzenie. |
| `[D]` | Definition (Definicja) | obecna | trywialna | obecna | Granica ustanowiona przez dekret; nie ma nic do udowodnienia. |
| `[C]` | Conditional (Warunkowe) | war. | war. | war. | Udowodnione przy wyszczególnionych hipotezach. |
| `[P]` | Postulate (Postulat) | obecna | zewnętrzna | obecna | Przyjęte poprzez cytowanie zewnętrzne. |
| `[H]` | Hypothesis (Hipoteza) | częściowa | nieobecna | nieobecna | Spekulatywne, z planem dojrzewania. |
| `[I]` | Interpretation (Interpretacja) | nieobecna | nieobecna | nieobecna | Wyłącznie opisowe; status przejściowy. |
| `[✗]` | Retracted (Wycofane) | nd. | nd. | nd. | Wycofane; zapis zachowany jako przykład negatywny. |

Osobny status dziedziczny — `Obsolete` (renderowany jako `"O"` przez
`lifecycle_cve_glyph`) — jest zachowany dla oznaczenia „przestarzałe,
zaplanowane do usunięcia”. Jest on *mniej* rygorystyczny niż `[✗]`
Wycofane: artefakt nadal działa, lecz oczekuje się jego zastąpienia.
Nowy kod powinien preferować `[✗]` przy celowych wycofaniach.

### 1.1. Trzy znaczenia E (wykonalności) {#three-senses-of-e}

Oś CVE-E rozróżnia trzy operacyjnie odmienne znaczenia słowa
„wykonalne” — zob. [three-axes §3.0](./three-axes.md#three-senses),
gdzie znajduje się kanoniczne ujednoznacznienie:

| Znaczenie | Sens | Kanoniczne dla E? |
|---|---|---|
| **Gotowość strukturalna** | Artefakt dopuszcza roboczą reprezentację dającą się wdrożyć w odpowiednim środowisku | Tak — TO JEST oś E |
| **Bieżące wykonanie** | Artefakt działa obecnie na produkcji | Silniejsze — charakteryzuje dojrzałość L0, NIE oś E |
| **Kronika post factum** | Zgromadzona historia przeszłych wykonań | Materiał do kroniki antykruchości §15, NIE oś E |

Wyliczenie `ExecutabilitySense` po stronie Verum
(`core.architecture.types.ExecutabilitySense`) udostępnia
wszystkie trzy; przypięcie poprawności
`executability_sense_canonical_unique`
(`core/architecture/types.vr`) wymusza, aby dokładnie jedno z nich
(`StructuralReadiness`) kotwiczyło CVE-E. Mieszanie tych znaczeń
jest kolizją rejestrów i powoduje ciche defekty kroniki audytu
(audyt odczytuje „wykonalne”, choć artefakt nie nadaje się do
wdrożenia, albo odwrotnie).

Taksonomia siedmiosymbolowa traktuje E w **znaczeniu gotowości
strukturalnej**: `[T]` Twierdzenie wymaga, aby artefakt nadawał się
do wdrożenia, a nie jedynie „działał dziś” lub „działał wczoraj”.

## 2. Zbiór częściowo uporządkowany Lifecycle {#2-the-lifecycle-poset}

Siedem symboli (oraz dziedziczne `Plan` i `Obsolete`) tworzy
częściowy porządek względem `rank`. Antywzorzec
[`AP-009 LifecycleRegression`](../anti-patterns/classical.md#ap-009)
wykorzystuje ten porządek do odrzucania cytowań prowadzących od
artefaktu o wysokiej randze do cytowanego artefaktu o randze ściśle
niższej.

```text
  rank 6  [T] Theorem ─────────────────────────────────────┐
                                                            │
  rank 5  [D] Definition ── [C] Conditional ── (peers)     │
                                                            │
  rank 4  [P] Postulate                                    │
                                                            │
  rank 3  Plan (ATS-V legacy — committed but not built)    │
                                                            │
  rank 2  [H] Hypothesis                                   │
                                                            │
  rank 1  [I] Interpretation                               │
                                                            │
  rank 0  [✗] Retracted ── [O] Obsolete ── (peers)         │
                                                            │
   ↑ a high-rank artefact MAY cite a high-rank artefact ───┘
   ↓ a high-rank artefact MUST NOT cite a low-rank artefact
```

Ten poset nie jest porządkiem liniowym — `[D]` i `[C]` są równorzędne
(ranga 5), podobnie jak `[✗]` i `[O]` (ranga 0). Porządek jest
zachowywany przez importy, `mount` oraz krawędzie `composes_with`.
Moduł `cog` o statusie `[T]` cytujący moduł `cog` o statusie `[H]`
generuje w czasie kompilacji diagnostykę `LifecycleRegression` z
nazwą modułu cytującego, nazwą modułu cytowanego i różnicą rang.

## 3. Specyfikacja glif po glifie {#3-glyph-by-glyph-specification}

### 3.1 `[T]` Twierdzenie — pełne domknięcie CVE {#3-1-t-theorem-full-cve-closure}

**Wariant:** `Lifecycle.Theorem(since)`

**CVE:** C ∧ V ∧ E — wszystkie trzy osie dodatnie.

**Konstruktor:** jawny, obliczalny, pierwszoklasowy.
**Sprawdzenie:** algorytmiczne, ograniczone, sprawdzalne przez jądro.
**Wykonalne:** ekstrahuje się do uruchamialnego kodu bez
awaryjnego sprawdzania w czasie wykonania.

**Kiedy używać:** artefakt jest w pełni udowodniony, dowód został
ponownie sprawdzony przez zaufane jądro, a zachowanie w czasie
wykonania jest zgodne ze specyfikacją. Najsilniejsza deklaracja,
jaką Verum może złożyć. Moduł `cog` klasy `Theorem` *może* być
cytowany z dowolnego innego cyklu życia, może być ekstrahowany do
dowolnego celu i jest jedynym cyklem życia odpowiednim do oznaczenia
jako „krytyczny dla bezpieczeństwa”.

**Opracowany przykład:**

```verum
@arch_module(
    lifecycle: Lifecycle.Theorem("v1.0"),
    cve_closure_C: "my_app.crypto.aead.encrypt",
    cve_closure_V_strategy: VerifyStrategy.Certified,
    cve_closure_E: "verum test",
)
@verify(certified)
module my_app.crypto.aead;

public fn encrypt(key: Key32, nonce: Nonce, plaintext: &Bytes)
    -> Bytes
    where ensures (decrypt(key, nonce, result) == Maybe.Some(plaintext))
{ … }
```

Dekoracja `@verify(certified)` uwalnia warunek końcowy za pomocą
krzyżowo zwalidowanych silników weryfikacji, eksportuje certyfikat
dowodu i ponownie sprawdza go przez jądro. Adnotacja
`Lifecycle.Theorem("v1.0")` (wraz z obowiązkowymi polami
domknięcia CVE zgodnie z AT-2 / `AP-010`) przypina ten fakt na
warstwie architektonicznej.

### 3.2 `[D]` Definicja — granica przez dekret {#3-2-d-definition-boundary-by-fiat}

**Wariant:** `Lifecycle.Definition`

**CVE:** C ∧ trywialna ∧ E — konstruktor obecny, sprawdzenie
trywialne (definicje nie mają treści do weryfikacji), wykonalne w
sensie trywialnym (definicje redukują się do samych siebie).

**Kiedy używać:** artefakt ustanawia *granicę* — deklarację typu,
wpis ontologii uprawnień, fundamentalną stałą. Nie ma tu
twierdzenia do udowodnienia; definicja *jest* treścią.

**Opracowany przykład:**

```verum
@arch_module(lifecycle: Lifecycle.Definition)
module my_app.config.types;

public type DatabaseUrl is Text { self.starts_with("postgres://") };
```

`DatabaseUrl` definiuje, co w tej bazie kodu oznacza bycie adresem
URL bazy danych. Nie ma tu twierdzenia do udowodnienia o samej
definicji; kod podrzędny wytwarzający `DatabaseUrl` musi spełniać
typ uściślający, lecz status CVE samej definicji to `[D]`.

### 3.3 `[C]` Warunkowe — udowodnione przy hipotezach {#3-3-c-conditional-proven-under-hypotheses}

**Wariant:** `Lifecycle.Conditional(conditions: List<Text>)`

**CVE:** C ∧ V ∧ E — *względem wyszczególnionych warunków*. Poza
tymi warunkami artefakt jest nieokreślony; wewnątrz nich czyta się
go jak `[T]` Twierdzenie.

**Kiedy używać:** dowód opiera się na założeniach, których sam
artefakt nie uwalnia — zwykle są to ograniczenia uprawnień,
niezmienniki środowiska lub zewnętrzne twierdzenia o poprawności.
Warunki są wyszczególnione dosłownie, aby dalsi audytorzy mogli je
zweryfikować w miejscu wywołania.

**Opracowany przykład:**

```verum
@arch_module(
    lifecycle: Lifecycle.Conditional([
        "host platform is POSIX-compliant",
        "fs.realpath returns a canonical path",
    ]),
)
@verify(formal)
module my_app.fs.canonical;

public fn canonicalise(path: &Text) -> Result<Text, Error>
    where ensures (result is Result.Ok(c) => is_absolute(c) && no_dotdot(c))
{ … }
```

Poprawność funkcji zależy od tego, czy `fs.realpath` zwraca ścieżkę
kanoniczną — własności, którą otaczający system operacyjny jest
winien programowi. Audytorzy weryfikują warunki zewnętrznie; sam
artefakt ma status `[C]`.

### 3.4 `[P]` Postulat — przyjęte przez cytowanie {#3-4-p-postulate-accepted-via-citation}

**Wariant:** `Lifecycle.Postulate(citation: Text)`

**CVE:** C ∧ zewnętrzna ∧ E — konstruktor obecny, sprawdzenie
delegowane do zewnętrznej zaufanej bazy, wykonalne.

**Kiedy używać:** artefakt jest przyjmowany *bez* wewnętrznego
dowodu, na mocy cytowania zewnętrznego: recenzowanej publikacji,
opublikowanego korpusu dowodów, aksjomatu uwolnienia jądra.
Cytowanie jest obowiązkowe i czytelne maszynowo.

**Opracowany przykład:**

```verum
@arch_module(
    lifecycle: Lifecycle.Postulate(
        "verum_internal · core/proof/kernel_bridge · K-Universe-Ascent"
    ),
)
module my_app.universe.bridge;

@framework(verum_internal_meta, "K-Universe-Ascent (kernel rule)")
public axiom k_universe_ascent_admitted() -> Bool;
```

Moduł `cog` deklaruje, że jego treść opiera się na regule jądra
`K-Universe-Ascent`, która sama jest przyjęta przez zaufaną bazę.
Należy pamiętać, że `@framework(...)` dołącza się do deklaracji `axiom` /
`theorem` / `lemma` / `corollary` wewnątrz modułu (a nie do samego
nagłówka `module`), dzięki czemu `verum audit --framework-axioms`
wylicza każdy cytowany element.

### 3.5 `[H]` Hipoteza — spekulatywne z planem {#3-5-h-hypothesis-speculative-with-a-plan}

**Wariant:** `Lifecycle.Hypothesis(confidence: ConfidenceLevel)`

**CVE:** C-częściowa ∧ V-nieobecna ∧ E-nieobecna — sformułowanie
może być obecne, lecz brak sprawdzenia i brak postaci
wykonalnej.

**Kiedy używać:** artefakt jest *zakładem*, który podejmuje zespół —
sformułowanym, stopniowanym pod względem pewności (`Low` / `Medium` /
`High`), ale ani nieudowodnionym, ani niezaimplementowanym. Artefakt
`[H]` jest powiązany z planem dojrzewania; w katalogu jądra hipoteza
bez planu wyzwala
[`AP-034 HypothesisWithoutMaturationPlan`](../anti-patterns/articulation.md#ap-034).
(W obecnym przebiegu parsera/kompilatora atrybut `@plan(...)` nie jest
jeszcze podłączony do `DiagnosticContext.has_plan_attribute`, więc
`AP-034` uruchamia się obecnie dla każdego modułu `cog` o statusie
`Lifecycle.Hypothesis`; `parse_lifecycle` normalizuje również
`Hypothesis(...)` do `ConfidenceLevel.Medium`, `Conditional(...)` do
pustej listy warunków, a `Retracted(...)` do `replacement: Maybe.None`.)

**Opracowany przykład:**

```verum
@arch_module(lifecycle: Lifecycle.Hypothesis(ConfidenceLevel.Medium))
@plan(target: "v0.5", milestones: ["spec drafted", "POC built", "verified"])
module my_app.experimental.zk_proof;
```

Ten `cog` jest w trakcie aktywnego projektowania. Kod produkcyjny
NIE MOŻE go cytować: cytowanie `[H]` (ranga 2) z `[T]` Twierdzenia
(ranga 6) lub dowolnego modułu `cog` o wyższej randze wyzwala
`AP-009 LifecycleRegression` (a łańcuchy wieloskokowe wyzwalają
`AP-024 TransitiveLifecycleRegression`).

### 3.6 `[I]` Interpretacja — wyłącznie opisowe {#3-6-i-interpretation-descriptive-only}

**Wariant:** `Lifecycle.Interpretation(reason: Text)`

**CVE:** C-nieobecna ∧ V-nieobecna ∧ E-nieobecna — żadna z trzech
osi nie jest obecna. Artefakt istnieje *wyłącznie* jako proza
opisowa.

**Kiedy używać:** *przejściowo* — artefakt został spisany, lecz nie
został jeszcze przeartykułowany do żadnego z wyższych statusów.
Dojrzałe korpusy MUSZĄ zawierać zero wpisów `[I]`.
[`AP-035 InterpretationInMatureCorpus`](../anti-patterns/articulation.md#ap-035)
oznacza każdą adnotację `[I]` na module `cog` zadeklarowanym w
trybie `strict: true` lub wewnątrz dojrzałego korpusu; diagnostyka
zmusza autora albo do podniesienia statusu (`[H]` z planem, `[C]` z
warunkami albo wyżej), albo do usunięcia adnotacji.

**Dlaczego w ogóle istnieje:** podczas wczesnej eksploracji
architektonicznej niektóre artefakty są spisywane, zanim powstanie
którykolwiek z mechanizmów C/V/E. Nazwanie statusu `[I]` zamiast
„todo” zmusza zespół do jawnego doprowadzenia do dojrzałości albo
jawnego wycofania — nie ma cichej ścieżki od `[I]` do „na
produkcji”.

### 3.7 `[✗]` Wycofane — unieważnione {#37-retracted--withdrawn}

**Wariant:** `Lifecycle.Retracted(reason: Text, replacement: Maybe<Text>)`

**CVE:** nie dotyczy — artefakt został wycofany.

**Kiedy używać:** wcześniej zadeklarowany artefakt został obalony,
oznaczony jako przestarzały lub zastąpiony. Zapis jest zachowywany
w kronice audytu jako *przykład negatywny*, ale żaden aktywny `cog`
nie może cytować `[✗]`.

Adnotacja `[✗]` MUSI nieść:

1. `reason` — dlaczego została wycofana? (obalona, zastąpiona,
   usunięta z zakresu itd.)
2. Opcjonalne `replacement` — kanoniczna nazwa artefaktu, który ją
   zastępuje, jeśli taki istnieje.

Cytowanie modułu `cog` o statusie `[✗]` z aktywnego cyklu życia
powoduje błąd czasu kompilacji
([`AP-033 RetractedCitationUse`](../anti-patterns/articulation.md#ap-033)).

## 4. Dziedziczne warianty `Plan` i `Obsolete` {#4-the-legacy-plan-and-obsolete-variants}

Dwa kolejne warianty `Lifecycle` istnieją dla kompatybilności
wstecznej:

- **`Plan(target_completion: Text)`** — dziedziczny wariant ATS-V
  oznaczający „zadeklarowane, lecz jeszcze niezaimplementowane”.
  Odrębny od `[P]` Postulatu; `lifecycle_cve_glyph` zwraca literał
  `"Plan"` (poza alfabetem siedmiosymbolowym). Nowy kod POWINIEN
  preferować `[H]` Hipotezę (opatrzoną planem dojrzewania; uwaga:
  `@plan(...)` nie jest jeszcze podłączone do `has_plan_attribute`)
  lub `[D]` Definicję z implementacjami zaślepkowymi.
- **`Obsolete(reason: Text, replacement: Maybe<Text>)`** —
  dziedziczny wariant oznaczający „przestarzałe, zaplanowane do
  usunięcia” (renderowany jako `"O"` przez `lifecycle_cve_glyph`;
  pole jądra `deprecation_reason`). Odrębny od `[✗]` Wycofanego:
  artefakt nadal działa, ale oczekuje się jego zastąpienia.
  Artefakty historyczne zachowują ten wariant; nowe oznaczenia
  przestarzałości powinny preferować `[✗]`.

Siedem kanonicznych glifów to *podstawowa* taksonomia; warianty
dziedziczne istnieją na potrzeby migracji.

## 5. Renderowanie glifów na różnych powierzchniach {#5-glyph-rendering-across-surfaces}

| Powierzchnia | Renderowanie `[T]` Twierdzenia |
|---|---|
| Kod źródłowy (Verum) | `Lifecycle.Theorem("v1.0")` |
| Komunikat diagnostyczny | `[T]` |
| `verum_kernel::arch::Lifecycle::meta()` | `tag = "theorem"`, `cve_glyph = "T"`, `rank = 6` |
| JSON korpusu audytu (`--arch-corpus`) | `"lifecycle_tag": "theorem"` |
| Podpowiedź LSP przy najechaniu (`verum_lsp/src/hover.rs`) | Jeszcze nierenderowane (podpowiedź LSP przy najechaniu wyświetla obecnie typy i dokumentację elementów, a nie glify `@arch_module` / `Lifecycle`) |

`verum export` obsługuje wyłącznie `typed-ir` oraz `owl2-fs` i odrzuca
eksport twierdzeń dla zewnętrznych asystentów dowodów (`coq`, `lean`, `agda`,
`dedukti`, `metamath`) w trybie fail-closed z kodem wyjścia `106` (jedynie
abstrakcyjny katalog schematów reguł jądra jest emitowany osobno przez
`verum audit --kernel-soundness`).

Renderowania są stabilne między wersjami. Kanoniczne tokeny
glifów to `"T"`, `"D"`, `"C"`, `"P"`, `"H"`, `"I"`, `"✗"`
(znak Unicode ballot X, U+2717), a ponadto `"O"` dla dziedzicznego
`Obsolete` oraz `"Plan"` dla dziedzicznego `Plan`.

## 6. Programowy dostęp do glifu CVE modułu cog {#6-programmatic-access-to-a-cog-s-cve-glyph}

Po **stronie jądra Rust** `verum_kernel::arch::Lifecycle`
udostępnia `.cve_glyph() -> &'static str`, `.tag() -> &'static str`
oraz `.rank() -> u8` (wszystkie będące cienkimi projekcjami nad
`verum_kernel::arch::Lifecycle::meta()`).

Po **stronie biblioteki standardowej Verum** `core.architecture.types`
udostępnia odpowiadające im czyste funkcje na danych:
`lifecycle_cve_glyph`, `lifecycle_tag` oraz `lifecycle_rank` nad
`ModuleShape.lifecycle`:

```verum
mount core.architecture.types.{lifecycle_cve_glyph, lifecycle_tag};

let lifecycle = shape.lifecycle;
print(f"status: {lifecycle_cve_glyph(lifecycle)} ({lifecycle_tag(lifecycle)})");
// status: T (theorem)
```

Narzędzia i odbiorcy po stronie Verum powinni wywoływać te
kanoniczne akcesory, zamiast ponownie wyprowadzać glify z nazw
wariantów. Pełną deklarację typu `Lifecycle` i zestaw funkcji
pomocniczych zob. w
[`core.architecture.types.Lifecycle`](../primitives/lifecycle.md).

## 7. Odsyłacze krzyżowe {#7-cross-references}

Znaczniki relacji zgodnie z konwencją wprowadzoną w
[three-axes §5](./three-axes.md#5-cross-references):

- *rama:* [Trzy osie](./three-axes.md) — ortogonalne osie C/V/E,
  których konfiguracje wytwarzają te siedem glifów.
- *rama:* [Siedem konfiguracji](./seven-configurations.md) —
  semantyka tablicy prawdy leżąca u podstaw każdego glifu.
- *uściślenie:* [Siedem warstw](./seven-layers.md) — warstwowe
  zastosowanie ramy CVE poprzez obiekt / dowód / metodę / fundament
  / kształt / komunikację / ramę.
- *uściślenie:* [Higiena artykulacji](./articulation-hygiene.md)
  — zakazy rejestrowe CVE-L6 przy samozastosowaniu.
- *operacjonalizacja:* [primitives/lifecycle](../primitives/lifecycle.md)
  — prymityw `Lifecycle` systemu ATS-V niosący te glify.
- *operacjonalizacja:* [`AP-009 LifecycleRegression`](../anti-patterns/classical.md#ap-009)
  oraz [`AP-033 RetractedCitationUse`](../anti-patterns/articulation.md#ap-033)
  — antywzorce korzystające z porządku cyklu życia.
