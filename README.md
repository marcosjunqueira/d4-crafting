# D4 — Planejador de Crafting

Abra `index.html` no navegador (não precisa de servidor). Os dados ficam salvos no próprio navegador.

- Metas: gemas, itens únicos/míticos, míticos por slot, itens com atributos.
- Inventário: o que você já tem.
- Plano: o que falta, ordem de craft, conversões, rota de bosses.

## Traduções
Termos do jogo ficam em `i18n/pt-BR.js`. Vazio = mostra o inglês.

## Atualizar os dados
- Drops e afixos: `python3 tools/update_data.py` (lê o Cliptis).
- Receitas e custos: editar `data/recipes.js` à mão (fonte: Maxroll).

## Testes
`node --test tests/`

## Publicar

```sh
./publicar.sh && npx --yes cf@latest deploy dist
```

No ar em https://d4-crafting.marcos-junqueira.workers.dev (Cloudflare Workers, só arquivos estáticos).
