---
sidebar_position: 7
title: Аксиомы фреймворков
description: "Постулирование внешних математических результатов в качестве доверенных аксиом с явной атрибуцией и перечисление итоговой доверенной границы через verum audit --framework-axioms."
locale: "ru"
canonicalId: "verification/framework-axioms"
canonicalSha256: "ea2e2a129fcd7a03"
slug: "/ru/docs/verification/framework-axioms"
---

# Аксиомы фреймворков {#framework-axioms}

> Некоторые теоремы приходят из остальной математики. Verum позволяет
> постулировать их как аксиомы, сохраняя доверенную границу
> **абсолютно явной** — каждый внешний результат, на который опирается
> доказательство, отображается с именем и ссылкой в `verum audit --framework-axioms`
> и `verum audit --coord`.

## Быстрый старт {#quick-start}

Оставляйте доменные допущения явными в предложениях `requires`, вместо того чтобы скрывать их как непроверяемые аксиомы:

```verum
/// Explicit assumption hygiene: keep every hypothesis visible in `requires` rather than hidden.
theorem guarded_increment(n: Int, cap: Int)
    requires n >= 0 && n < cap && cap <= 1_000_000
    ensures n + 1 <= cap
{
    proof by auto
}

fn step_up(n: Int, cap: Int) -> Int
    requires n >= 0 && n < cap && cap <= 1_000_000
    ensures result <= cap
{
    n + 1
}

fn main() {
    let next = step_up(4, 10);
    assert_eq(next, 5);
    print(f"framework-axioms explicit guard ok: {next}");
}
```

## Зачем нужны аксиомы фреймворков {#why-framework-axioms-exist}

Не каждую теорему можно или нужно передоказывать из первых принципов.

- **HTT 6.2.2.7** (из книги Лурье *Higher Topos Theory*) утверждает, что
  ∞-категория пучков на малом ∞-сайте является ∞-топосом. Ни в одном
  ассистенте доказательств не существует механизированного доказательства HTT.
- **Аксиома Connes 2008 (vii)** (условие первого порядка в теореме
  реконструкции спектральных троек Конна–Шамседдина) — хорошо известный пакет
  из 7 аксиом; сопутствующее доказательство реконструкции также никем не
  механизировано.
- **Petz 1996** классифицирует монотонные метрики на пространствах матриц —
  результат также известен, но не механизирован.

Отказываться от дальнейшей работы до тех пор, пока каждый такой результат не
будет передоказан из голой теории типов, сделало бы формализацию нетривиальной
физики или математики практически невозможной. Делать вид, что эти результаты
являются локальной частью доказательства, сделало бы доверенную границу
невидимой для внешних рецензентов.

Решение в Verum — типизированный атрибут: **объявляйте зависимость
явно, непосредственно у аксиомы, с точной библиографической ссылкой, которую
можно проверить.**

## Объявление аксиомы фреймворка {#declaring-a-framework-axiom}

Синтаксис представляет собой обычный атрибут на объявлении `axiom` (или на
любой теореме / лемме / следствии — `theorem` / `lemma` / `corollary`, — которые
требуется пометить как транзитивно зависящие от внешнего результата):

```verum
type SheafInfinityTopos is protocol { fn is_infinity_topos(&self) -> Bool; };
type SpectralTriple is protocol { fn first_order_holds(&self) -> Bool; };

@framework(lurie_htt, "HTT 6.2.2.7")
axiom sheafification_is_topos<C: Site>(c: C) -> Bool
    requires c.is_presentable()
    ensures  c.sheafification().is_infinity_topos();

@framework(connes_reconstruction, "Connes 2008 axiom (vii)")
axiom first_order_condition<A: SpectralTriple>(spectral_triple: A) -> Bool
    ensures spectral_triple.first_order_holds();

@framework(petz_classification, "Petz 1996 monotone metrics")
axiom petz_monotone<N: Nat>(rho: DensityMatrix<N>) -> Bool
    ensures rho.is_monotone_under_cptp();
```

Всегда два аргумента, строго в таком порядке:

1. **Идентификатор фреймворка** — короткий, машиночитаемый, в стиле `snake_case`.
   Соглашение: должен совпадать с файлом `core/math/frameworks/<name>.vr`,
   где хранится полный пакет аксиом данного фреймворка. Стандартная библиотека
   предоставляет одиннадцать канонических пакетов; правый столбец указывает
   количество аксиом в каждом из них:

   | Идентификатор             | Источник                                                  | Файл стандартной библиотеки                          | Аксиомы |
   |---------------------------|-----------------------------------------------------------|------------------------------------------------------|--------:|
   | `lurie_htt`               | Lurie, *Higher Topos Theory* (2009)                       | `core/math/frameworks/lurie_htt.vr`                  | 7       |
   | `schreiber_dcct`          | Schreiber, *Differential Cohomology in a Cohesive ∞-Topos* (arXiv:1310.7930) | `core/math/frameworks/schreiber_dcct.vr`             | 5       |
   | `connes_reconstruction`   | Connes (2008) + Connes 2013 Theorem 1.1                   | `core/math/frameworks/connes_reconstruction.vr`      | 8       |
   | `petz_classification`     | Petz, *Monotone metrics on matrix spaces* (1996)          | `core/math/frameworks/petz_classification.vr`        | 4       |
   | `arnold_catastrophe`      | Arnold (1972) + Arnold–Mather (1974) codim ≤ 4            | `core/math/frameworks/arnold_catastrophe.vr`         | 8       |
   | `baez_dolan`              | GPS (1995), Baez–Dolan (1995), Lurie (2009)               | `core/math/frameworks/baez_dolan.vr`                 | 4       |
   | `diakrisis`               | Основополагающие теоремы Diakrisis (ядро двойственности 108.T α/ε) | `core/math/frameworks/diakrisis.vr`                  | 5       |
   | `diakrisis_acts`          | Реестр Diakrisis Acts (действия Articulation Calculus)   | `core/math/frameworks/diakrisis_acts.vr`             | 16      |
   | `diakrisis_biadjunction`  | Теоремы Diakrisis о бисопряжении                          | `core/math/frameworks/diakrisis_biadjunction.vr`     | 2       |
   | `diakrisis_extensions`    | Основополагающие расширения Diakrisis                     | `core/math/frameworks/diakrisis_extensions.vr`       | 4       |
   | `diakrisis_stack_model`   | Теоремы стековой модели Diakrisis                         | `core/math/frameworks/diakrisis_stack_model.vr`      | 5       |

   Стандартная библиотека предоставляет **68 аксиом фреймворков в 11 однофайловых фреймворках**
   в каталоге `core/math/frameworks/` (плюс 2 аксиомы в
   `core/math/frameworks/registry.vr`), наряду с многомодульными пакетами
   фреймворков (`owl2_fs/`, `msfs/` и `bounded_arithmetic/`).
   Добавить новый фреймворк просто: достаточно поместить новый файл в
   `core/math/frameworks/` и ссылаться на него из доказательств. CLI-инструмент
   аудита обнаруживает их автоматически; команда `verum audit --framework-axioms`
   выводит полный перечень.

   Каждый файл стандартной библиотеки устроен единообразно:

   - протокол-носитель (например, `Site`, `InfinityTopos`, `SpectralTriple`,
     `OperatorMonotoneFunction`, `FunctionGerm`, `Tricategory`), который
     свидетельствует минимальные алгебраические данные, о которых говорят аксиомы;
   - по одной аксиоме `@framework(name, "citation")` на каждую именованную теорему
     в первоисточнике;
   - предложения `requires` / `ensures`, несущие предусловие и заключение
     каждой теоремы, чтобы последующие доказательства на основе `apply` могли
     непосредственно их использовать.

2. **Ссылка (citation)** — произвольный строковый литерал. Она должна быть
   достаточно конкретной, чтобы аудитор смог найти точный результат: номер
   раздела, номер теоремы, имя аксиомы, ссылка на страницу. Каждая аксиома из
   стандартной библиотеки следует шаблону `"<краткая-ссылка> (<краткое-описание>)"`,
   например `"HTT 6.2.2.7"`, `"DCCT §3.9 (cohesive hexagon)"`, `"Connes 2008
   axiom (vii) — Poincaré duality"`.

Атрибут корректен с точки зрения грамматики благодаря обобщённой продукции
атрибута `identifier , [ '(' , attribute_args , ')' ]` (см.
[Справочник по грамматике — Видимость и атрибуты](../reference/grammar-ebnf.md#2-2-visibility-and-attributes))
и типизируется структурой `verum_ast::attr::FrameworkAttr`. Некорректно оформленный
`@framework(...)` (неверное число аргументов, нестроковая ссылка) вызывает
диагностируемую ошибку пользователя, а не принимается молча.

## Перечисление доверенной границы {#enumerating-the-trusted-boundary}

Перед принятием корпуса доказательств к публикации, аудиту или дальнейшему
использованию каждый рецензент хочет видеть точный набор внешних результатов,
от которых зависит этот корпус. Verum выводит этот набор по запросу:

```bash
$ verum audit --framework-axioms

Framework-axiom trusted boundary
────────────────────────────────────────
  Parsed 42 .vr file(s), skipped 0 unparseable file(s).
  Found 12 marker(s) across 4 framework(s):

  ▸ connes_reconstruction (1 marker)
    · axiom first_order_condition  —  Connes 2008 axiom (vii)  (src/physics.vr)
  ▸ lurie_htt (5 markers)
    · axiom sheafification_is_topos  —  HTT 6.2.2.7      (src/category.vr)
    · axiom presentable_localization —  HTT 5.5.4.15     (src/category.vr)
    · axiom adjoint_functor_thm      —  HTT 5.5.2.9      (src/category.vr)
    · axiom kan_extension_universal  —  HTT 4.3.3.7      (src/category.vr)
    · axiom accessible_inf_cat       —  HTT 5.4.2        (src/category.vr)
  ▸ petz_classification (2 markers)
    · axiom petz_monotone           —  Petz 1996 monotone metrics (src/quantum.vr)
    · axiom uhlmann_fidelity        —  Petz–Uhlmann 1986          (src/quantum.vr)
  ▸ schreiber_dcct (4 markers)
    · axiom cohesive_hexagon         —  DCCT §3.9         (src/cohesive.vr)
    · axiom super_cohesion           —  DCCT §3.10        (src/cohesive.vr)
    · axiom rheonomy_modality        —  DCCT §3.12        (src/cohesive.vr)
    · axiom differential_cohesion    —  DCCT §4.1         (src/cohesive.vr)
```

- Инструмент обходит каждый файл `.vr` в корне проекта, пропуская
  `target/`, скрытые каталоги и `node_modules/`.
- Собираются маркеры на всех объявлениях `axiom`, `theorem`, `lemma` и `corollary`.
- Обходятся как `Item.attributes`, так и `{Theorem,Axiom}Decl.attributes`,
  поэтому размещение атрибута (до ключевого слова или внутри объявления) не
  влияет на видимость.
- Некорректные атрибуты `@framework(...)` завершают команду с ненулевым кодом
  возврата, благодаря чему CI может блокировать сборку при «скрытых аксиомах»:

  ```bash
  $ verum audit --framework-axioms
  ...
  Warning: 1 malformed @framework(...) marker(s) found:
    · src/bad.vr on missing_second_arg  —  expected @framework(<ident>, "<citation>")

  Error: 1 malformed @framework(...) attribute(s) — expected
    @framework(<ident>, "<citation>")
  $ echo $?
  1
  ```

## Границы экспорта и сертификатов {#export-and-certificate-boundaries}

`verum export` в настоящее время поддерживает только две цели: `--to typed-ir`
(версионированный типизированный AST) и `--to owl2-fs` (синтаксис OWL 2 в
функциональном стиле). Внешние цели доказательств (`coq`, `lean`, `dedukti`,
`agda` и `metamath`) отклоняются отказобезопасным образом (fail-closed) с
кодом возврата `106` до записи какого-либо вывода, а `isabelle` не является
распознаваемой целью CLI. Точную политику отказа и критерии допуска см. в
[Экспорте доказательств](./proof-export.md).

При экспорте онтологии OWL 2 с помощью
`verum export --to owl2-fs --with-provenance` сопутствующий файл
`<output>.provenance.json` фиксирует `framework_name` и `framework_citation`
каждого объявления как метаданные атрибуции (а не как воспроизводимый
сертификат доказательства). В минимальном нативном исчислении сертификатов
(`.vproof` / `verum-native/1`) нет конструктора аксиом фреймворков — любая
принимаемая посылка должна быть явно указана в замкнутом суждении либо
проверена в отдельном профиле.

## Стратифицированные теги теорем {#stratified-theorem-tags}

Для корпусов, разделяющих *строгие* (*rigorous*), *условно-фреймворковые*
(*framework-conditional*) и *стратифицированные* (*stratified*) теоремы,
рабочий процесс выглядит так:

1. Теорема строгого ядра не имеет собственного атрибута `@framework` и зависит
   только от аксиом с пометкой `@framework`. Такое доказательство настолько же
   надёжно, насколько надёжны цитируемые результаты.
2. Условно-фреймворковая теорема несёт собственный маркер `@framework`, чтобы
   потребители сразу видели, что она зависит от условия X.
3. Стратифицированная теорема перечисляет каждый значимый маркер, а вывод
   аудита превращает стратификацию в простой `grep`.

Соглашение простое: доверенная база каждой теоремы видна любому рецензенту за
считанные секунды, а происхождение зависимостей никогда не утекает незамеченным.

## Взаимодействие с доверенным ядром {#interaction-with-the-trusted-kernel}

Во встроенном проверяющем именованных термов `infer` разрешает `CoreTerm::Axiom`
по имени в переданном `AxiomRegistry`. При успешном поиске возвращается тип,
сохранённый в реестре. Неизвестное имя вызывает ошибку. Если и текущая теорема,
и зарегистрированная аксиома имеют координаты, проверяющий также применяет
политику координат. Полномочия на это использование поступают из
зарегистрированного объявления. Ссылка фиксирует источник допущения.
[API проверки](../architecture/verification-pipeline.md#checking-apis)

## Реестр аксиом-долговых расписок (IOU) — расширение доверия правил ядра {#the-iou-axiom-registry-kernel-rule-trust-extension}

Пользовательские объявления с пометкой `@framework` фиксируют допущения,
сделанные доказательством. Инвентарь правил ядра описывает, какие правила вывода
имеют абстрактную схему и какие обязательства для этих правил остаются
незакрытыми. Экспортер читает `canonical_rules()` в `verum_kernel::soundness`.

| Статус | Что фиксирует инвентарь |
|---|---|
| `Proved` | Локальный вывод схемы правила над экспортируемым отношением типизации. |
| `UnverifiedFrameworkReference` | Внешняя ссылка с полями `lemma_path`, `framework` и `citation`. Её применимость к реализации остаётся открытой. |
| `Admitted` | Явно неразрешённое обязательство по правилу и его причина. Экспортер опускает теорему. Именованный инвентарь IOU доступен через `iou_axiom_specs()`. |
| `Unsupported` | Исполняемый отказ или вывод, не имеющий встроенного правила. |
| `ModelUnavailable` | Встроенное суждение, требуемое свидетельство которого отсутствует в экспорте. |

Например, семь правил для зависимых функций и пар со ссылками имеют
конструкторные доказательства в моделях Lean и Coq. Применение одного из этих
конструкторов доказывает объявленную схему. Импорт и инстанциация цитируемого
внешнего результата для конкретного проверяющего потребовали бы отдельного
доказательства. Само правило `K_FwAx` имеет статус `ModelUnavailable`, поскольку
в экспорте отсутствуют авторитетный поиск по реестру и политика координат,
используемые встроенным проверяющим.

### Аудит `--trust-extension-report` {#the-trust-extension-report-audit}

Команда `verum audit --trust-extension-report --format json` перечисляет
классификации правил, ссылки и причины. Среди 38 записей 21 классифицирована
как `Proved`, семь — как непроверенные ссылки, пять — как неподдерживаемые
правила и пять — как встроенные суждения вне модели. Число явных `Admitted` и
список именованных IOU равны нулю. Эти два счётчика охватывают только явные
допущения, зарегистрированные через этот механизм. Внешнее воспроизведение
доказательств имеет разное покрытие для каждого бэкенда. [Верификация во внешних пруверах](../architecture/external-prover-verification.md)

## Практический пример — связывание двух систем доказательств {#worked-example-bridging-two-proof-systems}

```verum
// Файл: src/categorical/grothendieck.vr
mount core.math.frameworks.lurie_htt;

/// Сайт Гротендика в смысле HTT.
public type Site is protocol {
    fn is_presentable(self) -> Bool;
    fn sheafification(self) -> SheafInfinityTopos;
};

/// Аксиома HTT 6.2.2.7 — главный результат.
@framework(lurie_htt, "HTT 6.2.2.7")
axiom htt_6_2_2_7<C: Site>(c: C)
    requires c.is_presentable()
    ensures  c.sheafification().is_infinity_topos();

/// Теорема, использующая аксиому. Сама не помечена атрибутом
/// @framework — она строга в Verum *по модулю* зарегистрированной
/// аксиомы, а транзитивная зависимость видна команде
/// `verum audit --framework-axioms`.
theorem bures_topology_is_topos(c: BuresSite) -> Bool
    requires c.is_presentable()
    ensures  c.sheafification().is_infinity_topos()
{
    proof {
        apply htt_6_2_2_7;
    }
}
```

Для этого файла команда `verum audit --framework-axioms` выведет:

```
  ▸ lurie_htt (1 marker)
    · axiom htt_6_2_2_7  —  HTT 6.2.2.7  (src/categorical/grothendieck.vr)
```

— ровно ту информацию о доверенной границе, которая необходима внешнему
рецензенту перед тем, как принять `bures_topology_is_topos` в качестве
корректного результата.

## См. также {#see-also}

- **[Постепенная верификация](/ru/docs/verification/gradual-verification#framework-axioms-making-trusted-boundaries-visible)**
  — раздел, представляющий этот атрибут в контексте спектра из 13 стратегий.
- **[Архитектура → доверенное ядро](/ru/docs/architecture/verification-pipeline#trusted-kernel)**
  — как `AxiomRegistry::register` встраивается в цикл проверки LCF.
- **[Контракты](/ru/docs/verification/contracts)** — синтаксис `requires` /
  `ensures`, используемый в объявлениях аксиом.
- **[Доказательства](/ru/docs/verification/proofs)** — применение аксиом внутри
  тактических скриптов через `apply`.
