import { newHomeDisplayFont } from "@/components/ny-startsida/fonts";

// The top of Upptäck and Förverkliga (Niklas 2027-01-02, #1119): the same
// height on every page, so what lies under it stays put from page to page.
// `group`: the picture is wide, with all four hikers; otherwise one of them.
export default function Top({ title, intro, bg, tint, image, group = false }: { title: string; intro: string; bg: string; tint: string; image: string; group?: boolean }) {
  return (
    <header className={`flex flex-col overflow-hidden rounded-[24px] text-white lg:min-h-[290px] lg:flex-row ${bg}`}>
      <div className="flex min-w-0 flex-1 flex-col justify-center p-5 pb-2 sm:p-8 lg:p-10">
        <h1 className={`${newHomeDisplayFont.className} text-balance text-[30px] font-extrabold leading-[1.03] tracking-tight sm:text-[54px]`}>{title}</h1>
        <p className="mt-2 max-w-[46ch] text-base leading-relaxed sm:mt-3 sm:text-lg">{intro}</p>
      </div>
      <div aria-hidden className={`relative flex h-[104px] shrink-0 justify-center overflow-hidden sm:h-[190px] lg:h-auto lg:w-[470px] xl:w-[560px] ${group ? "items-center" : "items-end"}`}>
        <span className="absolute left-1/2 top-0 aspect-square w-[130%] -translate-x-1/2 rounded-full lg:-top-[22%] lg:left-0 lg:w-[112%] lg:translate-x-0" style={{ background: tint }} />
        <img src={image} alt="" className={`relative w-auto select-none lg:ml-8 ${group ? "h-[92px] pt-1.5 sm:h-[178px] lg:h-auto lg:w-[400px] lg:pt-0 xl:w-[470px]" : "h-[98px] sm:h-[178px] lg:h-[262px]"}`} />
      </div>
    </header>
  );
}
