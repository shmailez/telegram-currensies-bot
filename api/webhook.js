import { BotService } from '../src/services/BotService.js';
import { TelegramMessenger } from '../src/adapters/TelegramMessenger.js';
import { FrankfurterProvider } from '../src/providers/currency/FrankfurterProvider.js';

const token = process.env.TELEGRAM_BOT_TOKEN;
const secretToken = process.env.TELEGRAM_WEBHOOK_SECRET;

const messenger = new TelegramMessenger(token);
const currencyProvider = new FrankfurterProvider({
  baseUrl: 'https://api.frankfurter.dev/v1',
  logger: console,
});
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

