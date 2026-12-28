import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { Logger } from '../src/logger/logger.js';
import { FrankfurterProvider } from '../src/providers/currency/FrankfurterProvider.js';
import { BotService, MESSAGES } from '../src/services/BotService.js';

function createTestBot(mockFetch) {
  const logger = new Logger({ logFile: null, silent: true });
  const currencyProvider = new FrankfurterProvider({
    baseUrl: 'https://frankfurter.dev',
    fetchImpl: mockFetch,
    logger,
  });
  return new BotService({ currencyProvider, logger });
}

describe('Telegram Currency Bot — User Flow & Error Handling', () => {
  it('1. Успешный сценарий: /start -> /currency (список валют + кнопки) -> USD-EUR возвращает курс', async () => {
    const mockFetch = async (url) => {
      if (url.endsWith('/currencies')) {
        return {
          ok: true,
          status: 200,
          json: async () => [
            { code: 'USD', name: 'United States Dollar' },
            { code: 'EUR', name: 'Euro' },
            { code: 'KZT', name: 'Kazakhstani Tenge' },
          ],
        };
      }

      assert.match(url, /\/rate\/usd\/eur$/);
      return {
        ok: true,
        status: 200,
        json: async () => ({
          base: 'USD',
          quote: 'EUR',
          rate: 0.92,
        }),
      };
    };

    const bot = createTestBot(mockFetch);
    const chatId = 1001;

    // 1. Проверяем /start (текст + наличие клавиатуры)
    const startReply = await bot.handleMessage({ chatId, text: '/start' });
    assert.equal(startReply.text, MESSAGES.START);
    assert.ok(Array.isArray(startReply.extra?.reply_markup?.inline_keyboard));

    // 2. Проверяем /currency (подгрузка списка валют и кнопок)
    const askReply = await bot.handleMessage({ chatId, text: '/currency' });
    assert.ok(askReply.text.startsWith(MESSAGES.ASK_PAIR));
    assert.match(askReply.text, /USD — United States Dollar/);
    assert.match(askReply.text, /KZT — Kazakhstani Tenge/);
    assert.ok(Array.isArray(askReply.extra?.reply_markup?.inline_keyboard));

    // 3. Проверяем получение курса
    const rateReply = await bot.handleMessage({ chatId, text: 'USD-EUR' });
    assert.equal(rateReply, 'Текущий курс USD к EUR: 0.92.');
  });

  it('2. Некорректный ввод от пользователя: неверный формат валютной пары не делает лишних HTTP-запросов', async () => {
    let rateFetchCalled = false;
    const mockFetch = async (url) => {
      if (url.endsWith('/currencies')) {
        return {
          ok: true,
          status: 200,
          json: async () => [{ code: 'USD', name: 'United States Dollar' }],
        };
      }

      rateFetchCalled = true;
      throw new Error('HTTP-запрос курса не должен выполняться при невалидном вводе');
    };

    const bot = createTestBot(mockFetch);
    const chatId = 1002;

    await bot.handleMessage({ chatId, text: '/currency' });

    const invalidInputs = ['usd-eur', 'USD/EUR', 'USDEUR', 'USD-123', '12345'];
    for (const badInput of invalidInputs) {
      const reply = await bot.handleMessage({ chatId, text: badInput });
      assert.equal(reply, MESSAGES.ERROR);
    }

    assert.equal(rateFetchCalled, false);
  });

  it('3. Проблемы с подключением к внешнему сервису: сетевой сбой обрабатывается корректно', async () => {
    const mockFetch = async () => {
      throw new Error('fetch failed: ECONNREFUSED');
    };

    const bot = createTestBot(mockFetch);
    const chatId = 1003;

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

    const reply = await bot.handleMessage({ chatId, text: 'USD-XYZ' });
    assert.equal(reply, MESSAGES.ERROR);
  });
});
