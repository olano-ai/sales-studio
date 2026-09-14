import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = {
    title: "Olano Sales Studio",
    description: "Prepare your meetings, practise your pitch, and keep the conversation moving.",
    icons: {
        icon: "/favicon.svg",
        shortcut: "/favicon.svg",
    },
};
export default function RootLayout({ children, }: Readonly<{
    children: React.ReactNode;
}>) {
    return (<html lang="en">
      <body className="antialiased">{children}</body>
    </html>);
}
