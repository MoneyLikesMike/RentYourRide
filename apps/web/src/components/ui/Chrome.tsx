import {
  createContext,
  useCallback,
  useContext,
  useLayoutEffect,
  useState,
  type ReactNode,
} from 'react';

const OwnsContext = createContext(false);
const RegisterContext = createContext<() => () => void>(() => () => undefined);

/**
 * Redesigned pages render their own SiteFooter through PageShell. While one is mounted
 * the app-level legacy footer steps aside, so old and new pages can live side by side.
 */
export function ChromeProvider({ children }: { children: ReactNode }) {
  const [count, setCount] = useState(0);
  const register = useCallback(() => {
    setCount((c) => c + 1);
    return () => setCount((c) => c - 1);
  }, []);
  return (
    <RegisterContext.Provider value={register}>
      <OwnsContext.Provider value={count > 0}>{children}</OwnsContext.Provider>
    </RegisterContext.Provider>
  );
}

export function useOwnsChrome(): boolean {
  return useContext(OwnsContext);
}

/** Call from any page that renders PageShell (or its own header and footer). */
export function useRegisterOwnChrome(): void {
  const register = useContext(RegisterContext);
  useLayoutEffect(() => register(), [register]);
}
