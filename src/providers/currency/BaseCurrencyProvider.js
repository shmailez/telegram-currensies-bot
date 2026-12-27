export class BaseCurrencyProvider {
  constructor(logger) {
    if (new.target === BaseCurrencyProvider) {
      throw new Error('BaseCurrencyProvider является абстрактным классом и не может быть создан напрямую.');
    }
    this.logger = logger;
  }

  /**
   * Получить курс обмена одной единицы base в target.
   * @param {string} base - Базовая валюта (например, 'USD')
   * @param {string} target - Целевая валюта (например, 'EUR')
   * @returns {Promise<number>} - Текущий курс
   */
  async getRate(base, target) {
    throw new Error('Метод getRate(base, target) должен быть реализован в дочернем классе.');
  }
}
