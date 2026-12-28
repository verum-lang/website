import type { ArchitectureLocaleSpec } from './verum-architecture.tsx';
import type { SiteLocale } from './i18n.ts';

export const EXTRA_ARCHITECTURE_MATRICES: Record<Exclude<SiteLocale, 'en' | 'ru'>, ArchitectureLocaleSpec> = {
  uk: {
    eyebrow: 'АРХІТЕКТУРНА МАТРИЦЯ СПЕЦИФІКАЦІЙ · ПОТОЧНА МОДЕЛЬ РЕАЛІЗАЦІЇ',
    aria: 'Архітектурна матриця платформи Verum',
    tabsAria: 'Подання архітектури',
    tabs: [
      {
        id: 'references',
        label: 'Трирівневі посилання (CBGR)',
        summary:
          'Verum явно розділяє рівні безпеки посилань безпосередньо в синтаксисі типів. Аналіз втечі (escape analysis) підвищує безпечні посилання Рівня 0 до нульових витрат, зберігаючи межі небезпечного коду явними.',
        columns: ['Форма посилання', 'Механізм і розкладка пам’яті', 'Рівень безпеки'],
        rows: [
          {
            subject: '&T / &mut T',
            detail: 'Поколіннєве посилання за замовчуванням із повноваженнями (ThinRef 16 Б, FatRef 32 Б)',
            mechanism: 'Перевірка покоління та епохи під час виконання при розіменуванні',
            badge: 'Рівень 0 · CBGR',
            tone: 'info',
          },
          {
            subject: '&checked T / &checked mut T',
            detail: 'Доведене компілятором запозичення, що не втікає',
            mechanism: 'Аналіз втечі та володіння повністю усуває перевірки під час виконання',
            badge: 'Рівень 1 · 0 нс',
            tone: 'success',
          },
          {
            subject: '&unsafe T / &unsafe mut T',
            detail: 'Сире граничне посилання для FFI, алокаторів і низькорівневих інтринсиків',
            mechanism: 'Ручне доведення безпеки поза автоматичними перевірками CBGR',
            badge: 'Рівень 2 · Вручну',
            tone: 'warning',
          },
        ],
      },
      {
        id: 'execution',
        label: 'Виконання VBC і верифікація',
        summary:
          'Єдиний парсер, тайпчекер і зниження у Verum Bytecode (VBC) живлять обидва рівні виконання та конвеєр верифікації, включно з диференційною перевіркою паритету.',
        columns: ['Шлях', 'Відповідальність і межа доказів', 'Етап'],
        rows: [
          {
            subject: 'Рівень 0 · Інтерпретатор VBC',
            detail: 'Пряме виконання байткоду через verum run --tier interpret',
            mechanism: 'Швидкий цикл розробки, режим скриптів, діагностика рантайму й захоплення CBGR',
            badge: 'Інтерпретатор',
            tone: 'info',
          },
          {
            subject: 'Рівень 1 · LLVM AOT',
            detail: 'Нативна компіляція через verum build / verum run --tier aot',
            mechanism: 'Зниження VBC напряму в LLVM IR; інваріант без libc (окрім системного ABI macOS)',
            badge: 'Нативний AOT',
            tone: 'success',
          },
          {
            subject: 'Формальний верифікатор і ядро доведень',
            detail: 'Типи-уточнення, контракти requires/ensures, тактики, ядро verum-native/1',
            mechanism: 'Подвійна перевірка (підстановка + NbE) і розвантаження зобов’язань у розв’язувачах',
            badge: 'Верифікація',
            tone: 'warning',
          },
          {
            subject: 'verum diff-tiers',
            detail: 'Диференційний контроль паритету між інтерпретатором і AOT',
            mechanism: 'Запускає обидва рівні й завершується з кодом 3 за будь-якої розбіжності',
            badge: 'Контроль паритету',
            tone: 'default',
          },
        ],
      },
      {
        id: 'abi',
        label: 'Цільові платформи AOT без libc',
        summary:
          'Згенеровані AOT-бінарники знижують примітиви стандартної бібліотеки через VBC-інтринсики напряму в цільовий ABI ОС — без самописних прошарків C/C++ і без прилінкованої libc.',
        columns: ['Цільова платформа', 'Контракт межі ОС', 'Залежність'],
        rows: [
          {
            subject: 'Linux (x86_64 / aarch64)',
            detail: 'Прямий інтерфейс ядра через інструкції syscall / svc #0',
            mechanism: 'Відсутність glibc, musl і стартового рантайму C в AOT-артефактах',
            badge: 'Прямі syscall',
            tone: 'success',
          },
          {
            subject: 'macOS (Darwin)',
            detail: 'Задокументована межа системного ABI через libSystem.B.dylib',
            mechanism: 'Єдиний задокументований виняток ABI ОС; жодних власних C/C++-прокладок',
            badge: 'Системний ABI',
            tone: 'info',
          },
          {
            subject: 'Windows',
            detail: 'Лише kernel32.dll і ntdll.dll',
            mechanism: 'Без залежностей від MSVC CRT та UCRT',
            badge: 'Win32 / NT API',
            tone: 'info',
          },
          {
            subject: 'FreeBSD та вбудовані системи',
            detail: 'Прямі системні виклики на FreeBSD; bare-metal без залежностей ОС для embedded',
            mechanism: 'Вибір платформи читає module.get_triple(), ніколи cfg хоста',
            badge: 'Bare-metal / Прямий',
            tone: 'default',
          },
        ],
      },
      {
        id: 'contexts',
        label: 'Контексти проти властивостей',
        summary:
          'Verum суворо відокремлює контексти впровадження залежностей часу виконання від обчислювальних властивостей часу компіляції — без алгебраїчних ефектів.',
        columns: ['Механізм', 'Семантика і синтаксис', 'Фаза'],
        rows: [
          {
            subject: 'Система контекстів (DI)',
            detail: 'context, provide, using [Database, Logger]',
            mechanism: 'Явне впровадження залежностей (~5–30 нс) без прихованого глобального стану',
            badge: 'Рантайм · DI',
            tone: 'info',
          },
          {
            subject: 'Обчислювальні властивості',
            detail: 'Pure, IO, Async, Fallible, Mutates',
            mechanism: 'Статичне виведення побічних ефектів під час компіляції з нульовими витратами',
            badge: 'Компіляція · 0 нс',
            tone: 'success',
          },
          {
            subject: 'Архітектура як типи (ATS-V)',
            detail: '@arch_module, поверхні повноважень, граничні інваріанти',
            mechanism: 'Перевірні структурні декларації, доступні в компіляторі та Verum Studio',
            badge: 'Контракт модуля',
            tone: 'warning',
          },
        ],
      },
    ],
  },
  es: {
    eyebrow: 'MATRIZ DE ESPECIFICACIÓN ARQUITECTÓNICA · MODELO DE IMPLEMENTACIÓN ACTUAL',
    aria: 'Matriz de especificación de la plataforma Verum',
    tabsAria: 'Vistas de arquitectura',
    tabs: [
      {
        id: 'references',
        label: 'Referencias en tres niveles (CBGR)',
        summary:
          'Verum separa explícitamente los niveles de seguridad de referencias en la sintaxis de tipos. El análisis de escape promueve referencias seguras de Nivel 0 a coste cero manteniendo explícitas las fronteras inseguras.',
        columns: ['Forma de referencia', 'Mecanismo y disposición', 'Nivel de seguridad'],
        rows: [
          {
            subject: '&T / &mut T',
            detail: 'Referencia generacional basada en capacidades por defecto (ThinRef 16 B, FatRef 32 B)',
            mechanism: 'Comprobación de generación y época en tiempo de ejecución al desreferenciar',
            badge: 'Nivel 0 · CBGR',
            tone: 'info',
          },
          {
            subject: '&checked T / &checked mut T',
            detail: 'Préstamo sin escape demostrado por el compilador',
            mechanism: 'El análisis de escape y propiedad elimina las comprobaciones en tiempo de ejecución',
            badge: 'Nivel 1 · 0 ns',
            tone: 'success',
          },
          {
            subject: '&unsafe T / &unsafe mut T',
            detail: 'Referencia de frontera sin procesar para FFI, asignadores e intrínsecos de bajo nivel',
            mechanism: 'Prueba manual de seguridad fuera de las comprobaciones automáticas de CBGR',
            badge: 'Nivel 2 · Manual',
            tone: 'warning',
          },
        ],
      },
      {
        id: 'execution',
        label: 'Ejecución VBC y verificación',
        summary:
          'Un único analizador, comprobador de tipos y descenso a Verum Bytecode (VBC) alimenta ambos niveles de ejecución y el pipeline de verificación, con control diferencial entre niveles.',
        columns: ['Ruta', 'Responsabilidad y límite de evidencia', 'Fase'],
        rows: [
          {
            subject: 'Nivel 0 · Intérprete VBC',
            detail: 'Ejecución directa de bytecode mediante verum run --tier interpret',
            mechanism: 'Ciclo rápido de desarrollo, scripts, diagnósticos en tiempo de ejecución y captura CBGR',
            badge: 'Intérprete',
            tone: 'info',
          },
          {
            subject: 'Nivel 1 · LLVM AOT',
            detail: 'Compilación nativa mediante verum build / verum run --tier aot',
            mechanism: 'Descenso directo de VBC a LLVM IR; invariante sin libc (salvo el ABI del sistema en macOS)',
            badge: 'AOT nativo',
            tone: 'success',
          },
          {
            subject: 'Verificador formal y núcleo de pruebas',
            detail: 'Tipos de refinamiento, contratos requires/ensures, tácticas, núcleo verum-native/1',
            mechanism: 'Comprobación dual (sustitución + NbE) y descarga de obligaciones mediante solvers',
            badge: 'Verificación',
            tone: 'warning',
          },
          {
            subject: 'verum diff-tiers',
            detail: 'Verificación diferencial de paridad entre intérprete y AOT',
            mechanism: 'Ejecuta ambos niveles y sale con código 3 ante cualquier divergencia',
            badge: 'Control de paridad',
            tone: 'default',
          },
        ],
      },
      {
        id: 'abi',
        label: 'Objetivos AOT sin libc',
        summary:
          'Los binarios AOT generados descienden las primitivas de la biblioteca estándar mediante intrínsecos VBC directamente al ABI del sistema operativo—sin capas intermedias en C/C++ ni libc enlazada.',
        columns: ['Plataforma objetivo', 'Contrato de frontera del SO', 'Dependencia'],
        rows: [
          {
            subject: 'Linux (x86_64 / aarch64)',
            detail: 'Interfaz directa con el kernel mediante instrucciones syscall / svc #0',
            mechanism: 'Sin glibc, musl ni runtime de inicio C en artefactos AOT',
            badge: 'Syscalls directas',
            tone: 'success',
          },
          {
            subject: 'macOS (Darwin)',
            detail: 'Frontera documentada del ABI del sistema a través de libSystem.B.dylib',
            mechanism: 'Única excepción documentada de ABI del SO; sin capas C/C++ propias',
            badge: 'ABI del sistema',
            tone: 'info',
          },
          {
            subject: 'Windows',
            detail: 'Solo kernel32.dll y ntdll.dll',
            mechanism: 'Sin MSVC CRT ni dependencias UCRT',
            badge: 'API Win32 / NT',
            tone: 'info',
          },
          {
            subject: 'FreeBSD y embebidos',
            detail: 'Syscalls directas en FreeBSD; bare-metal sin dependencias del SO en embebidos',
            mechanism: 'La selección por plataforma lee module.get_triple(), nunca cfg del host',
            badge: 'Bare-metal / Directo',
            tone: 'default',
          },
        ],
      },
      {
        id: 'contexts',
        label: 'Contextos vs propiedades',
        summary:
          'Verum mantiene estrictamente separados los contextos de inyección de dependencias en tiempo de ejecución de las propiedades computacionales de compilación—sin efectos algebraicos.',
        columns: ['Mecanismo', 'Semántica y sintaxis', 'Fase'],
        rows: [
          {
            subject: 'Sistema de contextos (DI)',
            detail: 'context, provide, using [Database, Logger]',
            mechanism: 'Inyección explícita de dependencias con sobrecarga de ~5–30 ns y sin estado global oculto',
            badge: 'Ejecución · DI',
            tone: 'info',
          },
          {
            subject: 'Propiedades computacionales',
            detail: 'Pure, IO, Async, Fallible, Mutates',
            mechanism: 'Seguimiento estático de efectos secundarios inferido en compilación sin coste en ejecución',
            badge: 'Compilación · 0 ns',
            tone: 'success',
          },
          {
            subject: 'Arquitectura como tipos (ATS-V)',
            detail: '@arch_module, superficies de capacidades, invariantes de frontera',
            mechanism: 'Declaraciones estructurales verificables e inspeccionables en compilación y Verum Studio',
            badge: 'Contrato de módulo',
            tone: 'warning',
          },
        ],
      },
    ],
  },
  fr: {
    eyebrow: 'MATRICE DE SPÉCIFICATION ARCHITECTURALE · MODÈLE D’IMPLÉMENTATION ACTUEL',
    aria: 'Matrice de spécification de la plateforme Verum',
    tabsAria: 'Vues architecturales',
    tabs: [
      {
        id: 'references',
        label: 'Références à trois niveaux (CBGR)',
        summary:
          'Verum sépare explicitement les niveaux de sûreté des références dans la syntaxe des types. L’analyse d’échappement promeut les références sûres de Niveau 0 à coût nul tout en gardant les frontières non sûres explicites.',
        columns: ['Forme de référence', 'Mécanisme et disposition', 'Niveau de sûreté'],
        rows: [
          {
            subject: '&T / &mut T',
            detail: 'Référence générationnelle à capacités par défaut (ThinRef 16 o, FatRef 32 o)',
            mechanism: 'Contrôle de génération et d’époque à l’exécution lors du déréférencement',
            badge: 'Niveau 0 · CBGR',
            tone: 'info',
          },
          {
            subject: '&checked T / &checked mut T',
            detail: 'Emprunt non échappé prouvé par le compilateur',
            mechanism: 'L’analyse d’échappement et de propriété supprime les contrôles à l’exécution',
            badge: 'Niveau 1 · 0 ns',
            tone: 'success',
          },
          {
            subject: '&unsafe T / &unsafe mut T',
            detail: 'Référence frontière brute pour FFI, allocateurs et intrinsèques bas niveau',
            mechanism: 'Preuve manuelle de sûreté hors contrôles automatiques CBGR',
            badge: 'Niveau 2 · Manuel',
            tone: 'warning',
          },
        ],
      },
      {
        id: 'execution',
        label: 'Exécution VBC et vérification',
        summary:
          'Un unique analyseur, vérificateur de types et abaissement en Verum Bytecode (VBC) alimente les deux niveaux d’exécution et la chaîne de vérification, avec contrôle différentiel.',
        columns: ['Chemin', 'Responsabilité et frontière de preuve', 'Étape'],
        rows: [
          {
            subject: 'Niveau 0 · Interpréteur VBC',
            detail: 'Exécution directe du bytecode via verum run --tier interpret',
            mechanism: 'Boucle rapide, mode script, diagnostics d’exécution et capture CBGR',
            badge: 'Interpréteur',
            tone: 'info',
          },
          {
            subject: 'Niveau 1 · LLVM AOT',
            detail: 'Compilation native via verum build / verum run --tier aot',
            mechanism: 'Abaissement direct de VBC vers LLVM IR ; invariant sans libc (hors ABI système macOS)',
            badge: 'AOT natif',
            tone: 'success',
          },
          {
            subject: 'Vérificateur formel et noyau de preuve',
            detail: 'Types de raffinement, contrats requires/ensures, tactiques, noyau verum-native/1',
            mechanism: 'Double vérification (substitution + NbE) et décharge des obligations par solveurs',
            badge: 'Vérification',
            tone: 'warning',
          },
          {
            subject: 'verum diff-tiers',
            detail: 'Contrôle différentiel de parité entre interpréteur et AOT',
            mechanism: 'Exécute les deux niveaux et quitte avec le code 3 en cas de divergence',
            badge: 'Contrôle de parité',
            tone: 'default',
          },
        ],
      },
      {
        id: 'abi',
        label: 'Cibles AOT sans libc',
        summary:
          'Les binaires AOT générés abaissent les primitives standard via les intrinsèques VBC directement vers l’ABI du système d’exploitation—sans couche C/C++ intermédiaire ni libc liée.',
        columns: ['Plateforme cible', 'Contrat de frontière OS', 'Dépendance'],
        rows: [
          {
            subject: 'Linux (x86_64 / aarch64)',
            detail: 'Interface directe au noyau via les instructions syscall / svc #0',
            mechanism: 'Aucune dépendance glibc, musl ni runtime de démarrage C dans les artefacts AOT',
            badge: 'Syscalls directs',
            tone: 'success',
          },
          {
            subject: 'macOS (Darwin)',
            detail: 'Frontière d’ABI système documentée via libSystem.B.dylib',
            mechanism: 'Seule exception d’ABI OS documentée ; aucune couche C/C++ interne',
            badge: 'ABI système',
            tone: 'info',
          },
          {
            subject: 'Windows',
            detail: 'kernel32.dll et ntdll.dll uniquement',
            mechanism: 'Aucune dépendance MSVC CRT ni UCRT',
            badge: 'API Win32 / NT',
            tone: 'info',
          },
          {
            subject: 'FreeBSD et embarqué',
            detail: 'Syscalls directs sur FreeBSD ; bare-metal sans dépendance OS en embarqué',
            mechanism: 'Les choix par cible lisent module.get_triple(), jamais cfg de l’hôte',
            badge: 'Bare-metal / Direct',
            tone: 'default',
          },
        ],
      },
      {
        id: 'contexts',
        label: 'Contextes vs propriétés',
        summary:
          'Verum distingue strictement les contextes d’injection de dépendances à l’exécution des propriétés computationnelles à la compilation—sans effets algébriques.',
        columns: ['Mécanisme', 'Sémantique et syntaxe', 'Phase'],
        rows: [
          {
            subject: 'Système de contextes (DI)',
            detail: 'context, provide, using [Database, Logger]',
            mechanism: 'Injection explicite de dépendances (~5–30 ns) sans état global caché',
            badge: 'Exécution · DI',
            tone: 'info',
          },
          {
            subject: 'Propriétés computationnelles',
            detail: 'Pure, IO, Async, Fallible, Mutates',
            mechanism: 'Suivi statique des effets de bord inféré à la compilation sans coût d’exécution',
            badge: 'Compilation · 0 ns',
            tone: 'success',
          },
          {
            subject: 'Architecture comme types (ATS-V)',
            detail: '@arch_module, surfaces de capacités, invariants de frontière',
            mechanism: 'Déclarations structurelles vérifiables et inspectables dans le compilateur et Verum Studio',
            badge: 'Contrat de module',
            tone: 'warning',
          },
        ],
      },
    ],
  },
  de: {
    eyebrow: 'ARCHITEKTUR-SPEZIFIKATIONSMATRIX · AKTUELLES IMPLEMENTIERUNGSMODELL',
    aria: 'Spezifikationsmatrix der Verum-Plattform',
    tabsAria: 'Architekturansichten',
    tabs: [
      {
        id: 'references',
        label: 'Dreistufige Referenzen (CBGR)',
        summary:
          'Verum trennt Referenz-Sicherheitsstufen explizit in der Typsyntax. Escape-Analyse stuft geeignete Stufe-0-Referenzen auf Zero-Cost hoch und hält Unsafe-Grenzen explizit.',
        columns: ['Referenzform', 'Mechanismus & Speicherlayout', 'Sicherheitsstufe'],
        rows: [
          {
            subject: '&T / &mut T',
            detail: 'Standard-Generationenreferenz mit Capabilities (ThinRef 16 B, FatRef 32 B)',
            mechanism: 'Laufzeitprüfung von Generation und Epoche beim Dereferenzieren',
            badge: 'Stufe 0 · CBGR',
            tone: 'info',
          },
          {
            subject: '&checked T / &checked mut T',
            detail: 'Vom Compiler bewiesenes nicht-entkommendes Borrowing',
            mechanism: 'Escape- und Ownership-Analyse eliminiert Laufzeitprüfungen vollständig',
            badge: 'Stufe 1 · 0 ns',
            tone: 'success',
          },
          {
            subject: '&unsafe T / &unsafe mut T',
            detail: 'Rohe Grenzreferenz für FFI, Allokatoren und Low-Level-Intrinsics',
            mechanism: 'Manueller Sicherheitsnachweis außerhalb automatischer CBGR-Prüfungen',
            badge: 'Stufe 2 · Manuell',
            tone: 'warning',
          },
        ],
      },
      {
        id: 'execution',
        label: 'VBC-Ausführung & Verifikation',
        summary:
          'Ein gemeinsamer Parser, Typprüfer und VBC-Lowering-Pfad speist beide Ausführungsstufen und die Verifikationspipeline samt differenzieller Paritätskontrolle.',
        columns: ['Pfad', 'Verantwortung & Nachweisgrenze', 'Phase'],
        rows: [
          {
            subject: 'Stufe 0 · VBC-Interpreter',
            detail: 'Direkte Bytecode-Ausführung über verum run --tier interpret',
            mechanism: 'Schnelle Entwicklungsiteration, Skriptmodus, Laufzeitdiagnose und CBGR-Erfassung',
            badge: 'Interpreter',
            tone: 'info',
          },
          {
            subject: 'Stufe 1 · LLVM AOT',
            detail: 'Native Kompilierung via verum build / verum run --tier aot',
            mechanism: 'Direktes Lowering von VBC nach LLVM IR; Zero-libc-Invariante (außer macOS System-ABI)',
            badge: 'Natives AOT',
            tone: 'success',
          },
          {
            subject: 'Formaler Verifizierer & Beweiskernel',
            detail: 'Verfeinerungstypen, requires/ensures-Verträge, Taktiken, Kernel verum-native/1',
            mechanism: 'Duale Prüfung (Substitution + NbE) und Solver-Entladung von Beweisverpflichtungen',
            badge: 'Verifikation',
            tone: 'warning',
          },
          {
            subject: 'verum diff-tiers',
            detail: 'Differenzieller Paritätsabgleich zwischen Interpreter und AOT',
            mechanism: 'Führt beide Stufen aus und beendet bei Abweichung mit Exit-Code 3',
            badge: 'Paritätskontrolle',
            tone: 'default',
          },
        ],
      },
      {
        id: 'abi',
        label: 'Zero-libc-AOT-Ziele',
        summary:
          'Erzeugte AOT-Binaries senken Standardbibliotheks-Primitive über VBC-Intrinsics direkt auf die Ziel-OS-ABI ab—ohne eigene C/C++-Zwischenschicht und ohne verlinkte libc.',
        columns: ['Zielplattform', 'OS-Grenzvertrag', 'Abhängigkeit'],
        rows: [
          {
            subject: 'Linux (x86_64 / aarch64)',
            detail: 'Direkte Kernel-Schnittstelle via syscall / svc #0-Instruktionen',
            mechanism: 'Keine glibc-, musl- oder C-Startup-Abhängigkeiten in AOT-Artefakten',
            badge: 'Direkte Syscalls',
            tone: 'success',
          },
          {
            subject: 'macOS (Darwin)',
            detail: 'Dokumentierte System-ABI-Grenze über libSystem.B.dylib',
            mechanism: 'Einzige dokumentierte OS-ABI-Ausnahme; keine eigenen C/C++-Shims',
            badge: 'System-ABI',
            tone: 'info',
          },
          {
            subject: 'Windows',
            detail: 'Nur kernel32.dll und ntdll.dll',
            mechanism: 'Keine MSVC-CRT- oder UCRT-Abhängigkeiten',
            badge: 'Win32 / NT-API',
            tone: 'info',
          },
          {
            subject: 'FreeBSD & Embedded',
            detail: 'Direkte Syscalls unter FreeBSD; Bare-Metal ohne OS-Abhängigkeiten bei Embedded',
            mechanism: 'Zielentscheidungen lesen module.get_triple(), niemals Host-cfg',
            badge: 'Bare-Metal / Direkt',
            tone: 'default',
          },
        ],
      },
      {
        id: 'contexts',
        label: 'Kontexte vs. Eigenschaften',
        summary:
          'Verum trennt Laufzeit-Dependency-Injection-Kontexte strikt von statischen Berechnungseigenschaften—es gibt keine algebraischen Effekte.',
        columns: ['Mechanismus', 'Semantik & Syntax', 'Phase'],
        rows: [
          {
            subject: 'Kontextsystem (DI)',
            detail: 'context, provide, using [Database, Logger]',
            mechanism: 'Explizite Laufzeit-Abhängigkeitsinjektion (~5–30 ns) ohne versteckten globalen Zustand',
            badge: 'Laufzeit · DI',
            tone: 'info',
          },
          {
            subject: 'Berechnungseigenschaften',
            detail: 'Pure, IO, Async, Fallible, Mutates',
            mechanism: 'Statisch inferierte Seiteneffekt-Nachverfolgung ohne Laufzeitkosten',
            badge: 'Kompilierzeit · 0 ns',
            tone: 'success',
          },
          {
            subject: 'Architektur als Typen (ATS-V)',
            detail: '@arch_module, Capability-Flächen, Grenzinvarianten',
            mechanism: 'Prüfbare Strukturdeklarationen, inspizierbar im Compiler und in Verum Studio',
            badge: 'Modulvertrag',
            tone: 'warning',
          },
        ],
      },
    ],
  },
  ja: {
    eyebrow: 'アーキテクチャ仕様マトリクス · 現在の実装モデル',
    aria: 'Verum プラットフォーム仕様マトリクス',
    tabsAria: 'アーキテクチャビュー',
    tabs: [
      {
        id: 'references',
        label: '3 層参照モデル (CBGR)',
        summary:
          'Verum は型構文の中で参照の安全性ティアを明示的に分離します。エスケープ解析が安全な Tier 0 参照をゼロコストへ昇格し、unsafe 境界を明示的に維持します。',
        columns: ['参照形式', '機構とメモリレイアウト', '安全性ティア'],
        rows: [
          {
            subject: '&T / &mut T',
            detail: 'デフォルトのケイパビリティ付き世代参照 (ThinRef 16 B, FatRef 32 B)',
            mechanism: '参照外し時に世代とエポックを実行時チェック',
            badge: 'Tier 0 · CBGR',
            tone: 'info',
          },
          {
            subject: '&checked T / &checked mut T',
            detail: 'コンパイラが非エスケープを証明した借用',
            mechanism: 'エスケープ解析と所有権解析により実行時検査を完全に除去',
            badge: 'Tier 1 · 0 ns',
            tone: 'success',
          },
          {
            subject: '&unsafe T / &unsafe mut T',
            detail: 'FFI・アロケータ・低水準組み込み向けの生境界参照',
            mechanism: '自動 CBGR 検査外の手動安全性証明',
            badge: 'Tier 2 · 手動',
            tone: 'warning',
          },
        ],
      },
      {
        id: 'execution',
        label: 'VBC 実行と検証',
        summary:
          '単一のパーサ・型検査器・VBC ローワリングが両実行ティアと検証パイプラインを駆動し、差分パリティ検査で整合性を確認します。',
        columns: ['経路', '責務と証跡境界', 'フェーズ'],
        rows: [
          {
            subject: 'Tier 0 · VBC インタプリタ',
            detail: 'verum run --tier interpret による直接バイトコード実行',
            mechanism: '高速開発ループ、スクリプト実行、実行時診断、CBGR キャプチャ',
            badge: 'インタプリタ',
            tone: 'info',
          },
          {
            subject: 'Tier 1 · LLVM AOT',
            detail: 'verum build / verum run --tier aot によるネイティブコンパイル',
            mechanism: 'VBC を直接 LLVM IR へ変換。macOS システム ABI を除く zero-libc 不変条件',
            badge: 'ネイティブ AOT',
            tone: 'success',
          },
          {
            subject: '形式検証器と証明カーネル',
            detail: '篩型、requires/ensures 契約、タクティク、verum-native/1 カーネル',
            mechanism: '二重検証（代入 + NbE）とソルバへの証明義務放電',
            badge: '検証',
            tone: 'warning',
          },
          {
            subject: 'verum diff-tiers',
            detail: 'インタプリタと AOT の差分パリティ判定',
            mechanism: '両ティアを実行し、差異があれば終了コード 3 で失敗',
            badge: 'パリティゲート',
            tone: 'default',
          },
        ],
      },
      {
        id: 'abi',
        label: 'Zero-libc AOT ターゲット',
        summary:
          '生成される AOT バイナリは標準ライブラリプリミティブを VBC 組み込み経由で直接 OS ABI へ変換し、独自の C/C++ 中間層や libc へのリンクを排除します。',
        columns: ['対象プラットフォーム', 'OS 境界契約', '依存関係'],
        rows: [
          {
            subject: 'Linux (x86_64 / aarch64)',
            detail: 'syscall / svc #0 命令による直接カーネルインタフェース',
            mechanism: 'AOT 生成物に glibc・musl・C スタートアップランタイムを含まない',
            badge: '直接システムコール',
            tone: 'success',
          },
          {
            subject: 'macOS (Darwin)',
            detail: 'libSystem.B.dylib 経由の文書化されたシステム ABI 境界',
            mechanism: '唯一の文書化された OS ABI 例外。独自 C/C++ シムは禁止',
            badge: 'システム ABI',
            tone: 'info',
          },
          {
            subject: 'Windows',
            detail: 'kernel32.dll と ntdll.dll のみ',
            mechanism: 'MSVC CRT および UCRT 非依存',
            badge: 'Win32 / NT API',
            tone: 'info',
          },
          {
            subject: 'FreeBSD・組み込み',
            detail: 'FreeBSD は直接システムコール、組み込みは OS 非依存ベアメタル',
            mechanism: 'ターゲット分岐はホスト cfg ではなく module.get_triple() を参照',
            badge: 'ベアメタル / 直接',
            tone: 'default',
          },
        ],
      },
      {
        id: 'contexts',
        label: 'コンテキストと計算特性',
        summary:
          'Verum は実行時の依存注入コンテキストとコンパイル時の計算特性を厳密に分離します。代数的エフェクトは採用していません。',
        columns: ['機構', 'セマンティクスと構文', 'フェーズ'],
        rows: [
          {
            subject: 'コンテキストシステム (DI)',
            detail: 'context, provide, using [Database, Logger]',
            mechanism: '隠れたグローバル状態を持たない明示的実行時 DI（約 5–30 ns）',
            badge: '実行時 · DI',
            tone: 'info',
          },
          {
            subject: '計算特性',
            detail: 'Pure, IO, Async, Fallible, Mutates',
            mechanism: '実行時オーバーヘッドゼロでコンパイル時に推論される副作用追跡',
            badge: 'コンパイル時 · 0 ns',
            tone: 'success',
          },
          {
            subject: '型としてのアーキテクチャ (ATS-V)',
            detail: '@arch_module、ケイパビリティ面、境界不変条件',
            mechanism: 'コンパイラと Verum Studio で検査可能な構造的モジュール宣言',
            badge: 'モジュール契約',
            tone: 'warning',
          },
        ],
      },
    ],
  },
  zh: {
    eyebrow: '架构规范矩阵 · 当前实现模型',
    aria: 'Verum 平台架构规范矩阵',
    tabsAria: '架构视图',
    tabs: [
      {
        id: 'references',
        label: '三层引用模型 (CBGR)',
        summary:
          'Verum 在类型语法中显式区分引用的安全层级。逃逸分析可将符合条件的 Tier 0 引用提升为零开销检查，同时保持不安全边界清晰可见。',
        columns: ['引用形式', '机制与内存布局', '安全层级'],
        rows: [
          {
            subject: '&T / &mut T',
            detail: '默认能力代际引用（ThinRef 16 B，FatRef 32 B）',
            mechanism: '解引用时在运行时校验代际编号与纪元权限',
            badge: 'Tier 0 · CBGR',
            tone: 'info',
          },
          {
            subject: '&checked T / &checked mut T',
            detail: '编译器静态证明不逃逸的安全借用',
            mechanism: '逃逸分析与所有权分析彻底消除运行时借用检查',
            badge: 'Tier 1 · 0 ns',
            tone: 'success',
          },
          {
            subject: '&unsafe T / &unsafe mut T',
            detail: '面向 FFI、分配器与底层内建指令的原始边界引用',
            mechanism: '脱离自动 CBGR 校验，由手动安全证明保证',
            badge: 'Tier 2 · 手动',
            tone: 'warning',
          },
        ],
      },
      {
        id: 'execution',
        label: 'VBC 执行与验证',
        summary:
          '同一套解析器、类型检查器与 Verum 字节码 (VBC) 降级管线驱动双执行层与验证流水线，并通过差分工具校验一致性。',
        columns: ['路径', '职责与证据边界', '阶段'],
        rows: [
          {
            subject: 'Tier 0 · VBC 解释器',
            detail: '通过 verum run --tier interpret 直接解释执行字节码',
            mechanism: '快速开发迭代、脚本模式、运行时诊断与 CBGR 采集',
            badge: '解释器',
            tone: 'info',
          },
          {
            subject: 'Tier 1 · LLVM AOT',
            detail: '通过 verum build / verum run --tier aot 原生编译',
            mechanism: 'VBC 直接降级至 LLVM IR；无 libc 不变量（macOS 系统 ABI 例外）',
            badge: '原生 AOT',
            tone: 'success',
          },
          {
            subject: '形式验证器与证明内核',
            detail: '精化类型、requires/ensures 契约、策略、verum-native/1 内核',
            mechanism: '双校验（代换 + NbE）结合求解器证明义务放电',
            badge: '形式化验证',
            tone: 'warning',
          },
          {
            subject: 'verum diff-tiers',
            detail: '解释器与原生 AOT 之间的差分一致性门禁',
            mechanism: '同时运行两层执行路径，出现任何偏差返回退出码 3',
            badge: '一致性校验',
            tone: 'default',
          },
        ],
      },
      {
        id: 'abi',
        label: '无 libc AOT 目标平台',
        summary:
          '生成的 AOT 可执行程序通过 VBC 内建指令将标准库原语直接降级至目标操作系统 ABI——不依赖自研 C/C++ 中间层或 libc。',
        columns: ['目标平台', '操作系统边界契约', '依赖说明'],
        rows: [
          {
            subject: 'Linux (x86_64 / aarch64)',
            detail: '通过 syscall / svc #0 指令直连内核接口',
            mechanism: 'AOT 产物不包含 glibc、musl 或 C 启动运行时',
            badge: '直接系统调用',
            tone: 'success',
          },
          {
            subject: 'macOS (Darwin)',
            detail: '经由 libSystem.B.dylib 的规范系统 ABI 边界',
            mechanism: '唯一规范记录的系统 ABI 例外；禁止自研 C/C++ 垫片',
            badge: '系统 ABI',
            tone: 'info',
          },
          {
            subject: 'Windows',
            detail: '仅依赖 kernel32.dll 与 ntdll.dll',
            mechanism: '无 MSVC CRT 与 UCRT 依赖',
            badge: 'Win32 / NT API',
            tone: 'info',
          },
          {
            subject: 'FreeBSD 与嵌入式',
            detail: 'FreeBSD 使用直接系统调用；嵌入式为无 OS 依赖裸机环境',
            mechanism: '平台分支读取 module.get_triple()，绝不依赖宿主 cfg',
            badge: '裸机 / 直连',
            tone: 'default',
          },
        ],
      },
      {
        id: 'contexts',
        label: '上下文与计算属性',
        summary:
          'Verum 将运行时依赖注入上下文与编译期计算属性严格正交分离——不引入代数效应。',
        columns: ['机制', '语义与语法', '阶段'],
        rows: [
          {
            subject: '上下文系统 (DI)',
            detail: 'context、provide、using [Database, Logger]',
            mechanism: '显式运行时依赖注入（约 5–30 ns），杜绝隐藏全局状态',
            badge: '运行时 · DI',
            tone: 'info',
          },
          {
            subject: '计算属性',
            detail: 'Pure、IO、Async、Fallible、Mutates',
            mechanism: '编译期静态推断的副作用追踪，零运行时开销',
            badge: '编译期 · 0 ns',
            tone: 'success',
          },
          {
            subject: '架构即类型 (ATS-V)',
            detail: '@arch_module、能力边界、架构不变量',
            mechanism: '可在编译器与 Verum Studio 中直接检视的结构化模块契约',
            badge: '模块契约',
            tone: 'warning',
          },
        ],
      },
    ],
  },
  'pt-br': {
    eyebrow: 'MATRIZ DE ESPECIFICAÇÃO ARQUITETURAL · MODELO DE IMPLEMENTAÇÃO ATUAL',
    aria: 'Matriz de especificação da plataforma Verum',
    tabsAria: 'Visualizações de arquitetura',
    tabs: [
      {
        id: 'references',
        label: 'Referências em três níveis (CBGR)',
        summary:
          'Verum separa explicitamente os níveis de segurança de referências na sintaxe de tipos. A análise de escape promove referências elegíveis de Nível 0 a verificações de custo zero, mantendo explícitas as fronteiras inseguras.',
        columns: ['Forma de referência', 'Mecanismo e layout', 'Nível de segurança'],
        rows: [
          {
            subject: '&T / &mut T',
            detail: 'Referência geracional baseada em capacidades por padrão (ThinRef 16 B, FatRef 32 B)',
            mechanism: 'Validação de geração e época em tempo de execução ao desreferenciar',
            badge: 'Nível 0 · CBGR',
            tone: 'info',
          },
          {
            subject: '&checked T / &checked mut T',
            detail: 'Empréstimo sem escape comprovado estaticamente pelo compilador',
            mechanism: 'Análise de escape e propriedade elimina o custo de verificação em execução',
            badge: 'Nível 1 · 0 ns',
            tone: 'success',
          },
          {
            subject: '&unsafe T / &unsafe mut T',
            detail: 'Referência bruta de fronteira para FFI, alocadores e intrínsecos de baixo nível',
            mechanism: 'Obrigação manual de prova de segurança fora das verificações automáticas CBGR',
            badge: 'Nível 2 · Manual',
            tone: 'warning',
          },
        ],
      },
      {
        id: 'execution',
        label: 'Execução VBC e verificação',
        summary:
          'Um único parser, verificador de tipos e rebaixamento para Verum Bytecode (VBC) alimentam ambos os níveis de execução e o pipeline de verificação. Cada nível é validado de forma independente com checagens diferenciais.',
        columns: ['Caminho', 'Responsabilidade e fronteira de evidência', 'Etapa'],
        rows: [
          {
            subject: 'Nível 0 · Interpretador VBC',
            detail: 'Execução direta de bytecode via verum run --tier interpret',
            mechanism: 'Iteração rápida, modo script, diagnósticos em execução e captura da tabela CBGR',
            badge: 'Interpretador',
            tone: 'info',
          },
          {
            subject: 'Nível 1 · LLVM AOT',
            detail: 'Compilação nativa via verum build / verum run --tier aot',
            mechanism: 'VBC rebaixado diretamente para LLVM IR; invariante sem libc fora da ABI do macOS',
            badge: 'AOT nativo',
            tone: 'success',
          },
          {
            subject: 'Verificador formal e núcleo de provas',
            detail: 'Tipos de refinamento, contratos requires/ensures, táticas, verificador verum-native/1',
            mechanism: 'Verificação dupla por substituição + NbE e descarga de obrigações por solucionadores',
            badge: 'Formal',
            tone: 'warning',
          },
          {
            subject: 'verum diff-tiers',
            detail: 'Julgamento diferencial de paridade entre interpretador e binário nativo',
            mechanism: 'Executa ambos os níveis e encerra com código 3 diante de qualquer divergência observável',
            badge: 'Controle de paridade',
            tone: 'default',
          },
        ],
      },
      {
        id: 'abi',
        label: 'Alvos AOT sem libc',
        summary:
          'Os binários AOT gerados rebaixam primitivas da biblioteca padrão via intrínsecos VBC diretamente para a ABI do sistema operacional alvo — nunca por camadas intermediárias em C/C++ nem libc empacotada.',
        columns: ['Plataforma alvo', 'Contrato de fronteira do SO', 'Dependência'],
        rows: [
          {
            subject: 'Linux (x86_64 / aarch64)',
            detail: 'Interface direta com o kernel via instruções syscall / svc #0 inline',
            mechanism: 'Sem dependência de glibc, musl ou runtime de inicialização C na saída AOT',
            badge: 'Syscall direta',
            tone: 'success',
          },
          {
            subject: 'macOS (Darwin)',
            detail: 'Fronteira documentada da ABI do sistema via libSystem.B.dylib',
            mechanism: 'O kernel da Apple exige pontos de entrada libSystem em vez de syscalls brutas',
            badge: 'ABI libSystem',
            tone: 'info',
          },
          {
            subject: 'Windows',
            detail: 'Apenas pontos de entrada Win32 e NT nativos',
            mechanism: 'kernel32.dll + ntdll.dll sem MSVC CRT nem UCRT',
            badge: 'Win32 / NT',
            tone: 'info',
          },
          {
            subject: 'FreeBSD e embarcados',
            detail: 'Syscalls diretas no FreeBSD; alvo bare-metal sem SO para sistemas embarcados',
            mechanism: 'Tripla de destino lida do módulo LLVM, nunca por cfg do host',
            badge: 'Bare / Syscall',
            tone: 'success',
          },
        ],
      },
      {
        id: 'contexts',
        label: 'Contextos vs propriedades',
        summary:
          'Injeção de dependências e rastreamento de efeitos colaterais são eixos ortogonais nas assinaturas de funções Verum: contextos em execução (using/provide) tornam as dependências explícitas sem estado global oculto, enquanto propriedades computacionais atuam em tempo de compilação com custo zero.',
        columns: ['Eixo', 'Sintaxe e semântica', 'Fase'],
        rows: [
          {
            subject: 'Sistema de contextos (DI)',
            detail: 'context Database { ... }, provide Database = ..., using [Database, Logger]',
            mechanism: 'Injeção explícita de dependências em tempo de execução através das fronteiras de chamada',
            badge: 'DI em execução',
            tone: 'info',
          },
          {
            subject: 'Propriedades computacionais',
            detail: 'Conjuntos inferidos Pure, IO, Async, Fallible, Mutates nos tipos de função',
            mechanism: 'Análise estática em tempo de compilação sem representação em execução',
            badge: 'Compilação · 0 ns',
            tone: 'success',
          },
          {
            subject: 'Forma arquitetural (ATS-V)',
            detail: 'Declarações e auditorias @arch_module(foundation, stratum, lifecycle)',
            mechanism: 'Declara capacidades permitidas, fronteiras e maturidade das evidências',
            badge: 'Auditoria estática',
            tone: 'warning',
          },
        ],
      },
    ],
  },
  ko: {
    eyebrow: '아키텍처 사양 매트릭스 · 현재 구현 모델',
    aria: 'Verum 플랫폼 사양 매트릭스',
    tabsAria: '아키텍처 보기',
    tabs: [
      {
        id: 'references',
        label: '3계층 참조 모델 (CBGR)',
        summary:
          'Verum은 타입 문법에서 참조 안전성 계층을 명시적으로 구분합니다. 탈출 분석은 안전한 Tier 0 참조를 제로 코스트 검사로 승격시키면서 unsafe 경계를 명확히 유지합니다.',
        columns: ['참조 형식', '메커니즘 및 메모리 레이아웃', '안전성 계층'],
        rows: [
          {
            subject: '&T / &mut T',
            detail: '기본 권한 기반 세대 참조 (ThinRef 16 B, FatRef 32 B)',
            mechanism: '역참조 시 런타임 세대 및 에포크 권한 검증',
            badge: 'Tier 0 · CBGR',
            tone: 'info',
          },
          {
            subject: '&checked T / &checked mut T',
            detail: '컴파일러가 비탈출을 정적으로 증명한 대여',
            mechanism: '탈출 및 소유권 분석으로 런타임 검사 오버헤드 완전 제거',
            badge: 'Tier 1 · 0 ns',
            tone: 'success',
          },
          {
            subject: '&unsafe T / &unsafe mut T',
            detail: 'FFI, 할당기, 저수준 내장 연산을 위한 원시 경계 참조',
            mechanism: '자동 CBGR 검사 외부에서 수동 안전성 증명 의무 적용',
            badge: 'Tier 2 · 수동',
            tone: 'warning',
          },
        ],
      },
      {
        id: 'execution',
        label: 'VBC 우선 실행 및 검증',
        summary:
          '단일 파서, 타입 검사기, Verum Bytecode(VBC) 로어링이 두 실행 계층과 검증 파이프라인을 모두 구동합니다. 각 계층은 차분 검사를 통해 독립적으로 검증됩니다.',
        columns: ['경로', '책임 및 근거 경계', '단계'],
        rows: [
          {
            subject: 'Tier 0 · VBC 인터프리터',
            detail: 'verum run --tier interpret를 통한 직접 바이트코드 실행',
            mechanism: '빠른 반복 개발, 스크립트 모드, 런타임 진단 및 CBGR 테이블 캡처',
            badge: '인터프리터',
            tone: 'info',
          },
          {
            subject: 'Tier 1 · LLVM AOT',
            detail: 'verum build / verum run --tier aot를 통한 네이티브 컴파일',
            mechanism: 'VBC를 LLVM IR로 직접 로어링; macOS ABI 외 zero-libc 불변성 유지',
            badge: '네이티브 AOT',
            tone: 'success',
          },
          {
            subject: '형식 검증기 및 증명 커널',
            detail: '정제 타입, requires/ensures 계약, 전술, verum-native/1 검사기',
            mechanism: '치환 + NbE 이중 항 검사 및 솔버 기반 의무 해소',
            badge: '형식 검증',
            tone: 'warning',
          },
          {
            subject: 'verum diff-tiers',
            detail: '인터프리터와 네이티브 바이너리 간 차분 계층 판정',
            mechanism: '두 계층을 모두 실행해 관찰 가능한 차이가 있으면 종료 코드 3 반환',
            badge: '패리티 게이트',
            tone: 'default',
          },
        ],
      },
      {
        id: 'abi',
        label: 'No-libc AOT 대상 플랫폼',
        summary:
          '생성된 AOT 바이너리는 표준 라이브러리 기본 연산을 VBC 인트린직을 통해 대상 OS ABI로 직접 로어링하며, 자체 C/C++ 래퍼나 번들된 libc를 사용하지 않습니다.',
        columns: ['대상 플랫폼', 'OS 경계 계약', '의존성'],
        rows: [
          {
            subject: 'Linux (x86_64 / aarch64)',
            detail: '인라인 syscall / svc #0 명령을 통한 직접 커널 인터페이스',
            mechanism: 'AOT 출력에 glibc, musl 또는 C 런타임 시작 의존성 없음',
            badge: '직접 Syscall',
            tone: 'success',
          },
          {
            subject: 'macOS (Darwin)',
            detail: 'libSystem.B.dylib를 통한 문서화된 시스템 ABI 경계',
            mechanism: 'Apple 커널은 원시 syscall 트랩 대신 libSystem 진입점을 요구',
            badge: 'libSystem ABI',
            tone: 'info',
          },
          {
            subject: 'Windows',
            detail: 'Win32 및 네이티브 NT 진입점만 사용',
            mechanism: 'MSVC CRT나 UCRT 없이 kernel32.dll + ntdll.dll만 사용',
            badge: 'Win32 / NT',
            tone: 'info',
          },
          {
            subject: 'FreeBSD 및 임베디드',
            detail: 'FreeBSD는 직접 시스템 콜, 임베디드는 OS 없는 베어메탈 대상',
            mechanism: '호스트 cfg 게이트가 아닌 LLVM 모듈의 타깃 트리플 참조',
            badge: '베어메탈 / Syscall',
            tone: 'success',
          },
        ],
      },
      {
        id: 'contexts',
        label: '컨텍스트 vs 계산 속성',
        summary:
          'Verum 함수 시그니처에서 의존성 주입과 부수 효과 추적은 서로 직교하는 축입니다. 런타임 컨텍스트(using/provide)가 숨겨진 전역 상태 없이 의존성을 명시하고, 컴파일 타임 계산 속성은 런타임 비용 없이 부수 효과를 분류합니다.',
        columns: ['축', '문법 및 의미', '단계'],
        rows: [
          {
            subject: '컨텍스트 시스템 (DI)',
            detail: 'context Database { ... }, provide Database = ..., using [Database, Logger]',
            mechanism: '호출 경계를 넘어 전달되는 명시적 런타임 의존성 주입',
            badge: '런타임 DI',
            tone: 'info',
          },
          {
            subject: '계산 속성',
            detail: '함수 타입에 추론되는 Pure, IO, Async, Fallible, Mutates 집합',
            mechanism: '런타임 표현이 없는 컴파일 타임 정적 분석',
            badge: '컴파일 타임 · 0 ns',
            tone: 'success',
          },
          {
            subject: '아키텍처 형태 (ATS-V)',
            detail: '@arch_module(foundation, stratum, lifecycle) 선언 및 감사',
            mechanism: '허용된 권한, 경계 및 근거 성숙도를 선언적으로 검증',
            badge: '정적 감사',
            tone: 'warning',
          },
        ],
      },
    ],
  },
  'zh-tw': {
    eyebrow: '架構規範矩陣 · 現行實作模型',
    aria: 'Verum 平台架構規範矩陣',
    tabsAria: '架構檢視',
    tabs: [
      {
        id: 'references',
        label: '三層參照模型 (CBGR)',
        summary:
          'Verum 在型別語法中明確區分參照的安全層級。逃逸分析可將符合條件的 Tier 0 參照升級為零成本檢查，同時保持不安全邊界清晰明確。',
        columns: ['參照形式', '機制與記憶體配置', '安全層級'],
        rows: [
          {
            subject: '&T / &mut T',
            detail: '預設能力世代參照（ThinRef 16 B、FatRef 32 B）',
            mechanism: '解參照時於執行期驗證世代編號與紀元權限',
            badge: 'Tier 0 · CBGR',
            tone: 'info',
          },
          {
            subject: '&checked T / &checked mut T',
            detail: '編譯器靜態證明不逃逸的安全借用',
            mechanism: '逃逸分析與所有權分析徹底消除執行期檢查開銷',
            badge: 'Tier 1 · 0 ns',
            tone: 'success',
          },
          {
            subject: '&unsafe T / &unsafe mut T',
            detail: '供 FFI、配置器與底層內建指令使用的原始邊界參照',
            mechanism: '脫離自動 CBGR 檢查，須以手動安全證明保證',
            badge: 'Tier 2 · 手動',
            tone: 'warning',
          },
        ],
      },
      {
        id: 'execution',
        label: 'VBC 優先執行與驗證',
        summary:
          '單一語法分析器、型別檢查器與 Verum 位元組碼 (VBC) 降階管線同時驅動兩層執行路徑與驗證流程，並透過差異檢查獨立驗證一致性。',
        columns: ['路徑', '職責與佐證邊界', '階段'],
        rows: [
          {
            subject: 'Tier 0 · VBC 直譯器',
            detail: '透過 verum run --tier interpret 直接執行位元組碼',
            mechanism: '快速開發迭代、指令碼模式、執行期診斷與 CBGR 表格擷取',
            badge: '直譯器',
            tone: 'info',
          },
          {
            subject: 'Tier 1 · LLVM AOT',
            detail: '透過 verum build / verum run --tier aot 編譯為原生程式',
            mechanism: 'VBC 直接降階為 LLVM IR；macOS 系統 ABI 之外維持零 libc 不變量',
            badge: '原生 AOT',
            tone: 'success',
          },
          {
            subject: '形式驗證器與證明核心',
            detail: '精化型別、requires/ensures 契約、策略與 verum-native/1 檢驗器',
            mechanism: '代換 + NbE 雙重項檢驗搭配求解器義務驗證',
            badge: '形式驗證',
            tone: 'warning',
          },
          {
            subject: 'verum diff-tiers',
            detail: '直譯器與原生執行檔之間的差異一致判定',
            mechanism: '同步執行兩層路徑，任何可觀察差異皆以結束碼 3 回報',
            badge: '一致性閘門',
            tone: 'default',
          },
        ],
      },
      {
        id: 'abi',
        label: '零 libc AOT 目標平台',
        summary:
          '產生的 AOT 執行檔透過 VBC 內建指令將標準函式庫原語直接降階至目標作業系統 ABI，絕不經由自研 C/C++ 轉接層或隨附 libc。',
        columns: ['目標平台', '作業系統邊界契約', '相依項目'],
        rows: [
          {
            subject: 'Linux (x86_64 / aarch64)',
            detail: '透過內嵌 syscall / svc #0 指令直連核心介面',
            mechanism: 'AOT 產物不含 glibc、musl 或 C 啟動執行期相依性',
            badge: '直接系統呼叫',
            tone: 'success',
          },
          {
            subject: 'macOS (Darwin)',
            detail: '經由 libSystem.B.dylib 的正式系統 ABI 邊界',
            mechanism: 'Apple 核心規定使用 libSystem 進入點而非原始系統呼叫陷阱',
            badge: 'libSystem ABI',
            tone: 'info',
          },
          {
            subject: 'Windows',
            detail: '僅使用 Win32 與原生 NT 進入點',
            mechanism: '僅依賴 kernel32.dll + ntdll.dll，不含 MSVC CRT 或 UCRT',
            badge: 'Win32 / NT',
            tone: 'info',
          },
          {
            subject: 'FreeBSD 與嵌入式系統',
            detail: 'FreeBSD 採用直接系統呼叫；嵌入式採無作業系統裸機目標',
            mechanism: '目標三元組讀取自 LLVM 模組，絕不依賴主機 cfg 條件',
            badge: '裸機 / 系統呼叫',
            tone: 'success',
          },
        ],
      },
      {
        id: 'contexts',
        label: '上下文與計算屬性',
        summary:
          '在 Verum 函式簽章中，相依注入與副作用追蹤是彼此正交的維度：執行期上下文（using/provide）以明確介面取代隱藏全域狀態，而編譯期計算屬性則以零執行期成本靜態分類副作用。',
        columns: ['維度', '語法與語意', '階段'],
        rows: [
          {
            subject: '上下文系統 (DI)',
            detail: 'context Database { ... }、provide Database = ...、using [Database, Logger]',
            mechanism: '跨呼叫邊界傳遞的明確執行期相依注入',
            badge: '執行期 DI',
            tone: 'info',
          },
          {
            subject: '計算屬性',
            detail: '函式型別上推導出的 Pure、IO、Async、Fallible、Mutates 集合',
            mechanism: '編譯期靜態分析，無執行期資料表示',
            badge: '編譯期 · 0 ns',
            tone: 'success',
          },
          {
            subject: '架構形狀 (ATS-V)',
            detail: '@arch_module(foundation, stratum, lifecycle) 宣告與稽核',
            mechanism: '宣告允許的能力範圍、邊界與佐證成熟度',
            badge: '靜態稽核',
            tone: 'warning',
          },
        ],
      },
    ],
  },
  pl: {
    eyebrow: 'MACIERZ SPECYFIKACJI ARCHITEKTONICZNEJ · BIEŻĄCY MODEL IMPLEMENTACJI',
    aria: 'Macierz specyfikacji platformy Verum',
    tabsAria: 'Widoki architektury',
    tabs: [
      {
        id: 'references',
        label: 'Trójpoziomowe referencje (CBGR)',
        summary:
          'Verum jawnie rozdziela poziomy bezpieczeństwa referencji w składni typów. Analiza ucieczki promuje kwalifikujące się referencje Poziomu 0 do kontroli o zerowym koszcie, zachowując jawne granice unsafe.',
        columns: ['Forma referencji', 'Mechanizm i układ pamięci', 'Poziom bezpieczeństwa'],
        rows: [
          {
            subject: '&T / &mut T',
            detail: 'Domyślna referencja generacyjna oparta na uprawnieniach (ThinRef 16 B, FatRef 32 B)',
            mechanism: 'Weryfikacja generacji i epoki uprawnień w czasie wykonania przy dereferencji',
            badge: 'Poziom 0 · CBGR',
            tone: 'info',
          },
          {
            subject: '&checked T / &checked mut T',
            detail: 'Wypożyczenie bez ucieczki dowiedzione statycznie przez kompilator',
            mechanism: 'Analiza ucieczki i własności eliminuje narzut kontroli w czasie wykonania',
            badge: 'Poziom 1 · 0 ns',
            tone: 'success',
          },
          {
            subject: '&unsafe T / &unsafe mut T',
            detail: 'Surowa referencja graniczna dla FFI, alokatorów i niskopoziomowych operacji wbudowanych',
            mechanism: 'Ręczny obowiązek dowodu bezpieczeństwa poza automatyczną kontrolą CBGR',
            badge: 'Poziom 2 · Ręczny',
            tone: 'warning',
          },
        ],
      },
      {
        id: 'execution',
        label: 'Wykonanie VBC i weryfikacja',
        summary:
          'Jeden parser, kontroler typów i obniżanie do Verum Bytecode (VBC) zasilają oba poziomy wykonania oraz potok weryfikacji. Każdy poziom jest walidowany niezależnie za pomocą kontroli różnicowej.',
        columns: ['Ścieżka', 'Odpowiedzialność i granica dowodowa', 'Etap'],
        rows: [
          {
            subject: 'Poziom 0 · Interpreter VBC',
            detail: 'Bezpośrednie wykonywanie bajtkodu przez verum run --tier interpret',
            mechanism: 'Szybka iteracja, tryb skryptowy, diagnostyka uruchomieniowa i zrzut tabeli CBGR',
            badge: 'Interpreter',
            tone: 'info',
          },
          {
            subject: 'Poziom 1 · LLVM AOT',
            detail: 'Kompilacja natywna przez verum build / verum run --tier aot',
            mechanism: 'Bezpośrednie obniżanie VBC do LLVM IR; niezmiennik bez libc poza ABI macOS',
            badge: 'Natywne AOT',
            tone: 'success',
          },
          {
            subject: 'Weryfikator formalny i jądro dowodowe',
            detail: 'Typy zawężające, kontrakty requires/ensures, taktyki, weryfikator verum-native/1',
            mechanism: 'Podwójna kontrola podstawienia + NbE oraz rozładowywanie zobowiązań przez solvery',
            badge: 'Formalny',
            tone: 'warning',
          },
          {
            subject: 'verum diff-tiers',
            detail: 'Różnicowa ocena zgodności między interpreterem a binarką natywną',
            mechanism: 'Uruchamia oba poziomy i kończy kodem 3 przy każdej obserwowalnej rozbieżności',
            badge: 'Bramka zgodności',
            tone: 'default',
          },
        ],
      },
      {
        id: 'abi',
        label: 'Cele AOT bez libc',
        summary:
          'Generowane binarki AOT obniżają prymitywy biblioteki standardowej przez operacje wbudowane VBC bezpośrednio do ABI docelowego systemu operacyjnego — bez własnych warstw C/C++ ani dołączanej libc.',
        columns: ['Platforma docelowa', 'Kontrakt granicy OS', 'Zależność'],
        rows: [
          {
            subject: 'Linux (x86_64 / aarch64)',
            detail: 'Bezpośredni interfejs jądra przez instrukcje syscall / svc #0',
            mechanism: 'Brak zależności od glibc, musl oraz uruchomieniowego środowiska C w wynikach AOT',
            badge: 'Bezpośredni syscall',
            tone: 'success',
          },
          {
            subject: 'macOS (Darwin)',
            detail: 'Udokumentowana granica systemowego ABI przez libSystem.B.dylib',
            mechanism: 'Jądro Apple wymaga punktów wejścia libSystem zamiast surowych wywołań syscall',
            badge: 'ABI libSystem',
            tone: 'info',
          },
          {
            subject: 'Windows',
            detail: 'Wyłącznie natywne punkty wejścia Win32 i NT',
            mechanism: 'kernel32.dll + ntdll.dll bez MSVC CRT ani UCRT',
            badge: 'Win32 / NT',
            tone: 'info',
          },
          {
            subject: 'FreeBSD i systemy wbudowane',
            detail: 'Bezpośrednie syscalle na FreeBSD; tryb bare-metal bez OS dla systemów wbudowanych',
            mechanism: 'Docelowa trójka odczytywana z modułu LLVM, nigdy z flag cfg hosta',
            badge: 'Bare / Syscall',
            tone: 'success',
          },
        ],
      },
      {
        id: 'contexts',
        label: 'Konteksty a właściwości',
        summary:
          'Wstrzykiwanie zależności i śledzenie efektów ubocznych to w sygnaturach funkcji Verum niezależne osie: konteksty uruchomieniowe (using/provide) przekazują zależności jawnie bez ukrytego stanu globalnego, a właściwości obliczeniowe działają statycznie w czasie kompilacji przy zerowym koszcie.',
        columns: ['Oś', 'Składnia i semantyka', 'Faza'],
        rows: [
          {
            subject: 'System kontekstów (DI)',
            detail: 'context Database { ... }, provide Database = ..., using [Database, Logger]',
            mechanism: 'Jawne wstrzykiwanie zależności w czasie wykonania przez granice wywołań',
            badge: 'DI w wykonaniu',
            tone: 'info',
          },
          {
            subject: 'Właściwości obliczeniowe',
            detail: 'Wnioskowane zbiory Pure, IO, Async, Fallible, Mutates w typach funkcji',
            mechanism: 'Statyczna analiza czasu kompilacji bez reprezentacji uruchomieniowej',
            badge: 'Kompilacja · 0 ns',
            tone: 'success',
          },
          {
            subject: 'Kształt architektoniczny (ATS-V)',
            detail: 'Deklaracje i audyty @arch_module(foundation, stratum, lifecycle)',
            mechanism: 'Określa dozwolone uprawnienia, granice oraz dojrzałość dowodową',
            badge: 'Audyt statyczny',
            tone: 'warning',
          },
        ],
      },
    ],
  },
  it: {
    eyebrow: 'MATRICE DI SPECIFICA ARCHITETTURALE · MODELLO DI IMPLEMENTAZIONE ATTUALE',
    aria: 'Matrice di specifica della piattaforma Verum',
    tabsAria: 'Viste architetturali',
    tabs: [
      {
        id: 'references',
        label: 'Riferimenti a tre livelli (CBGR)',
        summary:
          'Verum separa esplicitamente i livelli di sicurezza dei riferimenti nella sintassi dei tipi. L’analisi di escape promuove i riferimenti di Livello 0 idonei a controlli a costo zero mantenendo espliciti i confini unsafe.',
        columns: ['Forma di riferimento', 'Meccanismo e layout', 'Livello di sicurezza'],
        rows: [
          {
            subject: '&T / &mut T',
            detail: 'Riferimento generazionale basato su capability predefinito (ThinRef 16 B, FatRef 32 B)',
            mechanism: 'Validazione di generazione ed epoca a runtime al momento della dereferenziazione',
            badge: 'Livello 0 · CBGR',
            tone: 'info',
          },
          {
            subject: '&checked T / &checked mut T',
            detail: 'Prestito senza escape dimostrato sicuro staticamente dal compilatore',
            mechanism: 'L’analisi di escape e proprietà elimina l’overhead dei controlli a runtime',
            badge: 'Livello 1 · 0 ns',
            tone: 'success',
          },
          {
            subject: '&unsafe T / &unsafe mut T',
            detail: 'Riferimento di confine grezzo per FFI, allocatori e intrinseci di basso livello',
            mechanism: 'Obbligo manuale di prova di sicurezza al di fuori dei controlli CBGR automatici',
            badge: 'Livello 2 · Manuale',
            tone: 'warning',
          },
        ],
      },
      {
        id: 'execution',
        label: 'Esecuzione VBC e verifica',
        summary:
          'Un unico parser, type checker e lowering verso Verum Bytecode (VBC) alimentano entrambi i livelli di esecuzione e la pipeline di verifica. Ogni livello è validato in modo indipendente tramite controlli differenziali.',
        columns: ['Percorso', 'Responsabilità e confine di evidenza', 'Fase'],
        rows: [
          {
            subject: 'Livello 0 · Interprete VBC',
            detail: 'Esecuzione diretta del bytecode tramite verum run --tier interpret',
            mechanism: 'Iterazione rapida, modalità script, diagnostica a runtime e cattura della tabella CBGR',
            badge: 'Interprete',
            tone: 'info',
          },
          {
            subject: 'Livello 1 · LLVM AOT',
            detail: 'Compilazione nativa tramite verum build / verum run --tier aot',
            mechanism: 'VBC abbassato direttamente in LLVM IR; invariante senza libc fuori dall’ABI macOS',
            badge: 'AOT nativo',
            tone: 'success',
          },
          {
            subject: 'Verificatore formale e kernel di prova',
            detail: 'Tipi di raffinamento, contratti requires/ensures, tattiche, verificatore verum-native/1',
            mechanism: 'Controllo duale sostituzione + NbE e risoluzione degli obblighi tramite solver',
            badge: 'Formale',
            tone: 'warning',
          },
          {
            subject: 'verum diff-tiers',
            detail: 'Giudizio differenziale di parità tra interprete e binario nativo',
            mechanism: 'Esegue entrambi i livelli ed esce con codice 3 in caso di divergenza osservabile',
            badge: 'Controllo parità',
            tone: 'default',
          },
        ],
      },
      {
        id: 'abi',
        label: 'Target AOT senza libc',
        summary:
          'I binari AOT generati abbassano le primitive della libreria standard tramite intrinseci VBC direttamente verso l’ABI del sistema operativo di destinazione, senza wrapper C/C++ personalizzati né libc inclusa.',
        columns: ['Piattaforma di destinazione', 'Contratto di confine OS', 'Dipendenza'],
        rows: [
          {
            subject: 'Linux (x86_64 / aarch64)',
            detail: 'Interfaccia diretta al kernel tramite istruzioni syscall / svc #0 inline',
            mechanism: 'Nessuna dipendenza da glibc, musl o runtime di avvio C nell’output AOT',
            badge: 'Syscall diretta',
            tone: 'success',
          },
          {
            subject: 'macOS (Darwin)',
            detail: 'Confine documentato dell’ABI di sistema tramite libSystem.B.dylib',
            mechanism: 'Il kernel Apple impone punti di ingresso libSystem invece di trap syscall grezzi',
            badge: 'ABI libSystem',
            tone: 'info',
          },
          {
            subject: 'Windows',
            detail: 'Esclusivamente punti di ingresso Win32 e NT nativi',
            mechanism: 'kernel32.dll + ntdll.dll senza MSVC CRT né UCRT',
            badge: 'Win32 / NT',
            tone: 'info',
          },
          {
            subject: 'FreeBSD ed Embedded',
            detail: 'Syscall dirette su FreeBSD; target bare-metal senza OS per sistemi embedded',
            mechanism: 'Tripla target letta dal modulo LLVM, mai da direttive cfg dell’host',
            badge: 'Bare / Syscall',
            tone: 'success',
          },
        ],
      },
      {
        id: 'contexts',
        label: 'Contesti vs proprietà',
        summary:
          'Dependency injection e tracciamento degli effetti collaterali sono assi ortogonali nelle firme delle funzioni Verum: i contesti a runtime (using/provide) rendono esplicite le dipendenze senza stato globale nascosto, mentre le proprietà computazionali operano a tempo di compilazione a costo zero.',
        columns: ['Asse', 'Sintassi e semantica', 'Fase'],
        rows: [
          {
            subject: 'Sistema di contesti (DI)',
            detail: 'context Database { ... }, provide Database = ..., using [Database, Logger]',
            mechanism: 'Dependency injection esplicita a runtime propagata attraverso i confini di chiamata',
            badge: 'DI a runtime',
            tone: 'info',
          },
          {
            subject: 'Proprietà computazionali',
            detail: 'Insiemi inferiti Pure, IO, Async, Fallible, Mutates sui tipi funzione',
            mechanism: 'Analisi statica a tempo di compilazione con rappresentazione nulla a runtime',
            badge: 'Compilazione · 0 ns',
            tone: 'success',
          },
          {
            subject: 'Forma architetturale (ATS-V)',
            detail: 'Dichiarazioni e audit @arch_module(foundation, stratum, lifecycle)',
            mechanism: 'Dichiara capability consentite, confini e maturità delle evidenze',
            badge: 'Audit statico',
            tone: 'warning',
          },
        ],
      },
    ],
  },
  tr: {
    eyebrow: 'MİMARİ BELİRTİM MATRİSİ · GÜNCEL GERÇEKLEME MODELİ',
    aria: 'Verum platformu belirtim matrisi',
    tabsAria: 'Mimari görünümleri',
    tabs: [
      {
        id: 'references',
        label: 'Üç katmanlı başvurular (CBGR)',
        summary:
          'Verum, başvuru güvenlik katmanlarını tip sözdiziminde açıkça ayırır. Kaçış analizi uygun Katman 0 başvurularını sıfır maliyetli denetime yükseltirken unsafe sınırlarını açık tutar.',
        columns: ['Başvuru biçimi', 'Mekanizma ve yerleşim', 'Güvenlik katmanı'],
        rows: [
          {
            subject: '&T / &mut T',
            detail: 'Varsayılan yetki tabanlı kuşak başvurusu (ThinRef 16 B, FatRef 32 B)',
            mechanism: 'Başvuru açılırken çalışma zamanında kuşak ve dönem yetki doğrulaması',
            badge: 'Katman 0 · CBGR',
            tone: 'info',
          },
          {
            subject: '&checked T / &checked mut T',
            detail: 'Derleyici tarafından kaçmadığı statik olarak kanıtlanan ödünç alma',
            mechanism: 'Kaçış ve sahiplik analizi çalışma zamanı denetim maliyetini ortadan kaldırır',
            badge: 'Katman 1 · 0 ns',
            tone: 'success',
          },
          {
            subject: '&unsafe T / &unsafe mut T',
            detail: 'FFI, bellek ayırıcılar ve düşük düzey yerleşikler için ham sınır başvurusu',
            mechanism: 'Otomatik CBGR denetimleri dışında elle güvenlik kanıtı yükümlülüğü',
            badge: 'Katman 2 · Manuel',
            tone: 'warning',
          },
        ],
      },
      {
        id: 'execution',
        label: 'VBC öncelikli yürütme ve doğrulama',
        summary:
          'Tek bir ayrıştırıcı, tip denetleyici ve Verum Bytecode (VBC) indirgeme hattı hem iki yürütme katmanını hem de doğrulama hattını besler. Her katman diferansiyel kontrollerle bağımsız biçimde doğrulanır.',
        columns: ['Yol', 'Sorumluluk ve kanıt sınırı', 'Aşama'],
        rows: [
          {
            subject: 'Katman 0 · VBC Yorumlayıcı',
            detail: 'verum run --tier interpret ile doğrudan bayt kodu yürütme',
            mechanism: 'Hızlı geliştirme döngüsü, betik kipi, çalışma zamanı tanılaması ve CBGR tablosu yakalama',
            badge: 'Yorumlayıcı',
            tone: 'info',
          },
          {
            subject: 'Katman 1 · LLVM AOT',
            detail: 'verum build / verum run --tier aot ile yerel derleme',
            mechanism: 'VBC doğrudan LLVM IR düzeyine indirgenir; macOS ABI dışında sıfır libc değişmezi',
            badge: 'Yerel AOT',
            tone: 'success',
          },
          {
            subject: 'Biçimsel Doğrulayıcı ve Kanıt Çekirdeği',
            detail: 'İnceltme tipleri, requires/ensures sözleşmeleri, taktikler, verum-native/1 denetleyici',
            mechanism: 'İkili yerine koyma + NbE terim denetimi ve çözücü destekli yükümlülük giderimi',
            badge: 'Biçimsel',
            tone: 'warning',
          },
          {
            subject: 'verum diff-tiers',
            detail: 'Yorumlayıcı ile yerel ikili arasında diferansiyel katman yargısı',
            mechanism: 'Her iki katmanı çalıştırır ve gözlemlenebilir bir sapmada 3 koduyla çıkar',
            badge: 'Eşitlik Kapısı',
            tone: 'default',
          },
        ],
      },
      {
        id: 'abi',
        label: 'Libc içermeyen AOT hedefleri',
        summary:
          'Üretilen AOT ikilileri standart kütüphane ilkellerini VBC yerleşikleri aracılığıyla doğrudan hedef işletim sistemi ABI katmanına indirger; özel C/C++ ara katmanları veya paketlenmiş libc kullanmaz.',
        columns: ['Hedef platform', 'İşletim sistemi sınır sözleşmesi', 'Bağımlılık'],
        rows: [
          {
            subject: 'Linux (x86_64 / aarch64)',
            detail: 'Satır içi syscall / svc #0 yönergeleriyle doğrudan çekirdek arayüzü',
            mechanism: 'AOT çıktısında glibc, musl veya C başlangıç çalışma zamanı bağımlılığı yok',
            badge: 'Doğrudan Syscall',
            tone: 'success',
          },
          {
            subject: 'macOS (Darwin)',
            detail: 'libSystem.B.dylib üzerinden belgelenmiş sistem ABI sınırı',
            mechanism: 'Apple çekirdeği ham syscall tuzakları yerine libSystem giriş noktalarını zorunlu kılar',
            badge: 'libSystem ABI',
            tone: 'info',
          },
          {
            subject: 'Windows',
            detail: 'Yalnızca Win32 ve yerel NT giriş noktaları',
            mechanism: 'MSVC CRT veya UCRT olmadan yalnızca kernel32.dll + ntdll.dll',
            badge: 'Win32 / NT',
            tone: 'info',
          },
          {
            subject: 'FreeBSD ve Gömülü',
            detail: 'FreeBSD üzerinde doğrudan sistem çağrıları; gömülü sistemler için işletim sistemsiz bare-metal hedef',
            mechanism: 'Hedef üçlüsü konak cfg geçitlerinden değil LLVM modülünden okunur',
            badge: 'Bare / Syscall',
            tone: 'success',
          },
        ],
      },
      {
        id: 'contexts',
        label: 'Bağlamlar ve hesaplama özellikleri',
        summary:
          'Verum işlev imzalarında bağımlılık enjeksiyonu ve yan etki izleme birbirine dik eksenlerdir: çalışma zamanı Bağlamları (using/provide) gizli küresel durum olmadan bağımlılıkları açık tutarken, derleme zamanı Hesaplama Özellikleri yan etkileri sıfır çalışma zamanı maliyetiyle sınıflandırır.',
        columns: ['Eksen', 'Sözdizimi ve anlam', 'Evre'],
        rows: [
          {
            subject: 'Bağlam Sistemi (DI)',
            detail: 'context Database { ... }, provide Database = ..., using [Database, Logger]',
            mechanism: 'Çağrı sınırları boyunca taşınan açık çalışma zamanı bağımlılık enjeksiyonu',
            badge: 'Çalışma zamanı DI',
            tone: 'info',
          },
          {
            subject: 'Hesaplama Özellikleri',
            detail: 'İşlev tiplerinde çıkarılan Pure, IO, Async, Fallible, Mutates kümeleri',
            mechanism: 'Çalışma zamanında sıfır temsile sahip derleme zamanı statik analizi',
            badge: 'Derleme · 0 ns',
            tone: 'success',
          },
          {
            subject: 'Mimari Biçim (ATS-V)',
            detail: '@arch_module(foundation, stratum, lifecycle) bildirimleri ve denetimleri',
            mechanism: 'İzin verilen yetkileri, sınırları ve kanıt olgunluğunu bildirir',
            badge: 'Statik Denetim',
            tone: 'warning',
          },
        ],
      },
    ],
  },
  vi: {
    eyebrow: 'MA TRẬN ĐẶC TẢ KIẾN TRÚC · MÔ HÌNH TRIỂN KHAI HIỆN TẠI',
    aria: 'Ma trận đặc tả nền tảng Verum',
    tabsAria: 'Các góc nhìn kiến trúc',
    tabs: [
      {
        id: 'references',
        label: 'Tham chiếu ba tầng (CBGR)',
        summary:
          'Verum tách bạch rõ các tầng an toàn tham chiếu ngay trong cú pháp kiểu. Phân tích thoát phạm vi nâng các tham chiếu Tầng 0 đủ điều kiện lên mức kiểm tra không chi phí mà vẫn giữ ranh giới unsafe tường minh.',
        columns: ['Dạng tham chiếu', 'Cơ chế & bố cục bộ nhớ', 'Tầng an toàn'],
        rows: [
          {
            subject: '&T / &mut T',
            detail: 'Tham chiếu thế hệ dựa trên quyền năng mặc định (ThinRef 16 B, FatRef 32 B)',
            mechanism: 'Kiểm tra thế hệ và kỷ nguyên quyền năng khi giải tham chiếu lúc chạy',
            badge: 'Tầng 0 · CBGR',
            tone: 'info',
          },
          {
            subject: '&checked T / &checked mut T',
            detail: 'Tham chiếu mượn không thoát phạm vi được trình biên dịch chứng minh tĩnh',
            mechanism: 'Phân tích thoát phạm vi và quyền sở hữu loại bỏ chi phí kiểm tra lúc chạy',
            badge: 'Tầng 1 · 0 ns',
            tone: 'success',
          },
          {
            subject: '&unsafe T / &unsafe mut T',
            detail: 'Tham chiếu ranh giới thô cho FFI, bộ cấp phát và hàm nội tại cấp thấp',
            mechanism: 'Nghĩa vụ chứng minh an toàn thủ công ngoài phạm vi kiểm tra CBGR tự động',
            badge: 'Tầng 2 · Thủ công',
            tone: 'warning',
          },
        ],
      },
      {
        id: 'execution',
        label: 'Thực thi ưu tiên VBC & xác minh',
        summary:
          'Một bộ phân tích cú pháp, bộ kiểm tra kiểu và đường ống hạ bậc Verum Bytecode (VBC) duy nhất phục vụ cả hai tầng thực thi lẫn quy trình xác minh, với kiểm thử vi phân độc lập giữa các tầng.',
        columns: ['Luồng', 'Trách nhiệm & ranh giới chứng cứ', 'Giai đoạn'],
        rows: [
          {
            subject: 'Tầng 0 · Trình thông dịch VBC',
            detail: 'Thực thi bytecode trực tiếp qua verum run --tier interpret',
            mechanism: 'Vòng lặp phát triển nhanh, chế độ tập lệnh, chẩn đoán lúc chạy và thu thập bảng CBGR',
            badge: 'Thông dịch',
            tone: 'info',
          },
          {
            subject: 'Tầng 1 · LLVM AOT',
            detail: 'Biên dịch mã máy qua verum build / verum run --tier aot',
            mechanism: 'Hạ bậc VBC trực tiếp sang LLVM IR; bất biến không libc ngoài ABI hệ thống macOS',
            badge: 'AOT mã máy',
            tone: 'success',
          },
          {
            subject: 'Bộ xác minh hình thức & hạt nhân chứng minh',
            detail: 'Kiểu tinh chỉnh, hợp đồng requires/ensures, chiến thuật và bộ kiểm tra verum-native/1',
            mechanism: 'Kiểm tra kép thay thế + NbE kết hợp bộ giải giải phóng nghĩa vụ chứng minh',
            badge: 'Hình thức',
            tone: 'warning',
          },
          {
            subject: 'verum diff-tiers',
            detail: 'Đánh giá tương đương vi phân giữa trình thông dịch và tệp nhị phân mã máy',
            mechanism: 'Chạy đồng thời cả hai tầng và thoát mã 3 khi có bất kỳ sai khác quan sát được nào',
            badge: 'Cổng tương đương',
            tone: 'default',
          },
        ],
      },
      {
        id: 'abi',
        label: 'Đích AOT không dùng libc',
        summary:
          'Các tệp nhị phân AOT hạ bậc các nguyên thủy thư viện chuẩn thông qua hàm nội tại VBC trực tiếp xuống ABI hệ điều hành đích — không dùng lớp đệm C/C++ tự viết hay libc đi kèm.',
        columns: ['Nền tảng đích', 'Hợp đồng ranh giới HĐH', 'Phụ thuộc'],
        rows: [
          {
            subject: 'Linux (x86_64 / aarch64)',
            detail: 'Giao tiếp trực tiếp nhân hệ điều hành qua lệnh syscall / svc #0 nội tuyến',
            mechanism: 'Không phụ thuộc glibc, musl hay runtime khởi động C trong đầu ra AOT',
            badge: 'Syscall trực tiếp',
            tone: 'success',
          },
          {
            subject: 'macOS (Darwin)',
            detail: 'Ranh giới ABI hệ thống được chuẩn hóa qua libSystem.B.dylib',
            mechanism: 'Nhân Apple yêu cầu gọi điểm vào libSystem thay vì lệnh bẫy syscall thô',
            badge: 'libSystem ABI',
            tone: 'info',
          },
          {
            subject: 'Windows',
            detail: 'Chỉ dùng điểm vào Win32 và NT gốc',
            mechanism: 'Chỉ kernel32.dll + ntdll.dll, không dùng MSVC CRT hay UCRT',
            badge: 'Win32 / NT',
            tone: 'info',
          },
          {
            subject: 'FreeBSD & Hệ thống nhúng',
            detail: 'Syscall trực tiếp trên FreeBSD; đích bare-metal không HĐH cho hệ thống nhúng',
            mechanism: 'Đọc bộ ba đích từ mô-đun LLVM, không bao giờ dùng cờ cfg của máy chủ',
            badge: 'Bare / Syscall',
            tone: 'success',
          },
        ],
      },
      {
        id: 'contexts',
        label: 'Ngữ cảnh và thuộc tính tính toán',
        summary:
          'Tiêm phụ thuộc và theo dõi tác dụng phụ là hai trục trực giao trong chữ ký hàm Verum: Ngữ cảnh lúc chạy (using/provide) truyền phụ thuộc tường minh không có trạng thái toàn cục ẩn, còn Thuộc tính tính toán phân loại tác dụng phụ lúc biên dịch với chi phí chạy bằng không.',
        columns: ['Trục', 'Cú pháp & ngữ nghĩa', 'Pha'],
        rows: [
          {
            subject: 'Hệ thống Ngữ cảnh (DI)',
            detail: 'context Database { ... }, provide Database = ..., using [Database, Logger]',
            mechanism: 'Tiêm phụ thuộc tường minh lúc chạy truyền xuyên qua các ranh giới lời gọi',
            badge: 'DI lúc chạy',
            tone: 'info',
          },
          {
            subject: 'Thuộc tính tính toán',
            detail: 'Tập suy luận Pure, IO, Async, Fallible, Mutates trên kiểu hàm',
            mechanism: 'Phân tích tĩnh lúc biên dịch không phát sinh biểu diễn lúc chạy',
            badge: 'Biên dịch · 0 ns',
            tone: 'success',
          },
          {
            subject: 'Hình thái kiến trúc (ATS-V)',
            detail: 'Khai báo và kiểm toán @arch_module(foundation, stratum, lifecycle)',
            mechanism: 'Khai báo quyền năng được phép, ranh giới và mức độ trưởng thành của chứng cứ',
            badge: 'Kiểm toán tĩnh',
            tone: 'warning',
          },
        ],
      },
    ],
  },
  id: {
    eyebrow: 'MATRIKS SPESIFIKASI ARSITEKTUR · MODEL IMPLEMENTASI SAAT INI',
    aria: 'Matriks spesifikasi platform Verum',
    tabsAria: 'Tampilan arsitektur',
    tabs: [
      {
        id: 'references',
        label: 'Referensi tiga tingkat (CBGR)',
        summary:
          'Verum memisahkan tingkat keamanan referensi secara eksplisit dalam sintaks tipe. Analisis escape mempromosikan referensi Tingkat 0 yang memenuhi syarat ke pemeriksaan tanpa biaya sambil menjaga batas unsafe tetap eksplisit.',
        columns: ['Bentuk referensi', 'Mekanisme & tata letak', 'Tingkat keamanan'],
        rows: [
          {
            subject: '&T / &mut T',
            detail: 'Referensi generasional berbasis kapabilitas bawaan (ThinRef 16 B, FatRef 32 B)',
            mechanism: 'Validasi generasi dan kapabilitas epoch saat runtime ketika dereferensi',
            badge: 'Tingkat 0 · CBGR',
            tone: 'info',
          },
          {
            subject: '&checked T / &checked mut T',
            detail: 'Peminjaman non-escape yang dibuktikan aman secara statis oleh kompiler',
            mechanism: 'Analisis escape & kepemilikan menghilangkan beban pemeriksaan saat runtime',
            badge: 'Tingkat 1 · 0 ns',
            tone: 'success',
          },
          {
            subject: '&unsafe T / &unsafe mut T',
            detail: 'Referensi batas mentah untuk FFI, alokator, dan intrinsik tingkat rendah',
            mechanism: 'Kewajiban bukti keamanan manual di luar pemeriksaan CBGR otomatis',
            badge: 'Tingkat 2 · Manual',
            tone: 'warning',
          },
        ],
      },
      {
        id: 'execution',
        label: 'Eksekusi berbasis VBC & verifikasi',
        summary:
          'Satu parser, pemeriksa tipe, dan penurunan Verum Bytecode (VBC) memasok kedua tingkat eksekusi sekaligus alur verifikasi. Setiap tingkat divalidasi secara independen dengan pemeriksaan diferensial.',
        columns: ['Jalur', 'Tanggung jawab & batas bukti', 'Tahap'],
        rows: [
          {
            subject: 'Tingkat 0 · Interpreter VBC',
            detail: 'Eksekusi bytecode langsung melalui verum run --tier interpret',
            mechanism: 'Iterasi cepat, mode skrip, diagnostik runtime, dan perekaman tabel CBGR',
            badge: 'Interpreter',
            tone: 'info',
          },
          {
            subject: 'Tingkat 1 · LLVM AOT',
            detail: 'Kompilasi asli melalui verum build / verum run --tier aot',
            mechanism: 'VBC diturunkan langsung ke LLVM IR; invarian tanpa libc di luar ABI macOS',
            badge: 'AOT Asli',
            tone: 'success',
          },
          {
            subject: 'Verifikator Formal & Kernel Bukti',
            detail: 'Tipe refinement, kontrak requires/ensures, taktik, pemeriksa verum-native/1',
            mechanism: 'Pemeriksa ganda substitusi + NbE dan penyelesaian kewajiban berbasis solver',
            badge: 'Formal',
            tone: 'warning',
          },
          {
            subject: 'verum diff-tiers',
            detail: 'Penilaian paritas diferensial antara interpreter dan biner asli',
            mechanism: 'Menjalankan kedua tingkat dan keluar dengan kode 3 jika ada perbedaan teramati',
            badge: 'Gerbang Paritas',
            tone: 'default',
          },
        ],
      },
      {
        id: 'abi',
        label: 'Target AOT tanpa libc',
        summary:
          'Biner AOT yang dihasilkan menurunkan primitif pustaka standar melalui intrinsik VBC langsung ke ABI OS target — tidak pernah melalui lapisan C/C++ buatan sendiri atau libc terbundel.',
        columns: ['Platform target', 'Kontrak batas OS', 'Ketergantungan'],
        rows: [
          {
            subject: 'Linux (x86_64 / aarch64)',
            detail: 'Antarmuka kernel langsung melalui instruksi syscall / svc #0 sebaris',
            mechanism: 'Tanpa ketergantungan glibc, musl, atau runtime awal C pada keluaran AOT',
            badge: 'Syscall Langsung',
            tone: 'success',
          },
          {
            subject: 'macOS (Darwin)',
            detail: 'Batas ABI sistem terdokumentasi melalui libSystem.B.dylib',
            mechanism: 'Kernel Apple mewajibkan titik masuk libSystem alih-alih jebakan syscall mentah',
            badge: 'ABI libSystem',
            tone: 'info',
          },
          {
            subject: 'Windows',
            detail: 'Hanya titik masuk Win32 dan NT asli',
            mechanism: 'kernel32.dll + ntdll.dll tanpa MSVC CRT maupun UCRT',
            badge: 'Win32 / NT',
            tone: 'info',
          },
          {
            subject: 'FreeBSD & Embedded',
            detail: 'Syscall langsung di FreeBSD; target bare-metal tanpa OS untuk sistem tertanam',
            mechanism: 'Target triple dibaca dari modul LLVM, bukan dari gerbang cfg host',
            badge: 'Bare / Syscall',
            tone: 'success',
          },
        ],
      },
      {
        id: 'contexts',
        label: 'Konteks vs properti komputasi',
        summary:
          'Injeksi dependensi dan pelacakan efek samping adalah dua sumbu ortogonal dalam tanda tangan fungsi Verum: Konteks runtime (using/provide) menjaga dependensi tetap eksplisit tanpa status global tersembunyi, sementara Properti Komputasi bekerja saat kompilasi dengan biaya runtime nol.',
        columns: ['Sumbu', 'Sintaks & semantik', 'Fase'],
        rows: [
          {
            subject: 'Sistem Konteks (DI)',
            detail: 'context Database { ... }, provide Database = ..., using [Database, Logger]',
            mechanism: 'Injeksi dependensi runtime eksplisit yang diteruskan melintasi batas pemanggilan',
            badge: 'DI Runtime',
            tone: 'info',
          },
          {
            subject: 'Properti Komputasi',
            detail: 'Himpunan Pure, IO, Async, Fallible, Mutates yang disimpulkan pada tipe fungsi',
            mechanism: 'Analisis statis saat kompilasi tanpa representasi pada runtime',
            badge: 'Kompilasi · 0 ns',
            tone: 'success',
          },
          {
            subject: 'Bentuk Arsitektur (ATS-V)',
            detail: 'Deklarasi dan audit @arch_module(foundation, stratum, lifecycle)',
            mechanism: 'Mendeklarasikan kapabilitas yang diizinkan, batas, dan kematangan bukti',
            badge: 'Audit Statis',
            tone: 'warning',
          },
        ],
      },
    ],
  },
};
