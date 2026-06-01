import { createContext, useContext, useMemo, type ReactNode } from "react";
import {
  createInterfaceFormatter,
  type InterfaceFormatter,
  type InterfaceLocale
} from "@synapse/ui-system";

const InterfaceLocaleContext = createContext<InterfaceFormatter | null>(null);

export function InterfaceLocaleProvider({
  locale,
  children
}: {
  readonly locale: InterfaceLocale;
  readonly children: ReactNode;
}) {
  const formatter = useMemo(() => createInterfaceFormatter(locale), [locale]);

  return (
    <InterfaceLocaleContext.Provider value={formatter}>
      {children}
    </InterfaceLocaleContext.Provider>
  );
}

export function useInterfaceText(): InterfaceFormatter {
  const formatter = useContext(InterfaceLocaleContext);

  if (!formatter) {
    throw new Error("useInterfaceText must be used inside InterfaceLocaleProvider");
  }

  return formatter;
}
