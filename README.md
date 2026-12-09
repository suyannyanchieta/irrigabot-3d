# irrigabot-3d
Simulador visual interativo de irrigação agrícola por aspersores - Projeto de Computação Gráfica.

## Benchmark gráfico

O benchmark isolado pode ser aberto em `/benchmark.html` durante o desenvolvimento
(`npm run dev`) ou em `/benchmark.html` na prévia de produção (`npm run build` e
`npm run preview`). Ele não altera a aplicação oficial, sua FSM, a umidade dos setores
nem os módulos gráficos compartilhados.

Os cenários A (repouso, zero aspersores) e B (carga máxima, quatro aspersores) são os
cenários obrigatórios da especificação acadêmica. C (um aspersor) e D (dois aspersores)
são complementares. Cada repetição aquece por 10 segundos e mede por 60 segundos;
o padrão é três repetições, configurável para um valor maior. “Executar todos” executa
os quatro cenários na ordem A, B, C e D.

A câmera percorre a mesma órbita determinística de 60 segundos em cada repetição.
Iluminação HemisphereLight/DirectionalLight, sombras de 2048 × 2048, shaders de umidade,
materiais PBR, texturas e partículas são os módulos reais da aplicação. A câmera segue
FOV 45°, near 0.1 e far 500. O módulo oficial `configureLighting` seleciona
`THREE.PCFShadowMap`; essa é a opção compatível e efetivamente usada pela versão atual
do Three.js, em vez de uma configuração alternativa de shadow mapping.

A resolução inicial é 1920 × 1080 com pixel ratio 1 e pode ser alterada antes da coleta.
O benchmark aguarda o carregamento de modelos/texturas e a compilação dos shaders antes
de habilitar as medições. Umidade inicial é lida do modelo oficial e fica constante entre
os cenários. No benchmark, o estado de irrigação é mantido diretamente nos grupos dos
setores em cada quadro, sem chamar a FSM; assim, os quatro aspersores do cenário B
permanecem ativos sem alterar o comportamento da aplicação oficial.

O intervalo entre callbacks de quadro é medido por `performance.now()` e alimenta FPS
médio (quadros divididos pelo tempo medido), mínimo e máximo, além de frame time médio,
P95 e P99 (percentil nearest-rank). O tempo CPU da chamada `renderer.render()` é
registrado separadamente e não representa processamento/tempo da GPU. Draw calls e
triângulos usam `renderer.info.render`; partículas ativas são contadas nos buffers reais.
Se a aba ficar em segundo plano, o contexto WebGL for perdido ou o buffer mudar, a
repetição em andamento é descartada e a execução é invalidada.

Use **Iniciar cenário** para repetir o cenário selecionado, **Executar todos os cenários**
para executar a bateria completa ou **Cancelar** para interromper a execução. CSV contém
quadros brutos, resumos por repetição e agregados por cenário quando todas as repetições
planejadas terminarem. O arquivo também registra navegador, GPU quando o navegador expõe
essa informação, resolução, umidade inicial e commit do build. Os resultados só são
criados por uma execução real no navegador; não há métricas predefinidas ou simuladas.
