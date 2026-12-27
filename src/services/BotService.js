export class BotService {
  constructor(messenger, currencyProvider, logger = console) {
    this.messenger = messenger;
    this.currencyProvider = currencyProvider;
    this.logger = logger;
  }

  async handleUpdate(update) {
    const message = update?.message;
    if (!message || !message.text) return;

    const chatId = message.chat.id;
    const text = message.text.trim();

    // 1. Команда /start
    if (text === '/start') {
      await this.messenger.sendMessage(
        chatId,
        'Привет! Отправь валютную пару в формате `USD-EUR` или команду `/currency USD-EUR`, чтобы узнать актуальный курс.'
      );
      return;
    }

    // 2. Команда /currency без параметров
    if (text === '/currency') {
      await this.messenger.sendMessage(
        chatId,
        'Укажите валютную пару. Например: `USD-EUR` или `USD-KZT`'
      );
      return;
    }

    // 3. Извлекаем пару из "/currency USD-EUR" или просто "USD-EUR"
    const rawPair = text.startsWith('/currency ')
      ? text.replace('/currency ', '').trim()
      : text;

    const match = rawPair.toUpperCase().match(/^([A-Z]{3})-([A-Z]{3})$/);

    if (!match) {
      await this.messenger.sendMessage(
        chatId,
        'Неверный формат. Используйте формат `ВАЛЮТА1-ВАЛЮТА2`, например: `USD-EUR`'
      );
      return;
    }

    const [, base, target] = match;

    try {
      const rate = await this.currencyProvider.getRate(base, target);
      await this.messenger.sendMessage(
        chatId,
        `Курс **1 ${base}** = **${rate} ${target}**`
      );
    } catch (error) {
      this.logger.error('Currency fetch error:', error);
      await this.messenger.sendMessage(
        chatId,
        `Не удалось получить курс для пары ${base}-${target}. Проверьте коды валют.`
      );
    }
  }
}
