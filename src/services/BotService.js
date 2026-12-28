export const MESSAGES = {
  START: 'Привет! Я бот для получения актуальных курсов валют.\nИспользуйте команду /currency или отправьте пару в формате USD-EUR.',
  ASK_PAIR: 'Введите валютную пару в формате XXX-YYY (например, USD-EUR):',
  ERROR: 'Ошибка: неверный формат валютной пары или сервис временно недоступен. Используйте формат XXX-YYY заглавными буквами (например, USD-EUR).',
};

export class BotService {
  constructor({ currencyProvider, logger = console } = {}) {
    this.currencyProvider = currencyProvider;
    this.logger = logger;
    this.userStates = new Map();
  }

  /**
   * Точка входа для Vercel Webhook (принимает сырой Update от Telegram)
   */
  async handleUpdate(update, messenger) {
    const msg = update?.message;
    if (!msg || !msg.text) return;

    const chatId = msg.chat.id;
    const replyText = await this.handleMessage({
      chatId,
      text: msg.text,
    });

    if (replyText && messenger) {
      await messenger.sendMessage(chatId, replyText);
    }
  }

  /**
   * Основной обработчик сообщений (возвращает текст ответа)
   */
  async handleMessage({ chatId, text }) {
    if (!text) return MESSAGES.ERROR;

    const trimmed = text.trim();

    // 1. Команда /start
    if (trimmed === '/start') {
      this.userStates.delete(chatId);
      return MESSAGES.START;
    }

    // 2. Команда /currency
    if (trimmed === '/currency') {
      this.userStates.set(chatId, 'AWAITING_PAIR');
      return MESSAGES.ASK_PAIR;
    }

    // 3. Проверка формата строго заглавными буквами XXX-YYY (как требует тест №2: 'usd-eur' -> ошибка)
    const rawPair = trimmed.startsWith('/currency ')
      ? trimmed.replace('/currency ', '').trim()
      : trimmed;

    const match = rawPair.match(/^([A-Z]{3})-([A-Z]{3})$/);

    if (!match) {
      return MESSAGES.ERROR;
    }

    const [, base, target] = match;
    this.userStates.delete(chatId);

    try {
      const rate = await this.currencyProvider.getRate(base, target);
      if (rate === undefined || rate === null) {
        return MESSAGES.ERROR;
      }
      return `Текущий курс ${base} к ${target}: ${rate}.`;
    } catch (error) {
      if (this.logger && typeof this.logger.error === 'function') {
        this.logger.error('Currency fetch error:', error);
      }
      return MESSAGES.ERROR;
    }
  }
}




