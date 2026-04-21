FROM node:20-alpine

WORKDIR /app

# Copy root workspace files
COPY package.json package-lock.json .npmrc ./
COPY packages/shared ./packages/shared
COPY frontend ./frontend

# Install all workspace dependencies from root
RUN npm install

# Build frontend
RUN cd frontend && npm run build

EXPOSE 3000

CMD cd /app/frontend && npm run start
