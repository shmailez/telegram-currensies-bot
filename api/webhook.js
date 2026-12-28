import { Logger } from '../src/logger/logger.js';
import { CurrencyProviderFactory } from '../src/providers/currency/CurrencyProviderFactory.js';
import { TelegramMessenger } from '../src/messengers/TelegramMessenger.js';
import { BotService } from '../src/services/BotService.js';

const token = process.env.TELEGRAM_BOT_TOKEN;
const secretToken = process.env.TELEGRAM_WEBHOOK_SECRET;

const logger = new Logger({ logFile: null, silent: false });

const currencyProvider = CurrencyProviderFactory.create(
  {
    provider: process.env.CURRENCY_PROVIDER || 'frankfurter',
    frankfurter: {
      baseUrl: process.env.FRANKFURTER_BASE_URL || 'https://frankfurter.dev',
    },
  },
  logger
);

const messenger = new TelegramMessenger({
  token,
  logger,
});

const botService = new BotService({ currencyProvider, logger });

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
    logger.error('Webhook error', { error });
    return res.status(200).json({ ok: false });
  }
}

