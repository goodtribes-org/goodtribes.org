import { cache } from "react";
import { unstable_cache, revalidateTag } from "next/cache";
import type { FeatureFlagState } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { isSiteAdmin } from "@/lib/authz";

// Every flag the app knows about. Adding a flag is a code change (so it's
// reviewed and has a description); turning it on is a data change done from
// /site-admin/feature-flags. A flag with no FeatureFlag row is OFF.
export const FEATURE_FLAGS = {
  "ai-project-start": {
    label: "AI-guidad projektstart",
    description:
      "Vägval (AI gör / AI hjälper / manuellt) och Drömsamtalet när ett nytt projekt skapas, i stället för att gå direkt till Snabbstart.",
    // The AI parts stay hidden until ANTHROPIC_API_KEY is configured (see
    // lib/aiProjectStart.ts); the admin page warns about it.
    requiresAi: true,
  },
  "funding-calls-ai": {
    label: "AI-förslag för utlysningar",
    description:
      "Knappen \"Föreslå med AI\" på /site-admin/funding-calls: AI läser utlysningens texter och föreslår sammanfattning, vem som får söka, belopp och krav, med ett citat som källa per fält. Utan flaggan fyller administratören i fälten själv.",
    requiresAi: true,
  },
  // Beslut 10 (#681): lib/fundingCalls/autoPublish.ts, run by the outbox sweep.
  "funding-calls-autopublish": {
    label: "Utlysningar publiceras automatiskt",
    description:
      "Importerade utkast som aldrig publicerats fylls i av AI (samma regler som \"Föreslå med AI\": citat ur källan, bara tomma fält) och publiceras av Stiftelsen GoodTribes när de har sammanfattning, länk och deadline. Annars ligger de kvar som utkast för en admin. Högst 5 per svep var femte minut, betalas av GoodTribes egen pott. Nödbromsen stoppar det också. Den som slår på flaggan blir ansvarig: får en notis för varje utlysning som publiceras och kan avpublicera den. Utan ansvarig människa publiceras ingenting (P1-3).",
    requiresAi: true,
  },
  coach: {
    label: "Coachen",
    description:
      "En personlig coach först i samtalspanelen (💬). Den ser alla ens projekt, tar initiativ, minns löften och gör steget mindre. Var och en ställer in hur hårt den pushar eller stänger av den. Betalas av projektet på sidan man står på (är man medlem), i drömfasen av introduktionspotten. Annars betalar introduktionspotten, med en gräns per person och dag (AI_COACH_DAILY_CREDITS, standard 20 krediter).",
    requiresAi: true,
  },
  // A brake, not a feature: on stops, off (the default) runs. lib/aiJobs.ts
  // reads it straight from the table (isBackgroundPaused).
  "ai-background-stop": {
    label: "Nödbroms för bakgrunds-AI",
    description:
      "På: inga nya fyllningar eller agentjobb startar, och de som pågår stannar före nästa anrop. Det personer själva trycker på, och coachen, fungerar som vanligt. Av (standard): allt körs.",
    requiresAi: true,
  },
  // A stop like the brake (#736): on = no call goes to Azure, all go to Claude.
  // lib/aiAzure.ts reads it straight from the table (isAzureStopped). The cost
  // watch switches it on by itself when Azure costs more than we logged.
  "ai-azure-stop": {
    label: "Stoppa Azure",
    description:
      "På: inga AI-anrop går till Azure, allt går till Claude som innan Azure fanns. Slås på automatiskt av kostnadsvakten när Azure visar kostnad vi inte loggat eller prognosen går över taket. Av (standard): de uppgifter som står i AZURE_AI_TASKS får gå till Azure.",
    requiresAi: true,
  },
  // Read straight from the table by lib/aiBatch.ts (isAiBatchOn), like the brake.
  "ai-batch": {
    label: "Batch-kö för bakgrunds-AI",
    description:
      "På: AI-arbete som ingen väntar på (agenternas sammanfattningar och kortförslag) skickas som en batch till halva priset. Svaret kommer oftast inom en timme, högst ett dygn. Kräver Anthropics API (inte Vertex). Av (standard): allt körs direkt som i dag.",
    requiresAi: true,
  },
  // #840: the three-column workspace and the phase line. Read in the
  // workspace layout ((workspace)/layout.tsx); off = the workspace as before.
  "ai-hjalp": {
    label: "AI-hjälp på ett kort",
    description:
      "Teamet kan be om AI-hjälp på ett kort, och en medlem låter sin egen AI göra ett utkast som en annan persons AI kontrollerar. Medlemmen skickar det och den som frågade bestämmer. Kostar inga krediter. Än så länge kan bara projektets egna medlemmar hjälpa till. Av (standard): inget syns.",
  },
  "arbetsyta-tre-kolumner": {
    label: "Arbetsyta i tre kolumner",
    description:
      "Projektets arbetsyta med menyn till vänster, arbetet i mitten och det som stödjer arbetet till höger (till exempel hela Social Lean Canvas bredvid Drömfasens steg). Faslinjen överst visar faserna som symboler, och bara den fas man är i visar sina steg. Av (standard): arbetsytan som förut.",
  },
  "projektet-pa-en-plats": {
    label: "Projektet på en plats",
    description:
      "Projektets sida och arbetsytan är ett: samma meny till vänster för alla (Uppgifter, Resan, Samtal, Dokument, Beslut, Ekonomi, Teamet), arbetet i mitten och det som hjälper till höger. Alla ser samma rum, och rollen avgör vad man får göra. Nya beslut, kommentarer och förslag kan läsas av alla från dagen i lib/openWorkRules.ts. Av (standard): projektsidan och arbetsytan var för sig, som förut.",
  },
} as const satisfies Record<string, { label: string; description: string; requiresAi?: boolean }>;

export type FeatureFlagKey = keyof typeof FEATURE_FLAGS;

export function isKnownFeatureFlag(key: string): key is FeatureFlagKey {
  return Object.prototype.hasOwnProperty.call(FEATURE_FLAGS, key);
}

export const FEATURE_FLAGS_TAG = "feature-flags";

// Pure evaluation, split out so it can be unit tested without a database.
export function evaluateFeatureFlag(state: FeatureFlagState, userIsSiteAdmin: boolean): boolean {
  if (state === "ON") return true;
  if (state === "ADMINS_ONLY") return userIsSiteAdmin;
  return false;
}

// All flag states in one cached query — flags are read on hot paths (page
// renders), change rarely, and are invalidated explicitly by setFeatureFlag.
// The 30s revalidate is only a safety net for multiple pods, where a tag
// invalidation on one pod doesn't reach the others' in-memory cache.
// Read once per request: right after a change the first read still gives the
// old state while it is fetched anew, and a page that reads twice would be
// half old and half new.
export const getFeatureFlagStates = cache(unstable_cache(
  async (): Promise<Record<string, FeatureFlagState>> => {
    const rows = await prisma.featureFlag.findMany({ select: { key: true, state: true } });
    return Object.fromEntries(rows.map((r) => [r.key, r.state]));
  },
  ["feature-flag-states"],
  { revalidate: 30, tags: [FEATURE_FLAGS_TAG] },
));

export async function getFeatureFlagState(key: FeatureFlagKey): Promise<FeatureFlagState> {
  const states = await getFeatureFlagStates();
  return states[key] ?? "OFF";
}

// userId is optional: logged-out visitors only ever see flags that are ON.
// The site-admin lookup only happens for ADMINS_ONLY flags, so the common
// OFF/ON case costs a single cached read.
export async function isFeatureEnabled(key: FeatureFlagKey, userId?: string | null): Promise<boolean> {
  const state = await getFeatureFlagState(key);
  if (state !== "ADMINS_ONLY") return evaluateFeatureFlag(state, false);
  return evaluateFeatureFlag(state, userId ? await isSiteAdmin(userId) : false);
}

/** Ett projekt, en plats (#1073): the project's page and its workspace in one frame. */
export const isOnePlace = (userId?: string | null) => isFeatureEnabled("projektet-pa-en-plats", userId);

/** The work in three columns: in the older workspace (#840), or because the whole project is. */
export async function hasThreeColumns(userId?: string | null): Promise<boolean> {
  const [one, three] = await Promise.all([isOnePlace(userId), isFeatureEnabled("arbetsyta-tre-kolumner", userId)]);
  return one || three;
}

export async function setFeatureFlagState(key: FeatureFlagKey, state: FeatureFlagState, updatedById: string | null) {
  await prisma.featureFlag.upsert({
    where: { key },
    create: { key, state, updatedById },
    update: { state, updatedById },
  });
  revalidateTag(FEATURE_FLAGS_TAG, "max");
}
