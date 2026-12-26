import "./globals.css";
export const metadata = { title: "EduAssess AI" };
export default function Layout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}
