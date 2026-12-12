import {
    createContext,
    useContext,
} from "react";

export interface PortalContextValue {
    openPortal: () => void;
    closePortal: () => void;
    isOpen: boolean;
}

export const PortalContext = createContext<PortalContextValue>({
    openPortal: () => {},
    closePortal: () => {},
    isOpen: false,
});

export function usePortal(): PortalContextValue {
    return useContext(PortalContext);
}
