import { BaseMessenger } from './BaseMessenger.js';

export class TelegramMessenger extends BaseMessenger {
  constructor({ token, pollingTimeoutSec = 25, fetchImpl = fetch, logger } = {}) {
    super(logger);
    if (!token) {
      throw new Error('Для TelegramMessenger не передан токен бота.');
    }
    this.baseUrl = 'https://api.telegram.org/bot' + token;
    this.pollingTimeoutSec = pollingTimeoutSec;
    this.fetch = fetchImpl;
    this.offset = 0;
    this.isRunning = false;
    this.updateHandler = null;
  }

  async #callApi(method, payload = {}) {
    const url = `${this.baseUrl}/${method}`;
    const response = await this.fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    const data = await response.json();
    if (!response.ok || !data.ok) {
      const description = data?.description || `HTTP ${response.status}`;
      throw new Error(`Telegram API error (${method}): ${description}`);
    }

    return data.result;
  }

  /**
   * Регистрация обработчика сырых обновлений (сообщения + нажатия на Inline-кнопки)
   */
  onUpdate(handler) {
    this.updateHandler = handler;
  }

  async sendMessage(chatId, text, extra = {}) {
    try {
      return await this.#callApi('sendMessage', {
        chat_id: chatId,
        text,
        ...extra,
      });
    } catch (error) {
      this.logger?.error('Telegram sendMessage failed', {
        chatId,
        error,
      });
      throw error;
    }
  }

  async sendTyping(chatId) {
    try {
      await this.#callApi('sendChatAction', {
        chat_id: chatId,
        action: 'typing',
      });
    } catch {
      // Ошибка индикатора статуса не должна прерывать обработку запроса
    }
  }

  async answerCallbackQuery(callbackQueryId, text = '') {
    try {
      const payload = { callback_query_id: callbackQueryId };
      if (text) payload.text = text;
      await this.#callApi('answerCallbackQuery', payload);
    } catch (error) {
      this.logger?.error('Telegram answerCallbackQuery failed', {
        callbackQueryId,
        error,
      });
    }
  }

  async start() {
    if (this.isRunning) return;
    this.isRunning = true;
    this.logger?.info('Telegram polling started');

    while (this.isRunning) {
      try {
        const updates = await this.#callApi('getUpdates', {
          offset: this.offset,
          timeout: this.pollingTimeoutSec,
          allowed_updates: ['message', 'callback_query'],
        });

        for (const update of updates) {
          this.offset = update.update_id + 1;

          if (this.updateHandler) {
            await this.updateHandler(update);
            continue;
          }

          const message = update.message;
          if (message && typeof message.text === 'string' && this.messageHandler) {
            await this.messageHandler({
              chatId: message.chat.id,
              userId: message.from?.id,
              text: message.text,
            });
          }
        }
      } catch (error) {
        if (!this.isRunning) break;
        this.logger?.error('Telegram polling error', { error });
        await new Promise((resolve) => setTimeout(resolve, 3000));
      }
    }
  }

  stop() {
    this.isRunning = false;
    this.logger?.info('Telegram polling stopped');
  }
}
