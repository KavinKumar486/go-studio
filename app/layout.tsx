import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "GoStudio · Creative Agent",
  description: "A creative agent that plans first and shows an estimated cost before you proceed.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
