// Takes the picture a shared link shows: the cover with only the role and the name on it. Needs the built site:
//   pnpm run build && pnpm run preview
//   node .agents/skills/layered-art/scripts/link-preview.ts
import { chromium } from "@playwright/test";

const FILE = new URL("../../../../apps/web/public/link-preview.jpg", import.meta.url).pathname;

// Slack shows only the square in the middle, 630 of the 1200 pixels. The letters are closer together than on the page, so
// that the name keeps a margin in there. It sits lower, in the middle, and the tree even lower, so that no letter is on leaves.
const LAYOUT = `
    header, nav, #top button, .animate-scroll-line, .scroll-thumb, .cover-fine-print { visibility: hidden !important }
    #top h1 { letter-spacing: 0.04em !important }
    .cover-title { position: relative; top: 32px }
    .canopy-cutout { bottom: -84px !important }
`;

const browser = await chromium.launch();
const page = await browser.newPage({
    // A small window makes the name large. 1200x630 in the end.
    viewport: { width: 800, height: 420 },
    deviceScaleFactor: 1.5,
    reducedMotion: "reduce",
});
await page.goto("http://localhost:6477/");
await page.addStyleTag({ content: LAYOUT });
await page.locator('[data-art="cover"].opacity-100').first().waitFor();
// The tree grows into the picture.
await page.waitForTimeout(2000);
await page.screenshot({ path: FILE, type: "jpeg", quality: 85 });
await browser.close();
