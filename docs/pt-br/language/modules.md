---
sidebar_position: 13
title: Módulos
description: "Documentação do Verum: Módulos."
locale: "pt-br"
canonicalId: "language/modules"
canonicalSha256: "d338e9cce382e97a"
slug: "/pt-br/docs/language/modules"
---

# Módulos {#modules}

Por padrão, os caminhos de módulos em Verum seguem a estrutura de diretórios: cada arquivo `.vr` é um módulo;
cada diretório que contém `mod.vr` é um módulo; as importações são explícitas
com `mount`.

## Arquivo = módulo {#file-module}

```
src/
├── main.vr           // módulo `my_cog.main` (entrada da aplicação)
├── lib.vr            // módulo `my_cog.lib`
├── util.vr           // módulo `my_cog.util`
├── http/
│   ├── mod.vr        // módulo `my_cog.http`
│   ├── client.vr     // módulo `my_cog.http.client`
│   └── server.vr     // módulo `my_cog.http.server`
```

O nome do cog no manifesto fornece o prefixo do espaço de nomes. Hifens tornam-se
sublinhados. Um arquivo contribui com seu nome-base, a menos que se chame `mod.vr`, caso
em que o diretório envolvente fornece o caminho do módulo. A função de entrada
é verificada no módulo de seu próprio arquivo, com as mesmas regras de visibilidade
que seus irmãos. [Acompanhe um exemplo de dois arquivos](/pt-br/docs/getting-started/project-structure#mounting-modules).

Defina `my_cog.http` em `src/http.vr` ou em `src/http/mod.vr`. Se ambos os arquivos definirem esse módulo, `verum check` e `verum run` interrompem a execução com o erro `E_MODULE_PATH_COLLISION`. Mantenha apenas uma definição ou mova a outra para um caminho de módulo diferente.

Uma declaração explícita e totalmente qualificada `module` fornece o espaço de nomes
declarado do arquivo. O arquivo de entrada usa essa identidade de forma consistente para importações e
coerência de protocolos. Ele não pode substituir outra fonte carregada sob a
mesma identidade de módulo declarada.

A verificação de tipos de código-fonte usa as mesmas regras para a biblioteca padrão e para o código do
projeto. Colocar um arquivo sob `core/`, incluindo um diretório com `mod.vr`,
não suprime erros de tipo nem aceita métodos e campos não resolvidos.
Dependências devem ser resolvidas para suas declarações antes que seus usos possam ser
verificados. Uma verificação bem-sucedida de um arquivo-fonte não estabelece que todo um
arquivo da biblioteca tenha sido compilado e validado.

## `mount` — importação {#mount-import}

Um `mount` nomeado seleciona declarações de um módulo. Em um cog chamado
`my-project`, `mount my_project.model.{read};` torna a função `read` do modelo
disponível para o chamador. Importar uma função com `mount` também preserva os
tipos em sua assinatura. Esses tipos são resolvidos no arquivo que declara a
função, inclusive por meio dos próprios `mount`s desse arquivo. Um tipo com o mesmo nome no
chamador não pode substituir o tipo de retorno.

Módulos de usuário recebem um `mount core.prelude.*;` implícito privado. Isso fornece
nomes como `Result` tanto no arquivo de entrada quanto nos módulos importados do projeto
sem reexportá-los. Para desabilitar o `mount` implícito em um arquivo, coloque
`@no_implicit_prelude` diretamente no cabeçalho do módulo:

```verum
@no_implicit_prelude
module example;

fn answer() -> Int { 42 }
```

`mount`s explícitos continuam valendo nesse módulo. Para outros itens da biblioteca, importe
a declaração a partir de seu módulo proprietário. Um glob como `mount core.*;`
solicita as exportações de toda a raiz e pode aumentar substancialmente o
trabalho de compilação.

O verificador empacotado também consegue resolver algumas constantes públicas do arquivo fora
do prelúdio. Por exemplo, `fn main() { print(WAL_MAGIC_LE); }` verifica sem
um `mount`. Use um `mount` nomeado quando uma dependência precisar ser explícita. Olhar apenas
para a lista de `mount`s de um arquivo pode deixar escapar esses nomes ambientes.

## Visibilidade {#visibility}

Constantes associadas definidas em código-fonte mantêm seu tipo declarante e sua visibilidade
através de importações e vinculações renomeadas. Importar um tipo não expõe suas
constantes privadas. Um valor local que compartilha o nome de um tipo tem precedência;
o acesso a membros passa então a usar esse valor em vez do construtor de tipo.

Cada [campo de registro](/pt-br/docs/language/types#field-visibility) tem sua própria visibilidade. Um
alias de tipo ou de módulo e um valor retornado por uma fábrica preservam as permissões de campo
originais. O compilador resolve um caminho relativo em `pub(in path)` a partir do
módulo declarante.

Modificadores de visibilidade aplicam-se a declarações individuais. `public` e `pub`
são grafias equivalentes; uma declaração sem marcador é privada. A gramática também
aceita formas públicas restritas, `internal`, `protected` e `private` explícito.

O verificador de acesso a módulos atual aplica estas regras quando um item exportado
chega até ele:

| Modificador | Regra no verificador de acesso a módulos |
|-------------|------------------------------------------|
| (nenhum) ou `private` | Apenas no módulo definidor. |
| `pub(super)` | Apenas no módulo pai imediato; não concede acesso a irmãos nem a ancestrais mais distantes. |
| `pub(in path)` | No módulo nomeado e em sua subárvore. |
| `pub(cog)` | Em módulos do mesmo cog. |
| `public` ou `pub` | Em qualquer módulo. |
| `internal` | Apenas no módulo definidor na implementação atual. |
| `protected` | Apenas no módulo definidor na implementação atual. |

**Limitação de implementação:** `internal` é analisado como um modificador distinto,
não como um alias de `pub(cog)`. Embora expresse a visibilidade pretendida dentro
do cog, o verificador de módulos não lhe concede o mesmo acesso que `pub(cog)`.
Da mesma forma,
`protected` não concede acesso a submódulos nem a tipos implementadores por meio
dessa verificação. Consulte o
[analisador sintático de visibilidade](https://github.com/verum-lang/verum/blob/main/crates/verum_fast_parser/src/decl.rs),
o [modelo de declarações](https://github.com/verum-lang/verum/blob/main/crates/verum_ast/src/decl.rs)
e o [`VisibilityChecker`](https://github.com/verum-lang/verum/blob/main/crates/verum_modules/src/visibility.rs).

:::caution{title="A visibilidade de importação não é uniforme entre os caminhos do compilador"}

A extração comum de exportações de código-fonte preserva declarações restritas e suas
políticas de acesso. Importações nomeadas e importações diretas com curinga aplicam essas políticas
ao módulo importador: um auxiliar `public(cog)` fica disponível dentro de seu cog e
permanece inacessível a partir de outro cog. Importar uma função pública não
traz as funções privadas de seu módulo para o escopo de nomes simples do chamador.

Bibliotecas compiladas também preservam o escopo declarado de tipos nominais e aliases de
tipo. Um irmão sob `core` pode nomear um tipo `public(in core)` por seu
caminho qualificado ou importá-lo com `mount` sob um alias local. Um módulo fora de `core`
recebe um erro de visibilidade ou de importação para qualquer uma das duas formas.

O compilador usa essa extração que preserva declarações para dependências de cogs em
código-fonte e registro de módulos entre arquivos. Um caminho separado de carregamento de arquivos de projeto coloca
declarações que de outra forma não seriam públicas em sua tabela de exportações como públicas. Consequentemente,
aceitar uma importação por um caminho não garante que auxiliares privados
permaneçam ocultos em todos os caminhos de compilação. Essas são limitações da implementação
atual.

Os limites relevantes são
[`extract_exports_with_policy`](https://github.com/verum-lang/verum/blob/main/crates/verum_modules/src/exports.rs),
o [carregamento de dependências e arquivos de projeto](https://github.com/verum-lang/verum/blob/main/crates/verum_compiler/src/pipeline/loading.rs)
e o [registro entre arquivos](https://github.com/verum-lang/verum/blob/main/crates/verum_compiler/src/pipeline/cross_file.rs).

Há também um fallback separado de resolução de nomes no
[gerador de código](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/codegen/mod.rs):
uma busca qualificada que falha pode vincular um nome simples em seu lugar. Um aviso `[mount-fallback]`
identifica essa rota. Uma chamada bem-sucedida por meio dela não é evidência
de que o caminho de módulo escrito ou sua visibilidade tenham sido respeitados.

:::

## Coerência de protocolos {#protocol-coherence}

Para qualquer `implement P for T`, pelo menos um entre `P` ou `T` deve ser definido
no cog que fornece a implementação. Essa é a **regra dos órfãos** (*orphan rule*).
Sem ela, dois cogs poderiam ambos fornecer um `implement Display for
ThirdPartyType`, e usuários a jusante teriam ambiguidade sobre qual
instância chamar.

O `CoherenceChecker` do Verum verifica quatro garantias em tempo de compilação sob
`[protocols].coherence` (`strict` por padrão, com `lenient` e
`unchecked` disponíveis):

1. **Órfãos** — a regra de colocalização de `P`/`T` acima. Atualmente, uma
   implementação órfã sem sobreposição emite um aviso `[coherence]`
   em vez de falhar a compilação.
2. **Detecção de sobreposição** — dois blocos `implement` que podem se aplicar ao mesmo
   tipo concreto sem `@specialize` são rejeitados com `error<E405>`
   no modo padrão `strict` (e rebaixados a avisos em
   `lenient`).
3. **Verificação de especialização** — um `implement<T: A> P for List<T>`
   e um `implement<T: A + B> P for List<T>` mais específico formam uma
   hierarquia bem-fundada; diamantes são sinalizados.
4. **Detecção de conflitos entre cogs** — quando dois cogs de dependência fornecem
   ambos implementações, o vinculador sinaliza o conflito em vez de escolher
   silenciosamente uma delas.

Se você precisar estender um tipo externo com um protocolo externo, envolva o
tipo em um newtype:

```verum
mount third_party.some.Foreign;
mount third_party.other.Protocol;

type MyWrapper is (Foreign);

implement Protocol for MyWrapper {
    /* ... */
}
```

## Reexportações {#re-exports}

```verum
public mount .self.internal.Tool;    // torna `Tool` parte da API deste módulo
public mount .self.util.*;            // reexporta tudo que é público em `util`
```

Reexportações permitem construir uma API pública plana a partir de uma estrutura
interna mais profunda.

Uma reexportação mantém a identidade original do tipo nominal, incluindo seus parâmetros
genéricos. Na compilação de código-fonte VBC, um `mount` de espaço de nomes ou alias de espaço de nomes
pode qualificar um tipo exposto por meio dessa API pública. Renomear a importação não
altera o tipo nem torna pública uma declaração privada. Um tipo exportado ausente ou
ambíguo é rejeitado mesmo que outro módulo declare o mesmo
nome curto. Os metadados da biblioteca preservam o módulo declarante canônico através de
importações nomeadas, importações com curinga e cadeias de reexportação. Recarregar uma declaração
usa essas vinculações em vez de resolver seus nomes de tipo no chamador. Uma
reexportação explícita não resolvida não pode ser substituída por um tipo de mesmo nome vindo de uma
segunda importação com curinga. As limitações de visibilidade específicas do carregador acima continuam
valendo.

Um glob — seja importado com `mount` ou reexportado — carrega os
tipos, protocolos, constantes e funções livres públicos do alvo:

* `mount core.prelude.*` e depois `range(0, 5)` — funciona;
* `mount core.base.iterator.*` e depois `range(0, 5)` — funciona;
* `mount core.text.format.*` e depois `println_empty()` — funciona.

As limitações de visibilidade específicas do carregador documentadas acima continuam valendo.

## Usando um nome sem importá-lo {#using-a-name-without-mounting-it}

Um caminho totalmente qualificado é uma expressão, portanto um nome pode ser usado uma única vez
sem ser trazido para o escopo:

```verum
print(core.hash.crypto.sha256.OUTPUT_SIZE);   // 32
```

Essa é a mesma resolução que `mount` realiza, executada para aquela única
ocorrência: o módulo é carregado e o item resolvido exatamente como um
`mount` faria, mas o nome curto **não** permanece vinculado depois. Escrever
`core.a.b.NAME` uma vez não torna `NAME` visível na linha seguinte — para
isso, importe-o com `mount`.

Prefira `mount` quando um nome for usado mais de uma vez; a forma qualificada
justifica-se quando uma única referência forçaria uma importação
que pareceria uma dependência que o arquivo na verdade não possui.

Ambas as grafias carregam os mesmos módulos e compilam no mesmo tempo, portanto
a escolha diz respeito apenas à legibilidade.

```verum
mount core.base.iterator.*;

fn main() {
    let r = range(0, 5);      // uma função livre, no escopo pelo glob
    let e: Range<Int> = r;    // um tipo, da mesma forma
}
```

Métodos inerentes (`List.push`) não são nomes no nível do módulo e nunca são
introduzidos por um `mount` — eles são alcançados por meio de seu receptor.

## Itens no nível do módulo {#module-level-items}

Os seguintes itens são válidos no escopo de módulo:

- `type T is ...` — definições de tipo.
- `fn ...` — funções.
- `const X: T = v;` — constantes.
- `static X: T = v;` — estáticas (exigem `unsafe` para `mut`).
- `implement ...` — implementações de protocolos.
- `module M { ... }` — submódulos em linha.
- `extern "C" { ... }` — declarações de FFI.
- `context ...` — definições de contexto.
- `mount ...` — importações.
- `public mount ...` — reexportações.

## Módulos cíclicos {#cyclic-modules}

`mount` cíclico é permitido — o compilador resolve ciclos por meio de
raciocínio sobre a ordem de declarações e elaboração postergada. O limite
prático é que definições cíclicas de **tipos** exigem uma indireção
(`Heap<T>` ou `Shared<T>`) para quebrar o ciclo de tamanho infinito:

```verum
type Tree is
    | Leaf
    | Node { left: Heap<Tree>, right: Heap<Tree>, value: Int };
```

Quando um ciclo não pode ser resolvido, o diagnóstico inclui uma lista ranqueada
de **estratégias de quebra** extraída do grafo de dependências real:

| Estratégia          | O que o compilador sugere fazer |
|---------------------|---------------------------------|
| `ExtractInterface`  | Elevar um protocolo compartilhado para um novo módulo do qual ambos os lados dependam. |
| `InvertDependency`  | Passar um callback ou provedor em vez de importar diretamente. |
| `LazyInit`          | Adiar a inicialização para um auxiliar de primeiro uso. |
| `MergeModules`      | Fundir dois módulos fortemente acoplados em um só. |
| `MoveItems`         | Realocar os itens problemáticos para quebrar a aresta. |
| `RuntimeDependency` | Aceitar o ciclo com despacho em tempo de execução (dyn / `@injectable`). |

As estratégias são ranqueadas de 1 a 4 quanto à complexidade de refatoração (`MoveItems` é 1;
`LazyInit` e `MergeModules` são 2; `ExtractInterface` e
`InvertDependency` são 3; `RuntimeDependency` é 4) para que você possa escolher a
opção mais barata que se adeque ao caso.

## Módulos condicionais {#conditional-modules}

Módulos podem ser condicionados por atributos `@cfg`; o carregador ignora módulos
condicionados cujo predicado é avaliado como falso e nem sequer os analisa
sintaticamente, mantendo o grafo de dependências mínimo.

```verum
@cfg(feature = "gpu")
module gpu_backend;

@cfg(target_os = "linux")
module linux_specific;

@cfg(all(feature = "async", not(runtime = "embedded")))
module async_runtime;
```

Use isso para backends opcionais, código específico de plataforma e
implementações específicas de nível de tempo de execução sem ruído no estilo IFDEF.

## Perfis de linguagem {#language-profiles}

Todo cog escolhe um **perfil** que restringe quais recursos da linguagem e
padrões de verificação se aplicam. O perfil é declarado sob `[language]`
em `Verum.toml` (também aceitando a forma legada em minúsculas `verum.toml`) e
propaga-se para todos os módulos do cog.

| Perfil        | `unsafe` | Padrão de verificação | Alvo típico |
|---------------|----------|-----------------------|-------------|
| `application` | proibido por padrão | verificações em tempo de execução + refinamentos | serviços, ferramentas CLI, aplicações |
| `systems`     | permitido | verificações em tempo de execução + refinamentos | alocadores, drivers, motores |
| `research`    | proibido por padrão | verificação formal habilitada | tipos dependentes, código intensivo em provas (`cubical`, `hott`) |

Alvos bare-metal e sem tempo de execução são configurados separadamente por meio de
configurações de alvo/tempo de execução e atributos de compilação condicional como
`@cfg(runtime = "embedded")`, em vez de um quarto valor de perfil em `[language]`.

## Carregamento incremental e paralelo {#incremental-and-parallel-loading}

O carregador de módulos mantém em cache as fontes analisadas; a análise do compilador rastreia separadamente
dependências entre módulos e hashes de itens. A compilação da biblioteca padrão pode verificar
módulos-fonte independentes com um pool limitado de trabalhadores, selecionado por
`verum stdlib precompile --threads N`. Cada fonte selecionada deve passar antes da
emissão do arquivo, e os diagnósticos finais preservam a ordem do código-fonte.

Esses são estágios distintos: carregamento paralelo não implica execução paralela
de todos os passos do compilador nem um ganho de velocidade fixo. Consulte
[compilação incremental](/pt-br/docs/architecture/incremental-compilation) para limites de
cache, controles de trabalhadores e criação de perfis.

## Privacidade é por item, não por arquivo {#privacy-is-by-item-not-by-file}

`public` marca a API exportada pretendida de uma declaração. O módulo também precisa
ser resolvido e o item precisa alcançar sua tabela de exportações. Consulte as
[limitações de visibilidade](#visibility) para as diferenças atuais entre
importações de código-fonte e carregamento de arquivos de projeto; um modificador isoladamente não garante
que todo caminho de acesso qualificado imponha o mesmo limite.

## `cog` — o pacote {#cog-the-package}

Um cog é a unidade de distribuição. Cogs são descritos em `Verum.toml`
(também aceitando a forma legada em minúsculas `verum.toml`); consulte
**[Pacotes cog](/pt-br/docs/tooling/cog-packages)** e
**[Referência do verum.toml](/pt-br/docs/reference/verum-toml)**.

Em um caminho qualificado, `cog` inicia na raiz do pacote atual.
Por exemplo, `cog.api` nomeia seu item `api`. Um `cog` isolado em uma expressão de
valor lê a vinculação local com esse nome, portanto `&cog` toma uma referência a ela.
A mesma distinção aplica-se a um `super` isolado e a um caminho que inicia no
módulo pai, como `super.api`.

## Nomes de módulos reservados {#reserved-module-names}

- `core` — a biblioteca padrão embutida.
- `std` — um alias para `core` em tempo de compilação.
- `meta` — a biblioteca padrão em tempo de compilação.
- `intrinsics` — intrínsecos do compilador.

Esses nomes não podem ser sombreados.

## Avisos de sombreamento e descontinuação {#shadowing-and-deprecation-warnings}

| Código | Significado |
|--------|-------------|
| W001 | `PreludeShadowing` — uma declaração local sombreia um item do prelúdio com o mesmo nome |
| W002 | `UnusedImport` — a importação não coloca nada em uso |
| W003 | `GlobImportShadowing` — o mesmo nome chega a partir de dois `mount`s com glob |
| W004 | `DeprecatedItem` — o item importado está marcado com `@deprecated` |
| W005 | `SelfShadowing` — uma definição sombreia outra com o mesmo nome em um escopo externo |
| W006 | `ModuleNameCollision` — um nome de módulo é declarado tanto por um arquivo quanto em linha |

Cada código pode ser suprimido individualmente com `@allow(W0NN)` no
módulo ou item em questão.

## Veja também {#see-also}

- **[Ferramentas → pacotes cog](/pt-br/docs/tooling/cog-packages)** — como
  módulos mapeiam para a unidade de distribuição.
- **[Referência → verum.toml](/pt-br/docs/reference/verum-toml)** — declaração de
  perfil, portas de recursos, sintaxe de dependências.
- **[Arquitetura → compilação incremental](/pt-br/docs/architecture/incremental-compilation)**
  — a arquitetura de cache e carregamento paralelo.
- **[Guia prático → adicionando verificação](/pt-br/docs/cookbook/adding-verification)**
  — contratos de refinamento entre módulos.
