import LabWorkspace from "@/views/student/Labs/lazy-workspace";

export default async function SqlWorkspacePage({ params }: { params: Promise<{ id: string }> }) {
  return <LabWorkspace id={(await params).id} />;
}
