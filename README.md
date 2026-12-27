# STZLyrics

Letra sincronizada na área de trabalho do Windows, palavra por palavra, para qualquer player que apareça nos controles de mídia do sistema (Spotify, navegador e outros). As letras vêm do [LRCLib](https://lrclib.net).

> Versão 2, refeita com Tauri, React e Python. A versão 1, em Python e Qt, terminou na 1.3.0.

## Como é feito

```text
backend/    Python: posição da música, letras, cache e configurações. Sem interface.
frontend/   React e Tailwind: a letra na tela e a janela de configurações.
src-tauri/  Casca Tauri: janelas, bandeja e o processo Python. Quase não muda.
```

O backend manda a faixa, a letra com os tempos e o relógio da música, uma mensagem JSON por linha. A tela anima sozinha a partir disso: o CSS recebe o atraso de cada palavra, sem trocar mensagens a cada quadro.

## Desenvolvimento

Precisa de Python 3.10+, Node 22+ e Rust.

```powershell
python -m venv backend/.venv
backend/.venv/Scripts/python -m pip install -e "backend[dev]"
npm install
npm run dev
```

- **Mudou o frontend:** atualiza na hora.
- **Mudou o backend:** encerre o processo Python ou reinicie `npm run dev`; nada é compilado.
- **Só a interface:** `npm run dev:web` abre no navegador com uma música de demonstração, em `http://localhost:1427` e `/overlay.html`. Aceita `?at=9.4&paused`, para congelar um instante, e `?settings={"mode":"karaoke"}`.

Use a variável `STZLYRICS_DATA` para testar com outra pasta de dados. A padrão é `%APPDATA%\STZLyrics`.

## Testes

```powershell
npm test
```

```powershell
backend/.venv/Scripts/python -m pytest backend
```

## Gerar o instalador

```powershell
npm run release
```

O instalador sai em `src-tauri/target/release/bundle/nsis`.

## Publicar uma versão

O app procura versões novas no GitHub Releases ao abrir e a cada 6 horas. Para publicar uma, mude a versão (cria o commit e a tag) e envie:

```powershell
npm version 2.0.0
```

```powershell
git push --follow-tags
```

Se existir `docs/releases/v2.0.0.md`, ele vira as notas da versão; o site lê os destaques em negrito de cada idioma.

O GitHub Actions testa, gera o instalador, assina e publica. Versões com sufixo, como `2.1.0-beta.1`, saem como pré-lançamento e não são oferecidas a quem já tem o app.

A assinatura usa a secret `TAURI_SIGNING_PRIVATE_KEY`. No PC, `npm run release` usa `~/.tauri/stzlyrics.key` se existir. Se a chave se perder, crie outra e troque a `pubkey` em `src-tauri/tauri.conf.json`; quem já tem o app instala a versão seguinte à mão.

## Licenças

As fontes em `frontend/src/assets/fonts` usam a SIL Open Font License; os textos estão na mesma pasta.
