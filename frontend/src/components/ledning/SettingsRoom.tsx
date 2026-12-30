import type { ComponentProps } from "react";
import { getTranslations } from "next-intl/server";
import type { Project } from "@prisma/client";
import AiModeSettings from "@/app/[locale]/projects/[slug]/(workspace)/edit/AiModeSettings";
import FounderVetoSection from "@/app/[locale]/projects/[slug]/(workspace)/edit/FounderVetoSection";
import ModelSection from "@/app/[locale]/projects/[slug]/(workspace)/edit/ModelSection";
import PublishSection from "@/app/[locale]/projects/[slug]/(workspace)/edit/PublishSection";
import type { TranslationDraft } from "@/app/[locale]/projects/[slug]/(workspace)/edit/translation-actions";
import TranslationSuggestPanel from "@/app/[locale]/projects/[slug]/(workspace)/edit/TranslationSuggestPanel";
import { ROOM, RoomTop } from "@/components/ekonomi/parts";
import { toDisplayPhase, type ProjectPhaseValue } from "@/lib/projectPhase";
import OneThing, { type Thing } from "./OneThing";
import { AboutPart, EndPart, GithubPart, InvoicePart, PhasePart, PicturesPart, SkillsPart, TextPart, type Github } from "./projectParts";

type Props = {
  project: Project & { neededSkills: { skillId: string }[]; ownershipInterests: { id: string; message: string | null; user: { id: string; name: string | null } }[] };
  skills: { id: string; name: string }[];
  orgs: { id: string; name: string }[];
  /** Only from the Swedish page: the translation goes from there. */
  english: { existing: TranslationDraft | null } | null;
  github: Github;
  blockers: ComponentProps<typeof PublishSection>["blockers"];
  missing: ComponentProps<typeof PublishSection>["missing"];
  startedCount: number;
  /** undefined: there is nothing to apply for. */
  invoice?: { status: string; decisionNote: string | null } | null;
  veto: Omit<ComponentProps<typeof FounderVetoSection>, "slug">;
  help: Omit<ComponentProps<typeof AiModeSettings>, "slug"> | null;
  founder: boolean;
};

// Inställningar, the project itself, in one place (#1073): one thing at a
// time in the middle and nothing to the right. The page has checked the lead.
export default async function SettingsRoom({ project: p, skills, orgs, english, github, blockers, missing, startedCount, invoice, veto, help, founder }: Props) {
  const [t, tPhase, tVeto] = await Promise.all([getTranslations("OnePlace.settings"), getTranslations("ProjectPhase"), getTranslations("FounderVeto")]);
  const slug = p.slug, needs = p.neededSkills.map((s) => s.skillId);
  const invoiceState = !p.publishedAt ? "draft" : invoice?.status === "pending" || invoice?.status === "rejected" ? invoice.status : "none";
  const things: (Thing | false)[] = [
    { id: "text", also: ["vision"], title: t("text"), now: p.title, body: <TextPart slug={slug} initial={{ title: p.title, slogan: p.slogan, summary: p.summary, description: p.description, vision: p.vision }} /> },
    { id: "bild", title: t("pictures"), now: t("picturesNow", { count: [p.imageUrl, p.coverImageUrl, p.logoUrl].filter(Boolean).length }), body: <PicturesPart slug={slug} imageUrl={p.imageUrl} coverImageUrl={p.coverImageUrl} logoUrl={p.logoUrl} /> },
    { id: "mal", title: t("about"), now: [p.category, t("goalsCount", { count: p.sdgGoals.length })].filter(Boolean).join(" · "), body: <AboutPart slug={slug} projectId={p.id} story={p.description ?? ""} orgs={orgs} orgId={p.orgId} category={p.category} tags={p.tags} goals={p.sdgGoals} /> },
    { id: "behov", title: t("skills"), now: t("skillsCount", { count: needs.length }), body: <SkillsPart slug={slug} skills={skills} current={needs} /> },
    !!english && { id: "engelska", title: t("english"), now: t(english.existing ? "englishHas" : "englishNone"), body: <div className="max-w-[720px]"><TranslationSuggestPanel projectId={p.id} existing={english.existing} /></div> },
    {
      id: "synligt", title: t("visible"), now: t(p.publishedAt ? "visibleAll" : "visibleTeam"),
      body: <div className="max-w-[720px] flex flex-col gap-6"><PublishSection slug={slug} publishedAt={p.publishedAt?.toISOString() ?? null} blockers={blockers} missing={missing} />{p.publishedAt && !p.hiddenAt && <ModelSection slug={slug} allowed={!!p.modelAllowedAt} startedCount={startedCount} />}</div>,
    },
    { id: "fas", title: t("phase"), now: tPhase(toDisplayPhase(p.phase as ProjectPhaseValue)), body: <PhasePart slug={slug} phase={p.phase as ProjectPhaseValue} /> },
    { id: "veto", title: t("veto"), now: tVeto(`mode.${veto.mode}.label`), body: <div className="max-w-[720px]"><FounderVetoSection slug={slug} {...veto} /></div> },
    !!help && { id: "hjalp", title: t("help"), now: t("helpLeft", { left: help.credits.left }), body: <div className="max-w-[820px]"><AiModeSettings slug={slug} {...help} /></div> },
    invoice !== undefined && { id: "fakturor", title: t("invoice"), now: t(`invoiceNow.${invoiceState}`), body: <InvoicePart slug={slug} state={invoiceState} note={invoice?.decisionNote ?? null} /> },
    { id: "github", title: t("github"), now: t(github ? "githubOn" : "githubOff"), body: <GithubPart key={github?.projectInput ?? ""} slug={slug} github={github} /> },
    { id: "avsluta", title: t("end"), now: t(`endNow.${p.abandonedAt ? "seeking" : "none"}`), body: <EndPart slug={slug} seeking={!!p.abandonedAt} interests={p.ownershipInterests.map((i) => ({ id: i.id, userId: i.user.id, name: i.user.name, message: i.message }))} founder={founder} /> },
  ];
  return (
    <div data-setting-room className={ROOM}>
      <RoomTop title={t("title")} lead={t("lead")} />
      <OneThing things={things.filter((x): x is Thing => !!x)} />
    </div>
  );
}
