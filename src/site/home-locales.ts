import type { HomeCopy } from './home.tsx';
import type { SiteLocale } from './i18n.ts';

export const EXTRA_HOME_COPY: Record<Exclude<SiteLocale, 'en' | 'ru'>, HomeCopy> = {
  uk: {
    metaLeft: 'ПЛАТФОРМА МОВИ VERUM // СИСТЕМИ · ВЕРИФІКАЦІЯ · ІНСТРУМЕНТАРІЙ',
    metaRight: 'VBC-FIRST · ZERO-LIBC AOT · ПОДВІЙНЕ НАТИВНЕ ЯДРО',
    badges: ['3-рівневий CBGR', 'Уточнення і верифікація', 'Явний using [...]', 'Verum Studio'],
    h1Line1: 'Будуйте системи.',
    h1Lead: 'Робіть задум ',
    h1Em: 'перевірним.',
    heroLead:
      'Системна мова програмування, байткод і нативний рушій виконання, стандартна бібліотека та інструментарій верифікації, спроєктовані як єдина цілісна платформа.',
    heroDescBefore:
      'Почніть із записів, сум-типів і вичерпного зіставлення зі зразком. У міру зростання вимог додавайте явні контексти ',
    heroDescAfter:
      ', трирівневу безпеку пам’яті CBGR, контракти з типами-уточненнями та машинно-перевірні доведення.',
    ctaStart: 'Почати роботу',
    ctaStudio: 'Огляд Verum Studio',
    ctaTour: 'Тур мовою',
    diagramMeta: 'ТОПОЛОГІЯ КОМПІЛЯЦІЇ ТА ВЕРИФІКАЦІЇ',
    diagramTitle: 'Один вихідний код — виконання і доведення',
    node1Tag: '01 · ФРОНТЕНД',
    node1Title: 'Вихідний код (.vr)',
    node1Desc: 'Типи, уточнення, контексти, @arch_module',
    node2Tag: '02 · ПРОМІЖНЕ ПОДАННЯ',
    node2Title: 'Байткод VBC і зобов’язання доведень',
    node2Desc: 'Єдиний регістровий IR + аналіз втечі CBGR + генерація VC',
    tier0Tag: 'РІВЕНЬ 0',
    tier0Title: 'Інтерпретатор',
    tier0Desc: 'Скрипти та швидкий цикл',
    tier1Tag: 'РІВЕНЬ 1',
    tier1Title: 'LLVM AOT',
    tier1Desc: 'Нативний код без libc',
    proofsTag: 'ДОВЕДЕННЯ',
    proofsTitle: 'Формальний верифікатор + Ядро',
    proofsDesc: 'verum-native/1',
    tool1Tag: 'РОБОЧЕ СЕРЕДОВИЩЕ',
    tool1Title: 'Verum Studio',
    tool1Desc: 'LSP, лінт, реплей доведень і квитанції',
    tool2Tag: 'БІБЛІОТЕКИ',
    tool2Title: 'Стандартна бібліотека',
    tool2Desc: '53 модулі Verum поверх VBC-інтринсиків',
    shortcutsAria: 'Швидкі переходи по документації',
    shortcuts: [
      ['01 · Старт', 'Установлення і перша програма', '/docs/getting-started/first-hour'],
      ['02 · Мова', 'Типи, CBGR і контексти', '/docs/language/overview'],
      ['03 · Studio', 'Робоче середовище та доведення', '/studio'],
      ['04 · Довідник', 'Граматика EBNF і CLI', '/docs/reference/grammar-ebnf'],
    ],
    layersEyebrow: '01 // ШАРИ ПЛАТФОРМИ',
    layersTitle: 'Шість пов’язаних шарів, явні контракти',
    layersLead:
      'Кожен шар явно фіксує сферу відповідальності, семантику виконання та поточні межі реалізації — без прихованої магії рантайму.',
    layers: [
      [
        '01',
        'Мова і типи',
        'Семантичне ядро',
        'Записи (type ... is), суми типів, протоколи (implement), вичерпне зіставлення та семантичні типи (List, Text, Map, Maybe, Result).',
        '/docs/language/overview',
      ],
      [
        '02',
        'Пам’ять CBGR',
        'Трирівневий захист',
        'Посилання з поколіннями та повноваженнями (&T), статично доведені безкоштовні запозичення (&checked T) і явні небезпечні межі (&unsafe T).',
        '/docs/language/memory-model',
      ],
      [
        '03',
        'Система контекстів',
        'Явне впровадження залежностей',
        'Декларуйте залежності часу виконання через context, provide і using [...] окремо від обчислювальних властивостей часу компіляції.',
        '/docs/language/context-system',
      ],
      [
        '04',
        'Верифікація та ATS-V',
        'Поступові доведення',
        'Предикати уточнення, контракти requires/ensures, маршрутизація стратегій, подвійне ядро доведень (verum-native/1) та архітектурні типи.',
        '/docs/category/verification',
      ],
      [
        '05',
        'VBC і LLVM AOT',
        'Єдиний конвеєр',
        'Одне подання байткоду VBC живить інтерпретатор Рівня 0 і нативний бекенд LLVM Рівня 1 без libc із диференційними перевірками паритету.',
        '/docs/architecture/compilation-pipeline',
      ],
      [
        '06',
        'Verum Studio',
        'Локальне середовище',
        'Браузерне графічне середовище для редагування Verum, живих діагностик LSP, лінтера проєкту, реплею доведень і контрольованих сесій агента.',
        '/studio',
      ],
    ],
    surfaceEyebrow: '02 // ПОВЕРХНЯ МОВИ',
    surfaceTitle: 'Задайте інваріанти один раз — перевіряйте й виконуйте на всіх рівнях',
    surfaceDesc1: 'Типи-уточнення обмежують значення, ',
    surfaceDesc2: ' робить залежності явними, ',
    surfaceDesc3: ' усуває перевірки запозичень у рантаймі там, де безпека доведена, а ',
    surfaceDesc4: ' напряму пов’язують поведінку з верифікацією.',
    sourceLabel: 'ВИХІДНИЙ КОД VERUM // src/ledger.vr',
    cliLabel: 'ІНСТРУМЕНТАРІЙ // РОБОЧИЙ ПРОЦЕС CLI',
    surfaceNote1: 'Синтаксис відповідає ',
    surfaceNoteGrammar: 'grammar/verum.ebnf',
    surfaceNote2: '. Ознайомтеся з ',
    surfaceNoteTiers: 'рівнями виконання',
    surfaceNote3: ' та ',
    surfaceNoteLimits: 'поточними межами реалізації',
    surfaceNote4: ' перед вибором цільового режиму запуску.',
    studioEyebrow: '03 // VERUM STUDIO',
    studioTitle: 'Вихідний код, діагностики й доведення в одному робочому середовищі',
    studioLead:
      'Запускайте Verum Studio локально у браузері. Досліджуйте діагностики LSP, лінт робочого простору, прив’язаний до коду реплей доведень, декларації ATS-V і рецензовані сесії агента у темній та світлій темах.',
    studioCta: 'Повний огляд Studio',
    specEyebrow: '04 // АРХІТЕКТУРНІ ГАРАНТІЇ',
    specTitle: 'Контракти пам’яті, виконання та системного ABI',
    specLead:
      'Перемикайте вкладки, щоб побачити, як посилання, зниження VBC, нативні цілі без libc і впровадження контекстів поєднуються без змішування понять.',
    tracksEyebrow: '05 // ІНЖЕНЕРНІ МАРШРУТИ',
    tracksTitle: 'Оберіть маршрут вивчення корпусу',
    tracks: [
      [
        'ПРАКТИКА',
        'Покрокові посібники',
        'Створюйте CLI-інструменти, HTTP/3-сервіси, парсери, верифіковані структури даних та асинхронні конвеєри крок за кроком.',
        '/docs/tutorials',
      ],
      [
        'АРХІТЕКТУРА',
        'Архітектура як типи (ATS-V)',
        'Виражайте поверхні повноважень, граничні інваріанти та зрілість доказової бази безпосередньо в деклараціях модулів.',
        '/docs/architecture-types',
      ],
      [
        'ДОСЛІДЖЕННЯ ТА ЕСЕ',
        'Інженерні нотатки',
        'Розбори перевірного задуму, архітектурних контрактів і верифікованої розробки за участі ШІ-агентів.',
        '/blog',
      ],
    ],
    lumenTag: 'НА БАЗІ LUMEN І PRISM',
    lumenText:
      'Статичний HTML, локальний пошук Pagefind, підсвічування синтаксису Verum через Shiki на етапі збірки, сувора перевірка посилань/якорів і машиночитані дзеркала Markdown.',
    lumenLink: 'Індекс для агентів (/llms.txt) ↗',
  },
  es: {
    metaLeft: 'PLATAFORMA VERUM // SISTEMAS · VERIFICACIÓN · CADENA DE HERRAMIENTAS',
    metaRight: 'VBC-FIRST · AOT SIN LIBC · NÚCLEO NATIVO DUAL',
    badges: ['CBGR en 3 niveles', 'Refinamientos y verificación', 'using [...] explícito', 'Verum Studio'],
    h1Line1: 'Construye sistemas.',
    h1Lead: 'Haz tu intención ',
    h1Em: 'verificable.',
    heroLead:
      'Un lenguaje de programación de sistemas, motor de ejecución de bytecode y nativo, biblioteca estándar y cadena de verificación diseñados como una sola plataforma coherente.',
    heroDescBefore:
      'Comienza con registros, tipos suma y concordancia de patrones exhaustiva. Incorpora contextos ',
    heroDescAfter:
      ' explícitos, seguridad de memoria CBGR en tres niveles, contratos de refinamiento y pruebas verificadas por máquina conforme lo exija tu sistema.',
    ctaStart: 'Comenzar',
    ctaStudio: 'Explorar Verum Studio',
    ctaTour: 'Recorrido del lenguaje',
    diagramMeta: 'TOPOLOGÍA DE COMPILACIÓN Y VERIFICACIÓN',
    diagramTitle: 'Un único código fuente hacia ejecución y prueba',
    node1Tag: '01 · FRONTEND',
    node1Title: 'Código fuente (.vr)',
    node1Desc: 'Tipos, refinamientos, contextos, @arch_module',
    node2Tag: '02 · REPRESENTACIÓN INTERMEDIA',
    node2Title: 'Bytecode VBC y obligaciones de prueba',
    node2Desc: 'IR de registros unificada + análisis de escape CBGR + generación de VC',
    tier0Tag: 'NIVEL 0',
    tier0Title: 'Intérprete',
    tier0Desc: 'Scripts y ciclo rápido',
    tier1Tag: 'NIVEL 1',
    tier1Title: 'LLVM AOT',
    tier1Desc: 'Nativo sin libc',
    proofsTag: 'PRUEBAS',
    proofsTitle: 'Verificador formal + Núcleo',
    proofsDesc: 'verum-native/1',
    tool1Tag: 'ENTORNO',
    tool1Title: 'Verum Studio',
    tool1Desc: 'LSP, lint, reproducción de pruebas y recibos',
    tool2Tag: 'BIBLIOTECAS',
    tool2Title: 'Biblioteca estándar',
    tool2Desc: '53 módulos Verum sobre intrínsecos VBC',
    shortcutsAria: 'Accesos directos de documentación',
    shortcuts: [
      ['01 · Inicio', 'Instalación y primer programa', '/docs/getting-started/first-hour'],
      ['02 · Lenguaje', 'Tipos, CBGR y contextos', '/docs/language/overview'],
      ['03 · Studio', 'Explorar entorno y pruebas', '/studio'],
      ['04 · Referencia', 'Gramática EBNF y CLI', '/docs/reference/grammar-ebnf'],
    ],
    layersEyebrow: '01 // CAPAS DE LA PLATAFORMA',
    layersTitle: 'Seis capas conectadas, contratos explícitos',
    layersLead:
      'Cada capa publica su alcance, semántica de ejecución y límites reales de implementación—sin magia oculta en tiempo de ejecución.',
    layers: [
      [
        '01',
        'Lenguaje y tipos',
        'Núcleo semántico',
        'Registros (type ... is), tipos suma, protocolos (implement), concordancia exhaustiva y tipos estándar semánticos (List, Text, Map, Maybe, Result).',
        '/docs/language/overview',
      ],
      [
        '02',
        'Memoria CBGR',
        'Seguridad en tres niveles',
        'Referencias generacionales con capacidades (&T), préstamos de coste cero probados por el compilador (&checked T) y fronteras inseguras explícitas (&unsafe T).',
        '/docs/language/memory-model',
      ],
      [
        '03',
        'Sistema de contextos',
        'Inyección explícita',
        'Declara dependencias de tiempo de ejecución mediante context, provide y using [...] de forma independiente de las propiedades computacionales de compilación.',
        '/docs/language/context-system',
      ],
      [
        '04',
        'Verificación y ATS-V',
        'Pruebas graduales',
        'Predicados de refinamiento, contratos requires/ensures, enrutamiento de estrategias, núcleo nativo dual (verum-native/1) y tipos arquitectónicos.',
        '/docs/category/verification',
      ],
      [
        '05',
        'VBC y LLVM AOT',
        'Pipeline unificado',
        'Una sola representación de Verum Bytecode alimenta al intérprete de Nivel 0 y al backend nativo LLVM sin libc de Nivel 1 con pruebas diferenciales de paridad.',
        '/docs/architecture/compilation-pipeline',
      ],
      [
        '06',
        'Verum Studio',
        'Entorno local',
        'Espacio gráfico en el navegador para editar Verum, diagnósticos LSP en vivo, lint de proyecto, reproducción de pruebas ligada al código y sesiones revisadas con agentes.',
        '/studio',
      ],
    ],
    surfaceEyebrow: '02 // SUPERFICIE DEL LENGUAJE',
    surfaceTitle: 'Declara invariantes una vez, verifica y ejecuta en todos los niveles',
    surfaceDesc1: 'Los refinamientos restringen valores, ',
    surfaceDesc2: ' hace explícitas las dependencias, ',
    surfaceDesc3: ' elimina comprobaciones en tiempo de ejecución cuando la seguridad está demostrada, y ',
    surfaceDesc4: ' vinculan el comportamiento directamente con la verificación.',
    sourceLabel: 'CÓDIGO VERUM // src/ledger.vr',
    cliLabel: 'HERRAMIENTAS // FLUJO CLI',
    surfaceNote1: 'La sintaxis sigue ',
    surfaceNoteGrammar: 'grammar/verum.ebnf',
    surfaceNote2: '. Consulta los ',
    surfaceNoteTiers: 'niveles de ejecución',
    surfaceNote3: ' y los ',
    surfaceNoteLimits: 'límites actuales de implementación',
    surfaceNote4: ' antes de elegir destino.',
    studioEyebrow: '03 // VERUM STUDIO',
    studioTitle: 'Código, diagnósticos y evidencia de pruebas en un solo entorno',
    studioLead:
      'Ejecuta Verum Studio localmente en tu navegador. Inspecciona diagnósticos LSP, lint del espacio de trabajo, reproducción de pruebas ligada al código fuente, declaraciones ATS-V y sesiones de agentes revisadas en temas Oscuro y Claro.',
    studioCta: 'Resumen completo de Studio',
    specEyebrow: '04 // GARANTÍAS ARQUITECTÓNICAS',
    specTitle: 'Inspecciona contratos de memoria, ejecución y ABI',
    specLead:
      'Cambia de pestaña para ver cómo se componen las referencias, el descenso de VBC, los objetivos nativos sin libc y la inyección de contextos sin mezclar conceptos.',
    tracksEyebrow: '05 // RUTAS DE INGENIERÍA',
    tracksTitle: 'Elige tu ruta en el corpus',
    tracks: [
      [
        'PRÁCTICA',
        'Sigue tutoriales guiados',
        'Construye herramientas CLI, servicios HTTP/3, analizadores, estructuras de datos verificadas y pipelines asíncronos paso a paso.',
        '/docs/tutorials',
      ],
      [
        'ARQUITECTURA',
        'Arquitectura como tipos (ATS-V)',
        'Expresa superficies de capacidades, invariantes de frontera y madurez de evidencia directamente en las declaraciones de módulos.',
        '/docs/architecture-types',
      ],
      [
        'INVESTIGACIÓN Y ENSAYOS',
        'Lee notas de ingeniería',
        'Análisis en profundidad sobre intención verificable, contratos arquitectónicos y desarrollo verificable asistido por agentes.',
        '/blog',
      ],
    ],
    lumenTag: 'CONSTRUIDO SOBRE LUMEN Y PRISM',
    lumenText:
      'HTML estático, búsqueda local con Pagefind, resaltado Shiki para Verum en compilación, verificación estricta de enlaces/anclas y espejos Markdown legibles por máquina.',
    lumenLink: 'Índice para agentes (/llms.txt) ↗',
  },
  fr: {
    metaLeft: 'PLATEFORME VERUM // SYSTÈMES · VÉRIFICATION · OUTILLAGE',
    metaRight: 'VBC-FIRST · AOT SANS LIBC · NOYAU NATIF DUAL',
    badges: ['CBGR à 3 niveaux', 'Raffinements & Vérification', 'using [...] explicite', 'Verum Studio'],
    h1Line1: 'Bâtissez des systèmes.',
    h1Lead: 'Rendez l’intention ',
    h1Em: 'vérifiable.',
    heroLead:
      'Un langage système, un moteur d’exécution bytecode et natif, une bibliothèque standard et une chaîne de vérification conçus comme une plateforme unifiée.',
    heroDescBefore:
      'Démarrez avec des enregistrements, types somme et filtrage par motifs exhaustif. Ajoutez des contextes ',
    heroDescAfter:
      ' explicites, la sûreté mémoire CBGR à trois niveaux, des contrats de raffinement et des preuves vérifiées par machine selon les besoins de votre système.',
    ctaStart: 'Commencer',
    ctaStudio: 'Découvrir Verum Studio',
    ctaTour: 'Tour du langage',
    diagramMeta: 'TOPOLOGIE DE COMPILATION ET DE VÉRIFICATION',
    diagramTitle: 'Une seule source vers l’exécution et la preuve',
    node1Tag: '01 · FRONTEND',
    node1Title: 'Code source (.vr)',
    node1Desc: 'Types, raffinements, contextes, @arch_module',
    node2Tag: '02 · REPRÉSENTATION INTERMÉDIAIRE',
    node2Title: 'Bytecode VBC & obligations de preuve',
    node2Desc: 'IR à registres unifiée + analyse d’échappement CBGR + génération de VC',
    tier0Tag: 'NIVEAU 0',
    tier0Title: 'Interpréteur',
    tier0Desc: 'Scripts et boucle rapide',
    tier1Tag: 'NIVEAU 1',
    tier1Title: 'LLVM AOT',
    tier1Desc: 'Natif sans libc',
    proofsTag: 'PREUVES',
    proofsTitle: 'Vérificateur formel + Noyau',
    proofsDesc: 'verum-native/1',
    tool1Tag: 'ATELIER',
    tool1Title: 'Verum Studio',
    tool1Desc: 'LSP, lint, rejeu de preuves et reçus',
    tool2Tag: 'BIBLIOTHÈQUES',
    tool2Title: 'Bibliothèque standard',
    tool2Desc: '53 modules Verum sur intrinsèques VBC',
    shortcutsAria: 'Raccourcis de documentation',
    shortcuts: [
      ['01 · Démarrer', 'Installation et premier programme', '/docs/getting-started/first-hour'],
      ['02 · Langage', 'Types, CBGR et contextes', '/docs/language/overview'],
      ['03 · Studio', 'Inspecter l’atelier et les preuves', '/studio'],
      ['04 · Référence', 'Grammaire EBNF et CLI', '/docs/reference/grammar-ebnf'],
    ],
    layersEyebrow: '01 // COUCHES DE LA PLATEFORME',
    layersTitle: 'Six couches reliées, contrats explicites',
    layersLead:
      'Chaque couche publie son périmètre, sa sémantique d’exécution et ses limites actuelles d’implémentation—sans magie cachée à l’exécution.',
    layers: [
      [
        '01',
        'Langage et types',
        'Cœur sémantique',
        'Enregistrements (type ... is), types somme, protocoles (implement), filtrage exhaustif et types sémantiques standard (List, Text, Map, Maybe, Result).',
        '/docs/language/overview',
      ],
      [
        '02',
        'Mémoire CBGR',
        'Sûreté à trois niveaux',
        'Références générationnelles à capacités (&T), emprunts à coût nul prouvés par le compilateur (&checked T) et frontières non sûres explicites (&unsafe T).',
        '/docs/language/memory-model',
      ],
      [
        '03',
        'Système de contextes',
        'Injection explicite',
        'Déclarez les dépendances d’exécution via context, provide et using [...] indépendamment des propriétés computationnelles statiques.',
        '/docs/language/context-system',
      ],
      [
        '04',
        'Vérification et ATS-V',
        'Preuves graduelles',
        'Prédicats de raffinement, contrats requires/ensures, routage de stratégies, double noyau de preuve natif (verum-native/1) et types architecturaux.',
        '/docs/category/verification',
      ],
      [
        '05',
        'VBC et LLVM AOT',
        'Pipeline unifié',
        'Une unique représentation Verum Bytecode alimente l’interpréteur Niveau 0 et le backend natif LLVM sans libc Niveau 1 avec contrôle différentiel de parité.',
        '/docs/architecture/compilation-pipeline',
      ],
      [
        '06',
        'Verum Studio',
        'Atelier local',
        'Espace graphique dans le navigateur pour éditer Verum, diagnostics LSP en direct, lint du projet, rejeu de preuves lié au code et sessions d’agents relues.',
        '/studio',
      ],
    ],
    surfaceEyebrow: '02 // SURFACE DU LANGAGE',
    surfaceTitle: 'Énoncez les invariants une fois, vérifiez et exécutez sur tous les niveaux',
    surfaceDesc1: 'Les raffinements contraignent les valeurs, ',
    surfaceDesc2: ' rend les dépendances explicites, ',
    surfaceDesc3: ' supprime les contrôles d’emprunt à l’exécution lorsque la sûreté est prouvée, et ',
    surfaceDesc4: ' relient directement le comportement à la vérification.',
    sourceLabel: 'SOURCE VERUM // src/ledger.vr',
    cliLabel: 'OUTILLAGE // FLUX CLI',
    surfaceNote1: 'La syntaxe suit ',
    surfaceNoteGrammar: 'grammar/verum.ebnf',
    surfaceNote2: '. Consultez les ',
    surfaceNoteTiers: 'niveaux d’exécution',
    surfaceNote3: ' et les ',
    surfaceNoteLimits: 'limites actuelles d’implémentation',
    surfaceNote4: ' avant de choisir une cible.',
    studioEyebrow: '03 // VERUM STUDIO',
    studioTitle: 'Code source, diagnostics et preuves réunis dans un seul atelier',
    studioLead:
      'Exécutez Verum Studio localement dans votre navigateur. Inspectez les diagnostics LSP, le lint du projet, le rejeu de preuves lié au code, les déclarations ATS-V et les sessions d’agents relues en thèmes Sombre et Clair.',
    studioCta: 'Présentation complète de Studio',
    specEyebrow: '04 // GARANTIES ARCHITECTURALES',
    specTitle: 'Inspectez les contrats mémoire, exécution et ABI',
    specLead:
      'Changez d’onglet pour examiner comment références, abaissement VBC, cibles natives sans libc et injection de contextes se composent sans confusion.',
    tracksEyebrow: '05 // PARCOURS D’INGÉNIERIE',
    tracksTitle: 'Choisissez votre parcours dans le corpus',
    tracks: [
      [
        'PRATIQUE',
        'Suivre les tutoriels guidés',
        'Développez pas à pas des outils CLI, services HTTP/3, analyseurs, structures de données vérifiées et pipelines asynchrones.',
        '/docs/tutorials',
      ],
      [
        'ARCHITECTURE',
        'Architecture comme types (ATS-V)',
        'Exprimez les surfaces de capacités, invariants de frontière et niveaux de preuve directement dans les déclarations de modules.',
        '/docs/architecture-types',
      ],
      [
        'RECHERCHE & ESSAIS',
        'Lire les notes d’ingénierie',
        'Analyses approfondies sur l’intention vérifiable, les contrats architecturaux et le développement vérifiable assisté par agents.',
        '/blog',
      ],
    ],
    lumenTag: 'PROPULSÉ PAR LUMEN ET PRISM',
    lumenText:
      'HTML statique, recherche locale Pagefind, coloration Shiki Verum à la compilation, vérification stricte des liens/ancres et miroirs Markdown exploitables par machine.',
    lumenLink: 'Index pour agents (/llms.txt) ↗',
  },
  de: {
    metaLeft: 'VERUM-SPRACHPLATTFORM // SYSTEME · VERIFIKATION · TOOLCHAIN',
    metaRight: 'VBC-FIRST · ZERO-LIBC AOT · DUALER NATIVER KERNEL',
    badges: ['3-Stufen-CBGR', 'Verfeinerungen & Verifikation', 'Explizites using [...]', 'Verum Studio'],
    h1Line1: 'Systeme bauen.',
    h1Lead: 'Absichten ',
    h1Em: 'prüfbar machen.',
    heroLead:
      'Eine Systemprogrammiersprache, Bytecode- und native Ausführungsumgebung, Standardbibliothek und Verifikations-Toolchain als eine kohärente Plattform.',
    heroDescBefore:
      'Starten Sie mit Records, Summentypen und erschöpfendem Pattern Matching. Ergänzen Sie explizite ',
    heroDescAfter:
      '-Kontexte, dreistufige CBGR-Speichersicherheit, Verfeinerungsverträge und maschinengeprüfte Beweise genau dort, wo Ihr System sie verlangt.',
    ctaStart: 'Loslegen',
    ctaStudio: 'Verum Studio entdecken',
    ctaTour: 'Sprachtour',
    diagramMeta: 'KOMPILIERUNGS- & VERIFIKATIONSTOPOLOGIE',
    diagramTitle: 'Eine Quelle für Ausführung und Beweis',
    node1Tag: '01 · FRONTEND',
    node1Title: 'Quellcode (.vr)',
    node1Desc: 'Typen, Verfeinerungen, Kontexte, @arch_module',
    node2Tag: '02 · ZWISCHENREPRÄSENTATION',
    node2Title: 'VBC-Bytecode & Beweisverpflichtungen',
    node2Desc: 'Einheitliche Register-IR + CBGR-Escape-Analyse + VC-Generierung',
    tier0Tag: 'STUFE 0',
    tier0Title: 'Interpreter',
    tier0Desc: 'Skripte & schneller Zyklus',
    tier1Tag: 'STUFE 1',
    tier1Title: 'LLVM AOT',
    tier1Desc: 'Nativ ohne libc',
    proofsTag: 'BEWEISE',
    proofsTitle: 'Formaler Verifizierer + Kernel',
    proofsDesc: 'verum-native/1',
    tool1Tag: 'WERKBANK',
    tool1Title: 'Verum Studio',
    tool1Desc: 'LSP, Lint, Beweis-Replay & Quittungen',
    tool2Tag: 'BIBLIOTHEKEN',
    tool2Title: 'Core-Standardbibliothek',
    tool2Desc: '53 Verum-Module auf VBC-Intrinsics',
    shortcutsAria: 'Dokumentations-Schnellzugriffe',
    shortcuts: [
      ['01 · Start', 'Installation & erstes Programm', '/docs/getting-started/first-hour'],
      ['02 · Sprache', 'Typen, CBGR & Kontexte', '/docs/language/overview'],
      ['03 · Studio', 'Workspace & Beweise prüfen', '/studio'],
      ['04 · Referenz', 'EBNF-Grammatik & CLI', '/docs/reference/grammar-ebnf'],
    ],
    layersEyebrow: '01 // PLATTFORMSCHICHTEN',
    layersTitle: 'Sechs verbundene Schichten, explizite Verträge',
    layersLead:
      'Jede Schicht dokumentiert ihren Umfang, ihre Ausführungssemantik und aktuelle Implementierungsgrenzen—ohne versteckte Laufzeitmagie.',
    layers: [
      [
        '01',
        'Sprache & Typen',
        'Semantischer Kern',
        'Records (type ... is), Summentypen, Protokolle (implement), erschöpfendes Matching und semantische Standardtypen (List, Text, Map, Maybe, Result).',
        '/docs/language/overview',
      ],
      [
        '02',
        'CBGR-Speicher',
        'Dreistufige Sicherheit',
        'Capability-basierte Generationenreferenzen (&T), vom Compiler bewiesene Zero-Cost-Borrows (&checked T) und explizite Unsafe-Grenzen (&unsafe T).',
        '/docs/language/memory-model',
      ],
      [
        '03',
        'Kontextsystem',
        'Explizite DI',
        'Deklarieren Sie Laufzeitabhängigkeiten über context, provide und using [...] strikt getrennt von statischen Berechnungseigenschaften.',
        '/docs/language/context-system',
      ],
      [
        '04',
        'Verifikation & ATS-V',
        'Graduelle Beweise',
        'Verfeinerungsprädikate, requires/ensures-Verträge, Strategie-Routing, dualer nativer Beweiskernel (verum-native/1) und Architekturtypen.',
        '/docs/category/verification',
      ],
      [
        '05',
        'VBC & LLVM AOT',
        'Einheitliche Pipeline',
        'Eine Verum-Bytecode-Repräsentation speist den Stufe-0-Interpreter und das native Stufe-1-LLVM-Backend ohne libc samt differenzieller Paritätsprüfung.',
        '/docs/architecture/compilation-pipeline',
      ],
      [
        '06',
        'Verum Studio',
        'Lokale Werkbank',
        'Browserbasierte grafische Umgebung für Verum-Quellcode, Live-LSP-Diagnosen, Projekt-Lint, quellgebundenes Beweis-Replay und geprüfte Agenten-Workflows.',
        '/studio',
      ],
    ],
    surfaceEyebrow: '02 // SPRACHOBERFLÄCHE',
    surfaceTitle: 'Invarianten einmal formulieren, über alle Stufen prüfen und ausführen',
    surfaceDesc1: 'Verfeinerungen schränken Werte ein, ',
    surfaceDesc2: ' macht Abhängigkeiten explizit, ',
    surfaceDesc3: ' eliminiert Laufzeitprüfungen bei bewiesener Sicherheit, und ',
    surfaceDesc4: ' koppeln Verhalten direkt an die Verifikation.',
    sourceLabel: 'VERUM-QUELLE // src/ledger.vr',
    cliLabel: 'TOOLCHAIN // CLI-WORKFLOW',
    surfaceNote1: 'Die Syntax folgt ',
    surfaceNoteGrammar: 'grammar/verum.ebnf',
    surfaceNote2: '. Prüfen Sie ',
    surfaceNoteTiers: 'Ausführungsstufen',
    surfaceNote3: ' und ',
    surfaceNoteLimits: 'aktuelle Implementierungsgrenzen',
    surfaceNote4: ' vor der Auswahl eines Ziels.',
    studioEyebrow: '03 // VERUM STUDIO',
    studioTitle: 'Quellcode, Diagnosen und Beweisnachweise in einer Werkbank',
    studioLead:
      'Starten Sie Verum Studio lokal im Browser. Inspizieren Sie LSP-Diagnosen, Workspace-Lint, quellgebundenes Beweis-Replay, ATS-V-Architekturdeklarationen und geprüfte Agentensitzungen im Dunkel- und Hell-Design.',
    studioCta: 'Vollständige Studio-Übersicht',
    specEyebrow: '04 // ARCHITEKTURGARANTIEN',
    specTitle: 'Speicher-, Ausführungs- und ABI-Verträge inspizieren',
    specLead:
      'Wechseln Sie die Ansichten, um zu sehen, wie Referenzen, VBC-Lowering, native Zero-libc-Ziele und Kontextinjektion sauber zusammenspielen.',
    tracksEyebrow: '05 // ENGINEERING-PFADE',
    tracksTitle: 'Wählen Sie Ihren Einstieg in den Korpus',
    tracks: [
      [
        'PRAXIS',
        'Geführten Tutorials folgen',
        'Erstellen Sie Schritt für Schritt CLI-Tools, HTTP/3-Dienste, Parser, verifizierte Datenstrukturen und asynchrone Pipelines.',
        '/docs/tutorials',
      ],
      [
        'ARCHITEKTUR',
        'Architektur als Typen (ATS-V)',
        'Drücken Sie Capability-Flächen, Grenzinvarianten und Nachweisreife direkt in Moduldeklarationen aus.',
        '/docs/architecture-types',
      ],
      [
        'FORSCHUNG & ESSAYS',
        'Engineering-Beiträge lesen',
        'Tiefgehende Analysen zu prüfbarer Absicht, Architekturverträgen und verifizierbarer agentengestützter Entwicklung.',
        '/blog',
      ],
    ],
    lumenTag: 'BASIEREND AUF LUMEN & PRISM',
    lumenText:
      'Statisches HTML, lokale Pagefind-Suche, Build-Time-Shiki-Highlighting für Verum, strikte Link-/Ankerprüfung und maschinenlesbare Markdown-Spiegel.',
    lumenLink: 'Agenten-Index (/llms.txt) ↗',
  },
  ja: {
    metaLeft: 'VERUM 言語プラットフォーム // システム · 検証 · ツールチェーン',
    metaRight: 'VBC ファースト · ZERO-LIBC AOT · デュアルネイティブカーネル',
    badges: ['3 層 CBGR', '篩型と検証', '明示的 using [...]', 'Verum Studio'],
    h1Line1: 'システムを構築する。',
    h1Lead: '意図を',
    h1Em: '検証可能に。',
    heroLead:
      'システムプログラミング言語、バイトコードおよびネイティブ実行エンジン、標準ライブラリ、検証ツールチェーンを一貫した単一プラットフォームとして設計。',
    heroDescBefore:
      'レコード、直和型、網羅的なパターンマッチから始め、システムの要求に応じて明示的な ',
    heroDescAfter:
      ' コンテキスト、3 層 CBGR メモリ安全性、篩型契約、機械検証済み証明を段階的に導入できます。',
    ctaStart: 'はじめる',
    ctaStudio: 'Verum Studio を見る',
    ctaTour: '言語ツアー',
    diagramMeta: 'コンパイルおよび検証トポロジ',
    diagramTitle: '単一のソースから実行と証明へ',
    node1Tag: '01 · フロントエンド',
    node1Title: 'ソースコード (.vr)',
    node1Desc: '型・篩型・コンテキスト・@arch_module',
    node2Tag: '02 · 中間表現',
    node2Title: 'VBC バイトコードと証明義務',
    node2Desc: '統一レジスタ IR + CBGR エスケープ解析 + VC 生成',
    tier0Tag: 'TIER 0',
    tier0Title: 'インタプリタ',
    tier0Desc: 'スクリプトと高速反復',
    tier1Tag: 'TIER 1',
    tier1Title: 'LLVM AOT',
    tier1Desc: 'Zero-libc ネイティブ',
    proofsTag: '証明',
    proofsTitle: '形式検証器 + カーネル',
    proofsDesc: 'verum-native/1',
    tool1Tag: 'ワークベンチ',
    tool1Title: 'Verum Studio',
    tool1Desc: 'LSP・リント・証明リプレイ・実行レシート',
    tool2Tag: 'ライブラリ',
    tool2Title: '標準ライブラリ',
    tool2Desc: 'VBC 組み込み上の 53 Verum モジュール',
    shortcutsAria: 'ドキュメントショートカット',
    shortcuts: [
      ['01 · 導入', 'インストールと最初のプログラム', '/docs/getting-started/first-hour'],
      ['02 · 言語', '型・CBGR・コンテキスト', '/docs/language/overview'],
      ['03 · Studio', 'ワークスペースと証明の検査', '/studio'],
      ['04 · リファレンス', 'EBNF 文法と CLI', '/docs/reference/grammar-ebnf'],
    ],
    layersEyebrow: '01 // プラットフォーム層',
    layersTitle: '6 つの連携レイヤーと明示的な契約',
    layersLead:
      '各レイヤーが責務範囲、実行セマンティクス、現在の実装境界を公開します。暗黙のランタイム魔法はありません。',
    layers: [
      [
        '01',
        '言語と型',
        'セマンティックコア',
        'レコード (type ... is)、直和型、プロトコル (implement)、網羅的マッチ、意味論的標準型 (List, Text, Map, Maybe, Result)。',
        '/docs/language/overview',
      ],
      [
        '02',
        'CBGR メモリ',
        '3 層メモリ安全性',
        'ケイパビリティ付き世代参照 (&T)、コンパイラ証明済みゼロコスト借用 (&checked T)、明示的な安全境界 (&unsafe T)。',
        '/docs/language/memory-model',
      ],
      [
        '03',
        'コンテキストシステム',
        '明示的 DI',
        'context・provide・using [...] により、コンパイル時の計算特性とは独立して実行時依存を宣言します。',
        '/docs/language/context-system',
      ],
      [
        '04',
        '検証と ATS-V',
        '段階的証明',
        '篩述語、requires/ensures 契約、戦略ルーティング、デュアルネイティブ証明カーネル (verum-native/1)、アーキテクチャ型。',
        '/docs/category/verification',
      ],
      [
        '05',
        'VBC と LLVM AOT',
        '統一パイプライン',
        '単一の Verum Bytecode 表現が Tier 0 インタプリタと Tier 1 zero-libc ネイティブ LLVM バックエンドを駆動し、差分パリティ検査で整合を保証。',
        '/docs/architecture/compilation-pipeline',
      ],
      [
        '06',
        'Verum Studio',
        'ローカルワークベンチ',
        'Verum 編集、リアルタイム LSP 診断、プロジェクトリント、ソース結合証明リプレイ、レビュー付きエージェント協業をブラウザ上で統合。',
        '/studio',
      ],
    ],
    surfaceEyebrow: '02 // 言語サーフェス',
    surfaceTitle: '不変条件を一度記述し、全ティアで検証・実行',
    surfaceDesc1: '篩型が値を制約し、',
    surfaceDesc2: ' が依存関係を明示し、',
    surfaceDesc3: ' が安全性証明済みの実行時検査を除去し、',
    surfaceDesc4: ' が振る舞いを検証に直結させます。',
    sourceLabel: 'VERUM ソース // src/ledger.vr',
    cliLabel: 'ツールチェーン // CLI ワークフロー',
    surfaceNote1: '構文は ',
    surfaceNoteGrammar: 'grammar/verum.ebnf',
    surfaceNote2: ' に準拠しています。実行ターゲット選択前に ',
    surfaceNoteTiers: 'ランタイムティア',
    surfaceNote3: ' と ',
    surfaceNoteLimits: '現在の実装制限',
    surfaceNote4: ' を確認してください。',
    studioEyebrow: '03 // VERUM STUDIO',
    studioTitle: 'ソース・診断・証明エビデンスを 1 つのワークベンチに',
    studioLead:
      'Verum Studio をローカルブラウザで起動。LSP 診断、ワークスペースリント、ソース結合証明リプレイ、ATS-V アーキテクチャ宣言、レビュー付きエージェントセッションをダーク／ライト両テーマで検査できます。',
    studioCta: 'Studio の全容を見る',
    specEyebrow: '04 // アーキテクチャ保証',
    specTitle: 'メモリ・実行・ABI 契約を確認する',
    specLead:
      'タブを切り替えて、参照モデル、VBC ローワリング、zero-libc ネイティブターゲット、コンテキスト注入の分離設計を確認できます。',
    tracksEyebrow: '05 // エンジニアリングトラック',
    tracksTitle: '目的に応じた学習ルートを選択',
    tracks: [
      [
        '実践',
        'ガイド付きチュートリアル',
        'CLI ツール、HTTP/3 サービス、パーサ、検証済みデータ構造、非同期パイプラインを段階的に構築します。',
        '/docs/tutorials',
      ],
      [
        'アーキテクチャ',
        '型としてのアーキテクチャ (ATS-V)',
        'ケイパビリティ境界、不変条件、検証成熟度をモジュール宣言の中に直接記述します。',
        '/docs/architecture-types',
      ],
      [
        '研究と論考',
        'エンジニアリングノートを読む',
        '検証可能な意図、アーキテクチャ契約、検証可能なエージェント支援開発についての詳細な論考。',
        '/blog',
      ],
    ],
    lumenTag: 'LUMEN & PRISM 基盤',
    lumenText:
      '静的 HTML、Pagefind ローカル検索、ビルド時 Shiki Verum 構文強調、厳密なリンク／アンカー検査、機械可読 Markdown ミラー。',
    lumenLink: 'エージェント用インデックス (/llms.txt) ↗',
  },
  zh: {
    metaLeft: 'VERUM 语言平台 // 系统编程 · 形式化验证 · 工具链',
    metaRight: 'VBC 优先 · ZERO-LIBC AOT · 双原生证明内核',
    badges: ['三层 CBGR', '精化类型与验证', '显式 using [...]', 'Verum Studio'],
    h1Line1: '构建可靠系统，',
    h1Lead: '让程序意图',
    h1Em: '可验证。',
    heroLead:
      '将系统编程语言、字节码与原生执行引擎、标准库及形式化验证工具链作为一个有机整体设计的统一平台。',
    heroDescBefore:
      '从记录类型、和类型与穷尽模式匹配起步；随系统复杂度提升，按需引入显式 ',
    heroDescAfter:
      ' 上下文、三层 CBGR 内存安全、精化契约以及机器可检查的证明。',
    ctaStart: '快速开始',
    ctaStudio: '探索 Verum Studio',
    ctaTour: '语言导览',
    diagramMeta: '编译与验证拓扑',
    diagramTitle: '同一源码，贯通执行与证明',
    node1Tag: '01 · 前端',
    node1Title: '源码 (.vr)',
    node1Desc: '类型、精化约束、上下文、@arch_module',
    node2Tag: '02 · 中间表示',
    node2Title: 'VBC 字节码与证明义务',
    node2Desc: '统一寄存器 IR + CBGR 逃逸分析 + VC 生成',
    tier0Tag: 'TIER 0',
    tier0Title: '解释器',
    tier0Desc: '脚本与快速迭代',
    tier1Tag: 'TIER 1',
    tier1Title: 'LLVM AOT',
    tier1Desc: '无 libc 原生编译',
    proofsTag: '证明',
    proofsTitle: '形式验证器 + 内核',
    proofsDesc: 'verum-native/1',
    tool1Tag: '工作台',
    tool1Title: 'Verum Studio',
    tool1Desc: 'LSP、静态检查、证明回放与回执',
    tool2Tag: '标准库',
    tool2Title: '核心标准库',
    tool2Desc: '基于 VBC 内建指令的 53 个 Verum 模块',
    shortcutsAria: '文档快捷入口',
    shortcuts: [
      ['01 · 入门', '安装与首个程序', '/docs/getting-started/first-hour'],
      ['02 · 语言', '类型、CBGR 与上下文', '/docs/language/overview'],
      ['03 · Studio', '检查工作区与证明', '/studio'],
      ['04 · 参考', 'EBNF 语法与 CLI', '/docs/reference/grammar-ebnf'],
    ],
    layersEyebrow: '01 // 平台分层',
    layersTitle: '六个互联层级，边界契约明确',
    layersLead:
      '每一层都清晰公开职责范围、执行语义与当前实现边界——没有隐式运行时魔法。',
    layers: [
      [
        '01',
        '语言与类型',
        '语义核心',
        '记录类型 (type ... is)、和类型、协议 (implement)、穷尽模式匹配以及语义化标准类型 (List, Text, Map, Maybe, Result)。',
        '/docs/language/overview',
      ],
      [
        '02',
        'CBGR 内存模型',
        '三层安全保障',
        '基于能力与代际的引用 (&T)、编译器静态证明的零开销借用 (&checked T)，以及显式不安全边界 (&unsafe T)。',
        '/docs/language/memory-model',
      ],
      [
        '03',
        '上下文系统',
        '显式依赖注入',
        '通过 context、provide 与 using [...] 声明运行时依赖，与编译期计算属性严格分离。',
        '/docs/language/context-system',
      ],
      [
        '04',
        '验证与 ATS-V',
        '渐进式证明',
        '精化谓词、requires/ensures 契约、策略路由、双原生证明内核 (verum-native/1) 与架构即类型声明。',
        '/docs/category/verification',
      ],
      [
        '05',
        'VBC 与 LLVM AOT',
        '统一编译流水线',
        '单一 Verum 字节码同时驱动 Tier 0 解释器与 Tier 1 无 libc 原生 LLVM 后端，并提供双层差分一致性检验。',
        '/docs/architecture/compilation-pipeline',
      ],
      [
        '06',
        'Verum Studio',
        '本地工作台',
        '基于浏览器的图形化工作环境，集成 Verum 编辑、实时 LSP 诊断、项目 Lint、源码绑定证明回放与受审智能体协作。',
        '/studio',
      ],
    ],
    surfaceEyebrow: '02 // 语言表达面',
    surfaceTitle: '一次声明不变量，跨执行层验证并运行',
    surfaceDesc1: '精化类型约束取值范围，',
    surfaceDesc2: ' 显式列出依赖，',
    surfaceDesc3: ' 在安全性已证明处消除运行时借用检查，',
    surfaceDesc4: ' 直接将行为与形式化验证绑定。',
    sourceLabel: 'VERUM 源码 // src/ledger.vr',
    cliLabel: '工具链 // CLI 工作流',
    surfaceNote1: '语法严格遵循 ',
    surfaceNoteGrammar: 'grammar/verum.ebnf',
    surfaceNote2: '。选择执行目标前请参阅',
    surfaceNoteTiers: '运行时层级',
    surfaceNote3: '与',
    surfaceNoteLimits: '当前实现边界',
    surfaceNote4: '。',
    studioEyebrow: '03 // VERUM STUDIO',
    studioTitle: '源码、诊断与证明证据汇聚于同一工作台',
    studioLead:
      '在本地浏览器中运行 Verum Studio。同时支持深色与浅色主题，直观审查 LSP 诊断、工作区 Lint、源码绑定证明回放、ATS-V 架构声明与受审智能体会话。',
    studioCta: '查看 Studio 完整介绍',
    specEyebrow: '04 // 架构保证',
    specTitle: '审查内存、执行与系统 ABI 契约',
    specLead:
      '切换视图了解引用层级、VBC 降级、无 libc 原生目标与上下文注入如何在互不混淆的前提下协同工作。',
    tracksEyebrow: '05 // 工程路线',
    tracksTitle: '选择你的文档探索路线',
    tracks: [
      [
        '实战教程',
        '跟随分步实践指南',
        '循序渐进构建 CLI 工具、HTTP/3 服务、解析器、已验证数据结构与异步流水线。',
        '/docs/tutorials',
      ],
      [
        '架构设计',
        '架构即类型 (ATS-V)',
        '在模块声明中直接表达能力边界、架构不变量与证据成熟度等级。',
        '/docs/architecture-types',
      ],
      [
        '研究与随笔',
        '阅读工程深度文章',
        '深入探讨可验证程序意图、架构契约与可审计的智能体辅助软件工程。',
        '/blog',
      ],
    ],
    lumenTag: '基于 LUMEN 与 PRISM 构建',
    lumenText:
      '静态 HTML、本地 Pagefind 全文搜索、构建期 Shiki Verum 语法高亮、严格链接与锚点校验以及机器可读 Markdown 镜像。',
    lumenLink: '智能体索引 (/llms.txt) ↗',
  },
};

export const EXTRA_CLI_EXAMPLES: Record<Exclude<SiteLocale, 'en' | 'ru'>, string> = {
  uk: `# Перевірка типів та інспекція діагностик
verum check src/ledger.vr

# Верифікація уточнень і контрактів функцій
verum verify src/ledger.vr

# Явний запуск на інтерпретаторі або нативному AOT
verum run --tier interpret src/main.vr
verum run --tier aot src/main.vr

# Перевірка паритету між обома рівнями виконання
verum diff-tiers src/main.vr

# Запуск Verum Studio для поточного робочого простору
verum-studio --workspace . --verum verum`,
  es: `# Comprobar tipos e inspeccionar diagnósticos
verum check src/ledger.vr

# Verificar refinamientos y contratos de funciones
verum verify src/ledger.vr

# Ejecutar explícitamente en intérprete o AOT nativo
verum run --tier interpret src/main.vr
verum run --tier aot src/main.vr

# Comprobar paridad entre ambos niveles de ejecución
verum diff-tiers src/main.vr

# Iniciar Verum Studio sobre el espacio de trabajo actual
verum-studio --workspace . --verum verum`,
  fr: `# Vérifier les types et inspecter les diagnostics
verum check src/ledger.vr

# Décharger les raffinements et contrats de fonctions
verum verify src/ledger.vr

# Exécuter explicitement sur l'interpréteur ou en AOT natif
verum run --tier interpret src/main.vr
verum run --tier aot src/main.vr

# Vérifier la parité entre les deux niveaux d'exécution
verum diff-tiers src/main.vr

# Lancer Verum Studio sur l'espace de travail courant
verum-studio --workspace . --verum verum`,
  de: `# Typprüfung ausführen und Diagnosen inspizieren
verum check src/ledger.vr

# Verfeinerungen und Funktionsverträge verifizieren
verum verify src/ledger.vr

# Explizit im Interpreter oder nativ per AOT ausführen
verum run --tier interpret src/main.vr
verum run --tier aot src/main.vr

# Parität zwischen beiden Ausführungsstufen prüfen
verum diff-tiers src/main.vr

# Verum Studio für den aktuellen Workspace starten
verum-studio --workspace . --verum verum`,
  ja: `# 型チェックと診断の確認
verum check src/ledger.vr

# 篩型と関数契約の検証
verum verify src/ledger.vr

# インタプリタまたはネイティブ AOT を明示して実行
verum run --tier interpret src/main.vr
verum run --tier aot src/main.vr

# 両実行ティア間のパリティを検証
verum diff-tiers src/main.vr

# 現在のワークスペースで Verum Studio を起動
verum-studio --workspace . --verum verum`,
  zh: `# 执行类型检查并查看诊断信息
verum check src/ledger.vr

# 验证精化约束与函数契约
verum verify src/ledger.vr

# 显式选择解释器或原生 AOT 层运行
verum run --tier interpret src/main.vr
verum run --tier aot src/main.vr

# 校验双执行层的差分一致性
verum diff-tiers src/main.vr

# 在当前工作区启动 Verum Studio
verum-studio --workspace . --verum verum`,
};
