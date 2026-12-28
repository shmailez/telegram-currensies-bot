import { CurrencyProviderFactory } from '../src/providers/currency/CurrencyProviderFactory.js';
import { TelegramMessenger } from '../src/messengers/TelegramMessenger.js';
import { BotService } from '../src/services/BotService.js';

const token = process.env.TELEGRAM_BOT_TOKEN;
const secretToken = process.env.TELEGRAM_WEBHOOK_SECRET;

// Важно: проверьте, как именно создаётся TelegramMessenger в вашем src/index.js
// (обычно это new TelegramMessenger({ token, logger: console }) или new TelegramMessenger(token))
const messenger = new TelegramMessenger({ token, logger: console });

const currencyProvider = CurrencyProviderFactory.create(
  process.env.CURRENCY_PROVIDER || 'frankfurter',
  { logger: console }
);

const botService = new BotService({ currencyProvider, logger: console });

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, error: 'Method Not Allowed' });
  }

  if (secretToken && req.headers['x-telegram-bot-api-secret-token'] !== secretToken) {
    return res.status(401).json({ ok: false, error: 'Unauthorized' });
  }

  try {
    await botService.handleUpdate(req.body, messenger);
    return res.status(200).json({ ok: true });
  } catch (error) {
    console.error('Webhook error:', error);
    return res.status(200).json({ ok: false });
  }
}

