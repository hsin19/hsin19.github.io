import { createContext, useContext } from "react";

const OpenPortal = createContext(() => {});

export const OpenPortalProvider = OpenPortal.Provider;
export const useOpenPortal = () => useContext(OpenPortal);
