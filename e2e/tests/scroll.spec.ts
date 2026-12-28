import { expect, type Page, test } from "@playwright/test";

// Scrolling only differs from the browser's own for visitors who accept motion.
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

test.describe("scrolling the home page with a wheel or keyboard", () => {
    test.skip(({ isMobile }) => isMobile, "phones have neither");

    test("a nudge on the cover lifts the canopy behind a still name, then settles back", async ({
        page,
    }) => {
        await openHome(page);
        const name = page.getByRole("heading", { level: 1 });
        const canopy = page.locator(".canopy-cutout");
        const nameBefore = (await name.boundingBox())!.y;
        const canopyBefore = (await canopy.boundingBox())!.y;

        await page.mouse.wheel(0, NOTCH_PX);
        await expect
            .poll(async () => canopyBefore - (await canopy.boundingBox())!.y, {
                message: "the canopy should answer the first notch",
            })
            .toBeGreaterThan(25);
        expect(Math.abs((await name.boundingBox())!.y - nameBefore)).toBeLessThan(2);
        const nameOpacity = await name.evaluate((element) => {
            let opacity = 1;
            for (let node: Element | null = element; node; node = node.parentElement) {
                opacity *= Number(getComputedStyle(node).opacity);
            }
            return opacity;
        });
        expect(nameOpacity, "the name should stay fully visible").toBe(1);

        await expectParkedOn(page, "top");
    });

    test("the cover opens for a second push while it is still settling back", async ({ page }) => {
        await openHome(page);
        const scrollY = () => page.evaluate(() => window.scrollY);
        await page.mouse.wheel(0, NOTCH_PX * 2);
        await expect.poll(scrollY).toBeGreaterThan(NOTCH_PX * 1.8);
        await expect.poll(scrollY, { intervals: [16] }).toBeLessThan(NOTCH_PX * 1.5);
        await page.mouse.wheel(0, NOTCH_PX * 5);
        await expectParkedOn(page, "path");
    });

    test("reversing after a short cover nudge stays unlocked", async ({ page }) => {
        await openHome(page);
        const scrollY = () => page.evaluate(() => window.scrollY);
        await page.mouse.wheel(0, NOTCH_PX * 2.5);
        await expect.poll(scrollY).toBeGreaterThan(NOTCH_PX * 2.2);

        // Pull back up slightly: should NOT lock into a 1.55s glide back to 0.
        await page.mouse.wheel(0, -NOTCH_PX);
        await page.waitForTimeout(250);
        // Pushing down right away should still work immediately instead of being swallowed by a locked glide.
        await page.mouse.wheel(0, NOTCH_PX * 5);
        await expectParkedOn(page, "path");
    });

    test("a section link still works right after a nudge on the cover", async ({ page }) => {
        await openHome(page);
        await page.mouse.wheel(0, NOTCH_PX);
        await page.waitForTimeout(150);
        await page
            .getByRole("navigation", { name: "Sections" })
            .getByRole("button", { name: "Contact" })
            .click();
        await expectParkedOn(page, "contact");
    });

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

    test("a hard scroll down the career list stops at its end instead of skipping it", async ({
        page,
    }) => {
        await openHome(page);
        await goTo(page, "path");
        // Sent together, because a slow test machine would otherwise pause long enough to make it several scrolls.
        await Promise.all(Array.from({ length: 12 }, () => page.mouse.wheel(0, NOTCH_PX * 2)));
        const oldest = page.locator(".path-entry").last();
        await expect(oldest).toBeInViewport({ ratio: 1 });
        await page.waitForTimeout(1500);
        await expect(oldest).toBeInViewport({ ratio: 1 });
    });

    test("arrow keys leave the cover, walk through the career list, and turn pages", async ({
        page,
    }) => {
        await openHome(page);
        await page.keyboard.press("ArrowDown");
        await expectParkedOn(page, "path");

        const oldest = page.locator(".path-entry").last();
        await expect(async () => {
            await page.keyboard.press("ArrowDown");
            await page.waitForTimeout(250);
            await expect(oldest).toBeInViewport({ ratio: 1, timeout: 50 });
        }).toPass({ timeout: 10_000 });

        await goTo(page, "work-intro");
        await page.keyboard.press("ArrowDown");
        await expectParkedOn(page, "realm-show-me-way");
        await page.keyboard.press("ArrowUp");
        await expectParkedOn(page, "work-intro");
    });

    test("Space presses the focused button, and pages through the career list otherwise", async ({
        page,
    }) => {
        await openHome(page);
        await goTo(page, "realm-show-me-way");
        const inspect = page.locator("#realm-show-me-way").getByRole("button", { name: "Inspect" });
        await inspect.focus();
        await page.keyboard.press("Space");
        await expect(page.getByRole("dialog", { name: "Show Me Way" })).toBeVisible();
        await page.keyboard.press("Escape");
        await inspect.blur();
        await expectParkedOn(page, "realm-show-me-way");

        await goTo(page, "path");
        const oldest = page.locator(".path-entry").last();
        await expect(async () => {
            await page.keyboard.press("Space");
            await page.waitForTimeout(900);
            await expect(oldest).toBeInViewport({ ratio: 1, timeout: 50 });
        }).toPass({ timeout: 8000 });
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
