import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { Logger } from '../src/logger/logger.js';
import { FrankfurterProvider } from '../src/providers/currency/FrankfurterProvider.js';
import { BotService, MESSAGES } from '../src/services/BotService.js';

function createTestBot(mockFetch) {
  const logger = new Logger({ logFile: null, silent: true });
  const currencyProvider = new FrankfurterProvider({
    baseUrl: 'https://api.frankfurter.dev/v1',
    fetchImpl: mockFetch,
    logger,
  });
  return new BotService({ currencyProvider, logger });
}

describe('Telegram Currency Bot — User Flow & Error Handling', () => {
  it('1. Успешный сценарий: /start -> /currency -> USD-EUR возвращает актуальный курс', async () => {
    const mockFetch = async (url) => {
      assert.match(url, /\/latest\?base=USD&symbols=EUR$/);
      return {
        ok: true,
        status: 200,
        json: async () => ({
          amount: 1.0,
          base: 'USD',
          date: '2026-12-26',
          rates: { EUR: 0.92 },
        }),
      };
    };

    const bot = createTestBot(mockFetch);
    const chatId = 1001;

    const startReply = await bot.handleMessage({ chatId, text: '/start' });
    assert.equal(startReply, MESSAGES.START);

    const askReply = await bot.handleMessage({ chatId, text: '/currency' });
    assert.equal(askReply, MESSAGES.ASK_PAIR);

    const rateReply = await bot.handleMessage({ chatId, text: 'USD-EUR' });
    assert.equal(rateReply, 'Текущий курс USD к EUR: 0.92.');
  });

  it('2. Некорректный ввод от пользователя: неверный формат валютной пары возвращает сообщение об ошибке', async () => {
    let fetchCalled = false;
    const mockFetch = async () => {
      fetchCalled = true;
      throw new Error('HTTP-запрос не должен выполняться при невалидном вводе');
    };

    const bot = createTestBot(mockFetch);
    const chatId = 1002;

    await bot.handleMessage({ chatId, text: '/currency' });

    const invalidInputs = ['usd-eur', 'USD/EUR', 'USDEUR', 'USD-123', '12345'];
    for (const badInput of invalidInputs) {
      const reply = await bot.handleMessage({ chatId, text: badInput });
      assert.equal(reply, MESSAGES.ERROR);
    }

    assert.equal(fetchCalled, false);
  });

  it('3. Проблемы с подключением к внешнему сервису: сетевой сбой обрабатывается корректно', async () => {
    const mockFetch = async () => {
      throw new Error('fetch failed: ECONNREFUSED');
    };

    const bot = createTestBot(mockFetch);
    const chatId = 1003;

    await bot.handleMessage({ chatId, text: '/currency' });
    const reply = await bot.handleMessage({ chatId, text: 'USD-EUR' });

    assert.equal(reply, MESSAGES.ERROR);
  });

  it('4. Ошибка в ответе от внешнего сервиса: HTTP 404 или отсутствие курса в JSON', async () => {
    const mockFetch = async () => ({
      ok: false,
      status: 404,
      json: async () => ({
        message: 'not found',
      }),
    });

    const bot = createTestBot(mockFetch);
    const chatId = 1004;

    await bot.handleMessage({ chatId, text: '/currency' });
    const reply = await bot.handleMessage({ chatId, text: 'USD-XYZ' });

    assert.equal(reply, MESSAGES.ERROR);
  });
});
