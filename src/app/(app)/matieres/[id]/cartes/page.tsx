import SubjectMapsView from "@/views/student/Maps/maps-view";

export default async function SubjectMapsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <SubjectMapsView subjectId={id} />;
}
