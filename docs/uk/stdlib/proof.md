---
sidebar_position: 2
title: proof
description: Пакети proof-carrying code та рефлексія уточнень — кожен публічний тип.
status: regression-only
locale: "uk"
canonicalId: "stdlib/proof"
canonicalSha256: "91c1f21170ee632d"
slug: "/uk/docs/stdlib/proof"
---

# `core.proof` — Інфраструктура доведень {#core-proof-proof-infrastructure}

Підтримка часу виконання для зберігання пакетів доведень, рефлексії уточнень,
комбінаторів тактик і моста до ядра доведень. Ці контейнери зберігають артефакти;
конструювання пакета або додавання `@verify(certified)` не є логічним
прийняттям. Переносимий верифікатор (checker) та елаборатор обмеженого сирцевого
коду відокремлені від цих носіїв часу виконання; див.
[профіль верифікації](../verification/knowledge-systems.md).

Старіша модель `core.verify.kernel_v0` у бібліотеці також відрізняється від
нативного верифікатора. Її незавершені процедури підстановки/редукції не слід
інтерпретувати як верифіковану реалізацію чи доведення коректності виробничого ядра.

| Файл | Що в ньому |
|---|---|
| `pcc.vr` | `GoalHash`, `ProofCertificate`, `ProofBundle`, `BundleMetadata`, операції з пакетами |
| `reflection.vr` | `ReflectedFunction`, `ReflectabilityVerdict`, валідація та рендеринг SMT-LIB |
| `kernel_bridge.vr` | Примітиви трансляції термів доведень з AST до ядра |
| `tactics/` | Комбінатори тактик, стандартні тактики та реєстрація користувацьких тактик |
| `contracts_old.vr` | Допоміжні засоби контрактів для знімків `old(...)` |

---

## Proof-Carrying Code — `pcc.vr` {#proof-carrying-code-pcc-vr}

Пакет доведень у стилі Некули: модуль VBC може містити сертифікати для
SMT-цілей, які були доведені під час його компіляції, щоб наступні споживачі
могли повторно перевірити доведення без запуску всього компілятора.

### `GoalHash` {#goalhash}

```verum
type GoalHash is { digest: Text };         // SHA-256 цілі SMT-LIB

fn goal_hash(digest: Text) -> GoalHash
```

### `ProofCertificate` {#proofcertificate}

```verum
type ProofCertificate is {
    goal_text: Text,                     // відрендерена ціль SMT-LIB
    solver: Text,                        // "backend-a" | "backend-b" | "portfolio" | "manual"
    proof_object: Text,                  // терм доведення конкретного розв'язувача (base64)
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

Поточна статистика доступна безпосередньо в самому пакеті через
`b.metadata.certificate_count` та `b.metadata.total_duration_ms`: `empty_bundle`
ініціалізує їх нулем, `bundle_add` оновлює їх ідемпотентно при колізії хеша цілі
(замінюючи попередній запис і коригуючи `total_duration_ms` на різницю без
подвійного підрахунку `certificate_count`), `bundle_remove` зменшує обидва
лічильники за наявності дайджесту, а `bundle_clear` очищає всі записи, зберігаючи
`compiler_version` і `source_path`. `GoalHash` і `ProofCertificate` реалізують
`PartialEq`, `Eq`, `Display` та `Debug` (`GoalHash` також реалізує `Hash` і
`Clone`). Щоб об'єднати два пакети, згорніть `bundle_add` по записах відображення
`certificates` другого пакета.

### Приклад {#example}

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

### Вбудовування у VBC {#embedding-into-vbc}

`verum_vbc` серіалізує `ProofBundle` у секцію `proof_certificates` архіву VBC,
коли діє `@verify(certified)`. Споживач може:

- **довіряти** сертифікату та пропустити верифікацію;
- **повторно верифікувати** офлайн, передавши `cert.goal_text` + `cert.proof_object`
  назад до зазначеного `solver`;
- **відхилити**, якщо пакет відсутній або невалідний.

---

## Рефлексія уточнень — `reflection.vr` {#refinement-reflection-reflection-vr}

Дозволяє визначеним користувачем чистим предикатам з'являтися як означення в
SMT-розв'язувачі. **Брама коректності (soundness gate)** гарантує, що рефлексії
підлягають лише чисті, одно-виразні, замкнені функції — решту компілятор
залишає неінтерпретованими.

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

`try_reflected_fn` перевіряє збіг довжин списків параметрів і сортів та відхиляє
небезпечні ідентифікатори або сорти SMT-LIB (повертаючи `Maybe.None` замість
паніки на недовірених вхідних даних).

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

Функція підлягає рефлексії тоді й лише тоді, коли виконуються всі три умови.
Типові причини відмови: виклики I/O, неструктурна рекурсія без міри спадання,
вільні змінні, захоплені з оточення.

### Рендеринг SMT-LIB {#smt-lib-rendering}

```verum
public fn to_smtlib_decl(f: ReflectedFunction) -> Text;
public fn to_smtlib_axiom(f: ReflectedFunction) -> Text;
```

- `to_smtlib_decl` генерує `(declare-fun NAME (S₁ … Sₙ) S)` — декларацію
  неінтерпретованої функції.
- `to_smtlib_axiom` генерує `(assert (forall ((x₁ S₁) … (xₙ Sₙ))
  (= (NAME x₁ … xₙ) BODY)))` — або `(assert (= (NAME) BODY))` для нульарних
  функцій. Це універсально квантифікована рівність, а не рекурсивне означення,
  щоб розв'язувач залишався у фрагментах логіки першого порядку без потреби в
  підтримці `define-fun-rec`.

### Приклад {#example-1}

```verum
fn is_sorted(xs: &List<Int>) -> Bool {
    forall i in 0..xs.len() - 1. xs[i] <= xs[i + 1]
}

// Компілятор генерує еквівалентну ReflectedFunction:
let r = reflected_fn(
    "is_sorted",
    ["xs"],
    "(forall ((i Int)) (=> (and (>= i 0) (< i (- (List.len xs) 1))) (<= (List.get xs i) (List.get xs (+ i 1)))))",
    "Bool",
    ["(List Int)"],
);

// Форма аксіоми — це те, що бачить розв'язувач:
let ax = to_smtlib_axiom(r);
```

Тепер `Sorted<Int> is List<Int> { is_sorted(self) }` є придатним до використання
типом-уточненням, де `is_sorted` виступає іменованим предикатом, який
SMT-розв'язувач може розгортати за вимогою.

---

## Перехресні посилання {#cross-references}

- **[Верифікація → рефлексія уточнень](/uk/docs/verification/refinement-reflection)** — користувацька поверхня.
- **[Верифікація → доведення](/uk/docs/verification/proofs)** — DSL теорем і лем, що створює ці сертифікати.
- **[Архітектура → інтеграція SMT](/uk/docs/architecture/smt-integration)** — як розв'язувач споживає ці типи.
- **[Архітектура → байткод VBC](/uk/docs/architecture/vbc-bytecode)** — секція `proof_certificates` в архіві VBC.
