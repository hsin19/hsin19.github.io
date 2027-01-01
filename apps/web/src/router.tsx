import { site } from "@hsin19/content";
import { createRootRoute, createRoute, createRouter, Link, Outlet } from "@tanstack/react-router";
import { lazy, Suspense, useEffect, useState } from "react";
import NightPage, { NIGHT_ACTION } from "./components/NightPage.tsx";
import { OpenPortalProvider } from "./components/portal-context.tsx";
import Portal from "./components/Portal.tsx";
import HomePage from "./pages/HomePage.tsx";

const LazyAdminPage = lazy(() => import("./pages/AdminPage.tsx"));
const LazyDemoPage = lazy(() => import("./pages/DemoPage.tsx"));

function AdminRouteView() {
    return (
        <Suspense fallback={<div className="min-h-[100svh] bg-void" />}>
            <LazyAdminPage />
        </Suspense>
    );
}

function DemoRouteView() {
    return (
        <Suspense fallback={<div className="min-h-[100svh] bg-void" />}>
            <LazyDemoPage />
        </Suspense>
    );
}

function RootLayout() {
    const [isOpen, setIsOpen] = useState(false);

    useEffect(() => {
        const onKeyDown = (event: KeyboardEvent) => {
            if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
                event.preventDefault();
                setIsOpen((prev) => !prev);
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

const indexRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: "/",
    component: HomePage,
});

const adminRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: "/admin",
    component: AdminRouteView,
});

const demoRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: "/demo",
    component: DemoRouteView,
});

const routeTree = rootRoute.addChildren([indexRoute, adminRoute, demoRoute]);

export const router = createRouter({
    routeTree,
    defaultPreload: "intent",
    scrollRestoration: true,
});

declare module "@tanstack/react-router" {
    interface Register {
        router: typeof router;
    }
}
