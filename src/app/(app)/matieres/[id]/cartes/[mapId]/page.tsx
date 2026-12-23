import MapPage from "@/views/student/Maps/map-page";

export default async function SubjectMapPage({ params }: { params: Promise<{ id: string; mapId: string }> }) {
  const { id, mapId } = await params;
  return <MapPage subjectId={id} mapId={mapId} />;
}
