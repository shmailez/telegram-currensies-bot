import { BaseCurrencyProvider } from './BaseCurrencyProvider.js';

export class FrankfurterProvider extends BaseCurrencyProvider {
  constructor({ baseUrl = 'https://frankfurter.dev', fetchImpl = fetch, logger } = {}) {
    super(logger);
    // Нормализуем URL на случай, если в конфиге указан корневой домен без /v1
    const cleanUrl = baseUrl.replace(/\/+$/, '');
    this.baseUrl = cleanUrl.endsWith('/v1')
      ? cleanUrl
      : cleanUrl.replace('://frankfurter.dev', '://api.frankfurter.dev') + '/v1';
    this.fetch = fetchImpl;
  }

  async getRate(base, target) {
    const from = base.toUpperCase();
    const to = target.toUpperCase();

    if (from === to) {
      return 1;
    }

    const url = `${this.baseUrl}/latest?base=${encodeURIComponent(from)}&symbols=${encodeURIComponent(to)}`;

    this.logger?.info('Currency API Request', {
      provider: 'frankfurter',
      method: 'GET',
      url,
    });

    let response;
    try {
      response = await this.fetch(url, {
        method: 'GET',
        headers: { Accept: 'application/json' },
      });
    } catch (networkError) {
      this.logger?.error('Currency API Network Error', {
        provider: 'frankfurter',
        url,
        message: networkError.message,
      });
      throw new Error(`Ошибка соединения с сервисом курсов валют: ${networkError.message}`);
    }

    let data;
    try {
      data = await response.json();
    } catch (parseError) {
      this.logger?.error('Currency API Invalid JSON', {
        provider: 'frankfurter',
        status: response.status,
        message: parseError.message,
      });
      throw new Error('Некорректный формат ответа от сервиса курсов валют.');
    }

    this.logger?.info('Currency API Response', {
      provider: 'frankfurter',
      status: response.status,
      body: data,
    });

    if (!response.ok) {
      const apiMessage = data?.message || `HTTP ${response.status}`;
      throw new Error(`Ошибка внешнего API (${response.status}): ${apiMessage}`);
    }

    const rate = data?.rates?.[to];
    if (typeof rate !== 'number') {
      throw new Error(`Курс для пары ${from}-${to} не найден в ответе сервиса.`);
    }

    return rate;
  }
}
