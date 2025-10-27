# Server-Parametr

Bitrix24 webhook server для обработки обновлений сделок и завершения чатов.

## Установка

```bash
npm install
```

## Запуск

```bash
npm start
```

## Переменные окружения

- `BITRIX_WEBHOOK_URL` - URL вебхука Bitrix24 (по умолчанию: https://krugosvet.bitrix24.kz/rest/49/3ynqu12nzzh9fvav/)
- `BITRIX_APP_TOKEN` - Токен приложения для авторизации (опционально)
- `PORT` - Порт сервера (по умолчанию: 3000)

## Функциональность

Сервер обрабатывает события `ONCRMDEALUPDATE` и автоматически завершает чаты OpenLines, когда сделка переходит в статус "Провал" (semantic = 'F').

