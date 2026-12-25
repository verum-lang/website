---
title: "Audyty spójności współrzędnych i poprawności ram"
sidebar_position: 19
description: "Dokumentacja języka Verum: Audyty spójności współrzędnych i poprawności ram."
locale: "pl"
canonicalId: "verification/coord-consistency-audit"
canonicalSha256: "f77e6a2b6c646b53"
slug: "/pl/docs/verification/coord-consistency-audit"
---

# Audyty spójności współrzędnych i poprawności ram {#coord-consistency-framework-soundness-audits}

Te podpolecenia inspekcjonują składnię deklaracji oraz metadane ram
teoretycznych. Nie dowodzą one twierdzeń, nie ustanawiają niesprzeczności
ani nie zastępują sprawdzania dowodów.

| Audyt | Dane wejściowe | Co ujawnia |
|---|---|---|
| `verum audit --framework-soundness` | Składnia propozycji publicznych aksjomatów | Literał `true` oraz koniunkcje złożone wyłącznie z `true` |
| `verum audit --coord-consistency` | Cytowania ram i adnotacje weryfikacyjne | Adnotacje weryfikacyjne bez zarejestrowanego rodowodu ramy oraz klasyfikacje współrzędnych |

Oba polecenia obsługują wyjście tekstowe i JSON na standardowym wyjściu.
Przekieruj wyjście JSON, gdy potrzebny jest plik raportu. Audyt
współrzędnych kończy się błędem przy wierszach z brakującą ramą; audyt
ram raportuje klasyfikacje bez przerywania na elementach zastępczych.

## `verum audit --framework-soundness` {#verum-audit-framework-soundness}

Przechodzi po każdym `public axiom` w projekcie i klasyfikuje jego
**propozycję** (koniunkcję requires-AND-ensures utworzoną przez parser
i przechowywaną w `AxiomDecl::proposition: Heap<Expr>`):

| Klasyfikacja | Definicja | Co oznacza |
|---|---|---|
| `sound` | propozycja nie jest literałem `true` ani koniunkcją złożoną wyłącznie z `true` | Klasyfikacja składniowa; prawdziwość i niesprzeczność nie są ustanowione |
| `trivial-placeholder` | propozycja to jedynie `Literal::Bool(true)` (lub łańcuch AND samych literałów `true`) | Propozycja nie niesie żadnego twierdzenia poza `true`; przejrzyj jej zamierzone znaczenie |

Implementacją jest `expr_is_trivially_true` w
`crates/verum_cli/src/commands/audit.rs`. Nie wywołuje ona sprawdzeń
`AxiomRegistry::register` w jądrze. Nawet literał `false` otrzymuje
klasyfikację `sound`, ponieważ nie jest trywialnym wyrażeniem `true`;
ta etykieta nie jest werdyktem dowodowym.

### Przykładowe wyjście {#illustrative-output}

```text
$ verum audit --framework-soundness
--> Framework-soundness audit (corpus-side K-FwAx light gate)
scanned 33 files, 85 axioms classified
  sound                   38
  trivial_placeholder     47

trivial-placeholder axioms (consider strengthening or promoting to @theorem):
  msfs_definition_7_5_lawvere_scope                            [msfs] in theorems/msfs/07_five_axis/...
  msfs_theorem_5_1_proof_template                              [msfs] in theorems/msfs/05_afnt_alpha/...
  ... (etc.)
```

### Schemat JSON (v1) {#json-schema-v1}

```jsonc
{
  "schema_version": 1,
  "scanned_files": 33,
  "total_axioms": 85,
  "totals": {
    "sound": 38,
    "trivial_placeholder": 47
  },
  "rows": [
    {
      "name": "msfs_theorem_5_1_proof_template",
      "kind": "trivial-placeholder",
      "framework_lineage": "msfs",
      "file": "theorems/msfs/05_afnt_alpha/theorem_5_1.vr"
    }
    // ...
  ]
}
```

### Interpretacja wierszy zastępczych {#interpreting-placeholder-rows}

Element zastępczy może oznaczać definicję, cytowanie źródła lub
zamierzoną granicę zaufania. Jego nazwa ani cytowanie nie ustanawiają
powiązanego prawa matematycznego. Znacznik, którego propozycją jest
`true`, dowodzi wyłącznie `true`. Przed powołaniem się na dane prawo
sformułuj jego rzeczywistą propozycję i dostarcz sprawdzone świadectwo
lub jawne, poddane przeglądowi założenie.

## `verum audit --coord-consistency` {#verum-audit-coord-consistency}

Zbiera współrzędne dla poszczególnych deklaracji z cytowań ram oraz
adnotacji weryfikacyjnych przy użyciu `invert_to_per_theorem`. Porównuje
każdą zaraportowaną współrzędną z gołą współrzędną cytowanej ramy
i klasyfikuje brakujące cytowania:

| Klasyfikacja | Definicja | Co oznacza |
|---|---|---|
| `consistent` | `inferred_nu` odpowiada gołemu ν maksymalnie cytowanej ramy | Wartość ν twierdzenia pochodzi wyłącznie z cytowań ram |
| `verify-lift` | `inferred_nu` różni się od gołej współrzędnej wywnioskowanej ramy | Raportuje różnicę współrzędnych wynikającą z adnotacji; nie sprawdza dowodu |
| `missing-framework` | Twierdzenie ma `@verify(...)`, ale **nie** ma cytowania `@framework(...)` | **Naruszenie** — twierdzenie nie ma zarejestrowanego rodowodu ramy |

Audyt metadanych pozostaje oddzielony od sprawdzania dowodów.
`infer_with_full_context` w `crates/verum_kernel/src/infer.rs` przenosi
współrzędną twierdzenia przez rekurencyjne zobowiązania typowania
i sprawdza każde odwołanie do aksjomatu, gdy dostępne są obie współrzędne.
Definicje przezroczyste zachowują najsilniejsze wymaganie cytowania
swojego typu i ciała, dzięki czemu alias nie może go wymazać.
Nieadnotowane aksjomaty oraz wywołujący bez współrzędnej twierdzenia nie
podlegają temu sprawdzeniu polityki współrzędnych; sama klasyfikacja
audytowa nie ustanawia poprawności dowodu.

### Przykładowe wyjście {#illustrative-output-1}

```text
$ verum audit --coord-consistency
--> Coord-consistency audit (corpus-side supremum-of-cited-coords gate)
scanned 33 files, 219 per-theorem-coord rows + 0 no-citation @verify items
  consistent           84
  verify_lift          135
  missing_framework    0
```

Przebieg kończy się kodem wyjścia 1, jeśli znaleziono jakikolwiek wiersz
`missing_framework`.

### Interpretacja klasyfikacji {#reading-the-classifications}

- `consistent` oznacza, że zaraportowana współrzędna odpowiada gołej
  współrzędnej cytowanej ramy. Nie jest to wynik potwierdzający ważność
  twierdzenia.
- `verify-lift` rejestruje różnicę współrzędnych powiązaną ze strategią
  weryfikacji. Sama adnotacja nie rozstrzyga swoich zobowiązań dowodowych.
- `missing-framework` oznacza, że deklaracja posiada adnotację
  weryfikacyjną bez cytowania ramy. Jest to naruszenie polityki rodowodu,
  a nie wykazanie, że propozycja jest fałszywa.

## Wzorzec bramki CI {#ci-gate-pattern}

Oba audyty integrują się z plikiem `Makefile` po stronie korpusu:

```makefile
.PHONY: audit-framework-soundness
audit-framework-soundness:
    $(VERUM) audit --framework-soundness --format json > audit-reports/framework-soundness.json
    @$(VERUM) audit --framework-soundness | head -5

.PHONY: audit-coord-consistency
audit-coord-consistency:
    $(VERUM) audit --coord-consistency --format json > audit-reports/coord-consistency.json
    @$(VERUM) audit --coord-consistency | head -10
```

`audit-coord-consistency` zwraca niezerowy kod wyjścia przy dowolnym
naruszeniu — `make audit-coord-consistency` powoduje niepowodzenie
budowania. `audit-framework-soundness` emituje raport, ale nie przerywa
budowania (oczekuje się, że zbiór `trivial-placeholder` będzie niezerowy
w korpusie zawierającym takie znaczniki).

## Powiązane mechanizmy {#related-surfaces}

* **[Audyt uczciwości dowodów](./proof-honesty.md)** — przebieg `verum audit
  --proof-honesty` klasyfikujący kształt ciał dowodów.
* **[`verum audit --coord`](./msfs-coord)** — współrzędna MSFS
  `(Framework, ν, τ)` na twierdzenie (podłoże walidowane przez ten
  audyt).
* **[`verum audit --coherent`](./actic-dual)** — koherencja operacyjna
  (odpowiedniość α-cert ⟺ ε-cert).
* **[Zaufane jądro](./trusted-kernel)** — rdzeń LCF oraz bramka
  przyjmowania `K-FwAx` w module `axiom`.
