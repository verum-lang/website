---
sidebar_position: 6
title: "kernel_v0 — metateoria rozruchowa Verum"
description: "Opisy reguł rozruchowych po stronie Verum, ich manifest oraz granica między polityką audytu a wykonywalnym, samohostowanym weryfikatorem."
slug: "/pl/docs/verification/kernel-v0"
locale: "pl"
canonicalId: "verification/kernel-v0"
canonicalSha256: "978379269049e3f3"
---

# `kernel_v0` — metateoria rozruchowa Verum {#kernelv0-verum-s-bootstrap-meta-theory}

`kernel_v0` to **językowe (w Verum) odbicie** weryfikatora termów dowodowych
z bazy zaufanej implementacji hosta. Znajduje się w `core/verify/kernel_v0/` i
dostarcza ręcznie audytowalny opis 10 reguł wykorzystywany przez manifest
rozruchowy oraz jego audyty. Jego istnienie nie dowodzi poprawności żadnej
innej reguły jądra ani istnienia samohostowanej implementacji sprawdzającej.

Celem architektonicznym jest wykonywalny weryfikator w Verum z weryfikowalnym
łańcuchem rozruchowym. Obecna pozycja w rejestrze to wrapper w Rustcie:
wywołuje on weryfikator bezpośredni, a następnie sprawdza manifesty reguł i
politykę. Samohostowanie wymaga dodatkowej implementacji oraz argumentu o
zaufaniu do kompilacji.

Opis trzyczęściowej warstwowej architektury reguł znajduje się w dokumencie
[Zaufane jądro](./trusted-kernel.md). Opis trójjądrowego testowania różnicowego
— w tym `kernel_v0` jako trzeciej pozycji algorytmicznej — znajduje się w
dokumencie [Architektura trójjądrowa](./two-kernel-architecture.md).

## Szybki start {#quick-start}

Zweryfikuj minimalny lemat o zachowaniu porządku sprawdzany czysto w ramach granicy zaufania jądra:

```verum
/// Minimal kernel-level equality witness discharged cleanly by the verifier.
theorem add_one_preserves_order(a: Int, b: Int)
    requires a <= b && a >= -10000 && b <= 10000
    ensures a + 1 <= b + 1
{
    proof by auto
}

fn main() {
    assert(4 + 1 <= 9 + 1);
    print("kernel-v0 order preservation verified");
}
```

## 1. Obraz architektoniczny {#1-the-architectural-picture}

```text
Opisy reguł po stronie Verum → manifest rozruchowy i cytowania
                                           ↓
.vproof → bezpośrednie Certificate::verify → sprawdzenia manifestu/polityki
                                           ↓
                              werdykt pozycji kernel_v0 w rejestrze
```

Manifest klasyfikuje reguły jako rozliczone strukturalnie, przypisane do
ramy pojęciowej (framework) albo obciążone zaległym zobowiązaniem. Pusta lista
zaległych IOU jest własnością tej klasyfikacji. Nie oznacza ona, że każdy
cytowany wynik został odtworzony jako dowód lokalny ani że z samej listy
wynika poprawność implementacji.

## 2. 10 reguł minimalnych {#2-the-10-minimal-rules}

| Reguła | Plik | Status | Opis |
|--------|------|--------|------|
| K-Var | `rules/k_var.vr` | Proved | Odczyt zmiennej z kontekstu: `Γ, x:A ⊢ x : A` |
| K-Univ | `rules/k_univ.vr` | Proved | `Universe(l) : Universe(succ l)` — stratyfikacja uniwersów, polimorficzna względem wyrażeń poziomów (`Concrete`/`Var`/`Succ`/`Max`) |
| K-Pi-Form | `rules/k_pi_form.vr` | DischargedByFramework (mathlib4) | Formowanie typu Π: `(A:U(n)) → (B:U(m))` w `U(max(n,m))` |
| K-Lam-Intro | `rules/k_lam_intro.vr` | DischargedByFramework (mathlib4) | Wprowadzenie λ: typ ciała pod wiązaniem daje typ Π |
| K-App-Elim | `rules/k_app_elim.vr` | DischargedByFramework (mathlib4) | Eliminacja aplikacji + podstawianie |
| K-Beta | `rules/k_beta.vr` | DischargedByFramework (mathlib4) | β-redukcja `(λx.M) N ⤳ M[N/x]` zachowuje typ |
| K-Eta | `rules/k_eta.vr` | DischargedByFramework (lean4_stdlib) | η-równoważność `λx.(f x) ≡ f`, gdy `x ∉ FV(f)` |
| K-Sub | `rules/k_sub.vr` | DischargedByFramework (mathlib4) | Podtypowanie (kumulatywność uniwersów) |
| K-FwAx | `rules/k_fwax.vr` | Proved | Dopuszczenie aksjomatu świadome podstaw logicznych (tylko Prop) |
| K-Pos | `rules/k_pos.vr` | Proved | Sprawdzenie dodatniości (Berardi 1998 — brak dodatniości ⇒ ⊥) |

Dziesięcioregułowy manifest rozruchowy stosuje własny `DischargeStatus`.
Cztery reguły klasyfikuje jako rozliczone strukturalnie, a sześć jako
`DischargedByFramework`. Etykieta ta rejestruje cytowanie. Osobny inwentarz
schematów reguł jądra używa `UnverifiedFrameworkReference` dla niezweryfikowanych
cytowań oraz jawnie śledzi brakujące sądy modelu.
[Aksjomaty ramowe](./framework-axioms.md#the-iou-axiom-registry-kernel-rule-trust-extension)

Bramka audytu `verum audit --kernel-v0-roster` przechodzi po manifeście i
potwierdza, że każda reguła ma odpowiadający jej plik `.vr`. Rozbieżność między
manifestem a systemem plików powoduje błąd kompilacji.

## 3. Baza zaufania — co czyta audytor {#3-trust-base-what-the-auditor-reads}

Baza zaufania jest na tyle mała, że audytor może ją przeczytać od początku do
końca:

| Składnik | Udział w zaufaniu |
|---|---|
| Moduł `proof_checker` | Weryfikator rozszerzonego CoC (Π/Σ/Id, indeksowanych typów indukcyjnych pierwszego rzędu oraz przezroczystych definicji lokalnych z polimorfizmem uniwersów) — 17 reguł, dwukierunkowe `infer` + `check` |
| Kod źródłowy Verum `kernel_v0/` | Ręcznie audytowalne odbicie 10 reguł; jeden plik na regułę plus lematy poprawności |
| Weryfikator manifestu | Strukturalne sprawdzenie typów + czystość audytowa manifestu + ślad metapoprawności + ścisła dyspozycja intrinseków per reguła |

Opisy po stronie Verum czynią sądy i zobowiązania możliwymi do inspekcji w
samym języku. Pełne twierdzenie o samohostowaniu wymaga ponadto uruchomienia
weryfikatora, zachowania własności przez jego kompilator oraz jawnego łańcucha
zaufania rozruchowego. Sama zmiana języka implementacji nie rozlicza tych
zobowiązań.

## 4. Rola w jądrze różnicowym {#4-the-differential-kernel-role}

`kernel_v0` stanowi **trzecią pozycję** w `verum audit --differential-kernel`:

| Pozycja | Implementacja | Status |
|---------|---------------|--------|
| 1 | `proof_checker` (Algorytm A — dwukierunkowy + WHNF) | aktywna |
| 2 | `proof_checker_nbe` (Algorytm B — NbE) | aktywna |
| 3 | `KernelV0Kernel` (Algorytm C — weryfikator sterowany manifestem korzystający z manifestu źródłowego Verum `kernel_v0/`) | aktywna |

Niezmiennik bramki różnicowej wzmacnia gwarancje: każdy certyfikat jest
porównywany pomiędzy wybranymi pozycjami rejestru. Trzecia pozycja zależy od
pierwszej; niezgodności wymagają inspekcji zarówno wyników sprawdzania termów,
jak i wyników polityki.

## 5. Układ plików {#5-the-file-layout}

```text
core/verify/kernel_v0/
├── README.md                 ← przegląd architektoniczny
├── mod.vr                    ← agregator modułu
├── core_term.vr              ← typ indukcyjny CoreTerm (odzwierciedla proof_checker::Term)
├── context.vr                ← Context (stos typów indeksowany metodą de Bruijna)
├── judgment.vr               ← sąd Γ ⊢ t : T (poprawność typowania)
├── soundness.vr              ← lemat poprawności najwyższego poziomu
├── rules/
│   ├── k_var.vr              ← K-Var
│   ├── k_univ.vr             ← K-Univ
│   ├── k_pi_form.vr          ← K-Pi-Form
│   ├── k_lam_intro.vr        ← K-Lam-Intro
│   ├── k_app_elim.vr         ← K-App-Elim
│   ├── k_beta.vr             ← K-Beta
│   ├── k_eta.vr              ← K-Eta
│   ├── k_sub.vr              ← K-Sub
│   ├── k_fwax.vr             ← K-FwAx
│   └── k_pos.vr              ← K-Pos
└── lemmas/
    ├── README.md             ← przegląd lematów
    ├── mod.vr                ← agregator lematów
    ├── beta.vr               ← konfluencja β (lemat Newmana)
    ├── eta.vr                ← konfluencja η
    ├── sub.vr                ← zwrotność i przechodniość podtypowania
    ├── subst.vr              ← lemat o podstawianiu
    └── cartesian.vr          ← kartezjańskie domknięcie kontekstów
```

Każdy plik jest czytelnym dla człowieka kodem źródłowym w Verum.

## 6. Szczegółowość poszczególnych reguł — przykład praktyczny `K-Var` {#6-per-rule-verbosity-k-var-worked-example}

Reprezentatywny plik (`rules/k_var.vr`) dostarcza:

- Sąd: `Γ ⊢ Var(n) : Γ[n]` dla poprawnie uformowanego kontekstu.
- Kodowanie w Verum `introduce_var` (zdefiniowane w `judgment.vr` i
  ponownie wyeksportowane przez `rules/k_var.vr`), zwracające `Maybe<Derivation>` —
  wyprowadzenie zmiennej, gdy odczyt się powiedzie, oraz `None` w przeciwnym razie.
- Arytmetyczne twierdzenie o poprawności granic indeksów `k_var_sound`
  (`requires i < depth ensures 0 <= depth - 1 - i && depth - 1 - i < depth`),
  opatrzone adnotacjami `@verify(formal)` oraz `@kernel_discharge("kernel_var_strict")`
  i rozliczone przez `proof by auto;`.

Każdy z 10 plików reguł ma tę samą strukturę — sąd + kodowanie + lemat +
rozliczenie albo założenie (`admit`). Audytorzy czytają plik od początku do
końca bez zewnętrznych zależności.

## 7. Odczyt rejestru rozruchowego {#7-reading-the-bootstrap-roster}

Polecenie `verum audit --kernel-v0-roster --format json` wypisuje dla każdego
wpisu manifestu nazwę reguły, symbol lematu, plik źródłowy oraz status
rozruchowy. Wiersze sklasyfikowane jako `discharged_by_framework` zawierają
ponadto ścieżkę lokalnego lematu, identyfikator ramy pojęciowej oraz cytowanie
źródłowe. Audyt sprawdza rejestr względem plików źródłowych. Sprawdzenie
cytowanego dowodu oraz jego odpowiedniości wobec reguły rozruchowej wymaga
odrębnego materiału dowodowego.

## 8. Dlaczego osobne odbicie po stronie Verum {#8-why-a-separate-verum-side-mirror}

Odbicie to uwidacznia zamierzone sądy, ich zależności oraz prezentację na
poziomie kodu źródłowego. Wspiera sprawdzanie dryfu manifestu i zapewnia
interfejs dla przyszłego wykonywalnego weryfikatora w Verum.

Istniejąca bramka różnicowa porównuje algorytm bezpośredni oraz NbE; jej pozycja
rozruchowa dodaje sprawdzenia manifestu tego odbicia, jednocześnie ponownie
wykorzystując werdykt bezpośredni. Jest to użyteczna infrastruktura audytowa z
wyraźnie wyznaczoną granicą, a nie dowód na to, że druga implementacja już działa
w Verum.

## 9. Odsyłacze {#9-cross-references}

- [Zaufane jądro](./trusted-kernel.md) — trójwarstwowa architektura reguł.
- [Architektura trójjądrowa](./two-kernel-architecture.md) — warstwa różnicowa,
  w której `kernel_v0` jest zarejestrowane jako trzecia pozycja algorytmiczna
  (Algorytm C).
- [Wieża refleksji](./reflection-tower.md) — warstwa metapoprawności ponad
  jądrami.
- [Bramki poprawności](./soundness-gates.md) — formalizacja na poziomie
  predykatów.
- [Protokół audytu](../architecture-types/audit-protocol.md) — bramki
  `--kernel-v0-roster` oraz `--soundness-iou`.
