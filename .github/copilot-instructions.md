# Instrucoes do Copilot — IrrigaBot 3D

## Contexto do projeto

IrrigaBot 3D e um simulador visual interativo de irrigacao agricola setorizada, desenvolvido para a disciplina de Computacao Grafica. A aplicacao deve apresentar uma propriedade 3D com quatro setores, aspersores, controle individual de irrigacao e telemetria visual.

Stack prevista: JavaScript ES modules, Vite e Three.js/WebGL. O repositorio pode ainda conter apenas o template inicial do Vite; confira o codigo existente antes de assumir que os modulos planejados ja foram implementados.

## Divisao de responsabilidades

### Integrante 1 — Ambiente e modelagem 3D

- Responsavel pela geometria da propriedade, terreno e quatro setores, reservatorio, tubulacoes, aspersores e vegetacao.
- Organiza os objetos em `THREE.Group`, prepara os materiais e importa/normaliza modelos externos quando aplicavel.
- Mantem a implementacao da geometria nos modulos de ambiente/modelagem (planejados como `objects.js` e `models.js`).
- Nao implementa HUD, FSM, controles de camera ou animacoes.

### Integrante 2 — Animacoes e efeitos graficos

- Responsavel por iluminacao e sombras, rotacao dos aspersores, particulas de agua e efeito visual de umidade do solo.
- Atualiza os efeitos a partir do estado dos setores e do `deltaTime`; nao controla a FSM nem os elementos da interface.
- Mantem a implementacao nos modulos de efeitos (planejados como `scene.js`, `animations.js` e `shaders.js`).

### Integrante 3 — Interface, camera e integracao

- Responsavel pela composicao da aplicacao, camera `PerspectiveCamera`, `OrbitControls`, selecao com `Raycaster`, HUD, FSM, metricas e integracao dos modulos.
- Mantem a implementacao de interface e integracao nos arquivos planejados `main.js`, `controls.js`, `style.css` e `index.html`.
- Nao recria a geometria do integrante 1 nem duplica os efeitos visuais do integrante 2.

Os nomes dos modulos acima sao os planejados na especificacao; verifique os arquivos existentes e combine mudancas de estrutura com a equipe antes de cria-los ou renomea-los. Evite editar arquivos sob responsabilidade de outro integrante. Se a integracao exigir uma mudanca nesses arquivos, coordene-a antes para reduzir conflitos entre branches.

## Contrato de integracao entre setores

- Cada setor e um `THREE.Group` independente, com `userData.sectorId` (1 a 4), `userData.isIrrigating` (boolean) e `userData.moisture` (umidade de 0 a 100).
- O integrante 1 expoe os grupos dos setores e as referencias necessarias a integracao: `userData.sprinklerHead` para o pivô do aspersor e `userData.soilMaterial` para o material do solo.
- As malhas dos setores devem poder ser identificadas pelo Raycaster. A selecao deve ser representada separadamente da cor do solo, que comunica a umidade.
- O integrante 2 consome `isIrrigating`, `moisture` e `deltaTime` para atualizar animacoes e aparencia. Se criar particulas por setor, expoe a referencia em `userData.particleSystem`.
- O integrante 3 e o proprietario do estado da simulacao: a FSM e os controles atualizam `isIrrigating` e `moisture`; HUD e efeitos leem esse estado.
- Antes da integracao, os integrantes devem acordar as assinaturas das funcoes exportadas e a forma de fornecer renderer, cena, setores e `deltaTime`. Nao presuma uma assinatura que ainda nao exista no codigo.

## Regras de implementacao e validacao

- Ao assumir uma task, identifique e informe se ela depende do trabalho de outro integrante; quando houver dependencia, indique o integrante e a task especifica que precisa ser concluida ou acordada antes. Se nao houver, informe explicitamente que a task nao tem dependencia de outro integrante. Nao presuma dependencias nem avance sobre pre-requisitos indefinidos: combine-os com a equipe primeiro.
- Antes de iniciar a implementacao de uma task, atualize a branch-base com `git pull --ff-only` e crie/troque para uma branch propria a partir dela. Nao implemente diretamente em `main` nem misture tasks independentes na mesma branch.
- Ao concluir a task, valide as alteracoes, faca um commit com uma mensagem clara e apresente um titulo e uma descricao de pull request prontos para copiar. Nao faca push nem crie o pull request sem pedido explicito.
- Nunca adicione trailers de coautoria, incluindo `Co-authored-by` ou atribuicao de commit ao Copilot, em mensagens de commit.
- Preserve a arquitetura e convencoes que ja existirem no repositorio; faca mudancas pequenas e restritas a responsabilidade da task.
- Nao invente valores de umidade inicial, taxas de irrigacao/evapotranspiracao (`k_irrig` e `k_evap`), fluxo ou pressao. Se forem necessarios e nao estiverem definidos, solicite os valores ou mantenha-os como configuracao explicita a ser acordada.
- Trate fluxo e pressao como opcionais ate que haja uma implementacao ou requisito definido.
- Nao invente resultados de benchmark ou testes de usabilidade. Registre somente dados realmente coletados.
- Use os scripts e ferramentas ja configurados no projeto. Valide as alteracoes com a verificacao existente mais direcionada.
- Ao concluir uma task, informe os arquivos alterados, os contratos ou dependencias envolvidos e qualquer decisao que ainda dependa da equipe.
