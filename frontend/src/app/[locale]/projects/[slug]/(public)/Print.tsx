import { Link } from "@/i18n/navigation";
import { handwritingFontThin } from "@/lib/fonts";
import { DISPLAY } from "../pageStyle";

const TAPE = ["#F2A65A", "#7FB685", "#5B8DB8"];
const TILT = ["-rotate-2", "rotate-[1.5deg]", "-rotate-1"];
export const Tape = ({ at }: { at: number }) => <span aria-hidden className="absolute left-1/2 top-0 z-10 h-5 w-16 max-w-[60%] -translate-x-1/2 -translate-y-1/2 -rotate-3 opacity-90" style={{ background: TAPE[at % 3] }} />;
const Hand = ({ className, children }: { className: string; children: React.ReactNode }) => <span className={`${handwritingFontThin.className} ${className}`}>{children}</span>;

/** Someone in the team as a photo taped to the page (#1073). Without a picture, their first letter. */
function Print({ person, at }: { person: { id: string; name: string; image: string | null; showProfile: boolean }; at: number }) {
  const first = person.name.split(" ")[0];
  const inner = (
    <>
      <Tape at={at} />
      {person.image ? <img src={person.image} alt="" className="aspect-square w-full object-cover object-[50%_25%]" /> : <span aria-hidden className={`${DISPLAY} grid aspect-square w-full place-items-center bg-[var(--c)] text-[44px] font-bold uppercase text-white`}>{first[0]}</span>}
      <Hand className="block truncate py-1.5 text-center text-[19px] leading-tight text-dark-slate @min-[420px]:text-[22px]">{first}</Hand>
    </>
  );
  const look = `relative block rounded-[3px] bg-white p-1.5 pb-0 shadow-[0_8px_26px_rgba(27,31,29,.26)] @min-[420px]:p-2 @min-[420px]:pb-0 ${TILT[at % 3]}`;
  return person.showProfile ? <Link href={`/members/${person.id}`} aria-label={person.name} className={look}>{inner}</Link> : <div className={look}>{inner}</div>;
}
Print.Hand = Hand;
export default Print;
