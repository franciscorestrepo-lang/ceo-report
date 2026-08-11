#!/usr/bin/env bash
# ceo-lifeos → sube el proyecto al repo EXISTENTE franciscorestrepo-lang/ceo-report.
# Requiere GitHub CLI autenticado: gh auth login   (una sola vez, si no lo has hecho)
#
# Uso:
#   unzip ceo-lifeos.zip && cd ceo-lifeos
#   ./setup-github.sh
#
set -euo pipefail

OWNER="franciscorestrepo-lang"
REPO="ceo-report"
REMOTE_URL="https://github.com/${OWNER}/${REPO}.git"

if ! command -v git >/dev/null 2>&1; then
  echo "Falta git."; exit 1
fi

if [ ! -d .git ]; then
  git init -q
  git branch -M main
fi
git add -A
git commit -q -m "ceo-lifeos: primer commit" || echo "(nada nuevo que commitear)"

if git remote get-url origin >/dev/null 2>&1; then
  git remote set-url origin "$REMOTE_URL"
else
  git remote add origin "$REMOTE_URL"
fi

echo "→ Subiendo a https://github.com/${OWNER}/${REPO} …"
echo "  Si el repo en GitHub ya tiene commits (README inicial, licencia, etc.),"
echo "  este push se rechazará. En ese caso corre:"
echo "    git pull origin main --allow-unrelated-histories"
echo "  resuelve el conflicto si aparece (probablemente en README.md) y repite:"
echo "    git push -u origin main"
echo

git push -u origin main

echo
echo "Listo. Repo: https://github.com/${OWNER}/${REPO}"
echo
echo "Siguiente paso en Netlify:"
echo "  1. Add new site → Import an existing project → elige ese repositorio."
echo "  2. Site settings → Environment variables → carga todo lo de .env.example"
echo "     (deja REDACT_PII=true porque el repo es público)."
echo "  3. Deploy. El build corre 'npm run build' y falla si algo no compila."
echo "  4. Registra la app en Microsoft Entra ID: instrucciones en README.md, sección 3."

