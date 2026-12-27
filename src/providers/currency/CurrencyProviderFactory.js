import { FrankfurterProvider } from './FrankfurterProvider.js';

export class CurrencyProviderFactory {
  static providers = new Map([
    ['frankfurter', (options, logger) => new FrankfurterProvider({ ...options, logger })],
  ]);

  static registerProvider(name, creatorFn) {
    this.providers.set(name.toLowerCase(), creatorFn);
  }

  static create(currencyConfig, logger) {
    const providerName = currencyConfig?.provider?.toLowerCase();
    const creator = this.providers.get(providerName);

    if (!creator) {
      const available = Array.from(this.providers.keys()).join(', ');
      throw new Error(
        `Неизвестный провайдер курсов валют: "${providerName}". Доступные провайдеры: ${available}`
      );
    }

    const providerOptions = currencyConfig[providerName] || {};
    return creator(providerOptions, logger);
  }
}
