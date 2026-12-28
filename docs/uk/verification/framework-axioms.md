---
sidebar_position: 7
title: Аксіоми фреймворків
description: "Постулювання зовнішніх математичних результатів як довірених аксіом із явною атрибуцією та перелік сформованої межі довіри через verum audit --framework-axioms."
locale: "uk"
canonicalId: "verification/framework-axioms"
canonicalSha256: "ea2e2a129fcd7a03"
slug: "/uk/docs/verification/framework-axioms"
---

# Аксіоми фреймворків {#framework-axioms}

> Деякі теореми походять з решти математики. Verum дозволяє
> постулювати їх як аксіоми, зберігаючи межу довіри
> **абсолютно явною** — кожен зовнішній результат, на який спирається доведення,
> фігурує за назвою та посиланням у `verum audit --framework-axioms` і
> `verum audit --coord`.

## Швидкий старт {#quick-start}

Тримайте доменні припущення явно в умовах `requires`, а не приховуйте їх як неперевірені аксіоми:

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

## Навіщо потрібні аксіоми фреймворків {#why-framework-axioms-exist}

Не кожну теорему можна — або варто — передоводити з перших принципів.

- **HTT 6.2.2.7** (*Higher Topos Theory* Лурі) стверджує, що
  ∞-категорія пучків на малому ∞-сайті є ∞-топосом. Механізованого
  доведення HTT не існує в жодному асистенті доведень.
- **Аксіома Конна 2008 (vii)** (умова першого порядку в
  теоремі реконструкції спектральної трійки Конна–Шамседдіна) — це
  добре відомий пакет із 7 аксіом; навколишнє доведення реконструкції
  також ще ніхто не механізував.
- **Petz 1996** класифікує монотонні метрики на просторах матриць — так само
  відомий, але не механізований результат.

Відмова рухатися далі, доки кожен подібний результат не буде передоведено
з голої теорії типів, зробила б формалізацію неіграшкової фізики чи математики
нездійсненною. Натомість вдавання, ніби ці результати є локальними для доведення,
зробило б межу довіри невидимою для зовнішніх рецензентів.

Рішення Verum — типізований атрибут: **оголошуйте залежність
явно, біля самої аксіоми, із посиланням, яке можна перевірити.**

## Оголошення аксіоми фреймворку {#declaring-a-framework-axiom}

Синтаксис — звичайний атрибут на оголошенні `axiom` (або будь-якій теоремі /
лемі / наслідку, які потрібно позначити як такі, що транзитивно залежать
від зовнішнього результату):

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

Два аргументи, завжди в такому порядку:

1. **Ідентифікатор фреймворку** — короткий, машиночитаний, у `snake_case`.
   Угода: відповідає файлу `core/math/frameworks/<name>.vr`,
   де міститься повний пакет аксіом цього фреймворку. Стандартна бібліотека (stdlib)
   надає одинадцять канонічних пакетів; правий стовпець містить
   кількість аксіом у кожному:

   | Ідентифікатор             | Джерело                                                   | Файл stdlib                                          | Аксіом |
   |---------------------------|-----------------------------------------------------------|------------------------------------------------------|-------:|
   | `lurie_htt`               | Lurie, *Higher Topos Theory* (2009)                       | `core/math/frameworks/lurie_htt.vr`                  | 7      |
   | `schreiber_dcct`          | Schreiber, *Differential Cohomology in a Cohesive ∞-Topos* (arXiv:1310.7930) | `core/math/frameworks/schreiber_dcct.vr`             | 5      |
   | `connes_reconstruction`   | Connes (2008) + Connes 2013 Theorem 1.1                   | `core/math/frameworks/connes_reconstruction.vr`      | 8      |
   | `petz_classification`     | Petz, *Monotone metrics on matrix spaces* (1996)          | `core/math/frameworks/petz_classification.vr`        | 4      |
   | `arnold_catastrophe`      | Arnold (1972) + Arnold–Mather (1974) codim ≤ 4            | `core/math/frameworks/arnold_catastrophe.vr`         | 8      |
   | `baez_dolan`              | GPS (1995), Baez–Dolan (1995), Lurie (2009)               | `core/math/frameworks/baez_dolan.vr`                 | 4      |
   | `diakrisis`               | Фундаментальні теореми Diakrisis (ядро дуальності 108.T α/ε) | `core/math/frameworks/diakrisis.vr`                  | 5      |
   | `diakrisis_acts`          | Реєстр Diakrisis Acts (дії числення артикуляцій)         | `core/math/frameworks/diakrisis_acts.vr`             | 16     |
   | `diakrisis_biadjunction`  | Теореми біспряження Diakrisis                             | `core/math/frameworks/diakrisis_biadjunction.vr`     | 2      |
   | `diakrisis_extensions`    | Фундаментальні розширення Diakrisis                       | `core/math/frameworks/diakrisis_extensions.vr`       | 4      |
   | `diakrisis_stack_model`   | Теореми стекової моделі Diakrisis                         | `core/math/frameworks/diakrisis_stack_model.vr`      | 5      |

   Стандартна бібліотека надає **68 аксіом фреймворків у межах 11 однофайлових фреймворків**
   у каталозі `core/math/frameworks/` (плюс 2 аксіоми у
   `core/math/frameworks/registry.vr`), поряд із багатомодульними пакетами
   фреймворків (`owl2_fs/`, `msfs/` і `bounded_arithmetic/`).
   Додати новий фреймворк так само просто, як покласти новий файл до
   `core/math/frameworks/` і посилатися на нього з доведень. Інтерфейс командного рядка аудиту
   виявляє їх автоматично; `verum audit --framework-axioms`
   перелічує весь перелік.

   Кожен файл у stdlib має спільну структуру:

   - протокол-носій (наприклад, `Site`, `InfinityTopos`, `SpectralTriple`,
     `OperatorMonotoneFunction`, `FunctionGerm`, `Tricategory`), що
     засвідчує мінімальні алгебраїчні дані, з якими працюють аксіоми;
   - одна аксіома `@framework(name, "citation")` на кожну іменовану теорему
     з першоджерела;
   - умови `requires` / `ensures`, що задають передумову та висновок
     кожної теореми, аби подальші доведення на основі `apply` могли
     реально їх використовувати.

2. **Цитування (посилання)** — довільний рядковий літерал. Будьте достатньо
   конкретними, щоб аудитор міг знайти точний результат: номер розділу, номер
   теореми, назва аксіоми, посилання на сторінку. Кожна аксіома в stdlib
   дотримується шаблону `"<коротке-посилання> (<короткий-опис>)"`, наприклад,
   `"HTT 6.2.2.7"`, `"DCCT §3.9 (cohesive hexagon)"`, `"Connes 2008
   axiom (vii) — Poincaré duality"`.

Атрибут є легальним із погляду граматики через загальну продукцію атрибута
`identifier , [ '(' , attribute_args , ')' ]` (див.
[Довідник із граматики — Видимість та атрибути](../reference/grammar-ebnf.md#2-2-visibility-and-attributes)),
і типізується через `verum_ast::attr::FrameworkAttr`. Некоректно сформований
`@framework(...)` (неправильна кількість аргументів, нерядкове цитування)
є діагностованою помилкою користувача, а не мовчазним прийняттям.

## Перелік межі довіри {#enumerating-the-trusted-boundary}

Перш ніж прийняти корпус доведень для публікації / аудиту / подальшого
використання, кожен рецензент хоче бачити точний набір зовнішніх результатів,
від яких він залежить. Verum видає цей набір за запитом:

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

- Інструмент обходить кожен файл `.vr` у корені проєкту, пропускаючи
  `target/`, приховані каталоги, `node_modules/`.
- Збираються маркери на всіх оголошеннях `axiom`, `theorem`, `lemma` та `corollary`.
- Обходяться як `Item.attributes`, так і `{Theorem,Axiom}Decl.attributes`,
  тому розташування атрибута (зовні перед ключовим словом чи всередині
  оголошення) не впливає на видимість.
- Некоректні атрибути `@framework(...)` призводять до завершення команди
  з ненульовим кодом, тож CI може встановлювати перевірку «жодних прихованих аксіом»:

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

## Межі експорту та сертифікатів {#export-and-certificate-boundaries}

`verum export` наразі вмикає лише дві цілі: `--to typed-ir` (версіонований
типізований AST) та `--to owl2-fs` (OWL 2 Functional-Style Syntax). Цільові
формати зовнішніх доведень (`coq`, `lean`, `dedukti`, `agda` та `metamath`)
відхиляються за принципом fail-closed з кодом завершення `106` перед записом
будь-якого виводу, а `isabelle` не є розпізнаваною ціллю CLI. Див.
[Експорт доведень](./proof-export.md) щодо точної політики відмови та критеріїв
допуску.

Під час експорту онтології OWL 2 за допомогою
`verum export --to owl2-fs --with-provenance` супровідний файл
`<output>.provenance.json` фіксує `framework_name` та `framework_citation`
кожного оголошення як метадані атрибуції (а не як відтворений сертифікат
доведення). У мінімальному нативному численні сертифікатів
(`.vproof` / `verum-native/1`) немає конструктора фреймворкової аксіоми —
будь-який прийнятий засновок має бути явно зазначений у замкненому судженні
або перевірений в окремому профілі.

## Стратифіковані теги теорем {#stratified-theorem-tags}

Для корпусів, що розрізняють *строгі* (*rigorous*),
*умовно-фреймворкові* (*framework-conditional*) та *стратифіковані* (*stratified*) теореми,
робочий процес такий:

1. Теорема строгого ядра не має `@framework` на самій собі й залежить
   лише від аксіом, позначених `@framework`. Доведення настільки ж сильне,
   наскільки сильні згадані результати.
2. Умовно-фреймворкова теорема несе власний маркер `@framework`,
   тому споживачі відразу бачать, що вона залежить від умови X.
3. Стратифікована теорема перелічує кожен релевантний маркер, а вивід
   аудиту робить стратифікацію питанням простого `grep`.

Домовленість така: довірена база кожної теореми стає видимою будь-якому
рецензенту за секунди, і походження результату ніколи не втрачається.

## Взаємодія з довіреним ядром {#interaction-with-the-trusted-kernel}

У нативному перевірнику іменованих термів `infer` розв'язує `CoreTerm::Axiom` за
іменем у переданому `AxiomRegistry`. Успішний пошук повертає тип,
збережений у реєстрі. Невідоме ім'я призводить до помилки. Коли і поточна теорема,
і зареєстрована аксіома мають координати, перевірник також застосовує
політику координат. Повноваження на таке використання походить із зареєстрованого
оголошення. Цитування фіксує походження припущення.
[API перевірки](../architecture/verification-pipeline.md#checking-apis)

## Реєстр аксіом IOU — розширення довіри до правил ядра {#the-iou-axiom-registry-kernel-rule-trust-extension}

Користувацькі оголошення з `@framework` фіксують припущення, зроблені доведенням.
Реєстр правил ядра описує, які правила виведення мають абстрактну
схему і які зобов'язання ще залишаються для цих правил.
Експортер читає `canonical_rules()` із `verum_kernel::soundness`.

| Статус | Що фіксує реєстр |
|---|---|
| `Proved` | Локальне виведення схеми правила над експортованим відношенням типізації. |
| `UnverifiedFrameworkReference` | Зовнішнє посилання з полями `lemma_path`, `framework` і `citation`. Його застосовність до реалізації залишається відкритою. |
| `Admitted` | Явно нерозв'язане зобов'язання правила та його причина. Експортер пропускає теорему. Іменований перелік IOU доступний через `iou_axiom_specs()`. |
| `Unsupported` | Виконувана відмова або виведення без нативного правила. |
| `ModelUnavailable` | Нативне судження, необхідне свідчення для якого відсутнє в експорті. |

Наприклад, сім правил залежних функцій та пар із посиланнями
мають конструкторні доведення в моделях Lean та Coq. Застосування одного з цих
конструкторів доводить оголошену схему. Імпорт та інстанціювання
вказаного зовнішнього результату для конкретного перевірника потребувало б окремого доведення.
Саме правило `K_FwAx` має статус `ModelUnavailable`, оскільки в експорті бракує
авторитетного пошуку в реєстрі та політики координат, які використовує нативний
перевірник.

### Аудит `--trust-extension-report` {#the-trust-extension-report-audit}

Команда `verum audit --trust-extension-report --format json` перелічує класифікації правил,
посилання та причини. 38 записів містять 21 класифікований
як `Proved`, сім неперевірених посилань, п'ять непідтримуваних правил і п'ять
нативних суджень поза моделлю. Кількість явних `Admitted` та
іменований список IOU обидва дорівнюють нулю. Ці два лічильники охоплюють лише явні
припущення, зареєстровані через цей механізм. Зовнішнє відтворення доведень має
різне покриття для кожного бекенда. [Верифікація зовнішнім доводчиком](../architecture/external-prover-verification.md)

## Практичний приклад — поєднання двох систем доведення {#worked-example-bridging-two-proof-systems}

```verum
// Файл: src/categorical/grothendieck.vr
mount core.math.frameworks.lurie_htt;

/// Сайт Гротендіка в сенсі HTT.
public type Site is protocol {
    fn is_presentable(self) -> Bool;
    fn sheafification(self) -> SheafInfinityTopos;
};

/// Аксіома HTT 6.2.2.7 — ключовий результат.
@framework(lurie_htt, "HTT 6.2.2.7")
axiom htt_6_2_2_7<C: Site>(c: C)
    requires c.is_presentable()
    ensures  c.sheafification().is_infinity_topos();

/// Теорема, що використовує аксіому. Сама не позначена @framework —
/// вона строга у Verum *за модулем* зареєстрованої аксіоми,
/// а транзитивна залежність видима для `verum audit --framework-axioms`.
theorem bures_topology_is_topos(c: BuresSite) -> Bool
    requires c.is_presentable()
    ensures  c.sheafification().is_infinity_topos()
{
    proof {
        apply htt_6_2_2_7;
    }
}
```

Команда `verum audit --framework-axioms` для цього файлу виводить:

```
  ▸ lurie_htt (1 marker)
    · axiom htt_6_2_2_7  —  HTT 6.2.2.7  (src/categorical/grothendieck.vr)
```

— саме та інформація про межу довіри, яка потрібна зовнішньому рецензенту,
перш ніж прийняти `bures_topology_is_topos` як валідний результат.

## Див. також {#see-also}

- **[Поступова верифікація](/uk/docs/verification/gradual-verification#framework-axioms-making-trusted-boundaries-visible)**
  — розділ, що представляє цей атрибут у контексті спектра
  з 13 стратегій.
- **[Архітектура → довірене ядро](/uk/docs/architecture/verification-pipeline#trusted-kernel)**
  — як `AxiomRegistry::register` підключається до циклу перевірки LCF.
- **[Контракти](/uk/docs/verification/contracts)** — синтаксис `requires` /
  `ensures`, що використовується в оголошеннях аксіом.
- **[Доведення](/uk/docs/verification/proofs)** — застосування аксіом усередині
  тактичних скриптів через `apply`.
