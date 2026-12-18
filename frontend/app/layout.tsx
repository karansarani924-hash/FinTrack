import "./style.css";
export const metadata = {
  title: "FinTrack • Personal finance",
  description: "Your financial overview in one place.",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
