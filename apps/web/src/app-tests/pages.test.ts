import { APP_PAGES } from "@hsin19/worker/contracts";
import { expect, it } from "vite-plus/test";
import "./harness.tsx";
import { router } from "../router.tsx";

it("has no page that the Worker answers with a 404", () => {
    expect(
        Object.keys(router.routesByPath).toSorted(),
        "APP_PAGES in apps/worker/src/contracts.ts must list every route in router.tsx except the home page. Search engines ignore a page that comes with a 404.",
    ).toEqual(["/", ...APP_PAGES].toSorted());
});
