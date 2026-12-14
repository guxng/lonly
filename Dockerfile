FROM node:24-alpine

WORKDIR /app

COPY package.json server.js ./
COPY lib ./lib
COPY assets ./assets
COPY index.html ./

ENV HOST=0.0.0.0
ENV PORT=4173
ENV NODE_ENV=production

# 数据（账号、内容、上传文件）保存在 /app/data，建议挂载卷
VOLUME ["/app/data"]

EXPOSE 4173

CMD ["node", "server.js"]
