import FooterScene from "./FooterScene";

// Same light grey line as the left menu's edge (#E2E2E0), on every page.
// The shadow carries the grass on down through the room the body leaves for the
// personal bar and the coach on a phone.
export default function SiteFooter({ children }: { children: React.ReactNode }) {
  return <footer data-site-footer className="shrink-0 border-t border-[#E2E2E0] bg-[#FBFBF9] shadow-[0_12rem_0_#78B221]">{children}<FooterScene /></footer>;
}
