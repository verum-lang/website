---
id: "page:/uk/blog/ai-agents-tests-and-proofs"
slug: "/uk/blog/ai-agents-tests-and-proofs"
title: "Правка ШІ-агента пройшла тести на всіх наборах даних. Що ще перевірити?"
description: "Після зміни умови розгалуження всі вісім перевірок проходять. А якщо навмисно зіпсувати одну перевірку, доведення й далі чинне. Відтворімо обидва результати у Verum."
publishedAt: "2026-10-28"
authors: ["Команда Verum"]
tags: ["ai-agents", "testing", "contracts", "verification"]
locale: "uk"
canonicalId: "page:/blog/ai-agents-tests-and-proofs"
canonicalSha256: "07b16a8cf9907e44"
---

# Правка ШІ-агента пройшла тести на всіх наборах даних. Що ще перевірити? {#when-ai-agents-write-the-tests-a-green-build-is-not-enough}

[Інженерний блог Verum](/uk/blog) · 3 / 3 · *Опубліковано 2026-10-28 · Команда Verum*

Спробуйте разом із ШІ-агентом переглянути код. Запитайте, чи безпечно спростити `if ready && requested` до `if requested`. Аргументи на користь такого спрощення очевидні. Допоміжна функція вже перевіряє `ready`, коли обчислює результат, а тести охоплюють усі комбінації трьох логічних вхідних значень.

У наведеному нижче прикладі змінена програма справді проходить усі вісім перевірок. Водночас верифікатор знаходить виклик, який для двох комбінацій аргументів порушує контракт допоміжної функції. Відтворімо обидва результати, а потім проведімо зворотний експеримент, навмисно зіпсувавши лише одну перевірку.

## Повна таблиця значень, які повертає функція {#the-feedback-loop-can-validate-its-own-misunderstanding}

Збережіть цей [приклад на Verum](https://github.com/verum-lang/verum/blob/main/crates/verum_source_proof/tests/fixtures/contracted_transition.vr) у файлі `contracted_transition.vr`. У точці входу програма по одному разу викликає `publish` для кожного набору вхідних значень. Тут рішення про публікацію зводиться до логічного значення. За межі процесу жодне повідомлення не виходить.

```verum
fn finish(ready: Bool, accepted: Bool) -> Bool
    requires ready
    ensures result == accepted
{
    ready && accepted
}

fn checked_finish(ready: Bool, accepted: Bool) -> Bool
    requires ready
    ensures result == accepted
{
    let permission = ready;
    finish(permission, accepted)
}

fn publish(ready: Bool, requested: Bool, accepted: Bool) -> Bool
    ensures result == (ready && requested && accepted)
{
    if ready && requested {
        checked_finish(ready, accepted)
    } else {
        false
    }
}

fn main() {
    assert(!publish(false, false, false));
    assert(!publish(false, false, true));
    assert(!publish(false, true, false));
    assert(!publish(false, true, true));
    assert(!publish(true, false, false));
    assert(!publish(true, false, true));
    assert(!publish(true, true, false));
    assert(publish(true, true, true));
    print("contracted-transition: all input cases passed");
}
```

Виконайте три команди окремо, щоб у разі помилки в одній побачити й результат наступної.

```sh
verum check contracted_transition.vr
verum run --interp contracted_transition.vr
verum verify contracted_transition.vr
```

Програма виводить `contracted-transition: all input cases passed`. У [звіті про верифікацію](/uk/docs/architecture/verification-pipeline) зазначено, що контракти трьох функцій доведено. Далі бачимо `main: no obligations`. Запам’ятайте цей останній рядок.

## Приберімо одну з умов {#more-execution-is-not-necessarily-more-discrimination}

Змініть у `publish` лише цей рядок і знову виконайте всі три команди.

```diff
-    if ready && requested {
+    if requested {
```

Команда `check` завершується успішно. Інтерпретатор виводить те саме повідомлення. Зі звіту про верифікацію видно, що `finish` і `checked_finish` і далі проходять перевірку. Помилку виявлено в `publish`.

```text
Counterexample:
  ready = false
  requested = true

Violates: call to 'checked_finish' requires ready (precondition)
```

Чому в контрприкладі для функції з трьома аргументами немає `accepted`? Підставмо два значення, які вказав верифікатор.

| `accepted` | До зміни | Після зміни | Результат в обох випадках |
|---|---|---|---|
| `false` | Пропускаємо виклик | `checked_finish(false, false)` | `false` |
| `true` | Пропускаємо виклик | `checked_finish(false, true)` | `false` |

Обидва виклики порушують `requires ready` ще до того, як значення `accepted` починає відігравати роль. Під час виконання в інтерпретаторі вираз `ready && accepted` у `finish` і далі дає `false`. Саме цього очікують третя й четверта перевірки. Хоч скільки рядків додамо до таблиці результатів, розрізнити ці шляхи виконання за нею не вдасться.

А що, як агент вилучить `requires ready` з обох допоміжних функцій? Тоді зміняться правила для всіх, хто їх викликає. Виникне й нове зобов’язання доведення. Під час виклику `finish(false, true)` тіло функції повертає `false`, а `ensures result == accepted` вимагає `true`. Зміну контракту треба розглянути окремо.

## Тепер зіпсуймо сам тест {#the-evaluator-itself-can-be-wrong}

Відновіть початкову умову розгалуження. Змініть лише останню перевірку в `main`.

```diff
-    assert(publish(true, true, true));
+    assert(!publish(true, true, true));
```

Цього разу інтерпретатор зупиняється на цій перевірці. Верифікатор знову повідомляє, що контракти трьох функцій доведено, і виводить `main: no obligations`. У тесті записано хибне очікуване значення. Жоден із трьох контрактів не змінився.

Порівняймо результати. Обидві зміни вносили незалежно одна від одної в початковий файл.

| Вихідний код | `check` | `run --interp` | `verify` |
|---|---|---|---|
| Початковий варіант | Успіх | Усі вісім перевірок успішні | Доведено три контракти |
| Вилучено `ready &&` | Успіх | Усі вісім перевірок успішні | Порушено передумову виклику в `publish` |
| Останню перевірку замінено на протилежну | Успіх | Помилка перевірки в `main` | Доведено три контракти |

Ці дві невеликі зміни дають змогу випробувати саму процедуру перегляду коду. Якщо автоматичні перевірки пропустять хоча б одну з них, буде видно, який саме результат залишився поза увагою.

## Перевірмо свідчення для окремого оголошення {#the-verum-workflow-we-want-to-make-ordinary}

Є ще один спосіб дослідити цей виклик. Для цього знадобляться `jq` та окремий [робочий процес для нативного відтворення доведень із вихідного коду](/uk/docs/tooling/native-proof-replay). Щоб зберегти всі три звіти, помістіть кожну версію `contracted_transition.vr` в окремий каталог і виконайте в кожному з них такі команди.

```sh
jq -Rs '{profile: "verum-source-finite/1", declaration: "publish", source: .}' \
  < contracted_transition.vr > request.json
verum-source-replay --worker < request.json > report.json
jq '{status, accepted: .native.accepted, cases: .implementation.input_cases,
     obligations: [.implementation.obligations[]? |
       [.owner.declaration, .kind, .callee.declaration]], diagnostic}' report.json
```

Для початкового файлу отримуємо статус `verified` і значення `true` у полі `accepted`. Вибрана функція має вісім наборів вхідних значень. У звіті наведено п’ять зобов’язань доведення. Три з них мають тип `function_contract`. Два записи `body_call` описують виклик `checked_finish` із `publish` та виклик `finish` із `checked_finish`. Це два різні місця виклику у вихідному коді. А два рядки в першій таблиці відповідають різним входам, на яких виконання доходить до того самого місця виклику.

Змінивши умову розгалуження, отримуємо статус `rejected`, значення `false` у полі `accepted` і код діагностики `type_mismatch`. Повідомлення вказує на зобов’язання `BodyCall` у `publish`. Вихідний код уже пройшов `verum check`. Цю невідповідність типів виявив нативний перевірник, коли аналізував доведення.

Для файлу, де останню перевірку замінено на протилежну, знову отримуємо `verified`. Звірте `source.sha256` та `source.span.sha256` у повних звітах. Хеш файлу змінився, а хеш вибраного оголошення залишився тим самим. Функція `main` викликає `publish`. Перевіряючи `publish` та її допоміжні функції, ми не перевіряємо очікувань коду, який їх викликає.

## Що попросити в агента {#what-exists-and-what-remains-to-build}

Усі три робочі процеси завершилися з кодом 0, навіть той, що відхилив доведення. Зберігайте запит і повну відповідь разом із точною копією вихідного коду, ідентифікатором інструмента й кодом завершення. Звірте вибране оголошення та результат перевірки. Якщо негативний тест мав виявити хибний виклик, вимагайте діагностики саме для цього виклику. Якщо синтаксис не підтримується або вичерпано ліміт ресурсів, результат експерименту залишається невизначеним.

У цьому випадку попросіть агента показати, як умова розгалуження гарантує істинність `ready` у місці виклику. Початкова умова дає таку гарантію. Запропоноване спрощення її не дає. Будь-якого з двох рядків першої таблиці досить, щоб пояснити, чому зміну варто відхилити, хоча всі результати збігаються з очікуваними.

У [прикладі з портами](/uk/blog/verum-examined) ми перевіряємо, чи контракт охоплює всю вимогу. [Приклад із відновленням після збою](/uk/blog/architecture-as-types) показує, як дві повторні спроби можуть повернути той самий номер версії, виконавши різні дії.
