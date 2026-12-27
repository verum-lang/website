---
title: "Audyt rzetelności dowodów"
sidebar_position: 18
description: "Klasyfikacja aksjomatów, twierdzeń, lematów i wniosków najwyższego poziomu według kształtu ciała dowodu za pomocą verum audit --proof-honesty."
locale: "pl"
canonicalId: "verification/proof-honesty"
canonicalSha256: "5e9eb66379b7ba0e"
slug: "/pl/docs/verification/proof-honesty"
---

# Audyt rzetelności dowodów {#proof-honesty-audit}

Polecenie `verum audit --proof-honesty` klasyfikuje aksjomaty, twierdzenia, lematy i wnioski
najwyższego poziomu według kształtu ciała dowodu. Pomaga odnaleźć brakujące ciała, płytkie wrappery oraz
skoncentrowane zależności. Nie sprawdza typów raportowanych termów dowodowych
ani nie ustala, czy formalne zdanie wiernie wyraża twierdzenie źródłowe.

Długie ciało może dowodzić niewłaściwego zdania. Jednowierszowy term może dowodzić
właściwego. Używaj liczby kroków do organizacji przeglądu. Odtwarzanie certyfikatów to
odrębne sprawdzenie.

## Audyty towarzyszące {#companion-audits-v2--v3-trusted-boundary-surfaces}

| Flaga | Obserwowany materiał dowodowy |
|---|---|
| `--proof-honesty` | Rodzaj deklaracji i składniowy kształt ciała dowodu. |
| `--kernel-discharged-axioms` | Adnotacje funkcji wbudowanych, obliczenia diagnostyczne i cytowania. |
| `--apply-graph` | Nazwane zależności i ich rozwiązywanie. |
| `--reflection-tower` | Deklarowane ślady uniwersów i skończone próbki refleksji. |
| `--bridge-admits` | Zarejestrowane założenia pomostowe i ich proweniencja. |
| `--framework-soundness` | Metadane cytowań szkieletowych i ich klasyfikacja. |
| `--coord-consistency` | Współrzędne przypisane deklaracjom oraz ich zależnościom. |

### Dowód rzeczowy to nie autorytet dowodowy {#evidence-not-just-a-count}

`--kernel-discharged-axioms` używa schematu w wersji 3. Raportuje
`proof_status: "structural_only"`, `discharge_count: 0` oraz osobne
`citation_count`. Jego pole `evidence_breakdown` zachowuje pochodzenie materiału:

- `computed`: wykonano obliczenie diagnostyczne; samo w sobie nie dostarcza termu dowodowego
  dla opatrzonego adnotacją twierdzenia.
- `cited`: odnotowano odwołanie; przez samo zacytowanie nie sprawdzono jego treści ani
  formalnego tłumaczenia.
- `needs_structural_args`: dyspozytorowi brakuje wejść strukturalnych potrzebnych do
  jego diagnostyki.

Polecenie kończy się niezerowym kodem wyjścia, gdy napotka te niezweryfikowane zobowiązania
funkcji wbudowanych lub niepoprawnie sformułowane adnotacje. Historyczna nazwa polecenia nie
zmienia tego kontraktu.

`--apply-graph` podobnie raportuje `dependencies_resolved` oddzielnie od
`proof_status`, zlicza `unverified_theorems` i powoduje niepowodzenie bramki dowodowej, gdy
takie zobowiązania występują. Rozwiązana nazwa nie sprawdza aplikacji,
jej argumentów ani jej przesłanek.

Wspólny werdykt jądra `StructuralOnly` zachowuje tę granicę podczas
agregacji. Zobacz [Wieża refleksji](./reflection-tower.md), aby poznać analogiczne
rozdzielenie pomiędzy próbkami dodatnimi a rozstrzygnięciem dowodu.

## Pokrycie dowodowe biblioteki standardowej {#standard-library-proof-coverage}

Nie istnieje wiarygodne oszacowanie pokrycia uzyskiwane przez zliczanie deklaracji `theorem`
lub odejmowanie deklaracji `axiom`. Przeglądaj każdy deklarowany wynik
względem jego twierdzenia matematycznego, skwantyfikowanych obiektów, założeń oraz
faktycznego dowodu. Akcesor nośnika, granica numeryczna, rok cytowania czy znacznik
deklaracji mogą wyrażać użyteczne metadane bez dowodzenia nazwanego twierdzenia.

Inwentarz pokrycia na poziomie źródeł musi odróżniać zdanie niesprawdzone,
zdanie założone, osąd sprawdzony przy jawnych założeniach oraz osąd
sprawdzony ze zwalidowaną zgodnością ze źródłem. Zachowuj założenia
oraz tożsamości weryfikatorów dostępne dla każdego zaakceptowanego wyniku.

## Szybki start {#quick-start}

```bash
verum audit --proof-honesty
verum audit --proof-honesty --format json > honesty.json
```

Użyj wyniku do wytypowania deklaracji do inspekcji. Faktyczną certyfikację dowodów
uruchamiaj osobno; to polecenie nie wykonuje jej niejawnie.

### Uruchamialny kontrakt merytoryczny {#runnable-substantive-contract}

Pisz niewakuacyjne warunki końcowe wiążące wynik z wejściem, aby kontroler rzetelności dowodów zaakceptował twierdzenie bez diagnostyki tautologii:

```verum
/// Substantive (non-vacuous) postcondition: ties output directly to input without tautology.
fn double_bounded(n: Int) -> Int
    requires n >= 0 && n <= 1_000_000
    ensures result == n + n && result >= n
{
    n + n
}

theorem double_monotonic(a: Int, b: Int)
    requires a >= 0 && b >= a && b <= 1_000_000
    ensures b + b >= a + a
{
    proof by auto
}

fn main() {
    let d = double_bounded(21);
    assert_eq(d, 42);
    print(f"proof-honesty verified: double(21) = {d}");
}
```

## Semantyka klasyfikacji {#classification-semantics}

| Kategoria | Co wykrył audyt |
|---|---|
| `axiom-placeholder` | Deklaracja aksjomatu, w tym prywatnego. |
| `theorem-admitted` | `admit` lub `sorry` w ciele, nawet w zagnieżdżonej taktyce. |
| `theorem-vacuous` | Sprawdzenie kontraktu oznaczyło zdanie, na przykład dlatego, że konkluzja powtarza przesłankę. |
| `theorem-no-proof-body` | Deklaracja nie posiada ciała dowodu. |
| `theorem-trivial-true` | Ciało nie zawiera zliczonych kroków. Etykieta nie mówi nic o prawdziwości zdania. |
| `theorem-axiom-only` | Jedyna głowa dowodu pasuje do deklaracji aksjomatu w tym samym pliku. Parametr twierdzenia o tej samej nazwie ma pierwszeństwo. |
| `theorem-single-application` | Pojedyncza aplikacja z innym celem, w tym z nierozwiązaną nazwą. |
| `theorem-single-step` | Jeden inny krok, taki jak taktyka solwera lub sama hipoteza. |
| `theorem-multi-step` | Więcej niż jeden zliczony krok. |

Mechanizm przechodzący zlicza zagnieżdżone wywołania i domknięcia w termach dowodowych oraz wyrażeniach
`exact`. Liczy `apply` jako jedną taktykę wraz z jej argumentami.
Odwiedza gałęzie, nawet jeśli konkretne wykonanie mogłoby je pominąć.
Dopuszczenie (`admit`) ma pierwszeństwo przed wszystkimi innymi klasyfikacjami ciała.

Głowa jest wskazówką składniową. Audyt nie może ustalić, do której zaimportowanej
deklaracji rozwiązuje się wywołanie ani z jakich aksjomatów przechodnio korzysta
certyfikat. Parametr może dostarczać świadectwo, a klauzula `requires` może czynić
wynik warunkowym. Żadne z nich nie ustanawia istnienia świadka.

## Schemat JSON (v3) {#json-schema-v3}

| Pole | Zawartość |
|---|---|
| `schema_version`, `evidence`, `kernel_replayed` | `3`, `"syntax-only"`, `false`. |
| `scanned_files`, `parsed_files` | Przeskanowane pliki oraz pliki z użytecznym drzewem składniowym. |
| `parse_errors`, `parse_error_details` | Pliki, których inwentarz nie mógł odczytać lub sparsować, wraz ze ścieżką i przyczyną. |
| `rejected_files`, `source_errors`, `source_error_details` | Sparsowane pliki z blokującymi diagnostykami, liczba diagnostyk oraz ich szczegóły. Wiersze z tych plików pozostają widoczne. |
| `totals`, `by_lineage` | Zliczenia według kategorii. Składniki ścieżek `msfs` i `diakrisis` definiują dwie grupy rodowodów. |
| `rows` | Plik, nazwa deklaracji, kategoria, liczby kroków, `parameter_count` i `requires_count`. |

Dla pojedynczego nazwanego kroku pole `head` podaje nazwę, a `head_origin` opisuje
pasującą deklarację lub parametr. Niedopasowana nazwa ma pochodzenie
`unresolved`. Oba pola przyjmują wartość null, gdy nie ma pojedynczej gołej nazwy.
Flaga `review_required` wyróżnia płytkie lub brakujące ciała, dopuszczenia,
znaleziska kontraktowe oraz deklaracje aksjomatów. Wartość false pozostawia dowód
niezweryfikowanym.

Nieudane sprawdzenie pliku daje niezerowy kod wyjścia nawet wtedy, gdy inwentarz JSON
zawiera wiersze. Przed użyciem zliczeń sprawdź zarówno kod wyjścia, jak i tablice
diagnostyk.

## Wzorzec bramki CI {#ci-gate-pattern}

Projekt może używać inwentarza do odrzucania brakujących ciał dowodów lub nieoczekiwanych
deklaracji aksjomatów. Takie sprawdzenia wymuszają higienę źródeł. Nie wymagaj większej
liczby kroków dowodu jako wskaźnika poprawności: nagradza to dzielenie termu na
nieistotne pośrednie wiązania.

Do przyjęcia dowodu wymagaj zgodnego formalnego zdania, jawnych
założeń oraz pomyślnego odtworzenia certyfikatu. Dodaj kontrole negatywne, które
zmieniają konkluzję, przesłankę lub zmienną związaną i wymagają odrzucenia.
Inwentarz składniowy i bramka certyfikatów służą różnym celom.

## Promowanie `axiom` do `theorem` {#promoting-axiom-to-theorem}

1. Sformułuj pierwotne twierdzenie matematyczne z jego pełnym zakresem i założeniami.
2. Zdefiniuj nośniki i relacje, które nadają tym słowom formalne znaczenie.
3. Skonstruuj term dowodowy dokładnie tego zdania. Każda pozostała przesłanka jest
   częścią wynikowego twierdzenia warunkowego i musi pozostać widoczna.
4. Sprawdź term, zachowaj jego powiązanie ze źródłem i zweryfikuj, że
   istotnie zmienione konkluzje są odrzucane.

Zastąpienie asercji akcesorem zwracającym `true`, założenie
konkluzji albo dodanie kroków `apply` nie kończy tego procesu. Użyteczne
twierdzenie abstrakcyjne może kwantyfikować po interfejsie, ale zastosowanie go do konkretnego
modelu nadal wymaga ustanowienia warunków tego interfejsu.

## Protokoły nośników dostarczane w `core.math` {#carrier-protocols-shipped-in-core-math}

Moduły takie jak `core.math.s_definable.class_s_s`,
`core.math.absolute_layer`, `core.math.strata` oraz
`core.math.diakrisis_primitive` udostępniają interfejsy nośników. Ich nazwy oraz
akcesory boolowskie nie certyfikują odpowiadających im wyników matematycznych.
Na przykład nieujemne pole głębokości domknięcia nie ustanawia przynależności
do semantycznej klasy domknięcia bez dowodów reprezentacji i domknięcia.

## Agregujące deklaracje `theorem` {#aggregator-theorem-declarations}

Łączenie nazwanych wyników wymaga sprawdzenia dokładnych typów i przesłanek
ich aplikacji. Rozwiązanie każdej zależności w grafie `apply` jest użyteczne,
ale nie dowodzi konkluzji agregatu. Ta sama reguła obowiązuje, gdy
niektóre zależności mają już ważne natywne certyfikaty: ich osądy
muszą zgadzać się ze zdaniami używanymi przez dowód agregatu.

## Powiązane powierzchnie {#related-surfaces}

- [Eksport dowodów](./proof-export.md): dopuszczone formaty i certyfikacja powiązana ze źródłem.
- [Aksjomaty szkieletowe](./framework-axioms.md): jawny inwentarz zaufania.
- [Mapa modułów jądra](./kernel-module-map.md): moduły sprawdzające i diagnostyczne.
- [Protokół audytu](../architecture-types/audit-protocol.md): materiał dowodowy i zachowanie wyjścia dla poszczególnych bramek.
