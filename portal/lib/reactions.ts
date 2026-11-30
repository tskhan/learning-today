/** The reactions members can add (the database allows exactly these). */
export const REACTIONS = ["👍", "❤️", "😂", "🙏", "💡"] as const;

/** The discussion topics (the database allows exactly these); General is the default. */
export const TOPICS = ["General", "Homework help", "Tools & setup", "Share your work"] as const;
export type Topic = (typeof TOPICS)[number];
