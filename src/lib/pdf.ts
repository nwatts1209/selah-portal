import "server-only";

/**
 * Prints a page of this app to a Letter-size PDF with a headless Chromium.
 * On Vercel the browser comes from @sparticuz/chromium; locally set CHROMIUM_PATH to any Chrome/Chromium binary.
 */
export async function renderPdf(url: string): Promise<Uint8Array> {
  const puppeteer = (await import("puppeteer-core")).default;
  let executablePath = process.env.CHROMIUM_PATH;
  let args = ["--no-sandbox", "--disable-gpu", "--font-render-hinting=none"];
  if (!executablePath) {
    const chromium = (await import("@sparticuz/chromium")).default;
    executablePath = await chromium.executablePath();
    args = chromium.args;
  }
  const browser = await puppeteer.launch({ executablePath, args, headless: true, defaultViewport: { width: 900, height: 1200 } });
  try {
    const page = await browser.newPage();
    await page.goto(url, { waitUntil: "networkidle0", timeout: 45_000 });
    await page.waitForSelector("[data-print-ready]", { timeout: 20_000 });
    await page.evaluate(() => document.fonts.ready);
    const pdf = await page.pdf({ format: "Letter", printBackground: true, preferCSSPageSize: true });
    return new Uint8Array(pdf);
  } finally {
    await browser.close();
  }
}
