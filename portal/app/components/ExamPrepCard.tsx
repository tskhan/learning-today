import Link from "next/link";
import { topicHref } from "@/lib/reactions";

/** The way into the Exam preparation area, on the dashboard and at the top of Discussions. */
export function ExamPrepCard() {
  return (
    <Link className="exam-card card" href={topicHref("/discussions", "Exam preparation")}>
      <span>
        <strong>Exam preparation:</strong> ask anything about the exam, or share what helped you.
      </span>
      <span className="new-class-go" aria-hidden="true">Open →</span>
    </Link>
  );
}
