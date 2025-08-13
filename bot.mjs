import fs from "fs";
import TelegramBot from "node-telegram-bot-api";
import OpenAI from "openai";

// ======= Налаштування =======
const TELEGRAM_TOKEN = process.env.TELEGRAM_TOKEN;
const OPENAI_API_KEY = process.env.OPENAI_API_KEY;
const BOT_USERNAME = "justreacherbot";

// Дозволені чати
const ALLOWED_CHAT_IDS = [
  462106869, // твій особистий чат
  -1002710154828, // ID твоєї групи
];

// ======= Ініціалізація =======

try {
  const openai = new OpenAI({ apiKey: OPENAI_API_KEY });
  const bot = new TelegramBot(TELEGRAM_TOKEN, { polling: true });

  // Завантажуємо дані з JSON
  const phrases = JSON.parse(fs.readFileSync("./data.json", "utf-8"));
  const cv = phrases.cv;
  const rules = phrases.rules;
  const quotes = phrases["quotes by Reacher"];

  // Історія діалогу по чатах
  const chatHistory = {};

  // Функція випадкового вибору
  function randomItem(arr) {
    return arr[Math.floor(Math.random() * arr.length)];
  }

  // Побудова промпта для GPT
  function buildReacherPrompt(chatId, userMessage) {
    let extra = "";
    if (Math.random() < 0.3) {
      extra = `\nQuote: "${randomItem(quotes)}"`;
    } else if (Math.random() < 0.3) {
      const cat = randomItem(Object.keys(rules));
      extra = `\nAdvice: "${randomItem(rules[cat])}"`;
    }

    const history = chatHistory[chatId] || [];
    return [
      {
        role: "system",
        content:
          "You are Jack Reacher: calm, concise, pragmatic, with dry humor. Always think tactically. Use facts, quotes, and rules naturally. Keep responses short, no more than 1-2 sentences.",
      },
      { role: "system", content: `Facts: ${JSON.stringify(cv)}` },
      { role: "system", content: `Rules: ${JSON.stringify(rules)}` },
      { role: "system", content: `Quotes: ${JSON.stringify(quotes)}` },
      ...history,
      { role: "user", content: userMessage + extra },
    ];
  }

  // Виклик OpenAI
  async function talkAsReacher(chatId, message) {
    const messages = buildReacherPrompt(chatId, message);
    try {
      const completion = await openai.chat.completions.create({
        model: "gpt-4o-mini",
        messages,
        max_tokens: 150,
      });

      const reply = completion.choices[0].message.content.trim();

      if (!chatHistory[chatId]) chatHistory[chatId] = [];
      chatHistory[chatId].push({ role: "user", content: message });
      chatHistory[chatId].push({ role: "assistant", content: reply });

      // Зберігаємо максимум 6 останніх повідомлень (3 пари)
      if (chatHistory[chatId].length > 6) {
        chatHistory[chatId] = chatHistory[chatId].slice(-6);
      }

      return reply;
    } catch (e) {
      return "Сорі, нема грошей";
    }
  }

  // ======= Обробка повідомлень =======
  bot.on("message", async (msg) => {
    console.log(`Chat ID: ${msg.chat.id} (${msg.chat.type})`);
    console.log(msg);

    // Перевірка whitelist
    if (!ALLOWED_CHAT_IDS.includes(msg.chat.id)) return;

    const chatId = msg.chat.id;
    const text = msg.text || "";

    // Відповідаємо лише при згадці бота
    const isMentioned = text.includes(`@${BOT_USERNAME}`);
    if (!isMentioned) return;

    const cleanText = text.replace(`@${BOT_USERNAME}`, "").trim();
    if (!cleanText) return;

    const lower = cleanText.toLowerCase();
    console.log(lower);

    // Якщо просять правило / пораду
    if (lower.includes("правило") || lower.includes("порадь")) {
      const cat = randomItem(Object.keys(rules));
      const rule = randomItem(rules[cat]);
      return bot.sendMessage(chatId, rule);
    }

    // Якщо просять цитату
    if (lower.includes("цитата")) {
      return bot.sendMessage(chatId, randomItem(quotes));
    }

    console.log(cleanText);
    // GPT-відповідь
    const reply = await talkAsReacher(chatId, cleanText);
    bot.sendMessage(chatId, reply);
  });

  console.log("Jack Reacher bot is running...");
} catch (e) {
  console.log("Oooops");
}
