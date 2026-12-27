import { BotService } from '../src/services/BotService.js';
import { TelegramMessenger } from '../src/adapters/TelegramMessenger.js';
import { CurrencyProviderFactory } from '../src/providers/CurrencyProviderFactory.js';

const token = process.env.TELEGRAM_BOT_TOKEN;
const secretToken = process.env.TELEGRAM_WEBHOOK_SECRET;

// Инициализируем зависимости вне handler, чтобы Vercel переиспользовал их при частых запросах
const messenger = new TelegramMessenger(token);
const provider = CurrencyProviderFactory.create(process.env.CURRENCY_PROVIDER || 'frankfurter');
const botService = new BotService(messenger, provider, console);

export default async function handler(req, res) {
  // 1. Telegram шлёт обновления только методом POST
  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, error: 'Method Not Allowed' });
  }

  // 2. Защита эндпоинта секретным токеном
  if (secretToken && req.headers['x-telegram-bot-api-secret-token'] !== secretToken) {
    return res.status(401).json({ ok: false, error: 'Unauthorized' });
  }

  try {
    // 3. Передаем тело запроса от Telegram в BotService и обязательно ждём завершения (await)
    await botService.handleUpdate(req.body);
    return res.status(200).json({ ok: true });
  } catch (error) {
    console.error('Webhook processing error:', error);
    // Возвращаем 200, чтобы Telegram не зацикливал отправку проблемного сообщения
    return res.status(200).json({ ok: false });
  }
}
