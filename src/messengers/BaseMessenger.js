export class BaseMessenger {
  constructor(logger) {
    if (new.target === BaseMessenger) {
      throw new Error('BaseMessenger является абстрактным классом и не может быть создан напрямую.');
    }
    this.logger = logger;
    this.messageHandler = null;
  }

  onMessage(handler) {
    this.messageHandler = handler;
  }

  async sendMessage(chatId, text) {
    throw new Error('Метод sendMessage(chatId, text) должен быть реализован в дочернем классе.');
  }

  async start() {
    throw new Error('Метод start() должен быть реализован в дочернем классе.');
  }

  stop() {
    throw new Error('Метод stop() должен быть реализован в дочернем классе.');
  }
}
