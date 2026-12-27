---
title: "Audyty spójności współrzędnych i poprawności ram"
sidebar_position: 19
description: "Dokumentacja języka Verum: Audyty spójności współrzędnych i poprawności ram."
locale: "pl"
canonicalId: "verification/coord-consistency-audit"
canonicalSha256: "f4527f260fa2a501"
slug: "/pl/docs/verification/coord-consistency-audit"
---

# Audyty spójności współrzędnych i poprawności ram {#coord-consistency-framework-soundness-audits}

Te podpolecenia inspekcjonują składnię deklaracji oraz metadane ram
teoretycznych. Nie dowodzą one twierdzeń, nie ustanawiają niesprzeczności
ani nie zastępują sprawdzania dowodów.

| Audyt | Dane wejściowe | Co ujawnia |
|---|---|---|
| `verum audit --framework-soundness` | Składnia propozycji aksjomatów i uczciwość kontraktów | Symbole zastępcze literału `true`, echa `requires == ensures` lub sprzecznych warunków wstępnych oraz błędy parsowania |
| `verum audit --coord-consistency` | Cytowania ram i adnotacje weryfikacyjne | Adnotacje weryfikacyjne bez zarejestrowanego rodowodu ramy oraz klasyfikacje współrzędnych |

Oba polecenia obsługują wyjście tekstowe i JSON na standardowym wyjściu.
Przekieruj wyjście JSON, gdy potrzebny jest plik raportu. Audyt
współrzędnych kończy się błędem przy wierszach z brakującą ramą; audyt
ram kończy się błędem przy błędach parsowania (nieparsowalne pliki `.vr`
nigdy nie są po cichu pomijane) i raportuje klasyfikacje aksjomatów bez
przerywania na elementach zastępczych.

## Szybki start {#quick-start}

Zweryfikuj przechodni niezmiennik porządku rang reprezentatywny dla własności spójności sprawdzanych przez `verum audit --coord-consistency`:

```verum
/// Coordinate monotonicity invariant checked alongside framework-soundness audits.
theorem monotonic_rank(lo: Int, mid: Int, hi: Int)
    requires lo <= mid && mid <= hi
    ensures lo <= hi
{
    proof by auto
}

fn main() {
    let lo = 1;
    let mid = 3;
    let hi = 7;
    assert(lo <= mid && mid <= hi && lo <= hi);
    print(f"coord-consistency rank chain: {lo} <= {mid} <= {hi}");
}
```

## `verum audit --framework-soundness` {#verum-audit-framework-soundness}

Przechodzi po każdej deklaracji `axiom` w projekcie i klasyfikuje jej
propozycję oraz klauzule kontraktu za pomocą `check_axiom_honesty` i
`expr_is_trivially_true`:

| Klasyfikacja | Klucz JSON `totals` | Definicja | Co oznacza |
|---|---|---|---|
| `sound` | `sound` | Nietrywialna propozycja bez echa założeń ani sprzecznych warunków wstępnych | Klasyfikacja składniowa; prawdziwość i niesprzeczność nie są ustanowione |
| `trivial-placeholder` | `trivial_placeholder` | Propozycja to `true` (lub łańcuch `&&` samych literałów `true`) albo oznaczona jako trywialny kontrakt | Propozycja nie niesie żadnego twierdzenia poza `true`; przejrzyj jej zamierzone znaczenie |
| `tautological-echo` | `tautological_echo` | `requires == ensures` (echo założeń) lub sprzeczne klauzule `requires` | Aksjomat jest pusto prawdziwy z uwagi na kształt kontraktu; wzmocnij go lub sformułuj inaczej |

Implementacja znajduje się w `crates/verum_cli/src/commands/audit.rs`
(`audit_framework_soundness_with_format` oraz `expr_is_trivially_true`),
wywołując `verum_verification::contract_honesty::check_axiom_honesty`.
Nie wywołuje ona sprawdzeń `AxiomRegistry::register` w jądrze. Nawet
literał `false` otrzymuje klasyfikację `sound`, ponieważ nie jest ani
trywialnym wyrażeniem `true`, ani echem założeń; ta etykieta nie jest
werdyktem dowodowym.

### Przykładowe wyjście {#framework-soundness-output}

```text
$ verum audit --framework-soundness
--> Framework-soundness audit (corpus-side K-FwAx light gate)
scanned 33 files (33 parsed, 0 parse errors), 85 axioms classified
  sound                   38
  trivial_placeholder     47
  tautological_echo       0

trivial-placeholder axioms (consider strengthening or promoting to theorem):
  msfs_definition_7_5_lawvere_scope                            [msfs] in theorems/msfs/07_five_axis/...
  msfs_theorem_5_1_proof_template                              [msfs] in theorems/msfs/05_afnt_alpha/...
  ... (etc.)
```

### Schemat JSON (v2) {#json-schema-v2}

```jsonc
{
  "schema_version": 2,
  "scanned_files": 33,
  "parsed_files": 33,
  "parse_errors": 0,
  "parse_error_details": [],
  "total_axioms": 85,
  "totals": {
    "sound": 38,
    "trivial_placeholder": 47,
    "tautological_echo": 0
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

W wyniku `verum audit --coord --format json` (schemat 3) pole `frameworks[].origin` podaje pochodzenie każdej etykiety. Jeśli wszystkie odwołania mają wartość `catalogue`, `per_theorem[].dependency_max` zawiera największe cytowane ν jako ciąg znaków. `inferred_nu` uwzględnia w maksimum także `@verify`. `inferred_tau` to koniunkcja cytowanych wartości τ.

Wystarczy jedno odwołanie z wartością `unregistered` lub `meta_classifier`, aby wszystkie trzy pola przyjęły wartość `null`, nawet przy `@verify`. W `--coord-consistency` każdy wiersz zwiększa tylko jeden licznik.

| Klasyfikacja | Definicja | Co oznacza |
|---|---|---|
| `consistent` | `dependency_max ≠ null`, `inferred_nu = dependency_max` | Strategia zachowuje maksimum |
| `verify_lift` | `inferred_nu > dependency_max` | Strategia podnosi maksimum |
| `unclassified` | `unregistered` / `meta_classifier` | Informacja pomocnicza. Sprawdź cytowane etykiety |
| `missing_framework` | Twierdzenie ma `@verify(...)`, ale **nie** ma cytowania `@framework(...)` | **Naruszenie** — twierdzenie nie ma zarejestrowanego rodowodu ramy |

Audyt metadanych pozostaje oddzielony od sprawdzania dowodów.
`infer_with_full_context` w `crates/verum_kernel/src/infer.rs` przenosi
współrzędną twierdzenia przez rekurencyjne zobowiązania typowania
i sprawdza każde odwołanie do aksjomatu, gdy dostępne są obie współrzędne.
Definicje przezroczyste zachowują najsilniejsze wymaganie cytowania
swojego typu i ciała, dzięki czemu alias nie może go wymazać.
Nieadnotowane aksjomaty oraz wywołujący bez współrzędnej twierdzenia nie
podlegają temu sprawdzeniu polityki współrzędnych; sama klasyfikacja
audytowa nie ustanawia poprawności dowodu.

### Przykładowe wyjście {#coord-consistency-output}

Wybrane pola z obu raportów

`verum audit --coord --format json`

```json
{
  "schema_version": 3,
  "frameworks": [
    {"framework": "diakrisis", "origin": "meta_classifier"},
    {"framework": "owl2_fs", "origin": "catalogue"}
  ],
  "per_theorem": [
    {
      "frameworks_cited": ["owl2_fs"],
      "verify_strategy": "fast",
      "dependency_max": "1",
      "inferred_nu": "2",
      "inferred_tau": true,
      "minimum_depth": null,
      "minimum_status": "unproven"
    },
    {
      "frameworks_cited": ["diakrisis", "owl2_fs"],
      "verify_strategy": "fast",
      "dependency_max": null,
      "inferred_nu": null,
      "inferred_tau": null,
      "minimum_depth": null,
      "minimum_status": "unproven"
    }
  ]
}
```

`verum audit --coord-consistency --format json`

```json
{
  "schema_version": 2,
  "totals": {
    "consistent": 0,
    "verify_lift": 1,
    "unclassified": 1,
    "missing_framework": 0
  }
}
```

Przebieg kończy się kodem wyjścia 1, jeśli znaleziono jakikolwiek wiersz
`missing_framework`.

### Interpretacja klasyfikacji {#reading-the-classifications}

Każdy wiersz w `per_theorem` zawiera `minimum_depth: null` i `minimum_status: "unproven"`. Wykazanie minimalności wymaga wspólnego świadka na danej głębokości oraz dowodu, że na żadnej mniejszej głębokości taki świadek nie istnieje.

Niech `k` będzie dowolną liczbą naturalną, `n` głębokością, a `w` wartością logiczną. Przyjmijmy `P(n,w) = (w = false ∨ k ≤ n)` oraz `Q(n,w) = (w = true)`. Na głębokości zero `false` spełnia P, a `true` spełnia Q. Wspólnym świadkiem może być tylko `true`, więc najmniejsza wspólna głębokość wynosi `k`, także dla `k = 0`.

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
* **[`verum audit --coord`](./msfs-coord.md)** — współrzędna MSFS
  `(Framework, ν, τ)` na twierdzenie (podłoże walidowane przez ten
  audyt).
* **[`verum audit --coherent`](./coherence.md)** — koherencja operacyjna
  (odpowiedniość α-cert ⟺ ε-cert).
* **[Zaufane jądro](./trusted-kernel.md)** — rdzeń LCF oraz bramka
  przyjmowania `K-FwAx` w module `axiom`.
