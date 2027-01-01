import { site } from "@hsin19/content";
import {
    createRootRoute,
    createRoute,
    createRouter,
    lazyRouteComponent,
    Link,
    Outlet,
} from "@tanstack/react-router";
import { useEffect, useState } from "react";
import NightPage, { NIGHT_ACTION } from "./components/NightPage.tsx";
import { OpenPortalProvider } from "./components/portal-context.tsx";
import Portal from "./components/Portal.tsx";
import { hasTypedViewTransitions } from "./lib/browser-apis.ts";
import HomePage from "./pages/HomePage.tsx";

function RootLayout() {
    const [isOpen, setIsOpen] = useState(false);

    useEffect(() => {
        const onKeyDown = (event: KeyboardEvent) => {
            if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
                event.preventDefault();
                // Behind a picture that fills the screen, the portal would open unseen.
                if (!document.querySelector("dialog[open]")) setIsOpen((prev) => !prev);
            }
        };

        window.addEventListener("keydown", onKeyDown);
        return () => window.removeEventListener("keydown", onKeyDown);
    }, []);

    return (
        <OpenPortalProvider value={() => setIsOpen(true)}>
            <Outlet />
            <Portal open={isOpen} onClose={() => setIsOpen(false)} />
        </OpenPortalProvider>
    );
}

function NotFoundView() {
    return (
        <NightPage
            label="404 · Route Not Found"
            title={site.notFound.title}
            text={site.notFound.text}
        >
            <Link to="/" className={NIGHT_ACTION}>
                Home
            </Link>
        </NightPage>
    );
}

const rootRoute = createRootRoute({
    component: RootLayout,
    notFoundComponent: NotFoundView,
});

// The home page comes with the app, the others once they are needed. The router waits for them, unlike for React.lazy, so that
// a link to a section has something to scroll to.
const indexRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: "/",
    component: HomePage,
});

const homelabRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: "/homelab",
    component: lazyRouteComponent(() => import("./pages/HomelabPage.tsx")),
});

const adminRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: "/admin",
    component: lazyRouteComponent(() => import("./pages/AdminPage.tsx")),
});

const demoRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: "/demo",
    component: lazyRouteComponent(() => import("./pages/DemoPage.tsx")),
});

const routeTree = rootRoute.addChildren([indexRoute, homelabRoute, adminRoute, demoRoute]);

export const router = createRouter({
    routeTree,
    defaultPreload: "intent",
    scrollRestoration: true,
    // Keeps the page that the visitor leaves for the home page on the screen until the clouds cover it (index.css). Without
    // that, they see the plain sky meanwhile, as after a reload.
    defaultViewTransition: hasTypedViewTransitions() && {
        types: ({ fromLocation, toLocation, pathChanged }) =>
            fromLocation && pathChanged && toLocation.pathname === "/" ? ["home"] : false,
    },
});

declare module "@tanstack/react-router" {
    interface Register {
        router: typeof router;
    }
}
