import { site } from "@hsin19/content";
import { createRootRoute, createRoute, createRouter, Link, Outlet } from "@tanstack/react-router";
import { lazy, Suspense, useEffect, useState } from "react";
import SectionLabel from "./components/home/SectionLabel.tsx";
import { OpenPortalProvider } from "./components/portal-context.tsx";
import Portal from "./components/Portal.tsx";
import HomePage from "./pages/HomePage.tsx";
import NightWorld from "./stage/NightWorld.tsx";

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
        <main className="relative flex min-h-[100svh] flex-col items-center justify-center bg-void px-6 text-center">
            <NightWorld className="h-full" lit />
            <div className="relative flex flex-col items-center">
                <SectionLabel>404 · Route Not Found</SectionLabel>
                <h1 className="hero-text-shadow mt-4 font-display text-5xl font-semibold tracking-[0.03em] text-white sm:text-7xl">
                    {site.notFound.title}
                </h1>
                <p className="mt-4 max-w-md text-white/80">{site.notFound.text}</p>
                <Link
                    to="/"
                    className="world-glass-soft mt-8 rounded-full border border-white/30 px-6 py-2.5 font-mono text-xs tracking-[0.16em] text-white uppercase transition-colors hover:border-aether/75"
                >
                    Home
                </Link>
            </div>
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
