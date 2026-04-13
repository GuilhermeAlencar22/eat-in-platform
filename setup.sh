#!/usr/bin/env bash
set -e

BOLD='\033[1m'
GREEN='\033[0;32m'
CYAN='\033[0;36m'
YELLOW='\033[1;33m'
RESET='\033[0m'

echo ""
echo -e "${BOLD}${CYAN}  Eat In — Setup${RESET}"
echo -e "${CYAN}  ─────────────────────────────────────${RESET}"
echo ""

# 1. Install dependencies
echo -e "${BOLD}[1/4] Instalando dependências...${RESET}"
npm install
echo -e "${GREEN}✓ Dependências instaladas${RESET}"
echo ""

# 2. Generate Prisma client
echo -e "${BOLD}[2/4] Gerando Prisma Client...${RESET}"
npm run db:generate --workspace=apps/api
echo -e "${GREEN}✓ Prisma Client gerado${RESET}"
echo ""

# 3. Push schema to DB
echo -e "${BOLD}[3/4] Sincronizando banco de dados...${RESET}"
echo -e "${YELLOW}⚠  Certifique-se que o PostgreSQL está rodando (docker compose up -d)${RESET}"
read -p "Pressione ENTER quando o banco estiver disponível..."
npm run db:push
echo -e "${GREEN}✓ Schema sincronizado${RESET}"
echo ""

# 4. Seed
echo -e "${BOLD}[4/4] Populando dados de demonstração...${RESET}"
npm run db:seed
echo -e "${GREEN}✓ Seed concluído${RESET}"
echo ""

echo -e "${BOLD}${GREEN}  Setup completo!${RESET}"
echo ""
echo -e "  Para iniciar o projeto:"
echo -e "  ${CYAN}npm run dev${RESET}"
echo ""
echo -e "  URLs:"
echo -e "  ${CYAN}Frontend:${RESET}  http://localhost:3000"
echo -e "  ${CYAN}API:${RESET}       http://localhost:3001"
echo -e "  ${CYAN}Menu demo:${RESET} http://localhost:3000/menu/bella-italia"
echo ""
echo -e "  Credenciais:"
echo -e "  ${CYAN}Owner:${RESET}    owner@bellaitalia.com / owner123"
echo -e "  ${CYAN}Cozinha:${RESET}  cozinha@bellaitalia.com / kitchen123"
echo ""
