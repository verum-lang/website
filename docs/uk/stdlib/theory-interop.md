---
sidebar_position: 3
title: "Інтероперабельність теорій"
description: "Реєстр теорій, переклад розширенням Кана, аудит когерентності спуску, протокол обміну JSON-RPC, координати MSFS, замикання конгруенції Ніувенгуйса–Олівераса та міжфреймворкові мости Моріти."
status: partial
status_detail: "Тести відповідності в інтерпретаторі проходять для всіх 5 підмодулів у core-tests/theory_interop: bridges має статус complete (водночас oc_dc_bridge має власний частковий набір), а core, protocol, congruence_closure, coord і coord_ordinal мають часткове покриття (partial); паритет із нативним AOT та набори MsfsCoord/MsfsTheoremCoord відстежуються окремо."
locale: "uk"
canonicalId: "stdlib/theory-interop"
canonicalSha256: "106d56406d514ec7"
slug: "/uk/docs/stdlib/theory-interop"
---

# `core.theory_interop` — примітиви обміну теоріями {#core-theoryinterop-theory-interchange-primitives}

`core.theory_interop` організовує, перекладає та аудитує **формально
представлені теорії** як об’єкти в ∞-топосі. Модуль призначений для
інфраструктури доведень та зовнішніх інструментів (мостів до систем доведення
теорем, плагінів IDE та перекладачів із підтримкою LLM), які обмінюються
формальними теоріями або порівнюють їх між системами.

- **Шар кільця:** Кільце 5 (`domain`) у `core/rings.toml`; полегшений за
  залежностями підмодуль `core.theory_interop.coord` розташовано нижче — у
  **Кільці 3 (`runtime`)**, щоб `core.math.frameworks.registry` та інструменти
  аудиту могли розв’язувати координати без підтягування всього шару ∞-топоса
  або JSON-RPC.
- **Шлях монтування:** `core.theory_interop` (підмодулі `core`, `protocol`,
  `coord`, `congruence_closure` і `bridges`).

:::caution{title="Аудиторія"}
Якщо ви пишете звичайний прикладний код, цей модуль вам не потрібен.
Якщо ви будуєте інструментарій верифікації, мости до систем доведення
теорем або сервіси автоматичного порівняння теорій поверх Verum — читайте далі.
:::

## Структура модуля {#module-layout}

| Підмодуль | Кільце | Операції |
| --- | --- | --- |
| `core.theory_interop.core` | Кільце 5 | Завантаження теорій, переклад тверджень (ручний або за допомогою оракула), перевірка когерентності спуску, аудит графів залежностей і класифікація вердиктів |
| `core.theory_interop.protocol` | Кільце 5 | Дротові типи JSON-RPC 2.0, типізовані парсери параметрів, сервер зі станом і диспетчер методів |
| `core.theory_interop.coord` | Кільце 3 | Класифікація вердиктів перешкод (`TranslationVerdict`), алгебра зліченних ординалів (`Ordinal`) і координати MSFS `(framework, ν, τ)` |
| `core.theory_interop.congruence_closure` | Кільце 5 | Замикання конгруенції Ніувенгуйса–Олівераса над скінченними DAG основних термів |
| `core.theory_interop.bridges` | Кільце 5 | Реєстр міжфреймворкових мостів Моріти (`MORITA_PAIR_OC_DC`, `MORITA_PAIR_OWL2_HTT`) і маркери спрямованого перекладу |

## Стек архітектури {#architecture-stack}

`core.theory_interop` — це **прикладний шар** над математичною основою у
[`core.math`](/uk/docs/stdlib/math). Інші споживачі `core.math` —
верифікація, метатеореми коректності ядра та логіка розділення — не платять
ціну імпортування сервера JSON-RPC чи реєстру мостів.

```text
Прикладний шар theory-interop (core.theory_interop)
 ├── core.vr               — load_theory, translate, translate_with_oracle, check_coherence, audit
 ├── protocol.vr           — JSON-RPC сервер (theory/list, theory/load, claim/translate, …)
 ├── coord.vr              — TranslationVerdict, Ordinal, MsfsCoord, MsfsTheoremCoord (Кільце 3)
 ├── congruence_closure.vr — замикання конгруенції основних термів Ніувенгуйса–Олівераса
 └── bridges/              — owl2_to_htt, htt_to_owl2, oc_dc_bridge, реєстр MoritaBridgePair
        │
        ▼
Математична основа (core.math)
 ├── epistemic.vr       — EpistemicStatus, Theory, Claim, поширення статусів
 ├── infinity_topos.vr  — ∞-топос, спуск, порушення когерентності
 ├── kan_extension.vr   — Lan/Ran, кома-категорії, перешкоди
 ├── quantum_logic.vr   — квантові епістемічні стани, матриці густини
 ├── giry.vr            — монада Жирі, LlmOracle, sample_above
 ├── cohesive.vr        — когезійні модальності (Π ⊣ Disc ⊣ Γ ⊣ coDisc)
 ├── day_convolution.vr — згортка Дея ⊗, когнітивне розширення
 └── hott.vr            — кубічна HoTT, типи шляхів, еквівалентності
```

## Вибір підмодуля інтероперабельності теорій {#choosing-a-theory-interop-submodule}

| Потреба | Використовуйте | Основна поверхня |
| --- | --- | --- |
| Завантажувати графи тверджень, виконувати ручні або підтримувані оракулом переклади, перевіряти когерентність спуску та аудитувати цикли й висячі посилання | `core.theory_interop.core` | `TheoryRegistry`, `load_theory`, `translate`, `translate_with_oracle`, `check_coherence`, `audit_theory` |
| Надавати реєстр теорій, переклад, аудит і перевірки когерентності через сувору межу JSON-RPC 2.0 | `core.theory_interop.protocol` | `TheoryInteropServer`, `JsonRpcRequest`, `handle_request`, `serve_request` |
| Розв’язувати координати MSFS `(framework, ν, τ)`, порівнювати зліченні ординали або класифікувати вердикти перешкод у Кільці 3 | `core.theory_interop.coord` | `Ordinal`, `MsfsCoord`, `MsfsTheoremCoord`, `TranslationVerdict`, `verdict_of` |
| Розв’язувати рівність основних термів над скінченними DAG із гарантованим завершенням | `core.theory_interop.congruence_closure` | `Term`, `EquationSet`, `congruence_close`, `closure_merged`, `closure_representative` |
| Інспектувати реєстри двонапрямлених мостів Моріти (`OC ↔ DC`, `OWL 2 ↔ HTT`) або виконувати конструктивні калібрувальні рішення | `core.theory_interop.bridges` | `MoritaBridgePair`, `registered_morita_pairs`, `owl2_to_htt`, `htt_to_owl2`, `oc_dc_bridge` |
| Використовувати базові математичні примітиви або автономну перевірку доведень ядром без JSON-RPC і мостів | [`core.math`](/uk/docs/stdlib/math), [`core.proof`](/uk/docs/stdlib/proof) | `epistemic`, `infinity_topos`, `kan_extension`, `ProofCertificate` |

## Швидкий старт {#quick-start}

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

## Основні операції (`core.theory_interop.core`) {#core-operations-core-theoryinterop-core}

### Реєстр і завантаження теорій {#registry-and-theory-loading}

`new_registry()` повертає порожній `TheoryRegistry`. `list_theories(&registry)`
повертає зареєстровані назви в порядку завантаження. `find_theory(&registry, &name)`
повертає `Maybe<&LoadedTheory>`. `load_theory(&mut registry, theory)`
повертає `Maybe.None` для порожньої або дубльованої назви, не витрачаючи
дескриптор; кожна прийнята теорія отримує наступний послідовний цілочисловий
дескриптор, починаючи з `1`.

`Theory.new(name)` створює порожній іменований граф тверджень. `add_claim(claim)`
приймає кожен непорожній ідентифікатор твердження один раз у порядку вставлення
(що визначає цілочислові індекси, використовувані у відображеннях тверджень).
`add_dependency(source, target)` реєструє ребро передумови від відомого
твердження, відхиляючи порожні цілі й дубльовані ребра, але зберігаючи відсутні
цілі, щоб аудитор міг повідомити про них як про висячі посилання.

| Тип / Функція | Сигнатура | Семантика |
| --- | --- | --- |
| `TheoryRegistry` | `{ theories: List<LoadedTheory>, translations: List<TranslationRecord>, next_handle: Int }` | Реєстр у пам’яті завантажених теорій і зафіксованих перекладів |
| `new_registry` | `fn() -> TheoryRegistry` | Створити порожній реєстр (`next_handle: 1`) |
| `LoadedTheory` | `{ theory: Theory, registry_handle: Int, claim_count: Int, dependency_count: Int }` | Методи: `handle(&self) -> Int`, `claim_count(&self) -> Int`, `dependency_count(&self) -> Int`, `snapshot(&self) -> Theory` |
| `load_theory` | `fn(registry: &mut TheoryRegistry, theory: Theory) -> Maybe<LoadedTheory>` | Зареєструвати унікальну непорожню назву теорії |
| `find_theory` | `fn(registry: &TheoryRegistry, name: &Text) -> Maybe<&LoadedTheory>` | Позичити зареєстрований запис теорії за назвою |
| `list_theories` | `fn(registry: &TheoryRegistry) -> List<Text>` | Зареєстровані назви в порядку допуску |
| `TheoryRegistry.has_translation` | `fn(&self, source: &Text, target: &Text) -> Bool` | `true` тоді й лише тоді, коли існує запис перекладу для `(source, target)` |
| `TheoryRegistry.translate_claims` | `fn(&mut self, source: &Text, target: &Text, mapping: &List<(Int, Int)>) -> Maybe<TranslationResult>` | Перевірити й зафіксувати (або атомарно замінити) відображення тверджень; недійсні відображення зберігають попередній запис |

### Переклад і відображення за допомогою оракула {#translation-and-oracle-assisted-mapping}

Кожне цільове твердження отримує слот у `TranslationResult`.
`optimistic_rank(index)` повертає найсильніший ранг вихідного статусу,
зіставлений із цією ціллю, а `conservative_rank(index)` повертає найслабший
(обидва повертають `Maybe.None` для невідображених цілей або індексів поза
діапазоном). `target_count()` підраховує всі цільові твердження, включно з
невідображеними.

Для кожної відображеної цілі локальна перешкода становить
`min(|conservative - original| / max(original, 1), 1.0)`. Кожна невідображена
ціль додає `1.0`. `quality()` дорівнює `1.0 - average_obstruction()`, а
порожня цільова теорія має якість `1.0`.

| Тип / Функція | Сигнатура | Семантика |
| --- | --- | --- |
| `TranslationRecord` | `{ source_name: Text, target_name: Text, mapping: List<(Text, Text)>, deviation: Float }` | Збережена відповідність між двома іменованими теоріями |
| `TranslationResult` | Методи: `target_count(&self) -> Int`, `optimistic_rank(&self, index: Int) -> Maybe<Int>`, `conservative_rank(&self, index: Int) -> Maybe<Int>`, `average_obstruction(&self) -> Float`, `maximum_obstruction(&self) -> Float`, `quality(&self) -> Float` | Поцільові межі статусів та агрегована статистика перешкод |
| `translate` | `fn(source: &LoadedTheory, target: &LoadedTheory, partial_map: &List<(Int, Int)>) -> Maybe<TranslationResult>` | Оцінити часткову функцію пар `(source_idx, target_idx)`; повертає `Maybe.None` при повторенні вихідних індексів або виході за межі |
| `translate_with_oracle` | `fn<C: InfinityCategory, D: InfinityCategory>(source: &LoadedTheory, target: &LoadedTheory, oracle: &LlmOracle<C, D>, confidence: Float{> 0.0 && <= 1.0}) -> Maybe<TranslationResult>` | Запитує `sample_above(oracle, &ctx, confidence)` для кожного вихідного твердження, використовуючи `ContextEmbedding` з ID твердження, розв’язує відповідні ID цільових тверджень, пропускає позасловникові або низьковпевнені записи та делегує до `translate` |
| `translation_verdict` | `fn(result: &TranslationResult) -> TranslationVerdict` | Класифікує `result.average_obstruction()` через `verdict_of` |
| `translation_admits` | `fn(result: &TranslationResult) -> Bool` | `true` для кожного вердикту, окрім `TranslationVerdict.Untranslatable` |

### Перевірка когерентності {#coherence-checking}

`check_coherence(&registry, &pairs)` перевіряє зафіксовані переклади для
переданих упорядкованих пар назв теорій. Відсутні записи породжують порушення;
для композиційних пар вона перевіряє, чи продовжуються відображені твердження
до наступної теорії, та порівнює прямі переклади зі складеними перекладами і
відхиленнями.

`CoherenceResult` реалізує `Display` і `Debug` (`Eq` навмисно опущено, бо
`Obstruction` несе `List<CoherenceViolation>`).

| Тип / Функція | Сигнатура | Семантика |
| --- | --- | --- |
| `CoherenceResult` | `Coherent { global_quality: Float } \| Obstruction { violations: List<CoherenceViolation>, severity: Float }` | Методи: `violation_count(&self) -> Int`, `obstruction_severity(&self) -> Maybe<Float>` |
| `check_coherence` | `fn(registry: &TheoryRegistry, translation_pairs: &List<(Text, Text)>) -> CoherenceResult` | Перевірка когерентності спуску над зафіксованими перекладами |
| `is_coherent` | `fn(result: &CoherenceResult) -> Bool` | `true` для `Coherent`, `false` для `Obstruction` (навіть якщо `severity == 0.0`) |
| `coherence_quality` | `fn(result: &CoherenceResult) -> Float` | Повертає `global_quality` для `Coherent`, або `max(0.0, 1.0 - severity)` для `Obstruction` |

### Аудит залежностей (`AuditResult`) {#dependency-auditing-auditresult}

`audit_theory(&mut theory)` поширює статуси графом тверджень (понижуючи
твердження, чиї передумови мають слабші статуси) та ітеративно обходить граф
для виявлення циклів і висячих посилань. Здоров’я (`health`) обчислюється як
`1.0 - min(total_issues / claim_count, 1.0)` (або `1.0`, коли
`claim_count == 0`). `audit_meta()` аудитує вбудовану тритвердну метатеорію
`T_meta`.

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

Методи доступу в `AuditResult` (чиї поля приватні для модуля): `name(&self) -> Text`,
`claim_count(&self) -> Int`, `dependency_count(&self) -> Int`,
`status_change_count(&self) -> Int`, `cycle_count(&self) -> Int`,
`dangling_count(&self) -> Int` та `health(&self) -> Float`.

Внутрішні доведені формальні теореми (`@verify(formal)`, `proof by auto`,
приватні для модуля у `core.theory_interop.core`): `yoneda_fully_faithful`,
`translation_quality_bounded`, `coherent_translations_compose`,
`meta_audit_succeeds` і `zero_obstruction_exact`.

## Дротовий протокол JSON-RPC (`core.theory_interop.protocol`) {#json-rpc-wire-protocol-core-theoryinterop-protocol}

### Типи конвертів і допоміжні функції відповідей {#envelope-types-and-response-helpers}

| Тип / Функція | Сигнатура / Поля | Семантика |
| --- | --- | --- |
| `JsonRpcRequest` | `{ id: Int, method: Text, params: Text }` *(приватні поля)* | Конструктор `JsonRpcRequest.new(id, method, params)`; `id = -1` позначає сповіщення |
| `JsonRpcResponse` | `{ id: Int, result: Maybe<Text>, error: Maybe<JsonRpcError> }` *(приватні поля)* | Методи доступу `id(&self) -> Int`, `result(&self) -> Maybe<Text>`; заповнено рівно одне з `result` або `error` |
| `JsonRpcError` | `{ code: Int, message: Text }` *(приватні поля)* | Реалізує `Display`, `Debug`, `PartialEq`, `Eq` |
| `make_request` | `fn(method: Text, params: Text) -> JsonRpcRequest` | Зручний конструктор, що призначає `id = 1` |
| `is_ok` | `fn(resp: &JsonRpcResponse) -> Bool` | `true` тоді й лише тоді, коли `resp.result` є `Maybe.Some(_)` |
| `is_err` | `fn(resp: &JsonRpcResponse) -> Bool` | `true` тоді й лише тоді, коли `resp.error` є `Maybe.Some(_)` |
| `error_code` | `fn(resp: &JsonRpcResponse) -> Int` | Повертає числовий код помилки або `0`, коли помилка відсутня |

### Типізовані записи параметрів і парсери {#typed-parameter-records-and-parsers}

Декодери параметрів розбирають один повний документ JSON через суворий розбір
JSON (`core.encoding.json.parse_strict`) і відхиляють дубльовані ключі об’єктів,
невідомі поля всередині тіл теорій або порожні ідентифікатори. Поле `body`
для завантаження або масив пар (`map` / `pairs`) можна передавати як безпосередньо
у вигляді JSON, так і вкладеним як JSON-закодований рядок.

| Запис | Поля | Функція розбору |
| --- | --- | --- |
| `LoadParams` | `{ theory: Theory }` *(приватне поле)* | `parse_load_params(params: &Text) -> Maybe<LoadParams>` — очікує `name` і `body` (`claims` та/або `dependencies`) |
| `TranslateParams` | `{ source: Text, target: Text, mapping: List<(Int, Int)> }` *(приватні поля)* | `parse_translate_params(params: &Text) -> Maybe<TranslateParams>` — очікує `source`, `target` і необов’язкове `map` |
| `AuditParams` | `{ theory_name: Text }` *(приватне поле)* | `parse_audit_params(params: &Text) -> Maybe<AuditParams>` — очікує `theory` |
| `CoherenceParams` | `{ pairs: List<(Text, Text)> }` *(приватне поле)* | `parse_coherence_params(params: &Text) -> Maybe<CoherenceParams>` — очікує `pairs` |

Кожен об’єкт твердження в `body.claims` має нести рівно чотири поля: `id`,
`claim_type` (назва варіанта `ClaimType`), `content` і `status` (назва варіанта
`EpistemicStatus`).

### Сервер і каталог методів {#server-and-method-catalogue}

`new_server()` повертає порожній `TheoryInteropServer`.
`handle_request(&mut server, req)` (обгорнута функцією `serve_request`, яка
реекспортується в парасольковому корені `core.theory_interop`) диспетчеризує
один запит і повертає відповідь.

| Метод | Параметри | Успішний результат JSON |
| --- | --- | --- |
| `theory/list` | Об’єкт JSON (`{}`) | Масив зареєстрованих назв теорій у порядку завантаження |
| `theory/load` | `name`, `body` | `{ "loaded": true, "name": "...", "handle": <Int> }` |
| `theory/audit` | `theory` | `theory`, лічильники (`claims`, `dependencies`, `status_changes`, `circular_dependencies`, `dangling_references`) і `health` (аудитує власний знімок) |
| `claim/translate` | `source`, `target`, необов’язково `map` | `optimistic_count`, `conservative_count`, `obstruction_avg`, `obstruction_max`, `quality` |
| `theory/coherence` | `pairs` | `{ "coherent": true, "global_quality": ..., "violations": [] }` або `{ "coherent": false, "severity": ..., "violation_count": ... }` |
| `meta/audit` | Об’єкт JSON (`{}`) | Результат аудиту вбудованої `T_meta` |

**Коди помилок, що повертаються диспетчером:**

| Код | Значення |
| --- | --- |
| `-32601` | Невідомий метод |
| `-32602` | Недійсні або некоректні параметри, дубльована назва теорії чи відображення тверджень поза діапазоном |
| `1001` | Іменовану теорію не знайдено в реєстрі |
| `1002` | Запитана пара теорій не має зафіксованого перекладу під час `theory/coherence` |

Приклад корисного навантаження параметрів `theory/load`:

```json
{"name":"Geometry","body":{"claims":[{"id":"point","claim_type":"Concept","content":"An object in the plane","status":"Definition"}],"dependencies":[]}}
```

## Міжфреймворкові мости (`core.theory_interop.bridges`) {#cross-framework-bridges-core-theoryinterop-bridges}

`core.theory_interop.bridges` реєструє спрямовані пакети маркерів перекладу
як уніфіковані записи `MoritaBridgePair`, що аудитуються командою
`verum audit --bridge-discharge`.

| Елемент | Сигнатура / Значення | Семантика |
| --- | --- | --- |
| `MoritaBridgePair` | `{ public forward_framework, public inverse_framework, public verdict: TranslationVerdict, public forward_markers: Int, public inverse_markers: Int }` | Запис метаданих для двонаправленої пари мостів |
| `is_morita_equivalent` | `fn(pair: MoritaBridgePair) -> Bool` | `true` тоді й лише тоді, коли `pair.verdict` є `TranslationVerdict.Morita` |
| `bridge_admits_round_trip` | `fn(pair: MoritaBridgePair) -> Bool` | Делегує до `verdict_admits(pair.verdict)` |
| `marker_pairing_balanced` | `fn(pair: MoritaBridgePair) -> Bool` | `true` тоді й лише тоді, коли `pair.forward_markers == pair.inverse_markers` |
| `bridge_round_trip_property` | `axiom` з `@framework(diakrisis, ...)` | Загальне твердження коректності, що стверджує збалансованість пар і допустимість обходу туди-й-назад |
| `MORITA_PAIR_OC_DC` | `forward: "oc_articulation"`, `inverse: "dc_enactment"`, маркери `1` / `1` | Зареєстрована пара Моріти AC/OC |
| `MORITA_PAIR_OWL2_HTT` | `forward: "owl2_fs"`, `inverse: "lurie_htt"`, маркери `31` / `31` | Зареєстрована пара Моріти OWL 2 ↔ HTT для розв’язного фрагмента DL |
| `registered_morita_pairs` | `fn() -> List<MoritaBridgePair>` | Повертає `[MORITA_PAIR_OC_DC, MORITA_PAIR_OWL2_HTT]` |

### `bridges.owl2_to_htt` і `bridges.htt_to_owl2` {#bridges-owl2tohtt-and-bridges-htttoowl2}

Прямий міст (`owl2_to_htt.vr`) відображає оператори OWL 2 Direct Semantics
(`core.math.frameworks.owl2_fs`) на категорійні образи Lurie HTT (передпучки,
мономорфізми, спряжені пари, границі/кограниці та збагачені функтори), а
зворотний міст (`htt_to_owl2.vr`) відображає ці образи HTT назад на прообрази
OWL 2 для розв’язного фрагмента DL. Обидва мости оголошують **31 парну
публічну аксіому перекладу**, що відповідає `MORITA_PAIR_OWL2_HTT`
(`forward_markers: 31`, `inverse_markers: 31`), у шести рівнях: 5 аксіом
рівня класів, 6 аксіом об’єктних властивостей, 8 аксіом характеристичних
прапорців, 7 аксіом виразів класів, 2 аксіоми індивідів і 3 аксіоми
властивостей даних (`DataProperty`, `DataSomeValuesFrom` і `DataAllValuesFrom`).

Кожна аксіома як в `owl2_to_htt.vr`, так і в `htt_to_owl2.vr` є
параметризованою свідками над протоколом OWL 2 `Interpretation` і
вихідними виразами з непорожніми умовами `ensures`, обмеженими
`Interpretation`.

:::note{title="Область фрагмента OWL 2 ↔ HTT"}
Еквівалентність Моріти є точною для фрагмента OWL 2 DL Direct Semantics
без внесення припущення замкненого світу; вищі об’єкти HTT поза
розв’язним фрагментом DL лише апроксимуються.
:::

### `bridges.oc_dc_bridge` {#bridges-ocdcbridge}

Працює з `Articulation` та `Enactment` із `core.action`:

| Елемент | Вид / Сигнатура | Семантика |
| --- | --- | --- |
| `translate` | `fn(alpha: Articulation) -> Enactment` | Ліве спряження `epsilon(alpha)` |
| `inverse` | `fn(e: Enactment) -> Articulation` | Праве спряження `alpha_of(e)` |
| `canonicalize` | `fn(alpha: Articulation) -> Articulation` | Тотожний канонічний представник на поточному фрагменті |
| `GaugeDecision` | `Equivalent { canonical_rep } \| Distinct { left_normal, right_normal }` | Конструктивний свідок еквівалентності/розділення |
| `decide_gauge_on_fragment` | `fn(alpha_1: Articulation, alpha_2: Articulation) -> GaugeDecision` | Конструктивно порівнює канонізовані артикуляції |
| `GaugeVerdict` | `Decidable \| SemiDecidable \| Undecidable` | Операційна класифікація розв’язності |
| `gauge_verdict_for` | `fn(_alpha_1: &Articulation, _alpha_2: &Articulation) -> GaugeVerdict` | Наразі консервативно повертає `GaugeVerdict.SemiDecidable` для кожної пари |
| `RoundTripCertificate`, `Sigma1Certificate`, `UndecidabilityReduction` | Записи свідків | Структуровані свідки для аксіом розділу 16 Diakrisis (`round_trip_property`, `gauge_decidability_finite`, `gauge_semi_decidability_recursive`, `gauge_undecidable_general`) |

## Координати MSFS та ординальна алгебра (`core.theory_interop.coord`) {#msfs-coordinates-and-ordinal-algebra-core-theoryinterop-coord}

### `Ordinal` {#ordinal}

`Ordinal` кодує зліченні ординальні числа вигляду `ω · n + k` нижче `ε_0`
за допомогою `{ public omega_coefficient: Int, public finite_offset: Int }`, упорядкованих
лексикографічно. Обидві компоненти мають бути невід’ємними; конструктори
зберігають сирі вхідні значення `Int` для діагностики, тоді як некоректні
від’ємні пари не мають ординального порядку або дійсної мітки.

| Функція | Сигнатура | Семантика |
| --- | --- | --- |
| `ord_zero` | `fn() -> Ordinal` | `0` (`omega_coefficient: 0, finite_offset: 0`) |
| `ord_finite` | `fn(n: Int) -> Ordinal` | Скінченний ординал `n` |
| `ord_omega` | `fn() -> Ordinal` | `ω` (`omega_coefficient: 1, finite_offset: 0`) |
| `ord_omega_plus` | `fn(k: Int) -> Ordinal` | `ω + k` |
| `ord_omega_times` | `fn(n: Int) -> Ordinal` | `ω · n` |
| `ord_omega_times_plus` | `fn(n: Int, k: Int) -> Ordinal` | `ω · n + k` |
| `ord_lt` | `fn(a: Ordinal, b: Ordinal) -> Bool` | Лексикографічний строгий порядок (`omega_coefficient`, потім `finite_offset`); `false`, якщо будь-який операнд має від’ємну компоненту |
| `ord_eq` | `fn(a: Ordinal, b: Ordinal) -> Bool` | Структурна покомпонентна рівність (включно з некоректними парами) |
| `ord_max` | `fn(a: Ordinal, b: Ordinal) -> Ordinal` | Лексикографічний максимум; поширює некоректний операнд, якщо одна зі сторін некоректна |
| `ord_is_finite` | `fn(o: Ordinal) -> Bool` | `true` тоді й лише тоді, коли `o` коректний і `o.omega_coefficient == 0` |
| `ord_is_transfinite` | `fn(o: Ordinal) -> Bool` | `true` тоді й лише тоді, коли `o` коректний і `o.omega_coefficient > 0` |
| `ord_as_text` | `fn(o: Ordinal) -> Text` | Відображає `"0"`, `"2"`, `"12"`, `"ω"`, `"ω+1"`, `"ω·2+1"` тощо, або `"invalid"`, коли будь-яка компонента від’ємна |

### `MsfsLabel`, `MsfsCoordOrigin`, `MsfsCoord` і `MsfsTheoremCoord` {#msfslabel-msfscoordorigin-msfscoord-and-msfstheoremcoord}

Оголошення координат розрізняють походження мітки фреймворку
`(ν, τ)` (`tau == true` для інтенсіонального, `false` для екстенсіонального)
замість того, щоб вигадувати запасну мітку для невідомих фреймворків:

- `MsfsLabel { public ordinal: Ordinal, public tau: Bool }` — коректна
  мітка координати `(ν, τ)`.
- `MsfsCoordOrigin` — `Catalogue(Ordinal, Bool) | Supplied(Ordinal, Bool) | Unregistered | MetaClassifier`.
- `MsfsCoord { framework: Text, origin: MsfsCoordOrigin }` — поєднує
  назву фреймворку з її походженням (`msfs_coord(framework, ordinal, tau)`
  конструює запис `MsfsCoordOrigin.Supplied`; `coord_of(articulation)`
  шукає фреймворк артикуляції у вбудованому каталозі).
- Аксесори: `coord_framework(c) -> Text`,
  `coord_origin(c) -> MsfsCoordOrigin`,
  `coord_label(c) -> Maybe<MsfsLabel>` (повертає `Maybe.None` для
  `Unregistered`, `MetaClassifier` або переданих некоректних від’ємних
  ординалів), `coord_as_text(c) -> Text` і `coord_eq(a, b) -> Bool`.
- `auto_induced_epsilon_coord(c)` зберігає той самий `MsfsCoord`
  (верифіковано через `auto_induced_epsilon_coord_preserves(c)`).

| Фреймворк | Походження / ν | τ |
| --- | --- | --- |
| `diakrisis` | `MetaClassifier` (мітка незастосовна) | — |
| `actic.raw`, `zfc_two_inacc`, `hott`, `cubical`, `mltt`, `cic`, `eff`, `diakrisis_*`, `msfs_*` | `Catalogue(0)` | екстенсіональний (`false`) |
| `bounded_arithmetic_v_0` .. `bounded_arithmetic_i_delta_0` | `Catalogue(0)` .. `Catalogue(5)` | екстенсіональний (`false`) |
| `owl2_fs` | `Catalogue(1)` | інтенсіональний (`true`) |
| `petz_classification` | `Catalogue(2)` | екстенсіональний (`false`) |
| `arnold_catastrophe` | `Catalogue(2)` | інтенсіональний (`true`) |
| `lurie_htt` | `Catalogue(ω)` | інтенсіональний (`true`) |
| `connes_reconstruction` | `Catalogue(ω)` | екстенсіональний (`false`) |
| `baez_dolan` | `Catalogue(ω + 1)` | інтенсіональний (`true`) |
| `schreiber_dcct` | `Catalogue(ω + 2)` | інтенсіональний (`true`) |
| Будь-яка інша назва фреймворку | `Unregistered` (`coord_label` повертає `Maybe.None`) | — |

`MsfsTheoremCoord { dependencies: List<MsfsCoord>, dependency_max: Maybe<MsfsLabel> }`
агрегує багатофреймворкові залежності теореми через
`theorem_coord(coords: List<MsfsCoord>) -> MsfsTheoremCoord` і форматує їх
через `theorem_coord_as_text(t)`:

- `dependency_coords(t) -> List<MsfsCoord>` повертає вхідні координати
  по порядку (включно з повторами та походженням).
- `dependency_label(t) -> Maybe<MsfsLabel>` повертає `Maybe.Some` з
  ординальним максимумом (`ord_max`) і кон’юнкцією `tau` по всіх
  вхідних значеннях, коли `coords` непорожній і кожна залежність має коректну
  `coord_label`; порожні вхідні дані або будь-яка немічена/некоректна залежність дають
  `Maybe.None`. Це згортання обчислює верхню межу залежностей і ніколи не
  встановлює мінімум судження (`minimum_status=unproven`).

### `TranslationVerdict` {#translationverdict}

`TranslationVerdict` (`Morita`, `Strong`, `Moderate`, `Weak`,
`Untranslatable`; реалізує `PartialEq`, `Eq`, `Clone`, `Copy`, `Display`,
`Debug`) класифікує оцінку перешкоди через `verdict_of(obstruction: Float)`.
`verdict_as_text` виводить теги в нижньому регістрі (`"morita"`, `"strong"`,
`"moderate"`, `"weak"`, `"untranslatable"`), а `verdict_admits` повертає `true`
для кожного варіанта, окрім `Untranslatable`.

| Перешкода | `TranslationVerdict` | `verdict_admits` |
| --- | --- | --- |
| `<= 0.0` | `TranslationVerdict.Morita` | `true` |
| `(0.0, 0.05]` | `TranslationVerdict.Strong` | `true` |
| `(0.05, 0.20]` | `TranslationVerdict.Moderate` | `true` |
| `(0.20, 0.50]` | `TranslationVerdict.Weak` | `true` |
| `> 0.50` | `TranslationVerdict.Untranslatable` | `false` |

## Замикання конгруенції (`core.theory_interop.congruence_closure`) {#congruence-closure-core-theoryinterop-congruenceclosure}

`core.theory_interop.congruence_closure` реалізує процедуру замикання
конгруенції основних термів **Ніувенгуйса–Олівераса** поверх
`core.collections.union_find.UnionFindInt`. Поповнення Кнута–Бендікса навмисно
уникнено, оскільки воно може розходитися; замикання конгруенції на основі
таблиці сигнатур над скінченним DAG основних термів завжди завершується
щонайбільше за `O(|terms|)` раундів (кожен раунд гешує сигнатури неконстантних
термів `"symbol|c0,c1,..."` за `O(|terms| · α(|terms|) · arity_avg · log|terms|)`).

### Довідник API {#api-reference}

| Тип / Функція | Сигнатура / Поля | Семантика |
| --- | --- | --- |
| `Term` | `{ id: Int, symbol: Text, args: List<Int>, arity: Int }` *(приватні поля)* | Вузол у цілочислово індексованому DAG основних термів (`0..n`) |
| `term_new` | `fn(id: Int, symbol: Text, args: List<Int>) -> Term` | Сконструювати терм і закешувати `arity` |
| `term_is_constant` | `fn(t: Term) -> Bool` | `true` тоді й лише тоді, коли `t.arity == 0` |
| `term_syntactic_eq` | `fn(a: Term, b: Term) -> Bool` | Синтаксична рівність до замикання за `symbol`, `arity` та `args` |
| `Equation` | `{ lhs: Int, rhs: Int }` *(приватні поля)* | Вхідна рівність `lhs ≡ rhs` над ідентифікаторами термів |
| `equation_new` | `fn(lhs: Int, rhs: Int) -> Equation` | Сконструювати рівність |
| `EquationSet` | `{ terms: List<Term>, equations: List<Equation> }` *(приватні поля)* | Повний скінченний універсум термів і рівності для замикання |
| `equation_set_new` | `fn(terms: List<Term>, equations: List<Equation>) -> EquationSet` | Сконструювати набір рівностей |
| `CongruenceClosure` | `{ uf: UnionFindInt, iterations_to_fixpoint: Int }` *(приватні поля)* | Кінцеві класи еквівалентності та кількість ітерацій збіжності |
| `congruence_close` | `fn(eqs: EquationSet) -> CongruenceClosure` | Ініціалізує `UnionFindInt` рівностями `eqs.equations` та ітеративно виконує злиття в таблиці сигнатур до нерухомої точки |
| `closure_representative` | `fn(c: &CongruenceClosure, t_id: Int) -> Int` | Канонічний ідентифікатор представника класу еквівалентності `t_id` |
| `closure_merged` | `fn(c: &CongruenceClosure, t1_id: Int, t2_id: Int) -> Bool` | `true` тоді й лише тоді, коли `t1_id` і `t2_id` мають спільного представника |

Аксіоми довіреної межі `@framework(diakrisis, ...)` у `congruence_closure.vr`:
`congruence_close_terminates`, `congruence_close_sound`,
`congruence_close_complete` та `gauge_decidability_via_congruence_closure`.

### Приклад: виведення `f(a) ≡ f(b)` із `a ≡ b` {#example-deriving-f-a-f-b-from-a-b}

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

| Файл | Статус | Примітки |
| --- | --- | --- |
| `core.vr` | **partial** | [core-tests/theory_interop/core](https://github.com/verum-lang/verum/tree/main/core-tests/theory_interop/core) покриває `TheoryRegistry`, `load_theory`, `translate`, `check_coherence`, `audit_theory`, `audit_meta` та допоміжні функції вердиктів |
| `protocol.vr` | **partial** | [core-tests/theory_interop/protocol](https://github.com/verum-lang/verum/tree/main/core-tests/theory_interop/protocol) покриває парсери параметрів JSON-RPC 2.0, усі шість методів сервера та шляхи помилок `-32601`/`-32602`/`1001`/`1002` |
| `congruence_closure.vr` | **partial** | [core-tests/theory_interop/congruence_closure](https://github.com/verum-lang/verum/tree/main/core-tests/theory_interop/congruence_closure) покриває конструктори `Term`, синтаксичну рівність, поширення конгруенції Ніувенгуйса–Олівераса та збіжність до нерухомої точки |
| `coord.vr` | **partial** | `TranslationVerdict` ([core-tests/theory_interop/coord](https://github.com/verum-lang/verum/tree/main/core-tests/theory_interop/coord)) і `Ordinal` ([core-tests/theory_interop/coord_ordinal](https://github.com/verum-lang/verum/tree/main/core-tests/theory_interop/coord_ordinal)) проходять в інтерпретаторі; набори `MsfsCoord` / `MsfsTheoremCoord` відстежуються окремо |
| `bridges/` | **complete** | [core-tests/theory_interop/bridges](https://github.com/verum-lang/verum/tree/main/core-tests/theory_interop/bridges) покриває `MORITA_PAIR_OC_DC`, `MORITA_PAIR_OWL2_HTT` і `registered_morita_pairs()`, а [core-tests/theory_interop/bridges/oc_dc_bridge](https://github.com/verum-lang/verum/tree/main/core-tests/theory_interop/bridges/oc_dc_bridge) покриває `translate`, `inverse`, `canonicalize` і `decide_gauge_on_fragment`; `htt_to_owl2` є точним на розв’язному фрагменті DL із 31 параметризованим свідками зворотним маркером у взаємно однозначній парі з `owl2_to_htt` |

## Див. також {#see-also}

- **[Stdlib → math](/uk/docs/stdlib/math)** — базові конструкції ∞-топоса, розширення Кана, епістеміки та Жирі.
- **[Stdlib → action](/uk/docs/stdlib/action)** — типи `Articulation` і `Enactment`, які використовують `oc_dc_bridge` та `coord`.
- **[Stdlib → proof](/uk/docs/stdlib/proof)** — сертифікати доведення для перекладених теорем.
- **[Verification → proofs](/uk/docs/verification/proofs)** — як перекладені теореми з’являються у вигляді оголошень `theorem` у Verum.
- **[Verification → MSFS coord](/uk/docs/verification/msfs-coord)** — операційні аудити узгодженості координат.
- **[Verification → OWL 2](/uk/docs/verification/owl2)** — сторона OWL 2 мосту `owl2_to_htt`.
- **[Verification → framework axioms](/uk/docs/verification/framework-axioms)** — аудит меж `@framework` і `@framework_translate`.
- **[Verification → actic-dual](/uk/docs/verification/actic-dual)** — дуальність AC/OC, реалізована в `oc_dc_bridge`.
- **[Cookbook → OWL 2 reasoning](/uk/docs/cookbook/owl2-reasoning)** — наскрізний приклад міркувань над онтологіями.
