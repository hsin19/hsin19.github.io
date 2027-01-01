import { expect, it } from "vite-plus/test";
import config from "../apps/web/cloudflare.config.ts";
import { PAGE_FILES } from "../apps/worker/src/contracts.ts";

const workerFor = (isPreview: boolean) => config({ isPreview, mode: "production" }).worker;
/** What a preview may be given. Anything else reaches a secret or real data. */
const HARMLESS = ["assets", "text"];

const beyondHarmless = (isPreview: boolean) =>
    Object.entries(workerFor(isPreview).env)
        .filter(([, binding]) => !HARMLESS.includes(binding.type))
        .map(([name, { type }]) => `${name} (${type})`);

it("keeps secrets and real data out of pull request previews", () => {
    expect(beyondHarmless(false)).not.toEqual([]);
    expect(
        beyondHarmless(true),
        "Previews are public and run code nobody has reviewed. Declare this in the !isPreview part of apps/web/cloudflare.config.ts.",
    ).toEqual([]);
});

it("keeps the logs and traces of pull request previews out of Grafana", () => {
    const destinations = (isPreview: boolean) => {
        const { logs, traces } = workerFor(isPreview).observability;
        return [...logs.destinations, ...traces.destinations];
    };
    expect(destinations(false)).not.toEqual([]);
    expect(
        destinations(true),
        "A preview would mix its logs or traces with those of the real site. Leave its destinations empty in apps/web/cloudflare.config.ts.",
    ).toEqual([]);
});

it("asks the Worker for every listed page, because only the Worker can answer with its Markdown", () => {
    expect(
        workerFor(false).assets.runWorkerFirst,
        "Add the pages of PAGE_FILES to runWorkerFirst in apps/web/cloudflare.config.ts.",
    ).toEqual(expect.arrayContaining(Object.keys(PAGE_FILES)));
});
