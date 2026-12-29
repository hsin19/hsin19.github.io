import { site } from "@hsin19/content";
import { createRootRoute, createRoute, createRouter, Link, Outlet } from "@tanstack/react-router";
import { lazy, Suspense, useEffect, useState } from "react";
import { PortalContext } from "./components/portal-context.tsx";
import HomePage from "./pages/HomePage.tsx";

const LazyAdminPage = lazy(() => import("./pages/AdminPage.tsx"));
const LazyDemoPage = lazy(() => import("./pages/DemoPage.tsx"));
const LazyPortal = lazy(() => import("./components/Portal.tsx"));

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
        <PortalContext.Provider
            value={{
                isOpen,
                openPortal: () => setIsOpen(true),
                closePortal: () => setIsOpen(false),
            }}
        >
            <Outlet />
            {isOpen && (
                <Suspense fallback={null}>
                    <LazyPortal open={isOpen} onClose={() => setIsOpen(false)} />
                </Suspense>
            )}
        </PortalContext.Provider>
    );
}

function NotFoundView() {
    return (
        <main className="flex min-h-[100svh] flex-col items-center justify-center bg-void px-6 text-center">
            <p className="font-mono text-xs tracking-[0.22em] text-signal uppercase">
                404 · Route Not Found
            </p>
            <h1 className="mt-4 font-display text-5xl font-semibold tracking-[0.04em] text-ink sm:text-7xl">
                {site.notFound.title}
            </h1>
            <p className="mt-4 max-w-md text-sm text-ink-2">{site.notFound.text}</p>
            <Link
                to="/"
                className="mt-8 border border-white/20 bg-ink px-5 py-2.5 font-mono text-xs font-medium tracking-wider text-void uppercase transition-colors hover:bg-signal"
            >
                Home
            </Link>
        </main>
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
