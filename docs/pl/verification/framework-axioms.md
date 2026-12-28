---
sidebar_position: 7
title: Aksjomaty ramowe
description: "Postulowanie zewnętrznych wyników matematycznych jako zaufanych aksjomatów z jawną atrybucją oraz wyliczanie wynikowej granicy zaufania za pomocą verum audit --framework-axioms."
locale: "pl"
canonicalId: "verification/framework-axioms"
canonicalSha256: "ea2e2a129fcd7a03"
slug: "/pl/docs/verification/framework-axioms"
---

# Aksjomaty ramowe {#framework-axioms}

> Niektóre twierdzenia pochodzą z pozostałych dziedzin matematyki. Verum
> pozwala postulować je jako aksjomaty, zachowując jednocześnie
> **absolutnie jawną** granicę zaufania — każdy wynik zewnętrzny, na
> którym opiera się dowód, pojawia się z nazwy i cytatu w
> `verum audit --framework-axioms` oraz `verum audit --coord`.

## Szybki start {#quick-start}

Utrzymuj założenia dziedzinowe jawnie w klauzulach `requires`, zamiast ukrywać je jako niesprawdzone aksjomaty:

```verum
/// Explicit assumption hygiene: keep every hypothesis visible in `requires` rather than hidden.
theorem guarded_increment(n: Int, cap: Int)
    requires n >= 0 && n < cap && cap <= 1_000_000
    ensures n + 1 <= cap
{
    proof by auto
}

fn step_up(n: Int, cap: Int) -> Int
    requires n >= 0 && n < cap && cap <= 1_000_000
    ensures result <= cap
{
    n + 1
}

fn main() {
    let next = step_up(4, 10);
    assert_eq(next, 5);
    print(f"framework-axioms explicit guard ok: {next}");
}
```

## Dlaczego istnieją aksjomaty ramowe {#why-framework-axioms-exist}

Nie każde twierdzenie można — lub należy — dowodzić od nowa na podstawie
pierwszych zasad.

- **HTT 6.2.2.7** (Lurie, *Higher Topos Theory*) stwierdza, że
  ∞-kategoria snopów na małym ∞-site jest ∞-toposem. W żadnym asystencie
  dowodzenia nie istnieje zmechanizowany dowód HTT.
- **Aksjomat (vii) Connesa z 2008 r.** (warunek pierwszego rzędu w
  twierdzeniu Connesa–Chamseddine'a o rekonstrukcji trójek spektralnych)
  stanowi dobrze znany pakiet 7 aksjomatów; nikt nie zmechanizował także
  towarzyszącego dowodu rekonstrukcji.
- **Petz 1996** klasyfikuje metryki monotoniczne na przestrzeniach
  macierzy — również znane, lecz niezmechanizowane.

Odmowa dalszych prac do czasu ponownego udowodnienia każdego takiego
wyniku z czystej teorii typów uniemożliwiłaby formalizację nietrywialnej
fizyki lub matematyki. Udawanie zaś, że wyniki te są lokalne dla dowodu,
uczyniłoby granicę zaufania niewidoczną dla zewnętrznych recenzentów.

Rozwiązaniem w Verum jest typowany atrybut: **zadeklaruj zależność
jawnie, przy samym aksjomacie, wraz z cytatem, który można zweryfikować.**

## Deklarowanie aksjomatu ramowego {#declaring-a-framework-axiom}

Składnia ma postać zwykłego atrybutu przy `axiom` (lub dowolnym `theorem`
/ `lemma` / `corollary`, które chcesz oznaczyć jako zależne przechodnio
od wyniku zewnętrznego):

```verum
type SheafInfinityTopos is protocol { fn is_infinity_topos(&self) -> Bool; };
type SpectralTriple is protocol { fn first_order_holds(&self) -> Bool; };

@framework(lurie_htt, "HTT 6.2.2.7")
axiom sheafification_is_topos<C: Site>(c: C) -> Bool
    requires c.is_presentable()
    ensures  c.sheafification().is_infinity_topos();

@framework(connes_reconstruction, "Connes 2008 axiom (vii)")
axiom first_order_condition<A: SpectralTriple>(spectral_triple: A) -> Bool
    ensures spectral_triple.first_order_holds();

@framework(petz_classification, "Petz 1996 monotone metrics")
axiom petz_monotone<N: Nat>(rho: DensityMatrix<N>) -> Bool
    ensures rho.is_monotone_under_cptp();
```

Dwa argumenty, zawsze w tej kolejności:

1. **Identyfikator ramy** — krótki, czytelny maszynowo, w konwencji
   `snake_case`. Konwencja: odpowiada plikowi w
   `core/math/frameworks/<name>.vr`, w którym znajduje się pełny pakiet
   aksjomatów danej ramy. Biblioteka standardowa dostarcza jedenaście
   pakietów kanonicznych; prawa kolumna podaje liczbę aksjomatów w
   każdym z nich:

   | Identyfikator             | Źródło                                                    | Plik w stdlib                                        | Aksjomaty |
   |---------------------------|-----------------------------------------------------------|------------------------------------------------------|----------:|
   | `lurie_htt`               | Lurie, *Higher Topos Theory* (2009)                       | `core/math/frameworks/lurie_htt.vr`                  | 7         |
   | `schreiber_dcct`          | Schreiber, *Differential Cohomology in a Cohesive ∞-Topos* (arXiv:1310.7930) | `core/math/frameworks/schreiber_dcct.vr`             | 5         |
   | `connes_reconstruction`   | Connes (2008) + Connes 2013 Theorem 1.1                   | `core/math/frameworks/connes_reconstruction.vr`      | 8         |
   | `petz_classification`     | Petz, *Monotone metrics on matrix spaces* (1996)          | `core/math/frameworks/petz_classification.vr`        | 4         |
   | `arnold_catastrophe`      | Arnold (1972) + Arnold–Mather (1974) codim ≤ 4            | `core/math/frameworks/arnold_catastrophe.vr`         | 8         |
   | `baez_dolan`              | GPS (1995), Baez–Dolan (1995), Lurie (2009)               | `core/math/frameworks/baez_dolan.vr`                 | 4         |
   | `diakrisis`               | Twierdzenia fundamentalne Diakrisis (rdzeń dualności 108.T α/ε) | `core/math/frameworks/diakrisis.vr`                  | 5         |
   | `diakrisis_acts`          | Wykaz Diakrisis Acts (działania rachunku artykulacji)     | `core/math/frameworks/diakrisis_acts.vr`             | 16        |
   | `diakrisis_biadjunction`  | Twierdzenia o bisprzężeniu Diakrisis                      | `core/math/frameworks/diakrisis_biadjunction.vr`     | 2         |
   | `diakrisis_extensions`    | Rozszerzenia fundamentalne Diakrisis                      | `core/math/frameworks/diakrisis_extensions.vr`       | 4         |
   | `diakrisis_stack_model`   | Twierdzenia modelu stosowego Diakrisis                    | `core/math/frameworks/diakrisis_stack_model.vr`      | 5         |

   Biblioteka standardowa udostępnia **68 aksjomatów ramowych w 11 jednoplikowych ramach**
   w katalogu `core/math/frameworks/` (plus 2 aksjomaty w
   `core/math/frameworks/registry.vr`), obok wielomodułowych pakietów ramowych
   (`owl2_fs/`, `msfs/` oraz `bounded_arithmetic/`).
   Dodanie nowej ramy sprowadza się do umieszczenia nowego pliku w
   `core/math/frameworks/` i powołania się na niego z poziomu dowodów.
   Narzędzie audytu CLI wykrywa je automatycznie;
   `verum audit --framework-axioms` wylicza pełny inwentarz.

   Każdy plik biblioteki standardowej ma wspólną strukturę:

   - protokół nośnikowy (np. `Site`, `InfinityTopos`, `SpectralTriple`,
     `OperatorMonotoneFunction`, `FunctionGerm`, `Tricategory`), który
     świadczy o minimalnych danych algebraicznych opisywanych przez
     aksjomaty;
   - jeden aksjomat `@framework(name, "citation")` na każde nazwane
     twierdzenie w pracy źródłowej;
   - klauzule `requires` / `ensures` przenoszące warunek wstępny i
     konkluzję każdego twierdzenia, tak aby kolejne dowody oparte na
     `apply` mogły z nich faktycznie korzystać.

2. **Cytat** — dowolny literał łańcuchowy. Powinien być na tyle
   konkretny, aby audytor mógł odnaleźć dokładny wynik: numer sekcji,
   numer twierdzenia, nazwę aksjomatu, odniesienie do strony. Każdy
   aksjomat dostarczany w stdlib stosuje wzorzec
   `"<short-ref> (<short-description>)"`, np.
   `"HTT 6.2.2.7"`, `"DCCT §3.9 (cohesive hexagon)"`, `"Connes 2008
   axiom (vii) — Poincaré duality"`.

Atrybut jest poprawny gramatycznie dzięki ogólnej produkcji atrybutów
`identifier , [ '(' , attribute_args , ')' ]` (zobacz
[Referencja gramatyki — Widoczność i atrybuty](../reference/grammar-ebnf.md#2-2-visibility-and-attributes)),
a jego typ reprezentuje `verum_ast::attr::FrameworkAttr`. Niepoprawnie
sformułowany `@framework(...)` (błędna liczba argumentów, cytat niebędący
łańcuchem znaków) skutkuje raportowanym błędem użytkownika, a nie cichym
zaakceptowaniem.

## Wyliczanie granicy zaufania {#enumerating-the-trusted-boundary}

Przed przyjęciem korpusu dowodowego do publikacji, audytu lub dalszego
użycia każdy recenzent chce zobaczyć dokładny zbiór wyników zewnętrznych,
od których korpus ten zależy. Verum wypisuje ten zbiór na żądanie:

```bash
$ verum audit --framework-axioms

Framework-axiom trusted boundary
────────────────────────────────────────
  Parsed 42 .vr file(s), skipped 0 unparseable file(s).
  Found 12 marker(s) across 4 framework(s):

  ▸ connes_reconstruction (1 marker)
    · axiom first_order_condition  —  Connes 2008 axiom (vii)  (src/physics.vr)
  ▸ lurie_htt (5 markers)
    · axiom sheafification_is_topos  —  HTT 6.2.2.7      (src/category.vr)
    · axiom presentable_localization —  HTT 5.5.4.15     (src/category.vr)
    · axiom adjoint_functor_thm      —  HTT 5.5.2.9      (src/category.vr)
    · axiom kan_extension_universal  —  HTT 4.3.3.7      (src/category.vr)
    · axiom accessible_inf_cat       —  HTT 5.4.2        (src/category.vr)
  ▸ petz_classification (2 markers)
    · axiom petz_monotone           —  Petz 1996 monotone metrics (src/quantum.vr)
    · axiom uhlmann_fidelity        —  Petz–Uhlmann 1986          (src/quantum.vr)
  ▸ schreiber_dcct (4 markers)
    · axiom cohesive_hexagon         —  DCCT §3.9         (src/cohesive.vr)
    · axiom super_cohesion           —  DCCT §3.10        (src/cohesive.vr)
    · axiom rheonomy_modality        —  DCCT §3.12        (src/cohesive.vr)
    · axiom differential_cohesion    —  DCCT §4.1         (src/cohesive.vr)
```

- Narzędzie przechodzi każdy plik `.vr` w katalogu głównym projektu,
  pomijając `target/`, katalogi ukryte oraz `node_modules/`.
- Zbierane są wszystkie znaczniki przy deklaracjach `axiom`, `theorem`,
  `lemma` oraz `corollary`.
- Przeszukiwane są zarówno `Item.attributes`, jak i
  `{Theorem,Axiom}Decl.attributes`, więc umiejscowienie atrybutu (przed
  słowem kluczowym czy wewnątrz deklaracji) nie wpływa na jego
  widoczność.
- Niepoprawne atrybuty `@framework(...)` powodują zakończenie polecenia
  niezerowym kodem wyjścia, dzięki czemu CI może wymuszać regułę „brak
  ukrytych aksjomatów”:

  ```bash
  $ verum audit --framework-axioms
  ...
  Warning: 1 malformed @framework(...) marker(s) found:
    · src/bad.vr on missing_second_arg  —  expected @framework(<ident>, "<citation>")

  Error: 1 malformed @framework(...) attribute(s) — expected
    @framework(<ident>, "<citation>")
  $ echo $?
  1
  ```

## Granice eksportu i certyfikatów {#export-and-certificate-boundaries}

`verum export` włącza obecnie jedynie dwa cele: `--to typed-ir` (wersjonowany
typowany AST) oraz `--to owl2-fs` (OWL 2 Functional-Style Syntax). Obce cele
dowodowe (`coq`, `lean`, `dedukti`, `agda` i `metamath`) są odrzucane w trybie
fail-closed z kodem wyjścia `106` przed zapisem jakichkolwiek danych, a
`isabelle` nie jest rozpoznawanym celem CLI. Zobacz
[Eksport dowodów](./proof-export.md), aby poznać dokładną politykę odrzucania
oraz kryteria dopuszczenia.

Podczas eksportu ontologii OWL 2 za pomocą
`verum export --to owl2-fs --with-provenance`, towarzyszący plik pomocniczy
`<output>.provenance.json` zapisuje `framework_name` oraz `framework_citation`
każdej deklaracji jako metadane atrybucji (a nie jako odtworzony certyfikat
dowodu). W minimalnym natywnym rachunku certyfikatów (`.vproof` /
`verum-native/1`) nie ma konstruktora aksjomatu ramowego — każda założona
przesłanka musi zostać jawnie podana w domkniętym osądzie lub sprawdzona w
osobnym profilu.

## Warstwowe znaczniki twierdzeń {#stratified-theorem-tags}

Dla korpusów rozróżniających twierdzenia *rygorystyczne* (*rigorous*),
*warunkowe względem ramy* (*framework-conditional*) oraz *warstwowe*
(*stratified*) typowy przebieg pracy wygląda następująco:

1. Twierdzenie rdzenia rygorystycznego nie ma własnego `@framework` i
   zależy wyłącznie od aksjomatów oznaczonych `@framework`. Dowód jest
   tak mocny, jak cytowane wyniki.
2. Twierdzenie warunkowe względem ramy nosi własny znacznik
   `@framework`, dzięki czemu odbiorcy od razu widzą, że jest ono
   warunkowe względem X.
3. Twierdzenie warstwowe wymienia każdy istotny znacznik, a wyjście
   audytu sprawia, że warstwowanie sprowadza się do prostego `grep`.

Konwencja: baza zaufania każdego twierdzenia jest widoczna dla dowolnego
recenzenta w kilka sekund, a pochodzenie założeń nigdy nie ulega
rozmyciu.

## Interakcja z zaufanym jądrem {#interaction-with-the-trusted-kernel}

W natywnym mechanizmie sprawdzania termów nazwanych funkcja `infer`
rozwiązuje `CoreTerm::Axiom` po nazwie w przekazanym `AxiomRegistry`.
Udane wyszukanie zwraca typ przechowywany przez rejestr. Nieznana nazwa
powoduje błąd. Gdy zarówno bieżące twierdzenie, jak i zarejestrowany
aksjomat mają współrzędne, mechanizm sprawdzania stosuje ponadto
politykę współrzędnych. Upoważnienie do tego użycia pochodzi z
zarejestrowanej deklaracji. Cytat dokumentuje pochodzenie założenia.
[API sprawdzania](../architecture/verification-pipeline.md#checking-apis)

## Rejestr aksjomatów IOU — rozszerzenie zaufania reguł jądra {#the-iou-axiom-registry-kernel-rule-trust-extension}

Deklaracje użytkownika oznaczone `@framework` rejestrują założenia
przyjęte przez dowód. Inwentarz reguł jądra opisuje, które reguły
wnioskowania mają abstrakcyjny schemat oraz jakie zobowiązania pozostają
dla tych reguł otwarte. Eksporter odczytuje `canonical_rules()` z
modułu `verum_kernel::soundness`.

| Status | Co rejestruje inwentarz |
|---|---|
| `Proved` | Lokalne wyprowadzenie schematu reguły nad wyeksportowaną relacją typowania. |
| `UnverifiedFrameworkReference` | Odwołanie zewnętrzne z polami `lemma_path`, `framework` i `citation`. Jego stosowalność do implementacji pozostaje otwarta. |
| `Admitted` | Jawnie nierozstrzygnięte zobowiązanie reguły wraz z uzasadnieniem. Eksporter pomija takie twierdzenie. Nazwany inwentarz IOU jest dostępny poprzez `iou_axiom_specs()`. |
| `Unsupported` | Wykonywalna odmowa albo wnioskowanie bez natywnej reguły. |
| `ModelUnavailable` | Sąd natywny, którego wymagane świadectwo jest nieobecne w eksporcie. |

Przykładowo, siedem reguł funkcji zależnych i par z odwołaniami posiada
konstrukcyjne dowody w modelach Lean i Coq. Zastosowanie jednego z tych
konstruktorów dowodzi zadeklarowanego schematu. Zaimportowanie i
zainstancjonowanie cytowanego wyniku zewnętrznego dla konkretnego
mechanizmu sprawdzania stanowiłoby osobny dowód. Sama reguła `K_FwAx` ma
status `ModelUnavailable`, ponieważ w eksporcie brakuje autorytatywnego
wyszukiwania w rejestrze oraz polityki współrzędnych używanych przez
natywny mechanizm sprawdzania.

### Audyt `--trust-extension-report` {#the-trust-extension-report-audit}

Polecenie `verum audit --trust-extension-report --format json` wypisuje
klasyfikacje reguł, odwołania i uzasadnienia. Wśród 38 wpisów znajduje
się 21 sklasyfikowanych jako `Proved`, siedem niezweryfikowanych odwołań,
pięć reguł nieobsługiwanych oraz pięć sądów natywnych spoza modelu.
Jawna liczba `Admitted` oraz nazwana lista IOU wynoszą zero. Te dwie
liczby obejmują wyłącznie jawne założenia zarejestrowane za pomocą tego
mechanizmu. Zewnętrzne odtwarzanie ma inne pokrycie dla każdego
backendu. [Weryfikacja w zewnętrznych dowodzarkach](../architecture/external-prover-verification.md)

## Przykład praktyczny — łączenie dwóch systemów dowodowych {#worked-example-bridging-two-proof-systems}

```verum
// Plik: src/categorical/grothendieck.vr
mount core.math.frameworks.lurie_htt;

/// Site Grothendiecka w sensie HTT.
public type Site is protocol {
    fn is_presentable(self) -> Bool;
    fn sheafification(self) -> SheafInfinityTopos;
};

/// Aksjomat HTT 6.2.2.7 — wynik główny.
@framework(lurie_htt, "HTT 6.2.2.7")
axiom htt_6_2_2_7<C: Site>(c: C)
    requires c.is_presentable()
    ensures  c.sheafification().is_infinity_topos();

/// Twierdzenie korzystające z aksjomatu. Samo nie jest oznaczone
/// atrybutem @framework — jest rygorystyczne w Verum *modulo*
/// zarejestrowany aksjomat, a zależność przechodnia jest widoczna
/// dla polecenia `verum audit --framework-axioms`.
theorem bures_topology_is_topos(c: BuresSite) -> Bool
    requires c.is_presentable()
    ensures  c.sheafification().is_infinity_topos()
{
    proof {
        apply htt_6_2_2_7;
    }
}
```

Uruchomienie `verum audit --framework-axioms` dla tego pliku wypisuje:

```
  ▸ lurie_htt (1 marker)
    · axiom htt_6_2_2_7  —  HTT 6.2.2.7  (src/categorical/grothendieck.vr)
```

— dokładnie te informacje o granicy zaufania, których potrzebuje
zewnętrzny recenzent przed zaakceptowaniem `bures_topology_is_topos`
jako poprawnego wyniku.

## Zobacz też {#see-also}

- **[Weryfikacja stopniowalna](/pl/docs/verification/gradual-verification#framework-axioms-making-trusted-boundaries-visible)**
  — sekcja wprowadzająca ten atrybut w kontekście spektrum 13 strategii.
- **[Architektura → zaufane jądro](/pl/docs/architecture/verification-pipeline#trusted-kernel)**
  — jak `AxiomRegistry::register` włącza się w pętlę sprawdzania LCF.
- **[Kontrakty](/pl/docs/verification/contracts)** — składnia `requires` /
  `ensures` używana przez deklaracje aksjomatów.
- **[Dowody](/pl/docs/verification/proofs)** — stosowanie aksjomatów
  wewnątrz skryptów taktyk za pomocą `apply`.
