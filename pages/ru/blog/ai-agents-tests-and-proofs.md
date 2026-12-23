---
id: "page:/ru/blog/ai-agents-tests-and-proofs"
slug: "/ru/blog/ai-agents-tests-and-proofs"
title: "Как проверить правку ИИ-агента, которая проходит все тесты"
description: "Уберём одно условие и получим восемь верных ответов при нарушенном контракте. Затем изменим сам тест и посмотрим, почему проверка доказательства всё ещё проходит."
publishedAt: "2026-10-28"
authors: ["Команда Verum"]
tags: ["ai-agents", "testing", "contracts", "verification"]
locale: "ru"
canonicalId: "page:/blog/ai-agents-tests-and-proofs"
canonicalSha256: "07b16a8cf9907e44"
---

# Как проверить правку ИИ-агента, которая проходит все тесты {#when-ai-agents-write-the-tests-a-green-build-is-not-enough}

[Инженерный блог Verum](/ru/blog) · 3 / 3 · *Опубликовано 2026-10-28 · Команда Verum*

Попросите ИИ-агента проверить небольшую правку. Можно ли сократить `if ready && requested` до `if requested`. Довод в пользу правки выглядит убедительно. Одна из вспомогательных функций и так проверяет `ready` при вычислении результата, а тесты охватывают все сочетания трёх логических параметров.

В нашем примере после правки действительно проходят все восемь проверок. При этом верификатор находит место вызова, где для двух наборов аргументов нарушается контракт. Воспроизведём оба результата, а затем попробуем обратный эксперимент и испортим одну проверку в тесте.

## Полная таблица возвращаемых значений {#the-feedback-loop-can-validate-its-own-misunderstanding}

Сохраните [пример на Verum](https://github.com/verum-lang/verum/blob/main/crates/verum_source_proof/tests/fixtures/contracted_transition.vr) в файле `contracted_transition.vr`. Функция `main` вызывает `publish` по одному разу с каждым возможным набором аргументов. Публикация здесь сводится к логическому решению. Никаких сообщений программа наружу не отправляет.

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

Выполняйте команды по отдельности, чтобы ошибка в одной не помешала увидеть результат следующей.

```sh
verum check contracted_transition.vr
verum run --interp contracted_transition.vr
verum verify contracted_transition.vr
```

Программа выводит `contracted-transition: all input cases passed`. В [отчёте о верификации](/ru/docs/architecture/verification-pipeline) видны три функции с доказанными контрактами и строка `main: no obligations`. Она нам ещё пригодится.

## Уберём одно условие {#more-execution-is-not-necessarily-more-discrimination}

Внесите в `publish` только эту правку и повторите все три команды.

```diff
-    if ready && requested {
+    if requested {
```

Команда `check` проходит. Интерпретатор выводит то же сообщение. Верификатор по-прежнему подтверждает контракты `finish` и `checked_finish`. Ошибка обнаружилась в `publish`.

```text
Counterexample:
  ready = false
  requested = true

Violates: call to 'checked_finish' requires ready (precondition)
```

Почему в контрпримере для функции с тремя аргументами нет `accepted`? Подставим два значения, которые нашёл верификатор.

| `accepted` | До правки | После правки | Оба результата |
|---|---|---|---|
| `false` | Пропускаем вызов | `checked_finish(false, false)` | `false` |
| `true` | Пропускаем вызов | `checked_finish(false, true)` | `false` |

Оба вызова нарушают `requires ready` независимо от значения `accepted`. В нашем запуске интерпретатора выражение `ready && accepted` внутри `finish` всё равно даёт `false`. Именно этого ждут третья и четвёртая проверки. По таблице ответов эти пути не различить, сколько бы раз мы ни повторяли проверку.

Что произойдёт, если агент удалит `requires ready` из обеих вспомогательных функций? У всех вызывающих функций станет больше прав. Появится и новое обязательство. При вызове `finish(false, true)` тело функции возвращает `false`, а постусловие `ensures result == accepted` требует `true`. Менять контракт стоит только после отдельного ревью.

## Теперь испортим сам тест {#the-evaluator-itself-can-be-wrong}

Восстановите исходную ветку. Измените только последнюю проверку в `main`.

```diff
-    assert(publish(true, true, true));
+    assert(!publish(true, true, true));
```

Теперь интерпретатор останавливается на этом утверждении. Верификатор снова сообщает о трёх доказанных контрактах и пишет `main: no obligations`. Тест ждёт ошибочного ответа. Ни один из трёх контрактов не изменился.

Сопоставим результаты. Каждое изменение вносим в исходный файл независимо от другого.

| Код | `check` | `run --interp` | `verify` |
|---|---|---|---|
| Исходный | Успех | Все восемь проверок прошли | Три контракта доказаны |
| Убрали `ready &&` | Успех | Все восемь проверок прошли | В `publish` нарушено предусловие вызова |
| Инвертировали последний `assert` | Успех | Ошибка в `main` | Три контракта доказаны |

Эти две правки позволяют проверить саму процедуру ревью. Если автоматическая проверка пропускает одну из них, по таблице видно, какой результат она упустила.

## Проверим доказательство для одной функции {#the-verum-workflow-we-want-to-make-ordinary}

Есть ещё один способ проверить вызов. Для него понадобятся `jq` и отдельная [программа нативной проверки доказательств по исходному коду](/ru/docs/tooling/native-proof-replay). Чтобы сохранить все три отчёта, выполните эти команды для каждого варианта `contracted_transition.vr` в отдельном каталоге.

```sh
jq -Rs '{profile: "verum-source-finite/1", declaration: "publish", source: .}' \
  < contracted_transition.vr > request.json
verum-source-replay --worker < request.json > report.json
jq '{status, accepted: .native.accepted, cases: .implementation.input_cases,
     obligations: [.implementation.obligations[]? |
       [.owner.declaration, .kind, .callee.declaration]], diagnostic}' report.json
```

Для исходного файла получаем `verified`, поле `accepted` равно `true`. У выбранной функции восемь наборов входных данных. В отчёте пять обязательств. Три записи `function_contract` относятся к контрактам функций. Ещё две записи `body_call` описывают вызовы из `publish` в `checked_finish` и из `checked_finish` в `finish`. Это два разных места в исходном коде. В нашей первой таблице две строки соответствуют разным входам, которые приводят в одно и то же место.

После правки условия получаем `rejected`, значение `false` в поле `accepted` и код диагностики `type_mismatch`. В сообщении названо обязательство `BodyCall` в `publish`. Исходная программа с этой правкой уже прошла `verum check`. Здесь несоответствие типов обнаружилось при проверке доказательства в ядре.

Для файла с инвертированным утверждением снова получаем `verified`. Сравните поля `source.sha256` и `source.span.sha256` в полных отчётах. Хеш файла изменился, а хеш выбранного объявления остался прежним. Функция `main` вызывает `publish`. Проверка `publish` и вызываемых ею функций не охватывает ожидания самой `main`.

## Что попросить у агента {#what-exists-and-what-remains-to-build}

Во всех трёх запусках процесс проверки доказательства завершился с кодом 0, в том числе при отказе. Сохраняйте запрос и полный ответ вместе с точным исходным кодом, сведениями о сборке инструмента и кодом завершения. Сверяйте проверенное объявление и вердикт. Если отрицательный тест должен выявить недопустимый вызов, нужна диагностика именно этого вызова. При неподдерживаемом синтаксисе или исчерпании ресурсов вопрос останется открытым.

Для этой правки попросите агента показать, почему в точке вызова выполнено `ready`. Из исходного условия это следует. Из предложенного сокращения — уже нет. Любой строки первой таблицы достаточно, чтобы объяснить, почему правку стоит отклонить, хотя все возвращаемые значения совпадают.

[В примере с портом](/ru/blog/verum-examined) проверяем, насколько полно контракт выражает требование. [В примере с восстановлением](/ru/blog/architecture-as-types) два повторных запроса приводят к одному номеру версии, но требуют разных действий.
