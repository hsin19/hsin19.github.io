import { readFileSync } from "node:fs";
import { expect, type Page, test } from "@playwright/test";
import { experience, profile, projects } from "../../packages/content/src/index.ts";

// Needs a real browser: layout, and the files as they are built and served. What a click does is tested in
// apps/web/src/app-tests.

/** What the visitor sees on average: "dark", the blue "sky" of the cover, or something "light" in between. */
async function backdrop(page: Page) {
    const png = (await page.screenshot()).toString("base64");
    const [red, green, blue] = await page.evaluate(async (data) => {
        const image = new Image();
        image.src = `data:image/png;base64,${data}`;
        await image.decode();
        const canvas = new OffscreenCanvas(image.width, image.height);
        const context = canvas.getContext("2d")!;
        context.drawImage(image, 0, 0);
        const { data: pixels } = context.getImageData(0, 0, image.width, image.height);
        const sum = [0, 0, 0] as [number, number, number];
        for (let i = 0; i < pixels.length; i += 4) {
            sum[0] += pixels[i]!;
            sum[1] += pixels[i + 1]!;
            sum[2] += pixels[i + 2]!;
        }
        return sum.map((value) => value / (pixels.length / 4)) as typeof sum;
    }, png);
    if ((red + green + blue) / 3 < 70) return "dark";
    return blue - red > 40 ? "sky" : "light";
}

test.describe("home page", () => {
    for (const [screen, use] of Object.entries({
        desktop: {},
        phone: { viewport: { width: 412, height: 839 }, isMobile: true, hasTouch: true },
    })) {
        test.describe(`on a ${screen}`, () => {
            test.use(use);

            test("visitor sees profile, experience, work, and contact with no console errors or horizontal overflow", async ({
                page,
            }) => {
                const errors: string[] = [];
                page.on("pageerror", (error) => errors.push(`pageerror: ${error.message}`));
                page.on("console", (message) => {
                    if (message.type() === "error") errors.push(`console.error: ${message.text()}`);
                });

                // Cloudflare Access answers signed-out API calls with a redirect to its login page.
                await page.route("**/api/session", (route) =>
                    route.fulfill({
                        status: 302,
                        headers: {
                            Location: "https://team.cloudflareaccess.com/cdn-cgi/access/login",
                        },
                    }),
                );
                const sessionCheck = page.waitForRequest("**/api/session");

                await page.goto("/");
                await sessionCheck;

                await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
                await expect(page.locator("#path")).toBeVisible();
                await expect(page.locator("#work")).toBeVisible();
                await expect(page.locator("#contact")).toBeVisible();

                const overflow = await page.evaluate(
                    () =>
                        document.documentElement.scrollWidth - document.documentElement.clientWidth,
                );
                expect(overflow, "page must not overflow horizontally").toBeLessThanOrEqual(0);

                const markerOffsets = await page.evaluate(() => {
                    const spine = document.querySelector("#path .path-spine-fill");
                    if (!spine) return null;
                    const spineRect = spine.getBoundingClientRect();
                    const spineCenterX = spineRect.left + spineRect.width / 2;
                    const markers = [...document.querySelectorAll("#path [data-timeline-marker]")];
                    return markers.map((marker) => {
                        const rect = marker.getBoundingClientRect();
                        return Math.abs(rect.left + rect.width / 2 - spineCenterX);
                    });
                });
                expect(markerOffsets, "timeline spine and markers must render").not.toBeNull();
                expect(markerOffsets!.length).toBeGreaterThan(0);
                for (const offset of markerOffsets!) {
                    expect(
                        offset,
                        "timeline markers must be centered on the spine",
                    ).toBeLessThanOrEqual(0.25);
                }

                // The narrowest phones still in use; the screens here are both wider.
                await page.setViewportSize({ width: 320, height: 700 });
                const narrowOverflow = await page.evaluate(
                    () =>
                        document.documentElement.scrollWidth - document.documentElement.clientWidth,
                );
                expect(
                    narrowOverflow,
                    "page must not overflow horizontally at 320px",
                ).toBeLessThanOrEqual(0);

                expect(errors).toEqual([]);
            });
        });
    }

    test.describe("a direct link to a project on a phone", () => {
        test.use({
            viewport: { width: 412, height: 839 },
            isMobile: true,
            hasTouch: true,
            contextOptions: { reducedMotion: "no-preference" },
        });

        for (const [outcome, stats] of [
            ["its numbers arrive", { finchieJobs: 436, finchieFailures: 0 }],
            ["there are no numbers", {}],
        ] as const) {
            test(`lands on that project's page, and stays there when ${outcome}`, async ({
                page,
            }) => {
                let answer = () => {};
                const landed = new Promise<void>((resolve) => {
                    answer = resolve;
                });
                await page.route("**/stats.json", async (route) => {
                    await landed;
                    await route.fulfill({ json: stats });
                });
                await page.goto("/#realm-finchie");

                const finchie = page.locator("#realm-finchie");
                const inspect = finchie.getByRole("button", { name: "Inspect" });
                const previousInspect = page
                    .locator("#realm-show-me-way")
                    .getByRole("button", { name: "Inspect" });

                await expect(inspect).toBeInViewport({ ratio: 1 });
                await expect(previousInspect).not.toBeInViewport();

                // The text comes in with a movement of its own.
                await expect(finchie.locator(".realm-card")).not.toHaveAttribute(
                    "style",
                    /transform/,
                );
                const place = await finchie.boundingBox();
                const button = await inspect.boundingBox();
                const line = finchie.getByText("Live", { exact: true });
                answer();
                if ("finchieJobs" in stats) await expect(finchie.getByText("436")).toBeInViewport();
                else await expect(line).toHaveCount(0);
                // The browser would scroll to make up for text that grows or shrinks, a few frames later.
                await page.waitForTimeout(500);
                expect(await finchie.boundingBox()).toEqual(place);
                if ("finchieJobs" in stats) expect(await inspect.boundingBox()).toEqual(button);
            });
        }
    });

    test("browser finds the icons the page names for its tab and the iOS home screen", async ({
        page,
    }) => {
        await page.goto("/");
        const icons = await page
            .locator('link[rel="icon"], link[rel="apple-touch-icon"]')
            .evaluateAll((links: HTMLLinkElement[]) =>
                Promise.all(
                    links.map(async (link) => {
                        const image = new Image();
                        image.src = link.href;
                        await image.decode();
                        const size = `${image.naturalWidth}x${image.naturalHeight}`;
                        const promised = link.getAttribute("sizes");
                        return {
                            rel: link.rel,
                            asPromised: promised === "any" || promised === size,
                        };
                    }),
                ),
            );
        expect(icons).toEqual([
            { rel: "icon", asPromised: true },
            { rel: "icon", asPromised: true },
            { rel: "apple-touch-icon", asPromised: true },
        ]);
    });

    test("a shared link gets the picture the page names for it", async ({ page }) => {
        await page.goto("/");
        const promised = await page.evaluate(() => {
            const meta = (property: string) =>
                document.querySelector<HTMLMetaElement>(`meta[property="og:image${property}"]`)
                    ?.content ?? "";
            return { url: meta(""), size: `${meta(":width")}x${meta(":height")}` };
        });
        // Named with its whole address, as link previews need it, which is the live site.
        const size = await page.evaluate(async (src) => {
            const image = new Image();
            image.src = src;
            await image.decode();
            return `${image.naturalWidth}x${image.naturalHeight}`;
        }, new URL(promised.url).pathname);
        expect(size).toBe(promised.size);
    });

    test("cards blur the painting behind them, so that their text stays readable", async ({
        page,
    }) => {
        // The minifier drops `backdrop-filter` when a `-webkit-` one follows it, and only Safari knows that one.
        await page.goto("/");
        const card = page.locator(".realm-card").first();
        await expect(card).toHaveCSS("backdrop-filter", /blur/);
    });

    test.describe("while the pictures are still arriving", () => {
        // Visitors who prefer reduced motion never see the world behind the cover.
        test.use({ contextOptions: { reducedMotion: "no-preference" } });

        /** Keeps matching files from arriving until the returned function is called. The page's load event waits for them too. */
        async function hold(page: Page, files: RegExp) {
            let release!: () => void;
            const released = new Promise<void>((resolve) => {
                release = resolve;
            });
            await page.route(files, async (route) => {
                await released;
                await route.continue();
            });
            return release;
        }

        test("the built page asks for its cover fonts up front, and all of them are served", async ({
            request,
        }) => {
            const html = await (await request.get("/")).text();
            const fonts = [
                ...html.matchAll(/<link[^>]+rel="preload"[^>]+as="font"[^>]+href="([^"]+)"/g),
            ].map((match) => match[1]!);
            expect(fonts).toHaveLength(3);
            for (const href of fonts) {
                expect((await request.get(href)).status(), `${href} must be served`).toBe(200);
            }
        });

        test("visitor can already scroll on to the experience", async ({ page }) => {
            await hold(page, /\.(avif|webp)$/);
            await page.goto("/", { waitUntil: "domcontentloaded" });
            await expect(page.getByRole("button", { name: "Begin Journey" })).toBeEnabled();

            await page.mouse.move(400, 400);
            await expect(async () => {
                await page.mouse.wheel(0, 300);
                await expect(page.locator("#path h2")).toBeInViewport({ timeout: 300 });
            }).toPass({ timeout: 10_000 });
        });

        test("the cover shows up first, then the world behind it all at once, moving parts included", async ({
            page,
        }) => {
            const art = {
                sky: ".plate-sky .cloud-drift img",
                canopy: ".canopy-cutout",
                ground: ".plate-ground",
                clouds: '[data-world-effects="ground"] .cloud-drift img',
            };
            /** What the reveal leaves of each. Scrolling sets the opacity of single layers inline, which is not part of it. */
            const shown = () =>
                page.evaluate((selectors) => {
                    const opacityOf = (selector: string) => {
                        let opacity = 1;
                        let at = document.querySelector<HTMLElement>(selector);
                        for (; at; at = at.parentElement) {
                            if (at.style.opacity === "")
                                opacity *= Number(getComputedStyle(at).opacity);
                        }
                        return opacity;
                    };
                    return Object.fromEntries(
                        Object.entries(selectors).map(([name, selector]) => [
                            name,
                            opacityOf(selector),
                        ]),
                    );
                }, art);
            const worldRequests: string[] = [];
            page.on("request", (request) => {
                if (request.url().includes("/assets/world-")) worldRequests.push(request.url());
            });
            const releaseCanopy = await hold(page, /\/assets\/canopy-cutout-/);
            // One of the moving parts comes last.
            const releaseWater = await hold(page, /\/assets\/world-water-map-/);

            await page.goto("/", { waitUntil: "domcontentloaded" });
            await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
            await page.waitForTimeout(700);
            expect(worldRequests, "the world must leave the bandwidth to the cover").toEqual([]);
            expect(await shown()).toMatchObject({ sky: 0, canopy: 0 });

            releaseCanopy();
            await expect.poll(shown).toMatchObject({ sky: 1, canopy: 1 });
            await expect(page.locator(art.clouds).first()).toBeAttached();
            await expect
                .poll(() =>
                    page
                        .locator('[aria-hidden="true"] img')
                        .evaluateAll((images: HTMLImageElement[]) =>
                            images.every((image) => image.complete),
                        ),
                )
                .toBe(true);
            await page.waitForTimeout(700);
            expect(await shown()).toEqual({ sky: 1, canopy: 1, ground: 0, clouds: 0 });

            releaseWater();
            await expect.poll(shown).toEqual({ sky: 1, canopy: 1, ground: 1, clouds: 1 });
        });

        test("a link to a section gets the world without waiting for the cover", async ({
            page,
        }) => {
            await hold(page, /\/assets\/canopy-cutout-/);
            await page.goto("/#path", { waitUntil: "domcontentloaded" });
            await expect(page.locator(".parallax-back")).toHaveCSS("opacity", "1");
        });

        test("a visitor who starts further down never sees the page go dark", async ({ page }) => {
            await hold(page, /\/assets\/world-/);
            const world = page.locator(".parallax-back");

            await page.goto("/#path", { waitUntil: "domcontentloaded" });
            await expect(page.locator(".plate-sky")).toHaveCSS("opacity", "0");
            await expect(world).toHaveCSS("opacity", "0");
            expect(await backdrop(page), "from a link to a section").not.toBe("dark");

            // Without the hash, only the browser's memory of the scroll position leads there.
            await page.goto("/", { waitUntil: "domcontentloaded" });
            await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
            await page.evaluate(() => window.scrollTo(0, window.innerHeight * 2));
            await expect(page.locator(".plate-sky")).toHaveCSS("opacity", "0");
            await page.reload({ waitUntil: "domcontentloaded" });
            await expect(page.locator(".plate-sky")).toHaveCSS("opacity", "0");
            await expect(world).toHaveCSS("opacity", "0");
            expect(await backdrop(page), "after a reload").not.toBe("dark");
        });

        test("a visitor who starts further down comes in through the clouds, and gets to the text even if the world never arrives", async ({
            page,
        }) => {
            await hold(page, /\/assets\/world-/);
            await page.goto("/#path", { waitUntil: "domcontentloaded" });
            await expect(page.locator(".cloud-curtain")).toBeVisible();
            await expect(page.locator(".cloud-curtain")).toHaveCount(0, { timeout: 10_000 });
            expect(await backdrop(page), "until the world arrives").toBe("sky");
            await expect(page.locator(".parallax-back")).toHaveCSS("opacity", "0");

            await page.goto("about:blank");
            await page.goto("/", { waitUntil: "domcontentloaded" });
            await expect(page.locator("html")).toHaveClass(/lenis/);
            await expect(page.locator(".cloud-curtain"), "the cover has its own").toHaveCount(0);
        });

        test("a visitor from another page keeps seeing that one until the clouds cover it, and never the plain sky", async ({
            page,
        }) => {
            const release = await hold(page, /\/assets\/world-water-map-/);
            await page.goto("/homelab");
            await page.getByRole("link", { name: "Contact", exact: true }).click();
            const curtain = page.locator(".cloud-curtain");
            await expect(curtain).toBeAttached();
            expect(await backdrop(page), "until the world arrives").toBe("dark");

            release();
            const seen: string[] = [];
            while ((await curtain.count()) > 0) seen.push(await backdrop(page));
            expect(seen, "while the clouds pass").not.toContain("sky");
            await expect(page.locator("#contact h2")).toBeInViewport();
            await expect(page.locator(".parallax-back")).toHaveCSS("opacity", "1");
        });

        test("a picture that can't be fetched doesn't keep the others away", async ({ page }) => {
            await page.route(/\/assets\/world-clouds-/, (route) => route.fulfill({ status: 404 }));
            await page.goto("/");
            await expect(page.locator(".parallax-back")).toHaveCSS("opacity", "1");
        });
    });

    test("a page left open during a deploy still opens the portal and a project's details", async ({
        page,
    }) => {
        await page.goto("/");
        await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
        // The files of the version this page came from are gone now.
        await page.route(/\/assets\/.+\.js$/, (route) => route.fulfill({ status: 404 }));

        // Typing goes on without waiting for the portal, as people do.
        await page.keyboard.press("Control+k");
        await page.keyboard.type("finchie");
        await expect(page.getByRole("dialog").getByRole("textbox")).toHaveValue("finchie");
        await page.keyboard.press("Escape");

        await page.getByRole("button", { name: "Inspect" }).first().click();
        await expect(page.getByRole("dialog")).toBeVisible();
    });

    test("the first paint is the sky wherever on the home page the visitor starts, and dark elsewhere", async ({
        page,
    }) => {
        // What shows before any script arrives.
        await page.route(/\/assets\/.+\.js$/, (route) => route.abort());
        const firstPaint = async (path: string) => {
            await page.goto("about:blank");
            await page.goto(path);
            // The text for who has no scripts must not flash up before the page does.
            await expect(page.getByRole("heading")).toHaveCount(0);
            return backdrop(page);
        };
        expect(await firstPaint("/")).toBe("sky");
        expect(await firstPaint("/#top")).toBe("sky");
        expect(await firstPaint("/#work")).toBe("sky");
        expect(await firstPaint("/demo")).toBe("dark");
        expect(await firstPaint("/homelab")).toBe("dark");
        expect(await firstPaint("/no/such/page")).toBe("dark");
    });

    test.describe("without scripts", () => {
        test.use({ javaScriptEnabled: false });

        test("crawlers and visitors can read all of it, also what the page only shows on a click", async ({
            page,
        }) => {
            await page.goto("/");
            await expect(page.getByRole("heading", { level: 1, name: profile.name })).toBeVisible();
            const text = await page.locator("body").innerText();
            for (const { summary, highlights = [] } of experience)
                for (const line of [summary, ...highlights]) expect(text).toContain(line);
            for (const { name, kicker, highlights = [] } of projects)
                for (const line of [name, kicker, ...highlights]) expect(text).toContain(line);
            await expect(page.getByRole("link", { name: "Resume" })).toHaveAttribute(
                "href",
                `${profile.website}/eric-yeh-resume.pdf`,
            );
        });

        test("search engines and link previews find out whose page this is", async ({
            page,
            request,
        }) => {
            await page.goto("/");
            await expect(page).toHaveTitle(
                `${profile.name} ${profile.nativeName} · ${profile.role}`,
            );
            const property = (name: string) =>
                page.locator(`meta[property="${name}"]`).getAttribute("content");
            expect(await property("og:description")).toBe(profile.lead);
            const picture = await request.get(new URL((await property("og:image"))!).pathname);
            expect(picture.headers()["content-type"]).toBe("image/jpeg");

            // Search engines tell people of the same name apart by it.
            const structuredData = await page
                .locator('script[type="application/ld+json"]')
                .textContent();
            expect(JSON.parse(structuredData!)).toMatchObject({
                mainEntity: {
                    name: profile.name,
                    sameAs: [profile.github, profile.linkedin],
                },
            });
        });
    });

    test("an AI agent finds out who this is in llms.txt, and can read on from there", async ({
        request,
    }) => {
        const response = await request.get("/llms.txt");
        expect(response.status()).toBe(200);
        expect(response.headers()["content-type"]).toBe("text/plain; charset=utf-8");
        const text = await response.text();
        // How llmstxt.org wants it to start.
        expect(text).toMatch(new RegExp(`^# ${profile.name}\n\n> `));
        expect(text).toContain(`(mailto:${profile.email})`);

        const ownFiles = [...text.matchAll(/\]\((\S+)\)/g)]
            .map(([, href]) => new URL(href!))
            .filter(({ origin }) => origin === profile.website)
            .map(({ pathname }) => pathname);
        expect(ownFiles).toEqual(["/homelab.md", "/eric-yeh-resume.pdf"]);
        for (const path of ownFiles) expect((await request.get(path)).status(), path).toBe(200);
    });

    for (const [path, file] of [
        ["/", "/index.md"],
        ["/homelab", "/homelab.md"],
    ] as const) {
        test(`AI agents and curl get ${path} as Markdown, and browsers get the page`, async ({
            request,
        }) => {
            const get = async (headers?: Record<string, string>) => request.get(path, { headers });
            const markdown = await (await request.get(file)).text();
            const agent = { Accept: "text/markdown, text/html, */*" };
            const curl = { "User-Agent": "curl/8.7.1", Accept: "*/*" };
            for (const headers of [agent, curl]) {
                const response = await get(headers);
                expect(response.status()).toBe(200);
                expect(response.headers()["content-type"]).toBe("text/markdown; charset=utf-8");
                expect(await response.text()).toBe(markdown);
            }

            const page = await get({ Accept: "text/html,application/xhtml+xml,*/*;q=0.8" });
            expect(page.headers()["content-type"]).toContain("text/html");
            // The Worker stands between the page and its file, and has to let through what a browser already has.
            const again = await get({ "If-None-Match": page.headers()["etag"] ?? "" });
            expect(again.status()).toBe(304);
        });
    }

    test.describe("after a reload", () => {
        test.use({ contextOptions: { reducedMotion: "no-preference" } });

        test("the page comes in through the clouds, with the career list already in its place", async ({
            page,
        }) => {
            await page.addInitScript(() => {
                const seen: number[] = [];
                Object.assign(window, { seen });
                const look = () => {
                    for (const entry of document.querySelectorAll(".path-entry")) {
                        const { top, bottom } = entry.getBoundingClientRect();
                        if (top < window.innerHeight && bottom > 0)
                            seen.push(Number(getComputedStyle(entry).opacity));
                    }
                    requestAnimationFrame(look);
                };
                requestAnimationFrame(look);
            });
            await page.goto("/");
            await expect(page.locator("html")).toHaveClass(/lenis/);
            await page.evaluate(() => document.getElementById("path")?.scrollIntoView());
            await expect(page.locator(".path-entry").first()).toBeInViewport();

            await page.reload({ waitUntil: "commit" });
            await expect(page.locator(".cloud-curtain")).toBeVisible();
            await expect(page.locator(".cloud-curtain")).toHaveCount(0);
            await expect(page.locator(".path-entry").first()).toBeInViewport();
            const seen = await page.evaluate(() => (window as unknown as { seen: number[] }).seen);
            expect(seen.length).toBeGreaterThan(0);
            expect(Math.min(...seen)).toBe(1);
        });
    });

    test("the sky stays with the home page when the visitor moves on inside the app", async ({
        page,
    }) => {
        const sky = () =>
            page.evaluate(() =>
                getComputedStyle(document.body).backgroundImage.includes("gradient"),
            );
        await page.goto("/demo");
        expect(await sky()).toBe(false);
        await page.getByRole("link", { name: "Home" }).first().click();
        await expect(page.getByRole("heading", { level: 1, name: /eric/i })).toBeVisible();
        expect(await sky()).toBe(true);
        await page.goBack();
        await expect(page.getByRole("link", { name: "Home" }).first()).toBeVisible();
        expect(await sky()).toBe(false);
    });

    test("visitor downloads the PDF resume from the contact section", async ({ page }) => {
        await page.goto("/");
        const downloading = page.waitForEvent("download");
        await page.locator("#contact").getByRole("link", { name: "Resume" }).click();
        const download = await downloading;

        expect(download.suggestedFilename()).toBe("eric-yeh-resume.pdf");
        expect(
            readFileSync(await download.path())
                .subarray(0, 5)
                .toString(),
        ).toBe("%PDF-");
    });

    test("a missing build file is an uncached 404, while other unknown paths open the app to say so", async ({
        request,
    }) => {
        const html = await (await request.get("/")).text();
        const stylesheet = html.match(/\/assets\/[^"]+\.css/)![0];
        const built = await request.get(stylesheet);
        expect(built.headers()["content-type"]).toContain("text/css");
        expect(built.headers()["cache-control"]).toContain("immutable");

        // Happens when a request lands in the middle of a deploy; the page shell here would stay cached as the stylesheet.
        const missing = await request.get("/assets/index-missing.css");
        expect(missing.status()).toBe(404);
        expect(missing.headers()["cache-control"]).toBe("no-store");

        const unknown = await request.get("/no/such/page");
        expect(unknown.status()).toBe(404);
        expect(await unknown.text()).toBe(html);
        expect(unknown.headers()["x-frame-options"]).toBe("DENY");
        expect(unknown.headers()["cache-control"]).not.toContain("immutable");

        // A browser that was here before asks whether its copy is still good. "Yes" has no page in it.
        const again = await request.get("/no/such/page", {
            headers: { "If-None-Match": unknown.headers()["etag"] ?? "" },
        });
        expect(again.status()).toBe(404);
        expect(await again.text()).toBe(html);
    });

    test("search engines may list the home page, but not the admin page and its demo", async ({
        request,
    }) => {
        const home = await request.get("/");
        expect(home.status()).toBe(200);
        expect(home.headers()["x-robots-tag"]).toBeUndefined();

        for (const path of ["/admin", "/admin/", "/demo"]) {
            const response = await request.get(path);
            expect(response.status(), path).toBe(200);
            expect(response.headers()["x-robots-tag"], path).toBe("noindex");
        }
    });
});
