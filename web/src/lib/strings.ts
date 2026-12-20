import type { Lang } from "./api";

// Plain words a health worker uses. Hindi and Punjabi first; English for supervisors and testing.
export const LANGS: { id: Lang; label: string; bcp47: string }[] = [
  { id: "pa", label: "ਪੰਜਾਬੀ", bcp47: "pa-IN" },
  { id: "hi", label: "हिन्दी", bcp47: "hi-IN" },
  { id: "en", label: "English", bcp47: "en-IN" },
];

const S = {
  tap: { pa: "ਬੋਲਣ ਲਈ ਦਬਾਓ", hi: "बोलने के लिए दबाएं", en: "Tap to ask" },
  listening: { pa: "ਸੁਣ ਰਹੀ ਹਾਂ… ਪੂਰਾ ਹੋਣ 'ਤੇ ਦਬਾਓ", hi: "सुन रही हूँ… पूरा होने पर दबाएं", en: "Listening. Tap when done" },
  thinking: { pa: "ਦਿਸ਼ਾ-ਨਿਰਦੇਸ਼ਾਂ ਵਿੱਚ ਲੱਭ ਰਹੀ ਹਾਂ", hi: "दिशानिर्देशों में ढूंढ रही हूँ", en: "Looking in the guidelines" },
  speaking: { pa: "ਜਵਾਬ ਸੁਣਾ ਰਹੀ ਹਾਂ", hi: "जवाब सुना रही हूँ", en: "Reading the answer" },
  typeInstead: { pa: "ਜਾਂ ਲਿਖ ਕੇ ਪੁੱਛੋ", hi: "या लिखकर पूछें", en: "Or type your question" },
  ask: { pa: "ਪੁੱਛੋ", hi: "पूछें", en: "Ask" },
  you: { pa: "ਤੁਹਾਡਾ ਸਵਾਲ", hi: "आपका सवाल", en: "Your question" },
  source: { pa: "ਸਰੋਤ", hi: "स्रोत", en: "Source" },
  page: { pa: "ਪੰਨਾ", hi: "पृष्ठ", en: "page" },
  openPage: { pa: "ਪੰਨਾ ਵੇਖੋ", hi: "पृष्ठ देखें", en: "See the page" },
  again: { pa: "ਦੁਬਾਰਾ ਸੁਣੋ", hi: "फिर से सुनें", en: "Play again" },
  referNow: { pa: "ਹੁਣੇ ਰੈਫ਼ਰ ਕਰੋ", hi: "अभी रेफर करें", en: "Refer now" },
  call108: { pa: "108 'ਤੇ ਕਾਲ ਕਰੋ", hi: "108 पर कॉल करें", en: "Call 108" },
  notCovered: { pa: "ਦਿਸ਼ਾ-ਨਿਰਦੇਸ਼ਾਂ ਵਿੱਚ ਨਹੀਂ", hi: "दिशानिर्देशों में नहीं", en: "Not in the guidelines" },
  offline: {
    pa: "ਇੰਟਰਨੈੱਟ ਨਹੀਂ ਹੈ। ਸਵਾਲ ਸੰਭਾਲ ਲਿਆ ਹੈ, ਨੈੱਟ ਆਉਣ 'ਤੇ ਪੁੱਛਿਆ ਜਾਵੇਗਾ।",
    hi: "इंटरनेट नहीं है। सवाल सहेज लिया है, नेट आने पर पूछा जाएगा।",
    en: "No internet. Your question is saved and will be asked when you are back online.",
  },
  offlineVoice: {
    pa: "ਬੋਲ ਕੇ ਪੁੱਛਣ ਲਈ ਇੰਟਰਨੈੱਟ ਚਾਹੀਦਾ ਹੈ। ਲਿਖ ਕੇ ਪੁੱਛੋ, ਸਵਾਲ ਸੰਭਾਲ ਲਿਆ ਜਾਵੇਗਾ।",
    hi: "बोलकर पूछने के लिए इंटरनेट चाहिए। लिखकर पूछें, सवाल सहेज लिया जाएगा।",
    en: "Voice needs internet. Type your question and it will be saved.",
  },
  noSpeech: {
    pa: "ਇਹ ਬ੍ਰਾਊਜ਼ਰ ਆਵਾਜ਼ ਨਹੀਂ ਸਮਝਦਾ। Chrome ਵਿੱਚ ਖੋਲ੍ਹੋ ਜਾਂ ਲਿਖ ਕੇ ਪੁੱਛੋ।",
    hi: "यह ब्राउज़र आवाज़ नहीं समझता। Chrome में खोलें या लिखकर पूछें।",
    en: "This browser cannot hear speech. Open Saathi in Chrome, or type your question.",
  },
  noVoice: {
    pa: "ਇਸ ਫ਼ੋਨ ਵਿੱਚ ਪੰਜਾਬੀ ਆਵਾਜ਼ ਨਹੀਂ ਹੈ, ਇਸ ਲਈ ਜਵਾਬ ਸਿਰਫ਼ ਲਿਖਿਆ ਹੈ।",
    hi: "इस फ़ोन में इस भाषा की आवाज़ नहीं है, इसलिए जवाब सिर्फ़ लिखा है।",
    en: "This phone has no voice for this language, so the answer is shown as text only.",
  },
  waiting: { pa: "ਉਡੀਕ ਵਿੱਚ ਸਵਾਲ", hi: "बाकी सवाल", en: "Waiting to send" },
  recent: { pa: "ਪਿਛਲੇ ਜਵਾਬ", hi: "पिछले जवाब", en: "Recent answers" },
  district: { pa: "ਤੁਹਾਡਾ ਜ਼ਿਲ੍ਹਾ", hi: "आपका ज़िला", en: "Your district" },
  error: { pa: "ਕੁਝ ਗਲਤ ਹੋ ਗਿਆ। ਦੁਬਾਰਾ ਕੋਸ਼ਿਸ਼ ਕਰੋ।", hi: "कुछ गलत हो गया। फिर से कोशिश करें।", en: "Something went wrong. Please try again." },
  micDenied: {
    pa: "ਮਾਈਕ ਦੀ ਇਜਾਜ਼ਤ ਨਹੀਂ ਮਿਲੀ। ਲਿਖ ਕੇ ਪੁੱਛੋ ਜਾਂ ਸੈਟਿੰਗ ਵਿੱਚ ਮਾਈਕ ਚਾਲੂ ਕਰੋ।",
    hi: "माइक की अनुमति नहीं मिली। लिखकर पूछें या सेटिंग में माइक चालू करें।",
    en: "Microphone not allowed. Type your question, or turn the microphone on in settings.",
  },
  heard: { pa: "ਸਮਝ ਨਹੀਂ ਆਇਆ। ਦੁਬਾਰਾ ਬੋਲੋ।", hi: "समझ नहीं आया। फिर से बोलें।", en: "I did not catch that. Please say it again." },
  close: { pa: "ਬੰਦ ਕਰੋ", hi: "बंद करें", en: "Close" },
  empty: {
    pa: "ਗਰਭ, ਜਣੇਪੇ ਜਾਂ ਨਵਜੰਮੇ ਬੱਚੇ ਬਾਰੇ ਕੁਝ ਵੀ ਪੁੱਛੋ। ਜਵਾਬ ਸਰਕਾਰੀ ਦਿਸ਼ਾ-ਨਿਰਦੇਸ਼ਾਂ ਤੋਂ ਆਉਂਦਾ ਹੈ।",
    hi: "गर्भावस्था, प्रसव या नवजात के बारे में कुछ भी पूछें। जवाब सरकारी दिशानिर्देशों से आता है।",
    en: "Ask anything about pregnancy, birth or the newborn. Answers come from the official guidelines.",
  },
} satisfies Record<string, Record<Lang, string>>;

export type Key = keyof typeof S;
export const t = (key: Key, lang: Lang) => S[key][lang];
