import FooterScene from "./FooterScene";

// No line above it (Niklas, 2026-12-23): the page runs straight into the footer, in the same colour.
// The shadow carries the grass on down through the room the body leaves for the
// personal bar and the coach on a phone.
export default function SiteFooter({ children }: { children: React.ReactNode }) {
  return <footer data-site-footer className="shrink-0 bg-[#FCFCFB] shadow-[0_12rem_0_#78B221]">{children}<FooterScene /></footer>;
}
