import { createHash } from "node:crypto";
import { readFileSync, statSync } from "node:fs";
import { exactKeys } from "./ai-explanation-contract.js";

const UUID = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/;
const ENTRY_FIELDS = ["vocabulary_id", "meaning_id", "sha256"];

export function readApprovedAiSenses(file) {
  if (typeof file !== "string" || !file.trim()) return null;
  try {
    const stat = statSync(file);
    if (!stat.isFile() || stat.size > 1024 * 1024) return null;
    const bytes = readFileSync(file);
    if (bytes.length > 1024 * 1024) return null;
    const manifest = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
    if (!exactKeys(manifest, ["version", "senses"]) || manifest.version !== 1
      || !Array.isArray(manifest.senses) || !manifest.senses.length) return null;
    const byMeaning = new Map();
    for (const entry of manifest.senses) {
      if (!exactKeys(entry, ENTRY_FIELDS) || !UUID.test(entry.vocabulary_id)
        || !UUID.test(entry.meaning_id) || !/^[\da-f]{64}$/i.test(entry.sha256)
        || byMeaning.has(entry.meaning_id)) return null;
      byMeaning.set(entry.meaning_id, entry);
    }
    return {
      meaningIds: [...byMeaning.keys()],
      permits(vocabularyId, meaningId, { word, part_of_speech, meaning_vi, cefr_level }) {
        const entry = byMeaning.get(meaningId);
        if (!entry || entry.vocabulary_id !== vocabularyId) return false;
        const hash = createHash("sha256").update(JSON.stringify([word, part_of_speech, meaning_vi, cefr_level])).digest("hex");
        return hash === entry.sha256.toLowerCase();
      },
    };
  } catch {
    return null;
  }
}
