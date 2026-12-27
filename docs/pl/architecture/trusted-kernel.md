---
sidebar_position: 9
title: Granice zaufania jądra
description: "Samodzielny podwójny weryfikator verum_proof (verum-native/1), granica pozaprocesowa verum_source_proof, szersza infrastruktura CoreTerm w verum_kernel oraz dokładne gwarancje odtwarzania certyfikatów, atestacji solverów i rejestrów audytu."
locale: "pl"
canonicalId: "architecture/trusted-kernel"
canonicalSha256: "80e9415ff37a8e94"
slug: "/pl/docs/architecture/trusted-kernel"
---

# Granice zaufania jądra {#kernel-trust-boundaries}

Verum oddziela konstruowanie dowodu od sprawdzania dowodu. Granicę stanowi
wykonywalny kontrakt: konkretny weryfikator akceptuje konkretny term
o konkretnym typie. Stos weryfikujący tworzą trzy odrębne pakiety (crates) —
`verum_proof`, `verum_source_proof` i `verum_kernel` — a samo podanie nazwy
pakietu nie identyfikuje jeszcze tego, który kontrakt zaufania został użyty.

Celem architektonicznym jest język systemowy, w którym dowody, programy
wykonywalne oraz jawne założenia pozostają ze sobą połączone. Wiarygodne połączenie
wymaga rozróżnienia następujących powierzchni.

| Powierzchnia | Pakiet | Dane wejściowe i autorytet | Co potwierdza akceptacja |
|---|---|---|---|
| `admission::replay` (`verum-native/1`) | `verum_proof` | Ścisły JSON `Judgment` (`profile`, `statement`, `certificate`), sprawdzany przez **oba** weryfikatory: `proof_checker` (podstawianie + WHNF) i `proof_checker_nbe` (NbE) | Oba algorytmy akceptują domknięty `Term` przy `statement == claimed_type` w wybranym fundamencie (`Intensional` lub opcjonalnym `FunctionExtensionality`) |
| `process::worker_with_limits` (`verum-proof`) | `verum_proof` | Ten sam osąd `verum-native/1` w izolowanym procesie potomnym z limitami systemowymi `setrlimit` i nadzorem czasu zegara ściennego | Ten sam werdykt podwójnego weryfikatora oraz zweryfikowany `WorkerReceipt` izolujący niezaufane dane wejściowe od procesu nadrzędnego |
| `replay` / `SourceReport::decode_for` | `verum_source_proof` | Ścisłe żądanie `SourceRequest` (`verum-source-pi-id/1` lub `verum-source-finite/1`), parsowane przez `verum_fast_parser` i elaborowane do osądu `verum-native/1` w izolowanym workerze | Dokładne bajty źródłowe UTF-8 oraz zakresy (spans) są zgodne z powiązaniami SHA-256, ograniczone dekodowanie wymusza kopertę JSON oraz budżety `AdmissionLimits`, a wyelaborowany osąd przechodzi `verum_proof`; **nie** certyfikuje obniżania kompilatora ani wykonania natywnego |
| `proof_checker::Certificate::verify` i `proof_checker_nbe::verify_certificate` | `verum_proof` (reeksportowany przez `verum_kernel`) | Domknięty `Term` i `claimed_type` | Bezpośrednie sprawdzenie pojedynczym algorytmem dla funkcji zależnych, par, typów identycznościowych, typów danych pierwszego rzędu / indeksowanych oraz definicji lokalnych |
| `infer` / `verify_full` / `verify_with_inductives` | `verum_kernel` | Szerszy nazwany `CoreTerm`, kontekst oraz rejestry aksjomatów i typów indukcyjnych | Akceptacja w ramach reguł tego API i zarejestrowanych założeń |
| `replay_smt_cert` / `replay_smt_cert_with_obligation` | `verum_kernel` | Koperta `SmtCertificate` oraz oczekiwany skrót zobowiązania | Weryfikacja koperty i powiązania z celem, po której następuje jawna odmowa (`KernelError::UnsupportedSmtCertificate`) do czasu udostępnienia sprawdzonej rekonstrukcji reguła po regule |
| Rejestry audytu i `VerificationVerdict::StructuralOnly` | `verum_kernel` | Manifesty reguł, cytowania i zadeklarowane wymagania | Inspekcja strukturalna i zapisy pochodzenia (`StructuralOnly`), odróżnione od odtwarzania twierdzeń `Discharged` |

Źródła:
[`verum_proof/src/admission.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_proof/src/admission.rs),
[`verum_proof/src/process.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_proof/src/process.rs),
[`verum_proof/src/proof_checker.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_proof/src/proof_checker.rs),
[`verum_proof/src/proof_checker_nbe.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_proof/src/proof_checker_nbe.rs),
[`verum_source_proof/src/lib.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_source_proof/src/lib.rs),
[`verum_kernel/src/infer.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_kernel/src/infer.rs),
[`verum_kernel/src/support.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_kernel/src/support.rs).

## Szybki start {#quick-start}

Uruchom domknięte twierdzenie arytmetyczne zweryfikowane bez zewnętrznych aksjomatów wraz z jego wykonywalną funkcją `main`:

```verum
/// Closed kernel-checked arithmetic claim verified without external axioms.
theorem zero_left_identity(n: Int)
    ensures 0 + n == n
{
    proof by auto
}

fn main() {
    let v = 0 + 99;
    assert_eq(v, 99);
    print(f"trusted-kernel zero_left_identity ok: {v}");
}
```

## Gdzie znajduje się jądro {#where-the-kernel-sits}

```mermaid
flowchart LR
    SRC["Deklaracja źródłowa Verum"] --> SP["verum_source_proof<br/>(izolowany worker: pi-id/1 lub finite/1)"]
    SP --> C["Domknięty Judgment verum-native/1"]
    P["Bezpośredni producent certyfikatu"] --> C
    C --> ADM["verum_proof::admission<br/>(ścisłe dekodowanie + ograniczenia strukturalne)"]
    ADM --> A["proof_checker (podstawianie + WHNF)"]
    ADM --> B["proof_checker_nbe (NbE)"]
    A --> V["ReplayOutcome::Accepted<br/>(oba muszą się zgadzać)"]
    B --> V
    S["Wynik solvera SMT + SmtCertificate"] --> R["verum_kernel kontrole koperty + skrótu"]
    R --> W["Odrzucone: UnsupportedSmtCertificate"]
    F["Deklaracje frameworków i manifesty"] --> T["VerificationVerdict::StructuralOnly"]
```

Dla minimalnej ścieżki certyfikatu nie trzeba ufać, że przeszukiwanie taktyk i elaboracja
wytwarzają dobrze otypowane termy: wynik jest sprawdzany ponownie.
Jednak samo sprawdzenie termu nie dowodzi, że jego zadeklarowany typ jest dokładnie
tym stwierdzeniem, które miał na myśli użytkownik. Powiązanie stwierdzeń źródłowych,
zaimportowanych definicji oraz certyfikatów stanowi osobne zobowiązanie producenta i konsumenta.

Mostek AST-do-minimalnego-celu jawnie odrzuca parametry twierdzeń oraz
klauzule `requires`, kontrakty funkcji źródłowych i źródłowe typy uściślające.
Te ścieżki zwracają `UnsupportedExpression` jeszcze przed skonstruowaniem celu
jądra. Jawne formalne dane wejściowe `VerificationGoal` pozostają osobnym API. Zobacz [granicę źródło-do-celu](../verification/knowledge-systems.md#source-to-goal-boundary),
aby poznać akceptowany fragment oraz wyniki odmowy.

## `verum_proof` i podwójny weryfikator `verum-native/1` {#verumproof-and-the-verum-native-1-dual-checker}

`crates/verum_proof` (`#![forbid(unsafe_code)]`) to samodzielny, przenośny
pakiet weryfikatora termów dowodowych; `verum_kernel::proof_checker` oraz
`verum_kernel::proof_checker_nbe` są cienkimi reeksportami jego modułów.

Punkt wejścia przyjęcia `verum_proof::admission::replay` wymusza rygorystyczny
wieloetapowy potok dla profilu **`verum-native/1`** (intensjonalnego; weryfikator
może też jawnie włączyć `verum-native-funext/1` dla ekstensjonalności funkcji,
natomiast przesłane artefakty nie mogą po cichu wzmacniać wybranego profilu):

1. **Ścisłe dekodowanie i ograniczenia strukturalne (`AdmissionLimits`)**: wymusza
   maksymalną liczbę bajtów wejścia, iteracyjną głębokość zagnieżdżenia kontenerów JSON,
   liczbę węzłów oraz głębokość termów bez rekurencyjnego przepełnienia przy deserializacji; odrzuca nieznane
   lub zduplikowane pola JSON.
2. **Wiązanie zasięgu i stwierdzenia**: sprawdza, czy wszystkie zmienne de Bruijna są
   domknięte w obrębie swoich wiązań oraz czy `judgment.statement ==
   judgment.certificate.claimed_type`.
3. **Podwójne niezależne sprawdzanie termów**: uruchamia **zarówno** weryfikator
   podstawiania/WHNF (`Certificate::verify_with_foundation`), jak i weryfikator
   normalizacji przez ewaluację (`proof_checker_nbe::verify_certificate_with_foundation`). Oba
   muszą zakończyć się sukcesem, aby uzyskać `ReplayOutcome::Accepted`.
4. **Typowane wyniki operacyjne i tożsamość weryfikatora**: każde niepowodzenie mapuje się na
   jawny wariant `ReplayOutcome` (`Accepted`, `Rejected`, `Unsupported`,
   `ResourceExhausted`, `Inconclusive`), dzięki czemu limit kroków normalizacji lub limity strukturalne
   nigdy nie udają odrzucenia semantycznego. Każdy `Report` zawiera skrót BLAKE3
   `checker_identity()` obejmujący politykę przyjęcia, profil oraz źródła weryfikatora.

Dla niezaufanych danych wejściowych `verum_proof::process` (oraz plik binarny `verum-proof`)
wykonuje odtwarzanie w izolowanym procesie potomnym z systemowymi limitami `setrlimit`
(`RLIMIT_CPU`, `RLIMIT_STACK`, `RLIMIT_FSIZE`, `RLIMIT_CORE = 0` oraz
`RLIMIT_AS` w systemach Unix innych niż macOS) wraz z nadzorem czasu zegara ściennego w procesie nadrzędnym, weryfikując
zwrócony `WorkerReceipt` przed zaakceptowaniem werdyktu.

## Pozaprocesowa granica źródłowa `verum_source_proof` {#verumsourceproof-out-of-process-source-boundary}

`crates/verum_source_proof` zapewnia opcjonalną elaborację dokładnego źródła ponad
produkcyjnym parserem (`verum_fast_parser`) i `verum_proof`:

- **Dwa jawne profile**: `verum-source-pi-id/1` elaboruje wybraną
  deklarację najwyższego poziomu `theorem`, `lemma` lub `corollary` (w tym produkty
  zależne zapisane za pomocą `forall` lub hipotezy praw zależnych rzędu 2 tylko-meta
  `fn<i: meta X>() -> E(...)` konkretyzowane przez jawną aplikację termu
  `law(j)`, odrzucając jednocześnie deklaracje z atrybutami wymagającymi jawnej
  semantyki); `verum-source-finite/1` sprawdza kontrakty całkowitego skończonego fragmentu źródłowego.
- **Dokładne powiązanie ze źródłem**: każdy `SourceReport` wiąże skrót SHA-256
  pełnych bajtów źródła, dokładny zakres (span) UTF-8 deklaracji, tożsamość elaboratora
  oraz osadzone `Report` i `Judgment` profilu `verum-native/1`
  (`SourceOutcome`: `Verified`, `Rejected`, `Unsupported`, `Inconclusive`,
  `Unavailable`).
- **Izolacja pozaprocesowa i ograniczone dekodowanie raportu**: niezaufane żądania
  źródłowe działają w ograniczonym procesie roboczym (`WORKER_LIMITS`,
  binarium `verum-source-replay`), a nie wewnątrz procesu serwera lub IDE.
  Wywołujący dekodują i walidują wyjście workera przez `SourceReport::decode_for(&bytes, &request)`
  (lub `SourceReport::decode_bounded` + `validate_for`), co wykonuje
  iteracyjne sprawdzenie koperty JSON ze stosem `O(1)` (`REPORT_JSON_NESTING_LIMIT`) i
  egzekwuje ograniczenia strukturalne `AdmissionLimits` — obsługując poprawne raporty dowodowe
  głębsze niż 128 kontenerów JSON na zwykłych stosach — przed weryfikacją profilu,
  deklaracji, skrótów źródła/zakresu, tożsamości elaboratora oraz spójności z natywnym weryfikatorem.
- **Limit zakresu**: żaden z profili źródłowych nie certyfikuje obniżania kompilatora,
  wykonania kodu bajtowego ani generowania kodu natywnego.

Dla grafu dowodów Pi/Id polecenie `verum-source-replay --modules-review` proponuje cel do oceny. Zatwierdzony cel przechowuj oddzielnie od danych wejściowych. Polecenie `verum-source-replay --modules-replay approved.json` porównuje z nim cały graf importów i przekazuje każdy zamknięty sąd do programu `verum-proof` w tym samym katalogu. Sama propozycja nie potwierdza twierdzenia.

## Rachunek CoreTerm {#the-coreterm-calculus}

Oba języki termów pełnią odmienne role:

- **`proof_checker::Term`** wykorzystuje indeksy de Bruijna, wyrażenia poziomów
  uniwersów, funkcje i pary zależne, typy identycznościowe, refleksyjność
  oraz eliminator transportu indeksowany punktami końcowymi. Przenosi również kompletne
  deklaracje typów danych pierwszego rzędu z zależnymi polami i indeksami, własnościowymi
  konstruktorami, indukcją indeksowaną oraz sprawdzonymi definicjami lokalnymi. Nie zawiera żadnych arbitralnych konstruktorów `Axiom`, SMT, uściśleń ani konstruktorów kubicznych.
- **`term::CoreTerm`** to szersza reprezentacja z nazwanymi wiązaniami używana przez
  infrastrukturę elaboracji i weryfikacji. Reprezentuje ona również
  uściślenia, operacje kubiczne, ilorazy, typy indukcyjne, modalności oraz
  zarejestrowane aksjomaty. Sama obecność konstruktora nie jest dowodem na to, że każde
  użycie w języku powierzchniowym obniża się do minimalnego języka certyfikatów.

Zobacz [referencję reguł termów dowodowych](../verification/trusted-kernel.md),
aby poznać akceptowany fragment. Konsumenci muszą wskazać, którego rachunku używa zapisany
artefakt; nie można ich zamieniać miejscami poprzez samą zmianę etykiety formatu.

## Reguły typowania {#typing-rules}

Minimalny weryfikator certyfikatów zaczyna od pustego kontekstu. Waliduje
zadeklarowany typ, wnioskuje typ termu dowodowego, a następnie sprawdza konwersję.
Poziomy uniwersów i podstawienia zależne są częścią tego sprawdzenia.
Zaakceptowany osąd w kontekście otwartym jest warunkowy względem tego kontekstu; nie
jest domkniętym twierdzeniem, dopóki jego założenia nie zostaną rozładowane lub wyabstrahowane.

Nazwane `verify_full` otrzymuje rejestr aksjomatów; `verify_with_inductives`
otrzymuje ponadto rejestr typów indukcyjnych. Ich granice zaufania obejmują
sprawdzone deklaracje i jawne założenia używane przez te ścieżki. Pomyślny audyt rejestru nie zastępuje
sprawdzenia konkretnego dowodu względem jego kompletnego stwierdzenia.

Dla nazwanego `CoreTerm::Refine` utworzenie wymaga typu bazowego w pewnym uniwersum
oraz otwartego predykatu typu `Prop` w kontekście rozszerzonym o wiązanie uściślenia.
Weryfikator normalizuje wywnioskowany typ predykatu i niezależnie
egzekwuje ograniczenie głębokości. Zwykła wartość logiczna, wartość danych, typ lub dowód
innego zdania nie może zastąpić samego zdania. Logiczny predykat źródłowy
wymaga przed tą granicą sprawdzonej refleksji do zdania.
Utworzenie stwierdza, że uściślenie jest typem; nie dostarcza żadnego mieszkańca (habitanta)
i nie dowodzi żadnej instancji swojego predykatu. Reguła ta nie rozszerza osobnego
przenośnego rachunku certyfikatów o konstruktor uściślenia.

## Funkcja podstawiania (`substitute`) {#the-substitute-function}

Minimalny weryfikator realizuje unikanie przechwytywania zmiennych poprzez przesunięcia
i podstawianie de Bruijna. Szersza implementacja `CoreTerm` używa
nazwanych wiązań i generowania świeżych nazw. Algorytmy operują na
różnych nośnikach i są testowane osobno.

Test podstawiania może wykryć konkretną wadę implementacji. Pełne
metateoretyczne twierdzenie o zachowaniu typów musiałoby dodatkowo wiązać wszystkie dopuszczalne
dane wejściowe, konteksty i redukcje. Są to różne rodzaje dowodów poprawności.

## Równość definicyjna {#definitional-equality}

Konwersja zależy od wybranego weryfikatora i dostępnego dla niego
środowiska. Szerszy normalizator potrafi rozwijać przezroczyste definicje z rejestru,
gdy otrzyma swój rejestr; nieprzezroczysty aksjomat pozostaje nieprzezroczysty. Zatem
dodanie rejestru może umożliwić równości, których wywołanie bez rejestru nie potrafi
ustalić. Współdzielony kod normalizacji nie czyni punktów wejścia
zamiennymi.

Ograniczony weryfikator może nie zdołać ukończyć konwersji. Konsumenci muszą zachować
ten wynik zasobowy zamiast wnioskować, że zdanie jest fałszywe.
[Profil weryfikacji systemu wiedzy](../verification/knowledge-systems.md)
określa, jak utrzymywać to rozróżnienie w zapisanych dowodach weryfikacyjnych.

## `AxiomRegistry` {#axiomregistry}

Rejestr przechowuje nazwane deklaracje, zadeklarowane typy oraz przypisanie do
frameworku. Przezroczyste definicje i nieprzezroczyste założenia pełnią różne
role: definicja ma ciało do sprawdzenia; postulat rozszerza to, co wolno
założyć. Odniesienie bibliograficzne opisuje pochodzenie założenia,
a nie term dowodowy ustanawiający to założenie.

Klasyfikacja profilu fundamentu może ujawnić zadeklarowane niezgodności
i nierozwiązane cytowania. Nie dowodzi jednak względnej niesprzeczności ani
nie konstruuje wiernej interpretacji między dowolnymi fundamentami.

## Certyfikat SMT {#the-smt-certificate}

`SmtCertificate` przechowuje wersję koperty, tożsamość backendu, bajty śladu,
skrót zobowiązania i metadane diagnostyczne. Wykonywalne jądro waliduje
kopertę przed zgłoszeniem `UnsupportedSmtCertificate`: nieprzezroczyste wyjście solvera
nie ma sprawdzonej rekonstrukcji i nie może wytworzyć świadka aksjomatu ani dowodu.
Uszkodzone koperty zachowują swoje konkretne błędy walidacji.

`replay_smt_cert_with_obligation` dodatkowo porównuje dostarczony oczekiwany
skrót przed odrzuceniem nieobsługiwanego dowodu. Wykrywa to kopertę pochodzącą z
innego zobowiązania; zgodny skrót nie jest ani dowodem, ani pozwoleniem na
przyjęcie wyniku solvera. Oczekiwany skrót musi pochodzić z konsumującego celu,
a nie z samego certyfikatu.

Przyjęcie wymaga sprawdzonej rekonstrukcji reguła po regule lub zweryfikowanej procedury
decyzyjnej zastosowanej do dokładnego zobowiązania. Diagnostyka i ślady solvera pozostają
przydatnym materiałem do analizy, ale nie są minimalnymi wyprowadzeniami `.vproof`.
Abstrakcyjny spis reguł rejestruje `K_Smt` jako `Unsupported` i wyklucza go
z eksportowanych reguł wnioskowania oraz agregatów twierdzeń. W `verum_kernel::verdict`
inspekcje strukturalne, audyty manifestów oraz sprawdzenia cytowań zgłaszają
`VerificationVerdict::StructuralOnly` — wyraźnie oddzielone od
`VerificationVerdict::Discharged` — dzięki czemu obserwacje diagnostyczne nigdy nie nadają
autorytetu rozładowania twierdzenia.

## Wyliczenie bazy zaufania (TCB) {#tcb-enumeration}

Dla domkniętego minimalnego certyfikatu granica wykonania obejmuje
wybrany weryfikator, dekoder certyfikatu, zestaw narzędzi/środowisko uruchomieniowe hosta oraz maszynę.
Granica znaczenia obejmuje dodatkowo zgodność między
`claimed_type` a zamierzonym stwierdzeniem użytkownika.

Szersze ścieżki dodają własne założenia: rejestry, atestacje solverów,
założenia obcych dowodów lub semantykę kompilacji. Należy zachować te zależności
przypisane do wyniku. Samohosting (self-hosting) zmienia język implementacji;
sam w sobie nie usuwa zaufania do kompilatora ani nie dowodzi niesprzeczności.

`KernelV0Kernel` wywołuje bezpośredni weryfikator certyfikatów przed inspekcją
swojego manifestu rozruchowego i zadeklarowanych wymagań metateoretycznych. Wnosi zatem
kontrole polityki, a nie niezależny trzeci algorytm sprawdzania termów.
Zobacz [weryfikację różnicową](../verification/two-kernel-architecture.md).

## Pokrycie testami {#test-coverage}

Uruchamiane z repozytorium języka Verum:

```bash
cargo test -p verum_proof
cargo test -p verum_source_proof
cargo test -p verum_kernel --lib
verum audit --proof-term-library --format json
verum audit --differential-kernel --format json
```

Polecenia audytu używają pliku binarnego `verum` z wybranej ścieżki. Należy zapisać jego
tożsamość oraz dołączyć do raportu kontrole pozytywne i odrzucające. Pomyślny przebieg
zestawu testów dostarcza dowodu dla sprawdzonych przypadków; czysty manifest lub zgodność
między weryfikatorami nie jest dowodem poprawności pełnej implementacji.

## Zobacz także {#see-also}

- [Profil weryfikacji systemu wiedzy](../verification/knowledge-systems.md)
  — odtwarzalne sprawdzenia i kontrakt integracji z Noesis.
- [Zaufany weryfikator termów dowodowych](../verification/trusted-kernel.md)
  — reguły, język certyfikatów i ograniczenia.
- [Weryfikacja przez zewnętrzny dowodziciel](./external-prover-verification.md)
  — co potwierdza akceptacja przez zewnętrzne narzędzie.
- [Potok weryfikacji](./verification-pipeline.md)
  — integracja po stronie kompilatora.
