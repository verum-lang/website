---
sidebar_position: 11
title: Różnicowy weryfikator Lean
description: "Bramka zgodności certyfikat po certyfikacie między jądrem zaufanej bazy języka Verum a niezależnym plikiem wykonywalnym Lean (verum_replay_checker). Przez oba narzędzia przepuszczana jest kanoniczna bateria 24 certyfikatów; werdykty dla każdego certyfikatu muszą być zgodne. Podczas gdy trójdowodowe odtwarzanie weryfikuje kształt metateorii eksportu poprawności, ta bramka sprawdza jądro operacyjne — te same decyzje akceptacji i odrzucenia co w niezależnej reimplementacji."
locale: "pl"
canonicalId: "architecture/differential-lean-checker"
canonicalSha256: "2e7fe02fbe49530e"
slug: "/pl/docs/architecture/differential-lean-checker"
---

# Różnicowy weryfikator Lean {#differential-lean-checker}

> Status: nośna bramka CI. Kanoniczna bateria 24 certyfikatów jest
> uruchamiana przez jądro zaufanej bazy oraz Lean ReferenceChecker przy
> każdym wydaniu; niezgodność werdyktów dla któregokolwiek certyfikatu
> powoduje odrzucenie audytu.

## Szybki start {#quick-start}

Uruchom ograniczone prawo łączności, które niezależne weryfikatory dowodów sprawdzają identycznie wraz z jego sprawdzeniem w czasie wykonania:

```verum
/// Arithmetic symmetry law checked uniformly across independent kernel backends.
theorem add_assoc_bounded(a: Int, b: Int, c: Int)
    requires a >= 0 && a <= 1000 && b >= 0 && b <= 1000 && c >= 0 && c <= 1000
    ensures (a + b) + c == a + (b + c)
{
    proof by auto
}

fn main() {
    let lhs = (11 + 22) + 33;
    let rhs = 11 + (22 + 33);
    assert_eq(lhs, rhs);
    print(f"differential-lean add_assoc verified: {lhs} == {rhs}");
}
```

## 1. Dlaczego ta bramka istnieje {#1-why-this-gate-exists}

Audyt schematów sprawdza zadeklarowany inwentarz reguł i eksportuje
abstrakcyjne osądy typowania. Lean i Coq potrafią odtwarzać wspierane schematy
reguł. Isabelle sprawdza fragment strukturalny. Agda rejestruje inwentarz.
[Weryfikacja zewnętrznymi systemami dowodzenia](./external-prover-verification.md)

Weryfikator różnicowy sprawdza, czy natywny weryfikator i jego odpowiednik
w Lean akceptują lub odrzucają ten sam certyfikat.

Błąd w którymkolwiek z jąder, który nie ujawnia się jako niezgodność kształtu
metateorii — błędne przesunięcie de Bruijna, pominięty przypadek eta,
nieprawidłowe podstawienie, błąd o jeden (off-by-one) w arytmetyce uniwersów —
jest dokładnie takim rodzajem błędu, którego weryfikator metateorii nie potrafi
wychwycić. Nośnym rozwiązaniem jest **uruchomienie tego samego certyfikatu
w obu implementacjach i porównanie werdyktów**.

Tym właśnie jest `--differential-lean-checker`. Zobacz
[§5](#5-bug-class-this-gate-is-designed-to-catch), aby poznać reprezentatywną
klasę błędów ujawnianą przez ten wzorzec projektowy.

## 2. Dwa jądra {#2-the-two-kernels}

| Jądro | Implementacja |
|--------|----------------|
| **Zaufana baza** | Dwukierunkowy weryfikator typów jądra nad rachunkiem `Term` w reprezentacji de Bruijna. Wyrocznia werdyktu. |
| **Referencja w Lean** | Niezależna reimplementacja w Lean 4 (`verification/external/lean/VerumExternalReplay/ReferenceChecker.lean`) nad strukturalnie identycznym ADT `Term`. Odzwierciedla cztery wzmocnione niezmienniki jądra: zupełność η, strażnik przepełnienia uniwersum, limit paliwa dla WHNF oraz walidację deklarowanego typu. |

Obie implementacje zostały napisane niezależnie na podstawie tej samej
specyfikacji reguł typowania (`crates/verum_kernel/src/proof_tree.rs` oraz
`crates/verum_proof/src/proof_checker.rs`) — mogą się różnić wyłącznie wtedy,
gdy w jednej z nich znajduje się błąd.

## 3. Kanoniczna bateria 24 certyfikatów {#3-the-24-cert-canonical-battery}

Bateria
(`canonical_battery()` w `crates/verum_kernel/src/canonical_battery.rs`)
została przygotowana ręcznie tak, aby ćwiczyć każdą nośną ścieżkę jądra, i żyje
w pakiecie jądra jako pojedyncze źródło prawdy: te same 24 certyfikaty
przepływają przez tę bramkę (międzyjęzykowo Rust↔Lean) **oraz** przez
wewnątrzprocesową bramkę N-jądrową
([three-kernel-differential](./three-kernel-differential.md)).
Edycja baterii odbywa się w jednym miejscu; obie bramki automatycznie przejmują
nowe pokrycie.

### Certyfikaty ścieżki akceptacji (15 certyfikatów — oba jądra muszą zaakceptować) {#accept-path-certificates-15-certs-both-kernels-must-accept}

| ID certyfikatu | Term | Deklarowany typ | Ćwiczone reguły jądra |
|---|---|---|---|
| `univ-0-in-1` | `Universe(0)` | `Universe(1)` | T-Univ na najniższym uniwersum |
| `univ-5-in-6` | `Universe(5)` | `Universe(6)` | T-Univ w środku wieży |
| `id-at-univ0` | `λ(_:U(0)). 0` | `Π(_:U(0)). U(0)` | T-Lam-Intro + T-Var na `U(0)` |
| `id-at-univ3` | `λ(_:U(3)). 0` | `Π(_:U(3)). U(3)` | T-Lam-Intro + T-Var na `U(3)` |
| `poly-id-shape` | `λ(A:U(0)). λ(x:A). x` | `Π(A:U(0)). Π(_:A). A` | Polimorficzna identyczność (głębokość 2) |
| `pi-univ-univ` | `Π(_:U(0)). U(0)` | `Universe(1)` | T-Pi-Form |
| `pi-takes-max` | `Π(_:U(2)). U(5)` | `Universe(6)` | T-Pi-Form (`max` z dziedziny/przeciwdziedziny) |
| `defect-2-univ-max-minus-one-ok` | `Universe(u32::MAX - 1)` | `Universe(u32::MAX)` | Górna granica wieży uniwersów |
| `const-fn` | `λ(_:U(0)). λ(_:U(0)). 1` | `Π(_:U(0)). Π(_:U(0)). U(0)` | T-Lam-Intro + odczyt zewnętrznego wiązania |
| `high-pi` | `Π(_:U(2)). U(7)` | `Universe(8)` | T-Pi-Form na wyższym uniwersum |
| `id-arrow` | `λ(_:U(0)). 0` | `Π(_:U(0)). U(0)` | Strzałka identycznościowa na `U(0)` |
| `deep-var` | `λ(A:U(0)). λ(_:A). λ(x:A). x` | `Π(A:U(0)). Π(_:A). Π(_:A). A` | Głęboki odczyt wiązania (głębokość 3) |
| `eta-via-id-application` | `λ(x:U(0)). (λ(y:U(0)). y) x` | `Π(_:U(0)). U(0)` | T-Conv przez redukcję β/η |
| `nested-pi` | `Π(_:U(0)). Π(_:U(0)). U(0)` | `Universe(1)` | Zagnieżdżone T-Pi-Form (głębokość 2) |
| `nested-lam-correct` | `λ(A:U(0)). λ(x:A). x` | `Π(A:U(0)). Π(_:A). A` | Zagnieżdżone T-Lam-Intro (głębokość 2) |

### Certyfikaty ścieżki odrzucenia (9 certyfikatów — oba jądra muszą odrzucić) {#reject-path-certificates-9-certs-both-kernels-must-reject}

| ID certyfikatu | Term | Deklarowany typ | Powód odrzucenia |
|---|---|---|---|
| `univ-mismatch` | `Universe(0)` | `Universe(2)` | Naruszenie T-Univ (przeskakuje poziom uniwersum) |
| `var0-empty-ctx-fails` | `Var(0)` | `Universe(0)` | T-Var niezwiązana zmienna w pustym kontekście |
| `id-at-univ0-wrong-claim` | `λ(_:U(0)). 0` | `Universe(0)` | Niezgodność T-Conv (funkcja zadeklarowana jako `U(0)`) |
| `app-domain-mismatch` | `(λ(_:U(0)). 0) U(5)` | `Universe(0)` | Niezgodność dziedziny T-App-Elim (`U(5)` vs `U(0)`) |
| `app-non-function` | `U(0) U(0)` | `Universe(0)` | T-App-Elim zastosowane do obiektu niebędącego funkcją |
| `defect-2-univ-max-overflows` | `Universe(u32::MAX)` | `Universe(0)` | Dokładny następnik uniwersum nie może zawinąć się do `0` |
| `defect-4-claimed-is-value` | `λ(_:U(0)). 0` | `λ(_:U(0)). 0` | Walidacja `claimed_type`: sam musi być typem |
| `nested-app-domain-mismatch` | `(λ(_:U(0)). 0) ((λ(_:U(0)). 0) U(0))` | `Universe(0)` | Zagnieżdżona niezgodność dziedziny T-App-Elim |
| `id-claimed-as-universe` | `λ(_:U(0)). 0` | `Universe(1)` | Niezgodność T-Conv (funkcja zadeklarowana jako `U(1)`) |

Razem: 24 certyfikaty (15 akceptacji + 9 odrzuceń). Bateria jest domknięta ze
względu na regresje — każdy nowy defekt wykryty w jądrze dodaje wpis
regresyjny do `canonical_battery()`.

## 4. Protokół {#4-the-protocol}

```
    ┌──────────────────────────────────────────────────────────┐
    │   verum audit --differential-lean-checker                │
    └────────────────────┬─────────────────────────────────────┘
                         │
                         ▼
        ┌──────────────────────────────────┐
        │  canonical_battery()             │
        │  → 24 wpisy CanonicalCert        │
        └────────────────────┬─────────────┘
                             │
            ┌────────────────┴────────────────┐
            │                                 │
            ▼                                 ▼
  ┌────────────────────┐           ┌────────────────────┐
  │ jądro zaufanej bazy│           │ Serializacja       │
  │                    │           │ baterii → plik JSON│
  │ Certificate::      │           └─────────┬──────────┘
  │ verify(cert)       │                     │
  │ dla każdego cert.  │                     ▼
  │                    │           ┌────────────────────┐
  │ → Vec<Verdict>     │           │ lake build         │
  └─────────┬──────────┘           │ verum_replay_      │
            │                      │ checker (Lean exe) │
            │                      └─────────┬──────────┘
            │                                │
            │                                ▼
            │                      ┌────────────────────┐
            │                      │ Uruchom Lean exe   │
            │                      │ .lake/build/bin/   │
            │                      │ verum_replay_      │
            │                      │ checker <json>     │
            │                      │ → werdykty JSON    │
            │                      └─────────┬──────────┘
            │                                │
            └───────────────┬────────────────┘
                            ▼
                 ┌──────────────────────┐
                 │ Weryfikacja krzyżowa │
                 │ zgodności pola ok    │
                 │ cert. po certyfikacie│
                 └──────────┬───────────┘
                            │
                            ▼
               ┌──────────────────────────┐
               │ Total: 24, Agreements:   │
               │ 24, Disagreements: 0     │
               └──────────────────────────┘
```

Plik wykonywalny Lean (`verum_replay_checker`) jest celem Lake zdefiniowanym
w `verification/external/lean/lakefile.toml`. Zaprzęg audytowy w Rust
(`load_differential_battery()` w `crates/verum_cli/src/commands/audit.rs`)
buduje go na żądanie (buforując wynik po pierwszej kompilacji), a następnie
wywołuje go ze ścieżką do pliku JSON baterii jako pierwszym argumentem wiersza
poleceń. Wyjście jest czytane ze standardowego wyjścia (stdout), parsowane
i krzyżowo porównywane z werdyktami Rusta.

Werdykty są porównywane wyłącznie po polu `ok : Bool` — znaczniki błędów są
zapisywane do odczytu diagnostycznego, ale **nie** wymaga się ich zgodności
między implementacjami (różne kategorie błędów są kwestią wyboru
implementacyjnego, a nie twierdzeniem o poprawności).

## 5. Klasa błędów, do wykrywania których zaprojektowano tę bramkę {#5-bug-class-this-gate-is-designed-to-catch}

Wzorzec różnicowy wychwytuje rozbieżności algorytmiczne widoczne dopiero wtedy,
gdy dwa strukturalnie różne jądra nie zgadzają się na tym samym wejściu.
Reprezentatywny przypadek w baterii regresyjnej: górna granica wieży uniwersów.
Gdy weryfikator certyfikatów jądra wnioskuje rodzaj (kind) dla `claimed_type`,
`Universe(u32::MAX)` wyzwala `UniverseOverflow` na jego następniku — mimo że
`claimed_type` *jest* poprawnym typem na szczycie wieży uniwersów. Typ `Nat`
w Lean jest nieograniczony, więc naiwna implementacja w Lean akceptuje ten
certyfikat, podczas gdy jądro zaufanej bazy poprawnie go odrzuca.

Rozwiązanie w Verum: weryfikacja certyfikatu traktuje `UniverseOverflow`
z kroku sprawdzania rodzaju jako informację: „`claimed_type` rezyduje na
szczycie wieży uniwersów — nadal jest typem”. Późniejsze sprawdzenie równości
definicyjnej między typem wywnioskowanym a deklarowanym wychwytuje każdą
prawdziwą niezgodność typów w dalszym biegu. Certyfikat graniczny
(`defect-2-univ-max-minus-one-ok`) jest na stałe częścią baterii regresyjnej.

## Ogólne certyfikaty śladów {#general-trace-certificates}

Przenośny weryfikator obsługuje kompletne deklaracje typów danych pierwszego
rzędu, własne konstruktory, zależne pola konstruktorów, rodziny indeksowane,
indukcję zależną oraz sprawdzane definicje lokalne. Dziedziny indeksów tworzą
teleskop zależny; indeksy wyników konstruktorów oraz indeksy pól rekurencyjnych
muszą przejść sprawdzenie względem niego.
`verification/certificates/check_indexed_induction.py` odtwarza ogólne
twierdzenie o długości indeksowanego wektora i odrzuca zmodyfikowane indeksy
lub dowody indukcji. Niezależny weryfikator referencyjny w Lean konsumuje ten
sam zserializowany certyfikat; nie wybiera reguły dowodowej na podstawie nazwy
twierdzenia ani metadanych.

`verification/certificates/generate_conservative_refinement.py` konstruuje
domknięte dowody ogólne dla skończonego wykonywania i zachowania obserwacji.
Kwantyfikują one po typach stanów i akcji, funkcjach przejścia, zależnym od
stanu podnoszeniu akcji oraz projekcji. Przemienność kroku jest wymagana dla
każdej wykonanej dopuszczalnej akcji. Konkluzja zachowuje odwiedzone stany oraz
rozróżnialne wyniki kontynuacji, zatrzymania i odmowy, włączając ładunki
terminalne i ładunki odmowy. Zachowanie obserwacji wymaga dodatkowo punktowej
przemienności obserwacji.

Uruchom sprawdzenie akceptacyjne z katalogu głównego repozytorium Verum:

```bash
cargo build --release -p verum_proof --features process --bin verum-proof
(cd verification/external/lean && lake build verum_replay_checker)
python3 verification/certificates/check_conservative_refinement.py \
  --native target/release/verum-proof \
  --lean verification/external/lean/.lake/build/bin/verum_replay_checker \
  --report conservative-refinement-acceptance.json
```

Narzędzie uruchomieniowe korzysta z rzeczywistego ograniczonego procesu
natywnego oraz niezależnego odtwarzania w Lean. Próby kontrolne modyfikują
stan kontynuacji, klasyfikację wyników, ładunki, dopuszczalność rekurencyjną
oraz świadectwa obserwacji, zachowując oryginalne sformułowanie formalne.
Odrzucenie musi dotrzeć do etapu sprawdzania dowodu; błąd dekodowania lub
wyczerpany budżet zasobów nie liczy się jako udana negatywna próba kontrolna.

Dowody te są warunkowymi prawami wykonywania. Nie dowodzą one jakości uczenia,
przeszukiwania ani wyboru, powszechnej dostępności podniesionego stanu
początkowego ani sposobu implementacji przesłanek przejścia i dostarczania
przez konkretne środowisko uruchomieniowe. Zgodność z niezależnym weryfikatorem
referencyjnym nie stanowi również dowodu poprawności implementacji weryfikatora
w Rust.

## 6. Uruchamianie lokalne {#6-running-locally}

Uruchamiaj polecenia z katalogu głównego repozytorium Verum.
`verification/external/lean/lean-toolchain` wybiera dokładną wersję Lean;
używaj tego przypięcia zarówno do sprawdzeń lokalnych, jak i w CI, zamiast
utrzymywać drugą wersję.


```bash
# Domyślnie — uruchamia jądro zaufanej bazy + Lean exe, raportuje werdykty dla każdego certyfikatu.
verum audit --differential-lean-checker

# Wyjście JSON do przetwarzania maszynowego. Bateria + werdykty Rusta
# zapisywane do target/audit-reports/differential-lean/battery.json;
# werdykty Lean i werdykt końcowy na stdout.
verum audit --differential-lean-checker --format json
```

Wymagania wstępne:
- Lean 4 przez `elan`: <https://leanprover.github.io/get_started/>
- Krok budowania Lake jest przyrostowy: pierwsza kompilacja tworzy
  `verum_replay_checker`, a kolejne uruchomienia wykorzystują zbuforowany plik
  binarny.

## 7. Integracja w CI {#7-wiring-in-ci}

Bramka ta jest częścią `verum audit --bundle` (audytu parasolowego).
Dodaj ją do macierzy GitHub Actions obok trójdowodowego odtwarzania:

```yaml
- name: Differential Lean checker
  run: |
    # elan + lake (required for both gates)
    curl -sSf https://raw.githubusercontent.com/leanprover/elan/master/elan-init.sh \
      | sh -s -- -y --default-toolchain "$(cat verification/external/lean/lean-toolchain)"
    source $HOME/.elan/env
    verum audit --differential-lean-checker
```

Tryb awarii w CI: jeśli jakikolwiek certyfikat wykazuje rozbieżność, zaprzęg
kończy działanie niezerowym kodem wyjścia i wypisuje identyfikatory spornych
certyfikatów wraz z oboma werdyktami. Wzorzec postępowania diagnostycznego to:

1. Odczytaj `term` i `claimed_type` certyfikatu z pliku JSON baterii.
2. Przeanalizuj krokowo obie implementacje (natywny weryfikator przez
   `cargo test -p verum_proof` oraz `cargo test -p verum_kernel canonical_battery -- --nocapture`;
   Lean przez `lake env lean` na `ReferenceChecker.lean`).
3. Jądro, które zwraca *błędny* werdykt zgodnie z regułami typowania w
   `crates/verum_kernel/src/proof_tree.rs` i
   `crates/verum_proof/src/proof_checker.rs`, jest tym, które zawiera błąd.

## 8. Utrzymanie {#8-maintenance}

Podczas **dodawania nowego certyfikatu** do baterii:

1. Dopisz wpis `CanonicalCert::accept(...)` lub `CanonicalCert::reject(...)`
   do `canonical_battery()` w `crates/verum_kernel/src/canonical_battery.rs`.
   Użyj stabilnego identyfikatora w stylu kebab-case na potrzeby przyszłych
   odwołań regresyjnych; `load_differential_battery()` w
   `crates/verum_cli/src/commands/audit.rs` rzutuje bezpośrednio z tego
   jednego źródła prawdy.
2. Uruchom `verum audit --differential-lean-checker` oraz
   `verum audit --differential-kernel`. Zaktualizowana bateria musi osiągnąć
   jednomyślną zgodność przed scaleniem zmian.

Po **wykryciu rozbieżności między jądrami** (tj. gdy bramka zawiodła):

1. Dodaj minimalny certyfikat regresyjny reprodukujący błąd do `canonical_battery()`.
2. Napraw wadliwe jądro (lub jądra) i udokumentuj klasę defektu w komentarzach
   baterii kanonicznej oraz testach jednostkowych jądra.
3. Potwierdź, że certyfikat uzyskuje jednomyślną zgodność we wszystkich weryfikatorach.

## 9. Odsyłacze {#9-cross-references}

- Zakres i założenia generowanych schematów reguł opisano w [Weryfikacja zewnętrznymi systemami dowodzenia](./external-prover-verification.md).
- [Zaufane jądro](./trusted-kernel.md) — TCB, dla którego ta bramka stanowi
  jedną z warstw różnicowej weryfikacji drugą opinią.
- [Interfejs CLI `verum audit`](../tooling/cli.md#kernel-soundness-band-13-gates)
  — pełna tabela flag audytu.
