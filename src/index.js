import { loadConfig } from './config/index.js';
import { Logger } from './logger/logger.js';
import { CurrencyProviderFactory } from './providers/currency/CurrencyProviderFactory.js';
import { TelegramMessenger } from './messengers/TelegramMessenger.js';
import { BotService } from './services/BotService.js';

function createMessenger(config, logger) {
  const provider = config?.messenger?.provider?.toLowerCase();

  switch (provider) {
    case 'telegram':
      return new TelegramMessenger({
        ...config.messenger.telegram,
        logger,
      });
    default:
      throw new Error(`Неизвестный провайдер мессенджера: "${provider}"`);
  }
}

async function bootstrap() {
  const config = loadConfig();
  const logger = new Logger(config.logging);

  try {
    const currencyProvider = CurrencyProviderFactory.create(config.currency, logger);
    const messenger = createMessenger(config, logger);
    const botService = new BotService({ currencyProvider, logger });

    messenger.onMessage(async (incoming) => {
      const replyText = await botService.handleMessage(incoming);
      if (replyText) {
        await messenger.sendMessage(incoming.chatId, replyText);
      }
    });

    process.once('SIGINT', () => messenger.stop());
    process.once('SIGTERM', () => messenger.stop());

    await messenger.start();
  } catch (error) {
    logger.error('Fatal bot startup error', { error });
    process.exit(1);
  }
}

bootstrap();
