import { expect, it } from "vite-plus/test";
import config from "../apps/web/cloudflare.config.ts";

function secretsOf(isPreview: boolean): string[] {
    const { worker } = config({ isPreview, mode: "production" });
    return Object.entries(worker.env)
        .filter(([, binding]) => binding.type === "secret")
        .map(([name]) => name);
}

it("gives a pull request preview none of the secrets the real site has", () => {
    expect(secretsOf(false)).not.toEqual([]);
    expect(
        secretsOf(true),
        "Previews are public and run code nobody has reviewed. Declare secrets in the !isPreview part of apps/web/cloudflare.config.ts.",
    ).toEqual([]);
});
