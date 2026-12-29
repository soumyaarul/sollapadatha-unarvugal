/**
 * Configuration for "சொல்லப்படாத உணர்வுகள்" — 3D Interactive Poetry Book
 */
window.BOOK_CONFIG = {
  title: "சொல்லப்படாத உணர்வுகள்",
  tagline: "உதடுகள் மறைத்ததை, வரிகள் சொல்லட்டும்.",
  author: "அ.சௌமியா",
  authorPhoto: "./author.jpg", // Place author photo here as author.jpg (auto-hides cleanly if missing)
  category: "உணர்வுக் கவிதைகள்",
  watermarkText: "© அ.சௌமியா · சொல்லப்படாத உணர்வுகள்",

  // Public Read-Only protection (Option 1: anyone with the link can read, no download)
  protectContent: true,

  // Finished published edition — hide local PDF upload button
  allowLocalPdfUpload: false,

  // Visual theme: "midnight" | "parchment" | "dusk"
  defaultTheme: "midnight",

  // Audio defaults (starts after first reader click)
  defaultPageSound: true,
  defaultRainAmbience: false,

  // Back cover quote (from "விடைபெறும் முன்")
  backCoverQuote: "இந்தப் புத்தகம் இங்கே முடிகிறது.\nஉங்கள் கவிதை முடியவில்லை.",
  backCoverNote: "Digital 3D Poetry Edition"
};
