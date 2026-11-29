# Simulado 47º Exame da OAB — PWA (Prova Tipo 1)

Aplicativo web progressivo (**PWA**) offline-first e responsivo (celular e notebook) para o **Simulado do 47º Exame de Ordem Unificado da OAB** (Caderno Tipo 1 – Branca, Gabarito Definitivo de 06/09/2026).

## Recursos

- **80 questões objetivas** com conferência pelo gabarito definitivo e fundamentação legal.
- **Modo Conferência Imediata** e **Modo Prova Simulada** (corrigir ao final).
- **Cronômetro de 5 horas** com pausa automática ao sair da aba.
- **Filtros** por disciplina e status (todas, pendentes, acertos, erros) + **Grade rápida 1–80**.
- **Termômetro de aprovação** na 1ª Fase (corte 40/80, já contabilizando +1 ponto oficial da Q47 anulada).
- **Otimizado para Celular e Notebook**:
  - No celular: resumo compacto no topo, barra inferior fixa (`Anterior`, `Conferir`, `Q01/80`, `Próxima`), gesto de deslizar (swipe) e painel deslizante (drawer) para a grade e filtros.
  - No notebook: layout em 2 colunas com painel lateral fixo (`sticky`), ajuste de tamanho de fonte (`A-`/`A+`) e atalhos de teclado (`A`–`D`, `Enter`, `←`/`→`).
- **PWA Instalável e Offline**: `manifest.webmanifest`, `sw.js` (Service Worker com cache offline) e persistência local via `localStorage`.
- **Exportação de relatório** em `.txt` com desempenho por disciplina e folha de respostas.

## Publicação no GitHub Pages

1. Suba este repositório para o GitHub.
2. Em **Settings → Pages**, selecione **Deploy from a branch**, escolha a branch `main` (pasta `/root`) e salve.
3. Acesse a URL publicada em HTTPS no celular ou notebook e toque em **Instalar App** (ou *Adicionar à tela inicial* no iOS/Android).

## Execução Local

Como Service Workers exigem HTTP/HTTPS (`localhost` ou domínio), execute um servidor estático simples:

```bash
python -m http.server 8080
```

Depois acesse `http://localhost:8080`.
