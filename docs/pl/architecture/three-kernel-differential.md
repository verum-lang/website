---
sidebar_position: 12
title: Weryfikacja różnicowa trzech jąder
description: "Bramka N-kierunkowej zgodności nad kanonicznym zestawem 24 certyfikatów: Slot A (dwukierunkowy proof_checker + WHNF), Slot B (proof_checker_nbe — normalizacja przez ewaluację), Slot C (weryfikator sterowany manifestem kernel_v0). Dwa algorytmy sprawdzania termów oraz nakładka polityki bezpośredniego weryfikatora są porównywane certyfikat po certyfikacie; rozbieżność powoduje niepowodzenie audytu."
locale: "pl"
canonicalId: "architecture/three-kernel-differential"
canonicalSha256: "de39b92c1c53c450"
slug: "/pl/docs/architecture/three-kernel-differential"
---

# Weryfikacja różnicowa trzech jąder {#three-kernel-differential}

> Status: krytyczna bramka CI. Kanoniczny zestaw 24 certyfikatów jest
> uruchamiany przez trzy zarejestrowane wewnątrzprocesowe sloty weryfikacyjne przy
> każdym wydaniu; niezgodność werdyktów w dowolnej parze powoduje niepowodzenie audytu.

## Szybki start {#quick-start}

Zweryfikuj prostą tożsamość arytmetyczną rozdzielności, którą wszystkie trzy jądra różnicowe sprawdzają jednolicie:

```verum
/// Distributive identity verified uniformly by the differential kernel battery.
theorem mul_two_as_add(n: Int)
    requires n >= -10000 && n <= 10000
    ensures n * 2 == n + n
{
    proof by auto
}

fn main() {
    assert_eq(21 * 2, 21 + 21);
    print(f"three-kernel differential ok: 21 * 2 = {21 * 2}");
}
```

## 1. Dlaczego ta bramka istnieje {#1-why-this-gate-exists}

Audyt schematu jądra inwentaryzuje 38 reguł. Zewnętrzne odtwarzanie sprawdza
podzbiór zakodowany przez każdy wybrany dowodziciel. [Weryfikacja przez zewnętrzny dowodziciel](./external-prover-verification.md)

Różnicowa bramka weryfikatora Lean sprawdza **werdykty jądra czasu wykonania
względem niezależnej reimplementacji w Lean
między językami**
([differential-lean-checker](./differential-lean-checker.md)).

Żadna z tych bramek nie odpowiada na pytanie:

> *Czy poszczególne wewnątrzprocesowe implementacje jądra są spójne
> ze sobą nawzajem?*

Zaufana baza (`crates/verum_proof/src/proof_checker.rs`, reeksportowana
przez `verum_kernel`, zob. [Granice zaufania jądra](./trusted-kernel.md)) wykonuje
dwukierunkowe sprawdzanie typów z jawnym podstawianiem + WHNF.
Rejestr zawiera również dwa dodatkowe sloty weryfikacyjne:

* **`proof_checker_nbe.rs`** (`crates/verum_proof/src/proof_checker_nbe.rs`) —
  Normalizacja przez ewaluację (Normalisation by Evaluation). Semantyczna ewaluacja oparta na domknięciach +
  cytowanie indeksowane poziomem (level-indexed quote). Inny algorytm; ta sama relacja wejścia/wyjścia.
* **weryfikator manifestu `kernel_v0`** — zakotwicza się na strukturalnym
  werdykcie zaufanej bazy, a następnie wykonuje **ortogonalne** sprawdzenia
  metapoprawności (meta-soundness): każda reguła `kernel_v0` musi być czysta audytowo,
  ślad metapoprawności musi mieścić się w `ZFC + 2 strongly-inaccessibles`,
  a każda ścisła funkcja wbudowana (strict-intrinsic) przypisana do reguły musi rozdysponowywać pozytywnie przez
  kanoniczny rejestr.

Slot B może ujawnić defekty sprawdzania termów w Slocie A, ponieważ jego algorytm
ewaluacji jest inny. Slot C wywołuje Slot A, a następnie dodaje kontrole polityki;
dzieli więc każdy werdykt dotyczący termu z tego wywołania. Zgodność między tymi trzema slotami
nie stanowi zatem trzech niezależnych wyprowadzeń. Algorytmy termowe współdzielą ponadto składnię oraz pomocniki poziomów uniwersów.

Zobacz [§4](#4-bug-class-this-gate-is-designed-to-catch), aby poznać
reprezentatywną klasę błędów ujawnianą przez ten projekt.

## 2. Trzy jądra {#2-the-three-kernels}

| Slot | Algorytm |
|------|----------|
| **A** | Dwukierunkowe sprawdzanie typów z jawnym podstawianiem + WHNF (`proof_checker.rs`). Zaufana baza. |
| **B** | Normalizacja przez ewaluację z domknięciami + cytowaniem indeksowanym poziomem (`proof_checker_nbe.rs`). Strukturalnie odmienny od Slotu A. |
| **C** | Sterowany manifestem weryfikator metapoprawności (`kernel_v0`). Zakotwicza się na werdykcie strukturalnym Slotu A, a następnie przechodzi rejestr reguł rozruchowych, zapewniając czystość audytową + ślad metapoprawności + dyspozycję ścisłych funkcji wbudowanych. |

Domyślny `KernelRegistry` rejestruje wszystkie trzy. Nowy slot musi określić swój rachunek, zależności zaufania oraz zachowanie
wobec kompletności, zanim będzie mógł sensownie dołączyć do porównania.

## 3. Zestaw kanoniczny {#3-the-canonical-battery}

Pojedyncza biblioteka 24 certyfikatów — rejestr zestawu kanonicznego — jest
źródłem prawdy dla **każdego** audytu różnicowego jądra.
Zarówno ta bramka, jak i `--differential-lean-checker` z niej korzystają;
ta pierwsza uruchamia ją przez Sloty A / B / C, a druga przez jądro
Rusta + plik wykonywalny Lean ReferenceChecker. Jeden zestaw, dwie
bramki, komplementarne pokrycie.

Zestaw obejmuje:

| Sekcja | Identyfikatory certyfikatów | Weryfikowane reguły jądra |
|--------|-----------------------------|---------------------------|
| Tworzenie uniwersów | `univ-0-in-1`, `univ-5-in-6`, `univ-mismatch` | T-Univ + granica szczytu wieży uniwersów |
| Odczyt zmiennej | `var0-empty-ctx-fails` | T-Var (negatywny) |
| Identyczność | `id-at-univ0`, `id-at-univ0-wrong-claim`, `id-at-univ3`, `id-arrow` | T-Lam-Intro + T-Var |
| Identyczność polimorficzna | `poly-id-shape`, `nested-lam-correct` | T-Lam-Intro + T-Var (głębokość 2) |
| Tworzenie Pi | `pi-univ-univ`, `pi-takes-max`, `high-pi`, `nested-pi` | T-Pi-Form |
| Aplikacja | `app-domain-mismatch`, `app-non-function`, `nested-app-domain-mismatch` | T-App-Elim |
| Granica przepełnienia uniwersów | `defect-2-univ-max-overflows`, `defect-2-univ-max-minus-one-ok` | Odrzucenie `Universe(u32::MAX)` + furtka szczytu wieży |
| Walidacja deklarowanego typu | `defect-4-claimed-is-value` | `claimed_type` samo musi być typem |
| Funkcja stała | `const-fn` | T-Lam-Intro głębokość 2 |
| Głębokie wiązanie | `deep-var` | T-Var głębokość 3 |
| η-redeks | `eta-via-id-application` | T-Conv przez η |
| Niezgodność typów | `id-claimed-as-universe` | T-Conv (negatywny) |

Razem: 24 certyfikaty. Dodanie nowego wpisu utrwala regresję dla każdego
jądra — certyfikat przepływa automatycznie przez Sloty A / B / C oraz przez
Lean ReferenceChecker.

## 4. Klasa błędów wykrywana przez tę bramkę {#4-bug-class-this-gate-is-designed-to-catch}

Wzorzec różnicowy wychwytuje błędy algorytmiczne widoczne dopiero wtedy, gdy
dwa strukturalnie różne jądra nie zgadzają się co do tego samego wejścia.
Dwa reprezentatywne przypadki wykryte przez tę bramkę:

1. **Przepełnienie uniwersum na szczycie wieży.** Jądro NbE (Slot B)
   akceptowało `Universe(u32::MAX) : Universe(0)`, ponieważ jego gałąź
   `Term::Universe(n)` używała naiwnej arytmetyki `n + 1`, zawijając wartość
   do 0 w kompilacjach release — podczas gdy jądro dwukierunkowe (Slot A)
   poprawnie je odrzucało. Oba jądra kierują teraz tę operację przez
   `Level::checked_succ`, zwracając `None` (→ `UniverseOverflow`),
   gdy konkretny nośnik osiągnie `u32::MAX`. Nośniki symboliczne
   (`Var`/`Succ`/`Max`) są nieograniczone, więc przepełnienie jest niemożliwe z konstrukcji.

2. **Aplikacja na głowie niebędącej funkcją.** Jądro NbE akceptowało
   `App(Universe(MAX-1), x) ≡ Universe(MAX-1)`, ponieważ gałąź awaryjna
   `apply_value` po cichu gubiła aplikację. Slot A odrzucał to
   przez `NotAFunction`; ciche zapadnięcie w Slocie B dawało
   fałszywą akceptację. Naprawiono to przez wprowadzenie `Neutral::NStuck(Box<Value>)`:
   głowy niebędące funkcjami są opakowywane jako `NApp(NStuck(f), x)`, dzięki czemu `def_eq` widzi
   aplikację strukturalnie i nigdy nie utożsamia `App(stuck, x)`
   z samym `stuck`. Ta sama bramka opakowuje teraz `Fst`/`Snd` oraz
   `J(_, _, scrutinee)` dla niekanonicznych wartości badanych (scrutinee).

W obu przypadkach błąd trafiłby po cichu do kompilacji release NbE.
Bramka różnicowa wykryła je przy pierwszym uruchomieniu przeciwko
kanonicznemu zestawowi; oba przypadki brzegowe są teraz utrwalone jako testy
regresyjne + niezmienniki property-fuzz.

## 5. Uruchamianie lokalne {#5-running-locally}

```bash
# Domyślnie — uruchamia wszystkie trzy jądra, wypisuje macierz werdyktów per certyfikat.
verum audit --differential-kernel

# Wyjście JSON do konsumpcji maszynowej. Raport zapisywany jest do
# target/audit-reports/differential-kernel.json.
verum audit --differential-kernel --format json
```

Brak zależności zewnętrznych — wszystkie trzy jądra wykonują się wewnątrz procesu w Ruście.

## 6. Integracja w CI {#6-wiring-in-ci}

Część `verum audit --bundle` (zbiorczego audytu).

```yaml
- name: Three-kernel differential
  run: verum audit --differential-kernel
```

Tryb awarii w CI: raport wymienia każdy niezgodny certyfikat wraz ze
wskazaniem, które jądra go zaakceptowały, a które odrzuciły. Postępowanie diagnostyczne:

1. Odczytaj `term` oraz `claimed_type` certyfikatu z pliku
   `crates/verum_kernel/src/canonical_battery.rs`.
2. Przejdź krokowo przez niezgodne jądra niezależnie. Każde jądro ma
   własny punkt wejścia `verify`; zaznacz zawodzący krok redukcji.
3. Błąd leży po stronie jądra, które generuje *nieprawidłowy* werdykt według reguł
   typowania w `crates/verum_kernel/src/proof_tree.rs` oraz
   `crates/verum_proof/src/proof_checker.rs`.

## 7. Utrzymanie {#7-maintenance}

Podczas **dodawania certyfikatu** do zestawu kanonicznego:

1. Dopisz `CanonicalCert::accept(id, term, claimed_type)` (lub
   `::reject(...)`) do funkcji `canonical_battery()` w
   `crates/verum_kernel/src/canonical_battery.rs`. Każdy certyfikat przenosi swój
   oczekiwany wynik w polu `expected_outcome: ReplayOutcome`
   (`ReplayOutcome::Accepted`, `ReplayOutcome::Rejected` itp.), dzięki czemu
   nie trzeba utrzymywać równoległej tabeli werdyktów w synchronizacji.
2. Uruchom `verum audit --differential-kernel` oraz
   `verum audit --differential-lean-checker`. Obie bramki muszą
   osiągnąć jednomyślną zgodność, a testy poprawności per jądro
   muszą zgadzać się z `cert.expected_outcome` przed scaleniem.

Podczas **wykrycia rozbieżności między jądrami**:

1. Przeanalizuj raport, aby zobaczyć, *który* slot się nie zgadza.
2. Porównaj werdykt Slotu A z regułami typowania —
   Slot A stanowi zaufaną bazę, więc powinien mieć rację, o ile same
   reguły typowania nie uległy zmianie.
3. Napraw błędnie działający slot i udokumentuj klasę defektu w
   komentarzach zestawu kanonicznego oraz testach jednostkowych jądra.
4. Potwierdź, że rozbieżność przeszła w jednomyślną zgodność.

## 8. Odsyłacze {#8-cross-references}

- [Zaufane jądro](./trusted-kernel.md) — Slot A.
- [Różnicowy weryfikator Lean](./differential-lean-checker.md) —
  międzyjęzykowe dopełnienie (jądro zaufanej bazy ↔ Lean
  ReferenceChecker nad tym samym zestawem kanonicznym).
- Informacje o pokryciu eksportowanych schematów reguł per backend znajdują się w dokumencie [Weryfikacja przez zewnętrzny dowodziciel](./external-prover-verification.md).
- [Powierzchnia CLI `verum audit`](../tooling/cli.md#kernel-soundness-band-13-gates)
  — pełna tabela flag audytowych.
