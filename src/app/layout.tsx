import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "SeatSmart | Exam Seating & Invigilator Planner",
  description:
    "Automated campus exam seating chart solver, conflict-free invigilator roster, and student seat lookup."
};

export default function RootLayout({
  children
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
