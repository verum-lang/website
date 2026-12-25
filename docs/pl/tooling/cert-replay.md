---
sidebar_position: 20
title: Inspekcja certyfikatów SMT
description: "Dokumentacja Verum: Inspekcja certyfikatów SMT."
locale: "pl"
canonicalId: "tooling/cert-replay"
canonicalSha256: "5fda9d1c9065a9b1"
slug: "/pl/docs/tooling/cert-replay"
---

# Inspekcja certyfikatów SMT {#smt-certificate-inspection}

`verum cert-replay` przeprowadza inspekcję formatów certyfikatów SMT i zbiera wyniki adapterów. Adapter `kernel_only` sprawdza skrót ciała, rozpoznaną teorię, składnię oraz zarejestrowane nazwy reguł. **Nie** weryfikuje natomiast poprawności logicznej każdego wnioskowania od przesłanek do konkluzji. Jego pomyślnym wynikiem jest `StructuralOnly`, a nie `Accepted`.

Certyfikat może zawierać fałszywą konkluzję oraz świeżo obliczony, idealnie pasujący skrót. Podobnie rozpoznanie nazwy `refl` nie dowodzi, że oba termy w jego konkluzji są równe. Sprawdzenie integralności i pokrycia nazw reguł to przydatna diagnostyka, lecz żadne z nich nie usuwa solvera SMT z zaufanej bazy obliczeniowej.

W przypadku natywnych termów dowodowych należy użyć [odtwarzania sądów natywnych](./native-proof-replay.md), które sprawdza dokładne twierdzenie przy użyciu obu natywnych narzędzi sprawdzających Verum.

## Polecenia {#commands}

```sh
verum cert-replay replay --backend kernel_only --cert proof.cert.json --output json
verum cert-replay cross-check --cert proof.cert.json --require-consensus --output json
verum cert-replay formats --output json
verum cert-replay backends --output json
```

`replay` oraz `cross-check` zawsze zachowują wynik inspekcji jądra. Oba polecenia zwracają niezerowy kod wyjścia, gdy dostępne są wyłącznie dowody strukturalne, w tym także `cross-check` bez flagi `--require-consensus`. W razie błędu raporty pozostają dostępne w postaci czystego tekstu, JSON oraz Markdown. Brak wymaganych adapterów lub narzędzi również uniemożliwia sukces; usunięcie flagi `--require-consensus` nie omija tych wymagań.

Adaptery odtwarzania wnioskowań zewnętrznych nie są zaimplementowane. Wybranie dowolnego adaptera odtwarzania zewnętrznego solvera skutkuje statusem `Error` wskazującym nazwę brakującego adaptera. Zainstalowanie pliku wykonywalnego solvera nie implementuje adaptera. Zaślepki testowe (test doubles) istnieją wyłącznie w kompilacjach testów jednostkowych i nie można ich wybrać z poziomu CLI. Wylistowanie backendu lub formatu nie oznacza obsługi odtwarzania semantycznego.

## Autorytatywność wyników {#result-authority}

| Wynik | Znaczenie |
| --- | --- |
| `StructuralOnly` | Sprawdzono integralność i składnię; poprawność wnioskowania nie została ustalona. |
| `Accepted` | Wybrany adapter zgłasza pomyślne odtworzenie. Należy zidentyfikować jego implementację i granicę zaufania. |
| `Rejected` | Inspekcja lub odtwarzanie odrzuciło artefakt; sprawdź etap diagnostyczny. |
| `ToolMissing` | Nie można było uruchomić żądanego adaptera. |
| `Error` | Odtwarzanie nie dostarczyło użytecznego wyniku. |

Natywna certyfikacja twierdzenia wymaga dobrze uformowanego zdania, termu dowodowego sprawdzonego względem niego, jawnych założeń oraz wiernej elaboracji ze źródła. Certyfikacja międzyformatowa wymaga dodatkowo translacji zachowującej zdanie oraz faktycznego sprawdzenia przez system docelowy. Ani nazwa pliku certyfikatu, ani udane polecenie eksportu nie ustanawiają spełnienia tych zobowiązań.
