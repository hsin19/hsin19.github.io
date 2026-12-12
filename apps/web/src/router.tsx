import {
    createRootRoute,
    createRoute,
    createRouter,
    Link,
    Outlet,
} from "@tanstack/react-router";
import {
    lazy,
    Suspense,
    useEffect,
    useState,
} from "react";
import CommandPortal from "./components/CommandPortal.tsx";
import { PortalContext } from "./components/portal-context.tsx";
import HomePage from "./pages/HomePage.tsx";

const LazyDashboardPage = lazy(() => import("./pages/DashboardPage.tsx"));

function DashboardRouteView() {
    return (
        <Suspense fallback={<div className="min-h-[100svh] bg-void" />}>
            <LazyDashboardPage />
        </Suspense>
    );
}

function RootLayout() {
    const [isOpen, setIsOpen] = useState(false);

    useEffect(() => {
        const onKeyDown = (event: KeyboardEvent) => {
            if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
                event.preventDefault();
                setIsOpen(prev => !prev);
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
            <CommandPortal open={isOpen} onClose={() => setIsOpen(false)} />
        </PortalContext.Provider>
    );
}

function NotFoundView() {
    return (
        <main className="flex min-h-[100svh] flex-col items-center justify-center bg-void px-6 text-center">
            <p className="font-mono text-xs tracking-[0.22em] text-signal uppercase">404 · Route Not Found</p>
            <h1 className="mt-4 font-display text-5xl font-bold tracking-tight text-ink sm:text-7xl">Off the map.</h1>
            <p className="mt-4 max-w-md text-sm text-ink-2">
                That path does not exist here. Head back to the public showcase or jump straight into the dashboard.
            </p>
            <div className="mt-8 flex items-center gap-3">
                <Link
                    to="/"
                    className="border border-white/20 bg-ink px-5 py-2.5 font-mono text-xs font-medium tracking-wider text-void uppercase transition-colors hover:bg-signal"
                >
                    Home
                </Link>
                <Link
                    to="/dashboard"
                    className="border border-white/15 px-5 py-2.5 font-mono text-xs tracking-wider text-ink uppercase transition-colors hover:border-white/35"
                >
                    Dashboard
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

const dashboardRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: "/dashboard",
    component: DashboardRouteView,
});

const routeTree = rootRoute.addChildren([indexRoute, dashboardRoute]);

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
