FROM node:24-alpine
WORKDIR /app
COPY . .
ENV HOST=0.0.0.0 PORT=3000 DB_PATH=/data/app.sqlite
EXPOSE 3000
CMD ["node","src/server.mjs"]