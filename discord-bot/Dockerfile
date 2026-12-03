FROM --platform=linux/amd64 node:24-slim
WORKDIR /app
COPY package.json package-lock.json* ./
RUN if [ -f package-lock.json ]; then npm ci --omit=dev; else npm install --omit=dev; fi
COPY index.mjs ./
COPY lib ./lib
ENV NODE_ENV=production
ENV PORT=8788
EXPOSE 8788
# The Node process installs SIGTERM handling and closes Discord + HTTP cleanly.
STOPSIGNAL SIGTERM
CMD ["npm", "start"]
