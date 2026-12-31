---
sidebar_position: 3
title: "Взаимодействие теорий (theory interop)"
description: "Реестр теорий, трансляция расширением Кана, аудит согласованности спуска, протокол обмена JSON-RPC, координаты MSFS, замыкание конгруэнтности Ньивенхёйса–Оливераса и межфреймворковые мосты Мориты."
status: partial
status_detail: "Тесты соответствия в интерпретаторе проходят по всем 5 подмодулям в core-tests/theory_interop: bridges имеет статус complete (при этом oc_dc_bridge имеет собственный частичный набор), а core, protocol, congruence_closure, coord и coord_ordinal имеют частичное покрытие; паритет с нативным AOT и наборы MsfsCoord/MsfsTheoremCoord отслеживаются отдельно."
locale: "ru"
canonicalId: "stdlib/theory-interop"
canonicalSha256: "106d56406d514ec7"
slug: "/ru/docs/stdlib/theory-interop"
---

# `core.theory_interop` — примитивы обмена теориями {#core-theoryinterop-theory-interchange-primitives}

`core.theory_interop` организует, транслирует и проверяет **формально
представленные теории** как объекты в ∞-топосе. Он предназначен для
инфраструктуры доказательств и внешнего инструментария (мостов к системам
доказательства теорем, плагинов IDE и трансляторов с поддержкой LLM), которые
обмениваются формальными теориями или сравнивают их между системами.

- **Уровень колец:** Кольцо 5 (`domain`) в `core/rings.toml`; лёгкий по
  зависимостям подмодуль `core.theory_interop.coord` расположен ниже, в
  **Кольце 3 (`runtime`)**, чтобы `core.math.frameworks.registry` и
  инструменты аудита могли разрешать координаты, не подтягивая полный слой
  ∞-топоса или JSON-RPC.
- **Путь монтирования:** `core.theory_interop` (подмодули `core`, `protocol`,
  `coord`, `congruence_closure` и `bridges`).

:::caution{title="Целевая аудитория"}
Если вы пишете обычный прикладной код, этот модуль вам не нужен. Если вы
создаёте инструментарий верификации, мосты к ассистентам доказательств или
автоматизированные сервисы сравнения теорий поверх Verum, читайте дальше.
:::

## Структура модуля {#module-layout}

| Подмодуль | Кольцо | Операции |
| --- | --- | --- |
| `core.theory_interop.core` | Кольцо 5 | Загрузка теорий, трансляция утверждений (вручную или с помощью оракула), проверка согласованности спуска, аудит графов зависимостей и классификация вердиктов |
| `core.theory_interop.protocol` | Кольцо 5 | Сетевые типы JSON-RPC 2.0, типизированные парсеры параметров, сервер с состоянием и диспетчер методов |
| `core.theory_interop.coord` | Кольцо 3 | Классификация вердиктов обструкции (`TranslationVerdict`), алгебра счётных ординалов `Ordinal` и координаты MSFS `(framework, ν, τ)` |
| `core.theory_interop.congruence_closure` | Кольцо 5 | Замыкание конгруэнтности Ньивенхёйса–Оливераса над конечными ориентированными ациклическими графами (DAG) основных термов |
| `core.theory_interop.bridges` | Кольцо 5 | Реестр межфреймворковых мостов Мориты (`MORITA_PAIR_OC_DC`, `MORITA_PAIR_OWL2_HTT`) и направленные маркеры трансляции |

## Стек архитектуры {#architecture-stack}

`core.theory_interop` — это **прикладной слой** над математическим
фундаментом [`core.math`](/ru/docs/stdlib/math). Другие потребители
`core.math` — верификация, метатеоремы корректности ядра и логика разделения —
не несут накладных расходов на импорт JSON-RPC-сервера или реестра мостов.

```text
Прикладной слой обмена теориями (core.theory_interop)
 ├── core.vr               — load_theory, translate, translate_with_oracle, check_coherence, audit
 ├── protocol.vr           — JSON-RPC-сервер (theory/list, theory/load, claim/translate, …)
 ├── coord.vr              — TranslationVerdict, Ordinal, MsfsCoord, MsfsTheoremCoord (Кольцо 3)
 ├── congruence_closure.vr — замыкание конгруэнтности основных термов Ньивенхёйса–Оливераса
 └── bridges/              — owl2_to_htt, htt_to_owl2, oc_dc_bridge, реестр MoritaBridgePair
        │
        ▼
Математический фундамент (core.math)
 ├── epistemic.vr       — EpistemicStatus, Theory, Claim, распространение статусов
 ├── infinity_topos.vr  — ∞-топос, спуск, нарушения согласованности
 ├── kan_extension.vr   — Lan/Ran, категории запятой, обструкция
 ├── quantum_logic.vr   — квантовые эпистемические состояния, матрицы плотности
 ├── giry.vr            — монада Жири, LlmOracle, sample_above
 ├── cohesive.vr        — связные модальности (Π ⊣ Disc ⊣ Γ ⊣ coDisc)
 ├── day_convolution.vr — свёртка Дэя ⊗, когнитивное расширение
 └── hott.vr            — кубическая HoTT, типы путей, эквивалентности
```

## Выбор подмодуля взаимодействия теорий {#choosing-a-theory-interop-submodule}

| Задача | Что использовать | Основная поверхность |
| --- | --- | --- |
| Загружать графы утверждений, выполнять ручные или поддерживаемые оракулом трансляции, проверять согласованность спуска и аудировать циклы/висячие ссылки | `core.theory_interop.core` | `TheoryRegistry`, `load_theory`, `translate`, `translate_with_oracle`, `check_coherence`, `audit_theory` |
| Публиковать реестр теорий, трансляцию, аудит и проверки согласованности поверх строгой границы JSON-RPC 2.0 | `core.theory_interop.protocol` | `TheoryInteropServer`, `JsonRpcRequest`, `handle_request`, `serve_request` |
| Разрешать координаты MSFS `(framework, ν, τ)`, сравнивать счётные ординалы или классифицировать вердикты обструкции на Кольце 3 | `core.theory_interop.coord` | `Ordinal`, `MsfsCoord`, `MsfsTheoremCoord`, `TranslationVerdict`, `verdict_of` |
| Разрешать равенство основных термов над конечными DAG с гарантированным завершением | `core.theory_interop.congruence_closure` | `Term`, `EquationSet`, `congruence_close`, `closure_merged`, `closure_representative` |
| Инспектировать реестры двунаправленных мостов Мориты (`OC ↔ DC`, `OWL 2 ↔ HTT`) или выполнять конструктивные калибровочные решения | `core.theory_interop.bridges` | `MoritaBridgePair`, `registered_morita_pairs`, `owl2_to_htt`, `htt_to_owl2`, `oc_dc_bridge` |
| Использовать базовые математические примитивы или автономную проверку доказательств ядром без JSON-RPC и мостов | [`core.math`](/ru/docs/stdlib/math), [`core.proof`](/ru/docs/stdlib/proof) | `epistemic`, `infinity_topos`, `kan_extension`, `ProofCertificate` |

## Быстрый старт {#quick-start}

```verum
mount core.math.epistemic.{Theory, Claim, ClaimType, EpistemicStatus};
mount core.theory_interop.core.{new_registry, load_theory};

fn main() {
    let mut registry = new_registry();
    let mut theory = Theory.new("Geometry");
    assert(theory.add_claim(Claim.new(
        "point",
        ClaimType.Concept,
        "An object in the plane",
        EpistemicStatus.Definition,
    )));
    let loaded = load_theory(&mut registry, theory).unwrap();
    assert_eq(loaded.claim_count(), 1);
    assert_eq(loaded.handle(), 1);
}
```

## Основные операции (`core.theory_interop.core`) {#core-operations-core-theoryinterop-core}

### Реестр и загрузка теорий {#registry-and-theory-loading}

`new_registry()` возвращает пустой `TheoryRegistry`. `list_theories(&registry)`
возвращает зарегистрированные имена в порядке загрузки. `find_theory(&registry, &name)`
возвращает `Maybe<&LoadedTheory>`. `load_theory(&mut registry, theory)` возвращает
`Maybe.None` при пустом или дублирующемся имени, не расходуя дескриптор; каждая
принятая теория получает следующий последовательный целочисленный дескриптор,
начиная с `1`.

`Theory.new(name)` создаёт пустой именованный граф утверждений. `add_claim(claim)`
принимает каждый непустой идентификатор утверждения единожды в порядке вставки
(что определяет целочисленные индексы, используемые в отображениях утверждений).
`add_dependency(source, target)` регистрирует ребро предпосылки от известного
утверждения, отклоняя пустые цели и дублирующиеся рёбра, но сохраняя отсутствующие
цели, чтобы аудитор мог сообщить о них как о висячих ссылках.

| Тип / Функция | Сигнатура | Семантика |
| --- | --- | --- |
| `TheoryRegistry` | `{ theories: List<LoadedTheory>, translations: List<TranslationRecord>, next_handle: Int }` | Реестр загруженных теорий и записанных трансляций в памяти |
| `new_registry` | `fn() -> TheoryRegistry` | Создать пустой реестр (`next_handle: 1`) |
| `LoadedTheory` | `{ theory: Theory, registry_handle: Int, claim_count: Int, dependency_count: Int }` | Методы: `handle(&self) -> Int`, `claim_count(&self) -> Int`, `dependency_count(&self) -> Int`, `snapshot(&self) -> Theory` |
| `load_theory` | `fn(registry: &mut TheoryRegistry, theory: Theory) -> Maybe<LoadedTheory>` | Зарегистрировать уникальное непустое имя теории |
| `find_theory` | `fn(registry: &TheoryRegistry, name: &Text) -> Maybe<&LoadedTheory>` | Заимствовать запись зарегистрированной теории по имени |
| `list_theories` | `fn(registry: &TheoryRegistry) -> List<Text>` | Зарегистрированные имена в порядке допуска |
| `TheoryRegistry.has_translation` | `fn(&self, source: &Text, target: &Text) -> Bool` | `true` тогда и только тогда, когда для `(source, target)` существует запись трансляции |
| `TheoryRegistry.translate_claims` | `fn(&mut self, source: &Text, target: &Text, mapping: &List<(Int, Int)>) -> Maybe<TranslationResult>` | Провалидировать и записать (или атомарно заменить) отображение утверждений; некорректные отображения сохраняют прежнюю запись |

### Трансляция и отображение с помощью оракула {#translation-and-oracle-assisted-mapping}

Каждое целевое утверждение получает слот в `TranslationResult`.
`optimistic_rank(index)` возвращает самый сильный ранг исходного статуса,
отображённого в данную цель, а `conservative_rank(index)` — самый слабый (оба
возвращают `Maybe.None` для неотображённых целей или индексов вне диапазона).
`target_count()` подсчитывает все целевые утверждения, включая неотображённые.

Для каждой отображённой цели локальная обструкция равна
`min(|conservative - original| / max(original, 1), 1.0)`. Каждая неотображённая
цель вносит вклад `1.0`. `quality()` равно `1.0 - average_obstruction()`, а
пустая целевая теория имеет качество `1.0`.

| Тип / Функция | Сигнатура | Семантика |
| --- | --- | --- |
| `TranslationRecord` | `{ source_name: Text, target_name: Text, mapping: List<(Text, Text)>, deviation: Float }` | Сохранённое соответствие между двумя именованными теориями |
| `TranslationResult` | Методы: `target_count(&self) -> Int`, `optimistic_rank(&self, index: Int) -> Maybe<Int>`, `conservative_rank(&self, index: Int) -> Maybe<Int>`, `average_obstruction(&self) -> Float`, `maximum_obstruction(&self) -> Float`, `quality(&self) -> Float` | Границы статусов по целям и агрегированная статистика обструкции |
| `translate` | `fn(source: &LoadedTheory, target: &LoadedTheory, partial_map: &List<(Int, Int)>) -> Maybe<TranslationResult>` | Вычисляет частичную функцию из пар `(source_idx, target_idx)`; возвращает `Maybe.None` при повторяющихся исходных индексах или индексах вне диапазона |
| `translate_with_oracle` | `fn<C: InfinityCategory, D: InfinityCategory>(source: &LoadedTheory, target: &LoadedTheory, oracle: &LlmOracle<C, D>, confidence: Float{> 0.0 && <= 1.0}) -> Maybe<TranslationResult>` | Вызывает `sample_above(oracle, &ctx, confidence)` для каждого исходного утверждения, используя `ContextEmbedding`, полученный из ID утверждения, разрешает совпадающие целевые ID утверждений, пропускает отсутствующие в словаре или низкодостоверные записи и делегирует в `translate` |
| `translation_verdict` | `fn(result: &TranslationResult) -> TranslationVerdict` | Классифицирует `result.average_obstruction()` через `verdict_of` |
| `translation_admits` | `fn(result: &TranslationResult) -> Bool` | `true` для любого вердикта, кроме `TranslationVerdict.Untranslatable` |

### Проверка согласованности {#coherence-checking}

`check_coherence(&registry, &pairs)` инспектирует записанные трансляции для
переданных упорядоченных пар имён теорий. Отсутствующие записи порождают
нарушения; для компонуемых пар функция проверяет, что отображённые утверждения
продолжаются в следующую теорию, и сравнивает прямые трансляции с
композиционными трансляциями и отклонениями.

`CoherenceResult` реализует `Display` и `Debug` (`Eq` намеренно опущен,
поскольку `Obstruction` несёт `List<CoherenceViolation>`).

| Тип / Функция | Сигнатура | Семантика |
| --- | --- | --- |
| `CoherenceResult` | `Coherent { global_quality: Float } \| Obstruction { violations: List<CoherenceViolation>, severity: Float }` | Методы: `violation_count(&self) -> Int`, `obstruction_severity(&self) -> Maybe<Float>` |
| `check_coherence` | `fn(registry: &TheoryRegistry, translation_pairs: &List<(Text, Text)>) -> CoherenceResult` | Проверка согласованности спуска по записанным трансляциям |
| `is_coherent` | `fn(result: &CoherenceResult) -> Bool` | `true` для `Coherent`, `false` для `Obstruction` (даже если `severity == 0.0`) |
| `coherence_quality` | `fn(result: &CoherenceResult) -> Float` | Возвращает `global_quality` при `Coherent` или `max(0.0, 1.0 - severity)` при `Obstruction` |

### Аудит зависимостей (`AuditResult`) {#dependency-auditing-auditresult}

`audit_theory(&mut theory)` распространяет статусы по графу утверждений
(понижая утверждения, чьи предпосылки имеют более слабый статус) и итеративно
обходится по графу для обнаружения циклов и висячих ссылок. Здоровье
вычисляется как `1.0 - min(total_issues / claim_count, 1.0)` (или `1.0`, если
`claim_count == 0`). `audit_meta()` аудирует встроенную метатеорию из трёх
утверждений `T_meta`.

```verum
public type AuditResult is {
    theory_name:           Text,
    claim_count:           Int,
    dependency_count:      Int,
    status_changes:        List<StatusChange>,
    circular_dependencies: List<List<Text>>,
    dangling_references:   List<(Text, Text)>,
    health:                Float,
};
```

Методы доступа на `AuditResult` (чьи поля приватны для модуля): `name(&self) -> Text`,
`claim_count(&self) -> Int`, `dependency_count(&self) -> Int`,
`status_change_count(&self) -> Int`, `cycle_count(&self) -> Int`,
`dangling_count(&self) -> Int` и `health(&self) -> Float`.

Внутренние доказанные формальные теоремы (`@verify(formal)`, `proof by auto`,
приватные для модуля в `core.theory_interop.core`): `yoneda_fully_faithful`,
`translation_quality_bounded`, `coherent_translations_compose`,
`meta_audit_succeeds` и `zero_obstruction_exact`.

## Сетевой протокол JSON-RPC (`core.theory_interop.protocol`) {#json-rpc-wire-protocol-core-theoryinterop-protocol}

### Типы конверта и вспомогательные функции ответа {#envelope-types-and-response-helpers}

| Тип / Функция | Сигнатура / Поля | Семантика |
| --- | --- | --- |
| `JsonRpcRequest` | `{ id: Int, method: Text, params: Text }` *(приватные поля)* | Конструктор `JsonRpcRequest.new(id, method, params)`; `id = -1` помечает уведомления |
| `JsonRpcResponse` | `{ id: Int, result: Maybe<Text>, error: Maybe<JsonRpcError> }` *(приватные поля)* | Методы доступа `id(&self) -> Int`, `result(&self) -> Maybe<Text>`; заполнено ровно одно из `result` или `error` |
| `JsonRpcError` | `{ code: Int, message: Text }` *(приватные поля)* | Реализует `Display`, `Debug`, `PartialEq`, `Eq` |
| `make_request` | `fn(method: Text, params: Text) -> JsonRpcRequest` | Удобный конструктор, задающий `id = 1` |
| `is_ok` | `fn(resp: &JsonRpcResponse) -> Bool` | `true` тогда и только тогда, когда `resp.result` есть `Maybe.Some(_)` |
| `is_err` | `fn(resp: &JsonRpcResponse) -> Bool` | `true` тогда и только тогда, когда `resp.error` есть `Maybe.Some(_)` |
| `error_code` | `fn(resp: &JsonRpcResponse) -> Int` | Возвращает числовой код ошибки или `0` при отсутствии ошибки |

### Типизированные записи параметров и парсеры {#typed-parameter-records-and-parsers}

Декодеры параметров разбирают один полный документ JSON через строгий парсер
(`core.encoding.json.parse_strict`) и отклоняют дублирующиеся ключи объектов,
неизвестные поля внутри тел теорий или пустые идентификаторы. `body` при
загрузке или массив пар (`map` / `pairs`) можно передавать как напрямую в виде
JSON, так и вложенно в виде строки в кодировке JSON.

| Запись | Поля | Функция разбора |
| --- | --- | --- |
| `LoadParams` | `{ theory: Theory }` *(приватное поле)* | `parse_load_params(params: &Text) -> Maybe<LoadParams>` — ожидает `name` и `body` (`claims` и/или `dependencies`) |
| `TranslateParams` | `{ source: Text, target: Text, mapping: List<(Int, Int)> }` *(приватные поля)* | `parse_translate_params(params: &Text) -> Maybe<TranslateParams>` — ожидает `source`, `target` и необязательный `map` |
| `AuditParams` | `{ theory_name: Text }` *(приватное поле)* | `parse_audit_params(params: &Text) -> Maybe<AuditParams>` — ожидает `theory` |
| `CoherenceParams` | `{ pairs: List<(Text, Text)> }` *(приватное поле)* | `parse_coherence_params(params: &Text) -> Maybe<CoherenceParams>` — ожидает `pairs` |

Каждый объект утверждения в `body.claims` должен содержать ровно четыре поля:
`id`, `claim_type` (имя варианта `ClaimType`), `content` и `status` (имя
варианта `EpistemicStatus`).

### Сервер и каталог методов {#server-and-method-catalogue}

`new_server()` возвращает пустой `TheoryInteropServer`.
`handle_request(&mut server, req)` (обёрнутый в `serve_request`, который
реэкспортируется в корне зонтичного модуля `core.theory_interop`)
диспетчеризует один запрос и возвращает ответ на него.

| Метод | Параметры | Успешный результат JSON |
| --- | --- | --- |
| `theory/list` | JSON-объект (`{}`) | Массив имён зарегистрированных теорий в порядке загрузки |
| `theory/load` | `name`, `body` | `{ "loaded": true, "name": "...", "handle": <Int> }` |
| `theory/audit` | `theory` | `theory`, счётчики (`claims`, `dependencies`, `status_changes`, `circular_dependencies`, `dangling_references`) и `health` (аудирует владеемый снимок) |
| `claim/translate` | `source`, `target`, необязательный `map` | `optimistic_count`, `conservative_count`, `obstruction_avg`, `obstruction_max`, `quality` |
| `theory/coherence` | `pairs` | `{ "coherent": true, "global_quality": ..., "violations": [] }` или `{ "coherent": false, "severity": ..., "violation_count": ... }` |
| `meta/audit` | JSON-объект (`{}`) | Результат аудита встроенной метатеории `T_meta` |

**Коды ошибок, возвращаемые диспетчером:**

| Код | Значение |
| --- | --- |
| `-32601` | Неизвестный метод |
| `-32602` | Недопустимые или некорректно оформленные параметры, дублирующееся имя теории либо отображение утверждений вне диапазона |
| `1001` | Именованная теория не найдена в реестре |
| `1002` | Для запрошенной пары теорий не записана трансляция при вызове `theory/coherence` |

Пример полезной нагрузки параметров для `theory/load`:

```json
{"name":"Geometry","body":{"claims":[{"id":"point","claim_type":"Concept","content":"An object in the plane","status":"Definition"}],"dependencies":[]}}
```

## Межфреймворковые мосты (`core.theory_interop.bridges`) {#cross-framework-bridges-core-theoryinterop-bridges}

`core.theory_interop.bridges` регистрирует пакеты направленных маркеров
трансляции в виде унифицированных записей `MoritaBridgePair`, проверяемых
командой `verum audit --bridge-discharge`.

| Элемент | Сигнатура / Значение | Семантика |
| --- | --- | --- |
| `MoritaBridgePair` | `{ public forward_framework, public inverse_framework, public verdict: TranslationVerdict, public forward_markers: Int, public inverse_markers: Int }` | Запись метаданных для двунаправленной пары мостов |
| `is_morita_equivalent` | `fn(pair: MoritaBridgePair) -> Bool` | `true` тогда и только тогда, когда `pair.verdict` равен `TranslationVerdict.Morita` |
| `bridge_admits_round_trip` | `fn(pair: MoritaBridgePair) -> Bool` | Делегирует в `verdict_admits(pair.verdict)` |
| `marker_pairing_balanced` | `fn(pair: MoritaBridgePair) -> Bool` | `true` тогда и только тогда, когда `pair.forward_markers == pair.inverse_markers` |
| `bridge_round_trip_property` | `axiom` с `@framework(diakrisis, ...)` | Обобщённое утверждение корректности о сбалансированном спаривании и допустимом полном цикле |
| `MORITA_PAIR_OC_DC` | `forward: "oc_articulation"`, `inverse: "dc_enactment"`, маркеры `1` / `1` | Зарегистрированная пара Мориты AC/OC |
| `MORITA_PAIR_OWL2_HTT` | `forward: "owl2_fs"`, `inverse: "lurie_htt"`, маркеры `31` / `31` | Зарегистрированная пара Мориты OWL 2 ↔ HTT для разрешимого фрагмента DL |
| `registered_morita_pairs` | `fn() -> List<MoritaBridgePair>` | Возвращает `[MORITA_PAIR_OC_DC, MORITA_PAIR_OWL2_HTT]` |

### `bridges.owl2_to_htt` и `bridges.htt_to_owl2` {#bridges-owl2tohtt-and-bridges-htttoowl2}

Прямой мост (`owl2_to_htt.vr`) отображает операторы прямой семантики OWL 2
(`core.math.frameworks.owl2_fs`) в категориальные образы HTT Лури (предпучки,
мономорфизмы, сопряжённые пары, пределы/копределы и обогащённые функторы), а
обратный мост (`htt_to_owl2.vr`) отображает эти образы HTT обратно в прообразы
OWL 2 для разрешимого фрагмента DL. Оба моста объявляют **31 спаренную
публичную аксиому трансляции**, соответствующую `MORITA_PAIR_OWL2_HTT`
(`forward_markers: 31`, `inverse_markers: 31`), в шести категориях: 5 аксиом
уровня классов, 6 аксиом объектных свойств, 8 аксиом характеристических
флагов, 7 аксиом выражений классов, 2 аксиомы индивидов и 3 аксиомы свойств
данных (`DataProperty`, `DataSomeValuesFrom` и `DataAllValuesFrom`).

Каждая аксиома и в `owl2_to_htt.vr`, и в `htt_to_owl2.vr` параметризована
свидетелями над протоколом OWL 2 `Interpretation` и исходными выражениями
с непустыми предложениями `ensures`, привязанными к `Interpretation`.

:::note{title="Область фрагмента OWL 2 ↔ HTT"}
Эквивалентность Мориты точна для фрагмента прямой семантики OWL 2 DL без
внесения предположения замкнутого мира; высшие объекты HTT за пределами
разрешимого фрагмента DL лишь аппроксимируются.
:::

### `bridges.oc_dc_bridge` {#bridges-ocdcbridge}

Работает с типами `Articulation` и `Enactment` из `core.action`:

| Элемент | Вид / Сигнатура | Семантика |
| --- | --- | --- |
| `translate` | `fn(alpha: Articulation) -> Enactment` | Левый сопряжённый функтор `epsilon(alpha)` |
| `inverse` | `fn(e: Enactment) -> Articulation` | Правый сопряжённый функтор `alpha_of(e)` |
| `canonicalize` | `fn(alpha: Articulation) -> Articulation` | Тождественный канонический представитель на текущем фрагменте |
| `GaugeDecision` | `Equivalent { canonical_rep } \| Distinct { left_normal, right_normal }` | Конструктивное свидетельство эквивалентности/разделимости |
| `decide_gauge_on_fragment` | `fn(alpha_1: Articulation, alpha_2: Articulation) -> GaugeDecision` | Конструктивно сравнивает канонизированные артикуляции |
| `GaugeVerdict` | `Decidable \| SemiDecidable \| Undecidable` | Операциональная классификация разрешимости |
| `gauge_verdict_for` | `fn(_alpha_1: &Articulation, _alpha_2: &Articulation) -> GaugeVerdict` | В настоящее время консервативно возвращает `GaugeVerdict.SemiDecidable` для любой пары |
| `RoundTripCertificate`, `Sigma1Certificate`, `UndecidabilityReduction` | Записи-свидетельства | Структурированные свидетельства для аксиом главы 16 Diakrisis (`round_trip_property`, `gauge_decidability_finite`, `gauge_semi_decidability_recursive`, `gauge_undecidable_general`) |

## Координаты MSFS и ординальная алгебра (`core.theory_interop.coord`) {#msfs-coordinates-and-ordinal-algebra-core-theoryinterop-coord}

### `Ordinal` {#ordinal}

`Ordinal` кодирует счётные ординалы вида `ω · n + k` ниже `ε_0` через
`{ public omega_coefficient: Int, public finite_offset: Int }`, упорядоченные
лексикографически. Оба компонента должны быть неотрицательными; конструкторы
сохраняют сырые входные значения `Int` для диагностики, тогда как
некорректные пары с отрицательными значениями не имеют ординального порядка
и допустимого текстового представления.

| Функция | Сигнатура | Семантика |
| --- | --- | --- |
| `ord_zero` | `fn() -> Ordinal` | `0` (`omega_coefficient: 0, finite_offset: 0`) |
| `ord_finite` | `fn(n: Int) -> Ordinal` | Конечный ординал `n` |
| `ord_omega` | `fn() -> Ordinal` | `ω` (`omega_coefficient: 1, finite_offset: 0`) |
| `ord_omega_plus` | `fn(k: Int) -> Ordinal` | `ω + k` |
| `ord_omega_times` | `fn(n: Int) -> Ordinal` | `ω · n` |
| `ord_omega_times_plus` | `fn(n: Int, k: Int) -> Ordinal` | `ω · n + k` |
| `ord_lt` | `fn(a: Ordinal, b: Ordinal) -> Bool` | Лексикографический строгий порядок (`omega_coefficient`, затем `finite_offset`); `false`, если у любого из операндов есть отрицательный компонент |
| `ord_eq` | `fn(a: Ordinal, b: Ordinal) -> Bool` | Структурное покомпонентное равенство (включая некорректные пары) |
| `ord_max` | `fn(a: Ordinal, b: Ordinal) -> Ordinal` | Лексикографический максимум; распространяет некорректный операнд, если одна из сторон некорректна |
| `ord_is_finite` | `fn(o: Ordinal) -> Bool` | `true` тогда и только тогда, когда `o` корректен и `o.omega_coefficient == 0` |
| `ord_is_transfinite` | `fn(o: Ordinal) -> Bool` | `true` тогда и только тогда, когда `o` корректен и `o.omega_coefficient > 0` |
| `ord_as_text` | `fn(o: Ordinal) -> Text` | Форматирует `"0"`, `"2"`, `"12"`, `"ω"`, `"ω+1"`, `"ω·2+1"` и т. д., либо `"invalid"`, если любой из компонентов отрицателен |

### `MsfsLabel`, `MsfsCoordOrigin`, `MsfsCoord` и `MsfsTheoremCoord` {#msfslabel-msfscoordorigin-msfscoord-and-msfstheoremcoord}

Объявления координат различают происхождение метки `(ν, τ)` фреймворка
(`tau == true` для интенсионального, `false` для экстенсионального) вместо
синтеза запасной метки для неизвестных фреймворков:

- `MsfsLabel { public ordinal: Ordinal, public tau: Bool }` — корректная
  координатная метка `(ν, τ)`.
- `MsfsCoordOrigin` — `Catalogue(Ordinal, Bool) | Supplied(Ordinal, Bool) | Unregistered | MetaClassifier`.
- `MsfsCoord { framework: Text, origin: MsfsCoordOrigin }` — связывает имя
  фреймворка с его происхождением (`msfs_coord(framework, ordinal, tau)`
  конструирует запись `MsfsCoordOrigin.Supplied`; `coord_of(articulation)`
  ищет фреймворк артикуляции во встроенном каталоге).
- Аксессоры: `coord_framework(c) -> Text`,
  `coord_origin(c) -> MsfsCoordOrigin`,
  `coord_label(c) -> Maybe<MsfsLabel>` (возвращает `Maybe.None` для
  `Unregistered`, `MetaClassifier` или переданных некорректных
  отрицательных ординалов), `coord_as_text(c) -> Text` и
  `coord_eq(a, b) -> Bool`.
- `auto_induced_epsilon_coord(c)` сохраняет тот же `MsfsCoord`
  (верифицировано функцией `auto_induced_epsilon_coord_preserves(c)`).

| Фреймворк | Происхождение / ν | τ |
| --- | --- | --- |
| `diakrisis` | `MetaClassifier` (метка неприменима) | — |
| `actic.raw`, `zfc_two_inacc`, `hott`, `cubical`, `mltt`, `cic`, `eff`, `diakrisis_*`, `msfs_*` | `Catalogue(0)` | экстенсиональный (`false`) |
| `bounded_arithmetic_v_0` .. `bounded_arithmetic_i_delta_0` | `Catalogue(0)` .. `Catalogue(5)` | экстенсиональный (`false`) |
| `owl2_fs` | `Catalogue(1)` | интенсиональный (`true`) |
| `petz_classification` | `Catalogue(2)` | экстенсиональный (`false`) |
| `arnold_catastrophe` | `Catalogue(2)` | интенсиональный (`true`) |
| `lurie_htt` | `Catalogue(ω)` | интенсиональный (`true`) |
| `connes_reconstruction` | `Catalogue(ω)` | экстенсиональный (`false`) |
| `baez_dolan` | `Catalogue(ω + 1)` | интенсиональный (`true`) |
| `schreiber_dcct` | `Catalogue(ω + 2)` | интенсиональный (`true`) |
| Любое другое имя фреймворка | `Unregistered` (`coord_label` возвращает `Maybe.None`) | — |

`MsfsTheoremCoord { dependencies: List<MsfsCoord>, dependency_max: Maybe<MsfsLabel> }`
агрегирует межфреймворковые зависимости теоремы через
`theorem_coord(coords: List<MsfsCoord>) -> MsfsTheoremCoord` и отображает их с
помощью `theorem_coord_as_text(t)`:

- `dependency_coords(t) -> List<MsfsCoord>` возвращает входные координаты
  по порядку (включая повторения и происхождение).
- `dependency_label(t) -> Maybe<MsfsLabel>` возвращает `Maybe.Some` с
  ординальным максимумом (`ord_max`) и конъюнкцией `tau` по всем входным
  данным, когда `coords` непуст и каждая зависимость имеет корректную
  метку `coord_label`; пустой список или любая неразмеченная/некорректная
  зависимость дают `Maybe.None`. Эта свёртка вычисляет верхнюю границу
  зависимостей и никогда не устанавливает минимум суждения
  (`minimum_status=unproven`).

### `TranslationVerdict` {#translationverdict}

`TranslationVerdict` (`Morita`, `Strong`, `Moderate`, `Weak`,
`Untranslatable`; реализует `PartialEq`, `Eq`, `Clone`, `Copy`, `Display`,
`Debug`) классифицирует оценку обструкции через `verdict_of(obstruction:
Float)`. `verdict_as_text` выводит теги в нижнем регистре (`"morita"`,
`"strong"`, `"moderate"`, `"weak"`, `"untranslatable"`), а `verdict_admits`
возвращает `true` для каждого варианта, кроме `Untranslatable`.

| Обструкция | `TranslationVerdict` | `verdict_admits` |
| --- | --- | --- |
| `<= 0.0` | `TranslationVerdict.Morita` | `true` |
| `(0.0, 0.05]` | `TranslationVerdict.Strong` | `true` |
| `(0.05, 0.20]` | `TranslationVerdict.Moderate` | `true` |
| `(0.20, 0.50]` | `TranslationVerdict.Weak` | `true` |
| `> 0.50` | `TranslationVerdict.Untranslatable` | `false` |

## Замыкание конгруэнтности (`core.theory_interop.congruence_closure`) {#congruence-closure-core-theoryinterop-congruenceclosure}

`core.theory_interop.congruence_closure` реализует процедуру замыкания
конгруэнтности основных термов **Ньивенхёйса–Оливераса** поверх
`core.collections.union_find.UnionFindInt`. Пополнение Кнута–Бендикса намеренно
не применяется, так как оно может расходиться; замыкание конгруэнтности по
таблице сигнатур на конечном DAG основных термов всегда завершается не более
чем за `O(|terms|)` раундов (каждый раунд хеширует сигнатуры неконстантных
термов `"symbol|c0,c1,..."` за
`O(|terms| · α(|terms|) · arity_avg · log|terms|)`).

### Справочник API {#api-reference}

| Тип / Функция | Сигнатура / Поля | Семантика |
| --- | --- | --- |
| `Term` | `{ id: Int, symbol: Text, args: List<Int>, arity: Int }` *(приватные поля)* | Узел в целочисленно-индексированном DAG основных термов (`0..n`) |
| `term_new` | `fn(id: Int, symbol: Text, args: List<Int>) -> Term` | Сконструировать терм и кэшировать `arity` |
| `term_is_constant` | `fn(t: Term) -> Bool` | `true` тогда и только тогда, когда `t.arity == 0` |
| `term_syntactic_eq` | `fn(a: Term, b: Term) -> Bool` | Синтаксическое равенство до замыкания по `symbol`, `arity` и `args` |
| `Equation` | `{ lhs: Int, rhs: Int }` *(приватные поля)* | Входное равенство `lhs ≡ rhs` над ID термов |
| `equation_new` | `fn(lhs: Int, rhs: Int) -> Equation` | Сконструировать равенство |
| `EquationSet` | `{ terms: List<Term>, equations: List<Equation> }` *(приватные поля)* | Полный конечный универсум термов и равенства для замыкания |
| `equation_set_new` | `fn(terms: List<Term>, equations: List<Equation>) -> EquationSet` | Сконструировать набор равенств |
| `CongruenceClosure` | `{ uf: UnionFindInt, iterations_to_fixpoint: Int }` *(приватные поля)* | Итоговые классы эквивалентности и число итераций до неподвижной точки |
| `congruence_close` | `fn(eqs: EquationSet) -> CongruenceClosure` | Инициализирует `UnionFindInt` равенствами `eqs.equations` и итеративно выполняет слияния по таблице сигнатур до неподвижной точки |
| `closure_representative` | `fn(c: &CongruenceClosure, t_id: Int) -> Int` | Канонический ID представителя класса эквивалентности `t_id` |
| `closure_merged` | `fn(c: &CongruenceClosure, t1_id: Int, t2_id: Int) -> Bool` | `true` тогда и только тогда, когда `t1_id` и `t2_id` разделяют представителя |

Аксиомы доверенной границы `@framework(diakrisis, ...)` в
`congruence_closure.vr`: `congruence_close_terminates`,
`congruence_close_sound`, `congruence_close_complete` и
`gauge_decidability_via_congruence_closure`.

### Пример: вывод `f(a) ≡ f(b)` из `a ≡ b` {#example-deriving-f-a-f-b-from-a-b}

```verum
mount core.theory_interop.congruence_closure.{
    closure_merged,
    congruence_close,
    equation_new,
    equation_set_new,
    term_new,
};

fn main() {
    let t_a  = term_new(0, "a", []);
    let t_b  = term_new(1, "b", []);
    let t_fa = term_new(2, "f", [0]);
    let t_fb = term_new(3, "f", [1]);

    let eqs = equation_set_new([t_a, t_b, t_fa, t_fb], [equation_new(0, 1)]);
    let closure = congruence_close(eqs);
    assert(closure_merged(&closure, 2, 3));
}
```

## Статус {#status}

| Файл | Статус | Примечания |
| --- | --- | --- |
| `core.vr` | **partial** | [core-tests/theory_interop/core](https://github.com/verum-lang/verum/tree/main/core-tests/theory_interop/core) покрывает `TheoryRegistry`, `load_theory`, `translate`, `check_coherence`, `audit_theory`, `audit_meta` и вспомогательные функции вердиктов |
| `protocol.vr` | **partial** | [core-tests/theory_interop/protocol](https://github.com/verum-lang/verum/tree/main/core-tests/theory_interop/protocol) покрывает парсеры параметров JSON-RPC 2.0, все шесть методов сервера и пути ошибок `-32601`/`-32602`/`1001`/`1002` |
| `congruence_closure.vr` | **partial** | [core-tests/theory_interop/congruence_closure](https://github.com/verum-lang/verum/tree/main/core-tests/theory_interop/congruence_closure) покрывает конструкторы `Term`, синтаксическое равенство, распространение конгруэнтности Ньивенхёйса–Оливераса и сходимость к неподвижной точке |
| `coord.vr` | **partial** | `TranslationVerdict` ([core-tests/theory_interop/coord](https://github.com/verum-lang/verum/tree/main/core-tests/theory_interop/coord)) и `Ordinal` ([core-tests/theory_interop/coord_ordinal](https://github.com/verum-lang/verum/tree/main/core-tests/theory_interop/coord_ordinal)) проходят в интерпретаторе; наборы `MsfsCoord` / `MsfsTheoremCoord` отслеживаются отдельно |
| `bridges/` | **complete** | [core-tests/theory_interop/bridges](https://github.com/verum-lang/verum/tree/main/core-tests/theory_interop/bridges) покрывает `MORITA_PAIR_OC_DC`, `MORITA_PAIR_OWL2_HTT` и `registered_morita_pairs()`, а [core-tests/theory_interop/bridges/oc_dc_bridge](https://github.com/verum-lang/verum/tree/main/core-tests/theory_interop/bridges/oc_dc_bridge) покрывает `translate`, `inverse`, `canonicalize` и `decide_gauge_on_fragment`; `htt_to_owl2` точна на разрешимом фрагменте DL с 31 параметризованным свидетелями обратным маркером, сопоставленным 1-к-1 с `owl2_to_htt` |

## См. также {#see-also}

- **[Stdlib → math](/ru/docs/stdlib/math)** — базовые конструкции ∞-топоса, расширений Кана, эпистемических систем и Жири.
- **[Stdlib → action](/ru/docs/stdlib/action)** — типы `Articulation` и `Enactment`, используемые в `oc_dc_bridge` и `coord`.
- **[Stdlib → proof](/ru/docs/stdlib/proof)** — сертификаты доказательств для транслированных теорем.
- **[Верификация → доказательства](/ru/docs/verification/proofs)** — как транслированные теоремы оформляются в виде объявлений `theorem` в Verum.
- **[Верификация → координаты MSFS](/ru/docs/verification/msfs-coord)** — аудит операциональной согласованности координат.
- **[Верификация → OWL 2](/ru/docs/verification/owl2)** — сторона OWL 2 для моста `owl2_to_htt`.
- **[Верификация → аксиомы фреймворков](/ru/docs/verification/framework-axioms)** — аудит границ `@framework` и `@framework_translate`.
- **[Верификация → actic-dual](/ru/docs/verification/actic-dual)** — дуальность AC/OC, реализуемая в `oc_dc_bridge`.
- **[Книга рецептов → рассуждения на OWL 2](/ru/docs/cookbook/owl2-reasoning)** — сквозной пример онтологического вывода.
