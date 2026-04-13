<<<<<<< HEAD
# eat-in-platform
=======
# Eat In

> Sistema operacional do restaurante físico moderno.

## Stack

| Camada | Tecnologia |
|--------|-----------|
| Frontend | Next.js 15 · TypeScript · Tailwind CSS · Framer Motion |
| Backend | Node.js · Express · TypeScript · Socket.io |
| Banco | PostgreSQL · Prisma ORM |
| Real-time | Socket.io (WebSocket) |
| Auth | JWT |
| Monorepo | npm workspaces |

## Estrutura

```
Eat In/
├── apps/
│   ├── api/                    # Backend Express + Socket.io
│   │   ├── prisma/
│   │   │   ├── schema.prisma
│   │   │   └── seed.ts
│   │   └── src/
│   │       ├── config/         # env, validação
│   │       ├── lib/            # prisma client, jwt
│   │       ├── middleware/     # auth, error handler
│   │       ├── routes/         # auth, menu, orders, kitchen, dashboard
│   │       └── socket/         # handlers Socket.io
│   └── web/                    # Frontend Next.js 15
│       └── src/
│           ├── app/
│           │   ├── menu/[slug]/              # Cardápio público (cliente)
│           │   │   ├── mesa/[tableId]/       # Landing da mesa (QR Code)
│           │   │   └── pedido/[orderId]/     # Acompanhamento do pedido
│           │   └── restaurant/
│           │       ├── login/                # Área staff
│           │       ├── dashboard/            # KPIs + gráficos
│           │       ├── pedidos/              # Gestão de pedidos
│           │       └── cozinha/              # Kanban da cozinha
│           ├── components/
│           │   ├── customer/   # Menu, carrinho, pagamento, status
│           │   ├── restaurant/ # Layout sidebar
│           │   └── ui/         # Button, Badge, Spinner
│           ├── lib/            # api (axios), socket, utils
│           └── store/          # cart (zustand), auth (zustand)
└── packages/
    └── shared/                 # Types + Socket events compartilhados
```

## Início rápido

```bash
# 1. Subir banco de dados
docker compose up -d

# 2. Setup completo (instala, migra, seed)
./setup.sh

# 3. Rodar tudo
npm run dev
```

## URLs

| URL | Descrição |
|-----|-----------|
| `http://localhost:3000` | Landing page |
| `http://localhost:3000/menu/bella-italia` | Cardápio demo |
| `http://localhost:3000/menu/bella-italia/mesa/<tableId>` | Entrada por QR Code |
| `http://localhost:3000/restaurant/login` | Login staff |
| `http://localhost:3000/restaurant/dashboard` | Dashboard |
| `http://localhost:3000/restaurant/pedidos` | Pedidos |
| `http://localhost:3000/restaurant/cozinha` | Cozinha (kanban) |
| `http://localhost:3001/api/health` | Health check API |

## Fluxo completo

```
Cliente escaneia QR Code
        │
        ▼
 /menu/bella-italia/mesa/:tableId   ← verifica mesa via API
        │
        ▼
 /menu/bella-italia                 ← cardápio em tempo real
  (adiciona itens ao carrinho)
        │
        ▼
  POST /api/orders                  ← pedido criado no banco
        │
        ├──▶ Socket: ORDER_NEW  ──▶  Cozinha (kanban) recebe pedido
        │
        ▼
 /menu/bella-italia/pedido/:id      ← cliente acompanha status
        │
        ▼
  Cozinha atualiza status           ← PENDING → PREPARING → READY
        │
        ├──▶ Socket: ORDER_STATUS_UPDATED
        │         └──▶ TABLE_ORDER_UPDATE ──▶ cliente vê atualização
        │
        ▼
  Pedido READY → cliente pode pagar
        │
        ▼
  POST /api/orders/:id/payment      ← pagamento (com divisão de conta)
```

## Credenciais demo

| Papel | Email | Senha |
|-------|-------|-------|
| Owner | owner@bellaitalia.com | owner123 |
| Cozinha | cozinha@bellaitalia.com | kitchen123 |
>>>>>>> c774281 (feat: initial commit - Eat In platform)
