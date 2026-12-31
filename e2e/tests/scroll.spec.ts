import { expect, type Page, test } from "@playwright/test";

// Needs a real browser: layout and scrolling. The rules, such as how far to push and where to stop, are covered in
// apps/web/src/app-tests/page-scroll.test.ts. Scrolling only differs from the browser's own for visitors who accept motion.
test.use({ contextOptions: { reducedMotion: "no-preference" } });

const NOTCH_PX = 100;

async function openHome(page: Page) {
    await page.goto("/");
    await expect(page.locator("html")).toHaveClass(/lenis/);
    // Entrance animations hold an inline opacity until they finish.
    await expect(page.locator('.hero-stagger[style*="opacity"]')).toHaveCount(0);
    const { width, height } = page.viewportSize()!;
    await page.mouse.move(width / 2, height / 2);
}

/** One wheel notch at a time with a pause between, the way a careful visitor scrolls. */
async function scrollSlowly(page: Page, notches: number, direction: 1 | -1 = 1) {
    for (let i = 0; i < notches; i += 1) {
        await page.mouse.wheel(0, NOTCH_PX * direction);
        await page.waitForTimeout(300);
    }
}

/** The page has come to rest with this section's top edge at the top of the screen. */
async function expectParkedOn(page: Page, id: string) {
    await expect(async () => {
        const top = () =>
            page.evaluate((i) => document.getElementById(i)!.getBoundingClientRect().top, id);
        const before = await top();
        await page.waitForTimeout(250);
        expect(await top()).toBe(before);
        expect(Math.abs(before), `#${id} should be at the top of the screen`).toBeLessThan(3);
    }).toPass({ timeout: 6000 });
}

async function goTo(page: Page, id: string) {
    await expect(async () => {
        await page.evaluate((i) => {
            const { top } = document.getElementById(i)!.getBoundingClientRect();
            window.scrollTo(0, top + window.scrollY);
        }, id);
        // An earlier scroll that is still easing out pulls the page back.
        await page.waitForTimeout(400);
        const top = await page.evaluate(
            (i) => document.getElementById(i)!.getBoundingClientRect().top,
            id,
        );
        expect(Math.abs(top)).toBeLessThan(3);
    }).toPass({ timeout: 6000 });
}

/** Drags one finger up the screen (down for a negative distance) without a flick at the end. */
async function dragFinger(page: Page, distance: number) {
    const session = await page.context().newCDPSession(page);
    const { width, height } = page.viewportSize()!;
    const x = width / 2;
    const startY = height / 2 + distance / 2;
    const steps = 20;
    await session.send("Input.dispatchTouchEvent", {
        type: "touchStart",
        touchPoints: [{ x, y: startY }],
    });
    for (let i = 1; i <= steps; i += 1) {
        await session.send("Input.dispatchTouchEvent", {
            type: "touchMove",
            touchPoints: [{ x, y: startY - (distance * i) / steps }],
        });
        await page.waitForTimeout(16);
    }
    await page.waitForTimeout(120);
    await session.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await session.detach();
}

test.describe("scrolling the home page with a wheel", () => {
    test("slow wheel notches open the cover and then turn one page each", async ({ page }) => {
        await openHome(page);
        await scrollSlowly(page, 5);
        await expectParkedOn(page, "path");

        await goTo(page, "work-intro");
        await page.mouse.wheel(0, NOTCH_PX);
        await expectParkedOn(page, "realm-show-me-way");
        await page.mouse.wheel(0, -NOTCH_PX);
        await expectParkedOn(page, "work-intro");
    });
});

test.describe("reading about an experience beside the list", () => {
    // Too low for all of the longest one.
    test.use({ viewport: { width: 1440, height: 700 } });

    test("visitor goes from one to the next, scrolls the details, and leaves them behind with the page", async ({
        page,
    }) => {
        await openHome(page);
        await goTo(page, "path");
        const entry = (org: string) => page.locator("#path").getByRole("button", { name: org });
        const details = (org: string) => page.getByRole("region", { name: org });

        // While it is still coming in, Playwright scrolls the page to get at it.
        await expect(entry("Chroma ATE")).not.toHaveAttribute("style", /opacity/);
        await entry("Chroma ATE").click();
        await expect(details("Chroma ATE")).toBeVisible();
        await entry("AscentisTech").click();
        await expect(details("AscentisTech")).toBeVisible();
        await expect(details("Chroma ATE")).toHaveCount(0);

        const lastTag = details("AscentisTech").getByText("ELK", { exact: true });
        await expect(lastTag).not.toBeInViewport();
        await details("AscentisTech").getByText("zero rollbacks").hover();
        await page.mouse.wheel(0, 1000);
        await expect(lastTag).toBeInViewport({ ratio: 1 });
        await expectParkedOn(page, "path");

        await entry("AscentisTech").hover();
        await page.mouse.wheel(0, 1000);
        await page.waitForTimeout(1000);
        await page.mouse.wheel(0, NOTCH_PX);
        await expectParkedOn(page, "work-intro");
        await expect(details("AscentisTech")).toBeHidden();
    });
});

test.describe("scrolling the home page on a small phone", () => {
    test.use({ viewport: { width: 375, height: 667 }, hasTouch: true, isMobile: true });

    test("visitor drags the cover open, and can read a page taller than the screen", async ({
        page,
    }) => {
        await openHome(page);
        await dragFinger(page, 90);
        await expectParkedOn(page, "top");
        await dragFinger(page, 320);
        await expectParkedOn(page, "path");

        await goTo(page, "work-other");
        const lastProject = page.locator("#work-other li").last();
        await expect(lastProject).not.toBeInViewport({ ratio: 1 });
        await dragFinger(page, 420);
        await page.waitForTimeout(1500);
        await expect(lastProject).toBeInViewport({ ratio: 1 });

        await dragFinger(page, 200);
        await expectParkedOn(page, "contact");
    });
});
