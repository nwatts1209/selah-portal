import { describe, expect, it } from "vitest";
import { cleanItem, endPunctuation, formatNotes, itemKey, splitItems } from "./formatNotes";

describe("splitItems", () => {
  it("splits on line breaks", () => expect(splitItems("a\nb\r\nc")).toEqual(["a", "b", "c"]));
  it("splits on inline bullets", () => expect(splitItems("Unlimited talk • Unlimited text • 50gb hotspot")).toEqual(["Unlimited talk", "Unlimited text", "50gb hotspot"]));
  it("splits on semicolons", () => expect(splitItems("5G access; HD video; Wi-Fi calling")).toEqual(["5G access", "HD video", "Wi-Fi calling"]));
  it("splits on spaced dashes", () => expect(splitItems("Talk - Text - Data")).toEqual(["Talk", "Text", "Data"]));
  it("keeps hyphenated words together", () => expect(splitItems("Wi-Fi calling")).toEqual(["Wi-Fi calling"]));
  it("splits inline numbered items", () => expect(splitItems("1) Talk 2) Text 3) Data").map((s) => cleanItem(s))).toEqual(["Talk", "Text", "Data"]));
  it("splits on spaced middle dots", () => expect(splitItems("Talk · Text")).toEqual(["Talk", "Text"]));
  it("ignores blank lines", () => expect(splitItems("\n\n a \n\n")).toEqual([" a "]));
  it("handles null-ish input", () => expect(splitItems("")).toEqual([]));
});

describe("cleanItem", () => {
  it("strips leading bullets and numbering", () => {
    expect(cleanItem("• unlimited talk")).toBe("Unlimited talk");
    expect(cleanItem("- unlimited talk")).toBe("Unlimited talk");
    expect(cleanItem("* unlimited talk")).toBe("Unlimited talk");
    expect(cleanItem("1) unlimited talk")).toBe("Unlimited talk");
    expect(cleanItem("2. unlimited talk")).toBe("Unlimited talk");
    expect(cleanItem("a) unlimited talk")).toBe("Unlimited talk");
  });
  it("strips emoji and check marks", () => {
    expect(cleanItem("✅ Unlimited talk & text 📱")).toBe("Unlimited talk & text");
    expect(cleanItem("✓ 5G included")).toBe("5G included");
    expect(cleanItem("🔥🔥 Hot deal")).toBe("Hot deal");
  });
  it("strips web junk", () => {
    expect(cleanItem("Premium network access Learn more ›")).toBe("Premium network access");
    expect(cleanItem("Free Netflix Basic. See details")).toBe("Free Netflix Basic");
    expect(cleanItem("Learn more")).toBe("");
    expect(cleanItem("Shop now »")).toBe("");
    expect(cleanItem("Unlimited data* *Terms apply")).toBe("Unlimited data");
  });
  it("drops items with no letters or digits", () => {
    expect(cleanItem("---")).toBe("");
    expect(cleanItem("  •  ")).toBe("");
  });
  it("normalizes data units", () => {
    expect(cleanItem("50gb hotspot")).toBe("50 GB hotspot");
    expect(cleanItem("hotspot 15GB")).toBe("Hotspot 15 GB");
    expect(cleanItem("speeds up to 300mbps")).toBe("Speeds up to 300 Mbps");
    expect(cleanItem("1gbps fiber")).toBe("1 Gbps fiber");
    expect(cleanItem("5g nationwide")).toBe("5G nationwide");
    expect(cleanItem("4g lte backup")).toBe("4G LTE backup");
    expect(cleanItem("hd streaming")).toBe("HD streaming");
    expect(cleanItem("wifi calling")).toBe("Wi-Fi calling");
    expect(cleanItem("voip lines")).toBe("VoIP lines");
  });
  it("normalizes prices", () => {
    expect(cleanItem("$35 / line")).toBe("$35/line");
    expect(cleanItem("$ 35 per line")).toBe("$35 per line");
    expect(cleanItem("$30 / mo")).toBe("$30/mo");
    expect(cleanItem("35$ / Line")).toBe("$35/line");
    expect(cleanItem("$1,200 / yr")).toBe("$1,200/yr");
  });
  it("fixes spacing around punctuation", () => {
    expect(cleanItem("fast , reliable")).toBe("Fast, reliable");
    expect(cleanItem("fast,reliable")).toBe("Fast, reliable");
    expect(cleanItem("( no contract )")).toBe("(no contract)");
    expect(cleanItem("Price lock(3 years)")).toBe("Price lock (3 years)");
    expect(cleanItem("10:30 support window")).toBe("10:30 support window");
    expect(cleanItem("1,000 minutes")).toBe("1,000 minutes");
    expect(cleanItem("Wow!!!")).toBe("Wow!");
  });
  it("collapses doubled spaces", () => expect(cleanItem("unlimited    talk")).toBe("Unlimited talk"));
  it("capitalizes i", () => {
    expect(cleanItem("i like it")).toBe("I like it");
    expect(cleanItem("what i'm told")).toBe("What I'm told");
  });
  it("removes doubled words", () => {
    expect(cleanItem("the the plan")).toBe("The plan");
    expect(cleanItem("Unlimited Unlimited talk")).toBe("Unlimited talk");
    expect(cleanItem("no no no contract")).toBe("No contract");
  });
  it("capitalizes the first letter only", () => {
    expect(cleanItem("unlimited talk and text")).toBe("Unlimited talk and text");
    expect(cleanItem("$35/line")).toBe("$35/line");
    expect(cleanItem("iPhone 16 included")).toBe("iPhone 16 included");
  });
  it("removes footnote markers", () => expect(cleanItem("Unlimited data¹ (premium)²")).toBe("Unlimited data (premium)"));
});

describe("endPunctuation", () => {
  it("no period on short fragments", () => {
    expect(endPunctuation("Unlimited talk & text.")).toBe("Unlimited talk & text");
    expect(endPunctuation("50 GB hotspot")).toBe("50 GB hotspot");
    expect(endPunctuation("No contract;")).toBe("No contract;".replace(/[.\s]+$/, ""));
  });
  it("period on full sentences", () => {
    expect(endPunctuation("Price is locked for three years")).toBe("Price is locked for three years.");
    expect(endPunctuation("Each line includes a free phone upgrade every two years")).toBe("Each line includes a free phone upgrade every two years.");
    expect(endPunctuation("The plan renews automatically every month unless you cancel it")).toBe("The plan renews automatically every month unless you cancel it.");
  });
  it("keeps one period, not two", () => expect(endPunctuation("Price is locked for three years.")).toBe("Price is locked for three years."));
  it("keeps ! and ?", () => {
    expect(endPunctuation("Best value!")).toBe("Best value!");
    expect(endPunctuation("Need more lines?")).toBe("Need more lines?");
  });
  it("keeps abbreviations", () => expect(endPunctuation("Phones, tablets, hotspots, etc.")).toBe("Phones, tablets, hotspots, etc."));
});

describe("itemKey", () => {
  it("ignores case, spacing and punctuation", () => expect(itemKey("Unlimited Talk & Text.")).toBe(itemKey("unlimited talk text")));
});

describe("formatNotes", () => {
  it("formats a typical carrier web page paste", () => {
    const raw = `✅ Unlimited talk, text & data
• 50gb premium hotspot  Learn more ›
• 5g ultra wideband access
• price lock(3 years)*
*Terms apply
Shop now`;
    expect(formatNotes(raw)).toEqual(["Unlimited talk, text & data", "50 GB premium hotspot", "5G ultra wideband access", "Price lock (3 years)"]);
  });
  it("formats an inline list from an email", () => {
    expect(formatNotes("$35 / line; no contract; i get a free phone upgrade every 2 years with this plan"))
      .toEqual(["$35/line", "No contract", "I get a free phone upgrade every 2 years with this plan."]);
  });
  it("removes duplicate items regardless of case and punctuation", () => {
    expect(formatNotes("Unlimited talk\nunlimited talk.\nUNLIMITED TALK!\nHD video")).toEqual(["Unlimited talk", "HD video"]);
  });
  it("handles numbered lists", () => {
    expect(formatNotes("1) Unlimited data\n2) Mobile hotspot 15gb\n3) Wi-Fi calling")).toEqual(["Unlimited data", "Mobile hotspot 15 GB", "Wi-Fi calling"]);
  });
  it("handles a single long paragraph", () => {
    expect(formatNotes("The account includes 24/7 business support and a dedicated rep. Setup is free")).toEqual(["The account includes 24/7 business support and a dedicated rep. Setup is free."]);
  });
  it("returns [] for empty input", () => {
    expect(formatNotes("")).toEqual([]);
    expect(formatNotes(null)).toEqual([]);
    expect(formatNotes("   \n • \n Learn more ›")).toEqual([]);
  });
  it("is stable: formatting the result again changes nothing", () => {
    const once = formatNotes("• 50gb hotspot\n• the the price lock(3 yrs)\n• i like it a lot because it is cheap and fast");
    expect(formatNotes(once.join("\n"))).toEqual(once);
  });
  it("keeps tables of values readable", () => {
    expect(formatNotes("Monthly price: $30 / line\nActivation fee: $0")).toEqual(["Monthly price: $30/line", "Activation fee: $0"]);
  });
  it("handles tabs and non-breaking spaces from PDFs", () => {
    expect(formatNotes("Unlimited talk\tand text")).toEqual(["Unlimited talk and text"]);
  });
});
