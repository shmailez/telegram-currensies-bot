const MAX_TELEGRAM_TEXT_LENGTH = 4000;
const PAIR_REGEX = /^([A-Z]{3})-([A-Z]{3})$/;

const FEATURED_CURRENCIES = ['USD', 'EUR', 'KZT', 'RUB', 'GBP', 'CNY', 'JPY', 'CHF'];

const POPULAR_PAIRS_KEYBOARD = {
  inline_keyboard: [
    [
      { text: '🇺🇸 USD → 🇪🇺 EUR', callback_data: 'PAIR:USD-EUR' },
      { text: '🇪🇺 EUR → 🇺🇸 USD', callback_data: 'PAIR:EUR-USD' },
    ],
    [
      { text: '🇺🇸 USD → 🇰🇿 KZT', callback_data: 'PAIR:USD-KZT' },
      { text: '🇪🇺 EUR → 🇰🇿 KZT', callback_data: 'PAIR:EUR-KZT' },
    ],
    [
      { text: '🇺🇸 USD → 🇬🇧 GBP', callback_data: 'PAIR:USD-GBP' },
      { text: '🇺🇸 USD → 🇨🇳 CNY', callback_data: 'PAIR:USD-CNY' },
    ],
  ],
};

export const MESSAGES = {
  START:
    'Привет! Я бот для получения актуальных курсов валют.\n' +
    'Используйте команду /currency, чтобы увидеть доступные валютные пары, или сразу отправьте пару в формате USD-EUR.',
  ASK_PAIR: 'Введите валютную пару в формате XXX-YYY (например, USD-EUR) или выберите из популярных:',
  ERROR:
    'Ошибка: неверный формат валютной пары или сервис временно недоступен. Используйте формат XXX-YYY заглавными буквами (например, USD-EUR).',
};

export class BotService {
  constructor({ currencyProvider, logger = console } = {}) {
    this.currencyProvider = currencyProvider;
    this.logger = logger;
    this.userStates = new Map();
  }

  /**
   * Единая точка входа для Vercel Webhook (текстовые сообщения + нажатия на Inline-кнопки)
   */
  async handleUpdate(update, messenger) {
    if (!update || !messenger) return;

    // 1. Обработка нажатия на Inline-кнопку
    if (update.callback_query) {
      await this._handleCallbackQuery(update.callback_query, messenger);
      return;
    }

    // 2. Обработка входящего сообщения
    const message = update.message;
    if (!message?.text || !message.chat?.id) return;

    const chatId = message.chat.id;
    await this._notifyTyping(messenger, chatId);

    const response = await this.handleMessage({
      chatId,
      text: message.text,
    });

    await this._dispatchResponse(messenger, chatId, response);
  }

  /**
   * Основная бизнес-логика обработки команд и запросов курса
   */
  async handleMessage({ chatId, text }) {
    if (!text || typeof text !== 'string') {
      return MESSAGES.ERROR;
    }

    const trimmed = text.trim();

    if (trimmed === '/start') {
      this.userStates.delete(chatId);
      return {
        text: MESSAGES.START,
        extra: { reply_markup: POPULAR_PAIRS_KEYBOARD },
      };
    }

    if (trimmed === '/currency') {
      this.userStates.set(chatId, 'AWAITING_PAIR');
      return await this._buildCurrenciesPrompt();
    }

    const rawPair = trimmed.startsWith('/currency ')
      ? trimmed.slice('/currency '.length).trim()
      : trimmed;

    const match = rawPair.match(PAIR_REGEX);
    if (!match) {
      return MESSAGES.ERROR;
    }

    const [, base, target] = match;
    this.userStates.delete(chatId);

    try {
      const rate = await this.currencyProvider.getRate(base, target);
      if (typeof rate !== 'number' || Number.isNaN(rate)) {
        return MESSAGES.ERROR;
      }
      return `Текущий курс ${base} к ${target}: ${rate}.`;
    } catch (error) {
      this._logError('Currency rate fetch failed', error, { base, target });
      return MESSAGES.ERROR;
    }
  }

  async _buildCurrenciesPrompt() {
    if (typeof this.currencyProvider?.getCurrencies !== 'function') {
      return MESSAGES.ASK_PAIR;
    }

    try {
      const currenciesMap = await this.currencyProvider.getCurrencies();
      const allCodes = Object.keys(currenciesMap).sort();

      if (allCodes.length === 0) {
        return MESSAGES.ASK_PAIR;
      }

      const featuredLines = FEATURED_CURRENCIES
        .filter((code) => Boolean(currenciesMap[code]))
        .map((code) => `• ${code} — ${currenciesMap[code]}`);

      const otherCodes = allCodes.filter((code) => !FEATURED_CURRENCIES.includes(code));

      const sections = [
        MESSAGES.ASK_PAIR,
        featuredLines.length > 0 ? `\nПопулярные валюты:\n${featuredLines.join('\n')}` : '',
        otherCodes.length > 0 ? `\nВсе доступные коды (${allCodes.length}):\n${otherCodes.join(', ')}` : '',
      ].filter(Boolean);

      let formattedText = sections.join('\n');

      if (formattedText.length > MAX_TELEGRAM_TEXT_LENGTH) {
        formattedText = `${formattedText.slice(0, MAX_TELEGRAM_TEXT_LENGTH - 3)}...`;
      }

      return {
        text: formattedText,
        extra: { reply_markup: POPULAR_PAIRS_KEYBOARD },
      };
    } catch (error) {
      this._logError('Currencies list fetch failed', error);
      return MESSAGES.ERROR;
    }
  }

  async _handleCallbackQuery(callbackQuery, messenger) {
    const chatId = callbackQuery.message?.chat?.id;
    const data = callbackQuery.data || '';

    try {
      if (chatId && data.startsWith('PAIR:')) {
        const pair = data.slice('PAIR:'.length);
        await this._notifyTyping(messenger, chatId);

        const response = await this.handleMessage({ chatId, text: pair });
        await this._dispatchResponse(messenger, chatId, response);
      }
    } finally {
      if (typeof messenger.answerCallbackQuery === 'function') {
        await messenger.answerCallbackQuery(callbackQuery.id).catch(() => {});
      }
    }
  }

  async _dispatchResponse(messenger, chatId, response) {
    if (!response) return;

    if (typeof response === 'object' && response.text) {
      await messenger.sendMessage(chatId, response.text, response.extra || {});
      return;
    }

    await messenger.sendMessage(chatId, String(response));
  }

  async _notifyTyping(messenger, chatId) {
    if (typeof messenger.sendTyping === 'function') {
      await messenger.sendTyping(chatId).catch(() => {});
    }
  }

  _logError(message, error, meta = {}) {
    if (this.logger && typeof this.logger.error === 'function') {
      this.logger.error(message, { ...meta, error: error?.message || error });
    }
  }
}




