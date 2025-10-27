
const express = require('express');
const app = express();
const port = 3000;

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

const BITRIX_WEBHOOK_URL = process.env.BITRIX_WEBHOOK_URL
  || 'https://krugosvet.bitrix24.kz/rest/49/3ynqu12nzzh9fvav/';
const BITRIX_APP_TOKEN = process.env.BITRIX_APP_TOKEN || null;

async function bx(method, params = {}, { timeoutMs = 8000 } = {}) {
  const url = `${BITRIX_WEBHOOK_URL.replace(/\/?$/, '/')}${method}`;
  const body = new URLSearchParams(Object.entries(params).map(([k, v]) => [k, String(v)]));
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), timeoutMs);

  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body,
      signal: ac.signal,
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok || json.error) {
      const m = json.error_description || json.error || res.statusText || 'Unknown error';
      throw new Error(`${method} → ${m}`);
    }
    return json.result;
  } catch (e) {
    console.error('[bx] error:', e.message, { method, params });
    throw e;
  } finally {
    clearTimeout(t);
  }
}

function extractDealId(body) {
  return body?.data?.FIELDS?.ID
    ?? body?.['data[FIELDS][ID]']
    ?? body?.deal_id
    ?? null;
}

async function getDealSemantic(dealId, body) {
  const fromHook =
    body?.data?.FIELDS?.STAGE_SEMANTIC_ID ??
    body?.['data[FIELDS][STAGE_SEMANTIC_ID]'];
  if (fromHook) return fromHook;
  const d = await bx('crm.deal.get', { ID: String(dealId) });
  return d?.STAGE_SEMANTIC_ID || null;
}

async function finishOpenlinesChatIfAny(dealId) {
  const chatId = await bx('imopenlines.crm.chat.getLastId', {
    CRM_ENTITY_TYPE: 'DEAL',
    CRM_ENTITY: String(dealId),
  });

  if (!chatId || Number(chatId) <= 0) {
    console.log(`[openlines] чат не найден для сделки ${dealId} (result=${chatId})`);
    return { found: false, finished: false };
  }

  await bx('imopenlines.operator.another.finish', { CHAT_ID: String(chatId) });
  console.log(`[openlines] чат #${chatId} завершён (deal ${dealId})`);
  return { found: true, finished: true, chatId };
}

app.get('/', (_, res) => res.send('OK'));

app.post('/', (req, res) => {
  res.sendStatus(200);

  (async () => {
    try {
      const { event, auth } = req.body || {};
      const dealId = extractDealId(req.body);

      if (BITRIX_APP_TOKEN && auth?.application_token !== BITRIX_APP_TOKEN) {
        console.warn('[hook] invalid application_token, ignore');
        return;
      }

      if (event !== 'ONCRMDEALUPDATE') {
        console.log('[hook] skip event:', event);
        return;
      }

      if (!dealId) {
        console.warn('[hook] dealId not found');
        return;
      }

      const semantic = await getDealSemantic(dealId, req.body);
      console.log('[deal]', { dealId, semantic });

      if (semantic === 'F') {
        await finishOpenlinesChatIfAny(dealId);
      } else {
        console.log('[deal] не в провале — чат не трогаем');
      }
    } catch (e) {
      console.error('[hook] error:', e.message);
    }
  })();
});

app.listen(port, () => {
  console.log(`Приложение слушает на http://localhost:${port}`);
});
