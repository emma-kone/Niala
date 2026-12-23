import { Suspense } from "react";
import CreateExercisePage from "@/views/student/Exercises/create-page";

export default function NewFreeExercisePage() {
  return (
    <Suspense fallback={null}>
      <CreateExercisePage subjectId={null} />
    </Suspense>
  );
}
