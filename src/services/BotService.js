export const MESSAGES = {
  START:
    'Привет! Я помогу тебе узнать текущие курсы валют.\n' +
    'Напиши /currency для получения списка доступных валют.',
  ASK_PAIR: 'Введи валютную пару в формате USD-EUR, чтобы узнать курс обмена.',
  ERROR:
    'Ой! Что-то пошло не так. Убедись, что ввел валютную пару в формате USD-EUR, или попробуй позже.',
  UNKNOWN_COMMAND: 'Используй /start для начала работы или /currency для запроса курса валют.',
};

const PAIR_REGEX = /^([A-Z]{3})-([A-Z]{3})$/;

export class BotService {
  constructor({ currencyProvider, logger }) {
    this.currencyProvider = currencyProvider;
    this.logger = logger;
    // Хранит chatId пользователей, от которых бот ждёт ввод валютной пары
    this.awaitingPairChats = new Set();
  }

  /**
   * Обрабатывает входящее сообщение и возвращает текст ответа для пользователя.
   */
  async handleMessage({ chatId, text }) {
    const input = (text || '').trim();

    try {
      if (input === '/start') {
        this.awaitingPairChats.delete(chatId);
        return MESSAGES.START;
      }

      if (input === '/currency') {
        this.awaitingPairChats.add(chatId);
        return MESSAGES.ASK_PAIR;
      }

      // Проверяем ввод пары, если пользователь ранее вызвал /currency или сразу прислал пару
      const isAwaitingPair = this.awaitingPairChats.has(chatId);
      const match = input.match(PAIR_REGEX);

      if (!match) {
        if (isAwaitingPair) {
          this.logger?.warn('Invalid currency pair format', { chatId, input });
          return MESSAGES.ERROR;
        }
        return MESSAGES.UNKNOWN_COMMAND;
      }

      const [, base, target] = match;
      const rate = await this.currencyProvider.getRate(base, target);

      this.awaitingPairChats.delete(chatId);
      const formattedRate = Number.isInteger(rate) ? rate.toFixed(2) : String(rate);

      return `Текущий курс ${base} к ${target}: ${formattedRate}.`;
    } catch (error) {
      this.logger?.error('BotService handleMessage error', {
        chatId,
        input,
        error,
      });
      return MESSAGES.ERROR;
    }
  }
}
