import type { Metadata } from "next";
import "./globals.css";
import CareerCompanion from "./ui/CareerCompanion";

export const metadata: Metadata = {
  title: "FuturePath AI — Career Intelligence",
  description: "Your personal career intelligence workspace.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>
        {children}
        <CareerCompanion />
      </body>
    </html>
  );
}
