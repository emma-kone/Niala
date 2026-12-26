import { Suspense } from "react";
import SubjectsView from "@/views/student/Subjects/subjects-view";

export default function SubjectsPage() {
  return (
    <Suspense>
      <SubjectsView />
    </Suspense>
  );
}
