FROM node:22-alpine
WORKDIR /app
COPY collector.mjs .
USER node
EXPOSE 9105
CMD ["node", "collector.mjs"]
