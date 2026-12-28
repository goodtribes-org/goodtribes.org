import AgentFace from "@/components/ai/AgentFace";

export const GREEN = "inline-flex min-h-12 items-center justify-center rounded-full bg-[#115C43] px-6 text-[16px] font-semibold text-white hover:bg-[#0c4733] disabled:opacity-50";
export const LINE = "inline-flex min-h-12 items-center justify-center rounded-full border-2 border-[#115C43] bg-white px-5 text-[16px] font-semibold text-[#115C43] hover:bg-[#EAF5EF]";
export const LINK = "inline-flex min-h-11 items-center gap-2 text-left text-[15px] font-semibold text-[#115C43] underline underline-offset-4";
export const QUIET = "text-[#4B5F57]";

export function Bubble({ plain, children }: { plain?: boolean; children: React.ReactNode }) {
  return <div className="flex items-end gap-2.5">{plain ? <span className="w-10 shrink-0" /> : <AgentFace role="coach" size={40} />}<p className="m-0 rounded-[22px] rounded-bl-md bg-[#D3E6F5] px-4 py-3 text-[17px] leading-7">{children}</p></div>;
}
