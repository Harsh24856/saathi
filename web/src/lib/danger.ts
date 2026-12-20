// Port of the danger router in api/saathi/answer.py. Keep the two lists in step.
export type Lang = "pa" | "hi" | "en";

// Matched at the start of a word on NFC text with nukta removed. A trailing space means whole word:
// "दौरा " (fit) must not match "दौरान" (during). Over-matching is the safe failure: it only sends a worker to refer.
const DANGER = [
  // English
  "bleeding", "convulsion", "fits", "seizure", "unconscious", "blurred vision", "severe headache",
  "high bp", "high blood pressure", "high fever", "baby not moving", "not moving", "water broke",
  "leaking water", "breathless", "difficulty breathing",
  // Hindi
  "खून बह", "खून आ रहा", "खून आने", "खून आया", "खून गिर", "रक्तस्राव", "ब्लीडिंग", "दौरे", "दौरा ", "दौरा पड़", "झटके", "बेहोश", "धुंधला",
  "तेज सिरदर्द", "तेज सिर दर्द", "हाई बीपी", "बीपी ज्यादा", "बीपी बहुत", "बीपी हाई", "बीपी बढ", "तेज बुखार", "हिल नहीं",
  "पानी की थैली", "सांस फूल", "सांस लेने में",
  // Punjabi
  "ਖੂਨ ਪੈ", "ਖੂਨ ਵਗ", "ਖੂਨ ਆ ਰਿਹਾ", "ਖੂਨ ਆਉਣ", "ਖੂਨ ਆਇਆ", "ਬਲੀਡਿੰਗ", "ਦੌਰੇ", "ਦੌਰਾ ", "ਦੌਰਾ ਪੈ", "ਝਟਕੇ", "ਬੇਹੋਸ਼", "ਧੁੰਦਲਾ", "ਤੇਜ ਸਿਰਦਰਦ",
  "ਤੇਜ ਸਿਰ ਦਰਦ", "ਹਾਈ ਬੀਪੀ", "ਬੀਪੀ ਵੱਧ", "ਬੀਪੀ ਬਹੁਤ", "ਬੀਪੀ ਹਾਈ", "ਤੇਜ ਬੁਖਾਰ", "ਹਿੱਲ ਨਹੀਂ", "ਪਾਣੀ ਦੀ ਥੈਲੀ", "ਸਾਹ ਫੁੱਲ", "ਸਾਹ ਲੈਣ ਵਿੱਚ",
];

const norm = (s: string) => s.normalize("NFC").replace(/[\u093c\u0a3c]/g, "").toLowerCase();
const KEYS = DANGER.map((k) => " " + norm(k));

export function langOf(q: string): Lang {
  if (/[\u0a00-\u0a7f]/.test(q)) return "pa";
  if (/[\u0900-\u097f]/.test(q)) return "hi";
  return "en";
}

export function isDanger(q: string): boolean {
  // Python's \w also covers Indic combining marks; keep letters, marks and digits of any script.
  const words = " " + norm(q).replace(/[^\p{L}\p{M}\p{N}_]+/gu, " ") + " ";
  return KEYS.some((k) => words.includes(k));
}
