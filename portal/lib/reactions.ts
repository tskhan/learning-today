/** The reactions members can add (the database allows exactly these). */
export const REACTIONS = ["👍", "❤️", "😂", "🙏", "💡"] as const;

/** The discussion topics (the database allows exactly these); General is the default. */
export const TOPICS = ["General", "Homework help", "Exam preparation", "Tools & setup", "Share your work"] as const;
export type Topic = (typeof TOPICS)[number];

/** A link to a page with one topic chosen. */
export const topicHref = (path: string, topic: Topic) => `${path}?${new URLSearchParams({ topic })}`;
