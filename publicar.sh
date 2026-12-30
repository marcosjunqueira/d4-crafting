#!/bin/sh
# Monta dist/ só com os arquivos públicos do app (sem inventário, testes ou ferramentas).
set -e
cd "$(dirname "$0")"
rm -rf dist
mkdir -p dist/data dist/i18n dist/icons
cp index.html style.css app.js engine.js dist/
cp data/*.js dist/data/
cp i18n/*.js dist/i18n/
cp icons/*.png dist/icons/
