import { expect, type Page, test } from "@playwright/test";

// Needs a real browser: layout and scrolling. Scrolling only differs from the browser's own for visitors who accept motion.
test.use({ contextOptions: { reducedMotion: "no-preference" } });

const NOTCH_PX = 100;

async function openHome(page: Page) {
    await page.goto("/");
    await expect(page.locator("html")).toHaveClass(/lenis/);
    // Entrance animations hold this inline until they finish.
    await expect(page.locator('.hero-stagger[style*="--arrived"]')).toHaveCount(0);
    const { width, height } = page.viewportSize()!;
    await page.mouse.move(width / 2, height / 2);
}

/**
 * Swipes over a trackpad: steps that grow, and then the ever smaller ones that it goes on sending for a second or so.
 * Like a browser, it hands over all the steps since the last frame as one event with the time of the newest.
 */
async function swipe(page: Page, direction: 1 | -1 = 1) {
    await page.evaluate(async (sign) => {
        const steps = [1, 4, 10, 20, 34, 50, 64, 73, 76, 73];
        for (let step = 68; step > 1; step *= 0.95) steps.push(step);
        const start = performance.now();
        for (let sent = 0; sent < steps.length;) {
            await new Promise(requestAnimationFrame);
            const due = steps.slice(sent, Math.floor((performance.now() - start) / 16) + 1);
            if (due.length === 0) continue;
            sent += due.length;
            const deltaY = sign * due.reduce((sum, step) => sum + step, 0);
            const event = new WheelEvent("wheel", { deltaY, bubbles: true, cancelable: true });
            Object.defineProperty(event, "timeStamp", { value: start + sent * 16 });
            document.elementFromPoint(innerWidth / 2, innerHeight / 2)!.dispatchEvent(event);
        }
    }, direction);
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

test.describe("scrolling the home page on a desktop", () => {
    test("one push turns one page, through the clouds and back", async ({ page }) => {
        await openHome(page);
        await page.mouse.wheel(0, NOTCH_PX);
        await expectParkedOn(page, "path");
        await page.mouse.wheel(0, -NOTCH_PX);
        await expectParkedOn(page, "top");
        await page.keyboard.press("Space");
        await expectParkedOn(page, "path");
    });

    test("what a trackpad sends after a swipe neither turns a second page nor skips the end of a tall one", async ({
        page,
    }) => {
        await openHome(page);
        await swipe(page);
        await expectParkedOn(page, "path");

        await swipe(page);
        await page.waitForTimeout(500);
        const { y, height } = (await page.locator("#path").boundingBox())!;
        expect(Math.abs(y + height - page.viewportSize()!.height)).toBeLessThan(3);

        await swipe(page);
        await expectParkedOn(page, "work-intro");
        await swipe(page, -1);
        await page.waitForTimeout(500);
        expect((await page.locator("#path").boundingBox())!.y).toBeLessThan(-100);
    });
});

test.describe("reading down a page taller than the screen", () => {
    // Without motion the background holds still, so that two pictures of it can be compared.
    test.use({ contextOptions: { reducedMotion: "reduce" } });

    for (const [name, container, entries] of [
        ["experiences", "#path ol", ".path-entry"],
        ["other projects", "#work-other .realm-card", "button"],
    ] as const) {
        test(`${name} are gone before they get to the logo`, async ({ page }) => {
            await page.goto("/");
            const logo = page.getByRole("banner").getByRole("link", { name: "hsin19" });
            const list = page.locator(container);

            for (const viewport of [
                { width: 1440, height: 900 },
                { width: 390, height: 844 },
            ]) {
                await page.setViewportSize(viewport);
                const box = (await logo.boundingBox())!;
                const bar = { x: 0, y: 0, width: viewport.width, height: box.y + box.height - 1 };

                // Each entry in turn, with its middle level with the logo.
                for (const [index, entry] of (await list.locator(entries).all()).entries()) {
                    const on = `number ${index + 1} at ${viewport.width}px`;
                    await entry.evaluate((element, y) => {
                        const { top, height } = element.getBoundingClientRect();
                        window.scrollBy({ top: top + height / 2 - y, behavior: "instant" });
                    }, bar.height / 2);
                    const takesClicks = () =>
                        list.evaluate(
                            (element, [x, y]) => {
                                const hit = document.elementFromPoint(x!, y!);
                                return element.contains(hit?.closest("a, button") ?? null);
                            },
                            [viewport.width / 4 + 60, bar.height / 2],
                        );
                    await expect
                        .poll(takesClicks, `${on} takes clicks where it can't be seen`)
                        .toBe(false);

                    // More than once, because the background may still be loading.
                    await expect(async () => {
                        const withList = await page.screenshot({ clip: bar });
                        await list.evaluate((element) => (element.style.visibility = "hidden"));
                        const withoutList = await page.screenshot({ clip: bar });
                        await list.evaluate((element) => (element.style.visibility = ""));
                        expect(withList.equals(withoutList), `${on} shows behind the logo`).toBe(
                            true,
                        );
                    }).toPass({ timeout: 5000 });
                }
            }
        });
    }
});

test.describe("jumping down a page taller than the screen", () => {
    test.use({ viewport: { width: 390, height: 844 } });

    test("a card that is still coming in when the page stops ends up gone behind the logo, too", async ({
        page,
    }) => {
        await openHome(page);
        const card = page.locator("#work-other .realm-card");
        await card
            .getByRole("button")
            .first()
            .evaluate((row) => {
                const { top, height } = row.getBoundingClientRect();
                window.scrollBy({ top: top + height / 2 - 40, behavior: "instant" });
            });
        await expect(card).not.toHaveAttribute("style", /opacity/);
        const hit = await page.evaluate(
            () => document.elementFromPoint(150, 40)?.closest("#work-other button") != null,
        );
        expect(hit, "takes clicks level with the logo").toBe(false);
    });
});

test.describe("reading about an experience beside the list", () => {
    // Too low for all of the longest one.
    test.use({ viewport: { width: 1440, height: 700 } });

    test("visitor goes from one to the next, scrolls the details, and leaves them behind with the page", async ({
        page,
    }) => {
        await openHome(page);
        const entry = (org: string) => page.locator("#path").getByRole("button", { name: org });
        const details = (org: string) => page.getByRole("region", { name: org });
        await expect(details("AscentisTech")).toBeHidden();

        await goTo(page, "path");
        await expect(details("AscentisTech")).toBeVisible();

        // While it is still coming in, Playwright scrolls the page to get at it.
        await expect(entry("ONElab")).not.toHaveAttribute("style", /opacity/);
        await entry("ONElab").click();
        await expect(details("ONElab")).toBeVisible();
        await entry("AscentisTech").click();
        await expect(details("AscentisTech")).toBeVisible();
        await expect(details("ONElab")).toHaveCount(0);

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
        await dragFinger(page, 25);
        await expectParkedOn(page, "top");
        await dragFinger(page, 320);
        await expectParkedOn(page, "path");

        await goTo(page, "work-other");
        const rows = page.locator("#work-other button");
        await rows.first().click();
        const lastProject = rows.last();
        await expect(lastProject).not.toBeInViewport({ ratio: 1 });
        // As often as it takes, because that depends on the copy. The last one goes past the end, and must stop there.
        const nextPageTop = async () => (await page.locator("#contact").boundingBox())!.y;
        const screenHeight = page.viewportSize()!.height;
        while ((await nextPageTop()) > screenHeight + 1) {
            await dragFinger(page, 420);
            await page.waitForTimeout(1500);
        }
        expect(await nextPageTop(), "the next page shows").toBeGreaterThan(screenHeight - 2);
        await expect(lastProject).toBeInViewport({ ratio: 1 });

        await dragFinger(page, 200);
        await expectParkedOn(page, "contact");
    });

    test("visitor opens one project after the other, and never ends up off the row or the page", async ({
        page,
    }) => {
        await openHome(page);
        await goTo(page, "work-other");
        const rows = page.locator("#work-other button");
        const toEnd = () =>
            page.evaluate(() => {
                const { bottom } = document.getElementById("work-other")!.getBoundingClientRect();
                window.scrollBy({ top: bottom - window.innerHeight, behavior: "instant" });
            });
        const bottom = async () => {
            const { y, height } = (await page.locator("#work-other").boundingBox())!;
            return y + height;
        };

        await rows.first().click();
        await expect(page.locator("#work-other ul li").first()).toBeInViewport();
        await page.waitForTimeout(1000);
        await toEnd();
        await rows.nth(1).click();
        await page.waitForTimeout(1000);
        const row = (await rows.nth(1).boundingBox())!;
        expect(row.y, "the row is under the logo").toBeGreaterThan(48);
        expect(row.y).toBeLessThan(page.viewportSize()!.height - row.height);

        await rows.last().click();
        await page.waitForTimeout(1000);
        await toEnd();
        await rows.last().click();
        await page.waitForTimeout(1000);
        expect(await bottom(), "the next page shows").toBeGreaterThan(
            page.viewportSize()!.height - 2,
        );
    });
});
