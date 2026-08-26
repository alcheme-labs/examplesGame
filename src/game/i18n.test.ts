import { afterEach, describe, expect, it, vi } from "vitest";

import {
  detectLocale,
  localizeAttackName,
  localizeDraftOffer,
  localizeModuleDefinition,
  localizeObjectivePrompt,
  localizeStage,
  resolveLocale
} from "./i18n";
import { CAMPAIGN_STAGES } from "./model/campaign";
import { MODULE_DEFINITIONS } from "./model/content";
import type { DraftOffer } from "./model/types";

const hasCjk = (value: string) => /[\u3400-\u9fff]/.test(value);

describe("i18n", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("respects browser language priority instead of any Chinese fallback", () => {
    expect(resolveLocale(["zh-CN", "en-US"])).toBe("zh");
    expect(resolveLocale(["en-US"])).toBe("en");
    expect(resolveLocale(["en-US", "zh-CN"])).toBe("en");
  });

  it("uses the canonical settings locale and ignores the legacy auto-detected key", () => {
    stubBrowser({
      languages: ["en-US", "zh-CN"],
      storage: {
        "last-ignition.locale": "zh"
      }
    });
    expect(detectLocale()).toBe("en");

    stubBrowser({
      languages: ["en-US", "zh-CN"],
      storage: {
        "last-ignition.settings": JSON.stringify({ locale: "zh" })
      }
    });
    expect(detectLocale()).toBe("zh");
  });

  it("lets an explicit URL locale override stored settings", () => {
    stubBrowser({
      search: "?lang=en",
      languages: ["zh-CN", "en-US"],
      storage: {
        "last-ignition.settings": JSON.stringify({ locale: "zh" })
      }
    });
    expect(detectLocale()).toBe("en");
  });

  it("localizes campaign stage display text without touching stage identity", () => {
    const stage = CAMPAIGN_STAGES[1]!;
    const english = localizeStage(stage, "en");
    const chinese = localizeStage(stage, "zh");

    expect(english.id).toBe("stabilize-gates");
    expect(english.label).toBe("1-2 Transfer Gate Array");
    expect(hasCjk(english.objectiveLabel)).toBe(false);
    expect(chinese.label).toContain("输电门阵");
    expect(chinese.summaryTitle).toContain("输电门阵");
  });

  it("localizes upgrade, directive, and fallback draft cards", () => {
    const moduleOffer: DraftOffer = {
      id: "shatter-pulse",
      kind: "module",
      label: "Shatter Pulse",
      description: "Heavy pulse shell that detonates into a hot scrap burst.",
      rarity: "rare"
    };
    const directiveOffer: DraftOffer = {
      id: "conductor-oath",
      kind: "directive",
      label: "Conductor Oath",
      description: "Electric weapons arc farther.",
      rarity: "Archive Directive"
    };
    const fallbackOffer: DraftOffer = {
      id: "coolant-flush",
      kind: "fallback",
      label: "Coolant Flush",
      description: "Drop heat."
    };

    expect(localizeDraftOffer(moduleOffer, "zh").label).toBe("裂解脉冲");
    expect(localizeDraftOffer(directiveOffer, "zh")).toMatchObject({ rarity: "档案指令" });
    expect(localizeDraftOffer(fallbackOffer, "zh").description).toContain("降低热量");
  });

  it("localizes module definitions, guidance prompts, and attack names", () => {
    const arcBattery = MODULE_DEFINITIONS.find((module) => module.id === "arc-battery")!;

    expect(localizeModuleDefinition(arcBattery, "zh").name).toBe("电弧电容");
    expect(localizeObjectivePrompt("RIGHT gate is dropping. Step inside to recharge it.", "zh")).toContain("右侧门阵");
    expect(localizeAttackName("Axis Salvo", "zh")).toBe("轴线齐射");
  });

  it("detects locale from the browser environment when available", () => {
    expect(detectLocale()).toMatch(/^(en|zh)$/);
  });
});

function stubBrowser(input: {
  search?: string;
  languages: string[];
  storage?: Record<string, string>;
}) {
  const storage = input.storage ?? {};
  vi.stubGlobal("window", {
    location: { search: input.search ?? "" },
    localStorage: {
      getItem: (key: string) => storage[key] ?? null
    }
  });
  vi.stubGlobal("navigator", {
    languages: input.languages,
    language: input.languages[0] ?? ""
  });
}
