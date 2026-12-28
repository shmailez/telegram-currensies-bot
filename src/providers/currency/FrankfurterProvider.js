import { BaseCurrencyProvider } from './BaseCurrencyProvider.js';

export class FrankfurterProvider extends BaseCurrencyProvider {
  constructor({ baseUrl = 'https://frankfurter.dev', fetchImpl = fetch, logger } = {}) {
    super(logger);
    const cleanUrl = baseUrl
      .replace(/\/+$/, '')
      .replace('://frankfurter.dev', '://api.frankfurter.dev');

    // По умолчанию используем актуальный /v2, но поддерживаем /v1, если он явно передан (например, в тестах)
    this.baseUrl = /\/v[12]$/.test(cleanUrl) ? cleanUrl : `${cleanUrl}/v2`;
    this.isV1 = this.baseUrl.endsWith('/v1');
    this.fetch = fetchImpl;
    this.currenciesCache = null;
  }

  async _requestJson(url) {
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

    return data;
  }

  async getRate(base, target) {
    const from = base.toUpperCase();
    const to = target.toUpperCase();

    if (from === to) {
      return 1;
    }

    const url = this.isV1
      ? `${this.baseUrl}/latest?base=${encodeURIComponent(from)}&symbols=${encodeURIComponent(to)}`
      : `${this.baseUrl}/rate/${encodeURIComponent(from.toLowerCase())}/${encodeURIComponent(to.toLowerCase())}`;

    const data = await this._requestJson(url);
    const rate = this.isV1 ? data?.rates?.[to] : data?.rate;

    if (typeof rate !== 'number') {
      throw new Error(`Курс для пары ${from}-${to} не найден в ответе сервиса.`);
    }

    return rate;
  }

  async getCurrencies() {
    if (this.currenciesCache) {
      return this.currenciesCache;
    }

    const url = `${this.baseUrl}/currencies`;
    const data = await this._requestJson(url);

    // Приводим ответ v2 (массив объектов [{ code, name }]) и v1 (объект { USD: "Name" }) к единому словарю { CODE: "Name" }
    let normalized = {};
    if (Array.isArray(data)) {
      for (const item of data) {
        if (item?.code && item?.name) {
          normalized[item.code.toUpperCase()] = item.name;
        }
      }
    } else if (data && typeof data === 'object') {
      normalized = data;
    }

    if (Object.keys(normalized).length === 0) {
      throw new Error('Список доступных валют пуст или имеет неверный формат.');
    }

    this.currenciesCache = normalized;
    return normalized;
  }
}
