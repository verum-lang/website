---
sidebar_position: 2
title: proof
description: "Пакеты proof-carrying code и отражение уточнений — каждый публичный тип."
status: regression-only
locale: "ru"
canonicalId: "stdlib/proof"
canonicalSha256: "91c1f21170ee632d"
slug: "/ru/docs/stdlib/proof"
---

# `core.proof` — Инфраструктура доказательств {#core-proof-proof-infrastructure}

Поддержка времени выполнения для хранения пакетов доказательств, отражения уточнений, комбинаторов
тактик и моста с ядром доказательств. Эти контейнеры хранят артефакты; само по себе создание пакета или добавление
`@verify(certified)` не является логическим принятием. Портативный верификатор и
разработчик с областями видимости (scoped elaborator) отделены от этих носителей времени выполнения; см.
[профиль верификации](../verification/knowledge-systems.md).

Более ранняя библиотечная модель `core.verify.kernel_v0` также отличается от нативного
ядра проверки. Её незавершённые подпрограммы подстановки/редукции не должны
рассматриваться как верифицированная реализация или доказательство корректности промышленного ядра.

| Файл | Содержимое |
|---|---|
| `pcc.vr` | `GoalHash`, `ProofCertificate`, `ProofBundle`, `BundleMetadata`, операции над пакетами |
| `reflection.vr` | `ReflectedFunction`, `ReflectabilityVerdict`, валидация и рендеринг SMT-LIB |
| `kernel_bridge.vr` | Примитивы трансляции термов доказательств из AST в ядро |
| `tactics/` | Комбинаторы тактик, встроенные тактики и регистрация пользовательских тактик |
| `contracts_old.vr` | Вспомогательные средства контрактов для снимков `old(...)` |

---

## Proof-Carrying Code — `pcc.vr` {#proof-carrying-code-pcc-vr}

Пакет доказательств в стиле Некулы: модуль VBC (байткода Verum) может нести сертификаты
для SMT-целей, закрытых при его компиляции, чтобы конечные потребители
могли повторно верифицировать доказательства без вызова всего компилятора.

### `GoalHash` {#goalhash}

```verum
type GoalHash is { digest: Text };         // SHA-256 от SMT-LIB цели

fn goal_hash(digest: Text) -> GoalHash
```

### `ProofCertificate` {#proofcertificate}

```verum
type ProofCertificate is {
    goal_text: Text,                     // отрендеренная SMT-LIB цель
    solver: Text,                        // "backend-a" | "backend-b" | "portfolio" | "manual"
    proof_object: Text,                  // нативный терм доказательства решателя (base64)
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

Текущая статистика доступна в самом пакете через
`b.metadata.certificate_count` и `b.metadata.total_duration_ms`:
`empty_bundle` инициализирует оба поля нулём, `bundle_add` обновляет их
идемпотентно при совпадении хеша цели (заменяя прежнюю запись и корректируя
`total_duration_ms` на разность длительностей без повторного подсчёта
`certificate_count`), `bundle_remove` уменьшает оба счётчика при наличии
дайджеста, а `bundle_clear` сбрасывает все записи, сохраняя `compiler_version`
и `source_path`. `GoalHash` и `ProofCertificate` реализуют `PartialEq`, `Eq`,
`Display` и `Debug` (`GoalHash` также реализует `Hash` и `Clone`). Чтобы
объединить два пакета, примените свёртку `bundle_add` по записям отображения
`certificates` второго пакета.

### Пример {#example}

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

### Встраивание в VBC {#embedding-into-vbc}

`verum_vbc` сериализует `ProofBundle` в секцию `proof_certificates`
архива VBC, когда действует `@verify(certified)`.
Потребитель может:

- **доверять** сертификату и пропустить верификацию;
- **повторно верифицировать** офлайн, передав `cert.goal_text` + `cert.proof_object`
  обратно в указанный `solver`;
- **отклонить**, если пакет отсутствует или недействителен.

---

## Отражение уточнений — `reflection.vr` {#refinement-reflection-reflection-vr}

Позволяет пользовательским чистым предикатам выступать в роли определений в SMT-решателе.
**Шлюз корректности** гарантирует, что отражаться могут только чистые,
замкнутые функции из одного выражения — остальные оставляются
компилятором неинтерпретируемыми.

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

`try_reflected_fn` проверяет совпадение длин списков параметров и их сортов,
отклоняя небезопасные идентификаторы и сорта SMT-LIB (возвращая `Maybe.None`
вместо паники на недоверенных входных данных).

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

Функция является отражаемой тогда и только тогда, когда выполняются все три условия. Типичные
причины отказа: вызовы ввода-вывода, неструктурная рекурсия без
меры убывания, свободные переменные, захваченные из окружения.

### Рендеринг SMT-LIB {#smt-lib-rendering}

```verum
public fn to_smtlib_decl(f: ReflectedFunction) -> Text;
public fn to_smtlib_axiom(f: ReflectedFunction) -> Text;
```

- `to_smtlib_decl` генерирует `(declare-fun NAME (S₁ … Sₙ) S)` —
  объявление неинтерпретируемой функции.
- `to_smtlib_axiom` генерирует `(assert (forall ((x₁ S₁) … (xₙ Sₙ))
  (= (NAME x₁ … xₙ) BODY)))` — или `(assert (= (NAME) BODY))` для
  нульарных функций. Это универсально квантифицированное равенство, а не
  рекурсивное определение, поэтому решатель остаётся во фрагментах логики первого порядка
  без необходимости поддержки `define-fun-rec`.

### Пример {#example-1}

```verum
fn is_sorted(xs: &List<Int>) -> Bool {
    forall i in 0..xs.len() - 1. xs[i] <= xs[i + 1]
}

// Компилятор генерирует эквивалентную ReflectedFunction:
let r = reflected_fn(
    "is_sorted",
    ["xs"],
    "(forall ((i Int)) (=> (and (>= i 0) (< i (- (List.len xs) 1))) (<= (List.get xs i) (List.get xs (+ i 1)))))",
    "Bool",
    ["(List Int)"],
);

// Аксиомная форма — это то, что видит решатель:
let ax = to_smtlib_axiom(r);
```

Теперь `Sorted<Int> is List<Int> { is_sorted(self) }` является пригодным
типом-уточнением, где `is_sorted` выступает именованным предикатом, который SMT-решатель
может разворачивать по требованию.

---

## Перекрёстные ссылки {#cross-references}

- **[Верификация → отражение уточнений](/ru/docs/verification/refinement-reflection)** — пользовательский интерфейс.
- **[Верификация → доказательства](/ru/docs/verification/proofs)** — DSL теорем и лемм, порождающий эти сертификаты.
- **[Архитектура → интеграция с SMT](/ru/docs/architecture/smt-integration)** — как решатель потребляет эти типы.
- **[Архитектура → байткод VBC](/ru/docs/architecture/vbc-bytecode)** — секция `proof_certificates` архива VBC.
