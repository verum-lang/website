---
sidebar_position: 9
title: "Eksport dowodów"
description: "Dokumentacja Verum: Eksport dowodów."
locale: "pl"
canonicalId: "verification/proof-export"
canonicalSha256: "f1d710e5d2eacbc7"
slug: "/pl/docs/verification/proof-export"
---

# Eksport dowodów {#proof-export}

Polecenie `verum export` obecnie **odrzuca** cele dowodowe Lean, Coq, Dedukti,
Metamath i Agda przed utworzeniem plików wyjściowych. Eksporter projektu nie
przenosi jeszcze dokładnego typowanego twierdzenia źródłowego do tych rendererów.
Wypisanie `axiom name : Prop`, `sorry`, `Admitted` lub nieznanego ciała dowodu nie
ustanowiłoby tego twierdzenia. Cytowanie źródła ani plik poboczny z proweniencją
nie naprawią tego brakującego tłumaczenia.

Odmowa zachowuje istniejące wyjście wybrane przez użytkownika i emituje jawną
diagnostykę braku wsparcia. Powtórzenie polecenia nie nadpisuje starego
artefaktu ani nie zastępuje go po cichu szkieletem. Historyczne szkielety pozostają
niedokończonymi materiałami migracyjnymi w miejscach, gdzie były wcześniej zapisane.

## Odrębne artefakty {#distinct-artifacts}

| Artefakt | Znaczenie |
|---|---|
| Osąd `verum-native/1` | Dokładne natywne zdanie i certyfikat odtwarzane przez przenośny weryfikator |
| Osąd `verum-native-funext/1` | Natywne odtwarzanie przy jawnie wybranej ekstensjonalności funkcji zależnych |
| Nośnik `verum-source-pi-id/1` | Rzeczywiste źródło wraz z wybraną deklaracją, opracowane w jawnym profilu logicznym |
| Nośnik `verum-source-finite/1` | Rzeczywiste ciało skończonej funkcji i kontrakty, opracowane do natywnego osądu dla wszystkich wejść |
| `.vproof` | Minimalny domknięty certyfikat akceptowany przez `check-proof` na mocy własnego kontraktu wejściowego |
| `SmtCertificate` | Koperta solwera z odrębną granicą zaufania odtwarzania; odtwarzanie strukturalne nie jest autorytetem dowodowym |
| Typed IR | Reprezentacja programu, nie dowód twierdzenia w zewnętrznym systemie |
| Wyjście OWL 2 | Reprezentacja ontologii, nie automatycznie dowód kontraktów źródłowych |
| Historyczny plik poboczny proweniencji | Atrybucja źródła, nie certyfikat twierdzenia |

Zachowane zewnętrzne renderery są komponentami implementacyjnymi, a nie
włączonymi ścieżkami przyjmowania dowodów w projekcie. Obsługiwane aplikacje
zachowują każdy jawny argument. Renderer odrzuca pośrednie zdania, wiązania
zakresowe lub instancjacje generyczne, których nie potrafi wiernie przetłumaczyć;
nie może pominąć tych kroków i udowodnić jedynie końcowej konkluzji. Same testy
formatowania nie dowodzą akceptacji przez weryfikator docelowy. Ukierunkowana
niezależna kontrola w Leanie sprawdza faktycznie wyrenderowaną aplikację i
odrzuca tę samą aplikację z niepoprawnym argumentem. Nie ustanawia to ogólnej
poprawności tłumaczenia. Do sprawdzania źródłowego/natywnego używaj dziś
[profilu systemu wiedzy](./knowledge-systems.md) lub jawnego
[profilu skończonych funkcji źródłowych](../tooling/native-proof-replay.md#finite-source-function-contracts).

## Warunki odblokowania celu dowodowego {#conditions-for-enabling-a-proof-target}

Kompletne tłumaczenie musi zachowywać pełne twierdzenie źródłowe: wiązania,
uniwersa, typy zależne, przesłanki, definicje oraz dopuszczone aksjomaty. Term
dowodowy musi zamieszkiwać swoje przetłumaczone zdanie; samo zdanie nie jest
swoim dowodem. Weryfikator docelowy musi odtworzyć ten term bez nieujawnionych
założeń ani dopuszczonych luk. Tożsamości źródła/celu oraz wyniki weryfikatora
muszą zostać zachowane.

Zachowanie dowodu jest własnością słabszą niż konserwatywność, wierność czy
równoważność podstaw. Te własności wymagają własnych dowodów. Pojedyncza etykieta
szkieletowa nie może ustanowić żadnej z nich.

Bramka przyjmowania projektu znajduje się w
[`commands/export.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/commands/export.rs).
Niezależny elaborator źródłowy znajduje się w
[`verum_source_proof`](https://github.com/verum-lang/verum/tree/main/crates/verum_source_proof).
