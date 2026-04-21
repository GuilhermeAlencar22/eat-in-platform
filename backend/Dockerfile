FROM node:20-alpine

WORKDIR /app

# Copy root workspace files
COPY package.json package-lock.json .npmrc ./
COPY packages/shared ./packages/shared
COPY backend ./backend

# Install all workspace dependencies from root
RUN npm install

# Build shared package then backend
RUN cd backend && npx prisma generate && npm run build

EXPOSE 3001

CMD cd /app/backend && npx prisma migrate deploy && node dist/index.js
