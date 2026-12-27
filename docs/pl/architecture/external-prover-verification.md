---
sidebar_position: 10
title: "Weryfikacja w zewnętrznych dowodzicielach"
description: "Zakres, założenia oraz pokrycie backendów przez eksportowane schematy reguł jądra."
locale: "pl"
canonicalId: "architecture/external-prover-verification"
canonicalSha256: "b4573fe347d66857"
slug: "/pl/docs/architecture/external-prover-verification"
---

# Weryfikacja w zewnętrznych dowodzicielach {#external-prover-verification}

Verum eksportuje abstrakcyjny sąd typowania do niezależnego przeglądu zewnętrznego.
Lean i Coq mogą sprawdzić, czy konkluzja reguły wynika z jej zadeklarowanych
przesłanek, aplikując odpowiedni konstruktor tego sądu. Przykładowo reguła
aplikacji przyjmuje dowód, że funkcja ma typ funkcji zależnej oraz że jej
argument ma typ dziedziny. Wnioskuje z tego, że aplikacja ma typ przeciwdziedziny
z argumentem podstawionym za zmienną związaną.

Wynik ten dotyczy definicji typowania w wyeksportowanym pliku. Wykazanie, że
Rust sprawdza te przesłanki, wymaga dowodu zgodności dla wykonywalnego checkera.
Powiązanie tego sądu z kodem źródłowym Verum wymaga ponadto uzasadnienia
parsowania i elaboracji. [Potok weryfikacji](./verification-pipeline.md)

## Szybki start {#quick-start}

Zweryfikuj lokalnie poprawne twierdzenie o monotoniczności przez potok SMT języka Verum przed uruchomieniem zestawu testów audytu zewnętrznych dowodzicieli:

```verum
/// Sound arithmetic implication that both Verum's SMT pipeline and external checkers agree on.
theorem nonneg_sum_monotone(x: Int, y: Int)
    requires x >= 0 && x <= 10000 && y >= 0 && y <= 10000
    ensures x + y >= x && x + y >= y
{
    proof by auto
}

fn main() {
    let x = 15;
    let y = 27;
    assert(x + y >= x && x + y >= y);
    print(f"external-prover check ok: {x} + {y} = {x + y}");
}
```

## Pokrycie reguł {#rule-coverage}

Rejestr reguł w Rust oraz wykaz Verum w `core/verify/kernel_soundness/`
opisują 38 identyfikatorów reguł.

| Status w wykazie | Reguły | Znaczenie |
|---|---:|---|
| `Proved` | 21 | Modele w Lean i Coq zawierają lokalne wyprowadzenie zadeklarowanej reguły z jej przesłanek. |
| `UnverifiedFrameworkReference` | 7 | Reguła strukturalna posiada lokalne wyprowadzenie schematu oraz osobne odwołanie bibliograficzne. Zastosowalność cytowanego wyniku pozostaje niezweryfikowana. |
| `Unsupported` | 5 | Wykonywalne jądro odrzuca operację lub nie ma reguły dopuszczającej wskazane wnioskowanie. Eksport pomija regułę wnioskowania. |
| `ModelUnavailable` | 5 | Natywne sprawdzenie wymaga informacji nieobecnych w modelu. Eksport pomija regułę wnioskowania. |
| `Admitted` | 0 | Eksporter zapisuje przyczynę nierozstrzygniętego zobowiązania i pomija jego twierdzenie. |

Siedem odwołań towarzyszy tworzeniu typu funkcji zależnej, wprowadzaniu lambdy,
aplikacji, tworzeniu typu pary zależnej, tworzeniu par oraz dwóm rzutowaniom.
Powiązane lematy reguł w Lean i Coq wykorzystują lokalne konstruktory. Checker
dowodów wypisujący zależności tych lematów widzi deklaracje, z których one
korzystają. Identyfikatory frameworka i cytowania bibliograficzne są dostępne
w raporcie zaufania. [Aksjomaty frameworka](../verification/framework-axioms.md#the-iou-axiom-registry-kernel-rule-trust-extension)

Pięć wpisów `Unsupported` obejmuje odrębne przypadki odrzucenia.

| Reguły | Przyczyna pominięcia |
|---|---|
| `K_HComp`, `K_Glue` | Natywny checker odrzuca kompozycję i sklejanie, ponieważ ich sprawdzenia brzegowe i koherencji są niedostępne. |
| `K_Smt` | Nieprzezroczysta koperta solvera nie dostarcza sprawdzonej rekonstrukcji. Jądro odrzuca ją nawet wtedy, gdy rozpoznaje znacznik solvera. |
| `K_Eps_Mu`, `K_Round_Trip` | Żadna natywna reguła nie zezwala na przeniesienie dowolnego typu z wykonania (enactment) do artykulacji ani na przypisanie odzyskanego typu wyłącznie na podstawie deklaracji przejścia w obie strony (round-trip). |

Dla `ModelUnavailable` rozróżnienie jest widoczne na natywnym punkcie wejścia.
Odwołanie do aksjomatu pobiera swój typ z rejestru aksjomatów. Tworzenie typu
indukcyjnego wymaga rejestru deklaracji i sprawdzeń parametrów. Pozytywność
wymaga analizy argumentów konstruktorów, a eliminacja sprawdza gałęzie względem
zarejestrowanej deklaracji. Tworzenie uściślenia omega sprawdza ograniczenie
porządkowe głębokości modalnej. Model nie zawiera tych sądów dla `K_FwAx`,
`K_Inductive`, `K_Pos`, `K_Elim` i `K_Refine_Omega`. Pominięcie reguły
wnioskowania nadal pozwala eksportowi opisać składnię termu dla danej operacji.

## Co sprawdza każdy backend {#what-each-backend-checks}

| Backend | Zakres |
|---|---|
| Lean 4 | Koduje obsługiwane schematy jako indukcyjną relację `Typing`. Lemty dla poszczególnych reguł aplikują jej konstruktory. |
| Coq / Rocq | Koduje obsługiwane schematy jako indukcyjną relację `Typing` i sprawdza dowody konstruktorowe odpowiednich lematów. |
| Isabelle/HOL | Sprawdza dziewięć reguł strukturalnych dla zmiennych, uniwersów, funkcji zależnych oraz par zależnych. Jego pokrycie dowodowe kończy się na tym fragmencie. |
| Cubical Agda | Reprezentuje wykaz reguł oraz zapisuje odwołania i pominięcia. Nie dostarcza dowodów typowania dla poszczególnych reguł. |

Dla wprowadzenia uściślenia zadeklarowane przesłanki obejmują świadka predykatu
skonkretyzowanego dla proponowanej wartości. Dla eliminacji ilorazowej
obejmują one dowód, że funkcja obsługująca przypadki respektuje relację. Dla
koniunkcji modalnej każdy składnik ma przesłankę typowania, a konkluzja ma
sort `Prop`. Poprawność podstawienia, zgodność tych przesłanek z kodem Rust
oraz niesprzeczność pełnego rachunku stanowią osobne zobowiązania
metateoretyczne.

## Uruchamianie audytów {#running-the-audits}

W kopii roboczej repozytorium Verum uruchom poniższe polecenia z katalogu
projektu `core/`, mając CLI Verum w zmiennej `PATH`. Pierwsze polecenie
raportuje zadeklarowane pokrycie i generuje pliki Lean oraz Coq w katalogu
`target/audit-reports/kernel-soundness/`. Jego wpisy JSON `backend_models`
zliczają wyprowadzenia schematów typowania względem wszystkich 38 reguł
katalogu. Lean i Coq pokrywają po 28 reguł, Isabelle pokrywa dziewięć, a Agda
zero. Pola autoryzacji mają wartości `external_replay: "not_run"` oraz
`implementation_correspondence: "not_established"`. Drugie polecenie wypisuje
klasyfikacje, odwołania oraz przyczyny pominięć.

```bash
verum audit --kernel-soundness --format json
verum audit --trust-extension-report --format json
```

Flaga `--external-prover-replay` regeneruje pliki Lean (`KernelSoundness.lean`),
Coq (`kernel_soundness.v`) oraz Isabelle (`KernelSoundness.thy`) w katalogu
`target/audit-reports/kernel-soundness/`, a następnie wywołuje Lean przez
`lake build`, Coq przez `coqc` oraz Isabelle przez `isabelle build`. Flaga
`--backend` akceptuje wartości `lean`, `coq`, `isabelle` lub `all` i domyślnie
uruchamia wszystkie trzy backendy obsługujące odtwarzanie dowodów. Z opcją
`--format json` sterownik zapisuje dodatkowo plik
`target/audit-reports/kernel-soundness/external-prover-replay.json`.
Zainstaluj wersję Lean wskazaną w `verification/external/lean/lean-toolchain`.
Wykaz Agdy w `verification/external/agda/KernelSoundness.agda` pozostaje poza
tym odtwarzaniem przez CLI.

```bash
verum audit --external-prover-replay --backend lean
verum audit --external-prover-replay --strict --format json
```

| Werdykt odtwarzania w JSON | Interpretacja |
|---|---|
| `SchemaElaborated` | Narzędzie zaakceptowało wygenerowany schemat w ramach docelowych definicji i założeń. |
| `IouOnly` | Sterownik odtwarzania zgłosił jawny znacznik przyjęcia (admission marker). |
| `HardError` | Odtwarzanie nie powiodło się. Raport zawiera wyjście diagnostyczne. |
| `NotAvailable` | Nie znaleziono wybranego narzędzia lub jego projektu. Z flagą `--strict` powoduje to błąd polecenia. |

Podsumowanie JSON rozróżnia `execution_passes` od
`schema_elaboration_complete`. Na przykład brakujący dowodziciel może być
jedynie ostrzeżeniem doradczym, pozostawiając elaborację niekompletną. Należy
odczytywać pola zakresu łącznie z wynikiem procesu. Sterownik raportuje
`axiom_dependencies: "not_inspected"` oraz
`implementation_correspondence: "not_established"`.

Aby porównać rozstrzygnięcia wykonywalnego checkera na zestawie certyfikatów,
użyj checkera różnicowego. Porównuje on akceptację lub odrzucenie przez Rust
i Lean dla każdego wejścia w zestawie testowym. Jego wynik dotyczy wyłącznie
przetestowanych certyfikatów. [Różnicowy checker Lean](./differential-lean-checker.md)
