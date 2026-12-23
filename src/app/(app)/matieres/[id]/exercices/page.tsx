import ExercisesView from "@/views/student/Exercises/exercises-view";

export default async function SubjectExercisesPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ExercisesView subjectId={id} />;
}
