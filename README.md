# Number Match

Clone do jogo **Number Match** (easybrain) — um PWA em JavaScript puro, instalável e que funciona offline. Sem build, sem dependências.

## Como jogar

Conecte dois números que sejam **iguais** ou que **somem 10**, desde que estejam:

- **adjacentes** na horizontal, vertical ou diagonal (ignorando células já removidas no caminho), **ou**
- **consecutivos na ordem de leitura** (esquerda→direita, cima→baixo), pulando as células já removidas — inclusive na virada do fim de uma linha para o início da próxima.

Ao formar um par, as duas células somem. Linhas totalmente vazias são removidas (bônus de pontos). Quando o tabuleiro fica vazio, você vence.

### Controles

- **Adicionar** — copia todos os números restantes para o fim do tabuleiro (garante progressão quando travar).
- **Dica** — destaca um par jogável.
- **Desfazer** — volta a última jogada (até 30 níveis).
- **Novo** — recomeça o jogo.

O progresso é salvo automaticamente no navegador (`localStorage`).

## Rodar localmente

```bash
node serve.js
# abre http://localhost:8080
```

Qualquer servidor estático também funciona (GitHub Pages, `npx serve`, etc.).

## Estrutura

- `js/game.js` — lógica pura do jogo (regras de conexão/match, add, dica). Testável via Node.
- `js/app.js` — interface, seleção por toque/clique, placar, persistência e undo.
- `index.html`, `css/styles.css` — tela e estilo (mobile-first, dark mode automático).
- `manifest.webmanifest`, `service-worker.js` — recursos de PWA (instalável/offline).
- `serve.js` — servidor estático mínimo (Node, sem dependências).
