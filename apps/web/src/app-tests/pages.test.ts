import { APP_PAGES, LISTED_PAGES } from "@hsin19/worker/contracts";
import { expect, it } from "vite-plus/test";
import "./harness.tsx";
import { router } from "../router.tsx";

it("has no page that the Worker answers with a 404", () => {
    expect(
        Object.keys(router.routesByPath).toSorted(),
        "LISTED_PAGES and APP_PAGES in apps/worker/src/contracts.ts must list every route in router.tsx. Search engines ignore a page that comes with a 404.",
    ).toEqual([...LISTED_PAGES, ...APP_PAGES].toSorted());
});
