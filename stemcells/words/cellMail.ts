// What a message between Cells is called, on the web and the phone: "Mail from Otter:". The
// sender's mark and name already say whose it is.

export const MAIL = "Mail";

/** "Otter here." and the like: the card names the sender already. */
const SELF_INTRODUCTION = /^(?!from\s)(?:this is\s+)?[\p{L}\p{N}_-]+\s+here\s*[.:,—–-]\s*/iu;

/** 'From Otter, the Cell "Migrations".': the same, the way a Cell's model tends to sign. */
const SIGNED_INTRODUCTION =
  /^from\s+[\p{L}\p{N}_-]+,\s+the Cell\s+["“][^"”\n]*["”]\s*[.:,—–-]\s*/iu;

/**
 * "Otter: Took 0044." or "From Otter (the migrations Cell), took 0044." when the sender is Otter:
 * only its own name, so "Note:" stays.
 */
const nameLead = (sender: string) =>
  new RegExp(
    `^(?:from\\s+)?${sender.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?:\\s*\\([^)\\n]*\\))?\\s*[:—–,-]\\s*`,
    "iu",
  );

const capital = (words: string) => words.charAt(0).toUpperCase() + words.slice(1);

/** A message's words, without the greeting that names its sender. */
export const bodyOf = (text: string, sender?: string): string => {
  const words = text.trim().replace(SELF_INTRODUCTION, "").replace(SIGNED_INTRODUCTION, "");
  if (sender === undefined || sender.length === 0) return words;
  const rest = words.replace(nameLead(sender), "");
  return rest === words ? words : capital(rest);
};
