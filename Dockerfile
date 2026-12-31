# 1. Build the extension, the scanner and the dashboard
FROM node:22-alpine AS web
WORKDIR /srv
COPY package*.json ./
RUN npm ci
COPY core core
COPY extension extension
COPY demo-shop demo-shop
COPY dashboard dashboard
RUN npm run build

# 2. Run the API, which also serves the dashboard and the test shop
FROM python:3.12-slim
WORKDIR /srv/backend
ENV PYTHONUNBUFFERED=1
COPY backend/requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt
COPY backend/app ./app
COPY core/model.json /srv/core/model.json
COPY --from=web /srv/demo-shop /srv/demo-shop
COPY --from=web /srv/dashboard/dist /srv/dashboard/dist
RUN useradd --system unmask && chown unmask /srv/backend
USER unmask
EXPOSE 8000
CMD ["sh", "-c", "uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000} --proxy-headers --forwarded-allow-ips='*'"]
