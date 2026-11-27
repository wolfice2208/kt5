/**
 * E2E-проверка чата в двух вкладках браузера (Playwright).
 *
 * Подготовка (один раз):
 *   npm i -D playwright-core
 *   npx playwright install chromium     # либо указать свой Chromium в CHROME_PATH
 *
 * Backend и frontend должны быть запущены. Запуск из папки chat-app:
 *   set CHROME_PATH=C:\path\to\chrome.exe
 *   node tests\chat-e2e.mjs
 *
 * Переменные окружения: CHROME_PATH, APP_URL, SHOT_DIR.
 */
import { chromium } from "playwright-core";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const CHROME = process.env.CHROME_PATH ?? "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const URL = process.env.APP_URL ?? "http://localhost:5181/";
const OUT = process.env.SHOT_DIR ?? path.resolve(HERE, "..", "docs", "screenshots");

fs.mkdirSync(OUT, { recursive: true });

let passed = 0;
const failures = [];
function check(name, condition, detail = "") {
  if (condition) {
    passed += 1;
    console.log(`  [OK]   ${name}`);
  } else {
    failures.push(name);
    console.log(`  [FAIL] ${name} ${detail}`);
  }
}

const browser = await chromium.launch({
  executablePath: CHROME,
  headless: true,
  args: ["--force-device-scale-factor=1", "--hide-scrollbars"],
});

// Один контекст = один браузер, две страницы = две вкладки.
const context = await browser.newContext({
  viewport: { width: 1100, height: 740 },
  locale: "ru-RU",
  timezoneId: "Europe/Moscow",
});

const pageErrors = [];
async function newTab(label) {
  const page = await context.newPage();
  page.on("pageerror", (error) => pageErrors.push(`${label}: ${error.message}`));
  page.on("console", (message) => {
    if (message.type() === "error") pageErrors.push(`${label} console: ${message.text()}`);
  });
  await page.goto(URL, { waitUntil: "networkidle" });
  return page;
}

async function join(page, name) {
  await page.fill("#username", name);
  await page.click("button[type=submit]");
  await page
    .locator('[data-testid="connection-status"]')
    .filter({ hasText: "Подключено" })
    .waitFor({ timeout: 10000 });
}

const anya = await newTab("Аня");
const boris = await newTab("Борис");

console.log("1. Экран входа");
await anya.screenshot({ path: path.join(OUT, "01-join.png") });
check("экран входа с полем имени показан", await anya.locator("#username").isVisible());

console.log("2. Подключение двух вкладок под разными именами");
await join(anya, "Аня");
await anya.evaluate(() => {
  window.__qaNoReload = true;
});
await join(boris, "Борис");

await anya
  .getByText("К чату подключился новый участник: Борис", { exact: false })
  .waitFor({ timeout: 10000 });
check("Аня без перезагрузки увидела вход Бориса", true);

const usersAnya = await anya.locator(".users__item").allInnerTexts();
check(
  "список онлайн у Ани содержит обоих",
  usersAnya.some((text) => text.includes("Аня")) && usersAnya.some((text) => text.includes("Борис")),
  JSON.stringify(usersAnya)
);
const statusBoris = await boris.locator('[data-testid="connection-status"]').innerText();
check("у Бориса статус «Подключено»", statusBoris.includes("Подключено"), statusBoris);

console.log("3. Обмен сообщениями в реальном времени");
const composer = 'input[aria-label="Сообщение"]';
await anya.fill(composer, "Привет, Борис! Это тест чата в реальном времени.");
await anya.press(composer, "Enter");
await boris
  .getByText("Привет, Борис! Это тест чата в реальном времени.", { exact: false })
  .waitFor({ timeout: 10000 });
check("сообщение Ани появилось у Бориса без перезагрузки", true);

await boris.fill(composer, "Привет, Аня! Сообщение пришло мгновенно.");
await boris.press(composer, "Enter");
await anya
  .getByText("Привет, Аня! Сообщение пришло мгновенно.", { exact: false })
  .waitFor({ timeout: 10000 });
check("ответ Бориса появился у Ани", true);

const anyaReloaded = await anya.evaluate(() => window.__qaNoReload === true);
check("страница Ани не перезагружалась (маркер window сохранён)", anyaReloaded);

await anya.fill(composer, "Ещё одно сообщение — проверяем несколько подряд.");
await anya.press(composer, "Enter");
await anya.getByText("Ещё одно сообщение — проверяем несколько подряд.").waitFor({ timeout: 10000 });
await boris.getByText("Ещё одно сообщение — проверяем несколько подряд.").waitFor({ timeout: 10000 });
check("несколько сообщений подряд доставляются", true);

console.log("4. Визуальное различие системных и обычных сообщений");
const systemStyle = await anya.locator(".message--system .message__system-text").first().evaluate((node) => {
  const style = getComputedStyle(node);
  return { fontStyle: style.fontStyle, color: style.color };
});
const userStyle = await anya.locator(".message--user .message__text").first().evaluate((node) => {
  const style = getComputedStyle(node);
  return { fontStyle: style.fontStyle, color: style.color };
});
const systemAlign = await anya.locator(".message--system").first().evaluate((node) => getComputedStyle(node).justifyContent);
check("системное сообщение — курсив", systemStyle.fontStyle === "italic", JSON.stringify(systemStyle));
check("обычное сообщение — прямой шрифт", userStyle.fontStyle === "normal", JSON.stringify(userStyle));
check("системное сообщение выровнено по центру", systemAlign === "center", systemAlign);
check("цвета системного и обычного текста различаются", systemStyle.color !== userStyle.color,
  `${systemStyle.color} vs ${userStyle.color}`);

const systemCountBefore = await anya.locator('[data-testid="message-system"]').count();
const userCount = await anya.locator('[data-testid="message-user"]').count();
check("системные и обычные сообщения отрисованы разными элементами", systemCountBefore >= 2 && userCount >= 3,
  `system=${systemCountBefore} user=${userCount}`);

await boris.fill(composer, "Отлично, сообщения и системные уведомления работают 👍");
await boris.press(composer, "Enter");
await anya.getByText("Отлично, сообщения и системные уведомления работают", { exact: false }).waitFor({ timeout: 10000 });
await boris.getByText("Отлично, сообщения и системные уведомления работают", { exact: false }).waitFor({ timeout: 10000 });
check("сообщение Бориса видно в обеих вкладках", true);
await anya.waitForTimeout(300);

await anya.screenshot({ path: path.join(OUT, "02-chat-anya.png") });
await boris.screenshot({ path: path.join(OUT, "03-chat-boris.png") });

console.log("5. Уведомление об отключении");
await boris.close();
await anya.getByText("Участник Борис покинул чат").waitFor({ timeout: 10000 });
check("Аня получила уведомление о выходе Бориса", true);
await anya.waitForTimeout(400);
const usersAfter = await anya.locator(".users__item").allInnerTexts();
check("Борис исчез из списка онлайн", !usersAfter.some((text) => text.includes("Борис")), JSON.stringify(usersAfter));
await anya.screenshot({ path: path.join(OUT, "05-boris-left.png") });

console.log("6. Итоговая склейка двух вкладок");
const shotA = fs.readFileSync(path.join(OUT, "02-chat-anya.png")).toString("base64");
const shotB = fs.readFileSync(path.join(OUT, "03-chat-boris.png")).toString("base64");
const composite = await context.newPage();
await composite.setViewportSize({ width: 2250, height: 900 });
await composite.setContent(`
  <body style="margin:0;background:#0b0f17;font-family:'Segoe UI',sans-serif;color:#e8edf7">
    <div style="display:flex;gap:16px;padding:16px;align-items:flex-start">
      <figure style="margin:0;flex:1">
        <figcaption style="padding:6px 4px 10px;font-size:16px;color:#8b9ab5">Вкладка 1 — Аня (localhost:5181)</figcaption>
        <img src="data:image/png;base64,${shotA}" style="width:100%;border:1px solid #263149;border-radius:12px;display:block">
      </figure>
      <figure style="margin:0;flex:1">
        <figcaption style="padding:6px 4px 10px;font-size:16px;color:#8b9ab5">Вкладка 2 — Борис (localhost:5181)</figcaption>
        <img src="data:image/png;base64,${shotB}" style="width:100%;border:1px solid #263149;border-radius:12px;display:block">
      </figure>
    </div>
  </body>`);
await composite.waitForTimeout(300);
await composite.screenshot({ path: path.join(OUT, "04-two-tabs.png") });
check("склейка двух вкладок сохранена", fs.existsSync(path.join(OUT, "04-two-tabs.png")));

console.log("7. Ошибки консоли и страницы");
check("нет ошибок JavaScript в браузере", pageErrors.length === 0, pageErrors.join(" | "));

await browser.close();

console.log(`\nПройдено: ${passed}, провалено: ${failures.length}`);
if (failures.length) {
  console.log("Проваленные проверки:", failures.join(", "));
  process.exit(1);
}
