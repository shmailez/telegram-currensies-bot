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

async function dispatchReply(messenger, chatId, response) {
  if (!response) return;

  if (typeof response === 'object' && response.text) {
    await messenger.sendMessage(chatId, response.text, response.extra || {});
    return;
  }

  await messenger.sendMessage(chatId, String(response));
}

async function bootstrap() {
  const config = loadConfig();
  const logger = new Logger(config.logging);

  try {
    const currencyProvider = CurrencyProviderFactory.create(config.currency, logger);
    const messenger = createMessenger(config, logger);
    const botService = new BotService({ currencyProvider, logger });

    messenger.onMessage(async (incoming) => {
      try {
        if (typeof messenger.sendTyping === 'function') {
          await messenger.sendTyping(incoming.chatId).catch(() => {});
        }

        const response = await botService.handleMessage(incoming);
        await dispatchReply(messenger, incoming.chatId, response);
      } catch (error) {
        logger.error('Failed to process incoming message', {
          chatId: incoming?.chatId,
          error: error?.message || error,
        });
      }
    });

    let isShuttingDown = false;
    const shutdown = async (signal) => {
      if (isShuttingDown) return;
      isShuttingDown = true;

      logger.info(`Received ${signal}, shutting down gracefully...`);
      try {
        await messenger.stop();
        process.exit(0);
      } catch (error) {
        logger.error('Error during graceful shutdown', { error });
        process.exit(1);
      }
    };

    process.once('SIGINT', () => shutdown('SIGINT'));
    process.once('SIGTERM', () => shutdown('SIGTERM'));

    await messenger.start();
  } catch (error) {
    logger.error('Fatal bot startup error', { error });
    process.exit(1);
  }
}

bootstrap();

