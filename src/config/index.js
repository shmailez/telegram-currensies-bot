import fs from 'node:fs';
import path from 'node:path';

export function loadConfig(configPath = path.resolve(process.cwd(), 'config.json')) {
  if (!fs.existsSync(configPath)) {
    throw new Error(
      `Файл конфигурации не найден: ${configPath}. Скопируйте config.example.json в config.json и укажите токен бота.`
    );
  }

  const raw = fs.readFileSync(configPath, 'utf-8');
  const config = JSON.parse(raw);

  // Позволяем переопределить токен через переменную окружения, если нужно
  if (process.env.TELEGRAM_BOT_TOKEN) {
    config.messenger.telegram.token = process.env.TELEGRAM_BOT_TOKEN;
  }

  const token = config?.messenger?.telegram?.token;
  if (!token || token === 'YOUR_TELEGRAM_BOT_TOKEN') {
    throw new Error('В config.json не задан валидный токен Telegram-бота (messenger.telegram.token).');
  }

  return config;
}
