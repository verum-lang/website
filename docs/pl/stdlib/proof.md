---
sidebar_position: 2
title: proof
description: "Pakiety kodu przenoszącego dowody oraz refleksja typów uściślających — każdy typ publiczny."
status: regression-only
locale: "pl"
canonicalId: "stdlib/proof"
canonicalSha256: "91c1f21170ee632d"
slug: "/pl/docs/stdlib/proof"
---

# `core.proof` — Infrastruktura dowodzenia {#core-proof-proof-infrastructure}

Wsparcie środowiska uruchomieniowego dla przechowywania pakietów dowodów, refleksji typów uściślających, kombinatorów taktyk oraz pomostu do jądra dowodzenia. Kontenery te przechowują artefakty; samo utworzenie pakietu lub dołączenie atrybutu `@verify(certified)` nie stanowi jeszcze akceptacji logicznej. Przenośny mechanizm sprawdzający oraz elaborator źródeł z zakresem leksykalnym są oddzielone od tych nośników czasu wykonania; zobacz [profil weryfikacji](../verification/knowledge-systems.md).

Starszy model `core.verify.kernel_v0` z tej biblioteki jest również odrębny od natywnego mechanizmu sprawdzającego. Jego nieukończonych procedur podstawiania i redukcji nie należy interpretować jako zweryfikowanej implementacji ani dowodu poprawności (soundness) produkcyjnego jądra.

| Plik | Zawartość |
|---|---|
| `pcc.vr` | `GoalHash`, `ProofCertificate`, `ProofBundle`, `BundleMetadata`, operacje na pakietach |
| `reflection.vr` | `ReflectedFunction`, `ReflectabilityVerdict`, walidacja i renderowanie SMT-LIB |
| `kernel_bridge.vr` | Prymitywy translacji terminów dowodowych z AST do jądra |
| `tactics/` | Kombinatory taktyk, taktyki domyślne oraz rejestracja taktyk niestandardowych |
| `contracts_old.vr` | Pomocniki migawek `old(...)` dla kontraktów |

---

## Kod przenoszący dowody (Proof-Carrying Code) — `pcc.vr` {#proof-carrying-code-pcc-vr}

Pakiet dowodów w stylu Neculi: moduł VBC może przenosić certyfikaty dla celów SMT rozwiązanych podczas jego kompilacji, dzięki czemu odbiorcy końcowi mogą ponownie zweryfikować dowody bez wywoływania całego kompilatora.

### `GoalHash` {#goalhash}

```verum
type GoalHash is { digest: Text };         // skrót SHA-256 celu w formacie SMT-LIB

fn goal_hash(digest: Text) -> GoalHash
```

### `ProofCertificate` {#proofcertificate}

```verum
type ProofCertificate is {
    goal_text: Text,                     // wyrenderowany cel w formacie SMT-LIB
    solver: Text,                        // "backend-a" | "backend-b" | "portfolio" | "manual"
    proof_object: Text,                  // natywny obiekt dowodu solwera (base64)
    duration_ms: Int { >= 0 },
    timestamp: Text,                     // ISO-8601
};

fn proof_certificate(
    goal_text: Text,
    solver: Text,
    proof_object: Text,
    duration_ms: Int { >= 0 },
    timestamp: Text,
) -> ProofCertificate;
```

### `BundleMetadata` {#bundlemetadata}

```verum
type BundleMetadata is {
    compiler_version: Text,
    source_path: Text,
    certificate_count: Int { >= 0 },
    total_duration_ms: Int { >= 0 },
};
```

### `ProofBundle` {#proofbundle}

```verum
type ProofBundle is {
    certificates: Map<Text, ProofCertificate>,
    metadata: BundleMetadata,
};

public fn empty_bundle(compiler: Text, source: Text) -> ProofBundle;
public fn bundle_add(b: ProofBundle, h: GoalHash, c: ProofCertificate) -> ProofBundle;
public fn bundle_lookup(b: &ProofBundle, digest: Text) -> Maybe<ProofCertificate>;
public fn bundle_size(b: &ProofBundle) -> Int;
public fn bundle_remove(b: ProofBundle, h: GoalHash) -> ProofBundle;
public fn bundle_clear(b: ProofBundle) -> ProofBundle;
```

Bieżące statystyki są dostępne bezpośrednio w pakiecie poprzez pola `b.metadata.certificate_count` oraz `b.metadata.total_duration_ms` — `empty_bundle` inicjuje je zerem, `bundle_add` aktualizuje je idempotentnie w przypadku kolizji skrótu celu (zastępując poprzedni wpis i korygując `total_duration_ms` o różnicę bez podwójnego zliczania `certificate_count`), `bundle_remove` dekrementuje oba pola, gdy skrót jest obecny, a `bundle_clear` resetuje wszystkie wpisy, zachowując `compiler_version` oraz `source_path`. Typy `GoalHash` i `ProofCertificate` implementują protokoły `PartialEq`, `Eq`, `Display` oraz `Debug` (`GoalHash` implementuje ponadto `Hash` i `Clone`). Aby połączyć dwa pakiety, należy zastosować operację fold z użyciem `bundle_add` na wpisach mapy `certificates` drugiego pakietu.

### Przykład {#example}

```verum
let mut bundle = empty_bundle("verum", "src/main.vr");

let cert = proof_certificate(
    "(assert (not (forall ((x Int)) (=> (> x 0) (> (+ x 1) 0)))))",
    "verum-native",
    BASE64_PROOF_BLOB,
    3,
    "2026-04-15T20:30:00Z",
);
bundle = bundle_add(bundle, goal_hash("g/binary_search/postcond#1"), cert);

match bundle_lookup(&bundle, "g/binary_search/postcond#1") {
    Maybe.Some(c) => print(f"verified by {c.solver} in {c.duration_ms} ms"),
    Maybe.None    => print("no certificate found"),
}
```

### Osadzanie w VBC {#embedding-into-vbc}

Moduł `verum_vbc` serializuje `ProofBundle` do sekcji `proof_certificates` archiwum VBC, gdy aktywna jest adnotacja `@verify(certified)`. Odbiorca może:

- **zaufać** certyfikatowi i pominąć weryfikację;
- **ponownie zweryfikować** w trybie offline, przekazując `cert.goal_text` + `cert.proof_object` z powrotem do wskazanego `solver`;
- **odrzucić**, jeśli pakiet nie istnieje lub jest nieprawidłowy.

---

## Refleksja typów uściślających — `reflection.vr` {#refinement-reflection-reflection-vr}

Umożliwia zdefiniowanym przez użytkownika czystym predykatom pojawianie się jako definicje w solwerze SMT. **Bramka poprawności (soundness gate)** wymusza, aby refleksji podlegały wyłącznie czyste, jednowyrażeniowe, domknięte funkcje — pozostałe są traktowane przez kompilator jako niezinterpretowane.

### `ReflectedFunction` {#reflectedfunction}

```verum
type ReflectedFunction is {
    name: Text,
    parameters: List<Text>,
    body_smtlib: Text,
    return_sort: Text,
    parameter_sorts: List<Text>,
};

fn reflected_fn(
    name: Text,
    parameters: List<Text>,
    body_smtlib: Text,
    return_sort: Text,
    parameter_sorts: List<Text>,
) -> ReflectedFunction;

fn try_reflected_fn(
    name: Text,
    parameters: List<Text>,
    body_smtlib: Text,
    return_sort: Text,
    parameter_sorts: List<Text>,
) -> Maybe<ReflectedFunction>;

fn is_smtlib_simple_symbol(s: &Text) -> Bool;
fn is_smtlib_sort_safe(s: &Text) -> Bool;
```

Funkcja `try_reflected_fn` sprawdza zgodność liczby parametrów z liczbą sortów i odrzuca niebezpieczne identyfikatory lub sorty SMT-LIB (zwracając `Maybe.None` zamiast wywoływania paniki na niezaufanych danych wejściowych).

### `ReflectabilityVerdict` {#reflectabilityverdict}

```verum
type ReflectabilityVerdict is
    | Reflectable
    | NotReflectable { reason: Text };

fn is_reflectable(
    name: Text,
    is_pure: Bool,
    is_total: Bool,
    is_closed: Bool,
) -> ReflectabilityVerdict;
```

Funkcja podlega refleksji wtedy i tylko wtedy, gdy spełnione są wszystkie trzy warunki. Typowe przyczyny odrzucenia to: wywołania operacji wejścia/wyjścia (IO), niestrukturalna rekurencja bez miary malejącej (`decreases`), zmienne wolne przechwycone z otoczenia.

### Renderowanie SMT-LIB {#smt-lib-rendering}

```verum
public fn to_smtlib_decl(f: ReflectedFunction) -> Text;
public fn to_smtlib_axiom(f: ReflectedFunction) -> Text;
```

- `to_smtlib_decl` emituje `(declare-fun NAME (S₁ … Sₙ) S)` — deklarację funkcji niezinterpretowanej.
- `to_smtlib_axiom` emituje `(assert (forall ((x₁ S₁) … (xₙ Sₙ)) (= (NAME x₁ … xₙ) BODY)))` — lub `(assert (= (NAME) BODY))` dla funkcji zeroargumentowych. Jest to równanie z kwantyfikatorem ogólnym zamiast definicji rekurencyjnej, dzięki czemu solwer pozostaje w fragmentach logiki pierwszego rzędu bez potrzeby obsługi `define-fun-rec`.

### Przykład {#example-1}

```verum
fn is_sorted(xs: &List<Int>) -> Bool {
    forall i in 0..xs.len() - 1. xs[i] <= xs[i + 1]
}

// Kompilator generuje równoważną strukturę ReflectedFunction:
let r = reflected_fn(
    "is_sorted",
    ["xs"],
    "(forall ((i Int)) (=> (and (>= i 0) (< i (- (List.len xs) 1))) (<= (List.get xs i) (List.get xs (+ i 1)))))",
    "Bool",
    ["(List Int)"],
);

// Forma aksjomatu jest tym, co widzi solwer:
let ax = to_smtlib_axiom(r);
```

Teraz `Sorted<Int> is List<Int> { is_sorted(self) }` jest użytecznym typem uściślającym, w którym `is_sorted` występuje jako nazwany predykat możliwy do rozwinięcia przez solwer SMT na żądanie.

---

## Odsyłacze {#cross-references}

- **[Weryfikacja → refleksja typów uściślających](/pl/docs/verification/refinement-reflection)** — interfejs użytkownika.
- **[Weryfikacja → dowody](/pl/docs/verification/proofs)** — język DSL twierdzeń i lematów generujący te certyfikaty.
- **[Architektura → integracja SMT](/pl/docs/architecture/smt-integration)** — sposób wykorzystania tych typów przez solwer.
- **[Architektura → kod bajtowy VBC](/pl/docs/architecture/vbc-bytecode)** — sekcja `proof_certificates` w archiwum VBC.
