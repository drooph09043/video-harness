import React, { createContext, useContext } from "react";
import { defaultBrand, type BrandTokens } from "../../../brands/default/tokens";

const BrandContext = createContext<BrandTokens>(defaultBrand);

export const BrandProvider: React.FC<{
  brand: BrandTokens;
  children: React.ReactNode;
}> = ({ brand, children }) => (
  <BrandContext.Provider value={brand}>{children}</BrandContext.Provider>
);

/** Active brand kit. Every component reads colors/fonts/spacing/logo through this — never hardcode them. */
export const useBrand = (): BrandTokens => useContext(BrandContext);
