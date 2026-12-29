import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = {
 title: "L&D Exchange — Learn together. Grow together.",
 description: "A peer-to-peer community for learning and development professionals.",
 icons: {icon:"/favicon.svg"},
};
export default function RootLayout({children}: Readonly<{children:React.ReactNode}>) {
 return <html lang="en"><body>{children}</body></html>;
}
