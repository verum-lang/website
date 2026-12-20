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
            mechanism: 'Подвійна перевірка (підстановка + NbE) і розвантаження зобов’язань у солверах',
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
};
