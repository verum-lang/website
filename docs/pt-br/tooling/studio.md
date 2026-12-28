---
sidebar_position: 4
title: Verum Studio
description: Uma área de trabalho gráfica no navegador para edição Verum local e em nós remotos, depuração interativa de VBC, Proof Infoview, promoção de CBGR, checkpoints e colaboração com agentes sob revisão.
locale: "pt-br"
canonicalId: "tooling/studio"
canonicalSha256: "87516fbf362d7ece"
slug: "/pt-br/docs/tooling/studio"
---

# Verum Studio {#verum-studio}

O Verum Studio abre uma área de trabalho no seu navegador. Edite código-fonte
Verum, execute um script, verifique um módulo ou verifique um teorema ou
contrato de função finita mantendo o código-fonte e os resultados visíveis ao
mesmo tempo. Para um tour visual com capturas lado a lado nos temas Dark e
Light, consulte a **[visão geral do Verum Studio](/pt-br/studio)**.

<StudioShot view="workspace" hydrate="visible" locale="pt-br" />

## Tour de 5 minutos pelo Studio {#five-minute-studio-tour}

Novo no Verum Studio? Siga estas cinco etapas para ir do lançamento à depuração ao vivo e à inspeção de provas:

1. **Iniciar:** execute `verum studio ./my-project` (ou o autônomo `verum-studio --workspace ./my-project`) e abra a URL com token `http://127.0.0.1:<port>/#<token>` impressa no seu terminal.
2. **Editar e verificar:** abra qualquer arquivo `.vr` na árvore do workspace; diagnósticos, tipos no hover e autocompletar executam sobre o índice compartilhado do compilador e do LSP.
3. **Executar ou depurar VBC:** acione Run para transmitir stdout/stderr no painel de saída, ou defina um ponto de interrupção na margem e inicie o depurador interativo de VBC para inspecionar quadros e variáveis locais.
4. **Inspecionar provas e CBGR:** posicione o cursor em um `theorem`, contrato `requires`/`ensures` ou referência para visualizar obrigações do Proof Infoview e dicas de promoção de nível CBGR lado a lado.
5. **Criar checkpoint e revisar:** capture um checkpoint do workspace antes de grandes refatorações ou edições de agentes sob revisão e, em seguida, compare ou restaure diretamente pelo painel de checkpoints.

## Iniciar uma área de trabalho {#start-a-workspace}

Compile o host autônomo do Studio e o worker de prova de código-fonte a partir
do repositório Verum:

```bash
cargo build --release -p verum_workbench -p verum_source_proof
mkdir -p experiments
target/release/verum-studio --workspace ./experiments \
  --verum /path/to/verum \
  --proof ./target/release/verum-source-replay
```

Abra a URL impressa pelo processo. A URL contém a credencial da sessão;
mantenha-a privada. Os recursos do editor vêm empacotados, portanto a edição e
a execução local não precisam de CDN nem de um serviço Node.js em execução. Para
hospedar o Studio em um nó remoto de desenvolvimento, compilação ou GPU, passe
`--host` e `--port` (consulte
[Hospedagem local e em nós remotos](#local-and-remote-node-hosting) abaixo).

Sem um token, o Studio exibe uma página de conexão. A área de trabalho só abre
depois que o servidor aceita a credencial; a tecla Escape não ignora essa etapa.
O token é armazenado na aba atual do navegador e verificado em cada requisição
à API. Um acesso de sessão rejeitado bloqueia a área de trabalho novamente,
preservando seu rascunho no editor.

Compilações da CLI que contêm o Studio também oferecem `verum studio [WORKSPACE]`,
com `verum playground` como alias. Use `--codex` ou `--agy` para selecionar o
executável do provedor local e `--proof` para selecionar o worker de prova de
código-fonte. O Studio procura os nomes padrão dos executáveis em `PATH`.

### Hospedagem local e em nós remotos {#local-and-remote-node-hosting}

Tanto `verum studio [WORKSPACE]` (alias `verum playground`) quanto o binário
autônomo `verum-studio` oferecem suporte a sessões locais em um único host,
bem como à hospedagem em servidores remotos de desenvolvimento, compilação ou
GPU:

| Opção de CLI | Variável de ambiente | Padrão | Finalidade |
| --- | --- | --- | --- |
| `--host <IP_OR_HOST>` | `VERUM_STUDIO_HOST` | `127.0.0.1` | IP ou nome de host da interface de associação (`127.0.0.1`, `::1`, `0.0.0.0`, `::` ou um IP específico de LAN / WireGuard / Tailscale). |
| `--port <PORT>` | — | `0` | Porta TCP de escuta explícita para nós remotos, proxies reversos ou contêineres (`0` seleciona uma porta disponível). |
| `--public-origin <ORIGIN>` (repetível) | `VERUM_STUDIO_PUBLIC_ORIGIN` (separada por vírgula) | *(nenhuma)* | Fixa cabeçalhos `Host` e `Origin` permitidos atrás de um proxy reverso HTTPS (por exemplo, `https://studio.node1.example.com`). |
| `--token <TOKEN>` | `VERUM_STUDIO_TOKEN` | *(gerado)* | Token de sessão pré-compartilhado opcional (`>= 24` caracteres imprimíveis sem espaços). Quando omitido, o Studio gera um novo token CSPRNG de 256 bits na inicialização. |

Por padrão, o Studio associa-se a `127.0.0.1` com proteção estrita contra
DNS-rebinding e aceita tanto `127.0.0.1:<port>` quanto `localhost:<port>`, o
que funciona diretamente por encaminhamento de portas SSH.

**1. Encaminhamento de portas SSH (associação padrão de loopback):**

```bash
# No nó remoto
verum studio /srv/project --port 7788

# Na sua máquina local
ssh -L 7788:127.0.0.1:7788 user@remote-node
```

Abra a URL impressa `http://127.0.0.1:7788/...` (ou `http://localhost:7788/...`)
no seu navegador local.

**2. Associação direta a interface WireGuard ou Tailscale:**

```bash
verum studio /srv/project \
  --host 100.64.0.12 \
  --port 7788
```

Quando associado a um IP específico não loopback sem `--public-origin`, o
Studio fixa `Host` nessa interface e exige que os cabeçalhos `Origin` do
navegador correspondam ao mesmo host e à mesma porta.

**3. Proxy reverso HTTPS (nginx, Caddy, Traefik, Tailscale Serve):**

```bash
verum studio /srv/project \
  --host 127.0.0.1 \
  --port 7788 \
  --public-origin https://studio.node1.example.com \
  --token "$VERUM_STUDIO_TOKEN"
```

O Studio fixa tanto `Host` quanto `Origin` às origens públicas declaradas e
envia `X-Accel-Buffering: no` automaticamente no fluxo de Server-Sent Events
(`GET /events`) para que proxies reversos entreguem atualizações ao vivo sem
buffering.

**4. Associação a interface curinga (`0.0.0.0` ou `::`) para contêineres ou nós remotos:**

```bash
verum studio /srv/project \
  --host 0.0.0.0 \
  --port 7788 \
  --token "$VERUM_STUDIO_TOKEN"
```

Quando associado a um endereço curinga sem `--public-origin`, o Studio aceita
qualquer cabeçalho `Host` sintaticamente válido, desde que o `Origin` do
navegador corresponda ao mesmo host e à mesma porta. Adicione `--public-origin`
sempre que quiser restringir `Host` e `Origin` a endpoints públicos específicos.
Na inicialização, o Studio imprime a URL de acesso com token
(`http://<bind>/#<token>`, ou `<public-origin>/#<token>` junto com
`Listening on: http://<bind>`) e emite um lembrete de transporte em modo remoto
quando associado além de loopback.

:::caution{title="Limites de segurança e execução"}
A autenticação com token Bearer em tempo constante é obrigatória em toda
requisição `/api` e `/events`, e requisições CSRF entre origens são rejeitadas.
O Studio usa HTTP simples no listener associado: sempre encerre a criptografia
de transporte por meio de um proxy reverso HTTPS, WireGuard, Tailscale ou túnel
SSH ao expor o Studio além de loopback. Os programas enviados executam com as
permissões de sistema operacional da conta do host remoto — abra e execute
apenas código em que você confia. Os orçamentos externos de tempo real e de
saída são limites de recursos, não uma sandbox de sistema operacional. A edição
colaborativa multiusuário não é suportada.
:::

## Organizar sua área de trabalho {#arrange-your-workspace}

As setas nos cabeçalhos dos painéis recolhem o Explorador e o Colaborador em
trilhos estreitos com o status de arquivos e agentes, e Resultados em uma faixa
de resumo. Selecione um trilho ou a seta de Resultados para restaurá-lo. Arraste
um divisor para redimensionar um painel; com o divisor em foco, use as teclas de
seta, Home ou End, ou Enter para recolher. Os tamanhos dos painéis e as
preferências de recolhimento são salvos neste navegador.
O cabeçalho oferece a paleta de comandos, alternadores de painéis, troca de tema
e Configurações. Passe o cursor sobre um ícone de ação ou foque-o com o teclado
para ver seu rótulo. O botão de tema alterna diretamente entre Sistema, Claro e
Escuro; Sistema acompanha a preferência do seu sistema operacional.

O Studio preserva espaço para o editor conforme a janela estreita. Expandir um
painel lateral dá prioridade a ele quando os dois painéis laterais não cabem. Em
telas pequenas, use a navegação inferior para alternar entre painéis. Em
janelas baixas, expandir Resultados usa a área central; recolhê-lo retorna ao
editor. As barras de rolagem permanecem discretas em repouso e aparecem durante
a interação.

O editor oferece uma **barra de múltiplas abas** para manter vários arquivos da
área de trabalho abertos simultaneamente, além de controles de **tamanho da
fonte** e **ligaduras de programação** em **Configurações** (salvos por navegador
junto com as escolhas de layout de painéis e tema).

## Comandos de teclado {#keyboard-commands}

<StudioShot view="commands" hydrate="visible" locale="pt-br" />

Abra a **Paleta de comandos** com Command/Ctrl + Shift + P ou pelo ícone no
cabeçalho. Pesquise pelo nome traduzido do comando ou pelo identificador estável
do comando, use Cima/Baixo para selecionar e Enter para executar. Escape fecha
a paleta e restaura o foco. Comandos indisponíveis permanecem visíveis, mas não
podem ser executados. Os comandos da paleta e os botões da barra de ferramentas
usam as mesmas ações e verificações de disponibilidade.

| Ação | Atalho padrão |
| --- | --- |
| Paleta de comandos | Command/Ctrl + Shift + P |
| Atalhos de teclado | F1 |
| Configurações | Command/Ctrl + Vírgula |
| Encontrar um arquivo do projeto | Command/Ctrl + P |
| Alternar Explorador | Command/Ctrl + B |
| Alternar Colaborador | Command/Ctrl + Shift + B |
| Alternar Resultados | Command/Ctrl + J |
| Focar editor / colaborador / resultados | Alt + 1 / 2 / 3 |
| Salvar código-fonte | Command/Ctrl + S |
| Executar código-fonte, com o editor em foco | Command/Ctrl + Enter |
| Verificar módulo, com o editor em foco | Command/Ctrl + Shift + Enter |
| Verificar uma declaração, com o editor em foco | Alt + Shift + Enter |
| Localizar no código-fonte | Command/Ctrl + F |
| Busca na área de trabalho | Command/Ctrl + Shift + F |
| Ir para linha | Alt + G |
| Ir para definição | F12 |
| Espiar definição | Alt + F12 |
| Ir para implementação | Alt + Shift + F12 |
| Encontrar todas as referências | Shift + F12 |
| Símbolos do documento / Símbolos da área de trabalho | Command/Ctrl + Shift + O / Alt + Shift + O |
| Hierarquia de chamadas | Alt + Shift + H |
| Mostrar tipo e documentação | Command/Ctrl + Shift + Espaço |
| Navegar para trás / para frente | Ctrl + F12 / Ctrl + Shift + F12 |
| Próximo / anterior diagnóstico no editor | F8 / Shift + F8 |
| Renomear símbolo entre arquivos | F2 |
| Formatar documento | Alt + Shift + F |
| Solicitar autocompletar | Ctrl + Espaço |
| Alternar ponto de interrupção | F9 |
| Depurador continuar / avançar / entrar / sair / parar | F5 / F10 / F11 / Shift + F11 / Shift + F5 |
| Abrir Proof Infoview e mapa de calor CBGR | Alt + Shift + P |
| Inspecionar análise de escape CBGR | Alt + Shift + E |
| Promover referência CBGR segura (`&T` → `&checked T`) | Alt + Shift + C |
| Enviar mensagem ao agente, com o compositor em foco | Command/Ctrl + Enter |

**Mostrar tipo e documentação** abre o mesmo hover de LSP usado pelo mouse,
incluindo assinaturas formatadas e documentação. Pressione Escape para
dispensá-lo. Mover o cursor ou editar o documento fecha o popup do teclado. O
comando também está disponível na paleta e pode ser remapeado.

**Formatar documento** usa a operação compartilhada de formatação LSP do Verum
e o executável Verum configurado. Ele edita o buffer atual sem salvar e cria
uma única etapa de desfazer. Se o documento mudar durante a formatação, o Studio
rejeita o resultado desatualizado. Intervalos inválidos, edições sobrepostas e
edições que dividam um caractere Unicode são rejeitados antes de qualquer
alteração ser aplicada. O formatador mantém os comentários anexados aos mesmos
tokens de código e preserva a grafia dos literais. A ordenação de importações é
ignorada em arquivos que contêm comentários ou tokens multilinha. Uma falha do
formatador informa sua causa e deixa o buffer inalterado.

Abra **Configurações → Atalhos de teclado** ou pressione F1 para pesquisar,
editar ou redefinir combinações. Insira uma combinação como `Mod+Shift+K` ou
`F6` e pressione Enter nesse campo ou selecione o ícone Aplicar. `Mod` acompanha
a plataforma: Command no macOS e Ctrl nos demais sistemas. `Ctrl` e `Meta`
selecionam modificadores explícitos; `Alt` e `Shift` podem qualificar uma
tecla. A pontuação usa nomes físicos de teclas, como `Slash` ou `Comma`. As
combinações seguem posições de teclas entre diferentes layouts de teclado. Uma
combinação vazia desativa o atalho; redefinir restaura o padrão. As combinações
originais do Studio permanecem reservadas após o remapeamento para que não
invoquem inesperadamente uma ação do navegador, como Salvar Página.

Combinações conflitantes do Studio em contextos sobrepostos são rejeitadas. O
editor e o compositor de agente podem compartilhar um atalho porque seus
contextos de entrada são separados. Comandos centrais do editor, incluindo
desfazer, refazer, localizar e autocompletar, participam desse registro; suas
combinações anteriores deixam de ser despachadas após o remapeamento. Seleção de
texto nativa, movimentação do cursor e os demais atalhos de edição do editor
continuam funcionando. Combinações personalizadas têm precedência sobre esses
padrões do editor. Reservas do navegador e do sistema operacional ainda podem
impedir que algumas combinações cheguem à página.

As preferências são armazenadas neste navegador. Dicas de ferramentas e
indicações de atalhos de acessibilidade refletem as combinações ativas.
Diálogos e composição de método de entrada suspendem o despacho da área de
trabalho. Tab move entre controles; use as setas na árvore de arquivos, nas abas
de resultados e nos divisores em foco. Escape seguido de Tab permite sair do
editor sem inserir indentação. Controles locais de árvore e paleta também
respeitam a composição de método de entrada e os modificadores exatos de tecla.
Manter Enter pressionado não abre arquivos repetidamente nem executa comandos da
paleta repetidamente; a navegação por setas pode se repetir. Na árvore, Alt +
Enter abre a revisão de um arquivo alterado e não faz nada para um arquivo
inalterado.

## Navegar por um projeto e revisar alterações {#navigate-a-project-and-review-changes}

A navegação pelo código-fonte mantém locais de arquivo e seleções para esta
sessão. Use os ícones Voltar/Avançar ou seus comandos de teclado para retornar
de definições, diagnósticos e links de arquitetura. As edições remapeiam os
locais dentro do buffer atual. Cancelar uma troca de arquivo preserva o
rascunho e o destino no histórico. Se um arquivo salvo foi alterado
externamente, o Studio abre o código-fonte atual e informa que não restaurou a
seleção obsoleta. Esses comandos podem ser remapeados em **Configurações →
Atalhos de teclado**.

O Explorador carrega diretórios quando você os expande e oferece suporte ao
gerenciamento de arquivos da área de trabalho (**criar**, **renomear** e
**excluir** arquivos e pastas, com confirmação e validação de segurança de
caminho). Subárvores fechadas não exigem uma varredura recursiva inicial. A
expansão de pastas é lembrada por área de trabalho. Use as teclas de seta para
navegar, Esquerda/Direita para recolher ou expandir, Enter para abrir um
arquivo e Home/End para ir à primeira ou à última entrada visível. Digitar um
prefixo de nome de arquivo move o foco dentro da árvore visível. **Recolher
pastas** restaura a visualização raiz.

O filtro de arquivos pesquisa caminhos em todo o projeto, incluindo pastas
fechadas. Após Command/Ctrl + P, digite um caminho e pressione Enter para abrir
o primeiro arquivo correspondente. Baixo/Cima move o foco para a primeira/última
entrada visível da árvore para continuar navegando pelo teclado. Os resultados
mantêm sua hierarquia de pastas. A busca para após 200 correspondências ou
50.000 entradas visitadas e informa o truncamento; refine a consulta para
restringir o resultado. Um único diretório pode conter no máximo 10.000 entradas
expostas. Caminhos ocultos, links simbólicos, `target`, `node_modules` e `llvm`
são excluídos da navegação.

**Alterações** filtra a árvore para alterações do Git, incluindo arquivos
excluídos e não rastreados. As contagens de pastas resumem os descendentes
alterados. Emblemas de dois caracteres mantêm separadamente o status do índice e
da árvore de trabalho do Git: `M` significa modificado, `A` adicionado, `D`
excluído, `R` renomeado e `??` não rastreado; um ponto significa inalterado
daquele lado. Estados de conflito permanecem visíveis. O rodapé distingue um
branch Git, uma área de trabalho sem Git e inspeção Git indisponível.

Selecione um emblema de alteração ou pressione Alt+Enter em um arquivo alterado
para revisá-lo. **Preparado** compara o índice com HEAD; **Árvore de trabalho**
compara os arquivos salvos com o índice. Um arquivo não rastreado mostra seu
texto salvo completo. Rascunhos não salvos no editor têm um ponto separado e não
fazem parte de nenhuma das duas comparações Git. A partir da visualização de
alterações, o Studio oferece suporte a **preparar** (`workspace.git_stage`),
**remover da preparação** (`workspace.git_unstage`) e **fazer commit**
(`workspace.git_commit`) das alterações revisadas diretamente; operações
destrutivas de reset e descarte permanecem fora do Studio.
O status é atualizado automaticamente via eventos ao vivo da área de trabalho
enquanto a página está visível; **Atualizar arquivos** solicita uma atualização
imediata.
A atualização preserva as linhas de arquivo existentes, o foco do teclado e os
botões de revisão de alterações. Se um arquivo em foco desaparecer, o foco se
move para um pai sobrevivente ou uma linha vizinha; uma árvore vazia retorna o
foco ao filtro de arquivos.
O status e os patches do Git descrevem o momento de sua leitura, não um snapshot
atômico do repositório.

### Checkpoints e busca na área de trabalho {#checkpoints-and-workspace-search}

**Busca na área de trabalho** (`Command/Ctrl + Shift + F`) abre um painel
encaixável de busca para pesquisar em arquivos salvos da área de trabalho com
correspondência por expressão regular, correspondência de palavra inteira,
alternadores de diferenciação de maiúsculas/minúsculas e filtros de caminho de
inclusão/exclusão. Selecionar uma correspondência salta diretamente para o
arquivo e a linha.

**Checkpoints** registram um snapshot do estado dos arquivos da área de trabalho
em `.verum-studio/checkpoints/` para que você possa experimentar com segurança
antes de edições amplas ou refatorações:

- `checkpoint.create` captura um snapshot nomeado dos arquivos rastreados da área de trabalho.
- `checkpoint.list` navega pelos checkpoints retidos com carimbos de data/hora e contagens de arquivos.
- `checkpoint.diff` exibe uma prévia ao vivo de diff unificado entre um checkpoint e a área de trabalho atual.
- `checkpoint.restore` reverte os arquivos para o checkpoint e recarrega de forma limpa as abas afetadas abertas no editor.

Edições em múltiplos arquivos (como renomeação entre arquivos com `F2` e
conjuntos de edições verificados de agentes) criam um checkpoint automático antes
da aplicação antes de gravar alterações em disco.

O Studio também mantém um observador do sistema de arquivos conectado ao servidor
de linguagem (`didChangeWatchedFiles`) e envia diagnósticos ao vivo, eventos do
observador, atualizações do Git e notificações de depuração/teste às abas
conectadas por um fluxo autenticado de Server-Sent Events (`GET /events`).

As ferramentas de agente sob revisão `verum_files` e `verum_changes` usam esses
mesmos serviços de diretório, busca por caminho e Git. A descoberta no sistema
de arquivos não estabelece análise do compilador nem cobertura de prova.
Propostas de código-fonte Verum mantêm sua capacidade exclusiva de código-fonte
e verificação de revisão.

Abrir, recarregar ou criar um documento verifica se o rascunho atual não mudou
enquanto uma leitura ou confirmação estava pendente. Se você continuar
digitando, o Studio mantém esse rascunho e anuncia que a transição deve ser
tentada novamente. Salvar um rascunho também preserva edições feitas enquanto a
requisição de salvamento está em trânsito.

## Revisar lint do projeto {#review-project-lint}

<StudioShot view="diagnostics" hydrate="visible" locale="pt-br" />

Abra **Resultados → Diagnósticos** e selecione **Lint do projeto**. O Studio
varre os arquivos-fonte Verum salvos em toda a área de trabalho e aplica a
configuração de lint de cada pacote. Pesquise por caminho de arquivo, regra,
mensagem ou sugestão. Escolha uma severidade para restringir os resultados. A
aba mostra a contagem de correspondências e o total quando um filtro está ativo.
O resumo também mostra quantas correspondências estão na tela e quantos arquivos
o analisador sintático aceitou. Selecione uma ocorrência para abrir sua
localização no código-fonte.

Use aspas duplas para pesquisar uma frase exata dentro de um campo. Você pode
combinar uma frase com palavras separadas. Por exemplo, `main.vr "unused import"`
corresponde ao caminho e à frase na mesma ocorrência. A correspondência ignora
maiúsculas e minúsculas. Uma aspa de abertura agrupa o restante do texto enquanto
você digita.

Pressione **Enter** no campo de busca do projeto para abrir a primeira
ocorrência exibida. **Shift + Enter** abre a última ocorrência exibida. Escolha
**Mostrar mais ocorrências** para incluir o próximo grupo na navegação por
teclado.

Use **Copiar diagnósticos visíveis** ao lado dos filtros do projeto para copiar
as ocorrências exibidas em ordem. **Mostrar mais ocorrências** adiciona as
próximas correspondências ao relatório. Cada entrada inclui a severidade, a
regra, o caminho relativo à área de trabalho e a mensagem, além da linha e
coluna baseadas em um e da **Ação sugerida** quando disponível. O relatório
exclui payloads de edição, hashes de código-fonte e alterações não salvas.
Atualize a inspeção após alterar arquivos-fonte salvos.

Expanda **Arquivos que não puderam ser analisados** para abrir qualquer arquivo
afetado, mesmo quando suas ocorrências estejam filtradas ou em uma página
posterior. Se um arquivo falhou na análise sintática e o relatório não tiver
diagnóstico de analisador para ele, o Studio contabiliza um erro para esse
arquivo. Regras que varrem texto ainda podem relatar outras ocorrências.

**Ação sugerida** mostra a orientação do linter abaixo da mensagem. Quando o
linter também fornece edições, escolha **Revisar edição sugerida** para
inspecionar o texto exato que a regra alteraria. **Aplicar ao editor** cria uma
única edição passível de desfazer. Salve o arquivo quando a alteração estiver
pronta. Se o código-fonte mudou após a inspeção, atualize o relatório antes de
aplicar a edição.

A paleta de comandos expõe **Inspecionar projeto com linter**. Agentes usam
`verum_lint` e clientes de linha de comando usam `verum lint --inspect`. Cada
relatório inclui o SHA-256 do código-fonte e intervalos de edição UTF-16 para
cada arquivo afetado. No relatório JSON, o campo opcional `finding.suggestion`
contém texto simples. Uma ocorrência pode ter uma sugestão sem edições
aplicáveis automaticamente. O servidor de linguagem inclui a sugestão em uma
linha separada da mensagem de diagnóstico.

### Executor de Testes Nativo {#native-test-runner}

O Studio integra um **Executor de Testes Nativo** no painel Resultados para
descobrir e executar suítes `@test` em toda a área de trabalho sem sair do
editor. Filtre testes por nome ou módulo, inspecione o status
aprovado/reprovado/ignorado e os diagnósticos de falha por teste, e salte
diretamente para asserções com falha. Agentes invocam o mesmo executor por meio
de `verum_test`.

## Escolher um idioma da interface {#choose-an-interface-language}

Abra **Configurações** para escolher inglês ou russo e inspecionar o caminho da
área de trabalho, o endereço do servidor e o estado da conexão.
O Studio acompanha inicialmente um idioma suportado pelo navegador e lembra uma
escolha explícita. A troca atualiza a interface, os rótulos de acessibilidade e
a busca do editor sem recarregar a área de trabalho nem descartar rascunhos,
histórico de desfazer ou operações ativas. Código-fonte, diagnósticos do
compilador, relatórios de prova e respostas de agentes mantêm seu texto original.

## Inspecionar uma compilação da biblioteca padrão {#inspect-a-standard-library-build}

Em **Configurações → Relatório da biblioteca padrão**, escolha um log de
compilação local com uma única linha `[stdlib-unavailable]` ou um arquivo JSON
contendo o relatório dessa linha. O navegador lê o arquivo selecionado
localmente. Os totais descrevem a compilação que produziu o relatório. Uma
lista vazia deixa o comportamento em tempo de execução sem testes.

Filtre por qualquer parte de um nome de módulo, função ou operação. A busca
ignora maiúsculas e minúsculas. Os grupos correspondentes se expandem e a
contagem filtrada aparece separadamente dos totais da compilação. Cada entrada
fornece o deslocamento em bytes no código-fonte do módulo usado para aquela
compilação. **Limpar filtro** restaura os grupos anteriores. Escolher outro
relatório atual limpa a busca.

Para comparar compilações, escolha o arquivo mais antigo em **Relatório anterior
(opcional)**. O Studio lista quais operações apareceram, quais desapareceram e
quais permanecem. Ele agrupa chamadas repetidas por módulo, função e operação.
Mover uma chamada para um deslocamento em bytes diferente mantém sua contagem
inalterada.

A comparação abrange ambos os relatórios completos. O campo de busca filtra
apenas o relatório atual. Escolha **Remover relatório anterior** para retornar a
uma única compilação. Uma chamada pode desaparecer quando um módulo sai da
compilação, portanto use um teste separado em tempo de execução para confirmar
que um recurso funciona.

## Explorar um script {#explore-a-script}

O experimento inicial é um script Verum completo:

```verum
#!/usr/bin/env verum
let answer = 6 * 7;
print(answer);
```

Escolha **Executar** para executá-lo pela entrada de script via stdin da CLI.
A saída é `42`. O buffer enviado é executado mesmo que não tenha sido salvo. O
modo script usa a mesma implementação da linguagem e da biblioteca padrão que a
CLI; o Studio não traduz experimentos para outra linguagem.

Abra **Opções de execução** para selecionar o **Modo de código-fonte**, o
orçamento de tempo real e as permissões de script. **Declarações de
código-fonte** preserva a sintaxe de módulo e reconhece um cabeçalho de script.
**Entrada de script** permite explicitamente instruções de nível superior no
documento atual. Essa escolha se aplica à análise do editor, Executar e
Verificar em conjunto; ela não altera como arquivos importados são analisados. A
seleção dura para a aba atual do navegador. Use o cabeçalho de script quando a
intenção precisar acompanhar o arquivo. Operações de prova exigem
**Declarações de código-fonte**.

**Padrões de código-fonte / CLI** preserva a política de frontmatter da CLI; sem
uma política explícita, a execução pode ser irrestrita. **Negar todas as
concessões** passa `--deny-all`, limpando concessões inclusive as do
frontmatter. **Permitir todas as concessões** passa `--allow-all`. Esses são
controles de política do interpretador, não isolamento de sistema operacional: a
cobertura depende da operação em tempo de execução e não confina todo caminho de
FFI ou execução aninhada. Execute apenas código confiável.

**Inspecionar plano de execução** mostra o hash do código-fonte, o executável, o
orçamento e o modo selecionado sem iniciar um processo. Editar o código-fonte
ou as configurações de execução invalida o plano exibido. Cada execução retém o
mesmo contrato em seu recibo; um recibo mais antigo sem modo de permissão
registrado é exibido como **Não registrado**. Verificações de módulo e de
prova rejeitam substituições de permissão de script em vez de ignorá-las
silenciosamente. Ferramentas de agente usam o mesmo planejador e lançador:
`verum_plan` inspeciona uma requisição, enquanto a execução ainda segue o fluxo
existente de revisão humana.

**Verificar módulo** executa `verum check` em um snapshot do código-fonte.
Use-o para código-fonte de módulo, como:

```verum
fn main() {
    print(42);
}
```

O cabeçalho de script seleciona análise de script para a CLI, o LSP e o Studio.
Instruções de nível superior isoladas exigem **Entrada de script** no Studio.
Alternar o modo invalida análises e planos mesmo quando os bytes do
código-fonte permanecem inalterados. Os recibos registram o modo: um modo
diferente, ou um recibo mais antigo sem modo registrado, não pode ser
apresentado como evidência para o documento atual.

O Studio serializa seus próprios salvamentos e compara a revisão em disco com a
revisão que você abriu antes de substituir um arquivo. Uma edição externa
detectada recusa o salvamento e deixa seu rascunho disponível para revisão. Essa
é uma detecção otimista de conflitos: um gravador independente ainda pode
competir com a substituição no sistema de arquivos. Evite gravações simultâneas
ao aplicar alterações. O editor também abre e salva arquivos de texto comuns em
UTF-8 do projeto com até 512 KiB. Executar, Verificar e Provar aplicam-se a
fontes `.vr`; textos de suporte usam edição em texto simples sem diagnósticos
Verum. Caminhos ocultos, travessia para diretório pai, conteúdo binário e links
simbólicos são recusados.

## Depurador interativo de VBC {#interactive-vbc-debugger}

O Studio inclui um **depurador interativo de VBC (Verum Bytecode) de Nível 0**
integrado para depurar passo a passo programas Verum diretamente no editor:

- **Pontos de interrupção**: Clique na margem do editor ou pressione **F9** para alternar pontos de interrupção em linhas executáveis.
- **Controle de execução**: Inicie ou continue com **F5**, avance sobre com **F10**, entre com **F11**, saia com **Shift + F11**, pare com **Shift + F5** ou pause uma sessão em execução (`debug.pause`).
- **Pilha de chamadas, variáveis e registradores**: Inspecione quadros de pilha ativos, vinculações locais e registradores VBC em cada parada. Referências CBGR renderizam **etiquetas de referência CBGR** em linha mostrando o nível (`&T`, `&checked T`, `&unsafe T`), o tipo de referência, a geração, a época, as capacidades e o estado de vivacidade.
- **Console e avaliador de expressões**: Inspecione ao vivo a saída capturada de `stdout` e `stderr` junto ao **avaliador de expressões** (`debug.evaluate`) para consultar valores no quadro ativo.
- **Contadores de telemetria CBGR**: Acompanhe em tempo real as contagens de verificações CBGR, a distribuição por nível e as contagens de falhas na barra de telemetria do depurador durante a execução.

## Inspecionar diagnósticos em tempo de execução {#inspect-runtime-diagnostics}

Escolha **Executar com diagnósticos em tempo de execução** na paleta de
comandos ou habilite **Registrar diagnósticos em tempo de execução** em Opções
de execução. O comando pode ter seu próprio atalho em Atalhos de teclado. A
ferramenta de agente sob revisão `verum_run` aceita a mesma opção
`runtime_diagnostics: true` e retorna o mesmo recibo. Use um executável Verum
que ofereça suporte a `--runtime-report`.

**Medições de despacho de método** registra despachos VBC `CallM` executados
neste interpretador. Cada linha identifica a instância de módulo, o chamador, a
posição em bytecode, o seletor de método e o desfecho, com uma contagem de
chamadas e o tempo total/máximo do tratador em nanossegundos. As linhas são
ordenadas pelo tempo total do tratador. Esse é o tempo dentro do tratador de
despacho de método: uma chamada que entra no quadro de outra função não inclui
a execução posterior dessa função. Chamadas síncronas aninhadas podem se
sobrepor, portanto somar todas as linhas não resulta no tempo total do programa.
A captura limitada retém até 64 linhas distintas de ponto/desfecho e informa
explicitamente as chamadas descartadas. Chamadas resolvidas estaticamente e
outras instruções não são contabilizadas como `CallM`.

A operação retém um relatório limitado de erros CBGR retornados pelo despachante
de tabela desse interpretador. Inspecione o tipo de falha, o registrador ou
endereço opaco, valores de geração ou época quando disponíveis, a função e a
localização em bytecode. Os contadores permanecem como strings decimais para que
leitores JSON não os arredondem. O relatório informa se as verificações CBGR
estavam habilitadas quando a captura começou. No máximo 256 observações de
despacho são retidas; uma captura cheia informa explicitamente as observações
descartadas. Uma única falha pode aparecer em várias fronteiras de chamada.

**Fila de tarefas** mostra um snapshot de até 64 tarefas cooperativas recentes,
incluindo tarefas cujas alças foram descartadas. Cada linha retém seu ID de
tarefa, o status atual do escalonador e a função de entrada real quando um
quadro foi aberto. Tarefas com falha mostram o mesmo erro de interpretador
registrado que um chamador em espera recebe. O texto de erro é limitado a
2048 bytes UTF-8; truncamentos e tarefas mais antigas omitidas são explícitos.
Uma tarefa concluída pode retornar um valor de erro de aplicação. A conclusão
não estabelece correção.

O snapshot é coletado quando a execução da CLI termina; ele não é telemetria
ao vivo de um servidor em execução. Trabalhos de nursery e threads de trabalho
nativas ficam fora dessa captura. Um executável mais antigo pode omitir
observações de tarefas inteiramente; a ausência não significa que zero tarefas
foram executadas. A captura não altera o escalonamento, não propaga uma falha
desanexada para o pai nem encurta o tempo de vida das alças de tarefa.

O relatório JSON serializado tem um limite compartilhado de **1 MiB**. O escape
JSON conta para esse limite. Se necessário, a exportação remove observações
inteiras e relata contagens separadas para registros CBGR, pontos de método e
desfechos de tarefas omitidos. Essas contagens somam-se às contagens de
chamadas descartadas e tarefas mais antigas da captura. Erros e medições retidos
não são reescritos para caber. A identidade do código-fonte e da execução
permanece intacta. Registros CBGR e de método mantêm seu prefixo original;
registros de tarefas mantêm as entradas mais recentes. Seções vazias com omissões
não estabelecem que nenhuma falha ocorreu.

O envelope `verum.runtime-report/2` exige contabilização de `export_loss`,
incluindo contagens zero. O Studio também lê relatórios da versão 1, cuja
ausência de contabilização de exportação não estabelece garantia de orçamento
em bytes. Consumidores que só entendem a versão 1 devem rejeitar a versão 2 em
vez de ignorar silenciosamente seus metadados de perda.

O relatório deve corresponder tanto ao ID da operação quanto ao hash do
código-fonte enviado. Relatórios ausentes, malformados ou incompatíveis
permanecem indisponíveis. Eles não podem se transformar em uma captura
bem-sucedida vazia. Esses são registros de diagnóstico de um processo local
confiável, não certificados resistentes a adulteração para programas hostis.

**Revelar linha no código-fonte** abre o arquivo salvo da área de trabalho
quando uma entrada exata de mapa de código-fonte o identifica. O Studio verifica
a revisão do código-fonte antes de selecionar a linha e considera o cabeçalho
sintético de script da CLI. Para dependências e bytecode em cache sem mapa de
código-fonte correspondente, o relatório mostra localizações em bytecode.

Essa captura não rastreia tempos de vida de alocação, verificações de
referência bem-sucedidas, outras instâncias do interpretador nem execução
nativa/AOT. Uma captura CBGR vazia sem omissões de captura ou exportação
significa que nenhum erro CBGR coberto foi observado; não é uma prova de
segurança de memória.

## Inspecionar evidências de prova {#inspect-proof-evidence}

<StudioShot view="proof" hydrate="visible" locale="pt-br" />

Abra o exemplo de identidade. Em **Opções de execução**, selecione **Teorema
lógico** em **Escopo da prova**, selecione `identity` em **Declaração da
prova** e escolha **Verificar uma declaração**:

```verum
theorem identity(A: Type, x: A): A proof = x;
```

O worker de código-fonte verifica essa declaração usando o
[perfil lógico explícito `verum-source-pi-id/1`](./native-proof-replay.md).
O seletor de declaração vem da análise atual do compilador. Ele oferece
teoremas lógicos, lemas e corolários para o escopo lógico, e funções com
pós-condições para o escopo finito. Axiomas e nomes duplicados ambíguos não são
oferecidos. A descoberta não implica que uma declaração seja suportada ou
provada; o verificador selecionado a verifica de forma independente.

O Studio lembra o escopo e a seleção de prova separadamente para cada documento
dentro da sessão conectada. Um único alvo inequívoco é selecionado no primeiro
uso. Editar invalida ações de prova até que chegue uma nova análise. Remover ou
renomear uma declaração selecionada exige escolher um alvo atual; o Studio não
substitui por outra declaração. Bloquear a sessão limpa as seleções.

Alterar o termo de prova de `x` para `A` produz uma rejeição. Esse é um
julgamento lógico de prova; ele não estabelece correspondência de implementação
em tempo de execução nem utilidade empírica.

Para verificar o corpo de uma função comum e seus contratos, selecione **Contrato
de função finita** e selecione a função. O
[perfil finito de código-fonte](./native-proof-replay.md#finite-source-function-contracts)
verifica funções booleanas e de variantes sem campos, incluindo chamadas
protegidas a auxiliares com contrato. Um resultado bem-sucedido lista os
contratos de função verificados e as obrigações de chamada com seus
proprietários e chamados. Expanda **Relatório completo do verificador** para
inspecionar os intervalos exatos do código-fonte e o pacote de prova.

Para um contrato finito, habilite **Verificar entradas admissíveis** para
solicitar uma prova separada de que alguns argumentos satisfazem `requires`. Se
o domínio for vazio, o Studio marca essa verificação como reprovada mesmo quando
a implicação for válida. Execute a verificação novamente para confirmar um
resultado salvo.

Use **Revelar localização da prova** ao lado de uma declaração, obrigação ou
diagnóstico localizado para selecionar sua origem exata. Obrigações de chamada
revelam o local da chamada; contratos de função revelam sua declaração. A
navegação pode reabrir o arquivo registrado. O Studio verifica os hashes de
código-fonte e de intervalo, preserva fronteiras de caracteres Unicode e
verifica novamente a revisão do editor antes de mover a seleção.

Cada resultado registra seu perfil selecionado, declaração e revisão do
código-fonte. Editar o buffer marca um resultado mais antigo como pertencente a
uma revisão diferente. O Studio valida a resposta do worker em relação a essa
requisição, às identidades atuais do elaborador de código-fonte e do verificador
nativo, e a evidências nativas completas e consistentes. Intervalos de
declaração e dependência devem gerar o mesmo hash do código-fonte capturado;
intervalos de chamada devem estar dentro de sua declaração proprietária
capturada e referir-se a um chamado capturado. Um código de saída zero ou um
campo de status `verified` por si só é insuficiente. Um sucesso retido sem essa
vinculação, incluindo evidência de outra versão do verificador, torna-se
inconclusivo ao ser restaurado. O worker configurado e o armazenamento local de
evidências permanecem confiáveis; essas verificações de consistência não são
assinaturas digitais nem uma prova independente da implementação do worker.

Construções de código-fonte sem suporte permanecem distintas de contratos
rejeitados. Uma falha do worker, relatório incompatível ou ausente é
inconclusivo; esgotar um limite de recursos não é um teorema rejeitado.
Artefatos de prova têm o orçamento de saída do worker de código-fonte, separado
do texto comum de processo, de modo que pacotes completos verificados não sejam
truncados pelo limite do fluxo de console. O Studio decodifica relatórios do
worker (`SourceReport::decode_for`) e recibos persistidos de trabalhos de prova
(`decode_bounded_json` com `RECEIPT_JSON_NESTING_LIMIT` e orçamentos estruturais
`AdmissionLimits`) por meio de uma verificação iterativa limitada de envelope
JSON em pilhas comuns, portanto relatórios de prova profundos que excedem 128
contêineres JSON validam de forma limpa tanto ao vivo quanto após recarregamentos
por reinicialização.

### Proof Infoview e mapa de calor CBGR {#proof-infoview-and-cbgr-heatmap}

Junto à reprodução de provas vinculada ao código-fonte, o Studio oferece dois
painéis ao vivo de métodos formais conduzidos pela análise do compilador:

- **Proof Infoview interativo** (**Alt + Shift + P**): Acompanha o cursor dentro de teoremas, lemas e funções com contrato para exibir objetivos de prova abertos, hipóteses e sugestões de táticas independentes de solver. Um **REPL de teste de táticas** em linha permite testar táticas candidatas contra o objetivo atual sem modificar o buffer, enquanto banners de honestidade exibem quaisquer avisos de **axioma transitivo** ou **dependência não provada** (`admit` / `sorry` / chamados não verificados) que afetam a declaração.
- **Análise de escape e mapa de calor de referências CBGR** (**Alt + Shift + E** para análise de escape; **Alt + Shift + P** para Proof Infoview e mapa de calor CBGR): Sobrepõe níveis da análise de escape diretamente no editor para que você distinga rapidamente referências padrão `&T` (Nível 0), `&checked T` comprovadas pelo compilador (Nível 1) e `&unsafe T` (Nível 2). Para referências comprovadamente seguras quanto a escape pelo compilador, pressione **Alt + Shift + C** (ou use a ação de código em linha) para promoção segura em um clique de `&T` para `&checked T`.

## Trabalhar com um agente {#work-with-an-agent}

Em Colaborador, escolha um provedor e depois **Conectar**. O Codex usa uma CLI
local do Codex com app-server v2 e ferramentas dinâmicas. O Antigravity usa uma
CLI local `agy` que oferece suporte ao Agent Client Protocol (ACP) via
`agy acp`. Conectar verifica o protocolo e a sessão salva do provedor. **Entrar**
usa o fluxo de conta do próprio provedor, ChatGPT para Codex ou Google para
Antigravity. O Studio mantém um perfil separado para cada provedor no diretório
local de dados de aplicativo do sistema operacional sob `VerumStudio`. Limites de
acesso à conta e de assinatura se aplicam.

O Antigravity recebe o texto que você envia e usa o modelo padrão da conta. Ele
executa em um diretório de trabalho privado. O Studio verifica as restrições de
ferramentas do perfil antes de encaminhar um prompt. Uma barra `/` inicial
invoca a sintaxe de comandos da CLI, portanto o Studio rejeita essa entrada em
uma conversa de texto.

Escolha um papel antes de enviar a primeira mensagem. Um **Autor** Codex recebe
o buffer selecionado do editor, incluindo edições não salvas, e sua revisão
salva. Ele pode propor uma substituição de código-fonte ou solicitar uma
execução, verificação ou prova Verum. Revise a proposta exata antes de
aceitá-la. Uma substituição exige a revisão esperada em disco.

Para `verum_run`, `verum_check` e `verum_proof`, o host monta o plano a partir da
requisição exata que aguarda aprovação no turno ativo do autor. Expanda
**Inspecionar código-fonte exato** para ler o texto enviado. Revise seu caminho
e SHA-256, o executável, o modo de análise e o limite de tempo. Execuções também
mostram o modo de permissão de script e a configuração de diagnósticos em tempo
de execução. Verificações de prova mostram a declaração e o perfil de prova. A
prévia deixa a requisição pendente. Se ela falhar, **Recusar** é a única ação
disponível.
Quando a operação termina, sua resposta de ferramenta inclui o recibo completo e
informa sucesso apenas para o status `succeeded`. Leia o relatório do verificador
para um julgamento de prova. O recibo registra a conexão, a conversa e o turno,
além do `review_id` emitido pelo host para a requisição aprovada. Selecione
**Abrir recibo da operação** na requisição concluída para ver seu recibo em
**Resultados**. Anexar a operação a um pacote de evidências inclui esses
identificadores conforme registrados. Para recibos de agentes mais antigos sem
um ID de revisão, o turno é o identificador mais específico disponível.

Use um **Revisor** Codex para uma avaliação independente. Forneça a pergunta, o
comportamento esperado e quaisquer IDs de execução que ele deva inspecionar. O
Studio envia o caminho selecionado e a revisão salva com a tarefa. O revisor
pode inspecionar o código salvo, alterações do Git, diagnósticos do compilador,
definições e recibos de operação retidos. O host restringe esse papel a leituras
sob revisão durante toda a conversa.
Para executar uma revisão independente enquanto o autor trabalha, escolha **Nova
conversa**, selecione **Revisor** e envie a pergunta de revisão. Use o seletor
**Conversa** ou o comando de teclado **Alternar conversa** para alternar entre
elas. Cada conversa mantém seu próprio rascunho, transcrição e histórico de
eventos.
Uma requisição de revisão em segundo plano aparece no painel Colaborador. Alterne
para sua conversa para inspecioná-la e aprová-la. **Parar** interrompe o turno
selecionado. Essas conversas pertencem à aba atual do navegador e à sessão do
provedor.

Use **Encaminhar mensagem…** em uma resposta concluída de agente para
compartilhá-la com outra conversa. Escolha o destinatário e revise o texto
exato. O Studio identifica tanto o remetente quanto o destinatário pela conexão
do provedor e pelo ID da conversa, seleciona a resposta pelo número de sequência
de evento e verifica o SHA-256 de seu texto UTF-8. **Enviar para caixa de
entrada** armazena a mensagem aprovada na caixa de correio do projeto. Abra
**Mensagens compartilhadas** para ler o texto entregue. **Todo o projeto** permite
que o operador encontre uma transferência depois que sua sessão original do
provedor tenha terminado. A entrega deixa o próximo turno do destinatário a cargo
do operador.

Um autor Codex pode propor uma transferência com `verum_handoff`. O operador
revisa a mesma mensagem antes da entrega. Um autor ou revisor Codex pode
solicitar `verum_inbox` para ler sua própria caixa de correio. Para uma conversa
do Antigravity, abra **Mensagens compartilhadas** e insira a citação recebida no
rascunho antes de enviá-la.

Expanda **Ordem de ações** em Colaborador para inspecionar a conversa
selecionada. O host acompanha cada ID de revisão ao longo de chamadas
intercaladas. Ele verifica se a aprovação precede o despacho e se o desfecho
pertence à mesma ferramenta, turno e revisão. Recusar uma requisição a encerra
antes do despacho. Uma sequência **verificada** pode incluir uma chamada com
falha ou uma recusa antes do despacho. O host retém até 128 etapas por
conversa. **Incompleta** identifica uma decisão pendente, uma chamada não
concluída, etapas omitidas ou uma execução concluída sem seu recibo ou
identidade de revisão. **Violação** identifica a primeira observação
conflitante.

Autores e revisores Codex podem solicitar `verum_action_sequence` sem
argumentos para inspecionar sua própria conversa. O snapshot retornado exclui
essa leitura em andamento e nomeia seu ID de revisão em `inspecting_review`. O
painel do operador inclui a leitura na ordem de ações da conversa.

Na visualização de arquitetura, escolha **Inspecionar evidência do documento** ou
o botão de evidência ao lado de uma declaração. O pacote mostra a revisão exata
do código-fonte, o escopo de análise do compilador, a contagem de diagnósticos
do documento e os contratos ou campos da declaração selecionada. Expanda
**Evidência legível por máquina** para inspecionar o pacote completo, ou use
**Copiar pacote** para entregá-lo a um revisor.

A ferramenta sob revisão `verum_evidence` aceita um caminho da área de trabalho
e `expected_source_hash`. Use o ID da declaração e a revisão do projeto
provenientes de `verum_analyze` para fixar a mesma seleção. Um `operation_id`
opcional anexa uma operação retida ao seu documento exato de entrada. Para
anexá-la a uma declaração específica, o relatório do verificador também deve
identificar essa declaração por nome, intervalo em bytes UTF-8 e resumo criptográfico.
A revisão de projeto de uma execução não é registrada. O pacote relata a
revisão de projeto do compilador separadamente. Use **Inspecionar evidência da
operação** em Resultados quando o editor corresponder à entrada da operação.

Por exemplo, peça ao revisor para inspecionar uma execução com `verum_receipt`.
Forneça o ID exato da execução e, ao avaliar um código-fonte específico, seu
`expected_source_hash`. Um hash incompatível é recusado. Uma execução de script
bem-sucedida estabelece um resultado observado para aquela invocação. Para um
teorema, inspecione a declaração, o perfil de prova e o resultado do
verificador. Para uma alegação sobre execução nativa, inspecione as evidências
adicionais que vinculam o modelo a essa implementação.

### Portão síncrono de verificação e conjunto de ferramentas de agentes {#synchronous-verify-gate-and-agent-toolset}

Antes que o conjunto de edições proposto por um agente seja apresentado para
aceitação, o Studio executa um **portão síncrono de verificação** sobre a revisão
candidata e sinaliza violações de política e arquitetura diretamente na proposta:

- **Honestidade de regras arquiteturais (`ARH-001`..`ARH-009`)** e **verificações de antipadrões ATS-V (`ATS-V-AP-043`)**, protegendo contra contratos vácuos, vazamentos silenciosos de axiomas ou `admit` e fronteiras arquiteturais violadas.
- **Verificações de regressão CBGR (`CBGR-REG-001`, `CBGR-REG-002`)**, detectando rebaixamentos não intencionais de referências de Nível 1 para Nível 0 ou introduções não verificadas de `unsafe`.
- **Verificações de escalonamento de capacidades (`CAP-ESC-001`)**, sinalizando capacidades de contexto `using` recém-adicionadas que ampliam a autoridade de uma declaração.

Além de `verum_files`, `verum_changes`, `verum_lint`, `verum_plan`, `verum_run`,
`verum_check`, `verum_proof`, `verum_analyze`, `verum_project`, `verum_format`,
`verum_evidence`, `verum_receipt`, `verum_handoff`, `verum_inbox` e
`verum_action_sequence`, o Studio expõe as seguintes ferramentas de agente sob
revisão:

| Ferramenta | Finalidade |
| --- | --- |
| `verum_test` | Executa o Executor de Testes Nativo da área de trabalho com filtros opcionais de nome/módulo e retorna diagnósticos estruturados de aprovação/falha. |
| `verum_grep` | Pesquisa arquivos salvos da área de trabalho com filtros de regex, palavra inteira, maiúsculas/minúsculas e caminho. |
| `verum_cbgr` | Inspeciona os níveis da análise de escape CBGR e candidatos seguros de promoção `&T` → `&checked T` para um arquivo. |
| `verum_proof_view` | Consulta o estado de objetivos do Proof Infoview, hipóteses, sugestões de táticas e avisos de axioma transitivo/dependência não provada em uma posição do cursor. |
| `verum_verify_proposal` | Executa o portão síncrono de verificação (`ARH-001`..`009`, `CBGR-REG-001/002`, `CAP-ESC-001`, `ATS-V-AP-043`) contra um conjunto de edições candidato antes da revisão. |
| `verum_explain` | Consulta explicações estruturadas e orientações de correção para códigos de diagnóstico do compilador, linter e verificação. |

Os clientes locais usam os protocolos documentados dos provedores.
[Autenticação e ferramentas do app-server Codex](https://learn.chatgpt.com/docs/app-server) ·
[CLI Antigravity e ACP](https://antigravity.google/docs/cli/acp).
A integração com assinatura do Claude não é fornecida: a
[documentação do Claude Agent SDK](https://code.claude.com/docs/en/agent-sdk/overview)
exige aprovação da Anthropic para produtos de terceiros que ofereçam login com
assinatura do Claude. O Studio não substitui esse requisito por um fluxo de
chave de API.

## Manter um experimento inspecionável {#keep-an-experiment-inspectable}

O Studio retém cada código-fonte enviado e recibo de execução em
`.verum-studio/runs/` na área de trabalho. Um recibo registra a operação, o
hash do código-fonte, o caminho do executável, o orçamento de tempo, a saída,
as informações de saída de processo e o relatório de prova quando disponível.
Resultados recentes são restaurados após uma reinicialização; uma execução
interrompida por encerramento é inconclusiva.

Isso vincula o resultado ao código-fonte de entrada, não a uma cópia congelada
de todas as dependências do projeto, do binário do compilador ou do sistema
operacional. Arquivos importados podem mudar de forma independente. Preserve
esses artefatos separadamente quando uma alegação reproduzível de todo o projeto
os exigir.

No máximo duas operações executam simultaneamente. Cada fluxo de saída é
limitado; o limite externo de tempo real é configurável até cinco minutos. O
cancelamento encerra o processo filho; no Unix, ele também encerra seu grupo de
processos. O worker de prova impõe adicionalmente seus próprios limites de
admissão e de processo. Esses limites não provam que toda operação aritmética
interna seja interrompível ou contabilizada em um orçamento semântico de trabalho.

## Inspecionar análise da linguagem e estrutura do projeto {#inspect-language-analysis-and-project-structure}

<StudioShot view="architecture" hydrate="visible" locale="pt-br" />

O Studio executa o mesmo serviço LSP usado por `verum lsp` em um worker de
análise dedicado com **filas prioritárias rápida/lenta**: consultas interativas
(hover, autocompletar, ajuda de assinatura, navegação e tokens semânticos)
permanecem responsivas na via rápida enquanto verificações completas da área de
trabalho e verificação formal executam na via lenta, e um observador do
sistema de arquivos propaga alterações externas de arquivos via
`didChangeWatchedFiles`. Os diagnósticos referem-se ao buffer atual, incluindo
edições não salvas.

No editor, o servidor de linguagem aciona **destaque de tokens semânticos**
(distinguindo visualmente símbolos `&checked`, `&unsafe`, `deprecated` e
`async`), **dobramento de código LSP**, **Ajuda de assinatura** com
acompanhamento ao vivo de `activeParameter`, **Dicas embutidas** (tipos
inferidos e nomes de parâmetros), **Hierarquia de chamadas** (**Alt + Shift + H**),
**Hierarquia de tipos**, **Ir para definição de tipo**, **Ir para implementação**
(**Alt + Shift + F12**; **Alt + F12** abre **Espiar definição**), **Símbolos do documento e da área de trabalho** (**Command/Ctrl +
Shift + O** / **Alt + Shift + O**) e **Encontrar todas as referências**
(**Shift + F12**).
Selecione o indicador de análise na barra de status do editor para abrir
**Diagnósticos**. Diagnósticos de uma declaração importada mostram o arquivo da
dependência e seu próprio intervalo no código-fonte. Eles não sublinham texto no
arquivo importador. Selecionar um deles abre a dependência e verifica seu hash
de código-fonte e a revisão do projeto antes de selecionar o intervalo;
códigos-fonte alterados exigem uma nova análise.

Em **Arquivo atual**, pesquise por código de diagnóstico, mensagem ou caminho. A
pesquisa inclui notas do compilador e locais relacionados. Insira várias palavras
para exigir todas elas, em qualquer ordem. Como no lint do projeto, aspas duplas
mantêm uma frase junta. Por exemplo, `E400 "type mismatch"` exige
tanto o código quanto a frase. Escolha uma severidade para restringir ainda mais
os resultados.
A contagem da aba mostra as ocorrências correspondentes e o total, incluindo
dependências.

No campo de busca de diagnósticos, pressione **Enter** para abrir a primeira
correspondência exibida ou **Shift + Enter** para abrir a última. Ambos os
atalhos podem abrir uma dependência. A busca permanece ativa quando você
retorna à lista.

**F8** e **Shift + F8** movem entre ocorrências correspondentes no arquivo
aberto. Quando a única correspondência já está selecionada, qualquer uma das
duas teclas abre sua dica de ferramenta. Selecione uma ocorrência de dependência
na lista para abrir seu código-fonte. Use **Redefinir filtros** ou pressione
**Escape** nos controles de filtro para mostrar todas as ocorrências novamente.
**Lint do projeto** mantém suas próprias configurações de busca e severidade.
Enquanto essa visualização está aberta, **F8** e **Shift + F8** navegam por
todos os diagnósticos do arquivo atual. Volte para **Arquivo atual** para retomar
o uso de seus filtros.

Selecione um diagnóstico para navegar até seu intervalo no código-fonte. Expanda
**Detalhes do compilador** ao lado de uma ocorrência para ler as notas do
compilador e a ação sugerida. O editor mostra os mesmos detalhes em sua dica de
ferramenta de diagnóstico. Para erros dentro de uma função, a nota nomeia a
declaração envolvente quando o compilador consegue localizá-la. A ferramenta de
análise do agente recebe essas notas e sugestões junto com o diagnóstico.

Uma operação salva pode conter mensagens em **Diagnósticos / erro padrão**. O
Studio oferece uma consulta para cada um dos primeiros oito códigos distintos em
linhas formatadas de erro e aviso. Selecione um código para ler sua explicação.
Depois que a operação termina, selecione um local como `src/main.vr:2:19` para
abrir a linha e a coluna correspondentes. O Studio lista até oito locais
distintos em arquivos Verum dentro da área de trabalho. Para **Verificar**, o
nome de arquivo temporário é mapeado de volta para o arquivo verificado. Tanto
para **Verificar** quanto para **Executar**, o arquivo de entrada ainda precisa
corresponder ao código-fonte registrado, incluindo edições não salvas. Se o
compilador marcar uma expressão com circunflexos e a linha inteira do
código-fonte corresponder, o Studio seleciona essa expressão. Por exemplo,
quando um diagnóstico sublinha ambos os dígitos de `42`, o link seleciona ambos
os dígitos. Se o sublinhado estiver ausente ou ambíguo, o link posiciona o
cursor na coluna informada. Um local em uma dependência refere-se ao buffer
aberto ou à versão em disco.

Um programa também pode imprimir texto nesse formato. O Studio preserva a saída
original e o status da operação. Abrir um local ou uma explicação deixa o
código-fonte inalterado.

Escolha **Correção rápida / Ações de código** ao lado de uma ocorrência no
arquivo aberto para solicitar ações apenas para aquela ocorrência. O editor
mantém sua seleção. Para uma ocorrência em uma dependência, abra a dependência
primeiro.

Quando o compilador fornece uma edição de texto, **Detalhes do compilador**
mostra seu título. Você pode pesquisar pelo título no filtro de diagnósticos.
Selecione um título no arquivo aberto para pré-visualizar a edição. O Studio
solicita ao serviço de linguagem uma ação atual e verifica se seu arquivo,
intervalo e substituição ainda correspondem. Se a ação mudou ou várias ações
correspondem, selecione a ocorrência atual novamente.

Por exemplo, o compilador pode oferecer a correção de um campo com erro de
digitação quando houver uma única correspondência próxima entre os campos
visíveis. Para um inicializador abreviado, verifique se a prévia mantém a
variável original à direita dos dois-pontos.

Para um contexto desconhecido em uma lista `using`, **F8** seleciona o nome.
Pressione **Ctrl + .** (**Cmd + .** no macOS) para solicitar ações de código
para a seleção. O Studio envia os diagnósticos dessa seleção ao serviço de
linguagem. Refatorações também podem aparecer na lista.

Escolha uma edição de texto para revisar seus locais, texto removido e texto
inserido. **F2** abre uma prévia unificada de diff entre múltiplos arquivos após
você inserir um novo nome de símbolo. Para edições em um único arquivo, **Aplicar
ao editor** atualiza o buffer atual para que você possa salvar quando estiver
pronto; **Cancelar** deixa o buffer intacto.

A renomeação em múltiplos arquivos com `F2` e as refatorações entre arquivos
usam aplicação atômica com compare-and-swap (`workspace.apply_edits`): o Studio
verifica a revisão esperada de cada arquivo-alvo, cria um checkpoint automático
antes da aplicação em `.verum-studio/checkpoints/`, aplica todas as edições em
conjunto e reverte de forma limpa diante de qualquer incompatibilidade de
revisão para que renomeações parciais nunca cheguem ao disco. Se você editou um
buffer-alvo enquanto aguardava, solicite a ação novamente.

Em **Diagnósticos**, selecione **Arquivo atual** e escolha **Copiar
diagnósticos visíveis** ao lado dos filtros para copiar um relatório na ordem de
exibição. Para coletar apenas os erros em uma dependência, selecione **Erro** e
digite seu caminho na caixa de busca. Você também pode focar o botão de copiar e
pressionar **Enter**. A cópia fica disponível enquanto a análise atual tiver ao
menos uma ocorrência correspondente. Essa visualização inclui diagnósticos de
dependências. Para códigos-fonte salvos em toda a área de trabalho, consulte
[Revisar lint do projeto](#review-project-lint).

Use **Copiar diagnóstico** ao lado de uma ocorrência em **Arquivo atual** para
preparar um relatório de bug. O texto inclui a severidade, o código quando
disponível, o arquivo e a linha e coluna baseadas em um. Inclui a mensagem
completa, notas, ações sugeridas e locais relacionados, mesmo quando **Detalhes
do compilador** está recolhido. Locais de arquivo usam caminhos relativos à área
de trabalho. Se o Studio não conseguir resolver um caminho na área de trabalho,
ele mantém a linha e a coluna e omite o caminho.

O Studio verifica se a análise está atualizada antes de copiar. Se o seu
navegador bloquear a área de transferência, permita o acesso à área de
transferência e tente novamente. Revise o relatório antes de compartilhá-lo. O
Studio não anexa o buffer do editor, mas mensagens do compilador podem citar seu
código-fonte.

Quando uma gravação invalidaria um testemunho dependente, o diagnóstico
principal seleciona o alvo da gravação ou o nome do método mutante. Seu local
relacionado seleciona a projeção de campo anterior que estabeleceu o tipo do
testemunho. Ambos os intervalos acompanham edições no buffer atual.

Autocompletar e hover usam o servidor de linguagem, e **F12** navega até uma
definição. A navegação para outro arquivo preserva o fluxo de revisão existente
para alterações não salvas.

**Estrutura** projeta declarações, requisitos de contexto, pré-condições e
pós-condições a partir da AST analisada pelo servidor de linguagem. Selecione
uma declaração ou cláusula para retornar ao seu intervalo exato no
código-fonte. Cartões de teoremas, lemas e corolários fornecem uma ação de
prova lógica; funções com pós-condições fornecem uma ação de contrato finito.
Essas ações usam o mesmo modelo de declaração atual do seletor de provas. O
inspetor do projeto combina o inventário de arquivos da área de trabalho com
snapshots analisados de documentos. Cada snapshot carrega sua versão de
documento, hash de código-fonte e hash de geração do projeto. Dependências
fechadas podem ser marcadas como **Código-fonte indexado**: suas declarações
ficam disponíveis para importações, enquanto seus corpos não receberam a
verificação de buffer aberto. Outros arquivos são marcados como não analisados.
Revisões inválidas ou pendentes de código-fonte não exibem uma estrutura mais
antiga como atual.

Abra **Arquivos do projeto** em **Arquitetura do código-fonte** para navegar
pelos códigos-fonte da área de trabalho em ordem de caminho. **Carregar mais
arquivos-fonte** anexa a próxima página e mantém os arquivos anteriores
disponíveis. A ferramenta de agente `verum_project` usa o mesmo inventário.
Passe `workspace.next` como `after` para continuar. Um cursor nulo marca a
última página.

**Estrutura** também mostra declarações [`@arch_module`](../architecture-types/index.md)
em seu módulo ou item proprietário. **Arquitetura declarada** significa que o
atributo foi interpretado pelo mesmo analisador do núcleo usado pelo
compilador. Isso não significa que as restrições declaradas tenham sido
verificadas ou que o módulo tenha sido provado. Argumentos explícitos, como
`foundation`, `stratum` e `lifecycle`, mantêm sua grafia original no
código-fonte. Selecione um valor de argumento ou o nome do atributo para navegar
até seu intervalo exato na revisão capturada.

Expanda **Interpretação do núcleo e padrões** para inspecionar a forma canônica,
incluindo valores fornecidos pelo analisador. Esses padrões são separados dos
argumentos explícitos do código-fonte. Uma **Declaração de arquitetura inválida**
mantém seus argumentos e relata o erro de interpretação sem apresentar uma
forma canônica. Se o arquivo não puder ser analisado sintaticamente, declarações
de arquitetura ficam indisponíveis; uma anotação ausente não estabelece correção
arquitetural.

Requisições de análise e evidência de agentes recebem esses mesmos estados de
declaração, argumentos e intervalos no código-fonte no snapshot vinculado à
revisão. Diagnósticos do compilador, execuções e resultados de prova permanecem
evidências separadas; uma anotação de ciclo de vida não pode substituir uma
verificação de prova bem-sucedida.

O serviço compartilhado resolve importações de caminhos de módulo em relação aos
códigos-fonte capturados do projeto e às dependências de caminho locais, usando
o registro de módulos do compilador e a preparação de declarações.
**Estrutura** exibe vinculações de importação resolvidas e tipos de declaração
inferidos; definições importadas navegam até seu código-fonte declarante,
inclusive por meio de aliases e reexportações. Edições em dependências que
alteram uma interface exportada verificam novamente os consumidores afetados,
enquanto edições apenas no corpo reutilizam verificações em cache de
consumidores por meio de impressão digital de interface insensível a intervalos
e atualizam os intervalos de definição no local. Use o controle de atualização do
projeto após alterações externas; retornar o foco também atualiza a análise do
código-fonte atual.

Abra **Arquitetura do código-fonte** em um arquivo salvo do projeto para
inspecionar o módulo selecionado. **Importado por** lista módulos que importam
vinculações dele, incluindo arquivos fechados no editor. **Importa de** agrupa
os nomes resolvidos do módulo selecionado por provedor. Expanda um módulo para
ver o `mount` original e seus nomes locais. Selecione o `mount` para visitar seu
intervalo no código-fonte, ou um nome com definição na área de trabalho para
visitar sua declaração.

**Dependentes indiretos de importação** lista módulos alcançáveis por duas ou
mais importações resolvidas, ordenados pela menor distância. Expanda um módulo
para inspecionar uma cadeia mais curta e selecione um `mount` para visitar seu
código-fonte. A visualização usa as mesmas arestas do resolvedor vinculadas à
revisão expostas às ferramentas de agente; ela não infere vínculos por
correspondência textual nem por convenções de nomenclatura. Ciclos não repetem
módulos. Isso é alcançabilidade de importação, não uma prova de que uma edição
altera o comportamento. Importações não resolvidas e códigos-fonte fora do
índice podem ocultar caminhos adicionais.

A linha de cobertura mostra os módulos inspecionados em relação aos
códigos-fonte indexados, importações não resolvidas e códigos-fonte que não
puderam ser inspecionados. Expanda-a para ver lacunas de análise sintática ou de
registro de módulos e falhas do resolvedor, incluindo arquivos fechados. Filtre a
lista e revele entradas adicionais sem renderizar todo o índice de uma vez.
Selecione um código-fonte ou `mount` para visitar sua localização. Uma lista
vazia de arestas resolvidas não estabelece isolamento quando a cobertura é
incompleta.
O módulo selecionado também mostra suas próprias falhas e as mensagens do
resolvedor. A configuração determina quais importações estão ativas. Os
relacionamentos descrevem a resolução de nomes para a revisão de projeto
exibida. Para estabelecer se um caminho executa ou se um contrato é válido,
execute a execução ou prova correspondente. Ferramentas de agente recebem os
mesmos relacionamentos em `import_topology` de `verum_project`. A topologia
identifica seu escopo como `indexed-source-mounts`, carrega a revisão do projeto
e anexa a identidade do código-fonte capturado a cada relacionamento ou falha. O
Studio recusa combinar esses resultados com uma revisão de projeto ou hash de
código-fonte diferente. Versões de editor são atualizadas mesmo quando os bytes
do código-fonte permanecem inalterados. Esses são relacionamentos de importação;
eles não afirmam fluxo de dados, ordem em tempo de execução nem cobertura de
prova.

Um manifesto de projeto seleciona o layout do projeto: `src/` é a raiz de
código-fonte quando esse diretório existe. Sem um manifesto, o diretório da área
de trabalho é a raiz de código-fonte; um `src/` aninhado permanece um namespace
de módulo comum e não oculta scripts ao lado dele.

Uma nova entrada não salva ainda pode usar importações, tipos e navegação de
definição do projeto, inclusive quando seu caminho está fora de `src/`, mas
dentro da área de trabalho. Sua identidade de módulo e seu buffer do editor são
capturados em conjunto. Entradas fora do layout de código-fonte participam por
meio de suas sessões de documento sem exigir um arquivo em disco. Um
proprietário de módulo conflitante é diagnosticado em vez de escolhido pela
ordem dos arquivos. As mesmas regras aplicam-se ao modo declarado no código-fonte
e ao modo explícito de script.

`verum studio` usa os metadados embutidos da biblioteca padrão do compilador de
lançamento. O servidor autônomo aceita
`--stdlib-metadata /path/to/runtime.core_metadata` da versão correspondente. O
editor, a visualização Estrutura e as ferramentas de agente sob revisão
compartilham a mesma identidade de metadados e a mesma análise de tipos. Tipos de
declaração exportados mantêm seu módulo declarante por meio de importações
renomeadas, incluindo referências aninhadas e argumentos genéricos. A grafia de
importação privada de uma biblioteca não cria um novo tipo público.
Reexportações públicas preservam o proprietário da declaração de origem em vez
do módulo de arquivo que contém um descritor copiado; declarações não
relacionadas com o mesmo nome não estabelecem uma identidade. Símbolos de
biblioteca sem texto-fonte exibem seus tipos e módulo declarante sem um alvo de
navegação.
Em **Diagnósticos**, o escopo de análise identifica os arquivos-fonte e as
informações de biblioteca usadas para a revisão atual. Quando o Studio utilizou
metadados de lançamento, expanda o escopo para ver sua versão de esquema e
resumo criptográfico SHA-256. Editar o documento limpa o escopo anterior até que
a análise termine.

Cogs binários instalados e semeadura geral de protocolos apenas por código-fonte
permanecem fora desse caminho do editor. A aceitação de compilação e prova de
todo o projeto ainda exige a operação correspondente da CLI. Requisições de
análise têm um orçamento compartilhado de 30 segundos, incluindo o tempo em fila.
Requisições expiradas ou abandonadas sinalizam cancelamento cooperativo à
análise do compilador; requisições expiradas na fila são ignoradas. Checkpoints
do compilador interrompem o trabalho interrompido sem publicar um veredito
bem-sucedido nem reter informações parciais de tipo. Isso é cancelamento
cooperativo, não uma garantia de execução em tempo real. Abrir outro
código-fonte salvo inalterado reutiliza a análise válida para documentos já
abertos. Edições não relacionadas também reutilizam verificações concluídas
quando suas entradas observadas de módulo ainda correspondem; edições apenas no
corpo em uma dependência reutilizam verificações em cache de consumidores por
meio de impressão digital de interface insensível a intervalos e atualizam
intervalos de definição no local sem reverificar tipos de consumidores
inalterados, enquanto alterações de interface disparam reverificações de
dependentes afetados. Uma análise que atingiu o tempo limite não é uma
verificação bem-sucedida.
A visualização de declaração/contexto é uma projeção do código-fonte para
explorar Arquitetura como Tipo; ela não é evidência de correspondência de
implementação em tempo de execução. Consulte [Escopo de análise do LSP](./lsp.md#diagnostics)
para limites de captura de código-fonte e cobertura de dependências.
A análise ao vivo e o planejador de operações compartilham o modo de
código-fonte selecionado. Requisições de agente aceitam
`source_mode: "source"` ou `source_mode: "script"`, tendo `"source"` como
padrão; o pacote de evidências exige o mesmo modo em sua análise e operação
retida.

As ferramentas de agente sob revisão `verum_analyze` e `verum_project` usam
esse mesmo serviço e formato de snapshot. A análise pode inspecionar o
código-fonte enviado sem gravá-lo em disco; omitir o código-fonte analisa o
arquivo salvo. A inspeção da linguagem não pode executar comandos LSP
arbitrários nem contornar restrições de caminho da área de trabalho. A
ferramenta sob revisão `verum_format` retorna edições vinculadas à revisão por
meio do mesmo formatador sem gravar arquivos; aplicar uma proposta continua
sendo uma revisão separada.

Transporte MCP, um grafo completo de arquitetura entre módulos, importação de
artefatos de casos nativos e retomada durável de conversas não estão integrados
ao Studio. Ferramentas de terminal existentes permanecem recursos separados.
